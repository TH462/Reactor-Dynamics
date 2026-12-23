/* lesson_view.js: RD.LessonView draws a running lesson (ui/lesson_runner.js holds the rules, scenarios/lesson_*.js the words).
 *   THE LINE    in the Scanner's place under the diagram, with one key at its right end.
 *   THE PARTS   real buttons laid over the diagram in board pixels, so Tab, Enter and a screen reader reach them.
 *   THE NAMES   of the lit parts, small, in the same layer, clear of every reading.
 *   THE PANE    on the Instructor tab: the same line, the longer text, what the pointer is on, and "What you have found".
 *               Its boxes keep their size, so nothing in it moves; the list scrolls by itself.
 * Dimming is the board's own setScope (pwr_board.js), asked for by app.js renderScope. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  var L = null, H = null, def = null, layer = null, drawn = {}, tick = 0, lastSnap = null, raisedAt = 0, finished = false, pointer = true, keyAt = -1e9, under = null;
  var GUARD_MS = 500;                             // one press of the key is one answer
  var KEY = { go: 'Go on', show: 'Show me' }, SCRAM_ITEM = 'imrqr8ecji6';
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* a number and its unit stay on one row */
  function nb(t) { return t.replace(/(\d) (°F|%|MW|minutes|hours)/g, '$1\u00a0$2'); }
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
    var same = drawn.said === v.line, ch = v.choices.map(function (c) { return c.id; }).join();
    if (line.textContent !== v.line) {
      line.setAttribute('aria-live', drawn.flash === v.flash ? 'off' : 'polite');      // a number that follows the board is not read out again
      line.textContent = v.line; line.title = v.line;
    }
    if (drawn.key !== k) { built = true; drawn.key = k; keyAt = performance.now(); key.hidden = !k; key.textContent = KEY[k] || ''; key.setAttribute('data-lsn-key', k); }
    if (drawn.choices !== ch) {
      drawn.choices = ch; built = true; keyAt = performance.now();
      $('lessonChoices').innerHTML = v.choices.map(function (c) { return '<button type="button" class="btn lsn-choice" data-lsn-choice="' + c.id + '">' + esc(c.label) + '</button>'; }).join('');
    }
    if (drawn.flash !== v.flash) {
      drawn.flash = v.flash;
      [line, key].forEach(function (el) { el.classList.remove('lsn-flash'); });
      /* the same answer twice still shows that the click was heard: the line blinks, and Go on with it when that is what is left */
      if (same) (k === 'go' ? [line, key] : [line]).forEach(function (el) { void el.offsetWidth; el.classList.add('lsn-flash'); });
    }
    drawn.said = v.line;
    if (st && (!layer || layer.parentNode !== st)) { layer = document.createElement('div'); layer.className = 'lsn-layer'; st.appendChild(layer); drawn.hits = null; }
    var ids = v.stepId + '|' + v.targets.map(function (t) { return t.id; }).join() + '|' + v.outline.length + '|' + v.names.length;
    if (layer && drawn.hits !== ids) {
      drawn.hits = ids; built = true; a = null;
      layer.innerHTML = v.names.map(function (m) { return '<b class="lsn-name" style="left:' + m.at[0] + 'px;top:' + m.at[1] + 'px">' + esc(m.t) + '</b>'; }).join('') + v.outline.map(function (o) { return '<i ' + box('lsn-out', o.rect, 0) + '></i>'; }).join('') +
        v.targets.map(function (t) { return '<button type="button" data-lsn-hit="' + t.id + '" ' + box('lsn-hit', t.rect, 0) + '></button>'; }).join('');
    }
    if (layer) {
      v.targets.forEach(function (t, i) { var b = layer.querySelectorAll('.lsn-hit')[i]; if (b.getAttribute('aria-label') !== t.label) b.setAttribute('aria-label', t.label); });
      layer.classList.toggle('lsn-nudge', !!v.nudge);
    }
    drawPane(v);
    /* Focus goes to the first part of a new question, or to the key when that is all there is. It stays put while it still stands
     * on something of the lesson's, and it is never taken from the rest of the page. */
    if (built && free && !pointer && !(drawn.placed && a && a !== document.body && a.offsetParent && !a.classList.contains('lsn-end'))) {
      var next = (layer && layer.querySelector('.lsn-hit')) || document.querySelector('.lsn-choice') || (key.hidden ? document.querySelector('.lsn-end') : key);
      if (next) next.focus({ preventScroll: true });
    }
    drawn.placed = true;                          // the menu gives its own button the focus back; the lesson's first part comes after that
  }
  /* The pane is built once and its texts are changed one by one: a line that counts down must not replace a button under the pointer. */
  function put(sel, html) { var e = document.querySelector('.lsn-pane ' + sel); if (e && e._lsn !== html) { e._lsn = html; e.innerHTML = html; } }
  /* The box for what the pointer is on is as high as its longest text needs at this width, so no text is cut and none moves the
   * list. Measured once, and again only when the panel's own width changes. */
  function fitUnder() {
    var box = document.querySelector('.lsn-pane .lsn-under'), w = box ? box.clientWidth : 0;
    if (!w || (drawn.underW === w && drawn.underBox === box)) return;
    drawn.underW = w; drawn.underBox = box;
    var B = H.board(), all = [], c = document.createElement('div'), high = 36;
    if (B && B.inspect) document.querySelectorAll('.pwr-board-stage [data-item]').forEach(function (e) { var i = B.inspect(e.getAttribute('data-item')); if (i) all.push(underHtml(i)); });
    document.querySelectorAll('[data-scanner-hint]').forEach(function (e) { all.push(esc(e.getAttribute('data-scanner-hint'))); });
    all.sort(function (a, b) { return b.length - a.length; });
    c.className = 'lsn-under'; c.style.cssText = 'height:auto;margin:0;position:absolute;visibility:hidden;width:' + w + 'px';
    box.parentNode.appendChild(c);
    all.slice(0, 20).forEach(function (t) { c.innerHTML = t; high = Math.max(high, c.offsetHeight); });
    box.parentNode.removeChild(c); box.style.height = high + 'px';
  }
  function underHtml(i) { return '<b>' + esc(i.title || '') + '</b> ' + esc(i.brief || ''); }
  function drawPane(v) {
    var cur = $('instrCurrent'), shape = v.over ? 'over' : 'on';
    if (drawn.shape !== shape || !cur.querySelector('.lsn-pane')) {
      drawn.shape = shape; drawn.n = -1;
      cur.classList.remove('instr-standby'); cur.removeAttribute('data-idle-key'); cur.classList.add('lsn-host');
      cur.innerHTML = '<div class="lsn-pane"><div class="lsn-kicker"></div><div class="lsn-title">' + esc(def.title) + '</div><div class="lsn-q">' + esc(def.question) + '</div>' +
        '<div class="lsn-now"></div><div class="lsn-more"></div><div class="lsn-end" tabindex="-1">' +
        (v.over ? '<button type="button" class="btn" data-lsn="next">Three Mile Island</button><button type="button" class="btn" id="lsnAgain" data-lsn="again">Run it again</button><button type="button" class="btn" data-lsn="leave">Stay here</button>'
          : '<button type="button" class="btn" data-lsn="leave">Leave lesson</button>') +
        '</div><div class="lsn-under"></div><div class="lsn-h">What you have found</div><ul class="lsn-list" tabindex="0" aria-label="What you have found"></ul></div>';
    }
    put('.lsn-kicker', 'Lesson ' + def.number + ' · ' + (v.over ? 'Complete' : 'Step ' + v.step + ' of ' + v.steps));
    put('.lsn-now', esc(v.line));                 // the same text as the bar, never a second task
    put('.lsn-more', v.reason ? '<div class="lsn-why"><b>Why that control did not work:</b> ' + esc(v.reason) + '</div>' : esc(nb(v.more)));
    put('.lsn-under', under ? underHtml(under) : 'Point at any part of the plant to see its name here.');
    fitUnder();
    put('.lsn-list', v.list.map(function (t) { return '<li>' + esc(nb(t)) + '</li>'; }).join(''));
    if (drawn.n !== v.list.length) { drawn.n = v.list.length; var l = cur.querySelector('.lsn-list'); l.scrollTop = l.scrollHeight; }
  }
  function act(fn) { fn(); feed(null); redraw(); }
  function redraw() { draw(); var B = H.board(); if (B && B.setScope) B.setScope(V.scope()); }

  /* A HELD KEY IS ONE PRESS. The key's next label stands in the same place, and one of them presses SCRAM. */
  function onKeydown(e) { if (e.repeat && e.key === 'Enter' && ours(e.target)) e.preventDefault(); }
  function onClick(e) {
    if (!L || !e.target.closest) return;
    var t = e.target, h = t.closest('[data-lsn-hit]'), k = t.closest('#lessonKey'), p = t.closest('[data-lsn]'), c = t.closest('[data-lsn-choice]');
    if (h) { act(function () { L.point(h.getAttribute('data-lsn-hit')); }); keyAt = -1e9; return; }   // a press on the diagram is no half of a double click on the key: a quick "Go on" after it counts
    if (k) {
      var what = k.getAttribute('data-lsn-key'), now = performance.now();
      if (e.detail > 1 || now - keyAt < GUARD_MS) return;       // the second half of a double click, or a key that has just changed
      keyAt = now;
      act(function () { if (what === 'show') L.showMe(); else L.goOn(); }); return;
    }
    if (c) { if (e.detail > 1 || performance.now() - keyAt < GUARD_MS) return; keyAt = performance.now(); act(function () { L.choose(c.getAttribute('data-lsn-choice')); }); return; }
    if (p) { var w = p.getAttribute('data-lsn'); if (w === 'again') H.again(); else if (w === 'next') H.next(); else H.leave(L.n); return; }
    if (!t.closest('.pwr-board-stage')) return;
    var B = H.board(), id = B ? B.itemIdFor(t) || B.itemIdAt(e.clientX, e.clientY) : null;
    if (id === SCRAM_ITEM) return;                // SCRAM answers for itself, on every step
    act(function () { L.elsewhere(id); });
  }

  var V = {
    active: function () { return !!L; },
    id: function () { return def && def.id; },
    stepIndex: function () { return L ? L.n : 0; },
    /* `kept`: the runner of a lesson the player left on this same plant */
    start: function (d, host, kept) {
      V.stop();
      def = d; H = host; L = kept || new RD.LessonRunner(d); drawn = {}; lastSnap = null; raisedAt = 0; finished = false; under = null;
      if (kept) kept.resume(performance.now());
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
      $('scannerPanel').classList.remove('lesson');
      $('lessonLine').textContent = ''; $('lessonKey').hidden = true; $('lessonChoices').innerHTML = '';
      var B = H.board(); if (B && B.setScope) B.setScope(null);
      var cur = $('instrCurrent'); if (cur) cur.classList.remove('lsn-host'); if (cur && cur.querySelector('.lsn-pane')) cur.innerHTML = '';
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
    playerSpeed: function () { if (L) L.playerSpeed(); },
    label: function () { return L ? 'Lesson ' + def.number + ', ' + (L.over ? 'complete' : 'step ' + (L.n + 1) + ' of ' + def.steps.length) : ''; },
    /* the Scanner's own entry for what the pointer is on; an outlined part answers for the part under it */
    hover: function (it) { if (L && it && !/^flash:/.test(it.key)) { under = it; if (L.line != null) drawPane(L.view()); } },
    itemOf: function (el) {
      var h = L && el.closest && el.closest('[data-lsn-hit]'), id = h && h.getAttribute('data-lsn-hit');
      var t = id && (L.step().targets || []).filter(function (x) { return x.id === id; })[0];
      return t ? t.items[0] : null;
    },
    runner: function () { return L; }             // the gates read the state through this
  };
  RD.LessonView = V;
})(window);
