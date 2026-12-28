/* experiment_view.js: RD.ExperimentView draws a running experiment on the Instructor tab (rules: ui/experiment_runner.js, words: scenarios/experiment_*.js).
 * Everything said so far stands above, in one list that scrolls; under it one line about the plant and the keys, always at the same place and height.
 * It takes nothing from the page: the Scanner, the chart, the alarms and every control stay as they are, and no press on the plant reaches it. Its one mark on
 * the plant is a white frame round a part it names (PART), drawn outside the part's box, so nothing moves. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {}, X = null, H = null, def = null, snap = null, drawn = null, tick = 0, was = {}, over = null, sure = 0;
  var NAME = { power: 'Reactor power', temp: 'Coolant temperature', steam: 'Steam pressure', dref: 'ΔREF' };
  var DIM = { temp: 'temp', target: 'temp', cold: 'temp', dref: 'tempdiff', steam: 'pressure' }, UNIT = { power: '%', mwe: 'MW', load: 'MW' };
  var PART = { power: '.bd-tile[data-item="imrzl4b7g9m"]', temp: '.bd-tile[data-item="ims2immk7ks"]', steam: '[data-tag="bdSgPress"]', cold: '[data-tag="imrr4g29a7c"]', speed: '#speed [data-speed="10"]', dref: '.pp-cl [data-rd="bdTrefDev"]', load: '.cc-pin .bd-tile[data-item="imro8rmka2y"]' };
  var NB = '\u00a0';
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(k, v, how) {
    var N = RD.ExperimentRunner.num, dim = DIM[k], c = function (x) { return dim ? H.conv(x, dim) : x; };
    if (how === 'gap') { v = Math.abs(N(k, c(v[0])) - N(k, c(v[1]))); return v + NB + (dim === 'temp' ? H.unit('tempdiff') : dim ? H.unit(dim) : UNIT[k]); }
    if (how === 'diff') { v = H.conv(v, 'tempdiff'); return (H.unit('tempdiff') === '°F' ? Math.round(v) : +v.toFixed(1)) + NB + H.unit('tempdiff'); }
    if (v == null || !isFinite(v)) return '—';
    var tb = how === 'board'; v = N(k, c(v), tb); var t = v.toFixed(tb && (k === 'dref' || k === 'power') ? 1 : 0), u = dim ? H.unit(dim) : UNIT[k];
    if (dim === 'pressure' && H.unit(dim) === 'MPa') t = (+c(arguments[1])).toFixed(2);
    return (tb && k === 'dref' && v > 0 ? '+' : '') + t + (u ? NB + u : '');
  }
  function html(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(\w+):(.+?)\]/g, '<span class="xp-name" data-xp-part="$1" tabindex="0">$2</span>').replace(/(\d) (%|MW|°F|°C|psi)/g, '$1' + NB + '$2'); }

  function pane() {
    var c = $('instrCurrent'); if (!c) return null;
    if (!c.querySelector('.xp-pane')) {
      c.classList.remove('instr-standby'); c.removeAttribute('data-idle-key'); c.classList.add('xp-host'); was = {};
      c.innerHTML = '<div class="xp-pane"><div class="xp-title"><span>' + esc(def.title) + '</span><button type="button" class="btn linkish" data-xp="back">▲ Earlier text</button></div><div class="xp-text" tabindex="0" aria-label="The lesson so far"></div>' +
        '<div class="xp-note" role="status" aria-live="polite"></div><div class="xp-keys"><button type="button" class="btn xp-go" data-xp="go">Continue</button><button type="button" class="btn" data-xp="help">Help</button><button type="button" class="btn" data-xp-choice=""></button>' +
        '<span class="xp-gap"></span><button type="button" class="btn" data-xp="again">Start again</button><button type="button" class="btn" data-xp="leave">Leave</button></div></div>';
    }
    return c.querySelector('.xp-pane');
  }
  /* the question and all that followed stand above: shown whenever there is something to scroll back to */
  function backKey(p) { p.querySelector('[data-xp="back"]').style.visibility = p.querySelector('.xp-text').scrollTop > 4 ? '' : 'hidden'; }
  function body(s) {
    var h = '<h3>' + esc(s.head) + '</h3>' + s.paras.map(function (p) { return '<p>' + html(p) + '</p>'; }).join('');
    if (s.choices) h += '<div class="xp-choices">' + s.choices.map(function (c) { return '<button type="button" class="btn" data-xp-choice="' + c.id + '">' + html(c.text) + '</button>'; }).join('') +
      '</div>';
    if (s.chosen) h += '<p class="xp-chosen">' + html(s.chosen) + '</p>';
    if (s.table) h += '<table class="xp-table"></table>';
    h += s.help.map(function (t) { return '<p class="xp-help">' + html(t) + '</p>'; }).join('');
    if (s.more) h += '<details><summary>More information</summary>' + s.more.map(function (p) { return '<p>' + html(p) + '</p>'; }).join('') + '</details>';
    return h;
  }
  /* a section is written once; it is written again only when its words change (a choice made, help asked for, other units) */
  function draw() {
    if (!X || !X.r) return;
    var p = pane(); if (!p) return;
    var box = p.querySelector('.xp-text'), fresh = null, more = null;
    X.sections(fmt).forEach(function (s) {
      var h = body(s), e = box.querySelector('[data-xp-step="' + s.id + '"]');
      if (!e) { e = document.createElement('section'); e.setAttribute('data-xp-step', s.id); box.appendChild(e); fresh = e; }
      if (was[s.id] !== h) { var d = e.querySelector('details'), o = d && d.open, grew = was[s.id] != null; was[s.id] = h; e.innerHTML = h; was['t-' + s.id] = null; if (o && e.querySelector('details')) e.querySelector('details').open = true; if (grew) more = [].slice.call(e.children).pop(); }
      if (s.table) table(s.id, e.querySelector('.xp-table'));
    });
    var st = X.step(), end = X.over(), go = p.querySelector('[data-xp="go"]'), can = X.canGo(), n = X.note(fmt), note = p.querySelector('.xp-note');
    if (was.note !== n) { was.note = n; note.textContent = n; } note.classList.toggle('xp-met', !!X.met[st.id]);
    note.hidden = st.kind !== 'do';
    var sk = p.querySelector('.xp-keys [data-xp-choice]'); sk.hidden = st.kind !== 'choice'; if (st.skip && sk.textContent !== st.skip) sk.textContent = st.skip;
    go.hidden = st.kind === 'choice' || end; if (go.disabled === can) go.disabled = !can;
    p.querySelector('[data-xp="help"]').hidden = !X.canHelp();
    var lv = p.querySelector('[data-xp="leave"]'), w = end ? 'End the lesson' : 'Leave'; if (lv.textContent !== w) lv.textContent = w;
    var ag = p.querySelector('[data-xp="again"]'); w = sure ? 'Restart now?' : 'Start again'; if (ag.textContent !== w) ag.textContent = w;
    if (fresh) box.scrollTop = Math.max(0, fresh.offsetTop - box.offsetTop - 2);
    else if (more) { var by = more.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + 6; if (by > 0) box.scrollTop += by; }   // a paragraph was added: only as far as it needs
    backKey(p); marks();
  }
  function table(id, el) {
    var t = X.table(id, fmt), k = JSON.stringify(t); if (was['t-' + id] === k) return; was['t-' + id] = k;
    if (el.rows.length !== t.rows.length + 1) el.innerHTML = '<tr><th></th><th></th><th></th></tr>' + t.rows.map(function (r) { return '<tr><td data-xp-part="' + r[0] + '" tabindex="0">' + esc(NAME[r[0]]) + '</td><td></td><td></td></tr>'; }).join('');
    [['', t.cols[0], t.cols[1]]].concat(t.rows).forEach(function (r, i) { [1, 2].forEach(function (c) { var e = el.rows[i].cells[c]; if (e.textContent !== r[c]) e.textContent = r[c]; }); });
  }
  function marks() {
    var want = X ? X.marks().slice() : []; if (over) want.push(over);
    var on = want.map(function (k) { return document.querySelector(PART[k]); }).filter(Boolean);
    [].forEach.call(document.querySelectorAll('.xp-mark'), function (e) { if (on.indexOf(e) < 0) e.classList.remove('xp-mark'); });
    on.forEach(function (e) { e.classList.add('xp-mark'); });
  }
  /* the board steadies its numbers: the text takes the drawn ones. Asked once per new snapshot, never for an old one (the board's filter would start again) */
  function feed(s) { if (s) { snap = s; drawn = H.drawn(s); } if (snap && X.feed(snap, H.running(), drawn)) H.met(); }
  function press(e) {
    if (!X) return;
    var c = e.target.closest('[data-xp-choice]'), b = e.target.closest('[data-xp]');
    if (c) { if (X.choose(c.getAttribute('data-xp-choice'))) said(); return; }
    if (!b || b.disabled) return; var k = b.getAttribute('data-xp');
    if (k === 'go' && X.go()) said();
    else if (k === 'help' && X.askHelp()) said();
    else if (k === 'back') { var q = document.querySelector('.xp-text'), y = 0; [].forEach.call(q.children, function (e) { var t = e.offsetTop - q.offsetTop; if (t < q.scrollTop - 6) y = t; }); q.scrollTop = y; backKey(q.closest('.xp-pane')); }
    else if (k === 'leave') H.leave();
    else if (k === 'again') { if (sure) { clearTimeout(sure); sure = 0; H.again(); } else { sure = setTimeout(function () { sure = 0; draw(); }, 4000); draw(); } }
  }
  /* the text went on: what was pressed may be gone, so the keyboard goes to the text */
  function said() { feed(); draw(); if (X.over()) H.done(); var b = document.querySelector('.xp-text'); if (b && (document.activeElement === document.body || !document.activeElement || document.activeElement.disabled)) b.focus({ preventScroll: true }); }
  function point(e) {
    var t = e.target.closest && e.target.closest('[data-xp-part]'), k = t && (e.type === 'mouseover' || e.type === 'focusin') ? t.getAttribute('data-xp-part') : null;
    if (k !== over) { over = k; marks(); }
  }
  RD.ExperimentView = { NEAR: 1.7,   // °C: ΔREF is green so near to zero while an experiment runs, and yellow outside (ui/board_gauges.js asked): the goal of its rods page
    active: function () { return !!X; }, id: function () { return def && def.id; }, title: function () { return def ? def.title : ''; }, stepIndex: function () { return X ? X.n : 0; },
    runner: function () { return X; }, save: function () { return X ? X.save() : null; }, fmt: fmt,
    start: function (d, hooks, saved) {
      def = d; H = hooks; X = new RD.ExperimentRunner(d, saved); snap = drawn = null; was = {}; over = null; sure = 0;
      var c = $('instrCurrent'), log = $('instrLog'); if (log) { [].forEach.call(log.querySelectorAll('.instr-msg'), function (m) { m.remove(); }); }
      if (c) { c.innerHTML = ''; if (!c.__xp) { c.__xp = 1; c.addEventListener('click', press); ['mouseover', 'mouseout', 'focusin', 'focusout'].forEach(function (v) { c.addEventListener(v, point); }); } }
      if (log) log.classList.add('xp-log');
      tick = setInterval(function () { if (X && snap) { feed(); draw(); } }, 400);   // while paused there are no broadcasts
    },
    render: function (s) { if (X) { feed(s); draw(); } },
    stop: function () {
      if (!X) return; clearInterval(tick); clearTimeout(sure); sure = 0; X = null; over = null; marks(); snap = null;
      var c = $('instrCurrent'), log = $('instrLog'); if (c) { c.classList.remove('xp-host'); c.innerHTML = ''; } if (log) log.classList.remove('xp-log'); def = null; H = null;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
