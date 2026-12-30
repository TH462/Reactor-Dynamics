# Writing a walkthrough in the short form

**Status: technique, not authority.** The ruling is in `RULINGS.md` (owner, 2026-12-24): the short form replaces the long one, on
the desktop and on the phone. Lower Power (`pwr_lower_power`) is the worked example. The code is `RD.CklShort`, end of
`ui/manual_procedures.js`; the card is `cklShortDo`, `cklShortHead`, `cklFoldNow` (the phone's fold) and `cklShortMore` in `ui/app.js`.

## Which files you may touch

One helper per walkthrough, each in its own folder. Touch only:

| File | What |
|---|---|
| `ui/manual_procedures.js` | your walkthrough's steps, nothing else |
| `test/ckl_short/<procedure id>.js` | your exceptions (new file; copy `pwr_lower_power.js`) |
| `test/run_walkthrough_routes.js` | your walkthrough's routes and injections only |
| `test/run_all.js` | only the count of a route part you added an injection to |

If a check or the form itself must change, say so in your report. Do not change it in your folder: seven others use it.

## What the card looks like

- **Goal, one quiet line ("Takes about ..." and the suggested time warp), numbered actions, rules (if any), the lines that come with the plant (`more_if`), "Expected alarms" (if any), the buttons, More information, the feedback line.**
- **There are no separate checks: the action is the check** (owner, 2026-12-26: "We could just make the check a part of the workstep."). Every row in `accs` belongs to one action (`CklShort.home`), and that action's sentence says
  what the row asks for: "Press OPEN under Accumulator. It then reads ARMED, and Water left 100 %." Two waits are two actions. Every number in the sentence comes from the row.
- **The phone's fold** (owner, 2026-12-26: "On the phone we could hide the completed worksteps to save room"). The finished worksteps before the one in work stand in one line, "1 to 3 done"; a tap shows them, and it is shut again at the
  next step. One that is finished behind the one in work stays in its place. Nothing to write for it. `verify_ckl_fold_ui.js` holds it.
- **Circle and X** (owner, 2026-12-26: "Only the in work workstep should have a circle."). Left of the number, in room that is always kept: an open circle on the one workstep in work, which is the highlighted one; a circle with an X when all its checks hold; nothing on the others. The number always stays.
  In work is the first numbered action not finished (`CklShort.work`), so one that falls out again is in work again and later ones keep their X. While a `fix` has to be done first, the circle is on that line. A rule that is due lights yellow; the circle stays on its action. A row that counts shows its count at the right end of the action's first line.
- **A condition that holds while the player waits is a sentence of that wait** (`cond`, written with `COND`): "Wait for Primary pressure to read 665 psi. Keep Subcooling above 20 °F." The sentence is yellow while it is out of range. "Keep" for a reading the player steers, "Leave" for a number already typed.
- **One action is marked.** Entries that share a row and have no `until` are marked together, because the board cannot tell them apart.
- **On a phone the closed step is "Step 2 of 5" and under it the marked action, two lines at most.** Words in brackets, "(CONTROL column)", are left to the
  open step. `run_ckl_short` fails on an action that needs three lines at 360 px: about 80 characters, fewer with many capitals. "press Enter" counts as
  "press Enter or Set". Too long: shorten it, or make two actions of it.
- **"Press Continue" is said once**, beside the button. Do not write it in an action.
- **The same press, the same words:** "Type N in BOX and press Enter." (never "into"); "Wait for READING to read N."; "Check READING reads N.". A place
  goes in brackets. A recovery is an action of its own, or a `fix` when the layer can read that it is needed (`spray_auto`, `heater_auto`). The phone's closed
  line shows only the first of the marked actions, so put the one that does the job first, not "Check ...", "Close ..." or "Press SLOW" alone (`run_ckl_short` fails on it).
- A number and its unit stay on one line, and "plant-minute" and "1.0e-8" keep whole. The card does that; write a plain space.
- **More information stands under the buttons** (owner, 2026-12-26: "You could put more info below the continue bar"). It is open at first; closed, it stays closed on every later step and visit until it is opened (`rd_more_open`). A press on it scrolls nothing, so Continue stays where it is. "scroll for more" shows whenever the button row covers something, or the line "More information" is under the panel's edge.
- **Its text has one home: `RD.CKL_LEARN` in `ui/manual_procedures.js`**, one list per walkthrough in step order, and is written as one story from step to step. `aim`, `why` and the notes are gone from the short steps, and `run_ckl_short.js` refuses a note. **Plant times have one home too: `RD.CKL_TAKES`**, drawn as "Takes about N plant-minutes" under the goal; measure a new number on the typical ride, the routes gate holds it.

## The fields

A step is short when it has `do`.

| Field | What it is | Drawn |
|---|---|---|
| `text` | the goal, one line | top line |
| `do: [{ t, rows }]` | one action per entry. `rows`: every check-off row the action is for, counted from 0 | numbered list; the one for now is marked |
| `do[].proves: [rows]` | the rows this action says, where `rows` cannot tell: without it a row belongs to the last action that lists it and is no rule and no `fix`. "Leave it alone" after "Wait for ..." is the usual case | the X |
| `do[].cond: { t, rows, quiet }` | a condition of the wait; `t` stands word for word in the action. `quiet`: on the phone's line only while it is out of range | yellow when out of range |
| `do[].hl`, `hl_when` | the controls outlined while the action is marked, and their cue. On the action itself, never in a table by place | the outline |
| `do[].until: { p, op, v }` | the reading that shows a one-time action is done | the mark moves on |
| `do[].fix: true` | with `until`: puts a broken limit right. Say what is wrong, then the press: "RATE reads above 5. Type 5 in RATE and press Enter." | only while needed, never once Continue is lit |
| `do[].block` | set by `RD.CKL_BLOCK`: a trip block the plant took off. On top, before every line but "going in"; the clock goes to 1× | on top, marked Now |
| `do[].sd` | set by `RD.CKL_SD`, never by hand: the shutdown rods are going in, short, or going back out. The first line of the card, before every other; Continue waits for it. A new walkthrough that needs them out gets a row in that table | on top, marked Now |
| `do[].when: { p, op, v }`, or a list of them (all must be true) | makes the entry a **rule**: "do this if" (below). With `fix`: drawn only while true | under the numbered list, no number, lit while true |
| `do[].until.latch: true` | once reached while the action's own row is open, the action is done for the rest of the step (Startup 10: the rate falls back when the rods stop). For the rods: `down: 16`, so many steps lower, or `pred_1m: true`, the 1/M prediction when there is one | the mark moves on and stays |
| `do[].after_s`, `do[].still_s` | a rule says nothing before that many plant-seconds of the step, or before the rods have been still that long. `rules` must say so in words | the rule stays unlit |
| `do[].line` | the words on the closed phone line, for a rule, or for an action that points at something only the open card shows ("the rule below") | phone only |
| `do[].wait_s` | plant-seconds to wait after a set, on the entry whose words the count replaces (the pace, or a `fix`) | "Wait a plant-minute: 40 of 60 plant-seconds." while the layer counts (`do_wait`) |
| `do[].after_done` | a parameter: the entry applies only once the action whose `until` reads it has been done in this step (Raise Power: the plant lowered the Load that was typed) | with `when` |
| `do[].n`, `do[].deg` | on a rule or `fix` that moves the rods or HX SPLIT (`hx: true`): the number it asks for, minus for INSERT or lower; or the ΔREF it counts from. The count starts when that many are done, or three real seconds after the last one. `run_ckl_short` compares them with the words | not drawn |
| `trip_ok` (on the walkthrough) | true: a reactor trip ends nothing here (Cooldown). A number: up to that step (Heatup 2). Play it to the end after a SCRAM before you set it | no red box, Continue as usual |
| `do[].t_num`, `do[].num` | said instead of `t` when the layer has the number: `{ p, from, plus, else }`, the reading when the step opened plus `plus`, or `else` below `from` (Lower Power 1) | in the action |
| `do[].turn: true` | on a rule for a low ΔREF: it says nothing while ΔREF still falls. It speaks when ΔREF is 0.5 °F above its lowest, or has made no new low for 60 plant-seconds. For a load increase after which ΔREF comes back by itself. No walkthrough uses it now: Raise Power's range is wide enough without it | the rule stays unlit |
| `do[].until: { turn: true, latch: true }` | the same reading, as "done" for an action such as "wait until ΔREF is no longer falling" | the mark moves on and stays |
| `do[].hold: true` | a rod rule that ends at a reading: "If ΔREF is below −7.0, hold WITHDRAW until it reads above −3.0, then let go." The number to let go at is 1 to 4 °F inside the range, and the condition carries it as `off`: the rule stays lit until then. No count, no wait, no pace | lit from its number until the reading passes `off` |
| `accs_from: { 3: [null, 0, 1, 2] }` | on a step whose checks changed: for a save with 3 checks, the old place of each check now | an old save keeps its ticks on the right checks |
| `num: { p, plus, box, step: 1 }` with `p` = `box` | a dose off the player's own number: "Type {num} in the BORON box ... That is 10 ppm lower." It counts from the reading the `drop` check opened with | the number itself |
| `do[].band: true` | the numbered wait beside a continuous action | the wait, with nothing ringed |
| `stand: {t, read, out: {p, lo, hi}, lim, watch}` | THE CONTINUOUS ACTION, as the card heads it (a "standing order" until 2026-12-26, and still in code comments; `RULINGS.md`): what the player keeps in range through the whole step. Its lines are the step's `when` rules, with every row in `rows`. `from`, `after_s`, `hi_done`, `hi_from`, `hi_to`: when it, or its upper limit, begins and ends. `near`: yellow from that reading on. `lead: true`: a due line goes before every `fix` except `slow` and `first` (`first: 'cold'`: before WITHDRAW only, for OPEN under Letdown), whatever Load reads, and speaks while Continue is lit | its own block over the worksteps with its own open circle: in range (green), on its way out (yellow), out of range (yellow, the due line first, the worksteps step back). A phone draws only the line that is due or next |
| `do[].over: true` | a rule drawn in place of the next one, only while it is the marked line ("The plant lowered Load ...") | |
| `hl_watch` | an offer: `S.trimWatch` keeps the gauges the check's own actions name (`S.WATCH` has the words). The order adds its gauge itself; with Continue lit nothing is marked | the gauge's outline |
| `do[].slow: true` | the action or `fix` that asks for SLOW beside the rods. Until SLOW is lit the clock stays at 10× or less (`_slowRods`) | "Press SLOW beside the rods." |
| `do[].pace: true` | one line for all rules of the step: how many taps, how long to wait. A rule with `pace: false` has its own | last of the rules, lit with them |
| `rules` | the few words over the rules, "While you wait" if left out | over the rules |
| `do[].t_1m` | said instead of `t` while the 1/M plot has a prediction. `{pred}` is the prediction, `{stop}` is `reach_1m` steps short of it | in place of `t` |
| `alarms` | the expected alarms (below) | between the actions and Rewind step / Continue |
| `accs[].tick` | the row as a reading, at most 9 words, never an order | the phone's "Still needed: ..."; not on the card |
| `accs[].exact: true` | with `cmd` and `p`: the press alone does not tick the row, its own reading does, a moment later. For a row whose number the card names whole (BORON 680) | nothing |
| `accs[].drop: { p, by }` | the row is met when `p` reads `by` below what it read when the step opened; the press alone does not tick it. For "Lower the BORON target by 10 ppm" (Hold Power 1: `by: 5`). The start value is saved | nothing |
| `accs[].hold_s` | plant-seconds the row's own reading must stay in range, without a break, before the tick (Raise Power 5: ΔREF within ±5.0 for 300). A gauge outside for 2 plant-seconds or less does not restart the count. With `latch: true` the tick then stays | the card counts it |
| `accs[].now`, `accs[].release` | never written by hand: they come from the table `RD.CKL_NOW` (below) | the tick goes off again |
| `accs[].keep: true` | a limit that only has to stay true | through its action |
| `more_if: [{ p, op, v, say }]` | a line over the buttons, from the first time the board reads that to the end of the step; begin it with "If" | only while the Instructor's rules are off, or always with `own: true` (no rule says it) |
| `RD.CKL_LEARN` (not a step field) | background | under the buttons, in More information |
| `wait_speed`, `speed_text`, rows' own | the suggested time warp (below) | under the goal |

**Not drawn:** `target`, `control`, `label`, `pair`. A row's `ask` and `ask_1m` must be deleted. `run_ckl_short` fails on any
field it does not know, so nothing disappears silently.

**`pair`** (heatup 10, raise power 3, cooldown 4) is the line of two live readings with "rising" or "falling". The chart still
stacks those two traces. The readings are on the board, except the target temperature behind ΔREF, which the board shows only
as the difference. What is lost is the word "rising" or "falling" beside the numbers. If a step tells the player to act on a direction,
say it in the action ("until SUBCOOLING MARGIN stops falling").

## Rules: what the player does only if a gauge reads something

"If ΔREF is below −7.0, hold WITHDRAW until it reads above −3.0, then let go." is not the next step in a list, so it has no number. Example, Raise Power 3:

```
do: [{ t: 'Type 100 in LOAD and press Enter.', rows: [1, 2, 3, 4], until: { p: 'load_cmd_mwe', op: '~', v: 100, tol: 0.5 } },
     { t: 'Keep ΔREF between −7.0 and +7.0 while OUTPUT climbs to 90 MW.', rows: [3, 4], band: true, out: { p: 'tavg_tref_dev_c', lo: -3.917, hi: 3.917 } },
     { t: 'If ΔREF is below −7.0, hold WITHDRAW until it reads above −3.0, then let go.', hold: true, rows: [3, 4], when: { p: 'tavg_tref_dev_c', op: '<', v: -3.917, off: -1.639 },
       line: 'ΔREF went below −7.0. Hold WITHDRAW until it reads above −3.0, then let go.' }],
```

- A rule that holds is lit, with the pace, and is the closed phone line. When none holds, the numbered action is marked; with no numbered action
  left for the row, the line says "Wait for this check: ...". A needed `fix` comes before a rule. If two rules hold, the first in the list wins.
- **`line` stands alone**: the reading, the button, how many, how long to wait, in two lines at 360 px. The player may never open the step.
- `rows` says when the rule may speak. In Raise Power 3 the rod rules wait until RATE, LOAD and BORON are typed.
- **A number can be typed wrong.** The action that types it lists every later row of its step, with an `until` on the exact number, so the card asks again until the board reads it. An action whose `until`
  the board has not shown in this step never gets the done mark (`do_ever`). MEASURED before: LOAD 20 for 30 ticked row 0 and tripped the reactor 39 plant-minutes on. Give the slip a ride in `run_ckl_phone_line_c`.
- **The way back goes on every row that can be open when it is needed**, also the first ones of a holding step (Raise Power 5: ΔREF drifts out of its range while the player is away).
- The words over the rules say what to do when none is lit: "Below 577 °F, leave the rods alone. Otherwise:". One form for all rules: "If the water is above 584 °F, tap INSERT 3 times."
- `v` is the edge between two readings of the gauge: −7.0 °F on a tile with one decimal is −7.05 °F, −3.917 °C. The check compares it with the words.
- A rule may light the moment the step opens. Add `load_cmd_mwe` when the load has to be typed first (Lower Power 2), and `after_s` when the gauge lags (Cooldown 11: COOLDOWN
  RATE needs 10 plant-minutes. MEASURED without it: HX SPLIT raised after 1 plant-minute, then the rate went past −90 °F/hr). A press the row cannot do without is a `fix`, which comes before a rule (SPRAY in Cooldown 11).
- Conditions read gauges and controls, never the true state. The layer steadies a gauge (`_shortWhen`): it must be true for 3 plant-seconds, and go back
  by a margin (0.5 °F) for 3 more. MEASURED, conditions changing in one plant-minute, worst of six rides: 3 (5 where the rods reach the top), against 69 read bare. What the player sets acts at once.
  A gauge that is not in `WHEN_BAND` is read bare: add it there first.
- Lighting a rule changes colours only, so nothing moves. Never put a rule's words in a line that comes and goes.
- `test/run_ckl_phone_line.js` plays Raise Power and Hold Power by the closed line alone, `_b` plays Startup, Lower Power, Shutdown and Cooldown. Give a walkthrough with new rules its ride there.

## Which checks must be true now: `RD.CKL_NOW`

A check on what the player sets, or on a level that has to stand, goes off again when it is no longer true, and Continue with it. A check on
something that happened stays. The table `RD.CKL_NOW` (`ui/manual_procedures.js`, above `RD.CklShort`) says which is which. Every row with `<`, `<=`, `>` or `>=`, and every `drop`, needs
an entry, or `run_ckl_now` fails. Bands (`~`) hold by themselves and need none, and neither does a press without a reading.

**The key** is the walkthrough, then the step counted from **1**, then the reading:

| Key | When |
|---|---|
| `mwe_output` | the step has one row on that reading |
| `'power_pct<'` | two rows on one reading, with different signs: add the sign |
| `'mwe_output>=49.5'` | two rows on one reading with the same sign: add the row's number too |

The longest key that fits is used. **The value** is one of three:

| Value | Meaning |
|---|---|
| `true` | what the player sets, or an exact reading: judged as it reads |
| a number | a noisy gauge: ticked at the row's own number, let go at this one. It lies on the far side of the row's number, at least five sigma away (ticks at 49.5 MW, lets go at 48.5) |
| a sentence | the tick stays, and this is why. `START`, `PEAK` and `EVENT` are the three usual reasons |

```
pwr_raise_power: { 2: { tavg_tref_dev_c: PEAK }, 3: { 'mwe_output>=49.5': 48.5, 'mwe_output>=89.5': 88.5 }, 4: { mwe_output: 96.5 } }
```

Changing a row's `v` changes a key that carries the number, so change both. Adding or removing a step moves the step numbers here too.
A walkthrough whose number of steps changes also needs `remap`, `{ old number of steps: [new step for each old one, from 0] }`, or a saved game opens on the wrong step.

## Steps

1. Read your walkthrough's steps, and its entries in `ROUTES` and `MUTATIONS` in `test/run_walkthrough_routes.js`.
2. For each step write `text`, then `do`, then a `tick` on every row, then delete every `ask` and `ask_1m`.
   - The key goes with the typing: "Type 75 in LOAD and press Enter." is one action. "Press Enter." alone fails the check.
   - A repeated action ("If ..., tap INSERT 3 times.") is a rule, with a numbered action beside it that says when to stop.
   - The mark stays on an action with `until` until the board shows it done. An action without `until` shares the mark with the others of its row.
   - An `until` that is already true when the step starts draws the action as done before the player has done anything. Check it at the step's own start.
   - `rows` of a `fix` lists every row during which it must come first, and the kept row itself.
   - **Never use `until` on a noisy reading** (ΔREF, COOLDOWN RATE, STARTUP RATE, a level): the action flickers on and off. Use `when`, which is
     steadied. Use `until` on what the player sets: RATE, LOAD, a mode, a valve position. One exception: `until` on a level or a flow is safe when that action is the
     only one for its row, because then there is no other action for the mark to jump to.
   - Keep an order in the words the route reads: "Press SLOW, then hold WITHDRAW until ...", "above +5.0, tap INSERT" with "once for each
     degree away from 0, at most 8". `READS` and `FACE` in the route runner list them.
   - "Type 15 in LOAD" needs an `until` at 15 (`load_cmd_mwe` for LOAD, `load_rate_mwe_min` for RATE, `feed_asked_pct` for SG FEED): the check compares the two.
   - A pace used by two rules is one `pace` entry with the rows of both. The route joins the actions of a row, so it still reads the pace.
   - A substep letter ("If 10a is already ticked ...") means nothing in this form: ticks have no letters. The mark already moves on by itself.
   - An order in a note that has nothing to do with the goal ("If LETDOWN reads ISOLATED, press OPEN ...") is an action with `fix`
     (it shows only while the board needs it; with `when` it also waits for its row to be the one the player is on), or a `more_if` line. A `more_if` line is not drawn while the Instructor's rules are on, so use it
     only for what the Instructor also says. It is not a `known` sentence: the player would miss it.
3. **Expected alarms.** The step's `alarms` list, `{ id, why, when, own, maybe, held, if_on, by_scram, while, keeps_speed }`, is the only place for them. The card draws it
   between the actions and the Rewind step / Continue row, never in the fold, and the alarm list marks the same alarms "Expected". Do not name an expected alarm in a goal, an action or a note.
   - `id` is the alarm's id in `pwr_control.js`; the name comes from there. `why` is the reason it is normal; `when` stands before it ("at 350 °F").
   - Alarms that come together for one reason are one group: only the first entry has `when` and `why`, the next ones have neither. `own` is one short
     sentence that is true for that alarm only. Do not say when it goes out unless it goes out in this step.
   - `maybe`: "possible", some runs only. `if_on`: an earlier step or walkthrough left it on; its line shows only in a run where it is on.
     Without either, every healthy route must have the alarm on during the step.
   - **A trip or a fault can raise the same alarm.** `held` (and `if_on`): it stands from before; a raise in this step is not the expected one. `by_scram`: only
     while the reactor is tripped by the player's own SCRAM. `while: { p, op, v, of }`: only while that reading (less `of`) is on the good side; take the number from
     healthy rides. A limit the player can exceed (a rate, subcooling) is never on a list. After a trip or safety injection the step does not list, no alarm is expected until Rewind or a new start. `run_expected_alarms.js` holds this with mistakes and faults.
   - An alarm that stays on is listed again in each later step where it stands, or its mark goes away at Continue while it is still on.
   - `keeps_speed`: this alarm does not take the clock back to 1×. That is a second question: an expected alarm without it still does.
   - An alarm only a mistake raises is not expected. An action, a rule or a `more_if` line says what to do then, and the fold does not name it.
   `run_walkthrough_routes.js` compares every healthy ride with the lists (`named_alarms`), and an injection per list must go red.
   `WR_ALARMS=<file>` writes what each step raised, for a new walkthrough.
4. **Time warp.** The card says "Suggested time warp: 10×." It follows the row the player is on: the row's `speed_text`, else its `wait_speed`, else the
   step's `speed_text`, else the step's `wait_speed`. At 1× it says nothing, unless the clock runs faster than that: then "Suggested time warp: 1×."
   Nothing below it moves when it changes. The longest one counts against the word limit, so shorten a
   long `speed_text`. A step with `moving_speed` must have a `speed_text` that says so ("5× while the rods move, then 10×.").
   Do not change a `wait_speed`: it runs the clock.
5. Do not touch `p`, `op`, `v`, `tol`, `hold`, `cmd`, `label`, or the order of the rows.
6. `node tools/ckl_short_cmp.js <base commit> <procedure id>`: grading must read "the same". Then read every "lost?" sentence: put it on the
   face, leave it behind More, or decide the player does not need it and list it in your report.
7. `node test/run_ckl_short.js`. It reports each sentence behind More that has an order or a limit. Put it on the face and delete it
   from the note, or list it in `known`. Expect three or four `known` sentences a step (`why` is full of limit words).
8. If an injection of your walkthrough changes `ask`, change it to change `do`: find the action by its words, never by its place. The run
   stops with "must change `do`, not `ask`" until you do. An injection that stops is not a red check: read its output once.

## Your file, `test/ckl_short/<procedure id>.js`

`module.exports = function (h) { return { over, known, name, exempt, breaks }; };` Keys are step numbers. All fields are optional.
- `over: { 5: 78 }`: words allowed over 70, with a comment that says why.
- `known: { 2: [[sentence, reason, words the face must say]] }`: the whole sentence. The words may be a list. Change either and it is reported again.
- `name: { p: ['NAME ON THE BOARD', function (v) { return shown; }] }`: a reading `NAME` in `run_ckl_short.js` lacks. `h.F` is °C to °F.
- `exempt: [goal lines that print "MW" as the turbine card does]`, for `run_style`.
- `breaks: [{ name, check, step, run: function (x) { change x.s } }]`: your own injections. `check` is one of words, rows, numbers,
  hidden, readable, kept, taps, lost, alarmList, twoLines, first. They share one line of output, so the count in `run_all.js` does not move.

## Route policies

The route runner reads a short step's actions as the rows' `ask`, and nothing behind More. `FACE` says what each policy needs on the face;
a card without it stops the run and names the policy.
- Read off the face: `load_stair`, `to_band`, `hold`, `hold_count`, `approach`, `level`, `tap_until`, `pulses`, `pull_plot`, `pull_count`,
  `hold_until`, and the `from_text` of a `when`.
- A rule a policy used to read out of a `note` (Raise Power's LETDOWN line, its "type 100" and "set LOAD to ..." recoveries) must be an action or a
  `more_if` line. Left behind More it stops the run.
- What the background text claims ("under about 593 °F", "Stop at ...") is still measured. If you delete such a sentence, its check goes too,
  and the part's count in `run_all.js` drops: say which one in your report.
- Play their own numbers: `default`, `observe`, `seq`, `when`, `final`, `block_when`, `feed_fill`. If such a step says "tap INSERT 8 times",
  put `taps: 8` in its route entry, after checking that the route plays 8.
- A new policy: an entry in `FACE` and a fixture in `run_ckl_short.js`.

Example, for Raise Power's LETDOWN rule (the layer's name for the reading is `letdown_open_lit`, not `letdown_isolated`):
`{ t: 'LETDOWN reads ISOLATED, PRESSURIZER LEVEL above 20 %. Press OPEN.', rows: [5], fix: true, when: [{ p: 'letdown_open_lit', op: '<', v: 0.5 }, { p: 'pzr_level_pct', op: '>', v: 20.5 }] }`

## What to run

`export NODE_PATH=/Users/development/dev/Reactor_Dynamics/node_modules`. While working: `node test/run_walkthrough_routes.js --leg=<procedure id>`
(it ends non-zero because it is filtered; read the FAIL lines). After the last change, with `node test/run_all.js --only a,b`:

| Walkthrough | Route parts | Checklist parts |
|---|---|---|
| `pwr_heatup` | `_f`, `_c` | `run_checklist_pwr2`, `_b`, `_e` |
| `pwr_startup` | the plain one, `_c`, `_j` | `run_checklist_pwr2`, `_b`, `_e` |
| `pwr_raise_power` | `_b`, `_g`, `_j`, `_c` | `run_checklist_pwr2`, `_b`, `_c` |
| `pwr_hold_power` | `_h`, `_c` | `run_checklist_pwr2`, `_b` |
| `pwr_grid_day` | `_k` | `run_checklist_pwr2`, `_b` |
| `pwr_pressure_control`, `pwr_sg_level` | `_i` | `run_checklist_pwr2`, `_b` |
| `pwr_shutdown` | `_e`, `_c` | `run_checklist_pwr2`, `_b` |
| `pwr_cooldown` | `_e`, `_d`, `_c` | `run_checklist_pwr2`, `_b`, `_d` |

Always: `run_ckl_short.js`, `run_ckl_now.js`, `run_ckl_phone_line.js`, `verify_ckl_short_ui.js`, `run_checklist.js`, `run_style.js`, `run_manual_controls.js`, `run_manual_units.js`,
`run_procedures_stack.js`. The other checklist parts and the eight `run_instructor_rules_*` parts are split by topic, not by walkthrough:
the person who merges runs them all once.

## Traps

- **Never cut important information from a step to reach a length.** This covers all step text: the goal line, the numbered actions, the checks and More (`aim`, `note`, `why`). A reason, a term's explanation or something the player must do stays. For `why`, three sentences is a guide, four and five are fine when the content needs them, above five fails (`Blueprint/RULINGS.md`, #815).
- A reading the layer cannot read (`sg_pressure_mpa`; the right one is `steam_pressure_mpa`) is never met and says nothing. `run_ckl_short` checks it.
- An action such as "Keep going until ..." that lists a kept row leaves a dark Continue and nothing to do. Give the kept row a `fix`, or no action.
- An injection on a route where nothing happens passes. Look at the route's own output first.
- The stored text says "press Enter". On a phone the card draws "press Enter or Set". Do not write "or Set".
- Any browser you start needs `--mute-audio` and must be headless.
- On the phone, the closed line shows the marked action, the `fix` action of a broken limit, or "Still needed: ..." when the limit has none.
- Look for `FAIL` lines, not only for the last line, and compare each part's count with `run_all.js`: a count that drops is a check that stopped running.
