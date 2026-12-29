/*
 * verify_side_folds_ui.js: the categories of Indications and Inject Failure fold (owner, 2026-12-28: "add the category folding to the indications and inject failures tabs as well.").
 * FOLD: every category is a button as wide as the list, open at first; a press hides its rows and nothing else, the rest of the plant and the clock stay. SAY: a folded heading says how many rows are under it, a failure that is in,
 * a reading that disagrees with the plant (not where the true values are hidden). KEPT: over a reload, and when the list is built again. STUCK: folded by the heading that stays at the top while its rows scroll, it stays in view.
 * Checks are also run with their part taken out of the source (INJECTED).   node test/verify_side_folds_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 420) + ')' : '')); }
(async function () {
  var B = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  async function run(w, h, qs, inj) {
    var ctx = await B.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage(), q = { errs: [], hit: inj ? 0 : 1 }; p.on('pageerror', function (e) { q.errs.push(e.message); });
    if (inj) await p.route('**/' + inj[0] + '*', function (g) { var t = fs.readFileSync(path.join(ROOT, 'ui', inj[0]), 'utf8'); q.hit = t.split(inj[1]).length - 1; return g.fulfill({ contentType: /css$/.test(inj[0]) ? 'text/css' : 'text/javascript', body: t.split(inj[1]).join(inj[2]) }); });
    var load = async function () { await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=hot_full_power' + qs); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(500); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(300); };
    var tab = function (t) { return p.click('#tabbar [data-tab="' + t + '"]'); }, G = function (k) { return '[data-side-fold="' + k + '"]'; };
    var look = function (box) { return p.evaluate(function (box) { return [].map.call(document.querySelectorAll(box + ' [data-side-fold]'), function (g) { var b = g.querySelector('[data-side-tog]'), r = b.getBoundingClientRect(), R = g.getBoundingClientRect(), rows = [].slice.call(g.querySelectorAll('.num-line, .fail-row')); return { k: g.getAttribute('data-side-fold'), open: b.getAttribute('aria-expanded'), rows: rows.length, seen: rows.filter(function (x) { return x.offsetHeight; }).length, say: g.querySelector('.pr-n').textContent, wide: Math.abs(r.width - R.width) < 2, h: r.height, in: b.scrollWidth <= b.clientWidth + 1 }; }); }, box); };
    await load(); var plant = function () { return p.evaluate(function () { var s = RD.__dev.service(), c = s.assembleSnapshot(); return JSON.stringify([s.simTime, s.running, s.timeAcceleration, c.control_state, c.active_failures.length]); }); }; await p.evaluate(function () { RD.__dev.service().stop(); }); var was = await plant();
    await tab('failures'); q.f0 = await look('#failList'); var F = q.f0[0] && q.f0[0].k; await p.click(G(F) + ' [data-side-tog]'); q.f1 = await look('#failList');
    await tab('indications'); q.i0 = await look('#indicationsList'); var I = q.i0[0] && q.i0[0].k; await p.click(G(I) + ' [data-side-tog]'); q.i1 = await look('#indicationsList'); q.same = was === await plant(); await p.evaluate(function () { RD.__dev.service().start(); });
    q.i1n = await p.evaluate(async function () { var h = document.querySelectorAll('#indicationsList [data-side-tog]')[1], g = h.closest('[data-side-fold]'), n = g.querySelectorAll('.num-line').length; g.querySelectorAll('.diverged').forEach(function (x) { x.classList.remove('diverged'); }); h.click(); var a = g.querySelector('.pr-n').textContent; h.click(); return a === n + ' readings'; });
    /* a failure under a folded heading, and a gauge that stands still while the plant moves on */
    await p.evaluate(function (F) { var s = RD.__dev.service(), id = document.querySelector('[data-side-fold="' + F + '"] .fail-row').id.replace('fail-', ''); s.handleCommand({ action: 'inject_failure', failure_id: id, severity: 0.5 }); }, F); await p.waitForTimeout(1500);
    await p.evaluate(function (I) { document.querySelector('[data-side-fold="' + I + '"] .num-line').classList.add('t'); }, I);
    await tab('failures'); await p.waitForTimeout(600); q.f2 = (await look('#failList'))[0];
    await tab('indications'); await p.waitForTimeout(1200); q.odd = await p.evaluate(function (I) { var g = document.querySelector('[data-side-fold="' + I + '"]'); return { n: g.querySelectorAll('.num-line.diverged').length, say: g.querySelector('.pr-n').textContent }; }, I);
    q.word = await p.evaluate(function (I) { RD.__dev.service().stop(); var g = document.querySelector('[data-side-fold="' + I + '"]'), l = g.querySelectorAll('.num-line'); l.forEach(function (x, i) { x.classList.toggle('diverged', i < 2); }); document.querySelector('#indFilters [data-indfilter="all"]').click(); var a = g.querySelector('.pr-n').textContent; document.querySelector('#indFilters [data-indfilter="paired"]').click(); l.forEach(function (x) { x.classList.remove('diverged'); }); document.querySelector('#indFilters [data-indfilter="paired"]').click(); var b = g.querySelector('.pr-n').textContent, n = g.querySelectorAll('[data-rowtype="paired"]').length; document.querySelector('#indFilters [data-indfilter="all"]').click(); return { two: a, paired: parseInt(b, 10) === n }; }, I);
    /* the third category, scrolled half out, folded by its heading */
    q.stuck = await p.evaluate(async function () { var g = document.querySelectorAll('#indicationsList > .ind-grp')[2], b = g.querySelector('[data-side-tog]'), c = g; while (c && !(c.scrollHeight > c.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(c).overflowY))) c = c.parentElement; g.querySelectorAll('.num-line')[5].scrollIntoView({ block: 'start' }); await new Promise(requestAnimationFrame); b.click(); await new Promise(requestAnimationFrame); var r = b.getBoundingClientRect(), R = c.getBoundingClientRect(); return { top: Math.round(r.top - R.top), in: r.top >= R.top && r.bottom <= R.bottom }; });
    await load(); await tab('indications'); q.i3 = (await look('#indicationsList')).map(function (g) { return g.open; }).join(); await tab('failures'); q.f3 = (await look('#failList')).map(function (g) { return g.open; }).join();
    await p.focus(G(F) + ' [data-side-tog]'); await p.keyboard.press('Enter'); q.key = (await look('#failList'))[0].open; await ctx.close(); return q;
  }
  var all = function (a, f) { return a.length > 3 && a.every(f); };
  var T = {
    FOLD: function (q) { return all(q.f0.concat(q.i0), function (g) { return g.open === 'true' && g.seen === g.rows && g.rows && !g.say && g.wide && g.h >= 24 && g.in; }) && [[q.f0, q.f1], [q.i0, q.i1]].every(function (x) { return x[1][0].open === 'false' && x[1][0].seen === 0 && x[1].slice(1).every(function (g, i) { return g.seen === x[0][i + 1].seen; }); }) && q.same && q.key === 'true'; },
    SAY: function (q) { return parseInt(q.f1[0].say, 10) === q.f1[0].rows && /failures?$/.test(q.f1[0].say) && (parseInt(q.i1[0].say, 10) === q.i1[0].rows && /readings?$/.test(q.i1[0].say) || /^\u26a0 \d+ disagrees?$/.test(q.i1[0].say)) && q.i1n && q.f2.say === '1 injected' && /^\u26a0 2 disagree$/.test(q.word.two) && q.word.paired && (!q.odd.n || /disagree/.test(q.odd.say)); },
    KEPT: function (q) { return /^false,true,false,true/.test(q.i3) && /^false,true,true/.test(q.f3); },
    STUCK: function (q) { return q.stuck.in; }
  };
  var W = await Promise.all([[1366, 768, '&board=new'], [1863, 998, '&board=new'], [1863, 998, '&board=old']].map(function (v) { return run(v[0], v[1], v[2]); }));
  W.forEach(function (q, i) { var n = ['1366x768', '1863x998', '1863x998, the classic board'][i] + ': ';
    ck(n + 'FOLD every category is a button as wide as the list; a press, or Enter, hides its rows alone', T.FOLD(q) && !q.errs.length, T.FOLD(q) ? null : [q.f0[0], q.f1.slice(0, 2), q.i0[0], q.i1.slice(0, 2), q.same, q.key, q.errs]);
    ck(n + 'SAY a folded heading says how many are under it, a failure that is in, readings that disagree', T.SAY(q), [q.f1[0].say, q.f2.say, q.i1[0].say, q.odd, q.word]);
    ck(n + 'KEPT the folds stand after a reload', T.KEPT(q), [q.i3, q.f3]); ck(n + 'STUCK folded by the heading at the top, it stays in view', T.STUCK(q), q.stuck); });
  var J = [['the rows stay in sight', 'FOLD', 'shell.css', '.ind-grp.shut .num-line, .fail-sec.shut .fail-row { display: none; }', ''], ['a failure that is in is not said', 'SAY', 'app.js', "say = odd ? odd + ' injected' : ", 'say = '], ['nothing is kept', 'KEPT', 'app.js', 'localStorage.setItem(SIDE_FOLDS', 'void (SIDE_FOLDS'], ['no scrolling back', 'STUCK', 'app.js', "if (stuck && sideFolds[k]) g.scrollIntoView({ block: 'start' });", '']];
  (await Promise.all(J.map(function (j) { return run(1863, 998, '&board=new', j.slice(2)); }))).forEach(function (q, i) { var j = J[i]; ck('INJECTED ' + j[0] + ' -> ' + j[1] + ' goes red', q.hit === 1 && !T[j[1]](q), [q.hit, j[1] === 'STUCK' ? q.stuck : null]); });
  await B.close(); console.log(pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})();
