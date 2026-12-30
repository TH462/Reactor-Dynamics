### Shut the reactor down

Shut the reactor down from low power. You scram the reactor, which drops all the rods in and stops the turbine too. Then you check that the steam dump, a valve that sends steam straight to the condenser, is carrying away the heat the fuel still makes. Under 10 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at low power: Reactor power 9 to 30 %.

**2 Steps**

**2.1 Shut the reactor down.** (Reactor tab and Secondary tab, top of the control panel, diagram)

- 2.1.1 Press SCRAM twice within 3 seconds. It then reads SCRAMMED.
- 2.1.2 Check CONTROL and SHUTDOWN both read 0 of 627.
- 2.1.3 Wait for Reactor power to read below 5 % and Output below 5 MW.
- 2.1.4 If SG FEED on the Secondary tab shows an amber RESTORE button, leave it alone. The plant shut main feed off after the trip, and Auxiliary feed supplies the water.

**2.2 The fuel still makes heat. Send it to the steam dump. The plant is then in Mode 3, Hot Standby.** (Secondary tab, diagram)

- 2.2.1 Press AUTO under STEAM DUMP, even if it is already green. STEAM DUMP then reads HOLDS PRESSURE.
- 2.2.2 Wait for Reactor power to read below 1 %.
- 2.2.3 Check Steam pressure stays at 1015 to 1025 psi for 20 plant-seconds.
- 2.2.4 On the diagram: check Steam dump reads above 0 %. It is shown only while the steam dump is open.

**3 If something goes wrong**

**3.1 If the alarms "Reactor Trip" or "Turbine Trip / Low Steam Demand" come on when you press SCRAM.** (Top of the control panel)

- 3.1.1 Leave them, because you shut the reactor down on purpose.

The reactor is shut down in Mode 3, Hot Standby, and the heat the fuel still makes (decay heat) is going to the steam dump. "Cool the plant down" takes the plant to Mode 5, Cold Shutdown.
