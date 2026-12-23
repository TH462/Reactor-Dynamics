/* verify_lesson_ui.js: Lesson 1 in the browser: what is drawn, what a click and a key do, and that nothing moves.
 * 1366x768 is played with the mouse (and every wrong turn), 1600x1000 with the keyboard alone. The words and the plant's
 * numbers are run_lesson.js's; here the board's own drawn numbers are read against the line.
 *
 *   node test/verify_lesson_ui.js [--only=1366|1600]
 *   node test/verify_lesson_ui.js --inject=<name>       breaks one thing; exits 0 only when the gate CAUGHT it */
'use strict';
const path = require('path'), { chromium } = require('playwright-core');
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
  old: null
};
if (INJ && !(INJ in INJECT)) { console.error('unknown injection ' + INJ); process.exit(2); }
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
  const board = q('.pwr-board-stage').getBoundingClientRect();
  return { line: line.textContent, fits: rg.getBoundingClientRect().width <= line.clientWidth + .5, key: key.hidden ? '' : key.textContent, hits, cross,
    out: hits.length && [...document.querySelectorAll('.lsn-hit')].some(h => { const r = h.getBoundingClientRect(); return r.left < board.left || r.right > board.right || r.top < board.top || r.bottom > board.bottom; }),
    boxes: ['.pwr-board-stage', '#scannerPanel', '.bottom-row', '.strip-chart', '.alarm-panel', '#speed', '#tabbar', '.sim-controls', '#instructorCard'].map(s => s + ' ' + (q(s) ? R(q(s)) : '-')).join('\n'),
    op: { reactor: op('reactorVessel'), turbine: op('turbineGenerator'), pzr: op('pressurizer'), tower: op('coolingTower'), top: Math.min(...['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'].map(op)) },
    thot: parseInt(text('imrr4fnxhlc')), tcold: parseInt(text('imrr4g29a7c')), mwe: parseInt(text('imrppeh5hkb')), dump: parseInt(text('imsgunuyvon')),
    power: parseFloat((/([\d.]+)%\D*$/.exec(text('imrzl4b7g9m')) || [])[1]), tavg: parseInt(text('ims2immk7ks').replace(/\D*/, '')),
    focus: document.activeElement ? document.activeElement.getAttribute('data-lsn-hit') || document.activeElement.id : '', step: RD.LessonView.active() ? RD.LessonView.runner().step().id : null,
    list: [...document.querySelectorAll('.lsn-list li:not(.lsn-now)')].map(e => e.textContent), dimming: !!q('.pwr-board-stage.bd-dimming') };
};

async function play(b, W, H, keys) {
  const at = ' at ' + W + 'x' + H, p = await b.newPage({ viewport: { width: W, height: H } }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1' + (INJ === 'old' ? '&opener=1' : ''));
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
  let s = await p.evaluate(look); const home = s.boxes, moved = [], over = [], dead = [], cross = [];
  ck('the line stands exactly where the Scanner stood' + at, ['.pwr-board-stage', '#scannerPanel', '.bottom-row'].every(k => boxOf(s, k) === boxOf(before, k)), before.boxes + '\n->\n' + s.boxes);
  const see = async (ms) => { await p.waitForTimeout(ms == null ? 200 : ms); s = await p.evaluate(look);
    if (s.boxes !== home) moved.push(s.step + ': ' + s.boxes.split('\n').filter((x, i) => x !== home.split('\n')[i]).join(' ')); if (!s.fits) over.push(s.line); if (s.out) over.push('a part outside the board on ' + s.step);
    s.hits.filter(h => !h.top || !h.label || /[{}]/.test(h.label)).forEach(h => dead.push(s.step + '/' + h.id)); cross.push(...s.cross.map(c => s.step + ': ' + c)); return s; };
  /* mouse: click it. keyboard: Tab to it (never more than its neighbours away), then Enter */
  let far = [];
  const press = async (sel, label) => {
    if (!keys) { await p.click(sel, { timeout: 4000 }).catch(() => dead.push(label)); return; }
    let k = 0; for (; k < 18; k++) { if (await p.evaluate(q => document.activeElement === document.querySelector(q), sel)) break; await p.keyboard.press(k < 6 ? 'Tab' : 'Shift+Tab'); }
    if (k === 18) { far.push(label + ' (focus on ' + (await p.evaluate(look)).focus + ')'); await p.focus(sel); }
    await p.keyboard.press('Enter');
  };
  const hit = id => press('[data-lsn-hit="' + id + '"]', id), go = () => press('#lessonKey', 'Go on');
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
  await hit('cold'); await see();
  ck('the wrong pipe is told its own temperature' + at, Math.abs(num(/reads (\d+) °F/) - s.tcold) <= 1, s.line + ' / board ' + s.tcold);
  await hit('hot'); await see();
  ck('the right pipe: the line has the board\'s two numbers' + at, Math.abs(num(/leaves at (\d+)/) - s.thot) <= 1 && Math.abs(num(/back at (\d+)/) - s.tcold) <= 1, s.line + ' / board ' + s.thot + ' ' + s.tcold);
  ck('...the outlines are gone and the key says Go on' + at, !s.hits.length && s.key === 'Go on', s.hits.length + ' ' + s.key);
  await go(); await see();
  /* steps 2 and 3 */
  await hit('condenser'); await see(); ck('step 2, wrong part: told why' + at, /second/.test(s.line), s.line);
  await hit('turbine'); await see();
  ck('step 2: OUTPUT in the line is the board\'s' + at, Math.abs(num(/OUTPUT reads (\d+)/) - s.mwe) <= 1, s.line + ' / board ' + s.mwe);
  await go(); await see();
  if (keys) await go(); else await hit('tower');       // the keyboard route presses Show me here
  await see();
  ck('step 3: ' + (keys ? 'Show me answers it' : 'the tower answers it') + at, /In the tower/.test(s.line), s.line);
  ck('...and the whole board is lit' + at, !s.dimming, 'still dim');
  await go(); await see();
  /* step 4 */
  const SCRAM = '[data-item="imrqr8ecji6"]';
  if (!keys) {
    await p.click(SCRAM); ck('step 4: one press of SCRAM is explained when it runs out' + at, await until('^The button went back', 8000), (await p.evaluate(look)).line);
    await p.click(SCRAM); await p.waitForTimeout(400); await p.click(SCRAM);
  } else await go();                                    // Show me presses SCRAM
  await p.waitForSelector('[data-lsn-hit="control"]', { timeout: 15000 }).catch(() => {}); await see();
  ck('step 5 comes up when the rods are in' + at, s.step === 'rods' && s.hits.length === 6, s.step + ' ' + s.hits.length);
  await hit('sur'); await see(); ck('step 5: another reading is told what to look for' + at, /POSITION/.test(s.line), s.line);
  await hit('control'); await see(); await go(); await see();
  /* step 6 */
  await hit('adv'); await see(); ck('step 6: a shut valve is told it is shut' + at, /0 %, so it is shut/.test(s.line), s.line);
  await hit('dump'); await see();
  ck('step 6: the steam dump\'s number is the board\'s' + at, Math.abs(num(/reads (\d+) % open/) - s.dump) <= 6, s.line + ' / board ' + s.dump);
  await go(); await see(3200);
  ck('step 7: the lesson has put the clock at 5x' + at, await p.evaluate(() => RD.__dev.service().timeAcceleration) === 5, 'not 5x');
  await until('REACTOR POWER reads', 60000); await see();
  ck('step 7: REACTOR POWER in the line is the board\'s' + at, Math.abs(num(/reads ([\d.]+) %/) - s.power) <= .1, s.line + ' / board ' + s.power);
  await go(); await see(400); await hit('governor'); await see(); ck('step 8: the wrong reading is told the right one\'s name' + at, /name is OUTPUT/.test(s.line), s.line);
  await hit('output'); await see(); ck('step 8: OUTPUT reads 0 MW on both' + at, num(/reads (\d+) MW/) === s.mwe && s.mwe === 0, s.line + ' / board ' + s.mwe);
  ck('step 8 ends by the plant\'s clock' + at, await until('has held for 3 minutes', 90000), (await p.evaluate(look)).line); await see();
  ck('...with the board\'s temperature, back at 1x' + at, Math.abs(num(/reads (\d+) °F/) - s.tavg) <= 1 && await p.evaluate(() => RD.__dev.service().timeAcceleration) === 1, s.line + ' / board ' + s.tavg);
  await go(); await see(); await hit('rcp'); await see(); ck('step 9: the pump gets partial credit' + at, /does add a little heat/.test(s.line), s.line);
  await hit('reactor'); await see(); await go(); await see(); await go(); await see(); await go(); await see();
  ck('the end: the last line, the whole list' + at, s.step === 'end' && s.list.length === 11, s.step + ' ' + s.list.length);
  ck('the end: both buttons are in view' + at, await p.evaluate(() => [...document.querySelectorAll('.lsn-end button')].filter(e => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e; }).length) === 2, 'covered or scrolled away');
  ck('nothing on the page moved during the lesson' + at, !moved.length, moved.slice(0, 3).join('\n'));
  ck('every line fits its row' + at, !over.length, over.join(' | '));
  ck('every part can be clicked and has a name' + at, !dead.length, dead.join());
  ck('no outline crosses a number or a name' + at, !cross.length, [...new Set(cross)].join(' | '));
  if (keys) ck('Tab reaches every part and the key, and Enter presses it' + at, !far.length, far.join(' | '));
  await p.click('[data-lsn="leave"]'); await see(300);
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
(async () => {
  const b = await chromium.launch();
  try {
    if (ONLY !== '1600') await play(b, 1366, 768, false);
    if (ONLY !== '1366') await play(b, 1600, 1000, true);
  } catch (e) { ck('ran to the end', false, e.message.split('\n')[0]); }
  await b.close();
  console.log((n - bad) + '/' + n);
  if (INJ) { console.log(bad ? 'CAUGHT ' + INJ : 'MISSED ' + INJ); process.exit(bad ? 0 : 1); }
  process.exit(bad ? 1 : 0);
})();
