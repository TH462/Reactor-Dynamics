/* brand_mark.js: the logo, drawn once and written everywhere it stands (owner, 2026-12-30: "I like c1 the best so far", "1 is still the best").
 *
 *   node tools/brand_mark.js          write it into the pages, the two style sheets, build_manuals.js and make_portable.js
 *   node tools/brand_mark.js --png    also draw the two app icons (needs playwright)
 *
 * MARK is the reactor vessel of the diagram: two rods, three fuel bars, hot water above cold, the blue glow. TAB is the same vessel for 16 px: one rod, no glow.
 * The pages carry <span class="rd-mark">; the drawing is a data: URI in the style sheet, so file:// and the single-file download need nothing else. run_brand_mark.js holds every copy to this file. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var STEEL = '#c9d5de', INK = '#0d1217', FUEL = '#fff3d0', V = 'M23 34a27 24 0 0 1 54 0V69a27 21 0 0 1-54 0z';
function bar(x, y, w, h, c, r) { return "<rect x='" + x + "' y='" + y + "' width='" + w + "' height='" + h + "' rx='" + r + "' fill='" + c + "'/>"; }
var WATER = "<linearGradient id='w' gradientUnits='userSpaceOnUse' x1='0' y1='12' x2='0' y2='92'><stop offset='.1' stop-color='#ec8f2d'/><stop offset='.5' stop-color='#f4d64e'/><stop offset='.85' stop-color='#3fb35c'/></linearGradient>";
var GLOW = "<radialGradient id='h'><stop offset='.5' stop-color='#2e9bff'/><stop offset='.72' stop-color='#1f7df8' stop-opacity='.55'/><stop offset='1' stop-color='#1b6bf5' stop-opacity='0'/></radialGradient>";
function vessel(w) { return "<path d='" + V + "' fill='url(#w)' stroke='" + STEEL + "' stroke-width='" + w + "'/>"; }
function svg(body) { return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>" + body + '</svg>'; }
var MARK = svg('<defs>' + WATER + GLOW + "</defs><circle cx='50' cy='50' r='50' fill='url(#h)'/>" + vessel(7) + [31.5, 45.75, 60].map(function (x) { return bar(x, 50, 8.5, 25, FUEL, 2); }).join('') +
  [[39.4, 55], [53.6, 44]].map(function (r) { return bar(r[0], 3, 7, r[1], INK, 3) + bar(r[0] - 1, 0, 9, 11, STEEL, 3); }).join(''));
var TAB = svg('<defs>' + WATER + '</defs>' + vessel(9) + bar(32, 50, 12, 25, FUEL, 3) + bar(56, 50, 12, 25, FUEL, 3) + bar(45.5, 1, 9, 57, INK, 3) + bar(44.5, 0, 11, 11, STEEL, 3));
function uri(s) { return 'data:image/svg+xml,' + s.replace(/[<>#%]/g, encodeURIComponent); }
var ICON = '<link rel="icon" href="' + uri(TAB) + '">', SPAN = '<span class="rd-mark" aria-hidden="true"></span>';
/* base64 in the style sheets: run_portable.js reads every url( there, and the drawing has two of its own */
var CSS = '.rd-mark { background: url("data:image/svg+xml;base64,' + Buffer.from(MARK).toString('base64') + '") center / contain no-repeat; }   /* written by tools/brand_mark.js */';
var PAGES = fs.readdirSync(ROOT).filter(function (f) { return /\.html$/.test(f) && !/^test_/.test(f) && /class="brand"/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')); });
var ICON_RE = /<link rel="icon" href="data:[^"]*">/, CSS_RE = /^\.rd-mark \{ background: url\(.*$/m;
module.exports = { MARK: MARK, TAB: TAB, ICON: ICON, SPAN: SPAN, CSS: CSS, PAGES: PAGES, ICON_RE: ICON_RE, CSS_RE: CSS_RE, svg: svg };
if (require.main === module) {
  var edit = function (f, fn) { var p = path.join(ROOT, f), a = fs.readFileSync(p, 'utf8'), b = fn(a); if (a !== b) { fs.writeFileSync(p, b); console.log('wrote ' + f); } };
  PAGES.concat(['site/build_manuals.js', 'ui/shell.html']).forEach(function (f) { edit(f, function (t) { return t.replace(ICON_RE, function () { return ICON; }).replace(/Reactor⚛️Dynamics<\/a>/g, function () { return 'Reactor' + SPAN + 'Dynamics</a>'; }); }); });
  ['site/site.css', 'ui/shell.css'].forEach(function (f) { edit(f, function (t) { return t.replace(CSS_RE, function () { return CSS; }); }); });
  if (process.argv.indexOf('--png') > 0) (async function () {
    var b = await require('playwright').chromium.launch();
    for (var n of [180, 512]) { var p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent('<body style="margin:0;background:#05090d;display:grid;place-items:center;height:100vh"><div style="width:84%;height:84%">' + MARK + '</div>'); await p.screenshot({ path: path.join(ROOT, 'site', 'app-icon-' + n + '.png') }); }
    await b.close(); console.log('wrote the two app icons');
  })();
}
