# 08 — Accident Study: Three Mile Island Unit 2 (1979)

**Document:** PWR-X01  
**Title:** Three Mile Island Unit 2 — the four hours in the control room  
**Revision:** 36  
**Category:** Accident case study (sourced narrative + walkthrough)  

---

## 1.0 The plant and the night

**What this chapter is.** The TMI-2 accident as it can be lived on *this* plant: what the crew
saw, what they believed, what they did — and what happens when the same actions are taken on this
board. Every historical clock and every operator-reasoning claim below is quoted from the primary
listed in §7.0. Every plant number is a measurement taken on this plant through the full stack
(service → control layer → engine), re-taken on 2026-12-12 on the walkthrough's own route (§6.0, last paragraph); where the model departs from the history, the
departure is stated in the same row rather than smoothed over.

**How to run it.** Open **Main Menu → Walkthroughs** and press **Start** on the *Three Mile Island Unit 2 — the chain of events to core damage* row, under *Incidents*. The walkthrough
starts at full power and injects the failures behind the scenes, on the step that needs them; you
operate the board. It is on the **preview channel** while the two playthrough reviews are open.
Free play alternative: start Hot Full Power and inject **Loss of Main Feedwater**, **Auxiliary
Feedwater Failure**, **PORV Stuck Open** and **PORV Indicator Stuck Closed** together
(**07** PWR-E01, PWR-E12, PWR-E07, PWR-E08).

**One walkthrough.** The walkthrough runs twelve steps in the right-hand column, organised around five key ideas, with a **What happens next** block on each card. It follows the causes until the cladding passes 2200 °F (1204.4 °C), then plays the actions that end it: the block valve and injection. The board dims to what each step is about, and the opening shows its events one at a time. Step 7 opens the auxiliary feed block valves, as the crew opened theirs at eight minutes; it comes after the crew's STOP, as in 1979, so on this plant it lands near 12 plant-minutes. A longer walkthrough, *the four hours and the pump restart*, stopped short of core damage because the core heat-up had not been built when it was written; it was retired on 2026-12-12 (owner: *"That walkthrough is defunct."*). Every plant figure in §2.0 to §6.0 below is measured on the walkthrough that remains.

**The strip chart carries the chain.** From step 1 the chart shows primary
pressure, pressurizer level, RCS inventory and the relief valve on a 30-minute window, which step 8 widens to 2 hours and adds CORE UNCOVERED to; the deciding steps also print the live pair **PRESSURIZER LEVEL | RCS
INVENTORY** on the card, so the gauge and the water it is supposed to measure can be read side by
side. RCS inventory has no instrument on this board: it is the true coolant mass, shown as the
explicit diagnostic overlay, and in Realistic mode the card prints only the gauge.

**The first minute arrives one event at a time.** Step 2 is the polisher (its POLISHER STATUS lamp
reads FAILED; no polisher model, §6.0), the main feed pumps tripping, the turbine trip after them,
and the relief valve lifting and not reseating. Each event holds the clock for a few seconds with
the board lit on that row, because the events are seconds wide and are not the player's to control:
the primary pressure spike peaks about seven and a half seconds in and is back under 2235 psi (15.41 MPa) by fifteen. The sim resumes
when you press **Continue**; **Rewind step** and **Stop** release it too.

**One thing is armed earlier than it is narrated, and it is a plant fact rather than an authoring
choice.** The stuck relief valve is armed with the polisher fault on step 2, 4 s before the feed-pump trip and before the beat that
tells you about it. The stick does nothing to a shut valve: it latches on the first lift,
the valve lifts about five seconds in and reseats near twelve and a half, and measured full-stack the
accident happens if the failure is armed at or before **12 seconds** after the feed loss and does not happen at all at
12.5 — ten minutes on, the plant is at **2139 psi (14.75 MPa)** with pressurizer level 33 % and the valve
shut. A narrated chain cannot spend that budget, so the arming rides with the initiating event.

### 1.1 Two different plants

| | TMI-2 | This plant |
|---|---|---|
| Type | Babcock & Wilcox, two once-through steam generators | Westinghouse-style, **one** U-tube steam generator (lumped single loop) |
| Rating | **2772 MWt** (GEND-061 §4.3) | **300 MWt**, ≈ **100 MWe** |
| Relief-valve setpoint | **2255 psig (15.55 MPa)** (Appendix II.1 E6) | **Press SP + 100 psi (0.69 MPa)** — **2335 psi (16.10 MPa)** at the normal **2235 psi (15.41 MPa)** program, and it follows the setpoint down a cooldown (**03** §6.1) |
| Relief capacity | one power-operated relief valve at 2772 MWt | **about four-fifths of TMI-2's per MWt**, for one of two automatic valves — 1/3.6 of the real plant this one is modelled on (two valves at **179,000 lb/hr** each and 1520 MWt). The board's **Open** works a third valve, the real plant's size (**03** §6.1) |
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
| **04:00:37** | 0 s | *"Feedwater pumps FW-P1A and FW-P1B tripped"* (E2) | **Loss of Main Feedwater** injected, **and the relief-valve stick armed with the polisher fault, 4 s before it**; FEED FLOW to 0. Walkthrough step 2 |
| 04:00:37 | 0 s | Turbine trip follows, *"Normal following trip of feedwater pumps"* (E3) | Nothing injected — the turbine trips out of the feed loss on its own, within about a second. TURBINE TRIP lit. Narrated in walkthrough step 2 |
| 04:00:37 | 0 s | Auxiliary feed pumps start into **valves already shut** — *"Block valves EF-V12A and EF-V12B were closed"* (E4) | **Auxiliary Feedwater Failure** injected, hidden — the pumps run and deliver nothing. Walkthrough step 1, which only asks you to look over the plant |
| **04:00:40** | 3 s | *"RCS pressure reaches the setpoint of the pilot-operated relief valve (PORV) RC-R2. PORV opens. (Setpoint = 2255 psig)"* — **2255 psig (15.55 MPa)** (E6) | The relief valve lifts at **4.5 s, 2353 psi (16.22 MPa)**. Its setpoint here is **Press SP + 100 psi (0.69 MPa)** = **2335 psi (16.10 MPa)** at the normal program (**03** §6.1) |
| **04:00:45** | 8 s | *"Reactor trips on high pressure. (Setpoint = 2355 psig)"* — **2355 psig (16.24 MPa)**; the reactimeter peak is **2346 psig (16.175 MPa)**, the strip chart **2435 psig (16.79 MPa)** (E7) | **The reactor trips at 7.5 s on high pressure**, setpoint 2350 psi (16.20 MPa), as TMI-2's did; primary pressure peaks there, at 2371 psi (16.35 MPa) |
| **04:00:50** | 13 s | The valve is told to shut at **2205 psig (15.20 MPa)** and does not: *"Valve did not close."* The lamp is a solenoid indication — *"Light 'off' indicates solenoid deenergized. There is no actual position indicator."* (E12) | **PORV Stuck Open** was armed with the polisher fault, 4 s before the feed loss, and **latches on the lift at 4.5 s**; the walkthrough injects no separate lamp failure: on this plant the relief valve's position lamp is the crew's own, and step 2 holds on the relief valve opening (E6); step 3 holds on the reactor trip and on the lamp reading CLOSED, from 10 s, beside a hot tailpipe (E12, E20). In free play, **PORV Indicator Stuck Closed** makes the lamp lie; until it is injected the lamp reads honestly, which is what the crew had for their first thirteen seconds |
| 04:00:52 | 15 s | Pressurizer level peaks at **255 in**; *"RCS parameters are normal."* (E17) | — |
| **04:01:07** | 30 s | Relief-line high-temperature alarm at **239.2 °F (115.1 °C)**, dismissed: *"Alarms were not considered abnormal, because the PORV had previously opened."* (E20) | The tailpipe reading passes 240 °F (115.6 °C) at 20 s and sits at the top of its scale, **482 °F (250 °C)**, from 52 s for as long as the valve passes steam — the unalarmed indication that tells the truth (**03** §6.1) |
| 04:01:55 | 1 min 18 s | Both steam generators dry out: *"Indicates dryout. No feedwater was being admitted."* (E28) | At 1 min: **1934 psi (13.335 MPa)**, pressurizer level 46 %, RCS mass 99.6 %; steam generator wide-range level 54 % |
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
| **04:05:07** | 4 min 30 s | *"Operator throttles makeup valves (MU-V16) to reduce injection flow."* Purpose: *"(a) to reduce rate of rise of pressurizer level (b) to prevent pump damage as RCS pressure drops."* (E35) | Injection is **On / Off** here, with no throttle valve (§6.0). Securing it is refused for **60 s** after actuation and until the reactor is tripped (P-4), so from about **3.5 min** here — the crew's clock works on this plant. The walkthrough asks for STOP later, once the level passes 66 %: at **9.6 min** |
| 04:05:15 | 4 min 38 s | One of three makeup pumps stopped, two valves shut, two throttled (E36) | No partial equivalent — one control, one decision |
| **04:05:29** | 4 min 52 s | Letdown raised to its high limit as part of the *same* action: *"they stopped makeup pump MU-PlC and increased letdown flow to its high limit"* (§II.A); flow alarms above **160 gpm** six seconds later (E37, E38) | **Letdown Orifices A + B** — the maximum lineup on this plant, a net drain against charging (**03** §7.3) |
| 04:05:37 | 5 min 0 s | Pressurizer level peaks at **377 in** (E39) | Level bottoms near **37 %** at 5 min here and then climbs; it pegs at **100 %** at **11.4 min** on the walkthrough, with **99.5 %** of the mass still aboard and the plant at **1044 psi (7.198 MPa)** |
| **04:06:28** | 5 min 51 s | *"Pressurizer level goes offscale high (greater than 400 inches)."* (E43) | **11.5 min** on the Three Mile Island start, about twice as late. The note below says why |

**This plant runs later and deeper than TMI-2 here, and that is its design.** Measured 2026-12-21 on the Three Mile Island
start, full stack, seeds 42 and 4660: PRIMARY PRESSURE bottoms at **1027 psi (7.08 MPa)** at 9.2 min, which is 1012 psig, where
TMI-2 turned at about 1350 psig (9.31 MPa) at 5 min 50 s. (TMI-2's pressures here are gauge, as its reports give them; the board
reads about 15 psi higher.) Three differences:

- **The steam generator does not boil dry.** It holds about **94 lb of water per MWt (43 kg)**; TMI-2's two held about **40 lb
  (18 kg)**, 110,000 lb (49,900 kg) at 2772 MWt (Rogovin, NUREG/CR-1250 Vol. II Part 2, Table II-42). TMI-2's were dry in under two
  minutes (1 min 18 s, E28; about 1 min 45 s, Kemeny). Ours still holds 70 % of its water by weight at 8 min (45 % on the
  wide-range level), so it keeps cooling the coolant and pressure keeps falling. Forced dry by 1 min 45 s as a test, the
  pressurizer goes off scale at 6.9 min.
- **High-head injection delivers nothing above about 1375 psig (9.48 MPa)**, the anchor plant's pump limit, so injected water enters
  at 4.6 min. TMI-2's makeup pumps gave *"a total injection flow rate of about 1,000 gpm"* from 2 min (Kemeny, 00:02:01).
- **The stuck valve is about 82 % of TMI-2's size per MWt.** At full size the pressurizer goes off scale at 9.4 min; the pressure low
  hardly moves.

**What does carry over:** the order of events, the reactor trip at about 8 s, safety injection near 2 to 2½ min, level rising while
pressure falls, and the pressure it settles near: TMI-2 was at 1,100 psig (7.58 MPa) at 18 minutes (Kemeny, ML12167A052).

### 3.3 The coupling, on this plant's numbers

**They throttled on a level that was still rising, not on a pegged gauge.** The sourced order is
throttle at 4 min 30 s → level peaks at 5 min → off scale at 5 min 51 s. The reaction was to the
*rate*.

On this plant the same divergence is **emergent physics, not a script**: the level climbs from
37 % to **100 %** in six minutes while RCS inventory moves two points (98 % to 99.5 %), and pressure has fallen from
2235 psi (15.41 MPa) to **1044 psi (7.198 MPa)** — and an hour later it still reads 100 %, on 68 %; when the pumps stop, at 2 h 8 min, on 41 %. Steam forming in the hot leg pushes liquid up
the surge line; the gauge measures the surge, not the inventory. Rising level with falling pressure is the
signature — one of those two indications is about water and the other is about heat, and only
their disagreement carries the diagnosis.

**WARNING:** Do not throttle or secure injection on rising pressurizer level alone. Read the
subcooling margin and the pressure trend with it.

---

## 4.0 Boiling and the pumps — 04:06 to 05:41

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **04:06:27** | 5 min 50 s | *"RCS pressure reaches minimum (~1350 psig), then begins to increase. Temperature reaches saturation."* — **1350 psig (9.31 MPa)**; *"Reaching saturation temperature means that steam voids can form in system"* (E42) | Board **subcooling margin 0.0 at 8.1 min** |
| **04:08:37** | 8 min | *"operator finds emergency feedwater block valves EF-V12A and EF-V12B shut and opens them"* (E49), on three cues — *"low OTSG level, low steam pressure, high emergency feedwater discharge pressure"*. The report's verdict: *"the 8-minute delay in restoring emergency flow did not directly affect the outcome of the accident-though it did serve to divert the attention of the operators"* (Vol. I) | Opened at **11.5 min** on the walkthrough: plant at **1044 psi (7.198 MPa)**, RCS mass **99.5 %**, and the steam generator is back above 30 % four minutes later. **On this plant the delay does not decide the outcome either:** the fuel is damaged at about 2 h 36 min whether the valves open at 0.2, 8 or 11.5 minutes; never opened, at about 2 h 20 min (§6.0) |
| **04:10:37** | 10 min | First reactor coolant pump high-vibration alarm — *"Indication of voids in system. Apparently not recognized."* (E56) | **RCP CAVITATION** stands from **8.0 min** — a step, not a ramp, as the margin reaches zero. Indication only: no damage model, no automatic pump trip |
| 04:30:37 | 30 min | RCS at or near saturation and staying there | **1029 psi (7.095 MPa)**, RCS mass **90 %** |
| **05:13:37** | 1 h 13 min | Loop B pumps secured: *"Operator stops reactor coolant pump RC-P2B because of increasing vibration and decreasing flow and amperage"* (E99) | The cue has stood for two hours. **RCP FLOW reads 70 % at 80 min**, with **63 %** of the coolant left. The walkthrough's cue to stop them, RCP FLOW below 50 %, comes at **127 min** with **41 %** left |
| 05:20:37 | 1 h 20 min | *"The operators now have adequate information to deduce that the PORV is open — (a) No reduction in outlet temperature, and (b) PORV outlet 70°F hotter than code safety outlets."* (E103) | The same comparison is on this board, but the tailpipe reading has sat at the top of its 482 °F (250 °C) scale since the first minute, below a hot leg near 548 °F (286.7 °C): here the cue is the pegged tailpipe beside a lamp reading CLOSED |
| **05:41:37** | 1 h 41 min | Loop A pumps secured — *"The pump has been operating without adequate suction head."* (E111). Then: *"As soon as all the pumps were stopped, circulation of coolant decreased drastically, because natural circulation was blocked by steam."* (§II.A) | Forced flow stops, at **2 h 8 min** here. The primary **holds 1019 to 1027 psi (7.026 to 7.081 MPa)** from the stop to the block valve, on the fed steam generator, above the accumulators' 665 psi (4.585 MPa): they never discharge. The core starts to uncover at **135 min** and is half dry at **138 min** |
| **06:11:37** | 2 h 11 min | Loop A hot leg **off the top of its scale** — *"TAVE will not be correctly shown."* (E119) | **The hot leg never pegs here.** Fed from step 7, it holds near 548 °F (286.7 °C) with the subcooling margin at 0 through the heat-up, and reaches about 556 °F (291.1 °C) in the minute after the block valve shuts, inside its 649.4 °F (343 °C) scale (§6.0) |

**The pumps are the hard lesson.** Vibration, falling flow and falling amperage all said the same
thing — the pumps were passing a froth and had no suction head. Securing them was the correct
equipment decision and it removed the last forced circulation from a core that could not set up
natural circulation, because the loops were full of steam.

---

## 5.0 The block valve and the recovery — 06:18 onward

| Clock | Elapsed | TMI-2 (sourced) | This plant (measured) |
|---|---|---|---|
| **06:18:37** | 2 h 18 min | *"Operator closes PORV block valve RC-V2."* / *"RCS pressure begins to increase."* (E122, E124). The relieving shift supervisor read the discharge temperatures: *"Mehler dismisses the pressurizer level reading and moves to a fresh conclusion: The PORV is leaking."* (Vol. I) | **PORV Block Valve**, one click. Discharge goes to zero, whatever the relief valve is doing — the block valve is upstream of it (**03** §6.2). The walkthrough shuts it just after the damage latch, at **156 min**, with pressure at **1029 psi (7.095 MPa)**: the fed steam generator sets it. Within a minute pressure rises to at most 1099 psi (7.577 MPa) as the hydrogen made in the heat-up adds its pressure, and four minutes later it is back to 1015 psi (6.998 MPa): the fed steam generator still condenses the loop's steam, and the hydrogen this model now carries does not stop it — a U-tube generator keeps condensing on the tube length the gas leaves clear — where TMI-2's pressure climbed to 2055 psig (14.17 MPa) within the hour (§6.0). The tailpipe falls below 400 °F (204.4 °C) in the same four minutes |
| 06:28:37 | 2 h 28 min | Loop B hot leg off scale: *"There is now clear evidence of superheating in the hot legs."* (E126) | — |
| 06:45:37 | 2 h 45 min | *"Radiation alarms are now indicative of extensive fuel damage."* (E136) | **Not modelled on this path** — see §6.0 |
| **07:12:37** | 3 h 12 min | Block valve **reopened** *"in an attempt to control RCS pressure"* (E163) | — |
| **07:20:37** | 3 h 20 min | Injection restored by hand: *"ESF manually initiated. Makeup pump MU-P1C starts."* Post-accident: *"Rapid quenching probably caused major fuel damage."* (E167) | Injection restarts on one control. Pressed at **2 h 41 min**, with the plant fed since step 7 and pressure between 1015 and 1047 psi (6.998 and 7.219 MPa), it enters at once and the core is covered again **12 plant-minutes** after the press. The subcooling margin is still 0 when the walkthrough ends, at 2 h 55 min |
| ~07:27 – 07:30 | ~3 h 27 – 3 h 30 min | Not sustained: safety injection reset, the makeup pump stopped, the block valve shut again — the reason is rationing, not diagnosis: *"There was thus an inclination to use ES as little as possible (high pressure injection water is taken from the BWST)."* (§II.A) | This plant has no injection water inventory to ration — a declared simplification, and it removes the pressure the crew was under |
| **07:41** | 3 h 41 min | Block valve **reopened again** (§II.A) | — |
| **07:56** | 3 h 56 min | Safety injection actuates again, injection at maximum (§II.A) | Not played: the walkthrough ends at 07:20:37, when injection is restored |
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
| **Cladding heat-up while the core is uncovered** | **Built 2026-11-12** — this row used to read *the cladding does not get hot* (555 °F (290.6 °C) at 94 % uncovered). A tripped pump now coasts to rest, natural circulation stops when the top of the loop is steam, and the fuel is carried as a covered and an uncovered region. Measured on the walkthrough's route (2026-12-14, two high-head pumps: relief valve stuck fully open, auxiliary feed opened on step 7, accumulators in service; seeds 42 and 7): the pumps stop at 133 plant-minutes, the core starts to uncover at 140, cladding passes **1200 °F (648.9 °C)** at 151 and reaches the damage latch at 162. While the pumps turn, the froth keeps the core covered until the flowing mixture dries out: measured 2026-12-21 at about 28 % of RCS inventory near 1000 psi (6.895 MPa) and about 39 % to 40 % near 2,440 psig (16.82 MPa), at the relief pressure, because steam is denser at high pressure and the mixture runs out of liquid sooner; the walkthrough stops them at 41 %, and the core uncovers seven minutes later. **Feedwater only delays it.** Until 2026-12-11 a fed steam generator stopped the cladding at 1536 to 1858 °F (836 to 1014 °C) with no damage in four plant-hours. **That was the model's error, and it is fixed:** the uncovered rods were cooled on steam that was not there (**12** §5.5). Re-measured 2026-12-12 (free play with the walkthrough's failures, seeds 42 and 7, injection off at 4 plant-minutes, feed opened at 12.5): with the pumps stopped at 73, 101 or 121 plant-minutes the fuel is damaged at 141, 141 or 149, which is 48, 25 and 16 plant-minutes later than with the feed shut (93, 116 and 133). That matches the record: the real plant's generators were fed for two hours and its core was damaged all the same (feed to the one working generator *"was stopped (or significantly reduced)"* shortly before the block valve was shut, NUREG/CR-1250 Vol. II Pt 2), and the report says the delay in opening those valves *"did not directly affect the outcome"*. With the pumps left running a fed core holds longer: it starts to uncover at 2 h 37 min and is fully uncovered by 3 h, but the pumped steam carries the heat to the fed generators, so the cladding is at 836 °F (446.7 °C) at four plant-hours, levels off near 960 °F (515.6 °C) from five, and nothing is damaged by six (re-measured 2026-12-21, seeds 42, 7 and 4242; before the dryout change of that date it uncovered at 3 h 14 min and was damaged at 4 h 0 min, because the steam the pumps moved past the dry rods was not counted). Pumped steam cools only where it can dump its heat, and each route has its own number. On the Three Mile Island start with the auxiliary feed never opened and the pumps never stopped, nothing is damaged by four plant-hours: the core uncovers at 72 plant-minutes and the cladding reaches 1766 °F (963.3 °C) at four hours, still climbing, because the stuck-open relief valve boils water off and carries heat out of the plant (measured 2026-12-21, seed 42). From full power with all feed and auxiliary feed lost and no relief valve stuck open, the steam has nowhere to go and a core with its pumps still running is damaged at 3 h 41 min. The walkthrough opens the valves on step 7 (owner ruling 2026-12-11); opened there or at once, the damage comes at 162 plant-minutes (measured 2026-12-14). Never opened, with the pumps stopped at 128, it came at 140, and the core started to uncover at 72 with the pumps still running, at 40 % of RCS inventory (re-measured 2026-12-21 on the Three Mile Island start's lineup, seeds 42 and 7; 111 before the dryout change, damage at 141). The coolant is still one homogeneous node — there is no drawn water level inside the model — and the timing rests on four unsourced constants (**12** is not yet updated for this) |
| **The fed steam generator after the pumps stop** | With the auxiliary feed open, this model's steam generator keeps condensing the loop's steam after the pumps stop: on the walkthrough the primary holds between 1019 and 1027 psi (7.026 and 7.081 MPa) from the pump stop to the block valve, and the hot leg near 548 °F (286.7 °C). **That condensing is right for this plant.** A fed U-tube steam generator is a condenser for the loop's steam; the Westinghouse Standard Technical Specifications rely on it: *"For a certain range of break sizes, the boiler condenser mode of heat transfer is necessary to remove decay heat"*, and *"the operator must manually raise and control SG level to establish boiler condenser heat transfer"* (NUREG-1431 Rev. 4 Vol. 2, Bases B 3.3.3, ML12100A228). For the first hour it also matches the record: at 1 h the log shows *"Loop A: TH - 550oF"* and *"Pressure - 1061 psig"* (E94), where this plant reads 548 °F (286.7 °C) and 1027 psi (7.081 MPa). **TMI-2 refluxed too, until hydrogen probably stopped it.** At 2 h the RCS was at 735 and 715 psig (5.068 and 4.930 MPa) (E117). GEND-061: with OTSG-B boiled dry and OTSG-A just raised to 50 %, *"Refluxing was occurring"*; then *"at 0612 … it was no longer refluxing. Also, at 0612, the primary system pressure reversed its downward trend and started to increase. One explanation for this behavior would be hydrogen-blocking of OTSG-A and the accumulation of hydrogen and superheated steam in the primary system."* The hot legs went *"offscale high"* at 2 h 11 min and 2 h 28 min, *"clear evidence of super-heating in the hot legs"* (E119, E126), and after the block valve was shut the RCS climbed to 2055 psig (14.17 MPa) by 3 h (E154). **Declared: this model does not show that blocking.** Since 2026-12-12 it carries the hydrogen in the primary loop (row below), but the gas does not stop a U-tube generator condensing: on the walkthrough 6.1 kg is in the primary when the block valve shuts and 18.5 kg a minute later, pressure rises from 1029 to at most 1099 psi (7.095 to 7.577 MPa) and is back to 1015 psi (6.998 MPa) four minutes later, and the hot leg reaches about 556 °F (291.1 °C), on scale. There is no superheated hot leg and no repressurization after the block valve closes. The damage latch comes at 2 h 42 min (measured 2026-12-14): after the window in which the report puts the start of the principal core damage, *"Between 5:41 when the last two pumps are turned off and 6:18 when the block valve is closed"* (Vol. I), and between its first possible sign of gross fuel damage at 2 h 15 min (*"Possibility of gross fuel damage at this time"*, E120) and the radiation alarms *"indicative of extensive fuel damage"* at 2 h 45 min (E136). The latch is a 2200 °F (1204.4 °C) cladding limit, later than the onset the report describes (NUREG/CR-1250 Vol. I and Vol. II Pt 2, App. II.1; GEND-061) |
| **Oxidation and hydrogen generation on this path** | The reaction **is** built and sourced — Baker-Just, mandated by 10 CFR 50 Appendix K. It self-gates on temperature: at 572 °F (300 °C) the law integrates to 0.07 mg/cm² in a year. Since the cladding now heats (row above), this path does make hydrogen: on the walkthrough **20 %** of the cladding thickness oxidises and **18.5 kg** is in the primary after the block valve shuts, with containment hydrogen near 0.1 % (measured 2026-12-12); on the isolated-accumulator ride **34 %** of the cladding thickness oxidises and containment hydrogen reaches about **5 %** (measured 2026-11-12). **Since 2026-12-12 that hydrogen is gas in the primary** when the cladding is above GEND-061's 1200 °F (648.9 °C) onset: it takes room, adds to the plant pressure, blankets the steam-generator tubes with the pumps stopped, and reaches the building only through the relief valve or a break (**12** §12.4f). On the Three Mile Island start's own route (seeds 42 and 7), about **17 kg** is in the primary after the block valve shuts and pressure settles near **1026 psia (7.07 MPa)** (measured 2026-12-18). **Since 2026-12-18 the core no longer refloods by itself (#956).** The gas still arrives as a burst: pressure jumps by up to about 150 psi (1.034 MPa), the coolant runs hotter, and the steam dump opens to bring it back. Until then two model errors turned that into a re-covered core about 10 minutes after the damage: the flow the reactor vessel's own manometer drives — downcomer water pushing into a core that holds less — was read as the pumps' froth sweeping the core (55 to 88 kg/s, 3.4 to 5.4 % of rated, with the top of the loop blocked), and the steam generator's siphon test counted just the coolant left in its tubes, though hydrogen filled 86 % of them. Both are fixed: the vessel manometer's water now covers the core only by filling it, and the gas counts as empty volume at the top of the loop. On the start's route the core uncovers at **1 h 29 min**, the fuel is damaged at **2 h 11 min** — seven minutes before the block valve — and the core stays uncovered from the block valve to the ECCS START at 3 h 20 min — about **60 %** as the valve shuts, **63 to 70 %** from five minutes later; it is covered again **22 minutes** after the START (measured 2026-12-18). With the last pumps stopped at 1 h 41 min, as in 1979, it uncovers at 1 h 46 min and is damaged at 2 h 16 min. That is TMI-2's order: *"Between 5:41 when the last two pumps are turned off and 6:18 when the block valve is closed, the principal core damage begins to take place"*; *"with all that steam in the system, no natural circulating flow occurs. The system stagnates"*; and injection *"just after 7:20 a.m. ... probably covers the core"* (NUREG/CR-1250 Vol. I, Rogovin, the narrative). On the walkthrough's own route the change barely moves the damage: its heat-up step, from the pump stop to the damage latch, takes 27.7 plant-minutes against the 28.7 it was written for, with the latch at 161.2 plant-minutes (re-measured 2026-12-18 by `run_walkthrough_routes_d`) |
| **The 13:50 hydrogen burn** | Not modelled. `ctmt_h2_burned` is a **registered static 0**, and containment has **no recombiners** — their capacity is in no document in the corpus, so none was invented. Containment spray, the fan coolers and the steam-line isolation that goes with them **are** built and auto-actuate on sourced containment-pressure setpoints — see **09** §3.0 — so a large break no longer only heats and pressurises. The walkthrough does not reach the spray: the fan coolers realign on the injection signal at about 3 plant-minutes, and containment peaks near 3.7 psig (0.025 MPa), short of the 30 psig (0.207 MPa) actuation (measured 2026-12-12) |
| **Fuel damage on the TMI path** | The damage latch is a **cladding** temperature of **2200 °F (1204.4 °C)** — 10 CFR 50.46 criterion 1, *"the calculated maximum fuel element cladding temperature shall not exceed 2200F"* — or **17 %** of the cladding thickness oxidized, whichever comes first. The temperature is a clad limit, not a fuel one, and the fuel runs far hotter than the clad in normal operation. **1200 °F (648.9 °C)** is a third quantity — GEND-061's onset of significant hydrogen generation. On the walkthrough both are reached: the cladding peaks near **3301 °F (1816.1 °C)** a minute after the damage latch, at the model's molten-cladding hold of **3362 °F (1850 °C)** (**12** §5.5), and the fuel-melt latch is not reached before the recovery. A player who closes the block valve and restarts injection when the cladding passes 932 °F (500 °C), at 148 plant-minutes, holds the cladding to a peak of **1143 °F (617.2 °C)**: short of the hydrogen onset and of the damage latch (measured 2026-12-14 on the walkthrough's route, two high-head pumps). A rod bursting, which at TMI-2 came at lower cladding temperatures, is not modelled |
| **A quench tank / pressurizer relief tank** | Modelled since 2026-12-12 (**12** §7.5): pressure and rupture disc, no level. **PRT HI TEMP** (06 PWR-A50, 200 °F (93.3 °C)) comes in about **5 min** into the walkthrough's accident (4.9 min measured on the Three Mile Island start, disc at 12.4 min; the tank's automatic spray is isolated by safety injection at 2.6 min); TMI-2 had the same alarm at about the same time — Kemeny (ML12167A052): *"Reactor coolant drain tank high temperature alarm"* at 00:03:26. Since 2026-11-13 the board shows a relief tank that lights while the relief valve is discharging; since 2026-12-12 (#943) it, the PORV symbol and the drawn relief-line flow follow the commanded position like the lamp, so a stuck valve draws shut and still beside a lamp that reads CLOSED, and the tailpipe temperature is the direct tell (pressure that will not recover corroborates it). **Since 2026-12-12 its pressure and rupture disc are modelled (12 §7.5) and the pressure is drawn inside the tank.** TMI-2's crew had this tell and missed it: "the rapid rise in RCDT pressure and temperature, the fact that the rupture disk had blown" (Rogovin, NUREG/CR-1250 Vol 2 Pt 2). Here the tank climbs from 3 psig (0.02 MPa) and the disc blows at 100 psig (0.69 MPa) about 12 minutes in; TMI-2's blew at 192 psig (1.32 MPa) at about 15 minutes. After that it reads near 0 and containment pressure steps up. It still has no level |
| **The condensate polisher** | No polisher model — the board's polisher status is behavioural, not a resin condition. The historical initiator is a **scripted event that drives only that lamp**: walkthrough step 2 sets POLISHER STATUS to **FAILED** four seconds before the feed loss while the step narrates it, and the plant consequence (the feed-pump trip) is the same step's injected Loss of Main Feedwater. It is not on the Failures tab — in free play it would be a lamp with no consequence — and it clears when the walkthrough stops |
| **Injection that keeps the core covered** | **Injection left On outruns the leak**, on the relief valve's size since 2026-12-10: RCS inventory bottoms at **98 %** at 5 minutes, is back to 100 % by ten, and no part of the core uncovers in four plant-hours (re-measured 2026-12-14 on two high-head pumps, the stuck relief valve and feed loss of the Three Mile Island start, feed opened at 11.5 minutes: floor 98.0 % at 4.9 minutes, 103.5 % at ten). That is the report's own lesson, and the walkthrough waits on step 5 for the STOP; a player who restarts injection afterwards sees the drain and heat-up steps (8 and 10) skipped, and the recap says the chain was broken. With injection stopped and then the pumps, as the crew did, **88 %** of the core is uncovered at the damage latch on the walkthrough's own timing, and **90 %** at most before injection covers it again (re-measured 2026-12-14, seeds 42 and 7). Whether the real TMI-2 makeup system, left running, would have kept its core covered is **not** claimed here — no document in the corpus was checked for it |
| **A partial injection throttle** | Injection is one **On / Off** control merging the high- and low-head pumps (**03** §11.0). TMI-2's crew shut two makeup valves, throttled two more and stopped one of three pumps. Here the same decision is all or nothing, which makes it a starker choice than the crew faced |
| **Offsite release and dose** | No source term, no release model, no radiation monitors. The simulation keeps running after fuel damage (**12** §13.0) |

**Where the numbers come from, and how far they carry.** Every plant figure in §2.0–§5.0 was taken
full-stack from Hot Full Power on 2026-12-12 (except the §3.2 note, which is the Three Mile Island start on 2026-12-21), on the walkthrough's typical-player route (each press made
when its card asks; seeds 42 and 7 agree to within 0.1 plant-minute). Elapsed times count from the feed-pump trip. A player who presses late
moves the later clocks by under a minute, because the walkthrough stops the clock on a late press; one who leaves the walkthrough's pace runs later. Treat them as the shape of the ride, not as step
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
| **Kemeny Commission, technical staff report** (ADAMS ML12167A052) | Its own timed sequence of events: the 1,000 gpm of injection, the steam generator dryout, 1,100 psig at 18 minutes, the relief tank alarm (§6.0) |

**Why Appendix II.1 and not NUREG-0600 or NSAC-1.** The appendix states in its own introduction
that it *is* the reconciliation of those two plus the utility's own sequence: *"An attempt has
been made to reconcile discrepancies found in other published sequences."* It also flags the
disagreements it could not reconcile and names which reference it believes.

**NOT in this project's source corpus, stated plainly:** **NUREG-0600** was
sought and not obtained. Its full text 404s at its public identifier and it is not in the NRC's web
document store. Nothing in this chapter rests on it.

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
| `03_CONTROLS_AND_INDICATIONS.md` | §6.0 relief and block valve, §7.3 letdown (OPEN / SHUT), §11.0 injection, §17.4 the reset permissive |
| `09_SETPOINTS_LIMITS.md` | The trips, permissives and actuation setpoints quoted above |
| `12_SIM_PHYSICS.md` | What this simulation computes and what it leaves out |
