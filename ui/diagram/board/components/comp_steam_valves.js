/* comp_steam_valves.js: the valves of the NEW board (?board=new, desktop and phone). First the five on the steam line, below them the pressurizer's two (OLD), then the round valve the player turns (round). The first seven are cut open as in the
 * owner's drawings (Westinghouse, figures 7.1-1, 7.1-5, 7.1-6 and 7.4-4; 2026-12-28: "Do another improvement round on the valves then
 * implement as you recommend."). The classic board keeps comp_valve.js, comp_valve_horizontal.js and comp_atmospheric_dump.js.
 *
 *   governor          a round plug over a seat that widens below it. Plug and piston sit on one stem, so the oil column on top IS the opening
 *   steam dump        a plug inside a cage; one row of holes after another is uncovered as it rises
 *   isolation valve   a disc hanging on its hinge: parked under the roof when open, swung down on a slanted seat by the steam when shut
 *   atmospheric dump  an angle valve under a flat air drum
 *   safety valve      a disc held down by a big spring, which shortens when steam lifts it
 *
 * ONE FAMILY: a body is its steam space with a wall of one thickness stroked round it (wall()), so every valve has the same steel, the same
 * lines and the pipe's own bore at its ends. Blue = open. Steam runs through on the pipe's own marks (std_pipe seat / follow), and
 * none does through a shut valve. Units are px of the board: a tile of another size gets longer or shorter ends, never another bore.
 * A valve at rest writes nothing: the opening is taken in steps of 1 %. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  var BC = RD.BoardComps = RD.BoardComps || {};
  var CYAN = '#4fe3ff', EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', EMPTY = '#0b141b', STEEL = '#7d92a0', ROD = '#c4d3dc', DARK = '#263640', OFF = '#5b6e7b', T = 2.6;

  function styles() {
    if (document.getElementById('bd-steam-valves')) return;
    var s = document.createElement('style'); s.id = 'bd-steam-valves';
    s.textContent = '.vlv-hit:hover ~ .vlv-hoverring{opacity:0.75}.vlv-hit:active ~ .vlv-hoverring{opacity:1}.sv-swing{transition:transform 0.4s ease}' +
      '@keyframes svPuff{0%{transform:translate(0,0) scale(0.4);opacity:0}20%{opacity:0.7}60%{opacity:0.36}100%{transform:translate(var(--sv-dx,-12px),var(--sv-dy,0px)) scale(1.5);opacity:0}}';
    (document.head || document.documentElement).appendChild(s);
  }
  function clamp(x) { return Math.max(0, Math.min(1, +x || 0)); }
  /* the opening in steps of 1 %, held against noise; the two ends always reached */
  function step(was, f) { f = clamp(f); return was == null || Math.abs(f - was) >= 0.01 || (f !== was && (f === 0 || f === 1)) ? f : was; }

  /* a body from the lines of its steam space, `lines` drawn open so that the wall ends square on the pipes */
  function wall(h, lines, t) {
    t = t || T;
    function row(col, w) { return h('g', { fill: 'none', stroke: col, strokeWidth: w, strokeLinejoin: 'round' }, lines.map(function (d) { return h('path', { d: d }); })); }
    return h('g', { 'data-role': 'sv-body' }, row(CUTHI, 2 * t + 2), row(CUT, 2 * t), row(EDGE, 1.8));
  }
  function space(h, d, role) { return h('path', { 'data-role': role, d: d, fill: EMPTY }); }
  function part(h, d, fill, sw) { return h('path', { d: d, fill: fill, stroke: EDGE, strokeWidth: sw || 1, strokeLinejoin: 'round' }); }
  function box(h, x, y, w, hh, fill, rx, sw) { return h('rect', { x: x, y: y, width: w, height: hh, rx: rx || 0, fill: fill, stroke: EDGE, strokeWidth: sw || 0.9 }); }
  /* a cylinder seen in section: the piston rides on what fills it, blue. at(f) sets it */
  function cylinder(h, x, y, w, stroke) {
    var hh = stroke + 3, fill = h('rect', { 'data-role': 'sv-fill', x: x, y: y + hh, width: w, height: 0, fill: CYAN }), pis = h('rect', { 'data-role': 'sv-piston', x: x, y: y + stroke, width: w, height: 3, fill: ROD });
    return { el: h('g', null, h('rect', { x: x - 2.2, y: y - 2.2, width: w + 4.4, height: hh + 4.4, rx: 1.6, fill: CUT, stroke: CUTHI, strokeWidth: 1 }), h('rect', { x: x, y: y, width: w, height: hh, fill: EMPTY }), fill, pis),
      at: function (f) { var u = stroke * f; pis.setAttribute('y', (y + stroke - u).toFixed(2)); fill.setAttribute('y', (y + hh - u).toFixed(2)); fill.setAttribute('height', u.toFixed(2)); } };
  }
  /* the flat round air drum: its rim is blue while the valve is open */
  function drum(h, y, w) {
    var rim = h('rect', { 'data-role': 'sv-rim', x: -w - 1.4, y: y - 1.6, width: 2 * w + 2.8, height: 3.2, rx: 1, fill: OFF, stroke: EDGE, strokeWidth: 0.7 });
    return { el: h('g', null, h('path', { d: 'M' + -w + ',' + y + ' Q' + -0.85 * w + ',' + (y - 6.5) + ' 0,' + (y - 6.5) + ' Q' + 0.85 * w + ',' + (y - 6.5) + ' ' + w + ',' + y + ' Q' + 0.85 * w + ',' + (y + 5) + ' 0,' + (y + 5) + ' Q' + -0.85 * w + ',' + (y + 5) + ' ' + -w + ',' + y + ' Z', fill: CUT, stroke: CUTHI, strokeWidth: 1 }), rim),
      on: function (o) { rim.setAttribute('fill', o ? CYAN : OFF); } };
  }
  /* steam out of a vent: a jet, a standing cloud whose size is the opening, and puffs. `a`: the way it leaves, degrees from the level left, up is plus */
  function plume(h, x, y, a, len) {
    var id = RD.BoardH.uid('svPuff'), glow = RD.BoardH.softGlow(id, '#dfe8ee'), ca = -Math.cos(a * Math.PI / 180), sa = -Math.sin(a * Math.PI / 180), i, puffs = [], cloud = [];
    var jet = h('path', { 'data-role': 'adv-jet', d: '', fill: '#e8eff3', opacity: 0.35 });
    for (i = 0; i < 4; i++) cloud.push(h('ellipse', { 'data-role': 'adv-cloud', cx: x, cy: y, rx: 1, ry: 1, fill: glow.paint }));
    for (i = 0; i < 4; i++) puffs.push(h('ellipse', { cx: x + ca * 2, cy: y + sa * 2 + (i % 3 - 1), rx: 3.4 + (i % 3) * 0.6, ry: 3 + (i % 2) * 0.6, fill: glow.paint, style: { transformBox: 'fill-box', transformOrigin: '50% 50%', opacity: 0 } }));
    var g = h('g', { 'data-role': 'adv-plume', style: { display: 'none', pointerEvents: 'none' } }, h('defs', null, glow.def), jet, cloud, puffs);
    return { el: g, at: function (f, open) {
      g.style.display = open ? '' : 'none';
      if (open) {
        var far = len * (0.4 + 0.6 * f), half = 2.6 + 5.4 * f, n = [-sa, ca], P = function (u, v) { return (x + ca * u + n[0] * v).toFixed(1) + ',' + (y + sa * u + n[1] * v).toFixed(1); };
        jet.setAttribute('d', 'M' + P(0, -2) + ' L' + P(far * 0.45, -half * 0.5) + ' Q' + P(far * 0.6, 0) + ' ' + P(far * 0.45, half * 0.5) + ' L' + P(0, 2) + ' Z');
        cloud.forEach(function (c, k) { var q = 0.14 + 0.27 * k, r = half * (0.5 + 0.6 * q); c.setAttribute('cx', (x + ca * far * q).toFixed(2)); c.setAttribute('cy', (y + sa * far * q).toFixed(2)); c.setAttribute('rx', (r * 1.1).toFixed(2)); c.setAttribute('ry', r.toFixed(2)); c.setAttribute('opacity', (0.95 - 0.5 * q).toFixed(2)); });
      }
      puffs.forEach(function (p, k) {   // the animation starts once per opening: written again it starts over; its pace is the board's one clock's (std_pipe tickAnimations)
        if (!open) { p.style.animation = 'none'; p.__bdDur = 0; return; }
        var d = 1.3 - 0.4 * f; p.style.setProperty('--sv-dx', (ca * len * (0.5 + 0.5 * f)).toFixed(1) + 'px'); p.style.setProperty('--sv-dy', (sa * len * (0.5 + 0.5 * f) + (k % 2 ? 1.5 : -1.5)).toFixed(1) + 'px');
        if (!p.__bdDur) { p.__bdDur = d; p.style.animation = 'svPuff ' + d.toFixed(2) + 's linear infinite'; p.style.animationDelay = (k * d / 4).toFixed(2) + 's'; }
        p.__animRate = p.__bdDur / d;
      });
    } };
  }
  /* the pipe's own marks through the valve: one line per side (or one for both), each carrying on from the pipe bolted to it */
  function streams(S, K, h, ways, d) {
    var N = { a: {}, b: {} }, own = null, wet = false, L = ways.map(function (w) { var el = K.flowLine({ x1: 0, y1: 0, x2: 1, y2: 0, d: d, fluid: { bore: '#000000', flow: '#000000' }, dir: 1 }); el.setAttribute('data-d', String(d)); el.setAttribute('points', S.pointsAttr(w.pts)); return { el: el, w: w }; });
    var g = h('g', { 'data-role': 'sv-flow' }, L.map(function (l) { return h('g', null, l.el); }));
    function end(l) { return l.w.to ? 'b' : N.a.join || !N.b.join ? 'a' : 'b'; }
    function seat() { L.forEach(function (l) { var id = end(l), j = N[id].join; if (j) S.seat(l.el, id === 'b' ? l.w.pts.slice().reverse() : l.w.pts, j, 0); }); paint(); }
    function paint() { if (own) L.forEach(function (l) { var s = N[end(l)].state || own; l.el.style.display = wet ? '' : 'none'; if (wet) S.follow(l.el, Object.assign({}, s, { phase: own.phase, temp: own.temp, moving: true })); else S.dress(l.el, { phase: 'empty' }); }); }
    return { el: g, update: function (s, w) { own = s; wet = w; paint(); }, joinPipe: function (id, j) { N[id].join = j; N[id].state = null; seat(); }, paintLeg: function (id, s) { N[id].state = s; paint(); }, legEls: function (id) { return N[id]; } };
  }
  /* a smooth line through points, for the marks */
  function smooth(P) {
    var out = [P[0]], i, k, n = 4; for (i = 0; i < P.length - 1; i++) { var a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c; for (k = 1; k <= n; k++) { var t = k / n, q = function (m) { return 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); }; out.push([+q(0).toFixed(2), +q(1).toFixed(2)]); } }
    return out;
  }
  function port(h, cfg, id, x, y, dir, out) { return h('circle', { cx: x, cy: y, r: 0.75, fill: 'none', 'data-port': id, 'data-fluid': cfg.fluid || 'steam', 'data-phase': '', 'data-temp': '', 'data-dir': dir, 'data-size': cfg.psize || 'medium', 'data-out': out ? '1' : '0', 'data-active': '1' }); }

  /* ---- the three valves in a pipe. E: half the tile, where the pipes meet it ---- */
  var LINE = {
    governor: function (h, E) {
      var cyl = cylinder(h, -3.4, -46.2, 6.8, 10), plug = h('g', { 'data-role': 'sv-plug' }, box(h, -1.5, -34, 3, 25, ROD, 0, 0.7), part(h, 'M-7.6,-8 C-7.6,-11 -5,-12 -2.6,-12.6 H2.6 C5,-12 7.6,-11 7.6,-8 V-4.6 C7.6,-0.4 4.2,3 0,3 C-4.2,3 -7.6,-0.4 -7.6,-4.6 Z', DARK, 1.1));
      return { lines: ['M-18,-4 H-12 V-22 Q-12,-27.5 -6.5,-27.5 H6.5 Q12,-27.5 12,-22 V-9 Q12.2,-4 17,-4 H21', 'M-18,4 H-12 C-10.5,11 -6,14.5 1,14.5 C9,14.5 11.5,4 19,4 H21'],
        ways: [{ pts: smooth([[-E, 0], [-15, 0], [-9.6, -4], [-8, -9], [-3, -7]]) }, { to: 1, pts: smooth([[0, 1], [0, 7], [5, 10], [12, 3], [18, 0], [E, 0]]) }],
        under: [part(h, 'M-13.4,4.4 L-12,-1.6 H-7.4 C-5.2,0.2 -4.6,2 -4.8,4 L-7,10 Q-11,9 -13.4,4.4 Z', CUT), part(h, 'M13.6,-7 L12,-1.6 H7.4 C5.2,0.2 4.6,2 4.8,4 L7,8.6 Q9.6,5.6 11.4,1.6 L14.4,-3.4 Z', CUT)],
        over: [plug, box(h, -5.5, -33.4, 11, 4.4, STEEL, 1), cyl.el], at: function (f) { plug.setAttribute('transform', 'translate(0 ' + (-10 * f).toFixed(2) + ')'); cyl.at(f); }, ends: [18, 21] };
    },
    dump: function (h, E) {
      var holes = [], x, y, plug = box(h, -7.6, -8.6, 15.2, 17.2, DARK, 0.6, 0), stem = box(h, -1.5, -30, 3, 24, ROD, 0, 0.7), dr = drum(h, -29, 11), id = RD.BoardH.uid('svCage');
      for (y = -1; y < 2; y++) for (x = -1; x < 2; x++) holes.push(h('circle', { cx: 5.3 * x, cy: 5.6 * y, r: 2.15 }));
      var light = h('rect', { x: -7.6, y: -8.6, width: 15.2, height: 17.2, fill: '#f4f7f9' });
      plug.setAttribute('data-role', 'sv-plug');
      return { lines: ['M-20,-4 H-18 C-15,-13 -11,-16 -6,-16 H6 C11,-16 15,-13 18,-4 H20', 'M-20,4 H-18 C-14,12 -8,16 0,16 C8,16 14,12 18,4 H20'],
        ways: [{ pts: smooth([[-E, 0], [-18, 0], [-9, 0]]) }, { to: 1, pts: smooth([[9, 0], [18, 0], [E, 0]]) }],
        under: [h('path', { d: 'M-16.5,7.5 L-8,9.4 M8,-9.4 L16.5,-7.5', fill: 'none', stroke: EDGE, strokeWidth: 5.6 }), h('path', { d: 'M-17.5,7.3 L-8,9.4 M8,-9.4 L17.5,-7.3', fill: 'none', stroke: CUT, strokeWidth: 3.8 })],
        over: [stem, box(h, -9.2, -10.2, 18.4, 20.4, STEEL, 1, 1.1), h('defs', null, h('clipPath', { id: id }, holes)), h('g', { clipPath: 'url(#' + id + ')' }, light, plug), box(h, -5.5, -22.6, 11, 4.4, STEEL, 1), dr.el],
        at: function (f) { plug.setAttribute('transform', 'translate(0 ' + (-17.2 * f).toFixed(2) + ')'); dr.on(f > 0.02); }, ends: [20, 20] };
    },
    isolation: function (h, E) {
      var cyl = cylinder(h, -2.4, 10.5, 6.8, 8), HX = 11, HY = -14, disc = h('g', { className: 'sv-swing', 'data-role': 'sv-disc', style: { transform: 'rotate(0deg)', transformBox: 'view-box', transformOrigin: HX + 'px ' + HY + 'px' } },
        part(h, 'M' + HX + ',' + (HY - 1.8) + ' H' + (HX - 13) + ' V' + (HY + 1.4) + ' H' + HX + ' Z', STEEL, 0.9), box(h, HX - 24, HY + 1, 21, 4.4, DARK, 1, 1), box(h, HX - 17, HY - 3.6, 6, 4.8, STEEL, 0.8, 0.8));
      return { lines: ['M-24,-4 C-18,-5 -17,-9 -17,-14 V-22.5 H5 C6.5,-21 8.5,-20 11,-20 C15,-20 17.2,-17 17.2,-14 C17.2,-11 15.6,-9 13.6,-8 C15.5,-5 18.5,-4 23,-4', 'M-24,4 C-20,4.4 -18,10 -11,10 C-5,10 -3.6,6.4 1.6,6.2 C5,6 8,4 14,4 H23'],
        ways: [{ pts: [[-E, 0], [E, 0]] }], under: [], behind: [cyl.el],
        over: [disc, h('circle', { cx: HX, cy: HY, r: 3.8, fill: STEEL, stroke: EDGE, strokeWidth: 1 }), h('circle', { cx: HX, cy: HY, r: 1.5, fill: ROD }), box(h, -21, -27.4, 27.5, 4, STEEL, 1), box(h, -17, -29.6, 3, 2.4, STEEL, 0.4, 0.7), box(h, 0, -29.6, 3, 2.4, STEEL, 0.4, 0.7)],
        at: function (f) { disc.style.transform = 'rotate(' + (-55 * (1 - f)).toFixed(1) + 'deg)'; cyl.at(f); }, binary: true, ends: [24, 23] };
    }
  };

  function inline(kind) {
    return { build: function (cfg, env) {
      styles();
      var h = env.h, S = env.StdPipe, K = S.createKit(h), W = cfg.width || 56, E = W / 2, up = cfg.orientation === 'vertical', V = LINE[kind](h, E), d = (K.SIZES && K.SIZES[cfg.psize || 'medium']) || 8;
      var st = { openFrac: 1, contents: cfg.contents || 'steam', temp: cfg.temp != null ? cfg.temp : 272, flow: true, disabled: false }, was = {}, can = !!cfg.clickable;
      var flow = streams(S, K, h, V.ways, d), space0 = h('g', { 'data-role': 'sv-steam', fill: EMPTY }, h('rect', { x: -V.ends[0], y: -4.2, width: V.ends[0] + V.ends[1], height: 8.4 }), V.lines.map(function (l) { return h('path', { d: l }); }));
      var stubs = [[-E, -V.ends[0]], [V.ends[1], E]].map(function (x) { return K.pipe({ x1: x[0], y1: 0, x2: x[1], y2: 0, d: d, fluid: { bore: EMPTY, flow: EMPTY }, flow: false, mirror: up }); });
      var ring = h('g', { className: 'vlv-hoverring', fill: 'none', stroke: CYAN, strokeWidth: 2, opacity: 0, style: { pointerEvents: 'none' } }, V.lines.map(function (l) { return h('path', { d: l }); }));
      var body = h('g', { transform: up ? 'rotate(90)' : undefined }, V.behind || [], stubs, wall(h, V.lines), space0, flow.el, V.under, V.over);
      var hit = h('circle', { className: can ? 'vlv-hit' : undefined, cx: 0, cy: 0, r: E + 3, fill: 'rgba(0,0,0,0)', style: { cursor: can ? 'pointer' : 'default', pointerEvents: can ? 'auto' : 'none' }, onClick: can ? function () { if (!st.disabled) env.onControl('toggle', st.openFrac < 0.5 ? 1 : 0); } : undefined });
      var rev = cfg.flowDir === 'reverse', P = [port(h, cfg, 'a', up ? 0 : -E, up ? -E : 0, up ? 'up' : 'left', rev), port(h, cfg, 'b', up ? 0 : E, up ? E : 0, up ? 'down' : 'right', !rev)];
      var svg = h('svg', { viewBox: [-E, -E, W, W].join(' '), 'data-valve': kind, style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' } }, body, P, hit, ring);
      function apply() {
        var f = st.openFrac = step(was.f, V.binary ? (st.openFrac >= 0.5 ? 1 : 0) : st.openFrac), fl = K.phaseTempColor(st.contents, st.temp), open = f > 0.02, wet = open && !fl.empty && st.flow, bore = fl.empty ? EMPTY : fl.bore;
        if (was.f !== f) { V.at(f); svg.setAttribute('data-open', f.toFixed(2)); }
        if (was.bore !== bore) { space0.setAttribute('fill', bore); stubs.forEach(function (g) { g.childNodes[1].setAttribute('stroke', bore); }); }
        if (was.can !== st.disabled) { hit.style.cursor = can && !st.disabled ? 'pointer' : 'default'; hit.style.pointerEvents = can && !st.disabled ? 'auto' : 'none'; }
        var k = [st.contents, st.temp, wet].join(); if (was.k !== k) P.forEach(function (p) { p.setAttribute('data-phase', st.contents); p.setAttribute('data-temp', String(st.temp)); p.setAttribute('data-active', wet ? '1' : '0'); });
        if (was.k !== k || was.speed !== st.speed) flow.update({ bore: fl.bore, flow: fl.flow, phase: st.contents, temp: st.temp, speed: st.speed, sys: st.sys, rev: false, moving: true, still: 0 }, wet);
        was = { f: f, bore: bore, can: st.disabled, k: k, speed: st.speed };
      }
      apply();
      return { el: svg, joinPipe: flow.joinPipe, paintLeg: flow.paintLeg, legEls: flow.legEls, destroy: function () {}, update: function (p) {
        if (!p) return; if (p.openFrac != null) st.openFrac = p.openFrac; else st.openFrac = was.f; if (p.contents != null) st.contents = p.contents; if (p.temp != null && !(Math.abs(p.temp - st.temp) < 0.5)) st.temp = p.temp;   // not on noise
        if (p.speed > 0 && p.speed !== st.speed) { st.speed = p.speed; st.sys = p.sys; } if (p.flow != null) st.flow = !!p.flow; if (p.disabled != null) st.disabled = !!p.disabled; apply();
      } };
    } };
  }

  /* THE RELIEF TO AIR AT THE END OF ITS OWN BRANCH (the desktop, owner, 2026-12-28; the phone keeps the one that stands on the pipe): a globe valve under the same flat drum. Steam comes in level at the left, goes up through
   * the seat, and leaves by a vent that turns up and widens to an open mouth: it ends there, in the open air. Origin: its inlet, cfg.vent below the tile's top. The same parts, by the same names, as the standing one */
  var RISE = 6;
  function vented(cfg, env) {
    styles();
    var h = env.h, K = env.StdPipe.createKit(h), W = cfg.width, H = cfg.height, st = { openFrac: 0, flowing: true, contents: cfg.contents || 'steam', temp: cfg.temp != null ? cfg.temp : 270 }, was = {};
    var lines = ['M0,-2.4 H5 C7.5,-2.4 7,-11.5 12,-11.5 H21 C26,-11.5 25.5,-2.4 28,-2.4 H34 Q36,-2.4 36,-4.4 V-16 L34,-21', 'M0,2.4 H5 C8,10 25,10 28,2.4 H37 Q41.4,2.4 41.4,-2 V-16 L43.4,-21'];
    /* under the seat the line's own steam, always; over it only while the valve is open */
    var inlet = h('path', { 'data-role': 'adv-inlet', d: 'M0,-2.4 H5 L6.4,-5 L11.5,-1.6 H21.5 L25.6,4.6 C21,9.4 9,9.6 5,2.4 H0 Z', fill: EMPTY });
    var out = space(h, 'M6.4,-5 C7.4,-8.6 8.4,-11.5 12,-11.5 H21 C26,-11.5 25.5,-2.4 28,-2.4 H34 Q36,-2.4 36,-4.4 V-16 L34,-21 H43.4 L41.4,-16 V-2 Q41.4,2.4 37,2.4 H28 L25.6,4.6 L21.5,-1.6 H11.5 Z', 'adv-outlet');
    var web = h('path', { d: 'M6.2,-5.2 L11.6,-1 M21.4,-1 L25.8,4.8', fill: 'none', stroke: EDGE, strokeWidth: 4.2, strokeLinecap: 'round' }), web1 = h('path', { d: 'M6.2,-5.2 L11.6,-1 M21.4,-1 L25.8,4.8', fill: 'none', stroke: CUTHI, strokeWidth: 2.4, strokeLinecap: 'round' });
    var disc = h('g', { 'data-role': 'adv-plug' }, h('rect', { x: 15.2, y: -24, width: 2.6, height: 20, fill: ROD, stroke: EDGE, strokeWidth: 0.7 }), h('rect', { 'data-role': 'adv-disc', x: 11, y: -4.6, width: 11, height: 3.6, rx: 0.8, fill: ROD, stroke: EDGE, strokeWidth: 0.9 }));
    var dr = drum(h, 0, 9), pl = plume(h, 38.7, -23, 90, 15), p = port(h, { fluid: cfg.fluid, psize: cfg.psize || 'small' }, 'in', 0, 0, 'left', false);
    var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, 'data-valve': 'air', style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' } }, h('g', { transform: 'translate(0 ' + cfg.vent + ')' }, pl.el, wall(h, lines, 2), out, inlet, web, web1, disc, box(h, 12, -17.6, 9, 4, STEEL, 0.8), h('g', { transform: 'translate(16.5 -26)' }, dr.el), p));
    function apply() {
      var f = step(was.f, st.openFrac), open = f > 0.02 && st.flowing, fl = K.phaseTempColor(st.contents, st.temp);
      if (was.bore !== fl.bore) inlet.setAttribute('fill', fl.bore);
      if (was.bore !== fl.bore || was.open !== open) out.setAttribute('fill', open ? fl.bore : EMPTY);
      if (was.f !== f || was.open !== open) { disc.setAttribute('transform', 'translate(0 ' + (-RISE * f).toFixed(2) + ')'); svg.setAttribute('data-open', f.toFixed(2)); p.setAttribute('data-active', open ? '1' : '0'); pl.at(f, open); dr.on(f > 0.02); }
      was = { f: f, open: open, bore: fl.bore };
    }
    apply();
    return { el: svg, destroy: function () {}, update: function (q) { if (!q) return; if (q.openFrac != null) st.openFrac = q.openFrac; if (q.flowing != null) st.flowing = !!q.flowing; if (q.contents != null) st.contents = q.contents; if (q.temp != null && !(Math.abs(q.temp - st.temp) < 0.5)) st.temp = q.temp; apply(); } };
  }

  /* ---- the two valves that stand on the pipe and let steam out to the air. Origin: their foot ---- */
  var LIFT = 8, SPRING = 6;   // how far a disc rises: the drum's, the spring's
  function standing(kind) {
    return { build: function (cfg, env) {
      styles();
      var h = env.h, K = env.StdPipe.createKit(h), W = cfg.width || 40, H = cfg.height || 36, safe = kind === 'safety', st = { openFrac: 0, flowing: true, contents: cfg.contents || 'steam', temp: cfg.temp != null ? cfg.temp : 270 }, was = {};
      /* the steam space over the seat, open to one side; the safety valve's outlet turns up, so its steam clears the isolation valve beside it */
      var lines = safe ? ['M2,-9 H-6.5 V-20 Q-6.5,-22 -4.5,-22 H4.5 Q6.5,-22 6.5,-20 V-17.5 H10.5 Q13.5,-17.5 13.5,-20.5 V-28', 'M2,-9 H16 Q19.5,-9 19.5,-12.5 V-28'] : ['M-18,-18.5 H-7 Q-6,-22 -2,-22 H2.5 Q7,-22 7,-17 V-9 H0', 'M-18,-12 H-9 L-7,-9 H0'];
      var room = safe ? 'M-6.5,-9 V-20 Q-6.5,-22 -4.5,-22 H4.5 Q6.5,-22 6.5,-20 V-17.5 H10.5 Q13.5,-17.5 13.5,-20.5 V-28 H19.5 V-12.5 Q19.5,-9 16,-9 Z' : 'M-18,-18.5 H-7 Q-6,-22 -2,-22 H2.5 Q7,-22 7,-17 V-9 H-7 L-9,-12 H-18 Z';
      var out = space(h, room, 'adv-outlet'), inlet = h('rect', { 'data-role': 'adv-inlet', x: -2.4, y: -9.4, width: 4.8, height: 9.6, fill: EMPTY }), neck = wall(h, ['M-2.4,0 V-9', 'M2.4,0 V-9'], 1.7);
      var disc = h('g', { 'data-role': 'adv-plug' }, h('rect', { x: -1.3, y: safe ? -53 : -32, width: 2.6, height: safe ? 41 : 20, fill: ROD, stroke: EDGE, strokeWidth: 0.7 }), h('rect', { 'data-role': 'adv-disc', x: -4.8, y: -12.6, width: 9.6, height: 3.6, rx: 0.8, fill: ROD, stroke: EDGE, strokeWidth: 0.9 }));
      var pl = safe ? plume(h, 16.5, -30, 90, 17) : plume(h, -19, -15.2, 8, 24), dr = null, spring = null, plate = null, top = [];
      if (safe) {
        spring = h('path', { 'data-role': 'adv-spring', d: '', fill: 'none', stroke: ROD, strokeWidth: 2.2, strokeLinejoin: 'round', strokeLinecap: 'round' }); plate = box(h, -7, -27.5, 14, 2.4, STEEL, 0.6, 0.7);
        top = [h('path', { d: 'M-8.6,-24 V-43 Q-8.6,-48 0,-48 Q8.6,-48 8.6,-43 V-24 Z', fill: EMPTY, stroke: CUTHI, strokeWidth: 1.4 }), disc, plate, spring, box(h, -10.4, -26, 20.8, 3, STEEL, 0.8), box(h, -4, -50.4, 8, 3.4, STEEL, 0.8)];
      } else { dr = drum(h, -31, 9); top = [disc, box(h, -4.4, -28, 8.8, 4, STEEL, 0.8), dr.el]; }
      var p = port(h, { fluid: cfg.fluid, psize: cfg.psize || 'small' }, 'in', 0, 0, 'down', false);
      var g = h('g', { transform: 'translate(' + (safe ? W / 2 : 0.6 * W).toFixed(2) + ' ' + H + ') scale(' + (safe ? W / 24 : W / 40).toFixed(4) + ')' }, pl.el, neck, wall(h, lines, 2), out, inlet, top, p);
      var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, 'data-valve': kind, style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' } }, g);
      function apply() {
        var f = step(was.f, st.openFrac), open = f > 0.02 && st.flowing, fl = K.phaseTempColor(st.contents, st.temp), up = (safe ? SPRING : LIFT) * f, i, q = [];
        if (was.bore !== fl.bore) inlet.setAttribute('fill', fl.bore);
        if (was.bore !== fl.bore || was.open !== open) out.setAttribute('fill', open ? fl.bore : EMPTY);
        if (was.f !== f || was.open !== open) {
          disc.setAttribute('transform', 'translate(0 ' + (-up).toFixed(2) + ')'); svg.setAttribute('data-open', f.toFixed(2)); p.setAttribute('data-active', open ? '1' : '0'); pl.at(f, open); if (dr) dr.on(f > 0.02);
          if (safe) { plate.setAttribute('transform', 'translate(0 ' + (-up).toFixed(2) + ')'); for (i = 0; i <= 5; i++) q.push((i % 2 ? 5.2 : -5.2) + ',' + (-44.8 + (16 - up) * i / 5).toFixed(2)); spring.setAttribute('d', 'M' + q.join(' L')); spring.setAttribute('stroke', f > 0.02 ? CYAN : ROD); }
        }
        was = { f: f, open: open, bore: fl.bore };
      }
      apply();
      return { el: svg, destroy: function () {}, update: function (q) { if (!q) return; if (q.openFrac != null) st.openFrac = q.openFrac; if (q.flowing != null) st.flowing = !!q.flowing; if (q.contents != null) st.contents = q.contents; if (q.temp != null && !(Math.abs(q.temp - st.temp) < 0.5)) st.temp = q.temp; apply(); } };
    } };
  }
  BC['Steam Governor'] = inline('governor'); BC['Steam Dump'] = inline('dump'); BC['Steam Isolation'] = inline('isolation'); BC['Steam To Air'] = (function (S) { return { build: function (cfg, env) { return cfg.vent ? vented(cfg, env) : S.build(cfg, env); } }; })(standing('air')); BC['Steam Safety'] = standing('safety');

  /* ==== THE PRESSURIZER'S RELIEF AND SAFETY VALVES, CUT OPEN IN THE SAME WAY (owner, 2026-12-28: "we should bring up the fidelity of the old valves and PORV and PZR relief valve to the level of the steam system.") ====
   *   relief   the pressurizer's relief valve: "air operated" (WTSM 3.2, ML11223A213); a plug in a cage, held shut by a spring, pulled open by air under a diaphragm. Angle body: the pipes ask for one. Figures 11 and 34
   *   safety2  the pressurizer's safety valve: "totally enclosed pop-open-type" (WTSM 3.2), Crosby (Ginna table 5.4-9): nozzle, disc, big spring under a closed cap, outlet to the side. Figure 29
   * Each side of the seat has the colour of its own pipe, so a shut valve shows what stands before it and after it. The picture is the true position; the word beside it is the indication. */
  var B = 2, T2 = 1.7, SWING = 'transform 0.4s ease', LIGHT = '#c4d3dc';   // half the bore of a small pipe; its valves' wall
  function coil(h, role) { return h('path', { 'data-role': role, d: '', fill: 'none', stroke: ROD, strokeWidth: 1.5, strokeLinejoin: 'round', strokeLinecap: 'round' }); }
  function zig(x0, x1, half, n, upright) { var q = [], i; for (i = 0; i <= n; i++) { var a = (x0 + (x1 - x0) * i / n).toFixed(2), b = i % 2 ? half : -half; q.push(upright ? b + ',' + a : a + ',' + b); } return 'M' + q.join(' L'); }
  /* a moving part: the page carries it from place to place in 0.4 s, and nothing runs when it stands */
  function mover(h, role, kids) { return h('g', { 'data-role': role, style: { transform: 'translate(0px,0px)', transition: SWING } }, kids); }
  function go(el, x, y) { el.style.transform = 'translate(' + (+x.toFixed(2)) + 'px,' + (+y.toFixed(2)) + 'px)'; }

  /* one valve: lines = the steel, a and b = the room on each side of the seat, ways = the marks' path, pa and pb = the two ports [x, y, way out, id] */
  var OLD = {
    /* lying: its stem runs away from the pressurizer, the outlet drops into the relief tank. 0,0 = where the two pipes' lines cross */
    relief: function (h) {
      var dr = drum(h, -34, 9), spring = coil(h, 'adv-spring'), plug = mover(h, 'sv-plug', [box(h, 0, -0.8, 34, 1.6, ROD, 0, 0.5), box(h, 13.6, -5, 1.8, 10, ROD, 0.4, 0.6), part(h, 'M-4.4,0 L-3,-2.9 H2.4 V2.9 H-3 Z', LIGHT, 0.8)]);
      return { lines: ['M-12.8,-2 H-4.6 V-6.2 H7.4 V6.2 H2 V14.1', 'M-12.8,2 H-4.6 V6.2 H-2 V14.1'], a: 'M-12.8,-2 H-3.6 V2 H-12.8 Z', b: 'M-4.6,-6.2 H7.4 V6.2 H2 V14.1 H-2 V6.2 H-4.6 Z', ways: [{ pts: [[-12.8, 0], [-3.4, 0]] }, { to: 1, pts: smooth([[-3, 0.5], [-1.6, 3.6], [0, 7], [0, 14.1]]) }],
        under: [part(h, 'M-5.4,-6 V-2 H-3 L-2.4,-3 V-4.2 H-3.4 V-6 Z', STEEL, 0.6), part(h, 'M-5.4,6 V2 H-3 L-2.4,3 V4.2 H-3.4 V6 Z', STEEL, 0.6)],
        /* the open frame round the stem has a dark ground, so a light behind the valve does not shine through it */
        over: [h('rect', { x: 10, y: -6.4, width: 18, height: 12.8, fill: EMPTY }), plug, h('path', { d: 'M-2.4,-3.7 h2 m1.7,0 h2 m1.7,0 h2.4 M-2.4,3.7 h2 m1.7,0 h2 m1.7,0 h2.4', fill: 'none', stroke: STEEL, strokeWidth: 1.4 }), box(h, 7.4, -8, 2.6, 16, STEEL, 0.6), box(h, 10, -3, 3, 6, CUT, 0.4, 0.7),
          h('path', { d: 'M10,-6.4 H29 M10,6.4 H29', fill: 'none', stroke: EDGE, strokeWidth: 2.6 }), h('path', { d: 'M10,-6.4 H29 M10,6.4 H29', fill: 'none', stroke: STEEL, strokeWidth: 1.5 }), spring, box(h, 26.6, -7.2, 2.2, 14.4, STEEL, 0.5, 0.7), h('g', { transform: 'rotate(90)' }, dr.el)],
        at: function (f) { go(plug, 4.4 * f, 0); spring.setAttribute('d', zig(16.2 + 4.4 * f, 25.8, 3.8, 6)); dr.on(f > 0.02); spring.setAttribute('stroke', ROD); }, pa: [-12.8, 0, 'left', 'in'], pb: [0, 14.1, 'down', 'out'], flanges: [[-12.8, 0, 0], [0, 14.1, 90]] };
    },
    /* standing on the pressurizer. 0,0 = the middle of its inlet's face */
    safety2: function (h) {
      var spring = coil(h, 'adv-spring'), disc = mover(h, 'sv-plug', [box(h, -0.7, -30.6, 1.4, 22.6, ROD, 0, 0.5), box(h, -4, -18.6, 8, 1.6, STEEL, 0.4, 0.6), box(h, -3.3, -8.6, 6.6, 2.2, LIGHT, 0.5, 0.8)]);
      return { lines: ['M-2,0 V-4.4 H-4.6 V-12.4 H4.6 V-9.7 H8.5', 'M2,0 V-4.4 Q2.4,-5.7 4,-5.7 H8.5'], a: 'M-2,0 V-6.4 H2 V0 Z', b: 'M-4.6,-4.4 V-12.4 H4.6 V-9.7 H8.5 V-5.7 H4 L2.8,-4.4 Z', ways: [{ pts: [[0, 0], [0, -6]] }, { to: 1, pts: smooth([[1.6, -6.6], [3.6, -7.5], [8.5, -7.7]]) }],
        under: [box(h, -3, -6.4, 1.3, 3.4, STEEL, 0, 0.5), box(h, 1.7, -6.4, 1.3, 3.4, STEEL, 0, 0.5)],
        over: [h('path', { d: 'M-4.8,-15.4 V-28.6 Q-4.8,-31 -2.6,-31 H2.6 Q4.8,-31 4.8,-28.6 V-15.4 Z', fill: EMPTY, stroke: CUTHI, strokeWidth: 1.4 }), disc, spring, box(h, -6.6, -16, 13.2, 2.6, STEEL, 0.6), box(h, -2.6, -35, 5.2, 4.2, STEEL, 0.9)],
        at: function (f) { go(disc, 0, -2.8 * f); spring.setAttribute('d', zig(-29.4, -19.4 - 2.8 * f, 3.1, 5, true)); spring.setAttribute('stroke', f > 0.02 ? CYAN : ROD); }, pa: [0, 0, 'down', 'in'], pb: [8.5, -7.7, 'right', 'out'], flanges: [[0, 0, 90], [8.5, -7.7, 0]] };
    }
  };
  function older(kind) {
    return { build: function (cfg, env) {
      styles();
      var h = env.h, S = env.StdPipe, K = S.createKit(h), W = cfg.width || 40, H = cfg.height || 40, V = OLD[kind](h), d = 2 * B, can = cfg.control !== false;
      /* where 0,0 stands in the tile, so that the ports are where the old drawing had them: the relief valve's box is a standing one with the valve lying across it */
      var at = kind === 'relief' ? [W / 2 - 18.4 * W / 30, H / 2 + 2.57 * W / 30, W / 30] : [W / 2 + 1.54 * W / 18, H / 2 + 18.77 * W / 18, W / 18];
      var st = { f: 0, contents: cfg.contents || 'steam', temp: cfg.temp != null ? cfg.temp : 300, flow: false, disabled: false }, was = {}, leg = {};
      var flow = streams(S, K, h, V.ways, d), room = ['a', 'b'].map(function (s) { return h('g', { 'data-role': 'sv-room-' + s, fill: EMPTY }, h('path', { d: V[s] })); });
      var ring = h('g', { className: 'vlv-hoverring porv-hoverring', fill: 'none', stroke: CYAN, strokeWidth: 2, opacity: 0, style: { pointerEvents: 'none' } }, V.lines.map(function (l) { return h('path', { d: l }); }));
      var hit = h('circle', { className: can ? 'vlv-hit porv-hit' : undefined, cx: kind === 'relief' ? 6 : 0, cy: kind === 'safety2' ? -14 : 0, r: kind === 'relief' ? 20 : 12, fill: 'rgba(0,0,0,0)', style: { cursor: can ? 'pointer' : 'default' }, onClick: can ? function () { if (!st.disabled) env.onControl('toggle', !(st.f > 0.02)); } : undefined });
      var P = ['a', 'b'].map(function (s, i) { var q = V['p' + s], c = port(h, { fluid: cfg.fluid || 'steam', psize: 'small' }, q[3], q[0], q[1], q[2], !!i); return c; });
      var body = h('g', null, wall(h, V.lines, T2), room, V.under, flow.el, V.over, V.flanges.map(function (q) { return K.flange({ x: q[0], y: q[1], angle: q[2], d: d }); }), P, hit, ring);
      var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, 'data-valve': kind === 'safety2' ? 'pressurizer-safety' : kind, style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' } }, h('g', { transform: 'translate(' + at[0].toFixed(2) + ' ' + at[1].toFixed(2) + ') scale(' + at[2].toFixed(4) + ')' }, body));
      /* each side: its own pipe's colour where the pipe says it, else what the valve was told stands there */
      function tint(i) { var s = i ? 'b' : 'a', fl = K.phaseTempColor(i && st.out || st.contents, i && st.out ? st.outTemp : st.temp), c = leg[s] || (fl.empty ? EMPTY : fl.bore); if (was[s] !== c) { was[s] = c; room[i].setAttribute('fill', c); } return fl; }
      function apply() {
        var f = step(was.f, st.f), fl = tint(0), k; tint(1); var wet = f > 0.02 && !fl.empty && st.flow;
        if (was.f !== f) { V.at(f); svg.setAttribute('data-open', f.toFixed(2)); was.f = f; }
        if (can && was.dis !== st.disabled) { was.dis = st.disabled; hit.style.cursor = st.disabled ? 'default' : 'pointer'; hit.style.pointerEvents = st.disabled ? 'none' : 'auto'; }
        k = [st.contents, st.temp, wet, st.speed].join(); if (was.k === k) return; was.k = k;
        P.forEach(function (p, i) { p.setAttribute('data-phase', i && st.out || st.contents); p.setAttribute('data-temp', String(i && st.out ? st.outTemp : st.temp)); p.setAttribute('data-active', wet ? '1' : '0'); });
        flow.update({ bore: fl.bore, flow: fl.flow, phase: st.contents, temp: st.temp, speed: st.speed, sys: st.sys, rev: false, moving: true, still: 0 }, wet);
      }
      apply();
      var ID = { in: 'a', out: 'b' };
      return { el: svg, destroy: function () {}, joinPipe: function (id, j) { flow.joinPipe(ID[id], j); }, paintLeg: function (id, s) { leg[ID[id]] = s && s.bore; tint(0); tint(1); flow.paintLeg(ID[id], s); }, legEls: function (id) { return flow.legEls(ID[id]); }, update: function (p) {
        if (!p) return; if (p.openFrac != null) st.f = p.openFrac; else if (p.open != null) st.f = p.open ? 1 : 0;
        if (p.contents != null) st.contents = p.contents; if (p.temp != null && !(Math.abs(p.temp - st.temp) < 0.5)) st.temp = p.temp; if (p.outContents) { st.out = p.outContents; if (!(Math.abs(p.outTemp - st.outTemp) < 0.5)) st.outTemp = p.outTemp; }
        if (p.speed > 0) { st.speed = p.speed; st.sys = p.sys; } if (p.flowing != null) st.flow = !!p.flowing; else st.flow = st.f > 0.02; if (p.disabled != null) st.disabled = !!p.disabled; apply();
      } };
    } };
  }
  BC['Pressurizer Relief'] = older('relief'); BC['Pressurizer Safety'] = older('safety2');

  /* ==== THE ROUND VALVE: ONE DRAWING AT EVERY PLACE THE PLAYER OPENS AND SHUTS (owner, 2026-12-28: "I think it would be better to go back to the old round style valve but spruce it up a bit.") ====
   * A part the player operates looks like a control; a part that works by itself may show its insides. A butterfly valve seen from the side: a round body between two flanges, a disc
   * that turns on a shaft. OPEN the disc lies along the pipe and what is in it passes on both sides; SHUT it stands across, on its seat, and each half has the colour of its own pipe.
   * The same size everywhere: its measures are board px, only the pipe's ends grow with the tile. */
  var RO = 14, RI = 10.6;   // the body's outside, the room in it
  function round(cfg, env, kind) {
    styles();
    var h = env.h, S = env.StdPipe, K = S.createKit(h), W = cfg.width || 40, E = W / 2, up = kind === 'Valve Vertical' || cfg.orientation === 'vertical', d = (K.SIZES && K.SIZES[cfg.psize || 'small']) || 4, r = d / 2, can = !!cfg.clickable;
    var st = { f: 1, contents: cfg.contents || 'water', temp: cfg.temp != null ? cfg.temp : 50, flow: true, disabled: false }, was = {}, leg = {}, uid = RD.BoardH.uid('rv');
    /* past the disc on both sides, on the pipe's own marks */
    var way = function (k) { return { pts: smooth([[-E, 0], [-RO, 0], [-10, k * 1.4], [-6, k * 5.2], [0, k * 6.4], [6, k * 5.2], [10, k * 1.4], [RO, 0], [E, 0]]) }; }, flow = streams(S, K, h, [way(-1), way(1)], d);
    var ends = [[-E - 0.5, -RO], [RO, E + 0.5]].map(function (x) { return K.pipe({ x1: up ? 0 : x[0], y1: up ? x[0] : 0, x2: up ? 0 : x[1], y2: up ? x[1] : 0, d: d, fluid: { bore: EMPTY, flow: EMPTY }, flow: false }); });
    /* the water in the room: a's colour, then b's, meeting on the disc; open, they run into each other */
    var stops = [0, 1, 2, 3].map(function (i) { return h('stop', { 'data-role': 'rv-' + (i < 2 ? 'a' : 'b'), offset: 0.5, stopColor: EMPTY }); });
    var defs = h('defs', null, h('linearGradient', { id: uid + 'w', gradientUnits: 'userSpaceOnUse', x1: -RO, y1: 0, x2: RO, y2: 0 }, stops),
      h('linearGradient', { id: uid + 's', gradientUnits: 'userSpaceOnUse', x1: -8, y1: -10, x2: 8, y2: 10 }, [[0, '#a3b7c4'], [0.35, '#6b8290'], [1, '#3b4d5a']].map(function (q) { return h('stop', { offset: q[0], stopColor: q[1] }); })));
    var ring = [h('circle', { cx: 0, cy: 0, r: RO, fill: 'url(#' + uid + 's)', stroke: EDGE, strokeWidth: 1 }), h('path', { d: 'M-11.4,-5.2 A12.5 12.5 0 0 1 3.2,-12.1', fill: 'none', stroke: '#dbe6ec', strokeWidth: 0.9, strokeLinecap: 'round', strokeOpacity: 0.8 })];
    var fill = 'url(#' + uid + 'w)', room = h('g', { 'data-role': 'rv-room' }, h('circle', { cx: 0, cy: 0, r: RI, fill: fill, stroke: EDGE, strokeWidth: 1.2 }), d > 6 ? h('rect', { x: -RO, y: -r - 0.5, width: 2 * RO, height: d + 1, fill: EDGE }) : null, h('rect', { x: -RO - 0.5, y: -r, width: 2 * RO + 1, height: d, fill: fill }), d > 6 ? h('circle', { cx: 0, cy: 0, r: RI - 0.6, fill: fill }) : null);
    var shade = h('path', { d: 'M-9.2,2.6 A9.6 9.6 0 0 1 2.6,-9.2', fill: 'none', stroke: '#060a0e', strokeWidth: 1.9, strokeOpacity: 0.26 });   // the body's shadow on the water: the room is a hollow
    var disc = h('g', { className: 'sv-swing', 'data-role': 'rv-disc', style: { transform: 'rotate(0deg)', transformOrigin: '0px 0px' } }, h('path', { d: 'M-10.4,-2 H10.4 V2 H-10.4 Z', fill: '#e3ebf0', stroke: EDGE, strokeWidth: 1.5, strokeLinejoin: 'round' }), h('circle', { cx: 0, cy: 0, r: 1.4, fill: CUT, stroke: EDGE, strokeWidth: 0.8 }));
    var flanges = [-1, 1].map(function (k) { return h('rect', { 'data-role': 'rv-flange', x: k * (RO + 0.7) - 1.2, y: -r - 4, width: 2.4, height: d + 8, rx: 0.7, fill: STEEL, stroke: EDGE, strokeWidth: 0.8 }); });
    var lit = h('circle', { className: 'vlv-hoverring', cx: 0, cy: 0, r: RO + 0.6, fill: 'none', stroke: CYAN, strokeWidth: 2, opacity: 0, style: { pointerEvents: 'none' } });
    var hit = h('circle', { className: can ? 'vlv-hit' : undefined, cx: 0, cy: 0, r: E + 3, fill: 'rgba(0,0,0,0)', style: { cursor: can ? 'pointer' : 'default', pointerEvents: can ? 'auto' : 'none' }, onClick: can ? function () { if (!st.disabled) env.onControl('toggle', st.f < 0.5 ? 1 : 0); } : undefined });
    var rev = cfg.flowDir === 'reverse', P = [port(h, cfg, 'a', up ? 0 : -E, up ? -E : 0, up ? 'up' : 'left', rev), port(h, cfg, 'b', up ? 0 : E, up ? E : 0, up ? 'down' : 'right', !rev)];
    var svg = h('svg', { viewBox: [-E, -E, W, W].join(' '), 'data-valve': 'round', style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' } }, defs, ends, ring, h('g', { transform: up ? 'rotate(90)' : undefined }, flanges, room, flow.el), shade, h('g', { transform: up ? 'rotate(90)' : undefined }, disc), P, hit, lit);
    function apply() {
      var f = step(was.f, st.f), fl = K.phaseTempColor(st.contents, st.temp), own = fl.empty ? EMPTY : fl.bore, wet = f > 0.02 && !fl.empty && st.flow, k;
      ['a', 'b'].forEach(function (s, i) { var c = leg[s] || own; if (was[s] === c) return; was[s] = c; stops[2 * i].setAttribute('stop-color', c); stops[2 * i + 1].setAttribute('stop-color', c); ends[i].childNodes[1].setAttribute('stroke', c); });
      if (was.f !== f) { was.f = f; disc.style.transform = 'rotate(' + (90 * (1 - f)).toFixed(1) + 'deg)'; stops[1].setAttribute('offset', f > 0.02 ? 0.2 : 0.5); stops[2].setAttribute('offset', f > 0.02 ? 0.8 : 0.5); svg.setAttribute('data-open', f.toFixed(2)); }
      if (was.dis !== st.disabled) { was.dis = st.disabled; hit.style.cursor = can && !st.disabled ? 'pointer' : 'default'; hit.style.pointerEvents = can && !st.disabled ? 'auto' : 'none'; }
      k = [st.contents, st.temp, wet, st.speed].join(); if (was.k === k) return; was.k = k;
      P.forEach(function (p) { p.setAttribute('data-phase', st.contents); p.setAttribute('data-temp', String(st.temp)); p.setAttribute('data-active', wet ? '1' : '0'); });
      flow.update({ bore: fl.bore, flow: fl.flow, phase: st.contents, temp: st.temp, speed: st.speed, sys: st.sys, rev: false, moving: true, still: 0 }, wet);
    }
    apply();
    return { el: svg, destroy: function () {}, joinPipe: flow.joinPipe, legEls: flow.legEls, paintLeg: function (id, s) { leg[id] = s && s.bore; apply(); flow.paintLeg(id, s); }, update: function (p) {
      if (!p) return; if (p.openFrac != null) st.f = p.openFrac; if (p.contents != null) st.contents = p.contents; if (p.temp != null && !(Math.abs(p.temp - st.temp) < 0.5)) st.temp = p.temp;   // not on noise
      if (p.speed > 0) { st.speed = p.speed; st.sys = p.sys; } if (p.flow != null) st.flow = !!p.flow; if (p.disabled != null) st.disabled = !!p.disabled; apply();
    } };
  }
  BC['Round Valve'] = { build: round };

  /* On the new board the valves the plant has always had are drawn by these; the document, and with it every rule that goes by the kind of a part, stays as it is */
  var NOW = { imrr45syy4v: 'Steam Governor', imrprmm4u5q: 'Steam Dump', imrpp99kx2y: 'Round Valve', imsgu6qi776: 'Steam To Air',
    imrppb3kuav: 'Round Valve', imrppxt2aqd: 'Round Valve', pvRhrValve: 'Round Valve', imrpp2g2m8k: 'Round Valve', pvLetdown: 'Round Valve', porv: 'Pressurizer Relief', bdSafetyValve: 'Pressurizer Safety' };
  /* the main steam valve is the player's too, so it is round; ROUND_STEAM = false in ui/board_layout.js draws it cut open again ('Steam Isolation') */
  function now(id) { return id === 'imrpp99kx2y' && RD.BoardLayout && RD.BoardLayout.roundSteam === false ? 'Steam Isolation' : NOW[id]; }
  function stand(C) {
    ['Valve', 'Valve Horizontal', 'Atmospheric Dump', 'Valve Vertical', 'PORV'].forEach(function (k) {
      var old = C[k]; if (old) C[k] = { build: function (cfg, env) { return (NOW[cfg.id] && RD.BoardChoice && !RD.BoardChoice.classic ? BC[now(cfg.id)] : old).build(cfg, env, k); } };
    });
  }
  RD.SteamValves = { stand: stand };
  if (RD.BoardChoice) stand(BC);
})();
