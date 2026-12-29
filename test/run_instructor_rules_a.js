/* run_instructor_rules_a.js — part A of sixteen (_b to _p); --all runs the unsplit whole, forced non-zero. The Instructor's rules (scenarios/pwr_instructor_rules.js) on the full simulator.
 *
 *   A  the evaluator alone: hold time, clear margin, priority, "Leave it", a Rewind, a blank gauge, instruments only
 *   B  SILENCE: the six main walkthroughs, typical player of run_walkthrough_routes, every rule listening. Any message is a failure:
 *      a rule that speaks on a correct run is a defect. Seeds 42 and 7.
 *   W  THE WAITING PLAYER: the same player, but nothing is touched for 20 plant-minutes before each press and each Continue (WAIT_SHORT: the presses where the
 *      plant is moving and the card allows no such wait, each with its reason). Any message is a failure. Being slow is not a mistake.
 *   C  MISTAKES: the same player, one scripted slip. While the slip stands nobody acts, so the plant runs on; the rule must speak
 *      within `within_s` of the slip (or of `ref`, the instant the plant first meets the rule's own condition;
 *      ref 'drift': the instant the gauge's own error alone passes the rule's limit. The readings are noisy: on a slow drift one sample touches the limit up to a plant-minute
 *      before the error is there, and each dip rightly restarts the hold. MEASURED 2026-12-23, 4 drifts, seeds 42, 7, 3, 11: 97 to 137 s after the first touch, 79 to 103 s after the error). Then `press` is followed
 *      literally and nothing else is touched: no other player is at the board. When the message goes away the plant is left ALONE for
 *      `idle_min` plant-minutes (15): the message must not return, the reactor must not trip, and `good` (the state the advice promises,
 *      written here and not taken from the rule) must hold. Only then does the routes player take over, and the walkthrough must finish.
 *      idle_to: the idle ends sooner, at the reading where the card's own next line is due (main feed to AUTO at 60 %: past it nobody is to wait).
 *      gauge: a failed gauge, not a slip: the rule must stop giving orders (say so, or stay silent) and following it must not trip the plant.
 *      act_after_s: the player reads the message this long before doing anything. on_doubt: what happens once the doubt shows. watch: must hold on every tick.
 *      steer: the player keeps the temperature on its program with the gauge the message names; the water's true temperature is the yardstick.
 *      follow_on: while the routes player finishes, it also does what a later message says (the routes player cannot read one).
 *      Every case runs on seeds 42 and 123 (one that names its own seed: on that one).
 *   S  the simulator itself: a SCRAM during a walkthrough, a save made with the rules off, the watchdog beside the rules.
 *   E  the sentence and the command say the same thing: every order in `next` is parsed and compared with `press`.
 *   D  the checks above bite: a broken rule or evaluator must turn them red.
 *
 * In B, W, C and D the SHIPPED LAYER asks and answers (`set_instructor_rules`, `_watchNotice`): a message the page would not show does not count. Until 2026-12-23 this file asked the
 * evaluator by itself, and nobody saw that a tripped reactor hid every `after_trip` message. The evaluator is asked once per plant-second. Before that it was asked on every tick: the tank flow flickers on and off as it starts, so an unbroken
 * 3 s of it took 291 to 299 s there and takes 15 to 103 s at the shipped cadence. A `blocked` or `refused` answer counts as a refusal, as in the simulator.
 * Layer: full stack (service + engine + control + instructor), no browser. B, C and D run run_walkthrough_routes.js --job with
 * WR_TAP pointing at this file. NOT COVERED: the screen, the wording, and any mistake not listed in CASES.
 *   node test/run_instructor_rules_a.js [--case=<id>,...] [--part=C] [--seed=N] [--jobs=N]   (--case: filtered, forced non-zero)
 *   IR_CONTROL=1: nobody follows the advice (a measurement: does the message clear by itself?); IR_V=1: readings and sentences */
'use strict';
var path = require('path'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
/* at: walkthrough step (1-based); when: extra test on the readings; wait_step: ride on until this step; slip: commands (or a function) */
var ROD = function (n, sp) { return { action: 'rod_nudge', group_id: 'control', steps: n, speed: sp || 'normal' }; };
var SPRAY = function (n) { return n ? { action: 'set_spray', open: true, pct: n } : { action: 'set_spray', open: false }; };
var FAIL = function (id, mode, value) { return { action: 'set_instrument_failure', instrument_id: id, mode: mode, value: value }; };
function g(r, op, v) { return { r: r, op: op, v: v }; }
var CASES = [
  { rule: 'heatup.scram_latched', leg: 'pwr_heatup', at: 2, slip: [{ action: 'scram' }], within_s: 60, good: [g('SHUTDOWN_ROD', '>', 614), g('SCRAMMED', '<', 1)] },
  /* critic round 2: low pressure trips the reactor in step 14 and the signal stands, so the reset is refused */
  { id: 'reset_refused', rule: 'heatup.scram_latched', leg: 'pwr_heatup', at: 14, slip: [{ action: 'set_heater', power_pct: 0 }, { action: 'set_spray', open: true, pct: 100 }], ignore: ['heatup.boiling', 'heatup.heater_not_auto'], scram_ok: true, within_s: 3600, gauge: 30, doubt: true, refused: 1, trip_notice: true, no_finish: 'the reactor stays tripped' },
  { rule: 'heatup.heaters_early', leg: 'pwr_heatup', at: 8, slip: [{ action: 'set_heater', auto: true }], within_s: 60, good: [g('PRESSURE', '<', 425)] },
  { id: 'heaters_13_by_hand', rule: 'heatup.heaters_early', leg: 'pwr_heatup', at: 1, slip: [{ action: 'set_heater', power_pct: 13 }], within_s: 60, good: [g('PRESSURE', '<', 425)] },   // the lowest whole number that opens the relief valve
  { id: 'heaters_12_by_hand', rule: null, leg: 'pwr_heatup', at: 1, slip: [{ action: 'set_heater', power_pct: 12 }], gauge: 15 },
  { rule: 'heatup.heater_not_auto', leg: 'pwr_heatup', at: 10, slip: [{ action: 'set_heater', power_pct: 0 }], within_s: 120, good: [g('SUBCOOLING', '>', 20), g('PRESSURE', '>', 665)] },
  { rule: 'heatup.boiling', leg: 'pwr_heatup', at: 8, slip: [], cond: { r: 'TAVG', v: 325 }, ignore: ['heatup.heater_not_auto'], within_s: 90, ref: true, good: [g('SUBCOOLING', '>', 20)] },
  { rule: 'heatup.tanks_locked_out', leg: 'pwr_heatup', at: 10, slip: [{ action: 'close_accumulator_valve' }], within_s: 60, ref: true, good: [g('ACC_OPEN', '>', 0), g('PRESSURE', '>', 1500)], full: true },
  { rule: 'heatup.tanks_shut_again', leg: 'pwr_heatup', at: 10, slip: [{ action: 'close_accumulator_valve' }], ignore: ['heatup.tanks_locked_out'], away: true, within_s: 60, ref: true, good: [g('ACC_OPEN', '>', 0)], full: true },
  { id: 'shut_again_at_14', rule: 'heatup.tanks_shut_again', leg: 'pwr_heatup', at: 10, slip: [{ action: 'close_accumulator_valve' }], ignore: ['heatup.tanks_locked_out'], away: true, leave_until: 14, within_s: 60, ref: true, good: [g('ACC_OPEN', '>', 0)], full: true },
  { rule: 'heatup.tanks_emptying', leg: 'pwr_heatup', at: 8, slip: [{ action: 'open_accumulator_valve' }], within_s: 60, good: [g('ACC_OPEN', '<', 1)], full: true },
  { id: 'tanks_open_at_3', rule: 'heatup.tanks_emptying', leg: 'pwr_heatup', at: 3, slip: [{ action: 'open_accumulator_valve' }], within_s: 60, good: [g('ACC_OPEN', '<', 1)], full: true },
  { id: 'tanks_heater_off_10', rule: 'heatup.tanks_emptying', leg: 'pwr_heatup', at: 10, slip: [{ action: 'set_heater', power_pct: 0 }], ignore: ['heatup.heater_not_auto'], wd_ok: true, within_s: 240, ref: true, good: [g('PRESSURE', '>', 700), g('HEATER_AUTO', '>', 0)], full: true },
  { rule: 'heatup.control_rods_out', leg: 'pwr_heatup', at: 14, slip: [ROD(60)], within_s: 60, good: [g('ROD_POSITION', '<', 0.5)] },
  { rule: 'heatup.boron_low', leg: 'pwr_heatup', at: 4, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 600 }], within_s: 60, good: [g('BORON_CHEM', '>', 925)] },
  { rule: 'startup.count_too_high', leg: 'pwr_startup', at: 8, slip: [ROD(27, 'slow')], within_s: 60, ref: true, good: [g('SOURCE_RANGE', '<', 2.0e4)] },
  { rule: 'startup.source_trip_not_blocked', leg: 'pwr_startup', at: 9, slip: [ROD(8, 'slow')], within_s: 60, ref: true, good: [g('SR_BLOCKED', '>', 0)] },
  { rule: 'startup.power_settled_low', leg: 'pwr_startup', at: 11, slip: [ROD(-25, 'fast')], within_s: 180, ref: true, idle_min: 5, good: [g('INTER_RANGE', '>', 1.0e-8), g('STARTUP_RATE', '<', 0.6)] },
  { rule: 'startup.feed_too_late', leg: 'pwr_startup', at: 13, slip: [], within_s: 90, ref: true, idle_to: g('SG_LEVEL', '>', 60), good: [g('SG_LEVEL', '>', 34)] },
  { id: 'feed_late_then_40_rods', rule: 'startup.power_too_high_for_feed', leg: 'pwr_startup', at: 13, slip: [], after_slip: { wait_s: 400, slip: [ROD(40)] }, within_s: 900, idle_to: g('SG_LEVEL', '>', 60), good: [g('SG_LEVEL', '>', 34), g('POWER', '<', 5.2)] },
  { id: 'feed_trickle_then_40_rods', rule: 'startup.power_too_high_for_feed', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 1 }], after_slip: { wait_s: 700, slip: [ROD(40)] }, ignore: ['startup.feed_not_enough', 'startup.feed_too_late'], within_s: 900, idle_to: g('SG_LEVEL', '>', 60), good: [g('SG_LEVEL', '>', 34), g('POWER', '<', 5.2)] },
  { id: 'trickle_40_rods_full_feed', rule: 'startup.power_too_high_early', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 1 }], after_slip: { when: g('SG_LEVEL', '>', 62), slip: [ROD(40)] }, follow_all: true, within_s: 900, idle_min: 1, good: [g('SG_LEVEL', '>', 34), g('POWER', '<', 9)] },
  { id: 'rods_40_step_14', rule: 'startup.power_too_high_early', leg: 'pwr_startup', at: 14, slip: [ROD(40)], within_s: 60, ref: true, idle_min: 5, good: [g('SG_LEVEL', '>', 34), g('POWER', '<', 9)] },
  { id: 'rods_25_step_15', rule: 'startup.power_too_high_early', leg: 'pwr_startup', at: 15, slip: [ROD(25)], within_s: 60, ref: true, idle_min: 5, good: [g('SG_LEVEL', '>', 34), g('POWER', '<', 9)] },
  { rule: 'startup.feed_left_in_man', leg: 'pwr_startup', at: 13, row: 0, slip: [{ action: 'set_feed_pump_speed', pct: 10 }], within_s: 60, ref: true, watch: [g('SG_LEVEL', '<', 85)], good: [g('SG_LEVEL', '>', 34), g('SG_LEVEL', '<', 75)] },
  { rule: 'startup.feed_not_in_auto', leg: 'pwr_startup', at: 14, slip: [{ action: 'set_feed_pump_speed', pct: 10 }], within_s: 60, watch: [g('SG_LEVEL', '<', 85)], good: [g('SG_LEVEL', '>', 34), g('SG_LEVEL', '<', 75)] },
  { id: 'feed_isolated_step_14', rule: 'startup.feed_isolated', leg: 'pwr_startup', at: 14, slip: [{ action: 'set_feed_pump_speed', pct: 10 }], ignore: ['startup.feed_not_in_auto'], within_s: 90, ref: true, good: [g('SG_LEVEL', '>', 34), g('SG_LEVEL', '<', 75)] },
  /* critic round 3, H2: nobody presses AUTO, main feed isolates near 90 %, and the player sees the message only when the level is down at 30 %. The routes player then types
   * its own 13a number, which takes the feed out of AUTO again: that is what tripped the critic's run an hour later. It needs the later messages too. */
  { rule: 'startup.feed_isolated', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 10 }], deaf_until: g('SG_LEVEL', '<', 30), within_s: 4000, idle_min: 30, bound_s: 14400, follow_on: true, good: [g('SG_LEVEL', '>', 55), g('SG_LEVEL', '<', 75), g('FEED_ISOLATED', '<', 1)] },
  /* a high level trips the turbine too: LATCH, LOAD, and in step 17 both blocks again */
  { rule: 'startup.turbine_tripped', leg: 'pwr_startup', at: 15, row: 1, slip: [{ action: 'set_feed_pump_speed', pct: 20 }], ignore: ['startup.feed_not_in_auto'], follow_all: true, refused: 1, within_s: 1200, ref: false, bound_s: 7200, good: [g('OUTPUT', '>', 7.5), g('SG_LEVEL', '<', 75)] },   // the first RESTORE comes before the level permits it: the message says to repeat it
  { rule: 'startup.blocks_released', leg: 'pwr_startup', at: 17, slip: [{ action: 'set_feed_pump_speed', pct: 20 }], ignore: ['startup.feed_not_in_auto'], follow_all: true, within_s: 1500, bound_s: 7200, good: [g('OUTPUT', '>', 7.5), g('IR_BLOCKED', '>', 0), g('PR_BLOCKED', '>', 0)] },
  { rule: 'startup.letdown_isolated', leg: 'pwr_startup', at: 15, slip: [{ action: 'set_letdown', open: false }], within_s: 60, good: [g('LETDOWN_SHUT', '<', 1)] },
  { id: 'feed_late_step_12', rule: 'startup.feed_too_late', leg: 'pwr_startup', at: 12, row: 2, slip: [], within_s: 90, ref: true, idle_to: g('SG_LEVEL', '>', 60), good: [g('SG_LEVEL', '>', 34)] },
  { rule: 'startup.feed_not_enough', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 3 }], within_s: 600, ref: 'level_flat', idle_to: g('SG_LEVEL', '>', 60), good: [g('SG_LEVEL', '>', 50)] },
  { rule: 'startup.power_too_high_for_feed', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 5 }, ROD(12, 'slow')], within_s: 60, ref: true, idle_to: g('SG_LEVEL', '>', 60), good: [g('POWER', '<', 5.2), g('SG_LEVEL', '>', 34)] },
  { rule: 'startup.block_did_not_hold', leg: 'pwr_startup', at: 16, slip: [{ action: 'set_trip_block', trip_id: 'ir_high', blocked: true }], within_s: 180, ref: true, good: [g('IR_BLOCKED', '>', 0)] },
  { rule: 'raise.turbine_tripped', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'trip_turbine' }, { action: 'set_load_target', mwe: 0 }], follow_all: true, within_s: 60, good: [g('OUTPUT', '>', 7.5), g('IR_BLOCKED', '>', 0), g('PR_BLOCKED', '>', 0)] },
  /* the player reads the message for minutes before acting: time alone must not raise a doubt (critic round 2, H1) */
  { id: 'latch_after_5_min', rule: 'raise.turbine_tripped', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'trip_turbine' }, { action: 'set_load_target', mwe: 0 }], act_after_s: 300, follow_all: true, within_s: 60, good: [g('OUTPUT', '>', 7.5), g('IR_BLOCKED', '>', 0), g('PR_BLOCKED', '>', 0)] },
  { id: 'latch_after_10_min', rule: 'raise.turbine_tripped', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'trip_turbine' }], act_after_s: 600, follow_all: true, within_s: 60, good: [g('OUTPUT', '>', 7.5), g('IR_BLOCKED', '>', 0), g('PR_BLOCKED', '>', 0)] },
  { id: 'vacuum_back', rule: 'raise.turbine_tripped', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'inject_failure', failure_id: 'loss_of_condenser_vacuum' }], on_doubt: [{ wait_s: 60, slip: [{ action: 'set_load_target', mwe: 0 }, { action: 'clear_failure', failure_id: 'loss_of_condenser_vacuum' }] }, { wait_s: 1500, slip: [{ action: 'latch_turbine' }] }], within_s: 1800, ref: true, doubt: true, refused: 1, stand_min: 90, good: [g('OUTPUT', '>', 7.5), g('IR_BLOCKED', '>', 0), g('PR_BLOCKED', '>', 0)] },
  { rule: 'raise.blocks_released', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'trip_turbine' }, { action: 'set_load_target', mwe: 0 }, ROD(-12)], follow_all: true, within_s: 3600, idle_min: 5, good: [g('OUTPUT', '>', 7.5), g('IR_BLOCKED', '>', 0), g('PR_BLOCKED', '>', 0)] },
  { rule: 'raise.rate_too_fast', leg: 'pwr_raise_power', at: 3, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }], within_s: 60, good: [g('LOAD_RATE', '<', 2.05)] },
  { rule: 'raise.letdown_isolated', leg: 'pwr_raise_power', at: 3, slip: [{ action: 'set_letdown', open: false }], within_s: 60, good: [g('LETDOWN_SHUT', '<', 1)] },
  /* on the five-step card (2026-12-24) rods alone make the water this hot only in the climb: at step 5 the 103 % rod stop cut 25 steps to 3, and TAVG stayed under 579 */
  { rule: 'raise.water_too_hot', leg: 'pwr_raise_power', at: 3, row: 3, slip: [ROD(60)], within_s: 60, ref: true, good: [g('TAVG', '<', 588.5)] },
  { id: 'too_hot_low_boron', rule: 'raise.water_too_hot', leg: 'pwr_raise_power', at: 5, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 810 }], within_s: 130, ref: true, good: [g('TAVG', '<', 588.5)] },   /* 90 -> 130 (2026-12-24, five-step card with ticks that must stay true): the water crosses 588.5 °F slowly and the reading's noise restarts the 10 s hold. MEASURED 108 s seed 42, 84 s seed 123; no trip. The limit still bites: the rule's hold 10 -> 45 s spoke after 143 s, 90 after 188 */
  /* the player who stops after typing BORON 900, and the one who types 860 and forgets the LOAD row (2026-12-24). Row 1 -> 2 (2026-12-26): SLOW is step 2's first check now, and at row 1 no boron
   * had been typed. LOAD 90 is the number step 3 asks for */
  { rule: 'raise.load_late', leg: 'pwr_raise_power', at: 2, row: 2, slip: [], within_s: 150, ref: true, /* 120 -> 150 (#976, 2026-12-28): 97 s before, 123 now, on seed 123; 81 / 122 / 109 / 84 on 42 / 7 / 11 / 5 */ idle_min: 5, good: [g('LOAD_TYPED', '>', 89.5), g('LOAD_TYPED', '<', 90.5)] },
  { id: 'load_late_at_860', rule: 'raise.load_late', leg: 'pwr_raise_power', at: 3, row: 0, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }], within_s: 60, ref: true, idle_min: 5, good: [g('LOAD_TYPED', '>', 89.5), g('LOAD_TYPED', '<', 90.5)] },
  /* Load left at 90 in step 4 with the water warming (owner, 2026-12-27) */
  { rule: 'raise.load_late_100', leg: 'pwr_raise_power', at: 4, row: 1, slip: [{ action: 'rod_stop', group_id: 'control' }, ROD(10)], within_s: 300, ref: true, idle_min: 5, good: [g('LOAD_TYPED', '>', 99.5)] },
  { rule: 'raise.boron_too_high', leg: 'pwr_raise_power', at: 3, row: 1, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 930 }], within_s: 240 /* 180 until 2026-12-27: the rule asks for ΔREF below +7 as well since then, and with noise it crosses +7 more than once, so the 120 s hold starts again (seed 123: 185 s) */, ref: true, idle_min: 5, good: [g('BORON_TARGET', '<', 861)] },
  { rule: 'lower.rate_too_fast', leg: 'pwr_lower_power', at: 2, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }], within_s: 60, good: [g('LOAD_RATE', '<', 2.05)] },
  { id: 'rate_30_at_step_4', rule: 'lower.rate_too_fast', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }, { action: 'set_load_target', mwe: 45 }], within_s: 60, idle_min: 5, only: true, good: [g('LOAD_RATE', '<', 2.01)] },
  { id: 'rate_5', rule: 'lower.rate_too_fast', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_rate', mwe_per_min: 5 }, { action: 'set_load_target', mwe: 30 }], within_s: 60, idle_min: 5, good: [g('LOAD_RATE', '<', 2.05)] },   /* the rule for the low load went with the 5 (2026-12-28): one number for the leg */
  { rule: 'lower.dump_armed', leg: 'pwr_lower_power', at: 3, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }, { action: 'set_load_target', mwe: 50 }], after_slip: { wait_s: 60, slip: [{ action: 'set_load_rate', mwe_per_min: 2 }] }, ignore: ['lower.rate_too_fast'], within_s: 120, ref: true, good: [g('DUMP_ARMED', '<', 1), g('DUMP', '<', 1)] },
  { rule: 'lower.letdown_isolated', leg: 'pwr_lower_power', at: 3, slip: [{ action: 'set_letdown', open: false }], within_s: 60, good: [g('LETDOWN_SHUT', '<', 1)] },
  { rule: 'startup.load_too_high', leg: 'pwr_startup', at: 15, slip: [{ action: 'latch_turbine' }, { action: 'set_load_target', mwe: 100 }], within_s: 30, good: [g('LOAD_TYPED', '<', 12)] },
  { rule: 'lower.load_too_low', leg: 'pwr_lower_power', at: 2, slip: [{ action: 'set_load_target', mwe: 15 }], within_s: 60, good: [g('LOAD_TYPED', '>', 74), g('LOAD_TYPED', '<', 76)] },
  { rule: 'lower.load_too_low_3', leg: 'pwr_lower_power', at: 3, slip: [{ action: 'set_load_target', mwe: 15 }], within_s: 60, good: [g('LOAD_TYPED', '>', 49), g('LOAD_TYPED', '<', 51)] },
  { rule: 'lower.load_too_low_4', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_target', mwe: 15 }], within_s: 60, good: [g('LOAD_TYPED', '>', 29), g('LOAD_TYPED', '<', 31)] },
  { rule: 'lower.sg_pressure_high', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_target', mwe: 30 }, ROD(10)], within_s: 60, ref: true, good: [g('SG_PRESS', '<', 1035)] },
  { id: 'sg_pressure_step_5', rule: 'lower.sg_pressure_high', leg: 'pwr_lower_power', at: 5, slip: [{ action: 'set_load_target', mwe: 15 }, ROD(20)], within_s: 60, ref: true, good: [g('SG_PRESS', '<', 1035)] },
  { rule: 'lower.still_cooling', leg: 'pwr_lower_power', at: 5, row: 1, slip: [ROD(-25, 'fast')], within_s: 180, ref: true, idle_min: 10, good: [g('TAVG', '>', 547), g('RATE_F_HR', '>', -30)] },
  { id: 'still_cooling_40', rule: 'lower.still_cooling', leg: 'pwr_lower_power', at: 5, row: 1, slip: [ROD(-40, 'fast')], within_s: 180, ref: true, idle_min: 10, good: [g('TAVG', '>', 547), g('RATE_F_HR', '>', -30)] },
  /* a large overshoot shuts letdown by itself, and the level then climbs to the trip (critic round 2, M3) */
  { id: 'still_cooling_40_seed3', seed: 3, rule: 'lower.still_cooling', leg: 'pwr_lower_power', at: 5, row: 1, slip: [ROD(-40)], within_s: 180, ref: true, idle_min: 10, watch: [g('PZR_LEVEL', '<', 60)], good: [g('TAVG', '>', 547), g('LETDOWN_SHUT', '<', 1)] },
  { id: 'still_cooling_60', rule: 'lower.still_cooling', leg: 'pwr_lower_power', at: 5, row: 1, slip: [ROD(-60)], within_s: 180, ref: true, idle_min: 10, watch: [g('PZR_LEVEL', '<', 70)], good: [g('TAVG', '>', 547), g('LETDOWN_SHUT', '<', 1)] },
  { id: 'rods_all_out', rule: 'lower.still_cooling', leg: 'pwr_lower_power', at: 5, row: 1, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 1000 }], within_s: 900, idle_min: 5, no_finish: 'after a Rewind the routes player does not type LOAD again', good: [g('TAVG', '>', 535), g('ROD_POSITION', '<', 600)] },
  { rule: 'cooldown.cooling_before_boron', leg: 'pwr_cooldown', at: 1, slip: [{ action: 'set_steam_dump_setpoint', mpa: 0.8274 }], within_s: 60, good: [g('DUMP_SETPOINT', '>', 1015), g('TAVG', '>', 535)] },
  { rule: 'cooldown.heaters_against_spray', leg: 'pwr_cooldown', at: 8, slip: [{ action: 'set_heater', auto: true }], within_s: 120, good: [g('HEATER_ON', '<', 1)] },
  { id: 'after_a_scram', rule: 'cooldown.heaters_against_spray', leg: 'pwr_cooldown', at: 8, slip: [{ action: 'scram' }, { action: 'set_heater', auto: true }], within_s: 120, scram_ok: true, no_finish: 'the routes player ends a leg at a trip', good: [g('HEATER_ON', '<', 1)] },
  { rule: 'cooldown.blocks_released', leg: 'pwr_cooldown', at: 5, slip: [{ action: 'set_trip_block', trip_id: 'lo_press', blocked: false }], within_s: 30, ref: true, good: [g('COOLDOWN_BLOCKED', '>', 0)], full: true },
  { id: 'blocks_gone_pressure_up', rule: 'cooldown.blocks_released', leg: 'pwr_cooldown', at: 4, slip: [{ action: 'set_pressure_setpoint', mpa: 15.41 }], within_s: 30, ref: true, good: [g('COOLDOWN_BLOCKED', '>', 0), g('PRESSURE', '<', 1972)], full: true },   // the pressure goes back over 1972 psi, where BLOCK is refused
  { rule: 'cooldown.close_the_tanks', leg: 'pwr_cooldown', at: 7, slip: [], within_s: 60, ref: true, good: [g('ACC_OPEN', '<', 1)], full: true },
  { id: 'dawdle_step_6', rule: 'cooldown.close_the_tanks', leg: 'pwr_cooldown', at: 6, slip: [{ action: 'set_heater', power_pct: 0 }, SPRAY(50)], within_s: 60, ref: true, good: [g('ACC_OPEN', '<', 1)], full: true },
  { rule: 'cooldown.tanks_emptying', leg: 'pwr_cooldown', at: 7, slip: [], ignore: ['cooldown.close_the_tanks'], within_s: 60, ref: true, good: [g('ACC_OPEN', '<', 1)], full: true },
  { id: 'emptied_in_step_6', rule: 'cooldown.tanks_emptying', leg: 'pwr_cooldown', at: 6, slip: [{ action: 'set_heater', power_pct: 0 }, SPRAY(50)], ignore: ['cooldown.close_the_tanks'], within_s: 60, ref: true, full: true },
  { id: 'overspray_step_8', follow_on: true, rule: 'cooldown.spray_too_long', leg: 'pwr_cooldown', at: 8, slip: [{ action: 'set_letdown', open: false }, SPRAY(100)], within_s: 60, ref: true, good: [g('PZR_LEVEL', '<', 60), g('SUBCOOLING', '>', 40)] },
  { rule: 'cooldown.spray_off_step_8', leg: 'pwr_cooldown', at: 8, slip: [SPRAY(0)], within_s: 90, ref: true, good: [g('PRESSURE', '<', 430)] },
  { id: 'spray_off_step_9', rule: 'cooldown.spray_off_step_8', leg: 'pwr_cooldown', at: 9, slip: [SPRAY(0)], within_s: 180, ref: true, good: [g('PRESSURE', '<', 430)] },
  /* deaf_until: the rules hear nothing until the level is there. At 70 % SPRAY 50 still works; from 80 % it must not be asked for (critic round 2, L5) */
  { id: 'spray_off_level_70', rule: 'cooldown.spray_off_step_8', leg: 'pwr_cooldown', at: 8, slip: [{ action: 'set_letdown', open: false }, SPRAY(0)], deaf_until: g('PZR_LEVEL', '>', 70), within_s: 6000, idle_to: g('PZR_LEVEL', '>', 1), watch: [g('PZR_LEVEL', '<', 85)], good: [g('SPRAY', '>', 5)] },
  { id: 'spray_off_level_100', rule: null, leg: 'pwr_cooldown', at: 8, slip: [{ action: 'set_letdown', open: false }, SPRAY(0)], deaf_until: g('PZR_LEVEL', '>', 82), gauge: 180, no_finish: 'the pressurizer is full' },
  { rule: 'cooldown.spray_shut_early', leg: 'pwr_cooldown', at: 11, row: 0, slip: [SPRAY(0)], within_s: 60, ref: true, good: [g('PRESSURE', '<', 400), g('PRESSURE', '>', 335)] },
  { id: 'heater_on_step_11', rule: 'cooldown.heaters_against_spray', leg: 'pwr_cooldown', at: 11, row: 0, slip: [{ action: 'set_heater', auto: true }], within_s: 120, good: [g('HEATER_ON', '<', 1)] },
  { rule: 'cooldown.spray_left_on', leg: 'pwr_cooldown', at: 11, row: 1, slip: [], within_s: 60, ref: true, good: [g('PRESSURE', '>', 335), g('PRESSURE', '<', 440)] },
  { rule: 'cooldown.spray_too_long', follow_on: true, leg: 'pwr_cooldown', at: 9, slip: [], within_s: 60, ref: true, good: [g('SUBCOOLING', '>', 40)] },
  { rule: 'cooldown.too_fast', leg: 'pwr_cooldown', at: 11, row: 2, slip: [{ action: 'set_rhr_hx', pct: 40 }], within_s: 120, ref: true, good: [g('RATE_F_HR', '>', -100)] },
  { id: 'hx_100_step_9', follow_on: true, rule: 'cooldown.too_fast', leg: 'pwr_cooldown', at: 9, slip: [{ action: 'set_rhr', active: true }], within_s: 120, ref: true, good: [g('RATE_F_HR', '>', -100), g('HX_SPLIT', '<', 9)] },
  { rule: 'cooldown.too_slow', leg: 'pwr_cooldown', at: 11, row: 0, slip: [{ action: 'set_rhr_hx', pct: 2 }], within_s: 1200, ref: true, good: [g('RATE_F_HR', '>', -100), g('RATE_F_HR', '<', -35)] },
  /* the same for every other doubt: the player does nothing for a long time, then follows the advice */
  { id: 'late_tanks', rule: 'heatup.tanks_locked_out', leg: 'pwr_heatup', at: 10, slip: [{ action: 'close_accumulator_valve' }], act_after_s: 1500, within_s: 60, ref: true, good: [g('ACC_OPEN', '>', 0), g('PRESSURE', '>', 1500)], full: true },
  { id: 'late_feed', rule: 'startup.feed_too_late', leg: 'pwr_startup', at: 13, slip: [], act_after_s: 420, within_s: 90, ref: true, idle_to: g('SG_LEVEL', '>', 60), good: [g('SG_LEVEL', '>', 34)] },
  { id: 'late_dump', rule: 'lower.dump_armed', leg: 'pwr_lower_power', at: 3, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }, { action: 'set_load_target', mwe: 50 }], after_slip: { wait_s: 60, slip: [{ action: 'set_load_rate', mwe_per_min: 2 }] }, ignore: ['lower.rate_too_fast'], act_after_s: 2700, stand_min: 60, within_s: 120, ref: true, good: [g('DUMP_ARMED', '<', 1), g('DUMP', '<', 1)] },
  { id: 'late_sg_press', rule: 'lower.sg_pressure_high', leg: 'pwr_lower_power', at: 5, slip: [{ action: 'set_load_target', mwe: 15 }, ROD(20)], act_after_s: 600, within_s: 60, ref: true, good: [g('SG_PRESS', '<', 1035)] },
  { id: 'late_spray_off', follow_on: true, rule: 'cooldown.spray_too_long', leg: 'pwr_cooldown', at: 9, slip: [], act_after_s: 1800, stand_min: 90, within_s: 60, ref: true, good: [g('SPRAY_SET', '<', 1), g('PRESSURE', '>', 140)] },
  { id: 'late_too_fast', rule: 'cooldown.too_fast', leg: 'pwr_cooldown', at: 11, row: 2, slip: [{ action: 'set_rhr_hx', pct: 40 }], act_after_s: 2700, stand_min: 90, within_s: 120, ref: true, good: [g('RATE_F_HR', '>', -100)] },
  /* a failed gauge. `undo` repairs it at the end, and the walkthrough must then finish */
  { rule: 'raise.average_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('tavg', 'stuck', 310)], within_s: 120, gauge: 25, only: true, steer: 5, undo: 'tavg' },
  { id: 'tavg_stuck_full_power', rule: 'raise.average_gauge_wrong', leg: 'pwr_raise_power', at: 5, slip: [FAIL('tavg', 'stuck', 311.4)], within_s: 90, gauge: 60, only: true, undo: 'tavg' },   /* 309.6 -> 311.4 (2026-12-25): with the rods at SLOW step 5 opens with the water at 584.4 to 584.9 °F and it stays there, 4.9 under the old value. Spoke after 61.5 s on seeds 42 and 123, so within_s 200 -> 90: the rule's hold at 130 s is still caught. */   /* the limit still bites (2026-12-24): the rule's hold 60 -> 130 s spoke after 246 and 224 s, its 7 °F -> 9 never spoke; 120 -> 200 (2026-12-24): step 5 opens with the water at 583.5 °F, 5.8 under the stuck gauge; the rule needs 7. MEASURED 176 s seed 42, 154 s seed 123, and nothing wrong said before */
  { id: 'tavg_dead', rule: 'raise.average_gauge_wrong', leg: 'pwr_raise_power', at: 3, slip: [FAIL('tavg', 'dead')], within_s: 120, gauge: 30, only: true, undo: 'tavg' },
  { rule: 'lower.average_gauge_wrong', leg: 'pwr_lower_power', at: 3, row: 0, slip: [FAIL('tavg', 'dead')], within_s: 120, gauge: 30, only: true, undo: 'tavg' },
  { id: 'thot_stuck_low', rule: 'raise.loop_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('thot', 'stuck', 285)], within_s: 150, ref: true, gauge: 30, only: true, steer: 5, undo: 'thot' },   /* 120 -> 150 (2026-12-25, five-step card): the readings' noise restarts the 60 s hold. MEASURED 67 s seed 42, 132 s seed 123; the limit still bites: with the hold at 130 s it had not spoken after 180 on either */
  { id: 'tcold_stuck_high', rule: 'raise.loop_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('tcold', 'stuck', 299)], within_s: 120, ref: true, gauge: 30, only: true, steer: 5, undo: 'tcold' },   /* 295 -> 299 (2026-12-24): step 3 starts near 555 degF, where 295 degC is only 6 degF off the middle */
  { id: 'thot_drift', rule: 'raise.loop_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('thot', 'drift', -0.02)], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, undo: 'thot' },
  { id: 'tcold_drift', rule: 'raise.loop_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('tcold', 'drift', 0.02)], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, undo: 'tcold' },
  { id: 'tavg_drift_up', rule: 'raise.average_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('tavg', 'drift', 0.01)], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, steer_before: true, undo: 'tavg' },
  { id: 'tavg_drift_down', rule: 'raise.average_gauge_wrong', leg: 'pwr_raise_power', at: 3, row: 2, slip: [FAIL('tavg', 'drift', -0.01)], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, undo: 'tavg' },
  { id: 'low_tcold_stuck_high', rule: 'lower.loop_gauge_wrong', leg: 'pwr_lower_power', at: 4, row: 0, slip: [FAIL('tcold', 'stuck', 295)], within_s: 150, ref: true, gauge: 10, only: true, steer: 5, undo: 'tcold' },   /* gauge 30 -> 10 (2026-12-28): the rods end near 590 since the boron comes in stages, and xenon uses up what is left in half a plant-hour at 30 MW */
  { id: 'low_thot_stuck_low', rule: 'lower.loop_gauge_wrong', leg: 'pwr_lower_power', at: 4, row: 0, slip: [FAIL('thot', 'stuck', 275)], within_s: 150, ref: true, gauge: 10, only: true, steer: 5, undo: 'thot' },   /* gauge 30 -> 10 (2026-12-28): the rods end near 590 since the boron comes in stages, and xenon uses up what is left in half a plant-hour at 30 MW */
  { id: 'low_thot_drift', rule: 'lower.loop_gauge_wrong', leg: 'pwr_lower_power', at: 5, row: 1, slip: [FAIL('thot', 'drift', -0.02)], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, undo: 'thot' },
  { id: 'low_tcold_drift', rule: 'lower.loop_gauge_wrong', leg: 'pwr_lower_power', at: 5, row: 1, slip: [FAIL('tcold', 'drift', 0.02)], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, undo: 'tcold' },
  { id: 'low_tavg_drift_down', rule: 'lower.average_gauge_wrong', leg: 'pwr_lower_power', at: 5, row: 1, slip: [FAIL('tavg', 'drift', -0.01)], ignore: ['lower.still_cooling'], within_s: 120, ref: 'drift', gauge: 30, only: true, steer: 5, undo: 'tavg' },
  { id: 'low_tavg_drift_up', rule: 'lower.average_gauge_wrong', leg: 'pwr_lower_power', at: 5, row: 1, slip: [FAIL('tavg', 'drift', 0.01)], within_s: 120, ref: 'drift', gauge: 15, only: true, steer: 5, undo: 'tavg' },
  { id: 'sg_press_stuck', rule: 'lower.sg_pressure_high', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_target', mwe: 30 }, FAIL('steam_pressure', 'stuck', 7.17)], within_s: 60, gauge: 20, doubt: true, undo: 'steam_pressure' },
  { id: 'subcooling_dead', rule: null, leg: 'pwr_heatup', at: 10, slip: [FAIL('subcooling_margin', 'dead')], gauge: 30, undo: 'subcooling_margin' },
  { id: 'vacuum_lost', rule: 'raise.turbine_tripped', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'inject_failure', failure_id: 'loss_of_condenser_vacuum' }], within_s: 1800, ref: true, gauge: 60, doubt: true, refused: 1, no_finish: 'the turbine cannot run without vacuum' },
  { id: 'mode4_low_boron', rule: null, leg: 'pwr_heatup', at: 1, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 891 }], before_listening: true, gauge: 15 }
];
if (process.env.IR_EXTRA) CASES = CASES.concat(JSON.parse(process.env.IR_EXTRA));   // measurement cases, never the gate (use with --case)
CASES.forEach(function (c) { c.id = c.id || c.rule; });
/* the waiting player: at these presses ('<step>.<row>') this many plant-seconds and not 20 minutes, because the plant is moving and the card allows no long wait there.
 * Each was tried first with 20 and then 3 plant-minutes (2026-12-23): the messages that came were right, and the plant tripped or lost its tanks. */
var WAIT_S = 1200, WAIT_SHORT = {
  pwr_heatup: [[/^8\./, 0, 'the plant is warming and HEATER AUTO is due at 330 degF (case heatup.heater_not_auto)']],
  pwr_startup: [[/^(10\.done|11\.)/, 60, 'the reactor is critical and power is climbing'], [/^(12\.|13\.[12]$)/, 0, 'auxiliary feed cannot carry the power (case startup.feed_too_late), and at 13.2 AUTO is due (startup.feed_left_in_man)']],
  pwr_raise_power: [[/^(2\.(4|done)|[3-5]\.)/, 60, 'the dilution is running: power climbs by itself, and the card asks for taps a plant-minute apart']],
  pwr_lower_power: [[/^(1\.done|[2-5]\.)/, 180, 'the boration is running: the water cools by itself, and the card asks for a look once a plant-minute']],
  pwr_cooldown: [[/^([6-9]\.|10\.|11\.[1-3]$)/, 0, 'the spray is on: PRIMARY PRESSURE falls toward the tanks, toward boiling, and in step 11 further than the step asks (cases dawdle_step_6, cooldown.spray_too_long, cooldown.spray_left_on)']] };
var LEGS = ['pwr_heatup', 'pwr_startup', 'pwr_raise_power', 'pwr_lower_power', 'pwr_shutdown', 'pwr_cooldown'];
/* D: each breaks one rule (or the evaluator) and names the job that must then fail */
var BREAKS = [
  { id: 'nags', job: 'pwr_lower_power', why: 'the steam pressure limit set inside the normal range', f: function (R) { R('lower.sg_pressure_high').when[0].v = 900; } },
  { id: 'nags_level', job: 'pwr_startup', why: 'the steam generator limit set at the level a correct run has', f: function (R) { R('startup.feed_too_late').when[0].v = 37; } },
  { id: 'late', job: 'cooldown.spray_shut_early', why: 'the rule waits 30 plant-minutes', f: function (R) { R('cooldown.spray_shut_early').hold_s = 1800; } },
  { id: 'wrong_advice', job: 'heatup.boiling', why: 'the advice says OFF where it must say AUTO', f: function (R) { R('heatup.boiling').next[0].press = [{ action: 'set_heater', power_pct: 0 }]; } },
  { id: 'flow_graded', job: 'pwr_cooldown', why: 'the spray rule reads what flows: right after the pump stops nothing flows with MANUAL lit (#973)', f: function (R) { R('cooldown.spray_shut_early').when[0].r = 'SPRAY'; } },
  { id: 'heaters_by_flow', job: 'heater_on_step_11', why: 'the heater rule reads what flows, about 4 % on charging water (#973)', f: function (R) { R('cooldown.heaters_against_spray').when[1].r = 'SPRAY'; } },
  { id: 'waits_for_margin', job: 'late_spray_off', why: 'the message waits for a margin that only RHR brings back, and pauses the step that connects RHR', f: function (R) { R('cooldown.spray_too_long').clear.push(g('SUBCOOLING', '>', 42)); } },
  { id: 'slow_wrong_way', job: 'cooldown.too_slow', why: 'HX SPLIT is lowered and not raised', f: function (R) { R('cooldown.too_slow').next.forEach(function (n) { n.press[0].pct = 2; }); } },
  { id: 'valve_not_opened', job: 'heatup.tanks_locked_out', why: 'the valve is not opened', f: function (R) { R('heatup.tanks_locked_out').next[0].press = []; } },
  { id: 'valve_not_opened_again', job: 'heatup.tanks_shut_again', why: 'the same, later', f: function (R) { R('heatup.tanks_shut_again').next[0].press = []; } },
  { id: 'left_on_deaf', job: 'cooldown.spray_left_on', why: 'nobody says that the spray is still on', f: function (R) { R('cooldown.spray_left_on').when[1].v = 100; } },
  { id: 'old_steps', job: 'tavg_stuck_full_power', why: 'the gauge rule stops before the last step of Raise Power', f: function (R) { R('raise.average_gauge_wrong').steps = [1, 4]; } },
  { id: 'no_rewind', job: 'cooldown.tanks_emptying', why: 'the advice only closes the valve', f: function (R) { R('cooldown.tanks_emptying').next[1].press = [{ action: 'close_accumulator_valve' }]; } },
  { id: 'rewind_wrong_step', job: 'tanks_open_at_3', why: 'back to step 8 for a valve opened in step 3', f: function (R) { R('heatup.tanks_emptying').next[0].press[0].step = 8; } },
  { id: 'load_late_deaf', job: 'raise.load_late', why: 'nobody says that LOAD was forgotten: the water stays 15 degF too warm', f: function (R) { R('raise.load_late').steps = [99, 99]; } },
  { id: 'load_late_100_deaf', job: 'raise.load_late_100', why: 'Load stays at 90 and nobody says so', f: function (R) { R('raise.load_late_100').steps = [99, 99]; } },
  { id: 'load_late_860_deaf', job: 'load_late_at_860', why: 'the same with BORON 860 typed: the reactor trips', f: function (R) { R('raise.load_late').steps = [2, 2]; } },
  { id: 'boron_high_deaf', job: 'raise.boron_too_high', why: 'nobody says that the BORON number is wrong', f: function (R) { R('raise.boron_too_high').steps = [99, 99]; } },
  { id: 'dead_gauge', job: 'raise.letdown_isolated', why: 'the rule reads a gauge that does not exist', f: function (R) { R('raise.letdown_isolated').when[0].r = 'NO_SUCH'; } },
  /* critic round 1, M1: each of these passed the old test */
  { id: 'no_insert', job: 'startup.power_too_high_for_feed', why: 'the INSERT is missing', f: function (R) { R('startup.power_too_high_for_feed').next[0].press.pop(); } },
  { id: 'one_step', job: 'lower.still_cooling', why: 'the message goes away on the rate alone, as it did', f: function (R) { var r = R('lower.still_cooling'); r.clear = [g('RATE_F_HR', '>', -28)]; r.clear_hold_s = 0; } },
  { id: 'no_load', job: 'raise.turbine_tripped', why: 'the LOAD order is missing', f: function (R) { R('raise.turbine_tripped').next[1].press = []; } },
  { id: 'spray_back_on', job: 'cooldown.spray_too_long', why: 'the advice opens the spray', f: function (R) { R('cooldown.spray_too_long').next[0].press = [SPRAY(100)]; } },
  { id: 'feed_first', job: 'feed_late_then_40_rods', why: 'the feed rule outranks the power rule and never says INSERT (H1)', f: function (R) { R('startup.feed_too_late').priority = 75; R('startup.feed_too_late').next.shift(); R('startup.feed_not_enough').priority = 0; } },
  { id: 'no_doubt', job: 'sg_press_stuck', why: 'the advice never stops repeating (M5)', f: function (R) { delete R('lower.sg_pressure_high').doubt; } },
  /* critic round 2 */
  { id: 'doubt_by_time', job: 'latch_after_5_min', why: 'every doubt is raised by time alone (H1)', f: function () { RULES.forEach(function (r) { if (r.doubt) { r.doubt.any = [[]]; r.doubt.hold_s = 120; } }); } },
  { id: 'doubt_stays', job: 'vacuum_back', why: 'the doubt outlives its cause (H1)', f: function (R) { R('raise.turbine_tripped').doubt.any[0].pop(); } },
  { id: 'gauge_swapped', job: 'thot_stuck_low', why: 'the wrong gauge is trusted (M2)', f: function () { var f = E.READ.AVG_WORSE; E.READ.AVG_WORSE = function (s) { var v = f(s); return v == null ? null : -v; }; } },
  { id: 'gauge_swapped_avg', job: 'tavg_drift_up', why: 'the same with AVG COOLANT TEMPERATURE drifting', f: function () { var f = E.READ.AVG_WORSE; E.READ.AVG_WORSE = function (s) { var v = f(s); return v == null ? null : -v; }; } },
  { id: 'no_letdown', job: 'lower.letdown_isolated', why: 'nobody says that letdown is shut (M3)', f: function (R) { R('lower.letdown_isolated').when[0].v = 9; } },
  { id: 'no_early_power', job: 'trickle_40_rods_full_feed', why: 'nobody watches the power once the feed is on (L4)', f: function (R) { R('startup.power_too_high_early').when[0].v = 999; } },
  { id: 'no_level_limit', job: 'spray_off_level_100', why: 'spray is asked for with a full pressurizer (L5)', f: function (R) { R('cooldown.spray_off_step_8').when.pop(); } },
  { id: 'limit_too_low', job: 'spray_off_level_70', why: 'the level limit silences advice that still works', f: function (R) { R('cooldown.spray_off_step_8').when.slice(-1)[0].v = 60; } },
  /* critic round 3 */
  { id: 'slow_player', job: 'pwr_startup', wait: true, why: 'power 9.6 to 10 % in step 15 is called too high once the turbine has its load (H1)', f: function (R) { delete R('startup.power_too_high_early').row_unmet_at; } },
  /* the job was raise.turbine_tripped until 2026-12-27: with the 9 % atmospheric dump valve power dips less and an at-once LATCH keeps the blocks; after 5 minutes they release (7.1 %, seeds 7, 42, 123) */
  { id: 'blocks_unsaid', job: 'latch_after_5_min', seed: 123, why: 'nobody says that the two blocks have released: the reactor trips on the way up', f: function (R) { R('raise.blocks_released').steps = [99, 99]; } },
  { id: 'no_restore', job: 'startup.feed_isolated', why: 'AUTO without RESTORE (H2)', f: function (R) { R('startup.feed_isolated').next[0].press.shift(); } },
  { id: 'restore_and_type', job: 'startup.feed_isolated', why: 'RESTORE, then 100 gpm by hand: the level climbs to the isolation again', f: function (R) { R('startup.feed_isolated').next[0].press[1] = { action: 'set_feed_pump_speed', pct: 10 }; R('startup.feed_isolated').clear.pop(); R('startup.feed_left_in_man').when[0].v = 200; } },
  { id: 'withdraw_at_627', job: 'rods_all_out', why: 'WITHDRAW is asked for with the rods all the way out', f: function (R) { var r = R('lower.still_cooling'); r.next.pop(); r.next[0].done = []; } },
  { id: 'type_11', job: 'hx_100_step_9', why: 'step 9 says 11 where the card says 7 (M2)', f: function (R) { var r = R('cooldown.too_fast'); r.next.shift(); r.next = r.next.filter(function (n) { return !n.steps || n.steps[0] !== 11; }); r.next[0].steps = [9, 13]; } }
];

/* E: what a sentence orders, as commands. Each pattern is one order; every order word must be used up by a pattern. */
var SAYS = [
  [/Press SCRAM once to reset it/, { action: 'reset_rps' }],
  [/Reactor tab: press FAST, then click WITHDRAW under Shutdown rods once/, { action: 'rod_nudge', group_id: 'shutdown_rods', steps: 627, speed: 'fast' }],
  [/press OFF under Heaters/, { action: 'set_heater', power_pct: 0 }], [/press AUTO under Heaters/, { action: 'set_heater', auto: true }],
  [/press AUTO under Spray/, { action: 'set_spray', auto: true }], [/press OFF under Spray/, { action: 'set_spray', open: false }],
  [/[Tt]ype (\d+) in Spray by hand(?:, press Enter, then press MANUAL| and press Enter)/, function (m) { return SPRAY(+m[1]); }],
  [/Go back to the start of step (\{step\}|\d+)/, function (m) { return { action: 'rewind_to_step', step: isNaN(m[1]) ? m[1] : +m[1] }; }],
  [/open the accumulator valve(?: again| now)|press OPEN under Accumulator/i, { action: 'open_accumulator_valve' }], [/close the accumulator valve|press CLOSE under Accumulator/i, { action: 'close_accumulator_valve' }],
  [/Hold INSERT under Control rods until they read 0/, ROD(-627)],
  [/Press MED and hold INSERT until Control rods read (\d+)/, function (m) { return { action: 'rod_nudge', group_id: 'control', to: +m[1], speed: 'normal' }; }],
  [/type (\d+) in Boron target and press Enter/, function (m) { return { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: +m[1] }; }],
  [/Press BLOCK on the PR HIGH \(LOW SETPT\) row/, { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true }],
  [/Reactor tab: press TRIP BLOCKS, then BLOCK on the (SR|IR) HIGH FLUX row/i, function (m) { return { action: 'set_trip_block', trip_id: m[1].toLowerCase() + '_high', blocked: true }; }],
  [/Reactor tab: press TRIP BLOCKS, then BLOCK on the (PZR PRESS LO-LO|SI REACTOR TRIP) row/, function (m) { return { action: 'set_trip_block', trip_id: /^SI/.test(m[1]) ? 'si_trip' : 'lo_press', blocked: true }; }],
  [/type (\d+) in Pressure setting and press Enter/, function (m) { return { action: 'set_pressure_setpoint', mpa: +(m[1] / 145.038).toFixed(2) }; }],
  [/tap (INSERT|WITHDRAW) (\d+) times/i, function (m) { return ROD((m[1] === 'INSERT' ? -1 : 1) * m[2]); }],
  [/Type (\d+) in Feed by hand on the Secondary tab and press Enter/, function (m) { return { action: 'set_feed_pump_speed', pct: m[1] / 10 }; }],
  [/press RESTORE under Main feed/, { action: 'isolate_feedwater', active: false }], [/(?:, then AUTO|press AUTO under Main feed)/, { action: 'set_feed_coupled', active: true }],
  [/Turbine tab: press LATCH once/, { action: 'latch_turbine' }], [/Type (\d+) in Load and press Enter/, function (m) { return { action: 'set_load_target', mwe: +m[1] }; }],
  [/type (\d+) in Load rate and press Enter/, function (m) { return { action: 'set_load_rate', mwe_per_min: +m[1] }; }],
  [/press OPEN under Letdown/, { action: 'set_letdown', open: true }], [/when AUTO under Steam dump turns yellow, press AUTO/, { action: 'set_steam_dump', mode: 'auto' }],
  [/type 1020 in Dump setting and press Enter/, { action: 'set_steam_dump_setpoint', mpa: 7.0327 }],
  [/type (\d+) in Cooler flow and press Enter/, function (m) { return { action: 'set_rhr_hx', pct: +m[1] }; }],
  [/(raise|lower) Cooler flow by (\d+)/i, function (m) { return { action: 'set_rhr_hx', pct: { from: 'HX_SPLIT', add: (/raise/i.test(m[1]) ? 1 : -1) * m[2] } }; }]
];
var ORDER = /\b([Pp]ress|[Tt]ype|[Tt]ap|[Cc]lick|[Gg]o back|[Oo]pen the|[Cc]lose the|[Rr]aise HX|[Ll]ower HX|[Hh]old (?:INSERT|WITHDRAW))\b/;
function key(c) { var x = JSON.parse(JSON.stringify(c)); if (x.action === 'rod_nudge' && x.group_id === 'control') delete x.speed; return JSON.stringify(Object.keys(x).sort().map(function (k) { return [k, x[k]]; })); }
/* null when the sentence and the commands agree */
function sayVsPress(n) {
  var rest = n.say, got = [], hit = true;
  while (hit) { hit = false; SAYS.forEach(function (p) { var m = p[0].exec(rest); if (!m) return; hit = true; got.push(typeof p[1] === 'function' ? p[1](m) : p[1]); rest = rest.replace(m[0], ' '); }); }
  if (ORDER.test(rest)) return 'an order no pattern knows: "' + rest.trim().slice(0, 80) + '"';
  var a = got.map(key).sort().join(' '), b = (n.press || []).map(key).sort().join(' ');
  if (a !== b) return 'says ' + a + ' but presses ' + b;
  var w = /(?:(\d+)|\ba) plant-minutes?/i.exec(n.say), s = w ? (w[1] ? +w[1] : 1) * 60 : null;
  if (/repeat/i.test(n.say) !== !!n.every_s) return 'repeats in one and not in the other';
  return n.every_s && s !== n.every_s ? 'says wait ' + s + ' s, presses every ' + n.every_s + ' s' : null;
}

/* ============================ the tap: runs INSIDE run_walkthrough_routes' tick ============================ */
if (process.env.WR_TAP === __filename && require.main !== module) {
  var CASE = CASES.filter(function (c) { return c.id === process.env.IR_CASE; })[0] || null;
  var rep = { waits: [], skipped: [], waited_min: 0, said: [], spoke_s: null, cleared_min: null, back: 0, doubts: [], good: null, orders: 0, followed: [], stuck: null, tripped: false, before: null, end: null };
  var E, RULES, lastMsg = null, slipped = false, busy = false, lastOut = null;
  var boot = function () {
    require(path.join(ROOT, 'layers', 'instructor_rules.js')); require(path.join(ROOT, 'scenarios', 'pwr_instructor_rules.js'));
    E = globalThis.RD.InstructorRules; RULES = globalThis.RD.INSTRUCTOR_RULES;
    var R = function (id) { return RULES.filter(function (r) { return r.id === id; })[0]; };
    var b = BREAKS.filter(function (x) { return x.id === process.env.IR_BREAK; })[0]; if (b) b.f(R);
    if (CASE && CASE.ignore) RULES = RULES.filter(function (r) { return CASE.ignore.indexOf(r.id) < 0; });
    globalThis.RD.INSTRUCTOR_RULES = RULES;   // what the layer runs
    var f = E.step; E.step = function () { var o = f.apply(this, arguments); lastMsg = o.message; return o; };   // `press` and `every_s` of the message the layer got: it does not publish them
  };
  var ruleOf = function (id) { return RULES.filter(function (r) { return r.id === id; })[0]; };
  var look = function (s, svc, leg) {
    var c = svc.instructor && svc.instructor.checklist;
    if (!c || c.complete) return { m: null, step: 0, rows: [] };
    var ctx = { leg: leg, step: c.idx + 1, rows: (c.accsState || []).map(function (x) { return !!(x && x.met); }), t: s.metadata.sim_time };
    if (CASE && CASE.deaf_until && !rep.heard) { var dv = E.read(s, CASE.deaf_until.r); if (dv == null || !slipped || !(CASE.deaf_until.op === '<' ? dv < CASE.deaf_until.v : dv > CASE.deaf_until.v)) return { m: null, step: ctx.step, rows: ctx.rows }; rep.heard = true; }
    if (!svc.instructor.rulesOn) { svc.handleCommand({ action: 'set_instructor_rules', on: true }); return { m: null, step: ctx.step, rows: ctx.rows }; }   // they are first asked on the next tick
    var wn = svc.instructor._watchNotice(), up = wn && wn.rule && wn.state === 'broken' && lastMsg && lastMsg.id === wn.id, o = { message: up ? lastMsg : null };
    if (wn && !wn.rule && wn.state === 'broken' && (rep.wd = rep.wd || []).indexOf(wn.id) < 0) rep.wd.push(wn.id);
    if (o.message && o.message.doubt && rep.doubts.indexOf(o.message.id) < 0) rep.doubts.push(o.message.id);
    if (o.message && o.message.id !== lastOut && !rep.repaired) rep.said.push({ id: o.message.id, step: ctx.step, t: Math.round(ctx.t) });
    lastOut = o.message && o.message.id;
    return { m: o.message, step: ctx.step, rows: ctx.rows };
  };
  /* W: nobody touches anything for WAIT_S before each press and each Continue, then the routes player makes it. `due` names the press that is next. */
  var due = function (svc) { var c = svc.instructor && svc.instructor.checklist; if (!c || c.complete) return null;
    var a = c.accsState || [], i = 0; while (i < a.length && a[i] && a[i].met) i++; return (c.idx + 1) + '.' + (i < a.length ? i + 1 : 'done'); };
  var snapOf = function (s) { var o2 = {}; ['TAVG', 'LOOP_AVG', 'PRESSURE', 'SUBCOOLING', 'MARGIN_2', 'PZR_LEVEL', 'SG_LEVEL', 'POWER', 'STARTUP_RATE', 'SOURCE_RANGE', 'INTER_RANGE', 'RATE_F_HR', 'LOAD', 'SG_PRESS', 'SPRAY', 'ROD_POSITION', 'HX_SPLIT', 'BORON_TARGET'].forEach(function (k) { var v = E.read(s, k); if (v != null) o2[k] = +v.toPrecision(4); }); return o2; };
  var linger = function (s, svc, leg) {
    var k = due(svc), nul = 0, sp = svc.timeAcceleration; if (!k || rep.waits.indexOf(k) >= 0) return s;
    var sh = (WAIT_SHORT[leg] || []).filter(function (x) { return x[0].test(k); })[0], lim = sh ? sh[1] : WAIT_S; if (sh) rep.skipped.push(k); if (!lim) { rep.waits.push(k); return s; }
    rep.waits.push(k); busy = true; svc.handleCommand({ action: 'set_speed', value: /heatup|cooldown|shutdown/.test(leg) || (leg === 'pwr_startup' && parseInt(k, 10) < 10) ? 600 : 60 });
    var t0 = s.metadata.sim_time, was = rep.said.length;
    while (s.metadata.sim_time - t0 < lim) {
      var r = svc.tick(); if (!r) { if (++nul > 20) break; continue; } s = r; look(s, svc, leg);
      if (s.rps_state && s.rps_state.scrammed && leg !== 'pwr_shutdown' && leg !== 'pwr_cooldown') { rep.tripped = String(s.rps_state.last_trip_reason || true); rep.at = k; process.exit(0); }
      if (!due(svc)) break;
    }
    rep.waited_min += (s.metadata.sim_time - t0) / 60;
    for (var i = was; i < rep.said.length; i++) rep.said[i].waiting = k;
    if (process.env.IR_TRACE) (rep.trace = rep.trace || []).push([k, rep.said.slice(was).map(function (x) { return x.id; }).join(' ') || '-', snapOf(s)]);
    svc.handleCommand({ action: 'set_speed', value: sp }); busy = false; return s;
  };
  var riding = false, stepSeen = 0;
  module.exports = function (s, svc, leg) {
    if (busy) return s;
    if (!E) boot();
    if (process.env.IR_TRACE && slipped && s.metadata.sim_time - (rep.tr2 || 0) >= +process.env.IR_TRACE) { rep.tr2 = s.metadata.sim_time; (rep.trace = rep.trace || []).push(['after ' + due(svc) + ' ' + Math.round(rep.tr2 / 60), lastOut, snapOf(s)]); }
    if (CASE && CASE.before_listening && !slipped) { CASE.slip.forEach(function (c) { svc.handleCommand(c); }); }
    var o = look(s, svc, leg);
    if (!CASE && process.env.IR_BREAK && rep.said.length) { rep.cut = true; process.exit(0); }   // it spoke: the break is noticed
    if (!CASE) return process.env.IR_WAIT ? linger(s, svc, leg) : s;
    var hit = function () { return o.step === CASE.at && !(CASE.row != null && !o.rows[CASE.row]) && !(CASE.cond && !(E.read(s, CASE.cond.r) > CASE.cond.v)); };
    /* away: the slip is made, and the player goes on with the walkthrough without noticing until the rule speaks (or presses "Leave it" until a step) */
    if (CASE.away && !slipped && hit()) { slipped = true; riding = true; CASE.slip.forEach(function (c) { svc.handleCommand(c); }); rep.t_slip = s.metadata.sim_time; return s; }
    if (riding) {
      if (CASE.leave_until && o.m && o.step < CASE.leave_until) { svc.handleCommand({ action: 'instructor_leave', id: o.m.id }); rep.left = (rep.left || 0) + 1; return s; }
      if (!(o.m && o.m.id === CASE.rule)) return s;
      riding = false; rep.step_spoke = o.step;
    } else if (slipped && CASE.follow_on && o.m) {   // the routes player finishes the leg, and still does what the Instructor says
      var fk = o.m.id + '/' + o.m.next_index; if (fk !== module.exports.k) { module.exports.k = fk; o.m.press.forEach(function (c) { svc.handleCommand(c); }); }
      return s;
    } else if (slipped || !hit()) return s;
    var was = slipped; slipped = true; busy = true;
    var clock = Date.now(), cpu0 = process.uptime();
    var wait2 = (CASE.on_doubt || []).slice(), doubtAt = null;
    var speed = svc.timeAcceleration, t0, refAt = null, followFrom = null, key = null, pressedAt = null, nPressed = 0, second = CASE.after_slip, n = 0, ring = [], quietAt = null;
    var snap = function () { return snapOf(s); };
    var rule = CASE.rule ? ruleOf(CASE.rule) : null, name = CASE.id;
    var send = function (c) { var x = JSON.parse(JSON.stringify(c));
      if (x.to != null) { x.steps = x.to - E.read(s, 'ROD_POSITION'); delete x.to; }
      if (x.pct && x.pct.from) x.pct = Math.max(0, Math.min(100, Math.round(E.read(s, x.pct.from)) + x.pct.add));
      var no = null; try { var a = svc.handleCommand(x); if (a && /^(refused|blocked|error)$/.test(a.type)) no = a.message || a.code || a.type; } catch (e) { no = e.message || e; }
      if (no) rep.refused = (rep.refused || 0) + 1;
      if (no) rep.followed.push('REFUSED ' + x.action + ': ' + String(no).slice(0, 80)); };
    var full = function () { var a = s.true_state.accumulator_volume_pct; return a == null || a >= 99.5; };   // the test's yardstick only
    var pace = 10; svc.handleCommand({ action: 'set_speed', value: pace });
    t0 = s.metadata.sim_time; if (!was) CASE.slip.forEach(send); rep.followed = []; var tr = -1e9;   // a refused slip is part of the mistake
    while (n++ < 90000) {
      if (svc.timeAcceleration < pace) svc.handleCommand({ action: 'set_speed', value: pace });   // a pausing message brings the clock to 1x: the test turns it up again
      var r = svc.tick(); if (r) s = r; else { if (!svc.running) svc.running = true; continue; }
      var t = s.metadata.sim_time;
      if (t < t0) t0 = t;   // a Rewind
      if (s.rps_state && s.rps_state.scrammed && CASE.rule !== 'heatup.scram_latched' && !CASE.scram_ok) { rep.tripped = String(s.rps_state.last_trip_reason || true); rep.trip_min = +((t - t0) / 60).toFixed(1); break; }
      (CASE.watch || []).forEach(function (p) { var v = E.read(s, p.r); if (v != null && (p.op === '<' ? v >= p.v : v <= p.v) && !rep.watch) rep.watch = p.r + ' ' + (+v.toPrecision(4)) + ' after ' + ((t - t0) / 60).toFixed(1) + ' min, wanted ' + p.op + ' ' + p.v; });
      if (second && (second.when ? E.read(s, second.when.r) > second.when.v : t - t0 >= second.wait_s)) { second.slip.forEach(send); second = null; quietAt = null; }
      o = look(s, svc, leg);
      if (process.env.IR_TRACE && t - tr >= +process.env.IR_TRACE) { tr = t; (rep.trace = rep.trace || []).push([+((t - t0) / 60).toFixed(1), o.m && o.m.id + '/' + o.m.next_index, snap()]); }
      if (CASE.ref === 'drift') {   // degC/s on one of the two loop gauges moves their middle half as far as on the average gauge
        if (refAt == null && Math.abs(CASE.slip[0].value) * (CASE.slip[0].instrument_id === 'tavg' ? 1.8 : 0.9) * (t - t0) >= rule.when[0].v) refAt = t;
      } else if (CASE.ref === 'level_flat') {   // the plant's own level, the test's yardstick only: moved under 0.8 points in 180 s
        var lv = s.true_state.sg_level_pct; ring.push([t, lv]); while (ring.length > 2 && t - ring[1][0] >= 180) ring.shift();
        if (refAt == null && t - ring[0][0] >= 180 && Math.abs(lv - ring[0][1]) < 0.8) refAt = t;
      } else if (rule && refAt == null && rule.when.every(function (p) { var v = p.r ? E.read(s, p.r) : null; return p.op === 'refused' || p.op === 'flat' || p.op === 'rose' || p.op === 'fell' || (v != null && (p.op === '<' ? v < p.v : v > p.v)); })) refAt = t;
      /* steer: the player keeps AVG COOLANT TEMPERATURE at the program (547 degF + LOAD / 3) with the gauge the MESSAGE names, one tap a degree, 8 at most, each plant-minute.
       * It goes on by the last gauge named while no message stands, as the step's own lines ask (2026-12-23: with ten steps, row 1 of step 6 finds the water on its way from 552 to
       * 588 degF, and a player who stopped there met raise.water_too_hot, rightly). steer_before: it starts at the slip, by AVG COOLANT TEMPERATURE, as the card says. */
      if (CASE.steer && (o.m || rep.by || CASE.steer_before) && t - (rep.steered || followFrom || t0) >= 60) { rep.steered = t; var by = o.m && /^(?:Go by|Use) (Coolant temp|the value halfway between Hot leg)/.exec(o.m.next); if (by) rep.by = by[1]; else if (!rep.by && CASE.steer_before) rep.by = 'Coolant temp';
        if (!rep.by) rep.followed.push('no gauge named: ' + o.m.next.slice(0, 60)); else { var off = 547 + E.read(s, 'LOAD') / 3 - E.read(s, rep.by === 'Coolant temp' ? 'TAVG' : 'LOOP_AVG'); if (Math.abs(off) > 1) send(ROD(Math.max(-8, Math.min(8, Math.round(off))))); } }
      if (rule && rep.spoke_s == null) {
        if (o.m && o.m.id === CASE.rule) { rep.spoke_s = +(t - (CASE.ref && refAt != null ? refAt : t0)).toFixed(1); rep.from_slip_min = +((t - (rep.t_slip || t0)) / 60).toFixed(1); rep.before = snap(); followFrom = t; rep.cleared_min = null; }
        else if ((!CASE.ref || refAt != null) && t - (CASE.ref ? refAt : t0) > CASE.within_s + 60) { rep.stuck = 'never spoke in ' + (CASE.within_s + 60) + ' s'; break; }
        else if (t - t0 > 6 * 3600) { rep.stuck = 'never spoke in 6 plant-hours'; break; }
        else { if (t - t0 > 1200) pace = 60; if (!((CASE.gauge || CASE.follow_all) && o.m)) continue; }
      }
      if (followFrom == null) followFrom = t;
      if (t < followFrom) followFrom = t;
      if (CASE.gauge && t - t0 >= CASE.gauge * 60) { rep.cleared_min = 'gauge'; rep.end = snap(); rep.repaired = true; if (CASE.undo) { svc.handleCommand({ action: 'clear_instrument_failure', instrument_id: CASE.undo }); } break; }
      if (CASE.steer) rep.true_end = +(s.true_state.tavg_c * 1.8 + 32 - 547 - s.control_state.load_target_mwe / 3).toFixed(1);
      if (!o.m || (o.m.id !== CASE.rule && !o.m.press.length)) {   // nobody touches anything
        if (rep.cleared_min == null) rep.cleared_min = +((t - followFrom) / 60).toFixed(1);
        if (quietAt == null) quietAt = t;
        if (!CASE.gauge && !second && (t - quietAt >= (CASE.idle_min || 15) * 60 || (CASE.idle_to && E.read(s, CASE.idle_to.r) > CASE.idle_to.v))) {
          var miss = (CASE.good || []).filter(function (p) { var v = E.read(s, p.r); return !(p.op === '<' ? v < p.v : v > p.v); }).map(function (p) { return p.r + ' ' + (+E.read(s, p.r).toPrecision(4)) + ', wanted ' + p.op + ' ' + p.v; });
          if (CASE.full && !full()) miss.push('the tanks are not full');
          rep.good = miss.length ? miss.join(', ') : true; break;
        }
        continue;
      }
      if (quietAt != null) { quietAt = null; key = null; if (o.m.id === CASE.rule) rep.back++; }
      if (rep.back) { rep.stuck = 'it came back'; break; }   // failed already
      if (rep.cleared_min == null && t - followFrom > ((CASE.stand_min || 45) + 1) * 60 && !CASE.gauge && !process.env.IR_CONTROL) { rep.stuck = 'message still up after ' + ((CASE.stand_min || 45) + 1) + ' min of following it'; break; }
      if (t - followFrom > 8 * 3600) { rep.stuck = 'message still up after 8 plant-hours of following it'; break; }
      if (CASE.trip_notice && o.m.id === CASE.rule && !!s.instructor.checklist.trip_notice !== !!o.m.doubt) rep.notice = o.m.doubt ? 'the trip notice, which offers Rewind, is hidden while the reset is refused' : 'the trip notice stands beside the message';
      if (o.m.doubt && doubtAt == null) doubtAt = t;
      if (doubtAt != null && wait2.length && t - doubtAt >= wait2[0].wait_s) { wait2.shift().slip.forEach(send); }
      if (process.env.IR_CONTROL || o.m.doubt || (CASE.act_after_s && t - followFrom < CASE.act_after_s)) { key = null; continue; }
      var k2 = o.m.id + '/' + o.m.next_index;
      if (k2 !== key) { key = k2; pressedAt = t + o.m.wait_s - (o.m.every_s || 0); nPressed = 0; rep.followed.push(k2 + ' ' + o.m.next.slice(0, 50)); }
      if (o.m.every_s ? t - pressedAt >= o.m.every_s && o.m.again : !nPressed) { pressedAt = t; nPressed++; if (o.m.press.length) rep.orders++; o.m.press.forEach(send); }
    }
    if (rep.cleared_min == null && !rep.stuck && !rep.tripped) rep.stuck = 'ran out of ticks';
    rep.end = rep.end || snap(); if (rep.good !== true) rep.end = snap();
    svc.handleCommand({ action: 'set_speed', value: speed }); busy = false;
    rep.wall = [+cpu0.toFixed(1), +((Date.now() - clock) / 1000).toFixed(1), +((s.metadata.sim_time - t0) / 60).toFixed(0)];
    if (!process.env.IR_CONTROL && verdict(CASE, { result: { kind: 'complete' } }, rep).length) { rep.cut = true; process.exit(0); }   // already failed: the rest of the leg cannot change that
    if (CASE.no_finish || rep.tripped || rep.stuck) process.exit(0);   // nothing more to learn from the rest of the leg
    return s;
  };
  process.on('exit', function () { rep.total_s = +process.uptime().toFixed(1); require('fs').writeSync(1, '\nIRREPORT ' + JSON.stringify(rep) + '\n'); });
  return;
}

/* ============================ the parent ============================ */
var args = process.argv.slice(2), opt = function (n) { var a = args.filter(function (x) { return x.indexOf('--' + n + '=') === 0; })[0]; return a ? a.slice(n.length + 3) : null; };
var SEEDS = [42, 123], NPARTS = 16, PART = (globalThis.__IR_PART | 0) % NPARTS, ALL = args.indexOf('--all') >= 0;
var pass = 0, fail = 0, only = opt('case');
function check(name, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  [' + note + ']' : '')); }

function unit() {
  console.log('A. The evaluator');
  require(path.join(ROOT, 'layers', 'instructor_rules.js')); require(path.join(ROOT, 'scenarios', 'pwr_instructor_rules.js'));
  var E = globalThis.RD.InstructorRules, RULES = globalThis.RD.INSTRUCTOR_RULES;
  function S(o) { var x = { instruments: o || {}, control_state: {}, rps_state: {} }; Object.defineProperty(x, 'true_state', { get: function () { throw new Error('true_state read'); } }); return x; }
  function mk(id, pr, v) { return { id: id, leg: 'L', steps: [1, 1], hold_s: 10, priority: pr, quiet_s: 100, when: [{ r: 'POWER', op: '>', v: v }], clear: [{ r: 'POWER', op: '<', v: v - 5 }], clear_hold_s: 5, say: { learning: id }, why: {}, next: [{ say: 'x', done: [] }] }; }
  function run(rs, seq, hook) { var st = null, out = []; seq.forEach(function (q) { var o = E.step(rs, st, S({ power_range: q[1] }), { leg: 'L', step: q[2] || 1, t: q[0] }); st = o.state; if (hook) st = hook(st, q[0]) || st; out.push(o.message && o.message.id); }); return out.join(','); }
  var a = [mk('a', 1, 50)], two = [mk('a', 1, 50), mk('b', 2, 80)];
  check('speaks only after the hold time', run(a, [[0, 60], [9, 60], [10, 60]]) === ',,a');
  check('a dip restarts the hold', run(a, [[0, 60], [8, 40], [9, 60], [18, 60], [19, 60]]) === ',,,,a');
  check('stays up inside the margin, goes past it after its own hold', run(a, [[0, 60], [10, 60], [11, 47], [30, 47], [31, 44], [35, 44], [36, 44]]) === ',a,a,a,a,a,');
  check('the higher priority speaks when two are true', run(two, [[0, 60], [10, 60], [11, 90], [21, 90]]) === ',a,a,b');
  check('"Leave it" is quiet for quiet_s, then speaks if still true', run(a, [[0, 60], [10, 60], [50, 60], [109, 60], [110, 60]], function (st, t) { return t === 10 ? E.leave(a, st, 'a', { t: t, step: 1 }) : null; }) === ',a,,,a');
  var lt = mk('l', 1, 50); lt.steps = [1, 9]; lt.quiet_s = undefined; lt.quiet_until_step = 7;
  check('"Leave it" on a state nothing later can cure is quiet until the step that checks it', run([lt], [[0, 60, 2], [10, 60, 2], [20, 60, 3], [30, 60, 6], [40, 60, 7]], function (st, t) { return t === 10 ? E.leave([lt], st, 'l', { t: t, step: 2 }) : null; }) === ',l,,,l');
  check('a Rewind forgets what came after', run(a, [[0, 60], [10, 60], [5, 60]]) === ',a,');
  check('outside its steps it is silent', run(a, [[0, 60, 2], [10, 60, 2], [20, 60, 2]]) === ',,');
  check('a blank gauge never raises a message', run(a, [[0, null], [10, undefined], [30, NaN]]) === ',,');
  var before = JSON.stringify(E.fresh()), st0 = E.fresh(); E.step(a, st0, S({ power_range: 60 }), { leg: 'L', step: 1, t: 0 });
  check('pure: the state handed in is not changed', JSON.stringify(st0) === before);
  var threw = null; Object.keys(E.READ).forEach(function (k) { try { E.read(S(), k); } catch (e) { threw = k; } });
  /* ONE INSTRUCTION AT A TIME (reviewer, 2026-12-27: Cooldown 11's card said "raise Cooler flow by 12" and the message "by 3"): in step 11, whatever Cooldown rate and Cooler flow read, the message says the number the card's lit line says */
  if (!globalThis.RD.MANUAL_PROCEDURES) require(path.join(ROOT, 'ui', 'manual_procedures.js'));
  var c11 = globalThis.RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_cooldown'; })[0].steps[10], num = function (t) { var m = /(raise|lower) Cooler flow by (\d+)|[Tt]ype (\d+) in/i.exec(t); return m ? m[3] || m[1].toLowerCase() + m[2] : ''; };
  function twoSay(list) { var bad = [], n = 0; ['cooldown.too_slow', 'cooldown.too_fast'].forEach(function (id) { var r = list.filter(function (x) { return x.id === id; })[0]; [-140, -105, -99, -39, -30, -12, -9, 0, 5].forEach(function (f) { [2, 11, 23, 29, 40].forEach(function (hx) {
    var s = { instruments: { tavg_rate: f / 1.8, tavg: 150, rhr_valve_open: 1 }, control_state: { rhr_hx_fraction: hx / 100 }, rps_state: {} }, st = null, o; for (var t = 0; t <= 1000; t += 50) { o = E.step([r], st, s, { leg: 'pwr_cooldown', step: 11, rows: [true, true, true], t: t }); st = o.state; }
    if (!o.message) return; n++; var lit = c11.do.filter(function (d) { return d.when && [].concat(d.when).every(function (q) { var v = q.p === 'rhr_hx_fraction' ? hx / 100 : f / 1.8; return q.op === '<' ? v < q.v : v > q.v; }); })[0]; if (!lit || num(lit.line || lit.t) !== num(o.message.next)) bad.push(f + ' °F/hr at ' + hx + ' %: card ' + (lit && num(lit.line || lit.t)) + ', message ' + num(o.message.next)); }); }); }); return { bad: bad, n: n }; }
  /* and in the same range: "below −90" on the card stood beside "below −92" (gauntlet, 1.12.0-rc5; the check above compares only the change, and starts afresh at each reading, so between −90 and −92 it asked nothing) */
  function sameRange(list) { var bad = [], n = 0, cond = function (x) { var m = /If Cooldown rate (?:still )?reads (.*?)(?: \(|, (?:raise|lower))/.exec(x); return m && m[1]; };
    ['cooldown.too_slow', 'cooldown.too_fast'].forEach(function (id) { list.filter(function (x) { return x.id === id; })[0].next.forEach(function (q) { var a = q.again && q.again[0]; if (!a) return; n++;
      var c = c11.do.filter(function (d) { return d.when && num(d.t) === num(q.say); })[0], w = c && [].concat(c.when)[0], cc = c && cond(c.t), qq = cond(q.say);
      if (!c || cc.replace(' °F/hr', '') !== qq.replace(' °F/hr', '') || Math.abs(a.v - w.v * 1.8) > 0.05) bad.push(id + ': card ' + cc + ' (' + (w && (w.v * 1.8).toFixed(1)) + '), message ' + qq + ' (' + a.v + ')'); }); }); return { bad: bad, n: n }; }
  var ts = twoSay(RULES), sr = sameRange(RULES); check('Cooldown 11: ...and name the same Cooldown rate, in words and in what they check', !sr.bad.length && sr.n === 4, sr.n + ' orders ' + sr.bad.join('; '));
  var o92 = JSON.parse(JSON.stringify(RULES).replace(/below −90 °F\/hr/g, 'below −92 °F/hr').replace(/"v":-90\.5/g, '"v":-92')); check('   red when broken: the message says −92 again', sameRange(o92).bad.length === 2, sameRange(o92).bad[0]);
  var old = JSON.parse(JSON.stringify(RULES)); check('Cooldown 11: the message and the card ask for the same change of Cooler flow', !ts.bad.length && ts.n === 45, ts.n + ' cases ' + ts.bad.slice(0, 3).join('; '));
  var wt = function (rs) { var r = rs.filter(function (x) { return x.id === 'cooldown.too_slow'; }), st = null, o = [], s = { instruments: { tavg_rate: -20 / 1.8, tavg: 150 }, control_state: { rhr_hx_fraction: 0.23 }, rps_state: {} };
    for (var t = 0; t <= 2600; t += 50) { var m = E.step(r, st, s, { leg: 'pwr_cooldown', step: 11, rows: [true], t: t, wait: t > 1000 && t <= 1600 }); st = m.state; if (t === 950 || t === 1100 || t === 1700 || t === 2600) o.push(m.message ? 1 : 0); } return o.join(''); };
  check('Cooldown 11: no message while the card counts the wait after a change, and again when it is over and nothing helped', wt(RULES) === '1001', wt(RULES));
  delete old.filter(function (r) { return r.id === 'cooldown.too_slow'; })[0].not_in_wait; check('   red when broken: it speaks into the wait', wt(old) !== '1001', wt(old));
  old.filter(function (r) { return r.id === 'cooldown.too_slow'; })[0].next.shift(); check('   red when broken: the message says 3 at once', twoSay(old).bad.length > 0, twoSay(old).bad[0]);
  check('no reading touches the true plant state', threw === null, Object.keys(E.READ).length + ' readings');
  var bad = []; RULES.forEach(function (r) { r.when.filter(function (p) { return p.op !== 'refused'; }).concat(r.clear, r.unless || [], [].concat.apply([], (r.doubt || { any: [] }).any), [].concat.apply([], r.next.map(function (n) { return n.again || []; }))).concat([].concat.apply([], r.next.map(function (n) { return n.done; }))).forEach(function (p) { if (p.op !== 'refused' && !E.READ[p.r]) bad.push(r.id + ':' + p.r); }); });
  check('every rule reads only known readings', bad.length === 0, bad.join(' '));
  var trip = { id: 'c', leg: 'L', steps: [1, 1], hold_s: 0, priority: 1, after_trip: true, when: [{ r: 'POWER', op: '>', v: 1 }], clear: [], say: {}, why: {}, next: [{ say: 'x', done: [] }] };
  var st1 = E.step([mk('a', 5, 50), trip], null, S({ power_range: 60, rps_scrammed: 1 }), { leg: 'L', step: 1, t: 0 }).state;
  var o1 = E.step([mk('a', 5, 50), trip], st1, S({ power_range: 60, rps_scrammed: 1 }), { leg: 'L', step: 1, t: 60 });
  check('after a trip only an after_trip rule speaks', o1.message && o1.message.id === 'c' && !o1.state.rules.a);
  var nx = function (r, seq) { var st = null, out = []; seq.forEach(function (q) { var o = E.step([r], st, S({ power_range: 60, turbine_tripped: q[1], mfw_isolated: q[2] || 0 }), { leg: 'L', step: 1, t: q[0] }); st = o.state; out.push(o.message ? o.message.next : '-'); }); return out.join(','); };
  var rd = mk('r', 1, 50); rd.next = [{ say: 'latch', redo: true, done: [{ r: 'TURBINE_TRIP', op: '<', v: 1 }] }, { say: 'load', done: [] }];
  check('a turbine that trips again while the message says LOAD brings LATCH back', nx(rd, [[0, 1], [10, 1], [11, 0], [12, 1], [13, 0]]) === '-,latch,load,latch,load', nx(rd, [[0, 1], [10, 1], [11, 0], [12, 1], [13, 0]]));
  rd.unless = [{ r: 'FEED_ISOLATED', op: '>', v: 0 }];
  check('`unless` takes a standing message down, and it starts anew afterwards', nx(rd, [[0, 1], [10, 1], [11, 1, 1], [12, 1], [21, 1], [22, 1]]) === '-,latch,-,-,-,latch', nx(rd, [[0, 1], [10, 1], [11, 1, 1], [12, 1], [21, 1], [22, 1]]));
  var tw = RULES.filter(function (r) { return r.next.some(function (n) { return /LATCH/.test(n.say) && !n.redo; }); });
  check('every LATCH order can come back', tw.length === 0);
  var fl = mk('f', 1, 0); fl.when = [{ r: 'POWER', op: '<', v: 50 }, { r: 'POWER', op: 'fell', v: 5 }];
  check('a value the plant started with is not a mistake; the same value typed later is', run([fl], [[0, 40], [30, 40], [60, 40]]) === ',,' && run([fl], [[0, 60], [30, 40], [60, 40]]) === ',,f');
  var lr = mk('q', 1, 0), lo = null, la = []; lr.hold_s = 0; lr.steps = [2, 2]; lr.when = [{ op: 'refused', action: 'x' }];
  [[0, 1, 0], [5, 2, 0], [9, 2, 0], [12, 2, 11]].forEach(function (x) { var o = E.step([lr], lo, S({ power_range: 1 }), { leg: 'L', step: x[1], t: x[0], refused: { x: x[2] } }); lo = o.state; la.push(o.message ? 'q' : '-'); });
  check('a refusal starts a rule only if it came while the rule was listening', la.join('') === '---q', la.join(''));
  var db = mk('d', 9, 50); db.doubt = { any: [[{ r: 'POWER', op: 'stuck', v: 1 }]], say: { learning: 'no' }, why: {}, next: 'stop' };
  var dm = null; run([db, mk('z', 1, 55)], [[0, 60], [10, 60], [35, 60], [160, 60]], function (q) { dm = q; });
  check('an unanswered order gives way: the doubted rule yields to any other', dm.rules.d.doubt === true && run([db, mk('z', 1, 55)], [[0, 60], [10, 60], [35, 60], [160, 60]]) === ',d,d,z');
  var dseq = [[0, 60], [10, 60], [35, 60], [160, 60], [165, 70], [190, 70], [196, 70]], dd = []; run([db], dseq, function (q) { dd.push(!!q.rules.d.doubt); });
  check('a doubt goes when the gauge answers after all', dd.join() === 'false,false,false,true,true,true,false', dd.join());
  var rf = mk('r', 1, 50), rt = null, rs = []; rf.doubt = { hold_s: 5, any: [[{ op: 'refused', action: 'x', did: 1 }, { r: 'POWER', op: '>', v: 55 }]], say: {}, why: {}, next: 'stop' };
  [[0, 60], [10, 60], [900, 60], [910, 60, 905], [916, 60, 905], [920, 52, 905], [926, 52, 905], [930, 60, 905], [990, 60, 905]].forEach(function (x) { var o = E.step([rf], rt, S({ power_range: x[1] }), { leg: 'L', step: 1, t: x[0], refused: x[2] ? { x: x[2] } : {} }); rt = o.state; rs.push(o.message ? +o.message.doubt : '-'); });
  check('a refused press raises a doubt, time does not; it goes with its cause, and the old refusal does not bring it back', rs.join('') === '-00011000', rs.join(''));
  var ro = mk('o', 1, 0); ro.hold_s = 0; ro.when = [{ r: 'POWER', op: 'rose', v: -3, in_s: 30 }]; ro.clear = [];
  check('"rose" sees the direction', run([ro], [[0, 60], [10, 58], [20, 56], [30, 54], [35, 52]]).slice(-1) === 'o' && run([ro], [[0, 60], [10, 62], [20, 64], [30, 66], [35, 68]]) === ',,,,');
  var td = RULES.filter(function (r) { return r.doubt && !r.doubt.any.every(function (ps) { return ps.some(function (p) { return !p.did; }); }); }).map(function (r) { return r.id; });
  check('every doubt names something the board shows, never time alone', td.length === 0, td.join(' '));
  var sp = []; RULES.forEach(function (r) { r.next.forEach(function (n, i) { var e = sayVsPress(n); if (e) sp.push(r.id + '/' + i + ' ' + e); }); });
  check('every sentence orders exactly what is pressed', sp.length === 0, sp.join(' | '));
  var rp = RULES.filter(function (r) { return r.next.some(function (n) { return n.every_s; }) && !r.doubt; }).map(function (r) { return r.id; });
  check('every advice that repeats knows when to stop', rp.length === 0, rp.join(' '));
  [['no INSERT', 'startup.power_too_high_for_feed', [{ action: 'set_feed_pump_speed', pct: 10 }]], ['1 step for 5', 'lower.still_cooling', [ROD(1)]], ['scram', 'lower.sg_pressure_high', [{ action: 'scram' }]],
    ['1700 for 1900', 'cooldown.blocks_released', [{ action: 'set_pressure_setpoint', mpa: 11.72 }]], ['the other row', 'cooldown.blocks_released', [{ action: 'set_trip_block', trip_id: 'si_trip', blocked: true }], 1]].forEach(function (b) {
    var r = RULES.filter(function (x) { return x.id === b[1]; })[0]; check('broken: ' + b[1] + ' pressing "' + b[0] + '" is noticed by the sentence check', !!sayVsPress(Object.assign({}, r.next[b[3] || 0], { press: b[2] }))); });
  var long = [], nameless = [];
  RULES.forEach(function (r) { r.next.map(function (n) { return n.say; }).concat(r.doubt ? [r.doubt.next] : []).forEach(function (x) { x.split('\n').forEach(function (l) {
    if ((l.match(/[^.]+(?:\.(?!\s|$)[^.]*)*/g) || []).filter(function (y) { return ORDER.test(y); }).length > 1 && !/^If it names/.test(l)) long.push(r.id + ' "' + l.slice(0, 50) + '"'); }); });
    [[r.why.learning].concat(r.next.map(function (n) { return n.say; })).join(' ')].concat(r.doubt ? [r.doubt.next] : []).forEach(function (x) { if (/T-HOT|T-COLD/.test(x) || /[Hh]ot leg|[Cc]old leg/.test(x) && !/Hot leg.*Cold leg/.test(x)) nameless.push(r.id); }); });
  check('one action per line', long.length === 0, long.join(' | '));
  check('a message calls the two pipe temperatures Hot leg and Cold leg, as the diagram does', nameless.length === 0, nameless.join(' '));
  shipped();
  var un = RULES.filter(function (r) { return !CASES.some(function (c) { return c.rule === r.id; }); }).map(function (r) { return r.id; });
  check('every rule has a mistake case', un.length === 0, un.join(' ') || RULES.length + ' rules');
}
/* S: on the simulator itself, no routes player */
function shipped() {
  console.log('S. The simulator itself');
  var src = require('fs').readFileSync(path.join(__dirname, 'run_walkthrough_routes.js'), 'utf8'), i = src.indexOf('function boot() {'), j = src.indexOf('return globalThis.RD;', i);
  new Function('require', 'path', 'ROOT', 'globalThis', src.slice(i + 17, j))(require, path, ROOT, globalThis);
  var RD = globalThis.RD, svc = function (on, leg, ic) { var s = new RD.SimulationService({ seed: 5 }); s.handleCommand({ action: 'set_instructor_rules', on: on });
    if (leg) { s.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: ic }); s.handleCommand({ action: 'start_checklist', procedure_id: leg }); } return s; };
  var run = function (s, n) { var t = s.simTime, r = null, k = 0; while (s.simTime - t < n && k++ < 2e5) { s.running = true; r = s.tick() || r; } return r.instructor.checklist; };
  var to = function (s, step) { run(s, 3); while (s.instructor.checklist.idx + 1 < step) { s.handleCommand({ action: 'checklist_check' }); run(s, 1); } };
  var said = function (c) { return c.watch_notice && c.watch_notice.id; };
  var s = svc(true, 'pwr_heatup', 'cold_shutdown'); to(s, 2); s.handleCommand({ action: 'scram' }); var c = run(s, 20);
  check('SCRAM in heatup step 2: the message shows, and the notice that the walkthrough cannot carry on does not', said(c) === 'heatup.scram_latched' && c.watch_notice.pause && !c.trip_notice, said(c) + ', trip notice ' + c.trip_notice);
  s.handleCommand({ action: 'instructor_leave', id: 'heatup.scram_latched' }); c = run(s, 5);
  var c2x = !said(c) && !c.trip_notice; s = svc(true, 'pwr_heatup', 'cold_shutdown'); to(s, 3); s.handleCommand({ action: 'scram' }); run(s, 20); s.handleCommand({ action: 'instructor_leave', id: 'heatup.scram_latched' }); c = run(s, 5);
  check('... after "Leave it" the trip notice stands from step 3 on; step 2 asks for the reset itself and has none', c2x && !said(c) && c.trip_notice, c2x + ', ' + said(c) + ', trip notice ' + c.trip_notice);
  s = svc(true, 'pwr_heatup', 'cold_shutdown'); to(s, 8); s.handleCommand({ action: 'set_heater', auto: true }); c = run(s, 30); var a = said(c); s.handleCommand({ action: 'scram' }); c = run(s, 1.5);
  check('a rule not written for a trip gives way to the trip notice', a === 'heatup.heaters_early' && said(c) !== a, a + ', then ' + said(c));
  /* the tanks emptied with the rules off; the save is opened with them on */
  s = svc(false, 'pwr_heatup', 'cold_shutdown'); to(s, 9); s.handleCommand({ action: 'open_accumulator_valve' }); run(s, 400); s.handleCommand({ action: 'close_accumulator_valve' }); run(s, 30);
  var sv = JSON.parse(JSON.stringify(s.saveState())), z = svc(true); z.loadState(sv); c = run(z, 60);
  var pct = Math.round(z.assembleSnapshot().true_state.accumulator_volume_pct);
  check('a save with half-empty tanks, made with the rules off: the watchdog still says so', said(c) === 'heatup.accum_floor' && pct < 99, 'tanks ' + pct + ' %, ' + said(c));
  /* the same for a row's own notice, two steps further on */
  to(z, 14); c = run(z, 60);
  check('the notice on a row nothing can meet stands while no rule speaks', !!c.strand_notice && !z.instructor.checklist.rules.msg, 'step ' + (c.step_index + 1) + ', row ' + JSON.stringify(c.strand_notice) + ', rule ' + (z.instructor.checklist.rules.msg || {}).id);
  /* the player did what the rule asked: spray off. The watchdog's own check wants the spray on */
  s = svc(true, 'pwr_cooldown', 'hot_shutdown'); to(s, 9); var w = RD.InstructorLayer.watchList(s.instructor.checklist.proc).filter(function (x) { return x.w.id === 'cooldown.spray_until_rhr'; })[0].w;
  check('a repairable check stays silent in the steps of the rule that took it over', s.instructor._ruleCovers(s.instructor.checklist, w));
}
function job(leg, env, done) {
  var e = Object.assign({}, process.env, { WR_TAP: __filename }, env), buf = '';
  var p = cp.spawn(process.execPath, [path.join(__dirname, 'run_walkthrough_routes.js'), '--job=' + leg + ':typical'], { env: e });
  p.stdout.on('data', function (d) { buf += d; });
  p.on('close', function () {
    var j = /JOBRESULT (.*)/.exec(buf), i = /IRREPORT (.*)/.exec(buf);
    done(j ? JSON.parse(j[1]) : { result: { kind: 'error', why: 'no result' } }, i ? JSON.parse(i[1]) : { said: [] });
  });
}
function verdict(c, res, r) {
  var no = [], ref = (r.followed || []).filter(function (x) { return /^REFUSED/.test(x); }), others = r.said.filter(function (x) { return x.id !== c.rule; });
  if (r.tripped) no.push('reactor tripped after ' + r.trip_min + ' min: ' + r.tripped);
  if (c.rule && r.spoke_s == null) no.push(r.stuck || 'never spoke'); else if (c.rule && r.spoke_s > c.within_s) no.push('spoke after ' + r.spoke_s + ' s, limit ' + c.within_s);
  if ((!c.rule || c.only) && others.length) no.push('spoke: ' + others.map(function (x) { return x.id + '@' + x.step; }).join(' '));
  if (r.stuck && r.spoke_s != null) no.push(r.stuck);
  if ((r.wd || []).length && !c.wd_ok) no.push('the watchdog spoke as well: ' + r.wd.join(' '));
  if (r.watch) no.push('on the way: ' + r.watch);
  if (r.notice) no.push(r.notice);
  if (c.steer && !(Math.abs(r.true_end) < c.steer)) no.push('steered as told, the water really ended ' + r.true_end + ' degF from the program, limit ' + c.steer);
  if (c.gauge) { if (c.doubt && r.doubts.indexOf(c.rule) < 0) no.push('never said that the gauge does not answer'); }
  else {
    if (c.doubt && r.doubts.indexOf(c.rule) < 0) no.push('never doubted'); else if (!c.doubt && r.doubts.length) no.push('doubted a working gauge: ' + r.doubts.join(' '));
    if (r.cleared_min > (c.stand_min || 45)) no.push('the message stood ' + r.cleared_min + ' min, limit ' + (c.stand_min || 45));   // the slowest right advice takes 21
    if (r.back) no.push('the message came back ' + r.back + ' times');
    if (r.good !== true && !r.stuck && !r.tripped) no.push('left alone: ' + r.good);
  }
  if (ref.length > (c.refused || 0)) no.push(ref[0]);
  if (!r.cut && !c.no_finish && !r.tripped && !r.stuck && res.result.kind !== 'complete') no.push('the walkthrough ended: ' + res.result.kind + ' ' + String(res.result.why || '').slice(0, 90));
  return no;
}
function main() {
  var part = opt('part'), sd0 = opt('seed'), want = function (k) { return !part || part.indexOf(k) >= 0; }, filtered = !!(only || part || sd0);
  if (!only && !opt('route') && want('A') && (ALL || PART === 0)) unit();
  var jobs = [], on = function (id) { return !only || only.split(',').indexOf(id) >= 0; }, sd = sd0 ? { WR_SEED: sd0 } : {};
  if (!only && want('B')) LEGS.forEach(function (l) { (sd0 ? [sd0] : [42, 7]).forEach(function (n) { jobs.push({ k: 'B', leg: l, env: { WR_SEED: String(n) }, name: l + ' seed ' + n }); }); });
  if (!only && want('W')) LEGS.forEach(function (l) { if (!opt('leg') || opt('leg').indexOf(l) >= 0) jobs.push({ k: 'W', leg: l, env: Object.assign({ IR_WAIT: l, WR_BOUND_S: '36000' }, sd), name: l + ' waiting' }); });
  if (want('C')) CASES.forEach(function (c) { if (!on(c.id) && !(only && on(c.rule))) return;
    (sd0 ? [sd0] : c.seed ? [c.seed] : SEEDS).forEach(function (n) { jobs.push({ k: 'C', leg: c.leg, c: c, env: Object.assign({ IR_CASE: c.id, WR_SEED: String(n) }, c.bound_s ? { WR_BOUND_S: String(c.bound_s) } : {}), name: c.id + (c.id !== c.rule && c.rule ? ' (' + c.rule + ')' : '') + ' seed ' + n }); }); });
  if (want('D') && (!only || part)) BREAKS.forEach(function (b) { if (!on(b.id)) return; var c = CASES.filter(function (x) { return x.id === b.job; })[0]; jobs.push({ k: 'D', leg: c ? c.leg : b.job, c: c, b: b, env: Object.assign({ IR_BREAK: b.id, IR_CASE: c ? c.id : '' }, b.wait ? { IR_WAIT: b.job, WR_BOUND_S: '36000' } : {}, c && c.bound_s ? { WR_BOUND_S: String(c.bound_s) } : {}, c && c.seed || b.seed ? { WR_SEED: String(b.seed || c.seed) } : {}, sd), name: b.id }); });
  /* THE PARTS: a run belongs to the part its place in the whole list gives it. The guard counts every run of the whole list over all parts, on the same selection line. */
  var mine = function (p) { return function (jb, i) { return process.env.IR_DROPONE && i === 5 ? false : i % NPARTS === p; }; };
  if (!filtered) {
    var n = jobs.map(function () { return 0; }), un = {}; for (var pp = 0; pp < NPARTS; pp++) jobs.filter(mine(pp)).forEach(function (jb) { n[jobs.indexOf(jb)]++; });
    jobs.forEach(function (jb) { un[jb.k + ' ' + jb.name] = 1; });
    check('every run is in exactly one of the ' + NPARTS + ' parts', n.every(function (x) { return x === 1; }) && Object.keys(un).length === jobs.length, jobs.length + ' runs');
    var fs = require('fs'), files = 'abcdefghijklmnopq'.split('').map(function (x) { return '_' + x; }).map(function (x, i) { try { var t = fs.readFileSync(path.join(__dirname, 'run_instructor_rules' + x + '.js'), 'utf8'); return i ? +(/__IR_PART = (\d+);/.exec(t) || [])[1] : 0; } catch (e) { return -1; } });
    check('every part has its file, and no more', files.filter(function (x) { return x !== -1; }).join() === jobs.slice(0, NPARTS).map(function (x, i) { return i; }).join(), files.join());
    if (!ALL) jobs = jobs.filter(mine(PART));
  }
  var q = jobs.slice(), live = 0, max = +(opt('jobs') || 1);   // one at a time on the gate: a part is a one-lane runner there
  console.log(jobs.length + ' runs, ' + max + ' at a time');
  if (opt('route')) { console.log('no such route here'); process.exit(1); }   // run_ci_shards asks for the header only
  (function pump() {
    while (live < max && q.length) (function (jb) { live++; job(jb.leg, jb.env, function (res, r) { jb.res = res; jb.r = r; live--; pump(); }); })(q.shift());
    if (live || q.length) return;
    var hd = { B: 'B. Silent on the correct route', W: 'W. Silent for the player who waits ' + WAIT_S / 60 + ' plant-minutes before each press', C: 'C. Mistakes: speaks, its advice alone puts the plant right, it stays right, the walkthrough finishes', D: 'D. Broken on purpose: the check must fail' }, last = '';
    jobs.forEach(function (jb) {
      if (jb.k !== last) { console.log(hd[jb.k]); last = jb.k; }
      var r = jb.r, said = r.said.map(function (x) { return x.id + '@' + x.step; }).join(' ');
      var no = jb.c ? verdict(jb.c, jb.res, r) : (r.said.length ? ['spoke: ' + said] : []).concat(r.wd ? ['the watchdog spoke: ' + r.wd.join(' ')] : []).concat(!r.cut && jb.res.result.kind !== 'complete' ? ['ended ' + jb.res.result.kind] : []);
      if (jb.k === 'D') check(jb.b.id + ': ' + jb.b.why, no.length > 0, no[0] || 'NOT NOTICED');
      else if (jb.k === 'W') { if (r.tripped) no.push('tripped while waiting at ' + r.at + ': ' + r.tripped);
        check(jb.name, no.length === 0 && r.waits.length > 0, no.length ? no.join('; ') + ' | ' + r.said.map(function (x) { return x.id + '@' + x.step + (x.waiting ? ' while waiting at ' + x.waiting : ''); }).join(', ') : r.waits.length - r.skipped.length + ' waits of 20 plant-min, ' + r.skipped.length + ' presses with a shorter one, ' + Math.round(r.waited_min) + ' plant-min'); }
      else if (process.env.IR_CONTROL) console.log('CONTROL ' + jb.name + ' | cleared ' + r.cleared_min + ' min | tripped ' + r.tripped + ' | ' + (r.stuck || '') + ' | ' + jb.res.result.kind);
      else check(jb.name, no.length === 0, no.length ? no.join('; ') + ' | said ' + said : jb.c ? 'spoke ' + r.spoke_s + ' s, ' + r.from_slip_min + ' min after the slip; cleared in ' + r.cleared_min + ' min, ' + r.orders + ' orders; said ' + said : '');
      if (process.env.IR_SECS) console.log('        SECS ' + JSON.stringify([jb.k, jb.name, jb.leg, r.total_s, r.wall]));
      if (r.trace) r.trace.forEach(function (x) { console.log('        ' + x[0] + ' ' + x[1] + ' ' + JSON.stringify(x[2]).replace(/"/g, '')); });
      if (process.env.IR_V && jb.c) console.log('        ' + JSON.stringify({ true_end: r.true_end, before: r.before, end: r.end, followed: r.followed, doubts: r.doubts, step_spoke: r.step_spoke, left: r.left }));
    });
    console.log('\n' + pass + ' passed, ' + fail + ' failed' + (filtered || ALL ? ' (FILTERED)' : ''));
    process.exit(fail || filtered || ALL ? 1 : 0);
  })();
}
main();
