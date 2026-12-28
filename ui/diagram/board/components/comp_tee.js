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
  /* THE WATER GOES ROUND THE CORNER (owner, 2026-12-27: "at junctions in pipes try to make a smooth transition so the perpendicular pipes flow naturally flows
   * down the pipe its connected to. the flow should make a graceful curve into the flow of the pipe its connected to."). A branch's marks bend into the main
   * pipe the way its water runs there and are gone RUN px on; where the branch takes water out they come from upstream. Which way is read from the pipes at the
   * legs (heading), so a surge line turns over with its flow. A standing branch has no marks, and its colour ends in its own mouth. The old board keeps its drawing. */
  var CURVE = !!(RD.BoardChoice && !RD.BoardChoice.classic), FILLET = CURVE ? 7 : 3.5, RUN = 15;
  /* A BOX NARROWER THAN IT IS TALL IS A TEE WITH A SHORTER RUN (owner, 2026-12-23, the spray pipe): the branch keeps its length and its
   * weld, and two tees fit 20 px apart on one pipe. */

  // legs: [{ id, v:[x,y], size:'small|medium|large', def:'in|out|off' }], branches first so the run paints over the joint
  function buildFitting(cfg, env, legs) {
    var h = env.h, K = env.StdPipe.createKit(h);
    var bw = +cfg.width || 1, bh = +cfg.height || 1, RX = R * Math.min(1, bw / bh), RY = R * Math.min(1, bh / bw);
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
      L.r = L.v[0] ? RX : RY;
      L.port = h('circle', { cx: CX + L.v[0] * L.r, cy: CY + L.v[1] * L.r, r: 0.75, fill: 'none',
        'data-port': L.id, 'data-dir': L.dir, 'data-size': L.size, 'data-out': '0', 'data-active': '0' });
    });
    var geomG = h('g', null);
    var svg = h('svg', { viewBox: [CX - RX, CY - RY, 2 * RX, 2 * RY].join(' '),
      style: { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' } },
      geomG, legs.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).map(function (L) { return L.port; }));

    var scale = null, mixCol = null;
    function moving() {   // flow only moves when something feeds the fitting AND something takes it away
      var i = legs.some(function (L) { return L.st === 'in'; }), o = legs.some(function (L) { return L.st === 'out'; });
      return st.rate > 2 && st.contents !== 'empty' && i && o;
    }
    function at(q, x, y) { return [q.c[0] + q.v[0] * x - q.v[1] * y, q.c[1] + q.v[1] * x + q.v[0] * y]; }   // x along a leg from the centre, y across it
    function set(el, k, v) { v = String(v); if (el.getAttribute(k) !== v) el.setAttribute(k, v); }

    // Geometry is drawn once per scale; everything a transient moves is an attribute on it (no rebuild, so no flash).
    function rebuild() {
      var sc = scale || 1, geom = [], walls = K.wallStrokes(8, 1.6).map(function () { return []; }), bores = [], wt = function (d) { return Math.max(1.5, d * 0.2); }, blends = [], marks = [], run = legs[legs.length - 1];
      RD.BoardH.clear(geomG);
      legs.forEach(function (L) { L.p = [(CX + L.v[0] * L.r) * sc + L.v[0] * LAP, (CY + L.v[1] * L.r) * sc + L.v[1] * LAP]; });
      legs.forEach(function (L) {
        var c = [CX * sc, CY * sc], p = L.p;
        L.len = L.r * sc;
        // world-space dash anchor for a leg no pipe joins: legs are drawn at (viewBox units * sc) from the box's corner
        L.g = K.pipe({ x1: c[0], y1: c[1], x2: p[0], y2: p[1], d: L.bore,
          phaseX: (cfg.left || 0) - (CX - RX) * sc, phaseY: (cfg.top || 0) - (CY - RY) * sc,
          fluid: { bore: '#000000', flow: '#000000' }, flow: true, dir: L.way === 'in' ? -1 : 1, speed: st.speed });
        L.b = L.g.childNodes[1]; L.f = L.g.childNodes[2];
        L.c = c;
        L.b.setAttribute('points', env.StdPipe.pointsAttr([c, [p[0] + L.v[0], p[1] + L.v[1]]]));   // a px past its wall: no wall shows through the seam
        bores.push(L.b); marks.push(L.f);
        var rings = K.wallStrokes(L.bore, wt(L.bore)), rr = K.wallStrokes(run.bore, wt(run.bore));
        if (L.id !== 'b') rings.forEach(function (q, i) { if (q[1] > 0) walls[i].push(h('polyline', { points: env.StdPipe.pointsAttr([L.id === 'a' ? run.p : c, p]), fill: 'none', stroke: q[0], strokeWidth: q[1], strokeLinejoin: 'bevel', 'data-role': 'tee-wall' })); });
        if (L.id === 'c' || L.id === 'd') {   // a branch: x along it from the centre, y across it
          var at = function (x, y) { return (c[0] + L.v[0] * x - L.v[1] * y).toFixed(2) + ',' + (c[1] + L.v[1] * x + L.v[0] * y).toFixed(2); };
          // the corner between the two pipes, rounded on every line of the wall and on the water: one radius growing inward
          var yo = rr[0][1] / 2, f = Math.max(0, L.len + LAP - 0.3 - yo);
          f = L.weld = Math.min(f, run.bore < 6 ? Math.min(FILLET, 4.5) : FILLET);
          var corner = function (y0, x0, col, role) {
            var g = Math.min(f + yo - y0, L.len + LAP - y0);
            return h('path', { 'data-role': role, fill: col, d: [-1, 1].map(function (m) { return 'M' + at(y0 - 0.6, m * (x0 + g)) + ' L' + at(y0, m * (x0 + g)) + ' Q' + at(y0, m * x0) + ' ' + at(y0 + g, m * x0) + ' L' + at(y0 + g, m * (x0 - 0.6)) + ' L' + at(y0 - 0.6, m * (x0 - 0.6)) + ' Z'; }).join(' ') });
          };
          rings.forEach(function (q, i) { if (q[1] > 0) walls[i].push(corner(rr[i][1] / 2, q[1] / 2, q[0], 'tee-weld')); });
          L.flare = corner(run.bore / 2, L.bore / 2, '#000000', 'tee-flare');
          bores.push(L.flare);
          var id = env.uid('teeMix'), m0 = run.bore / 2 - 0.5, m1 = m0 + (L.len - m0) * (CURVE ? 0.98 : 0.8), hf = CURVE ? f + 1.6 : 5, e0 = at(m0, 0).split(','), e1 = at(m1, 0).split(','), hw = L.bore / 2;
          L.mix = (CURVE ? [[0, 0.95], [0.3, 0.78], [0.65, 0.28], [1, 0]] : [[0, 0.95], [1, 0]]).map(function (o) { return h('stop', { offset: o[0], stopColor: '#000000', stopOpacity: o[1] }); });
          blends.push(h('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: e0[0], y1: e0[1], x2: e1[0], y2: e1[1] }, L.mix),
            h('path', { 'data-role': 'tee-mix', fill: 'url(#' + id + ')', d: 'M' + at(m0, -hw - hf) + ' L' + at(m0 + 0.5, -hw - hf) + ' Q' + at(m0 + 0.5, -hw) + ' ' + at(m1, -hw) + ' L' + at(m1, hw) + ' Q' + at(m0 + 0.5, hw) + ' ' + at(m0 + 0.5, hw + hf) + ' L' + at(m0, hw + hf) + ' Z' }));
        }
      });
      mixCol = null;
      geom = [].concat.apply([], walls).concat(bores, blends, marks);
      legs.forEach(function (L) {   // the light runs along the main pipe, and up a branch from its mouth
        if (L.id === 'b' || (L.id !== 'a' && L.bore < 6)) return;   // a small branch is 5 px of pipe: no room for a sheen
        var far = L.id === 'a', trim = function (Q) { return [Q.p[0] + Q.v[0], Q.p[1] + Q.v[1]]; }, m = run.bore / 2, w = wt(L.bore);
        var P = far ? [trim(L), trim(run)] : [[L.c[0] + L.v[0] * m, L.c[1] + L.v[1] * m], trim(L)];
        geom.push(K.sheen(P, L.bore, w, false, 'water'));
        if (!far) return;
        // the light on the steel stops at a branch's mouth, turns the corner with the wall and goes up the branch
        var up = legs.filter(function (q) { return (q.id === 'c' || q.id === 'd') && (q.v[0] < 0 || q.v[1] < 0); })[0], y1 = m + 0.62 * w;
        legs.forEach(function (q) { if ((q.id === 'c' || q.id === 'd') && q !== up) geom.push(K.sheen([at(q, m + w + q.weld, 0), trim(q)], q.bore, wt(q.bore), false, 'wall')); });
        if (!up) { geom.push(K.sheen(P, L.bore, w, false, 'wall')); return; }
        var b = up.bore / 2, bw = wt(up.bore), x1 = b + 0.62 * bw, g = Math.max(0.5, Math.min(up.weld + 0.38 * w, up.len + LAP - y1)), far0 = trim(up), end = Math.hypot(far0[0] - up.c[0], far0[1] - up.c[1]);
        function pt(x, y) { return at(up, x, y).map(function (q) { return +q.toFixed(2); }).join(','); }
        function along(q) { return Math.hypot(q[0] - up.c[0], q[1] - up.c[1]); }
        // `lit`: the corner on the branch's own lit side; the other corner only ends
        var lit = up.v[1] < 0 ? -1 : 1;
        geom.push(h('path', { fill: 'none', stroke: '#c4d3dc', strokeOpacity: 0.9, strokeWidth: Math.max(0.7, 0), 'data-role': 'pipe-sheen-tee',
          d: 'M' + pt(y1, lit * along(trim(L))) + ' L' + pt(y1, lit * (x1 + g)) + ' Q' + pt(y1, lit * x1) + ' ' + pt(y1 + g, lit * x1) + ' L' + pt(end, lit * x1) + ' M' + pt(y1, -lit * (x1 + g)) + ' L' + pt(y1, -lit * along(trim(run))) }));
      });
      geomG.appendChild(h('g', { transform: 'scale(' + (1 / sc).toFixed(4) + ')' }, geom));
      whole = null;
      legs.forEach(function (L) { seat(L); L.key = null; });
      paint(); through();
    }

    // a leg's marks carry on from its pipe's unbroken (std_pipe seat); its first point stands LAP px up the pipe
    // the main pipe's two halves in one state are one line of marks (half as many to draw): A's runs on through to B's end
    var A = legs.filter(function (L) { return L.id === 'a'; })[0], B = legs.filter(function (L) { return L.id === 'b'; })[0], whole = null;
    function seat(L) {
      if (!L.join || !L.f) return;
      L.f.__share = L.to ? function (q) { var x = (q[0] - L.c[0]) * L.to.v[0] + (q[1] - L.c[1]) * L.to.v[1]; x = Math.max(0, Math.min(1, (x - L.turn) / RUN)); return 1 - x * x * (3 - 2 * x); } : null;
      env.StdPipe.seat(L.f, L.to ? round(L) : [past(L), L === A && whole ? past(B) : L.c], L.join, -LAP - 1);
    }
    /* a branch's way: down its own middle, round into the near side of the main pipe, and on along it */
    function round(L) {
      var run = A.bore, o = run * 0.22, y1 = Math.min(run / 2 + 4.5, L.len - 0.5), r = L.turn = Math.max(9, y1 - o), pts = [past(L)], i, steam = L.state && L.state.phase === 'steam';
      function pt(x, y) { return [L.c[0] + L.to.v[0] * x + L.v[0] * y, L.c[1] + L.to.v[1] * x + L.v[1] * y]; }
      for (i = 0; i <= 10; i++) { var t = i / 10, u = 1 - t; pts.push(pt(t * t * r, u * u * y1 + 2 * u * t * o + t * t * o)); }
      if (!steam) for (i = 1; i <= 5; i++) pts.push(pt(r + RUN * i / 5, o));   // a wisp of steam has no share: it ends in the main pipe's own haze
      return pts;
    }
    // 1: its water runs into the fitting, -1: out of it, 0: it stands
    function heading(L) { var s = L.state, j = L.join; return s && j && s.moving && s.phase !== 'empty' ? (((s.rev ? -1 : 1) * j.drawn > 0) === !!j.atEnd ? 1 : -1) : 0; }
    function corners() {
      if (!CURVE) return;
      legs.forEach(function (L) {
        if (L === A || L === B || !L.join) return;
        var w = heading(L), to = null; if (w) [A, B].forEach(function (q) { if (!to && heading(q) === -w) to = q; });
        if (to === (L.to || null)) return;
        L.to = to; seat(L); L.key = null; if (L.state) paintLeg(L, L.state);
      });
    }
    function past(L) { return [L.p[0] + L.v[0], L.p[1] + L.v[1]]; }   // as far over its pipe as the leg's own water, so no mark is cut there
    function through() {
      var w = !!(A.join && B.join && A.key && A.key === B.key);
      if (w === whole || !A.f) return;
      whole = w; B.f.style.display = w ? 'none' : '';
      if (A.join) { seat(A); if (A.state) { A.key = null; paintLeg(A, A.state); } }
    }

    function paintLeg(L, s) {
      var key = [s.bore, s.flow, s.moving, s.speed, s.rev, s.sys, s.phase, s.v, s.strat].join('|');
      if (key === L.key || !L.g) return;
      L.key = key;
      set(L.b, 'stroke', s.bore);
      if (L.flare) set(L.flare, 'fill', s.bore);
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
      joinPipe: function (id, j) { var L = leg(id); if (L) { L.join = j; L.state = null; L.key = null; L.to = null; seat(L); } },
      legEls: function (id) { var L = leg(id); return { bore: L.b, flow: L.f }; },
      paintLeg: function (id, s) { var L = leg(id); if (L) { L.state = s; paintLeg(L, s); through(); corners(); } },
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
