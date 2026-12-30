/* pwr_board.js — PWR learning-board synoptic renderer.
 *
 * Renders the diagram document in window.RD_PWR_BOARD_DOC (exported from the
 * Claude Design "PWR Reactor" builder) as the sole PWR plant display. This file
 * is the display/runtime half: item tiles, component mounting, port scanning,
 * pipe routing (StdPipe kit) and the pause freeze. Everything sim-specific —
 * which command a button sends, what a value shows, what props a component
 * gets from a snapshot — lives in the driver (pwr_board_wiring.js), reached
 * through RD.PwrBoardDriver.
 *
 * Port scanning + gridNudge + pipe drawing replicate the builder
 * (inbox/design_import/Diagram Building Tools.dc.html) so routes land exactly
 * where they were authored:
 *   - components expose [data-port] markers; their world position is the
 *     marker's client-rect center divided by the stage scale
 *   - Valve and fitting tiles get a sub-grid translate ("nudge") so flange faces sit
 *     on the grid lines the pipes follow (a pump's ports are whole px from its centre and need none; `nudge: false` opts an item out)
 *   - user-attached flanges on boxes come from item.ports (edge + offset)
 *   - each pipe = StdPipe stacked-stroke polyline through
 *     [from, ...waypoints, to]; flow direction from the out-flagged port,
 *     overridable by pipe.flowDir; paused when either port is data-active="0"
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};

  var CANVAS_W = 2400, CANVAS_H = 1600;
  var STD_SIZES = { small: 4, medium: 8, large: 12 };
  // Components whose ports must land ON grid lines, so the pipe runs drawn between
  // them stay straight. The Tee joins the list for the V2 diagram: all three of its
  // flange faces sit at R=10 from centre, i.e. exactly on its tile edges.
  var NUDGE_KINDS = { 'Valve': 1, 'Valve Horizontal': 1, 'Valve Vertical': 1, 'Tee': 1, 'Cross': 1 };
  var MONO = '"IBM Plex Mono", ui-monospace, "Cascadia Mono", Consolas, monospace';
  var SANS = 'ui-sans-serif, "Segoe UI", system-ui, sans-serif';
  var BD_NUM_AUTO_COLOR = '#6b7d8a';   // greyed number = auto-driven (not operator-editable); cyan = editable

  var host = null, wrap = null, stage = null, underSvg = null, leadSvg = null, pausedEl = null;
  var pipeParts = [];   // [{ a, b, els }] — each drawn pipe/flange and the item ids it joins (#811 scope dimming)
  var doc = null, ctx = null;
  var comps = {};        // itemId -> { item, inst, bodyEl }
  var tiles = {};        // itemId -> root tile element
  var valueEls = {};     // itemId -> { valEl, unitEl }
  var buttonEls = {};    // itemId -> button element
  var numberEls = {};    // itemId -> { input, item, editing }
  var scramEls = {};     // itemId -> { btn, labelEl, subEl, state, timer }
  var ports = {};        // "itemId/port" -> port record (world coords)
  var nudge = {};        // itemId -> {dx,dy}
  var pipeFlow = [];     // [{fromKey,toKey,flowEl,dir,dur}]
  var ro = null, scanTimer = null, lastSnap = null;
  var hiddenRelease = null, releaseHandler = null;   // board-wide pointerup/cancel/blur → ends any held momentary button
  var scrollGuard = null;      // #717 backstop — force the board wrap's scrollport back to origin

  function driver() { return RD.PwrBoardDriver || null; }
  function h() { return RD.BoardH.h.apply(null, arguments); }

  // ---------------------------------------------------------------- layout --
  // A tile's world-space footprint. `value` tiles are RIGHT-anchored (CSS
  // translateX(-100%)) and auto-width — their doc `width` is a builder hint, not
  // their footprint — so measure the rendered box (offset* ignores the stage's
  // scale transform, so it is already in world units) and fall back to the doc
  // geometry before the first paint.
  function itemBox(it) {
    var el = tiles[it.id];
    var w = it.width || 120, hh = it.height || 40;
    if (el && el.offsetWidth) { w = el.offsetWidth; hh = el.offsetHeight || hh; }
    return it.kind === 'value'
      ? { l: it.left - w, t: it.top, r: it.left, b: it.top + hh }
      : { l: it.left, t: it.top, r: it.left + w, b: it.top + hh };
  }

  function contentBounds() {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    (doc.items || []).forEach(function (it) {
      var q = itemBox(it);
      if (q.l < minX) minX = q.l;
      if (q.t < minY) minY = q.t;
      if (q.r > maxX) maxX = q.r;
      if (q.b > maxY) maxY = q.b;
    });
    (doc.pipes || []).forEach(function (p) {
      (p.waypoints || []).forEach(function (q) {
        if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0];
        if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1];
      });
    });
    if (!isFinite(minX)) { minX = 0; minY = 0; maxX = CANVAS_W; maxY = CANVAS_H; }
    var pad = 18;
    return { x: minX - pad, y: minY - pad, w: (maxX - minX) + pad * 2, h: (maxY - minY) + pad * 2 };
  }

  /* --------------------------------------------- elastic PWR grid columns --
     In the 3-column PWR layout the diagram track is `1fr`, so on a short-and-wide
     window (2560x1080, any un-maximized landscape window) the board fits to HEIGHT
     and letterboxes — hundreds of px of dead space beside it while the alarms/trend
     and simulator columns stay pinned at their base widths.

     fitColumns measures that dead space and hands it to the simulator column (as the
     --simcol-w maximum the grid template reads), up to SIMCOL_MAX past which the column
     is just whitespace itself. Handing width away narrows the diagram track by the same
     amount, so the next pass measures ~0 slack and settles; the 1.5px deadband keeps the
     ResizeObserver from chattering. Negative slack (the column holds width the board now
     needs) flows back the same way. Since the V2 board there is no middle column — the
     trend/alarm strip lives under the diagram — so it is the only recipient. */
  // Two columns since the V2 board: diagram (with the trend/alarm strip beneath it) and the
  // simulator panel. The middle alarms/chart column is gone, so ALL of the letterbox slack
  // now goes to the sim column — see fitColumns.
  // SIMCOL_MAX was 900, which let the sim column swallow most of a wide window. Nothing in
  // that panel needs 900 px — past ~560 it is whitespace, and every pixel past it comes off
  // the diagram (see the feedback loop described on .bottom-row in shell.css). The operator
  // can still drag past this: the cap governs the AUTOMATIC fit, not the manual one.
  var SIMCOL_BASE = 360, SIMCOL_MAX = 560;   // simulator / tools / instructor / scanner
  var SIMCOL_DRAG_MAX = 900, BOTTOM_MAX = 520;
  /* The new board's alarm list is always there (owner, 2026-12-27: "The alarm panel should always be visible and shouldnt start minimized."): its row cannot be dragged lower than the heading and three alarms with names of two
     and three lines need. At 150 px a 1366x768 window had two */
  var BOTTOM_MIN = RD.BoardChoice && RD.BoardChoice.classic ? 150 : 180;

  // ---- manual panel sizing (splitters) ---------------------------------------------
  // Once the operator drags an edge, that axis is THEIRS: fitColumns must stop moving it,
  // or the next relayout would silently undo the drag. Persisted so the board opens the way
  // they left it.
  // The new board keeps its own sizes: those dragged for the board before 1.12 were chosen for another drawing and left its text at 8 px in a 1366x768 window. They stay stored, and that board, the one 1.12 ships, still reads them.
  var SPLIT_KEY = RD.BoardChoice && RD.BoardChoice.classic ? 'RD_BOARD_SPLIT' : 'RD_CARD_SPLIT';
  var manual = (function () {
    try { return JSON.parse(localStorage.getItem(SPLIT_KEY) || '{}') || {}; } catch (e) { return {}; }
  })();
  function saveManual() {
    try { localStorage.setItem(SPLIT_KEY, JSON.stringify(manual)); } catch (e) {}
  }
  var splitV = null, splitH = null, splitC = null;   // C: between the diagram and the control panel (ui/board_ctl.js)
  /* THE CONTROLS HAVE NO DIVIDER (owner, 2026-12-27: "I don't think we need one to the left of the control panels. Why would we need to resize them?"): their width follows the window. ?ctlgrip=1 brings it back for a comparison;
     a width dragged while there was one stays stored and counts only there. */
  var CTL_MIN = 173, CTL_MAX = 340, CTL_GRIP = /[?&]ctlgrip=1\b/.test(location.search || '');
  function ctlCol() { var c = document.getElementById('ctlCol'); return c && c.offsetWidth ? c : null; }
  function ctlBase() { return RD.BoardCol ? RD.BoardCol.base() : CTL_MIN; }   // until the player drags it

  function cssPx(app, name, fallback) {
    var v = parseFloat(app.style.getPropertyValue(name));
    return isFinite(v) ? v : fallback;
  }

  // The board scales to fit its column's HEIGHT, so a wide viewport leaves dead space to
  // the left and right of the diagram — it cannot use the extra width. Measure that slack
  // and hand it to the simulator column instead, which grows until either the slack is
  // gone (diagram now fills its column edge to edge) or the column hits SIMCOL_MAX.
  function fitColumns(app, r, b) {
    if (app.classList.contains('sim-hidden')) return;   // ⛶ — no column to give it to
    if (manual.simW != null) return;                    // operator dragged it; hands off
    var kept = RD.BoardPanels && RD.BoardPanels.width();   // the card board's panels open again as they were, not at another balance of board and column
    if (kept) { app.style.setProperty('--simcol-w', kept + 'px'); return; }
    var sim = Math.min(SIMCOL_MAX, Math.max(SIMCOL_BASE, cssPx(app, '--simcol-w', SIMCOL_BASE)));
    var slack = r.width - r.height * (b.w / b.h);
    var want = Math.round(Math.min(SIMCOL_MAX, Math.max(SIMCOL_BASE, sim + slack)));
    if (Math.abs(want - sim) > 1.5) app.style.setProperty('--simcol-w', want + 'px');
  }

  // Create the two drag handles once, and keep them sitting on the edges they resize.
  // They live on .app (not inside the diagram) because they straddle two grid tracks.
  function ensureSplitters(app) {
    if (!splitV) {
      splitV = h('div', { className: 'bd-split bd-split-v', title: 'Drag to resize the diagram. Double-click to reset.' });
      splitV.addEventListener('pointerdown', function (e) { beginDrag(e, app, 'v'); });
      splitV.addEventListener('dblclick', function () { resetSplit(app, 'v'); });
      app.appendChild(splitV);
    }
    if (CTL_GRIP && ctlCol() && !splitC) {
      splitC = h('div', { className: 'bd-split bd-split-v bd-split-c', title: 'Drag to resize the controls. Double-click to reset.' });
      splitC.addEventListener('pointerdown', function (e) { beginDrag(e, app, 'c'); });
      splitC.addEventListener('dblclick', function () { resetSplit(app, 'c'); });
      app.appendChild(splitC);
    }
    if (!splitH) {
      splitH = h('div', { className: 'bd-split bd-split-h', title: 'Drag to resize the diagram. Double-click to reset.' });
      splitH.addEventListener('pointerdown', function (e) { beginDrag(e, app, 'h'); });
      splitH.addEventListener('dblclick', function () { resetSplit(app, 'h'); });
      app.appendChild(splitH);
      hintSplitters();
    }
  }

  /* Each handle fills the gap at the diagram's edge: right of it to the simulator panel, below it to the
   * Scanner. The vertical one still runs the window's height; its pill sits at the diagram's middle. */
  function positionSplitters(app) {
    if (!splitV || !splitH) return;
    var ar = app.getBoundingClientRect(), view = app.querySelector('.view-area');
    if (!view) return;
    var va = view.getBoundingClientRect();
    var right = app.querySelector('.right-col'), plant = app.querySelector('.plant-area');
    if (right && plant) {
      var ctl = ctlCol(), cr = ctl && ctl.getBoundingClientRect(), vr = cr ? cr.right - 2 : va.right, gap = right.getBoundingClientRect().left - vr;   // the control panel stands between; its cards end 2 px inside it
      splitV.style.left = (vr - ar.left) + 'px';
      splitV.style.width = Math.max(9, gap) + 'px';
      splitV.style.setProperty('--grip-x', (cr ? Math.max(9, gap) / 2 : (plant.getBoundingClientRect().right - va.right) / 2) + 'px');
      splitV.style.setProperty('--grip-y', (va.top - ar.top + va.height / 2) + 'px');
    }
    if (splitC && ctl) {
      splitC.style.left = (cr.left - ar.left - 9) + 'px'; splitC.style.width = '9px';
      splitC.style.setProperty('--grip-x', '4.5px'); splitC.style.setProperty('--grip-y', (va.top - ar.top + va.height / 2) + 'px');
    }
    if (ctl) RD.BoardCtl.grip();   // beside the cards: the middle of the window
    var below = app.querySelector('#scannerPanel') || app.querySelector('.plant-area > .bottom-row');
    if (below) {
      splitH.style.top = (va.bottom - ar.top) + 'px';
      splitH.style.height = Math.max(9, below.getBoundingClientRect().top - va.bottom) + 'px';
      splitH.style.left = (va.left - ar.left) + 'px';
      splitH.style.width = va.width + 'px';
    }
  }
  function hintSplitters() {
    try { if (localStorage.getItem('RD_SPLIT_HINT')) return; } catch (e) { return; }
    function seen() {
      var menu = document.getElementById('missionOverlay');
      if (menu && !menu.hidden) return;
      document.removeEventListener('pointermove', seen);
      [splitV, splitH, splitC].forEach(function (el) { if (el) el.classList.add('bd-hint'); });
      try { localStorage.setItem('RD_SPLIT_HINT', '1'); } catch (e) {}
    }
    document.addEventListener('pointermove', seen);
  }

  function beginDrag(e, app, axis) {
    if (RD.BoardPanels) RD.BoardPanels.forget();
    e.preventDefault();
    var el = axis === 'v' ? splitV : axis === 'c' ? splitC : splitH, startCtl = ctlCol() ? ctlCol().offsetWidth : 0, plantW = app.querySelector('.plant-area').offsetWidth;
    el.classList.add('bd-dragging');
    el.setPointerCapture(e.pointerId);
    var ar = app.getBoundingClientRect();
    var startSim = cssPx(app, '--simcol-w', SIMCOL_BASE);
    var startBot = cssPx(app, '--bottomrow-h', 230);
    if (axis === 'c' && startCtl) { var sim0 = app.querySelector('.right-col'); if (sim0 && sim0.offsetWidth) manual.simW = sim0.offsetWidth; }   // only the diagram gives and takes: the walkthrough keeps its width
    var x0 = e.clientX, y0 = e.clientY;
    function move(ev) {
      if (ev.pointerId !== e.pointerId) return;
      if (axis === 'c') { manual.ctlW = Math.round(Math.max(CTL_MIN, Math.min(CTL_MAX, startCtl - (ev.clientX - x0), startCtl + plantW - 420))); app.style.setProperty('--ctl-w', manual.ctlW + 'px'); }
      else
      if (axis === 'v') {
        // Dragging LEFT widens the sim column (its inner edge moves left), so the delta
        // is inverted relative to pointer motion.
        var w = Math.max(320, Math.min(SIMCOL_DRAG_MAX, startSim - (ev.clientX - x0)));
        w = Math.min(w, ar.width - 420 - startCtl);      // never squeeze the diagram out of existence
        manual.simW = Math.round(w);
        app.style.setProperty('--simcol-w', manual.simW + 'px');
      } else {
        var hgt = Math.max(BOTTOM_MIN, Math.min(BOTTOM_MAX, startBot - (ev.clientY - y0)));
        hgt = Math.min(hgt, ar.height - 260);
        manual.bottomH = Math.round(hgt);
        app.style.setProperty('--bottomrow-h', manual.bottomH + 'px');
      }
      layout();
      /* the strip chart's lane split reads the live plot height — tell it the geometry
       * moved (app.js's debounced resize listener redraws; #509 item 4) */
      window.dispatchEvent(new Event('resize'));
    }
    function up(ev) {
      if (ev.pointerId !== e.pointerId) return;
      el.classList.remove('bd-dragging');
      try { el.releasePointerCapture(ev.pointerId); } catch (err) {}
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      saveManual();
      layout();
    }
    /* ON THE WINDOW, not on the bar (2026-12-27): the new board draws its bars again while it is dragged, and on a slow machine the bar taken hold of was gone before the hand let go. MEASURED, CPU slowed 20
     * times: the plant stopped at 924 px of 864 and the size was never stored (GitHub run 52106090196 lost it too). The board 1.12 ships keeps its bar, and was right at that speed. */
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  }

  /* CLAMP ON LOAD, not just on drag (#445). A persisted split is a number written by an
   * older layout: the right column lost the Scanner panel in #439 and the bottom row gained
   * the lane stack and the SOE ribbon in #440/#442, so a value saved before those is a
   * geometry that no longer exists. Re-clamping to the current bounds costs nothing and
   * turns "the board opened wrong after an update" into "the board opened at the nearest
   * legal size". */
  function applyManual(app) {
    var cw = ctlCol() ? Math.max(CTL_MIN, Math.min(CTL_MAX, CTL_GRIP && manual.ctlW || ctlBase(), Math.max(CTL_MIN, innerWidth - 760))) : 0;
    if (cw) app.style.setProperty('--ctl-w', cw + 'px');
    if (manual.simW != null) {
      var w = Math.max(320, Math.min(SIMCOL_DRAG_MAX, manual.simW));
      if (w !== manual.simW) { manual.simW = w; saveManual(); }
      /* A width saved in a large window can be most of a small one (900 px left a 900 px window's board 1 px
       * wide). Capped for this window only, never saved, so the large window keeps its size. */
      app.style.setProperty('--simcol-w', Math.max(320, Math.min(w, window.innerWidth - 540 - (cw ? cw - 100 : 0))) + 'px');
    }
    if (manual.bottomH != null) {
      var hgt = Math.max(BOTTOM_MIN, Math.min(BOTTOM_MAX, manual.bottomH));
      if (hgt !== manual.bottomH) { manual.bottomH = hgt; saveManual(); }
      app.style.setProperty('--bottomrow-h', hgt + 'px');
    }
  }
  /* DOUBLE-CLICK RESETS THE AXIS (#445). Users will drag themselves into a corner — a
   * 900 px sim column, or a bottom strip taller than the board — and the way back has to be
   * obvious. Clearing the manual value also hands the axis back to fitColumns, which is the
   * state the board shipped in, not merely a remembered size. */
  function resetSplit(app, axis) {
    if (RD.BoardPanels) RD.BoardPanels.forget();
    if (axis === 'c') delete manual.ctlW;
    else if (axis === 'v') { delete manual.simW; app.style.removeProperty('--simcol-w'); }
    else { delete manual.bottomH; app.style.removeProperty('--bottomrow-h'); }
    saveManual();
    layout();
    window.dispatchEvent(new Event('resize'));   /* chart lane split re-reads its height (#509 item 4) */
  }

  function layout() {
    if (!wrap || !stage) return;
    // Lock the left column to the diagram: the board fills the available HEIGHT
    // and the plant-area is squeezed to the width the diagram needs at that
    // height, so there's no horizontal letterbox — the freed width flows to the
    // (stretching) right column. Skip when the columns stack on narrow screens
    // (max-width:860px) so the CSS width:100% wins there.
    var plant = wrap.closest('.plant-area');
    var stacked = typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 860px)').matches;
    var b = (ctx && ctx.bounds) || contentBounds();
    var r = wrap.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    if (plant && stacked) {
      if (plant.style.width) plant.style.width = '';   // revert to stacked CSS
    } else if (plant && plant.closest('.app.pwr-synoptic')) {
      // The PWR layout grids the columns explicitly — don't lock the plant width
      // to the diagram (that inline width would overflow the neighbouring
      // columns). Instead give the letterbox slack to the other two grid tracks.
      if (plant.style.width) { plant.style.width = ''; r = wrap.getBoundingClientRect(); }
      var app = plant.closest('.app.pwr-synoptic');
      if (!(typeof window.matchMedia === 'function' &&
            window.matchMedia('(max-width: 899px), (max-width: 1200px) and (max-aspect-ratio: 13/10)').matches)) {   // not the stacked template
        ensureSplitters(app);
        applyManual(app);
        fitColumns(app, r, b);
        r = wrap.getBoundingClientRect();               // re-measure after the reflow
        positionSplitters(app);
      }
    } else if (plant) {
      var wantW = r.height * (b.w / b.h);                     // diagram width at full height
      var chromeW = plant.getBoundingClientRect().width - r.width;  // padding/siblings
      var target = Math.round(wantW + chromeW);
      var cur = parseFloat(plant.style.width);
      if (target > 40 && (isNaN(cur) || Math.abs(cur - target) > 0.5)) {
        plant.style.width = target + 'px';
        r = wrap.getBoundingClientRect();               // re-measure after the resize
      }
    }
    var s = Math.min(r.width / b.w, r.height / b.h);
    var ox = (r.width - b.w * s) / 2 - b.x * s, side = RD.LeftCharts ? RD.LeftCharts.place(wrap, r.width - b.w * s) : null;
    if (side != null) ox = side - b.x * s;   // the new desktop board: against the control panel, charts in what is left (ui/left_charts.js)
    var oy = (r.height - b.h * s) / 2 - b.y * s;
    stage.style.transform = 'translate(' + ox.toFixed(2) + 'px,' + oy.toFixed(2) + 'px) scale(' + s.toFixed(5) + ')';
    stage.style.setProperty('--bd-s', s.toFixed(4));   // the stage scale, for hit zones sized in SCREEN px (.bd-num-steps)
    focusRescale();
    tuneLeaders(s);
    clipZones();
  }

  /* A CONTROL'S OWN BOX WINS OVER ANOTHER BOX'S ARROW ZONE. The arrows' invisible tap areas (pwr_board.css, 24 screen px) reach over the
   * neighbours once the board is small. MEASURED 2026-12-26 at 390x844: a tap on LOAD's arrows moved RATE, on HEATERS' arrows the pressure
   * setpoint, and the charging box could not be typed in. Each zone is cut out where another control is drawn, and keeps the rest.
   * A page of the control panel that scrolls (.cc-slot) shows nothing outside itself, and what stands over it stands elsewhere after a scroll: only what is on the page cuts there.
   * Runs when the board changes size, when a box is shown or hidden and when a page of the control panel opens, never per frame. */
  var BOTH = '.pwr-board-stage *';   // the diagram, and the control panel beside it (ui/board_ctl.js): both carry the class
  var zonesOld = false;
  function clipZones() {
    if (!stage) return;
    var C = [].map.call(document.querySelectorAll(BOTH.replace('*', '.bd-num-frame') + ', ' + BOTH.replace('*', 'button')), function (e) { return { e: e, r: e.getBoundingClientRect(), t: e.closest('[data-item]'), s: e.closest('.cc-slot') }; })
      .filter(function (c) { return c.r.width && c.e.parentNode.className !== 'bd-num-steps' && getComputedStyle(c.e).visibility !== 'hidden'; });
    var W = [].map.call(document.querySelectorAll(BOTH.replace('*', '.bd-num-steps button')), function (b) { return { b: b, r: b.getBoundingClientRect(), z: getComputedStyle(b, '::before'), up: b.parentNode.firstChild === b, t: b.closest('[data-item]'), s: b.closest('.cc-slot') }; });
    W.map(function (a) {   // all reading first, then all writing
      var w = parseFloat(a.z.width), h = parseFloat(a.z.height), k = a.r.width / a.b.offsetWidth; if (!(w && h && k)) return null;
      var y0 = a.up ? a.r.bottom / k - h : a.r.top / k, x0 = a.r.left / k + (parseFloat(a.z.left) || 0), X = [0, w], Y = [0, h];
      var H = C.filter(function (c) { return c.t !== a.t && (!a.s || c.s === a.s); }).map(function (c) { return [c.r.left / k - x0, c.r.right / k - x0, c.r.top / k - y0, c.r.bottom / k - y0]; })
        .filter(function (q) { return q[0] < w && q[1] > 0 && q[2] < h && q[3] > 0; });
      if (!H.length) return '';
      H.forEach(function (q) { X.push(q[0], q[1]); Y.push(q[2], q[3]); });
      var sort = function (v, m) { return v.filter(function (n) { return n >= 0 && n <= m; }).sort(function (p, q) { return p - q; }); }, d = '';
      X = sort(X, w); Y = sort(Y, h);
      for (var i = 1; i < X.length; i++) for (var j = 1; j < Y.length; j++) {
        var x = (X[i] + X[i - 1]) / 2, y = (Y[j] + Y[j - 1]) / 2;
        if (X[i] > X[i - 1] && Y[j] > Y[j - 1] && !H.some(function (q) { return x > q[0] && x < q[1] && y > q[2] && y < q[3]; })) d += 'M' + X[i - 1].toFixed(1) + ' ' + Y[j - 1].toFixed(1) + 'H' + X[i].toFixed(1) + 'V' + Y[j].toFixed(1) + 'H' + X[i - 1].toFixed(1) + 'Z';
      }
      return "path('" + (d || 'M0 0Z') + "')";
    }).forEach(function (v, i) { if (v) W[i].b.style.setProperty('--bd-zone', v); else W[i].b.style.removeProperty('--bd-zone'); });
  }

  /* THE LINES FROM A READING TO ITS PART (driver `leaders`): static, over the drawings and under the buttons, built once at mount.
   * Nothing in render() touches them. 1 px and a 2 px dot ON SCREEN, so a change of scale rewrites their sizes (tuneLeaders, from
   * layout()) and nothing else does. */
  function buildLeaders(rows) {
    var NS = RD.BoardH.svgNS;
    leadSvg = document.createElementNS(NS, 'svg');
    leadSvg.setAttribute('class', 'bd-leads'); leadSvg.setAttribute('aria-hidden', 'true');
    leadSvg.setAttribute('width', CANVAS_W); leadSvg.setAttribute('height', CANVAS_H);
    rows.forEach(function (r) {
      if (!tiles[r[0]]) return;
      var g = document.createElementNS(NS, 'g'), l = document.createElementNS(NS, 'polyline'), c = document.createElementNS(NS, 'circle'), e = r[3][r[3].length - 1];
      g.setAttribute('data-of', r[0]); g.setAttribute('data-on', r[1]); if (r[2]) g.setAttribute('data-on-role', r[2]);
      l.setAttribute('points', window.StdPipe.pointsAttr(r[3]));
      c.setAttribute('cx', e[0]); c.setAttribute('cy', e[1]);
      g.appendChild(l); g.appendChild(c); leadSvg.appendChild(g);
    });
    stage.appendChild(leadSvg);
  }
  function tuneLeaders(s) {
    if (!leadSvg || !(s > 0)) return;
    var w = (1 / s).toFixed(3), r = (2 / s).toFixed(3);
    if (leadSvg.getAttribute('stroke-width') === w) return;
    leadSvg.setAttribute('stroke-width', w);
    [].forEach.call(leadSvg.querySelectorAll('circle'), function (c) { c.setAttribute('r', r); });
  }

  function stageScale() {
    var r = stage.getBoundingClientRect();
    return r.width > 2 ? { rect: r, scale: r.width / CANVAS_W } : null;
  }

  // ----------------------------------------------------------------- tiles --
  function tileBase(it, extra) {
    var el = h('div', { className: 'bd-tile', 'data-item': it.id });
    el.style.left = it.left + 'px';
    el.style.top = it.top + 'px';
    if (it.width != null) el.style.width = it.width + 'px';
    if (it.height != null && extra !== 'nohgt') el.style.height = it.height + 'px';
    return el;
  }

  /* An L-shaped card: the lower right corner (w x h) belongs to another card, so the surface is a path, not the tile's box. */
  function notchCard(it) {
    var NS = RD.BoardH.svgNS, svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    var W = it.width - 1, H = it.height - 1, x = W - it.notch[0], y = H - it.notch[1], R = 8;
    svg.setAttribute('class', 'bd-notch'); svg.setAttribute('width', it.width); svg.setAttribute('height', it.height);
    svg.style.cssText = 'position:absolute;left:-1px;top:-1px;pointer-events:none';
    function q(cx, cy, ex, ey) { return ' Q' + cx + ' ' + cy + ' ' + ex + ' ' + ey; }
    p.setAttribute('d', 'M' + R + ' 0H' + (W - R) + q(W, 0, W, R) + 'V' + (y - R) + q(W, y, W - R, y) + 'H' + (x + R) + q(x, y, x, y + R) +
      'V' + (H - R) + q(x, H, x - R, H) + 'H' + R + q(0, H, 0, H - R) + 'V' + R + q(0, 0, R, 0) + 'Z');
    p.setAttribute('transform', 'translate(0.5 0.5)');
    svg.appendChild(p); return svg;
  }

  function buildBox(it) {
    var el = tileBase(it);
    var skin = it.surface && driver() && driver().cardSkin;
    if (skin) el.className += ' bd-' + it.surface + ' bd-loop-' + it.loop + (it.title ? '' : ' bd-untitled');   // painted by pwr_board.css .bd-cards
    else {
      el.style.background = it.bg || '#0e1620';
      el.style.border = '1px solid ' + (it.border || '#25333e');
      el.style.borderRadius = (it.radius == null ? 8 : it.radius) + 'px';
    }
    if (skin && it.notch) { el.className += ' bd-notched'; el.appendChild(notchCard(it)); }
    if (it.pipeTop) el.style.zIndex = '-1';
    if (it.title) {
      var t = h('div', { className: 'bd-box-title' }, it.title);
      t.style.fontSize = (it.fontSize || 10) + 'px';
      el.appendChild(t);
    }
    return el;
  }

  function buildText(it) {
    var el = tileBase(it, 'nohgt');
    el.className += ' bd-text' + (it.cardCap ? ' bd-cap' : '') + (it.anchor === 'c' ? ' bd-mid' : '');
    var inner = h('div', null, it.text || '');
    inner.style.color = it.color || '#9fb3c4';
    inner.style.fontFamily = it.mono === false ? SANS : MONO;
    inner.style.fontSize = (it.fontSize || 16) + 'px';
    inner.style.fontWeight = String(it.weight || 600);
    // `vertical`: reads bottom to top, the way a label runs up a pipe (the code-safety mark beside its 18 px valve).
    if (it.vertical) { inner.style.writingMode = 'vertical-rl'; inner.style.transform = 'rotate(180deg)'; }
    el.appendChild(inner);
    return el;
  }

  // Show/hide a small count badge on a button. `val` null/''/0 → no badge.
  function setBadge(btn, val) {
    var show = val != null && val !== '' && val !== 0;
    var b = btn._bdBadge;
    if (!show) { if (b) b.style.display = 'none'; return; }
    if (!b) { b = h('span', { className: 'bd-badge' }); btn._bdBadge = b; btn.appendChild(b); }
    var txt = String(val);
    if (b.textContent !== txt) b.textContent = txt;
    b.style.display = '';
  }

  function buildButton(it) {
    var btn = h('button', { className: 'bd-btn' }, it.label || 'BUTTON');
    // The authored item color is the ACTIVE-state color; a button renders grey when
    // inactive (CSS default) and adopts --bd-color when selected (.bd-active) or pressed.
    btn.style.setProperty('--bd-color', it.color || '#4fe3ff');
    btn.style.fontSize = (it.fontSize || 11) + 'px';
    var d0 = driver();
    if (d0 && d0.buttonMomentary && d0.buttonMomentary(it)) {
      // Press-and-hold (momentary) button, e.g. the rod drive: pointerdown/keydown
      // begin the press; release is caught board-wide (see mount) so dragging off the
      // button still ends it. No click handler — that would double-fire on release.
      // `data-momentary` lets the walkthrough's pulse tell a hold from a latch (ui/app.js cklHeld).
      btn.setAttribute('data-momentary', '1');
      var down = function (e) {
        if (e) e.preventDefault();
        btn.classList.add('bd-pressed');
        var d = driver();
        if (d && d.onButtonDown) d.onButtonDown(it, btn);
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('keydown', function (e) {
        if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
        down(e);
      });
      btn.addEventListener('keyup', function (e) {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        endMomentary();
      });
    } else {
      btn.addEventListener('click', function () {
        var d = driver();
        if (d && d.onButton) d.onButton(it, btn);
      });
    }
    buttonEls[it.id] = btn;
    var el = tileBase(it);
    el.appendChild(btn);
    return el;
  }

  // Board-wide release for momentary (hold) buttons: a rod drive must stop on release
  // no matter where the pointer goes, so the up/cancel/blur listeners live on the
  // document (added in mount, removed in unmount), not on the button itself.
  function endMomentary() {
    Object.keys(buttonEls).forEach(function (k) { buttonEls[k].classList.remove('bd-pressed'); });
    endNumHold();
    var d = driver();
    if (d && d.onButtonUp) d.onButtonUp();
  }
  /* Number-box ▲/▼ press-and-hold (#605) — see buildNumber. ONE hold at a time, board-wide:
   * the state lives here so `endMomentary` (already wired to document pointerup/pointercancel
   * and window blur, buildStage) ends it through the same path every other held control uses.
   * A second set of listeners would be a second thing to forget. */
  var NUM_HOLD_DELAY_MS = 400;    /* tap-vs-hold: below this a press is exactly one step */
  var NUM_HOLD_TICK_MS = 60;      /* ~17 steps/s once repeating */
  var NUM_HOLD_COARSE_MS = 1500;  /* after this long held, each repeat is worth more */
  var NUM_HOLD_COARSE_MULT = 10;
  var numHold = { delay: null, tick: null };
  /* How many broadcasts a committed setpoint may outrank the snapshot — see commit(). */
  var PENDING_MAX_FRAMES = 20;
  function endNumHold() {
    if (numHold.delay) { clearTimeout(numHold.delay); numHold.delay = null; }
    if (numHold.tick) { clearInterval(numHold.tick); numHold.tick = null; }
  }

  function buildScram(it) {
    var labelEl = h('span', { style: { fontSize: (it.fontSize || 20) + 'px', fontWeight: 700, letterSpacing: it.labelSpacing || '0.14em', lineHeight: 1 } }, it.label || 'SCRAM');
    // marginTop clears the SCRAM word above it — the flex `gap` alone left the small caps
    // crowding the descender line of the big label, which read as one cramped block.
    var subEl = h('span', { style: { fontSize: '9px', letterSpacing: it.subSpacing || '0.16em', opacity: 0.85, marginTop: '0', lineHeight: 1 } }, it.subIdle || 'PRESS TO ARM');
    var btn = h('button', { className: 'bd-scram' }, labelEl, subEl);
    var rec = { btn: btn, labelEl: labelEl, subEl: subEl, item: it, state: 'idle', timer: null };
    paintScram(rec, it);
    /* A FONT THAT ARRIVES LATE (the web font swapping in, a player's own override) widens a caption with no state
     * change to repaint on: the caption's own box changing is the cue to re-fit. The fit lands on the size it had, so
     * it does not re-trigger. MEASURED: without this, Verdana applied after the scram left SCRAMMED 5.1 px over. */
    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(function () { if (!rec.fitting) fitScram(rec, it); });
      ro.observe(labelEl); ro.observe(subEl);
    }
    btn.addEventListener('click', function () {
      var d = driver();
      if (rec.state === 'fired') { if (d && d.onScramReset) d.onScramReset(it); return; }
      if (rec.state === 'idle') {
        rec.state = 'armed';
        clearTimeout(rec.timer);
        rec.timer = setTimeout(function () { if (rec.state === 'armed') { rec.state = 'idle'; paintScram(rec, it); } }, 3000);
        paintScram(rec, it);
        return;
      }
      // armed -> fire
      clearTimeout(rec.timer);
      rec.state = 'idle'; // snapshot will move it to 'fired'
      if (d && d.onScram) d.onScram(it);
      paintScram(rec, it);
    });
    scramEls[it.id] = rec;
    var el = tileBase(it);
    el.appendChild(btn);
    return el;
  }

  function paintScram(rec, it) {
    var st = rec.state;
    var fired = st === 'fired', armed = st === 'armed';
    // While SCRAMMED the sub-caption is the RPS-reset permissive (#75): whether pressing
    // will actually reset, or which condition is holding it. rec.note comes from the
    // driver each render; absent one the old unconditional "PRESS TO RESET" stands, which
    // is what every non-PWR board still gets.
    var note = fired ? (rec.note || null) : null;
    /* A SECOND TRIP-CLASS CONTROL REUSES THIS TWO-PRESS (#903, the rod drive MG sets): the
     * item may name its own words; absent them every caption is the SCRAM button's, unchanged. */
    rec.labelEl.textContent = fired ? (it.firedLabel || 'SCRAMMED') : (armed ? (it.armedLabel || 'CONFIRM') : (it.label || 'SCRAM'));
    rec.subEl.textContent = fired ? (note ? note.text : (it.subFired || 'PRESS TO RESET'))
                                  : (armed ? (it.subArmed || 'PRESS AGAIN') : (it.subIdle || 'PRESS TO ARM'));
    if (it.neutral) {
      /* A BACKUP, NOT A SECOND SCRAM (#903 design review): idle in the WITHDRAW/INSERT slate with
       * a thin border and no inset glow; ARMED keeps SCRAM's amber (the arm is the same act);
       * fired is slate with an amber border. Red stays SCRAM's alone — two red trip buttons
       * would read as two authorities over one trip (DESIGN_CRITERIA Q4). */
      rec.btn.style.background = armed ? '#5a1408' : '#10161d';
      rec.btn.style.border = (armed ? '2px' : '1.5px') + ' solid ' + (fired || armed ? '#ffb400' : '#2f3f4b');
      rec.btn.style.color = armed ? '#ffd166' : (fired ? '#ffb400' : '#cbd7e0');
      rec.btn.style.borderRadius = '4px';
      rec.btn.style.boxShadow = 'none';
    } else {
      rec.btn.style.background = fired ? '#3a0e0e' : (armed ? '#5a1408' : '#0a2417');
      rec.btn.style.border = '3px solid ' + (fired ? '#ff5a4d' : (armed ? '#ffb400' : '#3d7a58'));
      rec.btn.style.color = fired ? '#ff7a6a' : (armed ? '#ffd166' : '#5a9575');
    }
    rec.btn.classList.toggle('bd-alarm-hue', fired && !it.neutral);   // SCRAMMED keeps its red under scope dimming (#811)
    /* THE ARMED PULSE HONOURS prefers-reduced-motion, AND IT HAS TO BE DONE HERE (#740).
     * This is an INLINE style, so it beats every stylesheet rule — the `@media
     * (prefers-reduced-motion: reduce)` blocks that stop the board's other animations cannot touch
     * it. It was also invisible to the #740 audit twice over: a CSS-only grep finds no user for the
     * keyframe (so it read as dead code and was briefly deleted), and the class-probe that measured
     * the other ten signals never reached it because nothing sets a class here.
     *
     * The static fallback is a SOLID ring in the armed amber — the same "geometry, not hue"
     * substitution the stylesheets make for the other three signals, and distinct from them by
     * being on the SCRAM control, which is the one button on the board nothing else looks like. */
    var reduceMotion = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
    rec.btn.style.animation = (armed && !reduceMotion) ? 'bdScramPulse 0.8s ease-in-out infinite' : 'none';
    rec.btn.style.boxShadow = (armed && reduceMotion) ? '0 0 0 4px rgba(255, 180, 0, 0.85)' : (it.neutral ? 'none' : '');
    // A blocked reset is dimmed rather than hidden — the operator can still press it and
    // get the full reason in the scanner bar, which is how they learn what to wait for.
    rec.subEl.style.opacity = (note && !note.ready) ? '0.6' : '0.85';
    fitScram(rec, it);
  }
  /* THE CAPTIONS FIT THE BUTTON IN EVERY STATE (owner's TMI-2 playtest 2026-12-15: "the new smaller scram button has
   * the text spill over it when scrammed"). #903 cut SCRAM to 116 px for ROD MG beside it; SCRAMMED at 20 px with
   * 0.14em tracking is wider than the 106 px inside border and padding (MEASURED 2026-12-15: 0.9 px over each edge
   * on the default fonts, 13.1 px on Verdana), and the longer reset notes (TRIP SIGNAL STANDING) can be too. Each caption steps down from its own size to the width it has, on whatever font the
   * machine draws (the tracking is in em, so it shrinks with it). Off-screen (no width yet) it waits: the render loop
   * re-fits once the board is shown (`rec.fitDue`). */
  function fitScram(rec, it) {
    var avail = rec.btn.clientWidth - 8;   // 2 px padding a side, 2 px clear of the border a side
    rec.fitDue = !(avail > 0);
    if (rec.fitDue) return;
    rec.fitting = true;
    [[rec.labelEl, it.fontSize || 20], [rec.subEl, 9]].forEach(function (pr) {
      var el = pr[0], base = pr[1];
      el.style.fontSize = base + 'px';
      var w = el.offsetWidth;
      if (w > avail) el.style.fontSize = Math.max(6, Math.floor(base * avail / w * 10) / 10) + 'px';
    });
    rec.fitting = false;
  }

  function buildNumber(it) {
    var el = tileBase(it, 'nohgt');
    var labEl = null;
    if (it.label) {
      var lab = h('div', null, it.label);
      // letter-spacing 0.06em, not 0.14em: at fontSize 14 the wide tracking alone put the
      // DUMP SETPOINT hint "29-1350 psi" ~7 px past its authored box (#235 finding 5)
      lab.style.cssText = 'color:#6b8598;font-family:' + MONO + ';font-size:' + (it.labelSize || it.fontSize || 10) + 'px;letter-spacing:0.06em;margin-bottom:3px;white-space:nowrap';
      /* #825: a box may author its caption brighter/larger (the BORON range, which the owner could not see at 7 px in #6b8598) */
      if (it.labelColor) lab.style.color = it.labelColor;
      if (it.labelWeight) lab.style.fontWeight = it.labelWeight;
      if (it.labelAt) {   // the range line stands clear of the box, so the tile's corner IS the box's corner
        var la = it.labelAt;
        lab.className = la[2] === 'cap' ? 'bd-num-cap' : 'bd-num-hint';
        /* one property at a time: an authored size, colour or weight stays (the owner could not read "0-2500 ppm" smaller,
         * 2026-11-03); what the item does not author comes from the class. A cap takes the captions' own size. */
        lab.style.position = 'absolute'; lab.style.top = la[1] + 'px';
        if (la[2] === 'r') lab.style.right = '0'; else lab.style.left = la[0] + 'px';
        lab.style.lineHeight = '1.15'; lab.style.marginBottom = '0';
        if (!it.labelColor) lab.style.color = '';
        if (la[2] === 'cap') { lab.style.fontSize = ''; lab.style.lineHeight = ''; }
      }
      el.appendChild(lab);
      labEl = lab;
    }
    var d0 = driver();
    var digits = it.digits == null ? 0 : it.digits;
    if (d0 && d0.numberDigits) { var dgo = d0.numberDigits(it); if (dgo != null) digits = dgo; }
    var editable = it.editable !== false;
    var input = h('input', { type: 'text', inputMode: 'decimal' });
    input.style.color = it.color || '#4fe3ff';
    input.style.fontSize = (it.fontSize || 10) + 'px';
    if (!editable) { input.readOnly = true; input.style.cursor = 'default'; }
    input.value = (it.value == null ? 0 : it.value).toFixed(digits);
    var rec = { input: input, item: it, editing: false, digits: digits, labelEl: labEl, tileEl: el };
    numberEls[it.id] = rec;
    // The ▲▼ step is read PER PRESS, not captured here: the display-unit layer (#238) can
    // change it under a mounted board when the operator switches units, and a captured step
    // would go on nudging 1 psi through a box now reading MPa.
    function stepSize() {
      var d = driver();
      var so = (d && d.stepFor) ? d.stepFor(it) : null;
      return so != null ? so : (it.step == null ? 1 : it.step);
    }

    /* WHAT WAS TYPED, as a number or not at all (gauntlet, 1.12.0-rc6): parseFloat read "2,200" as 2 and "22 35" as 22, and the clamp below sent the box's lowest setting, 1700 psi.
     * A comma between thousands is taken where the box shows no decimals (in MPa 15,410 may mean 15.41), and the box's own unit behind the number; anything else is refused, the old
     * number comes back, the box flashes and says why (`refuse`): the reason is what `why` holds after a call that gave no number */
    var why = null;
    function unitWord(u) { return String(u).toLowerCase().replace('\u00b3', '3').replace(/^(?:\u00b0|deg(?:rees)?)\s*/, '').replace(/^percent$/, '%').replace(/^mwe/, 'mw').replace(/\s+/g, ''); }
    function ownUnit() { var d = driver(); return String((d && d.numberUnit && d.numberUnit(it)) || it.unit || '%'); }
    function refuse(q) {   // one way out for every number a box does not take as typed
      var d = driver(), el = rec.frameEl || input; q.unit = ownUnit(); q.digits = rec.digits; if (!q.b) q.b = d && d.boundsFor && d.boundsFor(it);
      if (d && d.refuseNumber) d.refuseNumber(it, el, q); else if (d && d.cueNumberRefusal) d.cueNumberRefusal(it, el, q.b);
    }
    function typed(t) {
      var d = driver(), own = unitWord(ownUnit()), raw = String(t == null ? '' : t).trim(); t = raw.replace(/\u2212/g, '-'); why = { k: 'text', raw: raw };
      var m = /^(.*?\d[.,]?)\s*([^\d\s.,+-].*)$/.exec(t), u = m && unitWord(m[2]);
      if (m) { if ((u !== own && !(own === 'psi' && (u === 'psig' || u === 'psia')))) { if (/^(?:psi[ag]?|[mk]pa|bar|[fc]|gpm|m3\/h|%|mw(?:\/min)?|ppm|inhg)$/.test(u)) why = { k: 'unit', got: m[2] }; return NaN; } t = m[1]; }
      if (!rec.digits && /^[-+]?\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');
      if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
      var n = parseFloat(t), b = (n < 0 || Object.is(n, -0)) && d && d.boundsFor && d.boundsFor(it); if (b && b[0] >= 0) why = { k: 'minus' };
      return b && b[0] >= 0 ? NaN : n;   // a minus sign where the box takes none is a slip, not a wish for its lowest setting: "-2200" sent 1700 psi (gauntlet, 1.12.0-rc7)
    }
    function commit(v, byHand) {   // byHand: a typed number, not an arrow's step
      var d = driver();
      if (isNaN(v)) {                                    // empty / non-numeric: revert, don't command
        rec.editing = false;
        if (rec.preEdit != null) input.value = rec.preEdit;
        return;
      }
      // Clamp to the control's valid range and auto-correct an out-of-bounds entry to the
      // nearest acceptable value (both min and max). Bounds come from the plant driver.
      var b = d && d.boundsFor && d.boundsFor(it);
      var refused = false;
      /* A TYPED NUMBER OUTSIDE THE RANGE IS REFUSED: the old number stays, and the box says the range. 2235 (psi) under Heaters became 100 % and took them out of AUTO (playtest, 2026-12-28); 15.4 (MPa) or a "22" left with Tab in
       * SET PZR PRESSURE became 1700 psi, opened the relief valve and tripped the reactor in 54 s (gauntlet, 2026-12-29). The driver names the boxes where the nearest limit is harmless (`nearestLimit`).
       * Typed numbers only: an arrow at 100 stops there (the old number was a stale one then, and a held arrow ran round from it; critic, 2026-12-28) */
      if (byHand && b && (v < b[0] || v > b[1]) && !(d.nearestLimit && d.nearestLimit(it))) { rec.editing = false; input.value = rec.preEdit != null ? rec.preEdit : input.value; refuse({ k: 'over', b: b }); return; }
      if (b) { if (v < b[0]) { v = b[0]; refused = true; } else if (v > b[1]) { v = b[1]; refused = true; } }
      rec.editing = false;
      input.value = v.toFixed(rec.digits);
      /* A CLAMP IS A REFUSAL AND IT HAS TO SAY SO *(OWNER, 2026-09-14, #755 item 11: "since i cant
       * set the SET PZR PRESSURE box to below 1700, why dont we not allow this number to go belopw
       * 1700 psi.")*. The box ALREADY would not go below 1700 — measured 2026-09-15 in headless
       * chromium on `shell.html?engine=pwr2`: boundsFor reads the running plant's published
       * `pressure_setpoint_range_mpa` and returns [1700, 2500] psi, so a typed 1000 became 1700 and
       * a typed 2800 became 2500. It did it in SILENCE, with no class, no cue and no caption, which
       * is why the owner read it as the sim ignoring him rather than the box refusing him.
       *
       * THE IDIOM IS THE REFUSED ROD PRESS (#752) — same flasher, same REFUSE_MS, same
       * restart-the-finite-animation trick; see `flashRefused` in pwr_board_wiring.js. Two
       * differences from that cue, both deliberate: it fires on an OBSERVED refusal (the clamp
       * happened right here) rather than an inference off plant state, and the corrected number is
       * already written into the box, so the flash names the answer instead of only the no.
       *
       * IT NEVER SUPPRESSES THE COMMAND, exactly as the rod cue does not. The clamped value goes
       * down as before; the cue is decoration on a command path that must keep working whatever
       * the driver does with it — hence the `d.cueNumberRefusal` guard rather than a direct call.
       *
       * THE FRAME, NOT THE INPUT: the frame carries the box's border, so an outline on it reads as
       * the whole control answering. `rec.frameEl` is set in buildNumber below. */
      if (refused) refuse(byHand ? { k: 'limit', b: b, set: v } : { k: 'arrow', b: b });   // an arrow at the end of the range only flashes: held, it would repeat the sentence
      /* THE ENTRY MUST SURVIVE UNTIL THE PLANT ANSWERS (#605, the other half of the owner's
       * "I couldn't type into the PZR pressure set point box"). Measured: type 2235, press
       * Enter, and the box reads 363 again — the OLD setpoint. The command descends fine, but
       * `rec.editing` has just gone false and the very next render reads `numberFor` off the
       * snapshot that is still in hand, which of course still carries the old value. While the
       * sim is RUNNING the next broadcast covers it up within a broadcast period; PAUSED — a
       * player stopped to read a checklist step, which is exactly when a setpoint gets
       * retyped — nothing ever covers it and the box has visibly refused the entry.
       *
       * SO PIN THE ENTRY UNTIL THE PLANT SAYS SOMETHING NEW. `pendingPrev` is what the box was
       * reading back BEFORE the command; while the snapshot keeps repeating that number the
       * plant has not answered yet and the operator's demand stands. The moment it reports
       * anything else — the accepted value OR an engine clamp — the pin clears and the box
       * follows the plant again, which is the honest half: the operator sees what the plant
       * did with the demand, not what they asked for.
       *
       * Snapshot IDENTITY cannot do this job (tried, 2026-09-02): the command path reassembles
       * a fresh snapshot object on the way back, so `s !== pinnedSnapshot` on the very first
       * render and the pin never survives its own commit.
       *
       * BOUNDED, because a REFUSED command reports the old value for ever and an unbounded pin
       * would show a demand the plant never took — the dark-wire shape. `PENDING_MAX_FRAMES`
       * broadcasts (~2 s at 1x) and the box snaps back to the truth. */
      rec.pendingVal = v;
      rec.pendingPrev = (d && d.numberFor) ? d.numberFor(it, lastSnap) : null;
      rec.pendingAge = 0;
      if (byHand && !refused && d && d.numberTaken) d.numberTaken(it);   // before the command: that may have something to say of its own
      if (d && d.onNumber) d.onNumber(it, v);
    }
    input.addEventListener('focus', function () { rec.editing = true; rec.preEdit = input.value; });   // the whole number is selected: numberBoxes(), end of this file
    /* ENTER-ONLY BOXES (OWNER, 2026-12-14, row 3, on "type the amount, and it starts": "This might
     * be an issue if some miss types or stops two digits into a three digit number"). A box the
     * driver names in `commitOnEnterOnly` commits on Enter alone; leaving it any other way (a click
     * elsewhere, Tab) reverts the half-typed entry, so "92" on the way to "920" never doses. */
    var enterCommit = false, putBack = false;
    input.addEventListener('blur', function () {
      var d = driver();
      var viaEnter = enterCommit, esc = putBack; enterCommit = putBack = false;
      if (esc) { commit(NaN); return; }
      if (!viaEnter && d && d.commitOnEnterOnly && d.commitOnEnterOnly(it)) { if (rec.preEdit != null && input.value.trim() && input.value !== rec.preEdit) refuse({ k: 'enter' }); commit(NaN); return; }
      /* a box entered and left untouched is no order: under Heaters it sent the number shown and took them out of AUTO (playtest, 2026-12-28). Enter and Set still send it */
      if (!viaEnter && rec.preEdit != null && input.value === rec.preEdit) { rec.editing = false; return; }
      var n = typed(input.value); if (isNaN(n) && input.value.trim()) refuse(why);
      commit(n, true);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { enterCommit = true; input.blur(); }
      /* ESCAPE PUTS THE OLD NUMBER BACK and leaves the box. It stops here: the page's own Escape closes windows. Before, the half-typed number stayed and was sent on leaving (2026-12-27) */
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); putBack = true; input.blur(); }
    });

    /* ▲/▼ ARE PRESS-AND-HOLD *(OWNER, 2026-09-02 playtest: "I should be able to hold the arrow
     * on a number box to quickly scroll through values.")*. A tap is still exactly one step —
     * these boxes are trimmed a psi at a time as often as they are swept — so the hold is a
     * REPEAT on top of the tap, not a replacement for it: the first nudge fires on pointerdown,
     * then after `NUM_HOLD_DELAY_MS` it repeats every `NUM_HOLD_TICK_MS`, and after
     * `NUM_HOLD_COARSE_MS` of continuous hold each repeat is worth `NUM_HOLD_COARSE_MULT`
     * steps. Without that acceleration the Pressure SP's 1-psi step needs a 35-second hold to
     * cross its own 800 psi dial, which is not a fix.
     *
     * `stepSize()` IS RE-READ EVERY REPEAT, for the same reason the tap re-reads it (see the
     * comment above): the display-unit layer can change the step under a mounted board.
     *
     * THE RELEASE IS NOT THE BUTTON'S TO HEAR. A pointer released outside a 20x14 px arrow, a
     * drag the browser promotes to a gesture, and an alt-tab all end the press without the
     * button seeing a pointerup — and each one left behind would be a setInterval driving a
     * setpoint nobody is touching. So the hold ends through `endMomentary`, which buildStage
     * already wires to document pointerup, document pointercancel and window blur for every
     * other held control on this board. One teardown path, not a second one to forget. */
    function makeStepBtn(dir, glyph) {
      function nudge(mult) {
        /* ROW 3 (critic round 1, 2026-12-14): in an Enter-only box a half-typed entry is not a value —
         * ▲/▼ while editing steps from the pre-edit value, so "92" then ▲ never doses 93. */
        var dN = driver(), base = input.value;
        if (rec.editing && rec.preEdit != null && dN && dN.commitOnEnterOnly && dN.commitOnEnterOnly(it)) base = rec.preEdit;
        var n = typed(base); if (isNaN(n) && String(base).trim()) refuse(why); if (isNaN(n)) n = typed(rec.preEdit); if (isNaN(n)) n = parseFloat(base) || 0;   // the arrow steps from the old number where what stands in the box is none
        /* ...and from the old number where the typed one is outside the box's limits: "22" and an arrow sent 1700, the lowest setting (gauntlet, 1.12.0-rc7) */
        var lim = rec.editing && rec.preEdit != null && dN && dN.boundsFor && dN.boundsFor(it); if (lim && (n < lim[0] || n > lim[1]) && !isNaN(typed(rec.preEdit))) { n = typed(rec.preEdit); refuse({ k: 'far', b: lim }); }
        commit(n + dir * stepSize() * (mult || 1));
        /* the box is still being typed in: the stepped number is the old one now, whole and selected. Before, the next tap put the cursor before it (22002236), and a redraw wiped what was typed */
        if (document.activeElement === input) { rec.editing = true; rec.preEdit = input.nbOld = input.nbArrow = input.value; input.select(); }
      }
      function down(e) {
        if (input.disabled || !editable) return;
        if (e && e.preventDefault) e.preventDefault();      /* no text-selection drag off a hold */
        endNumHold();
        nudge(1);
        numHold.delay = setTimeout(function () {
          var t0 = 0;
          numHold.tick = setInterval(function () {
            t0 += NUM_HOLD_TICK_MS;
            nudge(t0 >= (NUM_HOLD_COARSE_MS - NUM_HOLD_DELAY_MS) ? NUM_HOLD_COARSE_MULT : 1);
          }, NUM_HOLD_TICK_MS);
        }, NUM_HOLD_DELAY_MS);
      }
      return h('button', {
        type: 'button',
        onPointerdown: down,
        /* KEYBOARD PATH. Space/Enter on a focused button fires `click` with no pointerdown, so
         * the tap must still live here — but a pointer press has already nudged once and the click
         * that follows it would double the step. `detail` tells them apart with no state to go
         * stale: a pointer-driven click carries the click count (>= 1), a keyboard-activated one
         * carries 0. A `held` boolean was tried first and leaks — a press released off the button
         * fires no click at all, so the flag stays set and swallows the next keyboard activation. */
        onClick: function (e) { if (e && e.detail !== 0) return; if (!input.disabled && editable) nudge(1); }
      }, glyph);
    }
    var stepBox = h('div', { className: 'bd-num-steps' }, makeStepBtn(1, '▲'), makeStepBtn(-1, '▼'));

    /* THE WHOLE BOX IS THE TYPING TARGET, NOT THE DIGITS *(OWNER, 2026-09-02 playtest, BLOCKER:
     * "Step 10 I couldn't type into the PZR pressure set point box to raise the pressure.")*.
     *
     * MEASURED, headless Edge on the Pressure SP tile (`imrsg8b7b9o`, authored 100 px wide):
     * at a 1600x950 viewport the `<input>` renders 42 px of an 85 px frame; at 1366x768 it is
     * 30 px wide and 17 px tall, with a 17 px `psi` unit span and a 13 px arrow column beside
     * it. So HALF of what reads as one text box was dead to a click, and a click on the unit
     * span left `document.activeElement` on BODY — measured. What happens next is the report:
     * the player types "2235", the box does not change, and ui/app.js's global shortcut keys
     * take the digits instead — 2/3/5 are time acceleration, so the plant ends the attempt
     * running at 3600x. Both halves of that were reproduced in one probe.
     *
     * The fix is the affordance, not the shortcut: a pointerdown anywhere in the frame that is
     * not the input and not the ▲/▼ column focuses the input and selects it. preventDefault is
     * what stops the browser moving focus to BODY first. SELECT, because a setpoint box is
     * overtyped, not edited — a caret placed inside "1700" turns a typed "2235" into "17002235",
     * which commit() then clamps to the dial maximum. A click on the input itself is left
     * alone, so placing a caret deliberately still works. */
    var frame = h('div', {
      className: 'bd-num-frame',
      onPointerdown: function (e) {
        if (!editable || input.disabled) return;
        if (e.target === input || (stepBox && stepBox.contains(e.target))) return;
        /* A key put into the box (the phone's Set, ui/phone_view.js) keeps its own press: Safari sends no click after a touch
         * whose pointerdown was cancelled, so Set sent nothing (MEASURED in WebKit 26.5, 2026-12-26). */
        if (e.target.closest('button:enabled')) return;
        e.preventDefault();
        input.focus();
        input.select();
      }
    }, input);
    // The unit span is built when the item declares one, and it is a LIVE text node from
    // #238 on: the render loop rewrites it from driver.numberUnit so a units change reaches
    // the setpoint boxes and not only the readouts.
    if (it.unit) {
      var u = h('span', { className: 'bd-num-unit' }, it.unit);
      u.style.fontSize = (it.unitSize || Math.max(8, Math.round((it.fontSize || 10) * 0.9))) + 'px';
      frame.appendChild(u);
      rec.unitEl = u;
    }
    frame.appendChild(stepBox);
    if (it.boxH) frame.style.height = it.boxH + 'px';
    rec.frameEl = frame;        // the refusal flash goes on the frame — see commit() above
    el.appendChild(frame);
    /* THE WHOLE TILE IS THE TARGET, NOT JUST THE FRAME (#615, owner playtest 2026-09-03: "I'm
     * unable to type into any field (number boxes and the feedback form)").
     *
     * #605 made the FRAME focus the input, which was the right move and did not go far enough:
     * measured at 1366x768, several number tiles are 48x28 around a 48x18 frame, so a 10 px band
     * across the bottom — up to 731 px2, better than a third of the tile — is outside every
     * handler. A click that lands there focuses nothing, leaves `document.activeElement` on BODY,
     * and the digits you type next are read by the GLOBAL keyboard shortcuts: 2/3/5 are time
     * acceleration, which is the "2235 ended at 3600x" the standing trap list records.
     *
     * Same guard as the frame's: a click ON the input keeps its caret, and the step buttons keep
     * their own press-and-hold. Everything else in the tile now means "type in this box". */
    /* A LOCKED BOX SAYS WHY (gauntlet, 1.12.0-rc5: DUMP SETPOINT without AUTO looked live, and 135 typed there took the clock to 600x). On the click, not the press, so a
     * finger that scrolls the phone past it raises nothing. The input is `pointer-events: none` while disabled (pwr_board.css): browsers send no click for a disabled input */
    el.addEventListener('click', function () { var d = driver(); if (editable && input.disabled && d && d.pressLocked) d.pressLocked(it, frame, lastSnap); });
    el.addEventListener('pointerdown', function (e) {
      if (!editable || input.disabled) return;
      if (e.target === input || (stepBox && stepBox.contains(e.target))) return;
      if (frame.contains(e.target)) return;          // the frame's own handler already has it
      e.preventDefault();
      input.focus();
      input.select();
    });
    return el;
  }

  function buildValue(it) {
    var el = tileBase(it, 'nohgt');
    el.className += ' bd-value' + (it.cardRead ? ' bd-read' : '') + (it.anchor === 'c' ? ' bd-mid' : it.anchor === 'l' ? ' bd-lft' : '');
    el.style.width = '';
    el.style.color = it.color || '#4fe3ff';
    el.style.fontSize = (it.fontSize || 22) + 'px';
    if (it.lineHeight) el.style.lineHeight = String(it.lineHeight);   // a tight row, where the space above and below is short
    var valEl = document.createTextNode(it.value == null ? '' : String(it.value));
    var unitEl = h('span', { className: 'bd-unit' }, it.unit || '');
    unitEl.style.fontSize = (it.unitSize || Math.max(8, Math.round((it.fontSize || 22) * 0.68))) + 'px';
    if (it.unitSlot) { unitEl.style.display = 'inline-block'; unitEl.style.minWidth = it.unitSlot + 'px'; }
    el.appendChild(valEl);
    el.appendChild(document.createTextNode(' '));
    el.appendChild(unitEl);
    /* A CAPTION UNDER THE READING (#811, OWNER RULING 2026-09-28 "All as recommended"). The two
     * right-anchored % tags beside the condenser read the steam dump and the ADV and said
     * neither; a layman could not tell which was which. A `readout` puts its label ABOVE and
     * takes a box; this keeps the bare tag and hangs a small muted word under it, right-aligned
     * with the number, so the tag's position and footprint on the schematic barely move. Set by
     * DOC_PATCHES `props`, so a builder re-export cannot drop it. Explicit colour: the driver
     * colours `el`, and the caption must not take the reading's alarm colour. */
    if (it.caption && !(it.captionSide === 't' && ctx && ctx.doc)) {   // the phone names this reading in its own row (ui/phone_view.js)
      var capEl = h('div', { className: 'bd-val-caption' }, it.caption);
      capEl.style.cssText = 'color:' + (it.captionColor || '#6b8598') + ';font-size:' + (it.captionSize || 10) + 'px;font-weight:600;' +
        'letter-spacing:0.1em;line-height:1;' + (it.captionSide === 't' ? 'margin-bottom:1px' : it.captionSide ? 'display:inline-block;margin-left:3px' : 'text-align:right;margin-top:1px');   // beside it, where the art below needs the room; 't' = above it
      if (it.captionSide === 't') el.insertBefore(capEl, el.firstChild); else el.appendChild(capEl);
    }
    valueEls[it.id] = { el: el, valEl: valEl, unitEl: unitEl, item: it };
    return el;
  }

  // A `readout` is a labelled value: the caption and the reading travel as ONE item
  // instead of a `text` tile placed next to a `value` tile. Introduced by the V2
  // diagram for the three indications that sit away from their control card (steam
  // dump %, charging gpm, letdown gpm), where a separately-positioned caption would
  // drift if either tile moved. It registers in valueEls with the same record shape
  // as buildValue, so the driver drives it through VALUES with no special casing —
  // note `el` is the READING line, not the outer tile, so a driver-supplied colour
  // lands on the number and leaves the caption muted.
  function buildReadout(it) {
    var el = tileBase(it, 'nohgt');
    el.className += ' bd-readout' + (it.cardRead ? ' bd-read-r' : '');
    var labelEl = h('div', { className: 'bd-ro-label' }, it.label || '');
    // The caption is derived from the reading size, EXCEPT where an item overrides it.
    // `labelSize` exists for #350 item 27: the CVCS flow captions had to reach the 14 px of
    // the BORON STATUS caption beside them without the reading growing to 21 px to get there.
    labelEl.style.fontSize = (it.labelSize != null ? it.labelSize
      : Math.max(8, Math.round((it.fontSize || 16) * 0.66))) + 'px';

    var readEl = h('div', { className: 'bd-ro-read' });
    readEl.style.color = it.color || '#4fe3ff';
    readEl.style.fontSize = (it.fontSize || 16) + 'px';
    var valEl = document.createTextNode(it.value == null ? '' : String(it.value));
    var unitEl = h('span', { className: 'bd-unit' }, it.unit || '');
    unitEl.style.fontSize = (it.unitSize || Math.max(8, Math.round((it.fontSize || 16) * 0.68))) + 'px';
    readEl.appendChild(valEl);
    readEl.appendChild(document.createTextNode(' '));
    readEl.appendChild(unitEl);

    el.appendChild(labelEl);
    el.appendChild(readEl);
    valueEls[it.id] = { el: readEl, valEl: valEl, unitEl: unitEl, item: it };
    return el;
  }

  function buildComponent(it) {
    var el = tileBase(it);
    el.style.overflow = 'visible';
    var body = h('div', { style: { position: 'absolute', inset: 0, overflow: 'visible' } });
    el.appendChild(body);
    var reg = RD.BoardComps && RD.BoardComps[it.comp];
    // Some pumps have dedicated control buttons/panels elsewhere on the board, so their
    // built-in control box is redundant AND its reserved space shifts the pump art (and
    // its ports) up, bending the connected pipes. The driver names those; render them
    // art-only by overriding showControls to false.
    var d0 = driver();
    if (d0 && d0.suppressBuiltInControls && d0.suppressBuiltInControls(it.id) && it.showControls !== false) {
      var clone = {}; for (var k in it) clone[k] = it[k];
      clone.showControls = false;
      it = clone;
    }
    if (reg && reg.build) {
      var env = {
        h: RD.BoardH.h,
        uid: RD.BoardH.uid,
        StdPipe: window.StdPipe,
        onControl: function (action, value) {
          var d = driver();
          if (d && d.onControl) d.onControl(it, action, value);
        }
      };
      try {
        var inst = reg.build(it, env);
        if (inst && inst.el) body.appendChild(inst.el);
        comps[it.id] = { item: it, inst: inst, bodyEl: body };
      } catch (e) {
        comps[it.id] = { item: it, inst: null, bodyEl: body, error: e };
        if (window.console && console.error) console.error('[pwr_board] build failed for ' + it.comp, e);
      }
    } else {
      // placeholder frame so the board still lays out if a module is missing
      body.appendChild(h('div', {
        style: { position: 'absolute', inset: 0, border: '1px dashed #3a4c58', borderRadius: '6px',
                 color: '#6b8598', fontFamily: MONO, fontSize: '10px', display: 'flex',
                 alignItems: 'center', justifyContent: 'center' }
      }, it.comp || 'component'));
      comps[it.id] = { item: it, inst: null, bodyEl: body, missing: true };
    }
    return el;
  }

  var BUILDERS = {
    box: buildBox, text: buildText, button: buildButton, scram: buildScram,
    number: buildNumber, value: buildValue, readout: buildReadout, component: buildComponent
  };

  // ----------------------------------------------------------------- ports --
  function portXY(it, p) {
    if (it.turned) p = Object.assign({}, p, p.edge === 'top' ? { off: it.width - p.off } : { edge: p.edge === 'left' ? 'right' : 'left' });   // a mirrored tank (ui/board_layout.js)
    if (p.edge === 'left') return { x: it.left, y: it.top + p.off, dir: 'left' };
    if (p.edge === 'right') return { x: it.left + it.width, y: it.top + p.off, dir: 'right' };
    if (p.edge === 'top') return { x: it.left + p.off, y: it.top, dir: 'up' };
    return { x: it.left + p.off, y: it.top + it.height, dir: 'down' };
  }

  function gridNudge(entries, g) {
    function res(c) { var m = ((c % g) + g) % g; if (m > g / 2) m -= g; return m; }
    function mean(a) { var s = 0; a.forEach(function (v) { s += v; }); return s / a.length; }
    return {
      dx: -mean(entries.map(function (e) { return res(e.rawx); })),
      dy: -mean(entries.map(function (e) { return res(e.rawy); }))
    };
  }

  function itemById(id) {
    var items = doc.items || [];
    for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
    return null;
  }

  function scanPorts() {
    var m = stageScale();
    if (!m) return false;
    var g = doc.grid || 20;
    var found = {};
    var byItem = {};
    stage.querySelectorAll('[data-port]').forEach(function (el) {
      var t = el.closest('[data-item]');
      if (!t) return;
      var itemId = t.getAttribute('data-item');
      var r = el.getBoundingClientRect();
      var sx = ((r.left + r.right) / 2 - m.rect.left) / m.scale;
      var sy = ((r.top + r.bottom) / 2 - m.rect.top) / m.scale;
      var ap = nudge[itemId] || { dx: 0, dy: 0 };
      (byItem[itemId] = byItem[itemId] || []).push({
        key: itemId + '/' + el.getAttribute('data-port'),
        el: el,
        rawx: sx - ap.dx, rawy: sy - ap.dy,
        dir: el.getAttribute('data-dir') || 'right',
        size: el.getAttribute('data-size') || 'medium',
        phase: el.getAttribute('data-phase') || null,
        temp: el.getAttribute('data-temp') ? +el.getAttribute('data-temp') : null,
        fluid: el.getAttribute('data-fluid') || 'coldWater',
        out: el.getAttribute('data-out') === '1'
      });
    });
    var nextNudge = {};
    Object.keys(byItem).forEach(function (itemId) {
      var entries = byItem[itemId];
      var it = itemById(itemId);
      var nud = (it && NUDGE_KINDS[it.comp] && it.nudge !== false) ? gridNudge(entries, g) : { dx: 0, dy: 0 };
      if (it && (it.comp === 'Tee' || it.comp === 'Cross') && it.nudge !== false) {   // on the pipes' own whole px: with no flange over the joint, a third of a px is a step in the pipe
        nud.dx += Math.round(entries[0].rawx + nud.dx) - (entries[0].rawx + nud.dx);
        nud.dy += Math.round(entries[0].rawy + nud.dy) - (entries[0].rawy + nud.dy);
      }
      nextNudge[itemId] = nud;
      var rec = comps[itemId];
      if (rec && rec.bodyEl) {
        rec.bodyEl.style.transform = (Math.abs(nud.dx) < 0.05 && Math.abs(nud.dy) < 0.05)
          ? 'none' : 'translate(' + nud.dx.toFixed(2) + 'px,' + nud.dy.toFixed(2) + 'px)';
      }
      entries.forEach(function (e) {
        var bx = Math.round(e.rawx + nud.dx), by = Math.round(e.rawy + nud.dy);
        found[e.key] = { x: bx, y: by, dir: e.dir, size: e.size, phase: e.phase, temp: e.temp, fluid: e.fluid, out: e.out, el: e.el };
      });
    });
    nudge = nextNudge;
    (doc.items || []).forEach(function (it) {
      (it.ports || []).forEach(function (p) {
        var q = portXY(it, p);
        found[it.id + '/~' + p.id] = {
          x: q.x, y: q.y, dir: q.dir, size: p.size || 'medium',
          phase: p.phase || 'water', temp: p.temp == null ? 60 : p.temp,
          fluid: 'coolWater', out: !!p.out, el: null, user: true
        };
      });
    });
    var changed = JSON.stringify(strip(found)) !== JSON.stringify(strip(ports));
    ports = found;
    return changed;

    function strip(o) {
      var r = {};
      Object.keys(o).forEach(function (k) {
        var p = o[k];
        r[k] = [p.x, p.y, p.dir, p.size, p.out];
      });
      return r;
    }
  }

  // ----------------------------------------------------------------- pipes --
  function endPt(e) {
    if (typeof e === 'string') { var p = ports[e]; return p ? { x: p.x, y: p.y, port: p, key: e } : null; }
    return (e && typeof e === 'object') ? { x: e.x, y: e.y, junction: !e.cut } : null;   // cut: a square end, where the phone's feed line passes behind another pipe
  }

  function portActive(key) {
    var p = ports[key];
    if (!p) return true;
    if (!p.el) return true;
    return p.el.getAttribute('data-active') !== '0';
  }

  /* WHERE A JOINT IS BOLTED (owner, 2026-12-26: "use flanges only when appropriate"). Everything else is welded and drawn as one piece with its pipe. Relief and safety
   * valves and their tank: WTSM 3.2 (ML11223A213): "All joints and connections are welded, except for the piping associated with the pressurizer relief and code safety
   * valves, where flanged joints are used", "A flanged nozzle is provided"; charging and injection pumps: Ginna UFSAR 9.3.4.4.3 and 6.3.2.2.8.1; the condensate, feed and
   * auxiliary feed pumps and the cooling water (expansion joints, UFSAR 10.4.3) by the same practice, not by a source of their own. */
  function bolted(it, port) {
    if (it.comp === 'Pump') return it.psize !== 'large';
    if (it.comp === 'Condenser') return /^cw-/.test(port);
    return it.comp === 'Cooling Tower' || it.comp === 'PORV' || it.comp === 'Relief Tank' || it.comp === 'Atmospheric Dump';   // the auxiliary feed pump draws its own (comp_plant_machines.js)
  }

  function buildPipes() {
    if (!window.StdPipe) return;
    RD.BoardH.clear(underSvg);
    pipeFlow = [];
    pipeParts = [];
    function endItem(e) { return typeof e === 'string' ? e.split('/')[0] : null; }
    var K = window.StdPipe.createKit(RD.BoardH.h);
    Object.keys(ports).forEach(function (key) {
      var p = ports[key], pit = itemById(endItem(key));
      if (!pit || !bolted(pit, key.split('/')[1])) return;
      var fAng = (p.dir === 'up' || p.dir === 'down') ? 90 : 0;
      var fl = K.flange({ x: p.x, y: p.y, angle: fAng, d: STD_SIZES[p.size] || 8 });
      underSvg.appendChild(fl);
      pipeParts.push({ a: endItem(key), b: null, els: [fl] });
    });
    (doc.pipes || []).forEach(function (p) {
      var a = endPt(p.from), b = endPt(p.to);
      if (!a || !b) return;
      var pts = [[a.x, a.y]].concat(p.waypoints || []).concat([[b.x, b.y]]);
      var ap = a.port, bp = b.port;
      var flowDir = 1;
      if (ap && ap.out === true) flowDir = 1;
      else if (bp && bp.out === true) flowDir = -1;
      else if (ap && ap.out === false) flowDir = -1;
      if (p.flowDir === 'fwd') flowDir = 1;
      else if (p.flowDir === 'rev') flowDir = -1;
      var size = p.size || (ap && ap.size) || 'medium';
      var d = STD_SIZES[size] || 8;
      var fluidArg = p.phase ? { phase: p.phase, temp: p.temp } : p.fluid;
      // The authored `speed` was dropped here entirely before #231, which is half of why
      // fittings and pipes disagreed. Canvas pipes are already in world coordinates, so
      // they need no phaseX/phaseY — StdPipe anchors their dash grid directly.
      pts = K.bend(pts, d);
      var el = K.pipe({ points: pts, d: d, fluid: fluidArg, dir: flowDir, speed: p.speed });
      if (p.id) el.setAttribute('data-pipe', p.id);
      underSvg.appendChild(el);
      var part = { a: endItem(p.from), b: endItem(p.to), els: [el] };
      if (a.junction) { var ja = K.junction({ x: a.x, y: a.y, d: d, fluid: fluidArg }); underSvg.appendChild(ja); part.els.push(ja); }
      if (b.junction) { var jb = K.junction({ x: b.x, y: b.y, d: d, fluid: fluidArg }); underSvg.appendChild(jb); part.els.push(jb); }
      pipeParts.push(part);
      var flowEl = el.childNodes[2] && el.childNodes[2].getAttribute('stroke-dasharray') ? el.childNodes[2] : null;
      var rec = {
        id: p.id || null, pts: pts, d: d,
        fromKey: typeof p.from === 'string' ? p.from : null,
        toKey: typeof p.to === 'string' ? p.to : null,
        boreEl: el.childNodes[1] || null,   // stacked strokes: case, bore, flow (StdPipe.pipe)
        flowEl: flowEl,
        phase: p.phase || null, temp: p.temp,   // authored; only a pipe that has a phase is repainted live
        joins: []
      };
      if (rec.boreEl) rec.bore = rec.boreEl.getAttribute('stroke');
      if (flowEl) rec.flow = flowEl.getAttribute('stroke');
      pipeFlow.push(rec);
    });
    carryMarks();
    pipeFlow.forEach(function (rec) { joinFittings(rec, rec.pts); });
    updatePipes(lastSnap);
    if (focus && focus.dim) focusApplyPipes();   // a rescan rebuilds the pipes under a standing scope
  }

  /* MARKS THAT GO THROUGH A TEE OR A VALVE GO ON IN STEP. Straight pipes on one line share the board's own grid; a pipe with a bend does not, and its marks
   * jumped where it met the next one. The bent one is moved along until its marks meet the other's. */
  function carryMarks() {
    var ends = {};
    pipeFlow.forEach(function (rec) { if (rec.flowEl) [rec.fromKey, rec.toKey].forEach(function (k, i) { if (k) (ends[k.split('/')[0]] = ends[k.split('/')[0]] || []).push({ rec: rec, end: i, p: ports[k], leg: k.split('/')[1] }); }); });
    function out(e) {   // how far out from its joint a mark stands, along the pipe
      var j = pipeEnd(e.rec.flowEl, e.rec.pts, e.end), h = (e.rec.d < 10 ? 20 : 14) + (j.drawn < 0 ? -100 : 100) * j.w;
      return { u: j.atEnd ? j.len - h : h, up: j.atEnd ? -1 : 1, drawn: j.drawn };
    }
    var left = Object.keys(ends), moved = {}, pass;
    for (pass = 0; pass < 3; pass++) left.forEach(function (id) {
      var L = ends[id];
      L.forEach(function (a, i) { L.slice(i + 1).forEach(function (b) {
        /* a passage with bends inside the machine (letdown in the regenerative heat exchanger: both nozzles point up): the machine says how long it is */
        var I = comps[id] && comps[id].inst, way = I && I.through && I.through[a.leg] && I.through[a.leg][0] === b.leg ? I.through[a.leg][1] : 0;
        var ux = Math.abs(a.p.y - b.p.y) < 0.6, uy = Math.abs(a.p.x - b.p.x) < 0.6;
        if (a.rec === b.rec || !way && (ux === uy || !/^(left|right)$/.test(a.p.dir) === ux || !/^(left|right)$/.test(b.p.dir) === ux || a.p.dir === b.p.dir)) return;
        var m = b.rec.pts.length > 2 && !moved[b.rec.id] ? b : a, o = m === b ? a : b, x = out(m), y = out(o), P = way || x.up !== y.up && !(RD.BoardChoice && RD.BoardChoice.classic) ? 100 : 50, off = (((-(y.u + (way || Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y))) - x.u) % P) + P) % P;   // the bubbles' pattern repeats every 100, where both are drawn the same way
        if (off < 0.05 || off > P - 0.05 || moved[m.rec.id]) return;
        moved[m.rec.id] = true;
        var el = m.rec.flowEl, turn = off * x.up * (x.drawn < 0 ? -1 : 1);
        ['w', 't'].forEach(function (k) { var at = parseFloat(el.getAttribute('data-dash-' + k)) || 0; el.setAttribute('data-dash-' + k, (((at + turn / (k === 'w' ? 100 : 25)) % 1 + 1) % 1).toFixed(6)); });
      }); });
    });
  }

  // A fitting draws each leg from the pipe at that leg (comp_tee.js): tell it which end of the pipe it has.
  // pipeEnd(flowEl, pts, end): how the pipe is drawn, for whatever it joins at that end (the simplified board uses it too).
  function pipeEnd(flowEl, pts, end) {
    var t = parseFloat(flowEl.getAttribute('data-dash-t')) || 0;
    var drawn = parseFloat(flowEl.getAttribute('data-dash-dir')) < 0 ? -1 : 1;
    var len = 0, i;
    for (i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    // StdPipe draws some runs from their other end (dashPhase): the drawn line's own first point says which
    var q = (flowEl.getAttribute('points') || '').trim().split(/\s+/)[0].split(','), z = pts[pts.length - 1];
    var back = Math.hypot(q[0] - z[0], q[1] - z[1]) < Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]);
    return { t: t, side: parseFloat(flowEl.getAttribute('data-dash-side')) || 0, w: parseFloat(flowEl.getAttribute('data-dash-w')) || 0, drawn: drawn, len: len, atEnd: (end === 1) !== back, offset: parseFloat(flowEl.getAttribute('stroke-dashoffset')) };
  }
  function joinFittings(rec, pts) {
    if (!rec.flowEl) return;
    [rec.fromKey, rec.toKey].forEach(function (key, end) {
      var id = key && key.split('/')[0], inst = id && comps[id] && comps[id].inst;
      if (!inst || !inst.joinPipe) return;
      if (inst.joinPipe(key.split('/')[1], pipeEnd(rec.flowEl, pts, end)) === false) return;   // a port it draws itself
      rec.joins.push({ inst: inst, id: id, leg: key.split('/')[1] });
      if (inst.hidesPipe && inst.hidesPipe(key.split('/')[1])) rec.boreEl.parentNode.style.visibility = 'hidden';   // a leg like any other, but the machine is drawn where it would stand
    });
  }

  /* Every pipe's live state, and the fittings that share it. Written to the page only when something it
   * draws has changed: these two loops rewrote ~240 unchanged attributes a broadcast.
   *
   * COLOUR: driver.pipeTemp(id, s) -> degC -> the StdPipe ramp. The PHASE can be live too (#350 item 6):
   * a pipe whose driver reports one takes it over the authored `p.phase`. A repaint waits for half a
   * degree, so instrument noise does not redraw a standing plant ten times a second.
   *
   * MOTION: stop/start with animation-PLAY-STATE, StdPipe's per-line hold flag (and what pipeFlowState()
   * reads back). The driver's `pipeFlow` entry is that line's OWN measured flow, so it REPLACES the port
   * gate rather than joining it: with the RCPs stopped the pump art pulls its ports down while `rcs_flow`
   * still measures 4.5 % through those same pipes (#350 items 9, 14, 18). */
  var PIPE_TEMP_STEP_C = 0.5;
  function updatePipes(s) {
    var d = driver();
    var S = window.StdPipe;
    pipeFlow.forEach(function (rec) {
      var lf = (d && d.pipeFlow && s && rec.id) ? d.pipeFlow(rec.id, s) : null;
      if (rec.id && rec.phase) {
        var tc = s && d && d.pipeTemp ? d.pipeTemp(rec.id, s) : null, ph = (lf && lf.phase) || rec.phase;
        if (tc == null || isNaN(tc)) tc = rec.temp == null ? 60 : rec.temp;   // no live temperature: as authored
        // steam by volume, to the whole per cent, and how far it has settled (std_pipe dress)
        rec.v = ph === 'water' && lf && lf.v > 0 ? Math.round(lf.v * 100) / 100 : 0;
        rec.strat = rec.v > 0 ? Math.round((lf.strat || 0) * 20) / 20 : 0;
        if (ph !== rec.drawnPhase || rec.v !== rec.drawnV || !(Math.abs(tc - rec.drawnTemp) < PIPE_TEMP_STEP_C)) {
          rec.drawnPhase = ph; rec.drawnTemp = tc; rec.drawnV = rec.v;
          var c = S.fluidAt(ph, tc, rec.v);
          if (c.bore !== rec.bore && rec.boreEl) rec.boreEl.setAttribute('stroke', c.bore);
          if (c.flow !== rec.flow && rec.flowEl) rec.flowEl.setAttribute('stroke', c.flow);
          rec.bore = c.bore; rec.flow = c.flow;
        }
      }
      if (!rec.flowEl) return;
      var active = lf ? !!lf.active : (!rec.fromKey || portActive(rec.fromKey)) && (!rec.toKey || portActive(rec.toKey));
      if (lf && lf.speed > 0 && (lf.speed !== rec.speed || lf.dir !== rec.dir)) {
        rec.speed = lf.speed; rec.dir = lf.dir;
        window.StdPipe.setFlowSpeed(rec.flowEl, lf.speed, lf.dir < 0, lf.sys);
      }
      if (lf && lf.sys) S.flowRate(lf.sys, lf.active ? lf.speed : 0);
      if (active !== rec.active) {
        rec.active = active;
        rec.flowEl.style.animationPlayState = active ? 'running' : 'paused';
      }
      var key = [rec.bore, rec.flow, active, rec.speed, rec.dir, rec.drawnPhase, rec.v, rec.strat].join('|');
      if (key !== rec.joinKey) {
        rec.joinKey = key;
        if (rec.drawnPhase) S.dress(rec.flowEl, { phase: rec.drawnPhase, temp: rec.drawnTemp, v: rec.v, strat: rec.strat, moving: active });
        rec.joins.forEach(function (j) {
          j.inst.paintLeg(j.leg, { bore: rec.bore, flow: rec.flow, moving: active, speed: rec.speed || 0,
            rev: rec.dir < 0, sys: lf ? lf.sys : '', still: 0.25, phase: rec.drawnPhase, temp: rec.drawnTemp, v: rec.v, strat: rec.strat });
        });
      }
    });
  }


  // ------------------------------------------------------ highlight halo --
  /* THE HALO IS DRAWN ON THE ART, NOT ON THE TILE BOX (#684).
   *
   * A step highlight, an Instructor beat highlight and the #444 highlight bus all end at
   * `revealControl(label)` -> an element -> `classList.add('<glow>')`, and the glow is a
   * box-shadow around that element's border box. That element used to be the TILE, whose
   * box is the item's AUTHORED rect. For most items the art fills the rect and the ring
   * lands on the art. For twenty of them it does not:
   *
   *   MEASURED 2026-09-10 on eb855cd9 (inbox/684/halo_measurement_2026-09-10.txt), 202
   *   tiles: 20 have art overflowing the tile box by more than 2 px. The worst FRACTIONAL
   *   miss is the PORV — the ring covers 45 % of the art's width, which is the one the
   *   owner reported. The worst ABSOLUTE miss is the PRESSURIZER, which is NOT rotated at
   *   all: 298 px of art in a 218 px tile, 80 px of vessel hanging below the ring. Also
   *   the turbine-generator, the condenser, three vertical valves, three tees and two
   *   horizontal valves.
   *
   * So this is NOT the rotation defect the issue was filed as. A `rot`-aware special case
   * would fix exactly one item (the PORV is the only item on the board that declares a
   * rotation) and leave the pressurizer to come back as the next playtest report. The fix
   * has to be art-box aware, which is what this is.
   *
   * HOW: each tile gets, lazily, one `.bd-halo` child inset by NEGATIVE offsets equal to
   * how far the art overhangs, and `revealControl` returns THAT. Nothing else changes —
   * shell.css keeps the single copy of every glow colour and keyframe, and the callers
   * still just add a class to whatever they were handed.
   *
   * WHAT COUNTS AS VISIBLE ART: an element inside the tile that actually puts ink on the
   * board — it is laid out, it is not hidden, nothing between it and the tile is
   * transparent, and it has a visible fill or a visible stroke (SVG) / a background,
   * a border or text of its own (HTML). A plain union of every descendant rect is WRONG
   * and the measurement said so: on the PORV it agrees on width (63.5 px vs the 63 px hand
   * measurement) but not height (61.3 px vs 37 px), because it catches the r=46 transparent
   * click circle, the opacity-0 hover ring and the display:none vent plume. Sizing the ring
   * off those would over-size it on the PORV's short axis — a different wrong halo.
   *
   * NEVER SMALLER THAN THE TILE. The halo box is the UNION of the tile box and the art box,
   * so no item's ring can shrink from what shipped; the box only ever grows to cover art
   * that was hanging outside it.
   *
   * MEASURED ONCE PER MOUNT, at the same settle point the ports are re-scanned (fonts and
   * flange scale have stopped moving by then), and cached. Deliberately not live: the PORV
   * grows a vent plume when it discharges and the TMI-2 leg highlights the PORV while it is
   * stuck open, so a live box would make the ring jump every time the valve lifted. The
   * insets are stored in CANVAS px, so they survive every stage rescale without re-measuring.
   *
   * COST: one pass at mount. getComputedStyle is asked ONLY of descendants whose rect
   * already sticks out of the tile — a few dozen elements, not the ~6,000 the board has.
   */
  var haloBox = {};        // itemId -> {l,t,r,b}: canvas px the art overhangs the tile by
  var haloEls = {};        // itemId -> the .bd-halo child that carries the glow class
  var halosMeasured = false;
  var HALO_EPS = 0.5;      // client px; sub-pixel rounding is not overflow

  // Is this paint value ink? `none`, `transparent` and a zero alpha are not; a
  // gradient/pattern url() is.
  function visiblePaint(v) {
    if (!v) return false;
    v = String(v);
    if (v === 'none' || v === 'transparent') return false;
    if (v.indexOf('url(') === 0) return true;
    var m = v.match(/rgba?\(([^)]+)\)/);
    if (m) {
      var p = m[1].split(/[,\/]/);
      if (p.length >= 4 && parseFloat(p[3]) <= 0.02) return false;
    }
    return true;
  }

  // Does `el` actually put ink on the board right now? Only asked of elements that already
  // stick out of their tile.
  function paintsInk(el, tileEl) {
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return false; }
    if (!cs) return false;
    // `opacity` does not inherit, so a transparent GROUP has to be walked for explicitly.
    var n = el;
    while (n && n.nodeType === 1) {
      var ncs = (n === el) ? cs : window.getComputedStyle(n);
      if (!ncs) return false;
      if (ncs.display === 'none' || ncs.visibility === 'hidden' || ncs.visibility === 'collapse') return false;
      if (parseFloat(ncs.opacity) <= 0.02) return false;
      if (n === tileEl) break;
      n = n.parentNode;
    }
    if (el.namespaceURI === RD.BoardH.svgNS) {
      if (visiblePaint(cs.fill)) return true;
      return visiblePaint(cs.stroke) && parseFloat(cs.strokeWidth || 0) > 0;
    }
    if (visiblePaint(cs.backgroundColor)) return true;
    var bw = ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'];
    for (var i = 0; i < bw.length; i++) if (parseFloat(cs[bw[i]] || 0) > 0) return true;
    for (var c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 && /\S/.test(c.nodeValue)) return true;
    }
    return false;
  }

  // One pass over every tile: how far does its visible art hang outside its box?
  function measureHalos() {
    var ss = stage && stageScale();
    if (!ss || !ss.scale) return false;
    var sc = ss.scale;
    haloBox = {};
    var drvD = driver(), drvHaloWith = (drvD && drvD.haloWith && drvD.haloWith()) || {};
    Object.keys(tiles).forEach(function (id) {
      var el = tiles[id];
      if (!el || !el.getBoundingClientRect) return;
      var tr = el.getBoundingClientRect();
      if (!tr.width || !tr.height) return;      // auto-sized text/value tiles before paint
      var sc = !stage.contains(el) && el.offsetWidth ? tr.width / el.offsetWidth : ss.scale;   // a tile in the control panel is drawn at its own size
      var l = 0, t = 0, r = 0, b = 0;
      var kids = el.querySelectorAll('*');
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        /* CHROME THE BOARD DELIBERATELY HANGS OUTSIDE A CONTROL IS NOT THAT CONTROL'S ART
         * (#727; owner #724 item 12, verbatim: "the glow around TRIP BLOCKS is not correctly
         * around the button").
         *
         * `.bd-halo` was skipped from the start for the obvious reason — the ring cannot size
         * itself off itself. `.bd-badge` is the same category and was not: it is the count
         * badge, `position:absolute; top:-6px; right:-6px`, pinned OUTSIDE the button on
         * purpose, and it paints ink, so #684's union pulled the ring out to cover it.
         *
         * MEASURED on TRIP BLOCKS with two trips blocked (inbox/724/probe_halo.js, 1500x950):
         * button 116.36,302.98 64.62x24.23 · halo 116.36,298.94 68.66x28.27 — 4.04 px proud at
         * the TOP and 4.04 px proud at the RIGHT, flush at the left and bottom. An asymmetric
         * ring, and asymmetric is what reads as "not around the button": a ring 4 px larger on
         * all four sides would have looked deliberate.
         *
         * IT ALSO CAME AND WENT WITH THE PLANT, which is why no gate saw it. The badge only
         * exists while trips are blocked, and the halo box is measured ONCE at mount — so the
         * ring's size depended on how many trips happened to be blocked at mount time.
         *
         * Scoped to `.bd-badge` alone, not to "absolutely positioned children": the PORV's art,
         * the pressurizer vessel and the eighteen other overhangs #684 exists for are ordinary
         * art that the tile box simply fails to contain, and excluding them by position would
         * put all twenty defects back. */
        if (k.classList && (k.classList.contains('bd-halo') || k.classList.contains('bd-badge'))) continue;
        var kr = k.getBoundingClientRect();
        if (!kr.width && !kr.height) continue;
        var ol = tr.left - kr.left, ot = tr.top - kr.top,
            orr = kr.right - tr.right, ob = kr.bottom - tr.bottom;
        if (ol <= HALO_EPS && ot <= HALO_EPS && orr <= HALO_EPS && ob <= HALO_EPS) continue;
        if (!paintsInk(k, el)) continue;
        if (ol > l) l = ol;
        if (ot > t) t = ot;
        if (orr > r) r = orr;
        if (ob > b) b = ob;
      }
      /* A RING THAT ALSO TAKES IN ITS OWN INDICATION (driver `haloWith`, 2026-12-11): the PORV's status word moved off
       * the valve art to make room for the SAFETY word under it, and #684 §B asks for the PORV highlight to be "around
       * the PORV and the PORV CLOSED indication". The named tiles are unioned in like overhanging art. */
      var hw = drvHaloWith[id];
      for (var j = 0; hw && j < hw.length; j++) {
        var xe = tiles[hw[j]];
        var xr = xe && xe.getBoundingClientRect();
        if (!xr || (!xr.width && !xr.height)) continue;
        l = Math.max(l, tr.left - xr.left); t = Math.max(t, tr.top - xr.top);
        r = Math.max(r, xr.right - tr.right); b = Math.max(b, xr.bottom - tr.bottom);
      }
      if (l > HALO_EPS || t > HALO_EPS || r > HALO_EPS || b > HALO_EPS) {
        haloBox[id] = { l: l / sc, t: t / sc, r: r / sc, b: b / sc };
      }
    });
    halosMeasured = true;
    Object.keys(haloEls).forEach(applyHaloBox);   // anything already created moves to its box
    return true;
  }

  /* An absolutely-positioned child is offset from its container's PADDING box, and box
   * tiles carry a 1 px border — so `inset: 0` alone drew the ring 1 px INSIDE the tile
   * edge, i.e. slightly smaller than what shipped, on all 15 bordered panels. Measured
   * before this was added: halo 361.0 x 172.5 against a 362.9 x 174.4 ECCS panel. Add the
   * border back so the zero case is byte-for-byte the old geometry. Computed border widths
   * are untransformed, so they are already in canvas px like `o`. */
  function applyHaloBox(id) {
    var el = haloEls[id];
    if (!el) return;
    var o = haloBox[id] || { l: 0, t: 0, r: 0, b: 0 };
    var b = { l: 0, t: 0, r: 0, b: 0 };
    var tile = tiles[id];
    if (tile) {
      var cs = window.getComputedStyle(tile);
      b.l = parseFloat(cs.borderLeftWidth) || 0;
      b.t = parseFloat(cs.borderTopWidth) || 0;
      b.r = parseFloat(cs.borderRightWidth) || 0;
      b.b = parseFloat(cs.borderBottomWidth) || 0;
    }
    el.style.left = (-(o.l + b.l)).toFixed(2) + 'px';
    var drvT = driver(), trim = (stage.contains(tile) && drvT && drvT.haloTrim && drvT.haloTrim()[id]) || 0;   // a caption right above the reading; the control panel's figures have none
    el.style.top = (trim - (o.t + b.t)).toFixed(2) + 'px';
    el.style.right = (-(o.r + b.r)).toFixed(2) + 'px';
    el.style.bottom = (-(o.b + b.b)).toFixed(2) + 'px';
  }

  // The element a highlight glow is drawn on for `id`, created on first ask.
  function haloFor(id) {
    var tile = tiles[id];
    if (!tile) return null;
    if (!halosMeasured) measureHalos();
    var el = haloEls[id];
    if (!el) {
      el = h('div', { className: 'bd-halo' });
      haloEls[id] = el;
      applyHaloBox(id);
      tile.appendChild(el);
    }
    return el;
  }

  // ----------------------------------------------------------- focus (#811) --
  /* THE INSTRUCTOR'S FOCUS — two tools, one per job (OWNER RULING 2026-09-28: "I'm thinking we use
   * dimming to isolate the part of the board we are focusing on and only use the outline as a
   * pointer to briefly show what the instructor is describing."):
   *
   *   SCOPE   setScope({ names, lit }) — everything outside the named REGIONS (the driver's
   *           focusRegion) and items is dimmed. It STANDS until the content changes it.
   *   POINTER pointAt(names) — an outline on a component's own SILHOUETTE that fades in, pulses
   *           about three times and fades out (~4 s), then is gone. A chat line carries it.
   *
   * Earlier owner words that still bind the look: "an outline that follows the detailed
   * silhouette of the object … This has to look good and appear intentional", and "I don't want
   * it to brighten when moused over".
   *
   * HOW THE SILHOUETTE IS MADE. The component's art is CLONED into an overlay that sits exactly on
   * the tile, and the clone carries one SVG filter (#rdFocusSil): its alpha is thresholded to a
   * hard silhouette, dilated twice, the smaller dilation subtracted from the larger (a band that
   * stands a few px OFF the art and follows every notch of it), flooded in the instructor blue,
   * and merged over a soft blur of itself. The clone is stripped of everything that moves or is not
   * ink — running CSS animations (plumes, drops, flow particles, bubbles), SMIL, hidden and
   * zero-opacity nodes, text — so the band does not jitter and does not outline a letter. The clone
   * is never updated: it is rastered ONCE, and the only thing that animates afterwards is the
   * overlay's OPACITY (compositor-only, will-change'd).
   *
   * Radii are written in SCREEN px and converted by the stage scale, so the band is the same
   * width at every window size (re-tuned from layout()).
   *
   * EXCLUSIVE TO THE INSTRUCTOR (OWNER RULING 2026-09-28: "we should give the instructor exclusive
   * control"). Nothing here reacts to the plant: an alarm does not break through the dimming and a
   * trip does not lift it. Content lifts it with `scope: null` in a beat. */
  var FOCUS_PX = { gap: 2.5, band: 2.7, blur: 4.2 };   // SCREEN px
  // The pointer's life: the CSS animation (bdPointer) runs POINT_MS; the element is removed a
  // little after by a TIMER — not on animationend — so it expires under reduced motion too, where
  // there is no animation to end.
  var POINT_MS = 4200, POINT_REMOVE_MS = 4350;
  /* ALARM HUE UNDER DIMMING (OWNER RULING 2026-09-28, option (b): "keep dimming, but let a tile in
   * alarm keep its hue (drop the grayscale for alarm/actuated states only; no brightening)"). The
   * renderer marks what is in an alarm/actuated state with `bd-alarm-hue` — SCRAMMED, a gauge in
   * its alarm/trip band (comp_indicator_panel), a reading or entry drawn in a caution/trip colour
   * (these, the wiring's BD_WARN and trip red) — alongside the buttons' own bd-warn / bd-actuated /
   * bd-msg; pwr_board.css drops the grayscale for such a tile and nothing else. */
  var ALARM_HUES = { '#d8a657': 1, '#ffd166': 1, '#ff6a4d': 1, '#ff5a4d': 1, '#ff7a6a': 1 };
  var focus = null;
  function focusReset() {
    auraNow = {}; auraWant = { tab: {}, part: {}, row: {}, hand: {}, halo: {} };
    focus = { key: null, layer: null, defs: null, ptrs: {}, names: [], lit: [], dim: false, scale: 0,
              undimTimer: null, stepKey: '|', stepOl: {} };
  }
  focusReset();

  function focusLayer() {
    if (focus.layer && focus.layer.parentNode === stage) return focus.layer;
    var NS = RD.BoardH.svgNS;
    var layer = h('div', { className: 'bd-focus-layer' });
    layer.setAttribute('aria-hidden', 'true');   // decoration: the chat line already says what it points at
    var defs = document.createElementNS(NS, 'svg');
    defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.setAttribute('aria-hidden', 'true');
    defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    defs.innerHTML =
      '<filter id="rdFocusSil" filterUnits="userSpaceOnUse" x="-400" y="-400" width="1400" height="1400" color-interpolation-filters="sRGB">' +
        '<feComponentTransfer in="SourceAlpha" result="a"><feFuncA type="discrete" tableValues="0 1 1 1 1 1 1 1 1 1"/></feComponentTransfer>' +
        '<feMorphology in="a" operator="dilate" radius="3" result="inner"/>' +
        '<feMorphology in="a" operator="dilate" radius="6" result="outer"/>' +
        '<feComposite in="outer" in2="inner" operator="out" result="ring"/>' +
        '<feFlood flood-color="#8cc4ff" result="ink"/>' +
        '<feComposite in="ink" in2="ring" operator="in" result="line"/>' +
        '<feGaussianBlur in="line" stdDeviation="4" result="glow"/>' +
        '<feMerge><feMergeNode in="glow"/><feMergeNode in="glow"/><feMergeNode in="line"/></feMerge>' +
      '</filter>';
    layer.appendChild(defs);
    stage.appendChild(layer);
    focus.layer = layer; focus.defs = defs;
    return layer;
  }

  /* One filter per outlined item, its region the item's ART box plus the band and glow — not a
   * blanket region: morphology and blur cost scale with the region's area. */
  function focusFilter(id, ink) {
    var fid = 'rdFocusSil_' + (ink ? 'step_' : '') + id;
    if (focus.defs.querySelector('#' + fid)) return fid;
    var t = tiles[id], o = haloBox[id] || { l: 0, t: 0, r: 0, b: 0 }, pad = 40;
    var f = focus.defs.querySelector('#rdFocusSil').cloneNode(true);
    f.setAttribute('id', fid);
    if (ink) f.querySelector('feFlood').setAttribute('flood-color', ink);
    f.setAttribute('x', (-o.l - pad).toFixed(0)); f.setAttribute('y', (-o.t - pad).toFixed(0));
    f.setAttribute('width', (t.offsetWidth + o.l + o.r + 2 * pad).toFixed(0));
    f.setAttribute('height', (t.offsetHeight + o.t + o.b + 2 * pad).toFixed(0));
    focus.defs.appendChild(f);
    focusTune();
    return fid;
  }

  // Tune the filters' radii to the current stage scale (screen px in, canvas px out).
  function focusTune() {
    var ss = stageScale();
    if (!ss || !focus.defs) return;
    var k = 1 / ss.scale;
    focus.scale = ss.scale;
    [].forEach.call(focus.defs.querySelectorAll('filter'), function (f) {
      if (f.classList.contains('bd-aura-f')) { auraTune(f); return; }
      var m = f.querySelectorAll('feMorphology');
      m[0].setAttribute('radius', (FOCUS_PX.gap * k).toFixed(2));
      m[1].setAttribute('radius', ((FOCUS_PX.gap + FOCUS_PX.band) * k).toFixed(2));
      f.querySelector('feGaussianBlur').setAttribute('stdDeviation', (FOCUS_PX.blur * k).toFixed(2));
    });
  }

  // The art box of a tile in CANVAS px: its layout box grown by the measured overhang (#684).
  function focusArtBox(id) {
    var t = tiles[id];
    if (!t) return null;
    var o = haloBox[id] || { l: 0, t: 0, r: 0, b: 0 };
    return { l: t.offsetLeft - o.l, t: t.offsetTop - o.t,
             r: t.offsetLeft + t.offsetWidth + o.r, b: t.offsetTop + t.offsetHeight + o.b };
  }

  /* ---- THE GLOW BEHIND A PART, the new desktop board's highlight (owner, 2026-12-27: "The equipment highlght should be a nice glow coming from behind/around it.") ----
   * The same still copy of the art as the outline above, but blurred, and in a layer UNDER every pipe and machine: the part covers the middle, so no line lies on it and the light stands round it.
   * Drawn once; after that only the opacity of its own layer moves, so an animated part in front never has it drawn again. A pipe needs no filter: strokes in each other, wider and fainter, with the
   * same fall. The older boards and the phone (no .pp on the stage) keep the outline. */
  var AURA = { wide: 9, near: 3.2, a: 0.62, b: 0.7 };   // SCREEN px: how far the light reaches, and the brighter part at the edge; a, b: how strong each is
  var auraNow = {}, auraWant = { tab: {}, part: {}, row: {}, hand: {}, halo: {} };
  function auraOn() { return !!stage && stage.classList.contains('pp'); }
  function auraLayer() {
    var L = stage.querySelector('.bd-aura-layer'); if (L) return L;
    L = h('div', { className: 'bd-aura-layer' }); L.setAttribute('aria-hidden', 'true');
    stage.insertBefore(L, stage.querySelector('.cc-glow:not(.pp-mine)') || stage.firstChild); return L;
  }
  function auraFilter(id, ink) {
    var fid = 'rdAura_' + ink.replace(/\W/g, '') + '_' + id, f = focus.defs.querySelector('#' + fid); if (f) return fid;
    f = document.createElementNS(RD.BoardH.svgNS, 'filter'); f.setAttribute('id', fid); f.setAttribute('class', 'bd-aura-f'); f.setAttribute('data-of', id); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
    f.innerHTML = '<feComponentTransfer in="SourceAlpha" result="s"><feFuncA type="discrete" tableValues="0 1 1 1 1 1 1 1 1 1"/></feComponentTransfer>' +
      ['w', 'n'].map(function (q) { return '<feGaussianBlur in="s" result="' + q + '0"/><feComponentTransfer in="' + q + '0" result="' + q + '"><feFuncA type="linear" class="k"/></feComponentTransfer>'; }).join('') +
      '<feMerge result="m"><feMergeNode in="w"/><feMergeNode in="n"/></feMerge><feFlood flood-color="' + ink + '" result="i"/><feComposite in="i" in2="m" operator="in"/>';
    focus.defs.appendChild(f); auraTune(f); return fid;
  }
  function auraTune(f) {
    var k = 1 / (focus.scale || 1), id = f.getAttribute('data-of'), t = tiles[id], o = haloBox[id] || { l: 0, t: 0, r: 0, b: 0 }, pad = Math.ceil(AURA.wide * k * 3), b = f.querySelectorAll('feGaussianBlur'), c = f.querySelectorAll('.k'); if (!t) return;
    b[0].setAttribute('stdDeviation', (AURA.wide * k).toFixed(2)); b[1].setAttribute('stdDeviation', (AURA.near * k).toFixed(2)); c[0].setAttribute('slope', 2 * AURA.a); c[1].setAttribute('slope', 2 * AURA.b);   // half is left at the edge of a wide part
    [['x', -o.l - pad], ['y', -o.t - pad], ['width', t.offsetWidth + o.l + o.r + 2 * pad], ['height', t.offsetHeight + o.t + o.b + 2 * pad]].forEach(function (q) { f.setAttribute(q[0], Math.round(q[1])); });
  }
  /* the same fall in steps, for a pipe or a plate: [distance from the edge in canvas px, opacity of this stroke], widest first */
  function auraSteps(much) {
    var ss = stageScale(), k = 1 / (ss ? ss.scale : 1), was = 0, out = [];
    for (var d = 2.1 * AURA.wide; d >= 0; d -= AURA.wide * 0.21) { var x = d / AURA.wide, y = d / AURA.near, T = (1 - (1 - AURA.a * Math.exp(-x * x * 0.9)) * (1 - AURA.b * Math.exp(-y * y * 0.9))) * (much || 1); out.push([d * k, 1 - (1 - T) / (1 - was)]); was = T; }
    return out;
  }
  /* The light as a still picture. A filter is worked out again whenever anything in its layer is drawn, and a layer of its own costs as much in putting the layers together (measured without a graphics card: 0.8 and 0.6 s in 4 s at the
   * steam generator, the picture close to 0). Until the picture is there, and if a browser refuses it, the filter itself shows. */
  var BAKE = 'position left top right bottom width height margin padding box-sizing display overflow transform transform-origin transform-box fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity stroke-opacity background-color border-radius'.split(' ');
  /* NOT IN SAFARI (owner, 2026-12-28: "when hovering over a system, a smaller ghost of that system appears behind it"). Its engine draws the nested drawings of a <foreignObject> picture at another size
   * and place, and without the filter. There the filter itself stays. */
  var NO_BAKE = /^Apple/.test(navigator.vendor || '');
  /* The light behind a part in Safari: the browser's own shadow, not the filter above, which it cuts off with a hard edge at a tall part (the pressurizer). focusMakeOutline() says what else Safari needs. */
  function auraShadow(ink) {
    var k = 1 / (focus.scale || 1), s = function (px) { return 'drop-shadow(0 0 ' + (px * k).toFixed(2) + 'px ' + ink + ')'; };
    return s(AURA.near) + ' ' + s(AURA.wide);
  }
  function auraBake(el) {
    if (NO_BAKE) return;
    var sil = el.querySelector('.bd-focus-sil'), m = sil && /#([^")]+)/.exec(sil.style.filter), f = m && document.getElementById(m[1]); if (!f) return;
    var q = ['x', 'y', 'width', 'height'].map(function (a) { return +f.getAttribute(a); }), z = (focus.scale || 1) * (window.devicePixelRatio || 1), c = sil.cloneNode(true), A = [sil].concat([].slice.call(sil.querySelectorAll('*'))), Z = [c].concat([].slice.call(c.querySelectorAll('*')));
    A.forEach(function (e, i) { var s = getComputedStyle(e), svg = e.namespaceURI === RD.BoardH.svgNS; BAKE.forEach(function (p, n) { if (svg && (n < 9 || p === 'overflow') && e.localName !== 'svg') return; Z[i].style.setProperty(p, s.getPropertyValue(p)); }); });
    c.style.filter = 'none'; c.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml'); c.style.left = -q[0] + 'px'; c.style.top = -q[1] + 'px'; var X = new XMLSerializer(), im = document.createElement('img'), W = Math.ceil(q[2] * z), H = Math.ceil(q[3] * z);
    im.onload = function () {
      if (!el.parentNode || !el.classList.contains('lit') && !el.classList.contains('bd-step-ol')) return; var cv = document.createElement('canvas'); cv.width = W; cv.height = H; try { cv.getContext('2d').drawImage(im, 0, 0, W, H); } catch (e) { return; }
      cv.className = 'bd-aura-pic'; cv.style.cssText = 'left:' + q[0] + 'px;top:' + q[1] + 'px;width:' + q[2] + 'px;height:' + q[3] + 'px'; var u; try { u = cv.toDataURL(); } catch (e) { el.replaceChild(cv, sil); return; }   /* a canvas is a layer of its own, a picture is not; Safari may not give the picture */
      var pic = document.createElement('img'); pic.alt = ''; pic.className = cv.className; pic.style.cssText = cv.style.cssText; pic.onload = function () { if (sil.parentNode === el) el.replaceChild(pic, sil); }; pic.src = u; };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="' + q.join(' ') + '">' + X.serializeToString(f) + '<g filter="url(#' + f.id + ')"><foreignObject x="' + q[0] + '" y="' + q[1] + '" width="' + q[2] + '" height="' + q[3] + '"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:' + q[2] + 'px;height:' + q[3] + 'px">' + X.serializeToString(c) + '</div></foreignObject></g></svg>');
  }
  function auraShow(el) { el.classList.add('bd-aura'); if (NO_BAKE) el.classList.add('bd-aura-own');   /* the pipes' light too: no fade in Safari */ void el.getBoundingClientRect(); el.classList.add('lit'); return el; }
  function auraDrop(el) { if (!el) return; el.classList.remove('lit', 'bd-step-ol', 'bd-step-press'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 180); }
  /* who asks: 'tab', what belongs to the tab under the pointer, faint ("~" before the colour); 'part', the machines of the part under the pointer or open (ui/board_parts.js); 'hand', what the control in hand moves; 'halo', what a list, a text or the Instructor points at; 'row', the rest of the machine a list's row names. { item id: colour } */
  function setAuras(who, map) {
    if (!auraOn()) return; auraWant[who] = map; var want = Object.assign({}, auraWant.tab, auraWant.part, auraWant.row, auraWant.hand, auraWant.halo);
    Object.keys(auraNow).forEach(function (id) { if (want[id] === auraNow[id].ink) return; auraDrop(auraNow[id].el); delete auraNow[id]; });
    var add = Object.keys(want).filter(function (id) { return !auraNow[id] && tiles[id]; }); if (!add.length) return;
    if (!halosMeasured) measureHalos(); focusLayer(); if (!focus.scale) focusTune();
    add.forEach(function (id) { var faint = want[id].charAt(0) === '~', el = focusMakeOutline(id, want[id].replace('~', '')); if (!el) return; el.classList.toggle('bd-aura-tab', faint); auraLayer().appendChild(el); auraNow[id] = { el: el, ink: want[id] }; auraShow(el); auraBake(el); });
  }
  /* the ring a list or the Instructor puts round a machine's box, as the glow of the machine itself. Readings and keys keep their ring */
  var HALO_INK = { 'instr-glow': '#7ab0ff', 'ckl-glow': '#5af0ff', 'ckl-panel-glow': '#5af0ff', 'hl-pin': '#5bb3c4', 'hl-glow': '#5bb3c4' };
  function haloAuras() {
    if (!auraOn()) return; var map = {};
    Object.keys(haloEls).forEach(function (id) { if (!isArt(id)) return; var e = haloEls[id], c = Object.keys(HALO_INK).filter(function (q) { return e.classList.contains(q); })[0]; e.classList.toggle('bd-halo-soft', !!c); if (c && !focus.stepOl[id]) map[id] = HALO_INK[c]; });
    setAuras('halo', map);
  }

  function focusClone(id) {
    var rec = comps[id];
    var src = (rec && rec.bodyEl) || tiles[id];
    if (!src) return null;
    var clone = src.cloneNode(true);
    var a = src.querySelectorAll('*'), b = clone.querySelectorAll('*'), drop = [];
    for (var i = 0; i < a.length; i++) {
      var el = a[i], tag = el.localName, cs = getComputedStyle(el);
      if (tag === 'text' || tag === 'foreignObject' || tag === 'animate' || tag === 'animateTransform' ||
          tag === 'animateMotion' || tag === 'set' || cs.display === 'none' || cs.visibility === 'hidden' ||
          +cs.opacity === 0 || el.hasAttribute('data-no-outline') || (cs.animationName && cs.animationName !== 'none')) { drop.push(b[i]); continue; }
      if (b[i].hasAttribute('id')) b[i].removeAttribute('id');
      /* NO data-* HOOKS. The board finds its live parts by attribute across the DOM — StdPipe's flow
       * tick writes stroke-dashoffset to every `polyline[data-dash-cyc]` each frame, the port scan
       * reads `[data-port]` — so a cloned hook is animated (and re-filtered: measured 14 s of raster
       * per 25 s window on the vessel before this) or scanned as a second port. */
      for (var ai = b[i].attributes.length - 1; ai >= 0; ai--) {
        var an = b[i].attributes[ai].name;
        if (an.indexOf('data-') === 0) b[i].removeAttribute(an);
      }
      /* SOLID PAINT. Only the clone's ALPHA reaches the filter, and a url(#gradient) paint would tie
       * the clone to the LIVE component's defs, which the component rewrites every broadcast —
       * measured with --ab=focus before this: one layer re-rastered for 14.1 s of a 25 s window. */
      ['fill', 'stroke'].forEach(function (pp) {
        var v = b[i].getAttribute(pp);
        if (v && v.indexOf('url(') === 0) b[i].setAttribute(pp, '#fff');
        if (b[i].style && b[i].style[pp] && b[i].style[pp].indexOf('url(') === 0) b[i].style[pp] = '#fff';
      });
      // `data-no-outline` (above) marks a group whose shapes are only inside the object because a clip path cuts them:
      // unclipped, full-width water made the outline a box round the steam generator and the pressurizer.
      // Same for clip paths, masks and <use>: each is a live reference into the component's own
      // defs, which the component rewrites (a level clip, a moving rect) — and a reference is enough
      // to invalidate the clone's filter every time the original changes.
      ['clip-path', 'mask'].forEach(function (pp) { if (b[i].hasAttribute(pp)) b[i].removeAttribute(pp); });
      if (b[i].style) { b[i].style.clipPath = ''; b[i].style.mask = ''; }
      if (tag === 'use') { drop.push(b[i]); continue; }
      if (b[i].hasAttribute('filter')) b[i].removeAttribute('filter');
      if (b[i].style && b[i].style.filter) b[i].style.filter = 'none';
      if (b[i].namespaceURI === 'http://www.w3.org/1999/xhtml') { b[i].style.color = 'transparent'; b[i].style.textShadow = 'none'; }
    }
    for (var j = 0; j < drop.length; j++) if (drop[j].parentNode) drop[j].parentNode.removeChild(drop[j]);
    if (clone.removeAttribute) clone.removeAttribute('id');
    return clone;
  }

  function focusMakeOutline(id, ink) {
    var tile = tiles[id];
    var clone = focusClone(id);
    if (!tile || !clone) return null;
    var ol = h('div', { className: 'bd-focus-ol', 'data-focus-item': id });
    ol.style.left = tile.style.left; ol.style.top = tile.style.top;
    ol.style.width = tile.offsetWidth + 'px'; ol.style.height = tile.offsetHeight + 'px';
    if (tile.style.transform) { ol.style.transform = tile.style.transform; ol.style.transformOrigin = tile.style.transformOrigin; }
    var sil = h('div', { className: 'bd-focus-sil' });
    if (auraOn()) { ol.classList.add('bd-aura'); ol.setAttribute('data-ink', ink || '#8cc4ff'); if (tile.classList.contains('cc-flip')) sil.classList.add('cc-flip'); }
    sil.style.filter = 'url(#' + (auraOn() ? auraFilter(id, ink || '#8cc4ff') : focusFilter(id, ink)) + ')';
    /* SAFARI (owner, 2026-12-29: "it flashes for a moment and then goes away"): its engine shows an SVG filter on a page element only while that element has a layer of its own, so the light went when
     * its fade ended, and the walkthrough's outline never came. A layer that stays keeps it (measured round the reactor vessel: 723 lit pixels without, 11 903 with). */
    /* On this board the light is UNDER the machines, and a layer there made Safari draw them blurred (owner, 2026-12-29: "the plant gets blurry now"): so the browser's own shadow, which needs no layer, and no fade and no pulse, which make one. */
    if (NO_BAKE && auraOn()) { sil.style.filter = auraShadow(ink || '#8cc4ff'); ol.classList.add('bd-aura-own'); }
    else if (NO_BAKE) sil.style.transform = 'translateZ(0)';
    sil.appendChild(clone);
    ol.appendChild(sil);
    return ol;
  }

  // Everything a lit item's art box CONTAINS is lit with it (a card's buttons and readouts, the
  // label engraved beside a vessel), so a lit panel never shows dim buttons on a bright card.
  function focusExpand(ids) {
    var lit = {}, boxes = [], d = driver(), hw = (d && d.haloWith && d.haloWith()) || {}, lw = (d && d.litWith && d.litWith()) || {};
    ids.forEach(function (id) {
      if (!tiles[id]) return;
      lit[id] = true;
      (hw[id] || []).concat(lw[id] || []).forEach(function (m) { if (tiles[m]) lit[m] = true; });   // a valve's button and words stay lit with it
      var b = focusArtBox(id);
      if (b) boxes.push(b);
    });
    Object.keys(tiles).forEach(function (id) {
      if (lit[id]) return;
      var t = tiles[id], it = itemById(id);
      var m = it && it.kind === 'text' ? 14 : 4;
      var x0 = t.offsetLeft - (t.classList.contains('bd-mid') ? t.offsetWidth / 2 : 0) /* a centred caption's left is its middle */, y0 = t.offsetTop, x1 = x0 + t.offsetWidth, y1 = y0 + t.offsetHeight;
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        if (x0 >= b.l - m && y0 >= b.t - m && x1 <= b.r + m && y1 <= b.b + m) { lit[id] = true; break; }
      }
    });
    return Object.keys(lit);
  }

  function focusDrop(el) {
    if (!el) return;
    el.classList.remove('on');
    el.classList.add('bd-out');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 480);
  }

  // Names → board item ids: a REGION (the driver's focusRegion) expands to its members; any other
  // name is a single focus name (component or highlight label). Unknown names are skipped.
  function focusResolve(names, regions) {
    var d = driver(), out = [];
    function add(id) { if (id && tiles[id] && out.indexOf(id) === -1) out.push(id); }
    (names || []).forEach(function (n) {
      var reg = regions && d && d.focusRegion ? d.focusRegion(n) : null;
      if (reg) reg.forEach(add);
      else add(d && d.focusItem ? d.focusItem(n) : null);
    });
    return out;
  }

  /* PIPES dim with their ends: a pipe is lit only when BOTH items it joins are lit (the hot leg
   * with the primary, the steam line with the secondary), a flange with its item. Pipes are
   * rebuilt on a port rescan, so buildPipes() calls this again. */
  function focusApplyPipes() {
    var litSet = {};
    focus.lit.forEach(function (id) { litSet[id] = true; });
    var on = focus.dim;
    pipeParts.forEach(function (p) {
      var lit = !on || (p.a != null && p.b != null ? (litSet[p.a] && litSet[p.b]) : litSet[p.a || p.b]);
      p.els.forEach(function (el) { el.classList.toggle('bd-dim', !lit); });
    });
    if (leadSvg) [].forEach.call(leadSvg.childNodes, function (g) { g.classList.toggle('bd-dim', on && !litSet[g.getAttribute('data-of')]); });   // a line dims with its reading
  }

  /* SCOPE. spec: null (the whole board) | { names: [regions or focus names], lit: [extra names] }.
   * Deduped by content, so the UI calls it every broadcast for free. */
  function setScope(spec) {
    if (!stage) return;
    var key = spec ? JSON.stringify([spec.names || [], spec.lit || [], spec.ids || [], !!spec.tag, !!spec.spot, spec.omit || []]) : null;
    if (key === focus.key) return;
    focus.key = key;
    if (!halosMeasured) measureHalos();     // BEFORE any dimming: the art-box measure reads ink
    focus.lit.forEach(function (id) { if (tiles[id]) tiles[id].classList.remove('bd-lit'); });
    focus.lit = [];
    var dim = !!spec;
    if (dim) {
      // `ids` — board item ids taken as they are (a walkthrough step's lit halos, already resolved by
      // the shell); `names` / `lit` go through the driver's regions and focus names as before.
      var seed = focusResolve(spec.names, true).concat(focusResolve(spec.lit, true));
      (spec.ids || []).forEach(function (id) { if (tiles[id] && seed.indexOf(id) === -1) seed.push(id); });
      // `tag` — the tagged valve stays lit: a caution tag nobody can read explains nothing.
      var tagD = spec.tag ? driver() : null, tagIt = tagD && tagD.tagItem ? tagD.tagItem() : null;
      if (tagIt && tiles[tagIt] && seed.indexOf(tagIt) === -1) seed.push(tagIt);
      focus.lit = focusExpand(seed);
      // `omit`: items the expansion caught that the caller wants dim (a lesson: the rod position over the vessel's drives).
      if (spec.omit) focus.lit = focus.lit.filter(function (id) { return spec.omit.indexOf(id) === -1; });
      focus.lit.forEach(function (id) { tiles[id].classList.add('bd-lit'); });
    }
    if (dim !== focus.dim) {
      stage.classList.toggle('bd-dimming', dim);
      if (!dim) {
        stage.classList.add('bd-undimming');
        clearTimeout(focus.undimTimer);
        focus.undimTimer = setTimeout(function () { if (stage) stage.classList.remove('bd-undimming'); }, 520);
      }
      focus.dim = dim;
    }
    focusApplyPipes();
    focus.names = spec ? (spec.names || []).slice() : [];
  }

  /* POINTER. Outline each named item for one short, self-expiring cue. Pointing again at an item
   * already pointed at restarts its cue (the player clicked the line again). Pointing into the
   * dimmed part of the board is allowed; the outline draws over the dimming at full strength. */
  function pointAt(names) {
    if (!stage) return [];
    if (!halosMeasured) measureHalos();
    focusLayer();
    if (!focus.scale) focusTune();
    var ids = focusResolve([].concat(names || []), false);
    ids.forEach(function (id) {
      var old = focus.ptrs[id];
      if (old) { clearTimeout(old.timer); if (old.el.parentNode) old.el.parentNode.removeChild(old.el); }
      var ol = focusMakeOutline(id);
      if (!ol) { delete focus.ptrs[id]; return; }
      (auraOn() ? auraLayer() : focus.layer).appendChild(ol);
      void ol.offsetWidth;                  // commit opacity 0 so the animation starts from it
      ol.classList.add('on');
      var rec = { el: ol, timer: null };
      rec.timer = setTimeout(function () {
        if (ol.parentNode) ol.parentNode.removeChild(ol);
        if (focus.ptrs[id] === rec) delete focus.ptrs[id];
      }, POINT_REMOVE_MS);
      focus.ptrs[id] = rec;
    });
    return ids;
  }
  /* THE KEY STAYS ON ITS CARD WHILE THE TAG HANGS (owner, 2026-12-29: "User might think its loss is a bug. Keep valve button on the card."). The new board only. Its own word would say which way the valve is, so a key that can
   * not be worked stands over it, with the reason; a press on it shows the tag on the drawing, and the tag alone lifts. ON A PHONE THE KEY TAKES THE TAG OFF: the tag in the drawing is 12 by 6 px there (MEASURED at 390 wide), and a newcomer who was told
   * to tap the yellow tag tapped this yellow key and lost 8 plant-minutes (playthrough 2026-12-30, S-1). */
  var tagLit = 0;
  function named(k, small) { var w = small ? 'A tag hangs on this valve. Tap to take it off, then this button works.' : 'A tag hangs on this valve. Click the tag in the drawing, then this button works.'; if (k.title === w) return; k.title = w; k.setAttribute('aria-label', w); if (small) k.removeAttribute('aria-disabled'); else k.setAttribute('aria-disabled', 'true'); }
  function tagHeld(tile, over) {
    var k = tile.querySelector('.bd-tag-held'), b = tile.querySelector('.bd-btn'), small = !!(RD.BoardPhone && RD.BoardPhone.active()); if (k && over) named(k, small); if (over === !!k) return;
    if (b) b.style.visibility = over ? 'hidden' : ''; if (!over) { tile.removeChild(k); return; }
    k = h('button', { className: 'bd-tag-held' }, 'TAGGED'); k.type = 'button'; named(k, small); tile.appendChild(k);
    k.addEventListener('click', function (e) { e.stopPropagation(); var t = stage && stage.querySelector('.bd-maint-tag'); if (!t) return; if (RD.BoardPhone && RD.BoardPhone.active() && t.classList.contains('bd-tag-lift')) { t.click(); return; } t.classList.add('bd-tag-shown'); clearTimeout(tagLit); tagLit = setTimeout(function () { t.classList.remove('bd-tag-shown'); }, 4000); });
  }
  function clearPointers() {
    Object.keys(focus.ptrs).forEach(function (id) {
      var r = focus.ptrs[id];
      clearTimeout(r.timer);
      focusDrop(r.el);
    });
    focus.ptrs = {};
  }

  /* STEP OUTLINES (owner playtest of pwr_tmi2_meltdown, 2026-11-13, item 12: "The glow should be
   * around the outline of the actual object ie reactor instead of the card the part sits on."; item
   * 6: "when the pressurizer level is climbing and the PZR level indication is highlighted it should
   * highlight the PZR itself"). The pointer's silhouette, made to STAND: while a walkthrough step
   * names a piece of component ART (a vessel, a pump, a valve), its glow is drawn along the art's
   * own outline for as long as the step does, in the walkthrough's cyan, and the rectangular halo
   * that would have carried it is blanked (`bd-halo-sil`; the halo keeps its glow class, so every
   * reader of "what is lit" still finds it). Cards, readouts and buttons are not art and keep the
   * rectangle. PRESS pulses, WATCH is steady — the same two affordances the rectangle has.
   *
   * spec: null | { press: [item ids], watch: [item ids] }. Ids that are not art are ignored, so the
   * shell hands over everything it lit and this decides. Deduped by content. */
  var STEP_INK = '#5af0ff';
  var NOT_ART = { 'Indicator Panel': 1, 'Tee': 1, 'Cross': 1 };
  function isArt(id) {
    var rec = comps[id];
    return !!(rec && rec.inst && rec.item && !NOT_ART[rec.item.comp]);
  }
  /* A valve's outline follows its art, so the OPEN / CLOSE button beside it is ringed on its own: the step says "click the MSIV", and
   * the button is where to click (2026-12-23). On the button's own tile, so the ring keeps the size of CONFIRM? too. */
  function stepKeys(id) {
    var d = driver(), mates = (d && d.haloWith && d.haloWith()[id]) || [];
    return mates.filter(function (m) { return tiles[m] && buttonEls[m]; }).map(function (m) { return tiles[m]; });
  }
  function stepKeyRing(id, kind) {
    stepKeys(id).forEach(function (t) {
      t.classList.toggle('bd-key-press', kind === 'press'); t.classList.toggle('bd-key-watch', kind === 'watch');
    });
  }
  function setStepOutlines(spec) {
    if (!stage) return [];
    var want = {}, order = [];
    function take(list, kind) {
      (list || []).forEach(function (id) { if (!want[id] && isArt(id)) { want[id] = kind; order.push(id); } });
    }
    if (spec) { take(spec.press, 'press'); take(spec.watch, 'watch'); }
    var key = order.map(function (id) { return id + ':' + want[id]; }).join(',') + '|';
    if (key === focus.stepKey) return order;
    focus.stepKey = key;
    Object.keys(focus.stepOl).forEach(function (id) {
      if (want[id]) return;
      var el = focus.stepOl[id];
      if (el.classList.contains('bd-aura')) auraDrop(el); else if (el.parentNode) el.parentNode.removeChild(el);
      delete focus.stepOl[id];
      stepKeyRing(id, null);
      if (haloEls[id]) haloEls[id].classList.remove('bd-halo-sil');
    });
    if (!order.length) return order;
    if (!halosMeasured) measureHalos();
    focusLayer();
    if (!focus.scale) focusTune();
    order.forEach(function (id) {
      var el = focus.stepOl[id];
      if (!el) {
        el = focusMakeOutline(id, STEP_INK);
        if (!el) return;
        if (auraOn()) { auraLayer().appendChild(el); void el.offsetWidth; } else focus.layer.appendChild(el);
        el.classList.add('bd-step-ol');
        focus.stepOl[id] = el; if (auraOn()) auraBake(el);
        var halo = haloFor(id);
        if (halo) halo.classList.add('bd-halo-sil');
      }
      el.classList.toggle('bd-step-press', want[id] === 'press');
      el.classList.toggle('bd-step-watch', want[id] === 'watch');
      stepKeyRing(id, want[id]);
    });
    return order;
  }

  // Stage scale changed (window resize, splitter drag): keep the band in screen px.
  function focusRescale() {
    if (!focus.defs) return;
    var ss = stageScale();
    if (!ss || Math.abs(ss.scale - focus.scale) / ss.scale < 0.04) return;
    focusTune();
  }

  // ------------------------------------------------------------ mount/api --
  function mount(hostEl, context) {
    unmount();
    host = hostEl;
    ctx = context || {};
    doc = ctx.doc || window.RD_PWR_BOARD_DOC;   // ctx.doc: the phone's own arrangement of the same parts (ui/phone_view.js), already patched
    if (!doc) return;
    // Driver-injected control tiles (kept in driver code so they survive board_data.js
    // regeneration). Appended once, deduped by id — mutating the shared doc is safe because
    // a second mount finds them already present. Must run before tiles are built below.
    var drv0 = driver();
    // Absolute geometry corrections to the generated doc, applied before anything is built.
    // See the driver's DOC_PATCHES for why these live in code rather than in board_data.
    if (!ctx.doc && drv0 && drv0.docPatches) drv0.docPatches(doc);
    if (!ctx.doc && drv0 && drv0.extraItems) {
      var extra = drv0.extraItems() || [];
      for (var ei = 0; ei < extra.length; ei++) {
        if (!itemById(extra[ei].id)) doc.items.push(extra[ei]);
      }
    }
    host.innerHTML = '';
    wrap = h('div', { className: 'pwr-board-wrap' });
    stage = h('div', { className: 'pwr-board-stage' + (drv0 && drv0.cardSkin ? ' bd-cards' : '') });
    /* A HELD KEY IS ONE PRESS. The browser clicks a focused button again at every repeat of a held Enter, and a button whose next
     * press undoes or confirms the last ran away: MEASURED 2026-12-23, 0.5 s on the MSIV button closed and opened it 11 times past
     * its two-press guard, and on SCRAM sent scram, then reset_rps. Every button on the board and its trip-block panel; only the
     * number arrows repeat (the rod keys time their own hold). verify_start_slb.js gates it. */
    (ctx.keyHosts || []).concat(stage).forEach(function (k) { k.addEventListener('keydown', function (e) {
      if (!e.repeat || (e.key !== 'Enter' && e.key !== ' ') || !e.target.closest) return;
      if (e.target.closest('button') && !e.target.closest('.bd-num-steps')) e.preventDefault();
    }); });
    underSvg = document.createElementNS(RD.BoardH.svgNS, 'svg');
    underSvg.setAttribute('width', CANVAS_W);
    underSvg.setAttribute('height', CANVAS_H);
    underSvg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
    stage.appendChild(underSvg);

    // Panel contents must sit above their (opaque) box regardless of authoring order —
    // e.g. the AFW box is authored AFTER its START/STOP/AUTO buttons and would paint over
    // them. Boxes stay at their base z (pipeTop -1, else 0) and components at 0 (so a
    // control panel authored over a vessel edge still covers it); buttons/values/text/
    // numbers/scram lift to z-index 1.
    var LIFT = { button: 1, value: 1, readout: 1, text: 1, number: 1, scram: 1 };
    var vesselIt = (doc.items || []).filter(function (q) { return q.id === 'reactorVessel'; })[0];
    function overlapsVessel(q) {
      var v = vesselIt;
      return !!(v && v.width && v.height && q.width && q.height &&
        q.left < v.left + v.width && q.left + q.width > v.left && q.top < v.top + v.height && q.top + q.height > v.top);
    }
    (doc.items || []).forEach(function (it) {
      var b = BUILDERS[it.kind];
      if (!b) return;
      var el = b(it);
      // Lift lifted kinds AND clickable components (e.g. the accumulator isolation valve,
      // which sits inside the reactor-vessel tile's box) so a larger neighboring component's
      // transparent tile can't swallow their clicks.
      if (LIFT[it.kind] || (it.kind === 'component' && it.clickable)) el.style.zIndex = '1';
      // The reactor vessel is authored to sit IN FRONT of the CONTROL/SHUTDOWN GROUP rod
      // panels it overlaps (the vessel/CRDM art reads over them, not under). Lift it above
      // the panel contents; it has no interactive controls (showControls:false), so make it
      // click-through — the rod hold-buttons beneath it stay reachable.
      if (it.id === 'reactorVessel') { el.style.zIndex = '2'; el.style.pointerEvents = 'none'; }
      /* A BUTTON WINS OVER A NEIGHBOUR'S STEP-ARROW ZONE (layman pass S-1 follow-up, 2026-10-15). The number
       * boxes' invisible hit zones (quick win 6, pwr_board.css) are 24 / scale board px, largest at the
       * smallest scale -- 0.605 at 1366x768, which the board now has in both alarm states, since the alarm
       * strip no longer rescales it. There the Generator Load box's down-arrow zone swallowed the centre of
       * UNLOAD (MEASURED: 1 stolen centre at 0.605). Both tiles sat at z 1 and the later one won, so a button
       * goes one above -- except where it overlaps the vessel, which is authored to read IN FRONT of the rod
       * panels (z 2 above) and must keep doing so. */
      if (it.kind === 'button' && !overlapsVessel(it)) el.style.zIndex = '2';
      tiles[it.id] = el;
      stage.appendChild(el);
    });

    if (!ctx.doc && drv0 && drv0.leaders) buildLeaders(drv0.leaders());   // the phone draws its own (ui/phone_view.js)

    /* THE "SIMULATION PAUSED" VEIL WAS REMOVED 2026-08-11 *(OWNER DIRECTIVE: "Remove the
     * sim paused popup at the start. Sim should start running not paused. The plant
     * selection menu has replaced its function.")*.
     *
     * It was a full-board curtain that existed because the plant used to load stopped and
     * needed to say so. The plant now loads RUNNING, and the Plant & Mission window is
     * what a cold load opens on, so the veil's whole job is done by something else. Its
     * two affordances survive elsewhere and are NOT lost: click-to-resume is the ▶ button
     * (which now flashes while paused, so the cue moved rather than vanished), and the
     * quick tour is on the Help menu, which is where it was always also offered.
     *
     * `pausedEl` stays declared and null. Every reference to it is guarded, and a null is
     * a smaller change than deleting a variable five call sites read. */
    pausedEl = null;
    wrap.appendChild(stage);
    // (the paused veil used to be appended here — removed 2026-08-11, see above)
    host.appendChild(wrap);

    var d = driver();
    if (d && d.onMount) d.onMount(doc, ctx, { tiles: tiles, buttons: buttonEls, numbers: numberEls, values: valueEls, comps: comps, stage: stage, wrap: wrap });

    // Board-wide release for hold buttons — see endMomentary/buildButton.
    releaseHandler = function () { endMomentary(); };
    document.addEventListener('pointerup', releaseHandler);
    hiddenRelease = function (e) { if (document.hidden) releaseHandler(e); };
    document.addEventListener('pointercancel', releaseHandler);
    window.addEventListener('blur', releaseHandler);
    document.addEventListener('visibilitychange', hiddenRelease);   // a phone that goes to another app may send no blur

    /* #717 BACKSTOP. The real fix is `overflow: clip` on .pwr-board-wrap (pwr_board.css),
     * which stops the wrap being a scrollport at all. This catches the cases that CSS
     * cannot: an engine that does not support `overflow: clip` and silently keeps the old
     * `overflow: hidden` scrollport, and any FUTURE path to a non-zero offset — a
     * descendant scrollIntoView, a touch drag, a focus jump, a stylesheet regression.
     * layout() always fits the content INSIDE the wrap, so a non-zero offset here is never
     * a user intent: it can only be panning the diagram off-screen.
     *
     * A `wheel` preventDefault was considered and REJECTED. Below 860 px shell.css sets
     * `html, body { overflow: auto; }` and the columns stack, so the PAGE legitimately
     * scrolls and the board fills most of it — swallowing the wheel there would trap the
     * reader on the diagram with no way down the page. Resetting the offset costs nothing
     * on a wrap that is not supposed to have one, and does not touch the page's scroll. */
    scrollGuard = function () {
      if (!wrap) return;
      if (wrap.scrollTop !== 0) wrap.scrollTop = 0;
      if (wrap.scrollLeft !== 0) wrap.scrollLeft = 0;
    };
    wrap.addEventListener('scroll', scrollGuard);

    ro = new ResizeObserver(function () { layout(); });
    ro.observe(wrap);
    layout();

    // Ports need the DOM laid out; scan on the next frame, re-scan shortly after
    // (fonts/flange scale settle), rebuild pipes when positions change.
    requestAnimationFrame(function () {
      scanPorts();
      buildPipes();
      scanTimer = setTimeout(function () {
        if (scanPorts()) buildPipes();
        // Same settle point, same reason (#684): the highlight halo is sized off the
        // RENDERED art, and the art has stopped moving once the flange scale has.
        measureHalos();
        scanTimer = null;
      }, 350);
    });
  }

  function unmount() {
    // Release the diagram-locked width so the plant-area reverts to its flex sizing
    // (e.g. for the legacy RBMK/BWR views).
    if (wrap) { var pa = wrap.closest('.plant-area'); if (pa) pa.style.width = ''; }
    if (ro) { ro.disconnect(); ro = null; }
    if (releaseHandler) {
      document.removeEventListener('pointerup', releaseHandler);
      document.removeEventListener('pointercancel', releaseHandler);
      window.removeEventListener('blur', releaseHandler);
      document.removeEventListener('visibilitychange', hiddenRelease);
      releaseHandler = null;
    }
    if (scrollGuard) {
      if (wrap) wrap.removeEventListener('scroll', scrollGuard);   /* #717 — no leak across rebuilds */
      scrollGuard = null;
    }
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
    endNumHold();     /* a plant switch mid-hold would otherwise leave the repeat running */
    // The splitters are parented to .app, not to host, so host.innerHTML='' below does not
    // reach them — remove them explicitly or a plant switch leaves dead handles behind.
    [splitV, splitH, splitC].forEach(function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); });
    splitV = null; splitH = null; splitC = null;
    Object.keys(scramEls).forEach(function (k) { clearTimeout(scramEls[k].timer); });
    Object.keys(comps).forEach(function (k) {
      var inst = comps[k].inst;
      if (inst && inst.destroy) { try { inst.destroy(); } catch (e) {} }
    });
    if (host) host.innerHTML = '';
    host = null; wrap = null; stage = null; underSvg = null; leadSvg = null; pausedEl = null;
    comps = {}; tiles = {}; valueEls = {}; buttonEls = {}; numberEls = {}; scramEls = {};
    ports = {}; nudge = {}; pipeFlow = []; lastSnap = null;
    haloBox = {}; haloEls = {}; halosMeasured = false;
    if (focus.undimTimer) clearTimeout(focus.undimTimer);
    Object.keys(focus.ptrs).forEach(function (id) { clearTimeout(focus.ptrs[id].timer); });
    focusReset();
    pipeParts = [];
  }

  /* Freeze/unfreeze the board. Split out of render() 2026-08-11 because the thing that
   * needs it most — a pause — is precisely when render() stops being called. `.bd-frozen`
   * carries `animation-play-state: paused !important` across the whole stage subtree, so
   * one class settles every animation including the SVG pipe dashes, which set their own
   * inline play state and would otherwise win. */
  function setRunning(running) {
    if (!stage) return;
    if (pausedEl) pausedEl.className = 'pwr-board-paused' + (running ? '' : ' on');
    [stage, document.getElementById('ctlCol')].forEach(function (g) { if (g) g.classList.toggle('bd-frozen', !running); });
  }

  function render(s) {
    if (!stage || !s) return;
    lastSnap = s;
    var d = driver();

    // Pause freeze. Snapshot-driven, and NOT the only driver: a pause stops the
    // broadcast, so this path never runs at the moment it matters most. The shell
    // pushes setRunning() directly on every play/pause. See setRunning below.
    setRunning(!(s.metadata && s.metadata.running === false));

    if (d) {
      // values
      Object.keys(valueEls).forEach(function (id) {
        var rec = valueEls[id];
        /* A STATE CLASS ON A READING (#752). Colour is the only channel `valueFor` has, and it
         * writes INLINE — which no stylesheet can out-rank, so a value could never carry an
         * animated or layered cue. This hook gives the driver one class per reading.
         *
         * BEFORE the `out == null` return, on purpose: a cue must not depend on the driver also
         * having produced a reading this frame. One class at a time, tracked on the record, so the
         * renderer only ever touches the class it put there — anything else on the element (the
         * refusal flash, which is applied by the driver on the press and expires on its own timer)
         * is none of this loop's business. */
        if (d.valueCue) {
          var cue = d.valueCue(rec.item, s) || '';
          if (rec._cue !== cue) {
            if (rec._cue) rec.el.classList.remove(rec._cue);
            if (cue) rec.el.classList.add(cue);
            rec._cue = cue;
          }
        }
        /* THE ALARM CUE (2026-12-18, readoutAlarms in the driver): one class and one tag attribute,
         * written only when they change — no per-paint work beyond the comparison. */
        if (d.valueAlarm) {
          var al = d.valueAlarm(rec.item, s), acls = al ? al.cls : '', atag = al ? al.tag : '';
          if (rec._acls !== acls) {
            if (rec._acls) rec.el.classList.remove(rec._acls);
            if (acls) rec.el.classList.add(acls);
            rec._acls = acls;
          }
          /* The HI/LO tag is a real (empty) span, drawn by its own ::before from data-tag: a measurable rect
           * for the gate (a pseudo-element on the reading has none), and no text added to the reading. */
          if (rec._atag !== atag) {
            if (atag && !rec.tagEl) {
              rec.tagEl = document.createElement('span'); rec.tagEl.className = 'ro-tag';
              rec.el.insertBefore(rec.tagEl, rec.el.firstChild);
            }
            if (rec.tagEl) { if (atag) rec.tagEl.setAttribute('data-tag', atag); else rec.tagEl.removeAttribute('data-tag'); }
            rec._atag = atag;
          }
        }
        var out = d.valueFor ? d.valueFor(rec.item, s) : null;
        if (out == null) return;
        var text = typeof out === 'object' ? out.text : out;
        if (rec.valEl.nodeValue !== text) rec.valEl.nodeValue = text;
        if (typeof out === 'object') {
          if (out.unit != null && rec.unitEl.textContent !== out.unit) rec.unitEl.textContent = out.unit;
          if (out.color && rec.el.style.color !== out.color) rec.el.style.color = out.color;
          /* WORDS in place of the number (#973): they start at `wordsAt` and run right, in a smaller size. A right-anchored
           * readout grows left, and eleven letters ran across the pressurizer. */
          if (rec._words !== out.wordsAt) {
            rec.el.style.left = (out.wordsAt != null ? out.wordsAt : rec.item.left) + 'px';
            rec.el.style.transform = out.wordsAt != null ? 'none' : '';
            rec.el.style.fontSize = (out.wordsAt != null ? 13 : rec.item.fontSize) + 'px';
            rec._words = out.wordsAt;
          }
        }
        // A reading drawn in an ALARM colour keeps its hue under scope dimming (#811).
        var hueOn = !!rec._acls || !!(out && typeof out === 'object' && out.color && ALARM_HUES[String(out.color).toLowerCase()]);
        if (rec._hue !== hueOn) { rec.el.classList.toggle('bd-alarm-hue', hueOn); rec._hue = hueOn; }
      });
      // numbers reflect sim state unless being edited
      Object.keys(numberEls).forEach(function (id) {
        var rec = numberEls[id];
        // Cyan = the operator can type here; grey = the box is AUTO-driven right now, so a
        // manual entry would just be overwritten by the controller (see driver.numberAuto).
        // Amber (driver.numberWarn, #358) outranks both: the demand in the box is not being
        // delivered by the plant, which matters more than who is allowed to type it.
        var auto = d.numberAuto ? d.numberAuto(rec.item, s) : false;
        var warn = d.numberWarn ? d.numberWarn(rec.item, s) : null;
        var col = warn || (auto ? BD_NUM_AUTO_COLOR : (rec.item.color || '#4fe3ff'));
        if (rec._appliedCol !== col) { rec.input.style.color = col; rec._appliedCol = col; rec.input.classList.toggle('bd-alarm-hue', !!warn); }
        // Disabled outranks everything: the running engine has no machinery behind this box
        // (#506 — the mirror of buttonDisabled below; same honest-absent rule).
        var ndis = d.numberDisabled ? !!d.numberDisabled(rec.item, s) : false;
        /* Hidden (#69, 2026-12-14): driver.numberHidden — a box whose demand nothing reads right now. Visibility,
         * not display, so the board's geometry never moves. */
        var nhid = d.numberHidden ? !!d.numberHidden(rec.item, s) : false;
        if (rec._hid !== nhid) { rec.tileEl.style.visibility = nhid ? 'hidden' : ''; rec._hid = nhid; zonesOld = true; }
        if (rec.input.disabled !== ndis) { rec.input.disabled = ndis; rec.tileEl.classList.toggle('bd-num-locked', ndis); }
        // Display unit, resolution and range hint (#238). Driven every frame like the value
        // itself, because a units change is not an event the board is told about — it just
        // renders again. All three are no-ops in US, where the driver hands back exactly what
        // the item was authored with. Resolution is applied even mid-edit (it only changes
        // how the NEXT reflected value is formatted), the value itself is not.
        if (d.numberDigits) {
          var dg = d.numberDigits(rec.item);
          if (dg != null && dg !== rec.digits) rec.digits = dg;
        }
        if (rec.unitEl && d.numberUnit) {
          var nu = d.numberUnit(rec.item);
          if (nu != null && rec.unitEl.textContent !== nu) rec.unitEl.textContent = nu;
        }
        if (rec.labelEl && d.numberHint) {
          var nh = d.numberHint(rec.item);
          if (nh != null && rec.labelEl.textContent !== nh) rec.labelEl.textContent = nh;
        }
        /* THE SPAN ON HOVER, for the boxes that carry no printed caption (#755 item 11). The
         * Pressure SP box has an EMPTY authored label, so nothing on the board names its
         * 1700-2500 psi span and the refusal flash is the player's first sight of it. A `title`
         * is the only place to say it that cannot move the input: giving an unlabelled box a
         * printed caption inserts a ~13 px line ABOVE the frame and walks the input down into
         * whatever is under it, and this board's geometry is pinned. LIVE, not built once — the
         * span is the running plant's (boundsFor), and it converts with the unit layer. */
        if (d.boundsFor && rec.input) {
          var tb = d.boundsFor(rec.item);
          var tu = (d.numberUnit ? d.numberUnit(rec.item) : rec.item.unit) || '';
          var tt = tb ? (tb[0] + '–' + tb[1] + (tu ? ' ' + tu : '')) : '';
          /* THE NOTE (2026-12-09, owner ruling "Grey the box in Tavg"): why a box is dark, or
           * what a live one does — driver.numberNote. A dark box gets the note alone (its span is
           * not an offer); a live one gets span + note. Written on the TILE too: a disabled
           * input does not reliably raise its own tooltip, the tile around it does. */
          var nn = d.numberNote ? d.numberNote(rec.item, s) : null;
          if (nn) tt = ndis ? nn : (tt ? tt + ' — ' + nn : nn);
          if (tt && rec.input.title !== tt) rec.input.title = tt;
          if (rec.tileEl && rec.tileEl.title !== (nn ? tt : '')) rec.tileEl.title = nn ? tt : '';
        }
        if (rec.editing) return;
        var v = d.numberFor ? d.numberFor(rec.item, s) : null;
        if (v == null || isNaN(v)) return;
        /* A just-committed entry outranks a snapshot still reporting the OLD value — see the
         * block in commit() for why, and why it is bounded. */
        if (rec.pendingVal != null) {
          if (rec.pendingPrev != null && v === rec.pendingPrev && ++rec.pendingAge <= PENDING_MAX_FRAMES) return;
          rec.pendingVal = null; rec.pendingPrev = null;
        }
        var str = v.toFixed(rec.digits);
        if (rec.input.value !== str) rec.input.value = str;
      });
      if (zonesOld) { zonesOld = false; clipZones(); }
      // button select/disable states
      Object.keys(buttonEls).forEach(function (id) {
        var btn = buttonEls[id];
        var it = itemById(id);
        var on = d.buttonActive ? !!d.buttonActive(it, s) : false;
        btn.classList.toggle('bd-active', on);
        if (d.buttonFit) {
          var fit = d.buttonFit(it, s) || '';
          if (btn._fit !== fit) {
            ['g', 'w', 'y', 'r'].forEach(function (k) { btn.classList.toggle('bd-fit-' + k, k === fit); });
            btn._fit = fit;
          }
          if (d.buttonSelects && d.buttonSelects(it) && btn._sel !== on) { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn._sel = on; }
        }
        // Warning (yellow) state — independent of the authored active color, for genuine
        // "needs attention" conditions on the green/yellow/red scale.
        var warn = d.buttonWarn ? !!d.buttonWarn(it, s) : false;
        btn.classList.toggle('bd-warn', warn);
        // Informational (grey) state — a neutral standing condition the operator set, e.g.
        // TRIP BLOCKS: grey (with a count badge) while trips are intentionally blocked.
        var info = d.buttonInfo ? !!d.buttonInfo(it, s) : false;
        btn.classList.toggle('bd-info', info);
        /* MESSAGE (amber) + UNACKNOWLEDGED (the motion) — two classes, the alarm panel's grammar
         * (#738/#716, owner ruling 2026-09-13: "flash the permissive button amber when there's a
         * message … When the user opens the card and then closes it the … button stops
         * flashing"). The state class carries the colour and survives the acknowledge; only
         * `bd-unack` carries the animation, exactly as `.alarm-tile.unack.crit` does in
         * shell.css. Splitting them is what lets an acknowledged message keep saying there IS a
         * message while no longer demanding attention. */
        var msg = d.buttonMsg ? !!d.buttonMsg(it, s) : false;
        btn.classList.toggle('bd-msg', msg);
        btn.classList.toggle('bd-unack', msg && (d.buttonUnack ? !!d.buttonUnack(it, s) : false));
        // Actuated (amber) state (#512, owner design) — a PROTECTION latch is holding this
        // system: distinct from bd-warn ("needs attention") and bd-active (a selection).
        // The panel's own securing click is the unlatch, refused while the signal is live.
        var act = d.buttonActuated ? !!d.buttonActuated(it, s) : false;
        btn.classList.toggle('bd-actuated', act);
        var badge = d.buttonBadge ? d.buttonBadge(it, s) : null;
        setBadge(btn, badge);
        var dis = d.buttonDisabled ? !!d.buttonDisabled(it, s) : false;
        if (btn.disabled !== dis) btn.disabled = dis;
        var bt = d.buttonTitle ? d.buttonTitle(it, s) : null;
        if (bt && btn.title !== bt) { btn.title = bt; btn.setAttribute('aria-label', bt); }
        /* A caption that carries state (#35, driver.buttonLabel); null restores the authored label. A label longer
         * than the authored one steps the font down so it stays on one line (RESET SCRAM in an 80 px button). */
        if (d.buttonLabel && btn.firstChild && btn.firstChild.nodeType === 3) {
          var bl = d.buttonLabel(it, s), lt = bl || it.label || 'BUTTON';
          if (btn.firstChild.nodeValue !== lt) {
            btn.firstChild.nodeValue = lt;
            var fs0 = it.fontSize || 11;
            var shrink = !!(bl && lt.length > (it.label || '').length + 4);
            btn.style.fontSize = (shrink ? Math.max(8, Math.round(fs0 * 0.8)) : fs0) + 'px';
            btn.style.letterSpacing = shrink ? '0' : '';
            btn.style.whiteSpace = shrink ? 'nowrap' : '';
          }
        }
      });
      // components
      Object.keys(comps).forEach(function (id) {
        var rec = comps[id];
        if (!rec.inst || !rec.inst.update) return;
        var props = d.compProps ? d.compProps(rec.item, s) : null;
        if (props) rec.inst.update(props);
      });
      // scram buttons: fired state tracks the plant
      Object.keys(scramEls).forEach(function (id) {
        var rec = scramEls[id];
        var fired = d.scramFired ? !!d.scramFired(s, rec.item) : false;
        var want = fired ? 'fired' : (rec.state === 'fired' ? 'idle' : rec.state);
        // The reset permissive can change WITHOUT the fired state changing — rods seating,
        // a trip signal clearing — so the note is compared on its own. Repainting only on
        // a state transition would freeze the caption at whatever it read the instant the
        // scram latched, which is exactly the case the operator is waiting on.
        var note = (fired && d.scramResetNote) ? d.scramResetNote(s, rec.item) : null;
        var noteKey = note ? note.text + '|' + note.ready : '';
        if (want !== rec.state || noteKey !== rec.noteKey) {
          rec.state = want; rec.note = note; rec.noteKey = noteKey;
          paintScram(rec, rec.item);
        } else if (rec.fitDue && typeof ResizeObserver === 'undefined') fitScram(rec, rec.item);   // the observer sees the caption appear; asking here lays the page out at every paint
      });
      if (d.afterRender) d.afterRender(s);
    }
    updatePipes(s);
    if (RD.FailArt) RD.FailArt.render(stage, s);   // leaks drawn at the hole (pwr_failart.js); after the pipes it stands on
  }

  RD.PwrBoard = {
    pipeEnd: pipeEnd,
    mount: mount,
    unmount: unmount,
    render: render,
    isMounted: function () { return !!stage; },
    releaseHeld: endMomentary,   // the phone rebuilds the board under a finger (ui/phone_view.js)
    // The shell pushes play/pause here — see setRunning's header for why render() cannot.
    setRunning: setRunning,
    // Programmatic momentary rod drive (keyboard ↑/↓) — delegates to the plant driver's
    // tap-or-hold machine so speed (S/M/F), tap-vs-hold and the pressed cue all match a click.
    driveRod: function (group, direction, down) { var d = driver(); return !!(d && d.driveRod && d.driveRod(group, direction, down)); },
    columns: function () { var a = document.querySelector('.app.pwr-synoptic'); if (a) applyManual(a); },   // the panel's width, before the diagram's room is measured (ui/board_cards.js)
    cutZones: clipZones,   // another page of the control panel stands open (ui/board_col.js)
    layout: layout,   // the phone gives the plant another size inside the same board (ui/board_phone_cards.js)
    refreshLayout: function () { layout(); if (scanPorts()) buildPipes(); },
    rescanPorts: function () { if (scanPorts()) buildPipes(); },
    ports: function () { return ports; },
    // A pipe's dash animation state ('running' | 'paused') by pipe id, for the
    // board_check pins — #236's findings all rendered as PASS while the harness
    // asserted existence but never animation-vs-plant-state.
    pipeFlowState: function (id) {
      for (var i = 0; i < pipeFlow.length; i++) {
        if (pipeFlow[i].id === id && pipeFlow[i].flowEl) {
          return pipeFlow[i].flowEl.style.animationPlayState || 'running';
        }
      }
      return null;
    },
    // Every place a pipe meets a fitting, with what each side DRAWS (read off the page). For board_check.
    pipeJoints: function () {
      var out = [];
      function look(bore, f) {   // colour, what is in it, moving or not, how fast
        var state = f.style.animationPlayState;   // the speed and direction of a line that is stopped show nowhere
        return [bore, f.getAttribute('stroke'), f.__drawn || '', state].concat(state === 'paused' ? [] :
          [f.getAttribute('data-dash-cyc'), f.getAttribute('data-dash-sign')]).join(' ');
      }
      pipeFlow.forEach(function (rec) {
        rec.joins.forEach(function (j) {
          var L = j.inst.legEls(j.leg), b = L && L.bore;
          if (!b) return;   // shut: it draws nothing of the pipe's
          out.push({ pipe: rec.id, leg: j.leg, item: j.id, pipeDraws: look(rec.boreEl.getAttribute('stroke'), rec.flowEl),
            legDraws: look(L.fill ? b.getAttribute('fill') : b.getAttribute('stroke') || b.getAttribute('stop-color'), L.flow) });
        });
      });
      return out;
    },
    lastSnapshot: function () { return lastSnap; },
    // A mounted component's own instance, for harnesses that need to drive one directly
    // rather than through a snapshot. Added 2026-08-06 for board_check's vital-gauge
    // sparkline pins: those assert the TRACE MATHS (bucket decimation, rigid scrolling,
    // held axis, behaviour at 3600x), and going through `render()` would make the input a
    // moving plant and every assertion timing-dependent. Same category as `ports()` and
    // `lastSnapshot()` — a read accessor for the test harness, not a control path.
    componentInstance: function (id) {
      var rec = comps[id];
      return rec ? rec.inst : null;
    },
    // The element a highlight glow is drawn on for an item, creating it if it does not
    // exist yet — the same one revealControl hands back, reachable by item id so a harness
    // can check EVERY tile and not only the ~200 that a control label resolves to (#684).
    // Same category as ports()/lastSnapshot()/componentInstance(): a read accessor for the
    // test harness, not a control path.
    haloElement: function (id) { return haloFor(id); },
    // The instructor's board focus (#811): SCOPE dims everything outside the named regions/items
    // (`spec` null = the whole board; deduped by content, so calling it every broadcast is free);
    // POINTER outlines components for one ~4 s cue and removes itself.
    setScope: function (spec) { setScope(spec); },
    pointAt: function (names) { return pointAt(names); },
    clearPointers: function () { clearPointers(); },
    // A walkthrough step's standing silhouettes (see setStepOutlines): null clears them.
    stepKeys: function (id) { return stepKeys(id); },   // the keys that work a drawn valve
    setStepOutlines: function (spec) { return setStepOutlines(spec); },
    stepOutlineState: function () {
      var o = {};
      Object.keys(focus.stepOl).forEach(function (id) { o[id] = focus.stepOl[id].classList.contains('bd-step-press') ? 'press' : 'watch'; });
      return o;
    },
    isArt: function (id) { return isArt(id); },
    // the soft glow of the new desktop board: machines by id, the same fall for pipes, and how a layer of it comes and goes
    glow: { layer: auraLayer, set: setAuras, halos: haloAuras, steps: auraSteps, show: auraShow, drop: auraDrop, look: AURA },
    // Read accessor for harnesses: what is scoped, lit, dimmed and pointed at right now.
    scopeState: function () {
      return { key: focus.key, names: focus.names.slice(), lit: focus.lit.slice(),
               dimming: !!(stage && stage.classList.contains('bd-dimming')), pointers: Object.keys(focus.ptrs) };
    },
    // Instructor-highlight hooks. The driver owns the control-label vocabulary;
    // the renderer resolves it to a board tile to glow.
    revealControl: function (label) {
      var d = driver();
      if (!d || !d.controlLabelItem) return null;
      var id = d.controlLabelItem(label);
      // The HALO, not the tile (#684) — the ring has to sit on the art, and for 20 of the
      // board's tiles the art is not the tile box. Every caller only ever adds a glow class
      // to what it is handed, and the halo is a pointer-events:none child of the tile, so
      // itemIdFor() and every hit test still resolve to the same item.
      return (id && tiles[id]) ? haloFor(id) : null;
    },
    /* The smallest card that holds a control, as a halo to light (#972). Found by where things are, not from a list: a card is a tile
     * of class bd-card, or bd-cell for a small card standing on a bigger one (ECCS on INVENTORY). A control on no card gives its own halo. */
    controlCard: function (label) {
      var isCard = function (e) { return e.classList.contains('bd-card') || e.classList.contains('bd-cell'); };
      var d = driver(), id = d && d.controlLabelItem ? d.controlLabelItem(label) : null, t = id && tiles[id];
      if (!t) return null;
      if (RD.BoardCards && RD.BoardCards.state().on) { var key = ((d.haloWith && d.haloWith()[id]) || [])[0]; return haloFor(key && buttonEls[key] ? key : id); }   // the new board has no cards: the control itself, a valve's OPEN / CLOSE key, on its tab
      if (isCard(t)) return haloFor(id);
      var r = t.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, best = null, area = Infinity;
      Object.keys(tiles).forEach(function (k) {
        if (k === id || !isCard(tiles[k])) return;
        var c = tiles[k].getBoundingClientRect();
        if (c.left <= x && c.right >= x && c.top <= y && c.bottom >= y && c.width * c.height < area) { best = k; area = c.width * c.height; }
      });
      return haloFor(best || id);
    },
    // The maintenance-tag prop (TMI-2): show/hide a repair tag over the AFW valve tile.
    /* `opts.compact` — THE WALKTHROUGH'S TAG (owner playtest of pwr_tmi2_meltdown, 2026-11-13, item
     * 3: "Needs a small caution tag hanging over the AFW valve. this is why the crew didnt see the
     * valve was closed."). The scenario prop above covers the valve on purpose; this one is a third
     * the size, reads CAUTION and hangs clear of the valve body, so the player — unlike the crew —
     * can still see which way the valve is. */
    setTag: function (tagId, visible, opts) {
      var d = driver();
      var id = d && d.tagItem ? d.tagItem() : null;
      var host = id && tiles[id];
      if (!host) return;
      var tag = host.querySelector('.bd-maint-tag');
      var key = d.tagHides && tiles[d.tagHides()];   // a tag over the valve is over its button: the button's word would say which way the valve is
      var over = !!(tagId && visible && !(opts && opts.compact)), cards = !!(RD.BoardCards && RD.BoardCards.state().on);
      if (key && !cards) key.style.visibility = over ? 'hidden' : '';
      if (key && cards) tagHeld(key, over);
      if (!!(tagId && visible)) {
        if (!tag) {
          tag = h('div', { className: 'bd-maint-tag bd-mono' });
          host.appendChild(tag);
        }
        /* `opts.tip` — the TMI start's tag (owner, 2026-12-11): full size over the valve, and a click
         * lifts it (ui/app.js sends remove_start_tag; the tag covers the valve's own click target). */
        var mode = opts && opts.compact ? 'compact' : opts && opts.tip ? 'lift' : 'full';
        if (tag.getAttribute('data-mode') !== mode) {
          tag.setAttribute('data-mode', mode);
          tag.classList.toggle('bd-tag-compact', mode === 'compact');
          tag.classList.toggle('bd-tag-lift', mode === 'lift');
          tag.textContent = mode === 'compact' ? 'CAUTION' : '';   /* no word on the full-size tag (owner, 2026-12-23: "remove the word \"TAGGED\" from the tag on the AFW valve"): a blank paper tag, its story in the hover */
          tag.title = mode === 'lift' ? opts.tip : '';
        }
        tag.style.display = '';
      } else if (tag) {
        tag.style.display = 'none';
      }
    },
    // Labels revealControl can resolve — every PWR beat highlight must name one.
    highlightLabels: (function () { var d = RD.PwrBoardDriver; return d && d.controlLabels ? d.controlLabels() : []; })(),

    // ---- inspection (#96) ------------------------------------------------
    // What an item IS, for the inspection block. The driver owns the copy (it is
    // plant knowledge); the renderer only resolves elements to item ids.
    inspect: function (id) { var d = driver(); return (d && d.inspectItem) ? d.inspectItem(id) : null; },
    // Live automation-channel status for an item (#214), or null. Unlike inspect(),
    // this is a function of the SNAPSHOT, so the caller has to re-ask it per broadcast
    // — a value resolved once on pointer-over would freeze the moment the pointer did.
    liveNote: function (id, s) { var d = driver(); return (d && d.liveNote) ? d.liveNote(id, s) : null; },
    // The item id under a DOM node, or null. Tiles carry data-item, so a click
    // target anywhere inside a control resolves to the control it belongs to.
    itemIdFor: function (el) {
      if (!el || !stage || !el.closest) return null;
      var tile = el.closest('[data-item]');
      return (tile && tiles[tile.getAttribute('data-item')] === tile) ? tile.getAttribute('data-item') : null;
    },
    // Geometric hit test, in client coordinates → item id. The DOM cannot answer
    // for every object on the board: the reactor vessel is deliberately
    // pointer-events:none so the rod buttons it overlaps stay clickable
    // (buildStage), and it is the single most inspectable thing on the mimic.
    // Resolve those by geometry instead, honouring the same paint order the
    // stage uses (authored z, then authoring order) so the topmost item wins.
    itemIdAt: function (clientX, clientY) {
      var ss = stage && stageScale();
      if (!ss) return null;
      var x = (clientX - ss.rect.left) / ss.scale, y = (clientY - ss.rect.top) / ss.scale;
      if (x < 0 || y < 0 || x > CANVAS_W || y > CANVAS_H) return null;
      var best = null, bestKey = -Infinity, list = (doc && doc.items) || [];
      var cards = !!(RD.BoardCards && RD.BoardCards.state().on);
      for (var i = 0; i < list.length; i++) {
        var it = list[i], w = it.width || 0, hgt = it.height || 0;
        if (!w || !hgt) continue;                        // text/value tiles are auto-sized
        if (x < it.left || x > it.left + w || y < it.top || y > it.top + hgt) continue;
        var el = tiles[it.id];
        if (el && cards && !el.getClientRects().length) continue;   // the new board hides many tiles where the old one had them: nothing stands there
        var z = el && el.style.zIndex ? parseFloat(el.style.zIndex) : 0;
        var key = z * 1e4 + i;                           // paint order: z first, then authoring order
        if (key > bestKey) { bestKey = key; best = it.id; }
      }
      return best;
    },
    // The id of the drawn pipe within `slack` board px of a point (client coordinates), the nearest one, or null.
    pipeIdAt: function (clientX, clientY, slack) {
      var ss = stage && stageScale(), best = null, near = Infinity;
      if (!ss) return null;
      var x = (clientX - ss.rect.left) / ss.scale, y = (clientY - ss.rect.top) / ss.scale;
      pipeFlow.forEach(function (p) {
        for (var i = 1; i < p.pts.length; i++) {
          var a = p.pts[i - 1], dx = p.pts[i][0] - a[0], dy = p.pts[i][1] - a[1], l2 = dx * dx + dy * dy;
          var u = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
          var far = Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy) - p.d / 2;
          if (far <= (slack || 0) && far < near) { near = far; best = p.id; }
        }
      });
      return best;
    },
    // The tile element for an item id — the thing the inspection glow goes on.
    tileFor: function (id) { return (id && tiles[id]) || null; }
  };
})();

/* THE PRESS THAT ENTERS A NUMBER BOX SELECTS THE WHOLE NUMBER (newcomers, 1.12.0-rc4, 2026-12-27). MEASURED in Chromium and WebKit: one click on SET PZR PRESSURE put the
 * cursor inside 2235, "7" made it 27235, and Enter sent the maximum, 2500. Now typing replaces the number. Every number box of the page: the board's on every layout and the
 * `.num-input` boxes (the arrow rule below is the board's only: "Freeze at" in the instrument list has the browser's own arrows, which this code does not see). The selection is made when that press ends, or on the focus where no mouse is down (Tab, a tap: its focus comes after the finger left). A second press
 * places the cursor as usual (not a second TAP on a number that is still the old one: Safari's engine put the cursor before it, and 2200 went in as 22002235, the maximum), and a press that was dragged keeps what it selected. The first click after an arrow selects the whole number too (gauntlet, 1.12.0-rc7: 2200 typed there went in as 22220036 and sent 2500 psi, which opened the relief valve); the next one, or one in a number being typed, places the cursor. NOT ON THE FOCUS OF A MOUSE PRESS (GitHub run 52184001699, 2026-12-27): the press then begins
 * inside a selected text, which Chromium does not treat as a new one. MEASURED: a drag from the middle of 2235 to its end selected all four digits; on Linux one from its start did too. */
(function numberBoxes() {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  var fresh = null, at = null, old = null, down = false, touch = false, again = 0;
  function box(t) { return t && t.tagName === 'INPUT' && !t.readOnly && !t.disabled && t.closest && (t.closest('.bd-num-frame') || (t.type === 'number' && t.classList.contains('num-input'))) ? t : null; }
  document.addEventListener('pointerdown', function (e) { at = { x: e.clientX, y: e.clientY }; down = true; touch = e.pointerType === 'touch'; if (document.activeElement === e.target) fresh = null; }, true);
  ['pointerup', 'pointercancel', 'keydown'].forEach(function (n) { document.addEventListener(n, function () { down = false; }, true); });
  document.addEventListener('focusin', function (e) { var i = box(e.target); fresh = i; if (!i) return; old = i.nbOld = i.value; if (!down) i.select(); else if (i.type !== 'number') i.setSelectionRange(0, 0); });   // the selection it had when it was left is no place to press on either
  document.addEventListener('click', function (e) {
    var i = box(e.target), first = i && (i === fresh || (touch && i.value === i.nbOld) || (i.nbArrow != null && i.value === i.nbArrow)); fresh = null; if (i) i.nbArrow = null;
    if (!first || (at && Math.abs(e.clientX - at.x) + Math.abs(e.clientY - at.y) > 4)) return;
    i.select(); clearTimeout(again); again = setTimeout(function () { if (document.activeElement === i) i.select(); }, 0);
  });
  document.addEventListener('input', function () { clearTimeout(again); }, true);   // a digit typed before that second selection stays: on a slow computer 75 went in as 5 (GitHub run 52272911007)
  document.addEventListener('keydown', function (e) {   // the board's boxes have their own Escape
    var i = e.key === 'Escape' && box(e.target); if (!i || i.closest('.bd-num-frame')) return;
    e.preventDefault(); e.stopPropagation(); if (old != null) { i.value = old; i.dispatchEvent(new Event('input', { bubbles: true })); } i.blur();
  }, true);
})();
