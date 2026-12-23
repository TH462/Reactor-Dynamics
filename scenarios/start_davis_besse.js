/* start_davis_besse.js — the "Davis-Besse" free-play starting condition: the stuck-open relief valve of
 * 24 September 1977, eighteen months before Three Mile Island. Not a mission: nothing is graded. Same
 * machinery as start_tmi2.js (simulation_service.js `_beginStartScript`, `_stepStartScript`,
 * `_checkStartRows`); the Instructor tab draws `list`.
 *
 * SOURCES (inbox/sources, quoted where used): IE Inspection Report 50-346/77-32 in ML19322D924 ("IR");
 * B&W BWT-1589 and the Toledo Edison report, ML19322C511 ("BWT-1589"); B&W BWT-1579, ML19322C507; the
 * Kemeny Technical Assessment Task Force report on operator training, ML12167A079 ("TATF").
 *
 * THE 1977 PLANT: Mode 1 at 9.5 % power (263 MWt), the turbine shut down for a steam leak repair, steam
 * bypassed to the condenser, about one effective full-power day on the core (ML19322C511 p. 3;
 * ML19322D924 p. 2 and IR p. 19). The engine preset `davis_besse` is low_power's 10 MWe / 9.6 % with
 * xenon at its equilibrium; the setup below trips the turbine and puts the dumps on steam pressure at
 * the 9.6 % steam pressure, 999 psia (6.887 MPa, Manuals/09 section 11.0), so the dumps carry the steam
 * at the same Tavg. MEASURED (seeds 42, 7): 10 to 60 min after the boot, 9.52-9.56 % power (run_start_davis_besse).
 *
 * DECAY HEAT. The preset seeds the decay-heat groups at the 9.6 % equilibrium (0.60 % of rated). One
 * effective full-power day is enough energy for every group to reach that equilibrium (the slowest,
 * 97 h, needs 0.38 EFPD at 9.6 %), so the seed does not overstate on energy; the earlier power history
 * is not in the corpus. After the trip the plant gives MEASURED 0.48 % at 4 min, 0.26 % at 10 min,
 * 0.20 % at 20 min (Three Mile Island's start carries 6.04 % before its trip, Manuals/09 section 11.0).
 *
 * DEPARTURES (Blueprint/DESIGN_COMPANION.md section 8.48): one steam generator, so the loss of main
 * feed stands in for the feed valve the half trip shut on generator 2; the full trip's steam line
 * isolation is the MSIV closing at 58 s; and THE RELIEF VALVE IS OPENED BY THE START at 66 s, when
 * 1977's first opened, because on this plant the heat-up does not reach the lift: MEASURED peak
 * 2,275 psig (15.79 MPa absolute) against the 2,335 psig lift, spray in AUTO. Davis-Besse's valve lifted
 * normally at its 2,255 psig setpoint (IR pp. 3 and 20), then "cycled nine times ... about the setpoint
 * (2255 psig) because a close relay which provides a 50 psi deadband was physically missing" (IR p. 20),
 * and stuck when the pilot stem galled. The start's open-then-release stands in for the lift our plant
 * does not reach; the valve sticks on that first opening (`stuck_porv_open`) as it would on a real lift.
 * The nine cycles are not reproduced. */
;(function (RD) {
  'use strict';
  function fail(id) { return { action: 'inject_failure', failure_id: id, severity: 1.0 }; }
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.davis_besse = {
    plant_id: 'pwr2',
    chart: ['pressure', 'subcool', 'pzr_level', 'inventory'],
    /* No position indication on the 1977 board: "the operator did not have positive indications of the valve
     * position on the control board" (IR p. 24, OCR "positise" corrected); "Usual indications that the relief valve
     * opens initially is by a temperature monitor in the valve line" (ibid.), the 200 degF alarm at 21:35:55. */
    setup: [fail('stuck_porv_open'), fail('porv_indicator_stuck_closed'),
            { action: 'trip_turbine' }, { action: 'set_steam_dump', mode: 'pressure' },
            { action: 'set_steam_dump_setpoint', mpa: 6.887 }],
    /* `at` counts from the press; the accident's clock starts at the first event (5 s). 1977: the half trip at
     * 0:00 shut the feed valve, the full trip at 0:58 shut the MSIVs and started both AFW pumps (BWT-1589 p. 3),
     * the valve first opened at 1:06 (IR p. 20). AFW is left to start on its own. */
    events: [{ at: 5, commands: [fail('loss_of_feedwater')] },
             { at: 63, commands: [{ action: 'close_msiv', cause: 'auto' }] },   // automatic, as in 1977: the board says so
             { at: 71, commands: [{ action: 'open_porv_manual' }] },
             { at: 72, commands: [{ action: 'close_porv' }] }],
    /* Plant times MEASURED full stack from the press, seeds 42, 7, 1 and 3 (2026-12-23), on the route the rows
     * describe: STOP at 6 min 16 s, block valve at 20 min, START at 25 min, STOP when the PRESSURIZER LEVEL tile reads 100 %. 1977 times: IR pp. 19-21
     * and the Toledo Edison chronology in ML19322D924; BWT-1589 p. 3-4. Row shape as start_tmi2.js. */
    list: {
      title: 'Davis-Besse, 1977',
      button: 'Start the incident',
      show: 'Show the Davis-Besse list',
      parts: [
        { head: 'Recreate the incident', rows: [
          // MEASURED: feed flow under 1 % at 25 s; SG FEED reads NO FLOW from 0:20 to 3:55, then ISOLATED (seeds 42 / 7, text review 2026-12-15); MSIV shut at 59 s; the valve open at 67 s (the start opens it, see the header).
          ['0 s', 'The feed is lost: SG FEED (steam generator feed) reads NO FLOW.', 'A false signal shut the feed valve, unseen in 1977.',
            { done: { p: 'fw_flow_normalized', max: 0.01 }, hl: ['Feed Pump'] }],
          ['1 min', 'The MSIV (main steam isolation valve) shuts by itself.', 'Steam stops leaving; the coolant heats up.',
            { done: { p: 'msiv_open', v: false }, hl: ['MSIV'] }],
          ['1 min', 'The relief valve (PORV) opens by itself and sticks.', 'Its lamp reads CLOSED; 1977\'s board had no lamp.',
            { done: { p: 'porv_open', v: true }, hl: ['Relief Valve (PORV)', 'PORV Status'] }],
          // MEASURED 3 min 36 s, on low pressurizer pressure at 1,747 psig (12.15 MPa absolute). IR p. 21: tripped by hand at 1:47.
          ['3½ min', 'The reactor trips on low pressure.', '(1977: tripped by hand at 1¾ min.)',
            { done: { p: 'scrammed', v: true }, hl: ['Reactor Vessel', 'Plant Pressure'] }],
          // MEASURED 3 min 50 s. B&W-1589 p. 3: safety features at 1,600 psig, 21:37:17 (2 min 57 s).
          ['4 min', 'ECCS (emergency cooling) starts by itself.', '(1977: 3 min.)',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true }, hl: ['ECCS', 'HPI'] }],
          // TECo chronology 21:40:22: "HPI pumps were shutdown at this time as pressurizer level was normal." (ML19322D924)
          ['6 min', 'Press STOP on the ECCS card.', 'PRESSURIZER LEVEL looks normal, as in 1977.',
            { act: true, done: { id: 'stop', p: 'eccs_pumps_running', v: false, after: 'si' }, hl: ['ECCS — Stop'] }],
          // MEASURED 9 min 14 to 20 s (8 min 14 s until 2026-12-23: the pressurizer's steel now boils water as pressure falls, which holds
          // pressure up longer). TECo 21:41:50, "Saturation pressure was reached" (7 min 30 s).
          ['9 min', 'The water boils.', 'SUBCOOLING MARGIN reads 0. (1977: 7½ min.)',
            { done: { p: 'subcooling_c', max: 0.28 }, hl: ['Subcooling Margin'] }],
          // MEASURED 15 min 17 to 35 s (12 min 5 s until 2026-12-23, see the row above). BWT-1589 p. 3: off scale high at 320 inches, about 21:42 (8 min).
          // `hold: 5` (layman replay 2026-12-15: ticked at 12:06 with the tile on 99): the tile is the transmitter damped 2.5 s
          // (pwr_board_wiring DISPLAY_DAMP), so at the first 99.5 it drew 99.04-99.25 (seeds 42 / 7 / 4660 / 13); held 5 s it
          // draws 99.68-99.93, i.e. 100, at 12:14-12:19. Still graded on the transmitter (#670 ruling A), not on the drawn value.
          ['by 15½ min', 'PRESSURIZER LEVEL climbs to 100 %.', 'Steam pushes the water up. (1977: 8 min.)',
            { done: { id: 'full', ch: 'instr', p: 'pzr_level', min: 99.5, hold: 5 }, hl: ['Pressurizer Level'] }],
          // IR p. 21: "approximately 20 minutes after the start of the incident"; BWT-1589 p. 4: "approximately 21:55".
          ['20 min', 'Close the PORV block valve:', 'the shut-off left of the PORV. (1977: about 21 min.)',
            { act: true, done: { id: 'block', p: 'block_valve_open', v: false, live: true }, hl: ['PORV Block Valve'] }],
          // THE RESTART CUE IS THE SUBCOOLING MARGIN, NOT THE LEVEL (2026-12-23). In 1977 a makeup pump was started because level was falling:
          // on scale at 31 min, at the low interlock by 43 (BWT-1589 p. 4). Here the level's fall hangs on how much heat the
          // pressurizer's steel still holds when the block valve shuts, so "below 95 %" was no cue. MEASURED, level under 95 % after a
          // block valve at 17 / 20 / 25 / 30 / 40 min: 23 / 70 / 133 / 141 / 141 min; the 20 min one moved from 24 to 70 min on the
          // steel's sourced thickness; and with 17 kW of heat lost to the room (#855, a trial) level never falls to 95 % at all.
          // What does not move: the coolant is boiling. SUBCOOLING MARGIN reads 0 (now and then 1) from 9 min until cold water arrives, on every one of
          // those rides, with and without the heat loss, at 1,058-1,060 psia (7.30 MPa), and 92 % of the water is left.
          ['from 21 min', 'SUBCOOLING MARGIN stays near 0: the water still boils.', 'The leak is shut, but steam fills part of the loop.',
            { done: { p: 'subcooling_c', max: 0.28, hold: 60, after: 'stop', and: [{ p: 'block_valve_open', v: false }, { p: 'eccs_pumps_running', v: false }] }, hl: ['Subcooling Margin', 'Plant Pressure'] }],
          // MEASURED, START 5 min after the block valve, blocks at 17 / 20 / 30 / 40 min: the level tile dips to 54 / 52 / 38 / 24 %, STOP
          // (tile back at 100 %) 10.6 / 11.6 / 14.9 / 18.2 min after START; with the 17 kW trial loss 56 / 52 / 39 / 26 % and 10.5 / 11.5 /
          // 14.8 / 18.0. Waiting to 47 min, as in 1977: 47 %, 12.5 min. No safety valve lift on any, the core covered throughout.
          // `after: 'stop'` + `and` (critic round 1): `after` is any-of, so the block valve is an `and` term — a player who never
          // pressed STOP, or whose block valve is open, does not tick this row.
          ['~25 min', 'SUBCOOLING MARGIN still reads near 0, so press ECCS START.', 'Cold water condenses steam: level dips first. (1977: 47 min, as level fell.)',
            { act: true, done: { id: 'restart', p: 'eccs_pumps_running', v: true, live: true, after: 'stop', and: { p: 'block_valve_open', v: false } }, hl: ['ECCS — Start', 'Subcooling Margin'], due: false }],
          // MEASURED 36:30-36:38, seeds 42 / 7 / 1 / 3. The margin term (10 degF, 5.6 degC) keeps a STOP pressed before the dip from ending
          // the list: level still reads near 100 % for the first seconds after START. At the real STOP the margin is 33 degF (18 degC).
          ['~37 min', 'After the dip, when PRESSURIZER LEVEL is back at 100 %, press ECCS STOP.', 'The loop is full again. The core never uncovered.',
            { act: true, done: { id: 'stop2', p: 'eccs_pumps_running', v: false, after: 'restart', and: { p: 'subcooling_c', min: 5.6 } }, hl: ['ECCS — Stop'], due: false }]] }],
      /* Bert Dunn, B&W, memo of 9 February 1978, quoted in the Kemeny TATF report (ML12167A079 p. 48), which goes on:
       * "Action to inform reactor operators was not taken until April 4, 1979, a week after the TMI-2 accident." */
      end: 'Low power saved this core. A B&W engineer wrote in 1978 that at full power "it is possible, perhaps probable, that core uncovery and possible fuel damage would have resulted." The warning reached operators a week after Three Mile Island.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
