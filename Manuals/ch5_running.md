# 5. Running the plant

**Revision:** 36  

This chapter takes the plant from cold to full power and back. It gives the reason for each stage, the limits, and what goes wrong. Chapters 2 and 3 describe the controls.

The walkthroughs in the **Main Menu** cover the same ground, one press at a time. Use a walkthrough the first time and this chapter when you do it alone.

| Stage | Walkthrough | Plant time | Section |
|---|---|---|---|
| Cold to hot | Startup Part 1 | 7½ hours | 5.2 |
| Hot to critical, and onto the grid | Startup Part 2 | 2 h 20 min | 5.3 |
| Low power to full power | Startup Part 3 | 60 minutes | 5.4 |
| Full power to low power | Shutdown Part 1 | 40 minutes | 5.4 |
| Low power to shut down | Shutdown Part 2 | a few minutes | 5.5 |
| Hot to cold | Shutdown Part 3 | 7 hours | 5.5 |

Times in this chapter are plant time. Speed up the clock for the long waits.

## 5.1 The five plant modes

A mode is a name for how hot the plant is and whether the reactor is running. It tells a crew which systems must be ready.

| Mode | Reactor | **Coolant temp** | What removes the heat |
|---|---|---|---|
| Mode 1, At Power | Above 5 % power | About 547 to 580 °F (286.1 to 304.4 °C) | The turbine |
| Mode 2, Startup | Critical, 5 % or less | About 547 °F (286.1 °C) | The steam dump |
| Mode 3, Hot Standby | Shut down | 350 °F (176.7 °C) or more | The steam dump |
| Mode 4, Hot Shutdown | Shut down | 200 to 350 °F (93.3 to 176.7 °C) | Shutdown cooling |
| Mode 5, Cold Shutdown | Shut down | Below 200 °F (93.3 °C) | Shutdown cooling |

Critical means the chain reaction keeps itself going without growing or shrinking. A reactor can be critical at any power, even one too small to warm the water.

The simulator has no separate Mode 2. Where it names the mode, it says Mode 3 until power passes 5 %.

Free play can start in Mode 1, 3 or 5. You pass through Mode 4 on the way up and on the way down.

The mode also changes the board. Button colors depend on it (section 2.1.4). On a cold plant the alarms for low temperature and low pressure count as expected.

## 5.2 Cold to hot
<!-- was 05 §PWR-T20 -->

Start from **Cold Shutdown (Mode 5)**. The coolant is at 122 °F (50 °C) and 363 psi (2.50 MPa). The goal is Hot Standby: 547 °F (286.1 °C) and 2235 psi (15.41 MPa), with the reactor still shut down.

The coolant pump does the heating. Its work ends up in the water as friction heat, about 60 °F (33.3 °C) an hour. The fuel adds a little: it still gives off decay heat from its last run, 90 days ago. The chain reaction plays no part.

| Time | Coolant | Pressure | What happens |
|---|---|---|---|
| 0 | 122 °F (50 °C) | 363 psi (2.50 MPa) | Pump on |
| 1 h 5 min | 200 °F (93.3 °C) | 315 psi (2.17 MPa) | Mode 4 begins |
| 3 h 5 min | 330 °F (165.6 °C) | 261 psi (1.80 MPa) | Heaters on |
| 3 h 20 min | 350 °F (176.7 °C) | 384 psi (2.65 MPa) | Mode 3 begins |
| 3 h 50 min | 380 °F (193.3 °C) | 600 psi (4.14 MPa) | Shutdown cooling shuts itself |
| 4 h | 391 °F (199.4 °C) | 665 psi (4.585 MPa) | Open the accumulator valve |
| 5 h 50 min | 500 °F (260 °C) | 1700 psi (11.72 MPa) | Pressure waits here |
| 6 h 35 min | 542 °F (283.3 °C) | 1730 psi (11.93 MPa) | Steam dump to **AUTO** |
| 7 h 20 min | 547 °F (286.1 °C) | 2200 psi (15.17 MPa) | Hot Standby |

### 5.2.1 Get ready

Do all of this in the first ten minutes, before the plant warms.

1. On the Primary pressure tab, press **ON** under **Reactor coolant pump**. Check that **Coolant flow** passes 90 %.
2. Press **FAST**. On the Reactor tab, click **WITHDRAW** under **Shutdown rods** once. The shutdown bank goes all the way out in about 9 minutes. It is out so that a trip has rods to drop.
3. Check that **TRIP** is lit on the Turbine tab and **CLOSE** under **Steam dump** on the Secondary tab. Any steam that leaves takes your heat with it.
4. Press **AUTO** under **Auxiliary feed** on the Secondary tab. The steam generator is already full enough, so **State** reads **HOLDING**.
5. Press **OPEN** under **Letdown** on the Primary inventory tab. Letdown is the path that lets coolant out.
6. On the Primary pressure tab, press **AUTO** under **Spray** and **OFF** under **Heaters**.
7. On the Primary inventory tab, type 0 in **Cooler flow** under **Cooldown system (RHR)**. RHR is residual heat removal, the shutdown cooling system. It reads 10 % at the start, just enough to carry away the decay heat. Above 0 % it cools the water you are trying to heat.

Letdown matters because the charging pump always adds water. On the cold plant that water leaves through the shutdown cooling system. That path closes by itself at 600 psi (4.14 MPa). After that, letdown is the only way out.

### 5.2.2 Warm first, then raise pressure

Wait for 330 °F (165.6 °C). Then press **AUTO** under **Heaters** on the Primary pressure tab.

Below 322 °F (161.1 °C) the relief valve (PORV) opens at 425 psi (2.93 MPa), because cold steel is brittle. If the heaters run before that, they push pressure up to the valve again and again.

Do not wait much longer either. With the heaters off, pressure falls slowly while the water warms, so **Subcooling** shrinks. It was 75 °F (41.7 °C) when the heaters came on at 330 °F.

**Pressure setting** can stay at 1700 psi (11.72 MPa), its lowest value. The heaters run at full power until pressure is close to it. From 330 °F that takes more than 2½ hours, because all the water in the tank has to be heated too.

### 5.2.3 Open the accumulator valve

The accumulator is a tank of borated water under gas pressure (section 2.7.2). On a cold plant its valve is shut.

On the Primary inventory tab, press **OPEN** under **Accumulator** once **Primary pressure** is above 665 psi (4.585 MPa), the pressure in the tank. Below that, the tank empties into the loop. Open it before 1615 psi (11.135 MPa), because above that pressure it has to be ready for a leak. You have about an hour and a half between the two.

The alarm **Accumulators Still Lined Up — RCS Below Their Isolation Pressure** comes on when you open the valve. It goes out at 1615 psi. **Accumulator** should then read **ARMED** and 100 %.

### 5.2.4 Wait at 1700 psi

Pressure stops at your setting while the pump goes on heating. **Pressurizer level** rises to about 52 % near 480 °F (248.9 °C), because water swells as it warms. Letdown takes the extra water out slowly. The level is back to 25 % when you reach Hot Standby.

Check that **Letdown** reads above 0 gpm. If it reads **ISOLATED**, press **OPEN** under **Letdown** on the Primary inventory tab.

The wait at 1700 psi protects you from a false start of safety injection. Above 1973 psi (13.6 MPa) the plant removes the blocks you see in **TRIP BLOCKS**. Injection then starts if steam pressure is below about 328 psi (2.26 MPa). Do not pass 1973 psi until steam pressure is well above 328 psi. Read it at **Pressure** under **Steam dump** on the Secondary tab. At the end of the heatup it is near 1020 psi (7.03 MPa).

### 5.2.5 Reach Hot Standby

At 542 °F (283.3 °C):

1. On the Secondary tab, check that **Dump setting** reads 1020 psi, then press **AUTO** under **Steam dump**. The dump now takes away the extra heat and holds the coolant at 547 °F.
2. Check that **AUTO** is lit under **Safety injection** on the Primary inventory tab. Its pumps put water back in an emergency. If it is not lit, press it.
3. On the Primary pressure tab, type 2235 in **Pressure setting**. The rise takes about 40 minutes.

**You are done when**

- **Coolant temp** reads 544 to 549 °F (284.4 to 287.2 °C)
- **Primary pressure** reads 2200 to 2270 psi (15.17 to 15.65 MPa)
- **Pressure** under **Steam dump** is near 1020 psi, and **Steam to air** reads 0 %
- **Startup rate** reads 0, and the **Source range** count is not rising
- **Accumulator** reads **ARMED**.

### 5.2.6 Limits, alarms and mistakes

The limit for heating is 100 °F (55.6 °C) an hour. The pump alone cannot reach it. The fastest hour was 62 °F (34.4 °C).

**Alarms to expect.** Four are lit from 350 °F on, when the plant counts as hot but is not yet at normal temperature and pressure: **Low Coolant Temperature**, **Pressurizer Pressure Low**, **Pressurizer Pressure Very Low**, and **Turbine Trip / Low Steam Demand**. **Pressurizer Level Above Program** follows near 400 °F (204.4 °C). All but the turbine alarm go out as the plant reaches its normal state.

| Mistake | What happened |
|---|---|
| Heaters in **AUTO** at the start, not at 330 °F | The relief valve first opened 8 minutes later. It opened 221 times in the next 77 minutes |
| Heaters left off | **Low Subcooling Margin** came after 4 h 20 min. The coolant boiled 20 minutes later, at about 392 °F (200 °C), and the pressurizer filled |
| Letdown left shut | The level began to rise once shutdown cooling had shut. The pressurizer was full after 5 h 40 min and the relief valve began to open |
| Accumulator valve forgotten | Nothing warns you. **OPEN** still works above 1615 psi, so press it as soon as you notice |

## 5.3 Hot to critical, and onto the grid

Start from **Hot Standby (Mode 3)**. The goal is a reactor at about 9 % power and a generator making 10 MWe.

If you have just shut down, the trip is still latched. Press **SCRAM** once to reset it. Press **FAST**. On the Reactor tab, click **WITHDRAW** under **Shutdown rods** once, and wait for 627. If **Main feed** on the Secondary tab reads **ISOLATED**, press **RESTORE**.

Power grows more than a hundred million times in this section, and almost none of it shows on **Reactor power**. You steer by two other instruments. **Source range** counts neutrons each second (cps). **Startup rate** shows how fast the count is growing, in decades per minute (DPM). At 1 DPM it grows ten times each minute.

### 5.3.1 Set the boron first

On the Reactor tab, type 920 in **Boron target** and press Enter. Wait until the word beside **Boron target** reads **HOLD**. From the menu start the boron rises from 719 ppm, which takes 70 minutes. After a heatup it falls from 938 ppm, in about half that time.

Boron decides where the rods stand when the reactor goes critical. At 920 ppm that is near 492 steps of 627. There is then enough rod above the core to shut the reactor down, and some left to pull. With too little boron the reactor goes critical with the rods still deep. Section 8.5 has the table for other values.

Leave the rods alone while the boron changes. Two things that add power at once are hard to follow.

Before you go on, check that **AUTO** is lit under **Auxiliary feed** and **Steam dump** on the Secondary tab, and under **Safety injection** on the Primary inventory tab.

### 5.3.2 Approach critical in stages

A shut-down reactor makes the count settle at a level. The closer it is to critical, the higher that level and the longer it takes to settle. So withdraw, wait, plot, and only then withdraw again.

**1/M PLOT** on the Reactor tab draws the prediction (section 2.3.4). Add the first point before any rod moves.

| Hold **WITHDRAW** under **Control rods** | At speed | Until | Rods stood at |
|---|---|---|---|
| First pull | **FAST** | **Source range** reads 7.0e2 | 390 |
| Second | **MED** | 1.4e3 | 441 |
| Third | **MED** | **Control rods** reads 465, then 3.0e3 | 467 |
| Fourth | **SLOW** | 7.0e3 | 485 |

After each pull, wait until **Startup rate** is +0.03 or less, then plot a point. If you plot while the count is still rising, the prediction comes out too high. That is the dangerous side, because you would pull too far.

### 5.3.3 Block the source range trip

The reactor trips at 1.0e5 cps unless you block that trip. When **Intermediate range** reads 1.0e-10 A, press **TRIP BLOCKS** on the Reactor tab, then **BLOCK** on the **SR HIGH FLUX** row. **Source range** then shows a dash. From here you read **Intermediate range**.

Do this before you move the rods again. When it was skipped, the reactor tripped within 3 minutes.

### 5.3.4 Go critical

1. Press **SLOW** and hold **WITHDRAW** until the bank is 3 steps short of the prediction. Then hold on until **Startup rate** reads +0.5.
2. Wait one minute. It should read +0.3 to +1.0 with the rods still. That steady rise tells you the reactor is past critical. Tap **WITHDRAW** or **INSERT** once if it is outside.
3. Wait for **Intermediate range** to reach 1.0e-8 A. Then insert about 16 steps, until **Startup rate** stays within 0.02 of zero.
4. Write down **Control rods**. This is the critical position. It was 492.

At this power the reactor does not warm the water, so nothing but the rods and boron changes the reaction. That makes it the right place to measure.

The limit is 1 DPM. Above it you get the alarm **Startup Rate High**, but the rods keep moving.

### 5.3.5 Up to 1 %, and the change of feedwater

Press **SLOW** and tap **WITHDRAW** one step at a time, a minute apart, until **Startup rate** holds above +0.15. About 7 taps do it. Then leave the rods alone. After 20 to 25 minutes **Reactor power** reads 1 % and **Startup rate** falls by itself. The fuel and water are warming now, and warmer water slows the reaction.

Stop at 1 % and change over the feedwater. Auxiliary feedwater is too small for more power.

1. On the Secondary tab, type 50 in **Feed by hand**. Wait for **Steam gen. level** to reach 60 %. This takes several minutes.
2. Press **AUTO** under **Main feed**.
3. Press **STOP** under **Auxiliary feed**, then **AUTO**. **State** reads **STANDBY**. The pumps are off, ready to start by themselves.

If you press **AUTO** under **Main feed** at 35 %, the control pumps in cold water to reach 65 %. The coolant fell 9 °F (5 °C) in a minute, and power rose with the rods still.

### 5.3.6 Onto the grid

1. Tap **WITHDRAW** twice, wait a minute, and repeat until **Reactor power** reads above 5 %. This is Mode 1.
2. Press **LATCH** under **Turbine** on the Turbine tab. Type 10 in **Load**.
3. **AUTO** under **Steam dump** on the Secondary tab turns yellow. Press it. It turns green and **Holds** reads **Coolant temp**.
4. Leave the rods still and watch power rise to about 9 %. The turbine took more steam, the coolant cooled by about 10 °F (5.6 °C), and the reactor followed.
5. When power is above 9 %, open **TRIP BLOCKS** on the Reactor tab. Press **BLOCK** on **IR HIGH FLUX** and on **PR HIGH (LOW SETPT)**. Check that both rows read **BLOCKED**. These two trips are for startups only.

### 5.3.7 What goes wrong

| Mistake | What happened |
|---|---|
| Both startup trips left unblocked, then **Load** raised to 40 MWe | The reactor tripped at 25 % power, 4 minutes later |
| Only **IR HIGH FLUX** blocked, then **Load** raised to 50 MWe | It tripped at 35 % power, 6 minutes later |
| Main feed off at 10 % power, auxiliary feed in **AUTO** | The steam generator emptied to 17 % and the reactor tripped after 7½ minutes |

If critical comes far from where the prediction said, insert the bank and find the reason. The usual ones are boron that is not where you think, and xenon after a recent trip (section 4.2.2). Xenon is a gas made in the fuel that absorbs neutrons.

## 5.4 Change power

One rule covers every power change: **the turbine sets the power.** Change **Load**, and the reactor follows by itself (section 1.2). Then use the rods to bring the temperature back to its target. Going up, lower the boron first, so that the water starts a little warm.

**ΔREF** is the distance from that target. Boron does the slow, large part of the work, so that the rods stay where they can move both ways.

### 5.4.1 Raising power

1. Check that both startup trips read **BLOCKED** in **TRIP BLOCKS** on the Reactor tab, and that **AUTO** is lit under **Main feed** on the Secondary tab. On the Turbine tab, set **Load rate** to 2.
2. On the Reactor tab, type 900 in **Boron target**. Wait until **ΔREF** reads above +5.0 °F (+2.8 °C), about 7 to 12 minutes.
3. Type 90 in **Load**, then 860 in **Boron target**.
4. Press **SLOW** under **Control rods**. If **ΔREF** falls below −7.0 °F (−3.9 °C), hold **WITHDRAW** until it reads above −3.0 °F (−1.7 °C), then let go. Above +7.0 °F (+3.9 °C), hold **INSERT** until it reads below +5.0 °F (+2.8 °C), then let go.
5. At 90 MWe set **Load rate** on the Turbine tab to 1, then **Load** to 100. From here, withdraw when **ΔREF** is below 0.0 °F (0.0 °C), until it reads above +2.0 °F (+1.1 °C).
6. At 100 MWe keep **ΔREF** between −5.0 and +3.0 °F (−2.8 and +1.7 °C).

This climb took 60 minutes:

| **Output** | **Boron** | **Control rods** | Target temperature |
|---|---|---|---|
| 10 MWe | 916 ppm | 507 | 550 °F (287.8 °C) |
| 30 MWe | 898 ppm | 507 | 557 °F (291.7 °C) |
| 50 MWe | 872 ppm | 507 | 564 °F (295.6 °C) |
| 75 MWe | 863 ppm | 537 | 572 °F (300 °C) |
| 90 MWe | 861 ppm | 567 | 577 °F (302.8 °C) |
| 100 MWe | 861 ppm | 607 | 580 °F (304.4 °C) |

Do not raise **Load rate**. At 5 MWe a minute the water shrinks faster than the boron can warm it, and **Pressurizer level** can fall below 17 %. The plant then shuts letdown and switches the heaters off (section 3.4.3).

Make the last rod withdrawals before 98 MWe. Above 103 % power the rods will not withdraw.

**Pressurizer Pressure Low** may come on during the climb. It goes out as the water warms.

### 5.4.2 Holding full power

After a climb, xenon builds up and cools the plant. With nothing done, the coolant fell from 580 to 570 °F (304.4 to 298.9 °C) in the first hour. The turbine valve was fully open after 40 minutes. After 4 hours the plant made only 77 MWe.

Dilute the boron by 10 ppm first, and later by 20 ppm at a time. After 20 ppm at once with the rods left alone, the core came close to its overtemperature trip.

Press **SLOW** and keep **Coolant temp** between 575 and 588 °F (301.7 and 308.9 °C). Below 575 °F, hold **WITHDRAW** until it reads 577 °F (302.8 °C). Above 588 °F, hold **INSERT** until it reads 586 °F (307.8 °C). Then let go. Over 3 hours this took 3 or 4 holds. The build-up slows over the next day.

### 5.4.3 Lowering power

1. On the Turbine tab, set **Load rate** to 5. The climb leaves it at 1. Then raise **Boron target** on the Reactor tab. From a long run at full power, type 680. Otherwise type a number 30 above **Boron**.
2. Lower **Load** one stage: 75, 50, 30, then 15 MWe. Below 50 MWe set **Load rate** to 2.
3. Once a minute, tap **INSERT** 3 to 5 times if the coolant is still above its band. The **Coolant temp** number is green inside the band.
4. Hold the load for 2 minutes after each stage, until the temperature is back.

| **Load** | **Boron** | **Control rods** | Coolant |
|---|---|---|---|
| 100 MWe | 613 ppm | 606 | 580 °F (304.4 °C) |
| 75 MWe | 633 ppm | 579 | 575 °F (301.7 °C) |
| 50 MWe | 653 ppm | 544 | 565 °F (296.1 °C) |
| 30 MWe | 680 ppm | 539 | 550 °F (287.8 °C) |
| 15 MWe | 680 ppm | 527 | 552 °F (288.9 °C) |

A **Load rate** above 5 arms the steam dump, which then holds reactor power up (section 3.4.3).

### 5.4.4 What goes wrong

| Mistake | What happened |
|---|---|
| **Load** typed straight from 10 to 100 at **Load rate** 5, **Boron target** at 855, rods tapped once a minute | The pressurizer fell below 17 % after 4 minutes and letdown shut. The rods were fully out at 17 minutes. The water then warmed and swelled with no way out, and the reactor tripped at 87 % level after 45 minutes |
| The same, but **OPEN** pressed on **Letdown** at 6 minutes | The plant reached 100 MWe after 30 minutes, with the rods fully out on the way |
| The first one again, with the boron left at 917 ppm | The rods were fully out at 17 minutes and output stopped at 75 MWe |
| **Load** typed straight from 100 to 15, rods left alone | The coolant reached 597 °F (313.9 °C). The reactor stayed near 57 % and sent the steam to the dumps. It tripped on low steam generator level at 23 minutes |

## 5.5 Shut down and cool down

First lower the power to 15 MWe (section 5.4.3). A trip from full power also shuts the plant down, but it changes the temperature of the metal much faster.

### 5.5.1 Shut down to Hot Standby

1. Press **SCRAM** twice. Both banks drop. The turbine trips with the reactor, so **Output** and **Load** both go to 0.
2. Press **AUTO** under **Steam dump** on the Secondary tab, even if it is green. **Holds** changes from **Coolant temp** to **Steam pressure**, and the dump holds steam pressure at 1020 psi (7.03 MPa).
3. Check that **Pressure** under **Steam dump** stays near 1020 psi and that the dump is a little open. That is the heat the fuel still makes.

The coolant settles at 547 °F (286.1 °C). Auxiliary feedwater starts by itself and main feed shuts. **Main feed** reads **ISOLATED**. Leave it. **Steam gen. level** drifts down to about 37 % over the next hour and stays there.

You can stay here as long as you like. This is Mode 3.

### 5.5.2 Add boron before you cool

Cold water strengthens the chain reaction. A reactor that is safely shut down when hot can start again when cold.

On the Reactor tab, type 938 in **Boron target**. Do not start to cool until **Boron** reads 880 ppm. It rises about 3 ppm a minute. From 719 ppm the wait was 58 minutes.

This was tried without the boron, at 719 ppm, with the shutdown bank out and the control bank in. The alarm **Source Counts Rising at Shutdown** came after 2 hours. The reactor went critical near 400 °F (204.4 °C) and tripped on the source range at 2 h 34 min.

### 5.5.3 Block the low-pressure protection

Falling pressure looks like a leak to the plant. You are about to lower it on purpose.

1. On the Primary pressure tab, type 1900 in **Pressure setting**. The relief valve opens for a few seconds, because the new setting is far below the present pressure.
2. When pressure is below 1960 psi (13.514 MPa), open **TRIP BLOCKS** on the Reactor tab. Press **BLOCK** on **PZR PRESS LO-LO** and on **SI REACTOR TRIP**. Check that both rows read **BLOCKED**. Without these blocks, safety injection starts later in the cooldown.
3. Press **STOP** under **Safety injection** on the Primary inventory tab.

From here on a real leak will not start injection on low pressure. You are the protection. Watch **Subcooling** and **Pressurizer level**.

### 5.5.4 Cool with the steam dump

On the Secondary tab, type 120 in **Dump setting**. The dump lowers the steam pressure, and the coolant follows it at 60 °F (33.3 °C) an hour. Cooling from 547 to 347 °F (286.1 to 175 °C) took 3 h 25 min.

The limit is 100 °F (55.6 °C) an hour. The dump in **AUTO** keeps inside it. In **MAN** you can pass it in minutes.

Leave the pressure setting at 1900 psi (13.10 MPa) meanwhile. The steam generator stops being useful near 341 °F (171.7 °C), where water boils at 120 psi (0.827 MPa). Shutdown cooling must take over there.

### 5.5.5 Lower the pressure and shut the accumulator

Shutdown cooling has thin pipes. You cannot connect it above 440 psi (3.03 MPa).

1. On the Primary pressure tab, type 1700 in **Pressure setting**, its lowest value. The relief valve opens briefly again.
2. Press **OFF** under **Heaters**.
3. Type 50 in **Spray by hand**, press Enter, then press **MANUAL** under **Spray**. More would leave you less time for the valve.
4. When pressure is below 1600 psi (11.032 MPa), press **CLOSE** under **Accumulator** on the Primary inventory tab. Check that it reads **ISOLATED**. Above 1615 psi (11.135 MPa) the plant refuses.
5. Keep the spray on until pressure is below 413 psi (2.85 MPa). If you stop early, the hot metal of the pressurizer raises it again.

**You have about 8 minutes for the valve.** Pressure falls from 1615 to 665 psi (11.135 to 4.585 MPa) in that time. Below 665 psi the tank pushes its water into the loop, and nothing stops it.

When the valve was forgotten, the pressurizer was full within 10 minutes of passing 665 psi. The boron rose from 938 to 1139 ppm. The tank had lost a quarter of its water, and nothing on the board refills it.

If **Pressurizer level** passes 80 %, lower the spray.

### 5.5.6 Cool with RHR

Shutdown cooling, **Cooldown system (RHR)** on the Primary inventory tab, now takes the heat.

1. On the Primary inventory tab, set **Cooler flow** to 7 % first. It may read 100 %, which cools the plant several times faster than the limit (section 2.7.3).
2. Press **ALIGN**.
3. Press **OFF** under **Reactor coolant pump** on the Primary pressure tab.
4. Press **STOP** under **Auxiliary feed** on the Secondary tab. RHR removes the heat now.
5. Leave the spray in **MANUAL** at 50 %. Its water now comes from the charging pumps.
6. When pressure is below 330 psi (2.275 MPa), press **OFF** under **Spray** on the Primary pressure tab. It took 10 to 26 minutes.

**Do not leave the spray on.** It goes on lowering the pressure for hours, and the coolant pump needs about 335 psi (2.31 MPa) to start again. After **OFF**, pressure rises to 370 to 380 psi (2.55 to 2.62 MPa). That is normal and stays under the 440 psi limit.

Meanwhile hold **Cooldown rate** between −50 and −90 °F/hr (−27.8 and −50 °C/hr) with **Cooler flow**. Read the rate every 10 minutes and change **Cooler flow** by 3 points at a time. As the water cools, the same setting removes less heat, so you raise it as you go.

The **Cooler flow** you need depends on how much heat the fuel still makes. A plant that has been shut down for a long time needs about 11 % at first. After a recent run at full power it needs more.

From 341 °F to 199 °F (171.7 to 92.8 °C) took 2 hours. Below 200 °F (93.3 °C) you are in Mode 5.

### 5.5.7 Leave the cold plant ready

- **Cooldown system (RHR)** stays on **ALIGN**, with **Cooler flow** above 0 %. The fuel still makes heat, and nothing else removes it.
- **Accumulator** reads **ISOLATED** and 100 %.
- **Spray** and **Heaters** are **OFF**. Pressure is about 375 psi (2.586 MPa) and falls slowly.
- If the trip has not been reset, press **SCRAM** once.
- If the shutdown bank is out, press **FAST**, then click **INSERT** under **Shutdown rods** on the Reactor tab once.
- Press **CLOSE** under **Steam dump** on the Secondary tab and set **Dump setting** back to 1020 psi. If you leave 120, the dump will cool the plant during the next heatup.

### 5.5.8 Alarms and mistakes

**Alarms to expect.** **Pressure Relief Valve Open** at each new pressure setting. **Pressurizer Pressure Low** until the plant is cold. **Low Coolant Temperature** below 532 °F (277.8 °C). **Condenser Hotwell Level High** after an hour or two. **Shutdown Cooling Not In Service — RHR Not Aligned in Mode 4 or 5** below 350 °F, until you press **ALIGN**. **Accumulators Still Lined Up — RCS Below Their Isolation Pressure**, until you shut the valve.

| Mistake | What happened |
|---|---|
| Pressure lowered with 50 % spray and no blocks set, plant at 547 °F | The reactor protection tripped after 1½ minutes and injection started a minute later. After 35 minutes the pressurizer was full of water |
| Cooling started before the boron | The reactor started by itself (section 5.5.2) |
| Accumulator valve left open | The tank emptied into the loop (section 5.5.5) |
| **Cooler flow** set to 100 % | The coolant cooled at several times the limit (section 2.7.3) |

If you meant to restart soon, stop at Hot Standby. Going cold and back takes more than 14 hours.
