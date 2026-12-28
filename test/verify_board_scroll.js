/*
 * verify_board_scroll.js — nothing in the shell wears `overflow: hidden` as an unclamped
 * scrollport (#717 the board; #723 the three siblings a follow-up sweep found).
 *
 * ══════════════════════════════ PART 1 — THE BOARD (#717) ══════════════════════════════
 *
 * THE DEFECT. `.pwr-board-wrap` shipped with `overflow: hidden`, which clips visually but
 * still makes the element a live, unclamped SCROLLPORT. `.pwr-board-stage` is the full
 * 2400x1600 world canvas, while `layout()` in ui/diagram/board/pwr_board.js fits only the
 * CONTENT bounding box inside the wrap — so the stage's transformed box is always much
 * larger than the wrap, and every one of those overflow pixels is empty canvas margin.
 * MEASURED at 1400x900 before the fix: wrap 997x589 px, stage 1762x1175 px, scrollHeight
 * 1154, scrollWidth 1533, and `scrollTop = 300` stuck. A mouse wheel over the board did
 * exactly that in a real browser and panned the diagram off-screen with no scrollbar, no
 * reset control and no recovery short of a page reload.
 *
 * WHAT THIS ASSERTS, AND WHAT IT CANNOT. The wheel TRIGGER is not drivable here: Chromium
 * suppresses wheel-scrolling an overflow:hidden box, so ten CDP `mouse.wheel` pulses and a
 * raw `WheelEvent` dispatch all moved nothing even on the BROKEN build (inbox/scram/
 * repro_s3.js, repro_s3b.js), and no Firefox is installed for Playwright in this repo. So
 * this gate drives the one thing that DOES reproduce headlessly — writing `scrollTop` /
 * `scrollLeft` directly — and asserts the INVARIANT the fix produces rather than the
 * trigger: the wrap's scroll offset is unconditionally zero, however it was moved. That is
 * the stronger claim anyway; it holds for the wheel, for touch, for a descendant
 * scrollIntoView and for any future path, none of which this file has to enumerate. THE
 * SAME LIMIT AND THE SAME ANSWER APPLY TO EVERY PANEL BELOW — none of Part 2 drives a wheel
 * either, for the same reason.
 *
 * IT WOULD OTHERWISE BE HOLLOW, so each viewport asserts its own PRECONDITION first: the
 * stage's rendered box really is larger than the wrap. Without that, a layout change that
 * happened to stop the stage overflowing would make `scrollTop = 300` a no-op and every
 * check below would pass green over nothing — this repo's own "a passing check can be
 * HOLLOW" trap. Each viewport also re-measures a known board tile after the injection, so
 * a `scrollTop` that merely READS zero cannot stand in for a board that is actually drawn.
 *
 * PROVED RED BY INJECTION (2026-09-12): reverting `overflow: clip` to `overflow: hidden`
 * in pwr_board.css takes this runner from 16/16 to 4 failing of 16 — the four
 * "wrap is back at its scroll origin" checks, one per viewport.
 *
 * THE FOUR VIEWPORTS are the board's real layout states, not a spread of round numbers:
 * 1400x900 is the pinned size the other board gates use; 1250 and 1100 straddle the
 * control-room grid's 1200 px stacking breakpoint (pwr_board.js layout()); 800 is below
 * the 860 px stacked-columns breakpoint, where shell.css also hands the PAGE its own
 * scrollbar. There is no in-app fullscreen mode — the shell's help text offers F11, the
 * browser's own, which is just a larger viewport.
 *
 * ══════════════════════ PART 2 — THE THREE #723 SIBLINGS ═══════════════════════════════
 *
 * #723 was a DOM-walk sweep of the loaded shell finding every other `overflow: hidden`
 * element that (a) genuinely overflows and (b) accepts and keeps a scroll write. It found
 * three, and named per element whether scrolling it is ever legitimate — none of them is,
 * so all three are CLAMPED like the board, not made to scroll honestly:
 *
 *   1. `.scanline-body` (shell.css) — the System Scanner's one-line ellipsis text. The
 *      `overflow: hidden` is doing real work (it is what makes `text-overflow: ellipsis`
 *      clip the line), and the "overflow" is a ~2px line-box rounding remainder, not
 *      content — MEASURED 12px client / 14px scroll, both viewports. `overflow: clip`
 *      keeps the ellipsis identical (verified by screenshot diff against `overflow: hidden`
 *      in a throwaway harness) and refuses the scroll write.
 *
 *   2. `.tab-body.instr-mode` / `.tab-body.ckl-mode` (shell.css) — the tab body's OWN
 *      comment already says scrolling is not this element's job ("THE INSTRUCTOR PANE OWNS
 *      ITS HEIGHT, and the LOG is what scrolls — not .tab-body"). It was still panned 42px
 *      in the control-room grid's stacked row because that row's track was `auto` (content-
 *      sized) while `.tools.expanded { flex: 1 1 0 }` reports ~0 as its CONTENT contribution
 *      to that auto-sizing pass — MEASURED (2026-09-12, before any fix): client 20px /
 *      scroll 62px at BOTH 1100 and 800px wide (the squeeze is the <=1200px control-room
 *      grid stacking, not the 860px page-stack breakpoint the #723 sweep happened to
 *      sample). FIX, two parts: (a) `grid-template-rows: 78vh minmax(260px, 22vh)` gives
 *      that row a real floor, which alone fixes it back to client===scroll (67/67) with
 *      REAL content at every width — this is the root cause, and PROVED RED BY INJECTION
 *      below. (b) `overflow: clip` as the same defensive backstop as the board, because the
 *      element's own comment already forbids scrolling it under ANY cause, not just this one.
 *
 *   3. `#laneStack.lane-stack` (ui/test_panel/lane_reference.html) — a pixel-exact fixed
 *      list; the whole point of the artifact is that nothing in it scrolls. MEASURED 7px of
 *      overflow, traced to `.lane.form-num`'s 18px row holding a value+unit pair stacked in
 *      a column (needs ~22.5px) — the numeric row's own supposed advantage (compact) was
 *      defeated by stacking two lines in it. FIX: lay the value+unit out on one line
 *      (`flex-direction: row`) so the row's real content fits its own 18px, THEN
 *      `overflow: clip` as the backstop.
 *
 * ANTI-HOLLOW, PART 2's OWN VERSION. Fixing the instr-mode squeeze and the lane-stack
 * mismatch means neither element overflows its box under normal content any more — so
 * "write scrollTop, read back 0" would be true of any non-overflowing element regardless of
 * `overflow: clip`, and prove nothing about the CLAMP specifically. Each clamp check below
 * therefore FORCES a genuine overflow first (an oversized `.persona`, a capped
 * `.lane-stack` `max-height`, a capped `.scanline-body` `max-height`) and only then writes
 * scrollTop — so the check is exercising the clamp, not the absence of a defect to clamp.
 * The row-height fix gets its OWN separate check with NO forcing, because "does the pane
 * still need forcing to overflow" is exactly the claim that fix makes.
 *
 * PROVED RED BY INJECTION (2026-09-12), each in isolation:
 *   - `.scanline-body` `overflow: clip` -> `overflow: hidden` (single decl removed): the
 *     forced-overflow scanline clamp check fails (reads back 6, the forced max-height).
 *   - `.tab-body.instr-mode` / `.tab-body.ckl-mode` clip removed: both forced-overflow
 *     clamp checks fail the same way.
 *   - `grid-template-rows: 78vh auto` (the pre-fix value): the NO-FORCING "pane fits its
 *     own box" check fails at 1100/800 (client 20 vs scroll 62 again).
 *   - `.lane.form-num .lane-val` row reverted to the shared column layout, `overflow: clip`
 *     left in place: the no-forcing lane-stack fit check fails (234 vs 241); with the clip
 *     also reverted, the forced-overflow clamp check fails too (reads back 300).
 *
 * ══════════════════ PART 3 — CAPTION / READOUT TEXT OVERFLOW (#712) ════════════════════════
 *
 * #684 gated board ART overflowing its highlight box. It said nothing about CAPTION TEXT
 * overflowing its own tile — a different geometry, a different fix (#700 shortened "COOLDOWN
 * RATE / HX SPLIT" wording; #705 relabelled a gauge), and, until now, no gate at all: a relabel,
 * a font-size change or a scale change could re-break either with nothing red.
 *
 * MEASURED FIRST (2026-09-12, `inbox/712/measure_overflow*.js`, kept local): swept every element
 * carrying its own direct text, board and shell, at 5 viewports (1600/1250/1100/900/800, straddling
 * both the 1200px control-room and 860px page-scroll breakpoints) x 3 tab states (default/
 * Instructor/Walkthroughs) — **zero genuine overflows**. Two techniques, chosen per element,
 * because ONE of them is dishonest for part of this board:
 *
 *   - **`white-space: nowrap`/`pre` elements** (`.bd-value`, `.bd-readout .bd-ro-label`/`.bd-ro-
 *     read`, `.bd-box-title`, `.bd-num-unit`, and any shell label authored the same way — 141
 *     found): `scrollWidth > clientWidth` is RELIABLE here — a nowrap element's scrollWidth is
 *     exactly its un-wrapped content width, so this is the same idiom `verify_e2e_ui.js`'s 1/M
 *     dock geometry check already uses for `.oom-foot .btn`.
 *   - **`.bd-text` caption tiles** (40 found; #700's "HX SPLIT" and #705's "INJ FLOW" are both
 *     this kind) are `white-space: pre-wrap`, NOT nowrap — they are AUTHORED to fit one line at
 *     their tile width but are structurally free to wrap onto two if they don't, and `tileBase`
 *     gives them no fixed height, so a wrap does not clip — it silently grows the tile taller and
 *     overlaps whatever is drawn below it. `scrollWidth` is a FALSE POSITIVE for these:
 *     `.bd-btn`'s label (also non-nowrap, and some ARE authored to wrap, per pwr_board.css's own
 *     "TRIP BLOCKS still wraps — it is authored to") measured scrollWidth 84 against clientWidth
 *     78 with the text sitting 6px clear of both edges when checked against the REAL painted line
 *     boxes (`Range.getClientRects()`) — a `display:block`/wrapping-content quirk, not a defect.
 *     So `.bd-text` is asserted the honest way: the caption's own text node must render as
 *     EXACTLY ONE line, and that line's real painted rect must fit inside the tile's rect.
 *
 * `.bd-btn` labels are swept only to the extent of confirming the above; they are deliberately
 * NOT gated here — some are authored to wrap onto two lines and nowrap-scrollWidth reads a false
 * positive on all of them, so a real per-button "does it wrap where it shouldn't" gate needs the
 * line-rect technique too and is a separate piece of work, not a caption/readout regression.
 *
 * ONE MORE THING RULED OUT AS NOISE, not gated: the six top Indicator Panel value spans
 * (`comp_indicator_panel.js`, `lineHeight: 0.9` on a 28px bold numeric font) read 3-5px of
 * `scrollHeight` over `clientHeight` at every viewport, IDENTICAL regardless of the displayed
 * value's digit count (proved by driving five different readings through — the delta never
 * moved) and confirmed by screenshot to show no visible clipping or collision. That is a tight
 * line-height's ascent/descent remainder, the same class of thing #723 already named noise for
 * `.scanline-body` (there ~2px; here bigger because the font is bigger) — not a caption escaping
 * its box, since it does not depend on what the caption SAYS.
 *
 * THE POPULATION FLOOR HAD A HOLLOW THIRD (#713 pass 3, found re-measuring this gate under
 * Linux DejaVu Sans for an unrelated CI red). `clientWidth` is SPEC-ZERO for an inline
 * non-replaced element regardless of its real rendered size — and so is `scrollWidth` — so
 * `scrollWidth > clientWidth` is `0 > 0`, false, no matter how far such an element's text runs.
 * 42 of the 141 nowrap elements this sweep counts are exactly that: real elements, real text,
 * structurally unfailable. They still counted toward `floor.nowrap` (130), so up to a third of
 * the guard against "the selector stopped matching" was satisfied by elements the check could
 * never fail on regardless of selector health. `nowrapTestable` (measured 99 of 141, every
 * viewport and tab) now floors the TESTABLE subset separately, so a regression that trades real
 * coverage for more inert elements can no longer hide under the raw count.
 *
 * AND SOME OF THE 99 "TESTABLE" SURVIVORS ARE HOLLOW FOR A DIFFERENT REASON, worth knowing
 * before trusting one: `.bd-box-title` (`buildBox`) is `position: absolute` with a `left` but no
 * authored `width` — an absolutely-positioned element with no width shrink-wraps to its content,
 * so its `clientWidth` tracks its `scrollWidth` BY CONSTRUCTION, same as `.bd-text`'s hollowness
 * above, just via a different CSS mechanism (no wrap-then-grow; here there is nothing TO wrap).
 * Measured: 27 of the 99 testable elements read `dw === 0` at every one of the 15 sweep calls,
 * one title (`scrollWidth`/`clientWidth` both 155) among them — that is the box shrink-wrapping
 * to fit a long title, not 0px of margin against a real constraint. A `.bd-box-title` overflowing
 * its OWN tile's authored width (the same spatial check `.bd-text` already gets via
 * `findEnclosingPanel`) is not built; this gate cannot see that class of defect today.
 *
 * VIEWPORTS gained a fifth entry (900px) here so the set actually STRADDLES the 860px page-scroll
 * breakpoint — the pre-#712 set jumped 1100 -> 800 and never sampled either side of 860.
 *
 * PROVED RED BY INJECTION (2026-09-12): bumping `ims3xtrobbq`'s authored `fontSize` from 13 to 20
 * in `pwr_board_wiring.js` DOC_PATCHES (the #700 "HX SPLIT" caption) takes the named HX-SPLIT
 * pin from PASS to FAIL at every viewport (2 lines / 11.8px over, instead of 1 line / 0px) —
 * reverted after confirming.
 *
 * Run: node test/verify_board_scroll.js
 */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
var WIDE = require('./wide_font.js');
var SHELL = 'file:///' + path.join(ROOT, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2';

var C = { red: '\x1b[31m', green: '\x1b[32m', dim: '\x1b[2m', bold: '\x1b[1m', off: '\x1b[0m' };

/* Each entry is a LAYOUT STATE, named so a red says which one broke. */
var VIEWPORTS = [
  { w: 1400, h: 900, why: 'the pinned board-gate viewport' },
  { w: 1250, h: 900, why: 'just above the 1200px control-room stacking breakpoint' },
  { w: 1100, h: 900, why: 'just below the 1200px control-room stacking breakpoint' },
  { w: 900, h: 900, why: 'just above the 860px page-scroll breakpoint (#712 — straddles it)' },
  { w: 800, h: 900, why: 'below the 860px stacked-columns breakpoint (the page scrolls here)' }
];

var fail = 0;
var total = 0;
function ck(name, ok, detail) {
  total++;
  if (!ok) fail++;
  console.log((ok ? C.green + 'PASS' : C.red + 'FAIL') + C.off + '  ' + name +
    (ok || detail == null ? '' : C.dim + '   -> ' + detail + C.off));
}

/* PART 3 (#712) — runs IN the page. TOL is 1 LOCAL px (the board's own unscaled coordinate
 * system — `clientWidth`/`offsetWidth`/inline `style.left/top/width/height` are all LAYOUT
 * properties CSS transforms do not touch, so they read identically at every viewport; that is
 * why the same tolerance works board-wide without re-deriving it per viewport). See the header
 * for why two techniques, and why a THIRD exists for `.bd-text` specifically.
 *
 * WHY `.bd-text` NEEDS A THIRD TECHNIQUE, FOUND BY INJECTION (2026-09-12). `.bd-text` tiles
 * (buildText / tileBase(it,'nohgt')) carry NO authored `width` — the box is shrink-to-fit, so
 * "does the caption fit its own tile" is true BY CONSTRUCTION and asserting it is hollow: bumping
 * `ims3xtrobbq`'s fontSize 13->20 (the #700 HX SPLIT caption) left every check PASSING because the
 * tile just grew to match. The real constraint #700's own analysis used is spatial, not the
 * tile's: the caption sits INSIDE a titled card (a `kind:'box'` panel elsewhere on the board) and
 * must not push past THAT panel's right edge ("the card is 90 wide … the column is 80 px").
 * `findEnclosingPanel` reproduces that: every panel tile sets `el.style.background` (only
 * `buildBox` does), so the panel population is queryable directly; the smallest-area panel whose
 * authored rect contains the caption's own (left, top) is "the card". Same authored-unit space as
 * `left`/`width` throughout, so this needs no unit conversion. */
/* Playwright's page.evaluate(fn, arg) serializes ONLY `fn` — nothing else in this file's scope
 * reaches the browser, so every helper `sweepCaptions` needs must be declared INSIDE it. */
function sweepCaptions(args) {
  var TOL = args.TOL, PIN_IDS = args.PIN_IDS;
  var out = { nowrapCount: 0, nowrapTestable: 0, nowrapFails: [], textCount: 0, textFails: [], pins: {} };

  function findEnclosingPanel(cx, cy, panels) {
    var best = null, bestArea = Infinity;
    for (var i = 0; i < panels.length; i++) {
      var p = panels[i];
      if (cx >= p.left - 0.5 && cx <= p.left + p.width + 0.5 &&
          cy >= p.top - 0.5 && cy <= p.top + p.height + 0.5) {
        var area = p.width * p.height;
        if (area < bestArea) { bestArea = area; best = p; }
      }
    }
    return best;
  }

  // Panel population: any `.bd-tile` with an inline background (only buildBox sets one) and
  // both an authored width AND height (buildBox is the only builder tileBase() is called on
  // WITHOUT 'nohgt', so it is the only kind that keeps its authored height).
  var panels = [];
  var tiles = document.querySelectorAll('.bd-tile');
  for (var t = 0; t < tiles.length; t++) {
    var tl = tiles[t];
    var face = tl.querySelector('svg[data-face]');   // a machine that carries readings: its surface ends at data-face (2026-12-23)
    if (!face && !tl.style.background && !/\bbd-(card|cell)\b/.test(tl.className)) continue;   // 2026-12-22: the cards are painted by class now (pwr_board.css .bd-cards)
    var pw = face ? +face.getAttribute('data-face') : parseFloat(tl.style.width), ph = parseFloat(tl.style.height);
    if (!(pw > 0) || !(ph > 0)) continue;
    panels.push({ left: parseFloat(tl.style.left), top: parseFloat(tl.style.top), width: pw, height: ph });
  }

  function checkBdText(el) {
    var cx = parseFloat(el.style.left), cy = parseFloat(el.style.top);
    var panel = findEnclosingPanel(cx, cy, panels);
    var rightEdge = cx + el.offsetWidth / (el.classList.contains('bd-mid') ? 2 : 1);   // a centred caption's left is its middle
     // local, unscaled — offsetWidth is the shrink-to-fit tile's real content width
    if (!panel) return { hasPanel: false, over: 0 };
    var over = Math.max(0, rightEdge - (panel.left + panel.width));
    return { hasPanel: true, over: Math.round(over * 10) / 10, panelRight: panel.left + panel.width, rightEdge: rightEdge };
  }

  var all = document.querySelectorAll('*');
  for (var i = 0; i < all.length; i++) {
    var el = all[i];
    var textNode = null;
    for (var c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 && c.nodeValue && c.nodeValue.trim()) { textNode = c; break; }
    }
    if (!textNode) continue;
    var cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    var er = el.getBoundingClientRect();
    if (er.width < 1 || er.height < 1) continue;

    /* a card caption is `pre` since 2026-12-22: it is still a caption, measured against its card below */
    var isCap = !!(el.parentElement && el.parentElement.classList && el.parentElement.classList.contains('bd-text'));
    if (!isCap && (cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre')) {
      out.nowrapCount++;
      // clientWidth is SPEC-ZERO for an inline non-replaced element regardless of its real
      // rendered size (CSSOM View, "clientWidth ... return zero if ... element has no
      // associated CSS layout box or the box is inline") — so does scrollWidth, so `dw` below
      // is `0 - 0 = 0` for every such element and it can NEVER fail this check no matter how
      // far its text runs. #713 pass 3: 42 of the 141 elements this sweep counts are exactly
      // this — real elements, real text, but structurally untestable by `scrollWidth >
      // clientWidth`. Counted separately so the population floor can say which kind it is
      // guarding: `nowrapCount` (the raw population — still catches "the selector matched
      // nothing") vs `nowrapTestable` (only elements this check can actually fail).
      if (el.clientWidth > 0) out.nowrapTestable++;
      /* a text of an SVG drawing has no box of its own: its clientWidth is in the drawing's units, its scrollWidth in the page's. The gauges' names are held to their tile in newCaptions */
      var dw = el instanceof SVGElement ? 0 : el.scrollWidth - el.clientWidth;
      if (dw > TOL) out.nowrapFails.push({ sel: (el.className || el.tagName) + '', text: textNode.nodeValue.trim().slice(0, 30), dw: dw });
    } else if (el.parentElement && el.parentElement.classList && el.parentElement.classList.contains('bd-text')) {
      out.textCount++;
      var tile = el.parentElement;
      var res = checkBdText(tile);
      if (res.hasPanel && res.over > TOL) {
        out.textFails.push({ text: textNode.nodeValue.trim().slice(0, 30), over: res.over,
          rightEdge: res.rightEdge, panelRight: res.panelRight });
      }
    }
  }

  /* Named pins for #700 ("HX SPLIT" text tile + the COOLDOWN RATE readout) and #705
   * ("INJ FLOW" text tile) — so a regression on exactly these two issues' own captions is
   * named in the failure, not folded into an aggregate count. */
  PIN_IDS.forEach(function (id) {
    var tile = document.querySelector('[data-item="' + id + '"]');
    if (!tile) { out.pins[id] = { missing: true }; return; }
    var ro = tile.querySelector('.bd-ro-label, .bd-ro-read');
    if (ro) {
      // readout kind: it carries its OWN authored width, so the nowrap technique applies
      // directly to the readout's own box.
      var els = tile.querySelectorAll('.bd-ro-label, .bd-ro-read');
      var worstDw = 0, txt = '';
      for (var k = 0; k < els.length; k++) {
        var e = els[k];
        var d = e.scrollWidth - e.clientWidth;
        if (d > worstDw) worstDw = d;
        txt += (e.textContent || '') + ' ';
      }
      out.pins[id] = { kind: 'readout', text: txt.trim(), dw: worstDw, ok: worstDw <= TOL };
    } else {
      // text kind: no authored width of its own — check against the ENCLOSING CARD (#700's
      // own "80px column" is this card's right edge, not the caption tile's, which has none).
      var textEl = tile.firstElementChild;
      var tn = textEl && textEl.firstChild;
      var label = tn && tn.nodeType === 3 ? tn.nodeValue.trim() : '?';
      var r = checkBdText(tile);
      out.pins[id] = { kind: 'text', text: label, hasPanel: r.hasPanel, over: r.over,
        rightEdge: r.rightEdge, panelRight: r.panelRight, ok: r.hasPanel && r.over <= TOL };
    }
  });

  return out;
}

/* BOTH BOARDS (2026-12-26): every window runs on the board players have, with everything 1.12.0-rc3 checked there, and again with ?board=new (tagged `new board`).
 * THE NEW BOARD'S CAPTIONS, in place of the cards' `.bd-text` ones and of INJ FLOW (ims3w19984s), which it does not draw: its own names
 * (.cc-title, .cc-lab, .cc-n) in the panel, on every tab, and the names on the plant (.cc-tag). A caption is measured by its TEXT: an inline element has no
 * width of its own to overflow. INJ FLOW reads "Injection" now ("Inject" where the board is drawn small), in the Inventory tab and on the plant.
 * verify_card_board_ui.js (fits, over) measures more, but not at these window sizes. */
function newCaptions(tabs) {
  var pan = !!(RD.BoardCtl && RD.BoardCtl.col && RD.BoardCtl.col()); if (pan) tabs = Object.keys(RD.BoardCol.TABS);   // the desktop's panel (2026-12-27): four tabs, the boxes under the names ECCS and so on
  var out = { n: 0, plant: 0, bad: [], onPlant: [], inj: { tab: 0, plant: 0 }, pan: pan }, was = RD.BoardCards.state().open;
  var stage = document.querySelector('.pwr-board-stage'), z = stage.getBoundingClientRect().width / stage.offsetWidth;
  var box = function (e) { var r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  var up = function (e) { return e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim(); };
  var over = function (A, into) { A.forEach(function (a, i) { for (var j = i + 1; j < A.length; j++) { var c = A[j]; if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
    var u = (Math.min(a.q.right, c.q.right) - Math.max(a.q.left, c.q.left)) / z, v = (Math.min(a.q.bottom, c.q.bottom) - Math.max(a.q.top, c.q.top)) / z;
    if (u > 1 && v > 0.36 * Math.min(a.q.height, c.q.height) / z) into.push(a.t + ' on ' + c.t + ' ' + u.toFixed(0) + ' px'); } }); };
  tabs.forEach(function (k) { RD.BoardCards.show(k); var pn = document.querySelector('.cc-panel'), P = pn.getBoundingClientRect(), sl = pn.querySelector('.cc-slot');
    var L = [].filter.call(pn.querySelectorAll('.cc-title, .cc-lab, .cc-n, .cc-slot .bd-value' + (pan ? ', .bd-box-title, .pp-text' : '')), up).map(function (e) { return { e: e, q: box(e), t: k + ' ' + e.textContent.trim().slice(0, 24), cap: !e.matches('.bd-value') }; });
    out.n += L.filter(function (x) { return x.cap; }).length;
    L.forEach(function (x) { if (x.q.left < P.left || x.q.right > P.right + 0.5 || x.q.bottom > P.bottom + 0.5 && !(sl.contains(x.e) && /auto|scroll/.test(getComputedStyle(sl).overflowY) && sl.scrollHeight > sl.clientHeight) /* a tab that scrolls */) out.bad.push(x.t + ' past the panel by ' + ((x.q.right - P.right) / z).toFixed(0) + ' px'); if ((pan ? /^emergency ECCS$/ : /^inventory Inject(ion)?$/).test(x.t)) out.inj.tab++; });
    over(L, out.bad); });
  [].forEach.call(document.querySelectorAll('[data-item] .bg-gauge'), function (g) { var q = g.getBoundingClientRect(); [].forEach.call(g.querySelectorAll('text'), function (t) { var r = t.getBoundingClientRect(); if (r.width && (r.left < q.left - 0.5 || r.right > q.right + 0.5)) out.bad.push(t.textContent + ' past its gauge'); }); });
  RD.BoardCards.show(pan ? 'emergency' : 'inventory'); var W = document.querySelector('.pwr-board-wrap').getBoundingClientRect();
  var T = [].filter.call(document.querySelectorAll('.cc-tag'), up).map(function (e) { return { e: e, q: box(e), t: e.textContent.trim().slice(0, 24) }; });
  out.plant = T.length; T.forEach(function (x) { if (x.q.left < W.left - 0.5 || x.q.right > W.right + 0.5) out.onPlant.push(x.t + ' outside'); if (/^Inject/.test(x.t)) out.inj.plant++; }); over(T, out.onPlant);
  /* in these windows the flow of the pumps is behind "All", which needs a larger one: the pipe's own name says it */
  if (pan) out.inj.plant = [].filter.call(document.querySelectorAll('.pwr-board-stage *'), function (e) { return !e.children.length && !e.closest('.pp-col') && /^[^A-Za-z]*Injection( water)?$/.test(e.textContent.trim()) && up(e); }).length;
  RD.BoardCards.show(was); return out;
}
var CAPTION_PIN_IDS = ['ims3xtrobbq', 'bdRhrCooldownRate', 'ims3w19984s'], NEW_PINS = CAPTION_PIN_IDS.slice(0, 2);

function ckCaptionSweep(tag, res, floor) {
  ck(tag + ': nowrap caption/readout population is sane (>= ' + floor.nowrap + ')',
    res.nowrapCount >= floor.nowrap, res.nowrapCount + ' nowrap/pre elements carrying their own text');
  // #713 pass 3: the floor above is satisfied by up to a third of its population without a
  // single TESTABLE element among them (clientWidth is spec-zero for inline elements — see
  // the note beside `nowrapTestable`'s increment). Floor the testable subset too, or a
  // selector regression that drops real coverage while the inert third holds steady would
  // still clear `floor.nowrap` and report green.
  ck(tag + ': nowrap TESTABLE population is sane (>= ' + floor.nowrapTestable + ')',
    res.nowrapTestable >= floor.nowrapTestable,
    res.nowrapTestable + ' of ' + res.nowrapCount + ' nowrap elements have clientWidth > 0 ' +
    '(the rest are inline elements this check cannot fail on, by spec)');
  ck(tag + ': no nowrap caption/readout overflows its box (#712)',
    res.nowrapFails.length === 0,
    res.nowrapFails.length + ' over: ' + JSON.stringify(res.nowrapFails.slice(0, 5)));
  if (floor.text != null) {
    ck(tag + ': board .bd-text caption population is sane (>= ' + floor.text + ')',
      res.textCount >= floor.text, res.textCount + ' .bd-text tiles');
    ck(tag + ': no .bd-text caption escapes its enclosing card (#700/#712)',
      res.textFails.length === 0,
      res.textFails.length + ' over: ' + JSON.stringify(res.textFails.slice(0, 5)));
  }
  CAPTION_PIN_IDS.forEach(function (id) {
    var p = res.pins[id];
    if (!p) return; // pin not requested in this sweep call
    ck(tag + ': ' + id + ' ("' + (p.text || '?') + '") fits its box (#700/#705, #712)',
      !p.missing && p.ok,
      p.missing ? 'tile not found' : JSON.stringify(p));
  });
}

(async function () {
  var playwright = require('playwright');
  var browser = await playwright.chromium.launch({ headless: true });

  for (var i = 0; i < 2 * VIEWPORTS.length; i++) {
    var vp = VIEWPORTS[i % VIEWPORTS.length], isNew = i >= VIEWPORTS.length, PINS = isNew ? NEW_PINS : CAPTION_PIN_IDS, TEXTS = isNew ? null : 35;
    var tag = vp.w + 'x' + vp.h + (isNew ? ', new board' : '');
    var ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
    var page = await ctx.newPage();
    await page.goto(SHELL + (isNew ? '&board=new' : ''));
    await page.waitForSelector('.pwr-board-wrap', { timeout: 30000 });
    /* The board mounts, then layout() runs off a ResizeObserver and the ports re-scan on a
     * 350 ms settle timer — measure after that, not on first paint. */
    await page.waitForTimeout(1500);

    var m = await page.evaluate(function () {
      var wrap = document.querySelector('.pwr-board-wrap');
      var stage = wrap && wrap.querySelector('.pwr-board-stage');
      if (!wrap || !stage) return { missing: true };
      var wr = wrap.getBoundingClientRect();
      var sr = stage.getBoundingClientRect();

      /* THE INJECTION. This is repro_s3b.js technique #1 — the only one that reproduces
       * the defect headlessly. On the broken build both reads come back 300. */
      wrap.scrollTop = 300;
      wrap.scrollLeft = 300;
      return {
        overflowX: sr.width - wr.width,      /* precondition: the stage really does overflow */
        overflowY: sr.height - wr.height,
        st: wrap.scrollTop,
        sl: wrap.scrollLeft
      };
    });

    if (m.missing) { ck(tag + ': the board mounted', false, 'no .pwr-board-wrap / .pwr-board-stage'); await ctx.close(); continue; }

    /* Give the scroll BACKSTOP its event a chance to land. `overflow: clip` needs none of
     * this (the write never takes), but the JS listener is what an engine without `clip`
     * would be relying on, and it fires asynchronously. A generous-but-CHECKED wait. */
    await page.waitForTimeout(250);

    var after = await page.evaluate(function () {
      var wrap = document.querySelector('.pwr-board-wrap');
      var wr = wrap.getBoundingClientRect();
      /* Re-measure a real board tile: a scrollTop that merely READS zero is not evidence
       * that the diagram is on screen. The reactor vessel is the board's largest authored
       * tile and is present in every layout state. */
      var v = wrap.querySelector('[data-item="reactorVessel"]');
      var vr = v ? v.getBoundingClientRect() : null;
      return {
        st: wrap.scrollTop,
        sl: wrap.scrollLeft,
        vesselInside: !!vr && vr.width > 4 && vr.height > 4 &&
          vr.left >= wr.left - 1 && vr.right <= wr.right + 1 &&
          vr.top >= wr.top - 1 && vr.bottom <= wr.bottom + 1,
        vessel: vr ? { l: Math.round(vr.left), t: Math.round(vr.top), r: Math.round(vr.right), b: Math.round(vr.bottom) } : null,
        wrapRect: { l: Math.round(wr.left), t: Math.round(wr.top), r: Math.round(wr.right), b: Math.round(wr.bottom) }
      };
    });

    console.log(C.bold + tag + C.off + C.dim + '  (' + vp.why + ')' + C.off);

    ck(tag + ': the stage still overflows the wrap (the defect ingredient is present)',
      m.overflowX > 1 && m.overflowY > 1,
      'stage - wrap = ' + m.overflowX.toFixed(1) + ' x ' + m.overflowY.toFixed(1) + ' px; ' +
      'if this is ~0 the scroll injection below is a no-op and this file proves nothing');

    ck(tag + ': the wrap refuses the scroll write outright (overflow: clip)',
      m.st === 0 && m.sl === 0,
      'scrollTop/Left read back ' + m.st + '/' + m.sl + ' immediately after the write — ' +
      'the wrap is still a live scrollport; the JS backstop below is all that is holding it');

    ck(tag + ': the wrap is back at its scroll origin',
      after.st === 0 && after.sl === 0,
      'scrollTop/Left = ' + after.st + '/' + after.sl + ' after a 300/300 write — THE BOARD IS PANNED');

    ck(tag + ': the reactor vessel is drawn inside the wrap',
      after.vesselInside,
      'vessel ' + JSON.stringify(after.vessel) + ' vs wrap ' + JSON.stringify(after.wrapRect));

    /* ────────── PART 3 (#712): caption/readout text overflow, default tab ────────── */
    var capDefault = await page.evaluate(sweepCaptions, { TOL: 1, PIN_IDS: PINS });
    ckCaptionSweep(tag + ' [default tab]', capDefault, { nowrap: 130, nowrapTestable: 90, text: TEXTS });
    if (isNew) {
    var nc = await page.evaluate(newCaptions, ['reactor', 'primary', 'inventory', 'containment', 'secondary', 'turbine', 'emergency']);
    ck(tag + ' [every tab]: the captions of the new board are there to measure', nc.n >= 60 && nc.plant >= 8, nc.n + ' in the panel, ' + nc.plant + ' on the plant');
    ck(tag + ' [every tab]: no caption leaves the panel or lies on another word', nc.bad.length === 0, nc.bad.length + ': ' + nc.bad.slice(0, 5).join('; '));
    if (nc.pan) { var bk = await page.evaluate("(function () { var y = document.createElement('style'); y.textContent = '.bg-gauge text { letter-spacing: 9px; }'; document.head.appendChild(y); var r = (" + newCaptions + ")([]); y.remove(); return r.bad.length; })()"); ck(tag + ' INJECTED wide letters in the gauges -> a name past its gauge is noticed', bk > 0, bk); }
    ck(tag + ' [Inventory]: no name on the plant leaves the drawing or lies on another', nc.onPlant.length === 0, nc.onPlant.length + ': ' + nc.onPlant.slice(0, 5).join('; '));
    ck(tag + ' [Inventory]: Injection is named in the tab and on the plant (was INJ FLOW, #705)', nc.inj.tab === 1 && nc.inj.plant === 1, JSON.stringify(nc.inj));
    }

    /* ────────────────────── #723 sibling 1: .scanline-body ────────────────────── */
    var scan = await page.evaluate(function () {
      var el = document.querySelector('.scanline-body');
      if (!el) return { missing: true };
      var natural = { client: el.clientHeight, scroll: el.scrollHeight };
      el.scrollTop = 300;
      var naturalClamp = el.scrollTop;
      /* FORCE a larger, unambiguous overflow so the clamp check below cannot be hollow
       * ("nothing to scroll to" reading back 0 proves nothing) even if the default hint
       * text is ever shortened past the natural ~2px line-box remainder. */
      el.style.maxHeight = '6px';
      var forced = { client: el.clientHeight, scroll: el.scrollHeight };
      el.scrollTop = 300;
      var forcedClamp = el.scrollTop;
      el.style.maxHeight = '';
      return { natural: natural, naturalClamp: naturalClamp, forced: forced, forcedClamp: forcedClamp };
    });
    if (scan.missing) {
      ck(tag + ': .scanline-body present', false, 'selector missing');
    } else {
      ck(tag + ': .scanline-body has its natural line-box overflow (the defect ingredient)',
        scan.natural.scroll > scan.natural.client,
        'client/scroll = ' + scan.natural.client + '/' + scan.natural.scroll + '; if these are equal ' +
        'the natural-overflow check below is a no-op');
      ck(tag + ': .scanline-body refuses the natural-overflow scroll write',
        scan.naturalClamp === 0, 'scrollTop read back ' + scan.naturalClamp);
      ck(tag + ': .scanline-body refuses a FORCED, larger scroll write too',
        scan.forcedClamp === 0,
        'scrollTop read back ' + scan.forcedClamp + ' after forcing client/scroll = ' +
        scan.forced.client + '/' + scan.forced.scroll);
    }

    /* ─────────────── #723 sibling 2a: .tab-body.instr-mode (Instructor tab) ─────────────── */
    await page.evaluate(function () {
      var btn = document.querySelector('[data-tab="instructor"]');
      if (btn) btn.click();
    });
    await page.waitForTimeout(300);
    var instr = await page.evaluate(function () {
      var el = document.querySelector('.tab-body.instr-mode');
      if (!el) return { missing: true };
      /* NO forcing here on purpose: this is the row-height fix's OWN claim — that the pane
       * fits its real content at every layout state without ever needing to scroll. */
      var natural = { client: el.clientHeight, scroll: el.scrollHeight };
      /* THEN force a genuine overflow (an oversized persona header) to exercise the CLAMP
       * itself, since the fix above means a plain scrollTop write has nothing to scroll. */
      var persona = document.querySelector('.persona');
      var saved = persona ? persona.style.minHeight : null;
      if (persona) persona.style.minHeight = '2000px';
      var forced = { client: el.clientHeight, scroll: el.scrollHeight };
      el.scrollTop = 300;
      var forcedClamp = el.scrollTop;
      if (persona) persona.style.minHeight = saved || '';
      return { natural: natural, forced: forced, forcedClamp: forcedClamp };
    });
    if (instr.missing) {
      ck(tag + ': .tab-body.instr-mode present', false, 'selector missing (Instructor tab did not activate?)');
    } else {
      ck(tag + ': .tab-body.instr-mode fits its own content with no forcing (the row-height fix)',
        instr.natural.client === instr.natural.scroll,
        'client/scroll = ' + instr.natural.client + '/' + instr.natural.scroll +
        ' — a mismatch means the pane is squeezed and needs to scroll to show itself, ' +
        'the pre-fix state (measured 20/62 at 1100 and 800px wide)');
      ck(tag + ': .tab-body.instr-mode refuses a FORCED scroll write (the clamp)',
        instr.forcedClamp === 0,
        'scrollTop read back ' + instr.forcedClamp + ' after forcing client/scroll = ' +
        instr.forced.client + '/' + instr.forced.scroll);
    }

    /* ────────── PART 3 (#712): caption/readout text overflow, Instructor tab ────────── */
    var capInstr = await page.evaluate(sweepCaptions, { TOL: 1, PIN_IDS: PINS });
    ckCaptionSweep(tag + ' [instructor tab]', capInstr, { nowrap: 130, nowrapTestable: 90, text: null });

    /* #723 sibling 2b (.tab-body.ckl-mode, the Walkthroughs tab) and its PART 3 caption sweep
     * were removed with the tab (#818, owner ruling 2026-10-01): the pane, the class and the CSS
     * that clamped it no longer exist, so the five checks lost their subject. */

    await ctx.close();
  }

  /* ────────── PART 3 again, in a font as wide as GitHub's (test/wide_font.js): rc30 run 51362041077, "Alpha 1.11.3-rc30" 14 px over
   * its box beside TEST BUILD at 1250 and 1400. The name is 6 letters shorter since 1.12.0 and both fit (2026-12-24).
   * INJECTION: RD_RELEASE = "Alpha 1.12.0-rc1 long name 1.12.0-rc1" -> red. ────────── */
  for (var j = 0; j < VIEWPORTS.length; j++) {
    var wtag = VIEWPORTS[j].w + 'x' + VIEWPORTS[j].h + ' [wide font]';
    var wp = await browser.newPage({ viewport: { width: VIEWPORTS[j].w, height: VIEWPORTS[j].h } });
    await WIDE.add(wp);
    await wp.goto(SHELL);
    await wp.waitForSelector('.pwr-board-wrap', { timeout: 30000 });
    await wp.waitForTimeout(1500);
    var ww = await WIDE.width(wp), ws = await wp.evaluate(sweepCaptions, { TOL: 1, PIN_IDS: [] });
    var ver = await wp.evaluate(function () { var e = document.getElementById('logoVer'); return { t: e.textContent, hover: e.title.indexOf(window.RD_RELEASE) === 0, whole: e.clientWidth > 0 && e.scrollWidth <= e.clientWidth, has: window.RD_RELEASE.slice(-e.textContent.length) === e.textContent && /\d+\.\d+\.\d+/.test(e.textContent) }; });
    ck(wtag + ': no nowrap caption/readout overflows its box, no caption escapes its card',
      ww > 460 && ws.nowrapTestable >= 90 && ws.textCount >= 35 && !ws.nowrapFails.length && !ws.textFails.length,
      'sample text ' + ww.toFixed(0) + ' px, ' + ws.nowrapTestable + '/' + ws.textCount + ' tested; ' + JSON.stringify(ws.nowrapFails.concat(ws.textFails).slice(0, 5)));
    ck(wtag + ': the whole version number stands beside the logo, and the hover has all of it', ver.whole && ver.has && ver.hover, JSON.stringify(ver));
    await wp.close();
  }

  /* ─────────────── #723 sibling 3: #laneStack (ui/test_panel/lane_reference.html) ─────────────── */
  var LANE = 'file:///' + path.join(ROOT, 'ui', 'test_panel', 'lane_reference.html').replace(/\\/g, '/');
  var lctx = await browser.newContext({ viewport: { width: 700, height: 500 } });
  var lpage = await lctx.newPage();
  await lpage.goto(LANE);
  await lpage.waitForTimeout(300);
  var lane = await lpage.evaluate(function () {
    var el = document.getElementById('laneStack');
    if (!el) return { missing: true };
    /* NO forcing: this is the .form-num inline-layout fix's own claim. */
    var natural = { client: el.clientHeight, scroll: el.scrollHeight };
    el.scrollTop = 300;
    var naturalClamp = el.scrollTop;
    /* THEN force a genuine overflow (a capped max-height) to exercise the clamp itself. */
    el.style.maxHeight = '100px';
    var forced = { client: el.clientHeight, scroll: el.scrollHeight };
    el.scrollTop = 300;
    var forcedClamp = el.scrollTop;
    el.style.maxHeight = '';
    return { natural: natural, naturalClamp: naturalClamp, forced: forced, forcedClamp: forcedClamp };
  });
  console.log(C.bold + 'lane_reference.html' + C.off + C.dim + '  (#440/#509 golden artifact, fixed-size page)' + C.off);
  if (lane.missing) {
    ck('lane_reference.html: #laneStack present', false, 'selector missing');
  } else {
    ck('#laneStack fits its own content with no forcing (the form-num inline-layout fix)',
      lane.natural.client === lane.natural.scroll,
      'client/scroll = ' + lane.natural.client + '/' + lane.natural.scroll +
      ' — pre-fix this was 234/241, the 7px traced to .lane.form-num');
    ck('#laneStack refuses the natural scroll write',
      lane.naturalClamp === 0, 'scrollTop read back ' + lane.naturalClamp);
    ck('#laneStack refuses a FORCED scroll write too',
      lane.forcedClamp === 0,
      'scrollTop read back ' + lane.forcedClamp + ' after forcing client/scroll = ' +
      lane.forced.client + '/' + lane.forced.scroll);
  }
  await lctx.close();

  await browser.close();

  console.log('\n' + C.bold + '──────────────────────────────────────────' + C.off);
  console.log(C.bold + (fail ? C.red + 'BOARD SCROLL: FAIL' : C.green + 'BOARD SCROLL: PASS') + C.off +
    '   ' + (total - fail) + '/' + total + ' checks');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
