/* warp_frame.js: the time warp frame (owner, 2026-12-22: "What if we made the white frame change depending on the speed
 * of the time warp like it could be dashed and the dashes could get bigger and move faster the faster the time warp is
 * going"; then "could you make them gray so that they don't distract quite as much?").
 *
 * Four strips of dashes round the plant diagram, clockwise. CSS moves them (transform only), so nothing runs per frame here;
 * on a slow machine they stand still (warp_frame.css).
 *   RD.WarpFrame.set(rate)   above 1: draw that speed. 1: slow, shorten and go, over EASE_MS. 0: off at once (paused, rewound).
 *   From one speed to the next the old dashes fade out while the new ones fade in, both moving, over MIX_MS (owner, 2026-12-27: "Can we add smooth transitions between the
 *   warp speeds when changing?"). Opacity alone, on strips that are layers already: nothing is painted again and nothing runs afterwards.
 * It only draws. The clock has already changed when this is called; the shell and the arcade page both call it. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  /* speed -> [thickness, dash, period (px), seconds a period]: the owner-approved values; a third thinner at the owner's request (2026-12-22) */
  var LEVELS = { 5: [2, 14, 36, 1.8], 10: [2, 18, 42, 1.3], 25: [2.5, 26, 52, 1.15], 60: [3, 36, 64, 1.0], 600: [4, 72, 112, 0.86], 3600: [5, 130, 180, 0.69] };
  var REST = [2, 8, 36, 3];          // the last thing drawn on the way out, slower and shorter than 5x
  var STEPS = [5, 10, 25, 60, 600, 3600], EASE_MS = 1000, FADE_MS = 250, MIX_MS = 500;
  var el = null, now = 0, easing = false, timers = [], mix = [], drawn = null;   // mix: the timers of a change under way; drawn: the values it ends on
  function host() {
    if (el) return el;
    el = document.getElementById('warpFrame');
    if (!el) {
      el = document.createElement('div'); el.id = 'warpFrame'; el.className = 'warp-frame'; el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<i class="wf-t"></i><i class="wf-r"></i><i class="wf-b"></i><i class="wf-l"></i>';
      var dg = document.getElementById('dg') || document.body;   // the arcade page's diagram; the control room has the element in its page
      dg.insertBefore(el, dg.firstChild);
    }
    return el;
  }
  function step(rate) {              // the drawn step at or below this speed
    var s = STEPS[0];
    STEPS.forEach(function (v) { if (v <= rate && (v !== 25 || !(RD.BoardChoice && RD.BoardChoice.classic))) s = v; });   // the older board has no 25x
    return s;
  }
  function write(strips, L) {
    strips.forEach(function (i) {
      ['--wf-w', '--wf-d', '--wf-p'].forEach(function (k, n) { i.style.setProperty(k, L[n] + 'px'); });
      i.style.setProperty('--wf-s', L[3] + 's');
    });
  }
  function strips(old) { return [].filter.call(el.children, function (i) { return i.classList.contains('wf-old') === !!old; }); }
  function clear() { strips(true).forEach(function (i) { el.removeChild(i); }); }
  /* draw L in place of what is drawn, over `ms` */
  function put(L, ms) {
    mix.forEach(clearTimeout); mix = [];
    var was = strips(), still = el.classList.contains('wf-still'), q = drawn; drawn = L;
    if (!q || !ms || !was[0].animate || (g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches)) { clear(); write(was, L); return; }
    if (still) {   // painted with the panel behind it: three drawings between the two, no layer
      [1, 2, 3, 4].forEach(function (n) { mix.push(setTimeout(function () { write(was, L.map(function (v, k) { return q[k] + (v - q[k]) * n / 4; })); }, ms * (n - 1) / 4)); });
      return;
    }
    clear();   // a third speed inside half a second: the first is gone
    var first = el.firstChild, fresh = was.map(function (i) { var c = i.cloneNode(false); el.insertBefore(c, first); return c; });
    write(fresh, L);
    fresh.forEach(function (i) { i.animate([{ opacity: 0 }, { opacity: 1 }], ms); });
    was.forEach(function (i) { i.classList.add('wf-old'); i.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }); });
    mix.push(setTimeout(clear, ms));
  }
  function stop() { timers.concat(mix).forEach(clearTimeout); timers = []; mix = []; easing = false; el.classList.remove('wf-out'); }
  function off() { stop(); clear(); drawn = null; now = 0; el.hidden = true; }
  function ease() {
    var down = STEPS.filter(function (v) { return v < now; }).reverse().map(function (v) { return LEVELS[v]; });
    down.push(REST);
    easing = true;
    down.forEach(function (L, i) { timers.push(setTimeout(function () { put(L, Math.min(MIX_MS, EASE_MS / down.length)); }, i * EASE_MS / down.length)); });
    timers.push(setTimeout(function () { el.classList.add('wf-out'); }, EASE_MS - FADE_MS));
    timers.push(setTimeout(off, EASE_MS));
  }
  RD.WarpFrame = {
    LEVELS: LEVELS,
    set: function (rate) {
      host();
      el.classList.toggle('wf-still', !!(g.StdPipe && g.StdPipe.flowMode && g.StdPipe.flowMode() === 'paint'));   // a slow machine: warp_frame.css
      if (!(rate > 0)) { if (now) off(); return; }
      if (rate <= 1) { if (now && !easing) ease(); return; }
      var s = step(rate);
      if (s === now && !easing) return;
      stop(); now = s; put(LEVELS[s], MIX_MS); el.hidden = false;
    }
  };
})(window);
