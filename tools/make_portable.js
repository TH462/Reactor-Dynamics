/* make_portable.js — bundle the control room into ONE self-contained .html file.
 *
 *   node tools/make_portable.js               -> dist/Reactor_Dynamics_1.12.0.html
 *   node tools/make_portable.js <out.html>    -> write somewhere else
 *
 * WHY. The sim already ran offline before this tool existed — every runtime file is a
 * plain global-namespace script, there is no `fetch` anywhere, the operator's manual is
 * pre-packed into ui/manual_md.js, and there are no images or web fonts at all. So
 * `file:///…/ui/shell.html` worked as-is. What it needed was a *folder*, which is not a
 * thing you can email. This collapses the folder into one file: 96 assets (94 scripts +
 * 2 stylesheets) inlined in document order, nothing left to load.
 *
 * GENERATED OUTPUT — never hand-edit the file in dist/. Edit ui/shell.html (or the
 * sources it loads) and re-run. COMMENTS ARE STRIPPED from every inlined script with the same
 * tools/strip_comments.js the deployed site uses (owner, 2026-12-11: "5. Yes" to "strip comments
 * from the offline download too"; plan perf §3 Q1). Names, line structure and code tokens are
 * unchanged — NO identifier minification, so the file stays readable code. AGPL §13 is kept by a
 * source offer instead of by the comments: every script and stylesheet opens with the strip tool's banner, and
 * the file head carries a notice naming the public repository and the licence. Stylesheets go through
 * tools/strip_css.js (2026-12-28); the page's own HTML comments are left as written.
 *
 * THE GUARD IS test/run_portable.js. It calls build() here and asserts the result loads
 * nothing at runtime. The two files the page loads late (link rel="late-script", #935) are put
 * inline here, so the offline copy has them from the start. Add a fetch(), an ES module, a web font or a CDN tag and that gate
 * goes red — which is the point, because otherwise the emailed file breaks silently on
 * a stranger's machine and you never hear about it.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SHELL = path.join(ROOT, 'ui', 'shell.html');
const SHELL_DIR = path.dirname(SHELL);
const { strip } = require('./strip_comments.js'), { stripCss } = require('./strip_css.js');
const SOURCE_URL = 'https://github.com/TH462/Reactor-Dynamics';

// The logo is an <a href="../index.html"> — inside a single file there is no sibling
// landing page to point at. A dead relative link is worse than an outbound one, so it
// goes to the project's public home (the domain legal.html names as the work's home).
// Neutralize it to a plain span here if you would rather ship no outbound link at all.
const HOME_URL = 'https://reactordynamics.com';

// Absolute-path tags that CANNOT be inlined and are dropped, each with its reason.
// An external tag that is not on this list is a HARD ERROR — shipping one silently is
// the exact failure this tool exists to prevent, so it must never be a warning.
// EMPTY, and that is the current correct state (#413). It held the two Vercel analytics
// beacons until the move to Cloudflare, whose Web Analytics collects at the edge and ships
// no script — so ui/shell.html now has no external tags at all. Kept rather than deleted
// because the RULE still applies: an external tag that is not declared here is a HARD
// ERROR, and the next person to add one needs somewhere to declare it with a reason.
// test/run_portable.js also fails on a STALE entry, which is why these two had to go in the
// same change that removed the tags.
const DROP = {};

// The ⚛️ favicon index.html uses, as a data: URI — an emailed file still gets a labelled
// browser tab, and a data: URI is not a network load.
const FAVICON =
  '<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 ' +
  'viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>&#9883;&#65039;</text></svg>">';

function release() {
  const src = fs.readFileSync(path.join(ROOT, 'site', 'release.js'), 'utf8');
  const m = /RD_RELEASE\s*=\s*"([^"]+)"/.exec(src);
  return m ? m[1] : 'unversioned';
}

/* LOCAL scripts the portable build must not contain AT ALL. Distinct from DROP above,
 * which is for absolute/external tags that could never be inlined — these are ordinary
 * repo files that would inline perfectly well and simply have no business in an offline
 * artifact.
 *
 * THE ORDERING TRAP: the deploy runs stamp_version.js BEFORE this script, so by the
 * time we read site/telemetry_endpoint.js it holds the PRODUCTION endpoint. Inlining it
 * would put a live URL inside a file whose whole promise is that it never touches the
 * network — an offline build that phones home, emailed to people who chose it precisely
 * because it does not.
 *
 * Blanking the endpoint would be enough to make it inert, but "cannot fire" and "is not
 * present" are different promises and this build makes the stronger one. test/run_portable.js
 * scans every shipped script for loaders and failed on the `fetch(` in telemetry.js the
 * first time it was wired — that is the guard working, and the right answer to it is to
 * ship neither file rather than to add an exception to the scan.
 *
 * Every caller in ui/app.js already guards on `window.RD && RD.Telemetry`, so absence is
 * a supported state: the consent prompt never opens and the in-sim report form stays
 * hidden, which is correct for a build that has nowhere to send anything. */
const OMIT = {
  '../site/telemetry.js':
    'usage-data client — an offline build collects nothing, and does not carry the code that could.',
  '../site/telemetry_endpoint.js':
    'the endpoint it reads; nothing to point at once the client is gone.',
};

function readAsset(href) {
  const abs = path.join(SHELL_DIR, href);
  if (!fs.existsSync(abs)) throw new Error('missing asset referenced by ui/shell.html: ' + href);
  return fs.readFileSync(abs, 'utf8');
}

function isExternal(src) { return /^(?:[a-z]+:)?\/\//i.test(src) || src[0] === '/'; }

/* Build the bundle in memory. Returns { html, css, js, dropped } — the gate uses the
 * lists to check the tally, and never writes to disk. */
function build() {
  const css = [], js = [], dropped = [], late = [];
  let html = fs.readFileSync(SHELL, 'utf8');

  // --- the home-screen icon and manifest belong to the site; one offline file has no use for them ---
  html = html.replace(/[ \t]*<link\s+rel="(?:manifest|apple-touch-icon)"[^>]*>[ \t]*\r?\n?/g, '');

  // --- so do the canonical url and the link-preview card ---
  html = html.replace(/[ \t]*<link\s+rel="canonical"[^>]*>[ \t]*\r?\n?/g, '')
    .replace(/[ \t]*<meta\s+(?:property="og:|name="twitter:)[^>]*>[ \t]*\r?\n?/g, '');

  // --- this copy says so itself: site/news.js then leaves out the links that need the site ---
  html = html.replace('</head>', '<script>window.RD_OFFLINE = true;</script>\n</head>');

  // --- stylesheets -> <style>, in place so cascade order is preserved -----------
  html = html.replace(/[ \t]*<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>[ \t]*\r?\n?/g,
    function (m, href) {
      if (isExternal(href)) throw new Error('external stylesheet cannot be bundled: ' + href);
      css.push(href);
      // A stylesheet cannot contain "</style>", so no escaping is needed here.
      return '<style>\n/* ===== ' + href + ' ===== */\n' + stripCss(readAsset(href), href) + '\n</style>\n';
    });

  const inlineJs = (src) =>
    // `</script` anywhere in a JS body — even in a comment, which is where the one
    // real case lives (ui/diagram/board/std_pipe.js:6) — would close the tag early
    // and dump the rest of the file into the DOM as text.
    '<script>\n/* ===== ' + src + ' ===== */\n' +
      strip(readAsset(src), src).replace(/<\/script/gi, '<\\/script') + '\n</script>\n';

  // --- late files -> inline too: an offline copy has nowhere to load them from (#935) ---
  html = html.replace(/[ \t]*<link\s+rel="late-script"[^>]*?\shref="([^"]+)"[^>]*>[ \t]*\r?\n?/g,
    function (m, src) {
      if (isExternal(src)) throw new Error('external late script cannot be bundled: ' + src);
      late.push(src);
      return inlineJs(src);
    });

  // --- scripts -> inline, in document order ------------------------------------
  // Matches only src-carrying tags with an empty body: `<script>…code…</script>` has a
  // non-whitespace body and is left untouched (shell.html has none today, but a future
  // inline block must not be silently mangled).
  html = html.replace(/[ \t]*<script\b([^>]*)>[ \t\r\n]*<\/script>[ \t]*\r?\n?/g,
    function (m, attrs) {
      const sm = /\ssrc="([^"]+)"/.exec(attrs);
      if (!sm) return m;
      const src = sm[1];
      if (isExternal(src)) {
        if (DROP[src]) { dropped.push(src); return ''; }
        throw new Error(
          'undeclared external script in ui/shell.html: ' + src +
          '\nA portable build cannot fetch it. Either inline it, or add it to DROP in ' +
          'tools/make_portable.js with the reason it is safe to lose offline.');
      }
      if (OMIT[src]) { dropped.push(src); return ''; }
      js.push(src);
      return inlineJs(src);
    });

  // --- single-file fixups ------------------------------------------------------
  html = html.replace('href="../index.html"', 'href="' + HOME_URL + '" target="_blank" rel="noopener"');
  html = html.replace('</head>', '  ' + FAVICON + '\n</head>');
  html = html.replace(/^<!DOCTYPE html>/i,
    '<!DOCTYPE html>\n<!--\n  Reactor Dynamics — ' + release() + ' — PORTABLE SINGLE-FILE BUILD\n' +
    '  Generated by tools/make_portable.js from ui/shell.html. Do not hand-edit.\n' +
    '  Runs with no server and no network: open it in any desktop browser.\n' +
    '  Script and stylesheet comments are removed from this copy; full source: ' + SOURCE_URL + '\n' +
    '  Licence: GNU AGPL-3.0 (' + SOURCE_URL + '/blob/main/LICENSE).\n' +
    '  Code AGPL-3.0, manuals & training prose CC BY 4.0, (c) 2026 Timothy Holt.\n-->');

  return { html: html, css: css, js: js, dropped: dropped, late: late };
}

// ------------------------------------------------------------------ CLI
if (require.main === module) {
  const b = build();
  const name = 'Reactor_Dynamics_' + release().replace(/[^A-Za-z0-9.]+/g, '_') + '.html';
  const out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'dist', name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, b.html, 'utf8');

  const kb = n => (n / 1024).toFixed(0) + ' KB';
  console.log('\nPORTABLE BUILD - ' + release());
  console.log('  inlined      ' + (b.js.length + b.late.length) + ' scripts, ' + b.css.length + ' stylesheets');
  // Print the REASON the file was actually left out, not a hardcoded one. This said
  // "(declared: analytics beacon)" for everything, so the first OMIT entry —
  // site/telemetry.js, left out for the opposite reason — was logged as an analytics
  // tag. A build log that says the wrong thing confidently is worse than a quiet one.
  b.dropped.forEach(s => console.log('  dropped      ' + s + '  (' + (DROP[s] || OMIT[s] || 'no reason declared') + ')'));
  console.log('  out          ' + path.relative(ROOT, out).replace(/\\/g, '/'));
  console.log('  size         ' + kb(Buffer.byteLength(b.html)));
  console.log('\nOpen it by double-clicking: no server, no network, no install.');
  console.log('Emailing it: ZIP it first. Several mail providers silently strip or');
  console.log('quarantine .html attachments, and the recipient sees nothing at all.\n');
}

module.exports = { build: build, release: release, DROP: DROP, OMIT: OMIT, SHELL: SHELL };
