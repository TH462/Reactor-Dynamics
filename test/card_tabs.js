/* card_tabs.js: how a test brings a control of the new board into sight, as a player does: a click on the tab that holds it. Nothing is done for one that is seen already
 * (rods, Load and SCRAM stand over every tab). A control no tab holds throws, so a control that got lost is not skipped. */
'use strict';
exports.reach = async function (p, id) {
  var at = await p.evaluate(function (id) {
    var e = document.querySelector('.pwr-board-stage [data-item="' + id + '"]'), r = e && e.getBoundingClientRect();
    if (r && r.width && getComputedStyle(e).visibility !== 'hidden') return 'seen'; var B = window.RD && RD.BoardCards; return (B && B.state().on && B.home(id)) || null;
  }, id);
  if (at === 'seen') return; if (!at) throw new Error('no tab of the board holds ' + id);
  await p.click('.cc-tab[data-tab="' + at + '"]', { timeout: 5000 });
};
exports.press = async function (p, id, opt) { await exports.reach(p, id); return p.click('.pwr-board-stage [data-item="' + id + '"]', Object.assign({ timeout: 5000 }, opt || {})); };
exports.type = async function (p, id, v) { await exports.reach(p, id); var q = '.pwr-board-stage [data-item="' + id + '"] input'; await p.fill(q, String(v)); await p.press(q, 'Enter'); };

/* THE ACCIDENT LISTS ON THE NEW BOARD (2026-12-26). Three things differ from the classic board's gates, none of them the claim itself. */
/* A row's equipment may stand on a tab that is shut: then the ring on that tab (or the reading at its place on the plant) is what the player sees. Returns the labels that light nothing. */
exports.dark = async function (p, labels) {
  if (await p.$('[data-sl-row]')) await p.hover('[data-sl-row]');   // the pointed-at row owns the glow: the current step's does not come back in between
  return p.evaluate(async function (L) {
    var out = [], two = function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(r, 20); }); }); }); }, clear = function () { document.querySelectorAll('.ckl-glow').forEach(function (e) { e.classList.remove('ckl-glow', 'ckl-act'); }); };
    var seen = function (e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    for (var l of L) { clear(); await two(); var e = RD.Highlight.resolve(l); if (!e) { out.push(l); continue; } e.classList.add('ckl-glow'); await two();
      if (!seen(e) && ![].some.call(document.querySelectorAll('.cc-tab.cc-want, .cc-tab.cc-want2, .cc-tag.cc-guide'), seen)) out.push(l); }
    clear(); return out;
  }, labels);
};
/* The list whole in the window, nothing of it to scroll to. "Needs attention" stands UNDER the list and may be scrolled to: it takes no room from it. */
exports.fit = function (p) { return p.evaluate(function () {
  var l = document.querySelector('.start-list'), q = l.getBoundingClientRect(), log = document.getElementById('instrLog'), body = document.querySelector('#instructorCard .instr-body'), need = document.getElementById('ccNeed'), bad = [];
  var extra = need && !need.hidden ? need.offsetHeight + parseFloat(getComputedStyle(need).marginTop) : 0, b = body.getBoundingClientRect(), g = log.getBoundingClientRect();
  if (log.scrollHeight > log.clientHeight) bad.push('#instrLog'); if (body.scrollHeight - extra > body.clientHeight + 1 || body.scrollTop > 0) bad.push('.instr-body'); if (q.top < g.top - 0.5 || q.right > g.right + 0.5) bad.push('cut');
  var room = Math.min(innerHeight, b.bottom) - q.bottom; if (room < 0) bad.push('window');
  return { ok: !bad.length && q.height > 200, room: Math.round(room), h: Math.round(q.height), px: parseFloat(l.style.fontSize || getComputedStyle(l).fontSize), bad: bad.join(' '), note: Math.round(q.height) + ' px ' + bad.join(' ') };
}); };
/* 1366x768: the side panel is 334 px wide there (476 on the classic board), so a long list has to scroll. Then every step, when its turn comes, is whole in sight without a touch. Returns the rows that are not.
 * stuck: the list cannot be scrolled by the page (the injection). */
exports.steps = async function (p, stuck) {
  await p.hover('#mainMenuBtn'); return p.evaluate(async function (stuck) {
    var s = RD.__dev.service(), was = s.running, out = [], log = document.getElementById('instrLog'), n = document.querySelectorAll('[data-sl-row]').length; s.stop();
    if (stuck) Object.defineProperty(log, 'scrollTop', { configurable: true, get: function () { return 0; }, set: function () {} });
    for (var k = 0; k < n; k++) { var sn = s.assembleSnapshot(); sn.metadata.start_script.armed_at = sn.metadata.sim_time; sn.metadata.start_script.done = Array.from({ length: k }, function (_, i) { return i; }); s._broadcast(sn);
      for (var w = 0; w < 250 && RD.PwrBoard.lastSnapshot() !== sn; w++) await new Promise(function (r) { setTimeout(r, 40); });
      await new Promise(function (r) { setTimeout(r, 120); }); var c = document.querySelector('.sl-cur'); if (!c) continue;   // no step is due: the rest is for another course of events
     
      var r = c.getBoundingClientRect(), g = log.getBoundingClientRect(), b = document.querySelector('#instructorCard .instr-body').getBoundingClientRect(); if (r.top < g.top - 1 || r.right > g.right + 1 || r.bottom > Math.min(g.bottom, b.bottom, innerHeight) + 1) out.push(+c.getAttribute('data-sl-row')); }
    if (stuck) delete log.scrollTop; s._broadcast(s.assembleSnapshot()); if (was) s.start(); await new Promise(function (r) { setTimeout(r, 150); }); return out;
  }, !!stuck);
};
/* The two together: whole with `room` px to spare (on the default board at every size, as 1.12.0-rc3 asked), or, on the new board where the list is longer than the panel, no smaller than 11 px; at 1366 px wide either way every step in sight in its turn. */
exports.whole = async function (p, room) { var f = await exports.fit(p), w = p.viewportSize().width, cards = await p.evaluate(function () { return !!(RD.BoardCards && RD.BoardCards.state().on); }); if (!cards || w >= 1440) { f.ok = f.ok && f.room >= (room || 0); return f; } var fits = f.ok;
  await exports.settled(p); var stuck = process.env.INJECT === 'no_scroll', off = await exports.steps(p, stuck); f.ok = (fits || f.px >= 11) && !off.length; f.note = f.h + ' px at ' + f.px + ' px type, ' + f.room + ' px room' + (fits ? '' : ': scrolls') + '; steps out of sight in their turn: ' + (off.join() || 'none'); return f; };

/* WAIT FOR THE PICTURE, NOT FOR A TIME (2026-12-26: GitHub's slow runner measured verify_board_leaders 300 ms after a redraw that had not come). 10 s at most; the check that follows then says what is wrong.
 * settled: the board has drawn the plant as it stands now.  drew: the board has drawn the very snapshot the test broadcast and kept in window.__sn. */
var two = function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(r, 30); }); }); }); };
exports.settled = async function (p) { var t = await p.evaluate(function () { return RD.__dev.service().simTime; });
  await p.waitForFunction(function (t) { var s = RD.PwrBoard.lastSnapshot(); return !!s && s.metadata.sim_time >= t - 1e-6; }, t, { timeout: 10000 }).catch(function () {}); await p.evaluate(two); };
exports.drew = async function (p) { await p.waitForFunction(function () { return RD.PwrBoard.lastSnapshot() === window.__sn; }, null, { timeout: 10000 }).catch(function () {}); await p.evaluate(two); };
/* The runners of the new board ask for it (?board=new, a test build only) in their one address; a case about the board players have adds "&board=old", which takes that away again: no parameter is the default. */
exports.at = function (url) { return /&board=old\b/.test(url) ? url.replace(/&board=(?:new|old)\b/g, '') : url; };
