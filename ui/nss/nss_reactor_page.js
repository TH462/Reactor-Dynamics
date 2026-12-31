/* nss_reactor_page.js: a page to look at the reactor drawing. The rods here are a toy, NOT the plant; speeds are the engine's (nss_data_reactor.js): 10 in/min, drop 1.6 s, carriages 240 s for the full stroke. */
(function () {
  'use strict';
  var NSS = globalThis.RD.nss, V = NSS.reactorView, G = NSS.reactorShape, $ = function (i) { return document.getElementById(i); }, START = { A: 25.5, E: 50, D: 58, C: 12, B: 0, X: 0 };   /* NSS_CUTAWAY_SPEC 4.1, base load */
  var s, view, map, move = 0, fast = 1, learn = 0, roll = 0, last = 0, stuck = null, narrow = matchMedia('(max-width: 760px)');
  function reset() { var r = {}; G.MAP.forEach(function (q) { q.forEach(function (id) { if (id) r[id] = { height_in: START[id.charAt(0)], carriage_in: START[id.charAt(0)] }; }); }); s = { rods: r, pick: 'A', power: 1, water: { in: 257.4, mid: 264, out: 271.8 }, level_in: null, flow: 1 }; stuck = null; }
  function draw() { var ph = narrow.matches; $('pic').innerHTML = V.svg({ learn: learn, names: !ph }) + (ph ? V.drives({ learn: learn }) : ''); view = [].map.call($('pic').children, V.bind); }
  function step(dt) { var down = 0; Object.keys(s.rods).forEach(function (id) { var r = s.rods[id];
      if (s.scram) { if (id !== stuck) r.height_in = Math.max(0, r.height_in - 58 / 1.6 * dt / fast); r.carriage_in = Math.max(r.height_in, r.carriage_in - 58 / 240 * dt); }
      else if (move && id.charAt(0) === s.pick && id !== stuck) r.height_in = r.carriage_in = Math.max(0, Math.min(58, r.height_in + move * dt / 6));
      r.stuck = id === stuck; down += r.height_in; }); if (s.scram) s.power = Math.max(0.03, s.power - dt / fast * 0.6); }
  function show() { view.forEach(function (v) { v.set(s); }); map.set(s); G.ORDER.forEach(function (g) { var ids = Object.keys(s.rods).filter(function (id) { return id.charAt(0) === g; }), m = ids.reduce(function (a, id) { return a + s.rods[id].height_in; }, 0) / ids.length, b = $('k' + g); b.setAttribute('aria-pressed', g === s.pick); b.lastChild.textContent = m.toFixed(1); }); }
  narrow.onchange = function () { draw(); show(); }; reset(); draw(); $('map').innerHTML = V.map(); map = V.bindMap($('map').firstChild);
  $('keys').innerHTML = G.ORDER.map(function (g) { return '<button id="k' + g + '"><b>' + g + '</b><span></span></button>'; }).join('');
  G.ORDER.forEach(function (g) { $('k' + g).onclick = function () { s.pick = g; show(); }; });
  [['in', -1], ['out', 1]].forEach(function (q) { var b = $(q[0]); b.onpointerdown = function (e) { b.setPointerCapture(e.pointerId); move = q[1]; }; b.onpointerup = b.onpointercancel = b.onblur = function () { move = 0; }; b.onkeydown = function (e) { if (e.key === ' ' || e.key === 'Enter') move = q[1]; }; b.onkeyup = function () { move = 0; }; });
  $('scram').onclick = function () { s.scram = 1; }; $('again').onclick = function () { reset(); show(); }; $('stick').onclick = function () { stuck = stuck ? null : 'E1'; }; $('fast').onclick = function () { fast = fast === 1 ? 10 : 1; this.setAttribute('aria-pressed', fast > 1); };
  $('words').onclick = function () { learn = 1 - learn; this.textContent = learn ? 'Industry names' : 'Learning names'; draw(); show(); };
  NSS.reactorPage = { state: function () { return s; }, step: step, show: show };
  requestAnimationFrame(function f(t) { var dt = Math.min(0.1, (t - (last || t)) / 1000); last = t; step(dt * fast); show(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { roll += dt * 14 * s.flow; view[0].roll(roll); } requestAnimationFrame(f); });
})();
