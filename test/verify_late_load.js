/* verify_late_load.js — the manual and the About pages load when they are first opened, not with the board (#935). Browser layer.
 *  SITE     the built public site over http: the page requests exactly the files run_site_build counts, neither late file among
 *           them; the Scanner's manual link lands on its section; a double open makes one request, with the build stamp; About pages.
 *  FAILURE  the file is blocked, or answered with something else: a message and a Retry, and Retry still lands on the section.
 *           A request that never answers gets the same after LATE_MS (cut to 1.5 s in the copy this test serves).
 *  BOARD    ui/board_new.js of the built site (the new board's eight scripts in one file) throws at its first or its last part, or does not arrive: one
 *           message with Reload and the address, never the old board; Reload brings the plant; without the parameter (?board=new, a test build) the file is not needed: the board stands and nothing is said.
 *  FILE     ui/shell.html from file://, Full and Simplified board.
 *  OFFLINE  the single-file build with every request refused.
 * Prove a check: node test/verify_late_load.js --inject=eager|twice|stamp|anchor|silent|reopen|last|hang|quiet|half|bundle  (must FAIL). */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const { chromium } = require('playwright-core');
const ROOT = path.join(__dirname, '..');
const INJ = (process.argv.find(a => a.indexOf('--inject=') === 0) || '').slice(9);
// [file, text in the built or bundled copy, what it becomes]; each text must be there exactly once
const MUT = {
  eager: ['shell.html', /<link rel="late-script" data-late="MANUAL_MD" href="([^"]+)">/, '<script src="$1"></script>'],
  twice: ['app.js', "if (lateWait[name]) { lateWait[name].push(done); return; }", ''],
  stamp: ['app.js', "s.src = link.getAttribute('href');", "s.src = link.getAttribute('href').split('?')[0];"],
  anchor: ['app.js', 'manualGoSec = sec; return;', 'return;'],
  silent: ['app.js', 'manualLoading = false; manualFailed = !ok;', 'manualLoading = false; if (!ok) return;'],
  reopen: ['app.js', "if (!$('manualOverlay').hidden) renderManual();\n});", "$('manualOverlay').hidden = false; renderManual();\n});"],
  last: ['app.js', 'lateWait[name].push(done)', 'lateWait[name].unshift(done)'],
  hang: ['app.js', 'end(); }, LATE_MS);', '}, LATE_MS);'],
  quiet: ['app.js', 'if (boardMissing()) sayBoardMissing(); else init();', 'init();'],
  half: ['app.js', ' && RD.BoardPanels && RD.BoardGauges', ''],   // the last part of the file throws: the board was there, its gauges were not
  bundle: ['bundle', /<script>\n\/\* ===== manual_md\.js ===== \*\/[\s\S]*?\n<\/script>\n/, '<link rel="late-script" data-late="MANUAL_MD" href="manual_md.js">\n']
};
if (INJ && !MUT[INJ]) { console.error('unknown injection ' + INJ); process.exit(2); }
let hit = 0;
const mutate = (name, src) => {
  if (!INJ || MUT[INJ][0] !== name) return src;
  const parts = src.split(MUT[INJ][1]).length;
  if (parts < 2) throw new Error('injection ' + INJ + ' found nothing to change in ' + name);
  hit++; return src.replace(MUT[INJ][1], MUT[INJ][2]);
};
let bad = 0, n = 0;
const ck = (name, ok, got) => { n++; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' :: ' + got)); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-late-')), SITE = path.join(TMP, 'site'), ONE = path.join(TMP, 'one.html');
const run = (script, args, env) => { const r = cp.spawnSync(process.execPath, [path.join(ROOT, script)].concat(args), { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, env) });
  if (r.status !== 0) throw new Error(script + ' exited ' + r.status + '\n' + r.stderr); };

const LATE = /\/(manual_md|site_docs)\.js/, base = u => u.split('/').pop();
const board = async (p) => { await p.waitForSelector('.pwr-board-stage [data-item], [data-sb-slider]', { state: 'attached', timeout: 60000 }); await p.waitForTimeout(400);
  if (await p.isVisible('#missionOverlay')) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } };
/* The player's way in: rest on a board item whose entry cites a section, open the full description, press its Manual link. */
const cite = async (p) => {
  await p.evaluate(() => { if (!document.querySelector('.scan-manual')) document.getElementById('scannerToggle').click(); });
  const got = await p.evaluate(() => { for (const e of document.querySelectorAll('.pwr-board-stage [data-item]')) {
    e.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    const m = document.querySelector('.scan-manual'); if (m && /^\d+\.[1-9]/.test(m.getAttribute('data-scan-sec'))) return [m.getAttribute('data-scan-doc'), m.getAttribute('data-scan-sec')]; } return null; });
  if (!got) throw new Error('no board item offers a manual section');
  return got;
};
const landed = (p, sec) => p.evaluate(sec => { const c = document.getElementById('manualContent'), h = c.querySelector('#s' + sec.replace(/\./g, '-'));
  if (!h) return { text: c.textContent.slice(0, 80) };
  return { off: Math.round(h.getBoundingClientRect().top - c.getBoundingClientRect().top), scroll: Math.round(c.scrollTop), end: c.scrollTop + c.clientHeight >= c.scrollHeight - 2 }; }, sec);
const onSection = r => r.scroll > 0 && (Math.abs(r.off) < 40 || (r.end && r.off > 0));
const drawn = p => p.waitForFunction(() => document.querySelector('#manualContent .mdoc'), null, { timeout: 15000 }).then(() => true, () => false);
const text = (p, q) => p.evaluate(q => document.querySelector(q).textContent.trim(), q);
const about = async (p, id) => { await p.evaluate(id => document.querySelector('[data-site-doc="' + id + '"]').click(), id);
  await p.waitForFunction(() => document.getElementById('docBody').textContent.length > 400, null, { timeout: 8000 }).catch(() => {});
  const r = [await text(p, '#docTitle'), (await text(p, '#docBody')).length]; await p.click('#docClose'); return r; };
const tags = (p, w) => p.evaluate(w => window.__tags.filter(u => u.indexOf(w) > 0).length, w);   // Chrome joins two loads of one address into one request, so count the tags
const aboutOk = a => a[0][0] === 'Disclaimer' && a[1][0] === 'License' && a[2][0] === 'Changelog' && a.every(x => x[1] > 400);

(async () => {
  let b, srv;
  try {
    run('site/build_site.js', [], { RD_SITE_OUT: SITE, RD_SITE_CHANNEL: 'public' });
    run('tools/make_portable.js', [ONE]);
    fs.writeFileSync(ONE, mutate('bundle', fs.readFileSync(ONE, 'utf8')));
    const shell = fs.readFileSync(path.join(SITE, 'ui', 'shell.html'), 'utf8');
    const stamp = (/href="manual_md\.js(\?v=[^"]+)"/.exec(shell) || [])[1] || 'none';
    const counted = new Set(); shell.replace(/<link\s+rel="late-script"[^>]*>/g, '').replace(/(?:src|href)="([^"?#]+\.(?:js|css))[^"]*"/g, (m, f) => counted.add(base(f)));
    srv = http.createServer((q, r) => {
      const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]));
      if (f.indexOf(SITE) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      let body = fs.readFileSync(f); if (INJ && (MUT[INJ][0] === path.basename(f)) && /\/ui\//.test(f)) body = mutate(path.basename(f), body.toString('utf8'));
      r.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' }); r.end(body);
    });
    await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
    const URL_ = 'http://127.0.0.1:' + srv.address().port + '/ui/shell.html?engine=pwr2';
    b = await chromium.launch();
    const open = async (url, opt) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage(), reqs = [], errs = [];
      p.on('request', q => reqs.push(q.url())); p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(() => { window.__tags = []; new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(e => { if (e.tagName === 'SCRIPT' && /manual_md|site_docs/.test(e.src)) window.__tags.push(e.src); }))).observe(document, { childList: true, subtree: true }); });
      if (opt) await opt(p); await p.goto(url); await board(p); return { c, p, reqs, errs, late: w => reqs.filter(u => LATE.test(u) && (!w || u.indexOf(w) > 0)) }; };

    // ---- SITE
    let s = await open(URL_), p = s.p;
    await p.waitForTimeout(2500);
    const asked = new Set(s.reqs.map(u => base(u.split('?')[0])).filter(f => /\.(js|css)$/.test(f)));
    ck('site: the page requests the ' + counted.size + ' scripts and stylesheets run_site_build counts, and no other', asked.size === counted.size && [...asked].every(f => counted.has(f)),
      asked.size + ' requested; not counted: ' + [...asked].filter(f => !counted.has(f)).join(', ') + '; not requested: ' + [...counted].filter(f => !asked.has(f)).join(', '));
    ck('site: the manual and the About pages are not requested with the board', !s.late().length, s.late().join(' '));
    let at = await cite(p);
    await p.route('**/manual_md.js*', r => setTimeout(() => r.continue().catch(() => {}), 1200));
    await p.click('.scan-manual');
    ck('site: a plain loading line until the manual arrives', (await text(p, '#manualContent')) === 'Loading the manual…', await text(p, '#manualContent'));
    await p.evaluate(() => { const m = document.querySelector('.scan-manual'); document.getElementById('manualClose').click(); m.click(); m.click(); });
    await drawn(p);
    let r = await landed(p, at[1]);
    ck('site: the Scanner link lands on its section, §' + at[1] + ' of ' + at[0], onSection(r), JSON.stringify(r));
    await p.waitForTimeout(1500);
    ck('site: opened three times while loading, requested once', s.late('manual_md').length === 1 && (await tags(p, 'manual_md')) === 1, s.late('manual_md').length + ' requests, ' + await tags(p, 'manual_md') + ' tags');
    ck('site: the late address carries the build stamp', s.late('manual_md').every(u => u.endsWith('manual_md.js' + stamp)) && stamp !== 'none', s.late('manual_md').join(' ') + ' wants ' + stamp);
    await p.click('#manualClose');
    let a = [await about(p, 'disclaimer'), await about(p, 'license'), await about(p, 'changelog')];
    ck('site: Disclaimer, License and Changelog open, from one stamped request', aboutOk(a) && s.late('site_docs').length === 1 && s.late('site_docs')[0].endsWith(stamp), JSON.stringify(a) + ' ' + s.late('site_docs').join(' '));
    ck('site: no script error', !s.errs.length, s.errs.join(' | '));
    await s.c.close();
    // closed before it arrives; and two About pages asked for before the file arrives
    s = await open(URL_, p => p.route(LATE, r => setTimeout(() => r.continue().catch(() => {}), 1500))); p = s.p;
    await p.evaluate(() => { document.getElementById('manualBtn').click(); document.getElementById('manualClose').click(); });
    await p.waitForFunction(() => window.RD.MANUAL_MD, null, { timeout: 15000 }); await p.waitForTimeout(300);
    ck('site: a manual closed while loading stays closed', !(await p.isVisible('#manualOverlay')), 'it opened by itself');
    await p.evaluate(() => { document.querySelector('[data-site-doc="license"]').click(); document.getElementById('docClose').click(); document.getElementById('logoVer').click(); });
    const wait = await text(p, '#docTitle') + ' / ' + await text(p, '#docBody');
    await p.waitForFunction(() => window.RD.SITE_DOCS, null, { timeout: 15000 }); await p.waitForTimeout(300);
    ck('site: the page asked for last is the one shown (License, then the version number)', wait === 'Changelog / Loading the changelog…' && (await text(p, '#docTitle')) === 'Changelog' && (await text(p, '#docBody')).length > 400,
      wait + ' then ' + await text(p, '#docTitle'));
    ck('site: the About file asked for twice while loading, requested once', s.late('site_docs').length === 1 && (await tags(p, 'site_docs')) === 1, s.late('site_docs').length + ' requests, ' + await tags(p, 'site_docs') + ' tags');
    await s.c.close();

    // ---- FAILURE
    for (const [how, fail] of [['blocked', r => r.abort()], ['answered with a web page', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>sign in</html>' })]]) {
      s = await open(URL_, p => p.route(LATE, fail)); p = s.p; at = await cite(p); await p.click('.scan-manual');
      await p.waitForSelector('#manualContent [data-late-retry]', { timeout: 6000 }).catch(() => {});
      const msg = await text(p, '#manualContent'); await p.unroute(LATE);
      if (await p.isVisible('#manualContent [data-late-retry]')) await p.click('#manualContent [data-late-retry]');
      await drawn(p); r = await landed(p, at[1]);
      ck('failure: manual ' + how + ': a message, and Retry lands on the section', /^Could not load the manual\. .*Retry$/.test(msg) && onSection(r), msg + ' then ' + JSON.stringify(r));
      await p.click('#manualClose'); await p.route(LATE, fail);
      await p.evaluate(() => document.querySelector('[data-site-doc="license"]').click());
      await p.waitForSelector('#docBody [data-late-retry]', { timeout: 6000 }).catch(() => {});
      const dm = await text(p, '#docBody'); await p.unroute(LATE);
      if (await p.isVisible('#docBody [data-late-retry]')) await p.click('#docBody [data-late-retry]');
      await p.waitForTimeout(800); const dl = (await text(p, '#docBody')).length;
      ck('failure: License ' + how + ': a message, and Retry shows it', /^Could not load the license\. .*Retry$/.test(dm) && dl > 400, dm + ' then ' + dl);
      await s.c.close();
    }

    let cut = 0;
    s = await open(URL_, async p => { await p.route('**/ui/app.js*', async r => { const q = await r.fetch(), t = await q.text(); cut = t.split(/LATE_MS ?= ?20000/).length - 1; /* the site ships without the spaces that do nothing */ await r.fulfill({ response: q, body: t.replace(/LATE_MS ?= ?20000/, 'LATE_MS=1500') }); });
      await p.route(LATE, () => {}); }); p = s.p; at = await cite(p); await p.click('.scan-manual');
    await p.waitForSelector('#manualContent [data-late-retry]', { timeout: 6000 }).catch(() => {});
    const hm = await text(p, '#manualContent'); await p.unroute(LATE);
    if (await p.isVisible('#manualContent [data-late-retry]')) await p.click('#manualContent [data-late-retry]');
    await drawn(p); r = await landed(p, at[1]);
    ck('failure: a request that never answers: a message after the time limit, and Retry lands on the section', cut === 1 && /^Could not load the manual\. .*Retry$/.test(hm) && onSection(r), cut + ' ' + hm + ' then ' + JSON.stringify(r));
    await s.c.close();

    // ---- BOARD
    const NEW = '**/ui/board_new.js*', told = async (how, act, q) => {
      const c = await b.newContext({ viewport: q === 'phone' ? { width: 390, height: 844 } : { width: 1366, height: 768 } }), p = await c.newPage(); await p.route(NEW, act); await p.goto(URL_ + (q === 'default' ? '' : '&board=new')); await p.waitForTimeout(1500);
      const r = await p.evaluate(() => { const d = document.getElementById('boardMissing'), k = d && d.querySelector('button').getBoundingClientRect(); return { said: d ? d.textContent : '', shown: !!d && document.elementFromPoint(innerWidth / 2, 5).closest('#boardMissing') === d && k.bottom < innerHeight, plants: [].filter.call(document.querySelectorAll('.pwr-board-stage'), e => e.checkVisibility()).length, mail: !!d && !!d.querySelector('a[href^="mailto:reactordynamics@gmail.com"]') }; });
      if (process.env.SHOTDIR) await p.screenshot({ path: path.join(process.env.SHOTDIR, 'board_missing_' + how.replace(/\W+/g, '_') + '.png') });
      if (r.said) { await p.unroute(NEW); await p.click('#boardMissing button'); r.back = await p.waitForFunction(() => window.RD && RD.BoardCards && RD.BoardCards.state().on && !document.getElementById('boardMissing'), null, { timeout: 15000 }).then(() => true, () => false); }
      await c.close(); return r; };
    const src = fs.readFileSync(path.join(SITE, 'ui', 'board_new.js'), 'utf8'), js = t => r => r.fulfill({ status: 200, contentType: 'text/javascript', body: t }), cutAt = src.lastIndexOf('\n;\n');
    for (const [how, act, q] of [['throws at its start', js('throw new Error("first part");\n' + src)], ['throws in its last part', js(src.slice(0, cutAt) + '\n;throw new Error("last part");\n' + src.slice(cutAt))], ['does not arrive, on a phone', r => r.abort(), 'phone']]) {
      r = await told(how, act, q);
      ck('board: the file ' + how + ': one message with Reload and the address, no plant drawn, and Reload brings the new board', cutAt > 0 && r.shown && /did not load completely.*Reload/.test(r.said) && r.mail && !r.plants && r.back, JSON.stringify(r));
    }
    r = await told('default', js('throw new Error("first part");\n' + src), 'default');
    ck('board: without ?board=new the same fault leaves the board players have and no message', !r.said && r.plants === 1, JSON.stringify(r));

    // ---- FILE and OFFLINE
    const FILE = 'file://' + path.join(ROOT, 'ui', 'shell.html');
    for (const [name, url] of [['file, Full board', FILE + '?engine=pwr2'], ['file, Simplified board', FILE + '?engine=pwr_simple'], ['offline copy', 'file://' + ONE + '?engine=pwr2']]) {
      const off = name === 'offline copy', refused = [];
      s = await open(url, async p => { if (off) { await p.context().setOffline(true); await p.route(u => String(u).indexOf(ONE) < 0 && !/^(data|blob):/.test(String(u)), r => { refused.push(r.request().url()); r.abort(); }); } }); p = s.p;
      const before = s.late().length;   // the Simplified board's parts cite no section, so there the link is made by hand
      if (/simple/.test(url)) { at = ['ch2_board_reactor', '2.7.3']; await p.evaluate(a => { const e = document.createElement('button'); e.setAttribute('data-scan-doc', a[0]); e.setAttribute('data-scan-sec', a[1]);
        document.getElementById('scannerPanel').appendChild(e); e.click(); }, at); } else { at = await cite(p); await p.click('.scan-manual'); }
      await drawn(p); r = await landed(p, at[1]);
      await p.click('#manualClose').catch(() => {});
      a = [await about(p, 'disclaimer'), await about(p, 'license'), await about(p, 'changelog')];
      ck(name + ': the manual opens at §' + at[1] + ' and the About pages open' + (off ? ', with nothing requested' : ', each file loaded once'),
        onSection(r) && aboutOk(a) && !s.errs.length && (off ? !refused.length : before === 0 && s.late().length === 2), JSON.stringify([r, a, before, s.late().length, refused, s.errs]));
      await s.c.close();
    }
  } finally { if (b) await b.close(); if (srv) srv.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
  if (INJ && !hit) throw new Error('injection ' + INJ + ' was never applied');
  console.log('\nverify_late_load: ' + (n - bad) + '/' + n + (bad ? ' FAIL' : ' PASS'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
