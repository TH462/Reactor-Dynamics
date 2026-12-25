/* run_walkthrough_routes.js — every walkthrough leg driven OFF its authored route (2026-09-24).
 *
 * *(OWNER DIRECTIVE, 2026-09-24: "Make the adjustments to your process as you recommend")* — the
 * recommendation: a ROUTE-VARIANT harness in the gate. Every gate we had drove a leg on its
 * authored replay only, and every defect in `pwr_startup` (Mode 3 -> Mode 1) was found by a
 * layman playthrough instead: step 9 stranded a pull to bank 235, step 17 was unfinishable at
 * LOAD 10 MWe, step 12 ticked on entry, a WITHDRAW tap un-ticked 9a, stated times held on the
 * authored route only (`Diagnostic/CHECKLIST_PLAYTEST_2026-09-2{3,4}_*.md`). This runner drives
 * the LIVE checklist runtime (the player's grading: Continue / awaiting_ack, overtaken, latch,
 * below_1m, the 1/M table) — NOT the replay's issue-every-cmd shortcut, which run_checklist_pwr2
 * already covers — on two kinds of route per leg:
 *
 *   typical   a player following the card LITERALLY: the first stopping point the text permits,
 *             the slowest acceptable reading, each control pressed once when its row is live,
 *             the speed the row's own `wait_speed` names (WARP on, as the player has it).
 *   mistakes  ONE scripted perturbation per run at one step (overshoot, undershoot, wrong order,
 *             press early, double press, fast tap, Rewind mid-step, skip an optional action),
 *             followed by RECOVERY = the card's own guidance, encoded as the step's policy.
 *
 * THE INVARIANT, per run: every step ends, inside a bounded plant time, in one of
 *   (i) completion (Continue lit and pressed), (ii) `overtaken` (the instructor moved it on and
 *   said why), (iii) an HONEST consequence — a reactor trip the card's own trip banner names
 *   (`trip_notice`) or the leg scripts. FAIL = a SILENT STRAND: not met, not overtaken, no trip,
 *   past the bound. Also FAIL: a HOLLOW tick on the typical route (Continue lit inside the first
 *   ENTRY_S plant-seconds of a step, before the player has touched anything, on a step the route
 *   does not declare `entry_met`), a FLASH (Continue lit then out again on the same step, no
 *   press), and a ROW UN-TICK (a drawn, non-`cont` row met then unmet on the same step).
 *
 * ROUTES ARE DATA. `ROUTES[leg]` names a policy per step (a small vocabulary below) and each
 * mistake is an override of ONE step's policy/params. Steps are keyed so a re-numbering port
 * costs little: '#n' (1-based), 'cmd:<action>[:k]' (k-th step whose cmd or a row cmd is that
 * action), 'p:<param>[:k]' (k-th step whose first graded param is that). The five other legs'
 * ports to the owner step format landed 2026-09-24; a leg with no `steps` entry runs the default
 * policy on every step.
 *
 *   node test/run_walkthrough_routes.js                 part A -- pwr_startup (see THE PARTITION)
 *   node test/run_walkthrough_routes_b.js               part B
 *   node test/run_walkthrough_routes_c.js               part C
 *   node test/run_walkthrough_routes.js --all           the unsplit whole, for local debugging
 *   node test/run_walkthrough_routes.js --leg=pwr_startup --route=typical   FILTERED: forced non-zero
 *     (`--leg x` / `--route x` also accepted; any other argument, or an unknown leg, is refused with exit 2)
 *   node test/run_walkthrough_routes.js --leg=chain     the six legs as ONE plant (layman pass 4, 2026-09-25)
 *   node test/run_walkthrough_routes.js --jobs=1        sequential
 *   WR_SEED=<n> on a --job run: a measurement knob (the gate is seed 42)
 *   WR_NEAR=<file>: a measurement knob -- per step, every numeric high/low alarm's closest approach while unlit and its condition
 *     holds, written as JSON (cold-mode status reclassifications are not modelled: read Mode 4/5 rows by hand)
 *
 * `latch` (#825) covers one-sided latching rows (`<`, `<=`, `>`, `>=`) on a leg's `latch_check` params only: a row that ticks
 * while an earlier row of its step is open, or that the plant crosses back over (in the step, or for 120 plant-s after
 * Continue). NOT COVERED: `~` rows with `latch: true` (raise power 4-8's temperature rows) -- a band latch is a milestone the
 * later `cont` band re-asserts, and nothing here watches it after the tick.
 *   (--job=<leg>:<route> is the child-process entry; not for hand use)
 */
'use strict';
var path = require('path');
var cp = require('child_process');
var ROOT = path.join(__dirname, '..');
/* ARGUMENTS ARE PARSED STRICTLY (verifier, heatup layman pass 2026-12-21): `--leg pwr_heatup` (a space, no '=') was not read
 * by flag(), so the run went UNFILTERED, ran part A (pwr_startup) and reported it as if it were the leg asked for. Now
 * `--leg x` / `--route x` / `--jobs x` are read as `--leg=x` etc., and anything else is refused with exit 2 before a plant
 * is built. Proven by the part-A self-test below (parseArgv). */
var ARG_VALUED = ['leg', 'route', 'job', 'jobs'], ARG_BARE = ['--all', '--no-mutations'];
function parseArgv(a) {
  var o = [], bad = [];
  for (var i = 0; i < a.length; i++) {
    var x = a[i], m = /^--([a-z_]+)(=(.*))?$/.exec(x);
    if (ARG_BARE.indexOf(x) >= 0) { o.push(x); continue; }
    if (m && ARG_VALUED.indexOf(m[1]) >= 0) {
      if (m[2] != null) { if (m[3] === '') bad.push(x + ' (empty value)'); else o.push(x); continue; }
      var nx = a[i + 1];
      if (nx == null || nx.indexOf('--') === 0) { bad.push(x + ' (needs a value)'); continue; }
      o.push('--' + m[1] + '=' + nx); i++; continue;
    }
    bad.push(x);
  }
  return { argv: o, bad: bad };
}
var ARG_P = parseArgv(process.argv.slice(2));
if (ARG_P.bad.length) {
  console.error('run_walkthrough_routes: refused argument(s): ' + ARG_P.bad.join(', ') +
    '\n  accepted: --leg=<leg> or --leg <leg>, --route=<route> or --route <route>, --jobs=<n>, --all, --no-mutations');
  process.exit(2);
}
var ARGV = ARG_P.argv;
function flag(n) { for (var i = 0; i < ARGV.length; i++) if (ARGV[i].indexOf('--' + n + '=') === 0) return ARGV[i].slice(n.length + 3); return null; }

var ENTRY_S = 5;        // hollow window: plant-seconds after step entry with no player action
/* A two-sided `~` band is a HOLD claim that un-ticks BY DESIGN when the plant leaves it (#683):
 * `pwr_raise_power` 6 arrives at 577.5 degF inside its 558-585 degF band, the card's own 35-step
 * pull carries Tavg to 590.0 degF, the row goes back off and returns when LOAD catches up (3.7
 * plant-min, measured 2026-09-24). That is honest re-grading, not a defect. What IS a defect is a
 * band that ticks and lets go inside PASS_S — a transient pass through the band, or gauge noise
 * at its edge — so a `~` row's un-tick counts only when it had been met for less than PASS_S. */
var PASS_S = 10;
/* the operating legs whose newly-lit cautions `named_alarms` grades (2026-12-21);
 * see the grading block in verdicts() */
/* What each policy needs the player to read (null: it reads nothing off the card, its numbers are checked by run_ckl_short's `numbers`).
 * A new policy needs its entry here and a fixture in run_ckl_short.js. */
var FACE = { load_stair: null, 'default': null, observe: null, seq: null, when: null, 'final': null, block_when: /BLOCK/, feed_fill: /FEED|AFW/, hold: /ΔREF|(?:tap|hold) (?:INSERT|WITHDRAW)|[Ll]eave/,
  hold_count: /Press (?:SLOW|MED|FAST).*hold (?:CONTROL )?WITHDRAW until (?:SOURCE RANGE|CONTROL ROD POSITION) reads/, approach: /[Hh]old (?:CONTROL )?WITHDRAW/, level: /INSERT/, tap_until: /[Tt]ap WITHDRAW/, pulses: /WITHDRAW/,
  to_band: /[Tt]ap (?:INSERT|WITHDRAW)/, pull_plot: /WITHDRAW/, pull_count: /WITHDRAW/, hold_until: /WITHDRAW/ };
/* every sentence a policy or a watcher reads out of a row */
var READS = [/\bPress (SLOW|MED|FAST)\b/, /until CONTROL ROD POSITION reads (\d+)/, /[Ww]henever ΔREF reads above \+(\d+(?:\.\d+)?) °F, tap INSERT/, /reads (?:above )?(\d{3}) °F( or more)?, tap INSERT (\d+) times/,
  /At CONTROL ROD POSITION (\d+)( or more)?, lower the boron target (\d+) ppm instead/, /above \d+(?:, tap INSERT until it (?:does|reads)|\. At \d+ MW, tap INSERT until)/, /withdraw at MED in (\d+)-step pulls/, /(?:up to \d+ in one go|at most \d+)/, /(?:boron target|BORON box|BORON number) by (\d+) ppm/,
  /REACTOR POWER above \d+(?:\.\d+)? %, tap WITHDRAW once only/, /(?:one tap per|once for each) degree/,
  /If LETDOWN reads ISOLATED, press OPEN (?:once|as soon as)/, /LETDOWN reads ISOLATED with PRESSURIZER LEVEL above \d+ %\. Press OPEN/, /passes \d\.\de\d[^.]*?press (?:SLOW|MED|FAST)/, /Below \d{3} °F: set LOAD to \d+ MW/, /(?:lower the boron target another \d+ ppm|the rods are near the top\. Lower the BORON number by \d+ ppm)/, /If REACTOR POWER reads above \d+(?:\.\d)? %, type 100/, /If ΔREF stays below [−-]\d+(?:\.\d+)? °F/, /The rods are at \d+ and ΔREF is below/, /The rods are at \d+, near the top\. Lower the BORON number by \d+ ppm/];
/* (above the child's entry: it rides before the lower half of this file is run) */
var CAUT_LEGS = { pwr_heatup: 1, pwr_startup: 1, pwr_raise_power: 1, pwr_hold_power: 1, pwr_pressure_control: 1, pwr_sg_level: 1, pwr_lower_power: 1, pwr_shutdown: 1, pwr_cooldown: 1 };
var ACK_S = +(process.env.WR_ACK_S || 3);   // the player notices a lit Continue after this many plant-seconds (WR_ACK_S: a measurement knob, never the gate)   WR_PAUSE_S: the same knob for a pausing mistake's `ack_s`.
var BOUND_FLOOR_S = +(process.env.WR_BOUND_S || 1800);   // WR_BOUND_S: a measurement knob (run_instructor_rules' waiting player), never the gate
var CMDWAIT_S = 120;    // a rod row waited on with every graded row met (pass 7 S-1: 3 plant-min dark)
/* lower power: the alarms a load cut taken at once raised on the chain (layman pass 7; SG PRESS HIGH
 * at step 4, 2026-09-26) */
var LP_FORBID = ['pzr_pressure_high', 'high_tavg', 'heatup_rate_high', 'sg_press_high'];

/* ================================ THE ROUTE TABLES ====================================== */
/* Policies: default | final (a ramp step's end value, typed once) | pull_plot{to,speed,plot_rate,repeat} | approach{short,min_rate,max_rate,
 * dwell,tap,to} | hold_count{speed} (one held WITHDRAW released on the tile; speed off the card's 'Press SLOW') | wait_tap{rate_below,power_below,dwell,skip} | hold_below{p} | nudge{steps,speed} | hold_until{p,speed}
 * | block_when{p,trip_id,param} | rows_then_cmd | seq{cmds:[...]} | observe | to_band{tref,dead,dead_hi,dir,pull,dwell,near}
 * | stair{from,to,step,wait_s|read_s,bands:[{above,step,wait_s}]}. Any step may add `stated_max_min` (the card's own time: the
 * typical route's `stated` check fails past it), and
 * `repeat` (press its controls N times) and `rewind_after` (seconds into the step: press the
 * walkthrough's Rewind once) and `rewind_on_lit` (press Rewind instead of Continue the first time the
 * step lights: back into the previous step) and `delay_s` (the player acts no sooner than this). */
/* cooldown 11's steering, read off the card: [slower than, raise by, faster than, lower by, wait plant-min] */
var COOL11_STEER = { after_row: 1,   /* from the start of the wait for 330 psi. MEASURED 2026-12-24: steering only after the spray is off lights Steam Generator Level Low on the plant that ran at full power */ re: /If COOLDOWN RATE reads above −(\d+) °F\/hr, or above 0, raise the HX SPLIT number by (\d+)\. If COOLDOWN RATE reads below −(\d+) °F\/hr, lower the HX SPLIT number by (\d+)\. Then wait (\d+) plant-minutes/, order: [0, 1, 2, 3, 4] };
var ROUTES = {
  pwr_startup: {
    first_step_confirm: 'confirm-only first step, the #823 shape; outside the 2026-11-02 ruling (heatup only), put to the owner 2026-11-02',
    final: true,
    /* #824: 12a ticks on its own +0.15 read on the card's route; its row-level `overtaken` (REACTOR POWER 1.0 %) is the
     * stop-short player's relief only (MEASURED: the typical route ticks 12a 15-20 plant-min before power reaches 1 %) */
    own_row: { step: 12, row: 1 },
    plot_band_step: 8,   // #824: the 1/M prediction step 10 stops on sits in [true critical, true critical + 3]
    entry_met: ['#1', '#3'],   // #808: the feed transfer is new step 13, so 13-17 moved to 14-18   // the card says these read true on arrival (final: the whole list)
    steps: {
      /* THE WINDOW IS WHERE THE COUNT TARGET LIES, NOT A STOP THAT GUARANTEES IT *(OWNER RULING,
       * 2026-09-24: "The way I see it the range means that the source range target will be within
       * that range not that hitting the lower part of the range will put you over the target. So
       * let's leave then")*. The player pulls to the window's bottom, lets the counts settle, and
       * keeps withdrawing inside the window until SOURCE RANGE meets the row — the top at most. */
      /* SUPERSEDED FOR THE TYPICAL ROUTE 2026-09-26 (807f) — the COUNT is the target *(OWNER RULING
       * relayed via the workbench session, selected "Guide, count is the target"; supersedes his
       * 2026-09-24 "Rod window leads")*: the player holds WITHDRAW until the tile reads the count,
       * the window is only "about where this lands"; short at its top -> single taps. The window-led
       * route above survives as `mistake_base` (the reviewer's stops at 195 / 203). */
      /* #807 review item 2 (2026-09-26): `top` is the NOTE's window top, which is now the measured
       * landing range on this count-led route (the old window tops 110 / 175 were 30 and 20 past it) */
      '#2': { policy: 'default', bound_s: 7200 },   // #870: from the preset the 719 -> ECP boration (about 70 plant-minutes)
      /* 2026-12-23 (#972): 5 and 6 are one HELD button too, at the speed the card names. The staircase (`pull_count`, one MED step per
       * broadcast, capped at 385 / 438) could not see FAST, which passes 385 before the tile reads 7.0e2; it lives on in the mistakes that need it. */
      '#5': { policy: 'hold_count', tap_wait_s: 30 },
      '#6': { policy: 'hold_count', tap_wait_s: 30 },
      '#7': { policy: 'hold_count', tap_wait_s: 60 },   // held to the position 7a names, then the count. #870 layman S-10: one held button at the card's speed; the old tap staircase (top 470) never tested it
      '#8': { policy: 'hold_count' },   // 8a held at the card's speed until the count (S-1, 2026-10-15); the old staircase stopped at its 205 cap and never tested the count
      // 9 and 10 are slow by the card's own design (a tap, a read once the rate has stopped falling —
      // about 10 minutes — repeat; then 30 to 60 minutes of climb after a 0.06 to 0.10 read), so their
      // bound is the card's, not 3 x hold. Measured 2026-09-24: step 9 21.6 / 26.7 min, step 10
      // 31.1 / 45.5 min (seeds 42 / 7). The policy still reads every 300 s and taps under 0.06.
      /* 2026-09-27-develop-a (OWNER RULING 2026-09-26 "B"): 9 blocks the SR trip at P-6 (the step's own
       * press), 10 holds WITHDRAW at SLOW to +0.5 then trims a plant-minute apart into +0.3..+1.0, 11 waits for
       * INTER RANGE 1.0e-8 A and puts 12 steps back, trimming on two-minute reads, 12 taps a plant-minute
       * apart to +0.15 then leaves the rods alone to the point of adding heat. */
      '#10': { policy: 'approach', short: 3, hold_to: 0.5, min_rate: 0.3, max_rate: 1.0, dwell: 60, tap: 1, stated_max_min: 6 },   // note: "about 2 plant-minutes of rod motion" + the minute's read
      '#11': { policy: 'level', to_pred: true, back: 16, read_s: 120, dead: 0.02 },   // 2026-11-06-develop-a: to the card's 1/M number; `back` is the no-prediction fallback
      '#12': { policy: 'tap_until', dwell: 60, stated_max_min: 35 },   // 12b note: "About 25 plant-minutes"
      /* #13 (#808) the feed transfer runs the DEFAULT policy: the step's own entry press (50 gpm in SG
       * FEED RATE), then each row's press as it goes live — AUTO once level reads 60 %, then aux feed STOP */
      '#13': { policy: 'feed_fill', taps: 5 },   // the 5 of the "above 5 %" line, which the policy reads
      '#14': { policy: 'pulses', k: 2, rate_le: 99, until_p: 5.05, peak: true, dwell: 60, stated_max_min: 5 },   // "tap WITHDRAW twice, then wait one plant-minute ... repeat until above 5 %" (layman pass 14 S-1: the +0.10 cue never fired for a player who waited out each pull; about 4 pulls, 3 to 5 plant-min; MEASURED 2026-10-15 rc6: 3.9-4.1, seeds 42/7/1, typical + chain, so 4 sat on the platform-math edge)
      '#15': { policy: 'seq', cmds: [{ action: 'latch_turbine' }, { action: 'set_load_target', mwe: 10 }] },   // 15a, 15b; 15c's AUTO pressed when its row is live
      /* #30 (2026-12-14): old steps 16 and 17 are ONE step, rows 16a-16c — IR, then PR, each its own press */
      '#16': { policy: 'block_when', p: 8.5, blocks: [{ trip_id: 'ir_high', param: 'ir_high_blocked' }, { trip_id: 'pr_low_setpoint', param: 'pr_low_setpoint_blocked' }] },   // 16a at 8.5 % (pass-13 review item 3): the block must HOLD from there
    },
    /* THE MISTAKES RIDE A BASE THAT COMPLETES. The literal first-stop route strands at step 8
     * (measured 2026-09-24: bank 195 settles at ~6,375 counts a second against the 6,950 row, SUR
     * -0.001 after 30 plant-minutes) — a tracked red awaiting the owner, see BASELINES. A mistake
     * run on that base would only re-report it, so the mistakes use layman pass 3's reviewer stops
     * for 7 and 8 (195 and 203, CHECKLIST_PLAYTEST_2026-09-24_LAYMAN_PASS3.md). */
    mistake_base: { '#7': { policy: 'pull_plot', to: 477 }, '#8': { policy: 'pull_plot', to: 488 } },
    // chained from the heatup, step 2 is the ~918 -> 719 ppm wash the card times at "about 90
    // plant-minutes" (its own 600x line), not the preset's instant tick
    chain_steps: { '#2': { policy: 'default', bound_s: 10800 } },
    base_route: 'typical_pass3',   // the base itself, unperturbed: a second typical-kind route
    mistakes: [
      { id: 'overshoot_550', kind: 'overshoot', at: '#10', set: { policy: 'approach', to: 550, speed: 'normal' } },
      { id: 'undershoot_10', kind: 'undershoot', at: '#10', set: { short: 10 } },
      /* 2026-09-27-develop-a: the SR block skipped -- the player goes straight to step 10's pulls with step 9
       * up. The card's warning: "trips on SR HIGH FLUX about 2 plant-minutes after the rods start moving"
       * (`sr_trip_max_min` is that number's gate). */
      { id: 'no_sr_block', kind: 'skip', at: '#9', set: { policy: 'approach', short: 3, hold_to: 0.5, min_rate: 0.3, max_rate: 1.0, dwell: 60, tap: 1, sr_trip_max_min: true } },
      { id: 'overpull_10', kind: 'overshoot', at: '#10', must_complete: true, set: { hold_to: 1.5 } },     // released past 1.0: the card's "if higher, tap INSERT once" (MEASURED: too slow at ~1.3 DPM; step 10 and 11 are overtaken at 0.5 %)
      { id: 'overpull_notrim', kind: 'overshoot', at: '#10', set: { hold_to: 1.3, max_rate: 99 } },   /* 1.5 -> 1.3 (2026-12-23): at 1.5 REACTOR POWER reached the 0.5 % relief within seconds of
                                                                                                           * 10b's still minute, and overpull_band_10 went blind when the prediction moved from 491 to 493 */   // ...and the INSERT never tapped: nothing may tick step 10 on its band
      /* 2026-11-06-develop-a: 11b inserts to the card's 1/M number, so the undershoot stops 2 short of it (was 10 of 12
       * back) and the overshoot goes 3 past it (subcritical: the WITHDRAW trims finish it); the reads and taps finish both */
      { id: 'level_short_11', kind: 'undershoot', at: '#11', set: { pred_off: 2 } },
      { id: 'level_past_11', kind: 'overshoot', at: '#11', set: { pred_off: -3 } },
      // lets go of WITHDRAW at bank 378 (69 before #870) on a noisy 7.0e2 flicker, at 1x (0.1 s gradings): the settled count
      // there is ~680, so 5a must NOT tick (807f). RECOVERY = 5a's note since #807 review item 1: "if it
      // only touches 7.0e2 now and then ... tap WITHDRAW one step and wait half a plant-minute"
      { id: 'flicker_release_5', kind: 'undershoot', at: '#5', set: { policy: 'pull_count', top: 385, tap_wait_s: 30, rel_at: 378, at_speed: 1 } },
      { id: 'window_overshoot', kind: 'overshoot', at: '#5', set: { policy: 'pull_plot', to: 413 } },   // held 30 past the count (120 against 78 before #870)
      { id: 'plot_early', kind: 'press early', at: '#8', set: { plot_rate: 99 } },
      { id: 'double_plot', kind: 'double press', at: '#6', set: { policy: 'pull_count', top: 438, tap_wait_s: 30, repeat: 2 } },
      { id: 'fast_tap', kind: 'tap at speed', at: '#10', set: { tap: 8 } },
      /* 2026-09-26-develop-k (owner release blocker on 9a/9b): PAST the prediction (a slow hold let go
       * 2 steps beyond it — 9a must still tick, on arrival, and 9b's note corrects the rate), and a
       * Rewind two checkpoints back in the middle of the tap-and-wait */
      { id: 'past_pred_10', kind: 'overshoot', at: '#10', set: { short: -2 } },
      /* rewind inside the hold (the 1/M table empties, 10a falls back to its 60 s stop) and let go early at +0.35:
       * the minute's read is under +0.3 (MEASURED ~0.2 settled; at +0.35 it settled ON the 0.295 edge and flashed), so the card's tap lands after 10a has ticked */
      /* Clear pressed on the 1/M panel at step 10's entry: no prediction, 10a grades its 60 s stop (latched), and the
       * release at +0.3 settles under the band, so the card's trim tap re-moves the rods after 10a ticked */
      { id: 'clear_1m_10', kind: 'press early', at: '#10', set: { clear_first: true, hold_to: 0.3, dwell: 75 } },   // reads at 75 s: 10a's 60 s stop has latched first
      { id: 'rewind_mid_10', kind: 'rewind mid-step', at: '#10', set: { rewind_after: 60, hold_to: 0.3 } },
      { id: 'load_before_latch', kind: 'wrong order', at: '#15', set: { policy: 'seq', cmds: [
        { action: 'set_load_target', mwe: 10 }, { action: 'latch_turbine' }, { action: 'set_load_target', mwe: 10 }] } },
      // "hold CONTROL WITHDRAW for about 13 steps" read as "hold until REACTOR POWER passes 5 %":
      // power trails the rods, so the bank ends further out (pass 3: 19 steps from 209) and the
      // plant settles at LOAD 10 MWe with REACTOR POWER under 10 % — the route that made the old
      // 10.05 % step-17 floor unfinishable.
      { id: 'hold_to_5pct', kind: 'overshoot', at: '#14', set: { policy: 'hold_until', p: 5.05, speed: 'slow' } },
      // (hold_to_5pct is ALSO 13a's pulls taken back to back with no rate wait: measured identical,
      // bank 229, peak STARTUP RATE 0.46 DPM, completes — so no separate route, #807 item 11)
      // the second block pressed 20 plant-minutes late: step 17 (the Mode 1 confirm since the 2026-12-14
      // fold, #30) is then graded on a plant that has SETTLED at LOAD 10 MWe (layman pass 1's route to the
      // 10.05 % strand, §2al). The PR row of the merged step 16 is what waits now.
      { id: 'late_second_block', kind: 'press late', at: '#16', set: { policy: 'block_when', p: 8.5, later_delay_s: 1200, blocks: [{ trip_id: 'ir_high', param: 'ir_high_blocked' }, { trip_id: 'pr_low_setpoint', param: 'pr_low_setpoint_blocked' }] } },
      { id: 'rewind_mid_12', kind: 'rewind mid-step', at: '#12', set: { rewind_after: 300 } },
      /* #824 (telemetry 2026-09-16 -> 11-02: step 12 rewound 41 times, step 8 24 times). STOP SHORT: 12a let go at the first
       * read of +0.10 or more (lands +0.12, bank 211). Before 12a's row-level `overtaken`, REACTOR POWER reached 1.0 % at 37
       * plant-min with Continue dark, and the reactor tripped on SG LO-LO at 62 (seed 7: 67) -- a NAMED trip, which the
       * invariant accepts, so `must_complete` is the check that sees it. */
      { id: 'stop_short_12', kind: 'undershoot', at: '#12', typical_base: true, must_complete: true, set: { stop_at: 0.10 } },
      /* LET GO 10 PAST 7.0e3 on 8a (no recovery: SR HIGH FLUX trip 4.6 plant-min after the release), and 8a's note's own
       * recovery a plant-minute after SOURCE RANGE draws its cue (OWNER RULING 2026-11-02: "Yes to adding the recover step
       * to step 8."). The plot it ends on must sit in step 10's band, true critical to true critical + 3 (`safe_plot` -> `plot_band`;
       * HIGH is the danger side, #748). MEASURED, "insert 10 back after 2 min" plotted at once on the falling count: 205 against a true 207, the slow side. */
      { id: 'overshoot_8_recover', kind: 'overshoot', at: '#8', typical_base: true, must_complete: true, safe_plot: true, set: { past: 10, recover_s: 60, plot_on_pulse: true } },   // the player follows the board: plots the broadcast 8b's pulse lights
      /* #824 critic round 2: the same overshoot for a player who reads the TEXT (plots once STARTUP RATE reads the number the
       * sentence names, rods still), not the pulse -- so the sentence's "0.00" is gated, not only the board's cue */
      { id: 'overshoot_8_recover_text', kind: 'overshoot', at: '#8', typical_base: true, must_complete: true, safe_plot: true, set: { past: 10, recover_s: 60 } },
      /* #824 critic round 2: the typical route on a SECOND seed, so `plot_band` is not pinned to seed 42's one point (seed 7
       * MEASURED 211 against 208, +3: the band's top). No player mistake: the typical policy, another seed. */
      { id: 'typical_seed7', kind: 'seed', at: '#8', typical_base: true, seed: 7, must_complete: true, band: true, set: {} },
      /* 2026-12-23 (#972): step 7 at MED, the button let go 2 wall-s late. `starts_short`: step 8 must open with SOURCE RANGE under its own target. */
      { id: 'late_let_go_7', kind: 'overshoot', at: '#7', typical_base: true, must_complete: true, starts_short: 8, set: { react_s: 2 } },
      /* #808: SG FEED AUTO pressed straight from the aux-feed level, skipping 13a's manual fill -- the
       * card's own warning ("switched on 30 points below that it rushes cold water in"). MEASURED on the
       * harness: Tavg -9.8 degF in a minute, power 0.9 -> 3.9 % with rods still, no trip; the step must
       * still end (13a ticks on the overshoot, 13c's STOP and 13d's AUTO are the remaining presses). */
      { id: 'feed_auto_early', kind: 'press early', at: '#13', set: { policy: 'seq', cmds: [
        { action: 'set_feed_coupled', active: true }, { action: 'set_afw', active: false }, { action: 'set_afw', auto: true }] } },
      // never_tap_11 RETIRED 2026-09-27-develop-a: its tap was optional on a climbing core; 12a's tap is the
      // step's action on a LEVEL core, so skipping it is not a mistake the card can recover from
    ],
  },
  /* ---- the other legs: typical = default policy on every step unless `steps` names one ---- */
  pwr_heatup: {
    /* 14b's own recovery (15b before #823) (2026-09-25): "If it does not, set SET PZR PRESSURE to 2235 psi." Inert
     * on a route that arrives in the band — the step is met on entry and Continue is pressed at
     * ACK_S, before the player's ENTRY_S read ends. It was the way out for `pressure_sp_high` until
     * #809 gave 13a (then 14a) its own setpoint row, which catches that typo a step earlier. */
    steps: { '#14': { policy: 'seq', cmds: [{ action: 'set_pressure_setpoint', mpa: 15.41 }] },   // #823: steps 1-2 folded, 15 -> 14 (and 6 -> 5, 13 -> 12, 5/7 -> 4/6 below)
             // 5a's own recovery, "If AUTO is lit, press CLOSE." -- inert the same way when 5a is met on entry
             '#5': { policy: 'seq', cmds: [{ action: 'set_steam_dump', mode: 'closed' }] },
             // 12a then 12b as the card orders them: the box to 1020 psi (a no-op on the preset, 7.03 MPa), then AUTO
             '#12': { policy: 'seq', cmds: [{ action: 'set_steam_dump_setpoint', mpa: 7.03 }, { action: 'set_steam_dump', mode: 'auto' }] },
             /* 11b's own recovery (#965 round 2): "OPEN is not lit on the LETDOWN card. Press OPEN." Inert on a route whose
              * letdown never isolated (OPEN lit on arrival); the heater_auto_boil_* routes need it (the 17 % cut fired in step 8) */
             '#11': { policy: 'when', on: [{ p: 'letdown_open_lit', op: '<', v: 1, after_s: 5, if_text: /OPEN is not lit on the LETDOWN card\. Press OPEN/, cmd: { action: 'set_letdown', open: true } }] } },
    // the heatup AGAIN, from the cooldown's end (layman pass 5): SG FEED is still in AUTO and the
    // orifices still open, as cooldown step 16 leaves them, so 4 and 6 are met (5 and 7 before #823) on arrival
    round_entry_met: ['#4', '#6'],
    mistakes: [
      { id: 'double_rcp', kind: 'double press', at: 'cmd:set_rcp', set: { repeat: 2 } },
      /* #809: 14a now grades the box itself, so the typo holds 14a open on the card; the player
       * reads the box two plant-minutes later and retypes 2235, as 14a's ask says. */
      { id: 'pressure_sp_high', kind: 'overshoot', at: 'cmd:set_pressure_setpoint',
        set: { policy: 'seq', gap_s: 120, cmds: [{ action: 'set_pressure_setpoint', mpa: 15.9 }, { action: 'set_pressure_setpoint', mpa: 15.41 }] } },
      { id: 'rewind_mid_heaters', kind: 'rewind mid-step', at: 'cmd:set_heater', set: { rewind_after: 600 } },
      /* #952 (2026-12-16): the heaters pressed to AUTO 60 s into step 8, after 8b's OFF row has latched (8d's press made
       * during 8c's heat-up wait), and left on. With SPEED HOLDS ON (the player's service), 8c's granted clock must never
       * fall under the WARP drop's 60x: LTOP caps pressure under the 665 psi accumulator window, so the accumulator speed
       * hold (1x) cannot latch. Each LTOP lift is a new warning on a quiet board and drops WARP to 60x (simulation_service
       * _dropWarp) -- the plant telling the truth, and the reason 8b is its own graded HEATER OFF row; the floor is 60,
       * not 600 (MEASURED: min 60x). The relief tank's disc blew here at 142.9 plant-min (MEASURED) until 2026-12-18; the
       * PRT spray is now AUTOMATIC (200 degF on, 120 degF off) and holds it, so `prt` asserts the disc stays intact (engine
       * ride, heaters at full power from cold shutdown: spray on at 70.8 min, peak 23.7 psig, 146 degF at 4 h). Before #952 a cold boot with a bubble was never LTOP-armed; pressure reached 666 psia
       * at 207.6 degF and the hold granted 1x for 5,278 plant-s (MEASURED). */
      { id: 'heaters_early', kind: 'press early', at: '#8', must_complete: true, speed_holds: true, grant: { step: 8, row: 3, v: 600, floor: 60 }, prt: { disc: false },
        set: { policy: 'when', on: [{ p: 'pressure_mpa', op: '>', v: 0, after_s: 60, cmd: { action: 'set_heater', auto: true } }] } },
      /* #952 critic round 2 L2: heaters pressed to AUTO during step 7, so step 8 opens with them ON. 8b must HOLD (not
       * tick on entry) until the player presses OFF, as its ask says; then the leg completes. `row_hold` asserts 8b's tick
       * came no sooner than `min_s` into the step (ENTRY_S, the player's read) -- the injection removes 8b's grading. */
      /* #965 (player report mxtp0xvr): at 8d the player presses OFF instead of AUTO. Before the fix the OFF press ticked
       * 8d, the heaters stayed off, the loop boiled at 430.6 degF and 10a stranded with nothing said. Now 8d stays unmet,
       * and the player, reading the card a plant-minute later, presses AUTO as 8d still asks (only while 8d is unmet).
       * INJECTION: develop's instructor_layer.js (family-only evidence) -> 8d ticks on OFF, AUTO is never pressed. */
      { id: 'heater_off_8d', kind: 'wrong button', at: '#8', must_complete: true,
        set: { policy: 'when', base_spec: { policy: 'observe' }, on: [
          { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_rhr_hx', pct: 0 } },
          { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_heater', power_pct: 0 } },
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 3, cmd: { action: 'set_heater', power_pct: 0 } },
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 3, after_row_s: 60, if_row_unmet: 4, cmd: { action: 'set_heater', auto: true } }] } },
      /* #965: AUTO at 8d as asked, then OFF a plant-minute after 8d ticked, and never AUTO again (a latched row stays
       * ticked). The loop boils; 8e's SUBCOOLING MARGIN row must hold the leg at step 8 with the strand notice lit, not
       * certify 665 psi reached on the boiling point and strand it at 10a. INJECTION: 8e's margin row removed -> 8e passes on
       * the boiling point, the run ends on 10a's named strand -> `named_strand` reds. */
      /* bound 24000 plant-s (400 min): past the 347 min at which the boiling point alone carries pressure to 665 psi
       * (MEASURED on the injection), so a missing margin row lets 8e pass inside the bound; step 10 then ends on its own
       * named strand within the override bound of 3600 plant-s instead of running its 120,000. */
      { id: 'heater_off_after_8d', kind: 'undo', at: '#8', named_strand_step: 8, override: { '#10': { policy: 'default', bound_s: 3600 } },
        set: { policy: 'when', bound_s: 24000, on: [
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 4, after_row_s: 60, cmd: { action: 'set_heater', power_pct: 0 } }] } },
      /* #965 round 2 (critic MEDIUM 1): the same OFF a plant-minute after 8d, then the player presses AUTO under HEATER as
       * 8e's notice says, at the first boiling reading on the SUBCOOLING MARGIN tile (under 1.5 degF), 14 plant-min later,
       * and 1 plant-hour later. Each must COMPLETE the leg: AUTO recovers the margin from the boiling point. Before round 2
       * the +14 min route stalled at step 11 and the +1 h route stranded silently at 10a (Tavg past 542 degF 32 min into
       * step 10 with the margin rising, so the relation never came). INJECTIONS: TUNING_LOG 2026-12-19-develop-h. */
      { id: 'heater_auto_at_boil', kind: 'undo, then recover', at: '#8', must_complete: true,
        set: { policy: 'when', bound_s: 40000, on: [
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 4, after_row_s: 60, cmd: { action: 'set_heater', power_pct: 0 } },
          { p: 'subcooling_margin', ins: true, op: '<', v: 0.83, after_row: 4, after_row_s: 120, then_s: 0, cmd: { action: 'set_heater', auto: true } }] } },
      /* THE WATCHDOG'S PROVING ROUTE (WATCHDOG_SPEC §9; run_checklist §9w holds the mechanics): AUTO at 8d as asked, then OFF 30 plant-s after
       * 8d ticked -- the #965 slip (mxtp0xvr), made where the watch is armed. `heatup.heater_auto` (grace 20 plant-s) must be up within
       * grace_s plus one broadcast of the heaters leaving AUTO, name step 8 (computed), pulse AUTO under HEATER, and drop the clock to 1x
       * once; the player then presses AUTO as the message says, it turns to "Fixed", and the leg COMPLETES.
       * INJECTION: `_watchTick` never breaks (or the `watch:` on step 8 removed) -> `watch_raised` reds. */
      { id: 'heater_auto_watch', kind: 'undo, then fix (watchdog)', at: '#8', must_complete: true,
        watch: { id: 'heatup.heater_auto', kind: 'fixable', step: 8, grace_s: 20, hl: 'Pressurizer Heater — Auto', fix: 'Press AUTO under HEATER', from_cmd: true },
        set: { policy: 'when', bound_s: 40000, on: [
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 4, after_row_s: 30, cmd: { action: 'set_heater', power_pct: 0 } },
          { p: 'pressure_mpa', op: '>', v: 0, if_watch: 'heatup.heater_auto', cmd: { action: 'set_heater', auto: true } }] } },
      /* THE WATCHDOG'S FALSE-POSITIVE GUARD ON OTHER SEEDS (WATCHDOG_SPEC §9: "raises no watch on any seed"): the typical player, noise and
       * all, on seeds 7 and 123 -- the leg completes and no notice is raised and no clock is dropped (`no_watch`). */
      { id: 'typical_seed7', kind: 'seed', at: '#8', seed: 7, must_complete: true, no_watch: true, set: {} },
      { id: 'typical_seed123', kind: 'seed', at: '#8', seed: 123, must_complete: true, no_watch: true, set: {} },
      /* THE WATCHDOG'S ACCUMULATOR ROUTE (WATCHDOG_SPEC §8/§9; #965 sweep 2): the valve opened 30 plant-s into step 8 (~348 psia), ONCE; the
       * tanks dump and nothing refills them, so `heatup.accum_floor` (rewind, step 8, armed from row 0) must be up within grace_s plus one
       * broadcast and be the only watch; the player presses Back to step 8 as the message says (command rewind_to_step), does it right this
       * time (`run_once`), and the leg COMPLETES. INJECTION: `heatup.accum_floor`'s `v` lowered to 0 (the level can never read under it) -> `watch_raised` reds. */
      { id: 'acc_open_early_watch', kind: 'press early, then Back to step 8 (watchdog)', at: '#8', must_complete: true,
        watch: { id: 'heatup.accum_floor', kind: 'rewind', step: 8, back_step: 8, grace_s: 30, exact: true },
        on_watch: { id: 'heatup.accum_floor', cmd: { action: 'rewind_to_step', step: 8 } },
        set: { policy: 'when', bound_s: 40000, on: [{ run_once: 'acc_early', p: 'pressure_mpa', op: '>', v: 0, after_s: 30, cmd: { action: 'open_accumulator_valve' } }] } },
      /* THE WATCHDOG'S SUBCOOLING ROUTE (WATCHDOG_SPEC §8/§9; #965 round 2). `heatup.subcooled` CANNOT BE RAISED ALONE: MEASURED, a heater slip before
       * step 11 breaks `heatup.heater_auto` too (it stands through step 10), and a slip at step 13 does not boil the loop (heaters off from 13's AUTO row,
       * seed 42: PRIMARY PRESSURE stalls at 1640 psia, margin 61 degF; route removed). The boil needs the heaters off through steps 11-12, whose dump
       * hold pulls PRIMARY PRESSURE from 1479 to 1022 psia at 547 degF: the margin reads 0 in step 13, after `heater_auto` has retired. So this
       * route is heater_off_at_10's slip, made when AVG COOLANT TEMPERATURE passes 500 degF in step 10 (pressure 1450 psia, well over the 665 psia accumulator window: made at step 10's entry the early dive under 665 empties the tanks and `heatup.accum_floor`, a rewind, outranks this watch), with the player NOT acting on `heater_auto`'s message (it is gone by step 11); the
       * watchdog's message is then in step 10 (MEASURED seed 42: broke at 4.7 degF, minimum 2.6 degF; `heater_auto` is still standing beside it), the player presses AUTO as it says, it turns to "Fixed", and the leg COMPLETES.
       * The assertion is that the watch broke within grace_s plus one broadcast of the margin first reading under 5 degF, and was fixed by AUTO.
       * INJECTION: `until: 10` on the watch -> `watch_raised` reds; `v` raised to 99 on the TYPICAL route -> `no_watch` reds. */
      { id: 'heater_off_10_watch', kind: 'undo, ignore, then fix (watchdog)', at: '#10', must_complete: true,
        watch: { id: 'heatup.subcooled', kind: 'fixable', step: 8, grace_s: 30, hl: 'Pressurizer Heater — Auto', fix: 'Press AUTO under HEATER' },
        on_watch: { id: 'heatup.subcooled', cmd: { action: 'set_heater', auto: true } },
        /* RE-TIMED 2026-12-21-develop-e (#860: pump heat follows density, cold heat-up 84.7 -> 61.0 degF/hr). The slip at 207 degC (404.6 degF)
         * no longer boils the loop: MEASURED closest margin 28.58 degF, the watch never raised. Swept on the new plant (WR_SET, seed 42),
         * slip temperature -> outcome: 185 degC strands on `heatup.accum_floor` (pressure still under 665 psia); 190, 192, 195 boil and the
         * watch breaks 30.1 plant-s after the margin first reads false, names step 8, AUTO fixes it; 200 (margin min 19.5 degF), 210, 220,
         * 230 never boil. The window is ~186-197 degC (367-387 degF); 192 degC (377.6 degF) sits mid-window. At 192: recovered 1698 plant-s
         * after AUTO, leg complete 595.1 plant-min. A narrow window by physics (a later slip leaves the heaters enough time): re-sweep it
         * after any heat-up-rate change.
         * RE-SWEPT 2026-12-23 (#855: with the heaters off the pressurizer now loses heat, so pressure falls faster and a later slip boils too):
         * 192 to 204 degC empty the accumulators under 665 psia (named strand); 208 and 213 boil in step 10 and complete. 211 degC (411.8 degF). */
        set: { policy: 'when', bound_s: 40000, on: [{ p: 'tavg_c', op: '>', v: 211, cmd: { action: 'set_heater', power_pct: 0 } }] } },
      { id: 'heater_auto_boil_14m', kind: 'undo, then recover late', at: '#8', must_complete: true,
        set: { policy: 'when', bound_s: 40000, on: [
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 4, after_row_s: 60, cmd: { action: 'set_heater', power_pct: 0 } },
          { p: 'subcooling_margin', ins: true, op: '<', v: 0.83, after_row: 4, after_row_s: 120, then_s: 840, cmd: { action: 'set_heater', auto: true } }] } },
      /* #965 strand sweep, item 2: the accumulator valve opened 30 plant-s into step 8 (~348 psia, under the 665 psia cover gas).
       * The tanks dump (41.7 % MEASURED by the sweep) and nothing refills them: 9's ACCUMULATORS row must hold the leg there on
       * a named strand (a Rewind to step 8), not carry the plant past 1600 psi. INJECTION: the pre-sweep content (no 9b row)
       * -> the leg completes, `named_strand` red. */
      { id: 'acc_open_early_8', kind: 'press early', at: '#8', named_strand_step: 9, override: { '#9': { policy: 'default', bound_s: 3600 } },
        set: { policy: 'when', on: [{ p: 'pressure_mpa', op: '>', v: 0, after_s: 30, cmd: { action: 'open_accumulator_valve' } }] } },
      /* item 4: HEATER OFF at step 10's entry, never AUTO again until step 13's new row asks; the leg then reaches 14, whose
       * ACCUMULATORS row names the Rewind (pressure fell 685 -> 475 psia with the valve open: tanks 80.07 %). INJECTION: the
       * pre-sweep content (no 13 heater row) -> 13 strands silently on PRIMARY PRESSURE above 2200 psi (270 plant-min). */
      { id: 'heater_off_at_10', kind: 'undo', at: '#10', named_strand_step: 14,
        set: { policy: 'when', on: [{ p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_heater', power_pct: 0 } }] } },
      /* Opus critic round 1 on the sweep: the accumulator valve SHUT again at step 10's entry (pressure ~685 psia, under the
       * 1615 psia lock, so the close is accepted). Step 14's volume row reads 100 % on isolated tanks; its new valve row must
       * hold the leg on a named strand (Rewind to step 9: above 1615 psia the valve has no power). INJECTION: the content
       * without 14's valve row -> the leg completes on isolated tanks, `named_strand` red. */
      { id: 'acc_shut_at_10', kind: 'undo', at: '#10', named_strand_step: 14,
        set: { policy: 'when', on: [{ p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'close_accumulator_valve' } }] } },
      { id: 'heater_auto_boil_1h', kind: 'undo, then recover an hour late', at: '#8', must_complete: true,
        set: { policy: 'when', bound_s: 40000, on: [
          { p: 'pressure_mpa', op: '>', v: 0, after_row: 4, after_row_s: 60, cmd: { action: 'set_heater', power_pct: 0 } },
          { p: 'subcooling_margin', ins: true, op: '<', v: 0.83, after_row: 4, after_row_s: 120, then_s: 3600, cmd: { action: 'set_heater', auto: true } }] } },
      { id: 'heaters_on_entry', kind: 'press early', at: '#7', must_complete: true, row_hold: { step: 8, row: 2, min_s: 5 },
        set: { policy: 'when', on: [{ p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_heater', auto: true } }] } },
      /* 6a's inline recovery (2026-09-25, phase 2): "If AUTO is lit, press CLOSE." The dump pressed
       * to AUTO early — step 13's press, made at step 5 — so step 6 opens with 6a unmet, which is
       * also how a plant cooled down by `pwr_cooldown` arrives (dump in AUTO, measured). The
       * `steps['#6']` policy above is the card's recovery. A first draft put this mistake AT step 6
       * and was hollow: 6a is met on entry there, Continue goes at 3 s, and the presses never ran. */
      { id: 'dump_auto_early', kind: 'press early', at: 'cmd:set_afw', set: { policy: 'seq', cmds: [   // #808: step 5 is AUX FEED AUTO now
        { action: 'set_afw', auto: true }, { action: 'set_steam_dump', mode: 'auto' }] } },
      /* OFF-PRESET STARTS (#823 critic round 1, MEDIUM). The manual's Walkthrough button starts this leg on the plant
       * as it stands, and Manuals/04 tells a player to secure the RCP to hold a heatup. Before the fold the confirm
       * step's catch-up (`past`: shutdown bank >= 98 %, Mode < 5) skipped these; on the merged step those clauses
       * would skip the pump start, so the cold-state rows carry their own `overtaken` instead. ON at +2 s, as the
       * critic measured; the route stops once step 1 checks off (the rest of the leg is not what it tests). */
      { id: 'hot_start', kind: 'off-preset start (Mode 4, pumps off)', from: 'hot_shutdown', until_step: 1,
        at: 'cmd:set_rcp', set: { delay_s: 2 } },
      { id: 'bank_out_start', kind: 'off-preset start (shutdown bank out, pumps off)', until_step: 1,
        setup: [{ action: 'rod_nudge', group_id: 'shutdown_rods', steps: 627, speed: 'fast' }],
        setup_until: { p: 'shutdown_bank_steps', op: '>=', v: 627 },
        at: 'cmd:set_rcp', set: { delay_s: 2 } },
      /* THE ROUND TRIP'S ECCS SWITCH (critic round 2, 2026-12-14): cooldown 3c leaves it in MAN, and the heatup must
       * hand the startup a plant with automatic injection. Started in MAN; the whole leg; completion means the AUTO
       * row before P-11 was pressed and lit. INJECTION: that row's `cmd` deleted -> the leg strands on it. */
      { id: 'eccs_man_start', kind: 'off-preset start (ECCS switch in MAN, as the cooldown leaves it)', must_complete: true,
        setup: [{ action: 'set_hpi', active: false }], setup_until: { p: 'eccs_auto_off', op: '>', v: 0 },
        at: 'cmd:set_rcp', set: { delay_s: 2 } },
    ],
  },
  pwr_raise_power: {
    first_step_confirm: 'confirm-only first step, the #823 shape; outside the 2026-11-02 ruling (heatup only), put to the owner 2026-11-02',
    /* LOAD FIRST since 2026-09-24 (b) (owner ruling, option selection "Load first"). Since
     * 2026-09-25 (layman pass 4) each `b` reads "Hold WITHDRAW at MED until AVG COOLANT
     * TEMPERATURE is back in its band, about K steps": the typical player follows the GAUGE —
     * one step at a time while the tile reads more than 0.5 degF under the band value the card
     * names, one step in when it is 5 degF over. The OLD card's fixed counts are the injection
     * `chain_count_pulls` below (on the chained plant they trip the reactor at step 10). */
    /* LAYMAN PASS 7 (2026-09-26): 4b-8b read "withdraw at MED in pulls of about 5 steps, one
     * plant-minute apart" -- `pull: 5, dwell: 60` on every gauge-follower below. */
    steps: {
      'cmd:set_load_target:1': { policy: 'to_band', tref: 557, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60 , bound_s: 3600 },   // #870: the card pulls 10 a plant-minute AS OUTPUT climbs on stages 1-2
      'cmd:set_load_target:2': { policy: 'to_band', tref: 557, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60 , bound_s: 3600 },   // the second half of stage 1, its own step since 2026-12-23
      'cmd:set_load_target:3': { policy: 'to_band', tref: 563, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60 , bound_s: 3600 },   // #870: the card pulls 10 a plant-minute AS OUTPUT climbs on stages 1-2
      'cmd:set_load_target:4': { policy: 'to_band', tref: 571, dead: 0.5, dead_hi: 5, pull: 5, dwell: 60, row_live: true , bound_s: 3600 },
      'cmd:set_load_target:5': { policy: 'to_band', tref: 576, dead: 0.5, dead_hi: 5, pull: 5, dwell: 60, row_live: true , bound_s: 3600 },
      'cmd:set_load_target:6': { policy: 'to_band', tref: 586, dead: 0.5, dead_hi: 5, pull: 3, dwell: 60, row_live: true , bound_s: 3600 },   // #931: warmed to 586 at 95 MWe, then LOAD 100
// 9b's note (#931): INSERT above 585; below 577 the card's drop to 95 MW, pull, return -- both read off the card
      '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true },
    },
    // "Make sure the turbine is on line and taking steam": a CONFIRM step — the ask is "Check the
    // TURBINE-GENERATOR card is on line", LATCH only "if it reads TRIP" — and the low_power start
    // arrives latched at 10 MWe. Added to the provisional no-action default, not replacing it.
    // (10 and 11 were CONDITIONAL entry-met steps until 2026-09-26, when the owner took the xenon
    // steps 10-12 out of this leg: "That's for a different walkthrough.")
    entry_met: ['cmd:latch_turbine'],
    /* LAYMAN PASS 6 (2026-09-26): on the CHAINED plant the literal player is the band-floor
     * reader of `band_floor` below -- pass 6's own route, which stalled step 10 at 570 degF. */
    chain_steps: {
      'cmd:set_load_target:1': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 10, dwell: 60 , bound_s: 3600 },
      'cmd:set_load_target:2': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 10, dwell: 60 , bound_s: 3600 },
      'cmd:set_load_target:3': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 10, dwell: 60 , bound_s: 3600 },
      'cmd:set_load_target:4': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60, row_live: true , bound_s: 3600 },
      'cmd:set_load_target:5': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60, row_live: true , bound_s: 3600 },
      'cmd:set_load_target:6': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 3, dwell: 60, row_live: true , bound_s: 3600 }
    },
    /* step 4's relation row (relations plan, 2026-10-15) must tick ON ITS OWN on the typical route, never by its
     * row-level `overtaken` (that relief is for the player who pulled rods ahead of the load) */
    own_row: { step: 4, row: 5, clear_at: 'set_load_target', inst: 'tavg_tref_dev' },   // row 4 -> 5 (#969): the RATE row is first now
    own_warm: { step: 9, rows: [4, 6], routes: ['typical', 'slow_climb', 'band_floor', 'past_619'] },   /* #873: 8d OUTPUT 95, 8f OUTPUT 100 */
    settle_check: true,   // pass 6 S-7: a step that says "settle(s) on N degF" completes within 5.4 degF of N
    mistakes: [
      { id: 'double_boron', kind: 'double press', at: 'cmd:set_auto_setpoint', set: { repeat: 2 } },
      // the OLD order: the pull first, LOAD after it
      /* develop-l (ΔREF card): the mistake, then the card's own ΔREF trim as the recovery (the old card's seq ended on its wide Tavg band unaided) */
      { id: 'rods_before_load', kind: 'wrong order', at: 'cmd:set_load_target:1', set: { policy: 'to_band', pre: [
        { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' }], tref: 557, pull: 10, dwell: 60, bound_s: 3600 } },
      // LOAD, then a 60-step first pull, three times the card's "about 20"
      { id: 'overpull_60', kind: 'overshoot', at: 'cmd:set_load_target:1', set: { early: 60 } },   /* develop-l: LOAD, then 60 out at once; the card's ΔREF trim recovers */
      /* #870 review H-1: no pull until 300 plant-s after EACH LOAD press of stages 1 and 2. On the one-move stage 1 a first pull 120 s
       * late already tripped on high level at step 6 (injection `raise_one_move_4`). */
      /* `forbid` (2026-12-23-develop-r): the harm the two moves prevent, now that the letdown cue lets the one-move card finish: MEASURED PZR LEVEL
       * low 20 % on the shipped card, 12 % with Pressurizer Level Very Low lit on one 10 to 30 MWe move. */
      { id: 'late_pull', kind: 'slow', at: 'cmd:set_load_target:1', must_complete: true, forbid: ['pzr_level_lolo'], set: { late_s: 300 },
        override: { 'cmd:set_load_target:2': { policy: 'to_band', tref: 557, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60, late_s: 300 }, 'cmd:set_load_target:3': { policy: 'to_band', tref: 563, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60, late_s: 300 } } },
      /* develop-l: late_pull slower still (420 plant-s), the route that drops PRESSURIZER LEVEL through the 17 % cut on seed 42 -- the
       * card's letdown cue is what lets it finish (injection raise_no_letdown_cue) */
      { id: 'late_pull_7', kind: 'slow', at: 'cmd:set_load_target:1', must_complete: true, set: { late_s: 420 },
        override: { 'cmd:set_load_target:2': { policy: 'to_band', tref: 557, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60, late_s: 420 }, 'cmd:set_load_target:3': { policy: 'to_band', tref: 563, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60, late_s: 420 } } },
      /* #870 review M-4: 10 steps out before OUTPUT reads 15: no lag to see. The ΔREF row has to pass anyway, and not take minutes doing it */
      { id: 'early_pull', kind: 'wrong order', at: 'cmd:set_load_target:1', must_complete: true, set: { early: 10 } },
      /* #870 layman S-3: the same player pulling 20, the route the row's relief exists for (strands without it, injection raise_no_row_overtaken_4) */
      { id: 'early_pull_20', kind: 'wrong order', at: 'cmd:set_load_target:1', must_complete: true, set: { early: 20 } },
      /* #870: LOAD 75 set the moment stage 3 opens, the boron wait ignored -- the bank runs out on the pulls instead */
      { id: 'load_ahead_3', kind: 'skip', at: 'cmd:set_load_target:4', set: { ahead: true, row_live: false } },
      { id: 'rewind_mid_stage3', kind: 'rewind mid-step', at: 'cmd:set_load_target:4', set: { rewind_after: 120 } },
      /* LAYMAN PASS 6 (2026-09-26) S-1/S-7: the player who stops pulling at the FIRST reading
       * inside the band the card NAMES (its "between A and B" / "A to B °F", read from the pool
       * text, so the route follows the card as it is now), then reads step 10 literally: pull
       * 3 to 6 steps whenever the tile reads under the number the card gives — or, where it says
       * only "below its band", under the band the previous step named. Pass 6 measured stages
       * ticking at 551/551/559/564/567 °F and step 10 unmet at 570 °F with the text saying leave
       * the rods. `settle_check` (below) is the other half: a step that says "settle on N °F". */
      /* LAYMAN PASS 7 (2026-09-26) S-1/S-3: stage 4 ends HOT (the pass-7 pull, 32 steps held, peak
       * 565 degF) and stage 5 is read literally against the tile's band, near 562 +/- 5 degF:
       * withdraw only below it, insert only above it. Pass 7's plant sat at 561-563 degF and the
       * OLD 5b ("Rods withdrawn", a press) never ticked -- injection `rods_row_5b` below. */
      { id: 'hot_stage4', kind: 'overshoot', at: 'cmd:set_load_target:1', set: { early: 32 },   /* develop-l: 32 out after the first LOAD, then the card's trim */
        override: { 'cmd:set_load_target:3': { policy: 'to_band', tref: 562, dead: 5, dead_hi: 5, pull: 5, dwell: 60 } } },
      /* 2026-09-26: step 10 (the `cond_pull` half) left with the xenon steps; the band-floor stages stay. */
      /* critic M-2 on c39b21cc (2026-11-04): the SLOW CLIMB, the layman's route -- each LOAD stage taken 300 plant-s after the step
       * opens (about 45 plant-min from step 3 to step 9 against the typical 22). The dilution has arrived by step 9 and step 8 stops at
       * 573 degF, so the leg ends 6.6 degF under its 580 program unless 9c's trim is followed. The stages are read as the chain's
       * literal player reads them (the band floor the card names, `chain_steps`): at the typical route's mid-band stops the plant
       * reached step 9 at 577.0 degF and the route could not tell the card with 9c from the card without it. */
      { id: 'slow_climb', kind: 'slow', at: 'cmd:set_load_target:1', set: { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60, delay_s: 300 },
        override: { 'cmd:set_load_target:2': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60 },
          'cmd:set_load_target:3': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60, delay_s: 300 },
          'cmd:set_load_target:4': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60, delay_s: 300 },
          'cmd:set_load_target:5': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60, delay_s: 300 },
          'cmd:set_load_target:6': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 3, dwell: 60, delay_s: 300 } } },
      /* #931: LOAD straight to 100 from 90, the 95 MWe warm-up skipped: lands cool, where the 103 % rod stop cuts a pull. 9b's note is the way back. */
      { id: 'cool_landing', kind: 'skip', at: 'cmd:set_load_target:6', must_complete: true, set: { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 100 }] } },
      /* #931 critic L-1: the player who walks away at 90 MWe and comes back two plant-hours later, to a plant xenon has cooled. The rods run
       * out before 586 degF; step 8's note lowers the boron. And the same player taking LOAD straight to 100, 90 minutes late: step 9's note. */
      { id: 'dawdle_9', kind: 'slow', at: 'cmd:set_load_target:6', must_complete: true, set: { delay_s: 7200, bound_s: 28800 },
        override: { '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true, bound_s: 7200 } } },
      /* #944 critic round 2 LOW: the same dawdler, off the 3-step grid (2 steps out early), so the bank crosses 619 (618 -> 621) before the
       * dose: the "619 or more" branch past the number, then 8g's INSERT back to 619 */
      { id: 'dawdle_9_offgrid', kind: 'slow', at: 'cmd:set_load_target:6', must_complete: true, set: { delay_s: 7200, bound_s: 28800, early: 2 },
        override: { '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true, bound_s: 7200 } } },
      { id: 'dawdle_10', kind: 'slow', at: 'cmd:set_load_target:6', must_complete: true, set: { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 100 }], delay_s: 5400, bound_s: 28800 },
        override: { '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true, bound_s: 28800 } } },
      /* #931 critic 2: 90 minutes late, the 20 ppm dose pressed twice a minute apart. The second lands in step 9; 9b's INSERT has to outrun it. */
      { id: 'double_dose', kind: 'press twice', at: 'cmd:set_load_target:6', must_complete: true, set: { delay_s: 5400, bound_s: 28800, doses: 2 },
        override: { '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true, bound_s: 14400 } } },
      /* #873 critic round 2 M2: the player who calls 8c's warm-up done short of 586 degF and sets LOAD to 100: the warm row is relieved
       * by LOAD 100 and the plant enters step 9 with OUTPUT at 99.5 MW or more but below 576.5 degF, where 9b's drop to 95 MW fires.
       * MEASURED (2026-12-13) by where the player stops: 582 -> enters step 9 at 580.9 degF (no drop); 579 -> 577.8 (no drop);
       * 578 -> 575.9 degF at 100.00 MWe, OUTPUT row ticked at 99.75, drop at 575.2; 577 -> 576.1; 576 -> 574.2. 578 chosen (mid-window).
       * raise_output_latch_9 rides it. */
      { id: 'short_warm', kind: 'short', at: 'cmd:set_load_target:6', must_complete: true, set: { policy: 'to_band', tref: 584, dead: 0.5, dead_hi: 5, pull: 3, dwell: 60, row_live: true, short_to: 578 },
        override: { '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true, cool_to: 580, cool_to_d: 1.5, cool_dwell_s: 420 } } },
      /* ...and one who pulls past 619: 8g's INSERT is the way back */
      { id: 'past_619', kind: 'overshoot', at: 'cmd:set_load_target:6', must_complete: true, set: { delay_s: 5100, bound_s: 28800, no_low: true },   /* 4500 -> 5100 (2026-12-23-develop-r): the climb reaches step 8 about 25 plant-min sooner. MEASURED: 4500 no overshoot, 4800 bank 620, 5100 622, 5300 624, 5700 out of rods. Before: #944: 4900 -> 4500. Once the route followed 6a's INSERT taps (step 6 peak 589.2 -> 571.3 degF typical) the plant reaching step 8 ran out of rods before 586 degF at 4900 s (strand, bank 627, MEASURED 2026-12-13); window now 4200 s (bank 622, 3 taps back) to 4700 s (627, 8 back), 5000 s strands; 4500 s (625, 6 back) chosen mid-window. #873: delay 4200 -> 4900 s. Once the warm-up came ahead of OUTPUT 95 the 4200 s plant warmed to 586 degF before the bank reached 619 (MEASURED bank 619 with and without 8g's INSERT line), so the route lost its overshoot; 5150 s and over the rods run out before 586 degF with no boron lowered (no_low), a different mistake (MEASURED 2026-12-13). The window: 4200 s too early (no overshoot), 5150 s and over out of rods, 4900 s chosen inside it. */
        override: { '#10': { policy: 'to_band', tref: 580, dir: 'insert', dead: 3.5, pull: 3, dwell: 60, cool_text: true, bound_s: 14400 } } },
      { id: 'band_floor', kind: 'literal reading', at: 'cmd:set_load_target:1', set: { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60 },
        override: { 'cmd:set_load_target:2': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60 },
          'cmd:set_load_target:3': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60 },
          'cmd:set_load_target:4': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60 },
          'cmd:set_load_target:5': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 5, dwell: 60 },
          'cmd:set_load_target:6': { policy: 'to_band', tref_from_text: 'floor', dead: 0, dead_hi: 5, pull: 3, dwell: 60 } } },
    ],
  },
  /* HOLD FULL POWER (#932). The typical player is the card's own rod rules, read off its text: a look at the tile every 5 wall-s at
   * 60x, INSERT 10 above 584, WITHDRAW 3 below 577. */
  pwr_hold_power: {
    /* `taps`: the first tap count on each face; the policy plays the numbers it reads there (step 1: 3 in or 2 out, once a plant-minute) */
    steps: { '#1': { policy: 'hold', taps: 3 }, '#2': { policy: 'hold', bound_s: 7200 }, '#3': { policy: 'hold', bound_s: 14400, taps: 3 },
      '#4': { policy: 'hold', bound_s: 21600, taps: 3 }, '#5': { policy: 'hold', bound_s: 21600, taps: 3 } },
    own_row: { step: 3, row: 1 },   // 3a ticks on the rods' own effect, never by its top-of-travel relief
    /* #873 critic round 2: on the LATE chain only (dawdle_9's climb, ctx.late) the rods arrive at 600 or more and the water at or
     * below 580 degF, so step 3 is met on arrival and its card says so ("If CONTROL ROD POSITION already reads 600 or more, go on to
     * step 4."). Never global: on the typical chain the hollow check binds step 3 (injection hold_3_met_on_entry). */
    late_entry_met: ['#3'],
    mistakes: [
      /* critic round 1 H1: a wrong first number, or a big dilution still arriving from the climb, tripped step 2 silently */
      { id: 'typed_835', until_step: 3, kind: 'wrong value', at: '#1', must_complete: true, set: { value: 835 } },
      { id: 'typed_825', until_step: 3, kind: 'wrong value', at: '#1', must_complete: true, set: { value: 825 } },
      { id: 'arriving_837', until_step: 3, kind: 'dilution under way', at: '#1', must_complete: true, set: {},
        setup: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 837 }] },
      { id: 'cold_start', kind: 'late', at: '#1', must_complete: true, set: {},   // critic round 2 M2: hours late, the bank at 620 and the water at 563: step 2's old band stranded it
        setup: [], setup_bank: 621, setup_until: { p: 'tavg_c', op: '<', v: 295 } },
      { id: 'no_insert_2', until_step: 3, kind: 'ignored', at: '#2', must_complete: true, set: { norods: true } },
      { id: 'late_pull_3', kind: 'slow', at: '#3', must_complete: true, set: { delay_s: 5400 } },        // away for 90 plant-min
      { id: 'big_pull_3', until_step: 4, kind: 'overshoot', at: '#3', must_complete: true, set: { wd: 25 } },
      { id: 'no_rods_4', kind: 'ignored', at: '#4', must_complete: true, set: { norods: true } },       // the rods never move in step 4
      { id: 'double_dose_4', kind: 'double press', at: '#4', must_complete: true, set: { value: 805 } },
      { id: 'all_at_once', kind: 'overshoot', at: '#1', set: { value: 605 } },                             // the whole two days' boron in one press
      { id: 'rewind_mid_4', kind: 'rewind mid-step', at: '#4', must_complete: true, set: { rewind_after: 3000 } },
      { id: 'typical_seed7', kind: 'seed', at: '#3', seed: 7, must_complete: true, set: {} },
      { id: 'typical_seed123', kind: 'seed', at: '#3', seed: 123, must_complete: true, set: {} }
    ],
  },
  /* PRESSURE CONTROL (#878). The typical player presses each lettered row when it goes live. PZR PRESS LOW lights 71 plant-s into 50 %
   * spray (seeds 42 / 7 / 123), 43 s after the tile first reads 2200 psi. `final`: every step carries a press. */
  pwr_pressure_control: {
    final: true, steps: {},
    mistakes: [
      { id: 'spray_left_open', kind: 'walks away', at: '#2', want: 'trip_named', set: { policy: 'when', base: 'observe', on: [
        { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_spray', pct: 50 } }] } },
      /* 30 plant-s slow on the OFF: MEASURED margin to the low-pressure warning, no alarm may light in step 2 */
      { id: 'spray_slow_30', kind: 'slow', at: '#2', must_complete: true, forbid: ['pzr_pressure_low'], set: { policy: 'when', base: 'observe', on: [
        { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_spray', pct: 50 } },
        { ins: true, p: 'primary_pressure', op: '<', from_row: 2, then_s: 34, cmd: { action: 'set_spray', pct: 0 } }] } },   /* 30 -> 34: the row ticks 5 psi, 4 s, before the tile reads 2200 */
      /* two plant-minutes slow: the warning the text behind More names lights, the next step still brings the plant back */
      { id: 'spray_late_120', kind: 'slow', at: '#2', must_complete: true, lights: ['pzr_pressure_low'], set: { policy: 'when', base: 'observe', on: [
        { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_spray', pct: 50 } },
        { ins: true, p: 'primary_pressure', op: '<', v: 15.172, then_s: 120, cmd: { action: 'set_spray', pct: 0 } }] } },
      /* OFF at 2215 psi, then MANUAL again as action 2 says */
      { id: 'spray_short', kind: 'short', at: '#2', must_complete: true, set: { policy: 'when', base: 'observe', on: [
        { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_spray', pct: 50 } },
        { ins: true, p: 'primary_pressure', op: '<', v: 15.272, cmd: { action: 'set_spray', pct: 0 } },
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 90, if_text: /If it then stays above 2205 psi, press MANUAL again/, cmd: { action: 'set_spray', pct: 50 } },
        { ins: true, p: 'primary_pressure', op: '<', v: 15.172, after_s: 90, cmd: { action: 'set_spray', pct: 0 } }] } },
      /* OFF once, at 2204 psi, and no second press: inside the row's 5 psi of margin (2026-12-23; the seed 42 strand). Injection press_grade_2200_2 */
      { id: 'spray_off_2204', kind: 'short', at: '#2', must_complete: true, set: { policy: 'when', base: 'observe', on: [
        { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_spray', pct: 50 } },
        { ins: true, p: 'primary_pressure', op: '<', v: 15.196, cmd: { action: 'set_spray', pct: 0 } }] } },
      /* the heaters left on: 20 plant-minutes before AUTO. The relief valve holds pressure; the leg still finishes */
      { id: 'heaters_left_on', kind: 'walks away', at: '#4', must_complete: true, set: { delay_s: 1200 } },
      /* 2200 typed for 2180: 5a stays unmet, so the player reads the ask again and retypes it */
      { id: 'typed_2200_5', kind: 'wrong value', at: '#5', must_complete: true, set: { policy: 'when', base: 'observe', on: [
        { p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_pressure_setpoint', mpa: 15.168 } },
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 180, if_row_unmet: 1, cmd: { action: 'set_pressure_setpoint', mpa: 15.031 } }] } },
      /* a control switched off early: each row's own line is the way back (critic round 2 sweep) */
      { id: 'heaters_off_3', kind: 'too soon', at: '#3', must_complete: true, set: { policy: 'when', on: [
        { p: 'pressure_mpa', op: '>', v: 15.341, cmd: { action: 'set_heater', power_pct: 0 } },
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 400, if_text: /If pressure is not rising, press MANUAL under HEATER again/, cmd: { action: 'set_heater', power_pct: 50 } }] } },
      /* `must_fire`: how many of the listed presses the player must have made. The drift alone brings pressure down in the end, so completing does not show that the card's line was read */
      { id: 'spray_off_5', kind: 'wrong key', at: '#5', must_complete: true, must_fire: 2, set: { policy: 'when', on: [
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 1, cmd: { action: 'set_spray', pct: 0 } },
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 200, if_text: /AUTO is not lit under SPRAY\. Press it/, cmd: { action: 'set_spray', auto: true } }] } },
      { id: 'heaters_off_6', kind: 'wrong key', at: '#6', must_complete: true, must_fire: 2, set: { policy: 'when', on: [
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 60, cmd: { action: 'set_heater', power_pct: 0 } },
        { p: 'pressure_mpa', op: '>', v: 0, after_s: 300, if_text: /AUTO is not lit under HEATER\. Press it/, cmd: { action: 'set_heater', auto: true } }] } },
      { id: 'rewind_mid_3', kind: 'rewind mid-step', at: '#3', must_complete: true, set: { rewind_after: 120 } },
      { id: 'typical_seed7', kind: 'seed', at: '#3', seed: 7, must_complete: true, set: {} },
      { id: 'typical_seed123', kind: 'seed', at: '#3', seed: 123, must_complete: true, set: {} },
    ],
  },
  /* STEAM GENERATOR LEVEL (#878), from 50_percent. The typical player presses each lettered row when it goes live. */
  pwr_sg_level: {
    final: true,
    steps: {   /* the second press of a step waits for the row before it, as the card's lettered order does */
      /* MAN sends what the BOARD sends (pwr_board_wiring imrsgjuh7l0): the pump speed as it stands, never a clean 50 */
      '#1': { policy: 'when', base: 'observe', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 2, cmd: 'board_feed_man' },
        { p: 'sg_level_pct', op: '>', v: 0, after_row: 1, after_row_s: 2, cmd: { action: 'set_feed_pump_speed', pct: 50 } }] },
      '#6': { policy: 'when', on: [{ p: 'sg_level_pct', op: '>', v: 0, after_row: 3, cmd: { action: 'set_load_rate', mwe_per_min: 5 } }] },
      '#3': { policy: 'when', on: [{ p: 'sg_level_pct', op: '>', v: 0, after_row: 2, cmd: { action: 'set_feed_pump_speed', pct: 50 } }] },
      '#4': { policy: 'when', on: [{ p: 'mwe_output', op: '>', v: 0, after_row: 1, cmd: { action: 'set_load_target', mwe: 60 } }] },
    },
    mistakes: [
      /* FEED LEFT SHORT at half load: 450 gpm against 500, nobody back */
      { id: 'feed_left_short', kind: 'walks away', at: '#3', want: 'trip_named', set: { policy: 'observe' } },
      /* two plant-minutes late on the 500 in step 3 */
      { id: 'feed_late_500', kind: 'slow', at: '#3', must_complete: true, set: { policy: 'when', base: 'observe', on: [
        { p: 'sg_level_pct', op: '>', v: 0, cmd: { action: 'set_feed_pump_speed', pct: 55 } },
        { p: 'sg_level_pct', op: '>', v: 64.5, then_s: 120, cmd: { action: 'set_feed_pump_speed', pct: 50 } }] } },
      /* 550 left in until the high-level alarm lights at 75 %, then only what the card's face says: 500, and on to step 4 */
      { id: 'feed_high_75', kind: 'slow', at: '#3', must_complete: true, lights: ['sg_level_high'], set: { policy: 'when', base: 'observe', on: [
        { p: 'sg_level_pct', op: '>', v: 0, cmd: { action: 'set_feed_pump_speed', pct: 55 } },
        { p: 'sg_level_pct', op: '>', v: 75.5, cmd: { action: 'set_feed_pump_speed', pct: 50 } }] } },
      /* the load goes up and AUTO comes 90 plant-s after the level reads 60 */
      { id: 'auto_late_90', kind: 'slow', at: '#5', must_complete: true, forbid: ['sg_level_low'], set: { delay_s: 90 } },
      /* LOAD pressed late at step 6, then 60 s to notice Continue: the flat wait before the press must not count toward settled */
      { id: 'load_late_30', kind: 'slow', at: '#6', must_complete: true, ack_s: 60, set: { delay_s: 30 } },
      { id: 'load_late_150', kind: 'slow', at: '#6', seed: 907, must_complete: true, ack_s: 60, set: { delay_s: 150 } },
      /* MAN pressed 15 s in, while half load's feed transient is still moving, and the 500 typed 20 s after that */
      { id: 'man_late_15', kind: 'slow', at: '#1', seed: 1, must_complete: true, ack_s: 60, set: { policy: 'when', base: 'observe', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 15, cmd: 'board_feed_man' },
        { p: 'sg_level_pct', op: '>', v: 0, after_row: 1, after_row_s: 20, cmd: { action: 'set_feed_pump_speed', pct: 50 } }] } },
      { id: 'auto_never', kind: 'walks away', at: '#5', want: 'trip_named', set: { policy: 'observe' } },
      /* #878 critic round 2: an early or wrong press that leaves a healthy plant must not strand the leg */
      { id: 'load_cut_5', kind: 'too soon', at: '#5', must_complete: true, ack_s: 60, set: { policy: 'when', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 90, cmd: { action: 'set_load_target', mwe: 50 } }] } },
      { id: 'load_cut_lit_5', kind: 'too soon', at: '#5', must_complete: true, ack_s: 60, set: { policy: 'when', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_row: 4, after_row_s: 5, cmd: { action: 'set_load_target', mwe: 50 } }] } },
      /* AUTO two plant-minutes late with the load already back down: the level runs on to 70 % with Continue lit */
      { id: 'load_cut_first_5', kind: 'wrong order', at: '#5', seed: 11, must_complete: true, ack_s: 60, set: { policy: 'when', base: 'observe', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 130, cmd: { action: 'set_load_target', mwe: 50 } },
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 131, cmd: { action: 'set_feed_coupled', active: true } }] } },
      { id: 'load_65_4', kind: 'wrong value', at: '#4', must_complete: true, set: { policy: 'when', on: [
        { p: 'mwe_output', op: '>', v: 0, after_row: 1, cmd: { action: 'set_load_target', mwe: 65 } }] } },
      /* critic round 3: a mistake put right must take its relief down again. `own`: that row ticks on its own grading */
      { id: 'load_65_fixed_5', kind: 'corrected', at: '#5', must_complete: true, own: { step: 5, row: 3 }, set: { policy: 'when', on: [
        { p: 'mwe_output', op: '>', v: 0, after_s: 2, cmd: { action: 'set_load_target', mwe: 65 } },
        { p: 'mwe_output', op: '>', v: 0, after_s: 20, cmd: { action: 'set_load_target', mwe: 60 } }] } },
      { id: 'auto_tapped_4', kind: 'corrected', at: '#4', must_complete: true, own: { step: 4, row: 3 }, set: { policy: 'when', on: [
        { p: 'mwe_output', op: '>', v: 0, after_s: 2, cmd: { action: 'set_feed_coupled', active: true } },
        { p: 'mwe_output', op: '>', v: 0, after_s: 10, cmd: { action: 'set_feed_pump_speed', pct: 50 } },
        { p: 'mwe_output', op: '>', v: 0, after_s: 14, cmd: { action: 'set_load_target', mwe: 60 } }] } },
      { id: 'auto_early_4', kind: 'too soon', at: '#4', must_complete: true, set: { policy: 'when', on: [
        { p: 'mwe_output', op: '>', v: 0, after_row: 1, cmd: { action: 'set_load_target', mwe: 60 } },
        { p: 'mwe_output', op: '>', v: 58.5, then_s: 5, cmd: { action: 'set_feed_coupled', active: true } }] } },
      { id: 'feed_matched_4', kind: 'wrong response', at: '#4', must_complete: true, set: { policy: 'when', on: [
        { p: 'mwe_output', op: '>', v: 0, after_row: 1, cmd: { action: 'set_load_target', mwe: 60 } },
        { p: 'mwe_output', op: '>', v: 58.5, then_s: 10, cmd: { action: 'set_feed_pump_speed', pct: 60 } }] } },
      /* 45 typed for 50: 6a stays unticked, so the player reads the ask again and retypes it */
      { id: 'load_45_6', kind: 'wrong value', at: '#6', must_complete: true, set: { policy: 'when', base: 'observe', on: [
        { p: 'mwe_output', op: '>', v: 0, cmd: { action: 'set_load_target', mwe: 45 } },
        { p: 'mwe_output', op: '>', v: 0, after_s: 180, if_row_unmet: 1, cmd: { action: 'set_load_target', mwe: 50 } },
        { p: 'mwe_output', op: '>', v: 0, after_row: 3, cmd: { action: 'set_load_rate', mwe_per_min: 5 } }] } },
      /* the row's own "Type 450 again" / "Type 550 again" / "Press AUTO again" line is the way back */
      { id: 'auto_early_2', kind: 'wrong key', at: '#2', must_complete: true, set: { policy: 'when', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 40, cmd: { action: 'set_feed_coupled', active: true } },
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 240, if_text: /Type 450 in the SG FEED box/, cmd: { action: 'set_feed_pump_speed', pct: 45 } }] } },
      { id: 'feed_500_early_3', kind: 'too soon', at: '#3', must_complete: true, set: { policy: 'when', on: [
        { p: 'sg_level_pct', op: '>', v: 62, cmd: { action: 'set_feed_pump_speed', pct: 50 } },
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 300, if_text: /Type 550 in the SG FEED box/, cmd: { action: 'set_feed_pump_speed', pct: 55 } },
        { p: 'sg_level_pct', op: '>', v: 0, after_row: 2, cmd: { action: 'set_feed_pump_speed', pct: 50 } }] } },
      { id: 'man_again_5', kind: 'wrong key', at: '#5', must_complete: true, set: { policy: 'when', on: [
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 20, cmd: { action: 'set_feed_pump_speed', pct: 60 } },
        { p: 'sg_level_pct', op: '>', v: 0, after_s: 300, if_text: /AUTO is not lit on the SG FEED card\. Press AUTO/, cmd: { action: 'set_feed_coupled', active: true } }] } },
      /* cuts feed on the swell, the mistake step 4's background names, then AUTO */
      { id: 'cut_on_swell', kind: 'wrong response', at: '#4', must_complete: true, set: { policy: 'when', on: [
        { p: 'mwe_output', op: '>', v: 0, after_row: 1, cmd: { action: 'set_load_target', mwe: 60 } },
        { p: 'mwe_output', op: '>', v: 58.5, cmd: { action: 'set_feed_pump_speed', pct: 40 } }] } },
      /* RATE left as it stood: LOAD typed first, RATE when the card still asks */
      { id: 'load_before_rate', kind: 'wrong order', at: '#4', must_complete: true, set: { policy: 'when', base: 'observe', on: [
        { p: 'mwe_output', op: '>', v: 0, cmd: { action: 'set_load_target', mwe: 60 } },
        { p: 'mwe_output', op: '>', v: 0, after_s: 20, cmd: { action: 'set_load_rate', mwe_per_min: 30 } }] } },
      { id: 'rewind_mid_3', kind: 'rewind mid-step', at: '#3', must_complete: true, set: { rewind_after: 60 } },
      { id: 'typical_seed1', kind: 'seed', at: '#4', seed: 1, must_complete: true, set: {} },
      { id: 'typical_seed7', kind: 'seed', at: '#4', seed: 7, must_complete: true, set: {} },
      { id: 'typical_seed99', kind: 'seed', at: '#4', seed: 99, must_complete: true, set: {} },
      { id: 'typical_seed123', kind: 'seed', at: '#4', seed: 123, must_complete: true, set: {} },
      { id: 'typical_seed2024', kind: 'seed', at: '#4', seed: 2024, must_complete: true, set: {} },
    ],
  },
  pwr_lower_power: {
    chain_steps: { '#1': { policy: 'seq', cmds: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 'chem+30' }] } },   // #879: from the climb the card's number is 30 ppm above BORON CHEM
    /* #942 (2026-12-18): step 5 also forbids COOLDOWN RATE HI. MEASURED, typical route on the old card (10 taps after the cuts, then 5):
     * -94.6 / -107.8 / -106.4 degF/hr at seeds 42 / 7 / 123, the alarm (-100) raised at 7 and 123; on 3 and 3 (the card since #942):
     * -77.2 / -81.4 / -77.4, rewind_mid_load50 -87.7, every route complete. overinsert_5 (60 taps at once) raises it honestly and allows it by name. */
    forbid_raise: { '#2': LP_FORBID, '#3': LP_FORBID, '#4': LP_FORBID, '#5': LP_FORBID.concat(['cooldown_rate_high']) },   /* 5 steps since #825 (old step 3 merged into 2) */
    /* step 2's relation row (relations plan, 2026-10-15) must tick ON ITS OWN on the typical route, never by its
     * row-level `overtaken` (that relief is for the player who drives rods ahead of the load: rods_lead_2) */
    own_row: { step: 2, row: 1 },   /* the relation row is 2a's HEAD since #825 (was the third row, a cont of 2b) */
    after_s: 600, after_floor_F: 547,   // 2026-12-11: ten plant-minutes untouched after the last tick (verdict `after`)
    peak_check: true,   // 2026-09-26: "under about N °F" in a step's note is graded (verdict `peak`)
    latch_check: ['tavg_c'],   // #825: a latching one-sided row on these params must not be crossed back after it ticks (verdict `latch`)
    /* #825 critic rounds 1-2: ...nor tick inside the heat-arrival window of a LOAD cut. MEASURED by the critic, Tavg peak delay
     * after each 5 MWe cut, cuts 300 plant-s apart, no inserts: step 2 63/38/51/53/35 s; step 3 46/38/37/35/98 s (the 98 is
     * 55 -> 50 MWe); step 4 80/82/78/74 s; step 5 75/74/64 s. 110 covers the 98 with margin and stays under the card's own
     * 120 s `stopped` wait (the harness sees a cut up to a broadcast late, so 120 itself could flag the shipped form). */
    latch_heat_s: 110,
    /* 2026-09-25 (layman pass 4; pace ruled "about 3 steps, one plant-minute apart" the same day,
     * workbench-h): "insert at MED in pulls of about 3 steps, one plant-minute apart, until AVG
     * COOLANT TEMPERATURE is back in its band" — the player stops at the first
     * read inside the row's edge (1 degF under it), as the reviewer did. */
    steps: {
      /* LAYMAN PASS 7 (2026-09-26) S-5: 2a/2b walk LOAD down 5 MW a plant-minute with 3-step inserts
       * whenever the tile reads above 577 degF; the alarms that one 25 MW cut raised are forbidden */
      /* #959 (2026-12-18): LOAD is TYPED ONCE per step and walks at the turbine card's RATE, 5 MWe/min (`step` = the whole drop).
       * MEASURED, chain:climb seed 42: the one entry and the old 5 MW-a-plant-minute stair give the same plant to the decimal (the
       * reference walks at 5 MWe/min either way), so the stair routes below stay as players who type in stages. */
      '#2': { policy: 'load_stair', from: 100, to: 75, step: 25, wait_s: 60, ins_above: 577, pull: 3, dwell: 60 },
      /* OWNER RULING 2026-09-26 ("Walk them too"): 4-6 walk LOAD the same way, 5 MW a plant-minute,
       * 5-step inserts (3 until #879) whenever the tile reads above the band top the step's c row names, and the
       * inserts go on after the last cut until it reads under it (c). The OLD one-cut routes are
       * the injections `lower_load_step4/5/6` below (retired 2026-09-27: one cut is harmless on the TAVG-mode chain). */
      /* #825: the old step 3 (the trim after the 75 MW stair) is 2b now -- '#2's load_stair already goes on inserting
       * while the tile reads above 577 degF after the last cut -- so 4-6 renumber to 3-5. */
      '#3': { policy: 'load_stair', from: 75, to: 50, step: 25, wait_s: 60, ins_above: 569, pull: 5, dwell: 60 },
      /* #959: 4 at 8 taps (was 5) and 5's walk rule -- 4 taps every half plant-minute while LOAD walks and the tile reads 554 or
       * more, then 3 a plant-minute at 557 -- because without C-7 the dump no longer carries the chain's heat: at 5 / 3 taps the
       * four chains raised SG PRESS HIGH in 4 and 5 (chain:climb 573.4 / 565.5 degF peaks). Numbers: the card's notes. */
      /* #959 round 2 (coordinator lifted "no RATE change"): RATE 2 MW/min for 4 and 5, 5 taps at 562 in 4, 4 taps a plant-minute at
       * 555 in 5 (one rule, no half-minute). MEASURED seed 42 [7]: chains' step-5 steam 1005-1009 psia (was 1032-1056 at RATE 5 with
       * the half-minute taps), typical step-5 low -42 [-44] degF/hr (was -90 [-91]); RATE 3 raised SG PRESS HIGH on all four chains. */
      '#4': { policy: 'load_stair', from: 50, to: 30, step: 20, wait_s: 60, ins_above: 562, pull: 5, dwell: 60, rate: 2 },
      '#5': { policy: 'load_stair', from: 30, to: 15, step: 15, wait_s: 60, ins_above: 555, pull: 4, dwell: 60, rate: 2, last: { pull: 4, wd_rate: 5 } },
    },
    mistakes: [
      { id: 'double_load75', kind: 'double press', at: 'cmd:set_load_target', set: { repeat: 2 } },
      /* #825: no lower-power step carries a rod `cmd` since the trim step merged into 2, so the overshoot rides 2's stair:
       * the first insert the card asks for (tile above 577 degF after a cut) taken as 80 steps at once, not 3 taps. */
      { id: 'insert_x2', kind: 'overshoot', at: '#2', set: { policy: 'load_stair', from: 100, to: 75, step: 5, wait_s: 60, ins_above: 577, pull: 80, dwell: 600 } },
      { id: 'rewind_mid_load50', kind: 'rewind mid-step', at: 'cmd:set_load_target:2', set: { rewind_after: 120 } },
      { id: 'typical_seed7', kind: 'seed', at: '#5', seed: 7, must_complete: true, no_watch: true, set: {} },
      { id: 'typical_seed123', kind: 'seed', at: '#5', seed: 123, must_complete: true, no_watch: true, set: {} },   /* WATCHDOG_SPEC §9: the false-positive guard on the third seed */   /* #942: the old card raised COOLDOWN RATE HI on this seed, not on 42 */
      /* RELATIONS PLAN, lower power 2 (2026-10-15): rods driven in ahead of the load, 10 steps every 30 plant-s while the
       * tile reads above 570 degF. MEASURED seeds 42 / 7: power falls with the water COOLING, the relation row never
       * latches, and its row-level `overtaken` (power under 85 %) relieves it at 2.2 plant-min; the step completes at
       * 252 s. Without the relief: a silent strand (lower_no_row_overtaken_2). Inserting with no 570 degF stop instead
       * runs on to a safety injection on low steam pressure, an honest trip the invariant cannot tell apart. */
      /* #825 (owner 2026-11-03: "it saw the temperature was below 577 and check it off before it raised above 577"):
       * the player cuts one plant-minute apart and only starts the trim a further plant-minute after the last cut. */
      { id: 'slow_cut', kind: 'late trim', no_peak: true, no_forbid: true /* he skips the taps that hold SG PRESS HIGH off (#879) */, at: '#2', set: { policy: 'load_stair', from: 100, to: 75, step: 5, wait_s: 60, ins_above: 577, pull: 3, dwell: 60, trim_after_s: 60 },
        override: {
          '#3': { policy: 'load_stair', from: 75, to: 50, step: 5, wait_s: 60, ins_above: 569, pull: 5, dwell: 60, trim_after_s: 60 },
          '#4': { policy: 'load_stair', from: 50, to: 30, step: 5, wait_s: 60, ins_above: 562, pull: 5, dwell: 60, trim_after_s: 60, rate: 2 },
          '#5': { policy: 'load_stair', from: 30, to: 15, step: 5, wait_s: 60, ins_above: 555, pull: 4, dwell: 60, trim_after_s: 60, rate: 2, last: { pull: 4, wd_rate: 5 } } } },
      /* #825 critic round 1: the SLOW CUTTER -- cuts 180 plant-s apart, the card's taps after each cut. The `mwe_output steady`
       * rows of 96fbe70f ticked the trim 10-11 s after such a cut; `stopped` on the LOAD target holds it 120 s. */
      { id: 'slow_cut_180', kind: 'slow cuts', must_complete: true, at: '#2', set: { policy: 'load_stair', from: 100, to: 75, step: 5, wait_s: 180, ins_above: 577, pull: 3, dwell: 60 },
        override: {
          /* `delay_s`: this player reads the new card a plant-minute before the first cut, so the carried watch sees the
           * previous step's last-cut heat arrive on its own */
          '#3': { policy: 'load_stair', from: 75, to: 50, step: 5, wait_s: 180, ins_above: 569, pull: 5, dwell: 60, delay_s: 60 },
          '#4': { policy: 'load_stair', from: 50, to: 30, step: 5, wait_s: 180, ins_above: 562, pull: 5, dwell: 60, delay_s: 60, rate: 2 },   /* #959: the card's RATE and taps */
          '#5': { policy: 'load_stair', from: 30, to: 15, step: 5, wait_s: 180, ins_above: 555, pull: 4, dwell: 60, delay_s: 60, rate: 2, last: { pull: 4, wd_rate: 5 } } } },
      /* #879: the rods driven too far in on the last step, then the card's recovery (WITHDRAW while the tile reads under 547). */
      { id: 'overinsert_5', kind: 'overshoot', at: '#5', forbid_allow: ['cooldown_rate_high'], set: { policy: 'load_stair', from: 30, to: 15, step: 5, wait_s: 60, ins_above: 557, pull: 60, dwell: 1200, wd_below: 547, walk: null } },   /* #959: no walk taps -- the 60 at once is the mistake */
      /* #768 RE-AIMED 570 -> 568 degF (1/T Doppler, owner ruling 2026-11-18). The premise is a player whose rods lead EVERY cut.
       * At 570 on the 1/T plant the water cooled faster (568.8 degF at 3.5 min vs 571.5 linear), so the inserts stopped one pull
       * early (bank 536 vs 526) and the LAST cut, 80 -> 75 MW at 4.27 min, landed on still rods: power -4.2 points with Tavg
       * +1.6 degF inside 60 s, the relation honestly met at 4.75 min -- lower_no_row_overtaken_2 went BLIND (complete). MEASURED,
       * seed 42, at 568: bank 526 at the last cut on the 1/T plant (the linear route's own 570 profile), base completes on the
       * relief at 2.25 min on BOTH terms (bank 526 / 516); without the relief, strand at step 2 on BOTH; lower_latch_old_form red. */
      /* #959 RE-AIMED 566 -> 564 degF: on the walked load the 566 player stopped inserting at bank ~526 while LOAD still walked, the
       * water warmed as power fell and the relation was honestly met -- lower_no_row_overtaken_2 went BLIND (completes, 28.4 plant-min).
       * MEASURED seed 42: at 564 the rods lead the whole walk (90 steps, Tavg 559-580 degF, no step-2 alarm), the base completes on the
       * relief, 29.6 plant-min; without the relief it strands at step 2 (so do 562 / 558 / 554, with COOLDOWN RATE HI on the base). */
      /* #965 strand sweep, item 5: LOAD typed 15 instead of 75; the player retypes 75 when 2b's notice says so. INJECTION: the
       * pre-sweep content (no notice) -> the trigger never fires, step 2 strands silently. */
      /* THE WATCHDOG'S LOAD ROUTE (WATCHDOG_SPEC §8/§9; #965 sweep 5): the same typo; `lower.load_target` (LOAD >= 73, fixable, armed from row 0)
       * must be up within grace_s plus one broadcast and be the only watch; the player types 75 and presses Enter as the message says, it
       * turns to "Fixed", and the leg COMPLETES. The card's own strand notice is NOT used: the player acts on the watchdog.
       * INJECTION: `lower.load_target`'s `v` lowered to 0 -> `watch_raised` reds. */
      { id: 'load15_watch', kind: 'typo, then fix (watchdog)', at: '#2', must_complete: true, seed: 3,   /* OUTPUT at 32.0 MW on its way to 30 ticks and lets go for 1 to 3 plant-seconds on three of eight seeds before 2026-12-24 (7, 2, 5) and on 42 too once step 1 ticked a tick later (`exact`): MEASURED, no part of what this route is for */
        watch: { id: 'lower.load_target', kind: 'fixable', step: 2, grace_s: 30, hl: 'Load Setpoint', fix: 'Type 75 in LOAD and press Enter', exact: true },
        on_watch: { id: 'lower.load_target', cmd: { action: 'set_load_target', mwe: 75 } },
        set: { policy: 'when', base_spec: { policy: 'load_stair', from: 100, to: 15, step: 85, wait_s: 60, ins_above: 577, pull: 3, dwell: 60 }, on: [] } },
      { id: 'load15_at_2', kind: 'typo', at: '#2', must_complete: true,
        set: { policy: 'when', base_spec: { policy: 'load_stair', from: 100, to: 15, step: 85, wait_s: 60, ins_above: 577, pull: 3, dwell: 60 },
          on: [{ if_notice: true, p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_load_target', mwe: 75 } }] } },
      { id: 'rods_lead_2', kind: 'wrong order', at: '#2', set: { policy: 'load_stair', from: 100, to: 75, step: 5, wait_s: 60, ins_above: 564, pull: 10, dwell: 30 } },   // 568 -> 566 (#870): at 568 the no-relief mutant stranded on seeds 42 / 7 but completed on 123 ALREADY ON develop (the relation row caught noise as OUTPUT arrived), and one tick's shift flipped 42; at 566 it strands on 42 / 7 / 123 / 1
    ],
  },
  pwr_shutdown: {
    /* #880: the typical player reads each card before acting -- a minute on step 2 (LOAD 0 since #880, the scram's step
     * before). On the old card (LOAD 0, then the scram) that minute lifted an SG safety valve: MEASURED, low_power seed 42,
     * steam 986 -> 1090 psig, the safety open from 47 s after LOAD 0 to 8 s after a scram at 60 s; a scram inside ~45 s
     * lifted nothing. `no_lift` grades every route. */
    no_lift: true,
    steps: { '#1': { delay_s: 30 }, '#2': { delay_s: 60 } },
    // chained, the dump has been in AUTO / PRESS since the heatup's step 13, so 3a is true on
    // arrival (layman pass 4). The step is no longer: 3c's SG PRESS 1015-1025 psi row
    // (2026-09-25 bring-down) holds it until the pressure comes down from 1043 psi (34 s,
    // measured on this chain), so `chain_entry_met: ['#3']` came out and the hollow check binds.
    // #880: since the scram comes first SG PRESS is already inside 3c's band at step 3's entry on the typical
    // route (7.059 MPa, about 1024 psia, met 0.00 min in); 3a (AUTO) is what holds the step there.
    mistakes: [
      /* #880: the old card's order, done back to back (LOAD 0 first, the scram at once): the dump is shut until the trip,
       * but nothing lifts inside ~45 s. Replaces `scram_early` (the scram pressed early on the LOAD step). */
      { id: 'load_first', kind: 'wrong order', at: '#1', set: { policy: 'seq', cmds: [
        { action: 'set_load_target', mwe: 0 }, { action: 'scram' }] } },
      { id: 'double_scram', kind: 'double press', at: 'cmd:scram', set: { repeat: 2 } },
      { id: 'rewind_mid_dumps', kind: 'rewind mid-step', at: 'cmd:set_steam_dump', set: { rewind_after: 30 } },
      // Step 3's row grades the dump MODE since 2026-09-24 (owner ruling "Grade the mode"): the
      // step must WAIT for the AUTO press, not tick on the lamp. A player who reads for two
      // plant-minutes before pressing: step 3 held unmet (TAVG) until the press, then completes.
      { id: 'dump_auto_late', kind: 'press late', at: 'cmd:set_steam_dump', set: { delay_s: 120 } },
    ],
  },
  pwr_cooldown: {
    /* OWNER RULING, 2026-09-25, selected "Re-pace to stay under": the card's own route must not raise
     * Cooldown Rate High; then "Middle ground" (thinner margin, less time): 95 = the -55.6 degC/hr
     * (100 degF/hr) setpoint less a 5 degF/hr margin. */
    rate_max_F_hr: 95,
    /* #882: the limit step 11 promises ("inside the 100 °F per hour limit"), graded on true Tavg over any trailing hour on
     * every route (`v.rate_hour`). MEASURED 2026-12-14: typical and four completing mistakes 85.0-85.2 degF (step 11, the RHR
     * phase), pressure_sp_ramped 60.0 (step 4, trips). Injection `cooldown_dump_doubled` reddens it.
     * MEASURED 2026-12-21 (lane/prot, #848): pressure_sp_ramped no longer trips — its step-4 trip was SI on low steam
     * pressure after ONE noise sample above P-11 (true pressure 1965 psia, P-11 1972) revoked the standing SI block; with
     * the 2.0 s P-11 confirmation the block stands and the route completes, 85.4 degF (step 11), 368.5 psia at the end. */
    rate_hour_max_F: 100,
    /* the tile MARGIN is graded from step 4, the first step that cools: on the chain the cooldown
     * opens on the shutdown's scram transient, tile -96.9 degF/hr during step 1 (boration only,
     * measured 2026-09-25, alarm not raised). A RAISED rate alarm fails at any step. */
    rate_from_step: 4,
    /* #807 review item 4 (2026-09-26): the leg ends under the RHR suction interlock, 2.76 MPa (400 psia).
     * MEASURED: typical 182-196 psia; the spray shut at step 11's entry and never reopened, 453.7 psia --
     * the leg still COMPLETES (the "step 15 strands" in the step's own record did not reproduce here) */
    end_psia_max: 400,
    /* #973 (2026-12-23): and not under the pressure the next coolant-pump start needs, "at least 320 psig" (WTSM 19, ML11223A342, p. 19-3) =
     * 335 psia. Typical route only (a late spray-off is a named mistake). MEASURED 374 / 371 / 375, seeds 42 / 7 / 1. */
    end_psia_min: 335,
    /* step 4's relation row (relations plan, 2026-10-15) must tick on its own grading: it is a `cont` with no relief,
     * so this pins that the card's own route reaches it (MEASURED own tick 17.6 plant-min in, SG PRESS 881 psia) */
    own_row: { step: 4, row: 4 },
    /* LAYMAN PASS 6 (2026-09-26) S-5: a player who reads the board every 4 s of WALL at the
     * card's own speed (the `when` triggers below poll at 4 s x the rung) must catch step 11's
     * spray-off before the alarm. At 600x that is one read every 40 plant-minutes, and pass 6
     * pressed OFF at 19 °F, pressure 16 psi — which is also what handed the next heatup S-2. */
    forbid_raise: { '#11': ['subcooling_low', 'ltop_porv_lift'] },   /* the relief, 2026-12-22: it lifted 8 to 15 times on the chained plant while the pressurizer's steel stayed hot (#855) */
    // 12 ("Press OFF under SPRAY ..., if step 11 has not already"): the typical route shut the spray in
    // step 11 on its SUBCOOLING MARGIN line (layman pass 5), so 12 is met on arrival
    entry_met: ['#12'],
    // "Lower SET PZR PRESSURE to 1900 psi": one entry, not the replay's ramp. Ramped, the step
    // ticks at 13.6 MPa with the setpoint still mid-ramp and the player moves on (measured
    // 2026-09-24: the SI low-steam-pressure trip at step 4, 1951 psia).
    // "Raise HX SPLIT to 12 %" (step 11): the player types 12 once, not the replay's 7 -> 12 ramp
    // across the whole hold (2026-09-24, the step 11 reword was measured on this route: COOLDOWN
    // RATE tile peak -106 degF/hr at +27 min, Mode 5 in 100 plant-min; the ramp peaks -83).
    steps: { 'cmd:set_pressure_setpoint': { policy: 'final' }, 'cmd:set_pressure_setpoint:2': { policy: 'final' },
             /* step 11 as its note reads since the re-pace (2026-09-25): HX SPLIT 11 % typed once (8 % until #864 re-sized the exchanger, 9 % until 2026-10-02, #818 package G); the rate-alarm fallback 6 -> 8 % with it
              * (`final`); if COOLDOWN RATE runs past 100 degF/hr (-55.6 degC/hr, the alarm), lower HX
              * SPLIT (never fires on this route: tile peak -85.1 standalone, -85.7 chained, 2026-10-02; re-measured 2026-12-14, #882: -92.3 to -94.0 standalone on every completing route, seeds 42/7/123, -84.1 to -86.4 chained -- 1.0 degF/hr inside rate_max_F_hr at worst, never over); if SUBCOOLING MARGIN falls below 20
              * degF (11.1 degC, the alarm), SPRAY OFF. */
             /* pass 6: the spray trigger's threshold is READ FROM THE CARD (`from_text`), and every
              * trigger is polled at 4 s of wall x the speed the card has set (`poll_wall_s`) */
             /* 2026-12-22 (chained layman S-1): the split is STEERED by COOLDOWN RATE from 11b on (`COOL11_STEER`, the card's own sentence). */
             'cmd:set_rhr_hx:2': { policy: 'when', base_spec: { policy: 'final', no_rows: true }, poll_wall_s: 4, steer: COOL11_STEER, on: [
               { ins: true, p: 'primary_pressure', op: '<', from_text: /Leave the spray on until PRIMARY PRESSURE reads below (\d+) psi/, psi: true, if_row_met: 2, cmd: { action: 'set_spray', open: false } }] },
             /* step 6 (2026-09-25 bring-down): the spray is no longer a row `cmd` (a press-latched
              * `~` row flashed off while the flow ramped), so the player's two presses are named:
              * HEATER OFF, then SPRAY MANUAL at 50 %, one per tick. */
             'cmd:set_heater': { policy: 'seq', cmds: [{ action: 'set_heater', power_pct: 0 }, { action: 'set_spray', open: true, pct: 50 }] },
             /* step 4 ONE ENTRY since 2026-09-28 (OWNER RULING, the automatic ramp — quoted on
              * pwr2_dumpctl.js RAMP): the player types 120 psi once and the controller walks the
              * working setpoint down at its fixed cooldown rate. The 2026-09-25 stair (50/25/15 psi
              * every 6 plant-minutes, 34 entries) is retired with the card that asked for it. */
             'cmd:set_steam_dump_setpoint': { policy: 'final', stated_max_min: 240 } },
    mistakes: [
      { id: 'pressure_sp_ramped', kind: 'press early', at: 'cmd:set_pressure_setpoint', set: { policy: 'default' } },
      { id: 'hpi_before_blocks', kind: 'wrong order', at: 'cmd:set_trip_block', set: { policy: 'seq', order: [2, 0, 1] } },
      { id: 'double_rhr', kind: 'double press', at: 'cmd:set_rhr', set: { repeat: 2 } },
      { id: 'rewind_mid_dump_sp', kind: 'rewind mid-step', at: 'cmd:set_steam_dump_setpoint', set: { rewind_after: 1800 } },
      /* #973: the player who presses OFF 130 psi late, at 200 psi, not the card's 330. Ends lower (243 psia), harmless. */
      { id: 'spray_off_late', kind: 'press late', at: 'cmd:set_rhr_hx:2', must_complete: true, no_forbid: true, set: {
        policy: 'when', base_spec: { policy: 'final', no_rows: true }, poll_wall_s: 4, on: [
          { ins: true, p: 'tavg_rate', op: '<', v: -55.6, cmd: { action: 'set_rhr_hx', pct: 8 } },
          { ins: true, p: 'primary_pressure', op: '<', v: 1.379, if_row_met: 2, cmd: { action: 'set_spray', open: false } }] } },
      /* #807 review item 4 (2026-09-26): spray OFF pressed at step 11's ENTRY (what the old card's
       * pulsing OFF invited), then 11b's own note two plant-minutes later -- "If OFF is already lit
       * under SPRAY, press MANUAL under SPRAY with its box at 50 %" -- then the typical 30 degF shut.
       * Injection `spray_row_old_11` is the old one-row form on this same route. */
      { id: 'spray_off_at_entry', kind: 'press early', at: 'cmd:set_rhr_hx:2', set: {
        base_spec: { policy: 'seq', cmds: [{ action: 'set_spray', open: false }, { action: 'set_rhr_hx', pct: 11 }] },
        on: [{ ins: true, p: 'tavg_rate', op: '<', v: -55.6, cmd: { action: 'set_rhr_hx', pct: 8 } },
             { ins: true, p: 'primary_pressure', op: '<', from_text: /Leave the spray on until PRIMARY PRESSURE reads below (\d+) psi/, psi: true, if_row_met: 2, cmd: { action: 'set_spray', open: false } },
             { p: 'spray_flow_pct', op: '<', v: 1, after_s: 120, if_text: /OFF is lit under SPRAY\. Type 50/, cmd: { action: 'set_spray', open: true, pct: 50 } }] } },
      /* #965 strand sweep, item 1a: step 7's isolation 8 WALL-seconds late, at 60x, riding the player's speed holds. Before the
       * falling-pressure hold the clock stayed at 60x through the window: 480 plant-s late, tanks 95.96 %, 13c never met.
       * Now the hold drops the clock to 1x as pressure falls below 1615 psi with the valve open, so 8 wall-s is 8 plant-s.
       * INJECTION: the pre-sweep pwr2_engine.js (no falling half) -> ends on 13c's named strand, `must_complete` red. */
      { id: 'acc_close_late_wall8', kind: 'press late', at: 'cmd:close_accumulator_valve', must_complete: true, speed_holds: true, speed_resync: true,
        set: { delay_wall_s: 8, at_speed: 60 } },
      /* item 1b: the same isolation 600 PLANT-s late (holds off: a player away 10 real minutes at 1x is the same plant). The tanks
       * discharge to 82.9 % and nothing refills them; 7a's notice says so while the valve is still open, 13c's names the
       * Rewind. INJECTION: the pre-sweep content (no `strand` on 7a/13c) -> a silent strand at 13, `named_strand` red. */
      { id: 'acc_close_late_600', kind: 'press late', at: 'cmd:close_accumulator_valve', named_strand_step: 13,
        set: { delay_s: 600, at_speed: 60 } },
      /* item 3: spray shut at step 9 (before RHR), and 11b's "If OFF is already lit" note missed; the player acts on 11b's
       * strand notice once AVG COOLANT TEMPERATURE is below 199 degF. INJECTION: the pre-sweep content (no notice) -> the
       * trigger never fires and 11b strands silently (465 plant-min MEASURED by the sweep), the invariant red. */
      /* THE WATCHDOG'S SPRAY ROUTE (WATCHDOG_SPEC §8/§9; #965 sweep 3). THE SLIP IS MADE IN STEP 8, NOT STEP 9: MEASURED (spray_off_at_rhr, seed 42,
       * WR_PEAKS), step 9 lasts 0.1 plant-min and step 10 0.3, so a spray shut at step 9 leaves 24 plant-s inside the watch's window
       * (6b..step 10) against grace_s 30, and the watch retires at step 11 before it can break; step 11b's own notice owns that strand.
       * Here the spray is shut a plant-minute into step 8 (12 plant-min on the spray, 1564 -> 407 psia): `cooldown.spray_until_rhr` (spray flow
       * > 1 %, fixable, armed from 6b, until step 10) must be up within grace_s plus one broadcast and be the only watch; the player types 50,
       * presses Enter, then MANUAL as the message says, it turns to "Fixed", and the leg COMPLETES.
       * INJECTION: `until: 7` on the watch (retired before the slip) -> `watch_raised` reds. */
      { id: 'spray_off_watch', kind: 'spray shut early in step 8, then fix (watchdog)', at: '#8', must_complete: true,
        watch: { id: 'cooldown.spray_until_rhr', kind: 'fixable', step: 6, grace_s: 30, hl: 'Pressurizer Spray — Manual', fix: 'Type 50 in the box under SPRAY, press Enter, then press MANUAL under SPRAY', exact: true },
        on_watch: { id: 'cooldown.spray_until_rhr', cmd: { action: 'set_spray', open: true, pct: 50 } },
        set: { policy: 'when', bound_s: 40000, on: [{ p: 'pressure_mpa', op: '>', v: 0, after_s: 60, cmd: { action: 'set_spray', open: false } }] } },
      /* THE WATCHDOG'S ACCUMULATOR ROUTE (WATCHDOG_SPEC §8/§9; #965 sweep 1): the isolation 600 plant-s late; the tanks empty to 82.9 %, step 7
       * is checked off, and `cooldown.accum_inventory` (rewind, step 7) must be up within grace_s plus one broadcast and be the only watch; the
       * player presses Back to step 7, closes the valve on time this time (`slip_once`), and the leg COMPLETES.
       * INJECTION: `v` lowered to 0 -> `watch_raised` reds. */
      { id: 'acc_close_late_watch', kind: 'press late, then Back to step 7 (watchdog)', at: 'cmd:close_accumulator_valve', must_complete: true,
        watch: { id: 'cooldown.accum_inventory', kind: 'rewind', step: 7, back_step: 7, grace_s: 30, exact: true },
        on_watch: { id: 'cooldown.accum_inventory', cmd: { action: 'rewind_to_step', step: 7 } },
        set: { delay_s: 600, at_speed: 60, slip_once: true } },
      /* the false-positive guard on other seeds (WATCHDOG_SPEC §9): the typical player on seeds 7 and 123 raises no watch */
      { id: 'typical_seed7', kind: 'seed', at: '#1', seed: 7, must_complete: true, no_watch: true, set: {} },
      { id: 'typical_seed123', kind: 'seed', at: '#1', seed: 123, must_complete: true, no_watch: true, set: {} },
      /* #973 critic round 1: two plant-minutes on every lit Continue, three on step 10's. Charging stands at 0 when the pump stops, so a row that graded the FLOW ticked with
       * the spray still on, and step 6's watch said the spray was off. Injections cooldown11_flow_graded, cooldown10_watch_flow. */
      { id: 'pause_2min', kind: 'pauses', at: '#10', must_complete: true, no_watch: true, ack_s: 180, ack_all: 120, end_low: true, set: {},
        /* he presses OFF only while the row still asks for it */
        override: { 'cmd:set_rhr_hx:2': { policy: 'when', base_spec: { policy: 'final', no_rows: true }, poll_wall_s: 4, steer: COOL11_STEER, on: [
          { ins: true, p: 'primary_pressure', op: '<', from_text: /Leave the spray on until PRIMARY PRESSURE reads below (\d+) psi/, psi: true, if_row_met: 2, if_row_unmet: 3, cmd: { action: 'set_spray', open: false } }] } } },
      { id: 'spray_off_at_rhr', kind: 'press early', at: 'cmd:set_rhr', must_complete: true, no_forbid: true,
        set: { policy: 'seq', cmds: [{ action: 'set_spray', open: false }, { action: 'set_rhr', active: true }, { action: 'set_rhr_hx', pct: 7 }] },
        override: { 'cmd:set_rhr_hx:2': { policy: 'when', base_spec: { policy: 'final', no_rows: true }, poll_wall_s: 4, on: [
          { ins: true, p: 'tavg_rate', op: '<', v: -55.6, cmd: { action: 'set_rhr_hx', pct: 8 } },
          { ins: true, p: 'primary_pressure', op: '<', from_text: /Leave the spray on until PRIMARY PRESSURE reads below (\d+) psi/, psi: true, if_row_met: 2, cmd: { action: 'set_spray', open: false } },
          { if_notice: true, p: 'pressure_mpa', op: '>', v: 0, cmd: { action: 'set_spray', open: true, pct: 50 } },
          { after_fired: 2, ins: true, p: 'primary_pressure', op: '<', v: 2.2718, cmd: { action: 'set_spray', open: false } }] } } },
    ],
  },
};

/* ================================ THE CHAIN ============================================== */
/* THE LEGS AS ONE PLANT (2026-09-25, layman pass 4). Every route above reloads its leg's own
 * `from` IC, so each leg is graded on the plant its author measured — and the player who presses
 * "Next: … ▸" gets a different one. Measured on that route: the raise-power leg arrives at 719
 * ppm, not the `low_power` IC's 684, so step 3's dilution is 59 ppm, not 24, and keeps adding
 * reactivity through every stage. One `chain` run drives all six legs on ONE service, each leg on
 * its typical route plus its `chain_steps` (the literal player's gauge-following, where the card
 * says "until"), and reports every leg as `chain:<leg>`. */
/* THE ROUND TRIP (2026-09-25, layman pass 5 S-1): the heatup AGAIN, on the plant the cooldown
 * hands it. Pass 5 stranded there at step 3 -- the shutdown's scram was still latched, WITHDRAW did
 * nothing, and no route reached the seam because the chain stopped at the cooldown's end card. A
 * repeated leg reports as `<leg>#2`, takes `round_entry_met` on top of `chain_entry_met`, and a
 * chain injection names which pass it targets with `pass: 2` (default: the first). */
/* #963 (layman 2026-12-19, S-2 / S-3): two readers of raise power's set rule, routes so the wording stays gated.
 *   literal_pace  "a plant-minute apart" read as ONE tap a plant-minute on every ΔREF row (steps 4-9), unless the card says the
 *                 taps of a set go "in one go" (paceTaps). On the old card it trips on SG LO-LO in step 4 (injection raise_pace_old).
 *   cold_late_6   step 5 entered cold (30 steps in at entry: ΔREF reaches -49 to -52 °F, the layman reached -41 and the issue's
 *                 probe -58), no taps and no letdown cue read for 34 plant-minutes after LOAD 50, then the card's sets. MEASURED
 *                 (seeds 42/7/123/1/2): capped at 8 it completes, PRESSURIZER LEVEL peak 85.2-85.8 % against the 87 % trip; uncapped
 *                 (sets of 13-15, then one big burst) it trips on high pressurizer level at 63.3-63.6 plant-min on all five
 *                 (injection raise_set_uncapped). THIN: 1.2 points on the worst seed. Caps 5 and 6 trip it on low pressurizer
 *                 pressure at 34-37 plant-min, during the wait: their slower step 4 hands step 5 a different plant, not a tap effect.
 *                 2026-12-23-develop-t, without the free 2 plant-minutes at 600x: step 6 checks itself off at 26.3 plant-min with letdown shut, Pressurizer
 *                 Level High lit at 24.6; the rc31 card completed a 25-minute absence on 8 of 8 seeds and tripped in step 7 on 8 of 8 at 30. Step 7
 *                 now carries the LETDOWN line and 34 minutes completes on 8 of 8 (injection raise_7_no_letdown_cue).
 *                 At 40 steps in every cap trips on low pressure in the wait (29.6-30.4 plant-min), so 40 is no route. */
(function () { var R = ROUTES.pwr_raise_power, ov = {};
  Object.keys(R.steps).forEach(function (k) { ov[k] = Object.assign({}, R.steps[k], { literal_pace: true }); });
  /* THE READING PLAYER (2026-12-23-develop-r, critic round 1), graded on real time (`real_s`). Every other route acts the instant a row is live and rides with
   * attention stops off; that player hid step 6's wait to +23 degF and step 7's dropped clock. This one reads each row for `read` s of real time (twice
   * that on a step's first row), answers a reading `react` s late, and keeps the player's own attention stops ON. `reader_slow`: sets 90 plant-s apart.
   * `pause_5` to `pause_8`: 5 plant-minutes on a lit Continue (the card's clock there is 1x); it must stay lit (`flash`). `pause_8` waits 20: unlatched it
   * stayed lit for 5 on 8 of 8 rides and goes dark at 900 s from the menu (seed 123). `pause_7` is red unlatched only on the startup's plant at 5 minutes. */
  var RD8 = { read: 8, react: 3 }, sl = {}; Object.keys(R.steps).forEach(function (k) { sl[k] = Object.assign({}, R.steps[k], { dwell: 90 }); });
  R.mistakes.push({ id: 'reader', kind: 'reads', at: 'cmd:set_load_target:1', must_complete: true, reader: RD8, forbid: ['tavg_dev_high'], set: {} },
    { id: 'reader_slow', kind: 'reads', at: 'cmd:set_load_target:1', must_complete: true, reader: RD8, set: { dwell: 90 }, override: sl },
    { id: 'pause_4', kind: 'pauses', at: '#4', must_complete: true, stays_lit: true, reader: RD8, ack_s: 300, set: {} },   /* on 15 MWe, the 2026-12-23 split's own seam */
    { id: 'pause_5', kind: 'pauses', at: '#5', must_complete: true, stays_lit: true, reader: RD8, ack_s: 300, set: {} },
    { id: 'pause_6', kind: 'pauses', at: '#6', must_complete: true, stays_lit: true, reader: RD8, ack_s: 300, set: {} },
    { id: 'pause_7', kind: 'pauses', at: '#7', must_complete: true, stays_lit: true, reader: RD8, ack_s: 300, set: {} },
    { id: 'pause_8', kind: 'pauses', at: '#8', must_complete: true, stays_lit: true, reader: RD8, ack_s: 1200, set: {} });
  R.mistakes.push({ id: 'literal_pace', kind: 'misread', at: 'cmd:set_load_target:1', must_complete: true, set: { literal_pace: true }, override: ov },
    { id: 'cold_late_6', kind: 'slow', at: 'cmd:set_load_target:3', must_complete: true,
      set: { late_s: 2040, ltdn_late: true, pre: [{ action: 'rod_nudge', group_id: 'control', steps: -30, speed: 'fast' }] } });
})();
var CHAIN = ['pwr_heatup', 'pwr_startup', 'pwr_raise_power', 'pwr_lower_power', 'pwr_shutdown', 'pwr_cooldown', 'pwr_heatup'];
/* HOLD FULL POWER on the plant the climb leaves, then the rampdown on the plant the hold leaves (#932). The full cycle above goes
 * straight from the climb to the rampdown, the card's other button. */
var CHAINS = { chain: CHAIN, hold: ['pwr_raise_power', 'pwr_hold_power', 'pwr_lower_power'],
  /* the climb two plant-hours late (its dawdle_9): the rods near 619, the boron target lowered; only the hold is graded here */
  reader: ['pwr_heatup', 'pwr_startup', 'pwr_raise_power'], reader_slow: ['pwr_heatup', 'pwr_startup', 'pwr_raise_power'],   /* the reading player climbs on the startup's plant */
  pause_5: ['pwr_heatup', 'pwr_startup', 'pwr_raise_power'], pause_7: ['pwr_heatup', 'pwr_startup', 'pwr_raise_power'],
  climb: ['pwr_raise_power', 'pwr_lower_power'],   /* the rampdown straight from the climb, ending there: its ride after completion (`after_s`) */
  hold_late: ['pwr_raise_power', 'pwr_hold_power', 'pwr_lower_power'],
  /* THE BRING-DOWN FROM FULL POWER (2026-12-22, chained layman S-1): the plant a player who starts at Shutdown Part 1 brings to the cooldown.
   * `chain` above reaches the cooldown on a core that ran only a few plant-hours, so it carries 0.2 MW of decay heat at RHR cut-in; this
   * one starts at the `full_power` equilibrium and carries 2.9 MW (MEASURED) -- the only route on which HX SPLIT 11 % could not cool. */
  down: ['pwr_lower_power', 'pwr_shutdown', 'pwr_cooldown'] };
var READ_CHAINS = ['reader', 'reader_slow', 'pause_5', 'pause_7'];
function runChain(mutId, which) {
  var CHAIN = CHAINS[which || 'chain'];
  if (process.env.WR_CHAIN_LEGS) CHAIN = CHAIN.slice(0, +process.env.WR_CHAIN_LEGS);   /* a measurement knob, never the gate: stop after N legs */
  var legs = [], ctx = { chain: true, seed: null }, M = mutId ? MUTATIONS.filter(function (m) { return m.id === mutId; })[0] : null;
  for (var i = 0; i < CHAIN.length; i++) {
    var round = CHAIN.indexOf(CHAIN[i]) < i;
    if (i === 0 && M && M.seed) ctx.seed = M.seed;   /* a chain injection's `seed` (2026-12-21, lower_3_ppl_unnamed): the chain's plant is built on its FIRST leg */
    ctx.round = round; ctx.last = i === CHAIN.length - 1; ctx.late = which === 'hold_late';
    var r = runJob(CHAIN[i], which === 'hold_late' && i === 0 ? 'dawdle_9' : READ_CHAINS.indexOf(which) >= 0 && i === 2 ? which : 'typical', M && (M.leg === CHAIN[i] || (M.legs && M.legs[CHAIN[i]])) && (M.pass || 1) === (round ? 2 : 1) ? mutId : null, ctx);
    ctx = r._ctx; delete r._ctx; r.route = READ_CHAINS.indexOf(which) >= 0 && i === 2 ? which : 'chain'; if (round) r.leg = CHAIN[i] + '#2';
    /* #873: the late climb's plant (dawdle_9) arrives at the hold with the rods near the top (MEASURED bank 609 at hold step 3, the climb
     * needing more rod once the governor valves stopped the turbine overcooling it), where 3a's top-of-travel relief is the card's
     * right answer. `own_row` asserts the TYPICAL plant's 3a ticks on the rods' own effect (injection hold_row_always_overtaken_3);
     * it is not graded on this one. */
    if (which === 'hold_late') r.late_chain = true;
    legs.push(r);
    if (r.result.kind !== 'complete') break;
  }
  return { leg: 'chain', route: which || 'chain', want: CHAIN.length - (which === 'hold_late' ? 1 : 0), chain: which === 'hold_late' ? legs.slice(1) : legs, result: { kind: legs[legs.length - 1].result.kind }, steps: [], flags: [] };
}

/* ================================ INJECTION PROOFS ====================================== */
/* Each re-opens one pwr_startup defect the layman passes found and a later change fixed, on a
 * pool mutated IN THE CHILD (nothing on disk moves), and the gate asserts the named check goes
 * RED on that run. Without these, a harness that could never fail would read the same as one
 * that found nothing. `route` is the route the defect showed on. */
/* #870: the startup as it stood before the boron plan -- step 2's rows at 719 and the pull
 * tops the old landing counts */
function OLD_BORON_STARTUP(P) {
  var st = P.steps[1]; st.cmd.value = 719;
  st.accs.forEach(function (e) { if (e.p === 'boron_target_ppm' || e.p === 'boron_ppm') e.v = 719; });
}
var OLD_BORON_TOPS = { '#5': { policy: 'pull_count', top: 80, tap_wait_s: 30 }, '#6': { policy: 'pull_count', top: 155, tap_wait_s: 30 }, '#7': { policy: 'pull_count', top: 192 } };
/* #878 critic round 1: step 6 as first shipped, a level row that reads steady */
/* an action of a short step, found by its words */
function doOf(P, i, words) { var d = P.steps[i].do.filter(function (q) { return q.t.indexOf(words) >= 0; })[0]; if (!d) throw new Error('step ' + (i + 1) + ' has no action "' + words + '"'); return d; }
function LEVEL_STEADY_6(P) {
  var a = P.steps[5].accs; a[1] = Object.assign({}, a[1], { p: 'sg_level_pct', op: 'steady', v: 0.02, window: 120 });
  delete a[1].hold_s; delete a[1].tol; a.length = 3; delete P.steps[5].replay_then;
}
/* injections on a short step (`do`): `reword` changes the actions a pattern finds (`null` takes them off the card) and throws unless it found `n`;
 * `dropRows` takes rows out and keeps every other action on its own row */
function reword(st, re, to, n) { var k = 0; st.do = st.do.filter(function (d) { if (!re.test(d.t)) return true; k++; if (to === null) return false; d.t = d.t.replace(re, to); return true; });
  if (k !== (n == null ? 1 : n)) throw new Error('injection: ' + re + ' found ' + k + ' times on "' + st.text + '"'); }
function dropRows(st, gone) { var keep = st.accs.map(function (e, i) { return gone(e) ? -1 : i; }).filter(function (i) { return i >= 0; });
  st.accs = keep.map(function (i) { return st.accs[i]; }); st.do = st.do.map(function (d) { return Object.assign({}, d, { rows: d.rows.map(function (r) { return keep.indexOf(r); }).filter(function (r) { return r >= 0; }) }); }).filter(function (d) { return d.rows.length; }); }
/* take a sentence off the action of a short step that says it; an action that is only that sentence goes whole */
function CUT_DO(st, words) { var d = st.do.filter(function (x) { return x.t.indexOf(words) >= 0; })[0]; if (!d) throw new Error('no action says "' + words + '"'); if (d.t === words) st.do.splice(st.do.indexOf(d), 1); else d.t = d.t.replace(words, ''); }
var MUTATIONS = [
  /* HOLD FULL POWER (#932). `P.steps.length` cuts the leg after the step under test: the rest is the typical route's. */
  { id: 'hold_row_always_overtaken_3', leg: 'pwr_hold_power', route: 'typical', expect: 'own_row',
    why: 'step 3 relation row relieved whatever the rods do: it never ticks on the water warming',
    mutate: function (P) { P.steps[2].accs[0].overtaken.v = 0; P.steps.length = 3; } },
  /* #873 critic round 2: step 3 is declared met on arrival ONLY on the late chain (late_entry_met). On the typical plant a step 3 met on
   * entry is still hollow: this makes all three rows true at entry and the check must see it. */
  { id: 'hold_3_met_on_entry', leg: 'pwr_hold_power', route: 'typical', expect: 'hollow',
    why: 'hold step 3 true on arrival on the typical plant: late_entry_met must not leak out of the late chain',
    mutate: function (P) { var a = P.steps[2].accs; a[0].overtaken.v = 0; a[1].v = 0; a[2].v = 400; P.steps.length = 3; } },
  { id: 'hold_3_met_on_entry_chain', chain: 'hold', leg: 'pwr_hold_power', route: 'chain', expect: 'hollow',   /* the same, on chain:hold (ctx.chain, not ctx.late) */
    why: 'hold step 3 true on arrival on the typical chain:hold: late_entry_met must not leak onto it',
    mutate: function (P) { var a = P.steps[2].accs; a[0].overtaken.v = 0; a[1].v = 0; a[2].v = 400; } },
  { id: 'hold_no_insert_2', leg: 'pwr_hold_power', route: 'typed_835', expect: 'must_complete',
    why: 'step 2 without its INSERT line (as first built): 835 typed in step 1 trips the reactor',
    mutate: function (P) { var st = P.steps[1]; reword(st, /hold INSERT/, null); var e0 = st.accs[0]; dropRows(st, function (e) { return e === e0; }); st.do.push({ t: 'Wait. Leave the rods.', rows: [0, 1] }); } },
  { id: 'hold_cold_band_2', leg: 'pwr_hold_power', route: 'cold_start', expect: 'must_complete',
    why: "step 2 as first built, its temperature row two-sided and no word on a cold plant: it strands there",
    mutate: function (P) { var e = P.steps[1].accs[2]; e.op = '~'; e.v = 304.444; e.tol = 4.722; delete e.cont; reword(P.steps[1], /below 572 °F/, null); } },
  { id: 'hold_no_withdraw_3', leg: 'pwr_hold_power', route: 'typical', expect: 'complete',
    why: 'step 3 without its WITHDRAW line: the xenon cools the plant and the leg never finishes',
    mutate: function (P) { reword(P.steps[2], /.*tap WITHDRAW 3 times.*/, 'Leave the rods.'); } },
  /* PRESSURE CONTROL (#878) */
  /* RETIRED 2026-12-23 (#855): `press_no_restart_note_2`, `press_grade_2200_2` and `press_no_note_5`. Each restored a strand that came from
   * pressure turning back UP once the spray stopped with the heaters off. The pressurizer loses heat now, so pressure goes on DOWN by itself and
   * the old cards finish: MEASURED seed 42, OFF at 2215 psi 7.6 plant-min, graded at 2200.5 psi 4.6, step 5 with the spray off 16.3.
   * With the heat loss set to zero all three strand again (MEASURED). The routes stay and still must complete. */
  { id: 'press_grade_setpoint_5', leg: 'pwr_pressure_control', route: 'typical', expect: 'complete',
    why: 'step 5 graded on the setpoint itself (2180 psi): AUTO parks about 20 psi above it and Continue never lights',
    mutate: function (P) { P.steps[4].accs[1].v = 15.031; P.steps.length = 5; } },
  { id: 'press_stop_2160', leg: 'pwr_pressure_control', route: 'spray_slow_30', expect: 'forbid',
    why: 'the spray stop at 2160 psi instead of 2200: a player 30 plant-s slow lights the low-pressure warning',
    mutate: function (P) { P.steps[1].accs[1].v = 14.893; P.steps.length = 2; } },
  { id: 'press_no_spray_2', leg: 'pwr_pressure_control', route: 'typical', expect: 'complete',
    why: 'step 2 with no spray press: nothing lowers pressure and the step strands',
    mutate: function (P) { var st = P.steps[1]; delete st.cmd; delete st.accs[0].cmd; st.accs[1].cmd = undefined; P.steps.length = 2; } },
  /* STEAM GENERATOR LEVEL (#878) */
  { id: 'level_feed_ungraded_1', leg: 'pwr_sg_level', route: 'typical', expect: 'first',
    why: 'step 1 without its MAN row: FEED FLOW already reads 500 gpm in AUTO, so the step ticks with nothing pressed',
    mutate: function (P) { delete P.steps[0].cmd; P.steps[0].accs.shift(); P.steps.length = 2; } },
  { id: 'level_steady_6_30', leg: 'pwr_sg_level', route: 'load_late_30', expect: 'flash',
    why: 'step 6 graded on a level steady over 120 s, as first shipped: the flat wait before the LOAD press counts, so it reads settled in mid-shrink and lets go',
    mutate: function (P) { LEVEL_STEADY_6(P); } },
  { id: 'level_steady_6_150', leg: 'pwr_sg_level', route: 'load_late_150', expect: 'flash',
    why: 'the same row with LOAD pressed 150 s in: every row ticks as the load arrives, before the shrink shows',
    mutate: function (P) { LEVEL_STEADY_6(P); } },
  { id: 'level_no_hold_1', leg: 'pwr_sg_level', route: 'man_late_15', expect: 'flash',
    why: 'step 1b without its 10 s hold: the flow sweeps through 500 gpm on its way to the MAN speed, ticks and lets go',
    mutate: function (P) { delete P.steps[0].accs[1].hold_s; P.steps.length = 2; } },
  { id: 'level_no_auto_5', leg: 'pwr_sg_level', route: 'typical', expect: 'complete',
    why: 'step 5 without its AUTO press: feed stays at 500 against 600 of steam and the plant trips',
    mutate: function (P) { var st = P.steps[4]; delete st.cmd; delete st.accs[0].cmd; P.steps.length = 5; } },
  { id: 'level_no_relief_5', leg: 'pwr_sg_level', route: 'load_cut_5', expect: 'must_complete',
    why: "step 5 as critic round 2 found it: LOAD lowered early settles the feed at 500 gpm and the 600 gpm row never ticks",
    mutate: function (P) { delete P.steps[4].accs[2].overtaken; P.steps.length = 5; } },
  { id: 'level_no_latch_5', leg: 'pwr_sg_level', route: 'load_cut_lit_5', expect: 'flash',
    why: "step 5's feed row without its latch: LOAD lowered while Continue is lit puts it out",
    mutate: function (P) { delete P.steps[4].accs[2].latch; P.steps.length = 5; } },
  { id: 'level_no_level_relief_5', leg: 'pwr_sg_level', route: 'load_cut_first_5', expect: 'flash',
    why: "step 5's level row without its relief: the level runs past 69.5 % with Continue lit and puts it out",
    mutate: function (P) { delete P.steps[4].accs[3].overtaken; P.steps.length = 5; } },
  { id: 'level_no_relief_65', leg: 'pwr_sg_level', route: 'load_65_4', expect: 'must_complete',
    why: "the same feed row with 65 MW typed at step 4: feed settles near 650 gpm",
    mutate: function (P) { delete P.steps[4].accs[2].overtaken; P.steps.length = 5; } },
  { id: 'level_no_relief_4', leg: 'pwr_sg_level', route: 'auto_early_4', expect: 'must_complete',
    why: "step 4's level row without its relief: AUTO pressed early holds the level above 60 % for good",
    mutate: function (P) { delete P.steps[3].accs[2].overtaken; P.steps.length = 4; } },
  { id: 'level_relief_sticks_5', leg: 'pwr_sg_level', route: 'load_65_fixed_5', expect: 'own',
    why: "step 5's feed row with a relief that never lets go: LOAD put back to 60 still reads Skipped",
    mutate: function (P) { delete P.steps[4].accs[2].overtaken.live; P.steps.length = 5; } },
  { id: 'level_relief_sticks_4', leg: 'pwr_sg_level', route: 'auto_tapped_4', expect: 'own',
    why: "step 4's level row the same way: AUTO tapped and put back skips the fall the step teaches",
    mutate: function (P) { delete P.steps[3].accs[2].overtaken.live; P.steps.length = 4; } },
  { id: 'level_open_6', leg: 'pwr_sg_level', route: 'load_45_6', expect: 'must_complete',
    why: "step 6a as any load under 51.5 MW: 45 ticks it, and the 500 gpm row never ticks",
    mutate: function (P) { var e = P.steps[5].accs[0]; e.op = '<'; e.v = 51.5; delete e.tol; } },
  { id: 'level_no_note_2', leg: 'pwr_sg_level', route: 'auto_early_2', expect: 'must_complete',
    why: "step 2: 'Type 450' is not asked for again while the level row is open",
    mutate: function (P) { CUT_DO(P.steps[1], 'Type 450 in the SG FEED box and press Enter.'); P.steps.length = 2; } },
  { id: 'level_no_note_3', leg: 'pwr_sg_level', route: 'feed_500_early_3', expect: 'must_complete',
    why: "step 3: 'Type 550' is not asked for again while the level row is open",
    mutate: function (P) { CUT_DO(P.steps[2], 'Type 550 in the SG FEED box and press Enter.'); P.steps.length = 3; } },
  { id: 'level_no_note_5', leg: 'pwr_sg_level', route: 'man_again_5', expect: 'must_complete',
    why: "step 5 without 'AUTO is not lit. Press AUTO.'",
    mutate: function (P) { CUT_DO(P.steps[4], 'AUTO is not lit on the SG FEED card. Press AUTO.'); P.steps.length = 5; } },
  { id: 'press_no_note_3', leg: 'pwr_pressure_control', route: 'heaters_off_3', expect: 'must_complete',
    why: "step 3 without its way back to MANUAL",
    mutate: function (P) { CUT_DO(P.steps[2], 'If pressure is not rising, press MANUAL under HEATER again.'); P.steps.length = 3; } },
  { id: 'press_no_note_6', leg: 'pwr_pressure_control', route: 'heaters_off_6', expect: 'must_complete',
    why: "step 6 without 'AUTO is not lit under HEATER. Press it.'",
    mutate: function (P) { CUT_DO(P.steps[5], 'AUTO is not lit under HEATER. Press it.'); } },
  { id: 'press_quick_off_2', leg: 'pwr_pressure_control', route: 'spray_late_120', expect: 'lights',
    why: 'step 2 ended at the spray press, before pressure falls: the low-pressure warning never comes, and the text behind More names an alarm nobody sees',
    mutate: function (P) { P.steps[1].accs.length = 1; P.steps.length = 2; } },
  { id: 'level_stop_60_3', leg: 'pwr_sg_level', route: 'feed_high_75', expect: 'lights',
    why: 'step 3 over at the 550 gpm press: the level never reaches 75 %, and the text behind More names an alarm that never comes',
    mutate: function (P) { P.steps[2].accs.length = 1; P.steps.length = 3; } },
  { id: 'level_wait_40', leg: 'pwr_sg_level', route: 'auto_late_90', expect: 'forbid',
    why: 'step 4 graded at 40 % instead of 60: a player 90 plant-s late with AUTO lights the low-level warning',
    mutate: function (P) { P.steps[3].accs[2].v = 40.5; P.steps.length = 5; } },
  { id: 'heatup_8b_ungraded', leg: 'pwr_heatup', route: 'heaters_on_entry', expect: 'row_hold',
    why: '#952: 8b graded on any pressure instead of the OFF lamp: it ticks on entry with the heaters ON and the wait runs heated',
    mutate: function (P) { var e = P.steps[7].accs[1]; e.p = 'pressure_mpa'; e.op = '>'; e.v = 0; } },
  { id: 'heatup_8e_stale_alarms', leg: 'pwr_heatup', route: 'typical', expect: 'named_alarms',
    why: 'layman #952 S-1: step 8\'s alarm line put back to the two alarms of the pre-2026-12-17 text (Shutdown Cooling Not In Service and Pressurizer Level Above Program), two alarms the player\'s route no longer raises in step 8',
    mutate: function (P) { if (!/low coolant temperature/.test(P.steps[7].alarm)) throw new Error('heatup_8e_stale_alarms: no alarm line'); P.steps[7].alarm = 'Expect alarms for shutdown cooling not in service and high pressurizer level.'; } },   /* the face's alarm line since 2026-12-24 (short form) */
  { id: 'heatup_10_standing_unnamed', leg: 'pwr_heatup', route: 'typical', expect: 'named_alarms',
    why: 'critic round 1 MEDIUM 1: step 10\'s alarm line without low coolant temperature, which is lit at entry',
    mutate: function (P) { var a = P.steps[9].alarm; P.steps[9].alarm = a.replace('low coolant temperature, ', ''); if (P.steps[9].alarm === a) throw new Error('heatup_10_standing_unnamed: not on the line'); } },
  /* RE-AIMED 2026-12-21-develop-e (#860). Was heatup_10_caution_unnamed (step 10 without its Pressurizer Level Above Program note); on the
   * slower heat-up that caution no longer lights on the typical route (the note is now hedged for chain round 2, where it does), and the injection went blind. The invariant
   * it guards is the caution half of `named_alarms` (a newly-lit caution on an operating leg's typical route is named), so it moves to the
   * caution the typical route still lights: step 9's Accumulators Still Lined Up (accum_aligned, at 690 psia, MEASURED), the layman case the
   * rule was built from. Validated on both plants: that caution lit in step 9 before #860 too (manual_procedures LAYMAN 2026-12-21 S-1). */
  { id: 'heatup_9_caution_unnamed', leg: 'pwr_heatup', route: 'typical', expect: 'named_alarms',
    why: '2026-12-21 cautions sweep: step 9 without its Accumulators Still Lined Up note -- the caution lights at 690 psia unnamed (the layman case the rule was built from)',
    mutate: function (P) { if (!P.steps[8].alarm) throw new Error('heatup_9_caution_unnamed: no alarm line'); delete P.steps[8].alarm; } },
  { id: 'heatup_8_no_alarm_line', leg: 'pwr_heatup', route: 'typical', expect: 'named_alarms',
    why: 'step 8 without its alarm line: the four alarms of 350 degF light unnamed',
    mutate: function (P) { if (!P.steps[7].alarm) throw new Error('heatup_8_no_alarm_line: no line to delete'); delete P.steps[7].alarm; } },
  { id: 'heatup_10_low_unnamed', leg: 'pwr_heatup', route: 'typical', expect: 'named_alarms',
    why: 'step 10\'s alarm line with "very low" alone: Pressurizer Pressure Low stands lit too, and "low ..." is not read inside "very low ..."',
    mutate: function (P) { var a = P.steps[9].alarm; P.steps[9].alarm = a.replace('low and very low', 'very low'); if (P.steps[9].alarm === a) throw new Error('heatup_10_low_unnamed: not on the line'); } },
  { id: 'press_dead_spray_fix_5', leg: 'pwr_pressure_control', route: 'spray_off_5', expect: 'must_fire',
    why: 'step 5\'s AUTO recovery with an `until` that is always met: the card never draws it, so the player never reads it',
    mutate: function (P) { var d = P.steps[4].do.filter(function (q) { return q.fix; }); if (d.length !== 1) throw new Error('press_dead_spray_fix_5: ' + d.length); d[0].until.v = -1; } },
  { id: 'heatup_10_level_unnamed', leg: 'pwr_heatup', route: 'typical', expect: 'named_alarms',
    why: 'step 10\'s alarm line without high pressurizer level, which lights near 397 degF',
    mutate: function (P) { var a = P.steps[9].alarm; P.steps[9].alarm = a.replace(', high pressurizer level', ''); if (P.steps[9].alarm === a) throw new Error('heatup_10_level_unnamed: not on the line'); } },
  /* critic round 1 L2: raise power 5's caution note removed. The caution lights on seeds 42/123/1 (2 s) and on late_pull_7 / cold_late_6; the
   * typical route is graded on its default seed, so the injection is a typical-route one and reds only where the seed lights it (measured below). */
  /* seed 5 since 2026-12-23 (lane/findings): 4a at 1x and the step's own rung after it moved the noise phase. MEASURED pzr_level_dev_low in step 5 at +404 s on
   * seed 5, unlit at 42 / 1 / 2 / 3 / 13 / 123 / 4242 / 99 / 11. Spares, found by the critic: 4 and 24. */
  /* raise_5_caution_unnamed RETIRED 2026-12-23-develop-r (premise gone, MEASURED): on the climb band Pressurizer Level Below Program lit in step 5 on 0 of 26
   * typical seeds and 0 of 24 paced runs (menu and startup chain, seeds 42 7 1 123, sets 60/75/90 s apart). It lit in step 6 on 2 of the 12 chained runs
   * (seed 7 at 75 s, seed 123 at 90 s), so the sentence moved there. raise_4_pressure_unnamed is the leg's caution injection. */
  /* 2026-12-21 (lane/sgph): raise power 4f's SG PRESS HI sentence removed. MEASURED typical route, step 4: the rods lead LOAD 15 (core 19-20 %),
   * Tavg 542 -> 561.6 degF against its 552 program, SG PRESS climbs to the ATMOS DUMP's 1040 psig band (ADV 23-30 %) and parks 0.7-2 psi
   * under the 1048.4 psig alarm: closest unlit 0.9 sigma at seeds 42 / 7, LIT at 4242 (+313 s). Since 2026-12-23 (lane/findings, 4a at 1x) 4242 is unlit and the injection carries seed 23: MEASURED lit at 23 (+311 s)
   * and 26 (+338 s), unlit on the 33 others swept (1 2 3 5 11 13 42 99 123 4242, 20-44). Spares, found by the critic: 4, 15, 16. */
  /* RE-POINTED 2026-12-23-develop-r, typical seed 23 -> the startup chain, seed 5: on the climb band the menu plant peaks near +10 degF and lights it on 0 of
   * 26 seeds; the chained plant reaches +15 to +17 degF and lights it on 5 and 99 of 8 (42 7 1 2 3 5 123 99). */
  /* RE-POINTED 2026-12-23-develop-s, seed 5 of the instant player's chain -> the reading player's chain, seed 42: on the pressurizer that loses heat the instant player
   * lights it on 1 of 25 seeds (4), the reading player on 42 and 123 of 8 (42 7 1 123 5 99 2 3). `named_alarms` grades that route since. Chain `up` went with it. */
  /* Re-aimed 2026-12-23 from raise_4_sgph_unnamed: with the 15 and 30 MWe moves in two steps, Steam Generator Pressure High lights in neither on the
   * reading player (0 of 10 rides, 5 seeds, chained and from the menu); Pressurizer Pressure Low lights in step 4 on 5 of 5 chained rides. */
  { id: 'raise_4_pressure_unnamed', chain: 'reader', leg: 'pwr_raise_power', route: 'reader', expect: 'named_alarms',
    why: 'raise-power 4 without its Pressurizer Pressure Low sentence: the alarm lights unnamed on the player who reads',
    mutate: function (P) { var st = P.steps[3], a = st.alarm; st.alarm = String(a).replace('low pressurizer pressure', 'high heatup rate'); if (st.alarm === a) throw new Error('raise_4_pressure_unnamed: alarm line not found'); }   /* SWAPPED, not deleted: see lower_2_ppl_unnamed */ },
  { id: 'raise_5_no_alarm_line', leg: 'pwr_raise_power', route: 'typical', expect: 'named_alarms',
    why: 'raise-power 5 without its alarm line: low pressurizer pressure lights unnamed on the player who does everything right',
    mutate: function (P) { if (!/low pressurizer pressure/.test(P.steps[4].alarm || '')) throw new Error('raise_5_no_alarm_line: alarm line not found'); delete P.steps[4].alarm; } },
  /* 2026-12-21 near-miss sweep: lower power 3's Pressurizer Pressure Low sentence. MEASURED first lit in step 3 on climb seeds 7, 1, 13
   * (seed 7: step 2's closest unlit approach 3.4 psi, then lit at 2150 psia in step 3); at seed 42 it lights in step 2 and stands.
   * Since 2026-12-23 (lane/findings) the climb seeds that light it first in step 3 are 13 and 5 (+1 s); 7, 42, 2, 3 and 123 light it in step 2. */
  /* MOVED TO STEP 2, 2026-12-23 (#855): with the pressurizer losing heat the alarm lights first in step 2 on every climb seed ridden (1 2 3 5 7 11 13
   * 20 21 26), and stands into step 3, so an unnamed step 3 lit nothing new. Same verdict, on the step that lights it. Was `lower_3_ppl_unnamed`. */
  { id: 'lower_2_ppl_unnamed', chain: 'climb', leg: 'pwr_lower_power', route: 'chain', expect: 'named_alarms',
    why: 'lower power 2 naming another alarm in place of Pressurizer Pressure Low -- the alarm lights unnamed in step 2 on the climb chain',
    /* the sentence is SWAPPED, not deleted: `named_alarms` grades a raised warning only on a step with an "expected" note (a caution on
     * any operating-leg step), so a bare deletion can leave the step ungraded and the injection hollow (MEASURED 2026-12-21, part C 181/1) */
    mutate: function (P) { var n = 0; var st = P.steps[1], was = st.alarm; st.alarm = was.replace('low pressurizer pressure', 'high heatup rate'); if (st.alarm !== was) n++;   /* the face's alarm line since 2026-12-24 (short form) */
      if (n !== 1) throw new Error('lower_2_ppl_unnamed: sentence not found'); } },
  { id: 'lower_2_no_alarm_line', chain: 'climb', leg: 'pwr_lower_power', route: 'chain', expect: 'named_alarms',
    why: 'lower power 2 without its alarm line: a short step is graded for alarms whether or not it names any',
    mutate: function (P) { if (!P.steps[1].alarm) throw new Error('lower_2_no_alarm_line: no line to delete'); delete P.steps[1].alarm; } },
  { id: 'no_overtaken_10', route: 'overshoot_550', expect: 'invariant',
    why: 'step 10 (the approach) and 11 (the level-off) without their `overtaken` (the pull to bank 235 stranded the 2026-09-23 layman; 550 since #870)',
    /* #808: on the aux-feed Mode 3 lineup a plant stranded at 7 % TRIPS on SG lo-lo at ~28 plant-min
     * (the aux pump carries ~1 %), and a named trip passes "invariant", so the strand went unseen.
     * (The unmutated route also ends in a named SG lo-lo trip, at step 13, 27-30 plant-min: 8 % on the
     * aux pump is past what 50 or 100 gpm refills; 150 gpm drove power to 14.5 % and stranded -- MEASURED.)
     * The claim is about `overtaken`, not feed, so the mutant also puts main feed in AUTO from step 9 (an
     * extra press row, pressed when live) and the plant can sit stranded where the gate sees it. */
    mutate: function (P) { delete P.steps[9].overtaken; delete P.steps[10].overtaken;
      P.steps[8].accs.push({ cmd: { action: 'set_feed_coupled', active: true }, label: 'mutant: main feed AUTO' }); } },
  /* 2026-09-27-develop-a: the SR-trip warning's timing. The approach as the OLD card walked it (a tap, five
   * plant-minutes, read) reaches the trip long after the rods start moving, past the note's "about 2" --
   * so the `sr_trip` check must go red on it. */
  { id: 'sr_note_too_soon', route: 'no_sr_block', expect: 'sr_trip',
    why: 'step 9 note claiming the trip "about 1 plant-minute" after the rods move (the check reads the card; measured 2.5)',
    mutate: function (P) { P.steps[8].accs[1].note = P.steps[8].accs[1].note.replace(/about \d+ plant-minutes/, 'about 1 plant-minute'); } },
  /* CYCLE LAYMAN PASS S-1 (2026-10-15): 8a without 'Press SLOW' -- the player holds WITHDRAW at MED to the count, the
   * count lags the rods about 5 steps, the core passes critical (207.1-207.7) before the tile reads 7.0e3, and SR HIGH FLUX
   * trips the reactor (MEASURED 3 of 3 at 10x). The typical route reads its speed off the card, so this goes red on 'complete'. */
  { id: 'startup8_med_hold', route: 'typical', expect: 'complete',
    why: 'step 8 asking for the hold at MED (the rc5 text named no speed; a card with none now stops the run: FACE, hold_count)',
    mutate: function (P) { var d = doOf(P, 7, 'Press SLOW, because'); d.t = d.t.replace('Press SLOW', 'Press MED'); } },
  /* 2026-12-23 (#972): step 7 at MED held to the COUNT at 10x, the card before S-10: let go 2 wall-s late it settles near 20,000 counts a
   * second, past step 8's whole range. And step 6 naming no speed: the player keeps step 5's FAST. */
  { id: 'startup7_med_to_count', route: 'late_let_go_7', expect: 'starts_short',
    why: 'step 7 held at MED to the count with no 5x rung (bank 488-489 of a critical 492)',
    mutate: function (P) { var a = P.steps[6]; delete a.moving_speed; doOf(P, 6, 'until CONTROL ROD POSITION').t = 'Press MED, then hold CONTROL WITHDRAW until SOURCE RANGE reads 3.0e3 or more.'; } },
  /* a promised alarm that does not light, and the one standing at entry left unnamed. (The line deleted: run_ckl_short, `known` 1 in test/ckl_short/pwr_startup.js.) */
  { id: 'startup_1_wrong_alarm', route: 'typical', expect: 'named_alarms',
    why: 'step 1 promising low pressurizer pressure instead of the turbine trip that is lit',
    mutate: function (P) { P.steps[0].alarm = 'Expect an alarm for low pressurizer pressure.'; P.steps.length = 1; } },
  { id: 'startup6_no_speed', route: 'typical', expect: 'rod_speed',
    why: 'step 6 asks for FAST while the board lights MED (a card that names no speed stops the run: FACE, hold_count)',
    mutate: function (P) { var d = doOf(P, 5, 'Press MED, then hold'); d.t = d.t.replace('Press MED', 'Press FAST'); } },
  /* #824: the three fixes, each re-opened. 12a without its row-level `overtaken`: the stop-short player strands with
   * REACTOR POWER at 1.0 % and trips on SG LO-LO. */
  { id: 'startup12_no_overtaken', route: 'stop_short_12', expect: 'must_complete',
    why: "12a without its row-level overtaken (the pre-#824 card: Continue dark at 1.0 %, SG LO-LO trip at 62 plant-min)",
    mutate: function (P) { delete P.steps[11].accs[0].overtaken; } },
  { id: 'startup12_always_overtaken', route: 'typical', expect: 'own_row',
    why: "12a's overtaken armed from entry (the relief would stand in for the card's own +0.15 read)",
    mutate: function (P) { P.steps[11].accs[0].overtaken.v = -1; } },
  { id: 'startup8_rate_only_pulse', route: 'overshoot_8_recover', expect: 'settled_plot',
    /* No deeper insert (#870 round 3; it was 10 then 14 steps): at that depth the card's OWN cue also left the old band, so the
     * red proved the insert. The count's rate at the plot is the cue's own effect: MEASURED -0.20 to -0.42 here, -0.005 to -0.009 unmutated. */
    why: "8b's pulse back on the pre-#824 cue, the rate alone (< 0.035): it lights on the falling count the moment the recovery INSERT stops, and the board-follower plots there",
    mutate: function (P) { P.steps[7].accs[1].hl_when = { p: 'startup_rate_dpm', op: '<', v: 0.035 }; } },
  { id: 'startup8_pulse_early', route: 'overshoot_8_recover', expect: 'plot_band',
    why: "8b's pulse widened to any rising rate (0 to +1.0): it lights the broadcast the late let-go stops, past critical, before any recovery (the HIGH, danger side: plotting at +0.11 on 202 MEASURED 211 against 207)",
    mutate: function (P) { P.steps[7].accs[1].hl_when = { p: 'startup_rate_dpm', op: '~', v: 0.5, tol: 0.5 }; } },
  { id: 'startup8_text_floor', route: 'overshoot_8_recover_text', expect: 'settled_plot',
    why: "8a's recovery reading 'climbs back to -0.50' instead of 0.00: the text reader plots on the falling count the moment the insert stops",
    mutate: function (P) { var m = P.steps[7].more_if[0]; m.say = m.say.replace('rises back to 0.00', 'rises back to -0.50'); } },
  /* RETIRED 2026-12-14 (#884): startup8_deep_insert (8a's recovery inserting to 466 instead of 485, expect plot_band) -- a SEED-42
   * proof of `plot_band`'s low edge (MEASURED 484 against a floor of 488 before; seed 7 read 490 even then). With the level PI's
   * integral 15 -> 60 s the seed-42 plant reads 490 at 466, and no insert depth reaches the floor any more: MEASURED, text reader,
   * true crossing 491.77, floor 488: 464 -> 491, 465 -> 490, 466 -> 490, 467 -> 491, 468 -> 491, 470 -> 490; 462 and 460 strand at
   * step 9 (the route's default policy never pulls from there -- a harness limit, not the card's defect). The board-follower route
   * reads 490 at 466 and 470; an earlier plot cue ('climbs back to' -0.50 / -1.00 / -2.00) reads 489. The low edge is the SAFE side
   * (see `plot_band`: 10a stops further short, 10b's SLOW hold makes up the difference); it has no live card-mutation proof now --
   * the floor is proven SYNTHETICALLY instead: plotBandOk's self-test (487 out, 488 in, 495 in, 496 out), part A. */
  { id: 'startup8_no_recovery', route: 'overshoot_8_recover', expect: 'must_complete',
    why: '8a note without its recovery sentence (the pre-#824 card: 10 past trips on SR HIGH FLUX)',
    mutate: function (P) { delete P.steps[7].more_if; P.steps[7].accs[0].note = ''; } },
  /* #768 (coordinator ruling 2026-11-18): 13a's note without its high-power sentence (the card before it): the overpulled
   * arrival (8.7 % and climbing) types 100 on the 1.5 % rule and settles at ~11 %, level held at 33 %: a SILENT strand
   * (MEASURED, 1/T Doppler plant, 60 plant-min; on the linear term it was an SG LO-LO trip, which the invariant accepts). */
  { id: 'startup13_no_power_branch', route: 'overpull_10', expect: 'must_complete',
    why: "13a's note without 'If REACTOR POWER reads above 5 %, type 100, then tap INSERT ...': the overpulled arrival strands at 11 %, or (#870, the 920 ppm startup) trips on SG LO-LO -- either way the leg never completes",
    mutate: function (P) { delete P.steps[12].more_if; P.steps[12].accs[0].note = ''; } },
  { id: 'step17_1005', route: 'late_second_block', expect: 'invariant',
    why: 'step 17 (18 before the 2026-12-14 fold, 17 before #808) floor back to 10.05 % (unfinishable at LOAD 10 MWe, owner ruling 2026-09-23)',
    mutate: function (P) { P.steps[16].accs[0].v = 10.05; } },
  { id: 'step12_rate_row', route: 'typical_pass3', expect: 'hollow',
    why: "step 12's steady row replaced by a rate-only row (RECONSTRUCTED: SUR < 0.1 — the old row ticked on entry)",
    /* RE-AIMED 2026-09-26 (#807): 9b now hands step 12 a plant at STARTUP RATE 0.12-0.14 (the +0.15
     * approach), so the reconstructed `< 0.1` no longer ticks on entry and this went BLIND. `< 0.2`
     * is the same defect (a rate-only row the entering plant already satisfies) on today's plant. */
    /* RE-AIMED 2026-09-26 (807f): step 12 is now "power 1 %, then STARTUP RATE +0.10 or less", ORDERED,
     * so a mutated rate row behind the power row is blind. The defect restated on the new step: the
     * power row and the order gone, a rate-only `< 0.2` row the entering plant (0.13) satisfies. */
    /* RE-AIMED 2026-09-27-develop-a: step 12 now opens on a LEVEL core (rate 0.00), so the reconstructed
     * rate-only row is `< 0.1` again, replacing all three of 12's rows. */
    mutate: function (P) { delete P.steps[11].accs_ordered; P.steps[11].accs = [{ p: 'startup_rate_dpm', op: '<', v: 0.1, label: 'rate row' }]; } },
  /* #807 item 10 (2026-09-26): the settle row is gone and 9b latches on a TARGET (>= 0.145, first met
   * at 212-213). Put the old 0.055 floor back on that latching row and it ticks on the first
   * falling five-minute read low in the approach, and step 10 takes the slow climb the old card had. */
  /* low_floor_9 RETIRED 2026-09-27-develop-a: the 0.145 five-minute target row it lowered is gone (10b is a
   * +0.3..+1.0 band read a plant-minute after the rods stop). `overpull_band_10` guards the new row's top. */
  { id: 'overpull_band_10', route: 'overpull_notrim', expect: 'rate10',
    why: "10b's band without its +1.0 top (a rate the card says to tap INSERT on would tick)",
    mutate: function (P) { var b = P.steps[9].accs[1]; b.op = '>='; b.v = 0.295; delete b.tol; } },
  /* 807f: the count rows graded on five raw readings again (no `mean_s`) — the tile's noise (sigma 4.5 %)
   * ticks 5a at bank 69, where the count settles near 680 */
  { id: 'no_mean_counts', route: 'flicker_release_5', expect: 'early',
    why: "5a-8a's count rows without `mean_s` (a noisy flicker latches 5a with the settled count under 7.0e2)",
    mutate: function (P) { [4, 5, 6, 7].forEach(function (i) { delete P.steps[i].accs[0].mean_s; }); } },
  /* 2026-09-26-develop-k — the two shapes the owner's release blocker was filed against */
  { id: 'still_minute_9a', route: 'typical', expect: 'unlock',
    why: "9a back to `below_1m: 3` + the 60 s stop (ticked 595-641 broadcasts after the bank reached the mark, seeds 42/7/123)",
    mutate: function (P) { var a = P.steps[9].accs[0]; delete a.reach_1m; a.below_1m = 3; } },
  { id: 'hidden_still_9', route: 'typical', expect: 'unlock',
    why: "9b's rods-still wait back in a hidden ordered 300 s row in front of it (9b dark 2066-2682 plant-s of the step, re-locked by every tap)",
    mutate: function (P) { var b = P.steps[9].accs[1]; delete b.still_s;
      P.steps[9].accs.splice(1, 0, { p: 'control_bank_steps', op: 'stopped', v: 300, hidden: true, label: 'hold' }); } },
  /* RE-AIMED 2026-09-26-develop-k: with a prediction 9a is `reach_1m` — a tap moves the bank FURTHER past
   * the mark, so dropping `latch` un-ticks nothing on typical_pass3 (measured: BLIND, 'none'). `latch`
   * still carries the NO-PREDICTION fallback (60 s still), which a tap re-grades — `rewind_mid_9` lands
   * there (the rewind empties the 1/M table). */
  { id: 'no_latch_10a', route: 'clear_1m_10', expect: 'flash',
    why: "10a without `latch` (a WITHDRAW tap un-ticked it, layman pass 2)",
    mutate: function (P) { delete P.steps[9].accs[0].latch; } },
  /* the PASS_S exemption must not swallow a band that ticks on a TRANSIENT PASS: step 6's Tavg
   * band narrowed to 581.5-583.5 degF, which the 35-step pull crosses at ~0.3 degF/s */
  /* RE-AIMED 2026-09-24 (b), load first: the stage steps are `accs_ordered` now, so the Tavg row
   * cannot latch until OUTPUT is in (~4.8 plant-min) and the old 581.5-583.5 degF band was never
   * crossed at a latchable moment — this injection went GREEN (measured). The mutation takes the
   * order off and narrows the band onto the 35-step pull's rise instead (564 -> 581.7 degF, about
   * 0.4 degF a second): crossed in ~5 s, under PASS_S. */
  /* LAYMAN PASS 4 (2026-09-25): the chained plant and the player's own reading, re-opened. */
  { id: 'chain_count_pulls', chain: true, leg: 'pwr_raise_power', route: 'chain', expect: 'complete',
    why: 'raise-power 4-8 as the OLD card read, LOAD then a fixed 20/20/35/25/20-step pull, on the plant the startup hands over (59 ppm of dilution, not 24)',
    override: {
      'cmd:set_load_target:1': { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 15 }] },
      'cmd:set_load_target:2': { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 30 }, { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' }] },
      'cmd:set_load_target:3': { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 50 }, { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' }] },
      'cmd:set_load_target:4': { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 75 }, { action: 'rod_nudge', group_id: 'control', steps: 35, speed: 'normal' }] },
      'cmd:set_load_target:5': { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 90 }, { action: 'rod_nudge', group_id: 'control', steps: 25, speed: 'normal' }] },
      'cmd:set_load_target:6': { policy: 'seq', cmds: [{ action: 'set_load_target', mwe: 100 }, { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' }] },
      '#10': { policy: 'default' } } },
  /* `chain_step10_bank` RETIRED 2026-09-26 with raise-power step 10 (owner directive: xenon is a
   * different walkthrough). Its subject no longer exists. */
  /* LAYMAN PASS 5 (2026-09-25), S-1: the round trip. The mutation is on the COOLDOWN (step 16's
   * PRESS TO RESET row deleted) and the check is on the heatup that follows it (`check`): with no
   * reset the shutdown's scram is still latched, the rod drive refuses WITHDRAW, and heatup 3
   * strands -- exactly what the layman met at 13 psi. */
  { id: 'round_trip_no_reset', chain: true, leg: 'pwr_cooldown', check: 'pwr_heatup#2', route: 'chain', expect: 'complete',
    why: "cooldown 14 (16 before the 2026-12-14 fold) without its SCRAM reset row (layman pass 5: the scram stayed latched into the next heatup, WITHDRAW refused at step 3)",
    mutate: function (P) { P.steps[13].accs = P.steps[13].accs.filter(function (e) { return !(e.cmd && e.cmd.action === 'reset_rps'); }); } },
  /* #823 (2026-11-02): the heatup's opening as it shipped before the fold -- a confirm-only step 1
   * carrying the four cold-state rows, the pump start a step of its own. Rebuilt from today's step 1
   * (rows 1a-1d out, 1e left), so it tracks the live rows. The new `first` check must go red on it:
   * the confirm step is met on entry, Continue lights in the first plant-second, nothing pressed. */
  /* #823 critic round 1: the b7897bd1 rows, rebuilt -- 1a/1b and the shutdown-bank row without their `overtaken`.
   * Each off-preset start must then strand at step 1 (the critic's measurement: Continue dark 300 s). */
  { id: 'heatup_no_hot_relief', leg: 'pwr_heatup', route: 'hot_start', expect: 'invariant',
    why: 'heatup 1a/1b without their overtaken (b7897bd1): started in place on hot_shutdown, Continue never lights',
    mutate: function (P) { P.steps[0].accs.forEach(function (e) { if (e.p === 'tavg_c' || e.p === 'pressure_mpa') delete e.overtaken; }); } },
  { id: 'heatup_no_bank_relief', leg: 'pwr_heatup', route: 'bank_out_start', expect: 'invariant',
    why: 'heatup 1d shutdown-bank row without its overtaken (b7897bd1): bank out, pumps off, Continue never lights',
    mutate: function (P) { P.steps[0].accs.forEach(function (e) { if (e.p === 'shutdown_bank_steps') delete e.overtaken; }); } },
  /* ...and the STRUCTURAL half of `first`: step 1 with no command anywhere, rows intact. The timing half stays green
   * here (nothing is pressed, so nothing lights), so only the structural half can turn this red. */
  { id: 'heatup_first_no_cmd', leg: 'pwr_heatup', route: 'typical', expect: 'first',
    why: 'heatup step 1 with its set_rcp command removed (a confirm-shaped first step that never lights early)',
    mutate: function (P) { delete P.steps[0].cmd; P.steps[0].accs.forEach(function (e) { delete e.cmd; }); } },
  /* ...and the TIMING half on its own (#823 critic round 2): step 1 keeps a command, so the structural half stays
   * green, but every acceptance is true on arrival -- 1e graded `> 0` (natural circulation reads about 4 %). The
   * command moves from the step onto 1e as a row `cmd`: with the step-level `cmd` kept, the start-of-leg catch-up
   * (an action step whose rows are already met) skips step 1 unseen, which is a different shape (MEASURED: the
   * first draft never showed step 1). The player reads for 10 plant-s before pressing (override), so Continue
   * lights with nothing pressed. Proved by deleting the `first_entry` flag block: green; restored: red. */
  { id: 'heatup_first_met_on_entry', leg: 'pwr_heatup', route: 'typical', expect: 'first',
    why: 'heatup step 1 keeps its command but 1e is graded > 0 (true on entry): only the timing half can see it',
    override: { '#1': { policy: 'default', delay_s: 10 } },
    mutate: function (P) { var c = P.steps[0].cmd; delete P.steps[0].cmd; P.steps[0].accs.forEach(function (e) { if (e.p === 'pump_flow_pct') { e.v = 0; e.cmd = c; } }); } },
  { id: 'heatup_confirm_first', leg: 'pwr_heatup', route: 'typical', expect: 'first',
    why: 'heatup step 1 split back into a confirm-only step ahead of the pump start (the pre-#823 layout; 27 % of starters quit on it)',
    mutate: function (P) {
      var s1 = P.steps[0];
      var checks = s1.accs.filter(function (e) { return e.p !== 'pump_flow_pct'; }).map(function (e) {
        var o = {}; Object.keys(e).forEach(function (k) { if (k !== 'overtaken') o[k] = e[k]; }); return o; });
      s1.accs = s1.accs.filter(function (e) { return e.p === 'pump_flow_pct'; });
      P.steps.unshift({ text: 'Confirm the plant is cold and shut down.', acc: null, note: null, hl: null,
                        wait_speed: 1, speed_text: true, accs: checks });
    } },
  /* THE RE-PACE'S WITNESS (2026-09-25): the pacing the card carried before the ruling -- 50 psi every
   * 5 plant-minutes, HX SPLIT 12 % typed once (with that card's "lower to 10 %" response) -- raised
   * Cooldown Rate High at both steps (tile -240 degF/hr at step 4, -110 at step 11, measured). */
  { id: 'cooldown_old_pacing', leg: 'pwr_cooldown', route: 'typical', expect: 'rate',
    /* STEP 4's HALF RETIRED 2026-09-28 (the automatic ramp, OWNER RULING quoted on pwr2_dumpctl.js
     * RAMP): the controller now paces any typed DUMP SETPOINT, so a stair of any spacing cannot raise
     * the alarm at step 4 and that half of this witness went blind by design. The limiter itself is
     * gated where it lives, run_pwr2_dumpctl (injection-proved). Step 11's half stands. */
    /* #864: the exchanger re-sized to 0.737x, so the pre-ruling 12 % is 16 % now (and its 10 % fallback 14 %) */
    why: 'cooldown 11 at the pre-ruling pacing (HX SPLIT 16 %, the old 12 % on the #864 exchanger)',
    override: { 'cmd:set_rhr_hx:2': { policy: 'when', base_spec: { policy: 'seq', cmds: [{ action: 'set_rhr_hx', pct: 16 }] }, on: [
                  { ins: true, p: 'tavg_rate', op: '<', v: -55.6, cmd: { action: 'set_rhr_hx', pct: 14 } },
                  { ins: true, p: 'subcooling_margin', op: '<', v: 11.1, cmd: { action: 'set_spray', open: false } }] } } },
  /* #882: the authored cooldown rate DOUBLED -- the steam dump's automatic ramp at 120 degF/hr, not its 60
   * (pwr2_dumpctl RAMP.cooldown_f_per_hr). The old guard (`tavg_rate_c_per_hr < -600`, -1080 degF/hr) stayed green on
   * this; the rolling hour must not. */
  { id: 'cooldown_dump_doubled', leg: 'pwr_cooldown', route: 'typical', expect: 'rate_hour',
    why: 'the dump ramp at twice its rate (120 degF/hr)',
    mutate: function () { globalThis.RD.pwr2.dumpctl.RAMP.cooldown_f_per_hr = 120; } },
  /* RETIRED 2026-09-28: `cooldown_4min_waits` (layman pass 6 S-4, the stair at 4.1 plant-minutes, tile
   * -117 degF/hr). Its subject -- a player pacing DUMP SETPOINT too fast -- no longer exists: the
   * controller paces the typed target (OWNER RULING, the automatic ramp, quoted on pwr2_dumpctl.js
   * RAMP), so the mutation went blind by design. The limiter is gated in run_pwr2_dumpctl. */
  /* LAYMAN PASS 6 (2026-09-26): the two cards pass 6 met, re-opened on the pool in the child. */
  /* 2026-12-22 (chained layman S-1): the card's one fixed split. On this leg's own start it completes; on the plant that ran at full power
   * it strands at 340 degF, 528 psia (MEASURED). */
  { id: 'cooldown11_fixed_split', chain: 'down', leg: 'pwr_cooldown', route: 'chain', expect: 'complete',
    why: 'cooldown 11 at a fixed HX SPLIT 11 % with no steering by COOLDOWN RATE, on the plant that ran at full power',
    mutate: function (P) { var st = P.steps[10], n = st.do.length; st.do = st.do.filter(function (d) { return !/HX SPLIT number by 3|^Then wait 10/.test(d.t); });
      if (st.do.length !== n - 3) throw new Error('cooldown11_fixed_split: step 11 moved'); } },
  { id: 'cooldown11_raise_by_10', chain: 'down', leg: 'pwr_cooldown', route: 'chain', expect: 'rate',
    why: 'cooldown 11 raising HX SPLIT by 10: Cooldown Rate High lights on the plant that ran at full power',   /* MEASURED seed 42: -111 degF/hr, the alarm for 411 s; by 8 -93 and by 5 -87, no alarm (by 5 lit it while a second spray slowed the reading) */
    mutate: function (P) { var d = P.steps[10].do.filter(function (q) { return /raise the HX SPLIT number by 3/.test(q.t); }); if (d.length !== 1) throw new Error('cooldown11_raise_by_10: step 11 moved');
      d[0].t = d[0].t.replace('number by 3', 'number by 10'); } },
  /* RETIRED 2026-12-23: `cooldown11_no_second_spray`. The defect it restored (the cold overpressure relief lifting at 415-419 psia, 8 to 15
   * times) is gone from the plant: the pressurizer's steel cools with the water beside it and loses heat (#855). Without the second spray pressure peaks at 299 psia, seeds 42 / 1 / 3.
   * `forbid_raise` above still names the relief on step 11. */
  /* #973 (2026-12-23): 'forbid' -> 'end_low'. On charging water the margin never falls to the old card's 20 °F inside step 11, so its cue never comes, the
   * spray runs on, and the leg ends at 21 psia. 'forbid' has its own injection now, `cooldown11_spray_off_early`. */
  { id: 'cooldown11_spray_off_early', leg: 'pwr_cooldown', route: 'typical', expect: 'forbid',
    why: 'cooldown 11 telling the player to shut the spray below 430 psi, as the step opens: the hot vessel lifts the cold overpressure relief',
    mutate: function (P) { var a = P.steps[10].accs[1]; if (a.p !== 'pressure_mpa') throw new Error('cooldown11_spray_off_early: step 11 moved');
      a.v = 2.96; var d = P.steps[10].do.filter(function (q) { return /reads? below 330 psi/.test(q.t); }); if (d.length !== 1) throw new Error('cooldown11_spray_off_early: the action moved');
      d[0].t = d[0].t.replace('below 330 psi', 'below 430 psi'); } },
  { id: 'cooldown11_flow_graded', leg: 'pwr_cooldown', route: 'pause_2min', expect: 'end_low',
    why: 'cooldown 11 and 12 graded on the spray FLOW: the row ticks with OFF never pressed, and the spray takes the plant far below 335 psi',
    mutate: function (P) { [P.steps[10], P.steps[11]].forEach(function (st) { var a = st.accs.filter(function (e) { return e.p === 'spray_demand_pct'; });
      if (a.length !== 1) throw new Error('cooldown11_flow_graded: the row moved'); a[0].p = 'spray_flow_pct'; }); } },
  { id: 'cooldown10_watch_flow', leg: 'pwr_cooldown', route: 'pause_2min', expect: 'no_watch',
    why: "step 6's watch graded on the spray FLOW: it says the spray is off while the switch stands in MANUAL at 50 %",
    mutate: function (P) { var n = 0; P.steps.forEach(function (st) { (st.watch || []).forEach(function (w) { if (w.id === 'cooldown.spray_until_rhr') { n++; w.p = 'spray_flow_pct'; } }); });
      if (n !== 1) throw new Error('cooldown10_watch_flow: ' + n); } },
  { id: 'cooldown11_old_watch', leg: 'pwr_cooldown', route: 'typical', expect: 'end_low',
    why: 'cooldown 11 as pass 6 met it: one row at 600x, the spray-off a note ("if it falls below 20 degF, press OFF under SPRAY now")',
    mutate: function (P) {
      var st = P.steps[10]; delete st.do;   /* the old card, in the old form */
      st.note = 'Keep COOLDOWN RATE under 100 degF per hour: if the Cooldown Rate High alarm comes in, lower HX SPLIT. The spray is still running and keeps taking SUBCOOLING MARGIN down: if it falls below 20 °F, press OFF under SPRAY now.';
      st.accs = [{ p: 'tavg_c', op: '<', v: 92.5, ask: 'Raise HX SPLIT to 9 % and wait for AVG COOLANT TEMPERATURE to read below 199 °F.', label: 'AVG COOLANT TEMPERATURE below 199 °F' }];
    } },
  /* 2026-12-21 (rc21 CI shard 3 red, run 50884544767): RE-WRITTEN AS THE OLD CARD VERBATIM (git 363e5d82~1, ui/manual_procedures.js).
   * The first form kept today's 11c and only swapped its numbers, so it also kept 11c's 10x cut-off speed (added 2026-12-20) and
   * invented a "30 down to 25" window the old card never had. At 10x the player reads every 40 plant-s and presses OFF within ~1 degF
   * of 30; the margin then bottoms at 10.42 / 10.79 / 10.95 degC against the 11.1 degC (20 degF) alarm, seeds 4242 / 7 / 42 (MEASURED,
   * WR_PEAKS scmin): 0.15-0.68 degC of bite, which seed 42 on Linux lost once #851 moved the noise phase. The old card ran 11c at 60x
   * with no window (one read every 240 plant-s); that is what this injection now plays. Typical route, same seeds: 24.29-24.48 degC. */
  /* RETIRED 2026-12-23 (#855): `cooldown11_spray_30`, the card above. The vessel's steel gives back less heat, so on this plant the margin bottoms
   * at 12.58 degC (22.6 degF), over the 20 degF alarm: the card no longer does the harm. `cooldown11_spray_off_early` proves `forbid` now (#973). */
  /* #807 review item 4 (2026-09-26): cooldown 11 back to its one-row spray form (ungated, met by a press
   * at entry, no way-back line) on the route that presses OFF at entry */
  /* 2026-12-10: 'end_press' -> 'invariant'. The old card let the early press stand, and the leg ENDED at 463 psia; with the cooled vessel
   * head pressure now tops 593, the RHR suction shuts and step 11 never finishes (MEASURED: strand at 465 plant-min). */
  /* 2026-12-11 (#854): 'invariant' -> 'end_press' again. LTOP, armed when the cooldown crosses 322 F, now lifts the PORVs at
   * 425 psia before the 593 psia RHR autoclose, so the old card no longer strands: it COMPLETES at 413 psia (MEASURED), still
   * over the 400 psia RHR limit this route grades. The defect the injection plants is the same; the plant's answer moved. */
  { id: 'spray_row_old_11', leg: 'pwr_cooldown', route: 'spray_off_at_entry', expect: 'end_press',
    why: 'cooldown 11 as it shipped before the review: 11b "when it reads below 30 degF, press OFF", graded on the spray alone',
    mutate: function (P) {
      var st = P.steps[10]; delete st.accs_ordered; delete st.do;   /* the old card, in the old form */
      st.accs = [st.accs[0], { p: 'spray_flow_pct', op: '<', v: 1, ask: 'Watch SUBCOOLING MARGIN, and when it reads below 30 °F, press OFF under SPRAY on the PRESSURIZER (PZR) card.',
        note: 'The spray is still running and keeps taking SUBCOOLING MARGIN down; the Low Subcooling Margin alarm comes in at 20 °F. Shut it much earlier and pressure climbs back over the RHR limit.', wait_speed: 60, label: 'OFF lit under SPRAY' }, st.accs[3]];
    } },
  /* #931: raise power 8 as the 1.9.3 card had it -- no 95 MWe stop, the pulls made at full load */
  { id: 'raise_pull_at_100', leg: 'pwr_raise_power', route: 'typical', expect: 'pulls',
    why: 'raise-power 9 pulling at 100 MWe (the 1.9.3 card): the 103 % rod stop cuts the pulls',
    mutate: function (P) { var st = P.steps[8], tr = st.accs.filter(function (e) { return e.p === 'tavg_tref_dev_c'; })[0]; delete tr.overtaken; tr.v = 0; reword(st, /\+7\.0/g, '+0.0', 2);   /* develop-l: the warm point on the ΔREF card */
      reword(st, /^Type 95 in LOAD/, null); reword(st, /^Wait for BORON CHEM/, null);
      st.accs = [st.accs[4], st.accs[5], tr, st.accs[6]]; st.do.forEach(function (d) { d.rows = d.rows.map(function (r) { return { 2: 2, 4: 0, 5: 1, 6: 3 }[r]; }).filter(function (r) { return r != null; }); }); } },
  { id: 'raise_no_warm_9', leg: 'pwr_raise_power', route: 'reader_slow', expect: 'must_complete',   /* end_band -> must_complete 2026-12-24: the player lets ΔREF turn in step 4 and enters 9 colder: strands at 97 MW, 11 degF off, on 8 of 8 seeds */ /* must_complete -> end_band 2026-12-23-develop-t: with step 4 split the un-warmed slow reader reaches 100 MW and finishes cold: MEASURED -4.8 to -7.7 degF off program on 8 seeds (42 at -7.0) against 5.04, red on 7 of 8 */   /* typical -> reader_slow 2026-12-23: 6a no longer waits, so the instant player reaches step 8 warm enough to finish; the slow reader strands at 9 on seeds 42, 7 and 1 */   /* #873: was end_band. With the governor valves limited (#873) the un-warmed plant no longer lands off-band at 100 MW; it cannot make 100 MW and strands, so the mutant reddens `complete` instead (MEASURED 2026-12-13: strand) */
    why: 'raise-power 9 without its warm-up, 10 without its temperature row: the leg cannot reach 100 MW',
    mutate: function (P) { [8, 9].forEach(function (k) { dropRows(P.steps[k], function (e) { return e.p === 'tavg_tref_dev_c'; }); }); P.steps[9].do.push({ t: 'Do not tap INSERT or WITHDRAW.', rows: [1] }); } },
  { id: 'raise_no_low_boron_9', leg: 'pwr_raise_power', route: 'dawdle_9', expect: 'must_complete',
    why: 'raise-power 9 without its lower-the-boron line: a dawdler runs out of rods',
    mutate: function (P) { reword(P.steps[8], /^The rods are at 619, near the top\. Lower/, null); } },   /* #944: the line moved into 8c's ask */
  /* #944 S-7: raise 6a without its INSERT line, the card the routes actually played before #944 (the route's pattern missed the card) */
  /* RE-POINTED 2026-12-14 (#884) typical -> overpull_60. With the level PI's integral 15 -> 60 s the un-tapped typical route peaks
   * 585.4 degF in 6a (tile 585, ON the 585 bar: blind), 589.2 at the old gain. The defect is unchanged elsewhere -- MEASURED, the same
   * mutant, seed 42: overpull_60 591.3, early_pull_20 589.3, band_floor 587.0, rods_before_load 585.6, past_619 585.4, early_pull 585.2,
   * hot_stage4 584.6, late_pull 582.8 degF; the card's taps hold every completing route at 569-574. overpull_60 has the most margin. */
  { id: 'raise_no_low_boron_9_offgrid', leg: 'pwr_raise_power', route: 'dawdle_9_offgrid', expect: 'must_complete',
    why: 'raise-power 9 without its lower-the-boron line, on the dawdler who crosses 619: he runs out of rods',
    mutate: function (P) { reword(P.steps[8], /^The rods are at 619, near the top\. Lower/, null); } },
  /* #963 S-2: the set rule as it read before #963 ("one tap per degree off, a plant-minute apart"), on the reader who takes it as one
   * tap a plant-minute: SG LO-LO trip in step 4 (MEASURED 58.9 / 59.8 plant-min, seeds 42 / 7) */
  /* #963 round 2 (critic M-1): 9c without "Above 101 % REACTOR POWER, tap WITHDRAW once" -- the 2-tap set at full load meets the 103 %
   * power-range rod stop. MEASURED typical, 15 seeds: cut on 42 and 4 (asked 2, got 1 at 101.5-101.6 %) without it, none with it. */
  /* SEED 4, not the default 42 (2026-12-21-develop-e, #860). The clause is a seed-dependent protection (#963 round 2: 4/15 and 2/15 seeds
   * cut without it). #860 moved hot pump heat -89 kW and seed 42's mutant set no longer reaches 103 % (MEASURED, no cut); seeds 1-13, 99,
   * 123 swept on the new plant: seeds 2 and 4 cut (3 asked, 2 got, 101.5 / 101.4 %), the rest none. Seed 4 bites on BOTH plants: develop
   * de1e43eb mutant cut 2 -> 1 at 101.5 %; unmutated seed 4 on this plant cuts nothing. The typical route's own `pulls` stays on seed 42. */
  /* raise_9_set_at_full RETIRED 2026-12-21 (#851). Once instrument noise follows the seed, the mutant (9c without its one-tap clause)
   * reaches 102.23-102.86 % at step 9 against the 103 % rod stop on 12 seeds (1,2,3,4,5,7,13,42,99,123,2024,4242) and no pull is cut.
   * Its old bites (2-4 of 15 seeds) were the shared noise stream, one ride counted as many. The clause stays in the text: it keeps
   * 0.1-0.8 points of margin the player can lose by tapping late. Re-arm it if a plant change brings the step-9 peak to 103 %. */
  /* seed 42 -> 7, 2026-12-23-develop-t: with 15 and 30 MWe in two steps one tap a plant-minute no longer trips step 4; it strands step 10 on 4 of 8 seeds (2 3 6 7) and takes
   * 1338 to 1739 s in all. */
  { id: 'raise_pace_old', leg: 'pwr_raise_power', route: 'literal_pace', expect: 'must_complete', seed: 7,
    why: 'raise power 4-9 with the pre-#963 set rule, "a plant-minute apart" and no "in one go": one tap a plant-minute never catches up, and the ride strands at step 10',
    mutate: function (P) { var n = 0; P.steps.forEach(function (st) { (st.do || []).forEach(function (d) { var o = d.t;
      d.t = o.replace(/, at most \d+\.(?: (?:Then w|W)ait a plant-minute\.)?$/, ', a plant-minute apart.'); if (d.t !== o) n += d.rows.filter(function (r) { return st.accs[r].p === 'tavg_tref_dev_c' || st.accs[r].p === 'mwe_output'; }).length; }); });
      if (n < 11) throw new Error('raise_pace_old: the set rule moved (' + n + ' rows)'); } },
  /* The cap's work, re-aimed 2026-12-23-develop-r. On cold_late_6 it no longer decides anything (6 paired runs: same end with and without). On the reading
   * player after the startup it does: MEASURED seed 42, step 4 takes 154 s capped at 8 and 214 s uncapped, with the pressurizer heaters shed. */
  /* seed 42 -> 14, 2026-12-23-develop-s: on the pressurizer that loses heat the uncapped set runs step 4 past 180 s on 4 of 18 seeds (99, 11, 13, 14: 211 to 219 s; the
   * other 14: 137 to 149). Capped, the same four take 151 to 152 s. */
  /* seed 14 -> 42, 2026-12-23-develop-t, on the split: uncapped, step 5 takes 146 s on seed 42 (76 capped); the other 7 of 8 seeds stay under. The bound for every step
   * but 9 is 140 s now (see `real_s`). */
  { id: 'raise_set_uncapped', chain: 'reader', leg: 'pwr_raise_power', route: 'reader', expect: 'set_cap',   /* real_s -> set_cap, 2026-12-23: see set_cap */
    why: 'raise-power 4-9 with "up to 8" cut from the set rule: the player taps more than 8 times in one go',
    mutate: function (P) { var n = 0; P.steps.forEach(function (st) { (st.do || []).forEach(function (d) { if (!d.fix && /, at most 8/.test(d.t)) { d.t = d.t.replace(', at most 8', ' in one go'); n++; } }); });
      if (n < 7) throw new Error('raise_set_uncapped: the set rule moved (' + n + ' actions)'); } },
  { id: 'raise_insert_slow_10', leg: 'pwr_raise_power', route: 'double_dose', expect: 'must_complete',
    /* #966 (2026-12-20, MEASURED job runs): at 3 taps per 5 plant-minutes the doubled dose now COMPLETES (238.2 plant-min, 100 MWe,
     * Tavg 578.9 degF); before #966 it tripped on OTdT at 193.6 plant-min with ΔREF +53 degF, a load the one-sample runback nibbles had
     * cut. Slowed to 3 taps per 10 plant-minutes it still trips on OTdT (193.8 plant-min, ΔREF +55 degF) on the held rod stop. */
    why: 'raise-power 10 with the INSERT line slowed to 3 taps per 10 plant-minutes: a doubled dose trips on overtemperature delta-T',
    mutate: function (P) { reword(P.steps[9], /^Tap once for each degree from 0, at most 8\./, 'tap 3 times every 10 plant-minutes'); } },   /* develop-l: the ΔREF card's pace, slowed; #963: the set wording */
  { id: 'raise_10_no_dose', leg: 'pwr_raise_power', route: 'past_619', expect: 'must_complete',   /* MEASURED 2026-12-24: the bank sits at 627, ΔREF falls to −51 °F, no way on */
    why: 'raise-power 10 without its boron dose: a player who lands cold with the rods at 619 goes back to 95 MWe and has nothing left to warm the water with',
    mutate: function (P) { reword(P.steps[9], /^The rods are at 619, near the top\. Lower/, null); } },
  { id: 'raise_no_insert_9g', leg: 'pwr_raise_power', route: 'past_619', expect: 'must_complete',
    why: 'raise-power 9g without its INSERT line: rods above 619 strand',
    mutate: function (P) { reword(P.steps[8], /above 619\. At 100 MW, tap INSERT until/, null); } },
  { id: 'raise_tap_falling_4', leg: 'pwr_raise_power', route: 'typical', expect: 'turned',
    why: 'the player who taps WITHDRAW in raise 4 while ΔREF still falls',
    override: { 'cmd:set_load_target:1': { policy: 'to_band', tref: 557, dead: 0.5, dead_hi: 5, pull: 10, dwell: 60, bound_s: 3600, no_turn: true } } },
  /* RE-POINTED 2026-12-13 (#873 critic round 2 M2) from dawdle_10 to short_warm. History: raise_output_latch_9 (9b's OUTPUT row made one-sided `>= 99.5`, so it latched on entry
   * and the drop to 95 MW finished the leg there) needs a route that ENTERS step 9 at 99.5 MW or more and then takes the cool recovery.
   * With the governor valves limited none of the earlier routes did: OUTPUT reaches 99.5 MW only at Tavg 573.5 degF or above (wide open at
   * 574.4, MEASURED engine-direct), the drop fires below 576.5. dawdle_10 now has step 8 relieved at 93.0 MWe / 561.8 degF and enters
   * step 9 at 96.8 MWe (reviewer MEASURED 2026-12-13); dawdle_9 enters at 100 MW and ends 581.2 degF with no drop (the mutant read
   * '100.0 MW, 1.1 degF off program'). short_warm enters step 9 at 575.9 degF, 100.00 MWe (MEASURED). */
  /* #873 critic round 2 M1: the GOVERNOR-pinned relief on 8d/8f without `live` arms on a pinned spell early in step 8 and latches
   * once the row is reached on a warmed plant: own_warm must see it on a route that arrives warm. */
  /* raise_no_recovery_9 RETIRED 2026-12-14-develop-l (premise gone, MEASURED): on the ΔREF card its route completes without the line (see TUNING_LOG develop-l) */
  /* #870, the boron plan the owner retired: startup diluted to 719 ppm (critical near bank 207, bank D on the bottom) ... */
  { id: 'old_boron_startup', route: 'typical', expect: 'rods',
    why: 'startup 2 back at 719 ppm (critical near bank 207, banks A-C still in the core)',
    mutate: OLD_BORON_STARTUP, override: OLD_BORON_TOPS },
  /* ... and the climb diluted to 660, which left the bank at 309 of 627 at full power, under the 439-step limit. */
  { id: 'old_boron_plan', chain: true, leg: 'pwr_raise_power', route: 'chain', expect: 'rods',
    why: 'the old plan on the chain: startup at 719 ppm, the climb to 660 (bank near 309 at full power, limit 439)',
    legs: { pwr_startup: { mutate: OLD_BORON_STARTUP, override: OLD_BORON_TOPS },
            pwr_raise_power: { mutate: function (P) {
              P.steps[2].accs[0].v = 660; P.steps[2].accs[0].cmd.value = 660;   /* row 3: the ON row went, the target is row 0 */ if (P.steps[2].cmd) P.steps[2].cmd.value = 660;
              dropRows(P.steps[6], function (e) { return e.p === 'boron_ppm'; });
              P.steps[8].accs.forEach(function (e) { if (e.p === 'boron_ppm') e.v = 663.5; });
            } } } },
  /* #870 review H-1: stage 1 back to one 10 -> 30 MWe move: the sag takes PZR LEVEL through 17 %, letdown isolates, high-level trip */
  /* #870 review M-4: no bring-to-program row -- the chain reads -13.9 degF before LOAD is touched, so the lag proves nothing */
  { id: 'raise_no_program_first_4', chain: true, leg: 'pwr_raise_power', route: 'chain', expect: 'own_row',
    why: 'raise-power 4 as a LEVEL (delta-REF at -2 degF or lower) with no 545 degF row: already true on the chain when LOAD is pressed',
    mutate: function (P) { var lr = P.steps[3].accs[4]; lr.op = '<='; lr.v = -1.111; delete lr.window; delete lr.with;
      P.steps[3].accs.splice(1, 1, { p: 'tavg_c', op: '>', v: 0, label: 'mutant: any temperature' }); } },
  /* `shutdown_from_full` RETIRED 2026-12-18 (#880): its subject -- LOAD 0 at 100 % tripping the reactor before the step
   * that scrams it -- is gone with the order; the scram is step 1 now. Replaced by the old order itself: */
  /* 2026-12-21-develop-g: shutdown step 1 without its scram note -- a no-note step, where `named_alarms` never looked; Reactor Trip and
   * Turbine Trip light at the press (+30 s, MEASURED seed 42) and only `named_wc` sees them. */
  { id: 'shutdown_1_trip_unnamed', leg: 'pwr_shutdown', route: 'typical', expect: 'named_wc',
    why: 'shutdown step 1 with no "expected" note -- the scram raises Reactor Trip and Turbine Trip unnamed',
    mutate: function (P) { if (!P.steps[0].alarm) throw new Error('shutdown_1_trip_unnamed: no line to delete'); delete P.steps[0].alarm; delete P.steps[0].predicts_alarms; } },
  /* 2026-12-24, the short form: each promised or named alarm line deleted, seen by the alarm grading of the route that lights it */
  { id: 'cooldown_1_no_alarm_line', chain: 'down', leg: 'pwr_cooldown', route: 'chain', expect: 'named_alarms',
    why: 'cooldown 1 without its alarm line: the condenser hotwell alarm light unnamed',
    mutate: function (P) { if (!P.steps[0].alarm) throw new Error('cooldown_1_no_alarm_line: no line to delete'); delete P.steps[0].alarm; delete P.steps[0].predicts_alarms; } },
  { id: 'cooldown_2_no_alarm_line', leg: 'pwr_cooldown', route: 'typical', expect: 'named_alarms',
    why: 'cooldown 2 without its alarm line: the relief valve and low pressure alarms light unnamed',
    mutate: function (P) { if (!P.steps[1].alarm) throw new Error('cooldown_2_no_alarm_line: no line to delete'); delete P.steps[1].alarm; delete P.steps[1].predicts_alarms; } },
  { id: 'cooldown_4_no_alarm_line', leg: 'pwr_cooldown', route: 'typical', expect: 'named_alarms',
    why: 'cooldown 4 without its alarm line: the coolant temperature, hotwell and shutdown cooling alarms light unnamed',
    mutate: function (P) { if (!P.steps[3].alarm) throw new Error('cooldown_4_no_alarm_line: no line to delete'); delete P.steps[3].alarm; delete P.steps[3].predicts_alarms; } },
  { id: 'cooldown_5_no_alarm_line', leg: 'pwr_cooldown', route: 'typical', expect: 'named_alarms',
    why: 'cooldown 5 without its alarm line: the relief valve alarm light unnamed',
    mutate: function (P) { if (!P.steps[4].alarm) throw new Error('cooldown_5_no_alarm_line: no line to delete'); delete P.steps[4].alarm; delete P.steps[4].predicts_alarms; } },
  { id: 'cooldown_6_no_alarm_line', leg: 'pwr_cooldown', route: 'typical', expect: 'named_alarms',
    why: 'cooldown 6 without its alarm line: the accumulator alarm light unnamed',
    mutate: function (P) { if (!P.steps[5].alarm) throw new Error('cooldown_6_no_alarm_line: no line to delete'); delete P.steps[5].alarm; delete P.steps[5].predicts_alarms; } },
  /* shutdown 3 has no alarm line: no route lights Cooldown Rate High, MEASURED 2026-12-24 on typical, dump_auto_late and chain down, 8 seeds each. The note behind More still names it. */
  { id: 'shutdown_old_order', leg: 'pwr_shutdown', route: 'typical', expect: 'no_lift',
    why: 'pwr_shutdown as it was before #880 (LOAD 0, then the scram a minute\'s read later): an SG safety valve lifts',
    mutate: function (P) { var a = P.steps[0], b = P.steps[1]; P.steps[0] = b; P.steps[1] = a; } },
  { id: 'raise_one_move_4', leg: 'pwr_raise_power', route: 'late_pull', expect: 'forbid',   /* must_complete -> forbid 2026-12-23: the one-move card now finishes (56.0 plant-min) through a 12 % level */
    why: 'raise-power 4 as one 10 to 30 MWe move (the card before review H-1): a late first pull lights Pressurizer Level Very Low',
    mutate: function (P) { if (P.steps[3].cmd.mwe !== 15 || P.steps[4].cmd.mwe !== 30) throw new Error('raise_one_move_4: steps 4 and 5 moved'); P.steps.splice(3, 1); } },   /* the 15 MWe step cut (its own step since 2026-12-23) */
  { id: 'raise_no_boron_hold', chain: true, leg: 'pwr_raise_power', route: 'chain', expect: 'rods',
    /* 2026-12-10: dropping the wait alone no longer pins. The 75 MWe sag now stops at 540 °F, not 530, so the player pulls
     * less: bank 617-624 over seeds 42/7/123/1 (587-600 with the wait). The cause is the swept head (#858), and the pulls that
     * follow: HEAD_BYPASS_FRAC 0 brings back 530, 627 and the hi_pzr_level trip, seeds 42 and 123. Not proof of which part: that
     * comparison plant carries the old 123 °F (51 °C) slug of head water the whole way. So the target is also set 20 ppm high: pinned on 627, seeds 42 and 7. */
    why: 'raise-power without step 7\'s boron wait, and diluting to 880 ppm, not 855 (the bank reaches its 627 top stop)',
    mutate: function (P) { [6, 8].forEach(function (k) { dropRows(P.steps[k], function (e) { return e.p === 'boron_ppm'; }); });
      var s3 = P.steps[2], hit = 0; s3.cmd = Object.assign({}, s3.cmd, { value: 880 });
      s3.accs.forEach(function (e) { if (e.p === 'boron_target_ppm') { e.v = 880; e.cmd = Object.assign({}, e.cmd, { value: 880 }); reword(s3, /855/, '880'); hit++; } });
      if (!hit) throw new Error('raise_no_boron_hold: step 3 has no boron_target_ppm row'); } },
  /* raise_old_settle_band RETIRED 2026-12-14-develop-l (premise gone, MEASURED): on the ΔREF card its route completes without the line (see TUNING_LOG develop-l) */
  /* RETIRED 2026-09-28: `cooldown_until_flat` (cooldown 4 as a stair read "until flat"). The card has no
   * stair to read any more -- one typed target (the automatic ramp) -- so there is no old wording to
   * re-open; kept as a stair it would still red on `stated`, but only because the limiter makes any
   * stair take ~3.4 plant-hours, which is not what it claimed to witness. */
  /* LAYMAN PASS 7 (2026-09-26) S-1: raise-power 5b back to the cmd-kind "Rods withdrawn" row, on
   * the route whose stage 5 never leaves its band. Measured on the old card: 0 steps withdrawn,
   * every graded row reading met, Continue dark until a rod press the text argued against. */
  /* RE-ARMED 2026-09-26 (#807 item 2, the boron makeup-path holdup): on route hot_stage4 stage 5 now dips to
   * 556.8-556.9 degF, 0.1-0.2 under the band's 557 edge, so that route's reader pulls 5 and the press-only row is
   * satisfied -- BLIND on seeds 42/7/123. A hotter stage 4 does not help (40 steps: stage 4 ends 562.5, stage 5
   * still dips to 556.9 as LOAD comes on). The pass-7 premise is a player whose stage 5 never READS below its band:
   * here the whole-degree reader (withdraws only when the tile, rounded, reads under 557 -- dead 5.5) on the same
   * 32-step hot stage 4, as a route override on typical (a mistake's own `set` would win over it). */
  /* RELATIONS PLAN, raise power 4 (2026-10-15): the row-level `overtaken` is what lets a player who pulled rods
   * ahead of the load finish the stage; and the typical route must tick the relation on its own, not by the relief. */
  { id: 'raise_no_row_overtaken_4', leg: 'pwr_raise_power', route: 'early_pull_20', expect: 'must_complete',   /* invariant -> must_complete 2026-12-23: the stranded plant trips on SG LO-LO (34.9 plant-min) since #950's hotwell. Either end is a leg that did not finish, which is the defect */
    why: 'raise-power 4 relation row without its row-level overtaken (rods led the load, the lag never shows): strand',
    mutate: function (P) { delete P.steps[3].accs.filter(function (e) { return e.p === 'tavg_tref_dev_c' && e.op === 'moves'; })[0].overtaken; } },
  { id: 'raise_row_always_overtaken_4', leg: 'pwr_raise_power', route: 'typical', expect: 'own_row',
    why: 'raise-power 4 relation row overtaken on any reading: the typical route ticks it by the relief, not by the relation',
    mutate: function (P) { var e = P.steps[3].accs.filter(function (x) { return x.p === 'tavg_tref_dev_c' && x.op === 'moves'; })[0]; e.overtaken.op = '>='; e.overtaken.v = -99; e.v = 99; } },
  /* dead_hi 7 -> 16 (#885 + #870, 2026-12-09): the fixture must hand stage 5 a plant that needs no rods.
   * low_power used to boot with C-7 latched and the dumps bled the overpull down; shut, #870's 75-step
   * pull enters stage 5 at 573.9 degF and peaks 574.8 (MEASURED), and at dead_hi 7 or 12 the player
   * INSERTS 10 steps, which the press-only row takes as its press. Never under the 557 floor.
   * 75 -> 72 (#872, 2026-12-12): the steam-flow shrink moves the gauge the feed controller reads, and stage 4 now peaks
   * 574.9 degF (was 574.8) -- but at 75 the 4th stage's latched 557-576 band row (ceiling 575.6) missed its window and the route
   * stranded at stage 4 (never reaching the injected stage 5): the pre-existing knife edge, not the defect. MEASURED, seed 42:
   * 75 strands; 72 and 70 complete with the cmdwait on 5b 'Rods withdrawn' (the defect, 120 s held, same as at 75 before #872);
   * 68 and 65 reach stage 5 at 563 degF, where the press-only row ticks honestly and the injection is blind. 72 stays closest to #870's pull. */
  /* RETIRED 2026-12-14-develop-l with the old raise-power rod rows (owner realism row 5, the ΔREF card) -- the defect each re-opened
   * no longer arises on any route of the new card, so the mutant reads green and proves nothing (MEASURED, seed 42):
   *   raise_no_6a_insert   6a ticks on entry on every route (0.05 plant-min typical): the slower ΔREF climb reaches stage 3 after
   *                        the dilution has passed 885 ppm, so no route waits on it. `wait_peak` is produced again since 2026-12-23: it reads the band top off step 6's latched temperature row.
   *   raise_output_latch_9 9's drop to 95 MW now fires only at the top of travel (past_619, dawdle_10); with OUTPUT one-sided the leg
   *                        still ended at 100.0 MW on both (end_band green).
   *   raise_relief_not_live_8, rods_row_5b  own ticks / no flash on past_619, slow_climb and typical: the governor-pinned spell and the
   *                        press-only rod row belonged to the Tavg-target pulls this card no longer has.
   * Their checks (`wait_peak`, `end_band`, `own_warm`, `flash`) still run on every route.
   * WHAT IS LEFT GUARDING THEM (critic L2, develop-l): 6a's "tap INSERT whenever ΔREF reads above +1.0" and step 9's one-sided OUTPUT row
   * are now guarded only by step 9's 5-minute ΔREF hold (and its `~` OUTPUT 99-101 row): no injection of their own reds them. */
  /* 2026-12-14-develop-l (owner realism row 5, the ΔREF card). A BAND TOO WIDE PASSES A MISTAKE: every hold row graded at ±10 degF,
   * so overpull_60's hold rows tick on readings the card's printed ±1.5 refuses -> `dref_hold` reds. */
  { id: 'raise_fight_dilution', leg: 'pwr_raise_power', route: 'reader', expect: 'real_s',
    why: 'raise-power 4-8 as 1.11.x graded them, ΔREF held within +/-1.5 degF for 2 plant-minutes: the player fights the dilution',
    mutate: function (P) { var n = 0; [3, 4, 5, 6, 7].forEach(function (k) { var st = P.steps[k]; st.accs.forEach(function (e, q) { if (e.p === 'tavg_tref_dev_c' && e.hold_s) { e.v = 0; e.tol = 0.861; e.hold_s = 120;
      st.do.forEach(function (d) { if (d.rows.indexOf(q) >= 0) d.t = d.t.replace('below −1.5', 'below −1.0').replace('above +5.0', 'above +1.0'); }); e.label = 'ΔREF held within ±1.5 °F for 2 plant-minutes'; n++; } }); });
      if (n !== 5) throw new Error('raise_fight_dilution: the band rows moved (' + n + ')'); } },
  { id: 'raise_7a_waits', leg: 'pwr_raise_power', route: 'reader', expect: 'dref_peak',
    why: 'raise-power 7a without its overtaken: the reading player waits for the boron while the water warms',
    mutate: function (P) { var e = P.steps[6].accs[0]; if (!e.overtaken) throw new Error('raise_7a_waits: no overtaken on 7a'); delete e.overtaken;
      reword(P.steps[6], /^Wait for BORON CHEM.*/, 'Wait for BORON CHEM to read 885 ppm or below. Whenever ΔREF reads above +5.0 °F, tap INSERT once for each degree above 0, at most 8. Then wait a plant-minute.'); } },
  /* seed 42 -> 5, 2026-12-23-develop-s: seed 42 no longer lights the alarm in step 7, and the injection read red only on step 9's undeclared Pressurizer Pressure Low.
   * It lights in step 7 on 5 of 8 chained reading rides (7 1 5 123 99; not 42 2 3). */
  /* 5 -> 14, 2026-12-23-develop-t: on the split it lights in step 8 on 7 of 8 chained seeds, not 5; on 14 and 7 the drop also costs 130 to 160 s. */
  /* step 8 on the chain -> step 7 from the menu, 2026-12-24: once the player lets ΔREF turn in step 4 the alarm lights in 7 on 8 of 8 seeds, in 8 on none */
  { id: 'raise_7_alarm_drops', leg: 'pwr_raise_power', route: 'reader', expect: 'clock_kept',
    why: 'raise-power 7 without heatup_rate_high in expect_alarms: the alarm drops the clock to 1x in step 7',
    mutate: function (P) { var x = P.steps[6].expect_alarms, q = x.indexOf('heatup_rate_high'); if (q < 0) throw new Error('raise_7_alarm_drops: not declared'); x.splice(q, 1); } },
  { id: 'raise_pause_4_unlatched', leg: 'pwr_raise_power', route: 'pause_4', expect: 'stays_lit',
    why: 'raise-power 4 with its ΔREF row unlatched: Continue goes dark on a player who pauses 5 minutes at 15 MWe',
    mutate: function (P) { var e = P.steps[3].accs.filter(function (x) { return x.p === 'tavg_tref_dev_c' && x.hold_s && x.latch; }); if (e.length !== 1) throw new Error('raise_pause_4_unlatched: ' + e.length); delete e[0].latch; } },
  { id: 'raise_pause_unlatched', chain: 'pause_5', leg: 'pwr_raise_power', route: 'pause_5', expect: 'stays_lit',
    why: 'raise-power 5 with its temperature row unlatched: Continue goes dark on a player who pauses 5 minutes on it',
    mutate: function (P) { var n = 0; [4, 5].forEach(function (k) { P.steps[k].accs.forEach(function (e) { if (e.cont && e.p === 'tavg_c' && e.latch) { delete e.latch; n++; } }); }); if (n !== 2) throw new Error('raise_pause_unlatched: ' + n); } },
  { id: 'raise_pause_7_unlatched', chain: 'pause_7', leg: 'pwr_raise_power', route: 'pause_7', expect: 'stays_lit',
    why: 'raise-power 7 with its ΔREF and temperature rows unlatched: Continue goes dark in a 5-minute pause',
    mutate: function (P) { var e = P.steps[6].accs.filter(function (x) { return x.latch && (x.cont && x.p === 'tavg_c' || x.hold_s && x.p === 'tavg_tref_dev_c'); }); if (e.length !== 2) throw new Error('raise_pause_7_unlatched: ' + e.length); e.forEach(function (x) { delete x.latch; }); } },   /* + the ΔREF row, 2026-12-24: the temperature row alone stays lit on 8 of 8 seeds now that step 4 lets ΔREF turn */
  /* seed 42 -> 123, 2026-12-23-develop-s: on the pressurizer that loses heat the water in step 7 peaks at 583.0 to 586.1 °F over 20 minutes and leaves the row's band on
   * 3 of 8 seeds: dark after 900 s (123), 975 s (5), 1020 s (2); 42 peaks at 584.7 and stays lit. */
  { id: 'raise_pause_8_unlatched', leg: 'pwr_raise_power', route: 'pause_8', expect: 'stays_lit', seed: 123,
    why: 'raise-power 8 with its temperature row unlatched: Continue goes dark 900 s into a 20-minute pause',
    mutate: function (P) { var e = P.steps[7].accs.filter(function (x) { return x.cont && x.p === 'tavg_c' && x.latch; }); if (e.length !== 1) throw new Error('raise_pause_8_unlatched: ' + e.length); delete e[0].latch; } },
  { id: 'raise_dref_band_wide', leg: 'pwr_raise_power', route: 'overpull_60', expect: 'dref_hold',
    why: 'raise-power band rows graded at +/-20 degF while the card prints -1.5 to +5.0: a mistake route ticks them off-band',
    mutate: function (P) { P.steps.forEach(function (st) { (st.accs || []).forEach(function (e) { if (e.p === 'tavg_tref_dev_c' && e.hold_s) e.tol = 11.111; }); }); } },
  /* ...and THE LETDOWN CUE (develop-l, late_pull adjudicated under HR9): the 17 % cut isolates letdown and it stays shut until the
   * operator presses OPEN (WTSM 4.1.3.1; pwr2_engine 'letdown'), so the reheat fills the pressurizer. The sentence cut from the
   * notes, late_pull_7 (seed 42 dips to 14.6 % in stage 1) trips on PRESSURIZER LEVEL high -> `must_complete` reds. */
  /* 2026-12-23: step 7 without its LETDOWN line (the 1.11.3-rc31 card). The late player's step 6 checks itself off 26.3 plant-minutes after LOAD 50 with
   * letdown still shut, and step 7 said nothing about it: MEASURED trip on pressurizer level high 7.3 plant-minutes later on 8 of 8 seeds; with the line, 0 of 8. */
  { id: 'raise_7_no_letdown_cue', leg: 'pwr_raise_power', route: 'cold_late_6', expect: 'must_complete',
    why: 'raise-power 7 never says to re-open an isolated letdown: the player back from a long absence trips on pressurizer level high',
    mutate: function (P) { reword(P.steps[6], /^LETDOWN reads ISOLATED/, null); } },
  { id: 'raise_no_letdown_cue', leg: 'pwr_raise_power', route: 'late_pull_7', expect: 'must_complete',
    why: 'the card never says to re-open an isolated letdown: a player late on the rods trips on pressurizer level high',
    mutate: function (P) { [3, 4, 5, 6].forEach(function (k) { reword(P.steps[k], /^LETDOWN reads ISOLATED/, null); }); } },
  /* ...and THE DAWDLER WHO DOSES LATE (develop-l): 8c's trigger moved 619 -> 626 -> dawdle_9 'rods' red (bank at or past 619) */
  { id: 'raise_dawdle_no_dose', leg: 'pwr_raise_power', route: 'dawdle_9', expect: 'rods',   /* trigger 626 -> 627 (2026-12-23): on the warmer climb the dawdler stops at 626 exactly, one step short of the stop the check grades */
    why: 'the card doses only at the top stop (627), not at 619: the dawdler pulls to the 627 top stop in step 9 before dosing',
    /* the sentence CUT strands the dawdler at step 8 (MEASURED, 480 plant-min bound, no 'rods' verdict), so the injection moves the trigger */
    mutate: function (P) { reword(P.steps[8], /^The rods are at 619, /, 'The rods are at 627, '); } },
  /* ...and THE RECIPE PLAYER WHO IGNORES THE READOUT: the old card's pulls (10 a plant-minute while OUTPUT climbs) and no trim, on the
   * card as shipped -> the leg cannot complete (`complete` reds). No mutation: the route is the injection. */
  { id: 'raise_recipe_ignores_dref', leg: 'pwr_raise_power', route: 'typical', expect: 'complete',
    override: { 'cmd:set_load_target:1': { policy: 'to_band', recipe: 10, dwell: 60, bound_s: 3600 }, 'cmd:set_load_target:2': { policy: 'to_band', recipe: 10, dwell: 60, bound_s: 3600 }, 'cmd:set_load_target:3': { policy: 'to_band', recipe: 10, dwell: 60, bound_s: 3600 },
                'cmd:set_load_target:4': { policy: 'to_band', recipe: 5, dwell: 60, bound_s: 3600 }, 'cmd:set_load_target:5': { policy: 'to_band', recipe: 5, dwell: 60, bound_s: 3600 } },
    why: 'a player who pulls the old card\'s fixed steps and never reads ΔREF: the hold rows refuse him',
    mutate: function () {} },
  /* LAYMAN PASS 7 (2026-09-26) S-5: lower-power 2 as the old card read it, LOAD 100 -> 75 MW at once and
   * the rods left alone. MEASURED on the chain: tile 595.3 degF, Pressurizer Pressure High, High
   * Coolant Temperature and Heatup Rate High in steps 2-3. */
  /* OWNER RULING 2026-09-26 ("Walk them too"): lower-power 4/5/6 as the OLD card read them -- LOAD
   * straight to 50/30/15 MW, then 3-step inserts a plant-minute apart to the band top. MEASURED on
   * the chain (walked -> one cut): step 4 576.5 -> 585.4 degF with Pressurizer Pressure High and
   * SG Pressure High; step 5 568.0 -> 574.6 degF (card: "under about 572") with SG Pressure High;
   * step 6 561.5 -> 563.8 degF, no alarm -- the one cut does no measured harm at 15 MW and step 6
   * has NO old-card injection (none goes red honestly). The OTHER half of the change is proven on
   * step 4: its OUTPUT row back at +/-5, where the 55 MW tread (54.8 on the gauge) meets it and the
   * next reading (55.07) un-ticks it, MEASURED 6.5 s met. The same mutation on step 6 stayed green
   * (the 20 MW tread's noise did not cross 20.0 inside PASS_S), so it is not claimed there. */
  /* lower_load_step4 / lower_load_step5 RETIRED 2026-09-27-develop-a (second pass): mode 3 to mode 1 step 14c now
   * hands this leg a steam dump in TAVG (the plant the standalone ICs already boot), and on it the OLD card's one cut
   * does no measured harm -- a step over 10 % arms C-7 and the loss-of-load dump carries it. MEASURED on the chain,
   * seed 42: step 4 one cut 576.3 degF (walked 577.3), step 5 567.9 (walked 567.9), no alarm on either, so both
   * went BLIND and the notes' one-cut sentences were cut. Re-aim tried: the walk with its 3-step inserts off --
   * step 4 580.5 degF against "under about 580" (0.5 degF, one seed: the lower_output_tol4 kind of edge, not a
   * gate), step 5 570.8 against 572 (blind). The inserts' claim is proven on step 2 (lower_no_inserts_2 below). */
  /* lower_output_tol4 RETIRED 2026-09-26 (#807 item 2, exp/807e1): it pinned a NOISE BIFURCATION on the boron
   * makeup-path holdup plant. 4a at +/-5 MW: red on 2 of 6 seeds (7 and 2), BLIND on gate seed 42 -- the 55 MW tread
   * settles ON the edge and the band debounce holds the tick. 4a/5a/6a at +/-4.9: red on 4 of 6 (42, 2, 7, 1), then
   * BLIND on seed 42 again in the gate run after an unrelated grading change on step 1 moved the noise phase. At
   * +/-4.8: red on 0 of 6; slower 3-minute treads: 2 of 6. MEASURED, seeds 42/7/123/1/2/3, route runner --job. No
   * tolerance mutation makes the tread tick-then-release deterministic, so it cannot stand as a gate injection. The
   * +/-2 MW rows it defended are unchanged; the un-tick detector itself is still proven by no_latch_9a (expect flash). */
  /* lower_load_step (one 25 MW cut, rods left alone) RE-AIMED 2026-09-27-develop-a (second pass): on the TAVG-mode
   * chain the one cut peaks 584.8 degF with no alarm (C-7 arms the loss-of-load dump), so its "forbid" went BLIND.
   * What 2b still claims on this plant is that the 3-step inserts hold AVG COOLANT TEMPERATURE "under about 587 degF"
   * while the load walks down (the walk does not arm C-7). So the defect is the card WITHOUT its inserts: the same
   * 5 MW walk, rods left alone. MEASURED on the chain: 589.3 / 589.1 / 589.1 degF, seeds 42 / 7 / 123 (walked with
   * the inserts: 584.7), no alarm -> "peak" red. The "forbid" verdict keeps its proof in cooldown11_old_watch. */
  /* RELATIONS PLAN, lower power 2 (2026-10-15): the row-level `overtaken` is what lets a player who drove rods ahead
   * of the load finish the step; and the typical route must tick the relation on its own, not by the relief. */
  { id: 'lower_no_row_overtaken_2', leg: 'pwr_lower_power', route: 'rods_lead_2', expect: 'invariant',
    why: 'lower-power 2 relation row without its row-level overtaken (rods led the load, the water cooled): strand',
    mutate: function (P) { delete P.steps[1].accs.filter(function (e) { return e.op === 'moves'; })[0].overtaken; } },
  /* #879 (owner, 2026-12-11): the boron target he retired. The slow cutter ends the leg under the band and the floor row holds it open. */
  { id: 'lower_boron_719', leg: 'pwr_lower_power', route: 'slow_cut_180', expect: 'must_complete',
    why: 'lower-power 1 back at 719 ppm: the slow cutter ends below the band (539 degF), so 5d\'s floor row never ticks',
    mutate: function (P) { var e = P.steps[0].accs[0]; P.steps[0].cmd.value = e.cmd.value = 719; e.p = 'boron_target_ppm'; e.op = '~'; e.v = 719; e.tol = 0.5; } },
  /* lower_last_step_unsettled RETIRED 2026-12-18 (#959, the walked load). It pinned "step 5 without its COOLDOWN RATE row, 10 taps after the
   * last cut: COOLDOWN RATE HI 80 to 110 plant-s after the last tick" -- measured when each cut landed whole. On the walked load the
   * mutant ends the card at 5.2 plant-min of step 5 and the plant cools on at -78 to -94 degF/hr for the 10 untouched plant-minutes
   * (Tavg 551 -> 538-543 degF) without COOLDOWN RATE HI, PZR PRESS LOW or SG PRESS HIGH -- MEASURED seed 42, four tap forms: 10 a
   * plant-minute after the walk (-78), + the card's walk taps (-87), 8 per half-minute walk taps (-85), 10 a minute through the walk at
   * 554 or more (-94). Heavier forms raise the alarm inside the step or strand it (Tavg 508 degF), never after. The row still earns its
   * place (the card's own route ends at -45 degF/hr after, against -78 to -94 without it), but no `after` form shows it. */
  /* #942: step 5 at the old tap counts (10 after the cuts to 25 and 20, then 5): seed 7 reached -107.8 degF/hr and raised COOLDOWN RATE HI.
   * #959 RE-FORMED on the walked load: the old stair form raised nothing at seed 7 (-85 degF/hr), and the literal old card (taps only at
   * 557 degF or more) taps zero times there (step-5 peak 556.0 degF). The counts with no temperature gate -- 10 taps each plant-minute
   * while LOAD walks, 5 after -- MEASURED seed 7: COOLDOWN RATE HI in step 5, rate tile -115 degF/hr (seed 42: -110). */
  { id: 'lower_old_taps_5', leg: 'pwr_lower_power', route: 'typical_seed7', expect: 'forbid',
    why: 'lower-power 5 at the old 10-then-5 counts on the walked load (10 taps every plant-minute while LOAD walks, at any temperature; 5 after): the typical player at seed 7 raises COOLDOWN RATE HI',
    override: { '#5': { policy: 'load_stair', from: 30, to: 15, step: 15, wait_s: 60, ins_above: 557, pull: 10, dwell: 60, rate: 2, walk: { pull: 10, dwell: 60 }, last: { pull: 5, wd_rate: 5 } } } },
  /* #959 round 2: RATE 2 is load-bearing. lower_walk_minute_5 (the half-minute taps taken once a plant-minute) RETIRED with the half-minute
   * rule it pinned. This one: the card's taps (5 at 562, 4 at 555) with RATE left at 5 for steps 4 and 5 -- measured below. */
  { id: 'lower_rate5_45', chain: 'climb', leg: 'pwr_lower_power', route: 'chain', expect: 'forbid',
    why: 'lower-power 4 and 5 with RATE left at 5 MW/min (the card\'s taps): the climb chain raises SG PRESS HIGH',
    override: { '#4': { policy: 'load_stair', from: 50, to: 30, step: 20, wait_s: 60, ins_above: 562, pull: 5, dwell: 60, rate: 5 },
      '#5': { policy: 'load_stair', from: 30, to: 15, step: 15, wait_s: 60, ins_above: 555, pull: 4, dwell: 60, rate: 5, last: { pull: 4, wd_rate: 5 } } } },
  /* #959: the card's taps before the walked load (4 at 5 taps a plant-minute from 562 degF, 5 at 3 from 557, no half-minute walk taps). MEASURED
   * chain:climb seed 42: SG PRESS HIGH in step 4 (572.4 degF) and step 5 (563.8 degF) -- the four chains' tracked red of af05ab1f. */
  { id: 'lower_old_taps_walked', chain: 'climb', leg: 'pwr_lower_power', route: 'chain', expect: 'forbid',
    why: 'lower-power 4 and 5 at their pre-walk taps (5 at 562, 3 at 557, no walk taps): the climb chain raises SG PRESS HIGH',
    override: { '#4': { policy: 'load_stair', from: 50, to: 30, step: 20, wait_s: 60, ins_above: 562, pull: 5, dwell: 60 },
      '#5': { policy: 'load_stair', from: 30, to: 15, step: 15, wait_s: 60, ins_above: 557, pull: 3, dwell: 60, last: { pull: 3, wd_rate: 5 } } } },
  { id: 'lower_row_always_overtaken_2', leg: 'pwr_lower_power', route: 'typical', expect: 'own_row',
    why: 'lower-power 2 relation row overtaken on any reading: the typical route ticks it by the relief, not by the relation',
    mutate: function (P) { var e = P.steps[1].accs.filter(function (x) { return x.op === 'moves'; })[0]; e.overtaken.op = '<'; e.overtaken.v = 999; e.v = 999; } },
  /* #825: the OLD row form -- trim rows unordered, no OUTPUT-steady wait -- must red the latch-through verdict: a `<` trim
   * row latching on a reading taken before the heat of a later cut arrives (owner: "it saw the temperature was below 577
   * and check it off before it raised above 577"). */
  { id: 'lower_latch_old_form', leg: 'pwr_lower_power', route: 'rods_lead_2', expect: 'latch',
    why: 'lower-power trim rows in the old form (unordered, no OUTPUT-steady wait): a trim row latches before the rise it guards',
    mutate: function (P) { P.steps.slice(1, 5).forEach(function (st) { delete st.accs_ordered; st.accs = st.accs.filter(function (e) { return e.op !== 'steady'; }); }); } },
  /* lower_latch_steady_form RETIRED 2026-12-18 (#959, the walked load). It pinned the 96fbe70f form -- a half-means `mwe_output steady`
   * wait in place of `stopped` on the LOAD reference -- ticking the trim ~10 s after a cut that landed whole, before its heat arrived.
   * On the walked load the heat arrives DURING the walk, so the trim row is still unmet when OUTPUT steadies, and the form ticks no
   * earlier than the shipped one. MEASURED seed 42: BLIND ('latch' stays green) on all 22 probes -- the original form on slow_cut_180,
   * and three forms (window 120 s / v 0.02, 60 s / 0.02, 120 s / 0.05) on typical, typical_seed7, slow_cut, double_load75,
   * rewind_mid_load50, insert_x2 and rods_lead_2. The `latch`
   * verdict keeps its proof in lower_latch_old_form. */
  /* lower_no_inserts_2 RETIRED 2026-12-14 (rc17 CI red, after #884's level reset 15 s -> 60 s): it pinned a BIFURCATION.
   * The card's walk WITH its 3-step inserts peaks 588.3 degF against the note's "under about 593" (chain, seed 42).
   * Without them the step-2 peak scatters across the bar by stair shape -- MEASURED, 5 MW/60 s 593.8 (macOS; CI read
   * "all under"), 5/45 589.3, 5/30 588.3, 5/90 596.4, 5/120 590.8, 10/60 590.2, 10/120 591.5 degF. The inserts' benefit
   * at step 2 is inside that scatter, so no stair shape is an honest proof. The peak comparison is proven
   * SYNTHETICALLY instead: stepPeakOver's self-test, part A. */
  /* `band_transient_pass` RETIRED 2026-09-25 (exp/w6-raise, raise-power phase 2). It narrowed stage
   * 6's Tavg row to a 2 degF band and un-ordered the step, to prove a transient pass through the band
   * is flagged. On the xenon-free `low_power` the 35-step pull crosses that band faster than the
   * runtime's ACC_STABLE_N streak, so the row never ticks at all (MEASURED, four placements: tol 1,
   * 1.5, 2.5 degF, head and `cont`, before and after the rod row — never met, or met with the step
   * completing at once). The row is now a `cont` of 6c, graded after OUTPUT arrives and under
   * `accs_ordered`, so the transient tick it guarded cannot light Continue. The detector itself is
   * still proven by `no_latch_9a` (expect flash). */
];

/* ================================ THE CHILD: ONE RUN ==================================== */
function boot() {
  require(path.join(ROOT, 'engines', 'load_mode.js'));
  require(path.join(ROOT, 'engines', 'pwr', 'pwr_config.js'));
  require(path.join(ROOT, 'layers', 'control', 'control_kernel.js'));
  require(path.join(ROOT, 'layers', 'control', 'pwr_control.js'));
  require(path.join(ROOT, 'engines', 'pwr', 'pwr_instruments.js'));
  ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
   'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
   'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
   'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
   'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
  ].forEach(function (f) { require(path.join(ROOT, 'engines', 'pwr2', f + '.js')); });
  require(path.join(ROOT, 'layers', 'simulation_service.js'));
  require(path.join(ROOT, 'layers', 'instructor_layer.js'));
  require(path.join(ROOT, 'ui', 'manual_procedures.js'));
  return globalThis.RD;
}

function cmdAction(c) { return !c ? null : (typeof c === 'string' ? c : c.action); }
/* resolve a step key to a 0-based index in the CURRENT pool (-1 if the port removed it) */
function resolveKey(proc, key) {
  var m = /^#(\d+)$/.exec(key);
  if (m) return (+m[1]) - 1 < proc.steps.length ? (+m[1]) - 1 : -1;
  m = /^(cmd|p):([a-z0-9_]+)(?::(\d+))?$/.exec(key);
  if (!m) return -1;
  var want = +(m[3] || 1), seen = 0;
  for (var i = 0; i < proc.steps.length; i++) {
    var st = proc.steps[i], hit;
    if (m[1] === 'cmd') hit = cmdAction(st.cmd) === m[2] || (st.accs || []).some(function (e) { return cmdAction(e.cmd) === m[2]; });
    else { var a0 = st.acc || (st.accs || []).filter(function (e) { return e.p; })[0]; hit = !!a0 && a0.p === m[2]; }
    if (hit && ++seen === want) return i;
  }
  return -1;
}

function runJob(legId, routeId, mutId, ctx) {
  var RD = boot();
  var IL = RD.InstructorLayer;
  var proc = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === legId; })[0];
  var MUT = mutId ? MUTATIONS.filter(function (m) { return m.id === mutId; })[0] : null;
  if (MUT && MUT.legs) MUT = MUT.legs[legId] || MUT;   // #870: one injection that touches more than one leg of the chain
  if (MUT && MUT.mutate) MUT.mutate(proc);
  /* WR_PATCH=<file.js>: a measurement knob, never the gate -- module.exports = function (proc, harness-RD) edits the card in the child */
  if (process.env.WR_PATCH) require(path.resolve(process.env.WR_PATCH))(proc, RD);
  require('./ckl_short_view.js').apply(proc, function (i, j) { var q = s && s.instructor && s.instructor.checklist; return !!(q && q.step_index === i && q.more_on && q.more_on[j]) && !(svc && svc.instructor && svc.instructor.rulesOn); },
    function (i, j) { var q = s && s.instructor && s.instructor.checklist; return !!(q && q.step_index === i && !q.awaiting_ack && globalThis.RD.CklShort.off(proc.steps[i], j, q.do_met, q.when_on)); });   /* a short step: every policy reads its actions as each row's `ask`, and nothing behind More */
  var table = ROUTES[legId];
  var LCARRY = [], LCUT = { t: null, v: null };   /* #825: latch-through watches carried past Continue; the last LOAD cut */
  var byIdx = {};
  Object.keys(table.steps || {}).forEach(function (k) { var i = resolveKey(proc, k); if (i >= 0) byIdx[i] = faceSpec(proc.steps[i], table.steps[k]); });
  if (ctx && ctx.chain && table.chain_steps) Object.keys(table.chain_steps).forEach(function (k) {   // the literal player on the CHAINED plant
    var i = resolveKey(proc, k); if (i >= 0) byIdx[i] = faceSpec(proc.steps[i], table.chain_steps[k]);
  });
  /* a ROUTE injection: the player the OLD card produced (a policy, not a pool edit) */
  if (MUT && MUT.override) Object.keys(MUT.override).forEach(function (k) { var i = resolveKey(proc, k); if (i >= 0) byIdx[i] = MUT.override[k]; });
  var MIS0 = (table.mistakes || []).filter(function (m) { return m.id === routeId; })[0];   // a mistake may re-route several steps (pass 6)
  if (MIS0 && MIS0.override) Object.keys(MIS0.override).forEach(function (k) { var i = resolveKey(proc, k); if (i >= 0) byIdx[i] = MIS0.override[k]; });
  /* WR_OVERRIDE='{"<leg>":{"<step key>":{spec}}}' on a --job run: a MEASUREMENT knob (the pacing
   * sweep behind the 2026-09-25 cooldown re-pace), never the gate. */
  if (process.env.WR_OVERRIDE) { var WO = JSON.parse(process.env.WR_OVERRIDE)[legId] || {};
    Object.keys(WO).forEach(function (k) { var i = resolveKey(proc, k); if (i >= 0) byIdx[i] = WO[k]; }); }
  var typicalKind = routeId === 'typical' || routeId === table.base_route;
  /* #824: a mistake with `typical_base` rides the TYPICAL route (the card-led holds of 7 and 8), not the reviewer's 195 / 203 stops */
  if (routeId !== 'typical' && table.mistake_base && !(MIS0 && MIS0.typical_base)) Object.keys(table.mistake_base).forEach(function (k) {
    var i = resolveKey(proc, k); if (i >= 0) byIdx[i] = table.mistake_base[k];
  });
  var mistake = null, mIdx = -1;
  if (!typicalKind) {
    mistake = table.mistakes.filter(function (m) { return m.id === routeId; })[0];
    mIdx = resolveKey(proc, mistake.at);
    if (mIdx < 0) return { leg: legId, route: routeId, result: { kind: 'unresolved', why: 'step key ' + mistake.at + ' not in the current pool' }, steps: [], flags: [] };
  }
  var entryMet = {};
  (table.entry_met || []).concat(ctx && ctx.chain ? (table.chain_entry_met || []) : [])
    .concat(ctx && ctx.round ? (table.round_entry_met || []) : [])
    .concat(ctx && ctx.late ? (table.late_entry_met || []) : []).forEach(function (k) { var i = resolveKey(proc, k); if (i >= 0) entryMet[i] = true; });
  if (!table.final) proc.steps.forEach(function (st, i) {   // provisional default: a step with no operator action
    if (!st.cmd && !(st.accs || []).some(function (e) { return e.cmd; })) entryMet[i] = true;
  });
  function specFor(i) {
    var base = byIdx[i] || { policy: 'default' };
    if (i !== mIdx) return base;
    var o = {}; Object.keys(base).forEach(function (k) { o[k] = base[k]; });
    Object.keys(mistake.set).forEach(function (k) { o[k] = mistake.set[k]; });
    if (process.env.WR_SET) { var ws = JSON.parse(process.env.WR_SET); Object.keys(ws).forEach(function (k) { o[k] = ws[k]; }); }   // WR_SET='{spec}' on a --job run: overlays the mistake's own step (a measurement knob, never the gate)
    return o;
  }
  /* A leg that COMMANDS its scram still fails on a trip that comes first (2026-12-10: pwr_shutdown started at 100 %
   * tripped on high pressure in step 1 and printed "completes (no strand, no trip)"). The whole-leg exemption is for
   * the casualty legs, whose own rows grade the plant's trip and which send no scram. */
  var scramSent = false;
  var scriptsTrip = IL.legScriptsScram(proc) && !IL.legScriptsScram({ steps: proc.steps.map(function (st) {
    return { cmd: st.cmd, accs: (st.accs || []).map(function (en) { return { cmd: en.cmd }; }) }; }) });

  var svc = ctx && ctx.svc;
  if (!svc) {
    svc = new RD.SimulationService({ seed: +(process.env.WR_SEED || (MUT && MUT.seed) || (ctx && ctx.seed) || (MIS0 && MIS0.seed) || 42) });   /* an injection may carry its own `seed` (2026-12-21, raise_9_set_at_full) */   // WR_SEED: a measurement knob, never the gate; a mistake's `seed` (#824 typical_seed7) is
    /* a mistake may start the leg on another IC (`from`) -- the manual's Walkthrough button starts it on the plant as it stands (#823 review) */
    svc.selectPlant('pwr2', (MIS0 && MIS0.from) || proc.from, null, undefined);
    svc.running = true; svc.attentionStops = false; svc.speedHolds = !!(MIS0 && MIS0.speed_holds);   /* #952: a mistake may ride the player's speed holds */
    svc.configurePacing({ warp: true });
    svc.timeAcceleration = 10;
  }
  var READER = MIS0 && MIS0.reader, RW = { wall: 0, key: null, at: 0 }; if (READER) { svc.attentionStops = true; if (process.env.WR_READ) READER = { read: +process.env.WR_READ, react: +(process.env.WR_REACT || READER.react) }; }   /* WR_READ / WR_REACT: measurement knobs, never the gate */
  var s = (ctx && ctx.s) || null;
  /* `prt` (#952 critic round 1 H1): the relief tank and the PORV's lifts, watched every tick on a route that names it */
  var W952 = { lifts: [], open: false, disc: null, prtMax: 0 };
  /* `no_lift` (#880, audit #835 F-835-03): the shutdown's typical route lifted an SG safety valve 47 s after LOAD 0 and the
   * gate looked at no relief or safety valve at all. Watched on every route; graded only on a leg that names `no_lift`. */
  var LIFT = { list: [], open: {} };
  /* WR_PEAKS=1: a measurement knob, never the gate (#963) -- per step, the ROD CONTROL card's ΔREF range, the true Tavg peak, the
   * PRESSURIZER LEVEL range and ADV peak, printed in the step table */
  function peaks() { if (!(cur >= 0 && out[cur] && s && s.instruments)) return; var o = out[cur], dd = drefTile(), tv = pv('tavg_c'), lv = pv('pzr_level_pct'), av = (s.true_state || {}).adv_valve_pct;
    if (dd != null) { o.dmax = Math.max(o.dmax == null ? -1e9 : o.dmax, dd); o.dmin = Math.min(o.dmin == null ? 1e9 : o.dmin, dd); }
    if (tv != null) o.tpk = Math.max(o.tpk || 0, tv * 9 / 5 + 32);
    if (lv != null) { o.lvmax = Math.max(o.lvmax || 0, lv); o.lvmin = Math.min(o.lvmin == null ? 1e9 : o.lvmin, lv); }
    if (av != null) o.advmax = Math.max(o.advmax || 0, av);
    /* scmin: the lowest SUBCOOLING MARGIN instrument reading in the step, degC (2026-12-21, cooldown11_spray_30) */
    var scm = s.instruments.subcooling_margin; if (scm != null) o.scmin = Math.min(o.scmin == null ? 1e9 : o.scmin, +scm); }
  /* WR_MON=1: a measurement knob, never the gate (#965 sweep) -- per step, the accumulator inventory's low, each speed-hold
   * rise (min into the step @ psia), the clock's lowest rate and the PORV lifts */
  var MONH = { hold: false, porv: false };
  function mon() { if (!(cur >= 0 && out[cur] && s && s.true_state)) return; var o = out[cur], ts = s.true_state, tm = (t() - o.t0_min * 60) / 60;
    if (ts.accumulator_volume_pct != null) o.accmin = Math.min(o.accmin == null ? 1e9 : o.accmin, +ts.accumulator_volume_pct.toFixed(2));
    if (ts.speed_hold && !MONH.hold) (o.holds = o.holds || []).push(tm.toFixed(2) + '@' + (ts.pressure_mpa * 145.0377).toFixed(0));
    MONH.hold = !!ts.speed_hold; o.xmin = Math.min(o.xmin || 1e9, svc.timeAcceleration);
    if (ts.porv_open && !MONH.porv) o.porv = (o.porv || 0) + 1; MONH.porv = !!ts.porv_open; }
  /* WR_HLOG=1: a measurement knob, never the gate (2026-12-21-develop-e, the PWR-N01 heat-up table): one row a plant-minute --
   * [plant-min since the leg's first tick, step, TRUE Tavg degF, TRUE pressure psia, PZR level %, SUBCOOLING tile degF, true reactivity pcm,
   *  steam pressure psia, accumulator valve open, lit caution/warning/critical ids] -- returned as `hlog` on the --job JSON. */
  var HLOG = [], HL = { t0: null, tn: -1e9 };
  function hlog() { if (!s || !s.true_state) return; var tn = s.metadata.sim_time; if (HL.t0 == null) HL.t0 = tn; if (tn - HL.tn < 60) return; HL.tn = tn; var ts = s.true_state;
    if (!HLOG.length) HL.keys = Object.keys(ts).filter(function (k) { return /accum|pump_heat|rcp_heat|mode|heater/i.test(k); });
    HLOG.push([+((tn - HL.t0) / 60).toFixed(2), cur + 1, +(ts.tavg_c * 1.8 + 32).toFixed(2), +(ts.pressure_mpa * 145.0377).toFixed(1), pv('pzr_level_pct') != null ? +(+pv('pzr_level_pct')).toFixed(2) : null,
      pv('subcooling_c') != null ? +(pv('subcooling_c') * 1.8).toFixed(1) : null, ts.reactivity_pcm != null ? +ts.reactivity_pcm.toFixed(0) : null, +((pv('steam_pressure_mpa') || 0) * 145.0377).toFixed(0),
      HL.keys.map(function (k) { return k + '=' + (typeof ts[k] === 'number' ? +ts[k].toFixed(2) : ts[k]); }).join(' '),
      (s.alarms || []).filter(function (a) { return a.state && a.state !== 'clear' && a.priority !== 'status'; }).map(function (a) { return a.id; }).join(',')]); }
  /* WR_NEAR=1: a measurement knob, never the gate (2026-12-21, the sg_press_high seed-4242 near-miss sweep) -- per step, every
   * numeric high/low alarm's closest approach on its instrumented reading while it is unlit and its condition holds */
  function nearTrack() { if (!(cur >= 0 && out[cur] && s && svc.layer)) return; var L = svc.layer, ins = L.lastInstruments || {}, o = out[cur].near = out[cur].near || {};
    ((RD.PWR_PROTECTION || {}).alarms || []).forEach(function (a) { if (typeof a.setpoint !== 'number' || (a.direction !== 'high' && a.direction !== 'low')) return;
      var v = ins[a.instrument]; if (typeof v !== 'number' || !isFinite(v)) return;
      if (L.alarmStates && L.alarmStates[a.id] && L.alarmStates[a.id] !== 'clear') return;
      if (a.condition && !L._evaluateCondition(a.condition, ins)) return;
      var m = a.direction === 'high' ? a.setpoint - v : v - a.setpoint;
      if (!o[a.id] || m < o[a.id].m) o[a.id] = { m: m, v: v, t: Math.round(t() - S.t0) }; }); }
  /* WR_TAP=<module>: `module(s, svc, legId)` is called on every tick (test/run_instructor_rules_a.js: the Instructor's rules watch the
   * same six walkthroughs, and its mistake cases act inside the call). Never set on the gate; a returned snapshot replaces `s`. */
  var TAP = process.env.WR_TAP ? require(process.env.WR_TAP) : null;
  /* REAL SECONDS (2026-12-23, lane/raise4): `wall_s` per step = plant time over the clock rate the service granted, i.e. what the player
   * waits through at the card's own speeds (presses, reading and reaction not counted). `row_wall`: the same, per first unmet drawn row. */
  function wallTick(t0) { if (!(cur >= 0 && out[cur] && s && s.metadata)) return; var d = (s.metadata.sim_time - t0) / Math.max(1, svc.timeAcceleration || 1); if (!(d > 0)) return; RW.wall += d;
    out[cur].wall_s = (out[cur].wall_s || 0) + d; var c = s.instructor && s.instructor.checklist, q = c && c.accs ? c.accs.findIndex(function (x) { return !x.met; }) : -1;
    var rw = out[cur].row_wall = out[cur].row_wall || {}; rw[q] = +((rw[q] || 0) + d).toFixed(2); }
  function tick() { var t0w = s && s.metadata ? s.metadata.sim_time : null, r = svc.tick(); if (r) s = r; if (TAP && s) s = TAP(s, svc, legId) || s; if (t0w != null) wallTick(t0w); watchPull(); watchdogTrack(); if (process.env.WR_PEAKS) peaks(); if (process.env.WR_NEAR) nearTrack(); if (process.env.WR_MON) mon(); if (process.env.WR_HLOG) hlog();
    if (MIS0 && MIS0.prt && s && s.true_state) { var ts9 = s.true_state, tt9 = s.metadata.sim_time;
      if (ts9.porv_open && !W952.open) W952.lifts.push(tt9); W952.open = !!ts9.porv_open;
      if (ts9.prt_disc_ruptured && W952.disc == null) W952.disc = tt9;
      if (ts9.prt_pressure_mpa > W952.prtMax) W952.prtMax = ts9.prt_pressure_mpa; }
    if (s && s.true_state) { var tsL = s.true_state;   /* #880: every SG safety / PORV lift, every tick (a PORV lift lasts seconds); the pressurizer code safeties and the ADV are NOT watched */
      ['sg_safety_open', 'porv_open'].forEach(function (k) { if (tsL[k] && !LIFT.open[k]) LIFT.list.push({ k: k, t: s.metadata.sim_time, step: cur >= 0 ? cur + 1 : 'setup' }); LIFT.open[k] = !!tsL[k]; }); }
    return s; }
  /* THE WALKTHROUGH WATCHDOG (Blueprint/WATCHDOG_SPEC.md §9): every notice the card raises, when, how long after the condition first read
   * false, and every watchdog clock drop. `falseSince` is the harness's own clock on the watch's predicate (graded the way the layer
   * grades it, off the broadcast), so the latency is measured against the plant, not against the layer's own bookkeeping. */
  var WD = { ids: [], raised: {}, fixed: {}, drops: [], dtMax: 0, prevT: null, falseSince: {}, offAt: null, close: {}, broke: {}, fixedSt: {}, acted: {}, seen: {}, rewound: false, ran: {} };
  function watchdogTrack() {
    var ck = s && s.instructor && s.instructor.checklist, lay = svc.instructor && svc.instructor.checklist;
    if (!ck || !lay || !s.metadata) return;
    var tn = s.metadata.sim_time, spdNow0 = s.metadata.time_acceleration, spdPrev = WD.prevSpd;
    WD.prevSpd = spdNow0;
    if (WD.prevT != null && tn > WD.prevT) WD.dtMax = Math.max(WD.dtMax, tn - WD.prevT);
    WD.prevT = tn;
    var sn = s.metadata.speed_snap;
    if (sn && sn.reason === 'watchdog') WD.drops.push({ t: tn, watch: sn.watch, detail: sn.detail, speed: s.metadata.time_acceleration });
    IL.watchList(proc).forEach(function (e) {
      var st = (lay.watch || {})[e.w.id];
      if (!st || !st.armed) return;
      var g = IL.prototype._grade.call(svc.instructor, s, e.w);
      if (g.met) WD.falseSince[e.w.id] = null; else if (WD.falseSince[e.w.id] == null) WD.falseSince[e.w.id] = tn;
      /* closest approach to the threshold while armed (a '>' / '>=' watch: the lowest reading; the margin is reading - v) */
      if (process.env.WR_WDBG && (!(WD.dbgT = WD.dbgT || {})[e.w.id] || tn - WD.dbgT[e.w.id] > 120)) { WD.dbgT[e.w.id] = tn; console.error('WDBG', f(tn, 0), e.w.id, 'idx', lay.idx, 'P', f(pv('pressure_mpa') * 145.04, 0), 'Tavg', f(pv('tavg_c') * 1.8 + 32, 0), 'sub', f(pv('subcooling_c') * 1.8, 0), JSON.stringify(st), 'val', g.value, 'met', g.met, 'trip', !!(s.rps_state && s.rps_state.scrammed)); }
      var live = !lay.complete && !(e.w.until != null && lay.idx + 1 > +e.w.until);   // only while the watch stands (not after it retires)
      if (live && typeof g.value === 'number' && isFinite(g.value) && (WD.close[e.w.id] == null || g.value < WD.close[e.w.id].v)) WD.close[e.w.id] = { v: g.value, t: tn, thr: e.w.v };
      /* every watch's own first break (not only the one the panel shows): when the layer broke it, and how long after the plant first read false */
      if ((st.fixed_at != null || (WD.broke[e.w.id] && !st.broken)) && !WD.fixedSt[e.w.id]) WD.fixedSt[e.w.id] = { t: tn };   // the layer's own 'recovered' state (the 20 plant-s "Fixed" line can fall between two 60 s broadcasts)
      if (st.broken && !WD.broke[e.w.id]) WD.broke[e.w.id] = { t: tn, latency: WD.falseSince[e.w.id] == null ? null : tn - WD.falseSince[e.w.id], spd_before: spdPrev,
        lit: (s.alarms || []).filter(function (a) { return a.state && a.state !== 'clear' && a.priority !== 'status'; }).map(function (a) { return a.id; }) };   // the alarms standing at the break: what `expect` may name
    });
    var wn = ck.watch_notice;
    if (wn) {
      if (WD.ids.indexOf(wn.id) < 0) WD.ids.push(wn.id);
      if (wn.state === 'broken' && !WD.raised[wn.id]) WD.raised[wn.id] = { t: tn, cmd_latency: WD.offAt == null ? null : tn - WD.offAt, latency: WD.falseSince[wn.id] == null ? null : tn - WD.falseSince[wn.id], step: wn.step, hl: wn.hl, rewind_ok: wn.rewind_ok,
        text: wn.text.learning.text, industry: wn.text.industry.text };
      if (wn.state === 'fixed' && !WD.fixed[wn.id]) WD.fixed[wn.id] = { t: tn, text: wn.text.learning.text };
    }
  }
  function t() { return s.metadata.sim_time; }
  function pv(p) { return IL.paramValue(s, p); }
  function grp() { return (s.control_state.rod_groups || []).filter(function (g) { return g.function === 'control'; })[0]; }
  function bank() { return grp().steps; }
  function moving() { return !!grp().moving; }
  /* the ROD CONTROL card's ΔREF as the tile draws it: degF, one decimal (bdTrefDev) -- develop-l */
  function drefTile() { var x = (s.instruments || {}).tavg_tref_dev; x = x && typeof x === 'object' ? x.value : x; return typeof x === 'number' && isFinite(x) ? Math.round(x * 18) / 10 : null; }
  /* #963 round 2: REACTOR POWER as its tile draws it (power_range, one decimal), and the card's "Above P % REACTOR POWER, tap WITHDRAW
   * once" -- the set shrinks to one tap there (raise 9c, the 103 % rod stop). `no_once`: the player who skips the clause. */
  function powerTile() { var x = (s.instruments || {}).power_range; x = x && typeof x === 'object' ? x.value : x; return typeof x === 'number' && isFinite(x) ? Math.round(x * 10) / 10 : null; }
  function onceCap(ask, n, spec) { var m = /REACTOR POWER above (\d+(?:\.\d+)?) %, tap WITHDRAW once only/.exec(ask || ''), P = powerTile();
    return m && !spec.no_once && !process.env.WR_NO_ONCE && P != null && P > +m[1] ? Math.min(n, 1) : n; }
  function drefCard(st) { return (st.accs || []).some(function (e) { return e && e.p === 'tavg_tref_dev_c' && e.op !== 'moves'; }); }
  function tripCause() {
    var ts = s.true_state || {};
    var pt = svc.engine && svc.engine.eng && svc.engine.eng.pt;
    var why = (s.rps_state && s.rps_state.last_trip_reason) || ts.trip_cause || (pt && pt.trip_cause) || 'unreported';   /* pt.trip_cause: the PWR2 RPS's own (2026-09-27-develop-a) */   // the SI signal's own cause, if any
    return why + (pt && pt.si_cause ? ' (SI on ' + pt.si_cause + ')' : '');
  }
  /* A REFUSED COMMAND IS THE PLAYER'S "Command error" LINE, NOT A HARNESS CRASH (layman pass 5
   * S-1): the rod drive THROWS on a latched trip, and uncaught it took the whole chain down with it
   * instead of reporting the strand the player met. Recorded on the step, then the run goes on. */
  function send(c) {
    if (c && c.action === 'scram') scramSent = true;
    /* LOW-3 (critic 2026-12-20): the watchdog latency is timed from the route's OWN heater-OFF command (plant-s on the service clock), not from broadcasts */
    if (c && c.action === 'set_heater' && c.power_pct === 0 && !Object.keys(WD.raised).length) WD.offAt = svc.simTime;
    try { return svc.handleCommand(c); }
    catch (e) {
      var msg = String((e && e.message) || e).slice(0, 60);
      if (cur >= 0 && out[cur]) (out[cur].errs = out[cur].errs || []).push((c && c.action) + ': ' + msg);
      return { type: 'error', message: msg };
    }
  }
  function activeAlarms() { var o = {}; (s.alarms || []).forEach(function (a) { if (a.state && a.state !== 'clear' && a.priority !== 'status') o[a.id] = 1; }); return o; }
  /* #931 THE PULL THE ROD STOP CUT: what each withdraw pull asked for against what the bank did (`v.pulls`). A stop cancels the rest
   * of a pull (#907), and a refused one moves nothing; either way the bank comes to rest short. */
  var pullW = null;
  function nudge(n, sp) { if (!n) return;
    if (out[cur]) out[cur].set_max = Math.max(out[cur].set_max || 0, Math.abs(n));   /* the biggest set of taps in one go (`set_cap`) */
    if (n > 0 && !moving()) pullW = { from: bank(), n: n, at: t(), p: pv('power_pct'), step: cur }; else pullW = null;
    send({ action: 'rod_nudge', group_id: 'control', steps: n, speed: sp || 'normal' }); }
  function watchPull() {
    if (!pullW || moving() || t() - pullW.at < 2) return;
    var got = bank() - pullW.from; if (out[pullW.step] && got < pullW.n - 0.6) (out[pullW.step].cut = out[pullW.step].cut || []).push({ asked: pullW.n, got: +got.toFixed(2), p: +pullW.p.toFixed(1) });
    pullW = null; }
  function plot() {
    var m = RD.OneOverMCore.sample(s);
    if (m && m.ok) { send({ action: 'plot_1m_point', x: m.x, counts: m.counts, t: t() }); return true; }
    return false;
  }
  function press(c) {
    /* HOLLOW FOR A `moves` ROW (raise 4e since 2026-12-10): `met` is hard-wired false below, because the row's own `with` ties it to the
     * press. The check still bites on a LEVEL row (`raise_no_program_first_4` turns 4e back into one).
     * `own_row.clear_at` (#870 review M-4): the relation row must still read FALSE when the action that causes it is pressed */
    var OWR = table.own_row;
    if (OWR && OWR.clear_at && cur === OWR.step - 1 && cmdAction(c) === OWR.clear_at && out[cur] && out[cur].own_pre === undefined) {
      var oe = proc.steps[cur].accs[OWR.row - 1], ov = (s.instruments || {})[OWR.inst];
      out[cur].own_pre = { v: ov, met: oe.op === 'moves' ? false : oe.op === '<=' ? ov <= oe.v : ov >= oe.v };   /* a `moves` row is tied to the press by its own `with` */
    }
    if (cmdAction(c) === 'plot_1m_point') return plot();
    send(typeof c === 'string' ? { action: c } : c); return true;
  }
  var speedNow = null, rodSel = 'normal';   // rodSel: the ROD SPEED selector (MED at boot, ui.rodSpeed)
  var critSeen = null, critPrev = null, critBelow = null;   // #824 plot_band: first bank at true reactivity >= 0 (#768: + the last sample under it)
  /* `speed_resync` (#965 sweep): a route riding the speed holds asks again whenever the clock is not at its rung (a hold
   * refused or dropped it), as a player presses the speed button again once the hold lets go */
  function setSpeed(v) { v = Math.max(1, Math.min(600, v || 10)); if (v !== speedNow || (MIS0 && MIS0.speed_resync && svc.timeAcceleration !== v)) { send({ action: 'set_speed', value: v }); speedNow = v; } }

  for (var w = 0; w < 3; w++) tick();
  /* `setup` / `setup_until` (#823 review): commands the player gave BEFORE starting the walkthrough, and the
   * plant condition to wait for -- e.g. the shutdown bank pulled out on a cold plant with the pumps off. */
  if (!ctx && MIS0 && MIS0.setup) {
    MIS0.setup.forEach(function (c) { send(c); });
    var su = MIS0.setup_until, sg = 0;
    var sAt = t();
    while (su && !IL.prototype._predMet(IL.paramValue(s, su.p), su) && sg++ < 200000) { tick();
      if (MIS0.setup_bank && bank() < MIS0.setup_bank && !moving() && t() - sAt >= 60) { sAt = t(); send({ action: 'rod_nudge', group_id: 'control', steps: Math.min(3, MIS0.setup_bank - bank()), speed: 'normal' }); } }   /* the rod stop ends a long pull, so in small ones */
  }
  send({ action: 'start_checklist', procedure_id: legId });
  tick();
  /* a chained leg can START scrammed (the cooldown after the shutdown's scram): only a trip
   * that happens INSIDE the leg is one */
  var scrAtEntry = !!(ctx && ((s.rps_state && s.rps_state.scrammed) || (s.true_state && s.true_state.scrammed)));
  var T0 = t(), out = [], flags = [], result = null, rewound = false, rateArmed = false, ALON = {};
  /* THE ROLLING HOUR (#882): the largest Tavg fall and rise inside ANY trailing 3600 plant-s, on TRUE tavg_c, degC.
   * The basis is the source's: NUREG-1431 Rev 4 Bases SR 3.4.3.1 (ML12100A228), "temperature rate of change limits are
   * specified in hourly increments"; the limit is WTSM 19 App. 19-1 (ML11223A342) "100°F/hr in the RCS". A window
   * shorter than the hour counts too (a fall inside it lies inside some hour). Rewind drops the samples after the new time. */
  var HR_ = { q: [], fall: 0, rise: 0 };
  function hourTrack() {
    var tc = s.true_state && s.true_state.tavg_c, tn = t();
    if (tc == null || !isFinite(tc)) return;
    while (HR_.q.length && HR_.q[HR_.q.length - 1][0] > tn) HR_.q.pop();
    while (HR_.q.length && HR_.q[0][0] < tn - 3600) HR_.q.shift();
    var hi = tc, lo = tc;
    for (var i = 0; i < HR_.q.length; i++) { if (HR_.q[i][1] > hi) hi = HR_.q[i][1]; if (HR_.q[i][1] < lo) lo = HR_.q[i][1]; }
    HR_.q.push([tn, tc]);
    if (hi - tc > HR_.fall) { HR_.fall = hi - tc; HR_.fall_step = cur + 1; HR_.fall_t = (tn - T0) / 60; }
    if (tc - lo > HR_.rise) { HR_.rise = tc - lo; HR_.rise_step = cur + 1; HR_.rise_t = (tn - T0) / 60; }
  }
  var cur = -1, S = null, guard = 0;
  function readings() {
    var r = { power_pct: pv('power_pct'), tavg_F: pv('tavg_c') * 9 / 5 + 32, pressure_psia: pv('pressure_mpa') * 145.0377, mwe: pv('mwe_output'), tref_dev_F: (function (x) { x = x && typeof x === 'object' ? x.value : x; return typeof x === 'number' ? x * 1.8 : null; })((s.instruments || {}).tavg_tref_dev) };
    if (grp()) r.bank = bank();
    var rate = pv('startup_rate_dpm'); if (rate != null && isFinite(rate)) r.sur_dpm = rate;
    var sr = pv('sr_counts_cps'); if (sr != null && isFinite(sr) && pv('sr_energized') > 0) r.sr_cps = sr;
    var bppm = pv('boron_ppm'); if (bppm != null && isFinite(bppm)) r.boron = bppm;   // #870: the boron plan is per leg, so every reading carries it
    var rilN = svc.engine && svc.engine.eng && svc.engine.eng._rilSteps; if (rilN != null) r.ril = rilN;   // #870: the plant's own insertion limit at this power (null under 5 %)
    if (process.env.WR_TRACE) {   // measurement knob only (#809): true reactivity, INTER RANGE, SG level, feed
      r.rho_pcm = (s.true_state || {}).reactivity_pcm; r.ir_amps = pv('ir_amps'); r.sg_level_pct = pv('sg_level_pct');
      r.feed_coupled = pv('feed_coupled'); r.afw_running = pv('afw_pump_running'); r.boron_ppm = pv('boron_ppm'); r.ir_blk = pv('ir_high_blocked');
    }
    return r;
  }
  while (guard++ < 2e6) {
    tick();
    var c = s.instructor && s.instructor.checklist;
    /* `on_watch` (WATCHDOG_SPEC §9): the player reads the watchdog's message and does what it says, once -- the fix control for a `fixable`, the
     * ⏪ Back to step N button (command rewind_to_step) for a `rewind`. `after_s`: this many plant-seconds after the message first showed. */
    var OW = MIS0 && MIS0.on_watch;
    if (OW && c && !WD.acted[OW.id] && c.watch_notice && c.watch_notice.id === OW.id && c.watch_notice.state === 'broken') {
      if (WD.seen[OW.id] == null) WD.seen[OW.id] = t();
      if (t() - WD.seen[OW.id] >= (OW.after_s || 0)) { WD.acted[OW.id] = { t: t(), step: cur + 1 }; if (OW.cmd.action === 'rewind_to_step') { var ow = send(OW.cmd); if (ow && ow.type === 'error') flags.push({ kind: 'rewind_refused', step: cur + 1, why: ow.message }); WD.rewound = true; flags.push({ kind: 'rewind', step: OW.cmd.step, t_min: (t() - T0) / 60 }); cur = -2; continue; /* force step re-entry bookkeeping (as rewind_after does): the Back button may land on the step the player is already in */ } else press(OW.cmd); }
    }
    if (!c) { result = { kind: 'strand', step: cur + 1, why: 'the walkthrough is gone' + (rewound ? ' after its own Rewind' : '') }; break; }
    if (c.complete) { result = { kind: 'complete' }; break; }
    var k = c.step_index, st = proc.steps[k];
    /* `until_step` (#823 review): a route about the leg's OPENING stops once that many steps are checked off --
     * the rest of the leg from an off-preset start is not what it tests */
    if (!ctx && MIS0 && MIS0.until_step != null && k >= MIS0.until_step) {
      result = { kind: 'complete', why: 'route stops after step ' + MIS0.until_step + ', checked off at +' + f(t() - T0, 1) + ' plant-s' }; break;
    }
    if (k !== cur) {                                     // step entry (forward or by Rewind)
      if (cur >= 0 && k > cur && out[cur]) {
        out[cur].by = c.done_by[cur]; out[cur].t_done_min = (t() - T0) / 60;
        out[cur].dur_min = (t() - S.t0) / 60; out[cur].at_done = S.lastReadings || readings();
      }
      if (k < cur) flags.push({ kind: 'rewind', step: k + 1, t_min: (t() - T0) / 60 });
      cur = k;
      var spec = specFor(k);
      S = { t0: t(), spec: spec, memo: {}, rowsMet: [], rowsMetAt: [], ack0: null, acts: 0, pressedAck: false,
            bound: spec.bound_s || Math.max(3 * (st.hold || 0), BOUND_FLOOR_S) };
      var estR = routeField(st, c.done_by, 'wait_est_s'), estF = routeField(st, c.done_by, 'wait_est_from');
      out[k] = { n: k + 1, policy: spec.policy || 'default', stated_max_min: spec.stated_max_min,
                 est_s: typeof estR === 'number' ? estR : null, est_from: estF || null, t0_min: (t() - T0) / 60,
                 est_alt: routeField(st, c.done_by, '__alt_wait_est') === true, sr_in: pv('sr_counts_cps') };
      /* pass 6: "settle(s) on N degF" (settle_check) and the alarms a step must not raise (forbid_raise) */
      var stx = [st.text].concat((st.accs || []).map(function (e) { return e.ask || ''; })).join(' '), sm = /settle[sd]? (?:the temperature )?(?:on|near) (\d{3}) °F/.exec(stx);   /* + 'near' (critic M-1, 2026-11-04): raise 8 now says 'near 580' */
      if (table.settle_check && sm) {
        out[k].settle = +sm[1];
        /* the card's OWN stop, read from its text: a step whose note says "Stop at N degF" and lets the boron still arriving finish
         * the settle (raise 8, "near 580", critic M-1 2026-11-04) completes there. From the TEXT, not the graded row: the injection
         * raise_old_settle_band widens the row to 563-592, and a floor taken from the row went hollow with it (MEASURED: "all inside"). */
        var sStop = /Stop at (\d{3}) °F/.exec([st.more_note || st.note || ''].concat((st.accs || []).map(function (e) { return (e && (e.more_note || e.note)) || ''; })).join(' '));
        if (sStop) out[k].settle_floor = +sStop[1];
        /* 2026-12-10 (#866): the step's HOLD row, off its own label ("still between 570 and 583 degF"): once the row above has
         * ticked, that is the band Continue stays lit in, so a press inside it is the card obeyed. Off the label, never off
         * `v`/`tol`, for the hollow reason above (the injection widens the numbers and leaves the label). */
        var sHold = (st.accs || []).map(function (e) { return e && e.cont && e.p === 'tavg_c' && /still between (\d{3}) and/.exec(e.label || ''); }).filter(Boolean)[0];
        if (sHold) out[k].settle_hold = +sHold[1];
        out[k].settle_row = (st.accs || []).findIndex(function (e) { return e && e.p === 'tavg_c' && e.latch; });
      }
      /* 2026-09-26 (lower-power 4-6 walked, owner ruling "Walk them too"): a note that says the tile
       * stays "under about N °F" is a peak claim, graded on the player route (`peak_check`) */
      var ntx = [st.more_note || st.note || ''].concat((st.accs || []).map(function (e) { return e.more_note || e.note || ''; })).join(' '), pk = /under about (\d{3}) °F/.exec(ntx);
      if (table.peak_check && pk) out[k].peak_max = +pk[1];
      Object.keys(table.forbid_raise || {}).forEach(function (fk) { if (resolveKey(proc, fk) === k) out[k].forbid = table.forbid_raise[fk]; });
      out[k].tap_again = (st.accs || []).some(function (e) { return /If a tap does nothing, wait a plant-minute and tap again\./.test(e.more_note || e.note || ''); });   /* `pulls` */
      if (st.expect_alarms) out[k].expect = st.expect_alarms.slice();   /* #825: the rate verdict counts an alarm unless its step declares it */
      S.alarm0 = activeAlarms();
      /* THE ALARMS A NOTE NAMES AS EXPECTED (2026-12-17, layman #952 S-1): heatup 8e's note named two alarms that
       * #952 had moved out of the step and missed the four that do come, and no gate read prose. The registry
       * alarms whose board label (before any " — " qualifier) appears in a note that says "expected" are the
       * step's claim; `named_alarms` grades it on the typical route. */
      /* Per NOTE (critic round 1, LOW 2): only a note that says "expected" (not "unexpected") names alarms, and the hedge
       * ("can light", "may come in ... or not at all") is that note's own. */
      var expN = [st.note || ''].concat((st.accs || []).map(function (e) { return e.note || ''; }))
        .filter(function (n) { return /(^|[^n])expected|\b(?:expect|see) (?:an|two|three|four) alarms?\b/i.test(n.replace(/unexpected/gi, ''));   /* #969: the template is now "Expect an alarm ...: Name. This is normal." or "You may see an alarm" (the hedge) */ });
      if (expN.length || st.do) {   /* a SHORT step is always graded: its claim is the alarm line on its face, and no line claims no alarm */
        var lcA = expN.join(' ').toLowerCase();
        /* labels match with any trailing " (...)" qualifier stripped too (2026-12-21, critic L1): "Heatup Rate High (...)" and the other
         * bracketed labels are named in prose without the bracket. BLIND SPOT (critic L3): a caution lit and cleared BETWEEN broadcasts
         * (6 plant-s at 60x, 60 plant-s at 600x) is invisible to this gate and to the player. */
        /* the REGISTRY's Learning label, not the live `tile_label`: in Modes 4/5 the cold-plant alarms carry their status
         * reclassification at step entry, and the note is written for the board the player reaches */
        var nmA = ((RD.PWR_PROTECTION || {}).alarms || []).filter(function (a) { var lb = String(a.label_learning || '').split(' — ')[0].replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase(); return lb.length > 3 && (st.do ? faceAlarm(st.alarm, lb) : lcA.indexOf(lb) >= 0); })
          .map(function (a) { return a.id; });
        /* PER-NOTE HEDGE (CI rc12 run 50628960128, chain heatup#2 step 8): a hedged note ("can light") names an alarm the step
         * MAY raise -- it satisfies the second half (raised and named) but is not required lit. `named_req` holds only names from
         * unhedged notes. Before, one hedged sentence beside an unhedged one was all-or-nothing. */
        var reqN = expN.filter(function (n) { return !/\b(can|may|might)\b|or not at all/i.test(n); }).join(' ').toLowerCase();
        var nmR = ((RD.PWR_PROTECTION || {}).alarms || []).filter(function (a) { var lb = String(a.label_learning || '').split(' — ')[0].replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase(); return lb.length > 3 && reqN.indexOf(lb) >= 0; })
          .map(function (a) { return a.id; });
        if (st.do) { var hd = alarmHedged(st.alarm); out[k].named = nmA; out[k].named_req = []; out[k].named_hedged = hd; out[k].standing = Object.keys(S.alarm0);
          /* "Expect an alarm for ...": each KIND it names must light (one alarm of the kind is enough). "... are normal here" and "may" do not promise */
          out[k].named_kinds = hd ? [] : alarmKinds(st.alarm, ((RD.PWR_PROTECTION || {}).alarms || []));
          /* a note behind More that says the alarms are "lit since" an earlier step: the line must name all that stand at entry, as in the old form */
          if (!hd && (st.accs || []).some(function (e) { return /lit since|still lit/i.test(e.more_note || ''); })) out[k].standing_wc = (s.alarms || []).filter(function (a) { return S.alarm0[a.id] && (a.priority === 'warning' || a.priority === 'critical'); }).map(function (a) { return a.id; }); }
        else if (nmA.length) { out[k].named = nmA; out[k].named_req = nmR; out[k].standing = Object.keys(S.alarm0);
          /* warning/critical already lit at entry: a note that claims the standing set ("lit since", "still lit") must name them
           * all (critic round 1, MEDIUM 1). An arrival note ("... come in: expected") claims only what arrives. */
          if (expN.some(function (n) { return /lit since|still lit/i.test(n); })) out[k].standing_wc = (s.alarms || []).filter(function (a) { return S.alarm0[a.id] && (a.priority === 'warning' || a.priority === 'critical'); }).map(function (a) { return a.id; });
          out[k].named_hedged = expN.every(function (n) { return /\b(can|may|might)\b|or not at all/i.test(n); }); }
      }
    }
    /* the step's pressure / subcooling floor and the alarms it RAISED (layman pass 5, S-4/S-5/S-6:
     * a stepped report of what the player's board did, printed by stepTable, asserted nowhere) */
    var pNow = pv('pressure_mpa') * 145.0377, scNow = pv('subcooling_c') * 9 / 5;
    if (isFinite(pNow)) out[k].prlo = Math.min(out[k].prlo == null ? 1e9 : out[k].prlo, pNow);
    if (isFinite(scNow)) out[k].sclo = Math.min(out[k].sclo == null ? 1e9 : out[k].sclo, scNow);
    /* the COOLDOWN RATE tile's own channel -- `instruments.tavg_rate`, indicated Tavg differentiated
     * and lagged 600 s, what `cooldown_rate_high` compares with -55.6 degC/hr -- and the engine's
     * truer rate (60 s filter) beside it, both in degF/hr (2026-09-25 re-pace) */
    var rIns = (s.instruments || {}).tavg_rate, rTru = pv('tavg_rate_c_per_hr');
    /* a chained leg can ARRIVE on a fast tile (the shutdown's scram): count the tile only once it
     * has read inside +/-100 degF/hr in this leg, so the verdict is the card's pacing, not the seam */
    if (rIns != null && isFinite(rIns) && Math.abs(rIns) < 55.6) rateArmed = true;
    if (rateArmed && rIns != null && isFinite(rIns)) out[k].ratelo = Math.min(out[k].ratelo == null ? 0 : out[k].ratelo, rIns * 9 / 5);
    if (rTru != null && isFinite(rTru)) out[k].truelo = Math.min(out[k].truelo == null ? 0 : out[k].truelo, rTru * 9 / 5);
    hourTrack();
    (s.alarms || []).forEach(function (a) {
      if (a.state && a.state !== 'clear' && !S.alarm0[a.id] && a.priority !== 'status') {
        S.alarm0[a.id] = 1; out[k].expects = st.expect_alarms || []; (out[k].raised = out[k].raised || []).push(a.id + '@' + f(pNow, 0) + 'psia/' + f(pv('tavg_c') * 9 / 5 + 32) + 'F');
        if (a.priority === 'warning' || a.priority === 'critical') { (out[k].raised_wc = out[k].raised_wc || []).push(a.id); (out[k].wc_at = out[k].wc_at || {})[a.id] = Math.round(t() - S.t0); }   /* named_alarms */
        if (a.priority === 'caution') { (out[k].raised_caut = out[k].raised_caut || []).push(a.id); (out[k].caut_at = out[k].caut_at || {})[a.id] = Math.round(t() - S.t0); }   /* named_alarms, cautions (2026-12-21) */
        ALON[a.id] = t();
      }
    });
    /* how long a raised alarm stood (layman pass 7: PORV OPEN beside a diagram reading CLOSED) */
    Object.keys(ALON).forEach(function (id) {
      var live = (s.alarms || []).some(function (a) { return a.id === id && a.state && a.state !== 'clear'; });
      if (!live) { (out[k].cleared = out[k].cleared || []).push(id + ' after ' + f(t() - ALON[id], 0) + ' s@' + f(pNow, 0) + 'psia/' + f(pv('tavg_c') * 9 / 5 + 32) + 'F/+' + f(t() - S.t0, 0) + 's'); delete ALON[id]; }
    });
    var el = t() - S.t0, rows = c.accs || [];
    if (table.latch_heat_s) {   /* the last LOAD cut, off the machine's reference (a cut lands whole) */
      var lt0 = pv('load_target_mwe');
      if (typeof lt0 === 'number' && LCUT.v != null && lt0 < LCUT.v - 0.5) LCUT.t = t();
      if (typeof lt0 === 'number') LCUT.v = lt0;
    }
    /* the carried crossed-back watch (#825 LOW 1). ⚠ UNPROVEN: it has never gone red. No measured route crosses back after
     * Continue before the next action, and with the after-cut branch zeroed the critic got no red on three routes (round 2).
     * Kept as a watch; do not cite it as coverage. */
    LCARRY = LCARRY.filter(function (w) {
      /* ...until the next step's first player action: from then on a rise is that step's own cut, not this row's */
      if (t() > w.until || w.done || (w.step !== k + 1 && S.acts > 0)) return false;
      var lv = pv(w.e.p), ov = (w.e.op.charAt(0) === '<') ? lv - w.e.v : w.e.v - lv;
      if (ov > 0.3) { if (w.since == null) w.since = t(); if (t() - w.since >= PASS_S) {
        flags.push({ kind: 'latch_through', step: w.step, row: w.row, label: w.e.label, t_min: (t() - T0) / 60, over: ov, ticked_s: w.ticked_s, after_continue: true }); return false; } }
      else w.since = null;
      return true;
    });
    /* --- flags: hollow / flash / row un-tick ---------------------------------------- */
    if (c.awaiting_ack) {
      if (S.ack0 == null) { S.ack0 = t(); S.pauseN = 0; }
      if (el <= ENTRY_S && S.acts === 0 && !entryMet[k] && typicalKind && !S.hollow) {
        S.hollow = true; flags.push({ kind: 'hollow', step: k + 1, at_s: el });
      }
      /* THE LEG'S FIRST STEP ASKS FOR SOMETHING (#823). The hollow check above exempts a step with no
       * command (the provisional default) and any step a table declares `entry_met`, and a confirm-only
       * FIRST step passes both: heatup step 1 lit 'Step done. Press Continue' within 3 s of the start,
       * and 27 % of public starters quit on that screen. This one ignores both exemptions and binds
       * step 1 only; a leg opts out by naming a reason in `first_step_confirm`. */
      if (k === 0 && el <= ENTRY_S && S.acts === 0 && typicalKind && !table.first_step_confirm && !S.firstLit) {
        S.firstLit = true; flags.push({ kind: 'first_entry', step: 1, at_s: el });
      }
    } else if (S.ack0 != null) {
      flags.push({ kind: 'flash', step: k + 1, lit_s: t() - S.ack0, t_min: (t() - T0) / 60 });
      S.ack0 = null;
    }
    rows.forEach(function (r, i) {
      var e = (st.accs || [])[i] || {};
      if (!S.rowsMet[i] && r.met) {
        S.rowsMetAt[i] = t();
        /* the reading the row ticked on, once per row (#807 review item 5: what the tile shows at the tick) */
        if (r.obs != null && isFinite(r.obs)) { out[k].ticks = out[k].ticks || {}; if (out[k].ticks[i] == null) out[k].ticks[i] = [+((t() - S.t0) / 60).toFixed(2), +(+r.obs).toFixed(3)]; }
        if (r.implied) (out[k].implied = out[k].implied || {})[i] = true;   /* `own_row` reads it: a row stood down by its sibling */
        if (r.overtaken) (out[k].overtaken = out[k].overtaken || {})[i] = true;   /* ...or by its own row-level `overtaken` (2026-10-15) */
        /* LATCH-EARLY (#825, owner: "it checked it off before I finished lowering load"): a latching one-sided row on a
         * `latch_check` param that ticks while an EARLIER row of its step is still open closed the evolution before the
         * evolution was done. MEASURED on the old lower-power form, rods_lead_2: step 2's `tavg < 577 degF` row ticked at
         * 2.32 plant-min on 575.9 degF, OUTPUT still cutting (settled 4.18). */
        if (table.latch_check && table.latch_check.indexOf(e.p) >= 0 && /^(<|<=|>|>=)$/.test(e.op) && !e.hidden && !r.implied && !r.overtaken) {
          var openJ = -1;
          for (var jj = 0; jj < i; jj++) { var ej = (st.accs || [])[jj] || {}; if (!ej.hidden && !(rows[jj] && rows[jj].met)) { openJ = jj; break; } }
          if (openJ >= 0) flags.push({ kind: 'latch_through', step: k + 1, row: i + 1, label: e.label, t_min: (t() - T0) / 60, over: 0,
            ticked_s: t() - S.t0, early_of: openJ + 1 });
          else if (table.latch_heat_s && LCUT.t != null && t() - LCUT.t < table.latch_heat_s)
            flags.push({ kind: 'latch_through', step: k + 1, row: i + 1, label: e.label, t_min: (t() - T0) / 60, over: 0,
              ticked_s: t() - S.t0, after_cut_s: t() - LCUT.t });
        }
      }
      /* LATCH-THROUGH (#825): a latching one-sided row on a `latch_check` param that the plant crosses back over by more
       * than 0.3 (degC for tavg, 0.5 degF) for PASS_S plant-s while its step is still active ticked on a reading taken
       * BEFORE the excursion it guards. ENTRY_S cannot see it (the tick is minutes in, not at entry) and the un-tick
       * check cannot either (a latched row never un-ticks). Read off the plant channel the row grades, not the row's obs. */
      if (table.latch_check && table.latch_check.indexOf(e.p) >= 0 && S.rowsMet[i] && r.met && /^(<|<=|>|>=)$/.test(e.op) && !e.hidden) {
        var lv = pv(e.p), over = (e.op.charAt(0) === '<') ? lv - e.v : e.v - lv;
        S.ltT = S.ltT || {};
        if (over > 0.3) { if (S.ltT[i] == null) S.ltT[i] = t(); if (t() - S.ltT[i] >= PASS_S && !(S.ltF = S.ltF || {})[i]) {
          S.ltF[i] = true; flags.push({ kind: 'latch_through', step: k + 1, row: i + 1, label: e.label, t_min: (t() - T0) / 60, over: over,
            ticked_s: (S.rowsMetAt[i] - S.t0) }); } }
        else S.ltT[i] = null;
      }
      var band = e.op === '~' && !e.latch, heldS = t() - (S.rowsMetAt[i] == null ? t() : S.rowsMetAt[i]);
      if (S.rowsMet[i] && !r.met && !e.cont && !e.hidden && !(band && heldS >= PASS_S))
        flags.push({ kind: 'untick', step: k + 1, row: i + 1, label: e.label, t_min: (t() - T0) / 60, held_s: heldS });
      S.rowsMet[i] = !!r.met;
    });
    /* --- THE SUBSTEP SEQUENCER AS THE PLAYER SEES IT (2026-09-26-develop-k, owner release blocker on
     * pwr_startup 9: "9a doesnt reliably check off when i put the rods to 3 steps away from the
     * prediction ... 9b just doesnt unlock ... then lockes again when i hit withdaraw").
     * (1) REACH: on a row graded against the 1/M prediction (`reach_1m` / `below_1m`), the plant-s and
     *     broadcasts from CONTROL ROD POSITION first reading within 3.9 steps of the printed prediction
     *     to the row's tick (`a_tick`). (2) LOCK: on an ordered step, a DRAWN row whose drawn
     *     predecessors are all met but which sits behind an unmet HIDDEN row is locked by something the
     *     card never shows — ui/app.js draws it muted (`ordWait`). Flagged `hidden_lock`, with the
     *     unlock lag and the re-locks (unlocked, then locked again) recorded on the step. */
    var dtT = S.prevT == null ? 0 : t() - S.prevT; S.prevT = t();
    if (grp() && (moving() || bank() !== S.lastBank)) { S.lastBank = bank(); S.lastMove = t(); }
    S.nTick = (S.nTick || 0) + 1;
    (st.accs || []).forEach(function (e, i) {
      var r = rows[i] || {};
      if ((e.reach_1m != null || e.below_1m != null) && grp()) {
        out[k].m1 = true;
        if (S.reachAt == null && r.pred_1m != null && bank() >= r.pred_1m - 3.9) { S.reachAt = t(); S.reachTick = S.nTick; out[k].reach_bank = bank(); out[k].reach_pred = r.pred_1m; }
        if (r.met && S.reachMet == null) {
          S.reachMet = t();
          out[k].a_tick = { at_min: +((t() - S.t0) / 60).toFixed(2), bank: bank(), moving: moving(), no_1m: !!r.no_1m,
            lag_s: S.reachAt == null ? null : +(t() - S.reachAt).toFixed(2), lag_bc: S.reachAt == null ? null : S.nTick - S.reachTick };
        }
      }
      if (!st.accs_ordered || e.hidden || e.cont || i === 0 || r.met) return;
      var eligible = true, blocker = -1;
      for (var q = 0; q < i; q++) {
        if (!st.accs[q].hidden && !(rows[q] || {}).met) eligible = false;
        if (blocker < 0 && !(rows[q] || {}).met) blocker = q;
      }
      if (!eligible) return;
      S.lk = S.lk || {};
      var L = S.lk[i] = S.lk[i] || { elig: t(), was: null, relocks: 0 };
      var locked = blocker >= 0;
      if (!locked && L.was !== false && L.unl == null) { L.unl = t(); (out[k].unlock = out[k].unlock || {})[i] = +(t() - L.elig).toFixed(2); }
      if (L.was === false && locked) { L.relocks++; out[k].relocks = L.relocks; }
      L.was = locked;
      if (locked && st.accs[blocker].hidden) {
        out[k].hidden_lock_s = +((out[k].hidden_lock_s || 0) + dtT).toFixed(1);
        if (!S.lkFlag) { S.lkFlag = true; flags.push({ kind: 'hidden_lock', step: k + 1, row: i + 1, label: e.label, t_min: (t() - T0) / 60 }); }
      }
    });
    /* the rods-still clock at a drawn rate row's tick (9b: five plant-minutes after the last tap) */
    (st.accs || []).forEach(function (e, i) {
      if (e.p === 'startup_rate_dpm' && !e.hidden && (rows[i] || {}).met && out[k].b_still_s == null && S.lastMove != null) out[k].b_still_s = +(t() - S.lastMove).toFixed(1);
    });
    /* A ROD ROW NOTHING ON THE BOARD CALLS FOR (layman pass 7, S-1): every graded row met, and the
     * step waits on a cmd-only rod row for CMDWAIT_S plant-seconds. The pass-7 player sat 3
     * plant-minutes dark at raise-power 5b, "Rods withdrawn", with the gauge in its band. */
    /* graded on the row's own reading (`obs`), not its latch: an ordered step blocks the later rows
     * from LATCHING behind the unpressed rod row, which is the soft lock itself */
    var predAll = rows.length && rows.every(function (r, i) {
      var e = (st.accs || [])[i] || {}, o = r.obs;
      if (!e.p || r.met) return true;
      if (o == null || typeof o !== 'number') return false;
      return e.op === '>' ? o > e.v : e.op === '<' ? o < e.v : e.op === '>=' ? o >= e.v : e.op === '<=' ? o <= e.v
        : e.op === '~' ? Math.abs(o - e.v) <= e.tol : false;
    });
    var rodWait = -1;
    rows.forEach(function (r, i) { var e = (st.accs || [])[i] || {}; if (rodWait < 0 && !r.met && !e.p && cmdAction(e.cmd) === 'rod_nudge') rodWait = i; });
    if (predAll && rodWait >= 0) {
      if (S.cw0 == null) S.cw0 = t();
      if (!S.cwFlag && t() - S.cw0 >= CMDWAIT_S) {
        S.cwFlag = true; flags.push({ kind: 'cmdwait', step: k + 1, row: rodWait + 1, label: (st.accs[rodWait] || {}).label, t_min: (t() - T0) / 60, held_s: t() - S.cw0 });
      }
    } else S.cw0 = null;
    S.lastReadings = readings();
    var tF = S.lastReadings.tavg_F, pw = S.lastReadings.power_pct;   // the step's Tavg / power span (stepTable prints it)
    out[k].tlo = Math.min(out[k].tlo == null ? 1e9 : out[k].tlo, tF); out[k].thi = Math.max(out[k].thi == null ? -1e9 : out[k].thi, tF);
    out[k].plo = Math.min(out[k].plo == null ? 1e9 : out[k].plo, pw);
    if (S.lastReadings.bank != null) out[k].bhi = Math.max(out[k].bhi == null ? -1 : out[k].bhi, S.lastReadings.bank);   // #870: the highest bank of the step (the pin check)
    /* the OVERTEMPERATURE delta-T margin, setpoint minus reading (fraction of rated delta-T), its minimum over the step (critic M-2) */
    var rpsR = svc.engine && svc.engine.eng && svc.engine.eng.rpsReport, otf = rpsR && (rpsR.functions || []).filter(function (x) { return x.id === 'ot_delta_t'; })[0];
    if (otf && otf.available && isFinite(otf.setpoint) && isFinite(otf.value)) out[k].otdt_min = Math.min(out[k].otdt_min == null ? 1e9 : out[k].otdt_min, otf.setpoint - otf.value);
    out[k].phi = Math.max(out[k].phi == null ? -1e9 : out[k].phi, pw);   // peak power / startup rate (#807 item 11)
    if (S.lastReadings.sur_dpm != null) out[k].surhi = Math.max(out[k].surhi == null ? -1e9 : out[k].surhi, S.lastReadings.sur_dpm);
    /* #824: the 1/M panel's prediction as it stands (the post-plot value at a plot step's end) -- `plot_band` reads it */
    var o1m8 = s.instructor && s.instructor.one_over_m; if (o1m8 && o1m8.pred_steps != null) out[k].pred_now = +o1m8.pred_steps;
    /* #824: the TRUE critical rod position for `plot_band` -- the first control-bank position the leg reaches with true
     * reactivity >= 0 (a measurement of the plant, never shown to the player; Hard Rule 1 is the card's, not the gate's) */
    var rhoL = (s.true_state || {}).reactivity_pcm;
    /* #768 (2026-11-18): and the REAL crossing, fractional -- true reactivity interpolated linearly in bank between the last
     * sample under zero at a LOWER bank and the first sample at or over it. A lower bank, not just the last sample: on the
     * linear term the last negative sample sat at the crossing bank itself (rho rising with the rods still), and a same-bank
     * pair returned the integer bank (MEASURED: 207 for a 206.7 crossing). */
    if (critSeen == null && grp() && typeof rhoL === 'number' && rhoL < 0) { if (critPrev && critPrev.b !== bank()) critBelow = critPrev; critPrev = { b: bank(), rho: rhoL }; }
    if (critSeen == null && grp() && typeof rhoL === 'number' && rhoL >= 0) { critSeen = bank(); out[k].crit_seen = critSeen;
      var cp = critPrev && critPrev.b < critSeen ? critPrev : critBelow;
      out[k].crit_x = cp && cp.b < critSeen ? +(cp.b + (critSeen - cp.b) * (-cp.rho) / (rhoL - cp.rho)).toFixed(2) : critSeen; }
    /* WR_DREF=1: a measurement knob, never the gate (2026-12-14-develop-l) — [min into step, the ROD CONTROL card's ΔREF in degF
     * (instruments.tavg_tref_dev x 1.8, the tile's channel), bank, OUTPUT MWe, LOAD MWe] every 5 plant-seconds on every step */
    /* develop-l `dref_hold`: every hold row's tick checked against the tile's own trailing readings (the card's printed band) */
    if (S.dh == null) S.dh = [];
    var dhv = drefTile(); if (dhv != null) { out[k].dref_max = Math.max(out[k].dref_max == null ? -1e9 : out[k].dref_max, dhv); S.dh.push([t(), dhv]); while (S.dh.length && S.dh[0][0] < t() - 400) S.dh.shift(); }
    (c.accs || []).forEach(function (rw, q) { var en = (proc.steps[k].accs || [])[q];
      if (!en || !en.hold_s || en.p !== 'tavg_tref_dev_c' || !rw.met || (S.dhDone = S.dhDone || {})[q]) return; S.dhDone[q] = true;
      var b1 = /within ±(\d+(?:\.\d+)?) °F/.exec(en.label || ''), b2 = /between −(\d+(?:\.\d+)?) and \+(\d+(?:\.\d+)?) °F/.exec(en.label || ''); if (!(b1 || b2) || rw.overtaken) return;
      var bLo = -(b1 || b2)[1], bHi = +(b1 ? b1[1] : b2[2]);
      var win = S.dh.filter(function (x) { return x[0] >= t() - en.hold_s + 1; }), worst = win.reduce(function (a, x) { return Math.abs(x[1]) > Math.abs(a) ? x[1] : a; }, 0);
      /* 2026-12-19-develop-b: the hold forgives readout noise (InstructorLayer.HOLD_GRACE_S), so the tile may draw one or two
       * readings past the band inside the hold; what it must never do is STAY past it longer than the grace. `run` = the
       * longest spell of tile readings outside the printed band, first to last, in plant-seconds. */
      var run = 0, r0 = null; win.forEach(function (x) { if (x[1] > bHi + 1e-9 || x[1] < bLo - 1e-9) { if (r0 == null) r0 = x[0]; run = Math.max(run, x[0] - r0); } else r0 = null; });
      (out[k].dref_hold = out[k].dref_hold || []).push({ row: q + 1, band: bLo + '..+' + bHi, worst: worst, run: run, grace: IL.HOLD_GRACE_S, n: win.length }); });
    if (process.env.WR_DREF && t() - (S.drT == null ? -1e9 : S.drT) >= 5) {
      S.drT = t(); (out[k].dref = out[k].dref || []).push([+(el / 60).toFixed(3), S.lastReadings.tref_dev_F != null ? +S.lastReadings.tref_dev_F.toFixed(3) : null,
        S.lastReadings.bank, +(S.lastReadings.mwe || 0).toFixed(2), pv('load_target_mwe'), +(pv('pzr_level_pct') || 0).toFixed(1), pv('letdown_open'), +(pv('tavg_c') * 1.8 + 32).toFixed(1)].concat((function () {
          /* develop-l late_pull adjudication: + [the 17 % cut latch, letdown isolated, charging and letdown flow (fraction), level program %] */
          var e = svc.engine && svc.engine.eng; if (!e) return [];
          return [e.pz.lowLevelCut ? 1 : 0, e.cv.letdownIsolated ? 1 : 0, +(pv('charging_flow_actual') || 0).toFixed(4), +(pv('letdown_flow_actual') || 0).toFixed(4),
                  e.pz.tavgProg_c != null ? +(100 * RD.pwr2.pressurizer.levelProgram(e.pz.tavgProg_c)).toFixed(1) : null]; })()));
    }
    /* WR_TRACE=<step,step>: a measurement knob, never the gate — [min into step, bank, power %,
     * startup rate, source range, true rho pcm, INTER RANGE A, SG level %, PRIMARY PRESSURE psia, IR block, Tavg degF, steam psia, LOAD reference MWe, COOLDOWN RATE degF/hr] every 15 plant-seconds on the named steps */
    if (process.env.WR_TRACE && (',' + process.env.WR_TRACE + ',').indexOf(',' + (k + 1) + ',') >= 0 && t() - (S.trT == null ? -1e9 : S.trT) >= 15) {
      S.trT = t(); (out[k].trace = out[k].trace || []).push([+(el / 60).toFixed(2), S.lastReadings.bank, +pw.toFixed(3),
        S.lastReadings.sur_dpm != null ? +S.lastReadings.sur_dpm.toFixed(3) : null, S.lastReadings.sr_cps != null ? Math.round(S.lastReadings.sr_cps) : null,
        S.lastReadings.rho_pcm != null ? +S.lastReadings.rho_pcm.toFixed(1) : null, S.lastReadings.ir_amps, S.lastReadings.sg_level_pct != null ? +S.lastReadings.sg_level_pct.toFixed(1) : null, +S.lastReadings.pressure_psia.toFixed(1), S.lastReadings.ir_blk,
        +(pv('tavg_c') * 1.8 + 32).toFixed(1), +((pv('steam_pressure_mpa') || 0) * 145.0377).toFixed(0), pv('load_target_mwe'), +((s.instruments || {}).tavg_rate * 1.8 || 0).toFixed(0)]);
    }
    /* --- invariant: trip / bound ------------------------------------------------------- */
    var scr = !!((s.rps_state && s.rps_state.scrammed) || (s.true_state && s.true_state.scrammed));
    if (scr && !scramSent && !scriptsTrip && !scrAtEntry) {
      result = { kind: c.trip_notice || proc.trip_ok === true ? 'trip_named' : 'trip_unnamed', step: k + 1, why: 'reactor trip, cause ' + tripCause() }; break;
    }
    if (el > S.bound && !c.awaiting_ack) {
      /* #965: a strand the card NAMES (`strand_notice`: the row's own `strand` says the plant cannot meet it and which
       * step to Rewind to) is an honest end like a named trip; one with no notice is the silent strand this gate exists for */
      result = { kind: c.strand_notice ? 'strand_named' : 'strand', step: k + 1, why: (c.strand_notice ? 'strand notice lit (Rewind ' + c.strand_notice.presses + ' to step ' + c.strand_notice.to_step + '); ' : '') + 'not met, not overtaken, no trip after ' + (el / 60).toFixed(1) +
        ' plant-min (bound ' + (S.bound / 60).toFixed(0) + ')', rows: rows.map(function (r) { return !!r.met; }) };
      break;
    }
    /* --- Continue -------------------------------------------------------------------- */
    if (c.awaiting_ack && (t() - S.ack0 >= (MIS0 && MIS0.ack_s && (MIS0.ack_all || cur === resolveKey(proc, MIS0.at)) ? +(process.env.WR_PAUSE_S || (cur === resolveKey(proc, MIS0.at) ? MIS0.ack_s : MIS0.ack_all)) : ACK_S) || (c.paused && ++S.pauseN > 20))) {
      if (st.pause_on_met) { out[k].pom = true; out[k].lit_adv_s = t() - S.ack0; }   // plant-s the clock ran while Continue was lit (S-1)
      if (S.spec.rewind_on_lit && !rewound) {   // the player presses Rewind on the lit card instead of Continue
        rewound = true; S.ack0 = null;
        if (!c.rewind_ready) { flags.push({ kind: 'rewind_unavailable', step: k + 1 }); continue; }
        var rl = send({ action: 'rewind', steps: 2, scope: 'full', exact: true });
        if (rl && rl.type === 'error') flags.push({ kind: 'rewind_refused', step: k + 1, why: rl.message });
        if (!svc.running) svc.running = true;   // ui/app.js releases the walkthrough hold on Rewind
        cur = -2;
        continue;
      }
      /* #825 critic LOW 1: a latched latch_check row's crossed-back watch outlives Continue by one heat-arrival window */
      if (table.latch_check) (st.accs || []).forEach(function (e, ri) {
        if (S.rowsMet[ri] && table.latch_check.indexOf(e.p) >= 0 && /^(<|<=|>|>=)$/.test(e.op) && !e.hidden)
          LCARRY.push({ e: e, step: k + 1, row: ri + 1, until: t() + 120, since: null, ticked_s: (S.rowsMetAt[ri] || t()) - S.t0 });
      });
      S.ack0 = null; send({ action: 'checklist_check', index: k });
      if (!svc.running) svc.running = true;   // a `pause` step stopped the clock (#694); ui/app.js releases it on Continue
      continue;
    }
    /* --- speed: the card's own rung for the first unmet drawn row ---------------------- */
    var rung = null;
    /* a `cont` row is paced at its HEAD's rung, as live (ui/app.js cklActiveAccsHead walks back over `cont`; 2026-12-14-develop-l:
     * raise 4's two cont rows fell through to the hold-based fallback, so a replay-only `hold` moved the player's clock) */
    for (var rf = 0; rf < rows.length; rf++) { var ef = (st.accs || [])[rf] || {}; if (!rows[rf].met && !ef.hidden) {
      if (ef.cont) { var hh = rf; while (hh > 0 && (st.accs[hh] || {}).cont) hh--; if ((st.accs[hh] || {}).wait_speed) rung = st.accs[hh].wait_speed; }
      break; } }
    if (rung == null) for (var ri = 0; ri < rows.length; ri++) { var ee = (st.accs || [])[ri] || {}; if (!rows[ri].met && !ee.hidden && ee.wait_speed) { rung = ee.wait_speed; break; } }
    /* no authored rung (an unported leg): a step whose settle is 30+ plant-minutes is one the
     * player rides at WARP, as the ported legs' rungs say; everything else at 10x. */
    var spd = S.spec.at_speed || rung || st.wait_speed || (st.acc && st.acc.wait_speed) || ((st.hold || 0) >= 1800 ? 600 : 10);
    /* `moving_speed` (startup 7 and 8): the app's auto rung while the control bank moves (ui/app.js cklStepSpeed,
     * OWNER RULING 2026-09-28 option D "In step 8 5x while the rods move") -- the player's clock during the hold */
    if (!S.spec.at_speed && +st.moving_speed > 0 && spd > +st.moving_speed && grp().moving) spd = +st.moving_speed;
    setSpeed(spd);
    /* `grant` (#952): the speed the SERVICE granted while the named row is the first unmet one and the card asks for its rung */
    if (MIS0 && MIS0.grant && k === MIS0.grant.step - 1 && out[k]) {
      var gq = -1; for (var gi = 0; gi < rows.length; gi++) if (!rows[gi].met) { gq = gi; break; }
      if (gq === MIS0.grant.row - 1 && spd >= MIS0.grant.v) {
        out[k].grant_n = (out[k].grant_n || 0) + 1;
        if (out[k].grant_min == null || svc.timeAcceleration < out[k].grant_min) { out[k].grant_min = svc.timeAcceleration; out[k].grant_min_t = t() - T0; out[k].grant_min_p = pv('pressure_mpa'); }
      }
    }
    /* `act_pause_s` (2026-11-13): a step that stops the clock on a late press. The plant-second delay below can never
     * elapse on a held clock, so the dawdling player is the one who presses once the card says the clock is stopped --
     * after a few held ticks, like the `pause` ack above. */
    var heldForPress = !!c.act_hold && (S.actHoldN = (S.actHoldN || 0) + 1) > 20;
    if (c.act_hold) out[k].act_held = true;
    if (!heldForPress && el < Math.max(ENTRY_S, (S.spec.slip_once && WD.rewound) ? 0 : (S.spec.delay_s || 0))) continue;   // `slip_once`: after the route's own Back to step N the player does it right this time   // the player reads (or dawdles) before acting
    /* `delay_wall_s` (#965 sweep): the player is away this many seconds of WALL clock -- plant time divided by the clock's
     * ACTUAL rate (svc.timeAcceleration, which a speed hold drops to 1x whatever this player asked for) */
    if (S.spec.delay_wall_s != null) {
      var twl = t(); if (S.wallT != null) S.wall = (S.wall || 0) + (twl - S.wallT) / Math.max(1, svc.timeAcceleration || 1); S.wallT = twl;
      if (!heldForPress && (S.wall || 0) < S.spec.delay_wall_s) continue;
    }
    /* --- Rewind mid-step (once per run) ---------------------------------------------- */
    if (S.spec.rewind_after != null && !rewound && el >= S.spec.rewind_after) {
      rewound = true;
      if (!c.rewind_ready) { flags.push({ kind: 'rewind_unavailable', step: k + 1 }); continue; }   // the button is dark
      S.acts++;
      var rr = send({ action: 'rewind', steps: 2, scope: 'full', exact: true });
      if (rr && rr.type === 'error') flags.push({ kind: 'rewind_refused', step: k + 1, why: rr.message });
      cur = -2;                                         // force re-entry bookkeeping
      continue;
    }
    if (out[cur] && c.cmd_seen && out[cur].t_cmd_min == null) out[cur].t_cmd_min = (t() - T0) / 60;   // the wait estimate's 'cmd' anchor (V-1)
    /* the reading player (`reader`): the live row is read before anything is pressed for it, and each set lands `react` real seconds late */
    if (READER) { var rq = rows.findIndex(function (x, q) { return !x.met && !((st.accs || [])[q] || {}).hidden; }); while (rq > 0 && ((st.accs || [])[rq] || {}).cont) rq--;
      if (RW.key !== k + ':' + rq) { RW.key = k + ':' + rq; RW.at = RW.wall; }
      if (!heldForPress && RW.wall - RW.at < READER.read * (rq <= 0 ? 2 : 1)) continue; }
    policy(READER ? Object.assign({}, S.spec, { dwell: (S.spec.dwell || 60) + READER.react * Math.max(1, svc.timeAcceleration || 1) }) : S.spec, st, c, rows, el);
    /* the press releases an `act_pause_s` hold inside handleCommand; ui/app.js then restarts the clock, and so must this */
    if (heldForPress && !svc.running) {
      /* ...BUT ONLY IF THE PRESS RELEASED IT (critic M-2, 2026-11-13). Restarting unconditionally let the next tick's
       * own `_actPauseTick` clear the hold, so the route stayed green with handleCommand's release deleted -- which in the
       * UI is a clock held for good. Read the state the press left, before any tick. */
      var after = (svc.assembleSnapshot().instructor || {}).checklist || {};
      if (after.act_hold) { result = { kind: 'strand', step: k + 1, why: 'act hold not released by the press' }; break; }
      svc.running = true; S.actHoldN = 0;
    }
  }
  if (!result) result = { kind: 'strand', why: 'guard' };
  if (out[cur] && result.kind !== 'complete') { out[cur].at_end = readings(); out[cur].t_end_min = (t() - T0) / 60; }
  if (result.kind === 'complete' && cur >= 0 && out[cur] && out[cur].t_done_min == null) {
    out[cur].by = (s.instructor.checklist.done_by || [])[cur]; out[cur].t_done_min = (t() - T0) / 60;
    out[cur].dur_min = (t() - S.t0) / 60; out[cur].at_done = readings();
  }
  result.t_min = (t() - T0) / 60;
  result.end = readings();
  result.blocks = { lo_press: pv('lo_press_blocked'), si_trip: pv('si_trip_blocked') };   // pass 6: what the next leg inherits
  /* the STRUCTURAL half of `first` (#823 review, LOW): the window above cannot see a confirm-only first step whose
   * rows take longer than ENTRY_S to settle; a first step that carries no command at all is that shape by construction */
  var s0 = proc.steps[0] || {};
  var firstStruct = !!(s0.cmd || (s0.accs || []).some(function (e) { return e && e.cmd; }));
  var ret = { leg: legId, route: routeId, kind: mistake ? mistake.kind : 'typical', typical: typicalKind, result: result, steps: out.filter(Boolean), flags: flags, first_struct: firstStruct };
  if (MIS0 && MIS0.prt) ret.prt = { disc_min: W952.disc == null ? null : (W952.disc - T0) / 60, prt_max_psig: W952.prtMax * 145.038,   /* prt_pressure_mpa is GAUGE (CONTEXT §6.3) */
    lifts: W952.lifts.map(function (x) { return (x - T0) / 60; }) };
  if (process.env.WR_HLOG) ret.hlog = HLOG;
  if (table.plot_band_step) {
    ret.sr_floor = {}; if (routeId === 'typical') ret.rod_speed_bad = [];
    proc.steps.forEach(function (st, i) { var e = (st.accs || [])[0]; if (!e || e.p !== 'sr_counts_cps' || e.op !== '>=') return;
      ret.sr_floor[i + 1] = e.v; if (!ret.rod_speed_bad) return;
      var nm = /\bPress (SLOW|MED|FAST)\b/.exec(e.ask || ''), want = nm && { SLOW: 'Rod Speed — Slow', MED: 'Rod Speed — Normal', FAST: 'Rod Speed — Fast' }[nm[1]];
      if (!nm) ret.rod_speed_bad.push('step ' + (i + 1) + ' names no speed');
      [e.hl, st.hl].forEach(function (h) { var lit = (h || []).filter(function (x) { return /^Rod Speed/.test(x); });
        if (lit.length !== 1 || lit[0] !== want) ret.rod_speed_bad.push('step ' + (i + 1) + ' lights ' + (lit.join('+') || 'none') + ', wants ' + want); }); });
  }
  ret.watch = { has: IL.watchList(proc).length > 0, ids: WD.ids, raised: WD.raised, fixed: WD.fixed, drops: WD.drops, dtMax: WD.dtMax, close: WD.close, broke: WD.broke, acted: WD.acted, fixedSt: WD.fixedSt };
  ret.lifts = LIFT.list.map(function (x) { return { k: x.k, step: x.step, min: (x.t - T0) / 60 }; });
  ret.hour = { fall_F: HR_.fall * 9 / 5, fall_step: HR_.fall_step, fall_min: HR_.fall_t, rise_F: HR_.rise * 9 / 5, rise_step: HR_.rise_step, rise_min: HR_.rise_t };
  /* the end card, by ui/app.js's OWN `cklRouteField` (cut from the file, not copied) on the final broadcast */
  if (mistake && mistake.recap && result.kind === 'complete') {
    var appSrc = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'app.js'), 'utf8');
    var fn = /function cklRouteField\(obj, ck, f\) \{[\s\S]*?\n  \}\n/.exec(appSrc);
    if (fn) ret.recap = new Function(fn[0] + 'return cklRouteField;')()(proc, s.instructor.checklist, 'outcome');
  }
  /* THE RIDE AFTER COMPLETION (`after_s`, 2026-12-11): the player reads the end card and touches nothing. Every check above stops at
   * the last tick, so a plant left cooling or short of power passed (the rampdown: COOLDOWN RATE HI and PZR PRESS LOW 17 to 35
   * plant-s after it). Not on the full chain's middle legs: the next leg is that player's ride. */
  if (table.after_s && result.kind === 'complete' && (!ctx || ctx.last)) {
    var aT = t(), aOn = activeAlarms(), A = { s: table.after_s, on: Object.keys(aOn), raised: [], tlo: 1e9, thi: -1e9, plo: 1e9, prlo: 1e9, ratelo: 0, trace: [] }, aN = -1;
    setSpeed(10);
    while (t() - aT < table.after_s) {
      tick();
      var aR = readings(), aD = t() - aT, aI = (s.instruments || {}).tavg_rate;
      A.tlo = Math.min(A.tlo, aR.tavg_F); A.thi = Math.max(A.thi, aR.tavg_F); A.plo = Math.min(A.plo, aR.power_pct); A.prlo = Math.min(A.prlo, aR.pressure_psia);
      if (aI != null && isFinite(aI)) A.ratelo = Math.min(A.ratelo, aI * 9 / 5);
      Object.keys(activeAlarms()).forEach(function (id) { if (!aOn[id]) { aOn[id] = 1; A.raised.push(id + '@+' + f(aD, 0) + 's'); } });
      if (Math.floor(aD / 30) > aN) { aN = Math.floor(aD / 30); A.trace.push([Math.round(aD), +aR.tavg_F.toFixed(1), +aR.power_pct.toFixed(1), Math.round(aR.pressure_psia), +(aI * 9 / 5).toFixed(0), +((s.true_state || {}).xenon_pct_eq || 0).toFixed(1), +((s.true_state || {}).boron_ppm || 0).toFixed(1)]); }
    }
    ret.after = A;
  }
  if (ctx) ret._ctx = { svc: svc, s: s, chain: true };
  return ret;

  /* ------------------------------ the policy vocabulary ------------------------------ */
  /* `noRods` (layman pass 7, 2026-09-26, S-1): on a gauge-following step the rods are the
   * route's OWN pulls. Pressing a rod row's `cmd` here sent a bare `rod_nudge` the literal player
   * never makes -- a free tap -- and it latched raise-power 5b's cmd-kind "Rods withdrawn" on a
   * plant whose temperature never left its band, which is how the gate stayed green through the
   * soft lock pass 7 met. */
  function pressRows(st2, c2, stopAt, noRods) {
    var accs = st2.accs || [];
    for (var i = 0; i < accs.length; i++) {
      if (c2.accs && c2.accs[i] && c2.accs[i].met) continue;
      var e = accs[i];
      if (e.cmd && !S.memo['r' + i] && !(noRods && cmdAction(e.cmd) === 'rod_nudge')) {
        var reps = S.spec.repeat || 1, ok = true;
        for (var q = 0; q < reps && ok; q++) ok = press(e.cmd);
        if (ok) { S.memo['r' + i] = true; S.acts++; }
      }
      if (st2.accs_ordered || stopAt) return;            // only the first unmet row is live
    }
  }
  function issueStepCmd(st2, el2) {
    if (st2.ramp) {                                     // the player walks the setpoint at the card's rate
      var f = Math.min(1, el2 / Math.max(1, st2.hold || 600)), bucket = Math.floor(f * 40);
      if (S.memo.rampB !== bucket) {
        S.memo.rampB = bucket; S.acts++;
        st2.ramp.forEach(function (r) {
          var pts = r.points, x = f * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(x));
          var v = pts.length === 1 ? pts[0] : pts[j] + (pts[j + 1] - pts[j]) * (x - j);
          var cc = { action: r.action }; cc[r.arg] = v; send(cc);
        });
      }
      return;
    }
    /* `retry_s`: a REFUSED press is pressed again this many plant-seconds later (TMI 6: STOP is refused
     * for about a minute after injection starts, and the card says so) */
    if (st2.cmd && S.memo.cmd && S.spec.retry_s && t() - S.memo.cmdT >= S.spec.retry_s && S.memo.cmdErr) S.memo.cmd = false;
    if (st2.cmd && !S.memo.cmd) { S.memo.cmd = true; S.memo.cmdT = t(); S.acts++; S.memo.cmdErr = false;
      for (var q = 0; q < (S.spec.repeat || 1); q++) { var rr0 = cmdAction(st2.cmd) === 'plot_1m_point' ? (press(st2.cmd), null) : send(typeof st2.cmd === 'string' ? { action: st2.cmd } : st2.cmd); if (rr0 && rr0.type === 'error') S.memo.cmdErr = true; } }
  }
  /* THE PLAYER WHO STEERS BY THE READOUT (2026-12-22, cooldown 11): reads COOLDOWN RATE (whole degF/hr, the tile's own rounding) and
   * moves HX SPLIT the way the card's sentence says, no sooner than the card's wait after the last change. The numbers come FROM THE CARD
   * (`re` -> [slow, up, fast, down, wait plant-min]); a card without the sentence is not steered. `after_row`: from that row (1-based) met. */
  function steerRate(q, st2, c2, rows2) {
    if (!q) return;
    if (S.memo.sq === undefined) {
      var tx = [st2.text, st2.note || ''].concat((st2.accs || []).map(function (e) { return (e.ask || '') + ' ' + (e.note || ''); })).join(' '), m = q.set || q.re.exec(tx);
      S.memo.sq = m ? (q.set ? m : q.order.map(function (g) { return +m[g + 1]; })) : null;
    }
    var n = S.memo.sq; if (!n || !(rows2[q.after_row - 1] && rows2[q.after_row - 1].met)) return;
    if (S.memo.st0 == null) { S.memo.st0 = t(); }
    if (t() - S.memo.st0 < n[4] * 60) return;
    var r = Math.round((s.instruments || {}).tavg_rate * 9 / 5), hx = Math.round(pv('rhr_hx_fraction') * 100);
    var to = r >= -n[0] ? hx + n[1] : r < -n[2] ? hx - n[3] : hx;
    if (to === hx) return;
    to = Math.max(0, Math.min(100, to)); S.memo.st0 = t(); S.acts++; press({ action: 'set_rhr_hx', pct: to });
    (out[cur].fired = out[cur].fired || []).push('hx ' + to + '@' + f((t() - S.t0) / 60, 0) + 'min(' + r + ')');
  }
  function policy(spec, st2, c2, rows2, el2) {
    var P = spec.policy || 'default';
    if (P === 'observe') return;
    if (P === 'default') { issueStepCmd(st2, el2); pressRows(st2, c2); return; }
    if (P === 'final') {                                 // "lower X to N": the player types N once
      if (!S.memo.fin) {
        S.memo.fin = true; S.acts++;
        (st2.ramp || []).forEach(function (r) { var cc = { action: r.action }; cc[r.arg] = r.points[r.points.length - 1]; send(cc); });
        if (!st2.ramp && st2.cmd) press(st2.cmd);
      }
      if (!spec.no_rows) pressRows(st2, c2);   // no_rows: the step's row presses are conditional (a `when` owns them)
      return;
    }
    if (P === 'rows_then_cmd') {
      pressRows(st2, c2);
      var cmdRows = (st2.accs || []).map(function (e, i) { return e.cmd ? i : -1; }).filter(function (i) { return i >= 0; });
      if (cmdRows.every(function (i) { return rows2[i] && rows2[i].met; })) issueStepCmd(st2, el2);
      return;
    }
    if (P === 'feed_fill') {                             // #808 startup 13a as the card reads: 50 gpm, 100 from 1.5 %
      /* #768 (coordinator ruling 2026-11-18): 13a's note, READ OFF THE CARD (so the note is its own injection) -- "If REACTOR
       * POWER reads above <hi> %, type 100, then tap INSERT <k> times a plant-minute apart until it reads under <hi> %."
       * Graded on the tile: REACTOR POWER draws one decimal, so "above 5" is a reading of 5.1 or more (>= 5.05) and "under 5"
       * one of 4.9 or less (< 4.95). Decided at the typing, as the ask's own 1.5 % cutoff is. */
      var ffm = /If REACTOR POWER reads above (\d+(?:\.\d)?) %, type 100(?:, then|\. Then) tap INSERT (\d+) times (?:a plant-minute apart|in one go, then wait a plant-minute,|in one go, wait a plant-minute, and repeat) until it reads under \1 %/.exec(
        [st2.note || ''].concat((st2.accs || []).map(function (e) { return (e && e.note) || ''; })).join(' '));
      if (!S.memo.ff) {
        S.memo.ff = true; S.acts++;
        S.memo.ffIns = !!(ffm && pv('power_pct') >= +ffm[1] + 0.05);
        press({ action: 'set_feed_pump_speed', pct: S.memo.ffIns || pv('power_pct') >= 1.45 ? 10 : 5 });   // the ask's cutoff, "reads 1.5 % or more" (tile floor 1.45; develop-h)
        if (S.memo.ffIns) out[cur].ff_ins = { power: +pv('power_pct').toFixed(2), bank: bank(), taps: 0 };
      }
      if (S.memo.ffIns && !S.memo.ffDone) {
        if (pv('power_pct') < +ffm[1] - 0.05) { S.memo.ffDone = true; out[cur].ff_ins.done_min = +((t() - S.t0) / 60).toFixed(2); out[cur].ff_ins.bank_end = bank(); }
        else if (!moving() && (S.memo.ffT == null || t() - S.memo.ffT >= 60)) {
          nudge(-(+ffm[2]), 'normal');   // k taps back to back: one k-step insert (a tap is one step at any rung)
          S.memo.ffT = t(); S.acts++; out[cur].ff_ins.taps += +ffm[2];
        }
      }
      pressRows(st2, c2); return;
    }
    if (P === 'seq') {                                   // an explicit sequence, one per tick
      var list = spec.cmds || (spec.order || []).map(function (i) { return (st2.accs[i] || {}).cmd; });
      S.memo.q = S.memo.q || 0;
      if (S.memo.q < list.length) {
        if (spec.gap_s && S.memo.q > 0 && t() - S.memo.qt < spec.gap_s) return;   // gap_s: the player reads before the next press (#809)
        var qc = list[S.memo.q++], qm = /^chem\+(\d+)$/.exec(qc && qc.value);   // #879: 'chem+30' is the BORON CHEM tile plus 30 ppm
        press(qm ? Object.assign({}, qc, { value: Math.round(s.instruments.boron_analyzer) + +qm[1] }) : qc); S.memo.qt = t(); S.acts++; return;
      }
      if (spec.cmds && t() - S.memo.qt < 2) return;       // an `exact` row reads the box a tick after the press: the player who typed it does not type the row's other number over it
      pressRows(st2, c2);                                // recovery: keep following the step
      if (!spec.cmds) return;
      return;
    }
    if (P === 'pull_plot') {
      if (!S.memo.go) { S.memo.go = true; S.acts++; nudge(spec.to - bank(), spec.speed || 'normal'); }
      if (!moving() && bank() === (S.memo.at || spec.to) && S.memo.stop == null) S.memo.stop = t();
      /* `top`: counts row unmet once settled (rate at or under 0.03, 60 s still) -> one more step,
       * inside the window only (the owner's reading of the window, 2026-09-24 ruling above) */
      if (spec.top != null && S.memo.stop != null && !(rows2[0] && rows2[0].met) && t() - S.memo.stop >= 60 &&
          pv('startup_rate_dpm') <= 0.03 && (S.memo.at || spec.to) < spec.top) {
        S.memo.at = (S.memo.at || spec.to) + 1; S.memo.stop = null; nudge(1, 'slow'); S.acts++;
        out[cur].taps = (out[cur].taps || 0) + 1;
      }
      var plotRow = -1;
      (st2.accs || []).forEach(function (e, i) { if (cmdAction(e.cmd) === 'plot_1m_point') plotRow = i; });
      if (S.memo.stop != null && plotRow >= 0 && !S.memo.plotted && !(rows2[plotRow] && rows2[plotRow].met)) {
        var predOk = rows2.slice(0, plotRow).every(function (r) { return r.met; });
        if (predOk && pv('startup_rate_dpm') <= (spec.plot_rate != null ? spec.plot_rate : 0.03)) {
          var reps = spec.repeat || 1, ok = true;
          for (var q = 0; q < reps && ok; q++) ok = plot();
          if (ok) { S.memo.plotted = true; S.acts++; }
        }
      }
      return;
    }
    /* "Hold CONTROL WITHDRAW until SOURCE RANGE reads <target>" — THE COUNT LEADS (owner ruling
     * relayed 2026-09-26, "Guide, count is the target"). The player holds WITHDRAW while the TILE
     * reads under the row's target and lets go the broadcast it first reads the target. If the
     * row has not ticked once the rods have been still 60 s with STARTUP RATE at +0.03 or less,
     * they go back to WITHDRAW — one step at a time (`tap_top`) once the window top is reached,
     * the card's "keep tapping one step at a time and let the rate settle". Plots as pull_plot. */
    /* "Press SLOW, then hold CONTROL WITHDRAW until SOURCE RANGE reads <target>" AS A HELD BUTTON
     * (cycle layman pass, S-1, 2026-10-15): one rod_start, released (rod_stop) the broadcast the TILE
     * first reads the row's target -- the player the count-led card produces. `pull_count` is a
     * staircase with a `top` cap, so it never drove "count is the target" past the window (step 8
     * stopped at 205 every run). The SPEED IS READ OFF THE CARD: "Press SLOW" in the row's ask ->
     * slow, else MED (`speed` overrides), so the old 8a text is its own injection. MEASURED on a2d0a51d
     * (scratch copy, seeds 42/7/1): MED released at 209-211 and tripped on SR HIGH FLUX 3 of 3; SLOW
     * released at 201-203 and tripped 0 of 6. After the release the card's note: if the row has not
     * ticked once the rods are still 60 s and STARTUP RATE reads +0.03 or less, single SLOW taps. */
    if (P === 'hold_count') {
      var hr0 = (st2.accs || [])[0] || {}, hm0 = rows2[0] && rows2[0].met;
      var htile = (s.instruments || {}).source_range; if (htile && typeof htile === 'object') htile = htile.value;
      /* the speed the ask names; an ask that names none leaves the selector where the last step put it, as the board does */
      var hNamed = /\bPress (SLOW|MED|FAST)\b/.exec(hr0.ask || '');
      if (hNamed && !S.memo.go) rodSel = { SLOW: 'slow', MED: 'normal', FAST: 'fast' }[hNamed[1]];
      var hsp = spec.speed || rodSel;
      /* "until CONTROL ROD POSITION reads N": the position is the cue to let go, the count still the graded row (step 7, 2026-12-23) */
      var hPos = /until CONTROL ROD POSITION reads (\d+)/.exec(hr0.ask || '');
      if (!S.memo.go) { S.memo.go = true; S.acts++; out[cur].hold_speed = hsp; out[cur].start_bank = bank();
        send({ action: 'rod_start', group_id: 'control', direction: 1, speed: hsp }); }
      /* THE PLAYER'S REACTION (quality pass 2026-10-15): the release lands `react_s` WALL seconds (default 0.5) after
       * the tile first reads the target, i.e. react_s x the clock rate in plant-seconds -- at the step's 5x moving
       * rung 2.5 plant-s. MEASURED by the reviewer at 60x: 0.5 s -> releases 207-209, 1 of 5 tripped; 1 s -> 5 of 5. */
      if (S.memo.seen == null && (hPos ? bank() >= +hPos[1] : (htile >= hr0.v || hm0))) { S.memo.seen = t(); out[cur].seen_bank = bank(); out[cur].react_speed = speedNow; }
      /* #824 THE LATE LET-GO: `past` releases WITHDRAW that many steps beyond the bank where the tile first read the
       * target (MEASURED, no recovery: 5 past completes, 6 past trips on seed 7, 7 / 10 / 20 past trip on SR HIGH FLUX). */
      if (S.memo.seen != null && S.memo.seenBank == null) S.memo.seenBank = bank();
      var relNow = spec.past != null ? (S.memo.seen != null && bank() >= S.memo.seenBank + spec.past)
        : (S.memo.seen != null && t() - S.memo.seen >= (spec.react_s != null ? spec.react_s : 0.5) * speedNow);
      if (!S.memo.rel && relNow) { S.memo.rel = true; send({ action: 'rod_stop', group_id: 'control' });
        out[cur].rel_bank = bank(); out[cur].rel_sr = Math.round(htile); S.memo.still = t(); }
      /* the first bank THIS step's pull reaches at true reactivity >= 0 (reported; `plot_band` uses the leg-wide crit_seen) */
      var rho8 = (s.true_state || {}).reactivity_pcm;
      if (out[cur].crit_step == null && typeof rho8 === 'number' && rho8 >= 0) out[cur].crit_step = bank();
      /* #824 THE CARD'S RECOVERY, READ OFF 8a'S NOTE (so the note is its own injection): "If SOURCE RANGE passes <cue>
       * ... press <speed>, insert to <bank>, then plot once STARTUP RATE climbs back to <rate> or more." `recover_s` is
       * the player's reaction, plant-s after the tile first draws the cue (graded at the tile's render floor: fmtExp is
       * toFixed(1), so "2.0e4" draws from 19,500). The plot then waits for the rate to come back UP to <rate> with the
       * rods still (a text reader) or for 8b's pulse (`plot_on_pulse`). With no such sentence the player has no
       * recovery and rides the overshoot out. */
      var rcm = spec.recover_s != null && /passes (\d\.\de\d)[^.]*?press (SLOW|MED|FAST)[^.]*?insert to (\d+)[^.]*?plot once STARTUP RATE (?:climbs|rises) back to ([-+]?\d\.\d\d)/.exec(hr0.note || '');
      if (rcm) {
        var cue = +rcm[1] - 0.05 * Math.pow(10, Math.floor(Math.log10(+rcm[1])));
        if (S.memo.rel && S.memo.cueT == null && htile >= cue) { S.memo.cueT = t(); out[cur].cue_after_rel_s = Math.round(t() - (S.memo.tRel || t())); }
        if (S.memo.cueT != null && !S.memo.phase && !S.memo.plotted && t() - S.memo.cueT >= spec.recover_s) {
          S.memo.phase = 'insert'; S.acts++; nudge(+rcm[3] - bank(), { SLOW: 'slow', MED: 'normal', FAST: 'fast' }[rcm[2]]);
          out[cur].recover = { at_min: +((t() - S.t0) / 60).toFixed(2), from: bank(), to: +rcm[3], sr: Math.round(htile) };
        } else if (S.memo.phase === 'insert' && !moving() && bank() === +rcm[3]) {
          S.memo.phase = 'done'; S.memo.floor = +rcm[4] - 0.005; S.memo.still = t(); out[cur].recover.rel_bank = bank();   // "0.00" draws from -0.005
        }
      }
      if (S.memo.rel) {
        if (S.memo.lb2 !== bank() || moving()) { S.memo.lb2 = bank(); S.memo.still = t(); }
        if (!hm0 && !moving() && (spec.tap_wait_s != null ? t() - S.memo.still >= spec.tap_wait_s : t() - S.memo.still >= 60 && pv('startup_rate_dpm') <= 0.03)) {
          nudge(1, hsp); S.acts++; S.memo.still = t(); out[cur].taps = (out[cur].taps || 0) + 1; }
        var hpRow = -1; (st2.accs || []).forEach(function (e, i) { if (cmdAction(e.cmd) === 'plot_1m_point') hpRow = i; });
        /* #824 critic round 1: `plot_on_pulse` is the player who FOLLOWS THE BOARD -- presses Plot point the broadcast 8b's
         * pulse lights (its `hl_when`, latched per substep as ui/app.js cklHlWhenMet does), moving or not, recovery or
         * not. The default reader plots on the text (+0.03 or less, rods still) and never mid-recovery. */
        var pulseNow = spec.plot_on_pulse && hm0 && hpRow >= 0 && pulse8(st2.accs[hpRow]);
        if (spec.plot_on_pulse ? (pulseNow && !S.memo.plotted && !(rows2[hpRow] && rows2[hpRow].met)) :
            (hm0 && !moving() && hpRow >= 0 && !S.memo.plotted && (!S.memo.phase || S.memo.phase === 'done') && !(rows2[hpRow] && rows2[hpRow].met) && pv('startup_rate_dpm') <= 0.03 &&
             (S.memo.floor == null || pv('startup_rate_dpm') >= S.memo.floor))) {
          if (plot()) { S.memo.plotted = true; S.acts++; out[cur].plot_bank = bank(); out[cur].plot_sr = Math.round(htile); out[cur].plot_sur = pv('startup_rate_dpm'); out[cur].plot_t = t();
            out[cur].plot_after_rel_s = Math.round(t() - (S.memo.tRel || t())); }
        }
      }
      if (S.memo.rel && S.memo.tRel == null) S.memo.tRel = t();
      return;
    }
    /* the board's pulse on a substep with `hl_when` (an array is an AND), LATCHED once met, as ui/app.js draws it */
    function pulse8(e) {
      if (!e || !e.hl_when) return true;
      if (moving()) { S.memo.pulse = false; return false; }   // ui/app.js: no cue while rods move; a move takes the latch back
      if (S.memo.pulse) return true;
      var ok = [].concat(e.hl_when).every(function (c) { return !!IL.prototype._grade.call({ _predMet: IL.prototype._predMet }, s, c).met; });
      if (ok) { S.memo.pulse = true; out[cur].pulse_at = { bank: bank(), moving: moving(), sr: Math.round(pv('sr_counts_cps')), sur: +pv('startup_rate_dpm').toFixed(3) }; }
      return ok;
    }
    if (P === 'pull_count') {
      var row0 = (st2.accs || [])[0] || {}, rd = pv(row0.p), m0 = rows2[0] && rows2[0].met;
      if (S.memo.tickBank == null && m0) {
        S.memo.tickBank = bank(); out[cur].tick_bank = bank(); out[cur].tick_sr = Math.round(rd);
        /* THE EARLY TICK (807f): the tile's own mean over the 30 s before the tick, against the row */
        var w30 = (S.memo.sr || []).filter(function (x) { return x[0] >= t() - 30; });
        var m30 = w30.length ? w30.reduce(function (a, x) { return a + x[1]; }, 0) / w30.length : rd;
        out[cur].tick_sr30 = Math.round(m30);
        /* 1 % slack: the row's own 30 s ring and this one differ by a sample at each end (measured: 693
         * against 695, 1349 against 1350 on routes whose row IS mean-graded); the defect is 674 at bank 69 */
        if (m30 < row0.v * 0.99) flags.push({ kind: 'early_tick', step: cur + 1, bank: bank(), mean30: Math.round(m30), v: row0.v, t_min: (t() - T0) / 60 });
      }
      if (S.memo.lb2 !== bank() || moving()) { S.memo.lb2 = bank(); S.memo.still = t(); }
      if (!m0 && !moving()) {
        /* #807 review item 1 (2026-09-26): once the player has let go, EVERY way back is a single tap
         * -- the note's "if it only touches it now and then, or is still short at <top>, tap WITHDRAW
         * one step and wait half a plant-minute" (`tap_wait_s`, steps 5 and 6), or "let STARTUP RATE
         * settle between taps" (7 and 8: 60 s still and +0.03 or less). Before, a count release
         * resumed the HOLD after the settle, which no card line asks for. */
        var holding = !S.memo.rel, settled = S.memo.rel && (spec.tap_wait_s != null ? t() - S.memo.still >= spec.tap_wait_s
          : t() - S.memo.still >= (spec.wait_s || 60) && pv('startup_rate_dpm') <= 0.03);
        if (holding && (rd >= row0.v || (spec.rel_at != null && !S.memo.relAt && bank() >= spec.rel_at))) {
          if (spec.rel_at != null) S.memo.relAt = true; S.memo.rel = true; S.memo.tapOnly = !spec.resume_hold; S.memo.still = t(); out[cur].rel_bank = bank(); out[cur].rel_sr = Math.round(rd); }
        else if (holding && spec.top != null && bank() >= spec.top) { S.memo.rel = true; S.memo.tapOnly = true; S.memo.still = t(); out[cur].at_top = true; }   // "short at the window top": stop, then single taps
        else if (holding || settled) {
          if (settled) { out[cur].resumes = (out[cur].resumes || 0) + 1; if (spec.top != null && bank() >= spec.top) S.memo.tapOnly = true; }
          S.memo.rel = S.memo.tapOnly ? true : false; S.acts++;
          if (spec.cap == null || bank() < spec.cap) nudge(1, S.memo.tapOnly ? 'slow' : (spec.speed || 'normal'));
          S.memo.still = t();
        }
      }
      if (m0 && !S.memo.rel) { S.memo.rel = true; if (out[cur].rel_bank == null) { out[cur].rel_bank = bank(); out[cur].rel_sr = Math.round(rd); } }
      /* the settled count the point is taken on: the tile's mean over the 60 s before the press */
      (S.memo.sr = S.memo.sr || []).push([t(), rd]);
      while (S.memo.sr.length && S.memo.sr[0][0] < t() - 60) S.memo.sr.shift();
      var pRow = -1;
      (st2.accs || []).forEach(function (e, i) { if (cmdAction(e.cmd) === 'plot_1m_point') pRow = i; });
      if (m0 && !moving() && pRow >= 0 && !S.memo.plotted && !(rows2[pRow] && rows2[pRow].met) &&
          pv('startup_rate_dpm') <= (spec.plot_rate != null ? spec.plot_rate : 0.03)) {
        var okP = true; for (var qq = 0; qq < (spec.repeat || 1) && okP; qq++) okP = plot();
        if (okP) {
          S.memo.plotted = true; S.acts++; out[cur].plot_bank = bank(); out[cur].plot_sr = Math.round(rd);
          out[cur].plot_sr60 = Math.round(S.memo.sr.reduce(function (a, x) { return a + x[1]; }, 0) / S.memo.sr.length);
        }
      }
      return;
    }
    /* "Withdraw `k` steps at SLOW, wait for STARTUP RATE to fall to `rate_le` or less, repeat until
     * REACTOR POWER reads above `until_p`" (#807 item 11, the climb to 5 % from the startup rate). */
    if (P === 'pulses') {
      if (process.env.WR_PULSE) { var wp = process.env.WR_PULSE.split(','); spec = { k: +wp[0], rate_le: +wp[1], until_p: spec.until_p, speed: spec.speed }; }   // measurement knob
      /* `peak` (#807 review item 3, 2026-09-26): the card now reads "wait for it to PEAK and fall back
       * to +0.10 or less" -- the rate lags the taps, so a reader who pulls on the first +0.10 after a
       * tap is pulling on the rate BEFORE it rose. Next pull only once the rate has come off its
       * post-tap maximum by 0.005 DPM. */
      var surN = pv('startup_rate_dpm');
      if (S.memo.lastPull != null) S.memo.pk = Math.max(S.memo.pk == null ? -1e9 : S.memo.pk, surN);
      var fell = !spec.peak || S.memo.lastPull == null || (S.memo.pk != null && surN <= S.memo.pk - 0.005);
      if (!moving() && pv('power_pct') < spec.until_p && surN <= spec.rate_le && fell &&
          (S.memo.from == null || bank() >= S.memo.from + spec.k) &&
          t() - (S.memo.lastPull == null ? -1e9 : S.memo.lastPull) >= (spec.dwell || 0)) {
        S.memo.lastPull = t(); S.memo.pk = null; S.memo.from = bank(); nudge(spec.k, spec.speed || 'slow'); S.acts++; out[cur].pulls = (out[cur].pulls || 0) + 1;
      }
      return;
    }
    if (P === 'approach') {
      if (S.memo.move0 == null && moving()) { S.memo.move0 = t(); out[cur].move0_min = +((t() - T0) / 60).toFixed(2); }
      if (spec.sr_trip_max_min != null && out[cur].sr_trip_max_min == null) {   /* the step 9 note's own number, 1.5x */
        var n9 = ((st2.accs || []).map(function (e) { return e.more_note || e.note || ''; }).join(' ').match(/about (\d+(?:\.\d+)?) plant-minutes? after the rods start moving/) || [])[1];
        out[cur].sr_trip_max_min = n9 != null ? 1.5 * +n9 : 0;
      }
      /* `hold_to` (2026-09-27-develop-a, 10b): after the mark, WITHDRAW held at SLOW -- one step after another
       * -- until the TILE reads `hold_to`, then let go and read a plant-minute (`dwell`) later */
      if (spec.hold_to != null && spec.to == null && S.memo.go && !S.memo.rel && !moving() && bank() === S.memo.goal) {
        if (pv('startup_rate_dpm') >= spec.hold_to) { S.memo.rel = true; S.memo.lm = t(); out[cur].rel_bank = bank(); out[cur].rel_sur = +pv('startup_rate_dpm').toFixed(3); }
        else { S.memo.goal += 1; nudge(1, 'slow'); S.acts++; }
        return;
      }
      if (!S.memo.go) {
        S.memo.go = true; S.acts++;
        var pred = s.instructor.one_over_m && s.instructor.one_over_m.pred_steps;
        if (spec.clear_first) send({ action: 'plot_1m_clear' });   // the 1/M panel's Clear: 10a falls back to its 60 s stop
        S.memo.goal = spec.to != null ? spec.to : (pred != null ? pred - (spec.short || 0) : bank());
        nudge(S.memo.goal - bank(), spec.speed || 'slow'); S.memo.lm = t(); S.memo.lb = bank();
        out[cur].pred = pred; out[cur].goal = S.memo.goal;
      }
      if (spec.to != null) return;                       // a straight pull: nothing to read after it
      if (bank() !== S.memo.lb) { S.memo.lb = bank(); S.memo.lm = t(); }
      if (!moving() && bank() === S.memo.goal && t() - S.memo.lm >= (spec.dwell || 300)) {
        var r = pv('startup_rate_dpm'), tap = spec.tap || 1;
        out[cur].reads = (out[cur].reads || []).concat([[bank(), +r.toFixed(3)]]);
        if (r < spec.min_rate) { S.memo.goal += tap; nudge(tap, 'slow'); S.acts++; }
        else if (r > spec.max_rate) { S.memo.goal -= 1; nudge(-1, 'slow'); S.acts++; }
        S.memo.lm = t();
      }
      return;
    }
    /* `level` (2026-09-27-develop-a, 11b): once INTER RANGE reads 1.0e-8 A, INSERT `back` steps at MED, then
     * every `read_s` plant-seconds with the rods still: above +dead tap INSERT, below -dead tap WITHDRAW.
     * `to_pred` (2026-11-06-develop-a, OWNER 2026-11-05: insert to "the critical point indicated on the 1/m startup
     * plot"): INSERT to the prediction the CARD prints on the 11b row (`pred_1m`, the number its ask draws), plus
     * `pred_off` (a player who stops short of it, or past it); no prediction on the card -> the ask's fallback, `back`. */
    if (P === 'level') {
      if (!S.memo.go) {
        if (rows2[0] && rows2[0].met) {
          S.memo.go = true;   /* the card: wait for 11a's check-off, then INSERT */ S.acts++;
          var pr11 = rows2[1] && rows2[1].pred_1m, n11 = spec.back;
          if (spec.to_pred && typeof pr11 === 'number') { n11 = bank() - (pr11 + (spec.pred_off || 0)); out[cur].ins_to_pred = pr11; }
          out[cur].ins_n = n11; out[cur].ins_from = bank();
          if (n11 > 0) nudge(-n11, 'normal'); S.memo.lm = t(); out[cur].ins_at_ir = pv('ir_amps');
        }
        return;
      }
      if (bank() !== S.memo.lb) { S.memo.lb = bank(); S.memo.lm = t(); }
      if (!moving() && t() - S.memo.lm >= (spec.read_s || 120)) {
        var rl = pv('startup_rate_dpm');
        out[cur].reads = (out[cur].reads || []).concat([[bank(), +rl.toFixed(3)]]);
        if (rl > spec.dead) { nudge(-1, 'slow'); S.acts++; } else if (rl < -spec.dead) { nudge(1, 'slow'); S.acts++; }
        S.memo.lm = t();
      }
      return;
    }
    /* `tap_until` (12a): one step at SLOW, then read a plant-minute (`dwell`) after it lands; again until the
     * first row ticks */
    if (P === 'tap_until') {
      if (rows2[0] && rows2[0].met) return;
      /* the player READS the tile a plant-minute after the tap has landed and taps again only if it reads under
       * the row's target (a tap on the broadcast the rods-still clock completes would race the check-off) */
      if (!moving() && t() - (S.memo.lastTap == null ? -1e9 : S.memo.lastTap) >= (spec.dwell || 60) + 8.5) {
        var rt0 = pv('startup_rate_dpm');
        if (S.memo.lastTap != null) out[cur].reads = (out[cur].reads || []).concat([[bank(), +rt0.toFixed(3)]]);
        S.memo.lastTap = t();
        /* #824: `stop_at` is the player's own (wrong) stop reading -- 12a let go short of +0.15, at the first read of
         * +0.10 or more (MEASURED: lands +0.12 on bank 211/212, seeds 42/7); the route then leaves the rods alone */
        if (spec.stop_at != null && S.memo.taps0 != null && rt0 >= spec.stop_at) { if (!out[cur].stop) out[cur].stop = { at_min: +((t() - S.t0) / 60).toFixed(2), sur: +rt0.toFixed(3), bank: bank() }; return; }
        if (S.memo.taps0 == null || rt0 < ((st2.accs || [])[0] || {}).v) { S.memo.taps0 = true; nudge(1, 'slow'); S.acts++; out[cur].taps = (out[cur].taps || 0) + 1; }
      }
      return;
    }
    if (P === 'wait_tap') {
      if (spec.skip) return;
      if (pv('startup_rate_dpm') < spec.rate_below && pv('power_pct') < spec.power_below &&
          t() - (S.memo.lastTap || -1e9) >= (spec.dwell || 300)) {
        S.memo.lastTap = t(); nudge(1, 'slow'); S.acts++; out[cur].taps = (out[cur].taps || 0) + 1;
      }
      return;
    }
    /* "hold WITHDRAW / INSERT until AVG COOLANT TEMPERATURE is back in its band": the LITERAL
     * gauge-follower (layman pass 4). The step's own presses first (the LOAD), then the rods move
     * one step at a time while the tile reads more than `dead` degF off `tref` (the band value the
     * card names), in the directions `dir` allows, `pull` steps a press, `dwell` s between presses
     * (0 = held). It reads the INSTRUMENT channel, as the tile does, and so inherits its lag. */
    if (P === 'to_band') {
      /* #870: a stage that opens on a BORON CHEM wait row -- the player reads it and waits, rods and LOAD untouched, as the
       * card orders. (Without this the step's LOAD went in at entry and the rods chased the NEXT stage's temperature through
       * the wait: MEASURED, 25 steps in and 30 out on raise power 6, chain.) `ahead`: the player who loads without waiting. */
      var w0 = (st2.accs || [])[0];
      if (!spec.ahead && st2.accs_ordered && w0 && w0.p === 'boron_ppm' && !w0.cmd && !(c2.accs && c2.accs[0] && c2.accs[0].met)) {
        /* ...except the INSERT taps the row itself asks for, read off the card: "reads above N degF, tap INSERT K times" */
        /* #944 S-7 (HR10): the card has said "reads 569 °F or more, tap INSERT 5 times" since #870; the old pattern ("reads above")
         * matched nothing, so no route ever followed 6a's insert rule (MEASURED 0 / 2 / 4 sets typical / slow_climb / band_floor, all
         * from the stage's later band rows). Both phrasings, graded on the whole-degree tile the player reads. */
        /* develop-l: "whenever ΔREF reads above +1.5 °F, tap INSERT a few times" -- graded on the tile's one-decimal ΔREF, `dtaps` taps a set */
        var wd = /[Ww]henever ΔREF reads above \+(\d+(?:\.\d+)?) °F, tap INSERT/.exec(w0.ask || '');
        if (wd) {
          var wD = drefTile();
          if (wD != null && wD > +wd[1] && !moving() && t() - (S.memo.lastPull || -1e9) >= (spec.dwell || 60)) {
            var wn = spec.dtaps || paceTaps(w0.ask, wD, spec); out[cur].dset_max = Math.max(out[cur].dset_max || 0, wn);
            nudge(-wn, 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].inserted_n = (out[cur].inserted_n || 0) + wn;
            out[cur].wait_sets = (out[cur].wait_sets || 0) + 1;
          }
          return;
        }
        var wi = /reads (?:above )?(\d{3}) °F( or more)?, tap INSERT (\d+) times/.exec((w0.ask || '') + ' ' + (w0.note || ''));
        var wTile = pv('tavg_c') * 9 / 5 + 32, wHit = wi && (wi[2] ? Math.round(wTile) >= +wi[1] : wTile > +wi[1] + 0.5);
        if (wHit && !moving() && t() - (S.memo.lastPull || -1e9) >= 60) {
          nudge(-wi[3], 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].inserted_n = (out[cur].inserted_n || 0) + (+wi[3]);
          out[cur].wait_sets = (out[cur].wait_sets || 0) + 1;
        }
        /* #944 `wait_peak`: the whole-degree tile's peak while the boron wait is open, against the stage's own band top (its latched
         * temperature row's label, "between A and B °F"). 6a's taps are what hold it there; the why says so. */
        if (out[cur].wait_top === undefined) { var wtm = null; (st2.accs || []).some(function (e) { var m = e && e.latch && e.p === 'tavg_c' && /between \d{3} and (\d{3}) °F/.exec(e.label || ''); if (m) wtm = +m[1]; return !!m; }); out[cur].wait_top = wtm; }
        out[cur].wait_hi = Math.max(out[cur].wait_hi || 0, Math.round(wTile));
        return;
      }
      /* THE STEP'S OWN rod_nudge IS NOT THE PLAYER'S ACTION (2026-09-25, workbench-h). The live
       * checklist never issues `cmd`; on a to_band step the player's rods are the card's pulls
       * below. Sending the replay's `rod_nudge -40` too put 40 steps in at once on lower power 3
       * and, at bank ~250 (~0.6 degF/step), cooled the loop 18-19 degF/min: PRIMARY PRESSURE floors
       * 2067/1972/1915/1915 psia on the chain at the card's pace against 2001/1938/1936/1941 without it
       * (steps 3-6). A LOAD command (steps 4-6, raise power) is still the player's and is still sent. */
      /* #870 review: a stage taken in two LOAD moves -- the player presses the ROWS in order, not the step's own (final) LOAD */
      var r0 = (st2.accs || []).filter(function (e) { return e.cmd; })[0], staged = !!(r0 && r0.cmd && st2.cmd && cmdAction(r0.cmd) === cmdAction(st2.cmd) && JSON.stringify(r0.cmd) !== JSON.stringify(st2.cmd));
      /* ...and the same when the step's own command is a LATER row of an ordered step (raise power 4 since the 2026-12-23 split: LOAD 15 is row 3, after
       * the RATE and ΔREF rows). Sent at entry it moved LOAD at ΔREF -5.4 degF, the row before it stood down as overtaken. `ahead`: the player who jumps. */
      var rowTurn = !!(r0 && r0.cmd && st2.cmd && st2.accs_ordered && !spec.ahead && cmdAction(r0.cmd) === cmdAction(st2.cmd) && st2.accs.indexOf(r0) > 0);
      if (!(spec.no_cmd)) { if (!staged && !rowTurn && !(st2.cmd && cmdAction(st2.cmd) === 'rod_nudge')) issueStepCmd(st2, el2); pressRows(st2, c2, null, true); }
      /* #931 RAISE 9's COOL LANDING, READ OFF THE CARD: "Below A degF, set LOAD to L MW, withdraw at MED in K-step pulls a plant-minute
       * apart until it reads B degF, then set LOAD to M MW" (the pull size off the step it names). Judged at 100 MWe with the 5 plant-minutes the row asks for gone by. */
      /* #931 L-1, THE ROD STOP'S WAY OUT, READ OFF THE CARD (steps 8 and 9): "At CONTROL ROD POSITION 619 or more, lower the boron target
       * 20 ppm instead" (#944; was "reaches 619, set the boron target 20 ppm lower" in the note). Judged on the bank at or past the number
       * ("or more"; without it, when the next pull would pass it); then no pull for the wait the note names. */
      if (S.memo.lowB === undefined) { S.memo.lowB = null;
        var asIn = /as in step (\d+)/.exec((st2.accs || []).map(function (e) { return (e && e.note) || ''; }).join(' '));   // 9b: "warm to 586 degF as in step 8"
        (st2.accs || []).concat(asIn && proc.steps[+asIn[1] - 1] ? proc.steps[+asIn[1] - 1].accs || [] : []).forEach(function (e) {
          /* #944: the limit and the dose are in 8c's ask now, the wait in its note */
          var lm = /At CONTROL ROD POSITION (\d+)( or more)?, lower the boron target (\d+) ppm instead/.exec((e && e.ask) || ''), lw = /wait at 10× for (?:\d{3} °F|ΔREF \+\d+(?:\.\d+)? °F), up to (\d+) plant-minutes/.exec((e && e.note) || ''),
            sf = /The rods are at (\d+), near the top\. Lower the BORON number by (\d+) ppm, once\. Then wait up to (\d+) plant-minutes/.exec((e && e.note) || ''), ten = /ΔREF is below [^.]*\.\d °F\. Type \d+ in LOAD/.test((e && e.note) || '');   /* the short form: an action that shows once the rods read 619 */
          if (sf && ten ? !spec.no_low10 : sf && !spec.no_low) S.memo.lowB = { at: +sf[1], ormore: true, by: +sf[2], wait_s: 60 * sf[3] };   /* `ten`: step 10's own dose, on its own card (2026-12-24) */
          if (lm && lw && !spec.no_low) S.memo.lowB = { at: +lm[1], ormore: !!lm[2], by: +lm[3], wait_s: 60 * lw[1] }; }); }
      var cardPull = function (n) {
        var lb = S.memo.lowB;
        if (lb && S.memo.lowT != null && t() - S.memo.lowT < (spec.doses > (out[cur].lowered || []).length ? 60 : lb.wait_s)) return;   // the dilution is on its way: the card's wait
        if (lb && (lb.ormore ? bank() >= lb.at : bank() + n > lb.at)) {   /* `doses`: the player who doses N times a minute apart */
          S.memo.lowTo = Math.round(pv('boron_target_ppm')) - lb.by; S.memo.lowT = t(); S.acts++;
          (out[cur].lowered = out[cur].lowered || []).push({ to: S.memo.lowTo, at_min: +((t() - S.t0) / 60).toFixed(1), F: +(pv('tavg_c') * 9 / 5 + 32).toFixed(1) });
          send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: S.memo.lowTo }); return; }
        nudge(n, spec.speed || 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].withdrawn = (out[cur].withdrawn || 0) + n;
      };
      /* 8g: "Check CONTROL ROD POSITION reads N or below ... above N, tap INSERT until it does" */
      var rl = (st2.accs || []).filter(function (e, q) { return !(c2.accs && c2.accs[q] && c2.accs[q].met); })[0];
      if (rl && rl.p === 'control_bank_steps' && /above \d+(?:, tap INSERT until it (?:does|reads)|\. At \d+ MW, tap INSERT until)/.test(rl.ask || '') && bank() >= rl.v && !moving()) {
        nudge(-1, 'normal'); S.acts++; out[cur].inserted_n = (out[cur].inserted_n || 0) + 1; return; }
      /* THE ΔREF CARD (2026-12-14-develop-l, owner realism row 5): the rod rows give a band on the ROD CONTROL card's ΔREF readout
       * ("between −1.5 and +1.5 °F"), or a number to warm to ("until ΔREF reads +7.0 °F"), and the player taps to it. The typical
       * player is the LITERAL reader: rods move only while the live row is one that says tap, only past the band the card names,
       * on the tile's one-decimal reading, `dtaps` taps a set and `dwell` plant-s between sets ("a few times a plant-minute").
       * `dwide`: the reader who treats the band as wider than printed (an injection). `recipe`: the player who ignores ΔREF and
       * pulls a fixed `recipe` steps a plant-minute while OUTPUT climbs, as the old card read (an injection). */
      /* THE LETDOWN CUE, READ OFF THE CARD (2026-12-14-develop-l, late_pull): "If LETDOWN reads ISOLATED, press OPEN once [PRESSURIZER
       * LEVEL / the level] is above N %" in any note of the step -- the 17 % cut's isolate stands until the operator re-lines */
      if (S.memo.ltdn === undefined) { S.memo.ltdn = null; (st2.accs || []).forEach(function (e) {
        var lm = /LETDOWN reads ISOLATED(?:, press OPEN (?:once|as soon as) (?:PRESSURIZER LEVEL|the level) is| with PRESSURIZER LEVEL) above (\d+) %/.exec((e && e.note) || ''); if (lm) S.memo.ltdn = +lm[1]; }); }
      /* `ltdn_late` (#963 S-3, the layman's route): the cue is not read until `late_s` after the stage's latest LOAD press */
      if (!(spec.ltdn_late && (S.memo.ldT == null || t() - S.memo.ldT < spec.late_s)) && S.memo.ltdn != null && (s.control_state || {}).letdown_isolated === true && pv('pzr_level_pct') > S.memo.ltdn + 0.5 && t() - (S.memo.ltdnT || -1e9) >= 30) {
        S.memo.ltdnT = t(); S.acts++; out[cur].letdown_reopened = (out[cur].letdown_reopened || 0) + 1; send({ action: 'set_letdown', open: true }); return; }
      if (drefCard(st2)) {
        /* "below −1.5 and no longer falling" (raise 4, 2026-12-24): the player watches the readout and lets it turn: 0.5 °F above its lowest, or no new low for a plant-minute; afresh after each LOAD */
        var Dt = drefTile(), tk = cur + ':' + pv('load_target_mwe'), T2 = S.memo.turn; if (Dt != null && (!T2 || T2.k !== tk)) T2 = S.memo.turn = { k: tk, m: Dt, v: Dt, t: t(), at: t() };
        if (T2 && Dt != null) { T2.m += (Dt - T2.m) * (1 - Math.exp(-(t() - T2.at) / 10)); T2.at = t(); if (T2.m < T2.v - 0.1) { T2.v = T2.m; T2.t = t(); } if (T2.m >= T2.v + 0.5 || t() - T2.t >= 60) T2.up = true; }   // read over ten plant-seconds: the tile flickers by 0.3 °F
        /* `pre`: the mistake made once at the step's start (rods before LOAD, #870), then the card's own trim recovers it */
        if (spec.pre && !S.memo.preDone) { S.memo.preDone = true; spec.pre.forEach(function (c) { if (c.action === 'rod_nudge') nudge(c.steps, c.speed); else send(c); }); S.acts++; return; }
        if (spec.short_to && !S.memo.shortDone && pv('tavg_c') * 9 / 5 + 32 >= spec.short_to) { S.memo.shortDone = true; S.acts++; send({ action: 'set_load_target', mwe: 100 }); return; }
        if (S.memo.shortDone) return;
        var ld2 = (st2.accs || []).filter(function (e, q) { return e.cmd && S.memo['r' + q]; }).length;
        if (S.memo.ldN !== ld2) { S.memo.ldN = ld2; S.memo.ldT = t(); }
        if (spec.early && !S.memo.early && ld2 > 0 && !moving()) { S.memo.early = true; nudge(spec.early, 'normal'); S.acts++; return; }
        if (spec.late_s && t() - S.memo.ldT < spec.late_s) return;
        if (el2 < (spec.after_s || 0) || moving() || t() - (S.memo.lastPull || -1e9) < (spec.dwell || 60)) return;
        /* RAISE 9 ON THE ΔREF CARD, READ OFF ITS NOTE: "Above +B °F after that: tap INSERT K times each plant-minute until it reads +B °F.
         * Below −B °F: set LOAD to L MW, warm to ΔREF +W °F as in step 8, then set LOAD to M MW." -- the #931 cool landing, in ΔREF */
        if (spec.cool_text) {   /* raise 9's way out at the top of travel, read off its note; otherwise the row's own taps below */
          if (S.memo.dcool === undefined) { S.memo.dcool = null;
            (st2.accs || []).forEach(function (e) { var nt = (e && e.note) || '';
              var cm = /If ΔREF stays below [−-](\d+(?:\.\d+)?) °F with CONTROL ROD POSITION at (\d+) or more, set LOAD to (\d+) MW, warm to ΔREF \+(\d+(?:\.\d+)?) °F as in step (\d+), then set LOAD to (\d+) MW/.exec(nt);
              if (cm) S.memo.dcool = { below: -cm[1], top: +cm[2], lo: +cm[3], to: +cm[4], hi: +cm[6], ph: 0 };
              /* the short form: two actions, shown while the rods are at the top and while LOAD is under 100 */
              var c1 = /The rods are at (\d+) and ΔREF is below [−-](\d+(?:\.\d+)?) °F\. Type (\d+) in LOAD/.exec(nt), c2b = /Tap WITHDRAW once for each degree ΔREF is below \+\d+.*ΔREF has reached \+(\d+(?:\.\d+)?) °F\. Type (\d+) in LOAD/.exec(nt);
              if (c1 && c2b) S.memo.dcool = { below: -c1[2], top: +c1[1], lo: +c1[3], to: +c2b[1], hi: +c2b[2], ph: 0 }; }); }
          var dc = S.memo.dcool, Dc = drefTile();
          if (dc && Dc != null) {
            if (dc.ph === 1) {
              if (pv('mwe_output') > dc.lo + 0.5 || moving()) return;
              if (Dc >= (spec.cool_to_d != null ? spec.cool_to_d : dc.to)) { if (spec.cool_dwell_s && (S.memo.coolAt = S.memo.coolAt || t()) && t() - S.memo.coolAt < spec.cool_dwell_s) return;
                S.memo.coolAt = 0; dc.ph = 0; S.memo.backT = t(); S.acts++; send({ action: 'set_load_target', mwe: dc.hi }); return; }
              if (t() - (S.memo.lastPull || -1e9) >= 60) { var dca = (st2.accs || []).map(function (e) { return (e && e.ask) || ''; }).filter(function (a) { return /in one go|at most \d/.test(a); })[0] || 'a plant-minute apart'; cardPull(onceCap(dca, paceTaps(dca, dc.to - Dc, spec), spec)); }   /* #963: step 9's hold row carries the set rule */
              return;
            }
            /* "stays below": below for a plant-minute after the last pull, the bank at the top */
            if (Dc < dc.below && bank() >= dc.top && !moving() && t() - Math.max(S.t0, S.memo.backT || 0, S.memo.lastPull || 0) >= 60) {
              dc.ph = 1; S.acts++; out[cur].cool_from_D = Dc; send({ action: 'set_load_target', mwe: dc.lo }); return; }
          }
        }
        if (spec.recipe) {   /* the readout ignored: a fixed pull each plant-minute while OUTPUT is short of LOAD */
          if (pv('mwe_output') < pv('load_target_mwe') - 0.5) cardPull(spec.recipe);
          return;
        }
        /* the live row; on raise 9 (`cool_text`) the hold row is worked while 9a waits for power, as its card reads */
        var lq = -1; (c2.accs || []).some(function (r, q) { var e = st2.accs[q] || {}; if (r.met || e.cont) return false;
          if (spec.cool_text && !/ΔREF/.test(e.ask || '')) return false; lq = q; return true; });
        var le2 = (st2.accs || [])[lq], ask2 = (le2 && le2.ask) || '';
        if (!le2 || le2.cmd || !/ΔREF/.test(ask2) || !/tap (?:WITHDRAW|INSERT)/i.test(ask2) || /Leave the rods/.test(ask2)) return;   /* case-sensitive ON PURPOSE (#962): raise 4e's "Leave the rods alone" is a hands-off row; 4b's lowercase "leave the rods while BORON CHEM falls" still carries an INSERT rule the player works */
        var D2 = drefTile(); if (D2 == null) return;
        /* the card's own thresholds: "tap WITHDRAW when it reads below −A, INSERT above +A" (or only the WITHDRAW half while OUTPUT climbs) */
        var up2 = /until ΔREF reads \+(\d+(?:\.\d+)?) °F/.exec(ask2), bl2 = /below [−-](\d+(?:\.\d+)?)(?![\d.]*\. Wait)/.exec(ask2), ab2 = /above \+(\d+(?:\.\d+)?)/.exec(ask2), lo2, hi2;
        if (up2) { lo2 = +up2[1]; hi2 = 1e9; }
        else { if (!bl2 && !ab2) return; lo2 = bl2 ? -bl2[1] - (spec.dwide || 0) : -1e9; hi2 = ab2 ? +ab2[1] + (spec.dwide || 0) : 1e9; }
        /* the card's pace: one tap for each degree ΔREF is off its target (0 in a band, the number in "until ΔREF reads"), a set per
         * plant-minute -- MEASURED 0.4-0.75 degF a step at 50-95 %, so a degree a tap under-corrects and never overshoots on its own */
        /* the PACE off the card: "one tap per degree off" (proportional) or "tap K times"; "every N plant-minutes" (else one) */
        var fx2 = /tap (\d+) times/.exec(ask2), ev2 = /every (\d+) plant-minutes/.exec(ask2);
        if (ev2 && t() - (S.memo.lastPull || -1e9) < 60 * ev2[1]) return;
        var n2 = spec.dtaps || (fx2 ? +fx2[1] : 0) || paceTaps(ask2, D2 - (up2 ? lo2 : 0), spec); out[cur].dset_max = Math.max(out[cur].dset_max || 0, n2);
        if (D2 < lo2 && !up2 && !spec.no_turn && /no longer falling/.test(ask2) && T2 && !T2.up) { out[cur].turn_waits = (out[cur].turn_waits || 0) + 1; return; }
        if (D2 < lo2 && !up2 && /no longer falling/.test(ask2) && T2 && !T2.up) out[cur].fell_taps = (out[cur].fell_taps || 0) + n2;
        if (D2 < lo2) { n2 = onceCap(ask2, n2, spec); cardPull(n2); out[cur].dtaps_out = (out[cur].dtaps_out || 0) + n2; }
        else if (D2 > hi2) { nudge(-n2, 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].inserted_n = (out[cur].inserted_n || 0) + n2; }
        return;
      }
      if (spec.cool_text) {
        if (S.memo.cool === undefined) { S.memo.cool = null;
          (st2.accs || []).forEach(function (e) {
            var nt = (e && e.note) || '', cm = /Below (\d{3}) °F: set LOAD to (\d+) MW, warm to (\d{3}) °F as in step (\d+), then set LOAD to (\d+) MW/.exec(nt);
            if (cm) { var pm = /withdraw at MED in (\d+)-step pulls/.exec((proc.steps[+cm[4] - 1].accs || []).map(function (g) { return (g && g.ask) || ''; }).join(' '));
              S.memo.cool = { below: +cm[1], lo: +cm[2], to: +cm[3], pull: pm ? +pm[1] : 1, hi: +cm[5], ph: 0 }; }
            if (/tap INSERT \d+ times each plant-minute until it reads \d{3} °F/.test(nt)) S.memo.insEach = true; }); }
        var cl = S.memo.cool, cF = pv('tavg_c') * 9 / 5 + 32;
        if (cl && cl.ph === 0 && cF < cl.below - 0.5 && t() - Math.max(S.t0, S.memo.backT || 0) >= 300) { cl.ph = 1; S.acts++; out[cur].cool_from_F = cF; send({ action: 'set_load_target', mwe: cl.lo }); return; }
        if (cl && cl.ph === 1) {
          if (pv('mwe_output') > cl.lo + 0.5 || moving()) return;
          /* `cool_to` / `cool_dwell_s` (#873 critic round 2 M2): the player who calls this warm-up done short too, and sits at the
           * lower LOAD that long before setting it back */
          if (cF >= (spec.cool_to || cl.to) - 0.5) { if (spec.cool_dwell_s && (S.memo.coolAt = S.memo.coolAt || t()) && t() - S.memo.coolAt < spec.cool_dwell_s) return;
            S.memo.coolAt = 0; cl.ph = 0; S.memo.backT = t(); S.acts++; send({ action: 'set_load_target', mwe: cl.hi }); return; }
          if (t() - (S.memo.lastPull || -1e9) >= 60) cardPull(cl.pull);
          return;
        }
        if (t() - Math.max(S.t0, S.memo.backT || 0, S.memo.insEach && S.memo.insOn ? 0 : S.memo.lastPull || 0) < 300) return;
        if (!(S.memo.insOn = cF >= 583.5) && S.memo.insEach) return;   // 9b's "after that": no INSERT inside the 5 plant-minutes (critic L-2)
      }
      if (spec.tref_from_text && S.memo.tref == null) {   // pass 6: the floor of the band the card names, +1 degF
        var btx = (st2.accs || []).filter(function (e) { return !e.cont; }).map(function (e) { return (e.ask || '') + ' ' + (e.label || ''); }).join(' '), bm, blo = null, bre = /(\d{3}) (?:to|and) (\d{3}) °F/g;
        while ((bm = bre.exec(btx))) if (blo == null) blo = +bm[1];
        var bun = /(?:until it reads|is below) (\d{3}) °F/.exec(btx);   /* #944: 8c reads "is below 586 °F" */
          // #931: no band on the card, a number to pull to
        S.memo.tref = blo != null ? blo + 1 : bun ? +bun[1] : 556; out[cur].tref = S.memo.tref;
      }
      if (S.memo.tref != null) spec = Object.assign({}, spec, { tref: S.memo.tref });
      /* #870 review: a staged step's earlier temperature target is the live one until the last LOAD goes in: "reads below N degF" off
       * the next unmet row that says so */
      if (staged) {
        var ln = null; (st2.accs || []).some(function (e, q) { if (c2.accs && c2.accs[q] && c2.accs[q].met) return false;
          var xm = /(?:reads|is) below (\d{3}) °F/.exec(e.ask || '');   /* #944: raise 8c reads "is below 586 °F, withdraw" */ if (xm) { ln = +xm[1]; return true; } return false; });
        /* ...and no pull before the first rod row is live: the player is watching OUTPUT reach the first LOAD */
        var lv = (st2.accs || []).filter(function (e, q) { return !(c2.accs && c2.accs[q] && c2.accs[q].met); })[0];
        var lvI = lv ? (st2.accs || []).indexOf(lv) : 99, lvPull = /(?:reads|is) below \d{3} °F, withdraw at MED in (\d+)-step pulls/.exec((lv && lv.ask) || '');
        var lastLoad = (st2.accs || []).map(function (e, q) { return e.cmd ? q : -1; }).reduce(function (a, b) { return Math.max(a, b); }, -1);
        /* `early`: the player who pulls N steps once after the first LOAD press, before OUTPUT has followed (#870 review M-4) */
        if (spec.early && !S.memo.early && (st2.accs || []).some(function (e, q) { return e.cmd && S.memo['r' + q]; }) && !moving()) { S.memo.early = true; nudge(spec.early, 'normal'); S.acts++; return; }
        if (lvI <= lastLoad && !lvPull) return;
        if (lvPull && lvI <= lastLoad) spec = Object.assign({}, spec, { pull: +lvPull[1] });
        if (ln != null && ln < spec.tref) spec = Object.assign({}, spec, { tref: ln });
      }
      /* `late_s` (#870 review H-1): no pull until this long after the stage's latest LOAD press */
      var ld = (st2.accs || []).filter(function (e, q) { return e.cmd && S.memo['r' + q]; }).length;
      if (S.memo.ldN !== ld) { S.memo.ldN = ld; S.memo.ldT = t(); }
      if (spec.late_s && t() - S.memo.ldT < spec.late_s) return;
      var tf = pv('tavg_c') * 9 / 5 + 32, far = spec.near != null && Math.abs(tf - spec.tref) > spec.near;   // `near`: held straight through until within it
      /* the RISE AFTER RELEASE (layman pass 7, S-3): the tile at the last withdraw and its peak since */
      if (S.memo.relF != null && !moving()) { out[cur].rise_F = Math.max(out[cur].rise_F || 0, tf - S.memo.relF); out[cur].release_F = S.memo.relF; }
      /* `row_live`: the LITERAL reader -- no pull until the temperature row is the live one (OUTPUT already in) */
      if (spec.row_live) { var li = -1; (c2.accs || []).some(function (r, q) { if (!r.met) { li = q; return true; } return false; });
        var le = (st2.accs || [])[li]; if (!le || le.p !== 'tavg_c') return; }
      /* `short_to` (#873 critic round 2 M2): the player who calls the warm-up done at this reading and sets LOAD to 100 MW (8e) */
      if (spec.short_to && !S.memo.shortDone && tf >= spec.short_to) { S.memo.shortDone = true; S.acts++; send({ action: 'set_load_target', mwe: 100 }); return; }
      if (S.memo.shortDone) return;
      if (el2 < (spec.after_s || 0) || moving() || (!far && t() - (S.memo.lastPull || -1e9) < (spec.dwell || 0))) return;
      var pull = far ? 1 : (spec.pull || 1);
      if (spec.dir !== 'insert' && tf < spec.tref - (spec.dead != null ? spec.dead : 1)) {
        cardPull(pull); S.memo.relF = tf; out[cur].rise_F = 0;
      } else if (spec.dir !== 'withdraw' && tf > spec.tref + (spec.dead_hi != null ? spec.dead_hi : (spec.dead != null ? spec.dead : 1))) {
        nudge(-pull, spec.speed || 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].inserted_n = (out[cur].inserted_n || 0) + pull;
      }
      return;
    }
    /* "Lower X `step` at a time from `from` to `to`, waiting between steps until Y stops falling":
     * the literal stair (layman pass 4, cooldown 4). After each entry the player reads the
     * WHOLE-DEGREE tile every `read_s` plant-seconds and takes the next step when two reads agree
     * (or after `wait_s` if given: a fixed wait). Setpoint in the card's psi, sent in MPa. */
    if (P === 'stair') {
      pressRows(st2, c2, true);
      if (!(c2.accs && c2.accs[0] && c2.accs[0].met)) return;              // AUTO first
      var rt = pv('tavg_rate_c_per_hr');
      if (rt != null && isFinite(rt) && S.memo.k) out[cur].peak_cool_F_hr = Math.min(out[cur].peak_cool_F_hr || 0, Math.round(rt * 9 / 5));
      var tfl = Math.round(pv('tavg_c') * 9 / 5 + 32);
      if (S.memo.k == null) { S.memo.k = 0; S.memo.sp = spec.from; S.memo.pk = []; }
      /* `bands` (2026-09-25 re-pace): [{above, step, wait_s}], the first whose `above` is under the
       * setpoint now sets the next step's size and the wait before it; else `step` / `wait_s`. */
      var bd = (spec.bands || []).filter(function (b) { return S.memo.sp > b.above; })[0] || spec;
      var ri = (s.instruments || {}).tavg_rate;
      if (S.memo.k > 0 && ri != null && isFinite(ri)) { var pk = S.memo.pk[S.memo.k - 1]; if (ri * 9 / 5 < pk[1]) pk[1] = Math.round(ri * 9 / 5); }
      var nextSp = Math.max(spec.to, S.memo.sp - bd.step);
      if (S.memo.k > 0 && S.memo.sp <= spec.to) return;   // at the bottom
      var due = (S.memo.k === 0 || (bd.wait_s != null ? t() - S.memo.at >= bd.wait_s
        : (t() - S.memo.lr >= (spec.read_s || 300) && (S.memo.lastRead === tfl || (S.memo.lr0 = S.memo.lastRead, S.memo.lastRead = tfl, S.memo.lr = t(), false)))));
      if (S.memo.k === 0 || due) {
        send({ action: 'set_steam_dump_setpoint', mpa: nextSp / 145.0377 }); S.acts++;
        S.memo.k++; S.memo.at = t(); S.memo.lr = t(); S.memo.lastRead = tfl; S.memo.sp = nextSp;
        S.memo.pk.push([nextSp, 0]); out[cur].stair_pk = S.memo.pk;
        out[cur].entries = S.memo.k;
      }
      return;
    }
    /* `load_stair{from,to,step,wait_s}` (layman pass 7, S-5): LOAD typed down in `step` MWe
     * entries, `wait_s` plant-seconds apart, as a card that walks the load rather than steps it
     * reads; the step's other rows are pressed as they go live. */
    if (P === 'load_stair') {
      if (S.memo.lk == null) { S.memo.lk = 0; S.memo.lsp = spec.from; S.memo.lat = -1e9;
        if (spec.rate != null) { send({ action: 'set_load_rate', mwe_per_min: spec.rate }); S.acts++; } }   /* `rate` (#959): RATE typed before the first LOAD entry */
      if (S.memo.lsp > spec.to && t() - S.memo.lat >= spec.wait_s) {
        S.memo.lsp = Math.max(spec.to, S.memo.lsp - spec.step); S.memo.lat = t(); S.memo.lk++; S.acts++;
        send({ action: 'set_load_target', mwe: S.memo.lsp }); out[cur].entries = S.memo.lk;
      }
      if (S.memo.lsp <= spec.to) pressRows(st2, c2, null, true);
      /* `ins_above`: rods in, `pull` steps `dwell` s apart, whenever the tile reads above it.
       * `trim_after_s` (#825 slow-cut route): no inserts while the cuts go on; the trim starts that many plant-s after the last cut. */
      var lastCut = S.memo.lsp <= spec.to;
      if (lastCut && spec.last) spec = Object.assign({}, spec, spec.last);   /* `last`: what changes once the last cut is in */
      var trimOk = spec.trim_after_s == null || (S.memo.lsp <= spec.to && t() - S.memo.lat >= spec.trim_after_s);
      /* `walk{pull,dwell,above}` (#959): while the LOAD reference is still walking to the value last typed, at RATE, `pull` steps every `dwell` s
       * while the whole-degree tile reads `above` or more (any reading when absent) -- the rods following the turbine in step, not after the heat arrives */
      var walking = spec.walk && pv('load_target_mwe') > S.memo.lsp + 0.05;   /* the reference still walking to the last value typed */
      if (walking) {
        if (!moving() && t() - (S.memo.lastPull || -1e9) >= (spec.walk.dwell || 60) && (spec.walk.above == null || Math.round(pv('tavg_c') * 9 / 5 + 32) >= spec.walk.above)) {
          nudge(-spec.walk.pull, 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].inserted_n = (out[cur].inserted_n || 0) + spec.walk.pull; out[cur].walk_n = (out[cur].walk_n || 0) + spec.walk.pull;
        }
        return;
      }
      if (trimOk && spec.ins_above != null && !moving() && (spec.ins_raw ? pv('tavg_c') * 9 / 5 + 32 > spec.ins_above : Math.round(pv('tavg_c') * 9 / 5 + 32) >= spec.ins_above) && t() - (S.memo.lastPull || -1e9) >= (spec.dwell || 60)) {
        nudge(-(spec.pull || 3), 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].inserted_n = (out[cur].inserted_n || 0) + (spec.pull || 3);
      }
      /* `wd_rate` (step 5's last check, 2026-12-11): once the trim row has ticked, WITHDRAW that many times each plant-minute the
       * COOLDOWN RATE readout reads -30 degF/hr or lower, or the whole-degree Tavg tile reads under 547 */
      if (spec.wd_rate && rows2[2] && rows2[2].met) {
        var tw = Math.round(pv('tavg_c') * 9 / 5 + 32), rw = Math.round(((s.instruments || {}).tavg_rate || 0) * 9 / 5);
        if (S.memo.wdT == null) S.memo.wdT = t();
        else if (t() - S.memo.wdT >= 60 && !moving()) {
          if (rw <= (spec.wd_rlo != null ? spec.wd_rlo : -30) || tw < (spec.wd_floor || 547)) { nudge(spec.wd_rate, 'normal'); S.acts++; out[cur].withdrawn = (out[cur].withdrawn || 0) + spec.wd_rate; }
          S.memo.wdT = t();
        }
        return;
      }
      /* `wd_below` (#879): the final step's recovery, 3 taps of WITHDRAW a plant-minute apart while the tile reads under it */
      if (trimOk && spec.wd_below != null && !moving() && Math.round(pv('tavg_c') * 9 / 5 + 32) < spec.wd_below && t() - (S.memo.lastPull || -1e9) >= 60) {
        nudge(3, 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].withdrawn = (out[cur].withdrawn || 0) + 3;
      }
      return;
    }
    /* `cond_pull` (pass 6, raise-power 10 read literally): pull `pull` steps whenever the tile
     * reads under the number the row's ask gives ("below N degF"), or -- when it says only "below
     * its band" -- under the floor of the band the PREVIOUS step's text named; `dwell` s apart. */
    if (P === 'cond_pull') {
      if (S.memo.thr == null) {
        var ask0 = ((st2.accs || [])[0] || {}).ask || '', m1 = /below (\d{3}) °F/.exec(ask0);
        if (m1) S.memo.thr = +m1[1];
        else {
          var prev = proc.steps[cur - 1] || {}, ptx = (prev.accs || []).map(function (e) { return e.ask || ''; }).join(' '), mm, lo = null, re = /(\d{3}) (?:to|and) (\d{3}) °F/g;
          while ((mm = re.exec(ptx))) lo = +mm[1];
          S.memo.thr = lo != null ? lo : -1e9;
        }
        out[cur].thr_F = S.memo.thr;
      }
      var tf2 = pv('tavg_c') * 9 / 5 + 32;
      if (!moving() && tf2 < S.memo.thr && t() - (S.memo.lastPull || -1e9) >= (spec.dwell || 300)) {
        nudge(spec.pull || 5, 'normal'); S.acts++; S.memo.lastPull = t(); out[cur].withdrawn = (out[cur].withdrawn || 0) + (spec.pull || 5);
      }
      return;
    }
    if (P === 'hold_below') {
      if (pv('power_pct') >= spec.p && !moving()) { nudge(-2, 'normal'); S.acts++; out[cur].inserted = true; }
      return;
    }
    if (P === 'hold_until') {                          // hold WITHDRAW until a reading passes p
      if (!S.memo.rel && pv('power_pct') >= spec.p) { S.memo.rel = true; out[cur].released_at = bank(); }
      if (!S.memo.rel && !moving()) { nudge(1, spec.speed || 'slow'); S.acts++; }
      return;
    }
    /* `when` (layman pass 5, 2026-09-25): the step's `base` policy, plus one-shot presses the card
     * makes CONDITIONAL on a reading -- "if COOLDOWN RATE runs over 100 degF/hr, lower HX SPLIT",
     * "if SUBCOOLING MARGIN falls below 20 degF, shut the spray". Each trigger fires once. */
    if (P === 'when') {
      policy(spec.base_spec || { policy: spec.base || 'default' }, st2, c2, rows2, el2);
      steerRate(spec.steer, st2, c2, rows2);
      if (spec.poll_wall_s) {   // pass 6: the player looks every poll_wall_s of WALL, i.e. x the speed the card has set
        if (t() - (S.memo.lastPoll || -1e9) < spec.poll_wall_s * (speedNow || 1)) return;
        S.memo.lastPoll = t();
      }
      (spec.on || []).forEach(function (w, i) {
        if (S.memo['w' + i]) return;
        if (w.run_once && WD.ran[w.run_once]) return;   // `run_once` (id): this slip is made once per RUN -- the replay after Back to step N does it right
        /* `if_text`: the trigger exists only if the CARD says it (a recovery line the old card did not
         * carry); `after_s`: the player notices no sooner than this far into the step (#807 review item 4) */
        if (w.after_s != null && t() - S.t0 < w.after_s) return;
        /* `after_row` (#965): the trigger waits for that row (1-based) of the step to be MET, then `after_row_s` more
         * plant-seconds; `if_row_unmet`: fires only while that row (1-based) still reads unmet -- the player acts on
         * what the card shows, so a row the card has ticked is not pressed again */
        if (w.after_row != null) {
          if (!(c2.accs && c2.accs[w.after_row - 1] && c2.accs[w.after_row - 1].met)) return;
          if (S.memo['ar' + i] == null) S.memo['ar' + i] = t();
          if (t() - S.memo['ar' + i] < (w.after_row_s || 0)) return;
        }
        if (w.if_row_unmet != null && c2.accs && c2.accs[w.if_row_unmet - 1] && c2.accs[w.if_row_unmet - 1].met) return;
        /* `if_row_met` (#973): the press belongs to the row after this one (1-based) -- the player waits for its tick */
        if (w.if_row_met != null && !(c2.accs && c2.accs[w.if_row_met - 1] && c2.accs[w.if_row_met - 1].met)) return;
        /* `if_notice` (#965 sweep): the player acts on the card's STRAND NOTICE -- the trigger exists only while one is lit */
        if (w.if_notice && !c2.strand_notice) return;
        /* `if_watch` (WATCHDOG_SPEC): the player acts on the watchdog's message -- the trigger exists only while that watch's notice is up broken */
        if (w.if_watch && !(c2.watch_notice && c2.watch_notice.id === w.if_watch && c2.watch_notice.state === 'broken')) return;
        /* `after_fired`: only once trigger N (0-based) of this list has fired -- the second half of a two-press recovery */
        if (w.after_fired != null && !S.memo['w' + w.after_fired]) return;
        if (w.if_text && !w.if_text.test([st2.text, st2.note || ''].concat((st2.accs || []).map(function (e) { return (e.ask || '') + ' ' + (e.note || ''); })).concat((st2.do || []).filter(function (d, k) { return !c2.awaiting_ack && RD.CklShort.off(st2, k, c2.do_met, c2.when_on); }).map(function (d) { return d.t; })).join(' '))) return;   /* a `fix` action counts only while the card draws it */
        if (w.from_text && S.memo['v' + i] === undefined) {
          var wtx = [st2.text, st2.note || ''].concat((st2.accs || []).map(function (e) { return (e.ask || '') + ' ' + (e.note || ''); })).join(' '), wm = w.from_text.exec(wtx);
          S.memo['v' + i] = wm ? (w.psi ? (+wm[1]) / 145.0377 : (+wm[1]) * 5 / 9) : null; out[cur]['trig' + i + (w.psi ? '_psi' : '_F')] = wm ? +wm[1] : null;   /* `psi` (#973): the card's threshold is a pressure */
        }
        if (w.from_text) { if (S.memo['v' + i] == null) return; w = Object.assign({}, w, { v: S.memo['v' + i] }); }
        if (w.from_row != null) w = Object.assign({}, w, { v: st2.accs[w.from_row - 1].v });   /* `from_row` (#878): the threshold is that row's own (1-based), so the route follows the card */
        var v = w.ins ? (s.instruments || {})[w.p] : pv(w.p);   // `ins`: the TILE's instrument, what the player reads
        var vOk = v != null && isFinite(v) && (w.op === '<' ? v < w.v : v > w.v);
        /* `then_s` (#965 round 2): the player acts this many plant-seconds after the reading FIRST came true (a late
         * response to the cue); the reading need not still hold when the press comes */
        if (w.then_s != null) {
          if (vOk && S.memo['c' + i] == null) S.memo['c' + i] = t();
          vOk = S.memo['c' + i] != null && t() - S.memo['c' + i] >= w.then_s;
        }
        if (vOk) {
          var wc = w.cmd === 'board_feed_man' ? { action: 'set_feed_pump_speed', pct: (s.control_state || {}).feed_pump_speed_pct || 100 } : w.cmd;   /* the MAN key's own press (pwr_board_wiring) */
          S.memo['w' + i] = true; S.acts++; if (w.run_once) WD.ran[w.run_once] = true; press(wc);
          (out[cur].fired = out[cur].fired || []).push(cmdAction(wc) + '@' + f(t() - S.t0, 0) + 's');
        }
      });
      return;
    }
    if (P === 'nudge') {
      if (!S.memo.go) { S.memo.go = true; S.acts++; nudge(spec.steps, spec.speed); }
      return;
    }
    if (P === 'block_when') {
      /* `blocks` (2026-12-14, #30): one step, several blocks taken IN ORDER, each pressed once the one before it reads
       * BLOCKED; `later_delay_s` holds every block after the first that long past the first one's BLOCKED (the
       * late_second_block mistake). A single {trip_id, param} is the one-block form. */
      var bl = spec.blocks || [{ trip_id: spec.trip_id, param: spec.param }];
      for (var bi = 0; bi < bl.length; bi++) {
        if (pv(bl[bi].param) > 0) { if (bi === 0 && S.memo.b0 == null) S.memo.b0 = t(); continue; }
        if (bi > 0 && spec.later_delay_s && t() - (S.memo.b0 == null ? t() : S.memo.b0) < spec.later_delay_s) return;
        if (pv('power_pct') > spec.p && t() - (S.memo.lp || -1e9) >= 5) {
          S.memo.lp = t(); S.acts++; send({ action: 'set_trip_block', trip_id: bl[bi].trip_id, blocked: true });
          out[cur].presses = (out[cur].presses || 0) + 1;
        }
        return;
      }
      return;
    }
    /* HOLD FULL POWER's rules (#932), read off the leg's own text so the text is its own injection: the step's boron target,
     * step 1's taps, then INSERT / WITHDRAW. `value` a wrong target, `wd` a wrong pull, `norods` a player who leaves them alone. */
    if (P === 'hold') {
      /* the open step's own text, never another step's: read over the whole leg, a step that lost its rule still found it in the next (2026-12-24) */
      var hAsk = function (x) { return (x.accs || []).map(function (e) { return e.ask || ''; }).join(' '); };
      var hAll = hAsk(st2), hM1 = /reads (\d{3}) to (\d{3}) °F/.exec(hAsk(st2)), hTile = Math.round((s.instruments || {}).tavg * 9 / 5 + 32);
      var hIn = /above (\d{3}) °F, press MED, then hold INSERT for (\d+) steps/.exec(hAll);
      var hOut = /below (\d{3}) °F, tap WITHDRAW (\d+) times/.exec(hAll);
      var hTgt = (st2.accs || []).filter(function (e) { return e.cmd && e.cmd.channel_id === 'boron_conc'; })[0];
      out[cur].tile_lo = Math.min(out[cur].tile_lo == null ? 999 : out[cur].tile_lo, hTile); out[cur].tile_hi = Math.max(out[cur].tile_hi || 0, hTile);
      if (hTgt && !S.memo.go) { S.memo.go = true; S.acts++;
        var hBy = /(?:boron target|BORON box|BORON number) by (\d+) ppm/.exec(hTgt.ask); if (hBy) send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: spec.value || Math.round(pv('boron_target_ppm') - hBy[1]) }); }
      var hWait = cur === 0 ? 60 : 5 * Math.max(60, speedNow);
      if (moving() || spec.norods || t() - (S.memo.look == null ? -1e9 : S.memo.look) < hWait) return;
      S.memo.look = t();
      var hN = 0;
      if (cur === 0) hN = hM1 && hTile > +hM1[2] ? -3 : hM1 && hTile < +hM1[1] ? 2 : 0;
      else if (hIn && hTile > +hIn[1]) hN = -hIn[2];
      else if (hOut && hTile < +hOut[1]) hN = Math.max(0, Math.min(spec.wd || +hOut[2], 617 - bank()));
      var hX = /below (\d{3}) °F and the rods are near the top\. Lower the BORON number by (\d+) ppm/.exec((st2.accs || []).map(function (e) { return e.note || ''; }).join(' '));
      if (hX && hTile < +hX[1] && bank() >= 610 && pv('boron_status_hold') > 0) { send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.round(pv('boron_target_ppm') - hX[2]) }); S.acts++; }
      if (hN) { nudge(hN, 'normal'); S.acts++; out[cur][hN < 0 ? 'ins_n' : 'wd_n'] = (out[cur][hN < 0 ? 'ins_n' : 'wd_n'] || 0) + 1; }
      return;
    }
    throw new Error('unknown policy ' + P);
  }
}

if (flag('job')) {
  var jp = flag('job').split(':'), t0w = Date.now(), res;
  try { res = jp[0] === 'chain' ? runChain(jp[2], jp[1]) : runJob(jp[0], jp[1], jp[2]); } catch (e) { res = { leg: jp[0], route: jp[1], result: { kind: 'error', why: String(e && e.stack || e).slice(0, 400) }, steps: [], flags: [] }; }
  res.wall_s = (Date.now() - t0w) / 1000; res.mut = jp[2] || null;
  /* exit in the write's callback (#870): a pipe flushes asynchronously, and a bare process.exit cut the full
   * chain's result (the whole six-leg cycle completing, ~70 KB more than a strand) mid-JSON -> "error" */
  process.stdout.write('\nJOBRESULT ' + JSON.stringify(res) + '\n', function () { process.exit(0); });
  return;   // NEVER fall through: below is the PARENT, and a child that reaches it launches 8 more (fork bomb, load 1000, 2026-12-09)
}

/* ================================ THE PARENT: THE GATE ================================== */
var LEG_F = flag('leg'), ROUTE_F = flag('route');
var FILTERED = !!(LEG_F || ROUTE_F);
if (LEG_F && LEG_F !== 'chain' && !ROUTES[LEG_F]) {   /* a misspelt leg ran zero jobs and printed an empty FILTERED summary */
  console.error('run_walkthrough_routes: unknown --leg ' + LEG_F + '; legs: ' + Object.keys(ROUTES).concat('chain').join(', '));
  process.exit(2);
}
/* ---- THE PARTITION (CI shard timeout, 2026-09-27, CI run 36319512542) --------------------
 * SPLIT IN THREE: shard 1's 30-min STEP budget timed out with only 4 of 42 runners done, this
 * file still running. Its BASELINES `secs` hint (1100) was 1.8x low against a measured 1950 s
 * solo at the old default (JOBS=4) / 1198 s at JOBS=8 -- a single runner is longer than the
 * shard budget at either concurrency, so no shard rebalance fixes it. On the
 * run_pwr2_engine_b.js precedent (#637): every leg/route/mutation JOB still runs, in exactly
 * one part, and PART_B/PART_C are checked against the derived GROUPS list so a typo or a stale
 * name throws rather than silently dropping a job from every part's count.
 *
 * MEASURED 2026-09-27, --jobs=8, solo job wall-seconds (this file's own --job=<key> children):
 * pwr_startup 30 jobs (21 routes + 9 mutations) 3309 s; pwr_cooldown 6 routes 2131 s; its own
 * 5 mutations ~1230 s; chain 5 jobs (base + 4 mutations) ~1500-1700 s; pwr_raise_power 8 jobs
 * (7 routes + 1 mutation) 493 s; pwr_lower_power 4 routes 221 s; pwr_heatup 5 routes 213 s;
 * pwr_shutdown 5 routes 36 s. pwr_cooldown alone (4081 s biggest single leg) does not fit any
 * one ~3600 s (450 s @ 8-way) bin, so it is the one leg SPLIT across two parts, at the
 * routes/mutations seam (each half keeps its own fixture together): PART A (default, unlisted)
 * = pwr_startup alone; PART B = pwr_cooldown's ROUTES + the four small legs; PART C =
 * pwr_cooldown's MUTATIONS + chain. A new leg lands in GROUPS automatically
 * (Object.keys(ROUTES)); a new mistake or mutation on an EXISTING leg lands in that leg's part
 * by default -- only pwr_cooldown's own mutations are pulled into their own group below.
 * MEASURED STANDALONE (this file's own default, now 8-way, uncontended): A 246 s (114 checks),
 * B 300 s (118 checks), C 417 s (53 checks) -- all under the ~450 s target; sum 114+118+53 =
 * 285, matching the unsplit file's 285 passed / 0 failed / 285 checks exactly. */
var GROUPS = Object.keys(ROUTES).concat(['pwr_cooldown_muts', 'pwr_raise_power_muts', 'raise_chains', 'chain']);
var PART_B = ['pwr_cooldown', 'pwr_raise_power', 'pwr_hold_power', 'pwr_lower_power', 'pwr_heatup', 'pwr_shutdown'];
var PART_C = ['chain'];
/* PART D (2026-12-23, CI run 51422223339: part C 2053 s, alone over the 1890 s line): the cooldown's MUTATIONS, out of C. It was the
 * TMI-2 walkthrough's until 2026-12-22. Whole jobs only: C + D = the old C's checks. */
var PART_D = ['pwr_cooldown_muts'];
/* PART E (CI run 49558371823, 2026-12-15): part B hit 2691 s on CI and shard 1 timed out at 45 min. pwr_cooldown's
 * ROUTES and the hold/lower/heatup/shutdown legs left B for E; B keeps pwr_raise_power alone. MEASURED locally,
 * job-seconds by leg: raise_power 686, hold_power 442, lower_power 86, heatup 59, cooldown routes 71, shutdown 0. */
var PART_E = ['pwr_cooldown', 'pwr_lower_power', 'pwr_shutdown'];
/* PART F (CI run 49982904617, 2026-12-17): #952 added two plant-hours-long pwr_heatup routes (heaters_early rides to the PRT
 * disc at ~143 plant-min; heaters_on_entry completes the leg at ~396 plant-min) and part E went 1186 s -> 2167 s on CI, one
 * runner above run_ci_shards' 0.7 x 45-min budget on its own. pwr_heatup leaves E for F. */
/* pwr_hold_power joined F (2026-12-19, CI run 50515480606: part E 1915 s on CI, alone over run_ci_shards' 1890 s line).
 * MEASURED locally, 4 legs concurrent, wall s: hold_power 86, cooldown 34, lower_power 21, shutdown 1 -- hold_power is ~60 % of E. */
var PART_F = ['pwr_heatup'];
/* PARTS G and H (2026-12-20, run_ci_shards after CI run 50647229384: part F 2358.9 s CI and part B 2015.5 s, each alone over the 1890 s
 * line). pwr_hold_power leaves F for H; pwr_raise_power's MUTATIONS leave B for G (the cooldown routes/mutations seam again, each half
 * keeps its own fixture). Whole jobs only, no check added or removed: F + H = the old F's 145, B + G = the old B's 172. */
var PART_G = ['pwr_raise_power_muts'];
var PART_H = ['pwr_hold_power'];
/* PART I (#878, 2026-12-22): the two standalone at-power control legs, their routes and mutations. */
var PART_I = ['pwr_pressure_control', 'pwr_sg_level'];
/* PART J (2026-12-23, critic round 2): the raise-power rides on the startup's plant and their injections, split off part G: G was 306 s wall
 * locally before `pause_7` joined it. Whole jobs only. */
var PART_J = ['raise_chains'];
PART_B = PART_B.filter(function (g) { return PART_E.indexOf(g) < 0 && PART_F.indexOf(g) < 0 && PART_H.indexOf(g) < 0; });
PART_B.concat(PART_C, PART_D, PART_E, PART_F, PART_G, PART_H, PART_I, PART_J).forEach(function (g) {
  if (GROUPS.indexOf(g) < 0)
    throw new Error('run_walkthrough_routes: PART_B/PART_C/PART_D names group ' + g +
      ', which is not in GROUPS (' + GROUPS.join(' ') + ')');
  if ((PART_B.indexOf(g) >= 0) + (PART_C.indexOf(g) >= 0) + (PART_D.indexOf(g) >= 0) + (PART_E.indexOf(g) >= 0) + (PART_F.indexOf(g) >= 0) + (PART_G.indexOf(g) >= 0) + (PART_H.indexOf(g) >= 0) + (PART_I.indexOf(g) >= 0) + (PART_J.indexOf(g) >= 0) > 1)
    throw new Error('run_walkthrough_routes: group ' + g + ' is claimed by more than one of parts B, C, D, E, F, G, H, I, J');
});
function partOf(g) { return PART_B.indexOf(g) >= 0 ? 1 : PART_C.indexOf(g) >= 0 ? 2 : PART_D.indexOf(g) >= 0 ? 3 : PART_E.indexOf(g) >= 0 ? 4 : PART_F.indexOf(g) >= 0 ? 5 : PART_G.indexOf(g) >= 0 ? 6 : PART_H.indexOf(g) >= 0 ? 7 : PART_I.indexOf(g) >= 0 ? 8 : PART_J.indexOf(g) >= 0 ? 9 : 0; }
/* a job KEY is 'leg:route' or 'leg:route:mutId' ('chain:chain[:mutId]' for the chained plant).
 * Only pwr_cooldown splits routes from mutations; every other leg's mutations stay with its
 * routes (its own group), which is why the length check below is scoped to that one leg. */
function groupOf(j) {
  if (/^chain:(reader|pause)/.test(j)) return 'raise_chains';
  if (j.indexOf('chain:down') === 0) return 'pwr_cooldown';   // 16 s, and part C is the full one: with the cooldown's own routes (part E)
  if (j.indexOf('chain:') === 0) return 'chain';
  var leg = j.split(':')[0];
  if (leg === 'pwr_raise_power' && j.split(':').length > 2) return 'pwr_raise_power_muts';
  return (leg === 'pwr_cooldown' && j.split(':').length > 2) ? 'pwr_cooldown_muts' : leg;
}
var PART = globalThis.__WR_PART || 0;
var ALL = ARGV.indexOf('--all') >= 0;
var JOBS = Math.max(1, +(flag('jobs') || process.env.RD_FORK_JOBS || 8));   // 4 -> 8 (2026-09-27): measured at the new default, see THE PARTITION above. RD_FORK_JOBS (2026-12-16, lane/civar): run_all's cap, this part's lane share of the machine -- 2 on CI's 4 cores, where 8 children beside two other runners slowed them 2-5x
var B = '\x1b[1m', G = '\x1b[32m', R = '\x1b[31m', Y = '\x1b[33m', D = '\x1b[2m', X = '\x1b[0m';
var jobs = [];
Object.keys(ROUTES).forEach(function (leg) {
  if (LEG_F && LEG_F !== leg) return;
  ['typical'].concat(ROUTES[leg].base_route ? [ROUTES[leg].base_route] : []).concat(ROUTES[leg].mistakes.map(function (m) { return m.id; })).forEach(function (r) {
    if (ROUTE_F && ROUTE_F !== r && !(ROUTE_F === 'mistakes' && r !== 'typical')) return;
    jobs.push(leg + ':' + r);
  });
});
if ((!LEG_F || LEG_F === 'chain') && (!ROUTE_F || ROUTE_F === 'chain')) jobs.push('chain:chain');
if ((!LEG_F || LEG_F === 'chain') && (!ROUTE_F || /^hold/.test(ROUTE_F))) jobs.push('chain:hold', 'chain:hold_late');
if ((!LEG_F || LEG_F === 'chain') && (!ROUTE_F || READ_CHAINS.indexOf(ROUTE_F) >= 0)) READ_CHAINS.forEach(function (c) { if (!ROUTE_F || ROUTE_F === c) jobs.push('chain:' + c); });
if ((!LEG_F || LEG_F === 'chain') && (!ROUTE_F || ROUTE_F === 'climb')) jobs.push('chain:climb');
if ((!LEG_F || LEG_F === 'chain') && (!ROUTE_F || ROUTE_F === 'down')) jobs.push('chain:down');
if (!ROUTE_F && ARGV.indexOf('--no-mutations') < 0)
  MUTATIONS.filter(function (m) { return !LEG_F || LEG_F === (m.chain ? 'chain' : (m.leg || 'pwr_startup')); })
    .forEach(function (m) { jobs.push(m.chain ? 'chain:' + (m.chain === true ? 'chain' : m.chain) + ':' + m.id : (m.leg || 'pwr_startup') + ':' + m.route + ':' + m.id); });
/* --leg=/--route= and --all both mean "run what I named, ignore the split" (the --grp=
 * override's own reasoning in run_pwr2_engine.js): a hand-filtered dev run scoped further by
 * which part happens to own it would silently run fewer jobs than the filter promised. */
if (!ALL && !FILTERED) jobs = jobs.filter(function (j) { return partOf(groupOf(j)) === PART; });
/* TRACKED REDS — a known red on an unported leg, recorded rather than fixed here (the port
 * agents own the content). Key: 'leg:route:check'. Each carries its measured numbers in
 * BASELINES' note; this map only keeps the tally honest about which reds are expected. */
var TRACKED = {
  // RESOLVED 2026-09-26 (exp/807int merge of workbench 38b8049a): 'chain:pwr_heatup#2:flash' --
  // workbench-e's seed-42 flicker of heatup 16's SOURCE RANGE `steady` row (1.2 % over 600 s) on the
  // SECOND lap. That row no longer exists: #807 item 5 re-graded 16 to 90 s at 8 % plus 16c rods 0 and
  // 16d BORON STATUS HOLD. On the merged tree the chain carries no heatup#2 flash (gate seed 42, full run).
  // RESOLVED 2026-09-24 (rp_start): 'pwr_startup:typical:complete' — step 9 passed on ONE read of
  // 0.069 DPM at bank 208 while the rate was still falling (to 0.024) and step 10 stranded at 90
  // min. Step 9 now carries a hidden STARTUP RATE `steady` row (5 % over 240 s): the typical route
  // taps on to 210 (read 0.084) and completes, 113.0 plant-min; mutation `no_settle_9` re-opens it.
  // measured 2026-09-24, both need the OWNER'S text, not a grading fix:
  // RESOLVED 2026-09-25 (layman pass 4): 'pwr_raise_power:overpull_60:invariant' — with stages 5-8 following the gauge
  // ("Above: insert") the 60-step first pull recovers: complete, 27.2 plant-min, bank 358.
  // RESOLVED 2026-09-24 (workbench-i): step 12's flash (steady hysteresis), raise-power 2's entry
  // tick (entry_met: a confirm step), the raise-power Tavg un-ticks (honest band re-grading, PASS_S)
};

var nPass = 0, nFail = 0, nTracked = 0, wall0 = Date.now();
/* THE 1/M BAND, as a pure function (#884 critic round 1 M-2): floor(real crossing) - 3 <= prediction <= first critical bank + 3.
 * Pulled out of `verdicts` so its floor -- the clause with no live card-mutation proof since startup8_deep_insert retired -- is proven
 * by the synthetic self-test below (part A) without a plant ride. Semantics unchanged from the inline form. */
/* A step whose note says the tile stays "under about N °F" and whose tile went over N (pulled out 2026-12-14 for the self-test,
 * when lower_no_inserts_2 retired as a bifurcation). */
/* #963: THE SET, READ OFF THE CARD -- "one tap per degree off, up to N in one go, then wait a plant-minute". "in one go" says a set's
 * taps go together; N caps the set. `literal_pace`: the reader who meets "a plant-minute apart" with no "in one go" and taps ONCE a
 * plant-minute (layman 2026-12-19: SG LO-LO trip in step 4 on the old card). `dcap` / WR_DCAP override the card's cap. */
function paceTaps(ask, off, spec) {
  var cm = /(?:up to (\d+) in one go|at most (\d+))/.exec(ask || ''); if (cm) cm[1] = cm[1] || cm[2];
  if (spec.literal_pace && !cm) return 1;
  return Math.min(spec.dcap || +process.env.WR_DCAP || (cm ? +cm[1] : 99), Math.max(1, Math.round(Math.abs(off) * (spec.dgain || +process.env.WR_DGAIN || 1))));
}
/* `named_alarms`: see the comment at its typical-route call. A function since 2026-12-23 (lane/raise4), so raise power's reading player is graded on it too. */
/* A SHORT STEP (`do`, RD.CklShort): the typical player's numbers come off the FACE of the card -- LOAD, RATE, the temperature to insert at and the
 * taps -- never off the route table and never off text behind More. A face without them throws, so the route cannot pass on a card that lost one. */
function faceSpec(st, spec) {
  var S = globalThis.RD.CklShort, pol = spec.policy || 'default';
  if (!S.is(st)) return spec;
  if (!Object.prototype.hasOwnProperty.call(FACE, pol)) throw new Error('route policy "' + pol + '" has no branch in FACE (faceSpec): the short step "' + st.text + '" cannot be checked against its route');
  var all = S.face(st, true) + ' ' + st.do.map(function (d) { return d.t_1m || ''; }).concat((st.more_if || []).map(function (m) { return m.say; })).join(' '), tick = (st.accs || []).map(function (e) { return e.tick || ''; }).join(' '),
    more = [st.aim, st.more_note || st.note, st.why].concat((st.accs || []).map(function (e) { return e.more_note || e.note; })).filter(Boolean).join(' ');
  var no = function (why) { throw new Error('route policy "' + pol + '": the face of "' + st.text + '" ' + why); };
  if (FACE[pol] && !FACE[pol].test(all)) no('does not say ' + FACE[pol] + ', which this policy plays');
  /* a sentence the route reads that is only behind More */
  READS.concat(specRes(spec)).forEach(function (re) { if (re.test(more) && !re.test(all + ' ' + tick)) no('does not say ' + re + '; only the text behind More does'); });
  specTexts(spec).forEach(function (w) { if (w && w.from_text && !w.from_text.test(all)) no('does not say ' + w.from_text + ', where the route takes its number'); });
  if (pol !== 'load_stair') {
    var tp = /tap (?:INSERT|WITHDRAW) (\d+) times/.exec(all);
    if (tp && pol !== 'to_band' && spec.taps !== +tp[1]) no('says ' + tp[1] + ' taps and this policy does not read taps: put `taps: ' + tp[1] + '` in the route step that plays them, after checking that it does');
    return spec;
  }
  var f = S.face(st), need = function (re) { var m = re.exec(f); if (!m) throw new Error('the face of "' + st.text + '" does not say ' + re); return m; };
  var ld = +need(/Type (\d+) in LOAD/)[1], ins = need(/reads (\d{3}) °F or more, tap INSERT (\d+) times/), rt = /(?:Type (\d+) in RATE|Leave RATE at (\d+))/.exec(f);
  need(/If AVG COOLANT TEMPERATURE reads \d{3} °F or more, tap INSERT \d+ times/); need(/[Ww]ait a plant-minute/);
  var o = Object.assign({}, spec, { to: ld, step: spec.from - ld, ins_above: +ins[1], pull: +ins[2], dwell: 60 });
  if (rt) o.rate = +(rt[1] || rt[2]); else delete o.rate;
  /* the face and the measured route must agree: a tap count typed wrong on the card would otherwise only be played, and can pass */
  var said = [['LOAD', ld, spec.to], ['INSERT at', +ins[1], spec.ins_above], ['INSERT taps', +ins[2], spec.pull], ['WITHDRAW taps', spec.last ? +need(/tap WITHDRAW (\d+) times/)[1] : 0, spec.last ? spec.last.wd_rate : 0]];
  said.forEach(function (q) { if (q[1] !== q[2]) throw new Error('the face of "' + st.text + '" says ' + q[0] + ' ' + q[1] + ', the measured route uses ' + q[2]); });
  if (spec.last) { var wd = need(/tap WITHDRAW (\d+) times/); o.last = Object.assign({}, spec.last, { pull: +ins[2], wd_rate: +wd[1] }); }
  return o;
}
/* the regexes a route step carries itself (`from_text`, `if_text`, `re`), at any depth */
function specTexts(o, d) { if (!o || typeof o !== 'object' || o instanceof RegExp || d > 4) return []; return (o.from_text ? [o] : []).concat([].concat.apply([], Object.keys(o).map(function (k) { return specTexts(o[k], (d || 0) + 1); }))); }
function specRes(o, d) { if (o instanceof RegExp) return [o]; if (!o || typeof o !== 'object' || d > 4) return []; return [].concat.apply([], Object.keys(o).map(function (k) { return specRes(o[k], (d || 0) + 1); })); }
/* the alarm line of a short step names a kind ("low pressurizer pressure"); is this alarm of a kind it names */
function alarmKind(label) {
  if (/ \/ /.test(label)) return label.toLowerCase();   // two names in one ("Turbine Trip / Low Steam Demand"): said whole
  if (/ Very Low$/i.test(label)) return 'very low ' + label.replace(/ Very Low$/i, '').toLowerCase();   // "very low pressurizer pressure", which a line about "low pressurizer pressure" does not name
  var dir = /\b(High|Above Program)\b/i.test(label) ? 'high ' : /\bLow\b/i.test(label) ? 'low ' : '';
  return (dir + label.replace(/\b(High|Low|Above Program)\b/gi, '').replace(/\s+/g, ' ').trim()).toLowerCase();   // no direction word: the label's own words
}
/* "low and very low pressurizer pressure" names both; "very low pressurizer pressure" alone does not name the low one */
function faceAlarm(line, label) {
  var t = String(line || '').toLowerCase().replace(/\blow and very low ([^,.]+?)(?= and |,|\.|$)/g, 'low $1, very low $1'), k = alarmKind(label), i = -1;
  while ((i = t.indexOf(k, i + 1)) >= 0) if (!/very $/.test(t.slice(0, i))) return true;
  return false;
}
/* the line may promise ("Expect an alarm for ...") or allow ("... are normal here", "You may see ...") */
function alarmHedged(line) { return !line || /\b(may|can|might)\b|\bnormal here\b/i.test(line); }
function alarmKinds(line, alarms) {
  var by = {}; alarms.forEach(function (a) { var lb = String(a.label_learning || '').split(' — ')[0].replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (lb.length > 3 && faceAlarm(line, lb)) (by[alarmKind(lb)] = by[alarmKind(lb)] || []).push(a.id); });
  return Object.keys(by).map(function (k) { return { kind: k, ids: by[k] }; });
}
function namedAlarms(r) {
  var nmS = (r.steps || []).filter(function (st) { return st.named; }), nmBad = [], nmCaut = 0;
  nmS.forEach(function (st) {
    var rw = st.raised_wc || [], ra = (st.raised || []).map(function (a) { return a.split('@')[0]; });
    if (!st.named_hedged) (st.named_req || st.named).forEach(function (id) { if (ra.indexOf(id) < 0 && (st.standing || []).indexOf(id) < 0) nmBad.push('step ' + st.n + ' names ' + id + ', never lit in the step'); });
    (st.named_kinds || []).forEach(function (q) { if (!q.ids.some(function (id) { return ra.indexOf(id) >= 0 || (st.standing || []).indexOf(id) >= 0; })) nmBad.push('step ' + st.n + ' promises an alarm for ' + q.kind + ', never lit in the step'); });
    rw.forEach(function (id) { if (st.named.indexOf(id) < 0) nmBad.push('step ' + st.n + ' raises ' + id + ', not named'); });
    if (!st.named_hedged) (st.standing_wc || []).forEach(function (id) { if (st.named.indexOf(id) < 0) nmBad.push('step ' + st.n + ' opens with ' + id + ' lit, not named'); });
  });
  /* NEWLY-LIT CAUTIONS ARE NAMED TOO (2026-12-21, layman: heat-up 9's Accumulators Still Lined Up lit unnamed on a step with no
   * "expected" note, and the gate above only graded warning/critical on steps that had one). On the OPERATING legs every caution a
   * step newly lights on the typical route must be named in that step's "expected" note (a hedged "can light" note is enough);
   * a step with no expected note does not pass by silence -- its caution is unnamed. Lit-since cautions (standing at entry) are
   * not graded: the step that lit them named them. An incident leg would be excluded: there the alarms are the
   * lesson and the card reads them out beat by beat. Typical routes only: a mistake route's caution is the slip's own
   * consequence (measured at build: see BASELINES' note). INJECTION heatup_9_caution_unnamed (was heatup_10_caution_unnamed until 2026-12-21-develop-e). */
  if (CAUT_LEGS[r.leg.replace(/#\d+$/, '')]) (r.steps || []).forEach(function (st) {
    (st.raised_caut || []).forEach(function (id) { nmCaut++;
      if ((st.named || []).indexOf(id) < 0) nmBad.push('step ' + st.n + ' newly lights caution ' + id + ' at +' + (st.caut_at || {})[id] + ' s, ' + (st.named ? 'not named' : 'no "expected" note names it')); });
  });
  return nmS.length || nmCaut ? { ok: nmBad.length === 0,
    name: 'every alarm a step note names as expected is lit during that step (standing or raised), and the step raises (or, for a "lit since" note, opens with) no warning or critical it does not name, and on an operating leg newly lights no caution it does not name',
    note: nmBad.length ? nmBad.join('; ') : nmS.map(function (st) { return 'step ' + st.n + ' ' + st.named.join(','); }).join(' | ') + (nmCaut ? ' | cautions graded ' + nmCaut : '') } : null;
}
function stepPeakOver(st) { return st.peak_max != null && st.thi != null && st.thi > st.peak_max; }
function plotBandOk(pp, critL, critX) {
  var lo = critX != null ? Math.floor(critX) - 3 : (critL != null ? critL - 3 : null);
  return pp != null && critL != null && lo != null && pp >= lo && pp <= critL + 3;
}
function ck(name, cond, note, key) {
  var ok = !!cond;
  if (ok) nPass++; else { nFail++; if (key && TRACKED[key]) nTracked++; }
  console.log((ok ? G + '  PASS' : R + '  FAIL') + X + '  ' + name + (!ok && key && TRACKED[key] ? Y + ' [TRACKED: ' + TRACKED[key] + ']' + X : '') + (note ? D + '  — ' + note + X : ''));
}
/* ui/app.js `cklRouteField`, the same rule: a `route_alt` entry whose every named step was checked off
 * 'overtaken' on THIS run replaces the authored field (#670). The `est` check reads the wait estimate
 * through it, so a route-true estimate is graded on the route it is written for (review of 8db64bb4). */
function routeField(obj, by, f) {
  var alts = obj && obj.route_alt;
  if (alts && by) for (var i = 0; i < alts.length; i++) {
    var a = alts[i];
    if (a[f] !== undefined && a.overtaken && a.overtaken.length &&
        a.overtaken.every(function (n) { return by[n - 1] === 'overtaken'; })) return a[f];
    /* '__alt_wait_est': true when a route_alt carrying `wait_est_s` applies (the value may equal the base) */
    if (f === '__alt_wait_est' && a.wait_est_s !== undefined && a.overtaken && a.overtaken.length &&
        a.overtaken.every(function (n) { return by[n - 1] === 'overtaken'; })) return true;
  }
  return obj && f !== '__alt_wait_est' ? obj[f] : undefined;
}
function f(x, d) { return x == null || !isFinite(x) ? '-' : (+x).toFixed(d == null ? 1 : d); }
function rd(r) {
  if (!r) return '';
  return 'power ' + f(r.power_pct, 2) + ' %, Tavg ' + f(r.tavg_F) + ' °F, pressure ' + f(r.pressure_psia, 0) +
    ' psia, ' + f(r.mwe) + ' MWe' + (r.bank != null ? ', bank ' + r.bank : '') + (r.sur_dpm != null ? ', SUR ' + f(r.sur_dpm, 3) : '') +
    (r.sr_cps != null ? ', SR ' + f(r.sr_cps, 0) + ' cps' : '') + (r.boron != null ? ', boron ' + f(r.boron, 0) + ' ppm' : '');
}

/* A BREAK IS PROVEN ON THE FIRST SEED THAT SHOWS IT (2026-12-23, rc32 CI run 51458348844): a ride is chaotic enough that GitHub's processor takes
 * another path from the same seed, and three injections aimed at one seed on the Mac stayed blind there (135 of 138, part J). An injection that is
 * not red on its own seed is ridden again on the next of these; it fails only when none of them reddens it. No extra ride when the first one works. */
var TRY_SEEDS = [42, 7, 123, 5, 14, 1, 11, 99];
function mutRed(r) {
  var m = MUTATIONS.filter(function (x) { return x.id === r.mut; })[0]; if (!m) return true;
  var rr = r.leg === 'chain' ? ((r.chain || []).filter(function (x) { return x.leg === (m.check || m.leg); })[0] || null) : r;
  var v = rr ? verdicts(rr)[m.expect] : { ok: false };
  return !!v && !v.ok;
}
var results = [], running = 0, next = 0;
function launch() {
  while (running < JOBS && next < jobs.length) {
    (function (ent) {
      var job = ent.job || ent, seed = ent.seed, tried = ent.tried || [];
      running++;
      var p = cp.spawn(process.execPath, [__filename, '--job=' + job], { env: seed ? Object.assign({}, process.env, { WR_SEED: String(seed) }) : process.env });
      var buf = '';
      p.stdout.on('data', function (d) { buf += d; });
      p.stderr.on('data', function (d) { buf += d; });
      p.on('close', function () {
        var m = /JOBRESULT (.*)/.exec(buf), r;
        try { r = JSON.parse(m[1]); } catch (e) { r = { leg: job.split(':')[0], route: job.split(':')[1], result: { kind: 'error', why: buf.slice(-400) }, steps: [], flags: [] }; }
        running--;
        /* A further seed counts only when the UNBROKEN ride is green on it: on seed 99 an unrelated alarm reddened the check with nothing broken
         * (measured with an injection emptied on purpose). So a red on a further seed is followed by that seed's control ride. */
        var ctl = ent.control, own = (MUTATIONS.filter(function (x) { return x.id === (ctl ? ctl.mut : r.mut); })[0] || {}).seed || 42, again = null;
        if (ctl) { var asMut = Object.assign({}, r, { mut: ctl.mut }); tried = ctl.tried;
          if (r.result.kind !== 'error' && !mutRed(asMut)) results.push(ctl); else again = ctl; }
        else if (r.mut && r.result.kind !== 'error' && !process.env.WR_SEED) {
          r.tried = tried = tried.concat(seed || own); r.job = job;
          if (!mutRed(r)) again = r;
          else if (seed) jobs.push({ job: job.slice(0, job.lastIndexOf(':')), seed: seed, tried: tried, control: r });
          else results.push(r);
        } else results.push(r);
        if (again) { var more = TRY_SEEDS.filter(function (x) { return tried.indexOf(x) < 0; })[0];
          if (more) jobs.push({ job: again.job, seed: more, tried: tried });
          else { again.blind = true; results.push(again); } }
        console.log(D + '  … ' + job + (seed ? ' seed ' + seed : '') + (ctl ? ' (unbroken)' : '') + ' ' + r.result.kind + ' (' + f(r.wall_s, 0) + ' s wall)' + (r.result.kind === 'error' ? ' — ' + String(r.result.why).slice(-300) : '') + X);
        if (next < jobs.length) launch(); else if (running === 0) report();
      });
    })(jobs[next++]);
  }
}
var PART_LABEL = ALL ? 'the UNSPLIT whole (--all)' : FILTERED ? 'a FILTERED subset (--leg/--route, ignores the split)'
  : 'part ' + ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'][PART];
console.log(B + '\nWALKTHROUGH ROUTES — each leg on a typical-player route and on scripted mistakes (live runtime)' + X);
console.log(D + '  ' + PART_LABEL + ' — ' + jobs.length + ' runs, ' + JOBS + ' at a time' + X);
if (!jobs.length) { console.log('no jobs match'); process.exit(1); }
launch();

function verdicts(r) {
  var res = r.result, fl = function (kind) { return (r.flags || []).filter(function (x) { return x.kind === kind; }); };
  var v = {};
    /* THE WAIT LINE'S NUMBER IS A MEASUREMENT (TMI-2 layman pass 3, V-1, 2026-10-15): it printed the replay's
     * `hold` (step 8: 65 against 9.0). A step's authored `wait_est_s` must land within 30 % of itself (60 s floor;
     * 50 % let step 8 pass counted from entry, 13.5 against 9.0) of the route's own time, from step entry or, with `wait_est_from: 'cmd'`, from its command. Typical route: every
     * estimate; any other route: the estimates a `route_alt` resolved for it (review of 8db64bb4). */
    var estSteps = (r.steps || []).filter(function (st) { return st.est_s != null && (r.typical || st.est_alt); });
    var estOff = estSteps.filter(function (st) {
      if (st.est_s == null || st.t_done_min == null) return false;
      var from = st.est_from === 'cmd' ? st.t_cmd_min : st.t0_min;
      if (from == null) return true;
      st.est_act_s = (st.t_done_min - from) * 60;
      return Math.abs(st.est_act_s - st.est_s) > Math.max(0.3 * st.est_s, 60);
    });
    if (r.typical || estSteps.length) v.est = { ok: estOff.length === 0, name: 'every authored wait estimate (wait_est_s) matches the route it is written for',
      note: estOff.length ? estOff.map(function (st) { return 'step ' + st.n + ' took ' + (st.est_act_s == null ? 'no command' : f(st.est_act_s / 60) + ' plant-min') + ' against an estimate of ' + f(st.est_s / 60); }).join('; ')
        : estSteps.filter(function (st) { return st.est_act_s != null; }).map(function (st) { return 'step ' + st.n + ' ' + f(st.est_act_s / 60) + '/' + f(st.est_s / 60); }).join(', ') || 'no estimates on this leg' };
  /* THE LIMIT THE CARD PROMISES, ON THE SOURCE'S BASIS (#882, audit #835 F-835-05), on EVERY route, typical and mistake:
   * true Tavg never falls more than `rate_hour_max_F` inside any trailing hour (`hourTrack` above). The tile margin
   * (`rate_max_F_hr`, the 600 s readout) is the owner's 2026-09-25 pacing ruling; this is the limit itself. */
  var RH = ROUTES[r.leg.replace(/#2$/, '')] && ROUTES[r.leg.replace(/#2$/, '')].rate_hour_max_F;
  /* #880: NO SG SAFETY VALVE AND NO PORV LIFTS on a leg that names `no_lift` -- every route, typical, mistake and chained,
   * unless the mistake declares `lift_ok` (its premise is the lift). Injection `shutdown_old_order` reddens it. */
  var NL = ROUTES[r.leg.replace(/#2$/, '')] && ROUTES[r.leg.replace(/#2$/, '')].no_lift;
  var misL = ((ROUTES[r.leg] || {}).mistakes || []).filter(function (m) { return m.id === r.route; })[0];
  if (NL && r.lifts && !(misL && misL.lift_ok)) v.no_lift = { ok: r.lifts.length === 0,
    name: 'no SG safety valve and no PORV lifts anywhere on the route (#880)',
    note: r.lifts.length ? r.lifts.map(function (x) { return (x.k === 'porv_open' ? 'PORV' : 'SG safety') + ' lifted in step ' + x.step + ' at ' + f(x.min) + ' plant-min'; }).join('; ') : 'none' };
  if (RH && r.hour) v.rate_hour = { ok: r.hour.fall_F <= RH,
    name: 'true Tavg never falls more than ' + RH + ' degF in any one hour (WTSM 19 App. 19-1; hourly basis, NUREG-1431 B 3.4.3)',
    note: 'worst hour ' + f(r.hour.fall_F) + ' degF (step ' + r.hour.fall_step + ', ' + f(r.hour.fall_min) + ' plant-min), margin ' + f(RH - r.hour.fall_F) + ' degF' +
          ' | worst rise ' + f(r.hour.rise_F) + ' degF | tile peak ' + (function () { var w = null;
            (r.steps || []).forEach(function (st) { if (st.ratelo != null && st.n >= (ROUTES[r.leg.replace(/#2$/, '')].rate_from_step || 1) && (w == null || st.ratelo < w.v)) w = { v: st.ratelo, n: st.n, d: st.dur_min }; });
            return w ? f(w.v) + ' degF/hr at step ' + w.n + ' (' + f(w.d) + ' plant-min)' : '-'; })() };
  if (r.typical) {
    v.complete = { ok: res.kind === 'complete', name: 'the typical route completes (no strand, no trip)',
      note: res.kind + (res.step ? ' at step ' + res.step : '') + (res.why ? ': ' + res.why : '') + ' | ' + f(res.t_min) + ' plant-min | ' + rd(res.end) };
    var over = (r.steps || []).filter(function (st) { return st.stated_max_min != null && !(st.dur_min <= st.stated_max_min); });
    v.stated = { ok: over.length === 0, name: 'every step with a stated time finishes inside it (the card number, on the player route)',
      note: over.length ? over.map(function (st) { return 'step ' + st.n + ' ' + f(st.dur_min) + ' plant-min against a stated ' + st.stated_max_min; }).join('; ') : 'none over' };
    /* THE CARD'S OWN ROUTE STAYS UNDER THE RATE LIMIT (OWNER RULING, 2026-09-25, selected "Re-pace
     * to stay under"): a leg with `rate_max_F_hr` fails if any step RAISES the rate alarm, or its
     * COOLDOWN RATE tile channel runs past the margin anywhere in the leg. */
    var lim = ROUTES[r.leg] && ROUTES[r.leg].rate_max_F_hr;
    if (lim) rateVerdict();
    var OR = ROUTES[r.leg] && ROUTES[r.leg].own_row;
    if (OR) {
      var so = (r.steps || []).filter(function (st) { return st.n === OR.step; })[0];
      var tk = so && so.ticks && so.ticks[OR.row - 1], imp = !!(so && ((so.implied && so.implied[OR.row - 1]) || (so.overtaken && so.overtaken[OR.row - 1])));
      var pre = so && so.own_pre, early = !!(OR.clear_at && (!pre || pre.met));
      var lateEx = !!(r.late_chain && tk && imp && !early);   /* #873: relieved on the late-climb chain is the card's right answer (see runChain) */
      v.own_row = { ok: (!!tk && !imp && !early) || lateEx, name: 'step ' + OR.step + ' row ' + OR.row + ' ticks on its own grading, not by its implied_by or overtaken relief',
        note: lateEx ? 'EXEMPT on the late-climb chain: RELIEVED at ' + tk[0] + ' plant-min (the rods arrive near the top)' : !so ? 'step never reached' : early ? 'ALREADY TRUE at the press that should cause it (reading ' + (pre ? f(pre.v) : '?') + ')' : !tk ? 'row never ticked' : (imp ? 'RELIEVED (implied/overtaken) at ' : 'own tick at ') + tk[0] + ' plant-min into the step (reading ' + tk[1] + ')' };
    }
    /* A RAPID WATCH BEAT HOLDS THE CLOCK ONCE CONTINUE LIGHTS (TMI-2 layman pass 4, S-1): a step authoring
     * `pause_on_met` must stop the plant the tick it is met, so the next beat's event cannot play out under
     * its card (measured in the browser before the fix: step 2 lit 60 wall-s at 1x ran 47 plant-s and step 4
     * opened already met). Here the player notices Continue after ACK_S plant-s; held, the clock moves 0.
     * INJECTION (2026-10-15): the `pause_on_met` block in InstructorLayer._stepChecklist deleted -> red, 3 s. */
    var pom = (r.steps || []).filter(function (st) { return st.pom; });
    if (pom.length) v.pom = { ok: pom.every(function (st) { return st.lit_adv_s <= 1; }),
      name: 'every pause_on_met step holds the clock while its Continue is lit (at most 1 plant-s)',
      note: pom.map(function (st) { return 'step ' + st.n + ' ' + f(st.lit_adv_s) + ' s'; }).join(', ') };
    var fe = fl('first_entry'), fex = (ROUTES[r.leg.replace(/#2$/, '')] || {}).first_step_confirm;
    v.first = { ok: fe.length === 0 && (!!fex || r.first_struct !== false), name: 'the first step carries a command and is not complete on entry: Continue waits for the player\'s first action (#823)',
      note: (!fex && r.first_struct === false ? 'step 1 carries no command (no step cmd, no cmd row); ' : '') + (fe.length ? 'step 1 lit at +' + f(fe[0].at_s) + ' s with nothing pressed' : ((ROUTES[r.leg.replace(/#2$/, '')] || {}).first_step_confirm ? 'exempt: ' + ROUTES[r.leg.replace(/#2$/, '')].first_step_confirm : 'none')) };
    /* A NOTE'S "EXPECTED ALARMS" ARE A MEASUREMENT (2026-12-17, layman #952 S-1; see `named` at step entry). Two halves on the
     * typical route: every alarm the note names is lit during that step (standing at entry or raised in it), and every warning or critical the step raises is
     * named. Only steps whose note names an alarm and says "expected" are graded; a hedged note only on the second half. INJECTION heatup_8e_stale_alarms. */
    var nmV = namedAlarms(r); if (nmV) v.named_alarms = nmV;
    /* A STEP WITH NO "EXPECTED" NOTE RAISES NO WARNING OR CRITICAL EITHER (2026-12-21-develop-g). `named_alarms` above grades a raised
     * warning/critical only on a step whose note names an alarm as expected (51 of the 67 operating-leg steps carry none), so a
     * no-note step could light one unnamed and the gate stayed silent. On the OPERATING legs (CAUT_LEGS, the same set as the caution
     * half) every warning or critical a no-note step newly raises on the typical route is red. A SEPARATE check, not folded into
     * `named_alarms`, so a tracked red here (heat-up step 1's 2-s Reactor Coolant Pump Trip, see BASELINES) cannot blind that
     * check's injections. MEASURED at build, typical seed 42 + chains seeds 42/7/4242: heat-up 1 rcp_trip (+5 s, cleared +7 s, a
     * board defect: the held RCPs SECURED tile re-classified critical during its dropout hold; FIXED 2026-12-21 lane/grade,
     * control_kernel alarmHeldClass, now 0 raised) and shutdown 1 reactor_trip + turbine_trip (+30 s, the scram; Ginna UFSAR ch10 ML20339A040, turbine
     * solenoid trip "1. Reactor trip (from trip breakers)": named in the note). INJECTION shutdown_1_trip_unnamed. */
    if (CAUT_LEGS[r.leg.replace(/#\d+$/, '')]) { var wcBad = [], wcN = 0;
      (r.steps || []).forEach(function (st) { if (st.named && st.named.length) return; wcN++;   /* a short step's `named` is empty when its face names no alarm */
        (st.raised_wc || []).forEach(function (id) { wcBad.push('step ' + st.n + ' raises ' + id + ' at +' + (st.wc_at || {})[id] + ' s, no "expected" note names it'); }); });
      v.named_wc = { ok: wcBad.length === 0, name: 'on an operating leg, a step with no "expected" note raises no warning or critical',
        note: wcBad.length ? wcBad.join('; ') : wcN + ' no-note steps graded, none raised' }; }
    /* THE WATCHDOG RAISES NOTHING ON THE TYPICAL ROUTE (WATCHDOG_SPEC §9, the false-positive guard, same as the 0-strand guard): no watch_notice
     * on any broadcast, and no watchdog clock drop. INJECTION: the heater_auto watch's `v` raised to 1 (a lamp that can never read above 1) -> red. */
    if ((r.watch || {}).has) v.no_watch = { ok: !((r.watch || {}).ids || []).length && !((r.watch || {}).drops || []).length && !Object.keys((r.watch || {}).broke || {}).length,
      name: 'the watchdog raises no watch and drops no clock on the typical route (false-positive guard)',
      note: ((r.watch || {}).ids || []).length ? 'RAISED ' + r.watch.ids.join(',') : 'none raised; closest approach while armed: ' + (Object.keys((r.watch || {}).close || {}).map(function (id) { var c0 = r.watch.close[id]; return id + ' read ' + f(c0.v, 2) + ' vs ' + c0.thr; }).join('; ') || 'nothing armed') };
    var h = fl('hollow');
    v.hollow = { ok: h.length === 0, name: 'no step checks off on entry before the player acts (hollow)',
      note: h.length ? h.map(function (x) { return 'step ' + x.step + ' lit at +' + f(x.at_s) + ' s'; }).join('; ') : 'none' };
  } else {
    /* WR_CAUT_DIAG (a measurement knob, never the gate): the caution half of `named_alarms` on a mistake route, to count what a
     * wider rule would red */
    if (process.env.WR_CAUT_DIAG && CAUT_LEGS[r.leg.replace(/#\d+$/, '')]) { var cdB = [];
      (r.steps || []).forEach(function (st) { (st.raised_caut || []).forEach(function (id) { if ((st.named || []).indexOf(id) < 0) cdB.push('step ' + st.n + ' ' + id + ' +' + (st.caut_at || {})[id] + ' s' + (st.named ? '' : ' (no expected note)')); }); });
      v.caut_diag = { ok: cdB.length === 0, name: 'DIAG cautions named on a mistake route', note: cdB.join('; ') || 'none' }; }
    var ov = (r.steps || []).filter(function (st) { return st.by === 'overtaken'; }).map(function (st) { return st.n; });
    v.invariant = { ok: res.kind === 'complete' || res.kind === 'trip_named' || res.kind === 'strand_named',
      name: '[' + r.kind + ']: ends in completion, overtaken, a named trip or a named strand — never a silent strand',
      note: res.kind + (res.step ? ' at step ' + res.step : '') + (res.why ? ': ' + res.why : '') +
        (ov.length ? ' | overtaken ' + ov.join(',') : '') + ' | ' + f(res.t_min) + ' plant-min | ' + rd(res.end) };
    /* `min_dur` (TMI, #670 Fable pass): the step the mistake delays must NOT check off before the
     * delayed press -- an effect with a second cause ticks it early and the press goes ungraded */
    var MD = ((ROUTES[r.leg] || {}).mistakes || []).filter(function (m) { return m.id === r.route; })[0];
    if (MD && MD.min_dur) {
      var sd = (r.steps || []).filter(function (st) { return st.n === MD.min_dur.step; })[0];
      v.min_dur = { ok: !!sd && sd.dur_min != null && sd.dur_min * 60 >= MD.min_dur.s,
        name: '[' + r.kind + ']: step ' + MD.min_dur.step + ' waits for the delayed press (' + MD.min_dur.s + ' plant-s) before it checks off',
        note: sd ? 'step ' + sd.n + ' ' + f(sd.dur_min) + ' plant-min, by ' + (sd.by || '-') : 'step never reached' };
    }
    /* `recap`: the end card this run draws -- app.js's own `cklRouteField` on the final broadcast -- says what happened */
    if (MD && MD.recap) v.recap = { ok: MD.recap.test(r.recap || ''), name: '[' + r.kind + ']: the recap matches what happened to the fuel (' + MD.recap.source + ')',
      note: String(r.recap || 'none').slice(0, 110) };
    /* `max_dur` (TMI-2 meltdown 12): the step may not hold this player past the bound */
    if (MD && MD.max_dur) {
      var sx = (r.steps || []).filter(function (st) { return st.n === MD.max_dur.step; })[0];
      v.max_dur = { ok: !!sx && sx.dur_min != null && sx.dur_min * 60 <= MD.max_dur.s,
        name: '[' + r.kind + ']: step ' + MD.max_dur.step + ' is done inside ' + MD.max_dur.s + ' plant-s',
        note: sx ? 'step ' + sx.n + ' ' + f(sx.dur_min) + ' plant-min, by ' + (sx.by || '-') : 'step never reached' };
    }
    /* `grant` (#952): the granted clock never fell under the card's rung while the row waited */
    if (MD && MD.grant) {
      var sgx = (r.steps || []).filter(function (st) { return st.n === MD.grant.step; })[0];
      v.grant = { ok: !!sgx && sgx.grant_n > 0 && sgx.grant_min >= MD.grant.floor,
        name: '[' + r.kind + ']: step ' + MD.grant.step + ' row ' + MD.grant.row + ' asks ' + MD.grant.v + 'x and is never GRANTED under ' + MD.grant.floor + 'x with speed holds on (no speed hold latches)',
        note: sgx && sgx.grant_n ? 'granted min ' + sgx.grant_min + 'x over ' + sgx.grant_n + ' ticks' + (sgx.grant_min < MD.grant.v ? ' (first under ' + MD.grant.v + 'x at +' + f(sgx.grant_min_t / 60) + ' plant-min, ' + f(sgx.grant_min_p * 145.038) + ' psia)' : '') : 'row never waited at the rung' };
    }
    /* `row_hold` (#952): the named row did not tick on entry -- it waited for the player's press */
    if (MD && MD.row_hold) {
      var sh = (r.steps || []).filter(function (st) { return st.n === MD.row_hold.step; })[0], th = sh && sh.ticks && sh.ticks[MD.row_hold.row - 1];
      v.row_hold = { ok: !!th && th[0] * 60 >= MD.row_hold.min_s,
        name: '[' + r.kind + ']: step ' + MD.row_hold.step + ' row ' + MD.row_hold.row + ' holds until the press (ticks no sooner than ' + MD.row_hold.min_s + ' plant-s in)',
        note: th ? 'ticked at ' + f(th[0] * 60, 1) + ' plant-s, reading ' + th[1] + (sh.fired ? '; fired ' + sh.fired.join(',') : '') : 'row never ticked' };
    }
    /* `prt` (#952 critic round 1 H1): the relief tank's outcome is ASSERTED, not left to luck. Heaters left on through the
     * cold heat-up lift the LTOP PORV over and over into a tank with no cooling (pwr2_containment "THE TANK KEEPS ITS
     * HEAT"), and the rupture disc blows. This is the plant's answer, not a pass: the window is the measured one. */
    if (MD && MD.prt) {
      var pr = r.prt || {}, lf = pr.lifts || [], gaps = [];
      for (var li = 1; li < lf.length; li++) gaps.push((lf[li] - lf[li - 1]) * 60);
      gaps.sort(function (a, b) { return a - b; });
      var q = function (x) { return gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(x * gaps.length))] : null; };
      v.prt = { ok: MD.prt.disc ? (pr.disc_min != null && pr.disc_min >= MD.prt.from_min && pr.disc_min <= MD.prt.to_min) : pr.disc_min == null,
        name: '[' + r.kind + ']: the relief tank disc ' + (MD.prt.disc ? 'blows between ' + MD.prt.from_min + ' and ' + MD.prt.to_min + ' plant-min (declared, measured)' : 'stays intact'),
        note: 'disc ' + (pr.disc_min == null ? 'intact' : 'blown at ' + f(pr.disc_min) + ' plant-min') + ', PRT peak ' + f(pr.prt_max_psig) + ' psig, ' + lf.length + ' PORV lifts' + (lf.length ? ' (' + f(lf[0]) + '-' + f(lf[lf.length - 1]) + ' plant-min, ' + f(lf.length / Math.max(1e-9, (lf[lf.length - 1] - lf[0]) / 60), 0) + ' per plant-hour)' : '') +
          (gaps.length ? ', interval min ' + f(gaps[0], 0) + ' / p10 ' + f(q(0.1), 0) + ' / median ' + f(q(0.5), 0) + ' / p90 ' + f(q(0.9), 0) + ' / max ' + f(gaps[gaps.length - 1], 0) + ' s' : '') };
    }
    /* #824: a mistake the card has a recovery for must COMPLETE -- a named trip passes the invariant above */
    /* `named_strand_step` (#965): the run must end on a NAMED strand at exactly this step -- the leg does not carry a
     * plant the step cannot honestly certify (a boiling loop) past it */
    if (MD && MD.named_strand_step) v.named_strand = { ok: res.kind === 'strand_named' && res.step === MD.named_strand_step,
      name: '[' + r.kind + ']: ends on a named strand at step ' + MD.named_strand_step + ' (the card says why and names the Rewind), never further on',
      note: res.kind + (res.step ? ' at step ' + res.step : '') + (res.why ? ': ' + String(res.why).slice(0, 120) : '') };
    if (MD && MD.no_watch) v.no_watch = { ok: !((r.watch || {}).ids || []).length && !((r.watch || {}).drops || []).length && !Object.keys((r.watch || {}).broke || {}).length,
      name: '[' + r.kind + ']: the watchdog raises no watch and drops no clock on the typical player (false-positive guard, another seed)',
      note: ((r.watch || {}).ids || []).length ? 'RAISED ' + r.watch.ids.join(',') : 'none raised; closest approach while armed: ' + (Object.keys((r.watch || {}).close || {}).map(function (id) { var c0 = r.watch.close[id]; return id + ' read ' + f(c0.v, 2) + ' vs ' + c0.thr; }).join('; ') || 'nothing armed') };
    /* `watch` (WATCHDOG_SPEC §9): the slip raises the named watch within grace_s plus one broadcast, the message names the step that set it up
     * (computed), the fix control is the one pulsed, the clock drops to 1x exactly once for this break, and pressing the fix turns it to "Fixed". */
    if (MD && MD.watch) {
      var WW = r.watch || { raised: {}, fixed: {}, drops: [], dtMax: 0, broke: {}, acted: {}, close: {} }, MW = MD.watch, rewindW = MW.kind === 'rewind';
      var rz0 = WW.raised[MW.id], bk0 = (WW.broke || {})[MW.id], dr0 = (WW.drops || []).filter(function (x) { return x.watch === MW.id; });
      /* the watch's own break (the layer's state, whichever message the panel was showing) lands within grace_s plus one broadcast of the plant first reading false */
      var brOk = !!bk0 && bk0.latency != null && bk0.latency >= -1e-6 && bk0.latency <= MW.grace_s + WW.dtMax + 1e-6;
      /* heater_auto only (`from_cmd`): also timed from the route's OWN heater-OFF command */
      var cmdOk = !MW.from_cmd || (!!rz0 && rz0.cmd_latency != null && rz0.cmd_latency >= MW.grace_s - 1 && rz0.cmd_latency <= MW.grace_s + WW.dtMax + 1);
      var txtOk = !!rz0 && rz0.step === MW.step && rz0.text.indexOf('step ' + MW.step) >= 0 &&
                  (rewindW ? rz0.rewind_ok === true && rz0.text.indexOf('Back to step ' + MW.step) >= 0 : (rz0.hl || []).indexOf(MW.hl) >= 0 && rz0.text.indexOf('Fix: ' + MW.fix) >= 0);
      v.watch_raised = { ok: brOk && cmdOk && txtOk,
        name: '[' + r.kind + ']: ' + MW.id + ' is raised within grace_s (' + MW.grace_s + ' plant-s) plus one broadcast, names step ' + MW.step + (rewindW ? ' with its Back to step button' : ' and pulses ' + MW.hl),
        note: bk0 ? 'LIT at the break: ' + ((bk0.lit || []).join(',') || 'none') + '; broke ' + f(bk0.latency, 1) + ' plant-s after the plant first read false (bound grace_s + one broadcast of ' + f(WW.dtMax, 1) + ' s; the layer grades inside a fast broadcast, so a short figure is the watch breaking mid-broadcast)' +
              (MW.from_cmd && rz0 ? '; up ' + f(rz0.cmd_latency, 1) + ' plant-s after the route\'s own OFF command (bounds grace_s-1 .. grace_s + one broadcast + 1)' : '') + (rz0 ? '; step ' + rz0.step + ': ' + rz0.text.slice(0, 110) : '; the panel never drew it') : 'never raised; reading closest to the threshold while armed: ' + (WW.close[MW.id] ? f(WW.close[MW.id].v, 2) + ' vs ' + WW.close[MW.id].thr : 'never armed') };
      if (MW.exact) v.watch_exact = { ok: Object.keys(WW.broke || {}).join(',') === MW.id,
        name: '[' + r.kind + ']: the slip raises exactly ' + MW.id + ' and no other watch',
        note: 'broke: ' + (Object.keys(WW.broke || {}).join(', ') || 'none') };
      v.watch_drop = { ok: dr0.length === 1 ? dr0[0].speed === 1 : (dr0.length === 0 && !!bk0 && bk0.spd_before != null && bk0.spd_before <= 1),
        name: '[' + r.kind + ']: the watchdog drops the clock to 1x once for the one break (none to drop when the clock was already at 1x)',
        note: dr0.length + ' drop(s)' + (dr0[0] ? ', to ' + dr0[0].speed + 'x: ' + dr0[0].detail : '') + (bk0 ? '; clock at the break ' + f(bk0.spd_before, 0) + 'x before' : '') };
      if (rewindW) {
        var rw0 = fl('rewind').filter(function (x) { return x.step === MW.back_step; });
        v.watch_back = { ok: !!WW.acted[MW.id] && rw0.length >= 1 && !fl('rewind_refused').length,
          name: '[' + r.kind + ']: pressing Back to step ' + MW.back_step + ' lands on that step\'s start and the leg goes on from there',
          note: WW.acted[MW.id] ? 'pressed at sim-time ' + f(WW.acted[MW.id].t, 0) + ' s from step ' + WW.acted[MW.id].step + '; landed on step ' + (rw0[0] ? rw0[0].step : 'none') : 'never pressed' };
      } else {
        /* the "Fixed" line is drawn for 20 plant-s, which a fast clock can step over between two broadcasts: the layer's own recovered state (broke, then not broken) counts, the drawn text is checked when a broadcast caught it */
        var fxSt = (WW.fixedSt || {})[MW.id];
        v.watch_fixed = { ok: (!!WW.fixed[MW.id] && /^Fixed/.test(WW.fixed[MW.id].text)) || (!!fxSt && !WW.fixed[MW.id]),
          name: '[' + r.kind + ']: pressing the fix turns the message to "Fixed"',
          note: WW.fixed[MW.id] ? WW.fixed[MW.id].text : fxSt ? 'recovered (layer state) at sim-time ' + f(fxSt.t, 0) + ' s; the drawn line fell between two broadcasts' : 'never fixed' };
      }
    }
    /* `want` / `forbid` (#878): the result this mistake must end on, and alarms the route may raise nowhere */
    if (MD && MD.want) v.want = { ok: res.kind === MD.want, name: '[' + r.kind + ']: the run ends as ' + MD.want, note: res.kind + (res.why ? ': ' + res.why : '') };
    if (MD && MD.own) { var oS = (r.steps || []).filter(function (st) { return st.n === MD.own.step; })[0], oI = MD.own.row - 1;
      var oT = oS && oS.ticks && oS.ticks[oI], oR = !!(oS && ((oS.overtaken && oS.overtaken[oI]) || (oS.implied && oS.implied[oI])));
      v.own = { ok: !!oT && !oR, name: '[' + r.kind + ']: step ' + MD.own.step + ' row ' + MD.own.row + ' ticks on its own grading, not by its relief',
        note: !oT ? 'never ticked' : (oR ? 'RELIEVED at ' : 'own tick at ') + oT[0] + ' plant-min (reading ' + oT[1] + ')' }; }
    if (MD && MD.stays_lit) { var fD = (r.flags || []).filter(function (x) { return x.kind === 'flash'; });
      v.stays_lit = { ok: r.result.kind === 'complete' && fD.length === 0, name: '[' + r.kind + ']: Continue stays lit through a ' + f(MD.ack_s / 60, 0) + '-minute pause, and the leg completes', note: fD.map(function (x) { return 'step ' + x.step + ' dark after ' + f(x.lit_s) + ' s'; }).join('; ') || 'stayed lit' }; }
    /* `lights`: an alarm the text names for this mistake must light on it, so the sentence is not about nothing */
    if (MD && MD.lights) { var upR = [].concat.apply([], (r.steps || []).map(function (st) { return (st.raised || []).map(function (a) { return a.split('@')[0]; }); })), dkR = MD.lights.filter(function (id) { return upR.indexOf(id) < 0; });
      v.lights = { ok: !dkR.length, name: '[' + r.kind + ']: lights ' + MD.lights.join(', ') + ', as the text says', note: dkR.length ? 'never lit: ' + dkR.join(', ') : 'lit' }; }
    if (MD && MD.forbid) { var fbR = []; (r.steps || []).forEach(function (st) { (st.raised || []).forEach(function (a) { if (MD.forbid.indexOf(a.split('@')[0]) >= 0) fbR.push('step ' + st.n + ' ' + a); }); });
      v.forbid = { ok: !fbR.length, name: '[' + r.kind + ']: never lights ' + MD.forbid.join(', '), note: fbR.join('; ') || 'none lit' }; }
    if (MD && MD.must_fire) { var fired = [].concat.apply([], (r.steps || []).map(function (x) { return (x && x.fired) || []; }));
      v.must_fire = { ok: fired.length >= MD.must_fire, name: '[' + MD.kind + ']: the player finds the recovery on the card and presses it', note: fired.join(', ') || 'nothing pressed' }; }
    if (MD && MD.must_complete) v.must_complete = { ok: res.kind === 'complete',
      name: '[' + r.kind + ']: the card recovery completes the leg (no trip, no strand)',
      note: res.kind + (res.step ? ' at step ' + res.step : '') + (res.why ? ': ' + res.why : '') + ' | ' + f(res.t_min) + ' plant-min' };
    /* #824: after the overshoot recovery, the 1/M prediction is on the safe side -- at or above the TRUE critical rod position
     * (the first bank this pull reached with true reactivity >= 0), and the card's recovery actually ran */
    /* #824: `safe_plot` mistakes are graded by `plot_band` below (two-sided, and the recovery must have run) */
    var ru = fl('rewind_unavailable');   // the button was dark: the mistake never happened, so say so
    if (ru.length) { v.invariant.ok = false; v.invariant.note = 'VACUOUS: Rewind dark on step ' + ru[0].step + ', move the mistake | ' + v.invariant.note; }
  }
  function rateVerdict() {
      var worst = null, rz = [];
      (r.steps || []).forEach(function (st) {
        if (st.ratelo != null && st.n >= (ROUTES[r.leg].rate_from_step || 1) && (worst == null || st.ratelo < worst.v)) worst = { v: st.ratelo, n: st.n };
        /* A raised rate alarm fails at any step UNLESS THAT STEP DECLARES IT (#825 critic round 1): `pwr_cooldown` 1 declares
         * the shutdown's scram transient, measured landing there on the chain since #825 (see its expect_alarms note). */
        (st.raised || []).forEach(function (a) { var id = a.split('@')[0];
          if (/^(cooldown|heatup)_rate_high$/.test(id) && (st.expect || []).indexOf(id) < 0) rz.push('step ' + st.n + ' ' + a); });
      });
      v.rate = { ok: !rz.length && !!worst && worst.v >= -lim,
        name: 'the card\'s own pacing never raises the rate alarm (COOLDOWN RATE tile within ' + lim + ' degF/hr)',
        note: (rz.length ? 'RAISED ' + rz.join('; ') + ' | ' : '') + (worst ? 'tile peak ' + f(worst.v) + ' degF/hr at step ' + worst.n : 'no tile reading') };
  }
  /* pass 6 (2026-09-26): "settle on N degF" means N, not the band floor (S-7); an alarm a step's card
   * must not raise on the player's route (S-5); the SI blocks a cooldown sets are gone again when
   * the round trip's heatup reaches normal pressure (the ECCS seam). */
  /* TWO HALVES since "settle near N" (critic M-1, 2026-11-04: raise 8 says near 580, the plant's 580.1 degF program; its note says stop
   * at 573 and the boron still arriving finishes it). (1) The step completes within 5.4 degF of N, or no further below N than its own
   * graded band's floor (the injection raise_old_settle_band's 568.7 against 573 stays red). (2) The LEG ends within 5.4 degF of N:
   * the settle the card promises actually arrives. MEASURED: step 8 done 574.4 (chain) to 578.0; legs end 579.8-580.7 degF. */
  var legEnd = (r.steps || []).filter(function (st) { return st.at_done; }).slice(-1)[0];
  var st8 = (r.steps || []).filter(function (st) {
    if (st.settle == null || !st.at_done) return false;
    /* ASYMMETRIC (critic L-6): the card's own stop widens the allowance BELOW N only; above N it stays 5.4 degF */
    var below = Math.max(5.4, st.settle_floor != null ? st.settle - st.settle_floor + 1.0 : 0)   /* +0.5 for noise: 8's row latches at 572.5 and the reading at the step's end is a later sample (load_ahead_3 MEASURED 572.4-572.8, seeds 42/1/7/123/5/99). +0.5: the tile draws N from N - 0.5 (#749; #870 review, band_floor done 572.8 under a tile reading 573) */, dT = st.at_done.tavg_F - st.settle;
    /* ...and only once the settle itself was REACHED: the latching temperature row ticked at the card's own stop (its floor less
     * 0.5 degF). Without this half the injection `raise_old_settle_band` went blind (its row ticks low and the step ends inside 570). */
    var tkS = st.ticks && st.ticks[st.settle_row], tkF = tkS ? (tkS[1] < 400 ? tkS[1] * 1.8 + 32 : tkS[1]) : null;
    if (st.settle_hold != null && tkF != null && tkF >= st.settle_floor - 0.6) below = Math.max(below, st.settle - st.settle_hold + 0.5);   /* 0.5: the tile draws N from N - 0.5 */
    /* THE LEG-END HALF IS ASYMMETRIC TOO (#768, 2026-11-18): no more than 4.0 degF UNDER N. The card's last word on the settle is
     * 9c's trim, "until it reads 577 degF" (graded at 576.5, N - 3.5), less 0.5 degF of tile noise. The symmetric 5.4 sat on
     * the edge of the no-trim leg it exists to catch: raise_no_trim_9 ends 574.3 degF on the linear Doppler term (5.7 under,
     * red) and 574.7 on the 1/T term (5.3 under, BLIND). MEASURED legs that follow the card: 579.8-580.7 brisk, 577.1 slow_climb
     * (1/T) -- 2.9 under, 1.1 clear of the new edge. Above N it stays 5.4. */
    return dT > 5.4 || -dT > below || !(legEnd && legEnd.at_done.tavg_F - st.settle <= 5.4 && st.settle - legEnd.at_done.tavg_F <= 4.0);
  });
  if ((r.steps || []).some(function (st) { return st.settle != null; }))
    v.settle = { ok: st8.length === 0, name: 'a step that says "settle on/near N degF" completes within 5.4 degF of N (or inside its own band, above its floor) and the leg ends no more than 4.0 degF under N (5.4 over)',
      note: st8.length ? st8.map(function (st) { return 'step ' + st.n + ' ticked ' + JSON.stringify(st.ticks && st.ticks[st.settle_row]) + ', done at ' + f(st.at_done.tavg_F) + ' degF, leg ends at ' + (legEnd ? f(legEnd.at_done.tavg_F) : '?') + ' degF, against ' + st.settle; }).join('; ') : 'all inside' };
  var pkx = (r.steps || []).filter(stepPeakOver);
  /* `no_peak` on a mistake (#825 slow_cut): a route that deliberately leaves out the card's inserts during the cuts is not the
   * route the "under about N" note describes; its peak is still in the step table. */
  var misP = ((ROUTES[r.leg] || {}).mistakes || []).filter(function (m) { return m.id === r.route; })[0];
  if ((r.steps || []).some(function (st) { return st.peak_max != null; }) && !(misP && misP.no_peak))
    v.peak = { ok: pkx.length === 0, name: 'a step whose note says AVG COOLANT TEMPERATURE stays "under about N °F" stays under N on the player route',
      note: pkx.length ? pkx.map(function (st) { return 'step ' + st.n + ' peaked ' + f(st.thi) + ' degF against ' + st.peak_max; }).join('; ') : 'all under' };
  /* #944 S-7 (HR10): a boron-wait row whose card says to tap INSERT holds the plant inside its stage's band while the boron falls */
  /* The bar is the card's own band top for the stage (585 degF), not a tighter fitted number: MEASURED peaks 569-574 on every completing
   * route and 589 without the taps, so 583 would also separate them today, but nothing on the card says 583 for stage 3 (HR10, critic L7). */
  /* develop-l: every ΔREF hold row ticked with the tile inside the band its label prints, over its whole hold */
  var dhs = []; (r.steps || []).forEach(function (st) { (st.dref_hold || []).forEach(function (h) { dhs.push({ n: st.n, h: h }); }); });
  /* 2026-12-19-develop-b: was `worst <= band` (no reading past the band at all). The hold now forgives a spell of readout noise up
   * to HOLD_GRACE_S plant-s, so the check asks the same of the tile: no spell outside the printed band longer than the grace.
   * Validated against the old form: overpull_60 under raise_dref_band_wide still reds it (see that injection). */
  /* the parent never loads RD: the child records the grace it graded with (`grace`); a missing one fails closed (0) */
  var GR = dhs.length ? Math.min.apply(null, dhs.map(function (x) { return +x.h.grace || 0; })) : 0;
  if (dhs.length) v.dref_hold = { ok: dhs.every(function (x) { return (x.h.run || 0) <= GR + 1e-9; }), name: 'every ΔREF hold row ticks with the ROD CONTROL tile inside the band it prints for the whole hold, bar readout-noise spells of the hold\'s grace (2 plant-s) or less',
    note: dhs.map(function (x) { return x.n + String.fromCharCode(96 + x.h.row) + ' worst ' + x.h.worst.toFixed(1) + '/' + x.h.band + ' longest out ' + (x.h.run || 0).toFixed(1) + ' s'; }).join(', ') };
  var wpx = (r.steps || []).filter(function (st) { return st.wait_top != null && st.wait_hi > st.wait_top; });
  /* on Raise Power always, wait or no wait: whether a ride meets one is the seed's business, and the count moved with it (CI run 51518140595: 141 for 140; 138 to 141 over 8 seeds) */
  if (r.leg === 'pwr_raise_power' || (r.steps || []).some(function (st) { return st.wait_top != null; }))
    v.wait_peak = { ok: wpx.length === 0, name: 'a boron wait keeps AVG COOLANT TEMPERATURE at or under its stage\'s band top',
      note: (r.steps || []).filter(function (st) { return st.wait_top != null; }).map(function (st) { return 'step ' + st.n + ' peaked ' + st.wait_hi + ' against ' + st.wait_top + ' °F, ' + (st.wait_sets || 0) + ' sets'; }).join('; ') || 'no boron wait in this ride' };
  var AF = r.after, afm = misP && misP.no_after;
  if (AF && !afm) {
    var AFA = ['cooldown_rate_high', 'pzr_pressure_low', 'sg_press_high'], afb = AF.on.concat(AF.raised).filter(function (x) { return AFA.indexOf(x.split('@')[0]) >= 0; });
    /* the card's floor is REPORTED here, not graded (2026-12-11): MEASURED, every way in drifts 0.5 to 1 degF a plant-minute after
     * the card (on the preset xenon climbs 107 -> 111 % of equilibrium in the 10 minutes), so no untouched end holds 547 degF for
     * 10 plant-minutes; the card's own outcome says the plant cools below its band if held. */
    var aFl = ROUTES[r.leg] && ROUTES[r.leg].after_floor_F, aFlNote = aFl != null && AF.tlo < aFl - 0.5 ? ' (under the card\'s ' + aFl + ' °F floor)' : '';
    v.after = { ok: afb.length === 0, name: 'the plant stays put after the last tick: no COOLDOWN RATE HI, PZR PRESS LOW or SG PRESS HIGH, in ' + AF.s / 60 + ' plant-min untouched',
      note: (afb.length ? afb.join('; ') + ' | ' : '') + 'Tavg ' + f(AF.tlo) + ' to ' + f(AF.thi) + ' °F' + (aFl != null ? aFlNote : '') + ', rate tile ' + f(AF.ratelo, 0) + ' °F/hr, pressure ' + f(AF.prlo, 0) + ' psia, power from ' + f(AF.plo) + ' %' };
  }
  var epn = (r.typical || (misP && misP.end_low)) && ROUTES[r.leg] && ROUTES[r.leg].end_psia_min;
  if (epn && res && res.end && res.kind === 'complete') {
    v.end_low = { ok: res.end.pressure_psia >= epn, name: 'the leg ends with enough PRIMARY PRESSURE for the next coolant-pump start (' + epn + ' psia, 320 psig)',
      detail: res.end.pressure_psia.toFixed(1) + ' psia at the end' };
  }
  var epm = ROUTES[r.leg] && ROUTES[r.leg].end_psia_max;
  if (epm && res.kind === 'complete' && res.end)
    v.end_press = { ok: res.end.pressure_psia <= epm, name: 'the leg ends with PRIMARY PRESSURE under the RHR suction interlock (' + epm + ' psia)',
      note: f(res.end.pressure_psia) + ' psia at the end' };
  var fb = [];
  (r.steps || []).forEach(function (st) { (st.forbid || []).forEach(function (id) { if (misP && misP.forbid_allow && misP.forbid_allow.indexOf(id) >= 0) return; (st.raised || []).forEach(function (a) { if (a.indexOf(id + '@') === 0) fb.push('step ' + st.n + ' ' + a); }); }); });
  if ((r.steps || []).some(function (st) { return st.forbid; }) && !(misP && misP.no_forbid))
    v.forbid = { ok: fb.length === 0, name: 'no step raises an alarm its card is written to prevent (read every 4 s of wall at the card\'s speed)',
      note: fb.length ? 'RAISED ' + fb.join('; ') : 'none' };
  if (/#2$/.test(r.leg) && res.kind === 'complete' && res.blocks)
    v.blocks = { ok: !(res.blocks.lo_press > 0) && !(res.blocks.si_trip > 0), name: 'the round trip re-arms the SI blocks the cooldown set (PZR PRESS LO-LO, SI REACTOR TRIP)',
      note: 'lo_press_blocked ' + res.blocks.lo_press + ', si_trip_blocked ' + res.blocks.si_trip };
  if (ROUTES[r.leg] && ROUTES[r.leg].latch_check) {
    var lt = fl('latch_through');
    v.latch = { ok: lt.length === 0, name: 'no latching one-sided row ticks while an earlier row of its step is open, or is crossed back after it ticks (#825)',
      note: lt.map(function (x) { return 'step ' + x.step + ' row ' + x.row + ' (' + x.label + ') ticked ' + f(x.ticked_s) + ' plant-s in, ' + (x.early_of ? 'while row ' + x.early_of + ' was still open' : x.after_cut_s != null ? f(x.after_cut_s) + ' plant-s after a LOAD cut' : 'crossed back by ' + f(x.over) + (x.after_continue ? ' after Continue' : '')) + ' @ ' + f(x.t_min) + ' min'; }).join('; ') || 'none' };
  }
  var fz = fl('flash').concat(fl('untick')).concat(fl('cmdwait'));
  v.flash = { ok: fz.length === 0, name: 'Continue never lights and goes out again (flash), no drawn row un-ticks, no step waits on a rod press the gauge does not call for',
    note: fz.map(function (x) { return x.kind + ' step ' + x.step + (x.row ? ' row ' + x.row + ' (' + x.label + ')' : '') + (x.lit_s != null ? ' lit ' + f(x.lit_s) + ' s' : '') + (x.held_s != null ? ' after ' + f(x.held_s) + ' s met' : '') + ' @ ' + f(x.t_min) + ' min'; }).join('; ') || 'none' };
  /* 2026-09-26-develop-k: pwr_startup 9 as the owner played it — 9a ticks within ONE broadcast of
   * CONTROL ROD POSITION reaching prediction minus 3 (and ticks at all once it has), and no drawn
   * substep is ever held dark behind a hidden row or re-locked by a tap. */
  var m1s = (r.steps || []).filter(function (st) { return st.m1; });
  if (m1s.length || fl('hidden_lock').length) {
    var ub = [];
    m1s.forEach(function (st) {
      if (st.reach_bank != null && !st.a_tick) ub.push('step ' + st.n + ' reached bank ' + st.reach_bank + ' (prediction ' + st.reach_pred + ') and its 1/M row never ticked');
      else if (st.a_tick && !st.a_tick.no_1m && st.a_tick.lag_bc != null && st.a_tick.lag_bc > 1) ub.push('step ' + st.n + ' 1/M row ticked ' + st.a_tick.lag_bc + ' broadcasts (' + f(st.a_tick.lag_s) + ' plant-s) after the bank reached the mark');
    });
    (r.steps || []).forEach(function (st) {
      if (st.relocks) ub.push('step ' + st.n + ' re-locked ' + st.relocks + 'x');
      if (st.hidden_lock_s) ub.push('step ' + st.n + ' a drawn substep sat behind a hidden row ' + f(st.hidden_lock_s, 0) + ' plant-s');
    });
    v.unlock = { ok: ub.length === 0, name: 'a 1/M row ticks on the broadcast the bank reaches its mark, and no drawn substep is held dark by a hidden row or re-locked by a tap',
      note: ub.join('; ') || m1s.map(function (st) { return 'step ' + st.n + (st.a_tick ? ' 1/M row +' + st.a_tick.lag_bc + ' bc' + (st.a_tick.no_1m ? ' (no prediction)' : '') : ' 1/M row not ticked') + (st.unlock ? ', unlock lag ' + JSON.stringify(st.unlock) + ' s' : ''); }).join('; ') };
  }
  /* 2026-09-27-develop-a: a route that skips the SR block trips on SR HIGH FLUX, NAMED, inside the minutes the
   * step 9 note gives from the first rod motion */
  var srs = (r.steps || []).filter(function (st) { return st.sr_trip_max_min != null; });
  if (srs.length) {
    var s0 = srs[0], dtm = s0.move0_min != null && res.t_min != null ? res.t_min - s0.move0_min : null;
    v.sr_trip = { ok: res.kind === 'trip_named' && /sr_high/.test(res.why || '') && dtm != null && dtm <= s0.sr_trip_max_min,
      name: 'skipping the SR block trips the reactor on SR HIGH FLUX, named, within the minutes the step 9 note states',
      note: res.kind + ' ' + (res.why || '') + ' | ' + f(dtm, 2) + ' plant-min after the first rod motion (stated at most ' + s0.sr_trip_max_min + ')' };
  }
  /* #824 THE PLOT BAND, TWO-SIDED (critic rounds 1-2; the band's top is the coordinator's call, 2026-11-03). What step
   * 10 says: its aim, "The prediction is good to about three steps, so the rods stop short of it" -- "it" is the
   * PREDICTION -- and 10a, "hold CONTROL WITHDRAW until CONTROL ROD POSITION is 3 steps short of the predicted
   * position" (`reach_1m`); 10b then holds WITHDRAW at SLOW until STARTUP RATE reads +0.5, past critical by design. So
   * HIGH is the danger side (#748): the 10a stop, prediction - 3, must be AT OR BELOW the first critical bank, i.e.
   * prediction <= critical + 3. LOW is the slow side, below the step's own "only its sign is fixed ... never below"
   * record, so the floor is critical. Critical = the first bank the leg reaches at true reactivity >= 0. MEASURED, the
   * typical route: 209 vs 207 on seeds 42 / 123 / 1 (+2), 211 vs 208 on seed 7 (+3). Checked on the typical route,
   * on `typical_seed7` (so the band is not pinned to one seed) and on every `safe_plot` mistake. */
  var PB = ROUTES[r.leg] && ROUTES[r.leg].plot_band_step;
  var MD0 = ((ROUTES[r.leg] || {}).mistakes || []).filter(function (m) { return m.id === r.route; })[0];
  var sp0 = PB ? (r.steps || []).filter(function (st) { return st.n === PB; })[0] : null;
  var critL = (r.steps || []).map(function (st) { return st.crit_seen; }).filter(function (x) { return x != null; })[0];
  var critX = (r.steps || []).map(function (st) { return st.crit_x; }).filter(function (x) { return x != null; })[0];
  /* THE BAND IS WHAT STEP 10 TELLS THE PLAYER (#870 round 3): "The prediction is good to about three steps, so the rods stop short of
   * it." The crossing (`crit_x`, true reactivity interpolated in bank) lies between two whole steps: the top is the upper one + 3, as
   * it always was, and the floor is the lower one - 3. What a LOW prediction costs: 10a stops further short, or (488 or under, plotted at 485)
   * is already ticked and the card says go to 10b, whose SLOW hold makes up the difference. HIGH stays the danger side (#748).
   * The old floor was the lower step - 1, set at 719 ppm to absorb the panel's rounding; one step was 7.8 pcm there and is
   * 5.8 here, and nothing ever tied it to what the player does with the number. MEASURED, card unchanged, both recovery readers, seeds
   * 42/1/7/123/5/99, boron +/-0.01 %: prediction 489-494, minus the crossing -3.0 to +2.0; typical -0.9 to +2.2. Neither 15
   * plant-min of extra waiting nor inserting to 482-488 moves the low end inside the old floor with room: the recovered count has settled,
   * and the settled count is what reads low. floor() stays rather than the bare crossing - 3: the worst seed (-2.99) would clear that by 0.01 step. Step 10 takes 4.4 plant-min at 489 and 4.2-4.5 at 491-492. */
  var pbLo = critX != null ? Math.floor(critX) - 3 : (critL != null ? critL - 3 : null);   /* reported in the note; the test itself is plotBandOk */
  if (PB && (r.route === 'typical' || (MD0 && (MD0.safe_plot || MD0.band)))) {
    var pp = sp0 && sp0.pred_now;
    var recRan = !(MD0 && MD0.safe_plot) || !!(sp0 && sp0.recover && sp0.recover.rel_bank != null);
    v.plot_band = { ok: recRan && plotBandOk(pp, critL, critX),
      name: 'the step ' + PB + ' 1/M prediction sits in the band step 10 relies on: floor(real crossing) - 3 <= prediction <= first critical bank + 3 (10a stops at or below the first critical bank)',
      note: (recRan ? '' : 'THE CARD RECOVERY NEVER RE-RELEASED | ') + 'prediction ' + pp + ' against true critical ' + critL + ' (real crossing ' + critX + ', floor ' + pbLo + ')' + (sp0 && sp0.pulse_at ? ' | plotted on the pulse ' + JSON.stringify(sp0.pulse_at) : '') +
        (sp0 && sp0.recover ? ' | recovery ' + JSON.stringify(sp0.recover) : '') + (sp0 && sp0.plot_bank != null ? ' | plot at bank ' + sp0.plot_bank + ', SR ' + sp0.plot_sr : '') };
    /* ...and the point is taken on a count that has stopped FALLING (#870 round 3): the mirror of 8b's "+0.03 or less". This is what
     * 8a's "climbs back to 0.00" and 8b's pulse are for. At 920 ppm the cue moves the prediction a step or none, so `plot_band` cannot
     * prove it: MEASURED at the same insert, a falling-count plot reads the same 489-491. */
    v.settled_plot = { ok: recRan && sp0 && sp0.plot_sur != null && sp0.plot_sur >= -0.03, name: 'the step ' + PB + ' point is plotted with STARTUP RATE at -0.03 or above (the count is no longer falling)',
      note: 'STARTUP RATE ' + (sp0 && sp0.plot_sur != null ? f(sp0.plot_sur, 3) : '?') + ' at the plot' };
  }
  /* 2026-12-23 (#972, step 7 at MED): a step whose point is taken on a count must OPEN under that count, or the pull it asks for is
   * already done. On the typical route and on the player who lets go late (`starts_short`). */
  var SS = MD0 && MD0.starts_short || (PB && r.route === 'typical' ? PB : null);
  if (SS) { var ss0 = (r.steps || []).filter(function (st) { return st.n === SS; })[0], ssV = (r.sr_floor || {})[SS];
    v.starts_short = { ok: !!(ss0 && ss0.sr_in != null && ssV > 0 && ss0.sr_in < ssV), name: 'step ' + SS + ' opens with SOURCE RANGE under its own target (the step before did not overrun it)',
      note: 'SOURCE RANGE ' + (ss0 && ss0.sr_in != null ? Math.round(ss0.sr_in) : '?') + ' at entry against ' + ssV + ' | ' +
        (r.steps || []).filter(function (st) { return st.hold_speed; }).map(function (st) { return st.n + ' ' + st.hold_speed + ' ' + st.start_bank + '->' + st.rel_bank + (st.taps ? '+' + st.taps : '') + ', plotted ' + st.plot_sr; }).join('; ') }; }
  /* ...and every held pull names its ROD SPEED and lights that button and no other: a step that names none runs at whatever the last one left */
  if (r.rod_speed_bad) v.rod_speed = { ok: r.rod_speed_bad.length === 0, name: 'every "hold CONTROL WITHDRAW until" row of the 1/M ladder names its ROD SPEED and lights that button only',
    note: r.rod_speed_bad.join('; ') || 'steps 5 to 8' };
  /* 10b's band on the route that pulls past +1.0: the step must not complete while STARTUP RATE reads above 1.0 */
  var r10 = (r.steps || []).filter(function (st) { return st.n === 10 && st.at_done && st.by !== 'overtaken' && r.leg === 'pwr_startup'; });
  if (r10.length) v.rate10 = { ok: r10[0].at_done.sur_dpm <= 1.005, name: 'step 10 checks off with STARTUP RATE inside +0.3..+1.0',
    note: 'SUR ' + f(r10[0].at_done.sur_dpm, 3) + ' at the tick, bank ' + r10[0].at_done.bank };
  /* #870 WHERE THE LEG LEAVES THE RODS (OWNER RULING 2026-12-09: "a route check that the leg ends above the insertion limit,
   * near 606"). Bank numbers are the bank-overlap scale (BOU of 627); bank D's own steps are BOU - 396.
   *   limit  every completed route of the three legs ends above the PLANT's insertion limit at its power (NUREG-1431 LCO 3.1.6).
   *   crit   startup: the first critical rod position (`crit_x`, true reactivity 0) has bank D at 71 to 120 steps. 71: Ginna JPM
   *          RA-1 (ML102320408) "Actual Critical Rod Position for the conditions is Bank D 71 steps". 120: North Anna 1-OP-1.5
   *          (ML042330022) "Control Bank D height should be below about 120 steps at 10% power" -- also the leg-END top, typical.
   *   full   raise power: within 13 steps of 606. 606 = bank D 210, NUREG-1431 B 3.2.3A (ML12100A228) "near its normal position
   *          (i.e., 210 steps withdrawn)"; the top, 619, is bank D 223, "the 223-step auto withdrawal limit" (ML11216A094), which
   *          also boots its 100 % transients at bank D 219 (BOU 615). The lower edge is the same 13 below, mirrored: UNVERIFIED.
   *   pin    raise power, the card's own routes: no step reaches the top stop, 627.
   * INJECTIONS: old_boron_startup (crit), old_boron_plan (full + limit), raise_no_boron_hold (pin). */
  if (/^pwr_(startup|raise_power|lower_power)$/.test(r.leg) && res.kind === 'complete' && res.end && res.end.bank != null) {
    var rb = [], eb = res.end.bank, cx = null;
    if (res.end.ril != null && !(eb > res.end.ril)) rb.push('ends at bank ' + eb + ', not above the insertion limit ' + res.end.ril + ' at ' + f(res.end.power_pct) + ' %');
    if (r.leg === 'pwr_startup') {
      cx = (r.steps || []).map(function (st) { return st.crit_x; }).filter(function (x) { return x != null; })[0];
      if (cx == null) { if (r.typical) rb.push('no critical rod position seen'); }   // a Rewind over step 10 empties the tracker: the end checks still stand
      else if (cx < 396 + 71 || cx > 396 + 120) rb.push('critical at bank ' + f(cx) + ' (bank D ' + f(Math.max(0, cx - 396), 0) + '), outside D 71 to 120');
      if (r.typical && eb > 396 + 120) rb.push('ends at bank ' + eb + ' (bank D ' + (eb - 396) + '), above D 120 near 10 %');
    }
    if (r.leg === 'pwr_raise_power') {
      /* double_dose is exempt: 20 ppm of boron too little is its mistake, and the rods it puts in to hold 583 degF are the answer (571) */
      /* short_warm gets 20, not 13 (#873 critic round 3 L1). At the same 856 ppm it ends in a different state from typical, not just
       * after fewer pulls: bank 591, 580.1 degF, 98.07 % power, startup rate +0.020 and rising, against typical's bank 601, 582.6 degF, 101.4 %
       * and a startup rate of about 0 (critic MEASURED 2026-12-13). Its warm-ups stop short (578 and 580 degF against the card's 586), so the leg ends
       * before the plant settles. The check stays alive at a route-specific tolerance. */
      var bankTol = r.route === 'short_warm' ? 20 : 13;
      /* THE DAWDLERS ARE GRADED ON THE CARD'S OWN RULE (coordinator, HR9, 2026-12-14-develop-l): after a 144-min wait at step 8 the
       * card's "At CONTROL ROD POSITION 619 or more, lower the boron target 20 ppm instead" doses once more, and the bank ends at 584
       * (MEASURED; 617 on 16630821, no dose). The plant follows the card, so the check is the card's: the bank ends BELOW the 619
       * trigger, and (above, every route) above the plant's insertion limit at its power (`pwr2_engine` `_rilSteps`, NUREG-1431 LCO
       * 3.1.6). INJECTION raise_dawdle_no_dose (the dose sentence cut) -> dawdle_9 'rods' red. */
      /* RE-ANCHORED 2026-12-18 (#754, coordinator option 1): the end bank alone hung on ONE step -- the injected dawdler ended at 619
       * (base 7bb8736f) and at 618 once TAVG DEV LO lit (a caution alarm, which does not drop WARP; mechanism not identified) moved the route's timing, so the
       * injection stopped reddening while the card's rule was untouched. The categorical form of the same claim: the card's 619 dose
       * stops the dawdler's pulls BEFORE the top stop. MEASURED (this tree): shipped card, step 8 doses at 122 plant-min and peaks at
       * bank 625; injected (trigger 626), step 8 pulls to 627 -- the stop -- before it doses (123 plant-min). */
      if (/^dawdle_9/.test(r.route)) {
        if (!(eb < 619)) rb.push('ends full power at bank ' + eb + ', at or above the card\'s 619 dilution trigger');
        var s8 = (r.steps || []).filter(function (st) { return st.n === 9; })[0];
        if (!s8) rb.push('no step 9 on the route'); else if (s8.bhi >= 627) rb.push('step 9 pulled the bank to the 627 top stop before the card\'s dose');
      }
      else if (r.route !== 'double_dose' && Math.abs(eb - 606) > bankTol) rb.push('ends full power at bank ' + eb + ', more than ' + bankTol + ' from 606');
      var pinS = r.typical ? (r.steps || []).filter(function (st) { return st.bhi >= 627; }) : [];
      if (pinS.length) rb.push('pinned on the 627 top stop in step ' + pinS.map(function (st) { return st.n; }).join(', '));
    }
    v.rods = { ok: rb.length === 0, name: 'the boron plan leaves the rods where a plant runs them (above the insertion limit; startup critical with bank D mid-travel; full power within 13 steps of 606, never pinned)',
      note: rb.join('; ') || ('bank ' + eb + (res.end.ril != null ? ', limit ' + res.end.ril : '') + (cx != null ? ', critical at ' + f(cx) : '')) };
  }
  /* REAL TIME (2026-12-23-develop-r). Visits that finished this walkthrough fell from 74 % (1.8.0 to 1.10.2) to 3 of 17 (1.11.x) when step 4's
   * median went from 144-205 s to 850-1677 s, and no gate read real seconds. Graded on the reading player,
   * attention stops on: 140 s a step (180 on step 9), 300 s for the one who taps every 90 s. Step 9 is included; dawdlers are not. */
  /* every warning or critical a step raises on the reading player is declared in its `expect_alarms`: an undeclared one drops the clock to 1x for the rest of the row */
  if (r.leg === 'pwr_raise_power' && r.route === 'reader') { var dcB = [];
    (r.steps || []).forEach(function (st) { (st.raised_wc || []).forEach(function (id) { if ((st.expects || []).indexOf(id) < 0) dcB.push('step ' + st.n + ' ' + id); }); });
    v.clock_kept = { ok: (r.steps || []).length > 0 && dcB.length === 0, name: 'no step raises a warning or critical its expect_alarms does not declare (it would drop the clock)', note: dcB.join('; ') || 'none' }; }
  /* and NAMED in the step's note, cautions included (2026-12-23, lane/raise4): the instant player never lit Pressurizer Pressure Low in steps 9 and 10 or, on this
   * plant, Steam Generator Pressure High in step 5; the reading player after the startup does. INJECTION raise_4_pressure_unnamed. */
  if (r.leg === 'pwr_raise_power' && r.route === 'reader') { var nmR = namedAlarms(r); if (nmR) v.named_alarms = nmR; }
  /* step 7 on the reading player: MEASURED peak +6 to +9 degF at 4 to 15 s a row, +12 to +17 with 7a's overtaken gone (6 s a row and up) */
  if (r.leg === 'pwr_raise_power' && r.route === 'reader') { var pk6 = ((r.steps || []).filter(function (st) { return st.n === 7; })[0] || {}).dref_max;
    v.dref_peak = { ok: pk6 != null && pk6 <= 13, name: 'step 7 never lets ΔREF pass +13 °F while the player reads', note: 'peak ' + f(pk6) + ' °F' }; }
  if (r.leg === 'pwr_raise_power' && /^reader/.test(r.route)) { var RSM = r.route === 'reader' ? 140 : 300, RS9 = r.route === 'reader' ? 180 : 300,
    /* 180 -> 140 on every step but the step 9 warm-up, 2026-12-23-develop-t: MEASURED longest 113 s (step 7), step 9 up to 136 s. INJECTION raise_set_uncapped. */
    rsB = (r.steps || []).filter(function (st) { return !(st.wall_s <= (st.n === 9 ? RS9 : RSM)); });
    v.real_s = { ok: (r.steps || []).length > 0 && rsB.length === 0, name: 'no step takes more than ' + RSM + ' s of real time at the speeds the card gives' + (RS9 !== RSM ? ' (step 9: ' + RS9 + ')' : ''),
      note: (r.steps || []).map(function (st) { return st.n + ':' + f(st.wall_s, 0); }).join(' ') }; }
  /* THE CAP ITSELF (2026-12-23, CI run on fafa37fb: `raise_set_uncapped` never ran a step past its time on GitHub's processor, 8 seeds). What a big set costs in time
   * depends on the ride; that the card never asks for more than 8 does not. */
  if (r.leg === 'pwr_raise_power' && r.route === 'reader') { var SC = (r.steps || []).filter(function (st) { return st.n >= 4 && st.n <= 9 && st.set_max; });
    v.set_cap = { ok: SC.length > 0 && SC.every(function (st) { return st.set_max <= 8; }), name: 'steps 4 to 9 never have the reading player tap more than 8 times in one go',
      note: SC.map(function (st) { return st.n + ':' + st.set_max; }).join(' ') || 'no set was tapped' }; }
  /* #931 (owner, 2026-12-10): no pull on the player's route is cut by the rod stop, and the climb ends in the AVG COOLANT TEMPERATURE
   * tile's green band (program +/- 5.04 degF, pwr_board_wiring tavgBand); the typical route within 4 of the program. */
  if (r.leg === 'pwr_raise_power' && res.kind === 'complete') {
    var cutP = [], cutOk = 0; (r.steps || []).forEach(function (st) { (st.cut || []).forEach(function (q) {
      /* ONE tap that did nothing is the case the card covers ("If a tap does nothing, wait a plant-minute and tap again"), on the step that says so only: MEASURED
       * step 10, seed 42 of 8, asked 1, got 0 near 102 %. A cut SET is still red, and so is a lone tap on a step without the sentence (raise_pull_at_100). */
      if (st.tap_again && q.asked === 1 && q.got === 0 && !cutOk) { cutOk++; return; }   /* one a ride: with the stop lowered to 101 % there were 2, and it read green */
      cutP.push('step ' + st.n + ': asked ' + q.asked + ', got ' + q.got + ' at ' + q.p + ' %'); }); });
    if (r.typical) v.pulls = { ok: cutP.length === 0, name: 'no rod pull on the player route is cut short by the rod stop', note: cutP.join('; ') || 'none cut' + (cutOk ? ', ' + cutOk + ' single tap(s) the card says to repeat' : '') };
    if (res.end && res.end.tref_dev_F != null) { var edg = r.typical ? 4.0 : 5.04;
      v.end_band = { ok: Math.abs(res.end.tref_dev_F) <= edg && res.end.mwe >= 98.5, name: 'the climb ends at 100 MW, inside the AVG COOLANT TEMPERATURE tile\'s green band (within ' + edg + ' degF of program)', note: f(res.end.mwe) + ' MW, ' + f(res.end.tref_dev_F) + ' degF off program, ' + f(res.end.tavg_F) + ' degF' }; }
  }
  /* a leg that PINS the bank and then trips is still pinned: the verdict above needs a finished leg (#870 review round 2, where
   * raise_no_boron_hold began tripping on hi_pzr_level at step 8 and its proof vanished) */
  if (r.leg === 'pwr_raise_power' && r.typical && res.kind !== 'complete') {
    var pinX = (r.steps || []).filter(function (st) { return st.bhi >= 627; });
    if (pinX.length) v.rods = { ok: false, name: 'the boron plan leaves the rods where a plant runs them', note: 'pinned on the 627 top stop in step ' + pinX.map(function (st) { return st.n; }).join(', ') + '; leg ended ' + res.kind };
  }
  var et = fl('early_tick');
  v.early = { ok: et.length === 0, name: 'no count row ticks while the tile AVERAGES under its target (count is the target, 807f)',
    note: et.map(function (x) { return 'step ' + x.step + ' at bank ' + x.bank + ', 30 s mean ' + x.mean30 + ' against ' + x.v; }).join('; ') || 'none' };
  var rf = fl('rewind_refused');
  if (rf.length) v.rewind = { ok: false, name: 'the walkthrough Rewind lands', note: rf[0].why };
  /* #873 critic round 2 M1: on a route that ARRIVES WARM the GOVERNOR-pinned relief must never be what ticks raise 8d
   * (OUTPUT 95) or 8f (OUTPUT 100). Without `live` the relief arms on a pinned spell earlier in the step and latches on a
   * plant since warmed (review H3: past_619 latched 8d at 94.45 MWe beside a 585.8 degF warm-up). */
  /* the typical player follows the card: raise 4 says WITHDRAW only once ΔREF no longer falls (2026-12-24) */
  if (r.leg === 'pwr_raise_power' && r.route === 'typical') { var s4 = (r.steps || []).filter(function (st) { return st.n === 4; })[0];
    v.turned = { ok: !!s4 && s4.turn_waits > 0 && !s4.fell_taps, name: 'step 4: the player taps WITHDRAW only once ΔREF has turned, as the card says', note: !s4 ? 'step never reached' : (s4.fell_taps || 0) + ' taps while it fell, ' + (s4.withdrawn || 0) + ' in all' }; }
  var OWW = ROUTES[r.leg] && ROUTES[r.leg].own_warm;
  if (OWW && OWW.routes.indexOf(r.route) >= 0) {
    var sw = (r.steps || []).filter(function (st) { return st.n === OWW.step; })[0], bad = [];
    OWW.rows.forEach(function (q) {
      var tq = sw && sw.ticks && sw.ticks[q - 1], oq = !!(sw && sw.overtaken && sw.overtaken[q - 1]);
      if (!tq) bad.push('row ' + q + ' never ticked'); else if (oq) bad.push('row ' + q + ' RELIEVED at ' + tq[0] + ' plant-min (reading ' + f(tq[1]) + ')');
    });
    v.own_warm = { ok: !!sw && bad.length === 0, name: 'step ' + OWW.step + ' rows ' + OWW.rows.join(', ') + ' tick on their own grading on a warm route, never the GOVERNOR-pinned relief',
      note: !sw ? 'step never reached' : bad.length ? bad.join('; ') : 'own ticks' };
  }
  return v;
}
function stepTable(r, head) {
  console.log(D + '    ' + head + X);
  (r.steps || []).forEach(function (st) {
    console.log(D + '      ' + ('  ' + st.n).slice(-2) + ' ' + ('       ' + st.policy).slice(-13) + '  ' +
      (st.dur_min != null ? f(st.dur_min) + ' min, done_by ' + st.by + ' @ ' + f(st.t_done_min) + ' | ' + rd(st.at_done) : 'NOT DONE | ' + rd(st.at_end)) +
      (st.pred != null ? ' | pred ' + st.pred + ' goal ' + st.goal : '') + (st.reads ? ' | reads ' + JSON.stringify(st.reads) : '') +
      (st.a_tick ? ' | 1/M row ticked ' + JSON.stringify(st.a_tick) + ' (reach bank ' + st.reach_bank + ', pred ' + st.reach_pred + ')' : '') + (st.unlock ? ' | unlock lag ' + JSON.stringify(st.unlock) + ' s' : '') + (st.relocks ? ' | RE-LOCKS ' + st.relocks : '') + (st.hidden_lock_s ? ' | hidden-locked ' + st.hidden_lock_s + ' s' : '') + (st.b_still_s != null ? ' | rate row ticked ' + st.b_still_s + ' s after the last rod motion' : '') + (st.ticks ? ' | ticks ' + JSON.stringify(st.ticks) : '') +
      (st.turn_waits ? ' | let ΔREF turn' : '') + (st.fell_taps ? ' | tapped while it fell ' + st.fell_taps : '') +
      (st.otdt_min != null ? ' | OTdT margin min ' + st.otdt_min.toFixed(3) : '') + (st.trim_from_F != null ? ' | trim ' + f(st.trim_from_F) + '->' + (st.trim_to_F != null ? f(st.trim_to_F) : '?') + ' degF' : '') + (st.taps ? ' | taps ' + st.taps : '') + (st.inserted ? ' | inserted' : '') + (st.withdrawn ? ' | withdrew ' + st.withdrawn : '') + (st.inserted_n ? ' | inserted ' + st.inserted_n : '') + (st.dmax != null ? ' | PEAKS dREF ' + st.dmin + '..' + st.dmax + ' F, Tavg max ' + f(st.tpk) + ' F, PZR ' + f(st.lvmin) + '-' + f(st.lvmax) + ' %, ADV ' + f(st.advmax) + ' %' : '') + (st.dset_max ? ' | set max ' + st.dset_max : '') + (st.letdown_reopened ? ' | letdown reopened x' + st.letdown_reopened : '') + (st.bhi != null ? ' | bank high ' + st.bhi : '') + (st.tlo != null ? ' | Tavg ' + f(st.tlo) + '-' + f(st.thi) + ' °F, power low ' + f(st.plo) + ' %' : '') + (st.entries ? ' | entries ' + st.entries + ', peak rate ' + st.peak_cool_F_hr + ' degF/hr' : '') +
      (st.prlo != null ? ' | P low ' + f(st.prlo, 0) + ' psia, subcool low ' + f(st.sclo) + ' degF' : '') + (st.ratelo != null && st.ratelo < -20 ? ' | rate tile ' + f(st.ratelo, 0) + ' (true ' + f(st.truelo, 0) + ') degF/hr' : '') + (st.raised ? ' | RAISED ' + st.raised.join(', ') : '') + (st.cleared ? ' | CLEARED ' + st.cleared.join(', ') : '') + (st.fired ? ' | fired ' + st.fired.join(', ') : '') + (st.errs ? ' | REFUSED ' + st.errs.length + 'x ' + st.errs[0] : '') + X);
  });
}
function report() {
  if (process.env.WR_NEAR && process.env.WR_NEAR !== '1') {   /* WR_NEAR=<file>: the per-step closest approaches, for a sweep script */
    var nd = []; results.forEach(function (r) { (r.leg === 'chain' ? (r.chain || []).map(function (x) { return [r.route + ':' + x.leg, x]; }) : [[r.leg + ':' + r.route + (r.mut ? ':' + r.mut : ''), r]]).forEach(function (p) {
      (p[1].steps || []).forEach(function (st) { nd.push({ job: p[0], n: st.n, named: st.named || null, raised: st.raised || null, near: st.near || {} }); }); }); });
    require('fs').writeFileSync(process.env.WR_NEAR, JSON.stringify(nd)); }
  var order = {}; jobs.forEach(function (j, i) { order[j] = i; });
  var key = function (r) { return r.leg + ':' + r.route + (r.mut ? ':' + r.mut : ''); };
  results.sort(function (a, b) { return order[key(a)] - order[key(b)]; });
  var lastLeg = null;
  results.filter(function (r) { return !r.mut && r.leg !== 'chain'; }).forEach(function (r) {
    if (r.leg !== lastLeg) { lastLeg = r.leg; console.log(B + '\n  — ' + r.leg + (ROUTES[r.leg].final ? '' : '  (PROVISIONAL: port in flight)') + ' —' + X); }
    var tag = r.leg + ':' + r.route, v = verdicts(r);
    var anyRed = Object.keys(v).some(function (k) { return !v[k].ok; });
    if (r.typical || process.env.WR_PEAKS) stepTable(r, r.route + ' route, per step (plant-minutes in the step, then the readings when Continue was pressed):');
    else if (anyRed) stepTable(r, r.route + ' (red), per step:');
    Object.keys(v).forEach(function (k) { ck(tag + ': ' + v[k].name, v[k].ok, v[k].note, tag + ':' + k); });
  });
  results.filter(function (r) { return r.leg === 'chain' && !r.mut; }).forEach(function (cr) {
    console.log(B + (cr.route === 'down' ? '\n  — chain down: the rampdown from full power, the shutdown and the cooldown on ONE plant, decay heat and all —' : cr.route === 'climb' ? '\n  — chain climb: the rampdown straight from the climb, then five plant-minutes untouched —' : /^hold/.test(cr.route) ? '\n  — chain ' + cr.route + ': the climb, the hold and the rampdown on ONE plant (#932) —' : '\n  — chain: the six legs on ONE plant then the heatup again, each offered by the last one\'s Next —') + X);
    cr.chain.forEach(function (r) {
      var tag = (/^(hold|climb|down)/.test(cr.route) ? cr.route + '_chain:' : 'chain:') + r.leg, v = verdicts(r);
      stepTable(r, r.leg + ' on the chained plant, per step:');
      Object.keys(v).forEach(function (k) { ck(tag + ': ' + v[k].name, v[k].ok, v[k].note, tag + ':' + k); });
    });
    if (cr.chain.length < cr.want) ck((/^(hold|climb|down)/.test(cr.route) ? cr.route + '_chain' : 'chain') + ': every leg reached', false, (cr.chain.length ? 'stopped after ' + cr.chain[cr.chain.length - 1].leg : 'no leg completed (the first leg stranded)'), 'chain:reach');
  });
  /* SYNTHETIC SELF-TEST of plotBandOk (#884 critic M-2), part A only: crossing 491.77, first critical bank 492 -> band [488, 495].
   * Each edge is asserted from both sides, so dropping either clause reddens a check (proven 2026-12-14: `pp >= lo` removed -> 487 red). */
  if (!FILTERED && (ALL || PART === 0)) {
    console.log(B + '\n  — plot_band SELF-TEST (no plant ride) —' + X);
    [[487, false], [488, true], [495, true], [496, false]].forEach(function (c) {
      var got = plotBandOk(c[0], 492, 491.77);
      ck('plot_band self-test: prediction ' + c[0] + ' against crossing 491.77 / first critical 492 is ' + (c[1] ? 'IN' : 'OUT of') + ' the band [488, 495]',
         got === c[1], 'plotBandOk -> ' + got);
    });
  }
  /* SYNTHETIC SELF-TEST of parseArgv (2026-12-21), part A only: the space form is read as the '=' form, and a stray or
   * value-less argument is refused rather than silently running part A. */
  if (!FILTERED && (ALL || PART === 0)) {
    [[['--leg', 'pwr_heatup'], '--leg=pwr_heatup', ''], [['--leg=pwr_heatup', '--route', 'typical'], '--leg=pwr_heatup,--route=typical', ''],
     [['--all', '--jobs', '2'], '--all,--jobs=2', ''], [['--leg'], '', '--leg (needs a value)'], [['--lge=pwr_heatup'], '', '--lge=pwr_heatup'],
     [['pwr_heatup'], '', 'pwr_heatup']].forEach(function (c) {
      var got = parseArgv(c[0]);
      ck('args self-test: ' + JSON.stringify(c[0]) + ' -> ' + (c[2] ? 'REFUSED (' + c[2] + ')' : c[1]),
         got.argv.join(',') === c[1] && got.bad.join(',') === c[2], 'parseArgv -> ' + JSON.stringify(got));
    });
  }
  /* SYNTHETIC SELF-TEST of stepPeakOver (2026-12-14), part A only: the peak verdict's comparison, from both sides of the bar. */
  if (!FILTERED && (ALL || PART === 0)) {
    [[{ thi: 593.1, peak_max: 593 }, true], [{ thi: 593.0, peak_max: 593 }, false], [{ thi: 588.3, peak_max: 593 }, false],
     [{ thi: null, peak_max: 593 }, false]].forEach(function (c) {
      var got = stepPeakOver(c[0]);
      ck('peak self-test: tile ' + c[0].thi + ' against "under about ' + c[0].peak_max + '" is ' + (c[1] ? 'OVER' : 'not over'), got === c[1], 'stepPeakOver -> ' + got);
    });
  }
  var muts = results.filter(function (r) { return r.mut; });
  if (muts.length) console.log(B + '\n  — INJECTION PROOFS (pool mutated in the child, per leg) —' + X);
  muts.forEach(function (r) {
    var m = MUTATIONS.filter(function (x) { return x.id === r.mut; })[0];
    var rr = r.leg === 'chain' ? (r.chain.filter(function (x) { return x.leg === (m.check || m.leg); })[0] || null) : r;
    var v = rr ? verdicts(rr)[m.expect] : { ok: false, note: 'the chain stopped before ' + (m.check || m.leg) };
    ck('INJECTION ' + m.id + ': ' + m.why + ' -> ' + r.route + ' "' + m.expect + '" goes RED', !!v && !v.ok && !r.blind,
       (r.tried && r.tried.length > 1 ? 'seeds ' + r.tried.join(', ') + ' ridden | ' : '') + (v ? v.note : 'check not produced'));
  });
  console.log('\n' + '='.repeat(74));
  console.log('  run_walkthrough_routes: ' + nPass + ' passed, ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)' +
    (nTracked ? '  [' + nTracked + ' tracked]' : '') + '  wall ' + f((Date.now() - wall0) / 1000, 0) + ' s');
  if (FILTERED) console.log('  FILTERED (--leg/--route): forced non-zero, never a baseline.');
  console.log('='.repeat(74) + '\n');
  process.exit(FILTERED ? 1 : (nFail > 0 ? 1 : 0));
}
