# NS Savannah cutaway spec (NSS)

**Status: APPROVED by Tim 2026-12-30** *("I approve the cutaway spec with the changes from your message.")* **DESIGN ONLY, nothing is built.** Issue #975.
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
| C4 | Pipe colors | **Water by temperature, steam gray, as on the SLS-100.** The ship's own color for each system marks its name plate and its tab | Same reading skill on both plants; temperature teaches more than a system color |
| C5 | Does it add controls the ship did not have? | **No new powers.** Same commands, limits and waiting times as the console and the phone. Two handles become a slider and buttons | One plant, one set of rules |
| C6 | Readings the ship had no gauge for | **Not shown as numbers.** The drawing shows them (boiling, true level); figures come with the truth overlay | Rule 1 below |

---

## 2. Rules

1. **The drawing is the plant and never lies; a figure is an instrument and may.** Levels, colors, bubbles, flow, valve and rod positions are drawn from true state. Every number, word and alarm is a reading. [ruled] for the SLS-100 on 2026-12-25 (`RULINGS.md`, "The diagram is a true cutaway of the plant"), taken over here [recommendation].
2. **A drill may hide a leak** until the player finds it, by the same single switch as on the SLS-100. It never falsifies a level or a valve.
3. **Same command, same reading.** Every control here sends the command the console sends, and every figure reads the channel the console gauge reads. No second copy of any rule or set point.
4. **SCRAM, rods and throttle are always in view,** whatever is open.
5. **A control looks like a control.** Clicking a drawn part opens its tab; it never operates the part.
6. **The layout moves only when the player moves it.**
7. **Port and starboard as on the console:** starboard at the left. Both words are printed.
8. **Hand work takes a man.** A part worked by hand on the ship offers *Send the Outside Man*, with his walking time (P 4.5).
9. **Failed air shows itself:** pneumatic figures fall to the bottom of their scale here too (P rule 4), while the drawing goes on showing the truth. This is the best single lesson of the two boards together.

---

## 3. Layout

| Place | Holds |
|---|---|
| Top row, six readings | reactor power; average coolant temperature; primary pressure; pressurizer level; boiler level, starboard and port; ship speed and shaft speed |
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
| Seal water | to the 21 rod drives; half leaks into the primary | E 5.10 |
| Ahead steam | stops, ahead throttle, high pressure turbine, moisture separator, low pressure turbine, condenser | §28.5 |
| Astern steam | guard valve, astern throttle, astern wheels in the low pressure casing | §22.5 |
| Feed | condenser, condensate pump, air ejector, first heater, deaerator, feed pumps, high pressure heater, regulators, boilers | §28.5 |

---

## 4. The drawn parts

| Part | Must show | Shape from |
|---|---|---|
| **Reactor** | three passes: up outside, down the outer 16 elements, up the inner 16; 21 rods by group at true height; core glow by power; boiling and uncovered fuel | §22.2, dimensioned |
| **Boiler, 2** | lying U-tube exchanger, risers and downcomers, drum; **true water level, bubbles in the risers, swell and shrink** | §22.3, dimensioned |
| **Pressurizer** | level, five heater banks glowing one by one, spray, the inner funnel | §22.4 |
| **Primary pump, 4** | turning at off, half or full; a stopped one pushed by back leakage | typical canned pump, **marked as typical:** no section was found (§22.5) |
| **Gate valve, 4** | travel: hot leg 1 min, cold leg 4 | E 4.4 |
| **Relief line** | true valve position and flow, whatever its lamp says | §22.6 |
| **Containment** | rod drives in the cupola, fans, water on the floor, steam in the air | §22.1 |
| **Turbines, gear, shaft, propeller** | turn at true speed, **ahead or astern**; the take-home motor and its clutch | §22.5 |
| **Condenser** | hotwell level, sea water by scoop or by pump, vacuum | outside sourced, **inside typical, marked** |
| **Deaerator, heaters, generators** | level; running or not | same |
| **Seals and purification** | three charge pumps, two boosters, surge tank level, three resin beds | §22.6 |
| **Emergency cooling** | its one path, dark until it runs | E 5.10 |
| **Electrical** | two generators, three diesels, two main buses, shore; what is dead | E 5.9 |

**Shapes come from the sources, drawn fresh.** No photo, sheet or press picture is traced or copied into the game.
**Close-ups** open on a second click on the reactor, a boiler, the pressurizer or a turbine: the same part, large, with its names. They have no controls.
**Animation** follows true flow and speed, slows to a stop with the clock, and never flickers. Direction matters more than speed: a reversed loop or shaft must be seen at a glance.

### 4.1 Rod groups

*(OWNER, 2026-12-30: "How do we handle the different rod groups with the diagram?")*

21 rods: A to E of four each, X alone in the center (§27.1). **A straight cut crosses only C, A and X,** so the picture bends the rule in one place, and says so in its hover text.

| Where | Shows | Reads |
|---|---|---|
| **Reactor, cut open** | nine rods, **D C B A X A B C E**, in order of their real distance from the center, each with its letter. Drive, rod and follower move as one. The group being moved is lit | truth. Four rods stand behind one: it draws the group's average height, and **a rod off its group is drawn at its own height beside it**, with its number |
| **Rods from above** | all 21 in the ship's pattern, the picked group lit; one rod off its group is marked | rod dials |
| **Rod block in the panel** | six keys in the ship's pull order, **A E D C B X**, each with its inches out; then IN, OUT, One rod, Speed | group dials for A to E, the single rod dial for X |

- **Pick, then move.** A key picks the group; IN or OUT moves it while held. The map picks nothing (rule 5); it opens the Reactor tab.
- **One rod** changes the six keys to the 21, for START only; in RUN it is refused, with the reason (P 4).
- **Letters tell groups apart, not colors.** Color here means temperature or state.
- **Normal at power: A does the work** (§14.1, "Group S1"), about 25.5 in at base load and further out at sea. E and D are out, C part way; B and X stay in until xenon and fuel use call for them, X last. The hover text of each key gives its place in the pull order and, in Learning, its job.
- **The core glows evenly within each pass.** The engine has one power for the whole core and no flux shape (E 13), so the drawing must not suggest one: no bright spot under a half-pulled rod.
- **Scram:** all drop at once in the drawing. The carriages then run in for about 4 min, drawn apart from their rods: that is why nothing can be pulled yet (E 5.3).
- **Phone:** the six keys in two rows of three; the map in the Reactor tab.

### 4.2 What the engine must publish

Mostly carried already (E 8). To check at engine step 2, as `true_state` fields with units and side in the name: temperature of every node of E 4.2; flow of each loop, each pump and each of the four vessel paths; riser void and true drum level per boiler; pressurizer level, spray and each heater bank; true position of every valve drawn; rod height of each rod; containment steam and water; shaft and ship speed with sign; hotwell, deaerator and surge tank level; flow in relief, letdown, makeup, seal and emergency cooling lines; place and size of every leak.

---

## 5. The control panel

**Always there:** SCRAM, trip state and START or RUN; **rods** (4.1); **throttle** (one slider, astern to ahead, that must pass shut) with the bridge's order and ANSWER BELL.

| Operator | Tab | Holds (all of P 4) |
|---|---|---|
| Reactor | **Reactor** | Start-Run, Fast Insertion, single rods and lock-out, channel choice, average temperature choice, scram reset |
| | **Loops** | four pumps STOP, HALF, FULL; four gate valves; loop temperatures, flow, pump current. **Starboard and port side by side in meaning, one above the other in place** |
| | **Pressurizer** | five heater banks, spray and its stops, relief and safety, level and pressure choice, vent |
| | **Seals** | charge and booster pumps, seal pressure, letdown, purification, makeup by every route, surge tank drain, cooling water |
| Watch officer | **Boilers** | **feed by hand:** level, steam flow and feed flow of each boiler beside its regulator; feed pumps, steam stops, blowdown |
| | **Engine** | station choice, astern guard, fast close and throttle reset, steam dump, circulating and condensate pumps, take-home motor |
| | **Electrical** | generators, tie, shore, diesels, drop loads, air compressors, service pumps |
| | **Emergency** | emergency cooling, containment isolation and its reset, fans, ventilation, diesel start. Its keys are the other tabs' own, lent while it is open |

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
- **Phone, held upright:** three pictures to swipe, *containment, engine room, ship*; the six readings on top, in two rows; the tabs in a sheet from below; SCRAM on every one.
- **A walkthrough step marks its control on whichever board is open,** and grades the same.
- **Saves** keep which board was open. An old save without it opens by C2.

---

## 7. Build order and checks

| Stage | After | Work | Done when |
|---|---|---|---|
| **A. Drawing** | any time once the PWR is finished | all parts drawn, with made-up readings | Tim has seen it on a computer and a phone |
| **B. Playable** | engine step 2; **before panel stage B** [recommendation], because feedback on the plant comes sooner here | tabs, readings, animation, Outside Man | port to sea and back, and one lost loop, played on the cutaway alone |
| **C. Failures** | engine step 3 | leaks, failed gauges, automatic positions | every failure of E 10 can be seen on the drawing, a figure or an alarm |

**Take from the SLS-100 board:** the shell, tabs, panel, trend chart, scanner, valve, pump, tee and crossing drawings, temperature colors. **Draw new:** reactor with three passes, lying boiler, pressurizer with funnel, ship's turbines, gear and propeller, containment, ship strip.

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
