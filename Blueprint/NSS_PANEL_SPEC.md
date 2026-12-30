# NS Savannah panel spec (NSS)

**Status: DRAFT 3, 2026-12-30. Tim ruled on P1 to P6 the same day (section 1). DESIGN ONLY, nothing is built.** Issue #975. New since draft 2: the console measured from HAER sheet 18 (3.3), every alarm window placed (6.2), the pump current alarm worked out (6.3).
The control room console: what is on it, what each part shows or does, and which engine value stands behind it.
**Reads with** `NSS_ENGINE_SPEC.md` (the engine, "E 5.6" below means its section 5.6) and `NS_SAVANNAH.md` (the source record, "§23.3" means section 23.3 there). Tags [ruled], [sourced], [derived], [estimate] mean what they mean in the engine spec. **Where this file and the engine spec differ on a plant number, the engine spec wins.**

**Sources for the console:** the measured drawing of 2010 (HAER DC-64, sheet 18), photos from 2012 and 2026, McCready's 1964 console drawing, the 1960 floor plan and factory photo, the ship's own procedures (§23, §25 to §30). **Nobody has read every label.** What was not read is in section 10, never guessed in the text.

---

## 1. Decisions for Tim

**All six ruled** *(OWNER RULING, 2026-12-30: "We could leave those windows blank until we figure out what they say. Or we could find the gaps in our alarms and fill them in which our best guess. The rest as recommended.")* The first part is P5; the rest is P1 to P4 and P6.

| # | Question | Recommendation | Why |
|---|---|---|---|
| P1 | How is the console shown? | **Drawn flat: six panels side by side**, in the order the operator sees them. A wide screen shows the two center panels together; a phone shows one. A strip along the top always shows all six | The real console is a U. A photo or 3D room cannot be read on a phone, and the photos are other people's work (§28) |
| P2 | Which look? | **1965:** alarm strip fitted, the desk data display working, no tape, pencil or tags. **No blank plates: each gets what it most likely held** (3.3a) | Matches the ruled year (E 1). Changed 2026-12-30: *"Don't leave the panels blank try to infer what they may have been"* |
| P3 | Port and starboard are swapped on the ship: starboard is on the operator's **left**. Keep it? | **Keep it**, and print PORT and STBD large | It is right: the operator faces aft (§26.1). Learning view adds a small ship outline showing which way he faces |
| P4 | Jobs done away from the console (hand valves, breakers, the hidden fan)? | **A phone: "Call the Outside Man".** He goes, takes time, and reports back | The ship really worked so. It keeps controls off the console that were never there, and no switch is dead (E 3.2) |
| P5 | Alarm windows 1 to 39 and 41 could not be read | **Fill the gaps with our best guess:** 38 of the 40 are alarms the ship is known to have had, 2 are guesses marked as such, none blank (6.2a) | Ruled. The first recommendation was to leave all forty blank. A sharp photo of panels 1 and 2 still settles it |
| P6 | Windows for things version 1 does not model (elevators, sewage, steering gear) | **Draw them. They light in the lamp test and never otherwise**, and the hover text says so | A window is not a switch, so the "no dead switches" rule is kept. The full board is part of the ship |

---

## 2. Rules

1. **The panel shows readings, never truth** (HR1, HR4). The truth overlay is a separate switch, off at start, and draws beside the gauge in its own color.
2. **Commands go through the simulation service** (HR5). A switch shows where the player put it. A lamp shows what the plant did. They may disagree, and that is how a failure is found.
3. **No dead controls** (E 3.2). A control appears in the build step in which its system works. Until then its place is a blank plate.
4. **Every gauge is `pneumatic` or `electric`** (E 9). Losing control air drops every pneumatic gauge to the bottom of its scale. §30.4 says the gauges were "largely pneumatic"; which ones is mostly [estimate], marked in section 5.
5. **Scales are the ship's** where read. A reading past the end of the scale pins there and does not show a number.
6. **Units:** US first, as on the ship. The SI setting relabels the scale and changes no control.
7. **Two registers:** Industry shows the ship's wording. Learning shows plain words and may group controls, but hides no alarm.
8. **Set points are data**, one table for alarm logic and window tag (HR3). The panel holds none of its own.
9. **Nobody's photo is used as art** without its license and credit. Draw from them.

**Colors** [sourced] §23.3, §28.4

| Thing | Color |
|---|---|
| Panel / instrument frames / name plates | pale gray green / mid blue / black with cream letters |
| Primary water / steam / feed and condensate | red / yellow / blue |
| Sea water / buffer seal and charging / purification / electrical | brown / orange / purple / ocher |
| Alarm windows | black on cream; SCRAM red |
| Throttle knobs | ahead black, astern orange [derived] §27.2 |

Color is never the only sign: every line also carries its name, every lamp its label.

---

## 3. Layout

Left to right, as the operator stands facing aft (§23.3).

| Panel | Upright | Desk | Who stands here |
|---|---|---|---|
| **1 Left wing** | 21 rod position dials in the pattern of the core (rows of 3, 5, 5, 5, 3) | 21 rod switches, in rows of 6, 5, 5, 5. Which rod is where is not known; by group is an [estimate] | reactor operator |
| **2 Left corner** | mimic: purification and buffer seals (ion exchangers, filters, charge pumps, seal flow); containment cooling and pressure | hand and automatic stations: purification flow PP-6V and PP-8V, cooling CW-29V, primary makeup, spray, surge tank; pressurizer and relief | reactor operator |
| **3 Left center** | mimic: starboard boiler (left), reactor and pressurizer, port boiler (right), four pumps, four gate valves; nuclear meters, Scram, Start-Run | data display, rate meters, rod controls, Fast Insertion | **reactor operator** |
| **4 Right center** | mimic: turbines, condenser, feed train | telegraph, throttles, astern guard; **secondary system controls** (Figure 13): steam stops, feed regulators, steam dump [the group is sourced, these three in it derived] | **watch officer** |
| **5 Right corner** | mimic: electrical buses; row of tank level gauges | circulating water, drains, lubricating oil, diesel starting air, instrument air; service pumps, air compressors, evaporators | watch officer |
| **6 Right wing** | reactor power recorder; waste gas | emergency cooling button; other switches not read | - |

**Alarm strip** runs over all six in two rows: odd numbers above, even below (§23.2). **154 windows in eleven blocks: 1 to 150, and four at the far left with no number we can read.**

| Panel | Blocks | Windows |
|---|---|---|
| 1 | 9 wide | A to D (our letters), then 1 to 14 |
| 2 | 5, 5, 5 wide | 15 to 24, 25 to 34, 35 to 44 |
| 3 and 4 | 11, 7, 11 wide | 45 to 66, 67 to 80, 81 to 102 |
| 5 | 5, 5, 5 wide | 103 to 112, 113 to 122, 123 to 132 |
| 6 | 9 wide | 133 to 150 |

Corrected 2026-12-30 from the color photos with the strip in them [sourced where a tag was seen, the rest derived by counting]. The set points match the record at both ends of a block: 250 A ends panel 2 (41 to 44), +14 in and -11.5 in start panel 3 (45, 46), 4.25 ppm and 2 micromho end panel 4 (101, 102), low vacuum and the day tank sit fourth on panel 6 (139, 140). **HAER sheet 18 draws the center blocks 9, 7 and 9 wide; the ship has 11, 7 and 11.** Draw the ship's.

**Beside the console, opened from the strip** (§26.1): **auxiliary cabinet A**, port end, which holds the outlet temperature COINCIDENCE / SINGLE switch [sourced] §16.2; auxiliary panel B, starboard end; instrument and safety cabinets (port), with the channel tests [estimate]; radiation cabinets (starboard); ventilation panel (starboard, back corner), contents not read; the **boiler level recorder behind the console**, which keeps working when air is lost (§20.4); **the phone** (P4).

### 3.1 Rod dials, core pattern (§27.1)

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| **Row 1** | | E | C | D | |
| **Row 2** | D | B | A | B | E |
| **Row 3** | C | A | **X** | A | C |
| **Row 4** | E | B | A | B | D |
| **Row 5** | | D | C | E | |

Each dial: **"Rod travel, inches", 0 to about 70, a number every 5** [sourced] §34. Travel is 58 in, so a full-out rod stops well short of the end. Three lamps: amber **In**, blue **Out**, red **Disengage** (§34, §17.2).
**Red plates CH 1 to CH 10 around the pattern show where the neutron detectors sit** (§34.3): a real teaching aid. Draw them.

### 3.2 Panels and their names

Figure 13 (Safety Assessment I, scan 118, read 2026-12-30) names them: rod control; purification and buffer seal; primary, secondary and pressurizing; propulsion; electrical distribution; auxiliary. The two center panels are flat and side by side. The corners and wings turn toward the operator.

### 3.3 The console, measured

**Picture: [`nss_console_flat.png`](nss_console_flat.png), all six uprights drawn flat, to scale.** Use it as the base for the drawing. Made from HAER DC-64 sheet 18 (Brooks and Walker, 2010, National Park Service, no known copyright limits; credit it), read 2026-12-30. The slanted view was turned back to flat; the center panels were done from both views and agree to 1 %.
**Places are [sourced]. No label can be read on it, so what an item shows is [derived]** from §23, §27, §28 and the flow diagrams unless marked.

| Upright | Wide | High |
|---|---|---|
| 1 and 6, wings, each | 2.5 ft (0.77 m) | 4.9 ft (1.51 m), all six |
| 2 and 5, corners, each | 4.6 ft (1.39 m) | |
| 3 and 4 together | 9.0 ft (2.74 m) | |
| **All six in a row** | **23.2 ft (7.06 m)** | |

Good to 3 %: the sheet's foot bar and centimeter bar differ by that much. On a screen the row is about 4.7 times as wide as it is high.

**2010 against 1960.** The factory photo (Bailey Meter Company, Safety Assessment I scan 130) was taken before the alarm strip was fitted. The strip took the top 17 %, and everything below moved down and closer together: *down now = 17 + 0.82 x down in 1960*. With that rule the seven heights compared land within 2 of their place on the sheet. What changed:

| 1960 | 2010 | Build |
|---|---|---|
| Three round dials, stacked, at each side edge | two round dials, and a tall gauge on the loop line where the top one was | **2010.** Two pump currents for each loop, and the loop flow on its own line [derived]. This settles draft 2's guess |
| Four round dials beside the reactor, one below, two beside the pressurizer | blank plates in the same places | **the seven temperature meters, put back** (3.3a) |
| One power meter and an empty square | three power meters, channels 8 to 10 | three |
| Two holes, two open boxes | telegraph, shaft gauge and others fitted | 2010 |

**Center panels** (across, down in percent of panels 3 and 4 together, from the top left)

| Item | Across, down | Shows |
|---|---|---|
| Steam line and feed line, starboard: tall gauges | 11, 27; 16, 27 | steam flow; feed flow (they sit on those lines) |
| Port boiler: tall gauge on its own steam pipe; tall gauge beside it | 45, 32; 48, 32 | steam flow; feed flow [estimate] |
| Tall gauge on the main steam line, after the port boiler joins | 48, 23 | **total steam flow** |
| Boilers, starboard and port; twin gauge in the top of each | 11, 42; 45, 42 | level and pressure |
| Pressurizer; gauge with four pointers; ten lamps below it in two rows | 29, 43; 29, 39; 29, 47 | level, pressure (wide), pressure (narrow), temperature [sourced] §34; heater banks 5 to 1, left to right, **white above, colored below, each with its own pressure printed** (4.2) |
| Twin gauge left of the pressurizer | 23, 46 | **reactor outlet pressure; pressurizer outlet temperature**, that is, the surge line [sourced] §34. The shield tank gauge is right of the reactor, low down, as §28.3 says |
| Reactor, red block with a framed window in it | 27, 67 | the window is a **Westronics chart recorder, two pens, 0 to 150 megawatts** [sourced] §34 |
| Loop flow, starboard and port, tall | 6, 67; 50, 67 | |
| Pump currents, starboard and port, round, 2 each | 2.5, 74 and 82; 53, 74 and 82 | |
| Pumps, two for each loop, with three lamps each | 10 and 45, at 72 and 80 | |
| Gate valves, four, three lamps or buttons each | 18, 60; 36, 60; 18, 78; 39, 78 | hot leg above, cold leg below |
| Pistol switches, 2 | 5, 92; 8, 92 | **T average selector**, with the T average reset button under it; **channels 1 and 2 counting rate**, two lamps above (the high voltage switch [estimate]) |
| Counting meters, 3; lamps above (2, 3, 4), buttons below | 13, 19, 24 at 93 | channels 1 and 2; 3 and 4; 5 to 7 |
| **Scram**, then **Start-Run** | 28, 94; 31, 92 | numbered on the sheet |
| Power meters, 3 | 46, 51, 55 at 94 | channels 8, 9, 10 |
| Large round gauge; small meter with two lamps beside it | 64, 29; 70, 28 | main steam pressure; **steam dump valve position** [sourced] |
| Turbines, high and low pressure; tall gauges | 86, 31 and 85, 36; 87, 24 and 92, 27 | not known |
| Main condenser, two tall gauges in it | 84, 45 | hotwell level and vacuum [estimate] |
| Feed pumps, 3 | 69, at 60, 69, 78 | two main, one port |
| Deaerator, twin gauge | 80, 67 | level and pressure [estimate] |
| Five more tall gauges | 93, 52; 75, 60; 62, 77; 82, 77; 94, 77 | not known. One is condensate pump pressure (§25.3). The one at 75, 60 sits on the feed pump suction line |
| **Telegraph** lever, with a round selector at each side; **shaft speed** | 78; 69 and 86; 95, all at 92 | the two **station selectors** (§25.3 has one on each side). Which is which is not known |

**Panel 2** (percent of its own upright)

| Item | Across, down |
|---|---|
| Letdown coolers, 2 (round), four valves; three valves side by side below; flow gauge | 9 and 29, 32; 11 to 28, 46; 19, 59 |
| Ion exchangers, 3 (domed), six valves | 49, 69, 89 at 32 |
| Filters, 2 (square), with one gauge between them: pressure drop | 58 and 80, 50; 64, 54 |
| Seal surge tank with a gauge of three pointers: level, pressure, temperature | 14, 80 |
| Booster pumps, 2; charge pumps, 3, each with a pistol switch and seven lamps | 24 and 36, 81; 47, 58, 69 at 81 |
| Tall gauges: on the lines, 7; a twin and a triple beside them | see the picture |
| Bottom row: seal strainer pressure drop; containment pressure, low and high range; intermediate cooling, four; effluent tank, three and one covered | 6, 18, 31, 85 at 94 |
| Lamps, far left: **isolation system bypassed**, three; drain well sump pumps PD-P3 (forward) and PD-P4 (aft): power on, high level, motor running | left edge, 55 to 75 |

**Desk, panel 2:** six pistol switches in a row at the back; **ten hand and automatic stations** of the Bailey kind in two rows of five; two single-strip stations; two large push buttons; about twenty small buttons. Six stations are named (section 4.2 and §23.3); the photos name the rest (§34): **intermediate cooling pressure CW-29V, seal valve SL-6V, purification temperature CW-39V, primary makeup SL-121V, makeup and seal controller SL-9V, pressurizer relief PR-3V.** The single strips are PP-6V and relief stop PR-2V. The six pistol switches are heater banks 1 to 5 and one with no handle. **Alarm acknowledge is the button at the far left, test the one at the right.**

**Panel 5**

| Item | Across, down |
|---|---|
| Large round dial, dark face | 18, 29: there in 1960, a blank disc by 2010. **Clock** (3.3a) |
| Bus mimic: emergency bus at the top, two main bus sections in the middle | 40 to 60, 24; 30 to 88, 60 |
| Four round dials under the main bus; two more between them | 33, 48, 71, 85 at 73; 40 and 77, 67. **Two generators and two diesels; the two between are bus volts** [estimate] |
| Three breaker switches | 40, 60, 77 at 84 |
| Ten tall gauges, one to three pointers each | 29 to 97, 94 |
| Lamps, three columns | 3 to 25, 70 to 98 |

**Desk, panel 5:** two hand and automatic stations, three single-strip stations, two selector knobs, five pistol switches, and about 24 pairs of buttons or lamps.
**Panel 6:** reactor power recorder, 8 to 70 across, 30 to 55 down; six pairs of buttons at its right; seven lamps below them; a blank plate under the recorder, as wide as it: **second recorder** (3.3a). Desk: eight labeled pairs of buttons and more without labels. The emergency cooling button is here (sheet note F); **which one it is cannot be told.**
**Panel 1:** 21 dials in rows of 3, 5, 5, 5, 3, each with **three** lamps above: In, Out, Disengage (§34). Desk: 21 pistol switches **in rows of 6, 5, 5, 5**, and one button.
**Desk, panel 3:** three rate meters; one more dial below them; the five group dials with a lamp each; **Fast Insertion** at the left (numbered on the sheet); two more push buttons on plates; a selector knob with a marked dial, front left (rod speed? [estimate]); **three pistol switches** near the group dials; **five short-handled switches,** three at the left and two at the right; two blank plates: the **data display** and its point selector (3.3a). The rod handles, group and cut-out switches of 4.1 are probably among these eight switches [estimate]; which is which is not known.
**Desk, panel 4:** one framed plate with two throttle levers in the middle, a meter at each side; then four hand and automatic stations at the right.

### 3.3a What the blank plates held

**Ruled 2026-12-30: no blanks, infer them.** Hover text on each says "Our best inference: this gauge was gone when the photos were taken." If a paper or photo shows the real one, it wins.

| Plate | Build | How sure | Why |
|---|---|---|---|
| Panel 3, inner dial at each side of the reactor | **Average temperature, starboard and port,** each with a lamp | **strong** | the 1960 photo has a lamp beside these two dials and the one below. Today two-color signs hang there: STBD TAVG / PLANT TAVG, PORT TAVG / PLANT TAVG. Pipes are drawn to both legs |
| Panel 3, dial under the reactor | **Plant average temperature,** with a lamp | **strong** | its sign reads PLANT TAVG; it hangs from the reactor |
| Panel 3, outer dial at each side of the reactor | **Cold leg temperature,** starboard and port | good | a second pipe runs from the cold leg only. The 1961 book lists cold leg, hot leg and difference among what the operator watches (§15.5) |
| Panel 3, dial at each side of the pressurizer | **Hot leg temperature,** starboard and port | good | its pipe runs from the hot leg only |
| Panel 3, square plate right of the pressurizer, no pipe | **Relief line temperature** | weak | not in the 1960 photo. It hangs under the relief line PR-2V, PR-3V. A stuck relief shows here first |
| Panel 3, window in the reactor | **not a blank:** chart recorder, reactor power, 0 to 150 megawatts, two pens | **read** | scale plate (§34). Which two signals is not known: nuclear power and heat balance power [estimate] |
| Panel 3 desk, large and small plate | **data display,** four figures, and its point selector | strong; the selector fair | the 1964 drawing (§27.2) |
| Panel 5, large disc | **ship's clock,** showing plant time and the speed-up | fair | a big dark dial with two white hands, away from every bus line. Generators synchronize by themselves, so a synchroscope is less likely |
| Panel 6, plate under the recorder | **second chart recorder:** total steam flow and average temperature | fair | same width as the power recorder. These two and reactor power are what rod control works on |

- **Lamp at an average temperature meter:** lit when the T average selector has chosen it, so exactly one is lit [derived].
- **Hot minus cold** has no meter of its own: a point on the data display.
- **Scales** [estimate]: average 450 to 550 °F, hot and cold leg 0 to 600 °F, relief line 0 to 600 °F.
- **Waste gas** on panel 6 is not a blank plate: its controls are real, its system is not in the engine (section 8).

### 3.4 Phone screens and small windows

One panel at a time, swipe between them. The alarm strip folds to a count and the newest three. **Scram is always on screen**, on every panel.

---

## 4. Controls

"Step" is the engine build step (E 12) in which the control first works. **Engine step 1 has no panel:** it has no instruments, protection or real steam plant, only a bench page. By-hand positions work from step 2, and so do automatic **starts and trips** (diesels, standby pumps, isolation). **Every automatic controller works from step 3**. **New** marks a command the engine spec's list (E 8) does not have yet; section 9 collects them.

### 4.1 Reactor, panels 1 to 3

| Control | Positions | Command | What the player must see | Step |
|---|---|---|---|---|
| **Scram** | push, red collar | `scram` | window 68; 21 Disengage lamps at once; In lamps as rods bottom; Disengage out as carriages arrive, about 4 min | 2 |
| Bridge order to scram | red lamp | from the scenario | the bridge asks, the operator acts. Nothing moves by itself | 2 |
| **Fast Insertion** | push, red collar | `fast_insert` | window 70; all rods drive in together, full travel about 4 min. The operator can stop it (§13.6), **new** `fast_insert_stop`; which control did it is not known | 2 |
| **Start-Run** | pistol switch, red and blue lamps | `mode_switch` | with no pump at full speed, going to RUN scrams (E 6). The card beside it says, in short: to Start: switch to Start, then pumps to half; to Run: pumps to full, then switch to Run | 2 |
| Rod handle | **left lowers power, right raises it**; springs to center [estimate] | `set_rod_group` | dials move at the chosen speed | 2 |
| Second rod handle | - | not known | two handles exist, one green, one red (§23.4). **Build one** until the second is read | - |
| Single / group; group sequence; group cut-out | single, group; order of groups; in, out | `set_rod_group`, `set_rod`, **new** `rod_sequence`, `rod_lockout` | five group dials with lamps, A to E, on the desk | 2 |
| Rod speed | 5 to 15 in/min; positions not known | `rod_speed` | | 2 |
| Rod switches, 21 | in / off / out [estimate]; can lock a rod out | `set_rod`, `rod_lockout` | a rod more than 1/2 in off its group shows on the dial | 2 |
| Manual / Auto | amber, green (inferred, §28.3) | **new** `rod_mode` | Auto is the "design intent" option, off at start (E 1) | 3 |
| Average temperature selector | starboard, plant, port | `tavg_select` | the meter changes to that loop | 2 |
| Average temperature reset | push | none yet | what it reset is not known. **Not built** until it is | - |
| Channel buttons | one for each channel, below its meter; a lamp for each above | **new** `channel_select` | the meter shows that channel, not the higher of the group | 2 |
| Channels 1, 2 high voltage | on, off | `channel_hv` | meter falls to zero. Off by hand between 10 and 100 counts on 3 and 4 (§17.1) | 2 |
| Outlet temperature logic, cabinet A | coincidence, single | `hi_temp_logic` | | 2 |

### 4.2 Primary system, panels 2 and 3

| Control | Positions | Command | What the player must see | Step |
|---|---|---|---|---|
| Pumps P1 to P4 | off, half, full | `pump` | current, loop flow; refused if the interlock is not met, **and the panel says which condition** (Learning) or shows no start (Industry) | 2 |
| Gate valves, 4 | open, stop [estimate], close | `gate_valve` | hot leg takes 1 min, cold leg 4; both lamps lit while it moves | 2 |
| Heater banks 1 to 5 | off, on, auto; bank 1 varies smoothly | `heater_bank` | a pair of lamps for each bank. **On / off, psig, printed at the lamps** [sourced]; which row is which [derived]: bank 1, 1745 / 1760; 2, 1705 / 1735; 3, 1695 / 1733; 4, 1685 / 1729; 5, 1675 / 1729 | 2 |
| Spray | hand, auto | `spray` | pressure falls; nothing with pumps off, unless emergency cooling feeds it through DK-25 (E 5.5) | 2 |
| Relief isolation PR-2V | open, shut | `relief_block` | | 2 |
| Pressurizer level selector | two positions | **new** `pzr_level_select` | which level gauge is read | 2 |
| Seal pressure valve SL-9V | hand, auto | **new** `seal_pressure` | seal to reactor pressure difference, 60 psi | 2 |
| Letdown | flow setting | `letdown` | 20 gpm normal | 2 |
| Charge pumps, 3; booster pumps, 2 | off, half [estimate], full; off, on | `charge_pump`, **new** `booster_pump` | seal flow, surge tank level. EOP 4 stops all of them, charge first | 2 |
| Letdown isolation PP-1V to 4V; pressurizer vent WL-1V; sampling SA-1V, 4V | close, open | **new** `valve {tag}` | lamps | 2 |
| Makeup | hand, auto at 27 in | `makeup` | | 2 |
| Cooling valve CW-29V; cooling pumps | hand, auto; on, off | `cw_pump`, **new** `cw_valve` | pump cooling flow. **Losing it starts the pump clock:** 15 min at full speed, 30 at half; card shows 4 and 20 for Westinghouse | 2 |
| Emergency cooling | push, panel 6 | `emergency_cooling` | actuator lights go from white to green (§17.6). Then run from the bridge deck panel, by phone | 2 |

### 4.3 Steam, ship and electrical, panels 4 and 5

| Control | Positions | Command | What the player must see | Step |
|---|---|---|---|---|
| Telegraph | Finished With Engine, Stand By, Stop, Slow, Half, Full, ahead and astern. **No Dead Slow** | **new** `telegraph_answer` | bell until answered [estimate]. Two dark red lamps, **THROTTLE WRONG DIRECTION**, when lever and order disagree (§25.3) | 2 |
| Station selectors, 2 | which station has control; which bridge gives orders | **new** `station_select` | | 3 |
| Throttles, 2 levers | **ahead in front, astern behind** | `throttle` | full travel 27 s ahead, 19 s astern; the other must be shut first | 2 |
| Emergency throttle | - | `throttle_emergency` | 9 s | 2 |
| Astern guard valve | open, shut | `astern_guard` | opens before astern steam | 2 |
| Steam stops, port and starboard | open, close | `steam_stop` | shut in 0.5 s | 2 |
| Steam dump | hand; opens in 16 s | `dump` | | 2 |
| Feed regulators, 2 | hand, auto | `feed_valve` | **the main hand skill:** level and the two flows side by side | 2 |
| Feed pumps: 2 main, 1 port | off, on, speed | `feed_pump` | both main pumps are needed at 80 MW | 2 |
| Generator, bus and shore breakers | trip, close | `tg_breaker`, `shore_power` | mimic lights: white, generator running; blue, breaker closed (§17.6) | 2 |
| Blowdown; feed stops; chemical feed | open, close | `valve {tag}` | all three are shut when a loop is lost (§17.4) | 2 |
| Diesels, 3 | stop, auto, start | `diesel` | on line in 10 s | 2 |
| Service pumps, air compressors, evaporators | off, on, auto | **new** `service_pump`, `air_compressor`, `evaporator` | only those that change something a player can see | 2 |

### 4.4 Alarms and lamps

| Control | Command | Step |
|---|---|---|
| Acknowledge, silence, reset | **new** `alarm_ack`, `alarm_silence`, `alarm_reset` | 2 |
| Lamp test | panel only | 2 |

### 4.5 The phone: jobs the Outside Man does

Each job has a walking time [estimate, 1 to 5 minutes], and he can report wrongly only if a scenario says so.

| Job | Why it matters | Source |
|---|---|---|
| Check or restart fan A-105-1 | about an hour after it stops, the rod drive oil motors trip | §27.4 |
| Hand transfer of board B-109-2 | that fan waits for it (manual is inferred, §27.3) | §27.3 |
| Move primary makeup from SL-121V to SL-6V | when the port loop is lost | §17.4 |
| Jack a feed regulator open, then throttle the hand valve | feeding with no control air | §20.4 |
| Cross connect service air, NI-8V | repairs only, never with the reactor running | §20.4 |
| Start the third rod drive oil unit | it is switched in by hand | §26.9 |
| Move radiation channels 10 and 11 between their three points | a leak at a point nobody samples goes unseen | §30.1 |
| Run emergency cooling from the bridge deck panel: DK-20V, makeup pump DK-P3 | the console only starts it | §17.6 |
| Boric acid injection | about 5 hours | §26.7 |
| Purge containment; stand by the purge valves | at least 1 hour before entry | §30.3 |
| Turbine jacking gear | after shutdown | §12.5 |

---

## 5. Gauges

"Kind" is pneumatic (P) or electric (E); Kinds marked * follow from §20.4: their alarms go false when air is lost. The rest are [estimate]. Lags are the engine's (E 9).

| Gauge | Scale | Kind | Panel | Step |
|---|---|---|---|---|
| Channels 1 and 2, higher of | 1 to 1e5 counts per second, logarithmic | E | 3 | 2 |
| Channels 3 and 4, higher of | same | E | 3 | 2 |
| Startup rate, one below each counting meter | below 0 to 4 decades per minute | E | 3 | 2 |
| Channels 5 to 7, higher of | 1e-10 to 1e-4 A, logarithmic | E | 3 | 2 |
| Channels 8, 9, 10, one each | 0 to 150 % | E | 3 | 2 |
| Recorder, panel 6 | 0 to 10, two pens (red, green). A plate gives the pen meanings, not readable. Reactor power, per §27.2 | E | 6 | 2 |
| Average temperature: starboard, port, plant | three round dials (3.3a). 450 to 550 °F [estimate] | E | 3 | 2 |
| Hot leg; cold leg; each loop | four round dials (3.3a). 0 to 600 °F [estimate] | E | 3 | 2 |
| Relief line temperature | 0 to 600 °F [estimate], a guess (3.3a) | E | 3 | 2 |
| Second recorder | total steam flow 0 to 320 thousand lb/hr; average temperature 450 to 550 °F [estimate] | E | 6 | 2 |
| Pressurizer pressure, two strips | wide 1,400 to 2,400; narrow 1,650 to 1,850 psig. The strips print 140 to 240 and 165 to 185 (§34) | P* | 3 | 2 |
| Pressurizer temperature | 0 to a little over 600 °F, numbers 0, 200, 400, 600. Alarm 51 at 650 must fit [estimate] | E | 3 | 2 |
| Reactor outlet pressure | 0 to 2,000 psig; prints 0 to 200. Drives windows 61 and 62 | E [estimate] | 3 | 2 |
| Pressurizer outlet (surge line) temperature | 68 to 650 °F | E | 3 | 2 |
| Reactor power recorder, in the reactor block | 0 to 150 MW, two pens | E | 3 | 2 |
| Pressurizer level | 0 to 75 in; a plate says **10 gallons per inch** | P* | 3 | 2 |
| Loop flow, 2 | 0 to 125 % (unit inferred) | P* | 3 | 2 |
| Pump current, 4 | 0 to 600 A, crowded at the top. Reads about 320 at full speed, 70 at half (6.3) | E | 3 | 2 |
| Boiler level, 2 | -15 to +15 in, zero in the middle | P* | 3 | 2 |
| Boiler pressure, 2 | 0 to 1,000 psig | P | 3 | 2 |
| Steam flow and feed flow, each boiler | **0 to 160 thousand lb/hr** [sourced] §34 | P | 3 | 2 |
| Total steam flow | **0 to 320 thousand lb/hr** [sourced] §34 | P* | 3 | 2 |
| Main steam pressure, large round | 0 to 1,000 psig | P | 4 | 2 |
| Shaft speed, with revolution counter | 120 astern to 120 ahead | E | 4 | 2 |
| Condensate pump pressure | 0 to 200, unit not given | P | 4 | 2 |
| Generators / diesels | 0 to 3,000 / 0 to 1,500 kW | E | 5 | 2 |
| Bus voltage / shore feeder | 0 to 600 V / 0 to 1,000 A | E | 5 | 2 |
| Filter pressure drop | 0 to 30 psi | P | 2 | 2 |
| Shield tank temperature; shield surge tank level | 0 to 200 °F; **0 to 120 in of water** (holds alarms 57 and 58) | P | 3 | 2 |
| Containment pressure, low and high | **0 to 15; 0 to 200 psig** (only the low range has an alarm) | P | 2 | 2 |
| Containment temperature, humidity | not found on the console | P | 2 [estimate] | 2 |
| Purification: flow; filter effluent flow | 0 to 60 gpm each | P* | 2 | 2 |
| Purification: pressure; temperature | 0 to 200 psig; 0 to 200 °F | P | 2 | 2 |
| Water conductivity, in and out | 0 to 50; 0 to 5 micromho per cm (unit inferred) | E | 2 | 2 |
| Flow from primary makeup pump PD-P2 | 0 to 50 gpm | P | 2 | 2 |
| Seal surge tank: level; pressure; temperature | **0 to about 70 in; 0 to 200 psig; 0 to 200 °F.** Holds alarms 40 and 55 | P*; P; E | 2 | 2 |
| Booster pump discharge | 0 to 150 psig | P* | 2 | 2 |
| Charge pump discharge | 0 to 2,000 psig; prints 0 to 200 [derived]: they must pump into the reactor | P | 2 | 2 |
| Seal water in | 0 to 75 gpm | P | 2 | 2 |
| Seal return, twin gauge | 0 to 175 gpm; 0 to 200 °F (labels hard to read) | P; E | 2 | 2 |
| Seal strainer pressure drop | 0 to 50 psi | P | 2 | 2 |
| Seal to reactor pressure difference | not found; must exist, it has an alarm | P* | 2 | 2 |
| Intermediate cooling: pressure; flow | 0 to 100 psig; 0 to 700 gpm (units inferred) | P*; P | 2 | 2 |
| Intermediate cooling: inlet; outlet temperature | 0 to 400; 0 to 200 °F | E | 2 | 2 |
| Effluent condensing tank: level; pressure; temperature | 0 to 40; 0 to 100 psig; 0 to 400 °F (tank name partly read) | P; P; E | 2 | 2 |
| Deaerator level | not read | P* | 4 [estimate] | 2 |
| Control air pressure | not read. Must pass 70 psig | E [estimate], or its own loss could not be seen | 5 | 2 |
| Rod dials, 21, and group dials, 5 | 0 to about 70 in; group dials same look, not read | E | 1; 3 | 2 |
| Boiler level recorder, behind the console | as the gauge | **E** [sourced] | cabinet | 2 |
| Tank levels, a row | not read | P, except diesel tanks and rod oil: E | 5 | 2 |

**Checked against the engine spec:**
- **Steam flow fits:** 307,400 lb/hr at 80 MW is 154 thousand per boiler, on a scale to 160. Just.
- **On one loop it does not fit well:** 140 thousand at 38 MW (E T12) is near the top. Real, and worth keeping.
- **The rate scram, 2.8, is well on the 4 decade scale.**
- **A Learning gauge the ship did not have:** none is added. The Learning view adds words, colored bands and the truth overlay.

**Data display** (panel 3, blue plates in the photos): four figures of engine room data, point picked by number [the display is sourced, §27.2; picking by number is an estimate]. Use it for readings with no gauge of their own.

---

## 6. Alarms

### 6.1 How a window behaves

The ship's own sequence was not found. Use the common one [estimate]:

| State | Window | Horn |
|---|---|---|
| Normal | dark | off |
| New alarm | flashes | on |
| Acknowledged, still true | steady | off |
| Cleared by itself | stays steady until **reset** | off |

- Alarms read **instruments**. Lose control air and pneumatic alarms go false: low levels and low pressures come in while the plant is fine (E 11.5).
- **A band is needed** between alarm and clear, or windows chatter: 1 % of the gauge scale [estimate].
- **First out:** the ship is not known to have had it. The panel log lists alarms in order with times, in both registers.
- The strip never grades importance. SCRAM is the only red window.

### 6.2 Windows the engine drives

Numbers and set points [sourced] §23.2, read from the tags. **Their date is not known;** they are best read as late ship's settings.

| Window | Alarm | Set | Step |
|---|---|---|---|
| 41 to 44 | abnormal pump current: P3, P4, P1, P2 | **below 250 A with the pump at full speed** [the 250 is sourced, the rest derived, 6.3] | 2 |
| 45, 65 / 46, 66 | boiler level high / low, starboard and port | +14 / -11.5 in | 2 |
| 47, 63 | boiler pressure high | 750 psig | 2 |
| 48, 64 | steam flow high, each | 142,000 lb/hr | 2 |
| 49 / 50 | average / outlet temperature high | 520 / 527 °F | 2 |
| 51 | pressurizer temperature high | 650 °F | 2 |
| 52, 60 | loop flow low, starboard, port | 42 % | 2 |
| 53 / 54 | pressurizer level high / low | 43 / 12 in | 2 |
| 55 / 56 | pressurizer pressure high / low | 1,900 / 1,585 psig | 2 |
| 61 / 62 | outlet pressure high / low | 1,915 / 1,585 psig | 2 |
| 59 | abnormal pump combination | any mix not in §18.3 [estimate]; the ship's logic is not known | 2 |
| 68, 69, 70 | SCRAM; scram connector removed; fast insertion | - | 2 |
| 72, 74, 77, 78 | accumulator gas low; oil level low; oil header lost; hydraulic supply | 2,300 psig; 10 in; 2,700; 2,900 psig (all unsure) | 2 |
| 79, 80 | rod motor hot; rod power low | not read | 2 |
| 81 / 82 | total steam flow high / low | about 275,000 / 6,000 lb/hr (unsure) | 2 |
| 84 to 96 | deaerator, lubricating oil, back pressure, generators, feed pumps | §23.2 | 2 |
| 57, 58 | shield tank level | 104 / 10 in | 2 |
| 103 to 107, 140 | diesels | §23.2 | 2 |
| 129, 130 | control air low; diesel starting air low | 70; 150 psig | 2 |
| 137, 139 | generator vacuum low | 25 in | 2 |
| 138, 146 | containment water | 8 ft 6 in (unsure); 3.5 in | 2 |
| 141, 142, 143 | vital bus abnormal; battery feeding; loads dumped | - | 2 |
| 144 | reactor space exhaust fan | -6.5 in of water (unsure) | 2 |
| 120 to 128 | waste and drain tanks | §23.2 | 3 |
| 147 to 150 | ventilation (6.2a) | small tags | lamp test |

**Window 84,** abnormal deaerator level: the set points could not be read. Low at 70 % and high at 130 % of normal level [estimate], because EOP 4 and EOP 3 need the low side.
**No set point read:** 73, 79, 80, 85, 87, 88, 90. Not lit until one is found or an [estimate] is put in the alarm table and marked.
**Not in the engine yet:** lubricating oil, rod motor temperature, reactor space fan. Section 9.
**Not decided yet,** drawn and dark until then. Step 2, with seals, evaporators, feed water and rod oil: 40, 71, 76, 99 to 102, 108. No step: 67.
**Drawn, lamp test only (P6):** 83, 97, 98, 109 to 118, 119, 131 to 136, 145. 
**Window 75 stays blank.** Today's label is a museum joke (§23.2).

### 6.2a Windows 1 to 39 and 41, filled in

Filled by the ruling on P5 (section 1). **All forty are filled, 38 of them with alarms the ship is known to have had.** The final safety report tags each instrument, and an A in the tag means it has an alarm (record §35).

| Origin | Count | Meaning |
|---|---|---|
| **read** | 1 | window 41: 250 A tag, same label as 42 to 44 |
| **part read** | 9 | alarm documented, and its words or tag partly made out in this place in the photo |
| **documented** | 28 | a ship's document or procedure has this alarm. **The place is a guess**, helped by line lengths and tags in the photo |
| **guess** | 2 | 35 and 36 |

**Set points marked [e] are estimates.** High or low is read from the document where it says so, else inferred.

| Window | Alarm | Set | Origin | Source of alarm and number |
|---|---|---|---|---|
| 1 to 4 | Low flow, cooling water, primary pumps P3, P4, P1, P2 | **20 gpm** | part read | tag in the photo. It was 23 gpm in 1962 (§35). Which pump is which is copied from 41 to 44 |
| 5 / 6 | Level high / low, intermediate cooling surge tank | 80 / 50 % of scale [e] | part read | LA/CW-1, two switches |
| 7 / 8 | Pressure high / low, intermediate cooling | **40 / 20 psig** | part read / documented | PICA/CW-7; tags |
| 9 | High temperature, intermediate cooling | **100 °F** | part read | TIA/CW-5; tag |
| 10 | High temperature, buffer seal surge tank | 130 °F [e] | documented | TIA/SL-6. 10 to 14 have four short lines, as "buffer seal surge tank" would |
| 11 / 12 | Level high / low, buffer seal surge tank | **55 / 40 in** | documented | §20.1 step 5. Normal 47 in [e] |
| 13 / 14 | Pressure high / low, buffer seal surge tank | 45 / 15 psig [e] | documented | PIA/SL-7; normal is 30 psig |
| 15 | High temperature, seal water after its coolers | 120 °F | documented | TIA/SL-11; limit §19.1 |
| 16 | Low flow, seal water return | 5 gpm [e] | documented | PIA/SL-4; normal about 10 |
| 17 / 18 | Purification: high temperature / high pressure | 130 °F / 140 psig [e] | documented | TICA/PP-4, need §19.1; PIA/PP-6, relief opens at 150 |
| 19 / 20 | Letdown flow high / low | 45 / 8 gpm [e] | documented | flow alarms tested 1962; 45 is the hot ceiling, §19.1 |
| 21 | Containment air lock open | either hatch | documented | tested 1962. The window has no set point tag, which fits |
| 22 | High hydrogen, containment | 1 % | documented | alarm checked with 1 % gas. **Lamp test only:** not in the engine |
| 23 | High temperature, containment dome | **150 °F** | documented | TIA/CC-1; 150 as tested |
| 24 | Low flow, shutdown circulation | - | documented | refueling only. **Lamp test only** |
| 25 / 26 | High conductivity, before / after the ion exchangers | 20 / 2 micromho [e] | documented | CIRA/SA-6, SA-7; gauges run to 50 and 5 |
| 27 | High pressure, containment, low range | **2.75 psig** | documented | PIA/CC-7; as tested. SA4 says 3. **The high range has no alarm** (PI/CC-6) |
| 28 | High pressure, sampling line | 80 psig [e] | documented | PA/SA-1; relief opens at 100 |
| 29 / 30 | Level high / low, effluent condensing tank | 85 / 15 % of scale [e] | documented | LIA/PR-2 |
| 31 / 32 | Effluent condensing tank: high pressure / high temperature | 40 psig (tag, unsure) / 200 °F [e] | documented | PIA/PR-1, its relief opens at 50; TIA/PR-3. Three relief lifts kept it under 200 °F |
| 33 / 34 | Low temperature, starboard / port loop | 485 °F, cold leg [e] | documented | §17.7. 495.7 °F at full power, and a steam line break drops it 15 °F in 15 s. Lit whenever the loop is cold. **Test it with a break:** the ordinary 20 s lag would show only about 4 °F of that drop at 15 s. Use the 2 s safety channel [e] |
| 35 | High pressure drop, seal strainer | 40 psi [e] | guess | no alarm in the tags; the gauge runs to 50 |
| 36 | Containment isolated | 5 psig, or by hand | guess | E 5.11. No set point tag seen, so a status |
| 37 | Low pressure difference, reactor to seals | **25 psi** | documented | PICA/SL-1; need §19.1, and a 25 psi tag (unsure). Normal is 60 |
| 38 | Low pressure, seal booster pump discharge | **50 psig** | documented | PIA/SL-3; the standby pump starts at 50 |
| 39 | Low flow, buffer seals, control rods | 5 gpm under normal | part read | FIA/SL-9; same tag as 40, which reads high |
| 41 | Abnormal current, pump P3 | 250 A, as 42 to 44 | **read** | |

**Eight more windows, found 2026-12-30.** A to D are guesses [estimate]:

| Window | Alarm | Set | Why |
|---|---|---|---|
| A | High startup rate | 1.0 decade per minute | operator limit, §16; scram is 2.8. Off above 10 % power |
| B | Low count rate | 1.5 counts per second | the rod withdrawal block, E 6. Off when the channel's high voltage is off |
| C | High radiation, see cabinets | any of the 13 channels | §30.1. Follows channels 5 to 11 from step 2, the rest from step 3 |
| D | Rod out of line with its group | 1/2 in | §17.2 limit, 4.1 |
| 147, 148, 150 | Reactor space not held under the ship's pressure | **0.1 in of water** | the 1964 license limits require this alarm (§35); small inch-of-water tags seen in three windows. Which space each one means is not known. **Lamp test only** |
| 149 | not guessed at in detail: ventilation | - | **lamp test only** |

**Now messages in the panel log, not windows:** high reactor power, rod on the bottom, rod withdrawal blocked, controlling group near its limit, rod control back to manual, low average temperature, power channels disagree, channel in test, outlet temperature scram on SINGLE, loop temperatures differ, emergency cooling running, high oxygen, high temperature in lower containment, effluent filter pressure drop, drain well level.

- All work from engine step 2 unless a row says otherwise.
- **The hover text says what is a guess:** "Our best guess. This window has not been read." Documented windows say "The ship had this alarm; its place is our guess." Part read ones say "Partly read from a photo." The alarm table carries `origin: read / part / documented / guess`.
- **When a sharper photo is read, the ship's window wins** and replaces ours, place and all.
- **Loss of air checks out:** all thirteen false alarms of EOP 4 (§20.4) have a window, the deaerator's (84) with an estimated low set point (6.2). No other low alarm may join them, so these are electric [estimate]: 1 to 4, 6, 14, 16, 30, 33, 34, 39, B. Window 58, shield tank low, is still open (E 9).

### 6.3 What these set points would do in our plant

Checked by arithmetic against the engine spec. **These matter before anyone builds the alarm table.**

| Finding | Numbers |
|---|---|
| **Three windows are lit whenever she runs at full power**: 48, 64, 81 | 80 MW needs 307,400 lb/hr: 153,700 per boiler against alarms at 142,000 (48, 64), and 307,400 against about 275,000 (81). Even the 1962 trial at 76 MW, 141 and 148 thousand, lights one side |
| The likely reason | the tags may date from years when she sailed below full power [estimate]. **Use the tags and accept the lit windows until a 1965 value is found**; do not invent one |
| Hot shutdown is close to the boiler pressure alarm | 731 psia is 716 psig, 34 under the 750 alarm |
| Loop flow alarm, 42 % | one pump per loop at full speed gives 58.5 % and four at half 54.5: both clear. **One per loop at half speed, 30.8 %, alarms both loops** |
| One loop running always alarms the idle loop | expected |
| **Pump current alarm, 250 A, must be a low alarm** | a full speed pump draws about 320 A, so a high alarm at 250 would be lit all the time. Worked out below |

**Pump current** [derived]. The primary system takes 1,024 kW at sea (§14.4). The heater banks take 222.8 of it: 16.7, 16.7, 33.4, 56, and 50 twice (electrical one-line diagram, §32.2). That leaves **200 kW for each pump at full speed**, on a 450 V bus.

| Power factor | Current |
|---|---|
| 0.95 | 270 A |
| **0.80** [estimate, use this] | **321 A** |
| 0.75 | 342 A |
| 1.00, not possible for a motor | 257 A |

- So with four pumps running, a high alarm at 250 A would be lit all the time. The window says "abnormal", not "high". **Read it as: a pump that should be at full speed is not drawing its load.** The ship's own alarm may have had a high side too; only one number is on the tag.
- If the heaters are not part of the 1,024 kW, each pump takes 256 kW and 411 A: the same answer, more strongly.
- **The margin is thin with two pumps.** Stopping two takes 460 kW off the generators (§14.4). If all of that is pumps, 340 kW is left for the other two: 170 kW each, 273 A, only 9 % over the alarm. Check it when the engine runs with one pump in each loop.
- **At half speed** the motor is 50 hp (§32.2): about 70 A [estimate]. A plain low alarm would then be lit for every half speed pump, in port and all through startup. Block it unless Full is selected [estimate]. The ship's own logic is not known.
- Cold water is heavier: expect up to about a quarter more current during heatup. The gauge, 0 to 600 A, has room.

### 6.4 Radiation cabinets

13 channels, ranges and highest allowed alarms in §30.1. Not in windows 40 to 150. One panel: 13 meters, one lamp each, a selector for the sampled point of 10 and 11 that shows **where the Outside Man last set it**. Use the RM-83 channel numbers. Step 2 for channels 5 to 11, step 3 for the rest.

---

## 7. What makes it a good trainer

Test the drawn panel against these before any lesson is written.

1. **Feed by hand:** level, steam flow and feed flow of one boiler in one glance with the regulator. On the ship the gauges are on panel 3 and the regulator on 4, side by side. **On a phone, panel 4 repeats those gauges above the feed station.**
2. **Startup:** counting meter, rate meter, rod handle and Start-Run fit on one screen.
3. **Lose one loop:** both loops' temperatures and flows show side by side, starboard left.
4. **Lose control air:** all pneumatic gauges fall together; the electric ones do not, **and no false reading scrams the reactor** (E 9). The pattern tells the player what happened.
5. **Scram recovery:** 21 pairs of lamps change over 4 minutes, and the player can see which rod is late.
6. **Answer a bell:** telegraph, throttle, shaft speed and reactor power without leaving panel 4. **Reactor power must repeat there** in the top strip.

---

## 8. Build order and checks

The panel needs readings, protection and real systems, so it starts when engine step 2 passes its tests.

| Panel stage | After | Panel | Done when |
|---|---|---|---|
| **A. Drawing** | any time | all six panels drawn with no plant behind them: fake readings, lamp test, phone layout | Tim has seen it and it reads on a phone |
| **B. By hand** | engine step 2 | every by-hand control, all gauges, alarms, radiation, the phone | rods to critical by SOP 1104 and on to 12.5 MW from the panel alone; port to sea and back; EOP 2, 4 and 8 played through |
| **C. Automatic and failures** | engine step 3 | auto positions, station selectors | every failure of E 10 shows on at least one gauge or window |

**Stage B needs the engine interface,** so E 12 now has it at the end of step 2.
**Waste gas** (panel 6) has no engine system and is not in a stage. Blank plate.

**Checks to write with it**
- Every control sends a command the engine accepts, and every accepted command has a control, a phone job or a line saying why not.
- Every gauge names a published **reading**, none a truth field. Prove it by failing the instrument.
- Every window with a set point lights when its reading is driven past it, and clears.
- Killing control air drops exactly the gauges marked P.
- At 360 px wide, Scram is visible on every panel and no label is under 12 px.

---

## 9. What the engine spec must add

**Carried over 2026-12-30:** E 5.9, E 5.10, E 8, E 9, E 10, E 12. This list stays as the reason for them.

| Need | For |
|---|---|
| Commands: `rod_sequence`, `rod_lockout`, `rod_mode`, `fast_insert_stop`, `channel_select`, `pzr_level_select`, `cw_valve`, `booster_pump`, `valve {tag}`, `station_select`, `telegraph_answer`, `service_pump`, `air_compressor`, `evaporator`, `seal_pressure`, `alarm_ack`, `alarm_silence`, `alarm_reset`, `outside_man {job}` | section 4 |
| Readings: pump current for each pump; carriage position apart from rod position; startup rate for each counting channel; accumulator gas for each rod; reason a pump start was refused | sections 3 to 6 |
| **Surge line temperature** (the pressurizer outlet gauge); cooling water flow to each primary pump (windows 1 to 4) | sections 5, 6.2a |
| `pneumatic` or `electric` for each channel of section 5 | rule 4 |
| Alarm data as one table: window, reading, direction, set, clear, step | section 6 |
| Engine interface at the end of step 2, not in step 3 | section 8 |
| Reactor space fans, boards B-109-1 and 2, rod oil motor heat (the hidden failure, §27.4); lubricating oil pressures | phone jobs, windows 79, 85, 86, 93 to 96, 144 |

`inject_failure` and `set_instrument_failure` belong to the instructor's page and have no control here.
Alarm commands belong to the control layer, not the engine. The names are proposals.

---

## 10. Not known

| Item | Now | What would settle it |
|---|---|---|
| Windows 1 to 39, A to D, 147 to 150 | **which alarms: known for 37 of 39** (§35). Their places and some set points are not; A to D are guesses (6.2a) | **the full-size original of the color photo of panels 1 to 3 with the strip in it**, or a straight photo |
| Scales of the average and hot leg temperature meters | [estimate]; the meters are gone (§34) | a photo from the 1960s |
| The two rod handles; rod speed positions; temperature reset button | one handle; 5 to 15; not built | same; CRD-86 |
| Which of the eight switches on the panel 3 desk does what; eight gauges on panel 4, one of them condensate pump pressure; which telegraph selector is which | not known | photos of panels 3 and 4, close up |
| Meaning of the two pens in the reactor recorder and on panel 6 | [estimate] | sharper photo of the plate on panel 6; Operating Manual |
| Panel 6 switches | emergency cooling only | same |
| Data display point list | none | the Operating Manual, Volume 1 or 2 |
| What the plates of 3.3a really held | inferred | a photo of the control room at sea, 1962 to 1970; a sharper copy of the factory photo |
| Which button is emergency cooling | [estimate] | photo of the panel 6 desk |
| Seal to reactor pressure difference: where it is shown | not found | a photo of panels 2 and 3, desk included |
| Which gauges were pneumatic | section 5 | instrument list; Operating Manual |
| Alarm sequence, first out, horn | common practice | Operating Manual Volume 2 (alarm responses) |
| 1965 alarm set points | the later tags | "Set point list standard" (`NSS_DOWNLOADS.md` list C) |
| Normal pump current | 321 A, worked out (6.3) | pump nameplate; a photo of the gauges at power |
