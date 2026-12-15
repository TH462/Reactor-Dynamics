/* start_slb_outside.js — the "Steam break outside containment" free-play start (owner ruling 2026-12-14: "When done
 * with the steam leaks, create scenerios for both leak locations"). Not a mission: nothing is graded. Same machinery
 * as start_sbloca.js (simulation_service.js `_beginStartScript`, `_stepStartScript`, `_checkStartRows`); the
 * Instructor tab draws `list`. Not a historical event. Its twin is start_slb_inside.js: the same 6-inch break, the
 * other side of the valve.
 *
 * THE SHAPE: Manuals/07 PWR-E19 location (ii), downstream of the main steam isolation valve (MSIV), in the turbine
 * building. A break this size is the operator's to isolate: "Steam line breaks which result in < 1.50E6 lbm/hr do not
 * require automatic action to isolate" (Ginna TS Bases B 3.3.2 Function 4d, ML20339A221, as quoted in 07 E19 step 2).
 * Recognize it (STEAM FLOW high after the trip while the turbine's STEAM reads 0 %, CTMT near 1 psig), shut the MSIV,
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
      parts: [
        { head: 'Recognize the break', rows: [
          // MEASURED: STEAM FLOW past 110 % at 0:0X.
          ['0 s', 'A 6-inch steam pipe breaks in the turbine building.', 'STEAM FLOW jumps past 110 %.',
            { done: { id: 'brk', p: 'steam_out_total', min: 1.1 }, hl: ['Steam Flow'] }],
          // MEASURED 0:28 both seeds, high flux (peak 115.4 %).
          ['30 s', 'Power rises as the water cools. The reactor trips.', 'On high power, near 115 %.',
            { done: { id: 'trip', p: 'scrammed', v: true, after: 'brk' }, hl: ['Reactor Power'] }],
          // MEASURED: the turbine's STEAM at 0 with STEAM FLOW above 20 % and CTMT under 2 psig.
          ['30 s', 'STEAM FLOW stays near 30 %; the turbine\'s STEAM reads 0 %.', 'CTMT holds near 1 psig: the leak is outside.',
            { done: { id: 'tell', p: 'steam_flow_normalized', max: 0.005, after: 'trip', and: [{ p: 'steam_out_total', min: 0.2 }, { p: 'containment_pressure_mpa', max: 0.11512 }] },
              hl: ['Steam Flow', 'Turbine Steam Flow', 'Containment Pressure'] }],
          ['1 min', 'Press SHUT on the MSIV (main steam isolation valve).', 'The break is past it: the valve cuts it off.',
            { act: true, done: { id: 'msiv', p: 'msiv_open', v: false, after: 'brk' }, hl: ['MSIV'] }],
          // MEASURED: STEAM FLOW under 1 % within 15 s of the press.
          ['1 min', 'STEAM FLOW falls to 0. The break has stopped.', 'MSIV SHUT sounds; the generator is bottled.',
            { done: { id: 'stop', p: 'steam_out_total', max: 0.01, after: 'msiv' }, hl: ['Steam Flow'] }]] },
        { head: 'Feed and hold the bottled generator', rows: [
          // MEASURED: the steam pressure gauge past 1,060 psi.
          ['5 min', 'Steam pressure climbs until the ADV (atmospheric dump) opens.', 'SG PRESS HI sounds; the ADV holds it.',
            { done: { id: 'adv', p: 'steam_pressure_mpa', min: 7.3085, after: 'stop' }, hl: ['SG Pressure', 'ADV'] }],
          // MEASURED: SG LEVEL falls into the AFW band and the AFW valve opens again.
          ['14 min', 'AFW (auxiliary feed) feeds the generator again.', 'It holds SG LEVEL near 35 %.',
            { done: { id: 'feed', p: 'sg_level_pct', max: 38, after: 'adv', and: { p: 'afw_flow_normalized', min: 0.05 } }, hl: ['AFW', 'SG Level'] }],
          // MEASURED: primary pressure back past 2,200 psi on the heaters, Tavg steady.
          ['27 min', 'Primary pressure recovers to 2,200 psi.', 'Tavg holds near 553 °F. The plant is stable.',
            { done: { id: 'stable', p: 'pressure_mpa', min: 15.168, after: 'feed' }, hl: ['Plant Pressure', 'Tavg'] }]] }],
      end: 'Before: left open, the break empties the pressurizer by 2 min 30 s. After: shut at 1 min, it never does.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
