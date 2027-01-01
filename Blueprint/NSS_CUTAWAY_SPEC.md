# NS Savannah cutaway spec (NSS)

**Status: APPROVED by Tim 2026-12-30** *("I approve the cutaway spec with the changes from your message.")* **Stage A begun 2026-12-31: the reactor is drawn.** Issue #975.
A picture of the whole plant, cut open, that the player can run the ship from, the way the SLS-100 is played.
*(OWNER, 2026-12-30: "I would like to be able to play using this diagram similar to the SLS-100")*

**Reads with** `NSS_ENGINE_SPEC.md` ("E 5.6"), `NSS_PANEL_SPEC.md` ("P 4.2") and `NS_SAVANNAH.md` ("§22"). Tags as in the engine spec. **Where files differ: the engine spec wins on a plant number, the panel spec on what a control does.**
**Sketch:** `nss_cutaway_sketch.png`. Layout only; its numbers are examples.

---

## 1. Decisions, all settled 2026-12-30

| # | Question | Ruled | Why |
|---|---|---|---|
| C1 | One plant with two boards? | **Yes: cutaway and console run the same plant.** Switch at any time, nothing resets | Learn on the cutaway, then sit down at the real console |
| C2 | Which opens first? | **Learning opens the cutaway, Industry the console.** The game remembers the last one used | A new player sees the plant before 154 windows |
| C3 | How is it laid out? | **True shapes, spread out** so both loops and every main pipe show. A small ship at the bottom shows the real places | To scale, one loop hides the other |
| C4 | Pipe colors | **Water by temperature, steam gray, as on the SLS-100.** The ship's own color for each system marks its name plate. Tabs are not colored: three would be the same red | Same reading skill on both plants; temperature teaches more than a system color |
| C5 | Does it add controls the ship did not have? | **No new powers.** Same commands, limits and waiting times as the console and the phone. Two handles become a slider and buttons | One plant, one set of rules |
| C6 | Readings the ship had no instrument for | **Not shown as numbers.** The drawing shows them (boiling, true level); figures come with the truth overlay | Rule 1 below |

---

## 2. Rules

1. **The drawing is the plant and never lies; a figure is an instrument and may.** Levels, colors, bubbles, flow, valve and rod positions are drawn from true state. Every number, word and alarm is a reading. [ruled] for the SLS-100 on 2026-12-25 (`RULINGS.md`, "The diagram is a true cutaway of the plant"), taken over here [recommendation].
2. **A drill may hide a leak** until the player finds it, by the same single switch as on the SLS-100. It never falsifies a level or a valve.
3. **Same command, same reading.** Every control here sends the command the console sends, and every figure reads the channel the console gauge reads. No second copy of any rule or set point.
4. **SCRAM, rods and throttle are always in view,** whatever is open. On a phone, section 6.
5. **A control looks like a control.** Clicking a drawn part opens its tab; it never operates the part.
6. **The layout moves only when the player moves it.**
7. **Port and starboard as on the console:** starboard at the left. Both words are printed.
8. **Hand work takes a man.** A part worked by hand on the ship offers *Send the Outside Man*, with his walking time (P 4.5).
9. **Failed air shows itself:** pneumatic figures fall to the bottom of their scale here too (P rule 4), while the drawing goes on showing the truth. This is the best single lesson of the two boards together.

---

## 3. Layout

| Place | Holds |
|---|---|
| Top row, six readings | reactor power; average coolant temperature; primary pressure; pressurizer level; boiler level, starboard and port; ship speed and shaft speed. Channels: the reactor power recorder, pen 1 (what each pen carries is [estimate], P 5); the chosen average temperature; the narrow pressure strip, or the wide one when it is off scale; the bridge's speed log for knots, a reading to add (E 9) [estimate] |
| Left, 40 % | **containment**, cut open: reactor in the middle, a loop on each side |
| Center, 35 % | **engine room:** steam in at the top, turbines, gear, propeller; condenser and feed below; electrical box |
| Under them | seals and purification; emergency cooling; **the ship, small,** with the plant in its real place, speed and direction |
| Right, 25 % | the control panel (section 5) |
| Bottom | alarms, trend chart, scanner line, clock and time warp, as on the SLS-100 |

**No subcooling margin in the top row:** the ship had no such gauge. It is in the truth overlay.

### 3.1 What joins where

| Line | From, to | Source |
|---|---|---|
| Loops | **starboard: boiler PS-E2, pumps P3, P4. Port: PS-E1, P1, P2** | E 4.4 |
| Gate valves | one in each hot and cold leg | E 4.6 |
| Surge line; spray | starboard hot leg; starboard cold leg, both on the reactor side | E 5.5 |
| Letdown | port hot leg, disputed: a data entry | E 5.10 |
| Makeup | normal into the port boiler outlet; other route into the starboard cold leg | E 5.10 |
| Seal water | to the 21 rod drives; half leaks into the primary, half returns to the surge tank | E 5.10 |
| Purification | letdown, coolers, resin beds, filters, surge tank | §21.4 |
| Relief and safety | top of the pressurizer to the quench tank; **its own relief opens into containment** | E 5.5, §21.3 |
| Emergency cooling | out by the letdown line (port hot leg), pump, cooler, back into the starboard cold leg. **Its sea water also cools the containment air** | §21.6 |
| Main steam | **each boiler to its own stop valve, then joined.** Users: ahead, astern, two turbine generators, feed pumps, dump | P 4.3, §17.8 |
| Ahead steam | ahead throttle, high pressure turbine, moisture separator, low pressure turbine, condenser | §28.5, E 5.7 |
| Steam dump | main steam to the main condenser | E 5.7 |
| Astern steam | guard valve, astern throttle, astern wheels in the low pressure casing | E 5.7, §28.5 |
| Feed | condenser, condensate pump, air ejector, first heater, deaerator, feed pumps, high pressure heater, regulators, boilers | §28.5 |

**Where sketch and table differ, the table wins.** The sketch leaves out letdown, the purification and seal returns, the emergency cooling line, seal water to the rods, normal makeup (the line it shows is the other route), the quench tank, the dump, the astern guard valve, the generators' steam, the air ejector and the first heater. All are to be drawn.

---

## 4. The drawn parts

| Part | Must show | Shape from |
|---|---|---|
| **Reactor** | three passes: up outside, down the outer 16 elements, up the inner 16; 21 rods by group at true height; core glow by power; boiling and uncovered fuel | §22.2, dimensioned |
| **Boiler, 2** | lying U-tube exchanger, risers and downcomers, drum; **true water level, bubbles in the risers, swell and shrink** | §22.3, dimensioned |
| **Pressurizer** | level, five heater banks glowing one by one, spray, the inner funnel | §22.4 |
| **Primary pump, 4** | turning at off, half or full; a stopped one pushed by back leakage | typical canned pump, **marked as typical:** no section was found (§22.5) |
| **Gate valve, 4** | travel: hot leg 1 min, cold leg 4 | E 4.4 |
| **Relief line** | true valve position and flow, and the quench tank. **The ship had no position lamp:** its figure is the relief line temperature, so a stuck valve shows as heat | P 4.2, §21.3 |
| **Containment** | rod drives in the cupola, fans, water on the floor, haze from its pressure and temperature | §28.5 |
| **Turbines, gear, shaft, propeller** | turn at true speed, **ahead or astern**; the take-home motor and its clutch | §22.5 |
| **Condenser** | hotwell level, sea water by scoop or by pump, vacuum | outside sourced, **inside typical, marked** |
| **Deaerator, heaters, generators** | level; running or not | same |
| **Seals and purification** | three charge pumps, two boosters, surge tank level, three resin beds | §21.4, §21.5 |
| **Emergency cooling** | its one path, dark until it runs | E 5.10 |
| **Electrical** | two turbine generators, two diesels, the emergency diesel, two main buses, emergency switchboard, battery, shore; what is dead | E 5.9 |

**Shapes come from the sources, drawn fresh.** No photo, sheet or press picture is traced or copied into the game.
**The ship's paint, as a thin outline only** (Tim's idea, 2026-12-30; proposed). Boilers purple, shield tank orange red, containment pale blue green (`NS_SAVANNAH.md` 49.3). Rules: on the outside edge of steel, never on water, steam or pipes, where color means temperature (C4); the shield tank's red is kept brown enough that it cannot be read as hot water; an alarm or a dead part always wins over paint; no legend is needed to run the plant. Final shades are picked on screen, light and dark. The hover text says the paint is as seen today, not proven to be of the 1960s.
**Close-ups** open on a second click on the reactor, a boiler, the pressurizer or a turbine: the same part, large, with its names. They have no controls.
**Animation** follows true flow and speed, slows to a stop with the clock, and never flickers. Direction matters more than speed: a reversed loop or shaft must be seen at a glance.

### 4.1 Rod groups

*(OWNER, 2026-12-30: "How do we handle the different rod groups with the diagram?")*

*(OWNER, 2026-12-31: "what if we show the cutaway as intended, but place the other rods "behind" the visible rods to indicate the other groups?" and "The visible portions sticking out of the top of the reactor is what i mean")* This replaces the row of nine rods, which no cut through the real core shows.

21 rods: A to E of four each, X alone in the center (§27.1). The cut goes through the middle row, as on the full size picture that hangs in the reactor's place in the ship (§49.2).

| Where | Shows | Reads |
|---|---|---|
| **Reactor, cut open** | the **five** rods of the cut, **C A X A C**, whole: drive, rod and follower move as one, each at its own height | truth |
| **Above the head** | the drives of those five and, dimmer and a third of a step to the right, of the two rows behind them: **D B A B E** and **E C D**. 13 drives, every group among them. What moves is the nut carriage and the coupling on the rod's shaft (SA4 Figure 14). The picked group is lit; a rod off its group stands at its own height and is marked. The two rows in front of the cut are cut away: their eight rods are on the map | truth |
| **Close-up of the drives** | the same drives larger, with a scale of inches out; on a phone it stands under the reactor | truth |
| **Rods from above** | all 21 in the ship's pattern, the picked group lit; one rod off its group is marked | rod dials |
| **Rod block in the panel** | six keys in the ship's pull order, **A E D C B X**, each with its inches out; then IN, OUT, One rod, Speed | group dials for A to E, X's own wing dial for X |

- **Pick, then move.** A key picks the group; IN or OUT moves it while held. The map picks nothing (rule 5); it opens the Reactor tab.
- **One rod** changes the six keys to the 21, for START only. In RUN the desk refuses it, with the reason, and offers the Outside Man: he moves it from the rod control panel (E 6).
- **Letters tell groups apart, not colors.** Color here means temperature or state.
- **Normal at power: A does the work** (§14.1, "Group S1"), about 25.5 in at base load and further out at sea. With a clean core E stands at 50 in, D at 58, C about 12; B and X are in. Xenon pulls C, then B, X last. (Fuel use does too, on the real ship; version 1 has none.) The hover text of each key gives its place in the pull order and, in Learning, its job.
- **A mark is a shape, not only a color:** a rod off its group has a bar across its coupling and its map square; the picked group's letters are underlined in the close-up.
- **The light of the core is the SLS-100's blue glow, on the fuel and under the rods,** so it hides none. **Reversed flow turns the arrows; no flow, no arrows.** Below the water level nothing changes; above it nozzles are empty, flow marks end and bare fuel has its own color. **The level drawn is the vessel's water as if it had all settled** (engine spec 4.8; the engine mixes steam and water and has no surface), and the pane says so whenever less than 99.9 % is water. It says that the vessel is not full, never that water is lost: a steam break cools and shrinks the water until steam forms in the vessel, though none has left. "Boiling" is said only while the water drawn stands over the core's bottom.
- **In the whole-plant drawing the reactor needs a small form** [to do, stage A]: five solid drives, no letters, pins or coils; at 140 to 220 px high the full one is a smear.
- **The core glows evenly within each pass.** The engine has one power for the whole core and no flux shape (E 13), so the drawing must not suggest one: no bright spot under a half-pulled rod.
- **Scram:** all rods drop at once in the drawing. The carriages then run in for about 4 min, drawn apart from the couplings under them: that is why nothing can be pulled yet (E 5.3).
- **Phone:** the picked group stands in the fixed strip; a tap on it opens the whole fixed block: Start-Run, trip state, the six keys in two rows of three, One rod, Speed, and the two bridge and throttle lamps. The map is in the Reactor tab.

### 4.2 What the engine must publish

Mostly carried already (E 8). To check at engine step 2, as `true_state` fields with units and side in the name: temperature of every node of E 4.2; flow of each loop, each pump and each of the four vessel paths; riser void and true drum level per boiler; pressurizer level, spray and each heater bank; true position of every valve drawn; rod height of each rod; containment pressure, temperature and water; shaft and ship speed with sign; hotwell, deaerator and surge tank level; flow in every line of 3.1; place and size of every leak; carriage height apart from the rod; water level and boiling in the core; speed of every pump, turbine and generator; temperature of condensate, feed and drum; condenser vacuum; fans; take-home clutch; each bus live or dead. Containment has pressure, temperature, oxygen and water only (E 5.11).

---

## 5. The control panel

**Always there:** SCRAM, trip state and START or RUN; **rods** (4.1); **throttle** (one slider, astern to ahead, that must pass shut) with the bridge's order and ANSWER BELL.

| Operator | Tab | Holds (all of P 4) |
|---|---|---|
| Reactor | **Reactor** | Fast Insertion **and its stop**; group sequence, group cut-out, rod lock-out; Manual / Auto (step 3); channel choice, high voltage of channels 1 and 2; average temperature choice; outlet temperature COINCIDENCE / SINGLE; scram reset; the 21 rod dials |
| | **Loops** | four pumps STOP, HALF, FULL; four gate valves; loop temperatures, flow, pump current. Starboard block above port block |
| | **Pressurizer** | five heater banks, spray and its stops, relief stop PR-2V, relief valve PR-3V hand / auto, safety valve transfer PR-25V, level choice, pressure choice, reactor pressure choice, vent; relief line temperature; quench tank |
| | **Seals** | charge and booster pumps, seal pressure, seal return SL-8V; letdown and its isolation, resin beds and filters, sampling; makeup by every route, surge tank drain; cooling water, CW-39V |
| Watch officer | **Boilers** | **feed by hand:** level, steam flow and feed flow of each boiler beside its regulator; feed stops, feed pumps, steam stops, blowdown, chemical feed, drum level transfer |
| | **Engine** | station choice, astern guard, fast close and throttle reset, steam dump, circulating pump, scoop and overboard valves, condensate pumps, evaporators, take-home motor |
| | **Electrical** | generators, tie, shore, diesels, drop loads, voltmeter and ammeter choice, air compressors, service pumps |
| | **Emergency** | **its own:** emergency cooling, containment isolation, its reset and bypass, fans and exhaust fan choice, ventilation. **Lent by others while it is open:** diesel start, makeup, feed |

**Fixed block, not in any tab:** Start-Run, single rods, the lamp *bridge orders a scram*, and THROTTLE WRONG DIRECTION beside the slider. **Alarm strip at the bottom:** acknowledge, silence, reset.
**Console only, with the reason:** rod dial selector and pump current selectors (every rod and pump has its figure here); lamp test (no lamps here).

- **SCRAM** is pressed twice, *arm* then *scram*, as on the SLS-100; the console's is one push, as on the ship.
- **ANSWER BELL** sends back the order the bridge has given. A wrong answer can be given only on the console.
- **Throttle slider:** it stops at shut. Going past needs the astern guard valve open; after a scram or fast insertion it stays shut until *throttle reset*. Either way it says why.
- A tab, or a click on a part, opens it. The part and its tab light together.
- **Phone key, "Call the Outside Man",** and **"Go to the console"** stand at the foot of every tab.
- **A refused command says why,** in Learning words, from the reason code the engine gives.
- **Every control of P 4 has one home here.** Those under the "not simulated" cover are left out, and the hover text of the tab says so.
- **Readings with no gauge** (P 3.3b) stand at their place on the drawing when their tab is open.

---

## 6. Words, phone, saves

- **Learning** says "Rods in", "Boiler water level"; **Industry** says the ship's words. Both on both boards.
- **Units:** US first. The SI setting relabels, as elsewhere.
- **Type:** no word under 11 px at 1366 by 768; 12 px on a phone.
- **Phone, held upright:** three pictures to swipe, *containment, engine room, ship*; the six readings on top, in two rows; the tabs in a sheet from below; **a fixed strip on every one: SCRAM, IN and OUT for the picked group, the throttle, ANSWER BELL.**
- **A walkthrough step marks its control on whichever board is open,** and grades the same.
- **Saves** keep which board was open. An old save without it opens by C2.

---

## 7. Build order and checks

| Stage | After | Work | Done when |
|---|---|---|---|
| **A. Drawing** *(begun 2026-12-31: "Also work on the display."; the reactor is drawn, `ui/nss/reactor.html`)* | now | all parts drawn, with made-up readings | Tim has seen it on a computer and a phone |
| **B. Playable** | engine step 2; **before panel stage B** [recommendation], because feedback on the plant comes sooner here | tabs, readings, animation, Outside Man | port to sea and back, and one lost loop, played on the cutaway alone. **Until panel stage B, Industry opens the cutaway too and "Go to the console" is not shown** |
| **C. Failures** | engine step 3 | leaks, failed gauges, automatic positions | every failure of E 10 can be seen on the drawing, a figure or an alarm |

**Take from the SLS-100 board:** trend chart, scanner, valve, pump, tee and crossing drawings, temperature colors. **Follow, but write anew:** tabs and panel; `ui/board_cards.js` moves the PWR's own tiles and has its tab names built in. **Draw new:** reactor with three passes, lying boiler, pressurizer with funnel, ship's turbines, gear and propeller, containment, ship strip.

**Checks to write with it**
- Every control of P 4 is here once, or has a line saying why not; both boards send the same command.
- Every figure names a published reading: fail the instrument, and the figure moves while the drawing does not.
- Every drawn level, valve and flow follows true state: change it, and the drawing moves while the figures wait for their instruments.
- Move each group alone: its rods, its map squares and its key change, and no others do. Stick one rod: it shows in the drawing and, from its dial, on the map.
- Swap a loop's fields on purpose: a check must turn red (port and starboard are easy to cross).
- No two words overlap, and no word lies on a pipe, at 1366 by 768, 1600 by 900 and 360 wide.
- Frame rate within 10 % of the SLS-100 board on the same computer [estimate of what is fair].

---

## 8. Not known

| Item | Now | What would settle it |
|---|---|---|
| Inside of a primary pump | typical canned pump | Safety Assessment I Figure 22, missing from the scan |
| Insides of the condenser, deaerator, heaters, generators | typical | makers' manuals |
| Which side letdown leaves | port | containment panorama |
| Room for two boards on a small screen | sketched at 1600 by 900 only | stage A |
