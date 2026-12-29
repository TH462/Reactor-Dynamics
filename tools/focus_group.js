/* focus_group.js: a fixed group of test visitors looks at the website and rates every page (owner, 2026-12-29: "Have an
 * unbiased agent, or a few with different models. Review the website ... rate it like real users and rate each page with a
 * list of criteria. Kind of a focus group. Then we can make changes to the site and run it through again and see how the
 * ratings change.").
 *
 *   RD_SITE_OUT=/dir node site/build_site.js                       build the site to be tested first
 *   node tools/focus_group.js --site=/dir --out=/results --label=before --commit=<hash of that site>
 *   node tools/focus_group.js --compare=/results/before.json,/results/after.json
 * How to use it and read it: .claude/skills/website-focus-group/SKILL.md
 *
 * UNBIASED: each visitor is its own `claude -p --safe-mode` in an empty folder that holds only pictures of the pages: no
 * CLAUDE.md, no memory, no repo, and not a word about versions or about what we hope to hear. The public site is
 * photographed, without the test build's bar.
 * THE SAME TEST EVERY TIME: the visitors, exact model versions, pages, criteria, screen sizes and the question are hashed into
 * `protocol`, stored with every result; --compare refuses two results whose hashes differ. If the test must change, or a model
 * is retired, the old scores end there: run the old site again with the new test (its commit is in the result) as the new start.
 * WHAT IT IS WORTH: these are AI visitors, not people. Measured 2026-12-29 on two sites rated twice: a page's
 * average moves up to 0.2 by itself and "would play" by up to 5 points, so a smaller change is no result. DRAFT: the owner reviews the
 * visitors and the questions before the test is fixed; results made before that do not count as the starting point. It uses the owner's Claude account. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };

const PAGES = [['home', 'index.html'], ['about', 'about.html'], ['physics', 'physics.html'], ['roadmap', 'roadmap.html'], ['download', 'download.html'], ['manual', 'manuals/index.html']];
const CRITERIA = {
  clear: 'I understand what this page is about and what I can do here',
  interest: 'it makes me want to go on, to play or to read more',
  look: 'it looks good',
  words: 'the text is easy and pleasant to read',
  human: 'it reads as if a real person wrote it (1 = written by an AI or a company, 10 = clearly one person)',
  length: 'the length is right (1 = far too long or far too short)',
  trust: 'I believe what it says',
};
const VISITORS = [
  { id: 'gamer', model: 'claude-haiku-5-5', view: 'phone', who: 'You are 19 and play a lot of games. A friend sent you this link. You give a page a few seconds and leave when it bores you.' },
  { id: 'scroller', model: 'claude-sonnet-5-6', view: 'phone', who: 'You are 34, work in an office and found this link on Reddit during a break. You know nuclear power only from the news and from a TV series.' },
  { id: 'retired', model: 'claude-opus-5-6', view: 'phone', who: 'You are 67, a retired bookkeeper, and your grandchild mentioned this site. You know nothing about reactors and dislike jargon and small print.' },
  { id: 'simfan', model: 'claude-sonnet-5-6', view: 'desktop', who: 'You are 28 and love detailed simulators of aircraft, trains and spacecraft. You decide quickly whether a simulator is serious or a toy.' },
  { id: 'operator', model: 'claude-opus-5-6', view: 'desktop', who: 'You are 45 and work as a reactor operator at a pressurized water reactor. You are curious but skeptical about hobby simulators.' },
  { id: 'teacher', model: 'claude-fable-5-2', view: 'desktop', who: 'You are 50 and teach high school physics. You look for things your students could use on their own.' },
];
const VIEWS = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, slice: 1500 }, desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, slice: 1400 } };

const shape = '{"first_impression":"what you think after five seconds on the home page","would_play_percent":0-100,"first_click":"what you would press first and why","pages":{' +
  PAGES.map(([p]) => '"' + p + '":{' + Object.keys(CRITERIA).map((c) => '"' + c + '":1-10').join(',') + ',"why":"one or two sentences"}').join(',') +
  '},"best":["up to 3 things you liked, quote the words or name the picture"],"worst":["up to 5 things that put you off, bored or confused you, quote the words or name the picture"],"one_change":"the one change that would do most to make you play"}';
const ask = (v, pics) => 'You are visiting a website. The pictures of its pages are in the current folder, as you would see them on your ' + (v.view === 'phone' ? 'phone' : 'computer') +
  ', cut into pieces from top to bottom: ' + pics.join(', ') + '.\nOpen them with the Read tool, the home page first, in the order given. Decide what you think of the home page before you open the next page.\n' +
  'Then rate every page from 1 (terrible) to 10 (excellent), where 5 is an average website. Use the whole scale and be honest: nobody is hurt by a low mark, and polite marks are useless. The criteria:\n' +
  Object.keys(CRITERIA).map((c) => '- ' + c + ': ' + CRITERIA[c]).join('\n') + '\nAnswer as yourself, from your own knowledge and taste. Your whole answer must be one JSON object in exactly this shape and nothing else:\n' + shape;
const TONE = ' You are looking at a website for the first time and say plainly what you think.', MAX_PICS = 4;
const PROTOCOL = require('crypto').createHash('sha256').update(JSON.stringify([VISITORS, PAGES, CRITERIA, VIEWS, TONE, MAX_PICS, VISITORS.map((v) => ask(v, []))])).digest('hex').slice(0, 10);

const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const f1 = (x) => Number.isFinite(x) ? x.toFixed(1) : '-';
function table(runs) {
  const V = runs.map((r) => r.visitors.filter((v) => v.answer)), cell = (g, p, c) => mean(g.map((v) => ((v.answer.pages || {})[p] || {})[c]).filter(Number.isFinite));
  const show = (xs) => xs.length === 1 ? f1(xs[0]) : f1(xs[0]) + ' > ' + f1(xs[1]);
  const C = Object.keys(CRITERIA), out = ['| page | ' + C.join(' | ') + ' | all |', '|---|' + C.map(() => '---').join('|') + '|---|'];
  for (const [p] of PAGES) out.push('| ' + p + ' | ' + C.map((c) => show(V.map((g) => cell(g, p, c)))).join(' | ') + ' | ' + show(V.map((g) => mean(C.map((c) => cell(g, p, c)).filter(Number.isFinite)))) + ' |');
  out.push('', 'Chance to press Play, percent: ' + show(V.map((g) => mean(g.map((v) => v.answer.would_play_percent).filter(Number.isFinite)))) + '   visitors: ' + V.map((g) => g.length).join(' > '));
  return out.join('\n');
}

if (process.argv.includes('--protocol')) { console.log(PROTOCOL); process.exit(0); }
if (arg('compare')) {
  const R = arg('compare').split(',').map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  if (R.length !== 2 || !R[0].protocol || R[0].protocol !== R[1].protocol) { console.error('NOT COMPARABLE: ' + R.map((r) => r.label + ' was made with test ' + (r.protocol || 'unknown')).join(', ')); process.exit(1); }
  for (const r of R) if (r.visitors.some((v) => !v.answer)) { console.error('NOT COMPARABLE: a visitor is missing in ' + r.label); process.exit(1); }
  console.log(table(R)); for (const r of R) if (r.note) console.log(r.label + ': ' + r.note); process.exit(0);
}

(async () => {
  const SITE = path.resolve(arg('site', '')), OUT = path.resolve(arg('out', '')), LABEL = arg('label', 'run');
  if (!arg('site') || !arg('out') || !fs.existsSync(path.join(SITE, 'index.html'))) { console.error('usage: --site=<built site> --out=<dir> --label=<name>'); process.exit(2); }
  const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--mute-audio'] }), shots = { phone: [], desktop: [] };
  const PICS = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rd-focus-'));
  await Promise.all(Object.keys(VIEWS).map(async (vn) => {
    const view = VIEWS[vn], ctx = await b.newContext(view), dir = path.join(PICS, vn); fs.mkdirSync(dir);
    for (const [name, file] of PAGES) {
      const p = await ctx.newPage();
      await p.route('**/site/channel.js*', (q) => q.fulfill({ contentType: 'text/javascript', body: 'window.RD_CHANNEL = "public";' }));
      await p.route('**/site/version.js*', (q) => q.fulfill({ contentType: 'text/javascript', body: 'window.RD_VERSION = "' + (/RD_RELEASE = "([\d.]+)/.exec(fs.readFileSync(path.join(SITE, 'site', 'release.js'), 'utf8')) || [])[1] + '";' }));
      await p.goto('file://' + path.join(SITE, file)); await p.waitForTimeout(500);
      await p.evaluate(async () => { for (const m of document.images) { m.loading = 'eager'; await m.decode().catch(() => {}); } });
      const H = await p.evaluate(() => document.documentElement.scrollHeight), W = view.viewport.width;
      for (let y = 0, i = 1; y < H && i <= MAX_PICS; y += view.slice, i++) {   // a few pictures of a page are enough: nobody scrolls further on a first visit
        const f = name + '_' + i + '.png'; await p.screenshot({ path: path.join(dir, f), fullPage: true, clip: { x: 0, y, width: W, height: Math.min(view.slice, H - y) } }); shots[vn].push(f);
      }
      await p.close();
    }
  }));
  await b.close();

  const visit = (v) => new Promise((done) => {
    const t0 = Date.now(), k = cp.spawn('claude', ['-p', '--safe-mode', '--tools', 'Read', '--allowedTools', 'Read', '--model', v.model, '--no-session-persistence', '--system-prompt', v.who + TONE],
      { cwd: path.join(PICS, v.view), stdio: ['pipe', 'pipe', 'pipe'] });
    let o = '', e = ''; k.stdout.on('data', (d) => { o += d; }); k.stderr.on('data', (d) => { e += d; });
    const stop = setTimeout(() => k.kill(), 600000);
    k.on('error', (x) => { clearTimeout(stop); done(Object.assign({}, v, { error: String(x) })); });
    k.on('close', () => { clearTimeout(stop); let a = null; try { a = JSON.parse(o.slice(o.indexOf('{'), o.lastIndexOf('}') + 1)); } catch (x) { /* reported below */ }
      console.log(v.id.padEnd(10) + v.model.padEnd(19) + v.view.padEnd(9) + (a ? 'ok' : 'NO ANSWER ' + (e || o).slice(0, 200)) + '  ' + Math.round((Date.now() - t0) / 1000) + ' s');
      done(Object.assign({}, v, a ? { answer: a } : { error: (e || o).slice(0, 2000) })); });
    k.stdin.end(ask(v, shots[v.view]));
  });
  const run = { label: LABEL, protocol: PROTOCOL, commit: arg('commit', ''), cli: String(cp.execSync('claude --version')).trim(), date: new Date().toISOString(), visitors: await Promise.all(VISITORS.map(visit)) };
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, LABEL + '.json'), JSON.stringify(run, null, 1));
  fs.rmSync(PICS, { recursive: true, force: true });
  console.log('\n' + table([run]));
  if (run.visitors.some((v) => !v.answer)) process.exit(1);
})();
