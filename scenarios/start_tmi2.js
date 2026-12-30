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
  /* The crew's detour (rows 12-15) is for a damaged core, not melted, with gas left in the loop or still boiling: a core the player saved
   * goes straight to the last three steps. The margin alone does not say so: MEASURED seed 7, cold injection read 50 degF for a minute at
   * 3 h 48 min with 19.7 kg of gas in the loop. A melted core gets no step after ECCS START (`verdict`, below). */
  var WHOLE = { p: 'melted', v: false }, DETOUR = [{ p: 'fuel_damaged', v: true }, WHOLE, { any: [{ p: 'rcs_h2_kg', min: 6.6 }, { p: 'subcooling_margin', ch: 'instr', max: 49.5 / 1.8 }] }];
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
     * tanks had been valved off" (p. 324). The man who closed their breakers says it was DURING it. Auxiliary operator Laudermilch (NRC interview, ML19242D907):
     * "there was a breaker, two valves that he needed open and he needed them open real quick. They were the [core] flood valves, CF[V]
     * 1A and 1B ... The breakers are normally locked open on those ... So I took off ... and closed the breakers"; "I cut the breakers
     * before I lined up for the emergency boration ... make it 20 minutes to a half an hour before that" (boration: 1 h 42 min). NRC to Ross
     * (ML19242D911): "Early in the morning ... the locks removed and the breakers closed and the core flood tank valve was closed"; Ross himself: "I don't recall shutting the valves or the reason for doing that". The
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
     * there; `only` (one or an array, all of them): the step applies only while this holds, and is stepped over otherwise (ui/app.js renderStartList).
     * `line`: the step in one or two lines for the phone's bar, written by hand beside the full words and with their numbers, never cut from them; `tab`: the tab its button stands on (test/run_start_row_time.js, run_start_short_line.js, verify_phone_cover_ui.js).
     * `stops`: alarms that belong to the row. While it is due, each stops the clock when it first comes in, on a lit board too, and then not again (simulation_service.js `_rowStops`).
     * `{ clock: s }` in a `cue`: at or past `s` plant seconds since the accident began. */
    list: {
      title: 'Three Mile Island',
      /* rev 2 (text review 2026-12-15): the boil row moved below the two 8 min steps, the fuel row below the block valve.
       * rev 3 (#956 critic round 1, 2026-12-18): the fuel row (2 h 11 min) back ABOVE the block valve (2 h 18 min), the last row
       * of "Recreate the accident" -- time order, and Rogovin puts the damage before the block valve. Fuel 10 -> 9, block 9 -> 10.
       * rev 4 (#972, 2026-12-23): the 75 % STOP and the heater row out, the 1979 order after 3 h 20 min in; RCP ON 14 -> 17, the heater row -> none.
       * rev 5 (2026-12-23): HEATER AUTO in at 16; the last STOP 16 -> 17, RCP ON 17 -> 18.
       * A save stores checked rows by number; an older save renumbers old index -> new (simulation_service.js renumberDone). */
      rev: 5, renumber: { 1: [0, 1, 2, 3, 6, 4, 5, 7, 8, 9, 10, 11, 12, null, 19], 2: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 9, 11, 12, null, 19], 3: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, null, 19], 4: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 19] },
      button: 'Start the accident',
      show: 'Show the Three Mile Island list',
      parts: [
        { head: 'Recreate the accident', rows: [
          // MEASURED: a turbine trip alone gives the same spike; feed lost with the turbine held on
          // reaches the valve but never the trip. So the turbine is the cause the line names.
          ['0 s', 'The CONDENSATE POLISHER trips.', 'This filter cleans the water that is pumped to the steam generator. When it trips (shuts off), the main feed pumps and the turbine shut off too.',
            { line: 'Watch the main feed pumps and the turbine stop.', done: { p: 'turbine_tripped', v: true }, hl: ['Polisher Status', 'Feed Pump', 'Turbine Load'] }],
          ['5 s', 'Primary pressure jumps, and the relief valve (PORV) opens.', 'It should shut again when the pressure falls, but it sticks open, and from now on the plant loses water through it. Relief valve reads CLOSED all the same.',
            { line: 'Watch Primary pressure jump. The relief valve (PORV) opens and sticks open.', done: { p: 'porv_open', v: true }, hl: ['Relief Valve (PORV)', 'PORV Status', 'Plant Pressure'] }],
          ['9 s', 'The reactor trips by itself.', 'The control rods drop in and stop the chain reaction. The fuel still makes heat, about 6 % of full power at first, and water has to carry it away.',
            { line: 'Watch the control rods drop in: the reactor trips by itself.', done: { p: 'scrammed', v: true }, hl: ['Reactor Vessel', 'Plant Pressure'] }],
          // RE-TIMED 2026-12-23 on the plant whose pressurizer loses heat and drains (lane/phys). MEASURED seeds 42 / 7 / 4660, plant minutes: ECCS starts 2.8
          // (was 2.5), the margin reads 0 at 9.5 (8.6), the core uncovers 87.2 (89.0) and is damaged 128.7-129.3 (130.8). Older times below are history.
          ['3 min', 'Safety injection (ECCS) starts by itself.', 'Primary pressure has fallen to about 1,700 psi, because water leaves through the relief valve. Safety injection pumps cold water into the reactor to replace it. The pumps run, but they cannot add water until Primary pressure is under 1,400 psi, at about 5 min.',
            { line: 'Watch Primary pressure fall to about 1,700 psi. Then Safety injection starts by itself.', done: { id: 'si', p: 'eccs_pumps_running', v: true }, hl: ['ECCS', 'HPI', 'Plant Pressure'] }],
          ['8 min', 'Open the auxiliary feed valve. Secondary tab: click the yellow tag, then press OPEN beside Valve.', 'This valve was left shut before the accident, so the steam generator got no water after the main feed pumps stopped. It needs water to take heat out of the reactor. The 1979 crew found the shut valve and opened it at 8 min.',
            { line: 'At 8 min, tap the yellow tag, then press OPEN: the auxiliary feed valve.', tab: 'Secondary', act: true, done: { p: 'afw_blocked', v: false, live: true }, hl: ['AFW — Block Valve', 'SG Level'] }],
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
          ['8 min', 'Emergency tab: press STOP under Safety injection. If the button then reads CONFIRM?, press it again within 3 s.', 'This is the mistake of 1979, when the crew stopped one pump at about 4½ min and cut the other to under 100 gpm. The pressurizer is the tank that holds the plant\'s pressure, with water below and steam above. The crew saw Pressurizer level rise, believed the whole system was filling up with water, and feared they would lose control of the pressure. But water was still leaving through the stuck relief valve, and safety injection was there to replace it.',
            { line: 'At 8 min, press STOP under Safety injection. If it reads CONFIRM?, press it again.', tab: 'Emergency', act: true, done: { id: 'stop', p: 'eccs_pumps_running', v: false, after: 'si' }, hl: ['ECCS — Stop', 'Pressurizer Level'] }],
          // MOVED below the two 8 min steps (text review 2026-12-15: it ticked after them). MEASURED seeds 42 / 7, AFW and STOP at
          // 8:00: SUBCOOLING MARGIN reads 6.4 / 6.0 degF at 8:00 and 0 at 8:35 (the row ticks 8:35). Off the route: ECCS never
          // stopped, 9:40; STOP at 4½ min, 7:25.
          ['9½ min', 'The water boils, and the coolant pump shakes.', 'Subcooling is how far the water is below boiling, and it reads 0. The pump now has to move steam with the water. The steam also pushes water up into the pressurizer, so its level reads 100 % by about 15 min.',
            { line: 'Watch Subcooling fall to 0: the water boils.', done: { p: 'subcooling_c', max: 0.28 }, hl: ['Subcooling Margin', 'Reactor Coolant Pumps (RCP)', 'Pressurizer Level'] }],
          ['1 h 13 min', 'Emergency tab: press OFF beside Coolant pump.', 'The steam in the water shakes the pump hard enough to wreck it, so the 1979 crew switched theirs off. With no flow, the steam collects at the top of the reactor and the water sinks toward the fuel.',
            { line: 'At 1 h 13 min, press OFF beside Coolant pump.', tab: 'Emergency', act: true, done: { id: 'off', p: 'pump_running', v: false }, hl: ['RCP — Off'] }],
          // #956 (2026-12-18): 1 h 43 min -> 1 h 29 min. MEASURED seeds 42 / 7 on this list's route: uncovered 89.05 / 88.95 min.
          // The old 102.4 min held only because the vessel manometer's flow after the pumps stopped was read as their froth.
          // #976 (2026-12-28), the same eight seeds: uncovered 1 h 28 min, damaged 2 h 10 min on every one (1 h 27 and 2 h 9 before).
          ['1 h 28 min', 'The core uncovers: the water falls below the top of the fuel.', 'Water has left through the relief valve for almost an hour and a half, and far too little came in to replace it. Pressurizer level still reads 100 %, because steam in the loop (the pipes between the reactor and the steam generator) holds the water up there.',
            { line: 'Watch the water in the reactor fall below the top of the fuel.', done: { p: 'core_uncovered_frac', min: 0.001 }, hl: ['Reactor Vessel', 'Pressurizer Level'] }],
          // MOVED BACK above the block valve (#956 critic round 1, 2026-12-18; rev 3). WAS below it (text review 2026-12-15: it fell 9 min after it). PRE-#956 numbers follow: MEASURED seeds 42 / 7, block valve at
          // 2:18, ECCS still off: damaged 2:26:35 / 2:26:40; block valve never shut, 2:27:10; block valve AND ECCS START at 2:20,
          // never damaged (the core uncovered 1:42:10 to then). So the valve alone does not save it.
          // #956 (2026-12-18): 2 h 27 min -> 2 h 11 min, MEASURED seeds 42 / 7: damaged 130.85 / 130.75 min -- now 7 min BEFORE
          // the block valve, as Rogovin puts it ("Between 5:41 when the last two pumps are turned off and 6:18 when the block
          // valve is closed, the principal core damage begins", NUREG/CR-1250 Vol. I).
          ['2 h 10 min', 'The fuel rods are damaged.', 'Each rod is a thin metal tube filled with fuel. Without water around them the tubes get so hot that their metal reacts with steam. The tubes break, and the reaction makes hydrogen gas, which collects in the loop. Safety injection is still off.',
            { line: 'Watch the reactor until about 2 h 10 min: the fuel is damaged.', done: { p: 'fuel_damaged', v: true }, hl: ['Reactor Vessel'] }]] },

        // SUPERSEDED BY #956 (2026-12-18) where it gives 102.5 / 147.0-147.5 min: those rode the manometer-froth defect. On this
        // list's route the core now uncovers at 89.0 min and is damaged at 130.8; with the last pumps off at 1 h 41 min (1979, E111)
        // 106.4 and 135.9 (run_start_tmi2's 1979 check). The 1 h 25 min / AFW-never lines below are not re-ridden.
        // 1979's times (NUREG/CR-1250). MEASURED seeds 42 and 7 (2026-12-14, two high-head pumps, STOP at 8 min): with the AFW
        // opened at 8 min the core still uncovers (102.5 min) and the fuel is damaged (147.0-147.5 min; 1979: 102-112 and
        // 140-150); the block valve closed and ECCS started at 1 h 25 min keep it covered. With the AFW never opened (1 h 19½ min,
        // 1 h 34 min), the AFW valve opened with those two at 1 h 25 min re-covers the core by 1 h 46½ min, cladding peak
        // 2,056-2,066 degF (1,124-1,130 degC), no damage.
        { head: 'Recover the plant', rows: [
          ['2 h 18 min', 'Emergency tab: press CLOSE beside Block valve.', 'It stands in the same pipe as the stuck relief valve, so shutting it stops the leak. The water that is lost does not come back by itself.',
            { line: 'At 2 h 18 min, press CLOSE beside Block valve.', tab: 'Emergency', act: true, done: { id: 'block', p: 'block_valve_open', v: false, live: true }, hl: ['PORV Block Valve'] }],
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
          // 1979: "At 3 hours 20 minutes, the ES were manually initiated by the operator ... The reason for actuation of the ES was the rapidly dropping RCS pressure" (NUREG/CR-1250 Vol. II Pt 2).
          ['3 h 20 min', 'Emergency tab: press START under Safety injection.', 'The leak is shut, so the water that the pumps add now stays in. It covers the fuel again after about 20 min. The 1979 crew started it at this time, an hour after they first shut the block valve, because the pressure was dropping fast.',
            { line: 'At 3 h 20 min, press START under Safety injection.', tab: 'Emergency', act: true, done: { id: 'restart', p: 'eccs_pumps_running', v: true, live: true, after: ['stop', 'block'] }, hl: ['ECCS — Start'] }],
          /* WHAT THE CREW DID NEXT, IN THEIR ORDER AND FOR THEIR REASONS *(OWNER RULING, 2026-12-23: "We don't have to follow their times
           * exactly but we should try to have the same order and reasoning as much as possible.")*. It replaces the STOP at 75 % RCS
           * inventory (a simulator-only graph; 2026-12-11, 2026-12-16) and the heater and letdown band that stop needed.
           * 1979 (NUREG/CR-1250 Vol. II Pt 2, pp. 326-331): 4 h 18 min pumps stopped, "The pressurizer indicated full, and the operators
           * were concerned about full high pressure injection flow coming on with an apparently 'solid' system"; "Actually, a very large part
           * of the RCS was filled with steam and gas ... This condition could have been recognized from the fact that the RCS hot legs were
           * superheated"; back on at 4 h 22 min. 7 h 30 min block valve opened, "to depressurize sufficiently to inject water from the core
           * flood tanks"; 13 h 30 min shut to raise the pressure again; 14 h 43 min one pump stopped at 2275 psig; 15 h 50 min RC-P1A:
           * "Reasonably stable conditions had now, for the first time, been established".
           * Before that stop, 14 h 25 min: "Pressurizer heater groups 1 and 2 returned to service" (event 329; pressure 852 psig at 14 h, 2080 at 14 h 39 min).
           * MEASURED 2026-12-23, full stack, following the list. STOP cue 231 min, tile 1,388 psi and 100 %; SUBCOOLING MARGIN 0 three minutes later; it stays
           * 0 to 7 h 30 min with the pressurizer full and INJ FLOW between 0 and 11 gpm. Block valve open: 1,401 -> 1,302 psi, INJ FLOW about 28 gpm (both on the 355 gpm scale, 2026-12-27),
           * gas 16.9 -> 6.6 kg at 10 h 31 min.
           * WHEN TO SHUT IT is the gas left in the loop, not the hour: shut with 10 kg left, the heaters fill the pressurizer and the safety valves lift
           * 190 times by 22 h; with 6.6 kg or less the plant settles at 2,245 psi and 105 degF of margin. The gas goes to containment, so the board shows
           * it: CTMT H2 HI (4.1 %) lights as the loop reaches 5.7 to 6.6 kg; the cue asks for both. Graded on the loop's gas (a truth value no gauge reads, as `fuel_damaged` is) because a
           * core that vented before the block valve was shut lights the alarm early. 1979 shut it at 13 h 30 min. Shut sooner, the row stays open and
           * the block valve row above un-checks (`live`): open it again.
           * HEATER AUTO: the safety injection signal shed the heaters and nothing brings them back (NUREG-0737 II.E.3.1). Without them the
           * margin is 0 again and the pump cavitates about 3 h after the last STOP, for ever. With them, pressed right after the valve shuts, no
           * restart, no cavitation and no safety lift for ten hours; pressurizer spray is never on while the pump is off.
           * SUPERSEDED the same day where it differs, on the plant whose pressurizer loses heat and drains (lane/phys). MEASURED seeds 42 / 7 / 4660, each step at its
           * time or its cue: STOP 3 h 51, START 3 h 54, open 7 h 30, shut 10 h 5 / 10 h 2 / 10 h 5 (4.10 % in containment, 6.5 kg left), last STOP 11 h 15 / 11 h 22 / 11 h 15, RCP ON a minute
           * later; then ten hours at 2,225-2,233 psi from the fourth, lowest margin 78 degF, no lift, no cavitation. HEATER never pressed: margin 0 and no STOP cue to 20 h.
           * `keep` on the heater row: about an hour after AUTO the level dips under 17 % for about 50 s, the plant cuts the heaters and gives them back; the row un-checked and lit its card.
           * THE GAS LIMIT IS 9 KG, NOT 6.6 (review of 1.12.3-rc1: a player who shut it at the alarm, as the row says, got no tick and the open row came undone). MEASURED full stack, block valve shut on time and 17, 22, 27, 29, 30 and 32 min late,
           * seeds 42 / 7: at the alarm's arrival 6.5 to 6.8 kg are left, whatever the route; 32 min late (8.9 kg at 30, no alarm yet) the alarm stands before the valve is opened, with 8.2 kg left, because the rest went out before the block valve was shut.
           * Shut there at once after the opening: no lift, no cavitation, 2,226-2,233 psi ten hours on.
           * The 190 safety lifts above, shut with 10 kg left, do not come on this plant: shut on time with 10, 9, 8 and 7 kg left, seeds 42 / 7, then HEATER AUTO, STOP and RCP ON: no lift in ten hours, lowest margin 28 degF at 10 kg, 36 at 9.
           * LEFT OUT, each with no reason this board shows: the reset at 3 h 30 min (saving borated water: no tank level is modelled), the
           * block valve's openings between 3 h 41 min and 5 h 18 min, the 1½ h at 2,000-2,200 psig from 5 h 43 min (ECCS here cannot push
           * past about 1,490 psig), and the 10 s bump of the pump at 15 h 33 min. */
          ['~3 h 50 min', 'Emergency tab: when Pressurizer level reads 100 % and Primary pressure is over 1,300 psi, press STOP under Safety injection.', 'The 1979 crew stopped it a second time. The pressurizer was full, so they believed the whole system was full of water and that more would push the pressure too high. In fact steam and gas filled a large part of the loop, and the fuel still needed the cold water.',
            { line: 'Pressurizer level 100 %, Primary pressure over 1,300 psi: press STOP under Safety injection.', tab: 'Emergency', act: true, only: DETOUR, cue: [{ p: 'primary_pressure', ch: 'instr', min: 1299.5 / 145.038 }, { p: 'pzr_level', ch: 'instr', min: 99.5 }],
              done: { id: 'stop2', p: 'eccs_pumps_running', v: false, after: 'restart' }, hl: ['ECCS — Stop', 'Plant Pressure', 'Pressurizer Level'], due: false }],
          ['~3 h 55 min', 'Emergency tab: when Subcooling falls to 0, press START under Safety injection.', 'Subcooling falls to 0 only 2 or 3 min after the STOP. The fuel still makes heat, and without cold water coming in the water boils again.',
            { line: 'When Subcooling falls to 0, press START under Safety injection.', tab: 'Emergency', act: true, only: DETOUR, cue: { p: 'subcooling_margin', ch: 'instr', max: 0.28 }, done: { id: 'restart2', p: 'eccs_pumps_running', v: true, after: 'stop2' }, hl: ['ECCS — Start', 'Subcooling Margin'], due: false }],
          // the reading is there from 4 h on, so the card waits for the hour too: 1979's, and the row prints it. Over 2,000 psi it does not wait
          // (MEASURED seed 42, ECCS STOP one minute late at 9 min: 2,457 psi and five safety lifts by 7 h 30 min).
          // `pump_running`: RCP ON pressed before this step holds 37 degF of margin at 1,378 psi, and the card stayed dark for good (MEASURED, ON at 5 h, seeds 42 / 7;
          // run_start_tmi2_b rides it). The pump is off here on the listed route, so it cannot light the card early.
          /* WHAT COMES OUT, AND WHEN (owner, 2026-12-29: "I don't see any gas going out on this step or water coming in"). MEASURED full stack, STOP at 8 min 20 s, seeds 42 / 7 / 4660, on this plant and on 1.12.2's: opened at
           * 7 h 30, pressure 1,354-1,402 psi and Injection 2-12 gpm at the press; 1,080-1,154 psi and 59-71 gpm at the lowest of the first 15 min; 27-28 gpm from about 2 h on. The gas stays whole (17.6 kg) for 80 to 145 min, then falls
           * to 6.5 kg, and hydrogen in the containment goes from 1.2 to 4.1 % by 10 h 17 to 11 h 12. With the STOP at 9 min the margin passes 50 degF first and no gas leaves: the side step below. run_start_tmi2 holds the row to it.
           * Seeds 1 / 2 / 3 / 5 / 13 too (writing review 2026-12-29): 1,337-1,372 psi and 6-18 gpm at the press, so "1,400 psi" was a reading most rides never show; the row asks for over 1,300, true on all eight. 26-28 gpm later on. The gas leaves
           * from 105-165 min; on seed 1 the side step comes instead. */
          ['~7 h 30 min', 'Emergency tab: at 7 h 30 min, if Primary pressure is still over 1,300 psi, press OPEN beside Block valve. If Primary pressure is over 2,000 psi before then, do it at once.', 'At that pressure the injection pumps can hardly add water. With the valve open, water goes out first: Primary pressure falls to about 1,100 psi within 15 min, so Injection rises from under 20 to about 60 gpm and later settles near 30 gpm. The hydrogen starts to leave only after 1 to 3 hours. Then Containment H₂ on the Indications tab climbs to about 4 %. The 1979 crew opened the valve at this time to lower the pressure, so that water could flow in from the accumulators, tanks under gas pressure.',
            { line: 'At 7 h 30 min, or as soon as Primary pressure is over 2,000 psi, press OPEN beside Block valve.', tab: 'Emergency', act: true, only: DETOUR.concat({ p: 'rcs_h2_kg', min: 6.6 }), cue: [{ any: [{ clock: 27000 }, { p: 'primary_pressure', ch: 'instr', min: 2000 / 145.038 }] }, { any: [{ p: 'subcooling_margin', ch: 'instr', max: 2.8 }, { p: 'primary_pressure', ch: 'instr', min: 2000 / 145.038 }, { p: 'pump_running', v: true }] }],
              done: { id: 'vent', p: 'block_valve_open', v: true, live: true, after: 'restart2' }, hl: ['PORV Block Valve', 'Plant Pressure', 'Relief Valve (PORV)', 'HPI', 'Containment Pressure'], due: false }],
          /* WATER OVER THE GAS (not in 1979's order). MEASURED with the ECCS STOP at 9 min (seeds 42, 7) or everything 20 min late: the open valve lets
           * cold water in, the margin passes 50 degF in 2 to 33 minutes, and the gas stays (19.7 kg, 12 h). Shut, HEATER, STOP, RCP ON in that order then
           * held only if pressed a minute apart; ten minutes apart (seed 7) the margin was 0 again and the safeties lifted 23 times by 16 h. With the pump
           * on FIRST it moves the water, and presses 1 or 15 minutes apart end the same: 2,219-2,251 psi, no lift, ten hours. The row shows only there. */
          ['~7 h 45 min', 'Emergency tab: when Subcooling is over 50 °F and the block valve is still open, press ON beside Coolant pump.', 'Cold water has come in while the hydrogen stayed in the loop. The water is far below boiling, so the pump runs without shaking, and it moves water past the gas and through the core.',
            { line: 'When Subcooling is over 50 °F, press ON beside Coolant pump.', tab: 'Emergency', act: true, quiet: true, only: DETOUR.slice(0, 2).concat([{ p: 'block_valve_open', v: true }, { p: 'rcs_h2_kg', min: 6.6 }, { p: 'subcooling_margin', ch: 'instr', min: 45 / 1.8 }]), cue: { p: 'subcooling_margin', ch: 'instr', min: 49.5 / 1.8 },
              done: { id: 'rcp_early', p: 'pump_running', v: true, live: true, after: 'vent' }, hl: ['RCP — On', 'Subcooling Margin'], due: false }],
          /* THE LAST TIMES ARE NOT ONE NUMBER (2026-12-27; the rows printed ~10 h and ~11 h, and GitHub's machine was over 30 min off them). MEASURED on this route, each step at its cue: the gas is out
           * between 10 h 8 and 10 h 58, the last steps come between 11 h 19 and 12 h 15. The last bit of the processor's exp, log and pow decides: seed 42 as it is, 10 h 12; with rounding noise of one bit,
           * 10 h 8 / 10 h 9 / 10 h 12 / 10 h 34 / 10 h 47 / 10 h 47 / 10 h 48 / 10 h 50; seeds 7 and 4660, 10 h 54 and 10 h 58. The cues are readings, so each way is right to follow; the times printed are the middle.
           * #976 (2026-12-28), hot water in the vessel head, seeds 42 / 7 / 4660 / 1 / 2 / 3 / 5 / 13: the gas is out between 10 h 10 and 11 h 6, the last steps come between 11 h 17 and 12 h 23.
           * 2026-12-30, seeds 8 / 21 / 99 and a play test: 10 h 34 to 11 h 38, and 11 h 46 to 12 h 53. The rows, ~10 h 30 and ~11 h 45 until then, stand in the middle of all twelve. */
          ['~10 h 45 min', 'Emergency tab: when Containment Hydrogen Above Flammability Limit alarms, or when the coolant pump is on again, press CLOSE beside Block valve.', 'The alarm comes when the air in the containment holds about 4 % hydrogen, the share at which it can burn, and by then most of the gas has left the loop. If the alarm is already on when you open the valve, most of the gas left before you first shut the block valve, so close it again at once. If the coolant pump is on, it moves water past the gas, so you need not wait for the alarm. In each case the plant has to keep its water now.',
            { line: 'When the hydrogen alarm or the coolant pump is on, press CLOSE beside Block valve.', tab: 'Emergency', act: true, stops: ['ctmt_h2_hi', 'subcooling_lost'], only: [WHOLE, { p: 'block_valve_open', v: true }], cue: [{ any: [{ p: 'rcs_h2_kg', max: 9 }, { p: 'pump_running', v: true }] }, { any: [{ p: 'ctmt_h2', ch: 'instr', min: 4.1 }, { p: 'rcs_h2_kg', max: 3 }, { p: 'pump_running', v: true }] }],
              done: { id: 'shut2', p: 'block_valve_open', v: false, after: 'vent', and: { any: [{ p: 'rcs_h2_kg', max: 9 }, { p: 'pump_running', v: true }] } }, hl: ['PORV Block Valve', 'Containment Hydrogen Alarm', 'RCP — On', 'Plant Pressure'], due: false }],
          ['~10 h 45 min', 'Primary pressure tab: press AUTO under Heaters.', 'Safety injection switched the heaters off, and they do not come back by themselves. They heat the water in the pressurizer, and that raises Primary pressure. At a higher pressure water has to be hotter to boil, so the boiling in the loop stops.',
            { line: 'When the block valve is shut, press AUTO under Heaters.', tab: 'Primary pressure', act: true, only: WHOLE, done: { id: 'heat', p: 'pzr_heaters_shed', v: false, live: true, keep: [{ p: 'pzr_level_pct', max: 22 }, { p: 'heater_auto', ch: 'ctl', v: true }], after: 'restart', and: { p: 'heater_auto', ch: 'ctl', v: true } },
              hl: ['Pressurizer Heater — Auto', 'Plant Pressure', 'Subcooling Margin'], due: false }],
          /* THE TWO-GAUGE RULE, written after 1979. IE Bulletin 79-06A item 7.b(2): injection stays on until the loop temperatures are "at least
           * 50 degrees below the saturation temperature". Ginna ES-1.1 Rev 8 (ML17263A200) stops it on subcooling, "PRZR level GREATER THAN 5%
           * [30% adverse CNMT]", pressure "STABLE OR INCREASING" and a fed steam generator. Graded at 45 degF on the tile, so a press at a
           * reading of 50 counts. LEVEL is the rule's normal 5 %: with the heaters on it settles at 25 %, and a 30 % cue
           * was missed by a point on a saved core (31 % at 50 degF, 23 % ten minutes on). `after: 'heat'`: the crew's STOP, on a cold minute, met this row's
           * two readings and checked it (seed 42). */
          ['~12 h', 'Emergency tab: when Subcooling is over 50 °F and Pressurizer level is over 5 %, press STOP under Safety injection.', 'After AUTO under Heaters this can take over an hour. Now it is right to stop: Subcooling shows that the water is far below boiling, and the level shows that there is water in the pressurizer. The crew\'s earlier STOP went by the level alone.',
            { line: 'Subcooling over 50 °F, Pressurizer level over 5 %: press STOP under Safety injection.', tab: 'Emergency', act: true, only: WHOLE, cue: [{ p: 'subcooling_margin', ch: 'instr', min: 49.5 / 1.8 }, { p: 'pzr_level', ch: 'instr', min: 5 }],
              done: { id: 'stop3', p: 'eccs_pumps_running', v: false, after: 'heat', and: [{ p: 'subcooling_margin', ch: 'instr', min: 25 }, { p: 'pzr_level', ch: 'instr', min: 4 }] },
              hl: ['ECCS — Stop', 'Subcooling Margin', 'Pressurizer Level'], due: false }],
          ['~12 h', 'Emergency tab: press ON beside Coolant pump.', 'No steam reaches the pump now, so it runs without shaking. It moves water through the core again, and the steam generator takes the heat away.',
            { line: 'When Safety injection is stopped, press ON beside Coolant pump.', tab: 'Emergency', act: true, only: WHOLE, cue: { p: 'subcooling_margin', ch: 'instr', min: 30 / 1.8 }, done: { id: 'rcp_on', p: 'pump_running', v: true, live: true, after: 'stop3' }, hl: ['RCP — On'] }],
          /* LETDOWN (owner ruling 2026-12-11, "2 yes", a reopen-letdown row). MEASURED seed 42, block valve opened and shut by hand at 4 h: starting the pump took
           * the level from 22 % under 17 %, the interlock shut letdown (it stays shut until pressed), and seal water filled the pressurizer: 100 % by 12 h,
           * 225 safety lifts in ten hours. On the other routes letdown is open and the row checks itself. The interlock lets go at 20 %. */
          ['~12 h', 'Primary inventory tab: if Letdown reads ISOLATED or SHUT, press OPEN under Letdown once Pressurizer level is over 25 %.', 'Some water always enters the loop through the seals of the coolant pump. Letdown lets as much out again. While it is shut, the pressurizer slowly fills up.',
            { line: 'When Letdown is shut and Pressurizer level is over 25 %, press OPEN under Letdown.', tab: 'Primary inventory', act: true, quiet: true, only: [WHOLE, { p: 'letdown_flow_actual', max: 1e-5 }], cue: { p: 'pzr_level', ch: 'instr', min: 25 }, done: { id: 'let', p: 'letdown_flow_actual', min: 1e-5, live: true, after: 'rcp_on' }, hl: ['Letdown — OPEN', 'Pressurizer Level'], due: false }]] }],
          // AFTER THE ECCS RESTART, NOT AFTER THE PUMPS STOP (#955, owner playtest mxsyilq2): with `after: 'off'` a pump bumped
          // back on mid-accident (his 80.1 min, before any recovery) checked this row and RD.startVerdict printed "the fuel was
          // never damaged" for 1.3 min, 70 min before his fuel damage latched (152.7 min). 1979's restart came after injection
          // was back; so does the row now, and since 2026-12-23 it waits for the last STOP: the verdict calls the plant stable. run_start_tmi2 replays his bump.
      /* THE VERDICT (layman pass 2026-12-15: "The ending gives no verdict"): once RCP ON is checked it replaces `end` (RD.startVerdict).
       * 1979's damage at 140-150 min: NUREG/CR-1250 (the window run_start_tmi2 gates the list's route against).
       * AFW IS IN THE LINE (critic round 1, 2026-12-15): with the AFW never opened the block valve and ECCS START at 1 h 25 min
       * or 1 h 40 min do not save it (uncovered 1:19:30, damaged 1:34:00, seeds 42 and 7); with the AFW at 8 min, 1 h 40 min
       * does. run_start_tmi2 rides both. The `end` line says the same.
       * A MELTED CORE ENDS THE LIST (`now`: shown as soon as it is true, whatever is checked). MEASURED seed 42: block valve at 2 h 50 min with START at
       * 4 h 20 min, or the AFW at 2 h 50 min, melts it; the automatic feed control then stands down with the core (control_kernel.js `dead`), the steam
       * generator boils dry or overfills, and every order of the last steps tried ends in lifting safety valves. */
      verdict: { after: 'rcp_on', cases: [
        { now: true, if: { p: 'melted', v: true }, text: 'Result: the core melted, worse than in 1979. Even with safety injection running again, no step in this list can make the plant stable. To save the core, open the auxiliary feed valve at 8 min; shut the block valve and start injection by 1 h 40 min.' },
        { if: [{ p: 'letdown_flow_actual', min: 1e-5 }, { p: 'fuel_damaged', v: true }], text: 'Result: the plant is stable, with the fuel damaged as in 1979. To save the core, open the auxiliary feed valve at 8 min; shut the block valve and start injection by 1 h 40 min.' },
        { if: { p: 'letdown_flow_actual', min: 1e-5 }, text: 'Result: the plant is stable and the fuel was never damaged. In 1979 it was damaged by about 2½ h.' }] },
      /* Text review 2026-12-15. MEASURED seed 42: on this list's route (AFW at 8 min) the block valve shut and ECCS START at
       * 1 h 40 min keep the core covered (at 2 h 20 min it uncovers 1:42:10 but the fuel is never damaged); with the AFW never
       * opened, those two alone at 1 h 15 min do not (uncovered 1:19:15, damaged 1:33:35: pressure stays above the pumps' head),
       * all three at 1 h 25 min save the fuel, all three at 1 h 40 min do not (damaged 1:33:35). Hence AFW in the line. */
      /* MEASURED post-heat-sinks 2026-12-15, list route seeds 42 / 7: uncovered 1:41:40 / 1:41:55, damaged 2:26:30 / 2:26:40;
       * block valve shut and ECCS START at 1 h 40 min: never uncovers either seed (at 1 h 45 min: uncovers 1:41:40, never damaged). */
      end: 'Stopping injection damaged the fuel. To save it, open the auxiliary feed valve at 8 min; shut the block valve and start injection by 1 h 40 min. Then do the last steps, from AUTO under Heaters on.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
