# 3. The board: steam, turbine and simulator controls

**Revision:** 39  

This chapter covers the right side of the plant diagram and the simulator's own controls. Water boils in the steam generator. The steam turns the turbine, the turbine turns the generator, and the condenser turns the steam back into water.

## 3.1 Steam generator and feedwater
<!-- was 03 §9.0, 03 §9.1, 03 §9.2 -->

The steam generator is a tall boiler. Hot reactor coolant flows inside its tubes. Water around the tubes boils and leaves as steam. This is how the reactor gets rid of its heat, so the steam generator must always have water in it.

Feedwater replaces the water that boils away. The main feed pumps take it from the bottom of the condenser. The **SG FEED** card controls them. SG means steam generator.

### 3.1.1 What you can do

| To do this | Do this |
|---|---|
| Let the plant hold the level | Press **AUTO**. It holds 65 % |
| Set the feed yourself | Press **MAN**, or type a flow in the box, 0 to 1200 gpm |
| Stop the main feed pumps | Press **OFF** |
| Open main feed again after the plant shut it | Press **RESTORE** |

In **AUTO** the box shows the flow that is really reaching the steam generator. In **MAN** it shows the flow you asked for. If it turns amber, no feedwater is arriving.

When you press **AUTO**, the feed flow does not jump. **AUTO** starts from the flow and the level at that moment. Then it moves the level to 65 %, faster when more steam flows: about 2 points a minute when almost no steam flows, 3 at 10 % power, about 30 at half power. Feedwater is colder than the water in the steam generator, and more of it at once would cool the reactor coolant. Below 33 % the level is too low to wait: **AUTO** feeds quickly until it is back at 33 %. Above 65 % there is too much water already, so **AUTO** cuts the feed at once. The level then falls as fast as steam leaves.

### 3.1.2 What to watch

| Reading | Normal at full power | What it tells you |
|---|---|---|
| **STEAM GENERATOR LEVEL** | 65 % | How much water is there |
| **STEAM FLOW** | 1000 gpm | All the steam leaving by the main steam line, written as the water it was made from |
| **FEED FLOW** | 1000 gpm | The water going in |
| **SG PRESS**, on the **STEAM DUMP** card | 826 psi (5.695 MPa) | Steam pressure. It is lower at high power and 1020 psi (7.03 MPa) at no power |
| The word at the top of the card | **HOLDING** | What the feed control is doing |

Compare the two flows first. If feed is less than steam, the level is going to fall, whatever it reads now. If feed is more than steam, it is going to rise. The level shows the result later.

After a sudden load change the level can move the wrong way for a short time. A rise in steam flow lowers the pressure, more bubbles form, and the water swells. Watch the two flows and do not correct for the level.

The word at the top of the card can also read **TO 65 %**, **MANUAL**, **OFF**, **NO FLOW** or **ISOLATED**. **TO 65 %** means **AUTO** is still bringing the level to 65 %. **NO FLOW** means the control is asking for water and none is coming. **ISOLATED** means the plant has shut the main feed valves.

### 3.1.3 What happens at each level

| Level | What happens |
|---|---|
| 90 % | The turbine trips and main feed shuts |
| 88 % | Alarm: **Steam Generator Level High-High (P-14)** |
| 75 % | Alarm: **Steam Generator Level High** |
| 65 % | The level **AUTO** holds |
| 30 % | Alarm: **Steam Generator Level Low** |
| 17 % | Alarm: **Steam Generator Level Critical Low**. The reactor trips and auxiliary feedwater starts |

### 3.1.4 Feeding by hand
<!-- was 03 §17.3 -->

In **MAN** the pump holds the flow you set and nothing corrects it.

1. Read **STEAM FLOW**.
2. Type the same number in the box. The level stops moving.
3. To raise the level, type about 20 gpm more. To lower it, about 20 gpm less.
4. Go back to the matching number a little before the level gets where you want it.
5. Press **AUTO** when you finish.

The right number depends on power: about 1000 gpm at full power, 500 at half power and 100 at 10 %. Change it whenever you change the load.

| At full power, starting from 65 % | What happened |
|---|---|
| 1000 gpm | The level was still 65 % after 20 minutes |
| 900 gpm | Low level alarm at 4 min 25 s. The reactor tripped at 6 minutes |
| 1100 gpm | High level alarm at 1 min 25 s. The turbine tripped at 3 min 17 s and the reactor 8 seconds later |
| **OFF** | The turbine tripped at once and the reactor 8 seconds later |

### 3.1.5 When main feed is shut off

The plant shuts main feed by itself in three cases:

- The reactor has tripped and the coolant is below 554 °F (290 °C).
- The steam generator level is too high.
- Emergency injection has started.

The card then reads **ISOLATED**, and auxiliary feedwater takes over.

You do not need main feed back after a normal trip. If you want it:

1. Clear the cause. After a trip, this usually means resetting the reactor trip. The **SCRAM** button becomes the reset.
2. Type a flow that matches **STEAM FLOW**. After a trip that is below 60 gpm.
3. Press **RESTORE**.

While the cause is still there, **RESTORE** is refused and a message names the reason.

If the feed you typed is more than the steam flow, the level keeps rising after **RESTORE** and the plant shuts main feed off again. A message says so. Press **AUTO** first, then **RESTORE**.

## 3.2 Auxiliary feedwater
<!-- was 03 §10.0 -->

Auxiliary feedwater is the backup supply. Two small pumps take cold water from their own tank and send it to the steam generator. An electric motor drives one. Steam drives the other, so it still runs when all AC power is lost.

Together they deliver 86 gpm. That is enough to remove the heat after a trip. It is not enough to run at power.

### 3.2.1 What you can do

| To do this | Do this |
|---|---|
| Let the pumps start by themselves | Press **AUTO** on the **AUX FEED WATER** card. This is the normal position with the plant hot |
| Stop both pumps and keep them stopped | Press **STOP** |
| Shut off the water without stopping the pumps | Press **CLOSE** beside the valve above the pumps on the drawing |

With **STOP** lit, nothing starts the pumps, not even an empty steam generator. The button is red in Modes 1 to 3 (the plant is hot) because the pumps may be needed. It is white in Modes 4 and 5, where shutdown cooling does the work. A plant started cold begins in **STOP**.

There is no start button. With main feed off, pressing **AUTO** also starts the motor-driven pump. With main feed running, it starts nothing.

### 3.2.2 What starts the pumps

In **AUTO** they start on any of these:

- steam generator level at 17 %
- loss of both main feed pumps above 5 % power
- a reactor trip with the coolant below 554 °F (290 °C)
- emergency injection
- loss of outside power.

You do not set the flow. A valve opens fully when the level is below 28 % and shuts at 38 %, so the level settles near 35 %. After a trip from full power this took about 8 minutes.

### 3.2.3 What to watch

| Word on the card | Meaning |
|---|---|
| **STANDBY** | Pumps stopped, ready to start |
| **RUNNING** | A pump is running |
| **HOLDING** | A pump is running, and its valve is shut because the level is high enough |
| **SECURED** | You pressed **STOP**. The pumps will not start |

The word tells you about the pumps, not the water. Under the pumps on the drawing, **FLOW** is the water that arrives and **DISCG** is the pressure at the pump outlet.

If the card reads **RUNNING** and **FLOW** stays at 0, look at **DISCG**. A reading of 1204 psi (8.30 MPa) means the pump is pushing against a shut valve. Press **OPEN** beside the valve. The crew at Three Mile Island found this valve shut 8 minutes into the accident.

### 3.2.4 When STOP is refused

- Emergency injection is on. Its signal also calls for feedwater, so stop the injection first.
- The pumps have only just been started by the plant. The message gives the seconds left.

When you no longer need the pumps in a hot plant, press **AUTO**, not **STOP**. Then they can start again by themselves.

## 3.3 Steam dump, atmospheric dump and main steam valve
<!-- was 03 §12.3 -->

When the turbine cannot take the steam, the heat has to go somewhere else. There are three ways out:

- The **steam dump** sends steam past the turbine into the condenser. The water is kept.
- The **atmospheric dump** lets steam out to the air. The water is lost.
- The **safety valves** open by themselves. The first opens at 1099 psi (7.58 MPa), the rest at 1155 psi (7.96 MPa).

### 3.3.1 Steam dump

| Button | What it does |
|---|---|
| **AUTO** | The plant works the dump. With the turbine running, it reacts to coolant temperature. Pressed after the turbine has tripped, it holds steam pressure at **DUMP SETPOINT** |
| **MAN** | The box becomes the valve position, 0 to 100 % |
| **CLOSE** | The dump stays shut |

**AUTO** picks the way it works at the moment you press it. Green means it is doing its job. Yellow means it is set for the wrong job, or cannot open. Press it again. If it stays yellow, the condenser is not working.

| Word on the card | Meaning |
|---|---|
| **TAVG** | The dump follows coolant temperature. It stays shut unless the load falls fast or the turbine trips. After a trip it stays in **TAVG** until you press **AUTO** |
| **ARMED** | The load fell fast. The dump opens when the coolant gets too hot |
| **STM PRESS** | Holding steam pressure at the setpoint |
| **RAMPING** | Lowering the pressure to a new setpoint |
| **MAN** and a percent | Your own valve position |
| **CLOSED** | You pressed **CLOSE** |
| **LO TAVG** | Held shut because the coolant is below 543 °F (283.9 °C) |
| **NO VACUUM** or **NO CIRC WTR** | Held shut because the condenser cannot take the steam |

**After a fast load cut.** The dump stays **ARMED** until you press **AUTO** again. While it is open the reactor makes more power than the turbine uses. In one case the load was cut to 50 MWe at 20 MWe a minute with the rods left alone. The reactor stayed at 81 %.

Insert rods first, until the coolant is back near its normal temperature. Wait about 3 minutes after the load stops moving, then press **AUTO**. In the same case, **AUTO** with the coolant still hot shut the dump at once, and the relief valve on the pressurizer opened 11 seconds later.

**Cooling down.** After a trip, press **AUTO** first and check that the card reads **STM PRESS**. While it reads **TAVG**, **DUMP SETPOINT** does nothing. Then type a lower value in **DUMP SETPOINT**. The dump lowers the pressure at a rate that cools the coolant by 60 °F (33.3 °C) an hour. From 1020 to 900 psi (7.03 to 6.21 MPa) took about 15 minutes. A higher value shuts the dump at once, and the pressure rises as the plant warms.

**By hand is much faster.** With the reactor hot and at no power, 20 % cooled the coolant from 547 to 439 °F (286 to 226 °C) in 10 minutes. The limit is 100 °F (55.6 °C) an hour. Low steam generator level set off the reactor trip at 6 minutes.

### 3.3.2 Atmospheric dump

The valve is on the drawing beside the steam generator. The **ATMOS DUMP** card works it. It needs no condenser, and it still works with the main steam valve shut.

| Button | What it does |
|---|---|
| **AUTO** | Opens at 1055 psi (7.27 MPa). The box shows this as 1040, which is the same pressure measured above the air outside |
| **MAN** | The box becomes the valve position, 0 to 100 % |
| **CLOSE** | Shut. Only the safety valves are left |

**AUTO** limits the pressure. It does not cool the plant. To cool down without a condenser, press **MAN** and type a small percent. With the plant hot and the reactor shut down, 10 % cooled the coolant 17 °F (9.4 °C) in 10 minutes. That is already at the limit of 100 °F (55.6 °C) an hour.

In **MAN** the valve still opens further if the pressure passes 1055 psi.

### 3.3.3 Main steam valve
<!-- was 03 §17.5 -->

The main steam isolation valve (MSIV) is in the steam line between the steam generator and everything else. The button beside it on the drawing reads **OPEN** or **CLOSE**, which is what the next press does. Closing needs two presses: the button reads **CONFIRM?** for 3 seconds. Opening needs one.

Shut it when a steam line has broken on the turbine side of the valve. That stops the leak. It does not stop a leak between the steam generator and the valve.

| Closed from | What happened |
|---|---|
| Full power | The turbine tripped at once and the reactor 7 seconds later. The atmospheric dump opened fully |
| Half power | The turbine tripped at once. The reactor kept running at about 32 %. The condenser ran out of water after 13 minutes, and low steam generator level tripped the reactor at 16 minutes |

After closing it at half power, trip the reactor yourself. The steam is going to the air and does not come back as feedwater.

## 3.4 Turbine and generator
<!-- was 03 §12.0 -->

Steam turns the turbine and the turbine turns the generator. The generator is tied to the electrical grid, so at power it always turns at 1800 rpm. It makes up to 100 MWe of electricity.

The load you set decides how much steam is taken, and the reactor follows. Taking more steam cools the coolant, and cooler coolant raises reactor power. You then use rods or boron to bring the temperature back.

### 3.4.1 What you can do
<!-- was 03 §12.1, 03 §12.2 -->

| To do this | On the **TURBINE-GENERATOR** card |
|---|---|
| Change the electrical output | Type the megawatts in **LOAD**, 0 to 100 |
| Set how fast it changes | Type megawatts per minute in **RATE**, 1 to 200 |
| Put the turbine back in service after a trip | Press **LATCH** |
| Shut off the steam to the turbine | Press **TRIP** |
| Take all the load off at once, with the turbine ready to load again | Press **UNLOAD** |

### 3.4.2 What to watch
<!-- was 03 §12.4 -->

| Reading | Normal at full power | What it tells you |
|---|---|---|
| **OUTPUT** | 100 MWe | What the generator is really making |
| **GOVERNOR** | 95 % | How far the turbine's steam valve is open. At 100 % the turbine can take no more |
| Speed, above the generator on the drawing | 1800 rpm | Falls after a trip |

**LOAD** shows what you asked for as soon as you type it. **OUTPUT** shows where the turbine has got to.

The plant can lower **LOAD** by itself when the core gets too close to a temperature limit. Do not raise it again. Insert rods until the margin comes back.

### 3.4.3 How LOAD and RATE work

The load moves from the old value to the new one at the **RATE** you set, up or down. **RATE** starts at 2 MWe a minute. At that rate, going from 100 to 75 MWe takes about 12 minutes, and from 0 to 100 MWe takes 50. Boron is slow, and at 2 it can keep up with the load.

Trips and **UNLOAD** do not use **RATE**. They take all the load off at once, and **LOAD** then reads 0. That goes for every trip of the turbine or the reactor.

**Going down.** Up to 5 MWe a minute the steam dump stays shut. At 6 the plant makes it ready to open (it reads **ARMED**), and it opens.

| From full power, rods left alone | What happened |
|---|---|
| 100 to 75 MWe at 2 a minute | Reactor power followed to 74 %. The coolant warmed from 580 to 592 °F (304 to 311 °C) |
| 100 to 75 MWe at 5 a minute | Reactor power followed to 74 %. The coolant warmed from 580 to 591 °F (304 to 311 °C) |
| 100 to 75 MWe at 6 a minute | The dump opened. Reactor power went back up to 92 % |
| 100 to 0 MWe at 2 a minute | The coolant stayed too hot, and the reactor tripped after 42 minutes |
| 100 to 0 MWe at 5 a minute | The coolant stayed too hot the whole time, and the reactor tripped after 22 minutes |

Insert rods from the start of the change. **ΔREF**, beside the rod drives, shows how far the coolant is from its normal temperature. Keep it near zero.

**Going up.** The danger is at low power. More steam cools the coolant, the coolant shrinks, and the pressurizer level falls.

| From 10 to 30 MWe, rods left alone | What happened |
|---|---|
| At 5 a minute | Pressurizer level fell through 17 % after 2 min 10 s and reached about 9 % |
| At 200 a minute | It fell through 17 % after 34 seconds and reached 4 % |

At 17 % the plant switches off the pressurizer heaters and shuts letdown, the line that lets coolant out. Withdraw rods while the load rises, and stop the load if the level drops below 20 %.

### 3.4.4 Coming off line

Lower the load first. From full power, both **TRIP** and **UNLOAD** made the pressurizer relief valve open after 4 to 5 seconds and tripped the reactor after 8.

From half power the reactor stayed on, at about 35 %, with the steam going to the dumps.

The turbine also trips by itself on any of these:

- a reactor trip
- the main steam valve shut
- both main feed pumps lost
- steam generator level at 90 %
- condenser vacuum too low
- no cooling water to the condenser

### 3.4.5 Getting back on line

1. Reset the reactor trip, if there was one, and bring the reactor back to power.
2. Press **LATCH**. If something still holds the turbine off, a message says what.
3. Type the load. A turbine trip sets **LOAD** to 0, so the turbine takes no steam until you do this. A number typed before **LATCH** waits, then the turbine climbs to it from 0 at **RATE**.

If **LOAD** shows a number and **OUTPUT** stays at 0, the turbine is still tripped. With the reactor at power, press **LATCH**.

## 3.5 Condenser and cooling water
<!-- was 03 §13.0 -->

The condenser turns the turbine's steam back into water. Cold water from outside runs through its tubes. When steam becomes water it takes up far less space, and that leaves a vacuum. A good vacuum lets the turbine get more work from the same steam.

The water collects at the bottom of the condenser, in the hotwell. The main feed pumps take it from there.

### 3.5.1 What you can do

You control one thing, on the **CONDENSER COOLING** card: **WATER TEMP**, the temperature of the outside water. The range is 35 to 85 °F (1.7 to 29.4 °C). Every start uses 50 °F (10 °C).

| Water temperature | Vacuum at full power | Output with **LOAD** at 100 |
|---|---|---|
| 35 °F (1.7 °C) | 28.4 inHg (inches of mercury; 96.3 kPa) | 102.6 MWe |
| 50 °F (10 °C) | 27.5 inHg (93.2 kPa) | 100.0 MWe |
| 60 °F (15.6 °C) | 26.7 inHg (90.3 kPa) | 98.3 MWe |
| 77 °F (25 °C) | 24.7 inHg (83.6 kPa) | 95.3 MWe |
| 85 °F (29.4 °C) | 23.4 inHg (79.3 kPa) | 93.9 MWe |

The reactor does not notice. It makes the same heat and the same steam in every row.

### 3.5.2 What happens as vacuum falls

| Vacuum, **COND VAC** | What happens |
|---|---|
| 25 inHg (84.7 kPa) | Alarm: **Condenser Vacuum Low**. Water at about 75 °F (23.9 °C) is enough to cause it at full power |
| 22.3 inHg (75.6 kPa) | The steam dump is blocked. It works again above 24.9 inHg (84.3 kPa) |
| 22 inHg (74.5 kPa) | Alarm: **Condenser Vacuum Trip Level** |
| 20 inHg (67.7 kPa) | The turbine trips |

Warm water alone does not trip the turbine. A large air leak did, 6½ minutes after it started at full power.

If the cooling water stops, the turbine trips at once and the steam dump is blocked. The atmospheric dump takes the steam.

### 3.5.3 The hotwell

The scale on the side of the condenser runs from 0 to 100 %. Normal is 50 %. The alarms are at 43.75 % and 58.33 %. A tank refills the hotwell slowly, so a small loss is made up.

A level that keeps falling means steam is leaving the plant and not coming back. Below 5 % the feed pumps begin to lose their supply. When it is empty, main feed stops.

## 3.6 Speed, chart, saving, settings, failures and keys
<!-- was 03 §15.0 -->

### 3.6.1 The clock and speed

The plant's clock is at the top of the side panel. The ▶ button beside it starts and stops the plant. When you start it again it always runs at 1×.

The speed buttons are under **Time Warp**. On a phone, tap the speed at the top to open them. From 1× to 60× the plant is calculated in the same small steps. At 600× and 3600× the steps are larger. Use those two for long quiet waits, such as a heatup.

- At any speed above 1×, gray dashes move around the plant diagram. A tab over the board shows the speed and how much plant time has passed.
- The number beside **Time Warp** is the speed you are really getting. Amber means your computer cannot reach the speed you asked for.
- The 600× and 3600× buttons go dark while the plant is changing fast. If you are using one, the speed drops to 60×.
- A reactor trip, a new failure or the first alarm on a quiet board drops the speed to 1×. So does any new critical alarm, unless the same alarm came on less than 5 plant-minutes before. If an alarm that came back like this then stays on for 60 plant-seconds, the speed drops to 1× after all. A message gives the reason.
- Sometimes the plant holds the clock at 1× until you act. This happens on a heatup, when it is time to open the accumulator valve. The message says what to do.

A walkthrough sets the speed for you. Two seconds before it speeds up, the tab says so. Press **Stay at 1×** to refuse for that step. To set the speed yourself all the time, untick **Auto warp** under the speed buttons.

### 3.6.2 The strip chart

The chart under the board draws readings over time.

- **What it draws.** Each line is what the plant's gauge shows, so a failed gauge draws a wrong line. A few things have no gauge, such as fuel temperature. Those show the true value.
- **Choosing lines.** Press the **⚙** button. Each channel has two boxes: **Indication** is the gauge and **Physics** is the true value. With both ticked, the true value is the dashed line.
- **How much time it shows.** At 1× you can pick 1, 5, 10 or 30 minutes. At higher speeds the choices are longer, up to 12 hours.
- **Shading** beside a line marks a swing too short for the line to show, such as a relief valve that opened and shut between two points. A steady line has none.
- **Small ticks** along the bottom are your own actions. Point at one to see what you did and when.
- **CSV** saves the chart as a table for a spreadsheet. The older a reading is, the longer the gap to the next stored one. Columns ending in **_low** and **_high**, at the end of the table, hold the lowest and highest value a reading had inside each gap.

### 3.6.3 Going back in time

Press **Rewind** on the chart, then click the moment you want. The plant goes back to the nearest mark. In free play there is a mark for every 20 seconds you have played, and the last 32 are kept, about 10 minutes. **Esc** cancels.

### 3.6.4 Saving and starting again

- Press **Settings**, then **Save**. On a phone, **Settings** is under **☰**. Your browser downloads a file named `reactor_save.json`. **Load** opens it again.
- Free play and walkthroughs also save themselves about every 30 seconds in your browser. **Continue**, at the top of the **Main Menu**, brings that plant back. Scenarios are not saved this way.
- **Announcements**, at the top of the **Main Menu**, says what is new. **Hide** folds it to one line, until there is something newer. **Show** opens it again. On a phone held sideways it starts folded. **All changes** opens the changelog.
- **Reset the plant**, in the **Main Menu**, returns to the start you chose. It asks first, because your present plant is lost.

### 3.6.5 Settings

| Setting | What it does |
|---|---|
| **Units** | US or SI, for the whole board, the chart and the walkthrough cards |
| **Fast-forward dropout** | Off stops trips, failures and alarms from dropping the speed to 1× |
| **Save / Load** | As above |
| **About** | The disclaimer, the license, the changelog and a contact address |

The plant is paused while the window is open.

### 3.6.6 Making something fail

The **Inject Failure** tab is in the side panel in free play only.

1. Find the failure in the list and read its line of description.
2. If it has a number box, type the size first.
3. Press **Inject**. The button changes to **Clear**.
4. Handle it. Chapter 6 has a page for each one.
5. Press **Clear** to end the failure. The plant keeps the damage and the lost water. Use **Rewind** or **Reset the plant** for a fresh start.

Some failures wait for their moment. **Armed** means it has not acted yet, and **Fired** means it has. The tab tells you the truth about the failure even when the board does not.

**Advanced instrument failure**, at the bottom of the tab, fails any single gauge. **Stuck** freezes it, **Drift** makes it creep away, **Noisy** makes it jump about, and **Dead** drops it to the bottom of its range. The plant itself is not changed, but the automatic controls and trips that use that gauge are fooled.

### 3.6.7 Keys

| Key | What it does |
|---|---|
| **Space** | Start or stop the plant |
| **1** to **6** | Speed: 1×, 5×, 10×, 60×, 600×, 3600× |
| **Up** and **Down** arrows | Withdraw or insert the control rods. A tap moves one step. Hold to keep moving |
| **A** | Acknowledge all alarms |
| **M** | Open or close this manual |
| **?** | Open or close the help page |
| **Esc** | Close the open window, or cancel **Rewind** |

The keys do nothing while you are typing in a box.
