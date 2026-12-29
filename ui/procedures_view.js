/* RD.ProcView: the Procedures tab of the side panel, on the new desktop board (owner, 2026-12-28: "We should add a procedures tab to the right hand panel."; "The player could then bring up procedures for
 * whatever they want to do"). The procedures themselves are RD.Procedures (ui/procedures.js); this file draws the index and one open procedure and keeps the player's marks.
 *
 * THE MARKS ARE THE PLAYER'S OWN (owner, 2026-12-28: "allow a player to click to the left to add a circle and click that circle to add an x. An additional click can clear them. This lets the player run the
 * procedure at their own pace."): nothing is graded, no order is asked for, several circles may stand. They live in service.procMarks, go into the save, and no Rewind and no walkthrough changes them; on another plant
 * they stay, and the page says so and offers to clear them. The whole line is the place to click, and an empty ring always stands at its left (owner, 2026-12-28: "It needs to be obvious you can click to the left of the step, or maybe we let them click
 * anywhere on the step to circle/x it"). A link in a line keeps its own click, and selecting its text marks nothing.
 * Nothing here commands the plant or the clock. The live readings of section 1 are graded by the Instructor layer (instrument first), given by app.js in attach(). A phone has no tab strip: the tab is not there yet. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, P = RD.Procedures, bar = document.getElementById('tabbar');
  if (!P || !bar || !RD.BoardChoice || RD.BoardChoice.classic) return;
  var H = null, open = null, proc = null, ask = false, last = null, seen = {}, had = null, order = '', walking = null, top = { index: 0 }, find = '';
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e && e.textContent !== t) e.textContent = t; }
  function btn(c, x, f) { var b = mk('button', c, x); b.type = 'button'; b.addEventListener('click', f); return b; }
  function words(t) { return H ? H.text(t) : t; }

  var tab = mk('button', '', 'Procedures'), pane = mk('div', 'tabpane pr-pane'), body = document.querySelector('.tab-body'); tab.setAttribute('data-tab', 'procedures'); pane.setAttribute('data-pane', 'procedures');
  tab.setAttribute('data-scanner-hint', 'Procedures. Numbered steps for running the plant, to read or to work through at your own pace.');
  bar.insertBefore(tab, bar.children[1] || null); bar.classList.add('pr-four'); body.insertBefore(pane, document.getElementById('instructorCard').nextSibling);
  pane.addEventListener('keydown', function (e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest('.pr-walk, .pr-mark')) e.preventDefault(); });   // a key held down answers no question and marks once
  body.addEventListener('scroll', function () { if (on()) top[open || 'index'] = body.scrollTop; }, { passive: true });
  function on() { return tab.classList.contains('on'); }
  function all() { return H.service().procMarks || (H.service().procMarks = {}); }
  /* a reading that stands at its limit does not flicker: a change shows once it has lasted a second (10 broadcasts); at once on a plant that stands still, after the clock went back (a Rewind), or where nobody has looked for more than a second: until 2026-12-28 the
   * index opened with what it had last seen, and said "Applicable now" at 100 MW of a procedure for 10 MW. Index and page both ask here */
  function grade(q) {
    var g = H.grade(last, q), k = JSON.stringify([q.p, q.op, q.v]), z = seen[k], w = Date.now(); if (!z || w - z.w > 1500 || z.epoch !== last.metadata.timeline_epoch || last.metadata.sim_time < z.t || last.metadata.running === false) z = seen[k] = { met: g.met, n: 0, at: last, t: last.metadata.sim_time, epoch: last.metadata.timeline_epoch };
    z.w = w; if (z.at !== last) { z.at = last; z.t = last.metadata.sim_time; z.n = g.met === z.met ? 0 : z.n + 1; if (z.n >= 10) { z.met = g.met; z.n = 0; } } return { met: z.met, value: g.value };
  }

  /* ---- the index */
  function fitNow() { return P.INDEX.filter(function (e) { return e.walk && P.fits(e.id, grade); }).map(function (e) { return e.id; }).join(' '); }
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
      L.appendChild(mk('div', 'pr-group', g[1])).setAttribute('role', 'heading');
      E.forEach(function (e) {
        var b = L.appendChild(btn('pr-item', null, function () { show(e.id); })), n = rowsOf(e), d; b.setAttribute('data-proc', e.id); b.appendChild(mk('b', '', e.title)); b.appendChild(mk('em', 'pr-fit'));
        if (n || e.desc) { d = b.appendChild(mk('span', '', words(e.desc))); if (n) d.appendChild(mk('i', '', n)); }
      });
    });
    if (!any) L.appendChild(mk('div', 'pr-note', 'No procedure matches these words.')); paintFit();
  }
  function paintFit() { var fit = order.split(' '); pane.querySelectorAll('.pr-item').forEach(function (b) { var y = fit.indexOf(b.getAttribute('data-proc')) >= 0; b.classList.toggle('pr-quiet', !y); put(b.querySelector('.pr-fit'), y ? 'Applicable now' : ''); }); }

  /* ---- one procedure */
  function markBtn(l) {
    var b = mk('button', 'pr-mark'); b.type = 'button'; b.setAttribute('data-mark', l.no); b.setAttribute('aria-describedby', 'prt' + l.no); return b;   // the one stop of its line for the keyboard; its click is the line's
  }
  function paintMarks() {
    var m = P.marks(all(), proc), g = P.progress(all(), proc);
    pane.querySelectorAll('[data-mark]').forEach(function (b) { var v = m[b.getAttribute('data-mark')] || 0, t = b.getAttribute('data-mark') + ' ' + P.MARK[v]; if (b.getAttribute('aria-label') === t) return; b.setAttribute('aria-label', t); b.innerHTML = v ? RD.CklShort.markSvg(v === 2 ? 'done' : 'now') : '<span class="pr-spot"></span>'; b.parentNode.classList.toggle('pr-did', v === 2); });
    proc.steps.forEach(function (s) { var e = pane.querySelector('[data-goal="' + s.no + '"]'), y = P.stepDone(all(), proc, s); e.classList.toggle('pr-all', y); put(e.querySelector('.pr-alld'), y ? 'Done' : ''); });
    put(pane.querySelector('.pr-count'), g.any ? g.done + ' of ' + g.of + ' done' : ''); pane.querySelector('.pr-clear').hidden = !g.any || g.old; pane.querySelector('.pr-old').hidden = !g.old;
  }
  function line(l) {
    var r = mk('div', 'pr-line pr-' + (l.kind || 'cond')); r.setAttribute('data-line', l.no); r.appendChild(markBtn(l)); r.appendChild(mk('span', 'pr-no', l.no)); var t = r.appendChild(mk('div', 'pr-t')), x0 = null; t.id = 'prt' + l.no;
    r.addEventListener('mousedown', function (e) { x0 = [e.clientX, e.clientY]; if (e.detail > 1) e.preventDefault(); });   // two quick clicks are two marks, not a word selected
    r.addEventListener('click', function (e) {
      if (e.target.closest('a, summary, button:not(.pr-mark)') || !r.querySelector('.pr-mark')) return;
      var S = window.getSelection(), ring = e.target.closest('.pr-mark'), drag = e.detail && x0 && Math.abs(e.clientX - x0[0]) + Math.abs(e.clientY - x0[1]) > 6; if (!ring && (drag || e.detail && S && !S.isCollapsed && S.containsNode(r, true))) return;   // the ring is only a ring: it always marks
      P.step(all(), proc, l.no); had = JSON.stringify(all()); paintMarks();
    });
    if (l.kind === 'keep') t.appendChild(mk('small', '', 'Continuous action')); t.appendChild(mk('span', '', words(l.t || l.text)));
    if (l.hl && l.hl.length) { r.addEventListener('pointerenter', function () { RD.Highlight.enter(l.hl); }); r.addEventListener('pointerleave', function () { RD.Highlight.clearHover(); }); }   // the controls it names, outlined as the board outlines a reading's own; no tab opens, nothing blinks
    return r;
  }
  function section(s) {
    var d = mk('section', 'pr-step'), h = d.appendChild(mk('div', 'pr-goal')); h.setAttribute('data-goal', s.no); h.setAttribute('role', 'heading'); h.appendChild(mk('span', 'pr-no', s.no)); var t = h.appendChild(mk('div', 'pr-t')); t.appendChild(mk('span', '', words(s.goal))); t.appendChild(mk('i', 'pr-alld'));
    var under = [s.tab && s.tab + ' tab', s.span, s.minutes && 'About ' + [].concat(s.minutes).join(' to ') + ' plant-minutes', s.warp && 'Wait: up to ' + s.warp].filter(Boolean).join('. '); if (under) t.appendChild(mk('small', '', under));
    if (s.why && /^3/.test(s.no)) d.appendChild(mk('div', 'pr-why', words(s.why)));
    s.lines.forEach(function (l) { d.appendChild(line(l)); });
    if (s.why && !/^3/.test(s.no)) { var w = d.appendChild(mk('details', 'pr-more')); w.appendChild(mk('summary', '', 'Why')); w.appendChild(mk('p', '', words(s.why))); }
    return d;
  }
  function drawProc() {
    var e = P.entry(open), h; proc = P.build(open); pane.textContent = '';
    pane.appendChild(btn('btn ghost pr-back', '\u2039 All procedures', function () { show(null); })); h = pane.appendChild(mk('div', 'pr-title', e.title)); h.setAttribute('role', 'heading'); h.tabIndex = -1;
    if (!proc) { pane.appendChild(mk('div', 'pr-note', 'This procedure is not written yet.')); return; }
    if (!e.ready) proc.steps = [], proc.wrong = [];
    else pane.appendChild(mk('div', 'pr-purpose', words(proc.purpose)));
    pane.appendChild(mk('div', 'pr-walk'));
    var c = pane.appendChild(mk('div', 'pr-bar')); c.appendChild(mk('span', 'pr-count')); var clear = function () { delete all()[open]; had = JSON.stringify(all()); paintMarks(); h.focus({ preventScroll: true }); }; c.appendChild(btn('btn ghost pr-clear', 'Clear all marks', clear));
    var w = pane.appendChild(mk('div', 'pr-note pr-old')); w.hidden = true; w.appendChild(mk('span', '', 'You made some of these marks on an earlier plant. They may not fit this one. ')); w.appendChild(btn('pr-link', 'Clear the marks', clear));
    pane.appendChild(mk('div', 'pr-how', 'Press a line to circle it: started. Press again to cross it off: done. A third press clears it. A line marked Continuous action holds for the whole step. An "If" line that did not apply needs no mark. A line that names no tab means the top of the control panel, the gauges or the diagram. Times are plant time. Time warp makes the waits shorter, but this tab does not slow the plant down for you: go back to 1\u00d7 before the next action.'));
    var head = function (n, t) { pane.appendChild(mk('div', 'pr-h', n + ' ' + t)).setAttribute('role', 'heading'); };
    head('1', proc.start.title); proc.start.rows.forEach(function (r) { var x = pane.appendChild(line(r)); x.querySelector('.pr-t').appendChild(mk('em', 'pr-live')); x.querySelector('.pr-t').appendChild(mk('div', 'pr-help')); });
    if (e.ready) { head('2', 'Steps'); proc.steps.forEach(function (s) { pane.appendChild(section(s)); }); if (proc.outcome) pane.appendChild(mk('div', 'pr-purpose', words(proc.outcome))); head('3', 'If something goes wrong'); proc.wrong.forEach(function (s) { pane.appendChild(section(s)); }); }
    else pane.appendChild(mk('div', 'pr-note', 'The steps are not written yet. The walkthrough shows them.'));
    paintMarks(); live(); if (!e.ready) pane.querySelectorAll('.pr-mark').forEach(function (b) { b.remove(); });
  }
  /* "Go to: Cool the plant down": the other procedure that fits */
  function link(host, say, go) { var k = say + '|' + (go || ''); if (host.getAttribute('data-k') === k) return; host.setAttribute('data-k', k); host.textContent = ''; if (say) host.appendChild(mk('span', '', words(say))); if (go) host.appendChild(btn('pr-link', 'Go to: ' + P.entry(go).title + ' \u203a', function () { show(go); })); }
  function live() {
    if (!proc || !last) return; var S = P.state(open, grade), R = pane.querySelectorAll('.pr-cond');
    S.rows.forEach(function (r, i) { var e = R[i]; if (!e) return; var v = e.querySelector('.pr-live'), c = 'pr-live ' + (r.met ? 'pr-ok' : 'pr-un'), t = (r.met ? '\u2713 ' : '! ') + words(P.fmt(r.p, r.value)); if (v.className !== c) { v.className = c; v.setAttribute('aria-label', r.met ? 'met' : 'not met'); } if (v.textContent !== t && (!v.at || Date.now() - v.at > 500)) { v.at = Date.now(); put(v, t); } link(e.querySelector('.pr-help'), r.say, r.go); });
    walkBox(S.ok);
  }
  /* WALK ME THROUGH IT (owner, 2026-12-28: "we could have a button to take the player through the walkthrough for that procedure"). The conditions are met: it runs on the plant as it stands (`own`, only where that
   * was measured), and the walkthrough's own start is the quieter choice. Not met: it loads its own start and asks once, because the plant that is there cannot be brought back */
  function walkBox(ok) {
    var e = P.entry(open), b = pane.querySelector('.pr-walk'), busy = H.busy(last), mine = busy === e.walk, use = ok && e.own, name = H.startName(proc.from), k = [open, mine, !!busy, use, ask, H.offered(e.walk)].join(); if (b.getAttribute('data-k') === k) return; b.setAttribute('data-k', k); b.textContent = ''; if (!H.offered(e.walk)) return;
    if (busy) { b.appendChild(mk('span', 'pr-note', mine ? 'This walkthrough is running.' : busy === 'other' ? 'Something else is running. A walkthrough can start when it has ended.' : 'Another walkthrough is running. End it first.')); if (mine) b.appendChild(btn('pr-link', 'Go to it \u203a', function () { H.tab('instructor'); })); return; }
    if (ask) { var Q = b.appendChild(mk('p', '', 'This loads a new plant: ' + name + '. The plant you have now is lost unless you save it first (Settings, Save).')); Q.tabIndex = -1; b.appendChild(btn('btn pr-go', 'Replace my plant', function () { go(false); })); b.appendChild(btn('btn ghost', 'Cancel', function () { ask = false; live(); pane.querySelector('.pr-go').focus({ preventScroll: true }); })); Q.focus({ preventScroll: true }); return; }
    var other = function () { ask = true; live(); };
    b.appendChild(btn('btn pr-go', 'Walk me through it', use ? function () { go(true); } : other)); b.appendChild(mk('span', 'pr-note', use ? 'Uses your plant as it is now.' : ok ? 'It loads its own plant: ' + name + '.' : 'Your plant does not meet the conditions under 1. The walkthrough loads its own plant: ' + name + '.'));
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
      if (walking) { var w = H.busy(s); if (w === walking.walk) { walking.on = true; walking.epoch = s.metadata.timeline_epoch; } else if (walking.on) { var back = !w && s.metadata.timeline_epoch === walking.epoch && walking.id; walking = null; if (back) { if (open !== back) show(back); H.tab('procedures'); } } }
      if (!on()) return; var now = JSON.stringify(all()); if (now !== had) { had = now; if (proc) paintMarks(); else drawIndex(); }   // a loaded game
      if (proc) live(); else if (!open) { var f = fitNow(); if (f !== order) { order = f; paintFit(); } }
    },
    /* the units were changed: the same page again, at the same place, with what was open still open */
    units: function () { if (!H || !last) return; if (!open) { drawIndex(); return; } if (!proc) return; var y = body.scrollTop, w = [].map.call(pane.querySelectorAll('.pr-more'), function (d) { return d.open; }); drawProc(); pane.querySelectorAll('.pr-more').forEach(function (d, i) { d.open = w[i]; }); if (on()) body.scrollTop = y; },
    show: function (id) { show(id); H.tab('procedures'); }, state: function () { return { open: open, order: order, ask: ask, walking: walking }; }
  };
})();
