/* start_sbloca.js — the "Small-break LOCA" free-play start (owner request 2026-12-14: "Build 1-4 for now.").
 * Not a mission: nothing is graded. Same machinery as start_tmi2.js and start_davis_besse.js
 * (simulation_service.js `_beginStartScript`, `_stepStartScript`, `_checkStartRows`); the Instructor tab draws
 * `list`. Not a historical event: no row claims a plant or a date.
 *
 * THE SHAPE. A loss-of-coolant accident (LOCA) through a small break, worked the way a Westinghouse crew's
 * emergency procedure E-1, "LOSS OF REACTOR OR SECONDARY COOLANT" (title as in the Ginna JPMs, ML102320408), and
 * its post-LOCA cooldown sub-procedure ES-1.2 run it: recognize the break, verify the automatic actions,
 * apply the reactor coolant pump (RCP) trip rule, keep the steam generator (SG) as the heat sink, then cool down
 * through it to bring pressure down. ES-1.2's step text is NOT in the corpus (`find_source.js "ES-1\.2"`: 0 hits,
 * develop's lane only; workbench and backshop absent on this machine), so no row quotes a step number from it.
 *
 * SOURCES (inbox/sources):
 *  - Ginna UFSAR ch15, ML20339A101, section 15.6.4.1.3.4 (small-break LOCA): "The safety injection signal stops
 *    normal feedwater flow by closing the main feedwater isolation valves and initiates emergency feedwater flow by
 *    starting auxiliary feedwater pumps. The secondary flow aids in the reduction of RCS pressure. When the RCS
 *    depressurizes to 714.7 psia, the accumulators begin to inject water into the reactor coolant loops."
 *  - The RCP trip rule, Ginna E-0 step 14 (JPM, ML102320408, OCR): "SI pumps - AT LEAST TWO RUNNING" and "RCS
 *    pressure minus maximum S/G pressure - LESS THAN 210 psi [240 psi adverse CNMT]". NUREG-0737 II.K.3.5
 *    (ML051400209 p. 3-143): "Tripping of the reactor coolant pumps in case of a loss-of-coolant accident (LOCA) is
 *    not an ideal solution ... until a better solution is found, the reactor coolant pumps should be tripped automatically in case of a small-break LOCA." Ours are tripped by hand.
 *  - Cooldown limit, WTSM 5.0 (ML11223A218): "Plant heatup and cooldown (up to 100°F/hour for the RCS ...)". Our
 *    dumps' pressure-mode ramp walks at 60 degF/h (pwr2_dumpctl.js RAMP, ruled 2026-09-28), inside it.
 *  - RHR entry, pwr2_rhr.js (sourced there): suction permissive below 425 psig (WTSM 5.1), entry at "Tavg < 350ºF"
 *    (Ginna TS Bases, ML20339A221). Water boils at 350 degF at 135 psia (134.6), so 135 is the dump setpoint asked.
 *
 * THE BREAK: `large_loca` at 5 % = 0.155 in² (1.0 cm²) of the ruled 3.1 in² (#580). Built at 5 % only: at 10-40 %
 * tripping the RCPs on the rule takes peak cladding from 655 to 1588 degF and worse (#946, inbox/SCEN4_PLAN.md);
 * at 5 % the core stays covered either way. Departures and what the plant cannot reach: DESIGN_COMPANION 8.55.
 *
 * Plant times MEASURED full stack from the press (test/run_start_sbloca.js), seeds 42 and 7, on the route the rows
 * describe: RCP OFF 30 s after the rule is met, steam dump AUTO and 135 typed at 10 min (either order: pwr2_dumpctl walks from the header). TWO high-head SI pumps (#140):
 * re-measured 2026-12-14 after the merge. On two pumps the loop parts from its steam at about 50 min and the cut-back
 * cue (Ginna UFSAR ch15 §15.6.3.3.3.1, tube-rupture case: subcooling above 18 degF, pressurizer level above 10 %; ES-1.2's
 * own numbers UNVERIFIED) comes for about 7 min at 2 h 30 min. The board's ECCS STOP stops both pumps (owner 2026-12-09),
 * so the cut-back is a row the player watches, not a step: pressed at the cue it drains the loop (run_start_sbloca §7). */
;(function (RD) {
  'use strict';
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.small_break_loca = {
    plant_id: 'pwr2',
    /* plant pressure and steam pressure move together once the loop boils, which is the lesson. The chart draws its lanes
     * in its own group order: pressure, subcooling, inventory, then steam pressure (verify_start_sbloca). */
    chart: ['pressure', 'steam_p', 'subcool', 'inventory'],
    setup: [],
    events: [{ at: 5, commands: [{ action: 'inject_failure', failure_id: 'large_loca', severity: 0.05 }] }],
    list: {
      title: 'Small-break LOCA',
      button: 'Start the break',
      show: 'Show the small-break LOCA list',
      parts: [
        { head: 'Recognize the break', rows: [
          // MEASURED 0:01. 0.155 in² = 1.0 cm².
          ['0 s', 'A small pipe breaks in the coolant loop.', 'No alarm names it.',
            { done: { p: 'leak_flow', min: 1e-5 }, hl: ['Reactor Vessel'] }],
          // MEASURED: PRESSURIZER PRESSURE LOW at 0:13; level under 40 % at 0:34 (2,014 psig, 13.99 MPa absolute).
          ['30 s', 'Plant pressure and pressurizer level fall.', 'PRESSURIZER PRESSURE LOW sounds.',
            { done: { p: 'pzr_level_pct', max: 40 }, hl: ['Plant Pressure', 'Pressurizer Level'] }],
          // MEASURED both seeds, containment starting at 0 psig (owner ruling 2026-12-15, #799): the reactor trips at 1:10 on
          // OVERTEMPERATURE DELTA-T (ot_delta_t, 1,866 psig), and SI comes at 1:25 on LOW PRESSURIZER PRESSURE (si_lo_pzr_press); the
          // row ticks at 1:25. From the analysis' 1.0 psig, CONTAINMENT PRESSURE HIGH won both at 1:01. Ginna UFSAR ch15
          // §15.6.4.1.3.4: "Reactor trip occurs when the reactor trip low pressurizer pressure setpoint is reached" — this plant
          // trips 15 s earlier on overtemperature delta-T (a protection function the source's analysis does not credit; UNVERIFIED
          // which would win on the real plant). Ginna's Table 15.6-13: trip 51.0 s, S-signal 58.6 s
          // at 1.5 inch, a larger break than this 0.155 in².
          ['90 s', 'The reactor trips; safety injection starts.', 'Overtemperature delta-T trips it; low pressurizer pressure starts injection.',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true, and: { p: 'scrammed', v: true } }, hl: ['ECCS', 'HPI'] }],
          // MEASURED 1:01. Steam stops at the trip while main feed coasts down over ~90 s: generator inventory +21 %, indicated
          // narrow range past 75 % at 2:46-2:52 (STEAM GENERATOR LEVEL HIGH), 83 % by 5 min. The AFW valve tapers shut across
          // 28-38 % (pwr2_shell AFW_LEVEL_CHANNEL, target 33 %; cut from the row for accessibility), so AFW delivers 0.000 all run.
          // MEASURED 2026-12-15 (critic round 1): the pumps start at 1:02, level shrinks 63 -> 39.3-39.5 % at 1:16-1:19 (seeds 42, 7); from the 0 psig start (2026-12-15) they start at 1:25 and the row ticks at 41.2 / 40.4 %, dip 40.9 / 40.4 %,
          // just above the 28-38 % taper (33 +/- 5 %, WTSM 19.0 step 15), then main feed's coast-down lifts it past 75 %.
          // One lumped steam generator stands for Ginna's two: the row says it in the singular. Owner's run (2026-12-15): 87.1 % narrow range at 2:16 session time.
          // "Overfilled" cut (owner 2026-12-15, note 2): main feed runs on for the sourced 32 s isolation delay after SI (Table 15.0-6).
          ['90 s', 'The AFW (auxiliary feedwater) pumps start.', 'They add no water: level dips to about 40 %, and they feed only below 38 %.',
            { done: { p: 'afw_pump_running', v: true, and: { p: 'sg_level_pct', min: 38 } }, hl: ['AFW', 'SG Level'] }],
          // MEASURED 1:55 (0 psig start; 2:01 before): subcooling 0, the pressurizer empty.
          ['2 min', 'The water boils.', 'SUBCOOLING MARGIN reads 0.',
            { done: { id: 'boil', p: 'subcooling_c', max: 0.27, after: 'si' }, hl: ['Subcooling Margin', 'Pressurizer Level'] }],
          // The rule (Ginna E-0 step 14): met at 1:46 both seeds (0 psig start); the route presses 30 s later and the row ticks
          // at 2:22. MEASURED at 5 %: the core stays covered with the pumps on or off (peak clad 655 degF, the at-power
          // value, both ways). Not without effect: see DESIGN_COMPANION 8.55 and run_start_sbloca section 4. The JPM's "[240 psi adverse
          // CNMT]" variant: containment reads 5.31 psig at the rule (MEASURED, seed 42), but the adverse-containment threshold is not in
          // the corpus (find_source "adverse (CNMT|containment)": 0 hits, workbench/backshop lanes absent), so the row keeps 210, UNVERIFIED.
          ['2 min', 'Press OFF on the RCP (reactor coolant pump) card.', 'Do it once safety injection is running and plant pressure is within 210 psi of steam pressure.',
            { act: true, done: { id: 'off', p: 'pump_running', v: false, after: 'si' }, hl: ['RCP — Off', 'Plant Pressure', 'SG Pressure'], due: false }]] },   // due: false — it waits on a reading (the rule), not the clock (lane/dbfix, 2026-12-15)
        { head: 'Cool down to bring pressure down', rows: [
          // MEASURED 10:28 both seeds (2026-12-18, #960; was 10:34 / 10:25) for the press at 10:00 (steam under 1,000 psig with the dump open past 2 %).
          // + steam-pressure mode (#960, 2026-12-18): with the positioner's 3 s lag the post-trip Tavg-mode dumps still stand 2.6 % open
          // at 994 psig at 1:58 hands off, which ticked this row with no press. The row grades the mode AUTO selects, not the valve alone.
          ['10 min', 'Steam dump card: press AUTO, type 135 in DUMP SETPOINT.', 'They cool 60 °F an hour. From about 25 min the break cools faster, so they shut; pressed later, they may never open.',
            { act: true, done: { id: 'cd', p: 'steam_pressure_mpa', max: 6.996, after: 'boil', and: [{ p: 'steam_dump_valve_pct', min: 2 }, { p: 'steam_dump_mode', ch: 'ctl', v: 'pressure' }] }, hl: ['Steam Dump — Auto', 'Dump Setpoint'] }],
          // MEASURED 25:28 / 25:25 at 900 psig (6.307 MPa absolute). An event, not a step: it ticks on the plant whether or not the dumps
          // opened (critic 2026-12-15: after:'cd' left a late player's row open forever; late and hands-off routes tick near 27 min).
          ['25 min', 'Plant pressure follows steam pressure down.', 'The loop is boiling.',
            { done: { id: 'follow', p: 'pressure_mpa', max: 6.307, after: 'boil' }, hl: ['Plant Pressure', 'SG Pressure'] }],
          // MEASURED 40:04 / 40:01 at 650 psig. Ginna's analysis: 714.7 psia.
          ['40 min', 'The accumulators inject.', 'Below about 650 psi.',
            { done: { id: 'acc', p: 'accumulators_discharging', v: true }, hl: ['Accumulators'] }],
          // Steam under 450 psig (3.204 MPa abs) while primary stays above 550 psig (3.894 MPa abs) and still boils. MEASURED in run_start_sbloca.
          ['50 min', 'Plant pressure holds near 600 psi; steam pressure keeps falling.', 'Injection holds it.',
            { done: { id: 'hold', p: 'steam_pressure_mpa', max: 3.204, after: 'acc', and: [{ p: 'pressure_mpa', min: 3.894 }, { p: 'subcooling_c', max: 0.27 }] }, hl: ['Plant Pressure', 'SG Pressure'] }],
          // Ginna UFSAR ch15 §15.6.3.3.3.1 (tube rupture): SI is terminated with subcooling above 18 degF and pressurizer level
          // above 10 % (and pressure steady or rising, AFW available). MEASURED 2026-12-23, seeds 42 / 7 / 1: 2:33:46 / 2:33:58 / 2:33:40, lost 8 min later (#855; 2:30:49 with no heat lost from the pressurizer, 2:36:34 with 1.5 times as much). Earlier: 2:30:07 (seed 42) / 2:29:37 (seed 7) with the structural heat sinks and the 0 psig start (#799; 2:27:52 before), then lost within 10 min.
          ['2 h 34 min', 'Subcooling and level return briefly.', 'Leave safety injection on: ECCS STOP here drains the loop.',
            { done: { id: 'back', p: 'subcooling_c', min: 10, after: 'acc', and: { p: 'pzr_level_pct', min: 10 } }, hl: ['Subcooling Margin', 'Pressurizer Level', 'ECCS'] }]] }],
      /* MEASURED on the route: see run_start_sbloca section 2 (the end line) and section 7 (ECCS STOP at the cue). */
      end: 'Follow these steps and the fuel stays covered with water the whole way.'   // the RCP-trip result (#946) is declared in Manuals 02 section 5.6, not here (owner 2026-12-15, note 5)
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
