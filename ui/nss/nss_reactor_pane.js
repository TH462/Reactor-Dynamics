/* nss_reactor_pane.js: the reactor cut open, beside the console, on the same plant. NSS_CUTAWAY_SPEC 4.1. The drawing is nss_reactor_draw.js; here
 * only the pane it stands in. It asks the plant one thing, cut(): { rods: { A1: { height_in, carriage_in, stuck } }, pick: group, power: 0..1, water: { in, mid, out } C,
 * level_in or null, flow: share of full, scram, boils }: the truth, not the gauges. A plant without cut() has no pane, and the button hides. */
(function () {
  'use strict';
  var NSS = globalThis.RD.nss, V = NSS.reactorView, G = NSS.reactorShape, doc = document, btn = doc.getElementById('rx'), pane = doc.getElementById('rxpane'), narrow = matchMedia('(max-width: 760px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  var views = [], map = null, big = false, roll = 0, last = 0, key = '', plant = null;
  function el(q) { return pane.querySelector(q); }
  function learn() { return NSS.page.S.learn ? 1 : 0; }
  function draw() {
    var L = learn(), named = big && !narrow.matches; key = L + '|' + named + '|' + narrow.matches; pane.classList.toggle('big', named);
    pane.innerHTML = '<div class="hd"><h2>' + (L ? 'Inside the reactor' : 'REACTOR, CUT OPEN') + '</h2>' + (narrow.matches ? '' : '<button data-rx="big" aria-pressed="' + named + '">' + (named ? 'Smaller' : 'Larger') + '</button>') + (document.body.classList.contains('rxalone') ? '<button data-rx="words">' + (L ? 'Industry words' : 'Learning words') + '</button><button data-rx="board">Show the console</button>' : '<button data-rx="shut">Close</button>') + '</div><div class="rxpic">' + V.svg({ learn: L, names: named }) + '</div><div class="side"><p>' + (L ? 'The 21 rods from above' : 'RODS FROM ABOVE') + '</p>' + V.map() + '<table><caption>' + (L ? 'Inches pulled out' : 'INCHES OUT') + '</caption>' + G.ORDER.map(function (g) { return '<tr data-g="' + g + '"><th scope="row">' + g + '</th><td></td></tr>'; }).join('') + '</table><p class="say"></p></div>';
    views = [].map.call(pane.querySelectorAll('.nss-rx'), V.bind); map = V.bindMap(el('.nss-map'));
  }
  function show() {
    var s = plant.cut(), L = learn(), t; if (key !== L + '|' + (big && !narrow.matches) + '|' + narrow.matches) draw();
    views.forEach(function (v) { v.set(s); }); map.set(s);
    G.ORDER.forEach(function (g) { var h = Object.keys(s.rods).filter(function (i) { return i.charAt(0) === g; }).map(function (i) { return s.rods[i].height_in; }), lo = Math.min.apply(null, h), hi = Math.max.apply(null, h), r = el('tr[data-g="' + g + '"]'), w = hi - lo > 0.5 ? lo.toFixed(1) + ' to ' + hi.toFixed(1) : ((lo + hi) / 2).toFixed(1); if (r.lastChild.textContent !== w) r.lastChild.textContent = w; r.classList.toggle('lit', g === s.pick); });
    t = [s.scram && (L ? 'Scrammed. The rods are in; their carriages follow in 4 minutes.' : 'SCRAMMED. CARRIAGES RUN IN, 4 MIN.'), s.boils && (L ? 'Water boils in the core.' : 'BOILING IN CORE.'),
      s.level_in != null && (L ? 'The reactor is not full of water: part of it is steam. The drawing shows the water as if it had settled; in truth the two are mixed.' : 'VESSEL NOT FULL. LEVEL DRAWN AS IF SETTLED.')].filter(Boolean).join(' '); if (el('.say').textContent !== t) el('.say').textContent = t;
    return s;
  }
  function frame(now) { if (pane.hidden) return; var dt = Math.min(0.1, (now - (last || now)) / 1000), s; last = now; s = show(); if (!still.matches) { roll += dt * 14 * Math.abs(s.flow); if (views[0]) views[0].roll(s.flow < 0 ? -roll : roll); } if (still.matches) setTimeout(function () { requestAnimationFrame(frame); }, 1000); else requestAnimationFrame(frame); }
  function open(on) { if (on === !pane.hidden) return; pane.hidden = !on; document.body.classList.toggle('rxopen', on); dispatchEvent(new Event('resize')); btn.setAttribute('aria-pressed', on); if (on) { last = 0; draw(); show(); requestAnimationFrame(frame); } }
  /* the drawing alone in a second window */
  function alone(on) { if (on) big = true; open(true); document.body.classList.toggle('rxalone', on); if (!on) big = false; draw(); show(); dispatchEvent(new Event('resize')); }
  btn.onclick = function () { open(pane.hidden); };
  pane.onclick = function (e) { var b = e.target.closest('[data-rx]'); if (!b) return; if (b.dataset.rx === 'words') { NSS.page.S.learn = learn() ? 0 : 1; NSS.page.speak(); draw(); show(); return el('[data-rx=words]').focus(); } if (b.dataset.rx === 'board') return alone(false); if (b.dataset.rx === 'shut') { open(false); btn.focus(); } else { big = !big; draw(); show(); el('[data-rx=big]').focus(); } };
  NSS.reactorPane = { connect: function (p) { plant = p; btn.hidden = !p.cut; if (!p.cut) open(false); }, open: open, alone: alone };
})();
