/* nss_twin.js: the same ship in more than one browser window (OWNER, 2026-12-31: "Is it possible to split it into two browser windows? One could show the
 * console and the other the cutaway or another console?"). The first window has the plant and all state. A window it opened, console.html?second, has none:
 * it draws what the first sends, and sends back what the player does. Messages only, so that it also works from plain files, where windows may not touch each other.
 *   first to second:  { nss: 1, S, T, horn, log, cut, hello }     second to first:  { nss: 1, ask: name, args } | { nss: 1, beat: 1 } | { nss: 1, bye: 1 }
 * A second window that closes or falls silent lets go of all it held. */
(function () {
  'use strict';
  var NSS = globalThis.RD.nss, note = document.getElementById('notice'), on = /[?&]second\b/.test(location.search), up = window.opener, W = NSS.twin = { on: on }, SILENT = 4000, MINE = { si: 1, learn: 1, hh: 1, mm: 1, tape: 1 };
  function same(e) { return e.origin === location.origin || (location.protocol === 'file:' && e.origin === 'null'); }
  function post(w, m) { m.nss = 1; w.postMessage(m, location.protocol === 'file:' ? '*' : location.origin); }

  /* ---- the first window ---- */
  var peers = [], count = 0, page = null, turn = 0;
  W.host = function (p) { page = p; };                      /* { state(): what to send, hello(): what the plant can do, run(who, name, args), drop(who), late() } */
  W.changed = function () { turn++; };                      /* another plant: say hello again */
  W.open = function (what) { return !!window.open(location.pathname + '?second#' + (what === 'reactor' ? 'reactor' : 'panel=all'), '_blank', 'popup,width=' + Math.min(1440, screen.availWidth) + ',height=' + Math.min(900, screen.availHeight)); };
  function give(p) { var m = page.state(p); if (p.turn !== turn) { m.hello = page.hello(); p.turn = turn; } try { post(p.w, m); } catch (e) { p.at = 0; throw e; } }
  W.tell = function (who, text) { var p = peers.filter(function (q) { return q.who === who; })[0]; if (p) post(p.w, { say: text }); };
  W.all = function (text) { peers.forEach(function (p) { post(p.w, { say: text, all: 1 }); }); };      /* news of the ship: to every window */
  W.hush = function () { peers.forEach(function (p) { post(p.w, { hush: 1 }); }); };      /* another ship: the old one's messages go */
  W.send = function () { var now = Date.now(); peers = peers.filter(function (p) { if (!p.w.closed && now - p.at < SILENT) return true; page.drop(p.who); return false; }); peers.forEach(give); };
  function heard(e) {
    var m = e.data, p; if (!page || !m || m.nss !== 1 || !same(e) || !e.source || e.source.opener !== window) return;      /* only a window this page opened */
    p = peers.filter(function (q) { return q.w === e.source; })[0]; if (m.bye) { if (p) { peers.splice(peers.indexOf(p), 1); page.drop(p.who); } return; }
    if (!p) peers.push(p = { w: e.source, who: 'second ' + (++count), turn: -1, sent: '' }); p.at = Date.now(); if (m.beat === 'new') { p.turn = -1; p.sent = ''; page.drop(p.who); }
    if (m.ask) { page.run(p.who, m.ask, m.args || []); W.send(); } else if (!page.late() && p.turn < 0) give(p);
  }

  /* ---- the second window ---- */
  var got = 0, lost = null, cut = null, H = { jobs: {}, minutes: {}, explain: {}, can: [] };
  W.plant = { read: function () { return null; }, alarms: function () { return []; }, jobs: function (id) { return H.jobs[id] || []; }, minutes: function (id) { return H.minutes[id] || ''; }, explain: function (n) { return H.explain[n] || []; } };
  W.ask = function (name, args) { if (up && !lost) post(up, { ask: name, args: args || [] }); };
  W.start = function (S, show, say, hello) {      /* only when every script is there: the first may answer at once, or be sending already */
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', function () { begin(S, show, say, hello); }); else begin(S, show, say, hello); };
  function begin(S, show, say, hello) {                      /* show(message) after each picture of the ship; say(text); hello(what the plant can do) */
    function words(a, b) { note.innerHTML = '<b></b> <span></span>'; note.firstChild.textContent = a; note.lastChild.textContent = b; }
    var made = '', first = true, joined = false; function gone(yes, m) { var w = m && /made up|not hers/.test(m.note) ? m.note : ''; if (yes === lost && w === made) return; lost = yes; made = w; document.body.classList.toggle('lost', yes); if (yes) words('Not connected.', up && !up.closed ? 'The first window does not answer.' : 'The first window is closed, and the ship was in it. Close this one too.'); else words('Second window.', made || 'The ship runs in the first window. Controls work here too.'); }
    addEventListener('message', function (e) { var m = e.data; if (e.source !== up || !up || !same(e) || !m || m.nss !== 1) return; got = Date.now(); if (m.hush) { say(null); return; } if (m.say) { if (!m.all || !document.body.classList.contains('rxalone')) say(m.say, m.all); return; } if (!m.S) return;
      if (m.hello) H = m.hello; Object.keys(m.S).forEach(function (k) { if (!MINE[k]) S[k] = m.S[k]; }); cut = m.cut || cut; if (cut && !joined) { W.plant.cut = function () { return cut; }; NSS.reactorPane.connect(W.plant); joined = true; if (location.hash === '#reactor') NSS.reactorPane.alone(true); } if (m.hello) { hello(H, first); first = false; } gone(false, m); show(m); });
    addEventListener('pagehide', function () { if (up) post(up, { bye: 1 }); });
    if (up) post(up, { beat: 'new' }); words('Second window.', 'Looking for the first.'); setInterval(function () { if (up && !up.closed) post(up, { beat: 1 }); if (Date.now() - got > SILENT) gone(true); }, 250); got = Date.now();
  }
  addEventListener('message', on ? function () {} : heard);
})();
