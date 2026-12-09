# Mode 5, Cold Shutdown to Mode 3, Hot Standby

**Walkthrough id: `pwr_heatup`  ·  16 steps**

> Edit this freely — it is the step text, and it is what the sim is brought down to.
>
> **The format** (OWNER RULING, 2026-09-24: "I like putting the why where you put it. i choose
> a."; the shape is `Blueprint/CHECKLIST_WRITING_GUIDE.md` §16, modelled on
> `02_mode3_to_mode1.md` steps 1–3). Line one of a step is WHAT the step accomplishes, never how.
> Directly under it, one italic line says WHY. Each lettered substep is HOW: it opens with a verb,
> and it is its own check-off, drawn `()`. **Suggested time warp** appears once per step, or under
> a substep only when the substeps differ. A Note follows the warp it belongs to. Background closes
> the step. Agent notes go at the END of the file, never between the steps.

---

1. Start the reactor coolant pumps.

*With the reactor kept shut down, the pumps are what heat the plant.*

()1a. Check AVG COOLANT TEMPERATURE reads below 200 °F.

()1b. Check PRIMARY PRESSURE reads below 725 psi.

()1c. Check OFF is lit on the RCP FLOW card.

()1d. Check CONTROL ROD POSITION and SHUTDOWN ROD POSITION both read 0 of 627.

()1e. Press ON beside the reactor coolant pump, above RCP FLOW, and check RCP FLOW reads above 90 %.

Suggested time warp: 1×.

Note: Only if PRIMARY PRESSURE reads under about 25 psi here, as it can after a cooldown: pump heat carries AVG COOLANT TEMPERATURE to about 205 °F and can bring in the Low Subcooling Margin alarm. Expected: step 8's heaters clear it.

Background

In Cold Shutdown (Mode 5) the water is far below boiling and pressure is low. Residual Heat Removal (RHR) carries the fuel's small leftover heat, and both rod banks are fully in. A shut-down reactor makes almost no heat, but the pumps' work ends up in the water as friction, enough to warm the whole plant. Real crews heat up this way, reactor never critical.

[HIGHLIGHTED: RCP — On (pulsing); RCP ON/OFF, Tavg, Primary Pressure, Residual Heat Removal (RHR), Control Rod Position, Shutdown Rod Position (steady)]



2. Withdraw the shutdown bank all the way out.

*The shutdown bank is the trip reserve: out first, and it stays out.*

()2a. Press FAST on the ROD CONTROL card, then click WITHDRAW under SHUTDOWN once and check SHUTDOWN ROD POSITION starts counting up.

Suggested time warp: 1×.

Note: If SCRAM on the ROD CONTROL card reads SCRAMMED / PRESS TO RESET, press it once; if PRESS TO ARM, leave it. One click runs the bank to 627 of 627 in about 9 plant-minutes; a second click stops it.

()2b. Watch SHUTDOWN ROD POSITION count up to near 627 of 627.

Suggested time warp: 60×.

Background

The shutdown bank never steers the reactor. It stays fully out while the plant runs, so a trip (SCRAM) drops it in and shuts the reactor down hard. The control bank and boron do the steering.

[HIGHLIGHTED: Rod Speed — Fast, Shutdown Bank — Withdraw (pulsing); Shutdown Rod Position (steady)]



3. Confirm the turbine is tripped.

*A tripped turbine takes no steam, so pump heat stays in the plant.*

()3a. Check TRIP is lit on the TURBINE-GENERATOR card.

()3b. Check OUTPUT reads 0 MW. If LOAD reads anything but 0, press UNLOAD.

Suggested time warp: 1×.

Note: TRIP is also a button that trips the turbine; here the turbine is already tripped, so only read the lamp. UNLOAD walks the load to zero; TRIP shuts the steam valves.

Background

The cold plant starts with the turbine tripped. A turbine taking any steam on pump heat would carry away the heat you are building up.

[HIGHLIGHTED: Turbine — Trip, Turbine Load, Generator Output (steady)]



4. Put auxiliary feed in AUTO to hold steam generator level.

*Once the steam generator boils, its level falls; aux feed has to be holding it already.*

()4a. Press AUTO on the AUX FEED WATER card and check the card reads HOLDING: the pump is running and the level hold keeps its valve shut until level falls.

Suggested time warp: 1×.

Background

The steam generator is the boiler. Main feed needs a steam load to run, so the small aux feed pump carries it until about 1 % power. AUTO holds level near 33 %, letting water in only below 38 %.

[HIGHLIGHTED: AFW — Auto (pulsing); AFW, SG Level (steady)]



5. Confirm the steam dump is closed.

*Steam the dump lets out is pump heat leaving the plant.*

()5a. Check the STEAM DUMP card reads CLOSED with CLOSE lit. If AUTO or MAN is lit, press CLOSE.

()5b. Check the % beside the STEAM DUMP valve on the diagram reads 0 %.

Suggested time warp: 1×.

Background

The steam dump sends steam to the condenser. Shut, the steam side bottles up the heat. DUMP SETPOINT already reads 1020 psi but does nothing until AUTO, pressed later once the steam side is hot.

[HIGHLIGHTED: Steam Dump — Close, Steam Dump, Steam Dump Status, Steam Dump Valve, Steam Dump Opening (steady)]



6. Open the letdown orifices before the pressure climb shuts the RHR path.

*Above 600 psi, the orifices are the only way water leaves the loop.*

()6a. Press A+B 7 % on the LETDOWN card and check A+B 7 % is lit.

Suggested time warp: 1×.

Background

Charging always pumps water in, so letdown must always let it out. Letdown now goes through RHR, which shuts itself at 600 psi during the climb. With the orifices shut, the plant would fill solid.

[HIGHLIGHTED: Letdown — A+B 7% (pulsing); Letdown Orifices (CVCS), Letdown Flow (steady)]



7. Put pressurizer spray in service before the heaters start the climb.

*A brake goes in service before the climb it has to stop.*

()7a. Press AUTO under SPRAY on the PRESSURIZER (PZR) card and check AUTO is lit.

Suggested time warp: 1×.

Note: Nothing moves yet: spray opens only above the SET PZR PRESSURE box, and the cold plant starts more than 1300 psi below it.

Background

The pressurizer is half water, half steam and sets loop pressure: heaters boil water to raise it, spray condenses steam to lower it. Spray is the only brake on the climb the next step starts.

[HIGHLIGHTED: Pressurizer Spray — Auto (pulsing); Pressurizer Spray (PZR) (steady)]



8. Raise PRIMARY PRESSURE to the 665 psi accumulator window on the heaters.

*The accumulator valve opens only between 665 and 1615 psi, so pressure comes up first.*

()8a. Press AUTO under HEATER on the PRESSURIZER (PZR) card and check AUTO is lit.

Suggested time warp: 1×.

()8b. Wait while PRIMARY PRESSURE climbs to 665 psi.

Suggested time warp: 600×.

Note: At 665 psi the clock drops to 1× for the next step. Expected alarms: Shutdown Cooling Not In Service near 600 psi; Pressurizer Level Above Program near 700 psi, which clears itself.

Background

SET PZR PRESSURE already reads 1700 psi, its lowest, so the heaters run full until near it. Pressure stops there because above 1972 psi emergency injection re-arms, and with the steam side cold it would fire on a healthy plant.

[HIGHLIGHTED: Pressurizer Heater — Auto (pulsing); Pressurizer Heaters (PZR), Primary Pressure (steady)]



9. Open the accumulator valve while PRIMARY PRESSURE is inside its window.

*Open, the accumulators inject by themselves if loop pressure is lost.*

()9a. Open the accumulator valve while PRIMARY PRESSURE reads 665 to 1615 psi, and check the ACCUMULATORS tile no longer reads ISOLATED.

Suggested time warp: 1×.

Note: The valve symbol sits just above the ACCUMULATORS tile, left of ECCS INJ FLOW. Above 1615 psi it locks; the ACCUMULATORS caution is expected until pressure passes 1000 psi. Missed the window: press OFF under HEATER and MANUAL under SPRAY at 100 %, wait for PRIMARY PRESSURE below 1615 psi, open the valve, then put both back in AUTO.

Background

The accumulators are borated-water tanks pushed by nitrogen at 665 psi. They fire if loop pressure falls below that, so they stay isolated while cold. Above 1615 psi the plant removes the valve's power.

[HIGHLIGHTED: Accumulator valve (pulsing); Accumulators, Primary Pressure (steady)]



10. Heat the plant to 542 °F on pump heat alone.

*Hot Standby needs near-operating temperature; the pumps get there without the reactor.*

()10a. Wait until AVG COOLANT TEMPERATURE reaches 542 °F. Do not move rods or change BORON.

Suggested time warp: 3600×.

Note: Expected near the end: Pressurizer Pressure Very Low and Low (pressure is held near 1700 psi until step 13), and Turbine Trip / Low Steam Demand. At 3600× the tile can run about 10 °F past 542 °F; that is expected.

Background

The pumps do the work: AVG COOLANT TEMPERATURE climbs and REACTOR POWER stays at zero. PRESSURIZER LEVEL rises as the water expands, to about 44 % near 280 °F, then level control lets the extra out and it falls back to about 25 % by 435 °F, its program for a plant this cool. STEAM PRESS climbs toward 1020 psi; the next step hands it to the steam dump.

[HIGHLIGHTED: Tavg, Primary Pressure, SG Pressure (steady)]



11. Confirm letdown now leaves only through the orifices.

*Charging keeps pumping in, so a letdown path not flowing fills the plant solid.*

()11a. Check ISOLATE is lit on the RHR card.

()11b. Check LETDOWN reads above 0 gpm.

Suggested time warp: 1×.

Background

The RHR suction valve shut itself when PRIMARY PRESSURE passed 600 psi, an interlock. Letdown now leaves only through the orifices, about 11 gpm here. Zero means water in and nothing out.

[HIGHLIGHTED: Letdown Orifices (CVCS), Residual Heat Removal (RHR), Letdown Flow (steady)]



12. Hand STEAM PRESS to the steam dump to hold.

*Pump heat has STEAM PRESS at about 1020 psi, or past it with the ATMOS DUMP venting, and something has to hold it.*

()12a. Check DUMP SETPOINT reads 1020 psi. If it does not, set it to 1020 psi.

()12b. Press AUTO on the STEAM DUMP card and check AUTO is lit.

Suggested time warp: 1×.

Background

The plant now makes more heat than it needs, and the dump sends the excess to the condenser. Without it the ATMOS DUMP vents steam to the sky. Real plants hold pressure this way whenever the turbine is off.

[HIGHLIGHTED: Steam Dump — Auto (pulsing); Steam Dump, Steam Dump Status, SG Pressure, Dump Setpoint (steady)]



13. Bring PRIMARY PRESSURE up to normal operating pressure.

*With the steam side hot, passing 1972 psi will not fire emergency injection.*

()13a. Set SET PZR PRESSURE to 2235 psi.

Suggested time warp: 1×.

()13b. Wait for PRIMARY PRESSURE to read above 2200 psi.

Suggested time warp: 600×.

Background

Crossing 1972 psi re-arms emergency injection. It is safe now: STEAM PRESS sits near 1020 psi, far above the 328 psi that would trigger it. That is why this waited for the heatup.

[HIGHLIGHTED: Pressure SP (pulsing); Primary Pressure (steady)]



14. Confirm Hot Standby.

*This catches a pressure that never came up or steam venting to the sky.*

()14a. Check AVG COOLANT TEMPERATURE reads 544 to 549 °F.

()14b. Check PRIMARY PRESSURE reads 2200 to 2270 psi. If it does not, set SET PZR PRESSURE to 2235 psi.

()14c. Check ATMOS DUMP reads 0 %.

()14d. Check STEAM PRESS reads near 1020 psi.

Suggested time warp: 1×.

Background

Hot Standby (Mode 3) is hot and at pressure, reactor shut down. STEAM PRESS near 1020 psi with the ATMOS DUMP shut means the steam dump, not the sky, carries the heat.

[HIGHLIGHTED: Tavg, Primary Pressure, SG Pressure, ADV (steady)]



15. Confirm the reactor stayed shut down.

*The startup that follows assumes a core a long way from critical.*

()15a. Check SOURCE RANGE counts read steady.

()15b. Check STARTUP RATE reads −0.02 to +0.02.

()15c. Check CONTROL ROD POSITION reads 0.

()15d. Check BORON STATUS reads HOLD.

Suggested time warp: 10×.

Note: SOURCE RANGE wanders a little; steady means not climbing, watched for half a plant-minute. STARTUP RATE flickers between about −0.01 and +0.01. A rod out or DILUTING: stop and find what moved.

Background

No gauge reads how shut down a reactor is. The signs are SOURCE RANGE steady at background and STARTUP RATE at zero. With the control bank in and cold boron, the core is far from critical.

[HIGHLIGHTED: Source Range, Startup Rate, Control Rod Position, Boron Status (steady)]



16. Confirm the heatup made no fission power.

*Any power means a chain reaction, not the pumps, did the heating.*

()16a. Check REACTOR POWER reads 0.0 %.

Suggested time warp: 1×.

Note: If not, stop and find what moved: the control bank or BORON.

Background

Zero power is the point of a pump-heat heatup. Power above 0 % means something pulled the control bank or diluted the boron.

[HIGHLIGHTED: Reactor Power, Control Bank, Boron (steady)]



## Notes — agent record, NOT step text

*Moved out of the steps 2026-09-17 (OWNER, 2026-09-17: "the .md files with the text from the
walkthroughs are almost unreadable now with all the notes... keep the text clean so i can easily
edit them."). Nothing here is instruction to a player. Add new notes HERE.*

### Reconcile record — 2026-09-24, wt-heatup: ported to the step format

*(OWNER DIRECTIVE, 2026-09-24: "Adopt the format for the other walkthroughs.")* — given after the
Mode 3 to Mode 1 leg was ported and played through three times. The format and its runtime fields
are the ones `02_mode3_to_mode1.md` records. This file and the `pwr_heatup` block of the PWR2 pool
in `ui/manual_procedures.js` carry the same words.

**Tally.** 17 steps in, 17 out — no split, no fold (no step packs two separate goals). 19 lettered
substeps (3 and 9 split into press + wait), 23 check-off lines.

**What moved, and how.** Each of your step lines was split at its colon or first sentence: where it
already opened with the goal ("Verify the plant is cold and shut down", "Start the reactor coolant
pumps", "Verify Hot Standby", "Verify the reactor stayed shut down") that clause is line one and the
rest is the substep's action. Every step-level Note moved onto the substep it belongs to, unchanged.
Three word changes beyond the split, for your review:
- Step 1a gained "Read … and"; step 4a "Read … and"; step 6a "Read"; step 15a and 16a "Read". Your
  lines were the verification with the verb in the goal half; the action half needed one.
- Step 3's note lost its last sentence, "Watch SHUTDOWN ROD POSITION count up." — it IS 3b's action
  now, word for word.
- Step 4a: "OUTPUT 0 MWe" → "OUTPUT 0 MW". The board prints MW, never MWe — verified and ruled on
  the Mode 3 to Mode 1 leg on 2026-09-24 (its record (e), item 4). The pool's `target` field keeps
  "0 MWe": `run_style`'s bare-megawatt check scans `target` and exempts only the other leg's exact
  phrase, and the card never draws this step's `target` (only an observe step's).

**GOAL LINES — AGENT-DRAFTED FOR OWNER REVIEW** (the ones not taken from your own words):

| step | goal line |
|---|---|
| 3 | Withdraw the shutdown bank all the way out. |
| 5 | Put steam generator level control in AUTO while the plant is quiet. |
| 7 | Open the letdown orifices before the pressure climb shuts the RHR path. |
| 8 | Put pressurizer spray in service before the heaters start the climb. |
| 9 | Raise PRIMARY PRESSURE to the 665 psi accumulator window on the heaters. |
| 10 | Open the accumulator valve while PRIMARY PRESSURE is inside its window. |
| 11 | Heat the plant to 542 °F on pump heat alone. |
| 12 | Confirm letdown now leaves only through the orifices. |
| 13 | Hand STEAM PRESS to the steam dump to hold. |
| 14 | Bring PRIMARY PRESSURE up to normal operating pressure. |
| 17 | Confirm the heatup made no fission power. |

Also agent-drafted: 9b's action "Wait while PRIMARY PRESSURE climbs to 665 psi." (from your
"PRIMARY PRESSURE climbs to 665 psi."), and the check-off wording where the pool had none (steps 1,
2, 3, 4, 5, 6, 10, 11, 13, 14, 16, 17 were graded with no label, so the card printed a generated
done-when): each is the step's own `target` text or the tile it reads.

**GRADING — one row added, everything else carried over unchanged.** Measured on the live checklist,
full stack (M4+M5+M6), `cold_shutdown`, the whole leg driven step by step:

| row | predicate | measured |
|---|---|---|
| 3a (NEW) | SHUTDOWN ROD POSITION above 0 | unmet at step entry on both routes; the authored replay (`rod_nudge`, seed 7) ticks +5 s after the command at bank 6; a player's route (FAST, then one WITHDRAW click 5 s in, `rod_start`, seed 42) ticks +10 s, 5 s after the click, at bank 6. Latches (`>`), never un-ticks, cannot strand: nothing but the bank moving makes it true, and 3b cannot be true before it |
| 3b | SHUTDOWN ROD POSITION 615 or more (INHERITED) | +517 s on the replay (bank 620); +522 s on the player route (bank 620) |
| every other row | INHERITED, predicate and threshold unchanged | the leg completes on both routes: replay 6.35 plant-hours (seed 7), player route 6.37 plant-hours (seed 42) |

The shutdown bank tile reads the same `control_state` rod-group step count the row grades (steps are
integers, so "above 0" is the tile's own "1"). Rows that are met at their step's ENTRY are only the
verification steps' (1, 4, 6, 12, 15, 16, 17), which is what a verification is — they wait for the
player's Continue. No action substep is met on entry.

**SPEED PROVENANCE.** Before this port the whole leg ran on the 30 s rule (`hold / rung ≤ 30 s`,
`ui/app.js`); no step authored a `wait_speed`.

| substep | rung | provenance |
|---|---|---|
| 3b | 60× | CARRIED OVER — the rung the 30 s rule gave the step's `hold: 660` (the bank runs itself; no window to stop in) |
| 9b | 600× | CARRIED OVER — the 30 s rule on `hold: 2700`; the plant's own hold drops the clock to 1× at 665 psi |
| 11a | 3600× | CARRIED OVER — the 30 s rule on `hold: 40000` |
| 14a | 600× | CARRIED OVER — the 30 s rule on `hold: 5400`. One substep, not press-then-wait: SET PZR PRESSURE is a typed box, not a walk, and its value is not a channel the instructor can grade (runtime change) |
| 3a, 9a | 1× | the press; the rule had put 3a at 60× and 9a at 600× from step entry, because the old step was one row |
| everything else | 1× | instant presses and verifications (holds under 180 s, which the rule already played at 1×) |

`tools/glance_rung.js` was not run: every one of these windows is a subcritical plant (REACTOR POWER
0.0 %), where its power-glance yardstick reads zero at every rung and cannot decide anything.

**THE LEG'S STATED TIME WAS WRONG, CORRECTED.** The pool's `purpose` said "About 12 plant-hours";
the leg completes in 6.35 plant-hours on the replay and 6.37 on the player route (table above, both
driven step to step). It now says "About 6½ plant-hours". The 12 matches the retired engine's full settle
(its pool comment: ~12.3 h to 567 °F, INHERITED, not re-measured), which this leg does not wait for — it ends at 542 °F and 2235 psi.

**TESTS MOVED, each adjudicated.** `run_checklist_pwr2` 2j found the HEATER step by a regex on the
step line; the press is now 9a's action, so it reads line + actions (stale fixture). 2ae.1b's pinned
pool count 131 → 132 predicate rows (3a; control-state, so the instrument and sole counts hold). 2ah.5
read the step-level `acc_voided`; step 11's row is now an `accs` row whose void is per-row, so it
reads either (passes on the old shape too). `run_checklist_pwr2` baseline 190 → 191 checks: each
`accs` row is its own replay check.

**NOT CHANGED, flagged:**
- Step 16 still grades NET REACTIVITY below −300 pcm, a diagnostic, not a tile — the 2026-09-15 note
  above records your ask to grade SOURCE RANGE and STARTUP RATE instead. Still open; it needs its own
  measurement.
- Step 11 grades 283 °C (541.4 °F) against a check-off that reads 542 °F — it ticks up to 0.6 °F
  early, lenient and never stranding. Left as is; the tile's rounding was not checked.

---

### Reconcile record — 2026-09-24 (b), rp_start lane: step 16 graded on the board

*OWNER RULING (2026-09-24): selected "Grade board readings" — "Grade SOURCE RANGE and STARTUP RATE
after a measurement pass, so the check-off matches what the step tells them to read." A selection,
not his own words (Hard Rule 11). Changed in this file AND in `ui/manual_procedures.js`'s
`pwr_heatup` pool. Closes the "Step 16 still grades NET REACTIVITY" flag above.*

**Grading.** NET REACTIVITY below −300 pcm (true_state) → two rows on the INSTRUMENTS the tiles draw:
SOURCE RANGE `steady` (1.2 % over a trailing 600 s) and STARTUP RATE −0.025 to +0.025 (every value
the tile's two decimals draw as −0.02 to +0.02). Replay `hold` 0 → 720 s. MEASURED, live runtime,
step 16 held open 60 plant-min: a still plant's SOURCE RANGE wanders ±13 % (147-194 cps at 168
true) and STARTUP RATE −0.013 to +0.012, so the rate row cannot see a slow approach (+0.004 to
+0.009 through a dilution) and the SOURCE RANGE window is the discriminator. Player route (seeds 42,
7) and a replay-dwell route: done at 10.1 min. Approaching critical, never in 60 min: dilution
918 → 719 ppm (seeds 42/7/123; −3400 → −1840 pcm), rods to 210 plus dilution to 600 ppm (−678 pcm
at 60 min). A slow 200-step pull ticks 5.9 min after the rods stop. Injection: the SOURCE RANGE row
removed, or the old −300 pcm row restored, and the dilution case completes in 0.1 min.

**Text changed (the rest as written):**
- 16a note: "The done-when line reads NET REACTIVITY in pcm — … On the board the same fact is SOURCE
  RANGE steady and STARTUP RATE at 0.00." → "SOURCE RANGE wanders by about a tenth either way with
  nothing moving; steady means it is not climbing, and the check-off watches it for ten
  plant-minutes before it ticks. STARTUP RATE on a shut-down core flickers between about −0.01 and
  +0.01. Either one climbing with the rods still means something is adding reactivity: stop and find
  out what moved."
- 16a speed: "1×." → "10×." (a ten-plant-minute window is ten wall-minutes at 1×)
- 16a check-off: "NET REACTIVITY below −300 pcm" → two lines, "SOURCE RANGE steady" and "STARTUP
  RATE −0.02 to +0.02".

**What it no longer grades:** the shutdown MARGIN. A plant stopped subcritical but close to critical
(rods out, boron diluted, then left alone) settles and ticks; the whole-run guard (true reactivity
never above 0) still stands.


### #809 record — 2026-09-27, `exp/809heat` scratch lane (items 6–9 of the rc9 playtest)

- **7** (item 6): one check-off, "A+B 7 % lit", graded on the lamp's own test (`letdown_orifices_ab`, instructor layer: not isolated, A AND B open). The old 7a graded orifice A alone, which the A 3 % button also opens; the `cont` row for B is gone.
- **9b** (item 7): note cut from 110 to 47 words — the start-pressure/climb-time sentence dropped; clock drop and the two expected alarms kept. Measured (typical, rewind_mid_heaters, pressure_sp_high, seed 42): Shutdown Cooling Not In Service at 599 psi, Pressurizer Level Above Program at 700 psi (the old text's "about when the clock drops" was 665), gone by step 12's entry.
- **14** (item 8): two substeps, ordered. 14a grades SET PZR PRESSURE itself (`pressure_setpoint`, 2234.5–2235.5 psi, newly gradeable in CTL_PARAMS); 14b PRIMARY PRESSURE above 2200 psi (was 2175). Measured, typical and `pressure_sp_high` routes, seeds 42/7: ~25 psi per plant-minute through 2200 psi, crossed 21–22 plant-min after the box is set, slowing only above ~2220 psi; step 15 entered at 2227–2293 psi. The typo route now holds at 14a until the box is retyped (route gate: `gap_s` 120 s).
- **16a** (item 9): SOURCE RANGE steady 90 s / 8 % → 30 s / 12 %. Tick 90.4 / 94 / 114 s → 30.2 / 31 / 36 s at 1× / 10× / 60×, zero un-ticks in 30 held plant-minutes (3 seeds × 3 speeds). Gives up fast-climb sensitivity (400-step FAST pull: unmet ~1.5 min vs ~4 min); neither window sees a dilution or a 200-step pull; 16b/16c/16d hold the step in all 23 injected runs.

### Carried over — the previous live file's agent record (verbatim, 2026-09-15 to 2026-09-21)

*Its step numbers are unchanged by the 2026-09-24 port (17 in, 17 out); the step LINES it quotes are the pre-port ones.*

REVISED 2026-09-15 (#653 S-9): `pcm` appears exactly ONCE in both legs — here — on a step graded on a quantity that is not on the board, and the unit was never defined. The done-when LINE itself is rendered by `PRED\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\_DISPLAY` in ui/app.js from `acc.p` and is not authorable from the step, so the note is where the unit gets defined. **The acceptance is deliberately untouched**: your note above it asks for this step to grade on SOURCE RANGE and STARTUP RATE instead, and that is a grading change owing its own measurement — still open.

REFRESHED FROM THE SIM 2026-09-21 — DIRECTION FLIPPED FOR ONE PASS *(OWNER, 2026-09-21: "update
the .md files to what is in the sim for the walkthrough steps")*. Every other reconcile brought the
pool DOWN to this file; this one wrote the file FROM the built pool (`ui/manual_procedures.js`,
`RD.MANUAL_PROCEDURES.pwr2`, id `pwr_heatup`). 17 steps in, 17 out. The file is now in the format
03–06 already carried, which renders exactly: step line, `Control:`/`Target:`, the lettered `accs`
rows, `Note:`, `Background`, `[HIGHLIGHTED: … ]` from `hl` (pulsing) / `hl_watch` (steady). It does
NOT render the panel's done-when (`✓ When …` / `○ When …`), the ⏩ speed hint, or a hand-written
HIGHLIGHT line — none of those three is a field this file can set, and the same renderer reproduces
03, 04, 05 and 06 byte for byte, which is what makes it the format rather than a choice.

**YOUR LINES THAT THE REFRESH REPLACED, so you can re-apply any of them by editing above and asking
for the pool to come back down.** Left of the arrow is what this file said, right is what ships:

* step 1 — "Verify the plant is cold and shut down: … **Reactor Coolant Pump (RCP)** FLOW OFF." → "… **RCP** FLOW OFF."
* step 1 done-when — you struck "(true value)" from "the plant reads Mode 5, Cold Shutdown (true value)". That suffix is `ui/app.js` (two sites, ~4491 and ~4700) and is appended to EVERY true-state acceptance, not just this one; it was not changed.
* step 2 — "Start the **Reactor Coolant Pump (RCP)**: press ON…" → "Start the **reactor coolant pumps**: press ON…"
* step 2 Background — "…warm the whole plant **with the reactor never critical.**" → "…warm the whole plant. **Real crews heat up exactly this way, with the reactor never critical.**"
* step 3 Background — "In a **Pressurized Water Reactor (PWR)**," → "In a **PWR**,"
* step 5 — "Set the **Steam Generator feed system [SG FEED]** to AUTO." → "Set **SG FEED** to AUTO."
* step 5 Background — "The steam generator **(SG)** is the boiler" → "The steam generator is the boiler"
* step 7 Background — "closes itself at 600 psi **on the next step's pressure climb**" → "closes itself at 600 psi **once the heaters start the pressure climb**"; your trailing "[HIGHTLIGHT: …]" line went with it (the pool's own highlights are printed instead).
* step 8, step 9 Backgrounds — your trailing "[HIGHLIGHT: …]" lines, same reason.
* step 9 Background — "an automatic **safety** gate at 1972 psi" → "an automatic gate at 1972 psi"
* step 10 — "Open the **ACCUMULATOR** valve: click the valve symbol **to open it** while…" → "Open the **accumulator** valve: click the valve symbol **inside the pulsing ring** while…"
* step 10 Background — "fire by themselves if loop pressure ever falls below **600 psi**" → "…below **that pressure**". **This one is not just wording:** the sentence before it says the nitrogen is at 665 psi, and 665 is the pressure they fire at. 600 psi is the RHR suction interlock, a different number on a different valve.
* step 12 — "Verify ISOLATE is lit on the **Residual Heat Removal (RHR)** card" → "…on the **RHR** card"
* step 12 Background — "that is an **automatic** interlock" → "that is an interlock"
* step 15 Background — "The control **rod** bank never moved" → "The control bank never moved"; "…says the steam dump is carrying the heat." → "…carrying the heat, **not the sky**."

Your spell-out edits (RCP, PWR, SG, RHR, SG FEED) are the standing "spell out every code" directive
applied to player copy and are the largest single group here. They were never carried into the pool,
so this refresh dropped them; re-applying them is one edit above plus a reconcile, not new work.

---

### Reword record — 2026-09-25, `exp/w6-heatup` scratch lane: the what / why / how format

*OWNER RULING (2026-09-24), selected "Yes, all five" — option text: "Opus agents restyle heatup,
raise, lower, shutdown and cooldown to match, using your Mode 3 → Mode 1 steps 1–3 as the model.
Measured numbers stay; the gates and a layman pass confirm." A selection, not his own words (Hard
Rule 11). The shape is `02_mode3_to_mode1.md` record (h) and `CHECKLIST_WRITING_GUIDE.md` §16.
**Step file only (phase 1):** the `pwr_heatup` pool in `ui/manual_procedures.js` is NOT changed and
still carries the pre-reword text; it comes down in phase 2, once the runtime supports this shape.*

**Tally.** 17 steps in, 17 out (no split, no fold). Lettered substeps 19 → **31**; check-off lines
23 → **31** (one per substep). Every step gained one italic WHY line, all 17 AGENT-DRAFTED for your
review. No Background, highlight line, time-warp rung or Note number changed.

**Step 1's line — OWNER RULING (2026-09-24), selected "Take all defaults".** "Read AVG COOLANT
TEMPERATURE 122 °F, PRIMARY PRESSURE 363 psi, and RCP FLOW OFF" was true only on the preset (the
chain arrives near 197 °F and 14 psi, INHERITED from the ruling's own text, not re-measured here). It
is now 1a "below 200 °F" and 1b "reads low". The old note "Both rod positions read 0 of 627" became
check-off 1d. **Still carrying the preset-only numbers, NOT changed (pool fields, phase 2):** the
leg's `prereq` text and two `precond` labels ("near 122 °F", "near 363 psi"); their predicates are
`tavg_c < 95` (203 °F) and `pressure_mpa < 5` (725 psi), so the grading already admits both routes.

**Lines whose MEANING changed:**
- 1a / 1b — the ruling above (a preset reading became a bound).
- 4b — "If LOAD reads anything but 0, press UNLOAD" moved from the Note into the substep as its
  inline recovery (the §16 rule). The Note keeps the TRIP-ring and UNLOAD-is-not-TRIP sentences.
- 6a — "status reading MANUAL" became part of its own check-off; before, only the dump opening under
  1 % was graded and MANUAL was read but not checked.
- 14a — gained "and wait for PRIMARY PRESSURE to read above 2175 psi", the existing check-off's
  condition written into the line (§16: the line IS the check-off).
- 15a–c — the one "Read … 547 °F, … 2235 psi, CONTROL ROD POSITION still 0" line became three
  check-offs, each a reading the step now claims to check. Before, only "Plant in Mode 3, Hot
  Standby", ATMOS DUMP and STEAM PRESS were graded.

**Wording only, no meaning change:** "Read" / "Verify" → "Check" on every observe substep (1, 4, 6,
12, 15, 16, 17 — the 02 model's verb; "Read" was an agent's word per the 2026-09-24 port record, 12a's
and 17a's "Verify" were yours). Every action substep gained "and check … is lit" / "reads …", the
existing check-off label folded into the line. 3b "Watch … count up" → "Watch … count up to near 627
of 627" (your sentence plus its check-off). 7a / 7b and 12a / 12b split one line with two check-offs
into two letters. 16b's "near 0.00" → "−0.02 to +0.02", the existing check-off's wording. "Read TRIP
lit … and OUTPUT 0 MW" → 4a TRIP + 4b OUTPUT. All 17 first lines are unchanged (the 11 agent-drafted
at the 2026-09-24 port are still up for your review), including "nothing to press" on 4 and 6 (it
names the step's kind, not a button). No first line carried HOW, so none was cut.

**NEW CHECK-OFFS NEEDING AN ACCEPTANCE IN PHASE 2** (substeps with no grading row of their own today):

| substep | should grade | note |
|---|---|---|
| 1a | AVG COOLANT TEMPERATURE below 200 °F (93.3 °C) | the leg's `precond` already grades `tavg_c < 95` (203 °F); grade on the tile's drawn value |
| 1b | PRIMARY PRESSURE "low" | needs a number: must tick at 14 psi (chain) AND 363 psi (preset); the leg's `precond` uses < 725 psi (5 MPa). Measure both routes before choosing |
| 1c | RCP FLOW OFF | pump-flow channel the tile draws |
| 1d | both rod groups at 0 steps | `control_state` step counts |
| 4b | OUTPUT 0 MW | generator output channel |
| 6a | STEAM DUMP in MANUAL, CLOSE lit | `steam_dump_auto` 0; CLOSE may be the same state as 6b's opening, check before adding a row that cannot differ from it |
| 15a | AVG COOLANT TEMPERATURE 547 °F | needs a band; step 11 ends at 542 °F, so measure where the tile sits when step 15 opens on both routes |
| 15b | PRIMARY PRESSURE 2235 psi | needs a band; 14a already grades > 2175 psi |
| 15c | CONTROL ROD POSITION 0 | step count |

**Existing rows left WITHOUT a substep** — step 1's `plant_mode ~ 5` and step 15's `plant_mode ~ 3`
("Plant in Mode 5, Cold Shutdown", "Plant in Mode 3, Hot Standby"). Recommendation for phase 2: retire
both in favour of the tile substeps, as `02` step 17 did ("Step 17's two rows replace the pool's
single `plant_mode ~ 1`"); or keep them as hidden rows. Every other existing row maps one-to-one to a
substep: 2a, 3a, 3b, 4a, 5a, 6b, 7a, 7b, 8a, 9a, 9b, 10a, 11a, 12a, 12b, 13a, 14a, 15d, 15e, 16a,
16b, 17a (22).

**Time warp.** Once per step everywhere except 3 and 9, where the substeps differ (1× / 60×, 1× /
600×), unchanged from the 2026-09-24 port. 16's 10× now sits under both 16a and 16b; only 16a's
ten-minute window needs it.

**NOT verified:** nothing was run against the plant — this is text. The WHY lines make no new
number; 7's "600 psi" and 9's "665 and 1615 psi" are this file's own Background/Note figures, and
14's "without firing the emergency injection" restates 14's Background. No layman pass yet.

---

### Bring-down record — 2026-09-25, `exp/p2-heatup` scratch lane: phase 2, the pool carries this file

*Phase 2 of the reword record above (same OWNER RULING, 2026-09-24, "Yes, all five"). The
`pwr_heatup` block of the PWR2 pool in `ui/manual_procedures.js` now carries this file WORD FOR WORD
— compared by script, paragraph by paragraph, 144 of 144: step line, the italic line (`aim`), every
lettered substep (`accs[].ask`), every time-warp line, every Note, Background (`why`) and the
highlight line. One time warp per step (`wait_speed` + `speed_text: true` on the step); 3 and 9 keep
theirs per substep.*

**Text changed in this file, for your review** (each is ALSO in the pool):
- **1b** "reads low" → "reads below 725 psi". 725 psi is the leg's own entry condition, and it
  ticks at both arrivals (363 psi preset, 14.3 psi after the cooldown).
- **6a** gained "If AUTO is lit, press CLOSE." A plant cooled down by the cooldown walkthrough
  arrives with the dump in AUTO (measured), and with no instruction 6a sat unmet: strand, 30
  plant-min. Same inline-recovery shape as 4b's UNLOAD.
- **15a / 15b** "547 °F" → "544 to 549 °F" and "2235 psi" → "2200 to 2270 psi" — the bands the
  Mode 3 to Mode 1 walkthrough's step 1 checks, the same plant state. Measured at step 15's entry:
  547.3 °F and 2229-2231 psi, riding 2229-2242 psi over the next 10 minutes; "reads 2235" is never
  true for long and "reads 547" (546.5-547.5 on a whole-degree tile) sits 0.2 °F inside its edge.
- **15b** gained "If it does not, set SET PZR PRESSURE to 2235 psi." The route gate's overshoot
  (SET PZR PRESSURE typed as 2306 psi at step 14) stranded here 30 plant-min without it.
- **12's italic line** lost "slowly" (`run_style` W12, vague quantifier, scans the `aim`).
- **17's Background** "0%" → "0 %" (house style; the pool already had the space).

**Grading.** New rows, each on the channel its tile draws, at the floor of the tile's render band:

| row | predicate | preset (live runtime, seed 42) | after the cooldown walkthrough (seed 42) |
|---|---|---|---|
| 1a | `tavg_c < 93.05` (199.5 °F: the whole-degree tile draws 199 or less) | met on entry, 122.0 °F | step 1 skipped, see below |
| 1b | `pressure_mpa < 4.995` (724.5 psi) | met on entry, 362.6 psi | skipped |
| 1c | `rcp_running < 1` — the card's OFF lamp. The RCP FLOW number reads natural circulation, 3.9 %, so it cannot say OFF. New instrument read in `instructor_layer.js` | met on entry | skipped |
| 1d | `control_bank_steps < 1` + `shutdown_bank_steps < 1` (one substep, two check-offs) | met on entry, 0 and 0 | skipped |
| 4b | `mwe_output < 0.5` (the OUTPUT tile draws whole MW) | met on entry, 0 MW | met on entry |
| 6a | `steam_dump_auto < 1` (MANUAL; CLOSE lit is `!auto && demand <= 50`). Not 6b again: in AUTO below setpoint the valve reads 0 % with CLOSE dark | met on entry | unmet on entry; met 0.5 s after CLOSE |
| 15a | `tavg_c ~ 285.83 ± 1.66` (544-549 °F) | met on entry, 547.3 °F | not reached, see below |
| 15b | `pressure_mpa ~ 15.41 ± 0.244` (2200-2270 psi) | met on entry, 2231 psi | not reached |
| 15c | `control_bank_steps < 1` | met on entry | not reached |

Retired: step 1's `plant_mode ~ 5` and step 15's `plant_mode ~ 3`, as `02` step 17 retired its
`plant_mode ~ 1`. Every other row is unchanged; 7b and 12b are now their own lettered substeps
(were `cont` rows). Every new row is on a verify step, so met on entry is correct; the route gate's
provisional rule already treats steps with no command that way.

Injection-proven (each row broken alone, on a mutated pool, the typical route strands instead of completing): 1a, 1b, 1c, 1d (both
rows), 4b, 6a, 15a, 15b, 15c. Recovery policies: removing 6a's CLOSE press from the route re-opens
the strand (`dump_auto_early`, 30 plant-min); before 15b's recovery `pressure_sp_high` stranded.

**THE COOLDOWN-TO-HEATUP SEAM — MEASURED, NOT FIXED HERE.** Run as one plant (cooldown walkthrough,
then this one, seed 42): the cooldown hands over 197.0 °F, 14.3 psi, pumps off — and the shutdown
bank at 627, the steam dump in AUTO, and the DUMP SETPOINT box walked down to the cooldown's last
value. So (1) step 1 is skipped whole by its catch-up (`past`: shutdown bank 98 % or more); (2) step
3 ticks on entry (bank already out), as do 5 and 7 (feed AUTO, orifices in); (3) BEFORE this change
the leg stranded at step 11 for 2000 plant-min at 341.6 °F — the dump in AUTO carried the pump heat
away; 6a's CLOSE now stops that; (4) WITH it, step 13's AUTO press opens the dump to 100 % against
the low DUMP SETPOINT, STEAM PRESS falls from 1022 psi, and safety injection trips the reactor on
low steam pressure during step 14. The route gate's chain starts at this leg's preset, so it sees
none of it. Ruled the same day: see below (13a here; the cooldown's end state is the cooldown leg's).

**Two rulings folded in the same day** (selections from options — option text, not his words,
Hard Rule 11):
- **The seam** — *OWNER RULING (2026-09-25), selected "Both A and B".* A, this leg: step 13 gained **13a "Check DUMP SETPOINT
  reads 1020 psi. If it does not, set it to 1020 psi."**, graded `steam_dump_setpoint ~ 7.0327 ±
  0.0034` MPa (every value the whole-psi box draws as 1020, `pwr_startup` 3b's band); the AUTO press
  is now 13b, and DUMP SETPOINT is ringed steady. B (the cooldown leg ends with the shutdown bank in,
  the dump closed and the box reset) belongs to the cooldown walkthrough.
- **1c** — *OWNER RULING (2026-09-25), selected "Reword":* "Check RCP FLOW reads OFF." → "Check OFF is lit on the RCP FLOW card."

**13a measured** (live runtime, seed 42): preset — met on entry (+0.3 s, box 7.03 MPa, 1019.6 psi),
no action; 13b +5.7 s; the leg completes, 394.3 plant-min. After the cooldown walkthrough — the box
arrives at 0.827 MPa (120 psi); set to 1020 psi, 13a ticks +5.6 s, AUTO +5.7 s, the dump stays shut
(0 %) with STEAM PRESS 1023 psi, step 14 reaches 2217 psi with no trip, step 15 is met on entry, and
the leg completes, 398.9 plant-min. Still on that route until the cooldown's half lands: step 1
skipped and steps 3, 5 and 7 met on entry.

### Cross-leg quality pass — 2026-09-25, workbench-f (pool only; no step text changed)

Steps 3, 9, 11, 14 and 16 now author `wait_hint: false` in the pool (11 had `true`). With a hold of
180 s or more and no `wait_hint: false`, the card printed the app's generated fast-forward line AND
this file's "Suggested time warp" line on the same step, the only leg still doing so; the other
five set it for that reason. The rung is unchanged (it comes from `wait_speed`). `verify_e2e_ui`'s
long-step fixture had been landing on step 3 and drawing its speed-bar rung from the hint (0 rungs
once it went, in that jumped state only; live play grades an active head first). It now picks the
first long step with its own `wait_speed`, step 11 (3600×), and passes.

### "Confirm", not "Verify" — 2026-09-25, workbench-f

*OWNER RULING, 2026-09-25, selected "Take all defaults" (option selection, not verbatim; relayed by the coordinator)*, item 4: end-state goal lines use "Confirm". Steps 1, 4, 6, 15 and 16 now open "Confirm…" (the
other four legs already did). Grading unchanged.

### Layman pass 5 record — 2026-09-25, workbench-g (AGENT-DRAFTED notes; board words)

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-25_LAYMAN_PASS5.md`.
- **3a's note** opens "If SCRAM on the ROD CONTROL card reads PRESS TO RESET, press it once first": a heatup entered with the trip latched cannot move a rod (the cooldown's 16d now resets it; this is for any other way in).
- **9b's note**: the round trip starts near 50 psi or lower (52 psia measured after the cooldown's new step 11), step 9 86.1 plant-min against 49.6 on the fresh plant. **8's note**: "more than 1300 psi below" (1337 fresh, 1687 from a 13 psi start).
- **11a's note**: Pressurizer Pressure Very Low (1800 psi, critical in Mode 3, Hot Standby) and Pressurizer Pressure Low raised at 1726 psia in this step on both chain heatups; the step ends at 1715 psia.
- Board words: 6b (the % beside the STEAM DUMP valve), 7a/7b (A+B 7 % lit), 14 (no "gate"), 15d (ATMOS DUMP reads 0 %).

### 16's replay `hold` re-measured — 2026-09-25, workbench-j (tracked flake, BASELINES `run_checklist_pwr2.js`)

The FIXED REPLAY (`test/procedures_harness.js`) samples the SOURCE RANGE `steady` bag ONCE, at
`hold`'s end; the LIVE checklist runtime re-grades every ~5 s of sim time and never stops trying.
At the old `hold` (720 s) the replay's single sample landed inside a noise excursion on 2 of 11
tested seeds (1.51-2.00 % drift against the 1.2 % tolerance) — a fixture artifact, not a plant
defect. MEASURED on the live runtime (`run_walkthrough_routes --job=pwr_heatup:typical`, 30 noise
seeds): the row ticks on every single seed, no strand. 24 of 30 tick within 8 s of the 600 s window
closing (10.13 plant-min); the rest land at 10.48-11.82 min; the worst, seed 8, at 12.82 min (769 s,
169 s past the window). `hold` raised 720 -> 1200 s, clearing the worst seed measured by 431 s
(56 % margin). No change to `v` (1.2 %) or `window` (600 s) — the tolerance itself was never the
problem, and the approaching-critical cases in the record above (dilution, the slow rod pull) still
never tick early.

**SUPERSEDED by the #807 record below** (merged 2026-09-26, exp/807int + workbench 38b8049a): step 16
no longer carries the 600 s / 1.2 % row — #807 item 5 re-graded it to 90 s / 8 % with 16c/16d reading
the rods and boron, so the replay `hold` is 120 s (1.33x the 90 s window), not 1200.

### #807 record — 2026-09-26, `exp/807a` scratch lane (items 3–6 of the rc6 playtest)

- **Highlights** (item 3): pulse on the button, steady ring on its card — 2 (`RCP — On` in `RCP ON/OFF`), 7 (`Letdown — A+B 7%` in the LETDOWN card), 8 (`Pressurizer Spray — Auto` in SPRAY), 9 (`Pressurizer Heater — Auto` in HEATER); cards added to 3 (SHUTDOWN), 5 (SG FEED), 10 (ACCUMULATORS), 15 (ATMOS DUMP, which 15c reads). Rendered in headless Chromium, every pulse inside its ring.
- **No ring in step text** (item 4): 4 and 6 lose "The ring on … marks the lamp to read"; 10a reads "Open the accumulator valve while …".
- **Step 16 in about a minute and a half** (item 5): SOURCE RANGE steady 90 s / 8 % (was 600 s / 1.2 %; 60 s / 2 % was tried and un-ticked 9-17 times in 30 held plant-minutes at 10x — gauge noise up to 4.5 % — a flashing Continue). A window that short cannot see the approach cases above (a dilution from here ticks it at 1.0–2.3 min at any tolerance down to 0.2 %), so 16c CONTROL ROD POSITION reads 0 (moved from 15) and 16d BORON STATUS reads HOLD carry that claim, both graded `~` so they re-grade. Measured, live route runtime: typical seeds 42/7/123, all four mistake routes and the round-trip heatup (3 seeds) 1.63 plant-min (was 10.1), no flash; held 30 min with nothing moving, zero un-ticks at 1x/10x/60x; a dilution or a 200-step pull started at step 16 never ticks in 30 min.
- **Wording** (item 6): 4 and 6 drop "nothing to press" (both carry an inline press recovery); 7b folded into 7a (it restated it); 2's unmeasured "about half a percent of full power" removed; 3, 9, 14 Background rewritten plainer and in short paragraphs. Numbers NOT re-measured this pass (inherited from the records above): 600 psi RHR isolation, 1972 psi, 328 psi, 1000 psi accumulator caution, 11 gpm, 1300 psi.

### Layman pass 6 — 2026-09-26, workbench-a (AGENT-DRAFTED, not owner-ruled)

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS6.md`. 2a gains a Note for a plant handed over under 25 psi (measured: margin 25.1 °F, Tavg 203 °F by step 8 from a 19 psia seam). 9b's Note: from the cooldown the climb starts near 240 psi and takes about an hour (58 plant-min from 249 psia; 86 from 50; 104 from 19), and forewarns Shutdown Cooling Not In Service (~600 psi). 11's Note forewarns Turbine Trip / Low Steam Demand (raised at ~1313 psia).


### Layman pass 7 record — 2026-09-26, workbench-b (AGENT-DRAFTED: one sentence in 10a's note)

10a names Pressurizer Level Above Program: raised at 696 psia, 212 °F, cleared 108 plant-min later
(preset). Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS7.md`.

### Layman pass 8 record — 2026-09-26, workbench-d (AGENT-DRAFTED: one sentence moved)

Pressurizer Level Above Program moved from 10a's Note to 9b's: both heatups raised it at the end of
step 9, at 665 psi, as the clock dropped to 1× (the chain gate: step 9 done at 691 psia, the alarm
at 696 psia 0.1 plant-min later). Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS8.md`.

### #808 item A — 2026-09-27 (develop-d): step 5 is AUX FEED, not main feed

Mode 3 runs on the motor-driven aux feed pump, main feed secured (OWNER: "Yes", 2026-09-27, on the #808 proposal). AUX FEED WATER AUTO now starts that pump on the 33 % level hold (coordinator's call, 2026-09-27, within the owner's #591 item 2 wording "automatic mode and off"). Source and numbers: `ui/manual_procedures.js` at this step.

### Concise pass — 2026-10-02 (#819)

2026-10-02 (#819): concise pass, owner directive 2026-10-01 ("we dont need to hide the background. we just need to clean up the steps and subtext to be more streamlined and concise."). Words/step 153 -> 115 (2606 -> 1950 over 17 steps; step line through Background, HIGHLIGHTED lines excluded). No predicate, target, band, hold, command, highlight or step/substep count changed; the pool is brought down word for word (script compare). develop text carried in (pool wins): step 2 note "Only if PRIMARY PRESSURE reads under about 25 psi here"; step 4 note "TRIP is also a button"; step 11 Background PRESSURIZER LEVEL to about 44 % near 280 °F, back to about 25 % by 435 °F. Step 13 note removed (draft). Two drafted aim lines (steps 5, 13) said "must", which the style gate bans (W16): now "has to".

### #823 record — 2026-11-02, develop-b: step 1 folded into the pump start (17 → 16 steps)

*OWNER RULING, 2026-11-02, verbatim (agent record): "I think folding step 1 into 2 might be the best option so the player can still see the checks of step 1."*

**Why.** Old step 1, "Confirm the plant is cold and shut down.", asked for nothing: its four rows tick within 3 s of the start and the panel read "Step done — press Continue." 48 of 178 public sessions that started this leg (27 %) never got past it (live telemetry 2026-09-16 → 2026-11-02, `Diagnostic/TUNING_LOG.md` 2026-11-02-develop-a).

**What moved.** Step 1 is the old step 2's goal line, italic line and press, with the old step 1's four checks as its first rows: 1a–1d keep their letters, the press is 1e. Background is the old step 1's paragraph followed by the old step 2's, both the owner's words. The HIGHLIGHTED line is the two steps' rings together. Steps 3–17 are now 2–16. Two in-text references renumbered: the 1e note's "step 9's heaters" → "step 8's", and old 11's note "until step 14" → "until step 13".

**AGENT-DRAFTED:** no new sentence in the step text; the two step numbers above are a renumber. One new card string off the step text: 1c's `overtaken` label, "the pumps were started before OFF was read", which the card draws as "Overtaken: … — not checked on its own." only on the early-press path below.

**Row order (chosen and measured).** Checks first, press last: read top to bottom it says "pumps OFF, then press ON", never the reverse, and the checks are met before anyone reads the card, so the active row is the press. MEASURED, live runtime, preset, seed 42, 1× (0.1 plant-s broadcasts): 1a–1d latch at +0.3 plant-s; Continue lights 11.8 plant-s after the ON press, RCP FLOW 91.5 %; Tavg 122.0 → 122.3 °F inside the step; no row un-ticks. Rows are `<` / `>`, so each latches and pump heat cannot take a tick back.

**1c and the early press.** 1c ("OFF is lit") is the one row the step's own action makes false. Pressed ON at +0.1 plant-s, before the 5-broadcast debounce, 1c never latched and the step stranded 600 plant-s. 1c now carries a row-level `overtaken` (pumps running): on that press it latches flagged at +0.6 s and Continue lights at 11.9 s. A press at +0.3 s or later latches 1c on its own grading.

**Catch-up.** `past` is only "RCP FLOW above 90 %". The old step 1's shutdown-bank and Mode clauses would now skip the pump start.

**Round trip** (the cooldown's plant, `run_walkthrough_routes --leg=chain`, seed 42): enters at 193.7 °F, 252 psia, pumps off, bank in; 1a–1d latch at once, 1e at +0.28 plant-min (91.7 %), Tavg 204.7 °F by the end of step 2. The leg completes, 331.3 plant-min. The 1e note's "under about 25 psi" / "about 205 °F" is INHERITED (layman pass 6, a 19 psia seam); no gate route reaches it.

**Critic round 1 (2026-11-02, develop-b): off-preset starts.** Narrowing `past` stranded two in-place starts that the old confirm step's catch-up had skipped. Both use the manual's 📋 Walkthrough button, which starts the leg on the plant as it stands. MEASURED on the pre-fix pool (`run_walkthrough_routes`, seed 42, ON pressed at +2 s):
- `hot_shutdown` as booted (Mode 4, 250 °F, 364 psia, pumps off): 1a never latched; stranded at step 1 for 30 plant-min.
- Shutdown bank pulled to 627 on the cold plant, pumps off: the shutdown-bank row never latched; stranded for 30 plant-min.

Fix: 1a, 1b and the shutdown-bank row each carry a row-level `overtaken` on their own negation. MEASURED after the fix: step 1 checked off at +21.0 plant-s (hot start) and +20.9 plant-s (bank out). On the preset every row still latches as itself at +0.3 plant-s, with none overtaken.

AGENT-DRAFTED card strings (shown only on those starts): "the plant was already above 200 °F", "PRIMARY PRESSURE was already above 725 psi", "the shutdown bank was already out".

`Manuals/04` §PWR-N01 "works identically from step 2" and "step 5b" use the manual procedure's own step numbers, not the walkthrough's, so they are unchanged.
