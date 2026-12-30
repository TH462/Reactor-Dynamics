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

  /* NO FEET ON THE NEW BOARD (owner, 2026-12-28: "some diagram pieces have feet or mounting blocks. i think we should remove these."): its vessels end in their own underside. The classic board keeps them to the pixel */
  function feet() { return !(RD.BoardChoice && !RD.BoardChoice.classic); }
  function foot(h, a) { return feet() ? h('g', { 'data-role': 'foot' }, a) : null; }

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
    if (cfg.through) {   // in level on the right, over both beds and down through them, out level on the left: one way, no pipe back over it
      var over = cfg.through === 'top', y0 = over ? 6 : IN, y1 = OUT; if (!over) IN = T.W; top = y0 + 6; bot = y1 - 4.5;   // 'top': from above, straight into the second bed and along to the first
      if (over) kids.push(T.run(pin, [[IN, 0], [IN, y0], [xs[0], y0], [xs[0], top + 3]], 8), T.run(pin, [[IN, y0 + 2.4], [IN, top + 3]], 5, y0));
      else kids.push(T.run(pin, [[IN, y0], [xs[0], y0], [xs[0], top + 3]], 8), T.run(pin, [[xs[1], y0 + 2.4], [xs[1], top + 3]], 5, IN - xs[1]));
      kids.push(T.run(pout, [[0, y1], [xs[1], y1], [xs[1], bot - 3]], 8), T.run(pout, [[xs[0], y1 - 2.4], [xs[0], bot - 3]], 5, xs[0]));
    } else {
    if (Math.abs(xs[1] - IN) > 1) {   // a header over both beds, the pipe joined to it from above, bore to bore
      var riser = T.run(pin, [[IN, 0], [IN, 5]], 8); xs.forEach(function (x) { kids.push(T.run(pin, [[IN, 6], [x, 6], [x, top + 3]], 5, 6)); }); kids.push(riser);
    } else kids.push(T.run(pin, [[IN, 0], [IN, top + 3]], 8), T.run(pin, [[IN - 2.4, 6], [xs[0], 6], [xs[0], top + 3]], 5, 8.4));
    kids.push(T.run(pout, [[OUT, 0], [OUT, 51.5], [xs[1], 51.5], [xs[1], bot - 3]], 8), T.run(pout, [[xs[0], 49.1], [xs[0], bot - 3]], 5, 51.5 + Math.abs(xs[0] - OUT)));
    }
    xs.forEach(function (x) {
      var o = T.vessel(x - w / 2, top, w, bot - top, 8), inner = T.vessel(x - w / 2 + 3, top + 3, w - 6, bot - top - 6, 6), beads = [], i;
      // one stroke of round dots a colour, not 26 circles: the lines beside them move, so the bed is drawn again in every paint
      ['#c39a56', '#8c6a36'].forEach(function (c, k) { var p = ''; for (i = 0; i < 26; i++) if (!(i % 3) === !!k) p += 'M' + (x - 10 + (i * 7 % 21)) + ',' + (top + 16 + (i * 5 % 15)) + ' h0.01 '; beads.push(h('path', { d: p, fill: 'none', stroke: c, strokeWidth: 2.6, strokeLinecap: 'round' })); });
      kids.push(T.path(o, T.round(x - w / 2, x + w / 2), { stroke: HI, strokeWidth: 1 }), T.path(inner, INNER),
        h('g', { clipPath: T.clip(inner), 'data-no-outline': '1' }, h('rect', { 'data-role': 'polisher-water', x: x - w / 2, y: top, width: w, height: 15, fill: '#2a6fb8' }), h('rect', { x: x - w / 2, y: top + 15, width: w, height: 20, fill: '#a57f43' }), beads),
        T.box(x - w / 2 - 1.5, top + 9, w + 3, 3, PLATE, 0.5));
    });
    var W8 = null, water = [];
    var c = T.done(kids, null, function (p) {
      var f = T.S.phaseTempColor('water', p.temp == null ? 30 : p.temp).bore;
      if (f !== W8) { W8 = f; if (!water.length) water = [].slice.call(c.el.querySelectorAll('[data-role="polisher-water"]')); water.forEach(function (e) { e.setAttribute('fill', f); }); }
    });
    return c;
  } };

  /* AUXILIARY FEED: A TANK, A PUMP, A PIPE (owner, 2026-12-26: "i think all i want to convey is that its a source of make up water for the steam generator and not
   * go into how it gets there."). The plant has two pumps, one of them driven by steam; the wheel turns when either delivers. */
  RD.BoardComps['AFW Pumps'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, id = '~ptmrqtdx1sos', x0 = cfg.ports[0].off, cy = 30, R = 9, X = x0 + 6, t0 = x0 + 23, t1 = t0 + 25, kids = [];
    var inner = T.vessel(t0 + 2.4, 5.4, t1 - t0 - 4.8, 36.2, 4), water = h('rect', { x: t0, y: 11, width: t1 - t0, height: 32, fill: '#2a6fb8' });
    kids.push(T.run(id, [[x0, 0], [x0, cy - 11]], 4),
      foot(T.h, T.box(t0 - 1.5, 43, t1 - t0 + 3, 3.5, PLATE, 0.8)), T.path(T.vessel(t0, 3, t1 - t0, 41, 6), T.round(t0, t1), { stroke: HI, strokeWidth: 1 }), T.path(inner, INNER),
      h('g', { clipPath: T.clip(inner), 'data-no-outline': '1' }, water, h('path', { d: 'M' + t0 + ',11 H' + t1, stroke: '#cfe6f5', strokeWidth: 1.2 })));
    var suck = T.run(id, [[X, cy], [t0 + 3, cy]], 4, 40); kids.push(suck);
    var vanes = [0, 72, 144, 216, 288].map(function (a) { return h('path', { d: 'M0,-1.6 C-2.6,-3 -4.4,-4.4 -5,-6 C-2.6,-6.6 -0.4,-5.4 1.2,-2 Z', transform: 'rotate(' + a + ')' }); });
    var wheel = h('g', { 'class': 'pm-wheel', fill: '#7d92a0', style: { transformBox: 'view-box', transformOrigin: '0 0' } }, vanes);
    // one piece from the wheel to the flange: the outlet, 6 px beside the shaft, leaves along the casing's edge (as comp_pump.js)
    var body = function (r, hw) { var i = 6 - hw; return 'M' + (X - r) + ',' + (cy - 12) + ' V' + cy + ' A' + r + ' ' + r + ' 0 1 0 ' + (X - i) + ',' + (cy - Math.sqrt(r * r - i * i)).toFixed(2) + ' V' + (cy - 12); };
    var fluid = h('path', { d: body(R - 1, 2), fill: '#2a6fb8', stroke: EDGE, strokeWidth: 0.8 });
    kids.push(h('path', { d: body(R + 1.6, 4.4) + ' Z', fill: '#4a5e6c', stroke: HI, strokeWidth: 0.9, strokeLinejoin: 'round' }), foot(T.h, [T.box(X - 5, 39, 10, 4.5, '#4a5e6c'), T.box(X - 8, 43, 16, 3.5, PLATE, 0.8)]), fluid,
      h('g', { transform: 'translate(' + X + ' ' + cy + ')' }, wheel), h('circle', { cx: X, cy: cy, r: 1.9, fill: '#c4d3dc', stroke: EDGE, strokeWidth: 0.7 }),
      T.flange(x0, cy - 12, 4), T.flange(X + R + 3, cy, 4, true), T.panel(0, 50, T.W, T.H - 50));
    var was = null, col = null;
    return T.done(kids, [T.title(8, 53)], function (p) {
      var c = T.S.phaseTempColor('water', p.temp == null ? 40 : p.temp).bore, on = !!(p.motor || p.turbine);
      if (c !== col) { col = c; fluid.setAttribute('fill', c); water.setAttribute('fill', c); }
      if (on === was) return;
      was = on;
      wheel.setAttribute('data-turning', on ? '1' : '0');
      wheel.__animSym = 5;
      wheel.style.animation = on ? 'pmSpin 1s linear infinite' : '';
      wheel.setAttribute('fill', on ? '#d5e2ea' : '#7d92a0');
    });
  } };

  RD.BoardComps['Refueling Water Tank'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, up = cfg.ports[0].id === 'ptms3x17rrim' ? cfg.ports[0] : cfg.ports[1], side = up === cfg.ports[0] ? cfg.ports[1] : cfg.ports[0], y = side.off, X = 82, w = 73, H = cfg.bare ? T.H : 130; T.face = w;   // bare (the phone): as tall as its box
    if (cfg.sides) {   // both suction lines leave the tank's side, each at its own nozzle, straight to its pump (the card board)
      w = T.W;
      return T.done([T.path('M0,15 Q' + w / 2 + ',1 ' + w + ',15 Z', T.round(0, w), { stroke: HI, strokeWidth: 0.9 }), T.box(w / 2 - 4, 3.5, 8, 4.5, PLATE, 1), T.box(0, 15, w, T.H - (feet() ? 19 : 16), T.round(0, w, true), feet() ? 0.5 : 2.5, { stroke: HI, strokeWidth: 0.9 }),
        T.box(-1, 14, w + 2, 3, STEEL, 0.6), foot(T.h, T.box(-3, T.H - 4.5, w + 6, 4.5, PLATE, 0.8))], [T.title(6, 28, 11, '0.04em')]);
    }
    var kids = [T.run('~' + side.id, [[T.W, y], [X, y]], 4), T.run('~' + up.id, [[up.off, 0], [up.off, y], [X, y], [X, H - 11], [w - 1, H - 11]], 4),
      T.path('M0,24 Q' + w / 2 + ',10 ' + w + ',24 Z', T.round(0, w), { stroke: HI, strokeWidth: 0.9 }), T.box(w / 2 - 4, 12.5, 8, 4.5, PLATE, 1),
      T.box(0, 24, w, H - (feet() ? 28 : 25), T.round(0, w, true), feet() ? 0.5 : 2.5, { stroke: HI, strokeWidth: 0.9 }),
      T.box(-1, 23, w + 2, 3, STEEL, 0.6), foot(T.h, T.box(-3, H - 4.5, w + 6, 4.5, PLATE, 0.8))];
    return T.done(kids, [T.title(6, 28, 11, '0.04em')]);
  } };

  RD.BoardComps['Volume Control Tank'] = { build: function (cfg, env) {
    var T = shop(cfg, env), out = cfg.ports[0].id === 'ptmrqtdq8ikl' ? cfg.ports[0] : cfg.ports[1], inn = out === cfg.ports[0] ? cfg.ports[1] : cfg.ports[0];
    if (cfg.through) {   // in level at its left end, out under it (the new desktop board): the loop reads as letdown, tank, charging
      var x1 = 8, w1 = T.W - 16, b1 = T.H - 8, c1 = x1 + w1 / 2; T.face = x1 + w1;
      return T.done([T.run('~' + inn.id, [[0, inn.off], [x1 + 3, inn.off]], 4), T.run('~' + out.id, [[out.off, T.H], [out.off, b1 - 3]], 4),
        T.path(T.vessel(x1, 2, w1, b1 - 2, 11), T.round(x1, x1 + w1, true), { stroke: HI, strokeWidth: 0.9 }), T.box(x1 - 1, 12, w1 + 2, 2.6, STEEL, 0.5), T.box(x1 - 1, b1 - 12.5, w1 + 2, 2.6, STEEL, 0.5)], [T.title(x1 + 6, 15.5, 10, '0.06em')]);
    }
    if (cfg.upright) {   // in at the top, out at the bottom, as the drawings of the real system have it
      var w2 = T.W - 2, b2 = T.H - 4; T.face = 1 + w2;
      return T.done([T.run('~' + inn.id, [[inn.off, 0], [inn.off, 7]], 4), T.run('~' + out.id, [[out.off, T.H], [out.off, b2 - 3]], 4),
        T.path(T.vessel(1, 4, w2, b2 - 4, 10), T.round(1, 1 + w2), { stroke: HI, strokeWidth: 0.9 })], [T.title(7, 22, 10, '0.06em')]);   // no seams: its name takes three lines
    }
    var x = out.off + 9, w = inn.off - 10 - x, m = x + w / 2, H = cfg.bare ? T.H : 105; T.face = x + w;
    var kids = [T.run('~' + out.id, [[out.off, 0], [out.off, H - 7], [m, H - 7], [m, H - 17]], 4), T.run('~' + inn.id, [[inn.off, 0], [inn.off, 24], [x + w - 1, 24]], 4),
      foot(T.h, [T.box(x + 8, H - 21, 6, 20, DARK), T.box(x + w - 14, H - 21, 6, 20, DARK), T.box(x + 5, H - 3, 12, 3, PLATE), T.box(x + w - 17, H - 3, 12, 3, PLATE)]),
      T.path(T.vessel(x, 3, w, H - 18, 11), T.round(x, x + w, true), { stroke: HI, strokeWidth: 0.9 }), T.box(x - 1, 13, w + 2, 2.6, STEEL, 0.5), T.box(x - 1, H - 27.5, w + 2, 2.6, STEEL, 0.5)];
    return T.done(kids, [T.title(x + 6, 15.5, 10, '0.06em')]);
  } };

  RD.BoardComps['Accumulator'] = { build: function (cfg, env) {
    var T = shop(cfg, env), h = T.h, P = cfg.ports[0], x = P.off - 45, w = 32, top = 1, bot = 57, m = x + w / 2, i0 = top + 3, i1 = bot - 3;
    var inner = T.vessel(x + 3, i0, w - 6, i1 - i0, 9), water = h('rect', { 'data-role': 'acc-water', x: x, y: i1, width: w, height: 0, fill: '#2a6fb8' }), line = h('line', { 'data-role': 'acc-surface', x1: x, x2: x + w, stroke: '#cfe6f5', strokeWidth: 1.4 });
    var kids = [T.run('~' + P.id, [[P.off, 0], [P.off, 63.5], [m, 63.5], [m, bot - 2]], 4),
      foot(T.h, [T.box(x + 3, 50, 4, 18, DARK), T.box(x + w - 7, 50, 4, 18, DARK)]),
      T.path(T.vessel(x, top, w, bot - top, 12), T.round(x, x + w), { stroke: HI, strokeWidth: 1 }), T.path(inner, '#3d4b56'),
      h('g', { clipPath: T.clip(inner), 'data-no-outline': '1' }, water, line),
      T.box(m - 3, top - 2.5, 6, 4, STEEL, 0.8), cfg.bare ? null : T.box(x - 9, 40, 9, 3, STEEL) /* what holds the reading panel */, T.panel(0, 19, x - 8, T.H - 19)];
    T.face = x - 8;
    var key = null, col = null;
    return T.done(kids, [T.title(8, 22)], function (p) {
      var f = Math.max(0, Math.min(1, (p.fill == null ? 100 : p.fill) / 100)) * RATED_FILL, y = (i1 - (i1 - i0) * f).toFixed(1), c = T.S.phaseTempColor('water', p.temp == null ? 49 : p.temp).bore;
      if (y !== key) { key = y; water.setAttribute('y', y); water.setAttribute('height', (i1 - y).toFixed(1)); line.setAttribute('y1', y); line.setAttribute('y2', y); if (f > 0) line.removeAttribute('display'); else line.setAttribute('display', 'none'); }
      if (c !== col) { col = c; water.setAttribute('fill', c); }
    });
  } };

  /* THE TWO HEAT EXCHANGERS OF THE 1.13 BOARD (owner, 2026-12-28: "now we have a tank and water that mysteriously heats up at the pump"; "could we add a feedwater heater ... I dont think we need to show the steam pipe going to the
   * heater."). Both cut open: water passes through in a tube and changes its colour on the way, and what heats it stands round the tube. The colours at each end are those of the pipe bolted there, so the drawing cannot say anything
   * the plant does not. Every tube is drawn in two halves, each carrying on the marks of its own pipe; on one level line they meet in step.
   *   Regenerative Heat Exchanger   letdown in the shell, charging in the tube, the other way: "with letdown flow on the shell side and charging flow through the tubes" (WTSM 4.1, ML11223A214)
   *   Feedwater Heater              steam from the turbine round the tube, its water at the bottom. One for the train ahead of the feed pumps (Ginna UFSAR 10.4.4.3, ML20339A040) */
  function exchanger(cfg, env) {
    var h = env.h, S = env.StdPipe, K = S.createKit(h), id = env.uid('hx'), W = cfg.width, H = cfg.height, ends = {}, E = { h: h, W: W, H: H, id: id };
    E.line = function (d, c, w, more) { return h('path', Object.assign({ d: d, fill: 'none', stroke: c, strokeWidth: w }, more)); };
    E.grad = function (n, a, b) { var st = [0, 1].map(function (o) { return h('stop', { offset: o, stopColor: INNER }); }); return { def: h('linearGradient', { id: id + n, gradientUnits: 'userSpaceOnUse', x1: a, x2: b, y1: 0, y2: 0 }, st), url: 'url(#' + id + n + ')', set: function (i, c) { st[i].setAttribute('stop-color', c); } }; };
    /* the marks of the pipe at port n, on along pts (from the port inward); paint(state): what else takes its colour */
    E.end = function (n, pts, d, paint) { var many = typeof pts[0][0] !== 'number' ? pts : [pts]; ends[n] = { paint: paint, lines: [] }; return h('g', null, many.map(function (pts) { var f = K.flowLine({ points: pts, d: d, fluid: { bore: '#000000', flow: '#000000' } }), g = h('g', null, f); S.dress(f, { phase: 'water', temp: 20, v: 0, moving: false }); ends[n].lines.push([f, pts, Math.abs(pts[0][0] - many[0][0][0])]); if (!ends[n].flow) ends[n].flow = f; return g; })); };
    E.port = function (n, x, y, dir, size, out) { return h('circle', { cx: x, cy: y, r: 0.75, fill: 'none', 'data-port': n, 'data-dir': dir, 'data-size': size, 'data-out': out ? '1' : '0' }); };
    E.shell = function (rx) {   // the steel round it, lit from above, its two ends' flanges
      return [h('defs', null, h('linearGradient', { id: id + 'St', x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#5f7482'], ['.22', '#8a9fad'], ['.6', '#566975'], ['1', '#2c3b46']].map(function (q) { return h('stop', { offset: q[0], stopColor: q[1] }); }))),
        h('rect', { x: 0.6, y: 0.6, width: W - 1.2, height: H - 1.2, rx: rx, fill: 'url(#' + id + 'St)', stroke: HI, strokeWidth: 1 })];
    };
    E.done = function (kids, update, through) {   // through: port -> [the port its water leaves by, px between the two], for a passage that is not one straight line
      var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, 'data-machine': cfg.comp, style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', display: 'block' } }, kids);
      return { el: h('div', { style: { position: 'absolute', inset: 0 } }, svg), update: update || function () {}, destroy: function () {}, through: through,
        legEls: function (n) { return ends[n]; },
        joinPipe: function (n, j) { var q = ends[n]; if (!q) return false; q.key = ''; q.lines.forEach(function (l) { S.seat(l[0], l[1], j, l[2]); }); },
        paintLeg: function (n, s) { var q = ends[n]; if (!q) return; var k = JSON.stringify(s); if (q.key === k) return; q.key = k; if (q.was !== s.bore) { q.was = s.bore; q.paint(s); } q.lines.forEach(function (l) { S.follow(l[0], s); }); } };
    };
    return E;
  }
  RD.BoardComps['Regenerative Heat Exchanger'] = { build: function (cfg, env) {
    var E = exchanger(cfg, env), h = E.h, W = E.W, H = E.H, y = cfg.tubeY, xa = cfg.letIn, xb = cfg.letOut, m = W / 2, L = 7.5, let_ = E.grad('L', xa, xb), chg = E.grad('C', W - 9, 9);
    var steel = function (x) { return [E.line('M' + x + ',0 V4', '#5d7383', 6.4), E.line('M' + x + ',0 V4', EDGE, 4.8)]; }, bore = [xa, xb].map(function (x) { return E.line('M' + x + ',0 V5', INNER, 4); });
    return E.done([h('defs', null, let_.def, chg.def), E.shell(6), steel(xa), steel(xb),
      h('rect', { 'data-role': 'hx-shell', x: 6, y: 3.6, width: W - 12, height: H - 7.2, rx: 3, fill: let_.url, stroke: EDGE, strokeWidth: 0.9 }), bore,
      E.end('let-in', [[xa, 0], [xa, L], [m, L]], 4, function (s) { let_.set(0, s.bore); bore[0].setAttribute('stroke', s.bore); }), E.end('let-out', [[xb, 0], [xb, L], [m, L]], 4, function (s) { let_.set(1, s.bore); bore[1].setAttribute('stroke', s.bore); }),
      E.line('M0,' + y + ' H' + W, EDGE, 7.4), E.line('M0,' + y + ' H' + W, '#8ea4b3', 6.2), E.line('M0,' + y + ' H' + W, EDGE, 4.8), E.line('M0,' + y + ' H' + W, chg.url, 4, { 'data-role': 'hx-tube' }),
      E.end('chg-in', [[W, y], [m, y]], 4, function (s) { chg.set(0, s.bore); }), E.end('chg-out', [[0, y], [m, y]], 4, function (s) { chg.set(1, s.bore); }),
      E.port('chg-in', W, y, 'right', 'small', false), E.port('chg-out', 0, y, 'left', 'small', true), E.port('let-in', xa, 0, 'up', 'small', false), E.port('let-out', xb, 0, 'up', 'small', true)], null, { 'let-in': ['let-out', 2 * L + xb - xa], 'let-out': ['let-in', 2 * L + xb - xa] });
  } };
  RD.BoardComps['Feedwater Heater'] = { build: function (cfg, env) {
    var E = exchanger(cfg, env), h = E.h, W = E.W, H = E.H, y = cfg.tubeY, m = W / 2, IN = 3.4, X = 11, x1 = W - X, c = E.grad('T', x1 - 1, X + 1), B = H - IN, tubes = [0, -1, 1].map(function (k) { return y + k * (y - IN - 5.4); }), steam = env.StdPipe.STEAM, was = null;
    /* a head of water at each end, tubes between them through the steam. The marks go down every tube, each a twin of the middle one's */
    var room = h('rect', { 'data-role': 'heater-steam', x: X, y: IN, width: W - 2 * X, height: H - 2 * IN, fill: INNER }), pool = h('rect', { x: X, y: B - 2.4, width: W - 2 * X, height: 2.4, fill: '#2f9fd0', style: { display: 'none' } });
    var heads = [h('path', { d: 'M' + x1 + ',' + IN + ' H' + (W - 6.5) + ' Q' + (W - IN) + ',' + IN + ' ' + (W - IN) + ',' + (IN + 3) + ' V' + (B - 3) + ' Q' + (W - IN) + ',' + B + ' ' + (W - 6.5) + ',' + B + ' H' + x1 + ' Z', fill: INNER }), h('path', { d: 'M' + X + ',' + IN + ' H6.5 Q' + IN + ',' + IN + ' ' + IN + ',' + (IN + 3) + ' V' + (B - 3) + ' Q' + IN + ',' + B + ' 6.5,' + B + ' H' + X + ' Z', fill: INNER })];
    var stub = [['M' + (W - 5) + ',' + y + ' H' + W, 0], ['M0,' + y + ' H5', 1]].map(function (q) { return { wall: E.line(q[0], EDGE, 9.2), bore: E.line(q[0], INNER, 8) }; }), out = tubes.map(function (t) { return [E.line('M' + X + ',' + t + ' H' + x1, EDGE, 5.4), E.line('M' + X + ',' + t + ' H' + x1, c.url, 4.2, { 'data-role': 'hx-tube' })]; });
    function to(i) { return function (s) { c.set(i, s.bore); heads[i].setAttribute('fill', s.bore); stub[i].bore.setAttribute('stroke', s.bore); }; }
    return E.done([h('defs', null, c.def), E.shell(7), room, pool, heads, h('rect', { x: IN, y: IN, width: W - 2 * IN, height: H - 2 * IN, rx: 3, fill: 'none', stroke: EDGE, strokeWidth: 0.9 }), stub[0].wall, stub[1].wall, stub[0].bore, stub[1].bore, out,
      [X, x1].map(function (x) { return E.line('M' + x + ',' + IN + ' V' + (y - 4) + ' M' + x + ',' + (y + 4) + ' V' + B, '#8ea4b3', 1.6); }),
      E.end('in', tubes.map(function (t, i) { return [[W - (i ? 5 : 0), t], [m, t]]; }), 5, to(0)), E.end('out', tubes.map(function (t, i) { return [[i ? 5 : 0, t], [m, t]]; }), 5, to(1)),
      E.port('in', W, y, 'right', 'medium', false), E.port('out', 0, y, 'left', 'medium', true)], function (p) {
      var on = !!p.on; if (on === was) return; was = on; room.setAttribute('fill', on ? steam : INNER); pool.style.display = on ? '' : 'none'; room.setAttribute('data-steam', on ? '1' : '0');
    });
  } };
})();
