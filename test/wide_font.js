/* wide_font.js: draws a page in fonts as wide as GitHub's Linux defaults (DejaVu Sans and DejaVu Sans Mono), from its first paint.
 *
 * Players with wide fonts exist, and the gate runs on Linux: rc30 passed on the Mac and failed four layout checks there (run 51362041077).
 * The stand-ins are on every Mac: Verdana (MEASURED 2026-12-23 on this app's text at 13 px semibold: 810.5 px against 811.0 for DejaVu Sans,
 * the Mac's own font 682.3) and Menlo, which has DejaVu Sans Mono's widths. The families the style sheets name first are given these faces,
 * so nothing in the page changes but the font. On Linux the faces are absent and the page keeps its own wide fonts.
 *
 *   await require('./wide_font.js').add(page)          before page.goto; a browser context works too
 *   NODE_OPTIONS="--require <repo>/test/wide_font.js" RD_WIDE_FONT=1 node test/verify_x.js     any other check, unedited */
'use strict';
var face = function (list, reg, bold) { return list.map(function (f) {
  return '@font-face{font-family:"' + f + '";src:local("' + reg + '");font-weight:100 500}@font-face{font-family:"' + f + '";src:local("' + bold + '");font-weight:600 900}'; }).join(''); };
var CSS = face(['Segoe UI', 'Roboto', 'IBM Plex Sans'], 'Verdana', 'Verdana Bold') + face(['Cascadia Mono', 'Cascadia Code', 'Consolas', 'IBM Plex Mono'], 'Menlo Regular', 'Menlo Bold');
/* the sheet goes in as soon as there is a head, before the page's own scripts measure anything */
function put(css) { new MutationObserver(function (m, o) { if (!document.head) return; o.disconnect(); var s = document.createElement('style'); s.id = 'wideFont'; s.textContent = css; document.head.prepend(s); }).observe(document, { childList: true, subtree: true }); }
function add(target) { return target.addInitScript(put, CSS); }
/* is the page really wide? MEASURED: 407 px in the Mac's own font, 473 in Verdana */
function width(page) { return page.evaluate(function () { var e = document.createElement('span'); e.style.cssText = 'position:absolute;white-space:nowrap;font-size:13px;font-weight:600'; e.textContent = 'The steam turns the turbine. OUTPUT reads 100 MW. It is cooled'; document.body.appendChild(e); var w = e.getBoundingClientRect().width; e.remove(); return w; }); }
module.exports = { add: add, width: width, CSS: CSS };
if (process.env.RD_WIDE_FONT) {
  ['playwright', 'playwright-core'].forEach(function (n) {
    var c; try { c = require(n).chromium; } catch (e) { return; }
    var launch = c.launch; if (launch.wide) return;
    c.launch = async function () { var b = await launch.apply(c, arguments);
      ['newPage', 'newContext'].forEach(function (k) { var f = b[k]; b[k] = async function () { var t = await f.apply(b, arguments); await add(t); return t; }; }); return b; };
    c.launch.wide = true;
  });
}
