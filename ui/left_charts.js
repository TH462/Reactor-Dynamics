/* RD.LeftCharts: on the new desktop board the diagram stands against the control panel, and a second panel of strip charts fills the free width at its left (owner, 2026-12-27: "One thing I don't like is that on wider
 * screens the controls are far away from the diagram. What if we anchor the diagram to the right edge and when there is enough space to its left we can have a new panel of strip charts appear.").
 *
 * This file has the place, the elements and what the player chose. The charts are the strip chart's own code, store and time axis: ui/app.js drawLeftChart().
 * place() is called by the board's layout() alone, which runs when the window, a bar or a panel changes: nothing that happens in the plant shows or hides the panel, and it lies in the free width, so the diagram's size never depends on it. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, KEY = 'RD_LEFT_CHARTS';
  var EDGE = 8, GAP = 10;             // px: between the diagram and the border at the controls; between the charts and the diagram
  var ON = 290, OFF = 262;            // px of free width: the panel comes, and goes. The two differ so that a bar held at the limit does not make it flicker
  var st = { closed: false, series: null, side: {} }, el = null, shown = false, room = false, free = 0;
  try { var o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; st.closed = o.closed === true; if (o.series && typeof o.series === 'object' && Object.keys(o.series).length) { st.series = o.series; st.side = o.side || {}; } } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function button(host, c, x, name, hint, f) { var b = host.appendChild(mk('button', c, x)); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('data-scanner-hint', hint); b.addEventListener('click', function (e) { e.stopPropagation(); f(); }); return b; }
  function build() {
    if (el) return el;
    var p = mk('div', 'lc-panel'), plot, svg; p.id = 'leftCharts'; p.hidden = true; p.setAttribute('role', 'region'); p.setAttribute('aria-label', 'More charts');
    p.setAttribute('data-scanner-hint', 'More charts. More readings over the same time as the chart below. A yellow line is where an alarm comes, a red line where a trip or a very serious alarm comes.');
    el = { panel: p };
    el.close = button(document.createDocumentFragment(), 'btn ghost cp-close lc-close', 'Close these charts \u2715', 'Close these charts', 'Close these charts. A button under the diagram brings them back. The diagram keeps its size and its place.', function () { shut(true); });
    plot = el.plot = p.appendChild(mk('div', 'lc-plot')); svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 400 120'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'chart-canvas');
    el.chartCanvas = plot.appendChild(svg); el.chartFloats = plot.appendChild(mk('div', 'chart-floats')); el.ctlTip = plot.appendChild(mk('div', 'ctl-tip mono')); el.ctlTip.hidden = true; el.chartXAxis = p.appendChild(mk('div', 'chart-xaxis mono')); el.chartLegend = mk('div');
    el.gear = button(p, 'btn ghost ch-gear', '\u2699', 'Settings of these charts', 'Choose which readings these charts show, or close them.', function () { if (api.settings) api.settings(); });   // in the corner beside the times: it takes no height from the lanes
    ['pointerdown', 'click', 'dblclick'].forEach(function (v) { p.addEventListener(v, function (e) { if (!e.target.closest('.lc-plot')) e.stopPropagation(); }); });
    el.key = button(document.createDocumentFragment(), 'btn cp-key', null, 'Open more charts', 'More charts. Opens the charts at the left of the diagram.', function () { shut(false); }); el.key.id = 'cpKey-left'; el.key.appendChild(mk('b', '', 'More charts')); el.key.hidden = true;
    return el;
  }
  function apply() {
    var app = document.querySelector('.app'), keys = document.querySelector('.cp-keys'), on = room && !st.closed, back = room && st.closed;
    if (keys && el.key.parentNode !== keys) keys.insertBefore(el.key, keys.firstChild);
    el.key.hidden = !back; if (app) app.classList.toggle('lc-shut', back); el.panel.hidden = !on;
    if (on !== shown) { shown = on; if (on && api.redraw) api.redraw(); }
  }
  function shut(x) { st.closed = x; save(); apply(); var f = x ? el.key : el.gear; if (f.getClientRects().length) f.focus({ preventScroll: true }); }
  /* the time warp frame goes round the diagram and its gauges alone, not round these charts (owner, 2026-12-27): its left side stands in the gap between the two. warp_frame.css has the other three */
  function frame(v) { var f = document.getElementById('warpFrame'); if (f && f.style.left !== v) { f.style.left = v; f.classList.toggle('wf-in', parseFloat(v) >= 0); } if (api.framed) api.framed(); }
  /* wrap: the diagram's area; spare: its width less the drawing's. Gives the place of the drawing's left edge, or null where this board and window keep the old, centred one */
  function place(wrap, spare) {
    var app = wrap.closest('.app'), yes = !!app && app.classList.contains('pp-on') && window.innerWidth > 760 && !(RD.BoardPhone && RD.BoardPhone.active()) && !(RD.PhoneView && RD.PhoneView.active());
    if (!yes) { room = false; frame(''); if (el) apply(); return null; }
    build(); if (el.panel.parentNode !== wrap) { wrap.appendChild(el.panel); document.getElementById('coShut').appendChild(el.close); }   // its Close is in the chart settings; an older board gets neither
    var x = Math.max(0, spare - Math.min(EDGE, spare / 2)), w = Math.floor(x - GAP); free = spare; room = spare >= (room ? OFF : ON);
    if (room && el.w !== w) { el.w = w; el.panel.style.width = w + 'px'; if (shown && api.redraw) api.redraw(); }
    apply(); frame(Math.max(-5, Math.round(x) - 8) + 'px'); return x;
  }
  var api = RD.LeftCharts = { place: place, el: build, shown: function () { return shown; }, state: function () { return { shown: shown, room: room, free: free, closed: st.closed }; }, choice: function () { return st.series ? { series: st.series, side: st.side } : null; },
    choose: function (series, side) { var any = Object.keys(series).some(function (k) { return series[k]; }); st.series = any ? series : null; st.side = any ? side : {}; save(); }, limit: { on: ON, off: OFF } };
})();
