# 12 — Simulation Physics & Model Scope

**Document:** PWR-SP-12  
**Plant:** **SLS-100** (Single Loop Simulated, ≈ 100 MWe / ≈ 300 MWt)  
**Revision:** 39  

---

## 1.0 Purpose

This document states **what the simulator actually computes**, what it deliberately simplifies, and what it does not model at all. It is the honest-scope chapter of the manual set.

It exists because every other document in this set describes the plant as though it were real. That is the right way to learn to operate it — but an operator who trusts a trainer needs to know where the trainer stops being a plant. Three questions are answered here:

1. **What is modeled, and how?** (§3–§10)
2. **Where is the model simple, and does that simplicity change what I should do?** (§12)
3. **What is missing entirely, so that an indication I expect will never appear?** (§13)

**This chapter is descriptive, not procedural.** Nothing here is a required action. It is written for the operator who wants to know why the plant behaves as it does, and for the instructor who has to answer "would a real plant do that?"

> **NOTE — the golden rule of this document.** Where the model understates reality, this chapter says so plainly. Where the model is *right in mechanism but approximate in magnitude*, it says that too. Those are different claims and they are kept apart.

---

## 2.0 What kind of model this is

The SLS-100 is a **lumped-parameter, real-time behavioural model**. It is not a full-scope replica of a licensed reactor, and it is not a computational-fluid or nodal-thermal-hydraulic code.

| Property | This simulator |
|---|---|
| Spatial resolution | **Coarse.** One reactor, one coolant loop, one steam generator, one turbine. The loop is nine volumes in a ring plus the vessel heads (§5.2); inside each volume everything is one mixed value. |
| Neutronics | **Point kinetics**, six delayed-neutron groups |
| Thermal-hydraulics | Coupled volumes and heat masses (fuel, cladding, coolant, metal walls, steam generator) with heat-transfer coefficients, some of them fitted |
| Fluid properties | **Fitted curves** for water and steam, not printed steam tables (§5.1) |
| Integration | Fixed step. The neutron kinetics and the fuel are solved exactly over each step, and the primary pressure by iteration; the rest steps forward in time |
| Time step | **0.02 s of simulated time**, always |
| Determinism | **Fully deterministic**, including instrument noise (seeded PRNG) |
| Runs in | Vanilla JavaScript in the browser — no server, no downloads |

### 2.1 Fixed time step, and what time acceleration really does

On the **PLAY** tier (1× to 60×) the engine is stepped at **0.02 s and only 0.02 s**. Time acceleration does **not** hand the engine a bigger `dt` — it runs **more 0.02 s steps per wall-clock second**. Every plant behaviour is therefore identical at 1× and at 60×; only the wall-clock pacing changes.

The **WARP** tier (600× and 3600×) is the one declared exception: the **same physics stepped at 0.5 s**. It exists for the evolutions whose clock is hours — xenon, decay heat, boron, a heatup — and it is bounded by measurement. Over a sim hour in five regimes (steady full power; a scram then decay heat and xenon; hot zero power; hot shutdown; cold shutdown) every channel stays inside its own instrument noise of the 0.02 s plant: worst **5 psi (0.034 MPa)** of pressure, **0.07 °F (0.04 °C)** of Tavg, **0.3 %** of pressurizer level, **0.0003 %** of xenon. It works because the kinetics is solved exactly (a matrix exponential, not Euler), the fuel and the instrument lags are analytic, xenon's fastest constant is 4 × 10⁻⁵ /s, and the loop sub-steps itself to its own Courant limit. It stops working between 0.5 s and 1.0 s — at a 1.0 s step the quiet plant trips itself at 18 minutes — which is why WARP refuses a plant in a transient and lets go the moment one begins (see **02** §4.1).

This matters in two places an operator can feel:

- **Instrument lag is in simulated time.** A 4-second Tavg lag is 4 simulated seconds at any acceleration, so at 60× it passes in about 1/15 of a wall-clock second. Fast-forwarding does not make the board more truthful; it makes the lie go by faster.
- **You can outrun your own reactions, not the physics.** Acceleration does not destabilise the model. It removes your thinking time.

### 2.2 Explicit coupling — everything is one step behind

Systems are stepped **in a fixed order** (§3), and where two systems feed each other, the second one reads the **previous step's** value. One step is 0.02 s, so this is invisible in normal operation. It is a real (if tiny) property of the plant you are operating.

The same principle is used deliberately in a much more visible way: **in-plant automatic regulators sense through their instruments, not through truth** (§10.4). The AFW level-hold valve, the CVCS charging servo and the steam-dump temperature program all read the *previous step's indication*. A failed level transmitter therefore fools the automatic controller exactly as it fools you.

### 2.3 Determinism

The same starting state plus the same commands always produces the same run — including the gauge jitter, which comes from a seeded pseudo-random generator whose state is part of every save. A rewind or a reload resumes the *same* run, not a similar one.

> **CAUTION.** Because instrument noise is one continuous stream shared by every gauge, the model is sensitive to *how many* random numbers are drawn per step, not just how large they are. This is a modelling constraint, not an operating one — but it is why gauge behaviour is reproducible to the digit.

---

## 3.0 The computation order

One 0.02 s step, **top to bottom in the order shown**. Understanding this order explains most "why did that happen before this?" questions.

The secondary side goes **first** and the reactor coolant loop comes late, so the loop is solved with this step's steam generator and core heat. Loop temperatures, pressure, mass and boiling are **one solve** (step 13), not separate steps.

| # | Step | Notes |
|---|---|---|
| 1 | Rod motion | Positions move *before* reactivity is read |
| 2 | Main steam isolation valve, governor valves | How much steam the turbine is admitted |
| 3 | Condenser | Vacuum, and whether the condenser can take steam |
| 4 | Steam dump controller, then the relief valves | Dump valves, atmospheric dump valve, steam generator safeties |
| 5 | Main feedwater, auxiliary feedwater | |
| 6 | Steam generator | Heat taken from the coolant, steam pressure, level |
| 7 | Hotwell, then turbine | Electrical output |
| 8 | Charging, letdown and boron; safety injection | |
| 9 | Break flow, when there is a break | |
| 10 | **Reactor** | Reactivity → neutron power → xenon and decay heat → fuel and cladding temperature |
| 11 | Core damage and cladding oxidation | |
| 12 | Residual heat removal | |
| 13 | **Reactor coolant loop** | Pump flow, temperatures, pressure, mass and boiling, solved together |
| 14 | Pressurizer | Heaters, spray, relief valve, safeties, level |
| 15 | Protection | Trips and safety actuations, read from the instruments |
| 16 | Relief tank, then containment | |
| 17 | **Instruments** | last: every gauge reads the state just computed |

Instruments are updated **last**, from the state the step just produced, and then lagged. Nothing in the plant reads an instrument value computed in the same step.

---

## 4.0 Neutronics

### 4.1 Point kinetics

Standard point-kinetics equations with **six delayed-neutron groups** (U-235 data, fixed):

| Parameter | Value |
|---|---|
| β (total delayed fraction) | **0.006502** |
| Λ (prompt generation time) | **2.0 × 10⁻⁵ s** |
| Delayed groups | 6, λ from 0.0124 to 3.01 s⁻¹ |

Λ is the **physical** prompt generation time. An earlier engine carried 0.01 s — 500 times that — because its explicit integrator was only stable with it; the equations here are integrated in closed form instead (a matrix exponential each step), so the real value is used. It matters to more than the prompt response: the subcritical source level below scales with Λ.

There is **no spatial flux shape**. The whole core is one point. This is the single largest simplification in the model, and its consequences are stated in §12.1.

### 4.2 The neutron source

A small constant source term is present at all times, representing the startup sources every real core carries. It is what gives a subcritical core its **1/M behaviour**: at equilibrium, power sits at `source · Λ / (−ρ)`, so power and startup rate respond visibly to every rod step during the approach to criticality instead of the core sitting dark until it is too late. It is also why a tripped reactor levels off at a low, steady indication instead of falling for ever.

| Parameter | Value |
|---|---|
| Source (fraction of rated power per second) | **1.0988 × 10⁻⁶** |
| …derived from an installed source strength of | 5 × 10⁸ neutrons/s |
| …over this plant's rated neutron population | 4.55 × 10¹⁴ neutrons |

The source strength itself is the one **unverified** figure in the block: no reference in the source set gives an assembly total for a startup source, so it is chosen to place the shutdown indication where the plant's own instrument setpoints say it belongs — the intermediate range reads under the **P-6** permissive at Hot Standby and crosses it partway up the control bank.

This is a real feature of real startup instrumentation, and it is why the 1/M plot in this trainer works.

### 4.3 The reactivity balance

Net reactivity is the sum of seven terms:

| Term | Coefficient | In operator units |
|---|---|---|
| Core excess | `rho_excess` = 0.087544 | +8754 pcm, held down by boron/rods/xenon |
| Control + shutdown rods | worth 0.04068 / 0.03676 | 4068 / 3676 pcm (all RCCAs **7744 pcm**) |
| **Doppler** (fuel temperature) | A · ln(T / T_ref), T absolute; A = −0.0186 | **−1.83 pcm/°F** of fuel at hot zero power, **−1.08** at the full-power reference, **−3.2** at 122 °F (50 °C) |
| **Moderator** (density-shaped) | see §4.3.1 | **−1 pcm/°F cold → −3 pcm/°F hot** at operating boron |
| Boron (direct term) | 1.0 × 10⁻⁴ per ppm | ≈ **−10 pcm/ppm**, plus the density coupling below |
| Steam in the core | lost water density, less the boron lost with it | zero until the core boils, then negative at the boron used at power |
| Xenon | worth 0.025 | 2500 pcm at equilibrium |

**The Doppler term is logarithmic in absolute fuel temperature** (since 2026-11-18, #768), so
its coefficient, A / T, weakens as the fuel heats. A is fixed by the two points the earlier
linear term ran through, hot zero power (557.0 °F (291.67 °C) fuel) and the full-power reference
(1263.6 °F (684.2 °C) fuel): the defect between them is unchanged, and the old
**−2.5 × 10⁻⁵ K⁻¹** (**−1.39 pcm/°F**) survives only as the average slope between those two
points. The anchor plant's Doppler temperature coefficient spans **−0.91 to −2.90 pcm/°F**
(Ginna UFSAR Table 15.0-5), and ours sits inside it at operating temperatures. **The cold value
(−3.2 pcm/°F at 122 °F (50 °C)) is outside that range and is our extrapolation, not a sourced
figure**: Ginna's table covers operating states only. **So is the hot side**: above the full-power
reference the coefficient keeps falling (**−0.34 pcm/°F** at 5072 °F (2800 °C) fuel), so a power
excursion that heats the fuel far past operating temperature, such as a failure to scram, meets
weaker Doppler feedback than the earlier linear term gave: about **−2170 pcm** from the reference
at 5072 °F, against **−5290** on the linear term. The 1/T law is chosen because it gives
the shape of Ginna's power coefficient (weaker at high power); the law itself has no light-water
reactor source here, so the coefficient stays an open item.

The Doppler term is **referenced to the settled full-power condition**, so it is exactly
zero there and acts purely as a stabilising perturbation on a transient. That is a modelling
convenience, not a claim that a real core has zero defect at power. The moderator term shares
the same reference.

**Every number in this table is either sourced to a real-plant document or solved from one, and
an automatic test pins the sourced ones.** The rod worths are the measured values in
WTSM 2.2 *Reactivity Balance Calculations* (ML11216A051) Table 2.2-1 for a real Westinghouse
4-loop — all control banks 4068 pcm, all shutdown banks 3676 pcm, all RCCAs 7744 pcm.
`rho_excess` has no direct observable, so it is **solved** rather than tuned: it is whatever
makes hot-zero-power all-rods-out critical boron come out at **975 ppm**, the figure measured in
the BEAVRS / Watts Bar Unit 1 Cycle 1 hot-zero-power physics tests.

> **DECLARED DEPARTURE — boron at power reads low against a real plant.** This plant runs
> **613 ppm** at full power. A real Westinghouse 4-loop at 100 EFPD runs **750 ppm** (the
> worked exercise in WTSM 2.2, ML11216A051). The difference is not an error and it is not
> hidden: our figure is *derived*, not fitted. Walk it from the one measured anchor — hot
> zero power, all rods out, **975 ppm** — and the terms are Doppler −1034 pcm, moderator −18,
> control bank at its 97 % position −88, and equilibrium xenon −2500. That is −3640 pcm, or
> 364 ppm at 10 pcm/ppm. 975 − 364 = 611, against the 613 ppm the plant runs at.
> An automatic test checks this derivation.
>
> **Most of the gap is xenon.** Our equilibrium xenon worth is 2500 pcm, which is 250 ppm of
> boron on its own, and it is a `[tune]` value rather than a measurement. The rest is that
> the 975 ppm anchor is beginning-of-life with no xenon while the 750 ppm comparable is
> 100 effective full-power days in — different burnup, so not the same quantity. Pinning
> boron at power would need a *measured* hot-full-power anchor; the BEAVRS benchmark
> publishes its HFP critical boron only as a figure, so we do not have one.

### 4.3.1 The moderator coefficient is not a constant

Moderator reactivity tracks moderator **density**, not temperature:

> ρ_mod(T, B) = `mod_coeff` · (1 − B / 986) · ( d(T) − d(T_ref) )

where *d* is the density of the water, from the property curves of §5.1. The straight line in boron
stops at 975 ppm, the highest measured point behind it; above that it bends and levels off.
The moderator temperature coefficient is the slope of that, so it **steepens on its own as the
plant heats** — because the density derivative does — and **weakens as boron rises**, because
boric acid expanding out of the core is a positive contribution that partly cancels the
moderator loss. Both behaviours are sourced to WTSM 2.1 *Reactor Physics Review* (ML11223A207)
§2.1.6.2 and Figure 2.1-8, which states that at 500 °F unborated water gives −17 pcm/°F, that
500 ppm gives −8 pcm/°F at the same temperature, and that above roughly **1400 ppm the
coefficient goes positive**.

**On this plant it reaches zero at about 986 ppm when hot, and is positive above that**: about
+2.3 pcm/°F at 1100 ppm and 566.6 °F (297 °C), levelling off near +3.4 at operating temperature. A critical core at no-load temperature
stays on the negative side, because it goes critical at 977 ppm or less (below). At the startup's
920 ppm the coefficient is −2.5 pcm/°F at 547 °F (286.1 °C) and −2.8 at 566.6 °F.

| Tavg | 0 ppm | 900 ppm |
|---|---|---|
| 122 °F (50 °C) | −1.4 pcm/°F | −1.4 pcm/°F |
| 350 °F (176.7 °C) | −3.6 pcm/°F | −3.1 pcm/°F |
| 566.6 °F (297 °C) | −41.4 pcm/°F | −3.6 pcm/°F |

**Colder than 547 °F (286.1 °C) the curve above is not extrapolated** (since 2026-12-10, #868). The
three measured points behind it are all at 557 °F (291.7 °C); carried cold, they made boron worth
21 pcm/ppm at 122 °F (50 °C), against the anchor plant's 11.1 (Ginna UFSAR §15.4.4.4.8.1,
ML20339A101). Below no-load temperature the boron half now levels off by about 450 °F (232.2 °C),
and well below that the coefficient hardly depends on boron: about −1.4 pcm/°F at 122 °F (50 °C).

**What that costs.** Between 547 and about 480 °F (286.1 and 248.9 °C), near 920 ppm, the coefficient
gets stronger as the plant cools: −2.5 pcm/°F at 547 °F, −3.9 at 480 °F (248.9 °C). A real plant's
gets weaker. So a fast cooldown at low power adds more reactivity here than it should: with the steam
dumps and the atmospheric valves held open from 9.6 % power, this plant settles near 33 %.

**Two consequences fall out of the model rather than being tuned in.** Differential boron worth
is **larger cold** — about 13 pcm/ppm at 122 °F against 10 pcm/ppm at power — because denser water
carries more boron atoms per unit volume. And **critical boron falls only gently** across a
heatup: 829 ppm cold to 620 ppm hot with the control bank inserted, 1171 ppm to 977 ppm all-rods
out. That is why boron is held roughly constant through a heatup and the dilution is done hot,
which is what a real startup does.

Before this was corrected, a single constant of −11.1 pcm/°F was applied from 122 °F to 579 °F.
It integrated to a **−4944 pcm** moderator defect over the heatup — 494 ppm of dilution to buy
back, a third of it charged below 274 °F — and it collapsed critical boron from 819 ppm cold to
263 ppm hot. The practical consequence, and how it was found: **600 ppm, a value that looks safe
next to the hot end, was critical at 274 °F (134.4 °C)**, and diluting toward it in a Mode 5 →
Mode 1 run took the reactor critical cold. The backstop there is the
**source-range high-flux trip**, 1e5 counts per second (**09** §2.0). The annunciators come first: with the control bank in,
**HI FLUX AT SHUTDOWN** at ten times the settled count rate (**06** PWR-A46); then **SUR HI** at
1 DPM and **SR HI FLUX** at 5e4 cps.

**Rod worth follows an S-curve** — least effective near fully in or fully out, most effective mid-core — with the peak deliberately flattened to about 90 % of the textbook curve. The reason is a teaching one: the single lumped bank carries the **full control worth that a real plant spreads over four banks**, so an unflattened curve made one step near the critical band worth far more than a real bank-D step.

**Boron reaches the core through the makeup path, not the instant you ask for it**. A boration goes to the charging pump suction and a dilution goes to the volume control tank (VCT) first — the real routing (WTSM §4.1.3.2, ML11223A214; a dilution's water must *"drain from the top of the VCT to the charging pump suction before it is pumped into the RCS"*). Both are modelled as mixing holdups that drain at the charging-pump flow: the charging line is about **1 plant-minute** at the normal lineup, the VCT about **9**. Measured on the full stack: a **+10 ppm** boration at full power moves the loop **+0.1 ppm** in the first 20 s (it was +1.0 before this change) and reaches the target about **8 minutes** after it starts; a **−20 ppm** dilution in Mode 3, Hot Standby moves the loop **0.1 ppm** in its first 2 minutes (it was 3.9), and the loop keeps diluting for about **half an hour after the blender stops**, because what is already in the VCT still has to come through. The dose is conserved — the loop ends at the target — and with the charging pump stopped the dose waits in the pipe. The VCT's liquid volume and the charging line's volume are **not sourced** (`[tune]`, marked UNVERIFIED); inside the loop the boron is mixed at once, by ruling.

> **NOTE.** Reactivity in pcm and startup rate in DPM are available as **indications** — a reactivity computer and rate meters; the board draws only startup rate (DPM), as on a Westinghouse board, and the engine's computed reactor period in seconds is not displayed (owner, 2026-12-09, "Remove PERIOD (Recommended)"). None of them feeds a protection trip. Real PWRs have no direct reactivity gauge; these are engineering tools, and the model says so.

### 4.4 Startup rate and period are derived, not measured

The board shows startup rate only; the period below is an engine-internal diagnostic (`true_state.reactor_period_s`).

`SUR (dpm) = 26.06 · (Ṗ/P)` and `period (s) = P/Ṗ`, both computed from the **smoothed** power rate. They are well defined only above a very small power floor. The plant carries a *separate* startup-rate **instrument** — a lagged, noisy twin of that proxy, 2-second lag — and it is that instrument, not the proxy, that the **SUR HI** annunciator reads at **1 DPM**. **It feeds no interlock.** The retired engine blocked rod withdrawal on it at 1.5 DPM; this plant does not, and no document in the corpus describes a startup-rate rod stop. Measured on a runaway withdrawal from hot zero power (2026-09-18; full stack, normal drive speed **0.800 steps/s**, times relative to the start of withdrawal): SUR HI comes in at **267 s** — 1.66 s behind the true rate, which is the meter's own lag and nothing else — and withdrawal then continues uninterrupted to the intermediate-range flux rod stop at **338 s**.

### 4.5 Decay heat

A **six-term exponential** model with a production term, so decay heat **builds while the reactor runs** and persists after a scram. The six groups are a fit to the published decay-heat standard rather than chosen constants — see the note below on where the curve comes from:

<!-- check:decay-groups -->
| Group | Fraction of rated power at scram | Time constant |
|---|---|---|
| 1 | 0.0268 | 33 s |
| 2 | 0.0194 | 12.8 min |
| 3 | 0.0077 | 3.5 h |
| 4 | 0.0060 | 2.6 days |
| 5 | 0.0018 | 35 days |
| 6 | 0.00078 | 424 days |

A core that has been at power carries **≈ 6.2 %** decay heat at scram. A core that has just been started carries little — which is why a fresh startup and a post-trip plant behave completely differently with the same rod position.

> **Where this curve comes from.** The six groups are fitted to the published decay-heat
> standard — ANSI/ANS 5.1-1971 fission-product decay as tabulated by the NRC (ADAMS
> ML050910161 Table 8-3), plus actinide decay from ADAMS ML021720702 Table 2 — with the
> ×1.2 Appendix K margin **removed**, because that margin belongs to a licensing
> calculation and this is a simulator of a plant. From 1 second to
> 28 hours after shutdown the fit is within **7 %** of that curve for a core that has run without
> end. Real fuel runs for a few years and makes less. Against fuel that has run for 3.7 years, the
> model is up to **15 %** high in the first three days, and within **10 %** from 3 to 90 days. Do not
> use it past 90 days. Before 2026-12-26 there were four
> groups, and the heat was gone after a month. Before 2026-08-05 the model used two groups
> and ran as much as **2.4× high** through the ten-minute-to-half-hour band, which is
> where most casualties in this trainer play out — so post-trip timings here are
> noticeably longer than they used to be, and closer to a real plant's.

Total core heat is **prompt fission power plus the tracked decay inventory**, always. At any steady state that is exactly the neutron power. Through a fast runback it is not: the decay heat lags, so several percent of thermal output persists after the flux has gone. Measured after a scram from full power: 10.5 % of rated at 3 seconds (part of it is still fission), 4.4 % at 1 minute, 3.2 % at 3 minutes and 1.7 % at 30 minutes.

**The shutdown starting conditions** (*Mode 3, Hot Standby*, *Mode 5, Cold Shutdown* and the unlisted *Mode 4, Hot Shutdown*) share one history: a long run at full power, then 90 days shut down, the end of a long outage. That gives 0.077 % of rated decay heat, 230 kW, and no xenon. Ten days after shutdown the same plant would make three times as much, 0.22 %.

### 4.6 Xenon and iodine

A standard iodine → xenon chain with burnout, normalised to equilibrium xenon at full power. After a trip from settled full power it peaks at **about 190 % of equilibrium at 8.5 hours**, and is back at the equilibrium value at about 26 hours; the peak is set to the Westinghouse figures in NRC HRTD ML11216A094 (−2741 pcm at equilibrium, −5200 pcm at the peak). Total xenon inventory is modelled; **spatial xenon oscillation is not** (§13).

**At low power with rods in manual, xenon cools the plant (Rev 33, #884).** The startup hands over a xenon-free core at about 10 MWe. Leave it — rods and boron fixed, turbine load fixed — and xenon builds while the load holds power, so Tavg falls until the moderator and Doppler effects pay for the xenon. Measured on the full simulator: **550.3 °F at the start, 525.8 °F at 6 h, 442.3 °F (227.9 °C) at 24 h**, power 9.6 to 9.4 %, xenon 0 to 24 % of the full-power value; the reactivity books balance (xenon −598 pcm, moderator +396, Doppler +202). LO TAVG comes in about 4 to 5 hours in. A real operator withdraws rods or dilutes to hold Tavg on program.

### 4.7 Control rods

| Property | Value |
|---|---|
| Groups | **One control group, one shutdown group** |
| Travel | **627 steps** |
| Speeds | slow **8** steps/min · normal **48** · fast **72** — slow and fast sourced to WTSM 8.1's rod speed program (its minimum, and its mechanical maximum); normal unverified |
| Overrun on release | ~1 s of continued travel, then the latch catches |
| Scram insertion | control 2.5 s · shutdown 2.0 s, constant-rate (gravity) |
| Insertion limit | **power-dependent**: none below 5 % power, ramping to 70 % withdrawn at 100 % |

The fine 627-step drive exists so that one step in the critical band is worth **5.81 pcm (0.89 ¢)** at the 920 ppm startup's critical position (7.76 pcm at the 719 ppm one) — rather than the ~36 pcm lurch a coarse drive gave. The whole profile runs **4.15 to 8.82 pcm/step**, inside the sourced 4–12 band (NRC HRTD WAT 05, ML11216A094); the shape is the four-bank overlap program of WTSM 8.1 §8.1.5.4 collapsed onto one lumped bank.

The **rod insertion limit is a curve, not a floor**, because the limit exists to protect shutdown margin *at power*. During a startup the bank is deliberately deep and boron holds the margin, so a fixed floor would annunciate continuously through every ascent and mean nothing.

---

## 5.0 Core and coolant thermal model

### 5.1 Water and steam properties

Water and steam properties come from **one library of fitted curves** for temperature, enthalpy (heat content) and density. It covers liquid, steam and mixtures of the two, from deep condenser vacuum to above normal pressure. The reactor coolant loop, the pressurizer, the steam generator and the condenser all use it.

**Boiling, flashing and condensing follow from those properties.** The model works out how much heat and mass is in a volume, and the library says how much of it is steam and how much room it needs.

### 5.2 Nodes

| Node | What it represents |
|---|---|
| **Fuel** | Bulk (whole-core-average) fuel temperature; ≈ 700.2 °F (389 °C) above coolant at rated |
| **Exposed cladding** | Peak cladding temperature of the *uppermost, uncovered* fuel — see §5.5 |
| **Coolant** | Nine volumes in a ring (downcomer, lower plenum, core, upper plenum, hot leg, steam generator tubes, crossover leg, pump, cold leg) plus the vessel heads, each with its own temperature. Average coolant temperature (Tavg) is the mean of the hot and cold legs |
| **Secondary** | SG saturation temperature from secondary pressure |

**The water in the top of the reactor vessel** is a mix. With the coolant pump running, cold water enters from the downcomer, the gap between the vessel wall and the core where the cold water flows down, and hot water rises through the tubes that guide the control rods, so at full power it stands at about 601 °F (316.1 °C), most of the way from the cold leg to the hot leg. With the pump off it hardly mixes and cools slowly, about 20 °F (11.1 °C) an hour when the loop is about 80 °F (44.4 °C) colder. After a cooldown without the pump it can be more than 100 °F (55.6 °C) hotter than the loop. If you then lower the pressure, it boils, the steam pushes water into the pressurizer, and level rises while pressure falls. No gauge on the board reads it.

The hot leg runs hotter than the cold leg because the water picks up the core's heat on the way past: **59.4 °F (33 °C) at rated power and flow**, more when there is more heat or less flow. **The hot leg cannot pass saturation while it holds liquid.** Heat beyond that point boils water instead. The legs are real volumes, so a change at the core reaches them only as the water arrives: seconds at full flow, minutes at natural-circulation flow. After a scram the split takes tens of seconds to collapse, measured 50.4 °F (28 °C) at 3 seconds and 2.8 °F (1.5 °C) at 1 minute.

**"Total core heat" means fission PLUS the decay tail, and the distinction only shows after a trip.** The two are equal at steady power, so at power it makes no difference which you name. It makes all the difference afterwards: a scrammed core is still making **3.2 % of rated heat** three minutes later, and heat leaving through the legs requires a temperature rise across them. Measured on this plant at three minutes after a manual trip with the pumps running, the split is **2.2 °F (1.2 °C)** — small, positive, and shrinking with the decay tail; at thirty minutes it is **1.1 °F (0.6 °C)**. Lose the reactor coolant pumps and the same heat has to leave through far less flow, so the split **opens** to about **36 °F (20 °C)** at three minutes.

That is why *"is the hot leg above the cold leg?"* is a live question after a trip and not a formality: it is the operator's direct read on whether the core is still being cooled by flow.

### 5.3 Heat transfer, and the three ways it degrades

Two conditions weaken fuel-to-coolant heat transfer, and a third weakens coolant-to-steam-generator heat transfer:

| Degradation | Trigger | Effect |
|---|---|---|
| **Low flow or boiling** | Coolant flow falls, or steam forms in the core | The coefficient falls smoothly. Measured: 4.3 times lower at 16 % flow with the core boiling |
| **Core uncovery** | With the pump stopped, steam filling more than half of the core; with it running, the pumped froth drying out | The dry part of the rods loses its water cooling and heats up (§5.5) |
| **Steam generator tubes uncovering** | Wide-range level below about 30 % | Heat transfer falls in proportion to the water left, to zero when the generator is empty |

**Inventory alone does not decide core uncovery.** Measured from full power with the relief valve held open and safety injection stopped: with the pump running the core was still fully covered at **39 %** inventory, and the cladding was at 551 °F (288.3 °C). The pump was stopped at 40 minutes. The core began to uncover within five minutes, at 36 to 32 % inventory, and was 86 % uncovered five minutes after that. The cladding reached 2228 °F (1220 °C) at 60 minutes.

**This plant does not model departure from nucleate boiling (DNB).** In a real core, a rod that makes too much heat for the flow around it can be blanketed by steam and overheat. This plant has one average fuel rod and no heat-flux limit, so a loss of flow warms the cladding only a little: with the coolant pump tripped and the reactor failing to trip, it peaks at **708 °F (375.6 °C)**, up from **655 °F (346.1 °C)** at full power. Checked against published critical-heat-flux tables, the hottest rod of a core this lightly loaded would stay out of DNB in that accident too. The low-flow and overtemperature ΔT trips are here because real plants have them; on this plant you will not see the damage they prevent.

**The dry steam generator is the TMI mechanism.** Below about 30 % wide-range level the tubes start to uncover, and heat transfer falls in step with the water left. An empty generator removes nothing. Measured after a total loss of feed at full power, with auxiliary feedwater failed: the level passes 30 % at about 18 minutes, the generator still removes 6.4 MWt at 30 minutes, and it is empty by 40. Then the coolant heats up, by about 5.4 °F (3 °C) a minute at first, and the relief valve (PORV) opens. **Restoring auxiliary feed brings cooling back at once, but only as much as the new water can carry away**: restored at 60 minutes, it removed 6.9 MWt within 30 seconds and 7.9 MWt within 2 minutes, with the generator still almost empty.

### 5.4 What heats and cools the coolant node

| Term | Direction |
|---|---|
| Fuel → coolant | in |
| **RCP shaft work** (about 0.4 % of rated at full flow) | in |
| Coolant → steam generator | out |
| **RHR** heat exchanger, when aligned | out |
| **Emergency injection water**: pumped at 70 °F (21.1 °C), accumulators at 120 °F (48.9 °C) | out |
| **Water and steam leaving through a break or a relief valve** | out |

Two of these deserve comment.

**RCP heat is real and it matters at no load.** With the heat sink isolated, the pumps alone heat the plant. Their loss slightly speeds a post-trip cooldown. At power it leaves with the core heat through the steam generator, so the core makes about 1 MWt less than the generator carries.

**Break size decides how fast the plant cools.** Nothing special is modelled for breaks. Any opening, the relief valve included, carries water and its heat away, and what is left cools and boils as pressure falls. On a **small** break decay heat keeps up: Tavg stays high and holds pressure well above the accumulators, which is why TMI-2's operators had to depressurise *deliberately* to reach core-flood-tank pressure. On a **large** break the loss wins, and Tavg and pressure fall together through the emergency injection range.

### 5.5 The exposed-cladding hot node

The bulk fuel temperature averages the **whole** core. An average hides a core that is only *partly* uncovered, and at TMI-2 exactly that condition failed the cladding and melted part of the core. So the dry part of the rods is tracked on its own.

A separate temperature models the **peak cladding temperature of the exposed upper region**. It heats at the local decay-heat rate **plus the heat of zirconium oxidation** (below). With the loop stalled, the only coolant it has is the steam boiled off by the covered fuel below it, and it can lose no more heat than that steam can carry away. A stalled core uncovered end to end heats with no cooling at all, as the licensing analyses assume (*"the hot assembly experiences a near adiabatic heatup"*, Ginna UFSAR ch15).

**With the pumps running it is different.** The pumps sweep a froth through the core, and a rod stays wet until the flowing mixture dries out. The model puts dryout at a flowing quality of **0.5**, an unsourced value whose net direction is unknown. In terms of the core's own void that is 0.855 at 2235 psi (15.41 MPa), 0.953 at 1015 psi (7.0 MPa) and 0.994 at 145 psi (1.0 MPa). Past dryout the circulating steam still cools the dry length. Measured on the Three Mile Island start, with aux feed opened and injection stopped at 8 minutes and the pump never stopped: the core is fully dry from about 3 hours, yet the cladding is only 817 °F (436.1 °C) at 4 hours and 957 °F (513.9 °C) at 6, with no damage. The pump needs somewhere to put that heat. Measured from full power with all feed and aux feed lost and the pump left running, the fuel is damaged at about 3 h 36 min.

The record supports cooling by a pumped mixture: *"a mixture of steam and liquid water was pumped through the core, and that flow effectively cooled it"* (NUREG/CR-1250 Vol. II Pt 2, p. 506). That is before dryout, and its account of the later pump restart is qualified (*"limited success apparently because of low water inventories"*, p. 551). Cooling past dryout is this model's own physics, not a sourced result. Two real effects that would cool the rods more are left out: the droplets such a flow carries, and radiation to the vessel's structures. So an uncovered core heats somewhat faster here than a real one.

**Molten cladding leaves.** At the cladding's melt point, **3362 °F (1850 °C)**, the cladding stops heating, and what it would gain above that goes into the fuel it melts onto (GEND-061: *"Zircaloy melting and relocation to generally colder regions"*). The value is unverified: it lies inside the 3194.6–3590.6 °F (1757–1977 °C) range quoted below. The fuel is held in turn at its own melt point, and the heat made beyond that is kept as molten-debris heat. That heat leaves only while water is back in the core, and no faster than **1.0 MWt/m² over the core's cross-section** (about 0.96 MWt here), a declared bound because no source here gives a debris quench rate. There is no melt pool, crust or latent heat.

When water comes back up, the length it covers is quenched at once. The rest stays hot until the water reaches it. On the Three Mile Island start with injection restarted at 3 h 20 min, the core goes from about half uncovered to 3 % uncovered in 10 minutes.

#### Zirconium-steam oxidation — the second heat source

Above about **2012 °F (1100 °C)** the zirconium cladding burns in steam: `Zr + 2H₂O → ZrO₂ + 2H₂`. This is what carried the TMI-2 and Fukushima cores from *hot* to *melting* faster than decay heat alone can, and the hot node models it.

**Why it matters more than the extra degrees suggest: it reverses the direction of the escalation.** Decay heat *falls* with time, so a core heating on decay heat alone climbs more and more slowly. Oxidation heat *rises* with temperature — steeply. Near 2200 °F (1204.4 °C) the rate roughly **doubles every 120 °F (66.7 °C)**, so once oxidation makes more heat than decay does, the core supplies its own escalation and restoring decay-heat-level cooling is no longer enough to stop it.

How steeply it climbs, for the same oxide thickness:

| Peak cladding temperature | Oxidation heat, compared with 2192 °F (1200 °C) |
|---|---|
| 2192 °F (1200 °C) | 1× |
| 2372 °F (1300 °C) | 2.7× |
| 2732 °F (1500 °C) | 13.9× |

The reaction is **self-limiting as well as self-accelerating**: the oxide layer it forms is protective, so the rate falls as the layer thickens. The oxide never un-forms, so a node that is re-wetted and later uncovered again oxidises more slowly than it did the first time.

**It stops when the cladding melts.** At 3362 °F (1850 °C) the cladding relocates and its surface is gone, so the oxidation heat goes to zero and decay heat alone carries the fuel to its own melting point. (The real reaction does not stop so cleanly.)

Measured from full power, a full-size large break and a station blackout together (accumulators only, no pumped injection), two noise seeds, with the oxidation heat on and then switched off:

| | Oxidation heat on | Off |
|---|---|---|
| Cladding failure to cladding melt | about **7 min**, or **1.4 min** | 14 min |
| Cladding failure to fuel melt | **32 min** | 37 min |
| Each 360 °F (200 °C) from 1832 to 3272 °F (1000 to 1800 °C) | 132 / 59 / 20 / 6 s | 273 / 264 / 248 / 288 s |

With it each band is *quicker* than the last. Without it all four take about the same time.

The first row has two answers. On 11 of 12 rides (six noise seeds, blackout at the break or 2 seconds after it) the cladding peaked just below 3362 °F (1850 °C), eased back, and melted about seven minutes after it failed. On the other one it ran straight through its melting point. The fuel melted at about the same time either way.

> **NOTE — what this does not model.** The heat goes onto the peak node only, not the whole uncovered region. The **hydrogen** the reaction produces goes into the primary as gas (§12.4f) and reaches the containment building's combustible inventory only through the relief valves or a break (§12.4e — **this plant has no recombiners and no burn**, and nothing removes what accumulates), in exact proportion to the oxidation heat: the same reaction event yields 190 kJ and 2 mol of H₂ per mol of zirconium, so the two cannot disagree. Generation inherits this node's limits — it stops at the melt endpoint (real accidents make most of their hydrogen during melt progression; ours cannot) and is zero on a covered core. The reaction is **never steam-starved**, and that is not a shortcut: 10 CFR 50 Appendix K requires exactly that — *"The reaction shall be assumed not to be steam limited."*

#### Above about 3452 °F (1900 °C), "peak cladding temperature" stops meaning cladding

The trainer carries **two** endpoints — cladding failure at 2200 °F (1204.4 °C) and fuel melt at 5120.6 °F (2827 °C) — and only one marker in between: cladding melt at 3362 °F (1850 °C), where the zirconium reaction stops and nothing else changes. A real core has several distinct material events in that gap, and this model passes through all of them as a solid:

| Real event | Temperature |
|---|---|
| Control-rod silver-indium-cadmium molten | 1520.6 °F (827 °C) — *below our damage endpoint* |
| Control-rod failure and first relocation | 2240.6–2600.6 °F (1227–1427 °C) |
| **Zircaloy melts**, and molten Zircaloy dissolves UO₂ | 3194.6–3590.6 °F (1757–1977 °C) |
| UO₂ liquefied by that dissolution, below its own melting point | from 4580.6 °F (2527 °C) |
| Pure UO₂ melting point | 5120.6 °F (2827 °C) |

*(Source: OECD/NEA CSNI-R(2000)21 §2 — "UO2 fuel can be liquefied at temperatures well below (up to 300 K or even more) its melting point (3100 K) by dissolution in molten Zircaloy (melting point 2030 to 2250 K, depending upon oxygen content)".)*

Two consequences for reading the board. **The peak-cladding readout stops at 3362 °F (1850 °C)**, where the model holds molten cladding. Do not quote it as a cladding temperature at the top of its range. And **the melt endpoint is late**: it fires at the pure UO₂ melting point, where a real core liquefies several hundred degrees earlier by dissolution.

This is deliberate rather than overlooked. Everything above the cladding-failure endpoint is **after** the point where the trainer has anything left to teach: the core is lost. The simulation keeps running, but it follows the melting core only as far as §5.5 says. Staged degradation, relocation and blockage modelling belong with containment and source-term modelling (§13), not on their own.

Damage is judged at the hotter of the wet and dry parts of the rods, because damage is local before it is average:

| Endpoint | Threshold |
|---|---|
| Cladding failure (`fuel_damaged`) | **2200 °F (1204.4 °C)**, or 17 % of the cladding oxidized |
| Fuel melt (`melted`) | **5120.6 °F (2827 °C)** |

**The simulation does not stop at fuel damage.** The damage is recorded and never clears, and the plant keeps running, so you can still restore cooling. Containment pressure, temperature, sump and hydrogen exist (§12.4d, §12.4e); there is no source term and no release (§13).

---

### 5.6 The metal has heat capacity too

The ten volumes of the loop and vessel, and the pressurizer, each carry the **mass of their own metal wall**, at the temperature that metal is actually at — not at the temperature of the water inside it. The pipe walls, the reactor vessel shell and heads, the core barrel, the steam-generator tubes and the pump casing are all in the ledger.

**Measured on this plant: the metal is 43 484 kJ/K against the coolant's 93 855 kJ/K — 46 % as much heat capacity as the water it contains.** That is not a correction; it is a third of the system's total stored heat.

**What it changes for you.** Heat you take out of the coolant during a cooldown comes partly back out of the steel, so a cooldown takes **about 1.3 times longer** than the water alone would. Measured from Hot Standby with the atmospheric dump valve held 10 % open: Tavg reaches 515 °F (268.3 °C) in 21 minutes, against about 16 without the metal. A **scram is almost unaffected**: from full power Tavg falls 29.8 °F (16.6 °C) in the first 30 seconds, against 30.6 °F (17.0 °C) without it. The reason is the thing worth carrying: a wall gives up its heat only as fast as heat can *conduct out of it*. A steam-generator tube is 0.05 in (1.27 mm) thick and answers in seconds. The reactor vessel shell is **4.5 in (114 mm)** thick and its own diffusion time is around **21 minutes**, so a 30-second transient reaches only its inner face while a two-hour cooldown reaches all of it. **The thicker the metal, the slower it argues with you, and the longer it keeps arguing.**

This is also why the plant does not go cold when the pumps stop. The wall-side heat-transfer film falls with flow, but it has a **natural-circulation floor** rather than going to zero — which is exactly the condition under which stored wall heat matters most.

**Trust class, and one thing to know.** The pipe and tube masses are derived from sourced wall-thickness data and the plant's own geometry (the implied tube-bore volume reproduces the model's steam-generator node to **0.015 %**, and nothing was fitted to make that happen). The **reactor vessel and internals are DERIVED ESTIMATES** — the vessel from a standard pressure-vessel thickness formula, the internals and supports from a flat engineering estimate — and they are the largest single term, about a quarter of the metal. Treat the vessel number as *Indicative* (§14.0). **The fuel and cladding are not part of this** — they are modelled separately (§5.5) and counting them here would double them.

---

## 6.0 Primary system

### 6.1 One primary pressure

**The whole primary system has one pressure.** The pressurizer, both legs, the pump suction and the core all share it, and the one pressure gauge reads it. Measured at full power and full flow, all of them stand at 2237 psi (15.42 MPa).

**That is a simplification.** The pump raises pressure by about 84 psi (0.58 MPa) at rated flow, and the model uses that head to drive the flow. It does not show it as a difference between the cold leg, the hot leg and the pump suction. So safety injection, the accumulators, letdown and leaks all see the same pressure as the gauge.

The coolant is not treated as incompressible. Each volume's density comes from the property curves (§5.1), and any volume can boil.

### 6.2 Reactor coolant pumps

One pump, with real rotor inertia and no fixed time constants. After a trip it coasts down: measured from full power, about **65 %** flow at 8 seconds, **41 %** at 20 and **25 %** at 40. Started again at Hot Standby, it reaches 41 % flow in 5 seconds and full flow in about 15.

> **Natural circulation is modeled** (2026-08-04 — it was not before, and this paragraph used to warn that it was not). The steam generators sit above the core, so a hot/cold density difference drives flow once the RCPs stop — WTSM 3.2.6.3: *"The higher elevation of the steam generators relative to the reactor vessel produces a thermal driving head."* Buoyancy head scales with the loop ΔT and resistance with flow squared, and the core rise is itself heat/flow, so the two close to **flow ∝ the cube root of core heat**: measured **6.1 %** of rated flow at 2.5 % core heat (10 minutes after a pump trip), falling to about **5.4 %** at 1.7 % (30 minutes).
>
> **It needs a liquid-filled loop, and that is the important limit.** Circulation ramps to zero as the primary voids, because a voided loop has no continuous column to drive — which is why tripping the pumps into a voided loop at TMI-2 established nothing. It also does not survive losing the secondary heat sink: circulation *moves* heat to the steam generator, it does not remove it, so a loss of feed still ends in damage.
>
> **The magnitude is this plant's, not a published number.** The shape (cube root, decay heat only) is sourced; the scale is fitted — see §12.4.

**Cavitation is an indication only.** The running pump is shown as starting to cavitate when the water at its suction comes within 5.4 °F (3 °C) of boiling, and as fully cavitating when that margin reaches zero. On the board, white bubbles form at the center of its wheel and die out at the rim: one ring of them from about the start, two when the alarm is in, three when steam fills a fifth or more of the cold leg. At 90 % steam or more in the cold leg there is no water left to form bubbles in and the wheel shows none, though it still shakes and the alarm stays in. The casing round the wheel shows the steam share of the cold leg all the while: bubbles and pockets with flow, and with little flow a flat water surface with steam above it. The condensate pump shows the same bubbles once the hotwell falls below 5 %, more as the level drops. Its flow falls later, when the pump can no longer deliver what is asked of it: near 4 % level at full feed, near 1 % at 30 % feed. The **RCP CAVITATION** alarm comes in at half the margin where cavitation starts, 2.7 °F (1.5 °C). A stopped pump does not cavitate. **Cavitation takes no flow away and does the pump no harm here**, which is a simplification. Flow still falls as the loop fills with steam, because the pump is moving a lighter mixture. Measured with the relief valve held open: 88 % of rated at 4 minutes, 56 % at 20 and 21 % at 40.

### 6.3 Inventory

Inventory is the mass in the system as a percentage of its full-power mass
(`core_inventory_pct`). Cold water is denser, so a normal plant in *Mode 5, Cold Shutdown* reads
about 127 % at 122 °F (50 °C), and Hot Standby about 98 %. It has no ceiling.

**Every flow runs on one real scale.** Leaks, relief, emergency injection, accumulators, charging
and letdown all move real mass against the reactor coolant system's own inventory, so comparing
them with real-plant flows is legitimate.

The **charging and letdown ratings are not dialled in; they are derived** from the plant's
volume against Ginna's sourced rates, so they move when the geometry moves and there is no
second copy of them to drift. As built today:

<!-- check:flow-ratings -->
| | rating | basis |
|---|---|---|
| Reactor coolant system volume | **857.9 ft³ (6,418 gal / 24.29 m³)** | the component ledger, 9.2 % of it unattributed and declared |
| Charging, maximum | **26.3 gpm** | Ginna's 180 gpm scaled by the volume ratio 0.1462 |
| Charging, normal balance | **6.7 gpm** | Ginna's 46 gpm, same ratio |
| Seal injection | **5 gpm** | unscaled — a per-pump rating, and this plant has one pump |
| Letdown, normal (OPEN) | **11.7 gpm** | pressure-driven, see below |
| Auxiliary feedwater, both pumps | **86.2 gpm** | Ginna's 510 gpm scaled by power, 300/1,775 |

> The volume ratio counts the pressurizer on both sides. Ginna's own 5,123 ft³ excludes it
> (ML20339A101), so its 747 ft³ (Tech Spec Bases, ML20339A221) is added.

An uncompensated drain (OPEN, charging pump off) walks pressurizer level down about 10 points in
five minutes (61.6 % to 51.2 % from full power, measured 2026-12-14).

**Letdown is pressure-driven, not commanded.** The LETDOWN card is OPEN or SHUT; OPEN passes flow proportional to √(primary pressure − 300 psi (2.07 MPa) backpressure — the orifice discharges to the letdown heat exchanger and volume control tank, not to atmosphere). So letdown **tails off toward zero as the RCS depressurises on a cooldown** — it is not a constant you dial in.

**On shutdown cooling the orifices are not the letdown path at all.** With the residual heat removal (RHR) system in service, letdown runs through the **HCV-128 RHR-to-CVCS cross-connect**, which the model carries at the normal letdown magnitude — **11.7 gpm (0.74 kg/s)** — independently of the orifice lineup, so a **Mode 5, Cold Shutdown** plant with both orifices out is still letting down. Sourced: WTSM ch. 19 (ML11223A342), *"Coolant removal is accomplished by letdown, primarily from the residual heat removal system (RHR) … Letdown is via the RHR-to-CVCS cross-connect valve HCV-128"*, and *"While the plant is in this configuration, HCV-128 … is fully open … letdown flow via this piping is extremely low"*; NUREG-1431 Rev 4 Bases (ML12100A228), *"During LTOP MODES, the RHR System is operated for decay heat removal and low pressure letdown control."* The path closes with the RHR suction at **585 psig (4.03 MPa)** on a heatup, and the **17 %** low-level protective isolate stops it and the orifices together (**09** §3.0).

**Charging in AUTO holds programmed pressurizer level**, comparing the *indicated* level with a program worked out from the *indicated* Tavg through a 25-second lag (§7.3). The program is sourced from the Westinghouse Technology Systems Manual §10.3 (ML11223A290), which derives its 61.5 % full-power endpoint from coolant thermal expansion alone between no-load and full-power Tavg — but that derivation is only *part* of this plant's mechanism. Measured across a full Mode 5, Cold Shutdown to Mode 1, At Power heatup: thermal expansion supplies 491 of the 754 kg (1,082 of 1,662 lbm) the pressurizer must gain to reach the programmed 61.5 %, and charging supplies the remaining 263 kg (579 lbm) automatically. The cause is geometry: this plant's loop-to-pressurizer volume ratio (4.82) is smaller than the anchor plant's (6.86), so the same expansion fills proportionally less of a proportionally larger vessel. The program and the *indicated* level still track together — so a heat-up raises level and setpoint together, and thermal expansion still can never read as a leak — but the level program is not a pure thermal-expansion line on this plant; it is expansion plus automatic charging. A leak still makes itself up because it lowers the level; no leak detection is involved.

**On a heatup, level can run above the program for a few hours.** Once the cross-connect shuts at 585 psig (4.03 MPa), the orifices cannot let water down as fast as the heatup expands it. Measured on the walkthroughs at their typical pace: the heatup peaks at 34 %, 9 points above its 25 % program, and is back on program at the end. The cooldown runs about 3 points over and the shutdown about 1.

### 6.4 Emergency injection

**One merged HPI/LPI system on a dedicated ECCS pump train** (RWST-sourced — *not* the CVCS charging pump doing double duty). One command, one flag, a **two-segment pump curve**:

| Segment | Shutoff head | Character |
|---|---|---|
| High head | **1390 psi (9.58 MPa)** | Low flow, from **one high-head train**, this plant's own design, reaching its full **118 gpm** only below about **515 psi (3.55 MPa)** (power-scaled from the reference plant). That flow is what makes last-resort bleed and feed hold the core: at about 1010 psi (6.96 MPa) half of it would fall short of what the open relief valve passes, and the core would uncover (#140). **At the 2235 psi (15.41 MPa) operating point it delivers nothing at all** — its shutoff is 845 psi (5.83 MPa) below the plant it is meant to inject into, so a stuck-open PORV that holds pressure high keeps injection out. **On a cold-leg break all of its flow still reaches the core.** A real plant's large-break licensing analysis assumes one injection line spills out of the break; that is a licensing conservatism, not a plant behaviour, and this plant has one well-mixed cold leg, so it is not modelled. Measured from full power, a 10 % cold-leg break (0.31 in² (2 cm²)) with the pump tripped in the first minute uncovers the core at about 8 minutes, and cladding peaks near 1520 °F (826.7 °C) at about 30 minutes, without damage. With the pump left running the core stayed covered |
| Low head | **215 psi (1.48 MPa)** | High flow — **237 gpm** near atmospheric (Ginna's 1200 gpm, power-scaled); dominates in a large LOCA, and only there. Ginna's low-head pumps inject into the vessel's upper plenum; here they inject into the cold leg |

**Accumulators** are passive, borated, and **finite**. They discharge whenever their gas pressure is above the primary's, starting at **665 psi (4.585 MPa)** (the normal cover pressure, **650 psig** — WTSM T5.2-2; this manual set prints absolute), through a check valve in series with a motor-operated isolation valve. The gas pressure falls as the tank empties, so flow weakens and stops unless primary pressure keeps falling.

**All emergency injection water is borated to 2500 ppm** and mixes into the core concentration, so ECCS injection adds negative reactivity — the shutdown-margin role of borated safety injection. It is also cold, so it takes heat out of the coolant as it mixes (§5.4).

**RHR** takes suction from the **hot leg** through a valve on **two interlock setpoints**: it can only be opened below **440 psi (3.03 MPa)** — the sourced 425 psig — and **auto-closes** only once pressure climbs back above **600 psi (4.14 MPa)**, the sourced 585 psig. The ~200 psi (1.38 MPa) of deadband is prototypical (NUREG-0933 Issue 99: autoclose typically 600 psig against a block-open at 425 psig) and it is what stops the valve chattering on a plant hunting near the lower setpoint. It recirculates — hot leg → heat exchanger → cold leg — so it changes no inventory. Cooldown rate is throttled by the heat-exchanger flow split. It rejects to component cooling water at a fixed **95 °F (35 °C)**, which circulating-water temperature does not move (**03** §13.1).

**Shutdown cooling and low-head injection are the same pumps in two alignments, and you can only be in one.** The RHR pumps *are* the low-head half of the merged HPI/LPI system above. In the **injection** alignment they take suction from the refueling water tank and discharge to the cold legs, and their heat exchangers have **no cooling water** — WTSM 5.2 §5.2.4.5 (ML11223A220): *"Upon receipt of a safety injection actuation signal, the RHR pumps start and recirculate water through the **uncooled** RHR heat exchangers."* In the **shutdown-cooling** alignment they take hot-leg suction through valves 8701/8702 and their heat exchangers reject to circulating water. WTSM 5.1 §5.1.4.1 puts the two functions as *"independent of any engineered safety features function"*, and Ginna TS Bases B 3.5.3 has them actively interfering — being on shutdown cooling **degrades** the ECCS function. **So placing RHR in service is refused while safety injection is running**, and the board says why. Secure injection first. See §12.20 for what that refusal is and is not.

### 6.5 One void calculation, read in two places

| Void | Where it is read | What it tells you |
|---|---|---|
| `primary_void_fraction` | Hot leg | The loop is boiling, so pressurizer level no longer tracks inventory (§7.3) |
| `core_void_fraction` | Core | Weaker cooling of the fuel, and in the end uncovered rods (§5.3) |

Both are the same calculation: the share of that volume filled with steam, from its own heat content and the primary pressure. Neither has a calibration of its own.

---

## 7.0 Pressurizer

### 7.1 Pressure

Pressure comes out of a **two-region energy balance**, not an integrator with per-effect gains. The vessel carries a compressed-steam region over a stratified liquid: heater joules go into the bottom of the liquid, spray condenses into the steam space, the surge line exchanges mass and enthalpy with the hot leg, and pressure is whatever state that balance lands at — there is no pressure "gain" anywhere in it to tune. One calibrated constant governs the interface: a **30 s condensation/de-superheat time constant**, declared open and fitted to a single sourced case — Ginna UFSAR Table 15.2-1 Case 2's 5.4 s ride to the source's 2425 psi (16.72 MPa) trip, which the model runs in 5.9 s at τ = 30 s (§12.5).

Three behaviours are worth understanding at the board:

**A surge is a volume displacement, and the pressurizer does not know what caused it.** Coolant expanding or contracting with Tavg displaces liquid into or out of the pressurizer; so does gaining or losing RCS inventory, because a subcooled loop is incompressible everywhere else and the pressurizer is the only place with a free surface. Both drive the same term. What that means at the board: **a loss of inventory shows up on pressure and on subcooling margin, not only on pressurizer level** — and make-up or safety injection pushes all three back the other way. Until 2026-08-04 only the thermal driver was modelled, so a leak that emptied the pressurizer and scrammed the plant moved pressure 5 psi (0.034 MPa) and subcooling 0.2 °F (0.1 °C).

**Spray cannot take the plant far below saturation.** As pressure falls toward the boiling point of the hot leg the loop itself starts to boil, and the steam it makes holds pressure up. From there on, cooling the coolant lowers pressure and spray does not (§7.2). On a real cooldown the hot leg cools too, so spray keeps working.

**Full spray is 7.6 lbm/s (3.45 kg/s) at any pressure.** It stops working only when the pressurizer is full of water, because then there is no steam left to condense. It is small against a loss of the heat sink: measured with all feed lost, the spray stood at 19 to 21 % at 40 minutes, the pressurizer had filled by 50, and pressure went on up to the relief valve.

**A new pressure setpoint takes effect at once, up or down.** Raising pressure is slow because the heaters are small, 157.8 kW in all. Measured at full power with the setpoint raised from 2235 to 2400 psi (15.41 to 16.55 MPa): every heater was on within 10 seconds, and pressure climbed about **0.3 psi (2 kPa) a second**.

**The heaters sit low in the vessel and lose authority as the level falls past them.** The bank occupies a band from about **5 % to 15 % level**, and delivered heat scales with the fraction of that band under water — half covered, half the heat; below the bank, none. The elevation itself is sourced (the heaters are *"direct-immersion, tubular-sheath type … located in the lower portion of the pressurizer vessel"*); the two percentages are this plant's own estimate, derived from its vessel volume on a tall-and-slender shape, and are **unverified** — no reference in the source set gives a bundle length or a vessel height. What they *are* pinned to is an ordering: the band sits entirely below the 17 % heater cutoff, because that cutoff exists to de-energize the bank **before** it uncovers.

The band is therefore unreachable on a healthy plant, and that is the point of it. It becomes the only thing bounding the damage when **the level channel lies** — a stuck transmitter fools the cutoff exactly as it fools the operator, the bank stays energized in steam, and the heater indication keeps reading full because it reads electrical power. See `03_CONTROLS_AND_INDICATIONS.md` §5.2.

**Insurge water mixes into the rest of the pressurizer over about ten minutes, and the pressure sags while it does.** Water pushed in by a surge arrives at hot-leg temperature, well below the pressurizer's own, and settles at the bottom. It mixes upward into the saturated water over a time constant of **600 s** — a **declared simplification**: the real rate is not in any document this project has found. What the source does say is the consequence: *"over time the cooler water that has entered the pressurizer would cause a pressure reduction"* (WTSM 10.3, ML11223A290), which is why the backup heaters come on for a level above program. At the board: after a power climb the pressure drifts a little below the setpoint and the heaters work for several minutes to repay it; a load reduction that follows soon after sags less than it would with that cooler water still unmixed. MEASURED, the lower-power walkthrough after the raise-power walkthrough, rods at about 3 steps a plant-minute: PRIMARY PRESSURE floors **2140 to 2158 psi (14.75 to 14.88 MPa)** with the term, **1936 to 2001 psi (13.35 to 13.80 MPa)** without it.

**The pressurizer loses heat to the room, and its heaters pay for it (#855).** The steel loses heat through the insulation in proportion to how much hotter it is than the containment air: **16.7 kW at 2235 psi (15.41 MPa)** and about 9.8 kW at 363 psi (2.50 MPa), with the air at 125 °F (51.7 °C). A continuous bypass spray, the plant's share of the source's 1 gpm, takes about 1.5 kW more while the reactor coolant pumps run. Both are sourced as the reason the heaters never rest: *"During steady-state operations a small number of heaters are energized to make up for ambient heat losses"* (WTSM 3.2, ML11223A213). **The size is this plant's own and is UNVERIFIED:** the two together equal the proportional heaters' output on setpoint, 18.2 kW, so AUTO holds 2235 psi. MEASURED with the heaters OFF by hand at full power: pressure falls **110 psi (0.76 MPa) in the first hour** and 217 psi (1.50 MPa) in two. A real plant measured the same thing hot, with no load: Three Mile Island Unit 1, in 1981, with all heaters off, *"approximately 110 PSI / hour"* (ML20067D243). The matching case here, **Mode 3, Hot Standby**, falls about **150 psi (1.034 MPa)** an hour. A small vessel has more shell for each pound of water, so it should fall faster. That vessel is ten times larger and its loss was under 126 kW, which is 27 kW here by shell area and 12 kW by volume: the test supports the size but does not prove it. **Declared simplification:** the lost heat is not added to the containment air, whose fan coolers are assumed to carry it already.

**A cold bubble needs its heaters (#884, #865).** Every small charging trim pushes a little cold loop water in; the saturated water and the steel warm it, and the next outsurge carries that heat away, about 4 kW. So the **Mode 5, Cold Shutdown** start runs its heaters in MANUAL at **8.9 %**, 14.0 kW: the heat loss and those 4 kW. Left untouched for 24 hours on the full simulator, pressure goes from **362.6 psi (2.500 MPa) to 313.3 psi (2.160 MPa)**, about 2 psi (0.014 MPa) an hour. With the heaters OFF it falls **28 psi (0.19 MPa) in the first hour**. With a bubble, pressure *"is controlled ... by pressurizer heater and spray valve operation"* (WTSM 19, ML11223A342). The **Mode 4** preset (`hot_shutdown`, engine only) also cools slowly, about **0.75 °F (0.42 °C) an hour**, because it has no decay heat and the cold charging stream takes a little heat out. The pressurizer level controller's integral time is **60 s** (it was 15 s, which made charging swing fully off and on every 9 minutes with level 23–27 % whenever the loop ran colder than its program).

### 7.2 A boiling loop sets its own pressure

One pressure is solved each step, so that the water and steam in every volume fit the space they have. When the loop boils, steam forms or condenses until pressure matches the temperature of the hottest water. Nothing forces that result: it comes out of the water properties. Measured with the relief valve held open, pressure stayed between 1051 and 1027 psi (7.25 and 7.08 MPa) for 36 minutes while the plant lost 60 % of its inventory.

The consequence for the operator is the important part: **once the loop is boiling you depressurise by cooling, not by spraying.**

**A large break lets the steam leave, so pressure falls on toward the containment's.** That is the real shape of a blowdown: "the pressure has equalized with the pressure inside the containment. At this time the blowdown phase … has ended" (WTSM 5.0 §5.0.1.1). The break pushes against the live containment pressure, so the primary cannot blow down below it. Measured on a full-size cold-leg break from full power: with a station blackout, so no pumped injection, the primary and the containment meet at about **63 psi (0.434 MPa)** after about 10 minutes. With injection running, the primary is still about 15 psi (0.10 MPa) above the containment at 30 minutes.

### 7.3 Level is a liquid VOLUME, held on a charging programme

*(Figures in this section were measured on the full simulator.)*

**There is no level calibration on this plant.** The gauge reads `100 × V_liq / V_pzr` — the liquid
actually standing in the 147.5 ft³ (4.176 m³) vessel, over the vessel's volume. Level therefore
falls straight out of the two-region state §7.1 solves for pressure: each region's volume is its
mass over its density at the solved pressure, and the *slack* the regions no longer fill is the
surge. Nothing converts a temperature, a void fraction or a mass fraction into points of level
through a slope, because there is no slope to convert with — **the equation of state is the
calibration.** `pzr_mass_frac` survives as an indication (the vessel's share of total primary mass,
**0.1034** measured at full power), but here it is an *output* of that solve, never an input to it.

The lesson that carries over from the old mechanism unchanged: **level is a volume, and a volume is
not an inventory.** What changed is that it is now a volume by construction rather than by
calibration.

**The programme, and the ladder round it.** Charging holds level on a programme **linear in Tavg**,
from **25 %** at the no-load Tavg of 547.0 °F (286.11 °C) to **61.5 %** at this plant's full-power
Tavg of 580.1 °F (304.5 °C). The two percentages are sourced (Westinghouse Technology Systems
Manual §10.3, ML11223A290); the two temperatures are this plant's own. A proportional-plus-integral
controller compares the *indicated* level against that programme and varies charging demand —
letdown is a constant in the lineup the source describes, so inventory is trimmed by charging alone
(§6.3). The programme reference itself runs through a **25 s lag**: it stands for the thermal
expansion of the whole coolant mass, which cannot follow an RTD's noise, and without it the
charging controller chased instrument noise across a large part of its range at steady full power —
which is what *"charging in AUTO doesn't hold the pressurizer level"* looks like from the board.
(the pressurizer model records that trade and flags that its own figures were taken at
an older programme slope, so read them as the shape, not as this plant's current numbers.)

Measured at each end, from its own initial condition:

| initial condition | Tavg | programme | level |
|---|---|---|---|
| `hot_full_power`, 100 MWe | 580.3 °F (304.6 °C) | 61.50 % | **61.5 %** |
| `low_power`, 10 MWe | 550.3 °F (287.9 °C) | 28.7 % | **28.7 %** |
| `hot_zero_power`, 0 MWe | 547.3 °F (286.3 °C) | 25.3 % | **25.3 %** |

**The programme clamps at 25 % and never goes below it** — which matters, because Tavg *can*: see
the load ramp below.

The ladder around the programme is sourced (§10.3.4 of the same manual) and every step is in the
engine (**09** §3.0):

| level | what it does |
|---|---|
| **programme + 5 %** | backup heaters energize — anticipatory, because the insurge water is colder and will drop pressure |
| **70 %** | high-level alarm |
| **87 %** | **high pressurizer level reactor trip** — Ginna's 650 ft³ point, at-power only, 2.0 s delay |
| **17 %** | letdown isolates **and every heater is cut**. It does not restore itself: the latch clears above 20 %, but OPEN must be pressed by hand |

**RAISING LOAD IS A PRESSURIZER TRANSIENT, and that is why the load dial ramps UP.** Raise
turbine load and the steam generator draws more heat, Tavg falls, the loop contracts, and the
difference comes *out* of the pressurizer. Charging can answer it — at **26.3 gpm** against an
**11.7 gpm** letdown lineup (§6.3) — but only at charging's rate, so what decides whether the plant
stays on programme is how fast the disturbance arrives, not how good the level controller is.

Measured on the shipped plant from `low_power` (10 MWe on the grid — the state the startup
checklist hands you), dialling **30 MWe** on the sourced **5 %/min** raise ramp (**09** §10.0) —
**5 MWe/min**, so four minutes to deliver:

| | rods left alone | 10 steps out a minute while Tavg is under 557 °F (291.7 °C) |
|---|---|---|
| **lowest Tavg** | **502 °F (261.1 °C)** before the trip, from 550.5 °F (288.1 °C) | **537.1 °F (280.6 °C)** at 4 min |
| **lowest indicated level** | **8.7 %** at 4 min 26 s — through the **17 %** cut at 2 min 10 s | **19.3 %** at 3 min 7 s — clear of it |
| **afterwards** | letdown shuts and stays shut, level climbs, and the reactor **trips on high level at 73 min** | Tavg 569 °F (298.3 °C), no trip in 45 min |

**The ramp buys the time; the rods use it.** At the startup's 920 ppm of boron the reactor answers a
change of temperature weakly, so a given steam demand cools the loop a long way before power follows.
Withdraw rods as you raise load, or lower the boron first and raise the load slowly. The raise-power
walkthrough does the second: at 2 MWe a minute the level never went below **21 %**.

**LOWERING load runs the same coupling backwards, and it walks too, at the operator's RATE**
(**03** §12.2). Less steam drawn, Tavg rises, the loop expands, and the pressurizer **swells**. A walk
from 100 MWe to zero at 5 MWe/min peaks at 75 %, short of the 87 % high-level trip.

**At the default RATE, 2 MWe/min, the steam dump stays shut, and so it does at any RATE up to 5.** The **C-7** loss-of-load signal arms on a decrease
*faster than* 5 % a minute (**09** §3.0), so 5 MWe/min never arms it; 6 MWe/min arms it in about
3½ minutes. A fast cut, or **UNLOAD**, arms it too.

**So insert rods as you lower load.** Measured from full power at 5 MWe/min:

| Rods | Load walked to | What happens |
|---|---|---|
| **left alone** | 75 MWe | reactor power follows, to about **74 %**; no steam relief |
| **left alone** | 50 MWe | power stops near 63 %. The atmospheric dump valve is full open at about 8 min and a safety valve lifts at about 9. That steam is lost: the hotwell and the condensate storage tanks run down, and the reactor **trips on low-low steam generator level at about 57 min** |
| **left alone** | zero | atmospheric dump valve opens at about 6 min, a safety valve at about 9. That steam does not come back, the hotwell runs down and main feed fails: the reactor **trips on low-low steam generator level at 21 min 25 s** |
| **10 steps in a minute** | 50 MWe | power 47 to 49 %; no relief valve opens in 50 min |
| **10 steps in a minute** | zero | no trip in 50 min; the atmospheric dump valve opens at about 10 min and a safety valve lifts at about 19 |
| **15 steps in a minute** | zero | no trip and no safety lift in 40 min; the atmospheric dump valve first opens at about 19 min |

The rods went in only while **ΔREF** (Tavg against its program) read above +2 °F (+1.1 °C), so watch
ΔREF and stop when it closes. Opening the steam dump by hand instead only delays the trip, to about
40 minutes.

**THE THREE MILE ISLAND DECEPTION: the gauge PEGS.** When the loop saturates its fluid expands — the
same mass occupies more volume — and the only free surface in the system is the pressurizer, so
liquid is pushed up the surge line. The deception is what water does once you take the subcooling away.

Measured from full power with the relief valve opened by hand and left open — TMI-2's own
configuration, a discharge out of the pressurizer *steam space*:

| time | level | core inventory | void fraction | subcooling |
|---|---|---|---|---|
| 0 s | 61.6 % | 100.0 % | 0 | 42.2 °F (23.4 °C) |
| 1 min 31 s | **39 %** — just past the bottom | 98.6 % | 0 | 29.4 °F (16.3 °C) |
| 2 min 31 s | 56 % | 99.2 % | 0.07 | **0** |
| 3 min 30 s | **100 %** | 100 % | 0.15 | 0 |
| 20 min, injection left running | **100 %** | **99.6 %** | 0.13 | 0 |
| 20 min, injection stopped at 2 min | **100 %** | **68 %** | 0.50 | 0 |

While the loop is subcooled the gauge does what you expect — inventory falls, level falls. Once
subcooling reaches zero, at about 2 min 17 s, the loop boils and the gauge climbs to **full** within
about a minute and **stays pegged at 100 %**. Safety injection starts by itself at about 52 seconds.

**The gauge reads full either way.** With injection left running the plant stays nearly full. Stop
injection because the gauge says full, which is what the TMI-2 crew did, and the plant loses about a
third of its water by 20 minutes, and about half by 30, with the gauge still at 100 %.

**Indicated level rises while inventory falls, and nowhere outside the saturated regime does it do
that.** The gauge is not lying. It is telling the truth about a quantity that has stopped meaning
what you think it means — and the indication that told the truth the whole way through is in the
last column: **subcooling margin fell from the start and reached zero before the level ran away.**

**It does not need a break at all.** Measured on a station blackout with auxiliary feedwater failed
— no break anywhere — level pegs at **100 %** from 1 h 6 min and holds there while core inventory
falls to **31 %** at 4 h and the core uncovers completely.

**A hole in the LOOP does the opposite: it empties the gauge.** A loop break takes mass out of the
loop, and the pressurizer drains to replace it. There is no partial rise on a small one. Measured
from full power, cold-leg breaks of three sizes:

| break area | what the gauge does |
|---|---|
| **3.1 in² (20 cm²)**, the failure panel's cold-leg break at full size | **under 1 % by 14 s, 0 by 30 s** — and empty while inventory falls to about 2 % at 10 min |
| **0.31 in² (2 cm²)** | **0 by 50 s**, empty while inventory falls to 27.5 %, before injection refills it |
| **0.031 in² (0.2 cm²)**, 1 % on the leak scale | walks down *with* inventory — 61.4 % → 14.3 % in 12 minutes and on to empty — no lift, and no void forms at all |

So the deception belongs to the paths TMI-2 actually had: **a discharge out of the
pressurizer steam space, or a loop that boils with no break in it.** A hole in the loop empties the
gauge. The direction and the lesson are the sourced ones — *"the potential exists, under certain
accident or transient conditions, to have a water level in the pressurizer simultaneously with the
reactor vessel not full of water"* (IE Bulletin 79-06A, April 1979, the same bulletin that ordered
safety injection actuated on pressure *"regardless of the pressurizer level"*, and whose July
supplement 79-06C describes the running-pump small-break regime this simulator's sweeps ride). The
magnitudes are this plant's own.

### 7.4 Relief valves and the tailpipe

| Valve | Opens | Closes / reseats |
|---|---|---|
| **PORV** | pressure setpoint **+100 psi (0.69 MPa)** — **2335 psi (16.099 MPa)** at the 2235 psi (15.41 MPa) nominal | **+85 psi (0.586 MPa)** — **2320 psi (15.996 MPa)** at nominal |
| **Spring safeties** | **2500 psi (17.24 MPa)** — the 2485 psig nominal | **2375 psi (16.375 MPa)** — 5 % below, the sourced reseat fraction |

The **block valve** is upstream of the PORV. Closing it stops **all** flow through the PORV line — relief and inventory loss alike — regardless of PORV position. That is the TMI recovery action.

**The tailpipe tells the truth when the indicator does not.** The discharge line downstream of the PORV and safeties reads **122 °F (50 °C)** at full power: a fixed ambient the pipe cools toward whenever nothing passes. **Seat leakage is not modelled** (a declared simplification): the pipe heats only while relief flow passes. At TMI-2 the valve had been leaking before the accident, and the crew used that history to discount the hot pipe — the shift supervisor *"attributes the discrepancy to the fact that the PORV had been leaking anyway"* (NUREG/CR-1250 Vol. I, Rogovin narrative). Here a brief lift (open 5 s to 12.5 s after a full-power feed loss) takes the pipe to about 238 °F (114.4 °C) and the board reading to about 231.4 °F (110.8 °C), about 50 s after the feed loss; a valve stuck open passes 240 °F (115.6 °C) on the board about 20 s after the feed loss and pegs the reading at its 482 °F (250 °C) full scale by about 52 s, with the pipe itself at 547 to 615 °F (286.1 to 323.9 °C). It cools slowly after isolation: below 400 °F (204.4 °C) about 4 minutes after the block valve shuts, below 200 °F (93.3 °C) after about 17 (measured 2026-12-12 on the Three Mile Island walkthrough): a hot pipe stays hot.

---

### 7.5 The pressurizer relief tank (2026-12-12)

The PORV and code-safety discharge goes into a **relief tank inside containment**, not straight into the building. The tank is one lumped volume: water under a nitrogen cover gas. Steam enters through a sparger under the water and condenses there; the water warms, and the cover gas is squeezed as the water swells. The tank pressure is the gas pressure plus the water's own vapour pressure.

| Quantity | Value | Basis |
|---|---|---|
| Volume | **147.5 ft³ (4.18 m³)**, the pressurizer's own | WTSM §3.2: tank and pressurizer are both 1,800 ft³ (the tank is sized on the pressurizer) |
| Water | **three-quarters full**, **120 °F (48.9 °C)** | WTSM §3.2 |
| Normal pressure | **3 psig (0.02 MPa)**, measured against the containment atmosphere | WTSM Table 3.2-4, the safeties' normal backpressure (derived) |
| Rupture disc | **100 psig (0.69 MPa)** | WTSM Table 3.2-6 |

**What it does, measured at full power with no operator action** (gauge readings): a 5 s manual PORV lift puts 51 lb (23 kg) in and moves the tank from 3.0 to 4.1 psig and 120 to 128 °F (49 to 53 °C). A code-safety lift, on a turbine trip with the reactor trip failed and the relief valve blocked, puts in 29 lb (13 kg), 3.0 to 3.6 psig. With the stuck-valve failure the pressure climbs steadily, faster as the water heats, and the disc blows at about **12 minutes** (12.4 min in the Three Mile Island start, 14.2 min in the Davis-Besse start). With the valve held fully open it blows at about **3½ minutes**. The automatic spray does not run: safety injection (at 2.6 and 3.9 min in the two starts) has already isolated it. TMI-2's drain-tank disc blew at about 15 minutes (Rogovin, NUREG/CR-1250). Then the tank is open to the building. The disc's rating (scaled to this plant, 40 lb/s (18.2 kg/s) of steam) is the flow it passes at 100 psi of drop, not a limit: more flow takes more pressure, so relief beyond the rating (the PORV and both safeties together, 51 lb/s (23.2 kg/s)) holds the open tank above 100 psig rather than overheating its water. A tank that bursts hot flashes its excess heat out over tens of seconds: the reading falls from 100 to 9 psig (0.06 MPa) in 16 s and to about **0.1 psig** within 80 s, and containment rises about **1.6 psi (0.011 MPa)** over the same 80 s. Its pressure is solved each step from that step's own vent flow; spilled water counts toward the disc's pressure drop at the square root of the water-to-steam density ratio (water passes an opening far denser than steam). In a break that pressurizes containment the reading goes **negative** and pegs at **−15 psig (−0.10 MPa)**: the gauge reads the tank against the building, and the sealed tank is below it. (Measured on a large break: truth −41 psig (−0.28 MPa).)

**Simplifications, each one understating something:** every kilogram arriving condenses (perfect quench). The tank keeps its heat until its **automatic spray** starts at 200 °F (93.3 °C) (2026-12-18, below): below that nothing cools the tank, so after a lift the pressure **holds**. Hydrogen still passes straight to containment rather than collecting in the cover gas. The tank's own design check is a cross-check, not a fit: WTSM sizes it so the design discharge ends at 50 psig and 200 °F (93.3 °C); this model gives **40.7 psig (0.28 MPa) and 225 °F (107.2 °C)**. There is no pressure alarm on it: no setpoint was found in the source documents.

**PRT SPRAY (2026-12-17, #953; automatic since 2026-12-18).** WTSM §3.2: *"If the temperature inside the PRT rises above 114°F during plant operation, the tank is cooled by spraying in cool primary makeup water and draining the warm mixture to the reactor coolant drain tank"*, and *"The spray rate inside the PRT is designed to cool the tank from 200°F to 120°F in approximately one hour following the design discharge of pressurizer steam."* The model: makeup water at **80 °F (26.7 °C)** (declared; no source in the library gives the makeup water temperature) mixes perfectly with the tank water. The drain takes the same mass back out at the mixed temperature, plus whatever the relief brought in that step, up to one more spray rate. So the level holds and the tank cools as a well-mixed exponential. The rate is solved from the sourced hour on this plant's tank after a design discharge (7,418 lbm (3,365 kg) of water): **16.4 gpm (1.03 kg/s)**. Measured: 200 → 120 °F (93.3 → 48.9 °C) in 60.0 min, 24.7 → 8.6 psig. The spray needs the vital AC buses. It keeps working after the disc has blown: it cools the water, which stops the flashing, but nothing reseats the disc.

**Automatic, with no board control (2026-12-18, owner: *"Could we make it automatic?"*).** The spray starts when the tank's temperature instrument reads **200 °F (93.3 °C)**, the PRT HI TEMP line, and stops at **120 °F (48.9 °C)**, the tank's starting temperature: WTSM's own design cooldown span used as an on/off band. It reads the instrument, not the true temperature. **Declared departure:** no document in the library says whether a Westinghouse plant's relief tank spray is manual or automatic (WTSM's sentence is passive; the Ginna UFSAR, ML20339A065, Table 6.2, lists the makeup line to the tank, penetration 121a, valve 508, as remote-operated and failing closed, which says remote, not automatic). WTSM's trigger is **114 °F (45.6 °C)**, but this tank starts at WTSM's 120 °F design-initial temperature, so a 114 °F trigger would spray from every start. What this understates: a real tank is kept cooler, so it starts a discharge with more margin than this one. **Safety injection isolates the spray** (2026-12-18): the makeup line to the tank is a containment isolation line (Ginna UFSAR Table 6.2, penetration 121a) and *"A containment isolation signal is generated by any automatic safety injection signal"* (§6.2.4.3; a manual SI alone does not isolate, and this plant has no manual SI), so it is closed by SI whatever the tank temperature. Resetting SI does **not** reopen it (Ginna UFSAR §6.2.4.4.1: *"resetting the isolation signal will not result in the automatic reopening of containment isolation valves but reopening will require deliberate operator action"*; NUREG-0737 II.E.4.2(4)), and the board has no reopen control, so after a safety injection the tank is not sprayed again that run (declared; a real crew could reopen it). TECo reportable occurrence, Davis-Besse 1977-09-24 (ML19322C362): *"As a result of the electromagnetic relief staying open and the quench tank cooling being isolated by the SFAS actuation, the quench tank pressure increased and the rupture disc ruptured."*

**Measured, heaters on with LTOP lifting the PORV from cold shutdown** (engine and shell, seed 4242, 2026-12-18): automatic spray held off, 18.6 psig and 188.0 °F at 1 h, 62.9 psig and 252.4 °F at 2 h, the disc blows at 144 min. Automatic, the spray starts at **71 min** (200.0 °F indicated, 23.7 psig (0.163 MPa)); 14.6 psig and 165.8 °F at 2 h, 11.2 psig and 146.2 °F at 4 h, and the disc holds; the indicated peak is 200.1 °F. With the heaters turned off at 4 h the tank reaches 120 °F and the spray stops at 268 min, at 7.8 psig (0.054 MPa): above the 3 psig start because the relief water that arrived while the spray was off is still in the tank. (Spray on from the start, measured 2026-12-17: the tank levels off near **143 °F (61.7 °C) and 5.4 psig**.) The tank never gets back under 120 °F while the lifts go on, so the spray runs throughout: the relief brings in about 150 kW (510,000 BTU/hr), close to the 157.8 kW of heaters driving it, and the spray only balances that with the tank about 63 °F (35 °C) above the makeup water. That is WTSM's *"not designed to accept a continuous discharge"*, and it is why the fix is at the pressurizer. A discharge bigger than the drain, such as a stuck-open PORV, still fills the tank.

## 8.0 Secondary side


### 8.1 Steam generator level — a mass ledger, two ranges, one physical column

The state underneath the gauges is a **mass ledger** (Rev 14): the generator carries a secondary water inventory — nominal mass anchored to the R.E. Ginna UFSAR's 85,359 lbm per steam generator, scaled to this plant's power — and the flows move it on the sourced clock: **full boil-dry from nominal takes about 78 seconds at rated steaming with no feed**, which is that mass over rated steam flow. Both level ranges **derive** from the ledger through a level-geometry map: the **wide range** reads the whole vessel, and the **narrow (working) range** is the 30–75 % window of it, remapped to 0–100 %. **A real loss of feed gives you much longer than 78 seconds**, because steaming is cut early: the turbine trips with the feed pumps, and the reactor trips on high pressurizer pressure at about 7 seconds. Measured from full power with aux feed failed too: the level gauge dips to about 29 % at 1 minute, reads 38 to 41 % from 2 to 4 minutes, and reaches the 17 % low-low point at about 11 minutes. The generator is empty at about 38.

The operational consequence is unchanged: **when the narrow gauge pegs on an overfill or a dryout, the wide range keeps reading.** Narrow-range level is the working instrument; wide range is the one that still means something when things have gone wrong.

### 8.2 Steam pressure

**Steam pressure is the saturation pressure of the water in the generator**, worked out from the heat that water holds. Heat coming in from the coolant and heat leaving with the steam move it. Measured with the main steam isolation valve shut at full power: pressure climbs about **35 psi (0.24 MPa) a second**.

**Heat flows from the hotter side to the colder one, with the same conductance either way.** So a generator that is hotter than the coolant heats it. Measured on a small cold-leg break at Hot Standby with the generator shut in: for the first minute heat flowed out of the coolant, then the coolant fell below the generator's temperature and heat flowed back, at the same 5 MWt for each °F (9 MWt for each °C) of difference. Giving both directions the same conductance is a simplification: the model does not work out boiling and condensing on the tubes separately.

The heat capacity of the tube metal is counted on the coolant side, with the rest of the loop's metal (§5.6).

### 8.3 Steam dump — two modes, and an arm that stays set

| Mode | Behaviour |
|---|---|
| **Steam-pressure mode** | Modulates to hold the steam header on the **Dump SP** — this plant's no-load anchor, **1020 psi (7.03 MPa)** (**09** §3.0). This is the heatup / cooldown / hot-standby mode, and the only mode in which the setpoint box is read. **A LOWERED setpoint is walked, not stepped** (declared departure, 2026-09-28, **DESIGN_COMPANION §8.38**): the PI controls to a working setpoint whose saturation temperature falls at **60 °F/hr (33.3 °C/hr)** toward the typed target, limited in temperature because the saturation curve is ~4× steeper in °F per psi near 120 psi than near 1000. Measured, Hot Standby, one 1020 → 814 psi (7.03 → 5.61 MPa) entry: Tavg falls **58–68 °F/hr (32.2–37.8 °C/hr)** and parks on the target; the pacing deleted, the same entry's worst minute is **−1686 °F/hr (−937 °C/hr)** |
| **Tavg mode** | The at-power program: the dumps are shut on programme and open on the Tavg error above the no-load reference, which is what catches a load rejection or a turbine trip (**armed**, below) |
| **Fast Tavg-error mode** (**armed**, inside Tavg mode) | On a turbine trip, or a load rejection past the arm, drives open on Tavg error. **The valves stroke** (#945): on a large error the trip-open air blows the first two of four groups open when the controller passes 50 % and all four at 100 %, full stroke in **3 s** (Ginna UFSAR §10.7.1: *"within 5 sec"*; WTSM §11.2: *"within two to three seconds"*); below that the valve positioner moves them at no more than **10 %** of travel per second, easing in on a **3 s** first-order lag, so a full stroke comes within 1 % in about **17 s**, this plant's pick inside Ginna's *"3 to 20 sec"* (DESIGN_COMPANION §8.51). The lag (#960) is what stops the valve chattering on the Tavg signal's noise while it modulates: a pure 10 %/s slew followed every flicker; the trip-open air is not lagged. Losing C-9 (the condenser-available interlock) or the arming signal shuts them on the step. MAN and steam-pressure mode use the positioner only |

**The two modes are EXCLUSIVE, and the operator selects one — pressure mode is not "always".** One AUTO button does the selecting and **the turbine latch decides which mode it gives you**: tripped → steam-pressure, on line → Tavg. Sourced: WTSM §11.2 (ML11223A294), *"Tavg mode at power, steam pressure mode at hot standby / startup / cooldown"*; the trip relay (C-8) is the same signal the plant already uses to auto-select the turbine-trip controller *inside* Tavg mode, so the operator's selector rides the latch the source rides. **Why it matters — and the ordering that used to be the reason has INVERTED, re-measured 2026-09-08.** Tavg mode's turbine-trip controller opens on the error above the no-load reference, and that reference moved to **547 °F (286.11 °C)** when the plant re-anchored to Ginna's own programmed no-load average coolant temperature. It now sits **4.2 °F (2.3 °C) *below*** the atmospheric dump valve's 1040 psig (7.17 MPa) relief point, which saturates at **551.2 °F (288.4 °C)** — where before the re-anchor it sat 5.9 °F (3.3 °C) *above* it. Measured on the **PWR-N01** heatup itself, cold plant to Mode 3, Hot Standby plus two plant-hours of hands-off park, advancing at the player's own pace:

| Steam dump lineup on the heatup | Parks at | Steam header | ATMOS DUMP | Condenser dumps | Vented to atmosphere, 2 h |
|---|---|---|---|---|---|
| Steam-pressure mode — what **AUTO** gives you with the turbine tripped | 547.2 °F (286.2 °C) | 1005 psig (7.03 MPa) | **shut** | 0–3.4 % | **0 lbm** |
| Tavg mode | 547.4 °F (286.3 °C) | 1006 psig (7.04 MPa) | **shut** | 0.1–2.5 % | **0 lbm** |
| Never selected — the cold plant's own boot lineup | 551.6 °F (288.7 °C) | 1042 psig (7.29 MPa) | **4.5 %** | 0 % | **11,005 lbm (4,992 kg)** |

So *"Tavg mode is a dump that never opens on a heating plant"* is no longer true of this plant: **both** modes hold the heatup off the atmospheric valve, and they park within **0.2 °F (0.1 °C)** of each other. What actually vents to the sky is a dump that was never put in service at all — which is exactly what the cold initial condition boots (`dump_mode` **off**), and what the old unconditional AUTO → Tavg mapping was indistinguishable from, because below 557 °F that controller had no output.

**Steam-pressure mode is still what AUTO selects on a tripped turbine — for the sourced reason, not that one.** WTSM §11.2 assigns the modes that way, and pressure mode is the **only** mode that reads the **Dump SP** box: walking that setpoint down is how a cooldown is driven, and Tavg mode has no setpoint to walk — it would hold the plant on the no-load knot and nothing else. Before that, the box was an orphan on every plant a player produced rather than loaded. **PWR-N01** step 8b is where the selection happens.

**The dump can pass 28 % of rated steam flow** to the condenser, the anchor plant's own figure (**09** §3.0). Past that the reactor has to shed the difference. A **full** load rejection from 100 % trips the reactor on high pressure at about 8 s, after the relief valve lifts (measured full stack, 2026-12-14).

Capacity is also exactly what **cannot** save a loss-of-feed event, where the drying steam generator stops absorbing heat no matter what the dump vents.

**With the turbine on line the dump opens on temperature.** Its reference is the Tavg program for the present turbine load: 547 °F (286.1 °C) at no load, 580.1 °F (304.5 °C) at 100 MWe. It starts to open when Tavg is more than 5 °F (2.8 °C) above that, and shuts again inside it. **But the valves move only if the dump is armed.**

**The arm.** The dump arms on a sudden load drop of **more than 10 MWe**, or on load falling **faster than 5 MWe a minute** (the **C-7** loss-of-load signal, **09** §3.0). **It then stays armed until you press AUTO.** Measured at full power, rods left alone, two noise seeds:

| Load change | Dump |
|---|---|
| Fast cut of 9 MWe | does not arm |
| Fast cut of 11 or 12 MWe | arms |
| Four fast cuts of 15 MWe | arms on the first |
| Four fast cuts of 5 MWe, one minute apart | arms on the fourth: quick small cuts add up |
| 100 to 40 MWe at 5 MWe a minute | does not arm; steam goes to atmosphere instead (below) |

**After a fast 100 to 50 MWe cut with the rods left alone, the dump stays fully open and reactor power holds near 81 %.** Tavg sits near 588 °F (308.9 °C), about 24 °F (13.3 °C) above program, and it was still there 15 minutes later. Insert rods: Tavg comes down, reactor power follows the load, and the dump shuts. Then press AUTO to clear the arm.

> **WARNING — a load cut that does not arm the dump is yours to handle.** The condenser dumps stay shut, so the coolant and the steam generator heat up until steam blows to atmosphere, and that water does not come back. Measured on the 100 to 40 MWe walk in the table, rods untouched:
>
> | Time from the new load target | What happens |
> |---|---|
> | 1½ minutes | **ΔREF**, the gap between Tavg and its program, passes 5 °F (2.8 °C) |
> | 5 minutes | ΔREF passes 20 °F (11.1 °C), the **TAVG DEV HI** setpoint |
> | 6 minutes | The atmospheric dump valve opens |
> | 9 minutes | A steam generator safety valve opens, and stays open for about 24 minutes |
> | 12 minutes | The load reaches 40 MWe. Reactor power stays near 62 %, and Tavg is about 36 °F (20 °C) above program |
> | 30 minutes | The hotwell is down from 50 % to 2 %, and main feed is failing |
> | 33 minutes | The reactor trips on low-low steam generator level |
>
> **ΔREF warns first. Insert rods to bring it back.** This plant has no automatic rod control (**03** §14.3), so the rods are your answer.

**The dump's mass flow carries the steam pressure** — a valve on a blown-down generator passes little, however far open it is, so a deep cooldown self-arrests as pressure approaches the setpoint you asked for rather than running to the model floor. **Only AUTO in steam-pressure mode limits a dump cooldown.** It walks a lowered setpoint down at **60 °F/hr (33.3 °C/hr)**: measured from Hot Standby, Tavg fell 60 °F (33.3 °C) in an hour. **MAN has no limit, and neither does the atmospheric dump valve.** With the dump opened fully in MAN from Hot Standby, Tavg fell 47 °F (26.1 °C) in the first minute. The board gives you a cooldown-rate meter and the **RCS COOLDOWN RATE HI** annunciator at the 100 °F/hr class limit (**A34**), and in MAN holding the plant inside it is your job.

**There are two steam paths, and only one of them needs the condenser.** The turbine bypass dumps to the condenser and dies with it. The **atmospheric dump valves (ADV)** vent to atmosphere, sit upstream of the isolation valve, and work whether the condenser is there or not — they are the cooldown path when it is gone. Measured with the condenser lost at full power, and the ADV opened fully 10 minutes later with the reactor coolant pump still running: Tavg falls from 554 °F (290 °C) to about 404 °F (206.7 °C) in 20 minutes, 351 °F (177.2 °C) at 2 hours and 342 °F (172.2 °C) at 4 hours. That is below 350 °F (176.7 °C), where *Mode 4, Hot Shutdown* begins. The lower the steam pressure, the less the valve passes. With the ADV shut the plant stays hot on the safeties.

**The ADV ships in AUTO**, so it modulates on its own to hold steam pressure at its setpoint, the way a real plant's atmospheric dumps do. Three consequences worth knowing.

First, **AUTO caps pressure — it does not cool the plant.** Its setpoint is **1055 psi (7.27 MPa)**, and the valve is fully open 25 psi (0.17 MPa) above that. Measured with the condenser lost at full power and nothing else touched: two hours later steam pressure holds at 1057 psi (7.29 MPa), the valve is about an eighth open, and Tavg holds at 553 °F (289.4 °C). Starting a cooldown still means opening the valve by hand.

Second, **in a fast transient the code safeties lift first.** Measured with the main steam isolation valve shut at full power and the ADV in AUTO: the reactor trips on high pressurizer pressure about 7 seconds after the button press, the first safety lifts at 8 seconds, and the ADV opens at 12. Steam pressure peaks near **1163 psi (8.02 MPa)** just after that. The ADV then takes over, and the safeties are shut again by 30 seconds. Pressure then settles, 1066 psi (7.35 MPa) at 5 minutes and 1059 psi (7.3 MPa) at 25. The ADV comes second because its automatic control follows the pressure gauge through a slow controller, while a safety is a spring that feels the steam itself. **With the ADV out of service** the peak is much the same, and the safeties carry the generator alone: they were still lifting 15 minutes later.

Third, **a fully-open ADV cools far faster than the technical-specification limit** — measured from Hot Standby at up to about **880 °F/hr (488.9 °C/hr)**, almost nine times the 100 °F/hr limit — so the cooldown-rate meter and the **RCS COOLDOWN RATE HI** annunciator (**A34**) are live equipment during this evolution, and throttling to stay inside the limit is the skill.

### 8.4 Feedwater, AFW, and the isolation chain

**Main feedwater needs water in the hotwell and offsite power for its pumps.** It also stops on a feedwater isolation signal (**09** §3.0). The condensate pump has no control of its own on this plant.

**AUTO starts from the flow it finds and raises the level slowly (declared).** When AUTO comes on after MAN, after a feed isolation or after the feed pumps had no power, it starts at the feed flow and the level it finds. The level set point then moves to 65 %. With no steam flow it moves 1.8 points a minute. Steam flow adds 120 times the square of the steam flow fraction: about 3 points a minute in all at 10 % power, and 30 at half power. It is slow where the cold feed would cool the coolant, and quick where a low level is near the trip. The slow rise starts at 33 % or higher, so a level below that is refilled at once. Above 65 % the set point does not move slowly: it is 65 % at once, because feed that is cut cannot cool the coolant, and a high level is close to the isolation at 90 %. From Hot Standby with the level at 37 %, the coolant loses 0.2 °F (0.1 °C) on the way; without the slow rise it lost 12.8 °F (7.1 °C) in 2 minutes and the level overshot to 71 %. A real plant of this kind does not use its automatic control there at all: *"Below 20% power, feedwater flow is controlled through manual operation of the 6-inch feed regulating bypass valves"* (NRC Westinghouse Technology Systems Manual 11.1, ML11223A293). This plant has one valve and one control for every power.

**Shutting the main steam isolation valve, or losing the condenser, does not stop main feed directly.** Either one trips the turbine. Steam then leaves through the atmospheric dump valve and the safeties and does not come back to the hotwell, so the feed lasts only as long as the hotwell water does. Measured from 50 % power with nobody touching the plant, the same for both events:

| Time | What happens |
|---|---|
| 8 to 19 seconds | The pressurizer relief valve (PORV) lifts twice, for a few seconds each time |
| About 10 seconds | The steam generator safeties open. They stay open until about 12 seconds after the reactor trip |
| First minutes | Feed settles near 33 % of rated flow. The reactor does not trip; its power settles near 32 % |
| To about 13 minutes | Steam generator level holds near 65 %. The hotwell drains from 50 % to empty |
| About 13 minutes | Feed fails and level falls |
| About 16 minutes | The reactor trips on low-low steam generator level, and auxiliary feedwater starts |

From full power the reactor trips on high pressurizer pressure at about 7 seconds instead. The feed controller then shuts main feed by about 90 seconds, because little steam is leaving and the level gauge has risen past its 65 % program, to about 75 %. Feedwater isolation, on low Tavg, keeps it shut from about 3½ to 4½ minutes, before level has fallen far enough to call for feed again. **Simplification:** the model has no link from main steam to the feed pumps, and no separate condensate pump that can fail.

**The hotwell closes the secondary loop**. Steam the turbine and the steam dumps pass to the condenser lands in the hotwell; main feed draws from it; steam from the generator safeties, the atmospheric relief valve or a steam line break leaves the plant. Auxiliary feed still comes from its own supply, the condensate storage tanks. So the generator and the hotwell now trade the same water: hold main feed at full flow through a 100 → 80 MWe load drop and the generator gains 6,895 lbm (3,127 kg) in 272 s while the hotwell loses exactly the same, to a billionth of a kilogram, until the 90 % high-high level trips the turbine. The size is Ginna's — *"28,000 gal in each of two condenser hotwells"* (UFSAR ch10 Table 10.1-1) — scaled to this plant by power, 9,465 gal (35.8 m³) at normal level, with an equal empty volume above it for surge (§10.4.3), so normal reads **50 %** of the gauge. The normal band, **43.75–58.3 %**, is borrowed as a ratio from the Westinghouse Technology Systems Manual's reference plant (§7.2, ML11223A246: makeup opens at 21 in., reject at 28 in., normal 24 in.); Ginna gives no numbers. Below **5 %** the feed pumps start losing suction and their delivery falls to zero at empty. That curve is a design choice no source gives, and there is no feed pump trip on it, because Ginna lists low suction pressure as an alarm. **Makeup and reject** trade hotwell water with the condensate storage tanks (CST) by themselves. The CSTs are Ginna's two 30,000 gal tanks (UFSAR ch10), which *"provide water to the suction of the preferred auxiliary feedwater pumps, water for hotwell makeup, and storage capacity for rejected hotwell water"*. Scaled by power that is 10,141 gal (38.4 m³), and every start opens with them at 80 % (a choice; no source gives a normal level). Aux feed now draws from them first. When they run dry it carries on from service water, which Ginna lists as *"Unlimited service water"* (Table 10.1-1). The simulator makes that switch instantly; a real crew has to line it up. The valves travel over the reference plant's settings taken as ratios: makeup opens at 43.75 % and is fully open at 16.7 %; reject opens at 58.3 % and is fully open at 83.3 % (WTSM §7.2). Each passes at most 36 lbm/s (16.4 kg/s), 10 % of rated steam. That capacity is a choice no source gives, sized above the 22 lbm/s (10 kg/s) mismatch the held-feed load drop makes. Generator, hotwell and CST together stay constant to a fraction of a gram except for what is vented. Measured: at hot zero power the hotwell climbs to the reject point in about 3½ hours and is then held near 59 %, with the CST near 64 %. Measured from full power with the turbine tripped, the dumps shut and aux feed running: with the aux feed throttle in AUTO, CST LVL LO (40.6 %, the technical-specification minimum) comes in at about 137 minutes and 28 % is left at 3 hours; with the throttle held wide open it comes in at 46 minutes and the tanks are empty at 94. The water drawn in the condenser on the board follows the hotwell level instrument, and **HOTWELL LVL LO** and **HOTWELL LVL HI** come in at the edges of the band (**06** PWR-A47, PWR-A48), with **CST LVL LO** on the tanks (**06** PWR-A49).

**AFW is rated at 86.2 gpm** for both pumps together — Ginna's sourced 510 gpm (one 170 gpm motor-driven pump plus a turbine-driven pump at twice that) scaled by power, 300/1,775. **With AUTO lit it starts by itself** on the **17 % low-low** steam generator level, on safety injection, on loss of both main feed pumps, on loss of offsite power, and on low Tavg after a reactor trip. Low level, loss of offsite power and low Tavg start both pumps; the other two start the motor-driven pump only. It **latches**: the pump demand stands until the operator secures it, as in a real plant. Delivery is capacity × **operator throttle** — the flow control valves, one set downstream of both pumps. **The turbine-driven pump runs on steam from the generator**, so it needs pressure there (#877). It delivers its full rating down to **134.6 psia (0.928 MPa)**, the steam pressure at 350 °F (176.7 °C), where *Mode 4, Hot Shutdown* begins. Ginna's Technical Specification Bases require aux feed only *"as the plant cools to MODE 4 conditions"* (B 3.7.5). Below that its flow falls in a straight line to nothing at atmospheric pressure. The straight line is a design choice, because no source gives the pressure where the pump is lost. Start it on a cold generator in *Mode 5, Cold Shutdown* and it delivers nothing. **A steam-line break does not stop it**: Ginna's turbine takes steam from *each* steam line (UFSAR ch10), so a break on one line leaves it running on the intact generator. This plant has one lumped generator, so while a break is active the pump gets full steam. The motor-driven pump does not care about steam pressure.

**Aux feed holds steam generator level by itself**: full flow below **28 %** of narrow range, tapering shut by **38 %**, about a sourced target of **33 ± 5 %** (Westinghouse Technology Systems Manual §19.0, ML11223A342 — *"maintain steam generator levels at 33 ± 5 % narrow-range level indication … by throttling"*). **You can take it to MANUAL and throttle by hand**, which is what a real operator does — *"it is necessary to throttle AFW flow to control RCS temperature at this point"* (WAT 05 Transients, ML11216A094). The hold senses **the level instrument** — so a failed level sensor fools the AFW regulator exactly as it fools you.

**And the generator has a top.** Above the top of the narrow range the separators stop keeping up and the export starts carrying liquid into the steam lines; by the top of the wide range the shell is water-solid and passes whatever is fed to it. Carryover is what turns unthrottled aux feed into an *"excessive cooldown of the primary system"* (R.E. Ginna Technical Specification Bases, ML20339A221), and the **high-high level turbine trip at 90 % narrow range** gets the machine off the line before the water arrives (Westinghouse Technology Systems Manual §3.2, ML11223A213). Measured with the valves left wide open through a loss of offsite power: the generator pins at **245 %** of its nominal inventory and the primary cools **203 °F (112.8 °C)**, from 580 to 377 °F (304 to 192 °C), in five hours.

**Feedwater carries enthalpy.** The heat crossing the tube bundle first raises feed to saturation, then boils it — so overfeeding cools the generator and drops its pressure (the classic overcooling signature, with a small power rise on moderator feedback), and cold auxiliary feedwater is a **genuine heat sink**: at decay-heat levels, full AFW flow absorbs more heat than crosses the tubes, steam generation stops, and the plant is pulled below the no-load anchor until the level hold throttles the flow back. Main feed is modelled at a **constant final feed temperature of 435.2 °F (224 °C)** — since Rev 14 the top of the R.E. Ginna UFSAR's sourced 390–435 °F final-feed band (the earlier 440.6 °F sat just above it) — and the regenerative heater train is still not modelled, so feed temperature does not fall at part load (declared, §12.16).

> **Where that sentence stops being true: 363 psi (2.50 MPa).** "Raises feed to saturation, then boils it" assumes the feed is *colder* than the shell. Saturated water at 363 psi is 435.2 °F — exactly the modelled feed temperature — so **below that steam-generator pressure the constant-temperature main feed is the hotter stream and adds heat instead of absorbing it.** It is small and short-lived (§12.16 measures 0.7–2.6 MJ over about two minutes on a fast secondary blowdown, peaking at 120 kW), because the level controller shuts the regulating valve as the generator empties. Auxiliary feedwater is unaffected — it arrives at ~70 °F condensate-storage-tank temperature and is a heat sink at every pressure. Below 363 psi, read the heat sink as **AFW**, not main feed.

**AFW pumps can run against a shut discharge valve.** When they do, discharge pressure sits at **shutoff head, 1204 psi (8.3 MPa)** rather than at the generator pressure they feed. That distinction is the tell separating "AFW blocked" from "AFW not started" — and it is the TMI-2 pumps-running/valves-shut condition. **It is not only a casualty picture**: the level controller throttles the flow control valve shut whenever the narrow-range level sits above its 33 ± 5 % band, so an ordinary post-trip ride with the pumps started early spends most of its time here: after a manual scram from full power, about 15 of the first 18 minutes. A delivering pump reads the generator pressure itself: this plant has no pump head-flow curve (§12.16), so the gauge models the two **ends** of the curve, shutoff and the injection point, with no line drawn between them and no discharge margin added. The shutoff head itself is **unverified** — no auxiliary-feedwater pump curve or shutoff figure appears in the source corpus.

### 8.5 The MSIV and SG safeties

**SG code safeties are upstream of the MSIV** (the first valve pops at 1099 psi (7.58 MPa) and reseats at 1063 psi (7.33 MPa); the other three pop at 1155 psi (7.96 MPa)), above the 1020 psi (7.03 MPa) dump setpoint. They are the relief that remains when the generator is bottled — and they are **self-actuating spring valves**: the pop and reseat act on the steam pressure itself, not on an instrument channel, so a failed steam-pressure transmitter changes what the gauge reads, never whether the valves lift.

**The steam lines isolate automatically on two signals, and neither is a flow/pressure coincidence.** This plant has no high-steam-flow-with-low-steam-pressure leg. What is built is listed below. **You cannot reopen the valve while an isolation signal stands.**

The isolation **cannot tell where the break is**, and neither can a real one: it fires identically on an upstream break, where shutting the valve changes nothing because the break is on the generator's side of it. **The containment-pressure leg IS built, auto-only and sourced** — WTSM 12.3, main steam isolation on *"(1) a high-high containment pressure signal or (2) high steam flow coincident with…"*, this being signal (1): a break inside containment that pressurizes the building past the sourced **30 psig (44.7 psi absolute / 0.308 MPa)** high-high shuts the MSIV even if it never spikes steam flow, and the valve latches shut. Measured on the full-size cold-leg break from full power, that shuts the valve at about **80 s** (§12.4d). **The high-high steam flow leg is built too** (2026-12-14, Ginna TS Bases B 3.3.2 Function 4e: *"The main steam lines isolate only if the high-high steam flow signal occurs coincident with an SI signal"*): 1.55 of rated flow with safety injection latched shuts the MSIV. It starts nothing by itself. Measured with the flow channel failed high and SI from low pressurizer pressure: the valve shuts 2.4–2.5 s after SI. At full power with the ADV and the dumps held wide open, that leaves Tavg at 418 °F (214.4 °C) an hour later. With a good channel the valve never shuts and Tavg is down to 233 °F (111.7 °C), because the dumps sit downstream of the valve and keep cooling. The signal reads the **total steam flow** channel (`sg_steam_flow`, Ginna's venturi, which sits ahead of the safeties, the relief valve and the MSIV, UFSAR ch10 §10.3), so it counts the dumps, the relief valves and a steam line break. The turbine's own channel reads near zero after a trip. The real transmitters feed both control and protection: *"The steam flow transmitters provide control inputs"* (TS Bases B 3.3.2 Function 4d), and here the same channel drives the feed controller. Two parts of the real function remain declared. First, the steam-flow setpoint is fixed, where a real one is programmed on turbine load, so this plant under-protects at low load (§12.19). Second, Ginna isolates no-load breaks with **high steam flow coincident with SI and low Tavg** (Function 4d). That function is not modelled: it would add a low-Tavg channel to the logic, and the large breaks it does not cover are isolated anyway. This plant has no high-steam-flow-with-low-Tavg leg. A downstream break between that function's setpoint (Ginna: 1.5E6 lbm/hr per line at 1005 psig) and 1.55× rated therefore waits for the operator. Ginna's Bases accept that below the setpoint: *"Steam line breaks which result in < 1.50E6 lbm/hr do not require automatic action to isolate"*. Measured on the steam line break (**07 PWR-E19**): a 100 % downstream break starts safety injection on low steam-line pressure at 3.3–3.7 s and the valve shuts at once. 30 % and 50 % at hot zero power (peak 0.71× and 1.10×) and 50 % at full power are never isolated. Ginna shuts the valve 7.0 s after the coincidence (Table 15.0-6); here it starts closing on the coincidence itself.

A **main steam line break is a casualty you can inject** (2026-12-14, PWR-E19), at either of two locations. A break **downstream** of the MSIV, outside containment, is isolable: shut the valve and the blowdown stops (measured, no break flow 30 s after the valve shut). A break **upstream**, inside containment between the SG and the valve, is on the wrong side of every isolation this single-loop plant owns. No valve you shut reaches it, and its steam pressurizes containment. **It blows the one generator down to containment pressure** (OWNER RULING 2026-12-14: "B"). Ginna's analysis keeps an intact generator (*"These four valves prevent blowdown of more than one steam generator for any break location"*, UFSAR ch15 §15.1.5.3.1), and this plant has only one. Measured at 100 % from full power: containment peaks at 69.1 psig (0.578 MPa absolute), above the 60 psig design pressure and Ginna's 59.6 psig limiting case. There is no containment relief valve (owner, 2026-12-14). No failure point is modelled, because the containment's real capacity above design is not in the source set (UNVERIFIED). With aux feed running the generator does not boil dry: the feed boils out the break, and the spray and fan coolers carry the heat. The flow is choked steam from the generator's pressure through the break area, with no friction and a discharge coefficient of 1.0 (Ginna UFSAR ch15 §15.1.5.4.1). The law is an ideal-gas nozzle, and its one constant (the steam's isentropic exponent, 1.135) is recalled, not sourced. 100 % is Ginna's 1.4 ft² break on one of its two generators. This plant's one generator stands in for both, so the area is doubled and then scaled by power: 0.47 ft² (0.044 m²). The break passes dry steam only.

### 8.6 The turbine governor and stop valves

The governor valves are **pressure-compensated, up to full travel**: they open as steam pressure falls and close as it rises, so the turbine holds its load demand — **until the valves are wide open**. A wide-open valve passes a steam flow in proportion to the pressure upstream of it, so below that point the turbine gets only what the valves can pass: the **GOVERNOR** reads 100 %, **MWe** falls short of the load demand, and output becomes a function of steam pressure (#873). This is the sourced behaviour: Ginna's rating is the turbine's output *"with its control valves wide open at rated steam conditions"* (Ginna UFSAR ch10, ML20339A040, §10.2.2), and the NRC transient notes say a cooldown from rated power *"will cause generator load to drop, since throttle pressure drops below the range of throttle pressure compensation"* (HRTD WAT 05, ML11216A094, §5.4.4).

- **At full power the governor reads about 95 %**, not 100 % — the valves keep about 5 % in hand (wide open, they would pass 1.049 × rated flow at 825 psia (5.688 MPa), Ginna's 613,640 kW maximum against its 585,000 kW guaranteed rating).
- **Measured:** from 50 % Power, load demand walked to 100 MWe with the rods left alone, the plant cools, steam pressure falls and the valves go wide open at about 7 min; at 15 min the plant makes **81.7 MWe** against 100 at **639 psia (4.403 MPa)**, governor 100 %. Before #873 it made the full 100.0 MWe at 492 psia (3.394 MPa) with the governor reading 99 %. The way back up is more reactor power at a higher temperature, which raises steam pressure; withdrawing the control bank the 21 steps to its top stop at 15 min recovers only part of it — **85.9 MWe** and 672 psia (4.632 MPa) at 30 min.
- **Simplification:** the straight-line law (flow ∝ pressure at full travel) is the choked-flow law the relief valves use; no turbine valve curve is in the source library, so the exact shape near the knee is not verified (`DESIGN_COMPANION` §8.47).
- **MWe trails the GOVERNOR by a few seconds** (owner rulings 2026-12-18). The valves meter steam into the high-pressure turbine, which makes its half of the power within about a quarter of a second; the other half is made in the low-pressure turbine after the steam has passed the reheater, and that path takes **5 seconds** to catch up (one time constant: 63 % of the change). Nothing closes a loop on megawatts — the turbine control sets valve position (HRTD WAT 05 §5.4.4) — so the meter shows the lag as it is. **Measured** from full power: a 100 → 90 MWe step reads 94.4 MWe at 1 s, 91.9 at 5 s and 90.1 at 20 s; at RATE 5 the meter trails the LOAD reference by about 0.23 MWe. The steam the steam generator delivers, and so everything the reactor coolant sees, still follows the valve; the energy not yet on the meter is held in the steam path and comes out as the meter catches up. **A turbine trip** opens the generator breaker: MWe reads 0 at once. **Simplification:** the 5 s (and the quarter-second, and the half-and-half split) are generic textbook values for a reheat turbine, not a Westinghouse figure; 5 s is the short end of the 5–10 s range, so a real unit may lag longer (`DESIGN_COMPANION` §8.57).

**On a turbine trip the stop (throttle) valves slam shut in a fraction of a second** — a separate spring-closed path, redundant with the governor, as on the real machine. A tripped turbine therefore stops drawing steam essentially instantly, and the stored-energy burst that follows a trip from full power is real: primary pressure spikes briefly toward the PORV setpoint — the designed backstop — before feedwater heat uptake, the steam dump and the scram catch the plant.

---

## 9.0 Turbine, condenser and generator

These are **behavioural, not thermodynamic**. There are no stage efficiencies and no feedwater heater train. The hotwell is a mass inventory only (§8.4).

Electrical output follows the steam the turbine is admitted:

```
MWe = steam admitted × heat each pound carries above the feedwater × 1/3
```

The one third is a fixed efficiency, 100 MWe from 300 MWt. A disconnected or tripped generator produces zero regardless of shaft speed.

**It is the steam ADMITTED that counts, not what the reactor makes.** The two are the same in steady state. They part company in a load rejection, when the steam dump takes the difference to the condenser: measured after a fast 100 to 50 MWe cut, the meter reads 50 MWe while the reactor is still at 81 % (§8.3).

**Circulating-water temperature moves the vacuum, and the electrical output with it.** The condenser pulls the exhaust down to the temperature it can condense at. That sits a little above the circulating water leaving the tubes, and the water warms more at high load. So warm water means less vacuum and a shorter walk to the low-vacuum trip. Measured at full power: 28.4 inHg (96.3 kPa) of vacuum and **102.6 MWe** with 35 °F (1.7 °C) water, 27.5 inHg (93.2 kPa) and **100.0 MWe** at the 50 °F (10 °C) design inlet, 23.4 inHg (79.2 kPa) and **93.9 MWe** with 85 °F (29.4 °C) water. The governor holds steam flow, so reactor power is the same in all three, and the work the turbine did not get is rejected as heat. The loss is 0.174 % of output for each 1 °F (0.314 % for each 1 °C) that the condenser runs hotter than a clean one on design water at the same load, a straight line from a calculated table for a 946 MWe nuclear plant (Webb, *POWER* magazine). **Overstated on cold water:** the source gains about +0.2 % there, this model +2.6 % (**03** §13.1, DESIGN_COMPANION §8.35).

**The rotor coasts down on windage and bearing friction** toward rest when tripped or unloaded. Synchronised to the grid, it holds rated speed at any load, because a synchronous machine does.

**There is no turbine roll and no no-load speed hold, so the rotor never turns off line** (§12.14). A real machine is rolled to rated speed on no-load steam and held there ready to synchronise; here an unloaded rotor with no steam simply coasts to rest, and going on line takes it from wherever it is to rated in one step. The consequence to know is that **shaft speed is never an independent variable**: it is 1800 when synchronised, falling when not, and nothing in between that you can drive.

---

## 10.0 Instruments — the layer between truth and you

**Reactor trips, alarms and nearly every automatic action read instruments, not true state.** §11.0 lists the exceptions.

### 10.1 What an instrument does to a value

In order: **first-order lag → noise → range clipping → active failure**.

| Property | Notes |
|---|---|
| **Lag** | Per instrument, in simulated seconds (Tavg 4 s; primary pressure 0.5 s; power range 0.1 s) |
| **Noise** | Per instrument sigma, sized so visible jitter is roughly 0.3–0.6 of the readout's display step |
| **Range** | Hard clip. A gauge pegged at its limit **cannot cross it** — which is why trip setpoints must sit inside the range |
| **Failure** | `stuck` · `drift` · `noisy` · `dead` |

Noise is **not** simple white noise. It is a correlated random walk with a configurable correlation time, so readings *wander* rather than jumping the full width of their band between samples — and it **tapers with signal**, so a secured pump's flow indication sits at a still zero instead of hunting around it.

> **NOTE — where damping lives.** Measurement noise (the sensor wobbles, the process is steady) stays uncorrelated in the plant model, and the calm look of the board comes from the **indicator's own damping**, which is a display property. That damping is heavy while a reading is steady and light as soon as it really moves, so a steady number holds still and a moving one keeps up (at high clock speeds each update covers many seconds of plant time, so the numbers move more); steam generator level keeps a light fixed damping, because its wobble is boiling, not the sensor. The board, the strip chart's number rows and the Indications tab show the damped number. Alarms, trips and walkthrough checks use the undamped one. Process noise — where the thing genuinely is moving, as narrow-range SG level genuinely does — is correlated in the plant, because a controller really does see it. Damping *that* at the indicator would be lying about the plant.

### 10.2 Derived indications inherit their inputs' faults

**Subcooling margin is computed from the instrument pressure and the instrument temperature** — never from truth. It therefore inherits their lag and any failure. This is deliberate and it is the whole TMI lesson: subcooling margin is the most trustworthy single number on the board *and* it is still an instrument.

**The temperature side reads the hotter of two channels (Rev 13): the loop bulk and a core-exit thermocouple.** At power the core exit is hotter than the loop average (610 °F (321.1 °C) against 580 °F (304.4 °C) at full power), so the margin is worked out from the core exit and reads about 43 °F (23.9 °C). Over an uncovering core the exit channel reads the steam superheating against the exposed cladding, so the margin goes hard negative and **SUBCOOL LOST** lights while the bulk — by then quenched cold by injection — would have read comfort. This is the post-TMI inadequate-core-cooling instrumentation, as required: the indication "must cover the full range from normal operation to complete core uncovery", displayed as "the highest of all operable thermocouples" (NUREG-0737, Item II.F.2 and its Attachment 1; the channel's 200–1800 °F range is that attachment's figure). Being an instrument, the thermocouple can fail like any other — a channel failed low hands the margin back to the loop average.

### 10.3 The PORV indicator reports the command, not the valve

The indicator shows **commanded** state. A stuck-open PORV with a "closed" indication is not a bug and not an instrument failure — it is the plant as built, and it is the flagship deception.

### 10.4 Automatic controls sense through instruments too

The AFW level-hold valve, the CVCS charging servo and its level program, the steam-dump Tavg program and the atmospheric dump valve's automatic relief all read **indications**, one step old. A failed transmitter mis-programs the automatics exactly as it misleads the operator.

### 10.5 Shrink and swell — on the gauge, driven by steam flow

The steam generator's narrow-range level is measured in the **downcomer**, and the downcomer
reads more than the water in the shell. When steam flow rises, indicated level rises for a while
(**swell**); when steam flow drops, it falls (**shrink**). The water inventory has not changed
(WAT 05 §5.2.3, NRC HRTD ML11216A094).

**How it is modelled.** The shell is still one lumped volume with no downcomer (§8.1), so the
effect is put on the **gauge**: the narrow-range indication is shifted by a band-pass of the
steam leaving the generator. The shift builds over about 5 s and fades over about a minute, so a
fast change shows it and a slow ramp hardly does. The true inventory (the shell's mass, and the
level the INDICATIONS true-value overlay draws from it) does not take it, and the **wide range
does not move** (WAT 05 §5.4.11). Reactor power is not an input; rods moving at steady steam
flow do not move the gauge.

**Sizes, measured on this plant** (worst case of indicated minus true, in points of narrow range; the gauge's own
fall is larger or smaller because the true level also moves): a load cut from 100 to 15 MWe about **22**; 100 to 50 MWe about **9**;
opening the atmospheric relief valve at 10 MWe lifts it about **3** (2.6 on the board with sensor noise, 2.2 noise-free); a turbine trip at 10 MWe dips it about **3**. The size is fitted to
the source's own plotted load cuts (about 45 points of shrink for a rapid drop equal to full steam
flow) and is **not stated in any source** — treat it as approximate.

**Where this plant departs.** On the source plant a full-power trip takes the level **below the
bottom of the narrow range**. Here it bottoms at about **38 %**: this plant holds its level at
65 % (the source plant holds 44 %), and its steam dumps take about 30 % of rated steam within about
three seconds of the turbine trip, so steam flow never falls to zero. The low-low level (17 %) is not reached by
the shrink, so the auxiliary feed start after a trip comes from the low-Tavg feedwater isolation
instead (a declared departure of its own, **09**).

**Why the feed controller cares.** A load increase raises steam flow *and* momentarily raises
indicated level, so the level signal argues for less feed just when more is needed. The
controller carries a five-second lag on its level input to ride this out (WAT 05 §5.3.2), and the
steam-flow-minus-feed-flow term leads for the first seconds. After a full-power trip the shrink
still pulls extra feed in before the feedwater isolation shuts it — the direction is the source's own
(WAT 05 Transient 5.11 item 10: the level control system "increases feed flow in response to (1) the
increase in steam flow with steam dump actuation and (2) the steam generator level error (level <
setpoint) resulting from the trip-induced shrink"). **The size is not sourced.** Measured on the full
stack after a full-power turbine trip: the true level peaks at **89.7 %** at about 70 s, **0.3 points under
the 90 % high-high (P-14) level**, against **68.9 %** before the shrink was steam-flow driven; the lowest pressure is **2039 psia (14.06 MPa)**,
against 2060 psia (14.20 MPa) before. The other figure, **85.5 %** (was 70.4 %), is the peak after a *manual scram* ride, a different event; at 300 s after the turbine trip the true level is back to 75.1 %. The coolant cools a few degrees further. With a different feed lineup the peak moves: treat 90 % as the order of magnitude, not a measured prototype figure.

**Not modelled:** the shrink a rapid increase of cold feedwater causes at low power, and the extra
water a real generator carries at no load for the same indicated level.

### 10.6 Log-scale nuclear instruments

Source range (counts/s) and intermediate range (chamber amps) carry their lag and noise **in the log domain**, so a decade of lag is a decade at any level and noise sigma is in decades. With its high voltage de-energised (the P-6 block taken) the source range has no reading, and the SOURCE RANGE tile shows a dash.

### 10.7 RCS loop flow — and why the trip that reads it changed

Until 2026-07-29 the **low-flow reactor trip read true flow**, because no flow instrument had ever been built. It was the last reactor trip that did, and it meant the single most safety-significant trip could not lag, could not drift, and could not be fooled — so it could not be *taught*. It now reads `loop_flow`, an ordinary instrument with lag and injectable failures, and **every reactor trip on this plant now reads an indication**.

**RCS Loop Flow** is modelled on the real measurement: **elbow taps** on the crossover-leg 90° elbow, reading the differential pressure between the inner and outer radius of the bend, with ΔP ∝ flow². Nothing is inserted into the flow path. Real accuracy figures for this channel are ±10 % absolute, with trip-point repeatability around ±1 %. The cooldown (Residual Heat Removal, RHR) system takes its water from the hot leg and returns it to the cold leg, so that water does not pass the taps: with the pump off and the cooldown system cooling the plant, the gauge reads about 0.

The **setpoint is 87 % of rated, blocked below P-7 (8 % power)**. Measured on this plant, an RCP trip from full power: indicated flow crosses the setpoint at **3.7 s**, the trip fires at **4.6 s** on the sourced one-second delay, and the core **never voids at all** — peak void fraction **0.000**, indicated subcooling bottoming at **38.4 °F (21.3 °C)**. The trip does its job with margin to spare, which is the un-dramatic answer and the true one.

**One departure remains, and it is deliberate: this plant has ONE flow channel**, where a real Westinghouse unit has **three detectors per loop and trips on 2-of-3**. That follows from the plant being single-loop and from every other protection function here being single-channel too — but be clear about what it costs, because it is the thing this event is built to teach:

> A **stuck-high flow transmitter defeats the low-flow trip completely.** Measured with the channel frozen at 100 % and the pump tripped: **RCS Flow - Low never actuates at all**, and what stops the event is **Overpower ΔT at about 10.5 s** — a different channel, a different instrument, catching the *consequence* rather than the cause. 2-of-3 coincidence exists precisely to stop one lying transmitter from doing this.
>
> **Note what this plant does NOT do**, because the difference is the point: the core still does not void (peak 0.000) and peak fuel reaches **1292 °F (700 °C)**, far below any damage threshold. The ΔT protection is fast enough here that a lying flow channel costs about six seconds and a different trip, not a damaged core. On a plant with weaker ΔT protection the same lie is far more expensive.

*(These two figures are read from the protection layer directly, which is where the trip logic lives; the board's own channels are published through the reused instrument layer and are one step removed from them.)*
### 10.8 Pressurizer pressure is ONE channel too — and its two failure directions do opposite things

**DECLARED SIMPLIFICATION**. **This plant carries one pressurizer-pressure channel.** A real Westinghouse unit separates the *controlling* channel from the *protection* channels and acts on coincidence, so one lying transmitter can neither cause nor defeat a protective action:

> "The same sensors (PT-429, PT-430, and PT-431) provide input to the Pressurizer Pressure-High and -Low trips and the Overtemperature ΔT trip with the exception that the Pressurizer Pressure-Low and Overtemperature ΔT trips also receive input from PT-449. Since the Pressurizer Pressure channels are also used for other control functions, **the actuation logic must be able to withstand an input failure to the control system**, which may then require the protection function actuation, and a single failure in the other channels providing the protection function actuation." — Ginna Technical Specification Bases B 3.3.1 (ML20339A221); the Pressurizer Pressure-Low LCO requires **four** channels.

The training manual for the same failure makes the separation visible: on a real unit the controlling channel failing high sends the *control* system to maximum spray while "the decreasing pressure on **the three 'good' channels** is lowering the Overtemperature ΔT trip and runback setpoints" — the protection keeps telling the truth and eventually trips the plant (Westinghouse Technology Advanced Manual, WAT 05 *Transients*, ML11216A094, Transient 5.41, *Controlling Pressurizer Pressure Channel Fails High*, p. 5-131).

**Here there is no second channel to be right.** This is the same departure §10.7 declares for RCS loop flow, and it is the wider one, because more hangs off this channel than any other on the board:

| What reads the pressurizer-pressure channel | What it does |
|---|---|
| Heater and spray proportional ladder | Holds pressure on the operator's setpoint |
| **PORV automatic lift**, at setpoint **+100 psi (+0.69 MPa)** | The first stage of the relief ladder (§7.4) |
| **Pressurizer Pressure — High** reactor trip | Trips the reactor |
| **Pressurizer Pressure — Low** reactor trip | Trips the reactor |
| **Safety injection on low pressurizer pressure** | Starts injection; sheds the pressurizer heaters |
| The pressure term of the **Overtemperature ΔT** setpoint | Biases a different trip |

Indicated subcooling margin inherits it as well (§10.2).

**What this does NOT reach: the code safety valves.** They read **true** pressure unconditionally and lift at **2485 psig (2500 psi absolute / 17.24 MPa)**, with no isolation and no operator lever (§7.4, §11.0). **A lying pressure channel costs this plant the FIRST stage of its relief ladder — not its overpressure protection.**

#### What each failure direction actually costs

Measured 2026-12-10, full stack (control, service and instructor layers), initial condition *hot full power*, instrument seed 7, sampled every 0.5 s. The event is the sourced overpressure case — a complete loss of steam load with **no** anticipatory reactor trip (Ginna UFSAR ch15 §15.2.2): turbine tripped, main feedwater lost, steam dump closed.

| Pressure channel | PORV lifts? | High-pressure reactor trip? | Code safeties? | Peak TRUE pressure |
|---|---|---|---|---|
| **Healthy** | yes, at **4.1 s** | **yes, at 6.6 s** | never lift | **2421 psi (16.69 MPa)** at 7.6 s |
| **Dead** (rails to zero) | no | — the plant already tripped at **2.1 s** on pressurizer pressure **LOW** | never lift | **2300 psi (15.86 MPa)** at 3.8 s |
| **Stuck** at its healthy 2238 psi (15.43 MPa) | **no** | **no** | **lift at 7.0 s** | **2500 psi (17.24 MPa)** at 10.4 s |

**The two failure directions are not symmetric, and that is the lesson.** A channel that fails **low** is fail-safe on this plant: measured on an otherwise healthy plant at full power with no other fault, a dead pressurizer-pressure channel **trips the reactor at 2.0 s** on pressurizer pressure low, actuates **safety injection**, and **sheds the pressurizer heaters** — before anything else has happened. What the operator gets is a violent, obvious and entirely spurious event.

A channel **stuck at a plausible number** is the expensive one. Nothing annunciates, the gauge reads normal, and the two automatic actions that would have answered the transient — the PORV lift and the high-pressure reactor trip — are both blind, because they are the same channel. The plant rides about **80 psi (0.55 MPa)** higher than it otherwise would and parks on its code safeties. That is where a single-channel design ends up when its single channel lies, and it is exactly the single failure the Technical Specification Bases quoted above requires a real plant's logic to withstand.

#### What the player sees

The **PZR PRESS** gauge sits still. **PORV OPEN never annunciates**, because the valve genuinely never opens. What moves is everything that is *not* on that channel — average coolant temperature, steam pressure, pressurizer level, and the code-safety indication, which comes up at 7.0 s in the case above. **The instrument that is lying is the one that looks calmest**, and the symptom is not any single reading but the pressure, level and temperature channels ceasing to agree with one another.



---

## 11.0 What reads a gauge, and what does not

Almost all automatic protection acts on the gauges. Reactor trips, safety injection, isolations and the automatic lift of the pressurizer relief valve read instruments, so a failed instrument fools them. Three things act on the real condition, and no failed gauge changes them: the code safety valves, which are springs; the turbine trip on low condenser vacuum, which is a mechanical diaphragm; and the interlock that shuts the steam dumps when the condenser is lost.

Setpoints are listed in `09_SETPOINTS_LIMITS.md`.

---

## 12.0 Deliberate simplifications

Each of these is intentional, acceptable for the educational purpose, and stated so you can judge when it matters.

| # | Simplification | What it misses | Does it change what you should do? |
|---|---|---|---|
| 12.1 | **Point kinetics — no spatial flux** | Local power peaking, axial tilts, flux redistribution on rod motion | **No** for this plant. The mechanisms are faithful; only spatial *magnitude* effects are absent. |
| 12.2 | **One lumped loop, one SG, one RCP** | Loop-to-loop asymmetry, individual SG isolation, single-loop transients | **No** — the plant genuinely *is* single-loop by design. This is the SLS-100's identity, not a compromise. |
| 12.3 | **Six-group decay heat** | Against the published curve for fuel that has run 3.7 years: up to 15 % high in the first three days, within 10 % from 3 to 90 days (§4.5); not checked past that | **No.** Decay heat exists, demands cooling for hours, and drives every long transient. |
| 12.4 | **Natural-circulation MAGNITUDE is fitted, not sourced** | The mechanism and its scaling are sourced (WTSM 3.2.6.3, ML11223A213); the flow **coefficient** is fitted to this plant's own energy balance, because no primary for the magnitude could be obtained. The "2–5 %" this manual quoted before was uncited inherited prose and is **not** the anchor | **Minor.** The lessons that depend on natural circulation — that a loss of offsite power is survivable, that it needs a liquid loop, and that it still needs a heat sink — are all shape, not scale. Do not quote this plant's percentage as a real-plant figure. |
| 12.4b | **A cold leg break passes the critical flow of a uniform mixture, not the Moody flow** | 10 CFR 50 Appendix K I.C.1.b requires Moody's model for licensing, with a coefficient of 0.6 to 1.0 on the break area. Moody lets steam slip ahead of the water; this plant keeps the two at one speed (homogeneous equilibrium), with the coefficient at 1.0. The **reactor coolant pump seal leak** follows the same law. A **steam generator tube rupture** does not choke: it follows the square root of the pressure difference, which passes up to 1.2 times the critical flow for under a minute and about 1.02 times after that | **Know which way it errs.** For water at its boiling point at 1000 psi (6.895 MPa), Moody passes about 1.5 times what this break does; for steam or well-subcooled water the two agree. The break weakens as the plant depressurizes. With the loop stopped, the hole takes water while the cold leg's level stands above it, and steam once it is below. **With the coolant pump stopped, a break of about 70 % or more still damages fuel here** even with every injection train working; that overstates a real plant. Measured with the pump stopped at 1 minute: 70 % damages fuel in about 32 minutes, 65 % does not. While the pump runs, the fuel stays cool at every size. The 70 % also needs the charging pump running and electrical power on: with the pump stopped and charging off, a 65 % break damages fuel in about 39 minutes, and with a blackout over the first 10 minutes, which stops the pump, a 70 % break does in about 30. Do not read a time-to-empty off this plant as a real-plant figure. |
| 12.4c | **Water-solid: spray stops working and pressure turns stiff** | When the pressurizer is full of water there is no steam left to squeeze or condense. **Spray does nothing**, because it works by condensing steam. The heaters still heat the water they sit in, and the water swells. Any water added or warmed has to compress the water already there, so a small change moves pressure a long way. The relief valve and the safeties pass water instead of steam | **Yes, and it is the lesson: going solid costs you the pressurizer as a pressure controller.** Spray cannot lower pressure, and the relief valve becomes your pressure control whether you wanted it or not. Do not read the relief valve's cycling *rate* as a real-plant figure. |
| 12.4d | **Containment spray, the fan coolers and the steam-line isolation that goes with them are BUILT — auto-only, sourced** | Two anchors are still **sourced**, unchanged from before: Ginna UFSAR ch15 (ML20339A101) **1.0 × 10⁶ ft³ net free volume**, scaled to this plant on the CVCS volume ratio, and the initial condition **125 °F (51.7 °C) at 0 psig (14.7 psi, 0.101 MPa absolute)**, Ginna's normal operation (UFSAR ch6 §6.2.2.1.2.2, *"Normal operation atmosphere conditions are 125 °F ... and pressure of 14.7 psia"*; owner ruling 2026-12-15). The licensing analysis starts at 1.0 psig (TS Bases B 3.6.4, *"The initial pressure condition used in the containment analysis was 15.7 psia (1.0 psig)"*), a conservative bound; this plant starts where the plant is operated. **What is newly sourced, all Ginna documents**: WTSM 12.3 (ML11223A310) — safety injection backs up on **3.5 psig (18.1 psi absolute / 0.125 MPa)**, *"cannot be blocked by the operator"*; the high-high at **30 psig (44.7 psi absolute / 0.308 MPa)** starts containment spray AND shuts the main steam isolation valve, one bistable, two consumers. UFSAR ch15 Table 15.6-18a / 15.6-11H and TS Bases B 3.6.6 (ML20339A221) give the capacities and the licensed post-single-failure configuration this plant carries (HR9): **one** spray train (of two, 100 %-capacity each) at **1800 gpm (6.81 m³/min)** of **50 °F (10 °C)** refueling-water-storage-tank water, **28.5 s** response; **two** fan units (of four) credited on **any safety injection** — not a containment setpoint of their own — **44 s** response. **All four fan units run at power** (owner ruling 2026-12-12; UFSAR ch6 Rev 29, ML20339A065, §6.2.2.1.2.1: *"all four CRFC units during MODES 1 and 2"*; the TS Bases B 3.6.6 floor is *"at least two fan units are typically operating"*; §6.2.2.1.2.3: service water *"throttled for containment temperature control purposes"*), holding the building at the sourced 125 °F (51.7 °C) normal condition; they stop in a station blackout like the realign. The realign changes service-water flow, not the unit count, so it keeps all four running (the credited two is the licensed single-failure analysis, not a fan trip). **Five declared simplifications, none of them hidden inside the sourced numbers:** (1) **spray runs indefinitely** — no refueling-water-storage-tank inventory node exists (the same omission injection already carries); the anchor plant's 184,950 gal would feed one pump about 103 minutes before the switchover to sump recirculation this engine does not model; (2) **spray efficiency is 1.0** — drops are assumed to reach thermal equilibrium with the atmosphere, optimistic, and this does **not** cancel item (3); (3) **the structural heat sinks are BUILT** (#799, owner ruling 2026-12-15, *"Add the containment heat sinks"*): the fifteen exposed rows of Ginna UFSAR ch6 (ML20339A065) Table 6.2-19 — **144,018 ft² (13,380 m²)** of insulated and bare liner, concrete, refueling-cavity stainless and crane, beam and grating steel, layered as the table gives them, scaled to this plant on the free volume — with Table 6.2-20's conductivities and volumetric heat capacities; the five sump rows are left out because the licensing model treats them as submerged. Heat reaches them on the **Uchida** condensing coefficient, NUREG-0800 SRP 6.2.1.5 (ML052070492) BTP CSB 6-1 Table 3, **2 Btu/hr-ft²-°F (11 W/m²·K)** at 50 lb of air per lb of steam up to **280 (1,590)** at 0.1, taken at 1.0×, not the SRP's 1.2× minimum-pressure multiplier; Ginna's own model uses GOTHIC's diffusion-layer correlation, which has no closed form here. Uchida **understates** what the walls take while a break is violent, so peaks still read somewhat high. The energy the atmosphere loses is the energy the slabs hold, to 1 part in 10¹³, and comes out as condensate (0.97× the latent heat, `run_pwr2_ctmt_hsink`). Measured on the large cold-leg break at full size from full power, the walls take the peak from **41.6 psig (0.388 MPa absolute)** down to about **34 psig (0.34 MPa absolute)**. Integrated to the peak, the walls hold 0.85–0.89× of what the Uchida film would pass against their own face temperature, at every break size tried — the uptake is conduction-limited, so a factor of two on the coefficient moves the peak about 1 psi. The licensed 55.42 psig is a double-ended hot-leg rupture; this plant's `large_loca` at full severity is a 20 cm² (3.1 in²) hole, 0.75 % of a double-ended cold leg, so the comparison bounds it and no more, under Ginna's licensed **55.42 psig, 285.0 °F** (ch6 §6.2.1.2.2.8); the inside steam line break from full power, 100 %: **69.1 psig (0.578 MPa absolute)** (Ginna's licensed limiting steam line break: 59.6 psig, ch6 §6.2.1.2.3.11, with the intact generator isolated). A 5 % break (0.16 in² (1.0 cm²)) from full power trips the reactor on **overtemperature delta-T** at 65 to 70 s, starts safety injection on low pressurizer pressure at about 85 s, and only then brings containment to 3.5 psig, at about 97 s; (4) **the fans' sink temperature is the 125 °F (51.7 °C) normal condition, not the sourced 30 °F (−1.1 °C) service water** — deliberate, and it doubles as the normal-operation temperature controller: with no normal heat load from hot piping (the load the UFSAR says the fans are *"sized to remove"*; no source gives its size), a service-water-keyed term would drag a recovered containment about 95 °F (52.8 °C) below its documented resting point. With no break, the fans therefore remove nothing and an intact containment sits at 125 °F (51.7 °C) and 14.70 psi (0.1013 MPa) on every start; (5) **exactly one fitted constant in the whole build**, the fan-cooler heat-transfer coefficient. UFSAR ch6 §6.2.2.1.1.2 now gives one unit's accident duty — *"a minimum heat removal capability of 54.6 x 10⁶ Btu/hr with containment conditions of 74.7 psia, 286 °F saturated steam and air mixture"* with 80 °F service water (16.0 MWt), later reduced by an unprinted bounding value — and the fit gives **45.8 × 10⁶ Btu/hr (13.4 MWt)** per unit at the same 286 °F, 84 % of the printed minimum; it was not moved (owner decision pending). Measured on the large break, spray peaks at 8.4 MWt and the four fans at 6.4 MWt, the order GEND-061 gives (*"Heat transfer from the containment atmosphere to containment sprays is rapid compared to heat removal by containment coolers"*). Still absent, unchanged: sump recirculation and sump geometry (`containment_sump_pct` stays an honest display scale, not a level), and **recombiners**, the whole hydrogen half (§12.4e). There is still no design or failure pressure beyond the sourced 59.7 psig limit — NUREG-1431's bracketed `[44.1] psig` template value is still declined | **The building holds.** Large cold-leg break from full power: containment peaks at **34 psig (0.34 MPa absolute)** about 7½ minutes in, 25 psi under the 59.7 psig limit. The reactor trips at 6 s and safety injection starts at 9 s. High-high pressure shuts the main steam isolation valve at about 5 minutes, and spray arrives about 28 s later. With the coolant pump running the rods stay cool: at most about 17 % of the core stands out of the water, for moments, at about 8 and 20 minutes. **In a station blackout none of it delivers** — spray and the fan coolers are AC loads and stay dark. **The main steam isolation valve is NOT an AC load and still shuts** — the one piece that survives a blackout. There are still no containment controls on the board — automatic only, by design, so the player is not handed controls with nothing to teach — so there is nothing to operate from the panel; the annunciators (**06** A36–A39) and the Physics tab are the window. Do not read the psig values as a licensing calculation. |
| 12.4e | **Hydrogen is generated and it ACCUMULATES — nothing removes it, and it never burns** | The generation is real and sourced, and that half is unchanged: hydrogen comes from the same Baker-Just reaction event as the cladding oxidation heat — Zr + 2 H₂O → ZrO₂ + 2 H₂, two moles of hydrogen and 190 kJ per mole of zirconium (GEND-061 §4.3; 10 CFR 50 Appendix K mandates Baker-Just for *"hydrogen generation"* by name) — so the inventory and the heat cannot disagree. `ctmt_h2_pct` counts only the hydrogen the primary has **vented** to the building through the relief valves or a break (§12.4f), as a share of the gas the building holds. Nothing in it is fitted. What is **NOT BUILT**: the **recombiners** (`ctmt_recomb_demand` / `ctmt_recomb_active`, registered statics, permanently false — existence is sourced, WTSM 5.0 and NUREG-0737 II.E.4.1, but no capacity figure exists in any lane's corpus) and the **burn** (`ctmt_h2_burned`, a registered static **0**). Hydrogen on this plant reaches the flammability limit and **does not ignite**, so there is no ignition point, no consumed fraction, no pressure spike, no gas-temperature excursion and no one-time latch left to declare. The **4.1 v/o** lower flammability limit is still live as an ALARM and is alarm-only — nothing actuates on it (**09** §5.0) | **Know what is lost and what still teaches.** Lost: TMI-2's burn, the single sharp spike the crew first read as electrical noise, and the slow-tail lesson the recombiners carried. What remains is the harder half and it is honest — **hydrogen accumulates and there is nothing in the building that removes it.** Measured from full power on a station blackout with aux feed failed: the core starts to uncover at 1 h 22 min, the fuel is damaged at 1 h 44 min, and the cladding reaches its 3362 °F (1850 °C) hold in under two hours with 19 % of it oxidized. Containment hydrogen is only 0.9 % at 3 hours and 1.0 % at 4, because most of it is still in the reactor coolant system, and it never reaches the 4.1 % alarm. The simulation keeps running after fuel damage. **Generation is strongly path-dependent, because the reaction self-gates on temperature, and knowing which paths reach it is the operator-relevant part.** At 572 °F (300 °C) the Baker-Just law integrates to 0.07 mg/cm² in a *year*, so a path whose cladding stays near the coolant makes no hydrogen whatever. The Three Mile Island start does get there: with aux feed opened at 8 minutes containment hydrogen is 0.24 to 0.28 %; with it never opened, about 3.2 % at 200 minutes. Neither reaches the alarm. Do not quote this plant's hydrogen percentages or its clock as real-plant figures. |
| 12.4f | **Hydrogen in the primary — a lumped gas that takes room, adds pressure and blankets the steam-generator tubes (2026-12-11)** | **Built, small and declared.** The source is the same oxidation as §12.4e: Zr + 2 H₂O → ZrO₂ + 2 H₂, two moles of hydrogen per mole of zirconium (GEND-061 §4.3). Only the hydrogen made with the cladding at or above GEND-061's onset — *"very little hydrogen is generated until zirconium temperatures exceed"* 1200 °F (648.9 °C) — becomes gas; below it the reaction still integrates (measured 0.86 g an hour at full power) and that normal corrosion hydrogen stays with the cladding and the coolant, so a healthy plant is unchanged. **Where it goes:** GEND-061 §4.3.2 — *"The large regions of the RCS that held hydrogen during the accident are the reactor dome, pressurizer, hot legs, and the upper sections of OTSG-A and OTSG-B."* Here the gas follows the Piston Model (NUREG/CR-5855 App. B, validated there against the Semiscale S-NC-6 test): steam compresses it into a *passive* region of the steam generator that condenses nothing and sits at the **secondary** temperature — first the gas space above the cold-leg loop seal, then the outlet plenum and tubesheet, then the tubes from the outlet side back, each tube length it fills shortening the condensing length. Past the generator it fills the vessel head, upper plenum, hot leg and the rest, each up to 90 % of its volume, an ideal gas taking a node's **steam** room before its water. Its volume is solved inside the pressure solution, so **the plant pressure is the total pressure, steam plus hydrogen** — GEND-061 reads the TMI-2 data the same way: *"any difference between the system total pressure and the steam pressure can be attributed to the presence of a noncondensable gas"*. **How it leaves:** with the steam the relief valves and a break discharge, in proportion to its share of the steam space; with the water a break takes, in proportion, out of the gas standing in the broken leg (2026-12-22); gas the loop has no room for leaves through any open path at once. A ruptured steam generator tube carries none away: that gas stays in the primary. What leaves is what the building's hydrogen (§12.4e) now counts. **The blanket:** with the reactor coolant pump stopped, the tube length the gas fills past the outlet plenum stops condensing (the Piston Model's area law). | **Declared simplifications, each with its direction.** (1) **The outlet plenum and loop-seal gas space are not nodes.** The plenum's volume, 0.2035 of the tube bore, is taken by ratio from H. B. Robinson's per-loop input deck (NUREG/CR-5855 Fig. B-5); the loop-seal gas space is half the crossover, which no source sizes. (2) **Forced flow sweeps it**: no blanket and no passive region with the pump running. (3) **Not in the pressurizer** (a separate volume in this engine), though TMI-2 held some there. (4) **One mixture for venting, a stratified one for the blanket.** (5) **No dissolution and no recombination in the coolant.** **This is a U-tube plant, and that decides what hydrogen does here.** A U-tube generator tolerates gas: pressure rises only until the tube length still condensing carries decay heat (NUREG/CR-5855 §3.3.2; FLECHT SEASET, NUREG/CR-4167). TMI-2's climb from 603 psig at 06:12 to 2,119 psig at 07:12 (GEND-061 Table 4-1) belongs to its once-through generators — NUREG/CR-5855 calls that effect *"opposite to the effect observed for the U-tube steam generators"* — and GEND-061 offers hydrogen blocking for it only as *"One explanation for this behavior"*. So neither that climb nor a superheated hot leg is a target for this plant. **What it does on this plant, measured.** On the Three Mile Island start with the 1979 actions (feedwater opened at 8 min), the core makes about **20 kg (45 lb)** of hydrogen by 2 h 40 min, 22 % of the cladding, against TMI-2's ~460 kg on a core with about 11 times the zirconium (GEND-061: 9,400 kg oxidized in the upper core, ~40 %). It fills 85 % of the condensing tube length, and **pressure holds near 1,027 psia (7.08 MPa) after the block valve shuts**, the hot leg at saturation. With injection restarted the pressurizer fills against the trapped gas, pressure reaches about **1650 psi (11.38 MPa)** and is still 1500 to 1540 psi (10.3 to 10.6 MPa) an hour and a half later, and **RCS INVENTORY peaks at 90 %**: the gas holds room the water would fill, so a 100 % inventory is out of reach while it stays. The core stays about half uncovered until injection is restarted. **No gauge reads primary hydrogen**, on this board or a real one; the player sees it as pressure, as the steam-generator heat sink weakening, and on the core-exit thermocouples. The Physics tab's truth row shows it. |
| 12.5 | **Pressurizer is a two-region vessel with ONE calibrated interface constant** | Flash evaporation, condensation and subcooled surge into the steam space are computed by a real two-region energy balance (§7.1); what is calibrated rather than derived is the interface's 30 s time constant — fitted to one sourced case, Ginna UFSAR Table 15.2-1 Case 2 — and the shell's condensation film. | **No.** The TMI-critical level rise during voiding falls out of the mechanism itself, and the one fitted constant is declared where it lives. |
| 12.15 | **The heaters raise pressure somewhat faster than the sourced rating** | WTSM 3.2 (ML11223A213) rates the real heaters at 1794 kW, *"capable of raising the temperature of the pressurizer and its contents at approximately 55 °F/hr (30.6 °C/hr)"* — 0.23 psi/s (1.59 kPa/s) at the design point. This plant puts its scaled 157.8 kW into the two-region energy balance (§7.1). Measured at full power with every heater on and the spray shut, pressure climbs **0.32 to 0.33 psi/s (2.2 to 2.3 kPa/s)** | **No.** Pressure control is slow on both. Do not use this plant's rate to time a real pressurization. |
| 12.6 | **No sensor redundancy or voting** | Real plants use ~3 channels with 2-of-3 voting; one failed sensor cannot trip or block a trip alone | **Yes — instrument failures are *more* impactful here.** That is arguably better teaching, but it is not prototypical. |
| 12.7 | **Xenon has no spatial oscillation** | Xenon power tilts swinging around a large core over hours | **No** at this plant size. Total inventory suppression is modelled. |
| 12.8 | **Turbine and condenser are behavioural** | Stage efficiencies, feedwater heaters | **Partly.** The trips are sourced (20 inHg (67.7 kPa) low vacuum; loss of both circulating-water pumps) and the vacuum moves at the speed of the tube water. Electrical output falls as the condenser warms, on a straight line (§9.0); a real turbine's curve bends, so the gain on cold water is **overstated**. **Understated:** with the circulating water lost and the turbine and dumps off, nothing heats the shell, so the vacuum holds where a real one keeps falling (DESIGN_COMPANION §8.49). Measured from full power, turbine tripped, dumps shut, circulating water lost 10 minutes later: still 29.6 inHg (100.1 kPa) nearly two hours after that. |
| 12.9 | **The steam dump's load-rejection arm is all or nothing** | Load falling by 10 MWe or less, or no faster than 5 MWe a minute, gets no condenser dump at all, however hot the coolant gets; steam goes out of the atmospheric dump valve and a safety valve instead. The two limits, a 10 % step and a 5 % per minute ramp, are the sourced ones (WTSM 11.2, ML11223A294). Once armed it stays armed until AUTO is pressed, as in the source | **Yes — see the warning in §8.3.** On a slow load cut, hold Tavg on program with the rods. |
| 12.10 | **Boron chemistry is an idealised mixing model** | Blender dynamics, the VCT's level and gas space, real makeup-flow chemistry. **The VCT's and the charging line's boron HOLDUP is modelled** (§4 — a dilution takes minutes to reach the loop); their volumes are unsourced estimates | **No.** The rate is the mass balance's own: inflow × (tank ppm − reactor coolant ppm) ÷ mass, with the boric-acid tank at 2,500 ppm. Measured at full power and about 613 ppm: at maximum charging, about **0.22 ppm/s borating and 0.07 diluting**; at the normal charging rate, about **0.07 and 0.02** once it has run for 10 to 20 minutes, and less before that. Boration slows as you approach the tank, and dilution runs fast at high boron and slow at low. The grab sample takes a real **30-minute** lab turnaround. |
| 12.11 | **One control group and one shutdown group** | Multi-bank sequencing, programmed overlap, bank overlap indication, core maps | **Not for operating**, but the single bank carries the *whole* control worth, which is why its worth curve is deliberately flattened (§4.3). The two staggered control rods on the board are a drawing of this one bank's position, not two banks. |
| 12.12 | **Pressurizer level is geometric, not a calibrated span — and there is no surge-line/break flow split** | Reference-leg behaviour and a true narrow/wide calibration. Also missing: a **flow split** between the surge line and a loop break (WCAP-16009-NP-A §11-4-5), which gives a small loop break a *partial* level rise. Here level is the share of the vessel filled with liquid (§7.3), so a loop break simply empties the gauge | **Know the one behaviour it costs.** The Three Mile Island level deception works on the paths TMI-2 actually had — a discharge out of the pressurizer steam space, or a loop boiling with no break — where the gauge **pegs at 100 %** while inventory falls (§7.3). The partial rise on a *loop* break is not here: any hole in the loop drains the gauge. Note none of this applies to SG level, which *does* have a real narrow/wide window (§8.1). |
| 12.16 | **Final feedwater temperature is constant** | Real final feed temperature falls with load as extraction-steam heating fades; here it is 435.2 °F (224 °C) at every load — since Rev 14 the top of the Ginna UFSAR's 390–435 °F final-feed band, where the earlier 440.6 °F sat just above it — and the feedwater-heater train and moisture-separator reheaters do not exist as components. Loss-of-feedwater-heating — a standard overcooling transient — therefore remains unreachable, and part-load overcooling from cold feed is milder than the real plant's. **And below 363 psi (2.50 MPa) in the steam generator the sign inverts:** 435.2 °F feed is then *hotter* than the shell's saturated water, so main feed stops absorbing heat and starts adding it. Measured on a fast secondary blowdown from hot standby, the window is short and self-limiting — **0.7 to 2.6 MJ over about two minutes, peaking at 120 kW (0.04 % of rated)** — because the level controller shuts the regulating valve as the generator empties. It is a declared artefact of having no feedwater-heater train, not a mechanism to fly against. | No, on both counts. Overfeed and AFW cues read correctly; don't expect a feed-heater casualty to exist, and don't read the sub-363-psia sign flip as plant behaviour. |
| 12.17 | *Withdrawn: this plant reads containment pressure and acts on it* | — | See §12.4d. |
| 12.19 | **The steam-flow isolation setpoint is fixed, not programmed on turbine load** | The real setpoint slides with turbine load, so it stays sensitive at any power. Ours is a fixed fraction of RATED flow. | **Yes, at low power.** A break that is large *relative to the load* need not reach the fixed setpoint when the plant is well below full power, so it may not isolate automatically. At power the separation is wide and measured. Below about half load, treat the MSIV as your lever, not the plant's. |
| 12.18 | **The atmospheric dump valve's setpoint is sourced; its size is this plant's own** | Capacity is 9 % of rated steam flow (**09** §3.0), chosen by measuring what this plant needs: with the condenser lost and the coolant pump running it cools the plant to 350 °F (176.7 °C) in about 3 hours at up to 100 °F/hr (55.6 °C/hr). A valve of 5 % stalled at 378 °F (192.2 °C). Ginna's two valves, scaled by power, would be 10 %. The 1055 psi (7.27 MPa) setpoint is 1040 psig, 45 psi below the first safety, **and** sits inside Ginna's own ARV solenoid band (1005–1060 psig, UFSAR ch 10). Automatic modulation was already prototypical. What remains an engineering choice is the size and the single-valve lumping. | **One behavior still matters.** Losing the condenser does not start a cooldown by itself — AUTO caps steam pressure at the setpoint but the plant stays hot, so you must open the valve. And once open, it cools **much faster than the 100 °F/hr limit** — throttle it, and watch the cooldown-rate meter (**A34**). |
| 12.14 | **No turbine roll or no-load speed hold — and the overspeed trip therefore cannot fire** | The whole off-line half of a real startup: rolling off the turning gear, holding rated speed on no-load steam, and synchronising before the breaker closes. On a real EHC machine that is a *setpoint-and-rate* evolution (select 1800 RPM and an acceleration rate; SLOW takes ~30 min), not a hand-throttled one — see **04** PWR-N05. | **Yes, for one procedure and one trip.** PWR-N05's synchronisation is **one action**: the rotor goes from rest to 1800 RPM and picks up load in a single press of FOLLOW or MAN. And the **1980 RPM overspeed trip in §09 is configured but unreachable** — the rotor is either pinned at rated by the grid or coasting down, so nothing can drive it there. Do not read "no overspeed trip occurred" as evidence about a real machine. |
| 12.20 | **One `RHR` control stands for two alignments of one set of pumps — so the trainer REFUSES the align during injection, and that refusal is not a plant interlock** | A real plant runs the RHR pumps in two mutually exclusive lineups: **injection** (suction from the refueling water tank, discharge to the cold legs, heat exchangers **uncooled** — WTSM 5.2 §5.2.4.5, ML11223A220) and **shutdown cooling** (hot-leg suction through 8701/8702, heat exchangers on component cooling water — WTSM 5.1, ML11223A219, which calls the cooldown function *"independent of any engineered safety features function"*). It leaves the first for the second by hand, at the **sump swap-over on refueling-water-tank depletion**, and *"the cold-leg recirculation lineup is completed by opening the component cooling water supplies to the RHR heat exchangers"*. This trainer has **one** `rhr_active` flag for both lineups and **no refueling-water-tank inventory**, so it can never reach that swap-over — its accidents stay in the injection phase for ever. The refusal is therefore the model declining to be in two lineups at once. **It is not an interlock and is not presented as one**: no document in any lane's corpus gives 8701/8702 a safety-injection inhibit, only the pressure permissive and the autoclosure, both of which are modelled and unchanged | **Know exactly what it costs you.** What you lose is the *real* exit from a loss-of-coolant accident — long-term core cooling through the RHR heat exchangers after the swap to the containment sump — because the tank that triggers it does not exist here. What you gain is the honest half: **shutdown cooling is not available to you during an accident, and securing injection is the decision that opens it.** Measured before the fix, aligning RHR into a large break removed **8.8×** the plant's decay heat from heat exchangers that in that lineup have no cooling water, with the primary at **79 % void** — a centrifugal pump on steam. Do not read "secure injection and you get cooling" as the real plant's sequence; a real crew opens component cooling water to the heat exchangers, and securing injection is not what does it. |
| 12.21 | **The sourced 10 % step allowance is not modelled; LOAD always walks at RATE** | Ginna UFSAR chapter 10, section 10.1.2.1 (ML20339A040) allows the machine *both* a **10 % of full power step** and a **5 % of full power per minute ramp**, *"Similar step and ramp load reductions are possible"*. This plant walks every operator load change, up or down, at the turbine card's **RATE** (default **2 MWe/min**, 1 – 200 MWe/min; **09** §10.0). A step allowance would be a second regime needing its own measurement — 10 % of rated is 10 MWe delivered instantly — and one rule the operator can hold in their head was preferred. The 200 MWe/min ceiling stands for valve speed and is unverified (no stroke time in the sources). | **Know the one consequence.** At the default RATE small load changes take longer here than on the real machine — a 10 MWe change is five minutes rather than a step — so do not read this plant's ramp times as a dispatch limit. Raise RATE, or press **UNLOAD**, for a fast change (**03** §12.2). |
| 12.22 | **The BORON CHEM tile is a LIVE continuous boron reading, and a real control room has no such display** | **This is a DECLARED DEPARTURE from prototypicality, not a claim about real plants, and the source it departs from is unchanged.** Ginna UFSAR §7.7 (ML20339A027) states verbatim: *"There is no provision for a direct continuous visual display of primary coolant boron concentration."* No measurement weakens that, and none was taken against it — this reverses a **2026-09-03** decline that was made **on that citation**, and the reversal is a **weighting choice**: a control that produces a number 30 plant-minutes later, on a board where every other reading is instantaneous, and that exactly one authored step ever asked the player to press, loses more to player complexity than it buys in chemistry realism. What the tile now shows is the `boron_analyzer` channel — the same signal the boron dose controller has always used as its process variable, previously kept off every display. Measured over an hour of dilution at full power (65 to 68 ppm), the reading trails true loop boron by about 1 ppm, and by **3.7 ppm** at most. The SAMPLE button and the lab-turnaround model are gone from the board; the sample COMMAND survives, because a completed dose still uses it to re-baseline its totalizer. | **Only in what you may cite it as.** Operationally it is simpler, not harder: the target box is the ask, CHEM is the answer, and you can watch a dose converge instead of inferring it. What you must not do is read this board as evidence about a real control room — a real crew works boron from periodic samples and knows their number is hours old, and the habit of *dosing on a stale number* is the one thing this departure stops teaching. If you want that lesson, it is **03** §7.5's to tell, not the tile's. |

---

## 13.0 What is not modelled at all

If you expect one of these and cannot find it, it is not hidden — it does not exist.

**Containment and consequences**
- The containment **building** is modelled — one lumped air/steam volume over a liquid sump, on Ginna's sourced free volume and pre-accident condition (§12.4d). **Four fan coolers run at power** (UFSAR ch6 §6.2.2.1.2.1), so a small leak into the building levels off instead of climbing — an RCP seal leak at 5 %, 20 % or 40 % holds under the SI backup (**07** E23). **Engineered safeguards are auto-only and built**: safety injection backs up on the sourced **3.5 psig**, unblockable; the **30 psig** high-high starts containment spray (one credited train) and the fan-cooler safety realign (on any safety injection) and shuts the main steam isolation valve (§12.4d). **In a station blackout spray and the fan coolers stay dark** — both are AC loads — while the isolation valve, not a motor load, still shuts. **Recombiners are the one system NOT built**: no document in any lane's corpus carries a capacity for them, and the ruling that authorised spray/fans/isolation did not name them. Their contract fields (`ctmt_recomb_demand`, `ctmt_recomb_active`) are **registered statics**, permanently false, so the absence is visible in the plant's data. **Hydrogen is real and accumulates** — generated by the cladding oxidation itself and published as `ctmt_h2_pct` — but nothing removes it and **it never ignites**: `ctmt_h2_burned` is a registered static 0, so the one-time TMI-2-style burn is not modelled (§12.4e). The walls and internal steel absorb heat (structural heat sinks, §12.4d, 2026-12-15). Also still missing: sump recirculation and sump geometry, an oxygen ledger, local hydrogen pocketing and igniters. **There are no containment controls on the board in this build** — automatic only, by design; the annunciators (**06** A36–A39) and the Physics tab are the window.
- No fission-product release, no source term, no dose, no radiation monitors
- **The simulation keeps running after fuel damage**, but the only consequences it models are the melt holds of §5.5 and hydrogen (§12.4e). Everything beyond that is described in training commentary, never simulated

**Reactor physics**
- No spatial or nodal kinetics — no axial or radial power shape
- No fuel burnup, no cycle depletion, no reactivity drift over a cycle
- No spatial xenon oscillation
- No fission-product poisoning beyond xenon (no samarium)

**Thermal-hydraulics**
- Natural-circulation magnitude fitted rather than sourced (§12.4) — the mechanism itself IS modeled
- No boron plate-out, boron dilution accidents, or boil-off boron concentration (steam carries no boron in reality; the loss term here is lumped)
- No relief tank **level** indication and no vent to waste gas; the spray and its drain are modelled since 2026-12-17, automatic since 2026-12-18 (§7.5). The tank's pressure and rupture disc are modelled since 2026-12-12 (§7.5); its art lights while the relief line is indicated open (it follows the commanded-position lamp, not the true disc, since 2026-12-12, #943) and it carries no level

**Balance of plant**
- No turbine roll, no no-load speed hold, and no synchroscope — synchronising is one action and the generator breaker is not a separate control (§12.14, **04** PWR-N05)
- No feedwater heater train and no extraction stages
- No secondary chemistry, no condenser tube leaks
- No grid model — the grid is an infinite bus that accepts what you generate
- No electrical distribution model beyond station-blackout as a state

**Instrumentation and control**
- No channel redundancy or 2-of-3 voting (§12.6)
- No rod bank sequencing, overlap unit, or core map display

**Everything else**
- No multi-user operation, no accounts, no cloud state
- No protection-margin governor on time acceleration — fast-forward dropout (**02** §4.1) drops the clock on a trip, a new failure or a first alarm, and WARP lets go on a rate excursion, but nothing slows you for merely approaching a setpoint

---

## 14.0 How much to trust a number

| Class | Trust | Examples |
|---|---|---|
| **Structural** — fixed physical constants and real-plant setpoints | High | β and Λ, six-group delayed data, fuel damage/melt thresholds, PORV and safety setpoints, the 665 psi (4.585 MPa) accumulator arming pressure, the 440 psi (3.03 MPa) RHR block-open permissive and its 600 psi (4.14 MPa) autoclose |
| **Calibrated** — arbitrated by the physics acceptance suites | Directionally right, magnitude roughly right | Heat-transfer coefficients, decay-heat constants, dump and AFW capacities |
| **Compressed** — deliberately faster than reality for training | Right in behaviour, wrong in duration | The **cooldown depressurisation rate** — see §14.1 |
| **Indicative** — display flavour derived from normalised internals | Illustrative | The RCS flow conversion (**≈ 34 500 gpm** at cold-leg conditions — see the note below). **The charging, letdown and auxiliary-feedwater ratings left this class** and are now *Derived*: §6.3 carries them (26.3 gpm charging, 11.7 gpm letdown, 86.2 gpm auxiliary feedwater), each computed from this plant's volume or power against a sourced Ginna rate rather than read off a display scale |

> **NOTE.** The plant's absolute ratings — ≈ 300 MWt, ≈ 100 MWe, one loop, one SG, one RCP — are a **design choice**, not a measurement of any real unit. The SLS-100 is its own plant.

> **NOTE — loop flow.** The model computes a mass flow, from the pump, the friction round the loop
> and buoyancy: **3 590 lbm/s (1 630 kg/s)** at rated. The gpm figure is a conversion of it. The
> rated value follows from the plant's own design numbers: 300 MWt, a 610 °F (321.1 °C) hot leg, a
> 550 °F (287.8 °C) cold leg and 2235 psi (15.41 MPa) give a rise of 79 Btu/lb (184 kJ/kg) across
> the core.
>
> **A volumetric flow is meaningless without a temperature**, because the water expands as it
> heats: the same 3 590 lbm/s reads ≈ 34 500 gpm cold-leg, ≈ 36 100 gpm at Tavg, and
> ≈ 38 200 gpm hot-leg. This manual quotes the cold leg. **The mass flow is the unambiguous
> number** — quote that one if it matters.

### 14.1 The one Compressed rate left worth knowing by name

**Cooldown depressurisation is compressed, and it narrows one cue.** A real plant takes a good part of an hour to walk from the 1600 psig (≈1615 psi / 11.133 MPa) isolation point to the accumulators' 665 psi (4.585 MPa) cover gas. Driven at 50 % spray here, that band is crossed in about **7 plant-minutes** (the Shutdown Part 3 walkthrough). That is the entire window between the **SI ACCUM ALIGNED** annunciator (**06 PWR-A32**, moved from a bracketed 1000 psi template value to Ginna's 1600 psig, TS Bases B 3.5.1) coming in and the first accumulator discharge. At 30× time acceleration it is seconds of wall clock. **What this means for you:** isolate the accumulators on schedule below 1600 psig as the procedure says (**PWR-N15** step 3, **05** Phase C step C3) rather than waiting for the annunciator to prompt you, and slow the acceleration through that band. The cue is a backstop, not a timer you can run against.

---

## 15.0 Verifying a claim in this document

Everything here is meant to match the simulator as built. **Where this document and the board disagree, the board is right** — report it with **Feedback** in the top bar.

---

## 16.0 Related documents

- `01_GENERAL_DESCRIPTION.md` — the plant as an operator meets it; §8.0 summarises the simplifications this chapter details
- `02_SIMULATOR_USER_GUIDE.md` — using the trainer, time acceleration, free play vs missions
- `03_CONTROLS_AND_INDICATIONS.md` — every control and every gauge
- `09_SETPOINTS_LIMITS.md` — trips, actuations, alarms, normal values
- `08_ACCIDENT_TMI.md` — the accident this plant's deception mechanisms exist to teach
- `10_GLOSSARY.md` — terms and acronyms
