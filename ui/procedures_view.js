/* RD.ProcView: the Procedures tab of the side panel, on the new desktop board (owner, 2026-12-28: "We should add a procedures tab to the right hand panel."; "The player could then bring up procedures for
 * whatever they want to do"). The procedures themselves are RD.Procedures (ui/procedures.js); this file draws the index and one open procedure and keeps the player's marks.
 *
 * THE MARKS ARE THE PLAYER'S OWN (owner, 2026-12-28: "allow a player to click to the left to add a circle and click that circle to add an x. An additional click can clear them. This lets the player run the
 * procedure at their own pace."): nothing is graded, no order is asked for, several circles may stand. They live in service.procMarks, go into the save, and no Rewind and no walkthrough changes them; on another plant
 * they stay, and the page says so and offers to clear them. The whole line is the place to click, and an empty ring always stands at its left (owner, 2026-12-28: "It needs to be obvious you can click to the left of the step, or maybe we let them click
 * anywhere on the step to circle/x it"). A link in a line keeps its own click, and selecting its text marks nothing.
 * A line may carry a small table (`table`: Raise power and Lower power, how much boron for how much load).
 * EVERY HEADING FOLDS what is under it (owner, 2026-12-28: "I would like colapsable categories in the procedures tab."): the heading is the button. Open at first, kept per browser (rd_proc_folds); nothing folds by itself; a link and the end of a walkthrough open what they lead to (Raise, Hold and Lower power have steps of their own, not the walkthrough's: there the steps open, no single one).
 * THE PAGE EXPLAINS ITSELF by how it looks (owner, 2026-12-28: "the design of the UI should convey all of this naturally"); a short text stands behind "?", closed until it is pressed, and each opening is counted ("track when people look at it") by TEL.help in app.js.
 * Nothing here commands the plant or the clock. The live readings of the prerequisites are graded by the Instructor layer (instrument first), given by app.js in attach(). A phone has no tab strip: the tab is not there yet. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, P = RD.Procedures, bar = document.getElementById('tabbar');
  if (!P || !bar || !RD.BoardChoice || RD.BoardChoice.classic) return;
  var H = null, open = null, proc = null, ask = false, last = null, seen = {}, had = null, order = '', walking = null, top = { index: 0 }, find = '', folds = {}, FOLDS = 'rd_proc_folds';
  try { folds = JSON.parse(localStorage.getItem(FOLDS)) || {}; } catch (e) { folds = {}; }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e && e.textContent !== t) e.textContent = t; }
  function btn(c, x, f) { var b = mk('button', c, x); b.type = 'button'; b.addEventListener('click', f); return b; }
  function words(t) { return H ? H.text(t) : t; }

  var tab = mk('button', '', 'Procedures'), pane = mk('div', 'tabpane pr-pane'), body = document.querySelector('.tab-body'); tab.setAttribute('data-tab', 'procedures'); pane.setAttribute('data-pane', 'procedures');
  tab.setAttribute('data-scanner-hint', 'Procedures. Numbered steps for running the plant, to read or to work through at your own pace.');
  bar.insertBefore(tab, bar.children[1] || null); bar.classList.add('pr-four'); body.insertBefore(pane, document.getElementById('instructorCard').nextSibling);
  pane.addEventListener('keydown', function (e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest('.pr-walk, .pr-mark, .pr-fold, .pr-q')) e.preventDefault(); });   // a key held down answers no question and marks once
  body.addEventListener('scroll', function () { if (on()) top[open || 'index'] = body.scrollTop; }, { passive: true });
  function on() { return tab.classList.contains('on'); }
  function all() { return H.service().procMarks || (H.service().procMarks = {}); }
  /* a reading that stands at its limit does not flicker: a change shows once it has lasted a second (10 broadcasts); at once on a plant that stands still, after the clock went back (a Rewind), or where nobody has looked for more than a second: until 2026-12-28 the
   * index opened with what it had last seen, and said "Fits the plant now" at 100 MW of a procedure for 10 MW. Index and page both ask here */
  function grade(q) {
    var g = H.grade(last, q), k = JSON.stringify([q.p, q.op, q.v]), z = seen[k], w = Date.now(); if (!z || w - z.w > 1500 || z.epoch !== last.metadata.timeline_epoch || last.metadata.sim_time < z.t || last.metadata.running === false) z = seen[k] = { met: g.met, n: 0, at: last, t: last.metadata.sim_time, epoch: last.metadata.timeline_epoch };
    z.w = w; if (z.at !== last) { z.at = last; z.t = last.metadata.sim_time; z.n = g.met === z.met ? 0 : z.n + 1; if (z.n >= 10) { z.met = g.met; z.n = 0; } } return { met: z.met, value: g.value };
  }

  /* ---- folding: a heading that is a button, as wide as the page. `under` is what it folds */
  function keep(k, shut) { if (shut) folds[k] = 1; else delete folds[k]; try { localStorage.setItem(FOLDS, JSON.stringify(folds)); } catch (e) { /* folds has it */ } }
  function fold(k, c, level, under, after) {
    var h = mk('div', c), b = h.appendChild(btn('pr-fold', null, function () { set(!under.hidden); keep(k, under.hidden); after(); })); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', level); b.setAttribute('data-fold', k); b.appendChild(mk('i', 'pr-arrow')).setAttribute('aria-hidden', 'true');
    function set(shut) { under.hidden = !!shut; b.setAttribute('aria-expanded', String(!shut)); } set(folds[k]); b.unfold = function () { if (under.hidden) { set(false); keep(k, false); after(); } }; return h;
  }
  function unfold(k) { var b = pane.querySelector('[data-fold="' + k + '"]'); if (b) b.unfold(); return b; }

  /* ---- the index */
  function fitNow() { return JSON.stringify(P.INDEX.filter(function (e) { return e.walk; }).map(function (e) { return [e.id, P.fits(e.id, grade) ? 'Fits the plant now' : '']; }).filter(function (q) { return q[1]; })); }
  function rowsOf(e) {
    var o = e.ready && P.build(e.id), g = o && P.progress(all(), o); return g && g.any ? g.done + ' of ' + g.of + ' done' + (g.old ? ', some on an earlier plant' : '') : e.ready ? '' : 'Not written yet';
  }
  /* THE ORDER IS FIXED: the plant's cycle, heat up to cool down (owner, 2026-12-26: a control that moves is a control lost). What fits the plant now is marked in its own column, so nothing moves when it changes */
  function drawIndex() {
    var q = find.trim().toLowerCase(), any = 0, L = pane.querySelector('.pr-list'); if (!L) {
      pane.textContent = ''; var s = pane.appendChild(mk('input', 'pr-find')); s.type = 'search'; s.placeholder = 'Find a procedure'; s.setAttribute('aria-label', 'Find a procedure'); s.value = find; s.addEventListener('input', function () { find = s.value; drawIndex(); });
      L = pane.appendChild(mk('div', 'pr-list'));
    }
    L.textContent = '';
    P.GROUPS.forEach(function (g) {
      var E = P.INDEX.filter(function (e) { return e.group === g[0] && (!q || (e.title + ' ' + e.desc + ' ' + g[1]).toLowerCase().indexOf(q) >= 0); }); if (!E.length) return; any = 1;
      var G = mk('div', 'pr-under'), h;
      if (q) { h = L.appendChild(mk('div', 'pr-group', g[1])); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', 2); }   // a search shows what it finds, folded or not
      else { h = L.appendChild(fold('index:' + g[0], 'pr-group', 2, G, paintFit)); h.firstChild.appendChild(mk('span', 'pr-ft', g[1])); h.firstChild.appendChild(mk('em', 'pr-fit')); h.firstChild.appendChild(mk('em', 'pr-n')); } L.appendChild(G);
      E.forEach(function (e) {
        var b = G.appendChild(btn('pr-item', null, function () { show(e.id); })), n = rowsOf(e), d; b.setAttribute('data-proc', e.id); b.appendChild(mk('b', '', e.title)); b.appendChild(mk('em', 'pr-fit'));
        if (n || e.desc) { d = b.appendChild(mk('span', '', words(e.desc))); if (n) d.appendChild(mk('i', '', n)); if (!e.desc) d.className = 'pr-lone'; }
      });
    });
    if (!any) L.appendChild(mk('div', 'pr-note', 'No procedure matches these words.')); paintFit();
  }
  function paintFit() {
    var fit = {}; JSON.parse(order || '[]').forEach(function (q) { fit[q[0]] = q; }); pane.querySelectorAll('.pr-item').forEach(function (b) { var q = fit[b.getAttribute('data-proc')] || [], f = b.querySelector('.pr-fit'); b.classList.toggle('pr-quiet', !q[1]); put(f, q[1] || ''); });
    pane.querySelectorAll('.pr-group > .pr-fold').forEach(function (b) { var G = b.parentNode.nextSibling, n = G.querySelectorAll('.pr-item').length; put(b.querySelector('.pr-n'), G.hidden ? n + ' procedures' : ''); put(b.querySelector('.pr-fit'), G.hidden && G.querySelector('.pr-item:not(.pr-quiet)') ? 'Fits the plant now' : ''); });
  }

  /* ---- one procedure */
  function markBtn(l) {
    var b = mk('button', 'pr-mark'); b.type = 'button'; b.setAttribute('data-mark', l.no); b.setAttribute('aria-describedby', 'prt' + l.no); return b;   // the one stop of its line for the keyboard; its click is the line's
  }
  function paintMarks() {
    var made = 0, going = 0, m = P.marks(all(), proc), g = P.progress(all(), proc);
    pane.querySelectorAll('[data-mark]').forEach(function (b) { var v = m[b.getAttribute('data-mark')] || 0, t = b.getAttribute('data-mark') + ' ' + P.MARK[v]; if (b.getAttribute('aria-label') === t) return; b.setAttribute('aria-label', t); b.innerHTML = v ? RD.CklShort.markSvg(v === 2 ? 'done' : 'now') : '<span class="pr-spot"></span>'; var L = b.parentNode; L.classList.toggle('pr-did', v === 2); L.classList.toggle('pr-now', v === 1); put(L.querySelector('.pr-word'), ['', 'Started', 'Done'][v]); });
    proc.steps.forEach(function (s) { var e = pane.querySelector('[data-goal="' + s.no + '"]'), y = P.stepDone(all(), proc, s), D = s.lines.filter(function (l) { return l.kind === 'do'; }), n = D.filter(function (l) { return m[l.no] === 2; }).length, run = s.lines.some(function (l) { return m[l.no] === 1; }), shut = pane.querySelector('[data-fold="' + open + ':' + s.no + '"]').getAttribute('aria-expanded') === 'false', r = e.querySelector('.pr-run');
      if (y) made++; if (run) going = 1; e.classList.toggle('pr-all', y); put(e.querySelector('.pr-alld'), y ? 'Done' : n || shut ? n + ' of ' + D.length + ' done' : ''); ringOf(r, shut && run); });
    var Z = pane.querySelector('[data-fold="' + open + ':start"]'); ringOf(Z.querySelector('.pr-run'), Z.getAttribute('aria-expanded') === 'false' && proc.start.rows.some(function (r) { return m[r.no] === 1; }));
    var S = pane.querySelector('[data-fold="' + open + ':steps"]'); if (S) { var c = S.getAttribute('aria-expanded') === 'false'; put(S.querySelector('.pr-n'), c ? made + ' of ' + proc.steps.length + ' steps done' : ''); ringOf(S.querySelector('.pr-run'), c && going); }
    var X = pane.querySelector('[data-fold="' + open + ':wrong"]'); if (X) put(X.querySelector('.pr-n'), X.getAttribute('aria-expanded') === 'false' ? proc.wrong.length + ' cases' : '');
    put(pane.querySelector('.pr-count'), g.any ? g.done + ' of ' + g.of + ' done' : ''); pane.querySelector('.pr-clear').hidden = !g.any || g.old; pane.querySelector('.pr-old').hidden = !g.old;
  }
  function ringOf(r, y) { if (!r || !!r.firstChild === !!y) return; r.innerHTML = y ? RD.CklShort.markSvg('now') : ''; if (y) { r.setAttribute('role', 'img'); r.setAttribute('aria-label', 'a line in it is started'); } else { r.removeAttribute('role'); r.removeAttribute('aria-label'); } }
  /* "If Coolant temp reads 577 °F or more," | "tap INSERT 3 times": the words that say when, apart from what to do */
  function when(t) { var m = /^((?:[A-Z][a-z, ]+ tab: )?(?:if|after|when|each time)\b(?:\([^)]*\)|"[^"]*"|[^("])*?[,:]) (?=(?:do not|then|the|leave|wait|tap|type|press|lower|raise|hold|insert|withdraw|plot|read|check|close|open|take|go|stop|set|turn|repeat|and wait|it|you|add|use)\b)/i.exec(t); return m ? [m[1], t.slice(m[1].length)] : ['', t]; }
  function grid(q) { var T = mk('table', 'pr-table'), row = function (host, tag, r) { var R = host.appendChild(mk('tr')); r.forEach(function (x) { var c = R.appendChild(mk(tag, '', x)); if (tag === 'th') c.scope = 'col'; }); }; row(T.appendChild(mk('thead')), 'th', q.head); var B = T.appendChild(mk('tbody')); q.rows.forEach(function (r) { row(B, 'td', r); }); return T; }
  function line(l) {
    var r = mk('div', 'pr-line pr-' + l.kind); r.setAttribute('data-line', l.no); r.appendChild(markBtn(l)); r.appendChild(mk('span', 'pr-no', l.no)); var t = r.appendChild(mk('div', 'pr-t')), x0 = null; t.id = 'prt' + l.no;
    r.addEventListener('mousedown', function (e) { x0 = [e.clientX, e.clientY]; if (e.detail > 1) e.preventDefault(); });   // two quick clicks are two marks, not a word selected
    r.addEventListener('click', function (e) {
      if (e.target.closest('a, summary, button:not(.pr-mark)') || !r.querySelector('.pr-mark')) return;
      var S = window.getSelection(), ring = e.target.closest('.pr-mark'), drag = e.detail && x0 && Math.abs(e.clientX - x0[0]) + Math.abs(e.clientY - x0[1]) > 6; if (!ring && (drag || e.detail && S && !S.isCollapsed && S.containsNode(r, true))) return;   // the ring is only a ring: it always marks
      P.step(all(), proc, l.no); had = JSON.stringify(all()); paintMarks();
    });
    if (l.kind === 'keep') t.appendChild(mk('small', '', 'Continuous action')); var x = t.appendChild(mk('span')), w = l.kind === 'if' ? when(words(l.t)) : ['', words(l.t)]; if (w[0]) x.appendChild(mk('b', 'pr-when', w[0])); x.appendChild(document.createTextNode(w[1])); t.appendChild(mk('i', 'pr-word')).setAttribute('aria-hidden', 'true'); if (l.table) t.appendChild(grid(l.table)); if (l.warp) t.appendChild(mk('small', 'pr-warp', 'Time warp: up to ' + l.warp));
    if (l.hl && l.hl.length) { r.addEventListener('pointerenter', function () { RD.Highlight.enter(l.hl); }); r.addEventListener('pointerleave', function () { RD.Highlight.clearHover(); }); }   // the controls it names, outlined as the board outlines a reading's own; no tab opens, nothing blinks
    return r;
  }
  function section(s) {
    var d = mk('section', 'pr-step'), U = mk('div', 'pr-under'), step = /^2/.test(s.no), h = d.appendChild(fold(open + ':' + s.no, 'pr-goal', 3, U, paintMarks)), b = h.firstChild; h.setAttribute('data-goal', s.no); b.appendChild(mk('span', 'pr-no', s.no)); var t = b.appendChild(mk('span', 'pr-ft')); t.appendChild(mk('span', '', words(s.goal)));
    var under = [s.span, s.place, s.minutes && 'About ' + [].concat(s.minutes).join(' to ') + ' plant-minutes'].filter(Boolean).join(' \u00b7 '); if (under) t.appendChild(mk('small', '', under)); b.appendChild(mk('span', 'pr-run')); if (step) b.appendChild(mk('em', 'pr-alld')); d.appendChild(U);
    if (s.why && !step) U.appendChild(mk('div', 'pr-why', words(s.why)));
    var at = U; s.lines.forEach(function (l) { if (l.kind === 'keep') at = U.appendChild(mk('div', 'pr-held')); at.appendChild(line(l)); });   // the bar beside a Continuous action and the lines it holds for: to the end of its step
    if (s.why && step) { var w = U.appendChild(mk('details', 'pr-more')); w.appendChild(mk('summary', '', 'Why')); w.appendChild(mk('p', '', words(s.why))); }
    return d;
  }
  /* the step the player is in: the first with a circle, else the last with a mark; for the count of the "?" */
  function stepNow() { var m = P.marks(all(), proc), L = proc.steps.filter(function (s) { return s.lines.some(function (l) { return m[l.no] === 1; }); }), D = proc.steps.filter(function (s) { return s.lines.some(function (l) { return m[l.no]; }); }); return (L[0] || D[D.length - 1] || { no: '' }).no; }
  function howTo(q) {
    var d = mk('div', 'pr-how'); d.hidden = true; d.id = 'prHow'; ['Press a line when you start it: a circle. Press it again when it is done: an X. A third press clears it.', 'A dashed circle: do this line only if its first words are true. A bar: the Continuous action at its top holds for all lines beside it.', 'Times are plant time. After a time warp, go back to 1\u00d7 before the next action.'].forEach(function (t) { d.appendChild(mk('p', '', t)); });
    q.setAttribute('aria-label', 'How this page works'); q.setAttribute('aria-controls', 'prHow'); q.setAttribute('aria-expanded', 'false'); q.addEventListener('click', function () { d.hidden = !d.hidden; q.setAttribute('aria-expanded', String(!d.hidden)); if (!d.hidden && H.help) H.help('procedures:' + open + (stepNow() && ':' + stepNow())); }); return d;
  }
  function drawProc() {
    var e = P.entry(open), h; proc = P.build(open); pane.textContent = '';
    var H0 = pane.appendChild(mk('div', 'pr-top')), q; H0.appendChild(btn('btn ghost pr-back', '\u2039 All procedures', function () { show(null); })); h = pane.appendChild(mk('div', 'pr-title', e.title)); h.setAttribute('role', 'heading'); h.tabIndex = -1;
    if (!proc) { pane.appendChild(mk('div', 'pr-note', 'This procedure is not written yet.')); return; }
    if (!e.ready) proc.steps = [], proc.wrong = [];
    else pane.appendChild(mk('div', 'pr-purpose', words(proc.purpose)));
    if (e.ready) { q = H0.appendChild(btn('btn ghost pr-q', '?', function () { })); pane.insertBefore(howTo(q), h); }
    pane.appendChild(mk('div', 'pr-walk'));
    var c = pane.appendChild(mk('div', 'pr-bar')); c.appendChild(mk('span', 'pr-count')); var clear = function () { delete all()[open]; had = JSON.stringify(all()); paintMarks(); h.focus({ preventScroll: true }); }; c.appendChild(btn('btn ghost pr-clear', 'Clear all marks', clear));
    var w = pane.appendChild(mk('div', 'pr-note pr-old')); w.hidden = true; w.appendChild(mk('span', '', 'You made some of these marks on an earlier plant. They may not fit this one. ')); w.appendChild(btn('pr-link', 'Clear the marks', clear));
    var part = function (k, no, name, after) { var U = mk('div', 'pr-under'), h = pane.appendChild(fold(open + ':' + k, 'pr-h', 2, U, after)); h.firstChild.appendChild(mk('span', 'pr-no', no)); h.firstChild.appendChild(mk('span', 'pr-ft', name)); h.firstChild.appendChild(mk('span', 'pr-run')); h.firstChild.appendChild(mk('em', 'pr-n')); return pane.appendChild(U); }, U;
    U = part('start', '1', proc.start.title, function () { paintMarks(); live(); }); proc.start.rows.forEach(function (r) { var x = U.appendChild(line({ kind: 'cond', no: r.no, t: r.text })); x.querySelector('.pr-t').appendChild(mk('div', 'pr-help')); x.appendChild(mk('em', 'pr-live')); });
    if (e.ready) { U = part('steps', '2', 'Steps', paintMarks); proc.steps.forEach(function (s) { U.appendChild(section(s)); }); if (proc.outcome) U.appendChild(mk('div', 'pr-purpose', words(proc.outcome))); U = part('wrong', '3', 'If something goes wrong', paintMarks); proc.wrong.forEach(function (s) { U.appendChild(section(s)); }); }
    else pane.appendChild(mk('div', 'pr-note', 'The steps are not written yet. The walkthrough shows them.'));
    paintMarks(); live();
  }
  /* "Go to: Cool the plant down": the other procedure that fits */
  function link(host, say, go) { var k = say + '|' + (go || ''); if (host.getAttribute('data-k') === k) return; host.setAttribute('data-k', k); host.textContent = ''; if (say) host.appendChild(mk('span', '', words(say))); if (go) host.appendChild(btn('pr-link', 'Go to: ' + P.entry(go).title + ' \u203a', function () { show(go); unfold(go + ':start'); unfold(go + ':steps'); body.scrollTop = 0; })); }
  function live() {
    if (!proc || !last) return; var S = P.state(open, grade), R = pane.querySelectorAll('.pr-cond');
    S.rows.forEach(function (r, i) { var e = R[i]; if (!e) return; var v = e.querySelector('.pr-live'), c = 'pr-live ' + (r.met ? 'pr-ok' : 'pr-un'), t = (r.met ? '\u2713 ' : 'Not met: ') + words(P.fmt(r.p, r.value)); if (v.className !== c) v.className = c; if (v.textContent !== t && (!v.at || Date.now() - v.at > 500)) { v.at = Date.now(); put(v, t); } link(e.querySelector('.pr-help'), r.say, r.go); });
    var f = pane.querySelector('[data-fold="' + open + ':start"]'), n = S.rows.filter(function (r) { return r.met; }).length; put(f.querySelector('.pr-n'), f.getAttribute('aria-expanded') === 'false' ? n + ' of ' + S.rows.length + ' met' : ''); f.classList.toggle('pr-lack', !S.ok);
    walkBox(S.ok, P.walkFits(open, grade));
  }
  /* WALK ME THROUGH IT (owner, 2026-12-28: "we could have a button to take the player through the walkthrough for that procedure"). The conditions are met: it runs on the plant as it stands (`own`, only where that
   * was measured), and the walkthrough's own start is the quieter choice. Not met: it loads its own start and asks once, because the plant that is there cannot be brought back */
  function walkBox(ok, fit) {
    var e = P.entry(open), b = pane.querySelector('.pr-walk'), busy = H.busy(last), mine = busy === e.walk, use = fit && e.own, name = H.startName(proc.from), k = [open, mine, !!busy, use, ok, ask, H.offered(e.walk)].join(); if (b.getAttribute('data-k') === k) return; b.setAttribute('data-k', k); b.textContent = ''; if (!H.offered(e.walk)) return;
    if (busy) { b.appendChild(mk('span', 'pr-note', mine ? 'This walkthrough is running.' : busy === 'other' ? 'Something else is running. A walkthrough can start when it has ended.' : 'Another walkthrough is running. End it first.')); if (mine) b.appendChild(btn('pr-link', 'Go to it \u203a', function () { H.tab('instructor'); })); return; }
    if (ask) { var Q = b.appendChild(mk('p', '', 'This loads a new plant: ' + name + '. The plant you have now is lost unless you save it first (Settings, Save).')); Q.tabIndex = -1; b.appendChild(btn('btn pr-go', 'Replace my plant', function () { go(false); })); b.appendChild(btn('btn ghost', 'Cancel', function () { ask = false; live(); pane.querySelector('.pr-go').focus({ preventScroll: true }); })); Q.focus({ preventScroll: true }); return; }
    var other = function () { ask = true; live(); };
    b.appendChild(btn('btn pr-go', 'Walk me through it', use ? function () { go(true); } : other)); b.appendChild(mk('span', 'pr-note', (e.example ? 'A fixed example, ' + e.example + '. ' : '') + (use ? 'Uses your plant as it is now.' : ok ? 'It loads its own plant: ' + name + '.' : 'Your plant does not meet the prerequisites. The walkthrough loads its own plant: ' + name + '.')));
    if (use) b.appendChild(btn('pr-link', 'Start from ' + name + ' instead', other));
  }
  function go(own) { var e = P.entry(open), id = open; ask = false; walking = { id: id, walk: e.walk, on: false, epoch: null }; H.walk(e.walk, own ? null : proc.from); }

  function show(id) { ask = false; if (RD.Highlight) RD.Highlight.clearHover(); open = id; proc = null; if (id) drawProc(); else { pane.textContent = ''; order = fitNow(); drawIndex(); } body.scrollTop = id ? 0 : top.index || 0; if (id) pane.querySelector('.pr-title').focus({ preventScroll: true }); }
  RD.ProcView = {
    attach: function (h) { H = h; },
    nameOf: function (id) { return walking && walking.walk === id ? P.entry(walking.id).title : ''; },   // the head of a walkthrough started here
    /* the tab comes into sight */
    shown: function (s) { last = s || last; if (!last || !H) return; if (open && proc) { paintMarks(); live(); } else if (!open) { order = fitNow(); drawIndex(); } body.scrollTop = top[open || 'index'] || 0; },
    tick: function (s) {
      if (!H || !s) return; last = s; var hide = !H.here(); if (tab.hidden !== hide) { tab.hidden = hide; if (hide && on()) H.tab('instructor'); } if (hide) return;
      /* the walkthrough started here has ended: back to its procedure. Another one started from its card, or another plant: that one has the panel now */
      if (walking) { var w = H.busy(s); if (w === walking.walk) { walking.on = true; walking.step = s.instructor.checklist.step_index + 1; walking.epoch = s.metadata.timeline_epoch; } else if (walking.on) { var back = !w && s.metadata.timeline_epoch === walking.epoch && walking.id, n = walking.step; walking = null; if (back) { if (open !== back) show(back); H.tab('procedures'); unfold(back + ':steps'); var b = P.entry(back).start ? null : unfold(back + ':2.' + n); if (b && n > 1) b.scrollIntoView({ block: 'nearest' }); } } }
      if (!on()) return; var now = JSON.stringify(all()); if (now !== had) { had = now; if (proc) paintMarks(); else drawIndex(); }   // a loaded game
      if (proc) live(); else if (!open) { var f = fitNow(); if (f !== order) { order = f; paintFit(); } }
    },
    /* the units were changed: the same page again, at the same place, with what was open still open */
    units: function () { if (!H || !last) return; if (!open) { drawIndex(); return; } if (!proc) return; var y = body.scrollTop, w = [].map.call(pane.querySelectorAll('.pr-more'), function (d) { return d.open; }); var hw = pane.querySelector('.pr-how'), sh = hw && !hw.hidden; drawProc(); if (sh) { pane.querySelector('.pr-how').hidden = false; pane.querySelector('.pr-q').setAttribute('aria-expanded', 'true'); } pane.querySelectorAll('.pr-more').forEach(function (d, i) { d.open = w[i]; }); if (on()) body.scrollTop = y; },
    show: function (id) { show(id); H.tab('procedures'); }, state: function () { return { open: open, order: order, ask: ask, walking: walking }; }
  };
})();
