### Cool the plant down

Take a hot, shut-down plant from Mode 3, Hot Standby to Mode 5, Cold Shutdown. At the end, the cooldown system (RHR) carries the heat away. About 7 plant-hours.

**1 Prerequisites**

- 1.1 Hot: Coolant temp 532 to 561 °F.
- 1.2 Reactor shut down: Reactor power below 1 %.
- 1.3 Coolant pumps running: Coolant flow above 90 %.
- 1.4 Water in the steam generator: Steam gen. level above 30 %.
- 1.5 Steam dump holding Steam pressure: STEAM DUMP on the Heatup, cooldown tab reads HOLDS PRESSURE.
- 1.6 Main steam valve open: on the Emergency tab the button beside MSIV reads CLOSE. The button names what a press would do, so CLOSE means the valve is open.
- 1.7 Condenser ready to take steam: STEAM DUMP on the Startup tab reads neither NO VACUUM nor NO CIRC WTR (no cooling water for the condenser).
- 1.8 At pressure: Primary pressure 2165 to 2305 psi.
- 1.9 No water being lost: Pressurizer level above 20 %.
- 1.10 No safety injection: ECCS on the Emergency tab reads STANDBY, RHR, NO AUTO or NOT AUTO.

**2 Steps**

**2.1 Add the boron a cold reactor needs before any cooling starts.** (Heatup, cooldown tab and Startup tab, diagram)

- 2.1.1 Type 938 in the BORON box and press Enter.
- 2.1.2 Wait for Boron on the diagram to read 880 ppm or more. The cooling starts after that.
- 2.1.3 If Steam gen. level reads about 36 %, that is normal. Auxiliary feed holds it there.
- 2.1.4 If RESTORE under SG FEED on the Startup tab is amber, leave it alone. It can stay amber for the whole cooldown, because Auxiliary feed supplies the water.

**2.2 Lower the pressure so the low-pressure protection can be blocked.** (Heatup, cooldown tab, diagram)

- 2.2.1 Type 1900 in SET PZR PRESSURE and press Enter.
- 2.2.2 Wait for Primary pressure to read below 1972 psi.

**2.3 Block the protection that would mistake the cooldown for a leak.** (Heatup, cooldown tab and Emergency tab)

- 2.3.1 Heatup, cooldown tab: press TRIP BLOCKS, then BLOCK on the PZR PRESS LO-LO row (pressurizer pressure very low).
- 2.3.2 Press BLOCK on the SI REACTOR TRIP row (SI is safety injection).
- 2.3.3 Emergency tab: press STOP under ECCS (the emergency cooling pumps). Its AUTO light goes out.

**2.4 Cool the plant with the steam dump until the cooldown system (RHR) can start.** (Heatup, cooldown tab, diagram)

- 2.4.1 Check STEAM DUMP reads HOLDS PRESSURE. If not, press AUTO there.
- 2.4.2 Type 120 in DUMP SETPOINT and press Enter. STEAM DUMP then reads RAMPING.
- 2.4.3 Wait for Coolant temp to read below 347 °F. Steam pressure falls with it.

**2.5 Lower SET PZR PRESSURE as far as it goes.** (Heatup, cooldown tab, diagram)

- 2.5.1 Type 1700 in SET PZR PRESSURE and press Enter.
- 2.5.2 Wait for Primary pressure to read below 1770 psi.

**2.6 Turn off the heaters and lower the pressure with the spray.** (Heatup, cooldown tab, diagram)

- 2.6.1 Press OFF under HEATER.
- 2.6.2 Type 50 in the SPRAY box and press Enter, then press MANUAL under SPRAY.
- 2.6.3 Do not set the SPRAY box above 50 %. More spray leaves less time to close the accumulator valve in step 2.7.
- 2.6.4 Wait for Primary pressure to read below 1615 psi.

**2.7 Close the valve of the accumulators, the emergency water tanks. Below 665 psi they would empty into the plant.** (Heatup, cooldown tab, diagram)

- 2.7.1 Press CLOSE beside ACCUMULATORS before Primary pressure reads 665 psi. The valve is then shut and the button reads OPEN: it always names what the next press would do.

**2.8 Keep the spray on until pressure is under the RHR limit.** (Heatup, cooldown tab, diagram)

- 2.8.1 Leave the spray on. Wait for Primary pressure to read below 413 psi, then go on at once.

**2.9 Connect RHR to the reactor water so it can cool the plant.** (Heatup, cooldown tab)

- 2.9.1 Type 7 in HX SPLIT (the share of the RHR water that goes through the cooler) and press Enter.
- 2.9.2 Press ALIGN under RHR.

**2.10 Stop the reactor coolant pumps and auxiliary feed now that RHR is cooling the plant.** (Heatup, cooldown tab, diagram)

- 2.10.1 Heatup, cooldown tab: press OFF under RCP. Coolant flow then falls below 50 %.
- 2.10.2 Press STOP under AUX FEED, then CONFIRM? within 3 seconds if the button asks.
- 2.10.3 Leave the spray on.

**2.11 Cool to Mode 5, Cold Shutdown, with RHR, under 100 °F/hr.** (Heatup, cooldown tab, diagram)

- 2.11.1 Heatup, cooldown tab: type 11 in HX SPLIT and press Enter.
- 2.11.2 *Continuous action.* After the first 10 plant-minutes, keep COOLDOWN between −50 and −90 °F/hr.
- 2.11.3 If OFF is lit under SPRAY on the Heatup, cooldown tab, type 50 in the SPRAY box, press Enter, then press MANUAL.
- 2.11.4 Leave the spray on until Primary pressure reads below 330 psi. Spray may read NO CHARGING at first, until charging water flows.
- 2.11.5 Heatup, cooldown tab: press OFF under SPRAY.
- 2.11.6 Wait for Coolant temp to read below 199 °F.
- 2.11.7 If COOLDOWN reads −10 °F/hr or higher (the plant hardly cools, or warms), raise HX SPLIT by 12. When the reactor ran earlier the same day, the fuel still gives off enough heat to cancel the cooling.
- 2.11.8 If COOLDOWN reads between −50 and −10 °F/hr (for example −20), raise HX SPLIT by 3.
- 2.11.9 If COOLDOWN reads below −90 °F/hr (for example −100), lower HX SPLIT by 3.
- 2.11.10 After each change wait 10 plant-minutes.

**2.12 Check the spray is shut now that the plant is cold.** (Heatup, cooldown tab)

- 2.12.1 If OFF is not lit under SPRAY, press it.

**2.13 Confirm the plant is in Mode 5, Cold Shutdown.** (Heatup, cooldown tab, diagram)

- 2.13.1 Check Coolant temp reads below 199 °F.
- 2.13.2 Heatup, cooldown tab: check OFF is lit under RCP.
- 2.13.3 Check the button beside ACCUMULATORS reads OPEN, which means the valve is shut. Check Accumulator Inventory on the Indications tab reads 100 %.
- 2.13.4 Check ALIGN is lit and HX SPLIT reads above 0 %.

**2.14 Get the plant ready for the next heatup.** (Startup tab, top of the control panel)

- 2.14.1 If SCRAM reads SCRAMMED / PRESS TO RESET, press it once.
- 2.14.2 Startup tab: if SHUTDOWN does not read 0, press FAST, then INSERT under SHUTDOWN once.
- 2.14.3 Wait for SHUTDOWN to read 0 of 627. If it stops early, press INSERT again.
- 2.14.4 Startup tab: press CLOSE under STEAM DUMP.
- 2.14.5 Type 1020 in DUMP SETPOINT and press Enter.

**3 If something goes wrong**

**3.1 If PZR PRESS LO-LO or SI REACTOR TRIP does not read BLOCKED in the TRIP BLOCKS list.** (In steps 2.4 to 2.6. Heatup, cooldown tab, diagram)

The pressure is on its way down on purpose, but without both blocks the plant takes it for a leak. Below 1775 psi it trips the reactor, and near 1715 psi safety injection can start and pump cold water in.

- 3.1.1 Heatup, cooldown tab: type 1900 in SET PZR PRESSURE and press Enter.
- 3.1.2 Wait for Primary pressure to read below 1972 psi. Above that the plant refuses the block.
- 3.1.3 Heatup, cooldown tab: press TRIP BLOCKS, then BLOCK on the PZR PRESS LO-LO row.
- 3.1.4 Press BLOCK on the SI REACTOR TRIP row.

**3.2 If Primary pressure is below 315 psi and the spray is still on.** (In steps 2.11 to 2.13. Heatup, cooldown tab, diagram)

It has done its work. Every psi it still takes away brings the water closer to boiling when the plant is heated up again.

- 3.2.1 Heatup, cooldown tab: press OFF under SPRAY.

**3.3 If Subcooling is below 40 °F and the spray is still on.** (In steps 2.7 to 2.10. Heatup, cooldown tab, diagram)

Water starts to boil at the top of the reactor vessel, and Pressurizer level jumps.

- 3.3.1 Heatup, cooldown tab: press OFF under SPRAY.

**3.4 If the spray is off.** (In steps 2.7 to 2.9. Heatup, cooldown tab)

Without spray, Primary pressure does not come down to 413 psi, and the cooldown system (RHR) cannot be connected.

- 3.4.1 Heatup, cooldown tab: type 50 in the SPRAY box, press Enter, then press MANUAL.

**3.5 If the heaters are on while the spray lowers the pressure.** (In steps 2.6 to 2.11. Heatup, cooldown tab)

The heaters keep making steam, so Primary pressure cannot come down.

- 3.5.1 Heatup, cooldown tab: press OFF under HEATER.

**3.6 If COOLDOWN reads below −98 °F/hr.** (In steps 2.9 to 2.13. Heatup, cooldown tab)

The limit is 100 °F/hr. Faster cooling strains the thick steel of the reactor vessel.

- 3.6.1 In steps 2.9 and 2.10: type 7 in HX SPLIT on the Heatup, cooldown tab and press Enter.
- 3.6.2 In steps 2.11 to 2.13: lower HX SPLIT by 3. If it reads above 30 %, type 11 in it instead and press Enter.
- 3.6.3 Wait 10 plant-minutes. If COOLDOWN still reads below −90 °F/hr (for example −100), lower HX SPLIT by 3 again.

**3.7 If the alarm "Turbine Trip / Low Steam Demand" comes on.** (In steps 2.1 to 2.4)

- 3.7.1 Leave it, because the turbine is off on purpose.

**3.8 If the alarm "Condenser Hotwell Level High" comes on and the reactor ran in the last hours.**

- 3.8.1 Leave it, because the steam dump is still carrying heat away, and its steam turns back to water in the condenser.

**3.9 If the alarm "Reactor Trip" is on since the shutdown.** (Top of the control panel)

- 3.9.1 Leave it, because the reactor was shut down with SCRAM. It goes out in step 2.14, where you reset SCRAM.

**3.10 If the alarm "Pressure Relief Valve Open" comes on as you lower SET PZR PRESSURE.** (In steps 2.2 to 2.5. Diagram)

- 3.10.1 Leave it, because the relief valve opens when Primary pressure is 100 psi above the number you typed. It goes out about 25 plant-seconds later, once the pressure has fallen.

**3.11 If the alarm "Pressurizer Pressure Low" comes on below 2150 psi.** (In steps 2.2 to 2.4)

- 3.11.1 Leave it, because you are lowering the pressure on purpose. It stays on.

**3.12 If the alarm "Low Coolant Temperature" comes on near 532 °F.** (In step 2.4)

- 3.12.1 Leave it, because you are cooling the water on purpose.

**3.13 If the alarm "Shutdown Cooling Not In Service — RHR Not Aligned in Mode 4 or 5" comes on near 350 °F.** (In steps 2.4 to 2.9)

- 3.13.1 Leave it, because the cooldown system (RHR) is not connected until step 2.9.

**3.14 If the alarm "Accumulators Still Lined Up — RCS Below Their Isolation Pressure" comes on just below 1615 psi.** (In steps 2.6 and 2.7)

- 3.14.1 Leave it, because the accumulator valve is still open. It goes out when you close the valve in step 2.7.

The plant is in Mode 5, Cold Shutdown. The water is below 199 °F, RHR carries the heat away, and the reactor coolant pumps are off. The accumulators are full and shut off, boron is at the amount a cold plant needs, both rod banks are in, and the steam dump is closed, with DUMP SETPOINT back at 1020 psi. "Heat the plant up" warms the plant up again.
