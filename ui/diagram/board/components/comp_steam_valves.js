/* comp_steam_valves.js: the five valves on the steam line of the NEW board (?board=new, desktop and phone), each cut open as in the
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

  /* On the new board the four valves the plant has always had are drawn by these; the document, and with it every rule that goes by the kind of a part, stays as it is */
  var NOW = { imrr45syy4v: 'Steam Governor', imrprmm4u5q: 'Steam Dump', imrpp99kx2y: 'Steam Isolation', imsgu6qi776: 'Steam To Air' };
  function stand(C) {
    ['Valve', 'Valve Horizontal', 'Atmospheric Dump'].forEach(function (k) {
      var old = C[k]; if (old) C[k] = { build: function (cfg, env) { return (NOW[cfg.id] && RD.BoardChoice && !RD.BoardChoice.classic ? BC[NOW[cfg.id]] : old).build(cfg, env); } };
    });
  }
  RD.SteamValves = { stand: stand };
  if (RD.BoardChoice) stand(BC);
})();
