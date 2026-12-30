/* verify_start_sbloca.js — the Small-break LOCA free-play start in the page, at 1440x900 and 1366x768:
 * Main Menu > Scenarios starts it, the chart opens on its channels, the WHOLE list shows without scrolling in
 * every state of its button, the player's steps are underlined, the list ends on the plain promise that the fuel stays covered,
 * the button counts down and starts the break, the failure reads ACTIVE, every row lights equipment on the
 * board, and Reset puts the button back. Modelled on verify_start_davis_besse.js; the plant side is
 * run_start_sbloca.js's. SHOTDIR=<dir> saves screenshots. Run: node test/verify_start_sbloca.js */
'use strict';
var TABS = require('./card_tabs');   // waits for the drawn picture; what a list and a lit control must be here is what 1.12.0-rc3 asked (the board players have)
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
    await p.click('[data-mmode="accidents"]');
    ck(T + 'Scenarios offers the small-break LOCA with its own line', /Small-break LOCA[\s\S]*Cool the plant down through its steam generator/.test(await p.textContent('#mpContent')) && !!(await p.$('[data-mscenario="small_break_loca"]')));
    await p.click('[data-mscenario="small_break_loca"]');
    await p.waitForSelector('.start-list');
    await p.waitForTimeout(700);
    var ln = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (e) { return e.getAttribute('data-ser'); }).join(); });
    ck(T + 'the chart starts on plant pressure, subcooling, inventory and steam pressure (drawn in the chart\'s own group order)', ln === 'pressure,subcool,inventory,steam_p', ln);
    var fit = function () { return TABS.whole(p); };
    var text = function (q) { return p.evaluate(function (q) { var e = document.querySelector(q); return e && e.offsetParent !== null ? e.textContent.trim() : null; }, q); };
    var f = await fit();
    ck(T + 'the list is in its one type size, button up', f.ok, f.note);
    ck(T + 'the button heads the list, under the small-break LOCA title', /^Start the break$/.test(await text('.sl-start')) && /Small-break LOCA/.test(await p.textContent('#instructorCard')));
    ck(T + 'every row of the list is drawn', await p.evaluate(function () {
      var n = 0; RD.FREE_PLAY_STARTS.small_break_loca.list.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n === 11; }));
    // INJECTION: drop `act` from the steam-dump row -> red.
    var und = await p.evaluate(function () {
      return [].map.call(document.querySelectorAll('.sl-t tr'), function (r) { return /underline/.test(getComputedStyle(r.querySelector('b')).textDecorationLine) ? r.getAttribute('data-sl-row') : ''; }).filter(Boolean).join(); });
    ck(T + 'the two steps the player takes are underlined, no event is', und === '4,6', und);
    ck(T + 'the list ends on the plain promise: follow the steps and the fuel stays covered', /^With these steps the fuel stays covered with water\.$/.test(await text('.sl-end') || ''), await text('.sl-end'));
    if (SHOT) await p.screenshot({ path: require('path').join(SHOT, 'sbloca_' + vp.width + '_ready.png') });
    // the press, on a running clock
    if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start');
    f = await fit();
    ck(T + 'the button counts down and the type keeps its size', /^Starting in [1-5] s$/.test(t1 || '') && f.ok, t1 + ' ' + f.note);
    await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
    await p.waitForTimeout(800);
    var cs = await text('#clock');
    ck(T + 'the clock counts T+ from the break, and the button goes', /^T\+00:00:0\d$/.test(cs || '') && !(await text('.sl-start')), cs);
    // ride on to 95 s (the boil ticks at 1:21-1:25, 0:43 until #976): the trip, ECCS, AFW and the boil have come; the RCPs are still on
    await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60;
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + 95) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); });
    await TABS.settled(p); await p.waitForTimeout(800);
    f = await TABS.whole(p, true); ck(T + 'with the break running the type keeps its size, and every step is in sight in its turn', f.ok, f.note);
    var on = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); });
    ck(T + 'at 95 seconds the five event rows are checked, and neither step', on === '0,1,2,3,5', on);
    var dead = await p.evaluate(function () { var out = [];
      RD.FREE_PLAY_STARTS.small_break_loca.list.parts.forEach(function (x) { x.rows.forEach(function (r) {
        if (!r[3] || !r[3].hl || !r[3].hl.length) out.push('NOTHING ' + r[1]); else out = out.concat(r[3].hl); }); });
      return out; });
    dead = (await TABS.dark(p, dead)).join();
    ck(T + 'every row lights equipment that is on the board', dead === '', dead);
    var lit = function () { return p.evaluate(function () { return document.querySelectorAll('#viewArea .ckl-glow').length; }); };
    /* the current step here is the player's (RCP OFF), so with no pointer its card is lit and nothing else (owner 2026-12-23) */
    await p.hover('#mainMenuBtn'); await p.waitForTimeout(200); var base = await lit(), own = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#viewArea .ckl-glow'), function (e) { return e.closest('[data-item]').getAttribute('data-item'); }).join(); });
    await p.hover('[data-sl-row="8"]'); var one = await lit();   // the accumulators row: one label
    await p.hover('#mainMenuBtn'); var off = await lit();
    ck(T + 'pointing at the accumulators row lights them, leaving brings back the RCP card the current step is worked on (owner 2026-12-23)', one === 1 && own === 'imrsjyqoq6t' && off === 1, one + ',' + off + ' (current ' + base + ' ' + own + ')');
    await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
    var act = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.fail-row.active'), function (r) { return r.id; }).sort().join(); });
    ck(T + 'the break reads active on the Inject Failure tab', act === 'fail-large_loca', act);
    if (SHOT) await p.screenshot({ path: require('path').join(SHOT, 'sbloca_' + vp.width + '_running.png') });
    /* CONTINUE NAMES THE SCENARIO (gauntlet, 1.12.0-rc5: "Free Play, Mode 3, Hot Standby"). INJECTION: INJECT=no_name, the save without its start -> red */
    await p.evaluate(function (inj) { RD.__dev.autosave(); if (inj === 'no_name') { var a = JSON.parse(localStorage.getItem('rd_autosave')); a.snapshot.metadata.start_script = null; localStorage.setItem('rd_autosave', JSON.stringify(a)); } }, process.env.INJECT);
    await p.click('#mainMenuBtn'); var con = await text('[data-mcontinue]');
    ck(T + 'Continue in the Main Menu names the scenario', /Continue — Small-break LOCA, saved just now$/.test(con || ''), con);
    /* a range of times stays on one line, and inside its cell. INJECTION: INJECT=range_breaks -> red */
    await p.keyboard.press('Escape'); await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(300);
    if (process.env.INJECT === 'range_breaks') await p.addStyleTag({ content: '.sl-nb { white-space: normal !important; }' });
    var rng = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.sl-nb'), function (e) { return /–/.test(e.textContent); }).map(function (e) { return e.getClientRects().length + (e.getBoundingClientRect().right > e.closest('td').getBoundingClientRect().right ? ' out' : ''); }).join(); });
    ck(T + 'a range of times stands on one line in its cell', rng === '1', rng);
    var deep = await TABS.late(p);
    await p.click('#mainMenuBtn'); await p.click('[data-mreset="arm"]').catch(function () {});
    await p.click('[data-mconfirm-go], [data-mreset="go"]').catch(function () {});
    var back = await TABS.button(p); ck(T + 'a reset from the last step opens the list at its top, the button in sight', back.ok && deep > 0, 'scrolled ' + deep + ' px before; ' + back.note);
    await p.setViewportSize(vp);
    await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(400);
    ck(T + 'Reset puts the button back', /^Start the break$/.test(await text('.sl-start') || ''), await text('.sl-top'));
    ck(T + 'no page errors', !errs.length, errs[0]);
    await p.close();
  }
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
