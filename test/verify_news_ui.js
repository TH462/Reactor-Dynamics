/*
 * verify_news_ui.js: the Announcements at the top of the Main Menu (site/news.js; owner, 2026-12-26), on a page. Open for everyone, a first visit too (owner, 2026-12-26); folded, one line with the newest title. The
 * player's own fold is kept until a newer entry exists; nothing folds by itself; Free Play, Scenarios and Walkthroughs are all in sight at every size, with a Continue button too; keyboard, names
 * for a screen reader, contrast; every press is counted; the changelog closes back into a menu that still holds the plant.
 * INJECTED: each of the checks that can rot is run once with its defect. Run: node test/verify_news_ui.js
 */
'use strict';
var path = require('path'), U = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&channel=public', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 300) + ')' : '')); }
function state() {
  var h = document.querySelector('.news-head'), b = document.getElementById('newsBody'), s = document.getElementById('mpNews');
  return { on: !!s && !!s.getClientRects().length, open: !!b && !b.hidden && b.getClientRects().length > 0, exp: h && h.getAttribute('aria-expanded'), word: h && h.querySelector('.news-tog').textContent, h: Math.round(s.getBoundingClientRect().height), top: Math.round(s.getBoundingClientRect().top - document.querySelector('#missionOverlay .mission-head').getBoundingClientRect().bottom) };
}
function fits() {   // the rows of the list a player can see whole, and whatever is cut
  var out = [].map.call(document.querySelectorAll('#mpModes .mp-cat'), function (e) {
    var r = e.getBoundingClientRect(), box = document.querySelector('.mp-right').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.bottom <= innerHeight && e.contains(hit) ? e.getAttribute('data-mmode') : 'CUT ' + e.getAttribute('data-mmode');
  });
  var n = document.getElementById('mpNews'), m = document.querySelector('#missionOverlay .mission-modal').getBoundingClientRect(), z = document.querySelector('#mpSession button').getBoundingClientRect();
  if (n.scrollWidth > n.clientWidth) out.push('WIDE'); if (z.bottom > m.bottom + 1 || m.bottom > innerHeight + 1) out.push('RESET CUT'); return out.join();
}
var ALL = 'free,accidents,walkthroughs';
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), errs = [];
  async function open(o) {
    o = o || {}; var ph = o.w < 500 || !!o.touch, c = await (o.br || b).newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, isMobile: ph, hasTouch: ph }), p = await c.newPage(); p.on('pageerror', function (e) { errs.push(e.message); });
    await c.route('https://**', function (r) { r.fulfill({ body: 'classic' }); });
    await p.addInitScript(function (a) {
      if (a.block) Storage.prototype.getItem = Storage.prototype.setItem = function () { throw new Error('blocked'); };
      if (a.old && !localStorage.rd_last_seen) localStorage.rd_last_seen = String(Date.now() - 864e5);
    }, { block: !!o.block, old: !!o.old });
    p.go = async function () { await p.goto(U); await p.waitForSelector('#mpModes .mp-cat'); await p.waitForTimeout(300); };
    await p.go(); return p;
  }
  /* a second page of the same browser, one that runs none of our code, has to read what was stored before the page is loaded again: a slow machine loaded it before the browser had the value (GitHub, 1.12.0) */
  var kept = async function (p, k, v) { var q = await p.context().newPage(); await q.goto('file://' + path.join(__dirname, '..', 'site', 'site.css')); await q.waitForFunction(function (a) { return a[1] && localStorage.getItem(a[0]) === a[1]; }, [k, v], { timeout: 20000 }).catch(function () {}); };
  var newer = async function (p, id) { await p.evaluate(function (id) { document.getElementById('missionClose').click(); if (id) RD.News.ITEMS.unshift({ id: id, version: '1.12', stage: 'public', title: 'Newer', text: 'A fact.' }); document.getElementById('mainMenuBtn').click(); }, id); return p.evaluate(state); };
  var p, s, r;

  /* A FIRST VISIT */
  p = await open(); s = await p.evaluate(state); r = await p.evaluate(fits); ck('a first visit: open, at the very top of the menu, the whole list in sight', s.open && s.exp === 'true' && s.word === 'Hide' && Math.abs(s.top) <= 1 && r === ALL, [s, r]);
  await p.context().close();
  p = await open({ w: 390, h: 844 }); r = [(await p.evaluate(state)).open, await p.evaluate(fits)]; ck('the same on a phone', r[0] && r[1] === ALL, r); await p.context().close();

  /* FOLDED: one line with the newest title */
  var line = function () { var h = document.querySelector('.news-h'), t = document.querySelector('.news-tog').getBoundingClientRect(), g = h.parentNode.getBoundingClientRect(); return { text: h.innerText.trim(), cut: h.scrollWidth > h.clientWidth, one: g.height < 48 && t.right <= innerWidth && t.width > 20 && h.getBoundingClientRect().right <= t.left, dots: getComputedStyle(h).textOverflow }; };
  for (var w of [1366, 390, 360]) { p = await open({ w: w, h: 844 }); var top1 = await p.evaluate(function () { return RD.News.ITEMS[0].title; }); r = await p.evaluate(line); ck(w + ' wide, open: the line is the heading alone', r.text === 'Announcements', r); await p.click('.news-head'); r = await p.evaluate(line); ck(w + ' wide, folded: one line, the newest title whole', r.text === 'Announcements: ' + top1 && !r.cut && r.one, r);
    if (w === 360) { await p.evaluate(function () { document.querySelector('.news-new').textContent = ': A much longer title than any so far, in forty'; }); r = await p.evaluate(line); ck('a longer title is cut with dots, Show stays', r.cut && r.one && r.dots === 'ellipsis', r);
      await p.addStyleTag({ content: '.news-h { white-space: normal !important; overflow: visible !important; }' }); r = await p.evaluate(line); ck('INJECTED a title that wraps: goes red', !(r.cut && r.one), r); }
    await p.context().close(); }

  /* A RETURNING PLAYER */
  p = await open({ old: true }); s = await p.evaluate(state); ck('a returning player: open', s.open && s.exp === 'true' && s.word === 'Hide', s);
  r = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.news-item'), function (e) { return e.innerText.replace(/\s+/g, ' ').trim(); }); });
  ck('two entries, newest first, each with its version', r.length === 2 && /^Shorter walkthroughs Version 1\.12 /.test(r[0]) && /^Phone layout Version 1\.12 /.test(r[1]), r);
  await p.waitForTimeout(1500); await p.evaluate(function () { RD.__dev.service()._broadcast && RD.__dev.service().assembleSnapshot(); }); ck('it does not move while the menu stands open', JSON.stringify(await p.evaluate(state)) === JSON.stringify(s));
  /* keyboard and screen reader */
  await p.focus('.news-head'); r = [];
  for (var i = 0; i < 3; i++) { r.push(await p.evaluate(function () { var a = document.activeElement; return (a.getAttribute('data-news') || a.tagName) + ':' + getComputedStyle(a).outlineStyle; })); await p.keyboard.press('Tab'); }
  ck('Tab goes heading, tour, all changes, and each shows its focus', r.join() === 'fold:solid,tour:solid,changes:solid', r);
  r = await p.evaluate(function () { var h = document.querySelector('.news-head'), x = document.getElementById('mpNews'); return [h.tagName, h.getAttribute('aria-controls') === 'newsBody', x.tagName, x.getAttribute('aria-label')].join(); }); ck('names for a screen reader', r === 'BUTTON,true,SECTION,Announcements', r);
  /* contrast */
  var con = function () {
    var L = function (c) { var v = c.match(/[\d.]+/g).slice(0, 3).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, bg = L('rgb(16,21,26)');
    return Math.min.apply(null, [].map.call(document.querySelectorAll('.news-h, .news-tog, .news-t, .news-v, .news-item p, .news-a, .news-n'), function (e) { return (L(getComputedStyle(e).color) + 0.05) / (bg + 0.05); }));
  };
  r = await p.evaluate(con); ck('text at 4.5:1 or better on the menu', r >= 4.5, r);
  await p.addStyleTag({ content: '.news-item p { color: #56606a !important; }' }); r = await p.evaluate(con); ck('INJECTED grey text: the contrast check goes red', r < 4.5, r);
  /* counted */
  await p.evaluate(function () { window.SENT = []; var o = RD.Telemetry.event; RD.Telemetry.event = function (n, q) { if (n === 'command' || n === 'cta_click') SENT.push(n === 'command' ? 'command ' + q.action : q.to); return o.apply(this, arguments); }; });
  await p.focus('.news-head'); await p.keyboard.press('Enter'); s = await p.evaluate(state); ck('Enter folds it', !s.open && s.exp === 'false' && s.word === 'Show' && await p.evaluate(function () { return document.activeElement.className === 'news-head'; }), s);
  await p.keyboard.press('Space'); s = await p.evaluate(state); ck('Space opens it again', s.open, s);
  var run = function () { return RD.__dev.service().running; };
  await p.click('[data-news="changes"]'); await p.waitForFunction(function () { return /1\.1\d/.test(document.getElementById('docBody').textContent); }); ck('All changes opens the changelog', await p.isVisible('#docOverlay') && await p.textContent('#docTitle') === 'Changelog');
  await p.keyboard.press('Escape'); r = [await p.isVisible('#docOverlay'), await p.isVisible('#missionOverlay'), await p.evaluate(run)]; ck('Escape closes it, back in the menu, the plant still stopped', r.join() === 'false,true,false', r);
  await p.click('[data-news="changes"]'); await p.click('#docClose'); r = [await p.isVisible('#missionOverlay'), await p.evaluate(run)]; ck('and so does its Close', r.join() === 'true,false', r);
  await p.click('[data-mmode="free"]'); s = await p.evaluate(state); ck('a picked category has the room to itself', !s.on, s);
  await p.click('#missionClose'); ck('closing the menu starts the plant', await p.evaluate(run)); await p.click('#mainMenuBtn');
  await p.click('[data-news="tour"]'); r = [await p.isVisible('#missionOverlay'), await p.isVisible('#tourRoot'), await p.isVisible('#mainMenuTip')]; ck('the quick tour starts, over the board', r.join() === 'false,true,false', r); await p.keyboard.press('Escape');
  r = await p.evaluate(function () { return SENT.filter(function (x) { return /news/.test(x); }).join(); }); ck('every press is counted by its name', r === 'news_fold,news_unfold,news_all_changes,news_all_changes,news_tour', r);
  /* the clock after the tour (play test of 1.12.0-rc6): over a walkthrough whose clock ran it goes on; paused by the player it stays paused. verify_quickwins QW4: on a plant nobody has touched it stays held */
  var tourOver = async function (paused, keys) { await p.evaluate(function () { var v = RD.__dev.service(); if (!(v.assembleSnapshot().instructor || {}).checklist) v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); if (!v.running) document.getElementById('playBtn').click(); }); await p.waitForTimeout(500);
    if (paused) await p.click('#playBtn'); await p.click('#mainMenuBtn'); await p.click('[data-news="tour"]'); await p.waitForTimeout(400); var held = !(await p.evaluate(run)); if (keys) await p.evaluate(function () { document.activeElement.blur(); });   // as a press beside the buttons does: Space on a focused button presses that button
    for (var i = 0; i < (keys || 0); i++) { await p.keyboard.press('Space'); await p.waitForTimeout(200); }
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); return held + ',' + await p.evaluate(run); };
  r = await tourOver(false); ck('the tour over a running walkthrough holds the clock and gives it back', r === 'true,true', r);
  r = await tourOver(true); ck('...over one the player paused, the clock stays paused', r === 'true,false', r);
  /* Space plays, Space pauses, over the open tour: the pause is the player's own, and the board says so once the tour is gone */
  var veil = function () { var e = document.getElementById('pausedVeil'); return !!e && e.getBoundingClientRect().width > 2 && getComputedStyle(e).visibility !== 'hidden'; };
  r = await tourOver(false, 2) + ',' + await p.evaluate(veil); ck('Space twice over the tour, then closed: paused, with PAUSED on the board', r === 'true,false,true', r);
  /* the choice is kept */
  /* what the page must do is store the press; the browser writes it out in its own time. Loaded again in the same millisecond, GitHub's slow machine came back without it (run 52184001699), and never the Mac: 0 of 32 presses
   * lost, the processor slowed up to 20 times. So: stored at once, then the second a player needs to load a page again. INJECTION: the setItem in newsKeep left out -> red. */
  await p.click('#mainMenuBtn'); await p.click('.news-head'); r = await p.evaluate(function () { sessionStorage.clear(); return localStorage.getItem('rd_news'); }); await kept(p, 'rd_news', r); await p.go(); s = await p.evaluate(state); ck('folded by the player: stored at once, and folded at the next visit', /"fold":true/.test(r) && s.on && !s.open, [r, await p.evaluate(function () { return localStorage.getItem('rd_news'); }), s]);
  s = await newer(p, null); ck('and each time the menu opens', !s.open, s); s = await newer(p, 'newer-2'); ck('until a newer entry exists', s.open, s);
  r = await p.evaluate(function () { return document.querySelectorAll('.news-item').length; }); ck('with three entries the menu still shows two', r === 2, r);
  await p.evaluate(function () { document.getElementById('missionClose').click(); RD.News.ITEMS.splice(0); document.getElementById('mainMenuBtn').click(); }); s = await p.evaluate(state); ck('nothing to announce: no section', !s.on, s);
  await p.context().close();

  /* EVERYTHING IN SIGHT, with the most there can be: two entries, a Continue button */
  for (var z of [[1863, 998], [1366, 768], [1366, 650], [390, 844], [390, 664]]) {
    p = await open({ w: z[0], h: z[1], old: true }); var at = z.join('x') + ': '; r = await p.evaluate(fits); ck(at + 'open, the whole list is in sight', r === ALL, r);
    await p.click('#missionClose'); await p.waitForTimeout(1500); await p.evaluate(function () { document.getElementById('mainMenuBtn').click(); }); r = [await p.isVisible('[data-mcontinue]'), await p.evaluate(state), await p.evaluate(fits)]; ck(at + 'and with a Continue button', r[0] && r[1].open && r[2] === ALL, r);
    if (z[0] < 500) { r = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.news-head, .news-a'), function (e) { var q = e.getBoundingClientRect(); return q.height && q.height < 43.5; }).length; }); ck(at + 'every press is 44 px high', r === 0, r); ck(at + 'no tour button, the tour is not on a phone', !await p.isVisible('[data-news="tour"]')); }
    if (z[1] === 768 || z[1] === 844) { await p.addStyleTag({ content: '.news-item { padding-bottom: 60px; }' }); r = await p.evaluate(fits); ck(at + 'INJECTED longer entries: the check goes red', r !== ALL, r); }
    await p.context().close();
  }
  /* SETTINGS, CHANGELOG, CLOSE: the plant is stopped while Settings is open, then as it was */
  p = await open(); await p.click('#missionClose'); var about = async function () {
    await p.click('#settingsBtn'); await p.click('#settingsOverlay [data-site-doc="changelog"]'); await p.click('#docClose'); var o = [await p.isVisible('#settingsOverlay'), await p.evaluate(run)]; await p.click('#settingsClose'); o.push(await p.evaluate(run)); return o.join(); };
  r = await about(); ck('Settings, Changelog, Close: stopped behind Settings, then the running plant runs again', r === 'true,false,true', r);
  await p.click('#playBtn'); r = await about(); ck('and a plant the player had paused stays paused', r === 'true,false,false', r); await p.context().close();

  /* NO STORAGE */
  p = await open({ block: true }); s = await p.evaluate(state); await p.click('.news-head'); r = await newer(p, null); ck('storage blocked: open, and what the player folds stays folded on this page', s.open && !r.open, r); await p.context().close();

  /* A PHONE HELD SIDEWAYS, in both browsers: every row can be brought into view and pressed */
  /* WHERE WEBKIT IS NOT INSTALLED (GitHub installs Chromium alone) the second pass runs in Chromium too, as verify_first_play_ui.js does, and its lines say so: the count stays one number for every machine.
   * What Safari's engine does is then only checked where WebKit is, on the Mac. Before 2026-12-27 the run ended there without a score (GitHub run 52106090196). */
  var WK = require('playwright').webkit, hasWk = require('fs').existsSync(WK.executablePath()), wk = await (hasWk ? WK : require('playwright').chromium).launch({ headless: true, args: hasWk ? [] : ['--mute-audio'] });
  if (!hasWk) console.log('no WebKit on this machine: its pass runs in Chromium');
  var reach = async function (p) {
    var out = []; for (var q of ['[data-mcontinue]', '[data-mmode="free"]', '[data-mmode="accidents"]', '[data-mmode="walkthroughs"]', '#mpSession button']) {
      out.push(await p.evaluate(function (q) {
        var e = document.querySelector(q); for (var x = e.parentElement; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY)) x.scrollTop += e.getBoundingClientRect().top - x.getBoundingClientRect().top - 60;   // as a finger would: only what scrolls
        var r = e.getBoundingClientRect(); return [0.1, 0.5, 0.9].every(function (f) { var y = r.top + r.height * f; return y > 0 && y < innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, y)); }) ? 'ok' : 'CUT ' + q; }, q)); } return out.join(); };
  var OK5 = 'ok,ok,ok,ok,ok';
  for (var e of [b, wk]) for (z of [[844, 390], [844, 340], [667, 375]]) {
    p = await open({ w: z[0], h: z[1], old: true, br: e, touch: true }); at = (e === wk ? (hasWk ? 'WebKit ' : 'Chromium, no WebKit here, ') : 'Chromium ') + z.join('x') + ': '; s = await p.evaluate(state); r = await p.evaluate(function () { return localStorage.getItem('rd_news'); });
    ck(at + 'starts folded, and that is not kept as a choice', s.on && !s.open && r === null, [s, r]);
    await p.evaluate(function () { document.getElementById('missionClose').click(); }); await p.waitForTimeout(1500); await p.evaluate(function () { document.getElementById('mainMenuBtn').click(); });
    r = await reach(p); ck(at + 'with Continue, every row can be reached', r === OK5, r); await p.evaluate(function () { document.querySelector('.news-head').click(); }); r = [await p.evaluate(state), await reach(p)]; ck(at + 'and with the announcements open', r[0].open && r[1] === OK5, r);
    if (z[1] === 340) { var st = await p.addStyleTag({ content: '#missionOverlay .mission-modal, .mp-right { overflow: hidden !important; } #missionOverlay .mission-body { flex: 1 !important; } .mp-modes { overflow-y: auto !important; }' }); r = await reach(p); ck(at + 'INJECTED the old squeeze: goes red', r !== OK5, r); await st.evaluate(function (x) { x.remove(); }); }
    for (var m of ['free', 'accidents', 'walkthroughs']) { await p.evaluate(function () { document.getElementById('missionClose').click(); document.getElementById('mainMenuBtn').click(); }); await p.tap('[data-mmode="' + m + '"]'); r = await p.evaluate(function (m) { return !!document.querySelector('.mp-cat.on[data-mmode="' + m + '"]') && !!document.getElementById('mpContent').getClientRects().length; }, m); if (!r) break; } ck(at + 'a tap on each opens it', r);
    await p.context().close();
  }
  await wk.close();
  /* INJECTED: the public page with an unreleased entry on top */
  p = await open({ old: true }); r = await p.evaluate(function () { document.getElementById('missionClose').click(); RD.News.ITEMS.unshift({ id: 'z', version: '1.12', stage: 'preview', title: 'SECRET', text: 'A.' }); document.getElementById('mainMenuBtn').click(); return document.getElementById('mpNews').textContent; }); ck('an unreleased entry is not on the public page', !/SECRET/.test(r) && /Shorter walkthroughs/.test(r));
  ck('no word about another board', !/classic|carry over/.test(r));
  r = await p.evaluate(function () { document.getElementById('missionClose').click(); RD.News.ITEMS[0].stage = 'public'; document.getElementById('mainMenuBtn').click(); return document.getElementById('mpNews').textContent; }); ck('INJECTED, the same entry called public: it shows, so the check can see it', /SECRET/.test(r));
  ck('no page errors', !errs.length, errs); await b.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  threw: ' + e.stack); process.exit(1); });
