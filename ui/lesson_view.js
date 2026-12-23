/* lesson_view.js: RD.LessonView draws a running lesson (ui/lesson_runner.js holds the rules, scenarios/lesson_*.js the words).
 *   THE LINE    in the Scanner's place under the diagram, with one key at its right end.
 *   THE PARTS   real buttons laid over the diagram in board pixels, so Tab, Enter and a screen reader reach them.
 *   THE LIST    "What you have found", on the Instructor tab.
 * Dimming is the board's own setScope (pwr_board.js), asked for by app.js renderScope. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  var L = null, H = null, def = null, layer = null, drawn = {}, tick = 0, lastSnap = null, raisedAt = 0, finished = false, pointer = true, raised = false, keyAt = -1e9;
  var GUARD_MS = 500;                             // one press of the key is one answer
  var KEY = { go: 'Go on', show: 'Show me' }, SCRAM_ITEM = 'imrqr8ecji6';
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* a number and its unit stay on one row */
  function nb(t) { return t.replace(/(\d) (°F|%|MW|minutes)/g, '$1\u00a0$2'); }
  function stage() { return document.querySelector('.pwr-board-stage'); }
  function armed() { var t = document.querySelector('[data-item="' + SCRAM_ITEM + '"]'); return !!t && /PRESS AGAIN/.test(t.textContent); }
  /* how the player is working, whatever they last pressed: only a keyboard player has the focus moved for them */
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab' || e.key === 'Enter') pointer = false; }, true);
  document.addEventListener('pointerdown', function () { pointer = true; }, true);
  function ours(el) { return !!(el && el.closest && el.closest('.lsn-layer, #lessonKey, .lsn-pane')); }

  function feed(s) {
    var sv = H.service();
    if (s) lastSnap = s;
    if (!lastSnap) return;
    L.feed(lastSnap, performance.now(), { running: !!sv.running, armed: armed(), warpOk: H.warpOk() });
    L.take().forEach(function (c) { H.cmd(c); });
    var want = L.speed(), now = performance.now();
    /* the plant can drop the clock by itself on an alarm; put it back, but never fight it broadcast by broadcast */
    if (want != null && sv.running && sv.timeAcceleration !== want && (want < sv.timeAcceleration || now - raisedAt > 3000)) {
      if (want > 1) raisedAt = now;
      raised = want > 1;
      H.cmd({ action: 'set_speed', value: want });
    }
    if (L.over && !finished) { finished = true; H.done(); }
  }
  function box(cls, r, pad) {
    return 'class="' + cls + '" style="left:' + (r[0] - pad) + 'px;top:' + (r[1] - pad) + 'px;width:' + (r[2] + 2 * pad) + 'px;height:' + (r[3] + 2 * pad) + 'px"';
  }
  function draw() {
    if (!L || L.line == null) return;
    var v = L.view(), a = document.activeElement, free = !drawn.placed || !a || a === document.body || ours(a), built = false, st = stage(), line = $('lessonLine'), key = $('lessonKey'), k = v.keys[0] || '';
    fitBar();
    var same = line.textContent === v.line;
    if (!same) { line.textContent = v.line; line.title = v.line; }
    if (drawn.key !== k) { built = true; drawn.key = k; keyAt = performance.now(); key.hidden = !k; key.textContent = KEY[k] || ''; key.setAttribute('data-lsn-key', k); }
    if (drawn.flash !== v.flash) {
      drawn.flash = v.flash;
      [line, key].forEach(function (el) { el.classList.remove('lsn-flash'); });
      /* the same answer twice still shows that the click was heard: the line blinks, and Go on with it when that is what is left */
      if (same) (k === 'go' ? [line, key] : [line]).forEach(function (el) { void el.offsetWidth; el.classList.add('lsn-flash'); });
    }
    if (st && (!layer || layer.parentNode !== st)) { layer = document.createElement('div'); layer.className = 'lsn-layer'; st.appendChild(layer); drawn.hits = null; }
    var ids = v.stepId + '|' + v.targets.map(function (t) { return t.id; }).join() + '|' + v.outline.length;
    if (layer && drawn.hits !== ids) {
      drawn.hits = ids; built = true; a = null;
      layer.innerHTML = v.outline.map(function (o) { return '<i ' + box('lsn-out', o.rect, 0) + '></i>'; }).join('') +
        v.targets.map(function (t) { return '<button type="button" data-lsn-hit="' + t.id + '" ' + box('lsn-hit', t.rect, 0) + '></button>'; }).join('');
    }
    if (layer) {
      v.targets.forEach(function (t, i) { var b = layer.querySelectorAll('.lsn-hit')[i]; if (b.getAttribute('aria-label') !== t.label) b.setAttribute('aria-label', t.label); });
      layer.classList.toggle('lsn-nudge', !!v.nudge);
    }
    drawPane(v);
    /* Focus goes to the first part of a new question, or to the key when that is all there is. It stays put while it still stands
     * on something of the lesson's, and it is never taken from the rest of the page. */
    if (built && free && !pointer && !(drawn.placed && a && a !== document.body && a.offsetParent)) {
      var next = (layer && layer.querySelector('.lsn-hit')) || (key.hidden ? document.querySelector('.lsn-end') : key);
      if (next) next.focus({ preventScroll: true });
    }
    drawn.placed = true;                          // the menu gives its own button the focus back; the lesson's first part comes after that
  }
  function drawPane(v) {
    var cur = $('instrCurrent');
    var html = '<div class="lsn-pane"><div class="lsn-kicker">Lesson ' + def.number + ' · Step ' + v.step + ' of ' + v.steps + '</div>' +
      '<div class="lsn-title">' + esc(def.title) + '</div><div class="lsn-q">' + esc(def.question) + '</div>' +
      '<div class="lsn-h">What you have found</div><ul class="lsn-list">' + v.list.map(function (t) { return '<li>' + esc(nb(t)) + '</li>'; }).join('') +
      (v.now ? '<li class="lsn-now"><b>Now:</b> ' + esc(v.now) + '</li>' : '') + '</ul><div class="lsn-end" tabindex="-1">' +
      (v.over ? '<button type="button" class="btn" id="lsnAgain" data-lsn="again">Run it again</button><button type="button" class="btn" data-lsn="leave">Stay on this plant</button>'
        : '<button type="button" class="btn" data-lsn="leave">Leave lesson</button>') + '</div>' +
      (v.reason ? '<div class="lsn-why"><b>Why that control did not work:</b> ' + esc(v.reason) + '</div>' : '') + '</div>';
    if (drawn.pane === html && cur.querySelector('.lsn-pane')) return;
    var grew = drawn.n !== v.list.length, why = v.reason && drawn.why !== v.reason;
    drawn.pane = html; drawn.n = v.list.length; drawn.why = v.reason;
    cur.classList.remove('instr-standby'); cur.removeAttribute('data-idle-key');
    cur.innerHTML = html;
    var end = cur.querySelector(why ? '.lsn-why' : '.lsn-end');
    if ((grew || why) && end && end.offsetParent) end.scrollIntoView({ block: 'end' });
  }
  /* THE BAR'S ROOM IS SETTLED ONCE, for the whole lesson: one row where the widest line and its key fit in this font at this width,
   * else two rows from the first step to the last. A line that wrapped only when it had to would move the page under the player. */
  function fitBar() {
    var bar = $('scannerPanel'), w = bar.clientWidth;
    if (!w || drawn.barW === w) return;
    drawn.barW = w;
    var c = document.createElement('div'), need = 0;
    function wide(cls, text) { c.className = cls; c.textContent = text; return c.getBoundingClientRect().width; }
    c.setAttribute('style', 'position:absolute!important;visibility:hidden!important;display:block!important;white-space:nowrap!important;width:auto!important;margin:0!important');
    bar.appendChild(c);
    var tag = wide('lsn-tag', 'LESSON ' + def.number), key = Math.max(wide('btn lsn-key', KEY.go), wide('btn lsn-key', KEY.show));
    (function all(o) { Object.keys(o).forEach(function (k) {
      if (typeof o[k] === 'string') need = Math.max(need, wide('lsn-line', o[k].replace(/\{\w+\}/g, '555')));
      else if (o[k] && typeof o[k] === 'object') all(o[k]); }); })(def.steps.map(function (st) { return [st.ask, st.yes, st.any, st.hint, st.mid, st.lapsed, st.waiting, st.no, st.anyItem]; }).concat(def.aside));
    bar.removeChild(c);
    bar.classList.toggle('lsn-tall', tag + need + key + 30 > w);      // 30: the bar's padding and its gaps
  }
  function act(fn) { fn(); feed(null); redraw(); }
  function redraw() { draw(); var B = H.board(); if (B && B.setScope) B.setScope(V.scope()); }

  /* A HELD KEY IS ONE PRESS. The key's next label stands in the same place, and one of them presses SCRAM. */
  function onKeydown(e) { if (e.repeat && e.key === 'Enter' && ours(e.target)) e.preventDefault(); }
  function onClick(e) {
    if (!L || !e.target.closest) return;
    var t = e.target, h = t.closest('[data-lsn-hit]'), k = t.closest('#lessonKey'), p = t.closest('[data-lsn]');
    if (h) { act(function () { L.point(h.getAttribute('data-lsn-hit')); }); keyAt = -1e9; return; }   // a press on the diagram is no half of a double click on the key: a quick "Go on" after it counts
    if (k) {
      var what = k.getAttribute('data-lsn-key'), now = performance.now();
      if (e.detail > 1 || now - keyAt < GUARD_MS) return;       // the second half of a double click, or a key that has just changed
      keyAt = now;
      act(function () { if (what === 'show') L.showMe(); else L.goOn(); }); return;
    }
    if (p) { if (p.getAttribute('data-lsn') === 'again') H.again(); else H.leave(L.n); return; }
    if (!t.closest('.pwr-board-stage')) return;
    var B = H.board(), id = B ? B.itemIdFor(t) || B.itemIdAt(e.clientX, e.clientY) : null;
    if (id === SCRAM_ITEM) return;                // SCRAM answers for itself, on every step
    act(function () { L.elsewhere(id); });
  }

  var V = {
    active: function () { return !!L; },
    id: function () { return def && def.id; },
    stepIndex: function () { return L ? L.n : 0; },
    start: function (d, host) {
      V.stop();
      def = d; H = host; L = new RD.LessonRunner(d); drawn = {}; lastSnap = null; raisedAt = 0; finished = false; raised = false;
      $('lessonTag').textContent = 'LESSON ' + d.number;
      $('scannerPanel').classList.add('lesson');
      document.addEventListener('click', onClick); document.addEventListener('keydown', onKeydown, true);
      /* while the plant is paused nothing is broadcast; the line still has to say so, and the hints still have to come */
      tick = setInterval(function () { if (L && lastSnap) { feed(null); redraw(); } }, 250);
    },
    stop: function () {
      if (!L) return;
      clearInterval(tick); document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKeydown, true);
      if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
      layer = null; L = null; def = null; lastSnap = null;
      $('scannerPanel').classList.remove('lesson', 'lsn-tall');
      $('lessonLine').textContent = ''; $('lessonKey').hidden = true;
      var B = H.board(); if (B && B.setScope) B.setScope(null);
      var cur = $('instrCurrent'); if (cur && cur.querySelector('.lsn-pane')) cur.innerHTML = '';
      H = null;
    },
    render: function (s) { if (!L) return; feed(s); redraw(); },
    scope: function () { var v = L && L.line != null ? L.view() : null; return v && v.scope ? { names: [], lit: [], ids: v.scope, omit: v.omit } : null; },
    command: function (c, s) {
      if (!L) return;
      /* a number box commits on leaving it: the value it already had is not a change */
      if (c.action === 'set_load_target' && s && Math.abs(c.mwe - s.control_state.load_target_mwe) < 0.5) return;
      L.command(c);
    },
    refused: function (msg) { if (L) { L.refused(String(msg)); draw(); } },
    accepted: function (c) { if (L) L.accepted(c.action); },
    playerSpeed: function () { raised = false; if (L) L.playerSpeed(); },
    raised: function () { return !!L && raised; },   // the clock is up because the lesson put it there
    runner: function () { return L; }             // the gates read the state through this
  };
  RD.LessonView = V;
})(window);
