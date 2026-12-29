/* RD.BoardCluster: the readings over the reactor on the 1.13 desktop board, as gauges (owner, 2026-12-27: "I want the indications above the reactor to be more of a gauge/indicstion cluster than a list.").
 * ?cluster=d is the one in use: the large half-round ΔREF of a over the middle of the reactor, under it three small arcs in a row as in c, each with its number below; a small window has it too, with larger type (PLAN.ds). For comparison
 * ?cluster=a|b|c: a, a dome of one half-round gauge on a strip; b, four upright scales side by side; c, small arcs as in the row at the top. ?cluster=list is the list before; with a, b and c a small window has the list too.
 * Under every design stand the numbers of the two kinds of rods and nothing else for them, each with a short line to a rod of its kind (owner, 2026-12-27: "The control and shutdown rods are already indicated by the diagram. They just need
 * a number above the rods.").
 * The figures are the board's own (copies of its tiles). A scale has the limits the plant has: ui/board_gauges.js frame() and zones(). A gauge that says nothing now is grey and keeps its place: startup rate at power, ΔREF without a running turbine.
 * Everything has a fixed place, so nothing moves when a reading goes blank. All measures in the board's units, from the corner AT. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg'; if (RD.BoardChoice && RD.BoardChoice.classic) return;
  var PICK = 'd', m = /[?&]cluster=(a|b|c|d|list)\b/.exec(location.search || ''), D = m ? m[1] : PICK, AT = [541, 258], W = 237, H = 193, GREY = '#2b3a48', TONE = { control: '#6cc3d4', shutdown: '#a9b7c1' };
  var el = null, G = {}, was = {};
  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function n1(v) { return v.toFixed(1); }
  function sv(t, a, host) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); return host.appendChild(e); }
  /* A SCALE on a line or an arc: p(u, o) is the place at u (0 to 1) of its length, o away from its middle: up or out for a lying one and an arc, to the right for an upright one */
  function lying(x0, x1, y) { return { p: function (u, o) { return [x0 + u * (x1 - x0), y - o]; }, d: function () { return ''; } }; }
  function upright(x, y0, y1) { return { p: function (u, o) { return [x + o, y0 + u * (y1 - y0)]; }, d: function () { return ''; } }; }
  function arc(cx, cy, r, deg) { var A = deg * Math.PI / 180, a0 = (Math.PI + A) / 2; return { p: function (u, o) { var g = a0 - u * A; return [cx + (r + o) * Math.cos(g), cy - (r + o) * Math.sin(g)]; }, d: function (u, v, o) { return 'A' + n1(r + o) + ' ' + n1(r + o) + ' 0 ' + ((v - u) * A > Math.PI ? 1 : 0) + ' 1 '; } }; }
  function pt(q) { return n1(q[0]) + ' ' + n1(q[1]); }
  function band(g, s, u, v, o, w, c, name) { if (v - u < 0.002) return; sv('path', { d: 'M' + pt(s.p(u, o)) + (s.d(u, v, o) || 'L') + pt(s.p(v, o)), stroke: c, 'stroke-width': w, fill: 'none', 'data-zone': name || '' }, g); }
  function tick(g, s, u, a, b, c, w) { sv('path', { d: 'M' + pt(s.p(u, a)) + 'L' + pt(s.p(u, b)), stroke: c, 'stroke-width': w || 1.4, fill: 'none' }, g); }
  /* the pointer: its tip at o, its foot at f; h half as wide */
  function pointer(e, s, u, o, f, h, c) { if (u == null) { e.setAttribute('d', ''); return; } u = Math.max(0, Math.min(1, u)); var a = s.p(u, o), b = s.p(u, f), l = Math.hypot(a[0] - b[0], a[1] - b[1]), x = -(a[1] - b[1]) / l * h, y = (a[0] - b[0]) / l * h; e.setAttribute('d', 'M' + pt(a) + 'L' + pt([b[0] + x, b[1] + y]) + 'L' + pt([b[0] - x, b[1] - y]) + 'z'); e.setAttribute('fill', c || '#fff'); }

  /* ---- the places ---- */
  var CX = 79.5;   // the middle of the vessel
  var PLAN = {
    a: { dref: { s: arc(CX, 74, 62, 180), w: 11, t: [CX, 21, 100, 'c', 'pp-c1'], in: 1 }, words: [['cold', 17.5, 77], ['hot', 141.5, 77]],
      sur: { s: lying(168, 232, 81), w: 5, t: [166, 42, 71, 'l', 'pp-c2'] }, dt: { s: lying(168, 232, 135), w: 5, t: [166, 96, 71, 'l', 'pp-c2'] },
      sr: { t: [0, 97, 74, 'l'] }, ir: { t: [80, 97, 80, 'r'] }, nis: { s: lying(1, 158, 141), w: 5 } },
    b: { dref: { s: upright(17, 122, 20), w: 13, t: [0, 1, 70, 'l', 'pp-c1 pp-under'] }, words: [['hot', 46, 17], ['cold', 48, 111]],
      dt: { s: upright(76, 122, 56), w: 6, t: [67, 37, 38, 'l', 'pp-under pp-u2'] }, sur: { s: upright(120, 122, 56), w: 6, t: [106, 23, 44, 'l', 'pp-under pp-u2 pp-su'] }, nis: { s: upright(181, 122, 56), w: 5 }, sr: { t: [164, 37, 72, 'l', 'pp-under pp-u2'] }, ir: { t: [164, 37, 72, 'l', 'pp-under pp-u2'] } },
    c: { dref: { s: arc(CX, 58, 47, 150), w: 10, t: [CX, 18, 80, 'c', 'pp-c1 pp-c1s'], in: 1 }, words: [], sur: { s: arc(36, 121, 26, 180), w: 6, t: [36, 79, 72, 'c', 'pp-arc'] }, nis: { s: arc(120, 124, 30, 180), w: 4, out: 1 }, sr: { t: [120, 75, 80, 'c', 'pp-arc'] }, ir: { t: [120, 75, 80, 'c', 'pp-arc'] }, dt: { s: arc(203, 121, 26, 180), w: 6, t: [203, 79, 64, 'c', 'pp-arc'] } },
    d: { dref: { s: arc(CX, 65, 60, 180), w: 11, t: [CX, 13, 100, 'c', 'pp-c1'], in: 1 }, words: [['cold', 25, 67], ['hot', 134, 67]],
      sur: { s: arc(36, 130, 25, 180), w: 6, t: [36, 83, 78, 'c', 'pp-lo'] }, nis: { s: arc(120, 130, 23.2, 180), w: 4, inn: 1 }, sr: { t: [120, 83, 84, 'c', 'pp-lo'] }, ir: { t: [120, 83, 84, 'c', 'pp-lo'] }, dt: { s: arc(203, 130, 25, 180), w: 6, t: [203, 83, 68, 'c', 'pp-lo'] } },
    ds: { dref: { s: arc(CX, 68, 60, 180), w: 12, t: [CX, 18, 110, 'c', 'pp-c1'], in: 1 }, words: [],
      sur: { s: arc(36, 134, 32, 180), w: 7, t: [36, 76, 84, 'c', 'pp-lo'] }, nis: { s: arc(120, 134, 30, 180), w: 4.6, inn: 1 }, sr: { t: [120, 76, 84, 'c', 'pp-lo'] }, ir: { t: [120, 76, 84, 'c', 'pp-lo'] }, dt: { s: arc(200, 134, 32, 180), w: 7, t: [200, 76, 84, 'c', 'pp-lo'] } }
  };
  function build(h, R) {
    var P = PLAN[h.small ? D + 's' : D], e = el = h.stage.appendChild(h.mk('div', 'pp-rx pp-cl pp-cl-' + D)), svg = sv('svg', { width: W, height: H, 'class': 'pp-cls', 'aria-hidden': 'true' }, e); was = {}; G = { P: P, svg: svg };
    e.style.left = AT[0] + 'px'; e.style.top = AT[1] + 'px'; e.style.width = W + 'px'; e.style.height = H + 'px'; e.addEventListener('click', function () { h.show('reactor'); });
    ['nis', 'sur', 'dt', 'dref'].forEach(function (k) { G[k] = sv('g', { 'data-gauge': k }, svg); G[k + 'P'] = sv('path', { 'class': 'pp-ptr', stroke: '#05080b', 'stroke-width': 1, 'stroke-linejoin': 'round' }, svg); });
    var add = function (id, name, t, main) {
      var d = e.appendChild(h.mk('div', 'pp-ri ' + (t[4] || ''))), w = t[2]; d.appendChild(h.mk('span', 'cc-lab', name)); d.appendChild(h.copy(id)); d.setAttribute('data-li', id); d.style.top = t[1] + 'px'; d.style.width = w + 'px'; d.style.left = (t[3] === 'c' ? t[0] - w / 2 : t[0]) + 'px'; d.style.textAlign = { c: 'center', l: 'left', r: 'right' }[t[3]];
      R[id] = { e: d, tab: 'reactor', main: main }; return d; };
    G.drefE = add('bdTrefDev', '\u0394REF', P.dref.t, 1); add('imro6qsncb9', h.small ? 'Startup' : 'Startup rate', P.sur.t, 1); add('imro6qpci2d', '\u0394T', P.dt.t, 1); G.srE = add('imro6qutiht', D === 'a' ? 'Source range' : 'Source', P.sr.t); G.irE = add('imro6rctcgm', D === 'a' ? 'Interm. range' : 'Interm.', P.ir.t);
    P.words.forEach(function (w) { var d = e.appendChild(h.mk('span', 'pp-w', w[0])); d.style.left = w[1] + 'px'; d.style.top = w[2] + 'px'; });
    add('imrpk4pjcpd', 'Control', [39, h.small ? 153 : 160, 70, 'c', 'pp-rod pp-rod-c'], 1); add('imrpnzfsfcx', 'Shutdown', [h.small ? 130 : 122, h.small ? 153 : 160, 84, 'c', 'pp-rod pp-rod-s']);
    var tr = e.appendChild(h.mk('div', 'pp-ri pp-trip')); tr.appendChild(h.mk('span', 'cc-lab', 'Safety trips')); tr.appendChild(h.copy('=trip')); tr.setAttribute('data-li', '=trip'); R['=trip'] = { e: tr, tab: 'reactor' };
    var o = sv('svg', { 'class': 'cc-leads', width: 2400, height: 1600 }, h.stage); [[589.2, 463, 'control'], [651.8, 463, 'shutdown']].forEach(function (q) { var g = sv('g', { 'data-line': 'rx', 'data-rod': q[2], 'class': 'pp-rodline' }, o); sv('polyline', { points: q[0] + ',' + (AT[1] + H) + ' ' + q[0] + ',' + q[1], style: 'stroke:' + TONE[q[2]] }, g); if (q[2] === 'shutdown') G.sLine = g; });
  }

  /* ---- the drawing: the bands only when a limit or a state changes, the pointers with every snapshot ---- */
  function once(k, key, f) { if (was[k] === key) return; was[k] = key; G[k].textContent = ''; f(G[k]); }
  function goal(g, s, q, lo, hi, o) { if (!q) return; var U = function (v) { return Math.max(0, Math.min(1, (v - lo) / (hi - lo))); }, a = q.lo == null ? 0 : U(q.lo), b = q.hi == null ? 1 : U(q.hi); if (b - a < 0.01) b = a + 0.01; band(g, s, a, b, o, 2.2, '#5fe0ff', 'step'); tick(g, s, a, o - 3, o + 1, '#5fe0ff', 1.8); tick(g, s, b, o - 3, o + 1, '#5fe0ff', 1.8); }
  /* A STEP THAT GIVES A RANGE for ΔREF: the green band is exactly that range and all outside it is yellow, here, in the bar over the rods' keys and in the colour of the figure (ui/board_ctl.js), so that the player keeps to one band. A step that asks for one side
   * only, or none, leaves the plant's own bands */
  function ranged(q) { return !!q && fin(q.lo) && fin(q.hi) && q.hi > q.lo; }
  function draw(s, rows, si, hue) {
    if (!el || !el.isConnected) return; var B = RD.BoardGauges, C = B.colors.bar, P = G.P, dv = RD.PwrBoardDriver, I = dv && dv.dampedInstruments && dv.dampedInstruments(s) || s.instruments || {}, F = s.instruments || {}, T = (s.rps_state || {}).trip_block_status || {}, k = si ? 1 : 1.8, pw = F.power_range;
    /* ΔREF: around zero. Best and acceptable as in the panel, yellow from the plant's two alarms; they count only while the turbine runs, and without it the target means little: grey */
    var x = 25 / 1.8 * k, f = B.frame('pp_dref', s, rows, { min: -x, max: x, normLo: -x / 5, normHi: x / 5 }, si), Z = B.zones(f), v = fin(I.tavg_tref_dev) ? I.tavg_tref_dev * k : null, idle = f.al == null && f.ah == null, q = B.asked('pp_dref', s, B.fam('pp_dref', si)), d = P.dref, U = function (y) { return (y + x) / (2 * x); };
    if (ranged(q)) Z = [{ a: -x, b: q.lo, c: 'alarm' }, { a: q.lo, b: q.hi, c: 'best' }, { a: q.hi, b: x, c: 'alarm' }];   // while a step gives a range it is the green band (ranged())
    once('dref', [si, idle, f.al, f.ah, q && [q.lo, q.hi]].join(), function (g) { Z.forEach(function (z) { var a = Math.max(0, U(z.a)), b = Math.min(1, U(z.b)); band(g, d.s, a + (a > 0 ? 0.004 : 0), b, 0, d.w, idle ? GREY : C[z.c], idle ? 'none' : z.c); }); tick(g, d.s, 0.5, d.w / 2 + 1, d.w / 2 + 5, '#dfe7ec', 2); goal(g, d.s, q, -x, x, d.w / 2 + 3); });
    pointer(G.drefP, d.s, v == null || idle && Math.abs(v) > x ? null : U(v), d.in ? d.w * 0.34 : -d.w * 0.3, d.in ? -d.w * 0.85 : d.w * 0.95, d.w * 0.5, idle ? '#93a5b3' : '#fff');
    G.drefE.classList.toggle('pp-idle', idle);
    /* STARTUP RATE: -1 to +2 decades a minute. Green to 0.7, yellow to 1, red above; at power it is quiet. The figure has the same colours (src() in ui/board_cards.js) */
    var low = !(fin(pw) && pw > 5), c = P.sur, S = function (y) { return (y + 1) / 3; }, a2 = B.asked('pp_sur', s, B.fam('pp_sur', si)), sr = I.startup_rate;
    once('sur', [low, a2 && [a2.lo, a2.hi]].join(), function (g) { var y1 = S(0.7), e = S(1); band(g, c.s, 0, y1 - 0.006, 0, c.w, low ? C.best : GREY, 'best'); band(g, c.s, y1 + 0.006, e - 0.006, 0, c.w, low ? C.alarm : GREY, 'alarm'); band(g, c.s, e + 0.006, 1, 0, c.w, low ? C.trip : GREY, 'trip'); tick(g, c.s, S(0), c.w / 2 + 1, c.w / 2 + 4.5, '#dfe7ec', 1.6); goal(g, c.s, a2, -1, 2, c.w / 2 + 3); });
    pointer(G.surP, c.s, fin(sr) ? S(sr) : null, -c.w * 0.2, -c.w * 0.2 - 8, 4, low ? '#fff' : '#93a5b3');
    /* ΔT follows the power: filled from zero, no limits; the mark is full power, 60 °F (33.3 °C) */
    var t = P.dt, dt = fin(I.thot - I.tcold) ? Math.max(0, Math.min(1, (I.thot - I.tcold) / 40)) : 0; dt = Math.round(dt * 200) / 200; once('dt', dt + '', function (g) { band(g, t.s, 0, 1, 0, t.w, GREY, 'none'); band(g, t.s, 0, dt, 0, t.w, '#8fa9ba', 'fill'); tick(g, t.s, 33.3 / 40, t.w / 2 + 1, t.w / 2 + 4.5, '#dfe7ec', 1.6); });
    /* NEUTRONS: ONE LOGARITHMIC SCALE, one mark a decade, two detectors on it: the source range in counts, the intermediate range in amps, each where it reads. Where both stand the one hands over to the other. The one in use is
     * filled up to what it reads; red is a trip that is not blocked */
    var n = P.nis, K = B.K_IR / 2.6e11, L = function (y) { return Math.log(Math.max(y, 1e-15)) / Math.LN10; }, lo = -14, top = -2, N = function (y) { return Math.max(0, Math.min(1, (L(y) - lo) / (top - lo))); }, on = !!F.sr_energized, sv0 = fin(I.source_range) ? I.source_range * K : null, iv = fin(I.intermediate_range) ? I.intermediate_range : null, tS = T.sr_high || {}, tI = T.ir_high || {}, r2 = function (y) { return y == null ? null : Math.round(N(y) * 300) / 300; };
    var us = on ? r2(sv0) : null, ui = r2(iv);
    once('nis', [on, us, ui, tS.blocked, tI.blocked, tS.setpoint, tI.setpoint].join(), function (g) {
      [[-n.w / 2 - 0.8, N(K), N(1e6 * K), us, on, on && !tS.blocked && fin(tS.setpoint) ? N(tS.setpoint * K) : null], [n.w / 2 + 0.8, N(1e-11), N(1e-2), ui, !on, !tI.blocked && fin(tI.setpoint) ? N(tI.setpoint / 100 * B.K_IR) : null]].forEach(function (y) {
        band(g, n.s, y[1], y[2], y[0], n.w, y[4] ? C.ok : GREY, 'range'); if (y[3] != null && y[3] > y[1]) band(g, n.s, y[1], Math.min(y[2], y[3]), y[0], n.w, y[4] ? C.best : '#4a5d6c', 'fill'); if (y[5] != null) band(g, n.s, y[5], y[2], y[0], n.w, C.trip, 'trip'); });
      for (var i = 1; i < top - lo; i++) tick(g, n.s, i / (top - lo), -n.w - 1.4, n.w + 1.4, '#0a1017', 1.1); });
    var dn = on && !n.out; if (n.inn) pointer(G.nisP, n.s, on ? us : ui, on ? -n.w * 0.7 : n.w * 0.4, (on ? -n.w * 0.7 : n.w * 0.4) - 9, 4); else pointer(G.nisP, n.s, on ? us : ui, dn ? -n.w * 0.55 : n.w * 0.55, dn ? -n.w - 7 : n.w + 7, 4);
    [[G.srE, on], [G.irE, !on]].forEach(function (y) { y[0].classList.toggle('pp-use', y[1]); y[0].classList.toggle('pp-other', !y[1]); });
  }
  /* which rows are main ones now: the range in use, and the shutdown rods while the reactor runs without having them all out, which is not normal */
  function main(s, R) {
    var F = s.instruments || {}, g = ((s.control_state || {}).rod_groups || []).filter(function (q) { return q.id === 'shutdown_rods'; })[0], on = !!F.sr_energized, full = g && (g.max_steps || g.steps_max || 627), short = !!g && F.power_range > 1 && F.rps_scrammed !== true && g.steps < full - 1, ch = false;
    [['imro6qutiht', on], ['imro6rctcgm', !on], ['imrpnzfsfcx', short]].forEach(function (q) { if (!!R[q[0]].main !== q[1]) { R[q[0]].main = q[1]; ch = true; } if (q[0] !== 'imrpnzfsfcx') R[q[0]].off = !q[1]; });
    return ch;   // true: the readings are shown afresh. The range that is not in use reads nothing: it stands there only when a step names it
  }
  function lines(R) { if (el) el.classList.toggle('pp-short', R.imrpnzfsfcx.e.style.visibility !== 'hidden'); if (G.sLine) G.sLine.style.display = R.imrpnzfsfcx.e.style.visibility === 'hidden' ? 'none' : ''; }
  RD.BoardCluster = { design: D, on: function (small) { return D === 'd' || D !== 'list' && !small; }, build: build, draw: draw, ranged: ranged, main: main, lines: lines };
})();
