/* comp_atmospheric_dump.js — the atmospheric dump valve (ADV): a spring-bonnet relief valve standing on the
 * main steam pipe, venting to the air on its left.
 *
 * Owner, 2026-12-22: "Can we replace the secondary relief valve with one like the relief valve on the PZR?
 * This will remove the valve before the relief valve. You could but the valve above the pipe." One drawing
 * replaces the octagonal throttling valve and the silencer horn that hung under the pipe (#371). It is the
 * PORV's family (comp_porv.js: cut body, inlet up to the seat, disc on its stem, spring bonnet, cap), at the
 * PORV's own body size, with a short bonnet because only 36 px stand between the pipe and the gauge row.
 *
 * update({ openFrac, flowing, contents, temp }) — `flowing: false` is a lifted valve with no steam behind it: the disc is up,
 * no light and no plume. Left out, an open valve passes. It is a THROTTLING valve, 0 to 1:
 *   the disc lifts off the seat, the spring closes up and the stem rises through the cap, all in step with
 *   openFrac; the plume grows with it and points LEFT, out of the vent (owner, 2026-12-23: "Make the exhaust from the SG
 *   relief valve come out pointing left so its more obvious its activated"); the lit body is board_h.js reliefLit. Shut (2 % or less, the board's own flow gate) it vents
 *   nothing and the outlet is dark. The inlet holds the steam line's colour throughout.
 * Art only: no click (it is worked from its card), like the two parts it replaces.
 * viewBox units: 2.5 to a board px. The inlet flange stands on the steam tee's upward branch.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Atmospheric Dump'] = { build: build };

  var CYAN = '#4fe3ff';
  var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', EMPTY = '#0b141b', STEEL = '#7d92a0';
  var CX = 60, VX = 17, VY = 65.5, LIFT = 10;   // valve axis, vent lip, vent axis, full lift

  function ensureStyles() {
    if (document.getElementById('bd-adv-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-adv-styles';
    // a puff leaves the vent, widens and thins as it goes; how far it goes is set per opening (--adv-dx)
    s.textContent =
      '@keyframes advPuff{0%{transform:translate(0,0) scale(0.45);opacity:0}' +
      '18%{opacity:0.7}60%{opacity:0.36}' +
      '100%{transform:translate(var(--adv-dx,-30px),var(--adv-dy,0px)) scale(1.5);opacity:0}}';
    (document.head || document.documentElement).appendChild(s);
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h, K = env.StdPipe.createKit(h);
    var fluidKey = cfg.fluid || 'steam', psize = cfg.psize || 'small', d = (K.SIZES && K.SIZES[psize]) || 4;
    var st = { openFrac: 0, flowing: true, contents: cfg.contents || 'steam', temp: cfg.temp != null ? cfg.temp : 270 };
    var gPuff = RD.BoardH.softGlow(env.uid('advPuff'), '#dfe8ee');

    /* ---- plume: a standing cloud (its size IS the opening, with motion off too) and puffs climbing through it ---- */
    var cloud = [0.1, 0.36, 0.62, 0.86].map(function (q) {
      return { at: q, el: h('ellipse', { 'data-role': 'adv-cloud', cx: VX, cy: VY, rx: 1, ry: 1, fill: gPuff.paint }) };
    });
    var jetId = env.uid('advJet'), jetStops = [0.95, 0.5, 0].map(function (o, i) { return h('stop', { offset: i / 2, stopColor: '#e8eff3', stopOpacity: o }); });
    var jetGrad = h('linearGradient', { id: jetId, gradientUnits: 'userSpaceOnUse', x1: VX, y1: VY, x2: 0, y2: VY }, jetStops);
    var jet = h('path', { 'data-role': 'adv-jet', d: '', fill: 'url(#' + jetId + ')' });   // the steam leaving the lip: narrow and bright there, wide and thin at its end
    var puffs = [], NPUFF = 5;
    for (var i = 0; i < NPUFF; i++) {
      puffs.push(h('ellipse', { cx: VX - 4, cy: VY + (i % 3 - 1) * 2.5, rx: 8 + (i % 3) * 1.5, ry: 7 + (i % 2) * 1.5, fill: gPuff.paint,
        style: { transformBox: 'fill-box', transformOrigin: '50% 50%', opacity: 0 } }));
    }
    var plumeG = h('g', { 'data-role': 'adv-plume', style: { display: 'none', pointerEvents: 'none' } }, jet, cloud.map(function (c) { return c.el; }), puffs);

    var litG = RD.BoardH.reliefLit(h, [[37, 51, 46, 33, 4], [47, 19, 26, 26, 2]]);
    /* ---- body: inlet from below, seat, outlet through the left wall into a short open vent pipe ---- */
    var body = h('rect', { 'data-relief-body': '1', x: 37, y: 51, width: 46, height: 33, rx: 4, fill: CUT, stroke: CUTHI, strokeWidth: 2.4, style: { transition: 'stroke 0.4s ease' } });
    var outlet = h('path', { 'data-role': 'adv-outlet', d: 'M37,58 H74 V73 H37 Z', fill: EMPTY, stroke: EDGE, strokeWidth: 1.6 });
    var inlet = h('rect', { 'data-role': 'adv-inlet', x: CX - 6, y: 73, width: 12, height: 17, fill: EMPTY, stroke: EDGE, strokeWidth: 1.6 });
    var ventG = h('g', null), ventBore = null;   // the board's own pipe, so it is the PORV tailpipe's size
    /* ---- disc and stem: down on the seat when shut ---- */
    var stem = h('rect', { x: CX - 2, y: 11, width: 4, height: 19, fill: '#c4d3dc', stroke: EDGE, strokeWidth: 0.8 });
    var disc = h('rect', { 'data-role': 'adv-disc', x: CX - 11, y: 67, width: 22, height: 6, rx: 1.5, fill: '#c4d3dc', stroke: EDGE, strokeWidth: 1.4 });
    var neck = h('rect', { x: CX - 2.5, y: 45, width: 5, height: 24, fill: CUTHI });
    var plug = h('g', { 'data-role': 'adv-plug' }, stem, neck, disc);   // the stem shows over the cap and under the bonnet; the spring hides the rest
    /* ---- spring bonnet ---- */
    var house = h('rect', { x: 47, y: 19, width: 26, height: 26, rx: 2, fill: EMPTY, stroke: CUTHI, strokeWidth: 2.4 });
    var spring = h('path', { 'data-role': 'adv-spring', d: '', fill: 'none', stroke: '#a7b8c3', strokeWidth: 3.4, strokeLinejoin: 'round', strokeLinecap: 'round' });
    var base = h('rect', { x: 40, y: 43, width: 40, height: 8, rx: 1.5, fill: STEEL, stroke: EDGE, strokeWidth: 1.4 });
    var cap = h('rect', { x: 44, y: 14, width: 32, height: 7, rx: 1.5, fill: STEEL, stroke: EDGE, strokeWidth: 1.4 });

    var flangeG = h('g', null), scale = 1;
    function flanges() {   // pipe and flanges keep the board's own thickness at any scale
      var k = scale, at = function (x, y) { return [x * k, y * k]; };
      RD.BoardH.clear(flangeG); RD.BoardH.clear(ventG);
      var vent = K.pipe({ points: [at(38, VY), at(VX, VY)], d: d, fluid: { bore: EMPTY, flow: EMPTY }, flow: false });
      ventBore = vent.childNodes[1];
      ventG.appendChild(h('g', { transform: 'scale(' + (1 / k).toFixed(4) + ')' }, vent));
      flangeG.appendChild(h('g', { transform: 'scale(' + (1 / k).toFixed(4) + ')' }, K.flange({ x: 32 * k, y: VY * k, angle: 0, d: d }), K.flange({ x: CX * k, y: 90 * k, angle: 90, d: d })));
      paint();
    }
    function paint() {
      var open = st.openFrac > 0.02 && st.flowing, fl = K.phaseTempColor(st.contents, st.temp);
      inlet.setAttribute('fill', fl.bore);
      outlet.setAttribute('fill', open ? fl.bore : EMPTY);
      if (ventBore) ventBore.setAttribute('stroke', open ? fl.bore : EMPTY);
    }
    var port = h('circle', { cx: CX, cy: 90, r: 0.75, fill: 'none', 'data-port': 'in', 'data-fluid': fluidKey, 'data-dir': 'down', 'data-size': psize, 'data-out': '0', 'data-active': '0' });
    var svg = h('svg', { viewBox: '0 0 100 90', style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' } },
      h('defs', null, gPuff.def, jetGrad), plumeG, ventG, body, inlet, outlet, plug, house, spring, base, cap, flangeG, litG, port);

    var last = {};
    function apply() {
      var f = Math.max(0, Math.min(1, +st.openFrac || 0)), open = f > 0.02 && st.flowing, up = LIFT * f;
      if (last.f === f && last.o === open && last.c === st.contents && last.t === st.temp) return;
      paint();
      if (last.f !== f || last.o !== open) {
        plug.setAttribute('transform', 'translate(0 ' + (-up).toFixed(2) + ')');
        // the spring stands between the cap and a plate that rides up on the stem
        var y0 = 23, y1 = 42 - up, n = 4, q = [];
        for (var k = 0; k <= n; k++) q.push((k % 2 ? 67 : 53) + ',' + (y0 + (y1 - y0) * k / n).toFixed(2));
        spring.setAttribute('d', 'M' + q.join(' L'));
        body.setAttribute('stroke', open ? CYAN : CUTHI);
        port.setAttribute('data-active', open ? '1' : '0');
        plumeG.style.display = litG.style.display = open ? '' : 'none';
        if (open) {
          // canvas units, 2.5 to a board px: 14 px long just open, 38 px full open, where it stops short of the STEAM tile
          var far = 34 + 60 * f, half = 9 + 17 * f, rise = 8 * f;
          jet.setAttribute('d', 'M' + VX + ',' + (VY - 5) + ' L' + (VX - far) + ',' + (VY - rise - half) + ' Q' + (VX - far * 1.08) + ',' + (VY - rise) + ' ' + (VX - far) + ',' + (VY - rise + half * 0.8) + ' L' + VX + ',' + (VY + 5) + ' Z');
          jetGrad.setAttribute('x2', VX - far);
          cloud.forEach(function (c) {
            var b = half * (0.45 + 0.6 * c.at);
            c.el.setAttribute('cx', (VX - far * c.at).toFixed(2));
            c.el.setAttribute('cy', (VY - rise * c.at).toFixed(2));
            c.el.setAttribute('rx', (b * 1.15).toFixed(2));
            c.el.setAttribute('ry', b.toFixed(2));
            c.el.setAttribute('opacity', (0.95 - 0.5 * c.at).toFixed(3));
          });
        }
        puffs.forEach(function (p, i) {
          // the animation starts once per opening: writing the shorthand or a delay again restarts it (2026-08-06); its pace
          // moves by rate (std_pipe tickAnimations)
          if (!open) { p.style.animation = 'none'; p.__bdDur = 0; return; }
          var dur = (1.5 - 0.5 * f) * (1 + (i % 3) * 0.16);
          p.style.setProperty('--adv-dx', (-(26 + 52 * f)).toFixed(1) + 'px');
          p.style.setProperty('--adv-dy', ((i % 2 ? 1 : -1) * (1 + i % 3) * (0.8 + 1.4 * f) - 8 * f).toFixed(1) + 'px');
          if (!p.__bdDur) {
            p.__bdDur = dur;
            p.style.animation = 'advPuff ' + dur.toFixed(2) + 's linear infinite';
            p.style.animationDelay = (i * dur / NPUFF).toFixed(2) + 's';
          }
          p.__animRate = p.__bdDur / dur;
        });
      }
      last = { f: f, o: open, c: st.contents, t: st.temp };
    }
    flanges(); apply();
    var unwatch = env.StdPipe.watchScale(svg, function (s) { if (Math.abs(s - scale) / s > 0.015) { scale = s; flanges(); } });

    return {
      el: svg,
      update: function (p) {
        if (!p) return;
        if (p.openFrac != null) st.openFrac = p.openFrac;
        if (p.flowing != null) st.flowing = !!p.flowing;
        if (p.contents != null) st.contents = p.contents;
        if (p.temp != null) st.temp = p.temp;
        apply();
      },
      destroy: function () { if (unwatch) { unwatch(); unwatch = null; } }
    };
  }
})();
