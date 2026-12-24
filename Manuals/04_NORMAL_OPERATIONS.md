# 04 — Normal Operating Procedures

**Document:** PWR-NOP-01  
**Plant:** Pressurized Water Reactor (PWR)  
**Revision:** 36  

---

## 1.0 Purpose

Provide **normal operating procedures (NOPs)** for the Reactor⚛️Dynamics PWR in commercial plant format: purpose, applicability, prerequisites, precautions, steps with acceptance criteria, and outcome.

**Master MODE paths** (detail of each leg is in this chapter; path orchestration is in **05**):
- **PWR-T20** — Mode 5, Cold Shutdown → Mode 1, At Power
- **PWR-T21** — Mode 1, At Power → Mode 5, Cold Shutdown
- **PWR-T03** — Mode 3, Hot Standby → Mode 1, At Power (N03 → N04 → N05 → N06)

Commercial heatup practice (Westinghouse technology training outline) is subcritical heatup and pressurization from cold to Hot Standby, then a separate evolution from Mode 3 to power. **PWR-N01** is that cold-to-hot leg on reactor coolant pump heat.

**Related:** **03** Controls and Indications · **05** Mode Transitions · **06** Alarm Response · **09** Setpoints and Limits · **12** Simulation Physics

## 2.0 Procedure index

Numbered in **plant sequence**.

### A. Startup path (Mode 5 → Mode 1)

| ID | Title | MODE | Scope |
|----|-------|------|-------|
| PWR-N01 | Heatup Mode 5, Cold Shutdown → Mode 3, Hot Standby (pump heat) | 5 → 4 → 3 | [sim] |
| PWR-N02 | Mode 3, Hot Standby — plant lineup | Mode 3 | [sim] |
| PWR-N03 | Approach to criticality (Mode 3, Hot Standby → Mode 2, Startup) | 3 → 2 | [sim] |
| PWR-N04 | Mode 2, Startup — low-power operation and POAH | Mode 2 | [sim] |
| PWR-N05 | Turbine roll and generator synchronization (Mode 2 → Mode 1) | 2 → 1 | [sim] |
| PWR-N06 | Power ascension Mode 1, At Power to 100 % | Mode 1 | [sim] |

### B. At-power maneuvers

| ID | Title | MODE | Scope |
|----|-------|------|-------|
| PWR-N07 | Power maneuvering — raise power (Mode 1, At Power) | Mode 1 | [sim] |
| PWR-N08 | Power maneuvering — lower power (Mode 1, At Power) | Mode 1 | [sim] |

### C. Continuous control

| ID | Title | MODE | Scope |
|----|-------|------|-------|
| PWR-N09 | Boron and reactivity management (including xenon) | 1–3 | [sim] |
| PWR-N10 | Pressurizer pressure control | 1–3 | [sim] |
| PWR-N11 | Pressurizer level control (CVCS) | 1–3 | [sim] |
| PWR-N12 | Steam generator level and feedwater control | 1–2 | [sim] |
| PWR-N13 | Reactor coolant pump (RCP) operation | 1–3 | [sim, approx] |

### D. Shutdown path (Mode 1 → Mode 5)

| ID | Title | MODE | Scope |
|----|-------|------|-------|
| PWR-N14 | Normal shutdown Mode 1, At Power → Mode 3, Hot Standby | 1 → 3 | [sim] |
| PWR-N15 | Cooldown Mode 3, Hot Standby → Mode 5, Cold Shutdown (RHR) | 3 → 4 → 5 | [sim] |

---

## PWR-N01 — Heatup Mode 5, Cold Shutdown → Mode 3, Hot Standby (pump heat) **[sim]**

### Purpose
Heat and pressurize the RCS from **Mode 5, Cold Shutdown** through **Mode 4, Hot Shutdown** to **Mode 3, Hot Standby** with the reactor **subcritical throughout**. Heat source is **reactor coolant pump work** (and pressurizer heaters), not fission.

### Applicability
- Plant in **Mode 5, Cold Shutdown**.
- Master path: **PWR-T20** Phase A.

### Prerequisites
1. Plant in **Mode 5, Cold Shutdown**: subcritical, RCS **122 °F (50 °C)**, **363 psi (2.50 MPa)**, RHR in service, RCPs secured, both banks in, **pressurizer heaters in MANUAL at 8.9 % and the spray in hand and shut** (PWR-N12 leaves the heaters OFF) — the `cold_shutdown` initial condition (**09 §11.0**; restored 2026-08-31; the pressure-control lineup added 2026-09-04). Starting from **Mode 4, Hot Shutdown** (`hot_shutdown`) works identically from step 2, and it arrives the same way, so **step 5b is an action from either start**, not a check.
2. RHR aligned for shutdown cooling.
3. SI accumulators **isolated** (correct Mode 5 lineup — plant is below cover-gas pressure).
4. Generator **off line**.
5. **Both rod banks fully inserted** — control bank *and* shutdown bank. This is the Mode 5 lineup; the shutdown bank is withdrawn as **step 2a below**, not before.

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Do **not** withdraw the **control** bank or dilute. Hot Standby is hot **and** subcritical. The **shutdown** bank is a different matter — it is withdrawn at step 2a, and withdrawing it is not a step toward criticality but a prerequisite for one. |
| **WARNING** | **The shutdown bank is IN when you arrive, and it is worth 3676 pcm.** Measured on this engine: Mode 5 holds ρ = **−4990 pcm** on **938 ppm** with both banks inserted; withdrawing the shutdown bank alone takes that to roughly **−1300 pcm** and leaves the plant about **100 ppm from critical** — you have just spent most of the margin that was buying you time against an unattended dilution. Withdraw it deliberately, verify shutdown margin first, and do not leave a dilution running. |
| **CAUTION** | Keep the steam generator **bottled** — turbine off, dumps shut — **for the climb, and only for the climb**. Opening dump early removes pump heat faster than the pumps can put it in: a small demand (about 5 %) is roughly ten times pump-heat generation, and it does not trim the heatup — it reverses it, measured at **−263 °F/hr (−146 °C/hr)** anywhere above about 302 °F (150 °C). Below roughly **219.2 °F (104 °C)** the same 5 % only *arrests* the climb; the secondary has too little steam to carry more. **Once the secondary reaches the 1020 psi (7.03 MPa) no-load anchor the bottle has to be handed to the dumps** — that is step 8b, and skipping it leaves the atmospheric dump valve as the heat sink (see the WARNING below). |
| **WARNING** | **Place the steam dumps in AUTO at the top of the ride (step 8b), or the plant's heat sink is an overpressure relief valve.** The dumps hold the secondary at the **1020 psi (7.03 MPa)** no-load anchor only in **steam-pressure mode**, and the cold plant boots with the dump controller **out of service** — pressing AUTO is what selects that mode, because the turbine is tripped (**03** §12.3). Miss it and the secondary climbs past the anchor until the **atmospheric dump valve** relieves at **1042 psig**, and *that* valve becomes the heat sink for the rest of the heatup: measured on this plant, Tavg parks at **551.6 °F (288.7 °C)** with the valve modulating **7–9 %** — **4.4 °F (2.4 °C) above the no-load band, venting to atmosphere** — against **547.2 °F (286.2 °C)** and 1005 psig with AUTO in, the valve shut and the condenser dumps carrying **0.4–2.9 %**. Nothing alarms; the plant simply runs hot on a relief. And if that valve ever carries *more* than pump heat (measured, forced to 100 % during the pressurization): the RCS contracts, pressurizer level falls **25.0 → 14.2 % in 2.5 min**, the **17 %** low-level cut sheds the heaters **157.8 → 0 kW**, and pressure falls **1687 → 1598 psi** and never reaches setpoint. |
| **CAUTION** | Rate control at these powers: **secure the RCP** to slow or hold the heatup — measured, the rate falls to **0.004 °F/hr (0.002 °C/hr)**, i.e. the heatup simply stops. This plant models one lumped RCP (see **PWR-N13** scope note), so securing it removes *all* forced flow and uncouples the steam generator; on a multi-loop plant you would secure one pump of four. Do not use the dump as a fine throttle. |
| **WARNING** | **Re-align SI accumulators DURING the pressurization (step 6), not after it.** They must be open once RCS pressure is above their **665 psi (4.585 MPa)** cover gas, and the deadline is the **1600 psig** valve-power lock (≈1615 psi / 11.133 MPa) — above it power is removed from the operator of the OPEN valve so it cannot close undetected, and the board refuses a CLOSE by name. A valve still shut above the lock is out of LCO 3.5.1, and OPEN is still accepted there: open it at once (the tanks' check valves hold against the higher RCS pressure, so nothing injects). **Re-measured 2026-12-21 on the walkthrough's typical route, seeds 42 and 7: the window is about 57 plant-minutes wide** — cover gas crossed at **~4.00 plant-h** from the start of the procedure, the lock at **~4.95 plant-h** (the milestone table under *Expected heatup performance*). *(The 2026-12-21 re-measure supersedes the "about 79 plant-minutes, 0.91 → 2.23 plant-h" printed here from 2026-09-18, which predated the heat-first order of step 8 (#854) and the pump-heat correction (#860).)* Accumulators Still Lined Up (**06** PWR-A32) stands from the open until the lock: expected. *(The "about 14 plant-minutes wide, cover gas at +9 min, 1000 psi at +23 min, NOP at ~1.8 plant-hours" printed here until then was the old SINGLE-STAGE pressurization, where one Pressure SP command to 2235 psi drove straight through the whole band; on the staged route the heaters stop at the 1700 psi box floor and nothing passes 1615 psi until step 9.)* There is **no automatic open** — re-alignment is an operator action. Skip it and the plant reaches power with no passive injection. Basis: Ginna **LCO 3.5.1**, applicable *"in MODE 3 with RCS pressure > 1600 psig"*, and below it *"In MODE 3, with RCS pressure ≤ 1600 psig, and in MODES 4, 5, and 6, the accumulator motor operated isolation valves are closed"* (Ginna TS Bases B 3.5.1, ML20339A221). (NUREG-1431's *"[1000] psig"* is a bracketed template value, not a plant number.) |
| **NOTE** | RHR auto-isolates above its **585 psig (4.03 MPa)** autoclosure interlock as you pressurize — expected. That is a *separate* setpoint from the **425 psig (2.93 MPa)** block-open permissive that governs putting RHR *in* service. Both are sourced: WTSM §5.1 (ML11223A219), *"prevent the valves from being opened unless the reactor coolant system pressure is less than 425 psig … automatically close when the reactor coolant system pressure increases to approximately 585 psig."* **The letdown cross-connect goes with it.** On shutdown cooling letdown runs from RHR through HCV-128, not through the letdown orifices; when that suction shuts, the orifices are the only path out of the RCS and they must already be in service — that is step 5a, and it is why it comes before the pressurization and not after. |
| **NOTE** | This procedure runs on **real plant rates** — the training time-compression of the pressurization and boron clocks was retired. Ride the long legs at time acceleration; every plant-hour and rate printed here is a real plant-time figure. |

### Procedure

| Step | MODE | Action | Control | Acceptance |
|------|------|--------|---------|------------|
| 1 | Mode 5 | Confirm cold plant: Tavg ~122 °F (50 °C), P ~363 psi (2.5 MPa), subcritical, RHR in service, RCPs secured | (observe) | Tavg < 203 °F (95 °C); Mode 5 |
| 2 | 5 → 4 | **Start RCPs** (RCP → Run). Forced flow is the heat source and couples the SG | RCP Run/Stop | Pump flow ~100 % |
| 2a | 5 / 4 | **WITHDRAW THE SHUTDOWN BANK to fully out.** Drive it in manual bank control; full travel is 627 steps and takes about **9 plant-minutes** at Fast (8.7, measured). It stays out for every mode above this one and only ever moves again on a trip | Shutdown Bank | Bank at **627 / 627** |
| 3 | 5 / 4 | **Confirm the turbine is TRIPPED and the generator is off the grid — nothing to press.** The cold plant boots with TRIP lit and OUTPUT 0 MWe, and that is what the live walkthrough checks (`turbine_tripped`). If LOAD reads anything but 0, press **UNLOAD** — which is not TRIP: UNLOAD walks the load setting to zero, TRIP shuts the steam valves. Do not reconnect | Turbine Load (observe) | **TRIP** lit; OUTPUT 0 MWe |
| 4 | 5 / 4 | Put **AUX FEED WATER** in **AUTO** — it starts the motor-driven aux feed pump on its **33 % narrow-range** level hold (valve shut above 38 %). The main feed pumps stay **secured** through the heatup and Mode 3: they need a certain steam load before they can run (Ginna UFSAR §10.5.3.1.2), and main feed takes over at about 1 % power in **PWR-N03** step 9 | AUX FEED WATER | Card reads RUNNING |
| 5 | 5 / 4 | **Confirm the steam dump is SHUT and its setpoint already reads the no-load anchor — there is nothing to type here.** Measured on the shipped `cold_shutdown` boot: `steam_dump_setpoint` is **1020 psi (7.03 MPa)** out of the box — Ginna's sourced 1005 psig no-load point — with CLOSE lit and status **CLOSED**. The live walkthrough VERIFIES this step rather than commanding it; a "Set Dump SP" action stood here until 2026-09-18 and typed a number the plant was already on. The setpoint is where the dumps will hold the secondary, but **nothing reaches the valves until AUTO is pressed at step 8b** — the controller reads the box in steam-pressure mode only (**03** §12.3) | Steam Dump (observe) | **CLOSE** lit, status **MANUAL**, DUMP SETPOINT 1020 psi (7.03 MPa) |
| 5a | 5 / 4 | **Place letdown in service — OPEN on the LETDOWN card.** The cold plant arrives with it **SHUT** and letdown running on the RHR cross-connect (**03** §7.3); step 6's climb autocloses that suction at **585 psig (4.03 MPa)** and from there the orifices are the only way out, while charging and seal injection keep coming in. With letdown OPEN, step 6 carries pressure through the **665 psi (4.585 MPa)** accumulator cover gas step 7 needs to the 1700 psi (11.72 MPa) box floor (measured 2026-12-21, walkthrough route, seeds 42 and 7: floor at ~5.21 plant-h). *(The "709 psi (4.89 MPa) with letdown OPEN, 628 psi (4.33 MPa) on the old half lineup" printed here was measured under the retired heaters-first order and has not been re-measured on the heat-first route; the half lineup is one reason the card is now OPEN/SHUT.)* Basis: WTSM ch. 19 App. 19-1, *"Prior to reaching 350 °F (176.7 °C) in the RCS … Terminate residual heat removal letdown to the CVCS"*, and *"At this time, all reactor coolant letdown is through the normal letdown orifices of the chemical and volume control system"* | Letdown Orifices (CVCS) | OPEN lit |
| 5b | 5 / 4 | **Put PZR SPRAY in AUTO now; leave PZR HEATERS OFF until AVG COOLANT TEMPERATURE reads 330 °F (165.6 °C) — that press is step 6.** The cold plant arrives with the heaters **in MANUAL at 8.9 %**, which holds its pressure, and the spray **in hand and shut**; press **OFF** under HEATER. A plant PWR-N12 brought down already has them off (**03** §5.2/§5.3). Spray first is the live walkthrough's order and it is the safer one: the spray is armed before anything is making pressure, it is the only way pressure comes back **down** if the heaters overshoot, and the RCPs are running from step 2 so it has head behind it. **Heat first, then pressurize** (#854, owner ruling 2026-12-11): a cold vessel is brittle, and below **322 °F (161.1 °C)** low-temperature overpressure protection lifts the PORV at **410 psig (≈425 psi / 2.93 MPa)**. Heaters pressed early vent the bubble through that valve to the relief tank until containment pressure trips safety injection (measured under #854 on a plant brought down by PWR-N12: 415 psia (2.86 MPa), 67.4 plant-minutes in). The pumps alone carry the plant to 330 °F at **~3.60 plant-h** (milestone table). Nothing on the pressure side moves until the heaters are in AUTO: measured on this engine, dialling the Pressure SP with the heaters in MANUAL at 8.9 % moves the plant **2.5 psi (0.017 MPa) in 10 plant-minutes**, against **+53 psi (0.365 MPa)** once AUTO is pressed. Basis: WTSM ch. 19, *"All groups of pressurizer heaters are energized to raise the pressurizer water temperature to saturation."* | Pressurizer Spray (PZR) | **AUTO** lit on PZR SPRAY; **OFF** lit under HEATER |
| 6 | Mode 4 | **STAGE 1 of the pressurization — and it has no dial.** Pressing AUTO under HEATER once AVG COOLANT TEMPERATURE reads **330 °F (165.6 °C)** (walkthrough step 8d, ~3.60 plant-h) *is* the command: the cold plant boots with SET PZR PRESSURE already on the box's floor, **1700 psi (11.72 MPa)**, so the heaters go to full power and drive pressure there. **Do not raise the box yet** — stage 2 is step 9, after the secondary is bottled, and taking it early re-arms a standing safety-injection signal (see the WARNING below). Measured on the walkthrough route (seeds 42 and 7): the box floor is reached at **~5.21 plant-h**, about **15 plant-minutes** after the lock (the 665 psi and lock times are in the WARNING), and pressure then sits there for the rest of the climb. RHR isolates on the way past its **585 psig (4.03 MPa)** autoclosure interlock — the same setpoint as the NOTE above, quoted absolute there and gauge here; one interlock, not two. **As pressure passes 665 psi, do step 7 without leaving this step** | Pressurizer Heaters (PZR) | AUTO lit under HEATER at 330 °F (165.6 °C); P climbing; PRIMARY PRESSURE parks near 1700 psi (11.72 MPa) |
| 7 | Mode 3 | **Open SI accumulator discharge isolation** (re-align) *while pressure is above the **665 psi (4.585 MPa)** cover gas and below the **1600 psig** valve-power lock (≈1615 psi / 11.133 MPa)* — see the WARNING. That window is **about 57 plant-minutes wide** (times in the WARNING); the walkthrough's typical player has the valve open within about 3 plant-minutes of the cover gas, near **700 psi (4.83 MPa)**, at **~4.05 plant-h**; the board also drops the clock to 1× at 665 psi and holds it there until the valve is open, so it is hard to ride past. Ginna LCO 3.5.1 wants them operable above 1600 psig, the same line as the lock: *"In MODE 3, with RCS pressure ≤ 1600 psig, and in MODES 4, 5, and 6, the accumulator motor operated isolation valves are closed"* (Ginna TS Bases B 3.5.1, ML20339A221). Opened BELOW the cover gas the tanks discharge (measured: opened at about 348 psi (2.40 MPa), 41.7 % left) and nothing on the board refills them; the walkthrough holds there on ACCUMULATORS 100 % and names a Rewind, because Ginna TS Bases B 3.5.1 (ML20339A221) requires the contained volume in Mode 3 above 1600 psig. Verify SIT fill on ECCS side | Accumulator valve | Valve open; opened below the 1600 psig lock |
| 8 | 4 → 3 | Monitor heatup: Tavg and rate, SG pressure tracking Psat(Tavg), PZR level swelling, **reactivity still negative**. No rod motion. Arrive at no-load band | (observe) | Tavg ≥ 541.4 °F (283 °C); Mode 3; ρ ≪ 0; power ~0 |
| 8a | Mode 3 | **Confirm the letdown transfer happened**: RHR suction autoclosed during the ride, and letdown is still flowing — which at this pressure can only be the orifices you placed in service at step 5a. An orifice passes more the harder you push on it: **10.0 gpm (0.63 kg/s)** here against **11.7 gpm (0.74 kg/s)** once the plant reaches 2235 psi (15.41 MPa). If letdown reads **zero**, the orifices are shut and the plant is filling — put them in service before the second pressurization | (observe) | RHR **out**; LETDOWN FLOW **> 0** |
| 8b | Mode 3 | **Press AUTO on the STEAM DUMP card — the condenser dumps take over the heat sink.** The turbine is tripped, so AUTO selects **steam-pressure mode** and the dumps modulate to hold the **Dump SP** you confirmed at step 5 (**03** §12.3; WTSM §11.2 — steam-pressure mode is the heatup, cooldown and hot-standby mode). It goes in **here**, not at step 5: in pressure mode the controller does nothing until the header reaches the setpoint, which happens at the *end* of the ride, so an earlier press has no observable effect for plant-hours. It also costs overshoot — measured, selecting the mode at 275 psig winds the controller's integrator to its clip and the dumps then do not crack until **1023 psig** against **1005 psig** when the mode is selected at the anchor; 18 psi, still 17 psi under the atmospheric dump valve, so this is a preference for a press you can see, not a safety requirement. **Skip this step and read the WARNING above** | Steam Dump | **AUTO** lit, status reading **STM PRESS**; atmospheric dump valve **shut**; steam pressure on the **1020 psi (7.03 MPa)** anchor |
| 9 | Mode 3 | **First press AUTO on the ECCS card** (the light comes on): after a cooldown the switch is in MAN, and in MAN a safety-injection signal leaves the pumps off (**03 §11.0**). **STAGE 2 — raise SET PZR PRESSURE to 2235 psi (15.41 MPa), normal operating pressure.** Only now, with the dumps in AUTO and the header bottled on the 1020 psi (7.03 MPa) anchor, is it safe to cross the **P-11 permissive (1972 psi / 13.60 MPa)**: below the anchor the steam side is still under the **327.7 psi (2.26 MPa)** low-steam-pressure SI setpoint, and crossing P-11 there reinstates a STANDING safety-injection signal on a healthy plant — SI actuates, the heaters shed 157.8 kW → 0, and the pressurization parks at ~1922 psi (13.25 MPa) for good. Measured on the shipped route, the second half is **fast**: **1713 → 2176 psi (11.81 → 15.00 MPa) in 21 plant-minutes** at full heaters | Pressure SP | P > 2176 psi (15.00 MPa) |

### Acceptance (Mode 3 declared)
- RCS at NOP T/P class: P ≈ **2235 psi (15.41 MPa)**, Tavg at no-load band ≈ **546.8 °F (286 °C)** — measured on the shipped plant with the dumps in AUTO, **547.2 °F (286.2 °C)**.
- **Heat sink is the condenser dumps, not a relief**: STEAM DUMP status **STM PRESS**, dumps carrying **0.4–2.9 %**, steam header on the **1020 psi (7.03 MPa)** anchor (1005 psig), **atmospheric dump valve shut**. A plant sitting at 551.6 °F (288.7 °C) with that valve at 7–9 % is a plant that never got step 8b.
- Reactor **subcritical** (measured arrival on this plant: ρ = **−3627 pcm** on **~938 ppm**, control bank still fully inserted at 0 of 627 steps; re-measured 2026-11-18 end to end on the walkthrough route, **−3627 pcm on 938.2 ppm**, after the Doppler change of **12** §4.3 raised the cold-shutdown boron. It read −3399 pcm on ~918 ppm from 2026-09-14 until then. The **−2772 pcm on 857 ppm** printed here until then was wrong twice over — 857 ppm is the RETIRED engine’s cold-shutdown target, and −2772 is this plant at 857 ppm evaluated 10 °F above its no-load point. The shipped `cold_shutdown` boots at **938.2 ppm** and PWR-N01 dilutes nothing, so ~938 ppm is what arrives).
- **Shutdown bank fully withdrawn** (step 2a) — this is the state every mode above Mode 5 assumes, and PWR-N03 cannot reach criticality without it.
- Accumulators **aligned**.
- Ready for **PWR-N02** (lineup) then **PWR-N03** (approach to criticality).

> **You arrive at cold-shutdown boron, which is a little above what the approach to criticality
> uses.** The heatup dilutes nothing — **~938 ppm in, ~938 ppm out**. The startup's estimated
> critical boron is **920 ppm**, which puts criticality at **492 of 627 steps**; at 938 it sits near
> **530**. **PWR-N02 step 15** closes the 18 ppm, and it takes **about 40 plant-minutes**.

### Expected heatup performance
Pump heat only — no rod motion, no dilution. Heat source is RCP work plus the pressurizer heaters. The pump's hydraulic power goes as the density of the water it moves (#860; USNRC HRTD WTSM Table 3.2-9: motor power 5,997 kW cold against 4,540 kW hot), so the pumps heat a cold plant harder than a hot one: about **1,666 kW, 0.56 % of rated core heat**, just after the start at 125 °F (51.7 °C), and **1,268 kW, 0.42 %** hot.

**Mode boundaries on this plant are by Tavg:** Mode 5 ≤ **199.4 °F (93 °C)**, Mode 3 ≥
**350.6 °F (177 °C)**, Mode 4 between them — so on the way *up* 350 °F is the Mode 4 → 3
boundary, not the Mode 5 → 4 one.

**Re-measured on the SHIPPED plant, 2026-12-21** (#860, pump power on the coolant density). It
replaces a table taken 2026-09-18, before the pumps' cold heat output was corrected (it was 41 %
high) and before the heat-first order of step 8 (#854). Conditions, stamped: the **`pwr_heatup`
walkthrough's typical player route** (`test/run_walkthrough_routes.js`, measurement knob
`WR_HLOG`) through `RD.SimulationService` on `selectPlant('pwr2', 'cold_shutdown')`, **full stack
(M4+M5+M6)**, **free-play default lineup**, **seed 42**, **600× acceleration**, the player
pressing Continue 3 plant-seconds after it lights; one sample of true Tavg and pressure per
plant-minute, **t = 0 at the first tick of step 1**. Two scripted-mistake routes (heaters pressed
early; heaters off after step 8d) land within 0.25 plant-h of every row and end within
1 plant-minute of the typical route.

**The clock below is the PLAYER'S route**: the route advances the moment the step's tile reads
its target, so the table is a measured end-to-end clock, not a sum of replay legs.

**The pressurization is STAGED, and stage 1 needs no dial.** The `cold_shutdown` plant boots with
the Pressure SP box already on its floor, measured at **1700 psi (11.72 MPa)** — the bottom of its own
1700–2501 psi (11.72–17.24 MPa) span — so putting the heaters in AUTO *is* stage 1. It has to stay there until the
secondary is bottled on the 1020 psi (7.03 MPa) anchor, because crossing the **P-11 permissive
(1972 psi / 13.60 MPa)** with steam pressure still under the **327.7 psi (2.26 MPa)** low-steam-pressure
SI setpoint auto-reinstates a STANDING safety-injection signal: SI actuates on a healthy plant,
the heaters shed (157.8 kW → 0) and the pressurization parks at **~1922 psi (13.25 MPa)** for good.

| Milestone | Plant time | Notes |
|-----------|-----------|--------|
| Start, Mode 5, Cold Shutdown | 0 | **122.0 °F (50.0 °C)**, **363 psi (2.50 MPa)**, **938.2 ppm**, ρ = **−4990 pcm**, both banks fully inserted |
| Shutdown bank out at 627 / 627 | **~0.15 plant-h** | 8.8 plant-minutes at Fast from a single click (walkthrough step 2) |
| **Mode 4 entry** (199.4 °F (93 °C)) | **~1.28 plant-h** | 350 psi (2.41 MPa), ρ = **−1684 pcm**. The pumps alone; the heaters stay off until 330 °F (165.6 °C) |
| Heaters in AUTO — **stage 1 begins** | **~3.60 plant-h** | Walkthrough step 8d, once AVG COOLANT TEMPERATURE reads 330 °F (165.6 °C), the heat-first order (**05** §Phase A); no dial to turn: the Pressure SP box is already on its 1700 psi (11.72 MPa) floor |
| **Mode 3 entry** (350.6 °F (177 °C)) | **~3.95 plant-h** | 635 psi (4.38 MPa), ρ = **−2486 pcm**. Still deeply subcritical. Shutdown Cooling Not In Service lit 4.5 plant-minutes earlier, at 596 psi (4.11 MPa) and 346.9 °F (174.9 °C), and goes out at the Mode 3 crossing |
| Accumulator window **OPENS** — 665 psi (4.585 MPa) cover gas | **~4.00 plant-h** | 353.7 °F (178.7 °C). The clock drops itself to 1× here and holds until the valve is open |
| Accumulator window **ENDS** — 1600 psig valve-power lock (CLOSE refused above it; a late OPEN is still accepted) | **~4.95 plant-h** | 1621 psi (11.18 MPa), 405.6 °F (207.6 °C). **The window is ~57 plant-minutes wide**. Accumulators Still Lined Up, lit since the valve opened, goes out at the same 1600 psig (Ginna TS Bases B 3.5.1) |
| Stage 1 tops out on the box floor | ~5.21 plant-h | 1700 psi (11.72 MPa), 419.2 °F (215.1 °C); pressure then sits there for the rest of the climb |
| Ride step's target, **541.4 °F (283 °C)** | **~7.84 plant-h** | 1715 psi (11.824 MPa), steam header 981 psi (6.76 MPa), ρ = **−3606 pcm** |
| Steam dumps take the heat | ~7.94 plant-h | Tavg first reaches the 546.8 °F (286.0 °C) no-load figure, the steam header on its 1020 psi (7.03 MPa) anchor |
| **Stage 2** — Pressure SP to 2235 psi, NOP reached | **+18 plant-minutes** | 1740 → 2179 psi (12.00 → 15.02 MPa) at full heaters (157.8 kW); the second half of the pressurization is *fast*, not slow |
| Arrival, leg complete | **≈ 8.19 plant-h** — MEASURED | 547.2 °F (286.2 °C), 2219 psi (15.30 MPa), **938 ppm** undiluted, ρ = **−3628 pcm**, control bank never moved |

**Rate.** The pumps warm the cold plant fastest and then fade as the water thins and the ΔT to
the no-load anchor closes: measured per quarter plant-hour, **67.3 °F/hr (37.4 °C/hr)** average
over the first 15 minutes, 61.0 in the second quarter, 59.4 by 1 plant-h, 52.4 by 4, and 49.2
by 6. End to end, 122.0 → 541.4 °F in 7.84 plant-hours is **53.5 °F/hr (29.7 °C/hr)** average.
The worst single plant-minute is the second, at **69.6 °F/hr (38.7 °C/hr)**, as the pumps come up
on a 122 °F plant; the worst hour, the first, is **60.9 °F (33.8 °C)**, 39.1 °F (21.7 °C) inside
the sourced 100 °F/hr RCS limit (§5.0). Nothing in the ride approaches the limit. The
567 °F (297.2 °C) endpoint printed in older revisions and in **05** §Phase A was the retired engine's
Tavg-mode ride and is not this plant's.

To slow or hold the climb, secure the RCP — measured 2026-09-18, the rate falls to
**0.004 °F/hr**. Do not use the steam dump as a fine throttle: at 5 % it reversed the heatup at
**−263 °F/hr (−146 °C/hr)** (measured 2026-09-18, with the pumps' old, higher cold heat; not
re-ridden). That is a *demanded* dump position, which this plant does not offer anyway (**03** §12.3) — it is not
an argument against step 8b, where the dumps are in AUTO on a setpoint the secondary has already
reached and carry only the **0.4–2.9 %** the pumps are adding.

### Outcome
Mode 3, Hot Standby — hot, pressurized, subcritical, zero rod motion.

---

## PWR-N02 — Mode 3, Hot Standby — plant lineup **[sim]**

### Purpose
Verify the unit is correctly lined up in **Mode 3, Hot Standby** before any approach to criticality. Commercial startups do not pull rods until the board is known.

### Applicability
- After **PWR-N01**, or any plant already in **Mode 3, Hot Standby**.
- Post-trip recovery to hot, subcritical conditions (still Mode 3 by temperature class).

### Prerequisites
- Plant in Mode 3 (or post-trip recovery still hot and subcritical).

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Do not withdraw rods until this checklist is complete. |
| **CAUTION** | **Boron is a prerequisite, not an observation.** Step 8 samples it and step 15 adjusts it. A plant that arrived here from **PWR-N01** is at cold-shutdown boron (**~938 ppm**) and is *not* ready to start — see step 15. |
| **NOTE** | **Dilute HOT, never cold.** This is the whole reason the dilution lives here in Mode 3 and not at the end of the heatup: critical boron with the bank inserted is **829 ppm at 122 °F** but only **620 ppm at 546.8 °F** (**09 §7.5**), so a figure that is comfortably subcritical hot is critical cold. Reaching the no-load temperature *before* you dilute is what makes the dilution safe. |
| **NOTE** | Speed for the following approach should allow SUR to be followed (typically 1×–10×). |

### Procedure

| Step | Action | Indication | Acceptance |
|------|--------|------------|------------|
| 1 | Confirm subcritical | Reactivity / power | ρ < 0; power near source equilibrium |
| 2 | Confirm hot operating temperature | Tavg | ≈ **546.8 °F (286 °C)** no-load class |
| 3 | Confirm primary pressure | PZR / plant pressure | ≈ **2235 psi (15.41 MPa)** |
| 4 | Confirm subcooling healthy | Subcooling | Green / tens of °F of margin |
| 5 | Confirm RCPs running | RCP / flow | Flow ~100 % |
| 6 | Confirm control bank fully inserted | Rod control | Position at bottom |
| 7 | **Confirm shutdown bank parked withdrawn.** It should already be out — **PWR-N01 step 2a** withdrew it during the heatup. If it is **in** (you arrived here by trip rather than by heatup, and the trip dropped it), verify shutdown margin and withdraw it **now**, before any control-bank motion. It is worth **3676 pcm** and PWR-N03 cannot reach criticality with it inserted | Shutdown bank | Fully out, 627 / 627 |
| 8 | **Read BORON CHEM and record it** — the number depends on how you reached Mode 3. Two normal arrivals: **~938 ppm** from a **PWR-N01** heatup (cold-shutdown boron, undiluted — the shipped `cold_shutdown` boots at 938.2 ppm; PWR-N15 borates to 920), **~719 ppm** on a plant already lined up at Hot Standby (the `hot_zero_power` preset boots at 718.9 ppm) | CHEM SAMPLE | Result logged; it is the **E** input to the ECC (**09 §7.5.2**) |
| 9 | Confirm Source Range energized and counting | SR | SR On; hundreds of counts per second |
| 10 | Confirm Intermediate Range available for handoff | IR | IR on scale or ready as power rises |
| 11 | Confirm SG heat sink | SG level | ~65 %; not LO-LO |
| 12 | Confirm turbine off line / 0 MWe | Turbine | Disconnected or zero load |
| 13 | Review annunciators; clear spurious | Alarm panel | Board understood |
| 14 | Confirm SI accumulators aligned if coming from heatup | Accumulator valve | Open (if heatup was done by the book) |
| 15 | **Adjust boron to the estimated critical condition.** Work the ECC (**09 §7.5.2**) for the critical rod position you intend, then borate or dilute to it with charging **On**. For the reference startup — criticality at **492 steps (78 % withdrawn), control bank D mid-travel** — the target is **920 ppm**. Note the direction: you choose the position, then move **boron** until the core is critical there | CVCS Borate/Dilute + CHEM SAMPLE | Sample confirms the ECC boron; ρ ≈ **−3400 pcm** with the bank still in |

### Step 15 — the boron move, and why it is a step and not a note

**Why 920 ppm.** The bank position at criticality is the position you climb from, and the climb to
full power only pulls it further out. A real plant goes critical with bank D part way out — a
2010 Ginna operator-exam job sheet works to an *"Actual Critical Rod Position"* of *"Bank D 71 steps"*
(ML102320408, JPM RA-1, p. 4 of 9) — and runs at power with bank D
*"near its normal position (i.e., 210 steps withdrawn)"* (NUREG-1431 Rev 4 Bases B 3.2.3A,
ML12100A228), which is **606 of 627** here. At 920 ppm this plant goes critical at **492** (bank D
at 96 of 231) and reaches full power near **602**. At **719 ppm**, the target until 2026-12-09, it
went critical at **208** with bank D still on the bottom, and arrived at full power on **309** —
**130 steps inside** the rod insertion limit of **439**.

**Measured full stack.** A **PWR-N01** arrival (~938 ppm) dilutes to 920 in **39 plant-minutes**.
The **Hot Standby preset** holds **719 ppm** (ρ = **−1137 pcm**, bank in), so from there the same
step is a **boration** and takes **75 plant-minutes**.

> **Why older 719 ppm numbers here were wrong, and it was not a stale plant.** This section printed
> criticality at **223 steps** and ρ = **−1257 pcm**, and PWR-N03 printed a **226–238** band, a
> **111–310** acceptance band and **8.1 pcm/step**. All of them came from one place:
> the reactivity calculation was evaluating this plant at the **BEAVRS / Watts Bar hot-zero-power
> physics-test anchor — 557.0 °F (291.67 °C) and 2248 psi (15.5 MPa)** — the benchmark the kinetics model is
> *calibrated* against, not an operating point. The plant's own no-load point is
> **547.0 °F (286.1 °C) / 2235 psi (15.41 MPa)**, ten degrees colder, and dρ/dT here is
> **−11.6 pcm/°F**. Evaluate at 557 °F and 223, −1257, −2772, 400, 111–310 and 8.06 all fall out
> to four figures; evaluate at the plant's own point and you get 207–208, −1136, −2707, 392,
> 88–297 and 7.76. The gate was real, tight, and pointed at the wrong temperature — and it stayed
> green while it published the answer. It now takes its temperature from the hottest row of the
> **09 §7.5** table it has just verified against the plant.
>
> **207 or 208 — both are this plant.** Statically at the table's 546.8 °F anchor the crossing is
> at 207; measured full stack the plant settles ~0.25 °F above its boot T-avg and it is at 208.
> **One control-bank step is 0.66 °F of T-avg here**, so a step of spread is the honest width of
> the answer. ρ is **−1.8 pcm at 207** and **+5.8 pcm at 208** on the settled plant.
>
> **The instrument declaration lands on the same step.** Rods held still for 900 s: the startup
> rate reaches 0.000 at 203, still *decays* (0.112 → 0.020) at 207, and settles *positive* at
> 0.033–0.043 with power climbing at 208. The live walkthrough's creep used to land on **226**
> (15 slow steps from 211) — eighteen steps past critical, and not a measurement of anything. Now
> it lands on **213**, five steps past, and the burst that plotted a point at 211 is gone.

**Skip the boron move and the numbers in PWR-N03 stop being true.** On **938 ppm** the bank does not
go critical until about **530 steps**; on the preset's **719 ppm** it goes critical at **208**, so
PWR-N03's first burst, sized for 920 ppm, would run straight through criticality.

### Outcome
Mode 3 lineup complete, boron at the ECC — ready for **PWR-N03**.

---

## PWR-N03 — Approach to criticality (Mode 3, Hot Standby → Mode 2, Startup) **[sim]**

### Purpose
Take the reactor from **Mode 3, Hot Standby** to **Mode 2, Startup** (critical, power ≤ 5 %) by controlled rod withdrawal, using **1/M**, **SUR**, and **NIS handoff**.

### Applicability
- From Mode 3 after **PWR-N02**.
- Continues into **PWR-N04** / **PWR-N05** / **PWR-N06** on master path **PWR-T03**.

### Prerequisites
1. **PWR-N02** complete — **including step 15**, the boron adjustment to the ECC. Every number below is for **920 ppm**.
2. Estimated Critical Condition (ECC) worked for **this** Tavg and **this** boron — see **09 §7.5**. Acceptance band for a good ECC is roughly ±750 pcm.
3. RCPs running; SR energized; SG level held on **aux feed** (the Mode 3 lineup: motor-driven aux feed pump RUNNING on its 33 % hold, main feed pumps secured).

> **The worked example below is for the reference startup: 920 ppm, bank fully inserted, Tavg at
> the no-load band.** There the core goes critical at **492 of 627 steps (78 % withdrawn)**, and
> the −750 pcm edge of the ECC band is **388 steps**; the +750 pcm edge is off the top of the bank
> (all rods out is +649 pcm). **The board says so on the same step**: stop the rods past 492 and
> the startup rate settles positive with the count rate still climbing; stop short and it decays.
> **These are not constants of the plant — they are the answer for one boron.** Re-work the ECC for the boron you actually sampled; the 1/M
> plot closes on your prediction, it does not replace it.
>
> **And read the position as the ANSWER, not the instruction.** While the reactor is subcritical the
> source range count rate is the reactivity indication and the bank position is not; the position
> becomes the better indication only once you are critical (Ginna UFSAR §7.7.3.1, ML20339A027).
> The steps below are cued on the instruments for that reason, and the numbers in the burst table
> are what a correct approach *lands on*, not targets to drive to.

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Target SUR ≤ **1 DPM** (SUR HI at 1 DPM). **Nothing blocks withdrawal on rate** — the alarm is the only rate cue and the rate is yours to control. Withdrawal blocks on **flux**: the intermediate range rod stop at **20 % current equivalent**, until the **intermediate range trip** is blocked at P-10 — the same press. Insertion is never blocked. |
| **CAUTION** | Plot **enough 1/M points**. Early predictions always read high (flat toe of the worth curve), and the first two land far past the true critical position; five points close on it. A sixth is one too many — it is taken past criticality, which is the one thing the approach exists to avoid. **Never** withdraw straight to the first prediction. |
| **CAUTION** | One fine step near the band is **5.81 pcm — 0.89 ¢** (the fifteen steps above critical at 492; at 719 ppm, critical at 207, the same window is 7.76). **This is not the bank average**, which is 6.49 pcm/step, and it is not the cent, which is 6.50 pcm on this plant (β_eff 650.2 pcm). Final approach: **Slow**, single steps. |
| **CAUTION** | **Criticality is declared on the instruments, not on the bank position.** Stop the rods; if the count rate keeps rising and SUR stays positive with nothing moving, the core is critical. WTSM 19.3 (ML11223A342): *"Supercriticality is indicated by a constant positive startup rate and steadily increasing source range count rate with no control rod withdrawal."* Record the rod position, boron and Tavg **after**. |
| **NOTE** | **Block the source range at P-6.** When INTER RANGE reads ≥ **1e-10 A**, take **SR HIGH FLUX** on the Trip Blocks panel: it blocks the source-range trip and switches the detector off. **Unblocked, the source range trips the reactor at 1e5 cps.** P-6 comes in before criticality on this plant (about 3,100 cps), and the count rate at criticality is already about 2e4 cps. |
| **NOTE** | Below the point of adding heat there is almost no temperature feedback — excess reactivity keeps driving power until you take it out. |

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Confirm Mode 3: subcritical, Tavg ≈ 546.8 °F (286 °C), P ≈ 2235 psi (15.41 MPa), RCPs on | (observe) | ρ < 0; Mode 3 |
| 2 | Confirm SR counting; IR ready | NIS | SR > ~1.0e2 (100 counts per second) |
| 3 | Confirm aux feed is holding SG level — AUX FEED WATER AUTO lit, reading RUNNING or HOLDING (press AUTO if not); main feed stays secured | AUX FEED WATER | Card reads RUNNING; SG level near 33–38 % |
| 4 | Capture 1/M baseline (plot point 1) **before** any rod motion | 1/M Plot | Baseline logged |
| 5 | Withdraw Control Bank in **decreasing** bursts; settle; plot after each (points 2–5) | Control Bank + 1/M | Count rate rising; prediction walks down |
| 6 | When IR ≥ 1e-10 A (P-6): **block SR HIGH FLUX** | Trip Blocks | SR blocked; SOURCE RANGE reads a dash (no reading); IR carries indication |
| 7 | Creep to critical at **Slow** (single steps); watch SUR | Control Bank | Critical; SUR ≤ 1 DPM |
| 8 | Hold low power (Mode 2 band ≤ 5 %); let Doppler settle; trim | Rods | Stable Mode 2, Startup |
| 9 | **Feed transfer at the point of adding heat (~1 %), before any climb.** The motor-driven aux feed pump holds SG level only to about **1 %** (measured: 0.9 % held at 33.7 %; a climb past ~3.8 % on aux feed alone lo-lo tripped the reactor near 4.9 %). Type **50 gpm** in SG FEED RATE (main feed pumps start in MAN), wait for SG level **≥ 60 %** (about 7 plant-minutes), press SG FEED **AUTO**, then press aux feed **STOP** (the pump stops) and then aux feed **AUTO** (the pump stays off and stands by, ready to start by itself). Do not leave it in STOP: that turns the automatic start off. **Not SG FEED AUTO straight from 33 %:** measured, the 31-point error drives feed to 53 % of rated, Tavg falls 547.7 → 538.0 °F (286.5 → 281.1 °C) in a minute and power goes 0.9 → 3.9 % with the rods still. Sourced: WTSM 19 p.19-9, *"The power level is maintained at two percent while a main feedwater pump is started and aligned"* | SG FEED RATE / SG FEED / AUX FEED WATER | SG FEED AUTO; level ~65 %; AUX FEED WATER AUTO lit, reads STANDBY |

### Typical 1/M burst sizes — **the 920 ppm reference startup**, bank starting fully inserted

**The count rate is the cue; the step column is what the burst lands on.** Withdraw, **stop**, let
the counts settle to the value in the Settle to column, then plot. The first burst is long because the
bank starts far from critical; the rest shorten. At a different boron the whole ladder moves —
re-scale it to your own ECC rather than reading it as the plant's burst pattern.

| Burst | Rod speed | Steps | Settle to | Lands near | Role |
|-------|-----------|-------|-----------|-----------|------|
| 1 | Fast | 383 | > 7.0e2 (700 counts per second) | 383 | First prediction, about 518: high |
| 2 | Normal | 53 | > 1.4e3 (1,400 counts per second) | 436 | About 506: still high |
| 3 | Normal | 34 | > 3.0e3 (3,000 counts per second) | 470 | About 488 |
| 4 | Slow | 14 | > 7.0e3 (7,000 counts per second) | 484 | **The last plotted point**, ρ = **−48 pcm**; it predicts **492**, and criticality is at **492** |
| Creep | Slow | single | SUR positive, rods stopped | past 492 | Criticality is confirmed on the instruments. Below the point of adding heat nothing takes the excess back out for you: stop short of the prediction and read the startup rate |

> **There used to be a fifth burst, and it went critical.** Plotting a 1/M point on a core that is
> already critical is the one thing a 1/CR approach exists to avoid, so it was removed.

### Outcome
**Mode 2, Startup** — critical, power ≤ 5 %. Ready for **PWR-N04** / **PWR-N05**.

---

## PWR-N04 — Mode 2, Startup — low-power operation and POAH **[sim]**

### Purpose
Operate stably in **Mode 2, Startup** (critical, ≤ 5 %) and recognize the **point of adding heat** — when fission heat exceeds losses and Tavg begins to respond.

### Applicability
After **PWR-N03**; before or during early turbine roll.

### Prerequisites
- Mode 2 per N03.
- SG inventory available; Feed AUTO preferred.

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Controllers are soft at very low power — prefer manual attention to rods and feed until POAH. |
| **NOTE** | IR/PR trip blocks are allowed only above **P-10 (8 %)** — by then you are already Mode 1 if power > 5 %. |
| **NOTE** | Crossing **> 5 %** while critical enters **Mode 1, At Power**. |

### Procedure

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | Hold power in Mode 2 band (≤ 5 %) with small rod trims | SUR near 0; power stable ≤ 5 % |
| 2 | Confirm Tavg and pressure near NOP | P ≈ 2235 psi (15.41 MPa); Tavg near no-load |
| 3 | Confirm SG level held on main feed AUTO (transferred from aux feed at ~1 %, **PWR-N03** step 9) | Level not LO |
| 4 | Observe POAH: Tavg begins to rise with power; secondary steam demand increases | Heat addition visible |
| 5 | When ready for load: proceed to **PWR-N05**; declare Mode 1 when power > 5 % | Ready for turbine / Mode 1 |

### Outcome
Stable Mode 2; operator recognizes POAH; ready to roll turbine.

---

## PWR-N05 — Turbine roll and generator synchronization (Mode 2, Startup → Mode 1, At Power) **[sim]**

### Purpose
Place the turbine-generator on the grid and establish electrical output coordinated with reactor power while entering **Mode 1, At Power** (power > 5 %).

### Applicability
Reactor critical (Mode 2 or early Mode 1); condenser vacuum healthy; MSIV open.

> **ROLL AT 10–15 % POWER, NOT AT 2–5 %.** *"To minimize primary plant transients, the turbine is
> rolled with reactor power between 10 and 15 percent"* — WTSM §19.3 (ADAMS **ML11223A342**); its
> App 19-1 sequences the same thing, raising power until the dumps pass 10–15 % of full-load steam
> flow (step 17), blocking the IR-high (25 %) and then the PR-low (35 %) trips above P-10 (steps 18–19), and *then*
> accelerating and synchronizing (step 21). The reason is the steam balance: at 10–15 % the dumps
> are already passing that flow, so as the governor valves open the dumps modulate shut and
> **total steam flow barely changes** — Tavg, SG heat transfer and feed flow all stay put.
> Synchronize at 2–5 % and there is no dump flow to trade away, so the load pickup is a step
> demand on the primary.
>
> **This chapter said "Mode 2, ≤ 5 %" until 2026-08-12, and the plant never did.** The shipped
> `pwr_startup` walkthrough has always raised power to ~12 % and blocked both trips before pressing
> Connect Grid — gated by `run_procedures_stack`. The manual contradicted a passing gate; the
> manual was the wrong one.

### Scope note — synchronization is ATOMIC here **[sim, approx]**
This plant has **no turbine roll and no no-load speed hold**. A real unit rolls the machine off
the turning gear on no-load steam, holds rated speed off line, and synchronizes before the
generator breaker closes. Here there is no no-load steam admission model, so an unloaded rotor
with no steam coasts to rest, and one press of **FOLLOW** or **MAN** does the whole sequence at
once.

**What the real evolution actually looks like** — worth knowing, because it is *not* the
hand-throttled synchroscope drill it is often described as. On an EHC machine the operator
selects a **speed setpoint** from a short list of pushbuttons — *Close Valves, 100, 800, 1500,
**1800 RPM**, Overspeed Test* — together with an **acceleration rate**; on the SLOW rate the
roll to 1800 rpm takes about **30 minutes**. As the machine approaches rated, the EHC's speed
control section takes over and **holds no-load speed automatically**. Synchronizing may be done
by the operator or, in coordinated control, initiated automatically; once the breaker closes the
system **shifts to load control on its own**. So the operator's real job is *selecting a target
speed and a rate and supervising the roll* — which is much closer to how this plant's **Pressure
SP** and **Dump SP** boxes already work than to matching needles on a scope.

*(Sources: Westinghouse Technology Systems Manual §11.3 / §19.0, ADAMS ML11223A295 /
ML11223A342; the speed-setpoint list is from GE EHC documentation, ML11258A318. These are search
index extracts — the NRC document server refuses direct retrieval — so they are cited at this
manual's weaker evidence class, per **12** §8.)*

The **generator breaker is not a separate control**: on/off line *is* the load-mode selector —
**FOLLOW** and **MAN** are on line, **OFF** is the open breaker. Everything downstream of
synchronization — motoring at zero load, planned offline vs. turbine trip, load rejection — is modelled properly; it is the roll and the synchroscope that are not.

### Prerequisites
- **PWR-N04** complete or concurrent.
- Condenser available; MSIV open.

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Large step loads can trip on secondary/primary upset. Step load modestly. |
| **CAUTION** | **Synchronizing is ONE action on this plant, and there is no roll to do first.** Coming up from Mode 5 the generator is off line with the rotor at rest. Pressing **FOLLOW** or **MAN** takes it from there to synchronized and loaded in a single step — measured, the rotor goes to **1800 rpm** and load picks up matched to reactor power. See the scope note above: real turbine roll is not modelled. |
| **CAUTION** | **A load-slider move will not recover a TRIPPED machine.** Both FOLLOW and MAN clear a prior turbine trip (they route through `connect_grid`, vacuum permitting); the slider alone does not. Measured after a scram: selecting a load mode by itself leaves the rotor at **0 rpm and 0 MWe** with the trip still latched. If the generator card looks unresponsive, that is what you are seeing — press **FOLLOW** or **MAN**. |
| **NOTE** | **Follow** tracks reactor power; **Manual** sets MWe. Synchronize in **FOLLOW** — the turbine chases the reactor while you get on line — then take **MAN** once loaded, which is the lineup the rest of this manual assumes. Measured on a 4.7 % plant: FOLLOW picks up **5.26 MWe** matched to power; going straight to MAN synchronizes but leaves the load target at **0 MWe** until you move the slider. |
| **NOTE** | The **OFF** lamp lights on either an open breaker *or* a tripped turbine — read **TURB TRIP** to tell a planned offline from a trip (**03** §12.1). |

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Verify condenser vacuum healthy | Condenser | Above trip region |
| 2 | Verify MSIV **Open** | Steam | MSIV open |
| 2a | **Raise reactor power to 10–15 % BEFORE synchronizing**, and block the startup trips on the way (IR HIGH at 25 %, then PR LOW SETPOINT at 35 % — in that order, both available above P-10). Do not roll at 2–5 % | Control Bank · Trip Blocks | Power 10–15 %; both blocks in |
| 3 | **Put the turbine on line: press FOLLOW** on the generator selector. It synchronizes and picks up load matched to reactor power — the reactor's heat now has somewhere to go besides the steam dump | Turbine — Connect Grid | Rotor 1800 rpm; MWe > 0; OFF lamp out |
| 3a | Take load control: press **MAN**. The setpoint stays where FOLLOW left it, already matched to the power you are making | Turbine Load | MAN; setpoint matched |
| 4 | Raise Turbine Load in steps toward a low MWe target consistent with reactor power | Turbine Load | MWe rises; steam flow rises |
| 5 | Match reactor power with rods (or Follow) so SG level stays controlled | Rods / Follow | No SG LO-LO / HI flood |
| 6 | Confirm Feed AUTO holding | Feed | AUTO engaged |
| 7 | When power > 5 %: declare **Mode 1, At Power** | (observe) | Mode 1 |
| 8 | Trim Tavg onto program with the bank, in MAN — there is no automatic rod control on this plant (**03 §14.3**) | Rods | Tavg on program, held by hand |

### Outcome
Generator carrying load; plant in **Mode 1, At Power**.

---

## PWR-N06 — Power ascension Mode 1, At Power to 100 % **[sim]**

### Purpose
Raise reactor power and electrical output to full-power Mode 1 (~**100 MWe**) by coordinating rods, boron, and turbine load.

### Applicability
Mode 1 (or completing entry via N05).

### Prerequisites
- Turbine on line or Follow available.
- SG level control understood (**PWR-N12**).

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Keep power ramps modest (training guideline ~**10 %/min** class ceiling where achievable). |
| **CAUTION** | Secure SR if still energized; manage IR/PR blocks only above P-10. |
| **NOTE** | During sustained rise, xenon burns out (positive reactivity) — trim boron/rods. |

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Establish target ladder (e.g. 25 → 50 → 75 → 100 %) | Plan | Targets known |
| 2 | Withdraw Control Bank in small bursts **or** dilute slowly | Rods / Dilute | Power rising controlled |
| 3 | Raise Turbine Load to match (Manual) **or** use Follow | Turbine / Follow | MWe tracks power |
| 4 | Hold at each plateau; check Tavg, pressure, SG level, subcooling | (observe) | Stable board |
| 5 | Re-engage feed AUTO and PZR AUTO as needed | AUTO controls | Controllers holding |
| 6 | Near HFP: bank **~96.7 % withdrawn (606 of 627 steps)** at equilibrium xenon; trim boron for critical hold | CVCS / rods | Power ~100 %; P ≈ 2235 psi (15.41 MPa); SG ~65 %; PZR ~61.5 % |
| 7 | Hold Tavg on program with the bank as load settles — rod control is MANUAL here (**03 §14.3**) | Rods | Tavg on program; power steady |

### Outcome
Full-power **Mode 1, At Power** equilibrium.

---

## PWR-N07 — Power maneuvering — raise power (Mode 1, At Power) **[sim]**

### Purpose
Increase power and MWe within Mode 1 from a partial-power plateau.

### Prerequisites
Mode 1: critical, power > 5 %, turbine on line, stable.

### Precautions
- Turbine **leads** up; rods **follow**: raise Turbine Load, then tap the rods to bring **ΔREF** beside the rod drives (Tavg minus its
  program) back between **−1.5 and +5.0 °F (−0.8 and +2.8 °C)** for half a plant-minute (**01** §6.0), then make the next load increase.
  Below −1.5 °F (−0.8 °C) tap WITHDRAW, above +5.0 °F (+2.8 °C) tap INSERT: one tap per degree off, **up to 8 in one go, then wait a
  plant-minute**. Measured: a step moves ΔREF **0.4 to 0.75 °F (0.2 to 0.4 °C)** at 50 to 95 % power, a minute or two after the tap, so
  faster tapping overshoots. The taps of a set go together: one tap a plant-minute is too slow. **At full load, above 100.5 % REACTOR
  POWER, tap WITHDRAW once per set:** power reads about 101.5 % there (fission only, before decay heat builds), and a 2-tap set met the
  **103 %** power-range rod stop and was cut short (Ginna UFSAR ch 7, ML20339A027); one tap at a time peaked at 101.8 to 102.8 % on 49 rides, none cut short.
- **Do not fight the dilution during the climb.** The falling boron warms the water by about 3 °F (1.7 °C) a plant-minute, and each load
  increase uses that heat. Holding ΔREF at zero between load increases means inserting rods against the boron: measured, 71 to 91
  steps in and 31 to 39 plant-minutes for the first 30 MWe, against no steps in and 12 to 19 plant-minutes when the load follows. The
  warm side is wide for that reason. Real plants also make up the power defect with dilution (WTSM 19, ML11223A342).
- **At full power, with the boron at its target, hold ΔREF within ±1.5 °F (±0.8 °C) for 5 plant-minutes.**
  On a plant with automatic rod control, that controller keeps the same band: it starts the rods at 1.5 °F (0.8 °C)
  off program and stops them at 1.0 °F (0.6 °C) (WTSM 8.1, ML11223A252). This plant has none (**03** §14.3): the taps
  are yours.
- **ΔREF swings while the load moves.** TREF follows the LOAD setting, so each LOAD step drops ΔREF at once (15 MWe is
  about 5 °F (2.8 °C)); measured, it reaches 10 to 20 °F (5.6 to 11.1 °C) low on the 30 MWe stage before the rods catch up, and up to
  17 °F (9.4 °C) high while the next load increase begins. **If you stop between load increases, press ⏸ (Pause).** With the clock running, tap
  INSERT whenever ΔREF is above +5.0 °F (+2.8 °C): left alone for 5 minutes the falling boron warms the water about 25 °F (13.9 °C) past program and
  the atmospheric dump valve opens fully. Measured, 15 minutes alone does not trip the reactor. The band applies after OUTPUT arrives; it is not a limit during the climb.
- **Below the band before the first LOAD move, leave the rods** while BORON CHEM falls and let the dilution bring the water up:
  measured from the startup walkthrough, ΔREF reads about −9 °F (−5.0 °C) and reaches the band in about 5 plant-minutes. Withdrawing on
  top of the dilution left the water still climbing when LOAD went in, the lag after LOAD never showed, and the stage's warm-up raised
  HEATUP RATE HI on 6 of 10 runs.
- **A deep sag can isolate letdown, and it stays isolated.** PRESSURIZER LEVEL under **17 %** shuts letdown (LETDOWN reads
  ISOLATED); it stays shut until you press **OPEN**, and OPEN is refused until the level is back above **20 %**: press it as
  soon as the level gets there. Left shut, the
  water's reheat fills the pressurizer. Measured: a player 5 plant-minutes late on the rods kept letdown on 6 of 6 runs (lowest level 19.7 %); 7 plant-minutes late
  isolated it on 3 of 3 (lowest 16.2 %). Without OPEN each of those tripped on pressurizer level high during the 90 MWe stage, and
  pressing OPEN, every run finished.
- Avoid SUR alarms; let Tavg and xenon follow.
- **Coming from a startup, boron leads the climb.** Start the dilution **920 → 855 ppm** before the
  first load step. At 50 MWe, go on once boron reads **885 ppm** or below, or ΔREF reads above +5.0 °F (+2.8 °C). Measured: the bank
  reaches full power at **596 to 601 of 627**, so it can still move both ways.
- **Pressure runs low through the middle of the climb.** Each load increase cools and shrinks the water faster than the pressurizer
  heaters can make up. Measured from the startup, the player reading each line: PRIMARY PRESSURE falls to 1876 to 1950 psi (12.93 to 13.44 MPa) in the 75 MWe stage,
  against the 1800 psi (12.41 MPa) trip, and stays under the Pressurizer Pressure Low alarm for 14 to 25 plant-minutes in all. It can light once more
  at 95 MWe and at full load. The heaters bring it back.
- **Do the last pulls at 95 MWe, not at 100.** At full load fission power reads near **101 %** and a pull's
  jump touches the **103 %** rod stop, which cuts it to a step or two. Warm the water to **ΔREF +7.0 °F (+3.9 °C)**
  at 95 MWe (Tavg about 586 °F (307.8 °C)); the last 5 MWe brings it back near the **580 °F (304.4 °C)** program.
- **Take 30 MWe in two moves, 15 then 30**, and bring ΔREF back to −1.5 °F (−0.8 °C) or warmer between them. Each move is
  its own step in the walkthrough: step 4 ends at 15 MWe, step 5 at 30 MWe. Hands off, one
  20 MWe move takes pressurizer level through the 17 % letdown cut (**12** §7.3).
- **LOAD walks at the turbine card's RATE, 5 MWe/min unless you change it** (**03** §12.2,
  **09** §10.0). What you dial lands on the board at once; at 5 MWe/min the machine takes a minute
  for every 5 MWe. Trim rods against the megawatts the generator is actually making, not against
  the number you typed, and expect a 20 MWe leg to be four minutes of walking. Keep RATE at
  5 MWe/min or less: a load increase delivered faster shrinks the pressurizer onto its **17 %**
  low-level isolation (**12** §7.3).
- **A turbine trip no longer trips the reactor directly** (no P-9 trip); from full power the pressure surge trips it on high pressurizer pressure within seconds, as at TMI-2. The steam dumps pass only 28 % of full steam
  flow, so above about that power the atmospheric and safety valves take the rest; with the
  condenser gone they take all of it. Trip the reactor, or reset and reload the turbine.

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Check RATE reads 5 MWe/min or less; raise Turbine Load to new MWe — the target walks up at RATE | Turbine Load, Rate | Higher MWe settled after the walk |
| 2 | Tap WITHDRAW or INSERT to bring ΔREF back into its band: one tap per degree off, up to 8 in one go, then wait a plant-minute | Rods | While boron is falling, ΔREF between −1.5 and +5.0 °F (−0.8 and +2.8 °C); once it has stopped, within ±1.5 °F (±0.8 °C) |
| 3 | Verify SG level and PZR P/level | SG / PZR | Normal bands |
| 4 | Trim rods or dilute if xenon requires | Rods / Dilute | Power holds |

### Outcome
Stable higher power and MWe.

---

## PWR-N08 — Power maneuvering — lower power (Mode 1, At Power) **[sim]**

### Purpose
Reduce power and load within Mode 1 (or toward Mode 2 / Mode 3).

### Prerequisites
Mode 1 (or Mode 2) with turbine on line.

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Turbine **leads** down; rods trim. |
| **CAUTION** | SG level **shrinks** on a load drop (steam flow falls) and comes back over minutes, not seconds — the water is still there; do not overfeed. Measured on a cut from 100 %: half the dip is gone in 22 to 50 s, and the gauge is within 1 point of the true level after 1 to 2.7 minutes (62 s for a cut to 75 MWe, 130 s to 50 MWe, 159 s to 15 MWe, read on the noise-free channel; on the board with its sensor noise the 15 MWe cut takes about 261 s to settle within about 2 points). |
| **NOTE** | After a large down-power, xenon builds over hours. |
| **NOTE** | A load **reduction walks at RATE**, like a raise (**09** §10.0). At **5 MWe/min** the C-7 loss-of-load steam dump stays shut. **Insert rods from the start of the walk**, 10 to 15 steps a minute while ΔREF (Tavg against its program) is above +2 °F (+1.1 °C). With the rods left alone, reactor power follows only to about 75 MWe, and a walk from full load to zero trips the reactor at about 22 minutes (**12** §7.3). At **6 MWe/min** or faster, and on **UNLOAD**, C-7 arms. An armed C-7 stays set after the dump shuts, until you press **AUTO** on the steam dump (**03** §12.3). |

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Check RATE reads 5 MWe/min or less; reduce Turbine Load to new MWe | Turbine Load, Rate | Lower MWe, walking at RATE |
| 2 | Insert rods (bursts) and/or borate | Rods / Borate | Power to target |
| 3 | Watch SG level; Feed AUTO or manual trim | Feed | Level ~65 % class |
| 4 | Stabilize Tavg and pressure | PZR / rods | Quiet board |
| 5 | After the last cut, reset the loss-of-load arm: if the status reads **ARMED**, wait for **AUTO** to turn yellow (the dumps have shut), then press it | Steam Dump — AUTO | AUTO green; status word reads **TAVG**, not **ARMED** |

### Outcome
Stable lower plateau.

---

## PWR-N09 — Boron and reactivity management (including xenon) **[sim]**

### Purpose
Use CVCS boron and rods for long- and short-term reactivity control; manage xenon.

### Prerequisites
Charging pump available.

### Precautions and limitations

| Type | Text |
|------|------|
| **NOTE** | Boron is slow vs rods. Read it on **BORON CHEM**. |
| **NOTE** | Charging must be **On** for borate/dilute. |
| **CAUTION** | Boron keeps arriving after a dose stops: the last of it is still in the volume control tank and charging line. After a boration it finishes arriving in about 1 plant-minute; after a long dilution the loop keeps diluting for about 30 plant-minutes, up to about 19 ppm more, while BORON STATUS reads **MIXING**. Wait for **HOLD** before judging the result — do not chase it with a second dose. |

### Procedure — routine boron adjust

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | Charging pump On; boron control engaged | Pump running |
| 2 | Set boron **target** (higher = borate / more margin; lower = dilute / more power) | Dose delivering |
| 3 | Watch power/Tavg; confirm on **BORON CHEM** | Expected direction |
| 4 | Let dose complete; finish with rod trim | Stable |

### Procedure — xenon awareness

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | After down-power or scram, expect xenon **build** (hours) | Anticipated |
| 2 | Use time acceleration only if the board remains manageable | No surprise trip |
| 3 | Compensate rising xenon with rods out or dilute if staying at power | Power holds |
| 4 | After peak, xenon decays — insert rods or borate to avoid power rise | No unplanned power increase |

### Procedure — dilution as xenon builds after a climb

After the climb to 100 MWe the core holds almost no xenon. It reaches about 90 % of its final level in the next plant-day. Left alone, the plant cools about 17 °F (9.4 °C) an hour and trips on safety injection in about 4 plant-hours. Dilution holds it.

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | With Tavg at **575 – 584 °F (301.7 – 306.7 °C)**, lower the boron target **10 ppm** | BORON STATUS reads **HOLD** again about 25 plant-minutes later |
| 2 | Each time Tavg reads above **584 °F (306.7 °C)**, insert the control bank **10 steps** | Tavg 572 – 588 °F (300.0 – 308.9 °C) |
| 3 | Each time Tavg reads below **577 °F (302.8 °C)**, withdraw **3 steps** | Control bank back to **600 steps** or above, Tavg 580 °F (304.4 °C) or below |
| 4 | Lower the target **20 ppm** and repeat steps 2 and 3 | One cycle about 80 plant-minutes |
| 5 | Repeat step 4 while xenon builds | 100 MWe held |

| Type | Text |
|------|------|
| **CAUTION** | Keep the dilutions small while the plant is hot. Right after the climb, from 580 °F (304.4 °C), 20 ppm at once with no rod taps ends in an overtemperature-ΔT trip about 30 plant-minutes later; 15 ppm peaks at 593 °F (311.7 °C). |
| **NOTE** | Rods alone do not do it: the bank reaches the top of its travel in about an hour. The dilution buys rod travel and the rods spend it. |
| **NOTE** | Rods stop withdrawing above 103 % reactor power; 3-step pulls stay under it. |
| **NOTE** | If Tavg is below 572 °F (300.0 °C) with the bank near the top, lower the target another 10 ppm. |

### Outcome
Operator balances rods (fast) vs boron (slow) and anticipates xenon.

---

## PWR-N10 — Pressurizer pressure control **[sim]**

### Purpose
Hold primary pressure near **2235 psi (15.41 MPa)** with heaters (raise) and spray (lower).

### Prerequisites
PZR in normal level band; RCP running for effective spray.

### Precautions
- Low pressure erodes **subcooling**.
- High pressure approaches the PORV — which lifts **100 psi (0.69 MPa) above your setpoint**, so **2335 psi (16.099 MPa)** at the nominal 2235 psi (15.41 MPa) — and then the safeties at a fixed **2500 psi (17.24 MPa)**.
- A Pressure SP above about **2250 psi (15.51 MPa)** puts the relief valve's lift above the **2350 psi (16.20 MPa)** high-pressure trip: the reactor trips first.

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Read primary pressure | PZR | Know current P |
| 2 | Prefer **AUTO** heaters/spray for steady ops | Heaters/Spray AUTO | Holding near 2235 psi (15.41 MPa) |
| 3 | To **lower** P: spray briefly | PZR Spray | P decreasing |
| 4 | To **raise** P: energize heaters | PZR Heaters | P increasing |
| 5 | Return to AUTO | AUTO | Stable |

### Outcome
Pressure controllable; subcooling protected.

---

## PWR-N11 — Pressurizer level control (CVCS) **[sim]**

### Purpose
Control PZR level / primary inventory with charging and letdown.

### Prerequisites
CVCS available.

### Precautions
- Do not chase TMI-like **false high level** during a LOCA — see emergency procedures.
- AUTO make-up modulates charging; MANUAL for deliberate moves.

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Read PZR level (~**61.5 %** at HFP; program rises with load) | PZR level | Known |
| 2 | Raise level: increase charging and/or reduce letdown | CVCS | Level rising |
| 3 | Lower level: increase letdown and/or reduce charging | CVCS | Level falling |
| 4 | Place inventory AUTO for watchstanding | CVCS AUTO | Holding |

### Outcome
Level controllable under normal (non-voiding) conditions.

---

## PWR-N12 — Steam generator level and feedwater control **[sim]**

### Purpose
Control SG level with feed; use three-element AUTO as the normal driver.

### Prerequisites
Main feed available; reactor at power preferred for three-element behavior.

### Precautions and limitations

| Type | Text |
|------|------|
| **CAUTION** | Shrink/swell — indicated level can move the wrong way briefly. |
| **CAUTION** | Any manual Feed Pump command takes three-element to **MANUAL**. |
| **CAUTION** | Power down with feed left high → **SG flood**. Match feed to load or re-engage AUTO. |

### Procedure — manual skill

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Read SG level (~**65 %**) and AUTO/MAN status | SG / Feed | Known driver |
| 2 | Raise feed % to raise level; lower to reduce | Feed Pump | Level responds |
| 3 | Re-engage **STEAM GEN FEED → AUTO** | Board | AUTO holding |

### Procedure — normal automatic

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | Engage three-element AUTO at stable power | Level ~65 % |
| 2 | Maneuver load with Follow or matched Manual | No sustained fill/drain annunciator |

### Outcome
SG level controlled; MANUAL override semantics understood.

---

## PWR-N13 — Reactor coolant pump (RCP) operation **[sim, approx]**

### Purpose
Operate and recognize limits of the (lumped) RCP model.

### Scope note
This plant models a single representative RCP. Multi-loop outage procedures are simplified.

### Precautions and limitations

| Type | Text |
|------|------|
| **WARNING** | Do **not** stop RCP at power except by drill/emergency — low-flow trip fires in ~2 s at **90 %** of rated flow (blocked below P-7 / 8 %). |
| **CAUTION** | Flow is **one channel**. If the pump is gone and the gauge disagrees, believe the pump — the trip reads that gauge. See `12` §10.7. |
| **NOTE** | Spray effectiveness requires flow. On heatup, RCPs **are** the heat source (N01). |

### Procedure — verify running (normal)

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | Confirm RCP running | Running true |
| 2 | Confirm flow and thermal board normal | Flow ~100 % |

### Procedure — if RCP trips (see also **PWR-E02**)

| Step | Action | Acceptance |
|------|--------|------------|
| 1 | Confirm automatic reactor trip on low flow | Scrammed |
| 1a | If it did not trip, **trip manually** — single channel | Scrammed |
| 2 | Remove turbine load if not already disconnected | 0 MWe |
| 3 | Establish decay-heat removal (NC / AFW as needed) | Core safe |

### Outcome
RCP treated as critical for at-power forced flow and for pump-heat heatup.

---

## PWR-N14 — Normal shutdown Mode 1, At Power → Mode 3, Hot Standby **[sim]**

### Purpose
Shut down from **Mode 1** (or Mode 2) to **Mode 3, Hot Standby**; maintain decay-heat removal. First half of **PWR-T21**.

### Prerequisites
Mode 1 or Mode 2.

### Precautions and limitations

| Type | Text |
|------|------|
| **WARNING** | Decay heat continues after SCRAM (about 6 % of rated at the scram after a power run, decaying) — keep a heat sink. |
| **NOTE** | SCRAM forces turbine **Disconnected**. |
| **NOTE** | While power > 5 % and critical → still Mode 1. After SCRAM, hot and subcritical → Mode 3. |

### Procedure

| Step | Action | Control | Acceptance |
|------|--------|---------|------------|
| 1 | Optional: controlled down-power via **PWR-N08** | Turbine / rods | Load falling |
| 2 | SCRAM (or controlled insertion then trip) | **SCRAM** | Power collapsing |
| 3 | Confirm REACTOR TRIP; power collapsing through 5 % | Alarms / power | Shutdown nuclear |
| 4 | Confirm turbine disconnected — the reactor trip trips it; then set LOAD to 0. Do not set LOAD to 0 before the scram: at about 10 % power that cut does not arm the steam dump, and steam pressure lifts an SG safety valve within a minute | Turbine | Disconnected; LOAD 0 |
| 5 | Maintain SG level with feed or **AFW** | Feed / AFW | Heat sink present |
| 6 | Hold PZR P/level; subcooling healthy | PZR / CVCS | Mode 3 board |
| 7 | Monitor decay heat | (observe) | Decay heat > 0 |

### Outcome
**Mode 3, Hot Standby** — shut down, hot. Continue to Mode 5 via **PWR-N15**.

---

## PWR-N15 — Cooldown Mode 3 → Mode 5, Cold Shutdown (RHR) **[sim]**

### Purpose
Cool and depressurize from **Mode 3** through **Mode 4** to **Mode 5**. Completes master path **PWR-T21**. Training time is accelerated; plant-time rates and endpoints apply.

### Applicability
After **PWR-N14** or any hot, subcritical plant.

### Prerequisites
- Mode 3 (hot, subcritical).
- Heat sink available (SG / AFW).

### Precautions and limitations

| Type | Text |
|------|------|
| **WARNING** | **Block SI before you depressurize (step 1a).** The cooldown walks the primary down through the **1715 psi (11.824 MPa)** SI actuation setpoint, and an unblocked SI actuation reads that as a LOCA. Measured with SI left armed: the pumps inject, boron ends at **2500 ppm** instead of the 920 ppm cold-shutdown figure, and the cold injection cools the plant about **ten times faster than you are asking for** — 546.8 °F to 199.4 °F (286 → 93 °C) in **23 plant-minutes** against a 90 °F/hr programme. |
| **WARNING** | **Isolate SI accumulators** below **1600 psig** (≈1615 psi / 11.133 MPa) and before cover-gas **665 psi (4.585 MPa)**. Nothing automatic shuts them; Accumulators Still Lined Up lights at 1600 psig while they are open. Failure dumps all four (empty SITs, boron dragged toward 2500 ppm, water-solid Mode 5). Basis: Ginna TS Bases **B 3.5.1** (ML20339A221): *"In MODE 3, with RCS pressure ≤ 1600 psig, and in MODES 4, 5, and 6, the accumulator motor operated isolation valves are closed"*. |
| **WARNING** | **Block BOTH low-pressure reactor trips (steps 1c/1d), not just SI.** Two entries in the trip table watch reactor coolant pressure downward: the **low-pressure reactor trip** at **1775 psi (12.24 MPa)** and the **reactor trip on safety injection** at the **1715 psi (11.824 MPa)** SI setpoint. Taking HPI/LPI to OFF stops the *pumps* and leaves both trips armed. Neither block is available until pressure is inside the **P-11** permissive (below **1972 psi / 13.6 MPa**), which is why step 1b lowers the Pressure SP first. Measured with the blocks missed: the plant scrams about five plant-minutes into the first leg, the resulting turbine trip drives the steam dump into its Tavg-error mode, and the cooldown runs away at **−551 °F/hr (−306 °C/hr)**. Measured with only the low-pressure trip blocked: it scrams anyway, one step later. |
| **NOTE** | The SI block of step 1a stops the *pumps*. It does nothing to the passive accumulators — those are a separate, manual isolation at step 4 — and nothing to the two reactor trips above. All three are needed. |
| **NOTE** | RHR is placed in service in the low-pressure band (the **440 psi (3.03 MPa)** block-open interlock on this plant — the sourced 425 psig). Commercial SOPs place RHR near intermediate temperature and pressure (often on the order of ~350 °F / ~350 psig). |
| **NOTE** | Secure RCPs once RHR carries the cooldown so the SG is not the only sink. |
| **NOTE** | **The ~90 °F/hr (50 °C/hr) used throughout this procedure is THIS PLANT'S programmed rate; the LIMIT it sits inside is 100 °F/hr and is sourced** — *"Do not exceed a heatup rate of 100 °F/hr in the pressurizer or 100 °F/hr in the RCS"* (WTSM App 19-1, ML11223A342) and the RCS design cycles at *"<100 °F/hr"* (WTSM §3.2 Table 3.2-10, ML11223A213); Tech Spec basis NUREG-1431 LCO 3.4.3. This NOTE claimed no source existed until 2026-08-12 — see §5.0. What remains true is that 90 °F/hr is a **programme**, not a limit, and that the pressure–temperature curves LCO 3.4.3 actually derives from are not modelled here. |

### Procedure

| Step | MODE | Action | Control | Acceptance |
|------|------|--------|---------|------------|
| 1 | Mode 3 | Borate to the cold-shutdown boron — **920 ppm** on this plant, which is the figure the walkthrough's own BORON command types. It was chosen to close the operating cycle when the `cold_shutdown` initial condition booted at 917.8 ppm; since the Doppler change of 2026-11-18 (**12** §4.3) that preset boots at **938.2 ppm**, so a cooldown that ends at 920 ppm hands the next **PWR-N01** heatup **18 ppm less** boron than the preset carries. Measured full stack from `hot_zero_power`, **718.9 → 920 ppm takes ~67 plant-minutes** at a flat **3.0 ppm/min** make-up rate (measured twice — a scripted ride and the walkthrough replay, both 67 min; **boration and dilution are NOT the same rate on this plant** — dilution runs ~2.2 ppm/min). **What 920 ppm buys, cold:** critical boron at 122 °F (50 °C) with the control bank in and the shutdown bank out is **838 ppm**, so 920 ppm is **82 ppm** above it; at 122 °F (50 °C) in that rod configuration, 920 ppm holds **ρ = −1070 pcm** (calculated 2026-12-10, not re-ridden). The walkthrough's own cold end reads **ρ = −1410 pcm** at 197.2 °F (91.8 °C) in that rod configuration (calculated 2026-12-10, not re-ridden). **That is the boron's contribution alone — it is not the SHUTDOWN MARGIN**, which is computed with all rods assumed inserted (**09 §7.5.3**). If you got here through PWR-N14 the trip also dropped the shutdown bank, worth another **3676 pcm**, so the plant you arrive at in Mode 5 sits deeply shut down. (**857 ppm** stood here until 2026-09-18 and was the RETIRED engine's cooldown target; so did a **806 ppm** cold critical figure that this plant has never had.) | CVCS Borate | Boron at **920 ppm** before any cooling |
| 1a | Mode 3 | **Block SI at the Trip Blocks panel** — `si_trip`. See the WARNING. It is refused above **P-11**, so the pressure setpoint (step 1b) comes down first. **Taking HPI/LPI to OFF is NOT this step**: there is no ESF arm on this plant (**03 §17.4**), so switching the pumps off leaves the actuation live and it will start them again at 1715 psi (11.824 MPa) | Trip Blocks | SI actuation BLOCKED |
| 1b | Mode 3 | Lower the **Pressure SP to 1900 psi (13.10 MPa)** — the figure the walkthrough types, and it is chosen to put you inside the **P-11** permissive (below 1972 psi / 13.60 MPa), which is what makes 1c/1d possible at all. Measured, the plant crosses P-11 at **1.45 plant-h** and the blocks go in at **1.50**. *(The **1901 psi** that stood here until 2026-09-18 was derived as saturation plus 63 °F (35 °C) off the RETIRED engine's 566.6 °F Mode 3; this plant's Mode 3 is 547 °F and the same arithmetic gives ~1640 psi, below the box's own 1700 psi floor — so the derivation never applied here. Subcooling on this route is not "held" at a margin either: measured, it runs **83.6 °F (46.4 °C) at the start of the walk to 286.2 °F (159.0 °C) at the end of it** and only collapses to 13.7 °F (7.6 °C) at the cold end, because the pressure walk deliberately lags the temperature walk — step 3.)* | Pressure SP | Pressure below 1972 psi (13.60 MPa) |
| 1c | Mode 3 | **Block the low-pressure reactor trip** (1775 psi / 12.24 MPa) | Trip Blocks | Trip BLOCKED |
| 1d | Mode 3 | **Block the reactor trip on safety injection** (1715 psi / 11.824 MPa) — a second trip on the same channel | Trip Blocks | Trip BLOCKED |
| 2 | 3 → 4 | **First verify the dumps are in steam-pressure mode — AUTO lit, status STM PRESS** (**03** §12.3). The Dump SP box is read **only** in that mode, so on a plant that is not in it the whole walk below moves a number that reaches nothing. The Hot Standby preset boots in pressure mode; a plant you heated up yourself is in it only if **PWR-N01** step 8b was done. Then **type the Dump SP target once: 120 psi (0.83 MPa)**, saturation for about 341.6 °F (172 °C). **The box keeps what you typed; the controller walks the pressure it actually holds down to it** — the working setpoint's saturation temperature falls at a fixed **60 °F/hr (33.3 °C/hr)**, so the cooldown paces itself under the **100 °F/hr (55.6 °C/hr)** limit. That is a **declared departure**: on a real plant the operator paces this by hand (WTSM 11.2 §11.2.2.1, ADAMS ML11223A294 — *"the operator inputs a signal to modulate the steam dump valves open to maintain the desired cooldown rate"*); here the controller does it (**DESIGN_COMPANION §8.38**, owner ruling 2026-09-28). Raising the setpoint is not paced. Measured on the cooldown walkthrough's typical route (full stack, 2026-09-28): **202.7 plant-minutes, Tavg 546.9 → 345.3 °F (286.1 → 173.9 °C)**, a mean **59.7 °F/hr (33.2 °C/hr)**, COOLDOWN RATE tile peak **−67 °F/hr (−37 °C/hr)**, no rate alarm. The pressurizer walk is **two** legs, because the Pressure SP box bottoms out: **2235 → 1900 psi** here and **1900 → 1700 psi** at step 5 — the box's own floor, 1700 psi (11.72 MPa) — after which pressure comes down on spray alone. Maintain AFW/feed for SG level | Dump SP / Pressure SP / Feed | Tavg falling at the programmed rate; subcooling held |
| 3 | Mode 4 | Keep the pressure walk-down *behind* the temperature — spray as needed, subcooling positive throughout | Pressure SP / Spray | P falling controlled; subcooling > 0 |
| 4 | Mode 4 | **Close accumulator discharge.** The window is narrow and it is bounded at BOTH ends: power is removed from the valve operator above **1600 psig** (≈1615 psi / 11.133 MPa — TS Bases B 3.5.1, and the engine refuses the click by name), and the tanks discharge once pressure falls through their **665 psi (4.585 MPa)** cover gas. Measured on the shipped route: the lock clears at **4.39 plant-h** and cover gas **8.0 plant-minutes** later — so **the whole window is about 8 plant-minutes wide** (measured 2026-12-21, typical route, seed 42). Accumulators Still Lined Up (**06** PWR-A32) lights at 1613 psi (11.12 MPa) as pressure falls through 1600 psig with the valve open, and the walkthrough shuts the valve about 9 plant-seconds later, near 1600 psi (11.03 MPa). 1600 psig is also the Ginna LCO 3.5.1 point: *"In MODE 3, with RCS pressure ≤ 1600 psig, and in MODES 4, 5, and 6, the accumulator motor operated isolation valves are closed"* (Ginna TS Bases B 3.5.1, ML20339A221); the 1000 psi that stood here was NUREG-1431's bracketed template value. With SI blocked, the board holds the clock at 1× once pressure has fallen about 10 psi (0.07 MPa) into the window with the valve still open, and refuses a faster speed until it is shut; with SI armed (a leak) it does not, because the tanks are meant to inject then. Shut late, the tanks discharge (measured: 82.9 % left at 10 plant-minutes late) and nothing on the board refills them: the walkthrough's confirm step names a Rewind | Accumulator valve | Valve shut; SIT fill holds at 100 % |
| 5 | Mode 4 | Below the **440 psi (3.03 MPa)** RHR block-open interlock: **set the HX split to ~7 % FIRST**, then place **RHR On**. The split arrives at 100 % from the at-power lineup and 100 % is far too much on a hot plant: measured **−641 °F/hr (−356 °C/hr)** over the first two minutes from 250 °F (121.1 °C), and hotter water loses heat faster still. **The live walkthrough does it the other way round — ALIGN, then trim to 7 % — and gets away with it because both commands land in the same instant and the plant is at 342 °F (172.2 °C) by then: measured, COOLDOWN RATE reads no worse than −11 °F/hr (−6 °C/hr) before the next step.** A human cannot press two buttons in the same instant, so **split-first is still the instruction here**; the walkthrough's order is not a licence to align at 100 % and go looking for the HX card | RHR HX / RHR | RHR active; rate still on programme |
| 6 | 4 → 5 | **Secure RCPs** once RHR carries heat — but **LEAVE THE PRESSURIZER SPRAY RUNNING.** With the heaters off and the Pressure SP dial already on its 1700 psi floor, spray is the only pressure control left, and the pressurizer's metal is still hot: measured, spray shut as the RCP stops lets pressure climb from 394 psi (2.72 MPa) to the cold overpressure relief at about 425 psi (2.93 MPa). With the RCP stopped the spray water comes from the **charging pumps** (**03** §5.3), so pressure falls more slowly. From here the **HX split is the rate control** — raise it **7 → 11 %**, then **steer it by COOLDOWN RATE**: every 10 plant-minutes, raise the split 3 points if the plant cools slower than **−50 °F/hr (−28 °C/hr)** and lower it 3 points past **−90 °F/hr (−50 °C/hr)**. **No one split fits every plant, because RHR carries decay heat before it cools anything.** Measured (2026-12-22): a plant shut down from full power 4 plant-hours earlier still makes **2.9 MWt**; at 340 °F (171.1 °C) 11 % removes **2.3 MWt**, so the plant does not cool at all, and it needs **11 → 44 %** over the leg, because the same split removes less as the water cools. The hot-standby preset makes **0.03 MWt**, and 11 % suits it. Steer **from the start of this step**, while the spray is still on: left at 11 % until the spray was off, the plant that ran at full power boiled its steam generator down to 31 % and Steam Generator Level Low came in (measured 2026-12-23). Measured on the cooldown walkthrough's own start (2026-12-21): a fixed 11 % cools **85.8 °F (47.7 °C)** in its worst hour and averages **−67 °F/hr (−37 °C/hr)**; 25 % cools **144 °F (80 °C)** in its worst hour, over the 100 °F/hr limit, and boils the loop as pressure falls away | RCP Stop / RHR HX | Flow to RHR path; spray still on; rate inside 100 °F/hr |
| 6a | Mode 4 | **Press STOP on AUX FEED WATER.** RHR now carries the heat, and in Mode 4 the plant no longer needs aux feed ready to start: *"In MODE 4, AFW actuation is not required to be OPERABLE"* (Ginna TS Bases B 3.3.2, ADAMS ML20339A221). **PWR-N01** step 4 puts it back in AUTO | AUX FEED WATER | STOP lit, white; card reads SECURED |
| 6b | 4 → 5 | **Then** shut the spray when PRIMARY PRESSURE reads below **330 psi (2.275 MPa)**: about 10 plant-minutes after the RCP stops on the hot-standby preset, about 26 on a plant that ran at full power (measured 2026-12-23). The vessel's warm metal then pushes pressure back up to a peak of **379 psi (2.61 MPa)** or **372 psi (2.565 MPa)**, under the 425 psig (440 psi / 3.03 MPa) RHR limit and above the pressure the next heatup needs: *"the pressure in the RCS must be at least 320 psig to support running the reactor coolant pumps"* (WTSM 19, ADAMS ML11223A342), 335 psi (2.31 MPa). Left on, the spray takes the plant to 21 psi (0.145 MPa) and pressurizer level falls below the 17 % heater cutoff | Spray | SPRAY OFF; pressure about 330 to 380 psi (2.275 to 2.620 MPa) |
| 7 | Mode 5 | Arrive cold (≤ ~199.4 °F (93 °C)), depressurized, RHR in service, accumulators isolated | (observe) | Mode 5 |

> **Step 2 is one entry because a step on the setpoint itself is a burst** — the primary follows
> the SG's boiling temperature down as fast as the dumps can carry the steam. Measured on this plant with the pacing deleted (Hot Standby, pressure mode, one
> entry 1020 → 814 psi / 7.03 → 5.61 MPa, 2026-09-28): the worst minute cools at
> **−1686 °F/hr (−937 °C/hr)**. With the pacing, the same entry cools at **58–68 °F/hr (32.2–37.8 °C/hr)**
> for its 27 plant-minutes and parks on the target. *(The retired engine's chase and staircase
> figures that stood here — −2340 and −1168 °F/hr — are superseded; they described the hand
> pacing this plant no longer asks for.)*

### Expected cooldown performance

**The cadence is part of the answer.** The table below is read off the **Shutdown Part 3**
walkthrough for this procedure, replayed end to end. These are the times of one replay. Run it at a different rate and every row moves;
that is the point of a programmed cooldown.

**Re-measured on the SHIPPED plant, 2026-09-18.** Everything below replaces a table taken
on the RETIRED engine in 2026-08-02, which started at 566.6 °F on 683 ppm — neither of which is
this plant. Conditions, stamped: the **`pwr_cooldown` walkthrough replayed END TO END** through
`RD.SimulationService` on `selectPlant('pwr2', 'hot_zero_power')`, **full stack (M4+M5+M6)**,
**free-play default lineup**, **seed 42**, **10× acceleration** (1.0 s of sim per tick),
**no settle — t = 0 is the first tick of step 1**. All **32** of the replay's own acceptance and
guard checks passed, so these are milestones of a route the player can actually walk.
**The clock is the replay's authored holds, and on this leg that is close to but not identical to a
player's**: the boration step's acceptance (880 ppm) is met at **0.90 plant-h** while its hold runs
to **1.08**, so a player who advances on the tile arrives at the rows above Mode 4 entry up to about
**0.2 plant-h** early. Unlike the heatup, no hold here overruns its acceptance by hours.

**The times from Mode 4 entry down were re-measured on 2026-12-21, and from Mode 5 on 2026-12-22** (the player's typical route on this leg's own start, seed 42). The rows above it
are still the 2026-09-18 replay, which waits out the boration hold: on the typical route the dump walk begins at **0.98 plant-h**.

| Milestone | Plant time | Notes |
|-----------|-----------|--------|
| Start, Mode 3, Hot Standby | 0 | **547.1 °F (286.2 °C)**, **2235 psi (15.41 MPa)**, **718.9 ppm**, ρ = **−1139 pcm**, steam header on the **1020 psi (7.03 MPa)** anchor |
| Boration to the cold-shutdown boron complete, **920 ppm** | **~1.11 plant-h** | 3.0 ppm/min, 67 plant-minutes; ρ = **−3414 pcm**. **Cooling does not start until this is done** |
| SI blocked, both low-pressure reactor trips blocked | **~1.50 plant-h** | Inside **P-11**, which the plant reaches at **1.45 plant-h** / 1972 psi (13.60 MPa); Tavg still 547 °F |
| Dump-SP walk begins — Tavg starts down | **~1.51 plant-h** | *Replay of 2026-09-18:* four legs, **1020 → 641 → 400 → 241 → 120 psi**, walk to **4.17 plant-h**. **Since 2026-09-28 it is ONE entry of 120 psi, paced by the controller at 60 °F/hr (33.3 °C/hr)** — measured on the typical route, that walk alone takes **202.7 plant-minutes** (3.4 plant-h), and the rows below are measured with it |
| **Mode 4 entry** (350 °F (176.7 °C)) | **~4.29 plant-h** | 1919 psi (13.23 MPa), ρ = **−2528 pcm** |
| Heaters off, spray to MANUAL 50 % | ~4.38 plant-h | The Pressure SP box is already on its **1700 psi (11.72 MPa)** floor; spray is the only pressure control left |
| Isolate accumulators — window **8.0 plant-minutes** wide | **~4.39 – 4.53 plant-h** | Opens when the **1600 psig** valve-power lock clears (1615 psi / 11.133 MPa) at 4.39, shuts before the **665 psi (4.585 MPa)** cover gas at 4.53; Tavg 341.6 °F (172.0 °C), SIT inventory still 100 % |
| RHR permissive reached, **440 psi (3.03 MPa)** | **~4.59 plant-h** | Tavg **341.9 °F (172.2 °C)** — close to the commercial ~350 °F / ~350 psig practice in the NOTE above |
| RHR aligned at 7 % HX split, RCPs secured | **~4.61 plant-h** | RHR carries the heat from here; the split then goes 7 → 11 → 14 %, steered by COOLDOWN RATE |
| Cold end, **Mode 5** (199.4 °F (93 °C)) | **~6.65 plant-h** | **376 psi (2.59 MPa)**, because the spray is shut on the way down (step 6b); boron **937.6 ppm**, ρ = **−1667 pcm**, accumulators **100 % full and isolated**, RHR on, RCPs off, shutdown bank out at 627/627 and the control bank in at 0. Split 14 % |
| Walkthrough ends | **~6.80 plant-h** | 190.3 °F (87.9 °C), 374 psi (2.58 MPa); the `cold_shutdown` preset stands at 363 psi (2.50 MPa) with its heaters in MANUAL at 8.9 % |

Measured rate, over 60-second windows binned by quarter plant-hour:
**−67 to −87 °F/hr (−37 to −48 °C/hr)** through the secondary-led legs,
with a worst single minute of **−107.5 °F/hr (−59.7 °C/hr)**; and
**−42 to −114 °F/hr (−23 to −64 °C/hr)** on the RHR leg,
with a worst single minute of **−142.8 °F/hr (−79.3 °C/hr)** in the first minute after the pumps are secured and the split raised to 11 % (RHR leg at a fixed 11 %, 2026-12-21). End to end, 547.2 °F to
199.4 °F in 5.55 plant-hours is **−62.7 °F/hr (−34.8 °C/hr)** average. Between the two there is a
**deliberate plateau** — Tavg holds at ~341.6 °F (172.0 °C) from 4.38 to 4.61 plant-h while the
pressure walk, the accumulator isolation and the RHR alignment happen with the secondary already
stalled at its own saturation. **The limit is graded on the hour, as the source states it** (2026-12-14, #882): the
change in Tavg over any one hour (NUREG-1431 Rev 4 Bases SR 3.4.3.1, *"temperature rate of change limits are specified in
hourly increments"*), so the one-minute figures above are not the measure. Worst hour on the walkthrough, measured on true
Tavg: **85.8 °F (47.7 °C)** on the player's route, in the RHR leg — about
14 °F (7.8 °C) inside the 100 °F/hr limit. The walkthrough's guard is now that hour: a fall of more than 100 °F (55.6 °C)
in any hour fails it. It used to be a reading of **−1080 °F/hr (−600 °C/hr)**, ten times the limit, set past the
one-minute dip of securing the pumps; doubling the steam dump's ramp to 120 °F/hr passed that guard and fails this one.
Other ways to lose control of this evolution: if the
accumulators are left open through 665 psi (4.585 MPa) they dump; if SI is left armed the
pressurizer goes solid and trips the plant; if either reactor trip is left unblocked you scram
in the first leg.

### Outcome
**Mode 5, Cold Shutdown** — cold, depressurized, RHR in service. Accumulators remain isolated until **PWR-N01** re-aligns on the next heatup.

---

## 3.0 Quick reference — Mode 1 full-power band (HFP)

| Parameter | Approx. normal |
|-----------|----------------|
| Power | 100 % |
| Electrical | **≈ 100 MWe** |
| Primary pressure | **2235 psi (15.41 MPa)** |
| Tavg | ≈ 547.0 – 580.1 °F (286.1 – 304.5 °C) (no-load → full-power program, 2026-09-11) |
| PZR level | ~61.5 % |
| SG level | ~65 % |
| Subcooling | ~73.8 °F (41 °C) |
| Control bank | **~96.7 % withdrawn (606 of 627 steps)** — the sourced full-power position, **09** §11.0 |

---

## 4.0 Related documents

- **05** Mode Transition Procedures — master paths T20 / T21 / T03  
- **03** Controls and Indications  
- **06** Alarm Response Procedures  
- **07** Abnormal and Emergency Operating Procedures  
- **09** Setpoints, Limits, and Normal Values  
- **12** Simulation Physics & Model Scope  

## 5.0 References

| Topic | Reference |
|-------|-----------|
| Commercial heatup subcritical; Mode 5→4→3 then Mode 3→ power | Westinghouse Technology Manual heatup outline (NRC ADAMS **ML023040286**) |
| Accumulator OPERABLE / isolate on cooldown | NUREG-1431 Rev 4.0 **LCO 3.5.1**, **SR 3.4.12.3** |
| RHR placement near intermediate T/P on cooldown | Commercial SOP practice (e.g. plant procedures of the form in NRC ADAMS **ML13310A240**) |
| Critical boron, ECC, and 1/M practice values | **09 §7.5** |
| Heatup / cooldown plant-time milestones | **PWR-N01** and **PWR-N15** expected performance — both MEASURED full stack, conditions stamped with the table, re-measured on the shipped plant 2026-09-18 by replaying each walkthrough end to end. **The plant-times in those tables are one replay's, not a guarantee** — a different pace moves every row, and `run_procedures_stack` skips pwr2 entirely. Treat them as a dated transcription, not a gate |
| RCS heatup / cooldown-rate limit | **SOURCED — 100 °F/hr.** *"Do not exceed a heatup rate of 100 °F/hr in the pressurizer or 100 °F/hr in the RCS"* (Westinghouse Technology Systems Manual App 19-1, NRC ADAMS **ML11223A342**), and WTSM §3.2 Table 3.2-10 lists the RCS design cycles as *"Heatup at <100 °F/hr — 200; Cooldown at <100 °F/hr — 200"* (**ML11223A213**). Tech Spec basis: NUREG-1431 **LCO 3.4.3**. **The limit is an hourly one** — NUREG-1431 Rev 4 Bases SR 3.4.3.1 (**ML12100A228**): *"temperature rate of change limits are specified in hourly increments"* — so the measure is the change over any one hour, not a one-minute reading (Ginna's own wording sits in its PTLR, which is not in the corpus). The "about 50 °F/hr" in WTSM §19.2 is **not** an administrative target, as this row said until 2026-12-14: it is what four reactor coolant pumps do to the reference four-loop plant (*"With all four RCPs operating and the RHR system secured, the reactor coolant begins to heat up at a rate of approximately 50°F per hour"*). The same section names what ends a real heatup — *"The primary plant heatup is terminated by automatic actuation of the steam dumps (in steam pressure control) when the pressure inside the steam header pressure reaches 1092 psig"* — and App 19-1 step 7 holds the cold plant with the RHR heat exchangers (*"Maintain the RCS temperature < 160°F by adjusting flow through the RHR heat exchangers"*). No source in the corpus names a rate lever for the climb in between. This table said **"UNVERIFIED — no source found"** until 2026-08-12, four months after the number, the sources and the ruling had all landed in the engine and on the board — the board's Heatup Rate tile has annunciated at ±100 °F/hr. The **90 °F/hr (50 °C/hr)** used throughout PWR-N15 is this plant's programmed rate and sits inside the limit; that part was always true. |
| Shutdown-bank withdrawal is an operator evolution, not an initial condition | *"The shutdown banks are always in the fully withdrawn position during power operations and are moved into this position at a fixed speed in manual bank control prior to criticality"* — WTSM §8.1.1, NRC ADAMS **ML11223A252**. Verified on the Mode 5 → 4 leg (App 19-1 A.12) and required complete within 15 minutes of control-bank withdrawal (App 19-1 C.7), **ML11223A342**. Implemented as **PWR-N01 step 2a** 2026-08-12. |
