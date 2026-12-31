/* build_manuals.js — publish the PWR operator manuals as static HTML (SEO), at build time.
 *
 * Called by site/build_site.js (BUILD_ONLY — never published). The in-app manual renders the
 * same Manuals/*.md through ui/md_render.js (RD.mdToHtml), so this REUSES that renderer rather
 * than carrying a second one: the two cannot disagree about what a table or a heading is.
 * The document list is tools/pack_manuals.js's DOCS — the website and the in-app manual share
 * one definition of "the manual".
 *
 * Output: <out>/manuals/<slug>.html, one per chapter, plus manuals/index.html (the README).
 * SLUG: file name lowercased, `_` -> `-`, `.md` dropped (04_NORMAL_OPERATIONS.md ->
 * 04-normal-operations.html); README.md -> index.html.
 *
 * Source links `NN_NAME.md#frag` become `<slug>.html#frag`. A link that leaves the packed set
 * goes to the file on GitHub (main). The generated pages are then walked, rewritten
 * extensionless and cache-busted by build_site.js exactly like the root pages, so a dead link
 * fails the build.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { DOCS: PACKED } = require(path.join(ROOT, 'tools', 'pack_manuals.js'));
/* NEVER a web page: links to these go to GitHub, like any unpacked file. 00 is a development log and
 * 12 a development document; neither is in DOCS today, and test/run_site_build.js asserts no page
 * appears for them. A chapter about a flag-gated feature belongs here too (as in changelog.html). */
const WEB_WITHHELD = ['00_REVISION_HISTORY.md', '12_SIM_PHYSICS.md'];
const DOCS = PACKED.filter((f) => WEB_WITHHELD.indexOf(f) === -1);
require(path.join(ROOT, 'ui', 'md_render.js'));
const mdToHtml = globalThis.RD.mdToHtml;

const SITE = 'https://reactordynamics.com';
const GH = 'https://github.com/TH462/Reactor-Dynamics/blob/main/';
const HERO = SITE + '/site/hero.png';

const slugOf = (file) => file === 'README.md' ? 'index'
  : file.replace(/\.md$/, '').toLowerCase().replace(/_/g, '-');
/* `./index.html`, never bare `index.html`: build_site.js's extensionless rewrite turns a bare
 * index.html into `/` (the SITE root), which is the wrong page from inside manuals/. */
const hrefOf = (slug) => slug === 'index' ? './index.html' : slug + '.html';
const relOf = (file) => 'manuals/' + slugOf(file) + '.html';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const plain = (s) => s.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/\*([^*]+)\*/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

/* THE WEBSITE'S OWN CHAPTER TITLES AND DESCRIPTIONS (2026-12-31): what people type into a search, where the chapter's name is short because
 * it stands in the simulator's list ("How it works"). The chapter keeps its number; the in-app manual keeps its names. A chapter that is not
 * here, or a row for no chapter, fails the build. */
const WEB = {
  'ch1_first_ten_minutes.md': ['Run a nuclear reactor: your first ten minutes', 'Three short exercises in a free reactor simulator: look at a running nuclear plant, change its load and shut the reactor down.'],
  'ch2_board_reactor.md': ['Reactor controls: rods, boron and pressurizer', 'What the reactor controls of a pressurized water reactor do: control rods, boron, the pressurizer, the coolant pump and the emergency systems.'],
  'ch3_board_steam.md': ['Steam generator, turbine and feedwater controls', 'What the steam side controls of a nuclear plant do: feedwater, steam generator level, steam dump, turbine and condenser, and the simulator clock.'],
  'ch4_how_it_works.md': ['How a pressurized water reactor works', 'Nine things to try in a reactor simulator that show how a PWR works: load following, rods, boron, pressure, xenon, decay heat, and shrink and swell.'],
  'ch5_running.md': ['PWR startup and shutdown procedure', 'Take the simulated PWR from cold shutdown to full power and back: heatup, 1/M plot, criticality, grid connection, power changes and cooldown.'],
  'ch6_when_things_go_wrong.md': ['PWR alarms and failures, and what to do', 'Every alarm and failure in the simulated pressurized water reactor, what each one means and what the operator should do about it.'],
  'ch7_three_mile_island.md': ['Three Mile Island accident timeline', 'What happened at Three Mile Island in 1979, minute by minute, why the crew cut back the water, and how to play the accident in the simulator.'],
  'ch8_reference.md': ['PWR setpoints, limits and glossary', 'Trip setpoints, alarm limits, normal readings and a glossary for the simulated pressurized water reactor.'],
};
function titleOf(md, file) {
  const m = /^#\s+(.+)$/m.exec(md);
  if (file === 'README.md') return m ? plain(m[1]) : 'README';
  const num = m && /^(\d+)\. /.exec(m[1]);
  if (!WEB[file] || !num) throw new Error(file + ' has no web title or no chapter number');
  return num[1] + '. ' + WEB[file][0];
}

/* First real prose paragraph, <=160 chars. Skips headings, tables, lists, rules and the
 * "**Document:** ..." metadata block every chapter opens with. */
function describe(md, file) {
  if (WEB[file]) return WEB[file][1];
  const paras = md.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/);
  for (const raw of paras) {
    const t = raw.trim();
    if (!t || /^(#|\||-|\*\s|>|`|\d+\.)/.test(t) || /^\*\*[^*]+:\*\*/.test(t)) continue;
    const p = plain(t);
    if (p.length < 50) continue;
    if (p.length <= 160) return p;
    const cut = p.slice(0, 159).replace(/\s+\S*$/, '');
    return cut + '…';
  }
  throw new Error('no description paragraph found');
}

function page(o) {
  const url = SITE + '/' + o.rel;
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(o.title)}</title>
    <meta name="description" content="${esc(o.desc)}">
    <link rel="canonical" href="${url}">
    <meta property="og:site_name" content="Reactor Dynamics">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${esc(o.title)}">
    <meta property="og:description" content="${esc(o.desc)}">
    <meta property="og:image" content="${HERO}">
    <meta property="og:image:width" content="1915">
    <meta property="og:image:height" content="1045">
    <meta property="og:image:alt" content="The Reactor Dynamics plant: the reactor, its coolant loop and their readings">
    <meta property="og:type" content="article">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(o.title)}">
    <meta name="twitter:description" content="${esc(o.desc)}">
    <meta name="twitter:image" content="${HERO}">
    <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>⚛️</text></svg>">
    <link rel="stylesheet" href="../site/site.css">
    <script src="../site/channel.js"></script>
    <script>(function (c) {
      document.documentElement.setAttribute('data-channel', c);
      if (c !== 'public') document.title = '[TEST] ' + document.title;
    }(window.RD_CHANNEL || 'dev'));</script>
</head>
<body>

<div class="dev-bar" role="status">
  <strong>TEST BUILD.</strong> This is an unfinished test version. The released
  simulator is at <a href="https://reactordynamics.com/">reactordynamics.com</a>.
</div>

<header class="site-header">
  <div class="bar">
    <a class="brand" href="../index.html">Reactor⚛️Dynamics</a>
    <span class="brand-ver" id="brandVer" title="The version. See the changelog."></span>
    <span class="brand-test" title="This is the unstable test build, not the released site.">TEST</span>
    <nav class="site-nav" aria-label="Site">
      <a href="./index.html" aria-current="page">Manual</a>
      <a href="../physics.html">Physics</a>
      <a href="../roadmap.html">Roadmap</a>
      <a href="../about.html">About</a>
    </nav>
    <a class="btn play" href="../ui/shell.html?engine=pwr2"><i></i>Play</a>
  </div>
</header>

<main class="doc manual${o.toc ? ' has-toc' : ''}">
  <div class="doc-head">
    <p class="manual-crumb"><a href="./index.html">PWR Operator Manual</a> &middot;
    <a href="../ui/shell.html?engine=pwr2">Open the simulator</a></p>
    ${o.h1}
  </div>
${o.toc}  <div class="body">
${o.body}
  <nav class="manual-pager" aria-label="Chapters">
    ${o.prev ? '<a rel="prev" href="' + o.prev.href + '">&larr; ' + esc(o.prev.label) + '</a>' : '<span></span>'}
    ${o.next ? '<a rel="next" href="' + o.next.href + '">' + esc(o.next.label) + ' &rarr;</a>' : '<span></span>'}
  </nav>
  <p class="manual-license">These manuals are licensed
  <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>
  &mdash; see <a href="../legal.html">Legal</a>. Training documents for an educational
  simulator, not licensing-basis documents for a real plant.</p>
  </div>
</main>

<footer class="site-footer">
  <div class="links">
    <a href="../download.html">Download</a>
    <a href="../changelog.html">Changelog</a>
    <a href="../known-issues.html">Known issues</a>
    <a href="https://github.com/TH462/Reactor-Dynamics" rel="noopener">GitHub</a>
    <a href="https://github.com/TH462/Reactor-Dynamics/issues" rel="noopener">Report a bug</a>
    <a href="mailto:reactordynamics@gmail.com">Contact</a>
    <a href="../privacy.html">Privacy</a>
    <a href="../legal.html">Legal</a>
    <span id="ver" class="mono"></span>
  </div>
  <p class="note">This is an educational simulation, not engineering software, and it doesn&rsquo;t replace operator training.</p>
</footer>

<script src="../site/version.js"></script>
<script src="../site/release.js"></script>
<script src="../site/telemetry_endpoint.js"></script>
<script src="../site/telemetry.js"></script>
<script src="../site/nav.js"></script>
</body>
</html>
`;
}

/* The chapter's own h1 goes to the page head, and its h2 headings make the "On this page" list,
 * the same layout as the root pages (.doc in site/site.css). A chapter that does not open with
 * exactly one h1 fails the build. */
function split(html, file) {
  const h1 = html.match(/<h1[ >][\s\S]*?<\/h1>/g) || [];
  if (h1.length !== 1) throw new Error(file + ' renders ' + h1.length + ' h1 headings, not 1');
  const links = [];
  html.replace(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g, (w, id, t) => {
    links.push('        <a href="#' + id + '">' + t.replace(/<[^>]+>/g, '') + '</a>'); return w;
  });
  const toc = links.length < 2 ? '' : `  <div class="toc-col">
    <details class="toc">
      <summary>On this page</summary>
      <nav aria-label="On this page">
${links.join('\n')}
      </nav>
    </details>
  </div>
`;
  return { h1: h1[0], toc, body: html.replace(h1[0], '').trim() };
}

/* Returns the output-relative paths of every page written, index first. */
function buildManuals(OUT) {
  const slugs = new Set(DOCS.map(slugOf));
  Object.keys(WEB).forEach((f) => { if (DOCS.indexOf(f) === -1) throw new Error('web title for ' + f + ', which is not a published chapter'); });
  const docs = DOCS.map((file) => {
    const md = fs.readFileSync(path.join(ROOT, 'Manuals', file), 'utf8').replace(/^﻿/, '');
    return { file, md, slug: slugOf(file), rel: relOf(file), title: titleOf(md, file) };
  });
  const bodies = {};
  docs.forEach((d) => { bodies[d.slug] = mdToHtml(d.md); });

  const warnings = [];
  function fixLinks(html, d) {
    return html.replace(/<a href="#" class="mdoc-doclink" data-doc="([^"]*)">/g, (whole, ref) => {
      ref = ref.replace(/&amp;/g, '&');
      const hash = ref.indexOf('#');
      const f = (hash < 0 ? ref : ref.slice(0, hash)).replace(/^\.\//, '');
      const frag = hash < 0 ? '' : ref.slice(hash);
      if (/^[A-Za-z0-9_]+\.md$/.test(f) && DOCS.indexOf(f) !== -1) {
        const t = bodies[slugOf(f)];
        if (frag && t.indexOf('id="' + frag.slice(1) + '"') === -1) {
          warnings.push(d.file + ' -> ' + ref + ' (anchor not in target)');
        }
        return '<a href="' + hrefOf(slugOf(f)) + frag + '">';
      }
      // Outside the packed set (Blueprint/, a dev-facing Manuals log, ...): the file on GitHub.
      return '<a href="' + GH + path.posix.normalize('Manuals/' + f) + frag + '" rel="noopener">';
    });
  }

  const written = [];
  docs.forEach((d, i) => {
    let body = fixLinks(bodies[d.slug], d);
    const isIndex = d.slug === 'index';
    if (isIndex) docs.forEach((x) => {   // the README's own table is the list of chapters; it must name every one
      if (x.slug !== 'index' && body.indexOf('href="' + hrefOf(x.slug) + '"') === -1) throw new Error('Manuals/README.md does not link ' + x.slug);
    });
    const pn = (x) => x && { href: hrefOf(x.slug), label: x.slug === 'index' ? 'Manual home' : x.title };
    const title = (isIndex ? 'PWR Operator Manual' : WEB[d.file][0]) + ' | Reactor Dynamics';
    if (!isIndex) body = body.replace(/(<h1[^>]*>)[\s\S]*?(<\/h1>)/, (w, a, b) => a + esc(d.title) + b);
    fs.mkdirSync(path.join(OUT, 'manuals'), { recursive: true });
    fs.writeFileSync(path.join(OUT, d.rel), page({
      rel: isIndex ? 'manuals/index.html' : d.rel, title, desc: describe(d.md, d.file),
      ...split(body, d.file),
      prev: pn(docs[i - 1]), next: pn(docs[i + 1]),
    }));
    written.push(d.rel);
  });
  warnings.forEach((w) => console.warn('manuals: ' + w));
  if (!slugs.has('index')) throw new Error('README.md is not in pack_manuals DOCS');
  return { pages: written, sources: docs.map((d) => [d.rel, 'Manuals/' + d.file]) };
}

module.exports = { buildManuals: buildManuals, slugOf: slugOf, WEB_WITHHELD: WEB_WITHHELD };
