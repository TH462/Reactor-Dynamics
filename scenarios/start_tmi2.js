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
    setup: [fail('stuck_porv_open'), fail('porv_indicator_stuck_closed'),
            { action: 'set_afw_block', open: false }],
    events: [{ at: 5, commands: [fail('condensate_polisher_trip'), fail('loss_of_feedwater')] }],
    /* Plant times are MEASURED full stack from the press, seeds 42 and 7 (#934); 1979 times are
     * NUREG/CR-1250 Vol. II Pt 2 App. II.1 (Blueprint/TMI_WALKTHROUGH_PLAN.md section 2). */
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
          ['0 s', 'The polisher trips.', 'That stops the feed pumps, and the turbine trips with them.'],
          ['5 s', 'Pressure spikes and the relief valve (PORV) opens.', 'With the turbine stopped, less heat leaves the reactor. The valve sticks open; its lamp reads CLOSED.'],
          ['9 s', 'The reactor trips on high pressure.', 'The open valve could not hold the pressure down.'],
          ['2½ min', 'ECCS starts by itself.', 'Leave it on for now.'],
          ['8 min', 'The water boils and the pumps shake.', 'SUBCOOLING MARGIN is 0.'],
          ['11 min', 'Press STOP on the ECCS card.', 'The operators feared a full pressurizer would break the plant. (1979: 4½ min.)'],
          ['1 h 13 min', 'Press OFF on the RCP FLOW card.', 'They stopped the pumps before the shaking wrecked them.'],
          ['1 h 20 min', 'The core uncovers.', 'PRESSURIZER LEVEL reads 100 %, so they thought they had too much water.'],
          ['1 h 37 min', 'The fuel is damaged.', '']] },
        { head: 'Recover: start by 1 h 25 min to save the core', rows: [
          ['1', 'Close the PORV block valve:', 'click the valve left of the PORV. (1979: 2 h 18 min.)'],
          ['2', 'Open the AFW valve:', 'click the valve above the AFW card. (1979: 8 min.)'],
          ['3', 'Press START on the ECCS card.', 'It cannot push water in above 1,390 psi. The AFW lowers pressure in about 10 minutes; water covers the core within 20.']] }]
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
