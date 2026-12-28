/* comp_pump.js — centrifugal pump, cover off: a volute casing, the fluid it moves, a six-vane impeller.
 *
 * THE OUTLET LEAVES ALONG THE EDGE OF THE CASING (owner, 2026-12-22: "adjust them so that the outlet comes
 * out tangently from the casing of the pump like they do in a real centrifugal pump"). The casing is a spiral
 * that widens round the wheel in the direction it turns and runs straight out into the discharge flange; the
 * suction pipe goes in under the wheel to the eye. The wheel turns clockwise with backward-curved vanes, so an
 * outlet up leaves from the LEFT edge, right from the TOP, down from the RIGHT, left from the BOTTOM. A pump
 * whose suction pipe comes in on that edge is a mirror image (casing, vanes and spin together), and so is one
 * with cfg.mirror true.
 *
 * Drawn in canvas px round the shaft, which is the centre of the tile: GEOM gives each pipe size its casing.
 * The suction port is on the shaft's own line, the discharge port `e` px to one side of it, both whole px from
 * the shaft, so a tile whose centre is on a whole px puts both flanges exactly on their pipes.
 *
 * THE NECKS SHOW THE PIPE'S FLUID (owner, 2026-12-22: "Also show the flow inside the flanges of the pump as
 * well"): the board hands each neck its pipe (joinPipe, once per layout) and that pipe's colour and motion
 * (paintLeg, when they change), as it does the tees (comp_tee.js), so a dash crosses the flange unbroken.
 *
 * STEAM IN THE CASING (owner, 2026-12-22: "Those pictures still show water in the pumps when the line is full of steam."): with
 * flow, the outlet pipe's own bubbles and slugs run round the volute and out; as the flow dies they settle into steam over water
 * with a level surface, at the height where the steam's share of the casing is the pipe's (RD.BoardH.hollow).
 *
 * update({ running, speed, temp, contents, cavitating, shake, bubbles }) — running + speed (0..1) drive the impeller spin (2.8 s slow -> 0.35 s
 * fast, stopped below 2%; a stopped wheel is dark steel, a turning one bright, so the two differ in a still
 * picture); temp (deg C) drives the fluid colour via StdPipe.phaseTempColor. Suction/discharge angles are
 * fixed from cfg. The control box (cfg.showControls) renders an ON/OFF toggle or a speed slider per
 * cfg.control; interactions only emit env.onControl('toggle'|'speed', v), and rendered state comes from
 * update(). Every pump on the boards has its own buttons elsewhere, so the box is not drawn there.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Pump'] = { build: build };

  var DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var EDGE = '#0a1218', VANE_ON = '#b9c8d1', VANE_OFF = '#4a5e6c', HUB_ON = '#7d92a0', HUB_OFF = '#33444f';
  var MONO = "'IBM Plex Mono',monospace";

  function ensureStyles() {
    if (document.getElementById('bd-pump-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-pump-styles';
    /* CAVITATION (owner 2026-11-13). CSS-driven, so it runs on the compositor clock and does not depend on sim speed.
     * The shake is a transform on a trembling ring over the pump body only: nozzles, flanges, ports and the control box
     * stay put, so no pipe or neighbouring tile moves. The arcs are static marks under reduced motion. */
    s.textContent = '@keyframes rcpSpin{to{transform:rotate(360deg)}}' +
      '@keyframes rcpShake{0%{transform:translate(0,0)}20%{transform:translate(-1.6px,.9px)}40%{transform:translate(1.4px,-1px)}' +
      '60%{transform:translate(-1px,-1.2px)}80%{transform:translate(1.5px,1px)}100%{transform:translate(0,0)}}' +
      '@keyframes rcpArcPulse{0%,100%{opacity:.45}50%{opacity:1}}' +
      '.rcp-cav .rcp-body{animation:rcpShake .11s linear infinite}' +
      '.rcp-cav .rcp-cav-arcs{animation:rcpArcPulse .5s ease-in-out infinite}' +
      // three severities (owner 2026-12-11): one pair of marks and a slow tremble, two pairs, three pairs and a fast one
      '.rcp-cav.lv1 .l2,.rcp-cav.lv1 .l3,.rcp-cav.lv2 .l3{display:none}.rcp-cav.lv1 .rcp-body{animation-duration:.2s}.rcp-cav.lv3 .rcp-body{animation-duration:.07s}' +
      /* CAVITATION BUBBLES (owner, 2026-12-22: "Let's add cavitation bubbles in the pumps."): steam flashes at the eye, is thrown out
       * between the vanes and collapses where the pressure comes back, at the rim. Three rings of six, a third of a cycle apart. */
      '@keyframes pumpCav{0%{transform:rotate(14deg) scale(.42);opacity:0}18%{opacity:1}72%{opacity:1}100%{transform:rotate(-14deg) scale(1.02);opacity:0}}' +
      '.pump-cav{transform-origin:0 0;animation:pumpCav .9s linear infinite}.pump-cav.r2{animation-delay:-.3s}.pump-cav.r3{animation-delay:-.6s}' +
      '@media (prefers-reduced-motion: reduce){.pump-cav{animation:none!important;transform:rotate(6deg) scale(.62)}.pump-cav.r2{transform:rotate(-2deg) scale(.8)}.pump-cav.r3{transform:rotate(-12deg) scale(.98)}.rcp-cav .rcp-body,.rcp-cav .rcp-cav-arcs{animation:none!important}.rcp-cav .rcp-cav-arcs{opacity:1}}';
    (document.head || document.documentElement).appendChild(s);
  }

  /* canvas px per pipe size. d bore; e shaft to the outlet's centre line; tip wheel radius; r0 the casing's
   * inside radius at the tongue; rm the same at the throat, where the outlet starts; w wall; out / inn shaft to the flange faces */
  var GEOM = {
    small:  { d: 4,  e: 12, tip: 10.3, r0: 11.3, rm: 14.5, w: 2.6, out: 20, inn: 22, bolt: 0.95 },
    medium: { d: 8,  e: 18, tip: 15.8, r0: 17,   rm: 22.5, w: 3.6, out: 30, inn: 30, bolt: 1.5 },
    compact: { d: 8, e: 15, tip: 13.4, r0: 14.5, rm: 19,   w: 3.1, out: 26, inn: 26, bolt: 1.3 },   // the medium pump at 85 % on the same pipe: the feed train of the 1.13 board (owner, 2026-12-28)
    large:  { d: 12, e: 15, tip: 17,   r0: 18.2, rm: 22.5, w: 4.2, out: 40, inn: 35, bolt: 1.8 }
  };
  var TIP = 33.84;   // the wheel's radius in its own drawing units

  function angleToDir(a) {
    a = ((a % 360) + 360) % 360;
    return (a < 45 || a >= 315) ? 'right' : a < 135 ? 'down' : a < 225 ? 'left' : 'up';
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h, K = env.StdPipe.createKit(h);
    var fluid = cfg.fluid || 'coldLeg';
    var portSize = (cfg.psize && cfg.psize !== 'auto') ? cfg.psize
      : ((fluid === 'coldLeg' || fluid === 'hotLeg') ? 'large' : 'medium');
    var G = GEOM[cfg.casing] || GEOM[portSize] || GEOM.medium;
    var suctionAngle = cfg.suctionAngle == null ? 180 : cfg.suctionAngle;
    var dischargeAngle = cfg.dischargeAngle == null ? 270 : cfg.dischargeAngle;
    var outDir = angleToDir(dischargeAngle), inDir = angleToDir(suctionAngle);
    var EDGE_OF = { up: 'left', right: 'up', down: 'right', left: 'down' };   // the edge a clockwise wheel throws that outlet from
    var mirror = cfg.mirror != null ? !!cfg.mirror : EDGE_OF[outDir] === inDir;
    var showControls = !!cfg.showControls;
    var ctrlMode = cfg.control || 'slider';
    var pumpName = (cfg.name && String(cfg.name).trim()) ? String(cfg.name).trim() : 'RCP SPEED';
    var W = cfg.width || 112, H = cfg.height || 86;

    // The casing is worked out for a clockwise wheel with its outlet up (so on the left edge), then mirrored and turned.
    var TURN = { up: [1, 0], right: [0, 1], down: [-1, 0], left: [0, -1] }[outDir];
    function at(x, y) {
      if (mirror) x = -x;
      return [x * TURN[0] - y * TURN[1], x * TURN[1] + y * TURN[0]];
    }
    function pathOf(pts) { return 'M' + pts.map(function (p) { var q = at(p[0], p[1]); return q[0].toFixed(2) + ',' + q[1].toFixed(2); }).join(' L'); }
    var welded = portSize === 'large';   // the coolant pump: "The casing is a 304 stainless steel casting whose nozzles are welded to the RCS piping" (WTSM 3.2, ML11223A213); the others are bolted (pwr_board.js bolted)
    var xi = G.e - G.d / 2, xo = G.e + G.d / 2;                     // the outlet's two walls
    var A0 = 180 + Math.acos(xi / G.r0) * 180 / Math.PI;            // the tongue: where the inner wall meets the casing
    function rad(a) { return G.r0 + (G.rm - G.r0) * Math.max(0, (a - A0) / (540 - A0)); }   // widens with the rotation, tongue to throat
    // the outline `w` outside the fluid (w 0: the fluid itself), from the outlet's outer wall round to its inner one
    function shellPts(w, reach) {
      var pts = [[-(w ? G.rm + w : xo), -reach]], a, t;
      // welded: the casing's thick wall comes down to the pipe's own on the way out, on both sides
      function thin(from, to, out) { for (t = out ? 0 : 10; out ? t <= 10 : t >= 0; t += out ? 1 : -1) { var q = t / 10; pts.push([from + (to - from) * q * q * (3 - 2 * q), -reach + (reach - G.r0 * 0.55) * q]); } }
      if (w && welded) { pts = []; thin(-(xo + 0.2 * G.d), -(G.rm + w), true); }
      if (!w) pts.push([-xo, -G.out * 0.72]);
      for (a = 540; a > A0; a -= 5) {
        var r = rad(a) + w, t = a * Math.PI / 180, x = r * Math.cos(t), y = r * Math.sin(t);
        if (a < 360 && x < -xi + w && y < 0) break;             // met the outlet's inner wall
        pts.push([x, y]);
      }
      pts.push([-xi + w, -Math.sqrt(Math.max(0, Math.pow(G.r0 + w, 2) - Math.pow(xi - w, 2)))]);
      if (w && welded) { var y0 = pts[pts.length - 1][1]; for (t = 8; t >= 0; t--) { var q = t / 8; pts.push([-xi + 0.2 * G.d + (w - 0.2 * G.d) * q * q * (3 - 2 * q), -reach + (reach + y0) * q]); } }
      else pts.push([-xi + w, -reach]);
      return pts;
    }
    function shell(w, reach) {
      return pathOf(shellPts(w, reach)) + (w && !welded ? ' Z' : '');   // the fluid's outline is left open at the flange: no line across the flow
    }

    function fluidColor(tempC, contents) {
      if (tempC == null) return (K.FLUIDS && K.FLUIDS[fluid] || { bore: '#5aa0e6' }).bore;
      return env.StdPipe.phaseTempColor(contents === 'steam' ? 'steam' : 'water', tempC).bore;   // the pipes' own colour, steam included (owner 2026-11-13)
    }
    var c0 = fluidColor(null);

    var gid = env.uid('rcp');   // per-instance def ids (url(#id) resolves document-wide)
    var PORT = {   // each neck: p the flange face, q its far end, c its inner end, all from the shaft
      suction: neck('suction', inDir, G.inn, function (r) { var v = DIRV[inDir]; return [v[0] * r, v[1] * r]; }, 0),
      discharge: neck('discharge', outDir, G.out, function (r) { return at(-G.e, -r); }, 1)
    };
    /* A neck runs through its own flange (OVER px past the face), so the fluid shows inside it. It is coloured from the
     * pump's fluid at the casing to its pipe's at the flange: the charging pump's two pipes are not the same temperature. */
    function neck(id, dir, reach, on, out) {
      var OVER = Math.max(3.5, G.d * 0.32) / 2 + 0.6;
      var N = { id: id, p: on(reach), q: on(reach + OVER), c: on(out ? 1 : 0), over: OVER, len: reach + OVER - (out ? 1 : 0), grad: gid + (out ? 'Out' : 'In') };
      var g0 = on(out ? 6 : G.r0), g1 = on(reach - 3);
      N.stop0 = h('stop', { offset: 0, stopColor: c0 });
      N.stop1 = h('stop', { offset: 1, stopColor: c0 });
      N.def = h('linearGradient', { id: N.grad, gradientUnits: 'userSpaceOnUse', x1: g0[0], y1: g0[1], x2: g1[0], y2: g1[1] }, [N.stop0, N.stop1]);
      N.pipe = K.pipe({ x1: N.c[0], y1: N.c[1], x2: N.q[0], y2: N.q[1], d: G.d, fluid: { bore: 'url(#' + N.grad + ')', flow: '#000000' }, dir: out ? 1 : -1,
        phaseX: (cfg.left || 0) + W / 2, phaseY: (cfg.top || 0) + H / 2 });
      N.wall = N.pipe.childNodes[0]; N.bore = N.pipe.childNodes[1]; N.flow = N.pipe.childNodes[2];
      N.flow.setAttribute('data-neck', id);
      N.flange = K.flange({ x: N.p[0], y: N.p[1], angle: DIRV[dir][0] ? 0 : 90, d: G.d });
      // data-active follows the running state, so the pipes stop with the pump
      N.port = h('circle', { cx: N.p[0].toFixed(2), cy: N.p[1].toFixed(2), r: 0.75, fill: 'none', 'data-port': id, 'data-fluid': fluid, 'data-dir': dir,
        'data-size': portSize, 'data-out': out ? '1' : '0', 'data-active': '1' });
      N.join = null; N.state = null; N.key = null;
      return N;
    }

    var bolts = [];
    for (var i = 0; i < 8; i++) {
      var ba = i * 45 + 22.5 + 180;            // round the casing, none on the outlet's root
      if (ba < 180 + 60) ba += 360;
      if (ba > 540 - 10) continue;
      var bt = ba * Math.PI / 180, br = rad(ba) + G.w / 2, bp = at(br * Math.cos(bt), br * Math.sin(bt)), sv = DIRV[inDir];
      if (br * Math.sin(bt) < 0 && br * Math.cos(bt) < -xi + G.w + G.bolt) continue;   // half under the outlet's inner wall
      if (bp[0] * sv[0] + bp[1] * sv[1] > 0 && Math.abs(bp[0] * sv[1] - bp[1] * sv[0]) < G.d / 2 + G.bolt + 2) continue;   // under the suction pipe
      bolts.push(h('circle', { cx: bp[0].toFixed(2), cy: bp[1].toFixed(2), r: G.bolt, fill: '#a7b8c3', stroke: EDGE, strokeWidth: 0.5 }));
    }

    // Backward-curved vanes: the wheel turns clockwise (rcpSpin), so every tip trails its root. A mirror pump mirrors all of it.
    var k = G.tip / TIP, vanes = [];
    for (i = 0; i < 6; i++) {
      vanes.push(h('path', { key: 'vane' + i, d: 'M0,-12.3 C-11.2,-19 -19,-24.6 -21.3,-26.3 C-14.6,-29.1 -4.5,-26.9 2.2,-13.4 Z', stroke: EDGE, strokeWidth: 1.8, strokeLinejoin: 'round', transform: 'rotate(' + (i * 60) + ')' }));
    }
    var vaneG = h('g', { key: 'vanes', fill: VANE_OFF }, vanes);
    var hub = h('circle', { key: 'hub', cx: 0, cy: 0, r: 11, fill: HUB_OFF, stroke: EDGE, strokeWidth: 1.6 });
    var nut = h('path', { key: 'nut', d: 'M0,-6 L5.2,-3 L5.2,3 L0,6 L-5.2,3 L-5.2,-3 Z', fill: '#c4d3dc', stroke: EDGE, strokeWidth: 1.1 });
    /* the bubbles ride in the wheel's own group, so they turn with it; six of each, like the vanes, so the wheel's capped step stays unseen */
    var cavRings = [[50, 29, 5.2], [46, 30, 4.2], [53, 28.5, 4.8]]   /* angle in the gap (the turn in pumpCav follows its curve), reach, size */.map(function (b, n) {
      var kids = [];
      for (var j = 0; j < 6; j++) { var t = (b[0] + j * 60) * Math.PI / 180; kids.push(h('circle', { cx: (b[1] * Math.cos(t)).toFixed(2), cy: (b[1] * Math.sin(t)).toFixed(2), r: b[2] })); }
      return h('g', { 'class': 'pump-cav r' + (n + 1), 'data-pump-cav': String(n + 1), style: { display: 'none' } }, kids);
    });
    var cavG = h('g', { fill: env.StdPipe.BUBBLE || '#e8eaeb', stroke: EDGE, strokeWidth: 0.6 }, cavRings);
    var impellerG = h('g', { key: 'impeller', style: { transformBox: 'fill-box', transformOrigin: 'center' } }, [vaneG, cavG, hub, nut]);
    var wheelG = h('g', { 'data-role': 'pump-wheel', transform: 'scale(' + (mirror ? -k : k).toFixed(4) + ' ' + k.toFixed(4) + ')' }, impellerG);

    // the suction's joint, on the casing's curve; the light on the casing's edge fades out along the outlet, where the pipe has its own
    var root0 = welded ? RD.BoardH.neck(h, { x: SU0().p[0], y: SU0().p[1], dir: inDir, d: G.d, u: 1, fill: '#4a5e6c', flare: 6, skin: function (n) { return G.inn - outerAt(DIRV[inDir], n * (DIRV[inDir][0] ? DIRV[inDir][0] : -DIRV[inDir][1])); }, inner: function () { return 1; } }) : null;
    function SU0() { return PORT.suction; }
    var e0 = at(-G.e, -G.out), e1 = at(-G.e, -G.r0 * 0.6), edgeId = gid + 'Edge', edgeDef = h('linearGradient', { id: edgeId, gradientUnits: 'userSpaceOnUse', x1: e0[0], y1: e0[1], x2: e1[0], y2: e1[1] }, [h('stop', { offset: 0, stopColor: '#8ea4b3', stopOpacity: 0 }), h('stop', { offset: 1, stopColor: '#8ea4b3' })]);
    var casing = h('path', { 'data-role': 'pump-casing', d: shell(G.w, G.out + (welded ? 1 : 0)), fill: '#4a5e6c', stroke: welded ? 'url(#' + edgeId + ')' : '#8ea4b3', strokeWidth: 1, strokeLinejoin: 'round' });
    var volute = h('path', { 'data-role': 'pump-fluid', d: shell(0, G.out + PORT.discharge.over), fill: 'url(#' + PORT.discharge.grad + ')', stroke: EDGE, strokeWidth: 1, strokeLinejoin: 'round' });

    /* The shake is carried by a SHAKING RING (the casing's outline and the fluid's) laid over the still body, not by wrapping
     * the body itself: the board's focus outline clones component art and DROPS every element with a running CSS animation, so
     * an animated body would vanish from the silhouette outline while cavitating. The still body underneath keeps it whole. */
    var bodyG = h('g', { key: 'rcpBody', 'class': 'rcp-body', 'data-rcp-cav-ring': '1', style: { display: 'none' } }, [
      h('path', { d: shell(G.w, G.out - 5).replace(' Z', ''), fill: 'none', stroke: '#f0a53b', strokeWidth: 1.4, opacity: 0.8 }),
      h('path', { d: shell(0, G.out - 5), fill: 'none', stroke: '#f0a53b', strokeWidth: 0.8, opacity: 0.55 })]);
    // arcs = the cartoon vibration marks, on the two sides no pipe leaves from (hidden until cavitating)
    function arc(n, a, half, key) {
      var r = rad(a) + G.w + 4.5 + 5 * (n - 1), pts = [], x;
      for (x = a - half; x <= a + half; x += 4) pts.push(at(r * Math.cos(x * Math.PI / 180), r * Math.sin(x * Math.PI / 180)));
      return h('path', { key: key, 'class': n > 1 ? 'l' + n : undefined, d: 'M' + pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' L'), fill: 'none', stroke: '#f0a53b', strokeWidth: 1.8, strokeLinecap: 'round' });
    }
    var arcsG = h('g', { key: 'rcpCavArcs', 'class': 'rcp-cav-arcs', 'data-rcp-cav-arcs': '1', style: { display: 'none' } }, [
      arc(1, 495, 24, 'a1'), arc(2, 495, 20, 'a2'), arc(3, 495, 16, 'a3'), arc(1, 290, 20, 'b1'), arc(2, 290, 16, 'b2'), arc(3, 290, 12, 'b3')]);

    // ---- control box (rendered state comes only from update() props) ----
    var tglRect = null, tglText = null, sliderInput = null, valText = null;
    var ctrl = [], cx = 0, cy = 0, R = 50;
    if (showControls) {
      ctrl.push(h('rect', { key: 'boxBg', x: cx - 52, y: cy + R - 4, width: 104, height: 58, rx: 7, fill: '#0e1620', stroke: '#25333e', strokeWidth: 1.4 }));
      ctrl.push(h('text', { key: 'boxLbl', x: cx, y: cy + R + 14, textAnchor: 'middle', fill: '#9fb3c4', fontSize: ctrlMode === 'toggle' ? 16 : 12, fontWeight: 600, fontFamily: MONO, letterSpacing: '0.1em' }, pumpName));
      if (ctrlMode === 'toggle') {
        var tbw = 88, tbh = 30, tbx = cx - tbw / 2, tby = cy + R + 19;
        tglRect = h('rect', { key: 'tglBtn', x: tbx, y: tby, width: tbw, height: tbh, rx: 6, fill: '#101a24', stroke: '#26333e', strokeWidth: 1, style: { cursor: 'pointer', pointerEvents: 'auto' },
          onClick: function () { env.onControl('toggle', !lastOn); } });
        tglText = h('text', { key: 'tglTxt', x: cx, y: tby + tbh / 2 + 6, textAnchor: 'middle', fill: '#647c8d', fontSize: 18, fontWeight: 600, fontFamily: MONO, letterSpacing: '0.1em', style: { pointerEvents: 'none' } }, 'OFF');
        ctrl.push(tglRect, tglText);
      } else {
        sliderInput = h('input', { type: 'range', min: 0, max: 100, step: 1, value: 0,
          onInput: function (e) { env.onControl('speed', +e.target.value); },
          style: { width: '100%', height: '22px', margin: 0, accentColor: '#4fe3ff', cursor: 'pointer', pointerEvents: 'auto' } });
        ctrl.push(h('foreignObject', { key: 'boxSlider', x: cx - 40, y: cy + R + 22, width: 80, height: 22 }, sliderInput));
        valText = h('text', { key: 'boxVal', x: cx, y: cy + R + 52, textAnchor: 'middle', fill: '#4fe3ff', fontSize: 14, fontWeight: 600, fontFamily: MONO }, '0%');
        ctrl.push(valText);
      }
    }

    var ctrlG = showControls ? [h('g', { transform: 'translate(0 ' + (G.rm + G.w - 24) + ') scale(.56)' }, ctrl)] : [];
    var SU = PORT.suction, DI = PORT.discharge;
    /* the casing's own steam: a line of the outlet pipe's marks round the volute (made when there is steam to show), and the settled
     * layers. The hollow stops at the tongue, where the outlet has both its walls and its neck takes over. */
    var TONGUE = Math.sqrt(G.r0 * G.r0 - xi * xi), RING_D = G.r0 - 1.5, ring = null, ringG = h('g', { 'data-role': 'pump-mixture', 'data-no-outline': '1' });
    var hol = RD.BoardH.hollow(h, env.StdPipe, shellPts(0, TONGUE + 1).map(function (p) { return at(p[0], Math.max(p[1], -TONGUE - 1)); }),
      DIRV[outDir][0] ? { x: DIRV[outDir][0] * (TONGUE + 1), dir: DIRV[outDir][0], run: 7, y: at(-G.e, 0)[1], d: G.d } : null);
    function seatRing() { if (ring && DI.join) env.StdPipe.seat(ring, ring.__in, DI.join, G.out); }
    function paintCasing(s) {
      hol.paint(s.temp == null ? 20 : s.temp, s.v || 0, s.strat || 0);
      if (!ring) {
        if (!(s.v > 0)) return;
        var pts = [], a;   // from the outlet back round to the tongue: the way seat() wants it
        for (a = 540; a >= A0 + 20; a -= 10) { var r = rad(a) - RING_D / 2 - 0.4, t = a * Math.PI / 180; pts.push(at(r * Math.cos(t), r * Math.sin(t))); }
        ring = K.flowLine({ points: pts.slice().reverse(), d: RING_D, fluid: { bore: '#000000', flow: '#000000' } });
        ring.__in = pts; ringG.appendChild(ring); seatRing();
      }
      env.StdPipe.follow(ring, Object.assign({}, s, { strat: 0 }), true);
    }
    /* THE SUCTION OPENS THROUGH THE RIM (owner, 2026-12-26: "The condensate and feed pumps are a bit funky"): its water runs into the casing's own, one
     * body, and under the wheel to the eye. The two dark lines are the edges of the opening in the steel; none is drawn inside the casing. */
    var mouth = h('path', { 'data-role': 'pump-suction', d: [-1, 1].map(function (k) {
      var u = DIRV[inDir], o = k * (G.d / 2 + (welded ? 0.25 : 0.5)), from = innerAt(u, o), to = G.inn + (welded ? 1 : -2);
      function q(r) { return (u[0] * r - u[1] * o).toFixed(2) + ',' + (u[1] * r + u[0] * o).toFixed(2); }
      return 'M' + q(from) + ' L' + q(to);
    }).join(' '), stroke: EDGE, strokeWidth: welded ? 0.5 : 1, fill: 'none' });
    // how far out along `u`, `o` px beside the shaft's line, the casing's water ends
    function outerAt(u, o) {   // the casing's own outline, seen from the shaft along `u`, `o` to the side
      var best = 0, p = shellPts(G.w, 0).map(function (q) { q = at(q[0], q[1]); return [q[0] * u[0] + q[1] * u[1], -q[0] * u[1] + q[1] * u[0] - o]; }), i;
      for (i = 1; i < p.length; i++) if (p[i][1] * p[i - 1][1] <= 0 && p[i][0] > 0 && p[i][1] !== p[i - 1][1]) best = Math.max(best, p[i][0] + (p[i - 1][0] - p[i][0]) * p[i][1] / (p[i][1] - p[i - 1][1]));
      return best || G.r0 + G.w;
    }
    function innerAt(u, o) {
      var best = G.r0, p = shellPts(0, 0).map(function (q) { return at(q[0], q[1]); }), near = 1e9;
      p.forEach(function (q) { var r = q[0] * u[0] + q[1] * u[1], d = Math.abs(-q[0] * u[1] + q[1] * u[0] - o); if (r > 0 && d < near) { near = d; best = r; } });
      return best;
    }
    /* The pipes' light runs on through their flanges and fades out where the pipe ends and the casing begins, so that neither ends at a line. The coolant
     * pump's outlet keeps the look it was approved with. */
    function fade(g, a, b) {   // strokes that fade from a to b
      [].slice.call(g.childNodes).forEach(function (e) {
        if (!e.getAttribute('stroke')) return;
        var id = gid + 'f' + fades.length, c = e.getAttribute('stroke');
        fades.push(h('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, [h('stop', { offset: 0, stopColor: c }), h('stop', { offset: 1, stopColor: c, stopOpacity: 0 })]));
        e.setAttribute('stroke', 'url(#' + id + ')');
      });
      g.setAttribute('data-no-outline', '1'); return g;
    }
    var fades = [], su = DIRV[inDir], lightIn = fade(K.sheen([SU.q, SU.c], G.d, Math.max(1.5, G.d * 0.2)), [su[0] * (G.rm + G.w), su[1] * (G.rm + G.w)], [su[0] * (G.tip - 1), su[1] * (G.tip - 1)]), lightOut = null;
    {
      var run = [[-G.e, -G.out - DI.over], [-G.e, 0]];
      for (var ga = welded ? 0 : 530; ga > 440; ga -= 10) { var gr = rad(ga) - G.d / 2, gt = ga * Math.PI / 180; run.push([gr * Math.cos(gt), gr * Math.sin(gt)]); }
      lightOut = fade(K.sheen(run.map(function (q) { return at(q[0], q[1]); }), G.d, welded ? 0.2 * G.d : 0), at(-G.e, -G.r0 * (welded ? 1.5 : 0.8)), at(-G.e, G.r0 * (welded ? -0.15 : 0.6)));
    }
    var svg = h('svg', { viewBox: [-W / 2, -H / 2, W, H].join(' '), style: { width: '100%', height: '100%', overflow: 'visible' } },
      h('g', { key: 'rcpScene' }, [h('defs', null, [SU.def, DI.def, edgeDef].concat(fades)), SU.wall, casing, welded ? root0.steel : null, bolts, welded ? null : SU.flange, welded ? null : DI.flange, volute,
        DI.flow, ringG, hol.g, mouth, SU.bore, SU.flow, lightIn, lightOut, wheelG, bodyG, arcsG, ctrlG, SU.port, DI.port]));

    // a neck's marks cross the flange unbroken (std_pipe seat); its own end stands `over` px up the pipe
    function seat(N) { if (N.join) env.StdPipe.seat(N.flow, [N.q, N.c], N.join, -N.over); }
    function paintNeck(N, s) {
      var key = [s.bore, s.flow, s.moving, s.speed, s.rev, s.sys, s.v, s.strat, s.temp].join('|');
      if (key === N.key) return;
      N.key = key;
      N.stop1.setAttribute('stop-color', s.bore);
      env.StdPipe.follow(N.flow, s);
      if (N === DI) paintCasing(s);   // the casing holds what the outlet pipe holds
    }

    var lastOn = null;        // rendered ON state (spd > 2), toggle click emits its inverse.
                              // null (not false) so the FIRST update always writes the port
                              // data-active gates — ports are authored '1', and a pump that
                              // starts OFF must stop its pipes on render one (#236).
    var lastSpd = null;       // last applied display speed (0..100)
    var lastAnim = null;
    var lastTemp = void 0, lastContents = null, lastV = 0;
    var lastCav = null, lastBub = null;

    function update(props) {
      props = props || {};
      var running = !!props.running;
      var s01 = props.speed == null ? 1 : Math.max(0, Math.min(1, props.speed));
      var spd = running ? s01 * 100 : 0;

      if (spd !== lastSpd) {
        lastSpd = spd;
        var spinDur = spd < 2 ? 0 : Math.max(0.35, 2.8 - (spd / 100) * 2.45);
        /* one duration, and the speed as a rate on the shared clock (std_pipe tickAnimations): see `__animRate` */
        var anim = spinDur > 0 ? 'rcpSpin 1s linear infinite' : '';
        impellerG.__animRate = spinDur > 0 ? 1 / spinDur : 1;
        impellerG.__animSym = 6;   // six vanes: the art repeats every 60 deg (std_pipe tickAnimations step cap)
        if (anim !== lastAnim) { lastAnim = anim; impellerG.style.animation = anim; }
        var on = spd > 2;
        if (on !== lastOn) {
          lastOn = on;
          vaneG.setAttribute('fill', on ? VANE_ON : VANE_OFF);
          hub.setAttribute('fill', on ? HUB_ON : HUB_OFF);
          // gate the connected pipes: no pump flow → no downstream flow animation
          var act = on ? '1' : '0';
          SU.port.setAttribute('data-active', act);
          DI.port.setAttribute('data-active', act);
          if (tglRect) {
            tglRect.setAttribute('fill', on ? '#0c3a26' : '#101a24');
            tglRect.setAttribute('stroke', on ? '#43d17a' : '#26333e');
            tglRect.setAttribute('stroke-width', on ? '1.6' : '1');
            tglText.setAttribute('fill', on ? '#7cf0b4' : '#647c8d');
            tglText.textContent = on ? 'ON' : 'OFF';
          }
        }
        if (sliderInput) {
          sliderInput.value = Math.round(spd);
          valText.textContent = spd.toFixed(0) + '%';
        }
      }

      // cavitation reads only while the rotor is turning (the wiring gates it too)
      var cav = props.cavitating === true && spd > 2 ? (props.shake || 1) : 0;   // the shake level, 0 to 3
      if (cav !== lastCav) {
        lastCav = cav;
        svg.setAttribute('class', cav ? 'rcp-cav lv' + cav : '');
        arcsG.style.display = cav ? '' : 'none';
        bodyG.style.display = cav ? '' : 'none';
      }

      // how many rings of bubbles, 0 to 3: only in a turning wheel, and only in water (a pump full of steam has nothing left to boil)
      // no bubbles in a pump full of steam: they end at 90 %, where the pipe's own bubbles end (std_pipe)
      var bub = spd > 2 && props.contents !== 'steam' && !(props.v >= 0.9) ? Math.max(0, Math.min(3, props.bubbles || 0)) : 0;
      if (bub !== lastBub) {
        lastBub = bub;
        cavRings.forEach(function (g, n) { g.style.display = n < bub ? '' : 'none'; });
      }

      var temp = props.temp != null && Math.abs(props.temp - lastTemp) < 0.5 ? lastTemp : props.temp;   // not on noise
      var contents = props.contents === 'steam' ? 'steam' : 'water';
      var v = props.v > 0 ? Math.round(props.v * 100) / 100 : 0;   // steam by volume
      if (temp !== lastTemp || contents !== lastContents || v !== lastV) {
        lastTemp = temp; lastContents = contents; lastV = v;
        svg.setAttribute('data-contents', contents);
        var c = v && temp != null ? env.StdPipe.fluidAt('water', temp, v).bore : fluidColor(temp, contents);
        SU.stop0.setAttribute('stop-color', c);
        DI.stop0.setAttribute('stop-color', c);
        [SU, DI].forEach(function (N) { if (!N.join) paintNeck(N, bare(temp, contents)); });
      }
    }
    // no pipe has been joined (a bare mount): the pump's own fluid, standing still
    function bare(temp, contents) {
      var f = temp == null ? { bore: c0, flow: c0 } : env.StdPipe.phaseTempColor(contents, temp);
      return { bore: f.bore, flow: f.flow, moving: false, speed: 0, rev: false, sys: '', still: 0 };
    }

    var root = h('div', { style: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, svg);
    return { el: root, update: update,
      /* joinPipe(id, {t, drawn, len, atEnd, offset}) and paintLeg(id, {bore, flow, moving, speed, rev, sys, still}): see comp_tee.js */
      legEls: function (id) { var N = PORT[id]; return { bore: N.stop1, flow: N.flow }; },   // the colour at the flange, and the dashes
      joinPipe: function (id, j) { var N = PORT[id]; if (N) { N.join = j; N.key = null; seat(N); if (N === DI) seatRing(); } },
      paintLeg: function (id, s) { var N = PORT[id]; if (N) paintNeck(N, s); } };
  }
})();
