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
/* THE LIST, SINCE 2026-12-29 (owner: "When I started the accident, the font size in the scenario tab shrank."; the steps "a little vague trying to be concise"): one type size, the stylesheet's 12 px, in every state, and a list
 * longer than its tab scrolls. Asked: that size, no part cut at the side, and the step that is due whole in sight (nothing is asked while none is). Before, it asked that all of it fitted. `gone`: what is wrong. */
exports.fit = async function (p) { if (process.env.INJECT === 'shrink') await p.evaluate(function () { document.querySelector('.start-list').style.fontSize = '11px'; }); return p.evaluate(function () {
  var l = document.querySelector('.start-list'), q = l.getBoundingClientRect(), log = document.getElementById('instrLog'), g = log.getBoundingClientRect(), b = log.parentNode.getBoundingClientRect(), bad = [], px = parseFloat(getComputedStyle(l.querySelector('td b')).fontSize);
  if (px !== 12) bad.push(px + ' px type'); if (q.height < 200) bad.push('not drawn'); if (q.right > g.right + 0.5 || log.scrollWidth > log.clientWidth + 1) bad.push('cut at the side');
  var c = l.querySelector('.sl-cur'), r = c && c.getBoundingClientRect(); if (r && (r.top < Math.max(g.top, b.top) - 1 || r.bottom > Math.min(g.bottom, b.bottom, innerHeight) + 1)) bad.push('step ' + c.getAttribute('data-sl-row') + ' out of sight');
  return { ok: !bad.length, px: px, h: Math.round(q.height), note: Math.round(q.height) + ' px in ' + Math.round(g.height) + (bad.length ? ': ' + bad.join(', ') : '') };
}); };
/* Every step, when its turn comes, is whole in sight without a touch, however long the list. Returns the rows that are not.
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
/* The state as it is, and with `turns` every step in its turn (INJECT=no_scroll: a list that never scrolls by itself). */
exports.whole = async function (p, turns) { await p.hover('#mainMenuBtn'); await p.waitForTimeout(150); var f = await exports.fit(p); if (!turns) return f; await exports.settled(p); var off = await exports.steps(p, process.env.INJECT === 'no_scroll');
  f.ok = f.ok && !off.length; f.note += '; steps out of sight in their turn: ' + (off.join() || 'none'); return f; };

/* A RESET FROM A LATE STEP (review of 1.12.3-rc1: the restarted list kept the old scroll, "Start the accident" 1,219 px above the tab). `late`: the plant's own list, on its tab, in a window low enough that every list scrolls, with only its last
 * step open; returns how far it has scrolled. `button`: whether the button's box lies inside #instrLog and the window. Asked before any click on the tab, which scrolls by itself. INJECTION, by hand: `startTop` never set in ui/app.js -> red in all four. */
exports.late = async function (p) {
  await p.click('#tabbar [data-tab="instructor"]'); await p.setViewportSize({ width: p.viewportSize().width, height: 520 }); await p.hover('#mainMenuBtn');
  await p.evaluate(function () { var s = RD.__dev.service(), n = document.querySelectorAll('[data-sl-row]').length; s._checkStartRows = function () {}; s.startScript.done = Array.from({ length: n - 1 }, function (_, i) { return i; }); s._broadcast(s.assembleSnapshot()); });
  await exports.settled(p); await p.waitForTimeout(500); return p.evaluate(function () { var l = document.getElementById('instrLog'); return Math.round(l.scrollTop + l.parentNode.scrollTop); });
};
exports.button = async function (p) { await p.waitForFunction(function () { return !!document.querySelector('.sl-start:not([disabled])'); }, null, { timeout: 10000 }).catch(function () {}); await p.waitForTimeout(500);
  return p.evaluate(function () { delete RD.__dev.service()._checkStartRows; var b = document.querySelector('.sl-start'), r = b && b.getBoundingClientRect(), g = document.getElementById('instrLog').getBoundingClientRect(); if (!r) return { ok: false, note: 'no button' };
    return { ok: r.height > 0 && r.top >= g.top - 1 && r.bottom <= Math.min(g.bottom, innerHeight) + 1, note: 'button ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' in ' + Math.round(g.top) + '-' + Math.round(g.bottom) }; });
};

/* WAIT FOR THE PICTURE, NOT FOR A TIME (2026-12-26: GitHub's slow runner measured verify_board_leaders 300 ms after a redraw that had not come). 10 s at most; the check that follows then says what is wrong.
 * settled: the board has drawn the plant as it stands now.  drew: the board has drawn the very snapshot the test broadcast and kept in window.__sn. */
var two = function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(r, 30); }); }); }); };
exports.settled = async function (p) { var t = await p.evaluate(function () { return RD.__dev.service().simTime; });
  await p.waitForFunction(function (t) { var s = RD.PwrBoard.lastSnapshot(); return !!s && s.metadata.sim_time >= t - 1e-6; }, t, { timeout: 10000 }).catch(function () {}); await p.evaluate(two); };
exports.drew = async function (p) { await p.waitForFunction(function () { return RD.PwrBoard.lastSnapshot() === window.__sn; }, null, { timeout: 10000 }).catch(function () {}); await p.evaluate(two); };
/* The runners of the new board ask for it (?board=new, a test build only) in their one address; a case about the board players have adds "&board=old", which takes that away again: no parameter is the default. */
exports.at = function (url) { return /&board=old\b/.test(url) ? url.replace(/&board=(?:new|old)\b/g, '') : url; };
