/*
 * verify_flags_ui.js — what the feature flags actually DO to the shipped UI (#241).
 *
 * run_flags.js proves the registry is complete and the resolver answers correctly.
 * Neither says the control room OBEYS it — and every defect found while building
 * this was on that side of the line: a Features row that stayed on screen because
 * `.set-row { display: flex }` beats the `hidden` attribute (the DOM property read
 * back true the whole time), and a second entry point to checklists in the
 * instructor card that the first pass never gated.
 *
 * So this drives the real page. It asserts VISIBILITY, not element properties —
 * "the button is not on screen" is the claim that matters, and it is the one the
 * property check got wrong.
 *
 * Three builds are exercised:
 *   dev      — the repo as it stands: everything offered, Features panel present
 *   public   — RD_CHANNEL pinned to 'public', i.e. exactly what `main` deploys
 *   override — the same public build with ?flags= / the panel, the routes the
 *              owner uses to inspect a gated feature on the live site
 *
 * Run: node test/verify_flags_ui.js
 */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
var SHELL = 'file:///' + path.join(ROOT, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&mmode=free';
// `&mmode=` is the dev/screenshot door that keeps the Campaign and Scenarios tabs drawn (#660 item 19
// removed them from the player's window); this gate probes those areas through it.
var LANDING = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');

var pass = 0, fail = 0;
var C = { red: '[31m', green: '[32m', dim: '[2m', bold: '[1m', off: '[0m' };
function ck(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log((ok ? C.green + 'PASS' : C.red + 'FAIL') + C.off + '  ' + name +
    (ok || detail == null ? '' : C.dim + '   -> ' + detail + C.off));
}

// Pin RD_CHANNEL before site/channel.js loads: a non-writable property makes the
// stamp file's plain assignment a silent no-op, which is how a production build
// is reproduced without editing a tracked file.
/* THE WALKTHROUGHS TAB IS GONE (#818, owner ruling 2026-10-01): the list is Main Menu ->
 * Walkthroughs, which loads each leg's own starting condition. The checks below started a
 * walkthrough ON THE PLANT AS IT SAT, so they now press the Manual's Procedures (live)
 * "Walkthrough" button, the player route with exactly those semantics (no reset). Idempotent:
 * an already-open manual just re-selects the page. */
/* The walkthrough warns for two real seconds at 1x before it raises the clock (verify_warp_frame.js owns the warning; owner, 2026-12-22):
 * a reading of the raised speed is taken after it. */
var WARNED = 3800;
async function openManualProcs(page) {
  var open = await page.evaluate(function () { var o = document.getElementById('manualOverlay'); return !!o && !o.hidden; });
  if (!open) await page.click('#manualBtn', { timeout: 4000 });
  await page.click('#manualNav [data-msec="procedures"]', { timeout: 4000 });
  await page.waitForTimeout(250);
}
/* The idle Instructor's "Try the walkthroughs" bar - the `checklists` flag's on-screen surface
 * now the side picker is gone. `idle` guards the negative half: the slot must be drawn. */
function launcherState(page) {
  return page.evaluate(function () {
    var cur = document.getElementById('instrCurrent');
    var bar = document.querySelector('#instrCurrent [data-open-ckl]');
    var r = bar ? bar.getBoundingClientRect() : null;
    return { idle: !!cur && cur.classList.contains('instr-standby'), bar: !!r && r.width > 0 && r.height > 0 };
  });
}

function pinChannel(ch) {
  return 'Object.defineProperty(window, "RD_CHANNEL", { value: ' + JSON.stringify(ch) +
    ', writable: false, configurable: false });';
}

(async function () {
  var playwright = require('playwright');
  var browser = await playwright.chromium.launch({ headless: true });

  // The first-run hook is a modal that eats clicks. Hide it (rather than pressing
  // Skip, which would persist hook_done) once its own assertion is made.
  /* Settings is a MODAL since #439, and the Features row lives inside it. Everything
   * below that asks "is Features offered on this channel?" must therefore open Settings
   * first — otherwise `isVisible('#featureRow')` is false because the modal is shut, and
   * the check passes its public half for the wrong reason while its dev half fails. That
   * is the vacuous-guard failure this very file's comments record twice already; a
   * visibility probe that cannot tell "gated off" from "not on screen" is not measuring
   * the flag any more. */
  async function openSettings(page) {
    if (await page.isVisible('#settingsOverlay')) return;
    await page.click('#settingsBtn');
    await page.waitForSelector('#settingsOverlay', { state: 'visible' });
  }
  async function closeSettings(page) {
    if (await page.isVisible('#settingsOverlay')) await page.click('#settingsClose');
  }
  // #missionBtn is gone with the Operate tab (#439), and the .sim-status bar that replaced it
  // is gone too (#689). #mainMenuBtn — "Main Menu", beside Settings — is the shipped entry
  // point to this window now, so this is the path a player takes, not a test-only door.
  async function openMission(page, tab) {
    var open = await page.evaluate(function () { return !document.getElementById('missionOverlay').hidden; });
    if (!open) await page.click('#mainMenuBtn');
    await page.click('[data-mmode="' + tab + '"]');
    return (await page.textContent('#mpContent')) || '';
  }
  // The category rows the Main Menu lists (#816) — the first view's whole decision, read off the DOM.
  async function menuCats(page) {
    return page.$$eval('#mpModes [data-mmode]', function (els) { return els.map(function (e) { return e.getAttribute('data-mmode'); }); });
  }
  async function build(channel, url) {
    var ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (channel) await ctx.addInitScript(pinChannel(channel));
    var page = await ctx.newPage();
    await page.goto(url || SHELL);
    await page.waitForSelector('#mainMenuBtn');
    // CLOSE THE PLANT & MISSION WINDOW, which is up on load since 2026-08-11. It covers the
    // board and intercepts every click this file then makes. (It replaced the selection
    // screen that used to be dismissed here; that overlay no longer exists.)
    //
    // Dismissed the way a PLAYER dismisses it rather than by adding a deep-link param to
    // the URL — a deep link would work and would mean this file tests a boot path no
    // visitor takes, which is the shape HR10 warns about.
    if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');
    return { ctx: ctx, page: page };
  }
  /* THE HEADER CLOCK IS NEVER DRAWN UNDER THE TEST BUILD BADGE (2026-10-02, #819 layman S-8).
   * At a 1600 px window on dev/preview the brand ran 53 px under #clock ("TEST BUILD 0:18"); the
   * public channel hides the badge and never overlapped. Area of intersection of the two boxes,
   * at three window widths, so a wrap that only works at one width still reads red. */
  async function clockOverlap(page) {
    var out = [];
    for (var w of [1366, 1600, 1920]) {
      await page.setViewportSize({ width: w, height: 1000 });
      await page.waitForTimeout(150);
      out.push(await page.evaluate(function (w) {
        var t = document.querySelector('.logo-test'), c = document.getElementById('clock');
        if (!t || !c) return { w: w, px: -1 };
        var a = t.getBoundingClientRect(), b = c.getBoundingClientRect();
        var ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        var oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return { w: w, shown: getComputedStyle(t).display !== 'none', px: Math.round(ox * oy) };
      }, w));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    return out;
  }

  // ------------------------------------------------------- the dev build
  var b = await build(null);
  ck('dev: build reports the dev channel', await b.page.evaluate(function () { return RD.Flags.baseChannel(); }) === 'dev');
  // RETIRED (owner ruling, 2026-07-30: the training campaign help copy "is being removed
  // and replaced with something else… going to open with a short tour instead", and the
  // campaign is being closely owner-directed). bf41f67 deleted #hookPrompt and the "start
  // the training campaign" help copy, so TWO PAIRED GUARDS lost their subject:
  //   dev "first-run hook IS offered"       + public "first-run hook is NOT offered"
  //   dev "help guide promises the campaign" + public "no longer promises the campaign"
  // In each pair the dev half FAILED and the public half went VACUOUS — passing because its
  // pattern no longer appears anywhere, which is how a deleted test passes. Third and fourth
  // instance of that in this one file today: it is a structural weakness of paired flag
  // guards, not bad luck. Retired rather than re-pointed at #tourOverlay, because the tour
  // carries NO data-flag — it shows on BOTH channels, so the channel distinction these
  // guarded no longer exists. Re-point them only if the tour is deliberately gated later.
  await openSettings(b.page);
  ck('dev: Features row is offered', await b.page.isVisible('#featureRow'));
  /* The instructor callout setting was removed (OWNER 2026-12-12: "Remove the dead instructor callout option"). Settings must not offer it
   * again: no #calloutSeg, no [data-callout] button, no row labelled "callout". */
  var calloutRow = await b.page.evaluate(function () {
    var ov = document.getElementById('settingsOverlay');
    return { seg: !!document.getElementById('calloutSeg'), btn: !!document.querySelector('[data-callout]'),
      label: !!ov && /callout/i.test(ov.textContent || '') };
  });
  ck('dev: Settings no longer offers the instructor callout option', !calloutRow.seg && !calloutRow.btn && !calloutRow.label, JSON.stringify(calloutRow));
  await closeSettings(b.page);
  // The side picker went with the Walkthroughs tab (#818); the launcher that stays on screen is
  // the idle Instructor's bar, which opens Main Menu -> Walkthroughs.
  var lsDev = await launcherState(b.page);
  ck('dev: the walkthrough launcher is offered', lsDev.bar, JSON.stringify(lsDev));
  /* ---- THE ACTIVE STEP CARD SAYS WHICH CONTROL TO USE (#598 item 13) --------------------
   * The card was collapsed to the instruction alone, and measuring the cost produced the
   * owner's ruling to promote the control back out: only 41 % of the 46 pwr2 steps carrying a
   * control name it in their instruction text, so 27 steps had no visible answer to "which
   * knob". This asserts it IN THE RENDERED DOM and not by scanning app.js for the string —
   * #485's lesson, where `/\(partial\)/` passed green against `(false ? ' (partial)' : '')`.
   * A source scan cannot tell you a string is reachable; starting a real checklist can.
   *
   * Deliberately NOT pinned to a particular step's wording: the claim is that the active card
   * carries a `.ckl-use` line naming a control, which survives any content edit and fails the
   * moment the block is folded back into Details. */
  await openManualProcs(b.page);   // started as the plant sits: the Manual's Walkthrough button (#818)
  /* ⚠ THE FIRST LISTED CHECKLIST IS NOT A FIXTURE — PICK THE ONE THAT CAN ANSWER THE QUESTION
   * (2026-09-15). This used to click `#cklMenu [data-ckl-start]`, whichever that was, and the
   * step it landed on is an OBSERVE step, whose "Watch for:" line is drawn by a DIFFERENT branch
   * of `renderChecklist`. MEASURED: with the deleted "Use <control>: <target>" branch put back,
   * the check below still PASSED — it could never see the rung it exists to forbid. `.ckl-use`
   * is drawn only under the ACTIVE step (`if (active)` in renderChecklist), so the only way to
   * exercise the DO branch is to start a walkthrough whose FIRST step carries a real control.
   * Chosen from `RD.MANUAL_PROCEDURES` for the running plant, so no content edit can quietly
   * turn it back into the observe case — it would have to remove every controlled first step,
   * which the `err` return below reports rather than passing over. */
  var cklStarted = await b.page.evaluate(function () {
    var snap = (window.RD && RD.PwrBoard && RD.PwrBoard.lastSnapshot) ? RD.PwrBoard.lastSnapshot() : null;
    var pid = (snap && snap.metadata && snap.metadata.plant_id) || null;
    var pool = ((window.RD || {}).MANUAL_PROCEDURES || {})[pid] || [];
    function procOf(id) { for (var i = 0; i < pool.length; i++) if (pool[i].id === id) return pool[i]; return null; }
    var btns = Array.prototype.slice.call(document.querySelectorAll('#manualContent [data-checklist]'));
    var fallback = btns[0] || null;
    for (var b = 0; b < btns.length; b++) {
      var p = procOf(btns[b].getAttribute('data-checklist'));
      var s0 = p && p.steps && p.steps[0];
      if (s0 && s0.control && !/^\(observe/i.test(s0.control)) { btns[b].click(); return 'do:' + p.id; }
    }
    if (!fallback) return false;
    fallback.click();
    return 'fallback';
  });
  if (cklStarted) {
    await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 }).catch(function () {});
    /* ⚠ DATA-DRIVEN, NOT FIXTURE-DRIVEN, and the first cut of this check was the latter. It
     * asserted a `.ckl-use` line simply EXISTS on the active step — and passed, because the
     * picker happened to start one of the three checklists whose first step carries a control.
     * The other three open on an obs() confirmation with no control and no target, and 13 of the
     * 61 pwr2 steps are that shape, so the check was pinned to which procedure the menu listed
     * first. Found by screenshotting the card and reading `use line: null` under a green gate.
     *
     * The claim is CONDITIONAL and that is what makes it honest: when the active step HAS a
     * control the card must name it OUTSIDE the fold; when it has none there must be no line.
     * Both halves are read from the step's own data via RD.MANUAL_PROCEDURES, so no content edit
     * can turn this green or red for the wrong reason. */
    var seen = await b.page.evaluate(function () {
      var a = document.querySelector('.ckl-step.ckl-active');
      if (!a) return { err: 'no active step card' };
      var steps = Array.prototype.slice.call(document.querySelectorAll('.ckl-step'));
      var idx = steps.indexOf(a);
      var head = document.querySelector('.ckl-head b');
      /* the heading is "Startup Part 2 — <title>" for a cycle leg (#816 review); the pool is keyed by the bare title */
      var title = head ? (head.textContent || '').trim().replace(/^(Startup|Shutdown) Part \d — /, '') : null;
      /* THE POOL IS THE RUNNING PLANT'S, read off the live snapshot — NOT a hard-coded
       * 'pwr2'. The first cut hard-coded it and this check went red against a correctly
       * rendered card: this build boots the retired engine, whose pwr_startup step 1 IS an
       * observation with a target, while pwr2's step 1 has neither. The two pools share
       * procedure TITLES, so a title lookup in the wrong pool silently answers about a
       * different plant's step — the #557 family, in a test. */
      var snap = (window.RD && RD.PwrBoard && RD.PwrBoard.lastSnapshot) ? RD.PwrBoard.lastSnapshot() : null;
      var pid = (snap && snap.metadata && snap.metadata.plant_id) || null;
      var all = (window.RD || {}).MANUAL_PROCEDURES || {};
      var pool = (pid && all[pid]) || [];
      var proc = null;
      for (var i = 0; i < pool.length; i++) if ((pool[i].title || '').trim() === title) proc = pool[i];
      var st = (proc && proc.steps) ? proc.steps[idx] : null;
      var el = a.querySelector('.ckl-use');
      return { idx: idx, title: title, found: !!proc, plant: pid,
               control: st ? (st.control || null) : undefined,
               target: st ? (st.target || null) : undefined,
               line: el ? (el.textContent || '').trim() : null };
    });
    /* ⚠ THE CLAIM IS NOW THE OPPOSITE OF WHAT #598 item 13 ASSERTED, AND THAT IS A RULING, NOT A
     * REGRESSION *(OWNER RULING, 2026-09-14/15: "Hide it in the renderer")*. The authored step
     * file `Blueprint/WALKTHROUGH_STEPS_OWNER.md` carries the "Use <control>: <target>" rung on
     * one of the nineteen steps that declare a `control`, so the rung is the renderer's addition
     * and the renderer stops drawing it. The #598 ruling was made against a card collapsed to the
     * instruction alone; it is superseded.
     *
     * THE CHECK IS INVERTED, NOT DELETED: the active step must draw NO `.ckl-use` line, so the
     * rung coming back reddens it. Read from the step's own data through `RD.MANUAL_PROCEDURES`,
     * so no content edit can turn it green or red for the wrong reason — the property #598's
     * author built in.
     *
     * INJECTION-PROVEN, and the FIRST cut of this inversion was HOLLOW. With the deleted
     * `renderChecklist` branch put back it still passed, because the walkthrough the picker
     * happened to start opens on an OBSERVE step and `.ckl-use` renders only under the active
     * one. With the selection above pointed at a controlled first step it goes RED naming the
     * line: `pwr step 1 of "Mode 1, At Power — raise power" ... got "Use Rod Speed: small,
     * steady power rise"`. That is the difference between testing the ruling and restating the
     * renderer.
     *
     * ⚠ WHAT IT DOES NOT COVER, stated rather than implied: the `wantWatch` clause below — an
     * OBSERVE step must still draw "Watch for:" — is reached only on the fallback path, when no
     * listed walkthrough opens on a controlled step. On this build one always does, so that
     * half is UNASSERTED here. It is not a second check pretending to be one. */
    var obs = seen.control && /^\(observe/i.test(seen.control);
    var wantWatch = !!(obs && seen.target);
    ck('dev: the active step draws NO "Use …" rung (2026-09-15 ruling, supersedes #598 item 13)',
      seen.found === true && seen.control !== undefined &&
      (wantWatch
        ? (!!seen.line && /^Watch for:/.test(seen.line) && !/\(observe\)/.test(seen.line))
        : seen.line === null),
      seen.plant + ' step ' + (seen.idx + 1) + ' of "' + seen.title + '" control=' +
      JSON.stringify(seen.control) + ' target=' + JSON.stringify(seen.target) +
      ' — expected ' + (wantWatch ? 'a "Watch for:" line' : 'NO line') +
      ', got ' + (seen.line === null ? 'none' : '"' + seen.line.slice(0, 70) + '"'));
    /* ⚰ "the expander is labelled Details, not Why" (#598 item 13) WAS HERE AND COULD NEVER FAIL.
     * It read `.ckl-step.ckl-active .ckl-why-btn` and asserted `folded === null || /Details/i`. No
     * file in `ui/` has ever emitted `.ckl-why-btn` — the class exists only in shell.css and in the
     * handler #737 deleted (see the headstone at ui/app.js:8344) — so the query returned null on
     * every run and the first clause passed unconditionally. It went green at the injection that
     * was supposed to break it AND at the deletion of the feature it described, which is the whole
     * signature of a hollow check.
     *
     * DELETED RATHER THAN REPAIRED, because there is nothing left to point it at: the card has no
     * expander at all now — the active step's detail block is always open. Its real concern, that
     * the step names its control OUTSIDE the fold, is asserted by the LIVE check immediately above
     * this comment, so nothing is lost by removing it. Do not re-add a check here without an
     * element to read; that is how this one came to exist. (#738 orphan sweep.) */

    /* ---- #628 item 1: THE NUMBERED INSTRUCTION IS THE HEAD OF EVERY CARD -------------------
     * *(OWNER, 2026-09-04: "move the numbered step to always be the first part of the stack.
     * then the rest of the step that appears when its active goes below it.")*
     *
     * Asserted over EVERY rendered card, not just the active one, because the whole point of
     * the ruling is that the active card stops being the exception. Read as DOM ORDER —
     * `.ckl-txt` is the first element child of `.ckl-body` — which is the claim itself and not
     * a proxy for it: putting any block back above the instruction reddens this, and no content
     * edit can touch it. Injection-proven: moving the `.ckl-txt` line back under the active
     * block fails with "step 1 leads with ckl-act". */
    var lead = await b.page.evaluate(function () {
      var out = { n: 0, bad: null };
      var cards = document.querySelectorAll('.ckl-step .ckl-body');
      for (var i = 0; i < cards.length; i++) {
        var f = cards[i].firstElementChild; if (f && f.classList.contains('ckl-line') && !f.offsetWidth) f = f.nextElementSibling;   // a phone's one line, not drawn here
        out.n++;
        if (!f || !f.classList.contains('ckl-txt')) {
          out.bad = 'step ' + (i + 1) + ' leads with ' + (f ? (f.className || f.tagName) : 'nothing');
          break;
        }
      }
      return out;
    });
    ck('dev: every checklist card leads with its numbered instruction (#628)',
      lead.n > 0 && lead.bad === null, lead.bad || (lead.n + ' cards'));

    /* ---- #628 item 2: THE SUGGESTED SPEED RUNG IS A RUNG THE PLAYER HAS --------------------
     * *(OWNER, 2026-09-04: "Add a suggested time warp value for the long term waiting steps.")*
     *
     * Two claims, both read off the LIVE ladder rather than a list written here — a literal
     * copy in the test would only prove the test and the code share an author's memory:
     *   1. every suggestion is one of the `#speed [data-speed]` buttons, so the card can never
     *      name a speed the board does not offer;
     *   2. it is the SMALLEST rung that brings the wait under 30 s of wall clock at nominal
     *      rate *(OWNER, 2026-09-05: "Change it to 30s")*, recomputed here from the ladder —
     *      which pins the rule, not one worked value, and keeps WARP off the waits that PLAY
     *      can carry. The 30 is deliberately WRITTEN OUT here rather than read from app.js:
     *      the check has to be able to disagree with the code, and a test that imports the
     *      constant it is checking asserts only that the constant equals itself. Moving the
     *      target is therefore a two-file change, on purpose — the second file is this one.
     *
     * Driven over EVERY pool in RD.MANUAL_PROCEDURES rather than the running plant's alone.
     * The pool that matters is pwr2's; the rule is plant-agnostic, so sweep every pool (#579). The floor is a FLOOR, not a tally: authoring a
     * procedure must not redden this, but dropping pwr2 out of the sweep must. */
    var hint = await b.page.evaluate(function () {
      var lad = [];
      /* 25x is the player's own (owner, 2026-12-29): no walkthrough suggests or sets it, BY_HAND in ui/app.js */
      document.querySelectorAll('#speed [data-speed]:not([data-speed="25"])').forEach(function (btn) {
        lad.push({ speed: +btn.getAttribute('data-speed'), warp: btn.classList.contains('warp') });
      });
      lad.sort(function (a, b2) { return a.speed - b2.speed; });
      var all = (window.RD || {}).MANUAL_PROCEDURES || {};
      var out = { rungs: lad.length, n: 0, bad: null, pools: [] };
      if (typeof RD.CklSpeedHint !== 'function') { out.bad = 'RD.CklSpeedHint is not exposed'; return out; }
      Object.keys(all).forEach(function (pid) {
        var pool = all[pid] || [], seen = 0;
        for (var p = 0; p < pool.length; p++) {
          for (var s = 0; s < (pool[p].steps || []).length; s++) {
            var h = +pool[p].steps[s].hold || 0;
            if (h < 180) continue;
            out.n++; seen++;
            var got = RD.CklSpeedHint(h);
            var want = lad[lad.length - 1];
            for (var k = 0; k < lad.length; k++) if (h / lad[k].speed <= 30) { want = lad[k]; break; }
            if (!out.bad && (!got || got.speed !== want.speed || got.warp !== want.warp)) {
              out.bad = pid + ' ' + pool[p].id + ' step ' + (s + 1) + ' (' + h + ' s): wanted ' +
                        want.speed + 'x, got ' + (got ? got.speed + 'x' : 'nothing');
            }
          }
        }
        out.pools.push(pid + ':' + seen);
      });
      return out;
    });
    ck('dev: every long wait suggests the smallest ladder rung that clears it in 30 s (#628)',
      hint.rungs >= 2 && hint.n >= 24 && hint.bad === null &&
      hint.pools.some(function (p) { return /^pwr2:[1-9]/.test(p); }),
      hint.bad || (hint.n + ' waiting steps [' + hint.pools.join(' ') + '], ' + hint.rungs + ' rungs'));

    /* That the rendered line SAYS it is the #686 check on the pwr2 build below. */
  } else {
    ck('dev: a checklist could be started from the picker', false, 'no Manual [data-checklist] button found');
  }

  var walk = await openMission(b.page, 'walkthroughs');
  ck('dev: walkthroughs listed with Start buttons',
    /Start/.test(walk) && (await b.page.$$('#mpContent [data-wtstart]')).length > 0);
  ck('dev: no Follow-in-Instructor buttons remain (#660 item 14)',
    (await b.page.$$('#mpContent [data-follow]')).length === 0 && !/Follow/.test(walk));
  await b.ctx.close();

  /* THE TMI-2 INCIDENT WALKTHROUGH IS PREVIEW-ONLY (#670, plan R4 ruled 2026-09-08). Asserted
   * on BOTH channels and on the rendered list, not on the registry: `mpWalkthroughs` filters the
   * pool by `flagOn('procedure:' + id)`, so the Start button's presence is the only thing that
   * says what a visitor is offered.
   *
   */
  var WT2 = SHELL;
  b = await build('dev', WT2);
  var clk = await clockOverlap(b.page);
  ck('dev (pwr2): TEST BUILD shows and the header clock is not drawn under it at 1366/1600/1920 px (#819 S-8)',
    clk.every(function (r) { return r.shown && r.px === 0; }), JSON.stringify(clk));
  var walk2 = await openMission(b.page, 'walkthroughs');
  ck('dev (pwr2): no Three Mile Island walkthrough is offered (removed 2026-12-22; it is a free-play start)',
    (await b.page.$$('[data-wtstart]')).length === 10 && (await b.page.$$('[data-wtstart^="pwr_tmi2"]')).length === 0,
    (await b.page.$$eval('#mpContent [data-wtstart]', function (n) { return n.map(function (x) { return x.getAttribute('data-wtstart'); }); })).join(',') ||
    walk2.slice(0, 60));
  await b.ctx.close();

  /* ---- #686: THE STATUS LINE UNDER THE SPEED BAR CONSOLIDATES WITH THE CARD'S OWN LINE ------
   * *(OWNER RULING, 2026-09-10, "All decisions as recommended" ratifying option B)*. Same fact,
   * same rung as `.ckl-wait` on a qualifying step (`hold >= 180`); NOTHING under the speed bar
   * on a step that does not qualify — "nothing on other steps" is the ruling's own words.
   * Asserted on the SHIPPED plant's own pool (pwr2, #523), each case its own fresh build so the
   * second checklist never has to contend with the first one's run state. */
  b = await build('dev', WT2);
  await openManualProcs(b.page);   // as the plant sits: the Manual's Walkthrough button (#818)
  var w2 = await b.page.evaluate(function () {
    var pool = ((window.RD || {}).MANUAL_PROCEDURES || {}).pwr2 || [];
    for (var i = 0; i < pool.length; i++) {
      if ((+pool[i].steps[0].hold || 0) < 180) continue;
      if (pool[i].id === 'pwr_raise_power') continue;   // its step 1 passes by itself on a ready plant, so the card opens on step 2 (2026-12-24)
      if (pool[i].id === 'pwr_grid_day') continue;   // its step 1 opens on a press since 1.13 (Load 50), so the card has no wait line yet and the bar says "until you make this change" (2026-12-29)
      var btn = document.querySelector('#manualContent [data-checklist="' + pool[i].id + '"]');
      if (!btn) continue;
      /* THE FIXTURE, NOT THE CLAIM (2026-09-24, wt-cooldown). This picked `pwr_cooldown` step 1,
       * which the owner's per-substep format ported to `wait_hint: false` (its substep prints its
       * own speed line) — so no step 1 in the pwr2 pool draws the generated line any more, and
       * the check read card="" bar="". The claim is about the #686 consolidation, so the step is
       * made to qualify IN THIS PAGE ONLY (the pool object the renderer reads), and says so. */
      var forced = pool[i].steps[0].wait_hint === false;
      if (forced) delete pool[i].steps[0].wait_hint;
      btn.click();
      return { id: pool[i].id, hold: +pool[i].steps[0].hold, forced: forced };
    }
    return { id: null };
  });
  if (w2.id) await b.page.waitForSelector('.ckl-step.ckl-active .ckl-wait', { timeout: 20000 }).catch(function () {});
  var lines2 = w2.id ? await b.page.evaluate(function () {
    var a = document.querySelector('.ckl-step.ckl-active');
    var cardEl = a ? a.querySelector('.ckl-wait') : null;
    var barEl = document.getElementById('warpInfo');
    return { card: cardEl ? (cardEl.textContent || '').trim() : null,
             bar: barEl ? (barEl.textContent || '').trim() : null,
             barHidden: barEl ? barEl.hidden : null };
  }) : null;
  var wantRung2 = w2.id ? await b.page.evaluate(function (h) { return RD.CklSpeedHint(h).speed; }, w2.hold) : null;
  ck('dev (pwr2): the speed-bar line names the same rung as the card on a qualifying step (#686)',
    !!w2.id && !!lines2 && lines2.barHidden === false && !!lines2.bar && lines2.bar.indexOf(wantRung2 + '×') >= 0,
    w2.id ? (w2.id + ' hold=' + w2.hold + ', card="' + (lines2.card || '').slice(0, 70) +
             '", bar="' + (lines2.bar || '') + '"')
          : 'no pwr2 procedure opens on a long-wait step');
  await b.ctx.close();

  b = await build('dev', WT2);
  await openManualProcs(b.page);   // as the plant sits: the Manual's Walkthrough button (#818)
  var w2b = await b.page.evaluate(function () {
    var pool = ((window.RD || {}).MANUAL_PROCEDURES || {}).pwr2 || [];
    for (var i = 0; i < pool.length; i++) {
      if ((+pool[i].steps[0].hold || 0) >= 180) continue;
      var btn = document.querySelector('#manualContent [data-checklist="' + pool[i].id + '"]');
      if (!btn) continue;
      btn.click();
      return { id: pool[i].id, hold: +pool[i].steps[0].hold || 0 };
    }
    return { id: null };
  });
  if (w2b.id) {
    await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 }).catch(function () {});
    await b.page.waitForTimeout(1200);   // let a broadcast land so #warpInfo's own guard has run
  }
  var lineNo = w2b.id ? await b.page.evaluate(function () {
    var el = document.getElementById('warpInfo');
    return { text: el ? (el.textContent || '').trim() : null, hidden: el ? el.hidden : null };
  }) : null;
  ck('dev (pwr2): and prints nothing under the speed bar on a step below the hold gate (#686)',
    !!w2b.id && !!lineNo && (lineNo.hidden === true || lineNo.text === ''),
    w2b.id ? (w2b.id + ' hold=' + w2b.hold + ' -> ' + JSON.stringify(lineNo))
           : 'no non-qualifying pwr2 procedure found to open');
  await b.ctx.close();

  /* ---- #796: AN AUTHORED `wait_speed` BEATS THE 30 s RULE, AND THE WALKTHROUGH PRESSES IT -----
   * The dark-wire risk this closes is the #507 wave-6 shape exactly: `wait_speed` is a new field
   * read in ONE place, and a source read of either file agrees it is "honoured" whether or not
   * anything ever reaches the plant. So this asserts the CLOCK — `service.timeAcceleration` —
   * after landing on a step that authors one.
   *
   * THE NEGATIVE HALF IS WHAT MAKES IT NON-VACUOUS: the rung must NOT be the one
   * `RD.CklSpeedHint` derives from the step's `hold`. On pwr_startup step 9 (hold 1800 s) the
   * 30 s rule returns 60×, the authored cap is the measured 10× (#753: worst REACTOR POWER change
   * inside one 2.5 s glance is 0.186 % at 10× against 1.083 % at 60×), and without that clause
   * this check passes on a build that ignores `wait_speed` entirely whenever the two agree.
   *
   * Data-driven — the first pool step carrying the field, never a typed id or index — so
   * re-authoring the leg cannot quietly aim it at a step that has no cap. */
  /* `&run=1&dev=1`: auto-speed only acts on a RUNNING clock, and `RD.__dev` (the service handle)
   * exists only on a dev build — neither is in this file's default SHELL url. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await openManualProcs(b.page);   // as the plant sits: the Manual's Walkthrough button (#818)
  var ws = await b.page.evaluate(function () {
    var pool = ((window.RD || {}).MANUAL_PROCEDURES || {}).pwr2 || [];
    for (var i = 0; i < pool.length; i++) {
      for (var j = 0; j < (pool[i].steps || []).length; j++) {
        if (!(+pool[i].steps[j].wait_speed > 0)) continue;
        /* 2026-09-25: skip a step whose authored rung EQUALS the hold rule (the negative half
         * below could never pass on it — pwr_startup step 1 gained `wait_speed: 1` and the check
         * went red on the fixture, not the plant), and a step whose `cmd` is still owed (the
         * action gate holds it at 1× by design, `cklActionPending`). */
        var sj = pool[i].steps[j];
        if (+sj.wait_speed === RD.CklSpeedHint(+sj.hold || 0).speed) continue;
        if (sj.cmd && !sj.wait_first) continue;
        var btn = document.querySelector('#manualContent [data-checklist="' + pool[i].id + '"]');
        if (!btn) continue;
        btn.click();
        return { id: pool[i].id, idx: j, want: +pool[i].steps[j].wait_speed,
                 hold: +pool[i].steps[j].hold || 0,
                 byRule: RD.CklSpeedHint(+pool[i].steps[j].hold || 0).speed };
      }
    }
    return { id: null };
  });
  var wsGot = null;
  if (ws.id) {
    await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 }).catch(function () {});
    wsGot = await b.page.evaluate(function (idx) {
      var svc = globalThis.RD.__dev.service();
      svc.attentionStops = false;
      var c = svc.instructor.checklist;
      c.idx = idx; c.stepAt = null; c.awaitingAck = false;
      /* THE STEP MUST READ AS STILL WAITING, and jumping the index does not guarantee it: the
       * plant may already satisfy a step it has not reached, in which case the correct answer is
       * 1× with no rung — right behaviour, useless fixture (measured here: clock 1×, rung null).
       * `c.awaitingAck = !!met` is rewritten every `_stepChecklist` tick, so the flag is planted
       * on the SNAPSHOT and the real broadcast chain carries it — verify_e2e_ui's #796 shape. */
      var orig = svc._instructorBlock.bind(svc);
      svc._instructorBlock = function () {
        var bl = orig();
        if (bl && bl.checklist) { bl.checklist.acc_met = false; bl.checklist.awaiting_ack = false; }
        return bl;
      };
      return true;
    }, ws.idx);
    await b.page.waitForTimeout(WARNED);
    wsGot = await b.page.evaluate(function () {
      return { accel: globalThis.RD.__dev.service().timeAcceleration,
               rung: (document.querySelector('#speed .ckl-speed-rung') || {}).getAttribute
                     ? document.querySelector('#speed .ckl-speed-rung').getAttribute('data-speed') : null };
    });
  }
  ck('dev (pwr2): an authored wait_speed sets the clock, beating the hold-derived rung (#796)',
    !!ws.id && !!wsGot && wsGot.accel === ws.want && ws.want !== ws.byRule &&
    +wsGot.rung === ws.want,
    ws.id ? (ws.id + ' step ' + (ws.idx + 1) + ' hold=' + ws.hold + 's: authored ' + ws.want +
             '×, 30 s rule would give ' + ws.byRule + '×, clock landed at ' +
             (wsGot ? wsGot.accel : '?') + '× with rung ' + (wsGot ? wsGot.rung : '?'))
          : 'no pwr2 step authors wait_speed');
  await b.ctx.close();

  /* ---- SUBSTEP PACING: THE ACTIVE SUBSTEP'S OWN wait_speed WINS OVER AN EARLIER ONE (the
   * walkthrough-step-format project). Same dark-wire risk #796 names, one field over:
   * `accs[i].wait_speed` is read in exactly one place (`cklAccsHeadRung`), so this asserts the
   * CLOCK rather than trusting a source read that the field is "honoured".
   *
   * A SYNTHETIC LEG, one step, two `accs` heads: A trivially met (`power_pct > -1`), B trivially
   * unmet (`power_pct < -1`) — so B is the first unmet VISIBLE row from the instant the step
   * paints, no plant-state driving required. A's own `wait_speed` (5×) must NOT win; only B's
   * (60×) may, because B is the substep the player is actually on. THE NEGATIVE HALF IS WHAT
   * MAKES IT NON-VACUOUS, same shape as #796: a build that ignores `accs[].wait_speed` altogether
   * reads neither number (no step-level `wait_speed`, `hold` is 0) and never leaves 1×, which
   * would still show a "PASS" on a check that only asserted "accel !== 5". */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_probe'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_probe', category: 'control', manual_ref: 'ZZ-05',
             title: 'Pacing probe', purpose: 'Rung fixture.', from: 'hot_full_power',
             steps: [{ text: 'A step whose second substep sets its own rung.', control: '(observe)',
                       accs: [
                         { p: 'power_pct', op: '>', v: -1, label: 'A met', wait_speed: 5 },
                         { p: 'power_pct', op: '<', v: -1, label: 'B not met', wait_speed: 60 }
                       ] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_probe"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var pace = await b.page.evaluate(function () {
    return { accel: globalThis.RD.__dev.service().timeAcceleration,
             rung: (document.querySelector('#speed .ckl-speed-rung') || {}).getAttribute
                   ? document.querySelector('#speed .ckl-speed-rung').getAttribute('data-speed') : null };
  });
  ck('dev (pwr2): the ACTIVE substep\'s wait_speed sets the clock, not an earlier substep\'s',
    pace.accel === 60 && +pace.rung === 60,
    'clock landed at ' + pace.accel + '× with rung ' + pace.rung + ' (A authors 5×, B authors 60×, B is unmet)');
  await b.ctx.close();

  /* ---- AND THE FALLBACK: NO `accs[].wait_speed` ANYWHERE -> THE STEP'S OWN `wait_speed` STANDS
   * (or, absent that too, the 30 s/`hold` rule). `cklAccsHeadRung` must return null cleanly rather
   * than pinning the clock at 1× merely because `st.accs` exists — the shape a half-built
   * override (checks for `st.accs` but forgets to fall through) would produce. Same leg, no
   * `wait_speed` on either `accs` entry, a `wait_speed: 10` on the STEP. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_fallback'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_fallback', category: 'control', manual_ref: 'ZZ-06',
             title: 'Pacing fallback probe', purpose: 'Rung fixture.', from: 'hot_full_power',
             steps: [{ text: 'A step with accs but no per-substep rung.', control: '(observe)',
                       wait_speed: 10,
                       accs: [
                         { p: 'power_pct', op: '>', v: -1, label: 'A met' },
                         { p: 'power_pct', op: '<', v: -1, label: 'B not met' }
                       ] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_fallback"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var fb = await b.page.evaluate(function () {
    return { accel: globalThis.RD.__dev.service().timeAcceleration,
             rung: (document.querySelector('#speed .ckl-speed-rung') || {}).getAttribute
                   ? document.querySelector('#speed .ckl-speed-rung').getAttribute('data-speed') : null };
  });
  ck('dev (pwr2): with no accs[].wait_speed authored, the STEP\'s own wait_speed still wins',
    fb.accel === 10 && +fb.rung === 10,
    'clock landed at ' + fb.accel + '× with rung ' + fb.rung + ' (step authors 10×, neither accs entry does)');

  /* ---- AND A LEGACY MULTI-ROW STEP KEEPS THE PLAYER'S OVERRIDE WHEN A ROW TICKS (quality pass,
   * 2026-09-23). The substep index went into auto's KEY on every `accs` step, so on a step with
   * no per-substep rung a row ticking mid-step changed the key and auto re-forced the step's one
   * rung over the player's own speed choice. Same leg as above (rung 10× on the STEP only): the
   * player presses 1×, then row A latches the way the runtime latches it, and the clock must stay
   * at 1×. Its own leg, because the fallback leg's row A is met from the first paint (nothing
   * would tick). INJECTION-PROVEN: the pre-fix key (`a.st.accs ? cklActiveAccsHead(...)`) reds it
   * at 10×. */
  await b.ctx.close();
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_legacy'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_legacy', category: 'control', manual_ref: 'ZZ-07',
             title: 'Pacing legacy probe', purpose: 'Rung fixture.', from: 'hot_full_power',
             steps: [{ text: 'A legacy two-row step with one step-level rung.', control: '(observe)',
                       wait_speed: 10,
                       accs: [
                         { p: 'power_pct', op: '<', v: -1, label: 'A not met yet' },
                         { p: 'power_pct', op: '<', v: -1, label: 'B not met' }
                       ] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_legacy"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var lg0 = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
  await b.page.evaluate(function () {
    var btn = document.querySelector('#speed [data-speed="1"]'); if (btn) btn.click();
  });
  await b.page.waitForTimeout(1500);
  var ov0 = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
  await b.page.evaluate(function () {
    var c = globalThis.RD.__dev.service().instructor.checklist;
    if (c.accsState && c.accsState[0]) c.accsState[0].met = true;
  });
  await b.page.waitForTimeout(WARNED);
  var ov1 = await b.page.evaluate(function () {
    var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
    return { accel: svc.timeAcceleration, met0: !!(c.accsState && c.accsState[0] && c.accsState[0].met) };
  });
  ck('dev (pwr2): a legacy multi-row step keeps the player\'s speed override when one of its rows ticks',
    lg0 === 10 && ov0 === 1 && ov1.met0 && ov1.accel === 1,
    'auto ' + lg0 + '×, player pressed 1× -> ' + ov0 + '×, row A met ' + ov1.met0 + ' -> ' + ov1.accel + '×');
  await b.ctx.close();

  /* ---- ...AND THE SAME ON A STEP THAT DOES AUTHOR A PER-ROW RUNG, FOR THE ROWS THAT DO NOT (review,
   * 2026-10-15). TMI-2 step 9 gained `wait_speed: 1` on its OFF row, which keyed every head of the
   * step by index: RCS INVENTORY latching (head 0 -> 1, same wanted rung) changed the key and auto
   * re-forced the step's 60x over the player's speed. Fixture: step 10×, rows A and B with no rung,
   * row C 1×. The player presses 5×, A ticks: the clock must stay 5×. Then B ticks, C is the head and
   * carries its own rung: the clock must go to 1× (the rung row still acts). INJECTION-PROVEN: the
   * old key (`'|s' + head` on every head) reds the first half at 10×. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_rowrung'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_rowrung', category: 'control', manual_ref: 'ZZ-09',
             title: 'Pacing row-rung probe', purpose: 'Rung fixture.', from: 'hot_full_power',
             steps: [{ text: 'A three-row step, the last row with a rung of its own.', control: '(observe)',
                       wait_speed: 10,
                       accs: [
                         { p: 'power_pct', op: '<', v: -1, label: 'A not met yet' },
                         { p: 'power_pct', op: '<', v: -1, label: 'B not met yet' },
                         { p: 'power_pct', op: '<', v: -1, label: 'C not met', wait_speed: 1 }
                       ] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_rowrung"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var rr0 = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
  await b.page.evaluate(function () {
    var btn = document.querySelector('#speed [data-speed="5"]'); if (btn) btn.click();
  });
  await b.page.waitForTimeout(1500);
  var rr1 = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
  await b.page.evaluate(function () {
    var c = globalThis.RD.__dev.service().instructor.checklist;
    if (c.accsState && c.accsState[0]) c.accsState[0].met = true;
  });
  await b.page.waitForTimeout(WARNED);
  var rr2 = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
  await b.page.evaluate(function () {
    var c = globalThis.RD.__dev.service().instructor.checklist;
    if (c.accsState && c.accsState[1]) c.accsState[1].met = true;
  });
  await b.page.waitForTimeout(WARNED);
  var rr3 = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
  ck('dev (pwr2): on a step with a per-row rung, a row without one ticking keeps the player\'s override; the rung row still acts',
    rr0 === 10 && rr1 === 5 && rr2 === 5 && rr3 === 1,
    'auto ' + rr0 + '×, player pressed 5× -> ' + rr1 + '×, row A met -> ' + rr2 + '× (want 5), row B met, row C (1×) head -> ' + rr3 + '× (want 1)');
  await b.ctx.close();

  /* ---- A TAP ON A LATCHED TAP-AND-WAIT STEP DOES NOT HAND THE CLOCK BACK (2026-09-23 layman
   * playtest S-1). `pwr_startup` 9a is a `stopped` row; before `latch` every tap 9b asks for
   * un-ticked it, the active substep fell back to 9a and auto forced its 1× over 9b's 10× wait.
   * Same shape here, synthetic so no plant has to be driven to criticality: A = rods still 5 s,
   * latched, 1×; a hidden 600 s hold; B unmet, 10×. The first tap puts the bank in MAN (it may be
   * moving in auto on this IC); once A ticks auto goes to 10×; a second tap must leave it there.
   * INJECTION-PROVEN: `latch` deleted from A -> 1× on the sample 1.5 s after the tap. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_latch'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_latch', category: 'control', manual_ref: 'ZZ-08',
             title: 'Pacing latch probe', purpose: 'Rung fixture.', from: 'hot_full_power',
             steps: [{ text: 'A tap-and-wait step.', control: '(observe)', accs_ordered: true,
                       accs: [
                         { p: 'control_bank_steps', op: 'stopped', v: 5, latch: true, label: 'A still', wait_speed: 1 },
                         { p: 'control_bank_steps', op: 'stopped', v: 600, hidden: true, label: 'hold' },
                         { p: 'power_pct', op: '<', v: -1, label: 'B not met', wait_speed: 10 }
                       ] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_latch"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  function lt() {
    return b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      return { accel: svc.timeAcceleration, met0: !!(c && c.accsState && c.accsState[0] && c.accsState[0].met) };
    });
  }
  function tap() {
    return b.page.evaluate(function () {
      try { globalThis.RD.__dev.service().handleCommand({ action: 'rod_nudge', group_id: 'control', steps: -1, speed: 'med' }); } catch (e) {}
    });
  }
  await tap();
  var la = await lt(), waited = 0;
  while (!(la.met0 && la.accel === 10) && waited < 20000) { await b.page.waitForTimeout(500); waited += 500; la = await lt(); }
  await tap();
  await b.page.waitForTimeout(1500);
  var lb = await lt();
  ck('dev (pwr2): a tap on a latched tap-and-wait step leaves the clock on the wait\'s rung (S-1)',
    la.met0 && la.accel === 10 && lb.met0 && lb.accel === 10,
    'before the tap: A met ' + la.met0 + ' at ' + la.accel + '×; 1.5 s after: A met ' + lb.met0 + ' at ' + lb.accel + '×');
  await b.ctx.close();

  /* ---- SPEED THE WAIT, NOT THE ACTION (2026-09-24 layman pass 4, S-1) — and the line under the
   * speed buttons stays true. MEASURED before the fix: entering pwr_cooldown 11 / pwr_heatup 14 /
   * pwr_startup 2 / pwr_cooldown 1 with no input put the clock at 600× at once, 75-77 plant-minutes
   * per 10 s of wall. A synthetic two-step leg, each step a `cmd` (a pressure setpoint) whose only
   * row is unmet and carries a 60× rung, `hold` 600 s so the fast-forward line is drawn:
   *   1. on entry the clock stays 1× and the line says real time now, 60× after the change —
   *      never "fast-forwarding at 1×";
   *   2. a drop note raised on step 1 is gone once step 2 is active (it was carried whole legs);
   *   3. a "Held at real time" note is gone once the walkthrough itself has raised the clock
   *      (it stood under a lit 3600× for all of pwr_heatup 11);
   *   4. the step's own command lands -> the clock goes to the 60× rung.
   * A `wait_first` step (its wait comes before its press) is paced from entry — the opt-out.
   * INJECTION-PROVEN: without the `cklActionPending` line, (1) reads 60×; without the rate
   * retirement, (3) still reads "Held at real time"; without the step retirement, (2) reads the
   * old note. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_action' && x.id !== 'zz_pace_wfirst'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    function st(t, extra) {
      return Object.assign({ text: t, control: '(observe)', hold: 600, cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
               accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait', wait_speed: 60 }] }, extra || {});
    }
    P.push({ id: 'zz_pace_action', category: 'control', manual_ref: 'ZZ-09', title: 'Action-then-wait probe',
             purpose: 'Rung fixture.', from: 'hot_full_power', steps: [st('Set the pressure, then wait.'), st('Again.')] });
    P.push({ id: 'zz_pace_wfirst', category: 'control', manual_ref: 'ZZ-10', title: 'Wait-then-act probe',
             purpose: 'Rung fixture.', from: 'hot_full_power', steps: [st('Wait, then set the pressure.', { wait_first: true })] });
  });
  function paceRead() {
    return b.page.evaluate(function () {
      var el = document.getElementById('warpInfo');
      return { accel: globalThis.RD.__dev.service().timeAcceleration, info: el && !el.hidden ? el.textContent : '' };
    });
  }
  /* Wait for the pace line to show what an injected snap writes, up to `ms` (CI 49862589671: a fixed
   * 1.2 s missed it on a loaded runner and read the pre-snap line). Returns the last read either way,
   * so the check still fails on its own message when the line never comes. */
  async function paceUntil(re, ms) {
    var t0 = Date.now(), r = await paceRead();
    while (!re.test(r.info) && Date.now() - t0 < ms) { await b.page.waitForTimeout(200); r = await paceRead(); }
    return r;
  }
  function injectSnap(snap) {
    return b.page.evaluate(function (snap) {
      var svc = globalThis.RD.__dev.service(), orig = svc.assembleSnapshot, left = 1;
      svc.assembleSnapshot = function () { var q = orig.apply(svc, arguments);
        if (left > 0 && q && q.metadata) { left--; q.metadata.speed_snap = snap; svc.assembleSnapshot = orig; } return q; };
    }, snap);
  }
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_action"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.evaluate(function () { globalThis.RD.__dev.service().attentionStops = false; });
  await b.page.waitForTimeout(WARNED);
  var pa1 = await paceRead();
  ck('dev (pwr2): a step whose action is a command opens at 1×, not on the rung of its wait (S-1)',
    pa1.accel === 1 && /real time until you make this change, then 60×/.test(pa1.info) && !/fast-forwarding at 1×/.test(pa1.info),
    'clock ' + pa1.accel + '× · line: "' + pa1.info + '"');
  await injectSnap({ reason: 'alarm', detail: 'new alarm: Probe Note' });
  var pa2a = await paceUntil(/Probe Note/, 8000);
  await b.page.evaluate(function () {
    var c = globalThis.RD.__dev.service().instructor.checklist;
    c.idx = 1; c.stepAt = null; c.awaitingAck = false; c.cmdSeen = false;
  });
  await b.page.waitForTimeout(1500);
  var pa2b = await paceRead();
  ck('dev (pwr2): a drop note from the previous step is gone once the next step is active',
    /Probe Note/.test(pa2a.info) && !/Probe Note/.test(pa2b.info) && pa2b.accel === 1,
    'on step 1: "' + pa2a.info + '" · on step 2: "' + pa2b.info + '" at ' + pa2b.accel + '×');
  await injectSnap({ reason: 'hold' });
  var pa3a = await paceUntil(/Held at real time/, 8000);
  await b.page.evaluate(function () {
    globalThis.RD.__dev.service().handleCommand({ action: 'set_pressure_setpoint', mpa: 15.41 });
  });
  await b.page.waitForTimeout(WARNED);
  var pa3b = await paceRead();
  ck('dev (pwr2): once the command of the step lands the clock takes the rung of the wait (S-1)',
    pa3b.accel === 60, 'clock ' + pa3b.accel + '× 2 s after the command');
  ck('dev (pwr2): "Held at real time" does not stand under a clock the walkthrough has raised',
    /Held at real time/.test(pa3a.info) && !/Held at real time/.test(pa3b.info),
    'before: "' + pa3a.info + '" · after, at ' + pa3b.accel + '×: "' + pa3b.info + '"');
  /* A WARP RATE DROP DOES NOT QUOTE ITS HALF-SECOND FIGURE ONCE WARP IS OPEN AGAIN (2026-10-11
   * TMI-2 layman pass, S-1: "pressure moving 41 psi/s right now" stood ~6 wall-minutes over a
   * gauge rising 0.2 psi per wall-second). Clock at 60× on a quiet plant, so `warp_available`
   * is true. INJECTION-PROVEN: without the `rateM` branch in `syncWarpInfo` the line still reads
   * "43 psi/s". */
  await injectSnap({ reason: 'transient', detail: 'pressure moving 43 psi/s right now (the gauge is damped and shows the trend)' });
  await b.page.waitForTimeout(1500);
  var pa4 = await paceRead();
  var pa4av = await b.page.evaluate(function () { var q = globalThis.RD.__dev.service()._pacingBlock(); return q.warp_available; });
  ck('dev (pwr2): a WARP drop on a pressure rate stops quoting the rate once WARP is available again',
    pa4av === true && pa4.accel === 60 && /brief pressure swing — it has passed/.test(pa4.info) && !/43 psi\/s/.test(pa4.info),
    'warp_available ' + pa4av + ', clock ' + pa4.accel + '× · line: "' + pa4.info + '"');
  /* …AND "IT HAS PASSED" IS NOT SAID OF A SWING THAT KEEPS COMING BACK (#670, 2026-10-14: 53 of 59
   * browser samples on the never-close-block-valve route read "it has passed" while the drop recurred).
   * A second rate drop on the same step. INJECTION-PROVEN: with `nDrops` pinned to 1 in `syncWarpInfo`
   * the line stays "it has passed" and this goes red. */
  await injectSnap({ reason: 'transient', detail: 'pressure moving 39 psi/s right now (the gauge is damped and shows the trend)' });
  await b.page.waitForTimeout(1500);
  var pa5 = await paceRead();
  ck('dev (pwr2): a second WARP rate drop on the same step says the swings keep coming, not "it has passed"',
    /keeps dropping to 60× on brief pressure swings \(2 times on this step\)/.test(pa5.info) && !/it has passed/.test(pa5.info),
    'line: "' + pa5.info + '"');
  await b.ctx.close();
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_wfirst'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_wfirst', category: 'control', manual_ref: 'ZZ-10', title: 'Wait-then-act probe',
             purpose: 'Rung fixture.', from: 'hot_full_power',
             steps: [{ text: 'Wait, then set the pressure.', control: '(observe)', hold: 600, wait_first: true,
                       cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
                       accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait', wait_speed: 60 }] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_wfirst"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var pw1 = await paceRead();
  ck('dev (pwr2): a wait_first step is paced from entry (the opt-out)', pw1.accel === 60, 'clock ' + pw1.accel + '×');
  await b.ctx.close();

  /* ---- A CHART-LED STEP SAYS "WATCH THE CHART", NOT "NOTHING TO DO" (cooldown 4 review, 2026-10-15) ----
   * The #warpInfo line auto prints when it raises the clock on a step with no generated wait line
   * (`wait_hint: false`, as every substep-format step has). On a step carrying `pair` the card asks the
   * player to WATCH two channels move (cooldown 4c), so the line must not say there is nothing to do.
   * Two otherwise identical probes, one with `pair`, one without: the negative half keeps it non-vacuous.
   * INJECTION (2026-10-15): the `pair` branch in syncWarpInfo removed -> the pair probe reads
   * "nothing to do for a while" and this check goes red. */
  async function watchLine(withPair) {
    b = await build('dev', WT2 + '&run=1&dev=1');
    await b.page.evaluate(function (wp) {
      var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_watch'; });
      window.RD.MANUAL_PROCEDURES.pwr2 = P;
      var st = { text: 'Watch the two readings move.', control: '(observe)', hold: 600, wait_first: true, wait_hint: false,
                 wait_speed: 60, cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
                 accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait' }] };
      if (wp) st.pair = ['tavg', 'pressure'];
      P.push({ id: 'zz_pace_watch', category: 'control', manual_ref: 'ZZ-11', title: 'Watch-line probe',
               purpose: 'Speed-line fixture.', from: 'hot_full_power', steps: [st] });
    }, withPair);
    await openManualProcs(b.page).catch(function () {});
    await b.page.click('#manualContent [data-checklist="zz_pace_watch"]', { timeout: 4000 }).catch(function () {});
    await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
    await b.page.waitForTimeout(WARNED);
    var r = await paceRead();
    await b.ctx.close();
    return r;
  }
  var pwP = await watchLine(true), pwN = await watchLine(false);
  /* RE-WORDED 2026-11-06 (#825 layman pass S-2, e4949322): the raise lands while the player may still be
   * acting, so neither form says "nothing to do" any more; the line says the walkthrough moved the clock,
   * and a `pair` step adds "watch the chart". The pair/no-pair split is still what this asserts. */
  ck('dev (pwr2): auto speeding up on a chart-led step (`pair`) says "watch the chart"; without `pair` it says only that the walkthrough set the speed',
    pwP.accel === 60 && /The walkthrough set the speed to 60× — watch the chart\./.test(pwP.info) && !/nothing to do/.test(pwP.info) &&
    pwN.accel === 60 && /The walkthrough set the speed to 60×\./.test(pwN.info) && !/watch the chart|nothing to do/.test(pwN.info),
    'pair: ' + pwP.accel + '× "' + pwP.info + '" | no pair: ' + pwN.accel + '× "' + pwN.info + '"');

  /* ---- A DROP ON A STEP STILL OPEN NAMES ITSELF (layman 2026-12-20, heatup 8c 600× -> 8d 1×): the clock fell with
   * #warpInfo blank. Two rows, 60× then 1×, neither met by the plant; row 0's latch is set the way the runtime sets it
   * (`accsState[0].met`, the pwr_startup step 5 probe's idiom), so auto lowers the clock while the step is unmet.
   * INJECTION (2026-12-20): the `else autoSpeedNote = { ..., down: true }` branch in syncCklAutoSpeed removed -> the
   * clock still drops to 1× but the line reads '' and this check goes red. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_down'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_down', category: 'control', manual_ref: 'ZZ-12', title: 'Speed-drop probe',
             purpose: 'Speed-line fixture.', from: 'hot_full_power',
             steps: [{ text: 'Wait, then act.', control: '(observe)', hold: 600, wait_first: true, wait_hint: false,
                       cmd: { action: 'set_pressure_setpoint', mpa: 15.41 }, accs_ordered: true,
                       accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait', wait_speed: 60 },
                              { p: 'power_pct', op: '<', v: -2, label: 'the action', wait_speed: 1 }] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_down"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var pdA = await paceRead();
  await b.page.evaluate(function () {
    var c = globalThis.RD.__dev.service().instructor.checklist;
    if (c.accsState && c.accsState[0]) c.accsState[0].met = true;
  });
  var pdB = await paceUntil(/for the next action/, 4000);
  var pdMet = await b.page.evaluate(function () { var c = globalThis.RD.__dev.service().instructor.checklist; return !!(c && !c.complete && !c.awaitingAck); });
  await b.ctx.close();
  ck('dev (pwr2): auto lowering the clock on a step still open says so ("set the speed to 1× for the next action")',
    pdA.accel === 60 && pdB.accel === 1 && pdMet && pdB.info === 'The walkthrough set the speed to 1\u00d7 for the next action.',
    'row 0: ' + pdA.accel + '× "' + pdA.info + '" | row 1: ' + pdB.accel + '× "' + pdB.info + '" (step open ' + pdMet + ')');

  /* ---- A STANDING WATCHDOG MESSAGE HOLDS THE STEP-ENTRY RAISE (watchdog round-2 critic): the walkthrough's auto speed-up on a new
   * step must not carry the player past a broken watch. Fixture: a 60x wait row, `_watchNotice` overridden to a broken notice
   * (the layer's own shape), read after 1.8 s (still 1x), then the override removed (recovered) and read again (60x).
   * INJECTION (2026-12-20): the `watch_notice.state === 'broken' && want > cur` return in syncCklAutoSpeed removed -> the clock
   * reads 60x while the watch is broken and this check goes red. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_wd'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_wd', category: 'control', manual_ref: 'ZZ-14', title: 'Watch-hold speed probe',
             purpose: 'Speed-line fixture.', from: 'hot_full_power',
             steps: [{ text: 'Wait.', control: '(observe)', hold: 600, wait_first: true, wait_hint: false,
                       cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
                       accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait', wait_speed: 60 }] }] });
    var ins = globalThis.RD.__dev.service().instructor;
    ins._watchNotice = function () { return { id: 'zz.w', state: 'broken', kind: 'fixable', step: 1, more: 0, fix: null, hl: [], rewind_ok: false, resume_step: 1, expect: [], text: { learning: 'zz', industry: 'zz' } }; };
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_wd"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var wdA = await paceRead();
  /* recovered: the layer's own "fixed" notice, words from the real `watchParts` (the clause itself is the UI's call) */
  await b.page.evaluate(function () {
    var ins = globalThis.RD.__dev.service().instructor, IL = globalThis.RD.InstructorLayer;
    ins._watchNotice = function () { return { id: 'zz.w', state: 'fixed', kind: 'fixable', step: 1, more: 0, fix: null, hl: [], rewind_ok: false, resume_step: 1, expect: [],
      text: IL.watchParts({ id: 'zz.w', kind: 'fixable', say: {} }, { state: 'fixed', resume_step: 1 }) }; };
  });
  await b.page.waitForTimeout(WARNED);
  var wdB = await paceRead();
  var wdBTxt = await b.page.evaluate(function () { var e = document.querySelector('[data-wd]'); return e ? e.textContent : ''; });
  await b.ctx.close();
  /* the same recovery on a step with NO rung (1x anyway): the clause must not claim a change that did not happen */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_wd'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_wd', category: 'control', manual_ref: 'ZZ-14', title: 'Watch-fixed 1x probe',
             purpose: 'Speed-line fixture.', from: 'hot_full_power',
             steps: [{ text: 'Wait.', control: '(observe)', hold: 600, wait_first: true, wait_hint: false,
                       cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
                       accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait' }] }] });
    var ins = globalThis.RD.__dev.service().instructor, IL = globalThis.RD.InstructorLayer;
    ins._watchNotice = function () { return { id: 'zz.w', state: 'fixed', kind: 'fixable', step: 1, more: 0, fix: null, hl: [], rewind_ok: false, resume_step: 1, expect: [],
      text: IL.watchParts({ id: 'zz.w', kind: 'fixable', say: {} }, { state: 'fixed', resume_step: 1 }) }; };
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_wd"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(WARNED);
  var wdC = await paceRead();
  var wdCTxt = await b.page.evaluate(function () { var e = document.querySelector('[data-wd]'); return e ? e.textContent : ''; });
  await b.ctx.close();
  ck('dev (pwr2): the "Fixed" line names the clock only when the step speed is re-applied (60x step: clause + 60x; 1x step: plain line, 1x)',
    wdB.accel === 60 && wdBTxt === "Fixed. Carry on with step 1; the clock is back at this step's speed." &&
    wdC.accel === 1 && wdCTxt === 'Fixed. Carry on with step 1.',
    '60x step: ' + wdB.accel + '× "' + wdBTxt + '" | 1x step: ' + wdC.accel + '× "' + wdCTxt + '"');
  ck('dev (pwr2): a standing (broken) watchdog message holds the step-entry speed-up at 1x; it applies once the watch recovers',
    wdA.accel === 1 && wdB.accel === 60,
    'broken: ' + wdA.accel + '× | recovered: ' + wdB.accel + '×');

  /* ---- A REAL DROP, THEN RECOVERY, ON A STEP WHOSE RAISE ALREADY LATCHED (render check 2026-12-20, MEASURED in headless Edge on
   * pwr_heatup 8: 600x -> 1x on the break, "Fixed. ... the clock is back at this step's speed" printed, clock 1x for 40+ s, #warpInfo
   * still "Dropped to real time"). The drop goes through the service's own `consumeWatchDrop` path (the instructor override returns
   * one watch drop; the service zeroes the clock and stamps the 'watchdog' speed_snap itself), the notice is the layer's shape.
   * Modes: 'auto' = player does nothing; 'hand' = player presses 5x after the drop; 'off' = the walkthrough box is switched off
   * after the step raise (no raise can follow, the stale line must still go).
   * INJECTIONS (2026-12-20): (a) `if (wdFast.fast) cklAuto.key = null;` removed -> 'auto' stays 1x; (b) the `reason === 'watchdog'`
   * warpNote clear removed -> 'off' keeps "Dropped to real time"; (c) `cklAuto.over` guard dropped from wdFast.fast -> 'hand' goes
   * back to 60x over the player's 5x. */
  async function wdRecover(mode) {
    var bb = await build('dev', WT2 + '&run=1&dev=1');
    await bb.page.evaluate(function () {
      var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_wr'; });
      window.RD.MANUAL_PROCEDURES.pwr2 = P;
      P.push({ id: 'zz_pace_wr', category: 'control', manual_ref: 'ZZ-15', title: 'Watch-recover speed probe',
               purpose: 'Speed-line fixture.', from: 'hot_full_power',
               steps: [{ text: 'Wait.', control: '(observe)', hold: 600, wait_first: true, wait_hint: false,
                         cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
                         accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the wait', wait_speed: 60 }] }] });
    });
    b = bb;   // paceRead reads the outer `b`
    await openManualProcs(bb.page).catch(function () {});
    await bb.page.click('#manualContent [data-checklist="zz_pace_wr"]', { timeout: 4000 }).catch(function () {});
    await bb.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
    await bb.page.waitForTimeout(WARNED);
    var r0 = await paceRead();                       // the step-entry raise has latched at 60x
    if (mode === 'off') await bb.page.evaluate(function () { var x = document.getElementById('cklWarpPrefBox'); x.checked = false; x.dispatchEvent(new Event('change', { bubbles: true })); });
    await bb.page.evaluate(function () {
      var ins = globalThis.RD.__dev.service().instructor, once = true;
      ins.consumeWatchDrop = function () { if (!once) return null; once = false; return { id: 'zz.w', detail: 'The zz watch has come undone.' }; };
      ins._watchNotice = function () { return { id: 'zz.w', state: 'broken', kind: 'fixable', step: 1, more: 0, fix: null, hl: [], rewind_ok: false, resume_step: 1, expect: [], text: { learning: 'zz', industry: 'zz' } }; };
    });
    await bb.page.waitForTimeout(2500);
    var r1 = await paceRead();                       // dropped
    if (mode === 'hand') { await bb.page.click('#speed [data-speed="5"]'); await bb.page.waitForTimeout(300); }
    var r2 = await paceRead();
    await bb.page.evaluate(function () {
      var ins = globalThis.RD.__dev.service().instructor, IL = globalThis.RD.InstructorLayer;
      ins._watchNotice = function () { return { id: 'zz.w', state: 'fixed', kind: 'fixable', step: 1, more: 0, fix: null, hl: [], rewind_ok: false, resume_step: 1, expect: [],
        text: IL.watchParts({ id: 'zz.w', kind: 'fixable', say: {} }, { state: 'fixed', resume_step: 1 }) }; };
    });
    await bb.page.waitForTimeout(WARNED);
    var r3 = await paceRead();
    var txt = await bb.page.evaluate(function () { var e = document.querySelector('[data-wd]'); return e ? e.textContent : ''; });
    await bb.ctx.close();
    return { r0: r0, r1: r1, r2: r2, r3: r3, txt: txt };
  }
  var wrA = await wdRecover('auto'), wrH = await wdRecover('hand'), wrO = await wdRecover('off');
  ck('dev (pwr2): a watch that broke after the step raise latched: the drop reads "Dropped to real time" at 1x, and on recovery the clock goes back to the step speed (60x) with the clause true and the stale drop line gone',
    wrA.r0.accel === 60 && wrA.r1.accel === 1 && /^Dropped to real time/.test(wrA.r1.info) &&
    wrA.r3.accel === 60 && !/Dropped to real time/.test(wrA.r3.info) && wrA.txt === "Fixed. Carry on with step 1; the clock is back at this step's speed.",
    'before ' + wrA.r0.accel + '× | dropped ' + wrA.r1.accel + '× "' + wrA.r1.info + '" | recovered ' + wrA.r3.accel + '× "' + wrA.r3.info + '" | "' + wrA.txt + '"');
  ck('dev (pwr2): a speed the player set by hand after the watchdog drop is theirs on recovery (5x stays 5x, plain Fixed line, no stale drop line)',
    wrH.r1.accel === 1 && wrH.r2.accel === 5 && wrH.r3.accel === 5 && !/Dropped to real time/.test(wrH.r3.info) && wrH.txt === 'Fixed. Carry on with step 1.',
    'dropped ' + wrH.r1.accel + '× | hand ' + wrH.r2.accel + '× | recovered ' + wrH.r3.accel + '× "' + wrH.r3.info + '" | "' + wrH.txt + '"');
  ck('dev (pwr2): with the walkthrough-sets-speed box off, recovery leaves the clock at 1x and still clears the stale "Dropped to real time" line',
    wrO.r1.accel === 1 && wrO.r3.accel === 1 && !/Dropped to real time/.test(wrO.r3.info) && wrO.txt === 'Fixed. Carry on with step 1.',
    'dropped ' + wrO.r1.accel + '× "' + wrO.r1.info + '" | recovered ' + wrO.r3.accel + '× "' + wrO.r3.info + '" | "' + wrO.txt + '"');

  /* ---- A FINISHED STEP THE PLAYER SPED UP SAYS SO (layman 2026-12-20 b, S-3): the walkthrough handed the clock back to 1×
   * as cooldown step 11 ticked, the player's 600× press landed 1.5 s later, and #warpInfo stayed blank for 78 plant-minutes
   * beside a lit Continue. Fixture: one row, latched met the runtime's way (`accsState[0].met`), so the step awaits
   * Continue; then the player's own 60× button. INJECTION (2026-12-20): the `Step done. The clock is still running` branch
   * in syncWarpInfo removed -> the clock still reads 60× and the line reads '' and this check goes red. */
  b = await build('dev', WT2 + '&run=1&dev=1');
  await b.page.evaluate(function () {
    var P = window.RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_pace_doneplay'; });
    window.RD.MANUAL_PROCEDURES.pwr2 = P;
    P.push({ id: 'zz_pace_doneplay', category: 'control', manual_ref: 'ZZ-13', title: 'Finished-step speed probe',
             purpose: 'Speed-line fixture.', from: 'hot_full_power',
             steps: [{ text: 'Wait.', control: '(observe)', hold: 600, wait_hint: false,
                       cmd: { action: 'set_pressure_setpoint', mpa: 15.41 },
                       accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the row' }] },
                     { text: 'Next.', control: '(observe)', accs: [{ p: 'power_pct', op: '<', v: -1, label: 'the next row' }] }] });
  });
  await openManualProcs(b.page).catch(function () {});
  await b.page.click('#manualContent [data-checklist="zz_pace_doneplay"]', { timeout: 4000 }).catch(function () {});
  await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 15000 }).catch(function () {});
  await b.page.waitForTimeout(1500);
  await b.page.evaluate(function () {
    var c = globalThis.RD.__dev.service().instructor.checklist;
    if (c.accsState && c.accsState[0]) c.accsState[0].met = true;
  });
  await b.page.waitForTimeout(2000);
  var dpA = await paceRead();
  await b.page.evaluate(function () { var btn = document.querySelector('#speed [data-speed="60"]'); if (btn) btn.click(); });
  var dpB = await paceUntil(/still running/, 4000);
  var dpAck = await b.page.evaluate(function () { var c = globalThis.RD.__dev.service().instructor.checklist; return !!(c && !c.complete && c.idx === 0 && c.awaitingAck); });
  await b.ctx.close();
  ck('dev (pwr2): a met step the player runs above 1× says so ("Step done. The clock is still running at 60×. Press Continue.")',
    dpA.accel === 1 && dpAck && dpB.accel === 60 && dpB.info === 'Step done. The clock is still running at 60\u00d7. Press Continue.',
    'met: ' + dpA.accel + '× "' + dpA.info + '" | after the 60× press: ' + dpB.accel + '× "' + dpB.info + '" (awaiting Continue ' + dpAck + ')');

  /* ---- AND ON REAL CONTENT, MID-RUN: THE CLOCK RE-ACTS WHEN THE ACTIVE SUBSTEP CHANGES (2026-09-23,
   * the pwr_startup reconcile). The two synthetic probes above each read ONE substep from the first
   * paint; neither proves auto acts AGAIN when the player moves from one substep to the next inside
   * a running step, which is the case the owner's format exists for. `pwr_startup` step 5 is the
   * shipped instance: 5a (hold WITHDRAW to 7.0e2) authors 5×, 5b (Plot point) authors 1×, and the
   * step's own `hold: 300` would give 10× by the 30 s rule — so each phase names a number no other
   * path produces. Phase 1 reads the clock on 5a; then 5a's latch is set the way the runtime sets
   * it (`accsState[0].met`, the row's own latch — a non-band row is never re-graded once met) and
   * phase 2 reads it again on 5b. INJECTION-PROVEN 2026-09-23, two ways: `cklAccsHeadRung` forced
   * to return null reds it "1× then 1×" (step 5 authors `wait_hint: false` and no step-level
   * rung, so nothing else speeds it); and auto made to act ONCE per step (the latch compared on
   * the step part of the key only) reds it "5× then 5×" — the re-act half, which is what the
   * `zz_pace` probes cannot see. `&init=hot_zero_power` is load-bearing: on the
   * default at-power plant SOURCE RANGE is already secured, so steps 5-8 are OVERTAKEN on arrival
   * and the checklist is on step 9 before the first read (measured, the first draft of this). */
  b = await build('dev', WT2 + '&run=1&dev=1&init=hot_zero_power');
  await openManualProcs(b.page);   // as the plant sits: the Manual's Walkthrough button (#818)
  var subOk = await b.page.evaluate(function () {
    var btn = document.querySelector('#manualContent [data-checklist="pwr_startup"]');
    if (!btn) return false;
    btn.click(); return true;
  });
  var sub = { z: null, a: null, b: null };
  if (subOk) {
    await b.page.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 }).catch(function () {});
    await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service();
      svc.attentionStops = false;
      var c = svc.instructor.checklist;
      c.idx = 4; c.stepAt = null; c.awaitingAck = false; c.accsState = null; c.predBags = null; c.cmdSeen = false;
    });
    await b.page.waitForTimeout(WARNED);
    /* PHASE 0 (layman pass 4, S-1): 5a is "hold WITHDRAW" — the ACTION is the press, the 5× is
     * for the wait it starts. Until the step's `cmd` family (rod_nudge) has been seen the clock
     * stays 1×; the runtime's own latch (`cmdSeen`) is then set the way the instructor sets it
     * on the first press, without moving a rod that could tick 5a. REFIT 2026-09-24: this probe
     * read 5× on entry, which pinned the S-1 defect; phases 1-2 still pass on the pre-fix build. */
    sub.z = await b.page.evaluate(function () { return globalThis.RD.__dev.service().timeAcceleration; });
    await b.page.evaluate(function () { globalThis.RD.__dev.service().instructor.checklist.cmdSeen = true; });
    await b.page.waitForTimeout(WARNED);
    sub.a = await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      return { accel: svc.timeAcceleration, idx: c.idx,
               met0: !!(c.accsState && c.accsState[0] && c.accsState[0].met) };
    });
    await b.page.evaluate(function () {
      var c = globalThis.RD.__dev.service().instructor.checklist;
      if (c.accsState && c.accsState[0]) c.accsState[0].met = true;
    });
    await b.page.waitForTimeout(WARNED);
    sub.b = await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      return { accel: svc.timeAcceleration, idx: c.idx,
               met0: !!(c.accsState && c.accsState[0] && c.accsState[0].met) };
    });
  }
  /* RE-STATED 2026-09-26 (807g) for the owner's #807 item 9 *(OWNER, 1.8.0-rc6 playtest: "steps 5, 6 7
   * should be at 10x")*: one warp for both substeps, so 5a is 1× until WITHDRAW, then 10×, and 5b STAYS
   * 10× — the plot substep's old 1× was the "jump out of warp" he reported. The observed 1× / 10× / 10×
   * is that ruling, not a defect. INJECTION-PROVEN 2026-09-26: the pre-#807 rungs put back (5a 5×, 5b
   * 1×, no step `wait_speed`) red it "1×, after 5×, then on 5b 1×". */
  ck('dev (pwr2): pwr_startup step 5 — one warp for both substeps (#807 item 9): 5a 1× until WITHDRAW, then 10×, and 5b stays 10×',
    sub.z === 1 && !!sub.a && !!sub.b && sub.a.idx === 4 && sub.b.idx === 4 && !sub.a.met0 && sub.b.met0 &&
    sub.a.accel === 10 && sub.b.accel === 10,
    sub.a ? ('on 5a before the press ' + sub.z + '×, after ' + sub.a.accel + '× (5a met ' + sub.a.met0 + '), then on 5b ' +
             (sub.b ? sub.b.accel + '× (5a met ' + sub.b.met0 + ', step index ' + sub.b.idx + ')' : '?'))
          : 'pwr_startup start button not found');
  /* ---- …AND A LATER SUBSTEP WHOSE ACTION IS A PRESS OF A FAMILY ALREADY SPENT (2026-09-25,
   * layman pass 5 S-1, #653). `pwr_startup` 9b ("Tap WITHDRAW one step, wait…", 10×) follows 9a's
   * hold, so the step-level `cmd_seen` is already true and 9b opened straight onto 10× before the
   * first tap (reviewer: ~13 plant-minutes). 9b authors `act_first`: on entering it the clock holds
   * 1× until a rod-family press lands WHILE 9b IS ACTIVE (`cmd_head`), then takes 10×. Driven by
   * real commands through the service: a `rod_stop` (rod family, moves nothing) on 9a, 9a's latch
   * set the way the runtime sets it, then a second `rod_stop` on 9b. INJECTION-PROVEN 2026-09-25:
   * `act_first` removed from 9b reds it "9b on entry 10×, after the tap 10×" (the filed defect);
   * the instructor's `cmdSeenHead` line removed reds it "1×, after the tap 1×" (never releases). */
  var s9 = { a: null, b: null, c: null };
  if (subOk) {
    await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      /* 2026-09-27-develop-a: no shipped substep carries `act_first` since the startup rebuild (10b's hold is
       * 1×; 12a is the step's first substep, held by the step-level rule). The MECHANISM stays, so it is
       * driven on 10b with the field authored in-page -- a fixture, not the shipped card. */
      var tb = ((c.proc || {}).steps || [])[9]; if (tb && tb.accs && tb.accs[1]) { tb.accs[1].act_first = true; tb.accs[1].wait_speed = 60; }
      c.idx = 9; c.stepAt = null; c.awaitingAck = false; c.accsState = null; c.predBags = null;
      c.cmdSeen = false; c.cmdSeenHead = -1;
      svc.handleCommand({ action: 'rod_stop', group_id: 'control' });   // 9a's press
    });
    await b.page.waitForTimeout(WARNED);
    s9.a = await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      if (c.accsState && c.accsState[0]) c.accsState[0].met = true;      // 9a done: 9b is active
      return { accel: svc.timeAcceleration, idx: c.idx, head: c.cmdSeenHead };
    });
    await b.page.waitForTimeout(WARNED);
    s9.b = await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      return { accel: svc.timeAcceleration, idx: c.idx, head: c.cmdSeenHead,
               met0: !!(c.accsState && c.accsState[0] && c.accsState[0].met) };
    });
    await b.page.evaluate(function () {
      globalThis.RD.__dev.service().handleCommand({ action: 'rod_stop', group_id: 'control' });   // 9b's first tap
    });
    await b.page.waitForTimeout(WARNED);
    s9.c = await b.page.evaluate(function () {
      var svc = globalThis.RD.__dev.service(), c = svc.instructor.checklist;
      /* 9b's HEAD INDEX, read off the pool: it was 3 until #807 item 10 took the settle row out of 9
       * (2026-09-26) and the hard-coded 3 went red on a correct cmd_head of 2 */
      var pr = c.proc || {}, st9 = (pr.steps || [])[9] || {}, hd = -1;
      (st9.accs || []).forEach(function (e, i) { if (hd < 0 && e && e.act_first) hd = i; });
      /* ...and its rung, read off the pool too: 10× until develop-k (2026-09-26, owner: "suggest 60x
       * speed for step 9b") */
      return { accel: svc.timeAcceleration, idx: c.idx, head: c.cmdSeenHead, want: hd, rung: hd >= 0 ? +st9.accs[hd].wait_speed : null };
    });
  }
  ck('dev (pwr2): an `act_first` substep (fixture on pwr_startup 10b) holds 1× on entry until its first tap lands, then takes its own rung, 60×',
    !!s9.a && !!s9.b && !!s9.c && s9.a.idx === 9 && s9.b.idx === 9 && s9.c.idx === 9 && s9.a.head === 0 &&
    s9.b.met0 && s9.b.accel === 1 && s9.c.want > 0 && s9.c.head === s9.c.want && s9.c.rung === 60 && s9.c.accel === s9.c.rung,
    s9.a ? ('9a after its press ' + s9.a.accel + '× (cmd_head ' + s9.a.head + '); 9b on entry ' +
            (s9.b ? s9.b.accel + '× (9a met ' + s9.b.met0 + ')' : '?') + '; after the tap ' +
            (s9.c ? s9.c.accel + '× (cmd_head ' + s9.c.head + ' of 9b head ' + s9.c.want + ', step index ' + s9.c.idx + ')' : '?'))
          : 'pwr_startup start button not found');
  await b.ctx.close();

  // The player's window (no `mmode` in the URL) offers Free Play, Scenarios and Walkthroughs
  // (#816); the campaign and scenario areas are reachable only through the door.
  /* the two addresses the website links to are a player's window too (2026-12-29: both showed Campaign and Instructor scenarios) */
  for (var door of ['walkthroughs', 'accidents']) {
    b = await build('public', SHELL.replace('mmode=free', 'mmode=' + door));
    var offered = await menuCats(b.page);
    ck('from the website, ?mmode=' + door + ' offers what a player is offered', offered.length >= 3 && offered.indexOf('campaign') < 0 && offered.indexOf('scenarios') < 0, offered.join());
    await b.ctx.close();
  }
  b = await build('dev', SHELL.replace('&mmode=free', ''));
  await b.page.click('#mainMenuBtn');
  var tabsPlain = await menuCats(b.page);
  /* #816 (OWNER DIRECTIVE 2026-10-01): the first view is a LIST of Free Play, Walkthroughs and
   * Lessons, with no category's pane drawn — so nothing in #mpContent can be started yet. */
  var firstView = await b.page.evaluate(function () {
    var c = document.getElementById('mpContent');
    return { picked: document.getElementById('mpSplit').classList.contains('picked'),
             paneShown: !!c && c.offsetHeight > 0, starts: c ? c.querySelectorAll('.btn').length : -1 };
  });
  ck('player window: the first view lists Free Play, Scenarios, Walkthroughs, no Lessons, and draws no pane (#816)',
    tabsPlain.join(',') === 'free,accidents,walkthroughs' && !firstView.picked && !firstView.paneShown && firstView.starts === 0,
    tabsPlain.join(',') + ' ' + JSON.stringify(firstView));
  // Clicking a category moves the list into the left column and draws THAT category's pane.
  await b.page.click('[data-mmode="walkthroughs"]');
  var picked = await b.page.evaluate(function () {
    var c = document.getElementById('mpContent'), m = document.getElementById('mpModes');
    var on = document.querySelector('#mpModes .mp-cat.on');
    return { picked: document.getElementById('mpSplit').classList.contains('picked'),
             on: on ? on.getAttribute('data-mmode') : null,
             legs: c.querySelectorAll('[data-wtstart]').length, free: c.querySelectorAll('[data-mfree]').length,
             leftOf: m.getBoundingClientRect().right <= c.getBoundingClientRect().left + 1 };
  });
  await b.page.click('[data-mmode="free"]');
  var picked2 = await b.page.evaluate(function () {
    var c = document.getElementById('mpContent');
    return { legs: c.querySelectorAll('[data-wtstart]').length, free: c.querySelectorAll('[data-mfree]').length };
  });
  ck('player window: a category click shows its pane beside the list, and another click switches it (#816)',
    picked.picked && picked.on === 'walkthroughs' && picked.legs > 0 && picked.free === 0 && picked.leftOf &&
    picked2.legs === 0 && picked2.free === 1, JSON.stringify([picked, picked2]));
  await b.ctx.close();

  // ------------------------------------ the public build (what `main` deploys)
  b = await build('public');
  ck('public: build reports the public channel', await b.page.evaluate(function () { return RD.Flags.baseChannel(); }) === 'public');
  var clkP = await clockOverlap(b.page);
  ck('public: no TEST BUILD badge, and nothing over the header clock (#819 S-8)',
    clkP.every(function (r) { return !r.shown && r.px === 0; }), JSON.stringify(clkP));
  await openSettings(b.page);
  ck('public: Features row is not on screen', !(await b.page.isVisible('#featureRow')));
  await closeSettings(b.page);
  /* THE PICKER IS ON SCREEN NOW *(OWNER RULING, 2026-09-12: "A", on #722 — `checklists` and
   * `walkthroughs` are stage:'public')*, and the check that used to assert its ABSENCE here
   * was HOLLOW, which the flip is what exposed. It read `isVisible('#instrCklRow')` with the
   * INSTRUCTOR tab active — the row lives in the checklists pane, so it is off screen on that
   * tab whatever the flag says. MEASURED both ways before rewriting it: `?flags=all` on the
   * public channel, no tab click, still `false`. It could never have failed.
   *
   * So it clicks the tab a player clicks, and asserts the shipped answer. Its negative half is
   * NOT deleted — it is the `flags=all,-checklists` probe further down, which now clicks the
   * same tab and was hollow in the same way. One flag, two channels of it, both non-vacuous. */
  var lsPub = await launcherState(b.page);
  ck('public: the walkthrough launcher IS on screen (#722; the side picker went with its tab, #818)', lsPub.bar, JSON.stringify(lsPub));
  var help = await b.page.textContent('#helpOverlay');
  ck('public: free play is still offered', /Start Free Play/.test(await openMission(b.page, 'free')));
  /* The campaign and scenarios panes show one Free-Play-only note on this plant whatever the flags
   * say, so "offers nothing to start" could not fail there and was deleted (2026-12-11).
   * WALKTHROUGHS (#722): the tab LISTS rather than saying COMING SOON. WHICH legs it lists is asserted further
   * down. */
  var pubList = await openMission(b.page, 'walkthroughs');
  var pubIds = await b.page.$$eval('#mpContent [data-wtstart]',
    function (els) { return els.map(function (e) { return e.getAttribute('data-wtstart'); }); });
  ck('public: walkthroughs LIST rather than saying COMING SOON (#722)',
    !/COMING SOON/.test(pubList) && pubIds.length > 0, pubIds.join(',') || pubList.slice(0, 70));
  // The manual keeps its PROSE — only the instructed experiences are gated.
  await b.page.click('#missionClose');
  await b.page.click('#manualBtn');
  ck('public: the manual still opens', await b.page.isVisible('#manualOverlay'));
  /* HOLLOW IN THE SAME WAY, and found by the same flip: this queried #manualContent the
   * instant the manual opened, which is the `readme` DOCUMENT — the 📋 buttons are drawn by
   * mProcedures() on the "Procedures (live)" section, which nothing here had selected.
   * MEASURED: 0 on open with `?flags=all`, 17 on the Procedures section of the same page.
   * It now navigates there and asserts the SHIPPED SET rather than an absence — a count of
   * zero is also what a page that failed to render produces. Three claims, and NONE of them
   * is a written list, so the check holds on either engine's pool: every button that IS drawn
   * names a procedure the resolver says is offered; at least one is drawn; and there are more
   * procedure CARDS than buttons, which is what proves the gate is still withholding rather
   * than the page simply drawing everything. [data-follow] stays an absence — that button is
   * retired (#660 item 14), so its subject is gone rather than gated. */
  await b.page.click('#manualNav [data-msec="procedures"]');
  var mIds = await b.page.$$eval('#manualContent [data-checklist]',
    function (els) { return els.map(function (e) { return e.getAttribute('data-checklist'); }); });
  var mCards = (await b.page.$$('#manualContent .m-card')).length;
  var mAllOffered = await b.page.evaluate(function (ids) {
    return ids.every(function (id) { return RD.Flags.on('procedure:' + id) === true; });
  }, mIds);
  ck('public: a 📋 Checklist button appears on the offered procedures and no others (#722)',
    mIds.length === 10 && mAllOffered && mCards >= mIds.length &&   // no unoffered card left: the Three Mile Island walkthrough's was the one
    (await b.page.$$('#manualContent [data-follow]')).length === 0,
    mIds.length + ' buttons on ' + mCards + ' cards: ' + mIds.join(','));
  ck('public: manual prose is still there',
    ((await b.page.textContent('#manualContent')) || '').length > 200);
  await b.ctx.close();

  // ------------------------------- the routes back in on a public build
  b = await build('public', SHELL + '&flags=1');
  await openSettings(b.page);
  ck('public + ?flags=1: the Features panel is reachable', await b.page.isVisible('#featureRow'));
  await closeSettings(b.page);
  await b.ctx.close();

  /* ---- THE GREEN [NEW] BADGE MUST NOT OUTRUN THE FLAG (#688, quality pass 2026-09-11) -------
   *
   * MEASURED before the fix, on the public channel, this URL: the Walkthroughs tab read
   * "Walkthroughs NEW" — the badge painted 33x14 px in rgb(121, 210, 151) — directly above a
   * panel reading "COMING SOON. Guided procedure walkthroughs are in final review." The badge
   * was the literal `true` in renderMissionSelect's mode tuple while the panel asks
   * site/flags.js, and `walkthroughs` is stage:'preview' there — so the public site advertised
   * a locked door in the colour that means "here now".
   *
   * BOTH HALVES, ONE URL, because either alone is hollow. The half where nothing is offered
   * alone passes on a badge that never renders anywhere; the half where it is offered alone
   * passes on a badge that renders everywhere. Asserted on the PAINTED RECT and the COMPUTED
   * COLOUR, never the class name — a badge whose .mp-new rule never loaded still carries the
   * class and still reads NEW (#485). The COMING SOON / list text is read in the same breath so
   * the pair can never agree for the wrong reason: if the panel and the badge ever disagree
   * again, one of these two reds.
   *
   * THE PAIR IS NO LONGER public-vs-dev *(OWNER RULING, 2026-09-12: "A", on #722)*. `walkthroughs`
   * is stage:'public' now, so BOTH channels list and both must paint the badge — a channel split
   * would assert nothing. The split that still separates the two outcomes is the flag itself:
   * the shipped public page (offered → badge + list), and the same public page with
   * `?flags=-walkthroughs` (withheld → no badge + COMING SOON). Same claim, same two directions,
   * measured where they still differ. The dev half stays as its own row underneath. */
  async function wtBadge(page) {
    return page.evaluate(function () {
      var t = document.querySelector('#mpModes [data-mmode="walkthroughs"]');
      var s = t ? t.querySelector('.mp-new') : null;
      var r = s ? s.getBoundingClientRect() : null;
      return { tab: !!t, painted: !!(r && r.width > 2 && r.height > 2),
               w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
               color: s ? getComputedStyle(s).color : null,
               flag: RD.Flags.on('walkthroughs') };
    });
  }
  /* REFIT FOR #816: a category this channel does not offer is NOT LISTED (it was a tab over a
   * COMING SOON panel), so the withheld half now asserts the row — and with it the badge — is gone,
   * while the free row on the same page proves the list rendered at all. */
  b = await build('public', WT2 + '&flags=-walkthroughs');
  await b.page.click('#mainMenuBtn');
  var pubBadgeCats = await menuCats(b.page);
  var pubBadge = await wtBadge(b.page);
  ck('public + ?flags=-walkthroughs: no Walkthroughs row is listed, so no NEW badge (#816)',
    !pubBadge.tab && !pubBadge.painted && pubBadge.flag === false && pubBadgeCats.indexOf('free') !== -1,
    JSON.stringify(pubBadge) + ' | ' + pubBadgeCats.join(','));
  await b.ctx.close();

  b = await build('public', WT2);
  var pubOnTxt = await openMission(b.page, 'walkthroughs');
  var pubOnBadge = await wtBadge(b.page);
  ck('public (as shipped): the Walkthroughs tab lists, and carries no NEW badge (it moved to Scenarios, owner 2026-12-10) (#722)',
    pubOnBadge.tab && !pubOnBadge.painted && pubOnBadge.flag === true &&
    !/COMING SOON/.test(pubOnTxt) && (await b.page.$$('[data-wtstart]')).length > 0,
    JSON.stringify(pubOnBadge) + ' | ' + pubOnTxt.replace(/\s+/g, ' ').slice(0, 60));
  await b.ctx.close();

  b = await build('dev', WT2);
  var devBadgeTxt = await openMission(b.page, 'walkthroughs');
  var devBadge = await wtBadge(b.page);
  ck('dev: the Walkthroughs tab lists, and carries no NEW badge (it moved to Scenarios, owner 2026-12-10)',
    devBadge.tab && !devBadge.painted && devBadge.flag === true &&
    !/COMING SOON/.test(devBadgeTxt) && (await b.page.$$('[data-wtstart]')).length > 0,
    JSON.stringify(devBadge) + ' | ' + devBadgeTxt.replace(/\s+/g, ' ').slice(0, 60));
  await b.ctx.close();

  /* …and the same SHIPPED public page, which now lists — so the incident leg's absence is
   * measured against a live list rather than against a closed tab. The `?flags=+walkthroughs`
   * override this used to carry is gone with the ruling: forcing an area that is already
   * stage:'public' adds nothing, and it hid the fact that the list is now the public answer.
   * Non-vacuous by construction — the same selector finds the row one build up, on dev. */
  b = await build('public', WT2);
  await openMission(b.page, 'walkthroughs');
  var pubWalkIds = await b.page.$$eval('#mpContent [data-wtstart]',
    function (els) { return els.map(function (e) { return e.getAttribute('data-wtstart'); }); });
  /* ONLY THE HEATUP LEG NOW *(OWNER DIRECTIVE, 2026-09-15: "Release and unlock only the mode 5
   * to 3 walkthrough. I still need to test the mode 3 to 1 and other walkthroughs.")*. This check
   * asserted the #722 policy (all six public) and that policy is superseded, so the check is
   * RE-POINTED, not relaxed: it still pins an exact list, still pins the incident leg's absence,
   * and it now also pins that the withdrawn five are absent BY NAME. Validated against the OLD
   * behaviour too — with the five back at 'public' this form goes red naming them, so it is not
   * a check refitted to whatever the build happens to do. */
  /* RE-POINTED AGAIN FOR ALPHA 1.8.0 *(OWNER, 2026-09-29: "Do a full release and unlock the
   * walkthroughs (except the TMI2 one) and the hot full power preview.")*: the six cycle legs are
   * public, the incident leg is not. Still an EXACT list and still names the incident leg's flag, so
   * it goes red on the 2026-09-15 heatup-only build (list 'pwr_heatup') and on a TMI-2 leak alike. */
  /* Hold Full Power joined 2026-12-27 *(OWNER: "I think hot full power is ready for release.")*; no PWR walkthrough is behind a flag now. */
  ck('public: exactly the two warm-ups, the six cycle legs, Hold Full Power and A Day on the Grid are offered (owner 2026-09-29, 2026-12-24, 2026-12-27, 2026-12-28)',
    pubWalkIds.join(',') === 'pwr_pressure_control,pwr_sg_level,pwr_heatup,pwr_startup,pwr_raise_power,pwr_hold_power,pwr_grid_day,pwr_lower_power,pwr_shutdown,pwr_cooldown',
    pubWalkIds.join(','));
  await b.ctx.close();

  /* ---- THE CHAIN HANDOFF, THE SECOND ROUTE INTO A WALKTHROUGH (2026-09-15) ------------------
   * *(OWNER, 2026-09-15: "I found a way to play the locked walkthroughs in the live version.
   * when finishing the mode 5-3 walkthrough it produces a button at the bottom that brings you
   * to the next walkthrough. it works and brings up the mode 3-1 walkthrough which should be
   * locked.")*
   *
   * THIS FILE PASSED 53/53 WHILE THAT SHIPPED, and that is the interesting half. Every
   * walkthrough check above reads what `[data-wtstart]` renders in the Plant & Mission LIST —
   * one route. The finished card resolves `pr.next` out of the pool by id on a completely
   * separate path, so the defect took the route nothing here was watching. A list check cannot
   * cover a handoff; only the handoff can.
   *
   * IT DRIVES THE RENDERER'S OWN FUNCTION, not a copy and not a source scan. `nextLegFor` is
   * exactly what the finished card calls to decide whether to draw the button, exposed on
   * `RD.__dev` under `?dev=1` beside `tripCauses()` for the same reason that one is: a copy in
   * this file goes stale the day the decision changes. A source scan could not do this job at
   * all — `/flagOn/` matching in a render expression is the `(false ? ' (partial)' : '')` shape
   * (#485), green on a branch nothing can reach.
   *
   * BOTH CHANNELS, so the check cannot pass by the button never existing. `pwr_heatup` is public
   * and its `next` (`pwr_startup`) is not, which is the shipped asymmetry; on dev both are on and
   * the handoff must still resolve, or a "fix" that simply deleted the chain would read green.
   *
   * NOT COVERED BY THE `?follow=` DEEP LINK a few lines of app.js away: that is a hand-typed URL
   * in the `?inject=` / `?ff=` family and `site/flags.js` says plainly that gating is not access
   * control. This is a button the app DREW for the player, which is a different claim. */
  async function chainLeg(channel, extra) {
    var c = await build(channel, WT2.replace('?engine=pwr2', '?engine=pwr2&dev=1' + (extra || '')));
    var r = await c.page.evaluate(function () {
      var pool = (RD.MANUAL_PROCEDURES || {}).pwr2 || [];
      var heatup = pool.filter(function (x) { return x.id === 'pwr_heatup'; })[0] || null;
      var nl = RD.__dev && RD.__dev.nextLegFor ? RD.__dev.nextLegFor(heatup, true) : 'NO HOOK';
      return {
        channel: RD.Flags.baseChannel(),
        next: heatup ? heatup.next : null,
        nextOn: heatup && heatup.next ? RD.Flags.on('procedure:' + heatup.next) : null,
        offered: nl === 'NO HOOK' ? 'NO HOOK' : (nl ? nl.id : null),
        /* the NEGATIVE control on the same call: an unfinished leg never offers a handoff,
         * so a fix that returned null unconditionally cannot pass the dev half below. */
        offeredWhileRunning: (RD.__dev && RD.__dev.nextLegFor && RD.__dev.nextLegFor(heatup, false)) ? 'yes' : null,
      };
    });
    await c.ctx.close();
    return r;
  }
  /* Since Alpha 1.8.0 every cycle leg is public, so the shipped build no longer carries a gated
   * `next` — the gate is exercised by FORCING the next leg off with the documented override, which
   * is the state the 2026-09-15 defect lived in. Same function, same channel. */
  var chainPub = await chainLeg('public', '&flags=-procedure:pwr_startup');
  ck('public: a finished pwr_heatup does NOT offer a gated next leg (the chain handoff is gated, owner 2026-09-15)',
    chainPub.channel === 'public' && chainPub.next === 'pwr_startup' &&
    chainPub.nextOn === false && chainPub.offered === null,
    JSON.stringify(chainPub));
  var chainDev = await chainLeg(null);
  ck('dev: the same finished leg DOES offer it — the handoff still works where the next leg is on',
    chainDev.channel === 'dev' && chainDev.nextOn === true &&
    chainDev.offered === 'pwr_startup' && chainDev.offeredWhileRunning === null,
    JSON.stringify(chainDev));

  b = await build('public', SHELL + '&flags=all');
  ck('public: a URL override is never persisted',
    await b.page.evaluate(function () { return localStorage.getItem('rd_flags'); }) === null);
  await b.ctx.close();

  // -------------------------------- the area flag, with everything else on
  b = await build('public', SHELL + '&flags=all,-walkthroughs');
  // #816: Walkthroughs is a player category, and an unoffered category is not listed at all.
  await b.page.click('#mainMenuBtn');
  var acats = await menuCats(b.page);
  ck('only walkthroughs off (everything else on): the Walkthroughs row is not listed (#816)',
    acats.indexOf('walkthroughs') === -1 && acats.indexOf('free') !== -1, acats.join(','));
  await b.ctx.close();
  // checklists is not a tab: with it off, walkthroughs still list with their Start
  // buttons — only the instructor picker goes.
  b = await build('public', SHELL + '&flags=all,-checklists');
  var wt = await openMission(b.page, 'walkthroughs');
  ck('only checklists off: walkthroughs still list with Start buttons',
    /Start/.test(wt) && !/COMING SOON/.test(wt) && (await b.page.$$('#mpContent [data-wtstart]')).length > 0);
  await b.page.click('#missionClose');
  /* THE TAB CLICK IS LOAD-BEARING and was missing (#722). Without it this read #instrCklRow
   * with the Instructor tab active, where the row is off screen whatever the flag says —
   * measured `false` on the public channel with `?flags=all`, i.e. the check could not fail.
   * It is the negative half of "public: the checklist picker IS on screen" above, which
   * clicks the same tab; the pair only means something if both of them do. */
  var lsOff = await launcherState(b.page);
  ck('only checklists off: the instructor launcher is gone (and the idle slot IS drawn)', lsOff.idle && !lsOff.bar, JSON.stringify(lsOff));
  await b.ctx.close();

  // ---------------------------------------------- the panel drives the app
  b = await build(null);
  await openSettings(b.page);
  await b.page.click('#featureBtn');
  ck('panel: lists every registered flag',
    (await b.page.$$('.fl-row')).length === await b.page.evaluate(function () { return RD.Flags.ids().length; }));
  await b.page.click('[data-flid="walkthroughs"]');
  ck('panel: a toggle writes an override', await b.page.evaluate(function () { return RD.Flags.on('walkthroughs'); }) === false);
  await b.page.click('#featureClose');
  await closeSettings(b.page);      // Features opens from inside Settings, which is still up
  await b.page.click('#mainMenuBtn');
  var pcats = await menuCats(b.page);
  ck('panel: the mission window follows it', pcats.indexOf('walkthroughs') === -1 && pcats.indexOf('free') !== -1, pcats.join(','));
  await b.page.click('#missionClose');
  await openSettings(b.page);
  await b.page.click('#featureBtn');
  await b.page.click('[data-flreset="1"]');
  ck('panel: clearing restores the shipped answer', await b.page.evaluate(function () { return RD.Flags.on('walkthroughs'); }) === true);
  await b.page.click('[data-flch="public"]');
  await b.page.click('#featureClose');
  await closeSettings(b.page);
  await openMission(b.page, 'walkthroughs');
  var vaIds = await b.page.$$eval('#mpContent [data-wtstart]', function (els) { return els.map(function (e) { return e.getAttribute('data-wtstart'); }); });
  ck('panel: view-as public offers the public walkthroughs and withholds the preview sound', vaIds.length === 10 && await b.page.evaluate(function () { return RD.Flags.channel() === 'public' && !RD.Flags.on('sound'); }), vaIds.join(','));
  await b.page.reload();
  await b.page.waitForSelector('#mainMenuBtn');
  if (await b.page.isVisible('#missionOverlay')) await b.page.click('#missionClose');
  ck('panel: view-as survives a reload', await b.page.evaluate(function () { return RD.Flags.channel(); }) === 'public');
  ck('panel: the build still knows what it is', await b.page.evaluate(function () { return RD.Flags.baseChannel(); }) === 'dev');
  await openSettings(b.page);
  ck('panel: the way back is still on screen', await b.page.isVisible('#featureRow'));
  await closeSettings(b.page);
  await b.ctx.close();

  // ----------------------------------------------------- the landing page
  /* WHAT THESE ASSERT, AND WHY THEY STOPPED QUOTING SENTENCES (2026-09-13, #742/#744 seam).
   *
   * Until #742 the hero promised "Guided training" behind the `campaign` flag and the fourth
   * feature card carried a "Guided training — coming soon" alternate; the three checks here
   * quoted both phrases. The owner had both removed ("we dont have an instructor yet"), which
   * left all three pinning copy that exists NOWHERE on the page — two of them red, and the
   * third, the public-channel negative `!/Guided training/`, GREEN AND VACUOUS: the exact
   * anti-pattern the #263 note below names, shipped three lines under it.
   *
   * SO WHAT IS GUARDED NOW IS THE MECHANISM AND THE RULE, not the wording. The rule is the one
   * #742 wrote into index.html — "any claim here must rest on a 'public' flag" — and the defect
   * behind it is worth keeping in view: the hero sat on `campaign`, stage 'preview', so every
   * visitor to the RELEASED site read the data-flag-off alternate and never the sentence anyone
   * wrote for them. Nothing in the tree could see that. `run_flags` checks the registry, not the
   * page; a copy check quoting the dev sentence passes while the public channel shows the other
   * one. The enumeration below is over whatever the page actually carries — never a list typed
   * here — so a claim added tomorrow is covered the day it lands. */
  var ctx = await browser.newContext();
  var page = await ctx.newPage();
  await page.goto(LANDING);
  ck('landing dev: the hero carries the walkthrough promise',
    /guided\s+walkthroughs/i.test(await page.textContent('.hero .sub')));
  await ctx.close();

  ctx = await browser.newContext();
  await ctx.addInitScript(pinChannel('public'));
  page = await ctx.newPage();
  await page.goto(LANDING);
  var gated = await page.evaluate(function () {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-flag]'), function (el) {
      var f = el.getAttribute('data-flag');
      out.push({ flag: f, on: RD.Flags.on(f), stage: RD.Flags.stage(f), alt: el.hasAttribute('data-flag-off') });
    });
    return out;
  });
  /* Only an element WITH a data-flag-off alternate makes a claim the public visitor reads instead; a row hidden
   * outright promises nothing on public. The Atomic Sandbox link (`lab`) is public since 2026-12-09; its checks are below. */
  var offPublic = gated.filter(function (g) { return !g.on && g.alt; });
  ck('landing public: every gated claim rests on a flag the public channel has',
    gated.length > 0 && offPublic.length === 0,
    gated.length === 0
      ? 'the page carries no [data-flag] element at all, so the swap below proves nothing — ' +
        're-point this pair or delete it deliberately'
      : offPublic.map(function (g) { return g.flag + ' (stage ' + g.stage + ')'; }).join(', ') +
        ' — a visitor to the released site reads the data-flag-off alternate here, not the ' +
        'sentence that was written');

  /* HIDDEN MUST MEAN UNPAINTED (critic round 2, 2026-11-06). applyDom hides an element with the `hidden` attribute,
   * and an author display rule beats it (`.lp .row{display:grid}` did, for the Atomic Sandbox row). So EVERY
   * [data-flag] element with no alternate whose flag is off on public must compute display:none with a zero rect.
   * Since `lab` went public (2026-12-09) the page has no such element of its own, so a PROBE is planted: a clone of
   * the Atomic Sandbox row (same `.lp .row` styling, the rule that beat [hidden]) under a flag still off on public,
   * then applyDom runs again. Without it the check had nothing to measure and read 0 hidden elements. */
  var hiddenPaint = await page.evaluate(function () {
    var bad = [], n = 0;
    var src = document.querySelector('[data-flag="lab"]'), offId = null;
    Object.keys(RD.FLAG_REGISTRY || {}).forEach(function (id) { if (!offId && !RD.Flags.on(id)) offId = id; });
    if (src && offId) {
      var probe = src.cloneNode(true); probe.setAttribute('data-flag', offId); probe.removeAttribute('hidden');
      src.parentNode.appendChild(probe); RD.Flags.applyDom(document);
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-flag]'), function (el) {
      if (el.hasAttribute('data-flag-off') || RD.Flags.on(el.getAttribute('data-flag'))) return;
      n++;
      var r = el.getBoundingClientRect();
      if (getComputedStyle(el).display !== 'none' || r.width || r.height) bad.push(el.getAttribute('data-flag') + ' ' + getComputedStyle(el).display + ' ' + Math.round(r.height) + 'px');
    });
    return { n: n, bad: bad };
  });
  ck('landing public: every flag-hidden element (no alternate) computes display:none with a zero rect',
    hiddenPaint.n > 0 && hiddenPaint.bad.length === 0, 'hidden elements ' + hiddenPaint.n + (hiddenPaint.bad.length ? ', PAINTED: ' + hiddenPaint.bad.join('; ') : ''));

  /* THE SWAP ITSELF, PROVEN ON THE PAGE. Without this the check above is satisfied by an
   * `applyDom` that does nothing at all: every flag reads on, no element is ever rewritten, and
   * a landing page that over-promises on the public channel looks identical to a correct one.
   * `?flags=-<id>` is the one-page-load override, so this needs no build and no stamp file. */
  var subFlag = gated.length ? gated[0].flag : null;
  await page.goto(LANDING + (subFlag ? '?flags=-' + subFlag : ''));
  var heroOff = (await page.textContent('.hero .sub')) || '';
  var heroAlt = (await page.getAttribute('.hero .sub', 'data-flag-off')) || '';
  ck('landing public: the alternate swaps in when that flag is forced off',
    !!subFlag && !!heroAlt && !/guided\s+walkthroughs/i.test(heroOff) &&
    heroOff.replace(/\s+/g, ' ').trim() === heroAlt.replace(/\s+/g, ' ').trim(),
    'rendered "' + heroOff.slice(0, 60) + '…" against alternate "' + heroAlt.slice(0, 60) + '…"');
  // REMOVED (#263 item 6): this was `!/The full experience/` on the PWR card, and the
  // phrase has not existed anywhere in the site since the card was rewritten — so the
  // check could never fail. Second vacuous negative in this file; the other was the hero
  // one three lines up. Do not re-add it: the card carries no `data-flag` any more, so it
  // makes no channel-dependent promise to guard, and the over-promise guard now lives
  // where the promise does — the hero negative above and the features coming-soon check.
  // A negative assertion is only worth its line if the pattern still appears SOMEWHERE.
  /* AND REMOVED AGAIN, for the same reason, 2026-09-13: `!/Guided training/` on the hero and
   * `/Guided training — coming soon/` on `.features` both quoted copy #742 deleted. The note
   * above is the standing rule; the block that replaced them is above it. */
  await page.goto(LANDING);
  ck('landing public: the page still sells the plant',
    /Real reactor physics/.test(await page.textContent('.hero .sub')));
  await ctx.close();

  /* ------------------------------------------- #816: Continue + Start here / Next up (PWR2)
   * The shipped plant, both channels. The card sits in #mpStart, OUTSIDE #mpContent, so the
   * "nothing ungated to start" counts above are untouched by it; these checks are its own.
   * `seed` writes localStorage BEFORE the page boots, the way a returning player arrives. */
  var SHELL2 = 'file:///' + path.join(ROOT, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1';
  async function menuPage(channel, seed, q) {
    var c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (channel) await c.addInitScript(pinChannel(channel));
    if (seed) await c.addInitScript('try { if (!sessionStorage.getItem("__seeded")) { ' + seed +
      '; sessionStorage.setItem("__seeded", "1"); } } catch (e) {}');
    var pg = await c.newPage();
    await pg.goto(SHELL2 + (q || ''));
    await pg.waitForSelector('#mainMenuBtn');
    return { ctx: c, page: pg };
  }
  /* REFIT FOR THE CATEGORY LIST (#816, owner 2026-10-01): the Start-here card is retired. Its
   * opener now lives in the Lessons pane and its "Next up" leg is the Walkthroughs pane's NEXT row,
   * so this reads BOTH panes the way a player reaches them (a category click), plus Continue. */
  function sh(pg) {
    return pg.evaluate(function () {
      function click(sel) { var e = document.querySelector(sel); if (e) e.click(); return !!e; }
      var el = document.getElementById('mpStart');
      var out = { cats: Array.prototype.map.call(document.querySelectorAll('#mpModes [data-mmode]'), function (b) { return b.getAttribute('data-mmode'); }),
        cont: el && el.querySelector('[data-mcontinue]') ? el.querySelector('[data-mcontinue]').textContent : '',
        legs: [], names: [], next: null, legsOn: true, opener: false, lesson: '' };
      if (click('[data-mmode="walkthroughs"]')) {
        var rows = document.querySelectorAll('#mpContent [data-wtrow]');
        Array.prototype.forEach.call(rows, function (r) {
          var id = r.getAttribute('data-wtrow');
          out.legs.push(id);
          out.names.push((r.querySelector('.wt-name') || {}).textContent || '');
          if (r.classList.contains('wt-next')) out.next = id;
          if (!RD.Flags.on('procedure:' + id)) out.legsOn = false;
        });
      }
      if (click('[data-mmode="lessons"]')) {
        out.opener = !!document.querySelector('#mpContent [data-mlesson="experiment_load"]') && document.querySelectorAll('#mpContent [data-mlesson]').length === 1;
        out.lesson = document.getElementById('mpContent').textContent;
      }
      return out;
    });
  }
  function prog(o) { return 'localStorage.setItem("rd_progress", ' + JSON.stringify(JSON.stringify(o)) + ')'; }

  var s1 = await menuPage('public');
  var v1 = await sh(s1.page);
  ck('#816 public, first visit: three categories, no Lessons (off since 2026-12-25); the Walkthroughs pane marks the first warm-up NEXT (owner, 2026-12-24)',
    v1.cats.join() === 'free,accidents,walkthroughs' && v1.next === 'pwr_pressure_control' && !v1.opener && !v1.lesson, JSON.stringify(v1));
  /* HIDDEN IN EVERY BUILD (owner, 2026-12-25: "Hide the lessons in 1.12 until we perfect them in the new diagram."): the test site and a
   * local checkout list no row, no pane and no opener, also by the ?mmode= door and the two doors of the lessons that are gone (1.12.1). Red if the stage goes back to 'preview'. */
  for (const ch of ['preview', 'dev']) {
    var h = await menuPage(ch, null, '&mmode=lessons&opener=1&lesson1=1'), vh = await sh(h.page);
    var said = await h.page.evaluate(function () {
      document.querySelector('[data-mmode="free"]').click();
      return { offer: !!document.querySelector('[data-opener-start], [data-mlesson]'),
        text: /\blessons?\b/i.test(document.getElementById('missionOverlay').textContent + document.getElementById('instructorCard').textContent + document.getElementById('mainMenuBtn').title) };
    });
    ck('lessons hidden on ' + ch + ': no menu row, no lesson or opener offered, no text naming one',
      vh.cats.indexOf('lessons') === -1 && !vh.opener && !vh.lesson && !said.offer && !said.text, JSON.stringify([vh.cats, said]));
    await h.ctx.close();
  }
  /* the area switched on by hand (the ?flags= override lifts 'off') keeps what a player would get covered */
  /* the lessons are the new board's experiments (verify_experiment_ui.js) */
  var ON = '&flags=+openers&board=new';
  var sL = await menuPage('preview', null, ON), vL = await sh(sL.page);
  ck('#816 lessons switched on by hand: Lessons is the fourth category and offers the one lesson there is',
    vL.cats.join() === 'free,accidents,walkthroughs,lessons' && vL.opener && /minutes/.test(vL.lesson), JSON.stringify(vL));
  ck('#816 public: the two warm-ups, then the six parts named Startup/Shutdown Part 1-3 with Hold Full Power between, in cycle order',
    v1.legs.join() === 'pwr_pressure_control,pwr_sg_level,pwr_heatup,pwr_startup,pwr_raise_power,pwr_hold_power,pwr_grid_day,pwr_lower_power,pwr_shutdown,pwr_cooldown' &&
    v1.names.map(function (n) { return n.replace(/NEXT$/, '').trim(); }).join('|') ===
      'Pressure Control|Steam Generator Level|Startup Part 1|Startup Part 2|Startup Part 3|Hold Full Power|A Day on the Grid|Shutdown Part 1|Shutdown Part 2|Shutdown Part 3', JSON.stringify(v1.names));
  ck('#816 public: no Continue on a device with no autosave', v1.cont === '', v1.cont);
  // A CATEGORY CLICK FILES cta_click (to = menu_<category>), through the real menu handler.
  var tel = await sL.page.evaluate(function () {
    if (!RD.Telemetry) return { none: true };
    var got = [], orig = RD.Telemetry.event;
    RD.Telemetry.event = function (n, p) { got.push(n + ':' + (p && p.to)); return orig.apply(this, arguments); };
    ['free', 'walkthroughs', 'lessons'].forEach(function (m) { document.querySelector('[data-mmode="' + m + '"]').click(); });
    RD.Telemetry.event = orig;
    return { got: got };
  });
  ck('#816: each category click emits cta_click to=menu_free / menu_walkthroughs / menu_lessons',
    !!tel.got && tel.got.join() === 'cta_click:menu_free,cta_click:menu_walkthroughs,cta_click:menu_lessons', JSON.stringify(tel));
  await s1.ctx.close(); await sL.ctx.close();

  /* THE TWO SHORT WALKTHROUGHS FIRST (OWNER, 2026-12-24: "Offer the two short ones first"). New player: they head the list and the first is
   * NEXT. Once any part of the cycle is done, NEXT stays with the cycle. Each hands on to a plant at the next one's own starting condition. */
  var warm = ['pwr_pressure_control', 'pwr_sg_level'], wNote = function (pg) { return pg.evaluate(function () { document.querySelector('[data-mmode="walkthroughs"]').click(); return document.getElementById('mpContent').textContent; }); };
  var w1 = await menuPage('preview'), x1 = await sh(w1.page), n1 = await wNote(w1.page);
  ck('warm-ups: a new player finds the two short walkthroughs first, the first one NEXT, under their own heading',
    x1.legs.slice(0, 3).join() === warm.concat('pwr_heatup').join() && x1.next === warm[0] && /Start with the two under Practice/.test(n1) && /Practice · /.test(n1), JSON.stringify([x1.legs, x1.next]));
  await w1.page.evaluate(function () { document.getElementById('missionClose').click(); var sv = RD.__dev.service(); sv.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_pressure_control' }); sv.instructor.checklist.complete = true; });
  await w1.page.waitForSelector('.ckl-next', { timeout: 10000, state: 'attached' });
  var t2 = await w1.page.evaluate(function () { var b = document.querySelector('.ckl-next'), t = document.querySelector('.ckl-offer b').textContent; b.click(); return t; });
  await w1.page.waitForFunction(function () { return !!RD.PwrBoard.lastSnapshot(); }, null, { timeout: 30000 });   // the new plant has drawn
  var x2 = await w1.page.evaluate(function (t) { var o = { t: t }, c = RD.__dev.service().instructor.checklist;
    o.id = c && c.procedure_id; o.mw = Math.round(RD.PwrBoard.lastSnapshot().instruments.mwe_output); return o; }, t2);
  ck('warm-ups: Pressure Control hands on to Steam Generator Level at half load, not on the plant it left', x2.t === 'Next: Steam Generator Level' && x2.id === 'pwr_sg_level' && x2.mw > 40 && x2.mw < 60, JSON.stringify(x2));
  await w1.ctx.close();
  var w2 = await menuPage('preview', prog({ completed_procedures: ['pwr_heatup'] })), x3 = await sh(w2.page);
  ck('warm-ups: a returning player with a part of the cycle done keeps NEXT on the cycle', x3.next === 'pwr_startup' && x3.legs[0] === warm[0], JSON.stringify([x3.legs, x3.next]));
  await w2.ctx.close();
  var w3 = await menuPage('preview', prog({ completed_procedures: warm })), x4 = await sh(w3.page), w4 = await menuPage('public', null, '&flags=-procedure:pwr_pressure_control,-procedure:pwr_sg_level'), n4 = await wNote(w4.page);
  ck('warm-ups: both done, NEXT is Startup Part 1; where they are not offered nothing names them', x4.next === 'pwr_heatup' && !/warm-up/i.test(n4), JSON.stringify([x4.next, n4.slice(0, 80)]));
  await w3.ctx.close(); await w4.ctx.close();

  // A GATED LEG IS NEVER OFFERED, AND THE OTHERS KEEP THEIR NUMBERS: heatup done, startup (Part 2)
  // forced off for this load -> the list is Part 1 and Part 3, and NEXT is Part 3.
  var s2 = await menuPage('public', prog({ completed_procedures: ['pwr_heatup'] }), '&flags=-procedure:pwr_startup');
  var v2 = await sh(s2.page);
  ck('#816 public: a gated middle part is not listed, Part 3 keeps its number and is NEXT',
    v2.legs.indexOf('pwr_startup') === -1 && v2.legsOn && v2.next === 'pwr_raise_power' &&
    v2.names[2] === '✓ Startup Part 1' && /^Startup Part 3/.test(v2.names[3]) &&
    !v2.names.some(function (n) { return /Startup Part 2/.test(n); }), JSON.stringify(v2));
  await s2.ctx.close();

  var s3 = await menuPage(null, prog({ completed_openers: ['opener_pwr2_hfp'],
    completed_procedures: ['pwr_heatup', 'pwr_startup', 'pwr_raise_power', 'pwr_hold_power', 'pwr_grid_day', 'pwr_pressure_control', 'pwr_sg_level', 'pwr_lower_power', 'pwr_shutdown', 'pwr_cooldown'] }));
  var v3 = await sh(s3.page);
  ck('#816 dev: everything done -> no part is marked NEXT, every cycle part carries its ✓',
    v3.next === null && v3.legs.length >= 9 &&
    v3.names.slice(0, 9).every(function (n) { return /^✓ /.test(n); }), JSON.stringify(v3));
  await s3.ctx.close();

  /* #932: HOLD FULL POWER IS PUBLIC *(OWNER, 2026-12-27: "I think hot full power is ready for release.")*. The menu, the climb's finished card
   * and the Manual's list in the public build; and with its flag switched off by hand, no trace of it. */
  for (var hc = 0; hc < 2; hc++) {
    var hch = hc ? 'public' : 'public, flag off', hs = await menuPage('public', null, hc ? undefined : '&flags=-procedure:pwr_hold_power,-procedure:pwr_grid_day'), hv = await sh(hs.page);
    var hm = await hs.page.evaluate(function () { document.querySelector('[data-mmode="walkthroughs"]').click(); return document.getElementById('mpContent').textContent; });
    await hs.page.evaluate(function () { document.getElementById('missionClose').click(); var sv = RD.__dev.service(); sv.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); sv.instructor.checklist.complete = true; });
    await hs.page.waitForSelector('.ckl-next', { timeout: 10000, state: 'attached' });
    var he = await hs.page.evaluate(function () { return { btns: Array.prototype.map.call(document.querySelectorAll('.ckl-offer b'), function (b) { return b.textContent; }).join(' | '), card: document.getElementById('cklRun').textContent }; });
    /* the third door: the Manual's "Procedures (live)" list, where a gated leg's prose is readable by design (#241) and this one is not */
    await hs.page.click('#manualBtn'); await hs.page.click('#manualNav [data-msec="procedures"]');
    var hMan = await hs.page.evaluate(function () { return document.getElementById('manualContent').textContent; }), hInMan = /hold full power(?! and look back)/i.test(hMan);
    var hListed = hv.legs.indexOf('pwr_hold_power') !== -1, hText = /Hold Full Power/i.test(hm + he.btns + he.card), hGroup = /Hold full power, then follow the grid/.test(hm);
    ck('#932 ' + hch + ': Hold Full Power is ' + (hc ? 'on the menu and on the finished climb' : 'nowhere: no menu row or group, and the finished climb offers the rampdown alone'),
      /raise power/i.test(hMan) && (hc ? hListed && hGroup && hInMan && he.btns === 'Next: Hold Full Power | Or: Shutdown Part 1' : !hListed && !hGroup && !hText && !hInMan && he.btns === 'Next: Shutdown Part 1'),
      JSON.stringify({ listed: hListed, group: hGroup, text: hText, manual: hInMan, btns: he.btns }));
    await hs.ctx.close();
  }

  /* #816 REVIEW FIXES. The old "a just-loaded plant is NOT autosaved" passed only because the
   * BOOT path never set the autosave base at all — the boot plant could never autosave. These
   * drive the boot plant, a rewind, the card's confirm, and Continue out of a running opener. */
  async function runFor(pg, secs) {
    var t = await pg.evaluate(function () { return RD.__dev.service().simTime; });
    await pg.waitForFunction(function (t) { return RD.__dev.service().simTime > t; }, t + secs, { timeout: 30000 });
  }
  var s5 = await menuPage(null, null, ON);
  var p5 = s5.page;
  await p5.click('#missionClose');
  await runFor(p5, 1);
  ck('#816: boot plant, menu dismissed, run -> autosave() saves',
    (await p5.evaluate(function () { return RD.__dev.autosave(); })) === true);
  // REWIND: a save, then a rewind to an EARLIER point, then run -> the save is the post-rewind state.
  var rw = await p5.evaluate(function () {
    var svc = RD.__dev.service(); svc._pushCheckpoint(); return svc.simTime; });
  await runFor(p5, 2);
  var rw1 = await p5.evaluate(function () {
    RD.__dev.autosave(); return JSON.parse(localStorage.getItem('rd_autosave')).snapshot.metadata.sim_time; });
  await p5.evaluate(function () { RD.__dev.service().handleCommand({ action: 'rewind', steps: 1, exact: true }); });
  await p5.waitForTimeout(400);
  var rw2 = await p5.evaluate(function () {
    var ok = RD.__dev.autosave(); return { ok: ok, t: JSON.parse(localStorage.getItem('rd_autosave')).snapshot.metadata.sim_time,
      now: RD.__dev.service().simTime }; });
  ck('#816: after a rewind, the next autosave holds the POST-rewind plant',
    rw2.ok && rw2.t < rw1 && rw2.t >= rw - 0.5, JSON.stringify({ cp: rw, before: rw1, after: rw2 }));
  // EVERY PANE START BUTTON ASKS FIRST once the plant has run, like the Instructor-tab opener.
  await p5.click('#mainMenuBtn');
  await p5.click('[data-mmode="free"]');
  await p5.click('#mpContent [data-mfree]');
  var armedF = await p5.evaluate(function () {
    var b = document.querySelector('#mpContent [data-mfree]');
    return { armed: !!b && b.getAttribute('data-armed') === '1', open: !document.getElementById('missionOverlay').hidden };
  });
  ck('#816: on a plant that has run, Start Free Play asks before replacing it',
    armedF.armed && armedF.open, JSON.stringify(armedF));
  /* #818: the confirm is a sentence + two REAL buttons that do not expire and do not grow the Start. */
  await p5.waitForTimeout(6500);   // the old chip disarmed itself at 6 s
  var cf = await p5.evaluate(function () {
    var row = document.querySelector('#mpContent .mp-confirm'), b = document.querySelector('#mpContent [data-mfree]');
    return { text: row ? row.textContent : '', go: !!(row && row.querySelector('[data-mconfirm-go]')), cancel: !!(row && row.querySelector('[data-mconfirm-cancel]')),
      w: b ? b.getBoundingClientRect().width : 0, label: b ? b.textContent : '' };
  });
  ck('#818: restart confirm survives 6.5 s with Restart plant / Cancel and the Start button unchanged',
    /This restarts the plant\. Your current plant will be lost\./.test(cf.text) && cf.go && cf.cancel && !/restarts|Press again/.test(cf.label), JSON.stringify(cf));
  await p5.click('#mpContent [data-mconfirm-cancel]');
  ck('#818: Cancel removes the confirm and disarms the Start',
    await p5.evaluate(function () { return !document.querySelector('#mpContent .mp-confirm') && !document.querySelector('#mpContent [data-armed="1"]'); }));
  // FOCUS follows a category click (the list re-renders and would drop it to <body>), and only ONE Start is armed.
  await p5.click('[data-mmode="walkthroughs"]');
  var foc = await p5.evaluate(function () { var e = document.activeElement; return e && e.getAttribute('data-mmode'); });
  ck('#816: after a category click the picked category button holds keyboard focus', foc === 'walkthroughs', String(foc));
  await p5.click('#mpContent [data-wtopen="pwr_heatup"]'); await p5.click('#mpContent [data-wtstart="pwr_heatup"]');
  await p5.click('#mpContent [data-wtopen="pwr_startup"]'); await p5.click('#mpContent [data-wtstart="pwr_startup"]');
  var one = await p5.evaluate(function () {
    var a = document.querySelectorAll('#mpContent [data-armed="1"]'), f = document.querySelector('#mpContent [data-wtstart="pwr_heatup"]');
    return { n: a.length, who: a[0] && a[0].getAttribute('data-wtstart'), first: f.textContent };
  });
  ck('#816: arming a second Start disarms the first (one armed at a time, first label restored)',
    one.n === 1 && one.who === 'pwr_startup' && /^▶ Start/.test(one.first), JSON.stringify(one));
  await p5.click('[data-mmode="lessons"]');
  await p5.click('#mpContent [data-mlesson]');
  var armed = await p5.evaluate(function () {
    var b = document.querySelector('#mpContent [data-mlesson]');
    return { armed: !!b && b.getAttribute('data-armed') === '1', on: RD.ExperimentView.active() };
  });
  ck('#816: on a plant that has run, the lesson Start button asks before replacing it',
    armed.armed && !armed.on, JSON.stringify(armed));
  await p5.click('#mpContent [data-mlesson]');
  await p5.waitForFunction(function () { return RD.ExperimentView.active(); });
  /* Continue DURING a lesson is the lesson itself since 2026-12-23 (verify_experiment_ui.js): this row used to load the autosave over it */
  await p5.click('[data-xp="leave"]');
  await p5.click('#mainMenuBtn');
  await p5.click('#mpStart [data-mcontinue]');
  await runFor(p5, 1);
  ck('#816: a lesson left, then Continue -> autosave works afterwards',
    (await p5.evaluate(function () { return RD.__dev.autosave(); })) === true);
  await s5.ctx.close();

  var s6 = await menuPage(null, prog({ completed_openers: ['experiment_load'] }), ON);
  var v6 = await sh(s6.page);
  ck('#816: only the lesson done -> NEXT is the first warm-up (2026-12-24), and the lesson carries its ✓',
    v6.next === 'pwr_pressure_control' && /^✓ /.test(v6.lesson.trim()), JSON.stringify(v6));
  await s6.ctx.close();

  // ANOTHER ENGINE'S SAVE survives a visit to a different engine (not offered, not deleted).
  var c7 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await c7.addInitScript('try { localStorage.setItem("rd_autosave", JSON.stringify({ v: 1, savedAt: Date.now(), release: "x", engine: "pwr", snapshot: { metadata: { plant_id: "pwr" } } })); } catch (e) {}');
  var p7 = await c7.newPage();
  await p7.goto('file:///' + path.join(ROOT, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1');
  await p7.waitForSelector('#mainMenuBtn');
  var v7 = await sh(p7);
  ck('#816: a save from the retired engine is neither offered nor deleted',
    v7.cont === '' && !!(await p7.evaluate(function () { return localStorage.getItem('rd_autosave'); })), JSON.stringify(v7));
  await c7.close();

  // AUTOSAVE + CONTINUE, mid-walkthrough, through a real reload.
  var s4 = await menuPage(null);
  var p4 = s4.page;
  await p4.click('[data-mmode="walkthroughs"]');
  await p4.click('#mpContent [data-wtopen="pwr_heatup"]'); await p4.click('#mpContent [data-wtstart="pwr_heatup"]');
  await p4.waitForFunction(function () { var c = RD.__dev.service().instructor.checklist; return c && c.procedure_id === 'pwr_heatup'; });
  var t0 = await p4.evaluate(function () { return RD.__dev.service().simTime; });
  await p4.waitForFunction(function (t) { return RD.__dev.service().simTime > t + 1; }, t0, { timeout: 20000 });
  /* Put the walkthrough on step 3 first, so "restored at its step" cannot pass on step 1 by
   * coincidence (a fresh start is also step 1). */
  await p4.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 2; });
  var saved = await p4.evaluate(function () {
    var ok = RD.__dev.autosave(), raw = localStorage.getItem('rd_autosave') || '';
    return { ok: ok, bytes: raw.length, step: RD.__dev.service().instructor.checklist.idx };
  });
  console.log(C.dim + '      autosave size: ' + saved.bytes + ' chars' + C.off);
  ck('#816: a running walkthrough autosaves', saved.ok && saved.bytes > 0, JSON.stringify(saved));
  await p4.reload();
  await p4.waitForSelector('#mainMenuBtn');
  var v4 = await sh(p4);
  ck('#816: after a reload the menu offers Continue naming the walkthrough',
    /Continue — Startup Part 1, step 3, saved/.test(v4.cont), v4.cont);
  /* #818 SAVE WIPE: closing the menu starts the DEFAULT boot plant, which the player never chose;
   * the autosave used to overwrite the walkthrough save with "Free Play, Mode 1" within 30 s. */
  await p4.click('#missionClose');
  await runFor(p4, 2);
  var wipe = await p4.evaluate(function () {
    var r = RD.__dev.autosave(), a = JSON.parse(localStorage.getItem('rd_autosave'));
    return { saved: r, wt: a.walkthrough };
  });
  ck('#818: closing the menu on the untouched boot plant does NOT overwrite the walkthrough save',
    wipe.saved === false && !!wipe.wt && wipe.wt.id === 'pwr_heatup' && wipe.wt.step === 2, JSON.stringify(wipe));
  /* ...and once the player ACTS on that plant, the autosave writes again (a stub save stands in
   * for the stored one, on its own page so it cannot disturb the walkthrough save above). */
  var s8 = await menuPage(null, 'localStorage.setItem("rd_autosave", JSON.stringify({ v: 1, savedAt: Date.now(), release: "x", engine: "pwr2", snapshot: { metadata: { plant_id: "pwr2" } } }))');
  var p8 = s8.page;
  await p8.click('#missionClose');
  await runFor(p8, 1);
  var held8 = await p8.evaluate(function () { return RD.__dev.autosave(); });
  await p8.evaluate(function () { RD.__dev.cmd({ action: 'set_load_mode', mode: 'follow' }); });
  await runFor(p8, 1);
  ck('#818: untouched boot plant leaves a stored save alone; after the player acts, the autosave writes again',
    held8 === false && (await p8.evaluate(function () { return RD.__dev.autosave(); })) === true, String(held8));
  await s8.ctx.close();
  /* OPENING THE MENU SAVES FIRST (layman 2026-12-20): the slot is written every 30 s of wall, so a leg finished seconds
   * earlier read "Continue — Startup Part 1, step 13, saved just now" after it completed at step 14. Save at step 1,
   * move the walkthrough to step 3 with no save, open Main Menu: Continue must name step 3.
   * INJECTION (2026-12-20): the autosave() call at the top of openMissionSelect removed -> "step 1", red. */
  var s9 = await menuPage(null);
  var p9 = s9.page;
  await p9.click('[data-mmode="walkthroughs"]');
  await p9.click('#mpContent [data-wtopen="pwr_heatup"]'); await p9.click('#mpContent [data-wtstart="pwr_heatup"]');
  await p9.waitForFunction(function () { var c = RD.__dev.service().instructor.checklist; return c && c.procedure_id === 'pwr_heatup'; });
  await runFor(p9, 1);
  var s9a = await p9.evaluate(function () { return RD.__dev.autosave(); });
  await p9.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 2; });
  await p9.click('#mainMenuBtn');
  var s9c = await p9.evaluate(function () { var e = document.getElementById('mpStart'); return e && !e.hidden ? e.textContent : ''; });
  ck('layman 2026-12-20: opening Main Menu saves first, so Continue names the step the walkthrough is on now',
    s9a === true && /Continue — Startup Part 1, step 3, saved/.test(s9c), JSON.stringify({ saved_at_step1: s9a, cont: s9c }));
  await s9.ctx.close();
  /* A WALKTHROUGH WHOSE STEPS HAVE CHANGED SINCE THE SAVE (critic, 2026-12-27): a 1.11.2 save read "Startup Part 3, step 9" and opened step 5. Saves with the old step counts, made of a live one; Continue must name
   * the step it opens. INJECTED: the label from the number as saved again -> red. */
  for (var old of [['pwr_raise_power', 10, 8], ['pwr_shutdown', 3, 2], ['pwr_raise_power', 0, 2]]) {
    var sA = await menuPage(null), pA = sA.page;
    await pA.evaluate(function (o) { document.getElementById('missionClose').click(); RD.__dev.cmd({ action: 'start_checklist', procedure_id: o[0] }); }, old);
    await runFor(pA, 1);
    await pA.evaluate(function (o) {
      RD.__dev.service().instructor.checklist.idx = o[2]; RD.__dev.autosave(); var a = JSON.parse(localStorage.getItem('rd_autosave')), c = a.snapshot.instructor.checklist;
      if (o[1]) { c.steps = o[1]; c.done = Array(o[1]).fill(false).map(function (_, i) { return i < o[2]; }); c.done_by = c.done.map(function (d) { return d ? 'auto' : null; }); c.accs_met = c.accs_relief = c.accs_open = null; }
      Storage.prototype.setItem = (function (f) { return function (k, v) { if (k !== 'rd_autosave') return f.apply(this, arguments); }; })(Storage.prototype.setItem);
      localStorage.rd_autosave = JSON.stringify(a);   // the page saves again as it closes: that write is stopped above
    }, old);
    await pA.reload(); await pA.waitForSelector('#mainMenuBtn');
    var said = (/, step (\d+), saved/.exec((await sh(pA)).cont) || [])[1];
    await pA.click('#mpStart [data-mcontinue]');
    await pA.waitForFunction(function (id) { var c = RD.__dev.service().instructor.checklist; return c && c.procedure_id === id; }, old[0]);
    var opens = await pA.evaluate(function () { return RD.__dev.service().instructor.checklist.idx + 1; });
    ck('Continue names the step it opens: ' + old[0] + (old[1] ? ', a save of its ' + old[1] + '-step form at step ' + (old[2] + 1) : ', a save of today'),
      said === String(opens) && (old[1] ? opens !== old[2] + 1 : opens === old[2] + 1), 'says ' + said + ', opens ' + opens);
    await sA.ctx.close();
  }
  /* AN OLDER RELEASE'S SAVE IS STILL OFFERED AND LOADS (coordinator 2026-10-01): restamp the
   * stored save with another release, then reload without letting pagehide overwrite it. */
  await p4.evaluate(function () {
    var a = JSON.parse(localStorage.getItem('rd_autosave')); a.release = 'Alpha 1.11.2';
    localStorage.setItem('rd_autosave', JSON.stringify(a));
    window.addEventListener('pagehide', function () { localStorage.setItem('rd_autosave', JSON.stringify(a)); });
  });
  await p4.reload();
  await p4.waitForSelector('#mainMenuBtn');
  ck('#816: a save from an OLDER release is still offered',
    (await p4.evaluate(function () { return (JSON.parse(localStorage.getItem('rd_autosave')) || {}).release; })) === 'Alpha 1.11.2' &&
    /Continue/.test((await sh(p4)).cont));
  await p4.click('#mpStart [data-mcontinue]');
  var r4 = await p4.evaluate(function () {
    var c = RD.__dev.service().instructor.checklist;
    return { id: c && c.procedure_id, step: c && c.idx, menu: !document.getElementById('missionOverlay').hidden };
  });
  ck('#816: Continue restores the walkthrough at its step and closes the menu',
    r4.id === 'pwr_heatup' && saved.step === 2 && r4.step === 2 && !r4.menu, JSON.stringify(r4));
  /* THE SAME WALKTHROUGH FROM A FILE (2026-12-24): Settings, Load on a fresh page restored the plant and the step but left the Instructor panel empty, also in 1.11.2;
   * only Continue showed the card. Real presses: Save here, Load in a new window, then Load over another walkthrough, then a free-play save over that. */
  var pressSave = async function (pg) { await pg.click('#settingsBtn'); var d = (await Promise.all([pg.waitForEvent('download'), pg.click('#settingsOverlay [data-act="save"]')]))[0]; await pg.keyboard.press('Escape'); return d.path(); };
  var pressLoad = async function (pg, file) { await pg.click('#settingsBtn'); var fc = (await Promise.all([pg.waitForEvent('filechooser'), pg.click('#settingsOverlay [data-act="load"]')]))[0];
    await fc.setFiles({ name: 'save.json', mimeType: 'application/json', buffer: require('fs').readFileSync(file) }); await pg.waitForFunction(function () { return /State loaded/.test(document.getElementById('appToast').textContent); }); await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
    return pg.evaluate(function () { var r = document.getElementById('cklRun'), c = RD.__dev.service().instructor.checklist, k = document.querySelector('[data-ckl-check]'); document.getElementById('appToast').textContent = '';
      return { id: c && c.procedure_id, step: c && c.idx, card: r.offsetWidth ? r.innerText : '', cont: !!(k && k.offsetWidth) }; }); };
  var s7 = await menuPage(null), p7 = s7.page; await p7.click('#missionClose'); var freeFile = await pressSave(p7), wtFile = await pressSave(p4), l7 = await pressLoad(p7, wtFile);
  ck('a walkthrough save loaded from a file on a fresh page shows its card, at its step, with Continue and no word about starting conditions',
    l7.id === 'pwr_heatup' && l7.step === 2 && /STEP 3 OF|Step 3 of/.test(l7.card) && l7.cont && !/Not applicable|Prerequisites not met/.test(l7.card), JSON.stringify(l7).slice(0, 400));
  await p7.evaluate(function () { RD.__dev.service().handleCommand({ action: 'start_checklist', procedure_id: 'pwr_shutdown' }); }); await p7.waitForTimeout(400);
  var l8 = await pressLoad(p7, wtFile), l9 = await pressLoad(p7, freeFile);
  ck('...also over another walkthrough; and a free-play save takes the card away', l8.id === 'pwr_heatup' && /Startup Part 1/.test(l8.card) && l8.cont && !l9.id && !l9.card && !l9.cont, JSON.stringify([l8, l9]).slice(0, 500));
  await s7.ctx.close();
  // #816 REVIEW: the running card's heading carries the part name, (the leg names: see below).
  await p4.waitForSelector('.ckl-head b');
  var hd = await p4.evaluate(function () { return document.querySelector('.ckl-head b').textContent; });
  ck('#816: the running walkthrough heading reads "Startup Part 1 — <title>"', /^Startup Part 1 — \S/.test(hd), hd);
  /* #818: the side picker is gone, so the leg NAMES are read where the list lives now, Main Menu ->
   * Walkthroughs (same claim: cycle legs offered as "Startup Part N"). The plain-gate half keeps
   * its layer check (rankProcedures' rods sentence); the picker's printed gates lost their subject,
   * since nothing draws a gate sentence any more. */
  await p4.click('#mainMenuBtn');
  await p4.click('[data-mmode="walkthroughs"]');
  var pk = await p4.evaluate(function () {
    function t(id) { var r = document.querySelector('#missionOverlay [data-wtrow="' + id + '"] .wt-name'); return r ? r.textContent : ''; }
    var sn = JSON.parse(JSON.stringify(RD.PwrBoard.lastSnapshot())); (sn.control_state.rod_groups || []).forEach(function (g) { g.steps = 627; });
    var rk = RD.__dev.service().instructor.rankProcedures(sn, RD.MANUAL_PROCEDURES.pwr2, null).filter(function (r) { return r.id === 'pwr_raise_power'; })[0];
    var rods = rk && rk.gate ? rk.gate.split(' · ').filter(function (g) { return /rod/.test(g); })[0] : null;
    return { rods: rods, s2: t('pwr_startup'), s3: t('pwr_raise_power') };
  });
  await p4.click('#missionClose');
  ck('#816: the Main Menu names the cycle legs "Startup Part N", and the rods gate is plain words',
    /Startup Part 2/.test(pk.s2) && /Startup Part 3/.test(pk.s3) && pk.rods === 'Requires control rods below 600 steps',
    JSON.stringify(pk));
  // A FINISHED LIVE WALKTHROUGH IS RECORDED (it never was: only the retired Follow path wrote it).
  await p4.evaluate(function () { RD.__dev.service().instructor.checklist.complete = true; });
  var rec = await p4.waitForFunction(function () {
    try { return (JSON.parse(localStorage.getItem('rd_progress')) || {}).completed_procedures.indexOf('pwr_heatup') !== -1; }
    catch (e) { return false; } }, null, { timeout: 10000 }).then(function () { return true; }, function () { return false; });
  ck('#816: a finished walkthrough is written to rd_progress (Next up reads it)', rec);
  await p4.waitForSelector('.ckl-next', { timeout: 10000 });
  var nxt = await p4.evaluate(function () { return document.querySelector('.ckl-offer b').textContent; });
  ck('#816: the finished card offers "Next: Startup Part 2"', nxt === 'Next: Startup Part 2', nxt);
  // #932: the climb's finished card offers two ways on.
  await p4.evaluate(function () { var sv = RD.__dev.service(); sv.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); sv.instructor.checklist.complete = true; });
  var two = await p4.waitForFunction(function () { return document.querySelectorAll('.ckl-next').length === 2; }, null, { timeout: 10000 }).then(function () { return true; }, function () { return false; });
  var alts = await p4.evaluate(function () { return Array.prototype.map.call(document.querySelectorAll('.ckl-offer b'), function (b) { return b.textContent; }).join(' | '); });
  ck('#932: the finished climb offers Hold Full Power, or straight to the rampdown', two && alts === 'Next: Hold Full Power | Or: Shutdown Part 1', alts);
  /* A reload here would autosave on pagehide over the corrupt value (that is the pagehide save
   * working), so the corrupt save is seeded into a FRESH device instead. */
  await s4.ctx.close();
  s4 = await menuPage(null, 'localStorage.setItem("rd_autosave", "{not json")');
  p4 = s4.page;
  var v5 = await sh(p4);
  ck('#816: a corrupt autosave is dropped silently (no Continue, key removed)',
    v5.cont === '' && (await p4.evaluate(function () { return localStorage.getItem('rd_autosave'); })) === null, JSON.stringify(v5));
  await s4.ctx.close();

  async function labCatsMenu() {
    var pgs = await menuPage('preview', null, '?dev=1');
    var cats = await pgs.page.$$eval('#mpModes [data-mmode]', function (els) { return els.map(function (e) { return e.getAttribute('data-mmode'); }); });
    await pgs.ctx.close();
    return cats;
  }
  /* THE ATOMIC SANDBOX LINK (owner 2026-11-06: "The Atomic Sandbox link should be on the home page not in the
   * simulator selection page."): a `data-flag="lab"` row on index.html, PUBLIC stage since 2026-12-09 (owner: keep
   * it linked at the bottom of the main page with a very-early-work-in-progress disclaimer). Asserted on the PAINTED
   * row (computed display, rect) and on its href, never the attribute: `.lp .row` sets display:grid, which
   * beats the UA [hidden], so a hidden row that still paints is the failure to catch. */
  async function labRow(channel, q, served) {
    var c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (channel) await c.addInitScript(pinChannel(channel));
    if (served) await c.addInitScript('globalThis.RD = globalThis.RD || {}; globalThis.RD.__labProtocol = "http:";');
    var pg = await c.newPage();
    await pg.goto(LANDING + (served ? '?dev=1' : '') + (q || ''));
    var r = await pg.evaluate(function () {
      var el = document.querySelector('[data-flag="lab"]'); if (!el) return { missing: true };
      var rc = el.getBoundingClientRect(), a = el.querySelector('a');
      return { display: getComputedStyle(el).display, w: Math.round(rc.width), h: Math.round(rc.height),
               href: a && a.href, text: el.textContent.replace(/\s+/g, ' ').trim() };
    });
    await c.close();
    return r;
  }
  var lr1 = await labRow('public', '', true), lr2 = await labRow('preview', '', true), lr3 = await labRow('public', '&flags=lab', true), lr4 = await labRow('preview', '', false);
  ck('lab link: the public channel paints the row, with its work-in-progress disclaimer and an href to lab/',
    !lr1.missing && lr1.display !== 'none' && lr1.h > 0 && /very early work in progress/.test(lr1.text) &&
    /\/lab\/$/.test(lr1.href || ''), JSON.stringify(lr1));
  ck('lab link: preview channel paints "Atomic Sandbox" with an href that resolves to lab/',
    !lr2.missing && lr2.display !== 'none' && lr2.h > 0 && /Atomic Sandbox/.test(lr2.text) && /\/lab\/$/.test(lr2.href || ''), JSON.stringify(lr2));
  ck('lab link: the Features override (?flags=lab) paints it on the public channel',
    !lr3.missing && lr3.display !== 'none' && lr3.h > 0, JSON.stringify(lr3));
  ck('lab link: opened from file:// (the lab bundle cannot load there) the row is hidden even on preview',
    !lr4.missing && lr4.display === 'none' && lr4.h === 0, JSON.stringify(lr4));
  ck('lab link: the Main Menu no longer offers a lab category (preview, served-over-http stand-in)',
    (await labCatsMenu()).indexOf('lab') === -1);

  await browser.close();
  console.log('\n' + C.bold + '──────────────────────────────────────────' + C.off);
  console.log(C.bold + (fail ? C.red + 'FLAG UI: FAIL' : C.green + 'FLAG UI: PASS') + C.off +
    '   ' + pass + '/' + (pass + fail) + ' checks');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
