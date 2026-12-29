/* comp_steam_generator.js — Steam Generator board component.
 * Ported from inbox/design_import/Steam Generator.dc.html per PORTING_CONTRACT.md.
 * Used with showControls:false — the LEVEL/BOIL slider card is not ported and the
 * TIGHT viewBox crop ('69 20 244 535') is used. The vessel was redrawn 2026-12-22 (owner: "I want you to
 * design upgraded versions of the major components"): a recirculating steam generator in section, with its
 * dryers, separators, shroud, feed ring, support plates and channel head.
 * update({ power, level, boil, temp, showFlow, glow, thot, tcold, hotVoid, coldVoid, feedC })
 *   cfg.readingPlate  the board writes the steam temperature and pressure in the dome: draw their backing plate
 *   feedC  feedwater temperature, degC: the feed ring's colour. Without it the ring is bare steel.
 *   feedFlow  the feed entering here, fraction of full-power feed (main and auxiliary): how much water is drawn leaving the ring
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Steam Generator'] = { build: build };

  function ensureStyles() {
    if (document.getElementById('bd-steamgenerator-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-steamgenerator-styles';
    s.textContent =
      // The rise DISTANCE is per bubble *(OWNER DIRECTIVE, 2026-08-04: "SG bubbles should
      // travel to the top of the water level. (but not into the steam above it)")*, #350
      // item 24. It used to be a flat -150 px for every bubble whatever the level, so a bubble
      // starting low stopped well short of the surface and one starting high ran into the
      // clip and vanished mid-column. `--sg-rise` is set per element to exactly the distance
      // from that bubble's start to the water line, so every one of them surfaces and none
      // crosses into the steam space.
      '@keyframes sgBubbleRise{' +
        '0%{transform:translateY(0);opacity:0}' +
        '12%{opacity:1}' +
        '88%{opacity:1}' +
        '100%{transform:translateY(calc(-1 * var(--sg-rise, 150px)));opacity:0}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clearEl(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var StdPipe = env.StdPipe;
    var K = StdPipe.createKit(h);

    // per-instance unique ids for every gradient / clipPath / filter
    var ids = {
      water: env.uid('sgWater'), steam: env.uid('sgSteam'),
      tube: env.uid('sgTube'), tubeDash: env.uid('sgTubeDash'), tubeBub: env.uid('sgTubeBub'), clip: env.uid('sgClip'), waterclip: env.uid('sgWClip'),
      glow: env.uid('sgGlow')
    };
    /* filter-free tube-bundle halo (#613 wave 4) — see RD.BoardH.softGlow. */
    var gGlow = RD.BoardH.softGlow(ids.glow, 'currentColor');   // recoloured by the gradient's own `color`: one write, not four

    // ---- geometry ----
    var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', INNER = '#0b141b', STEEL = '#7d92a0', STEEL2 = '#5d7383';
    var cx = 210;
    var outer = 'M110,112 A100 82 0 0 1 310,112 L310,318 L299,352 L299,462 A89 84 0 0 1 121,462 L121,352 L110,318 Z';
    var inner = 'M122,112 A88 71 0 0 1 298,112 L298,316 L288,349 L288,462 A78 73 0 0 1 132,462 L132,349 L122,316 Z';
    var tubeSheetY = 436, sheetH = 15;
    // Tube legs end INSIDE the tube sheet, never below it — they used to run to y=470, deep into
    // the channel-head reservoirs, which read as extra water column ("the U-tubes go deep into
    // the bottom reservoirs", #509 item 8). The sheet's flow holes carry the colour on through it.
    var legBot = tubeSheetY + 8;
    // Whole-vessel WIDE-range water column: wide 0 % = tube sheet, 100 % = up in the dome.
    var waterBot = tubeSheetY - 1, waterTopFull = 48;
    function fullY(wr) { return waterBot - (clampN(wr, 0, 100) / 100) * (waterBot - waterTopFull); }
    // The narrow (working) range is a zoomed window of the wide scale — MUST match the
    // engine's sg_level_wide mapping (pwr_engine.js SG_WR_LO/HI): narrow 0–100 % ⇒ wide
    // SG_WR_LO..SG_WR_HI. The gauge is physically placed over that window so its marker
    // (narrow level) lines up with the wide-range water surface it zooms into.
    var SG_WR_LO = 30, SG_WR_HI = 75;
    // U-tube bundle height is PINNED to the engine's SG dryout threshold — pwr_config.js
    // sg_dryout_wide_pct = 30 % wide, which equals SG_WR_LO (narrow 0 %). The tallest
    // U-bend apex sits at that wide-range level, so the animated water surface reaches the
    // tube tops exactly as the engine begins tube-bundle uncovery (heat transfer collapse).
    // Below it the tubes progressively emerge — the dryout the operator sees IS the dryout
    // the engine models. bendY = where the straight legs end and the bends arc up to the top.
    // FOUR tubes, not five, and each one fatter *(OWNER DIRECTIVE, 2026-08-04: "Make the SG
    // u-tubes largeer to more easily see the flow. remove one tube if needed.")*, #350 item 11.
    // The primary-flow dashes inside them were 1.6 px on a 4 px tube — invisible at board
    // scale, which is the whole complaint. `tubeMaxR` STAYS 62: it sets bendY, and bendY is
    // pinned to the engine's SG dryout threshold (see below), so widening the bundle would
    // move the water surface off the level at which the engine actually uncovers the tubes.
    var tubeRadii = [17, 32, 47, 62], tubeMaxR = 62;
    var tubeTopY = fullY(SG_WR_LO);                                   // outer bend apex = 30 % wide (= gBot)
    var bendY = tubeTopY + tubeMaxR;
    var bundleTopY = tubeTopY - 6, bundleBoxH = tubeSheetY - bundleTopY;   // glow bounds (enclose the bends)

    // ---- defs (dynamic stops kept as refs) ----
    ['sheet', 'plate', 'head', 'deep'].forEach(function (k) { ids[k] = env.uid('sg' + k); });
    function grad(id, v, st) { return h('linearGradient', { id: id, x1: v[0], y1: v[1], x2: v[2], y2: v[3] }, st.map(function (q) { return h('stop', { offset: String(q[0]), stopColor: q[1] }); })); }
    var waterStops = [h('stop', { offset: '0' }), h('stop', { offset: '1' })];
    var steamGrad = h('linearGradient', { id: ids.steam, x1: '0', y1: '0', x2: '0', y2: '1' },   // the pipes' own steam (std_pipe STEAM)
      h('stop', { offset: '0', stopColor: 'currentColor', stopOpacity: 1 }), h('stop', { offset: '1', stopColor: 'currentColor', stopOpacity: 1 }));
    // TWO tube gradients now, both running hot-leg side → cold-leg side (#357). `tube` is the
    // tube BODY and already carries the full-strength fluid colour since #350 item 20 inverted
    // the convention; `tubeDash` carries the colour of the moving streaks: the same water, lit
    // (std_pipe litOf), as in every pipe.
    // The mid stop was a hardcoded '#7a5a9a' purple — a blend that made sense when the legs
    // rendered red and blue, and stale since #237 put them at orange-red and green. Computed
    // from the mean leg temperature now, which is also what the fluid does along the tube.
    var tubeStops = [h('stop', { offset: '0' }), h('stop', { offset: '0.5' }), h('stop', { offset: '1' })];
    var tubeDashStops = [h('stop', { offset: '0.35' }), h('stop', { offset: '0.5' }), h('stop', { offset: '0.65' })];   // over all four tubes at once: every leg, and the bowl under it, wholly on its own side
    var BUB = StdPipe.BUBBLE || '#e8eaeb';   // the pipes' own bubble
    var tubeBubStops = [h('stop', { offset: '0.35', stopColor: BUB }), h('stop', { offset: '0.65', stopColor: BUB })];
    var waterClipRect = h('rect', { x: 124, y: bendY, width: 172, height: waterBot - bendY });
    ids.exit = env.uid('sgexit'); var exitGrad = h('linearGradient', { id: ids.exit, x1: '0', y1: '0', x2: '0', y2: '1' }, h('stop', { offset: '0', stopColor: 'currentColor', stopOpacity: 0.95 }), h('stop', { offset: '1', stopColor: 'currentColor', stopOpacity: 0 }));
    var defs = h('defs', null,
      h('linearGradient', { id: ids.water, x1: '0', y1: '0', x2: '0', y2: '1' }, waterStops),
      steamGrad,
      h('linearGradient', { id: ids.tube, x1: '0', y1: '0', x2: '1', y2: '0' }, tubeStops),
      h('linearGradient', { id: ids.tubeDash, gradientUnits: 'userSpaceOnUse', x1: cx - 62, y1: '0', x2: cx + 62, y2: '0' }, tubeDashStops),
      h('linearGradient', { id: ids.tubeBub, x1: '0', y1: '0', x2: '1', y2: '0' }, tubeBubStops),
      h('clipPath', { id: ids.clip }, h('path', { d: inner })),
      h('clipPath', { id: ids.waterclip }, waterClipRect),
      /* The tube-bundle halo was a solid rect behind an feGaussianBlur (stdDeviation 8) until
       * #613 wave 4; it is a radial-gradient fill grown by 2*stdDeviation now, recoloured
       * through the gradient's `color` rather than by writing the rect's `fill` (RD.BoardH.softGlow).
       * `ids.steamblur`, a second blur def, went with it: it was DEAD — declared here, never
       * referenced by any element, and it had been shipping since the port. */
      grad(ids.sheet, [0, 0, 0, 1], [[0, '#a3b6c2'], [0.3, STEEL], [1, '#4d606d']]),
      grad(ids.plate, [0, 0, 1, 0], [[0, '#c4d3dc'], [0.35, CUTHI], [1, '#546874']]),
      h('linearGradient', { id: ids.head, gradientUnits: 'userSpaceOnUse', x1: 116, y1: 452, x2: 304, y2: 500 }, h('stop', { offset: '0', stopColor: '#647b8a' }), h('stop', { offset: '0.45', stopColor: CUT }), h('stop', { offset: '1', stopColor: '#2f3f4a' })),
      h('radialGradient', { id: ids.deep, gradientUnits: 'userSpaceOnUse', cx: 196, cy: 462, r: 92 }, h('stop', { offset: '0', stopColor: '#ffffff', stopOpacity: 0.13 }), h('stop', { offset: '0.42', stopColor: '#ffffff', stopOpacity: 0 }),
        h('stop', { offset: '0.6', stopColor: '#060a0e', stopOpacity: 0 }), h('stop', { offset: '1', stopColor: '#060a0e', stopOpacity: 0.42 })),
      exitGrad, gGlow.def);

    // ---- shell + secondary side ----
    /* NO CSS TRANSITION on the level elements below (#613 wave 3). These are rewritten on
     * every broadcast, so a 150 ms transition restarts before the previous one finishes and the
     * compositor never goes idle: measured 6-7 running CSSTransitions at EVERY sampled instant
     * and 870 compositor draws per 15 s (60 Hz) against 298 app paints. Removing exactly this
     * set took frames to 339, -61 %. The rule and the gate are in std_pipe.js's tickAnimations
     * comment. */
    var steamRect = h('rect', {
      x: 110, y: 20, width: 200, height: 0, fill: 'url(#' + ids.steam + ')'
    });
    var steamRun = StdPipe.steamFlow(h, [[[180, 250], [180, 110], [186, 76], [206, 52], [206, 20]], [[240, 250], [240, 110], [234, 76], [214, 52], [214, 20]]], 1 / 0.6056);   // from the two risers to the outlet
    var waterRect = h('rect', {
      x: 110, y: waterBot, width: 200, height: tubeSheetY - waterBot,   /* ends at the tube sheet (#509 item 8) */
      fill: 'url(#' + ids.water + ')'
    });
    // Wide <= 0.5 % draws NO water at all (owner playtest 11). `fullY(0)` is `waterBot`, a 5 px
    // strip above the tube sheet, which read as "some water left" at an empty generator.
    var DRY_WIDE = 0.5;
    var surfLine = h('line', { 'data-role': 'sg-surface',
      x1: 122, y1: 0, x2: 298, y2: 0, stroke: '#d6f7ea', strokeWidth: 2.6
    });
    
    var glowRect = h('rect', {
      x: 122, y: bundleTopY - 16, width: 176, height: bundleBoxH + 32, rx: 60,
      fill: gGlow.paint, style: { display: 'none' }
    });
    // the bowl's two halves, each its own shape under the sheet (no clip), 1 unit over the wall's dark line as the clipped ones were
    var hotcRect = h('path', { d: 'M208,446 H132 V462 A78 73 0 0 0 208,535 Z' }), coldcRect = h('path', { d: 'M212,446 H288 V462 A78 73 0 0 1 212,535 Z' });

    /* STEAM IN THE LOWER BOWL, each half to its own leg pipe's fraction (owner, 2026-12-22). With flow: loose bubbles drifting up to
     * the tubes on the hot side and down from them on the cold side, at a third of the pipe's pace (the bowl is the wider). As the flow dies:
     * steam under the tube sheet, water below it, the surface level (RD.BoardH.hollow). */
    var SHEET_BOT = tubeSheetY + sheetH;
    function bowl(side) {
      var a0 = side < 0 ? 206 : 214, a1 = side < 0 ? 132.01 : 287.99, pts = [[a0, SHEET_BOT]], i, x;
      for (i = 0; i <= 24; i++) { x = a0 + (a1 - a0) * Math.sin(i / 24 * Math.PI / 2); pts.push([x, 462 + 73 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 210) / 78, 2)))]); }
      pts.push([a1, SHEET_BOT]);
      var B = { hol: RD.BoardH.hollow(h, StdPipe, pts, side < 0 ? { x: 141, dir: -1, run: 16, y: 499, d: 19.8 } : null), pipe: null };
      B.run = K.flowLine({ points: side < 0 ? [[170, 545], [170, SHEET_BOT - 10]] : [[250, SHEET_BOT - 10], [250, 545]], d: 76, fluid: { bore: '#000000', flow: '#000000' } });
      B.g = h('g', { 'data-role': 'sg-bowl', 'data-no-outline': '1' }, h('g', { clipPath: B.hol.clip }, B.run), B.hol.g);
      B.paint = function (temp, v, strat, flowing) {
        var p = B.pipe || { v: v, strat: strat, moving: flowing, speed: 1 };
        StdPipe.follow(B.run, { flow: '#000000', still: 1, phase: 'water', temp: temp, v: p.v || 0, strat: 0, pool: true, moving: p.moving, speed: (p.speed || 0) * 0.35, rev: p.rev, sys: 'sgbowl' }, true);
        B.hol.paint(temp, p.v || 0, p.strat || 0);
      };
      return B;
    }
    var hotBowl = bowl(-1), coldBowl = bowl(1);
    var outPipe = null, bubEls = [], last = {};   // last: what is drawn, so only a change is written
    // the four tubes: what they share in one colour is one path (edges, shine, streaks, bubbles), so the moving marks are three strokes, not twelve
    var tubeD = tubeRadii.map(function (g) {
      return 'M' + (cx - g) + ',' + legBot + ' L' + (cx - g) + ',' + bendY + ' A' + g + ' ' + g + ' 0 0 1 ' + (cx + g) + ',' + bendY + ' L' + (cx + g) + ',' + legBot;
    }), allD = tubeD.join(' ');
    // steam bubbles, one hot-to-cold gradient: each side shows its own steam fraction. They run with the streaks below (its repeat is set there)
    var bub = h('path', { d: allD, fill: 'none', stroke: 'url(#' + ids.tubeBub + ')', strokeWidth: 0, strokeLinecap: 'round', strokeDasharray: '0.01 13 0.01 10.98', style: { display: 'none' } });
    bubEls.push(bub);
    var tubeGroups = [h('path', { d: allD, fill: 'none', stroke: EDGE, strokeWidth: 10.6 }),
      tubeD.map(function (d) { return h('path', { d: d, fill: 'none', stroke: 'url(#' + ids.tube + ')', strokeWidth: 8.4 }); }),
      h('path', { d: allD, fill: 'none', stroke: '#ffffff', strokeWidth: 1.4, strokeOpacity: 0.28, transform: 'translate(-2,-1)' }), bub];
    /* THE TUBES AS THE FLOW DIES (owner, 2026-12-22: "Does it also show steam in the U-tubes?"): steam collects in the top of the bends
     * and water stands in the legs under it, the hot side to the hot leg's steam fraction and the cold side to the cold leg's, meeting at the
     * top. A DRAWING CHOICE: the engine gives no level in the tubes, only the legs' steam. tubeLevel puts the surface where the steam's
     * share of that side's tube length, all four tubes together, is the fraction. */
    var TUBE_DS = tubeD, TUBE_D = allD;
    function tubeLevel(v) {
      var lo = tubeTopY - 5, hi = tubeSheetY, all = 0, n, y;
      if (v >= 1) return hi + 10;
      tubeRadii.forEach(function (g) { all += g * Math.PI / 2 + tubeSheetY - bendY; });
      for (n = 0; n < 24; n++) {
        y = (lo + hi) / 2; var got = 0;
        tubeRadii.forEach(function (g) { got += y >= bendY ? g * Math.PI / 2 + y - bendY : g * Math.acos(Math.min(1, (bendY - y) / g)); });
        if (got < v * all) lo = y; else hi = y;
      }
      return y;
    }
    var tubeClip = env.uid('sgtc'), tubeSteam = [cx - 80, cx].map(function (x) { return h('rect', { x: x, y: tubeTopY - 10, width: 80, height: 0 }); });
    var stood = [0, 1, 2].map(function (i) { return i ? [h('stop', { offset: '0.5' }), h('stop', { offset: '0.5' })] : [h('stop', { offset: '0' }), h('stop', { offset: '1' }), h('stop', { offset: '0.5' })]; });   // water, steam and the shine on them, [hot, cold]: each side its own colour and strength; the water runs from one to the other round the bend, as the tube's own colour does (its third stop: the top)
    var stoodId = [env.uid('sgsw'), env.uid('sgss'), env.uid('sgsh')];
    var tubeStood = h('g', { 'data-role': 'sg-tubes-settled', 'data-no-outline': '1', style: { display: 'none' } },
      stood.map(function (st, i) { return h('linearGradient', i ? { id: stoodId[i], gradientUnits: 'userSpaceOnUse', x1: cx - 80, y1: 0, x2: cx + 80, y2: 0 } : { id: stoodId[i], x1: '0', y1: '0', x2: '1', y2: '0' }, i ? st : [st[0], st[2], st[1]]); }),
      h('clipPath', { id: tubeClip }, tubeSteam),
      TUBE_DS.map(function (d) { return h('path', { d: d, fill: 'none', stroke: 'url(#' + stoodId[0] + ')', strokeWidth: 8.4 }); }),
      h('g', { clipPath: 'url(#' + tubeClip + ')' }, h('path', { d: TUBE_D, fill: 'none', stroke: 'url(#' + stoodId[1] + ')', strokeWidth: 8.4 })),
      h('path', { d: TUBE_D, fill: 'none', stroke: 'url(#' + stoodId[2] + ')', strokeWidth: 1.4, transform: 'translate(-2,-1)' }));
    // the tube sheet's flow holes, one per tube leg: a hot group and a cold group, recoloured with the legs
    function holes(side) {
      return h('g', null, tubeRadii.map(function (g) { return h('rect', { x: cx + side * g - 4, y: tubeSheetY + 0.8, width: 8, height: sheetH - 1.6 }); }));
    }
    var hotHoles = holes(-1), coldHoles = holes(1);

    // ---- secondary-side internals (static) ----
    function bar(x, y, w, hh, f, rx) { return h('rect', { x: x, y: y, width: w, height: hh, fill: f, stroke: EDGE, strokeWidth: 0.8, rx: rx || 0 }); }
    function wire(d, c, w) { return h('path', { d: d, fill: 'none', stroke: c, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' }); }
    // dryer bank under the outlet. The board writes the steam temperature and pressure in the dome BELOW it, on the plate.
    var chev = '';
    for (var ci = 0; ci < 7; ci++) chev += 'M' + (156 + ci * 18) + ',60 l7,9 l-7,9 ';
    var dryers = h('g', null, wire(chev, STEEL, 3.2), bar(146, 54, 128, 4, STEEL2));
    // the shroud around the bundle, closing up to the two separator risers the steam leaves by
    var shroudD = 'M139,428 L139,316 L161,288 L161,250 L259,250 L259,288 L281,316 L281,428', RISERS = [180, 240];
    var internals = h('g', null,
      RISERS.map(function (x) {
        return [wire('M' + (x - 13) + ',250 V186 M' + (x + 13) + ',250 V186', CUTHI, 2), bar(x - 17, 181, 34, 5, STEEL, 1.5),
          wire('M' + (x - 9) + ',238 q9,-10 18,0', '#c4d3dc', 2.4)];
      }),
      wire(shroudD, EDGE, 5), wire(shroudD, STEEL, 2.8));
    // feed ring in section, and its inlet stub
    var feedRing = h('g', { 'data-role': 'sg-feed-ring', fill: STEEL2, stroke: EDGE, strokeWidth: 1.4 }, 
      [131, 289].map(function (x) { return h('circle', { cx: x, cy: 267.7, r: 7 }); }));

    var bubbleGroup = h('g', { clipPath: 'url(#' + ids.waterclip + ')' });

    /* THE FEED WATER LEAVING THE RING (owner, 2026-12-28: "the water motion indications should fan out into the SG and fade out so it looks like they are
     * feeding into it. at low SG levels the water should realisticly go into the SG."). It leaves over the top of the ring by short hooks (Ginna UFSAR ch 10,
     * ML20339A040: "J-tubes which discharge from the top of the feed ring") into the gap between shell and shroud, never through the shroud.
     * One way for each side: up the hook, down through the steam to the surface if the ring is dry, then spreading and dying out in the water.
     * Under water the marks slow down and the water keeps the feed's colour for a little way. HEIGHT, sourced: ML20339A013 5.4.2, "just above the top of the U-tubes".
     * Not drawn: the water that goes round, down the gap and in under the shroud. The model has no such flow (pwr2_sg.js), and in the gap, 4 px wide, it cannot be read.
     * The marks are the pipe's own (comets), on the pipe's clock; the falling part is stretched, so they run faster and longer there. */
    var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic), RING = [131, 267.7], MOUTH = [143.5, 262], feed = null;
    function ss(a, b, x) { x = clampN((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
    function at(P, y) { for (var i = 1; i < P.length - 1 && P[i][1] < y; i++); var a = P[i - 1], b = P[i]; return a[0] + (b[0] - a[0]) * clampN((y - a[1]) / (b[1] - a[1]), 0, 1); }
    var SHELL = [[122, 250], [122, 316], [132, 349], [132, 440]], SHROUD = [[161, 250], [161, 288], [139, 316], [139, 440]], FALL = [[143.5, 262], [143.5, 290], [135.6, 314], [135.6, 440]];
    function feedWater() {
      var F = { state: null, frac: null, a: 0, dry: false, y: null, col: '', lines: [] }, id = env.uid('sgfeed'), HOOK = 'M131,262 V258 A6.25 6.25 0 0 1 143.5 258 V262';
      function both(f) { return [h('g', null, f(0)), h('g', { transform: 'translate(420 0) scale(-1 1)' }, f(1))]; }
      function ramp(k) { return h('linearGradient', { id: id + k, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: 250, y2: 340 }, [0, 0.1, 0.45, 1].map(function (o) { return h('stop', { offset: o }); })); }
      var gP = ramp('p'), gM = ramp('m'), stops = [gP, gM].map(function (g) { return [].slice.call(g.childNodes); });
      var plume = [], strand = [], marks = [], rings = [];
      F.under = h('g', { 'data-role': 'sg-feed-plume', 'data-no-outline': '1' }, gP, gM, both(function (i) { return plume[i] = h('path', { fill: 'url(#' + id + 'p)' }); }));
      F.hooks = h('g', { 'data-role': 'sg-feed-hooks', fill: 'none' }, both(function () { return [[6.6, EDGE], [5, STEEL2], [2.6, STEEL2]].map(function (q, k) { var e = h('path', { d: HOOK, stroke: q[1], strokeWidth: q[0] }); if (k === 2) (F.bores = F.bores || []).push(e); return e; }); }));
      F.fall = h('g', { 'data-role': 'sg-feed-fall', 'data-no-outline': '1', fill: 'none' }, both(function (i) {
        rings[i] = [0, 1].map(function () { return h('ellipse', { stroke: '#d6f7ea', strokeWidth: 1.6 }); });
        return [strand[i] = h('path', { strokeLinejoin: 'round' }), rings[i]]; }));
      F.over = h('g', { 'data-role': 'sg-feed-marks', 'data-no-outline': '1' }, both(function (i) { return marks[i] = h('path', { d: 'M0 0', fill: 'url(#' + id + 'm)' }); }));
      function hide(e, v) { v = v ? '' : 'none'; if (e.style.display !== v) e.style.display = v; }
      // the ways, for where the surface stands and how much comes in
      F.lay = function () {
        var s = lastS || 0.95, y0 = F.dry ? Math.max(MOUTH[1], F.y) : MOUTH[1], wet = F.y < waterBot, D = 42 + 60 * F.a, x0 = at(FALL, y0), k = [y0, F.a, wet, s].join();
        if (k === F.laid) return; F.laid = k;
        F.y0 = y0; F.wet = wet; F.x0 = x0;
        var up = [RING.slice(), [131, 258], [132.7, 253.7], [137.2, 251.7], [141.7, 253.7], [143.5, 258], MOUTH.slice()], n = up.length, y;
        for (y = MOUTH[1] + 6; y < y0; y += 6) up.push([at(FALL, y), y]);
        if (y0 > MOUTH[1] + 0.5) up.push([x0, y0]);
        F.lines = [[0.5, 1, 0], [0.16, ss(0.1, 0.3, F.a), 31], [0.86, ss(0.35, 0.7, F.a), 17], [0.5, F.dry ? 1 : 0, 25]].filter(function (q, i) { return !i || q[1] > 0.02; }).map(function (q) {
          var pts = up.slice(), mid = q[0] === 0.5, more = mid && q[2], g = up.map(function (e, j) { return !mid ? 0 : j < n ? (more ? 0 : 0.85) : 0.72; })   /* `more`: twice as many marks while it falls, or a short fall stands empty half the time */, d, i, X = function (t, yy, d) { var a = at(SHELL, yy), b = at(SHROUD, yy), m = Math.min(3.8, (b - a) * 0.4); a += m; b -= m; return x0 + (a + (b - a) * t - x0) * ss(0, 0.6 * D, d); };
          if (wet) for (d = 4; d <= D; d += 4) {
            var yy = Math.min(waterBot - 1, y0 + d), x = X(q[0], yy, d);
            pts.push([x, yy]);   // a side line is drawn from where it stands clear of the middle one, on a beat of its own
            g.push((mid ? 1 : q[1] * ss(1.5, 5, Math.abs(x - X(0.5, yy, d)))) * (more ? 1 - ss(0, 10, d) : 1 - ss(0.4 * D, D, d)));
          }
          var L = StdPipe.measure(pts, g), c = [0];
          for (i = 1; i < pts.length; i++) c.push(c[i - 1] + (L.c[i] - L.c[i - 1]) * (i < n ? 1 : i < up.length ? 1 / (1.2 + 0.8 * Math.min(1, (pts[i][1] - MOUTH[1]) / 90)) : 1 + 1.4 * (pts[i][1] - y0) / D));
          L.c = c; L.L = c[c.length - 1]; L.bent = true; L.off = q[2]; return L;
        });
        var walls = 'M' + [0, 1, 2, 3, 4, 5, 6].map(function (j) { var q = y0 - (F.dry ? 0 : 7) + (D + 7) * j / 6; return at(SHELL, q) + ',' + q.toFixed(1); }).concat([6, 5, 4, 3, 2, 1, 0].map(function (j) { var q = y0 - (F.dry ? 0 : 7) + (D + 7) * j / 6; return at(SHROUD, q).toFixed(1) + ',' + q.toFixed(1); })).join(' L') + ' Z';
        plume.forEach(function (e) { e.setAttribute('d', walls); });
        [[gP, y0 - (F.dry ? 1 : 7), y0 + D], [gM, y0 - 8, y0 + D]].forEach(function (q) { q[0].setAttribute('y1', q[1].toFixed(1)); q[0].setAttribute('y2', q[2].toFixed(1)); });
        [F.dry ? 0.8 : 0, 0.85, 0.42, 0].forEach(function (o, i) { stops[0][i].setAttribute('stop-opacity', o); });
        [1, 1, 0.8, 0].forEach(function (o, i) { stops[1][i].setAttribute('stop-opacity', o); });
        var d = 'M' + up.slice(n - 1).map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' L');
        strand.forEach(function (e) { e.setAttribute('d', d); e.setAttribute('stroke-width', (3.6 + 3.4 * Math.sqrt(F.a)).toFixed(1)); });
        rings.forEach(function (q) { q.forEach(function (e) { e.setAttribute('cx', x0.toFixed(1)); e.setAttribute('cy', y0.toFixed(1)); }); });
        hide(F.fall, F.dry); rings.forEach(function (q) { q.forEach(function (e) { hide(e, wet); }); }); hide(F.under, wet);
      };
      F.paint = function (feedC, temp) {   // the pipe's own colour, so ring, hooks and pipe are one water
        if (feedC == null && !F.state) return; var c = F.state && F.state.bore || StdPipe.phaseTempColor('water', feedC).bore, w = StdPipe.phaseTempColor('water', temp).bore, k = c + w; if (k === F.col) return; F.col = k;
        stops[0].forEach(function (e) { e.setAttribute('stop-color', c); });
        stops[1].forEach(function (e, i) { e.setAttribute('stop-color', StdPipe.markOf(i < 2 ? c : w)); });
        strand.concat(F.bores).forEach(function (e) { e.setAttribute('stroke', c); }); feedRing.setAttribute('fill', c);
      };
      /* level, and how much: `dry` is held over 6 units of level, so a surface standing at the hooks does not flicker between the two */
      F.set = function (y, frac) {
        var a = clampN(frac == null ? (F.state && F.state.speed) || 0 : frac, 0, 1); if (F.frac == null || Math.abs(a - F.a) > 0.03 || (a === 0) !== (F.a === 0)) F.a = a; F.frac = a;
        if (F.y == null || Math.abs(y - F.y) >= 0.4) F.y = y;
        F.dry = F.dry ? F.y > MOUTH[1] + 1 : F.y > MOUTH[1] + 7;
        F.lay(); F.ride();
      };
      F.ride = function (ms) {
        if (ms != null) F.ms = ms;
        var q = F.state, len = q && q.phase === 'water' && !q.rev && !(q.v > 0.5) ? StdPipe.tailOf(q.sys) : 0, on = len > 0.3 && F.y != null, s = lastS || 0.95;
        [F.under, F.fall, F.over].forEach(function (e, i) { hide(e, on && (i !== 1 || F.dry) && (i || F.wet)); });
        if (on) {
          var op = Math.min(1, len / 6).toFixed(2); if (op !== F.op) { F.op = op; [F.under, F.fall].forEach(function (e) { e.setAttribute('opacity', op); }); }
          var L = StdPipe.lane(NOZ['fw-in'].flow.els().flow, 0), dist = (FW[0] - 289) * s, head = 20 - dist;
          if (L) { var in0 = L.at + 6; head = (Math.hypot(L.first[0] - FW[0] * s, L.first[1] - FW[1] * s) < 3 ? in0 : L.len - in0) - dist; }
          var d = ''; F.lines.forEach(function (l) { d += StdPipe.comets(l, head + l.off, 1, len, 0, 0, 1 / s); }); marks.forEach(function (e) { e.setAttribute('d', d || 'M0 0'); });
          if (F.dry && F.wet) { var p0 = (F.ms || 0) / 1100, most = Math.min(15, F.x0 - at(SHELL, F.y0) + 2); rings.forEach(function (r) { r.forEach(function (e, i) { var p = (p0 + i / 2) % 1, x = 2 + (most - 2) * p; e.setAttribute('rx', x.toFixed(1)); e.setAttribute('ry', (x * 0.26).toFixed(1)); e.setAttribute('opacity', (0.9 * (1 - p) * Math.min(1, 0.45 + F.a)).toFixed(2)); }); }); }
        }
      };
      return F;
    }

    /* THE FOUR CONNECTIONS, one family (RD.BoardH.neck), each bore painted from the pipe bolted to it. The hot leg comes in at the side of
     * the bowl and the cold leg leaves by its floor: there is no room beside the shell for a mirror image (the AFW panel, 1092 on the
     * stage). The flanges stand clear of the shell so that a neck shows; all four on a whole stage px at the board's size. */
    var HOT = [107, 499], COLD = [251.3, 553.3], ST = [210, 20], FW = [322.3, 267.7], BORE = 19.8, SMALL = 13.2;   // 12 and 8 canvas px at the board's 0.606
    function ellX(a, b, y) { return a * Math.sqrt(Math.max(0, 1 - Math.pow((y - 462) / b, 2))); }
    function ellY(a, b, x, r) { return b * Math.sqrt(Math.max(0, 1 - Math.pow((x - cx) / a, 2))) + r; }
    var NZ = [
      { id: 'hot-in', at: HOT, to: [160, 499], d: 12, art: { dir: 'left', d: BORE, flare: 9, skin: function (n) { return cx - ellX(89, 84, 499 + n) - HOT[0]; }, inner: function (n) { return cx - ellX(78, 73, 499 + n) - HOT[0]; } } },
      { id: 'cold-out', at: COLD, to: [COLD[0], 505], d: 12, art: { dir: 'down', d: BORE, flare: 9, skin: function (n) { return COLD[1] - ellY(89, 84, COLD[0] + n, 462); }, inner: function (n) { return COLD[1] - ellY(78, 73, COLD[0] + n, 462); } } },
      { id: 'steam-out', at: ST, to: [210, 60], d: 8, art: { dir: 'up', d: SMALL, flare: 9, skin: function (n) { return ellY(-100, -82, cx + n, 112) - ST[1]; }, reach: 21.4, inner: function (n) { return ellY(-88, -71, cx + n, 112) - ST[1]; } } },
      { id: 'fw-in', at: FW, to: [276, FW[1]], d: 8, art: { dir: 'right', d: SMALL, flare: 9, reach: FW[0] - 289, skin: function () { return FW[0] - 310; }, inner: function () { return FW[0] - 298; } } }], NOZ = {};
    NZ.forEach(function (q) {
      q.art = RD.BoardH.neck(h, Object.assign({ x: q.at[0], y: q.at[1], u: BORE / 12, fill: q.d === 12 ? 'url(#' + ids.head + ')' : CUT }, q.art));
      q.bore = h('rect', q.art.box); q.flow = RD.BoardH.nozzle(h, StdPipe, K, q.bore, q.d, true); NOZ[q.id] = q;
    });
    var hotNz = NOZ['hot-in'].flow, coldNz = NOZ['cold-out'].flow;
    // the leg pipes' bubbles go on through the mouths of the bowl and lose themselves among its own (RD.BoardH.carry; new board)
    var bowlGo = [['hot-in', hotNz], ['cold-out', coldNz]].map(function (q) { var G = RD.BoardH.carry(h, StdPipe, { nz: q[1], clip: 'url(#' + env.uid('sggo') + ')', role: 'sg-mouth-bubbles' }); G.set({ on: true, share: function (z) { return 1 - StdPipe.smooth(6, 34, z); } }); return G; });
    function placeGo(s) { bowlGo[0].place(s, [{ p: [HOT, [HOT[0] + 40, 499], [162, 494], [174, 482], [180, 462]], mouth: 142.7 - HOT[0] }]); bowlGo[1].place(s, [{ p: [COLD, [COLD[0], 516], [249, 498], [244, 480], [240, 458]], mouth: COLD[1] - 523.9, level: false }]); }

    /* THE COOLANT'S WAY THROUGH (owner, 2026-12-23: "the bottom water area of the SG (with flow) need work"; "The flow in the reactor looks
     * good ... Can we implement that look for the rest of the plant?"): four streams, one a tube, in at the hot flange, spreading in the
     * bowl, up through the sheet, over the bend, down, gathering, out at the cold flange. Each is ONE path from flange to flange, so its
     * streaks cross the sheet and the mouths without a break. They are the pipes' streaks (std_pipe STREAK, two lines of them) on the loop's
     * own clock: its measured flow, its direction, still when it stops. Every path's repeat is stretched a little (tie) so that its streaks
     * meet the pipes' at BOTH flanges. Water gives way to bubbles as in the pipes (the gradient's opacity). */
    var WAY = [   // by tube, innermost first: [line of the hot pipe, line of the cold pipe], the way in after the mouth, the way out before the other
      { g: 17, l: [1, 1], into: function (y) { return 'L128,' + y + ' C150,' + y + ' 154,523 172,522 C187,521 193,505 193,462'; }, out: function (x) { return 'C227,492 ' + x + ',496 ' + x + ',530'; } },
      { g: 32, l: [1, 0], into: function (y) { return 'L128,' + y + ' C160,' + y + ' 178,500 178,462'; }, out: function (x) { return 'C242,484 ' + x + ',494 ' + x + ',522'; } },
      { g: 47, l: [0, 1], into: function (y) { return 'L128,' + y + ' C152,' + y + ' 163,488 163,462'; }, out: function (x) { return 'C257,484 ' + x + ',494 ' + x + ',522'; } },
      { g: 62, l: [0, 0], into: function (y) { return 'L124,' + y + ' C141,' + y + ' 148,482 148,462'; }, out: function (x) { return 'C273,500 ' + x + ',500 ' + x + ',534'; } }];
    var streams = h('g', { fill: 'url(#' + ids.tubeDash + ')', 'data-role': 'sg-streams', 'data-no-outline': '1' });
        var stream = h('path', { d: 'M0 0' }); streams.appendChild(stream);
    var legs = {}, dryWet = [1, 1], fit = null, lastS = null;
    // a path's points, from its own commands (no layout read): M, L, C and the bend's half circle
    function pointsOf(d) {
      var out = [];
      d.replace(/([MLCA])([^MLCA]*)/g, function (_, c, t) {
        var n = t.trim().split(/[\s,]+/).map(Number), e = n.slice(-2), at = out[out.length - 1], i, m, k;
        if (c === 'M') out.push(e);
        if (c === 'L') for (m = Math.max(1, Math.ceil(Math.hypot(e[0] - at[0], e[1] - at[1]) / 10)), i = 1; i <= m; i++) out.push([at[0] + (e[0] - at[0]) * i / m, at[1] + (e[1] - at[1]) * i / m]);
        if (c === 'A') for (i = 1; i <= 18; i++) { k = Math.PI * i / 18; out.push([at[0] + n[0] - n[0] * Math.cos(k), at[1] - n[0] * Math.sin(k)]); }
        if (c === 'C') for (i = 1; i <= 14; i++) { k = i / 14; var u = 1 - k; out.push([0, 1].map(function (m) { return u * u * u * at[m] + 3 * u * u * k * n[m] + 3 * u * k * k * n[2 + m] + k * k * k * n[4 + m]; })); }
      });
      return out;
    }
    // where line i of the pipe's streaks crosses that flange (drawing units), and how far in from it a streak stands now (canvas px)
    function crossing(id, i) {
      var q = NOZ[id], L = legs[id] && StdPipe.lane(q.flow.els().flow, i), s = lastS || 0.95;
      if (!L) { var o = StdPipe.LANES[i][0] * BORE; return { p: id === 'hot-in' ? [HOT[0], HOT[1] + o] : [COLD[0] + o, COLD[1]], at: StdPipe.LANES[i][1] }; }
      var here = Math.hypot(L.first[0] - q.at[0] * s, L.first[1] - q.at[1] * s) < 3;
      return { p: (here ? L.a : L.b).map(function (v) { return +(v / s).toFixed(2); }), at: here ? L.at : L.len - L.at };
    }
    // fit the four paths to the pipes on both flanges: once a layout, and when the loop starts, stops or turns round
    function tie() {
      var s = lastS || 0.95, both = legs['hot-in'] && legs['cold-out'], H = [0, 1].map(function (i) { return crossing('hot-in', i); }), C = [0, 1].map(function (i) { return crossing('cold-out', i); }), run = legs['hot-in'];
      var way = run && run.rev ? -1 : 1, on = run ? !!run.moving : last.showFlow !== false;
      var key = [s, on, way, !!both].concat(H.concat(C).map(function (q) { return q.p.join(); }), [0, 1].map(function (i) { return Math.round((((H[i].at + C[i].at) % 50) + 50) % 50); })).join('|');
      if (key === (fit && fit.key)) { fit.now = H; ride(); return; }
      fit = { key: key, way: way, on: on, now: H };
      WAY.forEach(function (w) {
        var a = H[w.l[0]], b = C[w.l[1]], L = cx - w.g, R = cx + w.g, into = 'M' + a.p + ' ' + w.into(a.p[1]), out = w.out(b.p[0]) + ' L' + b.p;
        var d = into + ' L' + L + ',' + bendY + ' A' + w.g + ' ' + w.g + ' 0 0 1 ' + R + ',' + bendY + ' L' + R + ',462 ' + out, way0 = pointsOf(d), len = StdPipe.measure(way0).L, n = len * s / 50;
        if (both) { var f = (a.at + b.at) / 50; n = Math.max(1 + f - Math.floor(f), Math.round(n - f) + f); }   // whole repeats between the two pipes' own streaks
        w.k = len / n / 50; w.len = len;
        w.pts = way0;
      });
      // two tubes share each line of the pipe at each end: one carries the marks there, the other's grow as it parts from it
      WAY.forEach(function (w, i) {
        var g = w.pts.map(function () { return 1; }), half = w.pts.length / 2;
        WAY.forEach(function (q, j) { if (j <= i) return; [0, 1].forEach(function (e) { if (q.l[e] !== w.l[e]) return; StdPipe.apart(w.pts, q.pts, 4 / s).forEach(function (v, n) { if (e ? n > half : n < half) g[n] = Math.min(g[n], v); }); }); });
        w.line = StdPipe.measure(w.pts, g);
      });
      var P = 25 / s; bub.setAttribute('stroke-dasharray', [0.01, 0.36 * P, 0.01, 0.27 * P, 0.01, 0.37 * P - 0.03].map(function (v) { return v.toFixed(3); }).join(' '));
      ride();
    }
    // on the pipes' beat: every streak to where the hot pipe's stand now
    function ride() {
      var len = StdPipe.tailOf('primary'), d = '';   // the loop's own rate: as in its pipes
      streams.style.visibility = len > 0.3 && (fit.on || legs['hot-in']) ? '' : 'hidden';
      if (len > 0.3) { WAY.forEach(function (w) { d += StdPipe.comets(w.line, fit.now[w.l[0]].at, fit.way, len, 0, 0, 1 / (lastS || 0.95), w.k); }); stream.setAttribute('d', d || 'M0 0'); }
      if (bub.style.display !== 'none') bub.setAttribute('stroke-dashoffset', (-(fit.now[0].at % 25) / (lastS || 0.95)).toFixed(2));
    }
    function paintStreams() { streams.style.display = dryWet[0] + dryWet[1] > 0 ? '' : 'none'; if (!legs['hot-in']) tie(); }
    var offBeat = StdPipe.beat(function (ms) {
      if (feed && svg.isConnected) feed.ride(ms);
      if (svg.isConnected) bowlGo.forEach(function (G) { G.ride(); });
      if (!fit || !legs['hot-in'] || !svg.isConnected || (!fit.on && streams.style.visibility === 'hidden')) return;
      fit.now = [0, 1].map(function (i) { return crossing('hot-in', i); }); ride();
    });

    if (NEW) feed = feedWater();
    // ---- the flanges, scale-compensated ----
    var connsGroup = h('g', null);
    function rebuildConns() {
      var s = lastS || 0.95;
      connsGroup.setAttribute('transform', 'scale(' + (1 / s).toFixed(4) + ')');
      clearEl(connsGroup);
      NZ.forEach(function (q) {
        q.flow.place(s, [q.at, q.to]);
      });
      placeGo(s);
      tie();
    }
    rebuildConns();

    // NARROW-RANGE level gauge — the working range, physically spanning the wide-range
    // SG_WR_LO..SG_WR_HI window on the vessel so the marker (narrow level) lines up with
    // the wide-range water surface. gTop = narrow 100 %, gBot = narrow 0 %. Zones match the
    // PWR SG-level setpoints (pwr_control.js): red = trip (lo-lo 17 % scram / hi 90 % P-14),
    // yellow = alarm (low 30 % / high 75 %), green = normal band.
    var gx = 88, gw = 15, gTop = fullY(SG_WR_HI), gBot = fullY(SG_WR_LO), gH = gBot - gTop;
    function pctY(pct) { return gBot - (clampN(pct, 0, 100) / 100) * gH; }
    var zones = [[0, 17, '#ef4d2e'], [17, 30, '#f0a53b'], [30, 75, '#43d17a'], [75, 90, '#f0a53b'], [90, 100, '#ef4d2e']];
    var gEls = [h('rect', { x: gx - 2, y: gTop - 2, width: gw + 4, height: gH + 4, rx: 4, fill: '#0b1119', stroke: '#25333e', strokeWidth: 1 })];
    zones.forEach(function (z) {
      gEls.push(h('rect', { x: gx, y: pctY(z[1]), width: gw, height: pctY(z[0]) - pctY(z[1]), fill: z[2], opacity: 0.85 }));
    });
    [0, 25, 50, 75, 100].forEach(function (pct) {
      gEls.push(h('line', { x1: gx + gw, y1: pctY(pct), x2: gx + gw + 4, y2: pctY(pct), stroke: '#5b93b8', strokeWidth: 2 }));
    });
    var markerGroup = h('g', null,   /* no transition — broadcast-cadence transform, #613 */
      h('polygon', { points: (gx - 2) + ',0 ' + (gx - 9) + ',-5 ' + (gx - 9) + ',5', fill: '#eaf4fb', stroke: '#0b1119', strokeWidth: 0.6 }),
      h('line', { x1: gx, y1: 0, x2: gx + gw, y2: 0, stroke: '#eaf4fb', strokeWidth: 1.6 }));
    gEls.push(markerGroup);
    gEls.push(h('text', { x: gx + gw / 2, y: gTop - 10, textAnchor: 'middle', fill: '#5b93b8', fontSize: 10, fontFamily: "'IBM Plex Mono',monospace", letterSpacing: '0.08em' }, 'LVL'));
    // OFF by default on the V2 board (owner, 2026-07-27): SG narrow-range level is a
    // vital-parameter tile in the top strip now, so the strip beside the vessel was a
    // second copy of the same reading crowding the mimic. Kept behind a flag rather than
    // deleted — the vessel cutaway shows WIDE range, so the narrow-range gauge is the only
    // place the trip/alarm zones are drawn, and a layout that drops the tiles wants it back.
    // markerGroup stays live either way; moving a detached node is harmless.
    if (cfg.showGauge !== true) gEls = [];

    // NARROW-RANGE BRACKET on the shell (owner playtest 11). The drawing is the WIDE range, and
    // a narrow reading of 0 % is wide 30 % (SG_WR_LO), i.e. water still stands to the tube
    // apex. Nothing said so, so "0 %" over a part-full vessel read as a bug. Two ticks at the
    // wide heights of narrow 0 and 100 %, on the inside of the left shell wall (outside it the tile strip covers it), in the same mono face as the LVL
    // label. Drawn only when the full gauge strip (which shows the same window) is off.
    var brEls = [];
    if (cfg.showGauge !== true) {
      var brx = 125, brY0 = pctY(0), brY100 = pctY(100);
      var brTxt = { fill: '#d3e6f2', stroke: INNER, strokeWidth: 3.4, style: { paintOrder: 'stroke' }, fontSize: 15, fontWeight: 600, fontFamily: "'IBM Plex Mono',monospace", letterSpacing: '0.04em', textAnchor: 'start' };
      brEls.push(h('line', { x1: brx, y1: brY100, x2: brx, y2: brY0, stroke: '#5b93b8', strokeWidth: 2 }));
      brEls.push(h('line', { x1: brx - 2, y1: brY0, x2: brx + 9, y2: brY0, stroke: '#8fb8d4', strokeWidth: 2.4 }));
      brEls.push(h('line', { x1: brx - 2, y1: brY100, x2: brx + 9, y2: brY100, stroke: '#8fb8d4', strokeWidth: 2.4 }));
      brEls.push(h('text', Object.assign({ x: brx + 12, y: brY0 + 6 }, brTxt), '0'));
      /* under its tick, not beside it: the board's SG pressure reading sits just above, and its HI box covered it (2026-12-22) */
      brEls.push(h('text', Object.assign({ x: brx + 5, y: brY100 + 23.5 }, brTxt), '100'));
      brEls.push(h('text', Object.assign({ x: brx + 12, y: (brY0 + brY100) / 2 + 6 }, brTxt), 'NR'));
      brEls = RD.BoardH.skins(brEls, INNER).concat(brEls);
    }

    var PLATE = Array.isArray(cfg.readingPlate) ? cfg.readingPlate : [142, 73, 141, 81];   // a board that sets its readings elsewhere hands the place over
    // ---- root svg (tight, controls-hidden viewBox crop) ----
    var svg = h('svg', {
      viewBox: '69 20 244 535', preserveAspectRatio: 'xMidYMid meet',
      style: { width: '100%', height: '100%', overflow: 'visible', display: 'block' }
    },
      defs,
      h('path', { d: outer, fill: CUT, stroke: CUTHI, strokeWidth: 1.8 }),
      h('path', { d: 'M122,444 V462 A88 83 0 0 0 298,462 V444 Z', fill: 'url(#' + ids.head + ')' }),   // the head's steel, lit from the left
      NZ.map(function (q) { return q.art.steel; }),
      h('path', { d: inner, fill: INNER, stroke: EDGE, strokeWidth: 2 }),
      NZ.slice(0, 3).map(function (q) { return [q.bore, q.flow.g]; }),   // under the bowl's water, so there is one body of water at the mouth
      h('g', { clipPath: 'url(#' + ids.clip + ')', 'data-no-outline': '1' }, steamRect, steamRun, waterRect),
      h('g', { 'data-no-outline': '1' }, hotcRect, coldcRect, hotBowl.g, coldBowl.g, bowlGo.map(function (G) { return G.g && [h('clipPath', { id: G.clip.slice(5, -1) }, h('path', { d: 'M132,446 V462 A78 73 0 0 0 288,462 V446 Z' })), G.g]; }),
        h('path', { d: 'M132,446 V462 A78 73 0 0 0 288,462 V446 Z', fill: 'url(#' + ids.deep + ')' }),   // depth: light under the sheet, dark round the bottom
        null),
      h('path', { d: 'M203.4,40 H216.6 L226,54 H194 Z', fill: 'url(#' + ids.exit + ')' }), NOZ['steam-out'].art.light,   // steam gathering to the outlet
      dryers,
      glowRect,
      // tube support plates
      [352, 380, 408].map(function (y) { return bar(141, y, 138, 5, STEEL2); }),
      tubeGroups, tubeStood,
      // the tube sheet spans wall to wall — an earlier one left an ~8 px water-painted gap
      // each side and "looked like water can pass by it" (#509 item 8)
      // a forging: a ring of it stands in the shell on both sides
      h('path', { d: 'M121,431 H133 V456 H121 Z M287,431 H299 V456 H287 Z', fill: 'url(#' + ids.sheet + ')', stroke: EDGE, strokeWidth: 1.2 }),
      h('rect', { x: 131, y: tubeSheetY, width: 158, height: sheetH, fill: 'url(#' + ids.sheet + ')', stroke: EDGE, strokeWidth: 1.6 }),
      hotHoles, coldHoles,
      NZ.slice(0, 2).map(function (q) { return q.art.light; }),
      streams,
      h('path', { d: 'M206,' + SHEET_BOT + ' H214 V527 L219,535.5 H201 L206,527 Z', fill: 'url(#' + ids.plate + ')', stroke: EDGE, strokeWidth: 1.3, strokeLinejoin: 'round' }),   // the divider plate and its foot
      // ONE clip, a rectangle: the water, from its surface down. The bubbles climb only under the two risers (x 167 to 253), where
      // the dome stands above y 50, so the surface held at 50 keeps every one of them inside the shell; the shell's own outline as a second
      // clip was a curve worked out again for each of them in every paint (2026-12-23).
      bubbleGroup,
      internals, feed && feed.under, NOZ['fw-in'].bore, NOZ['fw-in'].flow.g, NOZ['fw-in'].art.light, feed && [feed.fall, feed.hooks], feedRing, feed && feed.over,
      // the water line is drawn after every internal and every bubble, so nothing hides the level
      h('g', { clipPath: 'url(#' + ids.clip + ')', 'data-no-outline': '1' }, surfLine),
      /* ...except this: water rises behind the two readings (87 % wide, 25 min into a tube rupture), and green digits on
       * green water with the line through them cannot be read. Always drawn, so nothing pops in with the level,
       * wide enough for the pressure reading's HI flag and tall enough for CI's Linux font (its digits end at 150.4; run 51321022209). Half clear, so the level shows through it (owner, 2026-12-22); the digits
       * carry a dark edge of their own (pwr_board.css). */
      cfg.readingPlate ? h('rect', { 'data-role': 'sg-plate', x: PLATE[0], y: PLATE[1], width: PLATE[2], height: PLATE[3], rx: 4, fill: INNER, fillOpacity: RD.BoardChoice && !RD.BoardChoice.classic ? 0.7 : 0.76 }) : null,
      h('circle', { cx: FW[0], cy: FW[1], r: 0.75, fill: 'none', 'data-port': 'fw-in', 'data-fluid': 'coolWater', 'data-dir': 'right', 'data-size': 'medium', 'data-out': '0' }),
      h('circle', { cx: ST[0], cy: ST[1], r: 0.75, fill: 'none', 'data-port': 'steam-out', 'data-fluid': 'steam', 'data-dir': 'up', 'data-size': 'medium', 'data-out': '1' }),
      h('circle', { cx: HOT[0], cy: HOT[1], r: 0.75, fill: 'none', 'data-port': 'hot-in', 'data-fluid': 'hotLeg', 'data-dir': 'left', 'data-size': 'large', 'data-out': '0' }),
      h('circle', { cx: COLD[0], cy: COLD[1], r: 0.75, fill: 'none', 'data-port': 'cold-out', 'data-fluid': 'coldLeg', 'data-dir': 'down', 'data-size': 'large', 'data-out': '1' }),
      connsGroup,
      h('g', null, gEls),
      h('g', { 'data-sg-nr-bracket': '1' }, brEls));

    /* CHROME PAINTS SVG TEXT AT THE SCALE IT WAS LAID OUT AT. The board is fitted to its window after this is built, and
     * the marks were then painted ~16 px below and ~10 px right of their own boxes (measured 2026-12-22, 1600x1000: "100"
     * well under its tick, "0" down on the tubes) while getBoundingClientRect said they were in place. Writing a
     * coordinate again lays the text out afresh. */
    function relayText(els) {
      els.forEach(function (e) { if (e.tagName === 'text') { var x = e.getAttribute('x'); e.setAttribute('x', +x + 0.01); e.setAttribute('x', x); } });
    }
    var unwatch = StdPipe.watchScale(svg, function (s) {
      if (!lastS || Math.abs(s - lastS) / s > 0.015) { lastS = s; rebuildConns(); relayText(brEls); if (feed && feed.y != null) { feed.lay(); feed.ride(); } }
    });

    // Re-aim the EXISTING bubbles at a moved water surface without rebuilding them.
    // A CSS custom property write does not restart an animation; replacing the element
    // does. Each circle's `cy` is its fixed birth point, so the new travel is the same
    // cy − levelY the rebuild computes. This is what keeps the LEVEL out of the rebuild
    // key below — an SG whose level is moving would otherwise pop continuously.
    function retargetBubbles(levelY) {
      for (var n = bubbleGroup.firstChild; n; n = n.nextSibling) {
        if (n.nodeType !== 1) continue;
        var rise = Math.max(4, (+n.getAttribute('cy')) - levelY);
        n.style.setProperty('--sg-rise', rise.toFixed(1) + 'px');
      }
    }

    function rebuildBubbles(sgBoil, levelY) {
      // POOLED, not torn down (2026-08-06). This used to clearEl() and re-append every
      // circle, which is a teardown of ~44 animated elements — and the owner reports the
      // flicker as a brief BLANK, which is what a teardown looks like if the compositor
      // presents a frame mid-rebuild (ui/app.js's rAF note documents that happening on
      // real GPUs while headless looks fine). MEASURED: 733 childList mutations per 10 s
      // of transient, the largest single source left on the board.
      //
      // Reusing the circles removes the empty intermediate state entirely AND stops the
      // animation restarting, because a surviving element keeps its running animation —
      // only the delta in COUNT touches the DOM at all. Same idiom as
      // comp_indicator_panel's poolAt/poolTrim.
      var want = sgBoil <= 0.02 ? 0 : Math.round(4 + sgBoil * 16);   // 18 at full power (38 until 2026-12-23), each a little larger: every one is a paint
      // WHERE BUBBLES ARE BORN is not WHERE THEY GO, and conflating the two is the bug this
      // replaced. Steam is generated on the tube bundle, so the birth zone is the bundle —
      // or the water surface instead, once the level has fallen BELOW the bundle top, since
      // nothing boils where there is no water. In SVG coords a larger y is LOWER on screen,
      // so `Math.max` of two y values is the lower of the two, and max(bendY, levelY) is
      // exactly that rule. It is correct here and was wrong as the travel target below.
      var birthTop = Math.max(bendY, levelY);
      var kids = bubbleGroup.childNodes;
      for (var i = 0; i < want; i++) {
        // Steam leaves the shroud by the separators, so every bubble is born under one of the two risers
        // (x ± 12) and climbs straight up it: none passes through the shroud's cone or its deck.
        var x = RISERS[i % 2] - 12 + ((i * 37 + (i % 5) * 13) % 25);
        var startY = waterBot - ((i * 43) % Math.max(1, (waterBot - birthTop)));
        // Travel to the WATER SURFACE and fade there (the keyframe ends at opacity 0), which
        // is what the owner asked for: up the column, never on into the steam space.
        //
        // This used to target `birthTop`, described in a comment as "the water line clamped
        // to the top of the bundle" — but max() picks the LOWER point, so above ~14 % wide it
        // returned bendY (380.9) and never the water line at all. Measured at a normal 59 %
        // level, levelY is 206.7: bubbles lived in a 54 px strip at the bottom of a 387 px
        // column and stopped dead 174 px short of the surface. #350 item 24 had already
        // fixed the older fixed-distance version; this is the clamp it left behind.
        var rise = Math.max(4, startY - levelY);
        var dur = (2.4 - sgBoil * 1.2 + (i % 4) * 0.3).toFixed(2);
        var delay = (i * 0.21).toFixed(2);
        var r = (1.2 + (i % 3) * 0.55 + sgBoil * 3).toFixed(2);
        var op = Math.min(0.55, 0.12 + sgBoil * 2);
        var el = kids[i];
        if (!el) {
          el = h('circle', { fill: '#eafff6',
            style: { transformBox: 'fill-box', transformOrigin: 'center' } });
          bubbleGroup.appendChild(el);
        }
        if (el.getAttribute('cx') !== String(x)) el.setAttribute('cx', x);
        if (el.getAttribute('cy') !== String(startY)) el.setAttribute('cy', startY);
        if (el.getAttribute('r') !== r) el.setAttribute('r', r);
        if (el.getAttribute('opacity') !== String(op)) el.setAttribute('opacity', op);
        // The animation is set ONCE per element. Re-assigning the shorthand or the delay
        // restarts it, which is the whole thing this is avoiding — a reused circle keeps
        // the flight it was already on, and `dur` only re-times it.
        if (!el.__anim) {
          el.style.animation = 'sgBubbleRise ' + dur + 's linear infinite';
          el.style.animationDelay = delay + 's';
          el.__anim = +dur;
        }
        el.__animRate = el.__anim / dur;   // std_pipe tickAnimations: a new duration would jump the bubble
        el.style.setProperty('--sg-rise', rise.toFixed(1) + 'px');
      }
      while (bubbleGroup.childNodes.length > want) bubbleGroup.removeChild(bubbleGroup.lastChild);
    }

    // ---- update: cache last-applied values, only touch DOM on change ----
    function update(props) {
      props = props || {};
      var o1 = props.steamOut, o0 = last.steamOut; if (o1 && (!o0 || o0.moving !== o1.moving || o0.speed !== o1.speed)) { last.steamOut = o1; steamOut(); }
      var power = clampN(num(props.power, 100), 0, 150);
      // level = WIDE range (whole-vessel water column). narrowLevel = the working range
      // shown on the LVL gauge; defaults to the wide value if not supplied separately.
      var level = clampN(num(props.level, 59), 0, 100);
      var narrowLevel = clampN(num(props.narrowLevel, 62), 0, 100);
      var boil = clampN(num(props.boil, 55), 0, 100);
      var temp = num(props.temp, 285);
      // primary-side leg temperatures for the U-tubes + channel-head reservoirs
      var half = function (t) { return Math.round(t * 2) / 2; }, thot = half(num(props.thot, 320)), tcold = half(num(props.tcold, 290));   // half a degree, as the pipes: no repaint for instrument noise
      // steam on each side of the bundle: the leg pipes' own fractions (wiring loopFill), to the whole per cent
      var hq = Math.round(clampN(num(props.hotVoid, 0), 0, 1) * 100) / 100, cq = Math.round(clampN(num(props.coldVoid, 0), 0, 1) * 100) / 100;
      var sq = clampN(num(props.strat, 0), 0, 1);   // how far the loop has settled
      var showFlow = props.showFlow !== false;
      var glowOn = props.glow !== false;

      if (typeof props.feedC === 'number' && isFinite(props.feedC) && !(Math.abs(props.feedC - last.feedC) < 0.5)) {
        if (!(feed && feed.state)) feedRing.setAttribute('fill', StdPipe.phaseTempColor('water', props.feedC).bore); if (!NOZ['fw-in'].flow.joined()) NOZ['fw-in'].bore.setAttribute('fill', StdPipe.phaseTempColor('water', props.feedC).bore); last.feedC = props.feedC;
      }
      if (temp !== last.temp) {
        // secondary fluid color follows the same global temperature ramp as the pipes
        var waterC = StdPipe.phaseTempColor('water', temp);
        var steamC = StdPipe.phaseTempColor('steam', temp);
        // #350 item 20 inverted the kit: `bore` is now the fluid colour at full strength
        // and `flow` is the darker dash. These stops are a WATER/STEAM BODY shaded with
        // depth, so they take bore at the surface and flow below — which reproduces the
        // shading this component has always had, rather than turning it upside down.
        waterStops[0].setAttribute('stop-color', waterC.bore);
        waterStops[1].setAttribute('stop-color', waterC.flow);
        steamGrad.setAttribute('color', steamC.bore); exitGrad.setAttribute('color', steamC.bore); if (!NOZ['steam-out'].flow.joined()) NOZ['steam-out'].bore.setAttribute('fill', steamC.bore);
        last.temp = temp;
      }

      var p = power / 100;
      // U-tubes + the hot/cold channel-head reservoirs carry PRIMARY coolant, so they take
      // the leg temperatures (hot-leg side / cold-leg side) on the same ramp as the pipes —
      // not power. The tube-bundle thermal glow stays power-gated (heat transferred).
      if (thot !== last.thot || tcold !== last.tcold || hq !== last.hq || cq !== last.cq || sq !== last.sq || showFlow !== last.showFlow) {
        var hotFl = StdPipe.fluidAt('water', thot, hq), coldFl = StdPipe.fluidAt('water', tcold, cq), midFl = StdPipe.fluidAt('water', (thot + tcold) / 2, (hq + cq) / 2);
        // bubbles on each side by its own steam: they come in over the first few per cent and end where the pipe's do
        var side = function (q) { return String(Math.min(1, q / 0.06) * (1 - Math.max(0, Math.min(1, (q - 0.78) / 0.12))) * 0.95); };
        var wide = function (q, k) { return (k * (2.2 + 4 * Math.min(1, q / 0.55))).toFixed(1); };
        bubEls.forEach(function (b) { b.style.display = hq + cq > 0 ? '' : 'none'; b.setAttribute('stroke-width', wide((hq + cq) / 2, 1)); });
        var wet = function (q) { return String(1 - Math.max(0, Math.min(1, (q - 0.02) / 0.2))); };   // water's streaks give way to the bubbles, as in the pipes
        tubeDashStops[0].setAttribute('stop-opacity', wet(hq)); tubeDashStops[1].setAttribute('stop-opacity', wet((hq + cq) / 2)); tubeDashStops[2].setAttribute('stop-opacity', wet(cq));
        tubeBubStops[0].setAttribute('stop-opacity', side(hq)); tubeBubStops[1].setAttribute('stop-opacity', side(cq));
        hotBowl.paint(thot, hq, sq, showFlow); coldBowl.paint(tcold, cq, sq, showFlow);
        dryWet = [wet(hq), wet(cq)].map(Number); paintStreams();
        var set = [StdPipe.settledAt(thot, hq, sq), StdPipe.settledAt(tcold, cq, sq)];
        tubeStood.style.display = set[0].as + set[1].as > 0 ? '' : 'none';
        stood[0][2].setAttribute('stop-color', StdPipe.settledAt((thot + tcold) / 2, 0, 0).water); stood[0][2].setAttribute('stop-opacity', ((set[0].aw + set[1].aw) / 2).toFixed(3));
        set.forEach(function (q, i) {
          stood[0][i].setAttribute('stop-color', q.water); stood[0][i].setAttribute('stop-opacity', q.aw.toFixed(3));
          stood[1][i].setAttribute('stop-color', q.steam); stood[1][i].setAttribute('stop-opacity', q.as.toFixed(3));
          stood[2][i].setAttribute('stop-color', '#ffffff'); stood[2][i].setAttribute('stop-opacity', (0.28 * Math.max(q.aw, q.as)).toFixed(3));   // no more shine than the layer covers
          if (q.as > 0) tubeSteam[i].setAttribute('height', (tubeLevel(i ? cq : hq) - tubeTopY + 10).toFixed(2));
        });
        last.hq = hq; last.cq = cq; last.sq = sq;
        var hotC = hotFl.bore, coldC = coldFl.bore;
        tubeStops[0].setAttribute('stop-color', hotC);          // body, hot-leg side
        tubeStops[1].setAttribute('stop-color', midFl.bore);    // body, mid-tube
        tubeStops[2].setAttribute('stop-color', coldC);         // body, cold-leg side
        tubeDashStops[0].setAttribute('stop-color', StdPipe.markOf(hotFl.bore));      // streak, hot-leg side
        tubeDashStops[1].setAttribute('stop-color', StdPipe.markOf(midFl.bore));      // streak, mid-tube
        tubeDashStops[2].setAttribute('stop-color', StdPipe.markOf(coldFl.bore));     // streak, cold-leg side
        hotcRect.setAttribute('fill', hotC);
        coldcRect.setAttribute('fill', coldC);
        if (!hotNz.joined()) NOZ['hot-in'].bore.setAttribute('fill', hotC);   // else from the pipe on it
        if (!coldNz.joined()) NOZ['cold-out'].bore.setAttribute('fill', coldC);
        hotHoles.setAttribute('fill', set[0].body); coldHoles.setAttribute('fill', set[1].body);
        gGlow.def.setAttribute('color', hotC);
        last.thot = thot; last.tcold = tcold;
      }
      if (power !== last.power || glowOn !== last.glowOn) {
        glowRect.setAttribute('opacity', String(Math.min(0.18, p * 0.13)));
        glowRect.style.display = (glowOn && p > 0.1) ? '' : 'none';
        last.power = power; last.glowOn = glowOn;
      }

      // Vessel water surface = WIDE range over the full column. The narrow gauge marker =
      // NARROW range mapped through the same window (pctY), so at steady state it sits on
      // the surface; in a transient the faster narrow reading leads it slightly (realistic).
      var levelY = fullY(level);
      var dry = level <= DRY_WIDE;
      if (dry !== last.dry) {
        waterRect.style.display = dry ? 'none' : '';
        surfLine.style.display = dry ? 'none' : '';
        bubbleGroup.style.display = dry ? 'none' : '';
        last.dry = dry;
      }
      if (level !== last.level) {
        steamRect.setAttribute('height', String(Math.max(0, levelY - 20)));
        waterRect.setAttribute('y', String(levelY));
        // the water body ends AT the tube sheet — the old +40 slab painted water past the
        // sheet into the channel-head side gaps (#509 item 8)
        waterRect.setAttribute('height', String(Math.max(0, tubeSheetY - levelY)));
        surfLine.style.transform = 'translate(0px,' + levelY.toFixed(2) + 'px)';
        // The bubble clip is the WATER, so it ends at the water surface — same correction as
        // the rise target in rebuildBubbles(). Clipping to max(bendY, levelY) put a second,
        // independent ceiling at the tube bundle, so even a corrected rise would have been
        // cut off at the bends. Above the surface belongs to the steam space.
        waterClipRect.setAttribute('y', String(Math.max(50, levelY)));
        waterClipRect.setAttribute('height', String(Math.max(0, waterBot - Math.max(50, levelY))));
        last.level = level;
      }
      if (narrowLevel !== last.narrowLevel) {
        markerGroup.style.transform = 'translate(0px,' + pctY(narrowLevel).toFixed(2) + 'px)';
        last.narrowLevel = narrowLevel;
      }

      // THE KEY IS THE BUBBLE POPULATION, NOT ITS AIM (2026-08-06). A rebuild restarts
      // every circle's CSS animation from t=0, so it must be triggered only by what
      // actually changes the set of circles.
      //
      // `boil` quantised to 5, not 1: it is `steam_flow * 85` (pwr_board_wiring.js), an
      // 85x gain on a NOISY normalized instrument, so `Math.round` flipped on sensor noise
      // alone at steady state and swept dozens of integers through any secondary
      // transient. One integer of `boil` is 0.0118 of rated flow — far below what ~44
      // circles can show.
      //
      // The LEVEL term is now only the part of the level that changes the BIRTH zone.
      // Travel is re-aimed in place (retargetBubbles) so it needs no rebuild at all, and
      // birth is `max(bendY, levelY)` — identically bendY while the water is above the
      // tube bundle, which is every normal level. So this term is a constant 0 until the
      // generator drains into the bundle, and only then does it step. Keying on the raw
      // levelY instead (the old `levelY / 3`) rebuilt continuously on any moving level,
      // which is most of a transient.
      // ...and the step is held until `boil` moves 4 past it, or noise on a step edge rebuilds the field at will.
      if (last.boilStep == null || Math.abs(boil - last.boilStep * 5) > 4) last.boilStep = Math.round(boil / 5);
      var bubbleKey = last.boilStep + '|' + Math.round(Math.max(0, levelY - bendY) / 12);
      if (bubbleKey !== last.bubbleKey) {
        rebuildBubbles(boil / 100, levelY);
        last.bubbleKey = bubbleKey;
        last.bubbleSurfY = levelY;
      } else if (levelY !== last.bubbleSurfY) {
        retargetBubbles(levelY);
        last.bubbleSurfY = levelY;
      }

      if (feed) { feed.paint(last.feedC, temp); feed.set(level > DRY_WIDE ? levelY : waterBot + 1, typeof props.feedFlow === 'number' ? props.feedFlow : null); }
      if (showFlow !== last.showFlow) {
        last.showFlow = showFlow; paintStreams();
      }
    }

    /* The steam from the risers to the end of the outlet nozzle. The board of 1.13 says how fast it leaves (`steamOut`: { moving, speed }), because a break just past the nozzle takes it while the pipe behind the hole stands
     * (critic, 2026-12-28: at 1.08 of the normal steam flow the dome stood still). Without `steamOut` it goes with the pipe. */
    function steamOut() {
      var o = last.steamOut, s = outPipe; if (!s) return;
      NOZ['steam-out'].flow.paintLeg(o && o.moving && !s.moving ? Object.assign({}, s, { moving: true, speed: o.speed, sys: 'sgout' }) : s); steamRun.run(o ? o.moving : s.moving, o && o.speed);
    }
    update({});

    return {
      el: svg,
      update: update,
      // every nozzle is painted from the pipe on it, and each half of the bowl holds what its pipe holds
      joinPipe: function (id, j) { if (!NOZ[id]) return false; NOZ[id].flow.joinPipe(j); if (id === 'hot-in' || id === 'cold-out') { legs[id] = null; tie(); } },
      paintLeg: function (id, s) {
        if (!NOZ[id]) return;
        if (id === 'steam-out') { outPipe = s; steamOut(); return; }
        NOZ[id].flow.paintLeg(s);
        if (id === 'fw-in' && feed) { feed.state = s; feed.paint(last.feedC, last.temp); feed.ride(); }
        if (id !== 'hot-in' && id !== 'cold-out') return;
        var B = id === 'hot-in' ? hotBowl : coldBowl; B.pipe = s; B.paint(id === 'hot-in' ? last.thot : last.tcold);
        legs[id] = s; tie(); bowlGo.forEach(function (G) { G.ride(); });
      },
      legEls: function (id) { return NOZ[id] ? NOZ[id].flow.els() : null; },
      destroy: function () { offBeat(); if (unwatch) { unwatch(); unwatch = null; } }
    };
  }
})();
