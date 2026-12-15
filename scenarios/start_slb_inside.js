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
 * before a player has read the first row; at 14 % the MSIV shuts at about 72 s and CTMT keeps climbing for another
 * 7 minutes, which is the lesson. Both sizes pass the 60 psig design pressure (62.7 and 78.5 psig). How far above 60 psig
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
      parts: [
        { head: 'Recognize the break', rows: [
          // MEASURED 0:03 both seeds: CTMT past 2 psig (0.115 MPa absolute).
          ['0 s', 'A 6-inch steam pipe breaks inside containment.', 'CTMT (containment pressure) starts to rise.',
            { done: { id: 'brk', p: 'containment_pressure_mpa', min: 0.11512 }, hl: ['Containment Pressure'] }],
          // MEASURED 0:09 both seeds, cause si_hi_ctmt_press.
          ['10 s', 'The reactor trips; safety injection starts.', 'On CONTAINMENT PRESSURE HIGH.',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true, after: 'brk', and: { p: 'scrammed', v: true } }, hl: ['ECCS', 'HPI'] }],
          ['1 min', 'Press SHUT on the MSIV (main steam isolation valve).', 'It would shut itself near 70 s.',
            { act: true, done: { id: 'msiv', p: 'msiv_open', v: false, after: 'brk' }, hl: ['MSIV'] }],
          // MEASURED 1:41: spray flowing. The high-high signal came at 1:13 (30 psig); the fans run from SI.
          ['2 min', 'Containment spray starts.', 'Its signal came at 30 psig; the fan coolers already run.',
            { done: { id: 'spray', p: 'ctmt_spray_active', v: true, after: 'si' }, hl: ['Containment Pressure'] }],
          // MEASURED 2:07: CTMT past 40 psig (0.377 MPa absolute) with the MSIV shut since 1:01; 36.9 kg/s still out 30 s after.
          ['2 min', 'CTMT keeps rising with the MSIV shut.', 'The break is on the generator side of it.',
            { done: { id: 'rise', p: 'containment_pressure_mpa', min: 0.37717, after: 'msiv' }, hl: ['Containment Pressure', 'MSIV'] }]] },
        { head: 'Keep cooling and ride it out', rows: [
          // MEASURED 2:07 (after the rise row). `live`: un-checks if aux feed is blocked or its pumps stop (10:01 on the mistake route).
          ['2 min', 'Leave AFW (auxiliary feed) running.', 'The generator is still the only heat sink.',
            { done: { id: 'afw', p: 'afw_pump_running', v: true, live: true, after: 'rise', and: { p: 'afw_blocked', v: false } }, hl: ['AFW', 'AFW — Block Valve'] }],
          // MEASURED 5:38; peak 62.7 psig (0.533 MPa) at 8:41-8:42, both seeds. UNVERIFIED: the real margin above 60 psig.
          ['6 min', 'CTMT passes 60 psig, the building\'s design pressure.', 'Its real limit above that: not modelled.',
            { done: { id: 'over', p: 'containment_pressure_mpa', min: 0.51501, after: 'rise' }, hl: ['Containment Pressure'] }],
          // MEASURED 12:54 both seeds.
          ['13 min', 'CTMT turns and falls back under 60 psig.', 'Spray and fan coolers remove the heat.',
            { done: { id: 'fall', p: 'containment_pressure_mpa', max: 0.51501, after: 'over' }, hl: ['Containment Pressure'] }],
          // MEASURED 27:27 at 35 psig (0.343 MPa absolute); 32.0-32.1 at 30 min, 27.2-27.3 at 35 min; SG LEVEL 31.6-31.7 % at 30 min.
          ['27 min', 'CTMT is down to 35 psig and still falling.', 'AFW refills the generator.',
            { done: { id: 'low', p: 'containment_pressure_mpa', max: 0.34264, after: 'fall' }, hl: ['Containment Pressure', 'SG Level'] }]] }],
      end: 'Before: AFW blocked at 10 min, the generator boils dry and the plant heats up. After: AFW on, the plant cools.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
