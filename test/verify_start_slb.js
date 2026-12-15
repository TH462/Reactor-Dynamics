/* verify_start_slb.js — the two steam line break free-play starts in the page, at 1440x900 and 1366x768, under CI's
 * font metrics (Verdana override after load: TUNING_LOG 2026-12-14-develop-i, the rc20 overflow): Main Menu >
 * Scenarios starts each, the chart opens on its channels, the WHOLE list shows with at least 30 px of room in every
 * state of its button, the player's step is underlined, the end line is drawn, the button counts down and starts the
 * break, the failure reads ACTIVE, every row lights equipment on the board, and Reset puts the button back. Modelled
 * on verify_start_sbloca.js; the plant side is run_start_slb.js's. SHOTDIR=<dir> saves screenshots.
 * INJECTIONS (each run and seen red 2026-12-14, lane/slbscen): ROOM=200 asks for 200 px of room (red on fit);
 * a dropped `act` reds the underline check; a bogus `hl` label reds the light-up check. Run: node test/verify_start_slb.js */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var SHOT = process.env.SHOTDIR, ROOM = +(process.env.ROOM || 30), INJ = process.env.INJECT || '', pass = 0, fail = 0, worst = {};
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

var STARTS = [
  { id: 'steam_break_outside', title: 'Steam break outside containment', line: /Steam break outside containment[\s\S]*you can stop this one/,
    lanes: 'sg_draw,steam_flow,steam_p,tavg', n: 9, act: '3,5', end: /^Before: left open[\s\S]*never\.$/, fid: 'fail-steam_line_break', at: 45, doneAt: '0,1,2', hover: 3 },
  { id: 'steam_break_inside', title: 'Steam break inside containment', line: /Steam break inside containment[\s\S]*ride it out/,
    lanes: 'ctmt_p,sg_level,steam_p,tavg', n: 10, act: '2', end: /^Before: AFW blocked at 10 min[\s\S]*unavoidable\.$/, fid: 'fail-steam_line_break_upstream', at: 140, doneAt: '0,1,2,3,4,5', early: { at: 40, doneAt: '0,1' }, hover: 0 }];

(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var S of STARTS) for (var vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    var p = await b.newPage({ viewport: vp }), T = S.id + ' ' + vp.width + 'x' + vp.height + ': ', errs = [];
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    await p.addStyleTag({ content: 'body, body * { font-family: Verdana, sans-serif !important; }' });   // CI's metrics, to the pixel (develop-i)
    if (INJ === 'no_act') await p.evaluate(function (id) { RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (x) { x.rows.forEach(function (r) { delete r[3].act; }); }); }, S.id);
    if (INJ === 'bad_hl') await p.evaluate(function (id) { RD.FREE_PLAY_STARTS[id].list.parts[0].rows[0][3].hl = ['Containment Pressur']; }, S.id);
    if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
    await p.click('[data-mmode="accidents"]');
    ck(T + 'Scenarios offers it with its own line', S.line.test(await p.textContent('#mpContent')) && !!(await p.$('[data-mscenario="' + S.id + '"]')));
    await p.click('[data-mscenario="' + S.id + '"]');
    await p.waitForSelector('.start-list');
    await p.waitForTimeout(700);
    var ln = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (e) { return e.getAttribute('data-ser'); }).sort().join(); });
    ck(T + 'the chart starts on its four channels', ln === S.lanes, ln);
    /* ROOM: the least distance from the list's bottom to the bottom of each box that holds it, and of the window */
    var fit = function () { return p.evaluate(function () {
      var l = document.querySelector('.start-list').getBoundingClientRect(), bad = [], room = innerHeight - l.bottom;
      ['#instrLog', '#instructorCard .instr-body', '#instructorCard'].forEach(function (q) {
        var e = document.querySelector(q), r = e.getBoundingClientRect();
        room = Math.min(room, r.bottom - l.bottom);
        if (l.top < r.top - 0.5 || l.right > r.right + 0.5 || e.scrollHeight > e.clientHeight) bad.push(q);
      });
      return { room: Math.round(room), h: Math.round(l.height), bad: bad.join(' ') };
    }); };
    var room = function (f, state) { var k = S.id + ' ' + vp.width; worst[k] = Math.min(worst[k] == null ? 1e9 : worst[k], f.room);
      ck(T + 'the list fits with ' + ROOM + ' px of room or more, nothing to scroll, ' + state, f.room >= ROOM && !f.bad && f.h > 200, f.room + ' px room, list ' + f.h + ' px ' + f.bad); };
    var text = function (q) { return p.evaluate(function (q) { var e = document.querySelector(q); return e && e.offsetParent !== null ? e.textContent.trim() : null; }, q); };
    room(await fit(), 'button up');
    ck(T + 'the button heads the list, under the title', /^Start the break$/.test(await text('.sl-start')) && (await p.textContent('#instructorCard')).indexOf(S.title) >= 0);
    ck(T + 'every row of the list is drawn', await p.evaluate(function (a) {
      var n = 0; RD.FREE_PLAY_STARTS[a[0]].list.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n === a[1]; }, [S.id, S.n]));
    var und = await p.evaluate(function () {
      return [].map.call(document.querySelectorAll('.sl-t tr'), function (r) { return /underline/.test(getComputedStyle(r.querySelector('b')).textDecorationLine) ? r.getAttribute('data-sl-row') : ''; }).filter(Boolean).join(); });
    ck(T + 'the player\'s steps (the MSIV; outside, the letdown cue) are underlined, no event is', und === S.act, und);
    ck(T + 'the list ends on its Before/After line', S.end.test(await text('.sl-end') || ''), await text('.sl-end'));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, S.id + '_' + vp.width + '_ready.png') });
    if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start');
    ck(T + 'the button counts down', /^Starting in [1-5] s$/.test(t1 || ''), t1);
    room(await fit(), 'counting down');
    await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
    await p.waitForTimeout(800);
    var cs = await text('#clock');
    ck(T + 'the clock counts T+ from the break, and the button goes', /^T\+00:00:0\d$/.test(cs || '') && !(await text('.sl-start')), cs);
    var ride = function (sec) { return p.evaluate(function (sec) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + sec) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, sec); };
    var doneRows = function () { return p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); }); };
    if (S.early) { await ride(S.early.at); await p.waitForTimeout(800); var e0 = await doneRows();
      ck(T + 'at ' + S.early.at + ' s only the break and trip rows are checked (the MSIV still open)', e0 === S.early.doneAt, e0); }
    await p.evaluate(function (sec) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + sec) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, S.at);
    await p.waitForTimeout(800);
    room(await fit(), 'with the break running');
    var on = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); });
    ck(T + 'at ' + S.at + ' s the opening rows are checked (inside: the MSIV row too, the valve shut itself near 100 s, spray at 2:08 and Containment past 35 psig at 2:11; #799 walls and the 0 psig start, was 110 s)', on === S.doneAt, on);
    var dead = await p.evaluate(function (id) { var out = [];
      RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (x) { x.rows.forEach(function (r) {
        if (!r[3] || !r[3].hl || !r[3].hl.length) out.push(r[1]); else r[3].hl.forEach(function (l) { var e = RD.Highlight.resolve(l); if (!e || !e.getClientRects().length) out.push(l); }); }); });
      return out.join(); }, S.id);
    ck(T + 'every row lights equipment that is on the board', dead === '', dead);
    var lit = function () { return p.evaluate(function () { return document.querySelectorAll('#viewArea .ckl-glow').length; }); };
    /* the MSIV step lights the valve symbol itself (bd-tile imrpp99kx2y) while the row is pointed at: the shared hover design.
     * INJECTION: INJECT=msiv_hl points the row at 'Letdown — OPEN' -> red. */
    if (INJ === 'msiv_hl') await p.evaluate(function (a) { var n = 0; RD.FREE_PLAY_STARTS[a[0]].list.parts.forEach(function (x) { x.rows.forEach(function (r) { if (n++ === a[1]) r[3].hl = ['Letdown — OPEN']; }); }); }, [S.id, +S.act.split(',')[0]]);
    await p.hover('[data-sl-row="' + S.act.split(',')[0] + '"]');
    var mv = await p.evaluate(function () { var e = RD.Highlight.resolve('MSIV'), t = e && e.closest('[data-item]');
      return { glow: !!(e && e.classList.contains('ckl-glow')), item: t && t.getAttribute('data-item') }; });
    ck(T + 'pointing at the MSIV row lights the MSIV valve symbol on the board', mv.glow && mv.item === 'imrpp99kx2y', JSON.stringify(mv));
    await p.hover('[data-sl-row="' + S.hover + '"]'); var one = await lit();
    await p.hover('#mainMenuBtn'); var off = await lit();
    ck(T + 'pointing at a one-label row lights one item, leaving clears it', one === 1 && off === 0, one + ',' + off);
    await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
    var act = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.fail-row.active'), function (r) { return r.id; }).sort().join(); });
    ck(T + 'the break reads active on the Inject Failure tab', act === S.fid, act);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, S.id + '_' + vp.width + '_running.png') });
    await p.click('#mainMenuBtn'); await p.click('[data-mreset="arm"]').catch(function () {});
    await p.click('[data-mconfirm-go], [data-mreset="go"]').catch(function () {});
    await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(400);
    ck(T + 'Reset puts the button back', /^Start the break$/.test(await text('.sl-start') || ''), await text('.sl-top'));
    ck(T + 'no page errors', !errs.length, errs[0]);
    await p.close();
  }
  /* SWITCHING STARTS (playtest 2026-12-14, H1): Main Menu > Scenarios > B > Restart plant must draw B's rows, not A's.
   * INJECTION: run against the old build-once renderStartList (git show 8ae9f742:ui/app.js): all five switches red, each
   * showing the outside list's first row; SBLOCA, TMI-2 and Davis-Besse had the same defect. */
  var ids = ['steam_break_outside', 'steam_break_inside', 'small_break_loca', 'three_mile_island', 'davis_besse', 'small_break_loca'], chain = ids.slice(1).map(function (x, k) { return [ids[k], x]; });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
  if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
  await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="' + chain[0][0] + '"]');
  await p.waitForSelector('.start-list'); await p.waitForTimeout(500);
  for (var pr of chain) {
    await p.click('#mainMenuBtn'); await p.click('[data-mmode="accidents"]');
    await p.click('[data-mscenario="' + pr[1] + '"]');
    await p.click('[data-mconfirm-go]').catch(function () {});
    await p.waitForTimeout(900);
    await p.click('#tabbar [data-tab="instructor"]').catch(function () {}); await p.waitForTimeout(400);
    var got = await p.evaluate(function (id) { var d = RD.FREE_PLAY_STARTS[id].list, want = [], have;
      d.parts.forEach(function (x) { x.rows.forEach(function (r) { want.push(r[1]); }); });
      have = [].map.call(document.querySelectorAll('.sl-t tr b'), function (e) { return e.textContent; });
      return { ok: have.join('|') === want.join('|') && (document.querySelector('#instructorCard').textContent.indexOf(d.title) >= 0), first: have[0] }; }, pr[1]);
    ck('switch ' + pr[0] + ' -> ' + pr[1] + ': the list shows ' + pr[1] + '\'s own rows under its title', got.ok, got.first);
  }
  ck('switching: no page errors', !errs.length, errs[0]);
  await p.close();
  await b.close();
  console.log('worst room under Verdana: ' + JSON.stringify(worst));
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
