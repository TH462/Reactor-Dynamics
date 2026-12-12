# 08 — Accident Study: Three Mile Island Unit 2 (1979)

**Document:** PWR-X01  
**Title:** Three Mile Island Unit 2 — the four hours in the control room  
**Revision:** 33  
**Category:** Accident case study (sourced narrative + walkthrough)  

---

## 1.0 The plant and the night

**What this chapter is.** The TMI-2 accident as it can be lived on *this* plant: what the crew
saw, what they believed, what they did — and what happens when the same actions are taken on this
board. Every historical clock and every operator-reasoning claim below is quoted from the primary
listed in §7.0. Every plant number is a measurement taken on this plant through the full stack
(service → control layer → engine), re-taken on 2026-12-10 for the smaller relief valve; where the model departs from the history, the
departure is stated in the same row rather than smoothed over.

**How to run it.** Open **Main Menu → Walkthroughs** and press **Start** on the *Three Mile Island Unit 2 — the chain of events to core damage* row, under *Incidents*. The walkthrough
starts at full power and injects the failures behind the scenes, on the step that needs them; you
operate the board. It is on the **preview channel** while the two playthrough reviews are open.
Free play alternative: start Hot Full Power and inject **Loss of Main Feedwater**, **Auxiliary
Feedwater Failure**, **PORV Stuck Open** and **PORV Indicator Stuck Closed** together
(**07** PWR-E01, PWR-E12, PWR-E07, PWR-E08).

**One walkthrough, and the retired first one.** The walkthrough runs twelve steps in the right-hand column, organised around five key ideas, with a **What happens next** block on each card. It follows the causes until the cladding passes 2200 °F (1204.4 °C), then plays the actions that end it: the block valve and injection. The board dims to what each step is about, and the opening shows its events one at a time. Step 7 opens the auxiliary feed block valves, as the crew opened theirs at eight minutes; it comes after the crew's STOP, as in 1979, so on this plant it lands near 12 plant-minutes. There used to be a longer first walkthrough, *the four hours and the pump restart*, which stopped short of core damage because the core heat-up had not been built when it was written; it was retired on 2026-12-12 (owner: *"That walkthrough is defunct."*). **Where §2.0 to §6.0 below say "the walkthrough" without more, the figure was measured on that first walkthrough's route** (the crew's own actions, every press made promptly); "the second walkthrough" means the one that remains. Those rows are the measured history of the crew's route, not a description of anything you can still start, and they have not been re-taken on the surviving walkthrough's route.

**The strip chart carries the chain.** From step 1 the chart shows primary
pressure, pressurizer level, RCS inventory and the relief valve on a 30-minute window, which step 8 widens to 2 hours and adds CORE UNCOVERED to; the deciding steps also print the live pair **PRESSURIZER LEVEL | RCS
INVENTORY** on the card, so the gauge and the water it is supposed to measure can be read side by
side. RCS inventory has no instrument on this board: it is the true coolant mass, shown as the
explicit diagnostic overlay, and in Realistic mode the card prints only the gauge.

**The first minute arrives one event at a time.** Step 2 is the polisher (its POLISHER STATUS lamp
reads FAILED; no polisher model, §6.0), the main feed pumps tripping, the turbine trip after them,
and the relief valve lifting and not reseating. Each event holds the clock for a few seconds with
the board lit on that row, because the events are seconds wide and are not the player's to control:
the primary pressure spike peaks about six seconds in and is over by thirty-five. The sim resumes
when you press **Continue**; **Rewind step** and **Stop** release it too.

**One thing is armed earlier than it is narrated, and it is a plant fact rather than an authoring
choice.** The stuck relief valve is armed with the feed-pump trip on step 2, before the beat that
tells you about it. The stick does nothing to a shut valve: it latches on the first lift,
the valve lifts about five seconds in and reseats near twenty-five, and measured full-stack the
accident happens if the failure is armed at or before **21 seconds** and does not happen at all at
22 — the plant settles at **1989 psi (13.71 MPa)** with pressurizer level 41.5 % and the valve
shut. A narrated chain cannot spend that budget, so the arming rides with the initiating event.

### 1.1 Two different plants

| | TMI-2 | This plant |
|---|---|---|
| Type | Babcock & Wilcox, two once-through steam generators | Westinghouse-style, **one** U-tube steam generator (lumped single loop) |
| Rating | **2772 MWt** (GEND-061 §4.3) | **300 MWt**, ≈ **100 MWe** |
| Relief-valve setpoint | **2255 psig (15.55 MPa)** (Appendix II.1 E6) | **Press SP + 100 psi (0.69 MPa)** — **2335 psi (16.10 MPa)** at the normal **2235 psi (15.41 MPa)** program, and it follows the setpoint down a cooldown (**03** §6.1) |
| Relief capacity | one power-operated relief valve at 2772 MWt | **TMI-2's per MWt**, for one of two automatic valves — 1/3.6 of the real plant this one is modelled on (two valves at **179,000 lb/hr** each and 1520 MWt). The board's **Open** works a third valve, the real plant's size (**03** §6.1) |
| Vessel level instrument | none | none — the same gap, and it is the whole reason the pressurizer is read as an inventory gauge |
| Reactor trip on turbine trip | **not fitted** — *"Some other vendors-GE and Westinghouse-voluntarily provided for these 'anticipatory trips' in their designs"* (Vol. II Pt 2) | **not fitted** — left out of this simulator so the accident can be reproduced by hand (**09** §2.0). The real plant it is modelled on has one |

**Why this plant leaves the anticipatory trip out.** At TMI-2 the
turbine tripped and the reactor kept running for eight seconds; primary pressure climbed into the
relief valve, which is the event the whole accident hangs from. The report is explicit about what
the missing feature cost and what a fitted one would have done:

> *"The anticipatory trip prevents, in most instances, the opening of the PORV… The influence of
> the lack of such a feature is to decrease the time available to the operating crew to cope with
> the event."* — Vol. II Pt 2

A plant like this one has that trip (Ginna Technical Specification Bases B 3.3.1 Function 14,
ML20339A221). With it, the scram turns pressure before it reaches the valve, and there is no stuck
valve to find. This simulator leaves it out, so stopping both feed pumps is enough to lift the
valve — and the departure is itself the first lesson: one relay decides whether this night is a
routine trip or an accident.

---

## 2.0 The first minutes — 04:00:36 to 04:02:39

**NOTE — how to read the clocks.** The source quotes a wall clock for the first two events only
(04:00:36 and 04:00:37) and gives *elapsed time after initiation* for everything after. **Every
other wall clock in this chapter is derived** by adding the elapsed time to 04:00:37 — arithmetic
on the source, not a quote from it.

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **04:00:36** | −1 s | Condensate pump CO-P1A trips — postulated closure of the condensate polisher valves *"because of water in the control air system"* (E1) | No polisher model — a **scripted, indicator-only** event: POLISHER STATUS reads **FAILED** and nothing else in the plant moves (§6.0). Walkthrough step 2 lights it a few seconds before the feed loss (§1.0) |
| **04:00:37** | 0 s | *"Feedwater pumps FW-P1A and FW-P1B tripped"* (E2) | **Loss of Main Feedwater** injected, **and the relief-valve stick armed with it**; FEED FLOW to 0. Walkthrough step 2 |
| 04:00:37 | 0 s | Turbine trip follows, *"Normal following trip of feedwater pumps"* (E3) | Nothing injected — the turbine trips out of the feed loss on its own, within about a second. TURBINE TRIP lit. Narrated in walkthrough step 2 |
| 04:00:37 | 0 s | Auxiliary feed pumps start into **valves already shut** — *"Block valves EF-V12A and EF-V12B were closed"* (E4) | **Auxiliary Feedwater Failure** injected, hidden — the pumps run and deliver nothing. Walkthrough step 1, which only asks you to look over the plant |
| **04:00:40** | 3 s | *"RCS pressure reaches the setpoint of the pilot-operated relief valve (PORV) RC-R2. PORV opens. (Setpoint = 2255 psig)"* — **2255 psig (15.55 MPa)** (E6) | The relief valve lifts at **5 s, 2346 psi (16.175 MPa)**. Its setpoint here is **Press SP + 100 psi (0.69 MPa)** = **2335 psi (16.10 MPa)** at the normal program (**03** §6.1) |
| **04:00:45** | 8 s | *"Reactor trips on high pressure. (Setpoint = 2355 psig)"* — **2355 psig (16.24 MPa)**; the reactimeter peak is **2346 psig (16.175 MPa)**, the strip chart **2435 psig (16.79 MPa)** (E7) | **The reactor trips at 9 s on high pressure**, 2350 psi (16.20 MPa), as TMI-2's did. *(The historical peak and this plant's lift pressure share their digits by coincidence: different plants, different datum.)* |
| **04:00:50** | 13 s | The valve is told to shut at **2205 psig (15.20 MPa)** and does not: *"Valve did not close."* The lamp is a solenoid indication — *"Light 'off' indicates solenoid deenergized. There is no actual position indicator."* (E12) | **PORV Stuck Open** was armed on the feed trip and **latches on the lift at 5 s**; the walkthrough injects no separate lamp failure: on this plant the relief valve's position lamp is the crew's own, and the walkthrough's step 2 holds the clock a few seconds on each of E6, E12 and the tailpipe alarm (E20) as they land. In free play, **PORV Indicator Stuck Closed** makes the lamp lie; until it is injected the lamp reads honestly, which is what the crew had for their first thirteen seconds |
| 04:00:52 | 15 s | Pressurizer level peaks at **255 in**; *"RCS parameters are normal."* (E17) | — |
| **04:01:07** | 30 s | Relief-line high-temperature alarm at **239.2 °F (115.1 °C)**, dismissed: *"Alarms were not considered abnormal, because the PORV had previously opened."* (E20) | Tailpipe temperature rises above hot-leg temperature and stays there — the unalarmed indication that tells the truth (**03** §6.1, ~**302 °F (150 °C)** class while relief passes) |
| 04:01:55 | 1 min 18 s | Both steam generators dry out: *"Indicates dryout. No feedwater was being admitted."* (E28) | At 1 min: **1933 psi (13.33 MPa)**, pressurizer level 46 %, RCS mass 99.6 %; the steam generator still holds 53 % |
| **04:02:39** | 2 min 2 s | Safety injection actuates on its own — *"Actuation on low RCS pressure (setpoint 1600 psig.)"*, **1600 psig (11.03 MPa)** (E31) | Safety injection actuates at **2 min 27 s** on low pressurizer pressure, **1715 psi (11.824 MPa)** (**09** §2.0) |

**The lesson of these two minutes.** Nothing on either board was lying about *itself*. The lamp
reported the signal it was wired to report; the tailpipe alarm reported a hot pipe; the
pressurizer reported its own level. What was missing at TMI-2 is missing here too — a direct
reading of how much water is in the vessel.

---

## 3.0 The deception — 04:03:50 to 04:06:28

### 3.1 What the crew knew

The standing condition, in the report's own words:

> *"No instruments are provided for reading the level of water in the reactor vessel."*
> — Vol. II Pt 2 §II.A, Figure II-6 caption

> *"Their training on this particular equipment has taught the operators that the only credible
> check on the amount of coolant in the system is the indicator showing water level in the
> pressurizer… If the pressurizer level remains high, the operators are not trained to anticipate
> that coolant water may be leaking out of the primary system."* — Vol. I

> *"the operator training at Met Ed, at B&W, even back in the navy, tells these men that the
> condition to avoid at all costs is 'going solid'"* — Vol. I

### 3.2 What they did

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **04:03:50** | 3 min 13 s | *"ESF emergency injection bypassed by operator."* (E33) — taken **before** any valve was touched | There is no engineered-safeguards bypass switch on this board (**03** §17.4). The nearest action is the **trip block** on the safety-injection trip, gated by permissive **P-11**, **1973 psi (13.6 MPa)** (**09** §2.0) |
| **04:05:07** | 4 min 30 s | *"Operator throttles makeup valves (MU-V16) to reduce injection flow."* Purpose: *"(a) to reduce rate of rise of pressurizer level (b) to prevent pump damage as RCS pressure drops."* (E35) | Injection is **On / Off** here, with no throttle valve (§6.0). Securing it is refused for **60 s** after actuation and until the reactor is tripped (P-4), so from about **3.5 min** here — the crew's clock works on this plant |
| 04:05:15 | 4 min 38 s | One of three makeup pumps stopped, two valves shut, two throttled (E36) | No partial equivalent — one control, one decision |
| **04:05:29** | 4 min 52 s | Letdown raised to its high limit as part of the *same* action: *"they stopped makeup pump MU-PlC and increased letdown flow to its high limit"* (§II.A); flow alarms above **160 gpm** six seconds later (E37, E38) | **Letdown Orifices A + B** — the maximum lineup on this plant, a net drain against charging (**03** §7.3) |
| 04:05:37 | 5 min 0 s | Pressurizer level peaks at **377 in** (E39) | Level bottoms near **38 %** at 4 min here and then climbs; it pegs at **100 %** at **11.7 min**, with **96.2 %** of the mass still aboard and the plant at **1044 psi (7.198 MPa)** |
| **04:06:28** | 5 min 51 s | *"Pressurizer level goes offscale high (greater than 400 inches)."* (E43) | — |

### 3.3 The coupling, on this plant's numbers

**They throttled on a level that was still rising, not on a pegged gauge.** The sourced order is
throttle at 4 min 30 s → level peaks at 5 min → off scale at 5 min 51 s. The reaction was to the
*rate*.

On this plant the same divergence is **emergent physics, not a script**: at 12 minutes the
pressurizer reads **100 % on 96 % of the plant's water**, while pressure has fallen from
2235 psi (15.41 MPa) to **1044 psi (7.198 MPa)** — and an hour later it still reads 100 %, on 63 %. Steam forming in the hot leg pushes liquid up
the surge line; the gauge measures the surge, not the inventory. Rising level with falling pressure is the
signature — one of those two indications is about water and the other is about heat, and only
their disagreement carries the diagnosis.

**WARNING:** Do not throttle or secure injection on rising pressurizer level alone. Read the
subcooling margin and the pressure trend with it.

---

## 4.0 Boiling and the pumps — 04:06 to 05:41

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **04:06:27** | 5 min 50 s | *"RCS pressure reaches minimum (~1350 psig), then begins to increase. Temperature reaches saturation."* — **1350 psig (9.31 MPa)**; *"Reaching saturation temperature means that steam voids can form in system"* (E42) | Board **subcooling margin 0.0 at 7.5 min** |
| **04:08:37** | 8 min | *"operator finds emergency feedwater block valves EF-V12A and EF-V12B shut and opens them"* (E49), on three cues — *"low OTSG level, low steam pressure, high emergency feedwater discharge pressure"*. The report's verdict: *"the 8-minute delay in restoring emergency flow did not directly affect the outcome of the accident-though it did serve to divert the attention of the operators"* (Vol. I) | Opened at about **12 min** on the walkthrough: plant at **1044 psi (7.198 MPa)**, RCS mass **96 %**, and the steam generator is back above 30 % six minutes later. **On this plant the delay does not decide the outcome either:** on the second walkthrough's route the fuel is damaged at about 2 h 37 min whether the valves open at 0.2, 8 or 12 minutes; never opened, at about 1 h 31 min (§6.0) |
| **04:10:37** | 10 min | First reactor coolant pump high-vibration alarm — *"Indication of voids in system. Apparently not recognized."* (E56) | **RCP CAVITATION** stands from **7.5 min** — a step, not a ramp, as the margin reaches zero. Indication only: no damage model, no automatic pump trip |
| 04:30:37 | 30 min | RCS at or near saturation and staying there | **1030 psi (7.102 MPa)**, RCS mass **87 %** |
| **05:13:37** | 1 h 13 min | Loop B pumps secured: *"Operator stops reactor coolant pump RC-P2B because of increasing vibration and decreasing flow and amperage"* (E99) | The cue has stood for over an hour. **RCP FLOW reads 70 % at 76 min**, with **63 %** of the coolant left — the walkthrough's cue to stop them |
| 05:20:37 | 1 h 20 min | *"The operators now have adequate information to deduce that the PORV is open — (a) No reduction in outlet temperature, and (b) PORV outlet 70°F hotter than code safety outlets."* (E103) | The same comparison is on this board: tailpipe temperature against hot-leg temperature |
| **05:41:37** | 1 h 41 min | Loop A pumps secured — *"The pump has been operating without adequate suction head."* (E111). Then: *"As soon as all the pumps were stopped, circulation of coolant decreased drastically, because natural circulation was blocked by steam."* (§II.A) | Forced flow stops. The primary **holds about 1025 psi (7.067 MPa)** through this window, on the auxiliary-feed level hold, above the accumulators' 665 psi (4.585 MPa). The core starts to uncover near **100 min** and is half dry at **123 min** |
| **06:11:37** | 2 h 11 min | Loop A hot leg **off the top of its scale** — *"TAVE will not be correctly shown."* (E119) | **The hot leg never pegs here** on the first walkthrough's ride. On the second walkthrough, fed from step 7, nothing runs out of scale either: the hot leg holds near 548 °F (286.7 °C) and the subcooling margin at 0 through the heat-up (§6.0) |

**The pumps are the hard lesson.** Vibration, falling flow and falling amperage all said the same
thing — the pumps were passing a froth and had no suction head. Securing them was the correct
equipment decision and it removed the last forced circulation from a core that could not set up
natural circulation, because the loops were full of steam.

---

## 5.0 The block valve and the recovery — 06:18 onward

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **06:18:37** | 2 h 18 min | *"Operator closes PORV block valve RC-V2."* / *"RCS pressure begins to increase."* (E122, E124). The relieving shift supervisor read the discharge temperatures: *"Mehler dismisses the pressurizer level reading and moves to a fresh conclusion: The PORV is leaking."* (Vol. I) | **PORV Block Valve**, one click. Discharge goes to zero, whatever the relief valve is doing — the block valve is upstream of it (**03** §6.2). Pressure barely moves here, near **1025 psi (7.067 MPa)**: the fed steam generator sets it. The walkthrough shuts the valve when the core is half dry, at **123 min**, and the tailpipe cools below 400 °F (204.4 °C) in under five minutes. On the second walkthrough the valve is shut just after the damage latch, at about 157 min, and pressure is near 1025 psi (7.067 MPa) at the click and rises to at most 1098 psi (7.571 MPa) as the hydrogen made in the heat-up adds its pressure: the fed steam generator still condenses the loop's steam, and the hydrogen this model now carries does not stop it — a U-tube generator keeps condensing on the tube length the gas leaves clear — where TMI-2's pressure climbed to 2055 psig (14.17 MPa) within the hour (§6.0) |
| 06:28:37 | 2 h 28 min | Loop B hot leg off scale: *"There is now clear evidence of superheating in the hot legs."* (E126) | — |
| 06:45:37 | 2 h 45 min | *"Radiation alarms are now indicative of extensive fuel damage."* (E136) | **Not modelled on this path** — see §6.0 |
| **07:12:37** | 3 h 12 min | Block valve **reopened** *"in an attempt to control RCS pressure"* (E163) | — |
| **07:20:37** | 3 h 20 min | Injection restored by hand: *"ESF manually initiated. Makeup pump MU-P1C starts."* Post-accident: *"Rapid quenching probably caused major fuel damage."* (E167) | Injection restarts on one control. Started at about **128 min** it covers the core again in **13 minutes**; the subcooling margin is back above 10 °F (5.6 °C) at **3 h 29 min**. On the second walkthrough, fed since step 7, pressure is already between 1020 and 1040 psi (7.033 and 7.171 MPa), so injection enters at once and the core is covered again about 14 plant-minutes after the press |
| ~07:27 – 07:30 | ~3 h 27 – 3 h 30 min | Not sustained: safety injection reset, the makeup pump stopped, the block valve shut again — the reason is rationing, not diagnosis: *"There was thus an inclination to use ES as little as possible (high pressure injection water is taken from the BWST)."* (§II.A) | This plant has no injection water inventory to ration — a declared simplification, and it removes the pressure the crew was under |
| **07:41** | 3 h 41 min | Block valve **reopened again** (§II.A) | — |
| **07:56** | 3 h 56 min | Safety injection actuates again, injection at maximum (§II.A) | Not played: the surviving walkthrough ends at 07:20:37, when injection is restored (the first walkthrough ran on to here, with the plant full and the core undamaged) |
| 09:43 | 5 h 43 min | The RCS is repressurized and held between 2000 and 2200 psig *"by operation of the PORV block valve"* for the next hour and a half (§II.A) | The same control, used the same way |
| **13:50:37** | 9 h 50 min | Hydrogen burn in containment, heard as an *"Audible 'thump'"*, **28 psig (0.193 MPa)** peak, read at the time as *"electrical noise"* (E273) | **Not modelled** — §6.0 |
| **19:50:37** | 15 h 50 min | *"Start reactor coolant pump RC-P1A."* Post-accident: *"Adequate core cooling now has been established."* (E347) | A real handswitch |

**The recovery is one valve.** Everything upstream of 06:18 is diagnosis; the action itself was
available from the first minute. **This is the step to take away from the chapter:** an open
relief path is stopped by the block valve whether or not the relief valve can be commanded shut,
and whether or not its lamp agrees.

### 5.1 Correct recovery on this board

| # | Action | Why |
|---|---|---|
| 1 | Read subcooling margin and pressure trend together | The leak signature. Rising level does not contradict it |
| 2 | Command **PORV Close** | It can fail; the attempt costs nothing |
| 3 | **PORV Block Valve → Isolate** | Stops the loss, stuck valve or not |
| 4 | Leave **injection running** | Inventory. Securing it is a decision, not a tidy-up |
| 5 | Restore the heat sink — aux feed block valves open, feed to the steam generator | Decay heat |
| 6 | With the path isolated, recover pressure deliberately | Heaters were shed on the injection signal; reload them first (**03** §17.4) |

**CAUTION:** The spring safety valves are a separate path. The block valve isolates the relief
line only (**03** §6.3).

---

## 6.0 What the model does not show

Each gap below carries the measurement or the file that declares it, so the departure is checkable
rather than asserted.

| Gap | The declaration |
|---|---|
| **Cladding heat-up while the core is uncovered** | **Built 2026-11-12** — this row used to read *the cladding does not get hot* (555 °F (290.6 °C) at 94 % uncovered). A tripped pump now coasts to rest, natural circulation stops when the top of the loop is steam, and the fuel is carried as a covered and an uncovered region. Measured on the second walkthrough's route (2026-12-11: relief valve stuck fully open, auxiliary feed opened on step 7 at about 12 plant-minutes, accumulators in service; seeds 42 and 7): the pumps stop at 128 plant-minutes, the core starts to uncover at 135, cladding passes **1200 °F (648.9 °C)** at 146 and reaches the damage latch at 157. While the pumps turn the core counts as covered, however much steam is in the froth; it uncovers when they stop. **Feedwater only delays it.** Until 2026-12-11 a fed steam generator stopped the cladding at 1536 to 1858 °F (836 to 1014 °C) with no damage in four plant-hours. **That was the model's error, and it is fixed:** the uncovered rods were cooled on steam that was not there (**12** §5.5). Re-measured 2026-12-11 (seeds 42 and 7, injection off at 4 plant-minutes, feed opened at 12.5): with the pumps stopped at 73, 101 or 121 plant-minutes the fuel is damaged at 141, 142 or 150, about 50 plant-minutes later than with the feed shut. That matches the record: the real plant's generators were fed for two hours and its core was damaged all the same (feed to the one working generator *"was stopped (or significantly reduced)"* shortly before the block valve was shut, NUREG/CR-1250 Vol. II Pt 2), and the report says the delay in opening those valves *"did not directly affect the outcome"*. With the pumps left running a fed core holds: the top uncovers only after about 3 h 13 min, the cladding peaks near 898 °F (481.1 °C), and nothing is damaged in four plant-hours. The second walkthrough opens them on step 7 (owner ruling 2026-12-11); opened there, at once or at 8 minutes, the damage comes at 156 to 157 plant-minutes, and with them never opened at 91. The coolant is still one homogeneous node — there is no drawn water level inside the model — and the timing rests on four unsourced constants (**12** is not yet updated for this) |
| **The fed steam generator after the pumps stop** | With the auxiliary feed open, this model's steam generator keeps condensing the loop's steam after the pumps stop: on the second walkthrough the primary holds between 1018 and 1029 psi (7.019 and 7.095 MPa) from the pump stop to the block valve, and the hot leg near 548 °F (286.7 °C). **That condensing is right for this plant.** A fed U-tube steam generator is a condenser for the loop's steam; the Westinghouse Standard Technical Specifications rely on it: *"For a certain range of break sizes, the boiler condenser mode of heat transfer is necessary to remove decay heat"*, and *"the operator must manually raise and control SG level to establish boiler condenser heat transfer"* (NUREG-1431 Rev. 4 Vol. 2, Bases B 3.3.3, ML12100A228). For the first hour it also matches the record: at 1 h the log shows *"Loop A: TH - 550oF"* and *"Pressure - 1061 psig"* (E94), where this plant reads 548 °F (286.7 °C) and 1028 psi (7.088 MPa). **TMI-2 refluxed too, until hydrogen probably stopped it.** At 2 h the RCS was at 735 and 715 psig (5.068 and 4.930 MPa) (E117). GEND-061: with OTSG-B boiled dry and OTSG-A just raised to 50 %, *"Refluxing was occurring"*; then *"at 0612 … it was no longer refluxing. Also, at 0612, the primary system pressure reversed its downward trend and started to increase. One explanation for this behavior would be hydrogen-blocking of OTSG-A and the accumulation of hydrogen and superheated steam in the primary system."* The hot legs went *"offscale high"* at 2 h 11 min and 2 h 28 min, *"clear evidence of super-heating in the hot legs"* (E119, E126), and after the block valve was shut the RCS climbed to 2055 psig (14.17 MPa) by 3 h (E154). **Declared: this model carries no hydrogen or other non-condensable gas in the primary loop**, so it cannot show that blocking, the superheated hot leg, or the repressurization after the block valve closes; on this board closing the block valve leaves pressure near 1025 psi (7.067 MPa). The damage latch comes at 2 h 37 min: after the window in which the report puts the start of the principal core damage, *"Between 5:41 when the last two pumps are turned off and 6:18 when the block valve is closed"* (Vol. I), and between its first possible sign of gross fuel damage at 2 h 15 min (*"Possibility of gross fuel damage at this time"*, E120) and the radiation alarms *"indicative of extensive fuel damage"* at 2 h 45 min (E136). The latch is a 2200 °F (1204.4 °C) cladding limit, later than the onset the report describes (NUREG/CR-1250 Vol. I and Vol. II Pt 2, App. II.1; GEND-061) |
| **Oxidation and hydrogen generation on this path** | The reaction **is** built and sourced — Baker-Just, mandated by 10 CFR 50 Appendix K. It self-gates on temperature: at 572 °F (300 °C) the law integrates to 0.07 mg/cm² in a year. Since the cladding now heats (row above), this path does make hydrogen: on the isolated-accumulator ride **34 %** of the cladding thickness oxidises and containment hydrogen reaches about **5 %** (measured 2026-11-12). **Since 2026-12-12 that hydrogen is gas in the primary** when the cladding is above GEND-061's 1200 °F (648.9 °C) onset: it takes room, adds to the plant pressure, blankets the steam-generator tubes with the pumps stopped, and reaches the building only through the relief valve or a break (**12** §12.4f). On the Three Mile Island start with the 1979 actions, **19.9 kg** stays in the primary after the block valve shuts, the blanket covers about 85 % of the tubes, and pressure settles near **1027 psia (7.08 MPa)**. With the gas present, RCS INVENTORY tops out near **87 %**, so the start's ECCS STOP reads 75 % (measured 2026-12-12). **The core refloods by itself here, and that is this plant, not a modelling error.** The gas arrives as a burst: pressure jumps about 150 psi (1.034 MPa), the coolant runs hotter, and the steam dump opens to bring it back. This plant's U-tube steam generators keep condensing on the tube length the gas leaves clear, and with a working steam dump (or the atmospheric relief valves) as their sink the secondary falls from about 900 to 560 psia (6.2 to 3.9 MPa). The primary depressurizes, the pressurizer drains into the loop, natural circulation restarts, and the core is covered again about 10 minutes after the damage (uncovered fraction 0.66 to 0.01; measured 2026-12-12). TMI-2's core was covered by injection instead: *"Just after 7:20 a.m., the crew turns on the high pressure injection pumps for just a few moments. This puts colder water into the reactor and, we now know, probably covers the core"* (NUREG/CR-1250 Vol. I, Rogovin, the narrative, ch. 4 "General Emergency"). Its once-through generators were probably blocked by hydrogen (row above; GEND-061) and had no such sink |
| **The 13:50 hydrogen burn** | Not modelled. `ctmt_h2_burned` is a **registered static 0**, and containment has **no recombiners** — their capacity is in no document in the corpus, so none was invented. Containment spray, the fan coolers and the steam-line isolation that goes with them **are** built and auto-actuate on sourced containment-pressure setpoints — see **09** §3.0 — so a large break no longer only heats and pressurises; whether this specific TMI-2 path ever reaches the 30 psig actuation is not remeasured here |
| **Fuel damage on the TMI path** | The damage latch is a **cladding** temperature of **2200 °F (1204.4 °C)** — 10 CFR 50.46 criterion 1, *"the calculated maximum fuel element cladding temperature shall not exceed 2200F"* — or **17 %** of the cladding thickness oxidized, whichever comes first. The temperature is a clad limit, not a fuel one, and the fuel runs far hotter than the clad in normal operation. **1200 °F (648.9 °C)** is a third quantity — GEND-061's onset of significant hydrogen generation. On the second walkthrough both are reached, and the cladding stops at **3362 °F (1850 °C)**, where the model holds molten cladding (**12** §5.5; measured 2026-12-11, and again with the auxiliary feed open from step 7); the fuel-melt latch is not reached before the recovery. On the first, with the block valve closed when the core is half dry, the cladding peaks at **1310 to 1422 °F (710 to 772.2 °C)** across the routes the walkthrough is tested on: past the hydrogen onset, short of the damage latch (measured 2026-12-12). A rod bursting, which at TMI-2 came at lower cladding temperatures, is not modelled |
| **A quench tank / pressurizer relief tank** | Drawn, not modelled (**12** §13.0). Since 2026-11-13 the board shows a relief tank that lights while the relief valve is discharging, so the leak is visible beside a lamp that reads CLOSED. It has no level, pressure or rupture disc: in the plant model relief and safety discharge still go **directly to the containment atmosphere**, where a real plant fills the tank and bursts its disc first |
| **The condensate polisher** | No polisher model — the board's polisher status is behavioural, not a resin condition. The historical initiator is a **scripted event that drives only that lamp**: walkthrough step 2 sets POLISHER STATUS to **FAILED** four seconds before the feed loss while the step narrates it, and the plant consequence (the feed-pump trip) is the same step's injected Loss of Main Feedwater. It is not on the Failures tab — in free play it would be a lamp with no consequence — and it clears when the walkthrough stops |
| **Injection that keeps the core covered** | **Injection left On outruns the leak**, on the relief valve's size since 2026-12-10: RCS inventory bottoms at **98 %**, is back to 100 % by ten minutes and full by thirty-five, and no part of the core uncovers. That is the report's own lesson, and the walkthrough says so when a player keeps injection on: its injection-off step stands down on a closed relief line only, and with injection left on the pump-stop and heat-up steps (8 and 9) are overtaken, because RCP FLOW never falls and the core never uncovers. With injection stopped and then the pumps, as the crew did, **56 %** of the core uncovers on the walkthrough's own timing and **94 %** with the block valve left open half an hour longer. Whether the real TMI-2 makeup system, left running, would have kept its core covered is **not** claimed here — no document in the corpus was checked for it |
| **A partial injection throttle** | Injection is one **On / Off** control merging the high- and low-head pumps (**03** §11.0). TMI-2's crew shut two makeup valves, throttled two more and stopped one of three pumps. Here the same decision is all or nothing, which makes it a starker choice than the crew faced |
| **Offsite release and dose** | No source term, no release model, no radiation monitors. The simulation ends at fuel damage (**12** §13.0) |

**Where the numbers come from, and how far they carry.** Every plant figure in §2.0–§5.0 was taken
full-stack from Hot Full Power on 2026-12-10, on the crew's own route with every press made
promptly (the first walkthrough, retired 2026-12-12; see §1.0). A slower player's clocks run later. Treat them as the shape of the ride, not as step
targets.

---

## 7.0 Sources

**Primary — the chronology and the operator reasoning.**

| Document | What it carries |
|---|---|
| **NUREG/CR-1250, Vol. II, Part 2** — *Three Mile Island: A Report to the Commissioners and to the Public*, NRC Special Inquiry Group (Rogovin), January 1980 | §II.A *Sequence of Physical Events* and **Appendix II.1** *Sequence of Events* — the numbered event table (`E<n>` above) with the information available to the operators and the post-accident calculations in adjacent columns |
| **NUREG/CR-1250, Vol. I** — *Narrative of the Accident* | What the operators believed and why; quoted above for the training, the "going solid" rule and the block-valve closure |
| **GEND-061** — TMI-2 hydrogen burn report | Core inventory, the burn, the 2772 MWt rating, the oxidation onset; its *"almost 30 lb/in² gage"* burn pressure corroborates Appendix II.1's 28 psig (0.193 MPa) |
| **IE Bulletin 79-06A** — *Review of Operational Errors and System Misalignments Identified During the Three Mile Island Incident* | The regulator's immediate instructions to licensees |
| **IE Bulletins 79-05C / 79-06C** — *Nuclear Incident at Three Mile Island — Supplement* | The follow-on supplement |

**Why Appendix II.1 and not NUREG-0600 or NSAC-1.** The appendix states in its own introduction
that it *is* the reconciliation of those two plus the utility's own sequence: *"An attempt has
been made to reconcile discrepancies found in other published sequences."* It also flags the
disagreements it could not reconcile and names which reference it believes.

**NOT in this project's source corpus, stated plainly:** the **Kemeny Commission report** and
**NUREG-0600** were both sought and neither was obtained — NUREG-0600's full text 404s at its
public identifier and it is not in the NRC's web document store; the Kemeny report is not carried
by the archive the others came from. Nothing in this chapter rests on either.

**A trap for anyone re-extracting the appendix.** `pdftotext -layout` **mis-assigns Appendix
II.1's Event column by one row**, printing *"Reactor trips on high pressure"* against the 3-second
event instead of the 8-second one — exactly the distinction §2.0 turns on. Both documents are
laid out in columns, so grepping a text rendering for a quote returns zero even when the quote is
right; read down the column by its x-offset.

### 7.1 Related documents in this set

| Document | For |
|---|---|
| `07_ABNORMAL_EMERGENCY.md` | **PWR-E01** loss of main feedwater, **PWR-E07** stuck-open relief valve, **PWR-E08** relief indicator stuck closed, **PWR-E11** degraded injection, **PWR-E12** aux feed failure |
| `06_ALARM_RESPONSE.md` | **PWR-A07** PORV OPEN, **PWR-A10** LO SUBCOOL, **PWR-A11** SUBCOOL LOST, **PWR-A12** PZR LVL HI, **PWR-A27** RCP CAVITATION |
| `03_CONTROLS_AND_INDICATIONS.md` | §6.0 relief and block valve, §7.3 letdown orifices, §11.0 injection, §17.4 the reset permissive |
| `09_SETPOINTS_LIMITS.md` | The trips, permissives and actuation setpoints quoted above |
| `12_SIM_PHYSICS.md` | What this simulation computes and what it leaves out |
