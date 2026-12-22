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
    /* Plant times MEASURED full stack from the press, seeds 42 and 7 (identical to the second), on the route the rows
     * describe: STOP at 6 min 16 s, block valve at 20 min, START when the PRESSURIZER LEVEL tile reads under 95 %, STOP when it reads 100 %. 1977 times: IR pp. 19-21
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
          // MEASURED 8 min 14 s. TECo 21:41:50, "Saturation pressure was reached" (7 min 30 s).
          ['8 min', 'The water boils.', 'SUBCOOLING MARGIN reads 0. (1977: 7½ min.)',
            { done: { p: 'subcooling_c', max: 0.28 }, hl: ['Subcooling Margin'] }],
          // MEASURED 12 min 5 s; the tile (toFixed(0)) reads 100 from 12:05, 98 at 12:00 (seeds 42 / 7, 2026-12-15). BWT-1589 p. 3: off scale high at 320 inches, about 21:42 (8 min).
          // `hold: 5` (layman replay 2026-12-15: ticked at 12:06 with the tile on 99): the tile is the transmitter damped 2.5 s
          // (pwr_board_wiring DISPLAY_DAMP), so at the first 99.5 it drew 99.04-99.25 (seeds 42 / 7 / 4660 / 13); held 5 s it
          // draws 99.68-99.93, i.e. 100, at 12:14-12:19. Still graded on the transmitter (#670 ruling A), not on the drawn value.
          ['by 12 min', 'PRESSURIZER LEVEL climbs to 100 %.', 'Steam pushes the water up. (1977: 8 min.)',
            { done: { id: 'full', ch: 'instr', p: 'pzr_level', min: 99.5, hold: 5 }, hl: ['Pressurizer Level'] }],
          // IR p. 21: "approximately 20 minutes after the start of the incident"; BWT-1589 p. 4: "approximately 21:55".
          ['20 min', 'Close the PORV block valve:', 'the shut-off left of the PORV. (1977: about 21 min.)',
            { act: true, done: { id: 'block', p: 'block_valve_open', v: false, live: true }, hl: ['PORV Block Valve'] }],
          // REWORDED 2026-12-15 (owner's playthrough: "the pzr didnt drop at 25 minutes. the text here is a little confusing"):
          // "Level comes back on scale" promised a fall the board does not show; the tile (toFixed(0)) only steps 100 -> 99.
          // MEASURED 2026-12-15, level <= 99 % after the block valve: seeds 42 / 7 (block at 20 min) 25:23 / 25:17, his route
          // (seed 4660, block at 18:23) 23:23, block at 40 min 47:56; so 5-8 min after the block valve. Then 99 -> 96 % took
          // 62 / 62 / 69 / 57 min (2.6-3.2 points an hour), 95 % at 1:45-2:01. Pressure 1,057-1,060 psia meanwhile.
          // GRADED ON THE TILE'S CHANNEL (critic round 1; CLAUDE.md: grade on the channel the tile draws): instruments.pzr_level
          // <= 99.49, the tile's toFixed(0) reading 99, HELD 60 s (critic round 2). MEASURED with the hold: 25:29 / 25:05 seeds
          // 42 / 7, 23:29 his route (block valve 18:16). Without it, first reading 99 after the block valve: seeds 42 / 7
          // 21:47 / 20:17, his route 18:59, block at 40 min 40:56 (36-107 s after the valve; the true level is still 99-99.5 %,
          // the 0.3 % noise brings the 99 first). Before the valve the tile flickers 99 from 12:08, so `and` keeps the valve term.
          // Earlier: below 99 % at 25 min 17-23 s; pressure holds 1,043-1,045 psig (7.30 MPa absolute), the saturation
          // pressure of the hot legs, until the restart below. BWT-1589 p. 4: on scale at 22:05 (31 min). CE p. 2: "reduced from 2255 psig to 875 psig in
          // approximately twenty-one (21) minutes" (ML19322D924), the low; at 31 min it was recovering.
          // SHARE, NOT HOLD (critic, 2026-12-15): a 60 s hold restarts on every noise crossing, so the tick depended on the clock
          // speed: STOP 6:00, seeds 42 / 7, 31:01 / 33:31 at 1x, 27:03 / 27:17 at 10x, 25:29 / 25:05 at 60x. Now the tile's channel
          // under 99.5 for 80 % of the last 60 s. MEASURED (script, 1 s samples): STOP 5:30 / 6:00 / 6:30 / 7:00 at 60x, seeds 42 / 7:
          // 23:11 / 23:11 / 23:11 / 25:23 and 22:47 / 22:47 / 23:11 / 24:59; STOP 6:00 at 1x 22:58 / 23:01, at 10x 23:13 / 23:01.
          // Printed 23–25 min. run_start_davis_besse 2d rides STOP 6:00 at 1x and 60x.
          // SHARE [0.8, 60] -> [0.5, 120] (2026-12-21, #856). The full vessel now keeps 0.1-0.2 % vapour, not up to 0.32 %, so level
          // comes off scale 0.1-0.2 points higher and rests at 99.2-99.4 % from 23 to 26 min. With 0.3 points of transmitter noise the
          // tile reads 99 about 70 % of the time there, and four-fifths of a minute came up by luck: seed 42 23:37 at 1x, 25:53 at 60x.
          // MEASURED on 39 recorded rides (seeds 42 7 1 99 2024 13 4660, STOP 5:30-7:00, 1x / 10x / 60x), STOP 6:00 tick and widest gap
          // between clock speeds: [0.8, 60] 23:37-26:38, 157 s; [0.6, 60] 23:01-24:41, 81 s; [0.5, 120] 23:00-24:16, 52 s, the only one
          // of nine tried inside a minute on every route that never ticked with the drawn (damped) tile on 100.
          // `after: 'full'` + `and` (critic round 1): only a level that went off scale, with the block valve shut, comes back on scale.
          ['23–25 min', 'PRESSURIZER LEVEL drops to 99 %, then falls about 2 points an hour.', 'PRIMARY PRESSURE stays near 1,060 psi.',
            { done: { ch: 'instr', p: 'pzr_level', max: 99.49, share: [0.5, 120], after: 'full', and: { p: 'block_valve_open', v: false } }, hl: ['Pressurizer Level', 'Plant Pressure'] }],
          // RE-MEASURED 2026-12-21 (#856), cued on the board's own tile (whole number, damped 2.5 s, so it must read 94), 14 rides:
          // seeds 42 / 7 / 1 / 99 / 2024 / 13 / 3 / 5 at 60x, 42 / 7 / 13 / 1 at 10x, 42 / 7 at 1x. START 127:05-143:53 (mean 137), STOP
          // 142:50-160:07 (mean 153). Printed ~2 h 15 min and ~2 h 30 min, near the middle of each. The true level crosses 95 % at
          // 122:59-140:05. The bubble the block valve shuts in is smaller (above) and level drains 2.2-2.5 points an hour, so 0.2-0.5
          // points is about 10 min; water in the system is the same to 0.01 %. On this route: low 866-875 psig (6.07-6.13 MPa
          // absolute), level dips to 33-36 %, peak 1,775-1,801 psig (12.34-12.52 MPa absolute) within 20 min of the STOP and
          // 1,832-1,838 psig (12.73-12.77) within 2 h, no safety lift, the core covered throughout.
          // THE TIME IS SET BY A DECLARED, UNSOURCED THRESHOLD: the vessel counts as full under 0.1 % vapour, and 0.03 / 0.1 / 0.32 % give a
          // mean START of 138 / 133 / 125 min (five seeds, 60x); the time step moves a single seed by up to 9 min more (0.01 / 0.04 s
          // against 0.02 s).
          // Clock speed shifts it too (other noise samples): seeds 42 and 7 average 130 min at 60x and 141 min at 1x (critic, 2026-12-21).
          // Earlier: MEASURED 2026-12-21 (#908, AFW level hold pvTau 5 s / minDelta 5; A/B on one tree, old AFW tuning: 1 h 49 / 1 h 49): 95 % at
          // 1 h 56 min (seeds 42 and 7), 1 h 53-2 h 1 across seeds 1, 99, 2024 — inventory identical on both tunings (87.36 % at 1 h 40 min); the
          // crossing of a 3-point-an-hour drift moves minutes on a 0.2-point wander. Printed 1 h 55 min (was 1 h 50).
          // Earlier: the level drains about 3 points an hour (2.6-3.2, 2026-12-15); 95 % at 1 h 45 min (seed 42) and 1 h 48 min (seed 7) on two high-head pumps (#140; was 1 h 53 and 1 h 48). The cold
          // water condenses the steam: level dips to 45 % about 15 min later, pressure to 880 psig, before it climbs. 1977
          // (BWT-1589 p. 4): level came on scale at 22:05 and fell to the low-level interlock by 22:17 (a second makeup pump
          // started at 22:15); one HPI pump ran 22:23 (47:37) to 22:28 (53:24). Their level fell in about 12 min; ours drains slowly.
          // `after: 'stop'` + `and` (critic round 1): `after` is any-of, so the block valve is an `and` term — a player who never
          // pressed STOP, or whose block valve is open, does not tick this row.
          ['~2 h 15 min', 'When PRESSURIZER LEVEL is below 95 %, press ECCS START.', 'Cold water condenses steam: level dips first. (1977: 47 min.)',
            { act: true, done: { id: 'restart', p: 'eccs_pumps_running', v: true, live: true, after: 'stop', and: { p: 'block_valve_open', v: false } }, hl: ['ECCS — Start', 'Pressurizer Level'], due: false }],
          // PRINTED AS RANGES 2026-12-21 (#851, per-channel instrument noise now follows the seed): the crossings MEASURED across seeds 42/7/1/99/2024: restart 1 h 56.6-2 h 1.3 (116:38 117:14 117:56 120:50 121:20), stop 2 h 12-2 h 16.8 (132:02 132:38 133:20 136:20 136:50). A single '~' time sat on the envelope wall (seed 7: 6.8 min off the 2 h 10).
          // RE-CENTRED 2026-12-21 (#851 critic round): the range text wrapped the time column and the list overflowed 1440x900 by 6 px
          // (verify_start_slb, 30 px floor). '~2 h' and '~2 h 15 min' sit at the centre of the measured spreads; the parser's 5 % reads
          // 1 h 54 min - 2 h 6 min and 2 h 8 min - 2 h 22 min, covering 116:38-121:20 and 132:02-136:50.
          // MEASURED 2026-12-21 (#908, the restart above 7 min later): 2 h 12 min (seed 42) and 2 h 11 min (seed 7), printed 2 h 10 min.
          // Earlier, 2026-12-18 (#960, the dump positioner's 3 s lag; A/B on one tree, lag 0 s: 2 h 0 / 2 h 2): 2 h 8 min (seed 42) and 2 h 3 min
          // (seed 7), printed 2 h 5 min. 2026-12-14 on two high-head pumps (#140): 2 h 0 / 2 h 3, printed 2 h 1 min; was 2 h 22 / 2 h 17 on
          // one. Level dips to 37.3-38.1 %, peak 1,717-1,720 psig (11.94-11.96 MPa absolute), no safety lift, the core covered throughout.
          ['~2 h 30 min', 'When PRESSURIZER LEVEL is back at 100 %, press ECCS STOP.', 'The loop is full again. The core never uncovered.',
            { act: true, done: { id: 'stop2', p: 'eccs_pumps_running', v: false, after: 'restart' }, hl: ['ECCS — Stop'], due: false }]] }],
      /* Bert Dunn, B&W, memo of 9 February 1978, quoted in the Kemeny TATF report (ML12167A079 p. 48), which goes on:
       * "Action to inform reactor operators was not taken until April 4, 1979, a week after the TMI-2 accident." */
      end: 'Low power saved this core. A B&W engineer wrote in 1978 that at full power "it is possible, perhaps probable, that core uncovery and possible fuel damage would have resulted." The warning reached operators a week after Three Mile Island.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
