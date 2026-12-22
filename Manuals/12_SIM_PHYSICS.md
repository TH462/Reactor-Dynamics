# 12 — Simulation Physics & Model Scope

**Document:** PWR-SP-12  
**Plant:** **SLS-100** (Single Loop Simulated, ≈ 100 MWe / ≈ 300 MWt)  
**Revision:** 36  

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
| Spatial resolution | **None.** One core, one coolant loop, one steam generator, one turbine. Every quantity is a single lumped value. |
| Neutronics | **Point kinetics**, six delayed-neutron groups |
| Thermal-hydraulics | Coupled **lumped nodes** (fuel, cladding hot node, coolant, secondary) with tuned heat-transfer coefficients |
| Fluid properties | **Correlations**, not steam tables (see §5.1) |
| Integration | **Explicit Euler**, fixed step |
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

Systems are stepped **in a fixed order** (§3), and where two systems feed each other, the second one reads the **previous step's** value. One step is 0.02 s, so this is invisible in normal operation. It is the reason the model stays stable without iterative solving, and it is a real (if tiny) property of the plant you are operating.

The same principle is used deliberately in a much more visible way: **in-plant automatic regulators sense through their instruments, not through truth** (§10.4). The AFW level-hold valve, the CVCS charging servo and the steam-dump temperature program all read the *previous step's indication*. A failed level transmitter therefore fools the automatic controller exactly as it fools you.

### 2.3 Determinism

The same starting state plus the same commands always produces the same run — including the gauge jitter, which comes from a seeded pseudo-random generator whose state is part of every save. A rewind or a reload resumes the *same* run, not a similar one.

> **CAUTION.** Because instrument noise is one continuous stream shared by every gauge, the model is sensitive to *how many* random numbers are drawn per step, not just how large they are. This is a modelling constraint, not an operating one — but it is why gauge behaviour is reproducible to the digit.

---

## 3.0 The computation order

One 0.02 s step, **top to bottom in the order shown**. Understanding this order explains most "why did that happen before this?" questions.

The `#` column is the engine's own step number, which is not always sequential — inventory (9) is computed *before* pressurizer level (8) on purpose, so the level reflects this step's voiding rather than last step's.

| # | Step | Notes |
|---|---|---|
| 0 | Rod motion | Positions move *before* reactivity is read |
| 1 | Total reactivity | Rods + Doppler + moderator + boron + xenon + excess |
| 2 | Point kinetics | → new neutron power |
| 3 | Xenon / iodine | |
| 4 | Decay heat, then total core heat | `Q_total = P·(1 − f₀) + decay inventory` |
| 5 | Fuel temperature | |
| 6 | Coolant temperature, hot/cold legs, true subcooling | |
| 7 | Pressurizer pressure | heaters, spray, PORV, safeties, saturation |
| 7b | Loop pressure distribution | cold leg / hot leg / pump suction |
| 7c | RCP cavitation | from the suction-node margin |
| 9 | Primary inventory and voiding | CVCS, ECCS, accumulators, leaks, relief |
| 9b | RHR valve interlock, ECCS mode | |
| 8 | Pressurizer level | derived, not integrated (§7.3) |
| 8b | PORV tailpipe temperature | |
| 10 | Reactor coolant pump flow | spin-up / coastdown |
| 10b | Load mode | turbine load and coupled feed |
| 11 | Secondary: SG level, steam pressure and flow, feed and AFW | |
| 12 | Turbine and condenser | |
| 13 | Boron chemistry and mixing lag | |
| 14 | Exposed-cladding hot node, then damage/melt check | |
| 15 | **Instruments** | last — every gauge reads the state just computed |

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

Net reactivity is the sum of six terms:

| Term | Coefficient | In operator units |
|---|---|---|
| Core excess | `rho_excess` = 0.087544 | +8754 pcm, held down by boron/rods/xenon |
| Control + shutdown rods | worth 0.04068 / 0.03676 | 4068 / 3676 pcm (all RCCAs **7744 pcm**) |
| **Doppler** (fuel temperature) | A · ln(T / T_ref), T absolute; A = −0.0186 | **−1.83 pcm/°F** of fuel at hot zero power, **−1.08** at the full-power reference, **−3.2** at 122 °F (50 °C) |
| **Moderator** (density-shaped) | see §4.3.1 | **−1 pcm/°F cold → −3 pcm/°F hot** at operating boron |
| Boron (direct term) | 1.0 × 10⁻⁴ per ppm | ≈ **−10 pcm/ppm**, plus the density coupling below |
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
> **618 ppm** at full power. A real Westinghouse 4-loop at 100 EFPD runs **750 ppm** (the
> worked exercise in WTSM 2.2, ML11216A051). The difference is not an error and it is not
> hidden: our figure is *derived*, not fitted. Walk it from the one measured anchor — hot
> zero power, all rods out, **975 ppm** — and the terms are Doppler −990 pcm, moderator
> −186, control bank to its 92 % operating position −76, and equilibrium xenon −2500, for
> −3752 pcm net, which is 357 ppm at 10.5 pcm/ppm. 975 − 357 = 618, against the engine's
> 618 — the 14 ppm residual is the moderator term being linearised over that boron change.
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

> ρ_mod(T, B) = `mod_coeff` · (1 − B / 1400) · ( d(T) − d(T_ref) )

where *d* is relative water density (a cubic in °C fitted to IAPWS-IF97 at 2248 psi (15.5 MPa)).
The moderator temperature coefficient is the slope of that, so it **steepens on its own as the
plant heats** — because the density derivative does — and **weakens as boron rises**, because
boric acid expanding out of the core is a positive contribution that partly cancels the
moderator loss. Both behaviours are sourced to WTSM 2.1 *Reactor Physics Review* (ML11223A207)
§2.1.6.2 and Figure 2.1-8, which states that at 500 °F unborated water gives −17 pcm/°F, that
500 ppm gives −8 pcm/°F at the same temperature, and that above roughly **1400 ppm the
coefficient goes positive**. This plant peaks near 1100 ppm, so it never reaches that.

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
Mode 1 run took the reactor critical cold. **On the retired engine that ended in a source-range
high-flux trip, and on this plant it would again** (**09** §2.0: 1e5 cps, not blocked on a
shutdown plant — since 2026-09-26). The annunciators come first: with the control bank in,
**HI FLUX AT SHUTDOWN** at ten times the settled count rate (**06** PWR-A46); then **SUR HI** at
1 DPM and **SR HI FLUX** at 5e4 cps.

**Rod worth follows an S-curve** — least effective near fully in or fully out, most effective mid-core — with the peak deliberately flattened to about 90 % of the textbook curve. The reason is a teaching one: the single lumped bank carries the **full control worth that a real plant spreads over four banks**, so an unflattened curve made one step near the critical band worth far more than a real bank-D step.

**Boron reaches the core through the makeup path, not the instant you ask for it**. A boration goes to the charging pump suction and a dilution goes to the volume control tank (VCT) first — the real routing (WTSM §4.1.3.2, ML11223A214; a dilution's water must *"drain from the top of the VCT to the charging pump suction before it is pumped into the RCS"*). Both are modelled as mixing holdups that drain at the charging-pump flow: the charging line is about **1 plant-minute** at the normal lineup, the VCT about **9**. Measured on the full stack: a **+10 ppm** boration at full power moves the loop **+0.1 ppm** in the first 20 s (it was +1.0 before this change) and reaches the target about **8 minutes** after it starts; a **−20 ppm** dilution in Mode 3, Hot Standby moves the loop **0.1 ppm** in its first 2 minutes (it was 3.9), and the loop keeps diluting for about **half an hour after the blender stops**, because what is already in the VCT still has to come through. The dose is conserved — the loop ends at the target — and with the charging pump stopped the dose waits in the pipe. The VCT's liquid volume and the charging line's volume are **not sourced** (`[tune]`, marked UNVERIFIED); inside the loop the boron is mixed at once, by ruling.

> **NOTE.** Reactivity in pcm and startup rate in DPM are available as **indications** — a reactivity computer and rate meters; the board draws only startup rate (DPM), as on a Westinghouse board, and the engine's computed reactor period in seconds is not displayed (owner, 2026-12-09, "Remove PERIOD (Recommended)"). None of them feeds a protection trip. Real PWRs have no direct reactivity gauge; these are engineering tools, and the model says so.

### 4.4 Startup rate and period are derived, not measured

The board shows startup rate only; the period below is an engine-internal diagnostic (`true_state.reactor_period_s`).

`SUR (dpm) = 26.06 · (Ṗ/P)` and `period (s) = P/Ṗ`, both computed from the **smoothed** power rate. They are well defined only above a very small power floor. The plant carries a *separate* startup-rate **instrument** — a lagged, noisy twin of that proxy, 2-second lag — and it is that instrument, not the proxy, that the **SUR HI** annunciator reads at **1 DPM**. **It feeds no interlock.** The retired engine blocked rod withdrawal on it at 1.5 DPM; this plant does not, and no document in the corpus describes a startup-rate rod stop. Measured on a runaway withdrawal from hot zero power (2026-09-18; full stack, normal drive speed **0.800 steps/s**, times relative to the start of withdrawal): SUR HI comes in at **267 s** — 1.66 s behind the true rate, which is the meter's own lag and nothing else — and withdrawal then continues uninterrupted to the intermediate-range flux rod stop at **338 s**.

### 4.5 Decay heat

A **four-term exponential** model with a production term, so decay heat **builds while the reactor runs** and persists after a scram. The four groups are a fit to the published decay-heat standard rather than chosen constants — see the note below on where the curve comes from:

| Component | Fraction at scram | Decay constant | Time constant |
|---|---|---|---|
| Fast | 0.05 | 5 × 10⁻⁴ s⁻¹ | ≈ 33 min |
| Slow | 0.02 | 2 × 10⁻⁵ s⁻¹ | ≈ 14 h |

A core that has been at power carries **≈ 6.2 %** decay heat at scram. A core that has just been started carries almost none — which is why a fresh startup and a post-trip plant behave completely differently with the same rod position.

> **Where this curve comes from.** The four groups are fitted to the published decay-heat
> standard — ANSI/ANS 5.1-1971 fission-product decay as tabulated by the NRC (ADAMS
> ML050910161 Table 8-3), plus actinide decay from ADAMS ML021720702 Table 2 — with the
> ×1.2 Appendix K margin **removed**, because that margin belongs to a licensing
> calculation and this is a simulator of a plant. The fit is within **5 %** of that curve
> from 1 second to 28 hours after shutdown. Before 2026-08-05 the model used two groups
> and ran as much as **2.4× high** through the ten-minute-to-half-hour band, which is
> where most casualties in this trainer play out — so post-trip timings here are
> noticeably longer than they used to be, and closer to a real plant's.

Total core heat is **prompt fission power plus the tracked decay inventory**, always. At any steady state that is exactly the neutron power. Through a fast runback it is not: the decay inventory lags on its ~33-minute tail, so several percent of thermal output persists after the flux has gone.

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

### 5.1 Fluid properties are correlations

Saturation temperature is a single power-law fit:

```
T_sat(°C) = 179.47 · P(MPa)^0.239
```

It matches steam tables to **±3.6 °F (±2 °C) over 725 – 2466 psi (5 – 17 MPa)** — the range the RCS and the steam generator actually live in. Outside that range it is wrong, and the model knows it: **the condenser uses a completely separate low-temperature correlation** (an Antoine form), because at a few kPa the power-law fit is off by nearly an order of magnitude.

There are **no enthalpy tables, no density tables, and no two-phase property model**. Every "flashing", "condensing" or "voiding" behaviour in this plant is an effective coefficient calibrated to produce the right direction and the right rough magnitude.

### 5.2 Nodes

| Node | What it represents |
|---|---|
| **Fuel** | Bulk (whole-core-average) fuel temperature; ≈ 700.2 °F (389 °C) above coolant at rated |
| **Exposed cladding** | Peak cladding temperature of the *uppermost, uncovered* fuel — see §5.5 |
| **Coolant** | One average coolant temperature (Tavg), with hot/cold legs derived from it |
| **Secondary** | SG saturation temperature from secondary pressure |

Hot and cold legs are **derived**, not independent: `ΔT = 59.4 °F (33 °C) at rated`, scaled by **total core heat / flow**, split symmetrically about Tavg. The split is **capped so the hot leg can never exceed saturation** — subcooled liquid cannot superheat. Any enthalpy rise beyond that cap is carried as core boiling instead of more temperature. Since Rev 14 the published legs are **transported**: they lag that algebraic split on the loop-transit timescale (a couple of seconds at full flow, stretching to minutes at natural-circulation flows), so a scram's ΔT collapse takes tens of seconds on the board — the way leg RTDs downstream of real pipe actually answer — instead of arriving in one computational step. The departure-from-nucleate-boiling datum deliberately keeps the *untransported* core-exit value (§10.7).

**"Total core heat" means fission PLUS the decay tail, and the distinction only shows after a trip.** The two are equal at steady power, so at power it makes no difference which you name. It makes all the difference afterwards: a scrammed core is still rejecting **~7 % of rated heat**, and heat leaving through the legs requires a temperature rise across them. Measured on this plant at three minutes after a manual trip with the pumps running, the split is **3.93 °F (2.18 °C)** — small, positive, and shrinking with the decay tail; at thirty minutes it is **2.35 °F (1.31 °C)**. Lose the reactor coolant pumps and the same heat has to leave through far less flow, so the split **opens** to about **37.4 °F (20.8 °C)**.

That is why *"is the hot leg above the cold leg?"* is a live question after a trip and not a formality: it is the operator's direct read on whether the core is still being cooled by flow. Until **2026-08-03** this trainer scaled the split by **fission power alone**, which made the post-trip ΔT read exactly zero and left the indicated legs so close together that the *cold* leg read hotter roughly half the time. If you find a screenshot or an older note showing the legs together after a trip, that is the defect, not the plant.

### 5.3 Heat transfer, and the four ways it degrades

Three conditions weaken fuel-to-coolant heat transfer, and a fourth weakens coolant-to-SG heat transfer:

| Degradation | Trigger | Effect |
|---|---|---|
| **Low flow or boiling** | Coolant flow falls, or steam forms in the core | The coefficient falls smoothly. Measured: 4.3 times lower at 16 % flow with the core boiling |
| **Core uncovery** | Inventory below 50 % | Coefficient falls toward zero, proportionally |
| **Partial uncovery** | Inventory between 70 % and 50 % | The exposed-cladding node heats (§5.5) |
| **SG tube-bundle dryout** | Wide-range SG level below 30 % | Coolant→SG heat transfer falls to a small steam-side residual |

**This plant does not model departure from nucleate boiling (DNB).** In a real core, a rod that makes too much heat for the flow around it can be blanketed by steam and overheat. This plant has one average fuel rod and no heat-flux limit, so a loss of flow warms the cladding only a little: with the coolant pump tripped and the reactor failing to trip, it peaks at **708 °F (375.6 °C)**, up from **655 °F (346.1 °C)** at full power. Checked against published critical-heat-flux tables, the hottest rod of a core this lightly loaded would stay out of DNB in that accident too. The low-flow and overtemperature ΔT trips are here because real plants have them; on this plant you will not see the damage they prevent.

**The dry steam generator is the TMI mechanism, and it depletes.** A freshly dried bundle keeps a small residual conductance (film moisture, steam-side convection). If it stays dry **and unfed**, that residual itself decays away over about 5 minutes — a sustained total loss of feed genuinely loses the heat sink. Any feedwater at all, main or auxiliary, rewets the bundle in about 45 seconds. This is why a *recoverable* loss of main feed with AFW running transits a dry SG without consequence, while the same dip with AFW blocked repressurises the primary to the PORV.

### 5.4 What heats and cools the coolant node

| Term | Direction |
|---|---|
| Fuel → coolant | in |
| **RCP shaft work** (≈ 0.55 % of rated at full flow) | in |
| Coolant → steam generator | out |
| **RHR** heat exchanger, when aligned | out |
| **Cold ECCS injection quench** (RWST/accumulator water at 104 °F (40 °C)) | out |
| **Break blowdown flash cooling** | out |

Two of these deserve comment.

**RCP heat is real and it matters at no load.** With the heat sink isolated, the pumps alone heat the plant. Their loss slightly speeds a post-trip cooldown. It is also *netted out of the steam side* — the behavioural turbine draws steam for core power only.

**Break blowdown flash cooling is what makes break size matter.** Coolant leaving a break carries enthalpy away and the remaining inventory flashes to replace it. On a **small** break, decay heat dominates this term, Tavg holds a hot plateau, and saturation pressure pins the RCS well above the accumulator setpoint — which is exactly why TMI-2's operators had to *deliberately* depressurise to reach core-flood-tank pressure. On a **large** break, this term dominates, Tavg falls toward containment saturation, and pressure follows it down through the ECCS band.

> **NOTE.** This term keys on **break flow only**. A stuck-open PORV vents the steam space and produces no break flow, so the flagship TMI path is untouched by it.

### 5.5 The exposed-cladding hot node

The bulk fuel node averages the **whole** core. A core held *partially* uncovered — inventory between 70 % and 50 % — therefore read as fully cooled and could sit there indefinitely, while at TMI-2 exactly that condition failed the cladding and melted part of the core in under an hour.

A separate node models the **peak cladding temperature of the exposed upper region**: steam-cooled only, heating at the local decay-heat rate scaled by the uncovered fraction **plus the heat of zirconium oxidation** (below). With the loop stalled, the only coolant it has is the steam boiled off by the covered fuel below it, and it can lose no more heat than that steam can carry away; with nothing boiling below — a stalled core uncovered end to end — it heats with no cooling at all, as the licensing analyses assume (*"the hot assembly experiences a near adiabatic heatup"*, Ginna UFSAR ch15). **With the pumps running it is different.** The pumps sweep a froth through the core, and a rod stays wet until the flowing mixture dries out; the model puts dryout at a flowing quality of **0.5**, an unsourced value whose net direction is unknown, converted to the core's own void at the current pressure (0.855 at 2235 psia (15.41 MPa), 0.953 at 1015 psia (7.0 MPa), 0.994 at 145 psia (1.0 MPa)). Past it the dried length is cooled by the steam the circulating flow carries past it as well as the boil-off — the same capped heat exchanger — so a pumped core with a fed steam generator to dump that heat into stays cool even fully uncovered (the Three Mile Island start with the pumps never stopped: 836 °F (446.7 °C) at four plant-hours, no damage by six), while one with no heat sink heats as before (loss of all feed and auxiliary feed: damage at 3 h 41 min). The record supports cooling by a pumped mixture: *"a mixture of steam and liquid water was pumped through the core, and that flow effectively cooled it"* (NUREG/CR-1250 Vol. II Pt 2, p. 506) — that is before dryout, and its account of the later pump restart is qualified (*"limited success apparently because of low water inventories"*, p. 551). Cooling past dryout is this model's own forced-convection physics, a Dittus-Boelter steam film under the cap on what the steam can carry, not a sourced result. The film runs about 30 % above a pure-steam Dittus-Boelter hand calculation (760 against 580 W/m²K at 2.4 % of rated flow), which over-cools; the cap binds, so it barely matters: with the film cut to 0.77 of its value the Three Mile Island start with the pumps never stopped reaches 838 °F (447.8 °C) at four plant-hours instead of 836 °F (446.7 °C) with the feed open, and 1769 °F (965.0 °C) instead of 1766 °F (963.3 °C) with it never opened (measured 2026-12-21, seed 42). The droplets a real post-dryout flow carries are not credited, which errs the other way. Radiation to the vessel's structures is not modelled, so an uncovered core here heats somewhat faster than a real one. **Molten cladding leaves.** At the cladding's melt point, **3362 °F (1850 °C)** — inside the 3194.6–3590.6 °F (1757–1977 °C) range quoted below from OECD/NEA CSNI-R(2000)21, though that document was not found in the source corpus checked, so the value stays marked unverified — the cladding stops heating, and what it would gain above that goes into the fuel it melts onto (GEND-061: *"Zircaloy melting and relocation to generally colder regions"*). The fuel is held in turn at UO₂'s melt point, where the fuel-melt latch fires, and the heat made beyond that is kept as molten-debris heat. It leaves only while water is back in the core, and no faster than **1.0 MWt/m² over the core's cross-section** (about 0.96 MWt here) — a declared bound of the order of the boiling crisis, because no source in the corpus gives a debris quench rate. Without this hold an uncovered core heated as one lump without end — 8719 °F (4826.1 °C) six hours into the Three Mile Island start. There is no melt pool, crust or latent heat. The fuel-melt latch now comes a few minutes sooner than before the hold, because the cladding no longer soaks up heat above its melt point (measured 2026-12-11 on the Three Mile Island start, injection stopped at 11 minutes and the pumps at 73: 126 plant-minutes, was 129). Two other places for that heat were tried and rejected: handed to the coolant, it superheated a dry core's steam until the plant left the range its water properties cover (frozen at 148 minutes); kept with no way out, a reflooded molten core would never cool. With it kept as debris heat the same ride runs six hours without leaving that range, and injection restarted at three or four hours covers the core again within about 22 minutes. When the core re-covers it quenches back on a ~2-minute reflood timescale.

#### Zirconium-steam oxidation — the second heat source

Above about **2012 °F (1100 °C)** the zirconium cladding burns in steam: `Zr + 2H₂O → ZrO₂ + 2H₂`. This is what carried the TMI-2 and Fukushima cores from *hot* to *melting* faster than decay heat alone can, and the hot node models it.

**Why it matters more than the extra degrees suggest: it reverses the direction of the escalation.** Decay heat *falls* with time, so a core heating on decay heat alone climbs more and more slowly. Oxidation heat *rises* with temperature — steeply. The rate roughly **doubles every 120 °F (66.7 °C)**, so once the crossover is passed the core supplies its own escalation and restoring decay-heat-level cooling is no longer enough to stop it.

The crossover sits where the regulatory limit does. At **2200 °F (1204.4 °C)** — the 10 CFR 50.46 peak-cladding-temperature limit, and near enough this trainer's own cladding-failure threshold — the oxidation heat equals the decay heat **8 hours after shutdown**. Measured on this plant:

| Peak cladding temperature | Oxidation heat, as a multiple of the 8-hour decay heat |
|---|---|
| 2192 °F (1200 °C) | 1.0× |
| 2372 °F (1300 °C) | 2.6× |
| 2732 °F (1500 °C) | 13.3× |

The reaction is **self-limiting as well as self-accelerating**: the oxide layer it forms is protective, so the rate falls as the layer thickens. The oxide never un-forms, so a node that is re-wetted and later uncovered again oxidises more slowly than it did the first time.

**It stops when the cladding melts.** At 3362 °F (1850 °C) the cladding relocates and its surface is gone, so the oxidation heat goes to zero and decay heat alone carries the fuel to its own melting point. (The real reaction does not stop so cleanly.)

Measured on this plant, a full-size large break with station blackout (accumulators only, no pumped injection), two noise seeds, with the oxidation heat on and then switched off:

| | Oxidation heat on | Off |
|---|---|---|
| Cladding failure to cladding melt | **0.9 min**, or about **3.5 min** | 8.4 to 8.5 min |
| Cladding failure to fuel melt | **22.6 min** | 29.2 to 29.4 min |
| Each 360 °F (200 °C) from 1832 to 3272 °F (1000 to 1800 °C) | 72 / 38 / 14 / 4 s | 132 / 141 / 154 / 173 s |

With it each band is *quicker* than the last; without it each is *slower*.

The first row has two answers. On half of 12 rides (six noise seeds, blackout at the break or 2 seconds after it) the cladding ran straight through its melting point. On the other half it peaked just below 3362 °F (1850 °C), eased back, and melted about two and a half minutes later. The fuel melted at about the same time either way.

> **NOTE — what this does not model.** The heat goes onto the peak node only, not the whole uncovered region. The **hydrogen** the reaction produces goes into the primary as gas (§12.4f) and reaches the containment building's combustible inventory only through the relief valves or a break (§12.4e — **this plant has no recombiners and no burn**, and nothing removes what accumulates), in exact proportion to the oxidation heat: the same reaction event yields 190 kJ and 2 mol of H₂ per mol of zirconium, so the two cannot disagree. Generation inherits this node's limits — it stops at the melt endpoint (real accidents make most of their hydrogen during melt progression; ours cannot) and is zero on a covered core. The reaction is **never steam-starved**, and that is not a shortcut: 10 CFR 50 Appendix K requires exactly that — *"The reaction shall be assumed not to be steam limited."*

#### Above about 3452 °F (1900 °C), "peak cladding temperature" stops meaning cladding

The trainer carries **two** endpoints — cladding failure at 2192 °F (1200 °C) and fuel melt at 5072 °F (2800 °C) — and only one marker in between: cladding melt at 3362 °F (1850 °C), where the zirconium reaction stops and nothing else changes. A real core has several distinct material events in that gap, and this model passes through all of them as a solid:

| Real event | Temperature |
|---|---|
| Control-rod silver-indium-cadmium molten | 1520.6 °F (827 °C) — *below our damage endpoint* |
| Control-rod failure and first relocation | 2240.6–2600.6 °F (1227–1427 °C) |
| **Zircaloy melts**, and molten Zircaloy dissolves UO₂ | 3194.6–3590.6 °F (1757–1977 °C) |
| UO₂ liquefied by that dissolution, below its own melting point | from 4580.6 °F (2527 °C) |
| Pure UO₂ melting point | 5120.6 °F (2827 °C) |

*(Source: OECD/NEA CSNI-R(2000)21 §2 — "UO2 fuel can be liquefied at temperatures well below (up to 300 K or even more) its melting point (3100 K) by dissolution in molten Zircaloy (melting point 2030 to 2250 K, depending upon oxygen content)".)*

Two consequences for reading the board. **The peak-cladding readout stops at 3362 °F (1850 °C)** since 2026-12-11, where the model holds molten cladding (§5.5); before, it showed figures far above anything zirconium survives as a solid. Either way it should not be quoted as a cladding temperature at the top of its range. And **the melt endpoint is late**: it fires at the pure UO₂ melting point, where a real core liquefies several hundred degrees earlier by dissolution.

This is deliberate rather than overlooked. Everything above the cladding-failure endpoint is **after** the point where the trainer has anything left to teach — the core is lost, no operator action remains, and the simulation ends at fuel damage in any case. Staged degradation, relocation and blockage modelling belong with containment and source-term modelling (§13), not on their own.

Damage is judged at the **peak** of the two nodes, because damage is local before it is average:

| Endpoint | Threshold |
|---|---|
| Cladding failure (`fuel_damaged`) | **2192 °F (1200 °C)** |
| Fuel melt (`melted`) | **5072 °F (2800 °C)** |

The simulation **ends at fuel damage**. Containment pressure, temperature, sump and hydrogen exist (§12.4d, §12.4e); there is no source term and no release (§13).

---

### 5.6 The metal has heat capacity too

Every one of the eleven primary control volumes carries the **mass of its own metal wall**, at the temperature that metal is actually at — not at the temperature of the water inside it. The pipe walls, the reactor vessel shell and heads, the core barrel, the steam-generator tubes and the pump casing are all in the ledger.

**Measured on this plant: the metal is 43 484 kJ/K against the coolant's 93 855 kJ/K — 46 % as much heat capacity as the water it contains.** That is not a correction; it is a third of the system's total stored heat.

**What it changes for you.** Heat you take out of the coolant during a cooldown comes partly back out of the steel, so a cooldown at a fixed dump duty takes **about 1.4× longer** than the water alone would suggest. A **scram is almost unaffected** — Tavg falls 0.4 % less over the first 30 seconds — and the reason is the thing worth carrying: a wall gives up its heat only as fast as heat can *conduct out of it*. A steam-generator tube is 0.05 in (1.27 mm) thick and answers in seconds. The reactor vessel shell is **4.5 in (114 mm)** thick and its own diffusion time is around **21 minutes**, so a 30-second transient reaches only its inner face while a two-hour cooldown reaches all of it. **The thicker the metal, the slower it argues with you, and the longer it keeps arguing.**

This is also why the plant does not go cold when the pumps stop. The wall-side heat-transfer film falls with flow, but it has a **natural-circulation floor** rather than going to zero — which is exactly the condition under which stored wall heat matters most.

**Trust class, and one thing to know.** The pipe and tube masses are derived from sourced wall-thickness data and the plant's own geometry (the implied tube-bore volume reproduces the model's steam-generator node to **0.015 %**, and nothing was fitted to make that happen). The **reactor vessel and internals are DERIVED ESTIMATES** — the vessel from a standard pressure-vessel thickness formula, the internals and supports from a flat engineering estimate — and they are the largest single term, about a quarter of the metal. Treat the vessel number as *Indicative* (§14.0). **The fuel and cladding are not part of this** — they are modelled separately (§5.5) and counting them here would double them.

---

## 6.0 Primary system

### 6.1 One pressure state, three pressures

The RCS is incompressible liquid everywhere except the pressurizer bubble, so there is exactly **one dynamic pressure state** — the pressurizer/hot-leg reference — plus a **quasi-static** pressure field that is pure algebra over that state and pump flow:

| Node | Offset at rated flow | Who reads it |
|---|---|---|
| Hot leg | reference (0) | Pressurizer surge line, RHR suction |
| Cold leg | **+44 psi (0.30 MPa)** | ECCS, accumulators, letdown |
| Pump suction | **−36 psi (0.25 MPa)** | RCP cavitation |

Both offsets scale with flow² and **collapse to zero when the pumps coast down**. Implied pump head at rated is about 80 psi (0.55 MPa) (~80 psi).

There is only **one pressure gauge**, and it reads the reference. The node pressures are true state, not indications.

### 6.2 Reactor coolant pumps

One pump. Spin-up time constant 3 s, coastdown 8 s.

> **Natural circulation is modeled** (2026-08-04 — it was not before, and this paragraph used to warn that it was not). The steam generators sit above the core, so a hot/cold density difference drives flow once the RCPs stop — WTSM 3.2.6.3: *"The higher elevation of the steam generators relative to the reactor vessel produces a thermal driving head."* Buoyancy head scales with the loop ΔT and resistance with flow squared, and the core rise is itself heat/flow, so the two close to **flow ∝ the cube root of core heat**: measured **3.0 %** of rated at 2.2 % decay heat, falling to **2.6 %** at 1.4 %.
>
> **It needs a liquid-filled loop, and that is the important limit.** Circulation ramps to zero as the primary voids, because a voided loop has no continuous column to drive — which is why tripping the pumps into a voided loop at TMI-2 established nothing. It also does not survive losing the secondary heat sink: circulation *moves* heat to the steam generator, it does not remove it, so a loss of feed still ends in damage.
>
> **The magnitude is this plant's, not a published number.** The shape (cube root, decay heat only) is sourced; the scale is fitted — see §12.4.

**Cavitation is modelled and it bites.** The pump suction is the lowest-pressure node and sees cold-leg-temperature water, so it saturates first as the loop voids. Below 14.4 °F (8 °C) of suction subcooling the running pump begins to cavitate, reaching full severity 14.4 °F (8 °C) further down, and **loses up to 70 % of its delivered flow** — a mechanical effect, not just an indication. This is the TMI-2 "the pumps were objecting" phenomenon. A stopped pump does not cavitate.

### 6.3 Inventory

Inventory is a **fraction** (1.0 = full), exposed as `core_inventory_pct`. The 1.2 ceiling
is a **numerical guard, not physics** — the plant arrests a solid fill at ~109.3 % on the
pressurizer geometry, well clear of it (§12.4c).

**Every flow runs on one real scale** (Rev 14 — this section previously described a
deliberate two-scale split with charging and letdown compressed ×0.012; the accident
re-clock retired it and this chapter had not caught up). Leaks, relief, ECCS, accumulators,
charging and letdown all move real fractions-per-second against the reactor coolant system's
own inventory. Real-plant flow comparisons are legitimate — the caveat that used to sit here
calling them a category error described the retired split.

The **charging and letdown ratings are not dialled in; they are derived** from the plant's
volume against Ginna's sourced rates, so they move when the geometry moves and there is no
second copy of them to drift. As built today:

| | rating | basis |
|---|---|---|
| Reactor coolant system volume | **857.9 ft³ (6,418 gal / 24.29 m³)** | the component ledger, 9.2 % of it unattributed and declared |
| Charging, maximum | **26.3 gpm** | Ginna's 180 gpm scaled by the volume ratio 0.1462 |
| Charging, normal balance | **6.7 gpm** | Ginna's 46 gpm, same ratio |
| Seal injection | **5 gpm** | unscaled — a per-pump rating, and this plant has one pump |
| Letdown, normal (OPEN) | **11.7 gpm** | pressure-driven, see below |
| Auxiliary feedwater, both pumps | **86.2 gpm** | Ginna's 510 gpm scaled by power, 300/1,775 |

> **These are smaller than the figures Rev 16 and earlier quoted** (60 gpm charging, 30 gpm
> letdown, 100 gpm auxiliary feedwater), and the older numbers were the **retired** engine's —
> a different plant with a different declared volume. Nothing about the plant got weaker; the
> manual caught up with the plant the simulator runs.
>
> **Rev 19's own charging/letdown figures were themselves 14.6 % high** (30.1/7.7/12.7 gpm)
> — the volume ratio divided our RCS volume, which **includes** the
> pressurizer, by Ginna's sourced 5,123 ft³, which its own UFSAR states **excludes** its
> pressurizer (ML20339A101). Fixed on a total-inventory basis — Ginna's pressurizer (747 ft³,
> from its Tech Spec Bases, ML20339A221) is now in the denominator too, so both sides carry
> theirs.

An uncompensated drain (OPEN, charging pump off) walks pressurizer level down about 10 points in
five minutes (61.6 % to 51.2 % from full power, measured 2026-12-14).

**Letdown is pressure-driven, not commanded.** The LETDOWN card is OPEN or SHUT; OPEN passes flow proportional to √(cold-leg pressure − 300 psi (2.07 MPa) backpressure — the orifice discharges to the letdown heat exchanger and volume control tank, not to atmosphere). So letdown **tails off toward zero as the RCS depressurises on a cooldown** — it is not a constant you dial in.

**On shutdown cooling the orifices are not the letdown path at all.** With the residual heat removal (RHR) system in service, letdown runs through the **HCV-128 RHR-to-CVCS cross-connect**, which the model carries at the normal letdown magnitude — **11.7 gpm (0.74 kg/s)** — independently of the orifice lineup, so a **Mode 5, Cold Shutdown** plant with both orifices out is still letting down. Sourced: WTSM ch. 19 (ML11223A342), *"Coolant removal is accomplished by letdown, primarily from the residual heat removal system (RHR) … Letdown is via the RHR-to-CVCS cross-connect valve HCV-128"*, and *"While the plant is in this configuration, HCV-128 … is fully open … letdown flow via this piping is extremely low"*; NUREG-1431 Rev 4 Bases (ML12100A228), *"During LTOP MODES, the RHR System is operated for decay heat removal and low pressure letdown control."* The path closes with the RHR suction at **585 psig (4.03 MPa)** on a heatup, and the **17 %** low-level protective isolate stops it and the orifices together (**09** §3.0). Until 2026-09-04 the cross-connect was gated on the operator's orifice fraction, so shutting the orifices shut it too — and the cold plant then went solid on its own seal injection with a correct-looking shut lineup on the board: measured, **+10.2 points of pressurizer level and 363 → 385 psi (2.50 → 2.65 MPa) in 20 plant-minutes**.

**Charging in AUTO holds programmed pressurizer level**, reading the *indicated* level and the *indicated* Tavg through a 20-second damping filter. The program is sourced from the Westinghouse Technology Systems Manual §10.3 (ML11223A290), which derives its 61.5 % full-power endpoint from coolant thermal expansion alone between no-load and full-power Tavg — but that derivation is only *part* of this plant's mechanism. Measured across a full Mode 5, Cold Shutdown to Mode 1, At Power heatup: thermal expansion supplies 491 of the 754 kg (1,082 of 1,662 lbm) the pressurizer must gain to reach the programmed 61.5 %, and charging supplies the remaining 263 kg (579 lbm), automatically and with margin (peak demand 13.4 of 30.1 gpm available). The cause is geometry: this plant's loop-to-pressurizer volume ratio (4.82) is smaller than the anchor plant's (6.86), so the same expansion fills proportionally less of a proportionally larger vessel. The program and the *indicated* level still track together — so a heat-up raises level and setpoint together, and thermal expansion still can never read as a leak — but the level program is not a pure thermal-expansion line on this plant; it is expansion plus automatic charging. A leak still makes itself up because it lowers the level; no leak detection is involved.

**The same letdown-vs-heatup-rate mismatch carries level well past that programme on three of the shipped legs, and it is declared rather than fixed** (§12.23): `pwr_heatup` runs **+20.4 points** above the 25.00 % program (peak **45.37 %**, held for 11.6 of the leg's ~13.4 plant-hours), `pwr_cooldown` **+43.07 points**, and `pwr_shutdown` **+21.19 points**. The RHR-to-CVCS cross-connect autocloses at the sourced 585 psig (4.03 MPa) (above) while the heatup rate is still near its ride-wide peak, and orifice letdown at that system pressure cannot keep pace — the CVCS-scale fix (above) makes an already-tight post-autoclose margin about 14.6 % tighter but did not create the shortfall. Non-damaging and self-correcting: the plant reaches its design point at the end of each leg regardless.

### 6.4 Emergency injection

**One merged HPI/LPI system on a dedicated ECCS pump train** (RWST-sourced — *not* the CVCS charging pump doing double duty). One command, one flag, a **two-segment pump curve**:

| Segment | Shutoff head | Character |
|---|---|---|
| High head | **1390 psi (9.58 MPa)** | Low flow, from **one high-head train**, this plant's own design, reaching its full **118 gpm** only below about **515 psi (3.55 MPa)** (power-scaled from the reference plant). That flow is what makes last-resort bleed and feed hold the core: at about 1010 psi (6.96 MPa) half of it would fall short of what the open relief valve passes, and the core would uncover (#140). **At the 2235 psi (15.41 MPa) operating point it delivers nothing at all** — its shutoff is 845 psi (5.83 MPa) below the plant it is meant to inject into, so a stuck-open PORV that holds pressure high keeps injection out. **On a cold-leg break all of its flow still reaches the core.** A real plant's large-break licensing analysis assumes one injection line spills out of the break; that is a licensing conservatism, not a plant behaviour, and this plant has one well-mixed cold leg, so it is not modelled. Measured on a 10 % cold-leg break with the pumps tripped: no spill, the core uncovers at 19:13 and peaks at 725 °F (385 °C); a spill built in place of coolant damaged the fuel at about 41 minutes (#946) |
| Low head | **215 psi (1.48 MPa)** | High flow — **237 gpm** near atmospheric (Ginna's 1200 gpm, power-scaled); dominates in a large LOCA, and only there. Ginna's low-head pumps inject into the vessel's upper plenum |

**Accumulators** are passive, borated, and **finite**. They arm at **665 psi (4.585 MPa)** (the real core-flood-tank / SIT normal cover pressure, **650 psig** — WTSM T5.2-2; this manual set prints absolute, so the same number reads 665 psi) through a check valve in series with a motor-operated isolation valve, and they deplete as they inject. Their nitrogen cover-gas pressure is computed and indicated as the tank empties — but it is **indication only**: injection is gated on cold-leg pressure against the fixed arming setpoint.

**All emergency injection water is borated to 2500 ppm** and mixes into the core concentration, so ECCS injection adds negative reactivity — the shutdown-margin role of borated safety injection. It also enters at **104 °F (40 °C)**, removing sensible heat as it mixes (§5.4).

**RHR** takes suction from the **hot leg** through a valve on **two interlock setpoints**: it can only be opened below **440 psi (3.03 MPa)** — the sourced 425 psig — and **auto-closes** only once pressure climbs back above **600 psi (4.14 MPa)**, the sourced 585 psig. The ~200 psi (1.38 MPa) of deadband is prototypical (NUREG-0933 Issue 99: autoclose typically 600 psig against a block-open at 425 psig) and it is what stops the valve chattering on a plant hunting near the lower setpoint. It recirculates — hot leg → heat exchanger → cold leg — so it changes no inventory. Cooldown rate is throttled by the heat-exchanger flow split, and its sink temperature **moves with circulating-water temperature**, so warm circ water raises the floor a cooldown can reach.

**Shutdown cooling and low-head injection are the same pumps in two alignments, and you can only be in one.** The RHR pumps *are* the low-head half of the merged HPI/LPI system above. In the **injection** alignment they take suction from the refueling water tank and discharge to the cold legs, and their heat exchangers have **no cooling water** — WTSM 5.2 §5.2.4.5 (ML11223A220): *"Upon receipt of a safety injection actuation signal, the RHR pumps start and recirculate water through the **uncooled** RHR heat exchangers."* In the **shutdown-cooling** alignment they take hot-leg suction through valves 8701/8702 and their heat exchangers reject to circulating water. WTSM 5.1 §5.1.4.1 puts the two functions as *"independent of any engineered safety features function"*, and Ginna TS Bases B 3.5.3 has them actively interfering — being on shutdown cooling **degrades** the ECCS function. **So placing RHR in service is refused while safety injection is running**, and the board says why. Secure injection first. See §12.20 for what that refusal is and is not.

### 6.5 Two kinds of void, kept apart

| Void | Cause | Where it bites |
|---|---|---|
| **Inventory-driven** (`primary_void_fraction`) | Bulk reaches saturation as inventory is lost — post-scram, low power | The pressurizer saturation pull and the **TMI level deception** |
| **Flux-driven** (`core_void_fraction`) | Core exit passes saturation at full inventory — steam-line break, loss of flow at power | Weaker cooling of the fuel (§5.3) |

These are separate states with separate calibrations on purpose. Combining them would let the flux term corrupt the TMI pressurizer deception.

---

## 7.0 Pressurizer

### 7.1 Pressure

Pressure comes out of a **two-region energy balance**, not an integrator with per-effect gains. The vessel carries a compressed-steam region over a stratified liquid: heater joules go into the bottom of the liquid, spray condenses into the steam space, the surge line exchanges mass and enthalpy with the hot leg, and pressure is whatever state that balance lands at — there is no pressure "gain" anywhere in it to tune. One calibrated constant governs the interface: a **30 s condensation/de-superheat time constant**, declared open and fitted to a single sourced case — Ginna UFSAR Table 15.2-1 Case 2's 5.4 s ride to the source's 2425 psi (16.72 MPa) trip, which the model runs in 5.9 s at τ = 30 s (§12.5).

Three behaviours are worth understanding at the board:

**A surge is a volume displacement, and the pressurizer does not know what caused it.** Coolant expanding or contracting with Tavg displaces liquid into or out of the pressurizer; so does gaining or losing RCS inventory, because a subcooled loop is incompressible everywhere else and the pressurizer is the only place with a free surface. Both drive the same term. What that means at the board: **a loss of inventory shows up on pressure and on subcooling margin, not only on pressurizer level** — and make-up or safety injection pushes all three back the other way. Until 2026-08-04 only the thermal driver was modelled, so a leak that emptied the pressurizer and scrammed the plant moved pressure 5 psi (0.034 MPa) and subcooling 0.2 °F (0.1 °C).

**Spray cannot pull below core-exit saturation.** Its authority tapers to zero across a 435 psi (3 MPa) band above the saturation pressure of the *hot leg*. Below that the core exit flashes and boiling — not pressure control — takes over. This is self-limiting: on a real cooldown the hot leg falls too, so the floor tracks down and spray keeps working.

**Spray is capacity-limited to 12 % of full flow.** It is sized for step insurges, not for a loss-of-heat-sink repressurisation. A TMI-style heat-up **outruns the spray and lifts the PORV** — as it must.

**A raised pressure setpoint slews; a lowered one takes effect at once.** Heating a large subcooled pressurizer to a higher saturation point takes time regardless of heater margin, so the effective target walks up at 3 psi (0.02 MPa)/s (a full cold-to-NOP pressurization ≈ 11 simulated minutes). Depressurisation is spray- and cooling-limited on its own and needs no slew.

**The heaters sit low in the vessel and lose authority as the level falls past them.** The bank occupies a band from about **5 % to 15 % level**, and delivered heat scales with the fraction of that band under water — half covered, half the heat; below the bank, none. The elevation itself is sourced (the heaters are *"direct-immersion, tubular-sheath type … located in the lower portion of the pressurizer vessel"*); the two percentages are this plant's own estimate, derived from its vessel volume on a tall-and-slender shape, and are **unverified** — no reference in the source set gives a bundle length or a vessel height. What they *are* pinned to is an ordering: the band sits entirely below the 17 % heater cutoff, because that cutoff exists to de-energize the bank **before** it uncovers.

The band is therefore unreachable on a healthy plant, and that is the point of it. It becomes the only thing bounding the damage when **the level channel lies** — a stuck transmitter fools the cutoff exactly as it fools the operator, the bank stays energized in steam, and the heater indication keeps reading full because it reads electrical power. See `03_CONTROLS_AND_INDICATIONS.md` §5.2.

**Insurge water mixes into the rest of the pressurizer over about ten minutes, and the pressure sags while it does** **. Water pushed in by a surge arrives at hot-leg temperature, well below the pressurizer's own, and settles at the bottom. It mixes upward into the saturated water over a time constant of **600 s** — a **declared simplification**: the real rate is not in any document this project has found. What the source does say is the consequence: *"over time the cooler water that has entered the pressurizer would cause a pressure reduction"* (WTSM 10.3, ML11223A290), which is why the backup heaters come on for a level above program. At the board: after a power climb the pressure drifts a little below the setpoint and the heaters work for several minutes to repay it; a load reduction that follows soon after sags less than it would with that cooler water still unmixed. MEASURED, the lower-power walkthrough after the raise-power walkthrough, rods at about 3 steps a plant-minute: PRIMARY PRESSURE floors **2140 to 2158 psi (14.75 to 14.88 MPa)** with the term, **1936 to 2001 psi (13.35 to 13.80 MPa)** without it.

**Left alone with the heaters off, a cold bubble decays (Rev 33, #884).** The same mixing works on a plant at rest: every small charging trim pushes a little cold loop water in, it mixes into the saturated water, and the next outsurge carries the heat away. So the **Mode 5, Cold Shutdown** start, which boots with the heaters OFF, loses pressure slowly by itself: measured on the full simulator, **362.6 to 311.0 psi (2.500 to 2.144 MPa) in 24 hours**, about **2 psi (0.014 MPa) an hour**. That is the real direction — with a bubble, pressure *"is controlled ... by pressurizer heater and spray valve operation"* (WTSM 19, ML11223A342) — and it is slower than a real vessel, which also loses heat through its insulation; this model has no insulation loss. To hold the bubble, run the heaters. The **Mode 4** preset (`hot_shutdown`, engine only) also cools slowly, about **0.75 °F (0.42 °C) an hour**, because it has no decay heat and the cold charging stream takes a little heat out. The pressurizer level controller's integral time is **60 s** (it was 15 s, which made charging swing fully off and on every 9 minutes with level 23–27 % whenever the loop ran colder than its program).

### 7.2 Saturation pinning

When the primary voids, **or** whenever the saturation pressure of Tavg exceeds actual pressure, the model switches regimes: pressure is **pulled to Psat(Tavg)** rather than allowed to fall below it. A liquid cannot superheat, and a model that let pressure crash below saturation would report impossible negative subcooling.

The consequence for the operator is the important part: **in the saturated regime you depressurise by cooling, not by spraying.**

**With a loop break open, the pin weakens and the blowdown carries on toward the building (Rev 13).** The pin models closed-system flashing — steam made by the flash holds pressure at saturation. A hole in the loop lets that steam *leave*, so as void grows the pin loses authority and a vent term carries pressure past Psat toward the **live containment backpressure**: on a full-size break the RCS now bottoms near the building pressure instead of flooring at the saturation pressure of the hot remnant, which is the real blowdown shape — "the pressure has equalized with the pressure inside the containment. At this time the blowdown phase … has ended" (WTSM 5.0 §5.0.1.1). Two boundaries are deliberate: the RCS can never be pulled *below* the building it discharges into (connected volumes equalize, they do not cross), and the weakening is **path-scoped** — a stuck-open relief valve is not a loop hole (its discharge is the valve's own metered flow, so the TMI erosion keeps the full pin), and a tube rupture discharges into the steam generator, not the containment. Steam-space breaks and no-break boiling behave exactly as before. What remains declared rather than modeled: injection has no transport delay, so full equalization with the building and a prolonged core uncovery cannot both occur — the model keeps the uncovery (the accident arc the simulator teaches) and accepted a blowdown floor a little above the building. **That residual has since closed** (re-measured during the containment work, before and after it, both the same): the full-size break now bottoms at 14.8 psi (0.102 MPa) absolute against a 14.7 psi (0.101 MPa) building — equalization within a fraction of a psi, with the uncovery arc intact. The floor declared at Rev 13 as "116 psi (0.80 MPa)" belongs to the plant of that date; the pressurizer-node and real-flow work closed it in passing.

### 7.3 Level is a liquid VOLUME, held on a charging programme

*(rewritten 2026-09-18, against the shipped engine. Everything this subsection said before
belonged to the RETIRED engine's inventory node — `pzr_mass_frac` as a driver, and the calibration
constants `level_per_mass` 776, `level_per_void` 375.33 and `level_per_tavg` 1.62. **This plant has
none of them**, so the load-ramp figures, the void arithmetic and the surge-line split have all been
re-measured or struck. The stale-content banner that stood here is replaced by the pass it
asked for. Every figure below was taken on the full simulator stack
(M4 + M5 + M6), free-play lineup, 10 plant-minutes of settle, seed 4242.)*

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
| **lowest Tavg** | **494.5 °F (256.9 °C)**, from 550.5 °F (288.1 °C) | **536.5 °F (280.3 °C)** at 4 min |
| **lowest indicated level** | **7.2 %** at 4 min 35 s — through the **17 %** cut at 2 min 15 s | **20.4 %** — clear of it |
| **afterwards** | letdown shuts and stays shut, level climbs, and the reactor **trips on high level at 73 min** | Tavg 569 °F (298.3 °C), level 48 %, steady |

**The ramp buys the time; the rods use it.** At the startup's 920 ppm the moderator answers a change
of temperature less strongly than it did at the 719 ppm this plant started from until 2026-12-09, so a
given steam demand has to cool the loop further before the reactor follows. **An operator cannot step
load up on a real machine**, and at this boron cannot walk it up hands-off either. The raise-power
walkthrough takes the first stage in two moves (15, then 30 MWe): hands off, the 15 MWe move bottoms
at **20.8 %**.

**LOWERING load runs the same coupling backwards, and it walks too, at the operator's RATE**
(owner rulings 2026-12-18; **03** §12.2). Less steam drawn, Tavg rises, the loop expands, and the
pressurizer **swells** — toward the 87 % high-level trip, which no dispatch move approaches. The
rate matters for the steam dump: the **C-7** loss-of-load interlock arms on a decrease *faster than
5 %/min* (**09** §3.0) through a 120 s lag whose settled value is the ramp rate, so a 5 MWe/min walk
converges on the threshold from underneath. Measured, 100 MWe to 0 at 5 MWe/min: the C-7 signal
peaks at **4.99977 %/min** against a strict *greater-than* and never arms; 100 → 75 MWe at
**6 MWe/min** arms. At the default RATE the dump stays shut and reactor power follows the load to
about **74 %** on moderator feedback alone; a faster RATE, or **UNLOAD**, produces the loss-of-load
ride-out.

**THE THREE MILE ISLAND DECEPTION IS STILL HERE, and on this plant the gauge PEGS.** It is no
longer arithmetic: when the loop saturates its fluid expands — the same mass occupies more volume —
and the only free surface in the system is the pressurizer, so liquid is pushed up the surge line.
No calibrated void slope is involved and none exists. The deception is what the equation of state
does once you take the subcooling away.

Measured from `hot_full_power` with the PORV opened by hand and left open — TMI-2's own
configuration, a discharge out of the pressurizer *steam space* — at 10× so protection is evaluated
every second:

| time | level | core inventory | void fraction | subcooling |
|---|---|---|---|---|
| 0 s | 61.4 % | 100.0 % | 0 | 42.5 °F (23.6 °C) |
| 1 min 31 s | **41.9 %** — the bottom | 98.7 % | 0 | 28.5 °F (15.85 °C) |
| 2 min 31 s | 59.0 % | 98.4 % | 0 | **0.7 °F (0.4 °C)** |
| 3 min 30 s | **100 %** | 98.3 % | 0.138 | 0 |
| 20 min | **100 %** | **83.2 %** | 0.294 | 0 |

Read the first two rows against the last three. While the loop is subcooled the gauge does what you
expect — inventory falls, level falls. The moment subcooling reaches zero the gauge reverses,
climbs to **full**, and then **stays pegged at 100 % for the next sixteen minutes while the plant
loses another fifteen points of inventory.** The retired engine expressed this as a net slope of
roughly +350 % of level per inventory fraction lost; this one does not express it as a slope at all
— it simply runs out of gauge.

**Indicated level rises while inventory falls, and nowhere outside the saturated regime does it do
that.** The gauge is not lying. It is telling the truth about a quantity that has stopped meaning
what you think it means — and the indication that told the truth the whole way through is in the
last column: **subcooling margin reached zero before the level ever turned.**

**It does not need a break at all.** Measured on a station blackout with auxiliary feedwater failed
— no break anywhere — level pegs at **100 %** from 1 h 15 min and holds there while core inventory
falls from 93 % to **28 %** and the core uncovers completely.

**A hole in the LOOP does the opposite, and there is no partial lift on this plant.** The retired
engine divided each displacement between the surge line and the hole by their admittances
(WCAP-16009-NP-A §11-4-5) and so gave a small loop break a partial lift; PWR2 has no such split — a
loop break takes mass out of the loop nodes and the pressurizer answers through the shared volume
solve. Measured from `hot_full_power`, cold-leg breaks of three sizes:

| break area | what the gauge does |
|---|---|
| **0.002 m²** (the failure panel's cold-leg LOCA at full size) | **0.05 % at 21 s, 0 by 1 min 21 s** — and empty for the rest of the ride while inventory falls to 17 % |
| **2 × 10⁻⁴ m²** | **0 by 2 minutes**, empty while inventory falls to 28 % |
| **2 × 10⁻⁵ m²** (severity 0.01 on the leak scale) | walks down *with* inventory — 61.4 % → 14.3 % in 12 minutes and on to empty — no lift, and no void forms at all |

So on this plant the deception belongs to the paths TMI-2 actually had: **a discharge out of the
pressurizer steam space, or a loop that boils with no break in it.** A hole in the loop empties the
gauge. The direction and the lesson are the sourced ones — *"the potential exists, under certain
accident or transient conditions, to have a water level in the pressurizer simultaneously with the
reactor vessel not full of water"* (IE Bulletin 79-06A, April 1979, the same bulletin that ordered
safety injection actuated on pressure *"regardless of the pressurizer level"*, and whose July
supplement 79-06C describes the running-pump small-break regime this simulator's sweeps ride). The
magnitudes are this plant's own. **Do not read the partial-lift behaviour the previous revision
described off this plant — it is not here.**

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

**What it does, measured at full power with no operator action** (gauge readings): a 5 s manual PORV lift puts 51 lb (23 kg) in and moves the tank from 3.0 to 4.1 psig and 120 to 128 °F (49 to 53 °C). A code-safety lift on a turbine trip with the reactor trip failed puts in 29 lb (13 kg), 3.0 to 3.6 psig. A PORV stuck open climbs steadily, faster as the water heats, and the disc blows at about **12 minutes** (12.3 min in the TMI-2 start, 14.1 min in the Davis-Besse start, measured 2026-12-18). The automatic spray does not run: safety injection (at 2.5 and 3.8 min) has already isolated it. TMI-2's drain-tank disc blew at about 15 minutes (Rogovin, NUREG/CR-1250). Then the tank is open to the building. The disc's rating (scaled to this plant, 40 lb/s (18.2 kg/s) of steam) is the flow it passes at 100 psi of drop, not a limit: more flow takes more pressure, so relief beyond the rating (the PORV and both safeties together, 51 lb/s (23.2 kg/s)) holds the open tank above 100 psig rather than overheating its water. A tank that bursts hot flashes its excess heat out over tens of seconds: the reading falls from 100 to 9 psig (0.06 MPa) in 16 s and to about **0.1 psig** within 80 s, and containment rises about **1.6 psi (0.011 MPa)** over the same 80 s. Its pressure is solved each step from that step's own vent flow; spilled water counts toward the disc's pressure drop at the square root of the water-to-steam density ratio (water passes an opening far denser than steam). In a break that pressurizes containment the reading goes **negative** and pegs at **−15 psig (−0.10 MPa)**: the gauge reads the tank against the building, and the sealed tank is below it. (Measured on a large break: truth −41 psig (−0.28 MPa).)

**Simplifications, each one understating something:** every kilogram arriving condenses (perfect quench). The tank keeps its heat until its **automatic spray** starts at 200 °F (93.3 °C) (2026-12-18, below): below that nothing cools the tank, so after a lift the pressure **holds**. Hydrogen still passes straight to containment rather than collecting in the cover gas. The tank's own design check is a cross-check, not a fit: WTSM sizes it so the design discharge ends at 50 psig and 200 °F (93.3 °C); this model gives **40.7 psig (0.28 MPa) and 225 °F (107.2 °C)**. There is no pressure alarm on it: no setpoint was found in the source documents.

**PRT SPRAY (2026-12-17, #953; automatic since 2026-12-18).** WTSM §3.2: *"If the temperature inside the PRT rises above 114°F during plant operation, the tank is cooled by spraying in cool primary makeup water and draining the warm mixture to the reactor coolant drain tank"*, and *"The spray rate inside the PRT is designed to cool the tank from 200°F to 120°F in approximately one hour following the design discharge of pressurizer steam."* The model: makeup water at **80 °F (26.7 °C)** (declared; no source in the library gives the makeup water temperature) mixes perfectly with the tank water. The drain takes the same mass back out at the mixed temperature, plus whatever the relief brought in that step, up to one more spray rate. So the level holds and the tank cools as a well-mixed exponential. The rate is solved from the sourced hour on this plant's tank after a design discharge (7,418 lbm (3,365 kg) of water): **16.4 gpm (1.03 kg/s)**. Measured: 200 → 120 °F (93.3 → 48.9 °C) in 60.0 min, 24.7 → 8.6 psig. The spray needs the vital AC buses. It keeps working after the disc has blown: it cools the water, which stops the flashing, but nothing reseats the disc.

**Automatic, with no board control (2026-12-18, owner: *"Could we make it automatic?"*).** The spray starts when the tank's temperature instrument reads **200 °F (93.3 °C)**, the PRT HI TEMP line, and stops at **120 °F (48.9 °C)**, the tank's starting temperature: WTSM's own design cooldown span used as an on/off band. It reads the instrument, not the true temperature. **Declared departure:** no document in the library says whether a Westinghouse plant's relief tank spray is manual or automatic (WTSM's sentence is passive; the Ginna UFSAR, ML20339A065, Table 6.2, lists the makeup line to the tank, penetration 121a, valve 508, as remote-operated and failing closed, which says remote, not automatic). WTSM's trigger is **114 °F (45.6 °C)**, but this tank starts at WTSM's 120 °F design-initial temperature, so a 114 °F trigger would spray from every start. What this understates: a real tank is kept cooler, so it starts a discharge with more margin than this one. **Safety injection isolates the spray** (2026-12-18): the makeup line to the tank is a containment isolation line (Ginna UFSAR Table 6.2, penetration 121a) and *"A containment isolation signal is generated by any automatic safety injection signal"* (§6.2.4.3; a manual SI alone does not isolate, and this plant has no manual SI), so it is closed by SI whatever the tank temperature. Resetting SI does **not** reopen it (Ginna UFSAR §6.2.4.4.1: *"resetting the isolation signal will not result in the automatic reopening of containment isolation valves but reopening will require deliberate operator action"*; NUREG-0737 II.E.4.2(4)), and the board has no reopen control, so after a safety injection the tank is not sprayed again that run (declared; a real crew could reopen it). TECo reportable occurrence, Davis-Besse 1977-09-24 (ML19322C362): *"As a result of the electromagnetic relief staying open and the quench tank cooling being isolated by the SFAS actuation, the quench tank pressure increased and the rupture disc ruptured."*

**Measured, heaters on with LTOP lifting the PORV from cold shutdown** (engine and shell, seed 4242, 2026-12-18): automatic spray held off, 18.6 psig and 188.0 °F at 1 h, 62.9 psig and 252.4 °F at 2 h, the disc blows at 144 min. Automatic, the spray starts at **71 min** (200.0 °F indicated, 23.7 psig (0.163 MPa)); 14.6 psig and 165.8 °F at 2 h, 11.2 psig and 146.2 °F at 4 h, and the disc holds; the indicated peak is 200.1 °F. With the heaters turned off at 4 h the tank reaches 120 °F and the spray stops at 268 min, at 7.8 psig (0.054 MPa): above the 3 psig start because the relief water that arrived while the spray was off is still in the tank. (Spray on from the start, measured 2026-12-17: the tank levels off near **143 °F (61.7 °C) and 5.4 psig**.) The tank never gets back under 120 °F while the lifts go on, so the spray runs throughout: the relief brings in about 150 kW (510,000 BTU/hr), close to the 157.8 kW of heaters driving it, and the spray only balances that with the tank about 63 °F (35 °C) above the makeup water. That is WTSM's *"not designed to accept a continuous discharge"*, and it is why the fix is at the pressurizer. A discharge bigger than the drain, such as a stuck-open PORV, still fills the tank.

## 8.0 Secondary side


### 8.1 Steam generator level — a mass ledger, two ranges, one physical column

The state underneath the gauges is a **mass ledger** (Rev 14): the generator carries a secondary water inventory — nominal mass anchored to the R.E. Ginna UFSAR's 85,359 lbm per steam generator, scaled to this plant's power — and the flows move it on the sourced clock: **full boil-dry from nominal takes about 78 seconds at rated steaming with no feed**, which is that mass over rated steam flow. Both level ranges **derive** from the ledger through a level-geometry map: the **wide range** reads the whole vessel, and the **narrow (working) range** is the 30–75 % window of it, remapped to 0–100 %. Inside the narrow window the map reproduces the drain rate this manual has always quoted — a total loss of feed at power reaches the low-low trip in the Ginna analysis's ~35 seconds (measured here: ~40, the extra being this plant's feed-pump coastdown) — while the total inventory now honors the sourced boil-dry instead of the old level integral's implied ~162 s.

The operational consequence is unchanged: **when the narrow gauge pegs on an overfill or a dryout, the wide range keeps reading.** Narrow-range level is the working instrument; wide range is the one that still means something when things have gone wrong.

### 8.2 Steam pressure

Secondary pressure integrates the generation/steam-out imbalance on a **derived clock** (Rev 14): the gain comes from the steam space's own physics — the Ginna-anchored shell volume less the liquid, with the liquid's sensible heat dominating the capacitance — rather than a fitted constant. The operational number: a generator **bottled at sustained full generation rises ~43 psi in the first second**, inside the 35–47 psi/s band the Ginna loss-of-load analysis implies (its safety valves lift 7.0–9.4 s into a full-power loss of load), where the pre-Rev-14 model rose 223 psi in that second. Pressure is then **capped at the saturation pressure of Tavg** — the secondary is heated *by* the primary and can never sit hotter than the coolant heating it.

Between the coolant and the boiling secondary sits a **tube-bundle node** (Rev 14): the bundle's own thermal mass buffers primary↔secondary transients, so the secondary answers the primary on a real seconds-scale rather than in the same computational step. At every steady state the crossing heat is exactly what the old single conductance gave — the node adds dynamics, not a new operating map. The **hot and cold leg temperatures are transported** the same way: the legs lag the core exit and the SG outlet on the loop-transit timescale (a couple of seconds at full flow, minutes at natural-circulation flows), so a trip's ΔT collapse now takes tens of seconds on the board instead of arriving in one step.

Reverse heat transfer — a secondary hotter than the primary, e.g. starting pumps on a cold plant against an atmospheric-saturation secondary — is deliberately **poor** (5 % of forward conductance). The boiling regime that gives the SG its rated conductance only exists in one direction; backwards it is condensate-film convection.

### 8.3 Steam dump — two modes and a declared cliff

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
| Never selected — the cold plant's own boot lineup | 551.6 °F (288.7 °C) | 1042 psig (7.29 MPa) | **8.1 %** | 0 % | **11,005 lbm (4,992 kg)** |

So *"Tavg mode is a dump that never opens on a heating plant"* is no longer true of this plant: **both** modes hold the heatup off the atmospheric valve, and they park within **0.2 °F (0.1 °C)** of each other. What actually vents to the sky is a dump that was never put in service at all — which is exactly what the cold initial condition boots (`dump_mode` **off**), and what the old unconditional AUTO → Tavg mapping was indistinguishable from, because below 557 °F that controller had no output.

**Steam-pressure mode is still what AUTO selects on a tripped turbine — for the sourced reason, not that one.** WTSM §11.2 assigns the modes that way, and pressure mode is the **only** mode that reads the **Dump SP** box: walking that setpoint down is how a cooldown is driven, and Tavg mode has no setpoint to walk — it would hold the plant on the no-load knot and nothing else. Before that, the box was an orphan on every plant a player produced rather than loaded. **PWR-N01** step 8b is where the selection happens.

> **⚠ THE CAPACITY AND REJECTION FIGURES IN THE REST OF THIS SECTION ARE THE RETIRED ENGINE'S AND HAVE NOT BEEN RE-MEASURED.** The shipped plant's dump capacity is **28 % of rated steam flow** — Ginna's own, sourced, and the number **09** §3.0 prints — not the 40 % below. Read the rejection ladder as the shape of the event, not as this plant's percentages.

Capacity is **40 % of rated steam flow** — the prototypical Westinghouse value, sized for a **50 % loss of load**: 40 % into the condenser plus roughly a 10 % reduction from the reactor itself. Measured on this plant, a 100 → 50 MWe rejection saturates the dump at 40 % and runs the core back toward the 50 % the secondary is asking for, with no trip and nothing lifting. (An earlier revision said the core 'settles at 89.3 %' — that figure was taken with rod control in manual, a lineup the shipped plant does not use.)

Past that the dump is at its stop and the reactor has to shed the difference. A **full** load rejection from 100 % trips the reactor on high pressure at about 8 s, after the relief valve lifts (measured full stack, 2026-12-14; 9 s before the dump valves were given their stroke, #945). A real plant of this class does not ride out a full rejection either — its design case is 50 % — so this is the plant telling you the truth about where its margins end.

Capacity is also exactly what **cannot** save a loss-of-feed event, where the drying steam generator stops absorbing heat no matter what the dump vents.

The fast mode's reference Tavg is **programmed on turbine load** — the same sliding program the rod controller uses — so the two cannot drift apart.

> **WARNING — a declared, deliberate cliff, and since Rev 14 it is a THERMAL cliff.** The fast mode arms on a **rate**: a step load rejection must exceed **40 MWe**, or a ramp must exceed roughly 40 MWe/min. On the Rev 14 plant the steam generator's liquid soaks a sub-threshold rejection slowly enough that pressurizer spray keeps up, so the excursion is carried by **temperature**, not pressure — measured: a **39 MWe rejection does not arm** and Tavg runs to 600.1 °F (315.6 °C) hands-off, roughly **20 °F past program**, with pressure held 95.7 psi (0.66 MPa) clear of the PORV; **41 MWe arms and is caught** at 582.4 °F (305.8 °C) on program. Your cue is the **Tavg/Tref deviation**, not a relief lift. (Pre-Rev-14, the compressed secondary bottled in seconds and the uncaught side ran to the PORV setpoint — that was the clock's rendering, and older screenshots will show it.) **Rod control in AUTO does not absorb the excursion**: engaging it still climbs ~15 °F past program (593.2 °F / 311.8 °C measured), and its 39 MWe cut undershoots ~15 points deeper than a caught 41 MWe cut — the smaller upset is still the worse plant. (The shipped lineup has the rods in **MANUAL** — see `03` §14.3.) The arm is also **blind to staircases** — 60 MWe delivered as four 15 MWe steps never arms at all.
>
> This is a ruled, intentional limitation, not a defect. Lowering the arm is not the fix: an arm low enough to catch an ordinary 15 MWe dispatch cut would leave the dump venting forever, holding the reactor at 100 % and destroying the load-follow behaviour. The sub-threshold rejection is a manoeuvre **you** are expected to handle, and the board's temperature program is how you see it.

**The dump's mass flow carries the steam pressure** — a valve on a blown-down generator passes little, however far open it is, so a deep cooldown self-arrests as pressure approaches the setpoint you asked for rather than running to the model floor. **There is no automatic rate limiter on a dump cooldown**: the board gives you a cooldown-rate meter and the **RCS COOLDOWN RATE HI** annunciator at the 100 °F/hr class limit (**A34**), and holding the plant inside it is your job.

**There are two steam paths, and only one of them needs the condenser.** The turbine bypass dumps to the condenser and dies with it. The **atmospheric dump valves (ADV)** vent to atmosphere, sit upstream of the isolation valve, and work whether the condenser is there or not — they are the cooldown path when it is gone. Measured: with the condenser lost and the ADV opened, the plant cools from 579.2 °F (304 °C) to about 370.4 °F (188 °C) and reaches shutdown-cooling entry temperature; with the ADV left shut it holds hot at the safety band indefinitely, which is what this simulator did before the valves existed.

**The ADV ships in AUTO**, so it modulates on its own to hold steam pressure at its setpoint, the way a real plant's atmospheric dumps do. Three consequences worth knowing.

First, **AUTO caps pressure — it does not cool the plant.** A bottled generator settles just above the 1272 psi (8.77 MPa) setpoint — measured 1276 psi (8.80 MPa), the valve holding about 13 % open — instead of parking on its 1350 psi (9.31 MPa) code safeties, but it stays hot: measured with the condenser lost, Tavg holds at 576.5 °F (302.5 °C) indefinitely. Starting a cooldown still means lowering the ADV setpoint or opening the valve.

Second, **an available ADV now catches even the fast transient** (Rev 14). With the tube-bundle node buffering the bottling burst, an MSIV closure at power peaks at **1345 psi (9.27 MPa) — five psi under the code-safety pop — with the ADV wide open**, and the safeties stay seated: the correct relief hierarchy, the controllable valve ahead of the spring backstop. The code safeties earn their keep on the night the ADV is **not** there — tagged out, failed, or air-lost — which is exactly the premise the "Bottle the Boiler" mission now states on its card: with the ADV out of service, the closure pops the safeties at ~43 seconds and they carry the bottled generator. Coming *up* from a blown-down break there is no spike either way, and the generator holds thermal equilibrium with the primary (steam pressure tracking the saturation pressure of Tavg) as decay heat re-warms them together.

Third, **a fully-open ADV cools far faster than the technical-specification limit** — measured at about 630 °F/hr initially, six times the 100 °F/hr limit (re-measured after the decay-heat refit lowered the opposing decay load) — so the cooldown-rate meter and the **RCS COOLDOWN RATE HI** annunciator (**A34**) are live equipment during this evolution, and throttling to stay inside the limit is the skill.

### 8.4 Feedwater, AFW, and the isolation chain

Main feedwater requires the **condensate pump**, an available **condenser**, and an **open MSIV** — the feed pumps are steam-driven off the main line downstream of the MSIV, and the condensate pump draws from the hotwell. Any of the three closes the chain: heat-sink loss → main feed loss → SG inventory falls → low-low level trip. **The ride-out plant trips on a genuine limit, never on anticipation.**

**The hotwell closes the secondary loop** (owner ruling, 2026-12-16, #950). Steam the turbine and the steam dumps pass to the condenser lands in the hotwell; main feed draws from it; steam from the generator safeties, the atmospheric relief valve or a steam line break leaves the plant. Auxiliary feed still comes from its own supply, the condensate storage tanks. So the generator and the hotwell now trade the same water: hold main feed at full flow through a 100 → 80 MWe load drop and the generator gains 6,895 lbm (3,127 kg) in 272 s while the hotwell loses exactly the same, to a billionth of a kilogram, until the 90 % high-high level trips the turbine. The size is Ginna's — *"28,000 gal in each of two condenser hotwells"* (UFSAR ch10 Table 10.1-1) — scaled to this plant by power, 9,465 gal (35.8 m³) at normal level, with an equal empty volume above it for surge (§10.4.3), so normal reads **50 %** of the gauge. The normal band, **43.75–58.3 %**, is borrowed as a ratio from the Westinghouse Technology Systems Manual's reference plant (§7.2, ML11223A246: makeup opens at 21 in., reject at 28 in., normal 24 in.); Ginna gives no numbers. Below **5 %** the feed pumps start losing suction and their delivery falls to zero at empty. That curve is a design choice no source gives, and there is no feed pump trip on it, because Ginna lists low suction pressure as an alarm. **Makeup and reject against the condensate storage tanks (CST)** are a coordinator recommendation pending the owner's ruling (2026-12-16). They are on by default and can be switched off, which restores the hotwell without makeup exactly. The CSTs are Ginna's two 30,000 gal tanks (UFSAR ch10), which *"provide water to the suction of the preferred auxiliary feedwater pumps, water for hotwell makeup, and storage capacity for rejected hotwell water"*. Scaled by power that is 10,141 gal (38.4 m³), and every start opens with them at 80 % (a choice; no source gives a normal level). Aux feed now draws from them first. When they run dry it carries on from service water, which Ginna lists as *"Unlimited service water"* (Table 10.1-1). The simulator makes that switch instantly; a real crew has to line it up. The valves travel over the reference plant's settings taken as ratios: makeup opens at 43.75 % and is fully open at 16.7 %; reject opens at 58.3 % and is fully open at 83.3 % (WTSM §7.2). Each passes at most 36 lbm/s (16.4 kg/s), 10 % of rated steam. That capacity is a choice no source gives, sized above the 22 lbm/s (10 kg/s) mismatch the held-feed load drop makes. Generator, hotwell and CST together stay constant to a fraction of a gram except for what is vented. Measured: at hot zero power the hotwell climbs to the reject point in about 3½ hours and is then held near 59 %, with the CST near 64 %. With the turbine tripped, the dumps off and aux feed running, CST LVL LO (40.6 %, the technical-specification minimum) comes in at 53.5 min and the tanks are empty at 137.5 min. **With makeup off**, a long run on the dumps from aux feed fills the hotwell about 3,700 lbm (1,700 kg) an hour at hot zero power, and above 100 % the gauge pegs while the mass keeps counting. With the turbine tripped, the dumps off and main feed matching what the safeties vent at decay heat, the hotwell lasts about **2½ hours**: the pumps start starving at 152–158 minutes. The water drawn in the condenser on the board follows the hotwell level instrument, and **HOTWELL LVL LO** and **HOTWELL LVL HI** come in at the edges of the band (**06** PWR-A47, PWR-A48), with **CST LVL LO** on the tanks (**06** PWR-A49).

**AFW is rated at 86.2 gpm** for both pumps together — Ginna's sourced 510 gpm (one 170 gpm motor-driven pump plus a turbine-driven pump at twice that) scaled by power, 300/1,775. (Through Rev 16 this read "15 % of rated feed capacity", which was the retired engine's normalisation against a different plant's feed rating.) It auto-starts on the **17 % low-low** narrow-range level — the same signal that trips the reactor (single-signal, as in the real plant retired the 3-point offset this plant used to carry). It **latches**: the pump demand has no reset and stands until the operator secures it, as in a real plant. Delivery is capacity × **operator throttle** — the flow control valves, one set downstream of both pumps. **The turbine-driven pump runs on steam from the generator**, so it needs pressure there (#877). It delivers its full rating down to **134.6 psia (0.928 MPa)**, the steam pressure at 350 °F (176.7 °C), where *Mode 4, Hot Shutdown* begins. Ginna's Technical Specification Bases require aux feed only *"as the plant cools to MODE 4 conditions"* (B 3.7.5). Below that its flow falls in a straight line to nothing at atmospheric pressure. The straight line is a design choice, because no source gives the pressure where the pump is lost. Start it on a cold generator in *Mode 5, Cold Shutdown* and it delivers nothing. **A steam-line break does not stop it**: Ginna's turbine takes steam from *each* steam line (UFSAR ch10), so a break on one line leaves it running on the intact generator. This plant has one lumped generator, so while a break is active the pump gets full steam. The motor-driven pump does not care about steam pressure.

**Where the level hold lives differs between the two engines, and it matters.** The retired engine holds level *inside* the steam generator model — a built-in proportional taper, full flow below 32 %, shut by 40 %, which the operator cannot leave. **The current plant holds it in the control layer instead**, as the `afw_level` automation channel: full flow below **28 %** of narrow range, tapering shut by **38 %**, about a sourced target of **33 ± 5 %** (Westinghouse Technology Systems Manual §19.0, ML11223A342 — *"maintain steam generator levels at 33 ± 5 % narrow-range level indication … by throttling"*). The difference is the point: **you can take that channel to MANUAL and throttle by hand**, which is what a real operator does — *"it is necessary to throttle AFW flow to control RCS temperature at this point"* (WAT 05 Transients, ML11216A094). Either way the hold senses **the level instrument** — so a failed level sensor fools the AFW regulator exactly as it fools you.

**And the generator has a top.** Above the top of the narrow range the separators stop keeping up and the export starts carrying liquid into the steam lines; by the top of the wide range the shell is water-solid and passes whatever is fed to it. Carryover is what turns unthrottled aux feed into an *"excessive cooldown of the primary system"* (R.E. Ginna Technical Specification Bases, ML20339A221), and the **high-high level turbine trip at 90 % narrow range** gets the machine off the line before the water arrives (Westinghouse Technology Systems Manual §3.2, ML11223A213). Measured with the valves left wide open through a loss of offsite power: the generator pins at **245 %** of its nominal inventory and the primary cools **190 °F (105.6 °C)** in five hours.

**Feedwater carries enthalpy.** The heat crossing the tube bundle first raises feed to saturation, then boils it — so overfeeding cools the generator and drops its pressure (the classic overcooling signature, with a small power rise on moderator feedback), and cold auxiliary feedwater is a **genuine heat sink**: at decay-heat levels, full AFW flow absorbs more heat than crosses the tubes, steam generation stops, and the plant is pulled below the no-load anchor until the level hold throttles the flow back. Main feed is modelled at a **constant final feed temperature of 435.2 °F (224 °C)** — since Rev 14 the top of the R.E. Ginna UFSAR's sourced 390–435 °F final-feed band (the earlier 440.6 °F sat just above it) — and the regenerative heater train is still not modelled, so feed temperature does not fall at part load (declared, §12.16).

> **Where that sentence stops being true: 363 psi (2.50 MPa).** "Raises feed to saturation, then boils it" assumes the feed is *colder* than the shell. Saturated water at 363 psi is 435.2 °F — exactly the modelled feed temperature — so **below that steam-generator pressure the constant-temperature main feed is the hotter stream and adds heat instead of absorbing it.** It is small and short-lived (§12.16 measures 0.7–2.6 MJ over about two minutes on a fast secondary blowdown, peaking at 120 kW), because the level controller shuts the regulating valve as the generator empties. Auxiliary feedwater is unaffected — it arrives at ~70 °F condensate-storage-tank temperature and is a heat sink at every pressure. Below 363 psi, read the heat sink as **AFW**, not main feed.

**AFW pumps can run against a shut discharge valve.** When they do, discharge pressure sits at **shutoff head, 1204 psi (8.3 MPa)** rather than at the generator pressure they feed. That distinction is the tell separating "AFW blocked" from "AFW not started" — and it is the TMI-2 pumps-running/valves-shut condition. **It is not only a casualty picture**: the level controller throttles the flow control valve shut whenever the narrow-range level sits above its 33 ± 5 % band, so an ordinary post-trip ride with the pumps started early spends a large fraction of its time here — measured 496.6 s of the first 1100 s. A delivering pump reads the generator pressure itself: this plant has no pump head-flow curve (§12.16), so the gauge models the two **ends** of the curve, shutoff and the injection point, with no line drawn between them and no discharge margin added. The shutoff head itself is **unverified** — no auxiliary-feedwater pump curve or shutoff figure appears in the source corpus.

### 8.5 The MSIV and SG safeties

**SG code safeties are upstream of the MSIV** (pop 1099 psi (7.58 MPa), reseat 1063 psi (7.33 MPa)), above the 1020 psi (7.03 MPa) dump setpoint. They are the relief that remains when the generator is bottled — and they are **self-actuating spring valves**: the pop and reseat act on the steam pressure itself, not on an instrument channel, so a failed steam-pressure transmitter changes what the gauge reads, never whether the valves lift.

**The steam lines isolate automatically on two signals, and neither is a flow/pressure coincidence.** This plant has no high-steam-flow-with-low-steam-pressure leg. The paragraph that described one, with its rate-compensated 600 psi leg and +2 to +3 s timings, was written for the retired engine and is withdrawn (2026-12-14). What is built is listed below. **You cannot reopen the valve while an isolation signal stands.**

The isolation **cannot tell where the break is**, and neither can a real one: it fires identically on an upstream break, where shutting the valve changes nothing because the break is on the generator's side of it. **The containment-pressure leg IS built, auto-only and sourced** — WTSM 12.3, main steam isolation on *"(1) a high-high containment pressure signal or (2) high steam flow coincident with…"*, this being signal (1): a break inside containment that pressurizes the building past the sourced **30 psig (44.7 psi absolute / 0.308 MPa)** high-high shuts the MSIV even if it never spikes steam flow, and the valve latches shut. Proved by injection — on the full-size cold-leg LOCA the building passes that setpoint and `msli_ctmt` latches at **59.6 s**, shutting the valve (§12.4d). **The high-high steam flow leg is built too** (2026-12-14, Ginna TS Bases B 3.3.2 Function 4e: *"The main steam lines isolate only if the high-high steam flow signal occurs coincident with an SI signal"*): 1.55 of rated flow with safety injection latched shuts the MSIV. Until that date the same bistable started safety injection on its own, so one failed steam-flow channel tripped the reactor at 2.1 s; now it starts nothing by itself. Measured with the flow channel failed high and SI from low pressurizer pressure: the valve shuts 2.4–2.5 s after SI, and at full power with the ADV and dumps wide open the lowest Tavg is 476.3 °F (246.8 °C), against 314.3 °F (156.8 °C) on the same ride with no failed channel and so no isolation (the dumps sit downstream of the valve, the ADV upstream). Since 2026-12-14 the row reads the **total steam flow** channel (`sg_steam_flow`, Ginna's venturi, which sits ahead of the safeties, the relief valve and the MSIV, UFSAR ch10 §10.3), so it counts the dumps, the relief valves and a steam line break. The turbine's own channel reads near zero after a trip. The real transmitters feed both control and protection: *"The steam flow transmitters provide control inputs"* (TS Bases B 3.3.2 Function 4d), and here the same channel drives the feed controller. Two parts of the real function remain declared. First, the steam-flow setpoint is fixed, where a real one is programmed on turbine load, so this plant under-protects at low load (§12.19). Second, Ginna isolates no-load breaks with **high steam flow coincident with SI and low Tavg** (Function 4d). That function is not modelled: it would add a low-Tavg channel to the logic, and the large breaks it does not cover are isolated anyway. This plant has no high-steam-flow-with-low-Tavg leg. A downstream break between that function's setpoint (Ginna: 1.5E6 lbm/hr per line at 1005 psig) and 1.55× rated therefore waits for the operator. Ginna's Bases accept that below the setpoint: *"Steam line breaks which result in < 1.50E6 lbm/hr do not require automatic action to isolate"*. Measured on the steam line break (**07 PWR-E19**): a 100 % downstream break starts safety injection on low steam-line pressure at 3.3–3.7 s and the valve shuts at once. 30 % and 50 % at hot zero power (peak 0.71× and 1.10×) and 50 % at full power are never isolated. Ginna shuts the valve 7.0 s after the coincidence (Table 15.0-6); here it starts closing on the coincidence itself.

A **main steam line break is a casualty you can inject** (2026-12-14, PWR-E19), at either of two locations. A break **downstream** of the MSIV, outside containment, is isolable: shut the valve and the blowdown stops (measured, no break flow 30 s after the valve shut). A break **upstream**, inside containment between the SG and the valve, is on the wrong side of every isolation this single-loop plant owns. No valve you shut reaches it, and its steam pressurizes containment. **It blows the one generator down to containment pressure** (OWNER RULING 2026-12-14: "B"). Ginna's analysis keeps an intact generator (*"These four valves prevent blowdown of more than one steam generator for any break location"*, UFSAR ch15 §15.1.5.3.1), and this plant has only one. Measured at 100 % from full power: containment peaks at 78.5 psig (0.643 MPa), above the 60 psig design pressure and Ginna's 59.6 psig limiting case. There is no containment relief valve (owner, 2026-12-14). No failure point is modelled, because the containment's real capacity above design is not in the source set (UNVERIFIED). With aux feed running the generator does not boil dry: the feed boils out the break, and the spray and fan coolers carry the heat. The flow is choked steam from the generator's pressure through the break area, with no friction and a discharge coefficient of 1.0 (Ginna UFSAR ch15 §15.1.5.4.1). The law is an ideal-gas nozzle, and its one constant (the steam's isentropic exponent, 1.135) is recalled, not sourced. 100 % is Ginna's 1.4 ft² break on one of its two generators. This plant's one generator stands in for both, so the area is doubled and then scaled by power: 0.47 ft² (0.044 m²). The break passes dry steam only.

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

Electrical output is a product of factors:

```
MWe = (turbine steam admission) × 100 MWe × (rpm / 1800) × (vacuum / rated vacuum)
```

A disconnected or tripped generator produces zero regardless of shaft speed.

**The first factor is what the turbine is ADMITTED, not what the reactor makes** — governor
position, not core power. The two are the same number in steady state and diverge in exactly
the states that matter: through a load rejection the steam dump vents the difference to the
condenser, so electrical output falls with the *turbine's* steam while core power is still
coming down. Read against core power instead, a 50 MWe demand at full power indicated
**98.8 MWe** with the dump at 48 % — the operator asked for 50 and the gauge said 99.

**Condenser vacuum is genuinely modelled against circulating-water temperature.** The condenser pulls exhaust down to saturation at the condensing temperature, which sits a terminal difference above the circ-water outlet — and the temperature rise across the tubes grows with load, so the derate bites hardest at full power. Warm circ water means less vacuum, less output at the same steam flow, and a shorter walk to the vacuum trip. Cold circ water buys vacuum **above** nameplate: the winter uprate is real here, capped at a practical condenser floor.

**The rotor coasts down on windage and bearing friction** toward rest when tripped or unloaded. Synchronised to the grid, it holds rated speed at any load, because a synchronous machine does.

**There is no turbine roll and no no-load speed hold, so the rotor never turns off line** (§12.14). A real machine is rolled to rated speed on no-load steam and held there ready to synchronise; here an unloaded rotor with no steam simply coasts to rest, and going on line takes it from wherever it is to rated in one step. The consequence to know is that **shaft speed is never an independent variable**: it is 1800 when synchronised, falling when not, and nothing in between that you can drive.

---

## 10.0 Instruments — the layer between truth and you

This is the part of the model the whole trainer is built around. **Trips, alarms, automatic actuations, scenario triggers and every gauge read instruments — never true state.**

### 10.1 What an instrument does to a value

In order: **first-order lag → noise → range clipping → active failure**.

| Property | Notes |
|---|---|
| **Lag** | Per instrument, in simulated seconds (Tavg 4 s; primary pressure 0.5 s; power range 0.1 s) |
| **Noise** | Per instrument sigma, sized so visible jitter is roughly 0.3–0.6 of the readout's display step |
| **Range** | Hard clip. A gauge pegged at its limit **cannot cross it** — which is why trip setpoints must sit inside the range |
| **Failure** | `stuck` · `drift` · `noisy` · `dead` |

Noise is **not** simple white noise. It is a correlated random walk with a configurable correlation time, so readings *wander* rather than jumping the full width of their band between samples — and it **tapers with signal**, so a secured pump's flow indication sits at a still zero instead of hunting around it.

> **NOTE — where damping lives.** Measurement noise (the sensor wobbles, the process is steady) stays uncorrelated in the plant model, and the calm look of the board comes from the **indicator's own damping**, which is a display property. Process noise — where the thing genuinely is moving, as narrow-range SG level genuinely does — is correlated in the plant, because a controller really does see it. Damping *that* at the indicator would be lying about the plant.

### 10.2 Derived indications inherit their inputs' faults

**Subcooling margin is computed from the instrument pressure and the instrument temperature** — never from truth. It therefore inherits their lag and any failure. This is deliberate and it is the whole TMI lesson: subcooling margin is the most trustworthy single number on the board *and* it is still an instrument.

**The temperature side reads the hotter of two channels (Rev 13): the loop bulk and a core-exit thermocouple.** On a covered core the two are the same number by construction and the margin behaves exactly as it always has. Over an uncovering core the exit channel reads the steam superheating against the exposed cladding, so the margin goes hard negative and **SUBCOOL LOST** lights while the bulk — by then quenched cold by injection — would have read comfort. This is the post-TMI inadequate-core-cooling instrumentation, as required: the indication "must cover the full range from normal operation to complete core uncovery", displayed as "the highest of all operable thermocouples" (NUREG-0737, Item II.F.2 and its Attachment 1; the channel's 200–1800 °F range is that attachment's figure). Being an instrument, the thermocouple can fail like any other — a channel failed low hands the margin back to the bulk datum, which is the pre-Rev-13 gauge exactly.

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

Until 2026-07-29 the **low-flow reactor trip read true flow**, because no flow instrument had ever been built. It was the last exception in the plant, and it meant the single most safety-significant trip could not lag, could not drift, and could not be fooled — so it could not be *taught*. It now reads `loop_flow`, an ordinary instrument with lag and injectable failures, and **there is no exception left**: every trip and actuation on this plant reads an indication.

**RCS Loop Flow** is modelled on the real measurement: **elbow taps** on the crossover-leg 90° elbow, reading the differential pressure between the inner and outer radius of the bend, with ΔP ∝ flow². Nothing is inserted into the flow path. Real accuracy figures for this channel are ±10 % absolute, with trip-point repeatability around ±1 %.

The **setpoint is 87 % of rated, blocked below P-7 (8 % power)**. Measured on this plant, an RCP trip from full power: indicated flow crosses the setpoint at **3.7 s**, the trip fires at **4.6 s** on the sourced one-second delay, and the core **never voids at all** — peak void fraction **0.000**, indicated subcooling bottoming at **38.4 °F (21.3 °C)**. The trip does its job with margin to spare, which is the un-dramatic answer and the true one.

**One departure remains, and it is deliberate: this plant has ONE flow channel**, where a real Westinghouse unit has **three detectors per loop and trips on 2-of-3**. That follows from the plant being single-loop and from every other protection function here being single-channel too — but be clear about what it costs, because it is the thing this event is built to teach:

> A **stuck-high flow transmitter defeats the low-flow trip completely.** Measured with the channel frozen at 100 % and the pump tripped: **RCS Flow - Low never actuates at all**, and what stops the event is **Overpower ΔT at 8.5 s** — a different channel, a different instrument, catching the *consequence* rather than the cause. 2-of-3 coincidence exists precisely to stop one lying transmitter from doing this.
>
> **Note what this plant does NOT do**, because the difference is the point: the core still does not void (peak 0.000) and peak fuel reaches **1292 °F (700 °C)**, far below any damage threshold. The ΔT protection is fast enough here that a lying flow channel costs about four seconds and a different trip, not a damaged core. On a plant with weaker ΔT protection the same lie is far more expensive.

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

## 11.0 What the engine does *not* decide

The physics engine models **hydraulics and thermodynamics**. It makes **no control decisions**. This boundary is deliberate and it has an operating consequence.

| Lives in the **engine** | Lives in the **control layer** |
|---|---|
| Valve flow while open | *When* a valve opens — including **relief-valve and code-safety logic** |
| Turbine rotor dynamics | The turbine **trip** decision (low vacuum, overspeed) |
| Pump flow and coastdown | Trip setpoints, ESF actuation, permissives, interlocks |
| Heat transfer, inventory | Alarm setpoints and classification |

**Even mechanical relief logic lives in the control layer**, reading the pressure *instrument* against the pop and reseat setpoints. That is a design ruling, not an oversight: it means relief behaviour can be manipulated and failed like everything else on the plant.

All protection setpoints, permissives and alarm bands are **data**, listed in `09_SETPOINTS_LIMITS.md`. They are not repeated here.

---

## 12.0 Deliberate simplifications

Each of these is intentional, acceptable for the educational purpose, and stated so you can judge when it matters.

| # | Simplification | What it misses | Does it change what you should do? |
|---|---|---|---|
| 12.1 | **Point kinetics — no spatial flux** | Local power peaking, axial tilts, flux redistribution on rod motion | **No** for this plant. The mechanisms are faithful; only spatial *magnitude* effects are absent. |
| 12.2 | **One lumped loop, one SG, one RCP** | Loop-to-loop asymmetry, individual SG isolation, single-loop transients | **No** — the plant genuinely *is* single-loop by design. This is the SLS-100's identity, not a compromise. |
| 12.3 | **Two-term decay heat** | Full ANS 5.1 accuracy; the two-term form is ~20 % accurate over hours to days | **No.** Decay heat exists, demands cooling for hours, and drives every long transient. |
| 12.4 | **Natural-circulation MAGNITUDE is fitted, not sourced** | The mechanism and its scaling are sourced (WTSM 3.2.6.3, ML11223A213); the flow **coefficient** is fitted to this plant's own energy balance, because no primary for the magnitude could be obtained. The "2–5 %" this manual quoted before was uncited inherited prose and is **not** the anchor | **Minor.** The lessons that depend on natural circulation — that a loss of offsite power is survivable, that it needs a liquid loop, and that it still needs a heat sink — are all shape, not scale. Do not quote this plant's percentage as a real-plant figure. |
| 12.4b | **Break discharge is an orifice law, not the Moody critical-flow model** | 10 CFR 50 Appendix K I.C.1.b requires the discharge rate to come from the Moody model, applied as a *discharge coefficient on the postulated break area*. Moody's critical mass flux depends on stagnation pressure **and enthalpy**; this plant has one lumped primary node and tracks no steam quality at the break, so there is nothing to evaluate it against. Break flow here is the incompressible orifice law, flow ∝ **√Δp** against the **live containment pressure** (the backpressure used to be a fixed 14.5 psi (0.1 MPa) constant; §12.4d) — the same form the manual's letdown orifices use | **Know which way it errs.** √Δp falls off **faster** than Moody does once the discharge flashes to two-phase, so a real break stays **stronger for longer** than this one as the plant blows down. The *shape* is right and it is what matters operationally — the break weakens as you depressurize, which is why closing the pressure difference is the response to a tube rupture, and why an RCS at containment pressure has stopped discharging. Do not read a time-to-empty off this plant as a real-plant figure. |
| 12.4c | **Water-solid: the surge stiffens and SPRAY STOPS WORKING — relief and the heaters keep their bubbled-plant gains** | When the pressurizer goes water-solid the only compressible volume in the RCS is gone, so an insurge compresses **liquid** and the pressure gain steps up to the bulk modulus (≈ 1.3 GPa, ~4× the bubbled gain). **Spray also loses all authority** — it controls pressure by condensing the steam bubble, and there is none — which is modelled because it turned out to be load-bearing rather than cosmetic: with spray still credited, it pinned pressure 164 psi below the code-safety setpoint and the safeties could not lift at all. **Break blowdown was added to the regime 2026-08-05**: on a liquid break the depressurization term is a bubbled-plant mechanism — liquid leaves, the bubble expands to fill the space, pressure falls — so with no bubble it is switched off and the break's mass moves pressure through the bulk modulus alone, which it was already doing. Counted twice, it held the plant about 2000 psi below the relief band, emergency injection never terminated, and inventory ran to the numerical ceiling. **Relief joined the regime with the proportional valve (Rev 14 — this row previously declared it deferred)**: at solid the per-unit-mass relief gain steps to the bulk modulus exactly as the surge's does, because with real valve mass flows the bubbled-plant gain could no longer pass unterminated injection and inventory walked to the numerical ceiling by a fourth road. What is still **not** modelled: the heaters have no bubble to flash but keep their normal-operation gain — unobservable in this regime (pressure sits above their setpoint) and ruled (F14). The historical caution stands: an earlier relief-only correction *on the old valve scale* was measured worse than nothing — it dropped the relieving equilibrium ~145 psi and un-deadheaded the injection | **Minor, and it errs toward calm.** A real solid plant is *harder* to control than this one: relief is stronger per unit mass and heater response is weaker. The lesson is intact and is the one that matters — **going solid costs you the pressurizer as a pressure controller.** Spray does nothing, the heaters cannot help, and the relief valve becomes your pressure control whether you wanted it or not. Do not read the cycling *rate* as a real-plant figure. |
| 12.4d | **Containment spray, the fan coolers and the steam-line isolation that goes with them are BUILT — auto-only, sourced** | Two anchors are still **sourced**, unchanged from before: Ginna UFSAR ch15 (ML20339A101) **1.0 × 10⁶ ft³ net free volume**, scaled to this plant on the CVCS volume ratio, and the initial condition **125 °F (51.7 °C) at 0 psig (14.7 psi, 0.101 MPa absolute)**, Ginna's normal operation (UFSAR ch6 §6.2.2.1.2.2, *"Normal operation atmosphere conditions are 125 °F ... and pressure of 14.7 psia"*; owner ruling 2026-12-15). The licensing analysis starts at 1.0 psig (TS Bases B 3.6.4, *"The initial pressure condition used in the containment analysis was 15.7 psia (1.0 psig)"*), a conservative bound; this plant starts where the plant is operated. **What is newly sourced, all Ginna documents**: WTSM 12.3 (ML11223A310) — safety injection backs up on **3.5 psig (18.1 psi absolute / 0.125 MPa)**, *"cannot be blocked by the operator"*; the high-high at **30 psig (44.7 psi absolute / 0.308 MPa)** starts containment spray AND shuts the main steam isolation valve, one bistable, two consumers. UFSAR ch15 Table 15.6-18a / 15.6-11H and TS Bases B 3.6.6 (ML20339A221) give the capacities and the licensed post-single-failure configuration this plant carries (HR9): **one** spray train (of two, 100 %-capacity each) at **1800 gpm (6.81 m³/min)** of **50 °F (10 °C)** refueling-water-storage-tank water, **28.5 s** response; **two** fan units (of four) credited on **any safety injection** — not a containment setpoint of their own — **44 s** response. **All four fan units run at power** (owner ruling 2026-12-12; UFSAR ch6 Rev 29, ML20339A065, §6.2.2.1.2.1: *"all four CRFC units during MODES 1 and 2"*; the TS Bases B 3.6.6 floor is *"at least two fan units are typically operating"*; §6.2.2.1.2.3: service water *"throttled for containment temperature control purposes"*), holding the building at the sourced 125 °F (51.7 °C) normal condition; they stop in a station blackout like the realign. The realign changes service-water flow, not the unit count, so it keeps all four running (the credited two is the licensed single-failure analysis, not a fan trip). **Five declared simplifications, none of them hidden inside the sourced numbers:** (1) **spray runs indefinitely** — no refueling-water-storage-tank inventory node exists (the same omission injection already carries); the anchor plant's 184,950 gal would feed one pump about 103 minutes before the switchover to sump recirculation this engine does not model; (2) **spray efficiency is 1.0** — drops are assumed to reach thermal equilibrium with the atmosphere, optimistic, and this does **not** cancel item (3); (3) **the structural heat sinks are BUILT** (#799, owner ruling 2026-12-15, *"Add the containment heat sinks"*): the fifteen exposed rows of Ginna UFSAR ch6 (ML20339A065) Table 6.2-19 — **144,018 ft² (13,380 m²)** of insulated and bare liner, concrete, refueling-cavity stainless and crane, beam and grating steel, layered as the table gives them, scaled to this plant on the free volume — with Table 6.2-20's conductivities and volumetric heat capacities; the five sump rows are left out because the licensing model treats them as submerged. Heat reaches them on the **Uchida** condensing coefficient, NUREG-0800 SRP 6.2.1.5 (ML052070492) BTP CSB 6-1 Table 3, **2 Btu/hr-ft²-°F (11 W/m²·K)** at 50 lb of air per lb of steam up to **280 (1,590)** at 0.1, taken at 1.0×, not the SRP's 1.2× minimum-pressure multiplier; Ginna's own model uses GOTHIC's diffusion-layer correlation, which has no closed form here. Uchida **understates** what the walls take while a break is violent, so peaks still read somewhat high. The energy the atmosphere loses is the energy the slabs hold, to 1 part in 10¹³, and comes out as condensate (0.97× the latent heat, `run_pwr2_ctmt_hsink`). Measured from the 0 psig start, large cold-leg break at severity 1.0 from full power: peak **39.3 psig (0.271 MPa)** against **47.8 psig (0.330 MPa)** without the walls (seed 4660; 39.2 at seed 819844). Integrated to the peak, the walls hold 0.85–0.89× of what the Uchida film would pass against their own face temperature, at every break size tried — the uptake is conduction-limited, so a factor of two on the coefficient moves the peak about 1 psi. The licensed 55.42 psig is a double-ended hot-leg rupture; this plant's `large_loca` at full severity is a 20 cm² (3.1 in²) hole, 0.75 % of a double-ended cold leg, so the comparison bounds it and no more, under Ginna's licensed **55.42 psig, 285.0 °F** (ch6 §6.2.1.2.2.8); the inside steam line break from full power, 100 %: **69.1 psig (0.476 MPa)** against 78.5 psig (Ginna's licensed limiting steam line break: 59.6 psig, ch6 §6.2.1.2.3.11, with the intact generator isolated). The walls alone did **not** make a small break trip before containment pressure: at the analysis' 1.0 psig start, 5 % (1.0 cm²), containment reached 3.5 psig at 60.3 s and the plant 1,760 psig (12.24 MPa) at 76.6 s. From the 0 psig start the order is the source's: low pressure at **78.7 s**, containment 3.5 psig at **96.1 s**; on the guided list the reactor trips first on **overtemperature delta-T at 1 min 10 s** (1,866 psig) and safety injection comes on low pressurizer pressure at 1 min 25 s; (4) **the fans' sink temperature is the 125 °F (51.7 °C) normal condition, not the sourced 30 °F (−1.1 °C) service water** — deliberate, and it doubles as the normal-operation temperature controller: with no structural heat sink and no normal heat load from hot piping (the load the UFSAR says the fans are *"sized to remove"*; no source gives its size), a service-water-keyed term would drag a recovered containment about 95 °F (52.8 °C) below its documented resting point. With no break, the fans therefore remove nothing and an intact containment sits at 125 °F and 15.70 psi (0.1082 MPa) on every initial condition, 12 hours unchanged (measured hot full power, hot shutdown, cold shutdown); (5) **exactly one fitted constant in the whole build**, the fan-cooler heat-transfer coefficient. UFSAR ch6 §6.2.2.1.1.2 now gives one unit's accident duty — *"a minimum heat removal capability of 54.6 x 10⁶ Btu/hr with containment conditions of 74.7 psia, 286 °F saturated steam and air mixture"* with 80 °F service water (16.0 MWt), later reduced by an unprinted bounding value — and the fit gives **45.8 × 10⁶ Btu/hr (13.4 MWt)** per unit at the same 286 °F, 84 % of the printed minimum; it was not moved (owner decision pending). Before that duty was found it was bounded by two sourced facts instead: GEND-061 orders spray ahead of the fans (*"Heat transfer from the containment atmosphere to containment sprays is rapid compared to heat removal by containment coolers"*, measured **9.2 MWt vs 3.9 MWt** at their peaks on two fans; four fans, 2026-12-12: 9.1 vs 7.5 MWt) and TS Bases B 3.6.6's **59.7 psig** design limit bounds it from above. Still absent, unchanged: the pressurizer relief tank (relief and safety discharge go straight to the atmosphere), sump recirculation and sump geometry (`containment_sump_pct` stays an honest display scale, not a level), and **recombiners**, the whole hydrogen half — §12.4e, and the ruling that authorised this row named spray, the fans and the isolation, nothing else. There is still no design or failure pressure beyond the sourced 59.7 psig limit — NUREG-1431's bracketed `[44.1] psig` template value is still declined | **The mitigated peak sits 11.3 psi under the 59.7 psig design limit on four fans (48.4 psig, 2026-12-12); on the two-fan case it was 1.9 psi under (57.8 psig, 2026-09-21 — thin, and by declared choice)**: the fan coefficient was **not** retuned to widen it, because doing so would hide the missing structural-heat-sink term (3) behind a fitted one (5). Measured full stack, cold-leg LOCA failure at full size (severity 1.0), full power, 600 s: **78.5 psig (0.643 MPa)** unmitigated and still climbing, **70.0 psig** fan coolers alone, **62.7 psig** spray + isolation alone, **57.8 psig** with both — the only case that **turns over**, peaking at **403 s**. *Re-measured 2026-12-12 with FOUR normal-operation fans, full stack, large cold-leg LOCA at severity 1.0, 20 minutes at 1x: peak **48.4 psig (0.434 MPa) at 230 s** after the break (two fans: 50.4 psig at 460 s), core uncovers at 430 s (two fans: 450 s); spray is delivering at 90 s either way; fan coolers peak 7.5 MWt against spray's 9.1 MWt (full stack, `run_pwr2_ctmt_esf`; 3.8 MWt on two); containment high-high at 61.7 s (was 60.4). The four-case table that follows was measured on TWO fans and is not re-run. Earlier, 2026-12-11 with two normal-operation fans (#894), same runner, pressure at 450 s:* both **51.5 psig** (was 51.1), fan coolers alone **59.2** (was 59.0), spray alone 55.3 and neither 64.3 unchanged; in a separate 20-minute full-stack ride the peak is **50.4 psig (0.449 MPa) at 456 s** after the break, against **53.7 psig (0.472 MPa) at 247 s** without the normal fans, and the core uncovers 74 s earlier (445 s against 519 s) — the fans already running at the break lower the backpressure, so the loop blows down faster. The 403 s / 57.8 psig figures above predate both. Containment high-high latches spray/isolation at **59.6 s** (spray delivering at 88.2 s); the containment SI backup is still the first safety-injection path to latch, at **5.56 s** — after its 2.0 s confirmation hold, and after the overtemperature ΔT trip at 4.76 s. **In a station blackout none of it delivers** — spray and the fan coolers are AC loads and stay dark, and the ride is bit-identical to the unbuilt plant. **The main steam isolation valve is NOT an AC load and still shuts** — the one piece that survives a blackout. There are still no containment controls on the board — automatic only, by design, so the player is not handed controls with nothing to teach — so there is nothing to operate from the panel; the annunciators (**06** A36–A39) and the Physics tab are the window. Do not read the psig values as a licensing calculation. |
| 12.4e | **Hydrogen is generated and it ACCUMULATES — nothing removes it, and it never burns** | The generation is real and sourced, and that half is unchanged: hydrogen comes from the same Baker-Just reaction event as the cladding oxidation heat — Zr + 2 H₂O → ZrO₂ + 2 H₂, two moles of hydrogen and 190 kJ per mole of zirconium (GEND-061 §4.3; 10 CFR 50 Appendix K mandates Baker-Just for *"hydrogen generation"* by name) — so the inventory and the heat cannot disagree. `ctmt_h2_pct` is a **LIVE** field — since 2026-12-11 it counts only the hydrogen the primary has **vented** to the building through the relief valves or a break (§12.4f), not every kilogram the instant it was made; before that change it was the oxidised clad mass turned into moles and taken as a mole fraction against the containment atmosphere's own tracked air and vapour, with **no fitted absolute scale and no transport time constant** — the concentration is the stoichiometry over the building's own gas ledger, so the two anchors the old row balanced a fitted constant between are not needed. What is **NOT BUILT**: the **recombiners** (`ctmt_recomb_demand` / `ctmt_recomb_active`, registered statics, permanently false — existence is sourced, WTSM 5.0 and NUREG-0737 II.E.4.1, but no capacity figure exists in any lane's corpus) and the **burn** (`ctmt_h2_burned`, a registered static **0**). Hydrogen on this plant reaches the flammability limit and **does not ignite**, so there is no ignition point, no consumed fraction, no pressure spike, no gas-temperature excursion and no one-time latch left to declare. The **4.1 v/o** lower flammability limit is still live as an ALARM and is alarm-only — nothing actuates on it (**09** §5.0) | **Know what is lost and what still teaches.** Lost: TMI-2's burn, the single sharp spike the crew first read as electrical noise, and the slow-tail lesson the recombiners carried. What remains is the harder half and it is honest — **hydrogen accumulates and there is nothing in the building that removes it.** Measured full stack on a station blackout with auxiliary feedwater failed: the cladding climbs from 654.9 °F (346.1 °C) to **3156.8 °F (1736 °C)** over three hours as the core uncovers completely, and `ctmt_h2_pct` reaches **2.23 % by volume** at the point the fuel-damage latch sets and the simulation ends (§13.0) — still short of the 4.1 % alarm on that path. **Generation is strongly path-dependent, because the reaction self-gates on temperature, and knowing which paths reach it is the operator-relevant part.** At 572 °F (300 °C) the Baker-Just law integrates to 0.07 mg/cm² in a *year*, so a path whose cladding stays near the coolant makes no hydrogen whatever. The Three Mile Island paths no longer stay there: this row once quoted **555 °F (290.6 °C) at 94 % uncovered** on that walkthrough's ride, and since the uncovered-core fixes (§5.5; 2026-11-12, 2026-12-11) its cladding passes the damage latch and reaches the 3362 °F (1850 °C) melt hold, oxidising 18 % of the cladding by the latch (measured 2026-12-11). Its hydrogen percentage was not re-measured for this row. Do not quote this plant's hydrogen percentages or its clock as real-plant figures. |
| 12.4f | **Hydrogen in the primary — a lumped gas that takes room, adds pressure and blankets the steam-generator tubes (2026-12-11)** | **Built, small and declared.** The source is the same oxidation as §12.4e: Zr + 2 H₂O → ZrO₂ + 2 H₂, two moles of hydrogen per mole of zirconium (GEND-061 §4.3). Only the hydrogen made with the cladding at or above GEND-061's onset — *"very little hydrogen is generated until zirconium temperatures exceed"* 1200 °F (648.9 °C) — becomes gas; below it the reaction still integrates (measured 0.86 g an hour at full power) and that normal corrosion hydrogen stays with the cladding and the coolant, so a healthy plant is unchanged. **Where it goes:** GEND-061 §4.3.2 — *"The large regions of the RCS that held hydrogen during the accident are the reactor dome, pressurizer, hot legs, and the upper sections of OTSG-A and OTSG-B."* Here the gas follows the Piston Model (NUREG/CR-5855 App. B, validated there against the Semiscale S-NC-6 test): steam compresses it into a *passive* region of the steam generator that condenses nothing and sits at the **secondary** temperature — first the gas space above the cold-leg loop seal, then the outlet plenum and tubesheet, then the tubes from the outlet side back, each tube length it fills shortening the condensing length. Past the generator it fills the vessel head, upper plenum, hot leg and the rest, each up to 90 % of its volume, an ideal gas taking a node's **steam** room before its water. Its volume is solved inside the pressure solution, so **the plant pressure is the total pressure, steam plus hydrogen** — GEND-061 reads the TMI-2 data the same way: *"any difference between the system total pressure and the steam pressure can be attributed to the presence of a noncondensable gas"*. **How it leaves:** with the steam the relief valves and a break discharge, in proportion to its share of the steam space; gas the loop has no room for leaves through any open path at once. What leaves is what the building's hydrogen (§12.4e) now counts. **The blanket:** with the reactor coolant pump stopped, the tube length the gas fills past the outlet plenum stops condensing (the Piston Model's area law). | **Declared simplifications, each with its direction.** (1) **The outlet plenum and loop-seal gas space are not nodes.** The plenum's volume, 0.2035 of the tube bore, is taken by ratio from H. B. Robinson's per-loop input deck (NUREG/CR-5855 Fig. B-5); the loop-seal gas space is half the crossover, which no source sizes. (2) **Forced flow sweeps it**: no blanket and no passive region with the pump running. (3) **Not in the pressurizer** (a separate volume in this engine), though TMI-2 held some there. (4) **One mixture for venting, a stratified one for the blanket.** (5) **No dissolution and no recombination in the coolant.** **This is a U-tube plant, and that decides what hydrogen does here.** A U-tube generator tolerates gas: pressure rises only until the tube length still condensing carries decay heat (NUREG/CR-5855 §3.3.2; FLECHT SEASET, NUREG/CR-4167). TMI-2's climb from 603 psig at 06:12 to 2,119 psig at 07:12 (GEND-061 Table 4-1) belongs to its once-through generators — NUREG/CR-5855 calls that effect *"opposite to the effect observed for the U-tube steam generators"* — and GEND-061 offers hydrogen blocking for it only as *"One explanation for this behavior"*. So neither that climb nor a superheated hot leg is a target for this plant. **What it does on this plant, measured.** On the Three Mile Island start with the 1979 actions (feedwater opened at 8 min), the core makes **19.9 kg (43.8 lb)** of hydrogen by 2 h 40 min, 21 % of the cladding, against TMI-2's ~460 kg on a core with about 11 times the zirconium (GEND-061: 9,400 kg oxidized in the upper core, ~40 %). It fills 85 % of the condensing tube length, and **pressure holds near 1,027 psia (7.08 MPa) after the block valve shuts**, the hot leg at saturation. With injection restarted the pressurizer fills against the trapped gas, pressure settles at **1,366 psia (9.42 MPa)**, and **RCS INVENTORY peaks at 87 %**: the gas holds room the water would fill, so a 100 % inventory is out of reach while it stays. **Open, not explained:** with the gas present, the core **re-covers within about 10 minutes of the damage latch**, where without it the core stays about 60 % uncovered until injection restarts. The steam generator keeps its liquid while this happens, so the cause is not water pushed out of the tubes; the cause is unmeasured. Do not teach it as plant behaviour. With feedwater never opened, the hot leg superheats by up to **559.9 °F (311.1 °C)**, against 543.2 °F (301.8 °C) without hydrogen; most of that path's 17.4 kg leaves through the open relief valve before the block valve shuts. **No gauge reads primary hydrogen**, on this board or a real one; the player sees it as pressure, as the steam-generator heat sink weakening, and on the core-exit thermocouples. The Physics tab's truth row shows it. |
| 12.5 | **Pressurizer is a two-region vessel with ONE calibrated interface constant** | Flash evaporation, condensation and subcooled surge into the steam space are computed by a real two-region energy balance (§7.1); what is calibrated rather than derived is the interface's 30 s time constant — fitted to one sourced case, Ginna UFSAR Table 15.2-1 Case 2 — and the shell's condensation film. | **No.** The TMI-critical level rise during voiding falls out of the mechanism itself, and the one fitted constant is declared where it lives. |
| 12.15 | **Heater pressure authority runs about 10 % above the sourced rating — not 347×** | WTSM 3.2 (ML11223A213) rates the real heaters at 1794 kW, *"capable of raising the temperature of the pressurizer and its contents at approximately 55 °F/hr (30.6 °C/hr)"* — 0.23 psi/s (1.59 kPa/s) at the design point. The shipped plant puts the scaled bank’s 157.8 kW into the two-region energy balance (§7.1) and the measured full-bank slew is **0.2539 psi/s (1.75 kPa/s)** — 2246 psi (15.486 MPa) to 2276 psi (15.69 MPa) over 120 s from a settled design point, spray blocked. Pressure follows from the joules; there is no authority multiplier for a gain to inflate. | **No.** The +10 % is the two-region model’s honest arithmetic, not a control gain — direction, ordering and magnitude are all usable at the board. The old row’s consequence (*"about 1 °F of subcooling at the 17 % heater cutoff against roughly 9 °F at the sourced rating"*) was measured on the retired engine and is struck with it. |
| 12.6 | **No sensor redundancy or voting** | Real plants use ~3 channels with 2-of-3 voting; one failed sensor cannot trip or block a trip alone | **Yes — instrument failures are *more* impactful here.** That is arguably better teaching, but it is not prototypical. |
| 12.7 | **Xenon has no spatial oscillation** | Xenon power tilts swinging around a large core over hours | **No** at this plant size. Total inventory suppression is modelled. |
| 12.8 | **Turbine and condenser are behavioural** | Stage efficiencies, feedwater heaters, hotwell level control (the inventory is built, §8.4) | **Partly.** The trips are sourced (20 inHg (67.7 kPa) low vacuum; loss of both circulating-water pumps) and the vacuum moves at the speed of the tube water. **Understated:** with the circulating water lost and the turbine and dumps off, nothing heats the shell, so the vacuum holds where a real one keeps falling (DESIGN_COMPANION §8.49). |
| 12.9 | **Steam-dump load-rejection arm is a bistable — there is a cliff — and it disarms itself** | A rejection just under 40 MWe gets no fast dump; staircased rejections never arm. And once armed, the fast mode stands down on its own when the reactor catches the load — a real one stays armed until an operator turns a RESET selector | **Yes — see the warning in §8.3.** Ruled and declared, not a defect. The real arm is far more sensitive (a 10 % step), affordable only because a human de-arms it; the blunt arm and the auto-clear are one trade, and any change takes both | 
| 12.10 | **Boron chemistry is an idealised mixing model** | Blender dynamics, the VCT's level and gas space, real makeup-flow chemistry. **The VCT's and the charging line's boron HOLDUP is modelled** (§4 — a dilution takes minutes to reach the loop); their volumes are unsourced estimates | **No, and it is no longer compressed** — this row said "2 ppm/s, grab sample in 60 s" through Rev 16 and both figures were the retired engine's. There is no rate constant at all now: the achievable rate is the mass balance's own, inflow × (tank ppm − reactor coolant ppm) ÷ mass, clamped by the 2,500 ppm boric-acid tank. Measured at 626 ppm and full charging, a saturating demand delivers **0.047 ppm/s borating and 0.026 ppm/s diluting** — so boration slows as you approach the tank and dilution runs fast at high boron and slow at low. The grab sample takes a real **30-minute** lab turnaround. |
| 12.11 | **One control group and one shutdown group** | Multi-bank sequencing, programmed overlap, bank overlap indication, core maps | **Not for operating**, but the single bank carries the *whole* control worth, which is why its worth curve is deliberately flattened (§4.3). |
| 12.12 | **Pressurizer level is geometric, not a calibrated span — and there is no surge-line/break flow split** | Reference-leg behaviour and a true narrow/wide calibration. Also missing: the **admittance split** between the surge line and a loop break that the retired engine carried (WCAP-16009-NP-A §11-4-5), which gave a small loop break a *partial* level lift. Here level is `V_liq / V_pzr` out of the shared volume solve (§7.3), so a loop break simply empties the gauge — measured at three break sizes | **Know the one behaviour it costs.** The Three Mile Island level deception is intact and stronger on the paths TMI-2 actually had — a discharge out of the pressurizer steam space, or a loop boiling with no break — where the gauge **pegs at 100 %** while inventory falls (§7.3). What is gone is the partial lift on a *loop* break: here any hole in the loop drains the gauge. Note none of this applies to SG level, which *does* have a real narrow/wide window (§8.1). |
| 12.16 | **Final feedwater temperature is constant** | Real final feed temperature falls with load as extraction-steam heating fades; here it is 435.2 °F (224 °C) at every load — since Rev 14 the top of the Ginna UFSAR's 390–435 °F final-feed band, where the earlier 440.6 °F sat just above it — and the feedwater-heater train and moisture-separator reheaters do not exist as components. Loss-of-feedwater-heating — a standard overcooling transient — therefore remains unreachable, and part-load overcooling from cold feed is milder than the real plant's. **And below 363 psi (2.50 MPa) in the steam generator the sign inverts:** 435.2 °F feed is then *hotter* than the shell's saturated water, so main feed stops absorbing heat and starts adding it. Measured on a fast secondary blowdown from hot standby, the window is short and self-limiting — **0.7 to 2.6 MJ over about two minutes, peaking at 120 kW (0.04 % of rated)** — because the level controller shuts the regulating valve as the generator empties. It is a declared artefact of having no feedwater-heater train, not a mechanism to fly against. | No, on both counts. Overfeed and AFW cues read correctly; don't expect a feed-heater casualty to exist, and don't read the sub-363-psia sign flip as plant behaviour. |
| 12.17 | **RETIRED — this plant now reads containment pressure and acts on it** | Kept as a pointer rather than deleted. The row's own history — closed once against an engine that did not ship, reopened, closed again against the one that did — is the lesson: a claim about what a plant does not do has to be checked against the SHIPPED engine (the standing-procedure rule on inherited claims), not a sibling that used to carry the same behaviour or a ruling that has since been executed | Read §12.4d for the current behaviour and the numbers. Still declared alongside it: §12.19, the steam-flow setpoint's own fixed-vs-programmed gap. |
| 12.19 | **The steam-flow isolation setpoint is fixed, not programmed on turbine load** | The real setpoint slides with turbine load, so it stays sensitive at any power. Ours is a fixed fraction of RATED flow. | **Yes, at low power.** A break that is large *relative to the load* need not reach the fixed setpoint when the plant is well below full power, so it may not isolate automatically. At power the separation is wide and measured. Below about half load, treat the MSIV as your lever, not the plant's. |
| 12.18 | **The atmospheric dump valve is sourced now — this row records what closed it** | Capacity 0.10 of rated steam flow is WTSM §7.1.3.3's own per-generator figure; the 1060 psi (7.31 MPa) setpoint is that section's placement rule applied to the Ginna ladder **and** sits inside Ginna's own ARV solenoid band (1005–1060 psig, UFSAR ch 10). Automatic modulation was already prototypical. What remains an engineering choice is only the single-valve lumping. | **One behavior still matters.** Losing the condenser does not start a cooldown by itself — AUTO caps steam pressure at the setpoint but the plant stays hot, so you must lower the setpoint or open the valve. And once open, it cools **much faster than the 100 °F/hr limit** — throttle it, and watch the cooldown-rate meter (**A34**). |
| 12.14 | **No turbine roll or no-load speed hold — and the overspeed trip therefore cannot fire** | The whole off-line half of a real startup: rolling off the turning gear, holding rated speed on no-load steam, and synchronising before the breaker closes. On a real EHC machine that is a *setpoint-and-rate* evolution (select 1800 RPM and an acceleration rate; SLOW takes ~30 min), not a hand-throttled one — see **04** PWR-N05. | **Yes, for one procedure and one trip.** PWR-N05's synchronisation is **one action**: the rotor goes from rest to 1800 RPM and picks up load in a single press of FOLLOW or MAN, and measured, the plant barely notices (Tavg moves 0.1 °F, steam pressure 1196 → 1194 psi). And the **1980 RPM overspeed trip in §09 is configured but unreachable** — the rotor is either pinned at rated by the grid or coasting down, so nothing can drive it there. Do not read "no overspeed trip occurred" as evidence about a real machine. |
| 12.20 | **One `RHR` control stands for two alignments of one set of pumps — so the trainer REFUSES the align during injection, and that refusal is not a plant interlock** | A real plant runs the RHR pumps in two mutually exclusive lineups: **injection** (suction from the refueling water tank, discharge to the cold legs, heat exchangers **uncooled** — WTSM 5.2 §5.2.4.5, ML11223A220) and **shutdown cooling** (hot-leg suction through 8701/8702, heat exchangers on component cooling water — WTSM 5.1, ML11223A219, which calls the cooldown function *"independent of any engineered safety features function"*). It leaves the first for the second by hand, at the **sump swap-over on refueling-water-tank depletion**, and *"the cold-leg recirculation lineup is completed by opening the component cooling water supplies to the RHR heat exchangers"*. This trainer has **one** `rhr_active` flag for both lineups and **no refueling-water-tank inventory**, so it can never reach that swap-over — its accidents stay in the injection phase for ever. The refusal is therefore the model declining to be in two lineups at once. **It is not an interlock and is not presented as one**: no document in any lane's corpus gives 8701/8702 a safety-injection inhibit, only the pressure permissive and the autoclosure, both of which are modelled and unchanged | **Know exactly what it costs you.** What you lose is the *real* exit from a loss-of-coolant accident — long-term core cooling through the RHR heat exchangers after the swap to the containment sump — because the tank that triggers it does not exist here. What you gain is the honest half: **shutdown cooling is not available to you during an accident, and securing injection is the decision that opens it.** Measured before the fix, aligning RHR into a large break removed **8.8×** the plant's decay heat from heat exchangers that in that lineup have no cooling water, with the primary at **79 % void** — a centrifugal pump on steam. Do not read "secure injection and you get cooling" as the real plant's sequence; a real crew opens component cooling water to the heat exchangers, and securing injection is not what does it. |
| 12.13 | **Cold-plant mass bookkeeping is normalised** | The real cold-plant mass surplus | Level in the cold modes rests on a program floor standing in for CVCS keeping the pressurizer on span. Visible only in Mode 5. |
| 12.21 | **The sourced 10 % step allowance is not modelled; LOAD always walks at RATE** | Ginna UFSAR chapter 10, section 10.1.2.1 (ML20339A040) allows the machine *both* a **10 % of full power step** and a **5 % of full power per minute ramp**, *"Similar step and ramp load reductions are possible"*. This plant walks every operator load change, up or down, at the turbine card's **RATE** (default **5 MWe/min**, 1 – 200 MWe/min; **09** §10.0). A step allowance would be a second regime needing its own measurement — 10 % of rated is 10 MWe delivered instantly — and one rule the operator can hold in their head was preferred. The 200 MWe/min ceiling stands for valve speed and is unverified (no stroke time in the sources). | **Know the one consequence.** At the default RATE small load changes take longer here than on the real machine — a 10 MWe change is two minutes rather than a step — so do not read this plant's ramp times as a dispatch limit. Raise RATE, or press **UNLOAD**, for a fast change (**03** §12.2). |
| 12.23 | **A pump-heat heatup carries the pressurizer above its level program — on three of the shipped legs, and it is not the retuned charging path §6.3 already declares** | The mechanism is letdown, not charging: the RHR-to-CVCS cross-connect autocloses at the sourced 585 psig (4.03 MPa) (§6.3) while a heatup rate still near its ride-wide peak keeps demanding inventory be removed, and orifice letdown at that system pressure cannot keep pace. Measured full stack: `pwr_heatup` runs **+20.4 points** above the 25.00 % program (peak **45.37 %**, held for 11.6 of the leg's ~13.4 plant-hours), `pwr_cooldown` **+43.07 points**, and `pwr_shutdown` **+21.19 points**. With charging deliberately secured the level reaches **82.6 %** and is still climbing after 4.2 plant-hours. The CVCS-scale fix (§6.3) makes an already-tight post-autoclose margin about 14.6 % tighter but did not create the shortfall. | **No — non-damaging and self-correcting.** The plant reaches its design point at the end of the leg regardless. Nothing is fixed for it: retuning the low-pressure letdown path is declined with this ruling (`normalLetdownKgs()`'s shared orifice/RHR-path figure stays its own open question), and so is a checklist caution on `pwr_heatup` / `pwr_cooldown` / `pwr_shutdown`. **State the gap rather than close it:** `pzr_level_high` (75 % absolute, caution) is live on PWR2 and *is* reached during these excursions, but there is no high-level annunciator the player can see below 10 % power — no lamp is authorised here. |
| 12.22 | **The BORON CHEM tile is a LIVE continuous boron reading, and a real control room has no such display** | **This is a DECLARED DEPARTURE from prototypicality, not a claim about real plants, and the source it departs from is unchanged.** Ginna UFSAR §7.7 (ML20339A027) states verbatim: *"There is no provision for a direct continuous visual display of primary coolant boron concentration."* No measurement weakens that, and none was taken against it — this reverses a **2026-09-03** decline that was made **on that citation**, and the reversal is a **weighting choice**: a control that produces a number 30 plant-minutes later, on a board where every other reading is instantaneous, and that exactly one authored step ever asked the player to press, loses more to player complexity than it buys in chemistry realism. What the tile now shows is the `boron_analyzer` channel — the same signal the boron dose controller has always used as its process variable, previously kept off every display. Measured on this plant diluting **88.4 ppm over 60 plant-minutes**, the reading trails true loop boron by at most **2.08 ppm** (typically 1.0–1.5), against the **88 ppm** the grab sample was stale by at the end of that same hour. The SAMPLE button and the lab-turnaround model are gone from the board; the sample COMMAND survives, because a completed dose still uses it to re-baseline its totalizer. | **Only in what you may cite it as.** Operationally it is simpler, not harder: the target box is the ask, CHEM is the answer, and you can watch a dose converge instead of inferring it. What you must not do is read this board as evidence about a real control room — a real crew works boron from periodic samples and knows their number is hours old, and the habit of *dosing on a stale number* is the one thing this departure stops teaching. If you want that lesson, it is **03** §7.5's to tell, not the tile's. |

---

## 13.0 What is not modelled at all

If you expect one of these and cannot find it, it is not hidden — it does not exist.

**Containment and consequences**
- The containment **building** is modelled — one lumped air/steam volume over a liquid sump, on Ginna's sourced free volume and pre-accident condition (§12.4d). **Four fan coolers run at power** (UFSAR ch6 §6.2.2.1.2.1), so a small leak into the building levels off instead of climbing — an RCP seal leak at 5 %, 20 % or 40 % holds under the SI backup (**07** E23). **Engineered safeguards are auto-only and built**: safety injection backs up on the sourced **3.5 psig**, unblockable; the **30 psig** high-high starts containment spray (one credited train) and the fan-cooler safety realign (on any safety injection) and shuts the main steam isolation valve (§12.4d). **In a station blackout spray and the fan coolers stay dark** — both are AC loads — while the isolation valve, not a motor load, still shuts. **Recombiners are the one system NOT built**: no document in any lane's corpus carries a capacity for them, and the ruling that authorised spray/fans/isolation did not name them. Their contract fields (`ctmt_recomb_demand`, `ctmt_recomb_active`) are **registered statics**, permanently false, so the absence is visible in the plant's data. **Hydrogen is real and accumulates** — generated by the cladding oxidation itself and published as `ctmt_h2_pct` — but nothing removes it and **it never ignites**: `ctmt_h2_burned` is a registered static 0, so the one-time TMI-2-style burn is not modelled (§12.4e). The walls and internal steel absorb heat (structural heat sinks, §12.4d, 2026-12-15). Also still missing: a pressurizer relief tank, sump recirculation and sump geometry, an oxygen ledger, local hydrogen pocketing and igniters. **There are no containment controls on the board in this build** — automatic only, by design; the annunciators (**06** A36–A39) and the Physics tab are the window.
- No fission-product release, no source term, no dose, no radiation monitors
- **The simulation ends at fuel damage.** Consequences beyond it are described in training commentary, never simulated

**Reactor physics**
- No spatial or nodal kinetics — no axial or radial power shape
- No fuel burnup, no cycle depletion, no reactivity drift over a cycle
- No spatial xenon oscillation
- No fission-product poisoning beyond xenon (no samarium)

**Thermal-hydraulics**
- Natural-circulation magnitude fitted rather than sourced (§12.4) — the mechanism itself IS modeled
- No steam-table property model — correlations only (§5.1)
- No boron plate-out, boron dilution accidents, or boil-off boron concentration (steam carries no boron in reality; the loss term here is lumped)
- No relief tank **level** indication and no vent to waste gas; the spray and its drain are modelled since 2026-12-17, automatic since 2026-12-18 (§7.5). The tank's pressure and rupture disc are modelled since 2026-12-12 (§7.5); its art lights while the relief line is indicated open (it follows the commanded-position lamp, not the true disc, since 2026-12-12, #943) and it carries no level

**Balance of plant**
- No turbine roll, no no-load speed hold, and no synchroscope — synchronising is one action and the generator breaker is not a separate control (§12.14, **04** PWR-N05)
- No feedwater heater train, no extraction stages, no hotwell level control (reject/makeup; the inventory is built, §8.4)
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
| **Structural** — fixed physical constants and real-plant setpoints | High | β and Λ, six-group delayed data, fuel damage/melt thresholds, PORV and safety setpoints, the 665 psi (4.585 MPa) accumulator arming pressure, the 400 psi (2.76 MPa) RHR block-open permissive and its 600 psi (4.14 MPa) autoclose |
| **Calibrated** — arbitrated by the physics acceptance suites | Directionally right, magnitude roughly right | Heat-transfer coefficients, decay-heat constants, level coefficients, dump and AFW capacities |
| **Compressed** — deliberately faster than reality for training | Right in behaviour, wrong in duration | **This class has largely emptied** (the accident-inventory family went — ECCS injection included — on the real Ginna scale retired the Mode 5↔1 pacing: the pressurisation slew now runs the sourced 0.23 psi/s heater rate, the boron rate is a derived physical ceiling, and the grab-sample turnaround is a real 30-minute lab). What remains: the **cooldown depressurisation rate** — see §14.1 |
| **Indicative** — display flavour derived from normalised internals | Illustrative | The RCS flow conversion (**≈ 34 500 gpm** at cold-leg conditions — see the note below). **The charging, letdown and auxiliary-feedwater ratings left this class** and are now *Derived*: §6.3 carries them (26.3 gpm charging, 11.7 gpm letdown, 86.2 gpm auxiliary feedwater), each computed from this plant's volume or power against a sourced Ginna rate rather than read off a display scale |

> **NOTE.** The plant's absolute ratings — ≈ 300 MWt, ≈ 100 MWe, one loop, one SG, one RCP — are a **design choice**, not a measurement of any real unit. The SLS-100 is its own plant.

> **NOTE — the RCS flow figure was CORRECTED in Rev 17, and it is worth knowing why.** This row
> read **24 000 gpm** from the first revision until 2026-08-14. That figure was not derived from
> anything: it disagreed with this plant's *own* ruled identity by about 1.5×. Take the ruled
> numbers — 300 MWt, 610 °F hot leg, 550 °F cold leg, 2235 psi — and the energy balance
> `Q = ṁ·Δh` gives a rise of **185 Btu/lb (185.4 kJ/kg)** across the core and therefore
> **3 590 lbm/s (1 630 kg/s)**, which is **≈ 34 500 gpm** at cold-leg density. Nothing in the
> simulator could detect the disagreement, because the model has no physical mass flow to check
> it against — it runs on a normalised flow fraction. That is exactly why the figure sat wrong
> for so long, and it is the defect that opened the physics-engine rewrite.
>
> **A volumetric flow is meaningless without a temperature**, because the water expands as it
> heats: the same 3 590 lbm/s reads ≈ 34 500 gpm cold-leg, ≈ 36 100 gpm at T-avg, and
> ≈ 38 200 gpm hot-leg. Real plants quote cold-leg, and so does this row now. **The mass flow is
> the unambiguous number** — quote that one if it matters.
>
> This row stays **Indicative**, and the class is the point: the value is now consistent with the
> plant's identity, but the current model still does not *compute* a flow. It is a label on a
> normalised fraction, not a measurement.

### 14.1 The one Compressed rate left worth knowing by name

*(This section named two others when it was written. **ECCS injection pacing** — once 22–440×
real — was retired when the whole accident-inventory family moved onto the sourced Ginna
scale: injection now runs a real pump-segment model with shutoff heads, so time-to-recover
numbers from injection transients ARE plant numbers. The **Mode 5↔1 pacing family** —
pressurisation slew, boron rates, lab turnaround — was retired: those now run sourced
or derived real rates, ridden at time acceleration.)*

**Cooldown depressurisation is compressed, and it narrows one cue.** A real plant takes a good part of an hour to walk from the 1600 psig (≈1615 psi / 11.133 MPa) isolation point to the accumulators' 665 psi (4.585 MPa) cover gas. Driven at 50 % spray here, that band is crossed in about **8 plant-minutes** (the Shutdown Part 3 walkthrough). That is the entire window between the **SI ACCUM ALIGNED** annunciator (**06 PWR-A32**, moved from a bracketed 1000 psi template value to Ginna's 1600 psig, TS Bases B 3.5.1) coming in and the first accumulator discharge. At 30× time acceleration it is seconds of wall clock. **What this means for you:** isolate the accumulators on schedule below 1600 psig as the procedure says (**PWR-N15** step 3, **05** Phase C step C3) rather than waiting for the annunciator to prompt you, and slow the acceleration through that band. The cue is a backstop, not a timer you can run against.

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
