/* verify_start_slb.js — the two steam line break free-play starts in the page, at 1440x900 and 1366x768, under CI's
 * font metrics (Verdana override after load: TUNING_LOG 2026-12-14-develop-i, the rc20 overflow): Main Menu >
 * Scenarios starts each, the chart opens on its channels, the list keeps one type size in every
 * state of its button and every step is in sight in its turn, the player's step is underlined, the end line is drawn, the button counts down and starts the
 * break, the failure reads ACTIVE, every row lights equipment on the board, and Reset puts the button back. Modelled
 * on verify_start_sbloca.js; the plant side is run_start_slb.js's. SHOTDIR=<dir> saves screenshots.
 * INJECTIONS (each run and seen red 2026-12-14, lane/slbscen): INJECT=shrink and INJECT=no_scroll (test/card_tabs.js), red on the list's checks, 2026-12-29;
 * a dropped `act` reds the underline check; a bogus `hl` label reds the light-up check. Run: node test/verify_start_slb.js */
'use strict';
var TABS = require('./card_tabs');   // waits for the drawn picture; what a list and a lit control must be here is what 1.12.0-rc3 asked (the board players have)
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var SHOT = process.env.SHOTDIR, INJ = process.env.INJECT || '', pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

var STARTS = [
  { id: 'steam_break_outside', title: 'Steam break outside containment', line: /Steam break outside containment[\s\S]*you can stop this one/,
    lanes: 'sg_draw,steam_flow,steam_p,tavg', n: 10, act: '3,5,8', end: /^With the valve left open, the break empties the pressurizer by 2½ min\.$/, fid: 'fail-steam_line_break', at: 55, doneAt: '0,1,2', hover: 3 },
  { id: 'steam_break_inside', title: 'Steam break inside containment', line: /Steam break inside containment[\s\S]*until containment pressure falls/,
    lanes: 'ctmt_p,sg_level,steam_p,tavg', n: 10, act: '2', end: /^Only auxiliary feed cools the core here\. If you shut its valve at 10 min[\s\S]*within 2½ hours\.$/, fid: 'fail-steam_line_break_upstream', at: 140, doneAt: '0,1,2,3,4,5', early: { at: 40, doneAt: '0,1' }, hover: 0 }];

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
    /* no word of a chart name breaks ("Containmen / t Press", gauntlet, 1.12.0-rc5). INJECTION: INJECT=word_breaks, the names as they were -> red at 1366x768 */
    if (INJ === 'word_breaks') await p.evaluate(function () { document.querySelectorAll('.lane-value .lane-name').forEach(function (n) { n.style.fontSize = '10px'; n.style.overflowWrap = 'anywhere'; }); });
    var brk = await p.evaluate(function () { var bad = []; document.querySelectorAll('.lane-value .lane-name').forEach(function (n) { var x = n.firstChild, r = document.createRange(), re = /\S+/g, m; while (x && x.nodeType === 3 && (m = re.exec(x.data))) { r.setStart(x, m.index); r.setEnd(x, m.index + m[0].length); if (r.getClientRects().length > 1) bad.push(m[0]); } }); return bad.join(); });
    ck(T + 'no word of a chart name is broken', brk === '', brk);
    var room = function (f, state) { ck(T + 'the list keeps its one type size and the due step is in sight, ' + state, f.ok, f.note); }, fit = function (turns) { return TABS.whole(p, turns); };
    var text = function (q) { return p.evaluate(function (q) { var e = document.querySelector(q); return e && e.offsetParent !== null ? e.textContent.trim() : null; }, q); };
    room(await fit(), 'button up');
    ck(T + 'the button heads the list, under the title', /^Start the break$/.test(await text('.sl-start')) && (await p.textContent('#instructorCard')).indexOf(S.title) >= 0);
    ck(T + 'the sentence to read ahead stands under the button', /^The first minute is fast\./.test(await text('.sl-open') || ''), await text('.sl-open'));
    ck(T + 'every row of the list is drawn', await p.evaluate(function (a) {
      var n = 0; RD.FREE_PLAY_STARTS[a[0]].list.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n === a[1]; }, [S.id, S.n]));
    var und = await p.evaluate(function () {
      return [].map.call(document.querySelectorAll('.sl-t tr'), function (r) { return /underline/.test(getComputedStyle(r.querySelector('b')).textDecorationLine) ? r.getAttribute('data-sl-row') : ''; }).filter(Boolean).join(); });
    ck(T + 'the player\'s steps (the MSIV; outside, the letdown cue) are underlined, no event is', und === S.act, und);
    ck(T + 'the list ends on what the other choice leads to', S.end.test(await text('.sl-end') || ''), await text('.sl-end'));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, S.id + '_' + vp.width + '_ready.png') });
    if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.waitForTimeout(800);
    var fp = await p.evaluate(function () { return RD.PwrBoard.pipeFlowState('pmsgu7mar1c'); });
    ck(T + 'at power before the break: the line past the MSIV runs', fp === 'running', fp);
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start');
    ck(T + 'the sentence goes with the button\'s press', !(await text('.sl-open')));
    ck(T + 'the button counts down', /^Starting in [1-5] s$/.test(t1 || ''), t1);
    room(await fit(), 'counting down');
    await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
    await p.waitForTimeout(800);
    var cs = await text('#clock');
    ck(T + 'the clock counts T+ from the break, and the button goes', /^T\+00:00:0\d$/.test(cs || '') && !(await text('.sl-start')), cs);
    var ride = function (sec) { return p.evaluate(function (sec) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + sec) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, sec); };
    var doneRows = function () { return p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); }); };
    var flow = function () { return p.evaluate(function () { var b = RD.PwrBoard, sn = RD.__dev.service().assembleSnapshot();
      return { msiv: sn.instruments.msiv_open, up: b.pipeFlowState('pmsgu7y5cn4'), dn: b.pipeFlowState('pmsgu7mar1c') }; }); };
    if (S.early) { await ride(S.early.at); await TABS.settled(p); await p.waitForTimeout(800); var e0 = await doneRows();
      ck(T + 'at ' + S.early.at + ' s only the break and trip rows are checked (the MSIV still open)', e0 === S.early.doneAt, e0);
      /* MSIV OPEN, turbine tripped, dump shut: the inside break is upstream, so the line past the MSIV is a dead end and
       * stands still (critic 2026-12-15). INJECTION: msl back on sg_steam_flow -> red. */
      var f0 = await flow();
      ck(T + 'MSIV open after the trip: the dead-end line past it stands still, the SG outlet runs', f0.msiv === true && f0.dn === 'paused' && f0.up === 'running', JSON.stringify(f0)); }
    await p.evaluate(function (sec) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
      var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + sec) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, S.at);
    await TABS.settled(p); await p.waitForTimeout(800);
    room(await fit(true), 'with the break running, and every step in its turn');
    var on = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row]'), function (r) { return r.classList.contains('sl-done'); }).map(function (r) { return r.getAttribute('data-sl-row'); }).join(); });
    ck(T + 'at ' + S.at + ' s the opening rows are checked (inside: the MSIV row too, the valve shut itself near 100 s, spray at 2:08 and Containment past 35 psig at 2:11; #799 walls and the 0 psig start, was 110 s)', on === S.doneAt, on);
    /* THE CHECK MARK SITS ON THE ROW'S FIRST LINE (layman replay 2026-12-15, a6722180): "by 30 s" wraps to two lines, the ✓
     * fell to the second, beside "trips by itself.", and the replay read REACTOR POWER's row as unchecked at 45 s at 1x and
     * at 109 s at 600x (the row was checked at 0:24-0:26 in both). Asserted: every checked row's ✓ is anchored at the top
     * of its time cell. INJECTION: INJECT=tick_line drops the anchor (top: auto, the old rule) -> red. */
    if (INJ === 'tick_line') await p.addStyleTag({ content: '.sl-t tr.sl-done .sl-time::after { top: auto !important; }' });
    var mk = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('[data-sl-row].sl-done .sl-time'), function () { return true; }).map(function (c) {
      var a = getComputedStyle(c, '::after'); return a.content + '@' + a.top + (c.getBoundingClientRect().height > 20 ? ' 2 lines' : ''); }).join(', '); });
    ck(T + 'every checked row\'s ✓ sits on its first line, wrapped time or not', mk !== '' && mk.split(', ').every(function (x) { return /^"✓"@[0-3]px/.test(x); }) && / 2 lines/.test(mk), mk);
    var dead = await p.evaluate(function (id) { var out = [];
      RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (x) { x.rows.forEach(function (r) {
        if (!r[3] || !r[3].hl || !r[3].hl.length) out.push('NOTHING ' + r[1]); else out = out.concat(r[3].hl); }); });
      return out; }, S.id);
    dead = (await TABS.dark(p, dead)).join();
    ck(T + 'every row lights equipment that is on the board', dead === '', dead);
    /* DOWNSTREAM OF A SHUT MSIV NOTHING FLOWS (owner 2026-12-15, note 2): inside, the MSIV shut itself at 72 s and the
     * break, upstream, still blows down, so the SG outlet runs and the header past the valve stands still. Outside,
     * the MSIV is still open at 55 s and the header runs (55 s, was 45: #960's positioner lag holds the
     * post-trip dumps over 1 % to 0:49, so the tell row ticks at 0:49, not 0:40). INJECTION (seen red 2026-12-15, lane/boardfix): the wiring
     * with `msl` reading sg_steam_flow regardless of msiv_open (the old 'steam' gate) reds the inside check. */
    var fl = await p.evaluate(function () { var b = RD.PwrBoard, sn = RD.__dev.service().assembleSnapshot();
      return { msiv: sn.instruments.msiv_open, up: b.pipeFlowState('pmsgu7y5cn4'), dn: b.pipeFlowState('pmsgu7mar1c'), tcv: b.pipeFlowState('pmsgu156z57') }; });
    ck(T + (S.id === 'steam_break_inside' ? 'MSIV shut: the line past it stands still, the SG outlet still runs' : 'MSIV open: the line past it runs'),
      S.id === 'steam_break_inside' ? fl.msiv === false && fl.dn === 'paused' && fl.tcv === 'paused' && fl.up === 'running' : fl.msiv === true && fl.dn === 'running', JSON.stringify(fl));
    /* WHY THE MSIV SHUT (2026-12-16): inside, the plant's own steam line isolation shut it (high-high containment
     * pressure, near 100 s) and the board named no cause — the MSIV SHUT tile read the same as an operator's close and the
     * valve's hover line was empty (MEASURED before the fix). Now the alarm tile appends the cause as the REACTOR TRIP tile
     * appends its first-out, fitting its tile under Verdana, and hovering the valve says it. Outside, the operator's close
     * reads Manual. INJECTIONS, from source (each seen red 2026-12-16, lane/msli): the shell's msiv_close_cause forced null
     * -> all four red; the app.js tile append removed -> the tile checks red; the liveNoteFor MSIV branch removed -> the
     * hover checks red. */
    if (S.id !== 'steam_break_inside') { await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'close_msiv' }); }); await p.waitForTimeout(900); }
    var mc = await p.evaluate(function () { var t = document.querySelector('.alarm-tile[data-ack="msiv_closed"]'), sp = t && t.querySelector('span:last-child, .at-name') || t;
      return t ? { text: t.textContent.trim().replace(/^\d\d:\d\d:\d\d/, ''), over: sp.scrollWidth - sp.clientWidth } : null; });
    var want = S.id === 'steam_break_inside' ? ' — Automatic: Containment Pressure Hi-Hi' : ' — Manual';
    ck(T + 'the MSIV SHUT tile names why the valve shut (' + want.slice(3) + '), whole on its tile', !!mc && mc.text.slice(-want.length) === want && mc.over <= 0, JSON.stringify(mc));
    await p.hover('[data-item="imrpp99kx2y"]'); await p.waitForTimeout(400);
    var sc = await p.evaluate(function () { var e = document.querySelector('#scanner .scan-live'); return e ? e.textContent : ''; });
    ck(T + 'hovering the MSIV says who shut it', S.id === 'steam_break_inside' ? /^SHUT BY PROTECTION — steam line isolation on high-high containment pressure$/.test(sc) : sc === 'SHUT BY OPERATOR', sc);
    await p.hover('#mainMenuBtn');
    var lit = function () { return p.evaluate(function () { return document.querySelectorAll('#viewArea .ckl-glow').length; }); };
    /* the MSIV step lights the valve symbol itself (bd-tile imrpp99kx2y) while the row is pointed at: the shared hover design.
     * INJECTION: INJECT=msiv_hl points the row at 'Letdown — OPEN' -> red. */
    if (INJ === 'msiv_hl') await p.evaluate(function (a) { var n = 0; RD.FREE_PLAY_STARTS[a[0]].list.parts.forEach(function (x) { x.rows.forEach(function (r) { if (n++ === a[1]) r[3].hl = ['Letdown — OPEN']; }); }); }, [S.id, +S.act.split(',')[0]]);
    await p.hover('[data-sl-row="' + S.act.split(',')[0] + '"]');
    var mv = await p.evaluate(function () { var e = RD.Highlight.resolve('MSIV'), t = e && e.closest('[data-item]');
      return { glow: !!(e && e.classList.contains('ckl-glow')), item: t && t.getAttribute('data-item') }; });
    ck(T + 'pointing at the MSIV row lights the MSIV valve symbol on the board', mv.glow && mv.item === 'imrpp99kx2y', JSON.stringify(mv));
    /* THE CURRENT STEP (owner 2026-12-15, note 6): the first unchecked row is cyan with a gutter bar, and its `hl`
     * items glow with no pointer; pointing at another row replaces them; leaving the rows brings them back.
     * INJECTIONS (seen red 2026-12-15, lane/boardfix): INJECT=no_cur strips the sl-cur class each paint -> the
     * class and colour checks red. From source, both startCurGlow calls dropped (renderStartList's and startRowGlow's
     * mouse-out) -> the no-pointer and the restore checks red; either one alone still restores (paint or mouse-out). */
    await p.hover('#mainMenuBtn'); await p.waitForTimeout(300);
    if (INJ === 'no_cur') await p.evaluate(function () { setInterval(function () { document.querySelectorAll('.sl-cur').forEach(function (r) { r.classList.remove('sl-cur'); }); }, 20); });
    await p.waitForTimeout(200);
    var cur = await p.evaluate(function (id) {
      var flat = []; RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (x) { flat = flat.concat(x.rows); });
      var done = RD.__dev.service().assembleSnapshot().metadata.start_script.done, want = -1;
      for (var k = 0; k < flat.length; k++) if (done.indexOf(k) < 0) { want = k; break; }
      var tr = document.querySelector('.sl-cur'), n = tr ? +tr.getAttribute('data-sl-row') : -1;
      var lit = [].slice.call(document.querySelectorAll('#viewArea .ckl-glow'));
      var c = tr ? getComputedStyle(tr.querySelector('td b')).color : '', bar = tr ? getComputedStyle(tr.querySelector('.sl-time'), '::before').backgroundColor : '';
      return { want: want, n: n, color: c, bar: bar, ok: (function () { var r = flat[want] && flat[want][3], e = r && r.act ? RD.PwrBoard.controlCard(r.hl[0]) : null; return e ? lit.length === 1 && lit[0] === e : lit.length === 0; })(), act: !!(flat[want] && flat[want][3].act), lit: lit.length, late: !!(tr && tr.classList.contains('sl-late')) };
    }, S.id);
    ck(T + 'the current step is the first unchecked row, cyan (amber if overdue) with the cyan gutter bar', cur.n === cur.want && cur.want >= 0 && /rgb\(90, 240, 255\)/.test(cur.bar) &&
      (cur.late ? !/124, 241, 255/.test(cur.color) : /124, 241, 255/.test(cur.color)), JSON.stringify(cur));
    ck(T + 'with no pointer, only a step the player must act on lights anything: the card that holds its control (owner 2026-12-23)', cur.ok, JSON.stringify(cur));
    /* every guided scenario's action rows: the first label is the control, and what lights is the smallest card (INVENTORY holds ECCS,
     * CHARGING and LETDOWN cards, so it is never the answer). INJECTION: `isCard` in pwr_board.js controlCard back to bd-card alone -> red. */
    var acts = await p.evaluate(function () { var bad = [], n = 0, d = RD.PwrBoardDriver, press = d.pressableIds();
      Object.keys(RD.FREE_PLAY_STARTS).forEach(function (k) { var L = RD.FREE_PLAY_STARTS[k].list; if (!L || RD.FREE_PLAY_STARTS[k].plant_id !== 'pwr2') return; L.parts.forEach(function (x) { x.rows.forEach(function (r) { if (!r[3] || !r[3].act) return; n++;
        var l = r[3].hl[0], id = d.controlLabelItem(l), e = RD.PwrBoard.controlCard(l), t = e && e.closest('[data-item]'), q = t && t.getBoundingClientRect();
        if (!t || (press.indexOf(id) < 0 && !document.querySelector('[data-item="' + id + '"] .vlv-hit, [data-item="' + id + '"] [class*="hit"]')) ||
          [].some.call(document.querySelectorAll('.pwr-board-stage > .bd-cell'), function (c) { var b = c.getBoundingClientRect(); return c !== t && b.left >= q.left && b.right <= q.right && b.top >= q.top && b.bottom <= q.bottom; })) bad.push(k + ': ' + l); }); }); });
      return { n: n, bad: bad.join('; ') }; });
    ck(T + 'every action row of the five scenarios lights the smallest card holding a control the player can press', acts.n >= 16 && acts.bad === '', JSON.stringify(acts));
    var other = S.hover === cur.want ? (S.hover + 1) : S.hover;
    await p.hover('[data-sl-row="' + other + '"]'); var one = await lit();
    var oneOk = await p.evaluate(function (a) { var flat = []; RD.FREE_PLAY_STARTS[a[0]].list.parts.forEach(function (x) { flat = flat.concat(x.rows); });
      return flat[a[1]][3].hl.every(function (l) { var e = RD.Highlight.resolve(l); return e && e.classList.contains('ckl-glow'); }); }, [S.id, other]);
    await p.hover('#mainMenuBtn'); await p.waitForTimeout(150); var back = await lit();
    ck(T + 'pointing at another row lights its items instead; leaving brings the current step\'s back', oneOk && back === cur.lit, one + ',' + back + ' (current ' + cur.lit + ')');
    /* the keyboard does the same (2026-12-23). INJECTION: INJECT=no_focus takes the rows out of the Tab order -> red */
    if (INJ === 'no_focus') await p.evaluate(function () { document.querySelectorAll('[data-sl-row]').forEach(function (r) { r.removeAttribute('tabindex'); }); });
    await p.evaluate(function (n) { var r = document.querySelector('[data-sl-row="' + n + '"]'); r.focus(); }, other); await p.waitForTimeout(150);
    var kf = await p.evaluate(function (a) { var flat = []; RD.FREE_PLAY_STARTS[a[0]].list.parts.forEach(function (x) { flat = flat.concat(x.rows); });
      return { on: document.activeElement.getAttribute('data-sl-row') === String(a[1]), lit: flat[a[1]][3].hl.every(function (l) { var e = RD.Highlight.resolve(l); return e && e.classList.contains('ckl-glow'); }) }; }, [S.id, other]);
    await p.evaluate(function () { document.activeElement.blur(); }); await p.waitForTimeout(150); var kback = await lit();
    ck(T + 'keyboard focus on a row lights its items; leaving brings the current step\'s back', kf.on && kf.lit && kback === cur.lit, JSON.stringify(kf) + ',' + kback);
    /* THE HEATER CUE (critic 2026-12-23): the outside list says "if AUTO under Heaters lights, press it" (a row of its own since 2026-12-27, drawn only while it is the current step), and the press had nothing
     * lit. The app draws a snapshot with every other row done, the heaters shed or not. INJECTION: INJECT=no_act_if drops the row's cue -> red.
     * It does happen on the plant: MSIV shut at 2 / 2.5 / 3 / 4 min, seed 42, the last row stands with the heaters shed at 16.6 / 18.4 / 21.2 / 30.5 min (seed 7 agrees). */
    if (S.id === 'steam_break_outside') {
      if (INJ === 'no_act_if') await p.evaluate(function (id) { RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (x) { x.rows.forEach(function (r) { delete r[3].act_if; }); }); }, S.id);
      var ht = await p.evaluate(async function (n) { var s = RD.__dev.service(), was = s.running; s.stop(); var e = RD.PwrBoard.controlCard('Pressurizer Heater — Auto'), out = [];
        for (var shed of [false, true, false]) { var sn = s.assembleSnapshot(); sn.metadata.start_script.done = []; for (var k = 0; k < n - 2; k++) sn.metadata.start_script.done.push(k); sn.true_state.pzr_heaters_shed = shed; s._broadcast(sn);
          for (var w = 0; w < 250 && RD.PwrBoard.lastSnapshot() !== sn; w++) await new Promise(function (r) { setTimeout(r, 40); });
          await new Promise(function (r) { setTimeout(r, 400); }); var g = document.querySelectorAll('#viewArea .ckl-glow'); out.push(g.length === 0 ? 'none' : g.length === 1 && g[0] === e ? 'heater card' : g.length + ' lit');
          if (shed) { var l = document.getElementById('instrLog'), r = document.querySelector('[data-sl-row="' + (n - 2) + '"]'); out.push(!r.hidden && r.getBoundingClientRect().bottom <= l.getBoundingClientRect().bottom + 1 && r.getBoundingClientRect().top >= l.getBoundingClientRect().top - 1 ? 'row drawn, in sight' : 'row hidden ' + r.hidden + ' or out of sight'); } }
        if (was) s.start(); return out.join(', '); }, S.n);
      ck(T + 'the heater row lights the HEATER card only while the heaters are shed, and the row is in sight', ht === 'none, heater card, row drawn, in sight, none', ht); await p.waitForTimeout(400);
    }
    /* closing the list takes its glow with it (startListGone); INJECTION: without startListGone the count stays > 0 */
    await p.click('[data-sl-hide]'); await p.waitForTimeout(400); var gone = await lit();
    ck(T + 'closing the list clears the current step\'s glow', gone === 0, gone);
    await p.click('[data-sl-show]').catch(function () {}); await p.waitForTimeout(300);
    await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
    var act = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.fail-row.active'), function (r) { return r.id; }).sort().join(); });
    ck(T + 'the break reads active on the Inject Failure tab', act === S.fid, act);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, S.id + '_' + vp.width + '_running.png') });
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
  /* A START TAKES NOTHING OVER FROM THE PLANT BEFORE IT (played 2026-12-27): the small break opened at the last scenario's 10x, and "Dropped to real time — new alarm: Subcooling Lost" stood in
   * red over a fresh plant until a speed was pressed. The small break is run to that very drop, the clock set to 10x, then the steam break chosen. A second time through a saved plant put back.
   * INJECTIONS (each seen red 2026-12-27): INJECT=old_note takes the plant number off the note check; INJECT=old_speed drops the start's own 1x. */
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  if (INJ === 'old_note') await p.route('**/ui/app.js*', function (r) { r.fulfill({ contentType: 'text/javascript', body: require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8').replace(' || warpNote.epoch !== s.metadata.timeline_epoch) warpNote = null;', ') warpNote = null;') }); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
  if (INJ === 'old_speed') await p.evaluate(function () { var P = RD.SimulationService.prototype, f = P._beginStartScript; P._beginStartScript = function () { var v = this.timeAcceleration; f.call(this); this.timeAcceleration = v; }; });
  if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
  await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="small_break_loca"]'); await p.waitForSelector('.start-list'); await p.waitForTimeout(500);
  await p.click('[data-sl-start]');
  var dropTo = function () { return p.evaluate(function () { var s = RD.__dev.service(); s.stop(); var t = s.simTime + 120;
    while (s.simTime < t) { s.handleCommand({ action: 'set_speed', value: 10 }); while (s.simTime < t && s.timeAcceleration > 1) s.advanceCycles(1); var a = s.assembleSnapshot().alarms.some(function (x) { return x.id === 'subcooling_lost' && x.state !== 'clear'; }); if (a) break; } }); };
  var note = function () { return p.evaluate(function () { var e = document.getElementById('warpInfo'); return e && e.offsetParent !== null ? e.textContent.trim() : ''; }); };
  await dropTo(); await TABS.settled(p); await p.waitForTimeout(400);
  var n0 = await note(); ck('the small break drops the clock and says why under the speed buttons', /[Dd]ropped to real time|New alarm/.test(n0), n0);
  await p.evaluate(function () { var s = RD.__dev.service(); window.__save = s.saveState(); });
  await p.evaluate(function () { RD.__dev.service().loadState(window.__save); }); await p.waitForTimeout(500);
  var nl = await note(); ck('a saved plant put back: the message of the plant before it is gone', nl === '', nl);
  await p.evaluate(function () { RD.__dev.service().timeAcceleration = 10; });
  await p.click('#mainMenuBtn'); await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="small_break_loca"]'); await p.click('[data-mconfirm-go]').catch(function () {}); await p.waitForTimeout(900);
  if (await p.isVisible('[data-sl-start]')) await p.click('[data-sl-start]'); await dropTo(); await TABS.settled(p); await p.waitForTimeout(400);
  var n1 = await note(); await p.evaluate(function () { RD.__dev.service().timeAcceleration = 10; });
  await p.click('#mainMenuBtn'); await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="steam_break_outside"]'); await p.click('[data-mconfirm-go]').catch(function () {}); await p.waitForTimeout(900);
  var n2 = await note(), v2 = await p.evaluate(function () { return RD.__dev.service().timeAcceleration; });
  ck('the next scenario: no message of the last one under the speed buttons', n1 !== '' && n2 === '', 'before "' + n1 + '", after "' + n2 + '"');
  ck('the next scenario opens at 1x, whatever the last one ran at', v2 === 1, v2 + 'x');
  /* THE CLOSING LINE takes the end line's place when the last row checks, and it is in sight */
  await p.addStyleTag({ content: 'body, body * { font-family: Verdana, sans-serif !important; }' });
  await p.evaluate(function () { var s = RD.__dev.service(), n = document.querySelectorAll('[data-sl-row]').length; s.stop(); s.handleCommand({ action: 'begin_start_script' }); s.startScript.done = Array.from({ length: n }, function (_, i) { return i; }); s._broadcast(s.assembleSnapshot()); });
  await p.waitForTimeout(700);
  var last = await p.evaluate(function () { return document.querySelector('.sl-end').textContent; }), lf = await p.evaluate(function () { var e = document.querySelector('.sl-end').getBoundingClientRect(), g = document.getElementById('instrLog').getBoundingClientRect(); return { ok: e.top >= g.top - 1 && e.bottom <= g.bottom + 1, note: Math.round(e.bottom - g.bottom) + ' px past the edge' }; });
  ck('every row checked: the list closes with its own line, in sight', /^Done\. One valve stopped this break\./.test(last) && lf.ok, last + ' / ' + lf.note);
  await p.close();
  /* The other three lists under the same wide font, both sizes: one type size, nothing cut at the side. */
  for (var oid of ['three_mile_island', 'davis_besse', 'small_break_loca']) for (var ovp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    p = await b.newPage({ viewport: ovp });
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    await p.addStyleTag({ content: 'body, body * { font-family: Verdana, sans-serif !important; }' });
    if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
    await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="' + oid + '"]');
    await p.waitForSelector('.start-list'); await p.waitForTimeout(900);
    var of = await TABS.whole(p);
    ck(oid + ' ' + ovp.width + 'x' + ovp.height + ': under Verdana the list keeps its type size, nothing cut', of.ok, of.note);
    await p.close();
  }
  /* AN EXPIRED CONFIRM? OPERATES NOTHING (layman pass 2026-12-15: his second MSIV click, at ~8 s, landed on the turbine valve that
   * had been under the CONFIRM? tag). Since 2026-12-23 CONFIRM? is the caption of the valve's own CLOSE button, so nothing is under
   * it: click the MSIV once, let the 3 s window lapse, click the same place at 3.5 s. No command reaches the service, the MSIV is
   * still open, and the button asks again. INJECTION, by hand 2026-12-23: the 3 s timer never disarms -> red, the late click closes it. */
  p = await b.newPage({ viewport: { width: 1440, height: 900 } }); errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
  if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
  await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="steam_break_outside"]');
  await p.waitForSelector('.start-list'); await p.waitForTimeout(700);
  await TABS.press(p, 'bdVlvMsiv');
  var tag = await p.evaluate(function () { var e = document.querySelector('.bd-msiv-confirm button'), r = e && e.getBoundingClientRect();
    var s = RD.__dev.service(), h = s.handleCommand; window.__cmds = [];
    s.handleCommand = function (c) { window.__cmds.push(c && c.action); return h.apply(this, arguments); };
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  await p.waitForTimeout(3500);
  var under = tag && await p.evaluate(function (t) { var e = document.elementFromPoint(t.x, t.y), it = e && e.closest('[data-item]'); window.__lapsed = !document.querySelector('.bd-msiv-confirm'); return it ? it.getAttribute('data-item') : (e && e.tagName); }, tag);
  if (tag) await p.mouse.click(tag.x, tag.y);
  await p.waitForTimeout(400);
  var after = await p.evaluate(function () { return { lapsed: window.__lapsed, cmds: window.__cmds.join(','), msiv: RD.__dev.service().assembleSnapshot().instruments.msiv_open, tag: !!document.querySelector('.bd-msiv-confirm') }; });
  ck('MSIV: a click where CONFIRM? was, 0.5 s after it expired, closes nothing; it asks again', !!tag && under === 'bdVlvMsiv' && after.lapsed && after.cmds === '' && after.msiv === true && after.tag,
    'under the tag: ' + under + ', expired ' + after.lapsed + ', commands [' + after.cmds + '], MSIV open ' + after.msiv);
  /* A HELD KEY IS ONE PRESS (critic, 2026-12-23). The browser repeats the click of a focused button while Enter is held: 0.9 s on the MSIV button sent
   * 17 commands past its two-press guard, and SCRAM sent scram, then reset_rps. The number arrows keep repeating.
   * INJECTION, by hand 2026-12-23: pwr_board.js's keydown listener on the stage taken out -> the Enter check goes red. */
  await p.waitForTimeout(3200);
  var heldKey = async function (sel, key) {
    await TABS.reach(p, sel.slice(12, sel.indexOf('"]')));
    await p.evaluate(function (q) { window.__cmds.length = 0; document.querySelector(q).focus(); }, sel);
    for (var i = 0; i < 20; i++) { await p.keyboard.down(key); await p.waitForTimeout(25); }
    await p.keyboard.up(key); await p.waitForTimeout(80);
    return p.evaluate(function () { return window.__cmds.join(','); });
  };
  var bt = function (id) { return '[data-item="' + id + '"] button'; }, hk = {};
  for (var kn of ['Enter', 'Space']) {
    hk[kn] = [];
    for (var hid of ['bdVlvMsiv', 'imrqr8ecji6', 'bdRodMg', 'bdVlvAfw', 'imrprbi6ui1']) hk[kn].push(await heldKey(bt(hid), kn));
    await p.waitForTimeout(3200);   // the three arms lapse
  }
  var one = ',,,set_afw_block,set_charging_pump,set_cvcs_auto';   // the MSIV, SCRAM and ROD MG only ask; the two others act once
  ck('a held Enter, and a held Space, is one press: no MSIV, SCRAM or ROD MG command, one press of the others', hk.Enter.join() === one && hk.Space.join() === one, JSON.stringify(hk));
  var arrow = (await heldKey('[data-item="imrpq29jo7t"] .bd-num-steps button', 'Enter')).split(',').length;
  ck('...and a number arrow still repeats while Enter is held', arrow >= 10, arrow + ' commands');
  /* THE PLANT SHUTS THE VALVE BETWEEN THE TWO PRESSES (critic, 2026-12-23): the second press of CONFIRM? sent open_msiv. Armed, shut by a command that is not the
   * player's, pressed again at once and 0.6 s later: nothing opens, and the tag is gone. Seen red on 3062501f, 2026-12-23. */
  await p.waitForTimeout(3200); await TABS.reach(p, 'bdVlvMsiv');
  await p.evaluate(function () { window.__cmds.length = 0; document.querySelector('[data-item="bdVlvMsiv"] button').click(); });
  var race = await p.evaluate(async function () {
    var say = function () { var e = document.querySelector('[data-item="bdVlvMsiv"]'); return e.querySelector('button').textContent + (e.classList.contains('bd-msiv-confirm') ? '+tag' : ''); }, o = { armed: say() };
    /* the board is SHOWN the shut valve, the plant's clock stopped: waiting for the plant to shut it outlasted CONFIRM?'s 3 s on a slow machine (CI run 51475434116) */
    var v = RD.__dev.service(), was = v.running; v.stop(); var sn = Object.assign({}, v.assembleSnapshot()); sn.instruments = Object.assign({}, sn.instruments, { msiv_open: false }); sn.true_state = Object.assign({}, sn.true_state, { msiv_open: false }); v._broadcast(sn); window.__cmds.length = 0;   // a copy: the board keeps its own reading of an object it has drawn
    for (var i = 0; i < 60 && RD.PwrBoard.lastSnapshot().instruments.msiv_open; i++) { if (i % 10 === 9) v._broadcast(Object.assign({}, sn)); await new Promise(function (r) { setTimeout(r, 40); }); }   // again: a paint of the running plant may still have been due
    document.querySelector('[data-item="bdVlvMsiv"] button').click(); await new Promise(function (r) { setTimeout(r, 500); });
    o.after = say(); o.cmds = window.__cmds.join(','); o.open = RD.PwrBoard.lastSnapshot().instruments.msiv_open;
    v.handleCommand({ action: 'close_msiv' }); if (was) v.start();   // now the plant's own valve, for the OPEN press below
    for (i = 0; i < 500 && (v.assembleSnapshot().instruments.msiv_open || RD.PwrBoard.lastSnapshot().instruments.msiv_open); i++) await new Promise(function (r) { setTimeout(r, 40); });
    window.__cmds.length = 0; return o; });
  ck('MSIV: shut by the plant while CONFIRM? stands, the second press does not open it, and the button says OPEN', race.armed === 'CONFIRM?+tag' && race.cmds === '' && race.open === false && race.after === 'OPEN', JSON.stringify(race));
  await p.waitForTimeout(3200);
  await p.evaluate(function () { document.querySelector('[data-item="bdVlvMsiv"] button').click(); }); await p.waitForTimeout(600);
  var reop = await p.evaluate(function () { return window.__cmds.join(','); });
  /* and a Rewind past the press clears it: the board is drawn from a snapshot 5 s older (critic, 2026-12-23). Red without msivHere's sim_time test */
  var rew = await p.evaluate(async function () { var s = RD.__dev.service(), b = document.querySelector('[data-item="bdVlvMsiv"] button'), was = s.running; s.stop();
    var sn = s.assembleSnapshot(); sn.instruments.msiv_open = true; s._broadcast(sn); await new Promise(function (r) { setTimeout(r, 200); }); b.click(); var armed = b.textContent;
    var old = s.assembleSnapshot(); old.instruments.msiv_open = true; old.metadata.sim_time -= 5; s._broadcast(old); await new Promise(function (r) { setTimeout(r, 400); }); var after = b.textContent;
    if (was) s.start(); return armed + ' > ' + after; });
  ck('MSIV: a Rewind past the first press clears CONFIRM?', rew === 'CONFIRM? > CLOSE', rew);
  ck('...and 3 s later one press on OPEN asks the plant to open it', reop === 'open_msiv', reop);
  ck('MSIV guard: no page errors', !errs.length, errs[0]);
  await p.close();
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
