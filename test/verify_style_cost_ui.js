/*
 * verify_style_cost_ui.js: no style rule has the browser work out the whole page again at every paint.
 *
 * WHY (2026-12-28): `.app.pwr-synoptic.pp-on:has(> .pp-full) > .plant-area` squared one corner of the diagram. `.app` holds the whole page, and the
 * figures under it change at every paint, so each paint worked out the style of about 5,300 elements instead of about 115 (MEASURED here, 2391x1293) and
 * took 391 ms of every second on a slow machine. Nothing on the page looked wrong and no gate watched it. The two rules of that shape are classes now.
 *
 * SUBJECT: every `:has(` rule in every stylesheet the page loaded; the element that carries the `:has()` may hold at most BROAD elements. Its states
 *   (.pp-on, .pv) are not asked for: each class, id or tag of it is looked up alone and the narrowest one counts, so a rule for a state that is not up now is judged too.
 * COST: elements worked out per paint, a COUNT from the browser's own trace and no time, so a busy machine does not move it. The plant is stepped by hand, one paint a step.
 * Both on the new and the old board, on a desktop window and on a phone. The injections put the rule back.
 * Run: node test/verify_style_cost_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
var BROAD = 1500, PER_PAINT = 1000, OLD_RULE = '.app.pwr-synoptic.pp-on:has(> .pp-full) > .plant-area { border-bottom-right-radius: 0; }';
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 420) + ')' : '')); }

function lib() {
  var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
  document.querySelectorAll('.modal-close, [data-mission-dismiss]').forEach(function (b) { b.click(); });
  var m = document.getElementById('missionClose'); if (m && m.offsetWidth) m.click();
  function frame() { return new Promise(function (d) { requestAnimationFrame(function () { setTimeout(d, 0); }); }); }
  window.paints = async function (n) { for (var i = 0; i < n; i++) { s.running = true; s.tick(); s.running = false; await frame(); } };
  function split(t, at) { var o = [''], d = 0; for (var i = 0; i < t.length; i++) { var c = t[i]; if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (!d && at.test(c)) o.push(''); else o[o.length - 1] += c; } return o; }
  function bare(c) { var was; do { was = c; c = c.replace(/\([^()]*\)/g, ''); } while (c !== was); return c.replace(/\[[^\]]*\]/g, ''); }
  function own(c) { return bare(c).replace(/::?[\w-]+/g, '').match(/[.#]?[\w-]+/g); }
  window.subjects = function () {
    var out = [], bad = 0, all = document.styleSheets, n = 0;
    function walk(o, file) {
      [].forEach.call(o.cssRules || [], function (r) {
        if (r.selectorText && /:has\(/.test(r.selectorText)) split(r.selectorText, /,/).forEach(function (one) {
          split(one, /[\s>+~]/).filter(Boolean).forEach(function (c, i, L) {
            if (!/:has\(/.test(c)) return;
            /* the names of the element itself: what stands in brackets says something about it or about others. One without a name stands in the one before it and holds no more than that */
            var names = own(c); if (!names && i && !/[+~]/.test(bare(one))) names = own(L[i - 1]); names = names || ['*']; var least = null;
            names.forEach(function (q) { var e = document.querySelectorAll(q); if (!e.length) return; var k = Math.max.apply(null, [].map.call(e, function (x) { return x.querySelectorAll('*').length; })); if (least == null || k < least) least = k; });
            out.push([least == null ? -1 : least, one.trim(), file]);
          });
        });
        if (r.cssRules) walk(r, file);
      });
    }
    [].forEach.call(all, function (sh) { try { walk(sh, (sh.href || 'page').split('/').pop()); n++; } catch (e) { bad++; } });
    return { sheets: n, unread: bad, rules: out.sort(function (a, b) { return b[0] - a[0]; }) };
  };
}

(async function () {
  var B = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio', '--allow-file-access-from-files'] });
  async function open(phone, qs, css) {
    var x = await B.newContext(phone ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 2391, height: 1293 } }), p = await x.newPage();
    p.errs = []; p.on('pageerror', function (e) { p.errs.push(e.message); });
    if (css) await p.route('**/board_ctl.css*', function (g) { g.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(ROOT, 'ui', 'board_ctl.css'), 'utf8') + '\n' + css }); });   // there from the start: a rule added to a page that stands does not cost the same
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=hot_full_power' + qs); await p.waitForFunction(function () { return window.RD && RD.__dev && RD.__dev.service() && document.querySelector('[data-pipe]'); });
    await p.waitForTimeout(800); await p.evaluate(lib); await p.waitForTimeout(300); return p;
  }
  async function cost(p) {
    await p.evaluate(function () { return paints(5); }); await B.startTracing(p, { categories: ['devtools.timeline'] }); await p.evaluate(function () { return paints(20); });
    var n = 0, k = 0; JSON.parse((await B.stopTracing()).toString()).traceEvents.forEach(function (e) { if (e.name === 'UpdateLayoutTree' && e.ph === 'X') { n += e.args.elementCount || 0; k++; } }); return { perPaint: Math.round(n / 20), passes: k };
  }
  try {
    var views = [['new board', false, '&board=new'], ['old board', false, ''], ['new board on a phone', true, '&board=new'], ['old board on a phone', true, '']];
    for (var i = 0; i < views.length; i++) {
      var v = views[i], p = await open(v[1], v[2]), a = await p.evaluate(function () { return subjects(); }), c = await cost(p);
      await p.evaluate(function () { RD.__dev.cmd({ action: 'scram' }); }); var t = await cost(p);
      ck('SUBJECT ' + v[0] + ': no :has() on an element that holds more than ' + BROAD, !a.unread && a.sheets >= 13 && a.rules.length > 30 && a.rules[0][0] <= BROAD, { sheets: a.sheets, unread: a.unread, rules: a.rules.length, widest: a.rules.slice(0, 3) });
      ck('COST ' + v[0] + ': elements worked out per paint, at rest and after a trip, at most ' + PER_PAINT, c.passes >= 20 && t.passes >= 20 && c.perPaint <= PER_PAINT && t.perPaint <= PER_PAINT && !p.errs.length, { rest: c, trip: t, errs: p.errs });
      await p.context().close();
    }
    p = await open(false, '&board=new', OLD_RULE); a = await p.evaluate(function () { return subjects(); }); c = await cost(p);
    ck('INJECTED the rule of 2026-12-28 back: SUBJECT sees it', a.rules[0][0] > BROAD && /pp-full/.test(a.rules[0][1]), a.rules[0]);
    ck('INJECTED the rule of 2026-12-28 back: COST sees it', c.perPaint > PER_PAINT, c); await p.context().close();
    /* a state that is not up here, and a bare :has(): judged all the same */
    p = await open(false, '', '.app.no-such-state:has(.x) .y { color: red } :has(> .no-such) .z { color: red }'); a = await p.evaluate(function () { return subjects(); });
    ck('INJECTED a state that is not up, and a :has() with no name: both seen', a.rules.filter(function (r) { return r[0] > BROAD && /no-such/.test(r[1]); }).length === 2, a.rules.slice(0, 3)); await p.context().close();
  } catch (e) { ck('ran to its end', false, String(e && e.stack || e)); }
  await B.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
