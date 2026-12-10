/* verify_start_tmi2.js — the Three Mile Island free-play start in the page (#934), at 1440x900 and
 * 1366x768: Main Menu > Scenarios starts it, under the menu's only NEW badge, the WHOLE list shows without scrolling in every state of its
 * button, the button counts down and starts the accident, the failures read ACTIVE, the free-play
 * debrief never replaces the list, the list closes and comes back, Reset puts the button back.
 * The plant side is run_start_tmi2.js's. SHOTDIR=<dir> saves screenshots.
 * Run: node test/verify_start_tmi2.js */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var SHOT = process.env.SHOTDIR, pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    var p = await b.newPage({ viewport: vp }), T = vp.width + 'x' + vp.height + ': ', errs = [];
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
    var menu = await p.evaluate(function () {
      var m = document.getElementById('mpModes'), b = [].filter.call(document.querySelectorAll('body *'), function (e) {
        return e.children.length === 0 && /^new$/i.test(e.textContent.trim()) && e.getClientRects().length; });
      return { names: [].map.call(m.querySelectorAll('.mp-cat-t'), function (e) { return e.firstChild.textContent; }).join(),
               ch: RD.Flags.channel ? RD.Flags.channel() : '?',
               badges: b.map(function (e) { var r = e.closest('[data-mmode]'); return (r ? r.getAttribute('data-mmode') : '?') + ' ' + getComputedStyle(e).color; }).join() }; });
    ck(T + 'the public menu lists Scenarios after Walkthroughs', menu.names === 'Lessons,Walkthroughs,Scenarios,Free Play' && menu.ch === 'public', JSON.stringify(menu));
    ck(T + 'one NEW badge on the page, green, on Scenarios', menu.badges === 'accidents rgb(121, 210, 151)', menu.badges);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'menu_' + vp.width + '.png') });
    await p.click('[data-mmode="free"]');
    ck(T + 'Free Play no longer lists it', (await p.$$('[data-minit]')).length === 5 && !/Three Mile/.test(await p.textContent('#mpContent')));
    await p.click('[data-mmode="accidents"]');
    ck(T + 'Scenarios offers the one start', (await p.$$('#mpContent .btn')).length === 1 && /Three Mile Island/.test(await p.textContent('#mpContent')));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'menu_' + vp.width + '_scenarios.png') });
    await p.click('[data-mscenario="three_mile_island"]');
    await p.waitForSelector('.start-list');
    // Everything on the list inside the pane that could scroll it: nothing clipped, nothing to scroll.
    var fit = function () { return p.evaluate(function () {
      var l = document.querySelector('.start-list').getBoundingClientRect(), bad = [];
      ['#instrLog', '#instructorCard .instr-body', '#instructorCard'].forEach(function (q) {
        var e = document.querySelector(q), r = e.getBoundingClientRect();
        if (l.bottom > r.bottom + 0.5 || l.top < r.top - 0.5 || l.right > r.right + 0.5 || e.scrollHeight > e.clientHeight) bad.push(q);
      });
      if (l.bottom > innerHeight) bad.push('window');
      return { ok: !bad.length && l.height > 200, note: Math.round(l.height) + ' px ' + bad.join(' ') };
    }); };
    var text = function (q) { return p.evaluate(function (q) { var e = document.querySelector(q); return e && e.offsetParent !== null ? e.textContent.trim() : null; }, q); };
    var f = await fit();
    ck(T + 'the list fits with nothing to scroll, button up', f.ok, f.note);
    ck(T + 'the button heads the list', /^Start the accident$/.test(await text('.sl-start')) &&
       await p.evaluate(function () { return document.querySelector('.sl-start').getBoundingClientRect().bottom <= document.querySelector('.sl-h').getBoundingClientRect().top; }));
    ck(T + 'every row of the list is drawn', await p.evaluate(function () {
      var L = RD.FREE_PLAY_STARTS.three_mile_island.list, n = 0; L.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n >= 10; }));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'tmi_' + vp.width + '_ready.png') });

    // PAUSED PRESS: the countdown says it waits for the clock, and waits.
    if (!await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.waitForTimeout(200);
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start'); await p.waitForTimeout(700); var t2 = await text('.sl-start');
    ck(T + 'pressed on a stopped clock it says to press Play, and holds', /press Play/.test(t1 || '') && t1 === t2, t1 + ' / ' + t2);
    ck(T + 'a pressed button cannot be pressed again', await p.evaluate(function () { return document.querySelector('.sl-start').disabled; }));
    f = await fit(); ck(T + 'the list still fits while it counts down', f.ok, f.note);
    await p.click('#playBtn');
    await p.waitForFunction(function () { return !!document.querySelector('.sl-clock'); }, null, { timeout: 15000 }).catch(function () {});
    ck(T + 'the accident starts and the button becomes the clock since', /^Since the accident began: 0:00:0\d$/.test(await text('.sl-clock') || ''), await text('.sl-clock'));
    await p.waitForTimeout(6000);
    f = await fit(); ck(T + 'the list still fits with the accident running', f.ok, f.note);
    ck(T + 'the debrief does not replace the list, and raises no toast', await p.evaluate(function () {
      var t = document.getElementById('coachToast');
      return !!document.querySelector('.start-list') && !document.querySelector('.coach') && !(t && t.classList.contains('show')); }));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'tmi_' + vp.width + '_running.png') });
    await p.click('[data-sl-hide]'); await p.waitForTimeout(400);
    ck(T + 'the list closes to the idle tab with a button to bring it back', !(await text('.start-list')) && !!(await text('[data-sl-show]')));
    await p.click('[data-sl-show]'); await p.waitForTimeout(300);
    f = await fit(); ck(T + 'and comes back whole', f.ok, f.note);
    await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
    var act = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.fail-row.active'), function (r) { return r.id; }).sort().join(); });
    ck(T + 'the failures read active on the Inject Failure tab', act === 'fail-loss_of_feedwater,fail-porv_indicator_stuck_closed,fail-stuck_porv_open', act);
    var save = await p.evaluate(function () { window.dispatchEvent(new Event('pagehide'));
      return JSON.stringify((JSON.parse(localStorage.getItem('rd_autosave') || '{}')).snapshot || null); });
    // RESET from the menu
    await p.click('#mainMenuBtn'); await p.click('[data-mreset="arm"]').catch(function () {});
    await p.click('[data-mconfirm-go], [data-mreset="go"]').catch(function () {});
    await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(400);
    ck(T + 'Reset puts the button back', /^Start the accident$/.test(await text('.sl-start') || ''), await text('.sl-top'));
    // another start: no list
    await p.click('#mainMenuBtn'); await p.click('[data-mmode="free"]').catch(function () {});
    await p.click('[data-minit="hot_full_power"]'); await p.click('[data-mfree]'); await p.waitForTimeout(200);
    if (await p.isVisible('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]');
    await p.waitForTimeout(500);
    ck(T + 'another starting condition shows no list', !(await text('.start-list')) && !(await text('[data-sl-show]')));
    // a save of the running accident, loaded on that other plant: the list is back, and Reset is this start
    await p.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(save) }).catch(function (e) { errs.push('load: ' + e.message); });
    await p.waitForTimeout(800);
    ck(T + 'a loaded save brings the list and its clock back', /Since the accident began/.test(await text('.sl-top') || ''), await text('.sl-top'));
    await p.click('#mainMenuBtn');
    ck(T + 'and Reset names this start', /Three Mile Island/.test(await text('#mpSession .m-note') || ''), await text('#mpSession .m-note'));
    // the start asks before it replaces a plant that has run, then starts fresh
    await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario]'); await p.waitForTimeout(200);
    var asked = await p.isVisible('[data-mconfirm-go]') && await p.isVisible('#missionOverlay');
    if (asked) await p.click('[data-mconfirm-go]');
    await p.waitForTimeout(500);
    ck(T + 'the Scenarios start asks before replacing a running plant, then starts over', asked && /^Start the accident$/.test(await text('.sl-start') || ''), asked + ' ' + await text('.sl-top'));
    ck(T + 'no page errors', !errs.length, errs[0]);
    await p.close();
  }
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
