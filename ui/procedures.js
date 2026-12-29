/* RD.Procedures: a numbered procedure made from a walkthrough's own steps (owner, 2026-12-28: "I think the manual and walkthrough steps should essentially be the same. I see the walkthroughs as walking
 * the player through the steps in the manual."; "We should use the 1.1.1 format for steps"; "The beginning of a procedure could have prerequisites or conditions that have to be met").
 * No DOM and no plant here: ui/procedures_view.js draws it (the Procedures tab), markdown() writes it for the manual. The steps have ONE source, RD.MANUAL_PROCEDURES (ui/manual_procedures.js), and the
 * troubles one, RD.INSTRUCTOR_RULES. Nothing is copied here; test/run_procedures_tab.js goes red when a step is changed on one side only.
 *
 * build(id) -> { id, title, group, purpose, start: { kind, title, rows }, steps: [{ no, goal, tab, place, minutes, why, lines }], wrong: [{ no, goal, place, why, lines }], outcome }
 *   start.kind 'conditions' (1.1 ...: what has to be so before you begin) or 'signs' (an emergency begins with what the player sees; INDEX entry `signs`, none written yet)
 *   a line: { no, kind, t, hl }.  kind 'do' = to be done, in order;  'keep' = holds until the step is over (the walkthrough's Continuous action);  'if' = only when its words are true
 *
 * THREE HAVE A TEXT OF THEIR OWN: Raise power, Hold power and Lower power (owner, 2026-12-28: "It's currently written to go from full power down to 15. what If i wanted to go to 50mw??"). They fit any load, their walkthroughs are fixed
 * examples, so nothing below about the walkthrough's entries holds for them: OWN is the source, test/run_procedures_ride.js rides it. The link to the walkthrough stays.
 *
 * THE RULE for the other six: what a walkthrough step's entries become. The same for every walkthrough:
 *   text                          the goal, 2.n
 *   do, numbered                  a line, 2.n.m, in the same order
 *   stand                         a 'keep' line before the wait it belongs to (`band`)
 *   do with `when` (a rule)       an 'if' line. `pace`: an 'if' line that starts "After each set of taps"
 *   any do with `written`         that text: the live line fills in a number, or leaves out a reading it was shown for
 *   do with `fix`                 an 'if' line: its first sentence says what is wrong, so "RATE does not read 5. Type 5 in it" becomes "If RATE does not read 5, type 5 in it". A `fix` that begins with
 *                                 "Then" goes on the line before it; a repair of an action that stands below it comes after that action.
 *   `proc_last`, `proc_add`       an action that stands last in its step here; 'if' lines only this tab has, after the actions
 *   more_if                       an 'if' line at the end of the step, unless an entry under 3 begins with the same words
 *   `proc`                        the procedure's own words, on a step's goal, an action, an alarm's reason, a rule ({ say, why, do }), a condition, the outcome: where the card's words lean on what the card shows beside them
 *   the same 'if' line in two steps or more   once under 3, its steps named (lift)
 *   left out                      `card_only`; a `fix` that asks for the same press on the same reading as a rule of its step, later in it; a `fix` whose trouble stands under 3 in the same words; a sentence about the clock or Rewind.
 *                                 "press Continue" is said "go on"
 *   under 3, "If something goes wrong": the shutdown rods and lost trip blocks, one entry each (`sd` with `proc`, `block`; INDEX `troubles` 'no <reading>' leaves a block out where a rule tells of it); the Instructor's rules for this walkthrough that can happen in more than one step and are said again
 *                                 when the trouble comes back (`quiet_s`): a number typed wrong is no trouble of the plant, and neither is a gauge that reads wrong; the alarms the steps expect; a trip, unless the steps trip the reactor themselves.
 *                                 `troubles` in INDEX: rules that are said once and belong there too. An entry that cannot happen in every step carries the steps it belongs to (`span`)
 * What is left out of all nine is written down by name in test/run_procedures_tab.js (OMITTED). */
(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};
  var GROUPS = [['run', 'Running the plant'], ['systems', 'One system at a time'], ['alarms', 'Alarms'], ['emergency', 'Emergencies']];
  /* The words here are the new board's own (ui/board_tab_words.js does not go over them). `walk`: the walkthrough it is made from; `part`: that one's name in the Main Menu. `ready`: written. `also`: a condition the walkthrough only says in words, with the reading that shows it.
   * `own`: its walkthrough was ridden from plants that are not its own start and finished. `unmet`: what to do about a condition that does not hold, by its reading; the first whose `when` is true (of a list, any), or that has none; not where `unless` is true. `go`: other procedures, the first that fits now is offered */
  var OFF = [{ p: 'scrammed', op: '>', v: 0 }, { p: 'power_pct', op: '<', v: 1 }];   // either: after a trip Reactor power still reads a few percent for a while
  var TRIP = { p: 'scrammed', op: '>=', v: 1 }, COOLS = { when: TRIP, say: 'The reactor has just been shut down. Wait for Reactor power to read below 1 %.' };
  var RUNS = { p: 'power_pct', op: '>=', v: 1 };
  /* A plant that loses water, or that the condenser cannot cool, fits no procedure that leans on it (critic, 2026-12-28). MEASURED: Pressurizer level 25 to 26 % on a good hot or cold shut-down plant, 17.5 % and still with a pump seal
   * leak (letdown shut by itself), 0 to 14 % in the first minutes of a tube leak or a small break; the critic's rides from every leg's own end, seeds 42 and 7: 21.5 to 26 % on a healthy one; 20 % is CHOSEN between. Running plants: 2150 psi, over the 2130 to 2145 of the first minute of a tube leak and the 1890 of a stuck spray; a healthy load change passes 2138 to 2148 for minutes, so the text says wait first.
   * After a trip from full power the pressure falls to 2088 psi within a minute and is back over 2165 in 12 (level never under 25 %); with a tube leak of 0.05 it is 1983 at 3 min and still falling at 30. A good cold plant stands at 323 to 379 psi, one with a break in it at 7 to 107: 200 is CHOSEN between. Under 2050 psi after a trip is deeper than the healthy dip (2076) */
  var LEVEL = { p: 'pzr_level_pct', op: '>', v: 20, text: 'No water being lost: Pressurizer level above 20 %' }, LEAK = 'The plant holds too little water. If the level is falling, water is leaking out: find the leak and deal with it first.';
  var STEADY = { p: 'pressure_mpa', op: '>', v: 14.82, text: 'At pressure: Primary pressure above 2150 psi' }, UNSTEADY = [{ when: OFF, say: '' }, { say: 'The pressure dips for some minutes while the load changes, and comes back by itself: wait. If it keeps falling and you did not lower it, the plant is losing water or the spray is stuck open: deal with that first.' }];
  var MSIV = { p: 'msiv_open', op: '>', v: 0.5, text: 'Main steam valve open: on the Emergency tab the button beside MSIV reads CLOSE. The button names what a press would do, so CLOSE means the valve is open' }, OPEN_MSIV = { say: 'Steam cannot reach the steam dump. Emergency tab: press OPEN beside MSIV.', hl: ['MSIV'] };
  var COND = { p: 'steam_dump_c9', op: '>', v: 0.5, text: 'Condenser ready to take steam: STEAM DUMP on the Startup tab reads neither NO VACUUM nor NO CIRC WTR (no cooling water for the condenser)' }, NO_COND = { say: 'The condenser has lost its cooling water or its vacuum, so the steam dump stays shut. The condenser has to work again first.' };
  var DIPS = { when: TRIP, unless: [{ p: 'pzr_level_pct', op: '<=', v: 20 }, { p: 'hpi_active', op: '>', v: 0.5 }, { p: 'pressure_mpa', op: '>', v: 15.41 }, { p: 'pressure_mpa', op: '<', v: 14.13 }], say: 'After a trip the pressure falls, and the heaters bring it back in about 12 plant-minutes. Wait. If it keeps falling, the plant is losing water: find the leak and deal with it first.' };
  var NO_ECCS = { p: 'hpi_active', op: '<', v: 0.5, text: 'No safety injection: ECCS on the Emergency tab reads STANDBY, RHR, NO AUTO or NOT AUTO' }, INJECTS = { say: 'Safety injection is pumping water in because the plant lost water or pressure. Do not stop it, and do not start this procedure. Find the cause and deal with it first.' };
  var FEED = { p: 'feed_coupled', op: '>', v: 0, get text() { return 'AUTO is lit under SG FEED' + onTab('feed'); } }, SET_FEED = { get say() { return atTab('feed', 'press AUTO under SG FEED.'); }, hl: ['SG Feed AUTO'] };
  /* the three procedures of a running plant send nobody round in a circle: Hold power fits every load and warms cool water itself, so Raise power may send there and Hold power sends to none of them. A row that another row already explains stays without a word */
  var TURBINE = { p: 'mwe_output', op: '>', v: 5, text: 'Turbine running: Output above 5 MW' }, LOAD_IT = [{ when: OFF, say: '' }, { get say() { return 'The turbine makes no power yet. ' + atTab('turbine', 'press LATCH, then type 10 in LOAD.'); }, hl: ['Turbine — Latch'] }];
  var PARTLY = { when: { p: 'tavg_c', op: '<', v: 278 }, say: '' };
  /* THE LIMITS, by riding each walkthrough from good and bad starts (full stack, 2026-12-28; the numbers: Diagnostic/TUNING_LOG.md, 2026-12-28-develop-zl). MEASURED = a start on each side was ridden; CHOSEN = it lies between them */
  var INDEX = [
    { id: 'heatup', group: 'run', walk: 'pwr_heatup', part: 'Startup Part 1', title: 'Heat the plant up', desc: 'Cold Shutdown to Hot Standby', warp: { 8: '60×', 10: '60×' }, troubles: ['heatup.tanks_locked_out'], ready: true, own: true,
      also: [{ p: 'pump_flow_pct', op: '<', v: 50, text: 'Reactor coolant pumps off: Coolant flow below 50 %', says: 1 }, { p: 'boron_ppm', op: '>=', v: 880, text: 'Enough boron to keep the reactor shut down: Boron 880 ppm or more' }, { p: 'pressure_mpa', op: '>', v: 1.379, text: 'The plant holds its pressure: Primary pressure above 200 psi' }, LEVEL, NO_ECCS],
      unmet: {
        tavg_c: [{ when: RUNS, unless: TRIP, say: 'The reactor is running, so the plant is hot already.', go: ['raise', 'lower', 'hold', 'shutdown'] }, { when: { p: 'tavg_c', op: '>', v: 278 }, say: 'The plant is already hot.', go: ['startup', 'cooldown'] }, { say: 'The plant is partly warm. Read the steps and begin at the first one that is not done yet.' }],
        hpi_active: [INJECTS], pressure_mpa: [{ when: { p: 'pressure_mpa', op: '<', v: 1.379 }, say: 'If you did not lower the pressure yourself, water is leaking out of the plant: find the leak and deal with it first.' }, { when: { p: 'tavg_c', op: '>', v: 95 }, say: '' }, { say: 'Heatup, cooldown tab: press OFF under HEATER and type 50 in the SPRAY box, press Enter, press MANUAL under SPRAY, and wait for Primary pressure to read below 725 psi.', hl: ['Pressurizer Heater — Off'] }],
        boron_ppm: [{ when: { p: 'tavg_c', op: '>', v: 95 }, say: '' }, { say: 'With less boron, pulling the shutdown rods out in step 2.2 can start the reactor. Type 938 in the BORON box, press Enter, and wait.', hl: ['Boron'] }],
        pzr_level_pct: [{ when: { p: 'tavg_c', op: '>', v: 95 }, say: '' }, { say: LEAK }],
        power_pct: [{ say: '' }],
        pump_flow_pct: [{ when: { p: 'tavg_c', op: '>', v: 95 }, say: '' }, { say: 'The pumps are already running. Leave out lines 2.1.3 and 2.1.5.' }] } },
    { id: 'startup', group: 'run', walk: 'pwr_startup', part: 'Startup Part 2', title: 'Start the reactor', desc: 'Hot Standby to 10 % power', warp: { 10: '5×', 11: '5×', 12: '10×' }, troubles: ['startup.turbine_tripped', 'startup.feed_too_late'], ready: true, own: true,
      also: [{ p: 'pump_flow_pct', op: '>', v: 90, text: 'Coolant pumps running: Coolant flow above 90 %', says: 1 }, { p: 'control_bank_steps', op: '<', v: 0.5, text: 'Control rods all the way in: CONTROL reads 0 of 627', says: 2 }, { p: 'shutdown_bank_steps', op: '>', v: 626.5, text: 'Shutdown rods all the way out: SHUTDOWN on the Startup tab reads 627 of 627', says: 2 }, { p: 'mfw_isolated', op: '<', v: 0.5, text: 'Main feed not shut off: RESTORE under SG FEED on the Startup tab is dark' }, { p: 'xenon_pct_eq', op: '<', v: 20, text: 'Little xenon left from the last run: Xenon below 20 % on the Indications tab. Xenon is a gas that absorbs neutrons' }, LEVEL, MSIV, COND],
      unmet: {
        power_pct: [COOLS, { say: 'The reactor is already running.', go: ['raise', 'lower', 'shutdown', 'hold'] }],
        tavg_c: [{ when: RUNS, say: '' }, { when: { p: 'tavg_c', op: '<', v: 278 }, say: 'The water is too cold. Heat it first.', go: ['heatup'] }, { when: { p: 'tavg_c', op: '<', v: 285.83 }, say: 'The water is a little too cold. The reactor coolant pumps warm it. Wait.' }, { say: 'The water is too hot. Startup tab: press AUTO under STEAM DUMP and wait.', hl: ['Steam Dump — Auto'] }],
        pzr_level_pct: [{ when: RUNS, say: '' }, { say: LEAK }], msiv_open: [OPEN_MSIV], steam_dump_c9: [NO_COND],
        pressure_mpa: [{ when: { p: 'tavg_c', op: '<', v: 278 }, say: '' }, DIPS, { when: { p: 'pressure_mpa', op: '<', v: 14.82 }, say: 'If you did not lower the pressure yourself, the plant is losing water or the spray is stuck open. Deal with that first. Then, on the Heatup, cooldown tab, type 2235 in SET PZR PRESSURE and press AUTO under HEATER and SPRAY.', hl: ['Pressure SP'] }, { say: 'Heatup, cooldown tab: type 2235 in SET PZR PRESSURE, press AUTO under HEATER and SPRAY, and wait.', hl: ['Pressure SP'] }],
        pump_flow_pct: [{ say: 'Heatup, cooldown tab: press ON under RCP.', hl: ['RCP — On'] }],
        control_bank_steps: [{ when: RUNS, say: '' }, { say: 'Press FAST, then hold INSERT under CONTROL until it reads 0.', hl: ['Insert'] }],
        shutdown_bank_steps: [{ when: TRIP, say: 'Press SCRAM once to reset it. Then press FAST and, on the Startup tab, WITHDRAW under SHUTDOWN once. Wait about 9 plant-minutes.', hl: ['SCRAM'] }, { say: 'Startup tab: press FAST, then WITHDRAW under SHUTDOWN once. Wait about 9 plant-minutes.', hl: ['Shutdown Bank — Withdraw'] }],
        mfw_isolated: [{ when: RUNS, say: '' }, { when: TRIP, say: 'The plant shut main feed off after the trip. Press SCRAM once to reset it. Then, on the At power tab, press RESTORE under SG FEED.', hl: ['MFW Restore'] }, { say: 'Main feed is still shut off from the last trip. At power tab: press RESTORE under SG FEED.', hl: ['MFW Restore'] }],
        xenon_pct_eq: [{ when: RUNS, say: '' }, { say: 'The reactor ran not long ago, and xenon still absorbs neutrons. With 920 ppm of boron the reactor does not start, or the rods end too far out to raise power afterwards. Wait until most of the xenon is gone, a little over two plant-days after full power.' }] } },
    { id: 'raise', group: 'run', walk: 'pwr_raise_power', part: 'Startup Part 3', title: 'Raise power', desc: 'To any higher load, up to 100 MW', ready: true, own: true, example: 'from 10 MW to full power',
      start: [{ p: 'power_pct', op: '>', v: 9, text: 'Reactor at power: Reactor power above 9 %' }, TURBINE, { p: 'load_cmd_mwe', op: '<', v: 99.5, text: 'Not at full load yet: LOAD reads below 100 MW' }, { p: 'tavg_tref_dev_c', op: '>', v: -5 / 1.8, text: 'Water warm enough: ΔREF, under SCRAM, reads above −5.0' },
        FEED, STEADY,
        { p: 'ir_high_blocked', op: '>', v: 0.5, get text() { return 'IR HIGH FLUX, an automatic shutdown meant for startup only, reads BLOCKED in the TRIP BLOCKS list' + onTab('blocks'); } }, { p: 'pr_low_setpoint_blocked', op: '>', v: 0.5, get text() { return 'PR HIGH (LOW SETPT), another one meant for startup only, reads BLOCKED in the TRIP BLOCKS list' + onTab('blocks'); } }],
      walk_also: [{ p: 'boron_ppm', op: '>', v: 900 }],
      unmet: {
        power_pct: [{ when: OFF, say: 'The reactor is shut down.', go: ['startup', 'heatup'] }, { say: 'Reactor power is too low.', go: ['startup'] }], mwe_output: LOAD_IT,
        load_cmd_mwe: [{ say: 'The plant is already at full load.', go: ['hold', 'lower'] }],
        tavg_tref_dev_c: [{ when: OFF, say: '' }, { say: 'The water is too cool, and a higher load cools it more. Warm it first: step 2.1 of Hold power does that.', go: ['hold'] }],
        feed_coupled: [{ when: OFF, say: '' }, SET_FEED], pressure_mpa: UNSTEADY,
        ir_high_blocked: [{ when: OFF, say: '' }, { say: 'Startup tab: press TRIP BLOCKS, then BLOCK on that row.', hl: ['Trip Blocks'] }],
        pr_low_setpoint_blocked: [{ when: OFF, say: '' }, { say: 'Startup tab: press TRIP BLOCKS, then BLOCK on that row.', hl: ['Trip Blocks'] }] } },
    { id: 'hold', group: 'run', walk: 'pwr_hold_power', part: 'Hold Full Power', title: 'Hold power', desc: 'At any load, while xenon changes', ready: true, own: true, example: 'three plant-hours at full power',
      start: [{ p: 'power_pct', op: '>', v: 8, text: 'Reactor at power: Reactor power above 8 %' }, TURBINE, FEED, STEADY],
      unmet: { power_pct: [{ when: OFF, say: 'The reactor is shut down.', go: ['startup', 'heatup'] }, { say: 'Reactor power is too low.', go: ['startup'] }], mwe_output: LOAD_IT, feed_coupled: [{ when: OFF, say: '' }, SET_FEED], pressure_mpa: UNSTEADY } },
    /* walk_also: MEASURED 2026-12-28, the walkthrough on plants not its own: xenon not settled at 915 ppm, after Raise power, rods 60 steps in, from 80 MW: finished. From 50 MW and 10 MW: tripped, its first stage raises the load to 75. Six hours after Raise power, left alone, the water at 500 °F: tripped. 75 MW and 560 °F are CHOSEN between the starts that finished (80 MW, 566 °F) and those that did not; the edge itself was not looked for */
    { id: 'lower', group: 'run', walk: 'pwr_lower_power', part: 'Shutdown Part 1', title: 'Lower power', desc: 'To any lower load, down to 15 MW', ready: true, own: true, example: 'from full power to 15 MW',
      start: [{ p: 'power_pct', op: '>', v: 10, text: 'Reactor at power: Reactor power above 10 %' }, TURBINE, { p: 'load_cmd_mwe', op: '>', v: 15.5, text: 'Above the lowest load: LOAD reads above 15 MW' }, FEED, STEADY], walk_also: [{ p: 'load_cmd_mwe', op: '>', v: 75.5 }, { p: 'tavg_c', op: '>', v: 293.33 }],
      unmet: {
        power_pct: [{ when: OFF, say: 'The reactor is already shut down.', go: ['cooldown', 'heatup', 'startup'] }, { say: 'Reactor power is already low.', go: ['shutdown', 'startup'] }],
        mwe_output: [{ when: OFF, say: 'The turbine stopped with the reactor.' }, { say: 'The turbine makes no power yet. Load it first.', go: ['startup'] }],
        load_cmd_mwe: [{ when: OFF, say: '' }, { say: 'The load is already down to 15 MW or less.', go: ['shutdown'] }], pressure_mpa: UNSTEADY,
        feed_coupled: [{ when: OFF, say: 'Main feed is not used while the reactor is shut down.' }, SET_FEED] } },
    { id: 'shutdown', group: 'run', walk: 'pwr_shutdown', part: 'Shutdown Part 2', title: 'Shut the reactor down', desc: '15 MW to Hot Standby', ready: true, own: true,
      unmet: { power_pct: [{ when: OFF, say: 'The reactor is already shut down.', go: ['cooldown', 'startup', 'heatup'] }, { when: { p: 'power_pct', op: '>', v: 30 }, say: 'Lower the power first.', go: ['lower'] }, { say: 'Reactor power is below 9 % already. You can shut the reactor down from here too.' }] } },
    { id: 'cooldown', group: 'run', walk: 'pwr_cooldown', part: 'Shutdown Part 3', title: 'Cool the plant down', desc: 'Hot Standby to Cold Shutdown', warp: { 4: '60×', 8: '10×', 11: '10× until the spray is off, then 60×' }, troubles: ['cooldown.blocks_released'], ready: true, own: true,
      also: [{ p: 'pump_flow_pct', op: '>', v: 90, text: 'Coolant pumps running: Coolant flow above 90 %', says: 1 }, { p: 'sg_level_pct', op: '>', v: 30, text: 'Water in the steam generator: Steam gen. level above 30 %', says: 1 }, { p: 'steam_dump_press_mode', op: '>', v: 0.5, text: 'Steam dump holding Steam pressure: STEAM DUMP on the Heatup, cooldown tab reads HOLDS PRESSURE', says: 2 }, MSIV, COND, { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.5, text: 'At pressure: Primary pressure 2165 to 2305 psi' }, LEVEL, NO_ECCS],
      unmet: {
        power_pct: [COOLS, { say: 'The reactor is still running.', go: ['shutdown', 'lower'] }],
        tavg_c: [{ when: RUNS, say: '' }, { when: { p: 'tavg_c', op: '<', v: 95 }, say: 'The plant is already cold.', go: ['heatup'] }, { when: { p: 'tavg_c', op: '<', v: 278 }, say: 'The plant is partly cooled. Read the steps and begin at the first one that is not done yet.' }, { say: 'The water is still too hot. Startup tab: press AUTO under STEAM DUMP and wait.', hl: ['Steam Dump — Auto'] }],
        pump_flow_pct: [{ when: { p: 'tavg_c', op: '<', v: 278 }, say: '' }, { say: 'Heatup, cooldown tab: press ON under RCP.', hl: ['RCP — On'] }],
        msiv_open: [PARTLY, OPEN_MSIV], steam_dump_c9: [PARTLY, NO_COND], pzr_level_pct: [{ say: LEAK }], hpi_active: [INJECTS],
        pressure_mpa: [PARTLY, DIPS, { when: { p: 'pressure_mpa', op: '>', v: 15.41 }, say: 'Heatup, cooldown tab: type 2235 in SET PZR PRESSURE, press AUTO under HEATER and SPRAY, and wait.', hl: ['Pressure SP'] }, { say: 'If you did not lower the pressure yourself, the plant is losing water or the spray is stuck open. Deal with that first. Then, on the Heatup, cooldown tab, type 2235 in SET PZR PRESSURE and press AUTO under HEATER and SPRAY.', hl: ['Pressure SP'] }],
        sg_level_pct: [{ say: 'Startup tab: press AUTO under AUX FEED and wait.', hl: ['AFW — Auto'] }],
        steam_dump_press_mode: [{ when: RUNS, say: '' }, { when: { p: 'tavg_c', op: '<', v: 278 }, say: '' }, { say: 'Startup tab: press AUTO under STEAM DUMP, even if it is already green. After a trip it still holds Coolant temp until you press it.', hl: ['Steam Dump — Auto'] }] } },
    { id: 'xenon', group: 'run', title: 'Start again after a trip', desc: 'With xenon in the core' },
    { id: 'pressure', group: 'systems', walk: 'pwr_pressure_control', part: 'Pressure Control', title: 'Control the pressure by hand', desc: 'Heaters and spray, then AUTO', ready: true, own: true,
      also: [{ p: 'mwe_output', op: '>', v: 98.5, text: 'Full load: Output 100 MW' }], minutes: 15,
      unmet: {
        pressure_mpa: [{ when: { p: 'tavg_c', op: '<', v: 278 }, say: 'The plant is not hot.', go: ['heatup'] }, { say: 'At power tab: type 2235 in SET PZR PRESSURE, press AUTO under HEATER and SPRAY, and wait.', hl: ['Pressure SP'] }],
        pump_flow_pct: [{ say: 'Heatup, cooldown tab: press ON under RCP.', hl: ['RCP — On'] }],
        mwe_output: [{ say: 'The steps work here too, but Subcooling is higher than they say: it is 43 °F only at full load.' }] } },
    { id: 'sg_level', group: 'systems', walk: 'pwr_sg_level', part: 'Steam Generator Level', title: 'Control the steam generator level by hand', desc: 'With the feed pumps, then AUTO', ready: true, own: true, minutes: 15, also: [STEADY],
      unmet: {
        mwe_output: [{ when: OFF, say: 'The reactor is shut down.', go: ['startup', 'heatup'] }, { say: 'The feed numbers in the steps fit 50 MW. Bring the load there first.', go: ['raise', 'lower'] }],
        sg_level_pct: [{ when: OFF, say: '' }, { say: 'At power tab: press AUTO under SG FEED and wait for 65 %.', hl: ['SG Feed AUTO'] }], pressure_mpa: UNSTEADY } },
    { id: 'boron', group: 'systems', title: 'Change the boron', desc: 'How much, and how long it takes' },
    { id: 'dump', group: 'systems', title: 'Use the steam dump', desc: 'Remove heat without the turbine' },
    { id: 'rhr', group: 'systems', title: 'Use the cooldown system (RHR)', desc: 'Remove heat from a cool plant' },
    { id: 'al_pzr', group: 'alarms', title: 'Pressurizer Level Far Below Program', alarm: 'pzr_level_low', desc: '' },
    { id: 'al_sg', group: 'alarms', title: 'Steam Generator Level Low', alarm: 'sg_level_low', desc: '' },
    { id: 'al_temp', group: 'alarms', title: 'High Coolant Temperature', alarm: 'high_tavg', desc: '' },
    { id: 'al_subcool', group: 'alarms', title: 'Low Subcooling Margin', alarm: 'subcooling_low', desc: '' },
    { id: 'em_trip', group: 'emergency', title: 'After a reactor trip', desc: '' },
    { id: 'em_leak', group: 'emergency', title: 'Leak from the coolant loop', desc: '' },
    { id: 'em_tube', group: 'emergency', title: 'Leak in a steam generator tube', desc: '' },
    { id: 'em_steam', group: 'emergency', title: 'Steam line break', desc: '' },
    { id: 'em_feed', group: 'emergency', title: 'Main feed lost', desc: '' },
    { id: 'em_power', group: 'emergency', title: 'Electric power lost', desc: '' }
  ];
  function entry(id) { return INDEX.filter(function (e) { return e.id === id; })[0] || null; }
  function walk(e) { return e && e.walk && RD.MANUAL_PROCEDURES ? (RD.MANUAL_PROCEDURES.pwr2 || []).filter(function (p) { return p.id === e.walk; })[0] || null : null; }

  /* ---- the three procedures with a text of their own: Raise power, Hold power, Lower power, at any load. THIS IS THE SOURCE: their walkthroughs are fixed examples and no line here is made from one.
   * The numbers were ridden, full stack, seeds 42 and 7 (Diagnostic/TUNING_LOG.md, 2026-12-28-develop-zo); test/run_procedures_ride.js reads them out of these words and rides them again.
   * CHANGES: how much the boron changes with the load, for both directions. A CHANGE and never a setting: the right number of ppm depends on the xenon and the rods of the day.
   * A box of the panel is named by its name; where it stands comes from RD.BoardCol: tabOf() is '' for the top of the panel and else the tab, so a box that moves takes its texts with it */
  var CHANGES = { rate: 2, stage: 25, rows: [25, 20, 15], per: 1, high: 1.5, high_at: 600, band: 5, wait_up: 3, low: 15 };
  function tabOf(box) { var C = RD.BoardCol, L = !C || C.TOP.indexOf(box) >= 0 ? [] : Object.keys(C.TABS).filter(function (k) { return C.IN[k].indexOf(box) >= 0; }); return L.length ? C.TABS[L.indexOf('power') >= 0 ? 'power' : L[0]] : ''; }
  function atTab(box, t) { var k = tabOf(box); return k ? k + ' tab: ' + t : up(t); }
  function onTab(box) { var k = tabOf(box); return k ? ' on the ' + k + ' tab' : ''; }
  function inBoron(t) { return atTab('boron', tabOf('boron') ? low(t) : t); }
  function table(up) {
    var C = CHANGES, ppm = function (n) { return Math.round(n) + ' ppm'; }; return !up ? { head: ['Load change', 'BORON higher by'], rows: C.rows.map(function (m) { return [m + ' MW', ppm(m * C.per)]; }).concat([['any other', C.per + ' ppm for each MW']]) } :
      { head: ['Load change', 'BORON lower by', 'if CONTROL reads ' + C.high_at + ' or more'], rows: C.rows.map(function (m) { return [m + ' MW', ppm(m * C.per), ppm(m * C.high)]; }).concat([['any other', C.per + ' ppm for each MW', C.high + ' ppm for each MW']]) };
  }
  var DREF = '\u0394REF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (\u2212) the temperature that fits the load.', XE = 'xenon, a gas that absorbs neutrons,';
  /* the plant starts with RATE at 2 (owner, 2026-12-28); a saved plant may still read 5 */
  function setRate() { return ['if', atTab('turbine', 'if RATE (how fast LOAD changes, in MW a minute) does not read 2, type 2 in it and press Enter.'), ['Load Rate']]; }
  /* the rods, and the boron where the rods have no room left: the same lines in all three */
  function RANGE(end, wait, hot) { var W = function (n) { return ', wait ' + n + ' plant-minute' + (n > 1 ? 's' : '') + ' and read \u0394REF again.'; }; wait = wait || 1; return [
    ['keep', 'Keep \u0394REF between \u22125.0 and +5.0. In range, leave the rods alone.', []],
    ['if', 'If \u0394REF reads ' + (hot ? '+5.0 to +9.9' : '+5.0 or more') + ', tap INSERT 5 times' + W(wait), ['Insert']],
    ['if', 'If \u0394REF reads \u22125.0 or less and CONTROL reads below 619, tap WITHDRAW 5 times' + W(wait), ['Withdraw']],
    ['if', inBoron('If \u0394REF reads \u22125.0 or less and CONTROL reads 619 or more, the rods are almost all the way out: type a number 10 lower than the one in the BORON box instead, press Enter, and wait 10 plant-minutes.' + (end || '')), ['Boron Target']]
  ].reduce(function (L, l, i) { if (i === 1 && hot) L.push(['if', 'If \u0394REF reads +' + hot + ' or more, tap INSERT 5 times' + W(1), ['Insert']]); L.push(l); return L; }, []); }
  function wShut() { return ['If the SHUTDOWN number is falling, or has stopped below 627', '', 'The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.', [['do', atTab('shut', 'press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.'), ['Shutdown Bank \u2014 Withdraw']]]]; }
  function wLetdown() { return ['If LETDOWN reads ISOLATED', '', 'Letdown is the pipe that takes water out of the reactor\'s water loop. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.', [['do', atTab('ltd', 'press OPEN under LETDOWN.'), ['Letdown \u2014 Open']]]]; }
  /* RIDDEN 2026-12-29: 100 to 80 MW at 20 MW a minute first, then these lines down to 15 MW, four rides: no trip and no alarm; the dump was open for 24 to 31 plant-minutes, up to 60 %, \u0394REF to +12.7, 60 taps, not 20 to 35. AUTO pressed as soon as it closed changed nothing in the ride */
  function wDump() { return ['If STEAM DUMP reads ARMED', '', 'The load fell faster than 5 MW a minute, so the plant has made the steam dump ready to open. When the water gets warm, it opens and takes heat that the turbine no longer takes. Reactor power then stays higher, and you need more taps on INSERT than usual. The steps still work.', [['do', 'Keep \u0394REF in range with the rods as in step 2.2. The steam dump shuts as the water cools.', []], ['if', atTab('dump', 'if AUTO under STEAM DUMP turns yellow, press it. The steam dump then no longer reads ARMED.'), ['Steam Dump \u2014 Auto']]]]; }
  function wBlocks() { return ['If IR HIGH FLUX or PR HIGH (LOW SETPT) does not read BLOCKED in the TRIP BLOCKS list', '', 'These two are automatic shutdowns of the reactor that are meant for startup only. A block switches one off. Both blocks release by themselves when Reactor power falls below 8 %. Without the blocks the reactor shuts down at 25 % on the way up.', [['do', atTab('blocks', 'press TRIP BLOCKS, then press BLOCK on the IR HIGH FLUX row and on the PR HIGH (LOW SETPT) row.'), ['Trip Blocks']], ['if', 'If a row does not read BLOCKED, wait a plant-minute and repeat.', []]]]; }
  /* what to do under the limit. RIDDEN from the same low pressure, 30 plant-minutes: LOAD 10 under Output, with the rods in range, was the one way that never tripped and always brought the pressure up; WITHDRAW alone and LOAD typed at Output tripped from 10 MW and changed nothing with the rods out (TUNING_LOG.md, 2026-12-28-develop-zo) */
  /* 2036 or 2100. MEASURED 2026-12-29, load typed 10 under Output at each limit, seeds 1 2 3 5 7, 30 plant-minutes: lowering, at 2100 psi the pressure came back to 2167 to 2182, at 2036 it stayed at 1900 to 1950 in all five; raising, at 2036 it came back to 2034 to 2076 */
  function lowPressure(psi, up) { return ['If the alarm "Pressurizer Pressure Low" comes on', 'In step 2.2', (up ? 'The higher load cools the water. ' : 'The boron cools the water. ') + 'Cooler water shrinks, so the pressure falls. A lower load takes less heat out of the water, so it warms and the pressure rises again.' + (up ? ' While the load rises the pressure can dip to about 2040 psi and come back by itself, so the limit here is 2036 psi.' : ' The boron you added goes on cooling the water for some minutes. If you act later than at 2100 psi, the pressure does not come back.'), [
    ['do', 'Leave it only while Primary pressure reads above ' + psi + ' psi. It goes out by itself once Primary pressure recovers.', []],
    ['if', 'If Primary pressure reads ' + psi + ' psi or less, type a number in LOAD that is 10 lower than Output, press Enter, and keep \u0394REF in range with the rods as in step 2.2.', ['Load Setpoint']]]]; }
  var W_TRIP = ['If the reactor trips', '', '', [['do', 'Stop here. These steps work only while the reactor runs. Go back to All procedures: the ones that fit the plant now are marked.', []]]];
  /* THE BORON THE WRONG WAY ROUND (the owner did it, 2026-12-28: 100 to 80 MW with 20 ppm less, rods in to 532). Ridden both ways: the box is off by twice the change, and typing that brings the plant back */
  function wrongWay(up) { return up ?
    ['If \u0394REF falls to \u22125.0 while you wait for +3.0, or CONTROL climbs toward 627 (the rods are almost all the way out)', 'In steps 2.1 and 2.2', 'Look at the BORON number you typed in line 2.1.4. A higher one than before went the wrong way: more boron cools the water, and the rods must come out to make up for it.', [
      ['if', 'If you typed a lower number, the boron is right: leave it, and keep \u0394REF in range with the rods as in step 2.2. The next lines are not for you.', []],
      ['if', inBoron('If you typed a higher number, correct the BORON box: take the change from the table, double it and take it off the number in the box now. Type the result and press Enter. Before you press Enter, the BORON card must read WILL DILUTE: stronger reaction. Example, 20 MW: the table says 20, the box reads 720, so type 680.'), ['Boron Target']],
      ['do', 'Leave LOAD where it is, and keep \u0394REF in range with the rods as in step 2.2.', []],
      ['if', 'If Reactor power fell below 8 %, set the two trip blocks again, as in 3.4.', ['Trip Blocks']],
      ['do', 'Wait for BORON to read HOLD, then go back to line 2.1.5.', []]]] :
    ['If CONTROL falls by 40 or more in one stage (the rods go far in)', 'In step 2.2', 'Look at the BORON number you typed in line 2.1.4. A lower one than before went the wrong way: less boron warms the water, and the rods must go in to make up for it.', [
      ['if', 'If you typed a higher number, the boron is right: leave it, and keep \u0394REF in range with the rods as in step 2.2. The next lines are not for you.', []],
      ['if', inBoron('If you typed a lower number, correct the BORON box: take the change from the table, double it and add it to the number in the box now. Type the result and press Enter. Before you press Enter, the BORON card must read WILL ADD: weaker reaction. Example, 20 MW: the table says 20, the box reads 593, so type 633.'), ['Boron Target']],
      ['do', 'Leave LOAD where it is, and keep \u0394REF in range with the rods as in step 2.2. \u0394REF can fall to about \u221214.0 before it comes back.', []],
      ['do', 'Wait for BORON to read HOLD, with \u0394REF in range.', []]]]; }
  var OWN = {
    raise: function () { return {
      purpose: 'Take the plant from its load to any higher one, up to 100 MW, in stages of 25 MW or less. In each stage you change two numbers in opposite directions: BORON goes DOWN, LOAD goes UP. You lower BORON first: less boron lets the reactor make more heat, so the water warms. Then you raise LOAD, and the turbine takes that heat away. The rods correct what is left. ' + DREF + ' A stage takes about 20 plant-minutes.',
      steps: [
        { goal: 'BORON goes down first, and the water warms up.', minutes: [5, 12], why: 'Neutrons are the particles that keep the reaction going. Boron in the water absorbs them, so less boron lets the reactor make more power. A reactor that makes more power has hotter fuel, and hotter fuel takes up more neutrons without making power from them. That makes the reaction weaker again. Less boron makes up for it: on this plant about 1 ppm for each MW. The boron falls slowly, about 2 ppm a plant-minute, so you start it before the load. When the rods are almost all the way out (CONTROL 600 or more), they have little room left to help, so you lower the boron by 1.5 times as much: the right column of the table. After a large fall of the load, xenon, a gas that absorbs neutrons, is still building up fast, and it cools the water while you go up.', lines: [
          ['if', 'If the load has fallen by more than 50 MW in the last 2 plant-hours, hold it for 2 plant-hours first, with "Hold power".', []],
          ['do', 'Choose the next load: at most 25 MW above the number in LOAD.', ['Load Setpoint']], setRate(),
          ['do', inBoron('Lower the BORON number: read it, type a lower one in the BORON box and press Enter. The new number must be LOWER than the old one. Before you press Enter, the BORON card must read WILL DILUTE: stronger reaction. Example, 50 to 70 MW with CONTROL at 580: 20 lower, so 700 becomes 680. This table gives the change:'), ['Boron Target'], table(1)],
          ['do', 'Wait for \u0394REF to read +3.0 or more.', []] ] },
        { goal: 'Raise the load and keep the water at its temperature.', minutes: [10, 20], why: 'The higher load takes more heat out of the water right away, and the reactor\'s power rises a little later, so the water cools first. The boron is still falling meanwhile and warms it again, so \u0394REF swings to both sides. Five taps move it a few degrees, and the water takes about a minute to show it.', lines: [
          ['do', 'Type the new load in LOAD and press Enter.', ['Load Setpoint']]].concat(RANGE(), [
          ['do', 'Wait for Output to reach the new load and for \u0394REF to stay in range for 2 plant-minutes.', []] ]) },
        { goal: 'Go on to the next stage, or stay at this load.', why: 'After every change of load the amount of ' + XE + ' changes too, for a day or more. It moves Coolant temp by itself, so no load stays steady unless you keep correcting the boron.', lines: [
          ['if', 'If you want a higher load, repeat steps 2.1 and 2.2.', []],
          ['do', 'At the load you want, go to "Hold power" within 15 plant-minutes.', []] ] } ],
      wrong: [ wrongWay(1), ['If TRIP is lit beside LOAD', '', 'The turbine has tripped: its steam valves are shut, so it slows down and makes no electricity. LATCH makes it ready to take steam again.', [['do', atTab('turbine', 'press LATCH. Then type your load in LOAD again and press Enter.'), ['Turbine \u2014 Latch', 'Load Setpoint']]]],
        ['If LOAD reads less than the number you typed', 'In step 2.2', 'The plant lowered it because the water was too hot.', [['do', 'Tap INSERT 5 times, wait a plant-minute, and repeat until \u0394REF reads below +5.0.', ['Insert']], ['do', 'Type your number in LOAD again and press Enter.', ['Load Setpoint']]]],
        wBlocks(), wShut(), wLetdown(),
        lowPressure(2036, 1), W_TRIP ],
      outcome: 'The plant is at the load you chose. The amount of ' + XE + ' keeps changing for a day or more, and the water temperature moves with it. Next: "Hold power".' }; },
    hold: function () { return {
      purpose: 'Keep the plant steady at any load. After every change of load, the amount of ' + XE + ' rises or falls for a day or more. More xenon cools the water, and less xenon warms it. You make up for it with small changes of the boron. ' + DREF,
      steps: [
        { goal: 'Bring the water to the temperature that fits the load.', why: 'After a change of load the boron is still changing toward the number you typed for some minutes, and it moves the water temperature. The rods act within a minute, so they do the first correction.', lines: RANGE().concat([['do', 'Wait for BORON to read HOLD (the boron has reached the number you typed), with \u0394REF in range.', []]]) },
        { goal: 'Look every 15 plant-minutes and correct the boron.', minutes: 15, why: 'The rods stay where they are, so there is room to move them at the next change of load. A number typed now shows in \u0394REF only 10 to 20 plant-minutes later, so one small change at each look is enough. A larger one would push \u0394REF out on the other side. When Xenon reads below 80 %, it moves the temperature more slowly, so a change of 5 is enough. At a low load xenon builds up fastest in the first hour, faster than one change of 10 can follow.', lines: [
          ['do', 'In this step leave the rods alone. Correct with the boron only.', []],
          ['do', 'Wait 15 plant-minutes, then read \u0394REF.', []],
          ['if', 'If Xenon on the Indications tab reads below 80 %, use 5 instead of 10 in the next two lines.', []],
          ['if', inBoron('If \u0394REF reads \u22124.0 or less, type a number 10 lower than the one in the BORON box and press Enter.'), ['Boron Target']],
          ['if', inBoron('If \u0394REF reads +4.0 or more, type a number 10 higher than the one in the BORON box and press Enter.'), ['Boron Target']],
          ['if', 'If \u0394REF falls below \u22125.0 in the first hour at a low load, keep to this step. It can fall to about \u221214.0 and then comes back.', []],
          ['do', 'Repeat step 2.2 for as long as you hold the load.', []] ] } ],
      wrong: [ wShut(), wLetdown(), wBlocks(), W_TRIP ],
      outcome: 'You can leave this load at any time: with "Raise power", "Lower power" or, at 15 MW, "Shut the reactor down".' }; },
    lower: function () { return {
      purpose: 'Take the plant from its load to any lower one, down to 15 MW, in stages of 25 MW or less. In each stage you change two numbers in opposite directions: BORON goes UP, LOAD goes DOWN. More boron makes the reaction weaker, so the reactor makes less heat. The rods correct what is left. ' + DREF + ' A stage takes about 15 plant-minutes.',
      steps: [
        { goal: 'BORON goes up, LOAD goes down.', why: 'Neutrons are the particles that keep the reaction going. Boron in the water absorbs them, so more boron makes the reaction weaker. At a lower load the reactor makes less power, so its fuel is cooler. Cooler fuel takes up fewer neutrons without making power from them, so more are left and the power would rise again. More boron makes up for that: on this plant about 1 ppm for each MW. ' + up(XE) + ' builds up for hours after the load falls and adds to the boron. Below 15 MW the reactor comes too close to 8 % power, where two trip blocks release.', lines: [
          ['do', 'Choose the next load: at most 25 MW below the number in LOAD, and not below 15 MW.', ['Load Setpoint']], setRate(),
          ['if', 'If \u0394REF reads \u22125.0 or less, the water is cool already, and more boron would cool it further: skip line 2.1.4.', []],
          ['do', inBoron('Raise the BORON number: read it, type a higher one in the BORON box and press Enter. The new number must be HIGHER than the old one. Before you press Enter, the BORON card must read WILL ADD: weaker reaction. Example, 100 to 80 MW: 20 higher, so 613 becomes 633. This table gives the change:'), ['Boron Target'], table(0)],
          ['do', 'Type the new load in LOAD and press Enter. Do not wait for the boron.', ['Load Setpoint']],
          ['keep', 'Do not press UNLOAD under RATE. It takes the whole load off at once: the reactor still makes its heat, and nothing takes it away fast enough. From 100 MW the reactor trips within 8 seconds. With LOAD, the load falls slowly enough for the reactor to follow.', []] ] },
        { goal: 'Keep the water at its temperature while the load falls.', minutes: [10, 17], why: 'The turbine takes less heat right away, and the reactor\'s power falls a little later, so the water warms first. The boron rises slowly and cools it again. Five taps move \u0394REF a few degrees, and the water takes about a minute to show it. The boron you added is still on its way meanwhile, so a second set of taps right after that goes too far. That is why you wait 3 plant-minutes here. At +10.0 or more the falling load warms the water faster than five taps every 3 minutes can cool it, so there you tap every minute. The walkthrough "Lower Power" waits one plant-minute every time. That works in its fixed stages. This procedure starts from any load, also on a plant that reached full power only today, and there one minute is too short.', lines: RANGE(' This is the only case in this procedure where BORON goes down.', 3, '10.0').concat([
          ['do', 'Wait for Output to reach the new load and for \u0394REF to stay in range for 2 plant-minutes.', []] ]) },
        { goal: 'Go on to the next stage, or stay at this load.', why: up(XE) + ' keeps building up for some hours after the load has fallen, and it cools the water. No load stays steady unless you keep correcting the boron.', lines: [
          ['if', 'If you want a lower load, repeat steps 2.1 and 2.2.', []],
          ['do', 'At the load you want, go to "Hold power" within 15 plant-minutes. At 15 MW you can go to "Shut the reactor down" instead.', []] ] } ],
      wrong: [ wrongWay(0), wDump(), wShut(), wLetdown(),
        lowPressure(2100, 0), W_TRIP ],
      outcome: 'The plant is at the load you chose. The amount of ' + XE + ' keeps changing for a day or more, and the water temperature moves with it. Next: "Hold power", or at 15 MW "Shut the reactor down".' }; }
  };
  function written(e, p) {
    var w = OWN[e.id](), L = function (rows, no) { return number(rows.map(function (l) { return { kind: l[0], t: l[1], hl: l[2], table: l[3] }; }), no); };
    return show({ id: e.id, walk: e.walk, title: e.title, group: e.group, own: 1, from: p.from, purpose: w.purpose, outcome: w.outcome, start: { kind: 'conditions', title: 'Prerequisites', rows: e.start.map(function (q, i) { return { no: '1.' + (i + 1), text: q.text, check: { p: q.p, op: q.op, v: q.v, tol: q.tol } }; }) },
      steps: w.steps.map(function (s, i) { var no = '2.' + (i + 1), m = s.minutes || null; return { no: no, goal: s.goal, tab: '', minutes: m, warp: m ? '10\u00d7' : '', why: s.why, lines: L(s.lines, no) }; }),
      wrong: w.wrong.map(function (q, i) { return { no: '3.' + (i + 1), goal: q[0], span: q[1], why: q[2], lines: L(q[3], '3.' + (i + 1)) }; }) });
  }

  /* ---- words */
  var DOES = /^(?:Then |Now )?(?:Press|Type|Tap|Hold|Lower|Raise|Take|Open|Close|Set|Wait|Leave|Check|Read|Insert|Withdraw|Stop|Turn|Do not|On the|In the)\b/, LIVE = /\b(?:the clock|time warp|Rewind|at the speeds the steps give)\b/i;
  function low(s) { return /^(?:The|They|A|An|This|These|There|Then|On|In|If|When|Press|Type|Tap|Hold|Lower|Raise|Take|Open|Close|Set|Wait|Leave|Check|Read|Stop|Do)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }
  function up(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function sentences(t) { return String(t).split(/(?<=[a-zA-Z)%°\d"][.!?])\s+(?=[A-Z\u0394"(])/); }
  function word(x) { return x && typeof x === 'object' ? x.learning : x || ''; }
  /* a walkthrough's words where they speak of the walkthrough: its step numbers, its name, the live card's own keys */
  var STEPS = 0;   // how many steps the procedure being built has: "step 10" is one of them, "step 492 of 627" is where the rods stand
  function said(t) {
    var ref = function (n) { return +n > 0 && +n <= STEPS; };
    t = String(t).replace(/\bpress Continue\b( when it lights)?/g, 'go on').split('\n').map(function (l) { return sentences(l).filter(function (s) { return !LIVE.test(s); }).join(' '); }).join('\n').replace(/\b([Ss]tep )(\d+)\b(?!\.\d| of \d)/g, function (m, a, n) { return ref(n) ? a + '2.' + n : m; }).replace(/\b([Ss]teps )(\d+)( and | to )(\d+)\b(?!\.\d| of \d)/g, function (m, a, n, b, k) { return ref(n) && ref(k) ? a + '2.' + n + b + '2.' + k : m; }).replace(/\bnext walkthrough\b/g, 'next procedure').replace(/\b([Tt])his walkthrough\b/g, '$1his procedure');
    INDEX.forEach(function (e) { if (e.part && /Part \d/.test(e.part)) t = t.split(e.part).join('"' + e.title + '"'); }); return t;
  }
  /* "Startup tab: RATE reads above 2. Type 2 in it and press Enter." -> "Startup tab: if RATE reads above 2, type 2 in it and press Enter." */
  function ifLine(t) {
    var m = /^((?:[A-Z][a-z, ]+) tab: )/.exec(t), tab = m ? m[1] : '', S, i = 0, c, rest; t = t.slice(tab.length); if (/^(?:if|after|when)\b/i.test(t)) return tab + (tab ? low(t) : up(t));
    S = sentences(t); while (i < S.length && !DOES.test(S[i]) && !/^When\b/.test(S[i])) { if (/: [a-z]/.test(S[i])) { c = S[i].split(/: (?=[a-z])/); S.splice(i, 1, c[0] + '.', up(c.slice(1).join(': '))); } i++; }
    if (!i || i >= S.length) return tab + t;
    c = S.slice(0, i).map(function (s) { return low(s.replace(/[.!]$/, '')); }); rest = S.slice(i); rest[0] = rest[0].replace(/^On the ([^,.]+ tab), (.+)\.$/, '$2 on the $1.');
    return tab + (tab ? 'if ' : 'If ') + c.join(' and ') + (/^When\b/.test(rest[0]) ? ': ' : ', ') + low(rest[0]) + (rest.length > 1 ? ' ' + rest.slice(1).join(' ') : '');
  }
  function same(a, b) { return !!a && !!b && a.length > 0 && a.join('|') === b.join('|'); }
  function list(x) { return x ? [].concat(x) : []; }
  function covered(d, st) {   // the same press, later on the same reading
    var q = list(d.when)[0]; return !!q && d.n != null && st.do.some(function (r) { var w = list(r.when)[0]; return r !== d && !r.fix && w && r.n === d.n && same(r.hl, d.hl) && w.p === q.p && /^>/.test(w.op) === /^>/.test(q.op); });
  }
  /* the condition of a line in bare words: "If STEAM DUMP reads ARMED, it opens ..." and "STEAM DUMP reads ARMED." are the same trouble */
  function cond(t) { return sentences(t.replace(/^[A-Z][a-z, ]+ tab: /, ''))[0].split(', ')[0].toLowerCase().replace(/^if /, '').replace(/\b(?:the|a|an)\b/g, '').replace(/\b(?:reads|is|are)\b/g, '=').replace(/[^a-z0-9%=.]+/g, ' ').replace(/[. ]+$/, '').trim(); }
  function told(t, W3, n) { var c = cond(t); return W3.some(function (w) { if (w.span && (n < w.span[0] || n > w.span[1])) return false; var g = cond(w.goal); return g.indexOf(c) === 0 || c.indexOf(g) === 0; }); }
  function inSteps(s) { return s[0] === s[1] ? 'in step 2.' + s[0] : s[1] === s[0] + 1 ? 'in steps 2.' + s[0] + ' and 2.' + s[1] : 'in steps 2.' + s[0] + ' to 2.' + s[1]; }
  function rules(e) { var W = {}; return (RD.INSTRUCTOR_RULES || []).filter(function (r) { return r.leg === e.walk && r.steps && ((e.troubles || []).indexOf(r.id) >= 0 || r.quiet_s != null && r.steps[1] > r.steps[0]) && !/gauge_wrong$/.test(r.id) && !W[r.id] && (W[r.id] = 1); }).sort(function (a, b) { return b.priority - a.priority; }); }
  function hlOf(st, d) { if (d.hl) return d.hl; var a = st.accs && d.rows && st.accs[d.rows[0]]; return (a && a.hl) || st.hl || []; }

  function bareIf(t) { return t.replace(/ on the [A-Z][a-z, ]+ tab\b/g, '').replace(/^[A-Z][a-z, ]+ tab: /, '').toLowerCase(); }
  function lift(o, W3) {
    var by = {}, at = 0, n = o.steps.length; o.steps.forEach(function (s, k) { s.lines.forEach(function (l) { if (l.kind === 'if' && /^(?:[A-Z][a-z, ]+ tab: )?if /i.test(l.t)) { var q = by[bareIf(l.t)] = by[bareIf(l.t)] || { t: '', hl: [], in: [] }; q.t = l.t; q.hl = l.hl; if (q.in.indexOf(k + 1) < 0) q.in.push(k + 1); } }); });
    while (W3[at] && (W3[at].once || W3[at].block)) at++;
    Object.keys(by).forEach(function (k) { var q = by[k]; if (q.in.length < 2) return; var m = /^((?:[A-Z][a-z, ]+ tab: )?)if (.*?), (.*)$/i.exec(q.t); if (!m) return; var S = sentences(up(m[3])), why = []; while (S.length > 1 && !DOES.test(S[0])) why.push(S.shift());
      W3.splice(at++, 0, { goal: 'If ' + m[2], why: why.join(' '), many: q.in.length === n ? null : q.in, lines: [{ kind: 'do', t: m[1] ? m[1] + low(S.join(' ')) : S.join(' '), hl: q.hl }] });
      o.steps.forEach(function (s) { s.lines = number(s.lines.filter(function (l) { return l.kind !== 'if' || bareIf(l.t) !== k; }), s.no); }); });
  }
  function inMany(L) { return L[L.length - 1] - L[0] === L.length - 1 ? inSteps([L[0], L[L.length - 1]]) : 'in steps ' + L.slice(0, -1).map(function (k) { return '2.' + k; }).join(', ') + ' and 2.' + L[L.length - 1]; }
  function trouble(e, p) {
    var out = [], seen = {}, add = function (key, goal, lines, why, span) { var o = seen[key], a = span && span[0], b = span && span[1]; if (o) { if (o.span && span) o.span = [Math.min(o.span[0], a), Math.max(o.span[1], b)]; return; } out.push(seen[key] = { span: span || null, goal: goal.trim(), why: why || '', lines: lines.map(function (l) { return typeof l === 'string' ? { kind: 'do', t: l, hl: [] } : l; }) }); };
    p.steps.forEach(function (st, k) { (st.do || []).forEach(function (d) {
      if (!d.sd && !d.block) return; if (d.sd) { if (d.proc) add('sd', d.proc.goal, [{ kind: 'do', t: d.proc.t, hl: d.hl }], d.proc.why, [k + 1, k + 1]); if (seen.sd) seen.sd.proc = 1; return; }   // the two lines of the shutdown rods are one entry
      if (e.troubles && e.troubles.indexOf('no ' + d.when[0].p) >= 0) return; var t = ifLine(said(d.t)), tab = (/^([A-Z][a-z, ]+ tab: )/.exec(t) || [''])[0], m = /^(.*?), (press .*)$/.exec(t.slice(tab.length)); if (!m) return;
      var w = / and can trip the reactor$/.exec(m[1]);   // the reason stands under the line, as with the other troubles
var name = m[1].replace(/^if /i, '').replace(/ does not read BLOCKED.*$/, ''), was = out.filter(function (o) { return o.block && same(o.at, [k]) || o.block && o.block.indexOf(name) >= 0; })[0];
      if (was && was.block.indexOf(name) < 0) { was.block.push(name); was.goal = 'If ' + was.block.join(' or ') + ' does not read BLOCKED'; was.lines = was.block.map(function (b, i) { return { kind: 'do', t: i ? 'Do the same on the ' + b + ' row, if it does not read BLOCKED.' : tab + 'press TRIP BLOCKS, then BLOCK on the ' + b + ' row, if it does not read BLOCKED.', hl: d.hl }; }); return; }
      if (was) { was.span[1] = k + 1; return; }
      add('block ' + name, up(w ? m[1].slice(0, w.index) : m[1]), [{ kind: 'do', t: tab ? tab + m[2] : up(m[2]), hl: d.hl }], 'Without the block, this trip shuts the reactor down as power rises.', [k + 1, k + 1]); seen['block ' + name].block = [name]; seen['block ' + name].at = [k];
    }); });
    rules(e).forEach(function (r) { var W = r.proc || {}, q = sentences(said(W.say || word(r.say))); if (W.do) { add(r.id, 'If ' + low(q[0].replace(/\.$/, '')), W.do.map(function (t, i) { return { kind: 'do', t: said(t), hl: (r.next[Math.min(i, r.next.length - 1)] || {}).hl || [] }; }), said(W.why || word(r.why)), r.steps); return; } add(r.id, 'If ' + low(q[0].replace(/\.$/, '')), [].concat.apply([], r.next.map(function (n) { return said(n.written || n.say).split('\n').map(function (t) { var m = n.steps && /^([A-Z][a-z, ]+ tab: )?(.*)$/.exec(t), at = m && inSteps(n.steps); if (m) t = m[1] ? m[1] + at + ', ' + low(m[2]) : up(at) + ', ' + low(m[2]); return { kind: /\bif\b/i.test(t.split(',').slice(0, 3).join(',')) && /^(?:[A-Z][a-z, ]+ tab: )?(?:if|in steps? )/i.test(t) ? 'if' : 'do', t: t, hl: n.hl || [] }; }); })).filter(function (l, i, L) { return L.findIndex(function (x) { return x.t === l.t; }) === i; }), q.slice(1).concat(said(W.why || word(r.why))).join(' '), r.steps); });
    var N = function (a) { return '"' + (RD.CklShort && RD.CklShort.alarmName(a.id) || a.id) + '"'; };   // several alarms with one reason, as on the card: one entry
    var L3 = []; p.steps.forEach(function (st, k) { RD.CklShort.alarmGroups(st.alarms || []).forEach(function (g) {
      var a = g[0], w = a.while, n = g.map(N); if (!a.why) return; var one = L3.filter(function (x) { return g.every(function (b) { return x.ids.indexOf(b.id) >= 0; }); })[0]; if (one) { one.o.span[1] = k + 1; return; }   // the same alarms, later: the first entry tells of them
      var at = low(said(a.when || '')), on = /^on\b/.test(at); add('alarm ' + a.id, 'If the alarm' + (n[1] ? 's ' + n.slice(0, -1).join(', ') + ' or ' + n[n.length - 1] + (on ? ' are ' : ' come on ') : ' ' + n[0] + (on ? ' is ' : ' comes on ')) + at.replace(/^if /, 'and '), ['Leave ' + (n[1] ? 'them' : 'it') + (/^while\b/.test(a.proc) ? ' ' : ', ') + said(a.proc || a.why) + (w && !/^while\b/.test(a.proc) && w.v > 0 ? ' This holds only while ' + (NAME[w.p] || w.p) + ' reads ' + (/>/.test(w.op) ? 'above ' : 'below ') + fmt(w.p, w.v) + '.' : '')], '', [k + 1, k + 1]); L3.push({ ids: g.map(function (b) { return b.id; }), o: seen['alarm ' + a.id] });
    }); });
    var own = p.steps.some(function (st) { return (st.alarms || []).some(function (a) { return a.id === 'reactor_trip'; }); });   // the steps trip it themselves
    if (!p.trip_ok && !own) add('trip', 'If the reactor trips', ['Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.']);
    out.forEach(function (w) { if (w.span && w.span[0] === 1 && w.span[1] === p.steps.length) w.span = null; }); return out;
  }

  function build(id) {
    var e = entry(id), p = walk(e); if (!p) return null; if (OWN[id]) return written(e, p); STEPS = p.steps.length; var W3 = trouble(e, p);
    var row = function (q) { return { text: q.proc || q.text, check: { p: q.p, op: q.op, v: q.v, tol: q.tol } }; }, rows = e.signs || (p.precond || []).concat(e.also || []).map(row);
    var o = { id: id, walk: e.walk, title: e.title, group: e.group, purpose: said(p.purpose) + (e.minutes ? ' About ' + e.minutes + ' plant-minutes.' : ''), from: p.from, outcome: said(p.outcome_proc || p.outcome || ''),
      start: { kind: e.signs ? 'signs' : 'conditions', title: e.signs ? 'Signs' : 'Prerequisites', rows: rows.map(function (r, i) { return { no: '1.' + (i + 1), text: said(r.text).replace(/\.$/, ''), check: r.check || null }; }) } };
    o.steps = p.steps.map(function (st, n) {
      var L = [], kept = false, no = '2.' + (n + 1), later = function (d) { return d.fix && !d.sd && !d.block && st.do.slice(st.do.indexOf(d) + 1).filter(function (x) { return !x.fix && !x.when && !x.pace && same(hlOf(st, x), d.hl); })[0]; }, push = function (kind, t, hl) { L.push({ kind: kind, t: t, hl: hl || [] }); }, keep = function () { if (st.stand && !kept) { kept = true; push('keep', said(st.stand.proc || st.stand.t), []); } };
      (st.do || []).filter(function (d) { return !later(d); }).reduce(function (A, d) { return A.concat(d, (st.do || []).filter(function (f) { return later(f) === d; })); }, []).sort(function (a, b) { return !!a.proc_last - !!b.proc_last; }).forEach(function (d) {
        if (d.sd || d.block || d.card_only || d.fix && (covered(d, st) || told(said(d.t), W3, n + 1))) return; var t = said(d.proc || d.written || d.t); if (!t) return;
        if (d.band) keep();
        if (d.pace) push('if', /^Wait\b/.test(t) ? 'After each set of taps, ' + low(t) : t, []);
        else if (d.fix && (d.proc || d.written)) push('if', t, d.hl);
        else if (d.fix && /^Then\b/.test(t) && L.length) L[L.length - 1].t += ' ' + t;
        else if (d.fix || d.when) push('if', ifLine(t), d.hl);
        else push('do', t, hlOf(st, d));
      });
      if (st.stand && !kept) { keep(); var k0 = L.findIndex(function (l) { return l.kind === 'if'; }); if (k0 < L.length - 1) L.splice(k0, 0, L.pop()); }   // it holds for the step, so it stands before the lines that serve it
      (st.proc_add || []).forEach(function (m) { push('if', said(m.proc), []); });
      (st.more_if || []).forEach(function (m) { var t = said(m.proc || m.say); if (/^If\b/.test(t) && !told(t, W3, n + 1) && !(m.once && n && (p.steps[n - 1].more_if || []).some(function (x) { return x.say === m.say; }))) push('if', t, []); });
      return { no: no, goal: said(st.proc || st.text), tab: st.tab || '', minutes: st.takes || null, warp: warp(e, st, n + 1), why: said(st.learn || ''), lines: number(L, no) };
    });
    lift(o, W3); o.wrong = W3.map(function (w, i) { return { no: '3.' + (i + 1), goal: w.goal, span: w.many ? up(inMany(w.many)) : w.span ? up(inSteps(w.span)) : '', why: w.why, lines: number(w.lines, '3.' + (i + 1)) }; });
    return show(o);
  }
  /* EVERY LINE HAS ITS NUMBER (owner, 2026-12-28, after a day without some of them: "it probably makes sense to be able to refer to any line in a procedure with a paragraph number"): 1.3, 2.12, 2.12.4, 3.2.1; the marks in a save are filed by it.
   * `place`: where the step's lines are done or read, beside the tabs they name themselves. `warp` of a line: the time warp, on the lines that wait */
  var TOPS = /\b(?:LOAD|Load|CONTROL|FAST|MED|SLOW|SCRAM|\u0394REF|(?:INSERT|WITHDRAW)(?! under SHUTDOWN))\b/, READS = /\b(?:Coolant flow|Boron on the diagram|Source range|Intermediate range|Startup rate|Output|Feed flow|Steam flow|Steam pressure|Coolant temp|Primary pressure|Pressurizer level|Steam gen\. level|Subcooling|Reactor power)\b/;
  /* the tabs a text names are those of the arrangement in use (Settings, Control tabs), and a control in no tab that is named gets its own: ui/board_tab_words.js place(). Not without the panel (a check in plain Node) */
  var HOME = { heatup: 'cooldown', cooldown: 'cooldown', startup: 'startup', shutdown: 'startup' };
  function placed(t, tab, known, id) { var B = RD.BoardTabWords; return B && RD.BoardCol ? B.place(t, { add: !!known, tab: tab, known: known, home: HOME[id] || 'power' }) : t; }
  function advice(id, t) { return placed(t, '', [], id); }
  /* A TAB IS NAMED ONCE for lines that follow each other in one step (critic, 2026-12-28): the next line begins without "At power tab: " where the line above it is there already. A title and the first line of a step always say it, because a link leads to them */
  function hop(t) { var m = /^([A-Z][a-z, ]+) tab: /.exec(t); return m ? m[1] : ''; }
  function show(o) {
    o.start.rows.forEach(function (r) { r.text = placed(r.text, '', [], o.id); });
    o.steps.concat(o.wrong).forEach(function (s) { var was = []; s.goal = placed(s.goal, s.tab, null, o.id); s.lines.forEach(function (l, i) { l.t = placed(l.t, s.tab, was, o.id); l.hop = hop(l.t); if (l.hop && i && s.lines[i - 1].hop === l.hop) l.t = up(l.t.slice(l.hop.length + 6)); if (RD.BoardTabWords && RD.BoardCol) was = was.concat(RD.BoardTabWords.found(l.t)); }); });
    o.steps.concat(o.wrong).forEach(function (s) {
      var n = /^2\./.test(s.no), T = s.lines.map(function (l) { return l.t; }).concat(n ? [] : s.goal).join(' | ').replace(/\([^)]*\)/g, '').replace(/"[^"]*"/g, ''), W = !s.warp ? [] : s.lines.filter(function (l) { return l.kind === 'do' && /(?:^|: |, )wait\b|\bleave [^.]* until\b/i.test(l.t); }), two = /^(\S+) until .*, then (\S+)$/.exec(s.warp || '');
      /* its own tab, and those its lines and its title name (critic, 2026-12-28: "Top of the control panel" stood over the line that types in the BORON box) */
      var N = !RD.BoardCol ? [] : Object.keys(RD.BoardCol.TABS).map(function (k) { return RD.BoardCol.TABS[k]; }), tabs = [s.tab].concat.apply([s.tab], s.lines.map(function (l) { return l.t; }).concat(s.goal).map(function (t) { return N.filter(function (x) { return t.indexOf(x + ' tab') >= 0; }); })).filter(function (x, i, L) { return x && L.indexOf(x) === i; });
      s.place = [tabs.map(function (x) { return x + ' tab'; }).join(' and '), (TOPS.test(T) || !tabOf('boron') && /\bBORON\b/.test(T)) && 'top of the control panel', READS.test(T) && 'diagram'].filter(Boolean).join(', '); s.place = up(s.place); if (s.warp && !W.length) W = s.lines.filter(function (l) { return l.kind === 'do'; }).slice(-1); W.forEach(function (l, i) { l.warp = two ? two[i ? 2 : 1] : s.warp; });   // two speeds: the first wait has the slower one
    });
    return o;
  }
  /* THE TIME WARP of a step of 5 plant-minutes or more: the walkthrough's own number for it, or a slower one (`warp` of INDEX). The walkthrough brings the clock down when the player's hand is asked for and this tab does not, so a player who looks up ten seconds late must lose nothing:
   * 10 s are 100 plant-seconds at 10, 10 plant-minutes at 60, 100 at 600. MEASURED, step 12 of Start the reactor with Startup rate +0.25 and ten seconds late: at 60 the reactor trips on steam generator level, at 10 the level stays above 30 % (test/run_procedures_ride.js). So 600 only where the wait ends by itself (boron at HOLD, pressure in AUTO); 60 where the water changes by 1 to 2 °F a plant-minute; 10 where the rods, the load or the pressure ask for a hand */
  function warp(e, st, n) {
    if (e.warp && e.warp[n]) return e.warp[n]; if (!(+[].concat(st.takes || 0).pop() >= 5)) return '';
    var S = RD.CklShort, top = Math.max.apply(null, [0].concat((st.accs || []).map(function (a, i) { return +(/(\d+)\u00d7(?!.*\d\u00d7)/.exec(S.warp(st, i)) || [0, 0])[1]; }))); return top > 1 ? top + '\u00d7' : '';
  }
  function number(L, no) { return L.map(function (l, i) { var o = { no: no + '.' + (i + 1), kind: l.kind, t: l.t, hl: l.hl || [] }; if (l.table) o.table = l.table; return o; }); }

  /* ---- readings, in US units; the page turns them where SI is chosen */
  var NAME = { power_pct: 'Reactor power', mwe_output: 'Output', load_cmd_mwe: 'Load', tavg_tref_dev_c: '\u0394REF', xenon_pct_eq: 'Xenon', feed_coupled: 'Main feed', pzr_level_pct: 'Pressurizer level', tavg_c: 'Coolant temp', pressure_mpa: 'Primary pressure', control_bank_steps: 'Control rods', boron_ppm: 'Boron', pump_flow_pct: 'Coolant flow', sg_level_pct: 'Steam gen. level' };
  function fmt(p, v) {
    if (v == null || !isFinite(v)) return '\u2014'; if (/_coupled$|_auto$/.test(p)) return v ? 'AUTO' : 'not in AUTO'; if (/_blocked$/.test(p)) return v ? 'BLOCKED' : 'not blocked'; if (p === 'steam_dump_press_mode') return v ? 'HOLDS PRESSURE' : 'not HOLDS PRESSURE'; if (p === 'msiv_open') return v ? 'open' : 'shut'; if (p === 'steam_dump_c9') return v ? 'ready' : 'not ready'; if (p === 'hpi_active') return v ? 'running' : 'off'; if (p === 'mfw_isolated') return v ? 'amber' : 'dark';
    if (p === 'tavg_tref_dev_c') { var d = (v * 9 / 5).toFixed(1); return '\u0394REF ' + (+d < 0 ? '\u2212' + d.slice(1) : +d > 0 ? '+' + d : '0.0'); }
    return /_mpa$/.test(p) ? Math.round(v * 145.038) + ' psi' : /_c$/.test(p) ? Math.round(v * 9 / 5 + 32) + ' \u00b0F' : /mwe/.test(p) ? Math.round(v) + ' MW' : /_pct(?:_eq)?$/.test(p) ? (Math.abs(v) < 9.95 ? v.toFixed(1) : Math.round(v)) + ' %' : /_ppm$/.test(p) ? Math.round(v) + ' ppm' : String(Math.round(v));
  }

  /* ---- does it fit the plant now?  grade(pred) -> { met, value }: the Instructor layer's own (instrument first), given by the caller */
  function checks(id) { var e = entry(id), p = walk(e); return !p ? [] : e.start || (p.precond || []).concat(e.also || []); }
  /* may the walkthrough run on the plant as it stands? Where the text is made from it, whenever the prerequisites hold; a text of its own fits more plants than its walkthrough does, so that one is asked for its own conditions (`precond` and `walk_also`) */
  function walkFits(id, grade) { var e = entry(id), p = walk(e); return fits(id, grade) && (!e.start || (p.precond || []).concat(e.walk_also || []).every(function (q) { return grade(q).met; })); }
  function fits(id, grade) { var C = checks(id); return !!C.length && C.every(function (q) { return grade(q).met; }); }
  function offer(go, grade) { if (!go || !go.length) return null; return go.filter(function (g) { return fits(g, grade); })[0] || go[0]; }
  /* the conditions as they stand: [{ met, value, say, go, hl }] */
  function state(id, grade) {
    var e = entry(id), linked = {};
    var R = checks(id).map(function (q) { var g = grade(q), u = g.met ? null : ((e.unmet || {})[q.p] || []).filter(function (x) { var is = function (L) { return list(L).some(function (w) { return grade(w).met; }); }; return (!x.when || is(x.when)) && !is(x.unless); })[0], go = u ? offer(u.go, grade) : null; if (go && linked[go]) go = null; if (go) linked[go] = 1;
      return { met: !!g.met, value: g.value, p: q.p, say: u ? advice(id, u.say) : '', go: go, hl: u && u.hl || [] }; });
    return { rows: R, ok: R.every(function (r) { return r.met; }) };
  }

  /* ---- the player's own marks: none -> a circle (1, started) -> an X (2, done) -> none. { of: how many lines the procedure had, m: { '2.3.1': 1 } } ; a save whose procedure has other lines since is dropped */
  var MARK = ['not started', 'started', 'done'];
  function lines(o) { var L = o.start.rows.slice(); o.steps.concat(o.wrong).forEach(function (s) { L = L.concat(s.lines); }); return L; }
  function marks(all, o) { var q = all && all[o.id]; return q && q.of === lines(o).length && q.m || {}; }
  function step(all, o, no) { var m = Object.assign({}, marks(all, o)), v = ((m[no] || 0) + 1) % 3; if (v) m[no] = v; else delete m[no]; if (Object.keys(m).length) { var old = all[o.id] && all[o.id].old; all[o.id] = { of: lines(o).length, m: m }; if (old) all[o.id].old = 1; } else delete all[o.id]; return v; }
  /* what counts toward "4 of 11 done": the lines to be done in order. A prerequisite shows its own state, so a mark on it is the player's own (owner, 2026-12-28); an 'if' or 'keep' line, and what stands under 3, can be marked but may never come up */
  function counted(o) { return [].concat.apply([], o.steps.map(function (s) { return s.lines.filter(function (l) { return l.kind === 'do'; }); })); }
  function progress(all, o) { var m = marks(all, o), C = counted(o); return { any: Object.keys(m).length > 0, old: Object.keys(m).length > 0 && !!all[o.id].old, done: C.filter(function (l) { return m[l.no] === 2; }).length, of: C.length }; }
  function stepDone(all, o, s) { var m = marks(all, o), D = s.lines.filter(function (l) { return l.kind === 'do'; }); return D.length > 0 && D.every(function (l) { return m[l.no] === 2; }); }

  /* ---- the same procedure for the manual */
  function markdown(o) {
    var T = ['### ' + o.title, '', o.purpose, '', '**1 ' + o.start.title + '**', ''], sec = function (s, m) { T.push('**' + s.no + ' ' + s.goal.replace(/[.]?$/, '.') + '**' + (s.place || s.span ? ' (' + [s.span, s.place].filter(Boolean).join('. ') + ')' : '')); T.push(''); if (m) T.push(m, ''); s.lines.forEach(function (l) { T.push('- ' + l.no + ' ' + (l.kind === 'keep' ? '*Continuous action.* ' : '') + l.t); if (l.table) T.push('', '  ' + rowMd(l.table.head), '  ' + rowMd(l.table.head.map(function () { return '---'; })), l.table.rows.map(function (r) { return '  ' + rowMd(r); }).join('\n'), ''); }); T.push(''); }, rowMd = function (r) { return '| ' + r.join(' | ') + ' |'; };
    o.start.rows.forEach(function (r) { T.push('- ' + r.no + ' ' + r.text + '.'); }); T.push('', '**2 Steps**', ''); o.steps.forEach(function (s) { sec(s); }); T.push('**3 If something goes wrong**', ''); o.wrong.forEach(function (s) { sec(s, s.why); }); T.push(o.outcome); return T.join('\n') + '\n';
  }
  RD.Procedures = { GROUPS: GROUPS, INDEX: INDEX, entry: entry, walk: walk, build: build, fits: fits, walkFits: walkFits, CHANGES: CHANGES, state: state, fmt: fmt, advice: advice, MARK: MARK, lines: lines, marks: marks, step: step, progress: progress, stepDone: stepDone, counted: counted, markdown: markdown, ifLine: ifLine };
}(typeof globalThis !== 'undefined' ? globalThis : this));
