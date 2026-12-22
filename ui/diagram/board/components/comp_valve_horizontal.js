/* comp_valve_horizontal.js — ball valve on a horizontal run, ported from
 * inbox/design_import/Valve Horizontal.dc.html.
 * Board mount only: the builder mounts with throttle={{false}} and show-label={{false}},
 * so the FLOW slider box and label are not ported and the svg uses the embedded crop
 * viewBox '41 41 58 58' (ports at cx±R = 41 & 99 land on the tile edges).
 * openFrac/contents/temp arrive via update(); a body click only emits onControl.
 * Pose is binary: openFrac >= 0.5 reads as open (bore along the pipe), with the
 * source's 0.4s rotation transition.
 * Redrawn 2026-12-22 in section, to match the redrawn components: an eight-sided bolted body (the pumps are
 * round) cut through its bore. OPEN, the fluid's colour runs straight through; SHUT, the solid ball
 * stands dark between two coloured stubs with its bore across the pipe. Drawn at 0.6 to 0.85 px per unit.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Valve Horizontal'] = { build: build };

  var CYAN = '#4fe3ff';
  var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', BALL = '#33444f', EMPTY = '#16212a';
  var OPEN_ANG = 0; // bore orientation when OPEN. 0 = along the horizontal pipe.

  function ensureStyles() {
    if (document.getElementById('bd-valve-horizontal-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-valve-horizontal-styles';
    s.textContent =
      '@keyframes flowmove{to{stroke-dashoffset:-24}}' +
      '.flow{stroke-dasharray:9 15;animation:flowmove 1.1s linear infinite}' +
      /* The ring keeps its feGaussianBlur — a ring's glow is a blurred STROKE and the radial
       * gradient that replaced the board's other blurs (#613 wave 4) has no equivalent. It
       * costs nothing idle: `visibility:hidden` until hovered was tried and MEASURED at
       * 4014 ms vs 3993 ms of raster with the eight rings visible-but-transparent, i.e.
       * nothing, so an opacity-0 filtered element is already skipped and the change was
       * reverted rather than shipped for a reason that did not exist. */
      '.vlv-hit:hover + .vlv-hoverring{opacity:0.75}' +
      '.vlv-hit:active + .vlv-hoverring{opacity:1}';
    (document.head || document.documentElement).appendChild(s);
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var K = env.StdPipe.createKit(h);

    var clickable = !!cfg.clickable;
    var fluidKey = cfg.fluid != null ? cfg.fluid : 'coldWater';
    var flowDir = (cfg.flowDir === 'reverse') ? -1 : 1;
    var vsize = cfg.psize || 'medium';
    var sizeD = (K.SIZES && K.SIZES[vsize]) || 8;

    var cx = 70, cy = 70, R = 29, Rc = 21, Rb = 14;
    var bore = vsize === 'small' ? 10 : vsize === 'large' ? 17 : 14;

    // live display state — authoritative values come from update(); no local toggling
    var st = {
      openFrac: 1,
      contents: cfg.contents != null ? cfg.contents : (cfg.fluid != null ? null : 'water'),
      temp: cfg.temp != null ? cfg.temp : 290,
      flow: true,   // false = valve open but NOT flowing (no streak, no downstream animation)
      // true = the running engine has no actuator behind this symbol (a registered static) —
      // the pointer affordance is dropped so the click never happens (#509 item 11)
      disabled: false,
      fl: null, wet: false
    };

    // Unique per-instance def id: SVG resolves url(#id) to the FIRST matching id in the whole document.
    var GLOW = env.uid('vlvGlow');

    var boreRect, streakEl, ballRotG, channelEl;
    var portEls = {}, neckRefs = [];

    var defs = h('defs', null,
      h('filter', { id: GLOW, x: '-60%', y: '-60%', width: '220%', height: '220%' }, [h('feGaussianBlur', { stdDeviation: '6' })]));

    // connection stubs out to the port faces — the body is smaller than the port
    // radius R, so the stubs + flanges always read, and the ports stay at ±R so the
    // pipe geometry in every diagram is unchanged.
    var connG = h('g', null); // scale-compensated stub group, filled by rebuildConns
    var scale = 1;

    // regular eight-sided body: no corner reaches past the round body it replaced, because the dump valve's percent
    // readout sits against that corner
    var BODY = 'M' + (cx - 8.7) + ',' + (cy - Rc) + ' h17.4 l12.3,12.3 v17.4 l-12.3,12.3 h-17.4 l-12.3,-12.3 v-17.4 Z';
    // the body in section, its corner bolts, and the flow channel through its walls
    var body = h('path', { d: BODY, strokeLinejoin: 'round', fill: CUT, stroke: CUTHI, strokeWidth: 1.8 });
    var bolts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(function (c) {
      return h('circle', { cx: cx + c[0] * 12.6, cy: cy + c[1] * 12.6, r: 2.5, fill: '#a7b8c3', stroke: EDGE, strokeWidth: 1 });
    });
    channelEl = h('rect', { x: cx - Rc, y: cy - bore / 2, width: 2 * Rc, height: bore, fill: EMPTY });
    var walls = h('path', { d: 'M' + (cx - Rc) + ',' + (cy - bore / 2) + ' h' + 2 * Rc + ' M' + (cx - Rc) + ',' + (cy + bore / 2) + ' h' + 2 * Rc, stroke: EDGE, strokeWidth: 1.6 });

    // the ball, and its bore, which turns; the bore's ends follow the ball's own curve
    var ballbg = h('circle', { cx: cx, cy: cy, r: Rb, fill: BALL, stroke: EDGE, strokeWidth: 2 });
    var xe = Math.sqrt(Rb * Rb - bore * bore / 4).toFixed(2), arc = 'A' + Rb + ' ' + Rb + ' 0 0 1 ';
    boreRect = h('path', { d: 'M' + (cx - xe) + ',' + (cy - bore / 2) + ' H' + (cx + +xe) + ' ' + arc + (cx + +xe) + ',' + (cy + bore / 2) + ' H' + (cx - xe) + ' ' + arc + (cx - xe) + ',' + (cy - bore / 2) + ' Z',
      fill: EMPTY, stroke: EDGE, strokeWidth: 1.4, style: { transition: 'fill 0.4s ease' } });
    streakEl = h('line', {
      x1: cx - Rb + 4, y1: cy, x2: cx + Rb - 4, y2: cy, stroke: '#f2fbff',
      strokeWidth: bore * 0.26, strokeLinecap: 'round', opacity: 0.7, className: 'flow',
      style: { animationDirection: flowDir < 0 ? 'reverse' : 'normal' }
    });
    ballRotG = h('g', {
      style: { transform: 'rotate(' + OPEN_ANG + 'deg)', transformBox: 'view-box', transformOrigin: cx + 'px ' + cy + 'px', transition: 'transform 0.4s ease' }
    }, boreRect, streakEl);

    // connection ports (inline on a horizontal run) — read by the board to route pipes
    portEls.a = h('circle', { cx: cx - R, cy: cy, r: 0.75, fill: 'none', 'data-port': 'a', 'data-fluid': fluidKey, 'data-phase': '', 'data-temp': '', 'data-dir': 'left', 'data-size': vsize, 'data-out': flowDir < 0 ? '1' : '0', 'data-active': '1' });
    portEls.b = h('circle', { cx: cx + R, cy: cy, r: 0.75, fill: 'none', 'data-port': 'b', 'data-fluid': fluidKey, 'data-phase': '', 'data-temp': '', 'data-dir': 'right', 'data-size': vsize, 'data-out': flowDir < 0 ? '0' : '1', 'data-active': '1' });

    // click target + hover ring
    var hit = h('circle', {
      className: clickable ? 'vlv-hit' : undefined, cx: cx, cy: cy, r: R + 4, fill: 'rgba(0,0,0,0)',
      style: { cursor: clickable ? 'pointer' : 'default', pointerEvents: clickable ? 'auto' : 'none' },
      onClick: clickable ? function () { if (st.disabled) return; env.onControl('toggle', st.openFrac < 0.5 ? 1 : 0); } : undefined
    });
    var hoverring = h('path', { className: 'vlv-hoverring', d: BODY, fill: 'none', stroke: CYAN, strokeWidth: 5, opacity: 0, filter: 'url(#' + GLOW + ')', style: { pointerEvents: 'none' } });

    var svg = h('svg', {
      viewBox: '41 41 58 58',
      style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' }
    }, defs, connG, body, bolts, channelEl, walls, ballbg, ballRotG, portEls.a, portEls.b, hit, hoverring);

    // Stubs are rebuilt only on scale change (so the dash animation never restarts);
    // fluid recolor + flow show/hide are cheap in-place mutations via colorizeConns.
    function rebuildConns() {
      var sc = scale || 1, kP = 1 / sc;
      connG.setAttribute('transform', 'scale(' + kP.toFixed(4) + ')');
      while (connG.firstChild) connG.removeChild(connG.firstChild);
      neckRefs.length = 0;
      [-1, 1].forEach(function (s) {
        var pg = K.pipe({ x1: (cx + s * Rc) * sc, y1: cy * sc, x2: (cx + s * R) * sc, y2: cy * sc, d: sizeD, fluid: { bore: '#000000', flow: '#ffffff' }, flow: true, dir: s * flowDir > 0 ? 1 : -1 });
        neckRefs.push({ bore: pg.childNodes[1], flow: pg.childNodes[2] });
        connG.appendChild(pg);
        connG.appendChild(K.flange({ x: (cx + s * R) * sc, y: cy * sc, angle: 0, d: sizeD }));
      });
      colorizeConns();
    }

    function colorizeConns() {
      var fl = st.fl;
      if (!fl) return;
      neckRefs.forEach(function (r) {
        r.bore.setAttribute('stroke', fl.bore);
        r.flow.setAttribute('stroke', fl.flow);
        r.flow.style.display = st.wet ? '' : 'none';
        if (st.speed > 0) K.setFlowSpeed(r.flow, st.speed, false, st.sys);   // runs with the pipe bolted to it
        if (st.contents && env.StdPipe.lookOn && env.StdPipe.lookOn()) env.StdPipe.dress(r.flow, { phase: st.contents, temp: st.temp, moving: true });
      });
    }

    var applied = {};
    function applyState(force) {
      var openFrac = Math.max(0, Math.min(1, st.openFrac));
      if (!force && applied.openFrac === openFrac && applied.contents === st.contents && applied.temp === st.temp && applied.flow === st.flow && applied.disabled === st.disabled) return;
      applied.openFrac = openFrac; applied.contents = st.contents; applied.temp = st.temp; applied.flow = st.flow; applied.disabled = st.disabled;

      // disabled drops the pointer affordance (cursor + hover ring via pointer-events)
      var canClick = clickable && !st.disabled;
      hit.style.cursor = canClick ? 'pointer' : 'default';
      hit.style.pointerEvents = canClick ? 'auto' : 'none';

      var fl = st.contents ? ((env.StdPipe.lookOn && env.StdPipe.lookOn()) ? env.StdPipe.fluidAt(st.contents, st.temp, 0) : K.phaseTempColor(st.contents, st.temp)) : (K.FLUIDS[fluidKey] || K.FLUIDS.coldWater);
      var isEmpty = !!fl.empty;
      var open = openFrac >= 0.5; // binary pose (source used flow > 2%)
      // st.flow gates an "open but not flowing" valve, same as comp_valve/_vertical — this
      // variant used to drop the prop on the floor, so a driver's flowing:false was
      // silently ignored on any horizontally-mounted valve (#236)
      var wet = open && !isEmpty && st.flow;
      st.fl = fl; st.wet = wet;

      // the line stands full up to the ball on both sides, so a shut valve is a dark ball between two coloured stubs
      channelEl.setAttribute('fill', isEmpty ? EMPTY : fl.bore);

      // ball pose: bore along the pipe when open, across it when closed (0.4s transition)
      ballRotG.style.transform = 'rotate(' + (open ? OPEN_ANG : OPEN_ANG + 90) + 'deg)';
      // the bore shows fluid when open and filled (even if not flowing); dark when shut or empty
      boreRect.setAttribute('fill', open && !isEmpty ? fl.bore : EMPTY);
      // The moving streak takes the FLUID'S DASH COLOUR, not a fixed near-white (#357). It was
      // hardcoded '#f2fbff', so every valve on the board showed a pale streak while the pipe it
      // sits in showed the fluid — the one place on the plant where a fitting disagreed with its
      // own line, and the owner's "valves STILL have the light colored dashes" after #350.
      // `fl.flow` is the DARKER of the pair since #350 item 20 inverted the convention, and it is
      // exactly what the adjoining pipe's dashes use, so a dash crosses the valve unchanged.
      streakEl.setAttribute('stroke', fl.flow);
      streakEl.style.display = wet ? '' : 'none';

      // ports — data-active gates downstream pipe animation on open AND non-empty
      // (source only checked empty; the board rule adds openFrac > 0)
      var pTag = st.contents || '';
      var pTemp = st.contents != null ? String(st.temp) : '';
      var active = (openFrac > 0 && !isEmpty && st.flow) ? '1' : '0';
      ['a', 'b'].forEach(function (id) {
        portEls[id].setAttribute('data-phase', pTag);
        portEls[id].setAttribute('data-temp', pTemp);
        portEls[id].setAttribute('data-active', active);
      });

      colorizeConns();
    }

    rebuildConns();
    applyState(true);

    var unwatch = env.StdPipe.watchScale(svg, function (s) {
      if (!scale || Math.abs(s - scale) / s > 0.015) { scale = s; rebuildConns(); }
    });

    function update(props) {
      if (!props) return;
      if (props.openFrac != null) st.openFrac = props.openFrac;
      if (props.contents != null) st.contents = props.contents;
      if (props.temp != null && !(Math.abs(props.temp - st.temp) < 0.5)) st.temp = props.temp;   // not on noise
      if (props.speed > 0 && props.speed !== st.speed) {
        st.speed = props.speed; st.sys = props.sys;
        neckRefs.forEach(function (r) { K.setFlowSpeed(r.flow, st.speed, false, st.sys); });
      }
      if (props.flow != null) st.flow = !!props.flow;
      if (props.disabled != null) st.disabled = !!props.disabled;
      applyState(false);
    }

    function destroy() {
      if (unwatch) { unwatch(); unwatch = null; }
    }

    return { el: svg, update: update, destroy: destroy };
  }
})();
