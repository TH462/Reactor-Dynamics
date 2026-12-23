/* verify_dashboard_chart.js — the analytics charts (worker/src/charts.js) read by tap, hover and arrow keys in a real
 * browser, at phone and desktop size. BROWSER layer, made-up numbers, no network. --inject=<name> breaks one thing. */
'use strict';
var fs = require('fs'), path = require('path');
var INJECT = (/--inject=([\w-]+)/.exec(process.argv.join(' ')) || [])[1];
var INJ = {
  'no-pointer': ["s.addEventListener('pointermove',pt);s.addEventListener('pointerdown',pt);", ''],
  'no-keys': ["if(d){e.preventDefault();go(at+d);}", ''],
  'runs-past-end': ['Math.min(n-1,i)', 'i'],
  'both-drawings': ['svg.slim { display:none !important; }', ''],
  'table-too-wide': ['.two > details { min-width:0; max-width:100%; } ', ''],
  'cursor-hidden': ["k.setAttribute('visibility','visible');", ''],
};
var pass = 0, fail = 0;
function ck(name, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : '')); }
(async function () {
  var src = fs.readFileSync(path.join(__dirname, '..', 'worker', 'src', 'charts.js'), 'utf8');
  if (INJECT) { if (!INJ[INJECT] || src.indexOf(INJ[INJECT][0]) < 0) throw new Error('blind injection ' + INJECT); src = src.replace(INJ[INJECT][0], INJ[INJECT][1]); }
  src = src.replace("from './render.js'", "from 'data:text/javascript;base64," + Buffer.from("export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/\"/g, '&quot;').replace(/</g, '&lt;');").toString('base64') + "'");
  var C = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  var days = []; for (var i = 1; i <= 30; i++) days.push({ day: '2026-09-' + (i < 10 ? '0' + i : i), partial: i === 30, rel: null, v: [i * 3, i === 9 ? null : i] });
  var page = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:12px">' + C.CHART_CSS + C.trend(days, ['Visits', 'Views'], { dayText: function (d) { return d; }, label: 'x' }) + C.CHART_JS;
  var b = await require('playwright').chromium.launch({ headless: true });
  try {
    for (var v of [['phone', 390, 844, true], ['desktop', 2391, 1293, false]]) {
      var p = await (await b.newContext({ viewport: { width: v[1], height: v[2] }, hasTouch: v[3], isMobile: v[3] })).newPage();
      await p.setContent(page);
      var s = p.locator('svg.tc.' + (v[3] ? 'slim' : 'wide')), read = function () { return p.locator('.read').textContent(); };
      ck(v[0] + ': one of the two drawings shows', await p.locator('svg.tc:visible').count() === 1 && await s.isVisible());
      var last = await read(), bx = await s.boundingBox(), x = bx.x + bx.width * 0.5, y = bx.y + bx.height / 2;
      if (v[3]) await p.touchscreen.tap(x, y); else await p.mouse.move(x, y);
      var a = await read(), n = Number(a.slice(8, 10));
      ck(v[0] + ': ' + (v[3] ? 'a tap' : 'hovering') + ' in the middle reads a middle day with its values', n >= 14 && n <= 17 && a.indexOf('Visits ' + n * 3) > 0, a);
      await s.focus(); await p.keyboard.press('ArrowLeft'); var l = Number((await read()).slice(8, 10)); await p.keyboard.press('ArrowRight');
      ck(v[0] + ': the arrow keys step one day and back', l === n - 1 && await read() === a, l + ' then ' + (await read()).slice(8, 10));
      for (var k = 0; k < 40; k++) await p.keyboard.press('ArrowRight');
      ck(v[0] + ': the last day is the end', await read() === last && /so far today/.test(last));
      ck(v[0] + ': a line marks the day being read', await s.locator('.cur').getAttribute('visibility') === 'visible');
    }
    /* An open day table scrolls inside its box: the page must not go sideways on a phone (review 2026-12-23, 216 px too wide). */
    var wide = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await wide.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>table{display:block;overflow-x:auto;max-width:100%}th,td{white-space:nowrap;padding:6px 10px}</style><body style="margin:12px">'
      + C.CHART_CSS + C.trend(days, ['Website visits', 'Page views', 'Opened the simulator', 'Played'], { dayText: function (d) { return 'Wednesday, ' + d; }, beside: C.fold('How these are counted', 'x') }));
    await wide.evaluate(function () { document.querySelectorAll('details').forEach(function (d) { d.open = true; }); });
    var over = await wide.evaluate(function () { return { page: document.documentElement.scrollWidth - 390, table: document.querySelector('table').scrollWidth }; });
    ck('phone: an open day table wider than the screen does not widen the page', over.page <= 0 && over.table > 390, JSON.stringify(over));
  } finally { await b.close(); }
  console.log((fail ? 'FAIL' : 'PASS') + '  ' + pass + ' passed, ' + fail + ' failed, ' + (pass + fail) + ' checks');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.message); process.exit(2); });
