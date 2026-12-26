/* pwr_instructor_rules.js — what the Instructor watches for in the six main walkthroughs. Data only; the format is documented in
 * layers/instructor_rules.js. Every rule has a mistake case in test/run_instructor_rules_a.js: the mistake is made on the full simulator,
 * the rule must speak in time, `press` is followed literally, and the walkthrough must then finish. None may speak on a correct run.
 * KNOWN LIMIT: two failed gauges at once. The temperature rules use SG PRESS to decide which temperature gauge is wrong; with SG PRESS and AVG COOLANT TEMPERATURE both stuck,
 * a player who steers by what the message says trips the reactor (critic round 3, 2026-12-23).
 * Shown behind the preview flag `instructor_rules` (site/flags.js); layers/instructor_layer.js runs them. `watch [id...]` on a rule: the
 * walkthrough watchdog's checks it takes over, silent while the rule listens. RD.INSTRUCTOR_NOTES at the end: the step-card sentences it replaces.
 * One action per line: \n in a sentence starts the next line on the page.
 * Numbers are board units (US). The words are a first draft and have not had a voice pass. */
(function () {
  'use strict';
  var RD = globalThis.RD = globalThis.RD || {};
  function W(l, i) { return { learning: l, industry: i || l }; }
  var HEATER_AUTO = { say: 'Press AUTO under HEATER.', done: [{ r: 'HEATER_AUTO', op: '>', v: 0 }], press: [{ action: 'set_heater', auto: true }], hl: ['Pressurizer Heater — Auto'] };
  var HEATER_OFF = { say: 'Press OFF under HEATER.', done: [{ r: 'HEATER_ON', op: '<', v: 1 }], press: [{ action: 'set_heater', power_pct: 0 }], hl: ['Pressurizer Heater — Off'] };
  /* a gpm number does nothing while the SG FEED card reads ISOLATED, and typing one takes the feed out of AUTO */
  var FEED_BY_HAND = [{ r: 'FEED_AUTO', op: '<', v: 1 }, { r: 'FEED_ISOLATED', op: '<', v: 1 }];
  function inserts(n, r, below) { return { say: 'Tap INSERT ' + n + ' times, then wait a plant-minute.\nRepeat until ' + r[1] + ' reads below ' + below + ' °F.', done: [{ r: r[0], op: '<', v: below }],
    press: [{ action: 'rod_nudge', group_id: 'control', steps: -n, speed: 'normal' }], every_s: 60, hl: ['Insert'] }; }
  /* what tripped the turbine is still there. LATCH's own message names it; these are the ones the engine can name. No control on the board starts the circulating water
   * or a failed feed pump again: only Clear on the Inject Failure tab does, and that tab is hidden while a walkthrough runs. */
  var LATCH_REFUSED = { hold_s: 5, any: [[{ op: 'refused', action: 'latch_turbine', did: 1 }, { r: 'TURBINE_TRIP', op: '>', v: 0 }]], say: W('LATCH was refused.'), why: W('What tripped the turbine is still there.'),
    next: 'Press LATCH again and read the message under the board.\nIf it names the steam generator level, press RESTORE on the SG FEED card, then LATCH.\nIf it names the main steam isolation valve, open that valve, then press LATCH.\n' +
      'If it names the condenser or the main feed pumps, nothing on the board brings them back. Press End walkthrough, press Clear beside the failure on the Inject Failure tab, and start the walkthrough again.' };
  /* under 8 % power both startup trips are armed again by themselves, and the reactor then trips on the way up. MEASURED 2026-12-23, Raise Power step 2, seed 123: after LATCH and LOAD 10
   * the power dipped to 7.6 % when OUTPUT already read 8 MW, and with nothing said the reactor tripped on IR HIGH FLUX in step 5. So this is a rule of its own, not the end of the
   * turbine's message: it listens for as long as the blocks can go. */
  function blocksReleased(leg, id, steps) { return { id: leg + '.blocks_released', leg: id, steps: steps, hold_s: 5, priority: 55, pause: true, quiet_s: 600, notes: leg === 'raise' ? ['raise-4b'] : [],
    when: [{ r: 'POWER', op: '>', v: 8.5 }, { r: 'BOTH_BLOCKED', op: '<', v: 1 }], clear: [{ r: 'BOTH_BLOCKED', op: '>', v: 0 }],
    say: W('The two startup trips are no longer blocked.'), why: W('Both blocks release by themselves when REACTOR POWER falls below 8 %. Without them the reactor trips at 25 % on the way up.'),
    next: [{ say: 'Press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row.\nPress BLOCK on the PR HIGH (LOW SETPT) row.\nIf a row does not read BLOCKED, wait a plant-minute and repeat.', done: [],
      press: [{ action: 'set_trip_block', trip_id: 'ir_high', blocked: true }, { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true }], every_s: 60, again: [{ r: 'POWER', op: '>', v: 8.4 }], hl: ['Trip Blocks'] }],
    doubt: { hold_s: 60, any: [[{ r: 'POWER', op: '<', v: 8.4 }, { r: 'BOTH_BLOCKED', op: '<', v: 1 }]], say: W('REACTOR POWER is too low for BLOCK.'), why: W('The two trips can be blocked only above 8 %.'),
      next: 'Go on with the step. When REACTOR POWER reads 9 % or more, press BLOCK on both rows.' } }; }
  /* the text that takes over when the advice was followed and the gauge did not answer */
  function disagree(any, g, other, stop, hold_s) { return { any: any, hold_s: hold_s || 120, say: W(g + ' does not answer.'), why: W('You did what was asked and the reading did not move. The gauge and the plant disagree.'),
    next: stop + ' Compare ' + g + ' with ' + other + ' before you act on it again.' }; }
  /* three temperature gauges and SG PRESS: when AVG COOLANT TEMPERATURE is not halfway between T-HOT and T-COLD, SG PRESS says which side is wrong */
  var LEGS_AT = 'T-HOT and T-COLD are the two temperatures to the right of the reactor on the diagram: T-HOT on the upper pipe, T-COLD on the lower pipe.';   // the board draws them without a name
  function tempGauge(leg, id, steps, target) { return { id: leg + '.average_gauge_wrong', leg: id, steps: steps, hold_s: 60, priority: 77, pause: false, quiet_s: 1800, notes: [],
    when: [{ r: 'LOOP_DIFF', op: '>', v: 7 }, { r: 'AVG_WORSE', op: '>', v: 2 }], clear: [{ r: 'LOOP_DIFF', op: '<', v: 4 }], clear_hold_s: 60,
    say: W('The AVG COOLANT TEMPERATURE gauge reads wrong.'), why: W('It should read halfway between T-HOT and T-COLD, and SG PRESS agrees with those two. ' + LEGS_AT + ' ' + target[0]),
    next: [{ say: target[1], done: [] }] }; }
  function loopGauge(leg, id, steps) { return { id: leg + '.loop_gauge_wrong', leg: id, steps: steps, hold_s: 60, priority: 20, pause: false, quiet_s: 1800, notes: [],
    when: [{ r: 'LOOP_DIFF', op: '>', v: 7 }, { r: 'AVG_WORSE', op: '<', v: -2 }], clear: [{ r: 'LOOP_DIFF', op: '<', v: 4 }], clear_hold_s: 60,
    say: W('The T-HOT gauge or the T-COLD gauge reads wrong.'), why: W(LEGS_AT + ' AVG COOLANT TEMPERATURE should read halfway between them. It does not, but it agrees with SG PRESS.'),
    next: [{ say: 'Go by AVG COOLANT TEMPERATURE, as the step says. Do not use T-HOT or T-COLD.', done: [] }] }; }
  RD.INSTRUCTOR_RULES = [
    /* ---- Startup Part 1: Mode 5 to Mode 3 ---- */
    { id: 'heatup.scram_latched', leg: 'pwr_heatup', steps: [2, 14], hold_s: 5, priority: 80, pause: true, after_trip: true, owns_trip: true, quiet_s: null, notes: ['heatup-2a'],
      when: [{ r: 'SCRAMMED', op: '>', v: 0 }], clear: [{ r: 'SCRAMMED', op: '<', v: 1 }, { r: 'SHUTDOWN_ROD', op: '>', v: 614 }],
      say: W('SCRAM still reads SCRAMMED.'), why: W('The rods cannot be withdrawn until the scram is reset.'),
      next: [{ say: 'Press SCRAM once to reset it.', done: [{ r: 'SCRAMMED', op: '<', v: 1 }], press: [{ action: 'reset_rps' }], hl: ['SCRAM'] },
             { say: 'Press FAST, then click WITHDRAW under SHUTDOWN once.', done: [{ r: 'SHUTDOWN_ROD', op: '>', v: 614 }], press: [{ action: 'rod_nudge', group_id: 'shutdown_rods', steps: 627, speed: 'fast' }], hl: ['Shutdown Bank — Withdraw'] }],
      /* the reset is refused while the trip signal stands (critic round 2: 1767 psi in step 14, refused three times, and the message never changed). In doubt the walkthrough's own trip notice, which offers Rewind, is back */
      doubt: { hold_s: 5, any: [[{ op: 'refused', action: 'reset_rps', did: 1 }, { r: 'SCRAMMED', op: '>', v: 0 }]], say: W('The SCRAM reset was refused.'), why: W('What tripped the reactor is still there.'),
        next: 'Find what is still wrong in the ALARMS list, and put that right.\nIf the ECCS pumps are still running after that, press STOP on the ECCS card.\nPress SCRAM again.' } },
    { id: 'heatup.heaters_early', leg: 'pwr_heatup', steps: [1, 8], hold_s: 15, priority: 60, pause: true, quiet_s: 600, notes: ['heatup-8b'],
      when: [{ r: 'TAVG', op: '<', v: 325 }, { r: 'HEATER_HIGH', op: '>', v: 0 }], clear: [{ r: 'HEATER_ON', op: '<', v: 1 }], clear_hold_s: 5,
      say: W('The heaters are on too early.'), why: W('AVG COOLANT TEMPERATURE is still under 330 °F. If the heaters raise PRIMARY PRESSURE to 425 psi now, the relief valve opens again and again.'),
      next: [HEATER_OFF] },
    { id: 'heatup.heater_not_auto', leg: 'pwr_heatup', steps: [8, 10], hold_s: 60, priority: 50, pause: true, quiet_s: 600, watch: ['heatup.heater_auto'], notes: ['heatup-8f', 'heatup-10a'],
      when: [{ r: 'TAVG', op: '>', v: 335 }, { r: 'HEATER_AUTO', op: '<', v: 1 }], unless: [{ r: 'ACC_OPEN', op: '<', v: 1 }, { r: 'PRESSURE', op: '>', v: 1500 }], clear: [{ r: 'HEATER_AUTO', op: '>', v: 0 }], clear_hold_s: 5,
      say: W('The heaters are not in AUTO.'), why: W('The water keeps warming but PRIMARY PRESSURE does not rise with it, so the water gets closer to boiling.'),
      next: [HEATER_AUTO] },
    { id: 'heatup.boiling', leg: 'pwr_heatup', steps: [8, 14], hold_s: 30, priority: 70, pause: true, quiet_s: 600, watch: ['heatup.subcooled'], notes: ['heatup-8f', 'heatup-10a'],
      when: [{ r: 'TAVG', op: '>', v: 335 }, { r: 'SUBCOOLING', op: '<', v: 5 }, { r: 'MARGIN_2', op: '<', v: 30 }], clear: [{ r: 'SUBCOOLING', op: '>', v: 20 }], clear_hold_s: 60,
      say: W('SUBCOOLING MARGIN is under 5 °F. The water is about to boil, or already boiling.'), why: W('PRIMARY PRESSURE is too low for water this hot. The heaters raise it.'),
      next: [HEATER_AUTO, { say: 'Leave HEATER in AUTO and wait for SUBCOOLING MARGIN to pass 20 °F.', done: [{ r: 'SUBCOOLING', op: '>', v: 20 }] }],
      doubt: disagree([[{ r: 'SUBCOOLING', op: 'stuck', v: 2 }, { r: 'MARGIN_2', op: '>', v: 50 }]], 'SUBCOOLING MARGIN', 'PRIMARY PRESSURE and AVG COOLANT TEMPERATURE', 'Leave HEATER in AUTO.') },
    /* the valve still opens above 1615 psi; only shutting it is locked (engine, and the card of step 9). Until 2026-12-23 both rules sent the player a long way round. */
    { id: 'heatup.tanks_locked_out', leg: 'pwr_heatup', steps: [9, 10], hold_s: 20, priority: 65, pause: true, quiet_s: null, notes: [],
      when: [{ r: 'ACC_OPEN', op: '<', v: 1 }, { r: 'PRESSURE', op: '>', v: 1615 }], clear: [{ r: 'ACC_OPEN', op: '>', v: 0 }],
      say: W('PRIMARY PRESSURE is above 1615 psi and ACCUMULATORS still reads ISOLATED.'), why: W('The tanks add water by themselves if the plant loses pressure. They cannot do it while their valve is shut.'),
      next: [{ say: 'Open the accumulator valve now. It is just above the ACCUMULATORS tile.', done: [{ r: 'ACC_OPEN', op: '>', v: 0 }], press: [{ action: 'open_accumulator_valve' }], hl: ['Accumulator valve'] }] },
    { id: 'heatup.tanks_shut_again', leg: 'pwr_heatup', steps: [11, 14], hold_s: 20, priority: 65, pause: true, quiet_until_step: 14, notes: ['heatup-14j'],
      when: [{ r: 'ACC_OPEN', op: '<', v: 1 }, { r: 'PRESSURE', op: '>', v: 1100 }], clear: [{ r: 'ACC_OPEN', op: '>', v: 0 }],
      say: W('ACCUMULATORS reads ISOLATED. The valve was shut again after step 9.'), why: W('The tanks must be connected in Hot Standby. They add water by themselves if the plant loses pressure.'),
      next: [{ say: 'Open the accumulator valve now. It is just above the ACCUMULATORS tile.', done: [{ r: 'ACC_OPEN', op: '>', v: 0 }], press: [{ action: 'open_accumulator_valve' }], hl: ['Accumulator valve'] }] },
    { id: 'heatup.tanks_emptying', leg: 'pwr_heatup', steps: [1, 14], hold_s: 3, priority: 90, pause: true, quiet_until_step: 14, watch: ['heatup.accum_floor'], notes: ['heatup-9b', 'heatup-14k'],
      when: [{ r: 'TANKS_EMPTYING', op: '>', v: 0 }], clear: [],
      say: W('The accumulator tanks are emptying into the plant.'), why: W('The valve is open while PRIMARY PRESSURE is under 665 psi. The tanks must be full later, and nothing on this board refills them.'),
      next: [{ seen: [1, 8], say: 'Go back to the start of step {step}.\nLeave the accumulator valve shut until PRIMARY PRESSURE reads 665 psi.', done: [], press: [{ action: 'rewind_to_step', step: '{step}' }], hl: [] },
             { seen: [9, 14], say: 'Go back to the start of step {step}.\nThen keep HEATER in AUTO, so PRIMARY PRESSURE only rises.', done: [], press: [{ action: 'rewind_to_step', step: '{step}' }], hl: [] }] },
    { id: 'heatup.control_rods_out', leg: 'pwr_heatup', steps: [1, 14], hold_s: 5, priority: 75, pause: true, quiet_s: null, notes: ['heatup-14'],
      when: [{ r: 'ROD_POSITION', op: '>', v: 0.5 }, { r: 'ROD_POSITION', op: 'left', v: 0.5 }],   /* a plant whose rods were out when the walkthrough was opened did not move them */
      clear: [{ r: 'ROD_POSITION', op: '<', v: 0.5 }], clear_hold_s: 5,
      say: W('The control rods have moved out.'), why: W('This walkthrough keeps the reactor shut down. CONTROL ROD POSITION must stay at 0.'),
      next: [{ say: 'Hold INSERT under CONTROL until CONTROL ROD POSITION reads 0.', done: [{ r: 'ROD_POSITION', op: '<', v: 0.5 }], press: [{ action: 'rod_nudge', group_id: 'control', steps: -627, speed: 'normal' }], hl: ['Insert'] }] },
    { id: 'heatup.boron_low', leg: 'pwr_heatup', steps: [1, 14], hold_s: 5, priority: 74, pause: true, quiet_s: null, notes: ['heatup-14'],
      when: [{ r: 'BORON_TARGET', op: '<', v: 925 }, { r: 'BORON_TARGET', op: 'fell', v: 5 }], clear: [{ r: 'BORON_TARGET', op: '>', v: 930 }, { r: 'BORON_CHEM', op: '>', v: 930 }], clear_hold_s: 30,
      say: W('The boron target was lowered.'), why: W('Boron holds the reactor shut down while the plant warms up. Less boron brings it closer to starting.'),
      next: [{ say: 'Type 938 in the BORON box and press Enter.\nWait for BORON CHEM to read above 930 ppm.', done: [], press: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 938 }], hl: ['Boron Target'] }] },

    /* ---- Startup Part 2: Mode 3 to Mode 1 ---- */
    { id: 'startup.count_too_high', leg: 'pwr_startup', steps: [5, 8], hold_s: 3, priority: 70, pause: true, quiet_s: null, notes: ['startup-8a'],
      when: [{ r: 'SR_ON', op: '>', v: 0 }, { r: 'SOURCE_RANGE', op: '>', v: 2.0e4 }], clear: [{ r: 'ROD_POSITION', op: '<', v: 485.5 }, { r: 'SOURCE_RANGE', op: '<', v: 2.0e4 }, { r: 'STARTUP_RATE', op: '>', v: -0.005 }], clear_hold_s: 10,
      say: W('SOURCE RANGE is above 2.0e4. The rods went too far.'), why: W('At this count the reactor is close to starting. If the count keeps rising, the reactor trips.'),
      next: [{ say: 'Press MED and hold INSERT until CONTROL ROD POSITION reads 485.', done: [{ r: 'ROD_POSITION', op: '<', v: 485.5 }], press: [{ action: 'rod_nudge', group_id: 'control', to: 485, speed: 'normal' }], hl: ['Insert'] },
             { say: 'Wait for STARTUP RATE to rise back to 0.00.', done: [] }] },
    { id: 'startup.source_trip_not_blocked', leg: 'pwr_startup', steps: [9, 10], hold_s: 5, priority: 80, pause: true, quiet_s: null, notes: ['startup-9b'],
      when: [{ r: 'SR_BLOCKED', op: '<', v: 1 }, { r: 'INTER_RANGE', op: '>', v: 1.0e-10 }, { r: 'SOURCE_RANGE', op: '>', v: 2.0e4 }], clear: [{ r: 'SR_BLOCKED', op: '>', v: 0 }],
      say: W('The source range trip is not blocked, and SOURCE RANGE is climbing.'), why: W('The reactor trips by itself when the count gets high enough.'),
      next: [{ say: 'Press TRIP BLOCKS, then BLOCK on the SR HIGH FLUX row.', done: [{ r: 'SR_BLOCKED', op: '>', v: 0 }], press: [{ action: 'set_trip_block', trip_id: 'sr_high', blocked: true }], hl: ['Trip Blocks'] }] },
    { id: 'startup.power_settled_low', leg: 'pwr_startup', steps: [11, 11], row_unmet: [0], hold_s: 60, priority: 40, pause: false, quiet_s: 600, notes: ['startup-11a'],
      when: [{ r: 'INTER_RANGE', op: '<', v: 0.99e-8 }, { r: 'STARTUP_RATE', op: '<', v: 0.02 }], clear: [{ r: 'INTER_RANGE', op: '>', v: 1.0e-8 }],
      say: W('INTER RANGE has stopped short of 1.0e-8 A.'), why: W('STARTUP RATE is back near zero, so the reading will not climb any further by itself.'),
      next: [{ say: 'Tap WITHDRAW 3 times, wait a plant-minute, and repeat while STARTUP RATE reads below +0.05.\nStop when INTER RANGE reads 1.0e-8 A.', done: [{ r: 'INTER_RANGE', op: '>', v: 1.0e-8 }], press: [{ action: 'rod_nudge', group_id: 'control', steps: 3, speed: 'slow' }], every_s: 60, again: [{ r: 'STARTUP_RATE', op: '<', v: 0.05 }], hl: ['Withdraw'] }],
      doubt: disagree([[{ r: 'ROD_POSITION', op: 'moved', v: 12, did: 1 }, { r: 'INTER_RANGE', op: 'stuck', pct: 2 }]], 'INTER RANGE', 'STARTUP RATE', 'Stop tapping WITHDRAW.') },
    { id: 'startup.feed_too_late', leg: 'pwr_startup', steps: [12, 13], hold_s: 10, priority: 70, pause: true, quiet_s: null, notes: ['startup-12c', 'startup-13c'],
      when: [{ r: 'SG_LEVEL', op: '<', v: 30 }, { r: 'SG_LEVEL', op: '>', v: 5 }].concat(FEED_BY_HAND), clear: [{ r: 'SG_LEVEL', op: '>', v: 34 }], clear_hold_s: 30,
      say: W('STEAM GENERATOR LEVEL is falling.'), why: W('Auxiliary feed cannot replace the steam the reactor now makes. At 17 % the reactor trips.'),
      next: [{ say: 'Type 100 in the gpm box beside RESTORE on the SG FEED card and press Enter.\nTap INSERT 5 times in one go, wait a plant-minute, and repeat until REACTOR POWER reads under 5 %.', done: [{ r: 'POWER', op: '<', v: 4.9 }], press: [{ action: 'set_feed_pump_speed', pct: 10 }, { action: 'rod_nudge', group_id: 'control', steps: -5, speed: 'normal' }], every_s: 60, hl: ['SG Feed Rate', 'Insert'] },
             { say: 'Type 100 in the gpm box beside RESTORE on the SG FEED card and press Enter.\nWait for the level to pass 34 %.', done: [], press: [{ action: 'set_feed_pump_speed', pct: 10 }], hl: ['SG Feed Rate'] }],
      doubt: disagree([[{ r: 'FEED_ASKED', op: '>', v: 9, did: 1 }, { r: 'SG_LEVEL', op: 'stuck', v: 1 }]], 'STEAM GENERATOR LEVEL', 'the flow on the SG FEED card', 'Leave the feed as it is.', 600) },
    { id: 'startup.feed_not_enough', leg: 'pwr_startup', steps: [13, 13], row_unmet: [0], hold_s: 5, priority: 50, pause: false, quiet_s: 600, notes: ['startup-13a'],
      when: [{ r: 'SG_LEVEL', op: '<', v: 59 }, { r: 'SG_LEVEL', op: 'flat', v: 0.6, in_s: 180 }].concat(FEED_BY_HAND), clear: [{ r: 'SG_LEVEL', op: '>', v: 59.5 }],
      say: W('STEAM GENERATOR LEVEL is slow to reach 60 %.'), why: W('The reactor boils away most of the water the feed brings in.'),   /* true while it climbs, too: the message stands until 59.5 % */
      next: [{ say: 'Type 100 in the gpm box beside RESTORE on the SG FEED card and press Enter.', done: [{ r: 'FEED_ASKED', op: '>', v: 9 }], press: [{ action: 'set_feed_pump_speed', pct: 10 }], hl: ['SG Feed Rate'] },
             { say: 'Leave the feed at 100 gpm and wait for STEAM GENERATOR LEVEL to read 60 %.', done: [] }] },
    { id: 'startup.power_too_high_for_feed', leg: 'pwr_startup', steps: [12, 13], row_unmet_at: { 13: [0] }, hold_s: 20, priority: 72, pause: true, quiet_s: 600, notes: ['startup-13a'],
      when: [{ r: 'POWER', op: '>', v: 5.2 }], unless: [{ r: 'FEED_ISOLATED', op: '>', v: 0 }], clear: [{ r: 'POWER', op: '<', v: 4.9 }], clear_hold_s: 30,
      say: W('REACTOR POWER is above 5 % before the feed is ready.'), why: W('More power boils more water, so the steam generator cannot fill.'),
      next: [{ say: 'Type 100 in the gpm box beside RESTORE on the SG FEED card and press Enter.\nTap INSERT 5 times in one go, wait a plant-minute, and repeat until REACTOR POWER reads under 5 %.', done: [{ r: 'POWER', op: '<', v: 4.9 }], press: [{ action: 'set_feed_pump_speed', pct: 10 }, { action: 'rod_nudge', group_id: 'control', steps: -5, speed: 'normal' }], every_s: 60, hl: ['SG Feed Rate', 'Insert'] }],
      doubt: disagree([[{ r: 'ROD_POSITION', op: 'moved', v: -20, did: 1 }, { r: 'POWER', op: 'stuck', v: 0.3 }]], 'REACTOR POWER', 'INTER RANGE', 'Stop tapping INSERT.') },
    /* the feed is on, and the power runs away before the turbine takes any steam. With the feed in MAN, 17 % power took 15 points of level a plant-minute; with it in AUTO the level held (measured 2026-12-23) */
    { id: 'startup.power_too_high_early', leg: 'pwr_startup', steps: [13, 15], row_met_at: { 13: [0] }, row_unmet_at: { 15: [1] }, hold_s: 10, priority: 73, pause: true, quiet_s: 600, notes: ['startup-13a'],
      when: [{ r: 'POWER', op: '>', v: 9 }], clear: [{ r: 'POWER', op: '<', v: 7 }], clear_hold_s: 30,
      say: W('REACTOR POWER is above 9 % too early.'), why: W('The turbine takes little or no steam yet. The feed may not keep up, and the reactor trips when STEAM GENERATOR LEVEL falls to 17 %.'),
      next: [{ say: 'Tap INSERT 10 times in one go, then wait a plant-minute.\nRepeat until REACTOR POWER reads under 7 %.', done: [{ r: 'POWER', op: '<', v: 7 }], press: [{ action: 'rod_nudge', group_id: 'control', steps: -10, speed: 'normal' }], every_s: 60, hl: ['Insert'] }],
      doubt: disagree([[{ r: 'ROD_POSITION', op: 'moved', v: -20, did: 1 }, { r: 'POWER', op: 'stuck', v: 0.3 }]], 'REACTOR POWER', 'INTER RANGE', 'Stop tapping INSERT.') },
    { id: 'startup.feed_isolated', leg: 'pwr_startup', steps: [13, 17], hold_s: 60, priority: 82, pause: true, quiet_s: 600, notes: [],
      when: [{ r: 'FEED_ISOLATED', op: '>', v: 0 }], clear: [{ r: 'FEED_ISOLATED', op: '<', v: 1 }, { r: 'FEED_AUTO', op: '>', v: 0 }], clear_hold_s: 5,
      say: W('The SG FEED card reads ISOLATED.'), why: W('STEAM GENERATOR LEVEL went too high, so the plant shut main feed off. A number typed in the gpm box does nothing now, and the level will fall.'),
      next: [{ say: 'Press RESTORE on the SG FEED card, then AUTO.\nIf the card still reads ISOLATED a plant-minute later, repeat.', done: [], press: [{ action: 'isolate_feedwater', active: false }, { action: 'set_feed_coupled', active: true }], every_s: 60, hl: ['SG Feed Rate'] }],
      doubt: { hold_s: 120, any: [[{ op: 'refused', action: 'isolate_feedwater', did: 1 }, { r: 'FEED_ISOLATED', op: '>', v: 0 }]], say: W('RESTORE was refused.'), why: W('What shut main feed off is still there.'),
        next: 'Press RESTORE again and read the message under the board. It says what has to happen first.' } },
    /* a high steam generator level trips the turbine as well: with main feed back the card's rows stay checked and OUTPUT stays at 0 (measured 2026-12-23, a silent dead end) */
    { id: 'startup.turbine_tripped', leg: 'pwr_startup', steps: [15, 17], row_met_at: { 15: [0] }, hold_s: 30, priority: 81, pause: true, quiet_s: null, notes: [],
      when: [{ r: 'TURBINE_TRIP', op: '>', v: 0 }], unless: [{ r: 'FEED_ISOLATED', op: '>', v: 0 }], clear: [{ r: 'TURBINE_TRIP', op: '<', v: 1 }, { r: 'OUTPUT', op: '>', v: 7.5 }],
      say: W('The turbine has tripped.'), why: W('It takes no steam, so OUTPUT stays at 0.'),
      next: [{ say: 'Press LATCH on the TURBINE-GENERATOR card once.', redo: true, done: [{ r: 'TURBINE_TRIP', op: '<', v: 1 }], press: [{ action: 'latch_turbine' }], hl: ['Turbine — Latch'] },
             { say: 'Type 10 in LOAD on the turbine card and press Enter.\nWait for OUTPUT to read 8 MW.', done: [], press: [{ action: 'set_load_target', mwe: 10 }], hl: ['Load Setpoint'] }],
      doubt: LATCH_REFUSED },
    /* LOAD far over 10 pulls the reactor up with the steam. Same treatment as lower.load_too_low */
    { id: 'startup.load_too_high', leg: 'pwr_startup', steps: [15, 17], hold_s: 5, priority: 74, pause: true, quiet_s: null, notes: [],
      when: [{ r: 'LOAD_TYPED', op: '>', v: 12.5 }], unless: [{ r: 'TURBINE_TRIP', op: '>', v: 0 }], clear: [{ r: 'LOAD_TYPED', op: '<', v: 12.5 }],
      say: W('LOAD is set above 10 MW.'), why: W('This walkthrough stops at 10 MW. More load takes more steam than the reactor makes at this power, and the water cools.'),
      next: [{ say: 'Type 10 in LOAD on the turbine card and press Enter.', done: [{ r: 'LOAD_TYPED', op: '<', v: 12.5 }], press: [{ action: 'set_load_target', mwe: 10 }], hl: ['Load Setpoint'] }] },
    blocksReleased('startup', 'pwr_startup', [17, 17]),
    { id: 'startup.feed_left_in_man', leg: 'pwr_startup', steps: [13, 13], hold_s: 10, priority: 71, pause: true, quiet_s: 600, notes: [],
      when: [{ r: 'SG_LEVEL', op: '>', v: 72 }, { r: 'FEED_AUTO', op: '<', v: 1 }, { r: 'FEED_ISOLATED', op: '<', v: 1 }], clear: [{ r: 'FEED_AUTO', op: '>', v: 0 }], clear_hold_s: 5,
      say: W('STEAM GENERATOR LEVEL is above 72 % and main feed is not in AUTO.'), why: W('AUTO holds the level near 65 %. Without it the level keeps rising, and near 90 % the plant shuts main feed off.'),
      next: [{ say: 'Press AUTO on the SG FEED card.', done: [{ r: 'FEED_AUTO', op: '>', v: 0 }], press: [{ action: 'set_feed_coupled', active: true }], hl: ['SG Feed AUTO'] }] },
    /* from step 14 on main feed belongs in AUTO. A number typed in the gpm box after step 13 takes it out again: 100 gpm at 6 % power ran the level up to the isolation, and
     * later down to the low level trip (measured 2026-12-23, seeds 42 and 11) */
    { id: 'startup.feed_not_in_auto', leg: 'pwr_startup', steps: [14, 17], hold_s: 30, priority: 71, pause: true, quiet_s: 600, notes: [],
      when: [{ r: 'FEED_AUTO', op: '<', v: 1 }, { r: 'FEED_ISOLATED', op: '<', v: 1 }], clear: [{ r: 'FEED_AUTO', op: '>', v: 0 }], clear_hold_s: 5,
      say: W('Main feed is not in AUTO.'), why: W('AUTO holds STEAM GENERATOR LEVEL near 65 % while the power changes. A number typed in the gpm box switches AUTO off.'),
      next: [{ say: 'Press AUTO on the SG FEED card.', done: [{ r: 'FEED_AUTO', op: '>', v: 0 }], press: [{ action: 'set_feed_coupled', active: true }], hl: ['SG Feed AUTO'] }] },
    { id: 'startup.letdown_isolated', leg: 'pwr_startup', steps: [12, 17], hold_s: 20, priority: 60, pause: false, quiet_s: 600, notes: [],
      when: [{ r: 'LETDOWN_SHUT', op: '>', v: 0 }, { r: 'PZR_LEVEL', op: '>', v: 20.5 }], clear: [{ r: 'LETDOWN_SHUT', op: '<', v: 1 }],
      say: W('LETDOWN reads ISOLATED.'), why: W('Letdown takes water out. It shuts by itself when PRESSURIZER LEVEL falls under 17 %. If it stays shut, the level climbs until the reactor trips.'),
      next: [{ say: 'Press OPEN on the LETDOWN card.', done: [{ r: 'LETDOWN_SHUT', op: '<', v: 1 }], press: [{ action: 'set_letdown', open: true }], hl: ['Letdown — OPEN'] }] },
    { id: 'startup.block_did_not_hold', leg: 'pwr_startup', steps: [16, 16], hold_s: 30, priority: 50, pause: false, quiet_s: 600, notes: ['startup-16b'],
      when: [{ r: 'POWER', op: '>', v: 8.5 }, { r: 'IR_BLOCKED', op: '<', v: 1 }, { op: 'refused', action: 'set_trip_block' }], clear: [{ r: 'IR_BLOCKED', op: '>', v: 0 }],
      say: W('IR HIGH FLUX is not blocked.'), why: W('BLOCK was refused because REACTOR POWER was too low. It is high enough now.'),
      next: [{ say: 'Press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row.', done: [{ r: 'IR_BLOCKED', op: '>', v: 0 }], press: [{ action: 'set_trip_block', trip_id: 'ir_high', blocked: true }], hl: ['Trip Blocks'] }] },

    /* ---- Startup Part 3: raise power ---- */
    { id: 'raise.turbine_tripped', leg: 'pwr_raise_power', steps: [1, 4], hold_s: 5, priority: 80, pause: true, quiet_s: null, notes: ['raise-1'],
      when: [{ r: 'TURBINE_TRIP', op: '>', v: 0 }], clear: [{ r: 'TURBINE_TRIP', op: '<', v: 1 }, { r: 'OUTPUT', op: '>', v: 7.5 }],
      say: W('The turbine has tripped.'), why: W('It takes no steam, so the reactor has nowhere to send its power.'),
      next: [{ say: 'Press LATCH on the TURBINE-GENERATOR card once.', redo: true, done: [{ r: 'TURBINE_TRIP', op: '<', v: 1 }], press: [{ action: 'latch_turbine' }], hl: ['Turbine — Latch'] },
             { say: 'Type 10 in LOAD on the turbine card and press Enter.\nWait for OUTPUT to read 8 MW.', done: [], press: [{ action: 'set_load_target', mwe: 10 }], hl: ['Load Setpoint'] }],
      /* only a LATCH press that was refused says that the cause is still there; how long the message has stood says nothing (critic round 2, H1) */
      doubt: LATCH_REFUSED },
    blocksReleased('raise', 'pwr_raise_power', [1, 5]),
    /* from step 3: Startup Part 2 leaves RATE at 5, and step 2 opens by asking for 2, so from step 1 the message came 5 s after the walkthrough opened, before anyone had read it */
    { id: 'raise.rate_too_fast', leg: 'pwr_raise_power', steps: [3, 5], hold_s: 5, priority: 70, pause: false, quiet_s: null, notes: ['raise-3a'],
      when: [{ r: 'LOAD_RATE', op: '>', v: 2.05 }], clear: [{ r: 'LOAD_RATE', op: '<', v: 2.05 }],
      say: W('RATE is above 2 MW/min.'), why: W('A faster rate cools the water quicker than the boron can make up for, and the pressurizer can empty.'),
      next: [{ say: 'Type 2 in RATE on the turbine card and press Enter.', done: [{ r: 'LOAD_RATE', op: '<', v: 2.05 }], press: [{ action: 'set_load_rate', mwe_per_min: 2 }], hl: ['Load Rate'] }] },
    { id: 'raise.letdown_isolated', leg: 'pwr_raise_power', steps: [1, 5], hold_s: 20, priority: 60, pause: false, quiet_s: 600, notes: [],
      when: [{ r: 'LETDOWN_SHUT', op: '>', v: 0 }, { r: 'PZR_LEVEL', op: '>', v: 20.5 }], clear: [{ r: 'LETDOWN_SHUT', op: '<', v: 1 }],
      say: W('LETDOWN reads ISOLATED.'), why: W('Letdown takes water out. With it shut, the warming water fills the pressurizer and trips the reactor.'),
      next: [{ say: 'Press OPEN on the LETDOWN card.', done: [{ r: 'LETDOWN_SHUT', op: '<', v: 1 }], press: [{ action: 'set_letdown', open: true }], hl: ['Letdown — OPEN'] }] },
    { id: 'raise.water_too_hot', leg: 'pwr_raise_power', steps: [2, 5], hold_s: 10, priority: 75, pause: true, quiet_s: 300, notes: [],
      when: [{ r: 'TAVG', op: '>', v: 588.5 }, { r: 'LOOP_AVG', op: '>', v: 586 }],   // LOOP_AVG 583 -> 586 (2026-12-24): step 5 opens with good water at 583.3 to 583.7 °F (ΔREF +4, inside the card's range), and a gauge stuck at 589 then got "insert the rods"
      clear: [{ r: 'TAVG', op: '<', v: 577 }], clear_hold_s: 30,   // 580 -> 577 (2026-12-25): step 5 now waits for ΔREF +3.0 or less, which leaves the falling boron time to bring the message back. 585 -> 580 (2026-12-23): the boron is still falling and warms the water back 7 to 9 °F in 15 plant-minutes, so from 585 the message came back
      say: W('AVG COOLANT TEMPERATURE is almost 590 °F.'), why: W('The plant trips on high temperature before it trips on high power.'),
      next: [inserts(8, ['TAVG', 'AVG COOLANT TEMPERATURE'], 577)],
      doubt: disagree([[{ r: 'ROD_POSITION', op: 'moved', v: -24, did: 1 }, { r: 'TAVG', op: 'stuck', v: 1.5 }]], 'AVG COOLANT TEMPERATURE', 'the middle of T-HOT and T-COLD, the two temperatures to the right of the reactor on the diagram,', 'Stop tapping INSERT.') },
    /* the player who stops with the boron falling and the load still at 10 MW (2026-12-24). MEASURED: at BORON 900 (step 2) ΔREF levels off at +18 °F and nothing trips in 60 plant-minutes; at 860 (step 3) the
     * reactor trips on low steam generator level at +38 °F after 30. The clock stops, so the player who is away finds the plant as it was. Target at 10 MW: 550 °F */
    { id: 'raise.load_late', leg: 'pwr_raise_power', steps: [2, 3], hold_s: 10, priority: 65, pause: true, quiet_s: 600, notes: [],
      when: [{ r: 'TAVG', op: '>', v: 564 }, { r: 'LOAD_TYPED', op: '<', v: 10.5 }], clear: [{ r: 'LOAD_TYPED', op: '>', v: 10.5 }],
      say: W('The water is getting too warm.'), why: W('There is less boron, so the water warms up. The turbine must take more steam to cool it.'),
      next: [{ say: 'Type 90 in LOAD on the turbine card and press Enter.', done: [{ r: 'LOAD_TYPED', op: '>', v: 10.5 }], press: [{ action: 'set_load_target', mwe: 90 }], hl: ['Load Setpoint'] }] },   // the number step 3 asks for (100 until 2026-12-26: the card then asked for 90 right after)
    /* a wrong number in the BORON box while the load climbs (930 for 860, left for 15 plant-minutes): MEASURED, ΔREF −108 °F, 146 plant-minutes and 305 taps to recover. 120 s: step 3 opens at 900 */
    { id: 'raise.boron_too_high', leg: 'pwr_raise_power', steps: [3, 5], hold_s: 120, priority: 66, pause: true, quiet_s: 600, notes: [],
      when: [{ r: 'BORON_TARGET', op: '>', v: 880 }, { r: 'LOAD_TYPED', op: '>', v: 10.5 }], clear: [{ r: 'BORON_TARGET', op: '<', v: 880 }],
      say: W('The BORON target is too high.'), why: W('With this much boron the water cools as the load climbs, and the rods cannot make up for it.'),
      next: [{ say: 'Type 860 in the BORON box and press Enter.', done: [{ r: 'BORON_TARGET', op: '<', v: 880 }], press: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }], hl: ['Boron Target'] }] },
    tempGauge('raise', 'pwr_raise_power', [1, 5], ['\u0394REF follows AVG COOLANT TEMPERATURE, so it is wrong too.',
      'Go by the middle of T-HOT and T-COLD instead.\nIt should read 547 °F, plus 1 °F for every 3 MW of LOAD. At 50 MW that is 564 °F.']),
    loopGauge('raise', 'pwr_raise_power', [1, 4]),

    /* ---- Shutdown Part 1: lower power ---- */
    { id: 'lower.rate_too_fast', leg: 'pwr_lower_power', steps: [1, 5], hold_s: 5, priority: 80, pause: false, quiet_s: null, notes: ['lower-2a', 'lower-2g'],
      when: [{ r: 'LOAD_RATE', op: '>', v: 5.01 }], clear: [{ r: 'LOAD_RATE', op: '<', v: 5.01 }],
      say: W('RATE is above 5 MW/min.'), why: W('The plant takes a faster drop for a lost load and makes the steam dump ready to open.'),
      next: [{ steps: [4, 5], say: 'Type 2 in RATE on the turbine card and press Enter.', done: [{ r: 'LOAD_RATE', op: '<', v: 2.01 }], press: [{ action: 'set_load_rate', mwe_per_min: 2 }], hl: ['Load Rate'] },
             { steps: [1, 3], say: 'Type 5 in RATE on the turbine card and press Enter.', done: [{ r: 'LOAD_RATE', op: '<', v: 5.01 }], press: [{ action: 'set_load_rate', mwe_per_min: 5 }], hl: ['Load Rate'] }] },
    { id: 'lower.rate_too_fast_low_load', leg: 'pwr_lower_power', steps: [4, 5], hold_s: 10, priority: 78, pause: false, quiet_s: null, notes: ['lower-4a'],
      when: [{ r: 'LOAD_RATE', op: '>', v: 2.01 }, { r: 'LOAD', op: '<', v: 49 }], clear: [{ r: 'LOAD_RATE', op: '<', v: 2.01 }],
      say: W('RATE is above 2 MW/min.'), why: W('At low load the reactor is slow to follow the turbine, so the water gets too hot.'),
      next: [{ say: 'Type 2 in RATE on the turbine card and press Enter.', done: [{ r: 'LOAD_RATE', op: '<', v: 2.01 }], press: [{ action: 'set_load_rate', mwe_per_min: 2 }], hl: ['Load Rate'] }] },
    { id: 'lower.dump_armed', leg: 'pwr_lower_power', steps: [2, 5], hold_s: 30, priority: 60, pause: false, quiet_s: 600, notes: ['lower-2g', 'lower-5g'],
      when: [{ r: 'DUMP_ARMED', op: '>', v: 0 }], unless: [{ r: 'LOAD_RATE', op: '>', v: 5.01 }], clear: [{ r: 'DUMP_ARMED', op: '<', v: 1 }],
      say: W('The STEAM DUMP card reads ARMED.'), why: W('If the water gets hot now, the dump opens and holds REACTOR POWER up.'),
      next: [{ say: 'Wait for the STEAM DUMP valve to read 0 %.', done: [{ r: 'DUMP', op: '<', v: 0.5 }] },
             { say: 'When AUTO on the STEAM DUMP card turns yellow, press AUTO.\nIf the card still reads ARMED a plant-minute later, repeat.', done: [{ r: 'DUMP_ARMED', op: '<', v: 1 }], press: [{ action: 'set_steam_dump', mode: 'auto' }], every_s: 60, hl: ['Steam Dump — Auto'] }],
      doubt: { hold_s: 900, any: [[{ r: 'DUMP', op: '>', v: 0.5 }]], say: W('The STEAM DUMP card still reads ARMED.'), why: W('AUTO resets it only while AUTO is yellow and the valve reads 0 %.'),
        next: 'The valve is still open because the water is too hot. Bring AVG COOLANT TEMPERATURE down first.' } },
    { id: 'lower.load_too_low', leg: 'pwr_lower_power', steps: [2, 2], hold_s: 5, priority: 70, pause: true, quiet_s: null, watch: ['lower.load_target'], notes: ['lower-2b'],
      when: [{ r: 'LOAD_TYPED', op: '<', v: 73 }], clear: [{ r: 'LOAD_TYPED', op: '>', v: 73 }],
      say: W('LOAD is set below 75 MW.'), why: W('This step stops at 75 MW. A bigger drop in one go heats the water more than the rods can follow.'),
      next: [{ say: 'Type 75 in LOAD on the turbine card and press Enter.', done: [{ r: 'LOAD_TYPED', op: '>', v: 73 }], press: [{ action: 'set_load_target', mwe: 75 }], hl: ['Load Setpoint'] }] },
    { id: 'lower.letdown_isolated', leg: 'pwr_lower_power', steps: [1, 5], hold_s: 20, priority: 60, pause: false, quiet_s: 600, notes: [],
      when: [{ r: 'LETDOWN_SHUT', op: '>', v: 0 }, { r: 'PZR_LEVEL', op: '>', v: 20.5 }], clear: [{ r: 'LETDOWN_SHUT', op: '<', v: 1 }],
      say: W('LETDOWN reads ISOLATED.'), why: W('Letdown takes water out. It shuts by itself when PRESSURIZER LEVEL falls under 17 %. If it stays shut, the level climbs until the reactor trips.'),
      next: [{ say: 'Press OPEN on the LETDOWN card.', done: [{ r: 'LETDOWN_SHUT', op: '<', v: 1 }], press: [{ action: 'set_letdown', open: true }], hl: ['Letdown — OPEN'] }] },
    /* lower-2d (rods in too fast, pressure falls toward the trip) has NO rule: tried 2026-12-23, a rule that spoke at 2100 psi did not get the
     * walkthrough finished with 'leave the rods alone' nor with 'tap WITHDRAW 8 a minute' after an 80-step insertion. Its note stays. */
    /* lower-3c and lower-4c (water too cold: "leave the rods alone, the next load drop warms it") have NO rule: measured 2026-12-23 with the advice
     * followed and nothing else done, 30 steps too many in step 3 left 533 degF after the next drop, in step 4 left 527 degF. Their notes stay. */
    { id: 'lower.sg_pressure_high', leg: 'pwr_lower_power', steps: [4, 5], hold_s: 10, priority: 65, pause: true, quiet_s: 300, notes: ['lower-5a', 'lower-4a'],
      when: [{ r: 'SG_PRESS', op: '>', v: 1035 }, { r: 'TAVG', op: '>', v: 551 }], clear: [{ r: 'SG_PRESS', op: '<', v: 1015 }], clear_hold_s: 30,
      say: W('SG PRESS is above 1035 psi.'), why: W('The water is too hot for this load. The steam generator pressure alarm lights if it gets hotter.'),
      next: [{ say: 'Tap INSERT 5 times, then wait a plant-minute.\nRepeat until SG PRESS reads below 1015 psi.', done: [{ r: 'SG_PRESS', op: '<', v: 1015 }], press: [{ action: 'rod_nudge', group_id: 'control', steps: -5, speed: 'normal' }], every_s: 60, hl: ['Insert'] }],
      doubt: disagree([[{ r: 'ROD_POSITION', op: 'moved', v: -15, did: 1 }, { r: 'SG_PRESS', op: 'stuck', v: 4 }], [{ r: 'SG_PRESS', op: '>', v: 1030 }, { r: 'TAVG', op: '<', v: 551 }]], 'SG PRESS', 'AVG COOLANT TEMPERATURE', 'Stop tapping INSERT.') },
    /* with the rods all the way out (627) WITHDRAW does nothing, and the reactor trips on safety injection about 5 plant-minutes later. LOAD 5 did not stop the cooling; LOAD 0 kept the
     * plant safe for 4 plant-hours but shut the reactor down, so the walkthrough was over; a Rewind to step 5 gives the plant back (measured 2026-12-23, BORON set to 1000 in step 5). */
    { id: 'lower.still_cooling', leg: 'pwr_lower_power', steps: [5, 5], row_met: [0, 1], hold_s: 60, priority: 50, pause: false, quiet_s: 600, notes: ['lower-5d'],
      when: [{ r: 'RATE_F_HR', op: '<', v: -48 }, { r: 'TAVG_SG', op: 'rose', v: -1.2, in_s: 120 }], clear: [{ r: 'RATE_F_HR', op: '>', v: -28 }, { r: 'TAVG', op: '>', v: 553 }], clear_hold_s: 300,
      say: W('COOLDOWN RATE is below −30 °F/hr and the load is steady.'), why: W('The last inserts left REACTOR POWER below what 15 MW needs, so the water keeps cooling.'),
      next: [{ say: 'Tap WITHDRAW 5 times in one go, then wait a plant-minute.\nRepeat while COOLDOWN RATE reads below +30 °F/hr.\nStop when AVG COOLANT TEMPERATURE reads 555 °F.', done: [{ r: 'ROD_POSITION', op: '>', v: 626 }], press: [{ action: 'rod_nudge', group_id: 'control', steps: 5, speed: 'normal' }], every_s: 60, again: [{ r: 'RATE_F_HR', op: '<', v: 30 }, { r: 'TAVG', op: '<', v: 555 }], hl: ['Withdraw'] },
             { say: 'CONTROL ROD POSITION reads 627: the rods are all the way out and cannot help any more. There is too much boron in the water.\nGo back to the start of step 5, and leave the BORON box as it is.', done: [], press: [{ action: 'rewind_to_step', step: 5 }], hl: [] }],
      doubt: disagree([[{ r: 'ROD_POSITION', op: 'moved', v: 20, did: 1 }, { r: 'RATE_F_HR', op: 'stuck', v: 5 }], [{ r: 'RATE_F_HR', op: '<', v: -28 }, { r: 'TAVG', op: 'rose', v: 1.5, in_s: 240 }]], 'COOLDOWN RATE', 'AVG COOLANT TEMPERATURE on the chart', 'Stop tapping WITHDRAW.') },
    tempGauge('lower', 'pwr_lower_power', [1, 5], ['COOLDOWN RATE follows AVG COOLANT TEMPERATURE, so it is wrong too.',
      'Go by the middle of T-HOT and T-COLD instead.\nUse it wherever the step asks for AVG COOLANT TEMPERATURE.']),
    loopGauge('lower', 'pwr_lower_power', [1, 5]),

    /* ---- Shutdown Part 3: cool down to Mode 5 ---- */
    { id: 'cooldown.cooling_before_boron', leg: 'pwr_cooldown', steps: [1, 1], after_trip: true, hold_s: 5, priority: 80, pause: true, quiet_s: null, notes: ['cooldown-1'],
      when: [{ r: 'DUMP_SETPOINT', op: '<', v: 1000 }, { r: 'BORON_CHEM', op: '<', v: 879 }], clear: [{ r: 'DUMP_SETPOINT', op: '>', v: 1015 }],
      say: W('The plant has started to cool before BORON CHEM reads 880 ppm.'), why: W('Cold water makes the reactor easier to start. The boron must be in first.'),
      next: [{ say: 'Type 1020 in DUMP SETPOINT and press Enter.', done: [{ r: 'DUMP_SETPOINT', op: '>', v: 1015 }], press: [{ action: 'set_steam_dump_setpoint', mpa: 7.0327 }], hl: ['Dump Setpoint'] }] },
    /* a second press on a BLOCK button lets the trip go. MEASURED 2026-12-24: with PZR PRESS LO-LO let go in step 3, SET PZR PRESSURE 1700 trips the reactor near 1770 psi */
    { id: 'cooldown.blocks_released', leg: 'pwr_cooldown', steps: [4, 6], after_trip: true, hold_s: 1, priority: 82, pause: true, quiet_s: null, notes: [],
      when: [{ r: 'COOLDOWN_BLOCKED', op: '<', v: 1 }, { r: 'SCRAMMED', op: '<', v: 1 }], clear: [{ r: 'COOLDOWN_BLOCKED', op: '>', v: 0 }],
      say: W('A trip that this cooldown needs blocked is not blocked.'), why: W('The pressure is on its way down on purpose. Without both blocks the reactor trips below 1775 psi.'),
      next: [{ say: 'Type 1900 in SET PZR PRESSURE and press Enter.\nWait for PRIMARY PRESSURE to read below 1972 psi. BLOCK is refused above that.', done: [{ r: 'PRESSURE', op: '<', v: 1972 }], press: [{ action: 'set_pressure_setpoint', mpa: 13.1 }], hl: ['Pressure SP'] },
             { say: 'Press TRIP BLOCKS, then BLOCK on the PZR PRESS LO-LO row.', done: [{ r: 'LO_PRESS_BLOCKED', op: '>', v: 0 }], redo: true, press: [{ action: 'set_trip_block', trip_id: 'lo_press', blocked: true }], hl: ['Trip Blocks'] },
             { say: 'Press TRIP BLOCKS, then BLOCK on the SI REACTOR TRIP row.', done: [{ r: 'SI_TRIP_BLOCKED', op: '>', v: 0 }], redo: true, press: [{ action: 'set_trip_block', trip_id: 'si_trip', blocked: true }], hl: ['Trip Blocks'] }] },
    { id: 'cooldown.heaters_against_spray', leg: 'pwr_cooldown', steps: [6, 11], after_trip: true, hold_s: 60, priority: 60, pause: true, quiet_s: 600, notes: ['cooldown-6a'],
      when: [{ r: 'HEATER_AUTO', op: '>', v: 0 }, { r: 'SPRAY_SET', op: '>', v: 5 }, { r: 'PRESSURE', op: '<', v: 1680 }], clear: [{ r: 'HEATER_AUTO', op: '<', v: 1 }],
      say: W('The heaters are on while the spray lowers the pressure.'), why: W('The heaters keep making steam, so PRIMARY PRESSURE cannot come down.'),
      next: [HEATER_OFF] },
    { id: 'cooldown.close_the_tanks', leg: 'pwr_cooldown', steps: [6, 8], after_trip: true, hold_s: 3, priority: 85, pause: true, quiet_s: null, notes: ['cooldown-7a', 'cooldown-13c'],
      when: [{ r: 'ACC_OPEN', op: '>', v: 0 }, { r: 'PRESSURE', op: '<', v: 1000 }], clear: [{ r: 'ACC_OPEN', op: '<', v: 1 }],
      say: W('The accumulator valve is still open and PRIMARY PRESSURE is falling toward 665 psi.'), why: W('Below 665 psi the tanks empty into the plant, and nothing on this board refills them.'),
      next: [{ say: 'Close the accumulator valve now. It is just above the ACCUMULATORS tile.', done: [{ r: 'ACC_OPEN', op: '<', v: 1 }], press: [{ action: 'close_accumulator_valve' }], hl: ['Accumulator valve'] }] },
    { id: 'cooldown.tanks_emptying', leg: 'pwr_cooldown', steps: [6, 13], after_trip: true, hold_s: 3, priority: 90, pause: true, quiet_until_step: 13, watch: ['cooldown.accum_inventory'], notes: ['cooldown-7a', 'cooldown-13c'],
      when: [{ r: 'TANKS_EMPTYING', op: '>', v: 0 }], clear: [],
      say: W('The accumulator tanks are emptying into the plant.'), why: W('PRIMARY PRESSURE fell under 665 psi with the valve open. The next heatup needs full tanks, and nothing on this board refills them.'),
      next: [{ seen: [6, 6], say: 'Go back to the start of step 6.\nGo on to step 7 as soon as PRIMARY PRESSURE reads below 1615 psi: that step shuts the valve.', done: [], press: [{ action: 'rewind_to_step', step: 6 }], hl: [] },
             { seen: [7, 13], say: 'Go back to the start of step {step}.\nThen close the accumulator valve before PRIMARY PRESSURE reads 665 psi.', done: [], press: [{ action: 'rewind_to_step', step: '{step}' }, { action: 'close_accumulator_valve' }], hl: [] }] },
    /* cooldown-8 (PRESSURIZER LEVEL past 80 %: "lower SPRAY") has NO rule of its own: measured 2026-12-23, with letdown open or shut, SPRAY at 10 left the
     * level climbing from 81 to 99 % in 40 plant-minutes, and SPRAY off left it full. What starts it is too much spray, long before: cooldown.spray_too_long
     * speaks at SUBCOOLING MARGIN 40 °F, with the level near 33 %, and that advice works. The note stays. */
    /* SPRAY 50 raises PRESSURIZER LEVEL too. MEASURED 2026-12-23 in step 8 with letdown shut: from 80 % PRIMARY PRESSURE came under 413 psi with the level near 84 %,
     * and by 100 % there is no steam left to spray. Both rules that ask for SPRAY 50 are therefore silent from 80 %, where nothing tried so far helps. */
    /* STEP 11: the coolant pump is stopped, so the spray is water from the charging pump and about a tenth as strong (#973). It can read 0 for minutes with MANUAL
     * lit, so these two read what the player SET (SPRAY_SET), as the card's own lines do.
     * MEASURED 2026-12-23, seed 42, OFF pressed at the start of step 11 and nothing done: 394 to 414 psi for over two plant-hours, never 330. */
    { id: 'cooldown.spray_shut_early', leg: 'pwr_cooldown', steps: [11, 11], after_trip: true, row_unmet: [1], hold_s: 15, priority: 70, pause: true, quiet_s: 600, notes: ['cooldown-11b'],
      when: [{ r: 'SPRAY_SET', op: '<', v: 1 }, { r: 'PRESSURE', op: '>', v: 335 }, { r: 'PZR_LEVEL', op: '<', v: 80 }], clear: [{ r: 'SPRAY_SET', op: '>', v: 5 }],
      say: W('The spray is off too early. PRIMARY PRESSURE is still above 330 psi.'), why: W('The metal of the pressurizer is still hot and keeps making steam. Without spray, PRIMARY PRESSURE stays near 400 psi.'),
      next: [{ say: 'Type 50 in the box under SPRAY, press Enter, then press MANUAL.', done: [{ r: 'SPRAY_SET', op: '>', v: 5 }], press: [{ action: 'set_spray', open: true, pct: 50 }], hl: ['Pressurizer Spray — Manual'] }] },
    /* what a low pressure costs. MEASURED 2026-12-23, seed 42: the next heatup, from 363 psi brought down with spray first. The pump starts at any pressure in this simulator, and the heatup went on
     * from each: least SUBCOOLING MARGIN on the way to 330 degF 70 degF from 361 psi, 38 from 199, 15 from 130. The 335 psi of a real plant (WTSM 19) is not a limit here. */
    { id: 'cooldown.spray_left_on', leg: 'pwr_cooldown', steps: [11, 13], after_trip: true, row_met_at: { 11: [1] }, hold_s: 10, priority: 72, pause: true, quiet_s: 600, notes: [],
      when: [{ r: 'SPRAY_SET', op: '>', v: 1 }, { r: 'PRESSURE', op: '<', v: 315 }], clear: [{ r: 'SPRAY_SET', op: '<', v: 1 }],
      say: W('PRIMARY PRESSURE is below 315 psi and the spray is still on.'), why: W('It has done its work. Every psi it still takes away brings the water closer to boiling when the plant is heated up again.'),
      next: [{ say: 'Press OFF under SPRAY.', done: [{ r: 'SPRAY_SET', op: '<', v: 1 }], press: [{ action: 'set_spray', open: false }], hl: ['Pressurizer Spray — Off'] }] },
    { id: 'cooldown.spray_off_step_8', leg: 'pwr_cooldown', steps: [7, 9], after_trip: true, hold_s: 60, priority: 68, pause: true, quiet_s: 600, watch: ['cooldown.spray_until_rhr'], notes: [],
      when: [{ r: 'SPRAY', op: '<', v: 1 }, { r: 'PRESSURE', op: '>', v: 430 }, { r: 'SUBCOOLING', op: '>', v: 60 }, { r: 'MARGIN_2', op: '>', v: 60 }, { r: 'PZR_LEVEL', op: '<', v: 80 }], clear: [{ r: 'SPRAY', op: '>', v: 5 }],
      say: W('The spray is off.'), why: W('Without spray, PRIMARY PRESSURE does not come down to 413 psi, and residual heat removal (RHR) cannot be connected.'),
      next: [{ say: 'Type 50 in the box under SPRAY, press Enter, then press MANUAL.', done: [{ r: 'SPRAY', op: '>', v: 5 }], press: [{ action: 'set_spray', open: true, pct: 50 }], hl: ['Pressurizer Spray — Manual'] }] },
    /* it goes as soon as the spray is off. MEASURED 2026-12-23, step 9, spray off 30 plant-minutes late: with no RHR yet the margin stays at 20 °F for over 90 plant-minutes, and
     * the old message, which waited for 42 °F, kept the step paused that connects RHR. */
    { id: 'cooldown.spray_too_long', leg: 'pwr_cooldown', steps: [7, 10], after_trip: true, hold_s: 10, priority: 72, pause: true, quiet_s: 600, watch: ['cooldown.spray_until_rhr'], notes: [],
      when: [{ r: 'SUBCOOLING', op: '<', v: 40 }, { r: 'MARGIN_2', op: '<', v: 60 }, { r: 'SPRAY', op: '>', v: 5 }], clear: [{ r: 'SPRAY', op: '<', v: 1 }],
      say: W('SUBCOOLING MARGIN is below 40 °F and the spray is still on.'), why: W('Water starts to boil at the top of the reactor vessel, and PRESSURIZER LEVEL jumps.'),
      next: [{ say: 'Press OFF under SPRAY.', done: [{ r: 'SPRAY', op: '<', v: 1 }], press: [{ action: 'set_spray', open: false }], hl: ['Pressurizer Spray — Off'] }] },
    { id: 'cooldown.too_fast', leg: 'pwr_cooldown', steps: [9, 13], after_trip: true, hold_s: 60, priority: 60, pause: false, quiet_s: 600, notes: ['cooldown-11', 'cooldown-11b'],
      when: [{ r: 'RATE_F_HR', op: '<', v: -98 }, { r: 'RHR_ALIGN', op: '>', v: 0 }], clear: [{ r: 'RATE_F_HR', op: '>', v: -92 }], clear_hold_s: 60,
      say: W('The plant is cooling faster than 98 °F per hour.'), why: W('The limit is 100 °F per hour. Faster cooling strains the thick steel of the reactor vessel.'),
      next: [{ steps: [9, 10], say: 'Type 7 in HX SPLIT and press Enter.', done: [{ r: 'HX_SPLIT', op: '<', v: 9.5 }], press: [{ action: 'set_rhr_hx', pct: 7 }], hl: ['RHR — HX Split'] },
             { steps: [11, 13], say: 'Type 11 in HX SPLIT and press Enter.', done: [{ r: 'HX_SPLIT', op: '<', v: 16.5 }], press: [{ action: 'set_rhr_hx', pct: 11 }], hl: ['RHR — HX Split'] },
             { say: 'Wait 10 plant-minutes. If COOLDOWN RATE still reads faster than −92 °F per hour, lower HX SPLIT by 3, and repeat.', done: [{ r: 'RATE_F_HR', op: '>', v: -92 }], press: [{ action: 'set_rhr_hx', pct: { from: 'HX_SPLIT', add: -3 } }], every_s: 600, wait_s: 600, again: [{ r: 'RATE_F_HR', op: '<', v: -92 }], hl: ['RHR — HX Split'] }],
      doubt: disagree([[{ r: 'HX_SPLIT', op: 'moved', v: -3, did: 1 }, { r: 'RATE_F_HR', op: 'stuck', v: 4 }]], 'COOLDOWN RATE', 'AVG COOLANT TEMPERATURE on the chart', 'Leave HX SPLIT where it is.', 1200) },
    { id: 'cooldown.too_slow', leg: 'pwr_cooldown', steps: [11, 11], after_trip: true, row_met: [0], hold_s: 900, priority: 30, pause: false, quiet_s: 1200, notes: ['cooldown-11b'],
      when: [{ r: 'RATE_F_HR', op: '>', v: -40 }, { r: 'TAVG', op: '>', v: 200 }], clear: [{ r: 'RATE_F_HR', op: '<', v: -48 }],
      say: W('The plant is cooling slower than 40 °F per hour.'), why: W('RHR is not taking much more heat than the reactor still makes.'),
      next: [{ say: 'Type 11 in HX SPLIT and press Enter.', done: [{ r: 'HX_SPLIT', op: '>', v: 10.5 }], press: [{ action: 'set_rhr_hx', pct: 11 }], hl: ['RHR — HX Split'] },
             { say: 'Wait 10 plant-minutes. If COOLDOWN RATE still reads slower than −48 °F per hour, raise HX SPLIT by 3, and repeat.', done: [{ r: 'RATE_F_HR', op: '<', v: -48 }], press: [{ action: 'set_rhr_hx', pct: { from: 'HX_SPLIT', add: 3 } }], every_s: 600, wait_s: 600, again: [{ r: 'RATE_F_HR', op: '>', v: -48 }], hl: ['RHR — HX Split'] }],
      doubt: disagree([[{ r: 'HX_SPLIT', op: 'moved', v: 9, did: 1 }, { r: 'RATE_F_HR', op: 'stuck', v: 4 }]], 'COOLDOWN RATE', 'AVG COOLANT TEMPERATURE on the chart', 'Leave HX SPLIT where it is.', 600) }
  ];
  /* THE STEP-CARD SENTENCES THE RULES REPLACE *(OWNER, 2026-12-22: "Yes, remove the if this goes wrong text once the instructor can handle that")*.
   * Hidden while the flag is on. Key: walkthrough and step. Value: how each sentence that goes begins, in the step's own note or in a row's; what stays tells the
   * player how to do the step, what to expect or which limit to keep. A sentence that is reworded shows again, and run_instructor_rules_a says so. */
  RD.INSTRUCTOR_NOTES = {
    'pwr_heatup-2': ["If SCRAM reads SCRAMMED / PRESS TO"],
    'pwr_heatup-8': ["If the heaters are on now, the", "Each opening slows the clock.", "It also fills the relief tank, until"],
    'pwr_heatup-14': ["If SOURCE RANGE rises or REACTOR POWER"],
    'pwr_startup-8': ["If SOURCE RANGE passes 2.0e4, the rods"],
    'pwr_startup-9': ["If you skip this, the reactor trips"],
    'pwr_startup-11': ["If INTER RANGE settles lower, tap WITHDRAW"],
    'pwr_startup-13': ["If REACTOR POWER reads above 5 %,", "Then tap INSERT 5 times in one", "This takes about 30 taps.", "If STEAM GENERATOR LEVEL stops rising for"],
    'pwr_startup-16': ["If BLOCK is dark or the block"],
    'pwr_raise_power-1': ["LATCH does not work while the cause", "The card names the cause."],
    'pwr_lower_power-2': ["A faster RATE makes the steam dump"],
    'pwr_lower_power-4': ["At 5 MW/min the coolant gets hot"],
    'pwr_lower_power-5': ["If it gets hotter than that, the", "If COOLDOWN RATE reads below −30 °F/hr", "The water keeps cooling until you withdraw"],
    'pwr_cooldown-11': ["If the Cooldown Rate High alarm lights,"]
  };
})();
