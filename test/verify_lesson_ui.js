/* verify_lesson_ui.js: Lesson 1 in the browser: what is drawn, what a click and a key do, and that nothing moves.
 * 1366x768 is played with the mouse (and every wrong turn), 1600x1000 with the keyboard alone. The words and the plant's
 * numbers are run_lesson.js's; here the board's own drawn numbers are read against the line.
 *
 *   node test/verify_lesson_ui.js [--only=1366|1600|off] [--shot=<folder>]
 *   node test/verify_lesson_ui.js --inject=<name>       breaks one thing; exits 0 only when the gate CAUGHT it */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), { chromium } = require('playwright-core');
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const INJ = arg('inject'), ONLY = arg('only');
const css = t => p => p.addStyleTag({ content: t }), js = f => p => p.evaluate(f);
const INJECT = {
  shift: css('.scanline.lesson { height: 34px !important; }'),
  clip: css('.scanline.lesson > .lsn-line { font-size: 17px !important; }'),
  dim: js(() => { RD.LessonView.scope = () => null; }),
  dead: css('.lsn-hit { pointer-events: none !important; }'),
  cross: js(() => { RD.LESSONS.lesson_shut_down.steps[0].targets[1].rect[1] += 8; }),
  tab: js(() => { new MutationObserver(() => document.querySelectorAll('.lsn-hit').forEach(b => { if (b.tabIndex !== -1) b.tabIndex = -1; })).observe(document.body, { childList: true, subtree: true }); }),
  focus: js(() => { const f = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (o) { if (!(o && o.preventScroll)) f.call(this, o); }; }),
  paused: js(() => { RD.LESSONS.lesson_shut_down.aside.paused = 'x'; }),
  silent: js(() => { RD.LessonRunner.prototype.elsewhere = () => false; }),
  leave: js(() => { const s = RD.LessonView.stop; RD.LessonView.stop = function () { s(); document.getElementById('scannerPanel').classList.add('lesson'); }; }),
  number: js(() => { const r = RD.LESSONS.lesson_shut_down.steps[0]; r.yes = 'It leaves at 590 °F and comes back at 550 °F.'; }),
  names: css('.lsn-name { display: none; }'),
  cover: js(() => { RD.LESSONS.lesson_shut_down.steps[1].names[2].at = [1235, 360]; }),
  hover: js(() => { RD.LessonView.hover = () => {}; }),
  boxoff: js(() => { RD.LESSONS.lesson_shut_down.steps.find(s => s.id === 'source').targets[0].rect = [533, 456, 162, 273]; }),
  panemoves: css('.lsn-now, .lsn-more { height: auto !important; }'),
  old: null
};
/* the ones a page script cannot reach: one line of the source changed, in a tree of links */
const APP = 'ui/app.js', VIEW = 'ui/lesson_view.js', PATCH = {
  double: [VIEW, 'if (e.detail > 1 || now - keyAt < GUARD_MS) return;', ''],
  twotasks: [VIEW, "put('.lsn-now', esc(v.line));", "put('.lsn-now', v.phase === 'yes' ? 'Press Go on.' : esc(v.line));"],
  autosave: [APP, "if (lessonOn()) h = '<div class", "if (false) h = '<div class"],
  leave60: [APP, "if (!newPlant && service.timeAcceleration > 1) cmd({ action: 'set_speed', value: 1 });   // whoever", "// whoever"],
  forgets: [APP, 'lessonStop(step); lessonKept = keep;', 'lessonStop(step);'],
  keeps: [APP, "    lessonKept = null;\n    lessonStop(null, true);", "    lessonStop(null, true);"],
  rebuilt: [VIEW, "if (drawn.shape !== shape || !cur.querySelector('.lsn-pane')) {", 'if (true) {'],
  quick: [VIEW, 'keyAt = -1e9; return; }', 'return; }'],
  held: [VIEW, "if (e.repeat && e.key === 'Enter' && ours(e.target)) e.preventDefault();", ''],
  unseen: [APP, "lessonStop();   // from the Manual", '// from the Manual'],
  cutoff: ['ui/lesson_runner.js', "this.setAside('refused', this.def.aside.refused); this.reason = why;", "this.setAside('refused', why);"],
  beat0: [APP, 'RD.LessonView && RD.LessonView.id() === mission.id ? RD.LessonView.stepIndex() : 0;', '0;'],
  public: ['site/flags.js', "label: 'Lessons',\n      stage: 'preview',", "label: 'Lessons',\n      stage: 'public',"]
};
const ROOT = path.join(__dirname, '..');
function root() {
  const pt = PATCH[INJ]; if (!pt) return ROOT;
  const src = fs.readFileSync(path.join(ROOT, pt[0]), 'utf8');
  if (src.split(pt[1]).length !== 2) { console.error('injection ' + INJ + ': its line is not in the source exactly once'); process.exit(2); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_lesson_')), parts = pt[0].split('/'); let from = ROOT, to = dir;
  parts.forEach((x, i) => {
    fs.readdirSync(from).forEach(n => { if (n !== x) fs.symlinkSync(path.join(from, n), path.join(to, n)); });
    from = path.join(from, x); to = path.join(to, x); if (i < parts.length - 1) fs.mkdirSync(to);
  });
  fs.writeFileSync(to, src.replace(pt[1], pt[2]));
  return dir;
}
if (INJ && !(INJ in INJECT) && !(INJ in PATCH)) { console.error('unknown injection ' + INJ); process.exit(2); }
let n = 0, bad = 0;
const ck = (name, ok, got) => { n++; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' :: ' + got)); };

/* everything the page can say about itself, in one read */
const look = () => {
  const R = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10).join(); };
  const q = s => document.querySelector(s), line = q('#lessonLine'), key = q('#lessonKey');
  const rg = document.createRange(); rg.selectNodeContents(line);
  const op = id => +getComputedStyle(q('.pwr-board-stage [data-item="' + id + '"]')).opacity;
  const text = id => q('.pwr-board-stage [data-item="' + id + '"]').textContent;
  const nums = [...document.querySelectorAll('.pwr-board-stage .bd-value, .pwr-board-stage .bd-text')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return [e.textContent, g.getBoundingClientRect()]; }).filter(x => x[1].width);
  const cross = [], hits = [...document.querySelectorAll('.lsn-hit')].map(h => {
    const r = h.getBoundingClientRect(), id = h.getAttribute('data-lsn-hit'), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    /* a digit's own ink is about the middle 60 % of its line box */
    nums.forEach(([t, b]) => { const y0 = b.top + b.height * .2, y1 = b.bottom - b.height * .2;
      const inX = b.right > r.left && b.left < r.right, inY = y1 > r.top && y0 < r.bottom;
      if ((inX && ((r.top > y0 && r.top < y1) || (r.bottom > y0 && r.bottom < y1))) || (inY && ((r.left > b.left + 1 && r.left < b.right - 1) || (r.right > b.left + 1 && r.right < b.right - 1)))) cross.push(id + ' x "' + t + '"'); });
    return { id, top: at === h, label: h.getAttribute('aria-label') };
  });
  const board = q('.pwr-board-stage').getBoundingClientRect(), meet = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  const nm = [...document.querySelectorAll('.lsn-name')].map(e => [e.textContent.replace(/\s/, ' '), e.getBoundingClientRect()]).filter(x => x[1].width), over = [];
  const ink = []; { const w = document.createTreeWalker(q('.pwr-board-stage'), NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { if (!t.textContent.trim() || t.parentElement.closest('.lsn-layer')) continue; const g = document.createRange(); g.selectNodeContents(t); const b = g.getBoundingClientRect(); if (b.width) ink.push([t.textContent.trim(), { left: b.left, right: b.right, top: b.top + b.height * .2, bottom: b.bottom - b.height * .2 }]); } }
  nm.forEach(([t, b], i) => { ink.forEach(([u, c]) => { if (meet(b, c)) over.push(t + ' on "' + u + '"'); }); nm.slice(i + 1).forEach(([u, c]) => { if (meet(b, c)) over.push(t + ' on ' + u); }); if (b.left < board.left || b.right > board.right || b.bottom > board.bottom) over.push(t + ' off the board');
    document.querySelectorAll('.lsn-hit').forEach(h => { const c = h.getBoundingClientRect(); if (meet(b, c) && !(b.left >= c.left && b.right <= c.right && b.top >= c.top && b.bottom <= c.bottom)) over.push(t + ' across an outline'); }); });
  const pn = q('.lsn-pane');
  return { line: line.textContent, fits: rg.getBoundingClientRect().width <= line.clientWidth + .5, key: key.hidden ? '' : key.textContent, hits, cross,
    out: hits.length && [...document.querySelectorAll('.lsn-hit')].some(h => { const r = h.getBoundingClientRect(); return r.left < board.left || r.right > board.right || r.top < board.top || r.bottom > board.bottom; }),
    boxes: ['.pwr-board-stage', '#scannerPanel', '.bottom-row', '.strip-chart', '.alarm-panel', '#speed', '#tabbar', '.sim-controls', '#instructorCard'].map(s => s + ' ' + (q(s) ? R(q(s)) : '-')).join('\n'),
    op: { reactor: op('reactorVessel'), turbine: op('turbineGenerator'), pzr: op('pressurizer'), tower: op('coolingTower'), top: Math.min(...['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'].map(op)) },
    thot: parseInt(text('imrr4fnxhlc')), tcold: parseInt(text('imrr4g29a7c')), mwe: parseInt(text('imrppeh5hkb')), dump: parseInt(text('imsgunuyvon')),
    power: parseFloat((/([\d.]+)%\D*$/.exec(text('imrzl4b7g9m')) || [])[1]), tavg: parseInt(text('ims2immk7ks').replace(/\D*/, '')),
    focus: document.activeElement ? document.activeElement.getAttribute('data-lsn-hit') || document.activeElement.id : '', step: RD.LessonView.active() ? RD.LessonView.runner().step().id : null,
    names: nm.map(x => x[0]), over, now: pn ? pn.querySelector('.lsn-now').textContent : '', pane: pn ? ['.lsn-now', '.lsn-more', '.lsn-end', '.lsn-under', '.lsn-list'].map(k => { const b = pn.querySelector(k).getBoundingClientRect(); return k + ' ' + Math.round(b.top) + ' ' + Math.round(b.bottom); }).join() : '', under: pn ? pn.querySelector('.lsn-under').textContent : '',
      clipped: pn ? ['.lsn-now', '.lsn-more'].filter(k => { const e = pn.querySelector(k); return e.scrollHeight > e.clientHeight + 1; }).join() : '',
    list: [...document.querySelectorAll('.lsn-list li')].map(e => e.textContent), dimming: !!q('.pwr-board-stage.bd-dimming') };
};

const SHELL = 'file://' + path.join(root(), 'ui', 'shell.html') + '?engine=pwr2&dev=1';
async function play(b, W, H, keys) {
  const at = ' at ' + W + 'x' + H, p = await b.newPage({ viewport: { width: W, height: H } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(SHELL + (INJ === 'old' ? '&opener=1' : ''));
  await p.waitForTimeout(1200);
  if (INJ && INJECT[INJ]) await INJECT[INJ](p);
  const cats = await p.evaluate(() => [...document.querySelectorAll('#mpModes [data-mmode]')].map(e => e.getAttribute('data-mmode')));
  ck('Lessons is the last row of the menu' + at, cats[cats.length - 1] === 'lessons', cats.join());
  await p.click('[data-mmode="lessons"]');
  const pane = await p.textContent('#mpContent');
  ck('the menu offers Lesson 1 and not the old lesson' + at, /Lesson 1: Shut it down/.test(pane) && !/cut the load/.test(pane) && !(await p.$('[data-mopener]')), pane);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ck('the Instructor tab does not offer the old lesson' + at, !(await p.$('[data-opener-start]')), 'the offer is up');
  const before = await p.evaluate(look);
  await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]'); if (keys) { await p.focus('[data-mlesson]'); await p.keyboard.press('Enter'); } else await p.click('[data-mlesson]');
  if (await p.$('[data-mconfirm-go]')) { if (keys) { await p.focus('[data-mconfirm-go]'); await p.keyboard.press('Enter'); } else await p.click('[data-mconfirm-go]'); }
  await p.waitForSelector('#scannerPanel.lesson'); await p.waitForFunction(() => document.getElementById('lessonLine').textContent);
  await p.waitForTimeout(600);
  const boxOf = (s, k) => (s.boxes.split('\n').find(x => x.startsWith(k)) || '');
  let s = await p.evaluate(look); const home = s.boxes, moved = [], over = [], dead = [], cross = [], named = [], two = [], pane0 = s.pane, unnamed = [], cut = [];
  ck('the line stands exactly where the Scanner stood' + at, ['.pwr-board-stage', '#scannerPanel', '.bottom-row'].every(k => boxOf(s, k) === boxOf(before, k)), before.boxes + '\n->\n' + s.boxes);
  const see = async (ms) => { await p.waitForTimeout(ms == null ? 200 : ms); s = await p.evaluate(look);
    if (s.boxes !== home) moved.push(s.step + ': ' + s.boxes.split('\n').filter((x, i) => x !== home.split('\n')[i]).join(' ')); if (!s.fits) over.push(s.line); if (s.out) over.push('a part outside the board on ' + s.step);
    s.hits.filter(h => !h.top || !h.label || /[{}]/.test(h.label)).forEach(h => dead.push(s.step + '/' + h.id)); cross.push(...s.cross.map(c => s.step + ': ' + c));
    if (s.pane !== pane0) moved.push(s.step + ' pane: ' + s.pane + ' was ' + pane0); named.push(...s.over.map(c => s.step + ': ' + c)); if (s.now !== s.line) two.push(s.step + ': ' + s.line + ' / ' + s.now); if (s.clipped) cut.push(s.step + ' ' + s.clipped);
    if (s.hits.length && s.names.length < 2) unnamed.push(s.step); return s; };
  /* mouse: click it. keyboard: Tab to it (never more than its neighbours away), then Enter */
  let far = [];
  const press = async (sel, label) => {
    if (!keys) { await p.click(sel, { timeout: 4000 }).catch(() => dead.push(label)); return; }
    let k = 0; for (; k < 18; k++) { if (await p.evaluate(q => document.activeElement === document.querySelector(q), sel)) break; await p.keyboard.press(k < 6 ? 'Tab' : 'Shift+Tab'); }
    if (k === 18) { far.push(label + ' (focus on ' + (await p.evaluate(look)).focus + ')'); await p.focus(sel); }
    await p.keyboard.press('Enter');
  };
  const hit = id => press('[data-lsn-hit="' + id + '"]', id), go = async () => { await p.waitForTimeout(550); await press('#lessonKey', 'Go on'); };   // a press in the first half second is not taken
  const until = (re, ms) => p.waitForFunction(r => new RegExp(r).test(document.getElementById('lessonLine').textContent), re, { timeout: ms || 20000 }).then(() => true, () => false);
  const num = re => { const m = re.exec(s.line); return m ? +m[1] : NaN; };

  /* step 1 */
  await see();
  ck('the focus is ' + (keys ? 'on the first part for a player who started by keyboard' : 'left alone for a mouse player') + at, keys ? s.focus === 'hot' : !/^(hot|cold|lessonKey)$/.test(s.focus), s.focus);
  await p.waitForTimeout(500); await see();
  ck('step 1: loop one is lit, the turbine, the tower and the pressurizer are dim, the top row is not' + at,
    s.op.reactor === 1 && s.op.top === 1 && [s.op.turbine, s.op.tower, s.op.pzr].every(v => v > .25 && v < .5), JSON.stringify(s.op));
  if (!keys) {
    const pt = await p.evaluate(() => { const r = document.querySelector('[data-item="imrppx5n1ay"]').getBoundingClientRect(); return [r.x + 20, r.y + 5]; });
    const q0 = s.line; await p.mouse.click(...pt); await see();
    ck('a click elsewhere on the board is answered' + at, s.line !== q0 && /two pipes/.test(s.line), s.line);
    await p.mouse.click(...pt); await p.waitForTimeout(80);
    ck('the same click again still shows' + at, await p.evaluate(() => document.getElementById('lessonLine').classList.contains('lsn-flash')), 'no blink');
    await p.click('#playBtn'); await see(500);
    ck('paused: the line says how to go on' + at, /paused\. Press Play/.test(s.line), s.line);
    await p.click('#playBtn'); await see(500);
    ck('...and the question is back after Play' + at, s.hits.length === 2 && !/paused/.test(s.line), s.line);
  }
  ck('step 1: the lit parts carry their names' + at, s.names.join() === 'Reactor,Fuel,Steam generator,Coolant pump', s.names.join());
  if (!keys) {
    const mid = q => p.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * .6]; }, q);
    await p.mouse.move(...await mid('[data-item="steamGenerator"]')); await see(); const u1 = s.under;
    await p.mouse.move(...await mid('[data-item="condenser"]')); await see();
    ck('pointing at a part names it, as in free play' + at, /^Steam Generator/i.test(u1) && /^(Main )?Condenser/i.test(s.under), u1 + ' / ' + s.under);
  }
  await hit('cold'); await see();
  ck('the wrong pipe is told its own temperature' + at, Math.abs(num(/reads (\d+) °F/) - s.tcold) <= 1, s.line + ' / board ' + s.tcold);
  await hit('hot'); await see();
  ck('the right pipe: the line has the board\'s two numbers' + at, Math.abs(num(/leaves at (\d+)/) - s.thot) <= 1 && Math.abs(num(/back at (\d+)/) - s.tcold) <= 1, s.line + ' / board ' + s.thot + ' ' + s.tcold);
  ck('...the outlines are gone and the key says Go on' + at, !s.hits.length && s.key === 'Go on', s.hits.length + ' ' + s.key);
  await p.waitForTimeout(100); await press('#lessonKey', 'Go on'); await see();   // well inside the half second
  ck('step 1: a quick Go on after the right answer is taken' + at, s.step === 'power' || s.hits.length > 0, s.step + ' ' + s.key);
  /* steps 2 and 3 */
  await hit('condenser'); await see(); ck('step 2, wrong part: told why' + at, /second/.test(s.line), s.line);
  await hit('turbine'); await see();
  ck('step 2: OUTPUT in the line is the board\'s' + at, Math.abs(num(/OUTPUT reads (\d+)/) - s.mwe) <= 1, s.line + ' / board ' + s.mwe);
  await go(); await see();
  if (keys) await go(); else await hit('tower');       // the keyboard route presses Show me here
  await see();
  ck('step 3: ' + (keys ? 'Show me answers it' : 'the tower answers it') + at, /In the tower/.test(s.line), s.line);
  ck('...and the whole board is lit' + at, !s.dimming, 'still dim');
  const live = () => p.evaluate(() => { const L = RD.LessonView.runner(), s = RD.__dev.service().assembleSnapshot(); return { step: L.step().id, scrammed: !!s.rps_state.scrammed, armed: L.armed, list: L.list.length }; });
  /* two presses of the key where the second would land on "Show me", which presses SCRAM */
  const twice = async () => {
    await p.waitForTimeout(550);
    if (!keys) { await p.dblclick('#lessonKey'); await p.waitForTimeout(120); await p.click('#lessonKey', { timeout: 300 }).catch(() => {}); return; }
    await p.focus('#lessonKey'); for (let i = 0; i < 30; i++) { await p.keyboard.down('Enter'); await p.waitForTimeout(40); } await p.keyboard.up('Enter');
  };
  await twice(); await see(900); let now = await live();
  ck((keys ? 'Enter held down' : 'a double click, then a third click,') + ' on Go on at step 3 does not press SCRAM' + at, now.step === 'scram' && !now.scrammed && s.key === 'Show me', JSON.stringify(now) + ' ' + s.key);
  /* step 4 */
  const SCRAM = '[data-item="imrqr8ecji6"]';
  if (!keys) {
    await p.click(SCRAM); ck('step 4: one press of SCRAM is explained when it runs out' + at, await until('^The button went back', 8000), (await p.evaluate(look)).line);
    await p.click(SCRAM); await p.waitForTimeout(400); await p.click(SCRAM);
  } else await go();                                    // Show me presses SCRAM
  await until('alarms are expected', 15000); await see();
  ck('step 4: the shutdown is said, with the alarms expected' + at, s.step === 'scram' && s.key === 'Go on', s.step + ' ' + s.line);
  await go(); await see();
  /* step 5 */
  await hit('adv'); await see(); ck('step 5: a shut valve is told it is shut' + at, /0 %, so it is shut/.test(s.line), s.line);
  await hit('dump'); await see();
  ck('step 5: the steam dump\'s number is the board\'s' + at, Math.abs(num(/read (\d+) % when/) - s.dump) <= 6, s.line + ' / board ' + s.dump);
  await go(); await see(3200);
  ck('step 6: the lesson has put the clock at 5x' + at, await p.evaluate(() => RD.__dev.service().timeAcceleration) === 5, 'not 5x');
  ck('step 6: the line counts plant time down, and the button under the pointer is not replaced' + at, await p.evaluate(async () => { const b = document.querySelector('[data-lsn="leave"]'), l = document.getElementById('lessonLine').textContent; await new Promise(r => setTimeout(r, 700)); const m = document.getElementById('lessonLine').textContent; return b === document.querySelector('[data-lsn="leave"]') && l !== m && /plant time left/.test(m); }), 'no countdown, or a new button');
  await until('REACTOR POWER read ', 60000); await see();
  ck('step 6: REACTOR POWER in the line is the board\'s' + at, Math.abs(num(/read ([\d.]+) %/) - s.power) <= .1, s.line + ' / board ' + s.power);
  if (!keys) { await p.waitForTimeout(550); await p.dblclick('#lessonKey'); await p.waitForTimeout(120); } else await go();
  await see(600);
  ck('step 7: three choices on the line, and none pressed for the player' + at, s.step === 'expect' && await p.evaluate(() => document.querySelectorAll('#lessonChoices button').length) === 3, s.step);
  if (keys) ck('step 7: the focus is on the first choice' + at, await p.evaluate(() => document.activeElement.getAttribute('data-lsn-choice')) === 'warmer', s.focus);
  await press('[data-lsn-choice="cooler"]', 'Cooler'); await see();
  ck('step 8 ends by the plant\'s clock and answers what the player expected' + at, await until('^You expected cooler\\. .* about the same', 90000), (await p.evaluate(look)).line); await see();
  ck('...with the board\'s temperature, back at 1x' + at, Math.abs(num(/is (\d+) °F now/) - s.tavg) <= 1 && await p.evaluate(() => RD.__dev.service().timeAcceleration) === 1, s.line + ' / board ' + s.tavg);
  await go(); await see();
  /* the outlines against the drawn metal */
  const off = await p.evaluate(() => { const st = document.querySelector('.pwr-board-stage').getBoundingClientRect(), k = st.width / 2400;
    const art = { reactor: ['reactorVessel', 0], sg: ['steamGenerator', 1], rcp: ['imrobpq4a70', 0] }, out = [];
    for (const id in art) { const svg = document.querySelector('[data-item="' + art[id][0] + '"] svg'), h = document.querySelector('[data-lsn-hit="' + id + '"]').getBoundingClientRect(); let a = svg.children[art[id][1]].getBoundingClientRect(), L = 1e9, R = 0;
      [...svg.children].forEach(c => { const b = c.getBoundingClientRect(); if (b.width > a.width * .5) { L = Math.min(L, b.left); R = Math.max(R, b.right); } });
      const l = (L - h.left) / k, r = (h.right - R) / k; if (l < 0 || r < 0 || Math.abs(l - r) > 8) out.push(id + ' left ' + l.toFixed(0) + ' right ' + r.toFixed(0)); }
    return out; });
  ck('step 9: each outline stands even about its part' + at, !off.length, off.join());
  await hit('rcp'); await see(); ck('step 9: the pump gets partial credit' + at, /does add a little heat/.test(s.line), s.line);
  await hit('reactor'); await see(); await go(); await see(); await go(); await see(); await twice(); await see(700);
  now = await p.evaluate(() => ({ t: RD.__dev.service().simTime }));
  ck((keys ? 'Enter held down' : 'a double click') + ' at step 11 stops at the end and keeps the plant and the list' + at, s.step === 'end' && s.key === '' && now.t > 200, s.step + ' ' + s.key + ' T+' + now.t);
  ck('the end: the last line, the whole list' + at, s.step === 'end' && s.list.length === 11, s.step + ' ' + s.list.length);
  ck('the end: all three buttons are in view' + at, await p.evaluate(() => [...document.querySelectorAll('.lsn-end button')].filter(e => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e; }).length) === 3, 'covered or scrolled away');
  ck('nothing on the page moved during the lesson' + at, !moved.length, moved.slice(0, 3).join('\n'));
  ck('every line fits its row' + at, !over.length, over.join(' | '));
  ck('every part can be clicked and has a name' + at, !dead.length, dead.join());
  ck('no name stands on a reading, another name or an outline' + at, !named.length, [...new Set(named)].join(' | '));
  ck('every question with parts to click names the parts' + at, !unnamed.length, unnamed.join());
  ck('the bar and the Instructor tab say the same thing at every step' + at, !two.length, two.slice(0, 3).join(' | '));
  ck('no text on the Instructor tab is cut off' + at, !cut.length, cut.join());
  ck('no outline crosses a number or a name' + at, !cross.length, [...new Set(cross)].join(' | '));
  if (keys) ck('Tab reaches every part and the key, and Enter presses it' + at, !far.length, far.join(' | '));
  if (!keys) { await p.click('[data-lsn="next"]'); await p.waitForTimeout(300); ck('the end: the next thing to try opens the Scenarios list' + at, /Three Mile Island/.test(await p.textContent('#mpContent')), 'not in the list'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  await p.click('[data-lsn="leave"]'); await see(300).catch(() => {});
  ck('leaving: the Scanner is back, nothing is outlined or dim' + at, await p.evaluate(() => !document.querySelector('#scannerPanel.lesson, .lsn-layer, .lsn-pane, .bd-dimming') && document.getElementById('scanner').offsetWidth > 0), 'something stayed');
  await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]');
  ck('the menu ticks the finished lesson' + at, /✓ Lesson 1/.test(await p.textContent('#mpContent')), 'no tick');
  if (!keys) {
    await p.click('[data-mlesson]'); await p.click('[data-mconfirm-go]'); await p.waitForSelector('.lsn-hit');
    await p.evaluate(() => RD.__dev.switchEngine('pwr2', 'hot_full_power')); await p.waitForTimeout(400);
    ck('a new plant ends the lesson' + at, await p.evaluate(() => !RD.LessonView.active() && !document.querySelector('.lsn-layer')), 'still running');
  }
  ck('no page error' + at, !errs.length, errs.join(' | '));
  await p.close();
}
/* leaving mid-wait, a refused control, a walkthrough from the Manual, a closed tab, and the public site */
async function off(b) {
  const errs = [], open = async (q, init) => {
    const c = await b.newContext({ viewport: { width: 1366, height: 768 } }); if (init) await c.addInitScript(init);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(SHELL + (q || '')); await p.waitForTimeout(1200); return p;
  };
  const begin = async p => { if (!await p.isVisible('[data-mmode="lessons"]')) await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]'); await p.click('[data-mlesson]'); await p.waitForTimeout(200); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForSelector('.lsn-hit'); };
  const speed = p => p.evaluate(() => RD.__dev.service().timeAcceleration), go = async p => { await p.waitForTimeout(600); await p.click('#lessonKey'); };
  const until = (p, re) => p.waitForFunction(r => new RegExp(r).test(document.getElementById('lessonLine').textContent), re, { timeout: 20000 }).then(() => true, () => false);
  let p = await open(); await begin(p);
  await p.click('[data-item="imrqr8ecji6"]'); await p.waitForTimeout(400); await p.click('[data-item="imrqr8ecji6"]');
  await until(p, 'alarms are expected'); ck('SCRAM on step 1: the line says Rewind brings the loops back', /Rewind brings back the loops/.test(await p.textContent('#lessonLine')), await p.textContent('#lessonLine'));
  /* a control the tripped plant refuses, by the board's own button */
  const boxes = () => p.evaluate(() => ['.pwr-board-stage', '#scannerPanel', '.bottom-row', '#instructorCard'].map(s => { const e = document.querySelector(s); if (!e) return s; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(' '));
  const b0 = await boxes(), wd = await p.evaluate(() => { const card = document.querySelector('[data-item="imrqr8ecji6"]').getBoundingClientRect(); const e = [...document.querySelectorAll('.pwr-board-stage [data-item]')].filter(x => /^WITHDRAW$/i.test(x.textContent.trim())).sort((a, c) => a.getBoundingClientRect().x - c.getBoundingClientRect().x)[0]; const r = e && e.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.move(...wd); await p.mouse.down(); await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(500);
  const ref = await p.evaluate(() => { const l = document.getElementById('lessonLine'), w = document.querySelector('.lsn-why'), g = document.createRange(); g.selectNodeContents(l); const r = w && w.getBoundingClientRect(), v = r && document.elementFromPoint(r.x + r.width / 2, r.bottom - 6);
    return { line: l.textContent, fits: g.getBoundingClientRect().width <= l.clientWidth + .5, why: w ? w.textContent : '', seen: !!v && !!v.closest('.lsn-why') }; });
  ck('a refused control: a short line that fits, and the whole reason with its fix in view on the Instructor tab', ref.fits && /reason is on the Instructor tab/.test(ref.line) && /PRESS TO RESET/.test(ref.why) && ref.seen, JSON.stringify(ref));
  ck('...and nothing on the page moved', await boxes() === b0, b0 + ' -> ' + await boxes());
  await p.evaluate(() => { const e = [...document.querySelectorAll('.pwr-board-stage [data-item]')].filter(x => /^LATCH$/i.test(x.textContent.trim()))[0]; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }).then(q => p.mouse.click(...q));
  await p.waitForTimeout(500);
  /* on to the 5x wait, then leave */
  for (let i = 0; i < 6 && !/clock runs at 5/.test(await p.textContent('#lessonLine')); i++) { if (await p.$('[data-lsn-hit="dump"]')) await p.click('[data-lsn-hit="dump"]'); await go(p); await p.waitForTimeout(200); }
  await p.waitForFunction(() => RD.__dev.service().timeAcceleration === 5, null, { timeout: 8000 }).catch(() => {});
  const up = await speed(p); await p.click('[data-lsn="leave"]'); await p.waitForTimeout(600);
  ck('leaving in a 5x wait puts the clock back to 1x', up === 5 && await speed(p) === 1, up + 'x then ' + await speed(p) + 'x');
  /* the same plant: the lesson can go on; the player's own speed is put back too */
  await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]');
  const offer = await p.textContent('#mpContent'); if (await p.$('[data-mlesson-go]')) await p.click('[data-mlesson-go]'); await p.waitForTimeout(500);
  const on = await p.evaluate(() => ({ step: RD.LessonView.active() && RD.LessonView.runner().step().id, n: document.querySelectorAll('.lsn-list li').length, scrammed: !!RD.__dev.service().assembleSnapshot().rps_state.scrammed }));
  ck('opened again on the same plant: it goes on from the step the player left', /Go on from step 6/.test(offer) && on.step === 'minute' && on.n >= 2 && on.scrammed, offer.slice(0, 160) + JSON.stringify(on));
  if (!on.step) await begin(p);
  /* Continue, while a lesson runs, is the lesson, whatever is in the autosave */
  await p.click('[data-speed="10"]'); await p.click('#mainMenuBtn'); await p.waitForTimeout(200); const t0 = await p.evaluate(() => RD.__dev.service().simTime), cont = await p.textContent('#mpStart'); if (await p.isVisible('#mpStart button')) await p.click('#mpStart button'); else await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const aft = await p.evaluate(() => ({ on: RD.LessonView.active(), t: RD.__dev.service().simTime }));
  ck('Main Menu, Continue: names the lesson and goes back to it on the same plant', /Lesson 1, step \d+ of 12/.test(cont) && aft.on && aft.t >= t0 && aft.t < t0 + 30, cont + JSON.stringify(aft));
  await p.click('[data-speed="60"]'); await p.waitForTimeout(300); if (await p.evaluate(() => RD.LessonView.active())) await p.click('[data-lsn="leave"]'); await p.waitForTimeout(400);
  ck('leaving at the player\'s own 60x puts the clock back to 1x', await speed(p) === 1, await speed(p) + 'x');
  /* another plant: nothing to go on with */
  await p.evaluate(() => RD.__dev.switchEngine('pwr2', 'hot_full_power')); await p.waitForTimeout(400); await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]');
  ck('another plant: the lesson is offered from the start only', !await p.$('[data-mlesson-go]') && !!await p.$('[data-mlesson]'), 'still offers to go on'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  /* a walkthrough started from the Manual */
  await begin(p); await p.click('#manualBtn'); await p.click('#manualNav [data-msec="procedures"]'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#manualContent [data-checklist="pwr_hold_power"]').click()); await p.waitForTimeout(900);
  const wk = await p.evaluate(() => { const c = document.getElementById('cklRun'); return { lesson: RD.LessonView.active(), card: !!c && c.offsetHeight > 40, line: document.querySelector('#scannerPanel.lesson') !== null }; });
  ck('a walkthrough from the Manual ends the lesson and shows its card', !wk.lesson && !wk.line && wk.card, JSON.stringify(wk));
  await p.context().close();
  /* the tab closed on step 3 */
  p = await open(); await begin(p); await p.click('[data-lsn-hit="hot"]'); await go(p); await p.click('[data-lsn-hit="turbine"]'); await go(p); await p.waitForTimeout(300);
  const ab = await p.evaluate(() => { const got = [], f = RD.Telemetry.event; RD.Telemetry.event = function (n, o) { if (n === 'mission_abandon') got.push(o); return true; }; window.dispatchEvent(new Event('pagehide')); RD.Telemetry.event = f; return got; });
  ck('a tab closed on step 3 files step 3', ab.length === 1 && ab[0].id === 'lesson_shut_down' && ab[0].beat === 2, JSON.stringify(ab));
  await p.context().close();
  /* the public site: no Lessons, and a save made inside the old lesson still opens */
  p = await open('&opener=1'); await p.evaluate(() => RD.__dev.service().handleCommand({ action: 'start_opener', opener_id: 'opener_pwr2_hfp' })); await p.waitForTimeout(600);
  const save = await p.evaluate(() => JSON.stringify(RD.__dev.service().handleCommand({ action: 'save_state' })));
  await p.context().close();
  const pub = 'Object.defineProperty(window, "RD_CHANNEL", { value: "public", writable: false, configurable: false });';
  p = await open('', pub);
  const m = await p.evaluate(() => { const r = [...document.querySelectorAll('#mpModes [data-mmode]')]; return { cats: r.map(e => e.getAttribute('data-mmode')).join(), blank: r.some(e => !e.textContent.trim() || !e.offsetHeight), said: /lesson/i.test(document.querySelector('#missionOverlay').textContent + document.getElementById('mainMenuBtn').title) }; });
  ck('public: the menu has three rows and no word of lessons', m.cats === 'free,accidents,walkthroughs' && !m.blank && !m.said, JSON.stringify(m));
  if (arg('shot')) { await p.screenshot({ path: path.join(arg('shot'), '23_public_menu.png') }); }
  await p.keyboard.press('Escape'); await p.setInputFiles('#loadFile', { name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(save) }); await p.waitForTimeout(2000);
  const old = await p.evaluate(() => { const s = RD.__dev.service().assembleSnapshot(); return { id: s.instructor && s.instructor.scenario_id, text: document.getElementById('instrCurrent').textContent.trim().length, t: s.metadata.sim_time, power: s.instruments.power_range }; });
  ck('public: a save made inside the old lesson still opens there', old.id === 'opener_pwr2_hfp' && old.text > 20 && old.power > 90, JSON.stringify(old) + ' save ' + save.slice(0, 120));
  await p.context().close();
  p = await open('&mmode=lessons', pub); await p.waitForTimeout(300);
  ck('public: a link to the Lessons row opens the list', await p.evaluate(() => !/lesson/i.test(document.getElementById('mpContent').textContent)), 'the pane names lessons');
  await p.context().close();
  ck('no page error off the path', !errs.length, errs.join(' | '));
}
(async () => {
  const b = await chromium.launch();
  try {
    if (!ONLY || ONLY === 'off') await off(b);
    if (!ONLY || ONLY === '1366') await play(b, 1366, 768, false);
    if (!ONLY || ONLY === '1600') await play(b, 1600, 1000, true);
  } catch (e) { ck('ran to the end', false, e.message.split('\n')[0]); }
  await b.close();
  console.log((n - bad) + '/' + n);
  if (INJ) { console.log(bad ? 'CAUGHT ' + INJ : 'MISSED ' + INJ); process.exit(bad ? 0 : 1); }
  process.exit(bad ? 1 : 0);
})();
