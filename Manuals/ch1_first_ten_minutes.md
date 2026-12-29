# 1. The first ten minutes

**Revision:** 39  

This chapter has three short exercises: look at a running plant, change its load, and shut the reactor down. Nothing you do here is permanent.

## 1.1 Open and look around

The **Main Menu** opens with the page.

1. Click **Free Play**.
2. Leave **Hot Full Power (Mode 1)** selected.
3. Press **Start Free Play — PWR**. The plant starts running at once.

You are at full power, making 100 MWe of electricity. The drawing shows how:

- The reactor, at the left, heats water. A pump sends that water round a closed loop.
- The loop passes through the steam generator, the tall vessel in the middle. There it boils a second, separate supply of water.
- The steam turns the turbine, at the upper right. The condenser below it turns the steam back into water.

The loop water leaves the reactor at 610 °F (321.1 °C) and does not boil, because the pressurizer keeps it at high pressure. The pressurizer is the narrow tank between the reactor and the steam generator.

Point at anything on the board. The **SCANNER** line below the drawing says what it is.

The six tiles across the top are the readings to learn first:

| Tile | Reads about |
|---|---|
| **REACTOR POWER** | 100 % |
| **AVG COOLANT TEMPERATURE** | 580 °F (304.4 °C) |
| **SUBCOOLING MARGIN** (how far the water is from boiling) | 43 °F (23.9 °C) |
| **PRIMARY PRESSURE** | 2235 psi (15.41 MPa) |
| **PRESSURIZER LEVEL** | 62 % |
| **STEAM GENERATOR LEVEL** | 65 % |

## 1.2 Change the load

Ask the turbine for less electricity and see what the reactor does.

1. On the **TURBINE-GENERATOR** card, click the **LOAD** box, type 80 and press Enter.
2. Press **10×** under **Time Warp**, at the top right. Ten plant-minutes now take one minute.
3. Watch the tiles.

| | At the start | After 5 minutes | After 10 minutes |
|---|---|---|---|
| **OUTPUT** | 100 MWe | 90 MWe | 81 MWe |
| **REACTOR POWER** | 100 % | 90 % | 80 % |
| **AVG COOLANT TEMPERATURE** | 580 °F (304.4 °C) | 585 °F (307.2 °C) | 589 °F (309.4 °C) |
| **PRESSURIZER LEVEL** | 62 % | 63 % | 63 % |

The load moves 2 MWe a minute, the number in the **RATE** box. MWe means megawatts of electricity. The board and the walkthroughs write it as MW.

You changed only the turbine. The reactor followed by itself, and nobody moved the control rods, which absorb neutrons to slow the reactor:

1. The turbine took less steam, so less heat left the loop.
2. The loop water warmed up.
3. Warmer water slows the chain reaction, so power fell.
4. Power stopped falling when the reactor made as much heat as the steam carried away.

The water also swelled as it warmed. The change was slow enough for the plant to let the extra water out by itself, so the pressurizer level rose only a little.

Now type 100 in **LOAD** and press Enter. In about 10 minutes the output and power are back at 100, and the water has cooled to about 578 °F (303.3 °C).

This is the most useful thing to know about the plant. **The turbine sets the power. The rods set the temperature.**

## 1.3 Trip the reactor

A trip, or scram, drops every rod into the core at once. The plant does it by itself when a reading goes past a limit. You can also do it yourself.

1. Press **SCRAM** on the **ROD CONTROL** card. It changes to **CONFIRM?**.
2. Press it again within 3 seconds. It reads **SCRAMMED**.

The clock drops back to 1×. Watch the first minute at that speed:

| What you see | When |
|---|---|
| **REACTOR POWER** falls to 4 %, and **OUTPUT** to 0 | 5 seconds |
| **STEAM GENERATOR LEVEL** falls to about 39 %, then rises again | 15 seconds |
| The alarm **Pressurizer Pressure Low** comes on | 15 seconds |
| **PRIMARY PRESSURE** is lowest, near 2075 psi (14.31 MPa), then recovers | 40 seconds |
| **AVG COOLANT TEMPERATURE** is down to about 550 °F (287.8 °C) | 45 seconds |
| **PRESSURIZER LEVEL** is down to about 42 % | 45 seconds |

Several alarms come on. All of them are normal after a trip. The water cooled quickly, so it shrank, and that lowered both the level and the pressure.

**The chain reaction has stopped, but the heat has not.** The used fuel keeps making heat for days. Ten minutes after the trip it still makes about 7 MWt (megawatts of heat). The steam dump carries that heat to the condenser by itself. Most of this manual is about keeping that heat moving.

To run the plant again, press **Retry from just before** on the **Instructor** tab. The plant goes back to shortly before you pressed **SCRAM**. For a fresh start, press **Reset the plant** in the **Main Menu**.

## 1.4 Where to go next

| If you want to | Go to |
|---|---|
| Be guided one step at a time | **Main Menu**, **Walkthroughs**. **Startup Part 1** takes about 15 minutes |
| Break something | The **Inject Failure** tab. Try **Loss of Main Feedwater**, then read section 6.3 |
| Play a real accident | **Main Menu**, **Scenarios**. Read chapter 7 first |
| Know what a control does | Chapter 2 for the reactor side, chapter 3 for the steam side |
| Understand why the plant does what it does | Chapter 4 |
| Start it, stop it or change power yourself | Chapter 5 |
| Answer an alarm | Section 6.2 |
| Look up a number or a word | Chapter 8 |
