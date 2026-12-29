/* verify_board_choice_ui.js: which board opens (owner, 2026-12-26: "I'm thinking we push it until it's perfect instead of trying to rush it into 1.12"): without a parameter the board of 1.12.0-rc3, with ?board=new on a
 * test build the new one, never on the live site or in the offline file; and that a plant saved on one opens on the other. INJECTIONS, in the run: INJECTED rows below, each must red. */
'use strict';
var fs = require('fs'), path = require('path'), pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); }
var UI = path.join(__dirname, '..', 'ui'), BASE = 'file://' + path.join(UI, 'shell.html') + '?dev=1&init=hot_full_power&engine=', pass = 0, fail = 0;
function ck(n, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '   (' + JSON.stringify(note) + ')')); }
(async function () {
  var b = await pw.chromium.launch({ args: ['--mute-audio'] }), errs = [];
  async function open(qs, w, h, inj) {
    var c = await b.newContext({ viewport: { width: w || 1440, height: h || 900 } }), p = await c.newPage(); p.on('pageerror', function (e) { errs.push(e.message); });
    if (inj) await p.route('**/' + inj[0].replace('../', '') + '*', function (r) { var s = fs.readFileSync(path.join(UI, inj[0]), 'utf8'), n = s.replace(inj[1], inj[2]); if (n === s) throw new Error('injection anchor lost: ' + inj[1]); r.fulfill({ contentType: 'text/javascript', body: n }); });
    await p.goto(BASE + qs); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(1200);
    if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); return p; }
  var look = function (p) { return p.evaluate(function () { return { cards: !!(RD.BoardCards && RD.BoardCards.state().on), phone: !!(RD.BoardPhone && RD.BoardPhone.active()), leaks: !!RD.FailArt.on, truth: !!(RD.PwrBoardDriver.cutaway && RD.PwrBoardDriver.cutaway()), cp: !!document.querySelector('.app.cp'), plant: !!document.querySelector('.pwr-board-stage [data-item]'), cls: document.documentElement.className, close: [].filter.call(document.querySelectorAll('.cp-close'), function (e) { return e.offsetParent; }).length }; }); };
  var p = await open('pwr2'), r = await look(p); ck('no parameter: the board of 1.12.0-rc3, its drawing on the gauges, no leaks, no closing panels', !r.cards && !r.phone && !r.leaks && !r.truth && !r.cp && !r.close && r.plant && /board-old/.test(r.cls), r); await p.context().close();
  p = await open('pwr2', 390, 844); r = await look(p); r.view = await p.evaluate(function () { return RD.PhoneView.active(); }); ck('no parameter, a phone held upright: its phone layout', !r.phone && !r.cards && r.view, r); await p.context().close();
  p = await open('pwr2&board=new'); r = await look(p); ck('?board=new on a test build: the new board, one Close button (the alarm list has none, owner 2026-12-27), the true drawing and the leaks', r.cards && !r.phone && r.leaks && r.truth && r.cp && r.close === 1 && /board-new/.test(r.cls), r); await p.context().close();
  p = await open('pwr2&board=new', 0, 0, ['board_panels.js', 'btn ghost cp-close', 'btn ghost']); r = await look(p); ck('INJECTED the side panel has no Close -> goes red', r.cards && r.close !== 1, r); await p.context().close();
  p = await open('pwr2&board=new', 390, 844); r = await look(p); ck('?board=new on a phone held upright: its new layout', r.phone && r.leaks && r.truth, r); await p.context().close();
  p = await open('pwr_simple'); r = await look(p); ck('the Simplified plant keeps its own board, with no Close buttons', !r.cards && !r.cp && !r.close, r); await p.context().close();

  /* ---- nobody else gets it (owner, 2026-12-26: the new board waits for 1.13) ---- */
  var old = function (r) { return !r.cards && !r.phone && !r.leaks && !r.truth && !r.cp && !r.close && r.plant; };
  for (var q of ['&channel=public', '&channel=public&flags=+openers']) { p = await open('pwr2&board=new' + q); r = await look(p); ck('?board=new with ' + q.slice(1) + ': the board players have', old(r), r); await p.context().close(); }
  p = await open('pwr2&board=new&channel=preview', 0, 0, ['../site/channel.js', /$/, "\n;window.RD_CHANNEL = 'public';"]); r = await look(p); ck('the live site (site/channel.js says public): neither ?board=new nor ?channel=preview brings it', old(r), r); await p.context().close();
  p = await open('pwr2&board=new', 0, 0, ['board_choice.js', /^/, 'window.RD_OFFLINE = true;']); r = await look(p); ck('the offline single file: the same', old(r), r); await p.context().close();
  p = await open('pwr2&board=new&channel=public', 0, 0, ['board_choice.js', 'classic: !(asked && test)', 'classic: !asked']); r = await look(p); ck('INJECTED the channel is not asked -> goes red', !old(r), r); await p.context().close();
  p = await open('pwr2'); await p.click('#settingsBtn'); r = await p.evaluate(function () { return [!!document.getElementById('classicLink'), /classic board|new board/i.test(document.body.innerText)]; }); ck('nothing on the page or in Settings offers another board', !r[0] && !r[1], r); await p.context().close();

  /* ---- a plant saved on one board opens on the other, and rewinds ---- */
  var save = async function (qs) { var p = await open(qs), s = await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.handleCommand({ action: 'set_load_target', mwe: 75 }); for (var i = 0; i < 1200; i++) s.advanceCycles(1); return JSON.stringify(s.saveState()); }); await p.context().close(); return s; };
  var load = async function (qs, s) { var p = await open(qs), n0 = errs.length; await p.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(s) }); await p.waitForTimeout(1200);
    var o = await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); var o = { t: s.simTime, cards: RD.BoardCards.state().on }; for (var i = 0; i < 1200; i++) s.advanceCycles(1); o.ran = s.simTime; s.handleCommand({ action: 'rewind', steps: 1 }); o.back = s.simTime; s.stop(); return o; });
    await p.waitForFunction(function (t) { return RD.PwrBoard.lastSnapshot().metadata.sim_time === t; }, o.back, { timeout: 10000 }).catch(function () {}); o.drawn = await p.evaluate(function () { return RD.PwrBoard.lastSnapshot().metadata.sim_time; }); o.errs = errs.length - n0; await p.context().close(); return o; };
  var fine = function (r, cards) { return r.cards === cards && r.t > 100 && r.ran > r.t && r.back < r.ran && r.drawn === r.back && !r.errs; };
  r = await load('pwr2&board=new', await save('pwr2')); ck('SAVES: a plant saved on the board of 1.12 opens on the new one where it was, runs on and rewinds', fine(r, true), r);
  r = await load('pwr2', await save('pwr2&board=new')); ck('SAVES: and the other way round', fine(r, false), r);
  ck('no page errors', !errs.length, errs[0]); await b.close(); console.log('\nBOARD CHOICE: ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.message); process.exit(1); });
