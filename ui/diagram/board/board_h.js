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
        el.setAttribute(name, String(v));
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
   * steam through its bore. Water keeps the valve's own dark streak; steam runs through on the pipe's own wisps, so they cross the
   * valve unbroken. With no pipe joined (a bare mount) the necks take the valve's own contents. */
  function valveFlow(S, K) {
    var N = { a: {}, b: {} }, run = null, own = null, wet = false;
    function seat() {
      ['a', 'b'].forEach(function (id) { var n = N[id]; if (n.join && n.flow) S.seat(n.flow, n.pts, n.join, 0); });
      var id = N.a.join ? 'a' : 'b', n = N[id];
      if (run && n.join && n.pts) S.seat(run.el, id === 'a' ? run.pts : run.pts.slice().reverse(), n.join, Math.hypot(n.pts[1][0] - n.pts[0][0], n.pts[1][1] - n.pts[0][1]));
    }
    function paint() {
      ['a', 'b'].forEach(function (id) {
        var n = N[id], s = n.state || own;
        if (!n.flow || !s) return;
        n.bore.setAttribute('stroke', s.bore);
        n.flow.style.display = n.state || wet ? '' : 'none';
        S.follow(n.flow, n.state || Object.assign({}, own, wet ? null : { phase: 'empty' }));
      });
      if (!run) return;
      var s = N.a.state || N.b.state || own, on = wet && !!own && own.phase === 'steam';
      run.el.style.display = on ? '' : 'none';
      if (on) S.follow(run.el, Object.assign({}, s, { phase: 'steam', temp: own.temp, moving: true })); else S.dress(run.el, { phase: 'empty' });
    }
    return {
      neck: function (id, group, face, inner) { N[id].bore = group.childNodes[1]; N[id].flow = group.childNodes[2]; N[id].pts = [face, inner]; },
      bore: function (el, from, to, d) { run = { el: el, pts: [from, to] }; el.setAttribute('data-d', String(d)); el.setAttribute('points', from.join() + ' ' + to.join()); },
      seat: function () { seat(); paint(); },
      update: function (state, isWet) { own = state; wet = isWet; paint(); },
      joinPipe: function (id, j) { N[id].join = j; N[id].state = null; seat(); },
      paintLeg: function (id, s) { N[id].state = s; paint(); },
      legEls: function (id) { return N[id]; }
    };
  }

  /* A VESSEL'S NOZZLE, ITS BORE PAINTED FROM THE PIPE BOLTED TO IT: the same colour at every steam fraction, and the same bubbles
   * or wisps running on through it. The water's own dash stays out of it, as it always has. `bore` is the vessel's own rect;
   * place(s, inward) sets the line, in vessel units from the flange inward, for a drawing at scale `s`. */
  function nozzle(h, S, K, bore, d) {
    // clipped to the bore, so its line can run past the mouth and leave no square of plain water there
    var id = RD.BoardH.uid('noz'), box = {}; ['x', 'y', 'width', 'height'].forEach(function (k) { box[k] = bore.getAttribute(k); });
    var g = h('g', null), run = null, join = null, state = null, pts = null;
    var hold = h('g', { 'data-role': 'nozzle-flow', clipPath: 'url(#' + id + ')' }, h('clipPath', { id: id }, h('rect', box)), g);
    function seat() { if (join && run) S.seat(run, pts, join, 0); }
    function paint() {
      if (!state || !run) return;
      bore.setAttribute('fill', state.bore);
      S.follow(run, state, true);
    }
    return {
      g: hold,
      place: function (s, inward) {
        RD.BoardH.clear(g);
        g.setAttribute('transform', 'scale(' + (1 / s).toFixed(4) + ')');
        pts = inward.map(function (q) { return [q[0] * s, q[1] * s]; });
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
    hollow: hollow,
    uid: function (prefix) { return (prefix || 'bd') + (++uidCounter).toString(36); },
    clear: function (el) { while (el.firstChild) el.removeChild(el.firstChild); }
  };
})();
