# NS Savannah panel spec (NSS)

**Status: APPROVED by Tim, 2026-12-30 (draft 4). Independently reviewed in three rounds, then once in full against the source pages (§47), then walked through against every ship's procedure in hand (`nss_manual/MISMATCHES.md`). Tim ruled on P1 to P9 the same day (section 1). DESIGN ONLY, nothing is built.** Issue #975. New since draft 2: the console measured from HAER sheet 18 (3.3), every alarm window placed (6.2), the pump current alarm worked out (6.3).
The control room console: what is on it, what each part shows or does, and which engine value stands behind it.
**Reads with** `NSS_ENGINE_SPEC.md` (the engine, "E 5.6" below means its section 5.6) and `NS_SAVANNAH.md` (the source record, "§23.3" means section 23.3 there). Tags [ruled], [sourced], [derived], [estimate] mean what they mean in the engine spec. **Where this file and the engine spec differ on a plant number, the engine spec wins.**

**Sources for the console:** the measured drawing of 2010 (HAER DC-64, sheet 18), photos from 2012 and 2026, McCready's 1964 console drawing, the 1960 floor plan and factory photo, the ship's own procedures (§23, §25 to §30). **Nobody has read every label.** What was not read is in section 10, never guessed in the text.

---

## 1. Decisions for Tim

**All six ruled** *(OWNER RULING, 2026-12-30: "We could leave those windows blank until we figure out what they say. Or we could find the gaps in our alarms and fill them in which our best guess. The rest as recommended.")* The first part is P5; the rest is P1 to P4 and P6.

| # | Question | Recommendation | Why |
|---|---|---|---|
| P1 | How is the console shown? | **Drawn flat: six panels side by side**, in the order the operator sees them. A wide screen shows the two center panels together; a phone shows one. A strip along the top always shows all six | The real console is a U. A photo or 3D room cannot be read on a phone, and the photos are other people's work (§28) |
| P2 | Which look? | **1965:** alarm strip fitted, no tape, pencil or tags. **No blank plates: each gets what it most likely held** (3.3a) | Matches the ruled year (E 1). Changed 2026-12-30: *"Don't leave the panels blank try to infer what they may have been"* |
| P3 | Port and starboard are swapped on the ship: starboard is on the operator's **left**. Keep it? | **Keep it**, and print PORT and STBD large | It is right: the operator faces aft (§26.1). Learning view adds a small ship outline showing which way he faces |
| P4 | Jobs done away from the console (hand valves, breakers, the hidden fan)? | **A phone: "Call the Outside Man".** He goes, takes time, and reports back | The ship really worked so. It keeps controls off the console that were never there, and no switch is dead (E 3.2) |
| P5 | Alarm windows 1 to 39 and 41 could not be read | **Settled: all are read** (6.2a), so no guess is needed | Ruled as "best guess" and done that way first. Full-size photos then gave the real words |
| P6 | Windows for things version 1 does not model (elevators, sewage, steering gear) | **Draw them. They light in the lamp test and never otherwise**, and the hover text says so | A window is not a switch, so the "no dead switches" rule is kept. The full board is part of the ship |
| P7 | *(OWNER RULING, 2026-12-30: "I agree")* Real controls whose system version 1 does not have (waste gas, steering gear), and buttons whose label nobody can read | **Draw them under a clear cover marked "not simulated".** They cannot be pressed; the hover text says why | Keeps the whole console on view with no dead switch and no blank |
| P8 | The two wells on the desk of panel 3 *(OWNER RULING, 2026-12-30: "Add the display")* | **A working data display in both wells** (3.3b). Replaces the empty wells ruled earlier the same day | Record §48: photos in service show it fitted. What it read is our inference |
| P9 | The 1966 main feed pumps (same ruling) | **A setup option.** At start: the original pumps, started by phone. With the option: the start buttons work, and the two status windows and LIGHT TEST are drawn | §46. Capacity of the new pumps is not known: keep 650 gpm [estimate] |

### 1.1 Four boards, one plant

*(OWNER RULING, 2026-12-30: "I was thinking the first version is as realistic as we can make it.")* The player picks one and may switch at any time; nothing resets.

| Order | Board | What it is |
|---|---|---|
| - | **Cutaway** | the drawing you play on, like the SLS-100 (`NSS_CUTAWAY_SPEC.md`, approved). In the list with the others *(OWNER, 2026-12-30: "the cutaway is on the list of control panels that plays like the sls-100")* |
| 1 | **Original** | this spec: as real as the sources allow. Built first |
| 2 | **Condensed** | same style, simpler and smaller. Designed after the original has been played, from what players really use |
| 3 | **Modern** | a later screen-based control room (HMI) for the same plant, with a few modern features |

- All four send the same commands and read the same instruments, so **no plant logic may live in a board.** That is what makes 2 and 3 cheap.
- **Proposed for the modern board, not ruled:** features that only show (trends, alarm order, computed margins) come with the board. Features that act (automatic control the ship did not have) are a setup option, "modernized plant", so the 1965 ship stays the 1965 ship.
- Which opens first is ruled for two of them: Learning the cutaway, Industry the original (cutaway spec C2).

---

## 2. Rules

1. **The panel shows readings, never truth** (HR1, HR4). The truth overlay is a separate switch, off at start, and draws beside the gauge in its own color.
2. **Commands go through the simulation service** (HR5). A switch shows where the player put it. A lamp shows what the plant did. They may disagree, and that is how a failure is found.
3. **No dead controls** (E 3.2). A control appears in the build step in which its system works. Until then it sits under the cover of P7. Every "cover, P7" below means this.
4. **Every gauge is `pneumatic` or `electric`** (E 9). Losing control air drops every pneumatic gauge to the bottom of its scale. §30.4 says the gauges were "largely pneumatic"; which ones is now mostly sourced (record §40), marked in section 5.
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
| **3 Left center** | mimic: starboard boiler (left), reactor and pressurizer, port boiler (right), four pumps, four gate valves; nuclear meters, Scram, Start-Run | data display (3.3b), rate meters, rod controls, Fast Insertion | **reactor operator** |
| **4 Right center** | mimic: turbines, condenser, feed train | telegraph, throttles, astern guard; **secondary system controls** (Figure 13): steam stops, feed regulators, steam dump [the group is sourced, these three in it derived] | **watch officer** |
| **5 Right corner** | mimic: electrical buses; row of tank level gauges | circulating water, drains, lubricating oil, diesel starting air, instrument air; service pumps, air compressors, evaporators | watch officer |
| **6 Right wing** | startup recorder; emergency cooling lamps; ventilation; waste gas | emergency cooling button; waste gas vents; stack blower; acknowledge and test | - |

**Alarm strip** runs over all six in two rows: odd numbers above, even below (§23.2). **154 windows in eleven blocks.** 151 to 154 are at the far left, ahead of 1.

| Panel | Blocks | Windows |
|---|---|---|
| 1 | 9 wide | 151, 153 over 152, 154, then 1 to 14 |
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

Each dial: **"Rod travel, inches", 0 to about 70, a number every 5 [estimate]** §34. Travel is 58 in, so a full-out rod stops well short of the end. Three lamps: amber **In**, blue **Out**, red **Disengage** (§34, §17.2).
**Red plates CH 1 to CH 10 around the pattern show where the neutron detectors sit** (§34.3): a real teaching aid. Draw them. Nine of the ten places are known, one of those by an unread plate (3 or 5); the tenth is a guess.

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
| Three round dials, stacked, at each side edge | two round dials, and a tall gauge on the loop line | **All of them** [sourced] §41.1: cold leg temperature on top, two pump currents below, loop flow on its own line |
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
| Pressurizer; gauge with four pointers; ten lamps below it in two rows | 29, 43; 29, 39; 29, 47 | level, pressure (wide), pressure (narrow), temperature [sourced] §34; heater banks 5 to 1, left to right, **white above, colored below (banks 1 and 2 green, 3 to 5 amber [sourced] SOP 1101), each with its own pressure printed** (4.2) |
| Twin gauge left of the pressurizer | 23, 46 | **reactor outlet pressure; pressurizer outlet temperature**, that is, the surge line [sourced] §34. The shield tank gauge is right of the reactor, low down, as §28.3 says |
| Reactor, red block with a framed window in it | 27, 67 | the window is a **Westronics chart recorder, two pens, 0 to 150 megawatts** [sourced] §34 |
| Loop flow, starboard and port, tall | 6, 67; 50, 67 | |
| Pump currents, starboard and port, round, 2 each | 2.5, 74 and 82; 53, 74 and 82 | |
| Pumps, two for each loop, **STOP, HALF and FULL push buttons** each, white, amber, green [sourced] §41.1 | 10 and 45, at 72 and 80 | |
| Gate valves, four, three lamps or buttons each | 18, 60; 36, 60; 18, 78; 39, 78 | hot leg above, cold leg below |
| Pistol switches, 2 | 5, 92; 8, 92 | **T average selector**, with the T average reset button under it; **channels 1 and 2 counting rate**, two lamps above (the high voltage switch [estimate]) |
| Counting meters, 3; lamps above (2, 3, 4), buttons below | 13, 19, 24 at 93 | channels 1 and 2; 3 and 4; 5 to 7 |
| **Scram**, then **Start-Run** | 28, 94; 31, 92 | numbered on the sheet |
| Power meters, 3 | 46, 51, 55 at 94 | channels 8, 9, 10 |
| Large round gauge; small meter with two lamps beside it | 64, 29; 70, 28 | main steam pressure; **steam dump valve position** [sourced] |
| Turbines, high and low pressure; tall gauges | 86, 31 and 85, 36; 87, 24 and 92, 27 | **gland seal pressure** [sourced] §45; high pressure turbine exhaust [derived] |
| Main condenser, two tall gauges in it | 84, 45 | left, vacuum [derived]; right, hotwell level [estimate] (§45) |
| Feed pumps, 3, a pair of buttons each (on the main two, the start button gets the cover of P7: no remote start in 1965, §46); the status windows and LIGHT TEST button there today belong to the 1966 pumps [sourced] §46: leave them off unless the option of P9 is chosen | 69, at 60, 69, 78 | two main, one port |
| Deaerator, twin gauge | 80, 67 | level and pressure [sourced] §45 |
| Five more tall gauges (§45) | 93, 52; 75, 60; 62, 77; 82, 77; 94, 77 | condensate pump pressure [derived]; **deaerator outlet temperature**; port feed pump pressure; low pressure heater drain pump pressure; condensate line before the low pressure heater, pressure [estimate] |
| **Telegraph** lever, with a round selector at each side; **shaft speed** | 78; 69 and 86; 95, all at 92 | left, **station in control**; right, **transmitter**, who sends the orders [sourced] §45.1 |
| Left of the telegraph: turning gear lamp (lit while the Outside Man has the turning gear on); two steering gear motor lamps; GENERAL ALARM | about 63, 83 to 90 [estimate] | [sourced] §45.1. Steering lamps and general alarm: cover, P7 |
| Main feed temperature and pressure, twin gauge | about 62, 60 [estimate], on the line after the high pressure heater | [sourced] §45 |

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
| Four round dials under the main bus; two more between them | 33, 48, 71, 85 at 73; 40 and 77, 67. **Generator 1, diesel 1, diesel 2, generator 2** [sourced] §44.2; the two between are bus volts and shore amperes [derived] from their selector switches |
| Take-home motor: two feed lamps and a clutch lamp | between the diesels [sourced] §44.2 |
| Three switches: bus voltmeter 1 or 2; **diesel emergency start and synchronize**; shore ammeter | 40, 60, 77 at 84 |
| Ten tall gauges, one to three pointers each; names and scales in §44.2 | 29 to 97, 94 |
| Three columns: **eleven containment isolation valves, two lamps each** (CW-201V, 202V, 203V, 205V to 210V, PP-57V, SA-45V); six pairs of buttons below, sea water and condensate pumps (§44.2) | 3 to 25, 70 to 98 |

**Under those lamps, button pairs** (§44.2): main scoop injection valve, main circulating water overboard valve, main circulating pump, condensate pumps 1 and 2, and one not read (P7).
**Desk, panel 5:** two hand and automatic stations, three single-strip stations, two drum level selectors (which level instrument each boiler uses), five pistol switches, and about 24 pairs of buttons or lamps.
**Panel 6** [sourced] §44.3**:** **startup recorder** (channels 1 to 5), 8 to 70 across, 30 to 55 down; at its right five ventilation valves, lamps and buttons (the NORMAL / RECIRCULATE mode beside them came in 1966: leave it off, P2); below them **seven emergency cooling lamps**, DK-4V, 32V, 20V, 19V, 21V, P1, P2; exhaust fan selector; a blank plate under the recorder, as wide as it: **second recorder** (3.3a). Desk: eight labeled pairs of buttons and more without labels. The emergency cooling button is here (sheet note F); **which one it is cannot be told.**
**Panel 1:** 21 dials in rows of 3, 5, 5, 5, 3, each with **three** lamps above: In, Out, Disengage (§34). Desk: 21 pistol switches **in rows of 6, 5, 5, 5**, and one button.
**Desk, panel 3** [sourced] record §36, read from photos up to 11,000 pixels wide. Left to right:
- **Back row:** PRESSURIZER TEMP. switch; PRESSURE selector No. 1 / No. 2; three rate meters, -0.4 to 4 decades per minute: channels 1 and 2, 3 and 4, 5 to 7, with their lamps and buttons.
- **Middle:** PRESSURIZER LEVEL SELECTOR 1 / 2; REACTOR PRESS. SELECT No. 1 / No. 2; the single rod dial with a lamp; **FAST INSERT** (red collar); the five group dials, A to E, a lamp each.
- **Front:** pump **current selectors** P4 and P3 (not pump switches, §41.1); the 22-place rod dial selector; ROD CONTROL; ROD CONTROL; GROUP SELECTION; current selectors P2 and P1.
- **Right end:** ANNUNCIATOR ACKNOWLEDGE and TEST, and LAMP TEST below them [sourced] §45.1.
- Two blank plates at the back: **the data display** (3.3b, P8).

**Desk, panel 4, left half, one framed plate** [sourced] §36, §45.1: STEERING GEAR VALVE POSITIONER MASTER SWITCH; lamps and buttons of the two steering gear motors; the two throttle levers, **ASTERN behind, AHEAD in front**, each with a CLOSE and an OPEN lamp; a CLOSE button and a **FAST CLOSE / NORMAL** knob on each side; two THROTTLE OPERATION meters, AHEAD VALVE at the left and ASTERN VALVE at the right; **FAST INSERTION OR SCRAM THROTTLE VALVE RESET** button; lamps for ahead valve position and astern valve position; ASTERN GUARDIAN VALVE, open and close, with lamps.
**Desk, panel 4, right half:** four hand and automatic stations and one more gauge with two strips.

### 3.3a What the blank plates held

**Ruled 2026-12-30: no blanks, infer them.** Hover text on each says "Our best inference: this gauge was gone when the photos were taken." If a paper or photo shows the real one, it wins. **A 1964 photo (record §36) shows all five dials around the reactor in place,** too small to read, and the two desk plates as empty wells. **The ship's own drawing names them** (record §41.1), so the seven dials are now [sourced]; the hover text is only for the plates still marked fair or weak.

| Plate | Build | How sure | Why |
|---|---|---|---|
| Panel 3, inner dial at each side of the reactor | **Average coolant temperature, starboard and port,** each with a green lamp | **[sourced] §41.1** | - |
| Panel 3, dial under the reactor | **Plant average coolant temperature,** with a green lamp | **[sourced] §41.1** | - |
| Panel 3, outer dial at each side of the reactor | **Coolant temperature difference,** hot less cold, starboard and port | **[sourced] §41.1** | corrects our guess of cold leg; piped to both legs |
| Panel 3, dial at each side of the pressurizer | **Reactor outlet temperature,** starboard and port | **[sourced] §41.1** | - |
| Panel 3, top of the stack at each outer edge | **Primary loop temperature** (cold leg), starboard and port | **[sourced] §41.1** | gone without a plate today; there in the 1960 photo |
| Panel 3, square plate right of the pressurizer, no pipe | **Nothing: bare panel** | photo §48 | two photos taken in service show no gauge there. Relief line temperature goes to the data display (3.3b) |
| Panel 3, window in the reactor | **not a blank:** chart recorder, reactor power, 0 to 150 megawatts, two pens | **read** | scale plate (§34). Which two signals is not known: nuclear power and heat balance power [estimate] |
| Panel 3 desk, large and small plate | **data display** (3.3b, P8) | photo §48 that it was there; its readings are inferred | empty in the 1964 photo (§36), fitted in three others |
| Panel 5, large disc | **ship's clock,** showing plant time and the speed-up | good | a photo in service (§48) shows the lower half of a round, light dial with hour marks and a hand |
| Panel 6, plate under the recorder | **Nothing: bare panel** | photo §48 | a photo in service shows only the startup recorder. Our guess of a second recorder was wrong for that date |

- **Lamp at an average temperature meter:** lit when the T average selector has chosen it, so exactly one is lit [derived].
- **Hot minus cold** has its own dials (above).
- **Scales** [estimate]: average 450 to 550 °F, outlet and loop 0 to 600 °F, difference 0 to 50 °F.
- **Waste gas** on panel 6 is not a blank plate: its controls are real, its system is not in the engine. Cover, P7.

### 3.3b The data display (P8)

**Known** (record §48, §27): dark windows, a round knob or lamp, small lamps and rows of keys. The 1964 console drawing calls it "Digital display; engineroom data" and shows four figures, 1725. **All else here is [estimate],** and the hover text says so.

| Part | Does |
|---|---|
| Large well, left window | number and name of the chosen reading |
| Large well, right window | its value, four figures, and the unit |
| Knob | steps through the list |
| Keys, one per group | jump to the group: reactor, seals and purification, containment, steam and feed |
| Small well, two small windows with a key each | the key holds the reading now shown, so two can be watched while a third is looked up |

- **What it lists:** every reading in the engine that has no gauge on the six panels, among them letdown temperature after the coolers, seal water temperature, cooling water temperature, dome and lower containment temperature, drain well levels, relief line temperature. First in the list: reactor outlet pressure and average temperature, which have gauges too, as the drawing's 1725 suggests.
- **It reads instruments, never the truth.** A failed instrument shows its failed value here as on a gauge.
- **It only shows.** No alarm, trip or control uses it, and choosing a reading sends no command to the engine.
- **It goes dark** when the electric instruments lose power.
- **At start:** reactor outlet pressure in the large well, the two small windows empty.
- **Learning view:** the full name and one line on what the reading tells you.
- **Phone:** one card with the three values; tap to choose from the list.
- **Build:** step 2, with the other gauges.

### 3.4 Phone screens and small windows

One panel at a time, swipe between them. The alarm strip folds to a count and the newest three. **Scram is always on screen**, on every panel.

---

## 4. Controls

"Step" is the engine build step (E 12) in which the control first works. **Engine step 1 has no panel:** it has no instruments, protection or real steam plant, only a bench page. By-hand positions work from step 2, and so do automatic **starts and trips** (diesels, standby pumps, isolation). **Every automatic controller works from step 3**. **New** marks a command the engine spec's list (E 8) does not have yet; section 9 collects them.

### 4.1 Reactor, panels 1 to 3

| Control | Positions | Command | What the player must see | Step |
|---|---|---|---|---|
| **Scram** | push, red collar | `scram` | window 68; 21 Disengage lamps at once; In lamps as rods bottom; Disengage out as carriages arrive, about 4 min | 2 |
| **Scram reset** | push; the ship had one [sourced] Reactor Systems Tests PDF p 51, on the nuclear instrumentation; which cabinet is not said. Put it in the instrument and safety cabinets, port side [estimate] | **new** `scram_reset` | window 68 can clear; refused while a trip is still in, and the panel log says which | 2 |
| Bridge order to scram | red lamp | from the scenario | the bridge asks, the operator acts. Nothing moves by itself | 2 |
| **Fast Insertion** | push, red collar | `fast_insert` | window 70; all rods drive in together, full travel about 4 min. The operator can stop it (§13.6), **new** `fast_insert_stop`; which control did it is not known | 2 |
| **Start-Run** | pistol switch, red and blue lamps | `mode_switch` | with no pump at full speed, going to RUN scrams (E 6). The card beside it says, in short: to Start: switch to Start, then pumps to half; to Run: pumps to full, then switch to Run | 2 |
| **Rod control**, two handles, both labeled ROD CONTROL, a pair of lamps above each | right handle: **IN at the left, OUT at the right** [sourced §36]; springs to center [estimate]. Left handle: **one rod at a time**, the rod picked on the 22-place selector [estimate]: the licence says the desk could move single rods in START and not in RUN (Table 2). Its worn plate is not read | `set_rod_group`; `set_rod` for the left one [estimate] | dials move at the chosen speed. In RUN the left handle does nothing, and the panel log says why | 2 |
| **Group selection** | third pistol switch, right of the two; positions not read | `set_rod_group` | which group the handle moves | 2 |
| Single / group; group sequence; group cut-out | single, group; order of groups; in, out | `set_rod_group`, `set_rod`, **new** `rod_sequence`, `rod_lockout` | five group dials with lamps, A to E, on the desk | 2 |
| Rod speed | 5 to 15 in/min; positions and place not known. Draw a small knob between the two handles [estimate] | `rod_speed` | | 2 |
| Rod switches, 21 | in / off / out [estimate]; can lock a rod out | `set_rod`, `rod_lockout` | a rod more than 1/2 in off its group shows on the dial | 2 |
| **Rod dial selector** | round knob, 22 places: OFF, A1 to A4, B1 to B4, C1 to C4, D1 to D4, E1 to E4, X | **new** `rod_dial_select` | the single dial above it, 0 to 70 in with one lamp, shows the chosen rod [derived] | 2 |
| Manual / Auto | amber, green (inferred, §28.3) | **new** `rod_mode` | Auto is the "design intent" option, off at start (E 1) | 3 |
| Average temperature selector | starboard, plant, port | `tavg_select` | the green lamp moves to the chosen dial of the three, and control uses that one | 2 |
| Average temperature reset | push | none yet | what it reset is not known. **Not built** until it is | - |
| Channel buttons | one for each channel, below its meter; a lamp for each above | **new** `channel_select` | the meter shows that channel, not the higher of the group | 2 |
| Channels 1, 2 high voltage | on, off | `channel_hv` | meter falls to zero. Off by hand between 10 and 100 counts on 3 and 4 (§17.1) | 2 |
| Outlet temperature logic, cabinet A | coincidence, single | `hi_temp_logic` | | 2 |

### 4.2 Primary system, panels 2 and 3

| Control | Positions | Command | What the player must see | Step |
|---|---|---|---|---|
| Pumps P1 to P4 | **on the mimic beside each pump: STOP, HALF, FULL push buttons** [sourced] §41.1 | `pump` | current, loop flow; refused if the interlock is not met, **and the panel says which condition** (Learning) or shows no start (Industry) | 2 |
| Pump current selectors, 4 | desk, P4 and P3 at the left end of panel 3, P2 and P1 at its right: off, low, high speed windings. **They only choose what the pump's dial reads** | **new** `pump_meter_select` | wrong winding chosen: the dial reads zero with the pump running [estimate] | 2 |
| Gate valves, 4 | open, stop [sourced] §41.1, close | `gate_valve` | hot leg takes 1 min, cold leg 4; both lamps lit while it moves | 2 |
| Heater banks 1 to 5 | off, on, auto; bank 1 varies smoothly | `heater_bank` | a pair of lamps for each bank. **On / off, psig, printed at the lamps** [sourced]; which row is which [derived]: bank 1, 1745 / 1760; 2, 1705 / 1735; 3, 1695 / 1733; 4, 1685 / 1729; 5, 1675 / 1729 | 2 |
| Spray | hand, auto | `spray` | pressure falls; nothing with pumps off, unless emergency cooling feeds it through DK-25 (E 5.5) | 2 |
| Relief isolation PR-2V | open, shut | `relief_block` | | 2 |
| **Safety valve transfer PR-25V**, desk | PR-1V, PR-24V (right) [sourced] §44.1 | **new** `safety_select` | which safety is in service. Not to be swung hot unless forced | 2 |
| **Spray stop PE-2V**, two buttons; **spray valve transfer** | open, close; PE-1V or PE-3V [sourced] §41.2 | `valve {tag}`, **new** `spray_select` | the way out of a spray valve stuck open | 2 |
| **Primary makeup pump PD-P2**, desk [sourced] §44.1 (PD-31 calls it PD-P1) | stop, start | **new** `makeup_pump` | flow gauge 0 to 50 gpm; waste tank level falls. Needed on every cooldown | 2 |
| **Seal surge tank drain PD-32V**, desk | open, auto, closed [sourced] §40.2 | `valve {tag}` | tank level; waste tank level rises. By hand through a heatup | 2 |
| **Seal return SL-8V** | open, close; place not read [estimate: panel 2 desk] | `valve {tag}` | seal return flow; it also shuts itself (E 6) | 2 |
| **Containment cooling fans, 2**, desk, three buttons each [sourced] §44.1 | stop, start, and one not read | **new** `containment_fan` | containment temperature | 2 |
| **Resin bed and filter valves**, on the mimic [sourced] §44.1 | open, close | `valve {tag}` | purification flow and pressure drop | 2 |
| Desurger heaters, 3 | on, off | none | cover, P7: no model behind them. EOP 5 B8 shuts them off | - |
| PRESSURIZER LEVEL SELECTOR; PRESSURE selector; REACTOR PRESS. SELECT | No. 1, No. 2, each | **new** `pzr_level_select`, `pressure_select`, `reactor_pressure_select` | which transmitter the gauge and controller read | 2 |
| PRESSURIZER TEMP. switch | not read | none | cover, P7: only one temperature channel is known (§40.1) | - |
| Primary makeup, other route, SL-6V | station: hand only [estimate] | **new** `makeup_alt` | used when the port loop is lost, with SL-121V shut (§17.4) | 2 |
| Purification temperature CW-39V | station: hand, auto | **new** `purif_temp` | purification temperature | 2 |
| Relief valve PR-3V | station: hand, auto | **new** `relief_valve` | relief line temperature (data display), pressure | 2 |
| Containment isolation: OPEN | push; place not read, panel 5 desk [estimate] | **new** `isolation_reset` | eleven pairs of lamps go from amber to green (§37.4); refused while the signal is in [estimate] | 2 |
| Isolation bypass, for a false signal | off, on; in the safety cabinets [estimate] | **new** `isolation_bypass` | "isolation system bypassed" lamps, panel 2 [sourced] §34.2 | 2 |
| Seal pressure valve SL-9V | hand, auto | **new** `seal_pressure` | seal to reactor pressure difference, 60 psi | 2 |
| Letdown | flow setting | `letdown` | 20 gpm normal | 2 |
| Charge pumps, 3; booster pumps, 2 | off, half [estimate], full; off, on | `charge_pump`, **new** `booster_pump` | seal flow, surge tank level. EOP 4 stops all of them, charge first | 2 |
| Letdown isolation PP-1V to 4V; sampling SA-1V, 4V | close, open | **new** `valve {tag}` | lamps | 2 |
| Makeup | hand, auto at 27 in | `makeup` | | 2 |
| Cooling valve CW-29V; cooling pumps | hand, auto; on, off | `cw_pump`, **new** `cw_valve` | pump cooling flow. **Losing it starts the pump clock:** 15 min at full speed, 30 at half; the card also shows 4 and 20 for Westinghouse | 2 |
| Emergency cooling | push, panel 6; **stop is a phone job** | `emergency_cooling` | actuator lights go from white to green (§17.6). Then run from the bridge deck panel, by phone | 2 |

### 4.3 Steam, ship and electrical, panels 4 and 5

| Control | Positions | Command | What the player must see | Step |
|---|---|---|---|---|
| Telegraph | Finished With Engine, Stand By, Stop, Slow, Half, Full, ahead and astern. **No Dead Slow** | **new** `telegraph_answer` | bell until answered [estimate]. Two dark red lamps, **THROTTLE WRONG DIRECTION**, when lever and order disagree (§25.3) | 2 |
| Station selectors, 2 | left: main control console, local throttle, others not read; right: which station sends the orders, navigating bridge or stern docking bridge [sourced] press kit PDF p 34 | **new** `station_select` | | 3 |
| Throttles, 2 levers | **ahead in front, astern behind** | `throttle` | full travel 27 s ahead, 19 s astern; the other must be shut first | 2 |
| **Throttle reset after a scram or fast insertion** | push | **new** `throttle_reset` | the throttle will not open until pressed [derived from the label: a scram or fast insertion shuts it] | 2 |
| Throttle fast close, 2 | normal, fast close; a CLOSE button beside each | `throttle_emergency` | valve shuts at the emergency rate, 9 s [estimate] | 2 |
| Main scoop injection, overboard valve; main circulating pump; condensate pumps 1, 2 | open, close; stop, start | `valve {tag}`, **new** `circ_pump`, `condensate_pump` | vacuum, condensate pressure | 2 |
| Drum level transfer, 2 | SEA, PORT, STBD [sourced] §44.2 | **new** `drum_level_select` | which level instrument that boiler uses | 2 |
| Bus voltmeter 1 or 2; shore ammeter | switches | panel only: they pick a published reading | the dial | 2 |
| Diesel emergency start and synchronize | NORMAL, START [sourced] §44.2 | `diesel`, both at once | both on line in 10 s | 2 |
| Take-home motor | off, from diesel 1, from diesel 2. By phone: the console has lamps only | **new** `take_home` | two feed lamps, clutch lamp; 8.2 knots at 38 rpm | 2 |
| Ventilation valves, 5; exhaust fan selector | open, close; P1 runs, P2 runs, both | `valve {tag}`, **new** `exhaust_fan` | window 144 | 2 |
| Pressurizer vent WL-1V, panel 6 [sourced] §41.4 | open, close | `valve {tag}` | vent flow gauge | 2 |
| Astern guard valve | open, shut | `astern_guard` | opens before astern steam | 2 |
| Steam stops, port and starboard | open, close | `steam_stop` | shut in 0.5 s | 2 |
| Steam dump | hand; opens in 16 s | `dump` | | 2 |
| Feed regulators, 2 | hand, auto | `feed_valve` | **the main hand skill:** level and the two flows side by side | 2 |
| Feed pumps: 2 main, 1 port | port: stop, start. **Main: stop only [estimate]; the start is a phone job,** because the original pumps had no remote start [sourced] §46; with the 1966 option (P9) the start button works. In step 2 a running main pump holds its speed by itself: discharge pressure a fixed 100 psi over the boilers [estimate]; the speed controller of step 3 replaces that | `feed_pump` | both main pumps are needed at 80 MW | 2 |
| Generator, bus tie and shore breakers | trip, close | `tg_breaker`, `valve {tag}` for the tie, `shore_power` | mimic lights: white, generator running; blue, breaker closed (§17.6) | 2 |
| Drop loads that are not vital | trip; place not read [estimate: panel 5 desk] | **new** `shed_load` | window 143, bus amperes | 2 |
| Blowdown; feed stops; chemical feed | open, close | `valve {tag}` | all three are shut when a loop is lost (§17.4) | 2 |
| Diesels, 3 | stop, auto, start | `diesel` | on line in 10 s | 2 |
| Service pumps, air compressors, evaporators | off, on, auto | **new** `service_pump`, `air_compressor`, `evaporator` | only those that change something a player can see | 2 |

### 4.4 Alarms and lamps

| Control | Command | Step |
|---|---|---|
| Acknowledge, silence, reset | **new** `alarm_ack`, `alarm_silence`, `alarm_reset` | 2 |
| Lamp test: **one button on each of the six panels**, for that panel's lamps [sourced] press kit PDF p 35 | panel only | 2 |

### 4.5 The phone: jobs the Outside Man does

Each job has a walking time [estimate, 1 to 5 minutes], and he can report wrongly only if a scenario says so.

| Job | Why it matters | Source |
|---|---|---|
| Check or restart fan A-105-1 | about an hour after it stops, the rod drive oil motors trip | §27.4 |
| Hand transfer of board B-109-2 | that fan waits for it (manual is inferred, §27.3) | §27.3 |
| Start a main feed pump | takes minutes, so losing one at 80 MW means a small power cut: the other carries about 79 MW | §46 |
| Turning gear (jacking gear) on or off | used in startup and after shutdown [sourced] §13.2, §12.5; shaft stopped and throttles shut first [estimate] | §13.2, §12.5 |
| Put the take-home motor on, **shaft stopped first** (press kit PDF p 28): open the turbine side, close the clutch, feed it from a diesel | the way home with the reactor down | §44.2 for the feeds and clutch; the steps are [estimate] |
| Jack a feed regulator open, then throttle the hand valve | feeding with no control air | §20.4 |
| Cross connect service air, NI-8V | **always possible.** EOP 4 (air lost): for repairs only, not with the reactor running. EOP 5 (cooling water lost): done first, **before the scram**, because the operator must then stop the compressors, which have lost their cooling | §20.4, EOP 5 B1 |
| Start the third rod drive oil unit | it is switched in by hand | §26.9 |
| Emergency switchboard: preferred side | which main switchboard feeds the vital boards first | §43.2 |
| Move radiation channels 10 and 11 between their three points | a leak at a point nobody samples goes unseen | §30.1 |
| Run emergency cooling from the bridge deck panel: DK-20V, makeup pump DK-P3 (31 gallons an hour), **stop** | the console only starts it | §17.6, EOP 3 C9 |
| **Look for the leak or fault at {place}; isolate {unit}; mend {unit}** | the ship's answer to most failures. Times in E 10 | EOP 1, 3 to 6; most EFPs |
| Set hand valve {tag} to a position (these are throttled, not just opened): SL-60V, SL-57V, PP-43V bypass, CW-31V, CW-140V, pump jacket valves CW-49V to 66V | the way round a failed regulator | EFP PP, SL, CW; EOP 5 |
| Makeup by filter backflush, PP-49V and 50V | 30 gpm in a leak | §17.5 |
| Auxiliary boiler on or off | ship's steam and vacuum with the reactor down | SOP 1101; EOP 1, 3 to 6 |
| Raise steam: warm the lines, air ejector and vacuum, reducing stations, heat the deaerator | from cold to in port | SOP 1101, Reactor Start-up 6 |
| Start or stop turbine generator 1 or 2 | needs vacuum, 250 psig and a warm deaerator | SOP 1101; 1961 chapter |
| Warm the main engine | before the first bell | §13.2; SOP 1101 step 9 |
| **Move a single rod in RUN**, from the rod control panel | the desk is blocked in RUN; the left handle refuses it, and so do the 21 switches [estimate]. **Other reading:** the licence's "rod control panel" is the left wing itself; then the 21 switches work in RUN and this job is not needed | licence Table 2; by phone is [estimate], E 6 |
| Rod drive jobs: open a rod's motor breaker, isolate its oil channel | a stuck or drifting rod | EFP CRD A, F |
| Inert the containment | before 400 °F; he reports oxygen % | SOP 1101 step 25 |
| Technician sets a test signal | the checks before startup: loop cold leg 75 °F off, level under 6 in | SOP 1101, 8f and warmup 1b |
| Report: valve lineup, chemist's results, oxygen | he answers "normal" unless a scenario says otherwise | SOP 1101 |
| Boric acid injection | about 5 hours | §26.7 |
| Purge containment; stand by the purge valves | at least 1 hour before entry | §30.3 |

---

## 5. Gauges

"Kind" is pneumatic (P) or electric (E); Kinds marked * follow from §20.4: their alarms go false when air is lost. Record §40 has the ship's own diagrams: **gauges on air, recorders and most safety switches electric.** The rest are [estimate]. Lags are the engine's (E 9).

| Gauge | Scale | Kind | Panel | Step |
|---|---|---|---|---|
| Channels 1 and 2, higher of | 1 to 1e5 counts per second, logarithmic | E | 3 | 2 |
| Channels 3 and 4, higher of | same | E | 3 | 2 |
| Startup rate, one below each counting meter | below 0 to 4 decades per minute | E | 3 | 2 |
| Channels 5 to 7, higher of | 1e-10 to 1e-4 A, logarithmic | E | 3 | 2 |
| Channels 8, 9, 10, one each | 0 to 150 % | E | 3 | 2 |
| Startup recorder, panel 6 | 0 to 10, two pens: red, channel 2 or 4; green, channel 1, 3 or 5 (§44.3). Decades of the channel chosen [estimate]. 5 min to the inch [sourced]. **Built:** each pen takes the lowest of its channels still on scale, 0 to 10 over that channel's range [estimate]; the paper of all three recorders keeps what the pens read for 45 min, and lines run straight on below the start of the watch | E | 6 | 2 |
| Average temperature: starboard, port, plant | three round dials (3.3a). 450 to 550 °F [estimate] | E | 3 | 2 |
| Reactor outlet; primary loop (cold leg); each side | four round dials (3.3a). 0 to 600 °F [estimate] | E | 3 | 2 |
| Coolant temperature difference, each loop | two round dials (3.3a). 0 to 50 °F [estimate]; about 25 at full power | E | 3 | 2 |
| Pressurizer pressure, two strips | wide 1,400 to 2,400; narrow 1,650 to 1,850 psig. The strips print 140 to 240 and 165 to 185 (§34) | P* | 3 | 2 |
| Pressurizer temperature | 0 to a little over 600 °F, numbers 0, 200, 400, 600. Alarm 51 at 650 must fit [estimate] | E | 3 | 2 |
| Reactor outlet pressure | 0 to 2,000 psig; prints 0 to 200. Windows 61 and 62 read an electric switch, not this gauge | P [sourced] | 3 | 2 |
| Pressurizer outlet (surge line) temperature | 68 to 650 °F | E | 3 | 2 |
| Reactor power recorder, in the reactor block | 0 to 150 MW, two pens | E | 3 | 2 |
| Pressurizer level | 0 to 75 in; a plate says **10 gallons per inch** | P* | 3 | 2 |
| Loop flow, 2 | 0 to 125 % (unit inferred) | P* | 3 | 2 |
| Pump current, 4 | **two scales on one dial** [sourced] HAER photo 138: black 0 to 600 A for full speed, red 0 to 150 A for half. Reads about 320 on the black at full, 40 on the red at half (6.3) | E | 3 | 2 |
| Boiler level, 2 | -15 to +15 in, zero in the middle | P* | 3 | 2 |
| Boiler pressure, 2 | 0 to 1,000 psig | P | 3 | 2 |
| Steam flow and feed flow, each boiler | **0 to 160 thousand lb/hr** [sourced] §34 | P | 3 | 2 |
| Total steam flow | **0 to 320 thousand lb/hr** [sourced] §34 | P* | 3 | 2 |
| Main steam pressure, large round | 0 to 1,000 psig | P | 4 | 2 |
| Shaft speed, with revolution counter | 120 astern to 120 ahead | E | 4 | 2 |
| Condensate pump pressure; condensate before the low pressure heater | not readable, build 0 to 200 psig [estimate]; 0 to 200, unit not read | P | 4 | 2 |
| Condenser hotwell level | not readable, build 0 to 40 in [estimate] | P | 4 | 2 |
| Steam dump valve position; throttle valve position, ahead and astern | 0 to 100 % [estimate] | E [estimate] | 4 | 2 |
| Pressurizer vent flow | not read, build 0 to 1 cubic foot per minute [estimate] (§41.4) | P [estimate] | 6 | 2 |
| Generators / diesels | 0 to 3,000 / 0 to 1,500 kW | E | 5 | 2 |
| Bus voltage / shore feeder | 0 to 600 V / 0 to 1,000 A | E | 5 | 2 |
| Filter pressure drop | 0 to 30 psi | P | 2 | 2 |
| Shield tank temperature; shield surge tank level | 0 to 200 °F; **0 to 120 in of water** (holds alarms 57 and 58) | P | 3 | 2 |
| Containment pressure, low and high | **0 to 15; 0 to 200 psig** (only the low range has an alarm) | P | 2 | 2 |
| Containment temperature, humidity | four places each, in the control room; place on the panel not found | P [sourced] | 2 [estimate] | 2 |
| Purification: flow; filter effluent flow | 0 to 60 gpm each | P* | 2 | 2 |
| Purification: pressure; temperature | 0 to 200 psig; 0 to 200 °F | P | 2 | 2 |
| Water conductivity, in and out | 0 to 50; 0 to 5 micromho per cm (unit inferred) | E | 2 | 2 |
| **Fixed readings**, no model behind them: water conductivity, humidity, gland seal pressure | normal value, falls with air if P | | | 2 |
| Flow from primary makeup pump PD-P2 | 0 to 50 gpm | P | 2 | 2 |
| Seal surge tank: level; pressure; temperature | **0 to about 70 in; 0 to 200 psig; 0 to 200 °F.** Holds alarms 40 and 55 | P*; P; P | 2 | 2 |
| Booster pump discharge | 0 to 150 psig | P* | 2 | 2 |
| Charge pump discharge | 0 to 2,000 psig; prints 0 to 200 [derived]: they must pump into the reactor | P | 2 | 2 |
| Seal water in | 0 to 75 gpm | P | 2 | 2 |
| Seal return, twin gauge | 0 to 175 gpm; 0 to 200 °F (labels hard to read) | P; P | 2 | 2 |
| Seal strainer pressure drop | 0 to 50 psi | P | 2 | 2 |
| Seal to reactor pressure difference | not found; must exist, it has an alarm | P* | 2 | 2 |
| Intermediate cooling: pressure; flow | 0 to 100 psig; 0 to 700 gpm (units inferred) | P*; P | 2 | 2 |
| Intermediate cooling: inlet; outlet temperature | 0 to 400; 0 to 200 °F | E | 2 | 2 |
| Effluent condensing tank: level; pressure; temperature | 0 to 40; 0 to 100 psig; 0 to 400 °F (tank name partly read). Alarms electric | P; P; P | 2 | 2 |
| Deaerator level; pressure | **0 to 120 in** (34 gal/in); **0 to 60 psig** [sourced] §45 | P*; P | 4 | 2 |
| Main feed temperature; pressure | **0 to 500 °F; 0 to 1,000 psig** [sourced] §45 | P [sourced] §40.1 | 4 | 2 |
| Deaerator outlet temperature | **0 to 500 °F** [sourced] §45 | P [sourced] §40.1 | 4 | 2 |
| Port feed pump; heater drain pump discharge | **0 to 1,500; 0 to 200 psig** [sourced] §45 | P | 4 | 2 |
| Gland seal pressure; high pressure turbine exhaust; condenser vacuum | not readable. Build 0 to 5 psig; 0 to 100 psig; 0 to 30 in of mercury [estimate] | P | 4 | 2 |
| Control air pressure | **0 to 150 psig** [sourced] §44.2 | P [sourced]; its low alarm is electric | 5 | 2 |
| Rod dials, 21, and group dials, 5 | 0 to about 70 in; group dials same look, not read | E | 1; 3 | 2 |
| Boiler level recorder, behind the console | as the gauge | **E** [sourced] | cabinet | 2 |
| Tank levels, a row | scales in §44.2 | P, except containment drain tank, diesel tanks and rod oil: E | 5 | 2, with waste tanks T2 and T3; the other waste and drain tanks 3 |

**Checked against the engine spec:**
- **Steam flow fits:** 307,400 lb/hr at 80 MW is 154 thousand per boiler, on a scale to 160. Just.
- **On one loop it does not fit well:** 140 thousand at 38 MW (E T12) is near the top. Real, and worth keeping.
- **The rate scram, 2.8, is well on the 4 decade scale.**
- **A Learning gauge the ship did not have:** none is added. The Learning view adds words, colored bands and the truth overlay.

**Readings with no gauge of their own** go to the data display (3.3b). The panel log keeps the alarms and events.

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

Numbers and set points [sourced] §23.2: **all 154 windows were read from full-size photos on 2026-12-30.** The date of the settings is not known; they are best read as late ship's settings. Windows 1 to 39 and 147 to 154 are in 6.2a.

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
| 75 | RADIATION MONITOR [estimate] | any channel in service over its limit (6.4); all 13 from step 3 | 2 |
| 72, 74, 77, 78 | accumulator gas low; oil level low; oil header lost; hydraulic supply | 2,900 psig; 10 in; 2,700; 2,900 psig | 2 |
| 79, 80 | rod motor hot; rod power low | 356 °F; 102 V | 2 |
| 81 / 82 | total steam flow high / low | 275,000 / 15,000 lb/hr | 2 |
| 84 to 96 | deaerator, lubricating oil, back pressure, generators, feed pumps | §23.2 | 2 |
| 57, 58 | shield tank level | 104 / 10 in | 2 |
| 103 to 107, 140 | diesels | §23.2 | 2 |
| 129, 130 | control air low; diesel starting air low | 70; 150 psig | 2 |
| 137, 139 | generator vacuum low | 25 in | 2 |
| 138, 146 | containment water | 8 ft 6 in; 3.5 in | 2 |
| 141, 142, 143 | vital bus abnormal; battery feeding; loads dumped | - | 2 |
| 144 | reactor space exhaust fan | -6.5 in of water | 2 |
| 124 to 127 | waste tanks T2 and T3 | §23.2 | 2 |
| 120 to 123, 128 | other waste and drain tanks | §23.2 | 3 |
| 119 | both upper void fans off, RS-P3 and RS-P4 | status | 2 |

**Window 84,** abnormal deaerator level, has both sides on its tag: high 108 in, low 80 in. EOP 4 and EOP 3 need the low side.
**No number on the tag:** 10, 73, 108, 153. 10 gets 130 °F [estimate]; the others stay dark until one is found.
**Not in the engine yet:** lubricating oil, rod motor temperature, reactor space fan. Section 9.
**Not decided yet,** drawn and dark until then. Step 2, with seals, evaporators, feed water and rod oil: 71, 76, 99 to 102, 108. No step: 67.
**Drawn, lamp test only (P6):** 83, 97, 98, 109 to 118, 131 to 136, 145. 
**Window 75: RADIATION MONITOR** [estimate]. Today's label is a museum joke (§23.2). The ship had one window for all 13 channels (§41.5) and its place is not known; the ruling is to infer, not to leave blanks. Hover text says it is our inference.

### 6.2a Windows 1 to 39 and 147 to 154

**Read, not guessed** [sourced] §23.2. This replaces the best guesses made under P5. Those had 38 of the ship's alarms, many in the wrong place, and four windows at the far left that turned out to be 151 to 154.

| Window | Alarm | Set | Step |
|---|---|---|---|
| 1 to 4 | low cooling water flow, primary pumps P4, P3, P2, P1 | 25 gpm | 2 |
| 5 / 6 | intermediate cooling surge tank level high / low | 19 / 1 in | 2 |
| 7 / 8 | intermediate cooling pressure high / low | 60 / 25 psig | 2 |
| 9 / 15 | intermediate cooling temperature high: cooler outlet / cooler inlet | 100 / 200 °F | 2 |
| 10 | seal surge tank temperature high | 130 °F [estimate] | 2 |
| 11 / 12 | seal surge tank level high / low | 55 / 40 in | 2 |
| 13 | seal surge tank pressure high | 50 psig | 2 |
| 14 | seal booster pump discharge pressure low | 50 psig | 2 |
| 16, 17, 18, 38 | high hydrogen: secondary shielding, containment cooling duct, ventilating duct, hydrogen room | 1 % | lamp test |
| 19 / 20 | letdown flow high / low | 25 / 10 gpm | 2 |
| 21 | detector high voltage low | lost supply only [estimate] | 2 |
| 22 | **containment pressure high** | 3 psig | 2 |
| 23 / 24 | letdown temperature / pressure high | 130 °F / 90 psig | 2 |
| 25, 26, 27 | sampling conductivity; purification conductivity; sampling pressure | 15; 2 micromho; 90 psig | lamp test |
| 28 | purification filter pressure difference high | 25 psi | 2 |
| 29 / 30 | effluent condensing tank level high / low | 35 / 24 in | 2 |
| 31 | effluent condensing tank pressure high | 45 psig | 2 |
| 32 | **seal booster pumps cut off** | 5 in, surge tank level [derived] | 2 |
| 33, 34 | loop temperature low, starboard, port | 450 °F | 2 |
| 35 | seal strainer pressure difference high | 25 psi | 2 |
| 36 | SPARE | - | lamp test |
| 37 | seal supply over primary pressure, low | 20 psi | 2 |
| 39 | flow **into** rod seals high | normal + 10 gpm | 2 |
| 40 | flow **out of** rod seals high | normal + 5 gpm | 2 |
| 147 | carbon filter at critical temperature | 150 °F | lamp test |
| 148 | no words. Perhaps reactor compartment vacuum: the licence asks for that alarm at 0.1 in of water (PDF p 36) [estimate] | 0.27 in of water | lamp test |
| 149 | high chloride, secondary system | 0.1 ppm | lamp test |
| 150 | reactor space filters, pressure difference high | 8.5 in of water | lamp test |
| 151 | control system power supply bypass | status | 2 |
| 152 | reactor space, A deck, temperature high | 115 °F | lamp test |
| 153 | desurger temperature | no number | lamp test |
| 154 | 2CB10 "F" bus failure: rod power lost, all rods drop | status | 2 |

- **33 and 34:** the lettering has faded; §17.7 names the alarms and PS-09 Figure II gives 450 °F (record §37). **A steam line break may not reach 450:** from 495.7 °F it drops about 15 °F in 15 s. Lit whenever the loop is cold.
- **39 reads high, not low.** A broken seal takes more water, so this is a leak alarm.
- **Letdown alarm 19 at 25 gpm** lights during a heatup, when letdown may run to 45 (§19.1). Expected.
- **Alarms with no window** go to the panel log: containment dome temperature (150 °F), air lock open, seal return flow, high startup rate, low count rate, rod out of line, high reactor power, rod on the bottom, rod withdrawal blocked, controlling group near its limit, rod control back to manual, low average temperature, power channels disagree, channel in test, outlet temperature scram on SINGLE, loop temperatures differ, emergency cooling running, containment isolated, **seal cooler outlet hot, lower shield tank hot** (EOP 5), blowdown, drain, vent and seal return valves shut by isolation (EOP 1 C8), a heatup limit passed (E 6).
- The alarm table carries `origin: read / derived / estimate`. Hover text says so for 10, 32 and 75.
- **Loss of air checks out in full:** all thirteen false alarms of EOP 4 (§20.4) are real windows: 8, 12, 14, 20, 37, 46, 52, 54, 56, 60, 66, 82, 84. No other low alarm may join them. **Rule: every other low alarm switch is electric,** whatever its gauge is: 30, 33, 34, 62, 129, 130 [sourced] §40.1; the rest [estimate]. Window 58, shield tank low, is still open (E 9).

### 6.3 What these set points would do in our plant

Checked by arithmetic against the engine spec. **These matter before anyone builds the alarm table.**

| Finding | Numbers |
|---|---|
| **Three windows are lit whenever she runs at full power**: 48, 64, 81 | 80 MW needs 307,400 lb/hr: 153,700 per boiler against alarms at 142,000 (48, 64), and 307,400 against 275,000 (81). Even the 1962 trial at 76 MW, 141 and 148 thousand, lights one side |
| The likely reason | **the alarms sit at the highest power she could use.** The first year report calls that 74 MW (PDF p 43); 74/80 of 307,400 is 284,000 lb/hr, 142,000 per boiler, exactly the tags [derived] |
| **So normal sea power is 70 MW** (E 1.1, ruled) | about 269,000 lb/hr, 134,500 per boiler: **all three dark**. They light on the way to 80, as a warning that she is past her usual power. Use the tags as they are |
| Hot shutdown is close to the boiler pressure alarm | 731 psia is 716 psig, 34 under the 750 alarm |
| **Window 51 can hardly light** | 650 °F needs about 2,190 psig, and the safeties open at 2,000 (637 °F). It is the ship's tag: keep it |
| Window 86, 45 psig, cannot read the 10 psi oil header | it reads the pump discharge, about 50 psi (§41.6) [estimate] |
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
- **At half speed** a pump takes an eighth of the power, 25 kW: about 40 A [derived], read on the red scale. (The 50 hp of §32.2 is the motor's rating.) A plain low alarm would then be lit for every half speed pump, in port and all through startup. Block it unless Full is selected [estimate]. The ship's own logic is not known.
- Cold water is heavier: expect up to about a quarter more current during heatup. The gauge, 0 to 600 A, has room.

### 6.4 Radiation cabinets

13 channels, ranges and highest allowed alarms in §30.1. All 13 light window 75. One panel: 13 meters, one lamp each, a selector for the sampled point of 10 and 11 that shows **where the Outside Man last set it**. Use the RM-83 channel numbers. Step 2 for channels 5 to 11, step 3 for the rest.

**Built:** a click on the radiation cabinets in the room opens the 13 meters. Red line = highest alarm setting allowed [sourced] §30.1, where our alarm stands; lamp, line and layout [estimate]. A click on the instrument and safety cabinets opens the nine neutron gauges of panel 3, shown again, with the scram reset and isolation bypass. Strip chart recorders, channel tests and the doors that scrammed the reactor: not built.

---

## 7. What makes it a good trainer

Test the drawn panel against these before any lesson is written.

1. **Feed by hand:** level, steam flow and feed flow of one boiler in one glance with the regulator. On the ship the gauges are on panel 3 and the regulator on 4, side by side. **On a phone, panel 4 repeats those gauges above the feed station.**
2. **Startup:** counting meter, rate meter, rod handle and Start-Run fit on one screen.
3. **Lose one loop:** both loops' temperatures and flows show side by side, starboard left.
4. **Lose control air:** all pneumatic gauges fall together; the electric ones do not, **and no false reading scrams the reactor** (E 9). The pattern tells the player what happened.
5. **Scram recovery:** 21 pairs of lamps change over 4 minutes, and the player can see which rod is late.
6. **Answer a bell:** telegraph, throttle, shaft speed and reactor power without leaving panel 4. **Reactor power must repeat there** in the top strip.

### 7.1 Getting about the console

*(OWNER, 2026-12-31: "You couldn't read the gauges and see the whole thing at once." "I'm thinking you see the whole console and you click a panel section to "walk up to it". Viewing the whole board you can see lights and alarms and maybe some of the more prominent gauges.")*

| | What | Ruling |
|---|---|---|
| Whole board | the page opens on it: six sections, alarms by name, the main readings of each below | quote above |
| Walk up | click a section, upright or desk; arrows go to the next; Escape goes back | quote above |
| One click in, one click out | no dragging and no wheel or button zoom. Up close a click on a control works it, on a lit alarm window follows the alarm, on a valve or pump painted on the diagram goes to the control that works it, with a ring *(OWNER, 2026-12-31: "i shut all four loop gates and nothing seemd to happen"; the painted valves were dead to a click)*, on anything else, gauges too, steps back to the whole board; the move takes 0.14 s. A click within 10 px of a control (16 by touch) does nothing, and neither does the second half of a double click. By touch a tap on a gauge shows its card | *(OWNER, 2026-12-31: "i can get it to zoom in on a panel but zooming back out is cumbersom. i dont like the pan and zoom method. i think it should be a fast click to zoom to a panel and then another click to zoom out to see the who console. this would let me move around the console quickly.")* |
| Throttle steps | a click moves a throttle by 1 % up to 10, by 2 to 20, then by 10 | steam goes as the lever, so Slow, Half and Full ahead lie at about 2.5, 6.5 and 17 % [derived] |
| Lessons | two, in the Start menu: *Take her to sea* (from in port, 14 steps) and *Start the reactor* (from hot and shut down, 9 steps). A strip under the board gives what to do, why, the gauge to watch, Show me, Skip, End lesson. Controls of the step are outlined in yellow (cyan stays for alarms). A step ticks by the gauges, never by the click | a test plays both, doing only what the steps say: 28 and 65 minutes of ship time at 20 seconds of reading a step (sea: 58 minutes at 150 seconds), no scram, no alarm on the way to sea. The player of the test works nothing a step does not name. Order, heights and waits of the rods: SOP 1104; the heaters are in it because without them the warm-up ends in a low pressure scram [measured] |
| Ship time | 1, 5 or 20 times | back to 1 at a new alarm or a scram, and the page says so; 5 at most while a handle is held, and 1 in the lesson steps where a second of rod counts (approach to critical, power rise, warm-up); set in the first window only |
| Makers' names | stay on the dials. The Start menu ends with a line that names four of the companies and says that there is no connection with any | *(OWNER, 2027-01-01: "Yes to the company names.")* |
| Loop gates | no change: they take 1 to 4 minutes, and the gauges that answer are the loop flows | *(OWNER, 2027-01-01: "I closed the valves properly but I was watching the wrong gauges and was impatient. A second try and everything worked.")* |
| Double click | its second half does nothing, by the time of the press and by the browser's count of clicks, so a busy computer does not turn back to the whole board | GitHub's machines, 2027-01-01 |
| Hold to run | a lever or the knob of a station runs on while the mouse button is held | 22 clicks from full ahead to stop were too many [a layman's trial] |
| Messages | close by themselves after 15 seconds, unless the pointer or the keys are on them | same trial |
| Start | a menu of four places to take the ship over: in port, at sea, hot and shut down, cold; Start over goes back to the one chosen; a ship run for ten minutes or more is left only at the second click; gauges the player pinned stay pinned. The text of each names its first step and is checked against the ship. Alarms that stand at that moment are already acknowledged | needed for the release *(OWNER, 2026-12-31: "The Savannah will get uploaded to the site with 1.13 or 1.14.")* |
| One angle | on the flat board every control is drawn straight on but the two throttle levers, which stand at an angle so that their swing shows; in the room view Fast Insert and the two small knobs of desk 5 stand up too | *(OWNER, 2026-12-31: "on the flat panel some of the controls look like im looking at them head on and some at an angle. for example the fast insert button vs its stop button". "The three dawn at an angle could stay that way in the room view." "the astern and ahead controls probably need to be at an angle to see them operate")* |
| Gauges of a control | a row under the board: pinned gauges first, then those that the control last used moves, seven in all; before any is used, a set for the panel. The row keeps its height; in a narrow window its gauges shrink, and the last are left out | *(OWNER, 2026-12-31: "i need to be able to see the controls and the indications they control at the same time for example the rod controls.")* |
| Glow | a gauge behind an alarm that stands has a cyan ring, dashed and steady, near and far, until the alarm is gone. The simulator's own sign for "watch this"; a dark line under it for the green paint | *(OWNER, 2026-12-31: "We could highlight gauges that need attention with the cyan glow.")* |
| Alarm to gauge | click the alarm; the gauge opens large and names the alarm | approved with the next two *(OWNER, 2026-12-31: "I like the thighs you said you'd add.")* |
| Pins | P on a gauge keeps it in a row below, six at most | same |
| Helps off | one switch puts away the glow, the readings in the bar and the pins: the ship had none of them | same |
| Second window | the cutaway alone, or another console, on the same ship; controls work in both | *(OWNER, 2026-12-31: "Is it possible to split it into two browser windows? One could show the console and the other the cutaway or another console?")* |

Pins rest while the whole board is in view. A second window starts in the words, units and paint of the first and may then differ; news of the ship comes to both.

A phone has none of the last three. The horn sounds in the first window only, unless switched on in the other. Not tried: Safari, Firefox, a second screen, a window hidden for minutes.

### 7.2 The room and the manual

**Owner, 2026-12-31:** "Can we include more of the control room for scenery? At least the front of the console, wall above it and the floor with the logo. Could also include the walls above the lockers and add things like that test schedule or maintenance schedules, etc". "We could also have a view the whole room button so people can take in the asthetic snd click on the stuff on the walls and stuff. For full immersion we could include the plant manual as a clickable binder that opens up to the screen." "Try to add some perspective to the room view so we can see the shape of the room. This isn't a view the player would play from they would use the flattened console view." "in the room view can we simulate lighting so it doesn't seem so much like a render? Keep that lighting on the board view subtly for continuity. Also, the transition from the top of the console to the ceiling looks odd. There might be a stripe or something missing up there. Look in the photos."

| Part | Built from | Status |
|---|---|---|
| Plan of the room: console, five radiation and five instrument cabinets, television, auxiliary panels A and B, switchboards | Safety Assessment I (1960), Figure 12, scan 117; HAER sheet 18 for the 45 degree corners. The two agree on the console's outline | [sourced] |
| Doors under the desk, handrail (a steel tube on brackets along the desk edge), bowl, black base; floor with green tiles and the emblem; **steel cornice with screws between console and ceiling, 0.37 of the height of the two window rows (0.34 and 0.41 read on MD1 and MD2; owner: "looks a bit thicker than the real one"); milky trays of light under a plain ceiling** | photos MD1, MD2 (Acroterion) and "Control Room" | [sourced], sizes [estimate] |
| Tiles 9 by 9 in, green among them | survey of the ship, `marad/6171` PDF p 37 | [sourced] |
| Test board "Periodic Tests Check Off" | photos IMG_1960, IMG_1985; dates and later scrawls left out | [sourced]; **its place is not known**, it hangs on the television cabinet so that it can be seen |
| The eye in the room: a person 6 ft tall, eyes 5 ft 7.5 in (1.71 m) above the floor, at all three stands | owner, 2026-12-31: "You could move the eyes down a little if it is too close to the ceiling."; "Go with the 6' person" | owner; from the middle the telephones are then hidden by the table |
| Steel topped table in the middle, behind the emblem, two telephones hanging on its side | owner, 2026-12-31: "There's also a table in the middle of the room probably right where the camera is in your room render."; "I think the table was a bit closer to the consoles then in your render"; photos MD1, MD2 | [sourced]; its edge a tile and a half (13 in, 34 cm) from the emblem, read against the tiles of MD1; size [estimate]; the telephones hang on the side toward the console, so from behind only their tops show (owner: "all you would be able to see is the very top of those phones"); the binder on it is ours. Three places to stand (left, middle, right), because from behind the table hides most of the emblem; the middle one is close enough that only part of the table shows (owner) |
| Light and shade | the look of the photos | overlays, strong in the room, weak on the flat console |

- **Room** is for looking: drag or arrow keys turn the eye, a click on a panel walks up to it on the flat console. The boards in it are the live ones. The wall in front of the console is left away.
- **Manual** (button, or the binder on the table): our two chapters of `nss_manual/` and the test board. Built by `tools/make_nss_binder.js`, which refuses references to our own files. One plain paragraph at the start of each chapter says what it is (owner: "Why did you include my own file paths in the procedure?" "Actually keep that paragraph at the beginning."). The ship's own papers stay out until the rights are settled.
- No separate maintenance schedule was found, so none is drawn. The cabinets open (§6.4); television and auxiliary panels are scenery and say so.
- The keyboard never lands on a control when walking up (critic, round 2).

---

## 8. Build order and checks

The panel needs readings, protection and real systems, so it starts when engine step 2 passes its tests.

| Panel stage | After | Panel | Done when |
|---|---|---|---|
| **A. Drawing** | any time | all six panels drawn with no plant behind them: fake readings, lamp test, phone layout | Tim has seen it and it reads on a phone |
| **B. By hand** | engine step 2 | every by-hand control, all gauges, alarms, radiation, the phone | rods to critical by SOP 1104 and on to 12.5 MW from the panel and the phone; port to sea and back; EOP 2, 4 and 8 played through |
| **C. Automatic and failures** | engine step 3 | auto positions, station selectors | every failure of E 10 shows on at least one gauge or window |

**Stage A goes part by part.** *(OWNER RULING, 2026-12-30: "When we build the console we should go through the pictures and design each component as accurately as possible.")* List every kind of part on the console; for each, note its shape, colors, scale and lettering from the best photos; draw it once as a reusable part; lay it beside the photo and correct it. Tim sees the comparison sheets before the panels are finished. The sheets hold other people's photos, so they never go into the repository (rule 9). Where today's photos and the 1960s ones differ, 1965 wins (P2).

**Stage B needs the engine interface,** so E 12 now has it at the end of step 2.
**Low pressures:** the gauges run 0 to 2,000 psig, too coarse for the 110 to 125 psig of a cold start. Use pressurizer temperature, 344 to 353 °F, and a **pressure and temperature chart** (PS-09 Figure II) in the heatup scenario.
**Rod dials** must be readable to 1/2 in: SOP 1104 pulls that much at a time.
**Waste gas** (panel 6) has no engine system and is not in a stage. Cover, P7. The same for the steering gear switch and buttons on panel 4.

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
| Commands: `rod_sequence`, `rod_lockout`, `rod_mode`, `fast_insert_stop`, `channel_select`, `pzr_level_select`, `cw_valve`, `booster_pump`, `valve {tag}`, `station_select`, `telegraph_answer`, `service_pump`, `air_compressor`, `evaporator`, `seal_pressure`, `rod_dial_select`, `pressure_select`, `throttle_reset`, `scram_reset`, `emergency_board_select`, `reactor_pressure_select`, `makeup_alt`, `purif_temp`, `relief_valve`, `isolation_reset`, `isolation_bypass`, `circ_pump`, `condensate_pump`, `drum_level_select`, `take_home`, `exhaust_fan`, `pump_meter_select`, `safety_select`, `spray_select`, `makeup_pump`, `containment_fan`, `shed_load`, `alarm_ack`, `alarm_silence`, `alarm_reset`, `outside_man {job, target, position}` | section 4 |
| Readings: pump current for each pump; carriage position apart from rod position; startup rate for each counting channel; accumulator gas for each rod; reason a pump start was refused | sections 3 to 6 |
| **Surge line temperature** (the pressurizer outlet gauge); cooling water flow to each primary pump (windows 1 to 4) | sections 5, 6.2a |
| `pneumatic` or `electric` for each channel of section 5 | rule 4 |
| Alarm data as one table: window, reading, direction, set, clear, step | section 6 |
| Engine interface at the end of step 2, not in step 3 | section 8 |
| Reactor space fans, boards B-109-1 and 2, rod oil motor heat (the hidden failure, §27.4); lubricating oil pressures | phone jobs, windows 79, 85 to 88, 93 to 96, 119, 144 |

`inject_failure`, `clear_failure` and `set_instrument_failure` belong to the instructor and have no control on the board. The page has a menu, Casualties (2026-12-31): three holes in the reactor's own cold pipe, always inside the containment (1/4 in, 3 in, and the whole 12.56 in pipe: what each does is in the engine spec, "Primary pipe break"), four steam breaks and three of a boiler's feed line (whole inside the containment, whole before its stop valve, and a 1 in² leak inside the containment that the feed meter does not show: the level and the containment pressure tell of it, and she does not scram by herself within five minutes), pressed again to mend.
Alarm commands belong to the control layer, not the engine. The names are proposals.

---

## 10. Not known

| Item | Now | What would settle it |
|---|---|---|
| Numbers of windows 10, 73, 108, 153; words of 148 | the rest are read (6.2a) | Operating Manual Volume 2; a photo from the 1960s |
| Scales of the temperature meters put back in 3.3a | [estimate]; names are settled (§41.1) | a photo from the 1960s |
| Left ROD CONTROL handle; place and positions of the rod speed control; temperature reset button | left handle taken as single rod control; a knob, 5 to 15; reset not built | CRD-86; Operating Manual |
| Scales of four gauges on panel 4, and the right one in the condenser | names mostly settled (§45) | a photo taken square on |
| Meaning of the two pens in the reactor block recorder | [estimate] | Operating Manual. Panel 6 is settled (§44.3) |
| Panel 6 desk: the acknowledge, test and waste gas pairs are known (§41.4, §44.3); two or three pairs are not | the rest not built | a photo of the panel 6 desk |
| What the data display showed. **It was fitted:** three photos in service show it (§48), the 1964 photo and one other show empty wells | built, readings inferred (3.3b) | the Operating Manual; a sharper photo of the desk |
| One power meter or three: photos in service show **one**, with four lamps and three buttons; by 2010 there are channels 8 to 10 | three | the date of the change |
| Color of the gauge frames: green in the photos in service, blue in 2010 | open | a dated color photo |
| Which button is emergency cooling | [estimate] | photo of the panel 6 desk |
| Seal to reactor pressure difference: where it is shown | not found | a photo of panels 2 and 3, desk included |
| Which gauges were pneumatic | mostly settled, record §40; boilers and cooling water open | drawings SC-48-314, 319 (not on the procedures site) |
| Alarm sequence, first out, horn | common practice | Operating Manual Volume 2 (alarm responses) |
| 1965 alarm set points | the later tags | "Set point list standard" (`NSS_DOWNLOADS.md` list C) |
| Normal pump current | 321 A, worked out (6.3) | pump nameplate; a photo of the gauges at power |
