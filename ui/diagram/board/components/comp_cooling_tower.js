/* comp_cooling_tower.js — hyperbolic concrete cooling tower, cut away at the fill so the falling
 * water shows. Redrawn 2026-12-22 (owner: "I want you to design upgraded versions of the major
 * components."); the viewBox, both ports and the vapor are the ported design's. Drawn at about
 * 0.52 px per unit.
 * update({ heatFrac, coolingFlow, showFlow })
 *   heatFrac  the heat the condenser is rejecting, 0..1 of full power (pwr_board_wiring.js). It sizes
 *             the vapor: none at 0, taller and denser all the way to 1.
 *   coolingFlow  0..100, the circulating water: the falling water fades and stops at 0.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Cooling Tower'] = { build: build };

  function ensureStyles() {
    if (document.getElementById('bd-coolingtower-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-coolingtower-styles';
    s.textContent =
      '@keyframes raindown{to{stroke-dashoffset:-28}}' +   // two dash periods, so the loop has no seam
      '.rain{animation:raindown 1.6s linear infinite}' +
      /* no motion: the vapor stands still at the size the heat calls for */
      '@media (prefers-reduced-motion: reduce){.ct-puff{animation:none!important;opacity:0.55}}' +
      '@keyframes plumerise{0%{opacity:0;transform:translateY(10px) scale(0.9)}30%{opacity:1}100%{opacity:0;transform:translateY(-18px) scale(1.25)}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
  var EDGE = '#0a1218', RIM = '#8d9594', CONCRETE = '#6b7372', STEEL = '#7d92a0';

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var ids = { shell: env.uid('ctShell'), water: env.uid('ctWater') };
    /* The puffs are radial-gradient fills, never a blur (#613 wave 4, RD.BoardH.softGlow). The five of
     * them were the board's most expensive static blur: each was re-blurred whenever anything
     * invalidated the tile. */
    var gPuff = RD.BoardH.softGlow(env.uid('ctGlow'), '#cfe0ea');
    var cx = 272, yTop = 70;

    var waterTopStop = h('stop', { offset: '0' }), waterBotStop = h('stop', { offset: '1' });
    var defs = h('defs', null,
      h('linearGradient', { id: ids.shell, gradientUnits: 'userSpaceOnUse', x1: 222, x2: 322, y1: 0, y2: 0 },   // round concrete, lit from the left
        [['0', '#23292a'], ['.14', '#4d5554'], ['.34', '#7f8685'], ['.46', '#6d7473'], ['.78', '#3c4443'], ['1', '#1a2021']].map(function (a) {
          return h('stop', { offset: a[0], stopColor: a[1] }); })),
      h('linearGradient', { id: ids.water, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: 206, y2: 226 }, waterTopStop, waterBotStop),
      gPuff.def);

    // plume puffs (fixed geometry, CSS-animated; group toggles with evap)
    var puffs = [[cx - 10, 54, 13], [cx + 9, 46, 15], [cx, 38, 18], [cx - 7, 28, 17], [cx + 8, 26, 15]];
    var plumeGroup = h('g', { style: { display: 'none' } }, puffs.map(function (p, i) {
      return h('ellipse', { cx: p[0], cy: p[1], rx: p[2] + 8, ry: p[2] * 0.72 + 8, fill: gPuff.paint,
        'class': 'ct-puff', style: { animation: 'plumerise ' + (3.4 + i * 0.5).toFixed(1) + 's ease-in-out ' + (i * 0.6).toFixed(1) + 's infinite', transformBox: 'fill-box', transformOrigin: 'center' } });
    }));

    // cutaway: spray header, two layers of fill, falling water
    var rainLines = [256, 267, 278, 289].map(function (x, i) {
      return h('line', { x1: x, y1: 138 + (i % 2) * 5, x2: x, y2: 185, strokeWidth: 2.6, strokeLinecap: 'round', strokeDasharray: '7 7' });
    });
    // raked columns over the air inlet
    var columns = '';
    for (var x = 224; x < 320; x += 12) columns += 'M' + x + ',192 l6,13 l6,-13';

    var svg = h('svg', {
      viewBox: '196 6 152 246', preserveAspectRatio: 'xMidYMid meet',
      style: { width: '100%', height: '100%', overflow: 'visible', display: 'block' }
    },
      defs, plumeGroup,
      h('path', { d: 'M239,72 C246,86 248,98 248,108 C248,138 236,170 222,192 L322,192 C308,170 296,138 296,108 C296,98 298,86 305,72 Z', fill: 'url(#' + ids.shell + ')', stroke: RIM, strokeWidth: 1.4 }),
      h('path', { d: 'M254,124 H290 C293,146 299,166 306,186 H238 C245,166 251,146 254,124 Z', fill: '#101a20', stroke: EDGE, strokeWidth: 1.6 }),
      h('rect', { x: 249, y: 130, width: 46, height: 5, fill: '#6c8292', stroke: EDGE, strokeWidth: 1 }),
      h('path', { d: 'M248,150 H296 M246,157 H298', stroke: STEEL, strokeWidth: 3 }),
      rainLines,
      // rim, with the far inside wall showing
      h('ellipse', { cx: cx, cy: 72, rx: 35, ry: 6.5, fill: '#1a2021', stroke: RIM, strokeWidth: 2 }),
      h('path', { d: 'M240,70 A32 5 0 0 1 304,70', fill: 'none', stroke: '#545d5c', strokeWidth: 2.4 }),
      h('rect', { x: 222, y: 192, width: 100, height: 13, fill: '#0b1318' }),
      h('path', { d: columns, fill: 'none', stroke: CONCRETE, strokeWidth: 1.8 }),
      // basin
      h('path', { d: 'M210,204 L334,204 L338,226 L206,226 Z', fill: CONCRETE, stroke: EDGE, strokeWidth: 1.4 }),
      h('path', { d: 'M215,207 L329,207 L332,219 L212,219 Z', fill: 'url(#' + ids.water + ')', stroke: EDGE, strokeWidth: 1 }),
      h('line', { x1: 216, x2: 328, y1: 208.5, y2: 208.5, stroke: '#cfeaff', strokeWidth: 1.8, opacity: 0.7 }),
      // nozzle to the spray header
      h('rect', { x: 239, y: 96, width: 11, height: 10, fill: '#6c8292', stroke: EDGE, strokeWidth: 1.2 }),
      h('circle', { cx: 238, cy: 101, r: 0.75, fill: 'none', 'data-port': 'hot-in', 'data-fluid': 'hotWater', 'data-dir': 'left', 'data-size': 'small', 'data-out': '0' }),
      h('circle', { cx: 208, cy: 207, r: 0.75, fill: 'none', 'data-port': 'cold-out', 'data-fluid': 'coldWater', 'data-dir': 'left', 'data-size': 'small', 'data-out': '1' }));

    // ---- update ----
    var last = {};
    function update(props) {
      props = props || {};
      var heat = Math.round(clampN(num(props.heatFrac, 0.7), 0, 1) * 50) / 50;   // 2 % steps
      var coolingFlow = clampN(num(props.coolingFlow, 80), 0, 100);
      var showFlow = props.showFlow !== false;
      var loadFrac = heat, coolFrac = coolingFlow / 100, coolOn = coolingFlow > 2;
      var key = heat + '|' + coolingFlow + '|' + showFlow;
      if (key === last.key) return;
      last.key = key;

      var wetBulb = 24, inletTemp = 38 + loadFrac * 12;
      var coolRange = coolOn ? Math.max(2, 5 + coolFrac * 9 - loadFrac * 2) : 0.5;
      var outletTemp = Math.max(wetBulb + 2, inletTemp - coolRange);
      var evap = coolOn ? heat : 0;

      // Basin/circulating water uses the SAME global water temperature ramp as every other
      // pipe/pool on the board (cool basin water at the outlet temperature); the falling
      // rain is the warmer water entering at the inlet temperature. The plume is vapor, not
      // liquid water, so it keeps its own tint.
      var basinC = env.StdPipe.phaseTempColor('water', outletTemp);
      var rainC = env.StdPipe.phaseTempColor('water', inletTemp).bore;
      waterTopStop.setAttribute('stop-color', basinC.bore);
      waterBotStop.setAttribute('stop-color', basinC.flow);

      /* Size and density on the group and the fills: the keyframes own each puff's `opacity`, so the opacity this
       * used to write on them never showed and the vapor looked the same at any load. */
      plumeGroup.style.display = evap > 0 ? '' : 'none';
      var k = 0.45 + 0.75 * Math.sqrt(evap);
      plumeGroup.setAttribute('transform', 'translate(' + cx + ' ' + yTop + ') scale(' + k.toFixed(3) + ') translate(' + (-cx) + ' ' + (-yTop) + ')');
      var kids = plumeGroup.childNodes;
      for (var i = 0; i < kids.length; i++) kids[i].setAttribute('fill-opacity', (0.25 + 0.75 * evap).toFixed(2));

      var rainOpacity = coolOn ? 0.4 + coolFrac * 0.6 : 0;
      var rainCls = (showFlow && coolOn) ? 'rain' : '';
      for (var j = 0; j < rainLines.length; j++) {
        rainLines[j].setAttribute('opacity', String(rainOpacity));
        rainLines[j].setAttribute('class', rainCls);
        rainLines[j].setAttribute('stroke', rainC);
      }
    }

    update({});

    return { el: svg, update: update };
  }
})();
