/* run_brand_mark.js: every copy of the logo is the one tools/brand_mark.js draws (owner, 2026-12-30: "1 is still the best"), on every page with the brand, in the simulator, the online manual and the offline file. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), M = require('../tools/brand_mark.js'), pass = 0, fail = 0;
function rd(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
function ck(n, bad) { bad.length ? fail++ : pass++; console.log((bad.length ? 'FAIL  ' : 'PASS  ') + n + (bad.length ? '   (' + bad.join('; ') + ')' : '')); }
var FILES = M.PAGES.concat(['site/build_manuals.js', 'ui/shell.html']), T = {}; FILES.concat(['site/site.css', 'ui/shell.css', 'tools/make_portable.js']).forEach(function (f) { T[f] = rd(f); });
function icons(t) { return FILES.filter(function (f) { return t[f].split(M.ICON).length !== 2 || (t[f].match(/<link rel="icon"/g) || []).length !== 1; }); }
function marks(t) { return FILES.filter(function (f) { return t[f].split('Reactor' + M.SPAN + 'Dynamics</a>').length !== 2; }); }
function sheets(t) { return ['site/site.css', 'ui/shell.css'].filter(function (f) { return t[f].split(M.CSS).length !== 2 || (t[f].match(/\.rd-mark \{ background/g) || []).length !== 1; }); }
function atoms(t) { return Object.keys(t).filter(function (f) { return /(?:Reactor|>)(?:⚛|&#9883;)|⚛️?<\/text>/.test(t[f]); }); }
function plus(f, a, b) { var o = Object.assign({}, T); o[f] = T[f].replace(a, function () { return b; }); return o[f] === T[f] ? T : o; }
ck('eleven pages of the site carry the brand', M.PAGES.length === 11 ? [] : [String(M.PAGES.length)]);
ck('every page has the tab icon once', icons(T)); ck('every page has the logo between the two words', marks(T)); ck('both style sheets carry the drawing', sheets(T)); ck('no atom is left in a brand or a tab icon', atoms(T));
ck('the drawings are plain shapes and load nothing', [M.MARK, M.TAB].filter(function (s) { return /href|<image|<script|<style|url\((?!#)/.test(s); }));
[['another tab icon on one page', icons(plus('about.html', M.ICON, M.ICON.replace('ec8f2d', 'ff0000')))], ['a page without the logo', marks(plus('legal.html', M.SPAN, ''))], ['another color in the simulator', sheets(plus('ui/shell.css', M.CSS, M.CSS.replace('base64,PHN2', 'base64,PHN3')))], ['the atom back on a page', atoms(plus('index.html', M.SPAN, '⚛️'))]]
  .forEach(function (x) { ck('INJECTED ' + x[0] + ': noticed', x[1].length === 1 ? [] : ['not noticed']); });
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
