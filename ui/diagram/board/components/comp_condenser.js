/* comp_condenser.js — the main condenser in section: shell wall, two passes of straight tubes between tube
 * sheets, return box on the left, divided water box on the right, hotwell below. Redrawn 2026-12-22 (owner: "I want
 * you to design upgraded versions of the major components."); the viewBox, the ports and the flanges are the ported
 * design's, the level scale is #950's. The board draws it at about 0.44 px per unit.
 *
 * update({ steamLoad, hotwellLevel, normLo, normHi, coolingFlow, temp, vacuumInHg, hotwellTempC })
 *   normLo / normHi: the normal hotwell band, % of span. Given both and a hotwellLevel, the level scale is
 *   drawn (0, 100 and the normal-band bracket); without them there is no scale (the arcade board's fixed level).
 *   steamLoad / hotwellLevel / coolingFlow: 0..100, temp: deg C (design props).
 *   vacuumInHg / hotwellTempC: optional overrides for the internal computed readouts —
 *   if provided they are displayed instead of the computed values (the sim has a real
 *   vacuum instrument). Readouts live on the control panel, which is only drawn when
 *   cfg.showControls is true (the board uses showControls:false); sliders emit
 *   env.onControl('steamLoad'|'hotwellLevel'|'coolingFlow', value).
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Condenser'] = { build: build };

  function ensureStyles() {
    if (document.getElementById('bd-condenser-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-condenser-styles';
    s.textContent =
      '@keyframes flowmove{to{stroke-dashoffset:-24}}' +
      '.flow{stroke-dasharray:9 15;animation:flowmove 1.1s linear infinite}';
    (document.head || document.documentElement).appendChild(s);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function num(v, d) { return v == null || isNaN(v) ? d : +v; }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var gid = env.uid('cd');
    var K = env.StdPipe.createKit(h);
    var showControls = !!cfg.showControls;

    var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', INNER = '#0b141b', STEEL = '#7d92a0';
    var CYAN = '#4fe3ff';

    var shellL = 230, shellR = 530, shellTop = 185, shellBot = 362;
    var innerL = shellL + 13, innerR = 481, innerTop = shellTop + 13, innerBot = shellBot - 13;
    /* THE HOTWELL IS THE LEVEL GAUGE (#950, owner 2026-12-16): 0 % is the floor, 100 % is waterTop, linear, and the
     * scale on the left reads the same map (levelYOf). The bundle stands right of the scale and above the whole normal
     * band, and the hotwell ends at the tube sheet, so no hardware lies over the scale or a normal water line. `cy` is
     * the NOZZLE centre and does not move: the pipes land on it. */
    var waterTop = 227, waterBot = innerBot;
    function levelYOf(pct) { return waterBot - clamp(pct, 0, 100) / 100 * (waterBot - waterTop); }
    var cy = 262, bundleY = 243.5;       // bundleY: midway between the two passes
    var radii = [7.5, 17, 26.5];       // each pass has a tube this far above / below bundleY
    var sheetL = 321, sheetR = innerR, SHEET = 7;

    // dynamic element refs
    var waterStops = [], steamStops = [], steamGradEl, neckEl, drainEl, drainStops = [];
    var steamRect, waterRect, surfLine, scaleG, returnBox;
    var panelG = null, slInputs = {}, slVals = {}, roVals = {};

    // the steam space and hotwell: open to the turbine's exhaust over the top of the water box, shut off by the tube sheet below it
    var CAVITY = 'M248,198 H512 Q517,198 517,203 V206 Q517,209 514,209 H' + innerR + ' V344 Q' + innerR + ',349 ' + (innerR - 5) + ',349 H248 Q243,349 243,344 V203 Q243,198 248,198 Z';
    var SHELL = 'M240,185 H520 Q530,185 530,195 V299 Q530,305 524,305 H494 V352 Q494,362 484,362 H240 Q230,362 230,352 V195 Q230,185 240,185 Z';
    function R(x, y, w, ht, fill, sw) { return h('rect', { x: x, y: y, width: w, height: ht, fill: fill, stroke: sw ? EDGE : 'none', strokeWidth: sw || 0 }); }
    function P(d, fill, sw, stroke) { return h('path', { d: d, fill: fill, stroke: stroke || EDGE, strokeWidth: sw, strokeLinejoin: 'round' }); }

    var C = [];
    C.push(h('defs', { key: 'defs' }, [
      h('linearGradient', { key: 'water', id: gid + 'WaterGrad', x1: '0', y1: '0', x2: '0', y2: '1' }, [
        h('stop', { key: 0, offset: '0', ref: function (el) { waterStops[0] = el; } }),
        h('stop', { key: 1, offset: '1', ref: function (el) { waterStops[1] = el; } })]),
      steamGradEl = h('linearGradient', { key: 'steam', id: gid + 'SteamGrad', gradientUnits: 'userSpaceOnUse', x1: '0', y1: waterBot, x2: '0', y2: innerTop }, [
        h('stop', { key: 0, offset: '0', ref: function (el) { steamStops[0] = el; } }),
        h('stop', { key: 1, offset: '1', ref: function (el) { steamStops[1] = el; } })]),
      h('linearGradient', { key: 'drain', id: gid + 'Drain', x1: '0', y1: '0', x2: '0', y2: '1' }, [   // the outlet: from the hotwell's water at the floor to the pipe's own at its flange
        h('stop', { key: 0, offset: '0.1', ref: function (el) { drainStops[0] = el; } }), h('stop', { key: 1, offset: '0.85', ref: function (el) { drainStops[1] = el; } })]),
      h('clipPath', { key: 'clip', id: gid + 'InnerClip' }, [h('path', { key: 0, d: CAVITY })])
    ]));

    // shell wall in section, with the turbine's exhaust and the condensate outlet cut through it
    C.push(P(SHELL, CUT, 1.8, CUTHI), P(CAVITY, INNER, 2));
    C.push(R(490, 183, 32, 14, '#6c8292', 1.4));
    neckEl = R(497, 184, 18, 16, INNER); C.push(neckEl);
    C.push(R(443, 349, 24, 13, '#6c8292', 1.4), R(447, 347, 16, 15, INNER));
    drainEl = R(447, 347, 16, 15, 'url(#' + gid + 'Drain)'); C.push(drainEl);
    steamRect = h('rect', { key: 'steam', x: innerL, y: innerTop, width: innerR - innerL, height: 0, fill: 'url(#' + gid + 'SteamGrad)', clipPath: 'url(#' + gid + 'InnerClip)' });
    C.push(steamRect);
    // the way in from the turbine, over the water box: always above the highest water line, so it is always steam
    C.push(h('rect', { 'data-role': 'exhaust-inlet', x: innerR, y: innerTop, width: 36, height: 11, fill: 'url(#' + gid + 'SteamGrad)', clipPath: 'url(#' + gid + 'InnerClip)' }));

    var steamRun = env.StdPipe.steamFlow(h, [[[512, 203], [330, 204]], [[512, 205], [440, 210], [420, 235], [418, 262]]], 1 / 0.6);   // from the turbine over and through the tubes
    C.push(h('g', { clipPath: 'url(#' + gid + 'InnerClip)' }, steamRun));

    /* THE COOLING WATER. In at the lower half of the water box, left through the lower pass, round the return box, back
     * through the upper pass and out. One line of streaks per pass, drawn the way it runs. */
    function pass(dir, role) {
      var d = '', from = dir < 0 ? sheetR + 3 : sheetL + 4, to = dir < 0 ? sheetL + 4 : sheetR + 3;
      var tubes = h('g', { fill: 'none', strokeWidth: 6 }, radii.map(function (g) {
        var y = bundleY - dir * g, one = 'M' + from + ',' + y + ' H' + to;
        d += one + ' ';
        return h('path', { 'data-role': role, d: one });
      }));
      var dash = env.StdPipe.streakPath(h, d, 2.6, 48); dash.style.display = 'none';
      C.push(tubes, dash);
      return { tubes: tubes, dash: dash };
    }
    var supply = pass(-1, 'condenser-tube'), warm = pass(1);   // the lower pass is the one the hotwell can reach
    [364, 404.5, 445].forEach(function (x) { C.push(R(x - 3, 208, 6, 68, STEEL, 1)); });   // support plates
    returnBox = P('M322,210 H314 Q305,210 305,219 V266 Q305,275 314,275 H322 Z', INNER, 2.4, STEEL);
    C.push(returnBox, R(sheetL, 208, SHEET, 68, CUTHI, 1.2));
    // the divided water box: warm water out at the top, cold water in below, each half open to its own nozzle
    warm.box = P('M488,213 H517 V235 H530 V243 H488 Z', INNER, 1.2);
    supply.box = P('M488,248 H517 V281 H530 V289 H517 V294 H488 Z', INNER, 1.2);
    C.push(warm.box, supply.box, R(sheetR, 208, SHEET, 92, CUTHI, 1.2));

    // the hotwell, over the hardware: a high level floods the tubes and the water line stays in sight
    waterRect = h('rect', { key: 'water', 'data-role': 'hotwell-water', x: innerL, y: waterBot, width: innerR - innerL, height: 0, fill: 'url(#' + gid + 'WaterGrad)', opacity: 0.72 });
    surfLine = h('line', { key: 'surf', x1: innerL, y1: waterBot, x2: innerR, y2: waterBot, stroke: '#cfeaff', strokeWidth: 3.6, opacity: 0.8 });
    C.push(h('g', { key: 'contents', clipPath: 'url(#' + gid + 'InnerClip)' }, [waterRect, surfLine]));

    /* THE LEVEL SCALE (#950, owner 2026-12-16: "a level indication on the left side, similar to the pressurizer and steam
     * generator. This indication could show the normal operating range on it as well."). The steam generator's 0-to-100
     * bracket with the pressurizer's NORM bracket on it, inside the left wall, drawn after the water. Uncaptioned, as they are. */
    var SX = 252;
    var scaleTxt = { fill: '#cfe6f5', fontSize: 18, fontWeight: 600, fontFamily: "'IBM Plex Mono',monospace", stroke: '#0b141d', strokeWidth: 3,
      style: { paintOrder: 'stroke' } };
    function mark(y, w, pct) { return h('line', { x1: SX - 2, y1: y, x2: SX + 9, y2: y, stroke: '#8fb8d4', strokeWidth: w, 'data-pct': pct }); }
    function word(x, y, t) { return h('text', Object.assign({ x: x, y: y }, scaleTxt), t); }
    scaleG = h('g', { key: 'levelScale', 'data-role': 'hotwell-scale', style: { display: 'none', pointerEvents: 'none' } });
    C.push(scaleG);
    function placeScale(lo, hi) {
      var yl = levelYOf(lo), yh = levelYOf(hi), y0 = levelYOf(0), y100 = levelYOf(100);
      while (scaleG.firstChild) scaleG.removeChild(scaleG.firstChild);
      [h('line', { x1: SX, y1: y100, x2: SX, y2: y0, stroke: '#5b93b8', strokeWidth: 2 }),
        h('line', { x1: SX, y1: yh, x2: SX, y2: yl, stroke: '#8fb8d4', strokeWidth: 5 }),
        mark(y100, 2.4, 100), mark(yh, 2.4, hi), mark(yl, 2.4, lo), mark(y0 - 1, 2.4, 0),
        word(SX + 5, y100 + 19, '100'), word(SX + 5, yh - 4, String(Math.round(hi))),   // no word NORM: it ran into the two numbers (owner, 2026-12-22: "Drop norm")
        word(SX + 5, yl + 17, String(Math.round(lo))), word(SX + 5, y0 - 5, '0')].forEach(function (el, i, all) { if (!i) RD.BoardH.skins(all, INNER).forEach(function (q) { scaleG.appendChild(q); }); scaleG.appendChild(el); });
      scaleG.style.display = '';
    }

    // ---- standardized connection stubs + port markers ----
    // Bare mating flanges at each nozzle, in a scale(1/s) group with coords pre-multiplied
    // by s so they render at constant canvas-px size no matter how the tile is resized.
    var connWrap = h('g', { key: 'stdConns' });
    C.push(connWrap);
    function renderConns(s) {
      while (connWrap.firstChild) connWrap.removeChild(connWrap.firstChild);
      var kP = 1 / s;
      connWrap.appendChild(h('g', { transform: 'scale(' + kP.toFixed(4) + ')' }, [
        K.flange({ key: 'retFl', x: shellR * s, y: (cy - 23) * s, angle: 0, d: 4 }),
        K.flange({ key: 'supFl', x: shellR * s, y: (cy + 23) * s, angle: 0, d: 4 })
      ]));
    }
    /* the turbine's exhaust, through the neck and into the shell: the colour and the wisps of the pipe above it */
    C.push(h('defs', { key: 'spreadDefs' }, [h('clipPath', { key: 0, id: gid + 'NeckClip' }, h('rect', { x: 497, y: shellTop, width: 18, height: 199.4 - shellTop })),
      h('linearGradient', { key: 1, id: gid + 'Spread', x1: '0', y1: '0', x2: '0', y2: '1' }, [h('stop', { key: 0, offset: '0', stopColor: 'currentColor', stopOpacity: 0.95 }), h('stop', { key: 1, offset: '1', stopColor: 'currentColor', stopOpacity: 0 })])]));
    var spread = h('path', { 'data-role': 'exhaust-spread', 'data-no-outline': '1', d: 'M497.8,199.4 H514.2 L520,214 H487 Z', fill: 'url(#' + gid + 'Spread)', style: { display: 'none' } }); C.push(spread);
    var inG = h('g', { key: 'inlet' }), inRun = null, inJoin = null, inState = null, drainPipe = null;
    C.push(h('g', { key: 'inletCut', clipPath: 'url(#' + gid + 'NeckClip)' }, inG));
    function placeInlet(s) {
      var P = [[506 * s, shellTop * s], [506 * s, 208 * s]];   // drawn past the neck and cut there (NeckClip): a wisp ends where the shell begins, not on a round tip inside it
      RD.BoardH.clear(inG);
      inG.setAttribute('transform', 'scale(' + (1 / s).toFixed(4) + ')');
      inRun = K.flowLine({ x1: P[0][0], y1: P[0][1], x2: P[1][0], y2: P[1][1], d: 8, fluid: { bore: '#000000', flow: '#000000' } });
      inRun.style.display = 'none';
      inG.appendChild(inRun);
      if (inJoin) env.StdPipe.seat(inRun, P, inJoin, 0);
      paintInlet();
    }
    function paintInlet() {
      if (!inState || !inRun) return;
      inRun.style.display = '';
      neckEl.setAttribute('fill', inState.bore); spread.style.display = inState.phase === 'empty' ? 'none' : ''; spread.setAttribute('color', inState.bore);
      env.StdPipe.follow(inRun, inState);
    }
    // port markers (picked up by the board's standard outward stubs)
    C.push(h('circle', { key: 'pmSteam', cx: 506, cy: shellTop, r: 0.75, fill: 'none', 'data-port': 'steam-in', 'data-fluid': 'wetSteam', 'data-dir': 'up', 'data-size': 'medium', 'data-out': '0' }));
    if (!cfg.oneInlet) C.push(h('circle', { key: 'pmSteam2', cx: 254, cy: shellTop, r: 0.75, fill: 'none', 'data-port': 'steam-in-2', 'data-fluid': 'wetSteam', 'data-dir': 'up', 'data-size': 'medium', 'data-out': '0' }));
    C.push(h('circle', { key: 'pmBypass', cx: shellL, cy: 229, r: 0.75, fill: 'none', 'data-port': 'bypass-in', 'data-fluid': 'wetSteam', 'data-dir': 'left', 'data-size': 'medium', 'data-out': '0' }));
    C.push(h('circle', { key: 'pmRet', cx: shellR, cy: cy - 23, r: 0.75, fill: 'none', 'data-port': 'cw-return', 'data-fluid': 'warmWater', 'data-dir': 'right', 'data-size': 'small', 'data-out': '1' }));
    C.push(h('circle', { key: 'pmSup', cx: shellR, cy: cy + 23, r: 0.75, fill: 'none', 'data-port': 'cw-supply', 'data-fluid': 'coldWater', 'data-dir': 'right', 'data-size': 'small', 'data-out': '0' }));
    C.push(h('circle', { key: 'pmCond', cx: 455, cy: shellBot, r: 0.75, fill: 'none', 'data-port': 'condensate-out', 'data-fluid': 'condensate', 'data-dir': 'down', 'data-size': 'medium', 'data-out': '1' }));

    // control panel (design keeps it when showControls; sliders emit onControl,
    // readouts render from update() props / overrides — no local authoritative state)
    if (showControls) {
      var px = 140, py = 640, pw = 480, ph = 150;
      var ctl = [];
      ctl.push(h('rect', { key: 'cbg', x: px, y: py, width: pw, height: ph, rx: 10, fill: '#0e1620', stroke: '#25333e', strokeWidth: 1.4 }));
      var sliderRow = function (key, lbl, action, y) {
        return [
          h('text', { key: key + 'l', x: px + 16, y: y + 4, fill: '#6b8598', fontSize: 9, fontFamily: "'IBM Plex Mono',monospace", letterSpacing: '0.1em' }, lbl),
          h('foreignObject', { key: key + 's', x: px + 150, y: y - 9, width: pw - 220, height: 18 },
            h('input', {
              type: 'range', min: 0, max: 100, step: 1, value: 0,
              onInput: function (e) { env.onControl(action, +e.target.value); },
              ref: function (el) { slInputs[action] = el; },
              style: { width: '100%', accentColor: CYAN, cursor: 'pointer', pointerEvents: 'auto' }
            })),
          h('text', { key: key + 'v', x: px + pw - 16, y: y + 4, textAnchor: 'end', fill: CYAN, fontSize: 12, fontWeight: 600, fontFamily: "'IBM Plex Mono',monospace", ref: function (el) { slVals[action] = el; } }, '')
        ];
      };
      ctl = ctl.concat(sliderRow('sl', 'STEAM LOAD', 'steamLoad', py + 22));
      ctl = ctl.concat(sliderRow('hl', 'HOTWELL LEVEL', 'hotwellLevel', py + 46));
      ctl = ctl.concat(sliderRow('cf', 'COOLING FLOW', 'coolingFlow', py + 70));
      var ry = py + 108;
      [['VACUUM', 'vacuum', CYAN], ['HOTWELL TEMP', 'hwTemp', '#dfe8ef']].forEach(function (col, i) {
        var cx0 = px + (pw / 2) * i + (pw / 2) / 2;
        ctl.push(h('text', { key: 'cl' + i, x: cx0, y: ry, textAnchor: 'middle', fill: '#6b8598', fontSize: 9, fontFamily: "'IBM Plex Mono',monospace", letterSpacing: '0.12em' }, col[0]));
        ctl.push(h('text', { key: 'cv' + i, x: cx0, y: ry + 24, textAnchor: 'middle', fill: col[2], fontSize: 16, fontWeight: 600, fontFamily: "'IBM Plex Mono',monospace", ref: function (el) { roVals[col[1]] = el; } }, ''));
      });
      panelG = h('g', { key: 'controls' }, ctl);
      C.push(panelG);
    }

    // crop the viewBox tight to the vessel when the control panel is hidden (as in the
    // diagram builders); keep the full frame when controls show
    var vb = showControls ? '0 0 820 800' : '214 168 332 212';
    var svgEl = h('svg', { viewBox: vb, style: { width: '100%', height: '100%', overflow: 'visible' } }, h('g', { key: 'cdScene' }, C));
    var root = h('div', { style: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, svgEl);

    // measured layout scale keeps flanges at standard canvas-px sizes and the panel a
    // fixed on-screen size (kU), matching the design's watchScale behavior
    var curS = 0.84;
    renderConns(curS);
    function applyScale(s) {
      renderConns(s); placeInlet(s);
      if (panelG) {
        var kU = 0.85 / s;
        panelG.setAttribute('transform', 'translate(' + (380 * (1 - kU)).toFixed(2) + ',' + (640 * (1 - kU)).toFixed(2) + ') scale(' + kU.toFixed(4) + ')');
      }
    }
    applyScale(curS);
    var unwatch = env.StdPipe.watchScale(svgEl, function (s) {
      if (Math.abs(s - curS) / s > 0.015) { curS = s; applyScale(s); }
    });

    // ---- dynamic state application ----
    var last = {};
    function paintPass(p, c) {
      p.tubes.setAttribute('stroke', c.bore); p.box.setAttribute('fill', c.bore); p.dash.setAttribute('stroke', env.StdPipe.markOf(c.bore));
    }
    // circulating water on the same ramp as every pipe: 25 °C in, up to 14 °C warmer out
    var CW_IN = 25;
    paintPass(supply, env.StdPipe.phaseTempColor('water', CW_IN));
    function update(props) {
      props = props || {};
      var steamLoad = clamp(num(props.steamLoad, 70), 0, 100);
      var level = clamp(num(props.hotwellLevel, 55), 0, 100);
      var coolingFlow = clamp(num(props.coolingFlow, 80), 0, 100);
      var cdTemp = num(props.temp, 40);
      var loadFrac = steamLoad / 100, coolFrac = coolingFlow / 100;
      var coolOn = coolingFlow > 2;

      // hotwell fluid + steam space follow the same global temperature ramp as the pipes
      if (cdTemp !== last.temp) {
        last.temp = cdTemp;
        var waterC = env.StdPipe.phaseTempColor('water', cdTemp);
        var steamC = env.StdPipe.phaseTempColor('steam', cdTemp);
        // #350 item 20 inverted the kit: `bore` is now the fluid colour at full strength
        // and `flow` is the darker dash. These stops are a WATER/STEAM BODY shaded with
        // depth, so they take bore at the surface and flow below — which reproduces the
        // shading this component has always had, rather than turning it upside down.
        waterStops[0].setAttribute('stop-color', waterC.bore);
        waterStops[1].setAttribute('stop-color', waterC.flow);
        steamStops[0].setAttribute('stop-color', steamC.bore);
        steamStops[1].setAttribute('stop-color', steamC.bore);
        if (!inState) neckEl.setAttribute('fill', steamC.bore);
        drainStops[0].setAttribute('stop-color', waterC.flow); if (!drainPipe) drainStops[1].setAttribute('stop-color', waterC.flow);
      }
      if (level !== last.level) {
        last.level = level;
        var levelY = levelYOf(level);
        steamGradEl.setAttribute('y1', levelY);
        steamRect.setAttribute('height', Math.max(0, levelY - innerTop));
        waterRect.setAttribute('y', levelY);
        waterRect.setAttribute('height', Math.max(0, innerBot - levelY));
        surfLine.setAttribute('y1', levelY);
        surfLine.setAttribute('y2', levelY);
        surfLine.style.display = drainEl.style.display = level > 0 ? '' : 'none';   // empty: no water line lying on the floor
      }
      var band = props.hotwellLevel != null && isFinite(props.hotwellLevel) && isFinite(props.normLo) && isFinite(props.normHi) && props.normHi > props.normLo
        ? props.normLo + '/' + props.normHi : '';
      if (band !== last.band) {
        last.band = band;
        if (band) placeScale(props.normLo, props.normHi); else scaleG.style.display = 'none';
      }
      if (coolOn !== last.coolOn) {
        last.coolOn = coolOn;
        [supply.dash, warm.dash].forEach(function (d) { d.setAttribute('class', coolOn ? 'flow-streak' : ''); d.style.display = coolOn ? '' : 'none'; });
      }
      if (loadFrac !== last.loadFrac) {
        last.loadFrac = loadFrac;
        var rise = loadFrac * 14;
        paintPass(warm, env.StdPipe.phaseTempColor('water', CW_IN + rise));
        returnBox.setAttribute('fill', env.StdPipe.phaseTempColor('water', CW_IN + rise / 2).bore);
      }

      if (showControls) {
        var vacuum = props.vacuumInHg != null ? +props.vacuumInHg : clamp(27 + coolFrac * 2.2 - loadFrac * 2.4, 24, 29.6);
        var hwTemp = props.hotwellTempC != null ? +props.hotwellTempC : clamp(34 + loadFrac * 24 - coolFrac * 9, 25, 65);
        var vals = { steamLoad: steamLoad, hotwellLevel: level, coolingFlow: coolingFlow };
        for (var a in vals) {
          if (vals[a] !== last['sl_' + a]) {
            last['sl_' + a] = vals[a];
            slInputs[a].value = vals[a];
            slVals[a].textContent = vals[a].toFixed(0) + '%';
          }
        }
        var vTxt = vacuum.toFixed(1) + ' inHg', tTxt = hwTemp.toFixed(0) + ' °C';
        if (vTxt !== last.vTxt) { last.vTxt = vTxt; roVals.vacuum.textContent = vTxt; }
        if (tTxt !== last.tTxt) { last.tTxt = tTxt; roVals.hwTemp.textContent = tTxt; }
      }
    }

    function destroy() { if (unwatch) { unwatch(); unwatch = null; } }

    return { el: root, update: update, destroy: destroy,
      joinPipe: function (id, j) { if (id === 'condensate-out') return true; if (id !== 'steam-in') return false; inJoin = j; inState = null; placeInlet(curS); },
      paintLeg: function (id, s) { if (id === 'condensate-out') { drainPipe = s.bore; drainStops[1].setAttribute('stop-color', s.bore); return; } if (id === 'steam-in') { inState = s; paintInlet(); steamRun.run(s.moving); } },
      legEls: function (id) { return id === 'condensate-out' ? null : { bore: neckEl, flow: inRun, fill: true }; } };
  }
})();
