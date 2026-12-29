# 4. How it works

**Revision:** 37  

This chapter explains why the readings move the way they do. Each part of section 4.1 gives you one thing to do and tells you what then moves. Start each one from **Hot Full Power** unless it says otherwise, and leave everything else alone.

## 4.1 The energy path and nine things to see

The fuel makes heat by splitting atoms. The coolant, which is water at high pressure, carries that heat to the steam generator. There it boils a second, separate body of water. The steam turns the turbine, and the turbine turns the generator. The condenser turns the used steam back into water, and the feed pumps send it round again.

At full power the reactor makes 300 MWt of heat and the generator makes 100 MWe of electricity. Most of the rest leaves through the condenser.

If one step takes less heat than the step before it delivers, something gets hotter. If it takes more, something gets colder. Most of what you see on the board follows from that.

The nine parts below can be done in any order. Each needs a fresh start: press **Reset the plant** in the **Main Menu**. Watch the readings on the board, and use the strip chart (section 3.6.2) to see how they move together.

### 4.1.1 Power follows the load

**Do this.** Type 80 in **LOAD** on the **TURBINE-GENERATOR** card. Do not touch the rods.

| Reading | Before | After 5 minutes |
|---|---|---|
| **OUTPUT** | 100 MWe | 80 MWe |
| **REACTOR POWER** | 100 % | 79 % |
| **AVG COOLANT TEMPERATURE** | 580 °F (304.4 °C) | 590 °F (310 °C) |

**Why.** The turbine takes less heat, so the coolant warms. Neutrons must be slowed by water before they can split more atoms. Warm water is less dense and slows them less well, so power falls. As power falls the fuel cools, and cooler fuel absorbs fewer neutrons. Power stops falling when the two effects cancel.

### 4.1.2 The rods set the temperature

**Do this.** After the load cut above, wait until 15 minutes have passed. Then hold **INSERT** under **CONTROL** at **MED** until the bank has moved 54 steps, from 606 to 552.

| Reading | Before | 9 minutes later |
|---|---|---|
| **AVG COOLANT TEMPERATURE** | 588 °F (308.9 °C) | 574 °F (301.1 °C) |
| **ΔREF** | about +15 °F (8.3 °C) | about +1 °F (0.6 °C) |
| **REACTOR POWER** | 79 % | 79 % |

**Why.** Power dips to about 73 % while the rods move. The turbine still takes the same heat, so the coolant cools. Cooler water brings the power back. The rods changed the temperature, and the load kept the power.

**ΔREF** is the distance from the target temperature for the present load. Keeping it near zero is your job, because this plant does not move the rods for you. Too hot leaves less margin against boiling. Too cold lowers the steam pressure, and the turbine may then be unable to carry the load.

### 4.1.3 Pressure is the margin against boiling

**Do this.** Type 2160 in **SET PZR PRESSURE** with **SPRAY** and **HEATER** in **AUTO**.

| Reading | Before | After 1 minute |
|---|---|---|
| **PRIMARY PRESSURE** | 2236 psi (15.42 MPa) | 2187 psi (15.08 MPa) |
| **SUBCOOLING MARGIN** | 42 °F (23.3 °C) | 39 °F (21.7 °C) |
| **AVG COOLANT TEMPERATURE** | 580 °F (304.4 °C) | 580 °F (304.4 °C) |

**Why.** Water boils at a higher temperature when the pressure is higher. **SUBCOOLING MARGIN** is the distance between the hottest water and boiling. It shrinks when pressure falls and when the water warms.

Temperature also moves pressure. During the load cut in 4.1.1 the water swelled as it warmed, pushed into the pressurizer and squeezed the steam there. Pressure rose to 2265 psi (15.62 MPa) before the spray stopped it.

### 4.1.4 Level is not the amount of water

**Do this.** Repeat 4.1.1 and watch **PRESSURIZER LEVEL**.

The level climbs from 62 to 70 % in 4½ minutes. No water was added. The amount in the loop went down slightly, by less than 1 %.

**Why.** The same water takes more room when it is warm. The pressurizer is where the extra volume goes. The right level therefore changes with temperature: 25 % at no load and about 62 % at full power. Section 4.2 shows a worse case, where the level reads full while the plant is running out of water.

### 4.1.5 The steam generator takes the heat away

**Do this.** Open the **Inject Failure** tab and start **Loss of Main Feedwater**.

| Time | What happened |
|---|---|
| 1 second | The turbine tripped, because it cannot run without feedwater |
| 7.5 seconds | The reactor tripped on high pressure |
| 10 seconds | The coolant was 8 °F (4.4 °C) hotter, at 588 °F (308.9 °C) |
| 40 seconds | Auxiliary feedwater began to flow |
| 8 minutes | **STEAM GENERATOR LEVEL** was steady near 35 % and the coolant near 549 °F (287.2 °C) |

**Why.** At power, the steam generator is the only thing large enough to cool the reactor. The moment it takes less heat, the coolant warms. A steam generator needs both water to boil and somewhere for the steam to go. Check both after any trip.

### 4.1.6 A reactor cannot be switched off

**Do this.** Press **SCRAM** twice. Watch the steam dump on the drawing after **REACTOR POWER** reaches 0.

**REACTOR POWER** reads below 1 % after one minute. The dump valve is still about 11 % open ten minutes later, because the core is still making steam.

**Why.** Splitting atoms stops within seconds. The pieces left behind are radioactive and keep giving off heat. This is called decay heat. **REACTOR POWER** does not show it. Section 4.2 gives the amounts.

### 4.1.7 Xenon builds up after power is lowered

**Do this.** Repeat 4.1.1. Speed up the clock and watch **AVG COOLANT TEMPERATURE** for a day.

| Hours after the change | Coolant temperature | Xenon, compared with full power |
|---|---|---|
| 1 | 584 °F (306.7 °C) | 104 % |
| 5 | 577 °F (302.8 °C) | 109 % |
| 10 | 582 °F (305.6 °C) | 106 % |
| 24 | 593 °F (311.7 °C) | 98 % |

**Why.** Xenon is a gas made in the fuel. It absorbs neutrons. Most of it forms hours after the atoms split, and neutrons destroy it. When power drops, less is destroyed but the old supply keeps arriving. The extra xenon holds the reaction back, so the coolant cools. Later the supply falls too, and the coolant warms again.

No gauge shows xenon. A real operator sees only the temperature drift. Here the **Indications** tab lists it. To hold the temperature, move the rods or change the boron.

### 4.1.8 Boron for slow, large changes, the rods for quick ones

**Do this.** On the **BORON** card type 700 and press Enter. Full power starts at 613 ppm (parts per million). Do not touch the rods.

| Time | **BORON CHEM** | **AVG COOLANT TEMPERATURE** | **REACTOR POWER** |
|---|---|---|---|
| Start | 613 ppm | 580 °F (304.4 °C) | 100 % |
| 10 minutes | 638 ppm | 567 °F (297.2 °C) | 94 % |
| 30 minutes | 698 ppm | 526 °F (274.4 °C) | 73 % |

**Why.** Boron is dissolved in the coolant and absorbs neutrons everywhere at once. It changes slowly, over many minutes. The rods act within seconds. Operators use boron to choose the rod position at which the reactor runs, and the rods for quick corrections.

Here power fell although the load box still said 100. The coolant became so cool that steam pressure dropped, and the turbine valve was fully open and could not take more.

### 4.1.9 Shrink and swell: the level first moves the other way

**Do this.** Press **TRIP** on the **TURBINE-GENERATOR** card. Watch **STEAM GENERATOR LEVEL**.

The gauge falls from 65 to about 43 % in 13 seconds. During the same time the water in the steam generator increased by 5 %. The gauge then rises past 75 % before it settles.

**Why.** The gauge measures the water beside the boiling region. When steam flow stops, the bubbles collapse and that water drops away for a moment. This is called shrink. When steam flow rises suddenly the reading rises. That is called swell. Wait a minute or two before you act on this level after a sudden change.

## 4.2 After shutdown: heat, xenon and boiling

### 4.2.1 How much heat is left

Heat still made in the core after a **SCRAM** from a long run at full power:

<!-- check:decay-times -->
| Time | Share of full power | Heat |
|---|---|---|
| 1 minute | 4.4 % | 13 MWt |
| 10 minutes | 2.5 % | 7.4 MWt |
| 1 hour | 1.4 % | 4.3 MWt |
| 6 hours | 0.94 % | 2.8 MWt |
| 1 day | 0.66 % | 2.0 MWt |

A reactor that has just started has little of this heat. One that has run for weeks has all of it. This is why cooling has to go on for days, and why losing it matters even after a trip.

Two things must keep working after a trip. Water has to carry the heat out of the core, and something has to take the heat from that water. On a hot plant that is the steam generator, with auxiliary feedwater to keep it filled and a dump valve to let the steam out. On a cold plant it is the shutdown cooling system.

The coolant pump is not essential for this. When it stopped at full power, the reactor tripped and the pumped flow ran down over a few minutes. After that the water still moved at about 6 % of the normal flow. Hot water rises to the steam generator, cools there and sinks back. This is called natural circulation. It works only while the loop is full of liquid. Steam in the pipes stops it.

### 4.2.2 Xenon after a trip

After a trip nothing destroys xenon, so it climbs much further than after a small load change. It reached 189 % of its full-power amount after 8 to 9 hours. A day after the trip it was still at 115 %.

At its highest it held the reactor back by a further 2,100 pcm, about half of what the whole control bank can do. A pcm is a unit for how far the chain reaction is from balance. If you restart in this period, expect to pull the rods much further or to dilute the boron. As the xenon fades, the reactor moves back toward starting. Watch for that.

### 4.2.3 When the loop boils

If pressure falls far enough, **SUBCOOLING MARGIN** reaches 0 and the coolant boils. Steam in the loop pushes water up into the pressurizer. The level rises while the plant loses water.

**Do this.** At full power, start **PORV Stuck Open** on the **Inject Failure** tab. On the drawing, press **OPEN** beside the relief valve (PORV), then **CLOSE** a few seconds later. The valve does not close. Emergency injection starts after about 3 minutes. At 5½ minutes, press **STOP** on the **ECCS** card.

| Time | **SUBCOOLING MARGIN** | **PRESSURIZER LEVEL** | Water really in the loop |
|---|---|---|---|
| 5 minutes | 40 °F (22.2 °C) | 41 % | 99 % |
| 9 minutes | 1 °F (0.6 °C) | 36 % | 98 % |
| 15 minutes | 0 | 100 % | 96 % |
| 1 hour | 0 | 100 % | 72 % |

With injection left running, the water never fell below 98 %, and the margin returned to 23 °F (12.8 °C) by 17 minutes.

Do not leave the valve on **OPEN**. It then opens much further, and the plant loses water about four times as fast: 16 % was left after 1 hour. The margin was 0 within 2 minutes, and it stayed at 0 with injection running.

The rule: **when the margin is 0, the pressurizer level does not tell you how much water is in the loop.** Leave safety injection running until the margin is back. Chapter 7 tells the story of a crew that had no such rule.

## 4.3 How the gauges work
<!-- was 03 §16.0 -->

The board shows what the gauges say. A gauge differs from the plant in four ways.

- **It is late.** Temperatures follow about 4 seconds behind, levels 2 to 3 seconds, pressure half a second.
- **It is never quite still.** A steady reading moves a little by itself. Look for a trend before you act.
- **It has a range.** A reading at the end of its scale may mean "at least this much".
- **It can fail.** It can stick, drift or read a wrong value.

The plant reads the same gauges. Trips, alarms and nearly every **AUTO** control act on the reading, not on the truth. A failed gauge can therefore make the plant do the wrong thing, or stop it doing the right one. A few devices need no gauge. The spring-loaded safety valves open on the real pressure, and the turbine trips on the real condenser vacuum.

Two readings need special care:

- **PORV** shows what the pressurizer relief valve was told to do. It can read **CLOSED** while the valve is open.
- **SUBCOOLING MARGIN** is worked out from the pressure gauge and the hotter of two temperature gauges. If one of these is wrong, the margin is wrong.

**How to catch a bad reading.** Compare it with a second one that should agree.

| If you doubt | Compare it with |
|---|---|
| **PRESSURIZER LEVEL** | **SUBCOOLING MARGIN**, **PRIMARY PRESSURE**, and **CHARGING** against **LETDOWN** |
| **AVG COOLANT TEMPERATURE** | The hot and cold pipe readings, and steam pressure |
| **PORV** | The temperature beside the valve and the relief tank pressure |
| **STEAM GENERATOR LEVEL** | **STEAM FLOW** against **FEED FLOW** |
| **REACTOR POWER** | **OUTPUT** and **Δ TEMP AVG** |

**See both at once.** The **Indications** tab lists every reading in two columns. **Plant** is the gauge. **Physics** is the truth. A row is marked when they disagree. A real control room has no such column, so try to decide first and look afterwards.

Point at any gauge on the board to see what it measures.

## 4.4 How this differs from a real plant

This is a small plant designed for learning. It behaves like a real pressurized water reactor, with these exceptions. The list holds only what could mislead you.

**The equipment**

- **One of each.** There is one coolant loop, one steam generator and one coolant pump. Real plants of this type have two to four loops, so one pump can stop while others run. Here losing the only pump trips the reactor in about 5 seconds, and all forced flow is gone.
- **One button for two pumps.** A real plant has two separate sets of safety pumps. Here one button works both, and you cannot run one set alone.
- **One gauge for most readings.** Real plants compare three or four, so one failed gauge does not decide. Here one bad gauge can mislead you and the controls.
- **The core is one piece.** In a real plant, xenon can build up more in one half of a tall core than in the other, and the power then moves between the top and the bottom. Here the core has no top and no bottom, so you do not see that.

**The controls**

- **You move the rods.** A real plant can hold its temperature with automatic rods, and has several groups of control rods. Here there is one control bank and one shutdown bank, and neither moves unless you move it or the reactor trips.
- **One press puts the generator on the grid.** A real crew brings the turbine up to speed and matches it to the grid first. Here **LATCH** does it all.
- **Boron is read live.** A real crew takes samples and waits for the result. Here **BORON CHEM** always shows it.
- **Containment spray and fans have no switch.** They start by themselves. A real crew can also start the spray by hand.

**What happens in an accident**

- **A turbine trip does not trip the reactor directly.** In a real plant above about half power it does. Here high pressure trips the reactor about 7 seconds later.
- **The main steam valve does not close for every broken steam line.** A real plant also closes it on high steam flow with falling temperature. Here a break of 30 % at full power left it open, and steam pressure fell to 39 psi (0.27 MPa) in 10 minutes. Press **CLOSE** on the valve yourself (section 3.3.3).
- **There are no radiation monitors.** A real crew uses them to recognize a broken steam generator tube. Here the signs are a steam generator level that rises while the pressurizer empties.
- **Hydrogen never burns.** It can pass the limit at which it burns in the containment building, and the alarm comes on, but nothing ignites. At Three Mile Island it did burn.

**What is left out.** Nothing here works out radiation doses or releases. The plant does not age: the fuel does not wear out. Refueling is not included.

Times and pressures belong to this plant. Do not use them for a real one.
