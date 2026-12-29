# 2. The board: reactor side

**Revision:** 39  

This chapter covers the left half of the board: the rods, the instruments that count neutrons, the pressurizer, the water and boron controls, the coolant pump and the emergency systems. Chapter 3 covers the steam side.

## 2.1 How the board works
<!-- was 03 §14.1 -->

The drawing in the middle is the plant. Orange pipes carry hot water away from the reactor. Green pipes carry it back. The cards around the drawing hold the controls.

### 2.1.1 The six tiles

The row at the top shows the six readings that matter most.

| Tile | At full power | What it is |
|---|---|---|
| **REACTOR POWER** | 100 % | The rate of fission in the core |
| **AVG COOLANT TEMPERATURE** | 580 °F (304.4 °C) | The average of the hot and cold pipes |
| **SUBCOOLING MARGIN** | about 43 °F (23.9 °C) | How far the hottest water is from boiling |
| **PRIMARY PRESSURE** | 2235 psi (15.41 MPa) | The pressure of the reactor coolant |
| **PRESSURIZER LEVEL** | about 62 % | How full the pressurizer is |
| **STEAM GENERATOR LEVEL** | 65 % | How much water the steam generator holds |

The colored strip under each reading shows where it stands. Green is normal, yellow is close to an alarm and red is where the plant trips. A trip is an automatic shutdown.

Each of the six also draws a line of its last 10 minutes, in plant time. Soon after a start the line covers less.

The board reads gauges. A failed gauge shows a wrong number, and the automatic controls believe it. Section 4.3 explains how to notice.

### 2.1.2 Buttons, boxes and valves

- **Buttons.** The lit button is the setting in force.
- **Number boxes.** Type a number and press Enter, or use the small arrows. A box for a hand setting works only when **MANUAL** or **MAN** is lit. You may type the box's own unit after the number. If the box cannot take what you typed, it flashes red and a message says why. A number outside the box's range changes nothing: the old number stays, and the message gives the range. Two boxes, **RATE** and **WATER TEMP**, take the nearest number they allow instead, and the message says so.
- **Valves on the drawing.** A small button beside each valve says **OPEN** or **CLOSE**. It names what a press will do, not where the valve is now.
- **Scanner.** Point at anything on the board. The line under it says what the thing is. Click the line to see more.

### 2.1.3 AUTO and MANUAL

**AUTO** means the plant works the control for you. You choose the target, if the card has one. **MANUAL** or **MAN** means it stays where you put it, even if the plant needs something else. **OFF**, **STOP**, **SHUT** and **CLOSE** take the system out of use.

The rods have no **AUTO** on this plant. You move them.

On the **ECCS** and **AUX FEED WATER** cards, **AUTO** means ready. The pumps stand still until a safety signal starts them.

### 2.1.4 What the button colors mean

The color says whether the setting fits the plant at this moment. The same button can change color while you do nothing, because the plant changed.

| Color | Meaning | Example |
|---|---|---|
| Green | The setting fits the plant | Coolant pump **ON** |
| White | Off or isolated, and that is right | **ISOLATE** on the **RHR** card at power |
| Yellow | Not normal, but not dangerous | **MANUAL** on the **CHARGING** card |
| Red | Off when it should not be | **STOP** on the **ECCS** card when emergency injection is needed |
| Orange, flashing | A safety signal started the system and still holds it | **AUTO** on the **ECCS** card during emergency injection |

Several colors depend on how hot the plant is. Hot is above 350 °F (176.7 °C). Cold is below 200 °F (93.3 °C).

| Lit button | Hot | Between | Cold |
|---|---|---|---|
| Coolant pump **OFF** | Red | Yellow | White |
| **RHR** **ISOLATE** | White | Yellow | Red |
| **AUX FEED WATER** **STOP** | Red | White | White |
| **SPRAY** **OFF**, **HEATER** **OFF** | Yellow | Yellow | White |
| **ECCS** **STOP**, no injection needed | Yellow | Yellow | White |
| **CHARGING** **OFF**, level normal | Yellow | Yellow | White |

**CHARGING** **OFF** turns red when the pressurizer level is too low. The rod buttons follow another rule: yellow means the bank is moving. The lit rod speed is white and says only which speed you chose.

### 2.1.5 Warnings before a control acts

Three controls need two presses: **SCRAM**, **ROD MG**, and the button that closes the main steam valve. After the first press you have 3 seconds. If you do not press again, nothing happens.

Every other control acts on the first press. That includes the pressurizer relief valve, its block valve, the turbine **TRIP** and the coolant pump **OFF**.

There is one more warning. If putting a blocked trip back in service would trip the reactor at once, its button reads **RELEASE?**, then **CONFIRM?**.

The plant can also refuse. The control stays where it was and a message says why. A refusal does no harm.

## 2.2 Rods and SCRAM
<!-- was 03 §3.0 -->

The control rods absorb neutrons. Pulling them out raises power or temperature. Putting them in lowers it. They come in two groups, called banks.

- The **CONTROL** bank is the one you use to steer.
- The **SHUTDOWN** bank stays fully out while the reactor runs, ready to stop it.

Position is counted in steps: 0 is fully in and 627 is fully out. At full power the control bank stands at 606 and the shutdown bank at 627.

### 2.2.1 What you can do

| To do this | Do this |
|---|---|
| Move the control bank one step | Click **WITHDRAW** or **INSERT** under **CONTROL** |
| Move it a longer way | Hold the button. The bank stops when you let go |
| Choose the speed | Press **SLOW**, **MED** or **FAST** |
| Move the shutdown bank | Click **WITHDRAW** or **INSERT** under **SHUTDOWN**. One click sends it all the way |
| Stop the reactor | Press **SCRAM** twice |

### 2.2.2 What to watch

| Reading | What it tells you |
|---|---|
| **CONTROL ROD POSITION**, **SHUTDOWN ROD POSITION** | Steps out, of 627 |
| **ΔREF** | How far the average coolant temperature is from the target for the present load. Plus is too hot, minus is too cold |
| **STARTUP RATE** | How fast power is rising, in decades per minute (DPM). At 1 DPM, power grows ten times each minute |
| **REACTOR POWER** | Useful from about 1 % upward. Below that, read the counters in section 2.3 |

The target temperature is 547 °F (286.1 °C) at no load and 580 °F (304.4 °C) at full load.

### 2.2.3 The rods set temperature, the turbine sets power
<!-- was 03 §3.1, 03 §17.2 -->

When the generator is on the grid, the reactor follows the turbine. If the turbine takes more heat, the coolant cools. Cooler water slows neutrons better, so power rises until the two agree. Moving the rods then changes temperature, and power comes back to the load.

| What was done | What happened |
|---|---|
| At full power, 10 steps in | The coolant settled 2.6 °F (1.4 °C) cooler. Power stayed at 100 % |
| At full power, all the way out (21 steps) | The coolant settled 4.7 °F (2.6 °C) hotter. Power stayed at 100 % |
| Load cut from 100 to 80 MWe, rods left alone | Power fell to 79 %. The coolant became 16 °F (8.9 °C) hotter than its target |
| Then 60 steps in | The coolant cooled by 15 °F (8.3 °C), to within 3 °F (1.7 °C) of its target |

To hold the temperature on target:

1. Read **ΔREF**.
2. If it is plus, insert. If it is minus, withdraw. Move about four steps for each 1 °F (0.6 °C).
3. Wait two or three minutes before you move again.

With the generator off the grid, the rods change power directly. Use single clicks at **SLOW** and keep **STARTUP RATE** below 1 DPM. A high rate gives only an alarm. It does not stop the rods.

### 2.2.4 Rod speed
<!-- was 03 §3.2 -->

| Speed | Steps a minute | Full travel | Use it for |
|---|---|---|---|
| **SLOW** | 8 | 78 minutes | Starting the reactor, small corrections |
| **MED** | 48 | 13 minutes | Changing power |
| **FAST** | 72 | 8.7 minutes | Large moves |

One click is one step at any speed. The shutdown bank always moves at the **FAST** rate.

### 2.2.5 Limits on the rods
<!-- was 03 §3.3 -->

**Too far in.** The rods must stay far enough out that a trip still has enough of them left to drop. The lowest allowed position rises with power: 51 steps at 10 %, 224 at 50 % and 439 at 100 %. The alarm **Control Rods — Approaching Insertion Limit** comes 10 steps above it. **Control Rods — Insertion Limit** comes at it. Withdraw the bank, or add boron so that you can.

**All the way out.** The alarm **Control Rods — Fully Withdrawn, No Rod Authority Left** comes at the top. The rods can do no more. To strengthen the reaction further, lower the boron target. See section 2.5.

**When the plant refuses to withdraw.** Four things stop withdrawal. The button flashes red and the message names the cause.

- Power is above 103 %.
- During a startup, the **INTER RANGE** reading is equal to 20 % power and its trip is not blocked.
- The core is close to its overtemperature trip.
- The core is close to its overpower trip.

You can always insert, unless the reactor has tripped.

### 2.2.6 SCRAM
<!-- was 03 §3.5 -->

**SCRAM** drops every rod into the core. Use it when you are not sure the plant is safe.

1. Press **SCRAM**. It asks you to confirm.
2. Press it again within 3 seconds.
3. Check that both rod positions fall to 0 and **REACTOR POWER** falls.
4. Check that the steam generator has feedwater. The core still makes heat.

From full power, all rods were in within 4 seconds and **REACTOR POWER** read 6 % after 2 seconds. The core still made 8 % of its full heat after 10 seconds and 6 % after 30. That heat is why the cooling must go on. The turbine trips with the reactor.

### 2.2.7 After a trip

The button now reads **SCRAMMED**, with a line under it. The rods have no power, so **WITHDRAW** and **INSERT** do nothing until you reset the trip.

| The line reads | What to do |
|---|---|
| **TRIP SIGNAL STANDING** | Something still calls for a trip. Find it in the alarm list and correct it. If emergency injection started, stop it first (section 2.7) |
| **RODS NOT AT BOTTOM** | Wait until both banks read 0 |
| **PRESS TO RESET** | Press once. The rods stay in until you withdraw them |

Resetting does not restart the reactor.

### 2.2.8 If the rods do not drop

1. Hold **INSERT** under **CONTROL** at **FAST**. Click **INSERT** under **SHUTDOWN**. In this failure the rod drives still have power.
2. Press **ROD MG** twice. It cuts the power to the drives, and both banks fall.
3. Raise the boron target (section 2.5).

**ROD MG** does not count as a reactor trip, so the turbine keeps running. When it was pressed at full power, the coolant cooled and pressure fell. The reactor tripped on low pressure after 26 seconds. Press **SCRAM** as well. Press **RESTORE** to power the drives again once both banks are in.

## 2.3 Power, startup counters and trip blocks
<!-- was 03 §4.0, 03 §4.1, 03 §4.2 -->

Reactor power is more than a billion times larger at full power than when shut down. No one instrument can read all of it, so there are three. The **NUC INSTR** card holds two and the **REACTOR POWER** tile is the third.

| Reading | When it is useful | Unit |
|---|---|---|
| **SOURCE RANGE** | Shut down and early in a startup | Counts per second (cps) |
| **INTER RANGE** | From late in the startup to full power | Amperes (A) |
| **REACTOR POWER** | From about 1 % to full power | Percent |

The small numbers are written with an exponent. 1.0e-10 A is ten times larger than 1.0e-11 A.

The same card shows:

- **STARTUP RATE.** It turns yellow if the count is rising while the reactor is shut down.
- **Δ TEMP AVG**, the difference between the hot and cold pipes. It is about 59 °F (32.8 °C) at full power and shrinks with power.
- The margin in the corner, **OPΔT MGN** or **OTΔT MGN**. It shows how close the core is to its overpower or overtemperature trip, whichever is nearer. It is about 15 % at full power. At 3 % the rods cannot be withdrawn, and at zero the reactor trips.

### 2.3.1 From one counter to the next
<!-- was 03 §4.3, 03 §17.1 -->

Each low-range counter has its own trip. These trips protect a startup, and you must block each one as you pass it. If you forget, the reactor trips.

| Pressing this in **TRIP BLOCKS** | Stops this trip | Allowed when |
|---|---|---|
| **SR HIGH FLUX** | Source range at 1.0e5 cps | **INTER RANGE** is above 1.0e-10 A |
| **IR HIGH FLUX** | Intermediate range at a current equal to 25 % power | **REACTOR POWER** is above 8 % |
| **PR HIGH (LOW SETPT)** | Power at 35 % | **REACTOR POWER** is above 8 % |

**SR HIGH FLUX** also turns the source range detector off, so **SOURCE RANGE** shows a dash. Block it as soon as you may. It is allowed at about 3,100 cps. At a startup rate of 0.5 DPM the count reaches the trip 3 minutes later.

**IR HIGH FLUX** also removes the rod stop at 20 %.

The trip at 115 % power cannot be blocked. The alarm before it comes at 108 %.

### 2.3.2 Using TRIP BLOCKS
<!-- was 03 §4.4 -->

1. Press **TRIP BLOCKS** on the **ROD CONTROL** card. A list opens. The small number on the button counts the trips that are blocked now. Three is normal at full power.
2. Find the row. It shows the trip and the reading that allows the block.
3. Press **BLOCK**. The button then reads **BLOCKED**.
4. To put the trip back, press **BLOCKED**.

The plant puts the three startup trips back by itself as power falls. The source range trip returns when **INTER RANGE** falls below 5.0e-11 A, and its detector comes back on. The other two return below 8 % power. **TRIP BLOCKS** flashes when the plant has removed a block you did not remove. Open the list to see which one.

### 2.3.3 Two blocks for a cooldown

When you lower the pressure on purpose, two protections would act. Block them first.

| Row | What it would do | Allowed when |
|---|---|---|
| **PZR PRESS LO-LO** | Trip the reactor at 1775 psi (12.24 MPa) | Pressure is below 1973 psi (13.6 MPa) and power is below 8 % |
| **SI REACTOR TRIP** | Start emergency injection at 1715 psi (11.824 MPa) | Pressure is below 1973 psi (13.6 MPa) |

Both come back by themselves when pressure rises above 1973 psi. While **SI REACTOR TRIP** is blocked, neither a leak nor a broken steam line starts injection on low pressure. Only high containment pressure still does. Watch the pressure yourself.

### 2.3.4 The 1/M plot

**1/M PLOT** opens a chart that predicts where the reactor will become critical, which means the chain reaction keeps itself going. Withdraw some steps, let the count settle and add a point. Each point draws a line toward zero. Where it meets zero is the predicted rod position. The prediction improves as you get closer.

## 2.4 Pressurizer
<!-- was 03 §5.0, 03 §5.1, 03 §6.0 -->

The pressurizer sets the pressure of the reactor coolant. High pressure is what keeps the water liquid at 610 °F (321.1 °C). If the pressure falls far enough, the water boils and the fuel can lose its cooling.

It is a tall tank, part water and part steam, joined to the hot leg (the pipe that carries hot water away from the reactor). Heaters at the bottom boil water and raise the pressure. A spray of cooler water at the top condenses steam and lowers it.

### 2.4.1 What you can do
<!-- was 03 §5.2, 03 §5.3, 03 §6.1, 03 §6.2 -->

| To do this | Do this |
|---|---|
| Let the plant hold pressure | Set **SPRAY** and **HEATER** to **AUTO** |
| Change the pressure it holds | Type a new value in **SET PZR PRESSURE** |
| Lower pressure by hand | Set **SPRAY** to **MANUAL** and type a percent |
| Raise pressure by hand | Set **SPRAY** to **OFF**, set **HEATER** to **MANUAL** and type a percent |
| Open or close the relief valve | Press **OPEN** or **CLOSE** beside the valve marked **PORV** on the drawing |
| Stop a relief valve that will not close | Press **CLOSE** beside the block valve on the same line. One press shuts it |

The first four are on the **PRESSURIZER (PZR)** card. The valves are at the top of the pressurizer on the drawing.

### 2.4.2 What to watch
<!-- was 03 §5.4, 03 §6.3 -->

| Reading | Normal at full power | What it tells you |
|---|---|---|
| **PRIMARY PRESSURE** | 2235 psi (15.41 MPa) | The pressure of the whole coolant loop |
| **SUBCOOLING MARGIN** | about 43 °F (23.9 °C) | How far the hottest water is from boiling. Zero means it is boiling |
| **PRESSURIZER LEVEL** | about 62 % | How much of the tank is water. It is 25 % with the reactor hot and at no power |
| **HTR PWR** | 9 to 14 % | How hard the heaters are working. They replace the heat the tank loses |
| **PZR SPRAY** | 0 % | How much spray is flowing |
| **PORV** | CLOSED | What the relief valve was told to do, which may not be what it did |
| **SAFETY** | SHUT | Whether the safety valves are lifting. They have no control |
| Temperature beside the relief valve | 122 °F (50 °C) | It rises when steam is passing the valve |
| Pressure under the relief tank | 3 psig (0.02 MPa), measured from the pressure of the air | It rises while a relief valve is passing |

### 2.4.3 What happens at each pressure

This table is for the normal setting of 2235 psi. The rows marked * move with your setting. The others are fixed.

| Pressure | What happens |
|---|---|
| 2500 psi (17.24 MPa) | The safety valves open. They close at 2375 psi (16.375 MPa) |
| 2350 psi (16.20 MPa) | The reactor trips on high pressure |
| 2335 psi (16.10 MPa) * | The relief valve (PORV) opens. It closes at 2320 psi (15.996 MPa) |
| 2310 psi (15.93 MPa) * | Spray is fully open |
| 2300 psi (15.86 MPa) | Alarm: **Pressurizer Pressure High** |
| 2260 psi (15.58 MPa) * | Spray starts to open |
| 2235 psi (15.41 MPa) * | Your setting |
| 2210 psi (15.24 MPa) * | All heaters are on |
| 2149 psi (14.82 MPa) | Alarm: **Pressurizer Pressure Low** |
| 1800 psi (12.41 MPa) | Alarm: **Pressurizer Pressure Very Low** |
| 1775 psi (12.24 MPa) | The reactor trips on low pressure |
| 1715 psi (11.824 MPa) | Emergency injection starts and the heaters switch off |

If you set more than about 2250 psi (15.51 MPa), the reactor trips on high pressure before the relief valve can open.

### 2.4.4 Changing pressure
<!-- was 03 §5.1a -->

**With AUTO.** Type the new value in **SET PZR PRESSURE**.

- Going up is slow. In a 50 psi (0.345 MPa) rise, the first 33 psi (0.23 MPa) took about 3½ minutes and the whole rise took 25.
- Going down starts quickly, but AUTO stops spraying about 25 psi (0.17 MPa) above your setting. The tank then loses heat and pressure drifts down the rest of the way. A 50 psi drop took about 25 minutes.
- Go down in steps of 75 psi (0.52 MPa) or less. If your setting is about 95 psi (0.655 MPa) or more below the present pressure, the relief valve opens at once.
- The lowest setting is 1700 psi (11.72 MPa). To go lower during a cooldown, spray by hand.

**By hand.** Use a little spray and watch the pressure. Spray is much stronger than the heaters.

| At full power | What happened |
|---|---|
| Spray at 20 %, heaters in AUTO | Pressure fell 113 psi (0.78 MPa) in 10 minutes with every heater on |
| Spray at 100 %, heaters in AUTO | **Pressurizer Pressure Low** in 37 seconds. The reactor tripped in 3 min 27 s |
| Heaters at 100 %, spray OFF | Pressure rose about 16 psi (0.11 MPa) a minute, until the relief valve opened at 5 min 56 s |
| Heaters at 100 %, spray in AUTO | Pressure stopped at 2266 psi (15.62 MPa). The spray held it there |
| Heaters OFF, spray in AUTO | Pressure fell 112 psi (0.77 MPa) in an hour |

Put both back in **AUTO** when you finish.

### 2.4.5 When the heaters do nothing

| Cause | How to tell | What to do |
|---|---|---|
| You turned them off | **OFF** is lit | Press **AUTO** |
| Emergency injection started, or outside power was lost | Alarm: **Pressurizer Heaters Shed (Safety Injection)** | Press **AUTO** again, even if it is already lit. They do not come back by themselves |
| Pressurizer level is below 17 % | Alarm: **Pressurizer Level Low — Letdown Isolated, Heaters Cut** | Raise the level. The heaters can run again above 20 %. The alarm in the row above may be lit too |
| All AC power is lost | Alarm: **Station Blackout — AC Power Lost** | Nothing until power returns |
| The heaters have failed | None of the above | Stop any spray. Pressure falls about 112 psi (0.77 MPa) an hour at power, and you cannot raise it |

If **HTR PWR** shows power and pressure still will not rise, the heaters may be out of the water. They sit low in the tank and give less heat once the level is below 15 %. This happens when the level gauge is wrong and shows more water than there is.

If **HTR PWR** shows power while **OFF** is lit, the heaters are stuck on. Put the spray in **AUTO**, so that it holds the pressure against them. See section 6.3.26.

### 2.4.6 The relief valve is stuck open

This happened in the Three Mile Island accident. The **PORV** reading shows **CLOSED** because the valve was told to close. Steam is still leaving.

**How to tell**

- Pressure keeps falling with the heaters at full power.
- The temperature beside the valve passes 400 °F (204.4 °C) in about half a minute and stays high. After a normal lift it falls slowly.
- The relief tank pressure keeps rising.

**What to do**

1. Shut the block valve. This stops the leak even though the relief valve is still open.
2. Check that **SUBCOOLING MARGIN** and **PRIMARY PRESSURE** start to rise.
3. If emergency injection has started, leave it running until subcooling has recovered. Do not stop it because the pressurizer level is high. If the coolant is boiling, the level rises while the plant is losing water.
4. Press **HEATER AUTO** if the heaters were switched off.

**How long you have.** At full power, **Pressurizer Pressure Low** came 31 seconds after the valve stuck and the reactor tripped at 2 min 38 s. With the block valve shut at 1 minute, the reactor did not trip.

If you open the valve yourself, the opening is larger than in the failure. The reactor tripped after 38 seconds.

### 2.4.7 The spray is stuck open

Pressure falls with the heaters at full power, and **PZR SPRAY** stays at 100 % after you press **OFF**.

The heaters cannot keep up. The reactor trips in about 3½ minutes. Trip it yourself with **SCRAM** when you are sure, and leave emergency injection running.

The coolant pump drives this spray. After the trip, press **OFF** beside the pump and the spray stops within about 2 minutes. Pressure then held near 1650 psi (11.38 MPa). With the pump left on, it was down to 1253 psi (8.64 MPa) after 20 minutes. Without the pump the coolant circulates slowly by itself, so keep the steam generator fed.

### 2.4.8 Spray with the coolant pump stopped

The coolant pump normally pushes the spray water. With the pump stopped, the charging pumps can do it, but only when **SPRAY** is in **MANUAL**.

- It is weaker. At normal charging, 100 % in the box gives about 12 % on **PZR SPRAY**. More **CHARGING** makes it stronger.
- **AUTO** does nothing.
- Without charging flow there is no spray.

When spray is asked for and cannot flow, **PZR SPRAY** gives the reason:

| It reads | Why |
|---|---|
| **NO CHARGING** | The pump is stopped and no charging water is flowing |
| **MANUAL ONLY** | The pump is stopped and the spray is in **AUTO** |
| **PZR FULL** | The pressurizer has no steam left to condense |

### 2.4.9 On a cold plant

- The cold starting conditions begin with the spray **OFF** and the heaters in **MANUAL** at 8.9 %, enough to replace the heat the tank loses. **SET PZR PRESSURE** does nothing until you put the heaters in **AUTO**.
- Below 322 °F (161.1 °C) the relief valve opens at 425 psi (2.93 MPa) whatever you set, and closes at 410 psi (2.83 MPa). Cold steel is brittle, so the limit is lower. Keep pressure under 425 psi until the coolant is warmer than that.

### 2.4.10 How this differs from a real plant

- The board does not show whether the relief valve is really open. The crew at Three Mile Island did not have that either.

## 2.5 Coolant volume and boron
<!-- was 03 §7.0 -->

Two small flows keep the right amount of water in the reactor loop. The charging pump puts water in. Letdown takes water out. Both pass through the volume control tank on the drawing. Boron is dissolved in the same water. It absorbs neutrons, so it does slowly what the rods do quickly.

### 2.5.1 What you can do
<!-- was 03 §7.1, 03 §7.2, 03 §7.4 -->

| To do this | Do this |
|---|---|
| Let the plant hold the level | Press **AUTO** on the **CHARGING** card and **OPEN** on the **LETDOWN** card |
| Set the charging flow yourself | Press **MANUAL** on the **CHARGING** card. A box marked **CHG** appears. Type gallons per minute |
| Stop charging | Press **OFF** |
| Stop or start letdown | Press **SHUT** or **OPEN** |
| Change the boron | Type the new value on the **BORON** card and press Enter |
| Stop a boron change | Press **STOP** on the **BORON** card |

### 2.5.2 What to watch

At full power the flows on the tank read about 7 gpm (26 L/min) **CHARGING**, 12 gpm (45 L/min) **LETDOWN** and 5 gpm (19 L/min) **SEAL INJ**. Seal injection is water the charging pump sends to the coolant pump's shaft seals. It ends up in the loop too, so in and out balance.

**PRESSURIZER LEVEL** shows the result. The right level is not one number. Water swells as it warms, so the target rises from 25 % at no load to about 62 % at full power. The bracket marked **NORM** on the pressurizer shows the band that is right now.

A high level does not prove there is enough water. If the coolant boils, steam in the loop pushes water up into the pressurizer. Read **SUBCOOLING MARGIN** with it.

### 2.5.3 What happens at each level

| Pressurizer level | What happens |
|---|---|
| 87 % | The reactor trips, if power is above 8 % |
| 75 % | Alarm: **Pressurizer Level High** |
| 10 points above or below the target | Alarm: **Pressurizer Level Above Program** or **Pressurizer Level Below Program — make-up is not holding** |
| 17 % | Letdown shuts and the heaters switch off |
| 12 % | Alarm: **Pressurizer Level Very Low** |

At full power, two mistakes gave these times:

| What was done | What happened |
|---|---|
| **CHARGING** **OFF**, letdown open | The level fell about 2 points a minute. Letdown shut itself after 21 minutes |
| Charging at its maximum, 26 gpm (98 L/min), letdown **SHUT** | The level rose about 5 points a minute. The reactor tripped after 4 min 55 s |

### 2.5.4 Letdown
<!-- was 03 §7.3 -->

Letdown has no flow setting. The coolant pressure pushes the water out, so the flow falls as pressure falls.

After the cut at 17 %, the card reads **ISOLATED**. Raise the level with charging. Letdown does not come back by itself. When the level is above 20 %, press **OPEN**.

On a cold plant with shutdown cooling in service, **LETDOWN** can show a flow while **SHUT** is lit. The water is leaving through the shutdown cooling system.

### 2.5.5 Changing the boron
<!-- was 03 §7.5 -->

The unit is parts per million (ppm). More boron lowers power or temperature. Less raises it. At full power the plant starts at about 613 ppm.

1. Check that the charging pump is running. Without it nothing moves.
2. Type the target and press Enter. If you leave the box in any other way, nothing starts.
3. Watch **BORON STATUS**. It reads **BORATING** or **DILUTING**, with the amount still to go.
4. Watch **BORON CHEM**, the boron in the coolant now. It keeps moving for some minutes after the dose ends, while the last water mixes.

| At full power, rods left alone | What happened |
|---|---|
| 20 ppm more | It took about 10 minutes. The coolant cooled 11 °F (6.1 °C) and power fell to 97 % |
| 20 ppm less | It took about 30 minutes. The coolant warmed 8 °F (4.4 °C) and power stayed at 100 % |

Diluting is slower because plain water removes boron only by replacing coolant. The lower the boron, the longer it takes.

Change 5 or 10 ppm at a time and watch **ΔREF**. Use boron for slow changes, such as xenon after a load change (section 4.2), and to bring the rods back to a good position. Use the rods for quick ones.

If you dilute with the reactor shut down, **BORON STATUS** turns yellow. Diluting too far can start the reactor. If it flashes red, the neutron count is already rising: press **STOP** and add boron.

After emergency injection, read **BORON CHEM** before you type a target. The injected water holds 2500 ppm.

## 2.6 Coolant pump and flow
<!-- was 03 §8.1, 03 §8.2 -->

The reactor coolant pump (RCP) drives water through the core and the steam generator. This plant has one. Its buttons, **ON** and **OFF**, are on the **RCP FLOW** card beside the pump.

Do not stop it at power. **RCP FLOW** falls at once, and the reactor trips when flow is below 87 % and power is above 8 %.

| After pressing **OFF** at full power | **RCP FLOW** |
|---|---|
| 4.6 seconds: the reactor trips | about 81 % |
| 20 seconds | 42 % |
| 5 minutes | 6.5 % |
| 30 minutes | 5.3 % |

The flow does not reach zero. Hot water rises to the steam generator, cools and sinks back to the reactor. This is natural circulation, and it carried the heat left after the trip. It works only while the steam generator has water and the coolant is not boiling.

To restart, press **ON**. Flow was back at 100 % in 15 seconds. The pump cannot start without AC power.

If the coolant starts to boil, steam enters the pump and it shakes. The alarm is **Reactor Coolant Pump Cavitation**.

The moving streaks in the pipes show the flow. White bubbles in them are steam. With the pump off the streaks creep, and in an empty pipe there are none.

## 2.7 Emergency injection, accumulators, shutdown cooling

These three systems put water into the reactor or carry heat away when the normal ones cannot. At full power they stand ready and do nothing.

### 2.7.1 Emergency injection
<!-- was 03 §11.0 -->

The **ECCS** card (emergency core cooling system) runs the pumps that push borated water from the tank marked **ECCS TANK** into the loop. Leave it in **AUTO**.

In **AUTO**, any one of these starts the pumps:

- Primary pressure below 1715 psi (11.824 MPa).
- Steam pressure below about 328 psi (2.26 MPa), unless **SI REACTOR TRIP** is blocked.
- Containment pressure above 3.5 psig (0.024 MPa).

The same signal trips the reactor, shuts off main feedwater, starts auxiliary feedwater and switches the pressurizer heaters off. The alarm is **Safety Injection Actuated (emergency core cooling)**. **STOP** does not prevent the signal. It only keeps these pumps from starting, and **MODE** then reads **NOT AUTO**. If the pumps are called for while all AC power is lost, **MODE** reads **NO POWER** in red.

**How much water goes in depends on pressure.** The pumps cannot push against a high one.

| Primary pressure | Flow into the reactor |
|---|---|
| Above 1390 psi (9.58 MPa) | None. **MODE** reads **ARMED** |
| 1200 psi (8.27 MPa) | 52 gpm (197 L/min) |
| 1000 psi (6.895 MPa) | 81 gpm (307 L/min) |
| Below 515 psi (3.55 MPa) | 118 gpm (447 L/min) |
| Below 215 psi (1.48 MPa) | A second pump adds flow, up to 237 gpm (897 L/min) near zero pressure |

If **INJ FLOW** is small, the pumps are not broken. The pressure is high.

**Stopping it.** Stop only when **SUBCOOLING MARGIN** has recovered and the pressurizer level is steady. A high level alone is not a reason.

1. Wait 60 seconds from the start. Before that, **STOP** is refused and a message counts the seconds.
2. If the rods did not drop when the reactor tripped, put them in first (section 2.2.8). The reactor trip breakers are still closed, and **STOP** is refused until both banks read 0.
3. Press **STOP** once. It stops the pumps even if the pressure is still low.
4. **MODE** reads **NO AUTO**. No signal can start the pumps again until the reactor trip is reset. If you need them, press **START**.
5. After you reset the trip, press **AUTO**.

### 2.7.2 Accumulators
<!-- was 03 §11.1 -->

The accumulator is a tank of borated water under nitrogen at 665 psi (4.585 MPa). It needs no pump and no power. If primary pressure falls below the tank's pressure, the water flows in by itself. That happens only in a large leak, or in a cooldown when you forget the valve.

The **ACCUMULATORS** card shows the pressure, how full the tank is, and **ARMED**. The valve button is beside the tank.

In a normal cooldown, press **CLOSE** once pressure is below 1615 psi (11.135 MPa). An alarm reminds you: **Accumulators Still Lined Up — RCS Below Their Isolation Pressure**. When you heat up, press **OPEN** again.

### 2.7.3 Shutdown cooling
<!-- was 03 §11.2, 05 §PWR-T21 -->

Below about 350 °F (176.7 °C) the steam generator is a poor way to remove heat. The residual heat removal system (RHR) takes over. It pumps coolant through a heat exchanger and back.

| To do this | Do this on the **RHR** card |
|---|---|
| Put it in service | Set **HX SPLIT** to 7 %, then press **ALIGN** |
| Cool faster or slower | Raise or lower **HX SPLIT** |
| Take it out of service | Press **ISOLATE** |

- **ALIGN** is refused above 440 psi (3.03 MPa), because the pipes are built for low pressure. It is also refused while emergency injection runs, because the two share pumps.
- If pressure rises to 600 psi (4.14 MPa), the valve shuts by itself.

**HX SPLIT** is the share of the flow that goes through the heat exchanger. Keep **COOLDOWN RATE** within 100 °F/hr (55.6 °C/hr). Too fast strains the thick steel of the vessel.

| **HX SPLIT** | How fast the coolant cooled |
|---|---|
| 100 %, from 250 °F (121.1 °C) | 587 °F/hr (326.1 °C/hr) over 3 minutes |
| 30 %, near 220 °F (104.4 °C) | 65 °F/hr (36.1 °C/hr) |
| 10 %, near 217 °F (102.8 °C) | 21 °F/hr (11.7 °C/hr) |

As the water cools, the same setting removes less heat. Raise it a little at a time.

Section 5.5.6 gives the order of the steps on a cooldown.

## 2.8 Containment readings

The containment is the thick building around the reactor. It keeps steam and radioactive material inside if a pipe breaks. The **CONTAINMENT** card has one reading, **PRESSURE**, and no controls. It reads about 0 psig, which means the same pressure as the air outside.

**What it tells you.** A leak inside the building raises it. A broken steam generator tube does not, because that water goes out with the steam. When pressure is falling and you do not know where the water goes, look here first.

| Pressure | What the plant does |
|---|---|
| 3.5 psig (0.024 MPa) | Alarm: **Containment Pressure High (SI signal)**. Emergency injection starts, and the fan coolers start soon after |
| 30 psig (0.207 MPa) | Alarm: **Containment Pressure High-High (spray/MSLI)**. Water sprays inside the building and the main steam valve shuts |

You cannot start or stop the sprays or the fans yourself.

| At full power | What **PRESSURE** did |
|---|---|
| The largest pipe break | Passed 3.5 psig in 7 seconds and 30 psig in 5 minutes. It peaked at 34 psig (0.235 MPa) after 7½ minutes |
| A broken steam generator tube | Stayed at 0.0 psig for the 10 minutes watched |

**A relief valve that stays open.** Its steam goes to the relief tank first. If the tank reaches 100 psig (0.69 MPa), a disc in it bursts, the tank reading drops, and containment pressure starts to rise.

**Hydrogen.** If the fuel is badly overheated, its metal reacts with steam and makes hydrogen. The alarm **Containment Hydrogen Above Flammability Limit** comes at 4.1 %. It means the core has been damaged. To follow the amount, add it to the chart from the **Indications** tab.
