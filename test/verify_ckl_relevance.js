/* verify_ckl_relevance.js — THE CHECKLIST LIST DESCRIBES THE PLANT THE PLAYER IS IN (#606).
 *
 * Owner playtest, 2026-09-02: "when I started up in mode 5 the mode 5 checklist was greyed
 * out but some where white."
 *
 * The Checklists tab greys a procedure whose entry conditions the live plant does not meet
 * and prints the gate ("Requires RCS temperature near 547 degF"). The verdict itself was
 * always right — measured at Mode 5, only the heatup grades ready. What was wrong is WHEN it
 * was computed: `cklMenuKey` was `engineKey | active procedure id`, and NEITHER changes when
 * the player resets the plant to a different initial condition, so the list built at the
 * default hot_full_power boot survived the switch to Cold Shutdown verbatim — the Mode 5
 * heatup greyed, the at-power legs white, every gate sentence describing a plant that no
 * longer existed.
 *
 * IT NEEDS A BROWSER, which is why it is its own runner and not a check in
 * run_checklist_pwr2. The stale value lived in a closure variable in ui/app.js that Node
 * cannot reach, the rank itself was correct at both ends, and a source scan of either would
 * have read as working. The only thing that can see it is the rendered list before and after
 * the switch.
 *
 * THE DISCRIMINATOR IS THE FLIP, not the Mode 5 reading. Booting straight to
 * ?init=cold_shutdown builds the list once, correctly, and passes on the defect — so this
 * drives the player's own path: boot at the default Hot Full Power, read the list, then pick
 * Cold Shutdown (Mode 5) in the Plant & Mission window and read it again. Measured on the
 * pre-fix build, the second read is byte-identical to the first.
 *
 * SINCE #818 (owner ruling 2026-10-01) THE SIDE TAB AND ITS GREYING ARE GONE: the list is Main
 * Menu -> Walkthroughs, which loads each leg's own starting condition and grades nothing. The
 * #606 grey/white checks went with their subject; the order checks read the Main Menu; every
 * section after them starts its walkthrough through a route a player still has (see the
 * helpers). The file keeps its name because run_all keys its baseline on it.
 *
 * Run: node test/verify_ckl_relevance.js
 */
'use strict';
var path = require('path');
var http = require('http');
var fs = require('fs');

var ROOT = path.join(__dirname, '..');
var PORT = 9700 + Math.floor(Math.random() * 40);
var C = { green: '\x1b[32m', red: '\x1b[31m', dim: '\x1b[2m', bold: '\x1b[1m', off: '\x1b[0m' };
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  var ok = !!cond;
  if (ok) nPass++; else nFail++;
  console.log((ok ? C.green + '  PASS' : C.red + '  FAIL') + C.off + '  ' + name +
    (note ? C.dim + '  — ' + note + C.off : ''));
}

var MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
             '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
             '.md': 'text/plain', '.ico': 'image/x-icon' };

/* START FREE PLAY THE WAY A PLAYER DOES (#816): Free Play is a category pane of the Main Menu
 * now — the first view is a list — and its Start asks before replacing a plant that has run, so
 * a second press confirms. Drives the real buttons; no deep link. */
async function startFreePlay(page) {
  if (!(await page.isVisible('[data-mfree]'))) await page.click('[data-mmode="free"]', { timeout: 4000 });
  await page.click('[data-mfree]', { timeout: 4000 });
  var armed = await page.evaluate(function () {
    var b = document.querySelector('[data-mfree]'), ov = document.getElementById('missionOverlay');
    return !!b && b.getAttribute('data-armed') === '1' && !!ov && !ov.hidden;
  });
  if (armed) await page.click('[data-mfree]', { timeout: 4000 });
}
/* THE WALKTHROUGH LIST IS THE MAIN MENU'S (#818, owner ruling 2026-10-01): the side panel's
 * Walkthroughs tab is gone, so every start below goes through a route a player still has.
 *   startFromMenu  - Main Menu -> Walkthroughs -> Start. Loads the leg's OWN starting condition
 *                    first (`from`), so it is used only where that IC is the one the section had
 *                    already loaded - the start is then equivalent to the old in-place one.
 *   startAsItSits  - the Manual's Procedures (live) page, the Walkthrough button. Starts on the
 *                    plant as it sits, no reset - the old tab's semantics, and the only player
 *                    route left to a walkthrough whose entry conditions the plant does not meet. */
async function openWalkthroughList(page) {
  var open = await page.evaluate(function () { var o = document.getElementById('missionOverlay'); return !!o && !o.hidden; });
  if (!open) await page.click('#mainMenuBtn', { timeout: 4000 });
  await page.waitForTimeout(250);
  await page.click('[data-mmode="walkthroughs"]', { timeout: 4000 });
  await page.waitForTimeout(250);
}
async function closeMenu(page) {
  var open = await page.evaluate(function () { var o = document.getElementById('missionOverlay'); return !!o && !o.hidden; });
  if (open) await page.click('#missionClose', { timeout: 4000 });
}
async function startFromMenu(page, id) {
  await openWalkthroughList(page);
  var sel = '#missionOverlay [data-wtstart="' + id + '"]';
  await page.click('#missionOverlay [data-wtopen="' + id + '"]', { timeout: 4000 });
  await page.click(sel, { timeout: 4000 });
  /* every Start asks twice once the plant has run (#816) — the second press confirms */
  var armed = await page.evaluate(function (s) {
    var b = document.querySelector(s), ov = document.getElementById('missionOverlay');
    return !!b && b.getAttribute('data-armed') === '1' && !!ov && !ov.hidden;
  }, sel);
  if (armed) await page.click(sel, { timeout: 4000 });
}
async function startAsItSits(page, id) {
  await page.click('#manualBtn', { timeout: 4000 });
  await page.click('#manualNav [data-msec="procedures"]', { timeout: 4000 });
  await page.waitForTimeout(300);
  await page.click('#manualContent [data-checklist="' + id + '"]', { timeout: 4000 });
}
/* The Main Menu's walkthrough list as the PLAYER sees it, in drawn order. */
function readMenu(page) {
  return page.evaluate(function () {
    return [].map.call(document.querySelectorAll('#missionOverlay [data-wtrow]'), function (r) {
      return { id: r.getAttribute('data-wtrow') };
    });
  });
}

(async function () {
  var srv = http.createServer(function (rq, rs) {
    var u = decodeURIComponent(rq.url.split('?')[0]); if (u === '/') u = '/index.html';
    var f = path.join(ROOT, u);
    fs.readFile(f, function (e, d) {
      if (e) { rs.writeHead(404); rs.end(); return; }
      rs.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      rs.end(d);
    });
  });
  await new Promise(function (r) { srv.listen(PORT, r); });

  var playwright = require('playwright');
  var browser = await playwright.chromium.launch({ headless: true });
  var page = await browser.newPage();
  var url = 'http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2';

  try {
    /* ---- 1. the default boot: Hot Full Power (Mode 1) ---------------------------------- */
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await startFreePlay(page);                  // Free Play, the engine's own default IC
    await page.waitForTimeout(2500);
    await openWalkthroughList(page);
    var atPower = await readMenu(page);
    await closeMenu(page);
    /* THE #606 GREYING CHECKS WENT WITH THE TAB (#818). The side list greyed a leg whose entry
     * conditions the live plant did not meet and printed the gate; the Main Menu list does not
     * grade (its Start loads each leg's own starting condition), so "heatup grey at Mode 1",
     * "the list re-grades on the plant switch" and the two Mode 5 grey/white checks lost their
     * subject and were removed with it. What survives is what the Main Menu still claims: the
     * list is populated, in the operating-cycle order, the same at every plant, incident last. */
    ck('Mode 1 boot: the Main Menu walkthrough list is populated',
       atPower.length >= 5, atPower.length + ' rows');
    /* ---- 2. the player switches to Cold Shutdown (Mode 5) ------------------------------ */
    /* Through the Plant & Mission window, which is the only path a player has to a different
     * initial condition. A fresh load lands on that window, so reloading IS the player's
     * gesture — what matters to the defect is that the engine does not change across it. */
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await page.click('[data-mmode="free"]');
    await page.waitForTimeout(200);
    await page.click('[data-minit="cold_shutdown"]');
    await page.waitForTimeout(200);
    await startFreePlay(page);
    await page.waitForTimeout(3000);
    await openWalkthroughList(page);
    var mode5 = await readMenu(page);
    await closeMenu(page);

    /* THE ORDER IS THE OPERATING CYCLE *(OWNER, 2026-09-02, #606: "the checklists should be
     * in a logical order. ie, starting in mode 5 it should start with mode 5 to mode 3 and end
     * with mode 3 to mode 5")*.
     *
     * The within-category tiebreak was `title.localeCompare`, and these titles begin with the
     * mode they START FROM — so "Mode 3, Hot Standby -> Mode 1" sorted above "Mode 5, Cold
     * Shutdown -> Mode 3" and STARTUP listed its second leg first; POWER inverted the same way
     * ("load rampdown" above "power ascension"); SHUTDOWN was right by luck. Measured pre-fix:
     * startup, heatup, lower_power, raise_power, shutdown, cooldown.
     *
     * The expected sequence is written out LITERALLY rather than read back off the pool,
     * because reading it off the same array the renderer sorts by would assert nothing. It is
     * the pool's declaration order, which run_checklist_pwr2 independently gates against the
     * `next` chain — so if this list and that chain ever disagree, one of the two reddens. */
    /* the two warm-ups head it (OWNER, 2026-12-24: "Offer the two short ones first"); the cycle follows in order */
    var CYCLE = ['pwr_pressure_control', 'pwr_sg_level', 'pwr_heatup', 'pwr_startup', 'pwr_raise_power', 'pwr_hold_power', 'pwr_grid_day', 'pwr_lower_power',
                 'pwr_shutdown', 'pwr_cooldown'];
    var order = mode5.map(function (r) { return r.id; });
    ck('the list runs the two warm-ups, then the plant operating cycle: Mode 5 -> Mode 3 first, Mode 3 -> Mode 5 last',
       order.join(',') === CYCLE.join(','), order.join(' -> '));
    ck('and the same order at Mode 1 — it is a STANDARD order, not one recomputed from the plant',
       atPower.map(function (r) { return r.id; }).join(',') === order.join(','),
       atPower.map(function (r) { return r.id; }).join(' -> '));

    /* ---- 3. a greyed row is still startable, and says why ------------------------------ */
    /* WARN, NEVER BLOCK (owner ruling 2026-08-06) *(and OWNER, 2026-09-02: "you should still
     * be able to click on the non relevant checklist but it should say its not applicable to
     * the current mode at the top")*. The cooldown is the honest subject: it is greyed at
     * Mode 5 because the plant is already cold. */
    await startAsItSits(page, 'pwr_cooldown');   // the Manual's Walkthrough button: no reset (#818)
    await page.waitForTimeout(2500);
    var banner = await page.evaluate(function () {
      var log = document.querySelector('#cklLog');
      var cau = log ? log.querySelector('.m-caution') : null;
      return { running: !!log, text: cau ? cau.textContent : null };
    });
    /* ---- 4. the running checklist fills its column, and owns the only scroller ---------- */
    /* #612, owner playtest 2026-09-03: "the right column scroll window should go to the bottom of
     * the column. There is currently an unused black space below it." #607 moved the running
     * checklist into the CHECKLISTS pane, which is a plain content-sized `.tabpane` — so it never
     * got the height treatment `.tabpane.instructor` has had since the transcript needed it.
     * Measured before the fix at 1600x950: the pane ended 189 px short of the viewport and the log
     * was capped at 456 px by `.ckl-log { max-height: 48vh }`.
     *
     * The threshold is a BAND, not the measured number: the gap is padding plus the tools card's
     * own chrome, so pinning 19 px would re-red on any spacing change. 60 px is comfortably below
     * the 189 px defect and comfortably above the chrome. */
    var lay = await page.evaluate(function () {
      var log = document.getElementById('cklLog');
      /* the run lives in the INSTRUCTOR pane since #660 item 15 — measure the pane that holds it */
      var pane = log ? log.closest('.tabpane') : null;
      var chain = [], el = log;
      while (el && el !== document.documentElement) {
        var ov = getComputedStyle(el).overflowY;
        if ((ov === 'auto' || ov === 'scroll') && el.scrollHeight > el.clientHeight + 1) chain.push(el.id || el.className);
        el = el.parentElement;
      }
      var r = pane ? pane.getBoundingClientRect() : null;
      return { gap: r ? Math.round(window.innerHeight - r.bottom) : null,
               logH: log ? log.clientHeight : 0, scrollers: chain };
    });
    ck('the running checklist reaches the bottom of its column (#612)',
       lay.gap !== null && lay.gap < 60,
       'gap below the pane: ' + lay.gap + ' px (was 189 before the fix); log ' + lay.logH + ' px');
    /* A GUARD, NOT EVIDENCE. Measured: this passes on the PRE-FIX build too — `.tab-body`'s
     * content happened to fit, so the second scroller the layout permits never materialised.
     * It is kept because a nested scroller is what would make the log's saved scroll position
     * meaningless (only the log's is restored), and nothing else would notice. It can only ever
     * catch a FUTURE regression; it is not proof that anything was fixed. */
    ck('GUARD: the log is the only scroller in the column (#612 — passes pre-fix too; one step drawn may need none, #660)',
       lay.scrollers.length <= 1,
       lay.scrollers.length ? lay.scrollers.join(' > ') : 'none scrollable');

    ck('a walkthrough whose entry conditions are unmet still STARTS when clicked (warn, never block)', banner.running);
    ck('and it names the mode the plant is actually in, at the top',
       !!banner.text && /Not applicable in Mode 5, Cold Shutdown/.test(banner.text),
       banner.text ? banner.text.slice(0, 80) : 'no caution banner');
    /* #606 adjacent (2026-09-05): the detail line under that headline printed the raw param and
     * SI-only numbers — "wants tavg_c ≈ 286, reads 50.2" — and, once it went through the criteria
     * formatter, the 8 °C band came out as 46 °F (the temp converter's +32 on a DIFFERENCE). The
     * cooldown's entry row is Tavg near 547 °F on a 122 °F plant, so the line must read US-first,
     * name no internal, and put the band at 14 °F. */
    var detail = banner.text ? banner.text.replace(/\s+/g, ' ') : '';
    /* THE SI PAIRS CAME OUT OF THIS ASSERTION (#670 operator pass 2, S-10), and nothing else did.
     * It used to require "within 14 °F (8 °C) of 547 °F (286 °C)". The owner's 2026-09-06 ruling
     * retired the pair from live checklists, so the parenthesised halves went.
     *
     * THE FORM MOVED AGAIN AT #653 product defect 3 (2026-09-11): a tolerance is arithmetic the
     * player has to do, so `fmtPredicate` now prints the two ENDS — "AVG COOLANT TEMPERATURE 532
     * to 561 °F". Every claim this check was written for survives and is pinned HARDER, not
     * refitted, and the tolerance trap is the reason:
     *
     *   the ±8 °C band, converted as a DIFFERENCE and applied to 547 °F  ->  532 to 561 °F
     *   the same band run through the `temp` converter's +32 (the bug)   ->  501 to 593 °F
     *
     * so the endpoints discriminate the defect at least as sharply as the old "14 °F" did, and
     * they additionally pin the ANCHOR, which the old form carried in a separate clause. What is
     * NOT asserted any more is the literal word "within" — that was the thing the owner's own
     * reviewers objected to, so pinning it would have been pinning the defect. VERIFIED against
     * the OLD behaviour as HR10 requires: the pre-#653 render is
     * "within 14.4 °F of 547 °F", which this regex REJECTS (no "532 to"), so this is a
     * statement about the new form and says so. */
    ck('...and the detail line is player-facing: US-only, no raw param, the 8 °C tolerance drawn as a 532-561 °F BAND',
       /* the label is the TILE's word since #653 pass 3 (PRED_DISPLAY: AVG COOLANT TEMPERATURE, not Tavg) */
       /wants AVG COOLANT TEMPERATURE 532(\.\d)? to 561(\.\d)? °F, reads 12\d(\.\d)? °F/.test(detail) &&
       !/tavg_c/.test(detail) && !/°C|MPa/.test(detail),
       detail ? detail.replace(/^.*?—/, '').slice(0, 120) : 'no banner text');
    /* ---- 3b. THE ENTRY BANNER NEVER RETURNS MID-CHECKLIST (#614) ----------------------- */
    /* Owner playtest 2026-09-03: "the not applicable to this mode warning… erroneously appears
     * in the middle of the mode 5-3 checklist when it gets to mode 4. This should only appear
     * when first opening a checklist and should never appear in the middle of a checklist."
     *
     * THIS WAS THE SCROLL BOUNCE. `precond` are ENTRY conditions — the heatup's are `tavg_c < 95`
     * and friends, true of the cold plant you start on and false the moment you heat it — so a
     * banner rendered from LIVE verdicts vanished and reappeared as the plant crossed
     * Mode 5 -> 4 -> 3, changing the panel's height under the reader every time.
     *
     * DRIVABLE: until #823 (2026-11-02) pwr_heatup's first step was an observation already true
     * on a Mode 5 boot, so `step_index` left 0 with no plant driving at all. It is now the pump
     * start, so the fixture below presses ON first; one command, then the same advance. */
    await page.click('[data-ckl-stop]').catch(function () {});
    await page.waitForTimeout(400);
    await startFromMenu(page, 'pwr_heatup');   // reloads cold_shutdown, the IC this section is on
    await page.waitForTimeout(3500);
    /* EVERY STEP WAITS FOR CONTINUE since #660 item 16. SINCE #823 (2026-11-02) THE OPENING STEP
     * IS THE PUMP START, with the cold-state checks as its rows: it no longer satisfies itself, so
     * the fixture presses ON the way the player does (the button inside the RCP card's ON tile,
     * `imrsjy1m9g`, pwr_board_wiring: set_rcp running) and waits for RCP FLOW above 90 % to light
     * Continue (MEASURED at 1x: about 12 plant-s after the press). This page has no `&dev=1`. */
    await page.evaluate(function () {
      var tile = document.querySelector('[data-item="imrsjy1m9g"]');
      var btn = tile && (tile.matches('button') ? tile : tile.querySelector('button'));
      if (btn) btn.click();
    }).catch(function () {});
    await page.waitForSelector('.wt-continue:not([disabled])', { timeout: 60000 }).catch(function () {});
    await page.click('.wt-continue:not([disabled])').catch(function () {});
    await page.waitForTimeout(800);
    var run = await page.evaluate(function () {
      var log = document.getElementById('cklLog');
      return { banner: !!(log && log.querySelector('.m-caution')),
               idx: (window.__lastCklIdx === undefined ? null : window.__lastCklIdx),
               /* one step is drawn at a time (#660 item 15): the header carries the index */
               stepno: log ? ((log.querySelector('.ckl-stepno') || {}).textContent || '') : '',
               active: log ? !!log.querySelector('.ckl-active') : false };
    });
    var stepNo = +(/Step (\d+)/.exec(run.stepno) || [0, 0])[1];
    ck('the heatup advanced off step 0 on its own (the fixture is not vacuous)',
       run.active && stepNo > 1, '"' + run.stepno + '", active step present');
    /* A GUARD, NOT EVIDENCE — and the distinction cost a rewrite to see. The heatup's
     * preconditions are MET at Mode 5, so "no banner" is true here on the pre-fix build too;
     * this cannot fail on the defect it was written for. The discriminating test would need the
     * plant driven ACROSS a mode boundary mid-checklist (Mode 5 -> 4 is where the owner saw it),
     * which nothing in this harness can do — three attempts at driving a live advance failed.
     * What it does catch is a future change that starts rendering the banner unconditionally. */
    ck('GUARD: no entry banner mid-checklist (#614 — vacuous here; the heatup enters with its ' +
       'preconditions met, so this passes pre-fix too)',
       run.banner === false, run.banner ? 'a .m-caution banner is present mid-checklist' : 'none');

    /* ---- 3c. NO WALKTHROUGH DRAWS A CAUTION BLOCK — THE RULING, PINNED (#755 item 2) --------
     *
     * ⚠ THIS SECTION USED TO ASSERT THE OPPOSITE, AND ITS SUBJECT IS GONE. #653 product defect 1
     * was that `pr.cautions` rendered in exactly one place — `mProcCard`, the Manual tab's browse
     * card — so every caution on every leg was off-screen from the moment the walkthrough started;
     * two checks here then pinned the heatup's three cautions being DRAWN, collapsed, and opening
     * to reach "100 °F per hour". On 2026-09-14 the owner's own authored walkthrough source
     * (`Blueprint/WALKTHROUGH_STEPS_OWNER.md`) carried no caution block at all and #755 item 2
     * removed the `cautions` array from all seven pwr2 legs. A check cannot assert the presence of
     * content the author has deleted, so those two go with it — 29 checks to 28.
     *
     * WHAT REPLACES THEM IS A PIN ON THE RULING, NOT A HOLLOW ABSENCE. It reads the RENDERED panel
     * exactly as its predecessors did and reddens the moment any pwr2 leg authors a caution again,
     * which is the only way the removal can be undone by accident. Discriminating by construction:
     * restoring `cautions` to `pwr_heatup` in ui/manual_procedures.js reds it and prints the
     * summary text. It says NOTHING about the renderer, which now has no live subject in this
     * pool — if the owner rules cautions back in, this check inverts and the #653 pair above is
     * what should come back, not a rebanding of this one. */
    var caut = await page.evaluate(function () {
      var log = document.getElementById('cklLog');
      var sum = log && log.querySelector('[data-ckl-cautions]');
      return { sum: sum ? sum.textContent.replace(/\s+/g, ' ').trim() : null,
               lines: log ? log.querySelectorAll('.ckl-caut-l').length : 0 };
    });
    ck('no caution block is drawn on a running walkthrough — the #755 item 2 ruling, pinned',
       caut.sum === null && caut.lines === 0,
       caut.sum ? 'a caution summary is back: "' + caut.sum + '" · ' + caut.lines + ' lines'
                : 'none drawn, and the pwr2 pool authors none');

    /* ---- 3d. THE DETAILS PARAGRAPH IS LABELLED (#692 item 3, #687 item 4) -------------------
     * *(OWNER, 2026-09-09: "The why text needs to have some indication that its extra learning
     * info not actually a step. Maby but it in a buttle and label it appropriately?")*
     *
     * A SOURCE SCAN CANNOT MAKE THIS CLAIM — the label is composed in `renderChecklist`, and the
     * pool carries no such string, so grepping `ui/app.js` for "Why this step" would pass on a
     * branch that never runs. The active step's details are force-open since #660 item 3, so the
     * label is on screen whenever a `why` is.
     *
     * INJECTION, run 2026-09-11: drop the `<span class="ckl-why-lbl">` from the `st.why` branch
     * and this goes red while the `why` text itself still renders — i.e. it pins the LABEL, not
     * the paragraph. */
    /* THE LITERAL IS GONE FROM THIS ASSERTION (#741). It read `lbl === 'Why this step'`, which
     * pins DISPLAY TEXT: every future wording change reds a gate that is not about wording, and
     * the cheapest way out is to edit the gate — which trains people to treat it as noise. The
     * claim is "the block is labelled and the label is a LEGEND, not prose", so that is what it
     * asserts now: present, non-empty, short enough to be a heading, and not a restatement of the
     * paragraph. The #692/#741 wording is free to change without touching this file.
     * IT STILL PINS THE LABEL AND NOT THE PARAGRAPH — the #653 injection is unchanged: drop the
     * `<span class="ckl-why-lbl">` and `lbl` is null while `body` still measures the prose.
     * AND IT IS ALSO THE BOX CHECK NOW (#741, owner 2026-09-13: "Put it in its own box, move it
     * slightly away from the work steps"). Both halves are read off computed style on the
     * RENDERED element, never off the stylesheet or a hook that recomputes them: a border on all
     * four sides distinguishes the box from the left-rule it replaced, and the top margin is what
     * "move it slightly away" means in pixels. Measured on this tree at 12 px; banded at >= 10 so
     * a spacing tweak does not red it but reverting to the old 6 px does. */
    /* RE-AIMED 2026-12-24 (OWNER RULING, the short form): the heat-up's steps keep the background behind More. The same three claims on
     * that block: it is labelled, it is a box, and it is as the ruling has it on arrival (open since 2026-12-26). */
    var onArr = await page.evaluate(function () { var b = document.querySelector('#cklLog .ckl-why [data-ckl-whyfold]'); return !!b && b.getAttribute('aria-expanded') === 'true' && !!document.querySelector('#cklLog .ckl-why-body'); });
    var whyLbl = await page.evaluate(function () {
      var log = document.getElementById('cklLog');
      var w = log && log.querySelector('.ckl-why');
      var l = w && w.querySelector('.ckl-why-tog');
      var cs = w ? getComputedStyle(w) : null;
      return { hasWhy: !!w, lbl: l ? l.textContent.trim() : null,
               body: w ? w.textContent.replace(/\s+/g, ' ').trim().length : 0,
               borders: cs ? [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth] : null,
               marginTop: cs ? parseFloat(cs.marginTop) : null,
               /* #819: the Background block is NOT a fold — its text is drawn on arrival */
               fold: w ? { tag: w.tagName, hasDetails: !!(w.closest('details') || w.querySelector('details')),
                           h: w.getBoundingClientRect().height } : null };
    });
    var lblOk = !!whyLbl.lbl && whyLbl.lbl.length >= 4 && whyLbl.lbl.length <= 40 &&
                whyLbl.lbl.length < whyLbl.body;
    ck('the active step\'s why is LABELLED as extra learning material, not left as a bare grey paragraph',
       whyLbl.hasWhy && lblOk && whyLbl.body > 40,
       whyLbl.hasWhy ? ('label ' + JSON.stringify(whyLbl.lbl) + ', ' + whyLbl.body + ' chars')
                     : 'no .ckl-why on the active step');
    var allBordered = !!whyLbl.borders && whyLbl.borders.every(function (b) { return parseFloat(b) > 0; });
    ck('...and it is a BOX set apart from the work rows — bordered on all four sides, and moved away (#741)',
       whyLbl.hasWhy && allBordered && whyLbl.marginTop >= 8,
       whyLbl.hasWhy ? ('borders ' + JSON.stringify(whyLbl.borders) + ', margin-top ' + whyLbl.marginTop + 'px')
                     : 'no .ckl-why on the active step');

    /* SUPERSEDED for a step in the short form (OWNER RULING, 2026-12-24, Blueprint/RULINGS.md); for the others:
       * ALWAYS OPEN, NEVER A FOLD *(OWNER RULING, 2026-10-02, #819: "B" = "revert to Background always
     * open", reversing #818 package C's closed-on-arrival <details>)*. The box must be drawn at more
     * than one line tall with no <details> around or inside it. Inverted from #818's fold check. */
    ck('...and it is OPEN on arrival, its text drawn in full (the short form, owner ruling 2026-12-26)',
       onArr && !!whyLbl.fold && whyLbl.fold.tag !== 'DETAILS' && !whyLbl.fold.hasDetails && whyLbl.fold.h >= 80,
       JSON.stringify(whyLbl.fold));

    /* ---- 5. EVERY PIXEL OF A NUMBER TILE TYPES INTO ITS BOX (#615) --------------------- */
    /* Owner playtest 2026-09-03: "I'm unable to type into any field (number boxes and the
     * feedback form)". #605 made the FRAME focus the input; measured at 1366x768 the tiles are
     * 48x28 around a 48x18 frame, so a ~10 px LABEL BAND across the top — up to 731 px2, better
     * than a third of the tile — was outside every handler. A click there focuses nothing,
     * activeElement stays on BODY, and the digits go to the GLOBAL shortcuts, where 2/3/5 are
     * time acceleration. That is the "2235 ended at 3600x" the standing trap list records.
     *
     * It lives in this browser runner because one is already open here; a second Playwright
     * gate costs ~16 s for a single assertion. Injection-verified: BODY / keystrokes lost
     * before the fix, INPUT / "2235" after. */
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(1300);
    await startFreePlay(page);
    await page.waitForTimeout(2400);
    /* RE-DERIVED 2026-12-26 (the new board): a tile there is its frame, and what is left outside the input is the frame's own rim and the unit beside the number.
     * Load, the box a player works most: a press 2 px inside each corner, in the middle and on the unit, its step buttons aside.
     * INJECTION, run 2026-12-26: the frame's pointerdown handler (pwr_board.js buildNumber) without its focus -> red, the press on the unit is lost. */
    var spots = await page.evaluate(function () {
      var t = document.querySelector('[data-item="imro8rmka2y"]'), r = t.getBoundingClientRect(), i = t.querySelector('input'), L = [[2, 2], [r.width - 2, 2], [2, r.height - 2], [r.width - 2, r.height - 2], [r.width / 2, r.height / 2]].map(function (q) { return [r.left + q[0], r.top + q[1]]; });
      [].forEach.call(t.querySelectorAll('.bd-num-unit, [class*=unit]'), function (u) { var q = u.getBoundingClientRect(); if (q.width) L.push([q.left + q.width / 2, q.top + q.height / 2]); });
      return L.filter(function (q) { var e = document.elementFromPoint(q[0], q[1]); return e && t.contains(e) && !e.closest('button'); }).map(function (q) { return { x: q[0], y: q[1], out: document.elementFromPoint(q[0], q[1]) !== i }; });
    });
    var lost = [];
    for (var sp of spots) {
      await page.evaluate(function () { if (document.activeElement) document.activeElement.blur(); });
      await page.mouse.click(sp.x, sp.y); await page.keyboard.type('75');
      var got = await page.evaluate(function () { var a = document.activeElement; return a && a.tagName === 'INPUT' ? a.value : a && a.tagName; });
      if (!/75/.test(got)) lost.push([Math.round(sp.x), Math.round(sp.y), got]); await page.keyboard.press('Escape');
    }
    ck('a number tile has places outside its input (the fixture is not vacuous)', spots.some(function (q) { return q.out; }), JSON.stringify(spots));
    ck('a press anywhere on the Load box, its step buttons aside, types into it (#615)', spots.length >= 3 && !lost.length, spots.length + ' places; lost ' + JSON.stringify(lost));

    /* ---- 6. THE REWIND BUTTON FOLLOWS THE RING, ON THE BOARD (#660 items 17-18) -------- */
    /* `rewind_ready` is computed in M5 and gated in Node by run_checklist — but whether the
     * BUTTON follows it is a render question, and the checklist card is key-cached. Measured
     * here before `rewind_ready` joined that key: the snapshot read false and the button stayed
     * ENABLED, because nothing else in the key had moved. Exactly #606's shape, one card over.
     *
     * The ring is emptied directly rather than by loading a save file: what the button reads is
     * `checkpoints.length`, and a file dialog is not reachable from here. `?dev=1` is what
     * hands a harness the live service (ui/app.js) — the button is still read off the DOM. */
    await page.goto(url + '&dev=1', { waitUntil: 'load' });
    await page.waitForTimeout(1300);
    await page.click('[data-mmode="free"]');
    await page.waitForTimeout(200);
    await page.click('[data-minit="hot_full_power"]');
    await page.waitForTimeout(200);
    await startFreePlay(page);
    await page.waitForTimeout(2600);
    await startFromMenu(page, 'pwr_lower_power');   // its `from` is hot_full_power, the IC loaded above
    await page.waitForTimeout(2200);
    function readRw(pg) {
      return pg.evaluate(function () {
        var b = document.querySelector('.wt-rewind');
        var svc = window.RD && RD.__dev && RD.__dev.service ? RD.__dev.service() : null;
        var c = (svc && svc.instructor && svc.instructor.getSnapshotBlock)
          ? (svc.instructor.getSnapshotBlock().checklist || {}) : {};
        return { present: !!b, disabled: b ? !!b.disabled : null,
                 idx: c.step_index, ready: !!c.rewind_ready, ring: svc ? svc.checkpoints.length : null };
      });
    }
    var rw0 = await readRw(page);
    await page.evaluate(function () { RD.__dev.service().handleCommand({ action: 'checklist_check', index: 0 }); });
    await page.waitForTimeout(1200);
    var rw1 = await readRw(page);
    ck('Rewind is dark on step 0 and lights on step 1, with the ring behind it (#660 items 17-18)',
       rw0.present && rw0.disabled === true && rw0.ready === false &&
       rw1.disabled === false && rw1.ready === true && rw1.ring === rw0.ring + 1,
       'step 0: ' + (rw0.disabled ? 'dark' : 'LIT') + ' ready ' + rw0.ready + ' ring ' + rw0.ring +
       ' → step 1: ' + (rw1.disabled ? 'DARK' : 'lit') + ' ready ' + rw1.ready + ' ring ' + rw1.ring);
    await page.evaluate(function () { var s = RD.__dev.service(); s.checkpoints = []; s.tick(); });
    await page.waitForTimeout(900);
    var rw2 = await readRw(page);
    ck('...and goes dark again the moment the ring is gone, which is what loading a save does',
       rw2.idx === 1 && rw2.ring === 0 && rw2.ready === false && rw2.disabled === true,
       'step ' + rw2.idx + ', ring ' + rw2.ring + ', ready ' + rw2.ready + ', button ' +
       (rw2.disabled ? 'dark' : 'STILL LIT — the render key does not carry rewind_ready'));

    /* ---- 7. NO SI IN THE LIVE CHECKLIST PANEL, AS RENDERED (#670 operator pass 2, S-10) --
     *
     * OWNER RULING (2026-09-06): "DO not include SI. There will be an option to switch between
     * imperial and SI but i dont think thats been implemented yet."
     *
     * `run_style`'s `checklist_no_si` already walks every AUTHORED string of the pool and it was
     * green while the panel printed "> 240 degF (116 degC)" on the TMI-2 leg's step 4. The SI was
     * never authored: `fmtPredValue` in ui/app.js COMPOSED it, from a numeric `v` and a unit
     * table, for any predicate carrying a `dim` and no `label` to render instead. 18 sites across
     * four walkthroughs, six of them precondition-banner lines. A source scan of the pool cannot
     * see a string that is concatenated in another file at render time, which is why this check
     * is HERE, in the browser, reading the panel the player reads.
     *
     * THE FIXTURE IS THE HEATUP STARTED AT FULL POWER, deliberately: both of its preconditions
     * fail (tavg_c < 95, pressure_mpa < 5), so ONE render exercises both SI paths at once — the
     * precondition banner's "wants ... , reads ..." line and the active step's own criteria line.
     * The list warns rather than blocks, so the click is a real player gesture.
     *
     * PROVEN RED BY INJECTION: restoring the SI tail to fmtPredValue
     * (`return usTxt + ' (' + ... + siU + ')'`) reddens this AND the detail-line check above it,
     * reporting the offending line verbatim -- "wants AVG COOLANT TEMPERATURE < 203 degF
     * (95 degC), reads 579 degF (304 degC)". */
    await page.goto(url + '&dev=1', { waitUntil: 'load' });
    await page.waitForTimeout(1300);
    await page.click('[data-mmode="free"]');
    await page.waitForTimeout(200);
    await page.click('[data-minit="hot_full_power"]');
    await page.waitForTimeout(200);
    await startFreePlay(page);
    await page.waitForTimeout(2600);
    await startAsItSits(page, 'pwr_heatup');   // AT FULL POWER, so no reset: the Manual's route (#818)
    await page.waitForTimeout(2200);
    var si = await page.evaluate(function () {
      var el = document.getElementById('cklRun');
      var txt = el ? (el.innerText || '') : '(#cklRun not rendered)';
      var bad = txt.split(String.fromCharCode(10)).filter(function (l) { return /MPa|kPa|°C/.test(l); });
      return { len: txt.length, bad: bad, hasBanner: /wants /.test(txt) };
    });
    ck('the live checklist panel renders NO SI - the rendered line, not the authored string (#670 S-10)',
       si.len > 200 && si.bad.length === 0,
       si.len <= 200 ? 'panel did not render: ' + si.len + ' chars'
                     : (si.bad.length ? si.bad.length + ' offending line(s): ' + si.bad.join(' | ').slice(0, 200)
                                      : 'clean over ' + si.len + ' chars' + (si.hasBanner ? ', precondition banner drawn' : ', NO banner — fixture may have stopped covering the banner path')));

    /* ---- 5b. "All walkthroughs" LANDS ON A LIST, WITH A WALKTHROUGH LOADED (layman pass 5
     * S-2, 2026-09-25). The card's own back button switched to the Walkthroughs tab and the tab
     * was EMPTY until Close. Since #818 the list is the Main Menu's, so the button opens Main
     * Menu -> Walkthroughs. SAME CLAIM, new host: the list is painted (visible Start buttons) while
     * the walkthrough is still loaded behind it - read off the service, since the menu covers
     * the card. */
    await page.click('#cklRun [data-ckl-list]');
    await page.waitForTimeout(500);
    var back = await page.evaluate(function () {
      function vis(el) { if (!el) return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
      var ov = document.getElementById('missionOverlay');
      var btns = [].filter.call(document.querySelectorAll('#missionOverlay [data-wtopen]'), vis);
      var c = RD.__dev.service().instructor.getSnapshotBlock().checklist;
      return { menu: !!ov && !ov.hidden, starts: btns.length, loaded: !!c };
    });
    ck('"All walkthroughs" on a running card opens Main Menu -> Walkthroughs WITH its list drawn, the run still loaded (layman pass 5 S-2, #818)',
       back.menu && back.starts > 0 && back.loaded, JSON.stringify(back));
    await closeMenu(page);
    await page.waitForTimeout(300);

    /* ---- 6. THE LETTERED SUBSTEP ROWS, ON THE RENDERED PANEL (#741) --------------------
     * *(OWNER RULING, 2026-09-13: "1:A, 2:A, 3:a now." — option A being: extend the browser gate
     * to assert the rows actually draw.)*
     *
     * THIS WAS THE ONE PIECE OF NEW PLAYER-FACING UI WITH NOTHING BEHIND IT. #741 shipped the
     * prefixes and the two-line row asserted only on the AUTHORING side; nothing read the panel.
     *
     * WHY THE OBVIOUS ROUTE DOES NOT WORK, so the next person does not spend the afternoon I did.
     * Two attempts at driving a real leg deep enough to reach a multi-row step both failed:
     *   - NO LEG HAS ONE EARLY. Measured on all seven pwr2 legs: every first step draws zero or
     *     one row, so the panel at load never exercises this.
     *   - PRESSING CONTINUE IS NOT DRIVING. Continue lights only when the step's acceptance is
     *     MET, and those acceptances want the plant operated (load set, rods pulled). A loop that
     *     only clicks Continue stalls on step 2 for ever.
     *   - and Playwright's default 30 s click timeout turns each miss in such a loop into half a
     *     minute, which is what made the second attempt look like a hang rather than a stall.
     *
     * SO THE FIXTURE IS A SYNTHETIC LEG, pushed into the live pool before it is started — the
     * idiom `run_checklist.js` already uses for `zz_pause_probe`. The subject here is the
     * RENDERER, not the content: what has to be true is that `renderChecklist` honours `hidden`,
     * draws one row per visible entry with a letter off the STEP's number, carries each row's own
     * met state, and draws the `ask` above its done-when. A hand-built step exercises every one of
     * those in a single paint, on the first step of the leg, deterministically.
     *
     * IT READS THE RENDERED DOM, never a hook that recomputes a row — the trap that let a single
     * production line be deleted elsewhere in this repo with every check still green. */
    await (async function () {
      async function paint(mutate) {
        await page.goto(url, { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        await page.evaluate(function (mode) {
          var P = window.RD.MANUAL_PROCEDURES.pwr2;
          P = P.filter(function (x) { return x.id !== 'zz_row_probe'; });
          window.RD.MANUAL_PROCEDURES.pwr2 = P;
          /* met-at-boot / hidden / unmet-with-ask / unmet-plain — one of each shape the
           * renderer branches on. `power_pct > -1` is true on any plant; `< -1` never is. */
          var accs = [
            { p: 'power_pct', op: '>', v: -1, label: 'This one is already met' },
            { cmd: { action: 'set_spray', open: true, pct: 50 }, label: 'Hidden twin', hidden: true },
            { p: 'power_pct', op: '<', v: -1, ask: 'Do the first thing.', label: 'The first done-when' },
            { p: 'power_pct', op: '<', v: -1, label: 'The second done-when' }
          ];
          if (mode === 'unhide') delete accs[1].hidden;
          if (mode === 'single') accs = [accs[0]];
          if (mode === 'noask') delete accs[2].ask;
          /* the ordered variant drops the hidden cmd twin, which would otherwise be the blocking
           * row (a cmd entry is unmet until it is pressed) and put EVERY visible row behind it */
          if (mode === 'ordered') accs.splice(1, 1);
          P.push({ id: 'zz_row_probe', category: 'control', manual_ref: 'ZZ-01',
                   title: 'Row probe', purpose: 'Render fixture.', from: 'hot_full_power',
                   steps: [{ text: 'A step with several rows.', why: 'Fixture.',
                             control: '(observe)', accs: accs,
                             accs_ordered: mode === 'ordered' || undefined }] });
        }, mutate);
        await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
        await page.waitForTimeout(200);
        await startFreePlay(page).catch(function () {});
        await page.waitForTimeout(2600);
        await startFromMenu(page, 'zz_row_probe');   // `from` = the IC free play just loaded
        await page.waitForTimeout(2200);
        return page.evaluate(function () {
          var card = document.querySelector('.ckl-step.ckl-active');
          if (!card) return null;
          return [].map.call(card.querySelectorAll('.ckl-crit'), function (r) {
            var n = r.querySelector('.ckl-crit-n'), when = r.querySelector('.ckl-crit-when');
            return { tag: n ? n.textContent.trim() : null,
                     when: when ? when.textContent.trim() : null,
                     met: r.classList.contains('ckl-crit-met'),
                     wait: r.classList.contains('ckl-crit-wait'),
                     text: r.textContent.replace(/\s+/g, ' ').trim() };
          });
        });
      }

      var base = await paint(null);
      ck('#741 render: one row per VISIBLE entry — the hidden twin is graded but not drawn',
         !!base && base.length === 3 && !base.some(function (r) { return /Hidden twin/.test(r.text); }),
         base ? base.length + ' rows: ' + base.map(function (r) { return JSON.stringify(r.text.slice(0, 28)); }).join(', ')
              : 'the probe leg did not render');
      ck('...lettered a/b/c off the STEP number, in order, counting visible rows not array slots',
         !!base && base.length === 3 && base[0].tag === '1a' && base[1].tag === '1b' && base[2].tag === '1c',
         base ? 'tags ' + JSON.stringify(base.map(function (r) { return r.tag; })) : 'no rows');
      ck('...each row carries its OWN met state, not the step\'s',
         !!base && base[0].met === true && base[1].met === false && base[2].met === false &&
         /✓/.test(base[0].text) && /○/.test(base[1].text),
         base ? 'met flags ' + JSON.stringify(base.map(function (r) { return r.met; })) : 'no rows');
      ck('...and a row with an `ask` draws the instruction and NO done-when line (#819, owner ruling 2026-10-02: check the step off, not the subtext)',
         !!base && base[1].when === null && /Do the first thing\./.test(base[1].text) &&
         !/The first done-when/.test(base[1].text) && base[0].when === null && base[2].when === null,
         base ? 'row 1b when=' + JSON.stringify(base[1].when) : 'no rows');

      /* THREE FIXTURE VARIANTS, each against a different renderer branch: `hidden`, the
       * `visN > 1` suppression, and the `ask` second line. They are titled VARIANT and not
       * "red by injection" on purpose — they mutate the POOL, so they prove the renderer honours
       * each branch, not that these checks can fail. THAT proof is against the PRODUCTION
       * renderer and is recorded in run_all's BASELINES entry: deleting the prefix span reds 2,
       * dropping the `if (en.hidden) continue` reds 4, forcing `ckl-crit-met` on reds 1. Rerun
       * those three if you touch the loop in ui/app.js. */
      var unhid = await paint('unhide');
      ck('...VARIANT: un-hiding the twin draws a fourth row and re-letters to d',
         !!unhid && unhid.length === 4 && unhid[3].tag === '1d',
         unhid ? unhid.length + ' rows, tags ' + JSON.stringify(unhid.map(function (r) { return r.tag; })) : 'no rows');
      var single = await paint('single');
      ck('...VARIANT: a ONE-row step draws no letter at all (the visN > 1 suppression)',
         !!single && single.length === 1 && single[0].tag === null,
         single ? single.length + ' row, tag ' + JSON.stringify(single[0].tag) : 'no rows');
      var noask = await paint('noask');
      ck('...VARIANT: dropping the `ask` drops the second line and leaves the done-when',
         !!noask && noask.length === 3 && noask[1].when === null && /The first done-when/.test(noask[1].text),
         noask ? 'row 1b when=' + JSON.stringify(noask[1].when) + ', text ' + JSON.stringify(noask[1].text.slice(0, 40)) : 'no rows');

      /* #756: THE CARD HAS TO SAY WHICH ROW IS LIVE, or an ordered step is a button that silently
       * does nothing. Same three-row fixture, `accs_ordered` on: row a is met, row b is the one
       * the player is on, row c is BEHIND the sequencer. Read off the rendered card, because the
       * runtime's per-row `met` bits are what run_checklist_pwr2 2x asserts and this is the other
       * end of the wire. The comparison against `base` above is the discriminator: the same
       * fixture WITHOUT the flag draws row c identically to row b. */
      var ordr = await paint('ordered');
      ck('#756 render: a row still behind the sequencer is drawn muted, with no done-when',
         !!ordr && ordr.length === 3 && ordr[2].wait === true && ordr[2].when === null &&
         /·/.test(ordr[2].text) && !/○/.test(ordr[2].text),
         ordr ? 'row 1c wait=' + ordr[2].wait + ' when=' + JSON.stringify(ordr[2].when) +
                ' text ' + JSON.stringify(ordr[2].text.slice(0, 34)) : 'no rows');
      ck('...and the row the player is ON keeps the live treatment: not muted, the ask and no done-when (#819)',
         !!ordr && ordr[0].met === true && ordr[1].wait === false && ordr[1].when === null &&
         !/The first done-when/.test(ordr[1].text) && /○/.test(ordr[1].text) && /Do the first thing\./.test(ordr[1].text) &&
         base[2].wait === false,
         ordr ? 'row 1b wait=' + ordr[1].wait + ' when=' + JSON.stringify(ordr[1].when) +
                '; UNORDERED row 1c wait=' + base[2].wait : 'no rows');
    })();


    /* ---- 7. A STEP OPENS SHOWING ITS OWN BEGINNING (#653, layman pass 2026-09-15) ------
     *
     * Reported and then re-measured on the SHIPPED pool: `pwr_startup` step 9 (note 2,103
     * characters) opened at `scrollTop 144` in a 728 px log, first visible words mid-sentence
     * ("...stop, and the step to use the speed buttons on..."), with the step number, the
     * instruction and the done-when all above the fold. The cause is the minimal-scroll idiom in
     * `renderChecklist`: advancing forward, the new step is always BELOW the viewport, so the
     * bottom-align branch is the only one that can run — correct while the step FITS, and
     * exactly wrong once it does not.
     *
     * A SYNTHETIC TWO-STEP LEG, for the same reason section 6 uses one: this needs a real step
     * ADVANCE (the scroll fires on nothing else) and a step TALLER than the log, and no shipped
     * leg offers both inside one click. Step 1 is met on any plant, so Continue lights; step 2
     * carries a 4,000-character note, which overflows every viewport this gate runs at.
     *
     * THE FIRST ASSERTION IS THE ANTI-VACUITY ONE. If the fixture stops overflowing — a wider
     * panel, a smaller font — the alignment claim becomes trivially true and would certify the
     * old behaviour, so the overflow is asserted before the alignment is.
     *
     * INJECTION-PROVEN on the production renderer: restoring the pre-fix pair (deleting the
     * `act.offsetHeight > log.clientHeight` branch in ui/app.js) reds the alignment check
     * naming the offset it landed at, and nothing else in this runner moves. */
    await (async function () {
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_tall_probe'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        var note = [];
        for (var i = 0; i < 40; i++) note.push('Sentence ' + i + ' of a deliberately long note, written to make this step taller than the panel that draws it.');
        P.push({ id: 'zz_tall_probe', category: 'control', manual_ref: 'ZZ-02',
                 title: 'Tall step probe', purpose: 'Render fixture.', from: 'hot_full_power',
                 steps: [{ text: 'A step that is met the moment it starts.', control: '(observe)',
                           accs: [{ p: 'power_pct', op: '>', v: -1, label: 'Already met' }] },
                         { text: 'THE TALL STEP — its number and instruction must be visible.',
                           why: 'Fixture.', control: '(observe)', note: note.join(' '),
                           accs: [{ p: 'power_pct', op: '<', v: -1, label: 'Never met' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(2600);
      await startFromMenu(page, 'zz_tall_probe');   // `from` = the IC free play just loaded
      await page.waitForTimeout(2200);
      /* THE REAL CONTINUE BUTTON, once the step's own acceptance has lit it — the app's own
       * advance path, so the scroll under test is the one a player triggers.
       *
       * DISPATCHED WITHOUT MOVING THE POINTER, and that is not a shortcut. `page.click` drives
       * the real mouse INTO the log, and the auto-scroll stands down while `pointerInside(log)`
       * — #605's guard, kept by #612 — so the first cut of this check measured scrollTop 0 on a
       * step top of 25 and reddened against a working fix. The player this is about has their
       * mouse on the BOARD, which is #612's own words for why the hover guard was never enough,
       * so the pointer belongs outside the log and a synthesised click is how it stays there. */
      await page.waitForSelector('.ckl-step.ckl-active .ckl-ack:not([disabled])', { timeout: 15000 }).catch(function () {});
      await page.evaluate(function () {
        var b = document.querySelector('.ckl-step.ckl-active .ckl-ack');
        if (b) b.click();
      });
      await page.waitForTimeout(1800);
      var geo = await page.evaluate(function () {
        var log = document.querySelector('#cklRun .ckl-log') || document.querySelector('.ckl-log');
        var act = log ? log.querySelector('.ckl-active') : null;
        if (!log || !act) return null;
        return { scrollTop: log.scrollTop, clientH: log.clientHeight,
                 actTop: act.offsetTop - log.offsetTop, actH: act.offsetHeight,
                 head: ((act.querySelector('.ckl-txt') || {}).textContent || '').trim().slice(0, 40) };
      });
      ck('#653 scroll: the fixture step really does overflow the panel (anti-vacuity)',
         !!geo && geo.actH > geo.clientH + 40 && /^2\./.test(geo.head),
         geo ? 'step ' + JSON.stringify(geo.head) + ' is ' + geo.actH + ' px in a ' + geo.clientH + ' px log'
             : 'the tall fixture did not advance to step 2');
      ck('...and it opens at its OWN top, not scrolled past its number and instruction',
         !!geo && Math.abs(geo.scrollTop - geo.actTop) <= 2,
         geo ? 'scrollTop ' + Math.round(geo.scrollTop) + ' vs step top ' + geo.actTop +
               ' (pre-fix would be ' + Math.round(geo.actTop + geo.actH - geo.clientH) + ')'
             : 'no geometry');
    })();

    /* ---- 7b. CONTINUE LIGHTING BELOW THE FOLD IS BROUGHT INTO VIEW (#653, layman pass 3) --
     *
     * Measured 2026-09-24 at 1600x1000 on `pwr_startup` step 9 with the 1/M window open: a
     * 785 px step in a 728 px log opens at its own top (section 7), so its Continue row sits
     * below the log floor (y 954 against 931), and when 9b lit it nothing scrolled — the player
     * was told to press a button that was not on screen. Two defects, both in renderChecklist:
     * no scroll on the READY event, and the reader-scrolled test (`userScrolled`) demanding the
     * whole active step be visible, which a tall step never is — so any scroll, the app's own
     * included, disarmed every later auto-scroll on that step.
     *
     * Same synthetic-leg reason as section 7. Step 2 is tall and turns ready LATER, on a
     * command (a `cmd` row), sent through the dev service handle so the pointer stays OFF the
     * log, as a player's does. The first assertion is the anti-vacuity one: the row must start
     * below the fold, or the second passes on any renderer.
     *
     * INJECTION-PROVEN: deleting the ready-event block reds the second check (row still below
     * the floor); restoring the full-visibility-only `visible` test reds it too (userScrolled
     * arms on the open scroll). Nothing else in this runner moves. */
    await (async function () {
      await page.goto(url + '&dev=1', { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_tall_ready'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        var note = [];
        for (var i = 0; i < 40; i++) note.push('Sentence ' + i + ' of a deliberately long note, written to make this step taller than the panel that draws it.');
        P.push({ id: 'zz_tall_ready', category: 'control', manual_ref: 'ZZ-03',
                 title: 'Tall ready probe', purpose: 'Render fixture.', from: 'hot_full_power',
                 steps: [{ text: 'A step that is met the moment it starts.', control: '(observe)',
                           accs: [{ p: 'power_pct', op: '>', v: -1, label: 'Already met' }] },
                         { text: 'THE TALL STEP — it turns ready on a command.', why: 'Fixture.',
                           control: '(observe)', note: note.join(' '),
                           accs: [{ cmd: 'set_pressure_setpoint', ask: 'Send the setpoint.', label: 'Setpoint sent' }] },
                         { text: 'THE STEP AFTER — it must open at its start.', why: 'Fixture.', control: '(observe)', note: note.join(' '),
                           accs: [{ p: 'power_pct', op: '>', v: 1000, label: 'Never met' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(2600);
      await startFromMenu(page, 'zz_tall_ready');   // `from` = the IC free play just loaded
      await page.waitForTimeout(2200);
      await page.mouse.move(300, 500);
      await page.waitForSelector('.ckl-step.ckl-active .ckl-ack:not([disabled])', { timeout: 15000 }).catch(function () {});
      await page.evaluate(function () {
        var b = document.querySelector('.ckl-step.ckl-active .ckl-ack');
        if (b) b.click();
      });
      await page.waitForTimeout(1800);
      function geoFn() {
        var log = document.querySelector('#cklRun .ckl-log') || document.querySelector('.ckl-log');
        var act = log ? log.querySelector('.ckl-active') : null;
        var row = act ? act.querySelector('.ckl-ack-row') : null;
        var cont = act ? act.querySelector('.wt-continue') : null;
        if (!log || !act || !row) return null;
        var L = log.getBoundingClientRect(), R = row.getBoundingClientRect();
        return { logTop: Math.round(L.top), logBot: Math.round(L.bottom), rowTop: Math.round(R.top),
                 rowBot: Math.round(R.bottom), actH: act.offsetHeight, clientH: log.clientHeight,
                 ready: !!cont && /\bready\b/.test(cont.className),
                 head: ((act.querySelector('.ckl-txt') || {}).textContent || '').trim().slice(0, 30) };
      }
      var g0 = await page.evaluate(geoFn);
      await page.evaluate(function () {
        window.RD.__dev.service().handleCommand({ action: 'set_pressure_setpoint', mpa: 15.51 });
      });
      await page.waitForSelector('.ckl-step.ckl-active .wt-continue.ready', { timeout: 15000 }).catch(function () {});
      await page.waitForTimeout(1200);
      var g1 = await page.evaluate(geoFn);
      /* #818 INVERTED THE FIRST HALF. It asserted the Continue row opened BELOW the log floor — the
       * defect the persona review filed (Continue hidden on 3 of 17 heatup steps at 1600x1000), held
       * here as the fixture's anti-vacuity. The row is now pinned to the log's floor (`position:
       * sticky`), so the claim is the opposite: the step is still TALLER than the log (anti-vacuity
       * kept), and its Continue row is ON SCREEN inside the log on entry, before anything scrolls.
       * INJECTION-PROVEN 2026-10-01: the sticky rule deleted from shell.css -> this check red. */
      ck('#653 pass 3 / #818: the tall step opens NOT ready, taller than the log, with its Continue row already on screen at the log floor',
         !!g0 && /^2\./.test(g0.head) && !g0.ready && g0.actH > g0.clientH + 40 &&
         g0.rowBot <= g0.logBot + 1 && g0.rowTop >= g0.logTop - 1,
         g0 ? JSON.stringify(g0) : 'the fixture did not advance to step 2');
      ck('...and when Continue lights, the row is scrolled into the log without the pointer in it',
         !!g1 && g1.ready && g1.rowBot <= g1.logBot + 1 && g1.rowTop >= g1.logTop - 1,
         g1 ? JSON.stringify(g1) : 'no geometry');
      /* 7c. A PLAYER WHO SCROLLED, THEN CLICKED CONTINUE WITH THE REAL MOUSE (#969, layman pass 2026-12-22 S-1): the next step opened with its
       * instruction above the top edge, because both reader guards stood down on the click itself. INJECTION: restore either guard -> red. */
      await page.hover('.ckl-step.ckl-active .wt-continue');
      await page.mouse.wheel(0, 260);
      await page.waitForTimeout(500);
      var scrolled = await page.evaluate(function () { return document.querySelector('#cklRun .ckl-log').scrollTop; });
      await page.click('.ckl-step.ckl-active .wt-continue.ready');
      await page.waitForTimeout(1800);
      var g2 = await page.evaluate(function () {
        var log = document.querySelector('#cklRun .ckl-log'), tx = log && log.querySelector('.ckl-active .ckl-txt');
        return tx ? { head: tx.textContent.trim().slice(0, 30), txtTop: Math.round(tx.getBoundingClientRect().top - log.getBoundingClientRect().top), st: log.scrollTop } : null;
      });
      ck('#969: after the player scrolls a step and clicks Continue with the mouse, the next step opens with its instruction on screen',
         scrolled > 100 && !!g2 && /^3\./.test(g2.head) && g2.txtTop >= -1, 'scrolled ' + Math.round(scrolled) + ', ' + JSON.stringify(g2));
    })();

    /* ---- 7d. THE LIVE ROW COMES UP FOR A PLAYER WHOSE MOUSE RESTS IN THE LOG (#969, layman pass 2026-12-22, raise power 4f at 1600x1000).
     * Continue is in the log, so the press leaves the pointer there. The plant is frozen, the rows are met one at a time, a broadcast each.
     * 1280x620 SINCE 2026-12-24 (the short form): step 4 fits whole at 1366x768 and above, so nothing there has to scroll; at 620 its rows start under Continue.
     * INJECTIONS, MEASURED AGAIN 2026-12-24, one edit in cklFollowLive or cklNoteReader each, and the check that goes red:
     *   `pointerBusyIn(log)` -> `pointerInside(log)`            the first, and "scroll back"
     *   `cklState.reading ||` dropped                           a reader who scrolls after the tick is left where they are
     *   the pointer test removed (`|| pointerBusyIn(log)`)      nothing moves under a mouse in use
     *   `floor` -> `gr.bottom`                                  the "More shut" checks
     *   `reading` never cleared when the pointer leaves         "with More shut", when the pointer leaves the panel
     *   the cklInMore line dropped                              "with More open"
     *   `!inView &&` dropped from cklNoteReader                 "back into view" */
    await (async function () {
      await page.goto(url + '&dev=1', { waitUntil: 'load' });
      var vp0 = page.viewportSize(); await page.setViewportSize({ width: 1280, height: 620 });
      await page.waitForTimeout(1200);
      await page.click('[data-mmode="walkthroughs"]'); await page.waitForTimeout(400);
      await page.click('[data-wtopen="pwr_raise_power"]'); await page.click('[data-wtstart="pwr_raise_power"]'); await page.waitForTimeout(800);
      await page.evaluate(function () { RD.__dev.service().attentionStops = false; });
      await page.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 });
      var push = function (n, k) { return page.evaluate(function (a) {
        var svc = RD.__dev.service(); if (svc.pause) svc.pause(); else svc.running = false;
        var c = svc.instructor.checklist; for (var i = 0; i < a.n - 1; i++) c.done[i] = true; c.idx = a.n - 1; c.catchUp = false;
        if (a.k != null) c.accsState = c.proc.steps[a.n - 1].accs.map(function (e, i) { return { streak: 0, met: i < a.k, obs: null, graded_by: null, bag: null, implied: false, overtaken: false, otStreak: 0, voided: null }; });
        svc._broadcast(svc._assembleWithInstructor()); }, { n: n, k: k }); };
      var where = function () { return page.evaluate(function () {
        var log = document.querySelector('#cklRun .ckl-log'), a = log.querySelector('.ckl-active'), ack = a.querySelector('.ckl-ack-row').getBoundingClientRect();
        var live = a.querySelector('.ckl-rule-now, .ckl-do-now') || [].filter.call(a.querySelectorAll('.ckl-crit'), function (r) { return !r.classList.contains('ckl-crit-met') && !r.classList.contains('ckl-crit-wait'); })[0];   /* a short step: the action in work, or the rule that is due */
        var g = log.getBoundingClientRect(), r = live && live.getBoundingClientRect(), tl = live && live.nextElementSibling;
        var end = tl && tl.classList.contains('ckl-crit-tail') ? tl.getBoundingClientRect().bottom : r ? r.bottom : 0;
        return { st: Math.round(log.scrollTop), top: Math.round(r.top - g.top), bot: Math.round(r.bottom - Math.min(g.bottom, ack.top)), tail: Math.round(end - Math.min(g.bottom, ack.top)), x: g.left + g.width / 2, y: g.top + g.height / 2 };
      }); };
      /* the ticks here are put in by hand on a plant at 10 MW: a check that must be true now would rightly take OUTPUT 15 MW off again */
      await page.evaluate(function () { RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[4].accs.forEach(function (e) { e.now = false; }); });
      var K = await page.evaluate(function () { return RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[4].accs.findIndex(function (e) { return e.p === 'tavg_tref_dev_c' && e.hold_s; }); });
      /* one long action for each check: the shipped step has two short ones since the checks went into them (2026-12-26), and the one in work never left the window, so nothing here proved anything */
      await page.evaluate(function () { var st = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[4]; st.do = st.accs.map(function (e, i) { return { t: 'Wait for check ' + (i + 1) + '. ' + 'These words only make the action long enough to fill the window. '.repeat(3).trim(), hl: [], rows: [i] }; }); });
      var on = function (w) { return w.top >= -1 && w.bot <= 1; };
      await page.mouse.move(5, 5);
      await push(5, K - 1); await page.waitForTimeout(500);
      var w0 = await where();
      /* the reader first: the wheel turns in the log as the row before it ticks */
      await page.mouse.move(w0.x, w0.y); await push(5, K); await page.waitForTimeout(700);
      var w1 = await where();
      await page.mouse.wheel(0, -40); await page.waitForTimeout(400); var w2 = await where();
      for (var i = 0; i < 14; i++) { await page.waitForTimeout(500); await push(5, K); }
      var w3 = await where();
      /* and the player who only watches: the pointer lies where Continue was, and does not move */
      /* the row before must be DRAWN before it is ticked, or nothing changes on the screen and nothing has to follow; then the pointer goes out and comes back with no paint promised in between. GitHub's machines paint
       * seldom, and the 300 ms waits here covered both until run 52184001699. INJECTION: the `pointerInside(cklScroller())` line dropped from `seen` in app.js -> the first check red, 3 of 3 (3 of 3 green with it) */
      await push(5, K - 1); await page.waitForFunction(function (n) { var a = document.querySelector('.ckl-active .ckl-do-now, .ckl-active .ckl-rule-now'); return a && a.textContent.indexOf('Wait for check ' + n) >= 0; }, K);
      await page.mouse.move(5, 5); await page.evaluate(function () { document.querySelector('#cklRun .ckl-log').scrollTop = 0; });
      await page.mouse.move(w0.x, w0.y); await push(5, K); await page.waitForTimeout(500); var w4 = await where();
      for (i = 0; i < 13; i++) { await page.waitForTimeout(500); await push(5, K); }
      var w5 = await where();
      ck('#969: raise power 5, the mouse left in the log and not moved: the live row "Bring ΔREF back" is brought up within 7 s', !on(w4) && on(w5), 'at the tick ' + JSON.stringify(w4) + '; then ' + JSON.stringify(w5));
      ck('...but a reader who scrolls after the tick is left where they are', w3.st === w2.st && !on(w3), JSON.stringify([w2, w3]));
      ck('...and nothing moves under a mouse that has just moved in the log', w1.st === w0.st && !on(w1), JSON.stringify([w0, w1]));
      ck('...and the row\'s note ends above the pinned Continue row, not under it', w5.tail <= 1 || w5.top <= 5, JSON.stringify(w5));
      /* scroll to BACKGROUND, rest 8 s, then a row ticks (raise power 5, 1440x900: pulled from 1343 to 537 before the fix) */
      /* 620 high since 2026-12-24: the five-step card is shorter, and at 900 and 720 the live row never left the window, so keeping the place proved nothing */
      await page.setViewportSize({ width: 1440, height: 620 });
      await page.mouse.move(5, 5); await push(5, K - 2); await page.waitForTimeout(500);
      /* the background is behind More: open it, there is nothing to scroll to otherwise */
      await page.evaluate(function () { var b = document.querySelector('#cklRun .ckl-active [data-ckl-whyfold]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); }); await page.waitForTimeout(400);
      var r0 = await where();
      await page.mouse.move(r0.x, r0.y); await page.mouse.wheel(0, 3000); await page.waitForTimeout(600);
      var r1 = await where();
      await page.waitForTimeout(8000);
      await push(5, K - 1); await page.waitForTimeout(700); var r2 = await where();
      for (i = 0; i < 13; i++) { await page.waitForTimeout(500); await push(5, K - 1); }
      var r3 = await where();
      await page.mouse.move(5, 5); await push(5, K - 1); await page.waitForTimeout(500); var r4 = await where();
      ck('#969: a reader who scrolled down and rests the mouse 8 s keeps their place when a row ticks, and after', r1.st > 200 && Math.abs(r2.st - r1.st) <= 2 && Math.abs(r3.st - r1.st) <= 2 && !on(r3), JSON.stringify([r1, r2, r3]));
      /* More is open and its text is what they were reading: the panel moves only when they do (OWNER, 2026-12-22, "layout moves only when the player moves it"; short form 2026-12-24) */
      ck('...and with More open and its text in view the panel stays there when the pointer leaves', Math.abs(r4.st - r3.st) <= 2, JSON.stringify([r3, r4]));
      await page.evaluate(function () { document.querySelector('#cklRun .ckl-active [data-ckl-whyfold]').click(); }); await page.waitForTimeout(500); await push(5, K - 1); await page.waitForTimeout(500);
      var r5 = await where(); ck('...and when they close More, the live row is in view', on(r5), JSON.stringify(r5));
      /* the same reader with More shut, on the small window: scrolled past the live row, pointer at rest, a row ticks, the pointer leaves */
      await page.setViewportSize({ width: 1280, height: 620 }); await page.mouse.move(5, 5); await push(5, 0); await page.waitForTimeout(500);
      r0 = await where(); await page.mouse.move(r0.x, r0.y); await page.mouse.wheel(0, 3000); await page.waitForTimeout(500);
      await push(5, K - 1); await page.waitForTimeout(500); var r6 = await where(); await page.mouse.wheel(0, -3000); await page.waitForTimeout(400); await push(5, K); await page.waitForTimeout(500); var r7 = await where();
      await page.mouse.move(5, 5); await push(5, K); await page.waitForTimeout(500); var r8 = await where();
      ck('...and with More shut, when the pointer leaves the panel, the live row is brought up', !on(r7) && on(r8), JSON.stringify([r6, r7, r8]));
      /* the same reader wheels back to the live row: the panel follows again, on the resting pointer's 5 s rule */
      /* More open again: with it shut this card no longer scrolls far enough to lose the row */
      await page.evaluate(function () { document.querySelector('#cklRun .ckl-active [data-ckl-whyfold]').click(); }); await page.waitForTimeout(400);
      /* from row a, on the small window, wheeled to just above Continue: the short rows are one line each, so from any higher the last one shows too */
      await page.mouse.move(5, 5); await page.setViewportSize({ width: 1280, height: 620 }); await push(5, 0); await page.waitForTimeout(500);
      r0 = await where();
      await page.mouse.move(r0.x, r0.y); await page.mouse.wheel(0, 3000); await page.waitForTimeout(500);
      var b0 = await where();   /* the background is under Continue since 2026-12-26: from its end back to the top, then down until the live row stands just over Continue */
      await page.mouse.wheel(0, -3000); await page.waitForTimeout(400); var bt = await where(); await page.mouse.wheel(0, Math.max(0, bt.bot) + 2); await page.waitForTimeout(500); var b1 = await where();
      await push(5, K); await page.waitForTimeout(300); var b2 = await where();
      for (i = 0; i < 13; i++) { await page.waitForTimeout(500); await push(5, K); }
      var b3 = await where();
      ck('...and once they scroll the live row back into view themselves, the next one is followed again', !on(b0) && on(b1) && !on(b2) && on(b3), JSON.stringify([b0, b1, b2, b3]));
      if (vp0) await page.setViewportSize(vp0);
    })();

    /* ---- 8. AN OUT-OF-TURN PRESS SAYS WHY (#759) ---------------------------------------
     * *(OWNER RULING, 2026-09-15: "Fix the text AND say why")*.
     *
     * Measured on the shipped pool before this: `pwr_startup` step 5 with rung 5a unmet (source
     * range 501 counts per second against a 700 target), Plot point pressed — the plot took the
     * points, 1 -> 2 -> 3 circles, the panel recomputing each press — while the rung never
     * ticked and NOTHING was said on the card, the panel or anywhere else.
     *
     * A REAL PRESS ON A REAL BUTTON. The fixture is the leg, not the press: an ordered step
     * whose first row can never be met and whose second row is a `plot_1m_point` cmd entry, run
     * from Hot Standby (Mode 3) because the 1/M tool refuses the press outright while the source
     * range is de-energized — at Hot Full Power there would be no command at all and the check
     * would pass on a plant that never produced the event.
     *
     * THE SENTENCE IS DERIVED, NOT AUTHORED, so the assertion is that it quotes the BLOCKING
     * row's own `ask` — a check pinned to a string would pass on a hard-coded one.
     *
     * INJECTION-PROVEN three ways, each red for its own reason and no other: dropping
     * `holder.outOfTurn` in `_accsCmdWatch` (nothing recorded); dropping `ck.out_of_turn` from
     * `renderChecklist`'s key (recorded, never repainted — the failure this was actually built
     * through); and dropping the `.ckl-oot` block itself. */
    await (async function () {
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_oot_probe'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        P.push({ id: 'zz_oot_probe', category: 'control', manual_ref: 'ZZ-03',
                 title: 'Out-of-turn probe', purpose: 'Render fixture.', from: 'hot_zero_power',
                 steps: [{ text: 'An ordered step whose first rung is not met.', control: '(observe)',
                           accs_ordered: true,
                           accs: [{ p: 'power_pct', op: '<', v: -1, ask: 'Wait for the counts to pass the target.', label: 'Never met' },
                                  { cmd: 'plot_1m_point', ask: 'Press Plot point on the 1/M PLOT panel.' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await page.click('[data-minit="hot_zero_power"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(250);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(3000);
      await startFromMenu(page, 'zz_oot_probe');   // `from` = the IC free play just loaded
      await page.waitForTimeout(1800);
      await page.evaluate(function () { if (window.RD.OneOverM) window.RD.OneOverM.open(); });
      await page.waitForTimeout(500);
      await page.click('[data-oom="plot"]', { timeout: 6000 }).catch(function () {});
      await page.waitForTimeout(1500);
      var out = await page.evaluate(function () {
        var card = document.querySelector('.ckl-step.ckl-active');
        var line = card ? card.querySelector('.ckl-oot') : null;
        return { line: line ? line.textContent.replace(/\s+/g, ' ').trim() : null,
                 msg: ((document.getElementById('oomMsg') || {}).textContent || '').slice(0, 60),
                 rows: card ? card.querySelectorAll('.ckl-crit').length : 0 };
      });
      ck('#759: the press really landed — the 1/M tool took the sample (the event this is about)',
         !!out && /cps|C₀|C =/.test(out.msg), out ? 'oomMsg ' + JSON.stringify(out.msg) : 'no panel');
      ck('...and the card prints a reason, derived from the BLOCKING rung, not the pressed one',
         !!out && !!out.line && /^Not yet/.test(out.line) &&
         out.line.indexOf('Wait for the counts to pass the target.') > 0 &&
         out.line.indexOf('Plot point') < 0,
         out ? JSON.stringify(out.line) : 'no .ckl-oot line');
    })();

    /* ---- 9. A LETTERED SUBSTEP CAN OWN MORE THAN ONE CHECK-OFF, ITS OWN NOTE AND ITS OWN
     * "Suggested time warp" LINE (the walkthrough-step-format project, `Blueprint/
     * walkthrough_steps/02_mode3_to_mode1.md`). Written before any pool step authored `accs[].cont` /
     * `.note` / `.wait_speed` / `.speed_text`; `pwr_startup` has carried all four since
     * 2026-09-23, but the fixture stays SYNTHETIC on purpose — it pins the letter math on one of
     * everything, which no single shipped step happens to hold. Same idiom as section 6.
     *
     * THREE THINGS THE LETTER MATH MUST GET RIGHT AT ONCE: a `cont` row draws (still graded,
     * still its own ✓/○) but consumes NO letter, so the substep after it is `1b`, not `1c` — the
     * defect this proves is real: a naive `visN`/`visSeen` that still counted `cont` rows would
     * print `1c` here. And a step that is ONE substep wide, even with a `cont` check-off under
     * it, still suppresses letters altogether (the `single` variant), because the `visN > 1`
     * test has to count HEADS, not `accs` rows.
     *
     * READ OFF THE RENDERED DOM, not a hook — same reason section 6 gives. */
    await (async function () {
      async function paint(mode) {
        await page.goto(url, { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        await page.evaluate(function (mode) {
          var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_substep_probe'; });
          window.RD.MANUAL_PROCEDURES.pwr2 = P;
          // head A (met) + its `cont` check-off (met) + head B (unmet) — one of everything.
          var accs = [
            { p: 'power_pct', op: '>', v: -1, ask: 'Do thing A.', label: 'A done-when',
              note: 'Note for substep A.', wait_speed: 5 },
            { p: 'power_pct', op: '>', v: -1, label: 'A confirmed a second way', cont: true },
            { p: 'power_pct', op: '<', v: -1, ask: 'Do thing B.', label: 'B done-when',
              speed_text: 'Custom prose for B, not a bare rung.' }
          ];
          if (mode === 'single') accs = accs.slice(0, 2);   // head A + its cont row, nothing else
          P.push({ id: 'zz_substep_probe', category: 'control', manual_ref: 'ZZ-04',
                   title: 'Substep probe', purpose: 'Render fixture.', from: 'hot_full_power',
                   steps: [{ text: 'A step with a cont row and a per-substep speed line.',
                             control: '(observe)', accs: accs }] });
        }, mode);
        await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
        await page.waitForTimeout(200);
        await startFreePlay(page).catch(function () {});
        await page.waitForTimeout(2600);
        await startFromMenu(page, 'zz_substep_probe');   // `from` = the IC free play just loaded
        await page.waitForTimeout(2200);
        return page.evaluate(function () {
          var card = document.querySelector('.ckl-step.ckl-active');
          if (!card) return null;
          /* In DOM order, rows AND the `.ckl-crit-tail` a head with a `cont` row defers its note and
           * speed into (layman pass 2, 2026-09-24): the tail is folded back onto its head (the
           * nearest lettered row, or row 0 on an unlettered step) and `order` records where it
           * drew, so the placement is asserted as well as the text. */
          var out = [], order = [];
          [].forEach.call(card.querySelectorAll('.ckl-crit, .ckl-crit-tail'), function (r) {
            var tail = r.classList.contains('ckl-crit-tail');
            var n = r.querySelector('.ckl-crit-n');
            var note = r.querySelector('.ckl-crit-note');
            var speed = r.querySelector('.ckl-crit-speed');
            order.push(tail ? 'tail' : 'row');
            var rec = { tag: n ? n.textContent.trim() : null,
                        met: r.classList.contains('ckl-crit-met'),
                        note: note ? note.textContent.trim() : null,
                        speed: speed ? speed.textContent.trim() : null };
            if (!tail) { out.push(rec); return; }
            for (var k = out.length - 1; k >= 0; k--) {
              if (out[k].tag !== null || k === 0) { out[k].note = rec.note; out[k].speed = rec.speed; out[k].tailMet = rec.met; break; }
            }
          });
          return { rows: out, order: order.join(',') };
        }).then(function (r) { if (!r) return null; r.rows.order = r.order; return r.rows; });
      }

      var base = await paint(null);
      ck('#substep render: three rows for a head + its cont row + a second head',
         !!base && base.length === 3,
         base ? base.length + ' rows' : 'the probe leg did not render');
      ck('...the `cont` row draws — still graded — but consumes no letter',
         !!base && base.length === 3 && base[1].tag === null && base[1].met === true,
         base ? 'tags ' + JSON.stringify(base.map(function (r) { return r.tag; })) +
                ' met ' + JSON.stringify(base.map(function (r) { return r.met; })) : 'no rows');
      ck('...and the SECOND HEAD is lettered `1b`, not `1c` — the letter skips the cont row',
         !!base && base[0].tag === '1a' && base[2].tag === '1b',
         base ? 'tags ' + JSON.stringify(base.map(function (r) { return r.tag; })) : 'no rows');
      ck('...head A draws its own note and its wait_speed as a snapped N× line',
         !!base && base[0].note === 'Note for substep A.' &&
         base[0].speed === 'Suggested time warp: 5×.',
         base ? 'note ' + JSON.stringify(base[0].note) + ' speed ' + JSON.stringify(base[0].speed) : 'no rows');
      ck('...the cont row draws NEITHER note NOR speed line — the head already carries them',
         !!base && base[1].note === null && base[1].speed === null,
         base ? 'cont note ' + JSON.stringify(base[1].note) + ' speed ' + JSON.stringify(base[1].speed) : 'no rows');
      ck('...head B\'s authored speed_text REPLACES the bare rung, verbatim (its own punctuation, not doubled)',
         !!base && base[2].speed === 'Suggested time warp: Custom prose for B, not a bare rung.',
         base ? 'B speed ' + JSON.stringify(base[2].speed) : 'no rows');
      ck('...and the head\'s note + speed draw AFTER its cont check-off, not between the two (layman pass 2, 2026-09-24)',
         !!base && base.order === 'row,row,tail,row' && base[0].tailMet === base[0].met,
         base ? 'DOM order ' + base.order + ' (want row,row,tail,row)' : 'no rows');

      var single = await paint('single');
      ck('...VARIANT: a head + its cont row is still ONE substep — no letters at all',
         !!single && single.length === 2 && single[0].tag === null && single[1].tag === null &&
         single.order === 'row,row,tail' && single[0].note === 'Note for substep A.',
         single ? 'order ' + single.order + ' tags ' + JSON.stringify(single.map(function (r) { return r.tag; })) : 'no rows');
    })();

    /* ---- 11. THE STEP'S ONE-LINE WHY, AND ONE WARP FOR THE WHOLE STEP (2026-09-25, the what /
     * why / how format — OWNER RULING, 2026-09-24: "I like putting the why where you put it. i
     * choose a."). `aim` draws directly under the step's first line and ABOVE the first substep
     * row, in its own class — not `.ckl-crit-note`, which is a substep's tip. A step-level
     * `speed_text` draws ONE "Suggested time warp" line after the rows, and a head without its own
     * `wait_speed` draws none of its own. SYNTHETIC, like section 9, and READ OFF THE DOM.
     * INJECTIONS, proven in place 2026-09-25: the `.ckl-aim` line removed from ui/app.js -> .1 red;
     * the step-level speed block removed -> .3 red. */
    await (async function () {
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_aim_probe'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        P.push({ id: 'zz_aim_probe', category: 'control', manual_ref: 'ZZ-05',
                 title: 'Aim probe', purpose: 'Render fixture.', from: 'hot_full_power',
                 steps: [{ text: 'Verify the probe state.', aim: 'Why this step exists, in one line.',
                           control: '(observe)', wait_speed: 1, speed_text: true,
                           note: 'The step note.',
                           accs: [{ p: 'power_pct', op: '<', v: -1, ask: 'Check thing A.', label: 'A' },
                                  { p: 'power_pct', op: '<', v: -1, ask: 'Check thing B.', label: 'B' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(2600);
      await startFromMenu(page, 'zz_aim_probe');   // `from` = the IC free play just loaded
      await page.waitForTimeout(2200);
      var r = await page.evaluate(function () {
        var card = document.querySelector('.ckl-step.ckl-active');
        if (!card) return null;
        var txt = card.querySelector('.ckl-txt'), aim = card.querySelector('.ckl-aim');
        var rows = card.querySelectorAll('.ckl-crit');
        var speeds = [].map.call(card.querySelectorAll('.ckl-crit-speed'), function (e) { return e.textContent.trim(); });
        var note = card.querySelector('.ckl-step-note');
        function before(a, b) { return !!(a && b) && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }
        /* "directly under": the aim is the next element after the step line */
        return { aim: aim ? aim.textContent.trim() : null, next: !!txt && txt.nextElementSibling === aim,
                 aboveRows: rows.length === 2 && before(aim, rows[0]),
                 weight: aim ? getComputedStyle(aim).fontWeight : null, isNote: !!aim && aim.classList.contains('ckl-crit-note'),
                 speeds: speeds, speedAfterRows: speeds.length === 1 && before(rows[1], card.querySelector('.ckl-step-speed')),
                 speedBeforeNote: before(card.querySelector('.ckl-step-speed'), note) };
      });
      ck('#aim: the one-line WHY draws directly under the step line and ABOVE the first substep row',
         !!r && r.aim === 'Why this step exists, in one line.' && r.next && r.aboveRows,
         r ? JSON.stringify({ aim: r.aim, next: r.next, aboveRows: r.aboveRows }) : 'the probe leg did not render');
      ck('...lighter than the step line (weight 400), and its own class, not a substep note',
         !!r && r.weight === '400' && !r.isNote, r ? 'font-weight ' + r.weight + ', ckl-crit-note ' + r.isNote : 'no card');
      ck('...a step-level warp draws ONCE, after the substep rows and before the step Note; the heads draw none',
         !!r && r.speeds.length === 1 && r.speeds[0] === 'Suggested time warp: 1×.' && r.speedAfterRows && r.speedBeforeNote,
         r ? JSON.stringify(r.speeds) + ' after rows ' + r.speedAfterRows + ' before note ' + r.speedBeforeNote : 'no card');
    })();

    /* ---- 10. A `below_1m` ROW PAST THE MARK SAYS WHERE THE MARK IS (quality pass, 2026-09-24,
     * `pwr_startup` 9a). Measured in headless Edge, seed 42, prediction 211: a stop at 209 or 211
     * never ticks 9a and the card said only "It ticks after the rods have been still for a
     * plant-minute". The line draws only once the reading is already past prediction-minus-N.
     * SYNTHETIC row, and the instructor's 1/M table is planted through RD.OneOverMCore itself so
     * the printed prediction is exactly bank+d: first d = +5 (mark = bank+2, not past: no line),
     * then d = +1 on the SAME card (mark = bank-2, past: the line). The second read is also the
     * render-key proof — `met` and `no_1m` do not move between the two, so a key that ignores
     * `pred_1m`/`obs` leaves the first paint standing. */
    await (async function () {
      await page.goto(url + '&dev=1', { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_1m_probe'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        P.push({ id: 'zz_1m_probe', category: 'control', manual_ref: 'ZZ-05', title: '1/M mark probe',
                 purpose: 'Render fixture.', from: 'hot_full_power',
                 steps: [{ text: 'Stop short of the prediction.', control: '(observe)', accs_ordered: true,
                           accs: [{ p: 'control_bank_steps', op: 'stopped', v: 600, below_1m: 3,
                                    ask: 'Stop 3 short.', label: 'Rods stopped 3 short' },
                                  { p: 'power_pct', op: '<', v: -1, ask: 'Never.', label: 'never' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await page.click('[data-minit="hot_full_power"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(2600);
      await startFromMenu(page, 'zz_1m_probe');   // `from` = the IC free play just loaded
      await page.waitForTimeout(1500);
      async function plant(d) {
        var bank = await page.evaluate(function (d) {
          var C = RD.OneOverMCore, svc = RD.__dev.service(), s = svc.assembleSnapshot();
          var M = C.fullScale(s), b = C.controlGroup(s).steps, xp = (b + d) / M, tb = svc.instructor.oneOverM;
          C.clear(tb);
          C.add(tb, 0, 1000, s.metadata.sim_time);
          C.add(tb, 0.5, 1000 / (1 - 0.5 / xp), s.metadata.sim_time);
          return b;
        }, d);
        await page.waitForTimeout(1500);
        var r = await page.evaluate(function () {
          var card = document.querySelector('.ckl-step.ckl-active');
          var row = card ? card.querySelector('.ckl-crit') : null;
          var ws = row ? [].map.call(row.querySelectorAll('.ckl-crit-when'), function (e) { return e.textContent.trim(); }) : [];
          var svc = RD.__dev.service(), c = svc.instructor.getSnapshotBlock().checklist || {};
          return { past: ws.filter(function (t) { return /^Past the mark/.test(t); })[0] || null,
                   acc: (c.accs || [])[0] || null };
        });
        r.bank = bank;
        return r;
      }
      var far = await plant(5), near = await plant(1);
      ck('#1/M mark: the fixture row really is graded against the planted prediction (anti-vacuity)',
         !!far.acc && far.acc.pred_1m === far.bank + 5 && !!near.acc && near.acc.pred_1m === near.bank + 1 && !near.acc.met,
         'pred ' + (far.acc && far.acc.pred_1m) + ' / ' + (near.acc && near.acc.pred_1m) + ' bank ' + far.bank + ' / ' + near.bank);
      ck('...a reading NOT past prediction-minus-3 draws no "Past the mark" line',
         !far.past, JSON.stringify(far.past));
      ck('...a reading past it names the prediction, the tick position and the reading — on the SAME card (render key)',
         !!near.past && near.past.indexOf('predicts step ' + (near.bank + 1)) !== -1 &&
         near.past.indexOf('at ' + (near.bank - 2) + ' or below') !== -1 && near.past.indexOf('reads ' + near.bank) !== -1,
         JSON.stringify(near.past));
    })();

    /* THE 10a STOP AS A NUMBER, AND NO STILLNESS COUNT FOR A ROW THAT IS NOT WAITING ON STILLNESS (layman chain pass 2,
     * S-3, 2026-10-15). pwr_startup 10a read "Holding still... 1 of 60 plant-seconds" on entry, before any rod moved,
     * and asked for "3 steps short of the predicted position" from a window the step before said to close. With a
     * prediction printed, a `reach_1m` row ticks on the counter reaching prediction minus 3 (no stillness), so the
     * count graded nothing; the ask now carries the number (`ask_1m`). SYNTHETIC row, the real 10a's fields; the 1/M
     * table planted through RD.OneOverMCore as above, prediction = bank + 10. The CONTROL is the same card with the
     * table cleared: no prediction, so the fallback really is a 60 s stillness wait and its count must draw -- which
     * is what proves the "no count" read above can see a count at all. */
    await (async function () {
      await page.goto(url + '&dev=1', { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_reach_probe'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        P.push({ id: 'zz_reach_probe', category: 'control', manual_ref: 'ZZ-06', title: '1/M reach probe',
                 purpose: 'Render fixture.', from: 'hot_full_power',
                 steps: [{ text: 'Pull to the mark.', control: '(observe)', accs_ordered: true,
                           accs: [{ p: 'control_bank_steps', op: 'stopped', v: 60, latch: true, reach_1m: 3.9,
                                    ask: 'Pull to 3 short of the predicted position.',
                                    ask_1m: 'Pull until Control rods read {stop}, 3 steps short of the predicted {pred}.',
                                    label: 'Rods 3 short' },
                                  { p: 'power_pct', op: '<', v: -1, ask: 'Never.', label: 'never' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await page.click('[data-minit="hot_full_power"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(2600);
      await startFromMenu(page, 'zz_reach_probe');
      await page.waitForTimeout(1500);
      async function read(d) {
        var bank = await page.evaluate(function (d) {
          var C = RD.OneOverMCore, svc = RD.__dev.service(), s = svc.assembleSnapshot();
          var M = C.fullScale(s), b = C.controlGroup(s).steps, tb = svc.instructor.oneOverM;
          C.clear(tb);
          if (d != null) {
            var xp = (b + d) / M;
            C.add(tb, 0, 1000, s.metadata.sim_time);
            C.add(tb, 0.5, 1000 / (1 - 0.5 / xp), s.metadata.sim_time);
          }
          return b;
        }, d);
        await page.waitForTimeout(3000);
        var r = await page.evaluate(function () {
          var card = document.querySelector('.ckl-step.ckl-active');
          var row = card ? card.querySelector('.ckl-crit') : null;
          var c = RD.__dev.service().instructor.getSnapshotBlock().checklist || {};
          return { text: row ? row.textContent : '', prog: row ? !!row.querySelector('.ckl-prog') : null,
                   acc: (c.accs || [])[0] || null };
        });
        r.bank = bank;
        return r;
      }
      var withP = await read(10), noP = await read(null);
      ck('#10a: the fixture row is graded against the planted prediction, not yet reached (anti-vacuity)',
         !!withP.acc && withP.acc.pred_1m === withP.bank + 10 && !withP.acc.met,
         'pred ' + (withP.acc && withP.acc.pred_1m) + ' bank ' + withP.bank);
      ck('#10a: with a prediction the ask names the stop as a number (prediction minus 3) and the prediction',
         withP.text.indexOf('read ' + (withP.bank + 7) + ', 3 steps short of the predicted ' + (withP.bank + 10)) !== -1,
         JSON.stringify(withP.text.slice(0, 140)));
      ck('#10a: ...and draws no "Holding still" count before any rod has moved',
         withP.prog === false && withP.text.indexOf('Holding still') === -1, 'prog ' + withP.prog);
      ck('#10a CONTROL: no prediction -> the plain ask and the fallback stillness count, which is a real 60 s wait',
         !!noP.acc && noP.acc.no_1m === true && noP.text.indexOf('Pull to 3 short of the predicted position.') !== -1 &&
         noP.prog === true && noP.text.indexOf('Holding still') !== -1, 'no_1m ' + (noP.acc && noP.acc.no_1m) + ', prog ' + noP.prog);
    })();

    /* 11b NAMES THE 1/M CRITICAL POINT AS A NUMBER (2026-11-06-develop-a; OWNER, 2026-11-05: "step 11b should suggest to
     * lower steps to the critical point indicated on the 1/m startup plot instead of suggesting about 12 steps"). A
     * `show_1m` row is DISPLAY ONLY: the runtime publishes the printed prediction as `pred_1m` so `ask_1m` can draw it
     * (every {pred}, not the first), the row grades on its own op, and it never flags `no_1m` (that fallback line says
     * "ticks once the rods have been still", which is a 1/M-GRADED row's, not this one's). SYNTHETIC row with the real
     * 11b's grading fields; the table planted as above, prediction = bank - 10. CONTROL: the table cleared -> the plain
     * ask, no number, no fallback line. Plus the shipped 11b row's own flags, so the fixture cannot drift from it. */
    await (async function () {
      await page.goto(url + '&dev=1', { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      var real = await page.evaluate(function () {
        var st = (window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id === 'pwr_startup'; })[0] || {}).steps || [];
        var row = ((st[10] || {}).accs || [])[1] || {}, act = ((st[10] || {}).do || []).filter(function (d) { return d.t_1m && d.rows.indexOf(1) >= 0; })[0] || {};
        return { show: row.show_1m === true, op: row.op, reach: row.reach_1m, below: row.below_1m, n: (String(act.t_1m || '').match(/\{pred\}/g) || []).length };
      });
      ck('#11b: the shipped row is display-only show_1m on its own Startup rate band, its action (t_1m) names {pred}',
         real.show && real.op === '~' && real.reach == null && real.below == null && real.n >= 1, JSON.stringify(real));
      await page.evaluate(function () {
        var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_show_probe'; });
        window.RD.MANUAL_PROCEDURES.pwr2 = P;
        P.push({ id: 'zz_show_probe', category: 'control', manual_ref: 'ZZ-07', title: '1/M show probe',
                 purpose: 'Render fixture.', from: 'hot_full_power',
                 steps: [{ text: 'Insert to the mark.', control: '(observe)',
                           accs: [{ p: 'power_pct', op: '<', v: -1, still_s: 120, show_1m: true,
                                    ask: 'Insert near the critical point on the plot.',
                                    ask_1m: 'Insert near the critical point on the plot, step {pred}: hold until it reads {pred}.',
                                    label: 'never' },
                                  { p: 'power_pct', op: '<', v: -1, ask: 'Never.', label: 'never 2' }] }] });
      });
      await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await page.click('[data-minit="hot_full_power"]', { timeout: 4000 }).catch(function () {});
      await page.waitForTimeout(200);
      await startFreePlay(page).catch(function () {});
      await page.waitForTimeout(2600);
      await startFromMenu(page, 'zz_show_probe');
      await page.waitForTimeout(1500);
      async function read(d) {
        var bank = await page.evaluate(function (d) {
          var C = RD.OneOverMCore, svc = RD.__dev.service(), s = svc.assembleSnapshot();
          var M = C.fullScale(s), b = C.controlGroup(s).steps, tb = svc.instructor.oneOverM;
          C.clear(tb);
          if (d != null) {
            var xp = (b + d) / M;
            C.add(tb, 0, 1000, s.metadata.sim_time);
            C.add(tb, 0.5, 1000 / (1 - 0.5 / xp), s.metadata.sim_time);
          }
          return b;
        }, d);
        await page.waitForTimeout(3000);
        return Object.assign(await page.evaluate(function () {
          var card = document.querySelector('.ckl-step.ckl-active');
          var row = card ? card.querySelector('.ckl-crit') : null;
          var c = RD.__dev.service().instructor.getSnapshotBlock().checklist || {};
          return { text: row ? row.textContent : '', acc: (c.accs || [])[0] || null };
        }), { bank: bank });
      }
      var withP = await read(-10);
      /* THE CARD DOES NOT REBUILD ON A show_1m ROW'S READING (critic round 1, 2026-11-06-develop-a). The render key took
       * `pred_1m:obs` for any row with a prediction; on a show_1m row `obs` is the raw graded float (STARTUP RATE on 11b),
       * so #cklRun was rebuilt every broadcast -- MEASURED 94 rebuilds in 9.4 plant-s, the #687 blink class. Here the
       * row grades REACTOR POWER, a noisy channel at hot_full_power; anti-vacuity: `obs` must move during the window. */
      var churn = await page.evaluate(function () {
        return new Promise(function (res) {
          var el = document.getElementById('cklRun'), n = 0, obs = [];
          var mo = new MutationObserver(function (rs) { rs.forEach(function (r) { if (r.target === el && r.type === 'childList') n++; }); });
          mo.observe(el, { childList: true });
          var svc = RD.__dev.service();
          var iv = setInterval(function () { var c = svc.instructor.getSnapshotBlock().checklist || {}; var a = (c.accs || [])[0]; if (a) obs.push(a.obs); }, 250);
          setTimeout(function () { mo.disconnect(); clearInterval(iv);
            res({ rebuilds: n, distinct: obs.filter(function (v, i) { return obs.indexOf(v) === i; }).length }); }, 4000);
        });
      });
      ck('#11b: a show_1m row with a prediction does not rebuild the card on its reading (#687 class): under 10 #cklRun rebuilds in 4 s',
         churn.distinct >= 3 && churn.rebuilds < 10, 'rebuilds ' + churn.rebuilds + ', distinct readings ' + churn.distinct);
      var noP = await read(null);
      var want = withP.bank - 10;
      ck('#11b: a show_1m row publishes the planted prediction and stays ungraded by it (no no_1m flag)',
         !!withP.acc && withP.acc.pred_1m === want && withP.acc.no_1m === false && !withP.acc.met,
         'pred ' + (withP.acc && withP.acc.pred_1m) + ' want ' + want + ', no_1m ' + (withP.acc && withP.acc.no_1m));
      ck('#11b: ...and its ask draws the prediction as a number at EVERY {pred}, with no fallback line',
         withP.text.indexOf('step ' + want + ': hold until it reads ' + want + '.') !== -1 && withP.text.indexOf('{pred}') === -1 &&
         withP.text.indexOf('shows no prediction') === -1, JSON.stringify(withP.text.slice(0, 160)));
      ck('#11b CONTROL: no prediction -> the plain ask, no number, no "shows no prediction" line',
         !!noP.acc && noP.acc.pred_1m == null && noP.acc.no_1m === false && noP.text.indexOf('Insert near the critical point on the plot.') !== -1 &&
         noP.text.indexOf('shows no prediction') === -1, 'pred ' + (noP.acc && noP.acc.pred_1m) + ' ' + JSON.stringify(noP.text.slice(0, 120)));
    })();

    /* A WAIT-FIRST STEP HANDS THE CLOCK BACK WHEN ITS WAIT IS MET (layman TMI pass 5, S-1, 2026-10-15). TMI-2 step 9
     * ("Once SUBCOOLING MARGIN pegs at -50 °F, press OFF") ran 60x until OFF: the press row had no rung of its own
     * and inherited the step's, so a player who looked away when the margin pegged lost RCS INVENTORY 24 -> 20 %. The
     * press row now carries `wait_speed: 1`. SYNTHETIC wait_first step, the real step's shape: a step rung of 60x, a
     * wait row that is already met, then the press row. The clock the APP drives (cklStepSpeed, auto) is read off the
     * service. The CONTROL is the same step with the press row's rung removed: it must still run at 60x, which is the
     * defect -- and the proof the read can see a 60x clock. Plus the real step's own field, so the fixture cannot
     * drift from what ships. */
    await (async function () {
      async function speedFor(pressRung) {
        await page.goto(url + '&dev=1', { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        await page.evaluate(function (pr) {
          var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_waitfirst_probe'; });
          window.RD.MANUAL_PROCEDURES.pwr2 = P;
          var press = { cmd: { action: 'set_rcp', running: false }, label: 'OFF pressed' };
          if (pr) press.wait_speed = pr;
          P.push({ id: 'zz_waitfirst_probe', category: 'control', manual_ref: 'ZZ-07', title: 'wait-first probe',
                   purpose: 'Speed fixture.', from: 'hot_full_power',
                   steps: [{ text: 'Once the reading arrives, press OFF.', control: 'RCP ON/OFF', wait_first: true, wait_speed: 60,
                             cmd: { action: 'set_rcp', running: false }, hold: 3900,
                             accs: [{ p: 'power_pct', op: '<', v: 1000, label: 'the reading arrived' }, press] }] });
        }, pressRung || 0);
        await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
        await page.waitForTimeout(200);
        await page.click('[data-minit="hot_full_power"]', { timeout: 4000 }).catch(function () {});
        await page.waitForTimeout(200);
        await startFreePlay(page).catch(function () {});
        await page.waitForTimeout(2600);
        await startFromMenu(page, 'zz_waitfirst_probe');
        await page.waitForTimeout(4000);
        return page.evaluate(function () {
          var svc = RD.__dev.service(), c = svc.instructor.getSnapshotBlock().checklist || {};
          return { acc: (c.accs || []).map(function (a) { return !!(a && a.met); }), speed: svc.timeAcceleration };
        });
      }
      var fixed = await speedFor(1), ctl = await speedFor(0);
      ck('#wait-first: the wait row is met and the press row is not, in both fixtures (anti-vacuity)',
         fixed.acc[0] && !fixed.acc[1] && ctl.acc[0] && !ctl.acc[1], JSON.stringify([fixed.acc, ctl.acc]));
      ck('#wait-first: once the wait is met, a press row with its own 1x rung drops the clock to 1x',
         fixed.speed === 1, 'speed ' + fixed.speed);
      ck('#wait-first CONTROL: without that rung the press row inherits the step rung (60x, the reported defect)',
         ctl.speed === 60, 'speed ' + ctl.speed);
      /* the shipped-shape check (retired `pwr_tmi2_incident` step 9: wait_first, 60x step, OFF row at 1x) left with that leg, 2026-12-12 */
    })();

    /* HOLD FULL POWER RIDES ITS WAITS (#932 critic M1). A step carrying a `cmd` is held at 1x until that press, and 2 and 3 wait
     * ten to twenty plant-minutes before their first one. Since 2026-12-25 they have no `cmd`, so no `wait_first` either. Read off the live
     * clock, nothing pressed. INJECTION-PROVEN: the same fixture with a `cmd` put back reads 1x (the CONTROL below). */
    await (async function () {
      async function speedAt(idx, strip) {
        await page.goto(url + '&dev=1', { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
        await page.waitForTimeout(200);
        await startFreePlay(page).catch(function () {});
        await page.waitForTimeout(1500);
        /* a dilution on its way, so neither step is already met. The rods stay where they are: while they move, or with the water out of range, the clock is not the step's own (2026-12-26) */
        await page.evaluate(function () { var svc = RD.__dev.service(); svc.attentionStops = false;
          svc.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.round(svc.instructor._grade(svc.instructor._lastSnapshot, { p: 'boron_ppm', op: '>', v: 0 }).value) - 45 });
          svc.handleCommand({ action: 'rod_speed', speed: 'slow' });
          svc.handleCommand({ action: 'set_speed', value: 10 }); });
        await page.waitForTimeout(9000);
        await page.evaluate(function (a) {
          var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id === 'pwr_hold_power'; })[0], svc = RD.__dev.service();
          if (a.strip) P.steps[a.idx].cmd = { action: 'rod_nudge', group_id: 'control', steps: 8 };   // the shape these steps had: a press of their own
          svc.attentionStops = false;
          svc.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_hold_power' });
          var c = svc.instructor.checklist; c.idx = a.idx; c.catchUp = false; c.stepAt = null; c.awaitingAck = false; c.cmdSeen = false; c.predBags = {};
        }, { idx: idx, strip: strip });
        await page.waitForTimeout(3000);
        return page.evaluate(function () { var svc = RD.__dev.service(), c = svc.instructor.getSnapshotBlock().checklist || {};
          return { step: c.step_index, cmd: c.cmd_seen, ack: !!c.awaiting_ack, speed: svc.timeAcceleration, running: svc.running }; });
      }
      var h2 = await speedAt(1), h3 = await speedAt(2), h4 = await speedAt(3), hc = await speedAt(1, true);
      ck('#932: hold-power steps 2 and 3 run at 60x from entry, before any rod is touched',
         h2.step === 1 && !h2.cmd && !h2.ack && h2.speed === 60 && h3.step === 2 && !h3.cmd && !h3.ack && h3.speed === 60, JSON.stringify([h2, h3]));
      ck('#932: ...and step 4, whose press comes first, waits at 1x', h4.step === 3 && h4.speed === 1, JSON.stringify(h4));
      ck('#932 CONTROL: with a press of its own and no `wait_first`, step 2 sits at 1x (the reported defect)', hc.step === 1 && !hc.ack && hc.speed === 1, JSON.stringify(hc));
      /* THE PLAYER'S SPEED COMES BACK WHEN THE RODS STOP (critic round 2, M1). `moving_speed` drops the clock to 5x; a player who had
       * pressed his own rung stayed at 5x for the rest of the step. Two moves each, on both shipped users of the field.
       * INJECTION-PROVEN: the `cklAuto.back` assignment
       * removed -> both read 5x. */
      async function rodsThenBack(leg, idx, preset, pre, rung, step, sp) {
        await page.goto(url + '&dev=1', { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        await page.click('[data-mmode="free"]', { timeout: 4000 }).catch(function () {});
        await page.waitForTimeout(200);
        if (preset) await page.click('[data-minit="' + preset + '"]', { timeout: 4000 }).catch(function () {});
        await startFreePlay(page).catch(function () {});
        await page.waitForTimeout(1500);
        await page.evaluate(function (a) { var svc = RD.__dev.service(); svc.attentionStops = false;
          if (a.sp === 'slow') svc.instructor._lookNow = function () {};   /* the water leaves its range on some machines, and the clock then comes down for that (run_rod_hold grades it); this ride is about the button alone */
          a.pre.forEach(function (c) { var by = /^The Boron reading minus (\d+)$/.exec(c.value); if (by) c.value = Math.round(svc.instructor._grade(svc.instructor._lastSnapshot, { p: 'boron_ppm', op: '>', v: 0 }).value) - by[1];   /* over 50 off is a wrong number: 1x */ svc.handleCommand(c); }); svc.handleCommand({ action: 'set_speed', value: 10 }); if (a.sp) svc.handleCommand({ action: 'rod_speed', speed: a.sp }); }, { pre: pre, sp: sp });
        await page.waitForTimeout(9000);
        await page.evaluate(function (a) { var svc = RD.__dev.service();
          svc.handleCommand({ action: 'start_checklist', procedure_id: a.leg });
          var c = svc.instructor.checklist; c.idx = a.idx; c.catchUp = false; c.stepAt = null; c.awaitingAck = false; c.cmdSeen = true; c.predBags = {}; c.accsState = null;
        }, { leg: leg, idx: idx });
        await page.waitForTimeout(2500);
        await page.click('#speed [data-speed="' + rung + '"]');
        await page.waitForTimeout(800);
        var out = [await page.evaluate(function () { return RD.__dev.service().timeAcceleration; })];
        for (var m = 0; m < 2; m++) {
          await page.evaluate(function (z) { RD.__dev.service().handleCommand({ action: 'rod_nudge', group_id: 'control', steps: z[0], speed: z[1] }); }, [step, sp || 'normal']);
          await page.waitForFunction(function () { return RD.__dev.service().timeAcceleration === 5; }, { timeout: 5000, polling: 50 }).catch(function () {});
          var mid = await page.evaluate(function () { return RD.__dev.service().timeAcceleration; });
          await page.waitForTimeout(7000);
          out.push(mid, await page.evaluate(function () { return RD.__dev.service().timeAcceleration; }));
        }
        return out;
      }
      var rHold = await rodsThenBack('pwr_hold_power', 1, null, [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 'The Boron reading minus 28' }], 60, -2, 'slow');   /* 28 ppm outlasts the two moves; less finishes the step */
      ck('hold-power 2 with SLOW lit: the clock stays at 60x while the rods move (owner, 2026-12-25)', rHold.join() === '60,60,60,60,60', rHold.join());
      var rMed = await rodsThenBack('pwr_hold_power', 1, null, [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 'The Boron reading minus 45' }], 60, -10, 'normal');
      ck('...and with MED lit it comes down to 10x when they move', rMed[1] === 10 && rMed[3] === 10, rMed.join());
      var rUp = await rodsThenBack('pwr_startup', 7, 'hot_zero_power', [], 10, 10);
      ck('#932: startup 8, a player who pressed 10x gets 10x back after each rod move', rUp.join() === '10,5,10,5,10', rUp.join());
    })();

  } catch (err) {
    ck('the gate ran to completion', false, String((err && err.message) || err).slice(0, 160));
  }

  await browser.close();
  srv.close();
  console.log(C.bold + '\nCHECKLIST RELEVANCE: ' + (nFail ? C.red + nFail + ' FAILED' : C.green + 'PASS') +
    C.off + '  ' + nPass + ' passed / ' + (nPass + nFail) + ' checks\n');
  process.exit(nFail ? 1 : 0);
})();
