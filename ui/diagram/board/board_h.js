/* board_h.js — minimal hyperscript for the PWR board renderer.
 *
 * The design components (inbox/design_import/*.dc.html) build their SVG through
 * React.createElement(tag, props, ...children). RD.BoardH.h is a drop-in
 * signature-compatible factory that creates real DOM nodes instead, so the
 * ported component code keeps its geometry verbatim. StdPipe.createKit(h)
 * receives this same h.
 *
 * Supported prop conventions (the subset the design sources use):
 *   - key            ignored (no vdom)
 *   - className      -> class attribute
 *   - style          object (camelCase) or string
 *   - onXxx          -> addEventListener('xxx')
 *   - ref            callback ref, called with the created element
 *   - SVG camelCase  strokeWidth -> stroke-width etc., with a preserve list for
 *                    genuinely camelCase SVG attributes (viewBox, stdDeviation…)
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SVG_TAGS = {};
  ('svg g path rect circle ellipse line polyline polygon text tspan defs use symbol marker ' +
   'linearGradient radialGradient stop clipPath mask pattern image filter ' +
   'feGaussianBlur feOffset feMerge feMergeNode feBlend feColorMatrix feComposite ' +
   'feFlood feDropShadow foreignObject animate animateTransform').split(' ').forEach(function (t) { SVG_TAGS[t] = 1; });

  // SVG attributes that must keep their camelCase spelling.
  var PRESERVE = {};
  ('viewBox preserveAspectRatio gradientUnits gradientTransform spreadMethod ' +
   'patternUnits patternContentUnits patternTransform clipPathUnits maskUnits ' +
   'maskContentUnits filterUnits primitiveUnits stdDeviation baseFrequency ' +
   'numOctaves surfaceScale specularConstant specularExponent diffuseConstant ' +
   'kernelMatrix kernelUnitLength keyPoints keySplines keyTimes lengthAdjust ' +
   'limitingConeAngle markerHeight markerUnits markerWidth pathLength pointsAtX ' +
   'pointsAtY pointsAtZ refX refY repeatCount repeatDur requiredExtensions ' +
   'startOffset systemLanguage tableValues targetX targetY textLength xChannelSelector ' +
   'yChannelSelector zoomAndPan attributeName attributeType calcMode').split(' ').forEach(function (a) { PRESERVE[a] = 1; });

  var ALIAS = { className: 'class', htmlFor: 'for', xlinkHref: 'xlink:href' };

  function kebab(name) {
    return name.replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); });
  }

  // CSS properties whose numeric values are RATIOS or COUNTS, not lengths. Appending 'px'
  // to these produces an invalid declaration that the browser silently drops, so the
  // property falls back to its inherited value and the symptom looks like a layout bug
  // rather than a unit bug: `lineHeight: 1.1` became `1.1px`, which collapsed the vital-tile
  // label to a 1.2px line box and let the reading paint on top of its own caption; every
  // numeric `fontWeight` was dropped the same way, so nothing set that way was ever bold.
  // Same list React maintains, trimmed to what this kit can emit.
  var UNITLESS = {
    opacity: 1, zIndex: 1, lineHeight: 1, fontWeight: 1, zoom: 1, order: 1,
    flex: 1, flexGrow: 1, flexShrink: 1, columnCount: 1, aspectRatio: 1, scale: 1,
    animationIterationCount: 1, gridRow: 1, gridColumn: 1,
    // SVG presentation attributes reachable through style
    fillOpacity: 1, strokeOpacity: 1, stopOpacity: 1, strokeDashoffset: 1, strokeMiterlimit: 1
  };

  function applyStyle(el, style) {
    if (typeof style === 'string') { el.setAttribute('style', style); return; }
    for (var k in style) {
      if (!Object.prototype.hasOwnProperty.call(style, k)) continue;
      var v = style[k];
      if (v == null) continue;
      if (k.indexOf('--') === 0) el.style.setProperty(k, String(v));
      else el.style[k] = (typeof v === 'number' && !UNITLESS[k]) ? v + 'px' : String(v);
    }
  }

  function appendKids(el, kids) {
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c == null || c === false || c === true) continue;
      if (Array.isArray(c)) { appendKids(el, c); continue; }
      if (typeof c === 'string' || typeof c === 'number') { el.appendChild(document.createTextNode(String(c))); continue; }
      if (c && c.el instanceof Node) { el.appendChild(c.el); continue; } // stub() style {el,tip}
      if (c instanceof Node) el.appendChild(c);
    }
  }

  /* The few strong colours of the drawn machines that are neither water nor a status (copper of generator and condenser, the standing blues), quieter as the water is (QUIETER in std_pipe.js). The classic board keeps its own. */
  var TONE = (window.RD || {}).BoardChoice && window.RD.BoardChoice.classic ? {} : { '#a5692f': '#956034', '#d9a066': '#c8976a', '#c39a56': '#b3915a', '#a57f43': '#977747', '#2a6fb8': '#3269a5', '#5b93b8': '#5d8ba9', '#5aa0e6': '#6097d1', '#3d82d8': '#477cc3' };
  function h(tag, props /* , ...children */) {
    var isSvg = SVG_TAGS[tag] === 1;
    var el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
    if (props) {
      for (var k in props) {
        if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
        var v = props[k];
        if (v == null || k === 'key') continue;
        if (k === 'style') { applyStyle(el, v); continue; }
        if (k === 'ref') { if (typeof v === 'function') v(el); continue; }
        if (k.length > 2 && k.charCodeAt(0) === 111 && k.charCodeAt(1) === 110 && k[2] === k[2].toUpperCase()) {
          el.addEventListener(k.slice(2).toLowerCase(), v);
          continue;
        }
        var name = ALIAS[k] || k;
        if (name === 'readOnly') { if (v) el.setAttribute('readonly', ''); continue; }
        if (!isSvg) {
          // HTML: value/checked need property assignment to behave for inputs
          if (name === 'value') { el.value = v; continue; }
          if (name === 'checked') { el.checked = !!v; continue; }
          el.setAttribute(name, v === true ? '' : String(v));
          continue;
        }
        if (!PRESERVE[name] && /[A-Z]/.test(name) && name.indexOf(':') < 0) name = kebab(name);
        el.setAttribute(name, TONE[v] || String(v));
      }
    }
    if (arguments.length > 2) appendKids(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }

  /* SOFT HALO WITHOUT A FILTER (#613 wave 4).
   *
   * The board's component art drew every glow as a solid shape behind an `feGaussianBlur`.
   * MEASURED with tools/perf_trace.js at hot_full_power, 10x, 15 s windows (round 5 in
   * inbox/613/trace_results.md): killing every filter on the board (`nofilter`) takes 25.8 % off
   * raster work, and the cost splits 18.5 % / 8.9 % between the twelve blurred elements whose
   * own fill/opacity is REWRITTEN every broadcast and the twenty-one that are never written at
   * all. Promoting just the tiles that hold a visible filter (`filterlayer`) recovered only
   * 7.9 % — under a third — because a compositor layer cannot cache a blur whose input keeps
   * changing, and it cost 5 % more GPU time for twelve extra layers.
   *
   * So the halo is drawn instead of computed: a radial gradient from the glow colour at full
   * stop-opacity in the middle to fully transparent at the bbox edge. A gradient fill is one
   * shader pass over the shape; a stdDeviation 9-11 Gaussian is a large separable convolution
   * over a region 180-220 % of the bbox, re-run every time anything invalidates the tile.
   *
   * TWO THINGS THE CALLER MUST DO, and both are why this is a helper and not a copied literal:
   *  1. GROW THE SHAPE by about 2*stdDeviation on every side. A blur spreads OUTSIDE its
   *     source; a gradient cannot. Reuse the old geometry unchanged and the halo shrinks by
   *     that much.
   *  2. RECOLOUR THROUGH `setColor`, not through the element's `fill`. The element is now
   *     painted with `url(#id)`, so a `setAttribute('fill', c)` on it silently does nothing —
   *     the glow just stops responding, which looks like a plant bug, not an art bug.
   * The element's own `opacity` and `display` still work exactly as before, so the update
   * paths that drive intensity and visibility are unchanged. */
  function softGlow(id, color) {
    var stops = [
      h('stop', { offset: '0', stopColor: color, stopOpacity: 1 }),
      h('stop', { offset: '0.42', stopColor: color, stopOpacity: 0.82 }),
      h('stop', { offset: '0.72', stopColor: color, stopOpacity: 0.3 }),
      h('stop', { offset: '1', stopColor: color, stopOpacity: 0 })
    ];
    var def = h('radialGradient', { id: id }, stops);
    return {
      def: def,
      paint: 'url(#' + id + ')',
      setColor: function (c) {
        for (var i = 0; i < stops.length; i++) stops[i].setAttribute('stop-color', c);
      }
    };
  }

  /* THE FLUID THROUGH AN IN-LINE VALVE: its two necks, each drawn from the pipe bolted to it (std_pipe seat / follow), and the
   * marks through its bore: the pipe's own streaks, bubbles or wisps, so they cross the valve unbroken. With no pipe joined (a bare mount) the necks take the valve's own contents. */
  function valveFlow(S, K) {
    var N = { a: {}, b: {} }, run = null, own = null, wet = false, through = false;
    function seat() {
      ['a', 'b'].forEach(function (id) { var n = N[id]; if (n.join && n.flow) S.seat(n.flow, n.pts, n.join, 0); });
      var id = N.a.join ? 'a' : 'b', n = N[id];
      if (!run || !n.join || !n.pts) return;
      var back = id === 'b', q = back ? run.pts.slice().reverse() : run.pts, gap = Math.hypot(n.pts[1][0] - n.pts[0][0], n.pts[1][1] - n.pts[0][1]);
      if (through) {   // out to just inside both flanges
        var l = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), more = gap - 3, ux = (q[1][0] - q[0][0]) / l * more, uy = (q[1][1] - q[0][1]) / l * more;
        q = [[q[0][0] - ux, q[0][1] - uy], [q[1][0] + ux, q[1][1] + uy]]; gap = 3;
      }
      S.seat(run.el, q, n.join, gap);
    }
    /* ONE LINE OF MARKS FROM FLANGE TO FLANGE when the valve stands open on two pipes with the same thing in them (it keeps pipe a's time), in place of three
     * (neck, bore, neck): every moving stroke is a paint. Only a bore as wide as its necks, on their own line. */
    function joinUp() {
      var a = N.a, b = N.b, was = through, k = function (s) { return [s.phase, s.v, s.strat, s.moving, s.rev, Math.abs(s.temp - own.temp) < 3].join(); };
      through = !!(run && wet && own && a.state && b.state && a.join && b.join && a.pts && k(a.state) === k(b.state) && a.state.phase === own.phase && a.state.moving &&
        run.el.getAttribute('data-d') === a.flow.getAttribute('data-d') && Math.hypot(a.pts[1][0] - run.pts[0][0], a.pts[1][1] - run.pts[0][1]) < 1.5);
      if (was !== through) seat();
    }
    function paint() {
      joinUp();
      ['a', 'b'].forEach(function (id) {
        var n = N[id], s = n.state || own;
        if (!n.flow || !s) return;
        n.bore.setAttribute('stroke', s.bore);
        n.flow.style.display = !through && (n.state || wet) ? '' : 'none';
        S.follow(n.flow, n.state || Object.assign({}, own, wet ? null : { phase: 'empty' }));
      });
      if (!run) return;
      var s = N.a.state || N.b.state || own, on = wet && !!own;
      run.el.style.display = on ? '' : 'none';
      if (on) S.follow(run.el, Object.assign({}, s, { phase: own.phase, temp: own.temp, moving: true })); else S.dress(run.el, { phase: 'empty' });
    }
    return {
      neck: function (id, group, face, inner) { N[id].bore = group.childNodes[1]; N[id].flow = group.childNodes[2]; N[id].pts = [face, inner]; },
      bore: function (el, from, to, d) { run = { el: el, pts: [from, to] }; el.setAttribute('data-d', String(d)); el.setAttribute('points', S.pointsAttr([from, to])); },
      seat: function () { seat(); paint(); },
      update: function (state, isWet) { own = state; wet = isWet; paint(); },
      joinPipe: function (id, j) { N[id].join = j; N[id].state = null; seat(); },
      paintLeg: function (id, s) { N[id].state = s; paint(); },
      legEls: function (id) { return N[id]; }
    };
  }

  /* A VESSEL'S NOZZLE, ITS BORE PAINTED FROM THE PIPE BOLTED TO IT: the same colour at every steam fraction, and the same bubbles
   * or wisps running on through it. The water's own dash stays out of it, as it always has. `bore` is the vessel's own rect;
   * place(s, inward) sets the line, in vessel units from the flange inward, for a drawing at scale `s`. `dash`: with the water's streaks too. */
  function nozzle(h, S, K, bore, d, dash) {
    // clipped to the bore, so its line can run past the mouth and leave no square of plain water there
    var id = RD.BoardH.uid('noz'), box = {}; ['x', 'y', 'width', 'height'].forEach(function (k) { box[k] = bore.getAttribute(k); });
    var g = h('g', null), run = null, join = null, state = null, pts = null;
    var hold = h('g', { 'data-role': 'nozzle-flow', clipPath: 'url(#' + id + ')' }, h('clipPath', { id: id }, h('rect', box)), g);
    function seat() { if (join && run) S.seat(run, pts, join, -1); }   // its line starts a px up the pipe, as its bore does (neck): no gap at the seam
    function paint() {
      if (!state || !run) return;
      bore.setAttribute('fill', state.bore);
      S.follow(run, state, !dash);
    }
    return {
      g: hold,
      place: function (s, inward) {
        RD.BoardH.clear(g);
        g.setAttribute('transform', 'scale(' + (1 / s).toFixed(4) + ')');
        pts = inward.map(function (q) { return [q[0] * s, q[1] * s]; });
        var l = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) || 1; pts[0] = [0, 1].map(function (k) { return pts[0][k] + (pts[0][k] - pts[1][k]) / l; });
        run = K.flowLine({ x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1], d: d, fluid: { bore: '#000000', flow: '#000000' } });
        g.appendChild(run);
        S.dress(run, { phase: 'water', temp: 20, v: 0, moving: false, noDash: true });
        seat(); paint();
      },
      joined: function () { return !!state; },
      joinPipe: function (j) { join = j; state = null; seat(); },
      paintLeg: function (s) { state = s; paint(); },
      els: function () { return { bore: bore, flow: run, fill: true }; }
    };
  }

  /* THE BUBBLES GO ON PAST THE NOZZLE (owner, 2026-12-28: "steam bubbles seem to end abruptly as they enter the reactor on the cold inlet."). The nozzle's line
   * ends at its mouth and its bubbles were cut there. This draws the SAME marks on: the pipe's own rows (std_pipe mixture), at the same place, size, speed and
   * beat, on paths that start where the nozzle's line does, so a bubble in the mouth is one bubble in two drawings. New board only.
   *   o: { nz the nozzle; clip an url (it cuts at the mouth); role }
   *   place(s, ways): each way { p points in drawing units from the pipe's end inward; mouth how far in the mouth is (units); rows which of the pipe's rows it takes
   *     (0 the big ones, 1 and 2 the small, 3 the drops of water in steam); wide the width there / the pipe's; grow px over which marks come in from nothing;
   *     rise: only the steam let go by a settled pipe }
   *   set({ on, share(z, v, way) }): how much of the pipe's steam is still there z px past the mouth, 0 to 1. The plant decides it; HOW it looks is a drawing choice:
   *     fewer and smaller together, each bubble with its own place in the order of going, and a slug necks into round bubbles within SPLIT px of the mouth. */
  var SPLIT = 20, BEAD = [0.95, 0.6, 0.8, 0.5, 0.7], RANK = [[0.45, 1, 0.2], [0.9, 0.3, 0.6, 0.1, 0.75], [0.4, 0.85, 0.15, 1, 0.55], [0.2, 0.6, 0.9, 0.4]];
  function carry(h, S, o) {
    var no = function () {};
    if (!(RD.BoardChoice && !RD.BoardChoice.classic) || !S.mixture) return { g: null, place: no, set: no, ride: no };
    var els = [0, 1, 2, 3, 4].map(function () { return h('path', { d: 'M0 0', 'paint-order': 'stroke', strokeLinejoin: 'round' }); }), inner = h('g', null, els), g = h('g', { 'data-role': o.role, 'data-no-outline': '1', clipPath: o.clip, style: { display: 'none' } }, inner);
    var ways = [], cfg = { on: false }, seen = false, inked = [], ss = S.smooth;
    function hide() { if (seen) { seen = false; g.style.display = 'none'; } }
    function n2(v) { return Math.round(v * 10) / 10; }   // a tenth of a px: short to write and to read, many times a second
    function dot(q, r) { return 'M' + n2(q[0] - r) + ' ' + n2(q[1]) + 'a' + n2(r) + ' ' + n2(r) + ' 0 1 0 ' + n2(2 * r) + ' 0a' + n2(r) + ' ' + n2(r) + ' 0 1 0 ' + n2(-2 * r) + ' 0Z'; }
    function ride() {
      var M = cfg.on && ways.length ? S.mixture(o.nz.els().flow) : null;
      if (!M) { hide(); return; }
      var here = Math.hypot(M.first[0] - ways[0].line.p[0][0], M.first[1] - ways[0].line.p[0][1]) < 3, d = ['', '', '', '', ''], lie = 1 - ss(0.6, 0.95, M.strat);
      ways.forEach(function (w) {
        if (w.rise && M.strat <= 0.3) return;   // nothing rises out of a pipe that is mixed: it would be drawn at no strength
        var line = w.line, c = line.c, seg = 0, sg = M.side[0] * w.n0[0] + M.side[1] * w.n0[1] < 0 ? -1 : 1, last = line.c.length - 1;
        // place `u` px along the way, `off` px off its middle, `up` px further off
        function at(u, off, up) {
          u = Math.max(0, Math.min(line.L, u)); if (c[seg] > u) seg = 0; while (seg < last - 1 && c[seg + 1] < u) seg++;
          var a = line.p[seg], b = line.p[seg + 1], l = c[seg + 1] - c[seg] || 1, f = (u - c[seg]) / l, tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
          var q = off * (1 + (w.wide - 1) * ss(0, 15, u - w.z0)) + up; return [a[0] + (b[0] - a[0]) * f + ty * q, a[1] + (b[1] - a[1]) * f - tx * q];
        }
        // what is left of a mark z px past the mouth, 0 to 1 of its size
        function left(z, rank) {
          var q = cfg.share(Math.max(0, z), M.v, w), e = Math.min(w.grow ? ss(0, w.grow, z) : 1, ss(0, 14, line.L - w.z0 - z));
          if (w.dry) q *= 1 - ss(0, 24, z);
          return q <= 0 ? 0 : Math.sqrt(q >= 1 ? 1 : ss(0.72 * rank, 0.72 * rank + 0.28, q)) * e;
        }
        M.rows.forEach(function (rw) {
          var k = rw.i;
          if (w.rows.indexOf(k) < 0 || k === 3 && w.grow) return;
          w.dry = k === 3;   // drops of water fall into the water they reach
          var off = rw.o * sg, run = M.off(rw), out = '';
          (w.rise ? rw.c0 : rw.c).forEach(function (q, i) {
            var hl = q[1] / 2, r = rw.r, half = hl + r, rank = RANK[k][i % RANK[k].length], u0 = q[0] - run, u;
            if (!here) u0 = M.len - u0;
            var lo = (w.grow || w.rise ? 0 : w.z0) - half; u = u0 - Math.floor((u0 - lo) / rw.p) * rw.p;
            for (; u < line.L + half; u += rw.p) {
              var z = u - w.z0;
              if (w.rise) { var R1 = Math.min(r, 2.6) * left(z, rank) * ss(0, 5, z); if (R1 > 0.25) out += dot(at(u, 0, 0), R1); continue; }
              if (hl < 0.3) { var R0 = r * left(z - r, rank); if (R0 > 0.25) out += dot(at(u, off, 0), R0); continue; }
              var m = Math.max(2, Math.round(half / (r * 0.92))), gap = 2 * half / m, rb = Math.min(r, gap * 0.48), j;
              // the bubbles a slug leaves: of different sizes, to either side of the middle, so they read as a loose cluster and not as a string of beads
              function bead(j) { return rb * BEAD[(i + j) % 5] * left(z - half + gap * (j + 0.5) - rb, (rank + 0.37 * j) % 1); }
              function aside(j) { return (r - rb * BEAD[(i + j) % 5]) * (j % 2 ? 1 : -1) * 0.95; }
              if (z - half > SPLIT || w.grow) { for (j = 0; j < m; j++) { var R2 = bead(j); if (R2 > 0.25) out += dot(at(u - half + gap * (j + 0.5), off, aside(j) * ss(SPLIT, SPLIT * 1.6, z - half + gap * (j + 0.5))), R2); } continue; }
              // still in the mouth: one outline, whole at the mouth and necked further in
              var A = [], B = [], x, n, Rb, t0, wide; for (j = 0; j < m; j++) for (Rb = bead(j), x = ss(0, SPLIT, z - half + gap * (j + 0.5)), t0 = x, wide = gap / 2 * (1 - x) + Math.min(gap / 2, Rb) * x, n = 0; n < 9; n++) {
                if (!n && t0 > 0.95 && A.length > 1) { shut(); A = []; B = []; }
                x = -half + gap * (j + 0.5) - wide * Math.cos(Math.PI * n / 8); var far = Math.max(0, Math.abs(x) - hl), full = Math.sqrt(Math.max(0, r * r - far * far)), y = x + half - gap * (j + 0.5), t = ss(0, SPLIT, z + x);
                var hw = full * (1 - t) + Math.sqrt(Math.max(0, Rb * Rb - y * y)) * t;
                A.push(at(u + x, off, hw)); B.push(at(u + x, off, -hw));
              }
              if (A.length > 1) shut();
              function shut() { out += 'M' + A.concat(B.reverse()).map(function (q) { return n2(q[0]) + ' ' + n2(q[1]); }).join('L') + 'Z'; }
            }
          });
          d[w.rise ? 4 : k] += out;
          var ink = [rw.col, rw.a, rw.rim && [rw.rim.w, rw.rim.a, rw.rim.col], lie, w.level !== false, M.strat].join(), e = w.rise ? 4 : k;
          if (ink !== inked[e]) {
            inked[e] = ink; var P = els[e], a = w.rise ? 0.95 * ss(0.3, 0.8, M.strat) : rw.a * (w.level === false ? 1 : lie);
            P.setAttribute('fill', rw.col); P.setAttribute('fill-opacity', a.toFixed(3));
            if (rw.rim) { P.setAttribute('stroke', rw.rim.col); P.setAttribute('stroke-width', rw.rim.w.toFixed(2)); P.setAttribute('stroke-opacity', (rw.rim.a / rw.a * a).toFixed(3)); } else P.setAttribute('stroke', 'none');
          }
        });
      });
      d.forEach(function (q, k) { if (q !== els[k].__d) { els[k].__d = q; els[k].setAttribute('d', q || 'M0 0'); } });
      if (!seen) { seen = true; g.style.display = ''; }
    }
    return { g: g, clip: o.clip, ride: ride,
      set: function (q) { cfg = q; ride(); },
      place: function (s, list) {
        inner.setAttribute('transform', 'scale(' + (1 / s).toFixed(4) + ')');
        ways = list.map(function (w) {
          var p = w.p.map(function (q) { return [q[0] * s, q[1] * s]; }), l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1, t = [(p[1][0] - p[0][0]) / l, (p[1][1] - p[0][1]) / l];
          p[0] = [p[0][0] - t[0], p[0][1] - t[1]];   // a px up the pipe, as the nozzle's line starts
          return Object.assign({ wide: 1, rows: [0, 1, 2, 3] }, w, { line: S.measure(p), n0: [t[1], -t[0]], z0: (w.mouth || 0) * s + 1 });
        });
        ride();
      } };
  }

  /* A WELDED JOINT, ONE FOR EVERY CONNECTION (owner, 2026-12-26: "lets try to make seamless, smooth pipe connections to compoenents and use flanges only when
   * appropriate"). A forged nozzle: it leaves the pipe with the pipe's own wall, thickens slowly and runs into the component's face on that face's own line. The
   * steel, the light on it and the shade in the water go on from the pipe without a step and die out in the component; nothing marks the weld.
   * o: { x, y the pipe's end; dir the way it faces; d bore; u drawing units a canvas px; fill the component's own paint; flare how much wider it ends;
   * skin(n), inner(n) how far in from the pipe's end the outer and inner faces stand at n off the middle line; reach how far in the bore is drawn }.
   * Off the middle, minus is up or left: the lit side. Gives { steel, box (the bore's rect), light }: draw them in that order, the bore between the last two. */
  var JOINT = { from: 0, belly: 0.62, weld: 0 };   // where the wall starts to thicken, how long it stays slender (shares of the neck), a weld line (px)
  function neck(h, o) {
    var v = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[o.dir], u = o.u || 1, r = o.d / 2, wall = Math.max(1.5, 0.2 * o.d / u) * u, hw = r + wall, LAP = u, J = RD.BoardH.JOINT, id = RD.BoardH.uid('nk');
    function P(t, n) { return v[0] ? [o.x + v[0] * t, o.y + n] : [o.x + n, o.y + v[1] * t]; }
    function at(t, n) { return P(t, n).map(function (q) { return +q.toFixed(2); }).join(','); }
    function box(t0, t1, n0, n1) { var a = P(t0, n0), b = P(t1, n1); return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), height: Math.abs(b[1] - a[1]) }; }
    var reach = o.reach || Math.max(o.inner(-r), o.inner(r)) + 1, ends = [];
    // one curve a side, `less` inside the outer line at the pipe and on it at the component, where it has the face's own slope
    function side(k, less) {
      var n1 = hw + o.flare, e = o.skin(k * n1), b = o.skin(k * (n1 + 1)) - e, m = o.flare * 0.85, t0 = e * J.from;
      ends.push(e);
      return at(-LAP, k * (hw - less)) + ' L' + at(t0, k * (hw - less)) + ' C' + at(t0 + (e - t0) * J.belly, k * (hw - less)) + ' ' + at(e - b * m, k * (n1 - m)) + ' ' + at(e, k * n1);
    }
    var deep = Math.max(o.skin(0), o.skin(hw + o.flare), o.skin(-hw - o.flare)), a0 = P(0, 0), a1 = P(deep, 0);
    var near = Math.max(1, Math.min(o.skin(hw + o.flare), o.skin(-hw - o.flare)));
    function along(n, stops) { return h('linearGradient', { id: id + n, gradientUnits: 'userSpaceOnUse', x1: a0[0], y1: a0[1], x2: a1[0], y2: a1[1] }, stops.map(function (q) { return h('stop', { offset: q[0], stopColor: q[1], stopOpacity: q[2] }); })); }
    var body = [-1, 1].map(function (k, i) { var d = side(k, 0); var c = k * (r + 0.5 * u); return 'M' + at(-LAP, c) + ' L' + d + ' L' + at(ends[i] + 3 * u, k * (hw + o.flare)) + ' L' + at(Math.max(o.skin(0) + 4 * u, ends[i] + 3 * u), c) + ' Z'; }).join(' ');
    var steel = h('g', { 'data-role': 'neck' }, along('w', [[0, '#4a5e6c', 1], [(near / deep).toFixed(3), '#4a5e6c', 0]]), along('t', [[0, '#c4d3dc', 0.9], [(near / deep * 0.5).toFixed(3), '#c4d3dc', 0.9], [(near / deep).toFixed(3), '#8ea4b3', 1]]), along('d', [[0, '#708897', 0], [1, '#8ea4b3', 1]]),
      h('path', { d: body, fill: o.fill }), o.fill === '#4a5e6c' ? null : h('path', { d: body, fill: 'url(#' + id + 'w)' }),
      h('path', { d: 'M' + side(1, 0), fill: 'none', stroke: 'url(#' + id + 'd)', strokeWidth: 0.9 * u }),
      h('path', { d: 'M' + side(-1, 0.38 * wall), fill: 'none', stroke: 'url(#' + id + 't)', strokeWidth: 0.8 * u }),
      J.weld ? h('path', { d: [-1, 1].map(function (k) { return 'M' + at(1.6 * u, k * r) + ' L' + at(1.6 * u, k * hw); }).join(' '), stroke: '#0a1218', strokeWidth: J.weld * u, strokeOpacity: 0.7 }) : null);
    var g1 = P(reach, 0);
    function fade(n, col, op) {
      return h('linearGradient', { id: id + n, gradientUnits: 'userSpaceOnUse', x1: a0[0], y1: a0[1], x2: g1[0], y2: g1[1] }, h('stop', { offset: '0.3', stopColor: col, stopOpacity: op }), h('stop', { offset: '1', stopColor: col, stopOpacity: 0 }));
    }
    var light = h('g', { 'data-no-outline': '1' }, fade('s', '#060a0e', 0.26), fade('l', '#ffffff', 0.34),
      h('rect', Object.assign(box(-LAP, reach, 0.16 * o.d, 0.5 * o.d), { fill: 'url(#' + id + 's)' })), h('rect', Object.assign(box(-LAP, reach, -0.335 * o.d, -0.165 * o.d), { fill: 'url(#' + id + 'l)' })),
      o.d / u > 6 ? h('path', { d: [-1, 1].map(function (k) { return 'M' + at(-LAP, k * (r + 0.25 * u)) + ' L' + at(o.reach || o.inner(k * r), k * (r + 0.25 * u)); }).join(' '), fill: 'none', stroke: '#0a1218', strokeWidth: 0.5 * u }) : null);
    return { steel: steel, box: box(-LAP, reach, -r, r), light: light };
  }

  /* the dark skin under a level scale's lines, as its figures have, so the scale reads on the light steam as on the water */
  function skins(els, col) {
    return els.filter(function (e) { return e && e.tagName === 'line'; }).map(function (e) { var q = e.cloneNode(false); q.setAttribute('stroke', col); q.setAttribute('stroke-width', +e.getAttribute('stroke-width') + 3.2); q.setAttribute('stroke-linecap', 'square'); return q; });
  }

  /* A HOLLOW THAT IS NOT A PIPE, SETTLED: steam in the top of it, water in the bottom, the surface level. `pts` is its outline; the
   * surface stands where the steam's share of the AREA is the steam fraction, found on a 1 px sweep of the outline.
   * `lip` { x, dir, run, y, d }: a level pipe opens into it at x on the side dir (+1 right), its bore d centred on y. Within `run`
   * of that mouth the surface bends from the pipe's own to the hollow's, so the layer crosses the mouth without a step. */
  function hollow(h, S, pts, lip) {
    var id = RD.BoardH.uid('hol'), xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), N = Math.ceil(x1 - x0), cols = [], all = 0;
    for (var i = 0; i < N; i++) {
      var x = x0 + (i + 0.5) * (x1 - x0) / N, cut = [];
      pts.forEach(function (a, k) { var b = pts[(k + 1) % pts.length]; if ((a[0] <= x) !== (b[0] <= x)) cut.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); });
      cut.sort(function (a, b) { return a - b; });
      for (var c = 0; c + 1 < cut.length; c += 2) { cols.push([x, cut[c], cut[c + 1]]); all += cut[c + 1] - cut[c]; }
    }
    function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
    function surf(x, y, v) {
      if (!lip) return y;
      return y + (lip.y - lip.d / 2 + v * lip.d - y) * smooth(1 - (lip.x - x) * lip.dir / lip.run) * (1 - smooth((v - 0.7) / 0.28));
    }
    function level(v) {
      var lo = y0, hi = y1;
      for (var n = 0; n < 24; n++) { var y = (lo + hi) / 2, got = 0; cols.forEach(function (q) { got += Math.max(0, Math.min(q[2], surf(q[0], y, v)) - q[1]); }); if (got < v * all) lo = y; else hi = y; }
      return (lo + hi) / 2;
    }
    var outline = 'M' + pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' L') + ' Z';
    var water = h('path', { d: outline, 'data-hollow': 'water' }), steam = h('path', { d: '', 'data-hollow': 'steam' }), key = null, lv = null;
    var g = h('g', { 'data-role': 'settled', 'data-no-outline': '1', style: { display: 'none' } }, h('clipPath', { id: id }, h('path', { d: outline })), h('g', { clipPath: 'url(#' + id + ')' }, water, steam));
    return { g: g, clip: 'url(#' + id + ')',
      paint: function (tempC, v, strat) {
        var s = S.settledAt(tempC, v, strat), k = [s.water, s.steam, v, s.aw.toFixed(3), s.as.toFixed(3)].join('|');
        if (k === key) return; key = k;
        g.style.display = s.as > 0 || s.aw > 0 ? '' : 'none';
        water.setAttribute('fill', s.water); water.setAttribute('opacity', s.aw.toFixed(3));
        steam.setAttribute('fill', s.steam); steam.setAttribute('opacity', s.as.toFixed(3));
        if (v === lv || !(s.as > 0)) return; lv = v;
        var y = level(v), at = [x1 + 1, x0 - 1], i;
        if (lip) for (i = 0; i <= 12; i++) at.push(lip.x - lip.dir * lip.run * i / 12);
        at.sort(function (a, b) { return b - a; });
        steam.setAttribute('d', 'M' + (x0 - 1).toFixed(2) + ',' + (y0 - 1).toFixed(2) + ' H' + (x1 + 1).toFixed(2) + at.map(function (x) { return ' L' + x.toFixed(2) + ',' + surf(x, y, v).toFixed(2); }).join('') + ' Z');
      } };
  }

  /* THE ONE SIGN THAT A RELIEF VALVE IS PASSING (owner, 2026-12-23: "Should we have something that indicates that relief valves
   * are open?"). Every relief and safety valve on the board uses it: its body and spring bonnet light in the cyan the board
   * already gives an open valve, and steam stands at its outlet. `boxes`: [x, y, w, h, rx] in the drawing's own units, body first. */
  function reliefLit(h, boxes) {
    return h('g', { 'data-role': 'relief-lit', style: { display: 'none', pointerEvents: 'none' } }, boxes.map(function (b, i) {
      return h('rect', { x: b[0], y: b[1], width: b[2], height: b[3], rx: b[4], fill: '#4fe3ff', opacity: i ? 0.4 : 0.55 });
    }));
  }

  var uidCounter = 0;
  RD.BoardH = {
    h: h,
    svgNS: SVG_NS,
    softGlow: softGlow,
    reliefLit: reliefLit,
    valveFlow: valveFlow,
    nozzle: nozzle,
    carry: carry,
    neck: neck, skins: skins,
    JOINT: JOINT,
    hollow: hollow,
    uid: function (prefix) { return (prefix || 'bd') + (++uidCounter).toString(36); },
    clear: function (el) { while (el.firstChild) el.removeChild(el.firstChild); }
  };
})();
