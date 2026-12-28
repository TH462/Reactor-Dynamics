/*
 * verify_coach_ui.js — the free-play debrief and the Inject Failure tab (#818), in the real
 * control room. run_coach.js proves what the instructor layer SAYS; these are the things only
 * the page can get wrong:
 *
 *   1. The Inject Failure tab: every row carries its one-line description, and the Inject
 *      button no longer wears the grey text that read as disabled.
 *   2. A failure that waits for a trigger shows "Armed — ..." under its row once injected, and
 *      the fired wording once it acts.
 *   3. One toast per event, pointing at the Instructor tab, raised only while another tab is
 *      showing; its button opens the tab.
 *   4. The Instructor tab draws the debrief (what to do now, four parts, five readings) instead of the welcome.
 *   5. Retry rewinds to the moment before the injection; Dismiss returns the welcome.
 *
 *   6. What the report says about the alarm list is true on each board and size (critic, 2026-12-27): "Press Alarms" only where that button is in sight, else the list itself; the names of failures and alarms
 *      stay whole, the readings to watch in one style; in the offline single file too. Each again with the fix taken out of the served app.js.
 *
 * The plant is driven by ticking the service directly (`tick()` broadcasts, so the page renders
 * each one) — wall time is not plant time, and a timer-driven run would make this slow.
 * SHOT=<prefix> saves two screenshots (the failures tab, the debrief).
 * Run: node test/verify_coach_ui.js
 */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
var SHELL = 'file:///' + path.join(ROOT, 'ui', 'shell.html').replace(/\\/g, '/') +
  '?engine=pwr2&init=hot_full_power&dev=1';

var pass = 0, fail = 0;
function ck(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + name + (detail != null ? '\x1b[2m   (' + detail + ')\x1b[0m' : ''));
}

(async function () {
  var playwright = require('playwright');
  var browser = await playwright.chromium.launch({ headless: true });
  var ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  var page = await ctx.newPage();
  var errs = [];
  page.on('pageerror', function (e) { errs.push(e.message); console.log('pageerror: ' + e.message); });

  await page.goto(SHELL);
  await page.waitForSelector('#mainMenuBtn');
  if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');
  async function ticks(plantS) {
    await page.evaluate(function (dt) {
      var s = RD.__dev.service();
      s.stop(); s.running = true;   // the page's own timer is cleared (tick() needs running): only these ticks advance the plant
      s.timeAcceleration = 10;
      var end = s.simTime + dt;
      while (s.simTime < end) s.tick();
    }, plantS);
    await page.waitForTimeout(150);
  }
  async function tab(name) { await page.click('#tabbar [data-tab="' + name + '"]'); await page.waitForTimeout(100); }

  // ---------------------------------------------------------------- 1. the tab's rows
  await tab('failures');
  var rows = await page.evaluate(function () {
    var r = [].slice.call(document.querySelectorAll('#failList .fail-row'));
    var tg = document.querySelector('#failList .fail-row:not(.active) .fail-toggle');
    var cs = tg ? getComputedStyle(tg) : null, root = getComputedStyle(document.documentElement);
    return { n: r.length, withDesc: r.filter(function (x) { return x.querySelector('.fail-desc') && x.querySelector('.fail-desc').textContent.trim().length > 10; }).length,
             color: cs && cs.color, border: cs && cs.borderTopColor, disabled: tg ? tg.disabled : null,
             grey: (function () { var p = document.createElement('span'); p.style.color = 'var(--text-2)'; document.body.appendChild(p); var c = getComputedStyle(p).color; p.remove(); return c; })() };
  });
  ck('Inject Failure: every row has its one-line description', rows.n > 15 && rows.withDesc === rows.n, rows.withDesc + '/' + rows.n);
  ck('Inject Failure: the Inject button is not drawn in the dim grey that read as disabled',
     rows.disabled === false && rows.color !== rows.grey, 'color ' + rows.color + ', grey ' + rows.grey + ', border ' + rows.border);

  var note = await page.evaluate(function () {
    var n = document.getElementById('failConsoleNote'), r = n && n.getBoundingClientRect();
    return n ? { text: n.textContent, shown: !!(r && r.height > 0 && r.width > 0) } : null;
  });
  ck('Inject Failure: the pane says it is the instructor console view of the plant itself, not the board (Hard Rule 1, #818 review)',
     !!note && note.shown && /Instructor's console/.test(note.text) && /board shows only the indications/.test(note.text), note && note.text);

  // ---------------------------------------------------------------- 2. armed, then fired
  await page.click('#fail-stuck_porv_open .fail-toggle');
  await ticks(5);
  var arm = await page.evaluate(function () { var a = document.querySelector('#fail-stuck_porv_open .fail-arm'); return a ? { hidden: a.hidden, text: a.textContent, cls: a.className } : null; });
  ck('stuck PORV at full power: the row says it is armed and waiting', !!arm && !arm.hidden && /^Armed — sticks open the next time pressure lifts the valve\.$/.test(arm.text), arm && arm.text);
  await page.evaluate(function () { RD.__dev.service().handleCommand({ action: 'open_porv_manual' }); });
  await ticks(5);
  arm = await page.evaluate(function () { var a = document.querySelector('#fail-stuck_porv_open .fail-arm'); return a ? { hidden: a.hidden, text: a.textContent } : null; });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '_failures.png' });
  ck('...and says it fired once the valve lifts', !!arm && !arm.hidden && /^Fired — /.test(arm.text), arm && arm.text);
  await page.click('#fail-stuck_porv_open .fail-toggle');   // Clear
  await page.evaluate(function () { RD.__dev.service().handleCommand({ action: 'close_porv' }); });
  await ticks(2);
  arm = await page.evaluate(function () { var a = document.querySelector('#fail-stuck_porv_open .fail-arm'); return a ? a.hidden : null; });
  ck('cleared: the armed line goes away', arm === true);

  // A fresh plant for the debrief: reload, so the PORV event above is not the one explained.
  await page.goto(SHELL);
  await page.waitForSelector('#mainMenuBtn');
  if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');

  // ---------------------------------------------------------------- 3. the toast
  await tab('failures');
  var idle0 = await page.evaluate(function () { return !!document.querySelector('#instrCurrent .instr-idle'); });
  await page.click('#fail-loss_of_feedwater .fail-toggle');
  await ticks(30);
  var toast = await page.evaluate(function () { var t = document.getElementById('coachToast'); return t ? { show: t.classList.contains('show'), text: t.textContent } : null; });
  ck('another tab showing: ONE toast points at the Instructor tab', !!toast && toast.show && /Loss of Main Feedwater/.test(toast.text) && /Instructor tab/.test(toast.text), toast && toast.text);
  await page.click('#coachToast .coach-toast-open');
  await page.waitForTimeout(150);
  var onInstr = await page.evaluate(function () { var p = document.querySelector('.tabpane[data-pane="instructor"]'); return !!(p && p.classList.contains('on')); });
  var toastGone = await page.evaluate(function () { var t = document.getElementById('coachToast'); return !t || !t.classList.contains('show'); });
  ck('the toast\'s button opens the Instructor tab and the toast goes', onInstr && toastGone);
  await ticks(2);
  toast = await page.evaluate(function () { var t = document.getElementById('coachToast'); return t && t.classList.contains('show'); });
  ck('no second toast for the same event', !toast);

  // ---------------------------------------------------------------- 4. the debrief
  var deb = await page.evaluate(function () {
    var c = document.querySelector('#instrCurrent .coach');
    return c ? { lines: c.querySelectorAll('.coach-line').length, watch: c.querySelectorAll('.coach-watch li').length,
                 text: c.textContent.replace(/\s+/g, ' '), retry: !!c.querySelector('[data-coach-retry]:not([disabled])'),
                 folded: document.querySelectorAll('#instrLog .instr-msg').length } : null;
  });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '_debrief.png' });
  ck('free play was idle before the event (the welcome text)', idle0);
  ck('the Instructor tab draws the debrief: what to do now and four parts, five readings', !!deb && deb.lines === 5 && deb.watch === 5, deb && (deb.lines + ' parts, ' + deb.watch + ' readings'));
  ck('the debrief names the trip, the automatic actions and a live reading',
     !!deb && /reactor tripped/.test(deb.text) && /auxiliary feedwater pumps started/.test(deb.text) && /\d psi \(/.test(deb.text) && !/psia/.test(deb.text), deb && deb.text.slice(0, 220));
  ck('Retry is offered (a checkpoint exists before the injection)', !!deb && deb.retry);
  ck('the welcome it replaced is not folded into the message log above it', !!deb && deb.folded === 0, deb && deb.folded + ' folded messages');

  // ---------------------------------------------------------------- 5. Retry, then Dismiss
  var tInj = await page.evaluate(function () { var s = RD.__dev.service(); return s.instructor._coach ? s.instructor._coach.before_t : null; });
  await page.click('#instrCurrent [data-coach-retry]');
  await ticks(1);
  var after = await page.evaluate(function () { var s = RD.__dev.service(); return { af: s.layer.getActiveFailures().length, t: s.simTime, coach: !!document.querySelector('#instrCurrent .coach'), idle: !!document.querySelector('#instrCurrent .instr-idle') }; });
  ck('Retry: back to just before the injection — failure gone, welcome back', after.af === 0 && !after.coach && after.idle && after.t < tInj + 3,
     'failures ' + after.af + ', t ' + after.t.toFixed(1) + ' vs injection ' + tInj);
  await page.evaluate(function () { RD.__dev.service().handleCommand({ action: 'scram' }); });
  await ticks(20);
  var tripDeb = await page.evaluate(function () { var c = document.querySelector('#instrCurrent .coach'); return c ? c.textContent : null; });
  ck('a manual trip brings a new debrief', !!tripDeb && /manual trip button/.test(tripDeb), tripDeb && tripDeb.slice(0, 120));
  await page.click('#instrCurrent [data-coach-dismiss]');
  await ticks(2);
  var dis = await page.evaluate(function () { return { coach: !!document.querySelector('#instrCurrent .coach'), idle: !!document.querySelector('#instrCurrent .instr-idle') }; });
  ck('Dismiss: the welcome comes back and the debrief stays away for this event', !dis.coach && dis.idle);

  // ---------------------------------------------------------------- 6. a refusal's toast (#818 review)
  /* the plant is tripped (above); ride on until the post-trip feedwater isolation stands, then
   * ask for a main feed restore — the plant refuses it */
  await ticks(150);
  var tz = await page.evaluate(async function () {
    RD.__dev.cmd({ action: 'isolate_feedwater', active: false });
    await new Promise(function (ok) { setTimeout(ok, 300); });
    function R(e) { if (!e) return null; var q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }
    function ov(a, c) { return !!(a && c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b); }
    var t = document.getElementById('appToast'), tr = R(t);
    var tiles = ['ims2immon9z', 'ims2imn1nny', 'ims2immsvn6', 'ims2immk7ks'].map(function (id) { return R(document.querySelector('[data-item="' + id + '"]')); });
    return { text: t ? t.textContent : '', shown: !!(t && /show/.test(t.className)), tilesFound: tiles.filter(Boolean).length,
             overTile: tiles.some(function (q) { return ov(tr, q); }), overScanner: ov(tr, R(document.getElementById('scannerPanel'))) };
  });
  ck('a refusal in the Learning register says why main feedwater is off and what to press, with no code (#568)',
     tz.shown && /^⛔ Reset the reactor trip \(SCRAM, once it reads PRESS TO RESET\), then press RESTORE again\. Main feed is shut off because /.test(tz.text) && !/MFW|BLOCKED/.test(tz.text), tz.text.slice(0, 160));
  /* the Units setting (#840 F8): the same refusals and the three charging-system rows, US then SI */
  var un = await page.evaluate(function () {
    function set(u) { document.querySelector('#unitsSeg button[data-units="' + u + '"]').click(); }
    function look() { var D = RD.__dev; return { t: D.cmd({ action: 'isolate_feedwater', active: false }).message, p: D.cmd({ action: 'set_rhr', active: true }).message,
      f: ['charging', 'letdown', 'seal_inj'].map(function (id) { return D.seriesText(id, 40); }).join(', ') }; }
    var o = {}; set('SI'); o.si = look(); set('US'); o.us = look(); return o; });
  ck('a refusal gives its temperature and pressure in the unit the player chose',
     /554 °F/.test(un.us.t) && /440 psi/.test(un.us.p) && /290 °C/.test(un.si.t) && /3\.03 MPa/.test(un.si.p) && !/°F|psi/.test(un.si.t + un.si.p), un.si.t + ' | ' + un.si.p);
  ck('the charging, letdown and seal injection rows follow the Units setting', un.us.f === '40 gpm, 40 gpm, 40.0 gpm' && un.si.f === '9 m³/h, 9 m³/h, 9.1 m³/h', un.us.f + ' / ' + un.si.f);
  ck('the refusal toast covers neither the level/pressure/temperature tiles nor the scanner bar',
     tz.shown && tz.tilesFound === 4 && !tz.overTile && !tz.overScanner,
     'tiles found ' + tz.tilesFound + ', over a tile ' + tz.overTile + ', over the scanner ' + tz.overScanner);
  var dref = await page.evaluate(function () { var e = document.querySelector('[data-item="bdTrefDev"]'), l = document.querySelector('[data-item="bdTrefLbl"]'); return e && l ? (l.textContent + ' ' + e.textContent).replace(/\s+/g, ' ').trim() : null; });
  ck('the Tavg minus Tref readout reads to a tenth of a degree (the amber band starts at 1.4 degF)', !!dref && /ΔREF [+-]?\d+\.\d\b/.test(dref), dref);
  // ---------------------------------------------------------------- 7. each board and size, and the offline file
  var fs = require('fs'), APP = fs.readFileSync(path.join(ROOT, 'ui', 'app.js'), 'utf8');
  async function report(o) {   // o: { url, w, h, cut: [from, to], then }
    var cx = await browser.newContext({ viewport: { width: o.w, height: o.h }, isMobile: o.w < 900, hasTouch: o.w < 900 }), p = await cx.newPage();
    p.on('pageerror', function (e) { errs.push((o.url || 'shell') + ' ' + e.message); });
    if (o.cut) { if (APP.split(o.cut[0]).length !== 2) throw new Error('app.js has not one ' + o.cut[0]); await p.route('**/ui/app.js*', function (r) { r.fulfill({ contentType: 'text/javascript', body: APP.replace(o.cut[0], function () { return o.cut[1]; }) }); }); }
    await p.goto((o.url || SHELL) + (o.q || '')); await p.waitForSelector('#mainMenuBtn', { state: 'attached' });
    await p.evaluate(function () { var m = document.getElementById('missionOverlay'); if (m && !m.hidden) document.getElementById('missionClose').click(); });
    await p.evaluate(function () {
      var s = RD.__dev.service(); RD.__dev.cmd({ action: 'inject_failure', failure_id: 'failed_pzr_heaters' }); RD.__dev.cmd({ action: 'scram' });
      s.stop(); s.running = true; s.timeAcceleration = 10; var end = s.simTime + 120; while (s.simTime < end && !(s.instructor._coach && s.instructor._coach.nextId === 'failure')) s.tick();
    });
    if (o.w < 900) await p.evaluate(function () { var k = [].filter.call(document.querySelectorAll('.pv-key, .bp-line'), function (e) { return e.getClientRects().length && (/Instructor/.test(e.textContent) || e.matches('.bp-line')); })[0]; if (k) k.click(); });
    await p.waitForTimeout(300); if (o.then) { await p.evaluate(o.then); await p.evaluate(function () { RD.__dev.service().tick(); }); await p.waitForTimeout(300); }
    var r = await p.evaluate(function () {
      var c = document.querySelector('#instrCurrent .coach'), n = c && c.querySelector('.coach-next'), see = function (e) { return !!e && e.getClientRects().length > 0; }; if (n) n.scrollIntoView({ block: 'center' });
      var q = n && n.getBoundingClientRect(), at = q && document.elementFromPoint(q.left + 20, q.top + 10);
      return { next: n ? n.textContent : '', seen: !!at && n.contains(at), text: c ? c.textContent.replace(/\s+/g, ' ') : '', watch: c ? [].map.call(c.querySelectorAll('.cw-k'), function (e) { return e.textContent; }) : [],
        list: see(document.getElementById('alarmStack')), head: (function (h) { return see(h) ? h.textContent : ''; })(document.getElementById('alarmTitle')), key: [].filter.call(document.querySelectorAll('[data-alarms-key]'), see).map(function (e) { return e.textContent; }).join() };
    });
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '_' + (o.name || 'x') + '.png' });
    if (o.press) { await p.tap('.pv-key[data-alarms-key]'); await p.waitForTimeout(300); r.opened = await p.evaluate(function () { return document.getElementById('alarmStack').getClientRects().length > 0; }); }
    await cx.close(); return r;
  }
  var KEY = /Press Alarms to see what is on\.$/, LIST = /The ALARMS list under the diagram shows what is on\.$/, listOk = function (r) { return LIST.test(r.next) && r.seen && r.list && /^Alarms/i.test(r.head) && !r.key; }, keyOk = function (r) { return KEY.test(r.next) && r.seen && /^Alarms \d/.test(r.key); };
  var whole = function (r) { return /You injected Pressurizer Heaters Failed at /.test(r.text); }, one = function (r) { return r.watch.length === 5 && r.watch.every(function (w) { return /^[A-Z][a-z]/.test(w) && !/[A-Z]{3}/.test(w); }); }, say = function (r) { return JSON.stringify([r.next.slice(-70), r.seen, r.list, r.key, r.opened]); };
  var r = await report({ w: 1440, h: 900, name: 'desktop' });
  ck('the board of 1.12, desktop: no Alarms button, so the report names the list, and the list is in sight', listOk(r), say(r));
  ck('the report names the failure as the menu does, no word of it turned into a control', whole(r), r.text.slice(0, 160));
  ck('the five readings to watch are written in one style', one(r), r.watch.join(', '));
  r = await report({ w: 844, h: 390, name: 'sideways' }); ck('the same on a phone held sideways', listOk(r) && whole(r) && one(r), say(r));
  r = await report({ w: 390, h: 844, name: 'upright', press: 1 }); ck('a phone held upright: "Press Alarms", the button is in sight and opens the list', keyOk(r) && r.opened && whole(r) && one(r), say(r));
  r = await report({ w: 1440, h: 900, q: '&board=new' }); ck('the new board while its list is open: the list, no button', /The ALARMS list shows what is on\.$/.test(r.next) && r.list && !r.key, say(r));
  r = await report({ w: 1440, h: 900, q: '&board=new', then: function () { RD.BoardPanels.set('side', true); RD.BoardPanels.set('chart', true); } }); ck('and with every other panel closed: the list itself, no button of that name', !KEY.test(r.next) && r.list && !r.key, say(r));
  r = await report({ w: 390, h: 844, q: '&board=new' }); ck('the new phone page: "Press Alarms", with the button', KEY.test(r.next) && /^Alarms \d/.test(r.key), say(r));
  var off = path.join(require('os').tmpdir(), 'rd_coach_' + process.pid + '.html'); fs.writeFileSync(off, require('../tools/make_portable.js').build().html);
  try { for (var z of [[1440, 900], [390, 844]]) { r = await report({ url: 'file://' + off + '?engine=pwr2&init=hot_full_power&dev=1', w: z[0], h: z[1] }); ck('the offline single file, ' + z.join('x') + ': the report opens and says the same', (z[0] > 900 ? listOk : keyOk)(r) && whole(r) && one(r), say(r)); } } finally { fs.unlinkSync(off); }
  r = await report({ w: 1440, h: 900, cut: ['mesc(alarmsWord(bw(c.next.text)))', 'mesc(bw(c.next.text))'] }); ck('INJECTED, one sentence for every board: goes red', !listOk(r) && KEY.test(r.next), say(r));
  r = await report({ w: 1440, h: 900, cut: ["'\">' + mesc(ln.text) + '</p>';", "'\">' + mesc(bw(ln.text)) + '</p>';"] }); ck('INJECTED, the report turned like a text about controls: goes red', !whole(r), r.text.slice(0, 160));
  r = await report({ w: 1440, h: 900, cut: ['mesc(it.label)', 'mesc(bw(it.label))'] }); ck('INJECTED, the readings turned: goes red', !one(r), r.watch.join(', '));
  ck('no page errors', errs.length === 0, errs.join(' | '));

  await browser.close();
  console.log('\n' + (fail ? '\x1b[31mCOACH UI: FAIL' : '\x1b[32mCOACH UI: PASS') + '\x1b[0m   ' + pass + '/' + (pass + fail) + ' checks');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
