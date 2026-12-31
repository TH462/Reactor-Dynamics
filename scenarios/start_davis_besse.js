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
      rev: 2, renumber: { 1: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },   // rev 2 (2026-12-30): the heater row at the end; no row moved
      button: 'Start the incident',
      show: 'Show the Davis-Besse list',
      parts: [
        { head: 'Recreate the incident', rows: [
          // MEASURED: feed flow under 1 % at 25 s; SG FEED reads NO FLOW from 0:20 to 3:55, then ISOLATED (seeds 42 / 7, text review 2026-12-15); MSIV shut at 59 s; the valve open at 67 s (the start opens it, see the header).
          ['0 s', 'Main feed reads NO FLOW.', 'The steam generator gets no water.',
            { done: { p: 'fw_flow_normalized', max: 0.01 }, hl: ['Feed Pump'] }],
          // MEASURED 2026-12-27 with the 9 % dump valve, seeds 42 / 7: no steam leaves from 1:03 to 1:16; the atmospheric dump opens at 1:17, is 39-40 % open at 1:20, 88-89 % at 1:30 and 96-97 % at most, never full to 2:40; coolant 551.9 degF at 1:00, 558.0 at 1:30.
          ['1 min', 'The main steam valve (MSIV) shuts by itself.', 'Less steam leaves, so the coolant heats up.',
            { done: { p: 'msiv_open', v: false }, hl: ['MSIV'] }],
          ['1 min', 'The relief valve (PORV) opens and sticks open.', 'Water leaks out, but Relief valve reads CLOSED.',
            { done: { p: 'porv_open', v: true }, hl: ['Relief Valve (PORV)', 'PORV Status'] }],
          // MEASURED 3 min 36 s, on low pressurizer pressure at 1,747 psig (12.15 MPa absolute). IR p. 21: tripped by hand at 1:47.
          ['3½ min', 'The reactor trips at about 1,760 psi.', '',
            { done: { p: 'scrammed', v: true }, hl: ['Reactor Vessel', 'Plant Pressure'] }],
          // MEASURED 3 min 50 s. B&W-1589 p. 3: safety features at 1,600 psig, 21:37:17 (2 min 57 s).
          ['4 min', 'Safety injection (ECCS) starts at about 1,700 psi.', 'These pumps replace the lost water.',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true }, hl: ['ECCS', 'HPI', 'Plant Pressure'] }],
          // THE MISTAKE, SOURCED (ML12167A079 pp. 47-48): "Relying on that indication alone, the operator terminated HPI"; Dunn: "This action would have been acceptable only after the primary system had been in
          // a subcooled state ... they were continuously losing important fluid inventory"; as trained: "the operators at Toledo responded in the correct manner considering how they had been trained".
          // TECo chronology 21:40:22: "HPI pumps were shutdown at this time as pressurizer level was normal." (ML19322D924)
          ['6 min', 'Emergency tab: press STOP under Safety injection. If it reads CONFIRM?, press it again within 3 s.', 'The 1977 crew thought the plant had enough water. In fact it was leaking.',
            // `lit_when`: injection starts at 3 min 50 s and STOP is refused in its first minute, so the row lights when STOP works (it lit at 4.0 min, 58 s too early; 2026-12-27)
            { act: true, lit_when: { p: 'eccs_stop_ready', ch: 'ctl', v: true }, done: { id: 'stop', p: 'eccs_pumps_running', v: false, after: 'si' }, hl: ['ECCS — Stop', 'Pressurizer Level'] }],
          // MEASURED 9 min 11 to 14 s (8 min 14 s until 2026-12-23: the pressurizer's steel now boils water as pressure falls, which holds
          // pressure up longer). TECo 21:41:50, "Saturation pressure was reached" (7 min 30 s).
          ['9 min', 'Subcooling reads 0: the water boils.', 'Pressure has fallen so far that the hot water boils.',
            { done: { p: 'subcooling_c', max: 0.28 }, hl: ['Subcooling Margin'] }],
          // MEASURED 14 min 59 s to 15 min 2 s (12 min 5 s until 2026-12-23, see the row above). BWT-1589 p. 3: off scale high at 320 inches, about 21:42 (8 min).
          // `hold: 5` (layman replay 2026-12-15: ticked at 12:06 with the tile on 99): the tile is the transmitter damped 2.5 s
          // (pwr_board_wiring DISPLAY_DAMP), so at the first 99.5 it drew 99.04-99.25 (seeds 42 / 7 / 4660 / 13); held 5 s it
          // draws 99.68-99.93, i.e. 100, at 12:14-12:19. Still graded on the transmitter (#670 ruling A), not on the drawn value.
          ['by 15½ min', 'Pressurizer level climbs to 100 %.', 'Steam pushes water up into the pressurizer.',
            { done: { id: 'full', ch: 'instr', p: 'pzr_level', min: 99.5, hold: 5 }, hl: ['Pressurizer Level'] }],
          // IR p. 21: "approximately 20 minutes after the start of the incident"; BWT-1589 p. 4: "approximately 21:55".
          ['20 min', 'Emergency tab: press CLOSE beside Block valve.', 'This stops the leak.',
            { act: true, done: { id: 'block', p: 'block_valve_open', v: false, live: true }, hl: ['PORV Block Valve'] }],
          // THE RESTART CUE IS THE SUBCOOLING MARGIN, NOT THE LEVEL (2026-12-23). In 1977 a makeup pump was started because level was falling:
          // on scale at 31 min, at the low interlock by 43 (BWT-1589 p. 4). Here the level's fall hangs on how much heat the
          // pressurizer's steel still holds when the block valve shuts, so "below 95 %" was no cue. MEASURED, level under 95 % after a
          // block valve at 20 min: 24 min, then 70 on the steel's sourced thickness, then never once the vessel lost heat to the room (#855).
          // The START itself: 47 min in 1977, as the level fell; here ~25.
          // What does not move: the coolant is boiling. SUBCOOLING MARGIN reads 0 (now and then 1) from 9 min until cold water arrives, on every one of
          // those rides, with no heat loss and with twice the plant's, at 1,058-1,060 psia (7.30 MPa), and 92 % of the water is left.
          ['from 21 min', 'Subcooling stays near 0: the water still boils.', '',
            { done: { p: 'subcooling_c', max: 0.28, hold: 60, after: 'stop', and: [{ p: 'block_valve_open', v: false }, { p: 'eccs_pumps_running', v: false }] }, hl: ['Subcooling Margin', 'Plant Pressure'] }],
          // MEASURED, START 5 min after the block valve, blocks at 17 / 20 / 25 min: the level dips to 55 / 52 / 45 %, STOP
          // (tile back at 100 %) 10.6 / 11.6 / 13.3 min after START; at 40 min, 24 % and 18.3 with no heat loss, 26 % and 18.0 with twice the plant's. No safety valve lift on any, the core covered throughout.
          // `after: 'stop'` + `and` (critic round 1): `after` is any-of, so the block valve is an `and` term — a player who never
          // pressed STOP, or whose block valve is open, does not tick this row.
          ['~25 min', 'Emergency tab: press START under Safety injection if Subcooling still reads near 0.', 'The plant is still short of water. Pressurizer level dips first, then rises.',
            { act: true, done: { id: 'restart', p: 'eccs_pumps_running', v: true, live: true, after: 'stop', and: { p: 'block_valve_open', v: false } }, hl: ['ECCS — Start', 'Subcooling Margin'], due: false }],
          // MEASURED 36:35-36:38, seeds 42 / 7 (2026-12-23, #855). STOP is right once BOTH gauges the step names are there, so both light the card (`cue`: the tiles draw 100 % and 30 degF)
          // and both are graded, with an allowance for the gauges' noise: 27 degF, and 95 %, not the 98.5 % of the first fix. MEASURED, 38 seeds, STOP pressed on each of the first four samples at which the card is lit, at 1x, 10x and 60x:
          // the next reading of the level gauge goes down to 97.9 % with 98.9 % in the tank, and seeds 12, 16 and 46 got no tick (seeds 17 and 71 in the review). A STOP at 33 min reads 72 %. Until the review of 1.12.3-rc1 the row asked for 10 degF of true margin at any level: MEASURED seed 42, a STOP at 33 min (72 %, 19 degF)
          // ticked it at a loop not yet full. (That the margin was 0 again by 60 min was not that STOP's fault alone: after the right one it was 0 too, for want of the heaters; next row.) A STOP too soon now leaves the row open and opens the START row again.
          // "over 30 °F" in the step (writing review 2026-12-29): MEASURED full stack, 8 seeds, block valve and START at 20/25, 17/22, 25/30 and 20/40 min: 31.2 to 42.2 degF as the level tile is back at 100 %, about 70 two minutes on.
          ['~37 min', 'Emergency tab: press STOP under Safety injection when Pressurizer level is back at 100 % and Subcooling is over 30 °F.', 'This time the plant is full of water.',
            { act: true, cue: [{ p: 'pzr_level', ch: 'instr', min: 99.5 }, { p: 'subcooling_margin', ch: 'instr', min: 29.5 / 1.8 }],
              done: { id: 'stop2', p: 'eccs_pumps_running', v: false, after: 'restart', and: [{ p: 'pzr_level', ch: 'instr', min: 95 }, { p: 'subcooling_margin', ch: 'instr', min: 27 / 1.8 }] }, hl: ['ECCS — Stop', 'Pressurizer Level', 'Subcooling Margin'], due: false }],
          /* THE HEATERS (review of 1.12.3, 2026-12-30). Safety injection sheds them and nothing brings them back (NUREG-0737 II.E.3.1, as in start_tmi2.js). MEASURED full stack, last STOP at 36 min 38 s: without them the margin is 0 again and the coolant
           * pump cavitates 39 min later, and pressure stays at 1,058 psi. AUTO a minute after the STOP, seeds 42 / 7 / 1 / 2 / 3 / 5 / 17 / 71, ridden 3½ h: the full loop warms and swells, so pressure first rises (2,044 psi at 24 min), falls when the warming ends (1,279 psi at 40 min, margin 24 degF at the
           * lowest), then rises to 2,200 psi in 2½ h and holds 2,229-2,233; no cavitation, no safety lift, core covered. `keep`: the plant's own low-level cut does not un-check it, as in start_tmi2.js. */
          ['~38 min', 'Primary tab: press AUTO under Heaters.', 'Without the heaters, the water boils again within an hour.',
            { act: true, done: { id: 'heat', p: 'pzr_heaters_shed', v: false, live: true, keep: [{ p: 'pzr_level_pct', max: 22 }, { p: 'heater_auto', ch: 'ctl', v: true }], after: 'stop2', and: { p: 'heater_auto', ch: 'ctl', v: true } },
              hl: ['Pressurizer Heater — Auto', 'Plant Pressure', 'Subcooling Margin'], due: false }]] }],
      /* 9.5 %: "reactor thermal power was at 263 MW, or 9.5%" (ML19322D924). The quote is checked word for word against ML12167A079 (2026-12-27); the Kemeny main report
       * (ML12167A050) prints the same memo as "quite possible ... would have occurred". TATF sets it off as a block quotation, so its wording stands here.
       * In full: "it is possible, perhaps probable, that core uncovery and possible fuel damage would have resulted." Bert Dunn, B&W, memo of 9 February 1978, quoted in the Kemeny TATF report (ML12167A079 p. 48), which goes on:
       * "Action to inform reactor operators was not taken until April 4, 1979, a week after the TMI-2 accident." */
      end: 'At 9.5 % power the core stayed covered. In 1978 an engineer warned that at full power it was "possible, perhaps probable" that it would not. Operators got the warning a week after Three Mile Island.',
      /* the closing line, once the last row is checked (RD.startVerdict): it takes the place of `end` */
      verdict: { after: 'heat', cases: [{ text: 'Done. The plant is full of water again, and the core stayed covered. The heaters now bring the pressure back in about 2½ hours.' }] }
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
