/*
 * verify_news_ui.js: the Announcements at the top of the Main Menu (site/news.js; owner, 2026-12-26), on a page. A first visit finds them folded to one line, a returning player open; the
 * player's own fold is kept until a newer entry exists; nothing folds by itself; Free Play, Scenarios and Walkthroughs are all in sight at every size, with a Continue button too; keyboard, names
 * for a screen reader, contrast; the classic link has the address of the one in Settings; every press is counted; the changelog closes back into a menu that still holds the plant.
 * INJECTED: each of the checks that can rot is run once with its defect. Run: node test/verify_news_ui.js
 */
'use strict';
var path = require('path'), U = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&channel=public', OLD = 'https://classic.example.com/', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 300) + ')' : '')); }
function state() {
  var h = document.querySelector('.news-head'), b = document.getElementById('newsBody'), s = document.getElementById('mpNews');
  return { on: !!s && !!s.getClientRects().length, open: !!b && !b.hidden && b.getClientRects().length > 0, exp: h && h.getAttribute('aria-expanded'), word: h && h.querySelector('.news-tog').textContent, h: Math.round(s.getBoundingClientRect().height), top: Math.round(s.getBoundingClientRect().top - document.querySelector('#missionOverlay .mission-head').getBoundingClientRect().bottom) };
}
function fits() {   // the rows of the list a player can see whole, and whatever is cut
  var out = [].map.call(document.querySelectorAll('#mpModes .mp-cat'), function (e) {
    var r = e.getBoundingClientRect(), box = document.getElementById('mpModes').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.bottom <= innerHeight && e.contains(hit) ? e.getAttribute('data-mmode') : 'CUT ' + e.getAttribute('data-mmode');
  });
  var n = document.getElementById('mpNews'), m = document.querySelector('#missionOverlay .mission-modal').getBoundingClientRect(), z = document.querySelector('#mpSession button').getBoundingClientRect();
  if (n.scrollWidth > n.clientWidth) out.push('WIDE'); if (z.bottom > m.bottom + 1 || m.bottom > innerHeight + 1) out.push('RESET CUT'); return out.join();
}
var ALL = 'free,accidents,walkthroughs';
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), errs = [];
  async function open(o) {
    o = o || {}; var ph = o.w < 500, c = await b.newContext({ viewport: { width: o.w || 1366, height: o.h || 768 }, isMobile: ph, hasTouch: ph }), p = await c.newPage(); p.on('pageerror', function (e) { errs.push(e.message); });
    await c.route('https://**', function (r) { r.fulfill({ body: 'classic' }); });
    await p.addInitScript(function (a) {
      if (a.old && !localStorage.rd_last_seen) localStorage.rd_last_seen = String(Date.now() - 864e5);
      if (a.url) { var R = window.RD = window.RD || {}, v; Object.defineProperty(R, 'BoardChoice', { get: function () { return v; }, set: function (x) { x.url = a.url; v = x; } }); }
    }, { old: !!o.old, url: o.url || '' });
    p.go = async function () { await p.goto(U); await p.waitForSelector('#mpModes .mp-cat'); await p.waitForTimeout(300); };
    await p.go(); return p;
  }
  var newer = async function (p, id) { await p.evaluate(function (id) { document.getElementById('missionClose').click(); if (id) RD.News.ITEMS.unshift({ id: id, version: '1.12', stage: 'public', title: 'Newer', text: 'A fact.' }); document.getElementById('mainMenuBtn').click(); }, id); return p.evaluate(state); };
  var p, s, r;

  /* FIRST VISIT, THEN THE SAME PLAYER */
  p = await open(); s = await p.evaluate(state); ck('a first visit: one line at the very top of the menu, folded', s.on && !s.open && s.exp === 'false' && s.word === 'Show' && s.h < 48 && Math.abs(s.top) <= 1, s);
  await p.evaluate(function () { sessionStorage.clear(); }); await p.go(); s = await p.evaluate(state); ck('that player comes back: still folded, it was there before them', s.on && !s.open, s);
  s = await newer(p, 'newer-1'); ck('a newer entry: open', s.open && s.exp === 'true', s);
  await p.context().close();

  /* A RETURNING PLAYER */
  p = await open({ old: true, url: OLD }); s = await p.evaluate(state); ck('a returning player: open', s.open && s.exp === 'true' && s.word === 'Hide', s);
  r = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.news-item'), function (e) { return e.innerText.replace(/\s+/g, ' ').trim(); }); });
  ck('two entries, newest first, each with its version', r.length === 2 && /^New board and phone layout Version 1\.12 /.test(r[0]) && /^Shorter walkthroughs Version 1\.12 /.test(r[1]), r);
  await p.waitForTimeout(1500); await p.evaluate(function () { RD.__dev.service()._broadcast && RD.__dev.service().assembleSnapshot(); }); ck('it does not move while the menu stands open', JSON.stringify(await p.evaluate(state)) === JSON.stringify(s));
  r = await p.evaluate(function () { var a = document.querySelector('[data-news="classic"]'), k = document.getElementById('classicLink'); return { href: a.href, set: k.href, rel: a.rel, target: a.target, said: a.parentNode.textContent }; });
  ck('the classic link: the address of the one in Settings, a new tab, and what it lacks', r.href === OLD && r.set === OLD && r.target === '_blank' && /noopener/.test(r.rel) && /no updates/.test(r.said) && /saved plants do not carry over/.test(r.said), r);
  /* keyboard and screen reader */
  await p.focus('.news-head'); r = [];
  for (var i = 0; i < 4; i++) { r.push(await p.evaluate(function () { var a = document.activeElement; return (a.getAttribute('data-news') || a.tagName) + ':' + getComputedStyle(a).outlineStyle; })); await p.keyboard.press('Tab'); }
  ck('Tab goes heading, tour, classic, all changes, and each shows its focus', r.join() === 'fold:solid,tour:solid,classic:solid,changes:solid', r);
  r = await p.evaluate(function () { var h = document.querySelector('.news-head'), x = document.getElementById('mpNews'); return [h.tagName, h.getAttribute('aria-controls') === 'newsBody', x.tagName, x.getAttribute('aria-label')].join(); }); ck('names for a screen reader', r === 'BUTTON,true,SECTION,Announcements', r);
  /* contrast */
  var con = function () {
    var L = function (c) { var v = c.match(/[\d.]+/g).slice(0, 3).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, bg = L('rgb(16,21,26)');
    return Math.min.apply(null, [].map.call(document.querySelectorAll('.news-h, .news-tog, .news-t, .news-v, .news-item p, .news-a, .news-n'), function (e) { return (L(getComputedStyle(e).color) + 0.05) / (bg + 0.05); }));
  };
  r = await p.evaluate(con); ck('text at 4.5:1 or better on the menu', r >= 4.5, r);
  await p.addStyleTag({ content: '.news-n { color: #56606a !important; }' }); r = await p.evaluate(con); ck('INJECTED grey text: the contrast check goes red', r < 4.5, r);
  /* counted */
  await p.evaluate(function () { window.SENT = []; var o = RD.Telemetry.event; RD.Telemetry.event = function (n, q) { if (n === 'command') SENT.push(q.action); return o.apply(this, arguments); }; });
  await p.focus('.news-head'); await p.keyboard.press('Enter'); s = await p.evaluate(state); ck('Enter folds it', !s.open && s.exp === 'false' && s.word === 'Show' && await p.evaluate(function () { return document.activeElement.className === 'news-head'; }), s);
  await p.keyboard.press('Space'); s = await p.evaluate(state); ck('Space opens it again', s.open, s);
  var pop = p.context().waitForEvent('page'); await p.click('[data-news="classic"]'); pop = await pop; ck('the classic link opens in a new tab, the plant stays', pop.url() === OLD && await p.isVisible('#missionOverlay'), pop.url()); await pop.close();
  var run = function () { return RD.__dev.service().running; };
  await p.click('[data-news="changes"]'); await p.waitForFunction(function () { return /1\.1\d/.test(document.getElementById('docBody').textContent); }); ck('All changes opens the changelog', await p.isVisible('#docOverlay') && await p.textContent('#docTitle') === 'Changelog');
  await p.keyboard.press('Escape'); r = [await p.isVisible('#docOverlay'), await p.isVisible('#missionOverlay'), await p.evaluate(run)]; ck('Escape closes it, back in the menu, the plant still stopped', r.join() === 'false,true,false', r);
  await p.click('[data-news="changes"]'); await p.click('#docClose'); r = [await p.isVisible('#missionOverlay'), await p.evaluate(run)]; ck('and so does its Close', r.join() === 'true,false', r);
  await p.click('[data-mmode="free"]'); s = await p.evaluate(state); ck('a picked category has the room to itself', !s.on, s);
  await p.click('#missionClose'); ck('closing the menu starts the plant', await p.evaluate(run)); await p.click('#mainMenuBtn');
  await p.click('[data-news="tour"]'); r = [await p.isVisible('#missionOverlay'), await p.isVisible('#tourRoot'), await p.isVisible('#mainMenuTip')]; ck('the quick tour starts, over the board', r.join() === 'false,true,false', r); await p.keyboard.press('Escape');
  r = await p.evaluate(function () { return SENT.filter(function (x) { return /^news/.test(x); }).join(); }); ck('every press is counted by its name', r === 'news_fold,news_unfold,news_classic_board,news_all_changes,news_all_changes,news_tour', r);
  /* the choice is kept */
  await p.click('#mainMenuBtn'); await p.click('.news-head'); await p.evaluate(function () { sessionStorage.clear(); }); await p.go(); s = await p.evaluate(state); ck('folded by the player: folded at the next visit', s.on && !s.open, s);
  s = await newer(p, null); ck('and each time the menu opens', !s.open, s); s = await newer(p, 'newer-2'); ck('until a newer entry exists', s.open, s);
  r = await p.evaluate(function () { return document.querySelectorAll('.news-item').length; }); ck('with three entries the menu still shows two', r === 2, r);
  await p.evaluate(function () { document.getElementById('missionClose').click(); RD.News.ITEMS.splice(0); document.getElementById('mainMenuBtn').click(); }); s = await p.evaluate(state); ck('nothing to announce: no section', !s.on, s);
  await p.context().close();

  /* EVERYTHING IN SIGHT, with the most there can be: two entries, the classic link, a Continue button */
  for (var z of [[1863, 998], [1366, 768], [1366, 650], [390, 844], [390, 664]]) {
    p = await open({ w: z[0], h: z[1], old: true, url: OLD }); var at = z.join('x') + ': '; r = await p.evaluate(fits); ck(at + 'open, the whole list is in sight', r === ALL, r);
    await p.click('#missionClose'); await p.waitForTimeout(1500); await p.evaluate(function () { document.getElementById('mainMenuBtn').click(); }); r = [await p.isVisible('[data-mcontinue]'), await p.evaluate(state), await p.evaluate(fits)]; ck(at + 'and with a Continue button', r[0] && r[1].open && r[2] === ALL, r);
    if (z[0] < 500) { r = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.news-head, .news-a'), function (e) { var q = e.getBoundingClientRect(); return q.height && q.height < 43.5; }).length; }); ck(at + 'every press is 44 px high', r === 0, r); ck(at + 'no tour button, the tour is not on a phone', !await p.isVisible('[data-news="tour"]')); }
    if (z[1] === 768 || z[1] === 844) { await p.addStyleTag({ content: '.news-item { padding-bottom: 60px; }' }); r = await p.evaluate(fits); ck(at + 'INJECTED longer entries: the check goes red', r !== ALL, r); }
    await p.context().close();
  }
  /* INJECTED: the public page with an unreleased entry on top */
  p = await open({ old: true }); r = await p.evaluate(function () { document.getElementById('missionClose').click(); RD.News.ITEMS.unshift({ id: 'z', version: '1.12', stage: 'preview', title: 'SECRET', text: 'A.' }); document.getElementById('mainMenuBtn').click(); return document.getElementById('mpNews').textContent; }); ck('an unreleased entry is not on the public page', !/SECRET/.test(r) && /New board/.test(r));
  ck('no address: no classic link and no sentence about it', !/classic|carry over/.test(r));
  r = await p.evaluate(function () { document.getElementById('missionClose').click(); RD.News.ITEMS[0].stage = 'public'; document.getElementById('mainMenuBtn').click(); return document.getElementById('mpNews').textContent; }); ck('INJECTED, the same entry called public: it shows, so the check can see it', /SECRET/.test(r));
  ck('no page errors', !errs.length, errs); await b.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  threw: ' + e.stack); process.exit(1); });
