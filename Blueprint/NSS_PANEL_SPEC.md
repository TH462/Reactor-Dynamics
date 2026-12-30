# NS Savannah panel spec (NSS)

**Status: DRAFT 2, 2026-12-30. For Tim's review. DESIGN ONLY, nothing is built.** Issue #975. One outside review of draft 1; its findings are worked in.
The control room console: what is on it, what each part shows or does, and which engine value stands behind it.
**Reads with** `NSS_ENGINE_SPEC.md` (the engine, "E 5.6" below means its section 5.6) and `NS_SAVANNAH.md` (the source record, "§23.3" means section 23.3 there). Tags [ruled], [sourced], [derived], [estimate] mean what they mean in the engine spec. **Where this file and the engine spec differ on a plant number, the engine spec wins.**

**Sources for the console:** photos from 2012 and 2026, McCready's 1964 console drawing, the 1960 floor plan, the ship's own procedures (§23, §25 to §30). **Nobody has read every label.** What was not read is in section 10, never guessed in the text.

---

## 1. Decisions for Tim

With no reply the build follows the recommendation.

| # | Question | Recommendation | Why |
|---|---|---|---|
| P1 | How is the console shown? | **Drawn flat: six panels side by side**, in the order the operator sees them. A wide screen shows the two center panels together; a phone shows one. A strip along the top always shows all six | The real console is a U. A photo or 3D room cannot be read on a phone, and the photos are other people's work (§28) |
| P2 | Which look? | **1965:** alarm strip fitted, the center data display working, no tape, pencil or tags | Matches the ruled year (E 1). The 2012 and 2026 photos show a museum. The 1960 factory photo (section 3.3) shows the gauges that were later removed |
| P3 | Port and starboard are swapped on the ship: starboard is on the operator's **left**. Keep it? | **Keep it**, and print PORT and STBD large | It is right: the operator faces aft (§26.1). Learning view adds a small ship outline showing which way he faces |
| P4 | Jobs done away from the console (hand valves, breakers, the hidden fan)? | **A phone: "Call the Outside Man".** He goes, takes time, and reports back | The ship really worked so. It keeps controls off the console that were never there, and no switch is dead (E 3.2) |
| P5 | Alarm windows 1 to 39 and 41 could not be read | **Draw them blank** until read. Radiation shows on its own cabinet panel | A made-up window would look like a fact |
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
| **1 Left wing** | 21 rod position dials in the pattern of the core (rows of 3, 5, 5, 5, 3) | 21 rod switches, in rows by group: A, B, C, D, E, then X | reactor operator |
| **2 Left corner** | mimic: purification and buffer seals (ion exchangers, filters, charge pumps, seal flow); containment cooling and pressure | hand and automatic stations: purification flow PP-6V and PP-8V, cooling CW-29V, primary makeup, spray, surge tank; pressurizer and relief | reactor operator |
| **3 Left center** | mimic: starboard boiler (left), reactor and pressurizer, port boiler (right), four pumps, four gate valves; data display | nuclear meters, rate meters, rod controls, Start-Run, Fast Insertion, Scram | **reactor operator** |
| **4 Right center** | mimic: turbines, condenser, feed train | telegraph, throttles, astern guard; **secondary system controls** (Figure 13): steam stops, feed regulators, steam dump [the group is sourced, these three in it derived] | **watch officer** |
| **5 Right corner** | mimic: electrical buses; row of tank level gauges | circulating water, drains, lubricating oil, diesel starting air, instrument air; service pumps, air compressors, evaporators | watch officer |
| **6 Right wing** | reactor power recorder; waste gas | emergency cooling button; other switches not read | - |

**Alarm strip** runs over all six in two rows: odd numbers above, even below (§23.2). Windows 40 to 146 are known; 1 to 39 sit over panels 1 and 2.

**Beside the console, opened from the strip** (§26.1): **auxiliary cabinet A**, port end, which holds the outlet temperature COINCIDENCE / SINGLE switch [sourced] §16.2; auxiliary panel B, starboard end; instrument and safety cabinets (port), with the channel tests [estimate]; radiation cabinets (starboard); ventilation panel (starboard, back corner), contents not read; the **boiler level recorder behind the console**, which keeps working when air is lost (§20.4); **the phone** (P4).

### 3.1 Rod dials, core pattern (§27.1)

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| **Row 1** | | E | C | D | |
| **Row 2** | D | B | A | B | E |
| **Row 3** | C | A | **X** | A | C |
| **Row 4** | E | B | A | B | D |
| **Row 5** | | D | C | E | |

Each dial: 0 to 58 in withdrawn [the travel is sourced, the dial scale an estimate], amber **In** lamp, red **Disengage** lamp (§17.2).

### 3.2 Panels and their names

Figure 13 (Safety Assessment I, scan 118, read 2026-12-30) names them: rod control; purification and buffer seal; primary, secondary and pressurizing; propulsion; electrical distribution; auxiliary. The two center panels are flat and side by side. The corners and wings turn toward the operator.

### 3.3 Where the gauges sit, center and right corner

**From the 1960 factory photo**, Bailey Meter Company, Safety Assessment I scan 130, read 2026-12-30. No label on it can be read. **Shapes and places are [sourced]; what each one shows is [derived]** from §23, §27 and §28 unless marked. Across and down are percent of the two center panels taken together, from the top left; good to about 2.

| Item | Across, down | Shows |
|---|---|---|
| Starboard boiler, black cone; level gauge in its top | 12, 40; 11, 31 | boiler level |
| Port boiler, same | 46, 40; 46, 31 | boiler level |
| Tall gauges above the starboard boiler, 2 | 11 and 16, 13 | steam flow, pressure [estimate] |
| Tall gauges above the port boiler, 3 | 49, 7; 46 and 49, 18 | same, and one more, not known |
| Pressurizer, black dome; gauge with four pointers on top | 30, 36; 30, 26 | level and pressure [estimate] |
| Round dials each side of the pressurizer; tall gauge at its left | 20 and 36, 36; 24, 35 | not known. The dials are blank plates today |
| Reactor, large black block | 28, 61 | |
| Round dials beside the reactor, 2 each side, and 1 below | 15, 20, 36, 41 at 60; 28, 79 | not known. Blank plates today |
| Twin gauge right of the reactor | 36, 71 | shield tank temperature and level (§28.3) |
| Three round dials, stacked, at each side edge | 3 and 54, at 61, 70, 79 | pump currents and loop flow [estimate]: two pumps and one flow for each loop would make three |
| Lamps in rows between the boilers and reactor | - | gate valves and pumps, a pair or three for each |
| Two pistol switches | 2 and 5, 94 | not known |
| Counting meters, 3, with lamps above and buttons below | 14, 20, 26 at 94 | channels 1 and 2; 3 and 4; 5 to 7. Lamps: 2, 3, 4 |
| Power meter, 4 lamps above, 3 buttons below; empty square beside it | 46, 93; 50, 93 | channels 8 to 10. **One meter in 1960, three later** (§27.2). Draw three |
| Large round gauge | 65, 13 | main steam pressure |
| Twin white-bar gauge in a black turbine shape | 85, 34 | high and low pressure turbine [estimate] |
| Two round holes; two large boxes, open | 71 and 87, 90; 79 and 95, 87 | telegraph, shaft speed, recorders: not fitted yet |

- **Desk, panel 3:** three rate meters under the counting meters, one more below them; then **five dials in a row, one for each rod group A to E** (§23.4).
- **Desk, panel 4:** throttle quadrant with two slots, under the first round hole.
- **Panel 5:** a large dark dial, top left, not known; the bus mimic; **four round dials under it**, two generators and two diesels; along the bottom **ten tall gauges** with two to four pointers each (tank levels, §27.2) and twelve lamps at their left.
- **Panel 1:** the 21 dials in rows of 3, 5, 5, 5, 3, as in 3.1.

### 3.4 Phone screens and small windows

One panel at a time, swipe between them. The alarm strip folds to a count and the newest three. **Scram is always on screen**, on every panel.

---

## 4. Controls

"Step" is the engine build step (E 12) in which the control first works. **Engine step 1 has no panel:** it has no instruments, protection or real steam plant, only a bench page. By-hand positions work from step 2; **every "auto" position works from step 3**. **New** marks a command the engine spec's list (E 8) does not have yet; section 9 collects them.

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
| Heater banks 1 to 5 | off, on, auto; bank 1 varies smoothly | `heater_bank` | a pair of lamps for each bank | 2 |
| Spray | hand, auto | `spray` | pressure falls; nothing with pumps off, unless emergency cooling feeds it through DK-25 (E 5.5) | 2 |
| Relief isolation PR-2V | open, shut | `relief_block` | | 2 |
| Pressurizer level selector | two positions | **new** `pzr_level_select` | which level gauge is read | 2 |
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
| Reactor power recorder | 0 to 150 % [estimate] | E | 6 | 2 |
| Average temperature | not read. Use 450 to 550 °F [estimate] | E | 3 | 2 |
| Hot and cold leg, each loop | existence on the console not confirmed. Use 0 to 600 °F [estimate] | E | 3 | 2 |
| Primary pressure | not read. Use 0 to 2,500 psig [estimate] | P* | 3 | 2 |
| Pressurizer level | not read. Must pass 12 and 43 in. Use 0 to 60 in [estimate] | P* | 3 | 2 |
| Loop flow, 2 | 0 to 125 % (unit inferred) | P* | 3 | 2 |
| Pump current, 4 | 0 to 600 A, crowded at the top | E | 3 | 2 |
| Boiler level, 2 | -15 to +15 in, zero in the middle | P* | 3 | 2 |
| Boiler pressure, 2 | 0 to 1,000 psig | P | 3 | 2 |
| Steam flow and feed flow, each boiler | 0 to 160 thousand lb/hr (inferred) | P | 3 | 2 |
| Main steam pressure, large round | 0 to 1,000 psig | P | 4 | 2 |
| Shaft speed, with revolution counter | 120 astern to 120 ahead | E | 4 | 2 |
| Condensate pump pressure | 0 to 200, unit not given | P | 4 | 2 |
| Generators / diesels | 0 to 3,000 / 0 to 1,500 kW | E | 5 | 2 |
| Bus voltage / shore feeder | 0 to 600 V / 0 to 1,000 A | E | 5 | 2 |
| Filter pressure drop | 0 to 30 psi | P | 2 | 2 |
| Shield tank temperature; shield surge tank level | 0 to 200 °F; inches | P | 3 | 2 |
| Containment pressure, temperature, humidity | not read. Pressure must pass 5 psig | P | 2 | 2 |
| Letdown flow; seal to reactor pressure difference; seal booster discharge; seal surge tank level; cooling water pressure | not read | P* | 2 | 2 |
| Deaerator level | not read | P* | 4 [estimate] | 2 |
| Control air pressure | not read. Must pass 70 psig | E [estimate], or its own loss could not be seen | 5 | 2 |
| Rod group dials, 5 | 0 to 58 in [estimate] | E | 3 | 2 |
| Boiler level recorder, behind the console | as the gauge | **E** [sourced] | cabinet | 2 |
| Tank levels, a row | not read | P | 5 | 2 |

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
| 42 to 44 (and 41 when read) | abnormal pump current: P4, P1, P2 (P3) | 250 A | 2 |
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

**No set point read:** 79, 80, 84, 85, 87, 88, 90. Not lit until one is found or an [estimate] is put in the alarm table and marked.
**Not in the engine yet:** lubricating oil, rod motor temperature, reactor space fan. Section 9.
**Drawn, lamp test only (P6):** 83, 97, 98, 109 to 118, 119, 131 to 136, 145. The rest of §23.2 is decided when its system is built.
**Window 75 stays blank.** Today's label is a museum joke (§23.2).

### 6.3 What these set points would do in our plant

Checked by arithmetic against the engine spec. **These matter before anyone builds the alarm table.**

| Finding | Numbers |
|---|---|
| **Three windows are lit whenever she runs at full power**: 48, 64, 81 | 80 MW needs 307,400 lb/hr: 153,700 per boiler against alarms at 142,000 (48, 64), and 307,400 against about 275,000 (81). Even the 1962 trial at 76 MW, 141 and 148 thousand, lights one side |
| The likely reason | the tags may date from years when she sailed below full power [estimate]. **Use the tags and accept the lit windows until a 1965 value is found**; do not invent one |
| Hot shutdown is close to the boiler pressure alarm | 731 psia is 716 psig, 34 under the 750 alarm |
| Loop flow alarm, 42 % | one pump per loop at full speed gives 58.5 % and four at half 54.5: both clear. **One per loop at half speed, 30.8 %, alarms both loops** |
| One loop running always alarms the idle loop | expected |
| Pump current alarm, 250 A | **normal current is in neither document.** If a full speed pump draws more, windows 41 to 44 are lit too. Find it before building |

### 6.4 Radiation cabinets

13 channels, ranges and highest allowed alarms in §30.1. Not in windows 40 to 146. One panel: 13 meters, one lamp each, a selector for the sampled point of 10 and 11 that shows **where the Outside Man last set it**. Use the RM-83 channel numbers. Step 2 for channels 5 to 11, step 3 for the rest.

---

## 7. What makes it a good trainer

Test the drawn panel against these before any lesson is written.

1. **Feed by hand:** level, steam flow and feed flow of one boiler in one glance with the regulator. On the ship the gauges are on panel 3 and the regulator on 4, side by side. **On a phone, panel 4 repeats those gauges above the feed station.**
2. **Startup:** counting meter, rate meter, rod handle and Start-Run fit on one screen.
3. **Lose one loop:** both loops' temperatures and flows show side by side, starboard left.
4. **Lose control air:** all pneumatic gauges fall together; the electric ones do not. The pattern tells the player what happened.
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

**Stage B needs the engine interface, which E 12 has in step 3.** Recommendation: move the interface to the end of step 2 (section 9).
**Waste gas** (panel 6) has no engine system and is not in a stage. Blank plate.

**Checks to write with it**
- Every control sends a command the engine accepts, and every accepted command has a control, a phone job or a line saying why not.
- Every gauge names a published **reading**, none a truth field. Prove it by failing the instrument.
- Every window with a set point lights when its reading is driven past it, and clears.
- Killing control air drops exactly the gauges marked P.
- At 360 px wide, Scram is visible on every panel and no label is under 12 px.

---

## 9. What the engine spec must add

| Need | For |
|---|---|
| Commands: `rod_sequence`, `rod_lockout`, `rod_mode`, `fast_insert_stop`, `channel_select`, `pzr_level_select`, `cw_valve`, `booster_pump`, `valve {tag}`, `station_select`, `telegraph_answer`, `service_pump`, `air_compressor`, `evaporator`, `alarm_ack`, `alarm_silence`, `alarm_reset`, `outside_man {job}` | section 4 |
| Readings: pump current for each pump; carriage position apart from rod position; startup rate for each counting channel; accumulator gas for each rod; reason a pump start was refused | sections 3 to 6 |
| `pneumatic` or `electric` for each reading of section 5 | rule 4 |
| Alarm data as one table: window, reading, direction, set, clear, step | section 6 |

| Engine interface at the end of step 2, not in step 3 | section 8 |
| Reactor space fans, boards B-109-1 and 2, rod oil motor heat (the hidden failure, §27.4); lubricating oil pressures | phone jobs, windows 79, 85, 86, 93 to 96, 144 |

`inject_failure` and `set_instrument_failure` belong to the instructor's page and have no control here.
Alarm commands belong to the control layer, not the engine. The names are proposals.

---

## 10. Not known

| Item | Now | What would settle it |
|---|---|---|
| Windows 1 to 39 and 41 | blank | control room panorama and photos (`NSS_DOWNLOADS.md`: `photos_control_room`, `tour/`) |
| Scales of average, hot and cold temperature, primary pressure, pressurizer level | [estimate] | same photos, close up |
| The two rod handles; rod speed positions; temperature reset button | one handle; 5 to 15; not built | same; CRD-86 |
| Pump card beside Start-Run | use the table in E 6 | sharper photo |
| Panel 6 switches | emergency cooling only | same |
| Data display point list | none | the Operating Manual, Volume 1 or 2 |
| Seven round dials removed after 1960 | places known (3.3), labels not | a sharper copy of the factory photo; HAER sheet 18 |
| Which gauges were pneumatic | section 5 | instrument list; Operating Manual |
| Alarm sequence, first out, horn | common practice | Operating Manual Volume 2 (alarm responses) |
| 1965 alarm set points | the later tags | "Set point list standard" (`NSS_DOWNLOADS.md` list C) |
| Exact place of gauges on panels 2, 5 and 6 and the desks | center panels known to 2 % (3.3) | HAER sheet 18, 3/4 in to 1 ft: true shapes and places |
| Normal pump current | not known | pump data; a photo of the gauges at power |
