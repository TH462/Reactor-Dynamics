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
 * THE BREAK: `large_loca` at 20 % = 0.62 in² (4.0 cm²) of the ruled 3.1 in² (#580). It was 5 % while a larger break melted
 * the fuel (#946, fixed 2026-12-23: the break chokes, and water settles in a stopped loop). At 5 % the choked hole now passes
 * about a quarter of the flow: the pump-trip rule comes at 7:43 and the cut-back cue never in 3 h, so the list taught nothing.
 * Departures and what the plant cannot reach: DESIGN_COMPANION 8.55.
 *
 * Plant times MEASURED full stack from the press (test/run_start_sbloca.js), seeds 42, 7 and 123, on the route the rows
 * describe: RCP OFF 30 s after the rule is met, steam dump AUTO and 135 typed at 5 min. Two high-head SI pumps (#140).
 * The mistakes, MEASURED on the same seeds: pumps left on, no cooldown, hands off, injection stopped at 10 min or at the
 * cue. Only the last two and "no cooldown" uncover the core (1,270 and 950 degF peak, and 677 degF).
 *
 * SAVES: rev 3 (2026-12-29): the pump row and the boil changed places. Rev 2 (2026-12-23). A save taken before the press breaks at 20 %. One taken during the 5 % ride loads and runs on with
 * its own 5 % hole; its ticks stand, except row 9 (the 600 psi hold, gone), and the later rows may not tick on that plant. */
;(function (RD) {
  'use strict';
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.small_break_loca = {
    plant_id: 'pwr2',
    /* plant pressure and steam pressure move together once the loop boils, which is the lesson. The chart draws its lanes
     * in its own group order: pressure, subcooling, inventory, then steam pressure (verify_start_sbloca). */
    chart: ['pressure', 'steam_p', 'subcool', 'inventory'],
    setup: [],
    events: [{ at: 5, commands: [{ action: 'inject_failure', failure_id: 'large_loca', severity: 0.20 }] }],
    list: {
      title: 'Small-break LOCA',
      button: 'Start the break',
      show: 'Show the small-break LOCA list',
      open: 'The first minute is fast. Read the first five lines now, and pause when you need to.',
      rev: 3, renumber: { 1: [0, 1, 2, 3, 5, 4, 6, 7, 8, null, 10], 2: [0, 1, 2, 3, 5, 4, 6, 7, 8, 9, 10] },   // rev 3: the pump row stands before the boil
      parts: [
        { head: 'Recognize the break', rows: [
          // MEASURED 0:01. 0.62 in² = 4.0 cm².
          ['0 s', 'A small coolant pipe breaks.', 'This is a loss-of-coolant accident (LOCA). Water runs out of the loop (the pipes between the reactor and the steam generator) into the containment, the sealed building around them. No alarm says that a pipe broke: the falling readings tell you.',
            { line: 'Watch the readings: a small coolant pipe breaks.', done: { p: 'leak_flow', min: 1e-5 }, hl: ['Reactor Vessel'] }],
          // MEASURED: PRESSURIZER PRESSURE LOW at 0:01; level under 40 % at 0:13, all three seeds.
          ['15 s', 'Primary pressure and Pressurizer level fall.', 'Water leaves through the break. Pressurizer Pressure Low alarms.',
            { line: 'Watch Primary pressure and Pressurizer level fall.', done: { p: 'pzr_level_pct', max: 40 }, hl: ['Plant Pressure', 'Pressurizer Level'] }],
          // MEASURED: the reactor trips at 0:22-0:25 (printed 25-35 s for the two together) on OVERTEMPERATURE DELTA-T (ot_delta_t), SI at 0:34 on LOW PRESSURIZER PRESSURE.
          // Ginna's analysis trips on low pressurizer pressure (UFSAR ch15 §15.6.4.1.3.4): the departure of DESIGN_COMPANION 8.55.
          ['25–35 s', 'The reactor trips, then safety injection (ECCS) starts.', 'The reactor trips because the water is now close to boiling at this lower pressure: the control rods drop in. Low pressure then starts safety injection, the pumps that replace the lost water.',
            { line: 'Watch the reactor trip. Then Safety injection starts by itself.', done: { id: 'si', p: 'eccs_pumps_running', v: true, and: { p: 'scrammed', v: true } }, hl: ['ECCS', 'HPI'] }],
          // MEASURED 0:34. Level shrinks 65 -> 39.9-40.7 %, just above the 28-38 % band the AFW valve feeds in (33 +/- 5 %, WTSM 19.0
          // step 15), then main feed's coast-down lifts it past 75 % (2:25). AFW delivers 0.000 all run.
          // One lumped steam generator stands for Ginna's two: the row says it in the singular.
          ['35 s', 'The auxiliary feed pumps start.', 'They are the backup water supply for the steam generator. They add no water yet: Steam gen. level dips to about 40 %, and they feed only below 38 %.',
            { line: 'Watch the auxiliary feed pumps start. They feed when Steam gen. level is below 38 %.', done: { p: 'afw_pump_running', v: true, and: { p: 'sg_level_pct', min: 38 } }, hl: ['AFW', 'SG Level'] }],
          // The rule (Ginna E-0 step 14): met at 0:52-0:58 (0:40-0:43 until #976); the route presses 30 s later. What the trip does here, MEASURED: level is back
          // over 10 % at 1 h 32 to 1 h 41 min (1 h 31 before #976; seeds 42 / 7 / 123 / 11 / 5) with the pumps off and never in 3 h with them on (the tile, 2026-12-27, seeds 42 / 7 / 123: under 2 % from 1 min to 1 h 30 min,
          // then 0-24 % to 3 h, over 5 % for 7-15 min in all; pumps on, 6 % for half a minute at 53 min and no more); the core stays covered either way. It is not all
          // gain: with them on the water bottoms at 68 % and not 54 %, and subcooling is back for good at 1 h 8 min (8.55).
          // WHY A CREW STOPS IT: Rogovin report, NUREG/CR-1250 Vol. 2 Pt. 2 (inbox/sources): "an immediate trip of the reactor coolant pumps during some small-break LOCAs are required to
          // limit the loss of inventory through the break". Primary is the higher of the two at the press, MEASURED 2026-12-27, seeds 42 / 7 / 123: 337-404 psi above at 0:40, 76-85 at 0:50, 18-20 at 1:10; since #976 (seed 42) 440 at 0:40, 309 at 0:50, 179 at 1:00, 90 at 1:10.
          // The JPM's "[240 psi adverse CNMT]" variant has no threshold in the corpus, so the row keeps 210, UNVERIFIED.
          ['1 min', 'Emergency tab: when safety injection is running and Primary pressure is less than 210 psi above Steam pressure, press OFF beside Coolant pump.', 'Real crews stop it because a running pump can push more water out of the break. Here the core stays covered either way.',
            { line: 'Primary pressure within 210 psi of Steam pressure: press OFF beside Coolant pump.', tab: 'Emergency', act: true, done: { id: 'off', p: 'pump_running', v: false, after: 'si' }, hl: ['RCP — Off', 'Plant Pressure', 'SG Pressure'], due: false }],
          // MEASURED 1:19-1:25, pumps stopped or not (0:43 until #976, 2026-12-28: the hot water under the vessel head now boils first and holds the pressure up, 1,130 psi at 1:05 where it was 1,025).
          // It stood before the pump row and printed 45 s until 2026-12-29. The rule comes first now, at 0:52-0:58.
          ['1 min 20 s', 'The water boils.', 'Subcooling is how far the water is below boiling, and it reads 0. The pressure fell so far that water boils at the temperature it has now.',
            { line: 'Watch Subcooling fall to 0: the water boils.', done: { id: 'boil', p: 'subcooling_c', max: 0.27, after: 'si' }, hl: ['Subcooling Margin', 'Pressurizer Level'] }]] },   // the pump row: due: false — it waits on a reading (the rule), not the clock (lane/dbfix, 2026-12-15)
        { head: 'Cool down to bring pressure down', rows: [
          // 5 min, was 10 (2026-12-23): at 10 min the 20 % break leaves the dumps 5 min of work, and they touch 2 % by luck (10:46-12:46).
          // MEASURED ticks at 5:52-5:58 for the press at 5:00, so it falls due at 7 min. The row grades the mode AUTO selects, not the
          // valve alone (#960): the post-trip Tavg-mode dumps stand 2.6 % open with no press.
          // Skipped, the core uncovers for a while at 20:46 (3.6 %, cladding 677 degF).
          ['5 min', 'Emergency tab: press AUTO under Steam dump, even if lit, then type 135 in Dump setting and press Enter.', 'Steam dump lets steam out of the steam generator, and that cools the plant by 60 °F an hour. It works until Steam pressure is down to the number in Dump setting. Cooling lowers Primary pressure, so the pumps get more water in. From about 15 min the break itself cools the plant faster, so a dump set that late may never open.',
            { line: 'At 5 min, press AUTO under Steam dump, even if lit. Type 135 in Dump setting, press Enter.', tab: 'Emergency', act: true, due: 420, done: { id: 'cd', p: 'steam_pressure_mpa', max: 6.996, after: 'boil', and: [{ p: 'steam_dump_valve_pct', min: 2 }, { p: 'steam_dump_mode', ch: 'ctl', v: 'pressure' }] }, hl: ['Steam Dump — Auto', 'Dump Setpoint'] }],
          // MEASURED 17:22-17:28 at 900 psig (6.307 MPa absolute). An event, not a step: it ticks on the plant whether or not the dumps
          // opened (critic 2026-12-15).
          ['17 min', 'Primary pressure follows Steam pressure down.', 'Boiling water is as hot as its pressure allows. When the steam generator cools it, the pressure falls.',
            { line: 'Watch Primary pressure follow Steam pressure down.', done: { id: 'follow', p: 'pressure_mpa', max: 6.307, after: 'boil' }, hl: ['Plant Pressure', 'SG Pressure'] }],
          // MEASURED 33:16-33:22 at 650 psig, which the board prints as 663-665 psi (it reads absolute). Ginna's analysis: 714.7 psia.
          ['33 min', 'The accumulators inject.', 'Below about 665 psi, gas pushes water out of these tanks. Pressurizer level reads 0 % until about 1½ hours.',
            { line: 'Watch Primary pressure fall below about 665 psi. Then the accumulators inject.', done: { id: 'acc', p: 'accumulators_discharging', v: true }, hl: ['Accumulators'] }],
          // MEASURED 67:37-67:43 at 140 psig (1.066 MPa absolute); from 1 h 15 min to 3 h it stays 77-138 psig while steam falls to
          // 18. On the board (absolute, seeds 42 / 7 / 123, 2026-12-27): 154 psi at the tick, 106-129 psi from 1 h 30 min to 3 h, 119-121 at 2 h. The low-head pumps' curve starts at 200 psig, 215 psi on the board (pwr2_eccs LHSI, sourced there; the row had the number until 2026-12-27, no room) and carries most of the flow by 100.
          ['1 h 8 min', 'Primary pressure reads about 150 psi. It settles near 120 psi by 1½ hours.', 'At this pressure the low-pressure pumps of safety injection can add water, and that stops the fall.',
            { line: 'Watch Primary pressure fall to about 150 psi.', done: { id: 'hold', p: 'pressure_mpa', max: 1.066, after: 'acc' }, hl: ['Plant Pressure', 'SG Pressure', 'ECCS'] }],
          // Ginna UFSAR ch15 §15.6.3.3.3.1 (tube rupture): SI is terminated with subcooling above 18 degF and pressurizer level above 10 %
          // (and pressure steady or rising, AFW available); ES-1.2's own numbers UNVERIFIED. Until 2026-12-23 the row
          // waited for both together: level hardly comes back, and on 3 of 16 seeds (21, 202, 303) and on CI they never met, so the row never
          // checked. Subcooling alone passes 20 degF near 1 h 40 min on all 16 (98:49-99:43), for 216 to 321 s in all.
          // The board's ECCS STOP stops both pumps (owner 2026-12-09), so this is a row to watch, not a step: pressed here the core
          // uncovers about 1 h 40 min later (run_start_sbloca section 7).
          ['1 h 40 min', 'Subcooling rises above 20 °F for a few minutes.', 'The water is below boiling again for a short time. Do not press STOP under Safety injection: the break is still open, and without the pumps the water later falls below the top of the fuel.',
            { line: 'Watch Subcooling rise above 20 °F. Do not press STOP under Safety injection.', done: { id: 'back', p: 'subcooling_c', min: 11.12, after: 'acc' }, hl: ['Subcooling Margin', 'ECCS'] }]] }],
      /* MEASURED on the route: see run_start_sbloca section 2 (the end line) and section 7 (ECCS STOP at the cue). */
      /* the closing line, once the last row is checked (RD.startVerdict): it takes the place of `end`. MEASURED: water in the plant 54 % at its lowest (30-60 min), 81-82 % at 1 h 40 min, 97-101 % at 2 h */
      verdict: { after: 'back', cases: [{ text: 'Done. The break let out almost half the water. Cooling lowered the pressure, so the accumulators and the low-pressure pumps could refill the loop.' }] },
      end: 'With these steps the fuel stays covered with water.'   // what the RCP trip does is on its row and in Manuals 02 section 5.6, not here (owner 2026-12-15, note 5)
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
