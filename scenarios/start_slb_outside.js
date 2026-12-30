/* start_slb_outside.js — the "Steam break outside containment" free-play start (owner ruling 2026-12-14: "When done
 * with the steam leaks, create scenerios for both leak locations"). Not a mission: nothing is graded. Same machinery
 * as start_sbloca.js (simulation_service.js `_beginStartScript`, `_stepStartScript`, `_checkStartRows`); the
 * Instructor tab draws `list`. Not a historical event. Its twin is start_slb_inside.js: the same 6-inch break, the
 * other side of the valve.
 *
 * THE SHAPE: Manuals/07 PWR-E19 location (ii), downstream of the main steam isolation valve (MSIV), in the turbine
 * building. A break this size is the operator's to isolate: "Steam line breaks which result in < 1.50E6 lbm/hr do not
 * require automatic action to isolate" (Ginna TS Bases B 3.3.2 Function 4d, ML20339A221, as quoted in 07 E19 step 2).
 * Recognize it (STEAM FLOW high after the trip while the turbine's STEAM reads 0 %, CTMT near 0 psig), shut the MSIV,
 * watch the break stop, the bottled generator (alarm card PWR-A23) fed by aux feed and held on its atmospheric dump.
 *
 * THE BREAK: `steam_line_break` at 14 % = Ginna's largest branch line, 6 inches (UFSAR ch15 §15.1.5.7.2; 07 E19).
 * The high-high steam flow isolation does not catch it (TUNING_LOG 2026-12-14-develop-p trap 1).
 *
 * Plant times MEASURED full stack from the press (test/run_start_slb.js), seeds 42 and 7, on the route the rows
 * describe: MSIV SHUT pressed 60 s after the break. The rows read true_state fields that the board prints one-for-one:
 * steam_out_total is the feed card's STEAM FLOW, steam_flow_normalized the turbine's STEAM, containment_pressure_mpa
 * CTMT. */
;(function (RD) {
  'use strict';
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.steam_break_outside = {
    plant_id: 'pwr2',
    chart: ['sg_draw', 'steam_flow', 'steam_p', 'tavg'],
    setup: [],
    events: [{ at: 5, commands: [{ action: 'inject_failure', failure_id: 'steam_line_break', severity: 0.14 }] }],
    list: {
      title: 'Steam break outside containment',
      button: 'Start the break',
      show: 'Show the steam break list',
      open: 'The first minute is fast. Read the first five lines now, and pause when you need to.',
      rev: 2, renumber: { 1: [0, 1, 2, 3, 4, 5, 6, 7, 9] },   // rev 2: the heater row went in before the last
      parts: [
        { head: 'Recognize the break', rows: [
          // MEASURED 0:01 both seeds. The feed card prints STEAM FLOW in gpm of feed (1.0 of rated = 1,000 gpm, pwr_board_wiring steamFlowDisp).
          ['0 s', 'A 6-inch steam pipe breaks outside containment.', 'Steam flow jumps from 1,000 to about 1,280 gpm.',
            { line: 'Watch Steam flow jump to about 1,280 gpm: a steam pipe breaks.', done: { id: 'brk', p: 'steam_out_total', min: 1.1 }, hl: ['Steam Flow'] }],
          // MEASURED 0:25 both seeds, high flux (peak 115.1 %).
          ['by 30 s', 'Reactor power rises to about 115 %, and the reactor trips by itself.', 'The extra steam flow cools the reactor water. Cooler water slows neutrons better, so more atoms split.',
            { line: 'Watch Reactor power rise to about 115 %. Then the reactor trips by itself.', done: { id: 'trip', p: 'scrammed', v: true, after: 'brk' }, hl: ['Reactor Power'] }],
          // The chart's `steam_flow` lane is the turbine's instrument (instruments.steam_flow), its `sg_draw` lane the SG FEED card's STEAM FLOW (instruments.sg_steam_flow): both right.
          // The dumps' shut waits out their trip surge (STEAM FLOW ~500 gpm at 26-30 s, reviewer M1). No STEAM FLOW band
          // (critic round 2): SHUT pressed early must not strand the row. MEASURED: the gauges at the tick, run_start_slb
          // section 2 (307 gpm, 0.0 %, 0.00 psig at the 0:49 tick, both seeds: #960's 3 s positioner lag holds the closing dumps over 1 % 9 s longer, was 0:40; containment starts at 0 psig, owner 2026-12-15). A plain trip with no break reads 29 gpm at 40 s.
          // `ch: 'instr'` on the turbine's STEAM (#851 critic M1): graded on true state, seed 2024 met all three at the trip second
          // (true STEAM 0.000 the instant the turbine trips, dumps 0.67 % not yet past the 1 % cap) and ticked at 0:26 with the
          // tiles reading STEAM 89.0 % and STEAM FLOW 1,155 gpm. The tile's channel (1 s lag) reaches 0.5 % at 0:31-0:34.
          ['from 40 s', 'Steam to the turbine reads 0 %, yet Steam flow stays near 300 gpm.', 'This steam leaves through the break. Containment pressure stays near 0 psig, so the break is outside. On the chart this flow is Total SG Steam Draw.',
            { line: 'Watch Steam flow stay near 300 gpm while the turbine takes no steam.', done: { id: 'tell', ch: 'instr', p: 'steam_flow', max: 0.005, after: 'trip', and: [{ p: 'steam_dump_valve_pct', max: 1 }, { p: 'containment_pressure_mpa', max: 0.11512 }] },
              hl: ['Steam Flow', 'Turbine Steam Flow', 'Containment Pressure'] }],
          ['1 min', 'Emergency tab: press CLOSE beside Main steam valve (MSIV), then CONFIRM? within 3 s.', 'The break is on the turbine side, so shutting this valve stops the steam to it.',
            { line: 'At 1 min, press CLOSE beside Main steam valve (MSIV), then CONFIRM? within 3 s.', tab: 'Emergency', act: true, done: { id: 'msiv', p: 'msiv_open', v: false, after: 'brk' }, hl: ['MSIV'] }],
          // STEAM GENERATOR LEVEL LOW: 1:07, bottom 26 % at 1:12-1:15, back over 33 % by 1:30 (seeds 42 / 7 / 123, 2026-12-27).
          // MEASURED 1:05: the break 0.0 kg/s, the lagging gauge 35 gpm (under the text's 100); 49 gpm on the 32 s early-shut route.
          ['1 min', 'Steam flow drops under 100 gpm.', 'The break gets no more steam. Steam Generator Level Low alarms for a moment.',
            { line: 'Watch Steam flow drop under 100 gpm.', done: { id: 'stop', p: 'steam_out_total', max: 0.01, after: 'msiv' }, hl: ['Steam Flow'] }],
          // THE LETDOWN CUE, the raise-power card's words (playtest 2026-12-14). MEASURED (run_start_slb section 3d): shut at 1:00 letdown
          // never isolates (pressurizer low 24.4 %) and the row ticks with the stop row; shut at 1:40 the level falls to 10.1 %, letdown
          // isolates at 1:23, and left shut the pressurizer is solid at 43:30 and the PORV cycles near 2,330 psi from 48:33; OPEN at the
          // cue (3:14) keeps it off solid. Graded on the letdown flow itself, so the row stays open while letdown is isolated.
          // What fills it, MEASURED 2026-12-27, seeds 42 / 7, shut at 1:40 with letdown shut: charging stops by itself by 10 min, and level still goes 63 % at 10 min to 87 % at 30: seal water.
          // The time cell was `if` (text review 2026-12-15): MEASURED seeds 42 / 7 on the route (SHUT at 1:00) the card reads NORMAL throughout; SHUT at 1:40, ISOLATED from 1:19.
          ['any time', 'Primary inventory tab: if Letdown reads ISOLATED, press OPEN under Letdown once Pressurizer level is above 20 %.', 'Letdown lets water out. With it shut, water pumped into the pump seals fills the pressurizer.',
            { line: 'When Letdown reads ISOLATED and Pressurizer level is above 20 %, press OPEN under Letdown.', tab: 'Primary inventory', act: true, done: { id: 'ltdn', p: 'letdown_flow_actual', min: 1e-5, after: 'stop', and: { p: 'pzr_level_pct', min: 20 } }, hl: ['Letdown — OPEN', 'Pressurizer Level'], due: false }]] },   // due: false: cued on a reading (critic round 2; the cue came at 3:14 on the playtest route)
        { head: 'Feed and hold the sealed-off generator', rows: [
          // MEASURED 4:55 / 4:54 at 1,060 psi (7.31 MPa); SG PRESS HI at 4:58; the ADV 26-29 % open at 25 min. Text review 2026-12-15, a
          // range: MEASURED seeds 42 / 7, SG PRESS 805 psi at 1:10, 1,008 at 4:00, ADV open 4:52, the alarm 4:58; MSIV shut at 1:40, ADV 10:28.
          // 2026-12-27, seeds 42 / 7 / 123: shut at 60 s, ADV 4:50-4:55; at 65 s, 5:26-5:30; at 75 s, 6:40-6:45; at 90 s, 8:44-8:51. At 55 s, 4:19-4:24. Hence 4-7 min (was 1-5).
          ['4–7 min', 'Steam pressure rises, and Steam to air, the valve to the open air, opens by itself.', 'The core still makes heat, and its steam has no other way out. Steam Generator Pressure High alarms.',
            { line: 'Watch Steam pressure rise until Steam to air opens by itself.', done: { id: 'adv', p: 'steam_pressure_mpa', min: 7.3085, after: 'stop' }, hl: ['SG Pressure', 'ADV'] }],
          // MEASURED 13:50 / 13:36: SG LEVEL back to 38 % and the AFW valve open again (pwr2_shell AFW_LEVEL_CHANNEL, 28-38 %).
          ['from 14 min', 'Auxiliary feed holds Steam gen. level near 35 %.', 'The steam generator loses water as steam through Steam to air, and auxiliary feed replaces it.',
            { line: 'Watch Steam gen. level hold near 35 %.', done: { id: 'feed', p: 'sg_level_pct', max: 38, after: 'adv', and: { p: 'afw_flow_normalized', min: 0.05 } }, hl: ['AFW', 'SG Level'] }],
          // THE HEATER PRESS HAS ITS OWN ROW (Fable's writing review 2026-12-27: the order to press stood last in the 34 min reason). `quiet`: drawn only while it is the current
          // step, as Three Mile Island's letdown row: with the valve shut at 1 min the heaters never leave AUTO and the row checks itself unseen with the feed row.
          ['any time', 'Primary pressure tab: if AUTO under Heaters lights, press it.', 'If safety injection started, it switched the heaters off. Only the heaters bring Primary pressure back.',
            { line: 'When AUTO under Heaters lights, press it.', tab: 'Primary pressure', act: true, quiet: true, done: { id: 'htr', p: 'pzr_heaters_shed', v: false, live: true, after: 'feed' }, hl: ['Pressurizer Heater — Auto', 'Plant Pressure'], due: false,
              act_if: { p: 'pzr_heaters_shed', hl: 'Pressurizer Heater — Auto' } }],   // the HEATER card lights while its AUTO asks for the press
          // MEASURED post-heat-sinks (2026-12-15, tile channel): 26:52 / 26:58 seeds 42 / 7 at 60x, 27:00 at 1x; MSIV shut at 1:40,
          // 1:00:31 / 45:25 (the layman's 2,071 psi at 28 min was a late MSIV). Earlier: 26:57 both seeds; Tavg 553.1-553.3 degF and SG LEVEL 35.7-35.8 % at 25-30 min.
          // #960 (2026-12-18), MSIV shut at 1:40, letdown re-opened at its cue: seed 42 sags to 1697 psig, ECCS starts 18:48, the SI
          // edge sheds the heaters (heater AUTO lit) and pressure sits at 1,550-1,580 psig for 2 h; heater AUTO pressed 30 s later
          // (19:18): stable 51:06. Seed 7 never reaches SI: stable 50:21. Hence the heater row above.
          // 2026-12-27, seed 42: shut at 1:40 no longer reaches safety injection (59:00); shut at 2:00 it starts at 1:55, and pressure is back at 72 min with AUTO pressed, 1,355 psi at 2 h without.
          // RE-MEASURED 2026-12-23 (#855): 31:12 / 30:48 / 31:48 / 31:42, seeds 42 / 7 / 1 / 2024, and 32:30 on seed 5 (critic) (26:52 before the pressurizer lost heat: the heaters
          // run full and pay 16.7 kW of loss and 1.5 of bypass spray). MSIV shut at 1:40: 47:24 / 47:30.
          // Before: 'by 28 min' (layman replay 2026-12-15: at 1x the tile read 2,198 at 27:14, unticked): 2,215-2,217 psi at 28:00 at 1x / 10x / 60x.
          // The time holds for SHUT at 55-75 s (seeds 42 / 7 / 123, 2026-12-27): 28:30-29:00 at 55 s, 30:48-31:06 at 60, 33:36-34:06 at 65, 37:03-37:39 at 70, 40:30-41:06 at 75. Was 'by 34 min'.
          // #976 (2026-12-28, hot water in the vessel head), same seeds: 25:48-27:18 at 55 s, 28:06-30:00 at 60, 31:30-33:24 at 65, 35:18-36:48 at 70, 38:21-41:15 at 75. At 75 s level passes 17 % and letdown can isolate;
          // the letdown row above is what a player follows, and with it the times hold. Was '28–42 min'.
          ['25–42 min', 'Primary pressure is back at 2,200 psi, and the plant is stable.', 'The pressurizer heaters bring it back. With the valve shut 40 s late, this takes 45 min to an hour.',
            { line: 'Watch Primary pressure come back to 2,200 psi.', done: { id: 'stable', ch: 'instr', p: 'primary_pressure', min: 15.168, after: 'feed' }, hl: ['Plant Pressure', 'Tavg', 'Pressurizer Heater — Auto'] }]] }],
      /* MEASURED post-heat-sinks seeds 42 / 7: MSIV at 1 min, PRESSURIZER LEVEL bottoms 24.0 / 24.6 % at 1:12 / 1:07; never shut, true level 0 at 2:19 both, the tile 0 at 2:23 / 2:24 (critic round 3), hence "by 2½ min". The tile, 2026-12-27, seeds 42 / 7 / 123: 26.5-26.8 % shut at 55 s, 24.2-24.9 at 60, 22.1-22.6 at 65, 19.9-20.4 at 70, 17.7-18.5 at 75. #976: 24.6-26.2, 23.1-24.2, 20.7-21.7, 18.6-19.6, 16.7-17.4. Was '17–27 %'. */
      end: 'With the valve shut near 1 min, Pressurizer level falls to 17–26 % and comes back. With the valve left open, the break empties the pressurizer by 2½ min.',
      /* the closing line, once the last row is checked (RD.startVerdict): it takes the place of `end` */
      verdict: { after: 'stable', cases: [{ text: 'Done. One valve stopped this break. The lost steam cooled the plant, and cooler water takes less room, so Pressurizer level fell. Then the plant warmed up, and level and pressure came back.' }] }
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
