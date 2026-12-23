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
  var HURT = { p: 'fuel_damaged', v: true };   // the steps only a damaged core needs
  RD.FREE_PLAY_STARTS = RD.FREE_PLAY_STARTS || {};
  RD.FREE_PLAY_STARTS.three_mile_island = {
    plant_id: 'pwr2',
    /* The strip chart's starting channels (owner, 2026-12-11), top lane first: the spike, the boil, then
     * the two that part company: PRESSURIZER LEVEL fills while the water really in the system runs out. */
    chart: ['pressure', 'subcool', 'pzr_level', 'inventory'],
    /* A repair tag hung over the AFW valve (the board's tag prop) until the player lifts it (owner, 2026-12-11). Display only.
     * Quote: NUREG/CR-1250 Vol. I (Rogovin), the narrative of the first minutes. */
    tag: { tip: 'A repair tag hangs over this valve\'s lamp. Click to lift it. In 1979 an operator "flips up a tag which is hiding the panel light for the second 12 valve and exclaims, \'They are both closed.\'" (NUREG/CR-1250, Vol. I)' },
    /* THE CORE FLOOD TANKS (accumulators) START OPEN, as at power in 1979 *(OWNER, 2026-12-23: "in the TMI scenario, why does the
     * accumulator valve start closed?")*. "During operation, the tanks are open to the reactor vessel" (NUREG/CR-1250 Vol. II Pt 2, p. 329).
     * Until 2026-12-23 they started shut on one sentence of the same volume, "At some time before this incident occurred, the core flood
     * tanks had been valved off" (p. 324). The men who shut them say DURING it. Auxiliary operator Laudermilch (NRC interview, ML19242D907):
     * "there was a breaker, two valves that he needed open and he needed them open real quick. They were the [core] flood valves, CF[V]
     * 1A and 1B ... The breakers are normally locked open on those ... So I took off ... and closed the breakers"; "I cut the breakers
     * before I lined up for the emergency boration ... make it 20 minutes to a half an hour before that" (boration: 1 h 42 min). NRC to Ross
     * (ML19242D911): "Early in the morning ... the locks removed and the breakers closed and the core flood tank valve was closed". The
     * same report, p. 563: "It appears that the CFT isolation valves were closed early in the accident". The hour is not settled (30 min to
     * 1 h 20 min), so no step; the valve's hover text says it. MEASURED seed 42, valve open: the list's route is unchanged and the tanks
     * never discharge to 16½ h (lowest PRIMARY PRESSURE about 925 psig, tanks 665 psi). */
    setup: [fail('stuck_porv_open'), fail('porv_indicator_stuck_closed'),
            { action: 'set_afw_block', open: false }],
    events: [{ at: 5, commands: [fail('condensate_polisher_trip'), fail('loss_of_feedwater')] }],
    /* Plant times are MEASURED full stack from the press, seeds 42 and 7 (#934); 1979 times are
     * NUREG/CR-1250 Vol. II Pt 2 App. II.1 (Blueprint/TMI_WALKTHROUGH_PLAN.md section 2). */
    /* A row is [time, what happens, why, { done, hl }]. `done` checks it off against true_state once
     * the accident has begun (simulation_service.js `_checkStartRows`): equal to `v`, or at or past
     * `min` / `max`, and `and` (the same shape) too if given. It stays checked unless `live`, which follows the plant both ways until a later row on the same value checks
     * after it (START then STOP: the list reversed it, so it stays checked; simulation_service.js `reversed`); `after` waits
     * for a row with one of those `id`s. `hl` is the board labels the row lights under the pointer. A step the player takes
     * (`act`) still open past its printed time plus 1 min or 10 % turns amber (RD.startRowDue, owner 2026-12-15); `due: false`
     * exempts a step cued on the plant rather than the clock. `cue` (conditions shaped like `done`, all of them): the step's card lights only once the reading is
     * there; `only`: the step applies only while this holds, and is stepped over otherwise (ui/app.js renderStartList). */
    list: {
      title: 'Three Mile Island',
      /* rev 2 (text review 2026-12-15): the boil row moved below the two 8 min steps, the fuel row below the block valve.
       * rev 3 (#956 critic round 1, 2026-12-18): the fuel row (2 h 11 min) back ABOVE the block valve (2 h 18 min), the last row
       * of "Recreate the accident" -- time order, and Rogovin puts the damage before the block valve. Fuel 10 -> 9, block 9 -> 10.
       * rev 4 (#972, 2026-12-23): the 75 % STOP and the heater row out, the 1979 order after 3 h 20 min in; RCP ON 14 -> 17, the heater row -> none.
       * A save stores checked rows by number; an older save renumbers old index -> new (simulation_service.js renumberDone). */
      rev: 4, renumber: { 1: [0, 1, 2, 3, 6, 4, 5, 7, 8, 9, 10, 11, 12, null, 17], 2: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 9, 11, 12, null, 17], 3: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, null, 17] },
      button: 'Start the accident',
      show: 'Show the Three Mile Island list',
      parts: [
        { head: 'Recreate the accident', rows: [
          // MEASURED: a turbine trip alone gives the same spike; feed lost with the turbine held on
          // reaches the valve but never the trip. So the turbine is the cause the line names.
          ['0 s', 'The CONDENSATE POLISHER trips.', 'Feed pumps and turbine trip.',
            { done: { p: 'turbine_tripped', v: true }, hl: ['Polisher Status', 'Feed Pump', 'Turbine Load'] }],
          ['5 s', 'PRIMARY PRESSURE spikes; the relief valve (PORV) opens by itself.', 'It sticks open; lamp reads CLOSED.',
            { done: { p: 'porv_open', v: true }, hl: ['Relief Valve (PORV)', 'PORV Status', 'Plant Pressure'] }],
          ['9 s', 'The reactor trips by itself.', '',
            { done: { p: 'scrammed', v: true }, hl: ['Reactor Vessel', 'Plant Pressure'] }],
          ['2½ min', 'ECCS (emergency cooling) starts by itself.', '',
            { done: { id: 'si', p: 'eccs_pumps_running', v: true }, hl: ['ECCS', 'HPI'] }],
          ['8 min', 'Click the yellow tag above AFW FLOW, then the valve.', 'In 1979 a tag hid its lamp.',
            { act: true, done: { p: 'afw_blocked', v: false, live: true }, hl: ['AFW — Block Valve'] }],
          // MOVED from 11 min (#140, 2026-12-14): two high-head pumps put an 11-minute STOP's fuel damage 7 min past NUREG/CR-1250.
          // 1979: Kemeny (ML12167A050) "About 2½ minutes after the HPI pumps began working, Frederick shut one down and reduced
          // the flow of the second to less than 100 gallons per minute" -- throttled, not stopped. MEASURED: a full STOP at 4½ min
          // uncovers at 96.5 min, 5.5 min before the window. HYPOTHESIS, NOT TESTED: it is early because a whole STOP also removes
          // the pump 1979 only throttled (this plant has one On / Off control; no throttled ride was made). STOP at 8 min (STOP 4½ / 5½ / 6½ / 7½ / 8:
          // uncovered 96.5 / 97.0 / 99.0 / 101.0 / 102.5 min) is the earliest whole STOP inside 102-112.
          // SUPERSEDED BY #956 (2026-12-18): those uncover times rode the manometer-froth defect. MEASURED now on this list's route
          // (seeds 4660 / 42): STOP 4½ / 8 / 10 / 11 / 13 / 15 uncovers at 82.9 / 89.0 / 95.1 / 98.2 / 104.4 / 108.9 min and damages
          // at 124.2 / 130.8 / 137.3 / 140.6 / 146.4 / 151.3; no whole STOP before 13 min uncovers inside 102-112 with the pumps off
          // at 1 h 13 min, and every STOP damages the fuel. The 8 min cue is kept pending the owner's RCP-time ruling.
          ['8 min', 'Press STOP on the ECCS card.', 'The crew feared a full pressurizer (1979: 4½ min).',
            { act: true, done: { id: 'stop', p: 'eccs_pumps_running', v: false, after: 'si' }, hl: ['ECCS — Stop'] }],
          // MOVED below the two 8 min steps (text review 2026-12-15: it ticked after them). MEASURED seeds 42 / 7, AFW and STOP at
          // 8:00: SUBCOOLING MARGIN reads 6.4 / 6.0 degF at 8:00 and 0 at 8:35 (the row ticks 8:35). Off the route: ECCS never
          // stopped, 9:40; STOP at 4½ min, 7:25.
          ['8½ min', 'Water boils; pumps shake (cavitation).', 'SUBCOOLING MARGIN: 0.',
            { done: { p: 'subcooling_c', max: 0.28 }, hl: ['Subcooling Margin', 'Reactor Coolant Pumps (RCP)'] }],
          ['1 h 13 min', 'Press OFF on the RCP FLOW card.', 'Shaking would wreck the pumps.',
            { act: true, done: { id: 'off', p: 'pump_running', v: false }, hl: ['RCP — Off'] }],
          // #956 (2026-12-18): 1 h 43 min -> 1 h 29 min. MEASURED seeds 42 / 7 on this list's route: uncovered 89.05 / 88.95 min.
          // The old 102.4 min held only because the vessel manometer's flow after the pumps stopped was read as their froth.
          ['1 h 29 min', 'The core uncovers.', 'PRESSURIZER LEVEL reads 100 %; they thought it too full.',
            { done: { p: 'core_uncovered_frac', min: 0.001 }, hl: ['Reactor Vessel', 'Pressurizer Level'] }],
          // MOVED BACK above the block valve (#956 critic round 1, 2026-12-18; rev 3). WAS below it (text review 2026-12-15: it fell 9 min after it). PRE-#956 numbers follow: MEASURED seeds 42 / 7, block valve at
          // 2:18, ECCS still off: damaged 2:26:35 / 2:26:40; block valve never shut, 2:27:10; block valve AND ECCS START at 2:20,
          // never damaged (the core uncovered 1:42:10 to then). So the valve alone does not save it.
          // #956 (2026-12-18): 2 h 27 min -> 2 h 11 min, MEASURED seeds 42 / 7: damaged 130.85 / 130.75 min -- now 7 min BEFORE
          // the block valve, as Rogovin puts it ("Between 5:41 when the last two pumps are turned off and 6:18 when the block
          // valve is closed, the principal core damage begins", NUREG/CR-1250 Vol. I).
          ['2 h 11 min', 'The fuel is damaged.', 'ECCS is still off.',
            { done: { p: 'fuel_damaged', v: true }, hl: ['Reactor Vessel'] }]] },

        // SUPERSEDED BY #956 (2026-12-18) where it gives 102.5 / 147.0-147.5 min: those rode the manometer-froth defect. On this
        // list's route the core now uncovers at 89.0 min and is damaged at 130.8; with the last pumps off at 1 h 41 min (1979, E111)
        // 106.4 and 135.9 (run_start_tmi2's 1979 check). The 1 h 25 min / AFW-never lines below are not re-ridden.
        // 1979's times (NUREG/CR-1250). MEASURED seeds 42 and 7 (2026-12-14, two high-head pumps, STOP at 8 min): with the AFW
        // opened at 8 min the core still uncovers (102.5 min) and the fuel is damaged (147.0-147.5 min; 1979: 102-112 and
        // 140-150); the block valve closed and ECCS started at 1 h 25 min keep it covered. With the AFW never opened (1 h 19½ min,
        // 1 h 34 min), the AFW valve opened with those two at 1 h 25 min re-covers the core by 1 h 46½ min, cladding peak
        // 2,056-2,066 degF (1,124-1,130 degC), no damage.
        { head: 'Recover the plant', rows: [
          ['2 h 18 min', 'Close the PORV block valve:', 'the shut-off left of the PORV.',
            { act: true, done: { id: 'block', p: 'block_valve_open', v: false, live: true }, hl: ['PORV Block Valve'] }],
          // REWORDED (text review 2026-12-15: "which the AFW reaches in about 10 minutes" was the late branch). MEASURED seeds 42 / 7
          // on this list's route: PRIMARY PRESSURE 1,026 psi at 3:20, INJ FLOW at 3:20:05 (1,019-1,020 psi). Late branch (AFW 2 h 50 min,
          // START 3 h): 1,773 psi at 3 h, water first goes in at 3:10:10 at 1,384 psi.
          // THE OVERPOWER ALARM AT 0 % POWER (layman pass 2026-12-15: "Overpower Limit Approaching" at T+3:25:57, power 0.0 %).
          // MEASURED seeds 42 / 7: lit 3:26:02 to 3:40:44 / 3:26:02 to 3:40:53, core heat 1.08 %, loop flow 1.6 %, Thot 529 degF,
          // Tcold 457 degF falling to 401 degF: the injected water cools the cold leg, and the ΔT channel reads 117-202 % of rated.
          // It comes back at each restart below 60 % (seed 42: 8:46-8:52, 13:54-14:01), so the reason sits on the first START.
          // A TRUE ALARM, NOT SILENCED: the rod stop is "loop ΔT > (OPΔT reactor trip setpoint - 3%)" (WTSM 8.1, ML11223A252), loop
          // ΔT alone, and the function "uses the ΔT of each loop as a measure of reactor power" (Ginna TS Bases B 3.3.1 item 6,
          // ML20339A221), true only with the pumps moving the water. In 1979 "the narrow range hot-leg temperatures went offscale
          // high, and cold-leg temperatures went offscale low" shortly after 2 h (NUREG/CR-1250 Vol. II Pt 2, p. 324).
          // #956 (2026-12-18): the core no longer re-covers by itself after the block valve (it did at 2 h 42 min); it is 70 %
          // uncovered at the START and covered again at 3 h 42 min (MEASURED seeds 42 / 7: 222.1 / 222.2 min). The Overpower
          // alarm the old hint explained no longer lights on this route (0 arrivals START to STOP, run_start_tmi2 pins it).
          // #966 (2026-12-20): the OTΔT / OPΔT ROD STOP tiles now arrive on the engine's own rod-stop bistable, which the #846
          // Mode 1-2 gate disarms below P-6 — MEASURED, run_start_tmi2's whole run: 25 / 18 arrivals before, 0 / 0 after; the
          // 0 % power restarts above (8:46, 13:54) no longer light it.
          ['3 h 20 min', 'Press START on the ECCS card.', 'The core is covered again about 22 min later.',
            { act: true, done: { id: 'restart', p: 'eccs_pumps_running', v: true, live: true, after: ['stop', 'block'] }, hl: ['ECCS — Start'] }],
          /* WHAT THE CREW DID NEXT, IN THEIR ORDER AND FOR THEIR REASONS *(OWNER RULING, 2026-12-23: "We don't have to follow their times
           * exactly but we should try to have the same order and reasoning as much as possible.")*. It replaces the STOP at 75 % RCS
           * inventory (a simulator-only graph; 2026-12-11, 2026-12-16) and the heater and letdown band that stop needed.
           * 1979 (NUREG/CR-1250 Vol. II Pt 2, pp. 326-331): 4 h 18 min pumps stopped, "The pressurizer indicated full, and the operators
           * were concerned about full high pressure injection flow coming on with an apparently 'solid' system"; "Actually, a very large part
           * of the RCS was filled with steam and gas ... This condition could have been recognized from the fact that the RCS hot legs were
           * superheated"; back on at 4 h 22 min. 7 h 30 min block valve opened, "to depressurize sufficiently to inject water from the core
           * flood tanks"; 13 h 30 min shut to raise the pressure again; 14 h 43 min one pump stopped at 2275 psig; 15 h 50 min RC-P1A:
           * "Reasonably stable conditions had now, for the first time, been established".
           * MEASURED on this list, seed 42 (run_start_tmi2 re-rides it; seed 7 the same steps at the same minutes): STOP cue 231 min, tile 1,336 psi and 100 %;
           * SUBCOOLING MARGIN 0 three minutes later; it stays 0 to 13½ h with the pressurizer full. Valve open at 7½ h: 1,402 -> 1,302 psi, gas 16.9 ->
           * 0.7 kg; shut at 13½ h: 52 degF 47 min later. RCP ON at 14 h 30 min: 30 min without cavitation, lowest margin 24 degF. Nothing uncovers, no
           * safety lift. With ECCS off the margin then wanes (0 by 18 h), so the STOP row says START again at 0. A saved core (START 1 h 40 min,
           * both seeds): 53 / 55 degF at 2 h 22 min, back to 0 about 70 min after the STOP.
           * LEFT OUT, each with no reason this board shows: the reset at 3 h 30 min (saving borated water: no tank level is modelled), the
           * block valve's openings between 3 h 41 min and 5 h 18 min, and the 1½ h at 2,000-2,200 psig from 5 h 43 min (ECCS here cannot push
           * past about 1,490 psig). Opened earlier (5 h) and shut at 7, 9 or 10½ h, too much gas stays (10, 6.6, 5 kg) and SUBCOOLING MARGIN
           * stays at 0 to 3 degF, so the wait keeps its 1979 length.
           * `only`: a core the player saved has no gas and no crew detour; the list steps over these four to the last two. */
          ['~3 h 50 min', 'PRESSURIZER LEVEL full, over 1,300 psi: press STOP.', 'The crew went by level: too soon (1979: 4 h 18 min).',
            { act: true, only: HURT, cue: [{ p: 'primary_pressure', ch: 'instr', min: 1299.5 / 145.038 }, { p: 'pzr_level', ch: 'instr', min: 98.5 }],
              done: { id: 'stop2', p: 'eccs_pumps_running', v: false, after: 'restart' }, hl: ['ECCS — Stop', 'Plant Pressure', 'Pressurizer Level'], due: false }],
          ['~3 h 55 min', 'SUBCOOLING MARGIN falls to 0: press START.', 'It still boils.',
            { act: true, only: HURT, cue: { p: 'subcooling_margin', ch: 'instr', max: 0.28 }, done: { id: 'restart2', p: 'eccs_pumps_running', v: true, after: 'stop2' }, hl: ['ECCS — Start', 'Subcooling Margin'], due: false }],
          ['~7 h 30 min', 'Open the PORV block valve.', 'Lower pressure lets water in and gas out.',
            { act: true, only: HURT, done: { id: 'vent', p: 'block_valve_open', v: true, after: 'restart2' }, hl: ['PORV Block Valve', 'Plant Pressure'], due: false }],
          ['~13 h 30 min', 'Close the block valve.', 'Higher pressure collapses the steam.',
            { act: true, only: HURT, done: { id: 'shut2', p: 'block_valve_open', v: false, after: 'vent' }, hl: ['PORV Block Valve', 'Plant Pressure'], due: false }],
          /* THE TWO-GAUGE RULE, written after 1979. IE Bulletin 79-06A item 7.b(2): injection stays on until the loop temperatures are "at least
           * 50 degrees below the saturation temperature". Ginna ES-1.1 Rev 8 (ML17263A200) stops it on subcooling, "PRZR level GREATER THAN 5%
           * [30% adverse CNMT]", pressure "STABLE OR INCREASING" and a fed steam generator. Graded at 45 degF on the tile, so a press at a
           * reading of 50 counts. A saved core comes here straight from START (`after: 'restart'`). */
          ['~14 h 20 min', 'SUBCOOLING MARGIN over 50 °F, PRESSURIZER LEVEL over 30 %: press STOP.', 'The rule since 1979; START again at 0.',
            { act: true, cue: [{ p: 'subcooling_margin', ch: 'instr', min: 49.5 / 1.8 }, { p: 'pzr_level', ch: 'instr', min: 30 }],
              done: { id: 'stop3', p: 'eccs_pumps_running', v: false, after: 'restart', and: [{ p: 'subcooling_margin', ch: 'instr', min: 25 }, { p: 'pzr_level', ch: 'instr', min: 29 }] },
              hl: ['ECCS — Stop', 'Subcooling Margin', 'Pressurizer Level'], due: false }],
          ['~14 h 30 min', 'Press ON on the RCP FLOW card.', 'It no longer shakes (1979: 15 h 50 min).',
            { act: true, done: { id: 'rcp_on', p: 'pump_running', v: true, live: true, after: 'restart' }, hl: ['RCP — On'] }]] }],
          // AFTER THE ECCS RESTART, NOT AFTER THE PUMPS STOP (#955, owner playtest mxsyilq2): with `after: 'off'` a pump bumped
          // back on mid-accident (his 80.1 min, before any recovery) checked this row and RD.startVerdict printed "the fuel was
          // never damaged" for 1.3 min, 70 min before his fuel damage latched (152.7 min). 1979's restart came after injection
          // was back; so does the row now. run_start_tmi2 replays his bump.
      /* THE VERDICT (layman pass 2026-12-15: "The ending gives no verdict"): once RCP ON is checked it replaces `end` (RD.startVerdict).
       * 1979's damage at 140-150 min: NUREG/CR-1250 (the window run_start_tmi2 gates the list's route against).
       * AFW IS IN THE LINE (critic round 1, 2026-12-15): with the AFW never opened the block valve and ECCS START at 1 h 25 min
       * or 1 h 40 min do not save it (uncovered 1:19:30, damaged 1:34:00, seeds 42 and 7); with the AFW at 8 min, 1 h 40 min
       * does. run_start_tmi2 rides both. The `end` line says the same. */
      verdict: { after: 'rcp_on', cases: [
        { if: { p: 'fuel_damaged', v: true }, text: 'Result: fuel damaged, as in 1979. AFW at 8 min, block valve and ECCS START by 1 h 40 min save the core.' },
        { text: 'Result: the fuel was never damaged. In 1979 it was damaged by about 2½ h.' }] },
      /* Text review 2026-12-15. MEASURED seed 42: on this list's route (AFW at 8 min) the block valve shut and ECCS START at
       * 1 h 40 min keep the core covered (at 2 h 20 min it uncovers 1:42:10 but the fuel is never damaged); with the AFW never
       * opened, those two alone at 1 h 15 min do not (uncovered 1:19:15, damaged 1:33:35: pressure stays above the pumps' head),
       * all three at 1 h 25 min save the fuel, all three at 1 h 40 min do not (damaged 1:33:35). Hence AFW in the line. */
      /* MEASURED post-heat-sinks 2026-12-15, list route seeds 42 / 7: uncovered 1:41:40 / 1:41:55, damaged 2:26:30 / 2:26:40;
       * block valve shut and ECCS START at 1 h 40 min: never uncovers either seed (at 1 h 45 min: uncovers 1:41:40, never damaged). */
      end: 'ECCS off damaged the fuel. AFW at 8 min, block valve and ECCS START by 1 h 40 min save the core; then do the last two steps.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
