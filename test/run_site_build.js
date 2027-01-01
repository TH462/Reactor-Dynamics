/* run_site_build.js — functional guard for WHAT THE DEPLOY ACTUALLY PUBLISHES.
 *
 *   node test/run_site_build.js
 *
 * WHY THIS EXISTS. Alpha 1.6.0 shipped and the control room rendered with its chart text
 * jammed against the left edge (#470). Not a layout bug: `ui/shell.html` is served
 * `max-age=0, must-revalidate` while `ui/shell.css` is `max-age=14400` and was referenced as a
 * bare `href="shell.css"`, so anyone who had loaded the sim within four hours got THIS
 * release's HTML against the PREVIOUS release's stylesheet, and every element whose CSS was
 * new in the release drew unstyled. `site/build_site.js` now puts the build in the url
 * (`?v=<sha>`), which fixes it — and NOTHING TESTED THAT. `run_site_meta` reads source and
 * scored 163/163 unchanged across the fix; deleting the bust block was green in every gate in
 * this directory. A fix nothing can fail is a fix waiting to be refactored away.
 *
 * THE SECOND DEFECT IT FOUND (#476). Checking the OUTPUT rather than the source answers a
 * question the source never raised: which files are in it? `build_site.js` partitions the root
 * `*.html` glob (PAGES / NOT_PUBLISHED) but copies each asset directory wholesale, so
 * `ui/test_panel/` shipped — and on 2026-08-12 both of its dev harnesses answered 200 on the
 * live domain. Withheld now; the check below is what keeps them withheld, because it demands
 * every `*.html` in the output be a declared page rather than trusting a copy list.
 *
 * SHAPE. It runs the REAL build — the same script the Pages build command runs — into a
 * scratch directory via `RD_SITE_OUT`, and asserts on the files that come out. It starts no
 * browser and steps no plant, and it never touches `dist-site/`. Same report convention as
 * `run_site_meta.js` / `run_release.js`: a check carries either the reason it passed or
 * nothing, and nothing is a violation.
 *
 * VERIFIED BY INJECTION, because a check written beside its own fix has never been red.
 * Measured 2026-08-12 against a 31/0 baseline, each reverted after:
 *   - disable the cache-bust call -> 162 checks / 133 failed. Two independent rules catch it:
 *     BUILD, from the build's own tally ("reports 0 urls"), and BUST, from the files.
 *   - empty WITHHELD_DIRS, republishing ui/test_panel -> 33/3, both harnesses named.
 *   - add ui/shell.css to the build's NO_BUST, leaving exactly ONE url bare -> 32/2:
 *     "130 of 131" and `ui/shell.html -> shell.css`. That is the case that matters — it is
 *     #470 itself, and it proves the walk reads the OUTPUT rather than the source, since the
 *     source still contains a perfectly healthy-looking bust block.
 *
 * THE TALLY IS DELIBERATELY INDEPENDENT OF THE ENVIRONMENT, and the first draft was not.
 * It emitted one check per html file, which made the score depend on whether `download/`
 * exists — it does here and on the deploy host, it does not on a fresh clone or in CI. That
 * form scored 41 locally and 40 in CI ON A HEALTHY TREE: a baseline reporting the environment
 * rather than the code. Measured after the fix: 31/0 both ways (11 html files vs 10).
 *
 * WHAT IT DOES NOT COVER. Whether the STAMP is the right sha — that is the deploy host's job
 * (measured live instead: develop's preview served `shell.css?v=b06dcd8`) — and whether the
 * cache headers themselves are correct, which only the origin can answer.
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var G = '\x1b[32m', R = '\x1b[31m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';

var findings = [], violations = [];
function check(rule, where, text, why) {
  var f = { rule: rule, where: where, text: text, why: why };
  findings.push(f);
  if (!why) violations.push(f);
  return f;
}

// ---------------------------------------------------------------- the stamp, derived here
// PARSED INDEPENDENTLY of build_site.js's own regex, on purpose. The question this gate asks
// is "does the published url carry the build this deploy is stamped as", and answering it by
// re-using the producer's parse would make the two agree by construction — including when
// both capture the wrong part of the string. Take the version label and read its last token,
// which is what `stamp_version.js` builds the label from: sha.slice(0, 7), alone since 1.12.0.
var verSrc = fs.readFileSync(path.join(ROOT, 'site', 'version.js'), 'utf8');
var verM = /RD_VERSION\s*=\s*"([^"]+)"/.exec(verSrc);
var STAMP = verM ? verM[1].trim().split(/\s+/).pop() : null;
check('BUILD', 'site/version.js', 'build stamp = ' + JSON.stringify(STAMP) +
  '  (from ' + JSON.stringify(verM && verM[1]) + ')',
  STAMP ? 'read from the label stamp_version.js writes, not from build_site.js' : null);

// ---------------------------------------------------------------- run the real build
var OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-site-build-'));
var built = cp.spawnSync(process.execPath, [path.join(ROOT, 'site', 'build_site.js')], {
  cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { RD_SITE_OUT: OUT }),
});
var stdout = (built.stdout || '') + (built.stderr || '');
check('BUILD', 'site/build_site.js', 'builds into RD_SITE_OUT and exits ' + built.status,
  built.status === 0 ? 'the same script the Pages build command runs' : null);
if (built.status !== 0) {
  console.error(stdout);
  report();  // nothing below can mean anything if the build did not run
}

// The build reports its own tally; a silent zero would mean the regex matched nothing.
var bustM = /(\d+) asset urls carry \?v=(\S+)/.exec(stdout);
check('BUILD', 'site/build_site.js', 'reports ' + (bustM ? bustM[1] : '<no>') +
  ' urls carrying ?v=' + (bustM ? bustM[2] : '?'),
  bustM && +bustM[1] > 0 && bustM[2] === STAMP
    ? 'a non-zero count, stamped with the version this build declares' : null);

// ---- the retired engine's scenario content stays out (owner, 2026-12-11: "Delete the retired
// PWR engine"). Those files are kept as authored content but target a plant that is gone.
// pwr_instructor_rules.js (2026-12-23) is the live PWR's, not a retired scenario.
var shellOut = path.join(OUT, 'ui', 'shell.html');
var retiredTags = fs.existsSync(shellOut)
  ? (fs.readFileSync(shellOut, 'utf8').match(/src="[^"]*scenarios\/pwr_(?!instructor_rules\.js)[^"]*"/g) || []) : ['no shell.html in the build'];
check('RETIRED', 'ui/shell.html', 'no scenarios/pwr_* script tag (' + retiredTags.length + ')',
  retiredTags.length === 0 ? 'the public build loads no retired-engine scenario' : null);

// ---------------------------------------------------------------- what is in the output
// THE DECLARED SET. Every html in the output must be one of:
//   - a page build_site.js declares in PAGES (parsed from its source, as run_site_meta does)
//   - ui/shell.html, the control room
//   - anything under download/, which is the self-contained OFFLINE build — one file with
//     everything inlined, downloaded rather than served, and so neither a page nor bustable.
// Anything else is a dev harness that reached the public domain, which is the failure this
// half exists for. Declared-set rather than deny-list ON PURPOSE: a deny-list cannot name the
// page nobody has written yet.
var buildSrc = fs.readFileSync(path.join(ROOT, 'site', 'build_site.js'), 'utf8');
var pagesM = /const PAGES = \[([\s\S]*?)\];/.exec(buildSrc);
var PAGES = pagesM ? (pagesM[1].match(/'([^']+\.html)'/g) || []).map(function (s) {
  return s.replace(/'/g, '');
}) : [];
check('PAGES', 'site/build_site.js', 'PAGES parsed (' + PAGES.length + ')',
  PAGES.length >= 8 ? 'the declaration this gate measures the output against' : null);
// APP_PAGES: served app pages (the Fission Sandbox lab), declared apart from PAGES because they
// are not sitemap content. Parsed the same way.
var appM = /const APP_PAGES = \[([\s\S]*?)\];/.exec(buildSrc);
var APP_PAGES = appM ? (appM[1].match(/'([^']+\.html)'/g) || []).map(function (s) {
  return s.replace(/'/g, '');
}) : [];
check('PAGES', 'site/build_site.js', 'APP_PAGES parsed (' + APP_PAGES.join(', ') + ')',
  APP_PAGES.indexOf('lab/index.html') !== -1 ? 'the declaration that admits the lab page' : null);

function walk(dir, acc) {
  fs.readdirSync(dir).forEach(function (n) {
    var p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walk(p, acc);
    else acc.push(path.relative(OUT, p).replace(/\\/g, '/'));
  });
  return acc;
}
// THE OPERATOR MANUALS (site/build_manuals.js) are published pages too. The expected set is
// derived HERE from tools/pack_manuals.js's DOCS (the in-app manual's own list) with the slug rule
// restated independently, so a build that drops or renames a chapter disagrees with the manual.
var MANUAL_WITHHELD = require(path.join(ROOT, 'site', 'build_manuals.js')).WEB_WITHHELD;
var MANUAL_DOCS = require(path.join(ROOT, 'tools', 'pack_manuals.js')).DOCS
  .filter(function (f) { return MANUAL_WITHHELD.indexOf(f) === -1; });
var slugPage = function (f) {
  return 'manuals/' + (f === 'README.md' ? 'index' : f.replace(/\.md$/, '').toLowerCase().replace(/_/g, '-')) + '.html';
};
var MANUAL_PAGES = MANUAL_DOCS.map(slugPage);
check('PAGES', 'tools/pack_manuals.js', 'DOCS gives ' + MANUAL_PAGES.length + ' manual pages',
  MANUAL_PAGES.length >= 9 && MANUAL_PAGES.indexOf('manuals/index.html') !== -1
    ? 'the chapters the in-app manual packs' : null);
var OUT_FILES = walk(OUT, []);
var OUT_HTML = OUT_FILES.filter(function (f) { return /\.html$/.test(f); }).sort();
// Withheld chapters (dev log, flag-gated campaign) must not be published or indexed.
var leaked = MANUAL_WITHHELD.map(slugPage).filter(function (p) {
  return fs.existsSync(path.join(OUT, p)) || fs.existsSync(path.join(OUT, p.replace(/\.html$/, '')));
});
check('MANUALS', 'site/build_manuals.js', 'withheld chapters (' + MANUAL_WITHHELD.join(', ') + ') not published',
  MANUAL_WITHHELD.length && !leaked.length ? 'absent from the output' : (leaked.join(', ') || 'withheld list empty'));

// ONE CHECK FOR THE WHOLE SET, NOT ONE PER FILE — and that is not a style choice. A per-file
// tally moves with the CONTENTS of the output, and `download/` is an OPTIONAL_DIR: it exists
// on this machine and on the deploy host (make_download.js runs first) and does not exist on a
// fresh clone or in CI. So the per-file form scored 41 locally and would have scored 40 in CI
// on a healthy tree — a baseline that reports the environment rather than the code. Offenders
// are still named individually, but only when there are some.
var SERVED = [], undeclared = [];
OUT_HTML.forEach(function (rel) {
  if (PAGES.indexOf(rel) !== -1 || MANUAL_PAGES.indexOf(rel) !== -1 ||
      APP_PAGES.indexOf(rel) !== -1 || rel === 'ui/shell.html' || rel === 'ui/arcade.html') { SERVED.push(rel); return; }   // arcade: the arcade board, served like the shell (2026-12-17)
  // download/ holds the single-file OFFLINE build — everything inlined, downloaded rather
  // than served, so it is neither a page nor bustable.
  if (/^download\//.test(rel)) return;
  undeclared.push(rel);
});
check('PAGES', 'the built output', OUT_HTML.length + ' html file(s), ' + SERVED.length +
  ' served as pages, ' + undeclared.length + ' undeclared',
  undeclared.length === 0 ? 'nothing ships that no file declares' : null);
undeclared.forEach(function (f) {
  check('PAGES', f, 'is published but declared nowhere — a dev harness on the live domain', null);
});
check('PAGES', 'the built output', SERVED.length + ' served pages vs ' + PAGES.length + ' + ' +
  MANUAL_PAGES.length + ' declared', SERVED.length === PAGES.length + MANUAL_PAGES.length + APP_PAGES.length + 2
    ? 'every declared page, every manual chapter, the app pages, the control room and the arcade board, and nothing extra' : null);

// THE LAB (Fission Sandbox): every file of the source bundle is in the output, the redirect that
// makes its relative ./assets/ resolve is present next to /sim, and it is not a sitemap page.
(function () {
  function srcFiles(dir, acc) {
    fs.readdirSync(dir).forEach(function (n) {
      var p = path.join(dir, n);
      if (fs.statSync(p).isDirectory()) srcFiles(p, acc); else acc.push(path.relative(ROOT, p).replace(/\\/g, '/'));
    });
    return acc;
  }
  var labSrc = srcFiles(path.join(ROOT, 'lab'), []);
  var missing = labSrc.filter(function (f) { return OUT_FILES.indexOf(f) === -1; });
  check('LAB', 'lab/', labSrc.length + ' source files (index, assets, licenses) all in the output',
    labSrc.length >= 9 && labSrc.indexOf('lab/index.html') !== -1 &&
    labSrc.some(function (f) { return /^lab\/licenses\/OFL-/.test(f); }) &&
    labSrc.some(function (f) { return /^lab\/assets\/main-.*\.js$/.test(f); }) && !missing.length
      ? 'the whole bundle ships' : null);
  var redir = fs.readFileSync(path.join(OUT, '_redirects'), 'utf8');
  check('LAB', '_redirects', '/lab -> /lab/ present and /sim line kept',
    /^\/lab\s+\/lab\/\s+301$/m.test(redir) && /^\/sim\s+\/ui\/shell\?engine=pwr2\s+302$/m.test(redir)
      ? 'both redirects' : null);
  var sm = fs.readFileSync(path.join(OUT, 'sitemap.xml'), 'utf8');
  check('LAB', 'sitemap.xml', 'does not mention /lab', !/\/lab(\/|"|<)/.test(sm) ? 'an app page, not content' : null);
})();

// ------------------------------------------------ manual pages: canonical + cards
// Read from the OUTPUT, after the extensionless rewrite: Cloudflare 308s `.html` away, so the
// canonical a crawler is told about must be the url that is actually served.
function meta(html, re) { var m = re.exec(html); return m ? m[1] : null; }
var canonOf = {};
PAGES.concat(MANUAL_PAGES).forEach(function (rel) {
  var html = fs.readFileSync(path.join(OUT, rel), 'utf8');
  canonOf[rel] = meta(html, /<link rel="canonical" href="([^"]+)"/);
});
MANUAL_PAGES.forEach(function (rel) {
  var html = fs.readFileSync(path.join(OUT, rel), 'utf8');
  var slug = rel.replace(/^manuals\//, '').replace(/\.html$/, '');
  var want = 'https://reactordynamics.com/manuals/' + (slug === 'index' ? '' : slug);
  var og = meta(html, /property="og:image" content="([^"]+)"/);
  var desc = meta(html, /<meta name="description" content="([^"]*)"/);
  var title = meta(html, /<title>([^<]+)<\/title>/);
  check('MANUALS', rel, 'canonical = ' + canonOf[rel], canonOf[rel] === want
    ? 'absolute and extensionless, as served' : null);
  check('MANUALS', rel, 'og:url = ' + meta(html, /property="og:url" content="([^"]+)"/),
    meta(html, /property="og:url" content="([^"]+)"/) === want ? 'matches the canonical' : null);
  check('MANUALS', rel, 'og:image = ' + og + ' ' + meta(html, /og:image:width" content="(\d+)"/) + 'x' +
    meta(html, /og:image:height" content="(\d+)"/),
    og === 'https://reactordynamics.com/site/hero.png' && meta(html, /og:image:width" content="(\d+)"/) === '1915' &&
    meta(html, /og:image:height" content="(\d+)"/) === '1045' ? 'the card image, absolute, with its size' : null);
  check('MANUALS', rel, 'twitter:card + title + description',
    /name="twitter:card" content="summary_large_image"/.test(html) && /name="twitter:title"/.test(html) &&
    desc && desc.length > 20 && desc.length <= 161 && title && /Reactor Dynamics$/.test(title)
      ? 'a description of ' + (desc && desc.length) + ' chars' : null);
  check('MANUALS', rel, 'body has an h1 and a CC BY 4.0 + simulator link',
    /<h1[ >]/.test(html) && /CC BY 4\.0/.test(html) && /href="\.\.\/ui\/shell\?engine=pwr2/.test(html)
      ? 'real content, licence line, link into the simulator' : null);
});

// ---------------------------------------------------------------- the control room's own card
(function () {
  var html = fs.readFileSync(shellOut, 'utf8'), want = 'https://reactordynamics.com/ui/shell';
  var canon = meta(html, /<link rel="canonical" href="([^"]+)"/), url = meta(html, /property="og:url" content="([^"]+)"/);
  check('SHELL', 'ui/shell.html', 'canonical = ' + canon + ', og:url = ' + url, canon === want && url === want
    ? 'absolute and extensionless, as served' : null);
  var desc = meta(html, /<meta name="description" content="([^"]*)"/);
  check('SHELL', 'ui/shell.html', 'description, title, image and twitter card',
    desc && desc.length > 20 && desc.length <= 161 && /property="og:title" content="[^"]+"/.test(html) &&
    /property="og:description" content="[^"]+"/.test(html) && /name="twitter:card" content="summary_large_image"/.test(html) &&
    ['property="og:image"', 'name="twitter:image"'].every(function (k) {
      return html.indexOf(k + ' content="https://reactordynamics.com/site/hero.png"') !== -1;
    }) ? 'a shared simulator link gets a picture and a description of ' + desc.length + ' chars' : null);
})();

// ---------------------------------------------------------------- sitemap.xml and robots.txt
var sitemap = fs.existsSync(path.join(OUT, 'sitemap.xml'))
  ? fs.readFileSync(path.join(OUT, 'sitemap.xml'), 'utf8') : '';
var locs = (sitemap.match(/<loc>([^<]+)<\/loc>/g) || []).map(function (l) { return l.replace(/<\/?loc>/g, ''); });
check('SITEMAP', 'sitemap.xml', 'exists and lists ' + locs.length + ' urls',
  /<urlset /.test(sitemap) && locs.length > 0 ? 'a urlset of absolute locs' : null);
var missing = [];
PAGES.concat(MANUAL_PAGES).forEach(function (rel) {
  if (rel === '404.html') return;
  if (locs.indexOf(canonOf[rel]) === -1) missing.push(rel + ' (' + canonOf[rel] + ')');
});
check('SITEMAP', 'sitemap.xml', 'lists every page and manual chapter (' + missing.length + ' missing)',
  missing.length === 0 ? 'each at the canonical url the page declares' : null);
missing.forEach(function (m) { check('SITEMAP', m, 'is not in the sitemap', null); });
check('SITEMAP', 'sitemap.xml', 'lists exactly ' + (PAGES.length - 1 + MANUAL_PAGES.length) + ' urls (has ' +
  locs.length + ')', locs.length === PAGES.length - 1 + MANUAL_PAGES.length
    ? 'nothing extra: no 404, no control room, no harness' : null);
check('SITEMAP', 'sitemap.xml', 'names neither 404 nor the control room',
  !/404|\/ui\/|shell/.test(sitemap) ? 'not content destinations' : null);
var stampMod = require(path.join(ROOT, 'site', 'stamp_version.js'));
var robPub = stampMod.robotsTxt(stampMod.resolve({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }));
var robPrev = stampMod.robotsTxt(stampMod.resolve({ CF_PAGES: '1', CF_PAGES_BRANCH: 'develop' }));
check('SITEMAP', 'robots.txt (public)', JSON.stringify(robPub),
  /^Allow: \/$/m.test(robPub) && /^Sitemap: https:\/\/reactordynamics\.com\/sitemap\.xml$/m.test(robPub)
    ? 'indexable, and points crawlers at the sitemap' : null);
check('SITEMAP', 'robots.txt (preview)', JSON.stringify(robPrev),
  /^Disallow: \/$/m.test(robPrev) && !/Sitemap/i.test(robPrev) && !/^Allow:/m.test(robPrev)
    ? 'the test site stays out of search and advertises no sitemap' : null);

// ---------------------------------------------------------------- every asset url versioned
// Walked from the OUTPUT, not from build_site.js's own list of files to rewrite. That is the
// whole point: if the build stops busting a page — or starts publishing one it does not bust —
// this notices, and a source scan cannot.
var NO_BUST = ['site/version.js', 'site/release.js', 'download/manifest.js'];
var bare = [], versioned = 0, stamped = 0;
SERVED.forEach(function (rel) {
  // App pages (lab/) are not cache-busted: their asset names are content-hashed already, which
  // the LAB check below proves instead.
  if (APP_PAGES.indexOf(rel) !== -1) return;
  var src = fs.readFileSync(path.join(OUT, rel), 'utf8');
  var base = path.posix.dirname(rel);
  var re = /\s(?:src|href)="([^"]+)"/g, m;
  while ((m = re.exec(src)) !== null) {
    var url = m[1];
    if (/^(https?:|data:|mailto:|#|\/\/)/.test(url)) continue;
    var file = url.split(/[?#]/)[0];
    if (!/\.(css|js)$/.test(file)) continue;
    var target = path.posix.normalize(path.posix.join(file.charAt(0) === '/' ? '' : base,
      file.replace(/^\//, '')));
    var q = url.slice(file.length);
    if (NO_BUST.indexOf(target) !== -1) {
      // These three are `no-cache` in _headers; pinning them to the build that emitted them
      // is the opposite of their job, so a version query on one is a violation too.
      check('NOCACHE', rel, target + ' referenced as ' + JSON.stringify(url),
        q === '' ? 'left unversioned — it is revalidated on every load instead' : null);
      continue;
    }
    versioned++;
    if (q === '?v=' + STAMP) stamped++;
    else bare.push(rel + '  ->  ' + url);
  }
});
check('BUST', 'all served pages', stamped + ' of ' + versioned +
  ' local css/js urls carry ?v=' + STAMP,
  versioned > 0 && stamped === versioned
    ? 'a release requests urls no cache has seen — #470' : null);
bare.forEach(function (b) { check('BUST', 'unversioned', b, null); });
// The exemption above is only honest while the lab's local css/js names carry a content hash.
APP_PAGES.forEach(function (rel) {
  var src = fs.readFileSync(path.join(OUT, rel), 'utf8'), re = /\s(?:src|href)="([^"]+\.(?:css|js))"/g, m, n = 0, plain = [];
  while ((m = re.exec(src)) !== null) {
    if (/^(https?:|\/\/)/.test(m[1])) continue;
    n++;
    if (!/-[A-Z0-9]{8}\.(css|js)$/.test(m[1])) plain.push(m[1]);
  }
  check('BUST', rel, n + ' local css/js urls, all content-hashed (exempt from ?v=)',
    n > 0 && !plain.length ? 'a new build is a new url' : null);
});

// ---------------------------------------------------------------- the headers still exist
var headers = fs.existsSync(path.join(OUT, '_headers'))
  ? fs.readFileSync(path.join(OUT, '_headers'), 'utf8') : '';
NO_BUST.forEach(function (f) {
  check('NOCACHE', '_headers', '/' + f + ' is declared no-cache',
    new RegExp('/' + f.replace(/[.\/]/g, '\\$&') + '\\s*\\n\\s*Cache-Control: no-cache')
      .test(headers) ? 'revalidated on every load, so the version shown is this build' : null);
});

// ------------------------------------------- engines/pwr/ HOLDS ONLY WHAT PWR2 REUSES, ON BOTH CHANNELS
/* The engine PWR2 replaced was deleted on 2026-12-11; a third file here is it coming back.
 *
 * KEEPS IS A PRECONDITION, NOT A COURTESY: pwr2_shell.js:622 throws without RD.PWR_CONFIG and
 * RD.PWRInstruments, so a build missing those would produce a site with no plant at all,
 * and every other check in this file would still pass. */
var KEEPS = ['pwr_config.js', 'pwr_instruments.js'];
function buildAs(channel) {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-site-' + channel + '-'));
  var r = cp.spawnSync(process.execPath, [path.join(ROOT, 'site', 'build_site.js')], {
    cwd: ROOT, encoding: 'utf8',
    env: Object.assign({}, process.env, { RD_SITE_OUT: dir, RD_SITE_CHANNEL: channel }),
  });
  var shell = path.join(dir, 'ui', 'shell.html');
  var out = {
    status: r.status,
    html: fs.existsSync(shell) ? fs.readFileSync(shell, 'utf8') : '',
    files: fs.existsSync(path.join(dir, 'engines', 'pwr'))
      ? fs.readdirSync(path.join(dir, 'engines', 'pwr')) : [],
    dir: dir,
  };
  out.retired = out.files.filter(function (f) { return KEEPS.indexOf(f) === -1; });
  return out;
}
var pub = buildAs('public'), prev = buildAs('preview');
[['public', pub], ['preview', prev]].forEach(function (p) {
  check('RETIRED', 'RD_SITE_CHANNEL=' + p[0], 'the build exits ' + p[1].status,
    p[1].status === 0 ? 'both channels build' : null);
});

check('RETIRED', 'public: engines/pwr/', 'ships ' + JSON.stringify(pub.files.slice().sort()),
  pub.retired.length === 0 ? 'only the two files PWR2 reuses' : null);
KEEPS.forEach(function (f) {
  check('RETIRED', 'public: engines/pwr/' + f, 'present and still loaded',
    pub.files.indexOf(f) !== -1 && pub.html.indexOf('pwr/' + f) !== -1
      ? 'pwr2_shell.js:622 throws without it' : null);
});
check('RETIRED', 'public: ui/shell.html', 'loads engines/pwr2/pwr2_shell.js',
  pub.html.indexOf('pwr2/pwr2_shell.js') !== -1 ? 'the engine the published site runs' : null);
check('RETIRED', 'public: site pages', 'the simulator links carry ?engine=pwr2',
  fs.readFileSync(path.join(pub.dir, 'index.html'), 'utf8').indexOf('engine=pwr2') !== -1 &&
  fs.readFileSync(path.join(pub.dir, '_redirects'), 'utf8').indexOf('engine=pwr2') !== -1
    ? 'index.html and the /sim redirect both open the plant the build contains' : null);

check('RETIRED', 'preview: engines/pwr/', 'ships ' + JSON.stringify(prev.files.slice().sort()),
  prev.retired.length === 0 ? 'the preview site carries the same two' : null);
// ---- the test-build banner: a crawler reads hidden html, so the public build must not carry the text; the test site must keep it
var MARK = /class="(?:dev-bar|brand-test|logo-test)"|TEST BUILD\.|unfinished test version|unstable test build/;
[['public', pub], ['preview', prev]].forEach(function (p) {
  var html = PAGES.concat(MANUAL_PAGES).map(function (f) { return fs.readFileSync(path.join(p[1].dir, f), 'utf8'); });
  var marked = html.filter(function (h) { return MARK.test(h); }).length;
  var whole = html.every(function (h) { return /<header class="site-header">/.test(h) && /class="brand-ver"/.test(h) && /<main/.test(h); });
  check('BANNER', p[0] + ' build', marked + ' of ' + html.length + ' pages carry the test-build text',
    whole && marked === (p[0] === 'public' ? 0 : html.length) && MARK.test(p[1].html) === (p[0] !== 'public') && /class="logo"/.test(p[1].html)
      ? (p[0] === 'public' ? 'nothing for a search engine to quote' : 'the test site still says what it is') : null);
});
/* ------------------------------------------------ STRIP: comments are removed from the DEPLOYED
 * copy only (tools/strip_comments.js, perf plan item 2 and gate G2). Proved on the OUTPUT of both
 * channels against the repo source: same line count, a banner, still compiles, and every removed
 * span is whitespace or a comment (a greedy alignment written here, NOT the tokenizer's own
 * comparison). lab/ is untouched. The portable file reads the repo, not this output, so it keeps
 * its comments (tools/make_portable.js header). G2: shipped size and request count, on public. */
var vm = require('vm');
var STRIP = require(path.join(ROOT, 'tools', 'strip_comments.js'));
function relFiles(dir) {
  var acc = [];
  (function w(d) {
    fs.readdirSync(d).forEach(function (n) {
      var p = path.join(d, n);
      fs.statSync(p).isDirectory() ? w(p) : acc.push(path.relative(dir, p).replace(/\\/g, '/'));
    });
  })(dir);
  return acc;
}
function onlyComments(src, out) {         // every char of src missing from out is ws or inside a comment
  var i = 0, j = 0;
  while (i < src.length) {
    var two = src.substr(i, 2), isC = two === '//' || two === '/*';
    if (isC && out.substr(j, 2) !== two) { var e = src.indexOf(two === '//' ? '\n' : '*/', i + 2); i = e < 0 ? src.length : e + (two === '//' ? 0 : 2); }
    else if (j < out.length && src[i] === out[j]) { i++; j++; }
    else if (/\s/.test(src[i])) i++;
    else if (/\s/.test(out[j])) j++;        // the space or newlines a removed comment leaves
    else return false;
  }
  return j === out.length;
}
var JOINED = (fs.readFileSync(path.join(ROOT, 'ui', 'shell.html'), 'utf8').match(/<!-- join [^\s:]+/g) || []).map(function (t) { return t.slice(10); });
[['public', pub], ['preview', prev]].forEach(function (p) {
  var bad = [], n = 0;
  ['ui', 'engines', 'layers', 'scenarios', 'site'].forEach(function (d) {
    var dir = path.join(p[1].dir, d);
    if (!fs.existsSync(dir)) return;
    relFiles(dir).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
      var out = fs.readFileSync(path.join(dir, f), 'utf8'), name = d + '/' + f, sp = path.join(ROOT, name);
      if (JOINED.indexOf(name) >= 0) return;   // built from parts: 'joined scripts' below compares it with them
      n++;
      if (!fs.existsSync(sp)) { bad.push(name + ' has no source'); return; }
      var src = fs.readFileSync(sp, 'utf8'), body = out.slice(STRIP.BANNER.length);
      try { new vm.Script(out, { filename: name }); } catch (e) { bad.push(name + ' does not compile'); return; }
      if (out.indexOf(STRIP.BANNER) !== 0) bad.push(name + ' has no banner');
      else if (out.split('\n').length !== src.split('\n').length) bad.push(name + ' line count changed');
      else if (!onlyComments(src, body)) bad.push(name + ' lost more than comments');
    });
  });
  check('STRIP', p[0] + ': deployed .js', n + ' files, ' + bad.length + ' bad ' + bad.slice(0, 3).join('; '),
    n > 100 && !bad.length ? 'each has the licence banner and source link, compiles, keeps its line count, lost only comments and whitespace' : null);
  var lab = relFiles(path.join(ROOT, 'lab')), labBad = lab.filter(function (f) {
    var q = path.join(p[1].dir, 'lab', f);
    return !fs.existsSync(q) || !fs.readFileSync(q).equals(fs.readFileSync(path.join(ROOT, 'lab', f)));
  });
  check('STRIP', p[0] + ': lab/', lab.length + ' files, ' + labBad.length + ' differ from the repo',
    lab.length && !labBad.length ? 'the separately built bundle is byte-identical' : null);
});
/* THE NS SAVANNAH (owner, 2027-01-01): on the test site only. shipFault is asked about both builds, then about damaged ones (INJECTED). */
function shipFault(dir, want) {
  var has = ['ui', 'engines'].map(function (d) { var q = path.join(dir, d, 'nss'); return fs.existsSync(q) ? relFiles(q).map(function (f) { return d + '/nss/' + f; }) : []; }); has = has[0].concat(has[1]);
  if (/nss(?!-booklet)/.test(fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8'))) return 'the sitemap names her page';
  var link = /nss\/console|TEST-SITE-ONLY/.test(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')); if (!want) return has.length ? has.length + ' of her files are in it' : link ? 'the front page names her page' : null;
  if (!/<a class="go" href="ui\/nss\/console">/.test(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'))) return 'no link on the front page';
  var home = has.filter(function (f) { return /\.md$|components|reactor\.html|nss_reactor_page/.test(f); }); if (home.length) return 'work pages: ' + home.join(', ');
  var page = path.join(dir, 'ui', 'nss', 'console.html'); if (!fs.existsSync(page)) return 'no control room'; var refs = fs.readFileSync(page, 'utf8').match(/(?:src|href)="[^"#][^"]*\.(?:js|css)[^"]*"/g) || [];
  var bad = refs.filter(function (r) { var u = /"([^"?]+)(\?v=[^"]+)?"/.exec(r); return !u[2] || !fs.existsSync(path.join(dir, 'ui', 'nss', u[1])); }); return refs.length < 40 ? 'loads only ' + refs.length + ' files' : bad.length ? 'missing or not stamped: ' + bad[0] : null;
}
(function () {
  var a = shipFault(pub.dir, false), b = shipFault(prev.dir, true); check('SHIP', 'public', 'the NS Savannah: ' + (a || 'not in it, not named'), a ? null : 'she is not released');
  var l = shipFault(OUT, false); check('SHIP', 'this tree', 'the NS Savannah: ' + (l || 'not in it, not named'), l ? null : 'only the channel preview carries her'); check('SHIP', 'preview', 'the NS Savannah: ' + (b || 'her control room, all it loads, a link to it'), b ? null : 'the test site carries her, without her work pages');
  var gone = path.join(prev.dir, 'engines', 'nss', 'nss_core.js'), keep = fs.readFileSync(gone), note = path.join(prev.dir, 'ui', 'nss', 'OPEN_FINDINGS.md'); fs.unlinkSync(gone); var c = shipFault(prev.dir, true); fs.writeFileSync(gone, keep); fs.writeFileSync(note, 'x'); var d = shipFault(prev.dir, true); fs.unlinkSync(note);
  var map = path.join(prev.dir, 'sitemap.xml'), was = fs.readFileSync(map); fs.appendFileSync(map, 'ui/nss/console'); var m = shipFault(prev.dir, true); fs.writeFileSync(map, was);
  var e = shipFault(prev.dir, false); check('SHIP', 'INJECTED: an engine file lost, a note published, her page in the sitemap, her build taken for the public one', [c, d, m, e].join(' | '), /^missing/.test(c) && /^the sitemap/.test(m) && /^work pages/.test(d) && /of her files/.test(e) ? 'all four are seen' : null);
})();
/* HER PAGE (owner, 2027-01-01): ns-savannah.html (TEST_PAGES) with its pictures site/shots/nss-*, on the test site only, until 1.13 or 1.14, and with it her booklet nss-booklet.html and its PDF. The public build is read
 * file by file for the two pages, a picture, the PDF, their addresses in the sitemap, and their names in any page, script or style. site/telemetry.js alone may name it: the list of page names the counters know.
 * Asked about three builds, then about damaged ones (INJECTED), one fault for each thing it looks for. */
var testM = /const TEST_PAGES = \[([\s\S]*?)\];/.exec(buildSrc), TEST_PAGES = testM ? (testM[1].match(/'([^']+\.html)'/g) || []).map(function (s) { return s.replace(/'/g, ''); }) : [];
var HERS = /ns-savannah|nss-booklet|shots\/nss-/, HER_PDF = 'site/nss-booklet.pdf';
function pageFault(dir, want) {
  var all = relFiles(dir), pics = all.filter(function (f) { return /^site\/shots\/nss-/.test(f); }), read = function (f) { return fs.readFileSync(path.join(dir, f), 'utf8'); };
  var pdf = all.filter(function (f) { return /\.pdf$/.test(f); }), sm = read('sitemap.xml'), named = ['ns-savannah', 'nss-booklet'].filter(function (n) { return sm.indexOf('/' + n) >= 0; }), pages = TEST_PAGES.filter(function (f) { return all.indexOf(f) >= 0; }), open_ = all.filter(function (f) { return /\.html$/.test(f) && /<!-- (?:NOT-READY|TEST-SITE-ONLY):/.test(read(f)); });
  if (open_.length) return 'a mark is left in ' + open_[0];
  if (!want) {
    if (pages.length) return 'the page is in it: ' + pages[0];
    if (pics.length) return 'her pictures are in it: ' + pics[0];
    if (pdf.length) return 'a PDF is in it: ' + pdf[0];
    if (named.length) return 'the sitemap names ' + named[0];
    var said = all.filter(function (f) { return /\.(?:html|js|css|json|txt|xml|webmanifest)$|^_/.test(f) && f !== 'site/telemetry.js' && HERS.test(read(f)); });
    return said.length ? 'named in ' + said[0] : null;
  }
  if (!TEST_PAGES.length || pages.length !== TEST_PAGES.length) return 'the page is missing: ' + TEST_PAGES.filter(function (f) { return pages.indexOf(f) < 0; }).join();
  if (named.length < 2) return 'the sitemap leaves one out';
  if (pdf.join() !== HER_PDF || fs.statSync(path.join(dir, HER_PDF)).size < 1e6) return 'the PDF is missing';
  var away = ['index.html', 'about.html'].filter(function (f) { return !/<a [^>]*href="ns-savannah"/.test(read(f)); }); if (away.length) return 'no link on ' + away[0];
  var html = read('ns-savannah.html'), asks = (html.match(/site\/shots\/[\w.-]+/g) || []), gone = asks.filter(function (f) { return all.indexOf(f) < 0; });
  if (gone.length) return 'asks for a missing picture: ' + gone[0];
  if (!/href="ui\/nss\/console"/.test(html)) return 'no way to her control room';
  if (!/href="nss-booklet"/.test(html)) return 'no link to the booklet';
  var bk = read('nss-booklet.html'), want2 = (bk.match(/site\/shots\/[\w.-]+/g) || []), lost = want2.filter(function (f) { return all.indexOf(f) < 0; });
  if (lost.length) return 'the booklet asks for a missing picture: ' + lost[0];
  if (want2.length < 20) return 'the booklet shows only ' + want2.length + ' pictures';
  if (!/href="ns-savannah"/.test(bk)) return 'no way back from the booklet';
  if ([html, bk].some(function (t) { return !/href="site\/nss-booklet\.pdf(?:\?[^"]*)?"/.test(t); })) return 'no link to the PDF';
  return asks.length < 10 ? 'shows only ' + asks.length + ' pictures' : null;
}
(function () {
  [['public', pub.dir, false], ['this tree', OUT, false], ['preview', prev.dir, true]].forEach(function (b) {
    var f = pageFault(b[1], b[2]); check('SHIP', b[0], 'her page: ' + (f || (b[2] ? 'there, linked twice, every picture with it' : 'no page, picture, sitemap entry or link')), f ? null : 'test site only');
  });
  /* damage a file, ask, put it back. text null: the file is taken away */
  var hurt = function (dir, want, f, change) { var p = path.join(dir, f), was = fs.existsSync(p) ? fs.readFileSync(p) : null, t = change(was === null ? '' : was.toString()); if (t === null) fs.rmSync(p, { force: true }); else fs.writeFileSync(p, t); var r = pageFault(dir, want); if (was === null) fs.rmSync(p, { force: true }); else fs.writeFileSync(p, was); return String(r); };
  var add = function (x) { return function (t) { return t + x; }; }, cut = function (x) { return function (t) { return t.split(x).join(''); }; }, none = function () { return null; };
  var P = [['ns-savannah.html', add('x'), /^the page is in it/], ['site/shots/nss-cut.webp', add('x'), /^her pictures/], ['sitemap.xml', add('/ns-savannah'), /^the sitemap names ns-/], ['nss-booklet.html', add('x'), /^the page is in it: nss-booklet/], ['site/shots/nss-cover.webp', add('x'), /^her pictures/], ['site/nss-booklet.pdf', add('x'), /^a PDF is in it/],
    ['sitemap.xml', add('/nss-booklet'), /^the sitemap names nss-/], ['about.html', add('<a href="nss-booklet">'), /^named in about/], ['index.html', add('<a href="site/nss-booklet.pdf">'), /^named in index/], ['about.html', add('<a href="ns-savannah">'), /^named in about/],
    ['manuals/index.html', add('<a href="../ns-savannah">'), /^named in manuals/], ['site/nav.js', add('"ns-savannah"'), /^named in site\/nav/], ['index.html', add('<!-- TEST-SITE-ONLY: x -->'), /^a mark is left/]];
  var T = [['ns-savannah.html', none, /^the page is missing/], ['sitemap.xml', cut('ns-savannah'), /^the sitemap leaves/], ['sitemap.xml', cut('nss-booklet'), /^the sitemap leaves/], ['nss-booklet.html', none, /^the page is missing: nss-booklet/], ['site/nss-booklet.pdf', none, /^the PDF is missing/],
    ['ns-savannah.html', cut('href="nss-booklet"'), /^no link to the booklet/], ['nss-booklet.html', cut('href="ns-savannah"'), /^no way back/], ['site/shots/nss-steam_large.webp', none, /^the booklet asks for/], ['nss-booklet.html', cut('site/nss-booklet.pdf'), /^no link to the PDF/], ['index.html', cut('href="ns-savannah"'), /^no link on index/], ['about.html', cut('href="ns-savannah"'), /^no link on about/],
    ['site/shots/nss-side_2400.webp', none, /^asks for a missing picture: site\/shots\/nss-side_2400/], ['ns-savannah.html', cut('ui/nss/console'), /^no way/], ['ns-savannah.html', add('<!-- NOT-READY: x -->'), /^a mark is left/]];
  [['public', pub.dir, false, P], ['preview', prev.dir, true, T]].forEach(function (b) {
    var miss = b[3].map(function (c) { return [c[0], hurt(b[1], b[2], c[0], c[1]), c[2]]; }).filter(function (c) { return !c[2].test(c[1]); });
    check('SHIP', 'INJECTED, ' + b[0], b[3].length + ' damaged builds, not seen: ' + (miss.map(function (c) { return c[0] + ' (' + c[1] + ')'; }).join(', ') || 'none'), miss.length || pageFault(b[1], b[2]) ? null : 'each fault is named, and the build is whole again after');
  });
})();
/* THE STYLESHEETS (2026-12-28, tools/strip_css.js): same proof, on both channels. `sheetFault` is asked about every published sheet, then about three
 * damaged ones (INJECTED), so the check itself is known to see an unstripped sheet, a lost rule and a missing banner. */
var CSS = require(path.join(ROOT, 'tools', 'strip_css.js'));
function sheetFault(src, out) {
  if (out.indexOf(CSS.BANNER) !== 0) return 'no banner';
  var body = out.slice(CSS.BANNER.length), left = (body.replace(/"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|url\([^)]*\)/g, '').match(/\/\*[\s\S]*?\*\//g) || []).filter(function (c) { return c.replace(/\s/g, '') !== '/**/' && !CSS.NOTICE.test(c); });
  if (left.length) return left.length + ' comments left';
  if (body.split('\n').length !== src.split('\n').length) return 'line count changed';
  return onlyComments(src, body) ? null : 'lost more than comments';
}
[['public', pub], ['preview', prev]].forEach(function (p) {
  var bad = [], n = 0, want = 0;   // want: the sheets of the source, less those the build leaves at home
  ['ui', 'site'].forEach(function (d) {
    want += relFiles(path.join(ROOT, d)).filter(function (f) { return /\.css$/.test(f) && (p[0] === 'preview' || !/^nss\//.test(f)); }).length;   // ui/nss: the NS Savannah, on the test site only
    relFiles(path.join(p[1].dir, d)).filter(function (f) { return /\.css$/.test(f); }).forEach(function (f) {
      var name = d + '/' + f, e = sheetFault(fs.readFileSync(path.join(ROOT, name), 'utf8'), fs.readFileSync(path.join(p[1].dir, name), 'utf8')); n++; if (e) bad.push(name + ' ' + e);
    });
  });
  check('STRIP', p[0] + ': deployed .css', n + ' sheets of ' + want + ', ' + bad.length + ' bad ' + bad.slice(0, 3).join('; '),
    n === want && !bad.length ? 'each has the licence banner and source link, no comment but a licence notice, its line count and all its rules' : null);
});
(function () {
  var src = fs.readFileSync(path.join(ROOT, 'ui', 'shell.css'), 'utf8'), out = CSS.stripCss(src, 'shell.css'), k = out.indexOf('}', out.length >> 1), k2 = out.lastIndexOf('}', k - 1);
  var got = [sheetFault(src, CSS.BANNER + src), sheetFault(src, out.slice(0, k2 + 1) + out.slice(k + 1).replace(/^/, out.slice(k2 + 1, k + 1).replace(/[^\n]/g, ''))), sheetFault(src, out.slice(CSS.BANNER.length))];
  check('STRIP', 'INJECTED: a sheet with its comments, one without a rule, one without the banner', got.join(' | '),
    /^\d+ comments left$/.test(got[0]) && got[1] === 'lost more than comments' && got[2] === 'no banner' ? 'all three are seen' : null);
})();
// each is a way a comment scanner corrupts a sheet. Expected text is exact
[
  ['a::before { content: "/* no */"; } /* c */', 'a::before { content: "/* no */"; } '],
  ["a{content:'it\\'s /* no */'}/*c*/", "a{content:'it\\'s /* no */'}"],
  ['a{background:url(img/*.png)}/*c*/', 'a{background:url(img/*.png)}'],
  ['a{background:url( "x/*y.png" ) /* c */ 0 0}', 'a{background:url( "x/*y.png" ) 0 0}'],
  ['.a/* x */.b{} .a /* x */.b{} .a/* x */ .b{}', '.a/**/.b{} .a .b{} .a .b{}'],
  ['/*! keep */\n  a{}/* Copyright 2020 X */ /* gone */', '/*! keep */\na{}/* Copyright 2020 X */ '],
  ['a,/* x\n y */b{\n    c: d; /* e */\n  }', 'a,\nb{\nc: d;\n}']
].forEach(function (c) {
  var got; try { got = CSS.stripCss(c[0], 'fixture').slice(CSS.BANNER.length); } catch (e) { got = 'THROW ' + e.message; }
  check('STRIP', 'css fixture ' + JSON.stringify(c[0]).slice(0, 44), JSON.stringify(got), got === c[1] ? 'strings, url(), selectors and licence notices survive; comments go' : null);
});
// Code that reads its own text at run time would see the stripped copy. None exists today; a new one must be looked at.
var readers = [];
['ui', 'engines', 'layers', 'scenarios', 'site'].forEach(function (d) {
  relFiles(path.join(pub.dir, d)).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
    var t = fs.readFileSync(path.join(pub.dir, d, f), 'utf8');
    if (/\bfetch\(|XMLHttpRequest|currentScript|Function\.prototype\.toString|new Function\(|\beval\(/.test(t) &&
        d + '/' + f !== 'site/telemetry.js') readers.push(d + '/' + f);
  });
});
check('STRIP', 'public: runtime source readers', readers.length ? readers.join(', ') : 'none',
  readers.length === 0 ? 'no shipped script fetches or introspects code (site/telemetry.js only POSTs a report)' : null);
// tokenizer fixtures: each is a way a comment scanner corrupts code. Expected text is exact.
[
  ['var a = "//x /* y */";', 'var a = "//x /* y */";'],
  ["var a = '\\'//';  // c", "var a = '\\'//';"],
  ['var t = `a // ${ "/*" + `n${1}//` } b`; /* c */', 'var t = `a // ${ "/*" + `n${1}//` } b`;'],
  ['var r = /\\/\\*[/]x/g; // c', 'var r = /\\/\\*[/]x/g;'],
  ['var q = a / b / c; // d', 'var q = a / b / c;'],
  ['i++ / 2 // c\n/* x\n y */\nz()', 'i++ / 2\n\n\nz()'],
  ['function f(){return /re\\/\\//.test(s) // c\n}', 'function f(){return /re\\/\\//.test(s)\n}'],
  ['if (x) {\n    f(); // c\n  }', 'if (x) {\nf();\n}']
].forEach(function (c) {
  var got; try { got = STRIP.strip(c[0], 'fixture').slice(STRIP.BANNER.length); } catch (e) { got = 'THROW ' + e.message; }
  check('STRIP', 'fixture ' + JSON.stringify(c[0]).slice(0, 40), JSON.stringify(got),
    got === c[1] ? 'string, template, regex and division text survives; comments go' : null);
});
// G2 (perf plan section 7): bytes are deterministic, so this does not flake. The caps sit about 10 % above
// the measured values. Requests re-measured 2026-12-16 at 86 (the Simplified PWR board added 3 files,
// #950 Phase 1b); cap re-set to ceil(86 * 1.1) = 95. Bytes re-measured 2026-12-22 at 3520 KB: the two #878 walkthroughs crossed
// the old 3500. Cap 3600, tighter than 10 % on purpose: the next crossing should be looked at. The manual is 30 % of it (#935).
// Requests 2026-12-24: 96, looked at: the phone view (a script and a stylesheet) and the Instructor's two scripts. Cap 100.
// Bytes 2026-12-28: 3,427 KB with the comments out of the stylesheets, 3,607 KB with them in; cap 3600 -> 3500.
var G2_BYTES = 3500 * 1024, G2_REQUESTS = 100;
var pubHtml = pub.html, refs = [], rm_, reRef = /(?:src|href)="([^"?#]+\.(?:js|css))[^"]*"/g;
// The late files (#935) are named by the page and not loaded by it, so they are counted apart. That is only honest while
// a browser really ignores the tag: verify_late_load compares these numbers with the requests the page makes.
var LATE_RE = /<link\s+rel="late-script"[^>]*?\shref="([^"?#]+)[^"]*"[^>]*>/g, lateRefs = [];
pubHtml.replace(LATE_RE, function (m, f) { lateRefs.push(f); });
var startHtml = pubHtml.replace(LATE_RE, '');
while ((rm_ = reRef.exec(startHtml))) if (!/^(https?:|\/)/.test(rm_[1])) refs.push(rm_[1]);
var shipped = Buffer.byteLength(pubHtml);
refs.forEach(function (r) {
  var q = path.join(pub.dir, 'ui', r);
  if (fs.existsSync(q)) shipped += fs.statSync(q).size;
});
check('STRIP', 'G2 public: bytes ui/shell.html loads', (shipped / 1024).toFixed(0) + ' KB of ' + (G2_BYTES / 1024) + ' KB',
  shipped <= G2_BYTES ? 'under the cap (6,907 KB before stripping)' : null);
var lateKB = lateRefs.map(function (f) { var q = path.join(pub.dir, 'ui', f); return f + ' ' + (fs.existsSync(q) ? (fs.statSync(q).size / 1024).toFixed(0) : '?') + ' KB'; });
check('STRIP', 'G2 public: files loaded only when opened', lateKB.join(', ') || 'none',
  lateRefs.slice().sort().join() === 'manual_md.js,site_docs.js' && lateRefs.every(function (f) { return refs.indexOf(f) === -1; })
    ? 'the manual and the About pages, and nothing else is left out of the two counts' : null);
check('STRIP', 'G2 public: requests ui/shell.html makes', refs.length + ' of ' + G2_REQUESTS,
  refs.length <= G2_REQUESTS ? 'script and stylesheet requests under the cap' : null);

/* The joined scripts (site/build_site.js): the published page runs the same scripts in the same order as the repo's page. */
(function () {
  var src = fs.readFileSync(path.join(ROOT, 'ui', 'shell.html'), 'utf8'), blocks = [], re = /<!-- join (\S+?)(?:: [^>]*)? -->([\s\S]*?)<!-- \/join -->/g, m, bad = [];
  while ((m = re.exec(src))) blocks.push({ to: m[1], parts: (m[2].match(/<script src="[^"]+/g) || []).map(function (t) { return t.slice(13); }), all: (m[2].match(/<script/g) || []).length });
  blocks.forEach(function (b) {
    var out = fs.readFileSync(path.join(pub.dir, b.to), 'utf8'), at = 0;
    if (b.parts.length !== b.all) bad.push(b.to + ' drops a script');
    b.parts.forEach(function (f) { var t = fs.readFileSync(path.join(pub.dir, 'ui', f), 'utf8'), i = out.indexOf(t, at); if (i < 0) bad.push(f + ' is not in ' + b.to + ' at its place'); else at = i + t.length; if (refs.indexOf(f) >= 0) bad.push(f + ' is loaded twice'); });
    if (refs.filter(function (r) { return 'ui/' + r === b.to; }).length !== 1) bad.push('the page does not load ' + b.to + ' once');
    try { new Function(out); } catch (e) { bad.push(b.to + ': ' + e.message); }
  });
  check('STRIP', 'joined scripts', blocks.map(function (b) { return b.to + ' ' + b.parts.length; }).join(', '), blocks.length === 2 && !bad.length ? 'every part whole, in the page order, loaded once' : null);
  if (bad.length) console.log('  ' + bad.join('\n  '));
}());

[pub.dir, prev.dir].forEach(function (d) {
  try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* scratch dir */ }
});

report();

// ---------------------------------------------------------------- report
function report() {
  try { fs.rmSync(OUT, { recursive: true, force: true }); } catch (e) { /* scratch dir */ }
  var byRule = {};
  findings.forEach(function (f) { (byRule[f.rule] = byRule[f.rule] || []).push(f); });
  ['BUILD', 'PAGES', 'MANUALS', 'SITEMAP', 'LAB', 'SHELL', 'BANNER', 'SHIP', 'RETIRED', 'STRIP', 'BUST', 'NOCACHE'].forEach(function (r) {
    var all = byRule[r] || [], bad = all.filter(function (f) { return !f.why; });
    if (!all.length) return;
    console.log('\n' + B + (bad.length ? R + 'FAIL' : G + 'PASS') + X + '  ' + B + r + X +
      D + '  (' + all.length + ' check' + (all.length === 1 ? '' : 's') + ', ' +
      bad.length + ' failed)' + X);
    bad.forEach(function (f) {
      console.log(R + '  ✗' + X + ' ' + f.where + D + '  ' + f.text + X);
    });
  });

  var bad = violations.length;
  console.log('\n' + B + '─'.repeat(42) + X);
  console.log(B + (bad ? R + 'SITE BUILD: FAIL' : G + 'SITE BUILD: OK') + X +
    '  ' + findings.length + ' checks, ' + bad + ' failed' +
    D + '  ·  ' + stampedNote() + X);
  if (bad) {
    console.log(D + 'The published site is assembled by site/build_site.js. Every local css/js\n' +
      'url in a served page must carry ?v=<build stamp>, or a release serves new HTML\n' +
      'against the previous release\'s stylesheet (#470); and every html in the output\n' +
      'must be a declared page, or a dev harness is live on the public domain.' + X);
  }
  process.exit(bad ? 1 : 0);
}
// Tolerates being called from the early exit above, where the build failed and neither of
// these has been counted yet — `var` hoists them to undefined rather than throwing.
function stampedNote() {
  return (versioned ? versioned + ' asset urls, ' : '') +
    (OUT_HTML ? OUT_HTML.length + ' html files, ' : '') + 'stamp ' + STAMP;
}
