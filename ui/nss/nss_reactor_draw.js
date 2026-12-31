/* nss_reactor_draw.js: the reactor cut open, with its rod drives, and the 21 rods from above. Only draws.
 * NSS.reactorView.svg(o) -> text of the drawing; .bind(svg) -> { set(state) }; .map() / .bindMap(svg) the same for the view from above.
 * STATE is TRUE state, never an instrument (NSS_CUTAWAY_SPEC rule 1): { rods: { A1: { height_in, carriage_in, stuck } ... X }, pick: 'A',
 *   power: 0..1, water: { in, mid, out } in C, level_in: water surface in inches of the drawing or null when full, flow: -1..1 }.
 * The five rods of the cut are drawn whole. Of the eight behind it only the drives above the head are drawn: the rest is hidden there. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, G = NSS.reactorShape, TOP = 494, W = 74, MADE = 0;
  function y(z) { return TOP - z; }
  function n(v) { return Math.round(v * 100) / 100; }
  function box(x0, x1, z0, z1, c, more) { return '<rect x="' + n(x0) + '" y="' + n(y(z1)) + '" width="' + n(x1 - x0) + '" height="' + n(z1 - z0) + '" class="' + c + '"' + (more ? ' ' + more : '') + '/>'; }
  function both(f) { return f(1) + f(-1); }
  function side(s, a, b, z0, z1, c) { return box(Math.min(s * a, s * b), Math.max(s * a, s * b), z0, z1, c); }
  function poly(p, c) { return '<path class="' + c + '" d="M' + p.map(function (q) { return n(q[0]) + ' ' + n(y(q[1])); }).join('L') + 'Z"/>'; }
  function group(id) { return id.charAt(0); }
  /* the 13 rods of the picture: name, row (0 the cut), x */
  var SEEN = []; G.ROWS.forEach(function (r, k) { r.forEach(function (id, i) { if (id) SEEN.push({ id: id, row: k, x: (i - 2) * G.pitch + k * G.behind }); }); });
  /* height of the head's outside above a point at x */
  function headAt(x) { var v = G.vessel, R = v.r + v.head, t = Math.min(1, Math.abs(x) / R); return v.flangeHi - 27 + (v.top - v.flangeHi + 27) * Math.sqrt(1 - t * t); }

  function vessel() {
    var v = G.vessel, r = v.r, R = r + v.wall, H = r + v.head, zb = 52, ht = v.flangeHi - 27, d = function (z) { return n(y(z)); }, m = G.mount;
    var inside = 'M' + -r + ' ' + d(ht) + 'A' + r + ' ' + (v.top - v.head - ht) + ' 0 0 1 ' + r + ' ' + d(ht) + 'V' + d(zb) + 'A' + r + ' ' + (zb - v.wall) + ' 0 0 1 ' + -r + ' ' + d(zb) + 'Z';
    var outside = 'M' + -H + ' ' + d(ht) + 'A' + H + ' ' + (v.top - ht) + ' 0 0 1 ' + H + ' ' + d(ht) + 'V' + d(zb) + 'H' + R + 'A' + R + ' ' + zb + ' 0 0 1 ' + -R + ' ' + d(zb) + 'H' + -H + 'Z';
    var shell = inside;
    /* the bores of the four nozzles are part of the water space: what is dry in the vessel is dry in them */
    [G.hot, G.cold].forEach(function (q) { both(function (s) { var a = s < 0 ? 4 - W : r - 3, b = s < 0 ? 3 - r : W - 4; inside += 'M' + a + ' ' + d(q.z + q.r) + 'H' + b + 'V' + d(q.z - q.r) + 'H' + a + 'Z'; return ''; }); });
    var noz = function (q) { return both(function (s) { return side(s, r - 1, W - 4, q.z - q.r - 3.4, q.z + q.r + 3.4, 'steel'); }); };
    var torn = function (q) { return both(function (s) { var x = s * (W - 4), t = q.z + q.r + 4.4, p = 'M' + x + ' ' + d(t), i; for (i = 1; i <= 8; i++) p += 'L' + n(x + (i % 2 ? 1.6 : -1.6)) + ' ' + d(t - i * (2 * q.r + 8.8) / 8); return '<path class="torn" d="' + p + '"/>'; }); };
    return { inside: inside, edge: shell, torn: torn(G.hot) + torn(G.cold), back: '<path class="steel" d="' + outside + '"/>' + both(function (s) { return side(s, r, R, zb, v.flangeLo, 'steel') + side(s, r, v.flangeR, v.flangeLo, v.join - 0.7, 'steel forge') + side(s, r, v.flangeR, v.join + 0.7, v.flangeHi, 'steel forge') +
        side(s, G.stud.r - G.stud.w / 2, G.stud.r + G.stud.w / 2, G.stud.lo, G.stud.hi, 'stud') + side(s, G.stud.r - 4, G.stud.r + 4, v.flangeHi, v.flangeHi + 8, 'stud') + side(s, m.leg, m.leg + 2.5, headAt(m.leg) - 1, m.lo, 'mount'); }) + noz(G.hot) + noz(G.cold) + box(-m.r, m.r, m.lo, m.hi, 'mount') };
  }
  function water(id) {
    var s = G.shield, p = G.plenum;
    /* pass 1 outside the shields, up; pass 2 comes out into the lower plenum; above the core the water that leaves */
    return box(-W, W, s.fixed[2], TOP, 'w-out') + box(-W, W, 0, s.fixed[2], 'w-in') + box(-p.r, p.r, p.lo, G.grid.hi, 'w-mid') + box(-2 * G.pitch, 2 * G.pitch, G.grid.lo, G.grid.hiTop, 'w-out') + '<rect class="dry" x="' + -W + '" width="' + 2 * W + '" y="0" height="0"/>';
  }
  function inside() {
    var g = G.grid, t = G.tubes, s = '', i, x, sh = G.shield;
    s += both(function (k) { return side(k, sh.fixed[0] - 1, sh.fixed[0] + 1, sh.fixed[1], sh.fixed[2], 'part') + side(k, sh.core[0] - 1.4, sh.core[0] + 1.4, sh.core[1], sh.core[2] + 6, 'part') + side(k, G.plenum.r - 1, G.plenum.r + 1, G.plenum.lo, g.lo, 'part') +
      /* the basket that stands on the upper grid plate, with its round holes */
      poly([[k * 40, g.hiTop], [k * t.r, g.hiTop], [k * t.r, t.hi], [k * (t.r + 3), t.hi], [k * 37, 240]], 'part') + [[32, 250], [35, 238], [32, 226], [36, 216], [32, 206]].map(function (q) { return '<circle class="hole" cx="' + k * q[0] + '" cy="' + y(q[1]) + '" r="1.9"/>'; }).join(''); });
    for (i = -3; i < 3; i++) { x = (i + 0.5) * G.pitch; s += box(x - 1.3, x + 1.3, t.lo, t.hi, 'part'); s += box(x - 3.6, x + 3.6, t.hi - 1, t.hi + 1.6, 'part'); }
    return s;
  }
  function zig(x0, x1, z, h, k) { var p = 'M' + n(x0) + ' ' + n(y(z)), i; for (i = 1; i <= k; i++) p += 'L' + n(x0 + (x1 - x0) * i / k) + ' ' + n(y(z + (i % 2 ? h : 0))); return '<path class="coil" d="' + p + '"/>'; }
  /* the six elements the cut runs between, and below them the blocks between the followers. They stand in front of the rods, so a rod shows as its edge there */
  function fuel() {
    var g = G.grid, c = G.core, p = G.plenum, s = '', i, x, w = c.element / 2, k;
    for (i = -3; i < 3; i++) {
      x = (i + 0.5) * G.pitch; var outer = i === -3 || i === 2;
      s += '<g class="el ' + (outer ? 'p2' : 'p3') + '">' + box(x - w, x + w, g.hi, g.hiTop, 'part') + box(x - w, x + w, c.hi, g.hi, 'end') + zig(x - w + 0.6, x + w - 0.6, c.hi + 6.5, 2.2, 6) + zig(x - w + 0.6, x + w - 0.6, c.hi + 3, 2.2, 6) + box(x - w, x + w, g.lo, c.lo, 'end') +
        [-1, 1].map(function (q) { return '<circle class="bolt" cx="' + n(x + q * 2.7) + '" cy="' + y(c.lo - 3) + '" r="0.75"/><circle class="bolt" cx="' + n(x + q * 2.7) + '" cy="' + y(g.lo + 3) + '" r="0.75"/>'; }).join('') + box(x - w, x + w, c.lo, c.hi, 'fuel');
      for (k = 1; k < 9; k++) s += '<path class="pin" d="M' + n(x - w + k * c.element / 9) + ' ' + y(c.hi) + 'V' + y(c.lo) + '"/>';
      s += '</g>' + poly([[x - w, p.lo], [x - w, p.hi - 2.5], [x - w + 2, p.hi - 0.5], [x + w - 2, p.hi - 0.5], [x + w, p.hi - 2.5], [x + w, p.lo]], 'block');
    }
    return s + '<rect class="bare" x="' + n(-3 * G.pitch) + '" width="' + n(6 * G.pitch) + '" y="' + y(c.hi) + '" height="0"/>' + box(-p.r, p.r, p.lo - 2, p.lo, 'part');
  }
  /* where a rod is seen: everywhere but in front of the elements and the blocks. So the light lies on the fuel and never hides a rod */
  function gaps() {
    var g = G.grid, p = G.plenum, w = G.core.element / 2, d = 'M' + -W + ' ' + y(TOP) + 'H' + W + 'V' + y(-20) + 'H' + -W + 'Z', i, a, b;
    for (i = -3; i < 3; i++) { a = n((i + 0.5) * G.pitch - w); b = n((i + 0.5) * G.pitch + w); d += 'M' + a + ' ' + y(g.hiTop) + 'H' + b + 'V' + y(g.lo) + 'H' + a + 'ZM' + a + ' ' + y(p.hi - 1) + 'H' + b + 'V' + y(p.lo) + 'H' + a + 'Z'; }
    return d;
  }
  /* the light of the core, as on the SLS-100: it spills past the fuel. One even field for each pass and no bright middle: the engine knows no flux shape */
  function glow(id) { var c = G.core, k = G.pitch; return '<g class="glow" filter="url(#' + id + 'blur)">' + box(-3 * k, -2 * k, c.lo, c.hi, 'g2') + box(2 * k, 3 * k, c.lo, c.hi, 'g2') + box(-2 * k, 2 * k, c.lo, c.hi, 'g3') + '</g>'; }
  /* what moves with a rod in the cut, drawn all in; bind() lifts the group */
  function rod(q) {
    var r = G.rod, x = q.x, w = r.w / 2, len = 4;
    return '<g class="rod" data-rod="' + q.id + '" data-g="' + group(q.id) + '"><g class="lift">' + box(x - 0.8, x + 0.8, r.tip + 6, G.drive.carriage - 8, 'shaft') +
      '<path class="absorb" d="M' + n(x - w) + ' ' + y(r.lo) + 'V' + y(r.tip - len) + 'L' + n(x - 1.6) + ' ' + y(r.tip + 2) + 'V' + y(r.tip + 6) + 'H' + n(x + 1.6) + 'V' + y(r.tip + 2) + 'L' + n(x + w) + ' ' + y(r.tip - len) + 'V' + y(r.lo) + 'Z"/>' +
      box(x - w, x + w, r.follower, r.lo, 'follow') + box(x - 0.45, x + 0.45, r.follower, r.lo, 'web') + box(x - 0.7, x + 0.7, r.end, r.follower, 'shaft') + '</g></g>';
  }
  function nozzles() {
    var s = ''; SEEN.forEach(function (q) { if (q.row) return; var x = q.x, a = G.nozzle.seal;
      s += box(x - 2.6, x - 1.1, 268, G.nozzle.top, 'steel') + box(x + 1.1, x + 2.6, 268, G.nozzle.top, 'steel') + box(x - 3.4, x + 3.4, G.nozzle.top - 2.5, G.nozzle.top, 'steel');
      for (var z = a[0]; z < a[1]; z += 2) s += '<path class="spring" d="M' + n(x - 3.8) + ' ' + y(z) + 'L' + n(x + 3.8) + ' ' + y(z + 1.4) + '"/>'; }); return s;
  }
  function drive(q) {
    var d = G.drive, x = q.x, back = q.row, z0 = back ? headAt(x) - 2 : G.nozzle.top, lb = 465 + q.row * 9, a = '';
    /* the shaft goes on down into the head, as long as it can be pulled: it must never end in the air */
    a += '<g class="lift">' + box(x - 0.7, x + 0.7, d.platform - G.stroke - 4, d.carriage - 5, 'shaft') + '</g>' + box(x - 1.5, x + 1.5, z0, d.platform, 'dr') + [-1.15, 1.15].map(function (k) { return box(x + k - 0.22, x + k + 0.22, d.platform, d.plate, 'screw'); }).join('');
    a += '<g class="lift">' + box(x - 0.95, x + 0.95, d.carriage - 6, d.carriage - 1.4, 'couple') + '<path class="bar case" d="M' + n(x - 2.3) + ' ' + y(d.carriage - 5.6) + 'L' + n(x + 2.3) + ' ' + y(d.carriage - 1.8) + '"/><path class="bar" d="M' + n(x - 2.3) + ' ' + y(d.carriage - 5.6) + 'L' + n(x + 2.3) + ' ' + y(d.carriage - 1.8) + '"/></g>';
    a += '<g class="car">' + box(x - 1.6, x + 1.6, d.carriage - 1.2, d.carriage + 2.2, 'carriage') + '</g>';
    a += box(x - 1.6, x + 1.6, d.plate, d.plate + 2, 'dr') + box(x - 1.1, x + 1.1, d.plate + 2, d.cylinder, 'dr') + box(x - 1.6, x + 1.6, d.cylinder, d.flange, 'dr') + box(x - 1.3, x + 1.3, d.flange, d.motor, 'dr motor');
    a += '<path class="lead" d="M' + n(x) + ' ' + y(d.motor) + 'V' + y(lb - 0.8) + '"/><text class="gl" x="' + n(x) + '" y="' + n(y(lb)) + '">' + group(q.id) + '</text>';
    return '<g class="drive' + (back ? ' back b' + back : '') + '" data-rod="' + q.id + '" data-g="' + group(q.id) + '">' + a + '</g>';
  }
  /* flow: the board's streaks (std_pipe.js STREAK: long, thin, pointed at both ends) and a few small heads, turned round when the water is.
   * Pass 1 up outside the shields, pass 2 down the outer elements, pass 3 up the inner ones; nothing over the fuel. No flow, no heads. */
  function run(c, p, w) { return [[36, 0.08, 0.6, 0], [19, 0.17, 0.85, 8.5]].map(function (q) { return '<path class="run ' + c + '" d="' + p + '" stroke-width="' + n(w * q[1] / 0.17) + '" stroke-opacity="' + q[2] + '" stroke-dasharray="0 ' + (14 - q[3] / 2.5) + ' ' + q[0] / 2.5 + ' ' + n(6 + q[3] / 2.5 - q[0] / 2.5 + 9) + '"/>'; }).join(''); }
  function head(x, z, dx, dz) { var a = 1.7; return '<g class="tip" data-at="' + n(x) + ' ' + n(y(z)) + '"><path d="M' + n(x + dx * a) + ' ' + n(y(z + dz * a)) + 'L' + n(x - dx * a - dz * 1.5) + ' ' + n(y(z - dz * a + dx * 1.5)) + 'L' + n(x - dx * a + dz * 1.5) + ' ' + n(y(z - dz * a - dx * 1.5)) + 'Z"/></g>'; }
  function flow() {
    var k = G.pitch / 2; return both(function (d) { return run('f-in', 'M' + d * (W - 5) + ' ' + y(34.5) + 'H' + d * 47.5 + 'V' + y(184), 1.7) + run('f-out', 'M' + d * 41 + ' ' + y(206) + 'H' + d * (W - 5), 3.4) +
      head(d * 60, 34.5, -d, 0) + head(d * 47.4, 130, 0, 1) + head(d * 5 * k, 191.5, 0, -1) + head(d * k, 191.5, 0, 1) + head(d * 3 * k, 191.5, 0, 1) + head(d * 60, 206, d, 0); });
  }
  /* the drives closer: the same function draws both and bind() moves both, so they cannot differ. With the inches a carriage has travelled. */
  var IN = { k: 2.9, x: 84, z0: 362, z1: 434, y: 34 };
  function far() { return SEEN.filter(function (q) { return q.row; }).reverse().map(drive).join(''); }
  function near() { return SEEN.filter(function (q) { return !q.row; }).map(drive).join(''); }
  function closer(learn) {
    var k = IN.k, x0 = -3 * G.pitch + 5, w = 5 * G.pitch + 4.5, h = IN.z1 - IN.z0, top = y(IN.z1), left = IN.x, t = IN.y, s, at = function (i) { return n(t + (IN.z1 - G.drive.carriage - 0.5 - i) * k); };
    s = '<g class="closer"><path class="lead out" d="M' + n(x0 + w) + ' ' + top + 'L' + left + ' ' + t + 'M' + n(x0 + w) + ' ' + y(IN.z0) + 'L' + left + ' ' + n(t + h * k) + '"/><rect class="cbox" x="' + left + '" y="' + t + '" width="' + n(w * k) + '" height="' + n(h * k) + '"/>';
    /* inches out, across the whole field: a carriage is read where it stands */
    [0, 10, 20, 30, 40, 50, G.stroke].forEach(function (i) { s += '<path class="grid" data-in="' + i + '" d="M' + left + ' ' + at(i) + 'h' + n(w * k + 3) + '"/><text class="sc" x="' + n(left + w * k + 5) + '" y="' + n(at(i) + 3) + '">' + i + '</text>'; });
    s += '<svg x="' + left + '" y="' + t + '" width="' + n(w * k) + '" height="' + n(h * k) + '" viewBox="' + n(x0) + ' ' + top + ' ' + n(w) + ' ' + h + '">' + far() + near() + '</svg>';
    SEEN.forEach(function (q) { var x = n(left + (q.x - x0) * k); s += '<g data-rod="' + q.id + '" data-g="' + group(q.id) + '"' + (q.row ? ' class="back"' : '') + '><text class="gl" x="' + x + '" y="' + (t - 5) + '">' + group(q.id) + '</text><path class="under" d="M' + (x - 3.6) + ' ' + (t - 2.6) + 'h7.2"/></g>'; });
    /* named once, on the center rod, which stands in at the start and so has room above it */
    return s + [[at(1), learn ? 'Carriage' : 'NUT CARRIAGE'], [at(-3.4), learn ? 'Rod' : 'COUPLING']].map(function (q) { return '<text class="cap who" x="' + n(left + w * k + 18) + '" y="' + n(+q[0] + 3) + '">' + q[1] + '</text>'; }).join('') + '<text class="cap" x="' + left + '" y="' + n(t + h * k + 11) + '">' + (learn ? 'Inches pulled out' : 'INCHES OUT') + '</text></g>';
  }
  /* names: side, height, reach to the part, Industry, Learning */
  var NAMES = [[-1, 455, 20.8, 'ROD DRIVES', 'Rod motors'], [-1, 321, 45, 'DRIVE MOUNTING', 'Drive support'], [-1, 298, 40, 'CLOSURE HEAD', 'Head'], [-1, 256, 59, 'HEAD STUDS', 'Head bolts'], [-1, 232, 37, 'UPPER FLOW BAFFLE', 'Flow basket'], [-1, 206, 66, 'OUTLET', 'Hot water out'], [-1, 140, 28, 'FUEL ELEMENTS', 'Fuel'], [-1, 112, 46, 'THERMAL SHIELDS', 'Heat shields'], [-1, 70, 20, 'ROD FOLLOWERS', 'Rod extensions'], [-1, 34.5, 66, 'INLET', 'Cooler water in']];
  function names(learn) { return NAMES.map(function (q) { var x = q[0] * 78; return '<g class="nm"><path class="lead" d="M' + x + ' ' + y(q[1]) + 'H' + q[0] * q[2] + '"/><circle cx="' + q[0] * q[2] + '" cy="' + y(q[1]) + '" r="1"/><text x="' + (x + q[0] * 2) + '" y="' + n(y(q[1]) + 3) + '" text-anchor="' + (q[0] < 0 ? 'end' : 'start') + '">' + q[learn ? 4 : 3] + '</text></g>'; }).join(''); }
  function svg(o) {
    o = o || {}; var v = vessel(), named = o.names !== false, x0 = named ? -196 : -W, w = (named ? 332 : W) - x0, cut = SEEN.filter(function (q) { return !q.row; }), h = y(-3), id = 'rx' + ++MADE + '-';      /* two on one page must not share their masks */
    return '<svg class="nss-rx" viewBox="' + x0 + ' 0 ' + w + ' ' + h + '" role="img" aria-label="The reactor cut open"><defs><clipPath id="' + id + 'in"><path d="' + v.inside + '"/></clipPath><clipPath id="' + id + 'wet"><rect class="wet" x="' + -W + '" width="' + 2 * W + '" y="0" height="' + h + '"/></clipPath><clipPath id="' + id + 'gap"><path clip-rule="evenodd" d="' + gaps() + '"/></clipPath><filter id="' + id + 'blur" x="-60%" y="-40%" width="220%" height="180%"><feGaussianBlur stdDeviation="5"/></filter></defs>' +
      far() + v.back + '<path class="edge" d="' + v.edge + '"/><g clip-path="url(#' + id + 'in)">' + water() + inside() + '</g>' + v.torn +
      '<g clip-path="url(#' + id + 'in)">' + fuel() + '</g><g clip-path="url(#' + id + 'wet)">' + glow(id) + '</g><g class="rods" clip-path="url(#' + id + 'gap)">' + cut.map(rod).join('') + '</g><g clip-path="url(#' + id + 'wet)"><g class="flow">' + flow() + '</g></g>' +
      nozzles() + near() + (named ? names(o.learn) + closer(o.learn) : '') + '</svg>';
  }
  /* the close-up alone, for a phone, where it stands under the reactor */
  function drives(o) { return '<svg class="nss-rx nss-near" viewBox="' + (IN.x - 3) + ' 18 178 252" role="img" aria-label="The rod drives, closer">' + closer(o && o.learn) + '</svg>'; }
  function bind(el) {
    var all = {}, SP = root.StdPipe; el.querySelectorAll('[data-rod]').forEach(function (g) { (all[g.getAttribute('data-rod')] = all[g.getAttribute('data-rod')] || []).push(g); });
    return { set: function (s) {
      Object.keys(all).forEach(function (id) { var r = s.rods[id]; all[id].forEach(function (g) {
        var c = g.querySelector('.car'); g.querySelectorAll('.lift').forEach(function (l) { l.setAttribute('transform', 'translate(0 ' + n(-r.height_in) + ')'); }); if (c) c.setAttribute('transform', 'translate(0 ' + n(-r.carriage_in) + ')');
        g.classList.toggle('lit', group(id) === s.pick); g.classList.toggle('off', !!r.stuck); }); });
      if (!el.querySelector('.flow')) return;      /* the close-up has no water */
      ['in', 'mid', 'out'].forEach(function (k) { var c = SP.phaseTempColor('water', s.water[k]); el.style.setProperty('--w-' + k, c.bore); el.style.setProperty('--f-' + k, 'color-mix(in srgb, ' + c.bore + ', #fff 60%)'); });
      /* one power for the whole core: each pass glows evenly, by its share of the heat (engine spec 5.2) */
      el.style.setProperty('--glow2', n(Math.min(1, Math.sqrt(Math.max(0, s.power))) * 0.436 / 0.564)); el.style.setProperty('--glow3', n(Math.min(1, Math.sqrt(Math.max(0, s.power)))));
      var z = s.level_in == null ? TOP : s.level_in, c = G.core, q = function (k) { return el.querySelector(k); }, dir = s.flow < 0 ? -1 : 1;
      q('.dry').setAttribute('height', Math.max(0, n(y(z)))); q('.wet').setAttribute('y', Math.max(0, n(y(z)))); q('.bare').setAttribute('height', n(Math.max(0, Math.min(c.hi - c.lo, c.hi - z))));      /* fuel standing out of the water looks it */
      q('.flow').classList.toggle('still', !s.flow); el.querySelectorAll('.tip').forEach(function (t) { t.setAttribute('transform', dir < 0 ? 'rotate(180 ' + t.dataset.at + ')' : ''); });
    }, roll: function (px) { el.querySelectorAll('.run').forEach(function (p) { p.style.strokeDashoffset = n(-px); }); } };
  }
  function map() {
    var s = '<svg class="nss-map" viewBox="-36 -36 72 72" role="img" aria-label="The 21 rods from above"><circle class="mv" r="34.5"/>', k = G.pitch;
    [4, 6, 6, 6, 6, 4].forEach(function (c, r) { for (var i = 0; i < c; i++) s += '<rect class="mf" x="' + n((i - c / 2) * k + 0.6) + '" y="' + n((r - 3) * k + 0.6) + '" width="' + n(k - 1.2) + '" height="' + n(k - 1.2) + '"/>'; });
    s += '<path class="cutline" d="M-34 0H-25M25 0H34"/>';
    G.MAP.forEach(function (r, j) { r.forEach(function (id, i) { if (id) s += '<g class="mr" data-rod="' + id + '" transform="translate(' + n((i - 2) * k) + ' ' + n((j - 2) * k) + ')"><rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="0.6"/><path class="bar" d="M-5 5L5 -5"/><text y="1.8">' + group(id) + '</text></g>'; }); });
    return s + '</svg>';
  }
  function bindMap(el) { return { set: function (s) { el.querySelectorAll('[data-rod]').forEach(function (g) { var id = g.getAttribute('data-rod'); g.classList.toggle('lit', group(id) === s.pick); g.classList.toggle('off', !!s.rods[id].stuck); }); } }; }
  NSS.reactorView = { svg: svg, drives: drives, bind: bind, map: map, bindMap: bindMap, SEEN: SEEN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
