/* RD.BoardPanels: closing the panels round the diagram of the new desktop board (ui/board_cards.js), and the step line.
 *
 * Owner, 2026-12-25: "We could also make it obvious you can close the right panel if you want a bigger diagram on a small screen." The side panel, the chart and the alarms each have a Close
 * button; what is closed has a button in the bar under the diagram. This is the only way on the new board: the older board's focus button is hidden there.
 *
 * THE LAYOUT MOVES ONLY WHEN THE PLAYER MOVES IT. An alarm changes the color and the words of its button, whose size is fixed; it opens nothing. Starting a walkthrough or a lesson, or
 * asking to pick a moment on the chart, opens the part it needs. What the side panel leaves free goes to use (2026-12-25):
 * chart and alarms open: height is the diagram's limit, so it could not grow; it keeps its place to the pixel, the controls stay under the hand, the alarm list takes the free place beside it, with the step over it, and
 * the chart the whole width under it. Chart closed too: the alarm list stands beside the diagram in one column, and the diagram grows. Alarms closed too: the diagram stands against
 * the controls over the chart, more charts at its left (left_charts.js). All closed: it takes the whole window.
 *
 * THE STEP LINE has nothing of its own: step number and action come from RD.CklShort.line, checks, Rewind and Continue from the step drawn in the Instructor panel, and a press on its keys is
 * a press on that panel's keys. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, KEY = 'RD_CARD_PANELS', ON = !(RD.BoardChoice && RD.BoardChoice.classic), PARTS = { side: 'Instructor', alarms: 'Alarms', chart: 'Chart' };
  var closed = {}, el = null, seen = {}, applied = '', phone = false, last = null, stacked = window.matchMedia ? matchMedia('(max-width: 899px), (max-width: 1200px) and (max-aspect-ratio: 13/10)') : { matches: false };
  function $(i) { return document.getElementById(i); }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }
  function attr(e, k, v) { if (v == null) { if (e.hasAttribute(k)) e.removeAttribute(k); } else if (e.getAttribute(k) !== v) e.setAttribute(k, v); }
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; Object.keys(PARTS).forEach(function (k) { closed[k] = o[k] === true; }); closed.w = o.w > 300 && o.w < 901 ? o.w : 0; closed.at = o.at; } catch (e) { closed = {}; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(closed)); } catch (e) {} }
  function main() { return !!(RD.BoardCards && RD.BoardCards.state().on); }   // the Simplified plant has its own board and none of this
  function live() { return ON && main() && !!el && !phone && !stacked.matches; }

  function key(k, words, hint) {
    var b = mk('button', 'btn cp-key'); b.type = 'button'; b.id = 'cpKey-' + k; b.appendChild(mk('b', '', words)); b.setAttribute('data-scanner-hint', hint); return b;
  }
  function closer(k, host) {
    var b = mk('button', 'btn ghost cp-close', k === 'chart' ? 'Close the chart \u2715' : 'Close \u2715'), n = k === 'side' ? 'the side panel' : k === 'chart' ? 'the chart' : 'the alarm list'; b.type = 'button'; b.id = 'cpClose-' + k; b.setAttribute('aria-label', 'Close ' + n); b.title = 'Close ' + n;
    b.setAttribute('data-scanner-hint', 'Close ' + n + '. A button under the diagram brings it back. With the side panel, the chart and the alarms closed the diagram is at its largest.');
    b.addEventListener('click', function (e) { e.stopPropagation(); set(k, true, true); }); host.appendChild(b); return b;
  }
  function build() {
    var app = document.querySelector('.app'), plant = document.querySelector('.plant-area'), scan = $('scannerPanel'), bar = mk('div', 'cp-bar'), keys = mk('div', 'cp-keys'); el = { app: app, bar: bar, sim: document.querySelector('.sim-controls'), right: document.querySelector('.right-col'), keys: {}, close: {} };
    app.classList.add('cp'); scan.parentNode.insertBefore(bar, scan); bar.appendChild(scan); bar.appendChild(keys);
    el.keys.alarms = key('alarms', 'Alarms', 'Alarms. Opens the alarm list. The button names the newest alarm; it is yellow, or red for the most serious alarms.'); el.keys.alarms.setAttribute('data-alarms-key', ''); el.name = el.keys.alarms.appendChild(mk('span', 'cp-name'));
    el.keys.chart = key('chart', 'Chart', 'Chart. Opens the strip chart.'); el.keys.side = key('side', 'Instructor', '');
    el.menu = key('menu', 'Main Menu', 'Main Menu. Walkthroughs, scenarios, free play and reset.'); ['alarms', 'chart', 'side'].forEach(function (k) { keys.appendChild(el.keys[k]); el.keys[k].addEventListener('click', function () { if (k === 'side') { var t = document.querySelector('#tabbar [data-tab="instructor"]'); if (t) t.click(); } set(k, false, true); }); });   // the button bears the first tab's name: that tab, whichever was open last
    keys.appendChild(el.menu); el.menu.addEventListener('click', function () { $('mainMenuBtn').click(); });
    el.close.side = closer('side', $('tabbar')); el.close.chart = closer('chart', $('coShut')); el.close.alarms = closer('alarms', document.querySelector('.alarm-head'));
    var l = el.step = mk('div', 'cp-step'); l.hidden = true; l.setAttribute('role', 'region'); l.setAttribute('aria-label', 'Walkthrough step'); el.no = l.appendChild(mk('b', 'cp-no')); el.act = l.appendChild(mk('span', 'cp-act')); el.act.setAttribute('role', 'status'); el.need = l.appendChild(mk('span', 'cp-need'));
    el.back = l.appendChild(mk('button', 'btn cp-back', 'Rewind step')); el.go = l.appendChild(mk('button', 'btn cp-go', 'Continue \u25b6')); el.back.type = el.go.type = 'button';
    el.back.addEventListener('click', function () { press('[data-wt-rewind]'); }); el.go.addEventListener('click', function () { press('[data-ckl-check]'); }); plant.insertBefore(l, plant.firstChild);
    window.addEventListener('resize', function () { if (el && applied !== wanted()) apply(); });
  }
  /* the side panel's width with everything open, for this size of window: the same again when all is open, and the room beside the diagram while only the side panel is closed */
  function width() { return live() && closed.w && closed.at === innerWidth + 'x' + innerHeight && !(closed.chart && closed.alarms) ? closed.w : 0; }
  function press(q) { var b = $('cklRun').querySelector(q); if (b && !b.disabled) b.click(); }
  function wanted() { var on = live(), c = function (k) { return on && closed[k] ? 1 : 0; }; return [on ? 1 : 0, c('side'), c('chart'), c('alarms'), c('side') && el.stepOn ? 1 : 0].join(''); }
  function apply() {
    var w = wanted(), a = el.app.classList, side = w[1] === '1', chart = w[2] === '1', alarms = w[3] === '1'; if (w === applied) return; applied = w;
    a.toggle('cp-side', side); a.toggle('sim-hidden', side); a.toggle('cp-nochart', chart); a.toggle('cp-noalarms', alarms); a.toggle('cp-hold', side && !chart && !alarms); a.toggle('cp-tall', side && chart && !alarms); a.toggle('cp-line', w[4] === '1'); a.toggle('cp-any', side || chart || alarms);
    if (width()) el.app.style.setProperty('--simcol-w', closed.w + 'px');
    if (side) { if (el.sim.parentNode !== el.bar) el.bar.insertBefore(el.sim, el.bar.firstChild); } else if (el.sim.parentNode === el.bar) el.right.insertBefore(el.sim, el.right.firstChild);
    el.keys.side.hidden = el.menu.hidden = !side; el.keys.chart.hidden = !chart; el.keys.alarms.hidden = !alarms; el.step.hidden = w[4] !== '1';
    window.dispatchEvent(new Event('resize'));   // the board, the chart and the 1/M window fit themselves again
  }
  function set(k, shut, focus) {
    if (!el || !!closed[k] === !!shut) return; if (shut && live() && !closed.side && !closed.chart && !closed.alarms) { closed.w = Math.round(el.right.getBoundingClientRect().width); closed.at = innerWidth + 'x' + innerHeight; } closed[k] = !!shut; save(); if (last) step(last); apply(); if (last) alarms(last);
    if (focus && live()) (shut ? el.keys[k] : k === 'chart' ? $('chartOptsBtn') : el.close[k]).focus({ preventScroll: true });
  }

  /* ---- the Alarms button: how many, how bad, and the newest by name ---- */
  function alarms(s) {
    var t = (s.metadata || {}).sim_time || 0, L = (s.alarms || []).filter(function (a) { return a && a.state !== 'clear' && a.priority !== 'status'; }), was = seen, best = null, tone = '', fresh = false; seen = {};
    L.forEach(function (a) { var q = was[a.id]; seen[a.id] = q && q.p === a.priority && q.t <= t ? q : { t: t, p: a.priority }; if (a.priority === 'critical') tone = 'r'; else if (!tone) tone = 'y'; if (/unack/.test(a.state)) fresh = true;
      if (!best || seen[a.id].t > seen[best.id].t || seen[a.id].t === seen[best.id].t && a.priority === 'critical' && best.priority !== 'critical') best = a; });
    var b = el.keys.alarms, n = best ? best.tile_label || best.id : 'None'; put(b.firstChild, L.length ? 'Alarms ' + L.length : 'Alarms'); put(el.name, n); attr(b, 'data-tone', tone || null); attr(b, 'data-new', fresh ? 'yes' : null); attr(b, 'title', L.length ? 'Open the alarm list. Newest: ' + n : 'Open the alarm list'); attr(b, 'aria-label', L.length ? 'Alarms, ' + L.length + (tone === 'r' ? ', at least one very serious' : '') + '. Newest: ' + n + '. Open the alarm list' : 'Alarms, none. Open the alarm list');
  }

  /* ---- the side panel's button, named like its first tab: something new since the panel was last open. A dot in the corner, so the button keeps its size ---- */
  var read = null;
  function news(k) {
    if (!closed.side || read === null) read = k; var yes = k !== read && /[^|]/.test(k), b = el.keys.side; attr(b, 'data-news', yes ? 'yes' : null);
    var w = RD.SideWord ? RD.SideWord() : 'Instructor'; put(b.firstChild, w); attr(b, 'data-scanner-hint', w + '. Opens the side panel, with the ' + (w === 'Instructor' ? 'Instructor, the indications and the failures.' : w.toLowerCase() + ' and the indications.'));
    attr(b, 'aria-label', yes ? w + ', new message. Open the side panel' : null); attr(b, 'title', yes ? 'There is a new message' : null);
  }

  /* ---- the step line ---- */
  function step(s) {
    var ck = s.instructor && s.instructor.checklist, run = $('cklRun'), on = !!(ck && ck.procedure_id && run && !run.hidden); el.stepOn = on; if (!on) attr(el.keys.side, 'data-tone', null); if (!on || !closed.side) return;
    var pr = ((RD.MANUAL_PROCEDURES || {}).pwr2 || []).filter(function (p) { return p.id === ck.procedure_id; })[0], h = pr && !ck.complete ? RD.CklShort.line(pr, ck, false) : '', k = ck.procedure_id + h;
    if (el.lineKey !== k) { el.lineKey = k; el.step.classList.toggle('cp-done', !!(ck.awaiting_ack || ck.complete)); var d = mk('div'); d.innerHTML = h; var no = d.querySelector('b'), ac = d.querySelector('.ckl-line-act'); el.no.innerHTML = RD.CklShort.markSvg(ck.awaiting_ack || ck.complete ? 'done' : ck.trip_notice ? '' : 'now') + (no ? no.innerHTML : 'Walkthrough'); put(el.act, ac ? RD.CklShort.nb(ac.textContent).replace('Open this step', 'Open the Instructor') : 'This walkthrough is finished. Open the Instructor to go on.'); el.act.title = el.act.textContent; }
    /* a condition of the whole step that is out of range, else the count of the action the player is on */
    var txt = function (q) { return [].map.call(run.querySelectorAll('.ckl-active ' + q), function (x) { return x.textContent.trim(); }).filter(Boolean); }, open = txt('.ckl-cond-out').concat(txt('.ckl-do-now .ckl-live')).slice(0, 1);
    /* red only for a trip, yellow while something is still to be done or met, green when the step is done */
    var W = ck.watch_notice, say = !ck.complete && !ck.trip_notice && !!(ck.strand_notice || W && W.state !== 'fixed'); el.step.classList.toggle('cp-trip', !!ck.trip_notice && !ck.awaiting_ack && !ck.complete); attr(el.keys.side, 'data-tone', say ? 'y' : null);
    if (say || ck.trip_notice) open = []; put(el.need, say ? 'The Instructor has a message. Open Walkthrough to read it.' : open[0] || ''); attr(el.need, 'title', open[0] || null);
    [['[data-wt-rewind]', el.back], ['[data-ckl-check]', el.go]].forEach(function (q) { var b = run.querySelector(q[0]), no = !b || b.disabled; attr(q[1], 'aria-disabled', no ? 'true' : null);   /* not `disabled`: the keyboard would lose its place at every step */ attr(q[1], 'title', b && b.title ? b.title : null); });
  }
  /* Scanner texts shared with the older board, in this board's words: what a reading is, and why it moves. The gauge that misleads is no theme here (owner, 2026-12-25). */
  var WORDS = [
    ['Can rise misleadingly during a loss-of-coolant (the TMI trap).', 'It normally follows how much water the reactor coolant system holds, and it rises and falls with the coolant temperature. In a break this can fail: steam in the hot leg pushes water into the pressurizer, and the level rises while the system loses water.'],
    ['Neutron power as a percentage of rated \u2014 the power-range instrument.', 'The rate of fission in the core, as a share of full power.'],
    ['and makes pressurizer level lie — a voiding primary pushes water UP into the pressurizer, so level rises while the plant is losing inventory. That is the deception at the heart of the Three Mile Island accident.', 'and pushes water up into the pressurizer, so its level rises while the reactor coolant system loses water.'],
    ['so a failed sensor lies on the chart exactly as it lies on the board', 'so the chart and the board show the same reading, also when a sensor has failed']
  ];
  function words(t) { if (ON && main() && t) WORDS.forEach(function (w) { t = t.replace(w[0], w[1]); }); return t; }
  function tick(s, k) {
    if (!ON || !s) return; last = s; if (!el) { if (!main() || !document.querySelector('.app.pwr-synoptic')) return; load(); build(); } el.app.classList.toggle('cp', main()); phone = !!(RD.PhoneView && RD.PhoneView.active());
    step(s); if (applied !== wanted()) apply(); if (live() && closed.alarms) alarms(s); if (k != null) news(k);
  }
  RD.BoardPanels = { on: ON, words: words, tick: tick, set: set, open: function (k) { if (ON) set(k, false); }, width: width, free: function () { return live() && closed.side && closed.chart; }, forget: function () { if (ON) { closed.w = 0; save(); } }, closed: function () { return { side: !!closed.side, chart: !!closed.chart, alarms: !!closed.alarms }; }, live: live };
})();
