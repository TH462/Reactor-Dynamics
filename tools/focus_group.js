/* focus_group.js: a fixed group of test visitors uses the website in a real browser, goes where it wants and says what it thinks
 * (owner, 2026-12-29: "Have an unbiased agent, or a few with different models. Review the website ... rate it like real users
 * and rate each page with a list of criteria. Kind of a focus group. Then we can make changes to the site and run it through
 * again and see how the ratings change.").
 *
 *   RD_SITE_OUT=/dir node site/build_site.js                       build the site to be tested first
 *   node tools/focus_group.js --site=/dir --out=/results --label=before --commit=<hash of that site> [--only=gamer,student] [--runs=2]
 *   node tools/focus_group.js --compare=/results/before.json,/results/after.json
 *   node tools/focus_group.js --visit=/results/before.json --who=student      one visit, action by action
 *
 * DRAFT (owner, 2026-12-29: "Before completely locking down the reviewers we should review their work and how and what they
 * review to dial them in."). Until the owner has done that, no result counts as the starting point.
 *
 * UNBIASED: each visitor is its own `claude -p --safe-mode` in an empty folder: no CLAUDE.md, no memory, no repo, and not a word
 * about versions or about what we hope to hear. It has two tools: ./look, which moves its browser, and Read, for the picture.
 * The browser shows the public site from a local copy and reaches nothing else, so no visit is counted in the statistics.
 * THE SAME TEST EVERY TIME: visitors, exact model versions, criteria, screens, limits and the questions are hashed into
 * `protocol`; --compare refuses two results whose hashes differ.
 * These are AI visitors, not people. It uses the owner's Claude account. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), http = require('http'), os = require('os');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };

const CRITERIA = {
  clear: 'I understand what this is and what I can do here',
  learn: 'I can say what I would learn or be able to do after using it',
  found: 'I found what I came to this page for',
  interest: 'it makes me want to go on',
  look: 'it looks good',
  words: 'the text is easy and pleasant to read',
  human: 'it reads as if one real person wrote it (1 = an AI or a company wrote it)',
  length: 'the length is right (1 = far too long or far too short)',
};
const VISITORS = [
  { id: 'gamer', model: 'claude-haiku-5-5', view: 'phone', who: 'You are 19 and play a lot of games. A friend sent you this link. You leave when something bores you.' },
  { id: 'scroller', model: 'claude-sonnet-5-6', view: 'phone', who: 'You are 34, work in an office and found this link on Reddit during a break. You know nuclear power only from the news and from a TV series.' },
  { id: 'retired', model: 'claude-opus-5-6', view: 'phone', who: 'You are 67, a retired bookkeeper, and your grandchild mentioned this site. You know nothing about reactors and dislike jargon and small print.' },
  { id: 'student', model: 'claude-sonnet-5-6', view: 'desktop', who: 'You are 16 and in high school. Your physics teacher put this link on a list for a unit on nuclear energy. You have had one lesson about fission.' },
  { id: 'simfan', model: 'claude-sonnet-5-6', view: 'desktop', who: 'You are 28 and love detailed simulators of aircraft, trains and spacecraft. You decide quickly whether a simulator is serious or a toy.' },
  { id: 'operator', model: 'claude-opus-5-6', view: 'desktop', who: 'You are 45 and work as a reactor operator at a pressurized water reactor. You are curious but skeptical about hobby simulators.' },
  { id: 'teacher', model: 'claude-fable-5-2', view: 'desktop', who: 'You are 50 and teach high school physics. You look for things your students could use on their own.' },
];
const VIEWS = { phone: { viewport: { width: 390, height: 780 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }, desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 } };
const LIMIT = 24;   // actions of one visit
const TONE = ' You are visiting a website for the first time. You behave like yourself: you skim, you skip what does not interest you, and you say plainly what you think.';
const KINDS = ['home', 'simulator', 'physics', 'roadmap', 'about', 'manual', 'download', 'other'];
const ask = (v) => `You have just opened a link on your ${v.view === 'phone' ? 'phone' : 'computer'}. You use the browser with one command, ./look, and see the screen by opening the picture it names with the Read tool:
  ./look            the screen as it is now
  ./look down       scroll down one screen (./look up goes back up)
  ./look tap "words on the button or link"
  ./look tap 200 340     tap at a point of the picture, when it has no words
  ./look type "text"     type into the box you tapped
  ./look wait       wait five seconds
  ./look back       the browser's back button
Look at the picture after every action. You have at most ${LIMIT} actions. Go where you would really go, try what you would really try, and stop when you would really stop, even if that is early. You do not have to see every page. Use only these two tools.
When you are done, answer with one JSON object in exactly this shape and nothing else:
{"first_impression":"what you thought in the first five seconds","what_is_it":"what this site is, in your own words","would_learn":"what you think you would learn or be able to do by using it, or 'nothing' or 'I can't tell'","came_for":"what you were looking for","found":true or false,"stopped_because":"why you stopped where you did","next":"play now" or "play later" or "read on" or "leave","pages":{one entry for each page you opened, named ${KINDS.join(', ')}: {${Object.keys(CRITERIA).map((c) => '"' + c + '":1-10 or null').join(',')},"why":"one or two sentences"}},"best":["up to 3 things you liked"],"worst":["up to 5 things that put you off, bored or confused you; quote the words or name what you saw"],"one_change":"the one change that would do most to keep you here"}
Rate from 1 (terrible) to 10 (excellent), where 5 is an average website; null when a question makes no sense for that page. Use the whole scale and be honest: polite marks are useless. The questions:
${Object.keys(CRITERIA).map((c) => '- ' + c + ': ' + CRITERIA[c]).join('\n')}`;
const PROTOCOL = require('crypto').createHash('sha256').update(JSON.stringify([VISITORS, CRITERIA, VIEWS, LIMIT, TONE, VISITORS.map(ask)])).digest('hex').slice(0, 10);

const mean = (a) => { a = a.filter(Number.isFinite); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
const f1 = (x) => Number.isFinite(x) ? x.toFixed(1) : '-';
function table(runs) {
  const V = runs.map((r) => r.visits.filter((v) => v.answer)), show = (xs) => xs.map(f1).join(' > '), C = Object.keys(CRITERIA);
  const of = (g, k, c) => g.map((v) => ((v.answer.pages || {})[k] || {})[c]);
  const out = ['| page | rated by | ' + C.join(' | ') + ' | all |', '|---|---|' + C.map(() => '---').join('|') + '|---|'];
  for (const k of KINDS) {
    const n = V.map((g) => g.filter((v) => (v.answer.pages || {})[k]).length); if (!n.some(Boolean)) continue;
    out.push('| ' + k + ' | ' + n.join(' > ') + ' | ' + C.map((c) => show(V.map((g) => mean(of(g, k, c))))).join(' | ') + ' | ' + show(V.map((g) => mean(C.map((c) => mean(of(g, k, c)))))) + ' |');
  }
  const count = (f) => V.map((g) => g.filter(f).length + ' of ' + g.length).join(' > ');
  out.push('', 'What they DID: opened the simulator ' + count((v) => v.did.sim) + '; pressed something in it ' + count((v) => v.did.simTaps > 0) + '; found what they came for ' + count((v) => v.answer.found === true));
  out.push('What they would do next: ' + V.map((g) => ['play now', 'play later', 'read on', 'leave'].map((n) => n + ' ' + g.filter((v) => v.answer.next === n).length).join(', ')).join('  >  '));
  return out.join('\n');
}

if (process.argv.includes('--protocol')) { console.log(PROTOCOL); process.exit(0); }
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
if (arg('compare')) {
  const R = arg('compare').split(',').map(load);
  if (R.length !== 2 || !R[0].protocol || R[0].protocol !== R[1].protocol) { console.error('NOT COMPARABLE: ' + R.map((r) => r.label + ' was made with test ' + (r.protocol || 'unknown')).join(', ')); process.exit(1); }
  const who = (r) => r.visits.filter((v) => v.answer).map((v) => v.id).sort().join();
  if (who(R[0]) !== who(R[1])) { console.error('NOT COMPARABLE: different visitors: ' + R.map(who).join('  |  ')); process.exit(1); }
  console.log(table(R)); process.exit(0);
}
if (arg('visit')) {
  for (const v of load(arg('visit')).visits.filter((v) => !arg('who') || v.id === arg('who'))) console.log('\n## ' + v.id + ' (' + v.model + ', ' + v.view + ')\n' + v.log.map((l, i) => (i + 1) + '. ' + l).join('\n') + '\n' + JSON.stringify(v.answer || v.error, null, 1));
  process.exit(0);
}

/* the built site as a host serves it: /physics is physics.html */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
function serve(SITE) {
  const rel = (/RD_RELEASE\s*=\s*"([\d.]+)/.exec(fs.readFileSync(path.join(SITE, 'site', 'release.js'), 'utf8')) || [])[1];
  const stamped = { '/site/channel.js': 'window.RD_CHANNEL = "public";', '/site/version.js': 'window.RD_VERSION = "' + rel + '";', '/site/release.js': 'window.RD_RELEASE = "' + rel + '";' };
  if (!rel) throw new Error('no version in site/release.js: the visitors would read "undefined"');
  return new Promise((ok) => { const s = http.createServer((q, a) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (stamped[u]) { a.writeHead(200, { 'content-type': MIME['.js'] }); return a.end(stamped[u]); }
    let f = path.join(SITE, path.normalize(u)); if (!f.startsWith(SITE)) { a.writeHead(403); return a.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); else if (!fs.existsSync(f)) f += '.html';
    if (!fs.existsSync(f)) { a.writeHead(404, { 'content-type': 'text/html' }); return a.end('<h1>Not found</h1>'); }
    a.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a);
  }).listen(0, '127.0.0.1', () => ok(s)); });
}
const kindOf = (u) => { const p = new URL(u).pathname; return /\/ui\/shell/.test(p) ? 'simulator' : /manuals/.test(p) ? 'manual' : p === '/' || /index/.test(p) ? 'home' : KINDS.find((k) => p.includes(k)) || 'other'; };

async function visit(b, base, v, OUT) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visit-')), log = [], did = { sim: false, simTaps: 0, pages: [], homeDepth: 0 };
  const ctx = await b.newContext(VIEWS[v.view]); await ctx.route('**/*', (r) => r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  let p = await ctx.newPage(); ctx.on('page', (n) => { p = n; });   // a link that opens a new tab: the visitor sees the new tab
  await p.goto(base + '/'); let n = 0, k = 0;
  const shoot = async (say) => {
    await p.waitForTimeout(700); const kind = kindOf(p.url()); if (kind === 'simulator') did.sim = true; if (did.pages[did.pages.length - 1] !== kind) did.pages.push(kind);
    const at = await p.evaluate(() => Math.min(100, Math.round((scrollY + innerHeight) / Math.max(1, document.documentElement.scrollHeight) * 100))); if (kind === 'home') did.homeDepth = Math.max(did.homeDepth, at);
    const f = 'screen_' + String(++k).padStart(2, '0') + '.jpg'; await p.screenshot({ path: path.join(dir, f), type: 'jpeg', quality: 80, scale: 'css' });
    return (say ? say + '\n' : '') + 'Picture: ' + f + '   (' + (LIMIT - n) + ' actions left' + (kind === 'simulator' ? '' : ', ' + at + ' % of the page seen') + ')\n';
  };
  const tap = async (words) => {
    const t = words.join(' ').trim(), sim = kindOf(p.url()) === 'simulator', pt = /^(\d+)\s+(\d+)$/.exec(t); let hit = null;
    if (pt) hit = [+pt[1], +pt[2]];
    else hit = await p.evaluate((t) => {   // what is on the screen and carries these words; the shortest text wins
      const z = (s) => (s || '').replace(/[^\p{L}\p{N}%.]+/gu, ' ').trim().toLowerCase(), w = z(t); let best = null;
      for (const e of document.querySelectorAll('a,button,summary,input,select,label,[role=button],[role=tab],[data-item],[tabindex],svg text')) {
        const s = z(e.innerText || e.textContent || e.value || e.getAttribute('aria-label') || e.title), r = e.getBoundingClientRect(); if (!w || !s.includes(w) || r.width < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        const x = Math.max(1, Math.min(innerWidth - 1, r.x + r.width / 2)), y = Math.max(1, Math.min(innerHeight - 1, r.y + r.height / 2)), top = document.elementFromPoint(x, y); if (!top || !(e.contains(top) || top.contains(e))) continue;
        if (!best || s.length < best.n) best = { n: s.length, at: [x, y] };
      } return best && best.at; }, t);
    if (!hit) return 'Nothing on this screen says "' + t + '".';
    if (sim) did.simTaps++; const was = p.url();
    if (v.view === 'phone') await p.touchscreen.tap(...hit); else await p.mouse.click(...hit);
    await p.waitForTimeout(600); await p.waitForLoadState('load', { timeout: 8000 }).catch(() => {});
    if (/^chrome-error|^about:blank/.test(p.url())) { if (ctx.pages().length > 1) { await p.close(); p = ctx.pages()[0]; } else await p.goto(was); return 'That link goes to another website. You are back where you were.'; }
    return '';
  };
  const act = async (a) => {
    if (n >= LIMIT) return 'No actions left. Give your answer now.\n';
    n++; const c = a[0] || 'see'; let say = '';
    try {
      if (c === 'down' || c === 'up') { const s = VIEWS[v.view].viewport; await p.mouse.move(s.width / 2, s.height / 2); await p.evaluate((d) => { let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY) && (d < 0 ? e.scrollTop > 1 : e.scrollTop + e.clientHeight < e.scrollHeight - 1))) e = e.parentElement;   /* a box at its end hands the swipe on to the page, as on a real phone */ (e || window).scrollBy(0, d * innerHeight * 0.85); }, c === 'down' ? 1 : -1); }
      else if (c === 'tap') say = await tap(a.slice(1)); else if (c === 'type') await p.keyboard.type(a.slice(1).join(' ') + '\n');
      else if (c === 'wait') await p.waitForTimeout(5000); else if (c === 'back') { if (ctx.pages().length > 1) { await p.close(); p = ctx.pages()[ctx.pages().length - 1]; } else await p.goBack().catch(() => {}); if (!p.url().startsWith(base)) await p.goto(base + '/'); }
      else if (c !== 'see') say = 'Unknown: ' + c;
    } catch (e) { say = 'That did not work.'; }
    log.push('[' + kindOf(p.url()) + '] ' + a.join(' ') + (say ? '  -> ' + say : '')); return shoot(say);
  };
  let queue = Promise.resolve();   // one action at a time
  const door = http.createServer((q, a) => { let d = ''; q.on('data', (x) => { d += x; }); q.on('end', () => { queue = queue.then(() => act(d.split('\n').filter(Boolean))).then((r) => a.end(r), (e) => a.end('That did not work.\n')); }); });
  await new Promise((ok) => door.listen(0, '127.0.0.1', ok));
  fs.writeFileSync(path.join(dir, 'look'), '#!/bin/sh\nprintf \'%s\\n\' "$@" | curl -s --data-binary @- http://127.0.0.1:' + door.address().port + '/\n', { mode: 0o755 });
  const t0 = Date.now(), res = await new Promise((done) => {
    const c = cp.spawn('claude', ['-p', '--safe-mode', '--tools', 'Bash,Read', '--allowedTools', 'Bash(./look)', 'Bash(./look:*)', 'Read(./**)', '--model', v.model, '--no-session-persistence', '--system-prompt', v.who + TONE], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] });
    let o = '', e = ''; c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; }); const stop = setTimeout(() => c.kill(), 900000);
    c.on('error', (x) => { clearTimeout(stop); done({ error: String(x) }); });
    c.on('close', () => { clearTimeout(stop); try { done({ answer: JSON.parse(o.slice(o.indexOf('{'), o.lastIndexOf('}') + 1)) }); } catch (x) { done({ error: (e || o).slice(0, 2000) }); } });
    c.stdin.end(ask(v));
  });
  door.close(); await ctx.close(); const keep = path.join(OUT, arg('label', 'run') + '_' + v.id + (v.run ? '_' + v.run : '')); fs.rmSync(keep, { recursive: true, force: true }); fs.cpSync(dir, keep, { recursive: true }); fs.rmSync(dir, { recursive: true, force: true });
  console.log((v.id + (v.run ? ' ' + v.run : '')).padEnd(12) + v.model.padEnd(19) + v.view.padEnd(9) + (res.answer ? 'ok, next: ' + res.answer.next : 'NO ANSWER ' + res.error.slice(0, 200)) + '  ' + n + ' actions, ' + did.pages.join(' > ') + ', ' + Math.round((Date.now() - t0) / 1000) + ' s');
  return Object.assign({}, v, res, { actions: n, did, log });
}

(async () => {
  const SITE = path.resolve(arg('site', '')), OUT = path.resolve(arg('out', '')), ONLY = arg('only', '').split(',').filter(Boolean), RUNS = +arg('runs', 1);
  if (!arg('site') || !arg('out') || !fs.existsSync(path.join(SITE, 'index.html'))) { console.error('usage: --site=<built site> --out=<dir> --label=<name>'); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--mute-audio'] }), s = await serve(SITE), base = 'http://127.0.0.1:' + s.address().port;
  const jobs = []; for (let r = 1; r <= RUNS; r++) for (const v of VISITORS) if (!ONLY.length || ONLY.includes(v.id)) jobs.push(Object.assign({}, v, RUNS > 1 ? { run: r } : {}));
  const visits = []; await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) visits.push(await visit(b, base, jobs.shift(), OUT)); }));   // four at a time: the simulator is heavy
  await b.close(); s.close();
  const run = { label: arg('label', 'run'), protocol: PROTOCOL, commit: arg('commit', ''), cli: String(cp.execSync('claude --version')).trim(), date: new Date().toISOString(), visits };
  fs.writeFileSync(path.join(OUT, run.label + '.json'), JSON.stringify(run, null, 1)); console.log('\n' + table([run])); process.exit(visits.some((v) => !v.answer) ? 1 : 0);
})();
