/* comp_tee.js — pipe fittings: the tee, and the drawing the four-way cross (comp_cross.js) shares.
 * Ported from the Claude Design project's "Tee.dc.html" (project 6ad9a164, read 2026-07-27).
 *
 * A tee has three legs: A and B on the straight run, C on the branch. Each is independently
 * 'in' (feeds the fitting), 'out' (fed by it) or 'off' (secured: full, and still).
 *
 * EACH LEG IS DRAWN FROM THE PIPE IT JOINS (owner, 2026-12-11: "The tee couplings often do not
 * match the pipe color and motion of the water and steam"). A fitting used to take ONE colour, speed
 * and direction from the driver and paint all its legs with it. MEASURED over four accidents, 246
 * snapshots: 246 of 246 wrong colour on the charging and injection branches, 60 on every loop tee
 * (the fitting drew steam at the leg temperature, the pipes at their fixed steam tone), and 238 of
 * 246 wrong motion on the surge branch. The board now hands every leg its pipe (`joinPipe`, once per
 * layout) and that pipe's state whenever it changes (`paintLeg`), so the two cannot disagree. The
 * driver props still set what the PORTS report; on a bare mount, with no pipes, they draw the legs.
 *
 * ONE PIECE OF PIPE (owner, 2026-12-23: "Adjust the tees to that it looks like the cross pipe is actually connected to the
 * main pipe. We could probably drop the tee piece with flanges and tie the cross pipe into the main pipe better visually.").
 * No flanges, here or from the board (pwr_board.js buildPipes). All legs are painted a layer at a time: every wall, then every
 * bore, then every line of marks, so no wall crosses the mouth of the branch. Two small fillets are the weld; the branch's
 * colour runs into the main pipe's over its last few pixels, and each leg still meets its own pipe in that pipe's colour. The
 * legs reach LAP px over their pipes, because two butt ends at a fraction of a pixel leave a dark hairline.
 *
 * Board mount is ART ONLY: embedded crop viewBox '60 60 20 20', every port at R=10 from centre, so
 * the leg ends sit on the tile edges and land on grid lines like the valves (NUDGE_KINDS).
 *
 * Item props differ in name from the design editor's: psize (not size), teeOrient (not orientation),
 * flow (not rate). Both spellings are accepted.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};

  var DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var CX = 70, CY = 70, R = 10, LAP = 0.75;

  // legs: [{ id, v:[x,y], size:'small|medium|large', def:'in|out|off' }], branches first so the run paints over the joint
  function buildFitting(cfg, env, legs) {
    var h = env.h, K = env.StdPipe.createKit(h);
    function sense(v) { return v === 'in' || v === 'out' || v === 'off'; }
    function prop(id) { return 'leg' + id.toUpperCase(); }
    var st = {
      contents: cfg.contents != null ? cfg.contents : 'water',
      temp: cfg.temp != null ? +cfg.temp : 290,
      rate: Math.max(0, Math.min(100, cfg.flow != null ? +cfg.flow : (cfg.rate != null ? +cfg.rate : 100))),
      speed: Math.max(0.1, Math.min(4, +(cfg.speed != null ? cfg.speed : 1) || 1))
    };
    var authoredRate = st.rate;   // the diagram's flow slider: `flowing` gates it, `flow` overrides it
    legs.forEach(function (L) {
      L.bore = (K.SIZES && K.SIZES[L.size]) || 8;
      L.dir = L.v[0] ? (L.v[0] < 0 ? 'left' : 'right') : (L.v[1] < 0 ? 'up' : 'down');
      L.st = sense(cfg[prop(L.id)]) ? cfg[prop(L.id)] : L.def;
      /* the sense a SECURED leg still has. The board reads which way a pipe runs off these ports once, at
       * layout; an 'off' leg used to report "not an outlet", so a steam dump or atmospheric dump that was
       * shut at that moment drew its steam flowing BACKWARDS into the header for the rest of the session. */
      L.way = L.st !== 'off' ? L.st : L.def;
      L.port = h('circle', { cx: CX + L.v[0] * R, cy: CY + L.v[1] * R, r: 0.75, fill: 'none',
        'data-port': L.id, 'data-dir': L.dir, 'data-size': L.size, 'data-out': '0', 'data-active': '0' });
    });
    var geomG = h('g', null);
    var svg = h('svg', { viewBox: '60 60 20 20',
      style: { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' } },
      geomG, legs.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).map(function (L) { return L.port; }));

    var scale = null, mixCol = null;
    function moving() {   // flow only moves when something feeds the fitting AND something takes it away
      var i = legs.some(function (L) { return L.st === 'in'; }), o = legs.some(function (L) { return L.st === 'out'; });
      return st.rate > 2 && st.contents !== 'empty' && i && o;
    }
    function set(el, k, v) { v = String(v); if (el.getAttribute(k) !== v) el.setAttribute(k, v); }

    // Geometry is drawn once per scale; everything a transient moves is an attribute on it (no rebuild, so no flash).
    function rebuild() {
      var sc = scale || 1, geom = [], walls = [], bores = [], blends = [], marks = [], run = legs[legs.length - 1];
      RD.BoardH.clear(geomG);
      legs.forEach(function (L) {
        var c = [CX * sc, CY * sc], p = [(CX + L.v[0] * R) * sc + L.v[0] * LAP, (CY + L.v[1] * R) * sc + L.v[1] * LAP];
        L.len = R * sc;
        // world-space dash anchor for a leg no pipe joins: legs are drawn at (viewBox units * sc) from 60,60
        L.g = K.pipe({ x1: c[0], y1: c[1], x2: p[0], y2: p[1], d: L.bore,
          phaseX: (cfg.left || 0) - 60 * sc, phaseY: (cfg.top || 0) - 60 * sc,
          fluid: { bore: '#000000', flow: '#000000' }, flow: true, dir: L.way === 'in' ? -1 : 1, speed: st.speed });
        L.wall = L.g.childNodes[0]; L.b = L.g.childNodes[1]; L.f = L.g.childNodes[2];
        L.c = c; L.p = p;
        L.b.setAttribute('points', c.join(',') + ' ' + (p[0] + L.v[0]) + ',' + (p[1] + L.v[1]));   // a px past its wall: no wall shows through the seam
        walls.push(L.wall); bores.push(L.b); marks.push(L.f);
        if (L.id === 'c' || L.id === 'd') {   // a branch: x along it from the centre, y across it
          var wo = function (d) { return d / 2 + Math.max(1.5, d * 0.2); }, y0 = wo(run.bore), x0 = wo(L.bore), f = Math.min(3, L.len - y0);
          var at = function (x, y) { return (c[0] + L.v[0] * x - L.v[1] * y).toFixed(2) + ',' + (c[1] + L.v[1] * x + L.v[0] * y).toFixed(2); };
          [-1, 1].forEach(function (m) {
            if (f > 0.5) walls.push(h('path', { 'data-role': 'tee-weld', fill: L.wall.getAttribute('stroke'), d: 'M' + at(y0 - 0.5, m * (x0 + f)) + ' L' + at(y0, m * (x0 + f)) + ' Q' + at(y0, m * x0) + ' ' + at(y0 + f, m * x0) + ' L' + at(y0 + f, m * (x0 - 0.5)) + ' L' + at(y0 - 0.5, m * (x0 - 0.5)) + ' Z' }));
          });
          var id = env.uid('teeMix'), m0 = run.bore / 2 - 0.5, m1 = m0 + (L.len - m0) * 0.8, e0 = at(m0, 0).split(','), e1 = at(m1, 0).split(',');
          L.mix = [0.95, 0].map(function (o, i) { return h('stop', { offset: i, stopColor: '#000000', stopOpacity: o }); });
          blends.push(h('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: e0[0], y1: e0[1], x2: e1[0], y2: e1[1] }, L.mix),
            h('path', { 'data-role': 'tee-mix', fill: 'url(#' + id + ')', d: 'M' + at(m0, -L.bore / 2) + ' L' + at(m1, -L.bore / 2) + ' L' + at(m1, L.bore / 2) + ' L' + at(m0, L.bore / 2) + ' Z' }));
        }
      });
      mixCol = null;
      geom = walls.concat(bores, blends, marks);
      geomG.appendChild(h('g', { transform: 'scale(' + (1 / sc).toFixed(4) + ')' }, geom));
      legs.forEach(function (L) { seat(L); L.key = null; });
      paint();
    }

    // a leg's marks carry on from its pipe's unbroken (std_pipe seat); its first point stands LAP px up the pipe
    function seat(L) { if (L.join && L.f) env.StdPipe.seat(L.f, [L.p, L.c], L.join, -LAP); }

    function paintLeg(L, s) {
      var key = [s.bore, s.flow, s.moving, s.speed, s.rev, s.sys, s.phase, s.v, s.strat].join('|');
      if (key === L.key || !L.g) return;
      L.key = key;
      set(L.b, 'stroke', s.bore);
      if (L.id === 'a' && s.bore !== mixCol) {   // what each branch's colour runs into
        mixCol = s.bore;
        legs.forEach(function (B) { if (B.mix) B.mix.forEach(function (e) { set(e, 'stop-color', s.bore); }); });
      }
      if (!L.f) return;
      env.StdPipe.follow(L.f, s);
    }

    function paint() {
      var fl = env.StdPipe.fluidAt(st.contents, st.temp, st.v), mv = moving();
      legs.forEach(function (L) {
        set(L.port, 'data-phase', st.contents);
        set(L.port, 'data-temp', st.temp);
        set(L.port, 'data-out', L.way === 'out' ? '1' : '0');
        // a fitting driven to flowing:false must stop the pipes joined to it as well (#236)
        set(L.port, 'data-active', mv && L.st !== 'off' ? '1' : '0');
        if (L.join) { if (L.state) paintLeg(L, L.state); }
        else paintLeg(L, { bore: fl.bore, flow: fl.flow, moving: mv && L.st !== 'off', speed: st.speed, rev: false, sys: '', still: 0, phase: st.contents, temp: st.temp, v: st.v });
      });
    }

    rebuild();
    var unwatch = env.StdPipe.watchScale(svg, function (s) {
      if (!scale || Math.abs(s - scale) / s > 0.015) { scale = s; rebuild(); }
    });
    function leg(id) { for (var i = 0; i < legs.length; i++) if (legs[i].id === id) return legs[i]; return null; }

    return {
      el: svg,
      /* joinPipe(id, {t, drawn, len, atEnd}): the pipe at this leg, as drawn — its dash phase and direction, its arc
       * length, and whether the joint is at its far end. paintLeg(id, {bore, flow, moving, speed, rev, sys, still}). */
      joinPipe: function (id, j) { var L = leg(id); if (L) { L.join = j; L.state = null; L.key = null; seat(L); } },
      legEls: function (id) { var L = leg(id); return { bore: L.b, flow: L.f }; },
      paintLeg: function (id, s) { var L = leg(id); if (L) { L.state = s; paintLeg(L, s); } },
      update: function (props) {
        if (!props) return;
        if (props.contents != null) st.contents = props.contents;
        if (props.temp != null && isFinite(+props.temp)) st.temp = +props.temp;
        if (props.v != null) st.v = Math.round(props.v * 100) / 100;   // steam by volume
        if (props.flowing != null) st.rate = props.flowing ? authoredRate : 0;
        if (props.flow != null) st.rate = Math.max(0, Math.min(100, +props.flow));
        if (props.speed > 0) st.speed = Math.max(0.1, Math.min(4, +props.speed));
        legs.forEach(function (L) {
          var v = props[prop(L.id)];
          if (sense(v)) { L.st = v; if (v !== 'off') L.way = v; }
        });
        paint();
      },
      destroy: function () { if (unwatch) { unwatch(); unwatch = null; } }
    };
  }
  RD.BoardFitting = buildFitting;

  RD.BoardComps['Tee'] = { build: function (cfg, env) {
    var orient = DIRV[cfg.teeOrient] ? cfg.teeOrient : (DIRV[cfg.orientation] ? cfg.orientation : 'up');
    var main = cfg.psize || cfg.size || 'medium';
    var mv = (orient === 'up' || orient === 'down') ? [1, 0] : [0, 1];   // the run lies across the branch
    return buildFitting(cfg, env, [
      { id: 'c', v: DIRV[orient], size: cfg.branchSize || 'medium', def: 'out' },
      { id: 'a', v: [-mv[0], -mv[1]], size: main, def: 'in' },
      { id: 'b', v: mv, size: main, def: 'out' }
    ]);
  } };
})();
