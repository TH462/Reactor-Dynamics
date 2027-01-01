# NS Savannah engine spec (NSS)

**Status: APPROVED by Tim, 2026-12-30 (draft 4). Independently reviewed in three rounds, then once in full against the source pages (§47), then walked through against every ship's procedure in hand (`nss_manual/MISMATCHES.md`). Decisions ruled 2026-12-29. DESIGN ONLY, nothing is built.**
Standing ruling *(OWNER RULING, 2026-12-24: "Add it as an issue and save info on the Savannah. This will be the next plant after we finish the current plant. This might be a good candidate to copy completely with two loops and fewer simplifications than our current plant.")*, issue #975. This document does not start the build.

**Release target** *(OWNER, 2026-12-31: "The Savannah will get uploaded to the site with 1.13 or 1.14.")*: which of the two is open. What a player needs first (starting points, a whole trip from the console, guidance) goes ahead of the remaining gauges.

**Where the rules in section 3 came from:** Claude's reasoning, put to Tim as four picks and approved 2026-12-29 ("Update the spec"). The seven items in section 1 were ruled 2026-12-29. More rulings are in 1.1.

**Source record:** `Blueprint/NS_SAVANNAH.md`. "§18.3" below means section 18.3 there; "Part 2 §6" means that part's own section 6. The record keeps old values beside corrections. **Where it and this spec differ, this spec wins.** Do not take a number from the record without checking here first.
**Proof:** `node tools/nss_checks.js` runs the numbers below on the repo's own water properties. "CHECK" marks a result from it. It is a small check model, not the engine and not a gate. **It shares its inputs with this spec, so agreement shows the arithmetic is consistent, not that the ship behaved that way.**

**Code letters used here:** L0 to L6, the build layers of the current engine (L0 water properties, L1 geometry, L2 conservation, L3 loop wiring, L4 sources and sinks, L5 systems, L6 casualties). HR, a Hard Rule in `CONTEXT.md` §3. Cents, hundredths of a dollar of reactivity; 100 cents = 0.7509 % dk here.

| Tag | Meaning |
|---|---|
| [ruled] | Tim decided it, with a date and his words. No plant number has this tag |
| [sourced] | printed in a ship's paper or report; the § says where |
| [derived] | worked out from sourced numbers by a stated rule |
| [estimate] | no source. Listed in section 13. Must be visible in the code as an estimate |

Units: US first, SI in parentheses. Engine internals stay SI. psig is gauge, psia absolute.

---

**Changed in draft 3.** Wrong in draft 2 and now fixed:

| Where | Draft 2 | Now |
|---|---|---|
| 5.11 | isolation left out the steam stops and feed | draft 3 shut both; **draft 4 leaves both open again**, on the 1964 licence (5.11) |
| 5.3 | group A lost worth between 25.5 and 27 in, right where it is parked | one curve, from the ship's calibration |
| 5.2 | fuel feedback counted twice; the coefficient jumped at 508 °F | the ship's table is the **total**; the A group effect is its own term |
| 5.6 | 11.5 in of swell needed more steam than the boiler holds | 8,500 lb of water, not 9,700, and the drum's real size: surface about 56 ft², not 70 (5.6) |
| 4.2 | the pumps sat before the wrong pipe section | sections renamed; valve split per node |
| 5.5 | pressurizer steel 12,000 lb | 23,000 lb, from the wall sizes and the 154 ft³ volume; spray and heat loss ranges are wider |
| 11 | limits sat just outside the check model's own misses | limits come from how well the ship's data can be read (11.0) |
| 12 | tests needed parts built in later stages | three build steps; pressure zones come after T1 |
| 4.2, 4.4 | no heights; one flow direction in the core | heights from the HAER drawings; four paths inside the vessel that can each reverse when the pumps stop |
| 4.4 | the design coastdown was called sourced, as if the ship had done it | marked as a calculation; the ship's slower trace is explained by a slow gauge and is now a test (R4b) |
| 6 | "insertion of one control rod" not understood | one rod scramming alone scrams the reactor |

---

## 1. Decisions, ruled

**All seven recommendations below are accepted; number 7 was looked at again on 2026-12-30 and stands** *(OWNER RULING, 2026-12-29: "they look good.")*, in answer to "Do you accept all seven recommendations, or do you want to change any?"

| # | Question | Recommendation | Why |
|---|---|---|---|
| 1 | Which year? | **1965: 80 MW, core I** | The procedures in hand (SOP 1104, SOP 1101) are from then, and trips and limits exist for it. **Declared mix:** the physics is the fresh core of 1962. By 1965 it had burned for three years, so the real rods stood further out |
| 2 | How are rods run at power? | **By hand.** Automatic exists as a "design intent" option, off at start | RC-04 says manual. Automatic was never tested in 1962 |
| 3 | How real is the boiler level? | **Shrink and swell in the physics**, one step past the current engine | It is the main skill in hand feeding, and the level program itself gives the size of the swell (5.6) |
| 4 | Ship motion? | **Straight line only**: speed, shaft, reversal. No steering in version 1 | Bridge orders drive the plant. Turning does not |
| 5 | Reuse the current engine's code? | **Share only what needs no change** (L0 water properties). Core, kinetics and pressurizer are her own copies (3.4); the core runs once per pressure zone (4.6). Never plant numbers | The rest is one loop, boron and Ginna numbers |
| 6 | How much of the auxiliaries? | Purification, seals, cooling water, emergency cooling and electrical as **working systems**; waste, hydrogen, sampling as **tanks, lamps and working switches** | The first group drives real casualties. The second is simple, but every switch must do something the player can see (3.2) |
| 7 | Which pumps are Westinghouse? | **None at start: the four original Allis-Chalmers pumps.** A setup option swaps any pump, as a harder variant *(OWNER RULING, 2026-12-30: "Yes", to switching back to the originals, after asking "If we don't have info for the Westinghouse pumps why not go with the originals?")* | All pump data in hand is theirs, the procedures use their limits, and they were in the ship until June 1965. After that, four spares, probably Westinghouse [derived] §46 |

### 1.1 Ruled 2026-12-30

| Point | Ruling |
|---|---|
| Separate pressure for a shut loop | **stays in version 1** *(OWNER RULING, 2026-12-30: "Keep it")*. Built after T1 passes, as recommended with the question. "Passes" is read here as the step 1 condition in 11.3: right behavior, and a written cause for each number that misses |
| Build order | **three steps**, not eleven stages *(OWNER RULING, 2026-12-30: "Three steps sounds more reasonable. Make the changes")*. See section 12 |
| Limits for T1 | **set from how well the ship's curves can be read**, before the next engine run; what misses, misses *(OWNER RULING, 2026-12-30: "Sure", to that recommendation)*. See 11.0 |
| Normal sea power | **70 MW** (`at_sea`), the usual starting point. 80 MW is the licensed limit, for the player to push to *(OWNER RULING, 2026-12-30: "I agree with all three.")*. In her first commercial year she reached 72, and 74 was the highest usable (§42.1): just where the steam flow alarms sit, 142,000 lb/hr per boiler. So `full_80` starts with windows 48, 64 and 81 lit |
| 1966 main feed pumps | **a setup option** (same ruling): remote start from the console, same capacity [estimate]. Panel spec P9 |

---

## 2. What is different from the current plant

Read this before reusing any habit from the current PWR.

| Current plant (SLS-100) | Savannah |
|---|---|
| One loop, one pump | **Two loops, four pumps**, two speeds, with gate valves that can isolate a loop |
| Boron trims reactivity | **No boron in normal running.** Boric acid is a last resort, about 5 hours to work |
| Core flow is one pass, up | **Three passes**: up the shields, down the outer 16 elements, up the inner 16 |
| Pumps coast down slowly | **Canned pumps, almost no inertia**: 40 % of flow gone in half a second |
| Drives a generator | Drives a **shaft**; generators are small and separate |
| Average temperature follows load | Average temperature is **constant at 508 °F at every power**; steam pressure falls as load rises |
| One pressure for the whole primary | **Up to three**: the reactor side, and each loop when its gate valves are shut (4.6) |
| Plant Modes 1 to 5 | **Not used.** The ship had a START / RUN switch and named conditions: cold, hot shutdown, in port, at sea |
| Trips lean on many signals | **No scram on boiler level** is known. The operator must act |
| Safety injection | **None.** Makeup is small. A big leak is answered by isolating and by containment |

**Do not copy a value from `engines/pwr/` or `engines/pwr2/`.** Structure may be copied; numbers may not (`DESIGN_CRITERIA.md` §5.1).

---

## 3. Build rules

### 3.1 Project rules that apply

| Rule | Here |
|---|---|
| HR1 | every trip, alarm and automatic action reads an instrument |
| HR2 | the engine makes no control decisions. Spring safeties, check valves, rod seals and accumulators act by themselves: that is physics, not control. **The pilot relief PR-3V does not:** the pressure controller sets it (§20.7), so it reads an instrument |
| HR3 | set points are data |
| HR4 | truth and readings are separate |
| HR5 | commands go down through the layers. **The panel never calls the engine directly**; the bridge telegraph is an input too, and takes the same path |
| HR6 | instrument lag runs inside the time step |
| HR9 | the ship is the ground truth. A test, lesson or panel never changes the plant |
| HR10 | tests come from the ship's records, not from what the engine does |
| HR11 | "ruled" needs Tim's words and a date |
| HR12 | claims about behavior are measured |
| Manual first | every controller is tested off before it is tested on |

### 3.2 Project rules changed for this plant

| Rule for the current PWR | Here | Why |
|---|---|---|
| One pressure for the whole primary | **up to three pressure zones** | gate valves can seal a loop |
| Share almost no code between engines | **share only math that needs no change; copy the rest; never plant numbers** | the old rule kept the first PWR engine frozen as a comparison copy. There is no such copy here |
| Every number sourced or derived, none estimated | **estimates allowed if tagged [estimate] and listed in section 13** | some of the ship's numbers do not survive |
| Drop a control if it may confuse the player | **every real control stays on the panel, and every one works.** The Learning view may be simpler | "copy completely" (ruling above). No dead switches: one that does nothing visible is not built until it does |

### 3.3 Project rules that do not apply

- The PWR curriculum, its pacing goals and its "operator's plant" character. **Savannah needs her own set before lessons are written.** Not needed for the engine.
- Modes 1 to 5, and anything keyed to them.
- Boron, safety injection, residual heat removal and turbine load control as the current plant has them.

### 3.4 Rules for this build

1. **Files:** `engines/nss/nss_*.js`. **Namespace:** `RD.nss`.
2. **What must change is copied, not shared** *(OWNER RULING, 2026-12-30: "If we need to change code Savannah should probably have its own version.")* The Savannah gets her own core (`nss_core.js`), kinetics and pressurizer, started as copies. **No file of `engines/pwr2` is edited for her.** Read from there only what serves her unchanged: `water`, `vtable`, `chokedFlux` in `pwr2_break.js` (B1 and the relief valves). If one of those ever has to change, copy it too. Each copy names, at its top, the file and commit it came from: **a later fix to the PWR's math does not arrive by itself**, so compare at the start of each build step. In the kinetics copy, `advance` gets the ship's delayed neutron data (the exported `expm` is the slow form).
   **Three things in the core copy to change:**
   - `WALL_FILM`, the steel to water heat transfer, is one fixed table with an open PWR number in it. Give it her own.
   - `drivers.ring`, which steadies a step when steam is swept by water, handles **one** ring. Two loops cannot use it, so flashing runs on the plain step. That step once swung an open break from 25.7 to 3.5 psia and then up 660 psi. Test B1 looks for this.
   - `P_JUMP_MAX`: the core **freezes the plant for good** if pressure moves more than 290 psi (2.0 MPa) in one step. That limit was set on the PWR with its pressurizer. In a rough trial at 0.02 s, a break the size of the 12.56 in pipe froze it at the first step; at 0.005 s it ran down cleanly. Make it an input, and split the step.
3. **Time step** 0.02 s, protection every 0.1 s, as the simulation service has it. **Fast-forward uses 0.5 s**: one boiler tube cell holds 0.22 s of flow, and the 5 ft³ cold leg end 0.21 s, so the loop must split its own steps. The PWR does this in `pwr2_loop.js`, which is not reused.
4. **Kinetics is solved analytically**, never by small steps: `PWR2_PHYSICS.md` §15 is the record of why. Prompt lifetime here is 27 microseconds, so the same trap applies.
5. Every number in code carries its tag and its § reference.
6. **Operator rules are not interlocks.** If the ship let a man do it and then scrammed, so does the sim.
7. **The ship's procedures beat the 1960 to 1962 design papers**; measured results beat calculated ones.
8. **Where trips and controllers live:** `layers/control/nss_control.js`, and nowhere else. The PWR also has trips inside its engine and runs two protection systems at once; do not copy that. Register the engine in `engineCtor` (`layers/simulation_service.js`) and add it to `test/run_hr3.js`. **What this means for equipment, 2026-12-30** [design choice]: reactor protection and every controller of the console live there. A device that is part of a machine (protective relay, automatic start switch, transfer switch, self-acting valve) stays with its machine in the engine, but reads its own named sensor, which can fail.
9. **A test that misses is a finding.** Do not tune a [sourced] number to pass. Only [estimate] values may move, and only with a note.

| Layer | Reuse |
|---|---|
| L0 water properties | as is. CHECK: heat balance, saturation and no-load pressure all land |
| L2 conservation core | **one instance per pressure zone** (4.6), her own copy, after the three changes above. Speed is fine: 31 nodes cost about 27 microseconds a step, 11 nodes 10 |
| L1, L3 | **new**: section 4. The current ring solver assumes one closed loop, so do not extend it |
| Pressurizer | the PWR's has the layered wall that 5.5 asks for, tangled with its own constants, heaters and spray. **Copy it** and put her data in |
| Decay heat groups, instrument failures, fault injection (`test/mut_flags.js`) | method as is, own data |
| L4 to L6 | new. Formulations may follow the current engine (analytic kinetics, two-region pressurizer); constants may not |

---

## 4. Primary system

### 4.1 Rated point

| Item | Value | Tag |
|---|---|---|
| Rated power | 80 MW thermal | [sourced] §16.1 |
| Primary flow, 4 pumps at full speed | 9.38 million lb/hr (1,181.9 kg/s) | [sourced] measured 1962, §2 of Part 2 |
| Average temperature, all powers | 508 °F (264.4 °C) | [sourced] §16.1 |
| Reactor inlet / outlet at 80 MW | 495.7 °F (257.6 °C) / 520.3 °F (271.3 °C) | [sourced] 1264 |
| Pressure, normal | 1,735 psig (12.06 MPa); steady band 1735 to 1765 psig | [sourced] §18.1 |

CHECK: that flow and those temperatures carry **79.7 MW**.
**Do not use** 494.6 / 521.4 °F with 80 MW. Those belong to the 74 MW design (Part 3, section 2).

### 4.2 Nodes

Volumes are **derived from the 1260 transit times** at 8.63 million lb/hr. No drawing gives them directly.

| Node, in flow order | 1260 name | Transit at 4 pumps, s | Volume | Notes |
|---|---|---|---|---|
| Pump leg and inlet, per loop | boiler outlet to 1st pass | 1.36 | 32.8 ft³ (0.93 m³) each | **contains** suction, both pumps, check valves, cold leg gate valve, inlet. **Two nodes, 28 and 5 ft³, split at the gate valve** (4.6) |
| Pass 1, shields | 1st pass | 4.15 | 200 ft³ (5.66 m³) | up; mixing volume for the two loops |
| Pass 2, outer 16 elements | 2nd pass | 0.62 | 24.5 ft³ (0.69 m³) | **down** |
| Turn, lower plenum | 2nd to 3rd pass | 3.38 | 145 ft³ (4.11 m³) | |
| Pass 3, inner 16 elements | 3rd pass | 0.77 | 27.6 ft³ (0.78 m³) | up |
| Upper plenum | 3rd pass to reactor outlet | 7.32 | 363 ft³ (10.28 m³) | bypass rejoins here |
| Hot leg, per loop | reactor outlet to boiler tubes | 1.66 | 41.2 ft³ (1.17 m³) each | contains the hot leg gate valve and the boiler inlet head. **Build it as two nodes, 26 and 15 ft³, split at the valve** (4.6) |
| Boiler tubes, per loop | boiler tubes | 1.78 | 43.5 ft³ (1.23 m³) each | CHECK: 812 tubes of 25 ft give 40.7 ft³ |
| Boiler outlet head, per loop | tube outlet to boiler outlet | 1.56 | 37.7 ft³ (1.07 m³) each | |
| **Total** | | 22.60 | **1,070 ft³ (30.30 m³)** | |

- The safety report's primary volume is 1,290 to 1,375 ft³ with 62 in the pressurizer. That leaves **about 160 to 240 ft³ not in the flow path**: head dome and corners. Model as one dead volume of 200 ft³ (5.66 m³) on the upper plenum, exchanging 150 gpm with it at full flow, in proportion to flow: about 10 min to turn over [estimate]. Run T1 at 5 and 30 min too. SA1 Figure 24 shows about 125 ft³ of it: the head, above the upper baffle. An arrow there shows a small flow through it.
- Split the shields and boiler tubes into at least 4 and 8 cells. One cell each smears the transport delay.
- **Elevations** [derived], scaled from HAER sheets 15 and 16 (1/2 in to 1 ft), read 2026-12-29. Zero is the outside bottom of the reactor vessel. **Good to about 0.5 ft.** CHECK: the sheet gives 11.5 ft from exchanger to drum, and the builder's drawing prints 11 ft 6 in; inlet to outlet nozzle is 14.0 ft here and 14.2 on SA1 Figure 24.

| Point | Height, ft | m |
|---|---|---|
| Reactor inlet nozzles (cold leg), center | 3.6 | 1.1 |
| Active core, 66 in: bottom / **center** / top | 9.2 / **11.9** / 14.7 | 2.8 / 3.6 / 4.5 |
| **Boiler heat exchanger, center** | **12.9** | 3.9 |
| Pressurizer inside, bottom / top | 16.5 / 28.1 | 5.0 / 8.6 |
| Primary pump casings | 16.5 | 5.0 |
| Reactor outlet nozzles (hot leg), center | 17.6 | 5.4 |
| Boiler drum, center | 24.4 | 7.4 |

  The core center comes from SA1 Figure 24, with the active length taken as centered in the fuel element [estimate].

### 4.3 Core flow split (1260, and McCready's sketch agrees)

| Path | Share of vessel flow |
|---|---|
| Through the fuel region | **88 %** (7.60 of 8.63) |
| Bypass, inlet to outlet | **12 %** (1.03) |
| Inside pass 2: elements / leakage | 7.05 / 0.55 |
| Inside pass 3: elements / rod channels | 6.30 / 0.75 |

Rise across the fuel is therefore about 14 % larger than the loops show.

### 4.4 Pumps and loops

Port loop: boiler PS-E1, pumps P1 and P2. Starboard: PS-E2, pumps P3 and P4.

**One pump law fits every measured combination.** Flow in thousands of gpm at 496 °F, head in feet:

```
pump, full speed:  H = 346 - 5.78 q^2        (half speed: 86.5 - 5.78 q^2)
loop loss:         0.661 Qloop^2
vessel loss:       0.097 Qvessel^2
check valve on each pump: shut, except a small hole
```
[derived] from the 202 ft rating at 5,000 gpm and the five flows in §14.3.

| Pumps, full speed | Source, % of full | Law, % of full | Law, gpm per pump |
|---|---|---|---|
| 4 | 100 | 100 | 5,900 |
| 3 | 82 | 81 | 6,080 pair, 6,950 alone |
| 2, one per loop | 61 | 61 | 7,130 |
| 2, same loop | 53 | 53 | 6,270 |
| 1 | 31 | 31 | 7,280 |

This also explains the ship's odd rule against running a pump above 7,000 gpm (§18.3): only pumps running alone in a loop get there.
**The Source column is the 1960 design figure.** The ship's own measurements (Reactor Systems Tests Table VI-D1, p 127, 508 °F) are 58.5 % for one pump per loop, 54.5 for four at half speed, 30.8 for one per loop at half speed. The law gives 60.4, 50.0 and 30.2. **Half speed is the weak spot:** four pumps at half move 9 % more than the law says. The same page puts full flow at 9.67 million lb/hr; we keep 9.38, which the 80 MW heat balance supports (4.1).
**CHECK on a case it was not fitted to:** one pump at full and one at half speed, in different loops, puts **7,219 gpm** on the full one. That is the very case the ship says to watch, between 7,000 and 7,250.
**The hole:** each check valve leaks a little backward and keeps an idle leg warm (§22.6, §14.5). Size not known; use 1 % of pump flow [estimate].

**Coastdown** after losing all pumps, % of full flow: 57 at 0.5 s, 35 at 1, 20 at 2, 13 at 3, 7 at 5, 3 at 9. Fit loop inertia to this curve. It is a **design calculation**, not a measurement: Safety Assessment IV Figure 18, scan 98, read again 2026-12-29. The copy of it drawn on the test report's Figure 9 is lower in the first second (about 47 at 0.5 s); the original is used.
**The ship measured a much slower one** [sourced], Reactor Systems Tests Figure 9 (p 128, PDF p 135): 97 at 0.5 s, 86 at 1, 63 at 2, 50 at 3, 39 at 4, 30 at 5, then a sudden drop to 0 at 6.3 s. The report takes that as real flow. **We take it as a slow gauge [estimate].** No source gives a lag. The gauge reads pressure drop across the boiler (same report, p 41):
- CHECK: the design curve, read through a differential pressure gauge with a **1.6 s lag on the pressure difference** (flow squared), stays within 3 points of the ship from 0 to 5 s. With the test report's copy of the curve the best lag is about 1.9 s.
- Water inertia alone gives a time constant of 0.4 to 0.9 s for 60 to 140 ft of pipe per loop. The ship's curve, as real flow, would need about 3 s, and canned pumps have no flywheel.
- Against it: at 6 s the gauge should read about 20, and the ship's read 17 and then dropped to 0 at 6.3 s. Neither reading explains that drop.

So the engine's flow falls fast and **the flow gauge lags 1.6 s**. If this is wrong, the engine is too severe on loss of flow, not too mild.
CHECK: inertia and flow loss alone come within 3.4 points of it.
**Natural circulation, pumps off. There are two paths, and the engine needs both.**
1. **Through the loops: weak.** The boiler sits only **about 1 ft above the core** (4.2). CHECK, a hand balance with both loops open and the stopped pumps resisting as in the pump law: **0.9 to 1.6 % of full flow** for 0.8 to 4 MW, with a rise of 27 to 78 °F across the core. Without the pumps' resistance, 1.2 to 2.1 %. The height is known to 0.5 ft. **All of it assumes the check valves swing open on about 0.02 ft of head [estimate].** If they stay shut, loop flow is near zero.
2. **Inside the vessel: this is what protects the fuel** [sourced], 1260 section 6.5.1 (PDF p 79): water goes **up through both the second and the third pass, and down through the control rod channels.** So flow in the outer 16 elements **reverses**, hottest channels first. **As built:** the hottest channels turn at 4.2 to 4.8 s; the pass as a whole does not turn within an hour, for the loops' 1 to 2 % still goes down it (declared miss). The studies put the reversal of the **hot channel** at 6 s (68 MW, 3 pumps, 4 s scram; 1260 PDF p 81) and 5 s (80 MW, 4 pumps, 4 s scram; 1264 PDF p 26).

**Build it so** [sourced layout: UFSAR Rev VI 6.1.3, PDF p 71; 1260 PDF p 79]. Pass 2 does **not** open to the upper plenum. Its top is a turnaround manifold, fed by pass 1. Four paths, each with its own flow that may change sign:

| Path | From | To | Normal flow, million lb/hr of 8.63 (4.3) |
|---|---|---|---|
| Pass 2 elements | turnaround | lower plenum | 7.05, down |
| Pass 3 elements | lower plenum | upper plenum | 6.30, up |
| Rod channels | lower plenum | upper plenum | 0.75, up |
| Bypass orifices, 1.03, and leakage at the top of the fuel, 0.55 | turnaround | upper plenum | 1.58 |

- CHECK: 7.05 down equals 6.30 + 0.75 up, so the 0.55 pass 2 leakage never reaches the lower plenum. Reactor Systems Tests p 146 puts that leak between passes 2 and 3, on top of each fuel channel. The 0.55 joining the upper plenum is [derived] from this.
- **With the pumps off:** up pass 3, down the rod channels; and up pass 2, through the orifices to the upper plenum, down the rod channels.
- **Resistances** [derived], from this split at the vessel loss of the pump law. Share that loss between pass 2 and pass 3 by element flow squared, 56 to 44 [estimate]; the orifices see the sum.
- **Rod channel volume** 3.3 ft³ (0.09 m³) [estimate]: the same water speed as the elements. Take it from the dead volume.
- A core with one fixed flow direction cannot do this.
No ship test of either path is in hand.

| Item | Value | Tag |
|---|---|---|
| Pump electrical load, 4 running | 1,024 kW with the rest of the primary system at sea | [sourced] §14.4 |
| Pump heat to water, 4 running | 600 kW | [sourced] §12.6 |
| Letdown heat, 20 gpm | about 1.26 MW leaves by the letdown coolers | [derived], from the 520 °F hot leg to 110 °F. **Twice the pump heat: do not leave it out at port load** |
| Gate valves, travel | hot leg (reactor outlet) 1 min, cold leg (inlet) 4 min | [sourced] §14.5 |
| Isolated loop | a one-way bypass (PR-10V, PR-11V) lets expansion out to the reactor side | [sourced] §21.1 |
| Pump without cooling water | seizes after **15 min at full, 30 min at half** (Allis-Chalmers, all four at start). Westinghouse option: 4 and 20. The pump make is data, one entry per pump | [sourced] limits, §28.2; seizure itself is an [estimate] |

### 4.5 Metal

**Rewritten 2026-12-30, before the engine had run T1.** The first version took a total of 105,000 Btu/°F and put 42,400 of it in the shields. The shields cannot hold that. The steel is now counted part by part, at 0.13 Btu/lb-°F.

| Part | Weight | Btu/°F | Touches | From |
|---|---|---|---|---|
| Shields and core barrel, stainless, 1, 2 and 1 in thick, wet on both sides | 1.70 m³, 29,700 lb | 3,900 | pass 1 | volumes [sourced] decommissioning report 2006 Table D.2 (`marad/6291`, PDF p 121); thickness SA1 PDF p 175 |
| Basket, nozzles, grid plates, baffles, shrouds | 1.43 m³, 24,900 lb | 3,200 | half lower, half upper plenum [estimate] | same table |
| Vessel, carbon steel, 98 in inside, wall 6 1/2 in, heads 6 in, 26 ft 10 1/2 in high | about 212,000 lb | 28,000 | **54.9 % pass 1** (bottom head, barrel up to 14.7 ft), **45.1 % upper plenum** (barrel above it, top head) | [derived] from those sizes, 15 % added for flanges, spread evenly; all of it at the head joint would make the plenum's share 52 % |
| Boiler tubes, **per loop** | 812 of 3/4 in | 1,300 | boiler tubes node | [derived] |
| Boiler shell and drum, **per boiler** | 44,100 lb whole boiler, less tubes and heads | 3,500 | **the steam side**, at drum temperature | weight [sourced] SA5 Part 1 PDF p 264; split [estimate] |
| Pipes, pumps, valves, boiler heads, **per loop** | 16 1/4 x 1 3/8 in and 11 x 1 1/8 in stainless pipe; two pumps at 10,000 lb [estimate] | 5,000 | its own loop | pipe [sourced] UFSAR PDF p 87; the rest [estimate], good to 40 % |

**Total about 55,000 Btu/°F, not 105,000.** K's "primary heat capacity about 200,000 Btu/°F" (§15.3) does not say what it counts. Water, 62,000 primary and 22,000 in the boilers, plus this steel makes 139,000. **The difference is open.**

- **Conduct heat into the real thickness,** in layers. The vessel wall is 6 1/2 in: its inner inch answers in seconds, the whole of it in 10 to 15 minutes. A single 120 s lag is wrong for it. Measured against a slab worked out separately: 6 layers give back 69 % of the wall's heat at 10 s, 20 layers 96 %. Use 20 for the wall, 6 for the shields, 10 for the 1 3/8 in loop steel (3 gave 76 %).
- **Water films** [derived], W/m²K at full flow: shield annulus 5,300 (0.90 m/s, 0.18 m hydraulic diameter), upper plenum 1,350. The boiler tubes' 34,000 is for the tubes only.
- **What this does to T1** (paper model, one lag per lump): power at 2, 3 and 4 min becomes 16.1, 11.4 and 10.1 MW against the ship's 18.5, 13.5 and 11.7. **It misses, where 105,000 met.** So the large steel was covering for something else, not proven by T1. Run T1 both ways: this table, and 105,000 as the first version had it (42,400 at 15 s on pass 1, 40,000 at 120 s on the upper plenum, 10,000 a loop at 120 s, 1,300 tubes). Do not pick by which one passes.
- The per loop lumps go with the loop when it is shut (4.6). **They must not trade heat with water on the reactor side,** or heat would cross a shut valve. The 30 ft of hot leg on the reactor side has its own small steel, about 400 Btu/°F, and the 5 ft³ cold leg end about 65 [estimate, wall 3/4 in]. **Lag 30 s, not 120** [derived]: a 3/4 in wall follows the water in 13 s if carbon steel, 35 s if stainless. The 120 s is for thick parts. Count both out of the loop's own steel.
- **Pressurizer steel is extra** (about 3,160 Btu/°F, 5.5). It follows the pressurizer, not the loops.
- The CHECK numbers in this spec still use the first version: two lumps, 45,000 and 60,000, both on the reactor side.

**Do not leave this out.** CHECK, 1962 test, power at 2 minutes: 12.6 MW without steel, 19.2 with it; the ship had 18.5.

### 4.6 Pressure zones: a shut loop is its own system

| Zone | Contents | Pressure set by |
|---|---|---|
| Reactor side | vessel, a short cold leg end and **most of each hot leg**, up to the four gate valves; pressurizer | the pressurizer |
| Port loop | boiler tubes, both pumps, pipe between PS-3V and PS-4V | shares the reactor side **unless both its gate valves are shut** |
| Starboard loop | the same, between PS-5V and PS-6V | same rule |

Letdown, surge line, alternate makeup SL-6V, spray supply and emergency cooling all join on the **reactor side** (§21.2). Shutting a loop never cuts them off.

**Normal makeup SL-121V does not** [sourced] §43.1: it enters the port boiler's outlet plenum, on the **loop side**. With the port loop shut it fills the closed loop, which passes water to the reactor only through PR-10V. The crew must move makeup to SL-6V by hand.

**Volumes, per loop** [derived], of 155 ft³ in all. Valve places from SA1 Figure 15 and HAER sheet 16 (§33), good to about 3 ft³:

| Node | Reactor side | Beyond the gate valves |
|---|---|---|
| Hot leg, 41.2 | **26**: the valve is out by the boiler, about 30 ft of pipe from the vessel | 15 |
| Tubes and outlet head, 81.2 | 0 | 81 |
| Pump leg and inlet, 32.8 | 5: the valve is beside the vessel | 28 |
| **Total** | **31** | **124 (3.51 m³)** |

**Split the hot leg node at the valve,** 26 and 15 ft³. With a loop shut, the 26 ft³ has **no loop flow**, but it is not dead:
- **Port:** letdown and the emergency cooling suction still draw through it, up to where they join. The place is not known; the letdown side is disputed (§28.5). 20 gpm would change the whole 26 ft³ in about 10 minutes.
- **Starboard:** the surge line joins about 20 ft from the vessel. Surges move the water up to there.
- Only the pipe past the last connection stands still. It cools slowly.

**When both gate valves of a loop are shut**
1. Move that loop's nodes, steel and mass into their own conservation system. Total mass and energy before and after must match exactly.
2. Its pumps are off by the console's interlock (`nss_control.js`, step 3; the loop does not enforce it, and the bypass exists for a pump started by accident, SA1 PDF pp 158, 237). Heat still passes to or from its boiler by the no-flow heat transfer: 11 % of full UA, the floor in 5.6 [estimate].
3. **Warming:** the one-way bypass (PR-10V port, PR-11V starboard) lets water out to the reactor side as soon as the loop is higher. So the loop stays at or just above reactor pressure, and pressurizer level creeps up. **Size: 5 gpm at 25 psi** [estimate], enough for a loop warming 4 °F a minute.
4. **Cooling:** the bypass does not flow backward. Loop pressure falls until the hottest water flashes, then follows the saturation pressure of that hottest pocket. **[estimate]: this assumes tight valves and no pump flush.** The ship did flush stopped pumps, 0.5 to 2 gpm each (§19.1), and that water would hold the pressure up. Build the flush as a flow into the loop and let the result follow.
5. One valve open: the loop still shares the reactor side's pressure, with no flow through it.

**When a gate valve starts to open again**
1. Let water flow through the opening from the higher side. **Do not snap the pressures together.**
2. Merge the zones once they are within 5 psi.
3. The refill comes out of the pressurizer. A loop cooled to the 75 °F start limit takes about 9.4 ft³, near **8 in of level**.
4. The cooler water reaches the core only when a pump runs. That is what the 75 °F rule and the rods-in rule guard against.

CHECK, using the repo's own conservation core as a second system:

| Sealed loop, no bypass | Result |
|---|---|
| Stiffness near 500 °F | **about 107 psi per °F** |
| 50 kW in for 10 minutes | 500 to 506 °F, 1,750 to 2,392 psia |
| 50 kW out for 10 minutes | 500 to 494 °F, 1,750 to 1,073 psia |

So without its own pressure the loop would be wrong within a minute, and without the bypass it would overpressure.
**No gauge for a shut loop's own pressure was found in the record.** The player sees it through pressurizer level, and as a truth overlay.
**Not checked yet:** splitting and joining zones while running, and flashing in a cooling loop.

---

### 4.8 Water left in the vessel

The nodes are mixed steam and water, so **the engine has no water surface**. `loop.vessel` gives the share of the vessel's 960 ft³ that is water, and `level_in`: where that water would stand if it all settled, in inches over the outside bottom (310 = full). Room [derived] from 4.2, pass 1 spread evenly from the bottom to the shields' top, the dead volume over the core: 254 ft³ below the core (6 to 104.5 in), 129 beside it (to 171 in), 577 above. Heights are the cutaway's, good to about 6 in; 4.2 has the core at 110 to 176 in. The top room is some 40 ft³ more than the bare vessel holds there, because the dead volume is an estimate: levels over the core are approximate. **It tells how much water is left, not when the fuel dries:** with pumps running the real mixture stands higher, and after they stop steam collects at the top, which the engine does not do.

## 5. Physics by system

### 5.1 Neutron kinetics, beginning of life (1260) [sourced]

| Group | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Decay constant, 1/s | 3.0890 | 1.1566 | 0.3057 | 0.1134 | 0.0306 | 0.0125 |
| Fraction | 0.000354 | 0.001000 | 0.002958 | 0.001431 | 0.001543 | 0.000223 |

Total fraction 0.007509. Lifetime 2.7e-5 s.
Decay heat: standard fission product groups, about 6 % at shutdown. Generic physics, so any cited set will do.

### 5.2 Feedback

| Effect | Value | Tag |
|---|---|---|
| **Total** temperature coefficient, at 508 °F, A banked | **-3.4 cents/°F**, fuel (Doppler) included | [sourced] measured |
| Moderator alone, for the engine | total less Doppler: **-3.2 cents/°F** at 508 °F | [derived] |
| Moderator split between passes 2 / 3 | 44 / 56 % | [sourced] 1260 ratio |
| Fuel (Doppler), pass 2 / pass 3 | **-0.47e-5 / -1.14e-5 dk per °F:** the report's nominal -0.33 / -0.81, times 1.41 | nominal [sourced] 1260; the factor [derived], next row |
| Power split, pass 2 / pass 3 | 43.6 / 56.4 % | [sourced] 1260 |
| Fuel average rise over coolant | **5.0 °F per MW**, core average; time constant **5.7 s** | [derived] by hand from 1260's pin data (4.2 to 5.0). With nominal Doppler that gives a power coefficient of only -0.87. The report's own model reached -1.2 when fitted to the ship, and of that model it says Doppler "is more powerful" (printed p 82), so the factor goes on Doppler. **That supports this way; it does not prove it:** section 13 |
| Void | -1.7e-4 dk per % void | [sourced] §12.3 |
| Pressure | +0.03 cents/psi at 508 °F | [sourced] §12.4 |

**Total coefficient against temperature, A group in** (cents per °F, all negative) [sourced] §12.4:

| °F | 96 | 182 | 256 | 271 | 323 | 348 | 423 | 475 | 491 | 506 |
|---|---|---|---|---|---|---|---|---|---|---|
| cents | 0.28 | 0.74 | 1.0 | 1.2 | 1.3 | 1.4 | 1.9 | 2.5 | 2.5 | 2.7 |

- **This table was measured with the whole plant at one temperature, so it already holds Doppler (0.21 cents/°F with the factor).** Subtract that before using it as the moderator. Adding Doppler on top counts it twice, about 90 cents of defect.
- **Above 506 °F** continue at 0.013 cents/°F more per °F [estimate].
- **A group effect.** With A banked the ship measured 3.1 to 3.5 near 508 °F, not 2.7. That is a change of rod pattern, not of temperature. Add 0.7 cents/°F, times A position / 25.5 in (1 at most), above 475 °F only, zero at 508 °F [estimate on the shape].
- **Build both as reactivity, not as slopes:** integrate from 508 °F. Then a round trip in temperature and rods returns to zero.

- **Feedback temperature of a pass is the mean of its inlet and outlet**, whatever the number of cells. Averaging the cells themselves reads too hot; draft 3's first runs had that error.

CHECK: 541 cents from 96 to 506 °F. The ship measured 563. CHECK: 3.43 cents/°F at 508 °F with A banked.
**Power coefficient at constant average temperature: -1.2 cents per MW** [sourced], from the report's model after it was fitted to the ship ("Model 2", 1260 printed p 82). **The ship's own test gave -1.3** (NSS 110, same table). Also measured: -1.0 to -1.5 from 40 to 100 %, -0.9 from 0 to 5 MW (§12.4). CHECK, from run 3D's own traces and no plant model: **-1.14**. The odd one out is RC-04, -0.74.
**Samarium** is not modeled. It is part of the fixed rod position.

### 5.3 Rods

21 rods: groups A, B, C, D, E of four, and X in the center. Core map in §27.1.

| Item | Value | Tag |
|---|---|---|
| Stroke in use | 58 in (1.47 m) | [sourced] |
| Speed | 5 to 15 in/min | [sourced] §26.9; the switch positions are not known |
| Scram | 0.24 s delay, then **two-thirds in at 0.5 s** from the signal, all in by 1.6 s. The licence limit is a delay of 0.5 s, **then** 1.0 s for two-thirds, 1.5 s in all (p 25): use that for the accident studies, which assumed slow rods | [sourced] §42.1 tests, §12.3 and Part 3 §6; [derived] that the tests timed two-thirds |
| After a scram | carriages run in over about 4 min; **no rod can be pulled until its carriage has come down to it** | [sourced] §17.2, §26.9 |
| Fast insertion | full travel in about 4 min; the operator can stop it | [sourced] §13.6 |
| Rods will not lift | below 600 psig primary | [sourced] §16.1 |
| Seal rule | with a rod fully in, its shaft seals itself | [sourced] §26.5 |

**Worth curves come from the ship's own pull table** (SOP 1104, §17.1), 8 cents per listed step. In between the lists, steps are uniform:

| Group | Inches at each 8 cent step, low end | Uniform | High end | Total, cents |
|---|---|---|---|---|
| A | **use the calibration below, not the pull table** | | | **435** |
| E | 2, 4, 5.5, 7, 8, 9 | 1 in to 27 | 28.5, 30, 31.5, 33, 35, 37, 40, 43, 48, 58 | 272 |
| D | 4, 6, 7.5, 9, 10, 11 | 1 in to 30 | 31.5, 33, 34.5, 36, 38, 40, 42, 45, 50, 58 | 280 |
| C | 2, 4, 5.5, 7, 8, 9, 9.5, 10 | 0.5 in to 34 | 35.5, 37, 38.5, 40, 43, 46, 50, 58 | 512 |
| B | same shape as C | | | scale to **400** |
| X | from its calibration: 9 in 35, 18 in 133, 27 in 239, 36 in 285, 47 in 300 | | | scale to **260** |

**Group A**, from the ship's calibration (§12.4) scaled to her measured 435 cents:

| Inches | 0 | 2.5 | 5 | 6 | 7 | 8 | 18 | 27 | 36 | 46 | 50 to 58 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Cents | 0 | 9 | 18 | 27 | 36 | 45 | 203 | 293 | 376 | 427 | 435 |

- Below 8 in the shape is the pull table's. Join the points with a curve that never turns down.
- At base load, 25.5 in, A holds **278 cents** and gives about **10 cents per inch**. The pull table would give 312 and 16. It says "8 cents *or less*", so it is an upper limit, and the two must not be joined.
- E, D and C use the pull table because no calibration of them exists. The critical positions below support it.
- B is at its design worth (§14.1). At C's 512 the core would hold 17 % dk in rods; every source says 14 to 16. CHECK: now 16.2 %.

**CHECK, critical rod positions, A, B and X in.** Rods withdrawn must pay for the temperature:

| Temperature, °F | E / D / C, in | Rods, cents | Needed, cents | Miss |
|---|---|---|---|---|
| 85 | 58 / 16.5 / 0 | 364 | start point | - |
| 178 | 58 / 20.75 / 0 | 398 | 408 | -10 |
| 346 | 58 / 40.25 / 0 | 521 | 587 | -66 |
| 423 | 58 / 58 / 13.5 | 672 | 714 | -42 |
| 505 | 58 / 58 / 28 | 904 | 905 | **-1** |

- So with all rods in: **364 cents below critical at 85 °F** (2.7 % dk) and **about 904 at 505 °F**. The first agrees with Oak Ridge's "something over 2 %".
- The middle of the range misses by up to 66 cents because worth depends on the rod pattern. Accept it for version 1 and say so.
- Predicted hot critical, clean core, in the SOP 1104 order: A 25.5, E 50, D 58, **C about 12 in** [derived].

### 5.4 Xenon

Equilibrium at full power 1.2 % dk (160 cents); peak only 0.08 % dk more, near 4 h after shutdown [sourced] Part 2. Use burnup rate / decay rate = **0.6** at full power. CHECK: gives a peak 6.5 % above equilibrium at 3.5 h.
Meaning for play: **xenon hardly blocks a restart.** The 1.80 % in §14.2 is the older design figure. Do not use it.

### 5.5 Pressurizer

| Item | Value | Tag |
|---|---|---|
| Vessel | 4 ft 6 in inside; 154 ft³ (4.36 m³); normally 92 steam, 62 water | [sourced] §15.2 |
| Vessel length | **134 in (3.40 m) inside**, round heads. HAER sheet 16 scales to 138 in long and 54 in across, which confirms it. The printed 18 ft 11 in is the **overall** size (§22.4) | [derived] from the volume |
| Level | normal 27 in; 1 in = 1.33 ft³ in the cylinder. The ship's own plate says 10 gal/in, 1.34 ft³ (§34) | [sourced]; [derived], **confirmed** |
| Heaters | 222 kW in five banks: 12, 12, 24, 40, 72 rods of 160. Bank 1 varies smoothly, the rest are on or off | [sourced] §26.3 rods, §27.3 control |
| Heaters cut out | below 6 in | [sourced] |
| **Heater set points, on / off** | bank 1, 1745 / 1760 psig; bank 2, 1705 / 1735; bank 3, 1695 / 1733; bank 4, 1685 / 1729; bank 5, 1675 / 1729 | [sourced] §34, printed on the panel; on and off [derived] |
| Vessel steel | 23,000 lb (10,500 kg), wall 3 5/8 in, heads 2 7/8 in | [sourced] §22.4 sizes; [derived] weight. The sea trial list gives 34,223 lb (15,520 kg) for the whole unit with heaters, valves and vents (§22.4), so the shell fits inside it |
| Heat loss | about **8 kW** | [derived] from 1720 to 1555 psi in 4 h, steel following the water |
| **Spray, all pumps at full speed** | **27 to 35 gpm (1.7 to 2.2 L/s)**; start at 31 | [derived] from 1700 to 1535 psi in 5 min **with every heater on** (Reactor Systems Tests PDF p 24; earlier drafts missed the heaters and had half this). The range is how much steel follows in 5 minutes: none, or all. **Model the wall in layers, then set spray to meet T7** |
| Spray drive | reactor pressure drop only, from the **starboard cold leg**. **Spray goes in proportion to vessel flow** (the driving head goes as flow squared). No pumps, no spray | [sourced] §26.3, §21.2 |
| Spray with the pumps off | emergency cooling can feed the spray line, by branch DK-25 | [sourced] §21.2 |
| Surge line | starboard hot leg, reactor side of the gate valve | [sourced] §21.2 |
| Relief PR-3V, **set by the pressure controller**, so it reads a gauge | starts to open 1,930 psig (13.41 MPa), full open 2,000; shuts near 1,880 psig. The 1966 replacement does not apply to 1965 | [sourced] §19.2, §12.6 |
| PR-3V capacity, full open | 18,000 lb/hr of steam, the same as the safety | [estimate] |
| Safety, one in service | 2,000 psig (13.89 MPa); 18,000 lb/hr of steam | [sourced] |
| Quench tank | 60 ft³ water; own relief at 50 psig **into containment** | [sourced] §19.2, §26.4 |

**Use a two-region model with wall condensation.** The ship's design case is 100 to 20 % steam in 3 s, a 21 ft³ surge.
- CHECK: 21 ft³ squeezed in with no condensation would reach 2,267 psia. Fully mixed it would fall to 1,609. The sources say about 1,825 to 1,930 psia, so **condensation on the wall and surface sets the answer**.
- CHECK: 21 ft³ is exactly 16 in of level, from 27 to 43 in: the high level alarm. It takes a rise of about 17 °F in average temperature, which builds over a minute or two, not in the first 3 seconds. With no rod motion CHECK gets 23 °F, so expect the level to pass the alarm. If the 200 ft³ dead volume warms too, sooner still.
- The two sources differ on the peak: under 75 psi rise (§26.3) or about 1,930 psia (§15.2). Pass if the peak is between 1,790 and 1,945 psia and no safety valve lifts.

### 5.6 Boilers (two)

| Item, each | Value | Tag |
|---|---|---|
| Heat transfer, UA | **3.2 million Btu/hr-°F (1.69 MW/K)** at full flow | [derived] from 1962 tests |
| UA against flow | 1/UA = (1/UA0) × (0.643 + 0.357 × flow^-0.8) | [derived] from the 4 and 2 pump tests |
| **Flow in that rule** | the loop's own flow over its rated flow, **never taken below 0.02**: a still loop keeps 11 % of UA. Without the floor UA goes to zero. The three term rule below would keep about half, so the 11 % is a floor of its own on the whole UA | [estimate] |
| **UA when a boiler runs dry** | the tubes sit about 11.5 ft under the drum, so UA holds until the drum is empty, at about half the operating water. Below that it falls in proportion to the water left, to zero. Steam flow and shaft speed then drop, as EOP 11 A2 and A3 say | [estimate] |
| Water and steam below the surface, operating | 227 ft³ (6.43 m³) | [sourced] |
| Water mass | **8,500 lb (3,860 kg)**; the same report also says 9,700 | [sourced], disputed. Why 8,500: see Level |
| Volume, full | 355 ft³ (10.05 m³) | [sourced] |
| Feedwater | 345 °F at design load | [sourced]; at low load see 5.7 |
| Safeties | 800 psig (5.62 MPa), reseat 760; 108,000 lb/hr per boiler | [sourced] |
| Steam stop valve | shuts in 0.5 s | [sourced] §12.6, the ship's own test. The accident study assumed 1 s |
| Blowdown | about 1 % of steam | [sourced] |

**The design list is wrong about these boilers, and the ship proves it.** 1260 gives 4.83 million for the pair. Five measured points give 5.4 to 6.8. Use 6.4 for the pair.
**Open: flow or load?** The formula blames pump flow. Run 3D says load: at 45 MW on four pumps she needed UA 5.2, where the formula gives 6.4 and nearly 30 psi too much. CHECK, two forms against eight ship points:

| Form, UA per boiler in millions | Good at | Worst miss |
|---|---|---|
| flow (above) | 76 and 40 MW | 29 psi high at 45 MW |
| load: 3.5 x (MW per boiler / 38)^0.5 | 38 MW on one boiler, 502 against 500. How 3.5 was chosen is not recorded, so this is **not** an independent check | 19 psi high at 76 MW |

Boiling heat transfer does improve with load, so the truth is likely both. Build it with both terms as data, and fit at step 1.
**Tried on paper 2026-12-30:** 1/UA per boiler (millions) = 0.198 + 0.013 x flow^-0.8 + 0.096 x (MW per boiler / 38)^-0.7, fitted to the five fit points only, 5.9 psi rms. **Load matters far more than pump flow.** On the three points kept back it gives 527 for 541 (55 MW), 488 for 500 (38 MW), 554 for 540 (run 3D). The worst miss halves, 29 to 14 psi, but by the rule set beforehand (all within 10 psi of the ship) it **fails, narrowly**. Start step 1 from it, do not tune it to the kept points, and declare steam pressure good to **about 15 psi**. The ship's own points do not agree better: 69.5 MW reads 11 psi off any smooth curve. The other exponents tried, 0.5 and 0.8, change nothing.
**Fit only to these:** 76 MW and 40 MW (S3), the two sea trial points (69.5 and 75.7 MW), and the settled end of run 4D (42.5 MW).
**Kept back as tests, never fitted:** 55 MW on 3 pumps (S3b), 38 MW on one boiler (T12), and run 3D, start and all (T1).

| Point | Measured drum | |
|---|---|---|
| 76 MW, 4 pumps | 478 / 481 psig | fit point |
| 55 MW, 3 pumps | 538 / 545 psig | test. CHECK: 528 |
| 38 MW, 2 pumps in 1 loop | 500 psig | test. CHECK: 488 |
| 40 MW, 2 pumps in 2 loops | 553 / 560 psig | fit point |
| 69.5 MW, sea trial, starboard drum | 510 psig | fit point. CHECK: 500 |
| 75.7 MW, sea trial, starboard drum | 482 psig | fit point. CHECK: 483 |
| 42.5 MW, 4 pumps, end of run 4D | 558 psig | fit point. CHECK: 577 |
| No load | 731 psia (5.04 MPa) = saturation at 508 °F | CHECK, exact |

**Level.** Program: -9.5 in at 20 % power and below, straight line to +2.0 in at 80 % and above. Zero is midway between the level nozzles. Alarms at +14 and -11.5 in.
- The program was written to hold boiler water **mass** constant from 20 to 80 % (1260). So the 11.5 in rise **is the swell**: about **0.19 in per % power** at steady state [derived]. That is the only swell figure in hand, and it is a good one.
- Level = mass term + swell term. **Timing: 10 s** [estimate], fitted to Figure 6 of Lawson and Turso's 2012 model (§31, end): their load goes from 30 to 70 MW at 4 MW/s, so a 10 s ramp, not a step; with the ramp taken out a lag of 9.9 s fits within 0.5 %. It was 12 s until the full text came (2026-12-31). Swell follows steam bubbles in the risers: up when steam flow rises or pressure falls, down when cold feed enters.
- **Drum size, from the builder's drawing** (SA1 Figure 23, scans 161 to 164): outside diameter **about 55.7 in (1.41 m)**, straight part **144 in (3.66 m)**, rounded ends about 15 in deep. [derived], scaled from the drawing's printed dimensions; two views agree within 0.5 in. **Wall: 1.85 in** [derived], scaled from HAER sheet 15; the builder's drawing does not give it. Inside volume then about 198 ft³.
- **Level zero is 2.8 in below the drum centerline** [derived]. The end view has three pairs of small nozzles, 12.5 in above and 18.1 in below center. They are unlabeled; level connections is the likely reading, since +14 and -11.5 in both fall inside their 30.6 in span.
- **Surface: 56 ft² (5.2 m²) on average, about 240 lb per inch** [derived]; 59 at +2.0 in, 52 at -9.5. Use the drum's shape, not one number. **This is the most it can be:** baffles and cyclones take some of it, how much is not known. Range 40 to 60.
- **The 227 ft³ belongs near mid-range, about -3.1 in** [derived]: 355 full less 227 leaves 128 ft³ of steam space, and in this drum that puts the surface there. Earlier drafts put 227 at +2.0 in, which forced a surface too small. CHECK, at constant mass:

| Water, lb | Wall, in | Steam at 20 % power, ft³ | at 80 % |
|---|---|---|---|
| **8,500** | **1.85** | **25** | **84** |
| 8,500 | 1.5 to 2.5 | 21 to 32 | 81 to 90 |
| 9,700 | 1.85 | 0 | 61 |
| 9,700 | 1.5 | -3, impossible | 58 |

  So 8,500 lb still fits best; 9,700 leaves almost no steam at low power.
- The gauge is probably a pressure difference read in inches of water (§18.4). Then it shows the weight of water in the drum. The program is still right for it; the picture of "bubbles lifting the surface" is only half of it.
- Derived feel: losing feed at 80 MW drops level from +2 to the -11.5 in alarm in about **74 s**, before shrink (72 to 76 s over the wall range; about 53 s if the open surface is only 40 ft²). **This number sets how hard hand feeding is.** Draft 3 first had 47 s, from a guessed surface.
- Reference cup readings are pneumatic (section 9): losing control air sends the **gauge** to the bottom while the boiler is fine.

### 5.7 Steam plant and feed

**Load line** [derived], one line through two sea trial runs near full power, with base load from §12.6:
```
reactor MW = 12.5 (hotel and generators) + 0.00283 x shaft horsepower
```
**Below about 15,000 shp this line is an extrapolation.** It gives the turbine its full power efficiency at every speed, and a throttled turbine does worse. Treat it as the least power needed. Turbine efficiency at part load: [estimate], section 13.

**Steam demand is a valve opening, not a flow.** Through a fixed throttle, flow falls with boiler pressure. A fixed mass flow is allowed only in tests that say so (T3, T4).

| Item | Value | Tag |
|---|---|---|
| Steam at 80 MW | 307,400 lb/hr (38.7 kg/s) | [sourced] |
| Throttle, normal / emergency | ahead 27 / 9 s, astern 19 / 9 s; trip 3 s | [sourced] 1260 |
| Steam against throttle position | proportional: half the lever, half the steam, ahead and astern | [sourced] the builder's computer study of 1962, `o4741092` 5.5.1 and Figure 6: steam flow over valve position is a function of steam temperature alone. Until 2026-12-31 an estimate, position squared, which left the upper half of the lever nearly dead |
| Astern | guard valve opens first; ahead and astern can never both be open; design 8,000 shp at 53.5 rpm | [sourced] |
| Turbine generators | 2 x 1,500 kW; about 2,000 kW used at sea, 1,300 in port | [sourced] |
| Dump to main condenser | hand; up to 190,000 lb/hr; opens in 16 s; shuts below 410 psig drum or above 5 psig condenser | [sourced] |
| **Raising steam** (SOP 1101) | the deaerator has its own temperature: cold, heated to at least 212 °F before a generator starts, 269 °F running. Auxiliary boiler: gives ship's steam and holds vacuum with the reactor down. A generator needs vacuum and 250 psig; a main feed pump 200 psig. All started by phone: panel spec 4.5 | [sourced] SOP 1101; 1961 Standard Operations |
| Condenser | 28.5 to 29 in Hg at sea; cooled by the hull scoop under way, by the pump when slow or stopped | [sourced] |
| Take-home motor | 750 hp, 440 V, on either diesel through a clutch on the high pressure side; **shaft stopped first** [sourced] press kit PDF p 28, so throttles shut. 716 kW on trial, so it takes nearly a whole diesel | [sourced] §44.2; UFSAR p 91 |
| Feed pumps | 2 steam, **650 gpm each at working pressure** (§3; the 735 of the safety report is then the rating). Taken as the most each can deliver [derived], one carries about 79 MW, which fits the ship: both needed at 80, one enough at 69; 1 electric port pump, 125 gpm. The 1966 replacements are a setup option (1.1). **A main pump is started by hand in the engine room** [derived] §46: the source says only that it had no remote start. The console can stop it [estimate]. Until step 3 its speed holds discharge **145 to 150 psi over the boilers** [sourced] Sea Trials PDF p 154 (100 before 2026-12-30). **The ship's most frequent fault:** give them a trip failure | [sourced] |
| Feed temperature | **325 °F at 69.5 MW, 340 at 75.7**, measured on the sea trial (Sea Trials PDF p 151); 345 at 80 [derived] from 307,400 lb/hr. Below 69.5: a straight line to 270 °F (deaerator outlet) at base load. The design values, 347 at 63.5 and 343 at 69, are not used. **With the real feed plant in, and the makeup valve holding the deaerator at 23 psig (Sea Trials PDF p 120), feed is 329 °F, 301 Btu/lb, at 45 MW** [derived]. That is 16 over the ruled 285 for T1, which rests on the ship's own steady points and stays; T1 is scored again with the feed plant joined | [sourced], then [estimate] |
| Deaerator | 5,000 gal at 269 °F. The gauge shows 34 gal per inch (§45): 3,200 gal above its zero at the normal 94 in, **about 4.9 min of full feed**; feed pumps lose suction at gauge zero [estimate]. Alarms at 108 and 80 in (§23.2); 94 is midway [estimate] | [sourced]; [derived] |

### 5.8 Ship

| Shaft rpm | 29.0 | 71.0 | 89.4 | 95.2 | 109.5 | 112.05 |
|---|---|---|---|---|---|---|
| Knots | 6.21 | 15.59 | 19.26 | 20.23 | 21.97 | 22.32 |
| Shaft hp | 342 | 4,782 | 9,781 | 12,296 | 20,352 | 21,954 |

Fit the table, not a cube law: power runs 14 to 17 % over the cube at full speed. **Weight, corrected 2026-12-30:** 21,850 tons is the full load; empty she weighed 12,195 (light ship, 1961 survey) and the sea trials used the loading of her delivery trip, with 157 tons of ballast added [sourced] Sea Trials PDF p 318, 320. So the trials ran lighter: **17,500 tons for the trial tests** [estimate], from the speed table. A loaded ship is a setup choice (`tons`); her speed table is not in hand. Add 8 % for water carried along [estimate].
**Telegraph** (console set): Stop, Stand By, Slow, Half, Full, Finished With Engine. Slow 20 rpm, Half 40, Full 60 while maneuvering; 107 to 110 rpm at sea. The four speeds are the ship's; the pairing is inferred.
CHECK, least reactor power by order, steam plant as built 2026-12-30: Slow 13.9 MW, Half 17.3, Full 23.6 (load line: 12.8, 15.0, 20.7). **So the START position, which trips at 16 MW, carries Slow and neither Half nor Full.** The ship went to RUN an hour before sailing. That is a real lesson hiding in the numbers.

**Reversal targets** [sourced]: shaft stopped at 1:35, ship stopped at 4:02 after 4,380 ft. Thrust and drag must be fitted to this. A first try with plain drag ran 25 % too far even with 70 % backing thrust. The likely missing part is the drag of the stopped propeller. The trial displacement is not in hand either; 21,850 tons is full load.
Fit to the ahead-to-astern run only. **The astern-to-ahead run is kept back as the check** (V2).
**The trial crew did not hurry:** "no attempt was made to perform the quick reversal at the maximum rate". On the builder's trial, 4 April 1962, the shaft stopped in 30 s and turned 75 rpm astern at 1:20 [sourced] Sea Trials PDF p 167. So 1:35 tests the hand on the valve, not the plant.

### 5.9 Electrical

| Source | Rating | Starts when |
|---|---|---|
| Turbine generators, 2 | 1,500 kW; 25 % overload for two hours [sourced] press kit PDF p 32 | - |
| Auxiliary diesels, 2 | 750 kW, on line in **10 s when the main bus is dead, about 1 min when it is live** [sourced] Reactor Systems Tests PDF p 66 | either generator trips or overloads, **any scram**, low bus voltage |
| Emergency diesel | 300 kW, on the emergency switchboard in about 5 s [sourced] same, p 67 | main bus below 380 V |
| Instrument battery | **one hour** of vital load (§39.1) | - |
| Ship's emergency battery | 500 A for 30 min, bridges the gap until the emergency diesel runs [sourced] SA1 PDF p 380 | - |

- After a scram the generators run on the boilers' stored steam for several minutes, drawing about 15 % of normal steam.
- Emergency diesel carries: two primary pumps at half speed, one containment fan, emergency cooling, heater banks 1 and 2.
- Low speed pump feeds: board D1 has P1 and P3, D2 has P2 and P4. **Losing one board still leaves one pump in each loop.** Each board moves by itself to the emergency switchboard when its main section dies [sourced] §32.2.
- **Emergency switchboard** [sourced] §43.2: fed from the port or the starboard main switchboard, whichever is chosen (`emergency_board_select`, port at start [estimate]), then the other, then the emergency diesel [derived]. Its 120 V final bus goes to battery below 98 V and back at 114 V.
- Below 1,500 kW of capacity the rule is shut down and cut load. **Loads that are not vital drop by themselves when a generator is lost** (EOP 2 D; window 143) **on generator overcurrent or reverse power, and on any scram** [sourced] press kit PDF p 24 to 26; `shed_load` drops them by hand (EOP 1 C6). Which loads: 336 kW as one block [derived], the ship's 2,169 less the 1,833 kW one generator was left with.
- **Throttle motors** are fed from the emergency switchboard: with all power lost the throttle waits for the emergency diesel (EOP 2 A3).
- Primary pumps have no automatic bus transfer.
- Full speed pump feeds [sourced] §32.2: main bus section 1 has P1 and P3, section 2 has P2 and P4. **Losing one section also leaves one pump in each loop.**
- Heater banks 1 to 5: 16.7, 16.7, 33.4, 56 and 100 kW (two halves of 50) [sourced] §32.2.
- **Pump load** [derived]: 200 kW each at full speed, hot, as an average of four. At half speed a pump takes an eighth of that, 25 kW; its motor is rated 50 hp [sourced]. **Pump current** for the gauge and windows 41 to 44: power over (1.732 x 450 V x 0.80 [estimate]), so about 321 A at full and **40 A at half**. Scale the full speed load with water density. Panel spec 6.3.
- Bus tie closed in normal running (§14.4). **Motor boards A, C and D move by themselves to the other main section when theirs dies** [sourced] SA1 PDF p 383, so one dead section stops two primary pumps but not cooling or air.
- **Least to keep the reactor on:** one turbine generator with one auxiliary diesel ready, or both auxiliary diesels running [sourced] §39.1. A scoring rule, not a trip.

### 5.10 Auxiliaries that must work

| System | Behavior to build |
|---|---|
| Letdown (PP) | 20 gpm normal, 45 hot ceiling. Takes 1.26 MW out of the primary at 20. From the **port hot leg** (disputed, §28.5; make the connection data) |
| Buffer seals (SL) | two of three charge pumps at half speed; seal pressure 60 psi over primary; about 1 gpm per rod, half into the primary. **Net of letdown and seal inflow sets the makeup** |
| Makeup | SL-121V, on pressurizer level, set 27 in, into the port boiler outlet; alternate SL-6V, by hand, into the starboard cold leg (4.2, §43.1). **Fresh water into the system: about 4 gpm lasting, at 270 °F** [sourced] §38.4, from the deaerator to the seal surge tank; **up to 10 gpm for a short time** (EOP 1: "5-10gpm") [estimate on "short"]. A bigger leak drains the surge tank |
| **Makeup from the waste tanks** (`makeup_pump`, PD-P2 on the desk) | tanks T2 and T3, 2,000 gal each (Sea Trials PDF p 268), at 50 gpm, by PD-35V [sourced] §17.5; the 1962 tests measured 41 gpm against pressure (Reactor Systems Tests PDF p 30): **use 41**. Goes in ahead of the resin beds. **Every cooldown needs it:** shrinkage near 508 °F at 45 °F/hr takes about 7 gpm [derived] |
| Filter backflush as makeup | 30 gpm, from condensate, by PP-49V and 50V [sourced] §17.5; a phone job |
| Surge tank SL-T1 | the first tank to tell on a leak. Normal level 47 in [estimate], between its alarms at 40 and 55. **Drain PD-32V** (open, auto, closed) to waste tanks T2 and T3 [sourced] §40.2: heating from 150 to 508 °F pushes out about 2,150 gal [derived; 1,800 left out the pressurizer], so their levels are needed in step 2. **One tank is kept for clean makeup, the other for waste** (PD-31, A.6): every starting point has T2 at 1,800 gal, T3 at 200, except `cold`, T2 at 1,500, so a heatup has room [estimate]. At 5 in the booster pumps trip; the charge pumps run on, and the operator stops them (EOP 6) |
| Intermediate cooling (CW) | cools primary pumps, letdown, containment air, shield tank, **seal return coolers, control air compressors, rod oil coolers** [sourced] EOP 5. With cooling lost **the operator must stop the air compressors** (EOP 5, B.2); left running they fail after 10 min [estimate]. Once they stop, air lasts 3 to 4 min |
| Emergency cooling (DK) | 4 million Btu/hr (1.17 MW), at most 20 °F per hour. Starts when all pump current is lost, in RUN with no pump at full speed (section 6), on loss of all main power, or by button. Then run from the bridge deck panel: `emergency_cooling {start|stop, dk20v}` and makeup pump DK-P3, **31 gallons an HOUR** [sourced] DK-48, the final safety report and the pump's own data (Sea Trials PDF p 274). The 1961 chart prints "31 GPM": a misprint. Scale it with primary temperature. **Conflict:** EOP 11 says Scram also starts it; EOP 4 lists it as a separate step. Build it separate |
| Control air (CA) | 90 to 100 psig, alarm 70; the standby compressor starts at 80, stops at 100 [sourced] CA-SSA-85. Loss: air valves close: **feed regulators**, letdown, makeup, seal return. Resin and filter bypasses, CW-29V, CW-39V, CW-129V, NI-5V, NI-7V and feed pump speed go open or high instead (§14.4, §20.4). Pneumatic **gauges fall to zero**; electric ones stay true (§20.4) |
| Rod hydraulics | 3,075 psig normal; alarm 2,900; scram 2,700; each rod keeps one stroke in its accumulator, **gas pressure for each rod** (alarm 2,900 psig, window 72) |
| Rod hydraulic pumps | three: running, standby (starts itself on low pressure), reserve. All three lost, or oil tank low from a leak: pressure falls and the reactor scrams [sourced] §38.2 |
| Spares that start themselves | charge, booster, control air and rod oil pumps [sourced] §38.1. **All other spares are started by hand** |
| Reactor space fans | boards B-109-1 (from D2) and B-109-2, the second moved over by hand (§27.3). With fan A-105-1 stopped, the rod oil motors heat up and trip after about an hour (§27.4) |
| Lubricating oil | **Main turbine, two pressures:** pump discharge about 50 psi, which window 86 reads (45 psig), and bearing header 10 psi, which trips the throttle at 5 psig [estimate]. One pressure each for two turbine generators (alarm 3 psig), two feed pumps (4), two diesels (15) [sourced] §23.2. Two main pumps, the standby starts itself; **gravity tank 2,000 gal, alarm 1,600, about 4 min of bearing oil with both pumps lost** [sourced] §41.6 |
| Soluble poison (SP) | hand only, about 5 h |

### 5.11 Containment and radiation, simple

One air volume with pressure, temperature, oxygen and water level. Fans and coils hold it under 140 °F above, 115 °F below. **Isolation at 5 psig** shuts:

| Shuts | Effect |
|---|---|
| **Not the steam stops, and not the feed** | the 1964 licence has the steam stops shut "by remote-manual closure" (p 25), by push button from the control room; the final safety report says they were left out on purpose, to keep the ship's generators running a while after an accident (PDF p 51, Table 4-1). Feed has a check valve [sourced] §47 |
| Intermediate cooling (§17.8) | the pump clock in 4.4 starts |
| Letdown and purification, seal return, blowdown, waste gas, sampling, drains (§17.8, §37.4) | level rises: seal water has nowhere to go but in |
| **Relief PR-2V, PR-3V, PR-9V; spray PE-1V to 3V; vent WL-1V** [sourced] §37.4 | no spray and no controlled relief: pressure climbs toward the spring safety |

**Opened again** by `isolation_reset`, refused while the signal is in [estimate]. For a false signal that will not clear, `isolation_bypass` lifts it; the ship has lamps for it on panel 2 (§34.2). The relief and spray valves are on the list of EOP 7 (1964), not in §17.8: use the longer list. **Sources differ on the steam stops:** the 1960 diagram, the 1961 accident study and the undated standard CC-CI-49 shut them by themselves; the 1964 licence, EOP 7 (1964) and the final safety report do not. The later, dated papers win. Keep the list as data, with the steam stops as an entry that is off. SA4 has a console override for a false signal.

Radiation: 13 channels, ranges and alarms in §30.1. Drive each from its physical source (coolant activity times leak rate), not from the name of the fault.

---

## 6. Protection, as data

Ship's setting is the trip. The Technical Specification value is the limit shown to the player.
**Nuclear channels 5 to 7 and 8 to 10 only: with one of the three out of service, a trip from either of the other two scrams** [sourced], Technical Specifications p 26.

| Scram | Set | Limit | Votes |
|---|---|---|---|
| High power, RUN | 96 MW (120 %) | 96 MW | 2 of 3, channels 8 to 10 |
| High power, START | 16 MW (20 %) | 40 MW | 2 of 3 |
| Startup rate | 2.8 decades per minute; off above **5 MW** (licence Table 2; the 10 % of 1961 is older) | 3, below 5 MW | 2 of 3, channels 5 to 7; 1 of 2 for channels 3 and 4 |
| Low pressure | 1,505 psig (10.48 MPa) | 1,485 | single |
| High pressure | 2,000 psig (13.89 MPa) | 2,000 | single [estimate] |
| Outlet temperature | **535 °F (279.4 °C)** [sourced] §37.1, the ship's chart | 540 | 2 of 4; 1 of 4 in SINGLE |
| Pump monitor | START: no pump running. RUN: no pump at **full** speed | | also starts emergency cooling and its diesel |
| Low flow | loop under 3,000 gpm, on **both** loops | 3,000 | both loops, [sourced] Reactor Systems Tests p 12: "in the event the flow in both loops drops below 3000 gpm per loop". Reads its own lagged flow channel, not the pneumatic gauge (section 9) |
| Rod hydraulic supply | 2,700 psig (18.72 MPa) | 2,700 | 2 of 3 |
| Loss of rod drive or safety power | - | | |
| One rod scrams alone | any single rod driven in by its own scram valve scrams the rest | same | [sourced] Technical Specifications F.1.i (13), p 24: "Scram insertion of one control rod". Sensed by that rod's scram valve [estimate]. **A rod merely off its carriage is a fast insertion, not a scram** |
| Manual | red button | | the bridge can only **ask**, by lamp |

**A scram latches** [sourced] Reactor Systems Tests PDF p 51: the signal stays in after its cause is gone, until `scram_reset`. The reset is refused while any trip is still in [estimate].
- **Low pressure resets near 1,585 psig** [sourced] §13.2. It trips at 1,505 going down; once in, or starting from cold, it stays in until 1,585, and no rod can be withdrawn. The `cold` start has it in.
- The other trips clear 1 % of scale on the safe side of their set point [estimate]: below it for high trips, above it for low flow and rod oil pressure. A fast insertion does not latch.
- **`throttle_reset` is a separate button** and must follow (panel spec 4.3).

**Fast insertion, not a scram:** red button, a rod off its carriage (1260 pp 27 to 28), or a servo rod off its group in automatic. With more than one rod off, the operator must shut down (Technical Specifications p 23). The version that acted on reactor period was taken out in 1964.
**No scram on boiler level, turbine trip or radiation** was found. Leave them out.

**Interlocks**

| Item | Rule |
|---|---|
| Rod withdrawal | needs 1.5 counts per second on **any of channels 1 to 4** [sourced] SOP 1101, and 600 psig primary. This also blocks the "Zero Lift" test below 600 psig (RC-04): left out |
| Pump start | all 21 rods bottomed, cold leg valve shut, loop within 75 °F of the core (waived above 450 °F). **These three are waived if its partner is running, or if the pump already runs at full speed** (so full to half is never refused). **The hot leg valve must be 80 % open to start and to run, never waived** [sourced] 1961 Standard Operations, PDF p 99. Then the cold leg valve must be half open within 165 s or **every pump running in that loop trips: never waived.** SOP 1101 8e starts both pumps and expects both to trip |
| **Single rods** | START: from the desk. **RUN: blocked at the desk**, "from rod control panel only" [sourced] licence Table 2, PDF p 35. In RUN `set_rod` goes by phone to that panel [estimate] |
| Pump to full speed | already at half, or partner running; both valves open |
| Gate valve starts to close | that loop's pumps stop [estimate on "that loop's"]. EOP 1 says only that closing them all stops all pumps, and that starts emergency cooling |
| Heaters | off below 6 in |
| Seal return SL-8V | shuts when seals are only **5 psi** over primary [sourced] SOP 1101, 1965; the older PP-21 says 10. The desk can also shut it |

**Operator rules, not blocks.** The switch moves if the player moves it:
- START to RUN: average temperature above 490 °F, and one pump at full speed first. With none, RUN reads a loss of flow and **scrams**.

**Power limits by pumps** (operator limits, not trips): 4 pumps 80 MW; 3, 68; one per loop, 52; 1 full with 2 half in one loop, 48; one loop, 40; 4 or 3 at half speed, **24**, but held to 16 by START; one loop with 2 at half speed, 20, also held to 16 by START. The half speed figures are the card on the panel (§34); §18.3 allows 40 and 32. **Use the card: it is the lower.**
**Heatup and cooldown limits** (operator limits, from SOP 1101, PS-09 and RC-04): primary 35 °F/hr heating, 45 cooling; pressurizer 70 °F/hr; spray only with less than 225 °F between primary and pressurizer; primary to steam under 100 °F; startup rate 1.0 decade per minute; hold 508 ±2 °F; containment inerted before 400 °F and before a second rod is out. The log warns when one is passed, **with two exceptions:** no rate limit after 8 h of normal running while primary stays within 50 °F of operating temperature (PS-09, A.4.c); 508 ±5 °F while maneuvering (RC-04, C.4).
**Alarm set points:** §23.2: all 154 windows, read from full-size photos. Panel spec 6.2 and 6.2a say which ones the engine drives.

---

## 7. Controls that run by themselves

| Controller | Rule | Off position |
|---|---|---|
| Boiler level, each | steam flow against feed flow, trimmed by level to the program in 5.6. Gains [estimate] | hand feed valve |
| Pressurizer pressure | heaters by bank at their set points (section 5, pressurizer table), spray around 1,765 psig | hand |
| Makeup | holds 27 in; ignores fast swings on purpose | hand |
| Seal pressure | spill-back valve SL-9V, 60 psi over primary | hand |
| Feed pump speed | fails **high** on loss of air | - |
| Rods, "design intent" only | §13.7 with 1260 gains: Tavg gain 2,000 Btu/s per °F, integral time 200 s, dead band 1/63, full speed at 3/63; drops to manual below 6.9 MW | **normal** |

---

## 8. State, step and interface

**State carried:** node enthalpies and steel temperatures; one mass and one pressure **per zone** (4.6); **two loop flows** (two independent loops, so two momentum states) and the flows of the four paths inside the vessel (4.4); six precursors, iodine, xenon, decay groups; fuel temperature per pass; pressurizer regions; mass, enthalpy and riser void per boiler; valve, pump and rod positions; shaft speed, ship speed, distance; tank levels, temperatures and pressures; diesel and bus states, battery charge; control air pressure; rod oil supply pressure, accumulator gas per rod, rod motor heat; lubricating oil pressures and gravity tank; containment pressure, temperature, oxygen, water; the clocks for pumps without cooling and rods without seal flow; boric acid and coolant activity; trip latches and controller integrals; instrument states. Everything else is computed when asked for.

**Order in one step:** 1 actuators; 2 electrical; 3 loop flows, then the vessel paths; 4 kinetics on last step's temperatures; 5 fuel; 6 boilers; 7 conservation solve, zone by zone, pressurizer on the reactor side, then bypass, flush and gate valve flows between zones; 8 steam, turbine, ship; 9 auxiliaries and containment; 10 instruments; 11 publish.

**Commands** (names are proposals): `set_rod_group {group, dir}`, `set_rod {id, dir}`, `rod_speed`, `scram`, `scram_reset`, `fast_insert`, `mode_switch {start|run}`, `pump {id, off|half|full}`, `gate_valve {id, open|stop|close}`, `tavg_select {port|stbd|plant}`, `hi_temp_logic {single|coincidence}`, `throttle {ahead|astern, position}`, `throttle_emergency {ahead|astern, normal|fast_close}`, `astern_guard`, `steam_stop {side, open|close}`, `dump`, `feed_valve {side}`, `feed_pump {id, start|stop}` (a main pump starts only through `outside_man`, unless the 1966 option is set), `heater_bank {1-5}`, `spray`, `relief_block`, `letdown`, `charge_pump {id, off|half|full}`, `makeup`, `cw_pump`, `emergency_cooling`, `tg_breaker {id}`, `diesel {id}`, `channel_hv {1|2}`, `shore_power`, `inject_failure`, `clear_failure`, `set_instrument_failure`.
**Added for the panel** (panel spec section 9): `rod_sequence`, `rod_lockout {id}`, `rod_mode {manual|auto}`, `fast_insert_stop`, `channel_select {channel}`, `pzr_level_select {1|2}`, `cw_valve`, `booster_pump {id}`, `valve {tag, open|close|auto}` (auto only where the ship had it: PD-32V), `station_select`, `telegraph_answer {order}`, `service_pump {id}`, `air_compressor {id}`, `evaporator {id}`, `seal_pressure {auto|hand, position}`, `rod_dial_select {rod}`, `pressure_select {1|2}`, `pump_meter_select {id, off|low|high}`, `throttle_reset`, `reactor_pressure_select {1|2}`, `makeup_alt {position}`, `purif_temp {auto|hand, position}`, `relief_valve {auto|hand, position}`, `isolation_reset`, `isolation_bypass {on|off}`, `makeup_pump {start|stop}`, `safety_select {pr1v|pr24v}`, `spray_select {pe1v|pe3v}`, `containment_fan {id, start|stop}`, `shed_load`, `circ_pump {start|stop}`, `condensate_pump {id, start|stop}`, `drum_level_select {side, sea|port|stbd}`, `take_home {off|diesel1|diesel2}`, `exhaust_fan {p1|p2|both}`, `emergency_board_select {port|stbd}`, `outside_man {job, target, position}`. **In the control layer, not the engine:** `alarm_ack`, `alarm_silence`, `alarm_reset`.
**Bridge input:** `telegraph_order {direction, order}`, from the scenario or a second player.

**Published truth:** follow the suffix rule in `CONTEXT.md` (`_mpa`, `_c`, `_pct`). Per-loop fields end `_port` and `_stbd`, never `_1` and `_2`. Per-pump fields use the pump number.

**Starting points**

| Name | State | Primary pumps | Before it: xenon and decay heat |
|---|---|---|---|
| `cold` | 150 °F, 125 psig, rods in, low pressure trip in; pressurizer **reads** 30 in (about 46 true); deaerator cold, auxiliary boiler on. Temperature and pressure from the 1961 start condition (§13.1); lineup from SOP 1101 Part II, "Decay Heat Removal Condition" | **2 a loop at half** (SOP 1101 II 2f; spray needs them) | shut down 30 days, no xenon |
| `hot_shutdown` | 508 °F, 1,735 psig, rods in, diesels carrying the load | 4 at half | 100 h at 12.5 MW, then 24 h down |
| `in_port` | critical, 12.5 MW, START, both generators on | 4 at half | steady at 12.5 MW |
| `sailing` | as above in RUN, engine warm | 4 at full | steady at 12.5 MW |
| `at_sea` | 70 MW, 108 rpm, 21 knots | 4 at full | steady at 70 MW |
| `full_80` | 80 MW | 4 at full | steady at 80 MW |
| `one_loop` | port loop isolated, makeup on SL-6V, 35 MW, trip on SINGLE | starboard 2 at full | steady at 35 MW |

**`at_sea` as built** (2026-12-31): the ahead throttle wide open, so the steam it draws settles her at 68.7 MW, 109.5 rpm and 22.0 knots [derived]; the ship's own figures are 22,000 shp at 110 rpm and 22 knots (`NS_SAVANNAH.md` 11). Hands off for 30 min no window lights. Port feed pump stopped, bridge order full ahead.

**Build `cold`, `hot_shutdown` and `in_port` in step 2,** because panel stage B plays from them; the rest in step 3. **Starting water solid (SOP 1101 Part I) is not in version 1.** Lineups and histories are [estimate]. Feed: `in_port` on the port pump (about 100 of its 125 gpm), `sailing` on one main pump, `at_sea`, `full_80` on both main pumps, `one_loop` on one, `hot_shutdown` on the port pump, `cold` none. "Steady" means xenon and decay heat in balance. A test that needs another history (T10, T13, T14) states its own.

---

## 9. Instruments

| Channel | Covers | Reads |
|---|---|---|
| 1, 2 | source to 1e-7 of full power | 1 to 1e5 counts per second. **Switched off by hand** once 3 and 4 pass 10 counts |
| 3, 4 | 1e-9 to 1e-4 | 1 to 1e5 counts per second |
| 5, 6, 7 | 1e-6 to 1.5 | 1e-10 to 1e-4 A |
| 8, 9, 10 | 1e-4 to 1.5 | 0 to 150 % |

- Shut down, new core: about 30 counts per second.
- Lags [sourced] 1260: temperature for indication and control **20 s**. **Compare every ship temperature trace with the lagged reading, never with truth. One exception: T1's true average**, which the ship worked out from pressurizer level, not thermometers; for the safety channel **2 s**; steam flow 3 s. Primary flow gauge **1.6 s, on the pressure difference, before the square root** [estimate], 4.4.
- **Tag every channel, not every quantity, `pneumatic` or `electric`.** One quantity can have two channels. One flag then makes loss of air come out right, false alarms and all.
- **Losing air must not scram the reactor by itself.** In EOP 4 the crew confirms it is air and then scrams by hand (§20.4); with no action the plant runs about 7 minutes to a blackout (§14.4). So the **scram and cutout channels are separate from the gauge and alarm channels, and electric**: low pressure and outlet temperature [sourced] §40.1; low flow, high pressure and rod oil pressure [estimate]. Reactor outlet pressure: **alarms electric, gauge on air** [sourced].
- **Recorders and the emergency cooling panel stay true without air** [sourced] §40: they tap the electric signal ahead of the air step. That is the player's way to the truth.
- **Letdown is trimmed by seal supply less seal return** [sourced] §40.2; gain [estimate].
- **Radiation:** counts to activity in §40.4. Channel 6 counts neutrons: drive it from power, not from leaks.
- **One controller does pressure:** heaters, spray and the set point of PR-3V (§38.3). Failed high it opens spray and PR-3V together; the way out is PR-2V shut and heaters and spray by hand. PR-3V needs no separate signal.
- **Outlet temperature input failed open:** scram in SINGLE, no scram in COINCIDENT [sourced] §38.3.
- **Level gauges are corrected for roll** by a compensator (§38.3). Working, a storm does not move them; failed, they swing with the ship.
- **Ship speed** for the cutaway's top row: the bridge's speed log, `electric`, passed on by telephone in the ship's day [estimate]. The console has no such gauge.
- **Rod position:** one transmitter for each rod feeds the wing dial, the selector dial and, for the first rod of a group only, the group dial (§38.2). So a failed transmitter on A-1 blanks group A.
- **The pressure controller and the heater low level cutout are pneumatic** [sourced] §40.1. Without air pressure and level both read zero: **the cutout opens and the automatic heaters go off**, spray stays shut, and PR-3V stays shut (air diaphragm valve, §19.2). In hand, assume they are cut out too [estimate]; two banks can be run from the emergency cooling panel. With letdown shut and seal water still coming in, level rises and **true pressure can climb** to the spring safety and the high pressure scram, both 2,000 psig: with no condensing, 10 in of level rise is enough. That is the plant, not a false signal.

| Kind | Gauge and alarm channels |
|---|---|
| `pneumatic`, their alarms go false without air [sourced] §20.4 | pressurizer pressure, pressurizer level, loop flow, boiler level, **total steam flow**, letdown and seal flows and pressures, seal surge tank level, cooling water pressure, deaerator level |
| `pneumatic` [sourced] §40.1 | reactor outlet pressure gauge, main steam, condensate, feed and heater drain pressure, main feed and deaerator outlet temperature, condenser vacuum and hotwell level, turbine exhaust and gland seal pressure, oil pressures, filter pressure drop, purification and seal temperatures, effluent tank gauges, containment pressure, temperature and humidity, waste tank levels, control air pressure |
| `pneumatic` [estimate] | boiler pressure, steam and feed flow of each boiler, pressurizer vent flow, shield tank (**open:** its low alarm, window 58, would then go false, and it is not among the thirteen) |
| `electric` [sourced] §20.4, §40.1 | boiler level, pressurizer level and pressure and loop flow **recorders**; temperatures of the primary and pressurizer; reactor outlet pressure alarms; all effluent tank alarms (window 30); containment isolation switches; containment drain tank; low alarms of control air and diesel start air |
| `electric` [estimate] | **every low alarm switch outside the thirteen of EOP 4, whatever its gauge is** (window 58 open), all nuclear channels and rates, pump current, rod positions, shaft speed, cooling water surge tank, diesel tank and rod oil tank levels (their alarms are not among the thirteen), the alarm switch of main steam pressure (90) for the same reason, the oil pressure and generator vacuum alarm switches, throttle and steam dump position, all electrical meters, radiation |

- **Readings the panel needs beside the plain ones:** current of each pump; carriage position apart from rod position; startup rate of each counting channel; accumulator gas of each rod; the reason a pump start was refused, as a code.
- **More the panel reads:** gland seal pressure, high pressure turbine exhaust, condensate and heater drain pressure, condenser vacuum and hotwell level, port feed pump discharge, main feed and deaerator outlet temperature, water conductivity, pressurizer vent flow. **Conductivity, gland seal and containment humidity are fixed values**, no model behind them.
- **Alarms are one table of data:** window, reading, direction, set, clear, step, a block condition, and `origin` (read / derived / estimate). Panel spec 6.2 and 6.2a have the rows.
- **Readings those alarms add:** letdown temperature after the coolers, seal water temperature, cooling water temperature and surge tank level, condensing tank pressure, dome and lower containment temperature, containment oxygen; seal strainer pressure drop, drain well levels, relief line temperature.
- **The pressurizer level gauge is true only at 617 °F** [sourced] PS-09. Indicated = 75.5 - (75.5 - true) x D(T) / D(617), D = saturated water density less steam density; it follows the ship's chart within about 2 in (record §37.2). Cold, the gauge reads 0 with 31 in in the tank. Bottom stop at 0.

---

**Eight more gauges** (built 2026-12-31): sea water temperature; hotwell level, half its scale at normal level [estimate]; condensate pump pressure, from the data sheet's 88 psi at 285 gpm and 106 at 400 (SA5 Part 1 p 221, V-4), taken as what the line needs and so rising with the square of the flow [derived]: 69 psi less the vacuum, 55 psig, at no flow [extrapolated], as in port; 0 with both pumps stopped [estimate]; port feed pump pressure, 0 while it stands [estimate]; high pressure exhaust, the crossover (31.7 psig at 69 MW, 31.2 on the power runs, record 11); makeup pump PD-P2 flow; filter flow, at the nozzle between the effluent filters and the surge tank (FI/PP-10, sts004-002 PDF p 100): letdown, PD-P2 and fresh makeup less what the reliefs let out; shore current at 0.8 power factor [estimate], the same on all three phases; straight after a change-over to the shore the load is over 1,000 A, and the gauge stands at its stop until the breaker trips. **In port the hotwell reads 0:** the model's hotwell holds only what the pumps have yet to take, and no pump there is throttled.

## 10. Failures for version 1

| Group | Failures |
|---|---|
| Primary | leak (size, place, either loop or common), pump trip or seizure, gate or check valve stuck, relief stuck open, spray stuck, **pressurizer vent WL-1V stuck open** (about 0.3 cfm at 25 gpm of letdown, and follows letdown flow, §39.3), heaters lost, by bank, **fuel leak** (activity in the coolant, letdown, containment: EOP 9), safety valve leaking (answer: the other one, PR-25V), PR-3V failed shut, letdown valve or cooler, resin bed or filter plugged |
| Reactor | stuck rod (OUT: lets go repeatedly; IN: no movement, then high motor temperature), slow rod, rod off carriage, hydraulic pressure lost (all or one rod), **hydraulic pump, oil leak**, rod position transmitter, power channel failed |
| Boilers | tube leak, feed lost (one or both), level controller failed, steam stop shut, steam or feed line break **with its place:** inside containment, before or after the flow nozzle, one boiler or the shared line, deaerator (EOP 3 tells them apart by place) |
| Air and seals | control air lost, seal line rupture, charge or booster pump lost; **cooling water rupture (EOP 5) and false containment isolation (EOP 7)**, record §37. After seal flow is lost, rods may not be withdrawn for 15 min plus the time off, 4 h at most: a warning in the log, not an interlock. **The booster pumps trip themselves at 5 in in the seal surge tank** [derived from window 32, §23.2], on an electric switch of their own [estimate], so losing air does not trip them |
| Electrical | one or both generators, either diesel, either main bus section, **main turbine oil pumps**, board D1 or D2, all AC, **"F" bus (rods drop)**, **DC to AC sets: one, nothing; both, vital bus lost, scram and emergency cooling**, AC to DC sets: battery, one hour at most |
| Ship | throttle fails, scoop blocked, storm roll |
| Cooling and air | one cooling or sea water pump, slow loss of cooling water, one air compressor, emergency cooling part that does not start, emergency diesel that does not start |
| Containment | **false isolation signal**, one isolation valve closing alone or staying open, a cooling fan, an exhaust fan |
| Instruments | any channel: stuck, high, low, drift. **Pressurizer level reference leg boiled dry:** reads high while level falls; it emptied the pressurizer twice in 1962, mostly at low pressure, and the design was then changed (Reactor Systems Tests PDF p 24). **Includes the 1962 false pressure signal** (§24.6), the pressure controller, the roll compensator |

**The right answer to each failure is in record §38.1:** one lost, use the spare; two lost, shut down. Use it as the scoring key for scenarios. Real events to script later: §24.6. The hidden fan failure: §27.4.

**Finding and mending.** `clear_failure {id}` ends a failure; it belongs to the instructor and to the phone. Three phone jobs: *look* (names the place, 3 to 10 min), *isolate* (shuts the hand valves round it), *mend* (30 min to 4 h); **only *mend* clears a failure. Nothing inside containment can be mended with the reactor critical** [sourced] CC-CI-49: gate and check valves, PR-3V and WL-1V wait for a shutdown. A primary leak that cannot be isolated, a pump seizure and a rod off its carriage are not mended at sea. Times are [estimate]; the ship's papers say only "locate", "isolate", "repair".
**Losing the control room (EOP 10)** is not in version 1.

---

## 11. Acceptance tests

**These come from the ship or her design papers, never from the engine's own output** (HR10).

### 11.0 How limits are set

1. **A limit is the error in reading the ship's data.** It is fixed before the engine is run, and never widened because the engine missed.
2. Where no reading error is known the limit is an [estimate] and says so. "Up to" in a source is an upper bound, so the test is one too.
3. Reading errors used: printed table, as printed; panel gauge, 1 % of scale; curve read by eye, 3 % of full scale (§14) plus 5 seconds of time where it is steep.
4. **Three kinds of test.** *Test*: the engine must meet it. *Fit*: the number was used to build the engine, so it proves only that the build is right. *Study*: a 1960s calculation. A miss is reported, not a failure.
5. A miss on a *Test* is closed by a written cause or by Tim, never by a new limit.

**Said plainly:** these limits were written after the check model had been run, and it misses several. The misses are shown.

### 11.1 Steady

| # | Kind | Test | Limit | CHECK |
|---|---|---|---|---|
| S1 | Test | 80 MW heat balance | legs within 1 °F of 495.7 / 520.3 | 79.7 MW |
| S2 | Test | No load steam pressure | 731 ±5 psia | 731.2 |
| S3 | Fit | Drum at 76 and 40 MW, table in 5.6 | ±10 psi of the nearer boiler | 482, 557: meets |
| S3b | **Test** | Drum at 55 MW, 3 pumps | 538 / 545 ±10 psi | 528: **at the limit** |
| S4 | Fit | Five pump combinations | flow within 3 % of 4.4 | 0.2 % |
| S4b | **Test** | 1 pump full and 1 half, different loops | full one between 7,000 and 7,250 gpm | 7,219 |
| S4c | **Test** | Ship's flows: one per loop, four at half, one per loop at half | 58.5, 54.5, 30.8 %, each ±3 % of value | 60.4, 50.0, 30.2: the first **just misses** (3.2 %), the second **misses** (8 %), the third meets |
| S5 | **Test** | Three pumps, 55 MW | power splits 54.9 / 45.1, ±1.5 points (each steam flow read to 3 %) | 57.3 / 42.7: **misses**. Flow splits 64 / 36; boilers even it out |
| S6 | Fit at 85 °F, **Test** at 505 °F | Critical rod positions | ±16 cents, two pull steps | 1 |
| S6c | **Test** | 508 °F, X 0, A 30.5, B 0, C 9.9, D and E 58 (Reactor Systems Tests PDF p 148) | ±16 cents | 32: **misses**. Not fitted. **Tried 2026-12-30:** one rule making C and D worth depend on how far A is out. It cannot work: with A at 30.5 in this point wants C and D worth 10 % less, the ship's A calibration wants about 6 % more. Left out; declare rod positions good to about 30 cents |
| S6b | Report only | Same, 178 to 423 °F | none: worth depends on rod pattern, and version 1 does not model that | 10, 66, 42 |
| S7 | Test | Total temperature defect, 96 to 506 °F, **all feedback on** | 563 ±25 cents: the table is printed to 0.05 to 0.1 cents/°F, over 410 °F | 541 |
| S8 | Test | All rods in, 85 °F | at least 2 % dk below critical | 2.7 |
| S9 | Fit | Power coefficient | -1.2 ±0.1 cents per MW: the report's fitted model, and the ship's own -1.3 at the edge | -1.20, by the choice of Doppler factor in 5.2 |

### 11.2 Reactor and loops

| # | Kind | Test | Limit | CHECK |
|---|---|---|---|---|
| R1 | Test | 8, 16, 24 cents | 0.21, 0.55, 1.05 decades per minute, ±6 % | 0.22, 0.55, 1.05 |
| R2 | Fit | Xenon after shutdown from full | peak 4 to 9 % over equilibrium, 3 to 5 h | 6.5 % at 3.5 h |
| R3 | Study | Loss of all pumps, scram | power 18 % at 2 s, 9 at 5, 5 at 10, ±3 points | the module alone, coolant imposed, rods at the 80 MW pattern: 6.6, 3.6, 2.3. **Outside at 2 and 5 s.** Coolant temperature hardly matters. A scram worth of 360 to 520 cents would meet all three; ours is 1,174. The study does not print its worth |
| R6 | Study | All pumps lost at 80 MW, scram over 4 s | flow in the **hottest channel** of the outer (second) pass turns upward at 5 ±2 s [estimate on the width]; step 2. Worked out from the pass 2 pressure drop and a channel at its peak power, not from the pass's mean flow | by hand: turns at about 5 s with a radial peak of 2.0. **Corrected 2026-12-30:** 1260's curves say "Flow Reversal (Hot Channel)" (PDF pp 153, 158, 160). The mean flow cannot turn that early: buoyancy is some 80 times too small |
| R4 | Fit | Coastdown, true flow | design curve in 4.4, ±3 points (curve reading) | 3.4 with inertia and flow loss alone: **needs pump friction too** |
| R4b | **Test** | Coastdown **on the flow gauge**, against the ship's recorder, 0 to 5 s | ±4 points: 3 % of scale, plus 1 for time | 2.5 with the design curve and a 1.65 s lag. The lag was fitted, the shape was not |
| R5 | **Test** | Cold water from the boiler reaches the core (§17.7). EOP 3: the colder water "arrives at the core inlet some 7.5 second after the rupture". In step 1: the water's travel time from the boiler tube outlet, steel left out | 7.5 ±0.5 s | 6.5: **misses**, 0.5 s below the limit. The ship counts from the rupture, so the boiler's own cooling is inside its number: run it with a real steam break in step 2. **Done 2026-12-31: 7.4 s for 26 in² of the main, 6.1 s for the full port line, see 11.3** |
| Z1 | Test | Shut a loop, then open it with nothing changed | mass and energy return to start within the L2 budget; no pressure step over 5 psi | not run |
| Z2 | Test | Shut loop, warming | loop never more than 25 psi over the reactor side; pressurizer level rises | a sealed loop gains 107 psi per °F |
| Z3 | Test | Shut loop, cooling, flush off | loop pressure falls away from the reactor side, which does not move; never below saturation | falls 107 psi per °F at first |
| Z4 | Test | Reopen a loop 75 °F colder, pumps off | pressurizer level drops 6 to 12 in; power does not move until a pump starts | 9 in by arithmetic |
| B1 | Test | Largest pipe break (§14.3), as an opening to a fixed back pressure | falls to saturation in under 1 s; after that no upward jump over 50 psi in one step; energy closes within the L2 budget | not run. **The test of flashing on two loops** (3.4) |

### 11.3 Whole plant, rods still

**T1. Yorktown run 3D, April 1962:** 45 MW to base load. The best test there is: a real ship, recorded. Read 2026-12-30 from BAW-1260 itself, printed pp 80 to 82 and Figures 82 and 83 (pp 157, 158; PDF pp 93 to 95, 170, 171).

**Inputs**

| Input | Value | From |
|---|---|---|
| Steam flow | 175,000 to 50,000 lb/hr in 23 s, by the dump valve | the report's own model, Figure 82. **Not the ship's meter**, which reads near 10,000 lb/hr at the end: "uncertainty of the flowmeter accuracy in the low-flow range" |
| Power levels | 45 and 13.0 MW nominal | p 80 |
| Feed | **285 Btu/lb**, about 314 °F, by hand to hold boiler mass | **[estimate]**, changed from 326 on 2026-12-30 after T1 had been scored *(OWNER RULING, 2026-12-30: "Use the feedwater heat you think is best.")*. It is what the ship's own steady points support together (section 13), not a number chosen for T1. No feed temperature for this run is in hand |
| Pumps | **four** | [derived]: the report's model ran 9.8 million lb/hr and a boiler U of 721. On her 7,364 ft² that U gives the 540 psig she started at |
| Rods | still | not said for 3D; run 4D's motion is mentioned. The ship's traces fit still rods, 5.2 |

| Minutes | 0 | 1 | 2 | 3 | 4 | 5 | 6 | Limit |
|---|---|---|---|---|---|---|---|---|
| **Power, ship, MW** | 45 | 29.7 | 18.5 | 13.5 | 11.7 | 11.1 | 11.4 | 2, then 1 from 3 min |
| CHECK | 45 | 31.3 | 19.6 | 14.4 | 12.2 | 11.5 | 11.5 | **all meet** |
| **True average, rise, ship, °F** | 0 | 6.6 | 11.6 | 13.0 | 13.0 | 11.9 | 10.4 | 1 |
| CHECK | 0 | 6.9 | 10.8 | **11.8** | **11.6** | 11.2 | 10.9 | misses at 3 and 4 min, by 0.2 and 0.4 |
| **Steam, ship, psig** | 540 | 660 | 700 | 718 | 724 | 726 | 725 | 10 |
| CHECK | **565** | **708** | **740** | **749** | **749** | **746** | **744** | misses, 19 to 48 high |
| Thermometers, (hot + cold)/2, ship, °F | 508 | 510 | 514.6 | 516.7 | 517.6 | 517.6 | 516.7 | report only |
| CHECK, with 20 s lag | 508 | 513.1 | 518.3 | 520.0 | 520.1 | 519.8 | 519.5 | 2 to 4 high |

- **Limits** are 3 % of each axis (power 35 MW, rise 15 °F, steam 250 psi), rounded up, with more on power while it moves fast.
- **The true average is the test, not the thermometers.** The ship worked it out from pressurizer level. Of the thermometers the report says: "The poor comparison ... cannot be readily explained." Its own model read up to about 6 °F too high on them, and 1.5 at most on the true average. So the disagreement noted earlier in draft 3 was the thermometers, not the rods.
- **Steam pressure:** the 1962 model also ran high: up to about 54 psi at 2 min, and about 30 at the end, the figure its text gives. Ours also runs high, but peaks earlier and ends smaller: 48 psi at 1 min, 19 at 6. **The start differs:** that model began at the ship's 540 psig and ours begins 25 high, so the boiler formula in 5.6 is part of it.
- **How the ship turned level into temperature is not in hand.** The plant's rise is the mean of all its primary water. Print beside it the rise read from the plant's own pressurizer level; do not switch to whichever passes.
- **Steel matters, but how much is open** (4.5): without any, power misses at four of seven points; with 105,000 Btu/°F it meets all; with the 55,000 her drawings support, it misses at three.
- **The feed number carries weight.** With 270 °F feed, the section 5.7 value at base load, CHECK gives 15.6, 13.5, 12.9 and 12.9 MW at 3 to 6 min, and all four miss.
- **What T1 checks:** timing, steel and heat balance, the last only as far as the feed estimate allows. **Not the power coefficient:** that was set beforehand to the value of the report's model, which was itself fitted to this ship (5.2).
- **What must hold for step 1 to close:** with rods untouched, power follows the load down by itself, and temperature rises and levels off. The numbers are then scored, and each miss gets a written cause.

| # | Kind | Test | Limit | CHECK |
|---|---|---|---|---|
| T2 | Report only | Run 4D, base load to 45 MW (Figures 84, 85) | the report says rods were moved "at the very beginning" to hold temperature, not how far. Runnable by moving rods to hold 508 °F, then T1 limits | not run |
| T3 | Study | Dump valve fails open at 69 MW, no scram, moderator -3.2e-4. **Imposed constant flow, 173 %** | lowest average 496, steam 413 °F, peak 168 % | 494.3, 427, 174. With the study's own boiler and fuel: 495.2, 408, 174 |
| T3b | Behavior | Same with a real valve | peak clearly lower, since flow falls with pressure | 139 % |
| T4 | Report only, **source suspect** | Same as T3 at -1.6e-4 | study prints lowest 472, steam 398 °F | with the study's own inputs: **484**, 397 |
| T5 | Test | Pumps 4 to 2 at 40 % of 69 MW (27.6) | dip no more than 6 % of full, +1 for reading; **recovery time is report only,** at 1 % and at 3 % of full power: the source does not say how near counts as recovered, and any limit written now would be written after seeing the result. Corrected twice 2026-12-30: the source's 40 s is the "Transient Duration", in which power "drops and recovers" (Reactor Systems Tests PDF pp 154, 155), not the time of the lowest point as this row had it | 5.8 % at 13 s: size meets |
| T5b | Test | Pumps 2 to 4 at 40 % | rise no more than 7 %, +1 for reading; recovery (24 s in the source) report only, as T5 | not run |
| T6 | Study | 100 to 20 % steam in 3 s from 80 MW. In step 1 **with the relief blocked**, or it would clip the peak and hide a wrong condensation model; in step 2 with it. Step 1 has no spray either, so its peak is report only | no safety valve lifts; pressurizer as in 5.5 | average peaks 531 °F, drum 809 psig: **over the boiler safeties, 795 to 805. Likely miss**; steam pressure runs high in T1 too |
| T7 | Fit | Heaters off / full spray | 1720 to 1555 psi in 4 h (step 1) / 1700 to 1535 in 5 min **with all heaters on** (step 2) | fitted |
| T8 | Test | Emergency cooling only | no faster than 20 °F per hour | by arithmetic |
| T9 | Study | Turbine trip 69 to 10 MW, no rods | steam relief lifts near 65 s, power levels near 20 MW. Compare at ±10 s, ±3 MW | not run |
| T10 | **Test** | Scram from 70 MW, held steady before it [estimate], ship's timeline §12.5, **pressurizer starting at 40 in** | step 2: average falls 24 ±3 °F. Step 3, with controllers and the operators' actions: pressurizer peaks at 1,900 ±25 psi, at 3 min 30 s ±30 s (gauge 1 %; times "about") | not run |
| T11 | **Test** | Throttle slammed shut from 60 % (§12.6); base load, 18 %, stays | drum peaks at 710 ±10 psig | 744: **misses, 34 high**, as T1 does |
| T11b | **Test** | **The whole ride of T11, traced by the ship:** Figure V-C1, "60 % to base load uncontrolled", Reactor Systems Tests PDF p 165. Power, drum pressure, steam flow, thermometer average, pressurizer level and pressure for 6 minutes. Input is the figure's own steam flow, which does **not** fall at once to 18 %: 59,000 lb/hr for the first 1.2 min, then two smaller steps to about 40,000. **The meter is valid only above 18 % power** (PDF p 158). In the next figure, V-C2 (PDF p 166), the ship holds 15 to 16 MW on a metered 40,000, more heat than that steam can carry, so true flow there is 49,000 to 57,000. **Rule, set 2026-12-30 after a reviewer's trial of it had been seen:** score to 1 min on the meter as read; after that run three inputs, the meter shifted so that 40,000 means 49,000, 53,000 and 57,000, and score a miss only where all three miss. Level after 3 min is report only: water was probably let down. Start at its own power (scale 50.1 MW) and 558 psig. **Added 2026-12-30** after a reviewer read the figure; the limits are T1's rule on this figure's axes, set before the scored run, though the reviewer's trial had already shown power well low | power 3 MW to 2 min, then 2; drum 10 psi; pressurizer level rise 2 in (reading 1, gauge 1); thermometers and primary pressure report only | not run |
| T12 | **Test** | 2 pumps in one loop, 38 MW (§12.6) | steaming loop 500 ±10 psig, 140,000 lb/hr ±3 % | 488: **misses, 2 below the limit** |
| T13 | **Test** | Scram at 10 % power (6.9 MW: the 1962 trials ran on 69), held steady before it [estimate] | primary falls 15 ±3 °F | 18.2 °F, a declared miss, see below |
| N1 | Report only | Pumps off, both loops open, 0.8 to 4 MW, heat leaving by the boilers | loop flow no more than 2.5 % of full, and steady | 0.9 to 1.6 % by hand balance, if the check valves open |
| T14 | Study | All power lost at 80 MW, held steady before it [estimate], emergency cooler at 40 gpm (Part 2 §6) | safety valve lifts at 30 ±5 min | not run |
| T15 | **Test** | 8 to 5 % load of 69 MW, rods still (§12.6) | power within 0.5 MW of final after 8 ±2 min | swings under; 0.4 MW low at 8 min: meets. Checks damping |

**Why T4 is suspect.** The page was read 2026-12-29 (SA4 Table I, p 19, scan 30): **472 is clearly printed, in both the lowest and the final column.** It is not a misread. It still does not fit the study's own table: in the other three runs steam ends 80 to 85 °F under the average, here only 74, though the power is the same as in T3. **482 would give 84.** With rods still, half the coefficient can also at most about double the 12 °F drop of T3, to near 484. CHECK gives 482, and 485 with the study's own inputs, whose steam temperature matches exactly, 398 °F. So a misprint of 482 is likely, but that is an inference. T4 passes or fails nothing.

**On the whole ship, 2026-12-31** (`test/run_nss_voyage.js`). Met: T6 (drum peaks at 784 psig; the reactor scrams on outlet temperature), T7 (157 psi, spray 31 gpm; 29 had been fitted against a loop that could not swell), T10 (22.7 °F to the first rod out at 36 min 30 s, with emergency cooling on by itself). Missed, with cause:

- **T8: 26.6 °F per hour, against 20.** The cooler takes its rated 4 million Btu/hr; the rate is the heat capacity, 139,000 Btu/°F from her drawings against the 200,000 K divides by (4.5, open).
- **T9: drum peaks at 783 psig, 12 under the safety valves, so power ends at 13 MW and not 20.** About 7 of the study's 20 MW is steam through valves that do not open here. The boiler's steel takes the difference.
- **T13: 18.2 °F against 15 ±3.** The record gives no times for the pumps and the generator; ours are estimates.
- **T14: pressure peaks at 1,750 psig and no valve lifts, against 2,025 at 45 min.** Hottest average 515 °F, study 519. The study squeezes the pressurizer's steam without loss; here it condenses over the half hour.

**Steam line break** (built 2026-12-31; `fault(ship, 'steam_line', 'port' | 'stbd' | 'header', { in2, inside, metered })`). The opening passes choked saturated steam: 0.667 x area x root(pressure x density) [derived], less when the pressure outside is over 0.55 of that in the line. An 8 in line (50.3 in²) runs from each boiler: quick closing stop, flow nozzle, stop-check, then the 10 in main (78.5 in²) (SA5 Part 1 p 115). So a break before the stop, inside containment or not, cannot be shut off and does not show on the meter; one past the meter shows, and the stop ends it; the shared main breaks behind both. Water in the steam goes out too fast: up to 1.2 times at a quality of 0.2, 2 to 4 times as water alone, against the pressure-drop model of `pwr2_break.js`. No ride so far got wet.

BAW-1260 6.3 (PDF pp 72-74) breaks the 10 in main, "completely severed", at 69 MW, no scram, rods still:

| Break, % of 78.5 in² | Highest power, MW: ours / study | Lowest average, °F: ours / study | Steam through it at first, MW |
|---|---|---|---|
| 33 | 123 / 119 | 486 / 495, **miss** | 153 / 127, **miss** |
| 50 | 134 / 135 | 482 / 491 | 204 / 190 |
| 100 | 145 / 165, **miss** | 476 / 480 | 290 / 380, **miss** |

At a third, against time: 72, 96, 104, 110, 118 MW at 8, 20, 30, 40, 64 s; study 69, 90, 104, 112, 119. All steam at 64 s 135 MW, study 119, **miss**; steam 434 and 426 °F at 20 and 64 s, study 421 and 408, **miss**: hers starts 11 °F colder. **The error in the flow changes sign with size.** The study's flow goes as the area alone; ours is held back by the lines from the boilers (15 psi at rated flow, [estimate]), which explains the full break and not the third.

On the whole ship from 69 MW, hands off. The full port line inside containment gives EOP 3's tell-tale, shaft 109.5 to 105.5 rpm and power 69 to 75 MW at 8 s, then scram at 120 % (96 MW) at 11.9 s; containment reaches 83 psig in 60 s. The full break of the main scrams at 3.8 s on the pump monitor: the generators lose their steam, and the pumps their current. **R5:** 2 °F colder at the core inlet 7.4 s after a 26 in² break of the main; EOP 3 "some 7.5 second". 6.1 s after the full port break, **miss**. EOP 3 also says the water leaving the boiler "could drop as much as 15F in fifteen seconds if the rupture were very large": 18 °F after the 26 in² break, 52 °F after the full port break, **miss**.

**Primary pipe break** (built 2026-12-31; `fault(ship, 'primary_line', 'port' | 'stbd', { in2 })`, up to 123.9 in², the 12.56 in bore). In the cold leg between reactor and gate valve, so no valve shuts it off; always in the containment.

The largest, from 69 MW, hands off, against the accident study (record 14.3; SA4 PDF p 72: one cold pipe of 125 in², 69 MW):

| | Study | Engine |
|---|---|---|
| Pressure at boiling, about 700 psi | under 1 s | 807 psia at 1 s, 718 at 4 s |
| Low pressure scram | 1 s | 0.1 s |
| Steam in the primary at 4 s | about 20 % | 36 % of reactor and loops, 43 % with the pressurizer, **miss**: she empties faster |
| ...at 10 s (SA4 PDF p 76) | 50 % | 67 %, 71 % with the pressurizer, **miss** |
| Water left at the end (PDF p 74) | about 5 % of the mass | 3.4 % at 30 s |
| Reactor and containment equal | 30 s | 176 and 175 psia at 30 s |
| Core uncovered, water under the lower grid | 30 s | water below the core's top from 9 s, below its bottom from 13 s (settled, 4.8), **miss**: too early |

The study also lets one boiler's water out through the break; we do not. In port (10 MW) 180 and 176 psia at 30 s. **3 in hole (7.07 in²), 69 MW:** scram at 1.4 s, pressurizer empty at 3 s, 46 % of the vessel's water left at 190 s. **1/4 in hole (0.049 in²):** window 22 at 51 s, low pressurizer level (54) at 94 s, low pressure scram at 300 s (304 in port). She loses 3.3 kg/s, about 53 gpm of cold water, against about 4 gpm of lasting makeup, 10 for a short time (5.10). From 69 MW, acting at 100 s: letdown shut, scram at 368 s; with the waste tank pump, backflush, extra fresh water and SL-6V as well, 482 s. **The level never stops falling.** The leak without a scram of EOP 1 part I is ten times smaller: 0.0049 in² loses 0.34 kg/s, no scram in 540 s.

**Feed line break** (built 2026-12-31; `fault(ship, 'feed_line', 'port' | 'stbd', { in2, inside })`; bore 11.5 in² from the 4 in nozzle of SA1 Figure 23, schedule 80 [estimate]). Two places, on either side of the feed stop (SS-12V port on the console's plate, SS-16V in EOP 3; SS-13V starboard; just outside the containment, SA1 PDF p 276): *inside*, between stop and boiler, spilling into the containment; or before the stop, in the reactor compartment. The stop-check valves stand upstream of both, at the engine room bulkhead (same page), so the drum can drain back through either. The pressure at the hole is where pumps' water and drum's water together equal what the hole lets out at critical flow; the feed valves pump against that pressure and the feed meter reads the pumps' side. Nothing enters the drum but pumped water. The drum gives boiling water until its level is at the pipe, taken at the lower gauge tap, -15.3 in [estimate], then steam. Loss from drum to hole 3 velocity heads [estimate]. No study of this break has been found, so no size of it is checked against one; the signs are checked against EOP 3 (record 17.7).

From 69 MW, hands off, port line, at 10 s unless noted:

| Hole, in² | Feed meter, thousand lb/hr (125 before) | Steam meter (126 before) | Port level, in (2.8 before) | Low level window 66, s | Containment at 60 s, psig (inside) |
|---|---|---|---|---|---|
| 11.5 | 151 | 128 | -8.0 | 13 | 32 |
| 4 | 135 | 132 | -3.9 | 19 | 20 |
| 1 | 125 | 136 | 0.5 | 44 | 13 |
| 0.3 | 125 | 137 | 2.2 | 100 | 5 |

**Feed flow tells only a large break:** the valves are set by hand, so under about 1 in² the falling level is the sign. She does not scram by herself within 90 s; EOP 3 has the operator do it. In port the full break scrams between 30 and 60 s. Shutting the stop saves the boiler only from a hole before it, and the pumps go on feeding that hole until their valve is shut or they are stopped (EOP 3: a leak that continues "requires that the main feed pump be shut off"). The pumps' part of the balance is a step old, so holes under about 0.3 in² settle late: 0.01 in² before a shut stop with the valve wide open spills 228 kg in 180 s at 0.5 s steps where 118 could pass (142 at 0.1 s), right after about 2 minutes; at the valve's place in port, 2 s. With the stop open and the valve wide, a hole of no size loses up to 0.2 kg/s at 0.5 s steps. The books close throughout. Not built: a hole upstream of the check valves, or in the discharge line both boilers share; air drawn into a cold boiler through the hole. No order works the feed stop by itself: the desk sets it (`feed_stop`).

**Open:** the generators book too much of their load when the stops shut, break or no break, and the slip grows with the step: at sea 56 kJ at 0.02 s steps, 182 at 0.1, 912 at 0.5 (145 in port at 0.1). **Open:** the primary's energy book drifts with the step on a break, 105 kJ in 30 s at 0.1 s steps and about 800 at 0.5 (26 in² of the main), of some 2 million; not traced.

Not run: V5.

### 11.4 Ship

| # | Kind | Test | Limit |
|---|---|---|---|
| V1 | Fit | Speed and power table, 5.8 | ±3 % |
| V1b | **Test** | 52 rpm gives 11.4 knots (§24.2); 10, 20, 40, 60 rpm give 2.1, 4.2, 8.6, 13 (§28.1) | ±3 % |
| V2 | Fit | Full ahead to full astern | dead in water 4:02 ±20 s, 4,380 ±440 ft |
| V2b | **Test** | Full astern to full ahead (§11) | dead in water 1:17 ±10 s, 840 ±85 ft; 112 rpm at 5:00. **Misses:** 1:30, 950 ft, 107.7 rpm, at the valve's normal speed, which the log says was used (SA5 Part 1 p 169) |
| V3 | Fit | Sea trial runs | 20,236 shp at 69.5 MW, 22,318 at 75.7, ±2 % |
| V4 | **Test** | Take-home motor | 8.2 knots at 38 rpm, ±3 % |
| V5 | **Test** | Scram at sea from a false flux signal, then restart by the procedure (§42.2) | the plant must **allow** critical again at 23 min: rods can be pulled, xenon does not block it; the motor can be on in under 10 min |

### 11.5 Behavior a player must be able to see

- Open the throttle, touch no rods: power follows by itself, average temperature sags.
- Trim rods: average temperature moves by several degrees, **power hardly at all**. CHECK: 17 cents out gives +4.2 °F and +2.1 MW, because steam pressure rises and the throttle passes a little more.
- Lose one loop and leave its pumps on: the idle side heats and the working side cools (EOP 8).
- Lose control air: gauges drop, alarms lie, real pressurizer level **rises** (EOP 4). **No scram from a false reading.** A real one on high pressure may follow: record when, against about 7 minutes to blackout (§14.4).
- Isolation at 5 psig, true or false: letdown and pump cooling stop, and the clock runs. The steam plant keeps its steam until the operator shuts the stops.
- Go to RUN with no pump at full speed: scram.
- Lose hydraulic supply: act while the accumulators still hold a scram.

---

## 12. Build steps

It is one engine, built in three steps. **Inside a step: build all of it, run every test, then fix what fails.** A step closes when its tests pass, or their misses have a written cause (11.0), and an injected fault turns each test red.

| Step | Build | Tests |
|---|---|---|
| **1. Core plant**, all by hand | Data file with tags; her own core, kinetics and pressurizer (3.4), **with no file of `engines/pwr2` changed**; both loops with steel, each hot and cold leg split at its gate valve (4.2), elevations from 4.2, and the four vessel paths of 4.4; pumps, gate and check valves; kinetics, feedback, rods, xenon, decay heat; boilers with swell; pressurizer, quench tank; the 20 s temperature lag and 1.6 s flow gauge lag | mass and energy closure; S1 to S9 with S3b, S4b, S4c, S6b, S6c; R1 to R5 with R4b; **T1**; T2 (report only); T3, T3b, T4, T5, T5b, T6, T7 (heaters), T11, T12, T15; **a rough B1** right after the L2 changes |
| **2. Whole ship** | **Pressure zones first** (4.6), with flashing on two loops and one break opening to a fixed back pressure; then steam plant, feed, condenser, shaft, ship; instruments, protection, interlocks; **the engine interface** (commands and readings), so the panel can start; relief PR-3V on its gauge, at a fixed set point until the controller comes in step 3; **the failures EOP 2, 4 and 8 need:** all main power lost, control air lost, one loop lost; automatic **starts and trips** (diesels, standby charge pump, isolation), which are not controllers; auxiliaries, electrical, emergency cooling, containment; waste tanks T2 and T3; three starting points (`cold`, `hot_shutdown`, `in_port`) | Z1 to Z4, B1; V1 to V5 with V1b, V2b; T6 with the relief and spray; T7 (spray); T8, T9, T10 (temperature), T13, T14, N1, R6; R5 with a steam break; `run_contract` pattern; every trip by injection; 11.5 by hand; step 1 tests again |
| **3. Finish** | Controllers, the other failures, the other starting points, saves and rewind | T10 (pressure); 11.5 in automatic: hold in manual, then automatic; each failure seen on an instrument; `run_contract` pattern again; all earlier tests again |

**In step 1 the steam plant is a stand-in:** steam demand is given, as a flow or as a valve opening; feed is given at a set flow and temperature. Scram is rods dropped by hand. **Both boilers feed one shared header**, or S5 and T12 mean nothing. There is no PR-3V yet: only the spring safety protects the pressurizer. S6 to S8 are the engine's own rod and feedback functions evaluated at one uniform temperature, not a ride from cold.
**Use this order as checkpoints while building step 1, and to find the cause when a test fails:** heat balance and pumps (S1, S4, R4), reactor (S6 to S9, R1), boilers (S2, S3, T12), pressurizer (T6, T7), then T1. An early failure explains later ones.
**T1 is the one checkpoint that never moves.** If the plant does not follow load by itself, nothing built on top is worth having, because it would be tuned around the mistake.
**Largest technical risk:** flashing with two loops (B1). If the plain step swings, a two-ring version of the core's ring step is needed. That is new math, so it comes first in step 2, and a rough two-loop trial with a plain break comes right after the L2 changes in step 1.
**Before step 1, on paper:** a one-page list of the couplings this ship teaches (`DESIGN_CRITERIA.md` §5), which sets the order of the auxiliaries: **done**, `NSS_COUPLINGS.md`. **Step 1 started 2026-12-30.** The build no longer waits for the current plant *(Tim, the same day: "Savannah doesn't need to wait for sls100.")*; step 1 stays out of `develop` until Tim has seen the results.

**Read unchanged from the current engine** (`engines/pwr2`): L0. **Copied into her own files** (3.4): L2, kinetics and pressurizer; the test tools; the pattern, not the numbers, for protection, instruments, failures, saves and the engine interface.
**New:** two loops with four pumps, the three-pass core, pressure zones, boiler swell, the shaft and the ship.

---

## 13. Estimates and open points

| Item | Now | What would settle it |
|---|---|---|
| Interface, `nss_desk.js` (built 2026-12-31) | every command of the console comes in here and every gauge goes out. **Refused as not built:** automatic positions, `rod_sequence`, exhaust fan P2, valves with no model. **Without a reading:** the gauges in `NO_GAUGE` of `nss_data_desk.js`, each with its reason. The Outside Man's times, the turning gear's interlock and which containment thermometer is which are [estimate] | step 3 for the controllers; models for the rest as failures need them |
| Elevations | table in 4.2, good to 0.5 ft. Core to boiler is only 1 ft, and natural circulation in the loops hangs on it: at 2 MW, a boiler 0.5 ft higher gives 0.40 % of full flow, 1.5 ft higher 1.56 % (measured on the engine 2026-12-30) | a dimensioned side view of the loops. SA1 Figures 15 to 18 were read 2026-12-30: **no heights in them** |
| Stopped pump and check valve | pump resists as when running; valve opens on any forward head | pump and valve drawings |
| Vessel paths: loss shared 56 to 44 between passes 2 and 3; rod channel volume 3.3 ft³ | from the flow split | core pressure drops; orifice sizes |
| Boiler heat transfer: flow or load | flow | more steady points at four pumps and part load |
| Boiler water mass | 8,500 lb; the report also says 9,700 | same as the free surface |
| Steel total | 55,000 Btu/°F from sizes and weights (4.5), against 105,000 implied by K p 555 | what K counts; pump, valve and vessel weights |
| Pressurizer steel | 23,000 lb shell, from the wall sizes; the whole unit is 34,223 lb with heaters and valves (§22.4) | vessel drawing |
| Steel per loop | 5,000 Btu/°F plus tubes, good to 40 %; of it about 400 on the hot leg before the gate valve and 65 on the cold leg end | pump, valve and pipe weights |
| Pump seizure without cooling | at the time limits, §28.2 | not found |
| Gate valve trips the pumps of its own loop only | yes | EOP 1; wiring diagram |
| Water carried along by the ship | 8 % of her mass | V2, V2b |
| Limits of T5, T10, T13 | "about" values, given widths | the original traces |
| Check valve hole | 1 % of pump flow | valve drawing |
| A group effect on temperature coefficient | 0.7 cents/°F above 475 °F | Reactivity Manual BAW-1187 |
| Coefficient above 506 °F | +0.013 cents/°F per °F | same |
| Flush into a shut loop | 0.5 to 2 gpm a pump, from §19.1 | SL-37 |
| Turbine efficiency at part load | full power value | turbine drawings; a steam rate curve |
| Fuel rise, or Doppler | 5.0 °F per MW, the same in both passes, with Doppler times 1.41, to reach -1.2 cents per MW (1.46 until 2026-12-30: the check model had an unsupported 0.87 on the pass 2 rise). **The other way:** 7.3 °F per MW with nominal Doppler. T1 comes out nearly the same (within 0.7 MW), but 7.3 stores 46 % more heat in the fuel, which matters for R3, T10 and T13 | a model of the fuel gap. Run R3, T10 and T13 both ways |
| Feed enthalpy in T1 | **285 Btu/lb,** ruled 2026-12-30. Before that 326, a balancing number that left out 0.6 MW of pump heat (with it, 314). Evidence: run 4D (Figure 84) has the ship at 42.5 MW on about 160,000 lb/hr, which gives about 285, and the report's model at 45 MW on about 169,500, about 298. All steady points of the ship together, with pump heat counted as she counted it (PDF p 158), support about **285, good to 15**, near 45 MW: single points run from 240 to 316, and a 3 % error in steam flow moves one by 27. It helps T1's power, which is why Tim was asked and why scores with 326 and 314 stay printed beside it | the ship's feed temperature during run 3D |
| Swell time constant | 10 s, from a 2012 model, not the ship | no level trace of the ship is in hand. The PWR's first try at swell in the physics came out 4 times too big, and it fell back to a fit on the gauge. **Keep that fallback** |
| Steel conduction | layers of the real thickness (4.5); pumps, valves and boiler heads taken as 3 in walls | their drawings |
| Electric plant, cooling water, air (step 2) | all in `nss_data_services.js`, each marked. The ones that matter to a player: overcurrent signal at 125 % for 2 s; board transfer 0.3 s; second diesel 5 s after the first; a full speed primary pump stays off after a power loss until its switch is worked again; compressors fail after 10 min hot; gauges fade from 20 to 3 psig of air | relay settings and the electric plant's test record |
| One generator, no diesels, two pumps stopped | the engine gives 1,423 kW, the ship's paper 1,373 (limit 27): **declared miss**. The paper counts 230 kW a pump, this spec 200 | a pump power reading |
| Air loss and the primary pumps | their cooling return valves need air to open (final safety report PDF p 63), so losing air also starts the pumps' 15 min without cooling. EOP 4 has the crew stop the pumps (B6) and says all integrity valves close as air is lost (A4) | the drawing of those valves |
| Steam plant and ship (step 2) | all in `nss_data_steam.js`, each marked. Fitted to the two endurance runs, 69.5 and 75.7 MW, so agreement there proves little; the runner's header lists the real tests. **13 declared misses.** The ones a player could meet: ahead to astern, reach 5,440 ft for 4,380 and dead in the water at 266 s for 242 (she is at about 17 knots at 1:30, the ship's track says 13); the 1960 design balance 72 MW for 64; 80 MW feed 339 °F for 345; feed at 45 MW 301 Btu/lb for 285; vacuum 28.15 in at a 75 °F sea for 28.2 | hull drag in a turn; weight and valve times on the trial |
| Cold sea water | **Closed 2026-12-30: the engine stays as it is.** The ship's report blames cold sea, through cold condensate, for most of 6 MW more than design (Reactor Systems Tests PDF p 159). Her own runs do not bear it out: all were at 51 to 54 °F, so it was never measured, and her condensate (78.3 °F) was at saturation, not under it. From 75 to 51 °F the engine needs 3.8 MW less: vacuum -3.9, windage about -0.4, colder condensate and more bleed about +0.5. What does account for the 6 MW against design: 12,000 lb/hr more steam (3.2 MW) and feed at 325 °F for 348 (1.8 MW). The 348 was not read again on the picture | a run of the ship in warm water |
| Condenser vent; surplus steam valves | vent opens at 10 psig, full at 15, 320,000 lb/hr; surplus feed pump exhaust 35,000 lb/hr at 125 psig; deaerator dump 500 lb/hr per psi; all to the main condenser | drawing of the condenser |
| Propeller stopped, and astern | drag 0.46 (a solid disk) and astern thrust 1.00, both upper bounds, not fitted | propeller curves |
| One diesel alone | 806 kW with every heater on, over its 750 but inside 125 %; heater banks 4 and 5 off gives 691. Small propulsion auxiliaries drop out with the volts and wait for a hand. **Built 2026-12-30:** the starters that wait for a hand (primary pumps at full speed, small propulsion auxiliaries) let go after 1 s below 380 V, each by its own sensor. It matters when a diesel is already on the bus as both sets go, so the bus never dies: with four pumps at full speed and every heater on it now holds, where it tripped within 8 s. The pumps alone were not enough. **Still open to the player:** with one pump and the heaters, or two pumps and no heaters, the volts stay over 380, nothing lets go, and the diesel trips in about 10 s unless load is cut. That time follows from the overload trip, itself [estimate]; the diesel was tested for two hours at 125 % | starter data; the diesel's overload relay |
| Air relief valves; sensor ranges of the relays | control air 120 psig, ship's air and start bottles 275; ranges in `nss_data_services.js` | nameplates |
| Seal water, letdown, makeup, poison, rod oil, emergency cooling (step 2) | all in `nss_data_aux.js`, each marked. **Matters most:** seal flow goes as pressure to the 0.8 (EOP 6 only says under 0.89), so lost air puts 60 gpm into the reactor; a square root law gives about 31. **Declared misses:** false isolation lifts the level 15 in in 11 min for about 15; heatup drains 2,152 gal and letdown takes 1.26 MW where this spec had 1,800 and 1.2 (corrected) | a seal flow curve; valve data |
| Shut loop (step 2) | bypass 5 gpm at 25 psi: enough for evenly warmed water, but heat at the tubes takes the loop 31.5 psi over the reactor side (**declared miss**, limit 25). No stirring in a shut loop. Pumps started in it warm it (536 °F after 5 min) and push 24 kg out through the bypass; their work goes as the density of what they turn in, so a loop that boils stops heating. A gate valve's opening flow is not choked, so the refill takes 1 to 2 s, likely too fast | a drawing of PR-10V |
| Water nearly gone | **Solved 2026-12-30.** On breaks of about 5 in and more the engine stopped itself with under 1 % of the water left. The cause given here before (one pressure for all nodes) was wrong. With grams of steam in a tube cell or a core pass, one step's heat took it thousands of degrees past the boiler or fuel that gave it. Now each sub-step carries steam no further than its source's own temperature, and the boiler or fuel keeps the rest. Tried: 5 to 12.56 in, cold and hot legs, 300 s: none stops, all end at 14.7 psia, energy closes to 1e-7. **Not tried yet:** emergency water into an empty reactor | - |
| Water just short of boiling | **Solved 2026-12-30.** 2 of 145 random rides with small breaks and shut loops stopped the engine. Such water gives way to falling pressure some hundred times more than to rising, and the solver knew only the rising slope. It now tries the falling one before it cuts the step: about 270 rides, none stops. The large hot leg break refilled with cold water stops in 1 ride of 6, before 5 (**declared miss**) | - |
| Surge tank without cooling | with no letdown or seal cooling water the tank boils in about 17 min [estimate]: the pumps lose their suction and relief SL-10V, set 100 psig [estimate], lets the steam go | set point of SL-10V |
| Low reliefs, purification | PP-61V to 65V, 60 psig, one on each bed and filter [sourced] FSR p 112. Their size, and that the beds' water goes the same way as the filters' (to the surge tank), are [estimate] | a purification drawing |
| Turbine wide open at 80 MW | takes about 212,000 lb/hr, so the dump carries about 20,000 [derived] | - |
| Dead volume | 200 ft³; 125 of it seen on SA1 Figure 24 | the rest of the vessel's corners |
| Loop volume beyond the gate valves | 124 of 155 ft³, good to about 3 | a pipe drawing with lengths |
| Most steam the boiler water can hold | 80 % of the space below the drum, and four times the water's volume. Without a limit the gauge hides a nearly empty boiler when far too much steam is drawn; 70 or 90 % moves the low level alarm by 20 to 30 s | a circulation test |
| Boiler steel, inside film | 5,000 W/m²K wet, 50 dry; all of it taken as 1.85 in drum wall | shell drawing |
| Shrink from extra feed | almost none: 30 % more feed at normal temperature lowers level by 0.2 in at most by any physical share. Lawson and Turso's model has about ten times more, with no derivation shown. The share of flashed steam that lifts the level sets the dip for cold feed (100 °F, 30 % more): 0 gives -0.96 in, 0.3 -0.55, 0.6 -0.18, 1.0 none | a level trace of the ship |
| Steam condensing on the water surface in a surge | 20 s time constant, set so that the design surge peaks midway between the sources' 1,825 and 1,930 psia. So that test is a **fit**. How fast the 21 ft³ arrives matters too: 1,880 psia in 90 s, 2,136 in 3 s | a recorded pressure trace of a load cut |
| Funnel in the pressurizer | not built. §22.4 reads the drawing as a tall open funnel over the surge pipe: surge water rises inside it and spray falls over it. In the engine surge water lies at the bottom, mixing in 600 s (the PWR's own tuned constant), and condensation at the surface stands in for the funnel | vessel drawing; a pressure trace beside a known surge, such as run 3D |
| Pressurizer module, chosen while building | surge line 2 ft³; bottom water mixing 600 s; hot part of the heater rods starts 10 in up; heat loss 8.15 kW, fitted; carbon steel heat capacity 0.136 Btu/lb-°F and conductivity 43.5 W/m K at 600 °F from EN 1993-1-2, a general formula, not her plate; quench tank water 100 °F, its relief 36,000 lb/hr; air 120 °F; safety reseat 1,890 psig is [sourced] §12.6. An open valve on a full vessel passes water through the area its steam rating gives (Napier's rule), as a jet down to flash pressure. **At 0.5 s steps** a fast cold surge that fills the vessel overshoots by up to 60 psi (2,082 psia against 2,022 at 0.02 s): it matters to a trip or a peak read in fast-forward | vessel drawing; quench tank data |
| Loop module, chosen while building | cold water let into steam mixes over 0.02 s, half of the shrinking allowed at once; steam in a dry fuel pass no hotter than 2,550 °F; owed surge heat paid over 10 s; two pumps weigh 10,000 lb a loop. Quench time from 0.005 to 1 s moves a 3 or 4 in break by at most 16 psi and 0.7 % of the water | a break test on a small rig |
| Natural circulation, pumps off | two forms, each with a steady flow, though in the weak one the temperature keeps rising: loops at about 1 % of full flow, or water turning inside the vessel (up pass 2, down the rod channels: 1260 PDF p 79) with the loops at 0.3 to 0.5 %. A 1 % change in power can flip it. **At a constant 2 MW the weak form boils a fuel pass at about 23 min.** With falling decay heat after 80 MW no pass boils in 2 h | any ship test with all pumps off |
| Boiler module, chosen while building | drum to header loss 15 psi at rated flow; throttle opening 1 = rated flow at 460 psig; stop valve 0.5 s; 60 % of flashed steam lifts the level; void as a power of steam volume; water carried over when steam space is under 5 % of the drum; line flow no more than 45 % of drum pressure; which safety opens first | a level trace of the ship; valve drawings |
| Boiler free surface | 56 ft² gross, 40 to 60 with baffles | an inside drawing of the drum; the site's Steam Drum page |
| Level nozzles | the three nozzle pairs on the drum head, 30.6 in apart | a labeled drum drawing |
| Level controller gains | none. Shape known: level error plus steam flow sets feed flow, and a second controller moves the valve | full text of Lawson and Turso 2012 |
| Feed temperature below 69.5 MW | straight line to 270 °F | not found |
| Loop imbalance | **not built: both boilers equal.** At 76 MW the ship's port boiler made 5 % more steam than starboard, 148,000 against 141,000 lb/hr (Reactor Systems Tests PDF p 160). The cause was not found | the reason for it |
| Flow gauge lag | 1.6 s, fitted to the ship's coastdown trace | the flow transmitter's data; a second recorded pump trip |
| Pump head at half speed | a quarter of full speed; the ship's flow says about 9 % more flow | half speed pump curve |
| High pressure trip votes | single | same |
| Ship speed reading for the cutaway | a speed log on the bridge, assumed | a bridge photo or equipment list |
| Rod speed switch positions | 5 to 15 in/min | close photo |
| Letdown side | port, disputed. The staff's combined drawing also shows it on the **port hot leg, reactor side** (T/SML-J-407) | containment panorama |
| Slow, Half, Full pairing | 20, 40, 60 rpm | SOP 4101 |
| Alarm windows | all read (§23.2). Open: the numbers of 10, 73, 108 and 153, and the words of 148 | the set point list; Operating Manual Volume 2 |
| No-flow heat transfer; dead volume exchange; PR-3V capacity; gate valve bypass size; throttle trip on low oil | 11 % of UA; 150 gpm; 18,000 lb/hr; 5 gpm at 25 psi; 5 psig | drawings of the valves; a trace of an isolated loop |
| Westinghouse option: make, head and flow of the 1965 spares | make derived (§46); head and flow taken as those of the original pumps | the 1965 outage report; a dated photo of the pumps |
| Trip and isolation reset rules; feed suction lost at gauge zero; emergency switchboard on port; pump lineups and histories of the starting points and of T10, T13, T14 | as written in 5.7, 5.9, 5.11, 6, 8 | the Operating Manual; the test logs |
| Makeup SL-121V | port boiler only; the safety report says both (§43.1) | drawing SL-37 as revised |
| Boiler running dry; loads dropped when a generator is lost; mending times | UA in proportion to water left; 336 kW (5.9); 30 min to 4 h | an accident trace; the load list; - |
| Rod tests, 0.48 to 0.52 s | read as time to two-thirds of the stroke | the test procedure |
| Pump current | 200 kW a pump at power factor 0.80, 321 A; low alarm at 250 A | pump nameplate |
| Neutron source | 3e-11 of full power with all rods in, from 30 counts/s in record §26.8 | the startup channel's calibration |
| Rod drop details | licence curve all in at 4.0 s; a rod dropped from part height takes the full stroke times | a drop trace |
| Void and pressure terms | void shared between the passes like the moderator; pressure 0.009 cents/psi at 250 °F and 0.03 at 508 °F (§12.4), flat outside | BAW-1187 |
| Coefficient below 96 °F | first slope carried on to zero | same |
| Worth with many rods out | group worths are simply added. All rods out, clean, 508 °F: 9.4 % dk above critical, against 7.2 in the design curve (§14.2); at 85 °F, 13.7 against 9.9. **Spoils:** pulling far past the normal pattern, and several stuck rods in a cold core (four A, B or C rods out is critical at 85 °F; the ship stayed subcritical, §12.4). Normal startup, power, scram and one stuck rod are fine | the core map, below |
| Heatup pressure limits | **in hand:** PS-09 Figure II (record §37.1). Not a plant effect: draw it as a limit band on a trend, for the heatup scenario | Figure III, for fewer pumps |
| T4 | 472 is printed; 482 is the likely intended number | the study's own run records. Not expected to survive |
| Reactor power in port, parts joined | 10.3 MW with all known users of steam on, against the 12.5 ruled. Ship's load 1,430 kW, feed 65 gpm on the port pump against the "about 100" of section 8 | a heat balance in port; who takes the other 2 MW |
| Hot shutdown does not stand still | cools 40 °F an hour: letdown takes 1,250 kW, ship's steam 350, decay heat and pumps give 120 (measured, parts joined). Whether the watch cut letdown back is not known | SOP for hot standby |
| Containment pressure in the largest rupture | against the ship's own study: peak 179 psig (1.24 MPa) for 173, 50 at an hour for 52, but 100 at 10 s for 132 and 97 at 300 s for 128 (measured; pinned as misses). Inside steel surface, stirring by the jet and touch of the lead are moved to that study | SA4 PDF pp 81, 82, 114 |
| Windows with nothing behind them yet | 23 of the 106 of step 2 stay dark: oil of main turbine, generators, feed pumps and diesels, diesel water and day tank, shield tank, waste tank pressure, rod motors, seal strainer, void fans, power supply bypass, scram connector. List in `nss_data_instruments.js` DARK | panel spec 6.2 |
| Low loop temperature, windows 33 and 34 | read the cold leg [estimate]; the tag gives 450 °F but not the place | record 37 |
| Activity on the ship | water activity is sourced (5.0E-2 microcurie/cc at full power, manganese 56); how much gets airborne, passes filters or reaches the glands is [estimate], so channel readings in an accident are right in kind, not in size. Leaks into boilers and cooling water wait for the failures of section 10 | FSR PDF pp 73, 81; RST p 181 |
| Level rise in a false isolation | 15 in in 4 min; EOP 7 says "will probably take about 15 minutes". 15 in is about 73 gal hot, or 5 gpm, but the seals alone take in 10 gpm in normal running and 16 with their return shut (measured). Pinned as a miss | EOP 7 B4 |
| Containment air in port | 94 °F (34 °C) average with sea at 54 °F; the ship's 128 °F comes out with 95 °F water on the coils. Whether the watch throttled the coils in cold water is not known | FSR 9.2.7.2 |

**Not in version 1:** steering, core life, refueling and samarium, rod worth that changes with pattern, flux shape, two-phase accident detail past core uncovery, elevators, hotel systems; starting water solid; losing the control room; fire, collision and sinking (emergency plans 1 to 3), flooding the lower void; hydrogen, sampling and water chemistry (the phone reports a normal value).

**First to add later: a coarse core map**, a few rings and layers instead of one point *(recommended to Tim 2026-12-30; version 1 stays simple)*. It would let rod worth follow the rod pattern (S6c misses by 32 cents, S6b by up to 66) and let the cutaway show a true power shape.

**After this:** the cutaway spec, `NSS_CUTAWAY_SPEC.md` (approved 2026-12-30), and the panel spec, `NSS_PANEL_SPEC.md` (approved 2026-12-30). Its section 9 is carried into 5.9, 5.10, 8, 9 and 12 here.

## Review of the joined plant, 2026-12-31: what was wrong and what stands now

Twelve findings of an independent reader who drove her as one plant. Each has a check in `run_nss_whole.js` (group N) or `run_nss_desk.js`.

| What | Now | Tag |
|---|---|---|
| The bus took more from a generator than its steam made | a set's limit is what the nozzles pass against its back pressure; the books compare bus and steam | [derived] |
| No back pressure trip | trips each set at -5 psig behind it; its sensor can fail (`exhaust_tg_1`, `_2`) | trip [sourced] SA1 p 378, SA5 Part 1 p 124; set point [estimate] |
| Letdown's relief and the seal line breaks vanished | relief into the quench tank; `drive_break` into containment; `header_break` and `tank_break` into the machinery space (`aux.spill`) | [derived]; the header's place [estimate] |
| A rod oil trip was for good | job `oil_reset`, 5 min: tops the tank up; refused while the motors are over half their hour hot | [estimate] |
| Relief, spray, blowdown worked without air | shut | [sourced] EOP 4; the relief's stop PR-2V keeps its place [estimate] |
| Backflush from nothing | out of the condensate, needs a condensate pump | [sourced] EOP 1 |
| Auxiliary boiler steamed in a blackout | needs a main bus | [estimate] |
| Primary pumps never seized | at the time limits; the pump stays out until mended | limits [sourced], seizing [estimate] |
| Flow dial lagged twice | once | [derived] |
| Purge ran on through isolation | shut by its attendant at the signal | manned valves [sourced] CC-CI-49; at once [estimate] |
| A feed valve taken by hand needed no air ever after | the console is refused until he hands it back (`release`) | [estimate] |
| Unknown faults accepted | refused | |
| Boric acid could not be pumped in | job `emergency_makeup` runs DK-P3 and opens its discharge DK-17V, shut in standby | valve [sourced] POS DK-48; record §21.6 has it locked open: the procedure wins |

**Review round 2, 2026-12-31.** Ten of the twelve held. Changed:

| Found | Now | Measured |
|---|---|---|
| Low header: the bus took power steam had not made, and flickered | what the bus took too much is owed: steam makes it good beside the load, or it comes off the next limits, within about 1 s [estimate, numerical] | 48 min of cooldown to 94 psig: 0.1 kJ, was 22,800 |
| Boric acid reached the primary and did nothing | its holddown goes to the core as reactivity, 1 % for 0.3 g/kg | 1.8 g/kg: 10.3 MW to 0.07 in 60 s, no rod moved |
| One boiler flooded, one steaming: header and users jumped from step to step | the steam main holds 25 kg (about 60 ft3) [estimate] and mixes; the weight of water is counted once, in the boilers' valve law | bus holds 450 V, was 418; flow 45 kg/s at most, was 360 |
| A save from before a field was there broke the next order | `whole.restore` fills it; the new books start there | |

Not changed: a seized pump is mended by the instructor only; the ship has no job for it at sea. Shutting both steam stops at full load gives the bus one step it had not been told of (144 kJ at 0.05 s); it is owed, and taken back when the set carries load again.

`standby_reset` needs no command: a spare pump's call ends when its switch leaves AUTO.
