# Simplified PWR: the arcade physics engine (one-page spec, draft 2026-12-17)

**Tags.** MEASURED = stepped on PWR2 with the Simplified profile, full stack (`SimulationService`, seed 4242), `hot_full_power`, free-play lineup (heaters, spray, feed and dumps in AUTO), develop `689435b9`, probes `probe1-5.js` beside this file. INHERITED = copied from the file:line given. PROPOSED = my number, to be tuned.

## 1. What it is

This is a new engine with about twenty states in place of PWR2's node ring. It shows the right trends quickly, so a player can tinker with the plant. The primary water mass is fixed: no charging, no letdown, no AUTO-FILL. Pressurizer level therefore comes from thermal expansion alone, so shrink and swell are honest. Slow processes run 60× faster. Fast ones run in real time.

## 2. States, anchors and equations

Rated output is 300 MWt and 100 MWe (INHERITED, `pwr2_turbine.js:34,77`). Initial values come from the MEASURED PWR2 full-power state.

1. **Neutron power n and one delayed group c.** One-group point kinetics, solved exactly over each step with its closed-form 2×2 exponential. That form is stable at any dt and stays correct past prompt critical, which the shutdown-rod warning allows. β = 0.006502 and Λ = 2.0e-5 s (INHERITED, `pwr2_kinetics.js:151,155`). The group constant λ = 0.0767 s⁻¹ is the 13.04 s mean delay of the six-group set (INHERITED, same block). A source term of 1.0988e-6 of rated per second keeps a shut-down core countable (INHERITED, `:436`).
2. **Reactivity**, the sum of five terms:
   - Rods: an S-curve in position, with a control-bank worth of 4,068 pcm over 627 steps (INHERITED, `:316,335`); the curve shape is PROPOSED.
   - Boron: −10 pcm/ppm (MEASURED: −6,134 pcm at 613 ppm).
   - Doppler: −2.5 pcm/K, which is −1.39 pcm/°F (INHERITED, `:373`).
   - Moderator: PWR2's own form, −31.43 pcm/°F × (1 − B/986 ppm), scaled by the water's density slope (INHERITED, `:196-197,617`).
   - Xenon: −2,500 pcm × x (INHERITED, `:397`).
3. **Fuel temperature T_f.** It relaxes toward T_avg + 398 °C × n, with τ = 3.26 s (INHERITED, `pwr2_reactor.js:18`). At full power it reads 1,297 °F (702.6 °C) (MEASURED).
4. **Coolant temperature T_avg.** One lumped energy balance: M·c_p·dT_avg/dt = Q_core − Q_SG. M is 38,360 lbm (17,398 kg), from the 858.1 ft³ (24.30 m³) loop at 716 kg/m³ (INHERITED volume, `pwr2_geometry.js:70`). The SG duty is Q_SG = UA·(T_avg − T_sat(P_s)) × flow^0.3, with UA = 5.14 MW/°F (9.26 MW/K), derived from the MEASURED 300 MWt across 58.3 °F (32.4 °C); the flow exponent is PROPOSED. T_hot and T_cold are T_avg ± Q_core/(2·ṁ·c_p), which gives the ΔT that over-temperature and over-power ΔT read.
5. **Steam pressure P_s.** The SG is a saturated pool. Its temperature moves with Q_SG − ṁ_steam·h_fg − ṁ_feed·(h_f − h_feed), and P_s = P_sat(T_SG). It starts at 825 psia (5.69 MPa) (MEASURED). Feed enthalpy is 962 kJ/kg (INHERITED, `pwr2_sg.js:48`).
6. **SG mass M_SG and hotwell mass M_hw.** dM_SG/dt = feed − turbine − dump − SG-safety flow. The hotwell takes back whatever the SG loses, so the secondary is closed. The SG holds 28,190 lbm (12,785 kg) (INHERITED, `pwr2_sg.js:46`).
7. **Turbine and dump.** Turbine flow = governor position g × 1.34 Mlb/hr (169 kg/s) × P_s/P_s,rated (INHERITED flow, `pwr2_turbine.js:122`). g lags the LOAD slider by 2 s (PROPOSED). Electric output is steam flow × 100 MWe. The dump runs in steam-pressure mode with a proportional band: it opens from 1,020 psia (7.03 MPa) to fully open 50 psi above (setpoint INHERITED, `pwr2_sg.js:49`; band PROPOSED). Its capacity is 100 % of rated steam flow (ruled 2026-12-16).
8. **Feed.** MANUAL follows the slider. AUTO matches steam flow plus a slow trim toward the level program (PROPOSED; see Q6).
9. **Pressurizer pressure P.** dP/dt = K_s·(insurge flow)/V_steam + K_h·(heater power − spray condensing − losses). Insurge = 1.45 ft³/°F (0.0737 m³/K) × dT_avg/dt (derived from water properties). Heaters are 36.4 + 121.4 kW and spray is 27,400 lb/hr (3.45 kg/s) (INHERITED, `pwr2_pressurizer.js:185-186,247`). Losses are 16.6 kW, the heater power that holds full power steady (MEASURED). K_s and K_h are fitted to the MEASURED rows below (PROPOSED). Relief:
   - The PORV opens at 2,335 psia (setpoint + 100 psi, INHERITED `:313`) and the safeties at 2,500 psia (17.24 MPa) (INHERITED `:1189`).
   - Primary relief removes mass, the one way M changes. The ruling of 2026-12-16 says primary relief loses inventory, and nothing puts the mass back except TRY AGAIN or a reset.
   - The SG safeties lift at 1,085 psig (INHERITED, `pwr2_relief.js:118`) and return their water to the hotwell.
10. **Pressurizer level.** Level = (liquid volume of mass M at T_avg − loop volume) ÷ 147.5 ft³ (4.176 m³) (pressurizer volume INHERITED, `pwr2_pressurizer.js:126`). That works out to 0.98 %/°F (1.76 %/K) from water properties. PWR2 MEASURES 0.78–1.06 %/°F (1.4–1.9 %/K) across the load cut, rod and trip rows.
11. **SG level with shrink and swell, in the plant.** Indicated level = collapsed level from M_SG + k_v·V_void. V_void lags Q_SG/P_s with τ = 5 s (INHERITED from PWR2's swell lag, #872, UNVERIFIED there). k_v is set so full-power void is worth about 25 % of narrow range, the PWR2 MEASURED gauge drop 10 s after a trip. A trip or load cut collapses the void and the level dips. A load rise swells it. Note: PWR2 models the same effect in its instrument layer (`pwr2_sg.js:23-26`); here it is plant physics, as proposed.
12. **Iodine i and xenon x**, normalised to full-power equilibrium, every rate × 60:
    - i′ = λ_I′(n − i)
    - x′ = (λ_X′ + σφ′)(0.953·i + 0.047·n) − (λ_X′ + σφ′·n)·x

    λ_I, λ_X, σφ and the fission yields are INHERITED (`pwr2_kinetics.js:173-185`). The board shows xenon by its effect (ruled 2026-12-17, §9 item 7): the engine publishes xenon pcm (−2,500·x), its rate, the differential rod worth at the current position (pcm/step), the boron worth (pcm/ppm) and a closed-form forecast of xenon pcm over the next 10 minutes at constant power.
13. **Decay heat.** Four groups (INHERITED, `pwr2_kinetics.js:165-167`, summing to 6.25 %). Core heat = (1 − 0.0625)·n + ΣD_k. Groups with τ over 5 minutes run × 60.
14. **Loop flow W.** Pump coastdown W = 1/(1 + t/14 s), fitted to the MEASURED 86 / 58 / 41 % at 2 / 10 / 20 s. The natural-circulation floor is 0.233·(Q/Q_rated)^⅓: the shape is sourced (CLAUDE.md); the scale is fitted to the MEASURED 20.7 % flow at about 70 % heat and is not a real-plant figure.
15. **Actuators:** control and shutdown rod positions, boron (relaxes to its target at the arcade-drive rate), and the heater, spray and feed demands.

## 3. Time compression

| Process | Factor |
|---|---|
| Iodine, xenon, decay-heat groups 2–4 | × 60 |
| Kinetics, fuel, coolant and SG heat, pressurizer, swell, coastdown, protection delays | × 1 |
| Boron | the existing arcade drive, unchanged |

What the player sees:

- After a trip, xenon peaks at **8.5 min** (PWR2 MEASURED 189.5 % at 8.48 h).
- After a cut from 100 to 80 MWe, xenon peaks at **4.6 min**, adding −232 pcm (PWR2 MEASURED 109.4 % at 4.61 h).
- After a trip, decay heat falls below about 1 % within minutes.
- A load cut still settles in real time: power about 20 s, T_avg peak about 20 s, pressurizer level peak about 40 s (MEASURED). The new effect is that xenon visibly drags T_avg within the same five minutes.

## 4. Trip limits (would_trip only; nothing trips automatically)

The engine evaluates these on its *instruments* (Hard Rule 1, instruments vs truth), each after its own delay:

| Function | Setpoint | Delay |
|---|---|---|
| High pressurizer pressure | 2,350 psia (16.20 MPa) | 2.0 s |
| Low pressurizer pressure, above P-7 (8 %) | 1,775 psia (12.24 MPa) | 2.0 s |
| High flux | 115 % | 0.5 s |
| Low flow, above P-7 | 87 % | 1.0 s |
| High pressurizer level, above P-7 | 87 % | 2.0 s |
| Low-low SG level | 17 % narrow range | 2.0 s |
| Over-temperature ΔT | k1 1.30, k2 0.00093/psi, k3 0.0185/°F, 580.1 °F, 2,250 psia | 2.0 s |
| Over-power ΔT | k4 1.15 | 2.0 s |
| Safety injection on low pressurizer pressure | 1,715 psia (11.82 MPa) | 2.0 s |
| Safety injection on low steam pressure | 327.7 psia (2.26 MPa), lead/lag 12/2 s | 2.0 s |

All setpoints and delays are INHERITED from `pwr2_protection.js:130-186,268,311-317,575-590`. The list clears, and the button returns to green, the moment none stands (ruled 2026-12-17). The source-, intermediate- and low-range flux trips are left out because they are blocked at power on the Simplified profile. High-high SG level is left out because it trips the turbine, not the reactor; PWR2's list excludes it too.

## 5. What it leaves out, and why

Left out:

- **The chemical and volume control system (CVCS):** charging, letdown, seal injection and AUTO-FILL. Fixed mass is the point.
- **Boron mixing and dilution timing.**
- **Condenser vacuum and circulating water.**
- **SG tubes**, so there is no tube rupture.
- **Breaks and LOCAs, ECCS, auxiliary feedwater (AFW), the accumulators, containment, RHR, and every failure.**

The player cannot start up from cold, cool down, use AFW, lose vacuum, rupture a tube, or inject a failure. A PORV lift costs inventory until TRY AGAIN. Core damage is an open question (Q1).

## 6. Integration

**Engine surface.** The engine implements the `pwr2_shell.js` surface: `step(dt)`, `getTrueState`, `getInstruments` plus an `instruments.reading` member, `getControlState`, `getProtectionConfig`, `getTripBlocks`, `getTripCause`, `getActiveFailures` (empty), `getFailureArming`, `getStartupLineup`, `applyCommand`, `reset`, `saveState` and `loadState`, with `warpStepLimit` returning null.

- **Protection config.** It uses PWR2's pattern: the pwr alarm table, with trips, actuations and automation emptied.
- **Trip blocks.** `getTripBlocks` returns `would_trip`, `trip_setpoints` and `trip_blocks`.
- **Instruments.** A small instrument layer of its own (lag plus seeded noise) publishes the instrument names the Simplified board and the alarm rows read. Anything not modelled is absent, never faked.
- **Commands.** It accepts the commands the board sends today: `rod_start`, `rod_stop`, `rod_nudge`, boron `set_auto_setpoint`, `set_feed_coupled`, `set_feedwater_flow`, `set_heater`, `set_spray`, `set_load_target`, `set_rcp`, `scram` and `reset_rps`. Everything else is refused out loud.
- **New fields.** It adds a heat split (core, SG, turbine, dump, relief) for WHERE THE HEAT GOES; each new field gets its line in CONTEXT.md §6.3.

**Plant id and saves.** It runs as a new plant id, `pwr_arcade`, with save schema `arcade-1.0`; Simplified `pwr2-1.0` saves are refused. Save, run N steps, load, run N steps must match bit for bit. Rewind and TRY AGAIN ride on that save as they do now.

**Cost.** Fixed internal dt is 0.05 s (PROPOSED).

| | Rate |
|---|---|
| Target, engine-direct | ≥ 1,000,000 steps/s |
| PWR2 today (MEASURED) | 26,437 steps/s at dt 0.02 s |
| Toy 20-state step (MEASURED) | 34 million steps/s |

The 1,000,000 target is at least 40× PWR2. Honest limit: the service and board run at 510 ticks/s on PWR2 today (MEASURED), and that overhead will dominate. The board gets simpler, not visibly faster. The save target is under 4 KB, against PWR2's 27,302 bytes (MEASURED).

## 7. The direction-parity gate

Both engines run each action from full power. The gate asserts the first-move sign and the stated order; magnitudes are free. "First move" means the first sample past 1 % of that quantity's own 300 s extreme. The PWR2 column is MEASURED.

| # | Action | Watched | Expected on both | PWR2 measured |
|---|---|---|---|---|
| 1 | Load 100→50 MWe, rods held (Tier A coupling A1) | P_s, T_cold, power | P_s ↑, then T_cold ↑, then power ↓ | +45.7 psi, +0.45 °F, −0.8 % at 2 s; power −25.4 % at 20 s |
| 2 | Same (A3) | pressurizer pressure | ↑ while T_avg rises | +103 psi peak at 10 s |
| 3 | Same (A4) | pressurizer level; primary mass | level ↑, mass unchanged | +14.1 points at 40 s |
| 4 | Same (A9) | indicated SG level | ↓ first | 64.3 → 48.3 % at 14 s |
| 5 | Load 100→0 MWe | dump; P_s | dump opens; P_s held near 1,020 psia | dump 47.6 % at 10 s |
| 6 | Feed 80 % manual (A5) | SG level, T_avg, power | level ↓, then T_avg ↑, power ↓; low-low SG level listed | −30.7 points, +1.3 °F at 120 s; listed by 300 s |
| 7 | Feed 120 % manual | SG level, T_avg, power | level ↑, T_avg ↓, power ↑ | +30.7 points, −1.2 °F, +2.6 % at 120 s |
| 8 | Rods out 10 steps (A8) | power, T_avg | power peaks before T_avg; power returns | +5.1 % at 5 s, +0.0 % at 120 s; T_avg +2.3 °F |
| 9 | Rods in 10 steps | power, T_avg | mirror of row 8 | −5.2 % at 5 s; −2.4 °F |
| 10 | Boron +50 ppm (A8) | power, T_avg | ↓, slower than row 9 (time to −2 %) | −2.8 % at 10 s; −25.5 °F at 120 s |
| 11 | Load 100→80 MWe, wait (A7) | xenon %, xenon pcm | ↑, peak, ↓; peak time ≈ PWR2 ÷ 60 ± 15 % | 109.4 % at 4.61 h |
| 12 | Trip (A6) | core heat, T_hot, pressurizer level, pressure, indicated SG level | heat ↓ to decay (not 0); level ↓; pressure ↓; SG level ↓ first; xenon peak ≈ ÷ 60 | −87.8 % at 2 s; −23.1 points; −140 psi; 63.7 → 38.2 % at 10 s; 189.5 % at 8.48 h |
| 13 | RCPs off | flow, T_hot, T_cold, would_trip | flow ↓ to a floor > 0; T_hot ↑, T_cold ↓; low flow, then over-temperature ΔT | −14 % at 2 s, floor 20.7 %; low flow at 5 s, ΔT trips by 20 s |
| 14 | Heaters 100 % | pressure | ↑ | +30 psi at 300 s |
| 15 | Spray 100 % | pressure; would_trip | ↓; low pressurizer pressure listed | −26 psi at 10 s, −494 psi at 300 s |
| 16 | Row 15, then spray 0 and heaters 100 % | would_trip | list empties once back inside | not measured |

Coupling A2 (the rod controller holds T_avg) has no row: the Simplified board has no automatic rods. Each row ships with an injection proof: break its coupling in the arcade engine and the row must go red.

## 8. Build plan

| Phase | Scope | Acceptance |
|---|---|---|
| P0 | The parity harness, PWR2 half | Reproduces the MEASURED column |
| P1 | Core, feedback, T_avg, SG, turbine, dump, feed | Full power drifts < 0.1 % and < 0.1 °F in 10 min untouched; rows 1, 5–10 pass; ≥ 1 M steps/s |
| P2 | Pressurizer, expansion level, relief, swell, coastdown, natural circulation | Rows 2–4, 13–15 pass |
| P3 | Xenon, decay heat, trip and reset, would_trip | Rows 11, 12, 16 pass; post-trip xenon peak 8.5 min ± 10 % |
| P4 | Shell, instruments, saves, rewind, TRY AGAIN, `pwr_arcade` id | `run_contract`, `run_m7`, `verify_simple_board_ui` green; bit-exact round trip; new `run_arcade_parity` with its BASELINES entry |
| P5 | Board switch, damage path if kept, critic loop, owner playtest | Critic PASS; his playtest |

## 9. Decisions — ruled 2026-12-17

The owner answered the six questions below "As recommended" on 2026-12-17. They are binding for this engine; the original question text follows each ruling for the record.

1. **Meltdown — ruled 2026-12-17: keep a minimal path, built in P5, not now.** No trip on a loss of feed, the PORV vents mass, the core uncovers, clad heats, damage, melt: about three states. *(Asked: your 2026-12-16 ruling includes meltdown, and this design leaves damage out.)*
2. **Hotwell — ruled 2026-12-17: a one-state mass ledger** closing the secondary, with no vacuum. *(Asked: you ruled one modelled on both plants.)*
3. **Xenon compression — ruled 2026-12-17: 60× on slow processes; the xenon peak after a trip sits at about 8.5 min** (PWR2's 8.48 h ÷ 60). *(Asked: 8.5 min, not ~7; 72× would give 7.1 min.)*
4. **Coolant heat-up — ruled 2026-12-17: not compressed.** Settle times stay real and trip margins stay honest; one constant if it feels slow.
5. **Feed AUTO — ruled 2026-12-17: steam-flow matching plus a slow trim toward the level program**, so AUTO is hands-off. *(Asked: pure steam-matching lets level drift.)*
6. **PWR2's Simplified profile — ruled 2026-12-17: it stays** until P5 and the owner's playtest, then retires on his word.
7. **Xenon shown by its effect, both plants — ruled 2026-12-17.** Lead with the rod-step equivalent ("holding back N rod steps"), then the rate and a forecast to the peak; pcm and boron-equivalent ppm in the Industry register. The engine publishes what that needs: xenon pcm, d(pcm)/dt, differential rod worth at the current position (pcm/step), boron worth (pcm/ppm), and a forecast of xenon pcm over the next ~10 plant-minutes (60× compressed).
8. **No boron on the arcade plant — ruled 2026-12-17:** "Let's drop boron from the arcade plant." Boron is a fixed constant (419.011 ppm, DERIVED to hold PWR2's full-power reactivity budget) shown read-only on the reactivity card; the boron command is refused. The plant runs at power with the control bank parked mid-travel, 314 steps (2,029.6 pcm out, 2,038.4 pcm in). DECLARED DEPARTURE: a real PWR runs near all-rods-out on boron; the full PWR keeps boron. Consequences, MEASURED: the moderator coefficient at full power strengthens from −16.50 to −25.10 pcm/°F (the boron factor 1 − B/986 rises); differential rod worth at the operating point rises from 4.20 to 8.82 pcm/step; parity row 10 runs on PWR2 only.
9. **Faster arcade rods — ruled 2026-12-17:** "Keep speed for standard plant. Give arcade faster rods." The arcade control bank strokes its full 627 steps in 25 s (25.08 steps/s, PROPOSED; was 2.4 steps/s, a 261 s stroke). Still rate-limited, so a withdrawal ramps. The full PWR keeps its sourced 72 steps/min. DECLARED DEPARTURE: no real rod drive runs this fast. MEASURED: a full-speed withdrawal from mid-bank lists high flux at 1.0 s (136 %), overpower ΔT at 3.6 s, overtemperature ΔT at 3.8 s; power peaks at 213 % at 7.6 s with nothing tripping automatically, as the Simplified plant is designed.
10. **MTC stays at −25.10 pcm/°F — coordinator call 2026-12-17, not an owner ruling.** The physical consequence of item 8: with boron fixed at 419.011 ppm the boron factor gives −25.10 pcm/°F (−45.18 pcm/°C) at full power, against PWR2's −16.50. Kept rather than re-tuned to PWR2's figure, because the coefficient follows from the ruled boron. The relief-taper plateau (critic S1, 47f530f4) is accepted until P5, the minimal meltdown path, replaces it.
11. **P4 delivery (2026-12-17).** Service plant_id `pwr_arcade` (`engines/pwr_arcade/pwr_arcade_shell.js`, schema `pwr_arcade-1.0`); its own flag `pwr_arcade` (preview), not `simple_pwr`, because that card opens the PWR2 Simplified profile that item 6 keeps; mounted on `test_pwr_arcade.html` (NOT_PUBLISHED) until the board build. Gate: `test/run_arcade_shell.js`. There is no `run_m7` in this tree; save and rewind are gated there and in `run_m5`. The `verify_simple_board_ui` row in the P4 table belongs to the board build.
12. **P5 delivery — the minimal meltdown path (2026-12-17; ruled item 1).** Replaces the S1 relief taper. Once the pressurizer is empty, relief keeps venting and the loop voids; the steam sits on the hot-side water, so pressure is Psat(Thot) both ways. A saturated primary venting steam loses mRel·hfg, and a two-phase loop boils off any surplus past Tsat at the safety lift. Voids fill the volume above the core first (SG tubes drain first and stop moving heat), then uncover the core (fractions DERIVED from pwr2_geometry.js). An uncovered core has no moderator (subcritical). Its hot spot heats with the core's power density against a weak steam conductance (PROPOSED 1.0 kW/K), plus Zr–steam heat (Baker-Just, INHERITED pwr2_damage.js). Damage latches at 2,200 °F (10 CFR 50.46) and melt at 5,120 °F (UO2, GEND-061), both INHERITED; TRY AGAIN restores. DECLARED SIMPLIFICATIONS: phases separate even with pumps running; there is no reflux condensation in drained SG tubes; there is one lumped hot spot with no axial shape; a melted core is held at the melt temperature; the last 2 % of inventory is not tracked. MEASURED times are in `test/run_arcade_engine.js` (P5 rows).
13. **P5 critic round 1 — core boiling; the meltdown routes no longer reach melt (2026-12-17, MEASURED, OPEN).** H1: a pump trip with no scram rose to 120.6 % and 3,196 psia (22.04 MPa) because the saturation floor read an unboiled Thot (717 °F, past critical) and charged vent latent heat to the loop while the pressurizer still held water. Now an outlet past Tsat(P) boils: exit quality from the excess enthalpy, a core-average void (half the exit void, no slip, lagged by tau_void_s 5 s) that takes moderator and displaces water; Thot reads saturation; with water in the pressurizer the floor reads that saturated outlet; the floor is capped at the safety lift + 3 % (2,576 psia, 17.76 MPa); vent heat only once the pressurizer is empty; a solid pressurizer that contracts flashes (pressure follows Psat of its water). Pump trip, no scram: 79.8 % and 2,241 psia at 30 s, 63.5 % and 2,165 psia at 60 s, no PORV, flow 20–21 % (PWR2 Simplified: 69.7 %/2,216, 59.1 %/2,090, flow 20.7 %). CONSEQUENCE: the unphysical venting was what drove all three P5 routes to melt. Now (a) feed 0 settles on void feedback with a slow PORV leak (93 % inventory at 2 h); (b) rods to the top holds about 130 % at 2,290 psia with the pressurizer solid; (c) holds about 78 %. None reaches uncovery in its window: the meltdown path is built but no longer reachable by these routes. **M1 (time):** every P5 time is PLANT seconds and the service runs at real time; heat-up is not compressed, and decay heat is (×60), which lengthens a boil-off. The times in item 12's commit (cc098a1f), quoted "at 60×", were wrong by 60×: (b) uncovery 3.5 min and damage 12 min of real time; (a) damage 91 min — before this fix.
14. **P5 critic round 2 — the energy sink closed; route (a) melts again (2026-12-17, MEASURED).** R1: item 13's boiling left the boiled energy in the lumped liquid — feed 0 heated Tavg to 905 °F (485 °C) at 2 h at 2,330 psia with the pressurizer full and nothing boiled off (1,134 °F at decay heat 1×). Now (i) with water in the pressurizer the saturation floor is the BULK water's, Psat(Tavg) (reading the capped outlet made the floor follow pressure down: 15.83 → 8.07 MPa in 0.2 s); (ii) above Tsat(P) the surplus boils at any pressurizer level into a steam inventory in the pressurizer's steam space, which raises pressure until the PORV or safeties vent it, steam first, carrying its latent heat; subcooled water condenses it back. Gate: on (a), (b), (c) and (a) tripped, Tavg ≤ Tsat(P) + 1 °F and the energy ledger closes within 1 % (MEASURED 0.000 %). R2: once the outlet boils, Tcold ≥ 2·Tavg − Tsat and ≥ T_SG + 1 °C (sg_min_approach_c, PROPOSED); pump trip Tcold − T_SG minimum +1.8 °F (was −35 °F). R3, DECLARED: **no DNB or overpower fuel damage is modelled — damage comes only from uncovery.** Rods to the top holds about 125–131 % at 1,770–2,310 psia, closing through the SG and dumps, and never damages the core; a real core would be at risk of DNB. Routes at decay heat 60× (plant seconds = real seconds): (a) feed 0, no trip — pressurizer empty 379 s, uncovery 3,785 s (63 min), damage 5,297 s (88 min), melt 5,361 s (89 min); (a) tripped — no uncovery in 2 h; (b) and (c) — no melt (boiling and void feedback hold them; see R3). **Decay-heat compression is one constant, `decay_slow_factor` (60), PENDING OWNER**; with 1× (scratch, before R1's final form) (a) melted at 30 min untripped and 76 min tripped. Q_rated 300 MWt equals PWR2's ruled thermal rating (pwr2_turbine.js:78), so boil-off times scale with PWR2's decay power; the primary mass (17,403 kg) was not compared with PWR2's.
15. **Option 1 (a stuck-open PORV with no trip) — NOT BUILT; prerequisites.** Measured as the engine stands: the PORV vents a fixed 22.6 kg/s whatever the pressure (still 22.6 kg/s at 252 psia) and drains the loop to its 2 % floor in under 15 min, trip or no trip, then goes non-finite. Before it can be a scenario it needs (1) a pressure-dependent (choked) PORV flow, (2) a NaN guard at the inventory floor, (3) makeup / safety injection so a trip can save the core.
16. **P5 review round 3 follow-ups (2026-12-17, MEASURED).** (i) Primary latent heat has its own fit, hfgPri, 280–373.9 °C (ln hfg cubic in ln(373.946 − T), against pwr2_water.h_fg_T): max error 0.30 %, against the secondary fit's +6.9 % at 347 °C, +12.8 % at 355 °C, +33.5 % at 365 °C. It is used in boil-off, vent heat, condensation, core-boiling quality and pressurizer flashing. Route (a) at 60×: pressurizer empty 380 s (was 379), uncovery 3,762 s (3,785), damage 5,252 s (5,297), melt 5,317 s (5,361). (ii) Recovery window on (a): feed restored plus a trip at 30 min gives no damage (loop void 26.9 %, inventory 53.1 %); feed plus a trip at 50 min gives damage at 6,203 s, because the SG tubes are dry (loop void 44.4 %, past 36.5 %; no reflux is modelled). The late ride is tripped so that only the dry tubes decide it. Untripped, cold feed into wet tubes re-criticalises the core (143 % power at 40 min, with the dry-tube cut-off removed). (iii) The SG level reads within its 0–100 % narrow-range span, truth and gauge. Before, a dry SG read −60 % and an overfed one 11,459 %. (iv) DECLARED: **the Tcold floor (item 14, R2) is display-only.** It moves the Tcold reading, the gauge and the ΔT protection that reads it; SG duty is still UA·(Tavg − T_SG) and is unchanged. (v) Decay heat 1× (`decay_slow_factor` 1, measured on 6a5c7e57, not committed): (a) no trip — pressurizer empty 301 s, uncovery 1,352 s, damage 1,686 s, melt 1,721 s; (a) tripped at 38 s with feed 0 — empty 2,164 s, uncovery 3,827 s, damage 4,258 s, melt 4,297 s; (a) tripped with automatic feed back at 30 min — no uncovery in 3 h (inventory 95.1 %). Decay heat at 5 / 30 / 60 min: 3.07 / 1.72 / 1.45 % at 1× (tripped) against 1.04 / 0.63 / 0.46 % at 60×. (b) and (c) unchanged in outcome. Parity 154/154 at 1×.
