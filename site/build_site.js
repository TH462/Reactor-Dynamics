/* build_site.js — assemble the PUBLISHABLE site into dist-site/.
 *
 *   node site/build_site.js        (after stamp_version.js and make_download.js)
 *
 * WHY THIS EXISTS. The deploy used to publish the repository root and rely on
 * an ignore file to hold back everything that is not the website. Cloudflare Pages
 * has no equivalent and no ignore file at all, so on that host the same arrangement
 * publishes `test/`, `Blueprint/`, `Manuals/`, `Diagnostic/` and the three dev
 * harness pages. Nothing there is secret — the repository is public — but
 * `test_pwr.html` and friends become reachable dev harnesses on the live domain,
 * and the deploy carries several hundred files nobody asked for.
 *
 * Publishing the root was always the fragile choice. It only looked safe because an
 * ignore file was quietly carrying it, and that prop disappears on the host change.
 *
 * ---------------------------------------------------------- an allowlist that checks itself
 * The copy list below is hand-written, which makes it exactly the kind of
 * hand-maintained map that ends up testing itself: forget a directory and the build
 * cheerfully produces a site with a missing stylesheet.
 *
 * So it does not stand alone. After copying, every local `src=` and `href=` in every
 * published HTML file is RESOLVED against what was actually copied, and a single
 * miss fails the build. The allowlist decides what to include; the reference walk
 * decides whether that was enough. Adding a page or an asset directory cannot
 * silently half-deploy — either it is reachable or the build stops.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
/* RD_SITE_OUT exists so test/run_site_build.js can build somewhere harmless and assert on the
 * REAL output. Without it the only way to check this file was to read it, and a source read is
 * what let the #470 cache-bust ship unguarded — see that runner's header. Default unchanged. */
const OUT = process.env.RD_SITE_OUT || path.join(ROOT, 'dist-site');

/* The public site: eight pages plus the directories they and the control room pull
 * from. Derived from a reference scan of the shipped HTML, not from memory. */
const PAGES = ['index.html', 'about.html', 'physics.html', 'roadmap.html',
               'download.html', 'changelog.html', 'privacy.html', 'legal.html',
               // Pages serves this for any unmatched path; Vercel supplies its own,
               // which is why one never existed here. An ordinary page, listed with the
               // rest so test/run_site_meta.js and this file agree on what the site is.
               '404.html'];
const DIRS = ['site', 'ui', 'engines', 'layers', 'scenarios', 'lab'];

/* App pages: served and link-checked like ui/shell.html, but NOT content destinations. So they
 * are not in PAGES: not in the sitemap, not extensionless-rewritten (they carry no .html links),
 * and not cache-busted (lab/ asset names are already content-hashed, so a new build is a new
 * URL). lab/ is the Fission Sandbox, a separately built bundle copied as-is from Project_Gadget;
 * it uses relative ./assets/ so it must be served at /lab/ (see the _redirects line below). */
const APP_PAGES = ['lab/index.html'];

/* Root pages that deliberately DO NOT ship. Declared here rather than inferred, because
 * this file is now the only statement of what the site is: `.vercelignore` used to name
 * them and was deleted with `vercel.json` when the Vercel Git integration went (#413), and
 * Cloudflare Pages honours no ignore file at all. These are dev harnesses — they load an
 * engine directly, with no shell, no control layer and no flag gating — so reaching one on
 * the live domain is a bug, not a feature.
 *
 * PAGES + NOT_PUBLISHED must TOTAL the root `*.html` glob: `test/run_site_meta.js` proves
 * the partition, so a new root page cannot exist without some file saying whether it ships.
 * That is the property `.vercelignore` used to provide, kept rather than dropped. */
const NOT_PUBLISHED = ['test_pwr.html', 'test_pwr2.html', 'test_bwr.html', 'test_rbmk.html'];

/* THE SAME RULE, ONE DIRECTORY DOWN — and it was missing, which is not hypothetical (#476).
 * NOT_PUBLISHED partitions the root `*.html` glob and nothing else, while the DIRS loop below
 * copies each directory WHOLESALE. So `ui/test_panel/` shipped, and on 2026-08-12 both of its
 * pages answered 200 on the live domain:
 *
 *     https://reactordynamics.com/ui/test_panel/board_check      200, 90,568 bytes
 *     https://reactordynamics.com/ui/test_panel/lane_reference   200, 13,755 bytes
 *
 * They are dev harnesses — the same category the paragraph above calls "a bug, not a feature"
 * — and being one directory deeper was the whole of their exemption. Nothing links to them, so
 * the reference walk never had an opinion either way.
 *
 * Keyed by the DIRS entry rather than a flat name set, because `copyDir`'s prune is checked at
 * the TOP LEVEL of the directory it is given (the recursive call passes no prune), which is
 * exactly where `test_panel` sits. A bare name would silently do nothing one level deeper.
 * test/run_site_build.js proves the result rather than the intent: it requires every `*.html`
 * in the built output to be a declared page, so a new dev page anywhere under a published
 * directory is a red rather than a live url. */
const WITHHELD_DIRS = { ui: new Set(['test_panel']) };

/* Generated earlier in the build. `download/` may be absent on a bare local run and
 * that is not an error — the page degrades to no metadata line. */
const OPTIONAL = ['robots.txt'];
const OPTIONAL_DIRS = ['download'];

/* THE DEPLOY BUILD CHAIN, and the one declaration of it in the repo. These three run in
 * this order as the Pages build command and must not reach the published tree.
 *
 * `test/run_portable.js` reads this set and proves every script here — and every sibling
 * each one shells out to, e.g. tools/make_portable.js — actually EXISTS. That check used
 * to ask a different question ("is .vercelignore hiding it from the build machine?"),
 * which is meaningless on Pages, where nothing is excluded. The underlying invariant is
 * the same one #258 cost a release: the build command cannot run a file that is not there,
 * and a deploy failure reports it as a bare `exited with 1` long after the fact. */
const BUILD_ONLY = new Set(['stamp_version.js', 'make_download.js', 'build_site.js', 'build_manuals.js']);

// ---------------------------------------------------------------- copy
function copyDir(src, dst, prune) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (prune && prune.has(name)) continue;
    const s = path.join(src, name), d = path.join(dst, name);
    const st = fs.statSync(s);
    if (st.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let files = 0;
const count = (dir) => {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    fs.statSync(p).isDirectory() ? count(p) : files++;
  }
};

for (const p of PAGES) {
  if (!fs.existsSync(path.join(ROOT, p))) throw new Error('missing page: ' + p);
  fs.copyFileSync(path.join(ROOT, p), path.join(OUT, p));
}
for (const d of DIRS) {
  copyDir(path.join(ROOT, d), path.join(OUT, d), d === 'site' ? BUILD_ONLY : WITHHELD_DIRS[d]);
}

/* THE OPERATOR MANUALS, as static pages (SEO). Generated from Manuals/*.md by
 * site/build_manuals.js into manuals/<slug>.html. They are pages like any other: every loop
 * below that walks PAGES walks ALL_PAGES, so a dead link in a manual fails the build. */
const MANUALS = require('./build_manuals.js').buildManuals(OUT);
const MANUAL_PAGES = MANUALS.pages;
const ALL_PAGES = PAGES.concat(MANUAL_PAGES);
/* COMMENTS ARE STRIPPED FROM THE DEPLOYED COPY ONLY (perf plan item 2): half the shipped bytes
 * were comments. Names and line numbers stay; the banner keeps the AGPL notice and the source
 * link. strip() throws if a result does not compile or its code tokens change, which fails the
 * build. lab/ (a separate bundle) and download/ are not touched, and tools/make_portable.js
 * reads the repo, not this output, so the offline file keeps its comments. Runs on every
 * channel, after the copy, so test/run_site_build.js sees the same output as the deploy. */
const { strip } = require('../tools/strip_comments.js');
let strippedFiles = 0;
DIRS.filter((d) => d !== 'lab').map((d) => path.join(OUT, d)).forEach(function stripDir(dir) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) stripDir(p);
    else if (n.endsWith('.js')) { fs.writeFileSync(p, strip(fs.readFileSync(p, 'utf8'), path.relative(OUT, p))); strippedFiles++; }
  }
});
console.log('stripped comments from ' + strippedFiles + ' deployed .js files');

for (const f of OPTIONAL) {
  if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
}
for (const d of OPTIONAL_DIRS) {
  if (fs.existsSync(path.join(ROOT, d))) copyDir(path.join(ROOT, d), path.join(OUT, d));
}



// ---------------------------------------------------------------- verify
/* THE PART THAT MAKES THE ALLOWLIST SAFE. Follow every local reference in every
 * published page and confirm it resolves inside the output. Query strings are
 * stripped: `ui/shell.html?engine=pwr` is a reference to a file plus a parameter. */
/* DEV-ONLY blocks are DELETED from published pages, not CSS-hidden: they may link at
 * pages in NOT_PUBLISHED (the PWR2 preview, #479), and a hidden dead link is still a dead
 * link — checkHtml below would (rightly) fail the build on it. This pass runs FIRST: both
 * the completeness scan and the extensionless rewrite read the stripped copy. */
let devOnlyStripped = 0;
PAGES.forEach((rel) => {
  const abs = path.join(OUT, rel);
  let src = fs.readFileSync(abs, 'utf8');
  const next = src.replace(/[ \t]*<!-- DEV-ONLY-START[\s\S]*?<!-- DEV-ONLY-END -->\r?\n?/g, '');
  if (next !== src) { devOnlyStripped++; fs.writeFileSync(abs, next); }
});
if (devOnlyStripped) console.log(`stripped DEV-ONLY block(s) from ${devOnlyStripped} page(s)`);
/* ------------------------------------------- ui/shell.html, and why it is CHANNEL-GATED
 * The control room carries a DEV-ONLY block too since 2026-08-26: the RETIRED PWR physics
 * engine (six files, 532 KB), which PWR2 replaced *(OWNER RULING, 2026-08-26: "Strip it at
 * build time")*. It is stripped ONLY on the `public` channel, and that condition is the
 * design rather than caution:
 *
 *   - The public site must not carry the retired engine at all. That is the ruling.
 *   - The PREVIEW site is where the owner vets the campaign, the scenarios and the
 *     walkthroughs, and every one of them is authored against the retired engine — which is
 *     why ui/app.js ENGINES.pwr2 carries `freePlayOnly: true`. A feature FLAG can be
 *     overridden by hand on a live site; a deleted <script> tag cannot. An unconditional
 *     strip would take the preview site's guided content with it and leave nowhere to vet it.
 *
 * Making it unconditional later is deleting the `isPublic` branch below. The channel comes
 * from site/channel.js, which site/stamp_version.js writes BEFORE this file runs (see
 * BUILD_ONLY); a bare local run resolves 'dev', so a hand-built dist-site keeps both engines.
 * That is why test/run_site_build.js FORCES the channel and asserts BOTH directions — a strip
 * proved one way only is satisfied by a build that strips everything, or nothing.
 *
 * The retired engine is not deleted from the repo: test_pwr.html, ~30 Node runners and
 * test/measure_pwr2_ab.js all still drive it, and ui/shell.html?engine=pwr still reaches it
 * on any non-public build. */
/* RD_SITE_CHANNEL is the same kind of hook as RD_SITE_OUT above and exists for the same
 * reason: test/run_site_build.js has to build BOTH ways to prove the strip, and site/channel.js
 * is a TRACKED file — a gate that rewrote it to force the answer would be editing the tree it
 * is measuring. The deploy never sets it; there, stamp_version.js has already written the real
 * channel into site/channel.js by the time this runs. */
const CHANNEL = (() => {
  if (process.env.RD_SITE_CHANNEL) return process.env.RD_SITE_CHANNEL;
  const f = path.join(ROOT, 'site', 'channel.js');
  const m = fs.existsSync(f) && /RD_CHANNEL\s*=\s*"([^"]+)"/.exec(fs.readFileSync(f, 'utf8'));
  return m ? m[1] : 'dev';
})();
/* NO SILENT CAPS: say which way it went and what it cost, BOTH times. A build log that is
 * silent about a 532 KB deletion reads identically to one that never attempted it. */
if (CHANNEL === 'public') {
  const abs = path.join(OUT, 'ui', 'shell.html');
  const src = fs.readFileSync(abs, 'utf8');
  const next = src.replace(/[ \t]*<!-- DEV-ONLY-START[\s\S]*?<!-- DEV-ONLY-END -->\r?\n?/g, '');
  if (next === src) throw new Error('ui/shell.html has no DEV-ONLY block — the retired-engine ' +
    'strip found nothing to remove, so a public build would ship it. Restore the markers.');
  fs.writeFileSync(abs, next);
  /* ...and DELETE the files themselves. The DIRS loop above copies engines/ WHOLESALE, so
   * without this they sit on the origin unreferenced: 532 KB of a retired plant, fetchable
   * by url, indistinguishable to anyone reading the deploy from an engine we still ship.
   * The two files PWR2 REUSES are not on this list and must never be — pwr2_shell.js:622
   * throws without RD.PWRInstruments/RD.PWR_CONFIG. Each unlink asserts the file was there:
   * a rename upstream must redden this build, not quietly prune nothing. */
  const RETIRED = ['pwr_thermal.js', 'pwr_pressurizer.js', 'pwr_pressurizer2.js',
                   'pwr_primary.js', 'pwr_steam_generator.js', 'pwr_engine.js'];
  let pruned = 0;
  RETIRED.forEach((f) => {
    const p = path.join(OUT, 'engines', 'pwr', f);
    if (!fs.existsSync(p)) throw new Error('retired-engine prune: engines/pwr/' + f +
      ' is not in the build — the list is stale, so the prune is silently doing less than it says');
    pruned += fs.statSync(p).size;
    fs.unlinkSync(p);
  });
  console.log(`channel=public - stripped the retired PWR engine from ui/shell.html (${src.length - next.length} bytes) and pruned its ${RETIRED.length} files (${pruned} bytes)`);
} else {
  console.log(`channel=${CHANNEL} - ui/shell.html KEEPS the retired PWR engine (public builds strip it)`);
}

const problems = [];
function checkHtml(rel) {
  const abs = path.join(OUT, rel);
  const src = fs.readFileSync(abs, 'utf8');
  const base = path.posix.dirname(rel.replace(/\\/g, '/'));
  const re = /(?:src|href)="([^"]+)"/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const href = m[1];
    if (/^(https?:|data:|mailto:|#|\/\/)/.test(href)) continue;
    // Absolute site paths are served by the host, not resolved from disk here; the
    // only one is the analytics beacon, and it is expected to 404 off its host.
    if (href[0] === '/') continue;
    const target = path.posix.normalize(path.posix.join(base, href.split(/[?#]/)[0]));
    if (!target || target === '.') continue;
    // A reference INTO AN OPTIONAL DIRECTORY THAT WAS NOT BUILT is not a broken link — it is
    // the state OPTIONAL_DIRS declares above ("may be absent on a bare local run and that is
    // not an error"). The walk used to contradict that declaration and throw, which meant
    // `node site/build_site.js` had never once worked on a fresh clone: measured 2026-08-12,
    // with `download/` renamed aside, it dies on `download/latest.zip` and
    // `download/manifest.js`. Invisible because only the deploy host ran it, and there
    // make_download.js runs first. It surfaced the day test/run_site_build.js started running
    // the build in CI. The directory still gets full link-checking whenever it EXISTS, which
    // is every real deploy, so nothing about the deploy's guarantees moves.
    const optional = OPTIONAL_DIRS.some((d) => target === d || target.startsWith(d + '/'));
    if (optional && !fs.existsSync(path.join(OUT, target.split('/')[0]))) continue;
    if (!fs.existsSync(path.join(OUT, target))) problems.push(rel + '  ->  ' + href);
  }
}
ALL_PAGES.forEach(checkHtml);
checkHtml('ui/shell.html');
APP_PAGES.forEach(checkHtml);

/* ------------------------------------------------ EXTENSIONLESS URLS, OUTPUT ONLY
 * Cloudflare Pages redirects `/about.html` to `/about` and there is NO WAY TO TURN THAT
 * OFF. Measured on the live site: every page 308s. So links written as `about.html` cost
 * an extra round trip on every internal click, and — worse — every `rel=canonical` named
 * a URL that redirects away from the one actually served. That is the same defect as the
 * relative `og:image`, reintroduced by the host change.
 *
 * The rewrite happens HERE, in the built output, and NOT in the repo. The repo keeps
 * `about.html` so the site still browses correctly from `file://` with no server, which
 * is a property this project deliberately has — extensionless hrefs would break it, since
 * a local filesystem has no server to resolve `/about` to a file.
 *
 * Deliberately AFTER the reference walk above: that check resolves every href against a
 * real file, which only works while the hrefs still carry `.html`. Verify first, rewrite
 * second. Each rewrite below asserts its target existed, so a typo cannot silently produce
 * a dead link. */
function toExtensionless(href) {
  // Only local .html targets. External, data:, mailto:, anchors and assets are untouched.
  if (/^(https?:|data:|mailto:|#|\/\/)/.test(href)) return null;
  const m = /^(.*?)([^/]+)\.html($|[?#].*$)/.exec(href);
  if (!m) return null;
  const [, dir, base, tail] = m;
  // index.html is the directory itself — `/about/index.html` is served as `/about/`.
  const path = base === 'index' ? (dir || '') : (dir || '') + base;
  return (path === '' ? '/' : path) + tail;
}

let rewrites = 0;
const deadLinks = [];
function rewriteHtml(rel) {
  const abs = path.join(OUT, rel);
  const base = path.posix.dirname(rel.replace(/\\/g, '/'));
  let src = fs.readFileSync(abs, 'utf8');

  src = src.replace(/(\s(?:href|content)=")([^"]+)(")/g, (whole, pre, href, post) => {
    // Canonical and og:url are absolute site URLs; links are relative. Handle both.
    const abs_ = /^https:\/\/reactordynamics\.com\//.test(href);
    const target = abs_ ? href.replace('https://reactordynamics.com', '') : href;
    const next = toExtensionless(target);
    if (next === null) return whole;

    // Prove the file this link USED to point at is actually in the output. A rewrite that
    // invents a URL is worse than the redirect it replaces.
    const resolved = path.posix.normalize(path.posix.join(abs_ ? '' : base, target.split(/[?#]/)[0].replace(/^\//, '')));
    if (!fs.existsSync(path.join(OUT, resolved))) { deadLinks.push(rel + ' -> ' + href); return whole; }

    rewrites++;
    return pre + (abs_ ? 'https://reactordynamics.com' + (next === '/' ? '/' : '/' + next.replace(/^\//, '')) : next) + post;
  });

  fs.writeFileSync(abs, src);
}
ALL_PAGES.forEach(rewriteHtml);
rewriteHtml('ui/shell.html');
if (deadLinks.length) {
  console.error('\nRewrite skipped these — the target is not in the output:');
  deadLinks.forEach((d) => console.error('  ' + d));
  throw new Error(deadLinks.length + ' link(s) point at files dist-site does not contain.');
}

/* ---------------------------------------------- CACHE-BUST THE ASSETS (#470, 2026-08-12)
 *
 * THE PREMISE THE HEADER NOTE BELOW USED TO REST ON WAS FALSE. It said `max-age=14400` was
 * "fine for engine code — it is immutable per deploy and the page that loads it is
 * revalidated". Immutable per deploy, yes; but the URL is IDENTICAL across deploys, so a
 * browser holding last release's `shell.css` serves it against this release's HTML and never
 * asks. Revalidating the PAGE does not help — the page then requests `shell.css` and the
 * cache answers locally.
 *
 * MEASURED after Alpha 1.6.0 shipped, and reported by the owner: the control room's text
 * "crammed on the left edge" with the chart-settings menu "crammed to the left instead of
 * nice columns". Reproduced exactly by serving the release's HTML with the PREVIOUS release's
 * stylesheet — `.lane-chrome` computes `position: static` instead of `absolute`, `.lane-value`
 * spans the full width instead of sitting in the right gutter, and `.cs-row` matches no rule
 * at all. Every crammed element was one whose CSS was NEW in that release, which is the
 * signature of this and of nothing else. It never showed in testing because testing always
 * loads cold.
 *
 * This is the same defect the `_headers` note below already diagnosed for the three version
 * stamps on 2026-08-09 — it just under-called the scope, treating the rest as safe.
 *
 * SO THE URL CARRIES THE BUILD. `?v=<sha>` changes every deploy, so a release is instantly
 * correct while repeat visits WITHIN a release still hit the 4-hour cache. Read from the
 * stamp `stamp_version.js` has already written rather than re-deriving the host env — one
 * source of truth, and it is the file whose whole job is to say which build this is.
 *
 * Deliberately AFTER the reference walk and the extensionless rewrite: both resolve hrefs
 * against real files, and a `?v=` would have to be stripped by every one of them. Verify
 * first, rewrite second, bust third. */
const stampSrc = fs.readFileSync(path.join(__dirname, 'version.js'), 'utf8');
const stampM = /RD_VERSION\s*=\s*"[^"]*?([0-9a-f]{7,40}|dev|preview)"/.exec(stampSrc);
const STAMP = stampM ? stampM[1] : null;
if (!STAMP) throw new Error('site/version.js carries no build stamp — run stamp_version.js first');
// The three files whose job is to BE current are already `no-cache` below; versioning them
// would pin them to the build that emitted them, which is the opposite of what they are for.
const NO_BUST = new Set(['/site/version.js', '/site/release.js', '/download/manifest.js']);
let busted = 0;
function bustAssets(rel) {
  const abs = path.join(OUT, rel);
  const base = path.posix.dirname(rel.replace(/\\/g, '/'));
  let src = fs.readFileSync(abs, 'utf8');
  src = src.replace(/(\s(?:src|href)=")([^"?#]+\.(?:css|js))(")/g, (whole, pre, url, post) => {
    if (/^(https?:|data:|\/\/)/.test(url)) return whole;
    const resolved = path.posix.normalize(path.posix.join(url.startsWith('/') ? '' : base,
      url.replace(/^\//, '')));
    // Same discipline as the rewrite above: never invent a URL for a file we did not publish.
    if (!fs.existsSync(path.join(OUT, resolved))) return whole;
    if (NO_BUST.has('/' + resolved)) return whole;
    busted++;
    return pre + url + '?v=' + STAMP + post;
  });
  fs.writeFileSync(abs, src);
}
ALL_PAGES.forEach(bustAssets);
bustAssets('ui/shell.html');

// /sim must land on the FINAL url, not one that redirects again.
fs.writeFileSync(path.join(OUT, '_redirects'),
  '/sim  /ui/shell?engine=pwr2  302\n' +
  // lab/index.html loads ./assets/..., which only resolves from the trailing-slash url
  '/lab  /lab/  301\n');

// THE VERSION STAMPS MUST NOT BE CACHED FOR FOUR HOURS. Cloudflare Pages defaults static
// assets to `max-age=14400`, which is fine for engine code — it is immutable per deploy and
// the page that loads it is revalidated — but self-defeating for the three files whose ENTIRE
// JOB is to say which build you are looking at. Measured 2026-08-09, right after Alpha 1.5.1:
// the origin served 1.5.1 to every uncached fetch while the owner's browser showed 1.4.0 —
// TWO releases behind, because it had cached release.js hours earlier and `must-revalidate`
// does nothing until max-age expires. The same policy is why version.js appeared to serve a
// stale commit after 1.5.0; that was written off as a self-healing edge blip, and it was not,
// it was this, and it hits every visitor for four hours after every release.
//
// `no-cache` here means "store it, but revalidate every time" — not "do not store". With the
// ETag already present each check is a ~100-byte 304, so the cost is one conditional request
// per page load against a version display that is otherwise wrong for a quarter of a day.
fs.writeFileSync(path.join(OUT, '_headers'),
  ['/site/version.js',      '  Cache-Control: no-cache',
   '/site/release.js',      '  Cache-Control: no-cache',
   '/download/manifest.js', '  Cache-Control: no-cache', ''].join('\n'));

if (problems.length) {
  console.error('\ndist-site is INCOMPLETE — these references do not resolve inside it:');
  problems.forEach((p) => console.error('  ' + p));
  throw new Error(problems.length + ' unresolved reference(s). Add what is missing to ' +
    'DIRS/PAGES in site/build_site.js — do not delete the reference to silence this.');
}

/* ------------------------------------------------------------------- sitemap.xml
 * Every published page, in the canonical form the page ITSELF declares AFTER the extensionless
 * rewrite (read back from the output, so the sitemap cannot name a url the canonical tag
 * disagrees with). 404.html is a page but not a destination; ui/shell.html is the app, not
 * content. lastmod = the source file's last commit date, omitted when git cannot say. */
const cp = require('child_process');
const sitemapRows = [];
ALL_PAGES.filter((p) => p !== '404.html').forEach((rel) => {
  const m = /<link rel="canonical" href="([^"]+)"/.exec(fs.readFileSync(path.join(OUT, rel), 'utf8'));
  if (!m) throw new Error('sitemap: ' + rel + ' declares no canonical url');
  const srcRel = (MANUALS.sources.find((x) => x[0] === rel) || [rel, rel])[1];
  const g = cp.spawnSync('git', ['log', '-1', '--format=%cs', '--', srcRel], { cwd: ROOT, encoding: 'utf8' });
  const lastmod = g.status === 0 && /^\d{4}-\d\d-\d\d$/.test((g.stdout || '').trim()) ? g.stdout.trim() : null;
  sitemapRows.push('  <url><loc>' + m[1].replace(/&/g, '&amp;') + '</loc>' +
    (lastmod ? '<lastmod>' + lastmod + '</lastmod>' : '') + '</url>');
});
fs.writeFileSync(path.join(OUT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  sitemapRows.join('\n') + '\n</urlset>\n');

count(OUT);
console.log('dist-site/  ' + files + ' files  (' + PAGES.length + ' pages + ' + MANUAL_PAGES.length +
  ' manual pages, ' + sitemapRows.length + ' in sitemap.xml, ' +
  DIRS.length + ' asset directories)  — every reference resolves');
console.log('            ' + busted + ' asset urls carry ?v=' + STAMP +
  '  (a release cannot serve new HTML against cached CSS — #470)');
