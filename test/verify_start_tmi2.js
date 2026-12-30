/* verify_start_tmi2.js — the Three Mile Island free-play start in the page (#934), at 1440x900 and
 * 1366x768: Main Menu > Scenarios starts it, under the menu's only NEW badge, the list keeps one type size in every state of its
 * button and the due step is in sight, the button counts down and starts the accident, the failures read ACTIVE, the free-play
 * debrief never replaces the list, the list closes and comes back, Reset puts the button back.
 * The plant side is run_start_tmi2.js's. SHOTDIR=<dir> saves screenshots.
 * Run: node test/verify_start_tmi2.js */
'use strict';
var TABS = require('./card_tabs');   // waits for the drawn picture; what a list and a lit control must be here is what 1.12.0-rc3 asked (the board players have)
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var SHOT = process.env.SHOTDIR, pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    var c0 = await b.newContext({ viewport: vp }), p = await c0.newPage(); if (+process.env.RD_SLOW) await (await c0.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.RD_SLOW });   // RD_SLOW=8: as on GitHub's machines
    var T = vp.width + 'x' + vp.height + ': ', errs = [];
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
    var menu = await p.evaluate(function () {
      var m = document.getElementById('mpModes'), b = [].filter.call(document.querySelectorAll('body *'), function (e) {
        return e.children.length === 0 && /^new$/i.test(e.textContent.trim()) && e.getClientRects().length; });
      return { names: [].map.call(m.querySelectorAll('.mp-cat-t'), function (e) { return e.firstChild.textContent; }).join(),
               ch: RD.Flags.channel ? RD.Flags.channel() : '?',
               badges: b.map(function (e) { var r = e.closest('[data-mmode]'); return (r ? r.getAttribute('data-mmode') : '?') + ' ' + getComputedStyle(e).backgroundColor; }).join() }; });
    /* Lessons went to preview on 2026-12-23 and off on 2026-12-25, so the public menu lists it only once `openers` is public again */
    var lsn = await p.evaluate(function () { return RD.Flags.entry('openers').stage === 'public'; });
    ck(T + 'the public menu lists Free Play, Scenarios, Walkthroughs, and Lessons only when public', menu.names === 'Free Play,Scenarios,Walkthroughs' + (lsn ? ',Lessons' : '') && menu.ch === 'public', JSON.stringify(menu));
    ck(T + 'one NEW badge on the page, green, on Scenarios', menu.badges === 'accidents rgb(47, 107, 74)', menu.badges);
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'menu_' + vp.width + '.png') });
    await p.click('[data-mmode="free"]');
    ck(T + 'Free Play no longer lists it', (await p.$$('[data-minit]')).length === 4 && !/Three Mile/.test(await p.textContent('#mpContent')));
    await p.click('[data-mmode="accidents"]');
    // Two starts since Davis-Besse (2026-12-13), three since the small-break LOCA, five since the two steam breaks (2026-12-14): Three Mile Island first.
    ck(T + 'Scenarios offers Three Mile Island first, then Davis-Besse, the small-break LOCA and the two steam breaks', (await p.$$('#mpContent .btn')).length === 5 && /Three Mile Island[\s\S]*Davis-Besse[\s\S]*Small-break LOCA[\s\S]*Steam break outside containment[\s\S]*Steam break inside containment/.test(await p.textContent('#mpContent')));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'menu_' + vp.width + '_scenarios.png') });
    await p.click('[data-mscenario="three_mile_island"]');
    await p.waitForSelector('.start-list');
    var lanes = function () { return p.evaluate(function () { return [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (e) { return e.getAttribute('data-ser'); }).join(); }); };
    await p.waitForTimeout(700);
    var ln = await lanes();
    ck(T + 'the chart starts on pressure, subcooling, pressurizer level and inventory, all traced', ln === 'pressure,subcool,pzr_level,inventory', ln);
    // Everything on the list inside the pane that could scroll it: nothing clipped, nothing to scroll.
    var fit = function () { return TABS.whole(p); };
    var text = function (q) { return p.evaluate(function (q) { var e = document.querySelector(q); return e && e.offsetParent !== null ? e.textContent.trim() : null; }, q); };
    var f = await fit();
    ck(T + 'the list is in its one type size, button up', f.ok, f.note);
    ck(T + 'the button heads the list', /^Start the accident$/.test(await text('.sl-start')) &&
       await p.evaluate(function () { return document.querySelector('.sl-start').getBoundingClientRect().bottom <= document.querySelector('.sl-h').getBoundingClientRect().top; }));
    ck(T + 'every row of the list is drawn', await p.evaluate(function () {
      var L = RD.FREE_PLAY_STARTS.three_mile_island.list, n = 0; L.parts.forEach(function (x) { n += x.rows.length; });
      return document.querySelectorAll('.sl-t tr').length === n && n >= 10; }));
    ck(T + 'the fourteen steps the player takes are underlined, no event is; the list ends on the deadline', await p.evaluate(function () {
      var u = [].map.call(document.querySelectorAll('.sl-t tr'), function (r) { return /underline/.test(getComputedStyle(r.querySelector('b')).textDecorationLine) ? r.getAttribute('data-sl-row') : ''; }).filter(Boolean).join();
      return u === '4,5,7,10,11,12,13,14,15,16,17,18,19,20' && /^Stopping injection damaged the fuel\. To save it, [\s\S]* Then do the last steps, from AUTO under HEATER on\.$/.test(document.querySelector('.sl-end').textContent) && !document.querySelector('.sl-intro'); }));
    // THE AFW VALVE'S TAG (owner, 2026-12-11): over the valve, so it takes the click, quoting the 1979 record.
    // INJECTION: drop the startTag branch in applyUiPolicy -> this and the lift below go red.
    var tagAt = function () { return p.evaluate(function () {
      var t = document.querySelector('[data-item="imrpp2g2m8k"] .bd-tag-lift'), v = document.querySelector('[data-item="imrpp2g2m8k"] .vlv-hit');
      if (!t || t.style.display === 'none') return 'none';
      var r = v.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return (h === t ? 'covers' : 'beside') + (/flips up a tag/.test(t.title) ? ' quoted' : ''); }); };
    var tg = await tagAt();
    ck(T + 'a tag hangs over the AFW valve, covering it, with the 1979 words on hover', tg === 'covers quoted', tg);
    var clk = function () { return text('#clock'); };
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'tmi_' + vp.width + '_ready.png') });

    // PAUSED PRESS: the countdown says it waits for the clock, and waits.
    if (!await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
    await p.waitForTimeout(200);
    await p.click('[data-sl-start]'); await p.waitForTimeout(300);
    var t1 = await text('.sl-start'); await p.waitForTimeout(700); var t2 = await text('.sl-start');
    ck(T + 'pressed on a stopped clock it says to press Play, and holds', /press Play/.test(t1 || '') && t1 === t2, t1 + ' / ' + t2);
    ck(T + 'a pressed button cannot be pressed again', await p.evaluate(function () { return document.querySelector('.sl-start').disabled; }));
    f = await fit(); ck(T + 'the type keeps its size while it counts down', f.ok, f.note);
    await p.click('#playBtn');
    await p.waitForTimeout(1500); var cd = await clk();
    await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
    await p.waitForTimeout(500); var cs = await clk();
    ck(T + 'the clock counts down T-, then T+ from the start of the accident, and the button goes', /^T-00:00:0[1-5]$/.test(cd || '') && /^T\+00:00:0\d$/.test(cs || '') && !(await text('.sl-start')), cd + ' / ' + cs);
    await p.waitForTimeout(6000);
    f = await TABS.whole(p, true); ck(T + 'with the accident running the type keeps its size, and every step is in sight in its turn', f.ok, f.note);
    ck(T + 'the debrief does not replace the list, and raises no toast', await p.evaluate(function () {
      var t = document.getElementById('coachToast');
      return !!document.querySelector('.start-list') && !document.querySelector('.coach') && !(t && t.classList.contains('show')); }));
    if (SHOT) await p.screenshot({ path: path.join(SHOT, 'tmi_' + vp.width + '_running.png') });
    // THE ROWS CHECK OFF, in a light green that reads, and pointing at one lights its equipment (owner, 2026-12-11)
    var rows = await p.evaluate(function () { return [].map.call(document.querySelectorAll('[data-sl-row]'), function (r) {
      var c = /(\d+), (\d+), (\d+)/.exec(getComputedStyle(r.cells[1]).color); return { on: r.classList.contains('sl-done'), rgb: c.slice(1).map(Number) }; }); });
    ck(T + 'the first row is checked off in light green, the last is not', rows[0].on && !rows[rows.length - 1].on &&
       rows[0].rgb[1] >= 220 && rows[0].rgb[1] > rows[0].rgb[0] + 40 && rows[0].rgb[0] >= 150, JSON.stringify(rows[0]));
    var dead = await p.evaluate(function () { var out = [];
      RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (x) { x.rows.forEach(function (r) {
        if (!r[3] || !r[3].hl || !r[3].hl.length) out.push('NOTHING ' + r[1]); else out = out.concat(r[3].hl); }); });
      return out; });
    ck(T + 'the row that waits for the hydrogen alarm points at that alarm, the pump and the block valve (owner 2026-12-29: "What pump? No alarms or pumps were highlighted")', ['PORV Block Valve', 'Containment Hydrogen Alarm', 'Reactor Coolant Pumps (RCP)'].every(function (l) { return dead.indexOf(l) >= 0; }), dead.join());
    /* the alarm's tile stands only while it sounds: here a tile of that name is put in the alarm list. INJECTION: the label out of ui/highlight_bus.js -> red */
    var h2 = await p.evaluate(function () { var t = document.createElement('div'); t.className = 'alarm-tile'; t.setAttribute('data-ack', 'ctmt_h2_hi'); document.getElementById('alarmStack').appendChild(t); var ok = RD.Highlight.resolve('Containment Hydrogen Alarm') === t; t.remove(); return ok && !!RD.PWR_PROTECTION.alarms.filter(function (a) { return a.id === 'ctmt_h2_hi' && a.label_learning === 'Containment Hydrogen Above Flammability Limit'; }).length; });
    ck(T + 'and the alarm it names is the plant\'s, under that name', h2);
    dead = (await TABS.dark(p, dead.filter(function (l) { return l !== 'Containment Hydrogen Alarm'; }))).join();
    ck(T + 'every row lights equipment that is on the board', dead === '', dead);
    var lit = function () { return p.evaluate(function () { return document.querySelectorAll('#viewArea .ckl-glow').length; }); };
    /* the current step here is an event, so nothing is lit without a pointer (owner 2026-12-23; was the 2026-12-15 standing glow) */
    await p.hover('#mainMenuBtn'); await p.waitForTimeout(200); var base = await lit();
    await p.hover('[data-sl-row="1"]'); var on = await lit();
    await p.hover('[data-sl-row="10"]'); var swap = await lit();   // the block valve row (9 until list rev 3, #956)
    await p.hover('#mainMenuBtn'); var off = await lit();
    ck(T + 'pointing at a row lights its equipment, the next row takes over, leaving clears it: an event row lights nothing by itself (owner 2026-12-23)', on === 3 && swap === 1 && base === 0 && off === 0, [on, swap, off, base].join());
    /* THE VERDICT (layman pass 2026-12-15: "The ending gives no verdict"): with the RCP ON row checked, the end line becomes the
     * result (RD.startVerdict; the fuel is intact this early, so the saved case), and the list still fits. Drawn from one hand-made
     * snapshot on a paused clock (the service re-grades `done` on every snapshot), then a real one. INJECTION: drop the verdict lines in app.js renderStartList -> red. */
    await p.evaluate(function () { var s = RD.__dev.service(); window.__vw = s.running; s.stop(); var sn = s.assembleSnapshot(); sn.metadata.start_script.done = sn.metadata.start_script.done.concat([19]); s._broadcast(window.__sn = sn); });
    await TABS.drew(p); await p.waitForTimeout(400);
    var vtxt = await text('.sl-end'), vf = await p.evaluate(function () { var e = document.querySelector('.sl-end').getBoundingClientRect(), g = document.getElementById('instrLog').getBoundingClientRect(); return { ok: e.top >= g.top - 1 && e.bottom <= g.bottom + 1, note: Math.round(e.bottom - g.bottom) + ' px past the edge' }; });
    ck(T + 'with the last step checked the end line gives the verdict, and it is in sight', /^Result: the plant is stable and the fuel was never damaged\./.test(vtxt || '') && vf.ok, vtxt + ' / ' + vf.note);
    await p.evaluate(function () { var s = RD.__dev.service(); s._broadcast(s.assembleSnapshot()); if (window.__vw) s.start(); });
    await p.waitForTimeout(300);
    ck(T + 'and un-checked, the end line is the lesson again', /^Stopping injection damaged the fuel\./.test(await text('.sl-end') || ''), await text('.sl-end'));
    // A WIDE SYSTEM FONT (CI's, some players'): the list gets longer, never smaller. Arial widened by letter-spacing, because Verdana is not on every machine.
    var wide = await p.addStyleTag({ content: '.start-list, .start-list * { font-family: Arial, "Liberation Sans", sans-serif; letter-spacing: 0.08em; }' });
    await p.waitForTimeout(600);
    f = await fit();
    ck(T + 'a wide system font keeps the type size too', f.ok, f.note);
    await wide.evaluate(function (e) { e.remove(); });
    // SCRAMMED FITS ITS BUTTON (owner's playtest 2026-12-15: "the new smaller scram button has the text spill over it when
    // scrammed"). MEASURED before the fit, at 1440: SCRAMMED overhung both edges by 0.9 px on the default fonts and 13.1 px
    // on Verdana (CI's override). INJECTION: drop the fitScram call in paintScram -> both checks red.
    var scramFit = function () { return p.evaluate(function () { var bad = [];
      [].forEach.call(document.querySelectorAll('button.bd-scram'), function (btn) { var r = btn.getBoundingClientRect();
        [].forEach.call(btn.querySelectorAll('span'), function (e) { var q = e.getBoundingClientRect();
          if (q.left < r.left + 2 || q.right > r.right - 2) bad.push('"' + e.textContent + '" ' + (q.left - r.left).toFixed(1) + '/' + (r.right - q.right).toFixed(1)); }); });
      return bad.join('; ') || 'ok ' + document.querySelector('button.bd-scram span').textContent; }); };
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'scram' }); }); await p.waitForTimeout(1200);
    var sf1 = await scramFit();
    var vd = await p.addStyleTag({ content: 'body, body * { font-family: Verdana, sans-serif !important; }' });
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'trip_rod_mg' }); }); await p.waitForTimeout(1200);
    var sf2 = await scramFit();
    await vd.evaluate(function (e) { e.remove(); });
    ck(T + 'scrammed, SCRAM and ROD MG captions sit inside their buttons', sf1 === 'ok SCRAMMED', sf1);
    ck(T + 'and on a wide font (Verdana) as well', sf2 === 'ok SCRAMMED', sf2);
    // THE RATE BADGE DOES NOT STROBE (owner's playtest 2026-12-15, "actual time acceleration indicator" flashing; MEASURED
    // headless at 6x CPU throttle, 60x: 23 red/amber flips in 12 s). The page-strain verdict here flips every call; the
    // badge must hold. INJECTION: drop the 3 s hold in syncPacingUI -> red.
    var flips = await p.evaluate(function () { return new Promise(function (res) {
      var real = RD.Perf.summary, now = Date.now, base = now(), one = false, n = 0, ch = 0, t0 = performance.now(), el = document.getElementById('ffRate'), last = null;
      /* THE CLOCK OF THE HOLD GOES 0.1 s PER VERDICT, so six verdicts are 0.6 s of its 3 s and the badge may not change once, on any machine. A verdict comes with a redraw, and GitHub's machines gave 3 in 30 s of the wall
       * (run 52674669011; RD_SLOW=8 gives the same here). It ends on a calm verdict, so nothing is left counting for the next check. INJECTION, by hand: `>= 3000` in syncPacingUI made `>= 0` -> red. */
      Date.now = function () { if (one) { one = false; return base + n * 100; } return now(); };   // only the reading that follows a verdict: the redraw is paced by this clock too
      RD.Perf.summary = function () { var x = real.apply(RD.Perf, arguments); n++; one = true; x.interval_ms = { p95: n % 2 ? 1000 : 10 }; x.nominal_ms = 100; x.fps = 60; return x; };
      RD.__dev.service().handleCommand({ action: 'set_speed', value: 10 });
      var mo = new MutationObserver(function () { var b = el.classList.contains('bad'); if (last !== null && b !== last) ch++; last = b; });
      mo.observe(el, { attributes: true, attributeFilter: ['class'] });
      /* the list puts the speed back to 1x at its events, and at 1x there is no verdict: the speed is set again, and the test sends the broadcasts */
      var look = setInterval(function () { var v = RD.__dev.service(), s; if ((n < 6 || n % 2) && performance.now() - t0 < 150000) { s = v._assembleWithInstructor(); if (s.metadata.time_acceleration > 1) v._broadcast(s); else v.handleCommand({ action: 'set_speed', value: 10 }); return; }
        clearInterval(look); mo.disconnect(); RD.Perf.summary = real; Date.now = now; RD.__dev.service().handleCommand({ action: 'set_speed', value: 1 }); res({ ch: ch, n: n, ms: Math.round(performance.now() - t0) }); }, 50); }); });
    ck(T + 'a page-strain verdict that flips every broadcast does not flip the rate badge', flips.ch === 0 && flips.n >= 6, flips.ch + ' flips over ' + flips.n + ' verdicts, ' + flips.ms + ' ms');
    // AND A STRAIN THAT STANDS STILL SHOWS (critic round 1: the window above is shorter than the hold, so a badge that never
    // goes red would pass it). Strain held true: red after 2.5-4.2 s; released: out of red after 2.5-4.2 s (the floor pins
    // the 3 s hold; the ceiling leaves room for a CI runner's ~450 ms between verdicts; MEASURED locally 3.10-3.20 s).
    // INJECTIONS: `straining = false` after the hold -> the first red; the hold latching true for ever -> the second red;
    // a 0 s hold -> both red on the floor.
    var held = await p.evaluate(function () { return new Promise(function (res) {
      var real = RD.Perf.summary, on = true, el = document.getElementById('ffRate'), t0 = performance.now(), tRed = null, tOut = null;
      RD.Perf.summary = function () { var x = real.apply(RD.Perf, arguments); x.interval_ms = { p95: on ? 1000 : 10 }; x.nominal_ms = 100; x.fps = 60; return x; };
      RD.__dev.service().handleCommand({ action: 'set_speed', value: 2 });   // 2x: the plant clock stays under the save check's T+00:00:59 below
      var tAll = performance.now();
      var iv = setInterval(function () { var t = performance.now() - t0, bad = el.classList.contains('bad'), v = RD.__dev.service();
        /* back at 1x by an event of the list there is no verdict: the speed is set again and the measurement starts anew (60 s at most) */
        if (v._assembleWithInstructor().metadata.time_acceleration <= 1 && performance.now() - tAll < 60000) { v.handleCommand({ action: 'set_speed', value: 2 }); on = true; tRed = tOut = null; t0 = performance.now(); return; }
        if (on && bad && tRed === null) { tRed = t; on = false; t0 = performance.now(); }
        else if (!on && !bad && tOut === null) tOut = t;
        if ((on && t > 6000) || (!on && (tOut !== null || t > 6000))) { clearInterval(iv); RD.Perf.summary = real;
          RD.__dev.service().handleCommand({ action: 'set_speed', value: 1 }); res({ red: tRed, out: tOut }); } }, 50); }); });
    ck(T + 'a strain verdict held true turns the rate badge red after the hold (2.5-4.2 s)', held.red !== null && held.red >= 2500 && held.red <= 4200, JSON.stringify(held));
    ck(T + 'and released, the badge leaves red after the hold (2.5-4.2 s)', held.out !== null && held.out >= 2500 && held.out <= 4200, JSON.stringify(held));
    await p.click('[data-sl-hide]'); await p.waitForTimeout(400);
    ck(T + 'the list closes to the idle tab with a button to bring it back', !(await text('.start-list')) && !!(await text('[data-sl-show]')));
    await p.click('[data-sl-show]'); await p.waitForTimeout(300);
    f = await fit(); ck(T + 'and comes back whole', f.ok, f.note);
    await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
    var act = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.fail-row.active'), function (r) { return r.id; }).sort().join(); });
    ck(T + 'the failures read active on the Inject Failure tab', act === 'fail-loss_of_feedwater,fail-porv_indicator_stuck_closed,fail-stuck_porv_open', act);
    var clk0 = await clk(), secs = function (x) { return String(x || '').replace(/^T\+/, '').split(':').reduce(function (a, q) { return a * 60 + +q; }, 0); };   // a slow machine saves later than one minute: the clock is compared with the one at the save
    var save = await p.evaluate(function () { window.dispatchEvent(new Event('pagehide'));
      return JSON.stringify((JSON.parse(localStorage.getItem('rd_autosave') || '{}')).snapshot || null); });
    var deep = await TABS.late(p);
    // RESET from the menu
    await p.click('#mainMenuBtn'); await p.click('[data-mreset="arm"]').catch(function () {});
    await p.click('[data-mconfirm-go], [data-mreset="go"]').catch(function () {});
    var back = await TABS.button(p); ck(T + 'a reset from the last step opens the list at its top, the button in sight', back.ok && deep > 0, 'scrolled ' + deep + ' px before; ' + back.note);
    await p.setViewportSize(vp);
    await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(400);
    ck(T + 'Reset puts the button back, and the tag', /^Start the accident$/.test(await text('.sl-start') || '') && await tagAt() === 'covers quoted', await text('.sl-top'));
    // another start: no list
    await p.click('#mainMenuBtn'); await p.click('[data-mmode="free"]').catch(function () {});
    await p.click('[data-minit="hot_full_power"]'); await p.click('[data-mfree]'); await p.waitForTimeout(200);
    if (await p.isVisible('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]');
    await p.waitForTimeout(500);
    ck(T + 'another starting condition shows no list and no tag', !(await text('.start-list')) && !(await text('[data-sl-show]')) && await tagAt() === 'none');
    // a save of the running accident, loaded on that other plant: the list is back, and Reset is this start
    await p.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(save) }).catch(function (e) { errs.push('load: ' + e.message); });
    await p.waitForTimeout(800);
    ck(T + 'a loaded save brings the list and its clock back', !!(await text('.start-list')) && !(await text('.sl-start')) && /^T\+00:0\d:\d\d$/.test(await clk() || '') && secs(await clk()) >= secs(clk0) && secs(await clk()) < secs(clk0) + 60, [clk0, await clk()].join(' then '));
    await p.click('#mainMenuBtn');
    ck(T + 'and Reset names this start', /Three Mile Island/.test(await text('#mpSession .m-note') || ''), await text('#mpSession .m-note'));
    // the start asks before it replaces a plant that has run, then starts fresh
    await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario]'); await p.waitForTimeout(200);
    var asked = await p.isVisible('[data-mconfirm-go]') && await p.isVisible('#missionOverlay');
    if (asked) await p.click('[data-mconfirm-go]');
    await p.waitForTimeout(500);
    ck(T + 'the Scenarios start asks before replacing a running plant, then starts over', asked && /^Start the accident$/.test(await text('.sl-start') || ''), asked + ' ' + await text('.sl-top'));
    // THE RECOVERY, by clicking what the list names, at 1 h 16 min: paused at 1440, running at 1366.
    // MOVED 2026-12-18 (#956) from 1 h 25 min: with the AFW shut until the clicks the core uncovers at 79.3 min, and since the
    // vessel manometer's flow is no longer read as froth the injected water must fill the core before it is covered. MEASURED
    // seeds 42 / 7 (engine, same route): clicks at 76 / 78 / 80 / 82 min save it (peak 874 / 1,151 / 1,428 / 1,689 degF,
    // covered 98.2 / 102.0 / 104.9 / 107.5 min); at 85 min it is damaged at 94.1 min (peak 3,141-3,256 degF). Pre-#956: 85 saved.
    // MOVED 2026-12-21 to 1 h 16 min: #947 (the core uncovers at dryout with the pumps still running: 14-16 % uncovered at 73 min)
    // and #860 (density-following pump heat) brought the uncovery forward. MEASURED seeds 42 / 7 (engine, same route, clicks at
    // the minute + 5 s): 74 / 75 / 76 / 77 min save it (peak 1,452-1,457 / 1,655-1,661 / 1,841-1,844 / 2,092-2,096 degF); 78 min is
    // damaged at 91 min (peak 3,044-3,104 degF). Merge by merge at 78 min, seed 42: base peak 1,157 degF; +#877 1,661; +#947 1,757
    // (54 % uncovered at the clicks); +#860 damaged.
    // (Paused, the PAUSED button once lay on the AFW valve and took the click.)
    var paused = vp.width === 1440;
    var ride = function (min) { return p.evaluate(function (min) {
      var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60;
      while (s.simTime < min * 60 + 5) s.advanceCycles(1);
      s.timeAcceleration = 1; s.start();
      var q = s.assembleSnapshot(), t = q.true_state;
      return { blk: t.block_valve_open, afwShut: t.afw_blocked, afw: t.afw_flow_normalized, eccs: t.hpi_flow_normalized,
               dry: t.core_uncovered_frac, clad: t.clad_temp_c, hurt: t.fuel_damaged, psi: t.pressure_mpa * 145.038 }; }, min); };
    var board = async function (id) {
      await TABS.reach(p, id);
      var at = await p.evaluate(function (id) { var r = document.querySelector('[data-item="' + id + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
      await p.mouse.click(at.x, at.y); await p.waitForTimeout(300); };
    var setPaused = async function (want) { if (want === await p.evaluate(function () { return RD.__dev.service().running; })) await p.click('#playBtn'); await p.waitForTimeout(200); };
    await p.click('[data-sl-start]');
    await ride(8); await TABS.settled(p); await p.waitForTimeout(400); await board('imrldz0wqds');   // ECCS STOP (8 min since #140)
    await ride(73); await TABS.settled(p); await p.waitForTimeout(400); await board('imrsjy59pnu');   // RCP FLOW OFF
    await ride(76); await TABS.settled(p); await p.waitForTimeout(400); await setPaused(paused);
    if (paused) {
      var coveredBy = function () { return p.evaluate(function () {
        var v = document.getElementById('pausedVeil'), bad = [];
        if (!v || !v.classList.contains('on')) return 'no PAUSED veil';
        document.querySelectorAll('#viewArea .bd-btn, #viewArea .vlv-hit').forEach(function (e) {
          var r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (h && h.closest('#pausedVeil')) bad.push((e.closest('[data-item]') || e).getAttribute('data-item')); });
        return bad.join(); }); };
      var covered = await coveredBy();
      ck(T + 'the PAUSED button covers no control on the board', covered === '', covered);
      await p.click('#demoBtn'); await p.waitForTimeout(500); var wide = await coveredBy();
      await p.click('#demoBtn'); await p.waitForTimeout(500); var back = await coveredBy();
      ck(T + 'nor with the side panel hidden, nor brought back', wide === '' && back === '', wide + ' / ' + back);
      if (SHOT) await p.screenshot({ path: path.join(SHOT, 'tmi_paused.png') });
    }
    await board('bdVlvBlock'); await board('imrpp2g2m8k');
    var tg2 = await tagAt(), shut = await p.evaluate(function () { return RD.__dev.service().assembleSnapshot().true_state.afw_blocked; });
    ck(T + 'the first click on the AFW valve lifts the tag and leaves the valve shut', tg2 === 'none' && shut === true, tg2 + ' ' + shut);
    await board('bdVlvAfw'); await board('imrldymb837');
    var still = !await p.evaluate(function () { return RD.__dev.service().running; });
    ck(T + 'the three recovery clicks leave the clock as it was', still === paused);
    await setPaused(false); await p.waitForTimeout(800);
    // AFW: the motor pump alone at first (0.333 of the train). Since #877 the turbine-driven pump needs steam, and 76 min with no feed
    // leaves the generator dry at atmospheric (14 psia, 0 % mass MEASURED); it picks up as the generator refills (1.0 by 30 min).
    var r1 = await ride(77);
    ck(T + 'each recovery click lands: PORV block valve shut, AFW valve open and flowing', r1.blk === false && r1.afwShut === false && r1.afw > 0.3, JSON.stringify(r1));
    await p.waitForTimeout(400);
    var lit = await p.evaluate(function () {
      var b = function (id) { return document.querySelector('[data-item="' + id + '"] .bd-btn'); };
      return { mode: document.querySelector('[data-item="ims3w61jjbi"]').textContent, psi: parseFloat(document.querySelector('[data-item="ims3w1lj7n6"]').textContent.replace(/,/g, '')), start: b('imrldymb837').className, stop: b('imrldz0wqds').className }; });
    ck(T + 'and the ECCS card shows START took, though pressure is too high for flow yet', r1.eccs === 0 && /ARMED/.test(lit.mode) && lit.psi > 1350 && lit.start !== lit.stop && lit.start.length > lit.stop.length, JSON.stringify(lit));
    var r2 = await ride(106);
    ck(T + 'the core is covered and cooling 30 minutes after the clicks, undamaged', r2.dry < 0.05 && r2.eccs > 0 && r2.clad < 400 && !r2.hurt, JSON.stringify(r2));
    await p.waitForTimeout(600);
    var tips = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#soeRibbon .soe-mark'), function (e) { return e.getAttribute('aria-label'); }).join(' | '); });
    await p.click('#graphWindow [data-win]:last-child').catch(function () {}); await p.waitForTimeout(600);
    tips += await p.evaluate(function () { return [].map.call(document.querySelectorAll('#soeRibbon .soe-mark'), function (e) { return e.getAttribute('aria-label'); }).join(' | '); });
    var rcp = await p.evaluate(function () { return RD.Events.all().filter(function (e) { return /^rcp_/.test(e.type); }).map(function (e) { return e.type + ' ' + Math.round(e.t); }).join(); });
    ck(T + 'the record has the pumps stopped once, when they were, and never started', /^rcp_stop 4(38|39|40)\d$/.test(rcp), rcp);
    ck(T + "the chart's event tips name alarms in words, never an internal id", /Alarm: /.test(tips) && !/_/.test(tips), tips.slice(0, 300));
    ck(T + 'no page errors', !errs.length, errs[0]);
    await p.close();
  }
  /* THE CORE SAVED (#972, 2026-12-23): AFW at 8 min, block valve and ECCS START at 1 h 40 min. "The core uncovers" / "The fuel is damaged" never
   * check, and stood as the current row, so no later step lit its card; the crew's four steps are for a damaged core (`only`). Each step of
   * the player's lights its own card in turn, and STOP only once both tiles read what the row says (`cue`).
   * INJECT=stuck: the old "first unchecked row" -> red. INJECT=early: `cue` ignored -> red. INJECT=crew: `only` ignored -> red. */
  var INJ = process.env.INJECT, sp = await b.newPage({ viewport: { width: 1366, height: 768 } });
  if (INJ) await sp.route('**/ui/app.js*', async function (r) { var t = require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8'), n = t.length;
    t = INJ === 'stuck' ? t.replace('&& !pastE(k)) { curN', ') { curN') : INJ === 'early' ? t.replace('r[3].cue && ![]', 'false && ![]') : t.replace('if (o && o.only &&', 'if (false && o.only &&');
    if (t.length === n) throw new Error('injection anchor lost'); r.fulfill({ contentType: 'application/javascript', body: t }); });
  await sp.goto(URL); await sp.waitForSelector('#mainMenuBtn');
  await sp.evaluate(function (ic) { var s = RD.__dev.service(); s.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: ic }); }, 'three_mile_island');
  await sp.waitForTimeout(500); if (await sp.isVisible('#missionOverlay')) await sp.click('#missionClose');
  await sp.click('[data-tab="instructor"]').catch(function () {}); await sp.waitForSelector('[data-sl-start]'); await sp.click('[data-sl-start]');
  var seen = [];
  var go = async function (min, cmds) {
    await sp.evaluate(function (a) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60;
      a[1].forEach(function (c) { s.handleCommand(c); }); while (s.simTime < a[0] * 60 + 5) s.advanceCycles(1); s._broadcast(window.__sn = s.assembleSnapshot()); }, [min, cmds]);
    await TABS.drew(sp); await sp.waitForTimeout(500);
    var o = await sp.evaluate(function () { var s = RD.__dev.service(), z = s.assembleSnapshot(), c = document.querySelector('.sl-cur');
      var on = [].slice.call(document.querySelectorAll('.ckl-glow')), want = function (l) { var e = RD.PwrBoard.controlCard(l); return !!e && on.length === 1 && on[0] === e; };
      return { min: Math.round((s.simTime - 5) / 60), row: c ? +c.getAttribute('data-sl-row') : -1, lit: on.length, afw: want('AFW — Block Valve'), blk: want('PORV Block Valve'), htr: want('Pressurizer Heater — Auto'), eccs: want('ECCS — Start') || want('ECCS — Stop'), rcp: want('RCP — On') || want('RCP — Off'),
               sub: Math.round(z.instruments.subcooling_margin * 1.8), hurt: z.true_state.fuel_damaged, verdict: (document.querySelector('.sl-verdict') || {}).textContent || '' }; });
    seen.push(o); return o; };
  var c1 = await go(8, []), c2 = await go(9, [{ action: 'set_afw_block', open: true }]), c3 = await go(73, [{ action: 'set_hpi', active: false }]),
      c4 = await go(100, [{ action: 'set_rcp', running: false }]), c5 = await go(100.2, [{ action: 'close_block_valve' }]), c6 = await go(102, [{ action: 'set_hpi', active: true }]);
  var cH = await go(102.5, [{ action: 'set_heater', auto: true }]);
  /* MEASURED 2026-12-23, seeds 42 / 7: the margin reads 50 degF at 2 h 53 min on the plant whose pressurizer drains; this loop gave up at 2 h 40 and pressed STOP and ON at 41 degF. */
  var c7 = cH; for (var m = 160; m <= 220 && !(c7.sub >= 51); m++) c7 = await go(m, []);
  var c8 = await go(c7.min + 1, [{ action: 'set_hpi', active: false }]), c9 = await go(c7.min + 2, [{ action: 'set_rcp', running: true }]);
  ck('a saved core: AFW, ECCS STOP, RCP OFF light their cards in turn', c1.row === 4 && c1.afw && c2.row === 5 && c2.eccs && c3.row === 7 && c3.rcp, JSON.stringify([c1, c2, c3]));
  ck('...after the block valve, START lights ECCS though the core was never damaged', c5.row === 11 && c5.eccs && !c5.hurt, JSON.stringify(c5));
  /* INJECTION: `quiet` dropped from either row -> red */
  ck('...the two side steps (RCP ON over trapped gas, LETDOWN) are not drawn while they do not apply', await sp.evaluate(function () { return [15, 20].every(function (n) { return document.querySelector('[data-sl-row="' + n + '"]').hidden; }) && document.querySelectorAll('[data-sl-row][hidden]').length === 2; }));
  ck('...then the list goes to the last three steps, and HEATER AUTO lights the heater card', c6.row === 17 && c6.htr, JSON.stringify(c6));
  ck('...STOP stays dark until SUBCOOLING MARGIN and PRESSURIZER LEVEL say so', cH.row === 18 && cH.lit === 0 && c7.row === 18 && c7.eccs && c7.sub >= 50, JSON.stringify([cH, c7]));
  ck('...then RCP ON lights its card, and the verdict says the fuel was never damaged', c8.row === 19 && c8.rcp && c9.row === -1 && c9.lit === 0 && /never damaged/.test(c9.verdict), JSON.stringify([c8, c9]));
  await sp.close();
  /* ONE TYPE SIZE ON EVERY BOARD (owner, 2026-12-29: "When I started the accident, the font size in the scenario tab shrank."). MEASURED before the fix: the 1.13 board 12 px with the button up, 11.5 counting down, 10 with the
   * accident running; the board players have 11.5, 11, 11.5; the phone up to 12, then 11. INJECTIONS: INJECT=shrink, INJECT=no_scroll (test/card_tabs.js); the old ui/app.js -> red. */
  for (var c of [['the new board', 1728, 1000], ['the new board', 1366, 768], ['the phone', 390, 780]]) {
    var ph = c[1] < 500, np = await b.newPage({ viewport: { width: c[1], height: c[2] }, isMobile: ph, hasTouch: ph }), N = c[0] + ', ' + c[1] + 'x' + c[2] + ': ';
    await np.goto(URL.replace('&channel=public', '') + '&board=new'); await np.waitForSelector('#mainMenuBtn', { state: 'attached' }); await np.waitForTimeout(900);
    if (await np.isVisible('#missionOverlay')) await np.evaluate(function () { document.getElementById('missionClose').click(); });
    await np.evaluate(function () { RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'three_mile_island' }); }); await np.waitForTimeout(700);
    if (ph) await np.tap('.bp-line'); else await np.click('#tabbar [data-tab="instructor"]');
    await np.waitForSelector('.start-list', { state: 'visible' }); await np.waitForTimeout(500);
    var look = function () { return np.evaluate(function () { var l = document.querySelector('.start-list'), e = document.querySelector('.sl-cur'), r = e && e.getBoundingClientRect(), g = document.getElementById('instrLog'), q = g.getBoundingClientRect(), b = g.parentNode.getBoundingClientRect(), t = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { px: getComputedStyle(l.querySelector('td b')).fontSize, seen: !r || (r.top >= Math.max(q.top, b.top) - 1 && r.bottom <= Math.min(q.bottom, b.bottom, innerHeight) + 1 && !!t && e.contains(t)), cur: e && e.getAttribute('data-sl-row'), wide: l.scrollWidth > l.clientWidth + 1 }; }); };
    var a = [await look()]; if (SHOT) await np.screenshot({ path: path.join(SHOT, 'new_' + c[1] + '_before.png') });
    await np.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.handleCommand({ action: 'begin_start_script' }); }); await np.waitForTimeout(500); a.push(await look());
    var on = async function (min, cmds) { await np.evaluate(function (a) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 60; a[1].forEach(function (x) { s.handleCommand(x); }); while (s.simTime < a[0] * 60 + 5) s.advanceCycles(1); s._broadcast(window.__sn = s.assembleSnapshot()); }, [min, cmds]);
      await TABS.drew(np); await np.waitForTimeout(500); var o = await look(); if (process.env.INJECT === 'shrink') o.px = '10px'; a.push(o); if (SHOT) await np.screenshot({ path: path.join(SHOT, 'new_' + c[1] + '_' + min + 'min.png') }); };
    await on(1, []); await on(9, [{ action: 'set_afw_block', open: true }]); await on(20, [{ action: 'set_hpi', active: false }]); await on(80, [{ action: 'set_rcp', running: false }]); await on(145, []); await on(205, [{ action: 'close_block_valve' }]);
    ck(N + 'the type is 12 px before the accident, counting down, and all through it', a.every(function (o) { return o.px === '12px' && !o.wide; }), a.map(function (o) { return o.px; }).join(' '));
    ck(N + 'the step that is due is whole in sight each time, down to START at 3 h 20 min', a.every(function (o) { return o.seen; }) && a[a.length - 1].cur === '11', a.map(function (o) { return o.cur + (o.seen ? '' : ' out of sight'); }).join(', '));
    await np.close();
  }
  /* ON TOUCH A TICK DOES NOT TAKE THE LIST FROM UNDER THE READER (review of 1.12.3-rc1: scrolled up to read, a tick took the list 565 px down). A finger drags it, the next step comes due, the list stands; ten seconds after the
   * finger the due step comes into view, on a stopped clock too. INJECTION, by hand: the `rest` line out of startCurInView in ui/app.js -> red. */
  var tc = await b.newContext({ viewport: { width: 1024, height: 600 }, hasTouch: true, isMobile: true }), tp = await tc.newPage(); await tp.goto(URL); await tp.waitForSelector('#mainMenuBtn');
  await tp.evaluate(function () { RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'three_mile_island' }); });
  await tp.waitForTimeout(500); if (await tp.isVisible('#missionOverlay')) await tp.click('#missionClose');
  await tp.evaluate(function () { document.querySelector('#tabbar [data-tab="instructor"]').click(); }); await tp.waitForSelector('[data-sl-start]');
  var at = function () { return tp.evaluate(function () { var l = document.getElementById('instrLog'), b = l.parentNode, c = document.querySelector('.sl-cur'), r = c && c.getBoundingClientRect(), g = l.getBoundingClientRect();
    return { top: Math.round(l.scrollTop + b.scrollTop), row: c ? +c.getAttribute('data-sl-row') : -1, seen: !!r && r.top >= g.top - 1 && r.bottom <= Math.min(g.bottom, b.getBoundingClientRect().bottom, innerHeight) + 1 }; }); };
  var due = function (n) { return tp.evaluate(function (n) { var s = RD.__dev.service(); s.stop(); s._checkStartRows = function () {}; s.startScript.armed_at = s.simTime; s.startScript.done = Array.from({ length: n }, function (_, i) { return i; }); s._broadcast(s.assembleSnapshot()); }, n); };
  await due(9); await tp.waitForTimeout(700); var h0 = await at();
  var bx = await tp.evaluate(function () { var g = document.getElementById('instrLog').getBoundingClientRect(); return { x: g.left + g.width / 2, y: g.top + 30 }; }), cdp = await tc.newCDPSession(tp);
  /* real touches, strokes of 300 px: on Linux one gesture of 4,000 px from Input.synthesizeScrollGesture moved nothing (MEASURED 2026-12-30, the list stood at 849 px) */
  var drag = async function () { for (var n = 0; n < 6; n++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx.x, y: bx.y }] });
    for (var d = 30; d <= 300; d += 30) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bx.x, y: bx.y + d }] }); await tp.waitForTimeout(16); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } };
  await drag(); await tp.waitForTimeout(300); var h1 = await at();
  await due(10); await tp.waitForTimeout(2500); var h2 = await at(); await tp.waitForTimeout(9500); var h3 = await at();
  ck('on touch: the list dragged to its top stands there when a step ticks, and the due step comes into view ten seconds after the finger', h0.seen && h0.top > 0 && h1.top < h0.top && h2.top === h1.top && h2.row === 10 && !h2.seen && h3.seen, JSON.stringify([h0, h1, h2, h3]));
  /* SCROLLED AWAY WITH NO STEP TICKING (play test of 1.12.3-rc1: the due step still away after 25 s): it comes back thirty seconds after the finger, not after ten, which is less than a long step takes to read. Beside it, in their own
   * windows, three lists that must not move (review of 1.12.3): a tap where the due step is in sight, a finished list dragged to its top, and a finger that rests on the list for 33 s. INJECTIONS, by hand, in ui/app.js: the setTimeout out of
   * startTouched -> the first red; the in-sight test out of startBack -> the second; its verdict test out, startUi.cur's row replaced by the end -> the third; startHolds always false -> the fourth. */
  var swipe = async function (c, x, y, n) { for (var k = 0; k < n; k++) { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x, y: y }] });
    for (var d = 30; d <= 300; d += 30) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x, y: y + d }] }); await new Promise(function (r) { setTimeout(r, 16); }); } await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } };
  var look = function (p) { return p.evaluate(function () { var l = document.getElementById('instrLog'), b = l.parentNode, e = document.querySelector('.sl-cur') || document.querySelector('.sl-end.sl-verdict'), r = e && e.getBoundingClientRect(), g = l.getBoundingClientRect();
    return { top: Math.round(l.scrollTop + b.scrollTop), seen: !!r && r.top >= g.top - 1 && r.bottom <= Math.min(g.bottom, b.getBoundingClientRect().bottom, innerHeight) + 1, end: !!document.querySelector('.sl-end.sl-verdict') }; }); };
  var side = async function (n, act) { var c = await b.newContext({ viewport: { width: 1024, height: 600 }, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'three_mile_island' }); }); await p.waitForTimeout(500); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose');
    await p.evaluate(function () { document.querySelector('#tabbar [data-tab="instructor"]').click(); }); await p.waitForSelector('[data-sl-start]');
    await p.evaluate(function (n) { var s = RD.__dev.service(), m = document.querySelectorAll('[data-sl-row]').length; n = n < 0 ? m : n; s.stop(); s._checkStartRows = function () {}; s.startScript.armed_at = s.simTime; s.startScript.done = Array.from({ length: n }, function (_, i) { return i; }); s._broadcast(s.assembleSnapshot()); }, n);
    await p.waitForTimeout(700); var g = await p.evaluate(function () { var g = document.getElementById('instrLog').getBoundingClientRect(); return { x: g.left + g.width / 2, y: g.top + 30 }; }), q = await c.newCDPSession(p); await act(q, g.x, g.y, p); await p.waitForTimeout(300);
    var a = await look(p); await p.waitForTimeout(33000); var z = await look(p); await c.close(); return [a, z]; };
  var still = await Promise.all([
    (async function () { await drag(); await tp.waitForTimeout(12500); var a = await at(); await tp.waitForTimeout(20000); return [a, await at()]; })(),
    side(16, async function (q, x, y, p) { await p.evaluate(function () { var c = document.querySelector('.sl-cur'), l = document.getElementById('instrLog'); [l, l.parentNode].forEach(function (b) { if (b.scrollHeight > b.clientHeight + 1) b.scrollTop += c.getBoundingClientRect().bottom + 2 - b.getBoundingClientRect().bottom; }); });   /* the step is the last thing in sight: only the one after it is not */
      await q.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x, y: y + 60 }] }); await q.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }),
    side(-1, function (q, x, y) { return swipe(q, x, y, 12); }),
    side(10, async function (q, x, y) { await swipe(q, x, y, 6); await q.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x, y: y }] }); })]);
  ck('on touch: dragged to its top and no step ticks, the list stands for twelve seconds, and the due step is back after thirty', !still[0][0].seen && still[0][1].seen, JSON.stringify(still[0]));
  ck('...a tap where the due step is in sight moves nothing', still[1][0].seen && still[1][1].top === still[1][0].top, JSON.stringify(still[1]));
  ck('...a finished list dragged to its top stands there', still[2][0].end && !still[2][0].seen && still[2][1].top === still[2][0].top, JSON.stringify(still[2]));
  ck('...and so does the list under a finger that rests on it', !still[3][0].seen && still[3][1].top === still[3][0].top, JSON.stringify(still[3]));
  await tc.close();
  /* THE NEW BOARD'S PHONE: the pane scrolls there, not the log in it, and a finger moved neither (review of 1.13, 2026-12-30). INJECTED: the rule of board_phone_cards.css put back to `contain`. */
  var pane = async function (css) { var c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.goto(URL.replace('&channel=public', '') + '&board=new&init=hot_full_power'); await p.waitForFunction('window.RD && RD.BoardCards && document.querySelector(".cc-slot")'); if (css) await p.addStyleTag({ content: css });
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'three_mile_island' }); }); await p.waitForTimeout(1000);
    await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s._checkStartRows = function () {}; s.startScript.armed_at = s.simTime; s.startScript.done = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; s._broadcast(s.assembleSnapshot()); document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); });
    await p.waitForTimeout(500); await p.tap('.bp-line'); await p.waitForTimeout(1200); var a = await look(p), g = await p.evaluate(function () { var g = document.getElementById('instrLog').parentNode.getBoundingClientRect(); return { x: g.left + g.width / 2, y: g.top + 60 }; }); await swipe(await c.newCDPSession(p), g.x, g.y, 4); await p.waitForTimeout(300);
    var m = await look(p); if (css) { await c.close(); return [a, m]; } await p.waitForTimeout(12000); var z = await look(p); await p.waitForTimeout(20500); var e = await look(p); await c.close(); return [a, m, z, e]; };
  var pn = await Promise.all([pane(''), pane('.app.pv.bp .instr-body > #instrLog { overscroll-behavior: contain !important; }')]);
  ck('on the new board\'s phone a finger scrolls the open list, it stands for twelve seconds and the due step is back after thirty', pn[0][0].seen && pn[0][1].top < pn[0][0].top - 100 && !pn[0][2].seen && pn[0][3].seen, JSON.stringify(pn[0]));
  ck('INJECTED the finger kept from the pane: noticed', pn[1][0].top === pn[1][1].top, JSON.stringify(pn[1]));
  /* THE SAME UNDER A MOUSE, on a stopped clock: the list stands while the pointer is on it and the due step comes back when it leaves. INJECTIONS, by hand: the `startAway = true` out of startTouched, or the mouseout listener out -> red. */
  tc = await b.newContext({ viewport: { width: 1024, height: 600 } }); tp = await tc.newPage(); await tp.goto(URL); await tp.waitForSelector('#mainMenuBtn');
  await tp.evaluate(function () { RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'three_mile_island' }); });
  await tp.waitForTimeout(500); if (await tp.isVisible('#missionOverlay')) await tp.click('#missionClose');
  await tp.evaluate(function () { document.querySelector('#tabbar [data-tab="instructor"]').click(); }); await tp.waitForSelector('[data-sl-start]');
  await tp.mouse.move(5, 5); await due(10); await tp.waitForTimeout(700); var m0 = await at();
  bx = await tp.evaluate(function () { var g = document.getElementById('instrLog').getBoundingClientRect(); return { x: g.left + g.width / 2, y: g.top + 30 }; });
  await tp.mouse.move(bx.x, bx.y); await tp.mouse.wheel(0, -4000); await tp.waitForTimeout(1500); var m1 = await at(); await tp.mouse.move(5, 5); await tp.waitForTimeout(500); var m2 = await at();
  ck('under a mouse: scrolled to its top the list stands, and the due step comes back when the pointer leaves', m0.seen && !m1.seen && m1.top < m0.top && m2.seen, JSON.stringify([m0, m1, m2]));
  await tc.close();
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
