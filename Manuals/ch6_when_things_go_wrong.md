# 6. When things go wrong

**Revision:** 39  

This chapter is for the moment an alarm sounds or a reading starts to move and you do not know why. It lists every alarm and every failure in the menu. The times are for a plant at full power that nobody touched.

## 6.1 The first minute

Do the same things whatever happened.

1. Stop what you were doing. Let go of the rods and do not change the load again.
2. Read six numbers at the top of the board: **REACTOR POWER**, **PRIMARY PRESSURE**, **AVG COOLANT TEMPERATURE**, **PRESSURIZER LEVEL**, **STEAM GENERATOR LEVEL** and **SUBCOOLING MARGIN**. The last one tells you how far the hottest water is from boiling.
3. If you cannot explain what you see, press **SCRAM**. All the rods drop. You lose power production and nothing else.
4. Check that the reactor is shut down: power falls below 2 % within half a minute.
5. Check that heat is leaving. The steam generator needs water, and steam must have somewhere to go.
6. Check that the coolant is staying in. If **SUBCOOLING MARGIN** is falling toward zero, find the leak.
7. Leave safety injection running if it started by itself. Section 6.3 says when it matters most.

After any trip from full power, pressure falls to about 2075 psi (14.31 MPa), pressurizer level falls to about 40 % and then drifts to 25 % in 15 minutes, and the average temperature settles near 550 °F (287.8 °C). That is normal. The alarm Cooldown Rate High comes on for about 3 minutes and Pressurizer Pressure Low for about 9. They need no action if the numbers settle.

## 6.2 Every alarm
<!-- was 06 §3.0 -->

The names are the ones on the **ALARMS** panel. **Critical** means look now. **Warning** means act soon. **Caution** means find out why. **Status** only tells you that something is running.

The pressurizer level has a normal value for each temperature, called the program: 25 % with no power and 61.5 % at full power. Coolant temperature has one too. Several alarms measure the distance from it.

<!-- check:alarms -->
| Alarm | Comes on at | Priority | What it means | First action |
|---|---|---|---|---|
| Reactor Trip | the rods are released | critical | The reactor shut down. The tile adds the cause | Check that power is falling, then read the cause |
| High Neutron Flux | **108 %** | critical | Power is above its limit. The reactor trips at 115 % | Insert rods or reduce load. **SCRAM** if it still rises |
| High Coolant Temperature | **594 °F (312.2 °C)** | warning | The reactor makes more heat than the steam side removes | Reduce power or restore steam flow |
| Low Coolant Temperature | **532.4 °F (278 °C)** | warning | Too much steam is leaving, or a cooldown is under way | Look for an open steam valve or a steam leak |
| Cooldown Rate High (>100 °F/hr) | **−100 °F/hr (−55.6 °C/hr)** | warning | The coolant is cooling too fast for the thick steel | Close the steam dump a little. Normal for a few minutes after a trip |
| Heatup Rate High (>100 °F/hr) | **100 °F/hr (55.6 °C/hr)** | warning | The coolant is warming too fast | Reduce heat, or let more steam out |
| Pressurizer Pressure High | **2300 psi (15.86 MPa)** | warning | The steam space is being squeezed, often because the turbine stopped | Check that spray is flowing. The reactor trips at 2350 psi (16.20 MPa) |
| Pressurizer Pressure Low | **2149 psi (14.82 MPa)** | warning | Coolant is leaking, spray is open, or the plant has just tripped | Check spray, relief valve and level |
| Pressurizer Pressure Very Low | **1800 psi (12.41 MPa)** | critical | The trip at 1775 psi (12.24 MPa) and safety injection at 1715 psi (11.824 MPa) are next | **SCRAM**. Find where the coolant is going |
| Pressure Relief Valve Open | the relief valve is told to open | warning | Steam is leaving the pressurizer | Check that it closes below 2320 psi (15.996 MPa). If not, shut the block valve |
| Cold Overpressure Relief Lifted (LTOP) | **PORV** opens at 425 psi (2.93 MPa) below 322 °F (161.1 °C) | warning | The cold plant was protected from too much pressure | Lower the pressure. Stop the heaters or the charging |
| Startup Rate High | **1.0** decade per minute | caution | Power is growing tenfold each minute. Nothing stops the rods | Stop withdrawing |
| Source Range Count Rate High | **50000** counts per second | caution | The startup counter is near the top of its range. The reactor trips on it at 100,000 | On a normal startup, block that trip once the next range reads |
| Source Counts Rising at Shutdown | counts reach 10 times their settled value, rods in | warning | The shut down reactor is moving toward criticality. Water without boron is getting in | Stop the dilution, then add boron |
| Low Subcooling Margin | **20 °F (11.1 °C)** | warning | The hottest water is close to boiling | Find the leak. Keep injection running |
| Subcooling Lost — Coolant Boiling | **0 °F (0 °C)** | critical | The coolant is boiling. Pressurizer level can no longer be trusted | Keep injection on. Shut any leak you can |
| Pressurizer Level High | **75 %** | caution | More water than normal, or boiling elsewhere pushes water in | Check **SUBCOOLING MARGIN** before you remove water. The reactor trips at 87 % |
| Pressurizer Level Far Below Program — make-up has lost it | **20 %** below program | warning | Water leaves faster than charging returns it | **SCRAM** and treat it as a leak |
| Pressurizer Level Low — Letdown Isolated, Heaters Cut | **17 %** | warning | The plant shut letdown and switched off the heaters | Raise the level. Above 20 % the heaters can run again |
| Pressurizer Level Very Low | **12 %** | critical | The pressurizer is almost empty | Check that safety injection is running |
| Control Rods — Approaching Insertion Limit | **10** steps above the limit | warning | The control rods are nearly too deep for this power | Add boron, then withdraw rods |
| Control Rods — Insertion Limit | the rods reach the limit | warning | A trip may no longer shut the reactor down far enough | Add boron and withdraw rods |
| Control Rods — Fully Withdrawn, No Rod Authority Left | the control bank is fully out | warning | Rods cannot add any more power | Insert a little, or remove boron |
| Pressurizer Level Below Program — make-up is not holding | **10 %** below program | caution | Charging adds less than a leak or a fast cooldown takes | Compare charging and letdown |
| Pressurizer Level Above Program | **10 %** above program | caution | Water is arriving faster than letdown removes it, or the plant has just tripped | Check that letdown is **OPEN** and charging is in **AUTO** |
| Coolant Temperature Below Program | **20 °F (11.1 °C)** below program | caution | Reactor power is low for the load | Raise power or lower the load |
| Coolant Temperature Above Program | **20 °F (11.1 °C)** above program | caution | Reactor power is high for the load | Lower power or raise the load |
| Charging Flow High — make-up is working hard | 36 gpm **(0.00008** of the coolant each second) | caution | Meant to show a small leak. The charging pumps stop at 26 gpm, so it does not come on here | Watch the charging flow itself |
| Overtemperature Limit Approaching | only **3 %** is left before the limit | warning | The core is too hot for the present pressure. The rods cannot be withdrawn | Reduce power or raise pressure |
| Overpower Limit Approaching | only **3 %** is left before the limit | warning | The core makes too much heat. The rods cannot be withdrawn | Reduce power |
| Steam Generator Level High-High (P-14) | **88 %** | critical | At 90 % the plant trips the turbine and shuts main feedwater, so that water does not reach the turbine | Check that feed has stopped |
| Steam Generator Level High | **75 %** | caution | Too much feed, a tube leak, or the rise after a trip | Compare feed flow with steam flow |
| Steam Generator Level Low | **30 %** | warning | Too little feed | Restore feed. Check auxiliary feedwater |
| Steam Generator Level Critical Low | **17 %** | critical | The reactor is losing its way to get rid of heat | Check for a trip and for auxiliary feedwater flow |
| Reactor Coolant Pump Trip | the pump is not running | critical | Flow through the core is falling | Check the trip. Natural flow carries the heat |
| Reactor Coolant Pump Cavitation | steam at the pump inlet | warning | The coolant there is boiling | Restore pressure and subcooling |
| Safety Injection Actuated (emergency core cooling) | injection starts | critical | A leak or a steam break was detected, or you pressed **START** | Leave it running and find the cause |
| Pressurizer Heaters Shed (Safety Injection) | injection starts, or outside power is lost | caution | The heaters were switched off to save power | When the leak is stopped, press **HEATER AUTO** |
| Containment Pressure High (SI signal) | **3.5 psig (0.1254 MPa** absolute) | warning | Steam or hot water is escaping into the building. Injection starts | **SCRAM** if the reactor has not tripped |
| Containment Pressure High-High (spray/MSLI) | **30 psig (0.3081 MPa** absolute) | critical | A large break. The building spray starts and the main steam valve shuts | Check both. Keep injection running |
| Containment Spray Running | spray is flowing | status | Water is cooling the containment | None |
| Containment Fan Coolers — Safety Realign | the fans change to safety duty | status | It follows every injection signal | None |
| Containment Hydrogen Above Flammability Limit | **4.1 %** | warning | Fuel cladding overheated and made hydrogen | Restore cooling to the core |
| Containment Hydrogen Burn Occurred | a burn | critical | Hydrogen never burns in this plant, so it does not come on | None |
| Hydrogen Recombiners In Service | the recombiners run | status | This plant has none, so it does not come on | None |
| Accumulators Still Lined Up — RCS Below Their Isolation Pressure | **1615 psi (11.133 MPa)**, valve open | caution | The emergency water tanks will empty into the coolant if pressure keeps falling | In a leak, leave them. In a planned cooldown, shut their valve |
| Shutdown Cooling Not In Service — RHR Not Aligned in Mode 4 or 5 | below 350 °F (176.7 °C), **RHR** valve shut | warning | The cold plant is not using its normal cooling | In a cooldown, press **ALIGN** below 440 psi (3.03 MPa). During injection, do nothing |
| Station Blackout — AC Power Lost | all AC power lost | critical | No motor pump runs. One steam-driven feed pump does | See Station Blackout in 6.3 |
| Turbine Trip / Low Steam Demand | the turbine takes no steam | warning | The main user of steam is gone | Check the reactor and the steam dump |
| Reactor/Turbine Load Imbalance — SG filling or draining | power and load differ by more than 4 % | caution | The steam generator is filling or emptying | Match the load to the power |
| Main Steam Isolated (MSIV Shut) | the main steam valve is shut | warning | Steam cannot reach the turbine or the condenser | Let the atmospheric dump carry the heat |
| Steam Generator Pressure High | **1063 psi (7.33 MPa)** | caution | Steam has no outlet, or not enough | Check the steam dump and the atmospheric dump |
| Condenser Vacuum Low | **25 inHg (84.7 kPa)** | caution | Air is leaking in, or cooling is weak | Plan to take the turbine off |
| Condenser Vacuum Trip Level | **22 inHg (74.5 kPa)** | warning | The turbine trips at 20 inHg (67.7 kPa) | **SCRAM**, or unload before it trips |
| Condenser Hotwell Level Low | **43.75 %** | caution | Steam is leaving the plant and its water is not coming back | Find the open steam outlet |
| Condensate Storage Tank Level Low | **40.58 %** | caution | The supply for auxiliary feedwater is running down | Send steam to the condenser if you can |
| Condenser Hotwell Level High | **58.33 %** | caution | More water returns than main feed removes. Normal after a long time on auxiliary feed | None |
| Pressurizer Relief Tank Temperature High | **200 °F (93.33 °C)** | caution | A relief valve has been passing steam | Check that it closed. If not, shut the block valve |

When the plant is cold, the alarms for low temperature, low pressure and turbine trip become status messages, and their names say that this is expected. The pump alarm does the same when you stop the pump yourself.

## 6.3 Every failure

You start a failure yourself, on the **Inject Failure** tab of the side panel. Ten of the failures have one box for the size, and one failure has three boxes. Click the number, type a new one and press **Enter**. The line under the box says which numbers it takes. For a leak or a break, the tab also shows how much would flow through it now. The times below are for the size the menu offers first. Leave the failure in while you respond. Clear it in the same place when you have finished.

A few failures wait. The menu says **Armed** until the part they affect is needed.

### 6.3.1 Continuous Rod Withdrawal
<!-- check:failure continuous_rod_withdrawal -->

**What happened.** The control rods move out by themselves at 40 steps a minute. You can enter 8 to 72.

**What you see.** At full power the rods are nearly out already. Power reaches 103 % in 30 seconds, and the fully withdrawn alarm comes at 32 seconds. Temperature settles about 5 °F (2.8 °C) higher and nothing trips. From 10 % power it is worse: power passed 30 % in two minutes and kept rising to 47 %. From hot standby the reactor tripped at 6 minutes, on the source range.

**What to do.** Press **SCRAM**. You cannot insert the rods by hand while the failure is in.

**How you know it worked.** Both banks read 0 steps and power is below 2 % in 20 seconds.

### 6.3.2 Failure to Scram (ATWS)
<!-- check:failure failure_to_scram -->

**What happened.** The trip signal comes but the rods stay up. The failure waits for the next trip.

**What you see.** With a turbine trip as the start, the Reactor Trip alarm came at 8 seconds and power stayed at 65 %. Pressure stays near the relief valve setting. The coolant passes 594 °F (312.2 °C) at 17 seconds.

**What to do.**

1. Press **ROD MG** twice. It cuts the power that holds the rods, and both banks fall.
2. If the rods stay up, press **FAST**, hold **INSERT** under **CONTROL** and click **INSERT** under **SHUTDOWN**. In this failure the drives still have power. With the control rods alone, power was 6 % after 3½ minutes.
3. Adding boron works too, but took 20 minutes to bring power to 35 %.
4. Keep water in the steam generator. If feedwater is lost as well, it is empty in under 2 minutes, and the coolant goes past 640 °F (337.8 °C).

**How you know it worked.** Power fell from 65 % to 1 % within 30 seconds of pressing **ROD MG**.

### 6.3.3 Small-break LOCA (cold leg)
<!-- check:failure large_loca -->

**What happened.** A hole opens in the cold leg, and coolant pours into the containment. The menu offers a hole of 1.24 in² (8 cm²). The largest it takes is 3.1 in² (20 cm²).

**What you see.** Pressurizer Pressure Low at 3 seconds, a trip at 12, injection at 18, and boiling at 36 seconds. The pressurizer reads 0 % in half a minute. Containment pressure rises. A hole of 0.16 in² (1 cm²) does the same more slowly. The trip comes at 1 min 51 s, and the coolant does not boil: pressure settles near 1220 psi (8.41 MPa), and the pressurizer stays empty for over an hour.

**What to do.**

1. Check that the reactor has tripped and that **ECCS** is running. Nothing on the board can close this hole.
2. Do not press **ECCS STOP**. With injection stopped at 2 minutes, the core began to uncover at 15 minutes, and the coolant was still boiling after 4 hours.
3. Leave the coolant pump running. While it runs, the fuel stays cool at every size the menu takes. When the pump was stopped at 1 minute, the core was uncovered at 7 minutes, and with a hole of 2.2 in² (14 cm²) or more the fuel was damaged.
4. Let the accumulators empty into the plant. They start at about 23 minutes and are empty by 33.

**How you know it worked.** Subcooling returns. It passed 10 °F (5.6 °C) after an hour and was 52 °F (28.9 °C) after two hours, with the fuel undamaged.

The scenario **Small-break LOCA** uses a hole of 0.62 in² (4 cm²) and the rule real crews follow, which stops the coolant pump. At that size the core stays covered either way.

### 6.3.4 Steam Generator Tube Rupture
<!-- check:failure sgtr -->

**What happened.** A tube breaks, and high-pressure coolant runs into the steam side. The menu offers a hole of 0.268 in² (1.73 cm²). One tube broken right through is 0.671 in² (4.33 cm²).

**What you see.** Pressurizer Pressure Low at 12 seconds, a trip at 50 seconds, injection at 1 min 6 s. The pressurizer empties. The steam generator level rises, passes 88 % at about 3 min 45 s and reaches 100 % by 10 minutes. Containment pressure does not move. That tells you the coolant went to the steam side.

**What to do.**

1. Press **SCRAM** as soon as pressure and level fall together.
2. Leave injection running. Stopping it at 15 minutes brought boiling back one minute later.
3. Cool the plant with the **STEAM DUMP**: set it to **MAN** at 10 %, and less when the cooldown alarm comes. Colder steam means lower steam pressure, and the coolant pressure follows it down, so the leak shrinks.

**How you know it worked.** After 50 minutes of this cooling, subcooling had grown from 11 °F (6.1 °C) to 56 °F (31.1 °C).

### 6.3.5 Reactor Coolant Pump Seal Leak
<!-- check:failure rcp_seal_leak -->

**What happened.** A little coolant leaks along the pump shaft into the containment. The menu offers 11.5 gpm (2.61 m³/h) at normal pressure, less than half of what charging can replace.

**What you see.** No alarm. Pressurizer level dips 3 % and returns. Charging climbs from 6 to about 18 gpm (0.36 to 1.16 kg/s) and stays there. Containment pressure reaches 1.1 psig (0.008 MPa) in 2 hours. At 100 %, the level falls 10 % below program at 3½ minutes, and letdown shuts at 25 minutes. Charging then adds more than the leak takes, and the level returns.

**What to do.** Compare charging with letdown. If charging stays much higher, water is going somewhere. If it stays below its maximum, the plant can hold this for hours. Reduce the load and shut down without hurry.

**How you know it worked.** Level holds on its program, and charging is steady rather than climbing.

### 6.3.6 PORV Stuck Open
<!-- check:failure stuck_porv_open -->

**What happened.** The relief valve on top of the pressurizer opens as it should and does not close. The failure waits until the valve opens, and a turbine trip will do that. The box sets how far it sticks open.

**What you see.** Pressure keeps falling after the trip: the low alarm at 21 seconds, very low at 1 min 43 s, injection at 2 min 25 s. The temperature beside the valve climbs to 482 °F (250 °C), the top of its scale, and stays there. Then the coolant comes close to boiling. Subcooling falls to 3 °F (1.7 °C) at 10 minutes while pressurizer level **rises**, from 34 % to 59 %, and to 100 % later. The level rises because the coolant is boiling.

**What to do.** Shut the block valve on the same line. Leave injection running, whatever the level says, until subcooling is back.

**How you know it worked.** Pressure turns upward. With the block valve shut at 1 minute, injection was never needed. Shut at 10 minutes, subcooling was 22 °F (12.2 °C) five minutes later.

### 6.3.7 RCP Trip
<!-- check:failure rcp_trip -->

**What happened.** The coolant pump stops.

**What you see.** Its alarm at once, and a trip on low flow at 4.5 seconds. Flow falls to 32 % in 30 seconds and to about 6 % in 5 minutes. That last part is natural circulation: hot water rises to the steam generator and cooler water sinks back.

**What to do.** Check the trip. Keep water in the steam generator and let the steam dump work. When you want the pump back, clear the failure and press **ON** at the pump.

**How you know it worked.** Temperature is steady near 550 °F (287.8 °C) and subcooling stays above 70 °F (38.9 °C). After a restart, flow was normal within a minute.

### 6.3.8 Cold Water Injection
<!-- check:failure cold_water_injection -->

**What happened.** Extra water is pumped in. The menu offers 17.5 gpm (1.1 kg/s) at 40 °F (4.4 °C) with no boron. Boron absorbs neutrons, so diluting it adds power.

**What you see.** Pressurizer level climbs past its program at 2 min 54 s and past 75 % at 4 minutes. Temperature rises about 1 °F (0.6 °C) a minute. The reactor trips on high level at 7 min 45 s.

**What to do.** Set the **CHARGING** card to **OFF**. The extra water stops with it. Watch the level fall, then put charging back in **AUTO** once the failure is cleared. If the plant is shut down, add boron.

**How you know it worked.** Level turns down within a minute, and **BORON CHEM** stops falling. With charging off at 2 min 54 s, the reactor did not trip.

### 6.3.9 Pressurizer Spray Stuck Open
<!-- check:failure stuck_open_spray -->

**What happened.** The spray valve sticks fully open and keeps condensing the steam that holds the pressure up.

**What you see.** **PZR SPRAY** at 100 % whatever you press. Pressurizer Pressure Low at 37 seconds, and a trip at 3 min 15 s. Injection follows a minute later.

**What to do.** Press **SCRAM** once you are sure the spray is stuck open. The heaters cannot keep up. Then press **OFF** beside the coolant pump: the spray stops within about 2 minutes. Leave injection running, and check that the steam dump is carrying the heat.

**How you know it worked.** The coolant does not boil. Ten minutes after the start, subcooling was 46 °F (25.6 °C) and steady with the pump off. With the pump on it was 35 °F (19.4 °C) and falling. Clear the failure to get normal pressure control back.

### 6.3.10 Pressurizer Heaters Failed
<!-- check:failure failed_pzr_heaters -->

**What happened.** The heaters stop, and nothing replaces the heat the pressurizer loses.

**What you see.** Very little at first. **HTR PWR** reads 0 %. Pressure falls about 110 psi (0.76 MPa) an hour, and the low alarm comes at 46 minutes. After nearly 3 hours at full power the rods cannot be withdrawn and subcooling falls below 20 °F (11.1 °C).

**What to do.** Set **SPRAY** to **OFF**, because nothing can restore the pressure it removes. Then reduce load and shut down. You have more than an hour.

**How you know it worked.** Pressure falls no faster than before, and subcooling grows as power comes down.

### 6.3.11 Loss of Main Feedwater
<!-- check:failure loss_of_feedwater -->

**What happened.** The main feed pumps stop. The turbine trips with them.

**What you see.** Pressure rises because the steam has lost its user. The relief valve opens at 5 seconds, and the reactor trips on high pressure at 8 seconds. Steam generator level falls from 65 % to 29 % in a minute.

**What to do.** Check that **AUX FEED WATER** is in **AUTO** and delivering. Check that the relief valve closed.

**How you know it worked.** Steam generator level turns around within about a minute and settles near 35 %.

### 6.3.12 SG Overfeed / Overcooling
<!-- check:failure sg_overfeed -->

**What happened.** Main feed runs at 120 %, and the **SG FEED** card changes nothing.

**What you see.** Steam generator level passes 75 % at 48 seconds and 88 %, the alarm, at 1 min 35 s. At 90 % the plant shuts off the feed and trips the turbine, and the reactor trips on high pressure at 1 min 51 s. Power rises to 102 % before that, because the extra water cools the coolant.

**What to do.** Changing the feed flow does nothing. Either let the high level protection stop it, or press **SCRAM**. After a **SCRAM** at 50 seconds the level still rose to 99 % and took 15 minutes to return to 72 %.

**How you know it worked.** Feed flow reads 0 and the level is falling.

### 6.3.13 Main Steam Line Break (Downstream — MSIV Isolable)
<!-- check:failure steam_line_break -->

**What happened.** A steam pipe breaks after the main steam valve (MSIV), outside the containment. The menu offers a hole of 20.4 in² (132 cm²).

**What you see.** The rush of steam cools the reactor, and cold water adds power. High Neutron Flux at 6 seconds, a trip at 9 seconds. The coolant is at 530 °F (276.7 °C) after 30 seconds. Injection comes at 46 seconds. Containment pressure does not move.

**What to do.** Shut the **MSIV**: two presses. It does not shut by itself at this size.

**How you know it worked.** Steam pressure rises again. With the valve shut at 15 seconds, injection was not needed. Left open, the coolant was at 269 °F (131.7 °C) after 10 minutes and the steam generator was dry.

### 6.3.14 Main Steam Line Break (Upstream of MSIV — Not Isolable)
<!-- check:failure steam_line_break_upstream -->

**What happened.** The pipe breaks before the valve, inside the containment. The menu offers a hole of 20.4 in² (132 cm²).

**What you see.** The same cooling, but containment pressure rises too: its alarm comes at 5 seconds. The reactor trips and injection starts at 6.5 seconds. The main steam valve shuts at 50 seconds and changes nothing. Containment reaches about 60 psig (0.41 MPa) at 5 minutes.

**What to do.** Check injection, and check that Containment Spray Running came on, at 1 min 19 s. The steam generator will empty through the break. The pressurizer empties, then fills completely by 10 minutes, and the relief valve opens. Stopping injection at 6½ minutes did not prevent that. Leave it running and let the building spray work.

**How you know it worked.** Containment pressure turns down. It was 30 psig (0.21 MPa) at 20 minutes.

### 6.3.15 Turbine Trip
<!-- check:failure turbine_trip -->

**What happened.** The turbine stops taking steam.

**What you see.** Pressurizer Pressure High at 4 seconds, the relief valve at 5, and a trip on high pressure at 8 seconds. From half power the reactor stays on and settles near 35 %, with its steam going to the condenser.

**What to do.** After the trip, check that the relief valve closed. If the reactor is still running, insert rods until the power is where you want it, or press **SCRAM**. Press **LATCH** to start again when the failure is cleared.

**How you know it worked.** Average temperature is steady near 550 °F (287.8 °C) and the steam dump opening is shrinking.

### 6.3.16 Loss of Circulating Water
<!-- check:failure loss_of_condenser_vacuum -->

**What happened.** The cooling water pumps for the condenser stop. The turbine trips at once, and the steam dump to the condenser is blocked.

**What you see.** The same trip as above, at 7 seconds. But the **STEAM DUMP** stays shut, and steam pressure settles near 1065 psi (7.34 MPa) instead of 1040 psi (7.17 MPa).

**What to do.** Check that **ATMOS DUMP** is in **AUTO**. It opens and blows the steam outside. Watch the water supply, because this steam does not come back.

**How you know it worked.** Temperature holds near 554 °F (290 °C).

### 6.3.17 Condenser Air Leak
<!-- check:failure condenser_air_leak -->

**What happened.** Air leaks into the condenser faster than it is removed. The menu offers the largest leak.

**What you see.** Only the vacuum moves. Condenser Vacuum Low at 1 min 28 s, the trip level alarm at 4 min 9 s, and the turbine trips at 6 min 24 s. The reactor follows 7 seconds later.

**What to do.** You have about 5 minutes from the first alarm. Press **SCRAM** before the turbine trips. With a **SCRAM** at 5 minutes the relief valve did not open, and the steam dump to the condenser kept working. If you wait for the turbine, the dump is blocked. Then check that **ATMOS DUMP** is in **AUTO**.

**How you know it worked.** Temperature is steady near 551 °F (288.3 °C) with the steam dump open, or near 554 °F (290 °C) on **ATMOS DUMP**.

### 6.3.18 Loss of Offsite Power
<!-- check:failure loss_of_offsite_power -->

**What happened.** The grid is gone. The coolant pump, the main feed pumps and the condenser cooling stop. Diesel generators supply the safety equipment.

**What you see.** Pump, turbine and heater alarms together at once. The reactor trips at 4.5 seconds.

**What to do.**

1. Check that **AUX FEED WATER** is feeding and **ATMOS DUMP** is in **AUTO**.
2. Press **HEATER AUTO**. The heaters do not come back by themselves.
3. Give natural circulation five minutes to settle.

**How you know it worked.** Flow is steady near 6 %, subcooling near 70 °F (38.9 °C) or more, and steam generator level near 35 %.

### 6.3.19 Station Blackout
<!-- check:failure station_blackout -->

**What happened.** The grid and the diesels are both gone. There is no charging, no injection pump and no heater. One feed pump runs on steam.

**What you see.** Like a loss of offsite power, plus the blackout alarm. Pressurizer level falls slowly and letdown shuts at 16½ minutes. Pressure keeps drifting down: 1825 psi (12.58 MPa) at 30 minutes and 1650 psi (11.38 MPa) at 2 hours.

**What to do.** Protect the steam generator, which is your only cooling. Check **AUX FEED WATER** in **AUTO** and **ATMOS DUMP** in **AUTO**. Do not open anything that lets coolant out. If the injection alarm comes, it means only that pressure is low: no pump runs, and **MODE** on the **ECCS TANK** reads **NO POWER**.

**How you know it worked.** After 2 hours, steam generator level was 36 % and subcooling 47 °F (26.1 °C).

### 6.3.20 Degraded HPI
<!-- check:failure degraded_hpi -->

**What happened.** The injection pumps deliver only part of their flow. The menu offers 50 %. The failure waits until injection starts.

**What you see.** Nothing without a leak. With the leak in 6.3.3, the first minutes look the same, and the recovery is slower.

**What to do.** Stop the leak if it can be stopped, for example with the block valve. Otherwise leave injection on. The pumps deliver more at low pressure.

**How you know it worked.** With the 1.24 in² (8 cm²) hole, the fuel was undamaged after an hour, but the coolant was still boiling. With full injection, subcooling had already returned.

### 6.3.21 Auxiliary Feedwater Failure
<!-- check:failure afw_failure -->

**What happened.** The auxiliary feed pumps run, but no water arrives. The failure waits until the pumps are needed.

**What you see.** Combined with a loss of main feed: a trip at 8 seconds, then steam generator level falling through 30 % at 39 seconds and 17 % at 11 minutes. By 20 minutes it is empty. The coolant starts to heat up after about 35 minutes, and boils at 69 minutes.

**What to do.**

1. Clear the main feed failure if you can, and feed the steam generator that way.
2. If you cannot, open the **PORV** and press **ECCS START**. Injected water goes in, and carries the heat out through the relief valve. Do it before the steam generator has been dry long.

**How you know it worked.** Started at 30 minutes, this boiled the coolant for a while, but the core stayed covered. Subcooling was back to 20 °F (11.1 °C) an hour later. Left alone, the core was uncovered at 90 minutes.

### 6.3.22 PORV Indicator Stuck Closed
<!-- check:failure porv_indicator_stuck_closed -->

**What happened.** The reading beside the relief valve shows **CLOSED** whatever the valve does.

**What you see.** Alone, nothing. Add PORV Stuck Open and a turbine trip, and you have the Three Mile Island accident: every alarm in 6.3.6 except Pressure Relief Valve Open.

**What to do.** Use other readings: the temperature beside the valve, the relief tank pressure, and **SUBCOOLING MARGIN**. If they say the valve is open, shut the block valve.

**How you know it worked.** Pressure stops falling, and the temperature beside the valve comes down over the next minutes.

### 6.3.23 Tavg Sensor Drifting
<!-- check:failure tavg_sensor_failure -->

**What happened.** The gauge for average coolant temperature climbs 7 °F (3.9 °C) a minute. The water does not.

**What you see.** High Coolant Temperature at 1 min 54 s, and a trip at 2 min 25 s. Before the trip, power, pressure, and the hot and cold leg temperatures were all steady. After it, the steam dump follows the false reading and overcools the plant: the real average was 537 °F (280.6 °C) at 5 minutes with the gauge at 574 °F (301.1 °C). The subcooling reading goes wrong too, and shows boiling at about 14 minutes when there is none.

**What to do.** Press **CLOSE** on the **STEAM DUMP** and let **ATMOS DUMP** hold the steam pressure. Use the hot and cold leg temperatures.

**How you know it worked.** The real temperature stays near 555 °F (290.6 °C), and steam pressure near 1070 psi (7.38 MPa).

### 6.3.24 Pressurizer Level Sensor Stuck
<!-- check:failure pzr_level_sensor_stuck -->

**What happened.** The level reading freezes. Charging in **AUTO** keeps using it.

**What you see.** A level that does not move at all, although a working gauge always moves a little. The real level falls slowly: from 62 % to 50 % in 20 minutes and to 4 % in an hour. Pressurizer Pressure Low comes at 59 minutes, then the heaters switch off, and the reactor trips at 1 h 29 min.

**What to do.** Set **CHARGING** to **MANUAL**. The coolant level holds when charging plus **SEAL INJ** equals **LETDOWN**. In this plant that is about 6.7 gpm (0.42 kg/s) of charging.

**How you know it worked.** Pressure stays at your setting without extra heater power. With charging in **MANUAL** from 10 minutes, the real level was still 58 % after 2 hours.

### 6.3.25 Pressurizer Level Sensor Failed Low
<!-- check:failure pzr_level_sensor_low -->

**What happened.** The reading drops to 20 % and stays there. The real level does not.

**What you see.** Two level alarms at once, but pressure does not fall. A real loss of water would take the pressure with it. Charging goes to its maximum and fills the pressurizer. It is completely full at about 12 minutes, and the relief valve opens. The trip on high level cannot help, because it reads the same gauge.

**What to do.** Set **CHARGING** to **MANUAL** at about 6.7 gpm (0.42 kg/s), so that it balances letdown. If it ran at maximum for several minutes, use 0 gpm first. That lowers the level about 1 % a minute.

**How you know it worked.** Pressure returns to 2235 psi (15.41 MPa) and stays there. With charging reduced at 1 minute, the real level stayed near 64 %.

### 6.3.26 Pressurizer Heaters Stuck On
<!-- check:failure stuck_pzr_heaters -->

**What happened.** The switches that turn the pressurizer heaters on and off have stuck on. The heaters stay on and boil water whatever you press.

**What you see.** **HTR PWR** reads 100 % whatever button is lit: with **OFF**, and with **AUTO** when the pressure is above its setting. With **SPRAY** in **AUTO** no alarm comes. Pressure rises to 2266 psi (15.62 MPa) in about 3 minutes and stays there, with **PZR SPRAY** near 11 %. With **SPRAY** on **OFF**, Pressurizer Pressure High comes at 4 minutes. The relief valve opens at 6 minutes, and then again about every half minute.

**What to do.** Set **SPRAY** to **AUTO**. The spray is much stronger than the heaters. Then type 2205 in **SET PZR PRESSURE**: the spray holds about 30 psi (0.21 MPa) above that number. Keep the coolant pump running, because it drives the spray. No control on the board cuts the power of stuck heaters. In a real plant somebody goes and opens their breakers. Here you clear the failure.

**How you know it worked.** The high alarm goes out within 15 seconds and the relief valve stays shut. Pressure settles near 2236 psi (15.42 MPa).

If only a small share sticks, about 10 % or less, the pressure does not rise: the tank loses more heat than those heaters give.

Three things still take the power away: a level below 17 %, safety injection, and a loss of outside power. After the last two the heaters stay off until you press **AUTO** or **MANUAL** under **HEATER**. Then they come back at full power.

## 6.4 Which failure is it?

Start with the row that matches the first thing that moved.

| What you see | Look at | Probably |
|---|---|---|
| Pressure and pressurizer level fall together, containment pressure rises | 6.3.3 | A hole in the coolant loop |
| Pressure and pressurizer level fall together, steam generator level rises | 6.3.4 | A broken steam generator tube |
| Pressure falls, pressurizer level rises, subcooling falls | 6.3.6 | The relief valve is stuck open |
| Pressure falls, level steady, **PZR SPRAY** at 100 % | 6.3.9 | The spray is stuck open |
| Pressure falls slowly, **HTR PWR** at 0 % | 6.3.10 | The heaters failed |
| Pressure rises or stands high, **HTR PWR** at 100 % | 6.3.26 | The heaters are stuck on |
| Temperature and steam pressure fall fast, containment steady | 6.3.13 | A steam pipe broke outside |
| Temperature and steam pressure fall fast, containment pressure rises | 6.3.14 | A steam pipe broke inside |
| Pressure jumps up, turbine stopped, steam generator level fine | 6.3.15, 6.3.16 | The turbine tripped. If the steam dump stays shut, the condenser is lost |
| The same, and steam generator level falls quickly | 6.3.11 | Main feed is lost |
| Vacuum falls, nothing else moves | 6.3.17 | Air in the condenser |
| Coolant flow falls and the reactor trips | 6.3.7, 6.3.18, 6.3.19 | The pump stopped. If the heaters are off too, power was lost |
| Pressurizer level rises, **BORON CHEM** falls | 6.3.8 | Unwanted water |
| One reading moves and nothing agrees with it | 6.3.22 to 6.3.25 | A gauge failed |

The last row needs the most care. Every quantity on the board has effects elsewhere. If pressurizer level says the plant is losing water, pressure or charging must say so too. Believe two readings that agree before one that stands alone.
