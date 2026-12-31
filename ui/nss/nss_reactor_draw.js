/* nss_reactor_draw.js: the reactor cut open, with its rod drives, and the 21 rods from above. Only draws.
 * NSS.reactorView.svg(o) -> text of the drawing; .bind(svg) -> { set(state) }; .map() / .bindMap(svg) the same for the view from above.
 * STATE is TRUE state, never an instrument (NSS_CUTAWAY_SPEC rule 1): { rods: { A1: { height_in, carriage_in, stuck } ... X }, pick: 'A',
 *   power: 0..1, water: { in, mid, out } in C, level_in: water surface in inches of the drawing or null when full, flow: -1..1 }.
 * The five rods of the cut are drawn whole. Of the eight behind it only the drives above the head are drawn: the rest is hidden there. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, G = NSS.reactorShape, TOP = 520, W = 74;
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
    var v = G.vessel, r = v.r, R = r + v.wall, H = r + v.head, zb = 52, ht = v.flangeHi - 27, d = function (z) { return n(y(z)); };
    var inside = 'M' + -r + ' ' + d(ht) + 'A' + r + ' ' + (v.top - v.head - ht) + ' 0 0 1 ' + r + ' ' + d(ht) + 'V' + d(zb) + 'A' + r + ' ' + (zb - v.wall) + ' 0 0 1 ' + -r + ' ' + d(zb) + 'Z';
    var outside = 'M' + -H + ' ' + d(ht) + 'A' + H + ' ' + (v.top - ht) + ' 0 0 1 ' + H + ' ' + d(ht) + 'V' + d(zb) + 'H' + R + 'A' + R + ' ' + zb + ' 0 0 1 ' + -R + ' ' + d(zb) + 'H' + -H + 'Z';
    var noz = function (q, c) { return both(function (s) { return side(s, r - 1, W - 4, q.z - q.r - 3.4, q.z + q.r + 3.4, 'steel') + side(s, r - 3, W - 4, q.z - q.r, q.z + q.r, c); }); };
    return { back: '<path class="steel" d="' + outside + '"/>' + both(function (s) { return side(s, r, R, zb, v.flangeLo, 'steel') + side(s, r, v.flangeR, v.flangeLo, v.join - 0.7, 'steel') + side(s, r, v.flangeR, v.join + 0.7, v.flangeHi, 'steel') + side(s, G.stud.r - G.stud.w / 2, G.stud.r + G.stud.w / 2, G.stud.lo, G.stud.hi, 'stud') + side(s, G.stud.r - 4, G.stud.r + 4, v.flangeHi, v.flangeHi + 8, 'stud'); }) +
        noz(G.hot, 'w-out') + noz(G.cold, 'w-in') + '<path id="rx-bore" class="w-out" d="' + inside + '"/>', inside: inside };
  }
  function water() {
    var s = G.shield, p = G.plenum;
    /* pass 1 outside the shields, up; pass 2 comes out into the lower plenum; above the core the water that leaves */
    return box(-60, 60, 0, s.fixed[2], 'w-in') + box(-p.r, p.r, p.lo, G.grid.hi, 'w-mid') +
      box(-2 * G.pitch, 2 * G.pitch, G.grid.lo, G.grid.hiTop, 'w-out') + '<rect id="rx-dry" class="dry" x="-60" width="120" y="0" height="0"/>';
  }
  function inside() {
    var g = G.grid, t = G.tubes, s = '', i, x, sh = G.shield;
    s += both(function (k) { return side(k, sh.fixed[0] - 1, sh.fixed[0] + 1, sh.fixed[1], sh.fixed[2], 'part') + side(k, sh.core[0] - 1.4, sh.core[0] + 1.4, sh.core[1], sh.core[2] + 6, 'part') + side(k, G.plenum.r - 1, G.plenum.r + 1, G.plenum.lo, g.lo, 'part') +
      /* the basket that stands on the upper grid plate, with its round holes */
      poly([[k * 40, g.hiTop], [k * t.r, g.hiTop], [k * t.r, t.hi], [k * (t.r + 3), t.hi], [k * 37, 240]], 'part') + [[32, 250], [35, 238], [32, 226], [36, 216], [32, 206]].map(function (q) { return '<circle class="hole" cx="' + k * q[0] + '" cy="' + y(q[1]) + '" r="1.9"/>'; }).join(''); });
    for (i = -3; i < 3; i++) { x = (i + 0.5) * G.pitch; s += box(x - 1.3, x + 1.3, t.lo, t.hi, 'part'); s += box(x - 3.6, x + 3.6, t.hi - 1, t.hi + 1.6, 'part'); }
    return s;
  }
  function fuel() {
    var g = G.grid, c = G.core, s = '', i, x, w = c.element / 2, k;
    for (i = -3; i < 3; i++) {
      x = (i + 0.5) * G.pitch; var outer = i === -3 || i === 2;
      s += '<g class="el ' + (outer ? 'p2' : 'p3') + '">' + box(x - w, x + w, g.hi - 1, g.hiTop, 'part') + box(x - w, x + w, c.hi, g.hi - 1, 'end') + box(x - w, x + w, g.lo, c.lo, 'end') + box(x - w, x + w, c.lo, c.hi, 'fuel') + box(x - w, x + w, c.lo, c.hi, 'glow');
      for (k = 1; k < 9; k++) s += '<path class="pin" d="M' + n(x - w + k * c.element / 9) + ' ' + y(c.hi) + 'V' + y(c.lo) + '"/>';
      s += '</g>';
      s += box(x - 3.1, x + 3.1, G.plenum.lo + 3, G.plenum.hi - 2, 'part tube');
    }
    return s + box(-G.plenum.r, G.plenum.r, G.plenum.lo - 2, G.plenum.lo, 'part');
  }
  /* what moves with a rod in the cut, drawn all in; bind() lifts the group */
  function rod(q) {
    var r = G.rod, x = q.x, w = r.w / 2, len = 4;
    return '<g class="rod" data-rod="' + q.id + '" data-g="' + group(q.id) + '"><g class="lift">' + box(x - 0.8, x + 0.8, r.tip + 6, G.drive.carriage - 8, 'shaft') +
      '<path class="absorb" d="M' + n(x - w) + ' ' + y(r.lo) + 'V' + y(r.tip - len) + 'L' + n(x - 1.6) + ' ' + y(r.tip + 2) + 'V' + y(r.tip + 6) + 'H' + n(x + 1.6) + 'V' + y(r.tip + 2) + 'L' + n(x + w) + ' ' + y(r.tip - len) + 'V' + y(r.lo) + 'Z"/>' +
      box(x - w, x + w, r.follower, r.lo, 'follow') + box(x - 0.7, x + 0.7, r.end, r.follower, 'shaft') + '</g></g>';
  }
  function nozzles() {
    var s = ''; SEEN.forEach(function (q) { if (q.row) return; var x = q.x, a = G.nozzle.spring;
      s += box(x - 2.6, x - 1.1, 268, G.nozzle.top, 'steel') + box(x + 1.1, x + 2.6, 268, G.nozzle.top, 'steel') + box(x - 3.4, x + 3.4, G.nozzle.top - 2.5, G.nozzle.top, 'steel');
      for (var z = a[0]; z < a[1]; z += 2) s += '<path class="spring" d="M' + n(x - 3.8) + ' ' + y(z) + 'L' + n(x + 3.8) + ' ' + y(z + 1.4) + '"/>'; }); return s;
  }
  function drive(q) {
    var d = G.drive, x = q.x, back = q.row, z0 = back ? headAt(x) - 2 : G.nozzle.top, lb = 497 + q.row * 8, a = '';
    a += box(x - 1.5, x + 1.5, z0, d.platform, 'dr') + [-1.15, 1.15].map(function (k) { return box(x + k - 0.22, x + k + 0.22, d.platform, d.plate, 'screw'); }).join('');
    a += '<g class="lift">' + box(x - 0.42, x + 0.42, d.platform - 8, d.carriage - 5, 'shaft') + box(x - 0.95, x + 0.95, d.carriage - 6, d.carriage - 1.4, 'couple') + '</g>';
    a += '<g class="car">' + box(x - 1.6, x + 1.6, d.carriage - 1.2, d.carriage + 2.2, 'carriage') + '</g>';
    a += box(x - 1.6, x + 1.6, d.plate, d.plate + 2, 'dr') + box(x - 1.1, x + 1.1, d.plate + 2, d.cylinder, 'dr') + box(x - 1.6, x + 1.6, d.cylinder, d.flange, 'dr') + box(x - 1.3, x + 1.3, d.flange, d.motor, 'dr motor');
    a += '<path class="lead" d="M' + n(x) + ' ' + y(d.motor) + 'V' + y(lb - 1.5) + '"/><text class="gl" x="' + n(x) + '" y="' + n(y(lb)) + '">' + group(q.id) + '</text>';
    return '<g class="drive' + (back ? ' back b' + back : '') + '" data-rod="' + q.id + '" data-g="' + group(q.id) + '">' + a + '</g>';
  }
  /* flow: dashes that move, and heads that say which way even when nothing moves. Pass 1 up outside the shields, pass 2 down the outer
   * elements, pass 3 up the inner ones; never over the fuel, where the glow must be read. */
  function dash(c, p) { return '<path class="run ' + c + '" d="' + p + '"/>'; }
  function head(c, x, z, dx, dz) { var a = 2.6; return '<path class="tip ' + c + '" d="M' + n(x + dx * a) + ' ' + n(y(z + dz * a)) + 'L' + n(x - dx * a - dz * 2.1) + ' ' + n(y(z - dz * a + dx * 2.1)) + 'L' + n(x - dx * a + dz * 2.1) + ' ' + n(y(z - dz * a - dx * 2.1)) + 'Z"/>'; }
  function flow() {
    var k = G.pitch / 2, hi = G.grid.hiTop - 2, s = both(function (d) { return dash('f-in', 'M' + d * 72 + ' ' + y(34.5) + 'H' + d * 47.6 + 'V' + y(184)) + head('f-in', d * 58, 34.5, -d, 0) + head('f-in', d * 47.6, 120, 0, 1) +
      head('f-mid', d * 5 * k, 191, 0, -1) + head('f-mid', d * 5 * k, 62, 0, -1) + [1, 3].map(function (m) { return head('f-out', d * m * k, 191, 0, 1) + head('f-out', d * m * k, 62, 0, 1); }).join('') +
      dash('f-out', 'M' + d * 41 + ' ' + y(206) + 'H' + d * 72) + head('f-out', d * 58, 206, d, 0); }); return s + '';
  }
  /* the drives closer: the same function draws both and bind() moves both, so they cannot differ. With the inches a carriage has travelled. */
  var IN = { k: 2.5, x: 78, z0: 362, z1: 440 };
  function far() { return SEEN.filter(function (q) { return q.row; }).reverse().map(drive).join(''); }
  function near() { return SEEN.filter(function (q) { return !q.row; }).map(drive).join(''); }
  function closer() {
    var k = IN.k, x0 = -3 * G.pitch + 5, w = 5 * G.pitch + 4.5, h = IN.z1 - IN.z0, top = y(IN.z1), left = IN.x, s, i;
    s = '<g class="closer"><path class="lead" d="M' + n(x0 + w) + ' ' + top + 'L' + left + ' 40M' + n(x0 + w) + ' ' + y(IN.z0) + 'L' + left + ' ' + n(40 + h * k) + '"/><rect class="cbox" x="' + left + '" y="40" width="' + n(w * k) + '" height="' + n(h * k) + '"/>' +
      '<svg x="' + left + '" y="40" width="' + n(w * k) + '" height="' + n(h * k) + '" viewBox="' + n(x0) + ' ' + top + ' ' + n(w) + ' ' + h + '">' + far() + near() + '</svg>';
    for (i = 0; i <= 50; i += 10) { var yy = 40 + (IN.z1 - G.drive.carriage - 0.5 - i) * k; s += '<path class="lead" d="M' + n(left + w * k) + ' ' + n(yy) + 'h4"/><text class="sc" x="' + n(left + w * k + 6) + '" y="' + n(yy + 2.5) + '">' + i + (i === 50 ? ' in' : '') + '</text>'; }
    SEEN.forEach(function (q) { s += '<g data-rod="' + q.id + '" data-g="' + group(q.id) + '"' + (q.row ? ' class="back"' : '') + '><text class="gl" x="' + n(left + (q.x - x0) * k) + '" y="' + 35 + '">' + group(q.id) + '</text></g>'; });
    return s + '</g>';
  }
  /* names: side, height, reach to the part, Industry, Learning */
  var NAMES = [[-1, 480, 20.8, 'ROD DRIVE MOTORS', 'Rod motors'], [-1, 418, 21, 'NUT CARRIAGES', 'Rod carriages'], [-1, 300, 38, 'CLOSURE HEAD', 'Head'], [-1, 252, 59, 'HEAD STUDS', 'Head bolts'], [-1, 232, 37, 'UPPER FLOW BAFFLE', 'Guide tubes'], [-1, 206, 66, 'OUTLET', 'Hot water out'], [-1, 140, 28, 'FUEL ELEMENTS', 'Fuel'], [-1, 112, 46, 'THERMAL SHIELDS', 'Heat shields'], [-1, 70, 20, 'ROD FOLLOWERS', 'Rod extensions'], [-1, 34.5, 66, 'INLET', 'Cooler water in']];
  function names(learn) { return NAMES.map(function (q) { var x = q[0] * 78; return '<g class="nm"><path class="lead" d="M' + x + ' ' + y(q[1]) + 'H' + q[0] * q[2] + '"/><circle cx="' + q[0] * q[2] + '" cy="' + y(q[1]) + '" r="1"/><text x="' + (x + q[0] * 2) + '" y="' + n(y(q[1]) + 2.4) + '" text-anchor="' + (q[0] < 0 ? 'end' : 'start') + '">' + q[learn ? 4 : 3] + '</text></g>'; }).join(''); }
  function svg(o) {
    o = o || {}; var v = vessel(), named = o.names !== false, x0 = named ? -178 : -W, w = (named ? 246 : W) - x0, cut = SEEN.filter(function (q) { return !q.row; }), h = y(-4);
    return '<svg class="nss-rx" viewBox="' + x0 + ' 0 ' + w + ' ' + h + '" role="img" aria-label="The reactor cut open"><defs><clipPath id="rx-in"><path d="' + v.inside + '"/></clipPath></defs>' +
      far() + v.back + '<g clip-path="url(#rx-in)">' + water() + inside() + '</g>' +
      '<g class="rods">' + cut.map(rod).join('') + '</g><g clip-path="url(#rx-in)">' + fuel() + '</g>' + '<g class="flow">' + flow() + '</g>' +
      nozzles() + near() + (named ? names(o.learn) + closer() : '') + '</svg>';
  }
  /* the close-up alone, for a phone, where it stands under the reactor */
  function drives() { return '<svg class="nss-rx nss-near" viewBox="' + (IN.x - 3) + ' 24 172 218" role="img" aria-label="The rod drives, closer">' + closer().replace(/<path class="lead" d="[^"]*"\/>/, '') + '</svg>'; }
  function bind(el) {
    var all = {}, SP = root.StdPipe; el.querySelectorAll('[data-rod]').forEach(function (g) { (all[g.getAttribute('data-rod')] = all[g.getAttribute('data-rod')] || []).push(g); });
    return { set: function (s) {
      Object.keys(all).forEach(function (id) { var r = s.rods[id]; all[id].forEach(function (g) {
        var l = g.querySelector('.lift'), c = g.querySelector('.car'); if (l) l.setAttribute('transform', 'translate(0 ' + n(-r.height_in) + ')'); if (c) c.setAttribute('transform', 'translate(0 ' + n(-r.carriage_in) + ')');
        g.classList.toggle('lit', group(id) === s.pick); g.classList.toggle('off', !!r.stuck); }); });
      if (!el.querySelector('.flow')) return;      /* the close-up has no water */
      ['in', 'mid', 'out'].forEach(function (k) { var c = SP.phaseTempColor('water', s.water[k]); el.style.setProperty('--w-' + k, c.bore); el.style.setProperty('--f-' + k, c.flow); });
      /* one power for the whole core: each pass glows evenly, by its share of the heat (engine spec 5.2) */
      el.style.setProperty('--glow2', n(Math.sqrt(Math.max(0, s.power)) * 0.436 / 0.564)); el.style.setProperty('--glow3', n(Math.min(1, Math.sqrt(Math.max(0, s.power)))));
      var d = el.querySelector('#rx-dry'), z = s.level_in == null ? 400 : s.level_in; d.setAttribute('height', Math.max(0, n(y(z)))); 
      el.querySelector('.flow').style.display = s.flow ? '' : 'none';
    }, roll: function (px) { el.querySelectorAll('.flow .run').forEach(function (p) { p.style.strokeDashoffset = n(-px); }); } };
  }
  function map() {
    var s = '<svg class="nss-map" viewBox="-36 -36 72 72" role="img" aria-label="The 21 rods from above"><circle class="mv" r="34.5"/>', k = G.pitch;
    [4, 6, 6, 6, 6, 4].forEach(function (c, r) { for (var i = 0; i < c; i++) s += '<rect class="mf" x="' + n((i - c / 2) * k + 0.6) + '" y="' + n((r - 3) * k + 0.6) + '" width="' + n(k - 1.2) + '" height="' + n(k - 1.2) + '"/>'; });
    s += '<path class="cutline" d="M-34 0H-25M25 0H34"/>';
    G.MAP.forEach(function (r, j) { r.forEach(function (id, i) { if (id) s += '<g class="mr" data-rod="' + id + '" transform="translate(' + n((i - 2) * k) + ' ' + n((j - 2) * k) + ')"><rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="0.6"/><text y="1.8">' + group(id) + '</text></g>'; }); });
    return s + '</svg>';
  }
  function bindMap(el) { return { set: function (s) { el.querySelectorAll('[data-rod]').forEach(function (g) { var id = g.getAttribute('data-rod'); g.classList.toggle('lit', group(id) === s.pick); g.classList.toggle('off', !!s.rods[id].stuck); }); } }; }
  NSS.reactorView = { svg: svg, drives: drives, bind: bind, map: map, bindMap: bindMap, SEEN: SEEN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
