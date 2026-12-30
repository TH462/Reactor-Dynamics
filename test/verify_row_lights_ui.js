/* verify_row_lights_ui.js: what the owner's playtest of 2026-12-29 found on the new board's highlights and control panel (his numbers 2, 4, 5, 7, 8, 14, 18).
 * ROWS: every row of every accident list lights something; a row that names a machine lights it with its pipes, and, where the row is the player's action, its key and the tab of its key (a row of what the plant does by itself: test/verify_board_parts_ui.js). RING: the cyan ring of every control the texts can name lies on that control,
 * has its corner and stays inside the gap to the next key: every label of the board, four windows, both engines. TAG: the auxiliary feed valve's key stays on its card. CHARGING: the measured flow. SPEED: 25x.
 * Each has the fix taken out of the source once (INJECTED).   Run: node test/verify_row_lights_ui.js */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), PW = require('playwright'), pass = 0, fail = 0, BR = {};
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + '   (' + JSON.stringify(d).slice(0, 500) + ')'); }
async function open(eng, w, h, o) {
  o = o || {}; var ctx = await BR[eng].newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 }), p = await ctx.newPage(); p.hit = 1; p.errs = []; p.on('pageerror', function (e) { if (!/ResizeObserver/.test(e.message)) p.errs.push(e.message); });
  if (o.inj) { p.hit = 0; await p.route('**/' + path.basename(o.inj[0]) + '*', function (g) { var t = fs.readFileSync(path.join(ROOT, 'ui', o.inj[0]), 'utf8'); p.hit = t.split(o.inj[1]).length - 1; return g.fulfill({ contentType: /css$/.test(o.inj[0]) ? 'text/css' : 'text/javascript', body: t.split(o.inj[1]).join(o.inj[2]) }); }); }
  await p.goto('file://' + path.join(ROOT, 'ui/shell.html') + '?engine=pwr2&dev=1&init=hot_full_power&board=' + (o.board || 'new')); await p.waitForTimeout(1800);
  if (o.start) { if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn'); await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="' + o.start + '"]'); await p.waitForTimeout(400); if (await p.isVisible('#missionStart')) await p.click('#missionStart'); await p.waitForSelector('[data-sl-row]'); await p.waitForTimeout(700); }
  else if (await p.isVisible('#missionClose')) await p.click('#missionClose').catch(function () {});
  await p.evaluate(function () { RD.__dev.service().stop(); }); await p.mouse.move(2, 2); await p.waitForTimeout(250); return p;
}
/* ---- ROWS ---- */
/* GitHub has Chromium alone: there the checks for Safari's engine run in Chromium, and the log says so. RD_NO_WEBKIT=1 tries it here */
async function safari(PW) { if (!process.env.RD_NO_WEBKIT && require('fs').existsSync(PW.webkit.executablePath())) return PW.webkit.launch(); console.log("SKIPPED  WebKit is not installed here: the checks named Safari's engine or webkit run in Chromium"); return PW.chromium.launch({ args: ['--mute-audio'] }); }
async function rows(eng, start, tab, o) {
  var p = await open(eng, 1728, 1000, Object.assign({ start: start }, o)); if (tab) await p.evaluate(function (t) { RD.BoardCards.show(t); }, tab);
  var r = await p.evaluate(async function (id) {
    var all = [], out = []; RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (q) { all = all.concat(q.rows); });
    for (var i = 0; i < all.length; i++) {
      var e = document.querySelector('[data-sl-row="' + i + '"]'); e.hidden = false; e.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await new Promise(function (d) { setTimeout(d, 140); });
      var q = function (s) { return [].slice.call(document.querySelectorAll(s)); };
      out.push({ i: i, act: !!(all[i][3] || {}).act, t: all[i][1].slice(0, 34), hl: (all[i][3] || {}).hl || [], mach: q('.bd-aura.lit[data-focus-item]').map(function (x) { return x.getAttribute('data-focus-item'); }), pipes: q('.cc-soft-row polyline[data-hit]').map(function (x) { return x.getAttribute('data-hit'); }), keys: q('.cc-panel .cc-tile .ckl-glow').map(function (x) { return x.closest('[data-item]').getAttribute('data-item'); }).concat(q('.pp-ask').map(function (x) { return x.getAttribute('data-item'); })),
        marks: q('.cc-guide').length + q('.ckl-glow').filter(function (x) { return x.getClientRects().length; }).length, tabs: q('.cc-want3').map(function (x) { return [x.textContent, getComputedStyle(x).backgroundColor, x.classList.contains('cc-sel') ? 'open' : '']; }), h2: !!document.querySelector('.cc-guide[data-tag="=h2"], .pp-li.cc-guide'), alarm: q('#alarmStack.ckl-glow, #alarmStack .ckl-glow').length });
    }
    document.querySelector('[data-sl-row]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); document.body.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return out;
  }, start); var hit = p.hit, errs = p.errs; await p.context().close(); return { r: r, hit: hit, errs: errs };
}
var CY = 'rgb(90, 240, 255)', PRESS = / — (Start|Stop|On|Off|OPEN|Auto|Manual|Block Valve|Withdraw|Latch)$|^PORV Block Valve$|^MSIV$|^SG Feed|Setpoint$|^Load Rate$/, MACHINE = /^(ECCS|HPI|AFW|Feed Pump|Reactor Coolant Pumps|Relief Valve|PORV Block|MSIV|RCP — |ECCS — |AFW — |Letdown — |Accumulator|ADV)/;
function rowsBad(o) {
  var b = []; o.r.forEach(function (x) { if (!x.hl.length) return; if (!x.mach.length && !x.pipes.length && !x.marks && !x.keys.length) b.push(x.i + ' lights nothing'); if (x.hl.some(function (l) { return MACHINE.test(l); }) && !x.pipes.length) b.push(x.i + ' no pipe: ' + x.t); if (x.act && x.hl.some(function (l) { return PRESS.test(l); }) && (!x.tabs.length || x.tabs.some(function (t) { return t[1] !== CY; }))) b.push(x.i + ' tab: ' + x.t); }); return b.concat(o.errs);
}
var eccs = function (o) { var x = o.r[3]; return x.mach.indexOf('imrobnzlha1') >= 0 && x.pipes.indexOf('pvSiOut') >= 0 && x.pipes.indexOf('pms3ytv6lm2') >= 0; };
var h2row = function (o) { var x = o.r[16]; return x.alarm === 1 && x.h2 && x.mach.indexOf('imrobpq4a70') >= 0 && x.mach.indexOf('imrppb3kuav') >= 0 && x.keys.indexOf('bdVlvBlock') >= 0 && x.keys.indexOf('imrsjy1m9g') >= 0; };
/* ---- RING ---- */
async function ring(eng, w, h, inj) {
  var p = await open(eng, w, h, { inj: inj }), r = await p.evaluate(async function () {
    var out = { n: 0, bad: [], never: [] }, seen = {}, phone = innerWidth < 500, wait = function (m) { return new Promise(function (d) { setTimeout(d, m); }); };
    for (var l of RD.PwrBoard.highlightLabels) {
      var e = RD.PwrBoard.revealControl(l), t = e && e.closest('[data-item]'), id = t && t.getAttribute('data-item'); if (!id || seen[id] || !t.closest(phone ? '.cc-tile' : '.pp-col .cc-tile')) continue; seen[id] = 1; e.classList.add('ckl-glow');
      for (var k of Object.keys(phone ? { reactor: 1, primary: 1, inventory: 1, containment: 1, secondary: 1, turbine: 1, emergency: 1 } : RD.BoardCol.TABS)) { if (t.getBoundingClientRect().width) break; RD.BoardCards.show(k); }
      await wait(30); var K = [].filter.call(t.querySelectorAll('button, .bd-num-frame'), function (x) { return x.getClientRects().length; }), q = K.length === 1 ? K[0] : t, a = q.getBoundingClientRect(), g = e.getBoundingClientRect(); if (!a.width) { out.never.push(l); e.classList.remove('ckl-glow'); continue; }
      var c = getComputedStyle(e), d = [a.left - g.left, a.top - g.top, g.right - a.right, g.bottom - a.bottom], even = Math.max(Math.abs(d[0] - d[2]), Math.abs(d[1] - d[3])), reach = (c.boxShadow.match(/([\d.]+)px ([\d.]+)px(?=,|$| inset)/g) || []).map(function (s) { var m = s.match(/[\d.]+/g); return +m[0] / 2 + +m[1]; });
      out.n++; if (even > 1.5 || Math.max.apply(0, d.map(Math.abs)) > (phone ? 5 : 1.5)) out.bad.push(l + ' ' + d.map(function (v) { return v.toFixed(1); }).join('/')); if (!phone && K.length === 1 && q.tagName === 'BUTTON' && Math.abs(parseFloat(c.borderTopLeftRadius) - parseFloat(getComputedStyle(q).borderTopLeftRadius)) > 1.5) out.bad.push(l + ' corner ' + c.borderTopLeftRadius + ' on ' + getComputedStyle(q).borderTopLeftRadius); if (!phone && Math.max.apply(0, reach.concat(0)) > 6) out.bad.push(l + ' reaches ' + Math.max.apply(0, reach));
      e.classList.remove('ckl-glow');
    } return out; }); r.hit = p.hit; r.errs = p.errs; await p.context().close(); return r;
}
/* ---- TAG ---- */
async function tag(eng, inj) {
  var p = await open(eng, 1366, 768, { start: 'three_mile_island', inj: inj }), see = function () { return p.evaluate(function () { var t = document.querySelector('.cc-panel [data-item="bdVlvAfw"]'), h = t.querySelector('.bd-tag-held'), b = t.querySelector('.bd-btn'), g = document.querySelector('.bd-maint-tag'), r = h && h.getBoundingClientRect(); return { held: h ? h.textContent : '', size: r ? [Math.round(r.width), h.scrollWidth <= h.clientWidth + 1] : null, title: h ? h.title : '', key: getComputedStyle(b).visibility, word: b.textContent, shown: !!(g && g.classList.contains('bd-tag-shown')) }; }); };
  await p.evaluate(function () { RD.BoardCards.show('steam'); }); await p.waitForTimeout(300); var o = { a: await see() }; if (o.a.held) { await p.click('.cc-panel .bd-tag-held', { force: true }); o.b = await see(); } await p.click('.bd-maint-tag'); await p.evaluate(function () { var s = RD.__dev.service(); s.advanceCycles(1); s._broadcast(s._assembleWithInstructor()); }); await p.waitForTimeout(300); o.c = await see(); o.hit = p.hit; o.errs = p.errs; await p.context().close(); return o;
}
var tagOk = function (o) { return o.a.held === 'TAGGED' && o.a.size[0] > 30 && o.a.size[1] && /Click the tag/.test(o.a.title) && o.a.key === 'hidden' && o.b.shown && o.c.held === '' && o.c.key === 'visible' && o.c.word === 'OPEN' && !o.errs.length; };
/* ---- CHARGING ---- */
async function chg(eng, inj) {
  var p = await open(eng, 1366, 768, { inj: inj }), see = function () { return p.evaluate(function () { var c = document.querySelector('.cc-panel [data-box="chg"]'), f = c.querySelector('.pp-side'), g = document.querySelector('.cc-tag[data-tag="imsgti1p0rm"]'), n = c.querySelector('[data-item="imrpq48hn3t"]'), hit = false; if (!f) return { n: '' }; var a = f.getBoundingClientRect(), b = n.getBoundingClientRect(), k = c.querySelector('[data-item="imrmtg3r8ez"]').getBoundingClientRect(); if (getComputedStyle(n).visibility !== 'hidden') hit = a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom; return { n: f.textContent.trim(), tag: g.querySelector('.cc-n:not(.cc-lab)') ? g.textContent : g.textContent, over: hit || a.bottom - 3 > k.top }; }); };
  await p.evaluate(function () { RD.BoardCards.show('coolant'); }); await p.waitForTimeout(250); var o = { a: await see() }; await p.click('.cc-panel [data-item="imrprbi6ui1"] button'); await p.evaluate(function () { var s = RD.__dev.service(); s.advanceCycles(30); s._broadcast(s._assembleWithInstructor()); }); await p.waitForTimeout(300); o.m = await see(); await p.evaluate(function () { document.querySelector('#unitsSeg [data-units="SI"]').click(); }); await p.waitForTimeout(300); o.si = await see(); o.hit = p.hit; o.errs = p.errs; await p.context().close(); return o;
}
var chgOk = function (o) { var ok = function (q, u) { var m = /^(\d[\d.]*)\s*(.+)$/.exec(q.n); return !!m && m[2] === u && q.tag.replace(/\s/g, '').indexOf(m[1] + u.replace(/\s/g, '')) >= 0 && !q.over; }; return ok(o.a, 'gpm') && ok(o.m, 'gpm') && !/gpm/.test(o.si.n) && /^\d/.test(o.si.n) && !o.si.over && !o.errs.length; };
/* ---- SPEED ---- */
async function speed(eng, w, h, board, inj) {
  var p = await open(eng, w, h, { board: board, inj: inj }); if (w < 500) { await p.evaluate(function () { [].filter.call(document.querySelectorAll('.bp-key'), function (b) { return /\u00d7/.test(b.textContent); })[0].click(); }); await p.waitForTimeout(250); }
  var o = await p.evaluate(function () { var L = [].filter.call(document.querySelectorAll('#speed button'), function (b) { return b.getClientRects().length; }); return { L: L.map(function (b) { return b.textContent; }).join(' '), air: Math.min.apply(0, L.map(function (b) { var r = document.createRange(); r.selectNodeContents(b); return b.getBoundingClientRect().width - r.getBoundingClientRect().width; })), rows: L.filter(function (b) { return Math.abs(b.getBoundingClientRect().top - L[0].getBoundingClientRect().top) > 1; }).length, hints: [300, 600, 750, 1800].map(function (s) { return RD.CklSpeedHint(s).speed; }).join() }; });
  if (w > 500) { o.keys = []; for (var k of ['4', '5', '6', '7']) { await p.keyboard.press(k); await p.waitForTimeout(60); o.keys.push(await p.evaluate(function () { return RD.__dev.service().timeAcceleration; })); } o.keys = o.keys.join(); } else { await p.click('#speed [data-speed="25"]'); o.keys = '' + await p.evaluate(function () { return RD.__dev.service().timeAcceleration; }); }
  o.hit = p.hit; o.errs = p.errs; await p.context().close(); return o;
}
var ALL = '1\u00d7 5\u00d7 10\u00d7 25\u00d7 60\u00d7 600\u00d7 3600\u00d7', spOk = function (o, ph) { return o.L === ALL && o.air >= 5 && !o.rows && o.hints === '10,60,60,60' && (ph ? o.keys === '25' : /^25,60,600,3600$/.test(o.keys)) && !o.errs.length; };
(async function () {
  BR.chromium = await PW.chromium.launch({ args: ['--mute-audio'] }); BR.webkit = await safari(PW); var r, two = function (f) { return Promise.all([f('chromium'), f('webkit')]); };
  r = await two(function (e) { return rows(e, 'three_mile_island', 'emergency'); }); var rp = await two(function (e) { return rows(e, 'three_mile_island', 'coolant'); });   /* both keys of the hydrogen row stand in Primary; a key can be seen lit in the open tab only */
  ['Chromium', "Safari's engine"].forEach(function (n, i) { var b = rowsBad(r[i]); ck(n + ': Three Mile Island, every row lights; a machine with its pipes; the tab of its key is filled cyan, open or not', !b.length && r[i].r.length > 15, b); ck(n + ': the 3 min row lights the injection pump and its pipes', eccs(r[i]), [r[i].r[3].mach, r[i].r[3].pipes]); ck(n + ': the hydrogen row lights the alarm list, the hydrogen reading, the pump, the block valve and both keys', h2row(rp[i]), rp[i].r[16]); });
var q0 = await open('chromium', 1366, 768), ids = await q0.evaluate(function () { return Object.keys(RD.FREE_PLAY_STARTS).filter(function (k) { return RD.FREE_PLAY_STARTS[k].list; }); }); await q0.context().close();
  ck('the other lists are found', ids.length >= 4, ids);
  for (var s of ids) if (s !== 'three_mile_island') { r = await rows('chromium', s); ck(s + ': every row lights; machines with pipes; tabs', !rowsBad(r).length, rowsBad(r)); }
  r = await rows('chromium', 'three_mile_island', 'steam', { inj: ['board_cards.js', 'if (pp()) { row(named);', 'if (pp()) { '] }); ck('INJECTED the machine is left dark -> goes red', r.hit === 1 && !eccs(r) && rowsBad(r).length > 5, [r.hit, rowsBad(r).length]);
  r = await rows('chromium', 'three_mile_island', 'emergency', { inj: ['board_cards.js', "if (hov && TABS[g]) { want[g] = want[g] === 'press' ? 'press' : 'row'; return; }", ''] }); ck('INJECTED the old tab light -> goes red', r.hit === 1 && rowsBad(r).some(function (x) { return / tab: /.test(x); }), [r.hit, rowsBad(r).slice(0, 2)]);
  r = await rows('chromium', 'three_mile_island', 'coolant', { inj: ['highlight_bus.js', "'Containment Hydrogen Alarm'", "'gone'"] }); ck('INJECTED no target for the hydrogen alarm -> goes red', r.hit === 1 && !h2row(r), r.r[16].alarm);
  for (var z of [[1366, 768], [1728, 1000], [2391, 1293], [390, 780]]) { r = await two(function (e) { return ring(e, z[0], z[1]); }); r.forEach(function (q, i) { ck(z.join('x') + ' ' + ['Chromium', "Safari's engine"][i] + ': the ring lies on its control, for every control a text can name', q.n >= (z[0] < 500 ? 40 : 45) && !q.bad.length && !q.errs.length, [q.n, q.bad, q.never]); }); }
  r = await ring('chromium', 1728, 1000, ['diagram/board/pwr_board.js', 'trim = (stage.contains(tile) && ', 'trim = (']); ck('INJECTED the old board\u2019s trim on the panel\u2019s figures -> goes red', r.hit === 1 && r.bad.length >= 2, r.bad);
  r = await ring('chromium', 1728, 1000, ['board_ctl.css', ".pp-col .bd-halo:is(.ckl-glow, .instr-glow", '.pp-col .none:is(.ckl-glow, .instr-glow']); ck('INJECTED the old round corner -> goes red', r.hit === 1 && r.bad.length > 20, r.bad.length);
  r = await two(tag); r.forEach(function (q, i) { ck(['Chromium', "Safari's engine"][i] + ': the auxiliary feed valve keeps its key while the tag hangs; a press on it shows the tag; the tag gone, the key works', tagOk(q), q); });
  r = await tag('chromium', ['diagram/board/pwr_board.js', 'if (key && cards) tagHeld(key, over);', "if (key && cards) key.style.visibility = over ? 'hidden' : '';"]); ck('INJECTED the key is hidden with the tag -> goes red', r.hit === 1 && !tagOk(Object.assign({ b: {} }, r)), r.a);
  r = await two(chg); r.forEach(function (q, i) { ck(['Chromium', "Safari's engine"][i] + ': CHARGING shows the measured flow, in AUTO and by hand beside the number asked for, and in SI', chgOk(q), q); });
  r = await chg('chromium', ['board_col.js', "C(5, '', 'imsgti1p0rm'), ", '']); ck('INJECTED no flow on the card -> goes red', r.hit === 1 && !chgOk(r), r.a);
  for (z of [[1366, 768], [2391, 1293], [390, 780], [360, 740]]) { r = await two(function (e) { return speed(e, z[0], z[1], 'new'); }); r.forEach(function (q, i) { ck(z.join('x') + ' ' + ['Chromium', "Safari's engine"][i] + ': 25x between 10x and 60x, seven keys in one row with air; no walkthrough picks it', spOk(q, z[0] < 500), q); }); }
  r = await speed('chromium', 1366, 768, 'classic'); ck('the older board keeps its six speeds and its keys', r.L === ALL.replace('25\u00d7 ', '') && r.keys === '60,600,3600,3600', r);
  r = await speed('chromium', 1366, 768, 'new', ['app.js', 'v > 0 && v !== BY_HAND', 'v > 0']); ck('INJECTED 25x on the walkthroughs\u2019 ladder -> goes red', r.hit === 1 && !spOk(r), r.hints);
  await BR.chromium.close(); await BR.webkit.close(); console.log('\nverify_row_lights_ui: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.stack); process.exit(1); });
