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
 * describe: RCP OFF 30 s after the rule is met, steam dump AUTO and 135 typed at 10 min. TWO high-head SI pumps (#140):
 * re-measured 2026-12-14 after the merge. On two pumps the loop parts from its steam at about 50 min and the cut-back
 * cue (Ginna UFSAR ch15 §15.6.3.3.3.1, tube-rupture case: subcooling above 18 degF, pressurizer level above 10 %; ES-1.2's
 * own numbers UNVERIFIED) comes for about 7 min at 2 h 28 min. The board's ECCS STOP stops both pumps (owner 2026-12-09),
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
          ['0 s', 'A small pipe breaks in the reactor coolant loop.', 'About a sixth of a square inch. No alarm names it.',
            { done: { p: 'leak_flow', min: 1e-5 }, hl: ['Reactor Vessel'] }],
          // MEASURED: PRESSURIZER PRESSURE LOW at 0:13; level under 40 % at 0:34 (2,014 psig, 13.99 MPa absolute).
          ['30 s', 'Primary pressure and pressurizer level fall.', 'PRESSURIZER PRESSURE LOW sounds.',
            { done: { p: 'pzr_level_pct', max: 40 }, hl: ['Plant Pressure', 'Pressurizer Level'] }],
          // MEASURED 1:01, both seeds, cause si_hi_ctmt_press (CONTAINMENT PRESSURE HIGH at 0:55) at 1,862-1,903 psig. Ginna
          // UFSAR ch15 §15.6.4.1.3.4 has trip and SI on low pressurizer pressure; ours wins on containment only because this
          // containment has no structural heat sink (#799). DESIGN_COMPANION 8.55, "Contradicts the source".
          ['1 min', 'The reactor trips and safety injection starts by itself.', 'Here CONTAINMENT PRESSURE HIGH gets there first; on a real plant, low pressurizer pressure. This containment has no walls soaking up heat.',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true, and: { p: 'scrammed', v: true } }, hl: ['ECCS', 'HPI'] }],
          // MEASURED 1:01. Steam stops at the trip while main feed coasts down over ~90 s: generator inventory +21 %, indicated
          // narrow range past 75 % at 2:46-2:52 (STEAM GENERATOR LEVEL HIGH), 83 % by 5 min. The AFW valve tapers shut across
          // 28-38 % (pwr2_shell AFW_LEVEL_CHANNEL, target 33 %; cut from the row for accessibility), so AFW delivers 0.000 all run.
          ['1 min', 'The AFW (auxiliary feedwater) pumps start, and feed nothing.', 'Main feed overfilled the steam generators after the trip: STEAM GENERATOR LEVEL HIGH near 3 min.',
            { done: { p: 'afw_pump_running', v: true }, hl: ['AFW', 'SG Level'] }],
          // MEASURED 2:01: subcooling 0, the pressurizer empty.
          ['2 min', 'The water boils.', 'SUBCOOLING MARGIN reads 0 and the pressurizer is empty. PRIMARY PRESSURE now sits close above steam pressure.',
            { done: { id: 'boil', p: 'subcooling_c', max: 0.27, after: 'si' }, hl: ['Subcooling Margin', 'Pressurizer Level'] }],
          // The rule (Ginna E-0 step 14): met at 1:49 (seed 42) and 1:46 (seed 7); the route presses 30 s later and the row ticks
          // at 2:25 / 2:19. MEASURED at 5 %: the core stays covered with the pumps on or off (peak clad 655 degF, the at-power
          // value, both ways). Not without effect: see DESIGN_COMPANION 8.55 and run_start_sbloca section 4.
          ['2 min', 'Press OFF on the RCP (reactor coolant pump) card.', 'The rule: safety injection (ECCS card) running and primary pressure under 210 psi above steam pressure. At this size the core stays covered either way.',
            { act: true, done: { id: 'off', p: 'pump_running', v: false, after: 'si' }, hl: ['RCP — Off', 'Plant Pressure', 'SG Pressure'] }]] },
        { head: 'Cool down to bring pressure down', rows: [
          // MEASURED 10:25 (seed 42) and 10:34 (seed 7) for the press at 10:00 (steam under 1,000 psig with the dump open past 2 %).
          ['10 min', 'Press AUTO on the steam dump card, then type 135 in DUMP SETPOINT.', 'The card reads RAMPING: the dumps start steam down 60 °F an hour. From about 25 min the break cools the plant faster than the dumps would; they shut.',
            { act: true, done: { id: 'cd', p: 'steam_pressure_mpa', max: 6.996, after: 'boil', and: { p: 'steam_dump_valve_pct', min: 2 } }, hl: ['Steam Dump — Auto', 'Dump Setpoint'] }],
          // MEASURED 25:34 / 25:31 at 900 psig (6.307 MPa absolute).
          ['25 min', 'Primary pressure follows steam pressure down.', 'The loop is boiling, so its pressure is the steam\'s.',
            { done: { id: 'follow', p: 'pressure_mpa', max: 6.307, after: 'cd' }, hl: ['Plant Pressure', 'SG Pressure'] }],
          // MEASURED 40:19 / 40:13 at 650 psig. Ginna's analysis: 714.7 psia.
          ['40 min', 'The accumulators inject.', 'Below about 650 psi their nitrogen pushes borated water in.',
            { done: { id: 'acc', p: 'accumulators_discharging', v: true }, hl: ['Accumulators'] }],
          // Steam under 450 psig (3.204 MPa abs) while primary stays above 550 psig (3.894 MPa abs) and still boils. MEASURED in run_start_sbloca.
          ['50 min', 'Primary pressure stops near 600 psi; steam keeps falling.', 'With the RCPs off and safety injection feeding, the loop stops circulating to the steam generator. The core boils into the break; the pumps hold the pressure.',
            { done: { id: 'hold', p: 'steam_pressure_mpa', max: 3.204, after: 'acc', and: [{ p: 'pressure_mpa', min: 3.894 }, { p: 'subcooling_c', max: 0.27 }] }, hl: ['Plant Pressure', 'SG Pressure'] }],
          // Ginna UFSAR ch15 §15.6.3.3.3.1 (tube rupture): SI is terminated with subcooling above 18 degF and pressurizer level
          // above 10 % (and pressure steady or rising, AFW available). MEASURED 2:27:52 both seeds, then lost within 15 min.
          ['2 h 28 min', 'Subcooling and pressurizer level return, for a few minutes.', 'Past 18 °F and 10 % a crew then cuts injection back. Our ECCS STOP stops both pumps; at this cue that drains the loop: leave it running.',
            { done: { id: 'back', p: 'subcooling_c', min: 10, after: 'acc', and: { p: 'pzr_level_pct', min: 10 } }, hl: ['Subcooling Margin', 'Pressurizer Level', 'ECCS'] }]] }],
      /* MEASURED on the route: see run_start_sbloca section 2 (the end line) and section 7 (ECCS STOP at the cue). */
      end: 'On this list\'s route the core stays covered. With safety injection on, primary pressure is still near 600 psi at 3 hours, too high for RHR (residual heat removal). Here, leaving the RCPs on would have refilled the loop sooner: the reverse of what the rule is for, a known simulator gap.'   // the gap: #946
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
