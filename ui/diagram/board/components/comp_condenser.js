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
 *
 * cfg.neck (the new board, ui/board_layout.js): the shell hangs from the low-pressure turbine's casing by a wide neck and has
 * no steam pipe. The number is the x of the steam port, which stands inside the neck. Without it: a pipe into the top right corner.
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

    /* cfg.slim (the new board; owner, 2026-12-27: "Is the condenser too big for the value it gives the player?"): a third narrower and 16 lower, with two tubes a pass, fewer drops and one support plate.
     * The level scale keeps its type and stands left of the bundle; the neck comes straight down, because the shell is now hardly wider than the casing over it. */
    var OLD = !(RD.BoardChoice && !RD.BoardChoice.classic) && !cfg.neck && !cfg.slim;   // the classic board, desktop and phone, keeps the condenser of 1.12 to the pixel; the switch is the one in comp_tee.js (run_pwr2_board_art holds its shape)
    var SLIM = !!cfg.slim, DX = SLIM ? 100 : 0, DT = SLIM ? 8 : 0;
    var shellL = 230 + DX, shellR = 530, shellTop = 185 + DT, shellBot = 362 - DT;
    var innerL = shellL + 13, innerR = 481, innerTop = shellTop + 13, innerBot = shellBot - 13;
    /* THE HOTWELL IS THE LEVEL GAUGE (#950, owner 2026-12-16): 0 % is the floor, 100 % is waterTop, linear, and the
     * scale on the left reads the same map (levelYOf). The bundle stands right of the scale and above the whole normal
     * band, and the hotwell ends at the tube sheet, so no hardware lies over the scale or a normal water line. `cy` is
     * the NOZZLE centre and does not move: the pipes land on it. */
    var waterTop = OLD ? 227 : 245, waterBot = innerBot;
    function levelYOf(pct) { return waterBot - clamp(pct, 0, 100) / 100 * (waterBot - waterTop); }
    var cy = 262, bundleY = OLD ? 243.5 : SLIM ? 241 : 239.5;       // bundleY: midway between the two passes; high in the shell, so the condensate has room to fall (owner, 2026-12-27)
    var radii = OLD ? [7.5, 17, 26.5] : SLIM ? [13, 24] : [12, 19.5, 27];      // the inner two leave an open lane for the steam between the passes; each pass has a tube this far above / below bundleY
    var sheetL = SLIM ? 406 : 321, sheetR = innerR, SHEET = 7;

    // dynamic element refs
    var waterStops = [], steamStops = [], steamGradEl, neckEl, drainEl, drainStops = [];
    var dumpNeck, rainCut, steamRect, waterRect, surfLine, scaleG, returnBox;
    var panelG = null, slInputs = {}, slVals = {}, roVals = {};

    /* THE SHAPE (owner, 2026-12-27: "Is there nothing else we could improve about the condenser?  Shape, design, etc?"; "I like the idea of attaching the condenser to the bottom of the turbine as you describe.").
     * Ginna UFSAR 10.4.3 (ML20339A040): "The main condensers are the radial flow type with semicylindrical water boxes bolted at both ends"; "Each shell is located below its low-pressure turbine and is
     * connected to the low-pressure turbine outer casing by a skirt. This skirt contains a water-filled expansion joint". Westinghouse Technology Systems Manual 7.2.3.1 (ML11223A246): "Each condenser shell
     * is connected to its associated low pressure turbine's outer casing by an expansion bellows"; the upper part of the shell, "just below the entry of turbine exhaust", "is called the neck"; "The tubes
     * are supported by divider plates spaced along their length. The tubes are welded to tube sheets attached to the inlet and outlet water boxes."
     * The feedwater heaters in a real neck and the air pipe in the bundle are left out. The return box stands inside the shell: left of it are the level scale and the steam dump's way in. */
    var neckX = +cfg.neck || 0, NECK_TOP = 77.5 + (+cfg.neckCut || 0), NT = NECK_TOP;   /* neckCut: so much shorter (owner, 2026-12-27: "the funnel from the turbine to the condenser is too tall and takes up unnecissary space.") */   // where the neck opens into the turbine: over the bottom line of its casing
    var SIDE = SLIM ? ' V' + (innerTop - 7) + ' Q389,' + (innerTop + 1) + ' 381,' + (innerTop + 1) : ' V' + (NT + 24) + ' C389,' + (NT + 37) + ' 352,180 347,198';   // out over the tubes in one sweep, from the bellows' foot
    // the steam space and hotwell. With a pipe it reaches over the water box to the pipe; under a neck it ends at the tube sheet
    /* the narrow shell without the neck: the 1.13 board's phone, where a pipe brings the exhaust (2026-12-28): closed over the tubes, the way in from the pipe over the water box as in the wide one */
    var ALONE = SLIM && !neckX, CAVITY = ALONE ? 'M348,206 H512 Q517,206 517,211 V212 Q517,215 514,215 H481 V336 Q481,341 476,341 H348 Q343,341 343,336 V211 Q343,206 348,206 Z' : SLIM ? 'M348,206 H481 V336 Q481,341 476,341 H348 Q343,341 343,336 V211 Q343,206 348,206 Z' : 'M248,198 H' + (neckX ? innerR : (OLD ? '512 Q517,198 517,203 V206 Q517,209 514,209 H' : '512 Q517,198 517,203 V204 Q517,206 514,206 H') + innerR) + ' V344 Q' + innerR + ',349 ' + (innerR - 5) + ',349 H248 Q243,349 243,344 V203 Q243,198 248,198 Z';
    var SHELL = ALONE ? 'M340,193 H514 Q524,193 524,203 V220 H494 V344 Q494,354 484,354 H340 Q330,354 330,344 V203 Q330,193 340,193 Z' : SLIM ? 'M489,193 V344 Q489,354 479,354 H340 Q330,354 330,344 V203 Q330,193 340,193 H374' : 'M240,185 H' + (neckX ? '484 Q494,185 494,195' : OLD ? '520 Q530,185 530,195 V299 Q530,305 524,305 H494' : '514 Q524,185 524,195 V212 H494') + ' V352 Q494,362 484,362 H240 Q230,362 230,352 V195 Q230,185 240,185 Z';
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
    if (!OLD) C.push(R(258 + DX, 360 - DT, 26, 9, CUT, 1.2), R(404, 360 - DT, 26, 9, CUT, 1.2));   // two feet
    if (neckX) C.push(P(SLIM ? 'M381,' + (NT + 1) + ' V186 Q381,193 374,193 V199 H489 V' + (NT + 1) + ' Z' : ['M381', NT + 4.5, 'V' + (NT + 23.5), 'C381', NT + 34, '344', 176, '338', '190 H489 V' + (NT + 4.5), 'Z'].join(' '), CUT, SLIM ? 0 : 1.8, CUTHI));   // the neck's wall, straight down on the right, out over the tubes on the left
    C.push(P(SHELL, CUT, 1.8, CUTHI), P(CAVITY, INNER, 2));
    /* ONE MACHINE WITH THE TURBINE (owner, 2026-12-27: "It should be integrated properly into the turbine right?"). The casing's two walls stand at 381 to 389 and 481 to 489 here, as drawn there: they
     * run on down into the shell in one line, the same steel and the same light on it, and the steam in casing, neck and shell is one colour whatever runs. The bellows is a slim ring round the joint. */
    if (SLIM && neckX) C.push(P('M374,193.9 Q381.9,193.5 381.9,186 V' + (NT + 1) + ' H389 V200 H374 Z M481,' + (NT + 1) + ' H488.1 V206 H481 Z', CUT, 0), h('path', { d: 'M374,193 Q381,193 381,186 V' + (NT + 3) + ' M489,' + (NT + 3) + ' V204', fill: 'none', stroke: CUTHI, strokeWidth: 1.4 }));
    if (neckX) {
      neckEl = h('path', { 'data-role': 'condenser-neck', d: 'M389,' + NT + SIDE + ' V' + (innerTop + 3) + ' H481 V' + NT + ' Z', fill: SLIM ? 'url(#' + gid + 'SteamGrad)' : INNER });
      C.push(neckEl, h('path', { d: 'M389,' + NT + SIDE + (SLIM ? ' M481,206 V' : ' V198 M481,198 V') + NT, fill: 'none', stroke: EDGE, strokeWidth: SLIM ? 1.4 : 2 }));
      // the turbine's own steam is drawn thinner than the shell's: the one goes over into the other
      if (!SLIM) C.push(h('defs', { key: 'mouthDefs' }, h('linearGradient', { id: gid + 'Mouth', x1: '0', y1: '0', x2: '0', y2: '1' }, [h('stop', { key: 0, offset: '0', stopColor: INNER, stopOpacity: 0.7 }), h('stop', { key: 1, offset: '1', stopColor: INNER, stopOpacity: 0 })])),
        R(390, NT, 90, 24, 'url(#' + gid + 'Mouth)'));
      // the expansion joint: the pleats of a bellows in both walls
      if (SLIM) [15, 19.5].forEach(function (y) { C.push(R(379, NT + y - 1.6, 10, 3.2, STEEL, 0.8, 0), R(481, NT + y - 1.6, 10, 3.2, STEEL, 0.8, 0)); });
      else [10, 15.5, 21].forEach(function (y) { C.push(R(376, NT + y - 2.2, 14, 4.4, STEEL, 1.1, 0), R(480, NT + y - 2.2, 14, 4.4, STEEL, 1.1, 0)); });
    } else {
      neckEl = R(497, 184, 18, 16 + DT, INNER); C.push(R(490, 183, 32, 14 + DT, '#6c8292', 1.4), neckEl);
    }
    // the steam dump's own way in, at the left: filled like the space behind it
    var DL = cfg.dumpLow || 0;   // this much lower on the 1.13 board, whose dump valve lies in this pipe
    dumpNeck = R(229 + DX, 220 + DL, 16, 18, INNER); if (!OLD) C.push(R(228 + DX, 213 + DL, 14, 32, '#6c8292', 1.4), dumpNeck);
    C.push(R(443, 349 - DT, 24, 13, '#6c8292', 1.4), R(447, 347 - DT, 16, 15, INNER));
    drainEl = R(447, 347 - DT, 16, 15, 'url(#' + gid + 'Drain)'); C.push(drainEl);
    steamRect = h('rect', { key: 'steam', x: innerL, y: innerTop, width: innerR - innerL, height: 0, fill: 'url(#' + gid + 'SteamGrad)', clipPath: 'url(#' + gid + 'InnerClip)' });
    C.push(steamRect);
    // the way in from the pipe, over the water box: always above the highest water line, so it is always steam
    if (!neckX) C.push(h('rect', { 'data-role': 'exhaust-inlet', x: innerR, y: innerTop, width: 36, height: 11, fill: 'url(#' + gid + 'SteamGrad)', clipPath: 'url(#' + gid + 'InnerClip)' }));

    /* STEAM BECOMES WATER HERE (owner, 2026-12-27: "Can we improve the condenser so it looks like it's condensing steam into water?").
     * The steam's wisps run over the bundle and turn down into it, and are gone where they reach the cold tubes (the mask); from the
     * tubes drops fall into the hotwell and ring its surface. More steam, more columns of drops. No steam or no cooling water: none. */
    if (!OLD) C.push(h('defs', { key: 'fadeDefs' }, [
      h('linearGradient', { key: 0, id: gid + 'Fade', gradientUnits: 'userSpaceOnUse', x1: '0', y1: ALONE ? 200 : SLIM ? NT - 22 : NT + 6.5, x2: '0', y2: 262 }, [[0, '#000'], [0.12, '#fff'], [0.72, '#fff'], [1, '#000']].map(function (q) { return h('stop', { key: q[0], offset: String(q[0]), stopColor: q[1] }); })),
      neckX ? h('clipPath', { key: 3, id: gid + 'NeckIn' }, [h('path', { key: 0, d: CAVITY }), h('path', { key: 1, d: 'M390,' + (SLIM ? NT - 26 : NT + 8.5) + SIDE + ' V' + (innerTop + 3) + ' H480 V' + (SLIM ? NT - 26 : NT + 8.5) + ' Z' })]) : null,
      h('mask', { key: 1, id: gid + 'FadeMask', maskUnits: 'userSpaceOnUse', x: 240, y: 80, width: 290, height: 200 }, h('rect', { x: 240, y: 80, width: 290, height: 200, fill: 'url(#' + gid + 'Fade)' })),
      h('clipPath', { key: 2, id: gid + 'RainClip' }, h('rect', { x: sheetL + 5, y: 222, width: 476 - sheetL, height: 60, ref: function (el) { rainCut = el; } }))]));
    function inward(x, top) { return ALONE ? [[512, 211], [x + 26, 211], [x + 7, 216], [x, 226], [x, 262]] : SLIM ? [[top, NT - 22], [top, NT + 28], [(x + top) / 2, 206], [x, 226], [x, 262]] : neckX ? [[top, NT + 6.5], [top, NT + 28], [(x + 2 * top) / 3, 192], [(3 * x + top) / 4, 212], [x, 234], [x, 262]] : [[512, 203], [x + 30, 203], [x + 8, 209], [x, 224], [x, 262]]; }
    var steamRun = env.StdPipe.steamFlow(h, OLD ? [[[512, 203], [330, 204]], [[512, 205], [440, 210], [420, 235], [418, 262]]] : SLIM ? [inward(424, 407), inward(440, 434), inward(464, 461)] : [inward(343, 402), inward(384, 424), inward(424, 446), inward(463, 468)], 1 / 0.6);          // from the turbine
    if (!OLD) steamRun.setAttribute('data-from', 'turbine');
    var dumpRun = env.StdPipe.steamFlow(h, SLIM ? [[[346, 229 + DL], [368, 215], [396, 209], [424, 211], [436, 224], [436, 262]], [[346, 229 + DL], [366, 221], [390, 211], [412, 213], [420, 224], [420, 262]]] : [[[246, 229], [284, 214], [340, 204], [376, 209], [384, 224], [384, 262]], [[246, 229], [280, 222], [330, 212], [343, 224], [343, 262]]], 1 / 0.6);   // from the steam dump, at the left
    C.push(h('g', { clipPath: 'url(#' + gid + (neckX ? 'NeckIn' : 'InnerClip') + ')' }, OLD ? steamRun : h('g', { mask: 'url(#' + gid + 'FadeMask)' }, [steamRun, dumpRun])));

    if (!document.getElementById('bd-condenser-rain')) {
      var rcss = document.createElement('style'); rcss.id = 'bd-condenser-rain';
      rcss.textContent = '@keyframes cdrain{to{stroke-dashoffset:-34}}.cd-rain{animation:cdrain .8s linear infinite}@keyframes cdring{0%{opacity:0}12%{opacity:.9}70%,100%{opacity:0}}.cd-ring{opacity:0;animation:cdring 1.6s linear infinite}';
      document.head.appendChild(rcss);
    }
    // three sets of columns, spread over the bundle, each column at its own point of the fall
    var RAIN = OLD ? [] : SLIM ? [[424, 9, 456, 26], [440, 3, 471, 19], [417, 14, 448, 30, 463, 7]] : [[338, 9, 378, 26, 418, 3, 458, 19], [351, 30, 392, 13, 431, 22, 470, 6], [344, 17, 371, 2, 398, 29, 412, 11, 438, 32, 452, 7, 476, 24]];
    var rains = RAIN.map(function (R_) { var d = ''; for (var i = 0; i < R_.length; i += 2) d += 'M' + R_[i] + ',' + (222 - R_[i + 1]) + ' V' + innerBot + ' '; return h('path', { 'data-role': 'condensate-drops', d: d, fill: 'none', strokeWidth: 3.4, strokeLinecap: 'round', strokeDasharray: '5 29', style: { display: 'none' } }); });
    if (!OLD) C.push(h('g', { clipPath: 'url(#' + gid + 'RainClip)' }, rains));

    /* THE COOLING WATER. In at the lower half of the water box, left through the lower pass, round the return box, back
     * through the upper pass and out. One line of streaks per pass, drawn the way it runs. */
    function pass(dir, role) {
      var d = '', from = dir < 0 ? sheetR + 3 : sheetL + 4, to = dir < 0 ? sheetL + 4 : sheetR + 3;
      var tubes = h('g', { fill: 'none', strokeWidth: OLD ? 6 : 5 }, radii.map(function (g) {
        var y = bundleY - dir * g, one = 'M' + from + ',' + y + ' H' + to;
        d += one + ' ';
        return h('path', { 'data-role': role, d: one });
      }));
      var dash = env.StdPipe.streakPath(h, d, 2.6, 48); dash.style.display = 'none';
      C.push(tubes, dash);
      return { tubes: tubes, dash: dash };
    }
    var supply = pass(-1, 'condenser-tube'), warm = pass(1);   // the lower pass is the one the hotwell can reach
    (SLIM ? [446.5] : [364, 404.5, 445]).forEach(function (x) { C.push(SLIM ? R(x - 3, 211, 6, 60, STEEL, 1) : OLD ? R(x - 3, 208, 6, 68, STEEL, 1) : R(x - 3, 207, 6, 65, STEEL, 1)); });   // support plates
    returnBox = P(OLD ? 'M322,210 H314 Q305,210 305,219 V266 Q305,275 314,275 H322 Z' : SLIM ? 'M407,213 H404 A13,28 0 0 0 404,269 H407 Z' : 'M322,208.5 H318 A22.5,31 0 0 0 318,270.5 H322 Z', INNER, 2.4, STEEL);
    C.push(returnBox, R(sheetL, OLD ? 208 : SLIM ? 210 : 206, SHEET, OLD ? 68 : SLIM ? 62 : 67, CUTHI, 1.2));
    // the divided water box: warm water out at the top, cold water in below, each half open to its own nozzle; its outer end half round, its flange bolted to the tube sheet
    warm.box = P(OLD ? 'M488,213 H517 V235 H530 V243 H488 Z' : 'M488,213 H496 A28,41 0 0 1 520.8,235 H530 V243 H523 V245 H488 Z', INNER, 1.2);
    supply.box = P(OLD ? 'M488,248 H517 V281 H530 V289 H517 V294 H488 Z' : 'M488,248.5 H523.8 A28,41 0 0 1 517,281 H530 V289 H510.6 A28,41 0 0 1 496,295 H488 Z', INNER, 1.2);
    if (OLD) C.push(warm.box, supply.box, R(sheetR, 208, SHEET, 92, CUTHI, 1.2));
    else C.push(R(519, 231, 11, 16, '#6c8292', 1.2), R(510, 277, 20, 16, '#6c8292', 1.2), P('M488,207 H496 A34,47 0 0 1 496,301 H488 Z', CUT, 1.8, CUTHI), warm.box, supply.box, R(sheetR, 203, SHEET, 102, CUTHI, 1.2));

    // the hotwell, over the hardware: a high level floods the tubes and the water line stays in sight
    waterRect = h('rect', { key: 'water', 'data-role': 'hotwell-water', x: innerL, y: waterBot, width: innerR - innerL, height: 0, fill: 'url(#' + gid + 'WaterGrad)', opacity: 0.72 });
    surfLine = h('line', { key: 'surf', x1: innerL, y1: waterBot, x2: innerR, y2: waterBot, stroke: '#cfeaff', strokeWidth: 3.6, opacity: 0.8 });
    // the rings the drops leave: short bright arcs just under the water line, each at its own moment
    var ringG = h('g', { 'data-role': 'condensate-rings', fill: 'none', stroke: '#eaf6ff', strokeWidth: 1.8, style: { display: 'none' } }, (SLIM ? [[424, 0], [456, 0.5], [440, 1.1], [469, 0.3]] : [[338, 0], [392, 0.5], [418, 1.1], [458, 0.3], [371, 1.3], [438, 0.8]]).map(function (q) { return h('path', { 'class': 'cd-ring', d: 'M' + (q[0] - 8) + ',3 Q' + q[0] + ',7.5 ' + (q[0] + 8) + ',3', style: { animationDelay: '-' + q[1] + 's' } }); }));
    C.push(h('g', { key: 'contents', clipPath: 'url(#' + gid + 'InnerClip)' }, OLD ? [waterRect, surfLine] : [waterRect, surfLine, ringG]));

    /* THE LEVEL SCALE (#950, owner 2026-12-16: "a level indication on the left side, similar to the pressurizer and steam
     * generator. This indication could show the normal operating range on it as well."). The steam generator's 0-to-100
     * bracket with the pressurizer's NORM bracket on it, inside the left wall, drawn after the water. Uncaptioned, as they are. */
    var SX = 252 + DX;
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
        mark(y100, SLIM ? 0 : 2.4, 100), mark(yh, 2.4, hi), mark(yl, 2.4, lo), mark(y0 - 1, SLIM ? 0 : 2.4, 0),   // the new desktop board: the marks and figures of the normal range alone (owner, 2026-12-28)
        SLIM ? h('g', null) : word(SX + 5, y100 + 19, '100'), word(SX + 5, yh - 4, String(Math.round(hi))),   // no word NORM: it ran into the two numbers (owner, 2026-12-22: "Drop norm")
        word(SX + 5, yl + 17, String(Math.round(lo))), SLIM ? h('g', null) : word(SX + 5, y0 - 5, '0')].forEach(function (el, i, all) { if (!i) RD.BoardH.skins(all, INNER).forEach(function (q) { scaleG.appendChild(q); }); scaleG.appendChild(el); });
      /* a small window hides the lettering inside the machines (board_cards.css), and at that size these four would be 6 px: there the figures stand outside the shell, at a size that reads, each beside its mark */
      if (SLIM && neckX) scaleG.appendChild(h('g', { class: 'cd-far' }, [[(yl + yh) / 2, Math.round(lo) + '\u2013' + Math.round(hi)]].map(function (q) {
        return h('text', { x: shellL + (cfg.dumpLow ? 56 : -9), y: q[0] + 11 + (cfg.dumpLow ? 84 : 0) /* under the hotwell: beside it stands the dump's reading */, textAnchor: 'end', fill: '#cfe6f5', fontSize: 32, fontWeight: 600, fontFamily: "'IBM Plex Mono',monospace" }, q[1]); })));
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
    /* with a pipe: the turbine's exhaust, through its nozzle and into the shell: the colour and the wisps of the pipe above it */
    C.push(h('defs', { key: 'spreadDefs' }, [h('clipPath', { key: 0, id: gid + 'NeckClip' }, h('rect', { x: 497, y: shellTop, width: 18, height: 199.4 - shellTop })),
      h('linearGradient', { key: 1, id: gid + 'Spread', x1: '0', y1: '0', x2: '0', y2: '1' }, [h('stop', { key: 0, offset: '0', stopColor: 'currentColor', stopOpacity: 0.95 }), h('stop', { key: 1, offset: '1', stopColor: 'currentColor', stopOpacity: 0 })])]));
    var spread = h('path', { 'data-role': 'exhaust-spread', 'data-no-outline': '1', d: 'M497.8,199.4 H514.2 L520,214 H487 Z', fill: 'url(#' + gid + 'Spread)', style: { display: 'none' } }); C.push(spread);
    var inG = h('g', { key: 'inlet' }), inRun = null, inJoin = null, inState = null, drainPipe = null;
    C.push(h('g', { key: 'inletCut', style: neckX ? { display: 'none' } : {}, clipPath: 'url(#' + gid + 'NeckClip)' }, inG));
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
      if (!SLIM || ALONE) neckEl.setAttribute('fill', inState.bore); spread.style.display = neckX || inState.phase === 'empty' ? 'none' : ''; spread.setAttribute('color', inState.bore);
      env.StdPipe.follow(inRun, inState);
    }
    // port markers (picked up by the board's standard outward stubs)
    C.push(h('circle', { key: 'pmSteam', cx: neckX || 506, cy: shellTop, r: 0.75, fill: 'none', 'data-port': 'steam-in', 'data-fluid': 'wetSteam', 'data-dir': 'up', 'data-size': 'medium', 'data-out': '0' }));
    if (!cfg.oneInlet && !neckX) C.push(h('circle', { key: 'pmSteam2', cx: 254, cy: shellTop, r: 0.75, fill: 'none', 'data-port': 'steam-in-2', 'data-fluid': 'wetSteam', 'data-dir': 'up', 'data-size': 'medium', 'data-out': '0' }));
    C.push(h('circle', { key: 'pmBypass', cx: shellL, cy: 229 + (cfg.dumpLow || 0), r: 0.75, fill: 'none', 'data-port': 'bypass-in', 'data-fluid': 'wetSteam', 'data-dir': 'left', 'data-size': 'medium', 'data-out': '0' }));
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
        rains.forEach(function (r) { r.setAttribute('stroke', waterC.bore); });
        steamStops[0].setAttribute('stop-color', steamC.bore);
        steamStops[1].setAttribute('stop-color', steamC.bore); dumpNeck.setAttribute('fill', steamC.bore);
        if (!inState && (!SLIM || ALONE)) neckEl.setAttribute('fill', steamC.bore);
        drainStops[0].setAttribute('stop-color', waterC.flow); if (!drainPipe) drainStops[1].setAttribute('stop-color', waterC.flow);
      }
      if (level !== last.level) {
        last.level = level;
        var levelY = levelYOf(level);
        steamGradEl.setAttribute('y1', levelY);
        steamRect.setAttribute('height', Math.max(0, levelY - innerTop));
        waterRect.setAttribute('y', levelY);
        waterRect.setAttribute('height', Math.max(0, innerBot - levelY));
        if (rainCut) rainCut.setAttribute('height', Math.max(0, levelY - 222)); ringG.setAttribute('transform', 'translate(0,' + levelY + ')');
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
      // drops: none, or one to three sets of columns; a set goes on a little above the load where it goes off
      var wet = coolOn && level > 0 ? (last.wet || 0) : 0, want = !coolOn || level <= 0 || steamLoad < 1 ? 0 : 1 + (steamLoad > (wet > 1 ? 27 : 33) ? 1 : 0) + (steamLoad > (wet > 2 ? 60 : 66) ? 1 : 0);
      if (want !== last.wet) {
        last.wet = want;
        rains.forEach(function (r, i) { r.setAttribute('class', i < want ? 'cd-rain' : ''); r.style.display = i < want ? '' : 'none'; });
        ringG.style.display = want ? '' : 'none';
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
      joinPipe: function (id, j) { if (id === 'condensate-out' || id === 'bypass-in' && !OLD) return true; if (id !== 'steam-in') return false; inJoin = j; inState = null; placeInlet(curS); },
      paintLeg: function (id, s) { if (id === 'bypass-in') { if (!OLD) dumpRun.run(s.moving && s.phase !== 'empty'); return; } if (id === 'condensate-out') { drainPipe = s.bore; drainStops[1].setAttribute('stop-color', s.bore); return; } if (id === 'steam-in') { inState = s; paintInlet(); steamRun.run(s.moving); } },
      hidesPipe: function (id) { return !!neckX && id === 'steam-in'; },   // the neck stands where the pipe would
      legEls: function (id) { return id === 'condensate-out' || id === 'bypass-in' && !OLD ? null : { bore: neckEl, flow: inRun, fill: true }; } };
  }
})();
