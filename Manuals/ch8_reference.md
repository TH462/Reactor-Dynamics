# 8. Reference

**Revision:** 39  

Tables to look things up in. Every pressure is absolute, as on the board. A real plant's gauges mostly read about 14.7 psi (0.101 MPa) lower and say psig. US units come first, with metric in parentheses.

## 8.1 Normal readings at full power

<!-- check:normal-values -->
| Parameter | At full power |
|---|---|
| Reactor power | **100 %** |
| Electrical output | **100 MWe** |
| Primary pressure | **2235 psi (15.41 MPa)** |
| Tavg (average coolant temperature) | **580.3 °F (304.6 °C)** |
| Thot / Tcold (hot and cold pipes) | **609.7 / 550.8 °F** (320.9 / 288.2 °C) (difference 58.9 °F / 32.7 °C) |
| Pressurizer level | **62 %** |
| Steam Generator level | **65 %** |
| Secondary steam pressure | **826 psi (5.696 MPa)** |
| Subcooling margin | **42.2 °F (23.4 °C)** |
| Control bank position | **96.7 %** withdrawn (606 of 627 steps) |
| Core inventory (water in the loop) | **100 %** |
| Decay heat just after a trip | **6.2 %** of full power |

## 8.2 Trips, blocks and rod stops

### 8.2.1 What trips the reactor

"High" means the plant trips when the reading goes above the value, "low" when it falls below. Most trips wait half a second to 2 seconds, so that a short swing of the reading does not cause one.

<!-- check:trips -->
| Reading | Side | Trips at | Notes |
|---|---|---|---|
| Power range (high) | high | **115 %** | Cannot be blocked |
| Power range (low setpoint) | high | **35 %** | For startup. Block it above 8 % power |
| Intermediate range | high | **25 %** power, as a current (2.08e-3 A) | For startup. Block it above 8 % power |
| Source range | high | **1e5 cps** | For startup. Block it above P-6 |
| Primary pressure | high | **2350 psi (16.20 MPa)** | Ends most losses of cooling at power |
| Primary pressure | low | **1775 psi (12.24 MPa)** | Can be blocked below 1972 psi (13.6 MPa) and 8 % power |
| Primary pressure (SI trip, PI-3) | low | **1715 psi (11.824 MPa)** | Emergency injection starts. Any injection signal also trips the reactor |
| PZR level (PI-8) | high | **87 %** | Active above 8 % power |
| SG level | low | **17 %** | Also starts auxiliary feedwater |
| SG level (P-14) | high | **90 %** | Trips the turbine and shuts main feedwater. It does not trip the reactor directly |
| RCS loop flow | low | **87 % of rated** | Active above 8 % power |
| **Overtemperature ΔT (OTΔT)** | margin | margin at **0 %** | The core is too hot for its pressure. Cannot be blocked |
| **Overpower ΔT (OPΔT)** | margin | margin at **0 %** | The fuel is making too much heat. Cannot be blocked |

The last two compare the difference between the hot and cold pipes with a limit that moves with temperature and pressure. The board shows the smaller margin.

### 8.2.2 What allows or removes a block

These levels are called permissives. The number is the name used in the industry.

<!-- check:permissives -->
| Name | Level | What it does |
|---|---|---|
| **P-6** | Intermediate range at **1e-10 A** | You may block the source range trip. The block ends by itself below 5e-11 A |
| **P-7** | Power at **8 %** | Above it, the trips on low flow and high pressurizer level are active |
| **P-10** | Power at **8 %** | Above it, you may block the two startup power trips. The blocks end by themselves below it |
| **P-11** | Primary pressure at **1972 psi (13.6 MPa)** | Below it, you may block the two low-pressure trips. The blocks end by themselves above it |
| **P-12** | Average temperature at **543 °F (283.9 °C)** | Below it, the steam dump is held shut. It is released 2 °F (1.1 °C) higher, by **MAN**, or by a lower **DUMP SETPOINT** for a cooldown |

### 8.2.3 What stops the rods

<!-- check:rod-stops -->
| Rod stop | You cannot withdraw when | Notes |
|---|---|---|
| **Power range high flux** | power is above **103 %** | Cannot be blocked |
| **Intermediate range high flux** | the current is above **20 %** power | Removed by the intermediate range block |
| **Overtemperature ΔT** | the margin is **3 %** or less | Ends above 3.5 %. The load also drops 5 % every 30 seconds until it does |
| **Overpower ΔT** | the margin is **3 %** or less | The same |
| **Insertion** | never blocked | You can always insert, unless the reactor has tripped |

## 8.3 What the plant does by itself

### 8.3.1 Pressures, levels and what follows

SI is short for safety injection, the pumps that force water into the plant after a break, and the signal that starts them. HPI is its high-pressure pump, AFW is auxiliary feedwater and MFW is main feedwater.

<!-- check:esf -->
| Function | Set at | What happens |
|---|---|---|
| Open PORV | **100 psi (0.69 MPa)** above **SET PZR PRESSURE** | Normally 2335 psi (16.10 MPa). It shuts 15 psi (0.103 MPa) lower |
| Open PZR safety | **2500 psi (17.24 MPa)** | It shuts at 2375 psi (16.375 MPa) |
| LTOP — open PORV (cold plant) | **425 psi (2.93 MPa)** | On a cold plant the relief valve opens here instead. It shuts at 410 psi (2.825 MPa) |
| LTOP arming | **322 °F (161.1 °C)** or colder | The cold setting above comes into force by itself |
| Full spray flow | **7.6 lbm/s (3.45 kg/s)** | None when the pressurizer is full of water |
| Letdown isolation | Pressurizer level at **17 %** | Letdown shuts and the heaters switch off. Heaters can run again above 20 %. Open letdown yourself |
| HPI start (Safety Injection) | Primary pressure at **1715 psi (11.824 MPa)** | The pumps start if **ECCS** is in **AUTO** |
| HPI start (SI on low steam pressure) | Steam pressure at **328 psi (2.26 MPa)** | The same. **SI REACTOR TRIP** blocks this start too |
| **SI backup (containment)** | Containment at **18.1 psi (0.125 MPa)**, 3.5 psig on the card | The same. Cannot be blocked |
| Feedwater isolation (on SI) | Primary pressure at **1715 psi (11.824 MPa)** | Any SI signal that stands for 32 seconds shuts main feedwater |
| **Fan coolers, safety realign** | Any SI signal, such as containment at 18.1 psi (0.125 MPa) | The containment fans change to accident cooling |
| **Containment spray** | Containment at **44.7 psi (0.308 MPa)**, 30 psig on the card | Water sprays inside the building |
| **MSLI (containment leg)** | Containment at **44.7 psi (0.308 MPa)** | The main steam valve shuts and stays shut |
| MSLI (high-high steam flow, coincident with SI) | Steam flow above **1.55** times normal, with SI | The main steam valve shuts |
| H₂ flammability alarm | **4.1 %** hydrogen | An alarm only |
| AFW start | Steam generator level at **17 %** | The pumps start if **AUX FEED WATER** is in **AUTO**. The valve opens fully below 28 % and shuts at 38 % |
| AFW start (loss of MFW) | Both main feed pumps lost above **5 %** power | The same |
| MFW isolation + AFW start (P-4) | Coolant below **554 °F (290 °C)** after a reactor trip | Main feedwater shuts and auxiliary feedwater starts |
| Main feedwater isolation (P-14) | Steam generator level at **90 %** | Main feedwater shuts |
| Turbine trip (SG hi-hi / P-14) | Steam generator level at **90 %** | The turbine trips |
| Turbine trip (vacuum) | **20 inHg (67.7 kPa)** | The turbine trips and cannot be latched below this |
| Turbine trip (circulating water) | Both cooling-water pumps stopped, 0 running | The turbine trips at once |
| Turbine trip (overspeed) | **1980 RPM** | Never reached here. This turbine does not turn faster than 1800 RPM |
| Steam dump condenser interlock (C-9) | Condenser pressure at **7.6 inHg (25.7 kPa)**, about 22.3 inHg (75.5 kPa) of vacuum | The steam dump is held shut. It is released at about 24.9 inHg (84.3 kPa) of vacuum |
| Steam dump (pressure mode) | **1020 psi (7.03 MPa)** | With the turbine tripped and **AUTO** pressed again, the dump holds steam pressure here |
| Steam dump (trip-open mode) | Fully open **33.1 °F (18.4 °C)** above 547 °F (286.1 °C) | On a turbine trip it opens by coolant temperature |
| **Atmospheric dump (ADV)** | **1055 psi (7.27 MPa)** | lets steam out to the air, capacity 9 % of rated steam flow, the steam the plant makes at full load |
| Open SG safety | **1099 psi (7.58 MPa)** | The first safety valve opens. It shuts at 1063 psi (7.33 MPa) |
| SR re-energize assist | Intermediate range below **5e-11 A** | The source range block ends and its counter comes back on |

### 8.3.2 How the pressurizer holds pressure in AUTO

These move with **SET PZR PRESSURE**. The pressures at the normal setting are in section 2.4.3.

| Distance from the setting | What happens |
|---|---|
| 75 psi (0.52 MPa) above | Spray fully open |
| 25 psi (0.17 MPa) above | Spray starts to open |
| 15 psi (0.10 MPa) above, to 15 psi below | The small heaters go from off to full |
| 25 psi (0.17 MPa) below | All heaters on |

An SI signal or a loss of outside power switches the heaters off. Press **HEATER** **AUTO** to get them back.

## 8.4 Starting conditions

These four are the choices for free play. The scenarios in chapter 7 have their own starts. The readings are taken about a minute after the start.

<!-- check:initial-conditions hot_full_power low_power hot_zero_power cold_shutdown -->
| Reading | Hot Full Power | At Power — power ascension | Hot Standby | Cold Shutdown |
|---|---|---|---|---|
| Plant MODE | 1 | 1 | 3 | 5 |
| Reactor power (%) | 100 | 9.6 | 0 | 0 |
| Generator output (MWe) | 100 | 10 | 0 | 0 |
| Tavg °F (°C) | 580.3 (304.6) | 550.0 (287.8) | 547.2 (286.2) | 122.0 (50.0) |
| Primary pressure psi (MPa) | 2236 (15.42) | 2229 (15.37) | 2234 (15.40) | 365 (2.52) |
| Subcooling margin °F (°C) | 42 (23.4) | 98 (54.6) | 104 (58.0) | 314 (174.4) |
| PZR level (%) | 62 | 28 | 25 | 25 |
| SG level (%) | 65 | 65 | 37 | 65 |
| SG / steam pressure psi (MPa) | 826 (5.70) | 997 (6.87) | 1020 (7.03) | 1.8 (0.012) |
| Boron (ppm) | 613 | 917 | 719 | 938 |
| Control bank (steps of 627) | 606 | 507 | 0 | 0 |
| Xenon (% of full-power amount) | 100 | 0 | 0 | 0 |
| Turbine | on the grid | on the grid | tripped | tripped |
| Coolant pump | running | running | running | stopped |
| Cooling | steam generator | steam generator | steam dump | shutdown cooling (RHR) |

- At **At Power — power ascension**, xenon builds from the start. Expect to correct for it over the next two days.
- **Hot Standby** and **Cold Shutdown** are a plant at the end of a long outage: it ran at full power and shut down 90 days ago. The xenon is gone. The fuel still makes 0.08 % of full power in decay heat, about 230 kW. At **Cold Shutdown** shutdown cooling carries it away with **HX SPLIT** at 10 %.
- The **SUBCOOLING MARGIN** tile stops at 149 °F (82.8 °C), so it reads 149 at **Cold Shutdown**.
- **Cold Shutdown** has the pressurizer heaters in **MANUAL** at 9 % and the spray **OFF**. **SET PZR PRESSURE** does nothing until you press **AUTO** on **HEATER**. The accumulator valve is shut and both low-pressure blocks are in place.

## 8.5 Boron table

The table gives the boron at which the reactor is just critical, which means the chain reaction keeps itself going. It is for a reactor with no xenon, the shutdown bank fully out and 2235 psi (15.41 MPa).

<!-- check:ecc -->
| Tavg | Control bank in (0) | 25 % out (157) | 50 % out (314) | 75 % out (470) | All out (627) |
|---|---|---|---|---|---|
| 122 °F (50.0 °C) | 829 | 890 | 987 | 1096 | 1171 |
| 200 °F (93.3 °C) | 800 | 861 | 958 | 1062 | 1135 |
| 250 °F (121.1 °C) | 780 | 841 | 939 | 1040 | 1112 |
| 300 °F (148.9 °C) | 760 | 821 | 919 | 1018 | 1088 |
| 350 °F (176.7 °C) | 739 | 801 | 898 | 996 | 1064 |
| 400 °F (204.4 °C) | 717 | 779 | 877 | 974 | 1039 |
| 450 °F (232.2 °C) | 693 | 755 | 854 | 952 | 1015 |
| 500 °F (260.0 °C) | 664 | 727 | 828 | 929 | 993 |
| 545 °F (285.0 °C) | 622 | 691 | 800 | 909 | 977 |
| 546.8 °F (286.0 °C) | 620 | 689 | 799 | 908 | 977 |

**To predict where the reactor will start:**

1. Read **AVG COOLANT TEMPERATURE** and **BORON CHEM**.
2. Find the row nearest your temperature.
3. Find the two columns your boron lies between. Critical is between those two rod positions.

**Example.** The coolant is at 547 °F (286.1 °C) with 920 ppm. In the last row, 920 lies just above 908. Critical is a little above 470 steps. The plant goes critical at 492.

If there is xenon in the core, critical comes with the rods further out than the table says. Use the **1/M PLOT** as you withdraw. If critical comes far from where you expected, insert the bank and find out why before you try again.

**Never dilute a cold plant to the boron of a hot one.** With the control bank in, the reactor is critical at 829 ppm at 122 °F (50 °C), but only at 620 ppm when hot. Boron that is safe hot can start a cold reactor. Heat up first, then dilute.

**How far from starting is it?** At **Cold Shutdown** with 938 ppm, **REACTIVITY** reads about −4,990 pcm with every rod in. With the shutdown bank out it reads about −1,310 pcm. Withdrawing that bank uses up most of the distance. It is out so that a trip has rods to drop.

## 8.6 Limits

| Limit | Value | If you pass it |
|---|---|---|
| Heating or cooling the coolant | 100 °F (55.6 °C) an hour | Alarm. Thick steel is strained when it changes temperature too fast |
| Startup rate | 1 DPM (power grows tenfold each minute) | Alarm only. Nothing stops the rods |
| How far in the control bank may be | Rises with power, section 2.2.5 | Alarm. Too little is left to drop in a trip |
| Pressure on a cold plant | 425 psi (2.93 MPa) below 322 °F (161.1 °C) | The relief valve opens |
| Shutdown cooling | Open below 440 psi (3.03 MPa). Shuts itself at 600 psi (4.14 MPa) | The pipes are built for low pressure |
| Accumulator valve in a cooldown | Shut below 1615 psi (11.135 MPa), before 665 psi (4.585 MPa) | An alarm reminds you. Below 665 psi the tank empties into the loop |
| **RATE**, how fast the load moves | 1 to 200 MWe a minute, normally 2 | A cut faster than 5 makes the steam dump ready to open (**ARMED**), and it opens |
| Fuel cladding, the metal tube around the fuel | 2200 °F (1204.4 °C), or 17 % of it oxidized | The fuel is damaged |
| Fuel | 5120 °F (2826.7 °C) | The fuel melts |

| Rods | Value |
|---|---|
| Speed: **SLOW**, **MED**, **FAST** | 8, 48 and 72 steps a minute |
| Time to drop in a trip | Shutdown bank 2 seconds, control bank 2½ seconds |
| What they are worth | Control bank 4,068 pcm, shutdown bank 3,676 pcm |

## 8.7 Procedure codes

Walkthroughs, messages and the board use these codes. N is a normal procedure, T a change from one plant mode to another, E a failure. **Read** names the section of this manual.

| Code | Name | Read |
|---|---|---|
| PWR-N01 | Heat up, Cold Shutdown to Hot Standby | 5.2 |
| PWR-N02 | Hot Standby, getting ready | 5.2 |
| PWR-N03 | Approach to critical | 5.3 |
| PWR-N04 | Low-power operation | 5.3 |
| PWR-N05 | Turbine and generator onto the grid | 5.3 |
| PWR-N06 | Raise power to 100 % | 5.4 |
| PWR-N07 | Raise power | 5.4 |
| PWR-N08 | Lower power | 5.4 |
| PWR-N09 | Hold full power: boron and xenon | 5.4.2 |
| PWR-N10 | Pressurizer pressure | 2.4 |
| PWR-N11 | Pressurizer level | 2.5 |
| PWR-N12 | Steam generator level | 3.1 |
| PWR-N13 | Coolant pump | 2.6 |
| PWR-N14 | Normal shutdown | 5.5 |
| PWR-N15 | Cooldown to Cold Shutdown | 5.5 |
| PWR-N16 | A day on the grid | 5.4.5 |
| PWR-T03 | Hot Standby to At Power | 5.3 |
| PWR-T20 | Cold Shutdown to At Power | 5.2 to 5.4 |
| PWR-T21 | At Power to Cold Shutdown | 5.5 |
| PWR-E01 | Loss of Main Feedwater | 6.3 |
| PWR-E02 | RCP Trip | 6.3 |
| PWR-E03 | Turbine Trip | 6.3 |
| PWR-E04 | Loss of Offsite Power | 6.3 |
| PWR-E05 | Station Blackout | 6.3 |
| PWR-E06 | Steam Generator Tube Rupture | 6.3 |
| PWR-E07 | PORV Stuck Open | 6.3 |
| PWR-E08 | PORV Indicator Stuck Closed | 6.3 |
| PWR-E09 | Small-break LOCA (cold leg) | 6.3 |
| PWR-E10 | Loss of Circulating Water | 6.3 |
| PWR-E11 | Degraded HPI | 6.3 |
| PWR-E12 | Auxiliary Feedwater Failure | 6.3 |
| PWR-E13 | Failure to Scram (ATWS) | 6.3 |
| PWR-E14 | Pressurizer Spray Stuck Open | 6.3 |
| PWR-E15 | Pressurizer Heaters Failed | 6.3 |
| PWR-E16 | SG Overfeed / Overcooling | 6.3 |
| PWR-E17 | Continuous Rod Withdrawal | 6.3 |
| PWR-E19 | Main Steam Line Break, downstream of the main steam valve | 6.3 |
| PWR-E19u | Main Steam Line Break, upstream of the main steam valve | 6.3 |
| PWR-E20 | Tavg Sensor Drifting | 6.3 |
| PWR-E21 | Pressurizer Level Sensor Stuck | 6.3 |
| PWR-E22 | Pressurizer Level Sensor Failed Low | 6.3 |
| PWR-E23 | Reactor Coolant Pump Seal Leak | 6.3 |
| PWR-E24 | Cold Water Injection | 6.3 |

## 8.8 Word list

| Word | Meaning |
|---|---|
| **Accumulator** | A tank of borated water under gas pressure. It empties into the loop by itself if pressure falls far enough |
| **ADV** | Atmospheric dump valve. Lets steam out to the air when the condenser cannot take it |
| **AFW** | Auxiliary feedwater. The backup water supply to the steam generator. **AUX FEED WATER** on the board |
| **ATWS** | Anticipated transient without scram. The reactor should trip and the rods do not drop |
| **AUTO, MANUAL** | In **AUTO** the plant works the control. In **MANUAL** or **MAN** you do |
| **Block** | To switch off one trip on purpose, when the plant allows it |
| **Block valve** | A second valve on the relief line. Shut it to stop a relief valve that will not close |
| **Boron** | Dissolved in the coolant. It absorbs neutrons. Adding it is borating, thinning it is diluting |
| **Charging** | The flow of water into the reactor loop |
| **Cladding** | The metal tube around the fuel |
| **Cold leg, hot leg** | The pipe carrying coolant to the reactor, and the pipe carrying it away |
| **Circulating water** | Outside water that cools the condenser |
| **Condenser** | Turns used steam back into water, under a vacuum |
| **Containment** | The thick building around the reactor |
| **Control bank** | The rods you move to control the reactor |
| **Coolant** | The water that carries heat from the fuel. It stays at high pressure so that it does not boil |
| **cps** | Counts per second, from the source range counter |
| **Core** | The part of the reactor that holds the fuel |
| **Critical** | The chain reaction keeps itself going at a steady rate. It is the normal state of a running reactor |
| **CVCS** | Chemical and volume control system: charging, letdown and boron |
| **Decay heat** | Heat the fuel still makes after the reactor is shut down |
| **DPM** | Decades per minute, the unit of startup rate. At 1 DPM power grows ten times each minute |
| **ECCS** | Emergency core cooling system: the injection pumps and the accumulator |
| **Fan coolers** | Fans that cool the air inside the containment |
| **Feedwater** | Water pumped into the steam generator to be boiled |
| **Governor** | The valve that lets steam into the turbine |
| **gpm** | Gallons per minute |
| **Heat sink** | Whatever takes the reactor's heat away. Usually the steam generator |
| **Hold** | To keep a rod button pressed. The bank moves until you let go |
| **Hotwell** | The bottom of the condenser, where the water collects |
| **HPI, LPI** | High-pressure and low-pressure injection. The two kinds of emergency pump |
| **inHg** | Inches of mercury, the unit of condenser vacuum. About 30 is a perfect vacuum |
| **Insertion limit** | The furthest in the control bank may be at a given power |
| **Intermediate range** | The neutron detector used between the source range and the power range. It reads in amperes (A) |
| **Letdown** | The flow of water out of the reactor loop |
| **Load** | The electricity you ask the generator to make |
| **LOCA** | Loss-of-coolant accident. Water is leaving the reactor loop through a hole |
| **LTOP** | Low-temperature overpressure protection. The lower relief setting on a cold plant |
| **Margin** | The distance between a reading and its limit |
| **Mode** | One of the stages between cold and full power. Section 5.1 lists them |
| **MSIV** | Main steam isolation valve, called the main steam valve here. Shuts off the steam line |
| **MSLI** | Main steam line isolation. The signal that shuts the main steam valve |
| **MW** | Megawatt. The reactor makes 300 MWt of heat, the generator 100 MWe of electricity |
| **Narrow range** | The part of a tank a level gauge covers. 0 % on the gauge is not an empty tank |
| **Natural circulation** | Coolant moving by itself after the pump stops, because hot water rises |
| **OPΔT, OTΔT** | Overpower and overtemperature trips. They use the difference between the hot and cold pipes |
| **pcm** | A unit of reactivity. 1,000 pcm is 1 % |
| **Permissive** | A level that decides whether a trip can be blocked. P-10 is one |
| **PORV** | Power-operated relief valve. Lets steam out of the pressurizer when pressure is high |
| **Power range** | The neutron detectors used at power. They read in percent |
| **ppm** | Parts per million, the unit of boron |
| **Pressurizer (PZR)** | The tank that sets the pressure of the reactor coolant |
| **Primary, secondary** | The reactor's own water, and the separate water that becomes steam |
| **Program** | The target for a reading that changes with load, such as pressurizer level |
| **PRT** | Pressurizer relief tank. Catches what the relief and safety valves let out |
| **psi, psig** | Pounds per square inch. psi is absolute here. psig is measured from the pressure of the air |
| **RCP** | Reactor coolant pump |
| **RCS** | Reactor coolant system: the loop, the reactor, the pressurizer and the pump |
| **Reactivity** | How far the chain reaction is from balance. Plus means growing, minus means dying away |
| **RHR** | Residual heat removal. The shutdown cooling system, for a cool plant at low pressure |
| **RPM** | Turns per minute, the turbine's speed. Normal is 1800 |
| **Runback** | An automatic cut in the turbine's load |
| **Safety valve** | A spring valve that opens on high pressure without any signal |
| **SBO** | Station blackout. All AC power is lost |
| **SCRAM, trip** | A fast shutdown. All rods drop into the core. A turbine can trip too: its steam is shut off |
| **Seal injection** | Water the charging pump sends to the coolant pump's shaft seals |
| **Setpoint** | The value a control tries to hold, or at which something acts |
| **SG** | Steam generator. Reactor heat boils the secondary water there |
| **SGTR** | Steam generator tube rupture. Reactor water leaks into the steam side |
| **Shrink, swell** | The steam generator gauge falls or rises for a moment when steam flow changes, though the amount of water did not change that way |
| **Shut down** | The chain reaction is not going. The fuel still makes heat |
| **Shutdown bank** | Rods kept fully out, ready to drop |
| **SI** | Safety injection. The pumps that force water into the plant after a break, and the signal that starts them |
| **Source range** | The most sensitive neutron counter, for a shut-down reactor |
| **Startup rate (SUR)** | How fast power is changing, in DPM |
| **Steam dump** | Sends steam straight to the condenser, past the turbine |
| **Step** | The smallest move of a rod bank. Full travel is 627 steps |
| **Subcooling margin** | How far the hottest water is from boiling |
| **Tailpipe** | The pipe behind the relief valve. It gets hot when steam passes |
| **Tavg, ΔREF** | Average coolant temperature, and its distance from the target for the present load |
| **Three-element control** | Feedwater control that uses level, steam flow and feed flow |
| **Vacuum** | How far the condenser is below air pressure. More is better |
| **Void** | Steam in water that should be liquid |
| **Xenon** | A gas made in the fuel that absorbs neutrons. It builds up after power drops, then fades |
