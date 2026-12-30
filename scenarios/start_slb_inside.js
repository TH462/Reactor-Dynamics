/* start_slb_inside.js — the "Steam break inside containment" free-play start (owner ruling 2026-12-14: "When done
 * with the steam leaks, create scenerios for both leak locations"). Not a mission: nothing is graded. Same machinery
 * as start_sbloca.js; the Instructor tab draws `list`. Not a historical event. Its twin is start_slb_outside.js: the
 * same 6-inch break, the generator side of the valve.
 *
 * THE SHAPE: Manuals/07 PWR-E19 location (i), upstream of the main steam isolation valve (MSIV), inside containment.
 * No isolation this plant owns reaches it: the MSIV shuts and the break blows on. A real plant keeps its intact
 * generators ("These four valves prevent blowdown of more than one steam generator", Ginna UFSAR ch15 §15.1.5.3.1);
 * this plant has one, so the one generator blows down into the building (owner ruling 2026-12-14, "B"). The crew rides
 * it out: aux feed keeps the broken generator the heat sink, its steam goes out the break, and the containment spray
 * and fan coolers take the heat out of the building.
 *
 * THE SIZE: 14 % (6 inches, UFSAR ch15 §15.1.5.7.2), chosen over 100 % on MEASURED timing (run_start_slb.js section 5):
 * at 100 % the trip, safety injection and the MSIV all land inside 4 s, the spray at 40 s and the peak at about 2 min,
 * before a player has read the first row; at 14 % the MSIV shuts at about 100 s and CTMT keeps climbing for another
 * 7 minutes, which is the lesson. With the structural heat sinks (#799) only 100 % passes the 60 psig design pressure (69.1 psig; 14 % peaks at 49.4; containment starting at 0 psig, owner 2026-12-15). How far above 60 psig
 * a real containment holds is UNVERIFIED here, and nothing in the model fails it (07 E19 Model honesty).
 *
 * AUX FEED. Ginna's analysis assumes the operator isolates aux feed to the faulted generator at 10 minutes (UFSAR ch15
 * §15.1.5.8). That leaves Ginna the intact generator; here it leaves no heat sink, and the run_start_slb mistake route
 * blocks it at 10 min to show what that costs.
 *
 * Plant times MEASURED full stack from the press (test/run_start_slb.js), seeds 42 and 7; the player's one step is
 * MSIV SHUT at 60 s. The rows read true_state fields the board prints one-for-one (containment_pressure_mpa is CTMT). */
;(function (RD) {
  'use strict';
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.steam_break_inside = {
    plant_id: 'pwr2',
    chart: ['ctmt_p', 'steam_p', 'tavg', 'sg_level'],
    setup: [],
    events: [{ at: 5, commands: [{ action: 'inject_failure', failure_id: 'steam_line_break_upstream', severity: 0.14 }] }],
    list: {
      title: 'Steam break inside containment',
      button: 'Start the break',
      show: 'Show the steam break list',
      open: 'The first minute is fast. Read the first three lines now, and pause when you need to.',
      parts: [
        { head: 'Recognize the break', rows: [
          // MEASURED 0:05 both seeds (0 psig start; 0:03 from 1.0 psig): CTMT past 2 psig (0.115 MPa absolute).
          ['0 s', 'A 6-inch steam pipe breaks inside containment.', 'Containment is the sealed building around the reactor. The steam cannot leave, so the pressure rises.',
            { line: 'Watch Containment pressure rise: a steam pipe breaks inside containment.', done: { id: 'brk', p: 'containment_pressure_mpa', min: 0.11512 }, hl: ['Containment Pressure'] }],
          // MEASURED 0:12 both seeds (0:09 from 1.0 psig), cause si_hi_ctmt_press; injection flow starts at 2:20, primary 1,387 psia (the pumps' top pressure: 1,389.7 psia, pwr2_eccs HHSI_PSIA_GPM).
          ['10 s', 'The reactor trips, and safety injection (ECCS) starts.', 'High containment pressure causes both. The ECCS pumps cannot add water until Primary pressure is under 1,400 psi, at about 2 min.',
            { line: 'Watch the reactor trip and Safety injection start.', done: { id: 'si', p: 'eccs_pumps_running', v: true, after: 'brk', and: { p: 'scrammed', v: true } }, hl: ['ECCS', 'HPI'] }],
          ['1 min', 'Emergency tab: press CLOSE beside Main steam valve (MSIV), then CONFIRM? within 3 s.', 'Shutting this valve cuts off the steam to a break on its turbine side. Left alone, it shuts by itself near 100 s.',
            { line: 'At 1 min, press CLOSE beside Main steam valve (MSIV), then CONFIRM? within 3 s.', tab: 'Emergency', act: true, done: { id: 'msiv', p: 'msiv_open', v: false, after: 'brk' }, hl: ['MSIV'] }],
          // MEASURED 2026-12-21 (after the #848 2.0 s high-high confirmation): spray flowing at 2:13-2:14, 35.9 psig. Earlier: MEASURED 2:08: spray flowing at 35.4 psig. The high-high signal came at 1:41 (30 psig); the fans run from SI. (#799 walls, 0 psig start, 2026-12-15)
          ['2 min', 'Containment spray starts by itself.', 'The signal comes at 30 psig. The cold spray water turns steam back into water. Containment Spray Running alarms.',
            { line: 'Watch Containment pressure reach 30 psig. Then Containment spray starts by itself.', done: { id: 'spray', p: 'ctmt_spray_active', v: true, after: 'si' }, hl: ['Containment Pressure', 'Containment Spray Alarm'] }],
          // MEASURED 2:06: containment past 35 psig (0.343 MPa absolute) with the MSIV shut since 1:00. (#799 walls, 0 psig start; was 40 psig at 2:07)
          ['2 min', 'Containment pressure keeps rising.', 'The break is between the steam generator and the valve, so the valve cannot stop it.',
            { line: 'Watch Containment pressure keep rising: the valve cannot stop this break.', done: { id: 'rise', p: 'containment_pressure_mpa', min: 0.34264, after: 'msiv' }, hl: ['Containment Pressure', 'MSIV'] }]] },
        { head: 'Keep cooling until containment pressure falls', rows: [
          // STEAM GENERATOR LEVEL, seeds 42 / 7 / 123 (2026-12-27): LOW 2:04-2:10, CRITICAL LOW 4:44-5:00, bottom 6.1-6.2 % at 11:55-13:15, back at 33 % by 30 min; the pumps give their full flow from 2 min.
          // MEASURED 2:06 (after the rise row). `live`: un-checks if aux feed is blocked or its pumps stop (10:01 on the mistake route).
          ['2 min', 'Leave auxiliary feed running: do not press STOP under Auxiliary feed.', 'It feeds the steam generator, which cools the core. The break boils water away faster than the pump adds it, so Steam gen. level falls to about 6 % near 12 min. Steam Generator Level Critical Low alarms near 5 min.',
            { line: 'Leave auxiliary feed running. Do not press STOP under Auxiliary feed.', done: { id: 'afw', p: 'afw_pump_running', v: true, live: true, after: 'rise', and: { p: 'afw_blocked', v: false } }, hl: ['AFW', 'AFW — Block Valve'] }],
          // MEASURED: peak 48.9 psig (0.439 MPa abs) at 7:23-7:24, both seeds; the row ticks at 48.8 psig (0.438 MPa abs) on the
          // flat top (critic: it ticked at 49 psig, 2 min early). #960 (2026-12-18), MEASURED A/B on one tree: dump positioner
          // lag 0 s, peak 49.4 psig at 7:22; 3 s, 48.9 at 7:23 (the post-trip dumps close more slowly; mechanism INFERRED). Row 49.3 -> 48.8, then (critic
          // 2026-12-18 L1, two retunes had stranded it) re-graded as PEAKED: over 45 psig and fallen 0.05 psi below its own maximum.
          // MEASURED 7:54-7:57 on seeds 42 / 7 / 1 / 3 with the MSIV at 5 s, 60 s and hands off (peaks 48.86-48.88 at 7:23-7:24,
          // 57.07 at 7:29 with the MSIV at 5 s), printed 8 min (was 7). Structural heat sinks (#799) and the 0 psig start (owner
          // 2026-12-15): under the 60 psig design (was 62.7 psig at 8:41). MSIV at 5 s: 59.0 psig at 7:28.
          ['8 min', 'Containment pressure peaks near 49 psig.', 'The design limit is 60 psig. The colder steam generator now gives less steam than the spray and the fan coolers remove.',
            { line: 'Watch Containment pressure peak near 49 psig.', done: { id: 'over', p: 'containment_pressure_mpa', min: 0.41160, peak: 0.000345, after: 'rise' }, hl: ['Containment Pressure'] }],
          // MEASURED 12:33-12:38, seeds 42 / 7 / 1 / 3 (2026-12-23: the thinner vessel steel holds less heat; 12:49 on rc30). Earlier: 13:37 under 45 psig (0.412 MPa absolute). (#799, 0 psig start; was under 60 psig at 12:54)
          ['12½ min', 'Containment pressure falls under 45 psig.', 'Spray and fan coolers still turn steam into water.',
            { line: 'Watch Containment pressure fall under 45 psig.', done: { id: 'fall', p: 'containment_pressure_mpa', max: 0.41160, after: 'over' }, hl: ['Containment Pressure'] }],
          // MEASURED 2026-12-23 (steel in slices, sourced thickness): LTOP and the PORV at 12:37-12:42, 955-964 psia, seeds 42 / 7 / 1 / 3, with the
          // vessel's heat loss (#855); 13:52 at 1,369 psia on rc30. Earlier: MEASURED 2026-12-21 after #860 (pump heat follows density): LTOP arms and the PORV opens at 13:55-13:56, 1365-1371 psia, Tavg 321.2 degF; 502 psia at 30 min. Earlier: MEASURED 14:28 both seeds (15:18 before the #799 walls): Tavg crosses 322 degF (321.4), low-temperature overpressure protection (LTOP) arms by itself
          // (OWNER RULING 2026-12-11 "854 = A.", BUILD_DECISIONS develop-h; 410 psig lift, Ginna FTI ML17264B045) and the PORV
          // opens at 1,376 psia and stays open: 542 psia at 20 min, 520 at 30, 486 at 1 h; pressurizer 100 % from 17:48.
          ['12½ min', 'The relief valve (PORV) opens and stays open.', 'The steel of a cold reactor can crack under high pressure, so below 320 °F the plant opens this valve. Cold Overpressure Relief Lifted alarms.',
            { line: 'Watch the relief valve (PORV) open and stay open.', done: { id: 'ltop', p: 'porv_open', v: true, after: 'fall' }, hl: ['PORV Status', 'Pressurizer Level'] }],
          // MEASURED 18:39-18:45, seeds 42 / 7 / 1 / 3 (2026-12-23). Earlier: 20:03 at 35 psig (0.343 MPa absolute); 23.4 at 30 min, 19.6 at 35 min. (#799, 0 psig start; was 27:27)
          // The break's steam, 2026-12-27, seeds 42 / 7: 27 % of full steam flow at 1 min, 1.6 % at the tick.
          ['19 min', 'Containment pressure is under 35 psig and falling.', 'The steam generator has cooled down, so the break gives little steam now.',
            { line: 'Watch Containment pressure fall under 35 psig.', done: { id: 'low', p: 'containment_pressure_mpa', max: 0.34264, after: 'fall' }, hl: ['Containment Pressure', 'SG Level'] }]] }],
      /* MEASURED 2026-12-27, seeds 42 / 7 / 123: coolant temperature 580 degF at the break, 290 at 18:49, 287 at 20 min, 267 at 30 min. AFW blocked at 10 min: 659 degF at 2 h 30 min. */
      end: 'Only auxiliary feed gives water to the steam generator. If you block it at 10 min, the plant heats up past 600 °F within 2½ hours.',
      /* the closing line, once the last row is checked (RD.startVerdict): it takes the place of `end` */
      verdict: { after: 'low', cases: [{ text: 'Done. No valve could stop this break. Spray and fan coolers brought the pressure down. The lost steam cooled the plant by almost 300 °F in 20 min; the normal limit is 100 °F an hour.' }] }
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
