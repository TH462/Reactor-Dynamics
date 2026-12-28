# 07 — Abnormal and Emergency Operating Procedures

**Document:** PWR-EOP-01  
**Title:** Failure Response — PWR Trainer  
**Revision:** 36  

---

## 1.0 Purpose

Provide symptoms, automatic response, immediate operator actions, recovery, and acceptance criteria for **every modeled PWR failure**. Inject from **Tools → Failures** in Free Play, or encounter via missions.

**Typical applicability:** failures are injected in **Mode 1, At Power** (at power). Successful trip recovery leaves the plant in **Mode 3, Hot Standby** (hot, subcritical). See `05_MODE_TRANSITIONS.md` **PWR-T06**.

## 2.0 Failure index

| ID | Failure (UI display) | Category |
|----|----------------------|----------|
| PWR-E01 | Loss of Main Feedwater | power |
| PWR-E02 | RCP Trip | coolant |
| PWR-E03 | Turbine Trip | power |
| PWR-E04 | Loss of Offsite Power | power |
| PWR-E05 | Station Blackout | power |
| PWR-E06 | Steam Generator Tube Rupture (SGTR) | coolant |
| PWR-E07 | PORV Stuck Open (SBLOCA) | coolant |
| PWR-E08 | PORV Indicator Stuck Closed | instrument |
| PWR-E09 | Small-break LOCA (cold leg) | coolant |
| PWR-E10 | Loss of Circulating Water | power |
| PWR-E11 | Degraded HPI | safety_system |
| PWR-E12 | Auxiliary Feedwater Failure | safety_system |
| PWR-E13 | Failure to Scram (ATWS) | safety_system |
| PWR-E14 | Pressurizer Spray Stuck Open | coolant |
| PWR-E15 | Pressurizer Heaters Failed | coolant |
| PWR-E16 | SG Overfeed / Overcooling | power |
| PWR-E17 | Continuous Rod Withdrawal | reactivity |
| PWR-E18 | Control Rod Stuck on Scram | reactivity |
| PWR-E19 | Main Steam Line Break (downstream of MSIV — isolable) | power |
| PWR-E19u | Main Steam Line Break (upstream of MSIV — not isolable) | power |
| PWR-E20 | Tavg Sensor Drifting | instrument |
| PWR-E21 | Pressurizer Level Sensor Stuck | instrument |
| PWR-E22 | Pressurizer Level Sensor Failed Low | instrument |
| PWR-E23 | Reactor Coolant Pump Seal Leak | coolant |
| PWR-E24 | Cold Water Injection | coolant |

**Combined drills:** E07 + E08 = TMI indicator deception (see **PWR-X01**).

### 2.1 Failure severity sliders

Most failures inject at a fixed severity; eight carry a slider (Tools → Failures). The slider
is the failure's physical size — the response procedures below apply at any setting.

| Failure | Slider | Range | Default |
|---------|--------|-------|---------|
| SG Tube Rupture (E06) | Rupture Severity | 0 – 100 % of full rupture | 40 % |
| Degraded HPI (E11) | HPI Capacity | 100 → 0 % of rated | 50 % |
| Small-break LOCA, cold leg (E09) | Break Size | 0 – 100 % — 100 % is a 3.1 in² (20 cm²) hole | 40 % |
| Continuous Rod Withdrawal (E17) | Withdrawal Rate | 8 – 72 steps/min — the drive's own slow-to-fast band | 40 |
| Rod Stuck on Scram (E18) | Rod Worth Held | 0 – 40 % of total | 20 % |
| Main Steam Line Break, downstream (E19) | Break Size | 0 – 100 % — 100 % is 0.47 ft² (0.044 m²) | 30 % |
| Main Steam Line Break, upstream (E19u) | Break Size | 0 – 100 % — same scale, inside containment | 30 % |
| RCP Seal Leak (E23) | Leak Rate | 0 – 100 % of make-up capacity | 40 % |

**Cold Water Injection (E24) has three settings instead of one slider** — water temperature
40 – 212 °F (4.4 – 100 °C, default 40 °F), boron 0 – 2,500 ppm (default 0 ppm) and flow
0 – 26.3 gpm (0 – 1.66 kg/s, default 17.5 gpm). Moving any of them while the failure is in
changes the stream at once.

---

## 3.0 Generic immediate actions (any upset)

| Priority | Action |
|----------|--------|
| 1 | **Protect the core:** verify SCRAM if required; manual SCRAM if power should be down and is not |
| 2 | **Heat sink:** SG level — feed or AFW |
| 3 | **Inventory & subcooling:** pressure, HPI, isolate open relief path |
| 4 | **Load:** turbine disconnected or matched |
| 5 | **Diagnose** on diverse instruments — never one light |
| 6 | **Securing an engineered-safeguards actuation is a RESET, not a MANUAL selection** — the signal itself cannot be disarmed, and the pumps are held running until the reset permissive is satisfied (**03 §17.4**). The ECCS switch's **AUTO/MAN** (2026-12-14) decides only whether a signal starts the pumps: **STOP** after the reset leaves them in MAN, **AUTO** re-arms them (**03 §11.0**). In MAN the pumps stay off even on a safety-injection signal: a simulator design choice (owner's request, 2026-12-14), not sourced to a plant |

---

## PWR-E01 — Loss of Main Feedwater

### Failure
`loss_of_feedwater` — feed commands forced to zero / feed lost.

### Symptoms
- SG level falling; SG LVL LO → LO LO  
- Feed flow ~0 despite demand  
- Tavg / pressure rising if power remains  

### Automatic
- Low SG level → SCRAM (17 %, lo-lo) — the **same signal auto-starts AFW** if armed (one
  signal for both, as in the real plant)  
- AFW AUTO also starts when both main feed pumps are lost at power — on a
  total feed loss this start leads, long before any level signal  
- The turbine trips with the feed pumps. The reactor does not trip with it: pressure rises, the
  relief valve opens, and **high pressure** trips the reactor seconds later  

### Timing — what to expect

From a total loss of main feedwater at full power, measured: the turbine trips and
the AFW pump starts at once, the pressurizer relief valve opens at about **5 s**, and the reactor
trips on high pressure at about **8 s** (pressure peaks at **2376 psi (16.38 MPa)**). The valve shuts
again about 6 s after it opened. Steam generator level bottoms at about **34 %**.

**Expect the trip. You are not going to prevent it.** Check the relief valve shut again, and that AFW
is lined up and coming. On a real plant of this type the trip comes with the turbine, and the
low-low steam generator level trip is the credited one behind it.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Confirm SG level falling / feed lost |
| 2 | **SCRAM** if not tripped |
| 3 | Turbine load **0 / Disconnected** |
| 4 | **AFW Start** (verify delivery by level response) |
| 5 | Verify AFW holds level without severe overcooling — the `afw_level` channel throttles the valves; the board's levers are STOP and AUTO |
| 6 | Stabilize PZR pressure |

### Recovery / acceptance
Reactor shut down; SG inventory restored on AFW; core not damaged (`fuel` safe); subcooling restored.

### If AFW also failed
See **PWR-E12** — critical heat-sink challenge; minimize heat load (verify scram) and use any remaining secondary path.

---

## PWR-E02 — RCP Trip / Loss of Flow

### Failure
`rcp_trip` — pump stop / flow coastdown.

### Symptoms
- RCP TRIP alarm; flow falling  
- Rising core ΔT / temperatures  
- Automatic low-flow SCRAM  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify reactor trip (manual SCRAM if needed) |
| 2 | Remove turbine load |
| 3 | Maintain secondary heat sink (AFW/feed as available) |
| 4 | Allow natural circulation for decay heat |
| 5 | Monitor subcooling and inventory |

### Acceptance
Shutdown; cooled without fuel damage.

---

## PWR-E03 — Turbine Trip

### Failure
`turbine_trip` — load commands overridden to 0; reconnect blocked.

### Symptoms
- TURB TRIP / steam demand low  
- Tavg and pressure rise; from 50 % power or more the pressurizer relief valve opens briefly  
- **From full power the reactor trips on high pressure at about 8 s.** From about 90 % power and below it
  stays up  
- Steam dump drives open on Tavg error, then the atmospheric and safety valves    

**NOTE — a turbine trip does not trip the reactor here.** A real plant of this type trips the
reactor on a turbine trip above about 50 % power, or about 8 % without steam dumps (permissive
P-9; Ginna Technical Specification Bases B 3.3.1, ML20339A221). This plant leaves that trip out, as
Three Mile Island Unit 2 did. Measured hands off:

| Turbine trip from | Peak pressure | Relief valve opens | Reactor trip | Power after 30 min |
|---|---|---|---|---|
| **100 %** | **2374 psi (16.37 MPa)** | 5 s | high pressure, 8 s | — |
| **100 %, vacuum lost** | **2419 psi (16.68 MPa)** | 4 s | high pressure, 7 s | — |
| **90 %** | **2355 psi (16.24 MPa)** | 6 s | none | 62 % |
| **50 %** | **2337 psi (16.11 MPa)** | 11 s | none | 33 % |
| **10 %** | **2270 psi (15.65 MPa)** | no | none | 8 % |

From 90 % the pressure only just misses the trip. Expect it either way.

**Warm circulating water (#945).** With the circulating-water inlet at about 79.7 °F (26.5 °C) or warmer, a large load cut from full power with the rods in manual heats the condenser past the C-9 (condenser-available interlock) limit: the dumps block, the vacuum recovers, they re-open and block again, about every 30 s (measured full stack, cut to 60 MWe: no crossing at 78 °F (25.6 °C), 4 changes at 78.8 °F (26 °C), 54 changes in 1500 s at 79.7 °F (26.5 °C)). Inserting 80 rod steps ends it: put in 5 minutes after the cut, the last change came 16 s later. The rods are the cure, not the dumps.

**A planned offline is not a turbine trip.** Taking the generator off line with the **OFF**
selector (`disconnect_grid`) opens the breaker: load goes to zero, the stop valves stay open
and the turbine does not trip. It is reversible with **FOLLOW** or **MAN**. See `03` §12.1. From full
power the reactor still trips on high pressure, at about 8 s, and takes the turbine with it.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify 0 MWe |
| 2 | **SCRAM** from high power if high pressure has not already, then the post-trip response. From about 30 % or less, insert rods and let the steam dumps carry it |
| 2a | Check the pressurizer relief valve shut again. If not, shut its block valve |
| 3 | Steam dump as needed for secondary pressure |
| 4 | Control SG level (swell/shrink) |
| 5 | Stabilize at Hot Shutdown or low power per drill |

### Acceptance
Load rejected safely; nuclear power matched to the dumps or scrammed; relief valve shut. No SG
dryout or flood.

### Note — high-high SG level (P-14)
A **high-high SG level (≥90 %)** — from overfeed or a steam-line-break level swell — trips the
turbine automatically to protect it from moisture carryover and **isolates main feedwater** (AFW keeps
feeding). From full power the reactor then trips on high pressure about 8.5 s later; from lower power it
stays up, so **SCRAM**. Main feed stays isolated until you restore it deliberately once level is controlled; verify
AFW is carrying the heat sink in the meantime. Annunciates as **SG LVL HI HI** (PWR-A16b).

---

## PWR-E04 — Loss of Offsite Power

### Failure
`loss_of_offsite_power` — pump coast-down class effect.

### Symptoms
- Forced flow loss symptoms; plant electrical support degraded as modeled  
- Likely reactor/turbine trips  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify SCRAM |
| 2 | Verify heat sink (AFW preferred when main feed lost with power) |
| 3 | Natural circulation monitoring |
| 4 | Inventory/pressure control with available systems |

### Acceptance
Core covered and cooled on available systems.

### Note
Distinct from full **SBO** (E05); still treat heat sink as priority.

---

## PWR-E05 — Station Blackout (SBO)

### Failure
`station_blackout` — full blackout effect as modeled.

### Symptoms
- SBO alarm  
- AC-dependent systems lost  
- Severe challenge to normal feed and many pumps  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify reactor shutdown |
| 2 | Start/verify **AFW** if available under blackout model |
| 3 | Minimize DC/control load conceptually; act quickly |
| 4 | Natural circulation / secondary heat removal focus |
| 5 | Verify natural circulation is established — loop ΔT steady, subcooling positive, SG pressure stable. It needs a **liquid-filled loop**: if the primary voids, circulation stops and does not come back |

### Acceptance
Core covered and cooled on natural circulation with AFW. **This is achievable** — measured, an SBO holds the core with subcooling squeezing to 9 °F (5 °C) around 30 minutes and recovering thereafter.

### Note
**The blackout takes the CVCS and the ECCS pump with it** — charging, letdown and safety injection are all Class 1E ac loads, so inventory only falls. AFW is turbine-driven and keeps running, but only while the generator holds steam pressure, about 134.6 psia (0.928 MPa). On a steam-line break it draws on the intact line instead. Natural circulation *moves* heat to the steam generator; it does not remove it, so the secondary heat sink stays the priority.

---

## PWR-E06 — Steam Generator Tube Rupture (SGTR)

### Failure
`sgtr` — primary-to-secondary leak; severity = **0 – 100 % of a full double-ended tube rupture**, default 40 %.

### Symptoms
- Primary inventory dropping; charging rises and then saturates  
- Pressurizer level falling through the trip despite full charging — make-up cannot hold it  
- Subcooling eroding as the primary depressurizes  
- **The steam generator tells you NOTHING.** SG level does not rise, and secondary pressure follows
  primary *temperature* rather than the leak — see the declared departure below. **Diagnose this on
  the PRIMARY side.**

> **DECLARED DEPARTURE — the secondary does not receive the leak** (design notes §8.26,
> ruled 2026-08-03). On a real plant a tube rupture raises level and activity in the **affected**
> generator, and that is how you identify *which* one. This trainer models **one** steam generator,
> so that lesson cannot exist here at all — and the leak is modelled as a primary-side mass sink
> with ΔP modulation, delivering neither mass nor energy to the secondary. Measured: with the leak
> at 0.011–0.015 frac/s and feed, AFW and steam flow all at zero, SG level held at **67.98 %**
> constant for four minutes. **An earlier revision of this page listed "possible rising SG level"
> as a symptom. It does not happen; that line is withdrawn.**

### Immediate actions

| Step | Action |
|------|--------|
| 1 | SCRAM if not automatic / as pressure falls |
| 2 | Identify the leak on the PRIMARY side — inventory falling with charging saturated, level below program and still going, subcooling eroding. The steam generator will not confirm it for you (see the departure above) |
| 3 | Maximize charging / ensure HPI as needed |
| 3a | **SECURE high-pressure injection before you depressurize — and the criteria are a STANDING CONDITION, not a one-time check.** Before you secure: subcooling in hand, heat sink established on AFW, core covered. **After you secure: keep watching subcooling — on this plant it does not stay in hand**. Measured, criteria genuinely met at the click (5.4 °F / 3.0 °C of margin) and injection secured anyway: subcooling reaches **0 °F (0 °C) by minute twelve and stays there**, while leaving injection in holds 4.8–6.2 °F (2.7–3.4 °C) indefinitely. The margin you checked is gone twelve minutes later. **Step 3b is the re-entry and it is not optional.** **This step is what makes step 4 work at all.** Injection holds the primary up at pressure, so with it running the Pressure SP barely moves break flow: **re-measured on PWR2** (2026-09-18, full stack, `hot_full_power`, 40 % severity — see the Note below), walking the setpoint 2235 → 1450 psi (15.41 → 10.0 MPa) with HPI still running cut break flow **≈1 %**, unchanged from one minute to twenty — inventory held near 88 % and subcooling held 5.4–7.2 °F (3.0–4.0 °C), **not** the drift toward solid the retired engine reported. Securing injection first, then the same setpoint walk, cut break flow **42 % in one minute**, easing further to **49 % by twenty** (still declining, not flat) — the core argument survives, at roughly half the retired engine's reported magnitude. Same reason every real SGTR procedure carries an SI-termination step: injection and depressurization work against each other |
| 3b | **RE-ENTRY — if subcooling reaches zero, RESTORE high-pressure injection.** Do not ride a saturated primary to finish the depressurization. Measured on the same transient: restoring injection at the zero crossing brings subcooling back to **6.6 °F (3.7 °C) within five minutes** and it holds 5.9–6.9 °F thereafter, with core inventory recovering 87.0 → 88.3 %; the same plant left alone sat at 0 °F for fifteen minutes and was still at 0.5 °F at thirty. **The re-entry works — but verify it on HPI FLOW, not on the HPI ACTUATED light.** `HPI ACTUATED` is the safety-injection SIGNAL, not a reading of delivered flow (**12** §6.3): the plant fired it for you the first time, and when *you* restart the pumps below the actuation setpoint it stays dark while water moves. **HPI FLOW reads ~0.12 of rated and subcooling starts climbing within a minute** — those two are your confirmation. **HPI DISCHARGE PRESSURE confirms it too** — re-measured on the fixed gauge: ~1069 psi (7.37 MPa) at the same operator-restored point that used to read zero. Once margin is restored, return to step 4 and continue the depressurization |
| 4 | Depressurize primary carefully toward secondary pressure to reduce break flow (heaters off, spray if available, PORV only with care) |
| 5 | Isolate / control steam paths per training objective (MSIV strategy if used). **Re-measured on PWR2: the MSIV DOES change the secondary pressure trend — the retired engine's "no effect" claim is WITHDRAWN.** Same failure and schedule, diverging only in the MSIV command: open, secondary pressure eased to 1024 psi (7.06 MPa) by twenty minutes; shut, the ADV opens as the alternate relief path and secondary pressure instead climbs to 1060 psi (7.31 MPa) — a 36 psi (0.25 MPa) gap, identical across six instrument-noise seeds (0 psi spread — this is not noise; see the Note below). SG pressure still tracks Psat(Tavg) as designed, but Tavg itself is not independent of which steam path is open |
| 6 | Maintain heat sink and subcooling |

### Acceptance
Break flow reduced; core covered; plant stabilized for “cooldown” narrative.

---

## PWR-E07 — PORV Stuck Open (Small-Break LOCA)

### Failure
`stuck_porv_open` — close_porv overridden; PORV remains open. Its severity is the **stuck fraction**: how far open the one valve stays, 0 to 100 % of its area (100 % when no severity is given). **PORV Open** uses a separate, larger valve; only the **block valve** isolates both (**03** §6.1).

### Symptoms
- Pressure falling; inventory loss  
- Subcooling eroding  
- PZR level may **rise** (void surge) while inventory falls  
- PORV OPEN alarm **only if indicator agrees**  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Diagnose on **subcooling**, pressure, inventory — not PORV light alone |
| 2 | Command PORV **Close** (may fail) |
| 3 | **PORV Block Valve → Isolate** (CONFIRM?) — stops the leak |
| 4 | Ensure **HPI** running; **do not throttle** for high PZR level |
| 5 | SCRAM if required |
| 6 | Restore pressure/inventory/subcooling |

### Acceptance
Block valve isolated; inventory trend stabilized; core covered; melted false.

### Key teaching
This is the recovery **missed at TMI**. See **PWR-X01**.

---

## PWR-E08 — PORV Indicator Stuck Closed

### Failure
`porv_indicator_stuck_closed` — indicator forced closed regardless of true valve.

### Symptoms
- PORV OPEN alarm may be **absent** while valve open (if combined with E07)  
- Board looks “normal” on the light  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Treat PORV light as **untrusted** |
| 2 | Use subcooling, tailpipe temperature, pressure, inventory |
| 3 | If leak signature present → isolate block valve (**E07** steps) |
| 4 | In Learning mode, dual Indicated/Actual may reveal the lie — practice without it in Realistic |

### Acceptance
Operator does not use the light as sole truth.

---

## PWR-E09 — Small-break LOCA (cold leg)

### Failure
A primary-coolant leak from the cold leg. Severity is the break size: 0 – 100 %, where **100 % is a 3.1 in² (20 cm²) hole** — a *small* break by the industry's sizing, which is why the failure carries that name (default 40 %). At full size it still outruns make-up, trips the reactor and brings in safety injection and the accumulators.

### Symptoms
- Reactor trip within seconds — from full power, on overtemperature ΔT at about 6 s  
- Rapid depressurization — at full size, 2235 psi (15.41 MPa) to about 1015 psi (7.00 MPa) in 2 minutes, then slower while the water boils  
- Inventory collapse; voids; pressurizer level off the bottom of the scale  
- HPI, then the accumulators as pressure falls — at full size they start at about 7½ minutes and are empty by about 15  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify SCRAM |
| 2 | Verify **HPI On** (manual if needed) — leave on |
| 3 | Confirm accumulators discharge when pressure low enough |
| 4 | Secondary heat sink for residual heat if available |
| 5 | Do not secure ECCS on misleading level |
| 6 | Expect **PZR HTRS SHED** — safety injection drops the heaters off the bus. Leave them shed while you are still losing inventory: pressure control is not the problem here, and reloading them raises break flow. Reload only once the leak is isolated and you want pressure back. |

### Acceptance
Core cooling maximized; damage avoided if injection timely. Large breaks are severe — success = covered core / no melt when systems work.

**Guided:** **Main Menu → Scenarios → Small-break LOCA** runs this failure at 20 %, 0.62 in² (4.0 cm²), from full power, with a list that walks the RCP trip rule, the cooldown on the steam dumps to the accumulators, and the last hour near 100 psi (0.69 MPa), where the low-pressure injection pumps hold the plant until subcooling and pressurizer level return for a few minutes at 1 h 40 min (**02 §5.6**).

---

## PWR-E10 — Loss of Circulating Water

### Failure
`loss_of_condenser_vacuum` — both circulating-water pumps stop.

### Symptoms
- **TURBINE TRIP at once**, before the vacuum moves: the turbine trips on loss of all circulating-water pumps (Ginna UFSAR ch10).
- **Steam dump blocked at once**: the condenser-available interlock (C-9) needs a running circulating-water pump; the dump status word reads **NO CIRC WTR** in manual or auto. The atmospheric dump valve and the safety valves carry the steam.
- **The vacuum gauge holds near 27.5 inHg (93.2 kPa)** — measured 27.52 inHg true 120 s after the pumps stop. Once the turbine and the dumps are off, no heat reaches the condenser in this model. A real condenser keeps losing vacuum; this model understates that (DESIGN_COMPANION §8.49).
- **The slow loss is a separate casualty: Condenser Air Leak** (`condenser_air_leak`, below).

### The slow loss — Condenser Air Leak

`condenser_air_leak` — air leaks into the condenser faster than the air ejectors remove it (Ginna UFSAR ch15 §15.2.4 names *"excessive air leakage through turbine gland packing"* as a cause of lost vacuum). The slider sets the leak size. The circulating-water pumps keep running, so with the steam dump in MAN its status word reads **NO VACUUM**, not NO CIRC WTR. In AUTO the dump card does not show that C-9 is lost. **How fast the vacuum falls is fitted for training, not a real-plant rate** (DESIGN_COMPANION §8.50).

Measured on the full stack from full power, largest leak, steam dump in automatic (manual reads the same: the dumps are shut at power):

| Event | Time after the leak starts |
|---|---|
| **COND VAC LO**, 25 inHg (84.7 kPa) | 95 s (the gauge's noise lights it early; the true vacuum crosses 25 inHg (84.7 kPa) at about 120 s) |
| **COND VAC TRIP**, 22 inHg (74.5 kPa) | 248 s |
| **Steam dump blocked**, C-9 lost at 22.3 inHg (75.6 kPa); the status word reads **NO VACUUM** in MAN or AUTO | 260 s |
| **Turbine trip** at 20 inHg (67.7 kPa) | 384 s |
| **Reactor trip** on high pressurizer pressure (the dumps are blocked) | 391 s |

OUTPUT falls as the vacuum goes, with the reactor unchanged (03 §13.1), and the lost work is extra heat for the condenser. About five minutes pass from COND VAC LO to the turbine trip. **Clearing the leak** seals it and the air ejectors pull the vacuum back. Cleared at 330 s, after the dumps were already blocked, the vacuum bottomed at 21.0 inHg (71.1 kPa) and the turbine stayed on line. Cleared at 370 s, 14 s before the trip, it bottomed at 20.3 inHg (68.7 kPa) and the turbine still held. Once blocked, the dumps come back only when the vacuum is better than about 24.9 inHg (5.0 inHg (16.9 kPa) absolute backpressure): at 671 s and 742 s in those two runs. A half-size leak settles at about 21.6 inHg (73.1 kPa): the dumps block at 965 s, but the turbine never trips. At hot zero power the largest leak lights COND VAC LO at about 280 to 300 s and blocks the dumps at about 1130 s. Steam pressure then climbs toward the atmospheric dump valve setpoint (1019 to 1052 psi (7.03 to 7.25 MPa) over the next 370 s).

**Reducing load buys time; only sealing the leak stops it.** Measured with the largest leak and the load cut at 100 s:

| Load after the cut | Turbine trip |
|---|---|
| 100 MWe (no cut) | 384 s |
| 70 MWe | 628 s |
| 50 MWe | 939 s |
| 30 MWe | not on vacuum: the **reactor** trips first, on low-low steam generator level, at about 1250 s, with the vacuum at 21.0 inHg (71.1 kPa) |

In AUTO a load cut opens the steam dumps. Their steam heats the condenser, so the dumps block sooner: 192 s at 50 MWe, against 260 s with no cut. They come back once, at 220 s, block again at 245 s and stay blocked.

**Actions:** reduce load as soon as COND VAC LO comes in, because less steam means a better vacuum. Clear the casualty (find and seal the leak) before 20 inHg. If the dumps block with the turbine still on line, expect a reactor trip on pressure when the turbine trips. *Practice at Watts Bar, not this plant's procedure:* its power-ascension test trips the turbine if CONDENSER VACUUM LO has not cleared within five minutes (ML073600888).

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Reduce load early if vacuum falling |
| 2 | Verify turbine trip when required |
| 3 | Control reactor (SCRAM if heatup/pressure) |
| 4 | Steam dump may be limited without vacuum — watch SG pressure |
| 5 | AFW / heat sink management |

### Acceptance
Turbine protected; reactor stable shutdown or matched state.

---

## PWR-E11 — Degraded HPI

### Failure
`degraded_hpi` — reduced HPI capacity (severity slider: capacity %; lower capacity = worse).

### Symptoms
- During LOCA/low pressure, injection flow less than expected  
- Subcooling/inventory recover slowly or not at all  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify HPI demand On |
| 2 | Isolate break if possible (PORV block, etc.) to reduce required injection |
| 3 | Depressurize only as strategy requires — match pump curve (more flow at low P) |
| 4 | Maximize secondary heat removal to reduce primary boil-off |
| 5 | Watch fuel status / subcooling |

### Acceptance
Best achievable cooling; isolate break; avoid melt if capacity allows.

---

## PWR-E12 — Auxiliary Feedwater Failure

### Failure
`afw_failure` — AFW delivery blocked (pumps may still indicate running).

### Symptoms
- After LOFW or low SG level, level does **not** recover despite AFW Start  
- Run lights may lie about delivery  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify main feed status; attempt main feed if failure allows |
| 2 | SCRAM (minimize heat) |
| 3 | Confirm AFW **failure** by **level not rising** |
| 4 | Use any remaining heat sink path (steam dump / residual feed) |
| 5 | Primary feed-and-bleed class thinking: HPI + PORV path only as last resort training concept |

### Acceptance
Core protected if any heat sink restored; recognize dual failure severity.

---

## PWR-E13 — Failure to Scram (ATWS)

### Failure
`failure_to_scram` — the rods fail to drop. The trip itself is **not** blocked: the pushbutton
is accepted, the trip latches, annunciators come in and the turbine trips. It is the rod
insertion that fails: the reactor trip breakers stay shut, which is the commonest way a real
plant fails to scram. Because the breakers are shut, **the rod drive still has power** and the
INSERT buttons work. Clearing the casualty opens the breakers and both banks fall.

### Symptoms
- SCRAM commanded or trip condition but rods do not fully insert / power remains  
- Board may show attempt without collapse  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Attempt manual SCRAM again (may still fail) |
| 2 | **Trip the rod drive MG sets** — **ROD MG** beside SCRAM, press twice (03 §3.5.2). Both banks fall |
| 3 | If the rods are still out: **insert rods manually** — speed FAST (72 steps/min), drive the control and shutdown banks IN and keep driving |
| 4 | **Emergency boration** (CVCS Borate, charging On) — max rate, whatever the rods did |
| 5 | Reduce turbine load carefully or trip turbine per power/heat sink strategy |
| 6 | Maintain feed/AFW — ATWS + dry SG is catastrophic  
| 7 | Lower power by heat-up / MTC if plant allows while borating |

### Acceptance
Power driven down; core cooled; eventually subcritical. Stuck-rod partial ATWS see **E18**.

Tripping the rod drive MG sets is the Ginna emergency procedure's own action after the rods
fail to insert (Ginna UFSAR ch15 §15.8.3.2). Restore them (**RESTORE** on the same button) once
both banks are on the bottom.

---

## PWR-E14 — Pressurizer Spray Stuck Open

### Failure
`stuck_open_spray` — spray forced open.

### Symptoms
- Pressure falling despite heaters  
- Spray indication open  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Attempt spray close / AUTO (may fail) |
| 2 | Energize heaters max — if injection has actuated they are **shed** (PZR HTRS SHED) and will not answer until reloaded |
| 3 | If pressure approaches trip/HPI, SCRAM as required |
| 4 | Stop RCP only if procedure/drill requires (stopping the RCP ends the flow through a stuck spray valve, but loses forced flow) — prefer pressure recovery without at-power RCP stop |
| 5 | HPI if pressure LO-LO path |

### Acceptance
Pressure stabilized or plant safely tripped and controlled.

---

## PWR-E15 — Pressurizer Heaters Failed

### Failure
`failed_pzr_heaters` — heater power forced off.

### Symptoms
- Cannot raise pressure with heaters  
- Slow pressure decay / inability to recover from spray or cooldown  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Secure spray  
| 2 | Reduce cooldown / match load and power to stop pressure bleed  
| 3 | Use inventory strategy carefully (insurge)  
| 4 | SCRAM if subcooling threatened and unrecoverable  
| 5 | HPI if pressure collapses  

### Acceptance
Subcooling maintained or safe shutdown on HPI/heat sink.

---

## PWR-E16 — SG Overfeed / Overcooling

### Failure
`sg_overfeed` — feed forced high (~120 % pump speed class).

### Symptoms
- SG level rising hard (SG LVL HI)  
- Primary Tavg falling; power may rise (MTC)  
- Shrink/swell confusion  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Attempt feed reduce / MANUAL take-over (may be overridden by failure) |
| 2 | SCRAM if power/Tavg excursion severe |
| 3 | Reduce turbine steam demand carefully if overcooling-driven power rise  
| 4 | When failure cleared, restore normal feed AUTO  

### Acceptance
Level returned to band; primary temperature controlled; no trip if recoverable, else safe trip.

---

## PWR-E17 — Continuous Rod Withdrawal

### Failure
`continuous_rod_withdrawal` — a rod control unit failure holds the drive in outward motion.
The slider is the speed the failed controller is demanding, and it runs across the drive's
**own** band: **8 steps/min** at the bottom to **72 steps/min** at the top, 40 by default.
The top of the slider is the real accident's own initiating event — *"Rod control system
controller failure withdraws bank D rods at 72 steps/min"* (NRC HRTD Advanced Transients,
Transients 5.22 and 5.23) — and it is also the rod speed programmer's mechanical maximum and
this plant's own fast drive, which are the same number: 72 steps/min. So the top of the slider
is both the fastest withdrawal this drive can produce and the rate the sourced accident states.

> **The rod stop will not save you here, by design.** The intermediate-range high-flux rod stop
> inhibits the *demand* path; a drive fault is downstream of it. The stop asserts and the bank
> keeps coming — what ends it is the reactor trip a second or so later, or your scram.

### Symptoms
- Rods withdrawing uncommanded  
- SUR high; power rising  
- Possible HI FLUX / trip  

From hot zero power at the top of the slider, measured: SUR HI annunciates at **169 s** after
injection, the rod stop asserts at **229 s** and the **intermediate-range high-flux trip**
follows at **230 s**, peaking at 35 % power and 31 decades per minute. At the default setting
the trip comes at **6.7 minutes**; at the bottom of the slider the same sequence takes
**33 minutes**. It is a rising transient you have time to act on — that is the point of it.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Attempt **Lower** (hold) to insert against the runaway  
| 2 | **SCRAM** immediately if motion continues  
| 3 | After trip, verify rods in (unless E18)  
| 4 | Stabilize heat sink  

### Acceptance
Power terminated; scram successful or ATWS path if combined.

---

## PWR-E18 — Control Rod Stuck on Scram

### Failure
`stuck_rod_on_scram` — portion of rod worth held out; severity % worth held.

> **NOT INJECTABLE ON THIS PLANT.** The lever does not exist in the shipped failure menu,
> so you cannot cause this one deliberately. The procedure is kept because the condition is real
> operator knowledge and because the *reasoning* — a scram that does not take power as low as it
> should, and what you do about it — is exactly what the boration steps below teach. Read it as
> reference, not as a drill you can run.

### Symptoms
- After SCRAM, power not as low as expected  
- Partial rod insertion indication  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Verify scram signal present  
| 2 | Emergency borate  
| 3 | Maintain heat sink aggressively  
| 4 | Treat residual power as ATWS-lite  
| 5 | Do not assume “scrammed = zero heat”  

### Acceptance
Power reduced by boron/feedback; core cooled; damage avoided.

---

## PWR-E19 — Main Steam Line Break

### Failure
`steam_line_break` — location (ii): the break is **downstream** of the MSIV, outside containment (turbine building). Severity is break size.  
`steam_line_break_upstream` — location (i): the break is **inside containment**, between the generator and the MSIV. Same scale.

**100 %** is Ginna's analysed break, the 1.4 ft² throat of one steam generator's outlet (UFSAR ch15 §15.1.5.4.1). This plant's one generator stands in for both of Ginna's, so the area is doubled, then scaled to this plant's power: 0.47 ft² (0.044 m²). **14 %** is Ginna's largest branch line, 6 inches (§15.1.5.7.2). Only one break can be open at a time.

**The location decides whether you can end it.** The MSIV sits between the steam generator and
the turbine. A break downstream of the valve is on the far side of it, so shutting the MSIV puts
steel between the generator and the break and the blowdown **stops**. A break upstream is on the
generator side, where no isolation this plant owns can reach it. A real plant has two or more
generators and keeps the intact ones (*"These four valves prevent blowdown of more than one steam
generator"*, Ginna UFSAR ch15 §15.1.5.3.1). **This plant has one**, so an upstream break blows the
whole generator down into containment. Trip, and ride the cooldown out.

### Symptoms
Measured from Hot Full Power and Hot Zero Power. Times are seconds after the break.

- **STEAM FLOW** on the STEAM GEN FEED card (Learning: all the steam leaving the generator; Industry: main steam line flow, the venturi) jumps. The turbine's **STEAM** % does not show the break.
- Steam pressure falls. Tavg falls (overcooling). At power, reactor power rises as the water cools.
- **A large break isolates itself.** On a 100 % break, low steam-line pressure starts safety injection and trips the reactor at about 3.5 s (3.3–3.7 s). For a downstream break, high-high steam flow with safety injection then shuts the MSIV. Tavg bottoms at 537.3 °F (280.7 °C) from full power and at 490.9 °F (254.9 °C) from hot zero power. The pressurizer holds water: lowest 33.8 % from full power, 1.7 % from hot zero power.
- **A small break does not.** A 14 % downstream break trips on high flux at 27.6 s at full power (peak 115.4 %) or on low pressurizer pressure at 48.3 s at hot zero power. The valve stays open, the generator blows down, and the pressurizer empties (144 s at full power, 43 s at hot zero power). Tavg falls to 319.1 °F (159.5 °C) and 251.8 °F (122.1 °C).
- **Inside containment (`_upstream`)**: **CTMT** rises. Safety injection at 3.4–3.6 s (100 %) or 7–9 s (14 %, high containment pressure). At 30 psig (0.308 MPa) the spray starts. The MSIV shuts (on high-high steam flow with safety injection at 3.6 s on the 100 % break, or at 30 psig), which does not stop this break. The pressurizer empties (9–22 s at 100 %, 42–129 s at 14 %).
- **Containment goes past its 60 psig (0.515 MPa) design pressure on a large break from power.** Measured peaks, with the building's walls and internal steel taking heat and the building starting at 0 psig (2026-12-15, #799): 69.1 psig (0.476 MPa) at 1 min 45 s (full power, 100 %), 49.4 psig (0.341 MPa) at 7 min 22 s (full power, 14 %), 49.9 psig (0.344 MPa) at 1 min 31 s (hot zero power, 100 %), 33.6 psig (0.232 MPa) at 4 min 37 s (hot zero power, 14 %). Only the full-size break from full power passes the design pressure. This plant has no containment relief valve. Its real strength above the design pressure is not in the source set, so no failure point is modelled. Spray, the fan coolers and the walls bring the building back to 21–24 psig (0.145–0.165 MPa) by 30 minutes from full power, and 7 psig (0.048 MPa) from hot zero power.
- **The generator blows down to containment pressure**, 25–50 psia (0.17–0.35 MPa). It does not boil dry while aux feed runs: the feed boils off through the break into containment. Tavg is still falling slowly at 30 minutes: 261.7 °F (127.6 °C) from full power and 235.5 °F (113.1 °C) from hot zero power (100 % break, free play). Injection refills the pressurizer, and the primary holds near 490 psia (3.4 MPa), well subcooled.
- **Downstream (`steam_line_break`)**: **CTMT** stays near 0 psig. After the turbine trips, **STEAM FLOW** stays high while the turbine's **STEAM** reads 0 %: the steam is going somewhere other than the turbine.
- **MSIV SHUT** annunciates when the valve shuts, and the turbine trips with it.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | **SCRAM** if the reactor has not tripped  
| 2 | **MSIV**: check it, and close it (two-press) if it is still open. A large downstream break is isolated automatically: high-high steam flow coincident with safety injection shut it within 4 s in every 100 % case measured. **A smaller break is yours to isolate.** Ginna's own basis says so: *"Steam line breaks which result in < 1.50E6 lbm/hr do not require automatic action to isolate"* (TS Bases B 3.3.2 Function 4d). On this plant the middle sizes wait for you too (see Model honesty). Measured: 30 % at hot zero power, the valve still open and the break still blowing at 60 s. **Downstream: closing the valve ends it.** The bottled generator re-pressurizes toward its code safeties (first lift **1099 psi (7.58 MPa)**, **09 §3.0**), and you are in the bottled-SG condition of alarm card **PWR-A23**. **Upstream: closing it will not help.** The generator blows down whatever you shut  
| 3 | Verify safety injection. On an inside break, verify containment spray at 30 psig (0.308 MPa)  
| 4 | Feed. **Downstream, isolated:** feed the bottled generator with AFW per **PWR-A23**. **Upstream:** the broken generator is still the only heat sink, and aux feed into it boils out the break into containment, where the spray and fan coolers remove the heat. Measured with AFW left running for 30 minutes: the core stays covered, Tavg is near 271 °F (132.8 °C) from full power and containment is near 20 psig (0.24 MPa) (14 % break). Ginna assumes the operator isolates aux feed to a faulted generator at 10 minutes (UFSAR ch15 §15.1.5.8). Here, blocking it at 10 minutes leaves the generator at 0.2–0.3 % narrow range by 30 minutes, with containment at 33.8 psig (0.334 MPa) from full power and the core still covered. Either way, injection keeps the primary subcooled; feed and bleed was not needed  
| 5 | Control pressurizer pressure and level as the primary cools; injection refills the pressurizer  
| 6 | Borate if you see power returning  

### Acceptance
Downstream: break isolated. Upstream: generator blown down, containment coming back down on spray and fan coolers. In both, the reactor stays shut down and the core stays covered (measured: covered in every case, at both sizes and both starting conditions).

**Guided:** **Main Menu → Scenarios → Steam break outside containment** and **Steam break inside containment** run this failure at 14 % (the 6-inch line) from full power, on either side of the MSIV: outside, your SHUT ends it; inside, the MSIV shuts and the break blows on, containment peaks above its design and you keep aux feed on (**02 §5.7**).

> **Model honesty.** Safety injection comes from **low steam-line pressure, 328 psi (2.26 MPa)**, **low
> pressurizer pressure, 1715 psi (11.824 MPa)** or **high containment pressure**, the signals Ginna lists
> for a steam line break (UFSAR ch15 §15.1.5.3.1; TS Bases B 3.3.2 Functions 1d and 1e). On a 100 %
> break the low steam-line pressure setpoint is reached at about 1.3–1.7 s, against Ginna's 1.4 s (UFSAR
> Table 15.1-6). Safety injection latches 2.0 s later, at 3.3–3.7 s, after the channel delay (Table 15.0-6).
> **Isolation.** High-high steam flow (1.55× rated) with safety injection latched closes the MSIV
> (Function 4e). It reads total steam flow, which counts the break. Ginna isolates 7.0 s after the
> coincidence (Table 15.0-6), 8.4 s in all. Here the valve starts to close as soon as the coincidence is made.
> Ginna covers the middle sizes with a second function, high steam flow with safety injection and low
> Tavg (Function 4d). It is not modelled, so a downstream break between that function's setpoint and
> 1.55× waits for you. Measured: 30 % and 50 % at hot zero power and 50 % at full power, none isolated.
> **Containment above design.** The inside break at full power peaks at 69.1 psig (0.476 MPa). Ginna's
> limiting case is 59.6 psig (UFSAR ch6 §6.2.1.2.3.11), because Ginna isolates the intact generator.
> This plant's one generator blows down whole, which is the owner's ruling (2026-12-14). How far
> above 60 psig a real containment holds is UNVERIFIED here, and nothing in the model fails it.
> **No return to power.** Ginna's analysis assumes one stuck rod and goes critical at 22.7 s (peak
> heat flux 13.3 %, §15.1.5.4.4). This plant has one lumped rod bank, so nothing can stick, and it
> stayed more than 3900 pcm subcritical in every case measured.
> The break passes dry steam only: no water carryover. Pressurized thermal shock (a cold, deeply
> subcooled primary held at full pressure) is a real concern that this model does **not** represent.

---

## PWR-E20 — Tavg Sensor Drifting

### Failure
`tavg_sensor_failure` — instrument drift on Tavg.

### Symptoms
- Tavg disagrees with Thot/Tcold average story  
- A lying Tavg misleads YOUR rod moves — rod control is manual here, so the wrong rod
  motion is the one you make from a bad reading (**03 §14.3**)  
- Tavg-based alarms/trips can misbehave  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Place **Rod control AUTO → MAN**  
| 2 | Control on power, Thot/Tcold, pressure, not drifted Tavg alone  
| 3 | Expect protection that reads Tavg instrument to be **fooled** (HR1)  
| 4 | Stabilize plant manually  
| 5 | Clear failure when drill ends  

### Acceptance
No rod run from bad AUTO; plant stable on diverse indications.

---

## PWR-E21 — Pressurizer Level Sensor Stuck

### Failure
`pzr_level_sensor_stuck` — level instrument frozen.

### Symptoms
- PZR level indication not moving while charging/letdown or transient should move it  
- CVCS AUTO may wrong-charge  
- Operator can under/over fill real inventory  

### Immediate actions

| Step | Action |
|------|--------|
| 1 | CVCS inventory → **MANUAL**  
| 2 | Control inventory using pressure, subcooling, charging/letdown flows, power history  
| 3 | Do not trust stuck level for HPI throttle decisions  
| 4 | In Learning/overlay, compare truth if teaching — Realistic: diverse only  

### Acceptance
No LOCA-style HPI throttle error; inventory managed.

---

## PWR-E22 — Pressurizer Level Sensor Failed Low

### Failure
`pzr_level_sensor_low` — the level channel fails and reads a fixed LOW value (~20 %)
regardless of true level.

### Symptoms
- PZR level pinned low while pressure, Tavg, and charging history say otherwise  
- CVCS AUTO charges hard trying to "restore" level that is not actually low  
- PZR LVL LO / LO LO alarms with no supporting evidence on any other channel  

### The teaching point
The **PI-8 going-solid trip (97 %) reads this same single channel** — with the sensor
failed low, that backstop is **defeated**. An overfill driven by the wrong-charging CVCS
(or by an over-eager operator) can now take the pressurizer solid with no automatic
protection: the first hard evidence is pressure spiking against the sprays and the PORV.
One failed sensor removes the very protection sized for the error it causes.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Cross-check: pressure + subcooling + charging/letdown totals vs the level reading |
| 2 | CVCS inventory → **MANUAL** — stop the auto-charge chasing a phantom low level |
| 3 | Manage inventory on the diverse evidence (pressure response to heaters/spray is the honest level-proxy) |
| 4 | Treat the 87 % high-level trip as **inoperable** — do not lean on it while the channel is failed |

### Acceptance
No solid-pressurizer event; inventory managed on diverse indications.

---

## PWR-E23 — Reactor Coolant Pump Seal Leak

### Failure
`rcp_seal_leak` — a small containment-side primary leak; severity is the **leak rate as a
percentage of make-up capacity** (default 40 %, max 100 %). Unlike every other leak in this
chapter, **every setting of this slider is inside what charging can replace.**

### Why this one is different
E06 (SGTR) and E09 (the cold-leg small-break LOCA) are casualties: they outrun make-up, force a trip and drive an
EOP. This one does not outrun make-up: charging comes up and holds the inventory. **What it does
not always hold is containment.** The leak goes to the containment atmosphere. Four containment fan
coolers run at power (Ginna UFSAR ch6 §6.2.2.1.2.1: *"all four CRFC units during MODES 1 and 2"*) and pull that heat back out, so a small leak parks containment a
little above normal and stays there; a bigger one outruns them, and containment pressure climbs until
the **3.5 psig safety-injection backup** actuates — and **every safety injection trips the reactor**
(§3.0 of `09`). Measured, full stack, full power, no operator action, leak started at 30 s:

| Slider | Containment | Safety injection and reactor trip |
|---|---|---|
| 5 % | levels off at **14.94 psi (0.103 MPa) absolute, 128.1 °F (53.4 °C)** | **never** — held over 12 hours |
| 20 % | levels off at **15.29 psi (0.105 MPa) absolute, 132.4 °F (55.8 °C)**, 2.9 psi under the setpoint | **never** — held over 12 hours |
| 40 % (default) | levels off at **15.93 psi (0.110 MPa) absolute, 139.6 °F (59.8 °C)**, 2.3 psi under the setpoint | **never** — held over 12 hours |
| 100 % | climbs slowly past what four fans and the walls remove | at about **7 hours** after the leak starts (measured 2026-12-23) |

Only a leak near the top of the slider outruns the fans (the threshold lies between 40 % and 100 %, not measured). Up to the default, make-up holds the level where it was. At 100 % the level falls to about
18 % in the first half hour, letdown shuts by itself, and the level then climbs back.
It is the everyday leak the chemical and volume control system exists to make up — and the one that
teaches you to read the board rather than react to it.

An SGTR stops when you depressurize to steam-generator pressure. This one gets smaller as reactor
pressure falls, but it does not stop. You do not terminate it from the control room.

### Symptoms
- **Charging flow** steady and high, with letdown unchanged — the cue: about 17 gpm (65 L/min) at the default against 6.5 gpm (25 L/min) before
- **No alarm at the default setting.** CHG FLOW HI (A30) needs 36 gpm (136 L/min), more than the charging pump can deliver
- Pressurizer level back on program after a dip of a few per cent
- Containment pressure up a psi or so and levelling off (up to the default), or rising for hours (near the top of the slider)
- No subcooling loss; no trip **until** containment reaches the safety-injection backup

### What the board will NOT tell you
**PZR LVL LO does not come in.** It is 20 points below the programmed level and a held leak parks on program, around 61 % absolute at full power. (At 100 % it does come in, at about 10 minutes.)
If you are waiting for a level alarm to tell you there is a leak, you will wait for the whole
shift. Likewise **PZR LVL DEV LO (A31) stays clear** — the deviation only opens when make-up
*stops* holding, so its silence here is information, not the absence of a problem.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Confirm the make-up is real: charging high with letdown normal, level at or just below program, subcooling healthy |
| 2 | Rule out the impostors — letdown isolated or throttled, or a deliberate level-setpoint change, produce the same alarm |
| 3 | Locate it: containment sump level and humidity, pressurizer relief tank pressure/temperature (a weeping PORV or safety), steam generator activity (a tube leak is **E06** territory) |
| 4 | Trend the charging demand at steady load. Flat = a stable leak you can plan around; rising = it is growing |
| 5 | If containment is still rising, shut down on your own terms **before it reaches 3.5 psig** — SI will trip the reactor if you do not. At the default leak it never gets there. If it has levelled off below the setpoint, the fan coolers are carrying the leak and you have time to plan |

### If it grows past make-up
**PZR LVL DEV LO (A31)** comes in, charging saturates, and level starts a genuine descent. That
is no longer this procedure — go to the loss-of-coolant response and be ready for safety
injection at **PZR LVL LO LO (12 %)**.

### Acceptance
Leak identified and its size trended, and — if containment is still rising — the shutdown begun
deliberately, before containment pressure forces it through a safety injection and reactor trip.

*Known model limits, declared:* the walls and internal steel take heat (Ginna UFSAR ch6 Table 6.2-19,
**12** §12.4d), on the Uchida coefficient, which understates what they take while a break is violent;
they delay the 100 % row's safety injection. The fan coolers'
heat-transfer coefficient is fitted (Ginna UFSAR ch6 gives one unit's accident duty, **12** §12.4d), and
this plant runs all **four** units at power, as the UFSAR states; the per-unit coefficient is 84 % of the
UFSAR's printed minimum duty and was not raised. Nothing models the normal heat load from hot piping that the fans also carry on a
real plant, so an intact containment here simply sits at 125 °F (51.7 °C) and 14.70 psi (0.1013 MPa).

---

## PWR-E24 — Cold Water Injection

### Failure
`cold_water_injection` — extra water pumped into the cold leg at the charging connection, on
top of normal charging; letdown is not changed. The instructor sets three things: the water's
**temperature**, its **boron concentration** and its **flow**. It stands for three real events
(Ginna UFSAR chapter 15, ML20339A101): the chemical and volume control system malfunction that
**dilutes the boron** (§15.4.4, *"feeding unborated, primary grade water into the reactor
coolant system"*), the malfunction that **adds inventory** (§15.5, *"the charging pumps are
capable of increasing RCS inventory"*), and — with the boron set high — an unplanned
**boration**.

- **Flow** is a volume at the pumps' suction, the way the positive-displacement charging pumps
  deliver it. The ceiling, 26.3 gpm (1.66 kg/s), is this plant's three-pump charging maximum
  (Ginna's 180 gpm, scaled to this plant's coolant volume). The default, 17.5 gpm (1.10 kg/s),
  is Ginna's 120 gpm limiting dilution rate scaled the same way.
- **Temperature** runs from 40 °F (4.4 °C), the makeup-water temperature Ginna's analysis
  assumes, to 212 °F (100 °C), where an open tank boils.
- **Boron** runs from 0 ppm (pure makeup water) to 2,500 ppm, the plant's borated-water
  concentration.
- The stream rides the charging pumps, so **stopping the charging pumps, isolating charging or a
  station blackout stops it**.
- **A declared simplification:** this injection always adds inventory. A real dilution arrives
  as make-up water replacing letdown, so the volume control tank keeps the inventory balanced;
  here the high pressurizer level trip ends it first at power.

### Symptoms
- **PZR LVL DEV HI** — level climbing above program, usually the first alarm, then **PZR LVL HI**
- **Charging flow falls to zero** as level control tries to hold level. Charging never shows
  the extra water, because it does not come through the charging flow meter.
- Unborated: boron falling and **Tavg rising with no rod motion** at power; **source-range
  counts climbing** when shut down
- Borated: boron rising and **Tavg falling** at power — **RCS COOLDOWN RATE HI**, then **LO TAVG**
- The **lab boron sample does not move until you ask for one** — the boron analyzer follows the
  real value within about 2 ppm, so trend it, not the last sample

### Timing — what to expect
Measured on the full stack (free-play lineup, rods in manual), water at 70 °F (21.1 °C):

| Starting point | Setting | What happens |
|---|---|---|
| Full power | 17.5 gpm (1.10 kg/s), 0 ppm | PZR LVL DEV HI at 3.0 min, PZR LVL HI at 4.1 min, **reactor trip on high pressurizer level at 8.1 min**. Tavg rises 8.5 °F (4.7 °C), from 580.1 °F (304.5 °C) to 588.6 °F (309.2 °C), and boron falls about 2.4 ppm a minute |
| Full power | 26.3 gpm (1.66 kg/s), 0 ppm | the same alarms at 1.9 and 2.5 min; **trip at 5.0 min** |
| Full power | 17.5 gpm, 2,500 ppm | boron rises about 7.2 ppm a minute; Tavg falls 95.2 °F (52.9 °C) in 15 minutes with power held near 95 %; RCS COOLDOWN RATE HI at 4.5 min, LO TAVG at 9.1 min, **safety injection and reactor trip at 15.5 min** |
| Hot zero power (about 1,140 pcm shut down) | 8.8 / 17.5 / 26.3 gpm, 0 ppm | **critical at 74 / 38 / 22 minutes** |
| Hot zero power | 17.5 gpm, 0 ppm | PZR LVL DEV HI at 6.0 min, PZR LVL HI at 26.7 min, **HI FLUX AT SHUTDOWN at 32.8 min**, **critical at 37.7 min**, pressurizer full at about 40 min, SR HI FLUX at 40.1 min, reactor trip on source-range high flux at 41.0 min |

Ginna's own startup analysis (§15.4.4.4.5) takes "about 25 minutes" to dilute its coolant by
10 %; this plant's scaled stream takes about 26½ minutes for the same 10 %.

**The trip does not end it.** At hot zero power the rods are already near the bottom, so the
trip adds little. If the water keeps coming, the core goes critical again **with every rod in**
and settles near 5 % power, held there only by the coolant heating up. This is the reason
the real analysis requires at least 15 minutes for the operator to stop the dilution before
shutdown margin is lost.

### Immediate actions

| Step | Action |
|------|--------|
| 1 | Level above program with charging at zero means water is coming from somewhere else. Treat it as a dilution until boron says otherwise |
| 2 | Stop the source: **stop the charging pump** (or isolate charging) — the stream stops with it |
| 3 | Watch boron (analyzer trend), Tavg and the rods at power; source-range counts and startup rate when shut down |
| 4 | Shut down: borate to restore shutdown margin; at power, insert rods to hold Tavg on program |
| 5 | Restore pressurizer level to program — letdown is the only way out for the extra water |

### Acceptance
Source stopped, boron restored to at least its starting concentration, shutdown margin back,
and pressurizer level on program.

*Known model limits, declared:* the stream does not pass the regenerative heat exchanger, so it
arrives at the set temperature (the colder, conservative case). The charging pumps' relief
valves, which on a real plant send part of the flow back at full pressure, are not modelled. The board's
**SR HI FLUX alarm (50,000 cps) comes in after criticality**, not before. The warning when shut
down is **HI FLUX AT SHUTDOWN** (**06** PWR-A46), the alarm the plant this one is scaled from relies
on: at hot zero power it comes in about 5 minutes before criticality.

---

## 4.0 Combined: TMI-class stuck PORV + lying indicator

| Step | Action |
|------|--------|
| 1 | Inject or encounter `stuck_porv_open` + `porv_indicator_stuck_closed` |
| 2 | Expect: pressure ↓, subcooling ↓, PZR level ↑, PORV light closed |
| 3 | **Isolate block valve**; keep HPI |
| 4 | Full narrative: **PWR-X01** |

---

## 5.0 Post-event recovery checklist

| # | Check |
|---|--------|
| 1 | Reactivity: subcritical / rods in |
| 2 | Heat sink: SG level held (feed or AFW) |
| 3 | RCS inventory: stable or improving |
| 4 | Subcooling: positive and improving |
| 5 | Pressure: controlled; relief paths isolated if leaking |
| 6 | Pressurizer heaters: if they were shed by injection or a loss of offsite power, **deliberately** reloaded or **deliberately** left shed — not merely forgotten. Pressure control and natural-circulation subcooling both depend on it. |
| 7 | ESF: intentional AUTO/MAN state |
| 8 | Failures: cleared or documented still active |
| 9 | Alarms: understood, not merely silenced |

---

## 6.0 Related documents

- `06_ALARM_RESPONSE.md`  
- `08_ACCIDENT_TMI.md`  
- `05_MODE_TRANSITIONS.md` (T06 post-trip)  
- `09_SETPOINTS_LIMITS.md`

> **Single-loop note (SGTR):** this plant has ONE steam generator, so the classic multi-loop strategy — isolate the faulted SG and steam the intact ones — does not exist here. The EOP is to **depressurize the primary to SG pressure**, which stops the tube leak (it is driven by the pressure difference), then cool down to RHR. **Radiological note:** the SG you are steaming through the dump *is* the contaminated one — in a real plant this is a monitored, minimized release path; multi-loop plants avoid it entirely by steaming their intact generators.
