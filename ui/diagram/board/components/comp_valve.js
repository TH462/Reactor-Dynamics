/* comp_valve.js — throttling gate valve, ported from inbox/design_import/Valve.dc.html.
 * Board mount only: the builder mounts with throttle={{false}} and show-label={{false}},
 * so the THROTTLE slider box and label are not ported and the svg uses the embedded
 * crop viewBox '40 40 60 60' (ports at ±R from centre land on the tile edges).
 * openFrac/contents/temp arrive via update(); a body click only emits onControl.
 * Redrawn 2026-12-22 in section, to match the redrawn components: an eight-sided bolted body cut through its
 * bore, and a gate on the actuator's stem that lifts with openFrac, so the fluid's colour fills exactly
 * the part of the bore that is open. Drawn at 0.6 to 0.8 px per unit.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Valve'] = { build: build };

  var CYAN = '#4fe3ff';
  var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', GATE = '#3c4d59', EMPTY = '#0b141b';

  function ensureStyles() {
    if (document.getElementById('bd-valve-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-valve-styles';
    s.textContent =
      '@keyframes flowmove{to{stroke-dashoffset:-24}}' +
      '.flow{stroke-dasharray:9 15;animation:flowmove 1.1s linear infinite}' +
      /* The ring keeps its feGaussianBlur — a ring's glow is a blurred STROKE and the radial
       * gradient that replaced the board's other blurs (#613 wave 4) has no equivalent. It
       * costs nothing idle: `visibility:hidden` until hovered was tried and MEASURED at
       * 4014 ms vs 3993 ms of raster with the eight rings visible-but-transparent, i.e.
       * nothing, so an opacity-0 filtered element is already skipped and the change was
       * reverted rather than shipped for a reason that did not exist. */
      '.cv-hit:hover + .cv-hoverring{opacity:0.75}' +
      '.cv-hit:active + .cv-hoverring{opacity:1}';
    (document.head || document.documentElement).appendChild(s);
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var K = env.StdPipe.createKit(h);

    var clickable = !!cfg.clickable;
    var orient = (cfg.orientation === 'vertical') ? 'vertical' : 'horizontal';
    var fluidKey = cfg.fluid != null ? cfg.fluid : 'coolWater';
    var flowDir = (cfg.flowDir === 'reverse') ? -1 : 1;
    var vsize = cfg.psize || 'medium';
    var sizeD = (K.SIZES && K.SIZES[vsize]) || 8;

    // The gate's lift and the needle both read openFrac.
    var cx = 70, cy = 70, R = 30, Rc = 21;
    var bore = vsize === 'small' ? 13 : vsize === 'large' ? 20 : 16;
    var GTOP = cy - Rc + 3, rNeed = 11.5, D2R = Math.PI / 180;

    // live display state — authoritative values come from update(); no local toggling
    var st = {
      openFrac: 1,
      contents: cfg.contents != null ? cfg.contents : (cfg.fluid != null ? null : 'steam'),
      temp: cfg.temp != null ? cfg.temp : 220,
      flow: true,   // false = valve open but NOT flowing (no downstream animation)
      fl: null, wet: false
    };

    // Unique per-instance def id: SVG resolves url(#id) to the FIRST matching id in the whole document.
    var GLOW = env.uid('cvGlow');

    var channelEl, gateEl, streakEl, needleEl, sigEl;
    var portEls = {}, legs = RD.BoardH.valveFlow(env.StdPipe, K), runG = h('g', null), runEl = null;   // runG: the steam through the bore

    var defs = h('defs', null,
      h('filter', { id: GLOW, x: '-60%', y: '-60%', width: '220%', height: '220%' }, [h('feGaussianBlur', { stdDeviation: '6' })]));

    var sym = [];
    // regular eight-sided body: no corner reaches past the round body it replaced, because the dump valve's percent
    // readout sits against that corner
    var BODY = 'M' + (cx - 8.7) + ',' + (cy - Rc) + ' h17.4 l12.3,12.3 v17.4 l-12.3,12.3 h-17.4 l-12.3,-12.3 v-17.4 Z';
    // the body in section and its corner bolts
    sym.push(h('path', { d: BODY, strokeLinejoin: 'round', fill: CUT, stroke: CUTHI, strokeWidth: 1.8 }));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      sym.push(h('circle', { cx: cx + c[0] * 12.6, cy: cy + c[1] * 12.6, r: 2.5, fill: '#a7b8c3', stroke: EDGE, strokeWidth: 1 }));
    });
    // the bonnet the gate lifts into, then the bore
    sym.push(h('rect', { x: cx - 9, y: GTOP - 1, width: 18, height: cy - GTOP, fill: EMPTY }));
    channelEl = h('rect', { x: cx - Rc, y: cy - bore / 2, width: 2 * Rc, height: bore, fill: EMPTY });
    sym.push(channelEl);
    sym.push(h('path', { d: 'M' + (cx - Rc) + ',' + (cy - bore / 2) + ' h' + (Rc - 9) + ' M' + (cx + 9) + ',' + (cy - bore / 2) + ' h' + (Rc - 9) + ' M' + (cx - Rc) + ',' + (cy + bore / 2) + ' h' + 2 * Rc, stroke: EDGE, strokeWidth: 1.6 }));
    // flow streak through the open part of the bore
    streakEl = h('line', {
      x1: cx - Rc + 3, x2: cx + Rc - 3, strokeLinecap: 'round', opacity: 0.8, className: 'flow',
      style: { animationDirection: flowDir < 0 ? 'reverse' : 'normal' }
    });
    sym.push(streakEl, runG);
    gateEl = h('rect', { x: cx - 8, width: 16, rx: 1.5, fill: GATE, stroke: EDGE, strokeWidth: 1.8 });
    sym.push(gateEl);

    /* position needle: left = shut, right = open. `stroke`, NOT `all` (#613 wave 3) — the needle's x2/y2 sweep with
     * openFrac every broadcast; only the open/closed colour is a discrete event. */
    sym.push(h('circle', { cx: cx, cy: cy, r: 3.2, fill: '#7d92a0', stroke: EDGE, strokeWidth: 1.4 }));
    needleEl = h('line', { x1: cx, y1: cy, x2: cx + rNeed, y2: cy, stroke: CYAN, strokeWidth: 2.6, strokeLinecap: 'round', style: { transition: 'stroke 0.35s ease' } });
    sym.push(needleEl);

    // short stem + drive flat pointing away from the flow, marking this as a driven valve
    sym.push(h('rect', { x: cx - 2, y: cy - Rc - 6, width: 4, height: 8, rx: 1, fill: CUTHI, stroke: EDGE, strokeWidth: 0.7 }));
    sym.push(h('rect', { x: cx - 6, y: cy - Rc - 12, width: 12, height: 7, rx: 1.5, fill: CUT, stroke: EDGE, strokeWidth: 1 }));
    sigEl = h('circle', { cx: cx, cy: cy - Rc - 8.5, r: 1.7, fill: CYAN });
    sym.push(sigEl);

    // wrap symbol; rotate 90° for vertical orientation
    var rot = orient === 'vertical' ? 90 : 0;
    var symG = h('g', { transform: 'rotate(' + rot + ' ' + cx + ' ' + cy + ')' }, sym);

    // ---- connection necks + flanges + ports (computed per orientation, upright) ----
    var along = orient === 'vertical' ? [0, 1] : [1, 0]; // unit vector of the pipe run
    function dirFor(s) { return orient === 'vertical' ? (s < 0 ? 'up' : 'down') : (s < 0 ? 'left' : 'right'); }

    var connG = h('g', null); // scale-compensated stub group, filled by rebuildConns
    var scale = 1;

    function mkPort(id, s) {
      var el = h('circle', {
        cx: cx + along[0] * s * R, cy: cy + along[1] * s * R, r: 0.75, fill: 'none',
        'data-port': id, 'data-fluid': fluidKey, 'data-phase': '', 'data-temp': '',
        'data-dir': dirFor(s), 'data-size': vsize, 'data-out': (s * flowDir > 0 ? '1' : '0'), 'data-active': '1'
      });
      portEls[id] = el;
      return el;
    }

    // click target + hover ring (upright, centered on body)
    var hit = h('circle', {
      className: clickable ? 'cv-hit' : undefined, cx: cx, cy: cy, r: R - 2, fill: 'rgba(0,0,0,0)',
      style: { cursor: clickable ? 'pointer' : 'default', pointerEvents: clickable ? 'auto' : 'none' },
      onClick: clickable ? function () { env.onControl('toggle', st.openFrac < 0.5 ? 1 : 0); } : undefined
    });
    var hoverring = h('path', { className: 'cv-hoverring', d: BODY, fill: 'none', stroke: CYAN, strokeWidth: 5, opacity: 0, filter: 'url(#' + GLOW + ')', style: { pointerEvents: 'none' } });

    var svg = h('svg', {
      viewBox: '40 40 60 60',
      style: { width: '100%', height: '100%', display: 'block', overflow: 'visible' }
    }, defs, symG, connG, mkPort('a', -1), mkPort('b', 1), hit, hoverring);

    // Necks are rebuilt only on scale change (so the dash animation never restarts);
    // fluid recolor + flow show/hide are cheap in-place mutations via colorizeConns.
    function rebuildConns() {
      var sc = scale || 1, kP = 1 / sc;
      connG.setAttribute('transform', 'scale(' + kP.toFixed(4) + ')');
      runG.setAttribute('transform', 'scale(' + kP.toFixed(4) + ')');
      RD.BoardH.clear(connG); RD.BoardH.clear(runG);
      [-1, 1].forEach(function (sg) {
        var ex = (cx + along[0] * sg * (Rc - 1)) * sc, ey = (cy + along[1] * sg * (Rc - 1)) * sc;
        var px = (cx + along[0] * sg * R) * sc, py = (cy + along[1] * sg * R) * sc;
        var pg = K.pipe({ x1: ex, y1: ey, x2: px, y2: py, d: sizeD, fluid: { bore: '#000000', flow: '#ffffff' }, flow: true, dir: sg * flowDir > 0 ? 1 : -1 });
        legs.neck(sg < 0 ? 'a' : 'b', pg, [px, py], [ex, ey]);
        connG.appendChild(pg);
        connG.appendChild(K.flange({ x: px, y: py, angle: orient === 'vertical' ? 90 : 0, d: sizeD }));
      });
      runEl = K.flowLine({ x1: 0, y1: 0, x2: 1, y2: 0, d: sizeD, fluid: { bore: '#000000', flow: '#000000' }, dir: flowDir });
      runG.appendChild(runEl);
      placeRun();
    }
    /* through the opening under the gate, along the body's own axis (the symbol is turned for a vertical run; the ends of its
     * bore are the necks' inner ends either way) */
    function placeRun() {
      var sc = scale || 1, gap = st.gap || 0, y = (cy + bore / 2 - gap / 2) * sc;
      if (!runEl) return;
      legs.bore(runEl, [(cx - Rc + 1) * sc, y], [(cx + Rc - 1) * sc, y], +Math.max(1, Math.min(sizeD, gap * sc)).toFixed(1));
      legs.seat();
    }

    var applied = {};
    function applyState(force) {
      var openFrac = Math.max(0, Math.min(1, st.openFrac));
      if (!force && applied.openFrac === openFrac && applied.contents === st.contents && applied.temp === st.temp && applied.flow === st.flow && applied.speed === st.speed) return;
      applied.openFrac = openFrac; applied.contents = st.contents; applied.temp = st.temp; applied.flow = st.flow; applied.speed = st.speed;

      var fl = st.contents ? K.phaseTempColor(st.contents, st.temp) : (K.FLUIDS[fluidKey] || K.FLUIDS.coolWater);
      var isEmpty = !!fl.empty;
      var open = openFrac > 0.02; // source: flow > 2 (%)
      var wet = open && !isEmpty && st.flow;   // flowing (streak + downstream pipe); st.flow gates a "open but not flowing" valve
      st.fl = fl; st.wet = wet;

      channelEl.setAttribute('fill', isEmpty ? EMPTY : fl.bore);
      // the gate: its lower edge sits at the bore's floor when shut and clears the bore at 100 %. A valve that is open at
      // all shows a gap of at least 3 units (2 px), so 5 % does not read as shut.
      var gap = open ? Math.max(3, bore * openFrac) : 0;
      var foot = cy + bore / 2 - gap, top = Math.max(GTOP, foot - bore - 1);
      gateEl.setAttribute('y', top.toFixed(2));
      gateEl.setAttribute('height', (foot - top).toFixed(2));

      // The moving streak takes the FLUID'S DASH COLOUR, not a fixed near-white (#357). It was
      // hardcoded '#f2fbff', so every valve on the board showed a pale streak while the pipe it
      // sits in showed the fluid — the one place on the plant where a fitting disagreed with its
      // own line, and the owner's "valves STILL have the light colored dashes" after #350.
      // `fl.flow` is the DARKER of the pair since #350 item 20 inverted the convention, and it is
      // exactly what the adjoining pipe's dashes use, so a dash crosses the valve unchanged.
      if (wet && st.contents !== 'steam') {
        streakEl.style.display = '';
        streakEl.setAttribute('stroke', fl.flow);
        streakEl.setAttribute('stroke-width', String(Math.max(1.6, bore * 0.24 * openFrac + 0.6)));
        streakEl.setAttribute('y1', (foot + gap / 2).toFixed(2)); streakEl.setAttribute('y2', (foot + gap / 2).toFixed(2));
        streakEl.setAttribute('opacity', String(0.4 + 0.4 * openFrac));
      } else {
        streakEl.style.display = 'none';
      }

      // gauge needle sweep: 180° (closed) → 0° (open)
      var aN = 180 * (1 - openFrac) * D2R;
      needleEl.setAttribute('x2', String(cx + Math.cos(aN) * rNeed));
      needleEl.setAttribute('y2', String(cy - Math.sin(aN) * rNeed));
      needleEl.setAttribute('stroke', open ? CYAN : '#6b8598');
      sigEl.setAttribute('fill', open ? CYAN : '#4a5b67');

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

      st.gap = gap;
      placeRun();
      legs.update({ bore: fl.bore, flow: fl.flow, phase: st.contents || 'water', temp: st.temp, speed: st.speed, sys: st.sys, rev: false, moving: true, still: 0 }, wet);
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
      }
      if (props.flow != null) st.flow = !!props.flow;
      applyState(false);
    }

    function destroy() {
      if (unwatch) { unwatch(); unwatch = null; }
    }

    return { el: svg, update: update, destroy: destroy, joinPipe: legs.joinPipe, paintLeg: legs.paintLeg, legEls: legs.legEls };
  }
})();
