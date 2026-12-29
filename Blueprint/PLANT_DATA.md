# PWR plant data for developers
<!-- manual-record -->

Tables that the test suite checks and the player's manual does not carry. The player's half of each table is in
`Manuals/` chapter 8 (chapter 6 for the alarms); `tools/manual_tables.js` joins the two halves by their markers. Edit a number
here only when the plant moves, then run `run_manual_setpoints`, `run_manual_commands`, `run_manual_notmodelled`,
`run_procdocs` and `run_reactivity`.

## 1. Functions a real plant has and this one does not

Each row must keep the words NOT MODELLED. A row leaves this table when the function is built.

<!-- check:trips -->
| Function | Direction | Setpoint | Notes |
|---|---|---|---|
| Tavg | high | **NOT MODELLED** | No high-Tavg reactor trip. Overtemperature ΔT covers this ground, and the alarm at 594 °F (312.2 °C) exists |
| PZR level | low | **NOT MODELLED** | No reactor trip on low pressurizer level. The 17 % letdown isolation and heater cut exist |
| **Turbine trip (P-9)** | — | **NOT MODELLED** | A turbine trip does not trip the reactor directly at any power |

<!-- check:permissives -->
| Permissive | Setpoint | Effect |
|---|---|---|
| **P-9** | **NOT MODELLED** | No direct reactor trip on a turbine trip, so nothing for it to gate |
| SR re-energize block | **NOT MODELLED** | The source range detector's voltage follows its block (P-6) and has no separate power interlock |

<!-- check:esf -->
| Function | Instrument | Direction | Setpoint | Notes |
|---|---|---|---|---|
| HPI start (SI on PZR level lo-lo) | pzr_level | low | **NOT MODELLED** | SI comes from low pressurizer pressure, low steam pressure or high containment pressure |
| **Main steam line isolation (MSLI)** | steam_flow | high | **NOT MODELLED** | The high-flow leg with low Tavg (P-12) is absent. The high-high flow leg with SI and the containment leg exist |
| **H₂ recombiners, auto-start** | — | — | **NOT MODELLED** | Hydrogen accumulates |
| **H₂ ignition (the burn)** | — | — | **NOT MODELLED** | `ctmt_h2_burned` never becomes true. The 4.1 % alarm exists |

| Load transient | Value | Notes |
|---|---|---|
| **Step load change** | **NOT MODELLED** as a rated capability | No band is claimed. A load reduction faster than 5 % per minute arms the dump (C-7) |

## 2. Alarms

All 58 alarms. `is_true` alarms have no number.

<!-- check:alarms -->
| ID | Name | Name on the panel | Instrument | Dir | Setpoint | Priority |
|---|---|---|---|---|---|---|
| reactor_trip | REACTOR TRIP | Reactor Trip | rps_scrammed | true | — | critical |
| high_flux | HI FLUX | High Neutron Flux | power_range | high | **108 %** | critical |
| high_tavg | HI TAVG | High Coolant Temperature | tavg | high | **594 °F (312.2 °C)** | warning |
| low_tavg | LO TAVG | Low Coolant Temperature | tavg | low | **532.4 °F (278 °C)** (clears above 533.4 °F (278.6 °C), simulator deadband) | warning † |
| cooldown_rate_high | RCS COOLDOWN RATE HI | Cooldown Rate High (>100 °F/hr) | tavg_rate | low | **−100 °F/hr (−55.6 °C/hr)** | warning |
| heatup_rate_high | RCS HEATUP RATE HI | Heatup Rate High (>100 °F/hr) | tavg_rate | high | **100 °F/hr (55.6 °C/hr)** | warning |
| pzr_pressure_high | PZR PRESS HI | Pressurizer Pressure High | primary_pressure | high | **2300 psi (15.86 MPa)** | warning |
| pzr_pressure_low | PZR PRESS LO | Pressurizer Pressure Low | primary_pressure | low | **2149 psi (14.82 MPa)** | warning † |
| pzr_pressure_lolo | PZR PRESS LO LO | Pressurizer Pressure Very Low | primary_pressure | low | **1800 psi (12.41 MPa)** | critical † |
| porv_open | PORV OPEN | Pressure Relief Valve Open | porv_indicator | open | — | warning |
| ltop_porv_lift | LTOP PORV OPEN | Cold Overpressure Relief Lifted (LTOP) | porv_indicator | open | — | warning |
| sur_high | SUR HI | Startup Rate High | startup_rate | high | **1 DPM** | caution |
| sr_high_flux | SR HI FLUX | Source Range Count Rate High | source_range | high | **5e4 cps** | caution |
| hi_flux_shutdown | HI FLUX AT SHUTDOWN | Source Counts Rising at Shutdown | source_range | rise | **10 ×** the settled shutdown count rate (armed: source range on, control bank in) | warning |
| subcooling_low | LO SUBCOOL | Low Subcooling Margin | subcooling_margin | low | **20 °F** (11.1 °C) | warning |
| subcooling_lost | SUBCOOL LOST | Subcooling Lost — Coolant Boiling | subcooling_margin | low | **0 °F** (0 °C) | critical |
| pzr_level_high | PZR LVL HI | Pressurizer Level High | pzr_level | high | **75 %** | caution |
| pzr_level_low | PZR LVL LO | Pressurizer Level Far Below Program — make-up has lost it | pzr_level_dev | low | **20 % below program** | warning |
| pzr_level_cutoff | PZR LTDN ISOL | Pressurizer Level Low — Letdown Isolated, Heaters Cut | pzr_level | low | **17 %** | warning |
| pzr_level_lolo | PZR LVL LO LO | Pressurizer Level Very Low | pzr_level | low | **12 %** | critical |
| rod_limit_approach | ROD LIMIT LO | Control Rods — Approaching Insertion Limit | rod_limit_margin | low | **10 steps** above the limit | warning |
| rod_limit | ROD INS LIMIT | Control Rods — Insertion Limit | rod_at_limit | true | — | warning |
| rod_max_travel | ROD BANK FULL OUT | Control Rods — Fully Withdrawn, No Rod Authority Left | rod_at_max_travel | true | — | warning |
| pzr_level_dev_low | PZR LVL DEV LO | Pressurizer Level Below Program — make-up is not holding | pzr_level_dev | low | **10 points** below program | caution |
| pzr_level_dev_high | PZR LVL DEV HI | Pressurizer Level Above Program | pzr_level_dev | high | **10 % above program** | caution |
| tavg_dev_low | TAVG DEV LO | Coolant Temperature Below Program | tavg_tref_dev | low | **20 °F (11.1 °C) below program**, clears at 19 °F (10.6 °C); Mode 1/2, turbine latched | caution |
| tavg_dev_high | TAVG DEV HI | Coolant Temperature Above Program | tavg_tref_dev | high | **20 °F (11.1 °C) above program**, clears at 19 °F (10.6 °C); Mode 1/2, turbine latched | caution |
| charging_high | CHG FLOW HI | Charging Flow High — make-up is working hard | charging_flow | high | 36 gpm **(0.00008** of the coolant each second) | caution |
| otdt_approach | OTΔT ROD STOP | Overtemperature Limit Approaching | otdt_margin | low | **3 % of rated ΔT**, lights with the plant's rod stop (held 2 s), clears above 6 % | warning |
| opdt_approach | OPΔT ROD STOP | Overpower Limit Approaching | opdt_margin | low | **3 % of rated ΔT**, lights with the plant's rod stop (held 2 s), clears above 6 % | warning |
| sg_level_hihi | SG LVL HI HI | Steam Generator Level High-High (P-14) | sg_level | high | **88 %** | critical |
| sg_level_high | SG LVL HI | Steam Generator Level High | sg_level | high | **75 %** | caution |
| sg_level_low | SG LVL LO | Steam Generator Level Low | sg_level | low | **30 %** | warning |
| sg_level_lolo | SG LVL LO LO | Steam Generator Level Critical Low | sg_level | low | **17 %** | critical |
| rcp_trip | RCP TRIP | Reactor Coolant Pump Trip | rcp_running | false | — | critical ‡ |
| rcp_cavitation | RCP CAVITATION | Reactor Coolant Pump Cavitation | rcp_cavitating | true | — | warning |
| hpi_active | SAFETY INJECTION | Safety Injection Actuated (emergency core cooling) | hpi_active | true | — | critical |
| pzr_heaters_shed | PZR HTRS SHED | Pressurizer Heaters Shed (Safety Injection) | pzr_heaters_shed | true | — | caution |
| ctmt_press_hi | CTMT PRESS HI | Containment Pressure High (SI signal) | containment_pressure | high | **3.5 psig (0.1254 MPa** absolute) | warning |
| ctmt_press_hihi | CTMT PRESS HI HI | Containment Pressure High-High (spray/MSLI) | containment_pressure | high | **30 psig (0.3081 MPa** absolute) | critical |
| ctmt_spray_on | CTMT SPRAY ON | Containment Spray Running | ctmt_spray_active | true | — | status |
| ctmt_fans_si | CTMT FANS SI | Containment Fan Coolers — Safety Realign | ctmt_fan_active | true | — | status |
| ctmt_h2_hi | CTMT H2 HI | Containment Hydrogen Above Flammability Limit | ctmt_h2 | high | **4.1 % vol** | warning |
| ctmt_h2_burn | CTMT H2 BURN | Containment Hydrogen Burn Occurred (never raised, NOT MODELLED) | ctmt_h2_burned | true | — | critical |
| ctmt_recomb_on | H2 RECOMB ON | Hydrogen Recombiners In Service (never raised, NOT MODELLED) | ctmt_recomb_active | true | — | status |
| accum_aligned | SI ACCUM ALIGNED &lt; 1600 PSIG | Accumulators Still Lined Up — RCS Below Their Isolation Pressure | primary_pressure | low | **1615 psi (11.133 MPa)** § | caution |
| rhr_not_aligned | RHR NOT IN SERVICE | Shutdown Cooling Not In Service — RHR Not Aligned in Mode 4 or 5 | rhr_active | false | — | warning |
| sbo | SBO | Station Blackout — AC Power Lost | station_blackout | true | — | critical |
| turbine_trip | TURB TRIP | Turbine Trip / Low Steam Demand / Turbine Trip | steam_demand_low | true | — | warning † |
| load_imbalance | LOAD IMBAL | Reactor/Turbine Load Imbalance — SG filling or draining | sg_imbalance_active | true | > **4 %** of rated (4 MWe) | caution |
| msiv_closed | MSIV SHUT | Main Steam Isolated (MSIV Shut) | msiv_open | false | — | warning |
| sg_press_high | SG PRESS HI | Steam Generator Pressure High | steam_pressure | high | **1063 psi (7.33 MPa)** | caution |
| cond_vac_low | COND VAC LO | Condenser Vacuum Low | condenser_vacuum | low | **25 inHg (84.7 kPa)** | caution |
| cond_vac_trip | COND VAC TRIP | Condenser Vacuum Trip Level | condenser_vacuum | low | **22 inHg (74.5 kPa)** | warning |
| hotwell_lvl_lo | HOTWELL LVL LO | Condenser Hotwell Level Low | hotwell_level | low | **43.75 %** | caution |
| cst_lvl_lo | CST LVL LO | Condensate Storage Tank Level Low | cst_level | low | **40.58 %** | caution |
| hotwell_lvl_hi | HOTWELL LVL HI | Condenser Hotwell Level High | hotwell_level | high | **58.33 %** | caution |
| prt_temp_hi | PRT HI TEMP | Pressurizer Relief Tank Temperature High | prt_temp | high | **200 °F (93.33 °C)** | caution |

## 3. Starting conditions not on the free-play menu

Read 70 s after loading, seed 1, plant left alone. The four menu starts are in chapter 8, section 8.4.
`davis_besse` is given as loaded, before the scenario trips the turbine.

<!-- check:initial-conditions 50_percent full_power_fresh hot_shutdown three_mile_island davis_besse small_break_loca steam_break_outside steam_break_inside -->
| Parameter | `50_percent` | `full_power_fresh` | `hot_shutdown` | `three_mile_island` | `davis_besse` | `small_break_loca` | `steam_break_outside` | `steam_break_inside` |
|---|---|---|---|---|---|---|---|---|
| Plant MODE | 1 | 1 | 4 | 1 | 1 | 1 | 1 | 1 |
| Reactor power (%) | 49.6 | 100.9 | ~0 (source) | 96.6 | 9.6 | 99.6 | 99.6 | 99.6 |
| Generator output (MWe) | 50.0 | 100.0 | 0 | 97.0 | 10 | 100.0 | 100.0 | 100.0 |
| Control bank (steps of 627) | 606 | **599** | 0 | 606 | 507 | 606 | 606 | 606 |
| Tavg °F (°C) | 563.7 (295.4) | 578.4 (303.5) | 249.8 (121.0) | 579.2 (304.0) | 550.3 (287.9) | 580.3 (304.6) | 580.3 (304.6) | 580.3 (304.6) |
| T-hot / T-cold °F (°C) | 579.1 / 548.3 (304.0 / 286.9) | 607.8 / 548.9 (319.9 / 287.1) | 249.8 / 249.8 (121.0 / 121.0) | 607.9 / 550.6 (319.9 / 288.1) | 553.3 / 547.2 (289.6 / 286.2) | 609.7 / 550.8 (320.9 / 288.2) | 609.7 / 550.8 (320.9 / 288.2) | 609.7 / 550.8 (320.9 / 288.2) |
| Primary pressure psi (MPa) | 2233 (15.395) | 2228 (15.363) | 367 (2.530) | 2236 (15.417) | 2229 (15.366) | 2236 (15.416) | 2236 (15.416) | 2236 (15.416) |
| Subcooling margin °F (°C) | 72 (40.3) | 44 (24.2) | 186 (103.6) | 44 (24.4) | 98 (54.4) | 42 (23.4) | 42 (23.4) | 42 (23.4) |
| PZR level (%) | 43 | 60 | 25 | 60 | 28 | 62 | 62 | 62 |
| SG level (%) | 65 | 65 | 65 | 65 | 65 | 65 | 65 | 65 |
| SG / steam pressure psi (MPa) | 920 (6.343) | 813 (5.605) | 30 (0.205) | 832 (5.733) | 998 (6.884) | 826 (5.696) | 826 (5.696) | 826 (5.696) |
| Steam / feed flow (norm.) | 0.50 | 1.00 | 0 | 0.97 | 0.10 | 1.00 | 1.00 | 1.00 |
| Fuel average temp °F (°C) | 893 (478.3) | 1292 (700.0) | 250 (121.1) | 1269 (687.3) | 610 (321.2) | 1295 (701.5) | 1295 (701.5) | 1295 (701.5) |
| Decay heat (%) | 3.11 | 4.87 | 0.08 | 6.04 | 0.60 | 6.23 | 6.23 | 6.23 |
| Xenon (% of equilibrium) | 83 | 2 | 0 | 99 | 34 | 100 | 100 | 100 |
| Boron (ppm) | 724 | 857 | 891 | 619 | 842 | 613 | 613 | 613 |
| Net reactivity (pcm) | 0 | 0 | ≈ −4988 | 0 | 0 | 0 | 0 | 0 |
| Source range (cps) | 0 (de-energized) | 0 (de-energized) | ≈ 114 | 0 (de-energized) | 0 (de-energized) | 0 (de-energized) | 0 (de-energized) | 0 (de-energized) |
| Intermediate range (A) | ≈ 4.1e-3 | ≈ 8.4e-3 | ≈ 3.6e-12 | ≈ 8.0e-3 | ≈ 7.9e-4 | ≈ 8.3e-3 | ≈ 8.3e-3 | ≈ 8.3e-3 |
| SR detector | OFF | OFF | Energized | OFF | OFF | OFF | OFF | OFF |
| Condenser vacuum (kPa) | 98.0 | 93.2 | 100.1 | 93.6 | 99.8 | 93.2 | 93.2 | 93.2 |
| Turbine | Latched, on line | Latched, on line | **TRIPPED** | Latched, on line | Latched, on line (as loaded; the scenario then trips it) | Latched, on line | Latched, on line | Latched, on line |
| Turbine speed (RPM) | 1800 | 1800 | 0 | 1800 | 1800 | 1800 | 1800 | 1800 |
| Main feed pumps | Both running | Both running | **Both secured** | Both running | Both running | Both running | Both running | Both running |
| Feed control mode | AUTO (three-element) | AUTO (three-element) | **MANUAL, 0 %** | AUTO (three-element) | AUTO (three-element) | AUTO (three-element) | AUTO (three-element) | AUTO (three-element) |
| Pressurizer heaters | AUTO | AUTO | **MANUAL, about 9 %** | AUTO | AUTO | AUTO | AUTO | AUTO |
| Pressurizer spray | AUTO | AUTO | **MANUAL, shut** | AUTO | AUTO | AUTO | AUTO | AUTO |
| MSIV | Open | Open | Open | Open | Open | Open | Open | Open |
| RHR | Out of service | Out of service | **In service** | Out of service | Out of service | Out of service | Out of service | Out of service |
| ECCS mode indicator | standby | standby | **RHR** | standby | standby | standby | standby | standby |

### 3.1 The four menu starts, readings the manual leaves out

| Reading | hot_full_power | low_power | hot_zero_power | cold_shutdown |
|---|---|---|---|---|
| T-hot / T-cold, °F (°C) | 609.7 / 550.8 (320.9 / 288.2) | 553.1 / 547.0 (289.5 / 286.1) | 547.2 / 547.2 (286.2 / 286.2) | 122.0 / 122.0 (50.0 / 50.0) |
| Fuel average temperature, °F (°C) | 1295 (701.8) | 610 (321.1) | 547 (286.1) | 122 (50.0) |
| Decay heat (%) | 6.23 | 0.60 | 0.08 | 0.08 |
| Net reactivity (pcm) | 0 | 0 | −1140 | −4990 |
| Source range (cps) | off | off | 501 | 114 |
| Intermediate range (A) | 8.3e-3 | 8.0e-4 | 1.6e-11 | 3.7e-12 |
| Condenser vacuum (kPa) | 93.2 | 99.8 | 100.1 | 100.1 |

## 4. Rod drive

<!-- check:rod-drive -->
| Parameter | Value |
|-----------|-------|
| Control bank max steps | **627** fully withdrawn (fine-step drive). Differential worth is **4.15 pcm/step off the bottom, 8.82 peak at mid-travel, 6.49 averaged over the bank**; **in the startup critical band it is 5.81 pcm/step = 0.89 ¢** at the 920 ppm startup's 492 steps (7.76 at the 719 ppm position, 207). ⚠ Do not quote the bank average as the critical-band figure: this plant's cent is **6.50 pcm** (β_eff 650.2) and its bank average is **6.49 pcm/step**, two unrelated quantities that happen to coincide, and neither is the value that applies during the approach to criticality |
| Speed slow / normal / fast | **8 / 48 / 72 steps/min** (0.133 / 0.800 / 1.200 steps/s), the operator's three-position selector. **Slow and fast are the sourced ends of the rod speed program** — WTSM 8.1 (ML11223A252): *"a minimum speed of eight steps per minute"*, and *"a maximum rod speed of 72 steps/min. The maximum rod speed is based upon a maximum response to a large error signal and upon the physical limitations of the rod drive mechanism, with the latter being the limiting factor"*. **Normal (48) is unverified** — no document in the corpus carries it. The real programmer is continuous between the two limits (8, then 32 steps/min/°F, then 72); three positions is a simplification of the operator's switch, not of the program |
| Scram insertion time (control) | **~2.5 s** full travel |
| Scram insertion time (shutdown) | **~2.0 s** |
| Insertion limit (RIL) | **Power-dependent.** Not applicable below **5 %** power; above it the % withdrawn floor ramps linearly from **5 %** to **70 %** at 100 % power (≈ 10 % withdrawn at 12 % power, 70 % at full power = **439 of 627 steps**). Drives the ROD INS LIMIT alarm and stops the automatic rod channel inserting further. The at-power initial conditions sit at **96.7 % withdrawn (606 steps)**, 167 steps clear of the limit, so it means "the bank is abnormally deep for this power" |
| Control worth (total group) | **4068 pcm** (`rod_worth_total = 0.04068`) — WTSM 2.2 Table 2.2-1, all control banks |
| Shutdown worth (total group) | **3676 pcm** (`rod_worth_shutdown = 0.03676`) — same source, all shutdown banks; all RCCAs together **7744 pcm** |

## 5. Engine commands

Every control on the board issues one of these. Section numbers are the new manual's.

<!-- check:commands -->
| Control (section) | Command | Params |
|-------------------|---------|--------|
| Rods — Raise / Lower hold (§2.2.1) | `rod_start` / `rod_stop` | `{group_id, direction, speed}` / `{group_id}` |
| Rods — Nudge (§2.2.1) | `rod_nudge` | `{group_id, steps, speed}` |
| Rods — Stop All (§2.2.1) | `rod_stop_all` | — |
| SCRAM (§2.2.6) | `scram` | — |
| ROD MG trip / restore (§2.2.8) | `trip_rod_mg` / `reset_rod_mg` | — |
| Boron Borate / Dilute (§2.5.5) | `set_boron_adjust` | `{rate}` |
| Boron chemistry sample (§2.5.5) | `take_boron_sample` | — |
| Charging pump On/Off (§2.5.1) | `set_charging_pump` | `{running}` |
| Charging flow (§2.5.1) | `set_charging_flow` | `{normalized}` |
| Letdown OPEN / SHUT (§2.5.4) | `set_letdown` | `{open}` |
| CVCS inventory AUTO (§2.5.1) | `set_cvcs_auto` | `{active}` |
| PZR heaters (§2.4) | `set_heater` | `{power_pct}` |
| PZR spray (§2.4) | `set_spray` | `{open}` |
| PORV open / close (§2.4) | `open_porv_manual` / `close_porv` | — |
| PORV block valve (§2.4) | `open_block_valve` / `close_block_valve` | — |
| RCP run / stop (§2.6) | `set_rcp` | `{running}` |
| Feed pump speed (§3.1) | `set_feed_pump_speed` | `{pct}` |
| Feed pump nudge (§3.1) | `feed_pump_nudge` | `{delta_pct}` |
| AFW STOP / AUTO (§3.2) | `set_afw` | `{active: false}` / `{auto: true}` |
| AFW throttle (§3.2) | `set_afw_flow` | `{pct}` |
| AFW block / discharge valve (§3.2) | `set_afw_block` | `{open}` |
| ESF arm — **`afw` only**, the same switch as `set_afw` without starting a pump (§2.7) | `set_esf_auto` | `{system: 'afw', auto}` |
| Accumulator discharge isolation (§2.7.2) | `open_accumulator_valve` / `close_accumulator_valve` | — |
| Generator **LATCH** (§3.4) | `latch_turbine` | — |
| Generator **TRIP** (§3.4) | `trip_turbine` | — |
| Generator **UNLOAD** — planned offline (§3.4) | `disconnect_grid` | — |
| Turbine load (§3.4) | `set_load_target` | `{mwe}` |
| Load walk rate — the **RATE** box (§3.4) | `set_load_rate` | `{mwe_per_min}` — whole MWe/min, clamped to 1 – 200; 2 until another is typed (owner, 2026-12-28; 5 before) |
| Circulating-water inlet temperature (§3.5) | `set_condenser_cw_temp` | the **WATER TEMP** box on the CONDENSER COOLING card, 35 – 85 °F |
| Steam dump / bypass (§3.3.1) | `set_steam_dump` | `{mode}` or `{mode: 'manual', pct}` — **`auto`, `closed` or `manual`** from the board; `manual` (or a bare `pct`) sets the valve position, 0 – 100 % (2026-12-09), and `open` is still refused by name (there is no full-open lever). **`auto` resolves to one of two control modes on the turbine latch**: steam-pressure mode when the turbine is tripped, Tavg mode when it is on line (§3.3.1). `pressure` and `tavg` are accepted explicitly as the walkthrough/scenario API for saying which one you mean |
| Pressure setpoint box (§2.4) | `set_pressure_setpoint` | `{mpa}` |
| Steam-dump setpoint box (§3.3.1) | `set_steam_dump_setpoint` | `{mpa}` |
| HPI/LPI (§2.7.1) | `set_hpi` | `{active}` (START/STOP, switch to MAN) · `{auto: true}` (AUTO) |
| RHR suction valve (§2.7.3) | `set_rhr` | `{active}` |
| RHR cooldown rate / HX split (§2.7.3) | `set_rhr_hx` | `{fraction | pct}` |
| SR detector on/off (§2.3) | *(no separate lever — the detector's high voltage goes with the SR HIGH FLUX block on TRIP BLOCKS, §2.3.2)* | — |
| Startup trip blocks (§2.3.2) | `set_trip_block` | `{trip_id, blocked}` |
| MSIV open / close (§3.3.3) | `open_msiv` / `close_msiv` | — |
| Automation AUTO/MAN (§2.1) | `set_auto_channel` / `set_auto_setpoint` | `{channel_id, engaged}` / `{channel_id, value, engage}` (the BORON box sends `engage: true`) |

## 6. Procedure codes the player's manual does not list

They stay defined so that a reference in a comment, a test or an old save resolves.

| Code | Name |
|---|---|
| PWR-T01 | Free play start, Mode 3 |
| PWR-T02 | Free play start, Mode 1 |
| PWR-T04 | Mode 1 to Mode 3, controlled |
| PWR-T05 | Power increase within Mode 1 |
| PWR-T06 | Trip from Mode 1 |
| PWR-T07 | Load mode, Follow to Manual |
| PWR-T08 | Load mode, Manual to Follow |
| PWR-T09 | Load mode, to Disconnected |
| PWR-T10 | AUTO suite |
| PWR-T11 | AUTO to MANUAL |
| PWR-T12 | Safety functions, re-arm |
| PWR-T13 | Source range to intermediate range |
| PWR-T14 | Trip blocks |
| PWR-T15 | Learning and Realistic instructor modes |
| PWR-T22 | Mode 2 to Mode 3 |
| PWR-T23 | Mode 3 to Mode 2 |
