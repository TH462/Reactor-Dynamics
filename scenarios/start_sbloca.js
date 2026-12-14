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
 * describe: RCP OFF 30 s after the rule is met, steam dump AUTO and 135 typed at 10 min. */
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
          // MEASURED: CONTAINMENT PRESSURE HIGH at 0:55; trip and safety injection at 1:01, cause si_hi_ctmt_press,
          // at 1,862-1,903 psig (12.94-13.22 MPa absolute), before low pressure would have done it.
          ['1 min', 'The reactor trips and ECCS (emergency core cooling) starts by itself.', 'Steam in the building set it off: CONTAINMENT PRESSURE HIGH.',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true, and: { p: 'scrammed', v: true } }, hl: ['ECCS', 'HPI'] }],
          // MEASURED 1:01. SG level stays on scale (true narrow range 65-87 % in the first 5 min, seed 42), so AFW delivers nothing
          // (afw_flow_normalized 0.000): it is ready.
          ['1 min', 'The AFW (auxiliary feedwater) pumps start.', 'STEAM GENERATOR LEVEL stays on scale. The steam generator is your heat sink now.',
            { done: { p: 'afw_pump_running', v: true }, hl: ['AFW', 'SG Level'] }],
          // MEASURED 1:55-1:58: subcooling 0 and the pressurizer empty (0 % from 1:31) at 1,036 psig against 1,011 psig steam.
          ['2 min', 'The water boils.', 'SUBCOOLING MARGIN reads 0 and the pressurizer is empty. PRIMARY PRESSURE now sits just above steam pressure.',
            { done: { id: 'boil', p: 'subcooling_c', max: 0.27, after: 'si' }, hl: ['Subcooling Margin', 'Pressurizer Level'] }],
          // The rule is met at 1:43 (205 psi, seed 42) and 1:46 (153 psi, seed 7); the route presses 30 s later (2:13 / 2:16) and the row ticks at 2:19.
          // MEASURED at 5 %: the core stays covered with the pumps on or off (peak clad 655 degF, the at-power value,
          // both ways). They are not without effect here: see DESIGN_COMPANION 8.55 and run_start_sbloca section 4.
          ['2 min', 'Press OFF on the RCP (reactor coolant pump) card.', 'The rule: ECCS running, and primary pressure less than 210 psi above steam pressure. At this break size the core stays covered either way.',
            { act: true, done: { id: 'off', p: 'pump_running', v: false, after: 'si' }, hl: ['RCP — Off', 'Plant Pressure', 'SG Pressure'] }]] },
        { head: 'Cool down to bring pressure down', rows: [
          // MEASURED 10:31-10:37 for the press at 10:00 (steam under 1,000 psig with the dump open past 2 %). Hands off, the
          // dump sits in TAVG near 1,005 psig and is shut by the time steam passes 1,000 psig (33 min), so this never ticks.
          ['10 min', 'Press AUTO on the steam dump card, then type 135 in DUMP SETPOINT.', 'The card reads RAMPING: the dumps lower steam pressure 60 °F an hour. At 135 psi water boils at 350 °F, where RHR (residual heat removal) can take over.',
            { act: true, done: { id: 'cd', p: 'steam_pressure_mpa', max: 6.996, after: 'boil', and: { p: 'steam_dump_valve_pct', min: 2 } }, hl: ['Steam Dump — Auto', 'Dump Setpoint'] }],
          // MEASURED 23:13-23:16 at 900 psig (6.307 MPa absolute), steam 895-896 psig.
          ['23 min', 'Primary pressure follows steam pressure down.', 'The loop is boiling, so its pressure is the steam\'s. Cool the steam and both fall.',
            { done: { p: 'pressure_mpa', max: 6.307, after: 'cd' }, hl: ['Plant Pressure', 'SG Pressure'] }],
          // MEASURED 58:34 at 618 psig (4.36 MPa absolute); hands off 82:46-82:49. Ginna's analysis: 714.7 psia.
          ['1 h', 'The accumulators inject.', 'Below about 630 psi their nitrogen pushes borated water in.',
            { done: { p: 'accumulators_discharging', v: true }, hl: ['Accumulators'] }],
          // MEASURED 74:04 (both seeds); hands off 99:16-99:19, 25 min later. 3.03 MPa = 439.5 psia = 424.8 psig.
          ['1 h 15 min', 'Primary pressure falls below 440 psi.', 'RHR\'s valves may open below 440 psi. Left alone, the plant gets here 25 minutes later.',
            { done: { p: 'pressure_mpa', max: 3.03 }, hl: ['Plant Pressure', 'Residual Heat Removal (RHR)'] }]] }],
      /* MEASURED on the route at 2 h 30 min: 284 psig (2.06 MPa absolute), core exit 417 degF (214 degC), subcooling 0,
       * pressurizer 0 %. The only criteria the corpus gives for cutting back injection (Ginna UFSAR ch15 p. 175-176, the
       * tube-rupture case) want subcooling above 18 degF and pressurizer level above 10 %; neither returns here. */
      end: 'The core stayed covered. A crew would next cut back injection once subcooling and pressurizer level return, then put RHR in below 350 °F. On this plant neither comes: at 2½ hours subcooling and pressurizer level still read 0 and the core exit is above 410 °F.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
