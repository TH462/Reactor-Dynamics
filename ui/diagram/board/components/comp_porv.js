/* comp_porv.js — PORV (spring-bonnet angle relief valve), ported from
 * inbox/design_import/PORV.dc.html per ui/diagram/board/PORTING_CONTRACT.md.
 *
 * update({ open, flowing, contents, temp, outContents, outTemp }) — `open` drives the stem/disc lift and
 * body-stroke glow (the VALVE POSITION); `flowing` drives the vent plume, status
 * glow and port data-active (the ACTUAL DISCHARGE). They differ when the PORV is
 * stuck open but the block valve has isolated the line: the disc stays lifted
 * (open) yet nothing vents (flowing=false), so closing the block visibly stops
 * the plume/flow. `flowing` defaults to `open` for callers that pass only `open`.
 * `contents`/`temp` are what stands at the inlet and `outContents`/`outTemp` what the discharge line carries, the same
 * phase and temperature the pipe on each side is drawn with, so a relief valve passing water is not drawn passing steam.
 * Left out, both sides are cfg.fluid (steam).
 * The body click only emits env.onControl('toggle', !openProp); visual state
 * changes only via update(). The draggable indication card is stripped.
 * Redrawn 2026-12-22 in section, to match the redrawn components: the inlet passage comes up to the seat,
 * the disc sits on it (shut) or stands clear of it (open), and the outlet takes the fluid's colour only
 * while it discharges. The board draws it at 0.38 px per unit, the code safeties at 0.23.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['PORV'] = { build: build };

  function ensureStyles() {
    if (document.getElementById('bd-porv-styles')) return;
    var s = document.createElement('style');
    s.id = 'bd-porv-styles';
    s.textContent =
      '.porv-hit:hover + .porv-hoverring{opacity:0.75}' +
      '.porv-hit:active + .porv-hoverring{opacity:1}' +
      '@keyframes porvVent{' +
        '0%{transform:translate(0,0);opacity:0}' +
        '16%{opacity:.8}' +
        '100%{transform:translate(-46px,-12px);opacity:0}' +
      '}';
    (document.head || document.documentElement).appendChild(s);
  }

  function build(cfg, env) {
    ensureStyles();
    var h = env.h;
    var K = env.StdPipe.createKit(h);

    var CYAN = '#4fe3ff';
    var EDGE = '#0a1218', CUT = '#4a5e6c', CUTHI = '#8ea4b3', EMPTY = '#0b141b', STEEL = '#7d92a0';
    var cx = 85;
    // ---- orientation (item `rot` / `flip`) -------------------------------------------
    // These are PORV-specific props, not a generic tile transform: the builder passes them
    // straight into this component (<dc-import name="PORV" flip rotate>), and a quarter
    // turn there also swaps the item's width/height so the grab box still matches the art.
    // FLIP mirrors the whole valve about the inlet centreline (x = cx), so the discharge
    // swings to the other side while the bottom inlet nozzle stays put.
    // ROT is quarter turns about (79, 81). The art overflows its box on the quarter turns
    // (the valve is tall and narrow) — fine, the svg is overflow:visible — but every port's
    // data-dir MUST turn with it or the pipe router leaves the fitting the wrong way.
    var flip = cfg.flip === true;
    var rq = ((Math.round((+cfg.rot || +cfg.rotate || 0) / 90) % 4) + 4) % 4;
    var ROT_DIR = {
      down:  ['down', 'left', 'up', 'right'],
      left:  ['left', 'up', 'right', 'down'],
      up:    ['up', 'right', 'down', 'left'],
      right: ['right', 'down', 'left', 'up']
    };
    function rdir(d) { return (ROT_DIR[d] || ROT_DIR.right)[rq]; }
    var fluidKey = cfg.fluid || 'steam';
    var portSize = cfg.psize || 'small';
    var glowOn = cfg.glow == null ? true : !!cfg.glow;
    var fl = K.FLUIDS[fluidKey] || K.FLUIDS.steam;
    var GLOW = env.uid('porvGlow');
    /* filter-free open-flow halo (#613 wave 4) — see RD.BoardH.softGlow. */
    var gGlow = RD.BoardH.softGlow(env.uid('porvOGlow'), fl.bore);

    var openProp = false;   // last `open` received from update() — click emits its inverse
    var appliedOpen = null; // last disc-position value applied to the DOM
    var appliedFlow = null; // last discharge (plume/flow) value applied to the DOM
    var VENT_STEAM = '#d7dde1', outBore = fl.bore;
    var inFl = side(function (c) { inletBore.setAttribute('fill', c.bore); });
    var outFl = side(function (c, water) {
      outBore = c.bore;
      if (appliedFlow) chamber.setAttribute('fill', outBore);
      gGlow.setColor(outBore);
      ventG.setAttribute('fill', water ? outBore : VENT_STEAM);
    });
    // one side's colour, looked up again only when its phase changes or its temperature moves half a degree
    function side(paint) {
      var ph = null, t = null;
      return function (contents, temp) {
        if (!contents || (contents === ph && Math.abs(temp - t) < 0.5)) return;
        ph = contents; t = temp;
        paint(K.phaseTempColor(contents, temp), contents === 'water');
      };
    }

    var flD = (K.SIZES && K.SIZES[portSize]) || 4;
    var sc = 1;
    function flTransform(fx, fy) {
      return 'translate(' + fx + ' ' + fy + ') scale(' + (1 / sc).toFixed(4) +
        ') translate(' + (-fx) + ' ' + (-fy) + ')';
    }

    var defs = h('defs', { key: 'defs' }, [
      /* #613 wave 4: the open-flow halo is a radial-gradient fill now. The blur STAYS for the
       * hover ring below — a ring's glow is a blurred STROKE and a gradient has no equivalent.
       * Hiding it when not hovered was tried and measured at nothing (4014 vs 3993 ms of
       * raster), so an opacity-0 filtered element is already skipped by the rasteriser. */
      gGlow.def,
      h('filter', { key: 'glow', id: GLOW, x: '-80%', y: '-80%', width: '260%', height: '260%' }, [h('feGaussianBlur', { key: 0, stdDeviation: '6' })])
    ]);

    // ---- discharge vent when the valve is lifted (steam vents right at the flange
    // face). Built once, shown/hidden by update(); animations only run while shown. ----
    var vent = [
      h('polygon', { key: 'plume', points: '53,115 53,133 17,141 17,107', opacity: 0.12 })
    ];
    for (var i = 0; i < 5; i++) {
      vent.push(h('circle', { key: 'pv' + i, cx: 51, cy: 124, r: 3 + (i % 3), opacity: 0.78,
        style: { animation: 'porvVent ' + (0.9 + (i % 3) * 0.25).toFixed(2) + 's linear infinite', animationDelay: (i * 0.16).toFixed(2) + 's', transformBox: 'fill-box' } }));
    }
    // `control: false` (the code safeties) draws at 18 px on the board, where the cyan stroke alone does not read: its
    // plume is drawn 1.8x about the outlet, and a cyan wash lights the body and bonnet while open (critic H1, 2026-12-11).
    var small = cfg.control === false;
    var ventG = h('g', { key: 'vent', fill: VENT_STEAM, style: { display: 'none' }, transform: small ? 'translate(53 124) scale(1.8) translate(-53 -124)' : null }, vent);
    var litG = small ? h('g', { key: 'lit', style: { display: 'none', pointerEvents: 'none' } }, [
      h('rect', { key: 'lb', x: 58, y: 100, width: 54, height: 48, rx: 16, fill: CYAN, opacity: 0.55 }),
      h('rect', { key: 'lo', x: 72, y: 40, width: 26, height: 52, rx: 6, fill: CYAN, opacity: 0.4 })]) : null;

    // status glow behind body when open
    var glowC = h('circle', { key: 'oglow', cx: cx, cy: 124, r: 52, fill: gGlow.paint, opacity: 0.2, style: { display: 'none' } });

    // ---- angle valve body (bottom inlet, left outlet) ----
    var bodyRect = h('rect', { key: 'body', 'data-relief-body': '1', x: 58, y: 100, width: 54, height: 48, rx: 6, fill: CUT, stroke: CUTHI, strokeWidth: 2.4, style: { transition: 'stroke 0.4s ease' } });
    var chamberFill = 'M57,115 H103 V131 H57 Z';   // outlet chamber, through the left wall
    var inletBore = h('rect', { key: 'inBore', x: 76, y: 131, width: 18, height: 21, fill: fl.bore, stroke: EDGE, strokeWidth: 2 });
    var chamber = h('path', { key: 'chamber', d: chamberFill, fill: EMPTY, stroke: EDGE, strokeWidth: 2 });

    // ---- spring bonnet stack ----
    var bonnet = [
      h('rect', { key: 'bonnet', x: 71, y: 38, width: 28, height: 54, rx: 3, fill: EMPTY, stroke: CUTHI, strokeWidth: 3 }),   // spring housing, cut open
      h('path', { key: 'spring', d: 'M76,46 L94,54 L76,62 L94,70 L76,78 L94,86', fill: 'none', stroke: '#a7b8c3', strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' }),
      h('rect', { key: 'bnf', x: 62, y: 89, width: 46, height: 12, rx: 2, fill: STEEL, stroke: EDGE, strokeWidth: 1.6 }),   // bonnet base flange
      h('rect', { key: 'cap', x: 67, y: 28, width: 36, height: 12, rx: 2, fill: STEEL, stroke: EDGE, strokeWidth: 1.6 }),
      h('rect', { key: 'screw', x: 78, y: 14, width: 14, height: 14, rx: 2, fill: CUT, stroke: EDGE, strokeWidth: 1.6 }),   // adjusting screw
      h('line', { key: 'lever', x1: cx, y1: 22, x2: 53, y2: 12, stroke: STEEL, strokeWidth: 5, strokeLinecap: 'round' })   // test lever
    ];

    // ---- stem + seat disc (lifts when open) ----
    var plugG = h('g', { key: 'plug', style: { transform: 'translateY(12px)', transition: 'transform 0.4s ease' } }, [
      h('rect', { key: 'stem', x: cx - 3, y: 90, width: 6, height: 24, fill: CUTHI }),
      h('rect', { key: 'disc', x: cx - 14, y: 112, width: 28, height: 8, rx: 1.5, fill: '#c4d3dc', stroke: EDGE, strokeWidth: 1.6 })
    ]);

    // ---- flanges (mating faces) — constant canvas px, sized by port ----
    var inFlG = h('g', { key: 'inFl', transform: flTransform(cx, 152) }, K.flange({ key: 'f', x: cx, y: 152, angle: 90, d: flD }));  // inlet: vertical pipe (down)
    var outFlG = h('g', { key: 'outFl', transform: flTransform(54, 124) }, K.flange({ key: 'f', x: 54, y: 124, angle: 0, d: flD })); // outlet: horizontal pipe (left)

    // ---- connection ports (read by the board's scanPorts) — right at the flange face ----
    var portIn = h('circle', { key: 'pIn', cx: cx, cy: 154, r: 0.75, fill: 'none', 'data-port': 'in', 'data-fluid': fluidKey, 'data-dir': rdir('down'), 'data-size': portSize, 'data-out': '0', 'data-active': '0' });
    var portOut = h('circle', { key: 'pOut', cx: 52, cy: 124, r: 0.75, fill: 'none', 'data-port': 'out', 'data-fluid': fluidKey, 'data-dir': rdir(flip ? 'right' : 'left'), 'data-size': portSize, 'data-out': '1', 'data-active': '0' });

    // ---- click target + hover ring (hit must stay the adjacent sibling before the ring) ----
    // `control: false` (the pressurizer code safeties, owner 2026-12-11: "There are no controls, because the real
    // valves are spring-loaded with no switch"): the same art with no click, no pointer and no hover ring, so nothing
    // on it invites a press. The transparent hit circle stays, for the hover help.
    var ctl = cfg.control !== false;
    var hit = h('circle', ctl ? { key: 'hit', className: 'porv-hit', cx: cx, cy: 118, r: 46, fill: 'rgba(0,0,0,0)', style: { cursor: 'pointer' },
      onClick: function () { env.onControl('toggle', !openProp); } } : { key: 'hit', cx: cx, cy: 118, r: 46, fill: 'rgba(0,0,0,0)' });
    var hoverring = ctl ? h('circle', { key: 'hoverring', className: 'porv-hoverring', cx: cx, cy: 124, r: 30, fill: 'none', stroke: CYAN, strokeWidth: 5, opacity: 0, filter: 'url(#' + GLOW + ')', style: { pointerEvents: 'none' } }) : null;

    // Fill the tile (like every other component) so the item's authored box sets the
    // on-canvas size and the data-port markers land where the builder placed them — a
    // fixed-px svg centered in a smaller tile put the ports ~60px low and bent the pipes.
    var svg = h('svg', { viewBox: '44 5 70 152', preserveAspectRatio: 'xMidYMid meet', style: { width: '100%', height: '100%', overflow: 'visible', display: 'block' } },
      (function () {
        // Rotate first, then mirror — SVG applies a transform list left to right, and this
        // is the order the design source composes it in. Getting it backwards puts a
        // rotated+flipped valve 180° out.
        var xf = [rq ? 'rotate(' + (rq * 90) + ' 79 81)' : '',
                  flip ? 'translate(' + (2 * cx) + ',0) scale(-1,1)' : ''].filter(Boolean).join(' ');
        var g = h('g', { key: 'porvScene' }, [defs, ventG, glowC, bodyRect, inletBore, chamber, plugG, bonnet, inFlG, outFlG, litG, portIn, portOut, hit, hoverring].filter(Boolean));
        if (xf) g.setAttribute('transform', xf);
        return g;
      })());

    var unwatch = env.StdPipe.watchScale(svg, function (s) {
      if (Math.abs(s - sc) / s > 0.015) {
        sc = s;
        inFlG.setAttribute('transform', flTransform(cx, 152));
        outFlG.setAttribute('transform', flTransform(54, 124));
      }
    });

    function update(props) {
      props = props || {};
      var open = !!props.open;
      // `flowing` = steam actually discharging. Defaults to `open` (API parity),
      // but the board passes false when the block valve isolates a stuck-open PORV.
      var flowing = props.flowing != null ? !!props.flowing : open;
      openProp = open;
      inFl(props.contents, props.temp);
      outFl(props.outContents, props.outTemp);
      // Disc position + body-open glow track `open`, which the board feeds from the commanded-position indication (#943), not the true disc.
      if (open !== appliedOpen) {
        appliedOpen = open;
        bodyRect.setAttribute('stroke', open ? CYAN : CUTHI);
        plugG.style.transform = open ? 'translateY(0px)' : 'translateY(12px)';
        if (litG) litG.style.display = open ? '' : 'none';
      }
      // Plume + status glow + downstream pipe flow track the DISCHARGE — so an
      // isolated stuck-open PORV shows its disc lifted but vents nothing.
      if (flowing !== appliedFlow) {
        appliedFlow = flowing;
        ventG.style.display = flowing ? '' : 'none';
        chamber.setAttribute('fill', flowing ? outBore : EMPTY);
        glowC.style.display = (glowOn && flowing) ? '' : 'none';
        portIn.setAttribute('data-active', flowing ? '1' : '0');
        portOut.setAttribute('data-active', flowing ? '1' : '0');
      }
    }

    function destroy() {
      if (unwatch) { unwatch(); unwatch = null; }
    }

    return { el: svg, update: update, destroy: destroy };
  }

  /* RELIEF (QUENCH) TANK -- the box the PORV tailpipe drops into (owner 2026-11-13: "the leak is nearly invisible").
   * It was a bare box. The plant publishes NO relief-tank level, and none is added (its PRESSURE is modelled since 2026-12-12
   * and drawn over this art as the board value bdPrtPress, not by this component): this
   * art shows only that coolant is ARRIVING (`receiving`, from the indicated PORV position AND an open block valve (#943)) and what it is
   * (`contents`, steam or water). So it is a RECEIVING treatment -- a wash in the arriving phase's own colour, a falling
   * drip and an amber rim -- never a level, because a rising level would be a number nothing computed. CSS-driven, steady
   * under any sim speed; reduced motion keeps the wash and rim and drops the drip. */
  RD.BoardComps['Relief Tank'] = { build: buildTank };
  function buildTank(cfg, env) {
    var h = env.h;
    if (!document.getElementById('bd-reliefTank-styles')) {
      var st = document.createElement('style');
      st.id = 'bd-reliefTank-styles';
      st.textContent = '@keyframes rtDrip{0%{transform:translateY(0);opacity:0}15%{opacity:1}100%{transform:translateY(15px);opacity:0}}' +
        '@keyframes rtRim{0%,100%{opacity:.55}50%{opacity:1}}' +
        '.rt-recv .rt-drip{animation:rtDrip .7s linear infinite}.rt-recv .rt-drip2{animation-delay:.35s}' +
        '.rt-recv .rt-rim{animation:rtRim 1s ease-in-out infinite}' +
        '@media (prefers-reduced-motion: reduce){.rt-recv .rt-drip,.rt-recv .rt-rim{animation:none!important}.rt-recv .rt-rim{opacity:1}}';
      (document.head || document.documentElement).appendChild(st);
    }
    /* A HORIZONTAL TANK ON TWO SADDLES, cut open (owner, 2026-12-23: the plant's equipment should "look like a machine"). It was a
     * rounded box. Still no level: the inside is dark until something arrives. */
    var W = 50, H = 35, px = cfg.portOff != null ? cfg.portOff : 17, EDGE = '#0a1218';
    var SHELL = 'M6,1 H44 C51,3 51,26 44,28 H6 C-1,26 -1,3 6,1 Z', HOLLOW = 'M7,4 H43 C47.5,6 47.5,23 43,25 H7 C2.5,23 2.5,6 7,4 Z';
    var wash = h('path', { d: HOLLOW, fill: '#8a949a', opacity: 0.7, style: { display: 'none' } });
    var rim = h('path', { 'class': 'rt-rim', d: SHELL, fill: 'none', stroke: '#f0a53b', strokeWidth: 2, style: { display: 'none' } });
    var d1 = h('circle', { 'class': 'rt-drip', cx: px, cy: 3, r: 2.2, fill: '#cfd8dd', style: { display: 'none' } });
    var d2 = h('circle', { 'class': 'rt-drip rt-drip2', cx: px, cy: 3, r: 1.6, fill: '#cfd8dd', style: { display: 'none' } });
    var svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', 'data-relief-tank': '1',
      style: { width: '100%', height: '100%', overflow: 'visible', display: 'block' } },
      [10, 34].map(function (x) { return h('path', { d: 'M' + x + ',25 h6 l2,8 h-10 Z', fill: '#5d7383', stroke: EDGE, strokeWidth: 0.9 }); }),
      h('path', { d: SHELL, fill: '#4a5e6c', stroke: '#8ea4b3', strokeWidth: 1 }), h('path', { d: HOLLOW, fill: '#121c24', stroke: EDGE, strokeWidth: 1 }),
      h('path', { d: 'M9,6.5 H41', stroke: '#3a4a56', strokeWidth: 2, strokeLinecap: 'round' }),
      wash, rim, d1, d2,
      h('circle', { cx: px, cy: 0, r: 0.75, fill: 'none', 'data-port': 'in', 'data-fluid': 'steam', 'data-dir': 'up', 'data-size': 'small', 'data-out': '0' }),
      // the pressurizer code safeties' discharge, only where the board asks for it: through the left wall at safetyPortY
      // (owner 2026-12-13, "goes into the tank from the left"), else through the bottom at safetyPortX (2026-12-11)
      cfg.safetyPortY != null ? h('circle', { cx: 0, cy: cfg.safetyPortY, r: 0.75, fill: 'none', 'data-port': 'safety', 'data-fluid': 'steam', 'data-dir': 'left', 'data-size': 'small', 'data-out': '0' })
        : cfg.safetyPortX != null ? h('circle', { cx: cfg.safetyPortX, cy: H, r: 0.75, fill: 'none', 'data-port': 'safety', 'data-fluid': 'steam', 'data-dir': 'down', 'data-size': 'small', 'data-out': '0' }) : null);
    var lastRecv = null, lastContents = null;
    function update(props) {
      props = props || {};
      var recv = props.receiving === true, contents = props.contents === 'water' ? 'water' : 'steam';
      if (recv !== lastRecv) {
        lastRecv = recv;
        svg.setAttribute('class', recv ? 'rt-recv' : '');
        [wash, rim, d1, d2].forEach(function (e) { e.style.display = recv ? '' : 'none'; });
      }
      if (contents !== lastContents) {
        lastContents = contents;
        wash.setAttribute('fill', contents === 'water' ? '#2a6fb8' : '#8a949a');
      }
    }
    return { el: svg, update: update, destroy: function () {} };
  }
})();
