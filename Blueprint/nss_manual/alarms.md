# Alarm response

**RECONSTRUCTED 2026-12-30. This is not a ship's paper.** The ship's alarm instructions were in Operating Manual Volume 2, which has not been found. Windows and settings are read from the ship (record 23.2). **Actions are short pointers to the ship's own procedures: open the one named and follow it.** "None found" means no ship's instruction is in hand; nothing has been made up in its place.

**Any alarm:** acknowledge it, read the gauge behind the window, and compare a second instrument before acting. Several alarms together with falling air pressure (window 129): suspect the instrument air, EOP 4.

| Window | Alarm | Set at | First action | Ship's paper |
|---|---|---|---|---|
| 1 to 4 | Low cooling water flow, primary pumps P4, P3, P2, P1 | 25 gpm | Start the clock: 15 minutes at full speed, 30 at half (originals). All four together with low letdown flow: suspect a false containment isolation | EOP 5; EOP 7 |
| 5 | High level, intermediate cooling surge tank | 19 in | None found | POS intermediate cooling not found |
| 6 | Low level, intermediate cooling surge tank | 1 in | Open all makeup (CW-159V, 87V, 157V). If the level does not rise, shut down and start emergency cooling | EFP CW-47, E; EOP 5 |
| 7, 8 | High or low pressure, intermediate cooling | 60 / 25 psig | Control with CW-31V if CW-29V has failed | EFP CW-47, D |
| 9 | High temperature, intermediate cooler outlet | 100 F | Change to the other cooler | EFP CW-47, A |
| 10 | High temperature, seal surge tank | not read | Change to the standby seal cooler. Above 120 F at the cooler outlet with no spare: shut down | EFP PP-21 SL-37, J |
| 11, 12 | High or low level, seal surge tank | 55 / 40 in | Low: makeup by hand if PP-43V has failed | EFP PP-21 SL-37, G |
| 13 | High pressure, seal surge tank | 50 psig | None found | - |
| 14 | Low pressure, booster pump discharge | 50 psig | See that the standby pump has started | EFP PP-21 SL-37, I |
| 15 | High temperature, intermediate cooler inlet | 200 F | Change to the other cooler | EFP CW-47, A |
| 16, 17, 18, 38 | High hydrogen | 1 % | No flames or open lights | Standard Operations, A.5; EFP HA-26 |
| 19, 20 | High or low letdown flow | 25 / 10 gpm | Control by hand, or change valve. High is expected in a heatup | EFP PP-21 SL-37, D to F |
| 21 | Detector high voltage low | - | One channel lost: go on with the others, set SINGLE. Two lost: shut down | EFP NI-80, A |
| 22 | High containment pressure | 3 psig | Compare both containment gauges and primary pressure. Isolation follows at 5 psig | EOP 1; EOP 7 |
| 23, 24 | High letdown temperature or pressure | 130 F / 90 psig | Change to the other letdown cooler | EFP PP-21 SL-37, A |
| 25, 26 | High conductivity, sampling or purification | 15 / 2 micromho | Compare water before and after the ion exchanger; change the unit | EFP PW-51, B; POS PW-51 |
| 27 | High pressure, sampling letdown | 90 psig | None checked | EFP SA-24 |
| 28 | High pressure difference, effluent filters | 25 psi | Change filter, backflush | EFP PP-21 SL-37, C |
| 29 to 31 | Effluent condensing tank level or pressure | 35 / 24 in; 45 psig | A relief valve may be leaking. Find which | EFP PR-18, D |
| 32 | Booster pump cut off | 5 in | Restore surge tank level | EFP PP-21 SL-37, G |
| 33, 34 | Low temperature, starboard or port loop | 450 F | Fast fall: suspect a steam leak | EOP 3 |
| 35 | High pressure difference, seal strainer | 25 psi | Change to the other strainer | EFP PP-21 SL-37, M |
| 37 | Low pressure difference, seals over primary | 20 psi | See that the standby charge pump has started | EFP PP-21 SL-37, H and K; EOP 6 |
| 39, 40 | High flow, rod seals, in or out | normal + 10 / + 5 gpm | Suspect a broken seal or line | EOP 6 |
| 41 to 44 | Abnormal current, primary pump | 250 A | Pump tripped or not loaded: cut power to the limit for the pumps left | EFP PS-09 PE-15, A |
| 45, 65 | High level, boiler | +14 in | Feed by hand | EOP 11 for the opposite case |
| 46, 66 | Low level, boiler | -11.5 in | One boiler: secure that loop, under 50 % power. Both: scram | EOP 11 |
| 47, 63 | High pressure, boiler | 750 psig | Close to normal at hot shutdown. Take more steam or insert rods *(inferred)* | - |
| 48, 64, 81 | High steam flow | 142,000 each; 275,000 total | Expected above about 71 MW. Below it, suspect a steam leak | EOP 3 |
| 49, 50 | High average or outlet temperature | 520 / 527 F | Insert rods. Outlet scrams at 535 F | RC-04; Standard Operations, D |
| 51 | High pressurizer temperature | 650 F | Compare pressure | EFP PS-09 PE-15, K |
| 52, 60 | Low flow, loop | 42 % | Loop lost: one-loop operation. False if air is lost | EOP 8; EOP 4 |
| 53, 54 | High or low pressurizer level | 43 / 12 in | Other level transmitter; makeup by hand. Falling with normal makeup: leak | EFP PS-09 PE-15, J; EOP 1 |
| 55, 61 | High pressure, pressurizer or outlet | 1,900 / 1,915 psig | Spray by hand. Above 1,930 with PR-3V out: cut power | EFP PS-09 PE-15, F and I; EFP PR-18, A |
| 56, 62 | Low pressure, pressurizer or outlet | 1,585 psig | Check spray, vent and relief valves are shut. Scram at 1,505 | EFP PS-09 PE-15, G; EFP WL-39, C; EOP 1 |
| 57, 58 | Shield water tank level | 104 / 10 in | Low: open CW-42V | EFP SW-60, B |
| 59 | Abnormal pump combination | - | Set power to the pump card | EOP 8 |
| 67 | Equipment space hot | - | None checked | EFP RV-50 |
| 68 | **SCRAM** | - | See that every rod is in; keep the core cooled | RC-04, D; Standard Operations, F |
| 69 | Scram circuit connector removed | - | None found | - |
| 70 | Fast insertion | - | Find the cause. The operator may stop it only if the cause is gone | Standard Operations, C |
| 71, 72 | Accumulator liquid or low gas pressure | 7 cu in / 2,900 psig | Isolate that rod's channel; log it as not able to scram | EFP CRD-86, F |
| 73 | Low flow, rod system | not read | None found | - |
| 74 | Low hydraulic oil level | 10 in | Falling fast: oil leak, scram follows. About 2 inches a day: seepage | EFP CRD-86, F |
| 76 | Balance pressure failure | 970 / 600 psig | Control moves to the other valve by itself; limit rod movement | EFP CRD-86, G |
| 77, 78 | Hydraulic pressure or supply lost | 2,700 / 2,900 psig | See that the standby unit has started. Third failure scrams | EFP CRD-86, D |
| 79 | Rod motor hot | 356 F | Stop moving that rod. No inward movement: stuck rod, open its breaker | EFP CRD-86, A and B |
| 80 | Rod power undervoltage | 102 V | None checked | EFP ED-52 |
| 82 | Low total steam flow | 15,000 lb/hr | Normal when shut down. With low boiler level: feed lost | EOP 11; EOP 4 |
| 84 | Deaerator level | 108 / 80 in | Low: find the lost makeup or leak before the feed pumps lose suction | EFP PW-51, A.4; EOP 11 |
| 85, 86 | Main turbine oil | see window | Is the standby oil pump running? Oil lost: stop the shaft | SOP 4101 not found; *(inferred)* |
| 90 | Low steam pressure | see window | Feed lost, or a steam leak | EOP 11, A.1.d; EOP 3, A.2 |
| 95, 96 | Feed pump oil | see window | Start the other feed pump | EFP not found; *(inferred)* |
| 89 | High back pressure, main low pressure turbine | 5 psig | Main vacuum lost: check the circulating pump, scoop and air ejector; slow down | *(inferred)* |
| 87, 88, 91 to 94 | Turbine generators: temperature, back pressure, oil | see window | A generator in trouble: start both diesels and share load | EFP ED-52, A |
| 97, 98, 136, 145 | CO2 released | - | Keep people out | Emergency Plan 2 |
| 99 to 102, 114, 149 | Salt or chloride in water | see window | Find the leaking condenser or evaporator. Boilers over 1.0 ppm chloride for 48 hours, or over 5.0 at all: secure and cool down | POS PW-51; EFP PW-51 |
| 103 to 108, 130, 140 | Auxiliary diesels: oil, water, air, fuel | see window | Test the other diesel, put it on standby | EFP ED-52, G; EFP CA-SSA-85, G |
| 109 to 113, 115 to 118 | Steering gear and gyro pilot | see window | Bridge matter; no instruction found | - |
| 119 | Both upper void supply fans off | - | Bring temporary air from the passageways | EFP RV-50, B.2 |
| 144, 150 | Reactor space exhaust fan and filters | 6.5 in; 8.5 in of water | Start the emergency ventilation. Over 150 F: shut down and cool down | EFP RV-50 |
| 120 to 128 | Waste tanks, level or pressure | see window | Count the water; stop the source. Too much: shut down | EFP PD-31 |
| 129 | Low instrument air pressure | 70 psig | Standby compressor running? Loaded all the time at 80 or less: shut down, open tie NI-8V. Air lost: scram | EFP CA-SSA-85, A; EOP 4 |
| 131 to 135 | Elevators | - | Not a plant alarm | - |
| 137, 139 | Low vacuum, turbine generators | 25 in | As for a failing generator | EFP ED-52, A |
| 138, 146 | Water in containment | 8 ft 6 in; 3.5 in | Leak inside: find primary, steam or cooling water | EOP 1; EOP 3; EOP 5 |
| 141 | Vital power bus abnormal | - | One DC to AC set lost: isolate it. Both: the reactor scrams | EFP ED-52, D |
| 142 | Battery feeding the bus | - | One hour at most, and not under 112 volts | EFP ED-52, F |
| 143 | Nonvital loads dumped | - | Expected after a scram. Else a generator is lost: keep 1,500 kW or shut down | EFP ED-52, A; EOP 2 |
| 147 | Carbon filter hot | 150 F | None checked | EFP RV-50 |
| 148 | No words. Probably low vacuum in the reactor compartment, which is kept at 0.3 in | 0.27 in of water | Check the exhaust fan | POS RS-101 |
| 151 | Control system power bypass | - | None found | - |
| 152 | Reactor space, A deck, hot | 115 F | Compartment must stay at 120 F or less, or shut down | POS RS-101, B |
| 153 | Desurger temperature | not read | Heaters of the charge pump desurgers | none found |
| 154 | "F" bus failure | - | The rods drop. See that all are in | EOP 10; EFP ED-52 |
| 75 | RADIATION MONITOR (our reading of a lost label) | - | Read the channels at the radiation cabinet | POS RM-83 |
| 36, 83 | Spare; sewage tank | - | Not plant alarms | - |
