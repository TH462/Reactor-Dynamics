/* nss_flow_draft.js: the draftsman of the flow diagram (nss_flow_sheet.js). It knows pens, stencils and lettering; it knows nothing of the ship.
 * (OWNER, 2027-01-01: "It also looks hand drawn. Can you copy that hand drawn engineering drawing style better?")
 * (OWNER, the same day: "Anything not in our sim could be drawn in another color for simplicity.") Two inks: sheet(W, H, other) asks other(id) for each part; a line takes the color of its parts.
 * Style looked at, not traced: slanted capitals made of single strokes, heavy pens for the large pipes, ruled lines that run a little past a corner, a small loop where two lines cross
 * without meeting, full arrowheads, sizes written along the pipe. The letters are our own strokes, so no font is needed. The same sheet comes out every time: the unsteady hand is a fixed sum.
 *
 * A pipe is one string, read from left to right:
 *   ID.r  ID.t+4     a side of a part (l r t b), moved along it; ~3 into it      120,300   a place (first along, then down; ^120,300 first down)
 *   h30 v-20 x400 y90  a move                                        =n  $n  x$n  y$n   name this place; go to it; only its x; only its y
 *   g:TAG  a valve here: g open, s shut, c check, d by air, m by motor, h by hand, r relief, k breaker closed, o breaker open, n flow nozzle, f strainer, b blocking orifice, u rupture disc
 *          (_ is a space, / a new line, ! at the end turns the stem round)
 *   i:P:channel  a gauge bubble (P pressure, T temperature, L level, F flow ...), i:P^:channel upward, v < > the other ways
 *   "4 IN"  a size, written along the last stretch    >  an arrow    >>"TO X"  ends in an arrow and words    <<"FROM X"  starts at words    @A  a ring with a letter: goes on at the same letter */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, INK = '#34347e', PENCIL = '#b84a2b', PAPER = '#fcfcfb';
  /* ---- lettering: strokes on a grid 6 wide and 9 high, two digits a point; ~ is a curve ---- */
  var G = { A: '09 30 69;16 56', B: '00 09;~00 40 52 43 04;~04 54 67 58 09', C: '~61 40 10 03 06 19 49 68', D: '00 09;~00 40 63 66 49 09', E: '60 00 09 69;04 44', F: '60 00 09;04 44', G: '~61 40 10 03 06 19 49 66;66 36', H: '00 09;60 69;04 64', I: '00 09', J: '~50 57 39 19 07', K: '00 09;50 05;23 69', L: '00 09 59', M: '09 00 36 60 69', N: '09 00 69 60',
    O: '~30 10 03 06 19 39 59 66 63 50 30', P: '09 00;~00 50 62 54 04', Q: '~30 10 03 06 19 39 59 66 63 50 30;47 69', R: '09 00;~00 50 62 54 04;34 69', S: '~61 40 10 02 24 45 67 49 19 07', T: '00 60;30 39', U: '~00 05 19 49 65 60', V: '00 39 60', W: '00 19 33 59 70', X: '00 69;60 09', Y: '00 34 60;34 39', Z: '00 60 09 69',
    0: '~20 10 03 06 19 39 46 43 30 20', 1: '02 20 29', 2: '~02 10 40 52 45 09;09 59', 3: '~01 20 40 52 34 14;~24 54 57 39 08', 4: '49 40 06 66', 5: '50 10 04;~04 44 57 39 08', 6: '~50 20 04 07 29 49 57 45 25 06', 7: '00 50 19', 8: '~34 12 20 40 52 34 07 29 49 57 34', 9: '~54 25 03 20 40 53 48 19',
    '.': '08 09', ',': '18 09', '-': '05 45', '/': '09 50', '"': '00 02;20 22', "'": '00 02', '(': '~20 03 06 29', ')': '~00 23 26 09', '&': '~69 12 30 42 15 08 39 65', '+': '05 45;23 27', ':': '03 04;07 08', '=': '04 44;07 47', '#': '20 09;50 39;03 53;06 56', '%': '09 60;~10 01 13 21 10;~56 47 59 67 56', '°': '~10 01 12 21 10' };
  var WIDE = { I: 0, 1: 2, '.': 0, ',': 1, "'": 0, '"': 2, '(': 2, ')': 2, ':': 0, '-': 4, '/': 5, 2: 5, 3: 5, 5: 5, 7: 5, 8: 5, 9: 5, 0: 4.6, 6: 5, L: 5, J: 5, W: 7, '°': 2 }, FR = { '½': '12', '¼': '14', '¾': '34', '⅝': '58', '⅜': '38', '⅛': '18' }, SL = 0.27, PITCH = 2.5;
  function wide(c) { return c === ' ' ? 2.6 : FR[c] ? 7 : WIDE[c] === undefined ? 6 : WIDE[c]; }
  function long(s, z) { var n = 0, i; for (i = 0; i < s.length; i++) n += wide(s[i]) + PITCH; return (n - PITCH + 9 * SL) * z / 9; }
  function hand(s) { var h = 7, i; for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return function () { h = (Math.imul(h, 1103515245) + 12345) >>> 0; return ((h >>> 12) & 1023) / 1023 - 0.5; }; }
  /* the strokes of one line of words as a path; the numbers are twentieths of a unit */
  function strokes(s, x, y, z, turn) {
    var d = '', k = z / 9, r = hand(s + (x | 0) + (y | 0)), at = 0, i, px = 0, py = 0;
    function pt(u, v) { var a = at + u * k + (9 - v) * SL * k, b = v * k; return turn ? [Math.round((x + b) * 20), Math.round((y - a) * 20)] : [Math.round((x + a) * 20), Math.round((y + b) * 20)]; }
    function go(p, c) { d += c + (p[0] - px) + (p[1] - py < 0 ? '' : ' ') + (p[1] - py); px = p[0]; py = p[1]; }
    function glyph(g, ox, oy, m) { var tilt = r() * 0.5, lift = r() * 0.5, big = 1 + r() * 0.07; g.split(';').forEach(function (st) { var c = st[0] === '~', P = (c ? st.slice(1) : st).split(' ').map(function (q) { var u = +q[0], v = +q[1]; return [ox + (u * big + r() * 0.3 + tilt * (v / 9 - 0.5)) * m, oy + (v * big + r() * 0.3 + lift) * m]; }), j, a, e;
      e = pt(P[0][0], P[0][1]); if (d) go(e, 'm'); else { d = 'M' + e[0] + ' ' + e[1]; px = e[0]; py = e[1]; } if (!c) { for (j = 1; j < P.length; j++) go(pt(P[j][0], P[j][1]), 'l'); return; }
      for (j = 1; j < P.length - 1; j++) { a = pt(P[j][0], P[j][1]); e = j === P.length - 2 ? pt(P[j + 1][0], P[j + 1][1]) : pt((P[j][0] + P[j + 1][0]) / 2, (P[j][1] + P[j + 1][1]) / 2); d += 'q' + (a[0] - px) + ' ' + (a[1] - py); go(e, ' '); } }); }
    for (i = 0; i < s.length; i++) { var c = s[i], f = FR[c]; if (f) { glyph(G[f[0]], 0, -0.5, 0.52); glyph('09 50', 1, 0, 1); glyph(G[f[1]], 4.2, 4.6, 0.52); } else if (G[c]) glyph(G[c], 0, 0, 1); at += (wide(c) + PITCH + r() * 0.35) * k; }
    return d; }
  function n1(v) { return Math.round(v * 10) / 10; }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  /* ---- stencils: each gives [paper outline, lines, fine lines, solid] about the middle x, y ---- */
  function cir(x, y, r) { return 'M' + n1(x - r) + ' ' + n1(y) + 'a' + n1(r) + ' ' + n1(r) + ' 0 1 1 ' + n1(2 * r) + ' 0a' + n1(r) + ' ' + n1(r) + ' 0 1 1 ' + n1(-2 * r) + ' 0z'; }
  function seg(a, b, c, d) { return 'M' + n1(a) + ' ' + n1(b) + 'L' + n1(c) + ' ' + n1(d); }
  function rect(x, y, w, h) { var l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2; return 'M' + n1(l) + ' ' + n1(t) + 'H' + n1(r) + 'V' + n1(b) + 'H' + n1(l) + 'z'; }
  function ruled(x, y, w, h) { var l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2, j = hand('' + x + y); function q() { return 1.1 + j() * 0.9; } return seg(l - q(), t, r + q(), t) + seg(r, t - q(), r, b + q()) + seg(r + q(), b, l - q(), b) + seg(l, b + q(), l, t - q()); }
  function shell(x, y, w, h) { var l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2, e; if (h >= w) { e = Math.min(w * 0.36, h / 3); return 'M' + n1(l) + ' ' + n1(t + e) + 'Q' + n1(l) + ' ' + n1(t) + ' ' + n1(x) + ' ' + n1(t) + 'T' + n1(r) + ' ' + n1(t + e) + 'V' + n1(b - e) + 'Q' + n1(r) + ' ' + n1(b) + ' ' + n1(x) + ' ' + n1(b) + 'T' + n1(l) + ' ' + n1(b - e) + 'z'; }
    e = Math.min(h * 0.45, w / 3); return 'M' + n1(l + e) + ' ' + n1(t) + 'H' + n1(r - e) + 'Q' + n1(r) + ' ' + n1(t) + ' ' + n1(r) + ' ' + n1(y) + 'T' + n1(r - e) + ' ' + n1(b) + 'H' + n1(l + e) + 'Q' + n1(l) + ' ' + n1(b) + ' ' + n1(l) + ' ' + n1(y) + 'T' + n1(l + e) + ' ' + n1(t) + 'z'; }
  function hatch(x, y, w, h, p, both) { var d = '', l = x - w / 2, t = y - h / 2, i; for (i = p; i < w + h; i += p) { var a = Math.min(i, w), b = i - a, c = Math.min(i, h), e = i - c; d += seg(l + a, t + b, l + e, t + c); if (both) d += seg(l + w - a, t + b, l + w - e, t + c); } return d; }
  function dots(x, y, w, h, n) { var r = hand('d' + x + y), d = '', i; for (i = 0; i < n; i++) d += 'M' + n1(x + r() * w) + ' ' + n1(y + r() * h) + 'h.5'; return d; }
  function zig(x, y, w, h) { var d = '', i, m = 6; if (w >= h) { for (i = 0; i <= m; i++) d += (i ? 'L' : 'M') + n1(x - w / 2 + w * i / m) + ' ' + n1(y + (i === 0 || i === m ? 0 : i % 2 ? -h / 2 : h / 2)); } else for (i = 0; i <= m; i++) d += (i ? 'L' : 'M') + n1(x + (i === 0 || i === m ? 0 : i % 2 ? -w / 2 : w / 2)) + ' ' + n1(y - h / 2 + h * i / m); return d; }
  function wave(x, y, w) { return 'M' + n1(x - w / 2) + ' ' + n1(y) + 'q' + n1(w / 8) + ' -2 ' + n1(w / 4) + ' 0t' + n1(w / 4) + ' 0t' + n1(w / 4) + ' 0t' + n1(w / 4) + ' 0'; }
  var ST = {
    box: function (x, y, w, h) { return [rect(x, y, w, h), ruled(x, y, w, h)]; },
    tank: function (x, y, w, h, o) { var s = shell(x, y, w, h); return [s, s, o.level === undefined ? '' : wave(x, y + h / 2 - h * o.level, w - 3)]; },
    open: function (x, y, w, h, o) { return [rect(x, y, w, h), ruled(x, y, w, h), wave(x, y + h / 2 - h * (o.level || 0.8), w - 3)]; },
    pump: function (x, y, w) { var r = w / 2; return [cir(x, y, r), cir(x, y, r), cir(x, y, r * 0.3)]; },
    canned: function (x, y, w, h) { return [rect(x, y, w, h), ruled(x, y, w, h) + cir(x, y, h * 0.3), seg(x - w / 2 + 2.5, y - h / 2, x - w / 2 + 2.5, y + h / 2) + seg(x + w / 2 - 2.5, y - h / 2, x + w / 2 - 2.5, y + h / 2)]; },
    recip: function (x, y, w, h) { var c = h * 0.36; return [rect(x, y, w, h), ruled(x, y, w, h), rect(x - w * 0.2, y, w * 0.3, c * 1.4) + seg(x - w * 0.05, y, x + w * 0.2, y) + cir(x + w * 0.28, y, c * 0.55)]; },
    cooler: function (x, y, w, h, o) { var s = shell(x, y, w, h), v = h > w; return [s, s, (v ? seg(x - w / 2, y - h * 0.3, x + w / 2, y - h * 0.3) + seg(x - w / 2, y + h * 0.3, x + w / 2, y + h * 0.3) + (o.at === 'turn' ? '' : zig(x, y, w * 0.55, h * 0.6)) : seg(x - w * 0.34, y - h / 2, x - w * 0.34, y + h / 2) + seg(x + w * 0.34, y - h / 2, x + w * 0.34, y + h / 2) + zig(x, y, w * 0.68, h * 0.5))]; },
    cond: function (x, y, w) { var r = w / 2, d = '', i, q; for (i = -2; i <= 2; i++) { q = Math.sqrt(r * r - i * i * r * r / 9) - 2; d += seg(x - q, y + i * r / 3, x + q, y + i * r / 3); } return [cir(x, y, r), cir(x, y, r), d]; },
    filter: function (x, y, w, h) { return [rect(x, y, w, h), ruled(x, y, w, h), hatch(x, y, w, h, 5, true)]; },
    bed: function (x, y, w, h) { var s = shell(x, y, w, h); return [s, s, seg(x - w / 2, y - h * 0.22, x + w / 2, y - h * 0.22) + seg(x - w / 2, y + h * 0.3, x + w / 2, y + h * 0.3) + dots(x, y + h * 0.04, w * 0.8, h * 0.44, 46)]; },
    fan: function (x, y, w) { var r = w / 2; return [cir(x, y, r), cir(x, y, r), 'M' + n1(x) + ' ' + n1(y) + 'q' + n1(r * 0.7) + ' ' + n1(-r * 0.9) + ' 0 ' + n1(-r * 0.8) + 'q' + n1(-r * 0.4) + ' ' + n1(r * 0.3) + ' 0 ' + n1(r * 0.8) + 'q' + n1(-r * 0.7) + ' ' + n1(r * 0.9) + ' 0 ' + n1(r * 0.8) + 'q' + n1(r * 0.4) + ' ' + n1(-r * 0.3) + ' 0 ' + n1(-r * 0.8)]; },
    bottle: function (x, y, w, h) { var t = y - h / 2, d = 'M' + n1(x - w / 2) + ' ' + n1(y + h / 2) + 'V' + n1(t + w) + 'Q' + n1(x - w / 2) + ' ' + n1(t + w * 0.5) + ' ' + n1(x - w * 0.15) + ' ' + n1(t + w * 0.4) + 'V' + n1(t) + 'H' + n1(x + w * 0.15) + 'V' + n1(t + w * 0.4) + 'Q' + n1(x + w / 2) + ' ' + n1(t + w * 0.5) + ' ' + n1(x + w / 2) + ' ' + n1(t + w) + 'V' + n1(y + h / 2) + 'z'; return [d, d]; },
    turb: function (x, y, w, h, o) { var a = o.flip ? h / 2 : h / 4, b = o.flip ? h / 4 : h / 2, d = 'M' + n1(x - w / 2) + ' ' + n1(y - a) + 'L' + n1(x + w / 2) + ' ' + n1(y - b) + 'V' + n1(y + b) + 'L' + n1(x - w / 2) + ' ' + n1(y + a) + 'z'; return [d, d]; },
    ring: function (x, y, w) { return [cir(x, y, w / 2), cir(x, y, w / 2)]; },
    gear: function (x, y, w, h) { return [rect(x, y, w, h), ruled(x, y, w, h), hatch(x, y - h * 0.36, w, h * 0.28, 4) + hatch(x, y + h * 0.36, w, h * 0.28, 4)]; },
    prop: function (x, y, w, h) { var q = n1(h / 2), d = 'M' + x + ' ' + y + 'c-7 -4 -6 ' + -q + ' 0 ' + -q + 'c6 0 7 ' + n1(q - 4) + ' 0 ' + q + 'c-7 4 -6 ' + q + ' 0 ' + q + 'c6 0 7 ' + n1(4 - q) + ' 0 ' + -q + 'z'; return [d, d]; },
    eject: function (x, y, w, h) { var d = 'M' + n1(x - w / 2) + ' ' + n1(y - h / 2) + 'L' + n1(x) + ' ' + n1(y - h / 6) + 'L' + n1(x + w / 2) + ' ' + n1(y - h / 2) + 'V' + n1(y + h / 2) + 'L' + n1(x) + ' ' + n1(y + h / 6) + 'L' + n1(x - w / 2) + ' ' + n1(y + h / 2) + 'z'; return [d, d]; },
    sea: function (x, y, w, h) { var d = 'M' + n1(x - w / 4) + ' ' + n1(y - h / 2) + 'H' + n1(x + w / 4) + 'L' + n1(x + w / 2) + ' ' + n1(y + h / 2) + 'H' + n1(x - w / 2) + 'z'; return [d, d, hatch(x, y + h / 2 + 2, w + 8, 3, 4) + seg(x - w / 2 - 4, y + h / 2, x + w / 2 + 4, y + h / 2)]; },
    battery: function (x, y, w, h) { var d = '', i; for (i = 0; i < 4; i++) d += seg(x - w / 2 + w * (i + 0.5) / 4, y - (i % 2 ? h / 4 : h / 2), x - w / 2 + w * (i + 0.5) / 4, y + (i % 2 ? h / 4 : h / 2)); return [rect(x, y, w, h), d]; },
    rectifier: function (x, y, w, h) { return [rect(x, y, w, h), ruled(x, y, w, h), '', 'M' + n1(x - 3) + ' ' + n1(y - 3.5) + 'L' + n1(x + 3) + ' ' + n1(y) + 'L' + n1(x - 3) + ' ' + n1(y + 3.5) + 'zM' + n1(x + 3) + ' ' + n1(y - 3.5) + 'h.8v7h-.8z']; },
    funnel: function (x, y, w, h) { var d = 'M' + n1(x - w / 2) + ' ' + n1(y - h / 2) + 'H' + n1(x + w / 2) + 'L' + n1(x) + ' ' + n1(y + h / 2) + 'z'; return [d, d]; }
  };
  /* ---- things on a line, drawn for a line that runs along x; the pen turns them ---- */
  var ON = { g: [5, 3.6], s: [5, 3.6], c: [5, 3.6], d: [5, 3.6, 9.4], m: [5, 3.6, 11], h: [5, 3.6, 7], r: [5, 3.6, 9], k: [3.6, 3.6], o: [3.6, 3.6], n: [5, 3.2], f: [4.8, 4.8], b: [5, 2.6], u: [2.4, 4.5] };
  function onLine(t, x, y, ux, uy, up) { /* ux,uy along; up: +1 or -1 the side of the stem */
    function P(a, b) { return n1(x + ux * a + uy * b * up) + ' ' + n1(y + uy * a - ux * b * up); }
    var d = 'M' + P(-5, 3.6) + 'L' + P(-5, -3.6) + 'L' + P(5, 3.6) + 'L' + P(5, -3.6) + 'z', solid = false, line = '', back = 'M' + P(-5, 3.6) + 'L' + P(5, 3.6) + 'L' + P(5, -3.6) + 'L' + P(-5, -3.6) + 'z';
    if (t === 'g') line = d; if (t === 's') { line = d; solid = true; }
    if (t === 'c') line = 'M' + P(-5, -3.6) + 'L' + P(-5, 3.6) + 'L' + P(5, -3.6) + 'L' + P(5, 3.6);
    if (t === 'd') line = d + 'M' + P(0, 0) + 'L' + P(0, 5.6) + 'M' + P(-4, 5.6) + 'L' + P(4, 5.6) + 'Q' + P(3, 9.4) + ' ' + P(0, 9.4) + 'Q' + P(-3, 9.4) + ' ' + P(-4, 5.6);
    if (t === 'm') line = d + 'M' + P(0, 0) + 'L' + P(0, 5) + 'M' + P(-3, 5) + 'L' + P(3, 5) + 'L' + P(3, 11) + 'L' + P(-3, 11) + 'zM' + (function () { var q = P(0, 8).split(' ').map(Number); return n1(q[0] - 1.8) + ' ' + n1(q[1] + 1.7) + 'v-3.4l1.8 2.2l1.8 -2.2v3.4'; })();
    if (t === 'h') line = d + 'M' + P(0, 0) + 'L' + P(0, 7) + 'M' + P(-3, 7) + 'L' + P(3, 7);
    if (t === 'r') line = d + 'M' + P(0, 0) + 'L' + P(0, 9) + 'M' + P(-2, 3.5) + 'L' + P(2, 4.7) + 'M' + P(-2, 5) + 'L' + P(2, 6.2) + 'M' + P(-2, 6.5) + 'L' + P(2, 7.7);
    if (t === 'k' || t === 'o') { back = 'M' + P(-3.4, 3.4) + 'L' + P(3.4, 3.4) + 'L' + P(3.4, -3.4) + 'L' + P(-3.4, -3.4) + 'z'; line = back; solid = t === 'k'; }
    if (t === 'n') { line = 'M' + P(-5, 3.2) + 'L' + P(0, 1.1) + 'L' + P(5, 3.2) + 'M' + P(-5, -3.2) + 'L' + P(0, -1.1) + 'L' + P(5, -3.2); back = ''; }
    if (t === 'f') { back = cir(x, y, 4.8); line = back + 'M' + P(-3, -3) + 'L' + P(3, 3) + 'M' + P(-3, 3) + 'L' + P(3, -3) + 'M' + P(0, 4.6) + 'L' + P(0, -4.6); }
    if (t === 'b') { back = ''; line = [-5, -2.5, 0, 2.5, 5].map(function (a) { return 'M' + P(a, 2.6) + 'L' + P(a, -2.6); }).join(''); }
    if (t === 'u') { back = ''; line = 'M' + P(-2, 4.5) + 'L' + P(-2, -4.5) + 'M' + P(2, 4.5) + 'L' + P(2, -4.5) + 'M' + P(-2, 4.2) + 'Q' + P(3.4, 0) + ' ' + P(-2, -4.2); }
    return [back, line, solid]; }

  function sheet(W, H, other) {
    var parts = [], by = {}, lines = [], marks = [], words = [], nodes = {}, rings = {}, rawD = [], errs = [], OX = 0, OY = 0; other = other || function () { return false; };
    function err(s) { errs.push(s); }
    function red(q) { if (!q) return false; if (q.red === undefined) q.red = q.type ? other(q.id) : q.pts ? q.o.id ? other(q.o.id) : [q.from, q.to].some(function (e) { return e && e.type && red(e); }) : q.k === 'on' ? (q.s ? other(q.s) : red(q.L)) : q.k === 'bub' ? other(q.ch) : q.k === 'fix' && q.o.of ? other(q.o.of) : q.k === 'ring' ? red(q.L) : q.L ? red(q.L) : !!(q.o && q.o.id && other(q.o.id)); return q.red; }
    /* a part: id, stencil, middle, size, name ('/' starts a line) */
    function part(id, type, x, y, w, h, name, o) { o = o || {}; x += OX; y += OY; var p = { id: id, type: type, x: x, y: y, w: w, h: h, name: name, o: o, x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 }; if (by[id]) err('two parts called ' + id); by[id] = p; parts.push(p); return p; }
    function side(tok) { var m = /^(.+)\.([lrtb])([+-][\d.]+)?(?:~([\d.]+))?$/.exec(tok), p = m && by[m[1]], f = m && +(m[3] || 0), n = m && +(m[4] || 0); if (!p) return null; return m[2] === 'l' ? [p.x0 + n, p.y + f, p] : m[2] === 'r' ? [p.x1 - n, p.y + f, p] : m[2] === 't' ? [p.x + f, p.y0 + n, p] : [p.x + f, p.y1 - n, p]; }
    function pipe(w, text, o) {
      var T = text.match(/>>"[^"]*"|<<"[^"]*"|"[^"]*"|\S+/g), P = null, pts = [], L = { w: w, o: o || {}, text: text, pts: pts, from: null, to: null, arrows: [] }, last = null, hang = [];
      function to(x, y) { if (P && Math.abs(P[0] - x) < 0.05 && Math.abs(P[1] - y) < 0.05) return; if (P) last = [P[0], P[1], x, y]; P = [x, y]; pts.push(P); if (last) { hang.forEach(function (f) { f(); }); hang = []; } }
      function go(x, y, down) { if (P && Math.abs(P[0] - x) > 0.05 && Math.abs(P[1] - y) > 0.05) { if (down) to(P[0], y); else to(x, P[1]); } to(x, y); }
      function dir() { return [Math.sign(Math.round((last[2] - last[0]) * 10)), Math.sign(Math.round((last[3] - last[1]) * 10))]; }
      function here(f) { if (last) f(); else hang.push(f); }
      T.forEach(function (t, i) { var m, s, at = P && P.slice(), end = i === T.length - 1;
        if ((m = /^(<<|>>)"(.*)"$/.exec(t))) { if (!P) return err('words before a place in ' + text); here(function () { var d = dir(), out = m[1] === '>>'; if (out) { L.arrows.push([at[0], at[1], d[0], d[1]]); L.to = 'words'; } else L.from = 'words'; if (m[2]) words.push({ k: 'end', s: m[2], at: at, d: out ? d : [-d[0], -d[1]], z: L.o.z || 6, L: L }); }); return; }
        if (t[0] === '"') { if (!last) return err('a size before a stretch in ' + text); words.push({ k: 'size', s: t.slice(1, -1), seg: last, z: 6, L: L }); return; }
        if (t === '>') { L.arrows.push([P[0], P[1]].concat(dir())); return; }
        if (t[0] === '@') { s = t.slice(1); (rings[s] = rings[s] || []).push(L); marks.push({ k: 'ring', s: s, x: P[0], y: P[1], L: L }); if (pts.length === 1) L.from = 'ring'; else L.to = 'ring'; return; }
        if (t[0] === '=') { nodes[t.slice(1)] = at; return; }
        if ((m = /^i:([A-Z]+\d*)([\^v<>]?)(\d*):(.+)$/.exec(t))) { here(function () { marks.push({ k: 'bub', s: m[1], x: at[0], y: at[1], d: dir(), way: m[2], len: +m[3] || 0, ch: m[4], L: L }); }); return; }
        if ((m = /^([a-z]):(.*)$/.exec(t)) && ON[m[1]]) { here(function () { marks.push({ k: 'on', t: m[1], s: m[2].replace(/_/g, ' ').replace(/!$/, ''), x: at[0], y: at[1], d: dir(), up: /!$/.test(m[2]) ? -1 : 1, L: L }); }); return; }
        var down = t[0] === '^'; if (down) t = t.slice(1);
        if ((s = side(t))) { go(s[0], s[1], down); if (pts.length === 1) L.from = s[2]; else L.to = s[2]; return; }
        if ((m = /^\$(.+)$/.exec(t))) { if (!nodes[m[1]]) return err('no place ' + t + ' in ' + text); go(nodes[m[1]][0], nodes[m[1]][1], down); return; }
        if ((m = /^([xy])\$(.+)$/.exec(t))) { if (!nodes[m[2]]) return err('no place ' + t + ' in ' + text); if (m[1] === 'x') to(nodes[m[2]][0], P[1]); else to(P[0], nodes[m[2]][1]); return; }
        if ((m = /^([xy])(.+\.[lrtb](?:[+-][\d.]+)?(?:~[\d.]+)?)$/.exec(t)) && side(m[2])) { s = side(m[2]); if (m[1] === 'x') to(s[0], P[1]); else to(P[0], s[1]); return; }
        if ((m = /^(-?[\d.]+),(-?[\d.]+)$/.exec(t))) { go(+m[1] + OX, +m[2] + OY, down); return; }
        if ((m = /^([hvxy])(-?[\d.]+)$/.exec(t))) { var v = +m[2]; if (m[1] === 'h') to(P[0] + v, P[1]); else if (m[1] === 'v') to(P[0], P[1] + v); else if (m[1] === 'x') to(v + OX, P[1]); else to(P[0], v + OY); return; }
        void end; err('cannot read "' + t + '" in ' + text); });
      if (L.to && L.to.type) { var e = pts[pts.length - 1], p = L.to; if (e[0] < p.x0 - 0.5 || e[0] > p.x1 + 0.5 || e[1] < p.y0 - 0.5 || e[1] > p.y1 + 0.5) L.to = null; }
      lines.push(L); return L; }
    function text(x, y, s, z, o) { words.push({ k: 'fix', s: s, at: [x + OX, y + OY], z: z || 7, o: o || {} }); }
    function raw(f) { rawD.push(f); }
    /* a ring that only explains itself, for the key */
    function mark(s, x, y, r) { part('KEY:' + s, 'ring', x, y, 2 * r, 2 * r, '', { letter: s === 'KEY' ? 'A' : s, lz: 6.2 }); }
    /* from here on, places are counted from this corner */
    function at(x, y) { OX = x; OY = y; }
    /* a gauge bubble on a part */
    function gauge(letter, ch, tok, len, way) { var s = side(tok), c = /\.([lrtb])(?:[+-][\d.]+)?(?:~[\d.]+)?$/.exec(tok)[1]; if (!s) return err('no place for gauge ' + ch); marks.push({ k: 'bub', s: letter, x: s[0], y: s[1], d: null, way: way || { l: '<', r: '>', t: '^', b: 'v' }[c], len: len || 0, ch: ch, P: s[2] }); }

    /* ---- where the words go ---- */
    var cells = {}, CELL = 40, out, done = [];
    function each(b, f) { var i, j; for (i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++) for (j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) f(i + ',' + j); }
    function add(b, kind, who) { var q = { b: b, kind: kind, who: who }; each(b, function (k) { (cells[k] = cells[k] || []).push(q); }); return q; }
    function hits(b, kinds, skip) { var s = []; each(b, function (k) { (cells[k] || []).forEach(function (q) { if (q.b[0] < b[2] && q.b[2] > b[0] && q.b[1] < b[3] && q.b[3] > b[1] && s.indexOf(q) < 0 && (!kinds || kinds.indexOf(q.kind) >= 0) && (!skip || q.who !== skip)) s.push(q); }); }); return s; }
    function cost(b) { if (b[0] < 14 || b[1] < 14 || b[2] > W - 14 || b[3] > H - 14) return 9000; return hits(b).reduce(function (a, q) { return a + (q.kind === 'line' ? 160 : 1000); }, 0); }
    function block(L, z) { return { w: Math.max.apply(null, L.map(function (s) { return long(s, z); })), h: L.length * z * 1.45 - z * 0.45 }; }
    function ink(r) { return r ? out.red : out.blue; }
    function write(L, x, y, z, turn, who) { /* x, y: top left of the block (turned: bottom left) */
      var m = block(L, z), b = turn ? [x, y - m.w, x + m.h, y] : [x, y, x + m.w, y + m.h], r = red(who); add([b[0] - 0.6, b[1] - 0.6, b[2] + 0.6, b[3] + 0.6], 'text', who); done.push({ s: L.join(' '), b: b, who: who, z: z, red: r });
      ink(r).words.push('<path data-t="' + esc(L.join(' ')) + '" d="' + L.map(function (s, i) { var o = who && who.o && who.o.a === 'l' ? 0 : (m.w - long(s, z)) / 2, v = i * z * 1.45; return turn ? strokes(s, x + v, y - o, z, true) : strokes(s, x + o, y + v, z); }).join('') + '"/>'); }
    /* the best free place round a box */
    function near(L, z, box) { var m = block(L, z), cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, best = null, C = [];
      [1.6, 4, 7, 11, 16, 22, 29, 37].forEach(function (g) { var R = box[2] + g, Lf = box[0] - g - m.w, T = box[1] - g - m.h, B = box[3] + g; [[cx - m.w / 2, B], [cx - m.w / 2, T], [R, cy - m.h / 2], [Lf, cy - m.h / 2], [box[0], B], [box[2] - m.w, B], [box[0], T], [box[2] - m.w, T], [R, B - 2], [Lf, B - 2], [R, T + 2], [Lf, T + 2], [cx + 2, B], [cx + 2, T], [cx - 2 - m.w, B], [cx - 2 - m.w, T], [R, cy + 2], [Lf, cy + 2], [R, cy - 2 - m.h], [Lf, cy - 2 - m.h]].forEach(function (p, i) { C.push([p[0], p[1], g * 3 + i * 0.35]); }); });
      C.sort(function (a, b) { return a[2] - b[2]; }); C.some(function (p) { var c = p[2] + cost([p[0] - 0.8, p[1] - 0.8, p[0] + m.w + 0.8, p[1] + m.h + 0.8]); if (!best || c < best.c) best = { x: p[0], y: p[1], c: c, m: m }; return c === p[2]; });
      return best; }
    function lead(b, box, r) { var ax = Math.max(box[0], Math.min(box[2], (b[0] + b[2]) / 2)), ay = Math.max(box[1], Math.min(box[3], (b[1] + b[3]) / 2)), bx = Math.max(b[0], Math.min(b[2], ax)), by2 = Math.max(b[1], Math.min(b[3], ay)), l = Math.hypot(ax - bx, ay - by2); if (l > 9) ink(r).fine.push(seg(bx + (ax - bx) * 1.2 / l, by2 + (ay - by2) * 1.2 / l, ax, ay)); }

    function build(o) {
      o = o || {}; cells = {}; done = []; out = {}; ['blue', 'red'].forEach(function (k) { out[k] = { pens: {}, parts: [], fine: [], solid: [], words: [], top: [] }; }); var plain = o.plain, warn = [];
      function pen(w, d, r) { var p = ink(r).pens; (p[w] = p[w] || []).push(d); }
      /* the lines, piece by piece, with their loops */
      var S = []; lines.forEach(function (L) { for (var i = 1; i < L.pts.length; i++) { var a = L.pts[i - 1], b = L.pts[i], hz = Math.abs(a[1] - b[1]) < 0.05; S.push({ L: L, i: i, hz: hz, a: a, b: b, lo: hz ? Math.min(a[0], b[0]) : Math.min(a[1], b[1]), hi: hz ? Math.max(a[0], b[0]) : Math.max(a[1], b[1]), c: hz ? a[1] : a[0], hops: [] }); } });
      var HZ = S.filter(function (s) { return s.hz; }), VT = S.filter(function (s) { return !s.hz; });
      HZ.forEach(function (h) { VT.forEach(function (v) { if (h.L === v.L && Math.abs(h.i - v.i) < 2) return; if (v.c > h.lo + 0.5 && v.c < h.hi - 0.5 && h.c > v.lo + 0.5 && h.c < v.hi - 0.5) { var j = h.L.w <= v.L.w ? h : v; j.hops.push(j === h ? v.c : h.c); } }); });
      function same(A) { A.sort(function (p, q) { return p.c - q.c || p.lo - q.lo; }); for (var i = 0; i < A.length; i++) for (var j = i + 1; j < A.length && A[j].c - A[i].c < 2.5; j++) if (A[i].L !== A[j].L && Math.min(A[i].hi, A[j].hi) - Math.max(A[i].lo, A[j].lo) > 1) warn.push('lines on top of each other at ' + n1(A[i].c) + ' (' + n1(A[i].lo) + ' to ' + n1(A[i].hi) + '): ' + A[i].L.text.slice(0, 60) + ' | ' + A[j].L.text.slice(0, 60)); }
      same(HZ); same(VT);
      S.forEach(function (s) { var n = s.L.pts.length - 1, r = red(s.L), j = hand(s.L.text + s.i), ax = s.hz ? 0 : 1, back = s.a[ax] > s.b[ax], lo = s.lo, hi = s.hi, oLo = back ? s.i < n : s.i > 1, oHi = back ? s.i > 1 : s.i < n, d, w = s.L.w, k0 = null; if (oLo) lo -= 0.9 + j() * 0.9; if (oHi) hi += 0.9 + j() * 0.9; s.hops.sort(function (a, b) { return a - b; });
        d = s.hz ? 'M' + n1(lo) + ' ' + n1(s.c) : 'M' + n1(s.c) + ' ' + n1(lo); s.hops.forEach(function (q) { if (k0 !== null && q - k0 < 6.2) return; if (q - 3 <= s.lo || q + 3 >= s.hi) { if (!s.L.o.tight) warn.push('no room for the loop at ' + n1(q) + ',' + n1(s.c) + ' of ' + s.L.text.slice(0, 60)); return; } k0 = q; d += s.hz ? 'H' + n1(q - 2.9) + 'a2.9 2.9 0 0 1 5.8 0' : 'V' + n1(q - 2.9) + 'a2.9 2.9 0 0 1 0 5.8'; add(s.hz ? [q - 3, s.c - 3.6, q + 3, s.c] : [s.c, q - 3, s.c + 3.6, q + 3], 'line', s.L); }); d += s.hz ? 'H' + n1(hi) : 'V' + n1(hi);
        pen((r ? Math.min(w, 1.6) * 0.8 : w) + (s.L.o.dash ? 'd' : ''), d, r); add(s.hz ? [s.lo, s.c - w / 2 - 0.5, s.hi, s.c + w / 2 + 0.5] : [s.c - w / 2 - 0.5, s.lo, s.c + w / 2 + 0.5, s.hi], 'line', s.L); });
      /* ends */
      lines.forEach(function (L) { if (L.o.key) return; [0, L.pts.length - 1].forEach(function (i) { var p = L.pts[i]; if (i ? L.to : L.from) return; var on = S.some(function (s) { return s.L !== L && (s.hz ? Math.abs(s.c - p[1]) < 0.3 && p[0] > s.lo - 0.3 && p[0] < s.hi + 0.3 : Math.abs(s.c - p[0]) < 0.3 && p[1] > s.lo - 0.3 && p[1] < s.hi + 0.3); }), q = parts.some(function (k) { return p[0] >= k.x0 - 0.5 && p[0] <= k.x1 + 0.5 && p[1] >= k.y0 - 0.5 && p[1] <= k.y1 + 0.5 && !k.o.frame; }); if (!on && !q) warn.push('loose end at ' + p.map(n1) + ' of ' + L.text); }); });
      Object.keys(rings).forEach(function (k) { if (rings[k].length !== 2) warn.push('ring ' + k + ' is drawn ' + rings[k].length + ' times'); });
      /* parts */
      parts.forEach(function (p) { var r = red(p), g = typeof p.type === 'function' ? p.type(p) : ST[p.type](p.x, p.y, p.w, p.h, p.o), box = [p.x0 - 1, p.y0 - 1, p.x1 + 1, p.y1 + 1]; if (!p.o.frame) { hits([p.x0 + 2, p.y0 + 2, p.x1 - 2, p.y1 - 2], ['line', 'part']).forEach(function (q) { if (q.kind === 'line' && (q.who.from === p || q.who.to === p || p.o.through)) return; warn.push((q.kind === 'line' ? 'a line runs through ' : 'a part lies on ') + p.id + ': ' + (q.who.text || q.who.id)); }); if (!p.o.bare) add(box, 'part', p); }
        ink(r).parts.push('<g data-part="' + esc(p.id) + '"' + (r ? ' data-ship="1"' : '') + '>' + (g[0] && !p.o.frame ? '<path d="' + g[0] + '" fill="' + PAPER + '" stroke="none"/>' : '') + '<path d="' + g[1] + '" stroke-width="' + (p.o.pen || 0.95) + '"/>' + (g[2] ? '<path d="' + g[2] + '" stroke-width=".45"/>' : '') + (g[3] ? '<path d="' + g[3] + '" fill="currentColor" stroke="none"/>' : '') + '</g>'); });
      /* things on lines */
      var todo = [], held = [];
      parts.forEach(function (p) { if (p.o.letter && !plain) { var z = p.o.lz || Math.min(9, p.w * 0.45); write([p.o.letter], p.x - long(p.o.letter, z) / 2, p.y - z / 2, z, false, p); } });
      marks.forEach(function (m) { var b, g, z, R0, r = red(m); if (m.k === 'on') { var d = m.d, e = ON[m.t], up = m.up, hi = e[2] || e[1]; b = d[0] ? [m.x - e[0], m.y - (up * d[0] > 0 ? hi : e[1]), m.x + e[0], m.y + (up * d[0] > 0 ? e[1] : hi)] : [m.x - (up * d[1] < 0 ? hi : e[1]), m.y - e[0], m.x + (up * d[1] < 0 ? e[1] : hi), m.y + e[0]];
          g = onLine(m.t, m.x, m.y, d[0], d[1], up); hits(b, ['line', 'part', 'on', 'ring']).forEach(function (q) { if (q.who !== m.L) warn.push('valve ' + (m.s || m.t) + ' at ' + n1(m.x) + ',' + n1(m.y) + ' lies on ' + (q.who.id || q.who.text || q.who.s)); }); add(b, 'on', m);
          ink(r).top.push('<g' + (m.s ? ' data-part="' + esc(m.s) + '"' : '') + (r ? ' data-ship="1"' : '') + '>' + (g[0] ? '<path d="' + g[0] + '" fill="' + PAPER + '" stroke="none"/>' : '') + '<path d="' + g[1] + '"' + (g[2] ? ' fill="currentColor"' : '') + '/></g>'); if (m.s && !plain) todo.push({ L: (m.L.o.says && m.L.o.says[m.s] || m.s).split('/'), z: 6, box: b, who: m }); }
        if (m.k === 'ring') { R0 = m.s.length > 1 ? 7.6 : 6.5; b = [m.x - R0, m.y - R0, m.x + R0, m.y + R0]; hits(b, ['line', 'part', 'on', 'ring']).forEach(function (q) { if (q.who !== m.L) warn.push('ring ' + m.s + ' at ' + n1(m.x) + ',' + n1(m.y) + ' lies on ' + (q.who.id || q.who.text || q.who.s)); }); add(b, 'ring', m); ink(r).top.push('<path data-ring="' + m.s + '" d="' + cir(m.x, m.y, R0) + '" fill="' + PAPER + '"/>'); z = 6.2; if (!plain) write([m.s], m.x - long(m.s, z) / 2, m.y - z / 2, z, false, m); } });
      function bubble(m) { var W2 = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] }, ways = m.way ? [m.way] : m.d[0] ? ['^', 'v'] : ['>', '<'], best = null, r = m.s.length > 1 ? 8.5 : 6.5, c0 = red(m); ways.forEach(function (w, wi) { (m.len ? [m.len] : [15, 18, 23, 29, 36, 44, 53]).forEach(function (l) { var u = W2[w], x = m.x + u[0] * l, y = m.y + u[1] * l, c = l + wi + hits([x - r - 1, y - r - 1, x + r + 1, y + r + 1], null, m.P || m.L).length * 1000 + hits([Math.min(m.x + u[0] * 2, x) - 0.5, Math.min(m.y + u[1] * 2, y) - 0.5, Math.max(m.x + u[0] * 2, x) + 0.5, Math.max(m.y + u[1] * 2, y) + 0.5], ['part', 'on', 'ring', 'text', 'bub'], m.P).filter(function (q) { return q.who !== m.L; }).length * 500; if (!best || c < best[4]) best = [x, y, u, l, c]; }); });
        if (best[4] > 400) warn.push('no room for gauge ' + m.ch + ' at ' + n1(m.x) + ',' + n1(m.y) + ' ' + Math.round(best[4])); var x = best[0], y = best[1], u = best[2], z = m.s.length > 1 ? 6 : 6.4; add([x - r, y - r, x + r, y + r], 'bub', m); add([Math.min(m.x, x) - 0.5, Math.min(m.y, y) - 0.5, Math.max(m.x, x) + 0.5, Math.max(m.y, y) + 0.5], 'line', m);
        ink(c0).fine.push(seg(m.x, m.y, x - u[0] * r, y - u[1] * r)); ink(c0).top.push('<path data-part="' + m.ch + '"' + (c0 ? ' data-ship="1"' : '') + ' d="' + cir(x, y, r) + '" fill="' + PAPER + '" stroke-width=".7"/>'); if (!plain) write([m.s], x - long(m.s, z) / 2, y - z / 2, z, false, m); }
      /* arrows */
      lines.forEach(function (L) { L.arrows.forEach(function (a) { var k = L.w > 2 ? 1.7 : L.w > 1.2 ? 1.3 : 1, l = 7 * k, q = 2.2 * k, x = a[0], y = a[1], u = a[2], v = a[3]; ink(red(L)).solid.push('M' + n1(x) + ' ' + n1(y) + 'L' + n1(x - u * l + v * q) + ' ' + n1(y - v * l + u * q) + 'L' + n1(x - u * l - v * q) + ' ' + n1(y - v * l - u * q) + 'z'); add([Math.min(x, x - u * l) - Math.abs(v) * q, Math.min(y, y - v * l) - Math.abs(u) * q, Math.max(x, x - u * l) + Math.abs(v) * q, Math.max(y, y - v * l) + Math.abs(u) * q], 'arrow', L); }); });
      rawD.forEach(function (f) { f({ ink: ink, add: add, write: plain ? function () {} : write, long: long, seg: seg, rect: rect, pen: pen, hatch: hatch, cir: cir }); });
      /* words: first the names, then what stands at line ends, then the tags, the sizes last */
      if (!plain) {
        words.filter(function (w) { return w.k === 'fix'; }).forEach(function (w) { var L = w.s.split('/'), m = block(L, w.z), x = w.at[0], y = w.at[1]; if (w.o.turn) { if (w.o.a === 'm') y += m.w / 2; if (w.o.a === 'top') y += m.w; write(L, x - m.h / 2, y, w.z, true, w); } else { if (w.o.a !== 'l') x -= w.o.a === 'r' ? m.w : m.w / 2; write(L, x, y, w.z, false, w); } });
        parts.forEach(function (p) { if (!p.name) return; var L = p.name.split('/'), z = p.o.z || 6.6, m = block(L, z), at = p.o.at, x, y; if (at === 'in' || (!at && m.w < p.w - 3 && m.h < p.h - 3 && /box|tank|open|gear/.test(p.type))) { write(L, p.x - m.w / 2 + (p.o.dx || 0), p.y - m.h / 2 + (p.o.dy || 0), z, false, p); return; } if (at === 'turn') { write(L, p.x - m.h / 2, p.y + m.w / 2, z, true, p); return; }
          if (at && at.length === 1) { x = at === 'l' ? p.x0 - m.w - 3 : at === 'r' ? p.x1 + 3 : p.x - m.w / 2; y = at === 't' ? p.y0 - m.h - 3 : at === 'b' ? p.y1 + 3.5 : p.y - m.h / 2; write(L, x + (p.o.dx || 0), y + (p.o.dy || 0), z, false, p); return; } held.push({ L: L, z: z, box: [p.x0, p.y0, p.x1, p.y1], who: p }); });
        words.filter(function (w) { return w.k === 'end'; }).forEach(function (w) { var L = w.s.split('/'), m = block(L, w.z), x = w.at[0], y = w.at[1]; if (w.d[0]) { x += w.d[0] > 0 ? 2.5 : -2.5 - m.w; y -= m.h / 2; } else { x -= m.w / 2; y += w.d[1] > 0 ? 2.5 : -2.5 - m.h; } write(L, x, y, w.z, false, w); }); }
      marks.filter(function (m) { return m.k === 'bub'; }).forEach(bubble);
      if (!plain) {
        held.concat(todo).forEach(function (t) { var n = near(t.L, t.z, t.box); if (n.c >= 1000) warn.push('no room for the words "' + t.L.join(' ') + '" at ' + n1(t.box[0]) + ',' + n1(t.box[1])); write(t.L, n.x, n.y, t.z, false, t.who); lead([n.x, n.y, n.x + n.m.w, n.y + n.m.h], t.box, red(t.who)); });
        words.filter(function (w) { return w.k === 'size'; }).forEach(function (w) { var s = w.seg, hz = Math.abs(s[1] - s[3]) < 0.05, l = long(w.s, w.z), a = hz ? Math.min(s[0], s[2]) : Math.min(s[1], s[3]), b = hz ? Math.max(s[0], s[2]) : Math.max(s[1], s[3]), best = null; if (b - a < l + 1) { warn.push('no length for the size ' + w.s + ' at ' + s.map(n1)); return; }
          [1.8, 3.2].forEach(function (off) { [-1, 1].forEach(function (sd) { for (var f = 0; f <= 1.001; f += 0.1) { var q = a + 0.5 + (b - a - l - 1) * f, x, y, B, g; if (hz) { x = q; y = sd < 0 ? s[1] - off - w.z : s[1] + off; B = [x, y, x + l, y + w.z]; } else { x = sd < 0 ? s[0] - off - w.z : s[0] + off; y = q + l; B = [x, y - l, x + w.z, y]; } g = cost([B[0] - 0.8, B[1] - 0.8, B[2] + 0.8, B[3] + 0.8]) + Math.abs(f - 0.5) * 4 + off + (sd > 0 ? 1 : 0); if (!best || g < best[2]) best = [x, y, g]; } }); });
          if (best[2] > 50) { warn.push('no room for the size ' + w.s + ' at ' + s.map(n1)); return; } write([w.s], best[0], best[1], w.z, !hz, w); });
        done.forEach(function (d) { hits([d.b[0] + 0.4, d.b[1] + 0.4, d.b[2] - 0.4, d.b[3] - 0.4], null, d.who).forEach(function (q) { if (q.who.L && q.who.L === d.who || d.who && (d.who.k !== 'on' && d.who.k !== 'size' && d.who.L === q.who || d.who.P === q.who) || (q.kind === 'text' && q.b[0] > d.b[0])) return; warn.push('the words "' + d.s + '" at ' + d.b.map(n1).slice(0, 2) + ' lie on a ' + q.kind + ' ' + (q.who.id || q.who.s || q.who.ch || (q.who.text || '').slice(0, 60))); }); }); }
      /* where a click finds each part: its symbol and its words, grown outward until the next part's. No two parts share a place */
      function areas() { var Z = [], G = {}, i, k; function put(id, b) { Z.push({ id: id, b: b.slice() }); } function over(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
        Object.keys(cells).forEach(function (c) { cells[c].forEach(function (q) { if (q.seen === done) return; q.seen = done; var w = q.who, id = q.kind === 'part' ? w.id : q.kind === 'on' ? w.s : q.kind === 'bub' ? w.ch : ''; if (id && !/^KEY/.test(id)) put(id, q.b); }); });
        parts.forEach(function (p) { if (p.o.bare) put(p.id, [p.x0, p.y0, p.x1, p.y1]); });
        done.forEach(function (d) { var w = d.who, id = !w ? '' : w.type ? w.id : w.k === 'on' ? w.s : w.k === 'fix' && w.o.of || ''; if (id && !/^KEY/.test(id)) put(id, d.b); });
        function reach(b) { each([b[0] - 8, b[1] - 8, b[2] + 8, b[3] + 8], function (c) { k.push(c); }); } Z.forEach(function (z) { k = []; reach(z.b); z.c = k; k.forEach(function (c) { (G[c] = G[c] || []).push(z); }); });
        function free(z, b) { return !z.c.some(function (c) { return G[c].some(function (q) { return q.id !== z.id && over(q.b, b); }); }); }
        function size(b) { return Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]); }
        /* where a large one holds a small one, a boiler its gauges, the large one gives way on the side that costs it least */
        Z.forEach(function (z) { for (var n = 0; n < 12; n++) { var q = null; z.c.some(function (c) { return G[c].some(function (o) { if (o.id === z.id || !over(o.b, z.b) || size(o.b) > size(z.b)) return false; q = o; return true; }); }); if (!q) return;
          z.b = [0, 1, 2, 3].map(function (j) { var b = z.b.slice(); b[j] = q.b[(j + 2) % 4]; return b; }).sort(function (a, b) { return size(b) - size(a); })[0]; } });
        Z.forEach(function (z) { if (!free(z, z.b) || size(z.b) < 12) warn.push('the place of ' + z.id + ' lies on that of another part: ' + z.b.map(n1)); });
        for (i = 0; i < 5; i++) Z.forEach(function (z) { [-1, -1, 1, 1].forEach(function (u, j) { var b = z.b.slice(); b[j] += u * 1.5; if (free(z, b)) z.b = b; }); });
        return '<g fill="none" pointer-events="all">' + Z.map(function (z) { var b = z.b; return '<rect data-hit="' + esc(z.id) + '" x="' + n1(b[0]) + '" y="' + n1(b[1]) + '" width="' + n1(b[2] - b[0]) + '" height="' + n1(b[3] - b[1]) + '"/>'; }).join('') + '</g>'; }
      function put(k, c) { var q = out[k], P = ''; Object.keys(q.pens).sort(function (a, b) { return parseFloat(b) - parseFloat(a); }).forEach(function (w) { P += '<path d="' + q.pens[w].join('') + '" stroke-width="' + (plain ? parseFloat(w) * 1.5 + 0.6 : parseFloat(w)) + '"' + (/d/.test(w) ? ' stroke-dasharray="5 2.6"' : '') + '/>'; });
        var thin = (k === 'red' ? 0.7 : 0.85) * (plain ? 1.9 : 1); return ['<g fill="none" stroke="' + c + '" color="' + c + '" data-ink="' + k + '" stroke-linecap="round" stroke-linejoin="round" stroke-width="' + thin + '">' + P + '</g>', '<g fill="none" stroke="' + c + '" color="' + c + '" data-ink="' + k + '" stroke-linecap="round" stroke-linejoin="round" stroke-width="' + thin + '"><path d="' + q.fine.join('') + '" stroke-width=".5"/>' + q.parts.join('') + q.top.join('') + '<path d="' + q.solid.join('') + '" fill="' + c + '" stroke="none"/>' + (q.words.length ? '<g transform="scale(.05)" stroke-width="' + (k === 'red' ? 11 : 12) + '">' + q.words.join('') + '</g>' : '') + '</g>']; }
      var R = put('red', PENCIL), B = put('blue', INK), A = plain ? '' : areas();
      return { warn: errs.concat(warn), words: done, svg: R[0] + B[0] + R[1] + B[1] + A }; }
    return { W: W, H: H, at: at, part: part, pipe: pipe, text: text, raw: raw, mark: mark, gauge: gauge, build: build, parts: parts, by: by, lines: lines, marks: marks, rings: rings }; }
  NSS.flowDraft = { sheet: sheet, long: long, INK: INK, PENCIL: PENCIL, PAPER: PAPER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
