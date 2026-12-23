# 02 — Simulator User Guide

**Document:** PWR-SIM-01  
**Title:** Reactor⚛️Dynamics — PWR Trainer Operation  
**Revision:** 36  

---

## 1.0 Purpose

Provide step-by-step instructions to launch the simulator, navigate the human-machine interface (HMI), select plant modes and missions, and use trainer tools without modifying plant state incorrectly.

---

## 2.0 Starting the simulator

### 2.1 Requirements

- A current browser. The simulator is best on a desktop or laptop. It opens on a phone, but the
  controls are small.
- No installation, server, or WebAssembly required for normal use.

### 2.2 Launch

1. From the home page, open the **PWR** control room — or open the offline download, a single HTML file that runs with no internet connection.
2. Confirm the board fills the plant area with its **vital-parameter tiles** across the top, and that the right column shows the Instructor, the tool tabs, and the System Scanner.
3. The Main Menu opens on every load. If it is closed, press **Main Menu** in the tools row; the plant is the Pressurized Water Reactor.

### 2.3 First actions (recommended)

| Step | Action |
|------|--------|
| 1 | Press **Main Menu** in the tools row (it also opens on every load) |
| 2 | Click **Free Play** |
| 3 | Select the starting condition (or pick **Walkthroughs** for a guided session, or **Scenarios** for an accident) |
| 4 | Starting conditions: **Hot Full Power** (Mode 1), **At Power — power ascension** (Mode 1), **Hot Standby** (Mode 3), or **Cold Shutdown** (Mode 5) |
| 5 | Press **Play** if paused; set speed **1×** until familiar |

---

## 3.0 Board layout (PWR)

The PWR uses a **single full-plant synoptic board** as the sole control surface — one stage
carrying the plant mimic, its control cards, and the vital-parameter tiles. **There is no view
switcher and no separate gauge strip**: the tiles are part of the board.

```
┌─ PWR BOARD (one stage) ─────────────────────────────────────┐┌ Sim clock / Play / Speed ─┐
│ [Power][Tavg][Subcool][Pressure][PZR Lvl][SG Lvl]  ← tiles  ││ 📖 Manual  ? Help         │
│                                                             │├ Instructor ───────────────┤
│              PLANT MIMIC + CONTROL CARDS                    ││ commentary / gates        │
│   (rod control, PZR, CVCS, ECCS/RHR/AFW, SG feed,           │├ Tools ────────────────────┤
│    steam dump, turbine-generator, condenser cooling …)      ││ Operate  Inject Failure   │
│                                                             ││ Graph  Physics  Settings  │
├──────────────────────────────┬──────────────────────────────┤├ System Scanner ───────────┤
│ Strip chart (trends)         │ Alarm panel                  ││ hover = name; click = full │
└──────────────────────────────┴──────────────────────────────┘└───────────────────────────┘
```

### 3.1 Vital-parameter tiles

Six tiles across the top of the board. Each shows the reading, a short trend trace, and the
**seven protection regions** behind it — trip · alarm · acceptable · NORMAL · acceptable ·
alarm · trip — drawn from the plant's live protection tables, so a retune moves the tile with
it. Always instrument readings, never truth (HR1).

| Tile | Meaning |
|------|---------|
| REACTOR POWER | Neutron power, % rated |
| AVG COOLANT TEMPERATURE | Tavg — the band tracks the sliding Tavg program |
| SUBCOOLING MARGIN | Margin to boiling — **TMI truth-teller** |
| PRIMARY PRESSURE | RCS pressure; the green band is the pressurizer's own control band |
| PRESSURIZER LEVEL | Pressurizer water level, % |
| STEAM GENERATOR LEVEL | SG narrow-range level, % |

**Units follow Settings → Units** (§7.6): US customary (psi / °F) or SI (MPa / °C), tiles and
strip chart together.

### 3.2 Board cards (control homes)

The cards are laid out around the mimic. **Nothing on the board is tabbed** — every card is
visible at once, which is the point of a single-stage board.

| Card | Primary controls |
|------|------------------|
| **REACTOR / ROD CONTROL** | Control bank Raise/Lower, rod speed, nudge, SCRAM (+ RPS reset) |
| **CONTROL** / **SHUTDOWN** | Control-bank and shutdown-bank position, insertion limit |
| **NUCLEAR INSTRUMENTATION (NIS)** | Source/intermediate range, SUR, SR detector, trip blocks, 1/M plot |
| **PRESSURIZER** (+ **HEATER**, **SPRAY**) | Pressure, Pressure SP, heaters, spray, level |
| **CHARGING** / **LETDOWN** / **BORON** | Charging pump and flow, CVCS Inventory Control AUTO, letdown orifices, borate/dilute and boron target |
| **ECCS** (×2) / **RHR** / **AFW** / **AUX FEED WATER** | HPI/LPI, RHR alignment and HX flow split, AFW pump and throttle, ESF AUTO re-arm |
| **SIT** | Accumulator status — passive, discharge indication only |
| **STEAM GEN FEED** | SG level, steam flow / feed flow matched pair, feed pump, MSIV |
| **STEAM DUMP** | Dump valve position, Dump SP, AUTO/MANUAL |
| **TURBINE-GENERATOR** | LOAD (MWe), RATE (MWe/min, how fast LOAD walks), LATCH / TRIP / UNLOAD, OUTPUT (MWe), GOVERNOR (%) |
| **CONDENSER COOLING** | Condenser vacuum (COND VAC); circulating-water inlet temperature (the WATER TEMP box) |

**What is in a pipe** shows by shape as well as by color:

| Drawn in the pipe | Contents |
|---|---|
| Thin straight streaks in the water's own color | Water |
| White bubbles with a dark edge, growing into long pockets | Water with steam in it; the more white, the more steam |
| Pale gray with soft wisps that curl | Steam |
| Dark, with no marks | Empty |

The marks move the way the flow goes, and faster with more flow. With no flow they stand still. `03` §8.2 has the detail for the reactor coolant loop.

Drag the grey bar at the diagram's right or bottom edge to resize it; double-click the bar to reset.

The equipment stands on the mimic as machines, with its readings on it or on a small panel beside it: the
condensate polisher (two resin vessels), the two aux feed pumps, the accumulator, the refueling water tank
(ECCS), the volume control tank and the pressurizer relief tank.

PORV, block valve, RCPs, MSIV and the safety valves live **on the mimic itself** rather than
on a card. Each valve you can work has a small button beside it: it reads **OPEN** while the valve is
shut and **CLOSE** while it is open, from the plant's indications. The PORV, its block valve, the
accumulator isolation valve, the AFW block valve and the MSIV have one; clicking the valve itself does
the same. A relief or safety valve that is passing steam lights up light blue, with steam at its outlet.
`03_CONTROLS_AND_INDICATIONS.md` is the per-control reference.

### 3.3 Right column

| Region | Function |
|--------|----------|
| **Sim controls** | Play/Pause, speed 1× / 5× / 10× / 60× and the two WARP rungs 600× / 3600× with the achieved-rate readout beside them, Manual, Help, Contact, and **Board focus (⛶)** — hides this column and enlarges the board |
| **Manual button** | In the tools row: this manual. **Open in new tab** puts every chapter on one page in its own browser tab, beside the running plant |
| **Main Menu button** | In the tools row beside Settings: choose a walkthrough, a scenario or Free Play, and Reset (§5.0) |
| **Instructor** | Scenario commentary, gates, walkthrough step grading |
| **Tools** | **Operate · Inject Failure · Graph · Physics · Settings** (§7.0) |
| **System Scanner** | **The inspection surface — hover anything to name it; click the block to expand it** (§3.4) |

### 3.4 System Scanner — the inspection surface

The Scanner answers "what is this?" in **two tiers**, and it covers the whole board: every
card, control, component and indication, plus the shell chrome, the vital-parameter tiles and
the active alarm tiles.

| Tier | How | What you get |
|------|-----|--------------|
| **Collapsed** | Point at anything | The name and one sentence — what the thing does |
| **Expanded** | **Click the Scanner block**, then point | The full account: how it behaves, what it is wired to, and the trap that catches people |

Expanded entries carry a **📖 Manual** link that opens the on-screen Operator's Manual **at
the exact section documenting that item** — the fastest route from "what is this knob" to the
procedure that uses it. The collapsed/expanded choice is remembered between sessions.

Alarm-tile detail is **generated from the plant's own protection table**, so it states the
real setpoint in your selected units and cannot drift from a retune.

**NOTE:** hovering does **not** ring or highlight the element. The only glows on the board are
the Instructor's (blue) and the walkthrough's step preview (green) — both of which point at
something you did *not* choose to look at.

---

## 4.0 Sim controls and keyboard shortcuts

### 4.1 Time control

| Control | Effect |
|---------|--------|
| **Play / Pause** | Start or freeze simulated time (diagram freezes when paused) |
| **Time Warp** | The speed buttons. Two tiers. **PLAY: 1×, 5×, 10×, 60×** — the full physics at its 0.02 s step, identical at every rung. **WARP: 600×, 3600×** — the same physics at a coarser 0.5 s step, for the long quiet evolutions: xenon, decay heat, boron, a heatup or cooldown |
| **Time warp frame** | While the clock is running faster than 1×, gray dashes move clockwise round the plant diagram. The faster the speed, the longer, thicker and quicker the dashes. A tab over the board gives the speed and the plant time that has passed since the clock left 1×. If the plant cannot be run as fast as you asked, the tab gives the speed it is running at, the same number as the one above the speed buttons. The frame follows the clock, not the button: WARP dropped or refused shows 60×, and a pause takes the frame away. Back at 1×, the tab says how much plant time passed, and the reason if an alarm or a trip slowed the clock. With reduced motion set on your computer, the dashes stand still. On a computer that is slow to draw the board, they stand still |
| **Before a walkthrough speeds up** | When a walkthrough is about to raise the speed from 1× by itself, the tab says so for two seconds first, for example "Speeding up to 600× until PRIMARY PRESSURE is above 2200 psi". The plant keeps running at 1× during those two seconds. Press **Stay at 1×** to keep 1× for that step; the next step may speed up again. While it runs fast, the tab also gives what the step is waiting for and the reading now. To stop a walkthrough changing the speed at all, untick **Auto warp** under the speed buttons |
| **Auto warp** | A box under the speed buttons, shown only during a walkthrough. Ticked (the default), the walkthrough sets the time warp for you. Unticked, the speed is yours. Beside it, up to two lines say why the speed changed; point at them for the whole message |
| **Achieved rate** | The badge under the words **Time Warp**, above the speed buttons, reads **actual N×** — the plant-time actually passing per second of wall clock. Green: keeping up with the request. Amber: behind it — the physics cannot keep up with the request, which at 3600× is the ordinary state of most machines. Red: the page itself is stalling |
| **NOTE** | On PLAY the physics timestep stays 0.02 s and acceleration runs more steps per wall-clock second. On WARP the step is 0.5 s: over a sim hour every channel stays inside its own instrument noise of the 0.02 s plant (see **12** §2.1), and the buttons are **dark while the plant is in a transient** — WARP is refused then, and lets go on its own. While the plant is leaking WARP takes a finer step (0.25 or 0.1 s), and with less than half the coolant left it takes PLAY's 0.02 s, so late in a large break it runs much slower than the button says |

**CAUTION:** High speed during approach to criticality or load rejection can leave you behind the plant. Use 1×–10× for startups and transients until proficient.

**WARP lets go by itself.** The moment the plant moves fast — a reactor trip, a new equipment
failure, a first alarm on a quiet board, any new critical alarm, power moving faster than 2 %/s or pressure faster than
40 psi/s (0.276 MPa/s), or the loop asked for more sub-steps than it can give — WARP drops to
**60×** and a toast names the reason. The two WARP buttons stay dark for as long as the
condition stands, and light again the moment it lifts — there is no timer. Asking for WARP while
it is unavailable lands you at 60× with the same toast. A mission's own fast-forward never uses
WARP.

**The plant can hold the clock.** Where the plant needs you and cannot let you skip past — today
the accumulator arming window on a heatup, from the **665 psi (4.585 MPa)** cover gas until the
accumulator valve is open — the clock drops to **1×** and every speed button above it is refused,
with the reason in the scanner bar under the board. Opening the valve releases it. This hold
ignores the fast-forward dropout setting, because the point of it is that the window cannot be
recovered once passed.

**A walkthrough drives the speed control for you.** While a walkthrough is running, each step
sets the clock to the rate that step should be played at: the rung named on its ⏩ wait line for a
long wait, a slower rate where the step names its own — the four steps of the approach to
criticality and the pull into Mode 1 run at **10×** or **5×** against the wait line's rule of
thumb, because a rod step has to land while you can still read the rate — and **1×** for
everything else. It also comes back down to
**1×** the moment the step's
check-off criterion is met, so a fast-forward cannot run the plant past the thing the next step is
about. Both moves are announced on the line under the speed buttons —
*The walkthrough set the speed to N×.* (with *— watch the chart.* on a step that asks you to watch
two readings move together), and *Step done — the walkthrough set the speed back to 1×.* You keep the bar: any rung you press stands for the rest of that step, and the walkthrough
takes the clock again at the next one. The step's own rung stays marked on the strip throughout,
and pulses only while the plant is not on it.

**Fast-forward dropout.** Acceleration snaps back to **1×** when something arrives that you
have to look at: a **reactor trip**, a **new equipment failure**, or the **first alarm on an
otherwise quiet board**. A toast names the reason. Alarms that follow while the board is
*already* lit do **not** drop the clock — inside a casualty those are the consequences you
are already working, and stopping for each one would make fast-forward useless exactly when
a long evolution (cooldown, boration, decay-heat wait) needs it. Standing alarms therefore
suppress alarm dropouts for as long as they stand; a trip, a new failure, safety injection or
any new **critical** alarm still gets through (a walkthrough step that causes one on purpose
lists it as expected, and that one does not). A shut-down plant can keep its board lit for
whole evolutions (Low Coolant Temperature, Turbine Trip), and before this rule Coolant Boiling
arrived on such a board and rode the clock for 1.7 plant-hours. Turn the whole behavior off at **Settings → Fast-forward dropout**.

### 4.2 Keyboard (global)

| Key | Action |
|-----|--------|
| **Space** | Play / Pause (when not focused on a hold-button) |
| **A** | Acknowledge all alarms |
| **M** | Open / close Operator’s Manual overlay |
| **?** | Help overlay |
| **Esc** | Close overlays |

### 4.3 Destructive control arming

Three controls on the board need a second press: **SCRAM**, **ROD MG** (the rod drive trip beside it)
and **closing the MSIV**. **SCRAM** is a **two-press CONFIRM** with a
**3 s** arm window: the first press reads `CONFIRM`, a second press inside the window trips the
reactor, and letting the window expire disarms it with no action taken.

After the trip the same button becomes the **RPS reset** — it reads `PRESS TO RESET`, or names
what is blocking the reset when the plant is not ready (see `03` §3.5.1). The reset is refused
until the rods are seated.

Closing the **MSIV** works the same way: the first press turns the button beside
the valve yellow and it reads `CONFIRM?`, and a second press within 3 s closes it. Opening it takes one press.

**NOTE:** every **other** control acts on a **single press**, including ones with real
consequences: the **PORV block valve**, the turbine **TRIP**, and taking the generator **Off**
(the planned offline). Read the control before you click it. Save first (§11.0) if you are
experimenting.

---

## 5.0 Main Menu

Entry: **Main Menu**, in the tools row beside Settings. The menu also opens on every load, with
the plant paused until you close it or start something.

### 5.1 Selection order

1. **Continue** — shown only when this browser holds an autosave; picks up where you left off.
2. **Category** — **Free Play**, **Scenarios** (famous accidents to recreate yourself),
   or **Walkthroughs** (long, step-by-step guides through major evolutions). Clicking one moves the list to a narrow left
   column and shows that category's choices beside it; click another to switch.
3. **The choice inside it** — for Walkthroughs, a part of the **Startup** or **Shutdown** (*Startup Part 1* to *Part 3*, each with
   its starting and ending Mode; the next one to do is tagged **NEXT**); for Scenarios, **Three Mile Island** (§5.4); for Free Play, the
   starting condition and **Start Free Play**.

Once the plant has run, every **Start** (and **Reset**) asks before it replaces the plant you
have: a line reads *This restarts the plant. Your current plant will be lost.* with **Restart
plant** and **Cancel** beside it. Nothing happens until you press one.

### 5.2 Free Play vs training

| Mode | Use |
|------|-----|
| **Free Play** | Operator-driven; inject failures from the **Inject Failure** tab, which appears only in Free Play; the Instructor debriefs you after a trip or failure (§8.2) |
| **Walkthroughs** | Step-graded Startup and Shutdown parts, run from authored procedures |
| **Scenarios** | A famous accident to recreate and recover yourself, with every Free Play control (§5.4) |


### 5.3 Initial conditions (PWR Free Play) and plant MODES

| State ID | Label | Plant MODE | Board meaning |
|----------|-------|------------|---------------|
| `hot_full_power` | Hot Full Power | **Mode 1, At Power** | Critical ~100 %, ~100 MWe |
| `low_power` | At Power — power ascension | **Mode 1, At Power** | Critical, about **10 %** power and **10 MWe** — the hand-off point between the startup and the power ascension |
| `hot_zero_power` | Hot Standby | **Mode 3, Hot Standby** | Subcritical, hot T/P, control bank in, SR on |
| `cold_shutdown` | Cold Shutdown | **Mode 5, Cold Shutdown** | Subcritical, RCS **122 °F (50 °C) / 363 psi (2.50 MPa)**, **RCPs secured**, **RHR in service**, both banks in, the P-11 blocks taken, SR on, boron 938 ppm — the SG secondary rides at its own saturation, **1.8 psi (0.0127 MPa)** |

The cold end is **Mode 5, Cold Shutdown**. Take the plant up with **PWR-T20**, or run **PWR-T21** down from power; both run end to end. These four states are the whole Free Play list — there is no Mode 4, Hot Shutdown start; you pass through Mode 4 on the way.

### 5.4 The Three Mile Island scenario

Press **Main Menu → Scenarios → Three Mile Island → Start**. State ID `three_mile_island`. The strip chart starts on pressure, subcooling, pressurizer level and coolant inventory. The plant runs at **97 %** power and **97 MWe**. The pressurizer relief valve (PORV) will stick open the next time it opens, its lamp will read CLOSED, and the AFW block valve is shut. The PORV and its lamp read active on the Inject Failure tab.

Nothing goes wrong until you press **Start the accident** at the top of the Instructor tab. The clock at the top counts down (T-), and five plant-seconds later the condensate polisher trips, main feedwater is lost and the clock starts again from T+0. Below the button is a short list of the accident and of what the operators did to recover, with times; the steps you take are underlined, and the line above the list says so: *Underlined steps are yours. The rest happens by itself.* The time column has one form per kind of row: a bare time (`8 min`) is a moment, *from* a state that starts then (`from 14 min`), *by* a trend that has arrived by then (`by 27 min`), two times a spread (`25–30 min`), *~* a step cued on a reading rather than the clock (`~1 h 50 min`), and *if* a step most players never reach. A step turns light green with a tick once it has happened, and pointing at one lights its equipment on the board. With nothing pointed at, the board lights only when the next step is yours: the card that holds the control to press, and for a step cued on a reading only once the reading is there. An underlined step still open a minute (or a tenth of its time, if longer) past its listed time turns amber with a **!**, and clears when it checks off; the times are typical, steps cued on a reading ("When PRESSURIZER LEVEL is below 95 %", marked *~*) and *if* steps never turn amber, and nor do the rows that report what the plant did. A step that follows the plant, such as a valve left shut, un-checks if you undo it, unless a later step of the list undid it (STOP after START). Nothing is graded. The same holds in every Scenarios list. On Three Mile Island the line under the list gives the result once you press RCP ON, the last step: whether the fuel was damaged. If the core melts, the line says so at once and the list asks for nothing after ECCS START, because no later step can settle that plant. The **×** closes the list; a button on the Instructor tab brings it back. Rewind to before the press, or Reset, brings the start button back.

### 5.5 The Davis-Besse scenario

Press **Main Menu → Scenarios → Davis-Besse, 1977 → Start**. State ID `davis_besse`. On 24 September 1977, eighteen months before Three Mile Island, the pressurizer relief valve at Davis-Besse Unit 1, a Babcock & Wilcox plant in Ohio, stuck open at 9.5 % power. The operators stopped high-pressure injection because pressurizer level looked normal, the error Three Mile Island repeated. Our plant is a single-loop Westinghouse-style plant; Davis-Besse was a B&W two-loop plant with once-through steam generators, so the scenario follows its sequence, not its every number.

The plant runs at **9.5 %** power with the turbine off line and the steam dumps carrying the steam on steam pressure, as Davis-Besse's did (its turbine was down for a steam leak repair); the TURBINE TRIP alarm stands. The strip chart starts on the same four channels as §5.4. The PORV will stick open the next time it opens and its lamp will read CLOSED; both read active on the Inject Failure tab.

Press **Start the incident** on the Instructor tab. Five plant-seconds later main feedwater is lost and the clock starts from T+0. At **58 s** the MSIV shuts and at **66 s** the PORV opens and sticks, both at the 1977 times. **The opening is scripted:** on this plant the heat-up peaks at 2,275 psig (15.79 MPa absolute), short of the 2,335 psig (16.20 MPa absolute) lift; Davis-Besse's valve lifted at its 2,255 psig setpoint, cycled nine times because a missing relay had removed its 50 psi deadband, and stuck. The list gives the rest at this plant's measured times, with 1977's beside them: the reactor trips on low pressure at 3½ min, ECCS starts at 4 min, you press STOP at 6 min, the coolant boils at 9 min, PRESSURIZER LEVEL reaches 100 % by 15½ min and you close the block valve at 20 min. The leak has stopped, but SUBCOOLING MARGIN still reads 0 or 1 with pressure near 1059 psi (7.30 MPa), so the water is still boiling; that is the cue to press ECCS START at about 25 min (1977: 47 min, as level fell). The cold water condenses steam, so PRESSURIZER LEVEL first dips to **52 %** and pressure to 943 psi (6.50 MPa). You press STOP when the level is back at 100 %, at about **37 min**. Done that way the core never uncovers.

Leave the block valve open and ECCS stopped, and the pressurizer reads full while the water runs out: the core begins to uncover at **2 h 33 min** (seed 42), with the reactor coolant pumps still running: the froth they drive keeps the rods wet only while it still holds water. What saved Davis-Besse was low power on a nearly fresh core: decay heat 10 minutes after the trip is **0.26 %** of rated here. The list ends on the warning a B&W engineer wrote in 1978, which reached operators a week after Three Mile Island.

### 5.6 The small-break LOCA scenario

Press **Main Menu → Scenarios → Small-break LOCA → Start**. State ID `small_break_loca`. A guided small-break loss-of-coolant accident (LOCA) from full power. It is not a historical event. The list follows the shape of a Westinghouse crew's emergency procedure E-1, *Loss of Reactor or Secondary Coolant*, and its post-LOCA cooldown: recognize the break, verify the automatic actions, apply the reactor coolant pump (RCP) trip rule, keep the steam generator as the heat sink, then cool down through it to bring pressure down. The procedure's own step text is not in our source corpus, so the list quotes no step numbers from it. The plant is `hot_full_power` under its own name (**09 §11.0**); the strip chart starts on primary pressure, subcooling, RCS inventory and steam pressure.

Press **Start the break** on the Instructor tab. Five plant-seconds later a cold-leg break of **0.155 in² (1.0 cm²)** opens, 5 % on the *Small-break LOCA (cold leg)* slider (**07 PWR-E09**), and the clock starts from T+0. Measured (seeds 42 and 7, the route the list describes, two high-head safety injection (SI) pumps): PRESSURIZER PRESSURE LOW at **13 s**; the reactor trips on **overtemperature delta-T at 1 min 10 s** at 1866 psig (12.866 MPa), and low pressurizer pressure starts safety injection at **1 min 25 s**. Ginna's analysis trips on low pressurizer pressure (UFSAR ch15 §15.6.4.1.3.4); this plant's overtemperature delta-T gets there 15 s sooner (DESIGN_COMPANION §8.55). Containment pressure stays below its 3.5 psig signal. The AFW pumps start and add no water: level first shrinks to about 40 % (40.4 to 40.9 %), just above the 28 to 38 % band the AFW valve feeds in. Steam has stopped at the trip, but main feed runs on until feedwater isolation shuts it 32 s after safety injection (Ginna UFSAR ch15 Table 15.0-6), so steam generator level climbs past STEAM GENERATOR LEVEL HIGH (**2 min 46 s to 2 min 52 s**, 83 % narrow range), and the AFW valve stays shut until level falls toward 33 %. This plant has one steam generator where Ginna has two, so the list speaks of one. The coolant is saturated and the pressurizer empty at **2 min 1 s**.

The two steps are underlined. **The RCP trip rule** is Ginna's (E-0 step 14): "SI pumps - AT LEAST TWO RUNNING" and primary pressure less than **210 psi (1.45 MPa)** above steam pressure; it is met at **1 min 46 s**, with both pumps running. At this break size the core stays covered either way (cladding never above its 655 °F (346.1 °C) at-power value). **The cooldown** is AUTO on the steam dump card, which after a trip selects steam-pressure control (the card reads RAMPING), and **135** in DUMP SETPOINT: water boils at 350 °F (176.7 °C) at 135 psi (0.93 MPa), RHR's entry temperature. The dumps start steam pressure down at **60 °F (33.3 °C) an hour**, inside the 100 °F (55.6 °C) an hour cooldown limit, but only for the first quarter hour: from about 25 min the break cools the plant faster than the dumps would, and they sit shut. Between 25 and 40 min, with every leg boiling, the core exit falls **153 to 154 °F (85.0 to 85.6 °C) an hour**, half again the limit. From 40 to 55 min the cold leg, stagnant with the pumps off, fills with injection water and its temperature drops 416 to 444 °F (231.1 to 246.7 °C) an hour while the core exit falls only 37 to 43 °F (20.6 to 23.9 °C) an hour; the board's average temperature is the mean of the legs, so it reads that cold leg as a fast cooldown. Typed with the dump still in TAVG, the box does nothing. AUTO then 135, or 135 then AUTO: either order starts the walk from the steam pressure the plant is at. Pressed after about 25 min, the card reads RAMPING and the dumps may never open (the 10 min row then stays unchecked; the rows after it still check on the plant), because the break is already cooling the plant faster than 60 °F (33.3 °C) an hour (AUTO at 24 min, 135 typed 5 s later: under 2 % open for the next 15 min). Primary pressure follows steam (within 116 psi (0.80 MPa)) to 900 psi (6.205 MPa) at **25 min** and the accumulators at **40 min**, at 650 psi (4.48 MPa).

**Then the two pressures part.** From **50 min** to 2 h 20 min primary pressure holds at **561 to 687 psi (3.87 to 4.74 MPa)**, still boiling, while steam pressure falls to 227 psi (1.565 MPa). With the RCPs off and two SI pumps feeding, the loop stops circulating to the steam generator (loop flow about 0.5 %); the core boils into the break and the pumps hold the pressure. With one pump from 45 min the loop holds less water, keeps circulating, and follows steam down to 305 psi (2.10 MPa) at 2½ hours. At **2 h 34 min** the loop refills enough that subcooling passes 18 °F (10.0 °C) and pressurizer level 10 %, the numbers Ginna's analysis uses to stop injection in its tube-rupture case (UFSAR ch15 §15.6.3.3.3.1; the cooldown procedure's own text is not in our corpus). It lasts about **8 minutes**. At 3 hours primary pressure is still **551 psi (3.80 MPa)**, above RHR's 425 psi (2.93 MPa) suction permissive.

**What this plant cannot give you.** A crew then cuts injection back; this board's ECCS STOP stops both pumps. Pressed at the cue, it brings pressure under 425 psi (2.93 MPa) within minutes, but the break keeps draining the loop: **49 %** of its water at 4 hours and still falling. Leave it running. **The RCP trip costs time here.** Left alone (pumps on, no cooldown), the plant reaches the cue at **61 min** and 425 psi (2.93 MPa) before 57 min; with the pumps on and the cooldown, the cue comes at **57 min** and at 2 hours the loop holds **108 %** of its water against the route's **73 %**. That is the reverse of what the rule is for and is under investigation with the larger-break case (DESIGN_COMPANION §8.55, #946); the list teaches the sourced rule. Only the dumps in MAN at 100 % reach the cue sooner on the route, at 1360 °F (755.6 °C) an hour, over thirteen times the limit.

### 5.7 The steam line break scenarios

Press **Main Menu → Scenarios → Steam break outside containment** (State ID `steam_break_outside`) or **Steam break inside containment** (`steam_break_inside`) **→ Start**. Two guided starts on one break: a 6-inch steam line, 14 % on the *Steam line break* slider (**07 PWR-E19**), from full power. Only its place differs. The plant is `hot_full_power` under each name (**09 §11.0**). Neither is a historical event. Press **Start the break**; five plant-seconds later the line breaks and the clock starts from T+0. The step underlined in both lists is the MSIV (main steam isolation valve): click its valve symbol on the steam line, then **CONFIRM?** within 3 s, at about 1 minute.

**Outside: you can stop it.** The break is in the turbine building, past the MSIV. Measured (seeds 42 and 7, SHUT pressed at 1 min): STEAM FLOW on the feed card jumps past 1000 gpm (63.1 L/s); the water cools, power rises to 115 % and the reactor trips on high flux at **25 s**. The tell, at **49 s** once the steam dumps' trip surge has passed and they have closed (the list prints *from 40 s*; the dump positioner's 3 s lag, #960, holds them over 1 % until 49 s): STEAM FLOW stays near 300 gpm (18.9 L/s) while the turbine's STEAM reads 0 %, and CTMT (containment pressure) holds at 0 psig: steam is leaving, and not into the building. A break this size is the operator's to isolate (Ginna TS Bases B 3.3.2 Function 4d: *"Steam line breaks which result in < 1.50E6 lbm/hr do not require automatic action to isolate"*); this plant's high-high steam flow isolation does not catch it. SHUT stops the break in about 5 s (the gauge reads under 100 gpm (6.3 L/s) 5 s after the press) and MSIV SHUT sounds (alarm card **PWR-A23**). The sealed-off generator ("bottled") climbs to 1060 psi (7.31 MPa) at **5 min**, *Steam Generator Pressure High* alarms, and the atmospheric dump valve (ADV) holds it below the 1099 psi (7.58 MPa) safeties. AFW (auxiliary feed) feeds it again from **14 min**, holding level near 35 %. Primary pressure is back to 2200 psi (15.17 MPa) at **31 min**, with Tavg at 553 °F (289.4 °C). No safety injection; the pressurizer never falls below 24 %.

**Before and after, outside.** Never shut: safety injection at **1 min 50 s**, the pressurizer empty at **2 min 19 s**, Tavg down to 283.8 °F (139.9 °C) at 20 min, and the valve still open at 30 min. Shut at 1 min: Tavg's low is 521.8 °F (272.1 °C). Shut at 2 min: safety injection still comes and the pressurizer falls to 4.5 %. Shut early, at 32 s: no safety injection, pressurizer low 28.8 %. **Shut late, at 1 min 40 s:** the pressurizer falls to 9.9 % and letdown isolates, and primary pressure reaches 2200 psi (15.17 MPa) at 47 min instead of 31 min (seeds 42 and 7; the list's last step says 45 min to an hour). Safety injection does not start. If it does on a slower shut, it sheds the pressurizer heaters and lights heater AUTO; the last step's note says to press it. The list's second step is the raise-power card's: *if LETDOWN reads ISOLATED, press OPEN once PRESSURIZER LEVEL is above 20 %*. Opened at 3 min 14 s, the pressurizer never goes solid and pressure stays at 2235 psi (15.41 MPa) or below. Left isolated, the pressurizer is solid at 44 min 12 s and the PORV cycles near 2333 psi (16.085 MPa) from 52 min 36 s.

**Inside: you cannot stop it.** The same break, inside containment on the generator side of the MSIV. Measured (seeds 42 and 7): CTMT rises at once, and CONTAINMENT PRESSURE HIGH trips the reactor and actuates safety injection at **12 s**; injection flow begins at **2 min 22 s**, once primary pressure falls to 1379 psi (9.51 MPa), within the pumps' head. Shut the MSIV at 1 min (left alone, it shuts itself at 1 min 40 s on the 30 psig (0.207 MPa) high-high signal). CTMT keeps rising, past 35 psig (0.241 MPa) at 2 min 6 s, with 82 lbm/s (37.1 kg/s) still leaving 30 s after the shut. Spray flows at **2 min 8 s** and *Containment Spray Running* sounds. CTMT peaks at **48.8 psig (0.336 MPa)** at 7 min 18 s, under the building's 60 psig (0.414 MPa) design pressure (the walls and internal steel take heat, and the building starts at 0 psig, 2026-12-15), is back under 45 psig (0.310 MPa) at **12 min 35 s** and under 35 psig (0.241 MPa) at **18 min 45 s**. At **12 min 39 s** Tavg passes 322 °F (161.1 °C), low-temperature overpressure protection arms by itself (this plant has no arming switch, a declared departure: real plants arm it by hand), and the PORV (relief valve) opens at 956 psi (6.59 MPa) and stays open: safety injection keeps running, the pressurizer is full from 14 min 53 s, and primary pressure settles near 520 psi (3.585 MPa). This is expected, not a fault. Leave AFW running: the one generator is still the only heat sink. Its water boils out the break, and the spray and fan coolers take that heat out of the building. **The overcooling is this break's real hazard.** Tavg falls from 580.2 °F (304.6 °C) to 266.9 °F (130.5 °C) in 30 min, about 630 °F (350 °C) an hour, six times the 100 °F (55.6 °C) an hour limit, and 1445 °F (802.8 °C) an hour over the fastest 10 minutes. With one generator there is no better choice: it is the only heat sink. The core stays covered.

**Why 14 % and not 100 %.** At 100 % (Ginna's full break) safety injection, the trip and the MSIV all land within 4 s and containment peaks at 69.1 psig (0.476 MPa) at 1 min 45 s, before a first-time player has read the list. At 14 % the shut valve and the climbing CTMT sit 7 minutes apart. How far above 60 psig a real containment holds is not in our sources (UNVERIFIED); nothing in the model fails it.

**Before and after, inside.** Ginna's analysis isolates aux feed to the broken generator at 10 minutes (UFSAR ch15 §15.1.5.8), and Ginna keeps its other generator. This plant has one. Blocked at 10 min, the cooldown is slower, so low-temperature protection opens the PORV later, at **13 min 51 s**; then the generator boils dry, the plant reheats, the PORV relieves again above 2000 psi (13.79 MPa) from **1 h 15 min**, the coolant saturates at **2 h 28 min** and Tavg reaches 659 °F (348.3 °C) at 2½ hours. With AFW on, Tavg is 267 °F (130.6 °C) at 30 min. The list's AFW row un-checks the moment the block valve shuts.

---

## 6.0 Display modes (Learning vs Realistic)

| Mode | What you see |
|------|----------------|
| **Learning** | Full teaching visuals, SUR, deception duals (Indicated vs Actual on the PORV when relevant), contextual xenon/fuel chips |
| **Realistic** | Quiet board — indications and status only, no teaching overlays |
| **Physics Overlay** | Learning only — reactivity (pcm), inventory, void, etc., drawn **on the board**. Not the same thing as the **Physics tab** (§7.5), which is always available and is a panel of its own |

**These are set by the CONTENT, not by you.** There is no display-mode selector: the Settings
tab holds units, fast-forward dropout and About, and nothing else. A scenario declares the mode
it needs, and the **TMI-2 module is the reason the mechanism exists** — Parts 1 and 3 run
**Realistic**, so the board keeps the deception, and Part 2 switches to
**Learning** so the reveal can show you the physics underneath. Free Play always runs Learning.

Automatic protection and the alarms read the **instruments in both modes** (HR1). The mode
changes what is *drawn*; it never changes what the plant decides.

**WARNING:** in Realistic mode the PORV indicator can lie with **no** dual Actual column and
**no** relief animation — exactly as at TMI-2. The tailpipe temperature is your only honest
tell. Start the **Three Mile Island** scenario from the Main Menu to practise it — see
`08_ACCIDENT_TMI.md`. You cannot reach that board state from Free Play.

---

## 7.0 Tools tabs

The side panel's tabs are **Instructor** and **Indications**, plus **Inject Failure** in Free Play
only — it is hidden while a walkthrough, lesson or mission runs. Settings, Help and Feedback sit
in the top bar. Plant automation is not a tab — it lives on the board (§7.3).

**Feedback** takes anything: something confusing, something wrong, or an idea. Send it from the
form, or by email. Once per browser, after your first action (a tab opened, a step checked off, or
two minutes of the plant running) outside a lesson or mission, a note above the button points it
out and goes away after 10 seconds.

### 7.1 Operate

- The plant and its starting condition are chosen in the **Main Menu** (§5.0).
- **Reset** — return to the selected initial condition.
- **Features** — optional plant features for the current session.
- **Save / Load** — write or restore a plant state as JSON.

### 7.2 Inject Failure

**Free Play only.** The tab is hidden during walkthroughs and missions.

- Browse injectable failures by category (coolant, power, safety, reactivity, instrument); each
  carries a one-line description.
- Inject / clear failures for drills.
- Severity sliders where provided (SGTR leak rate, LOCA size, rod runaway rate, etc.).
- **Armed / Fired.** Some failures wait for a plant event before they act — a PORV that sticks
  on its next lift, a failure to scram,
  continuous rod withdrawal, a degraded injection or auxiliary-feed failure. Injected, they
  read **Armed — …** until the event comes, then **Fired — …**. This line is the
  instructor's console: it reads the plant itself, so it can show a valve stuck open while a
  failed position light on the board still reads CLOSED. The Instructor tab's debrief does not
  — it tells you only what the board shows.

See **07** for the response procedure for each failure.

### 7.3 Plant automation (board AUTO controls — not a tab)

Per-channel **AUTO / MAN** controllers that read **instruments** and issue plant
commands. They live on the board's control cards (there is no separate tab):
**STEAM GEN FEED → AUTO** (three-element SG level), **BORON → type a target and press Enter**,
**STEAM DUMP → AUTO**, **CHARGING → AUTO**. Rod control has no automatic channel on
this plant, and since Rev 17 there is no button for one either (**03 §14.3**).

| Channel (label) | Holds / drives |
|-----------------|----------------|
| Boron concentration (target) | Batch-doses boron to a target ppm (metered, totalizer-stopped — see 03 §7.5) |
| Boron → rod position trim | Bang-bang boron trim |
| Pressurizer pressure | Heaters + spray mode |
| CVCS make-up | Inventory make-up |
| Feed pump → SG level (three-element) | SG level |
| Steam dump | Bypass mode |
| Turbine / grid (load follow) | Load follow mode |

**Rules:**

- Engaging captures current reading as setpoint (editable).
- **Manual operator action** on that control typically forces **MAN**.
- Failed sensors **fool** automation (HR1).
- Rod/power channels drop out on scram where configured.

### 7.4 Graph

Strip / multi-parameter trends for post-event review and slow transients (xenon, boron).
Pick which parameters plot under **Plot parameters**.
Each channel's name and value stand at the right of the chart, beside the end of its trace; its range
stands at the left.

**Your control actions are marked.** Each time you work a control, the chart gets a small tick on
its bottom edge. Point at a tick (or tap it on a phone) for the control, what you set and the plant
time. Presses in a row on one control are one tick, drawn as long as they lasted. What the
walkthrough, the instructor or an automatic system does is not marked.

**CSV** saves the trends as a table, one column per trace. A column headed with the channel's name alone holds what
its trace showed: the instrument where there is one, the physics where there is none or where you picked it. A channel
that shows both has two columns, ending in `_ind` and `_phys`.

**Boron Target** plots the setting in the BORON card's box. Plot it with **Boron** and both use one
scale. With BORON OFF it keeps the last number set, and nothing is dosed.

**What the trend traces.** Each line is the plant's own indication, or the position of the control,
so a failed or drifting sensor shows up on the trend exactly as it does on the gauge, and must be
caught by cross-checking diverse indications (see PWR-E20/E21/E22 in `07_ABNORMAL_EMERGENCY.md`).
Quantities no instrument measures, such as reactivity, decay heat and coolant inventory, show the
true physics. To see the physics of a channel that has an indication, open the chart settings and
tick **Physics** beside it: with both ticked, the physics is the dashed line.

**Shading beside a line** marks a swing too short for the line to show, for example a relief valve
that lifted and reseated between two points at a fast speed. A steady line has none.

The vertical scale auto-ranges to round numbers and is then **held**: it re-scales only when
a trace leaves the band, so a line does not change shape once it has been drawn. A trace
brightens when its parameter is in an alarm band. Chart units follow **Settings → Units**,
the same selection the board tiles use.

### 7.5 Physics

**The true plant state, behind the instruments.** Everything on this tab is what the
simulator is actually computing — no lag, no noise, and a failed sensor does not change a
single figure on it. It is an engineering display, not a second board: nothing here alarms,
nothing here is what protection reads, and a real control room has none of it.

Rows are chosen for what the board **cannot** show — quantities with no instrument at all,
or none wired to a readout — and are ordered along the energy path. Five groups:

| Group | What is in it |
|-------|---------------|
| **Reactivity** | Net reactivity (pcm) · fuel temperature (the Doppler driver) · xenon (% eq) · true RCS boron |
| **Core heat** | Fission power · decay heat (% and MWt) · **total core heat** · peak clad temperature · core void fraction |
| **Primary coolant** | Core ΔT (hot − cold) · true subcooling margin · heatup/cooldown rate · RCS inventory · loop void fraction · loop flow |
| **Loop pressure** | Hot leg · cold leg · pump suction (one pressure on this plant, below) · suction subcooling · RCP cavitation · primary leak flow |
| **Heat sink & output** | Steam − feed mismatch · turbine steam demand · gross electrical · cycle efficiency |

Three of those repay a second look:

- **Fission power is not total core heat.** The first is the chain reaction alone; the second
  adds the decay tail. At steady power they are the same number, which is why one gauge is
  enough on a real board — but a scram drops fission through the floor while the core is still
  making about **3 %** of rated three minutes later. The plant is cooled against the second figure, never the first.
- **The three loop pressures always read the same.** The model carries one primary pressure and
  does not show the rise across the pump, about 84 psi (0.58 MPa) at rated flow, as a difference
  between the legs (**12** §6.1). Suction subcooling is the row to watch: it is how far the water
  reaching the pump is from boiling.
- **Values marked in colour** are states that should read exactly zero on a healthy plant —
  voiding, RCP cavitation, leak flow — or that have crossed a threshold the engine itself
  uses (clad temperature against the fuel-damage limit; subcooling against saturation). This
  is not an alarm system. The alarm panel is the alarm system.

**Use it after a transient, not during one.** Operating from the true values instead of the
instruments teaches the wrong habit and skips the lesson the sensor-failure drills exist for
(PWR-E20/E21/E22 in `07_ABNORMAL_EMERGENCY.md`). Reading it afterwards to find out *why* the
plant did what it did is the point.

Units follow **Settings → Units** (§7.6).

### 7.6 Settings

- **Units** — US customary or SI, applied to the board tiles, the setpoint boxes, the readouts
  and the strip chart together.
- **Fast-forward dropout** — on / off (§4.1).
- **About** — Disclaimer, License, and Changelog (in-app; works offline in the portable build).

There is no display-mode, terminology or physics-overlay selector here — see §6.0.

---

## 8.0 Alarms and Instructor

### 8.1 Alarm panel

- Each alarm is one line: the **time it alarmed** and its **name**. A long name wraps to two. The bar at its left edge is the priority: red critical, amber warning, dull amber caution, grey status. An outline and bold name mean it is not acknowledged yet; a critical one also flashes.
- The worst alarms come first, newest first within a priority, filling a column from the top. The panel is one column wide, and widens into the chart for a second when the first is full. A longer list scrolls in the last column. The title counts the alarms standing: **Alarms (5)**.
- **Point** at an alarm for the Scanner account of it — its priority and system, and the **real setpoint**, read
  from the plant's protection table in your selected units (§3.4). Pointing does not highlight
  anything on the board.
- **Click** a tile to acknowledge that alarm; **A** acknowledges all.
- **Status**-class tiles arrive already acknowledged — they report a lineup, not a demand for action. See `06_ALARM_RESPONSE.md` §2.0.

**Philosophy:** Alarms read instruments. A stuck sensor can **hide** a real condition or create a false one.

### 8.2 Instructor panel

During missions:

- Read the commentary. The plant vocabulary is authored in two registers — **Learning**
  (plain language) and **Industry** (real plant terminology) — but the shipped board runs
  **Learning** throughout: there is no register selector, and the industry labels sit in the
  data against a future option. Alarm tiles are the visible case; `06_ALARM_RESPONSE.md`
  carries both names for every card.
- Follow **gates** — some actions blocked until the lesson allows them.
- Procedure walkthroughs show step index and acceptance met/not met.
- **Level complete** offers continue / retry / rewind when provided.
- A finished walkthrough leg, lesson, mission or guided scenario asks **Was this clear?** One tap on 👍 or
  👎 answers it; **Tell us more** then opens Feedback with the walkthrough or scenario named.

**NOTE:** Rewind restores a checkpoint; use it after a failed recovery or softlock.

**In Free Play** the Instructor does not direct you, but after a **reactor trip** or an **injected
failure** it writes a **debrief** in the Instructor tab, read off the instruments and alarms: what
the board says happened (the trip and its recorded cause, the first alarms), the automatic actions
with their times, five key readings and which way they are going, and whether the plant has held
steady or is still changing. A toast points you at it. **Retry** rewinds the plant to the last checkpoint
before the event — for a failure you injected or a trip you made by hand, that is the instant
before it; **Dismiss** closes the debrief.

### 8.3 Walkthroughs and their prerequisite banner

A **walkthrough** is a live, self-checking procedure run against the plant. Start one from the
**Main Menu → Walkthroughs**, which lists the operating cycle as *Startup Part 1–3* and *Shutdown
Part 1–3*; its **Start** button loads the procedure's own starting condition first. A running
walkthrough is drawn in the **Instructor** tab **one step at a time**, headed *Step X of N*, with
the step's details open. Steps check themselves off the instruments while you operate; nothing
is reset by starting one and no command is ever blocked. Every step waits for **Continue**,
which is dark until the instruments say the step is done and lights when they do; **Rewind
step** takes the plant and the walkthrough back to the start of the previous step (the chart's
Rewind is off while a walkthrough runs).

Procedures also carry **machine-checked prerequisites**. From the moment a walkthrough starts,
the Instructor grades each one against the live plant — reading the same indications you
do — and if any does not match, the walkthrough shows a caution banner listing each failed
item with **what the procedure expects and what the plant actually reads** (for example:
boron at the estimated critical condition, ≈ 683 ppm — reads 857). The Instructor adds one
comment pointing you at it.

- **The banner warns; it never blocks.** Every control still works and steps still check
  off. What it tells you is that the plant is not where the procedure assumes, so steps may
  not verify until you put it there — the classic case is starting the reactor startup
  after a pump-heat heatup without first diluting to the estimated critical boron
  (PWR-N02 step 15).
- **It is an ENTRY statement, and it does not come back.** The verdicts are taken once, as
  the walkthrough opens, and the banner then stands until the run starts moving. Preconditions
  ask whether it was sensible to *open* this walkthrough; re-asserting them against a plant the
  walkthrough is deliberately changing would make the procedure complain about its own progress
  — a Mode 5 → Mode 3 heatup crosses out of every one of its own entry conditions by design.

#### Reading a step card

Every step card leads with its **number and instruction**. The card you are on adds a block
underneath it:

| Line | What it is |
|---|---|
| Check-off criterion | The indication the step is graded on, in blue; it turns green when met. |
| **Use …** | The board control this step drives, and the value to drive it to. |
| ⏩ wait line | Roughly how long the step takes **in plant time**, and what the clock is doing about it — the walkthrough sets the rung itself, and the line reads *set the speed control to N×* only when you have taken the bar back (§4.1). |
| Hold progress | On a step that needs the plant to stay put for a while, a line counts it — *Averaging… 13 of 30 plant-seconds* — and says when a disturbance restarted the count. |
| **Continue ▶** | On every step, and pinned to the bottom of the card so it never scrolls out of sight; a fade above it means there is more text to scroll. Dark until the instruments satisfy the step, lit when they do — press it to move on. |
| **Rewind step** | Beside Continue. Takes the plant and the walkthrough back to the start of the previous step. Off on the first step. |
| **Background** | The step's reasoning, cautions and extra notes, drawn in full under the step. |

When a step's text tells you an alarm is expected, that alarm's tile carries a small **predicted by
step N** tag while the step is active. The alarm is still real — the tag tells you it is the one
the procedure expected.

The wait line appears on steps that hold three plant-minutes or longer, and the walkthrough
presses that rung itself (§4.1). The suggested rung is
the lowest one that finishes the wait in about **half a minute** of real time, so three quarters
of the waits stay on the full-fidelity **1× to 60×** tier; the ones of about forty plant-minutes
and up — the pressurization, the heatup ride, the cooldown legs, the boration — call for
**600×** or **3600×**, which are WARP and will be refused while the plant is in a transient
(§4.1). The plant-time figure is an *upper bound* taken from the procedure's own dwell: drive
the plant harder and you will get there sooner. The rung is a *request*, not a rate — what your
machine actually achieves is shown beside the speed buttons.

---

## 9.0 On-screen Operator’s Manual

- **M** or 📖 opens the integrated manual for the active plant.
- **The in-app manual IS this document set.** It renders the same commercial-format chapters
  you are reading now — Read Me First, `01`–`12`, and the revision history — so there is no
  second, thinner in-product reference to keep track of.
- The **📖 Manual** link in an expanded Scanner entry (§3.4) opens it **at the relevant
  section**, which is usually faster than navigating the chapter list.

---

## 10.0 Recommended first-session checklist

| # | Task | Reference |
|---|------|-----------|
| 1 | Launch PWR Free Play at Hot Full Power (**Mode 1, At Power**) | §2, §5 |
| 2 | Identify Power, Pressure, Tavg, Subcool, SG level | §3.1 |
| 3 | Practice SCRAM arming on Rod card (do not fire yet) | §4.3 |
| 4 | Select **MAN** on the generator card → set load ≈ **90 MWe**; observe steam flow / Tavg | `03`, `05` |
| 5 | Restore Follow | `05` |
| 6 | Pause; open Manual (M); find trip setpoints | `09` |
| 7 | Load Hot Standby (**Mode 3, Hot Standby**); practice criticality → **Mode 2, Startup** | PWR-N03, **PWR-T03** |
| 8 | Raise above 5 % into **Mode 1, At Power**; then shut down to Mode 3, Hot Standby | PWR-N06, N14 |
| 9 | Read **PWR-T20** / **PWR-T21** for Mode 5, Cold Shutdown ↔ Mode 1, At Power full story | `05` |
| 10 | Inject Loss of Feedwater in Mode 1, At Power; practice AFW | PWR-E01 |

---

## 11.0 Save, reset, and recovery

| Action | When |
|--------|------|
| **Save** | Before risky free-play experiments |
| **Load** | Restore a saved JSON state |
| **Reset** | Return to selected initial condition (asks you to confirm: **Restart plant** / **Cancel**) |
| **Rewind** | Mission checkpoint restore after failure |
| **Clear failures** | **Inject Failure** tab (Free Play) — end a drill without a full reset |

---

## 12.0 Training campaign (retired)

The guided “Zero to Operator” campaign was retired on 2026-12-11. Train with the Scenarios and the Walkthroughs in the Main Menu.

---

## 13.0 Related documents

- `01_GENERAL_DESCRIPTION.md`  
- `03_CONTROLS_AND_INDICATIONS.md`  
- `04_NORMAL_OPERATIONS.md`  
