/* run_site_route.js: on this tree, no file of the website list belongs to the simulator (owner, 2026-12-31, RULINGS.md: a change of website
 * pages alone goes to main on the website's tests). tools/push_scope.js holds the list (WEB) and finds what the simulator loads (simFiles);
 * its decisions, with every rule taken out once, are in test/run_ci_shards.js. Apart from that file so an everyday change of ui/ runs this second, not its eight minutes.
 * Run: node test/run_site_route.js */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..');
var d = require('../tools/push_scope.js'), rec = require('../tools/record_loads.js').readRecord(), n = 0, bad = 0;
function ck(what, ok) { n++; if (!ok) bad++; console.log((ok ? '  ok  ' : '  x   ') + what); }
var sim = d.simFiles(), web = cp.execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(function (f) { return d.WEB.test(f); });

var both = web.filter(function (f) { return sim[f]; });
ck(web.length + ' website files; the simulator loads of them: ' + (both.join(' ') || 'none') + (both.length ? '. Take it off WEB in tools/push_scope.js' : ''), web.length > 15 && !both.length);
var missed = ['site/release.js', 'site/version.js', 'site/channel.js', 'site/flags.js', 'site/news.js', 'site/telemetry.js', 'site/telemetry_endpoint.js', 'site/app.webmanifest', 'site/app-icon-180.png', 'site/app-icon-512.png',
  'engines/pwr2/pwr2_core.js', 'ui/site_docs.js'].filter(function (f) { return !sim[f] || d.WEB.test(f); });
ck('files known to be the simulator\'s and not found as such: ' + (missed.join(' ') || 'none'), !missed.length);
var inBundle = require('../tools/make_portable.js').build(), lost = inBundle.js.concat(inBundle.css, inBundle.late).map(function (f) { return path.posix.normalize('ui/' + f); }).filter(function (f) { return !sim[f]; });
ck('the offline file is made of ' + (inBundle.js.length + inBundle.css.length + inBundle.late.length) + ' files; not found as the simulator\'s: ' + (lost.join(' ') || 'none'), inBundle.js.length > 50 && !lost.length);
var build = fs.readFileSync(path.join(ROOT, 'site/build_site.js'), 'utf8'), listed = function (n) { return eval(new RegExp('const ' + n + ' = (\\[[^\\]]*\\]);').exec(build)[1]); };
var pages = listed('PAGES').concat(listed('TEST_PAGES')).sort().join(' ');   /* TEST_PAGES: published on the test site only */
ck('the pages on the list are the published pages: ' + pages, pages === web.filter(function (f) { return /\.html$/.test(f); }).sort().join(' '));
var unread = web.filter(function (f) { return !Object.keys(rec).some(function (r) { return rec[r].files.indexOf(f) >= 0; }); });
ck('website files no test reads: ' + (unread.join(' ') || 'none'), !unread.length);
ck('the ' + d.WEB_RUN.length + ' website runners exist', d.WEB_RUN.every(function (r) { return fs.existsSync(path.join(__dirname, r)); }));
var packs = JSON.stringify(d.packedPages());
ck('pages copied into ui/, compared by pack_site_docs.js --check: ' + packs, packs === '{"legal.html":["pack_site_docs.js"],"changelog.html":["pack_site_docs.js"]}');
console.log((bad ? 'SITE ROUTE: FAIL  ' : 'SITE ROUTE: OK  ') + n + ' checks, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
