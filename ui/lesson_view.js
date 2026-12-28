/* lesson_view.js: RD.LessonView draws a running lesson (ui/lesson_runner.js holds the rules, scenarios/lesson_*.js the words).
 *   THE LINE    in the Scanner's place under the diagram, with its key right after it.
 *   THE PARTS   real buttons laid over the diagram, so Tab, Enter and a screen reader reach them. Where they stand is read off
 *               the board's own drawing (frameOf), never written down.
 *   THE NAMES   of the lit parts, small, in the same layer, clear of every reading.
 *   THE PANE    on the Instructor tab: the same line with the same key under it, the longer text, what the pointer is on, and "What you have found".
 *               Leave lesson stands apart, at the foot.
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
  /* WHERE A PART IS DRAWN, in board px [left, top, right, bottom]: a control or a card is its whole box, a piece of art its drawn metal,
   * a reading its digits. The board is the only source, so an outline cannot drift from the thing it names. */
  /* the cooling tower's vapour wanders over 17 px, and an outline drawn round it was as tall as the moment it was drawn (2026-12-23): a part is its still art */
  function drifts(m, e) {
    for (var q = m; q && q !== e; q = q.parentElement) if (q.__rdInl || getComputedStyle(q).animationName !== 'none') return true;
    return false;
  }
  function inkOf(e, st, k) {
    var o = [1e9, 1e9, -1e9, -1e9], q = e.getBoundingClientRect(), cs = getComputedStyle(e), n = 0;
    function add(b, dy) { if (b.width < .5 || b.height < .5) return; n++; o[0] = Math.min(o[0], b.left); o[1] = Math.min(o[1], b.top + b.height * dy); o[2] = Math.max(o[2], b.right); o[3] = Math.max(o[3], b.bottom - b.height * dy); }
    var art = e.querySelector('svg'), box = !art && (e.querySelector('button') || parseFloat(cs.borderTopWidth) > 0 || !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor));
    if (!box) {
      if (art) e.querySelectorAll('svg path, svg rect, svg circle, svg ellipse, svg polygon, svg line').forEach(function (m) { if (!m.closest('defs, clipPath, mask') && !drifts(m, e)) add(m.getBoundingClientRect(), 0); });
      texts(e).forEach(function (b) { add(b, .2); });
    }
    if (box || !n) { o = [1e9, 1e9, -1e9, -1e9]; add(q, 0); }
    return [(o[0] - st.left) / k, (o[1] - st.top) / k, (o[2] - st.left) / k, (o[3] - st.top) / k];
  }
  function texts(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), t, out = [], seen = [];
    while ((t = w.nextNode())) {
      if (!t.textContent.trim() || t.parentElement.closest('.lsn-layer')) continue;
      var e = t.parentElement.closest('.bd-value, .bd-text') || t, g = document.createRange();    // a number and its unit are one reading
      if (seen.indexOf(e) !== -1) continue;
      seen.push(e); g.selectNodeContents(e); out.push(g.getBoundingClientRect());
    }
    return out;
  }
  var NAME_W = 104.9;   // board px of "Cooling tower" at 600 16px in the font the names were placed in
  /* The outline round some items: a little air on each side, less of it where the line would run through a number or a word. */
  var AIR = [5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9];
  function frameOf(ids) {
    var el = stage(), st = el.getBoundingClientRect(), k = st.width / el.offsetWidth, o = [1e9, 1e9, -1e9, -1e9];
    ids.forEach(function (id) { var e = el.querySelector('[data-item="' + id + '"]'); if (!e) return; var b = inkOf(e, st, k); o = [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])]; });
    if (o[0] > o[2]) return null;
    var ink = texts(el).filter(function (b) { return b.width; }).map(function (b) { return [(b.left - st.left) / k, (b.top + b.height * .15 - st.top) / k, (b.right - st.left) / k, (b.bottom - b.height * .15 - st.top) / k]; });
    if (layer) layer.querySelectorAll('.lsn-name').forEach(function (n) { var b = n.getBoundingClientRect(); if (b.width) ink.push([(b.left - st.left) / k, (b.top - st.top) / k, (b.right - st.left) / k, (b.bottom - st.top) / k]); });
    var drawn = o.slice();
    function clear(side) {
      var x = side % 2 === 0, lo = x ? 1 : 0, at = AIR.map(function (a) { return drawn[side] + (side < 2 ? -a : a); }), hit = [];
      var ok = at.filter(function (v) { var h = ink.filter(function (b) { return b[x ? 0 : 1] < v + 1.5 && b[x ? 2 : 3] > v - 1.5 && b[lo] < o[lo + 2] && b[lo + 2] > o[lo]; }); hit = hit.concat(h); return !h.length; });
      o[side] = ok.length ? ok[0] : at[0];
      return ok.length ? null : hit;
    }
    [0, 2].forEach(function (side) {
      var hit = clear(side), h = (drawn[3] - drawn[1]) * .15;
      if (!hit) return;
      /* a reading beside the top or the foot of the part leaves the line no room (the reactor's drives): the outline stops short of it, if that costs little */
      var top = Math.max.apply(null, [drawn[1]].concat(hit.filter(function (b) { return b[3] < drawn[1] + h; }).map(function (b) { return b[3] + 2; })));
      var foot = Math.min.apply(null, [drawn[3]].concat(hit.filter(function (b) { return b[1] > drawn[3] - h; }).map(function (b) { return b[1] - 2; })));
      o[1] = drawn[1] = top; o[3] = drawn[3] = foot; clear(side);
    });
    clear(1); clear(3);
    return [o[0], o[1], o[2] - o[0], o[3] - o[1]];
  }
  function box(cls, frame) {
    var r = V.frameOf(frame);
    return 'class="' + cls + '" style="' + (r ? 'left:' + r[0].toFixed(1) + 'px;top:' + r[1].toFixed(1) + 'px;width:' + r[2].toFixed(1) + 'px;height:' + r[3].toFixed(1) + 'px' : 'display:none') + '"';
  }
  function draw() {
    if (!L || L.line == null) return;
    var v = L.view(), a = document.activeElement, free = !drawn.placed || !a || a === document.body || ours(a), built = false, st = stage(), line = $('lessonLine'), key = $('lessonKey'), k = v.keys[0] || '';
    fitBar(); drawPane(v);
    var keys = [key].concat([].slice.call(document.querySelectorAll('.lsn-pane .lsn-key')));
    var same = drawn.said === v.line, ch = v.choices.map(function (c) { return c.id; }).join();
    if (line.textContent !== v.line) {
      line.setAttribute('aria-live', drawn.flash === v.flash ? 'off' : 'polite');      // a number that follows the board is not read out again
      line.textContent = v.line; line.title = v.line;
    }
    if (drawn.key !== k) { built = true; drawn.key = k; keyAt = performance.now(); }
    keys.forEach(function (b) { if (b.getAttribute('data-lsn-key') === k) return; b.hidden = !k; b.textContent = KEY[k] || ''; b.setAttribute('data-lsn-key', k); });
    if (drawn.choices !== ch) {
      drawn.choices = ch; built = true; keyAt = performance.now();
    }
    [$('lessonChoices')].concat([].slice.call(document.querySelectorAll('.lsn-pane .lsn-choices'))).forEach(function (e) {
      if (e._lsn === ch) return; e._lsn = ch;
      e.innerHTML = v.choices.map(function (c) { return '<button type="button" class="btn lsn-choice" data-lsn-choice="' + c.id + '">' + esc(c.label) + '</button>'; }).join('');
    });
    if (drawn.flash !== v.flash) {
      drawn.flash = v.flash;
      [line].concat(keys).forEach(function (el) { el.classList.remove('lsn-flash'); });
      /* the same answer twice still shows that the click was heard: the line blinks, and Go on with it when that is what is left */
      if (same) (k === 'go' ? [line].concat(keys) : [line]).forEach(function (el) { void el.offsetWidth; el.classList.add('lsn-flash'); });
    }
    drawn.said = v.line;
    if (st && (!layer || layer.parentNode !== st)) { layer = document.createElement('div'); layer.className = 'lsn-layer'; st.appendChild(layer); drawn.hits = null; }
    var ids = v.stepId + '|' + v.targets.map(function (t) { return t.id; }).join() + '|' + v.outline.map(function (o) { return o.join('+'); }).join() + '|' + v.shown + '|' + v.names.length;
    if (layer && drawn.hits !== ids) {
      drawn.hits = ids; built = true; a = null;
      /* A NAME TAKES THE SAME ROOM IN EVERY FONT. The places in the lesson are measured in the Mac's font; GitHub's is 18 % wider, and there
       * "Steam generator" ran onto the 100 of the feed valve (rc32, run 51458348844). So the letters shrink until this word is as wide as it was. */
      var pen = document.createElement('canvas').getContext('2d'); pen.font = '600 16px ' + getComputedStyle(st).fontFamily;
      layer.style.setProperty('--lsn-name', (16 * Math.min(1, NAME_W / pen.measureText('Cooling tower').width)).toFixed(2) + 'px');
      layer.innerHTML = v.names.map(function (m) { return '<b class="lsn-name" style="left:' + m.at[0] + 'px;top:' + m.at[1] + 'px">' + esc(m.t) + '</b>'; }).join('');
      layer.insertAdjacentHTML('beforeend', v.outline.map(function (o) { return '<i ' + box('lsn-out' + (v.shown ? ' lsn-shown' : ''), o) + '></i>'; }).join('') +
        v.targets.map(function (t) { return '<button type="button" data-lsn-hit="' + t.id + '" ' + box('lsn-hit', t.frame) + '></button>'; }).join(''));
    }
    if (layer) {
      v.targets.forEach(function (t, i) { var b = layer.querySelectorAll('.lsn-hit')[i]; if (b.getAttribute('aria-label') !== t.label) b.setAttribute('aria-label', t.label); });
      layer.classList.toggle('lsn-nudge', !!v.nudge);
    }
    /* Focus goes to the first part of a new question, or to the key when that is all there is. It stays put while it still stands
     * on something of the lesson's, and it is never taken from the rest of the page. */
    if (built && free && !pointer && !(drawn.placed && a && a !== document.body && a.offsetParent && !a.classList.contains('lsn-end'))) {
      var next = (layer && layer.querySelector('.lsn-hit')) || document.querySelector('.lsn-choice') || (key.hidden ? document.querySelector('.lsn-end') : key);
      if (next) next.focus({ preventScroll: true });
    }
    drawn.placed = true;                          // the menu gives its own button the focus back; the lesson's first part comes after that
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
    var tag = wide('lsn-tag', 'LESSON ' + def.number), show = wide('btn lsn-key', KEY.show);
    need = wide('lsn-line', def.widest) + wide('btn lsn-key', KEY.go);
    def.steps.forEach(function (st) {
      if (st.targets || st.move === 'do') [st.ask, st.any, st.hint, st.lapsed, def.near].concat(Object.keys(st.no || {}).map(function (k) { return st.no[k]; })).forEach(function (t) {
        if (typeof t === 'string') need = Math.max(need, wide('lsn-line', t.replace(/\{=?\w+\}/g, '555')) + show);
      });
      if (st.choices) need = Math.max(need, st.choices.reduce(function (n, x) { return n + wide('btn lsn-choice', x.label) + 6; }, wide('lsn-line', typeof st.ask === 'string' ? st.ask : def.widest)));
    });
    bar.removeChild(c);
    bar.classList.toggle('lsn-tall', tag + need + 38 > w);      // 38: the bar's padding and its gaps
  }
  /* The pane is built once and its texts are changed one by one: a line that counts down must not replace a button under the pointer. */
  function put(sel, html) { var e = document.querySelector('.lsn-pane ' + sel); if (e && e._lsn !== html) { e._lsn = html; e.innerHTML = html; } }
  /* WHAT THE POINTER IS ON. A part the lesson names has the lesson's own name for it, and its plain text while the step names it; any other
   * part has its name and no more, because the board's descriptions are written for people who know the plant. */
  function parts(st) { return [].concat.apply([], (st.targets || []).map(function (t) { return t.items; }).concat((L.val(st.outline) || []).map(function (o) { return o.frame; }))); }
  function underHtml(it, st) {
    var p = it.liveItem && (def.plain || {})[it.liveItem];
    if (p) return '<b>' + esc(p[0]) + '</b>' + (parts(st).indexOf(it.liveItem) !== -1 ? ' ' + esc(nb(p[1])) : '');
    var name = it.liveItem && !it.inherited ? String(it.title || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+[—–-]\s.*$/, '').trim() : '';
    return name && name.length <= 40 ? '<b>' + esc(name) + '</b>' : '';
  }
  var IDLE = 'Point at any part of the plant to see its name here.';
  function warnHtml(t) { return t ? '<div class="lsn-warn">' + esc(t) + '</div>' : ''; }
  /* The box is as high as the longest text of this lesson needs at this width, so none is cut and none moves the list. Measured
   * once, and again only when the panel's own width changes. */
  function fitUnder() {
    var box = document.querySelector('.lsn-pane .lsn-under'), w = box ? box.clientWidth : 0;
    if (!w || (drawn.underW === w && drawn.underBox === box)) return;
    drawn.underW = w; drawn.underBox = box;
    var c = document.createElement('div'), high = 36, warn = warnHtml(def.pumpOff), plain = def.plain || {};
    c.className = 'lsn-under'; c.style.cssText = 'height:auto;margin:0;position:absolute;visibility:hidden;width:' + w + 'px';
    box.parentNode.appendChild(c);
    /* each text also stands under the pump's warning */
    [IDLE].concat(Object.keys(plain).map(function (id) { return warn + '<b>' + esc(plain[id][0]) + '</b> ' + esc(nb(plain[id][1])); })).forEach(function (t) { c.innerHTML = t; high = Math.max(high, c.offsetHeight); });
    box.parentNode.removeChild(c); box.style.height = high + 'px';
  }
  function drawPane(v) {
    var cur = $('instrCurrent'), shape = v.over ? 'over' : 'on';
    if (drawn.shape !== shape || !cur.querySelector('.lsn-pane')) {
      drawn.shape = shape; drawn.n = -1;
      cur.classList.remove('instr-standby'); cur.removeAttribute('data-idle-key'); cur.classList.add('lsn-host');
      cur.innerHTML = '<div class="lsn-pane"><div class="lsn-kicker"></div><div class="lsn-title">' + esc(def.title) + '</div><div class="lsn-q">' + esc(def.question) + '</div>' +
        '<div class="lsn-now"></div>' + (v.over ? '' : '<div class="lsn-act"><button type="button" class="btn lsn-key" hidden></button><span class="lsn-choices"></span></div>') +
        '<div class="lsn-more"></div>' + (v.over ? '<div class="lsn-end" tabindex="-1">' + '<button type="button" class="btn" data-lsn="next">Three Mile Island</button><button type="button" class="btn" id="lsnAgain" data-lsn="again">Run it again</button><button type="button" class="btn" data-lsn="leave">Stay here</button></div>' : '') +
        '<div class="lsn-under"></div><div class="lsn-h">What you have found</div><ul class="lsn-list" tabindex="0" aria-label="What you have found"></ul>' +
        (v.over ? '' : '<div class="lsn-foot"><button type="button" class="btn" data-lsn="leave">Leave lesson</button></div>') + '</div>';
    }
    put('.lsn-kicker', 'Lesson ' + def.number + ' · ' + (v.over ? 'Complete' : 'Step ' + v.step + ' of ' + v.steps));
    put('.lsn-now', esc(v.line));                 // the same text as the bar, never a second task
    put('.lsn-more', v.reason ? '<div class="lsn-why"><b>Why that control did not work:</b> ' + esc(v.reason) + '</div>' : esc(nb(v.more)));
    var u = under ? underHtml(under, L.step()) : '';
    put('.lsn-under', warnHtml(v.warn) + (u || (v.warn ? '' : IDLE)));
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
    var t = e.target, h = t.closest('[data-lsn-hit]'), k = t.closest('[data-lsn-key]'), p = t.closest('[data-lsn]'), c = t.closest('[data-lsn-choice]');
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
    act(function () { L.elsewhere(id, B && B.pipeIdAt ? B.pipeIdAt(e.clientX, e.clientY, PIPE_SLACK) : null, beside(B, id, e.clientX, e.clientY)); });
  }

  /* A NEAR MISS: a click within NEAR board px of an outlined part that hit nothing else that is drawn. A click on another machine is a
   * click on that machine; a click on a card's background or on the empty board is not. */
  var PIPE_SLACK = 5, NEAR = 26;
  function beside(B, id, x, y) {
    var tile = id && B && B.tileFor ? B.tileFor(id) : null, k = stage().getBoundingClientRect().width / stage().offsetWidth;
    if (tile && tile.querySelector('svg, button')) return false;
    return [].some.call(document.querySelectorAll('.lsn-hit'), function (h) { var r = h.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) <= NEAR * k; });
  }

  var V = {
    frameOf: frameOf,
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
      $('scannerPanel').classList.remove('lesson', 'lsn-tall');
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
    hover: function (it) { if (L && it && it.liveItem && !/^flash:/.test(it.key)) { under = it; if (L.line != null) drawPane(L.view()); } },
    itemOf: function (el) {
      var h = L && el.closest && el.closest('[data-lsn-hit]'), id = h && h.getAttribute('data-lsn-hit');
      var t = id && (L.step().targets || []).filter(function (x) { return x.id === id; })[0];
      return t ? t.items[0] : null;
    },
    runner: function () { return L; }             // the gates read the state through this
  };
  RD.LessonView = V;
})(window);
