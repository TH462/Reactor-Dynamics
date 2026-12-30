/* RD.BoardWires: on the new board a lit line joins the mode key in use to the number box it makes count (owner, 2026-12-28, of the phone's pressurizer sheet: "Connect the manual with the % box and auto with psi"; "I like that convention of
 * connecting the button to the field."). Green from AUTO, yellow from MANUAL; the box is framed in the same colour; a box nothing reads now is gray. Desktop panel and phone page. The state is the lit key's own (buttonActive), so the lines
 * follow a change the plant makes by itself. A mode without a number box (OFF, CLOSE, feed on AUTO, the dump on AUTO while it holds the coolant's temperature) has no line.
 * NO LINE CROSSES A WORD (owner, 2026-12-29: "some of the lines on the cards ... intersect words. for example the ATMOS DUMP"): the words of the card are in the way like its keys, and with no clear way there is no line; the colours of key and box still tell. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg', PSI = 'imrsg8b7b9o'; if (RD.BoardChoice && RD.BoardChoice.classic) return;
  /* group -> [key, box, 'g' AUTO or 'y' MANUAL, a condition of its own] */
  var byPressure = function (s) { return (s.control_state || {}).steam_dump_mode === 'pressure'; };
  var G = {
    pzr: [['imro8zestdm', PSI, 'g'], ['imro969lnex', PSI, 'g'], ['imro900yzeq', 'imro929i738', 'y'], ['imro96ei9hd', 'imro96mj15p', 'y']],
    feed: [['imrsgjuh7l0', 'imro8xhy2me', 'y']],
    dump: [['imrppqg6mcc', 'ims31tq7mgc', 'g', byPressure], ['imrppquqg16', 'ims31tq7mgc', 'y']],
    adv: [['bdAdvAuto', 'bdAdvSp', 'g'], ['bdAdvMan', 'bdAdvSp', 'y']]
  };
  var on = {}, of = null;   // group -> what is drawn; the board it was drawn on
  function state(k, s) { var d = RD.PwrBoardDriver; return G[k].map(function (w) { return !!d.buttonActive({ id: w[0] }, s) && (!w[3] || w[3](s)); }); }
  function root(a, b) { var e = a.parentNode; while (e && !e.contains(b)) e = e.parentNode; return e; }
  function rect(e, o) { var b = e.getBoundingClientRect(); return { l: b.left - o.left, t: b.top - o.top, r: b.right - o.left, b: b.bottom - o.top, w: b.width }; }
  /* from a key to its box. Under or over each other: straight, near the left end of what they share. The box right of the key and nothing between: out of the key's edge and into the box's side. Otherwise up or down a lane left of the
   * key, through the gap at the box, and in; the lane in the panel's margin where a control stands in the near one */
  /* what scrolls with the card: the tab bar and the header lie over lines scrolled out of sight and are in nobody's way */
  function page(e) { for (var p = e; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return e; }
  function words(r, o) {
    var w = document.createTreeWalker(r, 4), n, a = [], g = document.createRange();   // 4: text
    while ((n = w.nextNode())) { if (!n.data.trim() || n.parentNode.closest('.bd-btn, .bd-num-frame, svg') || !n.parentNode.offsetWidth) continue; g.selectNodeContents(n); [].forEach.call(g.getClientRects(), function (c) { var h = (c.height - parseFloat(getComputedStyle(n.parentNode).fontSize) * 0.74) / 2; if (c.width) a.push({ l: c.left - o.left, r: c.right - o.left, t: c.top - o.top + h, b: c.bottom - o.top - h }); }); }
    return a;
  }
  /* the corners of a path of M, H, V and v, and whether a piece of it lies on a word */
  function clear(d, txt, gap) {
    var x = 0, y = 0, ok = true; (d.match(/[MHVv][^MHVv]*/g) || []).forEach(function (s) { var c = s.charAt(0), v = s.slice(1).trim().split(/[ ,]+/).map(Number), X = x, Y = y; if (c === 'M') { x = v[0]; y = v[1]; return; } if (c === 'H') x = v[0]; else y = c === 'V' ? v[0] : y + v[0];
      if (txt.some(function (q) { return q.l - gap < Math.max(x, X) && q.r + gap > Math.min(x, X) && q.t - gap < Math.max(y, Y) && q.b + gap > Math.min(y, Y); })) ok = false; });
    return ok;
  }
  function way(k, b, all, txt) {
    var keys = all.filter(function (c) { return !(c.l === k.l && c.t === k.t) && !(c.l === b.l && c.t === b.t); });
    for (var i = 0, at = [2, 1.5, 3, 1.2, 6]; i < 15; i++) { var d = lane(k, b, all, at[i % 5]); if (i % 5 && !clear(d, keys, 1.3)) continue; if (clear(d, txt, [3.5, 2.5, 1.5][i / 5 | 0])) return i < 10 ? d : d + 'v0'; }   // from the line's middle; it is 2 px thick, 3 on the phone; in the 3 px a small window leaves between key and word it is 1 px (the mark v0)
    return '';
  }
  function lane(k, b, all, cut) {
    var up = b.t < k.t, y0 = up ? k.t : k.b, y1 = up ? b.b : b.t, x = Math.max(k.l, b.l), n = Math.min(k.r, b.r) - x, gap = Math.abs(y1 - y0), mid = (b.t + b.b) / 2;
    var free = function (l, t, r, q) { return !all.some(function (c) { return c.r > l && c.l < r && c.b > t + 0.5 && c.t < q - 0.5; }); }, lo = Math.min(y0, y1), hi = Math.max(y0, y1);
    if (n >= 6 && free(x, lo, x + n, hi)) { x += Math.min(6, n / 2); return 'M' + x + ' ' + y0 + 'V' + y1; }
    if (up && k.r < b.l && gap < 6 && k.w > 75) { x = (k.l + k.r) / 2; if (free(x, mid, b.l, mid)) return 'M' + x + ' ' + y0 + 'V' + mid + 'H' + b.l; }
    var near = all.reduce(function (g, c) { var d = up ? c.t - b.b : b.t - c.b; return d > -0.5 && d < g ? d : g; }, 12), g = y1 + (up ? 1 : -1) * near / cut, X = k.l - (k.l < 16 ? k.l / 2 : 4), end = b.l + 6, m = (k.t + k.b) / 2;
    if (free(X - 2, Math.min(g, m), X + 2, Math.max(g, m))) return 'M' + k.l + ' ' + m + 'H' + X + 'V' + g + 'H' + end + 'V' + y1;
    x = (k.l + k.r) / 2; return 'M' + x + ' ' + y0 + 'v' + (up ? -5 : 5) + 'H1V' + g + 'H' + end + 'V' + y1;
  }
  function draw(q) {
    var o = q.svg.getBoundingClientRect(), off = '', lit = ''; if (!o.width) return; q.svg.setAttribute('viewBox', '0 0 ' + o.width + ' ' + o.height);
    var all = [].map.call(q.root.querySelectorAll('.bd-btn, .bd-num-frame'), function (e) { return rect(e, o); }).filter(function (r) { return r.w; }), txt = words(page(q.root), o);
    q.w.forEach(function (w, i) { var k = q.t[w[0]].querySelector('.bd-btn') || q.t[w[0]], f = q.t[w[1]].querySelector('.bd-num-frame'); if (!f || !k.offsetWidth || !f.offsetWidth) return; var p = way(rect(k, o), rect(f, o), all, txt); if (!p) return; if (q.on[i]) lit += '<path class="bw-' + w[2] + '" data-k="' + w[0] + '"' + (/v0$/.test(p) ? ' style="stroke-width:1"' : '') + ' d="' + p + '"/>'; else off += '<path data-k="' + w[0] + '" d="' + p + '"/>'; });
    q.svg.innerHTML = off + lit;
  }
  function mount(k, tile) {
    var q = { w: G[k], t: {}, on: [] }, first; q.w.forEach(function (w) { q.t[w[0]] = tile(w[0]); q.t[w[1]] = tile(w[1]); }); if (Object.keys(q.t).some(function (i) { return !q.t[i]; })) return null;
    first = q.t[q.w[0][0]]; q.root = q.w.reduce(function (r, w) { return [w[0], w[1]].reduce(function (r, i) { return r.contains(q.t[i]) ? r : root(r, q.t[i]); }, r); }, first.parentNode); if (!q.root) return null;
    var v = q.svg = document.createElementNS(NS, 'svg'); v.setAttribute('class', 'bw-lines'); v.setAttribute('aria-hidden', 'true'); q.root.classList.add('bw-root'); q.root.appendChild(v);
    q.par = Object.keys(q.t).map(function (i) { return q.t[i].parentNode; });
    if (window.ResizeObserver) { var due = false; q.ro = new ResizeObserver(function () { if (due) return; due = true; requestAnimationFrame(function () { due = false; if (q.svg.isConnected) draw(q); }); }); q.ro.observe(q.root); [].forEach.call(q.root.children, function (e) { if (e !== v) q.ro.observe(e); }); }
    return q;
  }
  function drop(k) { var q = on[k]; if (!q) return; if (q.ro) q.ro.disconnect(); q.svg.remove(); delete on[k]; }
  function tick(s, el, tile) {
    if (!s.control_state || s.control_state.heater_auto === undefined) return; if (of !== el) { Object.keys(on).forEach(drop); of = el; }
    Object.keys(G).forEach(function (k) {
      var q = on[k]; if (q && !Object.keys(q.t).every(function (i, n) { return q.t[i].parentNode === q.par[n]; })) { drop(k); q = null; }   // the phone's Emergency tab borrows keys and boxes
      if (!q) { q = on[k] = mount(k, tile); if (!q) return; }
      var now = state(k, s), key = now.join(); if (q.key === key) return; q.key = key; q.on = now;
      var c = {}; q.w.forEach(function (w, i) { c[w[1]] = c[w[1]] || (now[i] ? w[2] : ''); });
      Object.keys(c).forEach(function (i) { var l = q.t[i].classList; l.toggle('bw-g', c[i] === 'g'); l.toggle('bw-y', c[i] === 'y'); l.toggle('bw-off', !c[i] && k !== 'feed'); });   // the feed box tells by its own colours who has it, and that no feed comes (numberAuto, numberWarn)
      draw(q);
    });
  }
  RD.BoardWires = { tick: tick, GROUPS: G };
})();
