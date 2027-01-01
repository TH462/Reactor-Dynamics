/* verify_start_davis_besse.js — the Davis-Besse, 1977 free-play start in the page, at 1440x900 and 1366x768:
 * Main Menu > Scenarios starts it, the chart opens on its channels, the WHOLE list shows without scrolling in
 * every state of its button, the player's steps are underlined, the list ends on Dunn's warning, the button
 * counts down and starts the incident, the failures read ACTIVE, every row lights equipment on the board, and
 * Reset puts the button back. Modelled on verify_start_tmi2.js; the plant side is run_start_davis_besse.js's.
 * SHOTDIR=<dir> saves screenshots. Run: node test/verify_start_davis_besse.js */
'use strict';
var TABS = require('./card_tabs');   // waits for the drawn picture; what a list and a lit control must be here is what 1.12.0-rc3 asked (the board players have)
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var SHOT = process.env.SHOTDIR, INJ = process.env.INJECT || '', pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    var p = await b.newPage({ viewport: vp }), T = vp.width + 'x' + vp.height + ': ', errs = [];
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
    await p.click('[data-mmode="accidents"]');
    ck(T + 'Scenarios offers Davis-Besse with its own line', /Davis-Besse, 1977[\s\S]*a relief valve sticks open at a plant in Ohio, as one would at TMI/.test(await p.textContent('#mpContent')) && !!(await p.$('[data-mscenario="davis_besse"]')));
    await p.click('[data-mscenario="davis_besse"]');
    await p.waitForSelector('.start-list');
    await p.waitForTimeout(700);
    var ln = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (e) { return e.getAttribute('data-ser'); }).join(); });
    ck(T + 'the chart starts on pressure, subcooling, pressurizer level and inventory', ln === 'pressure,subcool,pzr_level,inventory', ln);
    var fit = function () { return TABS.whole(p); };
    var text = function (q) { return p.evaluate(function (q) { var e = document.querySelector(q); return e && e.offsetParent !== null ? e.textContent.trim() : null; }, q); };
    var f = await fit();
    ck(T + 'the list is in its one type size, button up', f.ok, f.note);
    ck(T + 'the button heads the list, under the Davis-Besse title', /^Start the incident$/.test(await text('.sl-start')) && /Davis-Besse/.test(await p.textContent('#instructorCard')));
    ck(T + 'every row of the list is drawn', await p.evaluate(function () {
      var n = 0; RD.FREE_PLAY_STARTS.davis_besse.list.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n === 13; }));
    // INJECTION: drop `act` from the block-valve row -> red.
    var und = await p.evaluate(function () {
      return [].map.call(document.querySelectorAll('.sl-t tr'), function (r) { return /underline/.test(getComputedStyle(r.querySelector('b')).textDecorationLine) ? r.getAttribute('data-sl-row') : ''; }).filter(Boolean).join(); });
    ck(T + 'the five steps the player takes are underlined, no event is', und === '5,8,10,11,12', und);
    ck(T + 'the list ends on Dunn\'s warning and when it reached operators', /an engineer warned that at full power it was "possible, perhaps probable" that it would not\./.test(await text('.sl-end') || '') && /a week after Three Mile Island\.$/.test(await text('.sl-end') || ''));
    if (SHOT) await p.screenshot({ path: require('path').join(SHOT, 'db_' + vp.width + '_ready.png') });
    // the press, on a running clock
    if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start');
    f = await fit();
    ck(T + 'the button counts down and the type keeps its size', /^Starting in [1-5] s$/.test(t1 || '') && f.ok, t1 + ' ' + f.note);
    await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
    await p.waitForTimeout(800);
    var cs = await text('#clock');
    ck(T + 'the clock counts T+ from the start of the incident, and the button goes', /^T\+00:00:0\d$/.test(cs || '') && !(await text('.sl-start')), cs);
    // ride on to 2 minutes: the MSIV and the relief valve have gone
    await p.evaluate(function (inj) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60;
      if (inj === 'no_auto') RD.FREE_PLAY_STARTS.davis_besse.events.forEach(function (e) { e.commands.forEach(function (c) { delete c.cause; }); });
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + 120) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, INJ);
    await TABS.settled(p); await p.waitForTimeout(800);
    f = await TABS.whole(p, true); ck(T + 'with the incident running the type keeps its size, and every step is in sight in its turn', f.ok, f.note);
    var on = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); });
    ck(T + 'at 2 minutes the feed, MSIV and relief valve rows are checked, and no other', on === '0,1,2', on);
    /* THE SCRIPTED MSIV CLOSE READS AUTOMATIC (critic round 1, 2026-12-16): row 1 says "The MSIV shuts by itself", and the
     * close at 63 s is the start's, not the player's. Before: "MSIV SHUT — Manual" and SHUT BY OPERATOR beside it.
     * INJECTION: INJECT=no_auto strips the event's cause:'auto' -> both red ("— Manual", SHUT BY OPERATOR). */
    var mt = await p.evaluate(function () { var t = document.querySelector('.alarm-tile[data-ack="msiv_closed"]'); return t ? t.textContent.trim() : ''; });
    ck(T + 'the MSIV SHUT tile reads Automatic, not Manual, for the start\'s own close', / — Automatic$/.test(mt), mt);
    await p.hover('[data-item="imrpp99kx2y"]'); await p.waitForTimeout(400);
    var mh = await p.evaluate(function () { var e = document.querySelector('#scanner .scan-live'); return e ? e.textContent : ''; });
    ck(T + 'hovering the MSIV says SHUT AUTOMATICALLY, not by the operator', mh === 'SHUT AUTOMATICALLY', mh);
    await p.hover('#mainMenuBtn');
    ck(T + 'the relief valve lamp still reads CLOSED with the valve open', await p.evaluate(function () { var q = RD.__dev.service().assembleSnapshot(); return q.true_state.porv_open === true && q.instruments.porv_indicator === 'closed'; }));
    var dead = await p.evaluate(function () { var out = [];
      RD.FREE_PLAY_STARTS.davis_besse.list.parts.forEach(function (x) { x.rows.forEach(function (r) {
        if (!r[3] || !r[3].hl || !r[3].hl.length) out.push('NOTHING ' + r[1]); else out = out.concat(r[3].hl); }); });
      return out; });
    dead = (await TABS.dark(p, dead)).join();
    ck(T + 'every row lights equipment that is on the board', dead === '', dead);
    var lit = function () { return p.evaluate(function () { return document.querySelectorAll('#viewArea .ckl-glow').length; }); };
    /* the current step here is an event, so nothing is lit without a pointer (owner 2026-12-23; was the 2026-12-15 standing glow) */
    await p.hover('#mainMenuBtn'); await p.waitForTimeout(200); var base = await lit();
    await p.hover('[data-sl-row="8"]'); var one = await lit();
    await p.hover('#mainMenuBtn'); var off = await lit();
    ck(T + 'pointing at the block-valve row lights it, leaving clears it: an event row lights nothing by itself (owner 2026-12-23)', one === 1 && base === 0 && off === 0, one + ',' + off + ' (current ' + base + ')');
    /* OVERDUE (owner 2026-12-15: "for all scenarios, when the time is up for a step, turn that step yellow."): at 7 min 30 s
     * with STOP not pressed, the 6 min STOP row (due 7 min) is amber with a "!" and no other row is; pressing STOP checks it
     * and clears the amber. INJECTION, by hand 2026-12-15: the sl-late toggle in renderStartList removed -> red. */
    var ride = function (sec, cmd) { return p.evaluate(function (a) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60;
      if (a.cmd) s.handleCommand(a.cmd); var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + a.sec) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, { sec: sec, cmd: cmd || null }); };
    var lateNow = function () { return p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-late'); }).map(function (r) {
      var td = r.querySelector('td'); return r.getAttribute('data-sl-row') + ':' + getComputedStyle(td).color + ':' + getComputedStyle(r.querySelector('.sl-time'), '::after').content; }).join(); }); };
    /* the STOP row is dark while STOP is refused, 3:50 to 4:50 (run_start_davis_besse has the times). INJECTION: INJECT=no_wait -> red */
    if (INJ === 'no_wait') await p.evaluate(function () { delete RD.FREE_PLAY_STARTS.davis_besse.list.parts[0].rows[5][3].lit_when; });
    var stopRow = function () { return p.evaluate(function () { return (document.querySelector('[data-sl-row="5"]').classList.contains('sl-cur') ? 'row' : '-') + document.querySelectorAll('#viewArea .ckl-glow').length; }); };
    await ride(270); await p.waitForTimeout(600); var w1 = await stopRow(); await ride(300); await p.waitForTimeout(600); var w2 = await stopRow();
    ck(T + 'at 4 min 30 s neither the STOP row nor its card is lit, at 5 min both are', w1 === '-0' && w2 === 'row1', w1 + ' ' + w2);
    await ride(450); await TABS.settled(p); await p.waitForTimeout(800);
    var ln5 = await lateNow();
    ck(T + 'at 7 min 30 s with STOP not pressed, only the STOP row is late: amber, with a "!"', ln5 === '5:rgb(217, 164, 65):"!"', ln5);
    /* the owner's own example: at the STOP row the ECCS card is lit, not INVENTORY under it, and nothing else */
    await p.hover('#mainMenuBtn'); await p.waitForTimeout(300);
    var own = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#viewArea .ckl-glow'), function (e) { return e.closest('[data-item]').getAttribute('data-item'); }).join(); });
    ck(T + 'with no pointer, the STOP row lights the ECCS card and only that (owner 2026-12-23)', own === 'imrzpfd4qox', own);
    f = await fit(); ck(T + 'with a late row the type keeps its size and the due step is in sight', f.ok, f.note);
    if (SHOT) await p.screenshot({ path: require('path').join(SHOT, 'db_' + vp.width + '_late.png') });
    await ride(455, { action: 'set_hpi', active: false }); await TABS.settled(p); await p.waitForTimeout(800);
    var ln6 = await lateNow(), d5 = await p.evaluate(function () { return document.querySelector('[data-sl-row="5"]').classList.contains('sl-done'); });
    ck(T + 'pressing STOP checks the row and clears the amber', ln6 === '' && d5, ln6 + ' done ' + d5);
    await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
    var act = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.fail-row.active'), function (r) { return r.id; }).sort().join(); });
    ck(T + 'the failures read active on the Inject Failure tab', act === 'fail-loss_of_feedwater,fail-porv_indicator_stuck_closed,fail-stuck_porv_open', act);
    if (SHOT) await p.screenshot({ path: require('path').join(SHOT, 'db_' + vp.width + '_running.png') });
    var deep = await TABS.late(p);
    await p.click('#mainMenuBtn'); await p.click('[data-mreset="arm"]').catch(function () {});
    await p.click('[data-mconfirm-go], [data-mreset="go"]').catch(function () {});
    var back = await TABS.button(p); ck(T + 'a reset from the last step opens the list at its top, the button in sight', back.ok && deep > 0, 'scrolled ' + deep + ' px before; ' + back.note);
    await p.setViewportSize(vp);
    await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(400);
    ck(T + 'Reset puts the button back', /^Start the incident$/.test(await text('.sl-start') || ''), await text('.sl-top'));
    ck(T + 'no page errors', !errs.length, errs[0]);
    await p.close();
  }
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
