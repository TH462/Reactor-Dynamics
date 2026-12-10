# 08 — Accident Study: Three Mile Island Unit 2 (1979)

**Document:** PWR-X01  
**Title:** Three Mile Island Unit 2 — the four hours in the control room  
**Revision:** 29  
**Category:** Accident case study (sourced narrative + walkthrough)  

---

## 1.0 The plant and the night

**What this chapter is.** The TMI-2 accident as it can be lived on *this* plant: what the crew
saw, what they believed, what they did — and what happens when the same actions are taken on this
board. Every historical clock and every operator-reasoning claim below is quoted from the primary
listed in §7.0. Every plant number is a measurement taken on this plant through the full stack
(service → control layer → engine) on 2026-09-08; where the model departs from the history, the
departure is stated in the same row rather than smoothed over.

**How to run it.** Open **Main Menu → Walkthroughs** and press **Start** on the Three Mile Island row, under *Incidents*. The walkthrough
starts at full power and injects the failures behind the scenes, on the step that needs them; you
operate the board. It is on the **preview channel** while the two playthrough reviews are open.
Free play alternative: start Hot Full Power and inject **Loss of Main Feedwater**, **Auxiliary
Feedwater Failure**, **PORV Stuck Open** and **PORV Indicator Stuck Closed** together
(**07** PWR-E01, PWR-E12, PWR-E07, PWR-E08).

**A second, shorter walkthrough** — *Three Mile Island Unit 2 — the chain of events to core damage*, on the same Incidents list — runs thirteen steps in the right-hand column, organised around five key ideas, with a **What happens next** block on each card. It follows the causes until the cladding passes 2200 °F (1204.4 °C), then plays the two actions that ended it: the block valve and injection. The board dims to what each step is about, and the opening shows its events one at a time. Its relief valve sticks **75 % open** and it puts the steam dump in pressure mode after the trip; §6.0 says why. The accumulators stay in service. The rest of this section describes the longer one.

**Twelve steps, and the strip chart carries the chain.** From step 1 the chart shows primary
pressure, pressurizer level, RCS inventory and the relief valve on a 30-minute window, widened to
3 hours on the pumps step; steps 6, 7 and 9 also print the live pair **PRESSURIZER LEVEL | RCS
INVENTORY** on the card, so the gauge and the water it is supposed to measure can be read side by
side. RCS inventory has no instrument on this board: it is the true coolant mass, shown as the
explicit diagnostic overlay, and in Realistic mode the card prints only the gauge.

**The first minute arrives as three beats.** Step 1 is the polisher (its POLISHER STATUS lamp
reads FAILED; no polisher model, §6.0) and the main feed pumps tripping, with the turbine trip
after them; step 2 is the auxiliary feed pumps starting into shut valves; step 3 is the relief
valve lifting and not reseating. **On steps 1 and 3 the walkthrough stops the clock**, because the
events are seconds wide and are not the player's to control: the primary pressure spike peaks
about six seconds in and is over by thirty-five. The sim resumes when you press **Continue**;
**Rewind step** and **Stop** release it too. Steps 1 and 3 ask for no action at all — read the
board, then press Continue.

**One thing is armed earlier than it is narrated, and it is a plant fact rather than an authoring
choice.** The stuck relief valve is armed with the feed-pump trip on step 1, two steps before the
beat that tells you about it. The stick does nothing to a shut valve: it latches on the first lift,
the valve lifts about five seconds in and reseats near twenty-five, and measured full-stack the
accident happens if the failure is armed at or before **21 seconds** and does not happen at all at
22 — the plant settles at **1989 psi (13.71 MPa)** with pressurizer level 41.5 % and the valve
shut. A narrated chain cannot spend that budget, so the arming rides with the initiating event and
only the **lamp** failure — which is timing-insensitive — lands on the relief-valve step.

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

**The clocks below from §3 on were measured with a bigger relief valve** (before 2026-12-10, 3.6 times
this size). The valve now drains slower. Read the *shape* of the ride — the plateau, the level that
rises while mass falls, the margin that pegs — and not the minutes.

---

## 2.0 The first minutes — 04:00:36 to 04:02:39

**NOTE — how to read the clocks.** The source quotes a wall clock for the first two events only
(04:00:36 and 04:00:37) and gives *elapsed time after initiation* for everything after. **Every
other wall clock in this chapter is derived** by adding the elapsed time to 04:00:37 — arithmetic
on the source, not a quote from it.

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **04:00:36** | −1 s | Condensate pump CO-P1A trips — postulated closure of the condensate polisher valves *"because of water in the control air system"* (E1) | No polisher model — a **scripted, indicator-only** event: POLISHER STATUS reads **FAILED** and nothing else in the plant moves (§6.0). Walkthrough step 1, which asks for no action — **the sim pauses here** |
| **04:00:37** | 0 s | *"Feedwater pumps FW-P1A and FW-P1B tripped"* (E2) | **Loss of Main Feedwater** injected, **and the relief-valve stick armed with it**; FEED FLOW to 0. Walkthrough step 1, the same pause |
| 04:00:37 | 0 s | Turbine trip follows, *"Normal following trip of feedwater pumps"* (E3) | Nothing injected — the turbine trips out of the feed loss on its own, within about a second. TURBINE TRIP lit. Narrated in walkthrough step 1 |
| 04:00:37 | 0 s | Auxiliary feed pumps start into **valves already shut** — *"Block valves EF-V12A and EF-V12B were closed"* (E4) | **Auxiliary Feedwater Failure** injected, hidden — the pumps run and deliver nothing. Walkthrough step 2 |
| **04:00:40** | 3 s | *"RCS pressure reaches the setpoint of the pilot-operated relief valve (PORV) RC-R2. PORV opens. (Setpoint = 2255 psig)"* — **2255 psig (15.55 MPa)** (E6) | The relief valve lifts at **5 s, 2346 psi (16.175 MPa)**. Its setpoint here is **Press SP + 100 psi (0.69 MPa)** = **2335 psi (16.10 MPa)** at the normal program (**03** §6.1) |
| **04:00:45** | 8 s | *"Reactor trips on high pressure. (Setpoint = 2355 psig)"* — **2355 psig (16.24 MPa)**; the reactimeter peak is **2346 psig (16.175 MPa)**, the strip chart **2435 psig (16.79 MPa)** (E7) | **The reactor trips at 9 s on high pressure**, 2350 psi (16.20 MPa), as TMI-2's did. *(The historical peak and this plant's lift pressure share their digits by coincidence: different plants, different datum.)* |
| **04:00:50** | 13 s | The valve is told to shut at **2205 psig (15.20 MPa)** and does not: *"Valve did not close."* The lamp is a solenoid indication — *"Light 'off' indicates solenoid deenergized. There is no actual position indicator."* (E12) | **PORV Stuck Open** was armed on the feed trip and **latches on the lift at 5 s**; **PORV Indicator Stuck Closed** lands on walkthrough step 3, which carries E6, E12 and the E20 tailpipe alarm together at E6's clock — **the sim pauses here too**. Until it lands the lamp reads honestly, which is what the crew had for their first thirteen seconds |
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
| **04:05:07** | 4 min 30 s | *"Operator throttles makeup valves (MU-V16) to reduce injection flow."* Purpose: *"(a) to reduce rate of rise of pressurizer level (b) to prevent pump damage as RCS pressure drops."* (E35) | Injection is **On / Off** here, with no throttle valve (§6.0). Securing it is refused for **60 s** after actuation and until the reactor is tripped (P-4); the stop is **first accepted at 2.09 min** and was **accepted on the ride at 4.50 min** — the crew's clock works on this plant |
| 04:05:15 | 4 min 38 s | One of three makeup pumps stopped, two valves shut, two throttled (E36) | No partial equivalent — one control, one decision |
| **04:05:29** | 4 min 52 s | Letdown raised to its high limit as part of the *same* action: *"they stopped makeup pump MU-PlC and increased letdown flow to its high limit"* (§II.A); flow alarms above **160 gpm** six seconds later (E37, E38) | **Letdown Orifices A + B** — the maximum lineup on this plant, a net drain against charging (**03** §7.3) |
| 04:05:37 | 5 min 0 s | Pressurizer level peaks at **377 in** (E39) | Level is already pegged at **100 %** here, and the plant reads **1045 psi (7.205 MPa)** with **97.2 %** of its mass still aboard at 4.5 min |
| **04:06:28** | 5 min 51 s | *"Pressurizer level goes offscale high (greater than 400 inches)."* (E43) | — |

### 3.3 The coupling, on this plant's numbers

**They throttled on a level that was still rising, not on a pegged gauge.** The sourced order is
throttle at 4 min 30 s → level peaks at 5 min → off scale at 5 min 51 s. The reaction was to the
*rate*.

On this plant the same divergence is **emergent physics, not a script**: at 4.5 minutes the
pressurizer reads **100 % on 97.2 % of the plant's water**, while pressure has fallen from
2235 psi (15.41 MPa) to **1045 psi (7.205 MPa)**. Steam forming in the hot leg pushes liquid up
the surge line; the gauge measures the surge, not the inventory. Rising level with falling pressure is the
signature — one of those two indications is about water and the other is about heat, and only
their disagreement carries the diagnosis.

**WARNING:** Do not throttle or secure injection on rising pressurizer level alone. Read the
subcooling margin and the pressure trend with it.

---

## 4.0 Boiling and the pumps — 04:06 to 05:41

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **04:06:27** | 5 min 50 s | *"RCS pressure reaches minimum (~1350 psig), then begins to increase. Temperature reaches saturation."* — **1350 psig (9.31 MPa)**; *"Reaching saturation temperature means that steam voids can form in system"* (E42) | Board **subcooling margin 0.0 at 5 min**; the hot leg first reads above saturation at **2.7 min** |
| **04:08:37** | 8 min | *"operator finds emergency feedwater block valves EF-V12A and EF-V12B shut and opens them"* (E49), on three cues — *"low OTSG level, low steam pressure, high emergency feedwater discharge pressure"*. The report's verdict: *"the 8-minute delay in restoring emergency flow did not directly affect the outcome of the accident-though it did serve to divert the attention of the operators"* (Vol. I) | Opening the aux feed block takes flow **0.000 → 1.000 within 30 s**; plant at **1049 psi (7.233 MPa)**, RCS mass **90.8 %** |
| **04:10:37** | 10 min | First reactor coolant pump high-vibration alarm — *"Indication of voids in system. Apparently not recognized."* (E56) | **RCP CAVITATION** stands from **2.58 min** — a step, not a ramp, crossing its threshold 20 s after the margin reaches zero. Indication only: no damage model, no automatic pump trip |
| 04:30:37 | 30 min | RCS at or near saturation and staying there | **967 psi (6.667 MPa)**, RCS mass **53.8 %** |
| 04:57 | 57 min | — | **The subcooling margin pegs on its floor, −50.4 °F (−28 °C), and stays there to about 150 min.** That is this board's "the instrument has run out of scale" |
| **05:13:37** | 1 h 13 min | Loop B pumps secured: *"Operator stops reactor coolant pump RC-P2B because of increasing vibration and decreasing flow and amperage"* (E99) | The cue has stood for **71 minutes** by now. Securing pumps is a real handswitch here |
| 05:20:37 | 1 h 20 min | *"The operators now have adequate information to deduce that the PORV is open — (a) No reduction in outlet temperature, and (b) PORV outlet 70°F hotter than code safety outlets."* (E103) | The same comparison is on this board: tailpipe temperature against hot-leg temperature |
| **05:41:37** | 1 h 41 min | Loop A pumps secured — *"The pump has been operating without adequate suction head."* (E111). Then: *"As soon as all the pumps were stopped, circulation of coolant decreased drastically, because natural circulation was blocked by steam."* (§II.A) | Forced flow stops. The primary **holds about 1020 psi (7.033 MPa)** through this window, on the auxiliary-feed level hold; the accumulators are **100 % full at 60 min** and have bled only to **86 % at 120 min** — on this plant they never dump |
| **06:11:37** | 2 h 11 min | Loop A hot leg **off the top of its scale** — *"TAVE will not be correctly shown."* (E119) | **The hot leg never pegs here.** Its detector spans **32 – 752 °F (0 – 400 °C)** and the whole ride's peak reading is **632.0 °F (333.3 °C)** at 232 min. The pegged instrument on this board is the **subcooling margin**, above |

**The pumps are the hard lesson.** Vibration, falling flow and falling amperage all said the same
thing — the pumps were passing a froth and had no suction head. Securing them was the correct
equipment decision and it removed the last forced circulation from a core that could not set up
natural circulation, because the loops were full of steam.

---

## 5.0 The block valve and the recovery — 06:18 onward

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **06:18:37** | 2 h 18 min | *"Operator closes PORV block valve RC-V2."* / *"RCS pressure begins to increase."* (E122, E124). The relieving shift supervisor read the discharge temperatures: *"Mehler dismisses the pressurizer level reading and moves to a fresh conclusion: The PORV is leaking."* (Vol. I) | **PORV Block Valve → Isolate** (two-press CONFIRM). Discharge goes to zero, whatever the relief valve is doing — the block valve is upstream of it (**03** §6.2). Pressure barely turns up here: measured 2026-10-14, about 720 → 745 psi (4.96 → 5.14 MPa) over the next hour with injection off; the tailpipe cools below 400 °F (204.4 °C) in about ten minutes. On the second walkthrough the valve is shut later, with the core dry and the primary at 507 psi (3.496 MPa), and pressure climbs to 998 psi (6.881 MPa) in four plant-minutes (measured 2026-11-13) |
| 06:28:37 | 2 h 28 min | Loop B hot leg off scale: *"There is now clear evidence of superheating in the hot legs."* (E126) | — |
| 06:45:37 | 2 h 45 min | *"Radiation alarms are now indicative of extensive fuel damage."* (E136) | **Not modelled on this path** — see §6.0 |
| **07:12:37** | 3 h 12 min | Block valve **reopened** *"in an attempt to control RCS pressure"* (E163) | — |
| **07:20:37** | 3 h 20 min | Injection restored by hand: *"ESF manually initiated. Makeup pump MU-P1C starts."* Post-accident: *"Rapid quenching probably caused major fuel damage."* (E167) | Injection restarts on one control |
| ~07:27 – 07:30 | ~3 h 27 – 3 h 30 min | Not sustained: safety injection reset, the makeup pump stopped, the block valve shut again — the reason is rationing, not diagnosis: *"There was thus an inclination to use ES as little as possible (high pressure injection water is taken from the BWST)."* (§II.A) | This plant has no injection water inventory to ration — a declared simplification, and it removes the pressure the crew was under |
| **07:41** | 3 h 41 min | Block valve **reopened again** (§II.A) | — |
| **07:56** | 3 h 56 min | Safety injection actuates again, injection at maximum (§II.A) | At **260 min** the plant reads **1505 psi (10.377 MPa)**, RCS mass **78.0 %**, and it is alive |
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
| **Cladding heat-up while the core is uncovered** | **Built 2026-11-12** — this row used to read *the cladding does not get hot* (555 °F (290.6 °C) at 94 % uncovered). A tripped pump now coasts to rest, natural circulation stops when the top of the loop is steam, and the fuel is carried as a covered and an uncovered region. Measured on the second walkthrough's route (2026-12-09: relief valve stuck 75 % open, steam dump in pressure mode, accumulators in service): the pumps stop at 69 plant-minutes, cladding passes **1200 °F (648.9 °C)** about 15 plant-minutes later and reaches the damage latch about **32 plant-minutes** later, with the accumulators still above 85 % (re-measured 2026-12-10, after accumulator water could reach the core). While the pumps turn the core counts as covered, however much steam is in the froth; it uncovers when they stop. **Two things decide whether it gets there.** *The steam dump's mode:* left on average temperature after the trip, the dump reads the superheated hot leg once the core is dry and blows the steam generator down — measured 2026-11-13, 901 psi (6.212 MPa) to 397 psi (2.737 MPa) in five plant-minutes — the primary follows it under the accumulators' 665 psi (4.585 MPa), and they re-wet the core; in pressure mode the secondary holds 1020 psi (7.033 MPa). *How far open the valve stuck:* at 36 % (the size of TMI-2's valve for this plant's power, by a figure quoted to us and not yet opened) the cladding peaks at 2004 °F (1095.6 °C) with no damage in 4.5 plant-hours; 50 %, 62 % and 75 % all latch (measured 2026-12-09). The stall is this fuel model's and understates the real plant, which damaged its core at the smaller leak. The coolant is still one homogeneous node — there is no drawn water level inside the model — and the timing rests on four unsourced constants (**12** is not yet updated for this) |
| **Oxidation and hydrogen generation on this path** | The reaction **is** built and sourced — Baker-Just, mandated by 10 CFR 50 Appendix K. It self-gates on temperature: at 572 °F (300 °C) the law integrates to 0.07 mg/cm² in a year. Since the cladding now heats (row above), this path does make hydrogen: on the isolated-accumulator ride **34 %** of the cladding thickness oxidises and containment hydrogen reaches about **5 %** (measured 2026-11-12) |
| **The 13:50 hydrogen burn** | Not modelled. `ctmt_h2_burned` is a **registered static 0**, and containment has **no recombiners** — their capacity is in no document in the corpus, so none was invented. Containment spray, the fan coolers and the steam-line isolation that goes with them **are** built and auto-actuate on sourced containment-pressure setpoints — see **09** §3.0 — so a large break no longer only heats and pressurises; whether this specific TMI-2 path ever reaches the 30 psig actuation is not remeasured here |
| **Fuel damage on the TMI path** | The damage latch is a **cladding** temperature of **2200 °F (1204.4 °C)** — 10 CFR 50.46 criterion 1, *"the calculated maximum fuel element cladding temperature shall not exceed 2200F"* — or **17 %** of the cladding thickness oxidized, whichever comes first. The temperature is a clad limit, not a fuel one, and the fuel runs far hotter than the clad in normal operation. **1200 °F (648.9 °C)** is a third quantity — GEND-061's onset of significant hydrogen generation. On the second walkthrough both are reached (peak **3293 °F (1811.7 °C)**); the fuel-melt latch is not. On the first, with the block valve closed minutes after the pumps stop (peak **1011 °F (543.9 °C)**), neither is (measured 2026-12-10). A rod bursting, which at TMI-2 came at lower cladding temperatures, is not modelled |
| **A quench tank / pressurizer relief tank** | Drawn, not modelled (**12** §13.0). Since 2026-11-13 the board shows a relief tank that lights while the relief valve is discharging, so the leak is visible beside a lamp that reads CLOSED. It has no level, pressure or rupture disc: in the plant model relief and safety discharge still go **directly to the containment atmosphere**, where a real plant fills the tank and bursts its disc first |
| **The condensate polisher** | No polisher model — the board's polisher status is behavioural, not a resin condition. The historical initiator is a **scripted event that drives only that lamp**: walkthrough step 1 sets POLISHER STATUS to **FAILED** while the step narrates it, and the plant consequence (the feed-pump trip) is the same step's injected Loss of Main Feedwater. It is not on the Failures tab — in free play it would be a lamp with no consequence — and it clears when the walkthrough stops |
| **Injection that keeps the core covered** | **Since 2026-12-10, with the smaller relief valve, injection left On outruns the leak**: RCS inventory bottoms at **98 %** in the first hour. That is the report's own lesson. *What follows was measured with the bigger valve.* On this plant, leaving injection **On** with the reactor coolant pumps running keeps the core covered, even with the relief valve stuck open **and never isolated**: no part of it uncovers in 6.8 plant-hours, and RCS inventory bottoms at **33 %** about four hours in (measured 2026-12-09, seed 42). The pumps are what cover it there, not the inventory. With injection stopped and then the pumps, as the crew did, up to **79 %** of the core uncovers on the walkthrough's own timing and **93 %** with the block valve left open half an hour longer. Over the first four hours injection does not keep up with the valve. The cause is capacity: high-pressure injection here is a reference curve scaled to this plant's power (`pwr2_eccs.js`, 59.2 gpm rated), against relief valves rated for **70,600 lb/hr (8.90 kg/s)** together (`pwr2_pressurizer.js`). The walkthrough says so when a player keeps injection on (step 6 is overtaken at 80 % inventory). Whether the real TMI-2 makeup system, left running, would have kept its core covered is **not** claimed here — no document in the corpus was checked for it |
| **A partial injection throttle** | Injection is one **On / Off** control merging the high- and low-head pumps (**03** §11.0). TMI-2's crew shut two makeup valves, throttled two more and stopped one of three pumps. Here the same decision is all or nothing, which makes it a starker choice than the crew faced |
| **Offsite release and dose** | No source term, no release model, no radiation monitors. The simulation ends at fuel damage (**12** §13.0) |

**Where the numbers come from, and how far they carry.** Every plant figure in §2.0–§5.0 was taken
on one continuous full-stack ride from Hot Full Power on 2026-09-08. To 15 minutes that ride and
the engine-direct rides agree within 3 %; at 30 minutes within 3.4 %. **Past 50 minutes the
figures are the shipped plant's alone** — the auxiliary-feed level-hold channel throttles feed
there, which holds the primary near 1020 psi (7.033 MPa) instead of letting it fall, and it is
the reason the accumulators never dump. Numbers past 30 minutes were taken on a scripted ride
whose holds are not a player's route; treat them as the shape of the ride, not as step targets.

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
