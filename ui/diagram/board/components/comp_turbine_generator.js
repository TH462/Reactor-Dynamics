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
          if (turning || Math.abs(y - cy) <= r[1] - 5) d += 'M' + (r[0] - 7) + ',' + (y - 3) + ' l14,6 ';
        }
      });
      return d;
    }
    var GAPS_ON = gapPath(true), GAPS_OFF = gapPath(false);
    var gapsEl = h('path', { d: GAPS_OFF, fill: 'none', stroke: '#22303a', strokeWidth: 5 });
    var bladeScroll = h('g', null, gapsEl);
    var bladeStrips = h('g', { fill: BLADE_OFF }, ROWS.map(function (r) { return h('rect', { x: r[0] - HALF_W, y: cy - r[1], width: 2 * HALF_W, height: 2 * r[1] }); }));
    var bladeEdges = h('g', { fill: 'none', stroke: EDGE, strokeWidth: 1.6 }, ROWS.map(function (r) { return h('rect', { x: r[0] - HALF_W, y: cy - r[1], width: 2 * HALF_W, height: 2 * r[1], rx: 1 }); }));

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
    /* THE NEW BOARD'S TURBINE (cfg.neck; owner, 2026-12-27: "The steam connection into the turbine looks messed up."). The high-pressure casing is a barrel, high enough at its
     * inlet end for the steam pipe to meet its face, through the one nozzle every welded joint here has (board_h.js neck). Behind it a chest leads the steam down to the
     * first blades: it has the pipe's own colour, and the pipe's own wisps run on into it. The crossover is welded in at both ends and opens into the casings, without a collar. */
    var XOUT = 'M418,93 V68 Q418,53 433,53 H505 Q520,53 520,68 V78', XIN = 'M418,110 V68 Q418,53 433,53 H505 Q520,53 520,68 V88', NEW = !!cfg.neck, BARREL = 'M343,91 H433 Q438,91 438,96 V204 Q438,209 433,209 H343 Q338,209 338,204 V96 Q338,91 343,91 Z', inlet = null;
    if (NEW) {
      HP = 'M346,106.5 H350 C364,106.5 366,121.5 380,121.2 L411.5,114.8 L424.5,112 H428 V188 L350,173 Q346,172 346,168 Z';
      XO = 'M418,112 V68 Q418,53 433,53 H505 Q520,53 520,68 V98'; NECK = 'M513.5,74 V106 Q513.5,116 508,123 H532 Q526.5,116 526.5,106 V74 Z';
      inlet = (function () {
        var u = Math.max(457 / (+cfg.width || 214.5), 256 / (+cfg.height || 117)), K = env.StdPipe.createKit(h), S = env.StdPipe, art = RD.BoardH.neck(h, { x: 314, y: 115, dir: 'left', d: 8 * u, u: u, fill: '#4a5e6c', flare: 5, reach: 34, skin: function () { return 24; }, inner: function () { return 32; } });
        var bore = R(art.box.x, 106.5, 348 - art.box.x, 17, INNER), cut = h('path', { d: 'M313,106.5 H350 C364,106.5 366,121.5 380,121.2 V178 H346 V123.5 H313 Z' }), g = h('g', { transform: 'scale(' + u.toFixed(4) + ')' }), run = null, join = null, state = null, stops = [0, 1].map(function (o) { return h('stop', { offset: o, stopColor: INNER, stopOpacity: 1 - o }); });
        var chest = h('path', { d: 'M345,106.5 H350 C364,106.5 366,121.5 380,121.2 V178.6 L350,173 Q346,172 346,168 V123.5 H345 Z', fill: 'url(#' + gid + 'Chest)' });
        function paint() {
          if (!state || !run) return; bore.setAttribute('fill', state.bore); stops.forEach(function (q) { q.setAttribute('stop-color', state.bore); }); chest.style.display = state.phase === 'empty' ? 'none' : ''; S.follow(run, state);
        }
        function seat() { if (join && run) S.seat(run, [[313, 115], [346, 115], [354, 118], [360, 127], [363, 142], [363, 172]].map(function (q) { return [q[0] / u, q[1] / u]; }), join, -1); }
        run = K.flowLine({ x1: 313 / u, y1: 115 / u, x2: 346 / u, y2: 115 / u, d: 8, fluid: { bore: '#000000', flow: '#000000' } }); g.appendChild(run); S.dress(run, { phase: 'water', temp: 20, v: 0, moving: false, noDash: true });
        return { defs: [h('clipPath', { id: gid + 'InClip' }, cut), h('linearGradient', { id: gid + 'Chest', gradientUnits: 'userSpaceOnUse', x1: 348, y1: 0, x2: 384, y2: 0 }, stops)], wall: art.steel,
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
      h('path', { d: HP, fill: STEAM_IN, opacity: 0.6 }), h('path', { d: LP, fill: STEAM_LP, opacity: 0.3 }));
    var steamNoz = h('g', { style: { display: 'none' } }, NEW ? null : P(NOZ, STEAM_IN), P(NECK, STEAM_LP));

    // Ports carry data-active driven from flowFrac in update() — a port with NO data-active
    // reads as always-flowing to updatePipeFlowStates, which kept the inlet stub and the
    // exhaust-to-condenser pipe animating on a steamless plant (#236).
    var portSteamIn = h('circle', { cx: 314, cy: 115, r: 0.75, fill: 'none', 'data-port': 'steam-in', 'data-fluid': 'steam', 'data-dir': 'left', 'data-size': 'medium', 'data-out': '0', 'data-active': '1' });
    var portExhaust = h('circle', { cx: 560, cy: 225, r: 0.75, fill: 'none', 'data-port': 'exhaust-out', 'data-fluid': 'wetSteam', 'data-dir': 'down', 'data-size': 'medium', 'data-out': '1', 'data-active': '1' });

    var C = [
      h('defs', null, NEW ? cyl('Hp', 91, 209) : cyl('Hp', 98, 202), cyl('Lp', 62, 224), cyl('Gen', 88, 212), cyl('Shaft', 142, 158),
        h('linearGradient', { id: gid + 'Rotor', x1: 0, y1: 0, x2: 0, y2: 1 },   // the rotor's round edges, laid over the moving bars
          h('stop', { offset: '0', stopColor: EDGE, stopOpacity: 0.8 }), h('stop', { offset: '.4', stopColor: EDGE, stopOpacity: 0 }), h('stop', { offset: '1', stopColor: EDGE, stopOpacity: 0.8 })),
        h('clipPath', { id: gid + 'BladeClip' }, ROWS.map(function (r) { return h('rect', { x: r[0] - HALF_W, y: cy - r[1], width: 2 * HALF_W, height: 2 * r[1] }); })),
        h('clipPath', { id: gid + 'GenClip' }, h('rect', { x: 628, y: 135, width: 128, height: 30, rx: 3 }))),
      // foundation
      NEW ? [R(358, 226, 86, 8, '#24323c', 1.4), R(596, 226, 182, 8, '#24323c', 1.4)] : R(338, 226, 440, 8, '#24323c', 1.4),   // the base ends at the casing: the exhaust goes down between its two halves
      R(NEW ? 362 : 352, 204, 16, 24, LEG, 1.2), R(424, 196, 16, 32, LEG, 1.2), R(630, 206, 20, 22, LEG, 1.2), R(736, 206, 20, 22, LEG, 1.2),
      // crossover pipe
      NEW ? null : [pipe(EDGE, 25), pipe('#566975', 21.5), pipe(INNER, 13), steamXo],
      // high-pressure cylinder, with the steam inlet
      NEW ? P(BARREL, ref('Hp'), 1.8, CUTHI) : P('M340,118 L430,100 Q438,100 438,108 L438,192 Q438,200 430,200 L340,182 Q334,180 334,174 L334,126 Q334,120 340,118 Z', ref('Hp'), 1.8, CUTHI),
      P(HP, INNER, 1.6),
      // low-pressure cylinder and its inner casing
      NEW ? [h('defs', null, h('linearGradient', { id: gid + 'Wall', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 76, x2: 0, y2: 205 }, [['0', '#2c3b46'], ['.12', '#5d7180'], ['.3', '#6c8290'], ['.6', '#556977'], ['1', '#4a5e6c']].map(function (q) { return h('stop', { offset: q[0], stopColor: q[1] }); })),
          h('linearGradient', { id: gid + 'Out', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 96, x2: 0, y2: 206 }, h('stop', { offset: 0, stopColor: STEAM_LP, stopOpacity: 0 }), h('stop', { offset: 0.55, stopColor: STEAM_LP, stopOpacity: 0.35 }), h('stop', { offset: 1, stopColor: STEAM_LP, stopOpacity: 1 }))),
        P('M450,226 L450,118 Q450,76 494,76 L546,76 Q590,76 590,118 L590,226 Z', ref('Wall'), 0), h('path', { d: 'M450,226 L450,118 Q450,76 494,76 L546,76 Q590,76 590,118 L590,226', fill: 'none', stroke: CUTHI, strokeWidth: 1.8 }),
        P('M460,226 L460,120 Q460,87 494,87 L546,87 Q580,87 580,120 L580,226 Z', INNER, 0), steamIn, P('M460,226 L460,120 Q460,87 494,87 L546,87 Q580,87 580,120 L580,226 Z', ref('Out'), 0),   // the condenser's own steam reaches up to the last blades, turning or not
        h('path', { d: 'M460,226 L460,120 Q460,87 494,87 L546,87 Q580,87 580,120 L580,226', fill: 'none', stroke: EDGE, strokeWidth: 1.8 })]
        : [P('M450,226 L450,118 Q450,76 494,76 L546,76 Q590,76 590,118 L590,226 Z', ref('Lp'), 1.8, CUTHI), P(LP, INNER, 1.6), steamIn],
      P('M518,120 L468,100 L468,200 L520,180 L572,200 L572,100 Z', '#1a262f', 1.6, CUTHI),
      NEW ? [h('defs', null, inlet.defs), inlet.wall, inlet.water,
        xo('#4a5e6c', 25, XOUT), xo(CUTHI, 25.2, XOUT), xo('#566975', 21.8, XOUT), weld(418, 92, 7, 12), weld(520, 77, 7, 12), xo(EDGE, 15, XIN), xo(INNER, 13), steamXo] : null,
      NEW ? null : [R(315.5, 103, 24.5, 24, '#4a5e6c', 0), P('M315.5,103 H340', 'none', 1.8, CUTHI), P(NOZ, INNER, 1.2)],   // the inlet: the steam pipe's own wall and bore, straight on from its flange
      P(NECK, INNER, NEW ? 0 : 1.2), steamNoz, NEW ? P('M513.5,88 V106 Q513.5,116 508,123 M526.5,88 V106 Q526.5,116 532,123', 'none', 1.2) : null,
      NEW ? null : R(338, 99, 9, 32, STEEL, 1.2, 1),
      // shaft, blade rows
      R(328, 143, 296, 14, ref('Shaft'), 1.4), R(440, 138, 9, 24, STEEL, 1.2, 1), R(594, 136, 12, 28, STEEL, 1.2, 1),
      bladeStrips, h('g', { clipPath: ref('BladeClip') }, bladeScroll), bladeEdges,
      // exhaust, down to the condenser: a pipe's flange, or nothing where the condenser's neck takes the whole of the casing's underside (comp_condenser.js)
      cfg.neck ? null : R(541, 214, 38, 12, '#6c8292', 1.4, 1.5), portSteamIn, portExhaust,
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
    var lastDur = null, lastOpen = null, lastSpin = null, lastOp = null;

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
        [steamXo, steamIn, steamNoz].forEach(function (g) { g.style.display = open ? '' : 'none'; });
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
      var op = (0.35 + frac * 0.65).toFixed(2);
      if (op !== lastOp) { lastOp = op; steamXo.setAttribute('opacity', op); steamIn.setAttribute('opacity', op); steamNoz.setAttribute('opacity', op); }
    }

    return NEW ? { el: root, update: update, joinPipe: inlet.joinPipe, paintLeg: inlet.paintLeg, legEls: inlet.legEls } : { el: root, update: update };
  }
})();
