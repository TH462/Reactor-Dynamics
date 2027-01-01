/* verify_site_layout.js - the PUBLISHED pages, in a browser, at the five widths people use.
 *
 *   node test/verify_site_layout.js [--png=/dir] [--mutate=<name>]
 *
 * run_site_build and run_site_meta read text; nothing opened a page, so a table that pushed a
 * phone sideways or a 3 MB picture was green everywhere. This builds the public site with
 * site/build_site.js and, on every root page and every manual page, asserts:
 *   WIDTH     no sideways scroll at 390, 768, 1024, 1366 and 1600 px, and nothing past the right
 *             edge outside a box that scrolls by itself (a wide manual table)
 *   TAP       at 390 px every link that is not inside a sentence is at least 44 px tall and wide
 *   HEAD      one h1; every img has a non-empty alt
 *   CONTRAST  text against its own background is 4.5:1 or better, at 390 and 1366 px
 *   TESTSITE  the same fit with the test-site banner, pill and preview rows showing
 *   TOC       at 1366 px a contents link shows, or shows after a click where ::details-content is unknown
 *   FLAGS     the released home page never lists a preview row, even when site/flags.js does not load
 *   FIGURE    the hero caption is the one for the picture that width gets
 *   FILES     nothing the page asks for is missing (srcset is invisible to the build's link walk)
 * and on the home page: under 1.5 MB with every lazy picture loaded, readable without
 * JavaScript, a visible focus ring, and an "email this link" that carries the address.
 *
 * --mutate breaks the built copy one way and must turn exactly that rule red (list: MUTATIONS).
 */
'use strict';
var fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var arg = function (k) { var a = process.argv.find(function (x) { return x.indexOf('--' + k + '=') === 0; }); return a ? a.slice(k.length + 3) : ''; };
var PNG = arg('png'), MUT = arg('mutate');
var WIDTHS = [[390, 844], [768, 1024], [1024, 768], [1366, 768], [1600, 900]];
var MAX_HOME = 1.5 * 1024 * 1024;

var n = 0, bad = 0;
function ck(rule, what, ok, detail) {
  n++; if (!ok) bad++;
  if (!ok) console.log('  x ' + rule.padEnd(9) + what + (detail ? '  - ' + detail : ''));
}

var OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-layout-'));
var r = cp.spawnSync(process.execPath, [path.join(ROOT, 'site', 'build_site.js')], { cwd: ROOT, encoding: 'utf8',
  env: Object.assign({}, process.env, { RD_SITE_OUT: OUT }) });
if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(1); }
/* the pages only the test site has (TEST_PAGES in site/build_site.js) are measured too: taken, with their pictures, from a build for that site */
var TEST_PAGES = (/const TEST_PAGES = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT, 'site', 'build_site.js'), 'utf8'))[1].match(/[\w-]+\.html/g) || []);
(function () {
  var two = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-layout-test-')), q = cp.spawnSync(process.execPath, [path.join(ROOT, 'site', 'build_site.js')], { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { RD_SITE_OUT: two, RD_SITE_CHANNEL: 'preview' }) });
  if (q.status !== 0) { console.error(q.stdout + q.stderr); process.exit(1); }
  TEST_PAGES.concat(fs.readdirSync(path.join(two, 'site', 'shots')).filter(function (f) { return /^nss-/.test(f); }).map(function (f) { return 'site/shots/' + f; })).forEach(function (f) { fs.copyFileSync(path.join(two, f), path.join(OUT, f)); });
  fs.rmSync(two, { recursive: true, force: true });
})();
fs.writeFileSync(path.join(OUT, 'site', 'channel.js'), 'window.RD_CHANNEL = "public";\n');

function edit(f, fn) { var p = path.join(OUT, f); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); }
function css(rule) { return function () { edit('site/site.css', function (s) { return s + rule; }); }; }
var MUTATIONS = {
  overflow: css('\n.site-footer .links{width:1700px}'),            // WIDTH
  table: css('\n.manual .mdoc-tw{overflow:visible}'),              // WIDTH, manual pages
  tap: css('\n.site-footer a{line-height:1.4}'),                   // TAP
  contrast: css('\n.site-footer .note{color:#4a525a}'),            // CONTRAST
  opacity: css('\n.site-footer .note{opacity:.5}'),                 // CONTRAST, through an ancestor or the element itself
  toc: function () { edit('site/site.css', function (s) { return s.replace('@supports selector(::details-content)', '@media all'); }); },   // TOC
  caption: css('\n.cap-whole{display:inline !important}.cap-close{display:none !important}'),   // FIGURE
  flagless: function () { edit('index.html', function (s) { return s.replace('window.RD && RD.Flags && sec', 'sec'); }); },   // FLAGS
  focus: css('\n:focus-visible{outline:none}'),                    // FOCUS
  h1: function () { edit('about.html', function (s) { return s.replace('</main>', '<h1>x</h1></main>'); }); },
  alt: function () { edit('index.html', function (s) { return s.replace(/ alt="[^"]*"/, ' alt=""'); }); },
  missing: function () { fs.rmSync(path.join(OUT, 'site', 'shots', 'board_860.webp')); },   // srcset only
  weightship: function () { fs.appendFileSync(path.join(OUT, 'site', 'shots', 'nss-cut.webp'), Buffer.alloc(1300000)); },   // WEIGHT, her page
  weight: function () { fs.appendFileSync(path.join(OUT, 'site', 'shots', 'loca.webp'), Buffer.alloc(1300000)); },
  wip: function () { edit('index.html', function (s) { return s.replace('id="wip" hidden', 'id="wip"'); }); },   // NOJS
  banner: css('\nhtml[data-channel] .dev-bar{display:none !important}'),   // TESTSITE
  email: function () { edit('index.html', function (s) { return s.replace(/href="mailto:\?[^"]*"/, 'href="#"'); }); },
};
if (MUT) { if (!MUTATIONS[MUT]) { console.error('mutations: ' + Object.keys(MUTATIONS).join(' ')); process.exit(2); } MUTATIONS[MUT](); }

var PAGES = fs.readdirSync(OUT).filter(function (f) { return /\.html$/.test(f); })
  .concat(fs.readdirSync(path.join(OUT, 'manuals')).filter(function (f) { return /\.html$/.test(f); }).map(function (f) { return 'manuals/' + f; }));
/* Served over http, the way Pages does it: extensionless urls resolve, and the Atomic Sandbox row (hidden on
 * file://) is on the page being measured. */
var TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png' };
var server = require('http').createServer(function (q, res) {
  var f = path.join(OUT, path.posix.normalize(decodeURIComponent(q.url.split('?')[0])));
  /* a folder without a page of its own does not hide the page beside it: a local build's download/ (zips) made download.html a 404 here, 2026-12-23 */
  if (fs.existsSync(f) && fs.statSync(f).isDirectory() && !(fs.existsSync(f + '.html') && !fs.existsSync(path.join(f, 'index.html')))) f = path.join(f, 'index.html');
  else if (fs.existsSync(f + '.html')) f += '.html';
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
var ORIGIN, url = function (f) { return ORIGIN + '/' + f.replace(/(index)?\.html$/, ''); };

/* runs in the page */
function survey(o) {
  var W = document.documentElement.clientWidth, out = { sw: document.documentElement.scrollWidth, W: W, past: [], tap: [], dim: [] };
  function scrolls(el) { for (; el && el !== document.body; el = el.parentElement) if (/auto|scroll/.test(getComputedStyle(el).overflowX)) return true; return false; }
  function name(el) { return el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : '') + ' "' + (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"'; }
  function lum(c) { var v = c.slice(0, 3).map(function (x) { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }
  function rgba(s) { var m = s.match(/[\d.]+/g).map(Number); return m.length < 4 ? m.concat(1) : m; }
  function ground(el) { for (; el; el = el.parentElement) { var b = rgba(getComputedStyle(el).backgroundColor); if (b[3] === 1) return b; } return [255, 255, 255, 1]; }
  function mix(c, under, op) { return c.slice(0, 3).map(function (x, i) { return x * op + under[i] * (1 - op); }); }
  Array.prototype.forEach.call(document.body.querySelectorAll('*'), function (el) {
    var q = el.getBoundingClientRect(); if (!q.width || !q.height) return;
    if (q.right > W + 1 && !scrolls(el)) out.past.push(name(el) + ' to ' + Math.round(q.right));
    if (o.tap && (el.tagName === 'A' || el.tagName === 'SUMMARY') && !el.closest('p:not(.manual-crumb), li, td, th, .dev-bar') &&
        (q.height < 43.5 || q.width < 43.5)) out.tap.push(name(el) + ' ' + Math.round(q.width) + ' x ' + Math.round(q.height));
    if (o.contrast && Array.prototype.some.call(el.childNodes, function (c) { return c.nodeType === 3 && c.data.trim(); })) {
      var fg = rgba(getComputedStyle(el).color), bg = ground(el);
      for (var e = el; e; e = e.parentElement) {   // a faded ancestor fades the text and its ground into what is behind it
        var op = parseFloat(getComputedStyle(e).opacity); if (op === 1) continue;
        var behind = ground(e.parentElement); fg = mix(fg, behind, op); bg = mix(bg, behind, op);
      }
      var a = lum(fg), b = lum(bg), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (k < 4.5) out.dim.push(name(el) + ' ' + k.toFixed(2));
    }
  });
  out.h1 = document.querySelectorAll('h1').length;
  out.noalt = Array.prototype.filter.call(document.images, function (i) { return !(i.getAttribute('alt') || '').trim(); }).length;
  return out;
}

(async function () {
  await new Promise(function (ok) { server.listen(0, '127.0.0.1', ok); });
  ORIGIN = 'http://127.0.0.1:' + server.address().port;
  var browser = await require('playwright').chromium.launch({ headless: true });
  for (var wi = 0; wi < WIDTHS.length; wi++) {
    var w = WIDTHS[wi][0], ctx = await browser.newContext({ viewport: { width: w, height: WIDTHS[wi][1] }, deviceScaleFactor: w < 500 ? 2 : 1 });
    var page = await ctx.newPage(), missing = [];
    page.on('response', function (q) { if (q.status() >= 400 && q.url().indexOf('/download/') < 0) missing.push(q.status() + ' ' + path.basename(q.url())); });
    for (var i = 0; i < PAGES.length; i++) {
      var f = PAGES[i], at = f + ' at ' + w; missing.length = 0;
      await page.goto(url(f));
      await page.evaluate(function () { return document.fonts.ready; });
      if (f === 'index.html' || PNG) { await page.evaluate(async function () { for (const m of document.images) { m.loading = 'eager'; await m.decode().catch(function () {}); } }); }
      var s = await page.evaluate(survey, { tap: w === 390, contrast: w === 390 || w === 1366 });
      ck('WIDTH', at + ' does not scroll sideways', s.sw <= s.W && !s.past.length, 'page ' + s.sw + ' px wide; ' + s.past.slice(0, 3).join(', '));
      ck('FILES', at + ' loads everything it asks for', !missing.length, missing.join(', '));
      if (f === 'index.html') {
        var fig = await page.evaluate(function () { return { close: /reactor\.webp/.test(document.querySelector('.board img').currentSrc), cap: document.querySelector('.figno').innerText }; });
        ck('FIGURE', 'the hero caption matches its picture at ' + w, fig.close === (w < 700) && fig.close === /THE REACTOR AT/.test(fig.cap) && !fig.close === /COOLANT LOOP/.test(fig.cap), JSON.stringify(fig));
      }
      if (w === 390) {
        ck('TAP', f + ' links are 44 px', !s.tap.length, s.tap.slice(0, 5).join(', '));
        ck('HEAD', f + ' has one h1 and an alt on every picture', s.h1 === 1 && !s.noalt, s.h1 + ' h1, ' + s.noalt + ' without alt');
      }
      if (w === 390 || w === 1366) {
        ck('CONTRAST', at + ' is 4.5:1 or better', !s.dim.length, s.dim.slice(0, 5).join(', '));
        if (PNG) await page.screenshot({ path: path.join(PNG, f.replace(/\.html$/, '').replace('/', '_').replace('index', 'home') + '_' + w + '.png'), fullPage: true });
      }
    }
    await ctx.close();
  }

  /* the test site: the banner, the TEST pill and the preview rows are extra width and extra rows */
  for (var tw of [390, 1024]) {
    var tc = await browser.newContext({ viewport: { width: tw, height: 844 } }), tp = await tc.newPage();
    await tp.route('**/site/channel.js*', function (q) { q.fulfill({ contentType: 'text/javascript', body: 'window.RD_CHANNEL = "preview";' }); });
    for (var tf of ['index.html', 'physics.html', 'manuals/index.html']) {
      await tp.goto(url(tf));
      var ts = await tp.evaluate(survey, { tap: tw === 390, contrast: true });
      ck('TESTSITE', tf + ' at ' + tw + ' fits with the test marks on', ts.sw <= ts.W && !ts.past.length && !ts.tap.length && !ts.dim.length, ts.past.concat(ts.tap, ts.dim).slice(0, 4).join(', '));
      ck('TESTSITE', tf + ' at ' + tw + ' shows the banner and the pill', await tp.isVisible('.dev-bar') && await tp.isVisible('.brand-test'));
      if (tf === 'index.html') ck('TESTSITE', 'the preview rows show at ' + tw, await tp.isVisible('#wip [data-flag="pwr_arcade"] a'));
      if (PNG) await tp.screenshot({ path: path.join(PNG, 'testsite_' + tf.replace(/\.html$/, '').replace('/', '_').replace('index', 'home') + '_' + tw + '.png'), fullPage: true });
    }
    await tc.close();
  }

  /* the contents list on a desktop, as this browser draws it and as one without ::details-content would */
  for (var known of [true, false]) {
    var xc = await browser.newContext({ viewport: { width: 1366, height: 768 } }), xp = await xc.newPage(), renamed = 0;
    if (!known) await xp.route('**/site/site.css*', function (q) {
      q.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(OUT, 'site', 'site.css'), 'utf8').replace(/::details-content/g, function () { renamed++; return '::rd-unknown-part'; }) });
    });
    var alarmPage = 'manuals/' + require('../tools/manual_tables.js').table('alarms').filter(function (l) { return l.player; })[0]
      .file.replace(/\.md$/, '').toLowerCase().replace(/_/g, '-') + '.html';   // the page with the alarm table, wherever that is
    for (var xf of ['privacy.html', alarmPage]) {
      await xp.goto(url(xf));
      var first = await xp.isVisible('.toc a'), box = await xp.locator('.toc summary').boundingBox();
      if (!first && box) { await xp.mouse.click(box.x + 20, box.y + box.height / 2); }
      ck('TOC', xf + (known ? ' shows its contents list' : ' opens its contents list on a click without ::details-content'),
        (known ? first : renamed > 0 && !first) && await xp.isVisible('.toc a'), 'at first ' + first + ', rules renamed ' + renamed);
    }
    await xc.close();
  }

  /* released site, scripts on: site/flags.js served, then lost */
  for (var lost of [false, true]) {
    var fc = await browser.newContext({ viewport: { width: 1366, height: 768 } }), fp = await fc.newPage();
    if (lost) await fp.route('**/site/flags.js*', function (q) { q.abort(); });
    await fp.goto(url('index.html'));
    var fl = await fp.evaluate(function () { return { flags: !!(window.RD && RD.Flags), channel: window.RD_CHANNEL }; });
    /* no row of the section is public (the Atomic Sandbox link left the front page, owner 2026-12-31) */
    fl.rows = [];
    for (var wr of await fp.locator('#wip .row').all()) if (await wr.isVisible()) fl.rows.push(await wr.getAttribute('data-flag'));
    ck('FLAGS', 'released home page: no Works in progress section' + (lost ? ' when flags.js is lost' : ''),
      fl.channel === 'public' && fl.flags === !lost && fl.rows.length === 0 && !(await fp.isVisible('#wip')), JSON.stringify(fl));
    await fc.close();
  }

  /* the home page, once each way it is heaviest: a phone, and a large sharp desktop screen */
  for (var d of [[390, 844, 3], [1600, 900, 2]]) {
    var c = await browser.newContext({ viewport: { width: d[0], height: d[1] }, deviceScaleFactor: d[2] }), p = await c.newPage(), seen = {};
    p.on('response', function (q) { q.body().then(function (b) { seen[q.url()] = b.length; }, function () {}); });
    await p.goto(url('index.html'));
    await p.evaluate(async function () { for (const m of document.images) { m.loading = 'eager'; await m.decode().catch(function () {}); } });
    await p.waitForLoadState('networkidle');
    var sum = Object.keys(seen).reduce(function (a, k) { return a + seen[k]; }, 0);
    console.log('  home page at ' + d[0] + ' px (' + d[2] + 'x screen): ' + (sum / 1024).toFixed(0) + ' KB in ' + Object.keys(seen).length + ' files');
    ck('WEIGHT', 'home page at ' + d[0], sum < MAX_HOME && Object.keys(seen).length > 8, (sum / 1048576).toFixed(2) + ' MB in ' + Object.keys(seen).length + ' files, limit 1.5');
    if (d[0] === 390) {
      var note = await p.evaluate(function () { var a = document.querySelector('.phone-note'); return { seen: !!a.offsetParent, text: a.textContent, links: a.querySelectorAll('a').length, mail: document.querySelectorAll('a[href^="mailto:?"]').length }; });
      ck('PHONE', 'the phone note is one plain sentence pair, with no link to mail the page', note.seen && /works on a phone/.test(note.text) && note.links === 0 && note.mail === 0, JSON.stringify(note));
    } else {
      await p.keyboard.press('Tab');
      var ring = [];
      for (var t = 0; t < 6; t++) { ring.push(await p.evaluate(function () { var e = document.activeElement, s = getComputedStyle(e); return e.tagName === 'A' && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; })); await p.keyboard.press('Tab'); }
      ck('FOCUS', 'the first six stops show a focus ring', ring.every(Boolean), ring.join(' '));
    }
    await c.close();
  }
  /* a page of a plant carries many pictures: the same limit, on a large sharp desktop screen, where all of them show */
  for (var sf of TEST_PAGES) {
    var sc = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 }), sp = await sc.newPage(), got = {};
    sp.on('response', function (q) { q.body().then(function (b) { got[q.url()] = b.length; }, function () {}); });
    await sp.goto(url(sf));
    await sp.evaluate(async function () { for (const m of document.images) { m.loading = 'eager'; await m.decode().catch(function () {}); } });
    await sp.waitForLoadState('networkidle');
    var mb = Object.keys(got).reduce(function (a, k) { return a + got[k]; }, 0) / 1048576;
    console.log('  ' + sf + ' at 1600 px (2x screen): ' + (mb * 1024).toFixed(0) + ' KB in ' + Object.keys(got).length + ' files');
    ck('WEIGHT', sf, mb < 1.5 && Object.keys(got).length > 8, mb.toFixed(2) + ' MB in ' + Object.keys(got).length + ' files, limit 1.5');
    await sc.close();
  }
  var nj = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } }), np = await nj.newPage();
  await np.goto(url('index.html'));
  ck('NOJS', 'the menu and the button show without JavaScript', await np.isVisible('.site-nav a[href*="manuals"]') && await np.isVisible('.btn.play') && await np.isVisible('.intro .btn'));
  ck('NOJS', 'Works in progress stays hidden without JavaScript', !(await np.isVisible('#wip')));
  await np.goto(url('privacy.html')); await np.click('.toc summary');
  ck('NOJS', 'the section list opens without JavaScript', await np.isVisible('.toc a'));
  await browser.close();
  server.close();
  fs.rmSync(OUT, { recursive: true, force: true });
  console.log('SITE LAYOUT: ' + (bad ? 'FAIL' : 'OK') + '  ' + n + ' checks, ' + bad + ' failed  (' + PAGES.length + ' pages, ' + WIDTHS.length + ' widths)');
  process.exit(bad ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
