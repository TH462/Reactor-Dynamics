/* The tabs "Primary" and "Inventory" are "Primary pressure" and "Primary inventory" since 1.12 (owner, 2026-12-26). Renames them in every text that sends a player to a tab, and only there.
 * Runs any number of times: what has the new name is left alone. After a merge that brings old texts back: node tools/rename_tabs_1_12.js, then node tools/pack_manuals.js. --check writes nothing and exits 1 if something is left. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), check = process.argv.indexOf('--check') > 0, left = 0;
var NEW = { Primary: 'Primary pressure', Inventory: 'Primary inventory' };
var RULES = [
  [/(?<!Primary )(\*\*|<b>)?\b(Primary|Inventory)\b(\*\*|<\/b>)?(?= tabs?\b)/g, function (m, a, n, b) { return (a || '') + NEW[n] + (b || ''); }],   // "Inventory tab", "**Primary** tab"
  [/\btab: '(Primary|Inventory)'/g, function (m, n) { return "tab: '" + NEW[n] + "'"; }],   // a step's own tab, for the phone's line
  [/^(\s+)Primary: (\/.*), Inventory: (?=\/)/gm, function (m, a, b) { return a + "'Primary pressure': " + b + ", 'Primary inventory': "; }]   // RD.CklShort.ON_TAB
];
var FILES = ['ui/manual_procedures.js', 'ui/app.js', 'ui/shell.html', 'ui/lesson_view.js', 'ui/diagram/board/pwr_board_inspect.js', 'ui/diagram/board/pwr_board_wiring.js'];
['scenarios', 'layers', 'Manuals'].forEach(function (d) { (function walk(q) { fs.readdirSync(path.join(ROOT, q), { withFileTypes: true }).forEach(function (e) { var f = q + '/' + e.name; if (e.isDirectory()) walk(f); else if (/\.(js|md)$/.test(f) && !/REVISION_HISTORY/.test(f)) FILES.push(f); }); })(d); });
FILES.forEach(function (f) {
  var p = path.join(ROOT, f); if (!fs.existsSync(p)) return; var s = fs.readFileSync(p, 'utf8'), n = 0, o = s;
  RULES.forEach(function (r) { o = o.replace(r[0], function () { n++; return r[1].apply(null, arguments); }); });
  if (o !== s) { left += n; console.log((check ? 'old names in ' : 'renamed in ') + f + ': ' + n); if (!check) fs.writeFileSync(p, o); }
});
if (check && left) process.exit(1); console.log(left + (check ? ' old names' : ' renamed'));
