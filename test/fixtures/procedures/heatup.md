### Heat the plant up

Take the plant from Mode 5, Cold Shutdown to Mode 3, Hot Standby using the heat of the reactor coolant pumps alone. The reactor stays shut down the whole time. About 7½ plant-hours.

**1 Prerequisites**

- 1.1 Plant cold: Coolant temp below 200 °F.
- 1.2 Depressurized: Primary pressure below 725 psi.
- 1.3 Reactor shut down: Reactor power below 1 %.
- 1.4 Reactor coolant pumps off: Coolant flow below 50 %.
- 1.5 Enough boron to keep the reactor shut down: Boron 880 ppm or more.
- 1.6 The plant holds its pressure: Primary pressure above 200 psi.
- 1.7 No water being lost: Pressurizer level above 20 %.
- 1.8 No safety injection: ECCS on the Emergency tab reads STANDBY, RHR, NO AUTO or NOT AUTO.

**2 Steps**

**2.1 Start the reactor coolant pumps.** (Heatup, cooldown tab and Startup tab, top of the control panel, diagram)

- 2.1.1 Check Coolant temp reads below 200 °F.
- 2.1.2 Check Primary pressure reads below 725 psi.
- 2.1.3 Heatup, cooldown tab: check OFF is lit under RCP.
- 2.1.4 Startup tab: check CONTROL and SHUTDOWN both read 0 of 627.
- 2.1.5 Heatup, cooldown tab: press ON under RCP. Coolant flow then reads above 90 %.

**2.2 Withdraw the shutdown rods all the way. The boron in the water keeps the reactor shut down.** (Startup tab, top of the control panel)

- 2.2.1 If SCRAM reads SCRAMMED, press it once to reset it.
- 2.2.2 Press FAST under CONTROL, then WITHDRAW under SHUTDOWN once. The SHUTDOWN number then counts up. A second press stops the rods.
- 2.2.3 Wait for SHUTDOWN to read 615 or more of 627.

**2.3 Confirm the turbine is tripped (shut off from steam).** (Startup tab, top of the control panel, diagram)

- 2.3.1 Check TRIP is lit. Do not press it.
- 2.3.2 If LOAD does not read 0, press UNLOAD.
- 2.3.3 Check Output reads 0 MW.

**2.4 Set auxiliary feed to AUTO so it holds the steam generator's water level.** (Heatup, cooldown tab)

- 2.4.1 Press AUTO under AUX FEED, so it reads HOLDING or RUNNING.

**2.5 Confirm the steam dump is closed, so the heat stays in the plant.** (Heatup, cooldown tab)

- 2.5.1 Check CLOSE is lit under STEAM DUMP. If not, press it.
- 2.5.2 Check STEAM DUMP reads CLOSED.

**2.6 Open letdown before the rising pressure shuts the cooldown system (RHR). Until now the water left through RHR; from now on it leaves through letdown.** (Heatup, cooldown tab)

- 2.6.1 Press OPEN under LETDOWN.

**2.7 Turn on pressurizer spray before the heaters start raising pressure.** (Heatup, cooldown tab)

- 2.7.1 Press AUTO under SPRAY. Nothing else changes yet.

**2.8 Let the pumps heat the plant to 330 °F, then raise pressure to 665 psi.** (Heatup, cooldown tab, diagram)

- 2.8.1 Heatup, cooldown tab: type 0 in HX SPLIT (the share of the water that goes through the cooler) and press Enter, so the cooldown system (RHR) stops cooling the plant.
- 2.8.2 Press OFF under HEATER, unless it is already lit.
- 2.8.3 Leave the heaters off until Coolant temp reads 330 °F. With the heaters on sooner, the relief valve opens again and again.
- 2.8.4 Heatup, cooldown tab: press AUTO under HEATER.
- 2.8.5 Wait for Primary pressure to read 665 psi. Keep Subcooling (how far the water is below boiling) above 20 °F.

**2.9 Open the valve to the accumulators, the emergency water tanks, between 665 and 1615 psi.** (Heatup, cooldown tab)

- 2.9.1 Press OPEN beside ACCUMULATORS. The valve is then open and the button reads CLOSE: it always names what the next press would do.

**2.10 Let the pumps heat the plant to 542 °F.** (Diagram)

- 2.10.1 Subcooling first rises to about 115 °F. Wait for Subcooling to fall while Coolant temp rises.
- 2.10.2 Wait for Coolant temp to read 542 °F.
- 2.10.3 Do not move the rods or change BORON, so that the reactor stays shut down.

**2.11 Confirm water still leaves through letdown now that RHR has closed.** (Heatup, cooldown tab and Startup tab)

- 2.11.1 Check ISOLATE is lit under RHR.
- 2.11.2 Startup tab: check LETDOWN reads NORMAL, which means that water flows out.
- 2.11.3 If OPEN is not lit under LETDOWN, press OPEN.

**2.12 Set the steam dump to hold steam pressure at 1020 psi.** (Heatup, cooldown tab)

- 2.12.1 Check DUMP SETPOINT reads 1020 psi.
- 2.12.2 If DUMP SETPOINT does not read 1020 psi, type 1020 in it and press Enter.
- 2.12.3 Press AUTO under STEAM DUMP.

**2.13 Raise Primary pressure to normal operating pressure.** (Emergency tab and Heatup, cooldown tab, diagram)

- 2.13.1 Emergency tab: check AUTO is lit under ECCS. If not, press AUTO.
- 2.13.2 Heatup, cooldown tab: type 2235 in SET PZR PRESSURE and press Enter.
- 2.13.3 Check AUTO is lit under HEATER. If not, press AUTO.
- 2.13.4 Wait for Primary pressure to read above 2200 psi.
- 2.13.5 If TRIP BLOCKS on the Heatup, cooldown tab flashes, leave it alone. The plant has removed the blocks by itself, and that is what this pressure needs.

**2.14 Confirm the plant is in Mode 3, Hot Standby.** (Heatup, cooldown tab, top of the control panel, diagram)

- 2.14.1 Check Coolant temp reads 544 to 549 °F.
- 2.14.2 Check Primary pressure reads 2200 to 2270 psi.
- 2.14.3 If SET PZR PRESSURE on the Heatup, cooldown tab does not read 2235 psi, type 2235 in it and press Enter.
- 2.14.4 Check Steam pressure reads near 1020 psi. Check the diagram shows no reading To air: it is shown only while the valve that lets steam out to the air is open.
- 2.14.5 Check Source range is steady and Startup rate reads −0.02 to +0.02.
- 2.14.6 Heatup, cooldown tab: check CONTROL reads 0 and BORON reads HOLD.
- 2.14.7 Check Reactor power reads below 1 %.
- 2.14.8 Heatup, cooldown tab: check the button beside ACCUMULATORS reads CLOSE, which means the valve is open. Check Accumulator Inventory on the Indications tab reads 100 %.
- 2.14.9 If the button beside ACCUMULATORS reads OPEN, the valve is shut: press it.
- 2.14.10 If Reactor power reads above 0 %, stop. Check CONTROL and BORON.

**3 If something goes wrong**

**3.1 If the SHUTDOWN number is falling, or has stopped below 627.** (In steps 2.3 to 2.14. Startup tab)

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.2 If Subcooling is under 5 °F.** (In steps 2.8 to 2.14. Heatup, cooldown tab, diagram)

The water is about to boil, or already boiling. Primary pressure is too low for water this hot. The heaters raise it.

- 3.2.1 Heatup, cooldown tab: press AUTO under HEATER.
- 3.2.2 Leave Heaters in AUTO and wait for Subcooling to pass 20 °F.

**3.3 If Primary pressure is above 1615 psi and the button beside ACCUMULATORS still reads OPEN.** (In steps 2.9 and 2.10. Heatup, cooldown tab, diagram)

The tanks add water by themselves if the plant loses pressure. They cannot do it while their valve is shut.

- 3.3.1 Heatup, cooldown tab: press OPEN beside ACCUMULATORS now.

**3.4 If the heaters are on too early.** (In steps 2.1 to 2.8. Heatup, cooldown tab)

Coolant temp is still under 330 °F. If the heaters raise Primary pressure to 425 psi now, the relief valve opens again and again.

- 3.4.1 Heatup, cooldown tab: press OFF under HEATER.

**3.5 If the heaters are not in AUTO.** (In steps 2.8 to 2.10. Heatup, cooldown tab)

The water keeps warming but Primary pressure does not rise with it, so the water gets closer to boiling.

- 3.5.1 Heatup, cooldown tab: press AUTO under HEATER.

**3.6 If the alarm "Condenser Hotwell Level High" is on from the start.**

- 3.6.1 Leave it, because the condenser still holds extra water from the steam dumped in the last cooldown.

**3.7 If the alarms "Low Coolant Temperature", "Pressurizer Pressure Low", "Pressurizer Pressure Very Low" or "Turbine Trip / Low Steam Demand" come on at 350 °F.** (In steps 2.8 to 2.14)

- 3.7.1 Leave them, because the plant enters Mode 3, Hot Standby, below its normal temperature and pressure, and the turbine is off. The pressure alarms go out in step 2.13. The turbine alarm stays on.

**3.8 If the alarm "Accumulators Still Lined Up — RCS Below Their Isolation Pressure" comes on when the valve opens.** (In steps 2.9 and 2.10. Diagram)

- 3.8.1 Leave it, because Primary pressure is still under 1615 psi. It goes out by itself above that, in step 2.10.

**3.9 If the alarm "Pressurizer Level Above Program" comes on near 400 °F.** (In steps 2.10 to 2.13. Diagram)

- 3.9.1 Leave it while Pressurizer level reads below 75 %. Water takes up more room as it warms, so the level rises. Level control lets the extra water out, and the alarm goes out by itself, in step 2.13 at the latest.

The plant is in Mode 3, Hot Standby: hot, at pressure, with the reactor shut down. The control rods never moved. Boron is still near 938 ppm, the amount a cold plant needs. "Start the reactor" begins by lowering it.
