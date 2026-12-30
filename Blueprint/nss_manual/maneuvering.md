# Maneuvering and running at sea

**RECONSTRUCTED 2026-12-30. This is not a ship's paper.** The ship's own procedure, SOP 4101, has not been found. Every step below names its source; steps with no source are marked *(inferred)*. "Record" means `Blueprint/NS_SAVANNAH.md`.

## A. Standards

1. Average primary temperature: 508 F, plus or minus 2 F steady, plus or minus 5 F while maneuvering. *(RC-04, C.4)*
2. The reactor is under manual control. *(RC-04, C.3)*
3. Startup rate less than 1.0 decade per minute. *(RC-04, A.11)*
4. Control rods add or remove no more than about 50 cents of reactivity in one minute. *(RC-04, A.12)*
5. At or above base load, change power with the control group (A), and only inside its band. Move a shim group to bring the control group back to the middle of its band. *(RC-04, A.9, C.2)*
6. Average temperature under 500 F: use shim groups. Over 500 F: use the control group. *(RC-04, B.4)*

## B. Watch

1. Two operators during a maneuver: one on the reactor, one on steam and electrical. *(Record 15.5)*
2. The reactor operator watches, in this order: engine order telegraph; steam flow of each boiler; total steam flow; throttle positions; steam pressure and temperature; cold leg, hot leg and difference; neutron level; startup rate; coolant flow; rod group position; pressurizer level; average temperature. *(Record 15.5)*
3. By hand the rods move at one fixed speed, on or off, so throttle changes must be slower than under automatic control. *(Record 15.5)*

## C. Before the first bell

1. The plant is at 508 F and 1,765 psig, both turbine generators and the main turbine are warm, and startup is complete. *(Standard Operations, C; SOP 1101)*
2. One primary pump at least at full speed. *(Standard Operations, D; EOP 8, A.2.c)*
3. Turn START-RUN to RUN before the load needs it. START trips at 20 percent power, 16 MW. *(engine spec 6)* RUN needs an average temperature above 490 F. *(RC-04, A.10)* Ahead Full while maneuvering is worked out to need about 21 MW, so START will not carry it. *(derived: engine spec 5.8 has 20.7 MW)*
4. Main circulating pump running: the hull scoop does not cool the condenser while standing by or maneuvering. *(Record 14.6)*
5. Shaft turning gear off before steam is given to the turbine. *(inferred)*
6. Set the telegraph STATION IN CONTROL selector to MAIN CONTROL CONSOLE. *(plate, record 45.1; the setting is inferred)*

## D. Answering the telegraph

1. The bridge sends an order; the bell rings. Answer it on the console telegraph. *(inferred from the equipment, record 25.3)*
2. Orders: Stop, Stand By, Slow, Half, Full, ahead or astern; Finished With Engine. There is no Dead Slow. *(Record 25.3)*
3. Bring the shaft to the speed for the order. The four speeds are from a card on the ship; which word goes with which speed is inferred.

| Order | Shaft rpm | Knots |
|---|---|---|
| creep, below Slow | 10 | 2.1 |
| Slow | 20 | 4.2 |
| Half | 40 | 8.6 |
| Full, maneuvering | 60 | 13 |
| Sea speed, 1962 trials at 69.5 MW | 108 | about 21.8 |

4. If a THROTTLE WRONG DIRECTION lamp lights, close the throttle and compare the lever with the order. *(lamp: record 25.3; the action is inferred)*

## E. Going ahead

1. Open the AHEAD throttle slowly toward the ordered speed. Full travel takes 27 seconds at normal speed, 9 at emergency speed. *(BAW-1260 parameter list)*
2. Steam flow rises, steam pressure falls, average temperature starts down. *(plant behavior; engine spec T1)*
3. Withdraw the control group to hold 508 F, plus or minus 5. *(Standard Operations, D; RC-04)*
4. Stop the rods, wait, and read the average temperature again before the next move. *(inferred)*
5. When the shaft holds its speed, bring the temperature back to 508 F, plus or minus 2. *(RC-04, C.4)*

## F. Slowing or stopping

1. Close the throttle. Average temperature and steam pressure rise. *(plant behavior)*
2. Insert the control group to hold 508 F. *(Standard Operations, D)*
3. The steam dump can take steam the turbine no longer uses. The failure procedure uses it for load changes when relief valve PR-3V is out of service. *(EFP PR-18, A.3)* It shuts below 410 psig in the drum or above 5 psig in the condenser. *(record 12.6)*
4. Average temperature above 520 F alarms (window 49); reactor outlet above 527 F alarms (window 50), and above 535 F scrams. *(record 23.2, 37.1)*

## G. Going astern

1. Close the AHEAD throttle. *(inferred)*
2. Push the ASTERN GUARDIAN VALVE open. Without it the astern throttle does nothing. *(Record 14.6)*
3. Open the ASTERN throttle: 19 seconds at normal speed, 9 at emergency speed. *(BAW-1260 parameter list)*
4. Astern design power is 8,000 shaft horsepower at 53.5 rpm. *(Record 14.6)*
5. To go ahead again: close ASTERN, close the guardian valve, then open AHEAD. *(inferred)*

**Crash astern on the 1962 trials, from full ahead:** shaft stopped at 1 min 35 s, ship stopped at 4 min 2 s after 4,380 feet. *(Sea Trials; engine spec 5.8)*

## H. Building up to sea speed

1. All four primary pumps at full speed. *(card on the reactor panel, below)*
2. Raise the throttle in steps, rods following, never faster than A.4. *(inferred)*
3. Watch the high steam flow windows: 48 and 64 at 142,000 lb/hr for one boiler, 81 at 275,000 for both. They are dark at normal sea power, 70 MW, and lit at 80. *(record 23.2; panel spec 6.3)*
4. Under way, cool the main condenser with the scoop and stop the circulating pump. *(Record 14.6; the order is inferred)*
5. Xenon and fuel use move the average temperature slowly. Correct with small rod movements. *(Standard Operations, D)*

| Pumps running at full speed | Most power |
|---|---|
| 4 | 80 MW |
| 3 | 68 MW |
| 1 in each loop | 52 MW |
| 2 in one loop | 40 MW |

*(card on the reactor panel, record 34; engine spec 6)*

## I. Finished With Engine

1. Close both throttles and the guardian valve. *(inferred)*
2. Insert the control group as the load falls to base load. *(Standard Operations, D)*
3. Engage the shaft turning gear when the shaft has stopped. *(record 13.2; the moment is inferred)*
4. Below 16 MW, turn START-RUN to START. *(Standard Operations, E; 1961 gives 20 percent power)*
5. Go to "Port Operation" in Standard Operations, or to the shutdown in RC-04. *(those papers)*

## Not found

- How long to warm the turbine, and at what speed.
- Rod movement in inches for each order.
- The curve of the control band for group A.
- Who may answer the telegraph, and when control passes to the local throttle.
