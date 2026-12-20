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
    /* A repair tag hung over the AFW valve (the board's tag prop) until the player lifts it (owner, 2026-12-11). Display only.
     * Quote: NUREG/CR-1250 Vol. I (Rogovin), the narrative of the first minutes. */
    tag: { tip: 'A repair tag hangs over this valve\'s lamp. Click to lift it. In 1979 an operator "flips up a tag which is hiding the panel light for the second 12 valve and exclaims, \'They are both closed.\'" (NUREG/CR-1250, Vol. I)' },
    /* THE CORE FLOOD TANKS (accumulators) ARE VALVED OFF, as in 1979: "At some time before this incident occurred,
     * the core flood tanks had been valved off." (NUREG/CR-1250 Vol. II Pt 2, Section II.A, p. 324). `lineup`:
     * a valve found shut, so the 1600 psig lock on the operator's press does not apply (pwr2_shell.js). */
    setup: [fail('stuck_porv_open'), fail('porv_indicator_stuck_closed'),
            { action: 'set_afw_block', open: false }, { action: 'close_accumulator_valve', lineup: true }],
    events: [{ at: 5, commands: [fail('condensate_polisher_trip'), fail('loss_of_feedwater')] }],
    /* Plant times are MEASURED full stack from the press, seeds 42 and 7 (#934); 1979 times are
     * NUREG/CR-1250 Vol. II Pt 2 App. II.1 (Blueprint/TMI_WALKTHROUGH_PLAN.md section 2). */
    /* A row is [time, what happens, why, { done, hl }]. `done` checks it off against true_state once
     * the accident has begun (simulation_service.js `_checkStartRows`): equal to `v`, or at or past
     * `min` / `max`, and `and` (the same shape) too if given. It stays checked unless `live`, which follows the plant both ways until a later row on the same value checks
     * after it (START then STOP: the list reversed it, so it stays checked; simulation_service.js `reversed`); `after` waits
     * for a row with one of those `id`s. `hl` is the board labels the row lights under the pointer. A step the player takes
     * (`act`) still open past its printed time plus 1 min or 10 % turns amber (RD.startRowDue, owner 2026-12-15); `due: false`
     * exempts a step cued on the plant rather than the clock (the STOP at 75 % below, and the hold that follows it). */
    list: {
      title: 'Three Mile Island',
      /* rev 2 (text review 2026-12-15): the boil row moved below the two 8 min steps, the fuel row below the block valve.
       * rev 3 (#956 critic round 1, 2026-12-18): the fuel row (2 h 11 min) back ABOVE the block valve (2 h 18 min), the last row
       * of "Recreate the accident" -- time order, and Rogovin puts the damage before the block valve. Fuel 10 -> 9, block 9 -> 10.
       * A save stores checked rows by number; an older save renumbers old index -> new (simulation_service.js renumberDone). */
      rev: 3, renumber: { 1: [0, 1, 2, 3, 6, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14], 2: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 9, 11, 12, 13, 14] },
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
          ['8 min', 'Click the TAGGED label above AFW FLOW, then the valve.', 'In 1979 a tag hid its lamp.',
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
        // Re-ridden with the core flood tanks valved off (2026-12-11, one-pump times): every time was unchanged. With them in service they
        // first discharged at 3 h 28 min, after the damage; isolated, pressure falls to 371 psia (2.56 MPa) and nothing enters.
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
          // Owner ruling 2026-12-11 ("Yes add the stop the ECCS step"). MEASURED, the 1979 times with the AFW open at
          // 8 min, BEFORE PRIMARY HYDROGEN: STOP at 100 % came at 4 h 36 min; with START below 80 % it held to 16 h with no solid pressurizer,
          // no safety lift, the core covered, peak 1144 psi. Left running it goes solid at 4 h 42 min. The 1979 crew
          // cycled instead: "the PORV block valve and makeup pump MU-P1C were operated several times in an effort to
          // hold a constant pressure" (NUREG/CR-1250 Vol. II Pt 2, Section II.A, p. 331).
          // RE-CUED 75 % / 60 % (2026-12-12, lane/h2): with primary hydrogen the gas holds about 5 m3 the water cannot fill.
          // MEASURED seed 42, ECCS left running: this list's branch (19.9 kg of gas kept) peaks at 87.4 % inventory with the
          // pressurizer solid from 4 h 20 min, so a 100 % cue never fires; the late branch (3.1 kg kept, the rest vented
          // through the open PORV) passes 100 % at 3 h 48 min. STOP at 75 % fires at 4 h 6 min here (pressurizer 65-84 %; 3 h 39 min on two high-head pumps with STOP
          // at 8 min, MEASURED seeds 42 and 7, 2026-12-14). run_start_tmi2 RE-RIDES the late branch on every run, on the plant as it
          // stands (to 10 h: no safety lift after the STOP, the pressurizer never fills -- gated); the figures in the next lines are the
          // one-pump 16 h ride, and this branch's "4 restarts, peak level 84 %" is not checked by any gate)
          // and at 3 h 35 min on the late branch (pressurizer 27 %), the core covered on both. 16 h, seeds 42 and 7, with START
          // below 60 % and the heater/letdown row below: no safety lift, never solid; this branch restarts ECCS 4 times, peak
          // level 84 %, peak 1,146 psig; the late branch never restarts, peak 1,060 psig, Tcold down to 243 degF.
          // INJECTION: the cue back at 100 % -> run_start_tmi2's two list-branch letdown checks red (solid at 1,351 psig).
          // A TEACHING TRACE, AND THE ROW SAYS SO (owner's playtest 2026-12-15: "in the real plant is there an indication
          // for RCS inventory?"). No: "The TMI-2 plant did not have instrumentation for directly measuring water inventory
          // or water level" (NUREG/CR-1250 Vol. II Pt 2, Rogovin); "The plant did not have instrumentation showing the level
          // of reactor coolant in the main reactor vessel. The only level indicator showed water level in the pressurizer"
          // (NUREG/CR-1250 Vol. I). Vessel level came after: NUREG-0737 (ML051400209) II.F.2, "The evaluation is to include
          // reactor-water-level indication"; Ginna's RVLIS "indicates the fluid fraction of the RCS" with the RCPs running
          // (Ginna TS Bases, ML20339A221, B 3.3.3 item 7). The strip chart traces it as truth (no instrument, HR1).
          // WHY NOT A 1979 INDICATION (MEASURED 2026-12-15, seeds 42 and 7, both branches): the first post-accident rule,
          // IE Bulletin 79-06A item 7.b(2) (April 14, 1979), keeps HPI on until "all hot and cold leg temperatures are at
          // least 50 degrees below the saturation temperature"; on this list's branch SUBCOOLING MARGIN peaks at 34 degF
          // (3 h 35 min) and the pressurizer is full at 3 h 45 min before it reaches 50, so that cue never fires in time;
          // on the late branch it would (23 degF at 3 h 30 min, 101 degF at 3 h 35 min). PRESSURIZER LEVEL is the 1979 trap (below).
          // #956 (2026-12-18): ~3 h 39 min -> ~3 h 42 min. MEASURED seeds 42 / 7 on this list's route: inventory 75 % at 222 min.
          ['~3 h 42 min', 'When RCS Inventory (graph) hits 75 %, press ECCS STOP.', 'Restart below 60\u00a0%. Simulator-only graph; TMI-2 had none.',
            { act: true, done: { id: 'stop2', p: 'eccs_pumps_running', v: false, after: 'restart' }, hl: ['ECCS — Stop'], due: false }],
          // Owner ruling 2026-12-11 ("2 yes": a reopen-letdown row, once a route is tested that keeps the pressurizer from
          // filling). After the STOP, 5 gpm of seal injection keeps entering; letdown is the only way out, the 17 % cut shut it
          // and nothing reopens it (WTSM 4.1.3.1, ML11223A214), and the orifice passes nothing below its 300 psi backpressure.
          // The heaters stay shed after safety injection until touched (NUREG-0737 II.E.3.1).
          // WHY 1,000 PSI, NOT AUTO (critic round 1): AUTO drives to the 2,235 psig setpoint (floor 1,700, WTSM 10.2), and the
          // late branch cools to 242 degF Tcold, below the 322 degF LTOP enable temperature (ML17264B045 section 2) and
          // outside the pressure-temperature limits (Ginna TS Bases B 3.4.12). A fixed MAN percentage does not hold a pressure:
          // MEASURED late branch, 20 % solid 284 min, 30 % 1,881 psig, 40-60 % ride up to 2,248 psig. 1979: "Reduced RCS
          // pressure to 1000 psig" (NUREG/CR-1250 Vol. II Pt 2, item 476).
          // MEASURED 16 h, seeds 42 and 7, this list's branch (AFW 8 min, ECCS 3 h 20 min) and the late one (AFW 2 h 50 min,
          // ECCS 3 h), heaters MANUAL (the button's 50 %) below 950 psig and OFF above 1,050, letdown OPEN above 500 psig: no safety lift after
          // the STOP, never solid; late branch 5 heater presses, pressure 954-1,052 psig, level 25 % on charging AUTO. On this
          // list's branch the coolant is saturated near 1,010 psig (the hot legs pin it; it is so without the row too) and one
          // ECCS START below 80 % came at about 11 h (before primary hydrogen). Without the row the late branch goes solid at about 7 h and lifts the
          // safeties 9-12 times; letdown without heaters goes solid at 8.5 h; letdown opened at 20-25 % level shuts again on
          // the cut (500 psi comes at 35-40 %).
          // The ECCS STOP cue stays on RCS INVENTORY (75 % since primary hydrogen, above): on the late branch it fires with the
          // pressurizer low (the inventory is measured against hot mass) and charging AUTO refills it; a PRESSURIZER LEVEL cue would stop ECCS on
          // this list's branch at 70 % level with 62 % inventory and the coolant saturated (the 1979 trap).
          // WHY LOW PRESSURE WHEN COLD: Ginna TS Bases B 3.4.3 (ML20339A221) limits pressure at low temperature to keep
          // "adequate margin to brittle failure". No pressure-temperature curve is in the corpus; 1,100 psig in the gate is
          // our margin over 1979's 1,000, not a sourced limit. 1,000 psig below 322 degF is a TMI-2 state, reachable only
          // because the PORV block valve is shut: that defeats the low-temperature overpressure protection that arms below
          // 322 degF (once lane/ltop merges). Kept on fidelity: "1000 psia and 280 degF" (Rogovin Vol. II Pt 2, item 476).
          // LETDOWN'S REASON (critic round 1, 2026-12-15), MEASURED seed 42 to 10 h with the heater band as printed: late branch
          // without letdown solid at 7.33 h, with it peak level 29.2 %, never solid; this list's branch peaks at 87.7 % either
          // way (letdown changes nothing there to 10 h). Seed 7 not ridden.
          // `and` + `live` (critic round 2): the row checks only with the heaters touched (unshed), letdown flowing AND the
          // heaters out of AUTO; AUTO unsheds the heaters too, and rides to 2,235 psig.
          // NOT AUTO, GRADED ON THE SELECTOR (2026-12-16): this was "pressure under 1,100 psig (7.69 MPa absolute)", a proxy
          // for not-AUTO. MEASURED seeds 42 / 7 on this list's route (heaters OFF above 1,050 psi, ECCS restarted below 60 %
          // and stopped at 75 %): at the second restart the row un-checked for 2 min (13:59:30-14:01:30 / 14:05:00-14:07:00),
          // heaters OFF (0 kW), letdown flowing, tile 1,125 / 1,120 psi, 1,110 / 1,105 psig true, failing only that term: the
          // injected water, not the heaters, pushed pressure up, and the row told a player doing what it says that it was
          // wrong (HR9). Now `heater_auto` (control state, `ch: 'ctl'`): the row says nothing about 1,100 psig. The cold-vessel
          // limit is still the late ride's gate in run_start_tmi2 (peak 1,052 psig with the band as printed): the row grades the heater
          // and letdown action only; no measured route restarts ECCS on a cold vessel (the late branch never does).
          // THE BAND IS GRADED AS PRINTED (layman pass 2026-12-15): the row ticked on HEATER MANUAL at 1,103 psi on the tile, where
          // it says OFF, and asked for a LETDOWN press that was already lit. MEASURED seeds 42 / 7 at the STOP (3:39:11 / 3:39:14):
          // the tile reads 1,101 psi and LETDOWN is OPEN, not isolated, on this list's route; on the late branch (AFW 2 h 50 min,
          // START 3 h) the pressurizer is empty at the STOP (3:24:50, 0 %) and letdown ISOLATED until pressed (4:10:53, level 27 %).
          // So letdown is "if not lit", and the heater state must match the tile: OFF (0 kW energized) or the tile at or under 1,050,
          // and ON or the tile at or over 950, on the tile's whole-psi render band (#749: 1,050.5 draws 1,051).
          // #956 critic round 1 (2026-12-18): "LETDOWN OPEN if unlit" told the late branch to press while the 17 % cut refused it.
          // MEASURED seed 42, late branch (AFW 2 h 50, START 3 h): STOP 201 min, refused from 201.0 min (level 0.0 %) to 237.0 min,
          // taken at level 20.0 % (gauge 19.9 %) -- the cut's own 20 % release. The text now names that release. run_start_tmi2 pins it.
          ['from 3 h 42 min', 'Heaters OFF over 1,050 psi, MANUAL under 950; LETDOWN OPEN if unlit, once level is over 20 %.', 'Letdown stops overfill; too much pressure can crack cold steel.',
            { act: true, done: { p: 'letdown_flow_actual', min: 1e-6, after: 'stop2', live: true, and: [{ p: 'pzr_heaters_shed', v: false }, { p: 'heater_auto', ch: 'ctl', v: false },
              { any: [{ p: 'pzr_heater_kw', max: 0 }, { p: 'primary_pressure', ch: 'instr', max: 1050.5 / 145.038 }] },
              { any: [{ p: 'pzr_heater_kw', min: 1e-3 }, { p: 'primary_pressure', ch: 'instr', min: 949.5 / 145.038 }] }] },
              hl: ['Pressurizer Heater — Manual', 'Pressurizer Heater — Off', 'Letdown Orifices (CVCS)'], due: false }],
          // THE PUMP CAVITATES ON THIS ROUTE (layman pass 2026-12-15: RCP CAVITATION at 15:52:06, SUBCOOLING MARGIN -1 degF).
          // A TRUE ALARM: here the coolant sits at saturation from 8½ min to the end (Thot = Tcold 548 degF, 1,024 psi on the tile,
          // the steam generator at the same temperature), so the pump takes in boiling water (pwr2_true_state: cavitating below
          // 1.5 degC of suction margin). MEASURED seeds 42 / 7 on the player's route (heaters OFF above 1,050 psi, ECCS restarted
          // below 60 % and stopped at 75 %, twice, at 8:42-8:51 and 13:51-14:00): cavitating from 15:50:11 to the end, flow 91-92 %,
          // tile 1,012-1,027 psi (the playthrough's 92 %, -1 degF). ECCS never restarted: flow 38-47 %. Heaters left in MANUAL from the
          // STOP (seed 42): pressure climbs to 2,263 psi, 108 degF subcooled at the restart, flow 100 %, no cavitation -- 1979's way, but
          // the row above forbids it, for the late branch's cold steel (Tcold 546 degF here). On the late branch (290 degF subcooled)
          // it does not cavitate either: flow 125 %, Tcold falling. 1979 restarted subcooled: pressure
          // "2275 psig" at 14 h 43 min, then the pump "was run for 10 seconds, with normal amperage and flow" (NUREG/CR-1250
          // Vol. II Pt 2, p. 331).
          ['15 h 50 min', 'Press ON on the RCP FLOW card.', 'At 0 SUBCOOLING MARGIN it cavitates.',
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
       * block valve shut and ECCS START at 1 h 40 min: never uncovers either seed (at 1 h 45 min: uncovers 1:41:40, never damaged).
       * At the end (16 h 40 min, MANUAL pressed at the STOP, band 950-1,050 psi on the tile): 984-1,027 psi after 4 h, no safety lift,
       * true subcooling 0.0 degF from 8 min 31 s to the end (Thot 547-548 degF, saturated); MANUAL alone does not move it on this route. */
      end: 'ECCS off damaged the fuel. AFW at 8 min, block valve and ECCS START by 1 h 40 min save the core.'
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
