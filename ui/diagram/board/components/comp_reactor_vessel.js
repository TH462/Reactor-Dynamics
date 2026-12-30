/* comp_reactor_vessel.js — 'Reactor Vessel v2' ported from
 * inbox/design_import/Reactor Vessel v2.dc.html per PORTING_CONTRACT.md.
 *
 * Vessel art only: the final diagram uses showControls:false, so the CONTROL/
 * SHUTDOWN GROUP hold-button pods, SCRAM cover, debug panel and telemetry
 * callback were not ported (external panels exist elsewhere on the board).
 * The internal rod-worth/power rAF loop is stripped — update() drives display:
 *   update({ regFrac, shutFrac, power, coreInv, boil, glow, showFlow })
 * Redrawn 2026-12-22 (owner: "I want you to design upgraded versions of the major components"): shell in
 * section, bolted head, five three-pin fuel bundles with grids and nozzles, four control rods, each one piece from its drive to the core.
 * CORE DAMAGE (2026-11-12, OWNER: "add a core melting animation to the diagram"), all four
 * read off the plant and none of them latched or advanced here, so the drawing cannot show
 * a melt the plant is not having (rewind the plant and the drawing rewinds with it):
 *   update({ cladC, oxFrac, damaged, melted })
 *   cladC    peak cladding temperature, degC. Above 400 the rods take a heat colour of their
 *            own (dull red -> orange -> yellow-white by 1850) whatever the fission power is,
 *            and an overheat halo grows behind them.
 *   oxFrac   fraction of the cladding thickness oxidised, 0..1. ONCE `damaged` IS SET (never
 *            before) the rods lose their shape as it approaches 0.17, the 10 CFR 50.46 embrittlement criterion the engine carries:
 *            they shorten from the top, bow and droop (owner, 2026-12-11), and a debris bed builds on the lower core plate.
 *   damaged  the engine's fuel-damage latch (cladding past 2200 degF): the halo pulses.
 *   melted   the engine's fuel-melt latch: the rods are stubs and a molten pool lies in the
 *            core and the lower plenum.
 * THE NEW BOARD DRAWS THE DAMAGE IN STAGES (owner, 2026-12-29: "the melted core jumps abruptly from fine to melted quickly with no slightly
 * damaged state"). The classic board keeps the drawing above. See `applyStages`; from the engine's own record (pwr2_damage `record`), all 0..1:
 *   dmgLen                     how much of the fuel, from the top, stood uncovered past the damage limit
 *   cladDmg, cladMelt, fuelMelt   how far past its limit each has gone: 0 where the plant crosses it
 * WHERE THE WATER STANDS (2026-12-22, OWNER: "We should add bottom of the vessel able to drain. We could add a froth
 * layer."), from the engine's own nodes; a plant that publishes none of the four keeps a full lower plenum and no froth:
 *   coreInv                    the level the RODS see, 0..100: the top of the mixture (the wiring's comment has its law)
 *   lpVoid, dcVoid             void fraction of the lower plenum and of the downcomer
 *   coreVoid, headVoid         void fraction of the core and of the hot side above it
 * The liquid those four hold is stacked from the bottom of the vessel (`stack`), and whatever stands between that water and
 * the top of the mixture is FROTH.
 * TWO DRAWINGS OF ONE VESSEL (2026-12-28). The classic board of 1.12 keeps the vessel above, line for line (run_pwr2_board_art holds it). The new board has
 * a truer section: water up to the inside of the head, the thick support plate hung between the flange halves, guide tubes over every rod, support columns,
 * the upper core plate, the baffle, the forging under the core and the instrument tubes through the bottom. SHAPE holds what the two place differently.
 *   headT degC, headSteam 0..1   the head's own water and steam, from the plant (new board only). Without them it follows the inlet and the plenum.
 * Rod motion arrives at snapshot cadence, so rod position is applied as a CSS
 * transform on moving groups instead of per-frame geometry rebuilds; bubble
 * rise / flow dashes are pausable CSS keyframes. The transform carried a
 * `transition: transform 0.3s linear` "so snapshot-cadence updates glide" until
 * #613 wave 3 measured what it cost — see the rodGroup comment and the rule in
 * std_pipe.js's tickAnimations block.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Reactor Vessel v2'] = { build: build };

  // Geometry constants.
  var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', INNER = '#0b141b', STEEL = '#7d92a0', STEEL2 = '#5d7383', PLATE = '#6c8292';
  var coreL = 183, coreR = 377, coreTop = 276, coreBot = 454;
  /* THE CORE FLUID COLUMN'S OWN EXTENTS (#516 item 5, owner playtest 2026-08-29: the water started above the
   * rods and overlapped the plenum fluid instead of meeting it). The column runs from the plenum fluid's foot
   * down to the lower support plate's flow holes, so water stands from the plate to the plenum without a gap. */
  /* #825 (owner playtest 2026-11-03: "the water flowing up between the rods never quite reaches the upper hot side
   * water ... the moving water should extend up to this water above it"): the column runs up past the bundles' top
   * nozzles into the plenum fluid. There is no plate across the top of the core to stop it. */
  var poolTop = coreTop - 7, poolBot = 472, poolH = poolBot - poolTop;   /* 269..472, 203 */
  var coreW = coreR - coreL, coreH = coreBot - coreTop, cx = 280;
  /* A ROD (drawn fully in): the lit drive rod from driveTop down to the core's top, then the absorber down to its foot. Travel is
   * coreH, one for one, so fully out the foot is at coreTop and the drive rod's top stands coreH higher, just inside the window. */
  var driveTop = 166, winTop = -15, housBot = 177;
  /* THE CONTROL PAIR IS STAGGERED (owner, 2026-12-22: "Should we stagger the control rods"). The board's 627 steps are the count of
   * a four-bank overlap program: each bank is released when the one before it is 131 of 231 steps out (WTSM 8.1 8.1.5.4,
   * ML11223A252; pwr2_kinetics.js). Two rods stand for the four banks, so the second is released at 131/231 of the first. The
   * plant still has ONE control bank: this is only how its position is drawn. The shutdown pair moves together. */
  var STAGGER = 131 / 231;
  function leadFrac(w) { return clamp(w * (1 + STAGGER), 0, 1); }
  function followFrac(w) { return clamp(w * (1 + STAGGER) - STAGGER, 0, 1); }
  /* plenum: the top of the hot water above the core (the new drawing: under the support plate, 152 to 168); dc: the top of the annulus (the new one runs it up
   * to the barrel's flange); out: where the outlet leaves the barrel; plate: the core plate's height; line: the highest water line drawn; LX, RX, fall: the
   * annulus's two lines and where the left ones start. */
  var SHAPE = {
    classic: { plenum: 160, dc: 240, out: 377, plate: 12, line: 172, LX: [159, 169], RX: [401, 391], fall: 244 },
    cut: { plenum: 168, dc: 168, out: 382, plate: 11, line: 170, LX: [157.2, 166.6], RX: [402.8, 393.4], fall: 214 }
  };
  // the new drawing's own: support plate, head, core barrel (outer faces, wall), upper core plate, forging, guide tubes, and how far the shafts' tops travel
  var plateTop = 152, plateBot = 168, domeTop = 76, BL = 173, BR = 387, BW = 5, UCP = 266, FY = 498, FH = 17, GT = 9, gtTop = 100, TOPS = 44;
  var legGapTop = 203, legGapBot = 226;
  var fuelXs = [196, 238, 280, 322, 364];              // fuel-bundle x centers (5)
  var ctrlXs = [217, 259, 301, 343];                    // rod x centers: control, shutdown, control, shutdown
  var PIN_DX = [-7, 0, 7], PIN_W = 6.2, pinTop = 280, pinBot = 452, pinH = pinBot - pinTop;
  /* THE VESSEL'S LIQUID, STACKED (2026-12-22). Water runs to the bottom, so the lower plenum fills first, out of the core side
   * and the downcomer in proportion to what each holds; what is left stands in each at its own height. Below the core plate
   * that is one surface; above it the two legs stand apart only when the engine says they hold different amounts (a refill:
   * downcomer full, core still steam). VOL is the engine's node volumes, ft3 (pwr2_geometry NODES; run_pwr2_board holds the
   * pair). The downcomer is read on the core side's own height scale, so equal void draws one level across the vessel; it
   * shows only the part below its own top. body 0..1: the froth fades out over the vessel's last 5 ft3 (2 % of it), because the
   * published uncovery settles over a minute and would otherwise hold foam over an empty vessel. fill 0..1, yIn, yDc: canvas y of the water inside the barrel and outside it. */
  var VOL = { lp: 49, dc: 62.5, core: 72.8, up: 67.9 }, headBot = 590, DRY = 0.02;
  /* CORE-BOTTOM FLOW CHANNELS (#809 item 5, owner playtest 2026-09-27: "simulate the water channels at the bottom of
   * the core"). Once a casing-coloured block under every rod; now the lower support plate itself, with one flow
   * hole per rod (9 = 5 fuel + 4 control) painted as the water passing through it. */
  var plateY = 463;

  /* THE WATER'S PATH (owner, 2026-12-23: "I would like it to be easier to follow the path of the water flow."; 2026-12-26: "there could be two going up each
   * channel, one on either side of the control rod so they can be seen when the rod is in", and the flows "the same size"). In at the cold nozzle on the pipe's two
   * lines, down the annulus, round the lower head, up on both sides of every rod, and together into the hot pipe's two lines. The marks are the pipes' own
   * (std_pipe MARK), one size all the way; the depth at which each path rounds the head is found (tie) so that its marks meet the pipes' at BOTH nozzles
   * and marks that share a line lie on each other. SIDE: how far off the rod's middle they rise; NZX: where the pipes are welded on, 8 canvas px off the shell. */
  var SIDE = 7.6, NZX = 438;
  function bez(a, b, c, d) {
    var out = [];
    for (var i = 0; i <= 12; i++) { var t = i / 12, u = 1 - t; out.push([0, 1].map(function (k) { return u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]; })); }
    return out;
  }
  function arcLen(p) { for (var i = 1, n = 0; i < p.length; i++) n += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return n; }
  function round(o, x, y) { return bez([o, 500], [o, y], [x, y], [x, 486]); }

  function ensureStyles() {
    if (document.getElementById('bd-reactorvessel-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-reactorvessel-styles';
    s.textContent =
      '@keyframes bubbleRiseS{0%{transform:translateY(0);opacity:0}14%{opacity:1}82%{opacity:1}100%{transform:translateY(-80px);opacity:0}}' +
      '@keyframes bubbleRiseM{0%{transform:translateY(0);opacity:0}12%{opacity:1}85%{opacity:1}100%{transform:translateY(-130px);opacity:0}}' +
      '@keyframes bubbleRiseL{0%{transform:translateY(0);opacity:0}10%{opacity:1}88%{opacity:1}100%{transform:translateY(-180px);opacity:0}}' +
      '@keyframes cherBreathe{0%,100%{opacity:0.82}50%{opacity:1}}' +
      '@keyframes corePulse{0%,100%{opacity:0.7}50%{opacity:1}}' +
      '@media (prefers-reduced-motion: reduce){.rv-core-pulse{animation:none!important}.rv-froth-b{animation:none!important}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function mixArr(a, b, t) {
    t = clamp(t, 0, 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function hexArr(x) { var n = parseInt(x.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function frac(v) { return v == null || !isFinite(v) ? null : clamp(v, 0, 1); }
  function rgbStr(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }

  function build(cfg, env) {
    ensureStyles();
    var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic), G = NEW ? SHAPE.cut : SHAPE.classic, LX = G.LX, RX = G.RX, OUT = G.out, dcTop = G.dc, plateH = G.plate;
    var hotresFullTop = G.plenum, hotresFullH = coreTop - hotresFullTop;
    /* THE WATER LINE'S TWO SPANS: the plenum drains down to the top of the fuel, and the uncovered share of the core (0 to 1)
     * runs over the drawn pins, pinTop to pinBot, so the line leaves the fuel exactly when the core is dry. */
    var plenumH = pinTop - hotresFullTop;   // 120
    function rise(v) { return v <= VOL.core ? poolBot - (poolBot - pinTop) * v / VOL.core : pinTop - plenumH * (v - VOL.core) / VOL.up; }
    function stack(lpV, dcV, coreV, upV) {
      var lp = VOL.lp * (1 - lpV), inn = VOL.core * (1 - coreV) + VOL.up * (1 - upV), dc = VOL.dc * (1 - dcV);
      var need = VOL.lp - lp, have = inn + dc, liquid = lp + have;
      // the steam's share of everything below the height y
      function steam(y) { var up = y >= poolBot ? 0 : y > pinTop ? VOL.core * (poolBot - y) / (poolBot - pinTop) : VOL.core + VOL.up * (pinTop - y) / plenumH, all = (y >= poolBot ? VOL.lp * (headBot - y) / (headBot - poolBot) : VOL.lp) + up * (1 + VOL.dc / (VOL.core + VOL.up)); return all > 0 ? clamp(1 - liquid / all, 0, 1) : 1; }
      if (have <= need) {
        var fill = Math.max(0, ((lp + have) / VOL.lp - DRY) / (1 - DRY)), y = headBot - (headBot - poolBot) * fill;
        return { fill: fill, yIn: y, yDc: y, body: Math.min(1, (lp + have) / 5), steam: steam };
      }
      var keep = 1 - need / have; inn *= keep; dc *= keep;
      return { fill: 1, body: 1, steam: steam, yDc: Math.max(dcTop, rise(dc / VOL.dc * (VOL.core + VOL.up))), yIn: rise(inn) };
    }
    var h = env.h;
    var K = env.StdPipe.createKit(h);
    var gid = env.uid('rv');
    var ids = {
      cflow: gid + 'Cflow', cdash: gid + 'Cdash', fuel: gid + 'Fuel', inner: gid + 'Inner',
      poolClip: gid + 'PoolClip', cher: gid + 'Cher', cherCore: gid + 'CherCore'
    };
    var R = {};   // refs to dynamic elements
    var st = { regFrac: 0.8333, shutFrac: 0.8333, power: 1, coreInv: 100, boil: 45, glow: true, showFlow: true, tcold: 290, thot: 320, cherenkov: 70,
               cladC: 300, oxFrac: 0, damaged: false, melted: false, dmgLen: null, cladDmg: null, cladMelt: null, fuelMelt: null, hotVoid: 0, lpVoid: null, dcVoid: 0, coreVoid: 0, headVoid: 0, headT: null, headSteam: null };
    var last = {};
    var lastBoil = -1;
    /* filter-free halo (#613 wave 4) — see RD.BoardH.softGlow. */
    var gMelt = RD.BoardH.softGlow(gid + 'MeltGlow', 'rgb(255,96,30)');   // the overheat halo (core damage)

    var innerD = 'M152,162 A128 84 0 0 1 408,162 L408,536 A128 54 0 0 1 152,536 Z';
    // a drive housing's round-body shading: one light, upper left
    function houseGrad(xc) {
      return h('linearGradient', { id: gid + 'House' + xc, gradientUnits: 'userSpaceOnUse', x1: xc - 10, x2: xc + 10, y1: 0, y2: 0 },
        [['0', '#16212a'], ['0.14', '#394b57'], ['0.34', '#7b909e'], ['0.46', '#647987'], ['0.78', '#2c3b46'], ['1', '#121b22']].map(function (q) { return h('stop', { offset: q[0], stopColor: q[1] }); }));
    }
    function box(x, y, w, hh, f, sw, rx) { return h('rect', { x: x, y: y, width: w, height: hh, fill: f, stroke: EDGE, strokeWidth: sw || 1, rx: rx || 0 }); }

    // ---- defs (all ids per-instance unique) ----
    var defs = h('defs', null,
      h('linearGradient', { id: ids.cflow, gradientUnits: 'userSpaceOnUse', x1: '0', y1: coreBot, x2: '0', y2: coreTop },
        R.cflow0 = h('stop', { offset: '0' }), R.cflow1 = h('stop', { offset: '0.5' }), R.cflow2 = h('stop', { offset: '1' })),
      // The streams through the core run the same inlet to exit temperature sweep as the water they sit in, lit (LIGHT).
      R.cdashG = h('linearGradient', { id: ids.cdash, gradientUnits: 'userSpaceOnUse', x1: '0', y1: coreBot, x2: '0', y2: coreTop },
        R.cdash0 = h('stop', { offset: '0' }), R.cdash1 = h('stop', { offset: '0.5' }), R.cdash2 = h('stop', { offset: '1' })),
      h('linearGradient', { id: ids.fuel, x1: '0', y1: '0', x2: '1', y2: '0' },
        R.fuel0 = h('stop', { offset: '0' }), R.fuel1 = h('stop', { offset: '0.4' }), R.fuel2 = h('stop', { offset: '1' })),
      ctrlXs.map(houseGrad),
      h('clipPath', { id: ids.inner }, h('path', { d: innerD })),
      NEW ? h('clipPath', { id: gid + 'DomeClip' }, R.domeClipRect = h('rect', { 'data-role': 'rv-dome-clip', x: 150, y: domeTop, width: 260, height: 100 })) : null,
      /* the downcomer + lower-plenum water body is clipped to the water's surface (owner 2026-11-13: a drained vessel read as full
       * because this body was always drawn to the brim); the froth over it, and over the core, to the band between that surface
       * and the top of the mixture. applyInventory moves all three. */
      h('clipPath', { id: gid + 'BodyClip' }, R.bodyClipRect = h('rect', { 'data-role': 'rv-downcomer-clip', x: 150, y: dcTop, width: 275, height: headBot - dcTop })),
      h('clipPath', { id: gid + 'BodyFrothClip' }, R.bodyFrothRect = h('rect', { 'data-role': 'rv-body-froth-clip', x: 150, y: dcTop, width: 275, height: 0 })),
      // foam: packed bubbles, so a still or reduced-motion board reads it as foam and not as a pale liquid
      h('pattern', { id: gid + 'Foam', patternUnits: 'userSpaceOnUse', width: 26, height: 22 },
        R.foam0 = h('rect', { width: 26, height: 22 }),
        R.foam1 = h('g', null, [[5, 5, 4.2], [15, 4, 3.2], [22.2, 8.6, 3.4], [11.5, 12.2, 4.4], [3.6, 15.4, 2.8], [19.5, 17, 4], [9.8, 19.6, 1.9], [24, 1.8, 1.5]].map(function (c) {
          return h('circle', { cx: c[0], cy: c[1], r: c[2] }); }))),
      h('clipPath', { id: gid + 'FrothClip' }, R.frothClipRect = h('rect', { 'data-role': 'rv-froth-clip', x: coreL, y: coreTop, width: coreW, height: 0 })),
      h('clipPath', { id: ids.poolClip }, R.poolClipRect = h('rect', { 'data-role': 'rv-pool-clip', x: coreL, y: poolTop, width: coreW, height: poolH })),
      // all the water inside the barrel, from its surface down, and the outlet
      h('clipPath', { id: gid + 'WetClip' }, R.wetClipRect = h('rect', { 'data-role': 'rv-wet-clip', x: coreL, y: hotresFullTop, width: 424 - coreL, height: 600 - hotresFullTop })),
      gMelt.def,
      NEW ? [h('clipPath', { id: gid + 'GoClip' }, R.goRect = h('rect', { 'data-role': 'rv-go-clip', x: 150, y: dcTop, width: 273, height: headBot + 20 - dcTop })),
        h('clipPath', { id: gid + 'HotGoClip' }, R.hotGoRect = h('rect', { x: coreL, y: hotresFullTop, width: OUT + 0.5 - coreL, height: coreTop - hotresFullTop })),
        [['Bleed', 424, 397], ['Fade', 424, 392], ['Fall', 424, 392], ['Veil', OUT, OUT + 17]].map(function (q) { return h('linearGradient', { id: gid + q[0], gradientUnits: 'userSpaceOnUse', x1: q[1], x2: q[2], y1: 0, y2: 0 }, R['g' + q[0]] = [1, 0].map(function (a, i) { return h('stop', { offset: i, stopOpacity: a }); })); })] : null,
      NEW ? [h('linearGradient', { id: gid + 'Hot', x1: '0', y1: '0', x2: '1', y2: '0' }, R.hotStops = ['0', '0.4', '1'].map(function (o) { return h('stop', { offset: o }); })),
        h('clipPath', { id: gid + 'HotClip' }, R.hotClip = h('rect', { 'data-role': 'rv-hot-clip', x: 150, y: 200, width: 260, height: 0 })),
        h('clipPath', { id: gid + 'PoolRise' }, R.poolRise = h('rect', { x: 150, y: 600, width: 260, height: 60 }))] : null,
      h('linearGradient', { id: gid + 'Corium', x1: '0', y1: '0', x2: '0', y2: '1' },
        h('stop', { offset: '0', stopColor: '#ffe9a8' }), h('stop', { offset: '0.35', stopColor: '#ff9a2e' }), h('stop', { offset: '1', stopColor: '#a8260f' })),
      // CHERENKOV: radiance from the core. objectBoundingBox units, so the falloff stretches with the ellipse it fills.
      h('radialGradient', { id: ids.cher },
        h('stop', { offset: '0', stopColor: '#a6e2ff', stopOpacity: 0.16 }),
        h('stop', { offset: '0.46', stopColor: '#86d2ff', stopOpacity: 0.22 }),
        h('stop', { offset: '0.6', stopColor: '#55b8ff', stopOpacity: 0.46 }),
        h('stop', { offset: '0.71', stopColor: '#33a0ff', stopOpacity: 0.62 }),
        h('stop', { offset: '0.82', stopColor: '#2286ff', stopOpacity: 0.46 }),
        h('stop', { offset: '0.91', stopColor: '#1d74f7', stopOpacity: 0.3 }),
        h('stop', { offset: '0.97', stopColor: '#1b6bf5', stopOpacity: 0.13 }),
        h('stop', { offset: '1', stopColor: '#1b6bf5', stopOpacity: 0 })),
      h('radialGradient', { id: ids.cherCore },
        h('stop', { offset: '0', stopColor: '#cdefff', stopOpacity: 0.5 }),
        h('stop', { offset: '0.45', stopColor: '#7fd0ff', stopOpacity: 0.3 }),
        h('stop', { offset: '1', stopColor: '#5ab8ff', stopOpacity: 0 }))
    );

    // ---- rod bank: a pair of rods, their two drive housings and the coil yoke that ties them ----
    /* EACH ROD IS ONE PIECE *(OWNER, 2026-12-22, on one drive per bank over two short rods: "it looks like the roads that grow inside
     * just kind of come out of of nothing")*: a lit drive rod over a dark absorber, in one group, drawn over the housing's
     * window, the head and the plenum, so nothing cuts it between its drive and the core. The lit top against the window is
     * the position indication. A step is one `transform` write per bank.
     * NO CSS TRANSITION on that group (#613 wave 3). It carried 'transition: transform 0.3s linear' "so snapshot-cadence
     * updates glide" — but rods move continuously during a startup and under automatic rod control, so the transition was
     * restarted by every broadcast and never idle. See std_pipe.js's tickAnimations comment for the rule and the measurement. */
    function rodGroup(bank, xs) {
      /* the shutdown rods wear pale steel, the control rods the lit cyan: the two kinds stand in turn across the core *(OWNER,
       * 2026-12-22: "Instead of the pair bundled we could do control, shutdown, control , shutdown")*, so colour says which is which */
      var els = [], C = bank === 'control' ? ['#2fa9c0', '#a5ecf7', '#c8f8ff'] : ['#8496a2', '#d5dfe5', '#f2f6f8'];
      if (NEW) return cutRods(bank, xs, els, C);
      xs.forEach(function (x) {   // housing: cap (short: the NUC INSTR card's border is just above), body, window
        els.push(box(x - 5, -26, 10, 8, STEEL, 1.2, 2), box(x - 10, -20, 20, housBot + 20, 'url(#' + gid + 'House' + x + ')', 1.4, 3.5),
          box(x - 13, 2, 26, 8, PLATE, 1.2, 1), box(x - 13, 16, 26, 8, PLATE, 1.2, 1), box(x - 13, 30, 26, 8, PLATE, 1.2, 1),   // the drive's coils, clear of the head
          h('rect', { 'data-role': 'rv-rod-window', x: x - 6.5, y: winTop, width: 13, height: housBot - 5 - winTop, rx: 2, fill: '#22323d', stroke: EDGE, strokeWidth: 1 }));
      });
      var mv = xs.map(function (x) {
        return h('g', { 'data-role': 'rv-rod' }, [
          h('rect', { 'data-role': 'rv-absorber', x: x - 5, y: coreTop, width: 10, height: coreH, rx: 1.5, fill: '#0a1016', stroke: '#a3b6c2', strokeWidth: 1 }),
          h('rect', { x: x - 2.6, y: coreTop + 4, width: 1.8, height: coreH - 12, fill: '#465c6b' }),
          box(x - 5, coreBot - 6, 10, 6, '#7deeff', 0.8, 1),
          h('rect', { 'data-role': 'rv-drive-rod', x: x - 4, y: driveTop, width: 8, height: coreTop - driveTop, rx: 1, fill: C[0], stroke: EDGE, strokeWidth: 1 }),
          h('rect', { x: x - 2.8, y: driveTop + 2, width: 2.6, height: coreTop - driveTop - 6, fill: C[1] }),
          box(x - 5.5, coreTop - 4, 11, 7, CUTHI, 0.9, 1), box(x - 5.5, driveTop - 2, 11, 8, C[2], 1, 1.5)]);
      });
      els.push(h('g', { 'data-role': 'rv-rods', 'data-bank': bank }, mv));
      return { el: h('g', null, els), setW: function (a, b) { [a, b].forEach(function (w, i) { mv[i].style.transform = 'translate(0px,' + (-w * coreH).toFixed(2) + 'px)'; }); } };
    }

    function moved(g, y) { g.style.transform = 'translate(0px,' + y.toFixed(2) + 'px)'; }
    /* THE NEW DRAWING'S RODS. The shaft always runs from its drive down to the core's top, and the absorber, drawn over it, covers what a withdrawn rod has
     * pulled up, so the absorber hangs inside its guide tube. The lit top still shows the position against the dark housing, on a quarter of the scale: the
     * housing above the head is 90 high and the rods travel 178. The shaft's foot stays behind the absorber all the way, so nothing shows that it moves less. */
    function cutRods(bank, xs, els, C) {
      var tops = [], mv = [];
      xs.forEach(function (x) {   // the travel housing, the drive with its three coils, and the narrow nozzle through the head
        var g = 'url(#' + gid + 'House' + x + ')', y1 = 162 - 84 * Math.sqrt(1 - Math.pow((x - 280) / 128, 2));
        els.push(box(x - 4, -26, 8, 6, STEEL, 1.2, 2), box(x - 8, -21, 16, 30, g, 1.3, 3), box(x - 6.5, 44, 13, y1 + 5 - 44, g, 1.3, 1),
          box(x - 10.5, 4, 21, 44, g, 1.3, 2), [8, 21, 34].map(function (y) { return box(x - 13, y, 26, 9, PLATE, 1.2, 1.5); }),
          h('rect', { 'data-role': 'rv-rod-window', x: x - 4.5, y: -17, width: 9, height: y1 + 22, rx: 1.5, fill: '#22323d' }));
        tops.push(h('g', { 'data-role': 'rv-shaft' }, [
          h('rect', { 'data-role': 'rv-drive-rod', x: x - 3, y: -16, width: 6, height: coreTop + 16, fill: C[0], stroke: EDGE, strokeWidth: 0.8 }),
          h('rect', { x: x - 2, y: -15, width: 1.8, height: coreTop + 13, fill: C[1] }), box(x - 3.5, -16, 7, 7, C[2], 0.8, 1)]));
        mv.push(h('g', { 'data-role': 'rv-rod' }, [
          h('rect', { 'data-role': 'rv-absorber', x: x - 5, y: coreTop, width: 10, height: coreH, rx: 1.5, fill: '#0a1016', stroke: '#a3b6c2', strokeWidth: 1 }),
          h('rect', { x: x - 2.6, y: coreTop + 4, width: 1.8, height: coreH - 12, fill: '#465c6b' }),
          box(x - 5, coreBot - 6, 10, 6, '#7deeff', 0.8, 1), box(x - 5.5, coreTop - 4, 11, 8, C[2], 1, 1.5)]));
      });
      els.push(h('g', { 'data-role': 'rv-rods', 'data-bank': bank }, tops, mv));
      return { el: h('g', null, els), setW: function (a, b) { [a, b].forEach(function (w, i) { moved(mv[i], -w * coreH); moved(tops[i], (1 - w) * TOPS); }); } };
    }

    var bankA = rodGroup('control', [ctrlXs[0], ctrlXs[2]]);
    var bankB = rodGroup('shutdown', [ctrlXs[1], ctrlXs[3]]);

    /* foam: filled, rising bubbles (2026-11-13, live capture: hollow rings on a pale wash read as the steam space) */
    var FROTH = 'url(#' + gid + 'Foam)', FROTH_MIN = 3;   // canvas units: a thinner band is not drawn
    function foamField(n, x0, w, y0, hh, seed) {
      var out = [];
      for (var i = 0; i < n; i++) {
        out.push(h('circle', { cx: x0 + 6 + ((i * 47 + (i % 4) * 19 + seed * 13) % (w - 12)), cy: y0 + 6 + ((i * 29) % (hh - 8)),
          r: (2.2 + (i % 4) * 1.4).toFixed(1), fill: '#ffffff', opacity: 0.9, class: 'rv-froth-b',
          style: 'animation:' + ['bubbleRiseS', 'bubbleRiseM', 'bubbleRiseL'][i % 3] + ' ' + (1.1 + (i % 5) * 0.22).toFixed(2) + 's linear ' + (-(i % 7) * 0.19).toFixed(2) + 's infinite' }));
      }
      return out;
    }

    // ---- vessel scene, in paint order ----
    var svgKids = [defs];
    // vessel wall and head in section, and the cavity
    svgKids.push(h('path', { d: 'M138,170 L138,538 A142 64 0 0 0 422,538 L422,170 Z M140,150 A140 90 0 0 1 420,150 Z', fill: CUT, stroke: CUTHI, strokeWidth: 1.8 }));
    svgKids.push(h('path', { d: innerD, fill: INNER, stroke: EDGE, strokeWidth: 2 }));
    /* downcomer + lower plenum + cold-leg inlet: one continuous water body. FLAT cold-leg colour, no depth shading
     * *(OWNER DIRECTIVE, 2026-08-04: "the cold side of the reactor should not show a gradient. currently its darker
     * on the bottom.")*, #350 item 22: it is the same water, and a temperature-coded board must not spend its colour
     * scale on depth. */
    var bodyD = NEW ? 'M152,168 L152,536 A128 54 0 0 0 408,536 L408,307.1 L424,307.1 L424,282.9 L408,282.9 L408,168 L385,168 L385,474 L175,474 L175,168 Z' : 'M152,240 L152,536 A128 54 0 0 0 408,536 L408,307.1 L424,307.1 L424,282.9 L408,282.9 L408,240 L383,240 L383,472 L177,472 L177,240 Z';
    /* under the water: steam where the vessel is drained, then froth over whatever part of that the mixture reaches */
    svgKids.push(R.bodyTint = h('path', { d: bodyD.replace('M152,240', 'M152,157').replace('L408,240 L383,240', 'L408,157 L383,157').replace('L177,240', 'L177,157'), fill: env.StdPipe.STEAM, display: 'none' }));
    if (!NEW) svgKids.push(R.domeSteam = h('path', { 'data-role': 'rv-dome-steam', d: 'M153,162 A127 83 0 0 1 407,162 Z', fill: env.StdPipe.STEAM, display: 'none' }));   // over a drained plenum the head holds steam too
    if (NEW) {   // the head's own water under its own steam (applyHead)
      var domeD = 'M153,154 A127 78 0 0 1 407,154 Z';
      svgKids.push(R.domeSteam = h('path', { 'data-role': 'rv-dome-steam', d: domeD, fill: env.StdPipe.STEAM }),
        h('g', { clipPath: 'url(#' + gid + 'DomeClip)' }, R.domeWater = h('path', { 'data-role': 'rv-dome-water', d: domeD })),
        h('g', { clipPath: 'url(#' + ids.inner + ')' }, R.domeSurf = h('line', { 'data-role': 'rv-dome-surface', x1: 150, x2: 410, stroke: '#d6f7ea', strokeWidth: 2.6, display: 'none' })));
    }
    svgKids.push(R.bodyFroth = h('g', { clipPath: 'url(#' + gid + 'BodyFrothClip)', display: 'none' },
      h('path', { d: bodyD, fill: FROTH }), h('g', { clipPath: 'url(#' + ids.inner + ')' }, foamField(10, 156, 248, 486, 100, 3))));
    svgKids.push(R.body = h('path', { clipPath: 'url(#' + gid + 'BodyClip)', d: bodyD }));
    // the downcomer streaks (filled by rebuildConns), under the water body's clip so none runs through a drained downcomer
    var streaksG = h('g');
    // instrument tubes through the bottom head, behind the streams
    if (NEW) svgKids.push(h('g', { 'data-role': 'rv-instrument-tubes' }, [238, 280, 322].map(function (x) { return box(x - 2.5, 512, 5, x === 280 ? 100 : 97, '#54697a'); })));
    svgKids.push(h('g', { clipPath: 'url(#' + gid + 'BodyClip)' }, streaksG));
    /* THE COLD PIPE'S STEAM ON ITS WAY DOWN (owner, 2026-12-28), behind the forging and the core plate like the streams: its bubbles (board_h carry), and what a settled pipe
     * hands over at the mouth, its layer of steam and the water under it (mouths). */
    if (NEW) svgKids.push(R.coldMouth = h('g', { 'data-role': 'rv-cold-mouth', 'data-no-outline': '1' },
      R.patch = h('rect', { x: 396, y: 282.9, width: 28, height: 24.2, fill: 'url(#' + gid + 'Bleed)', display: 'none' }), R.spill = h('path', { 'data-role': 'rv-spill', d: 'M0 0', display: 'none' }), R.nose = h('path', { 'data-role': 'rv-steam-nose', d: 'M0 0', display: 'none' })));
    // lower internals: support columns and the flow-distribution plate; or the support forging under short columns
    if (NEW) svgKids.push(h('g', null, [206, 238, 280, 322, 354].map(function (x) { return box(x - 4, 474, 8, 26, '#54697a'); }), box(BL, FY, BR - BL, FH, PLATE, 1.2, 1.5)),
      R.forgeHoles = h('g', { 'data-role': 'rv-forging-holes' }, ctrlXs.map(function (x) { return h('rect', { x: x - 12, y: FY + 1.2, width: 24, height: FH - 2.4 }); })));
    else svgKids.push(h('g', { clipPath: 'url(#' + ids.inner + ')' },
      [206, 243, 280, 317, 354].map(function (x) { return box(x - 4, 476, 8, 34, '#3f525f'); }),
      h('path', { d: 'M186,508 Q280,532 374,508 L374,516 Q280,541 186,516 Z', fill: '#54697a', stroke: EDGE, strokeWidth: 1.2 })));
    // hot reservoir above the core
    var hx = NEW ? BL + 3 : coreL, hw = NEW ? BR - BL - 6 : coreW;
    svgKids.push(R.hotresSteam = h('rect', { x: hx, y: hotresFullTop, width: hw, height: hotresFullH, fill: env.StdPipe.STEAM, shapeRendering: 'crispEdges' }));
    svgKids.push(R.hotres = h('rect', { 'data-role': 'rv-plenum', x: hx, y: hotresFullTop, width: hw, height: hotresFullH }));
    // core steam space (visible as inventory drains below 50%)
    svgKids.push(R.coreSteam = R.coreSteamRect = h('rect', { x: coreL, y: coreTop, width: coreW, height: poolBot - coreTop, fill: env.StdPipe.STEAM, shapeRendering: 'crispEdges' }));
    // steam on its way out of the core and into the hot leg; water and froth are drawn over it
    svgKids.push(R.steamRun = env.StdPipe.steamFlow(h, [[[238, 440], [238, 262], [256, 226], [296, 210], [440, 210]], [[322, 440], [322, 262], [334, 232], [362, 218], [440, 218]]], 24.2 / 12));
    /* FROTH (owner 2026-11-13: "the reactor vessel does not show steam inside it"; 2026-12-22: "We could add a froth layer."):
     * boiling mixture, paler than water and foamed, from the water's surface to the top of the mixture. The rods it reaches are
     * wet; the length standing above it is in steam. Drawn BEFORE the rods, the heat glow, the debris and the corium (all added
     * below), so none of the damage art is ever under it. */
    svgKids.push(R.froth = h('g', { clipPath: 'url(#' + gid + 'FrothClip)', 'data-rv-froth': '1', display: 'none' },
      h('rect', { x: coreL, y: hotresFullTop, width: coreW, height: poolBot - hotresFullTop, fill: FROTH }), foamField(28, coreL, coreW, hotresFullTop, poolBot - hotresFullTop + 90, 0)));
    // core channel water, clipped to the (dynamic) core pool level
    // the streams through the core and out at the hot leg (filled by rebuildConns), in front of the fuel and behind the rods
    var riseG = h('g');
    svgKids.push(h('g', { clipPath: 'url(#' + ids.poolClip + ')' },
      h('rect', { x: coreL, y: poolTop, width: coreW, height: poolH, fill: 'url(#' + ids.cflow + ')' })));
    // core barrel, open on the right for the hot leg, its top plate, and the lower support plate with its flow holes
    if (NEW) {
      svgKids.push(h('g', null,   // baffle beside the fuel, with the gap behind it; the barrel; the core plate
        [BL + BW, BR - BW - 6].map(function (x) { return h('rect', { x: x, y: 272, width: 6, height: plateY - 272, fill: '#1b2a34' }); }),
        box(BL, 160, BW, FY + FH - 160, PLATE, 1.1, 1), box(BR - BW, 160, BW, 40, PLATE, 1.1, 1), box(BR - BW, 229, BW, FY + FH - 229, PLATE, 1.1, 1),
        box(181, 268, 3, plateY - 268, STEEL2, 0.8), box(376, 268, 3, plateY - 268, STEEL2, 0.8), box(BL, plateY, BR - BL, plateH, PLATE, 1.2, 1.5)),
        // support columns, the upper core plate, then the guide tubes: open tubes, so the water shows between their two walls
        h('g', { 'data-role': 'rv-columns' }, [196, 280, 364].map(function (x) { return [box(x - 3, plateBot, 6, 268 - plateBot, STEEL2, 1), box(x - 6, 260, 12, 7, STEEL2, 1, 1)]; })),
        h('g', { 'data-role': 'rv-upper-plate' }, box(BL, UCP, BR - BL, 7, PLATE, 1.1, 1)),
        R.upperHoles = h('g', { 'data-role': 'rv-upper-plate-holes' }, ctrlXs.map(function (x) { return h('rect', { x: x - 11, y: UCP + 0.8, width: 22, height: 5.4 }); })),
        h('g', { 'data-role': 'rv-guide-tubes' }, ctrlXs.map(function (x) { return [-1, 1].map(function (k) { return h('rect', { x: x + k * GT - 1.4, y: gtTop, width: 2.8, height: UCP - gtTop, fill: '#8aa0ae' }); }); })));
    } else svgKids.push(h('g', null,
      box(176, 152, 7, 322, PLATE, 1.2, 1.5), box(377, 152, 7, 48, PLATE, 1.2, 1.5), box(377, 229, 7, 245, PLATE, 1.2, 1.5),
      box(172, 146, 216, 9, PLATE, 1.2, 2), box(177, plateY, 206, plateH, PLATE, 1.2, 1.5)));
    svgKids.push(R.plateHoles = h('g', NEW ? { 'data-role': 'rv-core-plate-holes' } : null, fuelXs.concat(ctrlXs).map(function (x, i) { var w = i < 5 ? 8 : 20; return h('rect', { x: x - w / 2, y: plateY + (NEW ? 1.2 : 1.5), width: w, height: plateH - (NEW ? 2.4 : 3) }); })));
    // hot-leg throat: carries the hot-side coolant color out to the flange face; then the nozzles' cut walls
    R.hotThroat = h('rect', { 'data-role': 'hot-outlet', x: OUT, y: 201.9, width: NZX + 2 - OUT, height: 24.2 });
    R.coldThroat = h('rect', { 'data-role': 'cold-inlet', x: 422.5, y: 282.9, width: NZX + 2 - 422.5, height: 24.2 });
    var hotNz = RD.BoardH.nozzle(h, env.StdPipe, K, R.hotThroat, 12, true), coldNz = RD.BoardH.nozzle(h, env.StdPipe, K, R.coldThroat, 12, true);
    var coldGo = RD.BoardH.carry(h, env.StdPipe, { nz: coldNz, clip: 'url(#' + gid + 'GoClip)', role: 'rv-cold-bubbles' }), hotGo = RD.BoardH.carry(h, env.StdPipe, { nz: hotNz, clip: 'url(#' + gid + 'HotGoClip)', role: 'rv-hot-bubbles' });
    if (NEW && coldGo.g) R.coldMouth.appendChild(coldGo.g);
    var joints = [[214, 377], [295, 408]].map(function (q) { return RD.BoardH.neck(h, { x: NZX, y: q[0], dir: 'right', d: 24.2, u: 24.2 / 12, fill: CUT, flare: 14, reach: NZX - 400, skin: function () { return NZX - 422; }, inner: function () { return NZX - 408; } }); });
    svgKids.push(h('path', { fill: PLATE, stroke: EDGE, strokeWidth: 1.2, d: NEW ? 'M380,197 H409 V202 H380 Z M380,226 H409 V231 H380 Z' : 'M382,197.5 H409 V202 H382 Z M382,226 H409 V230.5 H382 Z' }));   // the outlet's sleeve through the annulus
    svgKids.push(joints[0].steel, joints[1].steel, R.hotThroat, R.coldThroat, hotNz.g, coldNz.g,
      NEW ? R.outVeil = h('rect', { 'data-role': 'rv-outlet-veil', x: OUT - 0.5, y: 201.9, width: 18, height: 24.2, fill: 'url(#' + gid + 'Veil)', display: 'none' }) : null, joints[0].light, joints[1].light);
    /* CORE DAMAGE, behind the rods: the overheat halo, then (in front, below) the debris bed and the pool */
    svgKids.push(R.meltGlow = h('rect', { 'class': 'rv-core-pulse', x: coreL - 30, y: coreTop - 30, width: coreW + 60, height: coreH + 70, rx: 30,
      fill: gMelt.paint, opacity: 0, display: 'none', style: { pointerEvents: 'none' } }));
    /* FIVE BUNDLES OF THREE PINS. R.intact holds what a damaged core no longer has (straight pins, top nozzles, upper
     * grids); R.bent is drawn in its place once the fuel has lost its shape. The lowest grid and the bottom nozzles stay until it melts. */
    var pins = [];
    fuelXs.forEach(function (x, b) { PIN_DX.forEach(function (dx, k) { pins.push({ x: x + dx, b: b, k: k }); }); });
    function grids(ys, y0) {
      return fuelXs.map(function (x) {
        return ys.map(function (y) { return h('rect', { x: x - 11, y: y, width: 22, height: 5, rx: 0.8, fill: '#a9b9c4', stroke: '#22303a', strokeWidth: 0.8 }); })
          .concat([box(x - 11, y0, 22, 8, STEEL, 1, 1.5)]);
      });
    }
    R.intact = h('g', null, pins.map(function (q) {
      return h('rect', { 'data-role': 'fuel-pin', x: q.x - PIN_W / 2, y: pinTop, width: PIN_W, height: pinH, rx: 2, fill: 'url(#' + ids.fuel + ')' });
    }), NEW ? null : grids([300, 338, 376], coreTop - 3));
    /* what the stages add to the rods, in paint order: the glow of the length in steam, the splits, the upper grids and top nozzles (each on its own,
     * for they sink with the rods), the pieces that have dropped, and the cladding that has melted and set again lower down */
    var GRID_Y = [300, 338, 376], PIECES = [];
    fuelXs.forEach(function (x, b) { [-13.6, 13.6].forEach(function (dx, k) { if (x + dx > coreL + 4 && x + dx < coreR - 4) PIECES.push({ x: x + dx, up: 3 + 5 * ((b * 2 + k) % 3), turn: [24, -38, 62, -14, 47][(b + k) % 5] }); }); });
    function stageArt() {
      function line(role) { return pins.map(function () { return h('path', { 'data-role': role, fill: 'none', display: 'none' }); }); }
      return [h('g', { clipPath: 'url(#' + gid + 'HotClip)' }, R.hotRods = pins.map(function () { return h('path', { 'data-role': 'hot-rod', fill: 'url(#' + gid + 'Hot)', stroke: 'none', display: 'none' }); })),
        R.oxide = line('rod-oxide'), R.splits = line('rod-split'),
        R.grids = fuelXs.map(function (x) { return GRID_Y.map(function (y) { return h('rect', { x: x - 11, y: y, width: 22, height: 5, rx: 0.8, fill: '#a9b9c4', stroke: '#22303a', strokeWidth: 0.8 }); }); }),
        R.tops = fuelXs.map(function (x) { return box(x - 11, coreTop - 3, 22, 8, STEEL, 1, 1.5); }),
        R.pieces = PIECES.map(function () { return h('rect', { 'data-role': 'rod-piece', fill: 'url(#' + ids.fuel + ')', stroke: EDGE, strokeWidth: 0.8, display: 'none' }); }),
        R.beads = pins.map(function () { return h('ellipse', { 'data-role': 'melt-bead', stroke: '#5a1a0c', strokeWidth: 0.5, display: 'none' }); }),
        R.crust = fuelXs.map(function () { return h('ellipse', { 'data-role': 'melt-crust', stroke: '#5a1a0c', strokeWidth: 0.8, display: 'none' }); }),
        R.pool = h('path', { 'data-role': 'core-pool', fill: 'url(#' + gid + 'Corium)', stroke: '#5a1a0c', strokeWidth: 1, display: 'none' })];
    }
    R.bentRods = pins.map(function () {   // drawn in a pin's place once it has lost its shape
      return h('path', { 'data-role': 'bent-rod', fill: 'url(#' + ids.fuel + ')', strokeLinejoin: 'round', display: 'none' });
    });
    svgKids.push(R.fuelG = h('g', { strokeWidth: 0.7 }, R.intact, R.bentRods, NEW ? stageArt() : null, R.foot = h('g', null, grids([414], 450))));
    svgKids.push(h('g', { clipPath: 'url(#' + gid + 'WetClip)' }, riseG), hotGo.g);
    /* the debris bed on the lower core plate and the molten pool in the lower plenum, drawn OVER the rods' feet */
    svgKids.push(R.debris = h('path', { 'class': 'rv-core-pulse', fill: 'url(#' + gid + 'Corium)', stroke: '#5a1a0c', strokeWidth: 1, display: 'none', style: { pointerEvents: 'none' } }));
    svgKids.push(R.corium = h('path', { 'class': 'rv-core-pulse', 'data-role': 'corium', d: 'M165.3,560 Q222,552 280,557 T394.7,560 A128 54 0 0 1 165.3,560 Z', fill: 'url(#' + gid + 'Corium)', stroke: '#5a1a0c', strokeWidth: 1, display: 'none', style: { pointerEvents: 'none' } }));
    if (NEW) R.corium.setAttribute('clip-path', 'url(#' + gid + 'PoolRise)');   // it rises
    // ---- standardized connectors + uniform circulation flow ----
    // Drawn inside a scale(1/s) group with coordinates pre-multiplied by s, so every
    // diameter/dash renders at constant canvas px (watchScale pattern from the source).
    var connsG = h('g');
    svgKids.push(connsG);
    // closure flange and studs. In the new drawing the flange is cut, one block each side; between them hang the internals' flange and the thick support plate
    if (NEW) svgKids.push(h('g', null,
      h('path', { 'data-role': 'rv-support-plate', d: 'M152,' + plateTop + ' H408 V' + plateBot + ' H152 Z', fill: '#8a9fad', stroke: EDGE, strokeWidth: 1.3, strokeLinejoin: 'round' }),
      [124, 408].map(function (x) { return [box(x, 143, 28, 14, STEEL2, 1.4, 1.5), box(x, 158.5, 28, 14, '#4b606f', 1.4, 1.5)]; }),
      [133, 427].map(function (x) { return [box(x - 3.5, 126, 7, 54, '#a7b8c3', 1.2, 1), box(x - 7, 133, 14, 9, STEEL, 1.2, 1.5), box(x - 7, 173, 14, 7, STEEL, 1.2, 1.5)]; })));
    else svgKids.push(h('g', null, box(124, 146, 312, 11, STEEL2, 1.4, 2), box(124, 159, 312, 12, '#4b606f', 1.4, 2),
      [133, 427].map(function (x) { return [box(x - 3.5, 128, 7, 52, '#a7b8c3', 1.2, 1), box(x - 7, 134, 14, 9, STEEL, 1.2, 1.5), box(x - 7, 172, 14, 7, STEEL, 1.2, 1.5)]; })));
    // data-port markers (hot-out / cold-in) — positions and attrs verbatim
    svgKids.push(h('circle', { cx: NZX, cy: 214, r: 0.75, fill: 'none', 'data-port': 'hot-out', 'data-fluid': 'hotLeg', 'data-dir': 'right', 'data-size': 'large', 'data-out': '1' }));
    svgKids.push(h('circle', { cx: NZX, cy: 295, r: 0.75, fill: 'none', 'data-port': 'cold-in', 'data-fluid': 'coldLeg', 'data-dir': 'right', 'data-size': 'large', 'data-out': '0' }));
    // control rod banks
    svgKids.push(bankA.el);
    svgKids.push(bankB.el);
    // boiling bubbles, clipped to core water (children rebuilt when boil changes)
    svgKids.push(R.bubbleG = h('g', { clipPath: 'url(#' + ids.poolClip + ')' }));
    /* the water line while the vessel is short of full, over the bundles, the rods and the bubbles: the fuel in front of
     * the pool would otherwise hide where the water stands. applyInventory moves it. */
    /* CHERENKOV RADIANCE, over the core and out past the casing: a glow, not blue water *(OWNER, 2026-12-22, on a version kept
     * inside the gaps: "I prefer the old blue glow ... It doesn't really look like a blue glow.")*. FISSION RATE sets the
     * intensity, not transient reactivity: no glow at zero power, growing and widening toward rated power; `cherenkov` is a gain
     * on top. Two nested groups on purpose: the breathing keyframes animate opacity, so they sit on the INNER one, or they
     * would overwrite the intensity. */
    R.cherHeart = h('ellipse', { cx: cx, cy: 365, fill: 'url(#' + ids.cherCore + ')' });
    R.cherHalo = h('ellipse', { cx: cx, cy: 365, fill: 'url(#' + ids.cher + ')' });
    R.cherWash = h('ellipse', { cx: cx, cy: 365, fill: 'url(#' + ids.cher + ')', opacity: 0.42 });
    R.cherG = h('g', { 'data-role': 'rv-cherenkov', style: { mixBlendMode: 'screen', pointerEvents: 'none' } },
      h('g', { style: { animation: 'cherBreathe 4.2s ease-in-out infinite' } },
        R.cherWash,      // widest, faintest wash — carries the light sideways past the casing
        R.cherHalo,      // main lens, laid width-wise across the core
        R.cherHeart));   // bright heart, same aspect so it never reads as a circle
    svgKids.push(R.cherG);
    svgKids.push(h('g', { clipPath: 'url(#' + ids.inner + ')' }, R.surf = h('line', { 'data-role': 'rv-surface', x1: coreL, x2: coreR, stroke: '#d6f7ea', strokeWidth: 2.6, display: 'none' })));

    // compact (vessel-only) frame from the source (showControls:false path)
    var svg = h('svg', { viewBox: '100 -110 362 715', width: '100%', height: '100%', style: { overflow: 'visible' } }, svgKids);
    var root = h('div', { style: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, svg);

    // ---- dynamic appliers (cache last-applied; only touch DOM on change) ----
    function show(elm, on) {
      if (on) elm.removeAttribute('display');
      else elm.setAttribute('display', 'none');
    }

    function applyRods(force) {
      if (force || last.regFrac !== st.regFrac) { last.regFrac = st.regFrac; var a = leadFrac(st.regFrac), b = followFrac(st.regFrac); bankA.setW(a, b); }
      if (force || last.shutFrac !== st.shutFrac) { last.shutFrac = st.shutFrac; bankB.setW(st.shutFrac, st.shutFrac); }
    }
    // Fuel rods + the Cherenkov light track POWER (heat being generated). The coolant water
    // color tracks TEMPERATURE (see applyFluidTemp) — the fuel glowing hot in a hot-but-
    // low-power state, or a cool pool at power, is exactly the intended reading.
    function applyColors(force) {
      var heat = heatOf(st.cladC);
      if (!force && last.power === st.power && last.glow === st.glow && last.heat === heat) return;
      last.power = st.power; last.glow = st.glow; last.heat = heat;
      var p = st.power, glowOn = st.glow;
      var fuelBrown = [61, 38, 22], fuelOrange = [255, 140, 26], fuelYellow = [255, 226, 90], fuelWhite = [255, 255, 255];
      var fuelBaseArr;
      if (p <= 1) fuelBaseArr = mixArr(fuelBrown, fuelOrange, p);
      else if (p <= 1.25) fuelBaseArr = mixArr(fuelOrange, fuelYellow, (p - 1) / 0.25);
      else fuelBaseArr = mixArr(fuelYellow, fuelWhite, Math.min(1, (p - 1.25) / 0.25));
      /* HEAT OF ITS OWN (core damage): an overheated rod glows whatever the fission power -- a
       * tripped, uncovered core is at zero power and climbing. Dull red, orange, yellow-white. */
      if (heat > 0 && !NEW) {
        var hot = heat < 0.5 ? mixArr([150, 34, 22], [255, 122, 30], heat / 0.5) : mixArr([255, 122, 30], [255, 240, 190], (heat - 0.5) / 0.5);
        fuelBaseArr = mixArr(fuelBaseArr, hot, Math.min(1, 0.35 + heat * 1.3));
      }
      var fuelEdge = rgbStr(mixArr(fuelBaseArr, [0, 0, 0], 0.48));
      var fuelMid = rgbStr(mixArr(fuelBaseArr, [255, 226, 175], Math.min(0.55, 0.1 + p * 0.5)));
      R.fuel0.setAttribute('stop-color', fuelEdge);
      R.fuel1.setAttribute('stop-color', fuelMid);
      R.fuel2.setAttribute('stop-color', fuelEdge);
      R.fuelG.setAttribute('stroke', fuelEdge);
      applyCherenkov(p, glowOn);
    }

    // Cherenkov intensity AND size both track fission rate, so the glow grows out of the core
    // as power comes up rather than switching on. Gated by `glow`.
    function applyCherenkov(p, glowOn) {
      var pf = clamp(p, 0, 1);
      var amt = (clamp(st.cherenkov, 0, 100) / 100) * pf;
      var on = glowOn && amt > 0.004;
      show(R.cherG, on);
      if (!on) return;
      R.cherG.setAttribute('opacity', String(Math.min(1, amt)));
      R.cherWash.setAttribute('rx', String(118 + 52 * pf));
      R.cherWash.setAttribute('ry', String(128 + 66 * pf));
      R.cherHalo.setAttribute('rx', String(110 + 50 * pf));
      R.cherHalo.setAttribute('ry', String(90 + 45 * pf));
      R.cherHeart.setAttribute('rx', String(68 + 25 * pf));
      R.cherHeart.setAttribute('ry', String(56 + 26 * pf));
    }

    // Coolant water color = TEMPERATURE, via the same global ramp as the pipes/valves.
    // Downcomer + lower plenum pool = cold-leg temp (Tcold); the core channel upflow runs
    // Tcold (inlet, bottom) → Thot (core exit, top); the hot reservoir / hot-leg throat = Thot.
    function applyFluidTemp(force) {
      if (!force && last.throatVoid === st.hotVoid && Math.abs(last.tcold - st.tcold) < 0.5 && Math.abs(last.thot - st.thot) < 0.5) return;
      last.tcold = st.tcold; last.thot = st.thot; last.throatVoid = st.hotVoid;
      var cold = env.StdPipe.phaseTempColor('water', st.tcold);
      var hot = env.StdPipe.phaseTempColor('water', st.thot);
      var mid = env.StdPipe.phaseTempColor('water', (st.tcold + st.thot) / 2);
      // Since #350 item 20 the kit's `bore` is the fluid colour at full strength and `flow`
      // is the darker dash. WATER BODIES take bore; anything that MOVES takes flow.
      // core channel (gradient bottom offset 0 = inlet/cold, top offset 1 = exit/hot)
      R.cflow0.setAttribute('stop-color', cold.bore);
      R.cflow1.setAttribute('stop-color', mid.bore);
      R.cflow2.setAttribute('stop-color', hot.bore);
      R.mark = [cold, mid, hot].map(function (c) { return env.StdPipe.markOf(c.bore); });   // the same water, darker
      R.cdash0.setAttribute('stop-color', R.mark[0]); R.cdash1.setAttribute('stop-color', R.mark[1]); R.cdash2.setAttribute('stop-color', R.mark[2]);
      R.body.setAttribute('fill', cold.bore);
      R.plateHoles.setAttribute('fill', NEW ? cold.bore : cold.flow);
      if (NEW) { R.forgeHoles.setAttribute('fill', cold.bore); R.upperHoles.setAttribute('fill', hot.bore); }
      // hot reservoir above the core + hot-leg throat: hot-leg water
      R.hotres.setAttribute('fill', hot.bore);
      /* the outlet and the inlet are the ends of the leg pipes, so with pipes on them they are painted from the pipes (nozzles);
       * on a bare mount the outlet takes the hot leg's steam fraction itself */
      if (!hotNz.joined()) R.hotThroat.setAttribute('fill', env.StdPipe.fluidAt('water', st.thot, st.hotVoid).bore);
      if (!coldNz.joined()) R.coldThroat.setAttribute('fill', cold.bore);
      if (R.fall) R.fall.setAttribute('fill', R.mark[0]);
    }

    /* THE TWO MOUTHS (new drawing). What stands behind the nozzle decides: water (`wet`), froth, or steam over a level below it. How each ends is a drawing choice, what
     * is there is the plant's: a settled pipe's steam runs out in a rounded nose under the roof of the inlet and lets go of bubbles that rise to the annulus's own surface; over a
     * drained annulus its water runs over the lip (falling only while the loop flows); into froth both fade. The outlet's own end fades out of the froth or the steam it draws from. */
    function mouths() {
      if (!NEW || !R.at) return;
      var A = R.at, C = legs['cold-in'], H = legs['hot-out'], S = env.StdPipe, key = [A.wet, A.froth, A.yDc, A.top, A.hot, A.hotTop, st.dcVoid, st.lpVoid, st.tcold, st.thot].concat([C, H].map(function (L) { return L ? [L.bore, L.v, L.strat, L.moving, L.speed, L.temp].join() : '-'; })).join('|');
      if (key === last.mouthKey) return; last.mouthKey = key;
      var v = C ? C.v || 0 : 0, e = C ? S.settledAt(C.temp, v, C.strat) : null, TOP = 282.9, y = TOP + 24.2 * v;
      function wr(el, a, q) { var w = el.__was = el.__was || {}; if (w[a] !== q) { w[a] = q; el.setAttribute(a, q); } }   // a temperature that wanders in its last decimals writes nothing
      function see(el, on) { if (el.__seen !== !!on) { el.__seen = !!on; show(el, on); } }
      function put(el, on, d, fill, op) { see(el, on && op > 0.01); if (!on) return; if (d) wr(el, 'd', d); wr(el, 'fill', fill); wr(el, 'opacity', op.toFixed(3)); }
      function tone(g, col) { g.forEach(function (s) { wr(s, 'stop-color', col); }); }
      var gas = C && (C.phase === 'steam' || v >= 0.995), run = C && !A.wet && !gas ? (v > 0 ? e.as : A.froth ? 0 : 1) : 0;   // how much of the pipe's water leaves as a layer of its own
      if (C) { tone(R.gBleed, C.bore); tone(R.gFade, S.STEAM); tone(R.gFall, e.water); }
      put(R.patch, C && !A.wet && !gas, null, 'url(#' + gid + 'Bleed)', 1 - run);
      put(R.nose, C && v > 0 && e.as > 0 && !gas, A.froth ? 'M396,282.9 H424 V' + y + ' H396 Z' : 'M424,282.9 V' + y + ' C414,' + y + ' 403,' + (TOP + 17 * v) + ' 403.5,' + (TOP + 5 * v) + ' Q404,282.9 408,282.9 Z', A.froth ? 'url(#' + gid + 'Fade)' : S.STEAM, C ? e.as * S.smooth(0.6, 0.95, C.strat) : 0);
      var fall = C && C.moving && A.yDc > 312, yb = Math.min(A.yDc + 1, 560);
      put(R.spill, C && run > 0, A.froth ? 'M396,307.1 H424 V' + y + ' H396 Z' : 'M424,307.1 V' + y + (fall ? ' C414,' + y + ' 402,' + (y + 8) + ' 401,' + (y + 34) + ' L400.5,' + yb + ' H408 V307.1 Z' : ' C417,' + y + ' 410.5,' + (y + 3) + ' 408,307.1 Z'), A.froth ? 'url(#' + gid + 'Fall)' : e ? e.water : 'none', run);
      if (H) { tone(R.gVeil, A.hot === 'froth' ? S.frothAt((st.tcold + st.thot) / 2, H.v || 0).body : S.STEAM); }
      see(R.outVeil, !!H && A.hot !== 'wet' && !(H.phase === 'steam' || H.v >= 0.995));
      wr(R.goRect, 'y', String(A.wet ? A.yDc : A.froth ? A.top : TOP)); wr(R.goRect, 'height', String(headBot + 20 - (A.wet ? A.yDc : A.froth ? A.top : TOP)));
      wr(R.hotGoRect, 'y', String(A.hotTop));
      // the annulus keeps its own share of steam; what the pipe brings beyond it condenses on the way. How far that takes is drawn, not known: 16 px, and up to 56 at full flow
      var dc = st.dcVoid, lp = st.lpVoid == null ? dc : Math.min(st.lpVoid, dc), reach = A.wet || A.froth ? 16 + 40 * Math.min(1, C ? C.speed || 0 : 0) : 10;
      coldGo.set({ on: !!C && v > 0, share: function (z, v, w) {
        if (w.rise) return A.wet && C.moving ? Math.max(Math.min(1, dc / v), 1 - S.smooth(0, 22, z)) : 0;
        if (!A.wet && !A.froth) return w.far ? 0 : 1 - S.smooth(0, reach, z);
        var a = Math.min(1, dc / v), b = Math.min(1, lp / v); a += (b - a) * S.smooth(w.turn, w.turn + 30, z);
        return w.far ? a : a + (1 - a) * (1 - S.smooth(0, reach, z));
      } });
      hotGo.set({ on: !!H && H.v > 0 && A.hot !== 'steam', share: function (z) { return 1 - S.smooth(4, 44, z); } });
    }
    function runSteam() { var L = legs['hot-out']; R.steamRun.run(L && L.moving && st.hotVoid > 0.9); }
    function applyInventory(force) {
      if (!force && last.coreInv === st.coreInv && last.hotVoid === st.hotVoid && last.lpVoid === st.lpVoid &&
          last.dcVoid === st.dcVoid && last.coreVoid === st.coreVoid && last.headVoid === st.headVoid) return;
      last.coreInv = st.coreInv; last.hotVoid = st.hotVoid;
      last.lpVoid = st.lpVoid; last.dcVoid = st.dcVoid; last.coreVoid = st.coreVoid; last.headVoid = st.headVoid;
      var inv = clamp(st.coreInv, 0, 100) / 100;
      var plenum = inv <= 0.5 ? 0 : (inv - 0.5) / 0.5, pool = inv >= 0.5 ? 1 : inv / 0.5;
      /* THE TOP OF THE MIXTURE. Over the fuel it is the published uncovery and nothing else; as the last DRAIN of the fuel's
       * length clears, it runs on down to the water in the lower plenum, so one surface leaves the core and empties the head. */
      var topY = pool < 0.999 ? pinBot - pinH * pool : pinTop - plenumH * plenum;
      var k = st.lpVoid == null ? null : stack(st.lpVoid, st.dcVoid, st.coreVoid, st.headVoid), DRAIN = 0.04;
      if (k && pool < DRAIN) topY += (1 - pool / DRAIN) * (Math.max(pinBot, k.yIn) - pinBot);
      /* the water never stands above the level the rods see, inside the barrel; the downcomer may (that head is what refills the core) */
      var yIn = k ? Math.max(topY, k.yIn) : topY, yDc = k ? k.yDc : Math.max(dcTop, topY), dry = !!k && k.fill <= 0;
      topY = Math.round(topY * 4) / 4; yIn = Math.round(yIn * 4) / 4; yDc = Math.round(yDc * 4) / 4;
      if (yIn - topY < FROTH_MIN) yIn = topY;
      var body = k ? Math.round(k.body * 10) / 10 : 1;
      var key = topY + '|' + yIn + '|' + yDc + '|' + dry + '|' + body + '|' + st.hotVoid;
      if (!force && last.invKey === key) return;
      last.invKey = key;
      show(R.hotresSteam, topY > hotresFullTop + 0.1);
      show(R.hotres, yIn < pinTop - 0.5);
      R.hotres.setAttribute('y', String(yIn));
      R.hotres.setAttribute('height', String(Math.max(0, pinTop - yIn)));
      var poolY = clamp(yIn, poolTop, poolBot);
      show(R.coreSteam, topY > coreTop);
      R.poolClipRect.setAttribute('y', String(poolY));
      R.poolClipRect.setAttribute('height', String(poolBot - poolY));
      R.wetClipRect.setAttribute('y', String(yIn)); R.wetClipRect.setAttribute('height', String(Math.max(0, 600 - yIn)));
      var frothBot = Math.min(yIn, poolBot);
      show(R.froth, frothBot - topY > 0);
      R.frothClipRect.setAttribute('y', String(topY));
      R.frothClipRect.setAttribute('height', String(Math.max(0, frothBot - topY)));
      R.bodyClipRect.setAttribute('y', String(yDc));
      R.bodyClipRect.setAttribute('height', String(headBot - yDc));
      /* the downcomer and the lower plenum froth only up to the core's own top of mixture */
      var bf = Math.max(dcTop, topY), bodyFroth = yDc - bf >= FROTH_MIN && yIn > topY;
      R.froth.setAttribute('opacity', String(body)); R.bodyFroth.setAttribute('opacity', String(body));
      show(R.bodyFroth, bodyFroth);
      R.bodyFrothRect.setAttribute('y', String(bf));
      R.bodyFrothRect.setAttribute('height', String(Math.max(0, yDc - bf)));
      R.at = { yDc: yDc, wet: yDc < 295, froth: yDc >= 295 && bodyFroth && bf < 295, top: bf, hot: yIn < 214 ? 'wet' : topY < 214 && yIn > topY ? 'froth' : 'steam', hotTop: topY };
      /* the steam above the water is the pipes' own (std_pipe STEAM); the froth goes toward it with the steam it holds: what its height would hold as water, less what is there */
      show(R.bodyTint, topY > hotresFullTop + 0.1 && yDc > dcTop + 4); if (!NEW) show(R.domeSteam, topY > hotresFullTop + 0.1); runSteam();
      if (yIn > topY) { var fz = env.StdPipe.frothAt((st.tcold + st.thot) / 2, k ? k.steam(topY) : 0.5); R.foam0.setAttribute('fill', fz.body); R.foam1.setAttribute('fill', fz.bubble); }
      show(R.plateHoles, (NEW ? yIn : topY) < plateY + plateH); if (NEW) { show(R.forgeHoles, yDc < FY + FH / 2); show(R.upperHoles, yIn < UCP + 3); }
      /* above 172 the closure flange covers the plenum (a full vessel stands at 160); a dry vessel has no water to draw a line on */
      var wet = k ? !dry : pool > 0.005, low = topY > poolBot;
      show(R.surf, topY > G.line && wet && (topY < plateY || topY > plateY + plateH));   // nor across the core plate's edge
      R.surf.setAttribute('y1', String(topY)); R.surf.setAttribute('y2', String(topY));
      R.surf.setAttribute('x1', low ? '150' : String(coreL)); R.surf.setAttribute('x2', low ? '410' : String(coreR));
    }

    /* THE HEAD (new drawing) holds its own water at its own temperature, and it can hold steam while the rest of the vessel is full. The steam's share is of its
     * VOLUME, and the head is half an ellipsoid, so the first steam stands taller than its share: down to depth u (0..1) lies u²(3-u)/2 of it. */
    function applyHead(force) {
      if (!NEW) return;
      var v = Math.round((st.headSteam == null ? st.hotVoid : st.headSteam) * 200) / 200, t = st.headT == null ? st.tcold : st.headT, key = v + '|' + Math.round(t * 2), u = 0, i;
      if (!force && last.headKey === key) return;
      last.headKey = key;
      for (i = 0.5; i > 1e-4; i /= 2) if ((u + i) * (u + i) * (3 - u - i) / 2 <= v) u += i;
      var y = String(Math.round((domeTop + (plateTop - domeTop) * u) * 10) / 10), part = v > 0 && v < 0.995;
      show(R.domeWater, v < 0.995); show(R.domeSurf, part); R.domeClipRect.setAttribute('y', y);
      R.domeSurf.setAttribute('y1', y); R.domeSurf.setAttribute('y2', y);
      R.domeWater.setAttribute('fill', env.StdPipe.phaseTempColor('water', t).bore);
    }
    function applyBubbles(force) {
      // Quantised to 5 % of boil, not 1 % (2026-08-06) — `st.boil` is
      // `max(voidFrac * 400, -subcool * 3)` (pwr_board_wiring.js), a 400x gain on void
      // fraction, so one integer is 0.0025 of void and the field flipped continuously
      // through any transient that voids the core.
      // ...and held until it moves 6 %: a value sitting on a 5 % edge otherwise crossed it on noise,
      // resizing the whole field each time (57 times in the Three Mile Island run).
      var bq = Math.round(clamp(st.boil, 0, 100) / 5) * 5;
      if (!force && (bq === lastBoil || (bq > 0 && lastBoil > 0 && Math.abs(st.boil - lastBoil) < 6))) return;
      lastBoil = bq;
      // POOLED, not torn down. The teardown-and-re-append was 733 childList mutations per
      // 10 s of transient and the largest single source on the board after the SG's — and a
      // teardown is what the owner's "brief blank" looks like when the compositor presents
      // a frame mid-rebuild (see ui/app.js's rAF note). Reused circles also KEEP their
      // running animation, so the field stops snapping back to phase 0.
      var boil = bq / 100;
      var want = boil <= 0.02 ? 0 : Math.round(4 + boil * 48);
      var rises = ['bubbleRiseS', 'bubbleRiseM', 'bubbleRiseL'];
      var kids = R.bubbleG.childNodes;
      for (var i = 0; i < want; i++) {
        var x = coreL + 8 + ((i * 41 + (i % 5) * 17) % (coreW - 16));
        var startY = 450 - ((i * 53) % 150);
        var dur = (2.6 - boil * 1.3 + (i % 4) * 0.32).toFixed(2);
        var delay = (i * 0.23).toFixed(2);
        var r = (1.1 + (i % 3) * 0.5 + boil * 3.3).toFixed(2);
        var op = Math.min(0.92, 0.12 + boil * 2.1);
        var el = kids[i];
        if (!el) {
          el = h('circle', { fill: '#bdf1ff',
            style: { transformBox: 'fill-box', transformOrigin: 'center' } });
          R.bubbleG.appendChild(el);
        }
        if (el.getAttribute('cx') !== String(x)) el.setAttribute('cx', x);
        if (el.getAttribute('cy') !== String(startY)) el.setAttribute('cy', startY);
        if (el.getAttribute('r') !== r) el.setAttribute('r', r);
        if (el.getAttribute('opacity') !== String(op)) el.setAttribute('opacity', op);
        // Set once. Element i always draws the same keyframe name (i % 3), so a reused
        // circle never needs its animation reassigned — only re-timed.
        if (!el.__anim) {
          el.style.animation = rises[i % 3] + ' ' + dur + 's linear infinite';
          el.style.animationDelay = delay + 's';
          el.__anim = +dur;
        }
        el.__animRate = el.__anim / dur;   // std_pipe tickAnimations: a new duration would jump the bubble
      }
      while (R.bubbleG.childNodes.length > want) R.bubbleG.removeChild(R.bubbleG.lastChild);
    }

    function applyFlow(force) {
      if (!force && last.showFlow === st.showFlow) return;
      last.showFlow = st.showFlow;
    }
    /* A ROD THAT HAS SOFTENED (owner, 2026-12-11: "the rods get slightly bent/slumpy"). `s` 0..1 is the same slump the
     * height loss uses: the rod sags into a shallow S and its top droops over to one side. It keeps its thickness, or it
     * reads as a spike. At s = 0 it is not drawn this way at all. Each pin's lean is fixed, so a state always draws the
     * same core. A bundle's three pins lean the same way, by slightly different amounts, so it splays without tangling. */
    var LEAN = [1, -0.8, 0.9, -1, -0.75];
    function bentRod(q, hh, s) {
      var n = 4, w = PIN_W / 2, x = q.x, y = pinBot, L = [], Rr = [], lean = LEAN[q.b] * (1 + 0.16 * (q.k - 1) * (LEAN[q.b] > 0 ? 1 : -1));
      var droop = lean * Math.min(1.5 * s, 58 / hh), sag = -lean * Math.min(0.4 * s, 22 / hh) * (q.b % 4 ? 1 : 0.4);   // the outer two bundles keep off the core barrel
      function pt(q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }
      for (var j = 0; j <= n; j++) {
        var u = j / n, th = droop * u * u * u + sag * Math.sin(Math.PI * u);
        if (j) { x += Math.sin(th) * hh / n; y -= Math.cos(th) * hh / n; }
        var nx = w * Math.cos(th), ny = w * Math.sin(th);
        L.push([x - nx, y - ny]); Rr.push([x + nx, y + ny]);
      }
      var tip = [x + Math.sin(droop) * 3, y - Math.cos(droop) * 3];
      return 'M' + L.map(pt).join(' L') + ' Q' + pt(tip) + ' ' + pt(Rr[n]) + ' L' + Rr.reverse().map(pt).join(' L') + ' Z';
    }

    /* 0 below 400 degC (normal cladding peaks near 350), 1 at 1850 degC -- the display's own scale */
    function heatOf(c) { return c > 400 ? clamp((c - 400) / 1450, 0, 1) : 0; }
    /* CORE DAMAGE GEOMETRY. `slump` 0..1 is the oxidised fraction against the 0.17 embrittlement
     * criterion; `melted` takes the rods to stubs. Each rod loses a slightly different height (a
     * fixed pattern, no randomness: the same plant state always draws the same core). */
    function applyDamage(force) {
      if (NEW) { applyStages(force); return; }
      var heat = heatOf(st.cladC);
      var melted = !!st.melted, dmg = !!st.damaged;
      /* NO SHAPE CHANGE BEFORE THE PLANT SAYS DAMAGE (critic round 2, M4a). The oxidised fraction only ever rises,
       * and MEASURED on a ride that never latches (accumulators in service) it reaches 7.6 % in five plant-hours:
       * keyed on it alone the drawing lost a quarter of its rods on a core the plant calls intact. Before the
       * latch, heat shows as colour and halo only. */
      var slump = (dmg || melted) ? clamp(st.oxFrac / 0.17, 0, 1) : 0;
      var key = Math.round(heat * 50) + '|' + Math.round(slump * 50) + '|' + (melted ? 1 : 0) + '|' + (dmg ? 1 : 0);
      if (!force && last.dmgKey === key) return;
      last.dmgKey = key;
      var haloOp = Math.min(0.85, heat * 1.1);
      show(R.meltGlow, haloOp > 0.02);
      R.meltGlow.setAttribute('opacity', haloOp.toFixed(3));
      R.meltGlow.style.animation = (dmg || melted) ? 'corePulse 1.6s ease-in-out infinite' : '';
      var bent = melted || slump > 0;
      show(R.intact, !bent); show(R.foot, !melted);
      R.bentRods.forEach(function (r, i) {
        show(r, bent);
        if (!bent) return;
        var lose = melted ? 0.8 + 0.05 * ((i * 7) % 4) : slump * (0.34 + 0.09 * ((i * 5) % 4));
        r.setAttribute('d', bentRod(pins[i], pinH * (1 - clamp(lose, 0, 0.94)), melted ? 1 : slump));
      });
      /* the debris bed: a mound across the core's floor, as tall as what the rods lost on average */
      var bedH = coreH * (melted ? 0.24 : slump * 0.2);
      if (bedH > 1) {
        var x0 = coreL + 1, x1 = coreR - 1, yB = plateY, yT = yB - bedH, xm = (x0 + x1) / 2;
        R.debris.setAttribute('d', 'M' + x0 + ',' + yB + ' L' + x0 + ',' + (yT + bedH * 0.45).toFixed(1) +
          ' Q' + ((x0 + xm) / 2).toFixed(1) + ',' + (yT - bedH * 0.15).toFixed(1) + ' ' + xm.toFixed(1) + ',' + (yT + bedH * 0.1).toFixed(1) +
          ' Q' + ((xm + x1) / 2).toFixed(1) + ',' + (yT + bedH * 0.3).toFixed(1) + ' ' + x1 + ',' + (yT + bedH * 0.5).toFixed(1) + ' L' + x1 + ',' + yB + ' Z');
        /* hot debris glows and pulses; quenched debris is slag -- the damage stays, the light does not */
        var bedHot = heat > 0.08 || melted;
        R.debris.setAttribute('fill', bedHot ? 'url(#' + gid + 'Corium)' : '#3b2b24');
        R.debris.style.animation = bedHot ? 'corePulse 2.2s ease-in-out infinite' : '';
      }
      show(R.debris, bedH > 1);
      /* the pool on the floor of the lower head, where it lies whether the head is full or dry: only on the engine's melt latch */
      show(R.corium, melted);
      if (melted) { R.corium.style.animation = 'corePulse 2.8s ease-in-out infinite'; }
    }

    /* THE STAGES (new board). Every length below is a continuous function of the props, nought at the plant's own limit, and nothing here
     * remembers or runs on a clock: a rewind, a loaded game and any speed draw the same core for the same plant.
     *   uncovered and hot    the length standing in steam glows, dull red to yellow-white; the length in water keeps its own colour
     *   damaged cladding     over dmgLen: the rods split across, darken, lose their tops, and the pieces lie between the rods *[Kemeny report
     *                        finding 12a, ML12167A050: "several feet of the upper part of the core fell into the gaps between the fuel rods"]*
     *   melted cladding      it runs down the rods and sets where the core was colder, at the foot of that length *[GEND-061 4.3: "Zircaloy melting
     *                        and relocation to generally colder regions"]*; the bare rods lean and sink
     *   melted fuel          the rods go down to stubs into a pool, and the lower head fills
     * The cladding's melting takes the 0.4 power of its share: on Three Mile Island's list the share ends at 2 %, and it has to be seen. */
    function applyStages(force) {
      var heat = heatOf(st.cladC), pool = st.coreInv >= 50 ? 1 : st.coreInv / 50;
      function pick(v, or) { return Math.round((v == null ? or : v) * 200) / 200; }
      var on = st.damaged || st.melted, L = on ? pick(st.dmgLen, 1) : 0, d = on ? pick(st.cladDmg, clamp(st.oxFrac / 0.17, 0, 1)) : 0;
      var c = on ? Math.round(Math.pow(st.cladMelt == null ? (st.melted ? 1 : 0) : st.cladMelt, 0.4) * 200) / 200 : 0, f = st.melted ? pick(st.fuelMelt, 1) : 0;
      var wet = pool < 0.999 ? pinBot - pinH * pool : heat > 0 ? pinBot : pinTop;   // the glow's foot; the pumps turning, the whole core is one froth and as hot
      var key = [Math.round(heat * 200), Math.round(wet * 2), L, d, c, f].join('|');
      if (!force && last.dmgKey === key) return;
      last.dmgKey = key;
      var glow = heat < 0.5 ? mixArr([150, 34, 22], [255, 122, 30], heat / 0.5) : mixArr([255, 122, 30], [255, 206, 96], (heat - 0.5) / 0.5), lit = clamp(heat / 0.12, 0, 1);
      var slag = rgbStr(mixArr([92, 78, 70], mixArr(glow, [255, 150, 48], 0.62), lit));
      [0.42, 0, 0.42].forEach(function (k, i) { R.hotStops[i].setAttribute('stop-color', rgbStr(mixArr(glow, k ? [0, 0, 0] : [255, 226, 175], k || 0.18))); });
      R.hotClip.setAttribute('y', '200'); R.hotClip.setAttribute('height', (wet - 200).toFixed(1));
      var halo = Math.min(0.85, heat * 1.1), hh = wet - coreTop + 60;
      show(R.meltGlow, halo > 0.01 && wet > pinTop + 1);
      R.meltGlow.setAttribute('opacity', halo.toFixed(3)); R.meltGlow.setAttribute('height', Math.max(1, hh).toFixed(1));
      var y0 = pinBot - pinH * (1 - L), len = y0 - pinTop, broken = L > 0, tipOf = [];
      show(R.intact, !broken); show(R.debris, false);
      pins.forEach(function (q, i) {
        var a = ((i * 5) % 4) / 3, b = ((i * 7) % 5) / 4, lean = LEAN[q.b] * (1 + 0.16 * (q.k - 1) * (LEAN[q.b] > 0 ? 1 : -1));
        var lose = d * (0.03 + 0.13 * a) + c * (0.12 + 0.16 * b); lose += (0.86 + 0.1 * b - lose) * f;
        var tall = len * (1 - lose), P = [[q.x, y0]], w = PIN_W / 2, n = 8;
        for (var j = 1; broken && j <= n; j++) {
          var u = j / n;
          P.push([q.x + lean * (2.5 * d + 9 * c + 5 * f) * u * u + (0.9 * d + 1.6 * c) * Math.sin(u * 7 + i * 1.9) * u, y0 - tall * u]);
        }
        function side(k) { return P.map(function (z) { return (z[0] + k * w).toFixed(1) + ',' + z[1].toFixed(1); }); }
        var top = P[P.length - 1], body = !broken ? null : 'M' + (q.x - w) + ',' + pinBot + ' L' + side(-1).join(' L') + ' Q' + (top[0] - w * 0.4).toFixed(1) + ',' + (top[1] - 2 - 3 * d * a).toFixed(1) + ' ' + side(1).pop() + ' L' + side(1).reverse().join(' L') + ' L' + (q.x + w) + ',' + pinBot + ' Z';
        show(R.bentRods[i], broken); if (broken) R.bentRods[i].setAttribute('d', body);
        show(R.hotRods[i], lit > 0);
        if (lit > 0) { R.hotRods[i].setAttribute('d', body || 'M' + (q.x - w) + ',' + pinTop + ' H' + (q.x + w) + ' V' + pinBot + ' H' + (q.x - w) + ' Z'); R.hotRods[i].setAttribute('opacity', lit.toFixed(2)); }
        var mid = 'M' + P.map(function (z) { return z[0].toFixed(1) + ',' + z[1].toFixed(1); }).join(' L');
        [[R.oxide[i], '#4a1206', PIN_W, 0.4 * d], [R.splits[i], '#0b141b', PIN_W + 1.6, 1]].forEach(function (e, k) {
          show(e[0], broken && d > 0); if (!broken || !(d > 0)) return;
          e[0].setAttribute('d', mid); e[0].setAttribute('stroke', e[1]); e[0].setAttribute('stroke-width', String(e[2])); e[0].setAttribute('opacity', e[3].toFixed(2)); if (!k) return;
          var g = 4.4 * d;   // three splits of unequal spacing, each growing from nothing
          e[0].setAttribute('stroke-dasharray', [0.55 * g, 27 + 6 * a, g, 41 - 8 * b, 0.7 * g, 19 + 5 * b].map(function (v) { return v.toFixed(2); }).join(' ')); e[0].setAttribute('stroke-dashoffset', String((i * 37) % 89));
        });
        var e = R.beads[i], z = P[Math.min(P.length - 1, 2 + (i * 2) % 5)];   // a run of melted cladding, partway down each rod
        show(e, c > 0 && f < 1);
        if (c > 0) {
          e.setAttribute('cx', z[0].toFixed(1)); e.setAttribute('cy', (z[1] + 14 * c).toFixed(1)); e.setAttribute('fill', slag);
          e.setAttribute('rx', Math.min(4.2, 13 * c * (1 - f)).toFixed(2)); e.setAttribute('ry', Math.min(13, 24 * c * (1 - f)).toFixed(2));
        }
        (tipOf[q.b] = tipOf[q.b] || []).push(top);
      });
      fuelXs.forEach(function (x, b) {
        var T = tipOf[b], high = broken ? Math.min.apply(null, T.map(function (t) { return t[1]; })) : pinTop, dx = broken ? T[1][0] - x : 0, melt = clamp(1 - 1.5 * c, 0, 1);
        R.tops[b].setAttribute('transform', 'translate(' + dx.toFixed(1) + ',' + (high - pinTop).toFixed(1) + ') rotate(' + (broken ? LEAN[b] * (4 * d + 10 * c) : 0).toFixed(1) + ' ' + x + ' ' + (coreTop + 1) + ')');
        R.tops[b].setAttribute('opacity', melt.toFixed(2));
        R.grids[b].forEach(function (g, k) {
          var y = GRID_Y[k], u = clamp((y0 - y) / Math.max(1, y0 - high), 0, 1);
          show(g, high < y + 1); g.setAttribute('transform', 'translate(' + (dx * u * u).toFixed(1) + ',0)'); g.setAttribute('opacity', (y < y0 ? melt : 1 - f).toFixed(2));
        });
      });
      PIECES.forEach(function (q, i) {
        var e = R.pieces[i], w = 8 * d, t = 5.4 * d, y = Math.min(y0, pinBot) - q.up - t / 2;
        show(e, d > 0 && f < 1); e.setAttribute('x', (q.x - w / 2).toFixed(2)); e.setAttribute('y', (y - t / 2).toFixed(2)); e.setAttribute('width', w.toFixed(2)); e.setAttribute('height', t.toFixed(2));
        e.setAttribute('transform', 'rotate(' + q.turn + ' ' + q.x + ' ' + y.toFixed(1) + ')');
      });
      R.crust.forEach(function (e, b) {
        show(e, c > 0); e.setAttribute('cx', String(fuelXs[b])); e.setAttribute('cy', (y0 - 4 * c + 2 * (b % 2)).toFixed(1)); e.setAttribute('fill', slag);
        e.setAttribute('rx', Math.min(b % 4 ? 23 : 12.5, 46 * c).toFixed(2)); e.setAttribute('ry', (5 + 9 * c > 14 ? 14 : (5 + 9 * c) * Math.min(1, c / 0.15)).toFixed(2));
      });
      show(R.pool, f > 0); show(R.corium, f > 0); R.foot.setAttribute('opacity', (1 - f).toFixed(2)); show(R.foot, f < 1);
      if (f > 0) {
        var yb = Math.max(y0, Math.min(plateY, y0 + 40 * f)), yt = yb - 12 - 40 * f, xl = coreL + 1, xr = coreR - 1, m = (xl + xr) / 2;
        R.pool.setAttribute('d', 'M' + xl + ',' + yb.toFixed(1) + ' L' + xl + ',' + (yt + 5).toFixed(1) + ' Q' + (xl + 48) + ',' + (yt - 4).toFixed(1) + ' ' + m + ',' + yt.toFixed(1) + ' Q' + (xr - 48) + ',' + (yt + 3).toFixed(1) + ' ' + xr + ',' + (yt + 6).toFixed(1) + ' L' + xr + ',' + yb.toFixed(1) + ' Z');
        R.pool.setAttribute('opacity', Math.min(1, f * 8).toFixed(2));
        R.poolRise.setAttribute('y', (592 - 42 * f).toFixed(1));
      }
    }

    function applyAll(force) {
      applyDamage(force);
      applyRods(force);
      applyColors(force);
      applyFluidTemp(force);
      applyInventory(force); applyHead(force);
      applyBubbles(force);
      applyFlow(force); mouths();
    }

    // ---- scale-compensated flange + circulation group (watchScale pattern) ----
    var curS = 0.65;
    function rebuildConns() {
      var s = curS, kP = 1 / s, D = 12; // 'large' standard bore, canvas px
      [connsG, streaksG, riseG].forEach(function (g) {
        while (g.firstChild) g.removeChild(g.firstChild);
        g.setAttribute('transform', 'scale(' + kP.toFixed(4) + ')');
      });
      // the core's temperature sweep, in the streams' own scaled units
      R.cdashG.setAttribute('y1', String(coreBot * s)); R.cdashG.setAttribute('y2', String(coreTop * s));
      hotNz.place(s, [[NZX, 214], [OUT, 214]]);
      coldNz.place(s, [[NZX, 295], [422.5, 295]]);
      if (NEW) {   // round the turn, down the annulus, round the head, up through the forging's holes to the core plate; and the way round the barrel, on the other side
        var down = [[422.5, 295]].concat(bez([417, 295], [404, 295], [397.5, 303], [397.5, 324]), [[397.5, 500]]), ways = [[343, 556, [0, 2]], [301, 584, [1, 3]]], mouth = NZX - 422.5;
        coldGo.place(s, ways.map(function (q) { return { p: [[NZX, 295]].concat(down, bez([397.5, 500], [397.5, q[1]], [q[0], q[1]], [q[0], 492]), [[q[0], 468]]), rows: q[2], mouth: mouth, wide: 0.8, turn: 205 * s }; })
          .concat(ways.map(function (q) { return { p: [[162.5, G.fall], [162.5, 500]].concat(bez([162.5, 500], [162.5, q[1]], [560 - q[0], q[1]], [560 - q[0], 492]), [[560 - q[0], 468]]), rows: q[2], wide: 0.8, grow: 16, far: true, turn: 286 * s }; }),
            { p: [[NZX, 285]].concat(bez([420, 285], [406, 285], [400, 280], [400, 262]), [[400, dcTop]]), rows: [0], mouth: mouth, rise: true }));
        hotGo.place(s, [{ p: [[NZX, 214], [OUT, 214]].concat(bez([362, 214], [340, 214], [322, 226], [322, 262])), mouth: NZX - OUT, rows: [0, 1, 2, 3] }]);
      }
      fit = null; R.ways = WAYS.map(function (w) { return { w: w }; });
      streaksG.appendChild(R.fall = h('path', { 'data-role': 'rv-stream', fill: R.mark ? R.mark[0] : '#123', d: 'M0 0' }));
      riseG.appendChild(R.rise = h('path', { 'data-role': 'rv-stream', fill: 'url(#' + ids.cdash + ')', d: 'M0 0' }));
      tie();
    }
    /* THE MARKS, laid on the paths and ridden on the pipes' beat. `hot` / `cold`: the state the legs carry (paintLeg). */
    var S = env.StdPipe, fit = null, legs = {}, WAYS = [];
    ctrlXs.forEach(function (x, i) { [-SIDE, SIDE].forEach(function (dx) { WAYS.push({ x: x + dx, left: i < 2, lane: i === 0 || i === 3 ? 1 : 0 }); }); });   // lane 1: the inner line of the annulus, to the rod nearest it
    function crossing(id, i, y) {   // where line i of the pipe's marks comes in, and how far in from the pipe's end a head stands now
      var L = legs[id] && S.lane((id === 'hot-out' ? hotNz : coldNz).els().flow, i);
      if (!L) return { y: y + S.LANES[i][0] * 12 / curS, at: S.LANES[i][1] };
      var here = Math.abs(L.first[0] - NZX * curS) < 3;
      return { y: (here ? L.a : L.b)[1] / curS, at: (here ? L.at : L.len - L.at) - 1 };
    }
    function fine(p) { var out = [p[0]], i, k; for (i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); for (k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; }
    function mod(v) { return ((v % S.PITCH) + S.PITCH) % S.PITCH; }
    function tie() {
      var s = curS, H = [0, 1].map(function (i) { return crossing('hot-out', i, 214); }), C = [0, 1].map(function (i) { return crossing('cold-in', i, 295); });
      var key = [s].concat(H.concat(C).map(function (q) { return q.y.toFixed(1); }), [0, 1].map(function (i) { return Math.round(mod(H[i].at + C[0].at)); }), Math.round(mod(C[0].at - C[1].at))).join('|');
      if (fit && fit.key === key) { fit.H = H; ride(); return; }
      fit = { key: key, H: H };
      R.ways.forEach(function (o) {
        var w = o.w, out = H[w.left ? 0 : 1], y = out.y, x = w.x, inn = C[w.lane ? 0 : 1];   // the left side's water leaves on the upper line, the right side's under it; the cold pipe's upper line takes the inner way down
        var rise = [[x, 486], [x, 262]].concat(bez([x, y + 34], [x, y + 12], [x + 12, y], [Math.min(NEW ? 380 : 376, x + 34), y]), [[OUT, y]]);   // from there the outlet's own line has the marks
        var ox = (w.left ? LX : RX)[w.lane], turn = Math.min(20, 421 - ox);   // the turn into the annulus starts inside the inlet: past its end the path would double back and its marks part from the pipe's
        var fall = w.left ? [[ox, G.fall], [ox, 500]] : [[422.5, inn.y], [ox + turn, inn.y]].concat(bez([ox + turn, inn.y], [ox + 6, inn.y], [ox, inn.y + 6], [ox, inn.y + 22]), [[ox, 500]]);
        var fixed = (arcLen(fall) + arcLen(rise) + NZX - OUT + (w.left ? 0 : NZX - 422.5)) * s, base = w.lane ? 545 : 584, best = base, err = 1e9, dy;
        // left: any phase will do that its line's two paths share (the first sets it); right: the cold pipe's
        var want = w.left ? fit['l' + w.lane] : mod(inn.at);
        if (want == null) want = fit['l' + w.lane] = mod(fixed + arcLen(round(ox, x, base)) * s - out.at);
        for (dy = 0; dy <= 40; dy += 0.5) [base - dy, base + dy].forEach(function (yy) {
          if (yy > (w.lane ? 566 : 604) || yy < (w.lane ? 505 : 545)) return;
          var e = mod(fixed + arcLen(round(ox, x, yy)) * s - out.at - want + 25) - 25; if (Math.abs(e) < err - 0.3) { err = Math.abs(e); best = yy; }
        });
        fall = fall.concat(round(ox, x, best));
        var px = function (v) { return [v[0] * s, v[1] * s]; };
        o.up = rise.map(px); o.down = fall.map(px); o.err = err;
      });
      // where paths share a line one of them carries the marks: the one that goes farthest; the others' marks grow as they part from it, and go as they join it
      R.ways.forEach(function (o) {
        var f = fine(o.down), r = fine(o.up), md = R.ways.filter(function (q) { return q.w.left === o.w.left && q.w.lane === o.w.lane; })[o.w.left ? 1 : 0], mu = R.ways.filter(function (q) { return q.w.left === o.w.left; })[0];
        o.fall = S.measure(f, md === o ? null : S.apart(f, md.down, 4)); o.rise = S.measure(r, null);
        if (mu !== o) { var g = S.apart(r, mu.up, 4), n = r.length, i; for (i = 0; i < n; i++) if (r[i][1] > 300 * s) g[i] = 1; o.rise.g = g; }
      });
      ride();
    }
    function ride() {
      if (!fit || !R.ways) return;
      var len = S.tailOf('primary'), on = len > 0.3, way = legs['hot-out'] && legs['hot-out'].rev ? -1 : 1, down = '', up = '';
      [streaksG, riseG].forEach(function (g) { g.style.visibility = on ? '' : 'hidden'; });
      if (!on) return;
      R.ways.forEach(function (o) {
        var head = o.rise.L + (NZX - OUT) * curS - fit.H[o.w.left ? 0 : 1].at;   // along the rise; along the fall it stands the fall's own length further
        down += S.comets(o.fall, head + o.fall.L, way, len, 0); up += S.comets(o.rise, head, way, len, 0);
      });
      R.fall.setAttribute('d', down || 'M0 0'); R.rise.setAttribute('d', up || 'M0 0');
    }
    var offBeat = S.beat(function () {
      if (svg.isConnected) { coldGo.ride(); hotGo.ride(); }
      if (!fit || !svg.isConnected || (S.tailOf('primary') === 0 && streaksG.style.visibility === 'hidden')) return;
      fit.H = [0, 1].map(function (i) { return crossing('hot-out', i, 214); }); ride();
    });

    applyAll(true);
    rebuildConns();
    var unwatch = env.StdPipe.watchScale(svg, function (s) {
      if (Math.abs(s - curS) / s > 0.015) { curS = s; rebuildConns(); }
    });

    function update(props) {
      if (!props) return;
      if (props.regFrac != null) st.regFrac = clamp(props.regFrac, 0, 1);
      if (props.shutFrac != null) st.shutFrac = clamp(props.shutFrac, 0, 1);
      if (props.power != null) st.power = clamp(props.power, 0, 1.5);
      if (props.coreInv != null) st.coreInv = clamp(props.coreInv, 0, 100);
      if (props.speed > 0) st.speed = props.speed;
      if (props.boil != null) st.boil = clamp(props.boil, 0, 100);
      if (props.glow != null) st.glow = !!props.glow;
      if (props.showFlow != null) st.showFlow = !!props.showFlow;
      if (props.tcold != null) st.tcold = props.tcold;
      if (props.thot != null) st.thot = props.thot;
      if (props.cherenkov != null) st.cherenkov = clamp(props.cherenkov, 0, 100);
      if (props.cladC != null && isFinite(props.cladC)) st.cladC = props.cladC;
      if (props.oxFrac != null && isFinite(props.oxFrac)) st.oxFrac = clamp(props.oxFrac, 0, 1);
      if (props.damaged != null) st.damaged = !!props.damaged;
      if (props.melted != null) st.melted = !!props.melted;
      ['dmgLen', 'cladDmg', 'cladMelt', 'fuelMelt'].forEach(function (k) { if (props[k] !== undefined) st[k] = frac(props[k]); });
      if (props.headT !== undefined) st.headT = isFinite(props.headT) ? props.headT : null;
      if (props.headSteam !== undefined) st.headSteam = frac(props.headSteam);
      if (props.lpVoid !== undefined) st.lpVoid = frac(props.lpVoid);
      if (props.dcVoid !== undefined) st.dcVoid = frac(props.dcVoid) || 0;
      if (props.coreVoid !== undefined) st.coreVoid = frac(props.coreVoid) || 0;
      if (props.headVoid !== undefined) st.headVoid = frac(props.headVoid) || 0;
      if (props.hotVoid !== undefined) st.hotVoid = Math.round((frac(props.hotVoid) || 0) * 100) / 100;
      applyAll(false);
    }

    function destroy() {
      if (unwatch) { unwatch(); unwatch = null; }
      offBeat();
    }

    var nozzles = { 'hot-out': hotNz, 'cold-in': coldNz };   // painted from the leg pipes on them
    return { el: root, update: update, destroy: destroy,
      joinPipe: function (id, j) { if (!nozzles[id]) return false; nozzles[id].joinPipe(j); legs[id] = null; },
      paintLeg: function (id, s) { if (nozzles[id]) { nozzles[id].paintLeg(s); legs[id] = s; tie(); if (id === 'hot-out') runSteam(); mouths(); } },
      legEls: function (id) { return nozzles[id] ? nozzles[id].els() : null; } };
  }
})();
