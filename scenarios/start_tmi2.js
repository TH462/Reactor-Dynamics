/* start_tmi2.js — the "Three Mile Island" free-play starting condition (#934). Not a mission:
 * nothing is graded. The service (simulation_service.js `_beginStartScript`) applies `setup` after
 * the free-play lineup; `events` run on plant time after the player presses the Instructor tab's
 * start button (`begin_start_script`). The Instructor tab draws `list`.
 *
 * The AFW (auxiliary feedwater) valve is shut by the board's own command, not the `afw_failure`
 * failure: that one stays listed as active after the player opens the valve and feed is flowing. */
;(function (RD) {
  'use strict';
  function fail(id) { return { action: 'inject_failure', failure_id: id, severity: 1.0 }; }
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.three_mile_island = {
    plant_id: 'pwr2',
    /* The strip chart's starting channels (owner, 2026-12-11), top lane first: the spike, the boil, then
     * the two that part company: PRESSURIZER LEVEL fills while the water really in the system runs out. */
    chart: ['pressure', 'subcool', 'pzr_level', 'inventory'],
    setup: [fail('stuck_porv_open'), fail('porv_indicator_stuck_closed'),
            { action: 'set_afw_block', open: false }],
    events: [{ at: 5, commands: [fail('condensate_polisher_trip'), fail('loss_of_feedwater')] }],
    /* Plant times are MEASURED full stack from the press, seeds 42 and 7 (#934); 1979 times are
     * NUREG/CR-1250 Vol. II Pt 2 App. II.1 (Blueprint/TMI_WALKTHROUGH_PLAN.md section 2). */
    /* A row is [time, what happens, why, { done, hl }]. `done` checks it off against true_state once
     * the accident has begun (simulation_service.js `_checkStartRows`): equal to `v`, or at or past
     * `min` / `max`. It stays checked unless `live`, which follows the plant both ways; `after` waits
     * for a row with one of those `id`s. `hl` is the board labels the row lights under the pointer. */
    list: {
      title: 'Three Mile Island',
      button: 'Start the accident',
      since: 'Since the accident began:',
      show: 'Show the Three Mile Island list',
      intro: '97 % power, with the auxiliary feedwater (AFW) valve shut by mistake. Use 60× for the long waits.',
      parts: [
        { head: 'Recreate the accident', rows: [
          // MEASURED: a turbine trip alone gives the same spike; feed lost with the turbine held on
          // reaches the valve but never the trip. So the turbine is the cause the line names.
          ['0 s', 'The polisher trips.', 'That stops the feed pumps, and the turbine trips with them.',
            { done: { p: 'turbine_tripped', v: true }, hl: ['Polisher Status', 'Feed Pump', 'Turbine Load'] }],
          ['5 s', 'Pressure spikes and the relief valve (PORV) opens.', 'With the turbine stopped, less heat leaves the reactor. The valve sticks open; its lamp reads CLOSED.',
            { done: { p: 'porv_open', v: true }, hl: ['Relief Valve (PORV)', 'PORV Status', 'Plant Pressure'] }],
          ['9 s', 'The reactor trips on high pressure.', 'The open valve could not hold the pressure down.',
            { done: { p: 'scrammed', v: true }, hl: ['Reactor Vessel', 'Plant Pressure'] }],
          ['2½ min', 'ECCS starts by itself.', 'Leave it on for now.',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true }, hl: ['ECCS', 'HPI'] }],
          ['8 min', 'The water boils and the pumps shake.', 'SUBCOOLING MARGIN is 0.',
            { done: { p: 'subcooling_c', max: 0.28 }, hl: ['Subcooling Margin', 'Reactor Coolant Pumps (RCP)'] }],
          ['11 min', 'Press STOP on the ECCS card.', 'The operators feared a full pressurizer would break the plant. (1979: 4½ min.)',
            { done: { id: 'stop', p: 'eccs_pumps_running', v: false, after: 'si' }, hl: ['ECCS — Stop'] }],
          ['1 h 13 min', 'Press OFF on the RCP FLOW card.', 'They stopped the pumps before the shaking wrecked them.',
            { done: { p: 'pump_running', v: false }, hl: ['RCP — Off'] }],
          ['1 h 20 min', 'The core uncovers.', 'PRESSURIZER LEVEL reads 100 %, so they thought they had too much water.',
            { done: { p: 'core_uncovered_frac', min: 0.001 }, hl: ['Reactor Vessel', 'Pressurizer Level'] }],
          ['1 h 37 min', 'The fuel is damaged.', '',
            { done: { p: 'fuel_damaged', v: true }, hl: ['Reactor Vessel'] }]] },
        { head: 'Recover: start by 1 h 25 min to save the core', rows: [
          ['1', 'Close the PORV block valve:', 'click the valve left of the PORV. (1979: 2 h 18 min.)',
            { done: { id: 'block', p: 'block_valve_open', v: false, live: true }, hl: ['PORV Block Valve'] }],
          ['2', 'Open the AFW valve:', 'click the valve above the AFW card. (1979: 8 min.)',
            { done: { p: 'afw_blocked', v: false, live: true }, hl: ['AFW — Block Valve'] }],
          ['3', 'Press START on the ECCS card.', 'It cannot push water in above 1,390 psi. The AFW lowers pressure in about 10 minutes; water covers the core within 20.',
            { done: { p: 'eccs_pumps_running', v: true, live: true, after: ['stop', 'block'] }, hl: ['ECCS — Start'] }]] }]
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
