/* verify_start_sbloca.js — the Small-break LOCA free-play start in the page, at 1440x900 and 1366x768:
 * Main Menu > Scenarios starts it, the chart opens on its channels, the WHOLE list shows without scrolling in
 * every state of its button, the player's steps are underlined, the list ends on the plain promise that the fuel stays covered,
 * the button counts down and starts the break, the failure reads ACTIVE, every row lights equipment on the
 * board, and Reset puts the button back. Modelled on verify_start_davis_besse.js; the plant side is
 * run_start_sbloca.js's. SHOTDIR=<dir> saves screenshots. Run: node test/verify_start_sbloca.js */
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
    await p.click('[data-mmode="accidents"]');
    ck(T + 'Scenarios offers the small-break LOCA with its own line', /Small-break LOCA[\s\S]*Cool the plant down through its steam generator/.test(await p.textContent('#mpContent')) && !!(await p.$('[data-mscenario="small_break_loca"]')));
    await p.click('[data-mscenario="small_break_loca"]');
    await p.waitForSelector('.start-list');
    await p.waitForTimeout(700);
    var ln = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (e) { return e.getAttribute('data-ser'); }).join(); });
    ck(T + 'the chart starts on plant pressure, subcooling, inventory and steam pressure (drawn in the chart\'s own group order)', ln === 'pressure,subcool,inventory,steam_p', ln);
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
    ck(T + 'the button heads the list, under the small-break LOCA title', /^Start the break$/.test(await text('.sl-start')) && /Small-break LOCA/.test(await p.textContent('#instructorCard')));
    ck(T + 'every row of the list is drawn', await p.evaluate(function () {
      var n = 0; RD.FREE_PLAY_STARTS.small_break_loca.list.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n === 11; }));
    // INJECTION: drop `act` from the steam-dump row -> red.
    var und = await p.evaluate(function () {
      return [].map.call(document.querySelectorAll('.sl-t tr'), function (r) { return /underline/.test(getComputedStyle(r.querySelector('b')).textDecorationLine) ? r.getAttribute('data-sl-row') : ''; }).filter(Boolean).join(); });
    ck(T + 'the two steps the player takes are underlined, no event is', und === '5,6', und);
    ck(T + 'the list ends on the plain promise: follow the steps and the fuel stays covered', /^Follow these steps and the fuel stays covered with water the whole way\.$/.test(await text('.sl-end') || ''), await text('.sl-end'));
    if (SHOT) await p.screenshot({ path: require('path').join(SHOT, 'sbloca_' + vp.width + '_ready.png') });
    // the press, on a running clock
    if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start');
    f = await fit();
    ck(T + 'the button counts down and the list still fits', /^Starting in [1-5] s$/.test(t1 || '') && f.ok, t1 + ' ' + f.note);
    await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
    await p.waitForTimeout(800);
    var cs = await text('#clock');
    ck(T + 'the clock counts T+ from the break, and the button goes', /^T\+00:00:0\d$/.test(cs || '') && !(await text('.sl-start')), cs);
    // ride on to 2 min 5 s (the boil ticks at 2:01 on two SI pumps, #140): the trip, ECCS, AFW and the boil have come; the RCPs are still on
    await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60;
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + 125) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); });
    await p.waitForTimeout(800);
    f = await fit(); ck(T + 'the list still fits with the break running', f.ok, f.note);
    var on = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); });
    ck(T + 'at 2 minutes the five event rows are checked, and neither step', on === '0,1,2,3,4', on);
    var dead = await p.evaluate(function () { var out = [];
      RD.FREE_PLAY_STARTS.small_break_loca.list.parts.forEach(function (x) { x.rows.forEach(function (r) {
        if (!r[3] || !r[3].hl || !r[3].hl.length) out.push(r[1]); else r[3].hl.forEach(function (l) { var e = RD.Highlight.resolve(l); if (!e || !e.getClientRects().length) out.push(l); }); }); });
      return out.join(); });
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
    await p.click('#mainMenuBtn'); await p.click('[data-mreset="arm"]').catch(function () {});
    await p.click('[data-mconfirm-go], [data-mreset="go"]').catch(function () {});
    await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(400);
    ck(T + 'Reset puts the button back', /^Start the break$/.test(await text('.sl-start') || ''), await text('.sl-top'));
    ck(T + 'no page errors', !errs.length, errs[0]);
    await p.close();
  }
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
