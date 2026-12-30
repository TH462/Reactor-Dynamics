/*
 * verify_closed_panels_ui.js: nothing of the page is lost while the side panel of the new desktop board is closed (critic and writing review, 2026-12-25). Beside verify_board_panels_ui.js.
 * WINDOWS: every window over the board opens, is seen, takes the focus, closes with Escape (the halt notice with its key) and gives the focus back; panel closed and open, on today's board with
 * and without its focus button, and on a phone both ways; after a reload Main Menu is seen and the clock runs. STARTS: every start of the Main Menu, walkthroughs, lessons and starts with a list, opens
 * the panel. NEWS: a new message marks the Instructor button, which then opens the Instructor tab, whichever was open last. KEYS: tab letters work beside a gauge's large view, not under a window;
 * every number box and its arrows have a name. REASON: why the clock dropped is whole in the bar. Each also with its part taken out of the source (INJECTED).
 * Run: node test/verify_closed_panels_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 500) + ')' : '')); }
var IDS = ['missionOverlay', 'settingsOverlay', 'helpOverlay', 'manualOverlay', 'chartOverlay', 'feedbackOverlay', 'featureOverlay', 'docOverlay', 'haltOverlay'];
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), p, ctx, r, m;
  async function load(qs, inj) {
    p = await ctx.newPage(); p.errs = []; p.hit = 0; p.on('pageerror', function (e) { p.errs.push(e.message); }); var U = 'file://' + path.join(ROOT, 'ui', 'shell.html');
    if (inj) await p.route('**/' + inj[0] + '*', function (g) { var t = fs.readFileSync(path.join(ROOT, 'ui', inj[0]), 'utf8'); p.hit = t.split(inj[1]).length - 1; return g.fulfill({ contentType: /css/.test(inj[0]) ? 'text/css' : /html/.test(inj[0]) ? 'text/html' : 'text/javascript', body: t.replace(inj[1], function () { return inj[2]; }) }); });
    await p.goto(require('./card_tabs').at(U + '?engine=pwr2&board=new&dev=1&init=hot_full_power' + (qs == null ? '' : qs))); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(700); return p;
  }
  async function menuShut() { if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(300); }
  async function open(w, h, qs, inj, o) { ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h } }, o || {})); await load(qs, inj); await menuShut(); return p; }
  async function shut() { await ctx.close(); }

  async function windows() {
    var bad = []; for (var id of IDS) {
      var q = await p.evaluate(async function (id) {
        var o = document.getElementById(id), k = { missionOverlay: 'mainMenuBtn', settingsOverlay: 'settingsBtn', helpOverlay: 'helpBtn' }[id], f = [].filter.call(document.querySelectorAll('button'), function (x) { return x.getClientRects().length && !x.disabled; })[0]; f.focus(); if (k) document.getElementById(k).click(); else o.hidden = false; await new Promise(function (d) { setTimeout(d, 150); });
        var c = o.firstElementChild.getBoundingClientRect(), e = document.elementFromPoint(c.left + c.width / 2, c.top + 20); window.WAS = f; return [c.width > 200 && c.height > 60 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1 && o.contains(e) ? '' : 'not seen', o.contains(document.activeElement) ? '' : 'no focus'].filter(Boolean); }, id);
      if (id === 'haltOverlay') await p.evaluate(function () { document.getElementById('haltDismiss').click(); }); else await p.keyboard.press('Escape'); await p.waitForTimeout(60);
      q = q.concat(await p.evaluate(function (id) { var o = document.getElementById(id), x = o.hidden ? [] : ['stays']; o.hidden = true; if (document.activeElement !== WAS) x.push('focus lost'); return x; }, id)); if (q.length) bad.push(id + ': ' + q.join(', '));
    } return bad;
  }
  var PH = { hasTouch: true, isMobile: true };
  for (var v of [['1366x768, side panel closed', 1366, 768, null, 'side'], ['1366x768, all closed', 1366, 768, null, 'all'], ['1600x1000, open', 1600, 1000, null], ["the classic board", 1366, 768, '&board=old'], ["the classic board, its panel hidden", 1366, 768, '&board=old', 'old'], ['phone', 390, 844, null, null, PH], ['phone sideways', 844, 390, null, null, PH]]) {
    await open(v[1], v[2], v[3], null, v[5]); await p.evaluate(function (k) { if (k === 'old') document.getElementById('demoBtn').click(); else if (k) (k === 'all' ? ['side', 'chart'] : ['side']).forEach(function (x) { RD.BoardPanels.set(x, true); }); }, v[4]); await p.waitForTimeout(400);
    r = await windows(); ck('WINDOWS ' + v[0] + ': all nine open, are seen, take the focus, close and give it back', !r.length && !p.errs.length, [r, p.errs]); await shut();
  }
  async function again(inj) {
    await open(1366, 768, null, inj); await p.evaluate(function () { RD.BoardPanels.set('side', true); }); await p.close(); await load(null, inj); var o = { seen: await p.isVisible('#missionOverlay .mission-modal') }; if (o.seen) await p.click('#missionClose'); var t = function () { return p.evaluate(function () { return RD.__dev.service().simTime; }); };
    o.a = await t(); await p.waitForTimeout(1500); o.b = await t(); o.shut = await p.evaluate(function () { return RD.BoardPanels.closed().side; }); o.hit = p.hit; return o;
  }
  r = await again(); ck('WINDOWS after a reload with the panel closed: Main Menu is seen, closed the clock runs', r.seen && r.b > r.a && r.shut && !p.errs.length, r); await shut();
  var OUT = ['shell.html', '    </div>\n\n      <!-- EVERY WINDOW OVER', '\n\n      <!-- EVERY WINDOW OVER'];
  r = await again(OUT); ck('INJECTED the windows stand in the side panel again -> WINDOWS goes red', r.hit === 1 && !r.seen, r); await shut();
  await open(1366, 768, null, ['app.js', '    windowFocus();\n', '']); r = await windows(); ck('INJECTED nobody moves the focus -> WINDOWS goes red', p.hit === 1 && r.length > 5, [p.hit, r.length]); await shut();

  /* every start the Main Menu offers, by its own button, each from a closed panel */
  async function starts(inj) {
    await open(1366, 768, null, inj); return p.evaluate(async function () {
      var o = { n: 0, bad: [], kinds: {} }, W = function (m) { return new Promise(function (d) { setTimeout(d, m); }); }, L = [], P = (RD.MANUAL_PROCEDURES.pwr2 || []).map(function (q) { return ['wtstart', q.id]; }); Object.keys(RD.LESSONS || {}).concat(Object.keys(RD.EXPERIMENTS || {})).forEach(function (i) { L.push(['mlesson', i]); });
      var S = Object.keys(RD.FREE_PLAY_STARTS || {}).filter(function (i) { return RD.FREE_PLAY_STARTS[i].list; }).map(function (i) { return ['mscenario', i]; });
      for (var q of P.concat(L, S)) { RD.BoardPanels.set('side', true); await W(120); document.getElementById('mainMenuBtn').click(); await W(80); var x = document.createElement('button'); x.setAttribute('data-' + q[0], q[1]); document.querySelector('#missionOverlay .mission-modal').appendChild(x); x.click(); x.remove(); await W(350);
        var t = document.querySelector('#tabbar [data-tab="instructor"]'), list = document.getElementById('instructorCard'); o.n++; o.kinds[q[0]] = (o.kinds[q[0]] || 0) + 1; if (!list.getClientRects().length || !t.classList.contains('on') || !document.getElementById('missionOverlay').hidden) o.bad.push(q.join(' ')); if (list.innerText.trim().length < 80) o.bad.push(q.join(' ') + ' says nothing'); }
      return o; });
  }
  r = await starts(); ck('STARTS: every walkthrough, lesson and start with a list opens the panel at the Instructor tab', !r.bad.length && r.kinds.wtstart >= 6 && r.kinds.mlesson >= 1 /* the two old lessons are gone (1.12.1) */ && r.kinds.mscenario >= 5 && !p.errs.length, [r, p.errs]); await shut();
  r = await starts(['app.js', "          if (RD.BoardPanels) RD.BoardPanels.open('side');\n          var slTab", '          var slTab']); ck('INJECTED a start with a list leaves it closed -> STARTS goes red', p.hit === 1 && r.bad.length > 0, [p.hit, r.bad]); await shut();

  async function news(inj) {
    await open(1366, 768, null, inj); return p.evaluate(async function () {
      var o = {}, W = function (m) { return new Promise(function (d) { setTimeout(d, m); }); }, s = RD.__dev.service(), K = document.getElementById('cpKey-side'), on = function () { return K.getAttribute('data-news'); }; document.querySelector('#tabbar [data-tab="indications"]').click(); RD.BoardPanels.set('side', true); await W(400); o.calm = on(); o.w0 = K.getBoundingClientRect().width;
      s.handleCommand({ action: 'scram' }); s.handleCommand({ action: 'scram' }); var i = 0; while (i++ < 40 && !on()) await W(250); o.lit = on(); o.said = K.getAttribute('aria-label'); o.w1 = K.getBoundingClientRect().width; var t = document.getElementById('coachToast'); o.toast = !!(t && t.classList.contains('show')); K.click(); await W(400);
      o.tab = document.querySelector('#tabbar button.on').getAttribute('data-tab'); o.off = on(); RD.BoardPanels.set('side', true); await W(1200); o.stays = on(); return o; });
  }
  var nw = function (r) { return !r.calm && r.lit === 'yes' && /new message/.test(r.said) && r.w0 === r.w1 && !r.toast && r.tab === 'instructor' && !r.off && !r.stays; };
  r = await news(); ck('NEWS: a trip in free play marks the Instructor button, its size kept; it opens the Instructor tab; read, the mark is gone', nw(r) && !p.errs.length, [r, p.errs]); await shut();
  for (m of [['board_panels.js', "if (t) t.click(); } set(", '} set(', 'the button opens the tab that was open last'], ['app.js', 'RD.BoardPanels.tick(snap, instrNews(snap))', 'RD.BoardPanels.tick(snap)', 'nobody says there is a message'], ['app.js', 'if (RD.BoardPanels && RD.BoardPanels.live() && RD.BoardPanels.closed().side) {', 'if (false) {', 'the small notice stands in the corner of the window']]) { r = await news(m.slice(0, 3)); ck('INJECTED ' + m[3] + ' -> NEWS goes red', p.hit === 1 && !nw(r), [p.hit, r]); await shut(); }

  async function keys(inj) {
    await open(1600, 1000, null, inj); var o = {}, st = function () { return p.evaluate(function () { return RD.BoardCards.state().open; }); }; await p.evaluate(function () { document.querySelector('.bg-gauge').click(); }); await p.keyboard.press('s'); o.large = [await p.isVisible('.bg-large'), await st()]; await p.keyboard.press('Escape'); await p.evaluate(function () { document.getElementById('helpBtn').click(); }); await p.keyboard.press('p'); o.help = await st(); await p.keyboard.press('Escape');
    o.names = await p.evaluate(function () { var bad = [], n = 0; Object.keys(RD.BoardCol.TABS).forEach(function (k) { RD.BoardCards.show(k); [].forEach.call(document.querySelectorAll('.cc-panel input, .cc-panel .bd-num-steps button'), function (e) { if (!e.getClientRects().length) return; n++; var l = e.getAttribute('aria-labelledby'), t = l ? (document.getElementById(l) || {}).textContent : e.getAttribute('aria-label'); if (!t || !/[a-z]{3}/i.test(t) || /^(\w+), \1$/.test(t)) bad.push(k + ' ' + (t || e.textContent || e.tagName)); }); }); return { n: n, bad: bad }; }); return o;
  }
  /* S is Secondary since the tabs go by system (2026-12-29); it was Startup. Under Help the letter P (Primary) must leave Secondary open */
  var ky = function (r) { return r.large[0] && r.large[1] === 'steam' && r.help === 'steam' && r.names.n > 20 && !r.names.bad.length; };
  r = await keys(); ck("KEYS: a tab's letter works beside a gauge's large view and not under a window; every box and arrow is named", ky(r) && !p.errs.length, [r, p.errs]); await shut();
  for (m of [['board_cards.js', '[role="dialog"]:not(.bg-large)', '[role="dialog"]', 'the large view stops the letters'], ['board_cards.js', "u.setAttribute('aria-label', w.m", "u.setAttribute('data-x', w.m", 'the arrows have no name']]) { r = await keys(m.slice(0, 3)); ck('INJECTED ' + m[3] + ' -> KEYS goes red', p.hit === 1 && !ky(r), [p.hit, r]); await shut(); }

  /* OUTLINES: the steady ones of a step, on what it asks the player to watch, stand on the new board too, when a panel closes and the board is built again */
  async function rings(inj) {
    await open(1600, 1000, null, inj); return p.evaluate(async function () {
      var W = function (m) { return new Promise(function (d) { setTimeout(d, m); }); }, L = function () { return [].map.call(document.querySelectorAll('.ckl-watch-glow, .ckl-check-glow, .ckl-step-glow'), function (e) { var t = e.closest('[data-item]'); return e.getClientRects().length && t ? (e.classList.contains('ckl-step-glow') ? 'press ' : 'watch ') + t.getAttribute('data-item') : ''; }).filter(Boolean).sort().join(); }, b = document.createElement('button'), o = {};
      b.setAttribute('data-ckl-start', 'pwr_sg_level'); document.body.appendChild(b); b.click(); b.remove(); var c = RD.__dev.service().instructor.checklist; c.idx = 2; c.done[0] = c.done[1] = true; RD.BoardCards.show('steam'); await W(1300); o.open = L(); ['side', 'chart'].forEach(function (k) { RD.BoardPanels.set(k, true); }); await W(1300); o.shut = L(); ['side', 'chart'].forEach(function (k) { RD.BoardPanels.set(k, false); }); await W(1300); o.again = L(); return o; });
  }
  var ri = function (r) { return /watch/.test(r.open) && /press/.test(r.open) && r.open === r.shut && r.open === r.again; };
  r = await rings(); ck('OUTLINES: what a step rings and what it asks to watch keep their outlines when the panels close and open', ri(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await rings(['app.js', 'if (cklLastWatch && cklState.key) applyCklWatchGlow(cklLastWatch.labels, cklLastWatch.press);', '']); ck('INJECTED only the key to press is outlined again -> OUTLINES goes red', p.hit === 1 && !ri(r), [p.hit, r.shut]); await shut();

  async function reason(w, h, inj) {   // and no key of the bar moves for it
    await open(w, h, null, inj); return p.evaluate(async function () { var e = document.getElementById('warpInfo'), o = [], at = function () { return [].map.call(document.querySelectorAll('.cp-bar button'), function (x) { return Math.round(x.getBoundingClientRect().left); }).join(); }, was; RD.BoardPanels.set('side', true); await new Promise(function (d) { setTimeout(d, 500); }); RD.__dev.service().stop(); was = at(); ['Dropped to real time \u2014 trip limit crossed', 'Dropped to real time \u2014 equipment failure', 'Dropped to real time \u2014 new alarm: Steam Gen. Level Low', 'New alarm: Pressurizer Level Far Below Program, make-up has lost it', 'WARP keeps dropping to 60\u00d7 on brief pressure swings (12 times)'].forEach(function (t) {
        e.hidden = false; e.className = 'warp-info mono dropped'; e.textContent = t; var q = e.getBoundingClientRect(), b = document.querySelector('.cp-bar').getBoundingClientRect(); if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 || q.width < 60 || q.bottom > b.bottom + 1 || q.top < b.top - 1) o.push([t, e.scrollHeight, e.clientHeight, Math.round(q.width)]); if (at() !== was) o.push('a key moved'); var sc = document.getElementById('scannerPanel').getBoundingClientRect().width; if (sc < 120) o.push('the Scanner has ' + Math.round(sc)); }); return o; });
  }
  for (var z of [[1280, 720], [1310, 768], [1366, 768], [1600, 1000], [2391, 1293]]) { r = await reason(z[0], z[1]); ck(z.join('x') + ' REASON: why the clock dropped is whole in the bar', !r.length, r); await shut(); }
  r = await reason(1366, 768, ['board_panels.css', '.cp-bar .warp-info { line-height: 13px; max-height: 26px; }', '.cp-bar .warp-info { white-space: nowrap; display: block; }']); ck('INJECTED one line only -> REASON goes red', p.hit === 1 && r.length > 0, [p.hit, r.length]); await shut();

  await b.close(); console.log('\nverify_closed_panels_ui: ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
