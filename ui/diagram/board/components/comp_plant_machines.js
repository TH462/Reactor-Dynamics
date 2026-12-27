/* comp_plant_machines.js — the equipment that stood on the Full board as cards, drawn as the machines they are.
 * (OWNER, 2026-12-23: "Need a new design for the condensate polisher, AFW, Accumulators, ECCS, etc. so they look like a machine.
 * currently it looks like a card not part of the plant.  The ones with controls need kind of a hybrid look.")
 *
 * WHAT EACH ONE CLAIMS ABOUT THE PLANT, and nothing else:
 *   Condensate Polisher   two upright resin vessels side by side. No resin condition: the plant models none.
 *   AFW Pumps             the plant's two auxiliary feed pumps, one motor driven and one turbine driven (pwr2_afw.js), on one
 *                         discharge line. Each wheel turns when ITS shaft does, so a station blackout shows the turbine pump alone.
 *   Refueling Water Tank  what the ECCS pump, drawn above it, draws from. It also feeds the charging pump's suction. NO LEVEL:
 *                         the plant keeps no inventory for it (Manual 12 section 13.0), and a level would be a number nothing computed.
 *   Volume Control Tank   letdown runs into it and the charging pump draws from it. NO LEVEL, for the same reason.
 *   Accumulator           ONE tank (a one-loop plant has one): borated water under nitrogen, two thirds full at 100 %
 *                         (pwr2_eccs.js accGeometry), the outlet at the bottom. The level follows the published fill.
 * The readings are the board's own items, laid over the art by CARD_LAYOUT. Where they need a surface it is a small panel in the
 * cards' own look, fixed to the machine. Pipes are painted from the pipe bolted to them (std_pipe seat / follow). */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  var EDGE = '#0a1218', HI = '#8ea4b3', STEEL = '#7d92a0', PLATE = '#5d7383', DARK = '#33454f', INNER = '#0b141b';
  var PANEL = { P: ['#0b1524', '#2b4266', '#7f9dca'], S: ['#171515', '#4a433d', '#b5aaa2'] };
  var RATED_FILL = 2 / 3;   // of the accumulator's volume, at 100 %

  function ensureStyles() {
    if (document.getElementById('bd-machines-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-machines-styles';
    s.textContent = '@keyframes pmSpin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion: reduce){.pm-wheel{animation:none!important}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function shop(cfg, env) {
    ensureStyles();
    var h = env.h, S = env.StdPipe, K = S.createKit(h), gid = env.uid('pm'), W = cfg.width, H = cfg.height, legs = {}, defs = [];
    var T = { h: h, S: S, K: K, W: W, H: H, legs: legs };
    T.box = function (x, y, w, hh, f, rx, more) {
      var p = { x: x, y: y, width: w, height: hh, fill: f, stroke: EDGE, strokeWidth: 1, rx: rx || 0 }, k;
      for (k in more || {}) p[k] = more[k];
      return h('rect', p);
    };
    T.path = function (d, f, more) { var p = { d: d, fill: f, stroke: EDGE, strokeWidth: 1.2, strokeLinejoin: 'round' }, k; for (k in more || {}) p[k] = more[k]; return h('path', p); };
    // a round body's shading, one light from the upper left like the rest of the plant; `quiet` for a body that carries readings
    T.round = function (a, b, quiet, upright) {
      var id = gid + 'g' + defs.length, C = quiet ? ['#1a262f', '#34464f', '#3c505b', '#2b3a44', '#1c2831', '#131c23'] : ['#26343e', '#5f7482', '#91a5b2', '#6d8290', '#3a4a55', '#1f2b34'];
      defs.push(h('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: upright ? 0 : a, x2: upright ? 0 : b, y1: upright ? a : 0, y2: upright ? b : 0 },
        [0, 0.16, 0.32, 0.5, 0.8, 1].map(function (o, i) { return h('stop', { offset: o, stopColor: C[i] }); })));
      return 'url(#' + id + ')';
    };
    T.clip = function (d) { var id = gid + 'c' + defs.length; defs.push(h('clipPath', { id: id }, h('path', { d: d }))); return 'url(#' + id + ')'; };
    // an upright vessel's outline with dished ends `e` deep
    T.vessel = function (x, y, w, hh, e) {
      return 'M' + x + ',' + (y + e) + ' A' + w / 2 + ' ' + e + ' 0 0 1 ' + (x + w) + ',' + (y + e) + ' V' + (y + hh - e) + ' A' + w / 2 + ' ' + e + ' 0 0 1 ' + x + ',' + (y + hh - e) + ' Z';
    };
    // a run of pipe inside the drawing, from the board pipe's end inward, its corners bent as the board's; `id` its port, `gap` how far along the water has come where it starts
    T.run = function (id, pts, d, gap) {
      pts = K.bend(pts, d, 1);
      var g = K.pipe({ points: pts, d: d, fluid: { phase: 'water', temp: 40 }, mirror: !!cfg.turned, phaseX: cfg.left || 0, phaseY: cfg.top || 0 });
      (legs[id] = legs[id] || []).push({ pts: pts, bore: g.childNodes[1], flow: g.childNodes[2], gap: gap || 0 });
      return g;
    };
    T.flange = function (x, y, d, level) { return K.flange({ x: x, y: y, angle: level ? 0 : 90, d: d, over: 2.6, t: 3 }); };
    T.panel = function (x, y, w, hh) { if (cfg.bare) return h('g');   /* no readings laid over it: the phone */ var c = PANEL[cfg.loop] || PANEL.P; return h('rect', { x: x + 0.5, y: y + 0.5, width: w - 1, height: hh - 1, rx: 3, fill: c[0], stroke: c[1], strokeWidth: 1 }); };
    T.title = function (x, y, size, gap) {   // `gap`: letter spacing, for a name that must fit a tank
      var t = h('div', { className: 'bd-box-title' }, cfg.title || '');
      t.style.cssText = 'left:' + x + 'px;top:' + y + 'px;font-size:' + (size || 12) + 'px;' + (gap ? 'letter-spacing:' + gap + ';' : '') + 'color:' + (PANEL[cfg.loop] || PANEL.P)[2];
      return t;
    };
    T.done = function (kids, extra, update) {
      var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, 'data-machine': cfg.comp, 'data-face': String(T.face || W) /* right edge of the surface the readings stand on */, style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', display: 'block' } }, [h('defs', null, defs)].concat(kids));
      return { el: h('div', { style: { position: 'absolute', inset: 0 } }, [svg].concat(extra || [])), update: update || function () {}, destroy: function () {},
        legEls: function (id) { return legs[id] && legs[id][0]; },
        joinPipe: function (id, j) { if (!legs[id]) return false; legs[id].forEach(function (L) { S.seat(L.flow, L.pts, j, L.gap); }); },
        paintLeg: function (id, s) { (legs[id] || []).forEach(function (L) { L.bore.setAttribute('stroke', s.bore); S.follow(L.flow, s); }); } };
    };
    return T;
  }

  RD.BoardComps['Condensate Polisher'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, IN = cfg.ports[0].off, OUT = cfg.ports[1].off, xs = [cfg.beds[0], cfg.beds[1]], d = 8, w = 28, top = 12, bot = 47, kids = [];
    if (/ted2hiw/.test(cfg.ports[0].id)) { var q = IN; IN = OUT; OUT = q; }
    var pin = '~ptmrqteexd9e', pout = '~ptmrqted2hiw';
    // the header in along the top, the header out along the bottom and up to the feed pump
    if (Math.abs(xs[1] - IN) > 1) {   // a header over both beds, the pipe joined to it from above, bore to bore
      var riser = T.run(pin, [[IN, 0], [IN, 3.6]], 5); xs.forEach(function (x) { kids.push(T.run(pin, [[IN, 6], [x, 6], [x, top + 3]], 5, 6)); }); kids.push(riser);
    } else kids.push(T.run(pin, [[IN, 0], [IN, top + 3]], 5), T.run(pin, [[IN - 2.4, 6], [xs[0], 6], [xs[0], top + 3]], 5, 8.4));
    kids.push(T.run(pout, [[OUT, 0], [OUT, 51.5], [xs[1], 51.5], [xs[1], bot - 3]], 5), T.run(pout, [[xs[0], 49.1], [xs[0], bot - 3]], 5, 51.5 + Math.abs(xs[0] - OUT)));
    xs.forEach(function (x) {
      var o = T.vessel(x - w / 2, top, w, bot - top, 8), inner = T.vessel(x - w / 2 + 3, top + 3, w - 6, bot - top - 6, 6), beads = [], i;
      // one stroke of round dots a colour, not 26 circles: the lines beside them move, so the bed is drawn again in every paint
      ['#c39a56', '#8c6a36'].forEach(function (c, k) { var p = ''; for (i = 0; i < 26; i++) if (!(i % 3) === !!k) p += 'M' + (x - 10 + (i * 7 % 21)) + ',' + (28 + (i * 5 % 15)) + ' h0.01 '; beads.push(h('path', { d: p, fill: 'none', stroke: c, strokeWidth: 2.6, strokeLinecap: 'round' })); });
      kids.push(T.path(o, T.round(x - w / 2, x + w / 2), { stroke: HI, strokeWidth: 1 }), T.path(inner, INNER),
        h('g', { clipPath: T.clip(inner), 'data-no-outline': '1' }, h('rect', { 'data-role': 'polisher-water', x: x - w / 2, y: top, width: w, height: 15, fill: '#2a6fb8' }), h('rect', { x: x - w / 2, y: 27, width: w, height: 20, fill: '#a57f43' }), beads),
        T.box(x - w / 2 - 1.5, top + 9, w + 3, 3, PLATE, 0.5), T.flange(x, top - 0.5, 5), T.flange(x, bot + 0.5, 5));
    });
    kids.push(T.flange(IN, 0, d), T.flange(OUT, 0, d));
    var W8 = null, water = [];
    var c = T.done(kids, null, function (p) {
      var f = T.S.phaseTempColor('water', p.temp == null ? 30 : p.temp).bore;
      if (f !== W8) { W8 = f; if (!water.length) water = [].slice.call(c.el.querySelectorAll('[data-role="polisher-water"]')); water.forEach(function (e) { e.setAttribute('fill', f); }); }
    });
    return c;
  } };

  RD.BoardComps['AFW Pumps'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, id = '~ptmrqtdx1sos', x0 = cfg.ports[0].off, cy = 30, R = 9, kids = [], wheels = [];
    var set = [{ x: x0 + 6, m: 1 }, { x: x0 + 29, m: -1 }];   // shaft centres; the outlet leaves each casing on its left (m 1) or right
    kids.push(T.run(id, [[x0, 0], [x0, cy - 11]], 4), T.run(id, [[x0 + 1.9, 9], [set[1].x + 6, 9], [set[1].x + 6, cy - 11]], 4, 10.9));
    var X = x0 - 26; function on(kid) { return h('g', { transform: 'translate(' + X + ' 0)' }, kid); }
    kids.push(on([T.box(0, 43, 40, 4, PLATE, 0.8), T.box(48, 43, 40, 4, PLATE, 0.8)]));   // each set on its own base
    // the motor: finned frame, end bells, terminal box, feet
    kids.push(on([T.box(17, cy - 2, 8, 4, STEEL, 0.5), T.box(4, 40, 5, 3.5, DARK), T.box(12, 40, 5, 3.5, DARK), T.box(6, cy - 13, 8, 4.5, PLATE, 0.8), T.box(2, cy - 9, 17, 19, T.round(cy - 9, cy + 10, false, true), 2),
      [6, 9, 12, 15].map(function (x) { return h('path', { d: 'M' + x + ',' + (cy - 7) + ' V' + (cy + 8), stroke: '#22303a', strokeWidth: 1 }); })]));
    // the turbine: a casing that widens to its exhaust, on a pedestal
    kids.push(on([T.box(62, cy - 2, 8, 4, STEEL, 0.5), T.box(73, 38, 8, 5.5, DARK), T.path('M69,' + (cy - 5) + ' L83,' + (cy - 12) + ' V' + (cy + 11) + ' L69,' + (cy + 5) + ' Z', T.round(cy - 12, cy + 11, false, true)),
      [73, 77].map(function (x) { return h('path', { d: 'M' + x + ',' + (cy - 6 - (x - 73) * 0.5) + ' V' + (cy + 6 + (x - 73) * 0.4), stroke: '#22303a', strokeWidth: 1.1 }); }), T.box(83, cy - 13, 3, 25, STEEL, 0.8)]));
    set.forEach(function (q) {
      var vanes = [0, 72, 144, 216, 288].map(function (a) { return h('path', { d: 'M0,-1.6 C-2.6,-3 -4.4,-4.4 -5,-6 C-2.6,-6.6 -0.4,-5.4 1.2,-2 Z', transform: 'rotate(' + a + ')' }); });
      var wheel = h('g', { 'class': 'pm-wheel', fill: '#7d92a0', style: { transformBox: 'view-box', transformOrigin: '0 0' } }, vanes);
      // one piece from the wheel to the flange: the outlet, 6 px beside the shaft, leaves along the casing's edge (as comp_pump.js)
      var body = function (r, hw) { var i = 6 - hw, m = q.m; return 'M' + (q.x - m * r) + ',' + (cy - 12) + ' V' + cy + ' A' + r + ' ' + r + ' 0 1 ' + (m > 0 ? 0 : 1) + ' ' + (q.x - m * i) + ',' + (cy - Math.sqrt(r * r - i * i)).toFixed(2) + ' V' + (cy - 12); };
      var fluid = h('path', { d: body(R - 1, 2), fill: '#2a6fb8', stroke: EDGE, strokeWidth: 0.8 });
      kids.push(h('path', { d: body(R + 1.6, 4.4) + ' Z', fill: '#4a5e6c', stroke: HI, strokeWidth: 0.9, strokeLinejoin: 'round' }), T.box(q.x - 5, 39, 10, 4.5, '#4a5e6c'), fluid,
        h('g', { transform: 'translate(' + q.x + ' ' + cy + ') scale(' + q.m + ' 1)' }, wheel), h('circle', { cx: q.x, cy: cy, r: 1.9, fill: '#c4d3dc', stroke: EDGE, strokeWidth: 0.7 }));
      wheels.push({ el: wheel, fluid: fluid, on: null });
    });
    kids.push(T.flange(x0, 0, 4), T.flange(x0, cy - 12, 4), T.flange(set[1].x + 6, cy - 12, 4));
    kids.push(T.box(X + 40, 46, 8, 5, DARK), T.panel(0, 50, T.W, T.H - 50));
    return T.done(kids, [T.title(8, 53)], function (p) {
      var c = T.S.phaseTempColor('water', p.temp == null ? 40 : p.temp).bore;
      [p.motor, p.turbine].forEach(function (on, i) {
        var w = wheels[i]; on = !!on;
        if (w.c !== c) { w.c = c; w.fluid.setAttribute('fill', c); }
        if (on === w.on) return;
        w.on = on;
        w.el.setAttribute('data-turning', on ? '1' : '0');
        w.el.__animSym = 5;
        w.el.style.animation = on ? 'pmSpin 1s linear infinite' : '';
        w.el.setAttribute('fill', on ? '#d5e2ea' : '#7d92a0');
      });
    });
  } };

  RD.BoardComps['Refueling Water Tank'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, up = cfg.ports[0].id === 'ptms3x17rrim' ? cfg.ports[0] : cfg.ports[1], side = up === cfg.ports[0] ? cfg.ports[1] : cfg.ports[0], y = side.off, X = 82, w = 73, H = cfg.bare ? T.H : 130; T.face = w;   // bare (the phone): as tall as its box
    if (cfg.sides) {   // both suction lines leave the tank's side, each at its own nozzle, straight to its pump (the card board)
      w = T.W;
      return T.done([T.path('M0,15 Q' + w / 2 + ',1 ' + w + ',15 Z', T.round(0, w), { stroke: HI, strokeWidth: 0.9 }), T.box(w / 2 - 4, 3.5, 8, 4.5, PLATE, 1), T.box(0, 15, w, T.H - 19, T.round(0, w, true), 0.5, { stroke: HI, strokeWidth: 0.9 }),
        T.box(-1, 14, w + 2, 3, STEEL, 0.6), T.box(-3, T.H - 4.5, w + 6, 4.5, PLATE, 0.8), T.K.flange({ x: w, y: up.off, angle: 0, d: 4 }), T.K.flange({ x: w, y: side.off, angle: 0, d: 4 })], [T.title(6, 28, 11, '0.04em')]);
    }
    var kids = [T.run('~' + side.id, [[T.W, y], [X, y]], 4), T.run('~' + up.id, [[up.off, 0], [up.off, y], [X, y], [X, H - 11], [w - 1, H - 11]], 4),
      T.path('M0,24 Q' + w / 2 + ',10 ' + w + ',24 Z', T.round(0, w), { stroke: HI, strokeWidth: 0.9 }), T.box(w / 2 - 4, 12.5, 8, 4.5, PLATE, 1),
      T.box(0, 24, w, H - 28, T.round(0, w, true), 0.5, { stroke: HI, strokeWidth: 0.9 }),
      T.box(-1, 23, w + 2, 3, STEEL, 0.6), T.box(-3, H - 4.5, w + 6, 4.5, PLATE, 0.8), T.flange(w + 1.5, H - 11, 4, true), T.flange(up.off, 0, 4), T.flange(T.W, y, 4, true)];
    return T.done(kids, [T.title(6, 28, 11, '0.04em')]);
  } };

  RD.BoardComps['Volume Control Tank'] = { build: function (cfg, env) {
    var T = shop(cfg, env), out = cfg.ports[0].id === 'ptmrqtdq8ikl' ? cfg.ports[0] : cfg.ports[1], inn = out === cfg.ports[0] ? cfg.ports[1] : cfg.ports[0];
    var x = out.off + 9, w = inn.off - 10 - x, m = x + w / 2, H = cfg.bare ? T.H : 105; T.face = x + w;
    var kids = [T.run('~' + out.id, [[out.off, 0], [out.off, H - 7], [m, H - 7], [m, H - 17]], 4), T.run('~' + inn.id, [[inn.off, 0], [inn.off, 24], [x + w - 1, 24]], 4),
      T.box(x + 8, H - 21, 6, 20, DARK), T.box(x + w - 14, H - 21, 6, 20, DARK), T.box(x + 5, H - 3, 12, 3, PLATE), T.box(x + w - 17, H - 3, 12, 3, PLATE),
      T.path(T.vessel(x, 3, w, H - 18, 11), T.round(x, x + w, true), { stroke: HI, strokeWidth: 0.9 }), T.box(x - 1, 13, w + 2, 2.6, STEEL, 0.5), T.box(x - 1, H - 27.5, w + 2, 2.6, STEEL, 0.5),
      T.flange(x + w + 1.5, 24, 4, true), T.flange(m, H - 14, 4), T.flange(out.off, 0, 4), T.flange(inn.off, 0, 4)];
    return T.done(kids, [T.title(x + 6, 15.5, 10, '0.06em')]);
  } };

  RD.BoardComps['Accumulator'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, P = cfg.ports[0], x = P.off - 45, w = 32, top = 1, bot = 57, m = x + w / 2, i0 = top + 3, i1 = bot - 3;
    var inner = T.vessel(x + 3, i0, w - 6, i1 - i0, 9), water = h('rect', { 'data-role': 'acc-water', x: x, y: i1, width: w, height: 0, fill: '#2a6fb8' }), line = h('line', { 'data-role': 'acc-surface', x1: x, x2: x + w, stroke: '#cfe6f5', strokeWidth: 1.4 });
    var kids = [T.run('~' + P.id, [[P.off, 0], [P.off, 63.5], [m, 63.5], [m, bot - 2]], 4),
      T.box(x + 3, 50, 4, 18, DARK), T.box(x + w - 7, 50, 4, 18, DARK),
      T.path(T.vessel(x, top, w, bot - top, 12), T.round(x, x + w), { stroke: HI, strokeWidth: 1 }), T.path(inner, '#3d4b56'),
      h('g', { clipPath: T.clip(inner), 'data-no-outline': '1' }, water, line),
      T.box(m - 3, top - 2.5, 6, 4, STEEL, 0.8), T.flange(m, bot + 1, 4), T.flange(P.off, 0, 4), cfg.bare ? null : T.box(x - 9, 40, 9, 3, STEEL) /* what holds the reading panel */, T.panel(0, 19, x - 8, T.H - 19)];
    T.face = x - 8;
    var key = null, col = null;
    return T.done(kids, [T.title(8, 22)], function (p) {
      var f = Math.max(0, Math.min(1, (p.fill == null ? 100 : p.fill) / 100)) * RATED_FILL, y = (i1 - (i1 - i0) * f).toFixed(1), c = T.S.phaseTempColor('water', p.temp == null ? 49 : p.temp).bore;
      if (y !== key) { key = y; water.setAttribute('y', y); water.setAttribute('height', (i1 - y).toFixed(1)); line.setAttribute('y1', y); line.setAttribute('y2', y); if (f > 0) line.removeAttribute('display'); else line.setAttribute('display', 'none'); }
      if (c !== col) { col = c; water.setAttribute('fill', c); }
    });
  } };
})();
