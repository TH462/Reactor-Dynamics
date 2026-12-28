/* comp_turbine_generator.js — turbine and generator in section: high-pressure cylinder, crossover
 * pipe, low-pressure cylinder (steam enters the middle and splits both ways), shaft, generator.
 * Redrawn 2026-12-22 (owner: "I want you to design upgraded versions of the major components.");
 * the viewBox and both ports are the ported design's.
 *
 * update({ flowFrac, rpmFrac }):
 *   flowFrac 0..1 — steam through the machine (steam fill, port activity).
 *   rpmFrac  0..1 — rotor speed fraction of rated (blade + winding scroll). Falls back
 *                   to flowFrac when omitted (legacy callers). Spin is keyed off RPM so
 *                   a trip/offline coasts down with the engine (~40 s) instead of
 *                   freezing the instant steam demand drops.
 *   hpFrac   0..1 — the new board: steam in the high-pressure part, a share of full steam flow (else flowFrac).
 *   lpFrac   0..1 — the new board: steam in the drum and the low-pressure part. It trails the high-pressure part by about
 *                   5 s, as the plant computes it (true_state.turbine_lp_power_pct; else hpFrac).
 * Scroll period: 1.8 s (slow) … 0.3 s (rated); stopped at rpmFrac <= 0.01, where the blades and
 * the copper also go dull, so a stopped machine differs from a running one in a still picture.
 *
 * SIZE: the board draws this at about 0.31 px per unit. A mark under about 6 units is noise there.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Turbine and Generator'] = { build: build };

  var EDGE = '#0a1218', CUTHI = '#8ea4b3', INNER = '#0c151c', STEEL = '#7d92a0', LEG = '#2f404c';
  var BLADE_ON = '#a9b8c2', BLADE_OFF = '#71838f', COPPER_ON = '#a5692f', COPPER_OFF = '#54402f', BAR_ON = '#d9a066', BAR_OFF = '#75583c';

  function ensureStyles() {
    if (document.getElementById('bd-turbinegenerator-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-turbinegenerator-styles';
    s.textContent =
      '@keyframes tgScrollBlade{to{transform:translateY(24px)}}' +
      '@keyframes tgScrollGen{to{transform:translateY(30px)}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var gid = env.uid('tg');
    var cy = 150;
    var STEAM_IN = env.StdPipe.phaseTempColor('steam', 272).bore, STEAM_LP = STEAM_IN;   // 825 psi (5.69 MPa) steam, as the pipe that feeds it

    function R(x, y, w, ht, fill, sw, rx, stroke) {
      return h('rect', { x: x, y: y, width: w, height: ht, rx: rx || 0, fill: fill, stroke: sw ? (stroke || EDGE) : 'none', strokeWidth: sw || 0 });
    }
    function P(d, fill, sw, stroke) {
      return h('path', { d: d, fill: fill, stroke: sw ? (stroke || EDGE) : 'none', strokeWidth: sw || 0, strokeLinejoin: 'round' });
    }
    // a round body lit from above
    function cyl(id, y1, y2) {
      return h('linearGradient', { id: gid + id, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: y1, y2: y2 },
        [['0', '#16212a'], ['.14', '#394b57'], ['.34', '#7b909e'], ['.46', '#647987'], ['.78', '#2c3b46'], ['1', '#121b22']].map(function (s) {
          return h('stop', { offset: s[0], stopColor: s[1] }); }));
    }
    function ref(id) { return 'url(#' + gid + id + ')'; }

    // blade rows [centre x, half height]: the high-pressure rows grow along the flow, the low-pressure ones outward from the middle
    var ROWS = [[355, 18], [375, 22], [395, 27], [416, 32], [474, 46], [490, 38], [506, 30], [534, 30], [550, 38], [566, 46]];
    var HALF_W = 5.5, PITCH = 24;
    /* THE NEW BOARD'S TURBINE (owner, 2026-12-28, the approved prototype): Ginna UFSAR 10.2.1.1, ML20339A040: "Both the high- and low-pressure elements are of the double flow design."
     * So steam enters the high-pressure part in the middle and leaves it at both ends, up into one drum that dries it and heats it again (the moisture separator reheater), then goes to the middle of the
     * low-pressure part. One drum stands for the plant's four, and it stands above (DESIGN_COMPANION.md 8.66). The classic board keeps the drawing of 1.12 (run_pwr2_board_art). OPEN: the desktop, where the condenser's neck is the casing's floor. */
    var OPEN = !!cfg.neck, NEW = OPEN || !!(RD.BoardChoice && !RD.BoardChoice.classic);
    var HL = 327, HR = 440, HX = (HL + HR) / 2, HT = 93, HB = 207;      // the high-pressure casing and its middle
    var HPR = [[15, 13.5, 4.2], [25.2, 17.5, 4.2], [35.4, 21.5, 4.2]];   // from the middle: distance, half height, half width of a blade row
    if (NEW) ROWS = HPR.slice().reverse().map(function (q) { return [HX - q[0], q[1], q[2]]; }).concat(HPR.map(function (q) { return [HX + q[0], q[1], q[2]]; }),
      [[474, 49], [490, 37.5], [506, 26], [534, 26], [550, 37.5], [566, 49]]);
    function hw(r) { return r[2] || HALF_W; }

    /* THE MOTION. The shaft lies across the picture, so a turning blade row is seen edge-on and its blades pass straight
     * down the row. Each row is a light strip; the dark gaps between its blades scroll down it, each row a third of a
     * pitch on from the last, so the gaps sweep across the rotor (half a pitch read as a checkerboard). One path carries
     * every gap, so the whole rotor is ONE animated element. The gaps lean, as blades do.
     * Turning, a row needs a gap in hand above its strip, which the clip hides. The walkthrough outline copies a still
     * machine without its clips, so a stopped rotor is given only the gaps that lie inside the strips. */
    function gapPath(turning) {
      var d = '';
      ROWS.forEach(function (r, i) {
        for (var y = cy - r[1] - 2 * PITCH + (i % 3) * PITCH / 3; y <= cy + r[1] + 4; y += PITCH) {
          if (turning || Math.abs(y - cy) <= r[1] - 5) d += r[2] ? 'M' + (r[0] - r[2]).toFixed(1) + ',' + (y - 2) + ' l' + 2 * r[2] + ',4 ' : 'M' + (r[0] - 7) + ',' + (y - 3) + ' l14,6 ';
        }
      });
      return d;
    }
    var GAPS_ON = gapPath(true), GAPS_OFF = gapPath(false);
    var gapsEl = h('path', { d: GAPS_OFF, fill: 'none', stroke: '#22303a', strokeWidth: 5 });
    var bladeScroll = h('g', null, gapsEl);
    var bladeStrips = h('g', { fill: BLADE_OFF }, ROWS.map(function (r) { return h('rect', { x: r[0] - hw(r), y: cy - r[1], width: 2 * hw(r), height: 2 * r[1] }); }));
    var bladeEdges = h('g', { fill: 'none', stroke: EDGE, strokeWidth: 1.6 }, ROWS.map(function (r) { return h('rect', { x: r[0] - hw(r), y: cy - r[1], width: 2 * hw(r), height: 2 * r[1], rx: 1 }); }));

    // the generator's rotor windings scroll at the same rate, inside the rotor's outline
    var bars = [];
    for (var by = 113; by <= 173; by += 15) bars.push(h('rect', { x: 638, y: by - 3, width: 108, height: 6 }));
    var genScroll = h('g', { fill: BAR_OFF }, bars);
    var stator = [];
    for (var sx = 641; sx < 744; sx += 17.6) { stator.push(R(sx, 106, 12, 26, 'inherit', 1)); stator.push(R(sx, 168, 12, 26, 'inherit', 1)); }
    var statorG = h('g', { fill: COPPER_OFF }, stator);

    var HP = 'M344,128 L428,112 L428,188 L344,172 Z';
    var LP = 'M460,222 L460,120 Q460,87 494,87 L546,87 Q580,87 580,120 L580,222 Z';
    var XO = 'M410,112 V66 Q410,54 422,54 H506 Q518,54 518,66 V84';
    var NOZ = 'M315.5,106.5 H342 L350,112 V128 L342,123.5 H315.5 Z', NECK = 'M508,86 L508,122 L532,122 L532,86 Z';
    /* The new board's casings. The high-pressure one is a barrel, high enough for the steam pipe to meet its face through the one nozzle every welded joint here has (board_h.js neck; owner, 2026-12-27: "The steam
     * connection into the turbine looks messed up."). Inside, the pipe runs on to the middle and turns down between the first blades; its marks run on with it. */
    var last = HPR[HPR.length - 1], rx1 = last[0] + last[2] + 2.5, IW = 5.5, cxl = HL + IW, cxr = HR - IW, eL = (cxl + HX - rx1) / 2, eR = 2 * HX - eL, SB = 11, h0 = HPR[0][1] + 3, h1 = last[1] + 4;
    function half(k) { var y = function (v) { return cy + k * v; }; return 'M' + cxl + ',150 V' + y(41) + ' Q' + cxl + ',' + y(48) + ' ' + (cxl + 6) + ',' + y(48) + ' Q' + (HX - rx1 + 1) + ',' + y(48) + ' ' + (HX - rx1 + 1) + ',' + y(h1 + 9) + ' Q' + (HX - rx1 + 1) + ',' + y(h1) + ' ' + (HX - rx1 + 7) + ',' + y(h1 - 1) + ' L' + (HX - 9) + ',' + y(h0) + ' H' + (HX + 9) + ' L' + (HX + rx1 - 7) + ',' + y(h1 - 1) + ' Q' + (HX + rx1 - 1) + ',' + y(h1) + ' ' + (HX + rx1 - 1) + ',' + y(h1 + 9) + ' Q' + (HX + rx1 - 1) + ',' + y(48) + ' ' + (cxr - 6) + ',' + y(48) + ' Q' + cxr + ',' + y(48) + ' ' + cxr + ',' + y(41) + ' V150 Z'; }
    var BARREL = 'M' + (HL + 5) + ',' + HT + ' H' + (HR - 5) + ' Q' + HR + ',' + HT + ' ' + HR + ',' + (HT + 5) + ' V' + (HB - 5) + ' Q' + HR + ',' + HB + ' ' + (HR - 5) + ',' + HB + ' H' + (HL + 5) + ' Q' + HL + ',' + HB + ' ' + HL + ',' + (HB - 5) + ' V' + (HT + 5) + ' Q' + HL + ',' + HT + ' ' + (HL + 5) + ',' + HT + ' Z';
    var D = { x0: 320, x1: 447, y0: 37, y1: 78 }, DW = 5, OY = D.y0 + 12.5;   // the drum, its wall, and the height its outlet leaves at
    function caps(i) { var a = D.x0 + i, b = D.x1 - i, t = D.y0 + i, u = D.y1 - i, q = 14 - i * 0.7; return 'M' + (a + q) + ',' + t + ' H' + (b - q) + ' A' + q + ',' + q + ' 0 0 1 ' + b + ',' + (t + q) + ' V' + (u - q) + ' A' + q + ',' + q + ' 0 0 1 ' + (b - q) + ',' + u + ' H' + (a + q) + ' A' + q + ',' + q + ' 0 0 1 ' + a + ',' + (u - q) + ' V' + (t + q) + ' A' + q + ',' + q + ' 0 0 1 ' + (a + q) + ',' + t + ' Z'; }
    var SHUT = OPEN ? '' : ' Z'; if (OPEN) LP = LP.replace(/222/g, '226');
    var LEAD = 'M' + (D.x1 - 9) + ',' + OY + ' H505 Q520,' + OY + ' 520,' + (OY + 15), XOUT = LEAD + ' V78', XIN = LEAD + ' V88', inlet = null, lpFills = [];   // lpFills: what takes the colour of the steam in the pipe
    if (NEW) {
      HP = half(-1) + ' ' + half(1); XO = LEAD + ' V98'; NECK = 'M513.5,74 V106 Q513.5,116 508,123 H532 Q526.5,116 526.5,106 V74 Z';
      inlet = (function () {
        var u = Math.max(457 / (+cfg.width || 214.5), 256 / (+cfg.height || 117)), K = env.StdPipe.createKit(h), S = env.StdPipe, art = RD.BoardH.neck(h, { x: 314, y: 115, dir: 'left', d: 8 * u, u: u, fill: '#4a5e6c', flare: 5, reach: 34, skin: function () { return HL - 314; }, inner: function () { return HL - 306; } });
        var LINE = 'M' + art.box.x + ',115 H' + (HX - 14) + ' Q' + HX + ',115 ' + HX + ',129 V', END = cy - HPR[0][1] + 1;
        function st(d, c, w) { return h('path', { d: d, fill: 'none', stroke: c, strokeWidth: w }); }
        var INSIDE = 'M' + (HL + 3) + ',115 H' + (HX - 14) + ' Q' + HX + ',115 ' + HX + ',129 V';
        var bore = st(LINE + END, INNER, 17), g = h('g', { transform: 'scale(' + u.toFixed(4) + ')' }), run = null, join = null, state = null, stops = [0, 1].map(function (o) { return h('stop', { offset: o, stopColor: INNER, stopOpacity: 1 - o }); });
        var cut = h('path', { d: 'M313,106.5 H' + (HX - 14) + ' Q' + (HX + 8.5) + ',106.5 ' + (HX + 8.5) + ',129 V' + (cy + HPR[0][1]) + ' H' + (HX - 8.5) + ' V129 Q' + (HX - 8.5) + ',123.5 ' + (HX - 14) + ',123.5 H313 Z' });
        // the pipe's end: its own colour goes over into the steam between the first blades
        var chest = h('rect', { x: HX - 8.5, y: END - 0.5, width: 17, height: 2 * (cy - END) , fill: 'url(#' + gid + 'Chest)' });
        function paint() { if (!state || !run) return; bore.setAttribute('stroke', state.bore); stops.forEach(function (q) { q.setAttribute('stop-color', state.bore); }); chest.style.display = state.phase === 'empty' ? 'none' : ''; S.follow(run, state); trail.forEach(function (t) { S.follow(t, state); }); if (state.phase !== 'empty') lpFills.forEach(function (e) { e[0].setAttribute(e[1], state.bore); }); }
        function seat() { if (join && run) S.seat(run, [[313, 115], [HX - 14, 115], [HX - 5, 118], [HX, 128], [HX, 176]].map(function (q) { return [q[0] / u, q[1] / u]; }), join, -1); }
        run = K.flowLine({ x1: 313 / u, y1: 115 / u, x2: 346 / u, y2: 115 / u, d: 8, fluid: { bore: '#000000', flow: '#000000' } }); g.appendChild(run); S.dress(run, { phase: 'water', temp: 20, v: 0, moving: false, noDash: true });
        // the streaks through the drum and the crossover
        function arc(x, y, q, a0, a1) { return [0, 1, 2, 3, 4].map(function (i) { var t = (a0 + (a1 - a0) * i / 4) * Math.PI / 180; return [x + q * Math.cos(t), y + q * Math.sin(t)]; }); }
        var over = [[506, OY]].concat(arc(507, OY + 13, 13, -80, 0), [[520, 122]]);
        var P1 = [[eL, 101], [eL, 67]].concat(arc(eL + 15, OY + 15, 15, 180, 270), [[D.x1 - 30, OY]], over);
        var tg = h('g', { transform: 'scale(' + u.toFixed(4) + ')' }), trail = [P1, [[eR, 194], [eR, 67]].concat(arc(eR + 12, OY + 13, 12, 180, 250))].map(function (pts) { var l = K.flowLine({ points: pts.map(function (q) { return [q[0] / u, q[1] / u]; }), d: 6.4, dir: 1, fluid: { bore: '#000000', flow: '#000000' } }); tg.appendChild(l); S.dress(l, { phase: 'water', temp: 20, v: 0, moving: false, noDash: true }); return l; });
        return { defs: [h('clipPath', { id: gid + 'InClip' }, cut), h('linearGradient', { id: gid + 'Chest', gradientUnits: 'userSpaceOnUse', x1: 0, y1: cy - HPR[0][1] - 2, x2: 0, y2: cy + HPR[0][1] }, stops)], steel: art.steel, wall: [st('M' + (cxl + 0.8) + ',115 H' + (HX - rx1), EDGE, 27.4), st(INSIDE + (cy - h0 + 1), EDGE, 25.6), st(INSIDE + (cy - h0 + 1), CUTHI, 23.6), st(INSIDE + (cy - h0 + 1), '#4a5e6c', 19.5), st(INSIDE + (cy - h0 + 1.5), EDGE, 17.6)], trail: tg,
          water: [chest, bore, h('g', { 'data-role': 'nozzle-flow', clipPath: 'url(#' + gid + 'InClip)' }, g), art.light],
          joinPipe: function (id, j) { if (id !== 'steam-in') return false; join = j; state = null; seat(); }, paintLeg: function (id, s) { if (id === 'steam-in') { state = s; paint(); } }, legEls: function () { return { bore: bore, flow: run, fill: true }; } };
      })();
    }
    function weld(x, y, r, w) { return P('M' + (x - w - r) + ',' + (y + 1.5) + ' V' + y + ' Q' + (x - w) + ',' + y + ' ' + (x - w) + ',' + (y - r) + ' H' + (x + w) + ' Q' + (x + w) + ',' + y + ' ' + (x + w + r) + ',' + y + ' V' + (y + 1.5) + ' Z', '#566975', 0); }
    function xo(stroke, w, d) { return h('path', { d: d || XO, fill: 'none', stroke: stroke, strokeWidth: w }); }
    function pipe(stroke, w) { return h('path', { d: XO, fill: 'none', stroke: stroke, strokeWidth: w }); }
    // steam is drawn over the empty machine, in two layers because the cylinders cover the crossover's ends
    var steamXo = h('g', { style: { display: 'none' } }, pipe(STEAM_LP, 13));
    var steamIn = h('g', { style: { display: 'none' } },
      h('path', { d: HP, fill: NEW ? ref('HpS') : STEAM_IN, opacity: NEW ? 1 : 0.6 }), NEW ? null : h('path', { d: LP, fill: STEAM_LP, opacity: 0.3 }));
    var steamLow = NEW ? h('g', { style: { display: 'none' } }, h('path', { d: LP, fill: STEAM_LP, opacity: OPEN ? 0.3 : 0.55 })) : null;
    var steamNoz = h('g', { style: { display: 'none' } }, NEW ? null : P(NOZ, STEAM_IN), P(NECK, STEAM_LP));

    if (NEW) {
      var stub = function (c, w, y0, y1) { return [eL, eR].map(function (x) { return h('path', { d: 'M' + x + ',' + y0 + ' V' + y1, fill: 'none', stroke: c, strokeWidth: w }); }); };
      var SY = [D.y1 - 9, HT + 11], sw = [D.y1 - 2, HT];
      var WL = D.y1 - DW - 5, wx = [eL + 10, eR - 10], chevs = '';
      for (var ci = 0; ci < 8; ci++) { chevs += 'M' + (eL + 11 + ci * 9) + ',55 l4,4.6 l-4,4.6 '; }
      steamXo.setAttribute('data-role', 'reheater-steam'); steamXo.appendChild(h('g', null, stub(STEAM_LP, SB, SY[0], SY[1])));
      steamXo.appendChild(h('path', { d: caps(DW), fill: STEAM_LP }));
      steamXo.appendChild(h('path', { 'data-role': 'reheater-water', d: 'M' + wx[0] + ',' + WL + ' H' + wx[1] + ' L' + (wx[1] - 5) + ',' + (D.y1 - DW) + ' H' + (wx[0] + 5) + ' Z', fill: '#2f62b5' }));   // the water taken out of the steam
    }
    if (NEW) steamIn.setAttribute('data-role', 'hp-steam');
    // Ports carry data-active driven from flowFrac in update() — a port with NO data-active
    // reads as always-flowing to updatePipeFlowStates, which kept the inlet stub and the
    // exhaust-to-condenser pipe animating on a steamless plant (#236).
    var portSteamIn = h('circle', { cx: 314, cy: 115, r: 0.75, fill: 'none', 'data-port': 'steam-in', 'data-fluid': 'steam', 'data-dir': 'left', 'data-size': 'medium', 'data-out': '0', 'data-active': '1' });
    var portExhaust = h('circle', { cx: 560, cy: 225, r: 0.75, fill: 'none', 'data-port': 'exhaust-out', 'data-fluid': 'wetSteam', 'data-dir': 'down', 'data-size': 'medium', 'data-out': '1', 'data-active': '1' });

    var steamTrail = h('g', { style: { display: 'none' } }, NEW ? inlet.trail : null);
    if (NEW) (function walk(n) { [].forEach.call(n.childNodes, function (c) { ['fill', 'stroke'].forEach(function (a) { if (c.getAttribute(a) === STEAM_LP) lpFills.push([c, a]); }); walk(c); }); return walk; })(steamXo)(steamNoz);
    var C = [
      h('defs', null, NEW ? cyl('Hp', 91, 209) : cyl('Hp', 98, 202), cyl('Lp', 62, 224), cyl('Gen', 88, 212), cyl('Shaft', 142, 158),
        h('linearGradient', { id: gid + 'Rotor', x1: 0, y1: 0, x2: 0, y2: 1 },   // the rotor's round edges, laid over the moving bars
          h('stop', { offset: '0', stopColor: EDGE, stopOpacity: 0.8 }), h('stop', { offset: '.4', stopColor: EDGE, stopOpacity: 0 }), h('stop', { offset: '1', stopColor: EDGE, stopOpacity: 0.8 })),
        h('clipPath', { id: gid + 'BladeClip' }, ROWS.map(function (r) { return h('rect', { x: r[0] - hw(r), y: cy - r[1], width: 2 * hw(r), height: 2 * r[1] }); })),
        h('clipPath', { id: gid + 'GenClip' }, h('rect', { x: 628, y: 135, width: 128, height: 30, rx: 3 }))),
      NEW ? h('defs', null, h('linearGradient', { id: gid + 'HpS', gradientUnits: 'userSpaceOnUse', x1: HL, y1: 0, x2: HR, y2: 0 }, [[0, .88], [.3, .88], [.5, 1], [.7, .88], [1, .88]].map(function (q) { return h('stop', { offset: q[0], stopColor: STEAM_IN, stopOpacity: q[1] }); })),
        h('linearGradient', { id: gid + 'Drum', gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: D.y0, y2: D.y1 }, [['0', '#5d7180'], ['.3', '#6c8290'], ['1', '#33434f']].map(function (q) { return h('stop', { offset: q[0], stopColor: q[1] }); }))) : null,
      // foundation
      OPEN ? [R(HL + 6, 226, HR - HL - 8, 8, '#24323c', 1.4), R(596, 226, 182, 8, '#24323c', 1.4)] : R(338, 226, 440, 8, '#24323c', 1.4),   // the base ends at the casing: the exhaust goes down between its two halves
      R(NEW ? HL + 14 : 352, 204, 16, 24, LEG, 1.2), R(NEW ? HR - 30 : 424, 196, 16, 32, LEG, 1.2), R(630, 206, 20, 22, LEG, 1.2), R(736, 206, 20, 22, LEG, 1.2),
      // crossover pipe
      NEW ? null : [pipe(EDGE, 25), pipe('#566975', 21.5), pipe(INNER, 13), steamXo],
      // high-pressure cylinder, with the steam inlet
      NEW ? [stub(CUTHI, 20.5, sw[0], sw[1]), stub('#566975', 17.2, sw[0], sw[1]), P(BARREL, ref('Hp'), 1.8, CUTHI), weld(eL, 94, 3, 9), weld(eR, 94, 3, 9), inlet.steel] : P('M340,118 L430,100 Q438,100 438,108 L438,192 Q438,200 430,200 L340,182 Q334,180 334,174 L334,126 Q334,120 340,118 Z', ref('Hp'), 1.8, CUTHI),
      P(HP, INNER, 1.6), NEW ? [stub(EDGE, SB + 2, SY[0], SY[1]), stub(INNER, SB, SY[0], SY[1])] : null,
      // low-pressure cylinder and its inner casing
      NEW ? [h('defs', null, h('linearGradient', { id: gid + 'Wall', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 76, x2: 0, y2: 205 }, [['0', '#2c3b46'], ['.12', '#5d7180'], ['.3', '#6c8290'], ['.6', '#556977'], ['1', '#4a5e6c']].map(function (q) { return h('stop', { offset: q[0], stopColor: q[1] }); })),
          h('linearGradient', { id: gid + 'Out', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 96, x2: 0, y2: 206 }, h('stop', { offset: 0, stopColor: STEAM_LP, stopOpacity: 0 }), h('stop', { offset: 0.55, stopColor: STEAM_LP, stopOpacity: 0.35 }), h('stop', { offset: 1, stopColor: STEAM_LP, stopOpacity: 1 }))),
        P('M450,226 L450,118 Q450,76 494,76 L546,76 Q590,76 590,118 L590,226 Z', ref('Wall'), 0), h('path', { d: 'M450,226 L450,118 Q450,76 494,76 L546,76 Q590,76 590,118 L590,226' + SHUT, fill: 'none', stroke: CUTHI, strokeWidth: 1.8 }),
        P(LP, INNER, 0), steamIn, steamLow, OPEN ? P('M460,226 L460,120 Q460,87 494,87 L546,87 Q580,87 580,120 L580,226 Z', ref('Out'), 0) : null,   // the condenser's own steam reaches up to the last blades, turning or not
        h('path', { d: 'M460,' + (OPEN ? 226 : 222) + ' L460,120 Q460,87 494,87 L546,87 Q580,87 580,120 L580,' + (OPEN ? 226 : 222) + SHUT, fill: 'none', stroke: EDGE, strokeWidth: 1.8 })]
        : [P('M450,226 L450,118 Q450,76 494,76 L546,76 Q590,76 590,118 L590,226 Z', ref('Lp'), 1.8, CUTHI), P(LP, INNER, 1.6), steamIn],
      P(NEW ? 'M508,121 C494,118 482,106 467,97 V203 C482,194 498,180 520,178 C542,180 558,194 573,203 V97 C558,106 546,118 532,121 Z' : 'M518,120 L468,100 L468,200 L520,180 L572,200 L572,100 Z', '#1a262f', 1.6, CUTHI),
      NEW ? [h('defs', null, inlet.defs), inlet.wall, inlet.water,
        xo('#4a5e6c', 25, XOUT), xo(CUTHI, 25.2, XOUT), xo('#566975', 21.8, XOUT), weld(520, 77, 7, 12),
        P(caps(0), ref('Drum'), 1.8, CUTHI), stub('#566975', 17.2, D.y1 - 4, D.y1 + 1.5), xo(EDGE, 15, XIN), P(caps(DW), INNER, 1.6), stub(INNER, SB, SY[0], SY[1]), xo(INNER, 13), steamXo,
        h('path', { d: chevs, fill: 'none', stroke: '#4d626f', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }), steamTrail] : null,
      NEW ? null : [R(315.5, 103, 24.5, 24, '#4a5e6c', 0), P('M315.5,103 H340', 'none', 1.8, CUTHI), P(NOZ, INNER, 1.2)],   // the inlet: the steam pipe's own wall and bore, straight on from its flange
      P(NECK, INNER, NEW ? 0 : 1.2), steamNoz, NEW ? P('M513.5,88 V106 Q513.5,116 508,123 M526.5,88 V106 Q526.5,116 532,123', 'none', 1.2) : null,
      NEW ? null : R(338, 99, 9, 32, STEEL, 1.2, 1),
      // shaft, blade rows
      R(328, 143, 296, 14, ref('Shaft'), 1.4), R(440, 138, 9, 24, STEEL, 1.2, 1), R(594, 136, 12, 28, STEEL, 1.2, 1),
      bladeStrips, h('g', { clipPath: ref('BladeClip') }, bladeScroll), bladeEdges,
      // exhaust, down to the condenser: a pipe's flange, or nothing where the condenser's neck takes the whole of the casing's underside (comp_condenser.js)
      OPEN ? null : R(541, 214, 38, 12, '#6c8292', 1.4, 1.5), portSteamIn, portExhaust,
      // generator: stator copper above and below the rotor
      R(614, 92, 156, 116, ref('Gen'), 1.8, 12, CUTHI), R(636, 104, 112, 92, INNER, 1.6, 2), statorG,
      R(628, 135, 128, 30, '#33444f', 0, 3), h('g', { clipPath: ref('GenClip') }, genScroll), R(628, 135, 128, 30, ref('Rotor'), 1.6, 3),
      R(606, 143, 24, 14, ref('Shaft'), 1.2), R(754, 143, 20, 14, ref('Shaft'), 1.2), R(770, 126, 16, 48, '#5d7383', 1.4, 3),
      R(678, 76, 28, 17, STEEL, 1.4, 2), NEW ? null : [R(395, 93, 30, 6, STEEL, 1.2, 1.5), R(503, 71, 30, 6, STEEL, 1.2, 1.5)]
    ];

    // crop the machine frame tight when controls are hidden (as in the diagram builders)
    var vb = cfg.showControls ? '308 18 490 290' : '326 37 457 256';
    var root = h('div', { style: { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '24px' } },
      h('svg', { viewBox: vb, style: { width: '100%', height: '100%', flex: 1, minHeight: 0, overflow: 'visible' } },
        h('g', { key: 'tgMachine' }, C)));

    // ---- dynamic state application ----
    var lastDur = null, lastOpen = null, lastSpin = null, lastOp = null, lastLow = null, lastLowOp = null;

    function setScroll(el, name, sym, dur) {
      if (dur > 0) {
        el.__animRate = 1 / dur;   // speed as a rate on the shared clock (std_pipe tickAnimations), never a new duration
        el.__animSym = sym;   // repeats per cycle for the std_pipe step cap
        if (!el.__bdAnim) { el.style.animation = name + ' 1s linear infinite'; el.__bdAnim = true; }
      } else if (el.__bdAnim) { el.style.animation = ''; el.__bdAnim = false; }
    }

    function update(props) {
      props = props || {};
      // Steam admission (governor / demand) — drives the steam fill and steam ports.
      var frac = props.flowFrac;
      frac = frac == null ? 0 : Math.max(0, Math.min(1, frac));
      // Rotor speed — drives the blade / winding scroll. Prefer the plant's RPM so a
      // trip or planned offline coasts visually with the engine coastdown rather than
      // freezing the frame the moment steam_demand_low goes true.
      var rpm = props.rpmFrac;
      if (rpm == null || !isFinite(rpm)) rpm = frac;
      rpm = Math.max(0, Math.min(1.2, rpm));
      var open = frac > 0.02;                 // steam present
      var spinning = rpm > 0.01;             // ~1 % of rated still readable as a coast
      // Period scales with speed: rated → 0.3 s, near-idle → ~1.8 s, then stop.
      var spinCap = Math.min(1, rpm);
      var spinDur = spinning ? (1.8 - spinCap * 1.5).toFixed(2) : 0;

      if (spinDur !== lastDur) {
        lastDur = spinDur;
        // The bars repeat twice per cycle (travel 30, pitch 15). The blades repeat once (travel 24 = PITCH); 2 is kept for
        // them on purpose, because it holds a slow machine's step to 0.125 of a pitch, under the third the rows are staggered by.
        setScroll(bladeScroll, 'tgScrollBlade', 2, spinDur);
        setScroll(genScroll, 'tgScrollGen', 2, spinDur);
      }
      if (open !== lastOpen) {
        lastOpen = open;
        (NEW ? [steamIn] : [steamXo, steamIn, steamNoz]).forEach(function (g) { g.style.display = open ? '' : 'none'; });
        // no steam through the machine → the inlet stub and exhaust line stop with it
        var act = open ? '1' : '0';
        portSteamIn.setAttribute('data-active', act);
        portExhaust.setAttribute('data-active', act);
      }
      // Bright blades and copper track the rotor, not steam: after a trip the steam
      // vanishes immediately but the shaft is still turning through the coastdown.
      if (spinning !== lastSpin) {
        lastSpin = spinning;
        gapsEl.setAttribute('d', spinning ? GAPS_ON : GAPS_OFF);
        bladeStrips.setAttribute('fill', spinning ? BLADE_ON : BLADE_OFF);
        statorG.setAttribute('fill', spinning ? COPPER_ON : COPPER_OFF);
        genScroll.setAttribute('fill', spinning ? BAR_ON : BAR_OFF);
      }
      if (NEW) {   // the high-pressure part at the steam it takes now, the drum and the low-pressure part 5 s behind it
        var share = function (v, d) { return v == null || !isFinite(v) ? d : Math.max(0, Math.min(1, v)); }, hp = share(props.hpFrac, frac), lp = share(props.lpFrac, hp), low = lp > 0.02;
        if (low !== lastLow) { lastLow = low; [steamXo, steamLow, steamNoz, steamTrail].forEach(function (g) { g.style.display = low ? '' : 'none'; }); }
        var oh = (0.35 + hp * 0.65).toFixed(2), ol = (0.35 + lp * 0.65).toFixed(2);
        if (oh !== lastOp) { lastOp = oh; steamIn.setAttribute('opacity', oh); }
        if (ol !== lastLowOp) { lastLowOp = ol; [steamXo, steamLow, steamNoz, steamTrail].forEach(function (g) { g.setAttribute('opacity', ol); }); }
        return;
      }
      var op = (0.35 + frac * 0.65).toFixed(2);
      if (op !== lastOp) { lastOp = op; steamXo.setAttribute('opacity', op); steamIn.setAttribute('opacity', op); steamNoz.setAttribute('opacity', op); }
    }

    return NEW ? { el: root, update: update, joinPipe: inlet.joinPipe, paintLeg: inlet.paintLeg, legEls: inlet.legEls } : { el: root, update: update };
  }
})();
