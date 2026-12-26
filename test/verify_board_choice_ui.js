/* verify_board_choice_ui.js: the new board is THE board (2026-12-26): what opens without any parameter, the way back to the classic board, and that a plant saved on one opens on the other.
 * The link in Settings has ONE address, RD.BoardChoice.url (ui/board_choice.js); while it is empty the row is hidden. The page is served here with the address filled in, as the release will have it.
 * INJECTIONS, in the run: INJ rows below, each must red. */
'use strict';
var fs = require('fs'), path = require('path'), pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); }
var UI = path.join(__dirname, '..', 'ui'), BASE = 'file://' + path.join(UI, 'shell.html') + '?dev=1&init=hot_full_power&engine=', TO = 'https://example.com/classic/', pass = 0, fail = 0;
function ck(n, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '   (' + JSON.stringify(note) + ')')); }
(async function () {
  var b = await pw.chromium.launch({ args: ['--mute-audio'] }), errs = [];
  async function open(qs, w, h, url, inj) {
    var c = await b.newContext({ viewport: { width: w || 1440, height: h || 900 } }), p = await c.newPage(); p.on('pageerror', function (e) { errs.push(e.message); });
    await p.route('https://example.com/**', function (r) { r.fulfill({ contentType: 'text/html', body: 'classic' }); });
    if (url) await p.route('**/ui/board_choice.js*', function (r) { var s = fs.readFileSync(path.join(UI, 'board_choice.js'), 'utf8'), n = s.replace(/url: ''/, "url: '" + TO + "'"); if (n === s) throw new Error('no empty address in board_choice.js'); r.fulfill({ contentType: 'text/javascript', body: n }); });
    if (inj) await p.route('**/ui/' + inj[0] + '*', function (r) { var s = fs.readFileSync(path.join(UI, inj[0]), 'utf8'), n = s.replace(inj[1], inj[2]); if (n === s) throw new Error('injection anchor lost: ' + inj[1]); r.fulfill({ contentType: 'text/javascript', body: n }); });
    await p.goto(BASE + qs); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(1200);
    if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); return p; }
  var look = function (p) { return p.evaluate(function () { return { cards: !!(RD.BoardCards && RD.BoardCards.state().on), phone: !!(RD.BoardPhone && RD.BoardPhone.active()), leaks: !!RD.FailArt.on, truth: !!(RD.PwrBoardDriver.cutaway && RD.PwrBoardDriver.cutaway()), cp: !!document.querySelector('.app.cp'), close: [].filter.call(document.querySelectorAll('.cp-close'), function (e) { return e.offsetParent; }).length }; }); };
  var p = await open('pwr2'), r = await look(p); ck('no parameter: the new board, its closing panels, the true drawing and the leaks', r.cards && !r.phone && r.leaks && r.truth && r.cp && r.close >= 2, r); await p.context().close();
  p = await open('pwr2', 390, 844); r = await look(p); ck('no parameter, a phone held upright: the new phone layout', r.phone && r.leaks && r.truth, r); await p.context().close();
  p = await open('pwr2&board=classic'); r = await look(p); ck('?board=classic: the older board, its drawing on the gauges, no leaks', !r.cards && !r.leaks && !r.truth && !r.close, r); await p.context().close();
  p = await open('pwr_simple'); r = await look(p); ck('the Simplified plant keeps its own board, with no Close buttons', !r.cards && !r.cp && !r.close, r); await p.context().close();

  /* ---- the link ---- */
  async function link(url, inj) { var p = await open('pwr2', 0, 0, url, inj); 
    /* counted = it LEAVES the page: the real queue with a dead address, and what it hands to the browser to send when the page is left. */
    await p.evaluate(function () { window.__c = []; Object.defineProperty(window, 'RD_TELEMETRY_ENDPOINT', { get: function () { return 'http://127.0.0.1:9/ingest'; }, set: function () {} });
      var keep = function (u, b) { try { JSON.parse(b).events.forEach(function (e) { if (e.e === 'command' && /board/.test(e.p.action)) window.__c.push(e.p.action + ' x' + e.p.count); }); } catch (x) {} };
      navigator.sendBeacon = function (u, b) { keep(u, b); return true; }; window.fetch = function (u, o) { keep(u, o && o.body); return Promise.resolve({}); }; });
    await p.click('#settingsBtn'); await p.waitForTimeout(300); var o = { shown: await p.isVisible('#classicLink') };
    if (o.shown) { o.text = await p.textContent('#classicRow'); var wait = p.context().waitForEvent('page', { timeout: 5000 }).catch(function () { return null; }); await p.click('#classicLink'); var q = await wait; o.to = q ? q.url() : p.url(); o.stays = /shell\.html/.test(p.url()); o.sent = await p.evaluate(function () { window.dispatchEvent(new Event('pagehide')); return window.__c.join(); }); }
    await p.context().close(); return o; }
  r = await link(false); ck('LINK: not shown while the address is empty', !r.shown, r);
  var ok = function (r) { return r.shown && /Use the classic board/.test(r.text) && /no updates/.test(r.text) && /do not carry over|not carried over/.test(r.text) && r.to === TO && r.stays && r.sent === 'open_classic_board x1'; };
  r = await link(true); ck('LINK: with an address it says what it opens, opens it beside this plant, and the click is counted', ok(r), r);
  r = await link(true, ['app.js', "TEL.command({ action: 'open_classic_board' })", 'void 0']); ck('INJECTED the click is not counted -> LINK goes red', !ok(r), r);

  /* ---- a plant saved on one board opens on the other, and rewinds ---- */
  var save = async function (qs) { var p = await open(qs), s = await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.handleCommand({ action: 'set_load_target', mwe: 75 }); for (var i = 0; i < 1200; i++) s.advanceCycles(1); return JSON.stringify(s.saveState()); }); await p.context().close(); return s; };
  var load = async function (qs, s) { var p = await open(qs), n0 = errs.length; await p.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(s) }); await p.waitForTimeout(1200);
    var o = await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); var o = { t: s.simTime, cards: RD.BoardCards.state().on }; for (var i = 0; i < 1200; i++) s.advanceCycles(1); o.ran = s.simTime; s.handleCommand({ action: 'rewind', steps: 1 }); o.back = s.simTime; s.stop(); return o; });
    await p.waitForFunction(function (t) { return RD.PwrBoard.lastSnapshot().metadata.sim_time === t; }, o.back, { timeout: 10000 }).catch(function () {}); o.drawn = await p.evaluate(function () { return RD.PwrBoard.lastSnapshot().metadata.sim_time; }); o.errs = errs.length - n0; await p.context().close(); return o; };
  var fine = function (r, cards) { return r.cards === cards && r.t > 100 && r.ran > r.t && r.back < r.ran && r.drawn === r.back && !r.errs; };
  r = await load('pwr2', await save('pwr2&board=classic')); ck('SAVES: a plant saved on the classic board opens on the new one where it was, runs on and rewinds', fine(r, true), r);
  r = await load('pwr2&board=classic', await save('pwr2')); ck('SAVES: and the other way round', fine(r, false), r);
  ck('no page errors', !errs.length, errs[0]); await b.close(); console.log('\nBOARD CHOICE: ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.message); process.exit(1); });
