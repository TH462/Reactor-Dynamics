/* comp_pressurizer.js — Pressurizer board component.
 * Ported from inbox/design_import/Pressurizer.dc.html per PORTING_CONTRACT.md.
 * Used with showControls:false — the AUTO/ON/OFF heater & spray control cards are NOT
 * ported (dedicated SPRAY / HEATER panels live elsewhere on the board). Vessel art only,
 * fixed viewBox "10 90 220 466".
 *
 * Porting decision: the design derived water level from a `power` prop
 * (level = 58 + (p-1)*10, clamped 20-90). Here level is a DIRECT prop (0-100, the actual
 * pressurizer level %), mapped onto the vessel's FULL internal cavity — waterTop=106 (inner
 * dome apex) -> 100%, waterBot=541 (inner dish floor) -> 0%. The design mapped it onto the
 * LVL strip's 160..470 span instead, which made the cutaway read as a copy of the gauge
 * rather than as the vessel (issue #192); the strip keeps 160..470 as its own instrument span.
 *
 * ⚠ THAT MAPPING IS BY VOLUME, NOT BY HEIGHT, SINCE #473 — and it was by height until then.
 * `level %` is a fraction of the vessel's WATER VOLUME everywhere else in this project: the
 * engine computes it as V_liq/V_pzr, and the sourced anchor it is calibrated against is a
 * volume statement (Ginna TS Bases, "pressurizer water level is > 650 cubic feet, which is
 * equivalent to 87%"). A linear height ramp across a vessel with a dished bottom and a domed
 * top therefore drew the wrong surface — up to 18 px out, and worst exactly where the heater
 * bank lives. `yForLevel()` below integrates the drawn cavity instead. See the note there.
 *
 * Redrawn 2026-12-22 (owner: "I want you to design upgraded versions of the major components"): shell in
 * section, UPRIGHT immersion heaters through the lower head. The cavity is unchanged, so yForLevel is too.
 *
 *   sprayFlow  the spray water that ARRIVES, % of full spray (new board): amount, width and speed of the drawn spray. `spray` is the classic board's on/off.
 * update({ level, heaterPower, heaterOn, spray, temp, glow, showFlow, heaterElevPct })
 *   heaterElevPct: [bottomPct, topPct] — the elevation band of the heater bank, AS A LEVEL
 *   PERCENTAGE, handed over by the plant (#473). The bank is DRAWN between them, so the drawn
 *   elevation and the modelled one are one number and cannot drift.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Pressurizer'] = { build: build };

  function ensureStyles() {
    if (document.getElementById('bd-pressurizer-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-pressurizer-styles';
    s.textContent =
      '@keyframes flowmove{to{stroke-dashoffset:-24}}' +
      '.flow{stroke-dasharray:9 15;animation:flowmove 1.1s linear infinite}' +
      '@keyframes sprayFall{0%{transform:translateY(0);opacity:0}12%{opacity:1}100%{transform:translateY(72px);opacity:0}}' +
      // Per-bubble rise distance *(OWNER DIRECTIVE, 2026-08-04: "Pressurizer bubbles should
      // travel to the top of the water level. (but not into the steam above it)")*, #350
      // item 25. The flat -150 px carried heater bubbles straight up through the water line
      // and into the steam space — the one place in a pressurizer a bubble cannot be, since
      // reaching the surface IS the bubble ceasing to exist. `--pzr-rise` is the distance
      // from that bubble's start to the surface, so they all stop there.
      '@keyframes pzrBubbleRise{0%{transform:translateY(0);opacity:0}12%{opacity:1}88%{opacity:1}100%{transform:translateY(calc(-1 * var(--pzr-rise, 150px)));opacity:0}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clearEl(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function mix(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var StdPipe = env.StdPipe;
    var K = StdPipe.createKit(h);
    var MONO = "'IBM Plex Mono',monospace";

    var ids = {
      water: env.uid('pzrWater'), steam: env.uid('pzrSteam'),
      heat: env.uid('pzrHeat'), clip: env.uid('pzrClip'), glow: env.uid('pzrGlow')
    };
    /* filter-free halos (#613 wave 4) — see RD.BoardH.softGlow. */
    var gHeat = RD.BoardH.softGlow(ids.glow, 'rgb(255,154,60)');
    var gSpray = RD.BoardH.softGlow(env.uid('pzrSprayGlow'), '#3d82d8');
    var gPlume = RD.BoardH.softGlow(env.uid('pzrPlume'), '#d97c22');   // the surge line's water, over its mouth

    // ---- geometry ----
    var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', INNER = '#0b141b', STEEL2 = '#5d7383';
    var cx = 100;
    var shellTop = 150, domeRy = 55, shellBot = 480, botRy = 70;
    /* THE TWO RELIEF NOZZLES (owner, 2026-12-22: "The way the pressurizer relief valve attaches to the PZR looks disjointed").
     * `reliefDx`: a pair stands on the dome, this many viewBox units either side of the axis, the relief line's on the left and
     * the code safeties' on the right, both faces at NOZ_TOP. A board that draws no relief line leaves it out and gets none. */
    var reliefDx = +cfg.reliefDx || 0, NOZ_TOP = 87.8, NOZ_W = 7.4, NOZ_FOOT = 7, tapX = cx - reliefDx;
    function domeAt(x, a, b, y0) { var u = (x - cx) / a; return y0 - b * Math.sqrt(Math.max(0, 1 - u * u)); }
    var outer = 'M40,' + shellTop + ' A60 ' + domeRy + ' 0 0 1 160,' + shellTop +
      ' L160,' + shellBot + ' A60 ' + botRy + ' 0 0 1 40,' + shellBot + ' Z';
    var inner = 'M50,' + (shellTop + 1) + ' A50 ' + (domeRy - 10) + ' 0 0 1 150,' + (shellTop + 1) +
      ' L150,' + (shellBot - 1) + ' A50 ' + (botRy - 8) + ' 0 0 1 50,' + (shellBot - 1) + ' Z';
    // Water band spans the FULL INTERNAL cavity — 100 % is the crown of the inner
    // dome, 0 % the floor of the inner dish (issue #192). These are derived from the
    // `inner` path above, so they track the vessel art if the shell geometry moves.
    // The LVL strip beside the vessel is a separate gauge with its own span (see
    // barTop/barBot below); the two are deliberately NOT the same pixels any more.
    var waterTop = shellTop + 1 - (domeRy - 10);   // 106 — inner dome apex
    var waterBot = shellBot - 1 + (botRy - 8);     // 541 — inner dish floor
    // heater sheath: bare steel when off, ember by a tenth of full power, then top / middle / bottom at full power
    var HSTEEL = [84, 100, 112], HEMBER = [196, 78, 26], HHOT = [[255, 208, 138], [255, 154, 60], [201, 87, 26]];
    var spx = cx, spyMouth = 143;

    // ---- LEVEL -> DRAWN HEIGHT, BY VOLUME (#473) ------------------------------------------
    // The inner cavity is three solids of revolution about x = cx, radius cavR = 50:
    //   bottom dish   half-ellipsoid, semi-axes 50 x 62, floor y=541 up to y=479
    //   straight shell cylinder r=50, y=479 up to y=151            (h = 328)
    //   top dome      half-ellipsoid, semi-axes 50 x 45, y=151 up to y=106
    // Their volume shares are 10.35 % / 82.14 % / 7.51 %, so the dish alone holds a tenth of
    // the vessel — which is why a linear-in-height ramp misplaced the surface by up to 18 px
    // down here and 10 px up at the high-level trip. The cap volume of a half-ellipsoid
    // measured h above its pole is  pi*a^2*b * [s - s^3/3 + 2/3],  s = h/b - 1, inverted by
    // bisection (30 iterations, sub-pixel; this runs once per level change, not per frame).
    var cavR = 50, dishB = botRy - 8, domeB = domeRy - 10;
    var shellBotIn = shellBot - 1, shellTopIn = shellTop + 1;   // 479, 151
    var vDish = (2 / 3) * Math.PI * cavR * cavR * dishB;
    var vCyl = Math.PI * cavR * cavR * (shellBotIn - shellTopIn);
    var vDome = (2 / 3) * Math.PI * cavR * cavR * domeB;
    var vTot = vDish + vCyl + vDome;
    function capV(hh, b) { var s = hh / b - 1; return Math.PI * cavR * cavR * b * (s - s * s * s / 3 + 2 / 3); }
    function yForLevel(pct) {
      var V = clampN(pct, 0, 100) / 100 * vTot, lo, hi, i, m;
      if (V <= vDish) {                                  // inside the bottom dish
        lo = 0; hi = dishB;
        for (i = 0; i < 30; i++) { m = (lo + hi) / 2; if (capV(m, dishB) < V) lo = m; else hi = m; }
        return waterBot - (lo + hi) / 2;
      }
      if (V <= vDish + vCyl) return shellBotIn - (V - vDish) / (Math.PI * cavR * cavR);
      lo = 0; hi = domeB;                                // inside the top dome
      for (i = 0; i < 30; i++) {
        m = (lo + hi) / 2;
        if (vDish + vCyl + (vDome - capV(domeB - m, domeB)) < V) lo = m; else hi = m;
      }
      return shellTopIn - (lo + hi) / 2;
    }
    // ---- HEATER BANK ELEVATION -------------------------------------------------------------
    // Drawn between the LEVEL PERCENTAGES the plant hands over (#473/#573), so the bank the
    // player watches the level fall through IS the band the model loses authority across.
    // The default is a BARE-MOUNT fallback only — the wired path passes the plant's own
    // `HEATERS.elev_bot_pct/elev_top_pct`, and board_check asserts that it does.
    //
    // ⚠ THE DEFAULT IS THE PRE-#473 DRAWN ELEVATION, AND IT IS DELIBERATELY THE WRONG ONE.
    // The authored pixels 422-458 are level 15.6-24.6 % on this mapping — straddling and above
    // the 17 % heater cutoff, i.e. a bank the level can never fall through. It is kept as the
    // bare-mount fallback ONLY so a component mounted with no plant still draws something
    // recognisable, and kept WRONG on purpose: a default equal to the plant's band would make a
    // dropped `heaterElevPct` prop indistinguishable from a wired one, and board_check's
    // wired-path check would pass against no wiring at all.
    var DEFAULT_ELEV = [15.6, 24.6];
    var elevPct = DEFAULT_ELEV.slice();
    // UPRIGHT RODS (2026-12-22): each rod's heated length runs the whole band, top at the band's top
    // and foot at its bottom. The model loses heater authority in proportion to the band left dry
    // (pwr2_pressurizer.js `wetted`), so the dry share of the drawn rods IS the share it has lost.
    var RODS = [62, 78, 122, 138], ROD_W = 6.8;   // clear of the surge nozzle in the middle
    var bankTop = 0, bankBot = 0;

    // ---- defs (dynamic stops kept as refs) ----
    var waterStops = [h('stop', { offset: '0' }), h('stop', { offset: '1' })];
    var steamGrad = h('linearGradient', { id: ids.steam, x1: '0', y1: '0', x2: '0', y2: '1' },   // the pipes' own steam (std_pipe STEAM)
      h('stop', { offset: '0', stopColor: 'currentColor', stopOpacity: 1 }), h('stop', { offset: '1', stopColor: 'currentColor', stopOpacity: 1 }));
    var heatStops = [h('stop', { offset: '0' }), h('stop', { offset: '0.5' }), h('stop', { offset: '1' })];
    var defs = h('defs', null,
      h('linearGradient', { id: ids.water, x1: '0', y1: '0', x2: '0', y2: '1' }, waterStops),
      steamGrad,
      h('linearGradient', { id: ids.heat, x1: '0', y1: '0', x2: '0', y2: '1' }, heatStops),
      h('clipPath', { id: ids.clip }, h('path', { d: inner })),
      /* The heater-bank halo and the spray-nozzle halo were solid shapes behind one shared
       * feGaussianBlur (stdDeviation 7) until #613 wave 4. A gradient carries its own colour,
       * so they hold one each now, both grown by ~2*stdDeviation — RD.BoardH.softGlow. */
      gHeat.def, gSpray.def, gPlume.def);

    // ---- vessel contents (dynamic) ----
    var steamRect = h('rect', { x: 40, y: 96, width: 120, height: 0, fill: 'url(#' + ids.steam + ')' });
    var steamRun = StdPipe.steamFlow(h, [[[cx, 440], [cx, 190], [cx - 6, 150], [tapX, 128], [tapX, 96]]], 1 / 0.6);   // to the relief line, while it passes steam
    /* `data-role` on the two elements a check has to find (#473). The vessel's water surface
     * and the heater bank were untestable from outside — board_check asserted nothing about
     * either, which is how a bank drawn ABOVE its own cutoff level survived. Selecting them by
     * gradient id or draw order would be a check pinned to the art's spelling; a role is the
     * contract. */
    /* NO CSS TRANSITION on the water rect or the surface line (#613 wave 3): both are rewritten
     * on every broadcast, and a 150 ms transition restarted every 100 ms never finishes, so the
     * compositor draws 60 Hz for a board that paints ~17 Hz. See std_pipe.js's tickAnimations. */
    var waterRect = h('rect', { 'data-role': 'pzr-water',
      x: 40, y: waterTop, width: 120, height: 0, fill: 'url(#' + ids.water + ')' });
    var surfLine = h('line', { 'data-role': 'pzr-surface', x1: 50, y1: 0, x2: 150, y2: 0, stroke: '#ffe2d2', strokeWidth: 2.4 });

    /* THE SURGE NOZZLE (owner, 2026-12-25: "The pipe in the bottom of the pressurizer is an issue as well"): one of the family of the steam generator's (RD.BoardH.neck), out through
     * the bottom head, its wall the head's own, its mouth level with the floor, the flange clear below. The vessel is hotter than the line, so the two waters meet softly on both
     * sides of the mouth: the line's colour thins out in the water over it, the vessel's in the bore under it. Water on its way OUT is the vessel's own: then nothing of
     * the line's colour stands in the vessel, and the vessel's reaches further down the bore (2026-12-26). */
    var SURGE_Y = shellBot + botRy + 12.3, MOUTH = 539, MIX = 0.5, surgeState = null;
    function headY(b, a, x) { return b * Math.sqrt(1 - x * x / (a * a)); }
    var surgeArt = RD.BoardH.neck(h, { x: cx, y: SURGE_Y, dir: 'down', d: 16.3, u: 16.3 / 8, flare: 7, fill: CUT, reach: SURGE_Y - MOUTH,
      skin: function (n) { return SURGE_Y - shellBot - headY(botRy, 60, n); }, inner: function () { return SURGE_Y - MOUTH; } });
    var surgeBore = h('rect', surgeArt.box), surgeNz = RD.BoardH.nozzle(h, StdPipe, K, surgeBore, 8);
    // the surge pipe's bubbles go on through the mouth into the water over it (RD.BoardH.carry; new board)
    var surgeGo = RD.BoardH.carry(h, StdPipe, { nz: surgeNz, clip: 'url(#' + ids.clip + 'Go)', role: 'surge-bubbles' }), offGo = StdPipe.beat ? StdPipe.beat(function () { surgeGo.ride(); }) : function () {};
    var mixStops = [h('stop', { offset: '0', stopOpacity: 1 - MIX }), h('stop', { offset: '0.75', stopOpacity: 0 })], gMix = env.uid('pzrMix');
    var surgeMix = h('g', { 'data-role': 'surge-mix', 'data-no-outline': '1' }, h('linearGradient', { id: gMix, x1: '0', y1: '0', x2: '0', y2: '1' }, mixStops), h('rect', Object.assign({ fill: 'url(#' + gMix + ')' }, surgeArt.box)));
    var plume = h('ellipse', { 'data-role': 'surge-plume', cx: cx, cy: MOUTH + 1, rx: 24, ry: 34, fill: gPlume.paint, opacity: MIX });

    // ---- heater elements ----
    var heatGlow = h('rect', { x: 0, y: 0, width: 0, height: 0, rx: 24,
      fill: gHeat.paint, style: { display: 'none' } });
    var heaterRods = RODS.map(function (x) {
      var end = waterBot - dishB + dishB * Math.sqrt(1 - Math.pow((x - cx) / cavR, 2)) + 17;   // out through the lower head
      return {
        sheath: h('rect', { x: x - ROD_W / 2, width: ROD_W, rx: 3, fill: CUTHI, stroke: EDGE, strokeWidth: 1.1 }), end: end,
        hot: h('rect', { 'data-role': 'pzr-rod', x: x - ROD_W / 2, width: ROD_W, rx: 3, fill: 'url(#' + ids.heat + ')', stroke: '#2a1a12', strokeWidth: 1 }),
        plug: h('rect', { x: x - 5, y: end - 6, width: 10, height: 9, rx: 1.5, fill: STEEL2, stroke: EDGE, strokeWidth: 1.2 })
      };
    });
    /* placeHeaters — the ONE writer of every heater pixel, called at build and again whenever
     * the plant's published band changes. Nothing else may position these elements: two
     * writers is how a drawn elevation drifts from the modelled one, which is the whole
     * defect #473 exists to close. */
    function placeHeaters() {
      bankTop = yForLevel(elevPct[1]); bankBot = yForLevel(elevPct[0]);
      heaterRods.forEach(function (r) {
        r.sheath.setAttribute('y', String(bankTop)); r.sheath.setAttribute('height', String(r.end - bankTop));
        r.hot.setAttribute('y', String(bankTop)); r.hot.setAttribute('height', String(bankBot - bankTop));
      });
      heatGlow.setAttribute('x', String(RODS[0] - 14)); heatGlow.setAttribute('width', String(RODS[3] - RODS[0] + 28));
      heatGlow.setAttribute('y', String(bankTop - 20)); heatGlow.setAttribute('height', String(bankBot - bankTop + 40));
    }
    placeHeaters();
    /* what is over the mouth: a vessel drained to its floor, or a line full of steam, has no water to mix with */
    function mouth() {
      var wet = !(last.level != null && yForLevel(last.level) > MOUTH - 6), rgb = surgeState && surgeState.bore, steam = surgeState && surgeState.v > 0.5, out = !!(surgeState && surgeState.moving && surgeState.rev);
      surgeGo.set({ on: wet, share: function (z) { return 1 - StdPipe.smooth(4, 30, z); } });
      surgeMix.style.display = wet ? '' : 'none'; plume.style.display = wet && rgb && !steam && !out ? '' : 'none'; if (rgb) gPlume.setColor(rgb);
      mixStops[0].setAttribute('stop-opacity', String(out ? 1 : 1 - MIX)); mixStops[1].setAttribute('offset', out ? '1' : '0.75');
    }
    var heaterBubbles = h('g', { clipPath: 'url(#' + ids.clip + ')' });

    // ---- NORMAL BAND (owner, 2026-12-11), drawn like the steam generator's NR bracket: two ticks inside the left wall
    // at the levels the plant calls normal. The wiring hands it the PRESSURIZER LEVEL tile's own green band.
    var bandTxt = { fill: '#cfe6f5', fontSize: 18, fontWeight: 600, fontFamily: MONO, stroke: INNER, strokeWidth: 3.4,
      style: { paintOrder: 'stroke' } };
    function bandLine(w) { return h('line', { stroke: '#8fb8d4', strokeWidth: w }); }
    var bandBar = bandLine(2), bandTickLo = bandLine(2.4), bandTickHi = bandLine(2.4);
    var bandSkins = RD.BoardH.skins([bandBar, bandTickLo, bandTickHi], INNER);
    var bandLo = h('text', bandTxt), bandHi = h('text', bandTxt), bandMid = h('text', bandTxt, 'NORM');
    var bandG = h('g', { 'data-role': 'pzr-normal', style: { display: 'none', pointerEvents: 'none' } },
      bandSkins, bandBar, bandTickLo, bandTickHi, bandLo, bandHi, bandMid);
    function seg(el, x1, y1, x2, y2) {
      el.setAttribute('x1', x1); el.setAttribute('y1', y1); el.setAttribute('x2', x2); el.setAttribute('y2', y2);
    }
    function placeBand(lo, hi) {
      bandG.style.display = '';
      var yl = yForLevel(lo), yh = yForLevel(hi), x = 57;
      seg(bandBar, x, yh, x, yl); seg(bandTickLo, x - 2, yl, x + 9, yl); seg(bandTickHi, x - 2, yh, x + 9, yh);
      [bandBar, bandTickLo, bandTickHi].forEach(function (e, i) { seg.apply(null, [bandSkins[i]].concat(['x1', 'y1', 'x2', 'y2'].map(function (a) { return e.getAttribute(a); }))); });
      [[bandHi, yh - 5, hi], [bandMid, (yl + yh) / 2 + 6], [bandLo, yl + 18, lo]].forEach(function (r) {
        r[0].setAttribute('x', x + (r[0] === bandMid ? 6 : 0)); r[0].setAttribute('y', r[1]);
        if (r[2] != null) r[0].textContent = String(Math.round(r[2]));
      });
    }

    // ---- relief nozzles: a neck with a flared foot on the dome, its bore cut through the head into the steam space ----
    var reliefNz = null, reliefG = null, reliefBores = [];
    if (reliefDx) {
      reliefG = h('g', { 'data-role': 'relief-nozzles' }, [cx - reliefDx, cx + reliefDx].map(function (x, i) {
        var skin = function (q) { return domeAt(q, 60, domeRy, shellTop); }, L = x - NOZ_W, Rr = x + NOZ_W, FL = L - NOZ_FOOT, FR = Rr + NOZ_FOOT;
        var side = function (e, f) { return 'L' + e + ',' + (skin(e) - 5).toFixed(2) + ' Q' + e + ',' + skin(e).toFixed(2) + ' ' + f + ',' + skin(f).toFixed(2); };
        var left = 'M' + L + ',' + NOZ_TOP + ' ' + side(L, FL), right = 'M' + Rr + ',' + NOZ_TOP + ' ' + side(Rr, FR);
        var fill = left + ' L' + FL + ',' + (skin(FL) + 2).toFixed(2) + ' L' + x + ',' + (skin(x) + 4).toFixed(2) + ' L' + FR + ',' + (skin(FR) + 2).toFixed(2) + ' L' + FR + ',' + skin(FR).toFixed(2) +
          ' Q' + Rr + ',' + skin(Rr).toFixed(2) + ' ' + Rr + ',' + (skin(Rr) - 5).toFixed(2) + ' L' + Rr + ',' + NOZ_TOP + ' Z';
        // the bore opens where each of its walls meets the inside of the head: cut on that slant
        var fa = domeAt(x - 4, 50, domeRy - 10, shellTop + 1) + 1.5, fb = domeAt(x + 4, 50, domeRy - 10, shellTop + 1) + 1.5, foot = Math.max(fa, fb), cut = env.uid('pzrNoz');
        var bore = h('rect', { 'data-role': 'relief-bore', x: x - 4, y: NOZ_TOP, width: 8, height: +(foot - NOZ_TOP).toFixed(2), fill: K.FLUIDS.steam.bore });
        reliefBores.push(bore);
        if (!i) reliefNz = RD.BoardH.nozzle(h, StdPipe, K, bore, 4);
        return h('g', { 'data-role': i ? 'safety-nozzle' : 'relief-nozzle' },
          h('path', { d: fill, fill: CUT }), h('path', { d: left + ' ' + right, fill: 'none', stroke: CUTHI, strokeWidth: 1.8 }),
          h('clipPath', { id: cut }, h('path', { d: 'M' + (x - 4) + ',' + NOZ_TOP + ' V' + fa.toFixed(2) + ' L' + (x + 4) + ',' + fb.toFixed(2) + ' V' + NOZ_TOP + ' Z' })),
          h('g', { clipPath: 'url(#' + cut + ')' }, bore, i ? null : reliefNz.g),
          h('path', { d: 'M' + (x - 4) + ',' + NOZ_TOP + ' V' + fa.toFixed(2) + ' M' + (x + 4) + ',' + NOZ_TOP + ' V' + fb.toFixed(2), fill: 'none', stroke: EDGE, strokeWidth: 1.6 }));
      }));
    }

    // ---- spray header + nozzle (art is static; drops/fan/glow toggle with spray) ----
    var sprayFan = h('polygon', { points: (spx - 4) + ',' + spyMouth + ' ' + (spx + 4) + ',' + spyMouth + ' ' + (spx + 30) + ',' + (spyMouth + 72) + ' ' + (spx - 30) + ',' + (spyMouth + 72), fill: '#5aa0e6', opacity: 0.1, style: { display: 'none' } });
    var sprayNozGlow = h('circle', { cx: spx, cy: spyMouth - 6, r: 27, fill: gSpray.paint, opacity: 0.3, style: { display: 'none' } });
    var sprayDrops = h('g', { clipPath: 'url(#' + ids.clip + ')', style: { display: 'none' } });

    /* THE SPRAY (owner, 2026-12-28: "The spray animation needs work and it should vary depending on spray flow." "it should also have the correct color temp.").
     * Drops thrown out of the nozzle: they part, fall faster and faster, and end at the water surface wherever it stands, or on the floor of an empty vessel.
     * The flow that arrives sets how many, how wide and how fast; no flow, none, whatever the valve does. They leave in the colour of the spray line's own water
     * (its pipe's bore) and turn to that of water at the steam's temperature on the way down. With the nozzle under water there is no fall: the pipe's marks fan
     * out and die away. The model's continuous bypass (1/840 of full spray, about 1 gpm at a real plant) is not drawn: it is a drip, and it would say "spraying" for ever. */
    var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic), mist = null;
    function sprayWater() {
      var T = 0.34, N = 28, Y0 = 141, V0 = 62, G = 170, F = { want: 0, f: 0, on: false, c: 0, c0: -1e9, c1: null, y: null, wet: false }, id = env.uid('pzrdrop');
      var st = [0, 0.75, 1].map(function (o) { return h('stop', { offset: o }); }), g1 = h('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: Y0, y2: 300 }, st);
      var path = h('path', { d: 'M0 0', fill: 'url(#' + id + ')' }), op = [1, 0.95, 0.75];
      F.el = h('g', { 'data-role': 'pzr-spray', 'data-no-outline': '1', style: { display: 'none' } }, g1, path);
      function rnd(a, b) { var x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); }
      function floorAt(x) { return shellBotIn + dishB * Math.sqrt(Math.max(0, 1 - Math.pow((x - cx) / cavR, 2))); }
      function pt(age, r) { return [spx + r * (5 + (4 + 39 * Math.pow(F.f, 0.65)) * (1 - Math.exp(-3 * age))), Y0 + V0 * age * (0.75 + 0.25 * F.f) + G * age * age / 2]; }
      F.colour = function () {
        var hot = last.temp == null ? 345 : last.temp, bore = sprayState ? sprayState.bore : StdPipe.phaseTempColor('water', lastSprayTemp == null ? 288 : lastSprayTemp).bore, w = StdPipe.phaseTempColor('water', hot).bore, k = bore + w + F.wet;
        if (k === F.k) return; F.k = k;
        (F.wet ? [StdPipe.markOf(bore), StdPipe.markOf(bore), StdPipe.markOf(w)] : [bore, w, w]).forEach(function (c, i) { st[i].setAttribute('stop-color', c); st[i].setAttribute('stop-opacity', F.wet ? [1, 0.6, 0][i] : op[i]); });
      };
      F.set = function (pct, y) {
        var on = F.on ? pct >= 0.5 : pct >= 1, first = F.y == null;
        F.want = Math.min(1, Math.max(0, pct / 100));
        if (on !== F.on) { F.on = on; if (on) { if (F.c1 == null || F.f === 0) F.c0 = first || StdPipe.wantsStill() ? -1e9 : F.c; F.c1 = null; if (F.f === 0) F.f = F.want; F.el.style.display = ''; } else F.c1 = F.c; }
        if (!on && F.c1 == null) F.c1 = -1e9;
        if (first || Math.abs(y - F.y) >= 0.4) { F.y = y; g1.setAttribute('y2', String(Math.max(Y0 + 20, y))); }
        var wet = F.wet ? F.y < Y0 + 11 : F.y < Y0 + 5;   // held over 6 units
        if (wet !== F.wet || first) { F.wet = wet; if (wet) g1.setAttribute('y2', String(Y0 + 58)); }
        F.colour(); F.ride();
      };
      F.ride = function (ms) {
        if (ms != null) { var dt = F.ms == null ? 0 : Math.min((ms - F.ms) / 1000, T / 4); F.ms = ms; if (dt > 0) { F.c += dt; if (F.on) F.f += (F.want - F.f) * (1 - Math.exp(-dt / 0.35)); } }
        if (F.el.style.display === 'none') return;
        var d = '', left = false, j, n = 2 + (N - 2) * Math.pow(F.f, 0.8);
        if (F.wet) {
          left = F.on; var s = lastS || 0.55, len = sprayState ? StdPipe.tailOf(sprayState.sys) : 10;
          if (F.on) [-1, -0.45, 0, 0.45, 1].forEach(function (r, i) { if (i % 2 && F.f < 0.3) return; var P = [], g = [], q; for (q = 0; q <= 10; q++) { P.push([spx + r * (4 + (10 + 20 * F.f) * (1 - Math.exp(-q / 4))), Y0 + 5.6 * q]); g.push(1 - q / 10); } d += StdPipe.comets(StdPipe.measure(P, g), F.c * 24 + 11 * i, 1, len, 0, 0, 1 / s); });
        } else for (j = 0; j < N && j < n; j++) {
          var big = Math.min(1, n - j), u = F.c / T + (j * 0.56984) % 1, k0 = Math.floor(u), k, age, a, b, m;
          // the fine jet it breaks off from: together they are the cone
          if (F.on && F.c - 0.2 > F.c0) { left = true; var q0 = 2 * ((0.5 + j * 0.754878) % 1) - 1, e0 = pt(0, q0), e1 = pt(0.13 + 0.09 * F.f, q0), y1 = Math.min(F.y, e1[1]), h0 = 0.75 * big; if (y1 > e0[1]) d += 'M' + (e0[0] - h0).toFixed(1) + ' ' + Y0 + 'L' + (e0[0] + h0).toFixed(1) + ' ' + Y0 + 'L' + (e0[0] + (e1[0] - e0[0]) * (y1 - e0[1]) / (e1[1] - e0[1])).toFixed(1) + ' ' + y1.toFixed(1) + 'Z'; }
          for (k = 0; k < 16; k++) {
            age = (u - k0 + k) * T; if (F.c - age < F.c0) break; if (F.c1 != null && F.c - age > F.c1) continue;
            var r = Math.max(-1, Math.min(1, 2 * ((0.5 + j * 0.754878) % 1) - 1 + 0.26 * (rnd(j, k0 - k) - 0.5)));
            b = pt(age, r); a = pt(Math.max(0, age - 0.06 - 0.03 * F.f), r); var end = Math.min(F.y, floorAt(b[0]));
            if (a[1] >= end) break; left = true; if (b[1] > end) { m = (end - a[1]) / (b[1] - a[1]); b = [a[0] + (b[0] - a[0]) * m, end]; }
            var L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.5) continue; var w = (1.05 + 0.45 * rnd(j, 7) + 0.25 * F.f) * (0.5 + 0.5 * big), tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L, e = Math.min(L * 0.6, w * 1.3);
            // a drop with its streak behind it: thin above, round below
            d += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + (b[0] - tx * e - ty * w).toFixed(1) + ' ' + (b[1] - ty * e + tx * w).toFixed(1) + 'Q' + (b[0] - ty * w * 0.8).toFixed(1) + ' ' + (b[1] + tx * w * 0.8).toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1) +
              'Q' + (b[0] + ty * w * 0.8).toFixed(1) + ' ' + (b[1] - tx * w * 0.8).toFixed(1) + ' ' + (b[0] - tx * e + ty * w).toFixed(1) + ' ' + (b[1] - ty * e - tx * w).toFixed(1) + 'Z';
          }
        }
        path.setAttribute('d', d || 'M0 0');
        if (!F.on && !left) { F.el.style.display = 'none'; F.f = 0; }
      };
      return F;
    }
    if (NEW) mist = sprayWater();
    var offBeat = NEW ? StdPipe.beat(function (ms) { if (svg.isConnected) mist.ride(ms); }) : null;

    // ---- spray pipework (scale-compensated StdPipe, rebuilt on scale / spray change) ----
    var sprayConns = h('g', null);
    var lastS = null, lastSprayOn = null, lastShowFlow = null, lastSprayTemp = null;
    function rebuildSprayPipes(s, sprayOn, showFlow) {
      var kP = 1 / (s || 0.55);
      sprayConns.setAttribute('transform', 'scale(' + kP.toFixed(4) + ')');
      clearEl(sprayConns);
      var flow = showFlow && (sprayOn || !!sprayState);   // with the line joined, its own state stops them
      function S(x, y) { return [x * (s || 0.55), y * (s || 0.55)]; }
      // Live spray-water colour (#237, owner: "check the sprayers internal pipe color"):
      // the spray carries COLD-LEG water, so these internal runs take the same live
      // temperature the external spray pipe renders (sprayTemp prop = tcold) instead of
      // the static cold-blue preset — the colour no longer jumps at the vessel boundary.
      var sprayFluid = lastSprayTemp != null ? { phase: 'water', temp: lastSprayTemp } : 'coldLeg';
      // WORLD-SPACE DASH ANCHOR (#357) — the same fix comp_tee and comp_cross carry for #233.
      // These runs passed no phaseX/phaseY, so StdPipe anchored their dash grid to the
      // PRESSURIZER'S OWN TILE instead of the canvas, while the spray line outside the vessel is
      // on the world grid. MEASURED: the two run at the same period and the same velocity —
      // 1.04 s and 22.69 px/s on both, at five viewports from 1024 to 2560 wide — so this was
      // never a speed difference. It is a fixed PHASE offset: the vertical drop leg sat about
      // half a dash out of step, and two lines at equal speed in different phase slide past
      // each other at the vessel wall, which is what reads as a different speed.
      //
      // Legs are drawn at (localViewBoxUnits x s) and the viewBox crop starts at 10,90, so
      // subtracting vbMin*s turns a local coordinate into a canvas one — for PHASE only.
      var phX = (cfg.left || 0) - 10 * (s || 0.55);
      var phY = (cfg.top || 0) - 90 * (s || 0.55);
      sprayConns.appendChild(K.pipe({ d: 4, fluid: sprayFluid, flow: flow, dir: 1, phaseX: phX, phaseY: phY, points: [S(34, 124), S(52, 124)] }));
      sprayConns.appendChild(K.pipe({ d: 4, fluid: sprayFluid, flow: flow, dir: 1, phaseX: phX, phaseY: phY, points: [S(50, 124), S(spx + 4, 124)] }));
      sprayConns.appendChild(K.pipe({ d: 4, fluid: sprayFluid, flow: flow, dir: 1, phaseX: phX, phaseY: phY, points: [S(spx, 124), S(spx, 133)] }));
      seatSpray(s || 0.55);
    }
    /* The three runs carry on from the spray line: its marks, its colour, its state (std_pipe seat / follow). On a bare mount
     * they keep their own water at `sprayTemp`. */
    var sprayJoin = null, sprayState = null;
    function sprayRuns(fn) { for (var i = 0; i < sprayConns.childNodes.length; i++) fn(sprayConns.childNodes[i].childNodes, i); }
    function seatSpray(s) {
      if (!sprayJoin) return;
      var runs = [[[34, 124], [52, 124]], [[50, 124], [spx + 4, 124]], [[spx, 124], [spx, 133]]];
      sprayRuns(function (k, i) { if (k[2]) StdPipe.seat(k[2], runs[i].map(function (q) { return [q[0] * s, q[1] * s]; }), sprayJoin, (runs[i][0][0] - 32) * s); });
      paintSpray();
    }
    function paintSpray() {
      if (sprayState) sprayRuns(function (k) { k[1].setAttribute('stroke', sprayState.bore); if (k[2]) StdPipe.follow(k[2], sprayState); });
    }
    rebuildSprayPipes(null, false, true);

    // ---- level gauge (LVL bar, red top/bottom zones, marker at level) ----
    // The gauge keeps the design's original 160..470 span — it is an instrument
    // strip, not a cutaway, so it no longer shares pixels with the water band.
    var barX = 21, barW = 9, barTop = 160, barBot = 470, barH = barBot - barTop;
    function wlY(pct) { return barBot - (pct / 100) * barH; }
    var gEls = [h('rect', { x: barX - 2, y: barTop - 2, width: barW + 4, height: barH + 4, rx: 3, fill: '#0b1119', stroke: '#25333e', strokeWidth: 1 })];
    [[0, 12, '#ef4d2e'], [12, 88, '#43d17a'], [88, 100, '#ef4d2e']].forEach(function (z) {
      gEls.push(h('rect', { x: barX, y: wlY(z[1]), width: barW, height: wlY(z[0]) - wlY(z[1]), fill: z[2], opacity: 0.82 }));
    });
    [0, 50, 100].forEach(function (pct) {
      gEls.push(h('line', { x1: barX + barW, y1: wlY(pct), x2: barX + barW + 4, y2: wlY(pct), stroke: '#3b4f5e', strokeWidth: 1 }));
    });
    var wlMarker = h('g', null,   /* no transition — broadcast-cadence transform, #613 */
      h('polygon', { points: (barX - 3) + ',0 ' + (barX - 12) + ',-6 ' + (barX - 12) + ',6', fill: '#eaf4fb', stroke: '#0b1119', strokeWidth: 0.6 }),
      h('line', { x1: barX - 3, y1: 0, x2: barX + barW + 7, y2: 0, stroke: '#eaf4fb', strokeWidth: 1.4, strokeDasharray: '4 3' }));
    gEls.push(wlMarker);
    gEls.push(h('text', { x: barX + barW / 2, y: barTop - 8, textAnchor: 'middle', fill: '#5b93b8', fontSize: 10, fontFamily: MONO, letterSpacing: '0.08em' }, 'LVL'));
    // OFF by default on the V2 board (owner, 2026-07-27) — pressurizer level is a
    // vital-parameter tile in the top strip now, so this strip duplicated it beside the
    // vessel. Behind a flag rather than deleted; wlMarker is moved only when it is drawn.
    if (cfg.showGauge !== true) gEls = [];

    // ---- ports ----
    var sprayPort = h('circle', { cx: 32, cy: 124, r: 0.75, fill: 'none', 'data-port': 'spray-in', 'data-fluid': 'coldLeg', 'data-dir': 'left', 'data-size': 'small', 'data-out': '0', 'data-active': '0' });

    var bolted = h('g', null);
    // ---- root svg (controls hidden) ----
    // The vessel keeps its full size and is translated DOWN (not shrunk) so it sits near
    // the bottom of its panel card (the box behind it extends below the item tile), leaving
    // the authored PORV/relief valves above the dome with a short connecting pipe. Overflow
    // is visible, so the lowered vessel simply extends into the card area below the tile.
    //
    // translateX(6px) — the vessel's AXIS ALIGNMENT (#231). Measured on the V2 board: the
    // three centreline ports of the day (the two relief ones have moved to the nozzles since; surge is at viewBox x=100)
    // scanned at world x 1049, while BOTH fittings they join — the surge tee's branch
    // (ims2kt7fu64/c) and the PORV block valve (imrppb3kuav/b) — sit at 1055. The surge
    // line and the PORV tap therefore each ran 6 px out of plumb between two horizontal
    // flange bars, which is the "pressurizer sits a little left" the owner reported.
    // The 6 px is two authored errors compounding: the design's crop puts the vessel axis
    // 10 px LEFT of the tile centre (viewBox spans 10..230, centre 120, vessel cx 100),
    // and the tile itself (left 1005, width 108, centre 1059) sits 4 px RIGHT of the 1055
    // axis its neighbours share. Both are diagram-side, and the board is generated, so the
    // correction lives here as one measured offset in CANVAS px (a CSS transform on the
    // tile's own pixel space, exactly like the translateY above). board_check.html pins the
    // result, so a re-export that moves either tile turns that check red instead of
    // silently restoring the jog — if it does, re-measure, don't just bump this number.
    var svg = h('svg', {
      viewBox: '10 90 220 466', preserveAspectRatio: 'xMidYMid meet',
      style: { width: '100%', height: '100%', overflow: 'visible', display: 'block', transform: 'translate(6px,84px)' }
    },
      defs,
      RD.BoardChoice && !RD.BoardChoice.classic ? null : h('path', { 'data-role': 'foot', d: 'M58,512 L50,552 L64,552 L70,530 Z M142,512 L150,552 L136,552 L130,530 Z', fill: '#3a4c59', stroke: EDGE, strokeWidth: 1.4 }),   // skirt: the classic board only (owner, 2026-12-28, no feet)
      h('path', { d: outer, fill: CUT, stroke: CUTHI, strokeWidth: 1.8 }),
      h('path', { d: inner, fill: INNER, stroke: EDGE, strokeWidth: 2 }),
      h('g', { clipPath: 'url(#' + ids.clip + ')', 'data-no-outline': '1' }, steamRect, steamRun, waterRect, plume),
      surgeGo.g && [h('clipPath', { id: ids.clip + 'Go' }, h('rect', { x: cx - 30, y: 440, width: 60, height: MOUTH - 440 })), surgeGo.g],
      heatGlow,
      h('g', null, heaterRods.map(function (r) { return [r.sheath, r.hot, r.plug]; })),
      surgeArt.steel, surgeBore, surgeMix, surgeNz.g, surgeArt.light, reliefG,
      heaterBubbles,
      NEW ? mist.el : [sprayFan, sprayNozGlow, sprayDrops],
      sprayConns,
      h('path', { 'data-role': 'pzr-nozzle', d: 'M93,118 L107,118 L107,132 L112,142 L88,142 L93,132 Z', fill: CUTHI, stroke: EDGE, strokeWidth: 1.4 }),   // spray nozzle
      h('g', { clipPath: 'url(#' + ids.clip + ')', 'data-no-outline': '1' }, surfLine),   // over every rod, drop and bubble: nothing hides the level
      bandG,   // over the bubbles, which ran across its numbers (owner, 2026-12-22)
      // ports
      sprayPort,
      h('circle', { cx: cx, cy: SURGE_Y, r: 0.75, fill: 'none', 'data-port': 'surge', 'data-fluid': 'hotWater', 'data-dir': 'down', 'data-size': 'medium', 'data-out': '0' }),
      // the relief line bolts to its nozzle's face; the safeties' own flange stands on the other one (no port, no spare flange)
      reliefDx ? h('circle', { cx: tapX, cy: NOZ_TOP, r: 0.75, fill: 'none', 'data-port': 'pressure-tap', 'data-fluid': 'steam', 'data-dir': 'up', 'data-size': 'small', 'data-out': '0' }) : null,
      bolted, h('g', null, gEls));

    /* the flanges of the three lines drawn on the vessel's own nozzles: over the necks, which hid the board's behind them */
    function flanges(s) {
      clearEl(bolted); bolted.setAttribute('transform', 'scale(' + (1 / s).toFixed(4) + ')');
      [].forEach(function (q) { if (q) bolted.appendChild(K.flange({ x: q[0] * s, y: q[1] * s, angle: q[2], d: q[3] })); });
    }
    var unwatch = StdPipe.watchScale(svg, function (s) {
      if (!lastS || Math.abs(s - lastS) / s > 0.015) { lastS = s; flanges(s); surgeNz.place(s, [[100, SURGE_Y], [100, 500]]); surgeGo.place(s, [{ p: [[100, SURGE_Y], [100, 505], [96, 485], [100, 462]], mouth: SURGE_Y - MOUTH, level: false }]); if (reliefNz) reliefNz.place(s, [[tapX, NOZ_TOP], [tapX, 130]]); rebuildSprayPipes(s, !!lastSprayOn, lastShowFlow !== false);
        // Chrome paints SVG text at the scale it was laid out at: lay the band's text out again (see relayText, comp_steam_generator.js)
        [bandLo, bandHi, bandMid].forEach(function (e) { var x = e.getAttribute('x'); if (x) { e.setAttribute('x', +x + 0.01); e.setAttribute('x', x); } }); }
    });

    // A bubble born above the surface (the level is down among the heaters) is not drawn at all.
    function aimBubble(el, startY, surfY) {
      var dry = startY <= surfY;
      if (dry !== !!el.__dry) { el.__dry = dry; if (dry) el.setAttribute('display', 'none'); else el.removeAttribute('display'); }
      if (!dry) el.style.setProperty('--pzr-rise', (startY - surfY).toFixed(1) + 'px');
    }
    // Re-aim the EXISTING bubbles at a moved water surface, without rebuilding them.
    // Writing a CSS custom property does not restart an animation — only replacing the
    // element (or reassigning `animation`/`animationDelay`) does. Each bubble's `cy` is
    // its fixed start, so the new travel is just cy − surfY, exactly as rebuild computes
    // it. This is what lets the level drop OUT of the rebuild key: a draining plant moves
    // the surface continuously, and re-aiming is free where rebuilding is a visible pop.
    function retargetHeaterBubbles(surfY) {
      for (var n = heaterBubbles.firstChild; n; n = n.nextSibling) {
        if (n.nodeType !== 1) continue;
        aimBubble(n, +n.getAttribute('cy'), surfY);
      }
    }

    function rebuildHeaterBubbles(hFrac, surfY) {
      // POOLED, not torn down (2026-08-06) — same fix as the SG and the vessel. A teardown
      // of ~35 animated circles is what the owner's "brief blank" looks like when the
      // compositor presents a frame mid-rebuild (ui/app.js's rAF note), and reused elements
      // keep their running animation instead of snapping back to phase 0.
      /* born along the rods' heated length and just above it, across the width of the bank */
      var span = RODS[3] - RODS[0] + 4, zone = bankBot - bankTop + 10;
      var want = hFrac <= 0.02 ? 0 : Math.round(3 + hFrac * 32);
      var kids = heaterBubbles.childNodes;
      for (var i = 0; i < want; i++) {
        var x = RODS[0] - 2 + ((i * 19 + (i % 5) * 7) % span);
        var startY = +(bankTop - 14 + ((i * 23) % zone)).toFixed(1);
        var dur = (2.2 - hFrac * 1.3 + (i % 4) * 0.28).toFixed(2);
        var delay = (i * 0.19).toFixed(2);
        var r = (1 + (i % 3) * 0.4 + hFrac * 2.4).toFixed(2);
        var op = Math.min(0.9, 0.12 + hFrac * 2);
        var el = kids[i];
        if (!el) {
          el = h('circle', { fill: '#fff1ea',
            style: { transformBox: 'fill-box', transformOrigin: 'center' } });
          heaterBubbles.appendChild(el);
        }
        if (el.getAttribute('cx') !== String(x)) el.setAttribute('cx', x);
        if (el.getAttribute('cy') !== String(startY)) el.setAttribute('cy', startY);
        if (el.getAttribute('r') !== r) el.setAttribute('r', r);
        if (el.getAttribute('opacity') !== String(op)) el.setAttribute('opacity', op);
        if (!el.__anim) {
          el.style.animation = 'pzrBubbleRise ' + dur + 's linear infinite';
          el.style.animationDelay = delay + 's';
          el.__anim = +dur;
        }
        el.__animRate = el.__anim / dur;   // std_pipe tickAnimations: a new duration would jump the bubble
        aimBubble(el, startY, surfY);
      }
      while (heaterBubbles.childNodes.length > want) heaterBubbles.removeChild(heaterBubbles.lastChild);
    }

    function rebuildSprayDrops(sprayFrac) {
      clearEl(sprayDrops);
      var N = Math.round(12 + sprayFrac * 18);
      for (var i = 0; i < N; i++) {
        var dx = -26 + (i * (52 / N));
        var delay = (i * 0.055).toFixed(2);
        var dur = (0.5 + (i % 3) * 0.1).toFixed(2);
        var r = 2 + (i % 3) * 0.6;
        sprayDrops.appendChild(h('circle', { cx: spx + dx * 0.75, cy: spyMouth, r: r, fill: '#5aa0e6', opacity: 0.95,
          style: { animation: 'sprayFall ' + dur + 's linear infinite', animationDelay: delay + 's', transformBox: 'fill-box' } }));
      }
    }

    // ---- update ----
    var last = {};
    function update(props) {
      props = props || {};
      var level = clampN(num(props.level, 58), 0, 100);
      var heaterOn = props.heaterOn !== false && props.heaterOn !== undefined ? !!props.heaterOn : (props.heaterOn === undefined ? true : false);
      // treat missing heaterOn as "auto on" so a bare temp/level update still shows heaters
      if (props.heaterOn === undefined) heaterOn = true;
      var heaterPower = heaterOn ? clampN(num(props.heaterPower, 35), 0, 100) : 0;
      var spray = !!props.spray;
      var temp = num(props.temp, 345);
      /* THE PLANT'S OWN HEATER BAND (#473). Absent, the bare-mount default stands and the bank
       * is drawn where it was authored; wired, it is the engine's `HEATERS.elev_*_pct`, so the
       * drawn elevation and the modelled one are the same two numbers. A malformed pair is
       * IGNORED rather than half-applied — a bank drawn from one good and one bad number would
       * look like a working feature. */
      var he = props.heaterElevPct;
      if (he && he.length === 2 && isFinite(he[0]) && isFinite(he[1]) && he[1] > he[0] &&
          (he[0] !== elevPct[0] || he[1] !== elevPct[1])) {
        elevPct = [he[0], he[1]];
        placeHeaters();
        last.bubbleKey = null;          /* the bubbles are born on the bank — re-seed them */
      }
      if (isFinite(props.normLo) && isFinite(props.normHi) && props.normHi > props.normLo &&
          (last.normLo == null || Math.abs(props.normLo - last.normLo) >= 0.5 || Math.abs(props.normHi - last.normHi) >= 0.5)) {   // half a point, not noise
        last.normLo = props.normLo; last.normHi = props.normHi;
        placeBand(props.normLo, props.normHi);
      }
      var glowOn = props.glow !== false;
      var showFlow = props.showFlow !== false;

      if (!(Math.abs(temp - last.temp) < 0.5)) {   // half a degree: not on noise
        var waterC = StdPipe.phaseTempColor('water', temp);
        var steamC = StdPipe.phaseTempColor('steam', temp);
        // #350 item 20 inverted the kit: `bore` is now the fluid colour at full strength
        // and `flow` is the darker dash. These stops are a WATER/STEAM BODY shaded with
        // depth, so they take bore at the surface and flow below — which reproduces the
        // shading this component has always had, rather than turning it upside down.
        waterStops[0].setAttribute('stop-color', waterC.bore);
        waterStops[1].setAttribute('stop-color', waterC.flow);
        steamGrad.setAttribute('color', steamC.bore);
        mixStops.forEach(function (q) { q.setAttribute('stop-color', waterC.flow); });
        if (!surgeNz.joined()) surgeBore.setAttribute('fill', waterC.flow);
        last.temp = temp;
      }

      // levelY = the water surface in the vessel, placed BY VOLUME across the full cavity
      // (#473 — see yForLevel; this was a linear height ramp and drew the surface up to 18 px
      // out, worst exactly at the heater bank's elevation);
      // wlY(level) = the same reading on the LVL strip, which has its own span.
      var levelY = yForLevel(level);
      if (level !== last.level) {
        steamRect.setAttribute('height', String(Math.max(0, levelY - 96)));
        waterRect.setAttribute('y', String(levelY));
        waterRect.setAttribute('height', String(Math.max(0, waterBot + 20 - levelY)));
        surfLine.style.transform = 'translate(0px,' + levelY.toFixed(2) + 'px)';
        if (cfg.showGauge === true) wlMarker.style.transform = 'translate(0px,' + wlY(level).toFixed(2) + 'px)';
        last.level = level; mouth();
      }

      // THE GLOW AND THE BUBBLE FIELD ARE SPLIT, and the split is the whole fix
      // (2026-08-06). They used to share one guard, which meant they shared its
      // sensitivity — and a REBUILD needs a far coarser trigger than an attribute write.
      //
      // The glow is `setAttribute` only, so it costs nothing and should track the raw
      // reading: a heater that is smoothly modulating should glow smoothly.
      if (heaterPower !== last.heaterPower || glowOn !== last.glowOn) {
        var hFrac = heaterPower / 100;
        /* the first tenth takes the rod from steel to ember: the at-power bank holds near 10 %, which one linear ramp drew
         * as cold steel */
        for (var hi = 0; hi < 3; hi++) heatStops[hi].setAttribute('stop-color', hFrac < 0.1 ? mix(HSTEEL, HEMBER, hFrac / 0.1) : mix(HEMBER, HHOT[hi], (hFrac - 0.1) / 0.9));
        heatGlow.setAttribute('opacity', String(Math.min(0.42, 0.05 + hFrac * 0.42)));
        heatGlow.style.display = (glowOn && heaterPower > 4) ? '' : 'none';
        last.heaterPower = heaterPower; last.glowOn = glowOn;
      }

      // The bubble field is a clearEl() + re-append of ~35 styled circles, so every
      // rebuild is a fresh CSS animation from t=0 AND a re-staggered animationDelay —
      // the field visibly snaps back into a synchronized start. That is the flicker the
      // owner reported on 2026-08-06 ("when it flickers the steam bubbles restart their
      // animation … the larger the transients the more flickering").
      //
      // The rebuild key is the bubble COUNT's input only. `heaterPower` was a RAW FLOAT
      // straight off the proportional controller, so any modulation at all rebuilt the
      // field every broadcast — #233 had already coarsened the LEVEL term to ~3 px for
      // exactly this reason, but the two sat in an `||`, so the un-quantised neighbour
      // reopened the hole the quantisation closed. MEASURED before this, MSIV closure at
      // power: 312 pressurizer rebuilds in 10 plant-minutes, 26 % of all renders — at the
      // 20 Hz transient cadence about five animation restarts a second.
      //
      // The LEVEL is deliberately NOT in this key any more. It changes the travel, not the
      // population, and travel can be re-aimed in place (see retargetHeaterBubbles) — so a
      // draining plant, which moves the surface every single broadcast, now costs nothing.
      // Quantising it instead would only have traded a fast pop for a slower one.
      //
      // 5 % of heater power is well inside one bubble of the ~35 the field holds, so
      // nothing observable is lost by not redrawing between the steps.
      // Held until the power moves 4 past the step, so noise on a step edge does not redraw the field.
      var bubbleKey = last.bubbleKey;
      if (bubbleKey == null || heaterPower === 0 || Math.abs(heaterPower - bubbleKey * 5) > 4) bubbleKey = Math.round(heaterPower / 5);
      if (bubbleKey !== last.bubbleKey) {
        last.bubbleKey = bubbleKey;
        rebuildHeaterBubbles(heaterPower / 100, levelY);
      } else if (levelY !== last.bubbleSurfY) {
        retargetHeaterBubbles(levelY);
      }
      last.bubbleSurfY = levelY;

      // live spray-water temperature (tcold from the wiring) — repaint the internal
      // spray runs IN PLACE when it moves materially (≥1 °C). A rebuild would restart
      // the dash animation (#233); stroke writes don't. rebuildSprayPipes reads
      // lastSprayTemp itself, so scale/spray rebuilds keep the live colour too.
      var sprayTemp = props.sprayTemp;
      if (sprayTemp != null && isFinite(sprayTemp) && (lastSprayTemp == null || Math.abs(sprayTemp - lastSprayTemp) >= 1)) {
        lastSprayTemp = sprayTemp;
        var sc = StdPipe.phaseTempColor('water', sprayTemp);
        if (!sprayState) for (var pi = 0; pi < sprayConns.childNodes.length; pi++) {
          var pg = sprayConns.childNodes[pi].childNodes;   // [case, bore, flow?]
          if (pg[1]) pg[1].setAttribute('stroke', sc.bore);
          if (pg[2]) pg[2].setAttribute('stroke', sc.flow);
        }
      }
      if (spray !== last.spray) {
        var sprayFrac = spray ? 1 : 0;
        sprayFan.style.display = spray ? '' : 'none';
        sprayNozGlow.style.display = spray ? '' : 'none';
        sprayDrops.style.display = spray ? '' : 'none';
        if (spray && !NEW) { sprayFan.setAttribute('opacity', String(0.1 + 0.14 * sprayFrac)); rebuildSprayDrops(sprayFrac); }
        sprayPort.setAttribute('data-active', spray ? '1' : '0');
        lastSprayOn = spray;
        rebuildSprayPipes(lastS, spray, showFlow);
        last.spray = spray;
      }
      if (NEW) mist.set(typeof props.sprayFlow === 'number' && isFinite(props.sprayFlow) ? props.sprayFlow : spray ? 100 : 0, levelY);
      if (showFlow !== last.showFlow) {
        lastShowFlow = showFlow;
        rebuildSprayPipes(lastS, !!lastSprayOn, showFlow);
        last.showFlow = showFlow;
      }
    }

    update({});

    return {
      el: svg,
      update: update,
      // the spray line's internal runs, the surge nozzle and the relief nozzles are painted from the pipes on them
      joinPipe: function (id, j) {
        if (id === 'spray-in') { sprayJoin = j; sprayState = null; return true; }
        if (id === 'pressure-tap' && reliefNz) { reliefNz.joinPipe(j); return true; }
        if (id !== 'surge') return false;
        surgeNz.joinPipe(j);
      },
      paintLeg: function (id, s) {
        if (id === 'surge') { surgeNz.paintLeg(s); surgeState = s; mouth(); return; }
        // the relief line's first pipe; the safeties stand on the same steam (or water), at rest
        if (id === 'pressure-tap') { if (reliefNz) { reliefNz.paintLeg(s); reliefBores[1].setAttribute('fill', s.bore); } steamRun.run(reliefDx && s.moving && s.phase !== 'water'); return; }
        var first = !sprayState; sprayState = s; if (NEW) mist.colour();
        if (first) rebuildSprayPipes(lastS, !!lastSprayOn, lastShowFlow !== false); else paintSpray();
      },
      legEls: function (id) { if (id === 'surge') return surgeNz.els(); if (id === 'pressure-tap') return reliefNz ? reliefNz.els() : null; var k = id === 'spray-in' && sprayConns.firstChild; return k ? { bore: k.childNodes[1], flow: k.childNodes[2] } : null; },
      destroy: function () { offGo(); if (offBeat) offBeat(); if (unwatch) { unwatch(); unwatch = null; } }
    };
  }
})();
