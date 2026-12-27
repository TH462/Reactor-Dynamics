# 2. The board: reactor side

**Revision:** 36  

This chapter covers how the board works, then the reactor side. Chapter 3 covers the steam side.

## 2.1 How the board works
<!-- was 03 §14.1 -->

The board has three parts: a row of six readings across the top, the plant diagram under it, and one control panel to the right of the diagram. Drag the line between the two to make the panel wider or narrower. Every control is in the panel. There are none on the diagram. A phone has the same three parts, one above the other (section 2.1.7).

**The diagram always shows the real plant:** the water, the steam, the leaks and where each valve stands. Orange pipes carry hot water away from the reactor. Green pipes carry it back. The numbers are gauges, and a failed gauge shows a wrong number. The automatic controls believe it. Section 4.3 explains how to notice.

**A leak is drawn where the hole is:** at the cold pipe, inside the steam generator, at the shaft of the coolant pump or on the steam line. More flow draws a larger jet, and the jet is gone when the flow stops.

### 2.1.1 The six readings

| Reading | At full power | What it is |
|---|---|---|
| **Reactor power** | 100 % | The rate of fission in the core, as a share of full power |
| **Coolant temp** | 580 °F (304.4 °C) | The average of the hot and cold pipes |
| **Subcooling** | about 43 °F (23.9 °C) | How far the hottest water is from boiling |
| **Primary pressure** | 2235 psi (15.41 MPa) | The pressure of the reactor coolant |
| **Pressurizer level** | about 62 % | How full the pressurizer is |
| **Steam gen. level** | 65 % | How much water the steam generator holds |

Each reading is a gauge. The same four colors are used in every part of it.

| Color | Meaning |
|---|---|
| Bright green | Best |
| Dull green | Acceptable |
| Yellow | Past an alarm limit |
| Red | Past a trip limit. A trip is an automatic shutdown |

- **The number** is the reading now, in the color of its zone.
- **The line** shows the last three minutes. The colored bands behind it are the zones. A line that moves toward a yellow band shows that an alarm is coming. Some limits change with the state of the plant. After a trip, for example, the limit on **Reactor power** drops from 115 % to 25 %. The older part of the line keeps the bands it was drawn on.
- **The bar** at the bottom shows the whole range, and a small arrow marks the reading. Its colors show where each zone lies, and they are there all the time. A number at an end is the limit where the red zone begins. For **Primary pressure** these are 1775 psi (12.24 MPa) and 2350 psi (16.20 MPa). **Reactor power** and **Subcooling** have one number, and **Coolant temp** has none.
- **The words** appear when the reading leaves the bright green zone. They say how far it is to the next limit, in the unit of the reading. **58 to high** on **Primary pressure** means the high alarm comes if the pressure rises another 58 psi (0.40 MPa). In the yellow zone they say **to trip**, and on **Subcooling** **to boiling**. Where there is no trip on that side they say **LOW** or **HIGH**. Past a trip limit they say **PAST TRIP**.
- **A small LO or HI** on a gauge means an alarm for that reading is on, and on which side. It can stay for a while after the reading is back in the green.

Two red zones are not trips. **Subcooling** is red when it reaches zero. That is where the water boils. **Pressurizer level** is red below 12 %, where the pressurizer is nearly empty. **Coolant temp** has no trip limit, so it has no red zone.

Click a gauge to see it large, with the last ten minutes and every limit written beside it. Click the × to close it.

### 2.1.2 The control panel

**SCRAM** is at the top, with the state of the reactor beside it. **Control rods** and **Load** are always in sight. Beside the rod keys stands a gauge of **ΔREF**, with **Coolant temp**, its target and **ΔT hot − cold** under it. Below 5 % power the gauge shows **Startup rate** instead. The other controls are under seven tabs. The panel opens on **Reactor**. Press the letter on your keyboard, or click the tab.

| Tab | Key | What is under it |
|---|---|---|
| Reactor | R | **Boron target**, **Shutdown rods**, **Neutrons**, **Trips** |
| Primary pressure | P | **Reactor coolant pump**, **Pressurizer**, **Heaters**, **Spray**, **Relief valves** |
| Primary inventory | I | **Charging**, **Letdown**, **Safety injection**, **Accumulator**, **Cooldown system (RHR)** |
| Containment | C | Pressure, temperature, fans and water spray. Readings only |
| Secondary | S | **Main feed**, **Auxiliary feed**, **Main steam valve**, **Steam dump**, **Steam to air** |
| Turbine | T | **Turbine**, **Condenser** |
| Emergency | E | The controls most accidents need, repeated from the other tabs |

- **Readings on the diagram.** They do not depend on the open tab. The switch **Readings** at the edge of the diagram chooses **Main** or **All**. With **Main**, another reading appears at its machine when it turns yellow or red or when a walkthrough step names it, and goes after it has been normal for 30 seconds. **All** needs a larger window than 1366 by 768.
- **From the diagram.** Click a part of the plant to open its tab. The parts that belong to the tab get a quiet frame. Press the letter of the open tab to go back to the tab before it.
- **From a control.** Point at a control and the part it controls gets an outline.
- **The range to keep.** When a walkthrough step names a range, the gauge marks it in light blue. The number is green inside the range and yellow outside it.
- **Two flows.** Under Main feed one bar compares feed with steam, and under Charging one compares charging with letdown. The mark stands in the middle when the two are equal.
- **Colored tabs.** A tab turns yellow or red when an alarm belongs to it.
- **Scanner.** Point at anything. The line under the diagram says what it is. Click the line to see more.
- **Number boxes.** Click into the box, type a number and press Enter, or use the small arrows. **Power by hand** and **Spray by hand** are gray while **AUTO** is lit, because the plant then sets the number. **Flow by hand** appears only when **MANUAL** is lit under **Charging**.
- **OPEN and CLOSE.** A single button beside a valve names what a press will do. The word before it is the state.

### 2.1.3 AUTO and MANUAL

The lit button is the setting in force. **AUTO** means the plant works the control for you. You choose the target, if there is one. **MANUAL** or **MAN** means it stays where you put it, even if the plant needs something else. **OFF**, **STOP**, **SHUT** and **CLOSE** take the system out of use.

The rods have no **AUTO** on this plant.

Under **Safety injection** and **Auxiliary feed**, **AUTO** means ready. The pumps stand still until a safety signal starts them.

### 2.1.4 What the button colors mean

The color says whether the setting fits the plant at this moment. It can change by itself when the plant changes.

| Color | Meaning | Example |
|---|---|---|
| Green | The setting fits the plant | Coolant pump **ON** |
| White | Off or isolated, and that is right | **ISOLATE** under **Cooldown system (RHR)** at power |
| Yellow | Not normal, but not dangerous | **MANUAL** under **Charging** |
| Red | Off when it should not be | **STOP** under **Safety injection** when it is needed |
| Orange, flashing | A safety signal started the system and still holds it | **AUTO** under **Safety injection** while it runs |

Some colors depend on how hot the plant is. Coolant pump **OFF** and **Auxiliary feed** **STOP** are red above 350 °F (176.7 °C). Below 200 °F (93.3 °C), **ISOLATE** under **Cooldown system (RHR)** is red. **OFF** under **Spray**, **Heaters** and **Charging** and **STOP** under **Safety injection** are yellow until the plant is that cold. **Charging** **OFF** turns red when the pressurizer level is too low. A yellow rod button means the bank is moving.

### 2.1.5 Warnings before a control acts

Three controls need two presses within 3 seconds: **SCRAM**, **ROD MG TRIP**, and **CLOSE** beside **Main steam valve**. If you do not press again, nothing happens.

Every other control acts on the first press. That includes the relief valve, its block valve, the turbine **TRIP** and the coolant pump **OFF**.

If putting a blocked trip back in service would trip the reactor at once, its button reads **RELEASE?**, then **CONFIRM**.

The plant can also refuse. The control stays where it was and a message says why.

### 2.1.6 Closing parts of the board

The side panel is the column at the far right, with the clock and the **Instructor**. It, the chart and the alarm list each have a **Close** button. What you close gets a button in the bar under the diagram: **Instructor**, **Chart** or **Alarms**. Press it to open that part again. The board remembers what you closed.

- **Side panel closed.** The clock, the speeds and **Main Menu** move into the bar. The alarm list moves beside the diagram, and the chart gets the whole width.
- **All three closed.** The diagram is at its largest.
- **A message while the side panel is closed.** The **Instructor** button turns yellow and gets a dot. Press it to read the message.
- **An alarm while the list is closed.** The list does not open by itself. The **Alarms** button shows how many alarms there are and names the newest. It is yellow, or red for the most serious alarms.

If you close the side panel during a walkthrough, a step line takes its place. It says what to do now and which check is still **To be met**, and it has the **Rewind step** and **Continue** buttons. When the Instructor has a message, the line says so. Open the Instructor to read it. Its left edge is yellow while there is something to do, green when the step is done and red when the reactor has tripped.

A phone has no such bar. The next section covers it.

### 2.1.7 On a phone, and on a small window

Hold the phone upright. The screen has these parts, from the top:

| Part | What it does |
|---|---|
| Top row | Start or stop the clock, the time, the speed, **SCRAM** and the menu **☰** |
| Six gauges | The same six readings. Tap one to see it large |
| The diagram | Tap a part of the plant to open its tab. The diagram gets smaller while a tab is open |
| **Control rods** and **Load** | Always in sight |
| **Instructor** line | In a walkthrough it shows the step, with **Rewind** and **Continue**. Tap it to open the **Instructor**, **Indications** and **Inject Failure** tabs. **Chart** beside it opens the strip chart |
| The controls of the open tab | Scroll to see all of them |
| The seven tabs and **Alarms** | Tap a tab to open it. Tap it again to close it. **Alarms** shows how many there are |

- **Rod speed** and **ΔREF** are at the top of the Reactor tab, not beside the rod keys.
- **☰** holds the **Manual**, **Help**, **Feedback**, **Settings** and the **Main Menu**.
- **To type a number,** tap the box, type it and press Enter.
- **To move the rods,** hold the key. They start after a short moment, so that scrolling past a key moves nothing.
- Turned sideways, the diagram stands at the left and the controls at the right.

A phone and a small window have less room, so some names are shorter there. This manual uses the long ones.

| In this manual | Short name |
|---|---|
| **Reactor power**, **Coolant temp**, **Subcooling** on the gauges of a phone | Power, Coolant, Subcool |
| **Primary pressure**, **Pressurizer level**, **Steam gen. level** on the gauges of a phone | Pressure, Pressurizer, Steam gen. |
| **Primary pressure**, **Pressurizer level**, **SG level** in the tabs | Pressure, Pzr level, Level |
| **Hot leg**, **Cold leg** | Hot, Cold |
| **Coolant flow**, **Seal water** | Flow, Seals |
| **Charging**, **Injection** | Charge, Inject |
| **Steam flow**, **Feed flow** | Steam, Feed |
| **Auxiliary feed** | Aux. feed |
| **Steam temperature** | Steam temp |
| **Main steam valve** | Steam valve |
| **Steam to the turbine**, **Governor** | Steam to turbine, Gov. |
| **Control rods** on the diagram | Rods |
| **Source range**, **Startup rate** | Source, Startup |
| **Rod drive power** | Rod power |
| **Cooldown system (RHR)** | Cooldown (RHR) |
| **Relief valve**, **Relief pipe**, **Relief tank**, **Safety valves** | Relief, Pipe, Tank, Safety |
| **Water left**, **Pressure**, **Pump pressure** | Left, Press., Pump |
| **ECCS tank** | ECCS |
| **Volume control** on a phone | Volume tank |
| **Containment spray** | Building spray |

## 2.2 Rods and SCRAM
<!-- was 03 §3.0 -->

The control rods absorb neutrons. Pulling them out raises power or temperature. Putting them in lowers it. They come in two groups, called banks.

- The **Control rods** bank is the one you use to steer.
- The **Shutdown rods** bank stays fully out while the reactor runs, ready to stop it.

Position is counted in steps: 0 is fully in and 627 is fully out. At full power the control bank stands at 606 and the shutdown bank at 627.

### 2.2.1 What you can do

One click on **WITHDRAW** or **INSERT** is one step. Hold the button for more. The bank stops when you let go. **Shutdown rods**, on the Reactor tab, go all the way on one click.

### 2.2.2 What to watch

**ΔREF** shows how far the average coolant temperature is from the target for the present load. Plus is too hot, minus is too cold. The target is 547 °F (286.1 °C) at no load and 580 °F (304.4 °C) at full load.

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

With the generator off the grid, the rods change power directly. Use single clicks at **SLOW** and keep **Startup rate** below 1 decade per minute (DPM), which is ten times more power each minute. A high rate gives only an alarm. It does not stop the rods.

### 2.2.4 Rod speed
<!-- was 03 §3.2 -->

| Speed | Steps a minute | Full travel | Use it for |
|---|---|---|---|
| **SLOW** | 8 | 78 minutes | Starting the reactor, small corrections |
| **MED** | 48 | 13 minutes | Changing power |
| **FAST** | 72 | 8.7 minutes | Large moves |

The shutdown bank always moves at the **FAST** rate.

### 2.2.5 Limits on the rods
<!-- was 03 §3.3 -->

**Too far in.** The rods must stay far enough out that a trip still has enough of them left to drop. The lowest allowed position rises with power: 51 steps at 10 %, 224 at 50 % and 439 at 100 %. The alarm **Control Rods — Approaching Insertion Limit** comes 10 steps above it. **Control Rods — Insertion Limit** comes at it. Withdraw the bank, or add boron so that you can.

**All the way out.** The alarm **Control Rods — Fully Withdrawn, No Rod Authority Left** comes at the top. Only boron can add more. See section 2.5.

**When the plant refuses to withdraw.** Four things stop withdrawal. The button flashes red and the message names the cause.

- Power is above 103 %.
- During a startup, the **Intermediate range** reading is equal to 20 % power and its trip is not blocked.
- The core is close to its overtemperature trip.
- The core is close to its overpower trip.

You can always insert, unless the reactor has tripped.

### 2.2.6 SCRAM
<!-- was 03 §3.5 -->

**SCRAM** drops every rod into the core. Use it when you are not sure the plant is safe.

1. Press **SCRAM**. It asks you to confirm.
2. Press it again within 3 seconds.
3. Check that both rod positions fall to 0 and **Reactor power** falls.
4. Check that the steam generator has feedwater. The core still makes heat.

From full power, all rods were in within 4 seconds and **Reactor power** read 6 % after 2 seconds. The core still made 8 % of its full heat after 10 seconds and 6 % after 30. That heat is why the cooling must go on. The turbine trips with the reactor.

### 2.2.7 After a trip

The button now reads **SCRAMMED**, with a line under it. The rods have no power, so **WITHDRAW** and **INSERT** do nothing until you reset the trip.

| The line reads | What to do |
|---|---|
| **TRIP SIGNAL STANDING** | Something still calls for a trip. Find it in the alarm list and correct it. If safety injection started, stop it first (section 2.7) |
| **RODS NOT AT BOTTOM** | Wait until both banks read 0 |
| **PRESS TO RESET** | Press once. The rods stay in until you withdraw them |

Resetting does not restart the reactor.

### 2.2.8 If the rods do not drop

Press **ROD MG TRIP** beside **Rod drive power** on the Emergency tab twice. Section 6.3.2 has the rest.

## 2.3 Power, startup counters and trip blocks
<!-- was 03 §4.0, 03 §4.1, 03 §4.2 -->

No one instrument can read all of the range from shut down to full power, so there are three. Two are under **Neutrons** on the Reactor tab. **Reactor power** in the top row is the third.

| Reading | When it is useful | Unit |
|---|---|---|
| **Source range** | Shut down and early in a startup | Counts per second (cps) |
| **Intermediate range** | From late in the startup to full power | Amperes (A) |
| **Reactor power** | From about 1 % to full power | Percent |

The small numbers are written with an exponent. 1.0e-10 A is ten times larger than 1.0e-11 A.

**Startup rate** turns yellow if the count is rising while the reactor is shut down.

**ΔT hot − cold** is the difference between the hot and cold pipes, about 59 °F (32.8 °C) at full power. **Margin to trip** shows how close the core is to its overpower or overtemperature trip, whichever is nearer. It is about 15 % at full power. At 3 % the rods cannot be withdrawn, and at zero the reactor trips.

### 2.3.1 From one counter to the next
<!-- was 03 §4.3, 03 §17.1 -->

Each low-range counter has its own trip. These trips protect a startup, and you must block each one as you pass it. If you forget, the reactor trips.

| Pressing this in **TRIP BLOCKS** | Stops this trip | Allowed when |
|---|---|---|
| **SR HIGH FLUX** | Source range at 1.0e5 cps | **Intermediate range** is above 1.0e-10 A |
| **IR HIGH FLUX** | Intermediate range at a current equal to 25 % power | **Reactor power** is above 8 % |
| **PR HIGH (LOW SETPT)** | Power at 35 % | **Reactor power** is above 8 % |

**SR HIGH FLUX** also turns the source range detector off, so **Source range** shows a dash. Block it as soon as you may. It is allowed at about 3,100 cps. At a startup rate of 0.5 DPM the count reaches the trip 3 minutes later.

**IR HIGH FLUX** also removes the rod stop at 20 %.

The trip at 115 % power cannot be blocked. The alarm before it comes at 108 %.

### 2.3.2 Using TRIP BLOCKS
<!-- was 03 §4.4 -->

1. Press **TRIP BLOCKS** on the Reactor tab. A list opens. The small number on the button counts the trips that are blocked now. Three is normal at full power.
2. Find the row. It shows the trip and the reading that allows the block.
3. Press **BLOCK**. The button then reads **BLOCKED**.
4. To put the trip back, press **BLOCKED**.

The plant puts the three startup trips back by itself as power falls. The source range trip returns when **Intermediate range** falls below 5.0e-11 A, and its detector comes back on. The other two return below 8 % power. **TRIP BLOCKS** flashes when the plant has removed a block you did not remove. Open the list to see which one.

### 2.3.3 Two blocks for a cooldown

When you lower the pressure on purpose, two protections would act. Block them first.

| Row | What it would do | Allowed when |
|---|---|---|
| **PZR PRESS LO-LO** | Trip the reactor at 1775 psi (12.24 MPa) | Pressure is below 1973 psi (13.6 MPa) and power is below 8 % |
| **SI REACTOR TRIP** | Start safety injection at 1715 psi (11.824 MPa) | Pressure is below 1973 psi (13.6 MPa) |

Both come back by themselves when pressure rises above 1973 psi. While **SI REACTOR TRIP** is blocked, neither a leak nor a broken steam line starts injection on low pressure. Only high containment pressure still does. Watch the pressure yourself.

### 2.3.4 The 1/M plot

**1/M PLOT** opens a chart that predicts where the reactor will become critical, which means the chain reaction keeps itself going. Withdraw some steps, let the count settle and add a point. Each point draws a line toward zero. Where it meets zero is the predicted rod position. The prediction improves as you get closer.

## 2.4 Pressurizer
<!-- was 03 §5.0, 03 §5.1, 03 §6.0 -->

The pressurizer sets the pressure of the reactor coolant. High pressure is what keeps the water liquid at 610 °F (321.1 °C). If the pressure falls far enough, the water boils and the fuel can lose its cooling.

It is a tall tank, part water and part steam, joined to the hot leg, the pipe that carries hot water away from the reactor. Heaters at the bottom boil water and raise the pressure. A spray of cooler water at the top condenses steam and lowers it.

### 2.4.1 What you can do
<!-- was 03 §5.2, 03 §5.3, 03 §6.1, 03 §6.2 -->

Everything is on the Primary pressure tab. Type the pressure you want in **Pressure setting** and press Enter. With **Spray** and **Heaters** in **AUTO** the plant holds it.

To raise pressure by hand, press **OFF** under **Spray** first. Otherwise the spray works against the heaters.

| To do this | Do this |
|---|---|
| Open or close the relief valve | Press **OPEN** or **CLOSE** beside **Relief valve** |
| Stop a relief valve that will not close | Press **CLOSE** beside **Block valve**. One press shuts it |

Both valves are also on the Emergency tab.

### 2.4.2 What to watch
<!-- was 03 §5.4, 03 §6.3 -->

| Reading | Normal at full power | What it tells you |
|---|---|---|
| **Heaters** | 9 to 14 % | How hard the heaters are working. They replace the heat the tank loses |
| **Relief valve** | CLOSED | What the relief valve was told to do. The diagram shows what it did |
| **Safety valves** | SHUT | Whether the safety valves are lifting. They have no control |
| **Relief pipe** | 122 °F (50 °C) | It rises when steam is passing the valve |
| **Relief tank** | 3 psig (0.02 MPa), which is pressure above the outside air | It rises while a relief valve is passing |

**Safety valves** and **Relief pipe** are on the diagram while the Primary pressure tab is open.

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
| 1715 psi (11.824 MPa) | Safety injection starts and the heaters switch off |

If you set more than about 2250 psi (15.51 MPa), the reactor trips on high pressure before the relief valve can open.

### 2.4.4 Changing pressure
<!-- was 03 §5.1a -->

**With AUTO.** Type the new value in **Pressure setting**.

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
| Safety injection started, or outside power was lost | Alarm: **Pressurizer Heaters Shed (Safety Injection)** | Press **AUTO** again, even if it is already lit. They do not come back by themselves |
| Pressurizer level is below 17 % | Alarm: **Pressurizer Level Low — Letdown Isolated, Heaters Cut** | Raise the level. The heaters can run again above 20 %. The alarm in the row above may be lit too |
| All AC power is lost | Alarm: **Station Blackout — AC Power Lost** | Nothing until power returns |
| The heaters have failed | None of the above | Stop any spray. See section 6.3.10 |

If **Heaters** shows power and pressure still will not rise, the heaters may be out of the water. They sit low in the tank and give less heat once the level is below 15 %. This happens when the level gauge is wrong and shows more water than there is.

### 2.4.6 The relief valve is stuck open

This happened in the Three Mile Island accident. **Relief valve** reads **CLOSED** because the valve was told to close, while the diagram shows the steam leaving. Section 6.3.6 says how to tell and what to do.

### 2.4.7 The spray is stuck open

**Spray** stays at 100 % after you press **OFF**, and the heaters cannot keep up. See section 6.3.9.

### 2.4.8 Spray with the coolant pump stopped

The coolant pump normally pushes the spray water. With the pump stopped, the charging pumps can do it, but only when **Spray** is in **MANUAL**.

- It is weaker. At normal charging, 100 % in **Spray by hand** gives about 12 % on **Spray**. More **Charging** makes it stronger.
- **AUTO** does nothing.
- Without charging flow there is no spray.

When spray is asked for and cannot flow, **Spray** gives the reason:

| It reads | Why |
|---|---|
| **NO CHARGING** | The pump is stopped and no charging water is flowing |
| **MANUAL ONLY** | The pump is stopped and the spray is in **AUTO** |
| **PZR FULL** | The pressurizer has no steam left to condense |

### 2.4.9 On a cold plant

- The cold starting conditions begin with the spray **OFF** and the heaters in **MANUAL** at 8.9 %, enough to replace the heat the tank loses. **Pressure setting** does nothing until you put the heaters in **AUTO**.
- Below 322 °F (161.1 °C) the relief valve opens at 425 psi (2.93 MPa) whatever you set, and closes at 410 psi (2.83 MPa). Cold steel is brittle, so the limit is lower. Keep pressure under 425 psi until the coolant is warmer than that.

## 2.5 Coolant volume and boron
<!-- was 03 §7.0 -->

Two small flows keep the right amount of water in the reactor loop. The charging pump puts water in. Letdown takes water out. Both pass through the volume control tank. Boron is dissolved in the same water. It absorbs neutrons, so it does slowly what the rods do quickly.

### 2.5.1 What you can do
<!-- was 03 §7.1, 03 §7.2, 03 §7.4 -->

On the Primary inventory tab, **AUTO** under **Charging** and **OPEN** under **Letdown** let the plant hold the level. To set the charging flow yourself, press **MANUAL** and type gallons per minute in **Flow by hand**. Section 2.5.5 covers the boron.

### 2.5.2 What to watch

At full power the flows read about 7 gpm (26 L/min) **Charging**, 12 gpm (45 L/min) **Letdown** and 5 gpm (19 L/min) **Seal water**. **Seal water** is water the charging pump sends to the coolant pump's shaft seals. It reads under **Reactor coolant pump** on the Primary pressure tab. It ends up in the loop too, so in and out balance.

**Pressurizer level** shows the result. The right level is not one number. Water swells as it warms, so the target rises from 25 % at no load to about 62 % at full power. The bracket marked **NORM** on the pressurizer shows the band that is right now.

A high level does not prove there is enough water. If the coolant boils, steam in the loop pushes water up into the pressurizer. Read **Subcooling** with it.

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
| **Charging** **OFF**, letdown open | The level fell about 2 points a minute. Letdown shut itself after 21 minutes |
| Charging at its maximum, 26 gpm (98 L/min), letdown **SHUT** | The level rose about 5 points a minute. The reactor tripped after 4 min 55 s |

### 2.5.4 Letdown
<!-- was 03 §7.3 -->

Letdown has no flow setting. The coolant pressure pushes the water out, so the flow falls as pressure falls.

After the cut at 17 %, **Letdown** reads **ISOLATED**. Raise the level with charging. Letdown does not come back by itself. When the level is above 20 %, press **OPEN**.

On a cold plant with shutdown cooling in service, **Letdown** can show a flow while **SHUT** is lit. The water is leaving through the shutdown cooling system.

### 2.5.5 Changing the boron
<!-- was 03 §7.5 -->

The unit is parts per million (ppm). More boron lowers power or temperature. Less raises it. At full power the plant starts at about 613 ppm.

1. Check that the charging pump is running. Without it nothing moves.
2. On the Reactor tab, type the new value in **Boron target** and press Enter. If you leave the box in any other way, nothing starts.
3. Watch the word beside **Boron target**. It reads **BORATING** or **DILUTING**, and **HOLD** when the change is done. **STOP** ends it early.
4. Watch **In the coolant** under it, the boron there now. **Boron** on the diagram shows the same. It keeps moving for some minutes after the dose ends, while the last water mixes.

| At full power, rods left alone | What happened |
|---|---|
| 20 ppm more | It took about 10 minutes. The coolant cooled 11 °F (6.1 °C) and power fell to 97 % |
| 20 ppm less | It took about 30 minutes. The coolant warmed 8 °F (4.4 °C) and power stayed at 100 % |

Diluting is slower because plain water removes boron only by replacing coolant. The lower the boron, the longer it takes.

Change 5 or 10 ppm at a time and watch **ΔREF**. Use boron for slow changes, such as xenon after a load change (section 4.2), and to bring the rods back to a good position. Use the rods for quick ones.

If you dilute with the reactor shut down, **Boron target** turns yellow. Diluting too far can start the reactor. If it flashes red, the neutron count is already rising: press **STOP** and add boron.

After safety injection, read **Boron** before you type a target. The injected water holds 2500 ppm.

## 2.6 Coolant pump and flow
<!-- was 03 §8.1, 03 §8.2 -->

The reactor coolant pump (RCP) drives water through the core and the steam generator. This plant has one. **ON** and **OFF** are under **Reactor coolant pump** on the Primary pressure tab, and beside **Coolant pump** on the Emergency tab.

On the new board **Coolant flow** is in gallons per minute, with the percent of full flow beside it. In a small window the percent is in the RCP box of the control panel. A running pump moves about 34,500 gpm (7,840 m³/h), cold or hot: that is 100 %. The board works both out from the flow meter and the cold leg temperature, so if one of them fails, this reading is wrong too. The low-flow trip uses the flow meter alone; at power the two agree.

Do not stop it at power. **Coolant flow** falls at once, and the reactor trips when flow is below 87 % and power is above 8 %.

| After pressing **OFF** at full power | **Coolant flow** |
|---|---|
| 4.6 seconds: the reactor trips | about 81 % |
| 20 seconds | 42 % |
| 5 minutes | 6.5 % |
| 30 minutes | 5.3 % |

The flow does not reach zero. Hot water rises to the steam generator, cools and sinks back to the reactor. This is natural circulation, and it carried the heat left after the trip. It works only while the steam generator has water and the coolant is not boiling.

To restart, press **ON**. Flow was back at 100 % in 15 seconds. The pump cannot start without AC power.

If the coolant starts to boil, steam enters the pump and it shakes. The alarm is **Reactor Coolant Pump Cavitation**.

The moving streaks in the pipes show the flow. White bubbles are steam.

## 2.7 Safety injection, accumulator, shutdown cooling

At full power these three systems stand ready and do nothing.

### 2.7.1 Safety injection
<!-- was 03 §11.0 -->

**Safety injection** puts water back into the reactor in an emergency. It is the emergency core cooling system (ECCS). Its pumps push borated water from the **ECCS tank** into the loop. Its controls are on the Primary inventory tab and the Emergency tab. Leave it in **AUTO**.

In **AUTO**, any one of these starts the pumps:

- Primary pressure below 1715 psi (11.824 MPa).
- Steam pressure below about 328 psi (2.26 MPa), unless **SI REACTOR TRIP** is blocked.
- Containment pressure above 3.5 psig (0.024 MPa).

The same signal trips the reactor, shuts off main feedwater, starts auxiliary feedwater and switches the pressurizer heaters off. The alarm is **Safety Injection Actuated (emergency core cooling)**. **STOP** does not prevent the signal. It only keeps these pumps from starting, and the word beside **Safety injection** on the Primary inventory tab then reads **NOT AUTO**.

**How much water goes in depends on pressure.** The pumps cannot push against a high one.

| Primary pressure | Flow into the reactor |
|---|---|
| Above 1390 psi (9.58 MPa) | None. The word beside **Safety injection** reads **ARMED** |
| 1200 psi (8.27 MPa) | 52 gpm (197 L/min) |
| 1000 psi (6.895 MPa) | 81 gpm (307 L/min) |
| Below 515 psi (3.55 MPa) | 118 gpm (447 L/min) |
| Below 215 psi (1.48 MPa) | A second pump adds flow, up to 237 gpm (897 L/min) near zero pressure |

If **Injection** is small, the pumps are not broken. The pressure is high.

**Stopping it.** Stop only when **Subcooling** has recovered and the pressurizer level is steady. A high level alone is not a reason.

1. Wait 60 seconds from the start. Before that, **STOP** is refused and a message counts the seconds.
2. If the rods did not drop when the reactor tripped, put them in first (section 2.2.8). The reactor trip breakers are still closed, and **STOP** is refused until both banks read 0.
3. Press **STOP** once. It stops the pumps even if the pressure is still low.
4. The word beside **Safety injection** reads **NO AUTO**. No signal can start the pumps again until the reactor trip is reset. If you need them, press **START**.
5. After you reset the trip, press **AUTO**.

### 2.7.2 Accumulator
<!-- was 03 §11.1 -->

The accumulator is a tank of borated water under nitrogen at 665 psi (4.585 MPa). It needs no pump and no power. If primary pressure falls below the tank's pressure, the water flows in by itself. That happens only in a large leak, or in a cooldown when you forget the valve.

**Accumulator** on the Primary inventory tab shows the pressure, **Water left** and **ARMED**, with the valve button under them.

In a normal cooldown, press **CLOSE** once pressure is below 1615 psi (11.135 MPa). An alarm reminds you: **Accumulators Still Lined Up — RCS Below Their Isolation Pressure**. When you heat up, press **OPEN** again.

### 2.7.3 Shutdown cooling
<!-- was 03 §11.2, 05 §PWR-T21 -->

Below about 350 °F (176.7 °C) the steam generator is a poor way to remove heat. The residual heat removal system (RHR) takes over. It pumps coolant through a heat exchanger and back.

| To do this | Do this under **Cooldown system (RHR)** on the Primary inventory tab |
|---|---|
| Put it in service | Set **Cooler flow** to 7 %, then press **ALIGN** |
| Cool faster or slower | Raise or lower **Cooler flow** |
| Take it out of service | Press **ISOLATE** |

- **ALIGN** is refused above 440 psi (3.03 MPa), because the pipes are built for low pressure. It is also refused while safety injection runs, because the two share pumps.
- If pressure rises to 600 psi (4.14 MPa), the valve shuts by itself.

**Cooler flow** is the share of the flow that goes through the heat exchanger. Keep **Cooldown rate** within 100 °F/hr (55.6 °C/hr). Too fast strains the thick steel of the vessel.

| **Cooler flow** | How fast the coolant cooled |
|---|---|
| 100 %, from 250 °F (121.1 °C) | 587 °F/hr (326.1 °C/hr) over 3 minutes |
| 30 %, near 220 °F (104.4 °C) | 65 °F/hr (36.1 °C/hr) |
| 10 %, near 217 °F (102.8 °C) | 21 °F/hr (11.7 °C/hr) |

As the water cools, the same setting removes less heat. Raise it a little at a time.

Section 5.5.6 gives the order of the steps on a cooldown.

## 2.8 Containment readings

The containment is the thick building around the reactor. The Containment tab has readings and no controls. **Pressure** reads about 0 psig, which means the same pressure as the air outside.

**What it tells you.** A leak inside the building raises it. A broken steam generator tube does not, because that water goes out with the steam. When pressure is falling and you do not know where the water goes, look here first.

| Pressure | What the plant does |
|---|---|
| 3.5 psig (0.024 MPa) | Alarm: **Containment Pressure High (SI signal)**. Safety injection starts, and the fan coolers start soon after |
| 30 psig (0.207 MPa) | Alarm: **Containment Pressure High-High (spray/MSLI)**. Water sprays inside the building and the main steam valve shuts |

| At full power | What **Pressure** did |
|---|---|
| The largest pipe break | Passed 3.5 psig in 7 seconds and 30 psig in 5 minutes. It peaked at 34 psig (0.235 MPa) after 7½ minutes |
| A broken steam generator tube | Stayed at 0.0 psig for the 10 minutes watched |

**A relief valve that stays open.** Its steam goes to the relief tank first. If the tank reaches 100 psig (0.69 MPa), a disc in it bursts, the tank reading drops, and containment pressure starts to rise.

**Hydrogen.** If the fuel is badly overheated, its metal reacts with steam and makes hydrogen. The alarm **Containment Hydrogen Above Flammability Limit** comes at 4.1 %. It means the core has been damaged. To follow the amount, add it to the chart from the **Indications** tab.
