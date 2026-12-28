/*
 * verify_procedures_ui.js: the Procedures tab of the new desktop board (owner, 2026-12-28). ui/procedures_view.js; the texts themselves: run_procedures_tab.js.
 * FITS: the four tab names whole and the panel's width unchanged, three windows. INDEX: four groups, what fits first. MARK: three clicks beside a line make a circle, an X, nothing; a click on the words does nothing; Space does it too; the name says the state;
 * 24 px, 44 on touch; "Clear all marks". QUIET: opening, marking and pointing move neither the clock nor a control nor another tab. SAVE: marks survive a closed tab, a save and load, and a Rewind; a new plant has none. LIVE: the conditions follow the plant; shut down, the
 * link leads to the next procedure. WALK: on the plant as it stands, or after one question on its own start; the marks stay, and at its end the player is back at the procedure. OLD: the classic board and a phone have no such tab.
 * Checks are also run with their part taken out of the source (INJECTED).   node test/verify_procedures_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 420) + ')' : '')); }
(async function () {
  var B = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), p, ctx, r;
  async function open(w, h, inj, qs, o) {
    ctx = await B.newContext(Object.assign({ viewport: { width: w, height: h } }, o || {})); p = await ctx.newPage(); p.errs = []; p.hit = inj ? 0 : 1; p.on('pageerror', function (e) { p.errs.push(e.message); });
    if (inj) await p.route('**/' + inj[0] + '*', function (g) { var f = inj[0] === 'simulation_service.js' ? 'layers/' + inj[0] : 'ui/' + inj[0], t = fs.readFileSync(path.join(ROOT, f), 'utf8'); p.hit = t.split(inj[1]).length - 1; return g.fulfill({ contentType: /css$/.test(f) ? 'text/css' : 'text/javascript', body: t.split(inj[1]).join(inj[2]) }); });
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=hot_full_power' + (qs || '&board=new')); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(500); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(400);
  }
  var wait = function (m) { return p.waitForTimeout(m); }, shut = function () { return ctx.close(); }, M = '[data-mark="2.1.1"]';
  async function lower() { await p.click('#tabbar [data-tab="procedures"]'); await p.click('[data-proc="lower"]'); }
  var name = function (no) { return p.getAttribute('[data-mark="' + no + '"]', 'aria-label'); };

  async function fits(w, h, inj) { await open(w, h, inj); return p.evaluate(async function () { var W = function () { return Math.round(document.querySelector('.right-col').getBoundingClientRect().width); }, a = W(), bad = []; document.querySelector('#tabbar [data-tab="procedures"]').click(); await new Promise(function (d) { setTimeout(d, 400); });
    [].forEach.call(document.querySelectorAll('#tabbar > button'), function (b) { var g = document.createRange(), r = b.getBoundingClientRect(), q; g.selectNodeContents(b); q = g.getBoundingClientRect(); if (b.hidden || !r.width || q.left < r.left - 0.5 || q.right > r.right + 0.5 || q.height > 22) bad.push(b.textContent); }); var t = document.getElementById('tabbar'); return { bad: bad, over: t.scrollWidth - t.clientWidth, was: a, now: W(), n: t.querySelectorAll('[data-tab]').length }; }); }
  var fitOk = function (r) { return !r.bad.length && r.over <= 0 && r.was === r.now && r.n === 4; };
  for (var v of [[1366, 768], [1863, 998], [2391, 1293]]) { r = await fits(v[0], v[1]); ck('FITS ' + v.join('x') + ': four names whole, the panel as wide as before', fitOk(r) && !p.errs.length, [r, p.errs]); await shut(); }
  r = await fits(1366, 768, ['procedures.css', 'padding-left: 3px; padding-right: 3px;', 'padding: 0 60px;']); ck('INJECTED wide keys -> FITS goes red', p.hit === 1 && !fitOk(r), r); await shut();

  async function index(inj) { await open(1863, 998, inj); await p.click('#tabbar [data-tab="procedures"]'); return p.evaluate(function () { return { groups: [].map.call(document.querySelectorAll('.pr-group'), function (e) { return e.textContent; }), first: document.querySelector('.pr-item').getAttribute('data-proc'), quiet: document.querySelectorAll('.pr-item.pr-quiet').length, n: document.querySelectorAll('.pr-item').length }; }); }
  var idx = function (r) { return r.groups.join() === 'Running the plant,Systems,Alarms,Emergencies' && r.first === 'lower' && r.quiet > 0 && r.quiet < r.n; };
  r = await index(); ck('INDEX: four groups, Lower power first at full power, the others quieter', idx(r) && !p.errs.length, r); await p.fill('.pr-find', 'boron'); r = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.pr-item'), function (e) { return e.getAttribute('data-proc'); }).join(); }); ck('INDEX: the search box finds by name', r === 'boron', r); await shut();
  r = await index(['procedures_view.js', 'return fit.indexOf(e.id) >= 0 ? 0 : e.walk ? 1 : 2;', 'return 0;']); ck('INJECTED no order -> INDEX goes red', p.hit === 1 && !idx(r), r); await shut();

  /* the plant and the clock as they are; what a mark must not touch */
  var still = function () { return p.evaluate(function () { var s = RD.__dev.service(), c = s.assembleSnapshot(); return JSON.stringify([s.simTime, s.running, s.timeAcceleration, c.control_state, c.true_state.power_pct, document.querySelector('.cc-tab[aria-selected="true"]') && document.querySelector('.cc-tab[aria-selected="true"]').textContent]); }); };
  async function mark(inj, o) {
    await open(1863, 998, inj, null, o); var q = {}; await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); window.CMD = []; var h = s.handleCommand; s.handleCommand = function (c) { CMD.push(c.action); return h.apply(s, arguments); }; }); q.before = await still(); await lower();
    await p.click('[data-line="2.1.1"] .pr-t'); await p.click('[data-line="2.1.1"] .pr-no'); q.words = await name('2.1.1'); q.a = []; for (var i = 0; i < 3; i++) { await p.click(M); q.a.push(await name('2.1.1') + '/' + await p.evaluate(function (m) { return [document.querySelectorAll(m + ' circle').length, document.querySelectorAll(m + ' path').length].join(''); }, M)); }
    await p.focus(M); await p.keyboard.press('Space'); q.space = await name('2.1.1'); await p.click('[data-mark="2.2.2"]'); q.two = await p.evaluate(function () { return document.querySelectorAll('.pr-mark circle').length; }); q.size = await p.evaluate(function () { return [].reduce.call(document.querySelectorAll('.pr-mark'), function (a, e) { var r = e.getBoundingClientRect(); return Math.min(a, r.width, r.height); }, 999); });
    await p.hover('[data-line="2.2.2"]'); await wait(150); q.glow = await p.evaluate(function () { return document.querySelectorAll('.hl-glow').length; }); await p.hover('.pr-title'); q.after = await still(); q.cmd = await p.evaluate(function () { return CMD; });
    await p.click(M); q.goal = await p.textContent('[data-goal="2.1"] .pr-alld'); q.count = await p.textContent('.pr-count'); await p.click('.pr-back'); q.index = await p.textContent('[data-proc="lower"] i'); await p.click('[data-proc="lower"]'); await p.click('.pr-clear'); q.cleared = await p.evaluate(function () { return [document.querySelectorAll('.pr-mark circle').length, document.querySelector('.pr-clear').hidden]; }); return q;
  }
  var three = function (q) { return q.a.join() === '2.1.1 started/10,2.1.1 done/11,2.1.1 not started/00' && q.words === '2.1.1 not started' && q.space === '2.1.1 started' && q.two === 2; }, quiet = function (q) { return q.before === q.after && !q.cmd.length && q.glow > 0; };
  r = await mark(); ck('MARK: circle, X, none; the words and the number do nothing; Space steps it; two circles at once', three(r) && !p.errs.length, [r.a, r.words, r.space, r.two, p.errs]); ck('MARK: at least 24 px each way', r.size >= 24, r.size); ck('MARK: a goal is done when its actions are; the index counts; Clear all marks clears', r.goal === 'Done' && /^1 of \d+ done$/.test(r.count) && r.index === r.count && r.cleared[0] === 0 && r.cleared[1], [r.goal, r.count, r.index, r.cleared]);
  ck('QUIET: opening, marking and pointing send no command and leave clock, plant and control tabs as they were; the control named is outlined', quiet(r), [r.cmd, r.glow, r.before === r.after]); await shut();
  r = await mark(['procedures_view.js', "var r = mk('div', 'pr-line pr-' + (l.kind || 'cond'));", "var r = mk('div', 'pr-line pr-' + (l.kind || 'cond')); r.addEventListener('click', function (e) { if (!e.target.closest('.pr-mark')) r.querySelector('.pr-mark').click(); });"]); ck('INJECTED the words set the mark too -> MARK goes red', p.hit === 1 && !three(r), r.words); await shut();
  r = await mark(['procedures_view.js', 'P.step(all(), proc, l.no); had', "P.step(all(), proc, l.no); H.service().handleCommand({ action: 'set_speed', value: 10 }); had"]); ck('INJECTED a mark turns the clock -> QUIET goes red', p.hit === 1 && !quiet(r), r.cmd); await shut();
  await open(1000, 900, null, null, { hasTouch: true, isMobile: true, screen: { width: 1000, height: 900 } }); if (await p.isVisible('#tabbar [data-tab="procedures"]')) { await p.tap('#tabbar [data-tab="procedures"]'); await p.tap('[data-proc="lower"]'); r = await p.evaluate(function () { var e = [].reduce.call(document.querySelectorAll('.pr-mark'), function (a, e) { var r = e.getBoundingClientRect(); return Math.min(a, r.width, r.height); }, 999); return [e, getComputedStyle(document.querySelector('.pr-spot')).opacity]; }); ck('MARK on a touch screen: 44 px, the empty place in sight', r[0] >= 44 && +r[1] > 0.3, r); } else ck('MARK on a touch screen: 44 px', false, 'the tab is not there'); await shut();

  async function save(inj) {
    await open(1863, 998, inj); await lower(); await p.click(M); await p.click(M); await p.click('[data-mark="2.2.2"]'); await p.click('#tabbar [data-tab="indications"]'); await p.click('#tabbar [data-tab="procedures"]'); var q = { tab: [await name('2.1.1'), await name('2.2.2')] };
    q.load = await p.evaluate(async function () { var s = RD.__dev.service(), f = JSON.parse(JSON.stringify(s.saveState())); s.procMarks = null; await new Promise(function (d) { setTimeout(d, 500); }); var none = document.querySelector('[data-mark="2.1.1"]').getAttribute('aria-label'); s.loadState(f); s.running = true; await new Promise(function (d) { setTimeout(d, 700); }); return [none, document.querySelector('[data-mark="2.1.1"]').getAttribute('aria-label')]; });
    q.back = await p.evaluate(function () { var s = RD.__dev.service(), was = JSON.stringify(s.procMarks), f = JSON.parse(JSON.stringify(s.saveState())); f.metadata.proc_marks = undefined; s._restore(f, false, false, false); return was === JSON.stringify(s.procMarks) && was.length > 5; });   // _restore without a new history is what every Rewind does
    q.old = await p.evaluate(function () { var s = RD.__dev.service(), f = JSON.parse(JSON.stringify(s.saveState())); delete f.metadata.proc_marks; var a = s.loadState(f); return [a && a.type, s.procMarks]; }); await p.evaluate(function () { var s = RD.__dev.service(); s.procMarks = { lower: { of: 1, m: {} } }; s.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); }); q.fresh = await p.evaluate(function () { return RD.__dev.service().procMarks; }); return q;
  }
  var kept = function (q) { return q.tab.join() === '2.1.1 done,2.2.2 started' && q.load.join() === '2.1.1 not started,2.1.1 done' && q.back && q.old[0] !== 'error' && !q.old[1] && !q.fresh; };
  r = await save(); ck('SAVE: kept when the tab closes, in a save and through a Rewind; an old save and a new plant have none', kept(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await save(['simulation_service.js', 'this.procMarks = m.proc_marks && ', 'this.procMarks = false && ']); ck('INJECTED a load leaves them out -> SAVE goes red', p.hit === 1 && !kept(r), r.load); await shut();
  r = await save(['simulation_service.js', "    this.procMarks = null;   // the player's", "    // the player's"]); ck('INJECTED a new plant keeps them -> SAVE goes red', p.hit === 1 && !kept(r), r.fresh); await shut();

  async function live(inj) {
    await open(1863, 998, inj); await lower(); var S = function () { return p.evaluate(function () { return { ok: document.querySelectorAll('.pr-ok').length, un: document.querySelectorAll('.pr-un').length, first: document.querySelector('.pr-help').textContent, read: document.querySelector('.pr-live').textContent, walk: document.querySelector('.pr-walk').textContent }; }); }, q = { full: await S() };
    await p.evaluate(function () { var s = RD.__dev.service(); s.handleCommand({ action: 'scram' }); s.handleCommand({ action: 'scram' }); }); await wait(4000); q.off = await S(); if (/Cool the plant down/.test(q.off.first)) { await p.click('.pr-help .pr-link'); q.to = await p.textContent('.pr-title'); } return q;
  }
  var lv = function (q) { return q.full.un === 0 && q.full.ok === 5 && /100/.test(q.full.read) && /your plant as it is now/.test(q.full.walk) && q.off.un > 0 && /already shut down/.test(q.off.first) && /Loads its own start/.test(q.off.walk) && q.to === 'Cool the plant down'; };
  r = await live(); ck('LIVE: all five hold at full power; after a trip the first says the reactor is already shut down and leads to Cool the plant down', lv(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await live(['procedures.js', "{ p: 'scrammed', op: '>', v: 0 }, ", '']); ck('INJECTED only the power tells that the reactor is off -> LIVE goes red', p.hit === 1 && !lv(r), r.off); await shut();
  r = await live(['procedures_view.js', 'if (proc) live(); else if', 'if (proc) ; else if']); ck('INJECTED the conditions are read once -> LIVE goes red', p.hit === 1 && !lv(r), r.off); await shut();

  async function walk(inj) {
    await open(1863, 998, inj); await lower(); await p.click(M); var q = {}, T = function () { return p.evaluate(function () { var c = (RD.__dev.service().instructor.checklist || {}); return [c.procedure_id || null, document.querySelector('#tabbar button.on').getAttribute('data-tab'), RD.__dev.service().simTime > 100, JSON.stringify(RD.__dev.service().procMarks && RD.__dev.service().procMarks.lower && RD.__dev.service().procMarks.lower.m)].join(' '); }); };
    await p.evaluate(function () { var s = RD.__dev.service(); s.simTime += 0; var n = 0; s.running = true; s.timeAcceleration = 60; while (s.simTime < 120 && n++ < 500) s.tick(); s.timeAcceleration = 1; }); await wait(300);
    await p.click('.pr-go'); await wait(600); q.own = await T(); await p.click('#tabbar [data-tab="procedures"]'); q.runs = await p.textContent('.pr-walk'); q.read = await p.isVisible('[data-line="2.3.1"]'); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'stop_checklist' }); }); await p.click('#tabbar [data-tab="instructor"]'); await wait(200);
    await p.evaluate(function () { document.querySelector('#tabbar [data-tab="procedures"]').click(); }); await wait(300); await p.click('.pr-go'); await wait(500); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'stop_checklist' }); }); await wait(700); q.back = await T(); q.title = await p.textContent('.pr-title');
    if (!/ procedures /.test(q.back)) return q; await p.click('.pr-walk .pr-link'); q.asks = await p.textContent('.pr-walk'); q.wait = await T(); await p.click('.pr-walk .pr-go'); await wait(900); q.fresh = await T(); return q;
  }
  var wk = function (q) { var m = '{"2.1.1":1}'; return q.own === 'pwr_lower_power instructor true ' + m && /is running/.test(q.runs) && q.read && q.back === ' procedures true ' + m && q.title === 'Lower power' && /replaces your plant/.test(q.asks) && q.wait === q.back && !!q.fresh && q.fresh === 'pwr_lower_power instructor false ' + m; };
  r = await walk(); ck('WALK: on the plant as it stands; readable beside it; at its end back at the procedure; its own start only after one question; the marks stay', wk(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await walk(['procedures_view.js', 'H.service().procMarks = keep;', '']); ck('INJECTED its own start takes the marks -> WALK goes red', p.hit === 1 && !wk(r), r.fresh); await shut();
  r = await walk(['procedures_view.js', "H.tab('procedures'); } } }", '} } }']); ck('INJECTED nobody leads back -> WALK goes red', p.hit === 1 && !wk(r), r.back); await shut();

  /* the question before the plant is replaced: a held key and a doubled Enter answer nothing (review, 2026-12-28) */
  async function enter(inj, first) {
    await open(1863, 998, inj); await lower(); var P0 = function () { return p.evaluate(function () { var s = RD.__dev.service(); return [s.timelineEpoch, !!s.instructor.checklist, /replaces your plant/.test(document.querySelector('.pr-walk').textContent)].join(); }); }, q = { was: await P0() }, down = function (rep) { return p.evaluate(function (rep) { var e = document.activeElement, k = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat: rep }); if (e.dispatchEvent(k) && e.tagName === 'BUTTON') e.click(); }, rep); };
    var at = first || '.pr-walk .pr-link'; await p.focus(at); await down(false); for (var i = 0; i < 6; i++) await down(true); q.held = await P0(); q.focus = await p.evaluate(function () { return document.activeElement.tagName; }); await p.keyboard.press('Enter'); q.twice = await P0(); return q;
  }
  var ent = function (q) { var e = q.was.split(',')[0]; return q.held === e + ',false,true' && q.twice === q.held && q.focus === 'P'; };
  r = await enter(); ck('ENTER: held down or pressed twice, it asks and replaces nothing; the question has the focus', ent(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await enter(['procedures_view.js', 'Q.focus({ preventScroll: true }); return; }', "b.querySelector('.pr-go').focus({ preventScroll: true }); return; }"]); ck('INJECTED the focus goes to "Replace my plant" -> ENTER goes red', p.hit === 1 && !ent(r), r); await shut();

  /* a Rewind on a paused plant, by the real button: the conditions and the advice are those of the moment now shown */
  async function paused(inj) {
    await open(1863, 998, inj); await p.evaluate(function () { var s = RD.__dev.service(), n = 0; s.timeAcceleration = 60; s.running = true; while (s.simTime < 700 && n++ < 3000) s.tick(); s.timeAcceleration = 1; s.handleCommand({ action: 'scram' }); s.handleCommand({ action: 'scram' }); n = 0; while (s.simTime < 760 && n++ < 3000) s.tick(); });
    await lower(); await wait(1500); var S = function () { return p.evaluate(function () { return [document.querySelectorAll('.pr-un').length, /your plant as it is now/.test(document.querySelector('.pr-walk').textContent), RD.__dev.service().running]; }); }, q = { off: await S() };
    await p.evaluate(function () { RD.__dev.service().running = false; }); await wait(300); q.t0 = await p.evaluate(function () { return RD.__dev.service().simTime; }); await p.locator('button:visible', { hasText: 'Rewind' }).first().click(); await wait(500); r = await p.evaluate(function () { var r = document.querySelector('.strip-chart .chart-plot, .chart-plot').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); await p.mouse.click(r[0] + r[2] * 0.03, r[1] + r[3] * 0.5); await wait(700); q.t1 = await p.evaluate(function () { return RD.__dev.service().simTime; }); q.back = await S(); return q;
  }
  var pz = function (q) { return q.off[0] > 0 && !q.off[1] && q.t1 < q.t0 && q.back[0] === 0 && q.back[1] && q.back[2] === false; };
  r = await paused(); ck('PAUSED: a Rewind on a plant that stands still shows the conditions of that moment', pz(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await paused(['procedures_view.js', '|| last.metadata.sim_time < z.t || last.metadata.running === false', '']); ck('INJECTED only a second of the clock counts -> PAUSED goes red', p.hit === 1 && !pz(r), r); await shut();

  /* another plant while the walkthrough runs is no end of it; a broken list of marks in a save is ignored */
  async function other(inj) {
    await open(1863, 998, inj); await lower(); await p.click('.pr-go'); await wait(600); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); }); await wait(700); var q = { tab: await p.getAttribute('#tabbar button.on', 'data-tab') };
    q.bad = await p.evaluate(function () { var s = RD.__dev.service(), f = JSON.parse(JSON.stringify(s.saveState())); return ['x', 7, [1]].map(function (v) { f.metadata.proc_marks = v; s.loadState(f); return s.procMarks; }); }); return q;
  }
  var ot = function (q) { return q.tab === 'instructor' && q.bad.every(function (x) { return x === null; }); };
  r = await other(); ck('OTHER: a new plant does not lead back to the procedure; a save whose marks are no list is loaded without them', ot(r) && !p.errs.length, [r, p.errs]); await shut();
  r = await other(['procedures_view.js', 's.metadata.timeline_epoch === walking.epoch && ', '']); ck('INJECTED any end leads back -> OTHER goes red', p.hit === 1 && !ot(r), r); await shut();
  r = await other(['simulation_service.js', "m.proc_marks && typeof m.proc_marks === 'object' && !Array.isArray(m.proc_marks) ?", 'm.proc_marks ?']); ck('INJECTED any value is taken -> OTHER goes red', p.hit === 1 && !ot(r), r); await shut();

  for (var o of [['the classic board', 1366, 768, '&board=old', {}], ['a phone', 393, 852, '&board=new', { hasTouch: true, isMobile: true }]]) { await open(o[1], o[2], null, o[3], o[4]); r = await p.evaluate(function () { var t = document.querySelector('#tabbar [data-tab="procedures"]'); return !!t && !!t.getClientRects().length; }); ck('OLD: ' + o[0] + ' has no Procedures tab', !r && !p.errs.length, [r, p.errs]); await shut(); }
  await B.close(); console.log('\n' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error('FAIL ' + e.stack); process.exit(1); });
