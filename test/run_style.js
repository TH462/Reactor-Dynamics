/*
 * run_style.js — the prose gate for player-facing text.
 *
 * `Blueprint/STYLE_GUIDE.md` carries 41 numbered rules. Most of them are judgement
 * and stay judgement. This runner enforces the SEVEN that a regex can decide, on the
 * two corpora the player actually reads at the board: the live PWR2 checklist pool
 * (`ui/manual_procedures.js` → `RD.MANUAL_PROCEDURES.pwr2`) and the PWR alarm-tile
 * label pairs (`layers/control/pwr_control.js`).
 *
 *   node test/run_style.js
 *   node test/run_style.js --self-test    # prove every check can actually FAIL
 *
 * WHY IT EXISTS. The style guide's first version proposed that "the review checklist
 * and search-for-banned-words are the whole enforcement mechanism, deliberately".
 * That is not how anything else in this directory works, and the precedent is the
 * owner's *(OWNER RULING, 2026-08-10: selected "Cap at 25, evict to TRAPS.md")* — a
 * cap written in prose inside the document it governs does not hold; a cap in a
 * runner does. The doc-budget runner's own header puts it plainly: gated rather than
 * written in prose for the reason that file exists.
 *
 * EVERY CHECK HERE WAS AT ZERO WHEN IT WAS WRITTEN, deliberately, and that is the
 * whole design. A gate born red teaches the next person to read past it; a gate born
 * green fails the first time someone authors the thing it forbids. The two `must`
 * sites that existed in the pool on 2026-09-03 (pwr_heatup step 8, pwr_cooldown
 * step 7) were rewritten in the same change — the constraint they stated moved into
 * the `why` block, which is where it belonged.
 *
 * WHAT IT DOES NOT SCORE, and why. The BACKLOG counts printed below the checks —
 * over-cap step texts, and the banned-word tallies across `Manuals/` — are for a
 * human to read and are kept OFF the scraped tally line, the same split
 * `run_manual_units` makes for its coverage counts. The reason is what a moving
 * number MEANS. A scored count here would move on every ordinary prose edit, and a
 * gate that cries during ordinary edits teaches the next person to update the number
 * without reading it. A scored count in `run_hr3` moves when someone adds a leak,
 * which deserves a second look. Same mechanism, opposite conclusion.
 *
 * TWO TRAPS THIS RUNNER IS SUBJECT TO, stated so the next person does not inherit a
 * claim it cannot make:
 *
 *   1. THE ALARM HALF IS A SOURCE SCAN. It reads `label_learning:` / `label_industry:`
 *      string literals out of the control module. A source scan cannot tell you a
 *      string is REACHABLE — `/\(partial\)/` once passed green on
 *      `(false ? ' (partial)' : '')` (#485). So the claim is narrow and is only ever
 *      "these are the AUTHORED strings", never "this is what the player sees".
 *   2. THE CHECKLIST HALF READS THE BUILT OBJECT, NOT THE FILE. That is on purpose:
 *      the source file also contains the retired PWR pool and the BWR pool, and the
 *      BWR pool carries closed-up percents ('power ≈ 80%'). Grepping the file scores
 *      a plant that is on hold. `RD.MANUAL_PROCEDURES.pwr2` is the shipped plant.
 *
 * The scored checks are the vague-quantifier rule (W12), the modal rule (W16), the
 * reversal rule (W17), percent spacing (N4), the bare-megawatt rule (N6) and two
 * alarm-label shape rules (U4). Everything else in the guide is marked JUDGEMENT
 * there and must stay a review conversation: do not invent a check for a rule a grep
 * cannot decide, because a check that cannot fail is worse than no check.
 */
'use strict';

var fs = require('fs');
var path = require('path');

var G = '\x1b[32m', R = '\x1b[31m', Y = '\x1b[33m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';

var SELF_TEST = process.argv.indexOf('--self-test') !== -1;
var ROOT = path.join(__dirname, '..');
var MANUAL_DIR = path.join(ROOT, 'Manuals');

// ---------------------------------------------------------------- the word lists

// W12. `approximately` is banned only WITHOUT a following number — "approximately
// 90%" is the guide's own counter-example and the reason the qualifier is here.
// 'as soon as' is a trigger (the moment X), not a quantifier: excluded 2026-12-19 (#963 letdown cue); bare 'soon' still fails.
var VAGUE = /\b(slowly|rapidly|adequate|sufficient|as necessary|as required|periodically|(?<!\bas )soon(?! as\b)|several|a few)\b|\bapproximately\b(?!\s*[~<>≈]?\s*[-+]?\d)/i;
var MODAL = /\b(shall|should|must)\b/i;
var REVERSAL = /\b(unless|except|however)\b/i;
// N4. A digit closed up against a percent sign. The board's render-time badges
// ('TRIP 25%') are exempt by scope: they are built in the wiring layer, not authored
// in the checklist pool, and two board checks assert those strings by name.
var TIGHT_PCT = /\d%/;
// N6. A bare megawatt. `MWe` and `MWt` are the only correct forms; fission power and
// core thermal power are equal ONLY at steady power.
var BARE_MW = /\d\s*MW(?![et])\b/;

// ---------------------------------------------------------------- the corpora

/* the text behind the fold: `learn` on a short step, `why` on an old one */
function details(st) { return st.learn || st.why; }
/* every string a SHORT step (`do`, RD.CklShort) draws that an old step does not have; its goal-line exempt phrases live per walkthrough in test/ckl_short/ */
function shortText(st) {
  return [].concat.apply([], (st.alarms || []).map(function (e, k) { return [['alarm' + k, e.why], ['alarm' + k + '.when', e.when], ['alarm' + k + '.own', e.own]]; })).concat([].concat.apply([], (st.do || []).map(function (d, k) { return [['do' + k, d.t], ['do' + k + '.t_1m', d.t_1m]]; })),
    (st.more_if || []).map(function (m, k) { return ['more_if' + k, m.say]; })).filter(function (q) { return typeof q[1] === 'string'; });
}
var SHORT_EXEMPT = [].concat.apply([], require('./ckl_short_view.js').files().map(function (id) { return require('./ckl_short_view.js').extras(id).exempt; }));

function loadChecklist() {
  require('../ui/manual_procedures.js');
  var pool = (globalThis.RD.MANUAL_PROCEDURES || {}).pwr2 || {};
  var steps = [];
  Object.keys(pool).forEach(function (key) {
    (pool[key].steps || []).forEach(function (st, i) {
      steps.push({ proc: pool[key].id || key, n: i + 1, step: st });
      /* A `route_alt` (#670) is the same step's text on another route: scanned as its own step, the
       * alternate's fields laid over the authored ones, so a new authoring key does not ship ungated. */
      (st.route_alt || []).forEach(function (a, k) {
        var o = {}; Object.keys(st).forEach(function (x) { if (x !== 'route_alt') o[x] = st[x]; });
        Object.keys(a).forEach(function (x) { if (x !== 'overtaken') o[x] = a[x]; });
        steps.push({ proc: pool[key].id || key, n: (i + 1) + ' (route_alt ' + k + ')', step: o });
      });
    });
  });
  return steps;
}

// Source scan — see trap 1 in the header. Pairs are read independently rather than
// zipped, because a mismatched count is not this runner's business to adjudicate.
function loadAlarmLabels() {
  var src = fs.readFileSync(path.join(ROOT, 'layers', 'control', 'pwr_control.js'), 'utf8');
  function pull(field) {
    var re = new RegExp(field + ":\\s*'((?:[^'\\\\]|\\\\.)*)'", 'g');
    var out = [], m;
    while ((m = re.exec(src)) !== null) out.push(m[1]);
    return out;
  }
  return { learning: pull('label_learning'), industry: pull('label_industry') };
}

function loadManualText() {
  return fs.readdirSync(MANUAL_DIR)
    .filter(function (f) { return /\.md$/.test(f); })
    .map(function (f) {
      return { file: f, lines: fs.readFileSync(path.join(MANUAL_DIR, f), 'utf8').split('\n') };
    });
}

// ---------------------------------------------------------------- the checks
//
// Each carries its own `inject`, which is what makes --self-test honest: the mutation
// is written next to the assertion it is meant to break, so a check that can no
// longer fail is visible here rather than in a green run six months from now.

/* `story` (#670) EXPANDS TO ITS FOUR STRINGS. Named as one field at the call sites, so the
 * expansion lives here rather than in four checks.
 *
 * IT JOINS THE PROSE CHECKS AND NOT THE IMPERATIVE ONES, and the split is deliberate. Vague
 * quantifiers, closed-up percents, bare megawatts and SI units are wrong in any player-facing
 * string, so `story` joins all four. `checklist_modal` (W16) and `checklist_reversal` (W17) scan
 * `['text']` only and state a rule about the STEP BEING AN IMPERATIVE — a narrative field is
 * past-tense reporting, where "the crew believed the valve should have shut" is correct and
 * forbidding it would be a category error. `why` is treated the same way for the same reason. */
var STORY_KEYS = ['clock', 'line', 'saw', 'knew', 'did'];   // 'line': the callout's one-line event (2026-10-10)
function stepFields(s, fields) {
  var out = [];
  fields.forEach(function (f) {
    if (f === 'story') {
      var sy = s.step.story;
      if (sy) STORY_KEYS.forEach(function (k) { if (typeof sy[k] === 'string') out.push(sy[k]); });
      return;
    }
    /* `accs` EXPANDS TO EVERY PER-ENTRY STRING THE CARD DRAWS (2026-09-25, workbench-f): the
     * lettered substep's `ask`, its done-when `label`, its own `note` and its `speed_text`.
     * Found by the lower-power bring-down: W12 scanned the STEP's `note` and never reached
     * into `accs`, so three substep notes shipped "a few" / "as soon as" under a green run —
     * the same blind spot `checklist_no_si` closed for itself at #741. Opt-in per check,
     * because the imperative rules (W16/W17) are about the step LINE and a done-when label is
     * not an imperative. */
    if (f === 'accs') {
      (s.step.accs || []).forEach(function (a) {
        ['ask', 'ask_1m', 'label', 'say', 'note', 'speed_text', 'tick'].forEach(function (k) { if (typeof a[k] === 'string') out.push(a[k]); });
      });
      shortText(s.step).forEach(function (q) { out.push(q[1]); });
      return;
    }
    if (typeof s.step[f] === 'string') out.push(s.step[f]);
  });
  return out;
}

function scanSteps(data, fields, re) {
  var hits = [];
  data.steps.forEach(function (s) {
    stepFields(s, fields).forEach(function (txt) {
      var m = txt.match(re);
      if (m) hits.push(s.proc + ' step ' + s.n + ' — "' + m[0] + '" in: ' + txt.slice(0, 90));
    });
  });
  return hits;
}

/* `checklist_why_length`'s cap and its target — see the FIVE, AIMING FOR THREE note on that check. */
var WHY_MAX_SENTENCES = 8, WHY_TARGET_SENTENCES = 5;
function whySentences(w) { return w.replace(/\b(gen|Interm)\. /g, '$1 ').replace(/\n+/g, ' ').split(/(?<=[.!?])\s+/).filter(function (x) { return x.trim().length > 1; }).length; }

var CHECKS = [
  {
    id: 'checklist_vague',
    rule: 'W12 — no vague quantifier in a checklist step',
    run: function (d) { return scanSteps(d, ['text', 'aim', 'ahead', 'ahead_label', 'idea_text', 'target', 'control', 'note', 'story', 'accs'], VAGUE); },
    /* `aim` (the step's one-line WHY, 2026-09-25) gets its OWN injection — a per-field harvest
     * needs a per-field proof, the #741 lesson on `checklist_no_si` below. So does each of the
     * four `accs` strings (workbench-f): delete any one from the harvest and its injection
     * alone reports CAN'T FAIL. */
    inject: [function (d) { d.steps[0].step.text = 'Raise pressure slowly to the program point.'; },
             function (d) { d.steps[0].step.aim = 'Pressure comes up slowly here.'; },
             function (d) { d.steps[0].step.ahead = 'Pressure comes up slowly next.'; },   // `ahead` (2026-11-12): its own injection in each check that harvests it
             function (d) { d.steps[0].step.accs = [{ label: 'Pressure steady', note: 'Wait a few plant-minutes.' }]; },
             function (d) { d.steps[0].step.accs = [{ label: 'Pressure steady', ask: 'Raise it slowly.' }]; },
             function (d) { d.steps[0].step.accs = [{ label: 'Adequate pressure' }]; },
             function (d) { d.steps[0].step.accs = [{ label: 'Pressure steady', speed_text: '10×, periodically 1×.' }]; }],
  },
  {
    id: 'checklist_modal',
    rule: 'W16 — no shall/should/must in a checklist step (the step is an imperative)',
    run: function (d) { return scanSteps(d, ['text', 'aim', 'ahead', 'ahead_label'], MODAL); },
    inject: [function (d) { d.steps[0].step.text = 'The operator must open the valve.'; },
             function (d) { d.steps[0].step.aim = 'The valve should be open before heat is added.'; },
             function (d) { d.steps[0].step.ahead = 'The valve should open next.'; }],
  },
  {
    id: 'checklist_reversal',
    rule: 'W17 — no unless/except/however in a checklist step (split into two conditionals)',
    run: function (d) { return scanSteps(d, ['text'], REVERSAL); },
    inject: function (d) { d.steps[0].step.text = 'Open the valve unless pressure is high.'; },
  },
  {
    id: 'checklist_percent',
    rule: 'N4 — a space before the percent sign (house style is 629 spaced to 12)',
    run: function (d) { return scanSteps(d, ['text', 'aim', 'ahead', 'target', 'note', 'learn', 'story'], TIGHT_PCT); },
    inject: [function (d) { d.steps[0].step.target = 'level 40%'; },
             function (d) { d.steps[0].step.aim = 'Mode 1 begins at 5%.'; },
             function (d) { d.steps[0].step.ahead = 'Level falls to 5% next.'; }],
  },
  {
    id: 'bare_megawatt',
    rule: 'N6 — never a bare MW; MWe for electrical output, MWt for thermal',
    /* EXEMPT BY EXACT PHRASE, NOT BY RELAXING THE RULE (2026-09-24, walkthrough #653 pass 2,
     * owner ruling: selections from "Take all" — "'MWe' vs the board's 'MW' (use the board's)").
     * The PWR2 board's own OUTPUT tile has no unit suffix in its formatter at all —
     * `ui/diagram/board/pwr_board_wiring.js:1469` (`imrppeh5hkb`) is `r0(IN(s).mwe_output)`, a
     * bare number; "MW" is a static label printed beside it, never "MWe" appended to the
     * reading (confirmed against the tile, not assumed). `pwr_startup` step 15's `target` quotes
     * that reading verbatim rather than the general electrical/thermal register N6 exists to
     * disambiguate — LOAD/OUTPUT on a turbine card is unambiguously electrical. The step's
     * nested `accs[].ask`/`.label` strings carry the same board-literal "MW" under the same
     * ruling; they are not listed here because `scanSteps` never reads inside `accs` (see
     * `stepFields` above) — this list is only for the top-level fields the check inspects. */
    /* #942 item 5 (2026-12-17, the same ruling): `pwr_lower_power`'s step lines, step 5's aim and
     * its LOAD/OUTPUT targets moved MWe -> MW to match the OUTPUT tile and LOAD box, which print
     * "MW" (a beginner read the two as different units). Turbine card only; nothing thermal. */
    exempt: ['Output near 10 MW',
      '15 MW, about 11 to 16 % power, is where Shutdown Part 2 trips the reactor.',
      'Output 75 MW', 'Output 50 MW; Coolant temp below 569 °F',
      'Output 30 MW; Coolant temp below 562 °F', 'Output 15 MW; Reactor power about 11 to 16 %'],
    run: function (d) {
      var self = this;
      var hits = scanSteps(d, ['text', 'aim', 'ahead', 'target', 'note', 'why', 'story'], BARE_MW)
        /* THE WHOLE FIELD MUST BE THE PHRASE (quality pass, 2026-09-24): a substring test let
         * any field whose first 90 chars merely CONTAINED it -- "OUTPUT near 10 MW, 30 MW
         * thermal" -- drop its other bare MW too. A hit ends `in: <field text sliced to 90>`, so
         * an exact tail match on a phrase under 90 chars is an exact match on the field. */
        .filter(function (h) { return !self.exempt.concat(SHORT_EXEMPT).some(function (e) { var tail = 'in: ' + e; return e.length < 90 && h.slice(-tail.length) === tail; }); });
      d.manual.forEach(function (f) {
        f.lines.forEach(function (l, i) {
          if (BARE_MW.test(l)) hits.push(f.file + ':' + (i + 1) + ' — ' + l.trim().slice(0, 90));
        });
      });
      return hits;
    },
    inject: [function (d) { d.manual[0].lines.push('The plant is rated 100 MW gross.'); },
             function (d) { d.steps[0].step.aim = 'The generator carries 10 MW from here.'; },
             function (d) { d.steps[0].step.ahead = 'The generator picks up 10 MW next.'; }],
  },
  /* THE DETAILS PARAGRAPH IS SUPPLEMENTAL CONTEXT, NOT A CHAPTER *(OWNER, 2026-09-03, #619
   * item 12: "the click to expand description is way to verbose. nobody is going to read all
   * that… This text is a supplemental description to give a little context to the player about
   * the step. they should be no more than 2 or 3 sentences.")*.
   *
   * SENTENCES, NOT WORDS, and the reason is the corpus. The owner's rule is stated in
   * sentences; a word cap was tried first and it fought the units rule — the steps that must
   * carry "1972 psi (13.6 MPa)" three times run long in three sentences and would have been
   * "fixed" by deleting the SI pairs `run_manual_units` requires. (That argument is now spent
   * on its own terms — the 2026-09-06 ruling took SI out of the checklists entirely — but the
   * split stands, because the rule the owner stated is a SENTENCE rule and this is the check
   * that enforces it. The step LINE's word cap is its own scored check below.)
   *
   * THREE, NOT FOUR (#692, 2026-09-11). It was four, with a comment arguing that "three is the
   * owner's guidance and four is where prose stops being supplemental and starts being a
   * chapter" — a gate deliberately set one rung looser than the rule it enforces. He has now
   * said 2-3 TWICE *(OWNER, 2026-09-03, #619 item 12: "they should be no more than 2 or 3
   * sentences."; OWNER, 2026-09-09 playtest sheet §B, filed as #692: "Steps shouldn't be more
   * than 2-3 sentences.")*, and a gate looser than a twice-stated owner rule is the gate being
   * wrong. Seven blocks sat in the one-sentence gap it left open and were rewritten in the same
   * change. When it binds, CUT — the reasoning belongs in the manual chapter the step cites.
   *
   * TEN, NOT THREE (2026-09-25). Raised by the owner's pick of option (c), "raise the cap", over
   * (a) fold the Background and (b) cut every Background to three *(OWNER RULING, 2026-09-25:
   * "C")*. The 2026-09-24 what / why / how format (`Blueprint/CHECKLIST_WRITING_GUIDE.md` §16)
   * adds a one-line WHY under each step's first line, and the owner adopted multi-paragraph
   * Backgrounds for `pwr_startup` steps 2 and 3 as the wording model. MEASURED with this
   * check's own splitter on `Blueprint/walkthrough_steps/02_mode3_to_mode1.md`: step 3 = 10,
   * step 2 = 8, every other step 1 to 5. Ten is the model's longest, not a round number.
   * The two 2-3 sentence quotes above are superseded for `why`, not deleted: they are the record
   * of why the cap was once three.
   *
   * FIVE, AIMING FOR THREE (2026-12-26, #815). *(OWNER, 2026-12-26: "three. Would it make sense to
   * make a target of three but 5 absolute max if necessary?")* It replaces the ten. Then, the same
   * day: "I agree with that second writer that we don't want to cut important info just to meet an
   * arbitrary length." So three is a guide: four and five are fine when the content needs them,
   * and the block below lists those steps for information, not as work to do. Over five failed until the same evening:
   *
   * EIGHT (2026-12-26). The owner approved the text of Startup Part 1 step 8, seven sentences long ("Looks good"), after asking for the missing cause: "Good but it
   * doesn't explain why warming it first protects it from being brittle." An explanation that needs the room takes it; the block below lists what is over five. WHY_MAX_SENTENCES and WHY_TARGET_SENTENCES are declared above CHECKS. */
  {
    id: 'checklist_why_length',
    rule: 'W-detail — a step\'s details paragraph is supplemental context: at most ' + WHY_MAX_SENTENCES + ' sentences',
    run: function (d) {
      return d.steps.filter(function (s) { return typeof details(s.step) === 'string'; })
        .map(function (s) {
          return { s: s, n: whySentences(details(s.step)) };
        })
        .filter(function (r) { return r.n > WHY_MAX_SENTENCES; })
        .map(function (r) {
          return r.s.proc + ' step ' + r.s.n + ' — ' + r.n + ' sentences: ' + details(r.s.step).slice(0, 90);
        });
    },
    inject: function (d) {
      d.steps[0].step.learn = 'One. Two. Three. Four. Five. Six. Seven. Eight. Nine sentences is one too many.';
    },
  },
  /* THE STEP LINE'S WORD CAP, SCORED (#692, 2026-09-11). `Blueprint/STYLE_GUIDE.md` W2 caps a
   * step's instruction line at TWENTY WORDS and has done since the guide was written. Nothing
   * enforced it: the count was printed in the BACKLOG block below, unscored, on the argument
   * quoted in this runner's header — that a moving number teaches the next person to update it
   * without reading it.
   *
   * THAT ARGUMENT WAS WRONG HERE, and the measurement is what says so. The backlog number went
   * 0 of 61 (at authoring) to 8 of 67 to 46 of 67 to 55 of 89 across four authoring passes, and
   * the guide's own prose still claimed "0 of 61 shipped step texts exceed 20 words" on the day
   * #692 was filed. An unscored count did not get read; it got inherited. The owner reported the
   * symptom himself twice — "Many steps are too wordy. The step text and the info text."
   *
   * WORDS, NOT SENTENCES, and that is the whole point of having both checks. Measured on the
   * pool the day #692 was filed: 0 of 85 step lines exceeded three sentences and 54 of them
   * exceeded twenty words, longest 58 (`pwr_heatup` step 10). The sentence rule was already
   * satisfied by a pool the owner was reading as too wordy, because a 58-word instruction can
   * be three sentences. The sentence cap governs the DETAILS paragraph; this governs the LINE.
   *
   * WHITESPACE SPLIT, deliberately naive, matching the backlog counter it replaces so the two
   * numbers cannot disagree. "1615 psi" is two words and "AVG COOLANT TEMPERATURE" is three;
   * the cap is a reading-length budget, not a token count, and a tile name genuinely costs the
   * reader three words. When it binds, move the displaced clause to `note` (which renders under
   * the active step) or to `target` — not into the `why`, which has its own cap. */
  {
    id: 'checklist_text_words',
    rule: 'W2 — a step\'s instruction line is at most 20 words (move the rest to note/target)',
    run: function (d) {
      return d.steps.filter(function (s) { return typeof s.step.text === 'string'; })
        .map(function (s) { return { s: s, n: words(s.step.text) }; })
        .filter(function (r) { return r.n > 20; })
        .map(function (r) {
          return r.s.proc + ' step ' + r.s.n + ' — ' + r.n + ' words: ' + r.s.step.text.slice(0, 90);
        });
    },
    inject: function (d) {
      d.steps[0].step.text = 'Press AUTO under Steam dump until its status reads PRESS, ' +
        'then lower Steam dump Setting box fifty pounds at a time all the way down to 120 psi.';
    },
  },
  /* NO SI IN THE LIVE CHECKLIST *(OWNER RULING, 2026-09-06: "DO not include SI. There will be
   * an option to switch between imperial and SI but i dont think thats been implemented yet.")*.
   * The board prints no SI anywhere, and both readability reviews found the "(15.41 MPa)" pair
   * doubling the densest lines in a 42-character column (Blueprint/CHECKLIST_WRITING_GUIDE.md
   * §6). Every player-facing string of the pwr2 pool, including the generated done-when labels
   * and the leg-level prose the picker draws. `run_manual_units` cannot gate this: it only
   * asks that an SI value HAVE a US partner, so a pool with no SI passes it trivially. */
  {
    id: 'checklist_no_si',
    rule: 'U-ruling — no SI unit in any player-facing checklist string (board is US; SI toggle not built)',
    run: function (d) {
      var SI = /\b(MPa|kPa)\b|°C\b/;
      var hits = [];
      function chk(where, s) { if (typeof s === 'string' && SI.test(s)) hits.push(where + ' — "' + s.match(SI)[0] + '" in: ' + s.slice(0, 80)); }
      var pool = (globalThis.RD.MANUAL_PROCEDURES || {}).pwr2 || [];
      pool.forEach(function (p) {
        ['title', 'purpose', 'outcome'].forEach(function (k) { chk(p.id + '.' + k, p[k]); });
        (p.route_alt || []).forEach(function (a, i) { chk(p.id + '.route_alt' + i + '.outcome', a.outcome); });
        (p.prereq || []).forEach(function (s, i) { chk(p.id + '.prereq' + i, s); });
        (p.ideas || []).forEach(function (s, i) { chk(p.id + '.ideas' + i, s); });
        (p.cautions || []).forEach(function (s, i) { chk(p.id + '.caution' + i, s); });
        (p.precond || []).forEach(function (c, i) { chk(p.id + '.precond' + i, c.text); });
      });
      d.steps.forEach(function (s) {
        ['text', 'aim', 'ahead', 'ahead_label', 'idea_text', 'note', 'why', 'learn', 'target', 'wait_hint', 'speed_text'].forEach(function (k) { chk(s.proc + ' step ' + s.n + '.' + k, s.step[k]); });
        // the incident walkthrough's narrative block (#670) — four strings on the card, bound by
        // the ruling exactly as `why` is. It is prose ABOUT a plant, which is where an "(11 MPa)"
        // is most likely to be written without thinking.
        if (s.step.story) STORY_KEYS.forEach(function (k) { chk(s.proc + ' step ' + s.n + '.story.' + k, s.step.story[k]); });
        /* BOTH per-entry strings (#741). `label` is the done-when; `ask` is the lettered
         * substep's INSTRUCTION, added for the #741 display and drawn on the card exactly like
         * the label — so it is player-facing and bound by the same 2026-09-06 ruling. A new
         * authoring key that the harvester does not know about ships ungated, which is how the
         * panel came to print "(116 degC)" while this check stayed green (#670 S-10).
         * `note` and `speed_text` (walkthrough-step-format project) are the SAME trap in the
         * same shape: two more per-entry strings the card draws verbatim, so they get the same
         * harvest line as `ask` rather than trusting the step-level `note` scan above to reach
         * into `accs`, which it does not — an array is not a string and `chk` no-ops on one. */
        (s.step.accs || []).forEach(function (a, j) {
          chk(s.proc + ' step ' + s.n + '.accs' + j, a.label);
          chk(s.proc + ' step ' + s.n + '.accs' + j + '.ask', a.ask);
          chk(s.proc + ' step ' + s.n + '.accs' + j + '.tick', a.tick);
          chk(s.proc + ' step ' + s.n + '.accs' + j + '.say', a.say);
          chk(s.proc + ' step ' + s.n + '.accs' + j + '.ask_1m', a.ask_1m);
          chk(s.proc + ' step ' + s.n + '.accs' + j + '.note', a.note);
          chk(s.proc + ' step ' + s.n + '.accs' + j + '.speed_text', a.speed_text);
        });
        shortText(s.step).forEach(function (q) { chk(s.proc + ' step ' + s.n + '.' + q[0], q[1]); });   /* the short form's own fields (2026-12-24) */
        /* THE WATCHDOG'S WORDS (WATCHDOG_SPEC §9): `say` (both registers) and `fix` are drawn verbatim in the instructor's comment, bound by the same
         * no-SI ruling. INJECTION (2026-12-20): '2235 psi (15.41 MPa)' in heatup.heater_auto's say.learning -> red. */
        (s.step.watch || []).forEach(function (w) {
          chk(s.proc + ' step ' + s.n + '.watch ' + w.id + '.say.learning', w.say && w.say.learning);
          chk(s.proc + ' step ' + s.n + '.watch ' + w.id + '.say.industry', w.say && w.say.industry);
          chk(s.proc + ' step ' + s.n + '.watch ' + w.id + '.fix', w.fix);
        });
        if (s.step.overtaken) { chk(s.proc + ' step ' + s.n + '.overtaken', s.step.overtaken.text); chk(s.proc + ' step ' + s.n + '.overtaken', s.step.overtaken.label); }
      });
      return hits;
    },
    /* THE INJECTION PLANTS THE SI IN AN `ask` (#741 quality pass). It used to plant it in
     * `target`, which meant the harvest line for the NEW key was not covered by the check's own
     * self-test: the `ask` line could be deleted outright and `--self-test` still reported
     * "CAN FAIL", because `target` alone kept it able to fail. Proven: with the ask harvest
     * removed, the old inject still self-tested green. A per-field harvest needs a per-field
     * injection or the newest field is the one nothing proves. */
    inject: [function (d) {
      d.steps[0].step.accs = [{ label: 'Load target set to 50 MWe',
                                ask: 'Set Load to 50 MWe at 11.14 MPa.' }];
    }, function (d) { d.steps[0].step.do = [{ t: 'Hold Primary pressure at 11.14 MPa.', rows: [0] }]; },
       function (d) { d.steps[0].step.do = [{ t: 'x', t_1m: 'Hold 11.14 MPa.', rows: [0] }]; },
       function (d) { d.steps[0].step.alarms = [{ id: 'pzr_pressure_low', why: 'because the pressure is below 11.14 MPa.' }]; },
       function (d) { d.steps[0].step.more_if = [{ say: 'Steam pressure is over 7.03 MPa.' }]; },
       function (d) { d.steps[0].step.accs = [{ label: 'x', tick: 'Primary pressure at 11.14 MPa' }];
    }, function (d) { d.steps[0].step.aim = 'Steam pressure holds at 7.03 MPa here.'; },
       function (d) { d.steps[0].step.ahead = 'Steam pressure falls to 7.03 MPa next.'; }],
  },
  /* THE NARRATIVE BLOCK IS FOUR LINES, NOT FOUR PARAGRAPHS (#670 Phase 1).
   *
   * `checklist_why_length` does not reach `story` and should not: the two answer different
   * questions (the plant lesson vs. what happened that morning) and share no budget. But the
   * story block sits ABOVE the numbered instruction and is ALWAYS drawn — it is not behind the
   * details fold — so its length is paid on every step of an incident walkthrough, which is the
   * same argument that made F2 load-bearing at #660 item 3. TWO sentences per field, half the
   * `why` cap, because there are four of them: a step whose four narrative fields each ran to
   * the `why` cap would put eight sentences over the instruction.
   *
   * PER FIELD, not per block, so the cap cannot be gamed by moving prose from `did` into `knew`
   * — each line has its own job and a long one means the wrong material is in it. `clock` is
   * counted like the rest even though it is a timestamp: a `clock` long enough to trip this is
   * carrying narrative that belongs in `saw`.
   *
   * When it binds, CUT. The long-form account lives in `Manuals/08_ACCIDENT_TMI.md` and the step
   * cites it. */
  {
    id: 'checklist_story_length',
    rule: 'W-story — an incident step\'s narrative field is at most 2 sentences (it is drawn above the instruction, always)',
    run: function (d) {
      var hits = [];
      d.steps.forEach(function (s) {
        if (!s.step.story) return;
        STORY_KEYS.forEach(function (k) {
          var v = s.step.story[k];
          if (typeof v !== 'string') return;
          var n = v.replace(/\n+/g, ' ').split(/(?<=[.!?])\s+/)
            .filter(function (x) { return x.trim().length > 1; }).length;
          if (n > 2) hits.push(s.proc + ' step ' + s.n + '.story.' + k + ' — ' + n + ' sentences: ' + v.slice(0, 90));
        });
      });
      return hits;
    },
    inject: function (d) {
      d.steps[0].step.story = { clock: '04:00', saw: 'One. Two. Three sentences is a paragraph.',
                                knew: 'Short.', did: 'Short.' };
    },
  },
  {
    id: 'industry_label_case',
    rule: 'U4 — an Industry alarm label is a terse board legend: upper case throughout',
    run: function (d) {
      return d.labels.industry.filter(function (s) { return /[a-z]/.test(s); })
        .map(function (s) { return 'label_industry: "' + s + '"'; });
    },
    inject: function (d) { d.labels.industry.push('Pressurizer Pressure Low'); },
  },
  {
    id: 'label_vague',
    rule: 'W12 — no vague quantifier in an alarm label, either register',
    run: function (d) {
      return d.labels.learning.concat(d.labels.industry)
        .filter(function (s) { return VAGUE.test(s); })
        .map(function (s) { return 'label: "' + s + '"'; });
    },
    inject: function (d) { d.labels.learning.push('Feedwater Flow Adequate'); },
  },
];

// ---------------------------------------------------------------- run

function build() {
  return { steps: loadChecklist(), labels: loadAlarmLabels(), manual: loadManualText() };
}

function words(s) { return s.trim().split(/\s+/).filter(Boolean).length; }

console.log('\n' + B + 'STYLE GUARD' + X + D + '  — Blueprint/STYLE_GUIDE.md, the rules a regex can decide' + X);
console.log(D + '  corpora: RD.MANUAL_PROCEDURES.pwr2 · layers/control/pwr_control.js labels · Manuals/*.md' + X + '\n');

if (SELF_TEST) {
  // Prove each check fails on its own injected violation, then that it passes clean.
  var selfFailed = 0;
  CHECKS.forEach(function (c) {
    var clean = build();
    var okClean = c.run(clean).length === 0;
    /* `inject` may be an ARRAY (2026-09-25): one injection per harvested field that needs its own
     * proof, and EVERY one must fire. The pool objects are shared across builds (require cache),
     * so each injection runs on a snapshot of step 0 that is put back afterwards. */
    var firedDirty = [].concat(c.inject).every(function (inj) {
      var dirty = build();
      var st0 = dirty.steps[0] && dirty.steps[0].step, saved = st0 ? JSON.parse(JSON.stringify(st0)) : null;
      var nMan = dirty.manual[0] ? dirty.manual[0].lines.length : 0;
      inj(dirty);
      var fired = c.run(dirty).length > 0;
      if (st0) { Object.keys(st0).forEach(function (k) { delete st0[k]; }); Object.keys(saved).forEach(function (k) { st0[k] = saved[k]; }); }
      if (dirty.manual[0]) dirty.manual[0].lines.length = nMan;
      return fired;
    });
    var ok = okClean && firedDirty;
    if (!ok) selfFailed++;
    console.log((ok ? G + 'CAN FAIL' : R + 'INERT  ') + X + '  ' + c.id +
      D + '  (clean: ' + (okClean ? 'green' : 'ALREADY RED') + ' · injected: ' + (firedDirty ? 'red' : 'STILL GREEN') + ')' + X);
  });
  console.log('\n' + B + '─'.repeat(42) + X);
  console.log(B + (selfFailed ? R + 'SELF-TEST: INERT CHECKS' : G + 'SELF-TEST: OK') + X +
    '  ' + CHECKS.length + ' checks, ' + selfFailed + ' failed');
  console.log(D + 'A self-test result is NOT a baseline — it says the harness can detect something, not that the corpus is clean.' + X);
  process.exit(selfFailed ? 1 : 0);
}

var data = build();
var failed = 0;

CHECKS.forEach(function (c) {
  var hits = c.run(data);
  if (hits.length) {
    failed++;
    console.log(R + 'FAIL' + X + '  ' + B + c.id + X + '  ' + D + c.rule + X);
    hits.slice(0, 8).forEach(function (h) { console.log('        ' + h); });
    if (hits.length > 8) console.log(D + '        …and ' + (hits.length - 8) + ' more' + X);
  } else {
    console.log(G + 'PASS' + X + '  ' + B + c.id + X + '  ' + D + c.rule + X);
  }
});

// ---------------------------------------------------------------- the backlog
//
// Printed for a human, kept OFF the scraped tally — see the header. These are known
// debts against rules the guide states, not regressions.

var over = data.steps.filter(function (s) { return s.step.text && words(s.step.text) > 20; });
var longest = data.steps.reduce(function (a, s) {
  return (s.step.text && words(s.step.text) > words(a.step && a.step.text || '')) ? s : a;
}, { step: { text: '' } });

function manualCount(re) {
  var n = 0;
  data.manual.forEach(function (f) { f.lines.forEach(function (l) { if (re.test(l)) n++; }); });
  return n;
}

console.log('\n' + D + '  backlog (reported, not scored — the guide states these rules and the corpus does not yet meet them):' + X);
/* The step-line word count is SCORED since #692 (`checklist_text_words`). It stays printed here
 * because the DISTRIBUTION is what an author needs — "0 over cap, longest 20" and "0 over cap,
 * longest 11" are very different pools and the pass/fail line cannot say which one you have. */
console.log(D + '    step texts over the twenty-word cap (W2 — now SCORED above): ' + over.length + ' of ' +
  data.steps.filter(function (s) { return s.step.text; }).length +
  ' · longest ' + words(longest.step.text) + ' words (' + longest.proc + ' step ' + longest.n + ')' + X);
/* The DETAILS paragraph's word count, unscored — the scored half counts sentences (see the
 * `checklist_why_length` note). Reported because "3 sentences" and "short" are not the same
 * claim: a step carrying three US/SI pressure pairs runs long inside the cap, and that is the
 * corpus telling you the units rule and the brevity rule are pulling against each other. */
var whys = data.steps.map(function (s) { return details(s.step); })
  .filter(function (w) { return typeof w === 'string'; });
var whyW = whys.map(function (w) { return words(w); });
console.log(D + '    step details (why) word count: mean ' +
  Math.round(whyW.reduce(function (a, b) { return a + b; }, 0) / (whyW.length || 1)) +
  ' · longest ' + Math.max.apply(null, whyW.concat([0])) +
  ' · over 80 words: ' + whyW.filter(function (w) { return w > 80; }).length +
  ' of ' + whyW.length + X);
/* #815: three is a guide. Four and five are fine when the content needs them; listed for information, not as a backlog. */
var whyOver = data.steps.filter(function (s) { return typeof details(s.step) === 'string' && whySentences(details(s.step)) > WHY_TARGET_SENTENCES; });
console.log(D + '    step details (why) with more than ' + WHY_TARGET_SENTENCES + ' sentences (a guide; fine up to ' + WHY_MAX_SENTENCES + ' when the content needs it): ' + whyOver.length + ' of ' + whyW.length +
  whyOver.map(function (s) { return '\n      ' + s.proc + ' step ' + s.n + ': ' + whySentences(details(s.step)); }).join('') + X);
console.log(D + '    Manuals/ lines carrying a modal (W16): ' + manualCount(MODAL) +
  ' · a reversal (W17): ' + manualCount(REVERSAL) +
  ' · a vague quantifier (W12): ' + manualCount(VAGUE) + X);
console.log(D + '    the voice rule itself is not here and cannot be: threading technical, accessible and concise is judgement.' + X);

console.log('\n' + B + '─'.repeat(42) + X);
console.log(B + (failed ? R + 'STYLE GUARD: FAILED' : G + 'STYLE GUARD: OK') + X +
  '  ' + CHECKS.length + ' checks, ' + failed + ' failed');
console.log(D + 'OK means no banned construction was authored. It says nothing about whether the prose is any good.' + X);
process.exit(failed ? 1 : 0);
