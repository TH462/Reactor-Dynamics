/* CLASSIC BOARD (?board=classic), 2026-12-26: Lesson 1 was drawn for that board and its door (?lesson1=1) is offered nowhere; the new board's lessons are verify_experiment_ui.js.
 * verify_lesson_ui.js: Lesson 1 in the browser: what is drawn, what a click and a key do, and that nothing moves.
 * 1366x768 is played with the mouse (and every wrong turn), 1600x1000 with the keyboard alone. The words and the plant's
 * numbers are run_lesson.js's; here the board's own drawn numbers are read against the line.
 *
 *   node test/verify_lesson_ui.js [--only=1366|1600|off|gaps|more|lines|wide|beginner|critic] [--shot=<folder>]
 *   node test/verify_lesson_ui.js --inject=<name>       breaks one thing; exits 0 only when the gate CAUGHT it
 *   RD_WIDE_FONT=1 node test/verify_lesson_ui.js          every page in a font as wide as GitHub's (test/wide_font.js) */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), { chromium } = require('playwright-core'), WIDE = require('./wide_font.js');
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const INJ = arg('inject'), ONLY = arg('only');
const css = t => p => p.addStyleTag({ content: t }), js = f => p => p.evaluate(f);
const INJECT = {
  shift: css('.scanline.lesson { height: 34px !important; }'),
  clip: css('.scanline.lesson > .lsn-line { font-size: 17px !important; }'),
  dim: js(() => { RD.LessonView.scope = () => null; }),
  dead: css('.lsn-hit { pointer-events: none !important; }'),
  cross: js(() => { const f = RD.LessonView.frameOf; RD.LessonView.frameOf = ids => { const r = f(ids); if (r && ids.includes('imrr4g29a7c')) r[1] += 9; return r; }; }),
  tab: js(() => { new MutationObserver(() => document.querySelectorAll('.lsn-hit').forEach(b => { if (b.tabIndex !== -1) b.tabIndex = -1; })).observe(document.body, { childList: true, subtree: true }); }),
  focus: js(() => { const f = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (o) { if (!(o && o.preventScroll)) f.call(this, o); }; }),
  paused: js(() => { RD.LESSONS.lesson_shut_down.aside.paused = 'x'; }),
  silent: js(() => { RD.LessonRunner.prototype.elsewhere = () => false; }),
  leave: js(() => { const s = RD.LessonView.stop; RD.LessonView.stop = function () { s(); document.getElementById('scannerPanel').classList.add('lesson'); }; }),
  number: js(() => { const r = RD.LESSONS.lesson_shut_down.steps[0]; r.yes = 'It leaves at 590 °F and comes back at 550 °F.'; }),
  names: css('.lsn-name { display: none; }'),
  cover: js(() => { RD.LESSONS.lesson_shut_down.steps[1].names[2].at = [1235, 360]; }),
  hover: js(() => { RD.LessonView.hover = () => {}; }),
  boxoff: js(() => { const f = RD.LessonView.frameOf; RD.LessonView.frameOf = ids => ids.join() === 'reactorVessel' ? [533, 456, 162, 273] : f(ids); }),
  oldscram: js(() => { const f = RD.LessonView.frameOf; RD.LessonView.frameOf = ids => ids.join() === 'imrqr8ecji6' ? [333, 230, 120, 44] : f(ids); }),   // where it stood until 2026-12-23
  loose: js(() => { const f = RD.LessonView.frameOf; RD.LessonView.frameOf = ids => { const r = f(ids); return ids.join() === 'ims2immk7ks' ? [r[0], r[1], r[2] + 60, r[3]] : r; }; }),
  boxonly: js(() => { RD.PwrBoard.pipeIdAt = () => null; }),
  coldmiss: js(() => { delete RD.LESSONS.lesson_shut_down.near; }),
  jargon: js(() => { RD.LessonView.hover = i => { const e = document.querySelector('.lsn-under'); if (e && i) { e._lsn = null; e.textContent = i.title + ' ' + i.brief; } }; }),
  pale: css('.lsn-out { display: none !important; }'),
  bright: js(() => { const f = RD.LessonView.scope; RD.LessonView.scope = () => /^(minute|hold)$/.test(RD.LessonView.runner().step().id) ? null : f(); }),
  farkey: css('.lsn-act { order: 9; }'),
  phonekey: css('.scanline.lesson > .lsn-key:not([hidden]) { height: 20px !important; }'),
  onerow: css('.scanline.lesson.lsn-tall { height: 26px !important; }'),
  quietpump: js(() => { RD.LESSONS.lesson_shut_down.pumpOff = ''; }),
  panemoves: css('.lsn-now, .lsn-more { height: auto !important; }'),
  oldadv: js(() => { const f = RD.LessonView.frameOf; RD.LessonView.frameOf = ids => ids[0] === 'imsgu6qi776' ? [1102, 268, 77, 62] : f(ids); }),
  cutcap: js(() => { const f = RD.LessonView.frameOf; RD.LessonView.frameOf = ids => ids.includes('imsgunuyvon') ? [1163, 252, 80, 56] : f(ids); }),
  underlow: css('.lsn-under { height: 30px !important; }'),
  squeeze: css('.scanline.lesson { flex-wrap: nowrap !important; } .scanline.lesson > .lsn-choices { flex: 0 0 auto !important; }'),
  melts: js(() => { const f = RD.LessonRunner.prototype.feed; RD.LessonRunner.prototype.feed = function (s, w, e) { f.call(this, s, w, e); if (this.phase === 'yes' && this.step().id === 'valve' && w - this.lineAt > 3000) this.say(this.step().ask); }; }),
  gear: css('.scanline.lesson + .bottom-row #graphWindow [data-win] { min-width: 4.4em !important; }'),
  buttons: css('.scanline.lesson + .bottom-row #graphWindow [data-win] { min-width: 0 !important; }'),
  shutquiet: js(() => { const S = RD.LESSONS.lesson_shut_down.steps.find(s => s.id === 'nocool'), o = S.outline; S.outline = r => o(r).slice(0, 2); }),
  boardwords: js(() => { RD.LESSONS.lesson_shut_down.plain = {}; }),
  old: null
};
/* the ones a page script cannot reach: one line of the source changed, in a tree of links */
const APP = 'ui/app.js', VIEW = 'ui/lesson_view.js', PATCH = {
  double: [VIEW, 'if (e.detail > 1 || now - keyAt < GUARD_MS) return;', ''],
  twotasks: [VIEW, "put('.lsn-now', esc(v.line));", "put('.lsn-now', v.phase === 'yes' ? 'Press Go on.' : esc(v.line));"],
  autosave: [APP, "if (lessonOn()) h = '<div class", "if (false) h = '<div class"],
  leave60: [APP, "if (service.timeAcceleration > 1) cmd({ action: 'set_speed', value: 1 });   // whoever", "// whoever"],
  forgets: [APP, 'lessonStop(step); lessonKept = keep;', 'lessonStop(step);'],
  lapse: ['ui/lesson_runner.js', "if (st.id === 'scram' && this.phase === 'ask') {", "if (st.id === 'scram') {", "this.armed = false; this.unarmedAt = 0; this.phase = 'falling';", "this.phase = 'falling';"],
  hides: [APP, 'function lessonDrop() { lessonStop(); lessonKept = null; lessonMark(null); }', 'function lessonDrop() { lessonStop(); }'],
  uncounted: [APP, 'if (runner) TEL.lessonResume(id);', ''],
  reload: [APP, "if (lost) h = ", "if (false) h = "],
  keeps: [APP, "    lessonKept = null;\n    lessonStop();   /* another", "    lessonStop();   /* another"],
  free5: [APP, '    lessonStop();   /* another plant', "    var sp0 = service.timeAcceleration; lessonStop(); service.handleCommand({ action: 'set_speed', value: sp0 });   /* another plant"],
  alarmwide: [APP, 'alarmCols = 1; alarmShrink = null; layoutAlarms();   // the lesson', '// the lesson'],
  rebuilt: [VIEW, "if (drawn.shape !== shape || !cur.querySelector('.lsn-pane')) {", 'if (true) {'],
  quick: [VIEW, 'keyAt = -1e9; return; }', 'return; }'],
  held: [VIEW, "if (e.repeat && e.key === 'Enter' && ours(e.target)) e.preventDefault();", ''],
  unseen: [APP, "lessonDrop();   // from the Manual", '// from the Manual'],
  cutoff: ['ui/lesson_runner.js', "this.setAside('refused', k && K[k] || this.def.aside.refused);", "this.setAside('refused', why);"],
  tapped: ['ui/lesson_runner.js', 'late && (c.direction || c.steps) < 0 &&', 'late && c.direction < 0 &&'],
  toast: [APP, "if (!lessonOn()) showToast('⛔ ' + r.message", "showToast('⛔ ' + r.message"],
  narrow: [APP, 'var least = lessonOn() && !stacked ? cap : 1;', 'var least = 1;'],
  beat0: [APP, 'RD.LessonView && RD.LessonView.id() === mission.id ? RD.LessonView.stepIndex() : 0;', '0;'],
  public: ['site/flags.js', "label: 'Lessons',\n      stage: 'off',", "label: 'Lessons',\n      stage: 'public',"]
};
const ROOT = path.join(__dirname, '..');
function root() {
  const pt = PATCH[INJ]; if (!pt) return ROOT;
  const src = fs.readFileSync(path.join(ROOT, pt[0]), 'utf8');
  if (pt.some((x, i) => i % 2 && src.split(x).length !== 2)) { console.error('injection ' + INJ + ': its line is not in the source exactly once'); process.exit(2); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_lesson_')), parts = pt[0].split('/'); let from = ROOT, to = dir;
  parts.forEach((x, i) => {
    fs.readdirSync(from).forEach(n => { if (n !== x) fs.symlinkSync(path.join(from, n), path.join(to, n)); });
    from = path.join(from, x); to = path.join(to, x); if (i < parts.length - 1) fs.mkdirSync(to);
  });
  let out = src; for (let i = 1; i < pt.length; i += 2) out = out.replace(pt[i], pt[i + 1]);
  fs.writeFileSync(to, out);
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
    boxes: ['.pwr-board-stage', '#scannerPanel', '.bottom-row', '.strip-chart', '.alarm-panel', '#chartRewindBtn', '#graphWindow', '[data-act="export-csv"]', '#speed', '#tabbar', '.sim-controls', '#instructorCard'].map(s => s + ' ' + (q(s) ? R(q(s)) : '-')).join('\n'),
    op: { reactor: op('reactorVessel'), turbine: op('turbineGenerator'), pzr: op('pressurizer'), tower: op('coolingTower'), top: Math.min(...['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'].map(op)) },
    thot: parseInt(text('imrr4fnxhlc')), tcold: parseInt(text('imrr4g29a7c')), mwe: parseInt(text('imrppeh5hkb')), dump: parseInt(text('imsgunuyvon')),
    power: parseFloat((/([\d.]+)%\D*$/.exec(text('imrzl4b7g9m')) || [])[1]), tavg: parseInt(text('ims2immk7ks').replace(/\D*/, '')),
    focus: document.activeElement ? document.activeElement.getAttribute('data-lsn-hit') || document.activeElement.id : '', step: RD.LessonView.active() ? RD.LessonView.runner().step().id : null,
    names: nm.map(x => x[0]), over, now: pn ? pn.querySelector('.lsn-now').textContent : '', pane: pn ? ['.lsn-now', '.lsn-act', '.lsn-more', '.lsn-under', '.lsn-list', '.lsn-foot'].map(k => { const e = pn.querySelector(k); if (!e) return k + ' -'; const b = e.getBoundingClientRect(); return k + ' ' + Math.round(b.top) + ' ' + Math.round(b.bottom); }).join() : '', under: pn ? pn.querySelector('.lsn-under').textContent : '',
      clipped: pn ? ['.lsn-now', '.lsn-more'].filter(k => { const e = pn.querySelector(k); return e.scrollHeight > e.clientHeight + 1; }).join() : '',
    list: [...document.querySelectorAll('.lsn-list li')].map(e => e.textContent), dimming: !!q('.pwr-board-stage.bd-dimming') };
};

  /* Lessons are OFF in every build (owner, 2026-12-25); SHELL opens the old lesson by its own door and switches them on for this page load, BARE is the page as shipped */
const BARE = 'file://' + path.join(root(), 'ui', 'shell.html') + '?engine=pwr2&dev=1&board=classic', SHELL = BARE + '&lesson1=1&flags=+openers';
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
  const gear = await p.evaluate(() => { const g = document.getElementById('chartOptsBtn').getBoundingClientRect(), c = document.querySelector('.strip-chart').getBoundingClientRect(); return Math.round(c.right - g.right); });
  ck('the chart\'s gear button stands inside the chart' + at, gear >= 0, gear + ' px');
  let s = await p.evaluate(look); const home = s.boxes, moved = [], over = [], dead = [], cross = [], named = [], two = [], pane0 = s.pane, unnamed = [], cut = [];
  /* the page picks one row or two by its font (fitBar), and GitHub's own font needs two at 1366: the Mac's must give one, the wide font two */
  const tall = await p.evaluate(() => document.getElementById('scannerPanel').classList.contains('lsn-tall')), forced = !!process.env.RD_WIDE_FONT, mac = process.platform === 'darwin' && !forced;
  if (forced) ck('the page is drawn in a wide font' + at, await WIDE.width(p) > 460, await WIDE.width(p));
  if (forced && W === 1366 ? !tall : tall && mac) ck('the bar has ' + (forced ? 'two rows' : 'one row') + at, false, 'lsn-tall ' + tall);
  else if (tall) ck('two rows: the board is where it was and the bar starts where the Scanner did' + at, boxOf(s, '.pwr-board-stage') === boxOf(before, '.pwr-board-stage') && boxOf(s, '#scannerPanel').split(',').slice(0, 3).join() === boxOf(before, '#scannerPanel').split(',').slice(0, 3).join() && /,42$/.test(boxOf(s, '#scannerPanel')), before.boxes + '\n->\n' + s.boxes);
  else ck('the line stands exactly where the Scanner stood' + at, ['.pwr-board-stage', '#scannerPanel', '.bottom-row'].every(k => boxOf(s, k) === boxOf(before, k)), before.boxes + '\n->\n' + s.boxes);
  const see = async (ms) => { await p.waitForTimeout(ms == null ? 200 : ms); s = await p.evaluate(look);
    if (s.boxes !== home) moved.push(s.step + ': ' + s.boxes.split('\n').filter((x, i) => x !== home.split('\n')[i]).join(' ')); if (!s.fits) over.push(s.line); if (s.out) over.push('a part outside the board on ' + s.step);
    s.hits.filter(h => !h.top || !h.label || /[{}]/.test(h.label)).forEach(h => dead.push(s.step + '/' + h.id)); cross.push(...s.cross.map(c => s.step + ': ' + c));
    if (s.step !== 'end' && s.pane !== pane0) moved.push(s.step + ' pane: ' + s.pane + ' was ' + pane0); named.push(...s.over.map(c => s.step + ': ' + c)); if (s.now !== s.line) two.push(s.step + ': ' + s.line + ' / ' + s.now); if (s.clipped) cut.push(s.step + ' ' + s.clipped);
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

  const long = await p.evaluate(() => { const V = RD.LessonView, L = V.runner(), e = document.querySelector('.lsn-under'), B = RD.PwrBoard, cut = [], at = L.n; let n = 0, longest = 0;
    const ran = L.r.rcp; [true, false].forEach(rcp => { L.r.rcp = rcp;                 // and once more with the pump off, whose warning stands in the same box
      L.def.steps.forEach((st, k) => { L.n = k; document.querySelectorAll('.pwr-board-stage [data-item]').forEach(x => { const id = x.getAttribute('data-item'), i = B.inspect(id); if (!i) return; n++;
        V.hover({ key: 'item:' + id, title: i.title, brief: i.brief, inherited: i.inherited, liveItem: id }); longest = Math.max(longest, e.textContent.length); if (e.scrollHeight > e.clientHeight + 1) cut.push(i.title + ' ' + e.scrollHeight + '/' + e.clientHeight); }); }); });
    L.r.rcp = ran;
    L.n = at; return { n, cut, longest, list: document.querySelector('.lsn-list').clientHeight }; });
  ck('the hover box holds the longest text of every step, and the list keeps room under it' + at, long.n > 3000 && long.longest > 60 && !long.cut.length && long.list >= 80, long.n + ' texts, longest ' + long.longest + ', list ' + long.list + '; ' + long.cut.slice(0, 4).join(' | '));
  /* the answer to a step still stands 5 s later */
  const fell = [], stands = async (id) => { if (keys) return; const w = t => t.replace(/[\d.]+/g, '#'), a = await p.evaluate(look); await p.waitForTimeout(5000); const b2 = await p.evaluate(look); stood.push(id); if (w(a.line) !== w(b2.line) || a.key !== b2.key) fell.push(id + ': ' + a.line + ' -> ' + b2.line); }, stood = [];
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
  ck('step 2: OUTPUT in the line is the board\'s' + at, Math.abs(num(/Output reads (\d+)/) - s.mwe) <= 1, s.line + ' / board ' + s.mwe);
  await stands('steam'); await go(); await see();
  if (keys) await go(); else await hit('tower');       // the keyboard route presses Show me here
  await see();
  ck('step 3: ' + (keys ? 'Show me answers it' : 'the tower answers it') + at, (keys ? /^It is the outlined tower/ : /In the tower/).test(s.line), s.line);
  ck('...and the whole board is lit' + at, !s.dimming, 'still dim');
  await stands('tower');
  const live = () => p.evaluate(() => { const L = RD.LessonView.runner(), s = RD.__dev.service().assembleSnapshot(); return { step: L.step().id, scrammed: !!s.rps_state.scrammed, armed: L.armed, list: L.list.length }; });
  /* two presses of the key where the second would land on "Show me", which presses SCRAM */
  const twice = async () => {
    await p.waitForTimeout(550);
    /* the third click is sent by the page itself, 120 ms after the double click: from here it came more than the half second later on GitHub's machine
     * (CI run 51475434116), which is a new press. Later than 450 ms after the first press it is not sent, and that is said. */
    if (!keys) {
      await p.evaluate(() => { const k = document.getElementById('lessonKey'); let t = null; window.__third = 'not sent';
        k.addEventListener('click', () => { if (t == null) t = performance.now(); }, true);
        k.addEventListener('dblclick', () => setTimeout(() => { const d = performance.now() - t; if (d < 450) k.click(); window.__third = (d < 450 ? 'sent at ' : 'too late, ') + Math.round(d) + ' ms'; }, 120), { once: true }); });
      await p.dblclick('#lessonKey'); await p.waitForTimeout(400); console.log('    third click: ' + await p.evaluate(() => window.__third)); return;
    }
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
  await stands('scram'); await go(); await see();
  /* step 5 */
  await hit('adv'); await see(); ck('step 5: a shut valve is told it is shut' + at, /0 %, so it is shut/.test(s.line), s.line);
  await hit('dump'); await see();
  ck('step 5: the steam dump\'s number is the board\'s' + at, Math.abs(num(/read (\d+) % when/) - s.dump) <= 6, s.line + ' / board ' + s.dump);
  await stands('valve'); await go(); await see(3200);
  ck('step 6: the lesson has put the clock at 5x' + at, await p.waitForFunction(() => RD.__dev.service().timeAcceleration === 5, null, { timeout: 10000 }).then(() => true, () => false), 'not 5x in 10 s');   // waited for, not read once: the Pressurizer Pressure Low alarm drops the clock to 1x for 1.3 to 1.6 s about here and the lesson puts it back (run 51411794730 read inside that gap)
  ck('step 6: the line counts plant time down, and the button under the pointer is not replaced' + at, await p.evaluate(async () => { const b = document.querySelector('[data-lsn="leave"]'), l = document.getElementById('lessonLine').textContent; await new Promise(r => setTimeout(r, 700)); const m = document.getElementById('lessonLine').textContent; return b === document.querySelector('[data-lsn="leave"]') && l !== m && /plant time left/.test(m); }), 'no countdown, or a new button');
  await until('Reactor power read ', 60000); await see();
  ck('step 6: Reactor power in the line is the board\'s' + at, Math.abs(num(/read ([\d.]+) %/) - s.power) <= .1, s.line + ' / board ' + s.power);
  await stands('minute');
  if (!keys) { await p.waitForTimeout(550); await p.dblclick('#lessonKey'); await p.waitForTimeout(120); } else await go();
  await see(600);
  ck('step 7: three choices on the line, and none pressed for the player' + at, s.step === 'expect' && await p.evaluate(() => document.querySelectorAll('#lessonChoices button').length) === 3, s.step);
  if (keys) ck('step 7: the focus is on the first choice' + at, await p.evaluate(() => document.activeElement.getAttribute('data-lsn-choice')) === 'warmer', s.focus);
  await press('[data-lsn-choice="cooler"]', 'Cooler'); await see();
  ck('step 8 ends by the plant\'s clock and answers what the player expected' + at, await until('^You expected cooler\\. .* about the same', 90000), (await p.evaluate(look)).line); await see();
  ck('...with the board\'s temperature, back at 1x' + at, Math.abs(num(/is (\d+) °F now/) - s.tavg) <= 1 && await p.evaluate(() => RD.__dev.service().timeAcceleration) === 1, s.line + ' / board ' + s.tavg);
  await stands('hold'); await go(); await see();
  /* the outlines against the drawn metal */
  const off = await p.evaluate(() => { const st = document.querySelector('.pwr-board-stage').getBoundingClientRect(), k = st.width / 2400;
    const art = { reactor: ['reactorVessel', 0], sg: ['steamGenerator', 1], rcp: ['imrobpq4a70', 0] }, out = [];
    for (const id in art) { const svg = document.querySelector('[data-item="' + art[id][0] + '"] svg'), h = document.querySelector('[data-lsn-hit="' + id + '"]').getBoundingClientRect(); let a = svg.children[art[id][1]].getBoundingClientRect(), L = 1e9, R = 0;
      [...svg.children].forEach(c => { const b = c.getBoundingClientRect(); if (b.width > a.width * .5) { L = Math.min(L, b.left); R = Math.max(R, b.right); } });
      const l = (L - h.left) / k, r = (h.right - R) / k; if (l < -1 || r < -1 || Math.abs(l - r) > 12) out.push(id + ' left ' + l.toFixed(0) + ' right ' + r.toFixed(0)); }
    return out; });
  ck('step 9: each outline stands about its part' + at, !off.length, off.join());
  await hit('rcp'); await see(); ck('step 9: the pump gets partial credit' + at, /does add a little heat/.test(s.line), s.line);
  await hit('reactor'); await see(); await stands('source');
  if (!keys) ck('each answer still stands 5 s later' + at, stood.length === 7 && !fell.length, stood.join() + ' :: ' + fell.join(' | '));
  await go(); await see(); await go(); await see(600);
  ck('step 11 asks what the player expects, and says that it is not happening' + at, s.step === 'nocool' && await p.evaluate(() => document.querySelectorAll('.lsn-act [data-lsn-choice]').length === 3 && /^This is not happening now/.test(document.querySelector('.lsn-more').textContent)), s.step);
  await press((keys ? '#lessonChoices ' : '.lsn-act ') + '[data-lsn-choice="days"]', 'Days'); await see();
  ck('step 11: the answer names the hours and says again that it is not happening' + at, /about 5 hours\. That is not happening now/.test(s.line), s.line);
  await twice(); await see(700);
  now = await p.evaluate(() => ({ t: RD.__dev.service().simTime }));
  ck((keys ? 'Enter held down' : 'a double click') + ' at step 11 stops at the end and keeps the plant and the list' + at, s.step === 'end' && s.key === '' && now.t > 150, s.step + ' ' + s.key + ' T+' + now.t);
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
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto((init ? BARE : SHELL) + (q || '')); await p.waitForTimeout(1200); return p;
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
  ck('WITHDRAW after the shutdown: the line itself says why, in plain words, and no red box repeats it in the plant\'s words', ref.fits && /^WITHDRAW does nothing now, because the shutdown holds the rods in/.test(ref.line) && !ref.why && !await p.evaluate(() => /trip is latched/i.test(document.body.innerText)), JSON.stringify(ref));
  ck('...and nothing on the page moved', await boxes() === b0, b0 + ' -> ' + await boxes());
  await p.evaluate(() => { const e = [...document.querySelectorAll('.pwr-board-stage [data-item]')].filter(x => /^LATCH$/i.test(x.textContent.trim()))[0]; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }).then(q => p.mouse.click(...q));
  await p.waitForTimeout(500);
  const ins = await p.evaluate(() => { const e = [...document.querySelectorAll('.pwr-board-stage [data-item]')].filter(x => /^INSERT$/i.test(x.textContent.trim())).sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0].getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; });
  await p.waitForTimeout(3000); await p.mouse.move(...ins); await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up(); await p.waitForTimeout(700);
  ck('INSERT tapped after the shutdown: the line itself says why it does nothing', /^INSERT /.test(await p.textContent('#lessonLine')), await p.textContent('#lessonLine'));
  const gen = await p.evaluate(() => { RD.LessonView.runner().last = null; RD.LessonView.refused('Feed pump cannot start: suction pressure is low. Restore the condensate pump first, then press AUTO on the SG FEED card.'); const l = document.getElementById('lessonLine'), w = document.querySelector('.lsn-why'), g = document.createRange(); g.selectNodeContents(l); const r = w && w.getBoundingClientRect(), v = r && document.elementFromPoint(r.x + r.width / 2, r.bottom - 6);
    return { line: l.textContent, fits: g.getBoundingClientRect().width <= l.clientWidth + .5, why: w ? w.textContent : '', seen: !!v && !!v.closest('.lsn-why') }; });
  ck('any other refusal: a short line that fits, and the whole reason in view in the lesson panel', gen.fits && /reason is in the lesson panel/.test(gen.line) && /SG FEED card/.test(gen.why) && gen.seen, JSON.stringify(gen));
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
/* SCRAM by its own button, two presses 0.15, 0.5, 1 and 2 s apart: 5 s after the first line that says so, it still says the reactor is shut down */
async function gaps(b) {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); await p.goto(SHELL); await p.waitForTimeout(1200); if (INJ && INJECT[INJ]) await INJECT[INJ](p);
  const line = () => p.textContent('#lessonLine'), S = '[data-item="imrqr8ecji6"]';
  for (const gap of [150, 500, 1000, 2000]) {
    if (!await p.isVisible('[data-mmode="lessons"]')) await p.click('#mainMenuBtn');
    await p.click('[data-mmode="lessons"]'); await p.click('[data-mlesson]'); await p.waitForTimeout(250); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForSelector('.lsn-hit');
    for (const h of ['hot', 'turbine', 'tower']) { await p.click('[data-lsn-hit="' + h + '"]'); await p.waitForTimeout(600); await p.click('#lessonKey'); await p.waitForTimeout(150); }
    await p.click(S); await p.waitForTimeout(gap); await p.click(S);
    await p.waitForFunction(() => /reactor is shut down/.test(document.getElementById('lessonLine').textContent), null, { timeout: 12000 }).catch(() => {});
    const first = await line(); await p.waitForTimeout(5000); const then = await line();
    ck('SCRAM, ' + gap / 1000 + ' s between the presses: 5 s later the line still says the reactor is shut down, and it is', /reactor is shut down/.test(first) && then === first && await p.evaluate(() => !!RD.__dev.service().assembleSnapshot().rps_state.scrammed), first + ' -> ' + then);
  }
  await p.close();
}
/* the phone, a lesson finished after leaving it, a walkthrough started after leaving it, a reload */
async function more(b) {
  const errs = [], open = async (w, h) => { const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errs.push(e.message)); await p.goto(SHELL); await p.waitForTimeout(1200); if (INJ && INJECT[INJ]) await INJECT[INJ](p); return p; };
  const pane = async p => { if (!await p.isVisible('[data-mmode="lessons"]')) await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]'); await p.waitForTimeout(150); };
  const begin = async p => { await pane(p); await p.click('[data-mlesson]'); await p.waitForTimeout(250); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForSelector('.lsn-hit', { state: 'attached' }); };
  let p = await open(390, 844); await begin(p);
  await p.evaluate(() => { const L = RD.LessonView.runner(); L.enter(L.index('expect')); }); await p.waitForTimeout(500);
  const ph = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), l = r('lessonLine'), c = r('lessonChoices'), bs = [...document.querySelectorAll('#lessonChoices .lsn-choice')].map(e => e.getBoundingClientRect()); return { line: l.width, below: c.top >= l.bottom, n: bs.length, inside: bs.every(q => q.left >= 0 && q.right <= innerWidth), bar: r('scannerPanel').height }; });
  ck('390 px: the choices stand under the line, which keeps its width', ph.line >= 240 && ph.below && ph.n === 3 && ph.inside, JSON.stringify(ph));
  const pk = await p.evaluate(async () => { const L = RD.LessonView.runner(), out = [], q = e => document.querySelector(e).getBoundingClientRect();
    for (const id of ['hot_leg', 'fades', 'nocool', 'steam']) { L.enter(L.index(id)); await new Promise(r => setTimeout(r, 400)); const b = q('#scannerPanel'), l = q('#lessonLine'), k = document.querySelector('#lessonKey').hidden ? q('.scanline .lsn-choice') : q('#lessonKey'), e = document.elementFromPoint(k.x + k.width / 2, k.y + k.height / 2);
      out.push({ id, bar: b.height, gap: Math.round(k.top - l.bottom), high: Math.round(k.height), in: k.bottom <= b.bottom && k.left >= 0 && k.right <= innerWidth, top: !!e && !!e.closest('.lsn-key, .lsn-choice') }); }
    return { out, leave: Math.round(q('[data-lsn="leave"]').top - q('#lessonKey').bottom) }; });
  ck('390 px: the key stands right under the line, 34 px high, the bar keeps its height, and Leave lesson is far away', pk.out.every(x => x.gap >= 0 && x.gap <= 45 && x.high >= 34 && x.in && x.top && x.bar === ph.bar) && pk.leave > 100, JSON.stringify([ph.bar, pk]));
  if (arg('shot')) { await p.evaluate(() => { const L = RD.LessonView.runner(); L.enter(L.index('fades')); }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(arg('shot'), '27_phone_390_step10.png') }); }
  await p.close();
  /* left, gone on with, finished: the completion is recorded, once */
  p = await open(1366, 768);
  await p.evaluate(() => { window.__ev = []; RD.Telemetry.event = (n, o) => { if (/^mission_/.test(n)) window.__ev.push(n + ':' + o.id + (o.beat == null ? '' : ':' + o.beat)); return true; }; });
  await begin(p); await p.click('[data-lsn-hit="hot"]'); await p.waitForTimeout(600); await p.click('#lessonKey'); await p.waitForTimeout(200); await p.click('[data-lsn="leave"]'); await p.waitForTimeout(200);
  await pane(p); await p.click('[data-mlesson-go]'); await p.waitForTimeout(500);
  await p.evaluate(() => { const L = RD.LessonView.runner(); L.enter(L.index('end')); }); await p.waitForTimeout(500);
  const ev = await p.evaluate(() => window.__ev.join());
  ck('left, gone on with and finished: the completion is recorded, with one start', ev === 'mission_start:lesson_shut_down,mission_abandon:lesson_shut_down:1,mission_complete:lesson_shut_down', ev);
  /* left, then a walkthrough from the Manual: nothing may lay the lesson over it */
  await begin(p); await p.click('[data-lsn="leave"]'); await p.waitForTimeout(200); await pane(p); const offered = !!await p.$('[data-mlesson-go]'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('#manualBtn'); await p.click('#manualNav [data-msec="procedures"]'); await p.waitForSelector('#manualContent [data-checklist="pwr_shutdown"]', { state: 'attached' });
  await p.evaluate(() => document.querySelector('#manualContent [data-checklist="pwr_shutdown"]').click()); await p.waitForTimeout(900); await pane(p);
  const w = await p.evaluate(() => ({ go: !!document.querySelector('[data-mlesson-go]'), run: (RD.__dev.service().assembleSnapshot().instructor.checklist || {}).procedure_id }));
  ck('left, then a walkthrough started from the Manual: the lesson is offered from the start only', offered && !w.go && w.run === 'pwr_shutdown', JSON.stringify([offered, w]));
  await p.keyboard.press('Escape'); await p.close();
  /* a reload */
  p = await open(1366, 768); await begin(p); await p.reload(); await p.waitForTimeout(1300);
  const say = async () => await p.evaluate(() => { const e = document.getElementById('mpLessonLost'); return e && e.offsetHeight && document.elementFromPoint(e.getBoundingClientRect().x + 20, e.getBoundingClientRect().y + 5) === e ? e.textContent : ''; });
  const a1 = await say(); if (arg('shot')) await p.screenshot({ path: path.join(arg('shot'), '26_after_a_reload.png') });
  ck('a reload in a lesson: the Main Menu says the lesson ended and where to find it', /^Lesson 1 ended when the page was reloaded\. To take it again, open Lessons\.$/.test(a1), a1 || 'nothing said');
  await p.reload(); await p.waitForTimeout(1300); ck('...once', await say() === '', await say());
  await p.close(); ck('no page error on the phone, on going on, or on a reload', !errs.length, errs.join(' | '));
}
/* EVERY OUTLINE AGAINST THE THING IT NAMES, read off the page step by step, at three window sizes and with the bottom strip dragged
 * larger under a standing outline. The thing is measured here on its own: a control or a card by its box, art by its metal, a reading
 * by its digits. At least 85 % of each is inside (the reactor's rod drives stand out of its outline, beside a reading), the outline is no more than 12 board px too large, and it runs through no number or word. */
const OUTLINES = () => {
  const el = document.querySelector('.pwr-board-stage'), st = el.getBoundingClientRect(), k = st.width / 2400, bad = []; let n = 0;
  const v = RD.LessonView.runner().view(), want = v.outline.concat(v.targets.map(t => t.frame)), els = [...document.querySelectorAll('.lsn-out, .lsn-hit')];
  if (els.length !== want.length) bad.push(v.stepId + ': ' + els.length + ' outlines for ' + want.length + ' parts');
  const B = b => [(b.left - st.left) / k, (b.top - st.top) / k, (b.right - st.left) / k, (b.bottom - st.top) / k], words = [];
  { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { if (!t.textContent.trim() || t.parentElement.closest('.lsn-layer')) continue; const w0 = t.parentElement.closest('.bd-value, .bd-text') || t, g = document.createRange(); g.selectNodeContents(w0); const b = B(g.getBoundingClientRect()), h = b[3] - b[1]; if (b[2] > b[0]) words.push([w0.textContent.trim(), b[0], b[1] + h * .22, b[2], b[3] - h * .22, t.parentElement]); } }
  /* moving vapour is not the thing (2026-12-23, CI: the tower's outline 13 px too large, by when it was drawn) */
  const moving = (m, t) => { for (let q = m; q && q !== t; q = q.parentElement) if (q.__rdInl || getComputedStyle(q).animationName !== 'none') return true; return false; };
  els.forEach((e, i) => { const O = B(e.getBoundingClientRect()), U = [1e9, 1e9, -1e9, -1e9];
    if (!e.offsetWidth) { bad.push(v.stepId + ': outline ' + i + ' is not drawn'); return; }
    (want[i] || []).forEach(id => { n++; const t = el.querySelector('[data-item="' + id + '"]'); if (!t) { bad.push(id + ' is not on the board'); return; }
      const X = [1e9, 1e9, -1e9, -1e9], add = b => { if (b[2] - b[0] < .6 || b[3] - b[1] < .6) return; X[0] = Math.min(X[0], b[0]); X[1] = Math.min(X[1], b[1]); X[2] = Math.max(X[2], b[2]); X[3] = Math.max(X[3], b[3]); };
      const own = words.filter(w => t.contains(w[5])), art = [...t.querySelectorAll('svg path, svg rect, svg circle, svg ellipse, svg polygon, svg line')].filter(m => !m.closest('defs, clipPath, mask') && !moving(m, t));
      const card = !art.length && (t.querySelector('button') || parseFloat(getComputedStyle(t).borderTopWidth) > 0 || !own.length);
      if (card) add(B(t.getBoundingClientRect())); else { art.forEach(m => add(B(m.getBoundingClientRect()))); own.forEach(w => add(w.slice(1, 5))); }
      const x = Math.max(0, Math.min(X[2], O[2]) - Math.max(X[0], O[0])), y = Math.max(0, Math.min(X[3], O[3]) - Math.max(X[1], O[1])), part = x * y / ((X[2] - X[0]) * (X[3] - X[1]));
      /* an outline may stop 2 px short of a reading beside the foot of its part, at a cost of 15 % of the part (frameOf). MEASURED 2026-12-23: the reactor in a wide font, just under .85 */
      if (!(part >= .83)) bad.push(v.stepId + ': ' + id + ' ' + Math.round(part * 100) + ' % inside');
      U[0] = Math.min(U[0], X[0]); U[1] = Math.min(U[1], X[1]); U[2] = Math.max(U[2], X[2]); U[3] = Math.max(U[3], X[3]); });
    const loose = Math.max(U[0] - O[0], U[1] - O[1], O[2] - U[2], O[3] - U[3]); if (loose > 12) bad.push(v.stepId + ': outline ' + i + ' is ' + Math.round(loose) + ' too large');
    words.forEach(w => { const inX = w[1] < O[2] && w[3] > O[0], inY = w[2] < O[3] && w[4] > O[1]; if ((inX && [1, 3].some(q => O[q] > w[2] && O[q] < w[4])) || (inY && [0, 2].some(q => O[q] > w[1] + 1 && O[q] < w[3] - 1))) bad.push(v.stepId + ': outline ' + i + ' through "' + w[0] + '"'); }); });
  return { n, bad };
};
const beginIn = async (b, W, H, before) => {
  const p = await b.newPage({ viewport: { width: W, height: H } }); await p.goto(SHELL); await p.waitForTimeout(1200); if (before) await before(p); if (INJ && INJECT[INJ]) await INJECT[INJ](p);
  await p.click('[data-mmode="lessons"]'); await p.click('[data-mlesson]'); await p.waitForTimeout(250); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForSelector('.lsn-hit'); await p.waitForTimeout(300); return p;
};
const jumpTo = async (p, id, ms) => { await p.evaluate(i => { const L = RD.LessonView.runner(); L.enter(L.index(i)); L.over = false; }, id); await p.waitForTimeout(ms || 330); };
async function lines(b) {
  for (const [W, H] of [[1366, 768], [1600, 1000], [2391, 1293]]) {
    const p = await beginIn(b, W, H), at = ' at ' + W + 'x' + H, ids = await p.evaluate(() => { const S = RD.LESSONS.lesson_shut_down.steps; S.find(s => s.id === 'valve').ready = null; return S.map(s => s.id); });
    const all = async () => { const bad = [], seen = []; let n = 0; for (const id of ids) { await jumpTo(p, id); const r = await p.evaluate(OUTLINES); n += r.n; if (r.n) seen.push(id); bad.push(...r.bad); } return { n, bad, seen }; };
    const r = await all();
    ck('every outline stands on the thing it names, on every step that has one' + at, r.n >= 25 && r.seen.length === 11 && !r.bad.length, r.n + ' items on ' + r.seen.join() + ' :: ' + [...new Set(r.bad)].slice(0, 8).join(' | '));
    if (W === 1600) {
      await jumpTo(p, 'scram');
      const wide = () => p.evaluate(() => document.querySelector('.pwr-board-stage').getBoundingClientRect().width), w0 = await wide(), g = await p.evaluate(() => { const s = document.querySelector('#scannerPanel').getBoundingClientRect(); return [s.x + s.width / 2, s.y - 7]; });
      await p.mouse.move(g[0], g[1]); await p.mouse.down(); await p.mouse.move(g[0], g[1] - 150, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(500);
      const w1 = await wide(), d = await p.evaluate(OUTLINES), r2 = await all();
      ck('...and with the bottom strip dragged 150 px larger, under a standing outline and on every step', w1 < w0 * .9 && d.n === 1 && !d.bad.length && !r2.bad.length, Math.round(w0) + ' -> ' + Math.round(w1) + ' :: ' + d.bad.concat(r2.bad).slice(0, 6).join(' | '));
    }
    await p.close();
  }
}
/* WIDE FONTS (GitHub's run of rc30, 2026-12-23, DejaVu Sans on Linux): Verdana is about as wide. Every text of the lesson fits the bar beside its key, and nothing moves
 * from the first step to the last, through the alarms of a real shutdown and a real 5x wait. */
async function wide(b) {
  for (const [W, H, own] of [[1366, 768], [1366, 768, 1], [1600, 1000], [390, 844]]) {
    const p = await beginIn(b, W, H, q => own ? 0 : q.addStyleTag({ content: '*:not(.bd-tile):not(.bd-tile *) { font-family: Verdana, "DejaVu Sans" !important; }' })), at = (own ? ', own font, ' : ', wide font, ') + W + 'x' + H;
    const boxes = () => p.evaluate(() => ['.pwr-board-stage', '#scannerPanel', '.bottom-row', '.strip-chart', '.alarm-panel', '#chartRewindBtn', '[data-act="export-csv"]', '#instructorCard'].map(s => { const e = document.querySelector(s); if (!e) return s; const r = e.getBoundingClientRect(); return s + ' ' + [r.x, r.y + scrollY, r.width, r.height].map(Math.round).join(); }).join(' '));
    const home = await boxes(), moved = [], see = async w => { const x = await boxes(); if (x !== home) moved.push(w + ': ' + x + ' was ' + home); };
    if (W > 390) {
      await jumpTo(p, 'scram'); await p.evaluate(() => { RD.__dev.service().handleCommand({ action: 'scram' }); }); await p.waitForTimeout(3500); await see('scram');
      await jumpTo(p, 'minute'); for (let i = 0; i < 9; i++) { await p.waitForTimeout(1000); await see('minute ' + i); }
    }
    const alarms = await p.evaluate(() => document.querySelectorAll('.alarm-tile').length);
    const r = await p.evaluate(async () => {
      const L = RD.LessonView.runner(), D = L.def, bar = document.getElementById('scannerPanel'), l = document.getElementById('lessonLine'), key = document.getElementById('lessonKey'), out = { n: 0, bad: [] }, fill = t => t.replace(/\{=?(\w+)\}/g, (m, k) => ({ Since: '59 minutes', since: '59 minutes', expect: 'the same', left: '2:00' })[k] || '555');
      const fits = w => { const g = document.createRange(); g.selectNodeContents(l); const t = g.getBoundingClientRect(), B = bar.getBoundingClientRect(), ends = [...bar.querySelectorAll('.lsn-key:not([hidden]), .lsn-choice')].map(e => e.getBoundingClientRect());
        out.n++; if (t.top < B.top - .5 || t.bottom > B.bottom + .5 || t.right > l.getBoundingClientRect().right + 1 || ends.some(e => e.right > B.right || e.bottom > B.bottom + .5)) out.bad.push(w + ' ' + [t.top - B.top, B.bottom - t.bottom, B.right - Math.max(t.right, ...ends.map(e => e.right))].map(Math.round) + ': ' + l.textContent); };
      for (const st of D.steps) {
        L.enter(L.index(st.id)); await new Promise(r => setTimeout(r, 330)); fits(st.id);
        const asks = [st.any, st.hint, st.lapsed, st.waiting, D.near].concat(Object.values(st.no || {}), Object.values(st.anyItem || {}), Object.values(st.anyPipe || {})), yes = [st.yes, st.yesShown, D.widest].concat(Object.values(D.aside), Object.values(D.refusals));
        /* texts that depend on the plant: as it stands, the main steam valve shut, a valve set by hand, the pump off */
        const ways = f => typeof f !== 'function' ? [f] : [{}, { msiv: false, dump: 100, adv: 77, dumpOn: false, advOn: true, afwOpen: false }, { dump: 0, dumpHand: true, dumpOn: true }, { rcp: false, tripped: true }, { skipped: true }].map(o => { try { return f(Object.assign(L.facts(), o), 'dump'); } catch (e) { return null; } });
        const put = (t, go) => { if (typeof t !== 'string') return; if (go) { key.hidden = false; key.textContent = 'Go on'; document.getElementById('lessonChoices').style.display = 'none'; } l.textContent = fill(t); fits(st.id); };
        [].concat(...asks.map(ways)).forEach(t => put(t)); [].concat(...yes.map(ways)).concat(Object.values(D.aside).flatMap(x => x.early ? [x.early, x.late] : [])).forEach(t => put(t, true)); if (st.choices) ways(st.ask).forEach(t => { l.textContent = fill(t); key.hidden = true; document.getElementById('lessonChoices').style.display = ''; }); document.getElementById('lessonChoices').style.display = ''; key.setAttribute('data-lsn-key', 'x');
      }
      return out; });
    await jumpTo(p, 'end', 600); await see('end');
    ck('every text of the lesson fits the bar beside its key' + at, r.n > 150 && !r.bad.length, r.n + ' texts :: ' + [...new Set(r.bad)].slice(0, 4).join(' | '));
    ck('nothing moves from the first step to the last' + at, !moved.length && (W === 390 || alarms >= 4), alarms + ' alarms :: ' + moved.slice(0, 2).join(' | '));
    await p.close();
  }
}
/* the second beginner trial, 2026-12-23: the same clicks he made */
async function beginner(b) {
  const errs = [], p = await beginIn(b, 1600, 1000, async q => { q.on('pageerror', e => errs.push(e.message)); });
  const at = (x, y) => p.evaluate(([x, y]) => { const e = document.querySelector('.pwr-board-stage').getBoundingClientRect(), k = e.width / 2400; return [e.x + x * k, e.y + y * k]; }, [x, y]);
  const line = () => p.textContent('#lessonLine'), click = async (x, y) => { await p.mouse.click(...await at(x, y)); await p.waitForTimeout(250); return line(); };
  const lay = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), n = r('.lsn-now'), k = r('.lsn-pane .lsn-key'), l = r('[data-lsn="leave"]'), t = r('#lessonLine'), q = r('#lessonKey'); return { under: k.top - n.bottom, high: k.height, wide: k.width, leave: l.top - k.bottom, bar: q.left - t.right }; });
  ck('the key stands right under the text and right after the line, and Leave lesson is far from it', lay.under >= 0 && lay.under <= 16 && lay.high >= 32 && lay.wide >= 110 && lay.leave > 250 && lay.bar >= 0 && lay.bar <= 24, JSON.stringify(lay));
  const over = async (x, y) => { await p.mouse.move(...await at(x, y)); await p.waitForTimeout(200); return p.textContent('.lsn-under'); };
  const h1 = await over(1400, 770), h2 = await over(1500, 612), sp = await p.evaluate(() => { const r = document.querySelector('[data-speed="60"]').getBoundingClientRect(); return [r.x + 5, r.y + 5]; }); await p.mouse.move(...sp); await p.waitForTimeout(200); const h3 = await p.textContent('.lsn-under'), h4 = await over(735, 516);
  ck('hovering across the board and the clock brings names and no descriptions; a part the step names has its own', ![h1, h2, h3].some(t => t.length > 60 || /[()—]/.test(t)) && /^Upper pipe The temperature of the water/.test(h4), JSON.stringify([h1, h2, h3, h4]));
  let l = await click(955, 533); ck('step 1: the hot pipe clicked beyond its outline is the right pipe', /^It leaves at/.test(l), l);
  await jumpTo(p, 'hot_leg'); l = await click(1040, 575); ck('step 1: the return pipe clicked beyond the pump is the other pipe', /comes out hotter/.test(l), l);
  await jumpTo(p, 'hot_leg'); l = await click(790, 492); ck('step 1: a click just beside the outline is told that it was close', /just beside it/.test(l), l);
  await jumpTo(p, 'steam'); l = await click(1062, 230); ck('step 2: the steam pipe the hint names is the right way', /right way/.test(l), l);
  await jumpTo(p, 'tower'); l = await click(1270, 375); ck('step 3: the condenser has its own answer', /collects the heat/.test(l), l);
  await jumpTo(p, 'hot_leg', 700); await p.click('.lsn-act .lsn-key'); await p.waitForTimeout(300);
  const sh = await p.evaluate(OUTLINES), shn = await p.evaluate(() => { const e = document.querySelector('.lsn-out.lsn-shown'); return e ? getComputedStyle(e).display : 'none'; }); l = await line();
  ck('Show me: the pipe itself stays outlined, and the line says which one it is', shn !== 'none' && sh.n === 2 && !sh.bad.length && /upper pipe/.test(l), shn + JSON.stringify(sh) + l);
  await jumpTo(p, 'scram'); await p.click('[data-item="imrsjy59pnu"]'); await p.waitForFunction(() => /reactor is shut down/.test(document.getElementById('lessonLine').textContent), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(500);
  const pumps = []; for (const id of ['scram', 'valve', 'hold', 'fades']) { if (id !== 'scram') await jumpTo(p, id, 700); pumps.push(await p.evaluate(() => { const o = q => +getComputedStyle(document.querySelector('[data-item="' + q + '"]')).opacity; return [RD.LessonView.runner().step().id, document.getElementById('lessonLine').textContent, /pump is off/.test(document.querySelector('.lsn-under').textContent), o('imrobpq4a70'), o('imrsjy1m9g'), document.querySelectorAll('.lsn-out').length]; })); }
  ck('the coolant pump off: no line says nothing needs doing, and the warning, the lit pump and its outline stay from step to step', pumps.every(x => !/need no action/.test(x[1]) && x[2] && x[3] === 1 && x[4] === 1 && x[5] >= 1), JSON.stringify(pumps));
  await p.click('[data-item="imrsjy1m9g"]'); await p.waitForTimeout(900);
  ck('...and pressing ON beside the pump, as it says, ends them', await p.evaluate(() => !/pump is off/.test(document.querySelector('.lsn-pane').textContent)), await p.textContent('.lsn-under'));
  const lit = {}; for (const id of ['minute', 'expect', 'hold', 'fades', 'nocool']) { await jumpTo(p, id, 900); lit[id] = await p.evaluate(() => { const o = q => +getComputedStyle(document.querySelector('[data-item="' + q + '"]')).opacity, al = document.querySelector('.alarm-panel'); return { boron: o('imrmtlyf64y'), top: o('imrzl4b7g9m'), alarms: +getComputedStyle(al).opacity, tiles: al.querySelectorAll('.alarm-tile').length, out: [...document.querySelectorAll('.lsn-out')].filter(e => getComputedStyle(e).display !== 'none' && e.offsetWidth > 20).length }; }); }
  ck('steps 6 to 8, 10 and 11: the rest is dim, the thing to watch is outlined, the top row and the alarms are not dim', Object.values(lit).every(x => x.boron < .5 && x.top === 1 && x.alarms === 1 && x.tiles >= 1 && x.out >= 1), JSON.stringify(lit));
  ck('no page error in the beginner\'s clicks', !errs.length, errs.join(' | '));
  await p.close();
}
/* the critic's findings, 2026-12-23, by the board's own buttons */
async function critic(b) {
  const errs = [], p = await b.newPage({ viewport: { width: 1366, height: 768 } }); p.on('pageerror', e => errs.push(e.message)); await p.goto(SHELL); await p.waitForTimeout(1200); if (INJ && INJECT[INJ]) await INJECT[INJ](p);
  const row = () => p.evaluate(() => [...document.querySelectorAll('.bottom-row > *')].map(e => Math.round(e.getBoundingClientRect().width)).join()), speed = () => p.evaluate(() => RD.__dev.service().timeAcceleration);
  const start = async () => { if (!await p.isVisible('[data-mmode="lessons"]')) await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]'); await p.click('[data-mlesson]'); await p.waitForTimeout(250); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForSelector('.lsn-hit'); await p.waitForTimeout(300); };
  const line = () => p.textContent('#lessonLine'), press = async id => { const r = await p.evaluate(i => { const e = document.querySelector('.pwr-board-stage [data-item="' + i + '"]').getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }, id); await p.mouse.click(...r); await p.waitForTimeout(600); };
  const before = await row(); await start(); const inside = await row(); await p.click('[data-lsn="leave"]'); await p.waitForTimeout(700); const after = await row();
  ck('left at step 1, at full power with no alarm: the alarm panel and the chart have their old widths', after === before && inside !== before, 'before ' + before + ', in the lesson ' + inside + ', after ' + after);
  /* step 11 by hand: the aux feed valve, RESTORE, SCRAM once more */
  await start(); await p.evaluate(() => RD.__dev.service().handleCommand({ action: 'scram' })); await p.waitForFunction(() => /reactor is shut down/.test(document.getElementById('lessonLine').textContent), null, { timeout: 15000 });
  await p.waitForFunction(() => { const v = RD.__dev.service(); if (v.timeAcceleration !== 60) v.handleCommand({ action: 'set_speed', value: 60 }); return v.simTime > 200; }, null, { timeout: 20000 }); await p.evaluate(() => RD.__dev.service().handleCommand({ action: 'set_speed', value: 1 }));
  await jumpTo(p, 'nocool', 700); await press('imrpp2g2m8k'); const shut = await line(); await p.click('#lessonKey'); await p.waitForTimeout(400);
  const st = await p.evaluate(() => ({ more: document.querySelector('.lsn-more').textContent, out: document.querySelectorAll('.lsn-out').length })), ol = await p.evaluate(OUTLINES);
  ck('the aux feed valve shut by one click at step 11: the line and the text say so, and the valve is outlined', /click the same valve/.test(shut) && /^No water can reach the steam generator now/.test(st.more) && st.out === 3 && !ol.bad.length, JSON.stringify([shut, st, ol.bad]));
  await press('imrpp2g2m8k'); ck('...one more click opens it, and the text is the old one', /^This is not happening now/.test(await p.textContent('.lsn-more')), await p.textContent('.lsn-more'));
  await press('bdMfwRestore'); const rs = await line(); ck('RESTORE: plain words in the line, none of the plant\'s own', /^RESTORE does nothing now/.test(rs) && !await p.$('.lsn-why'), rs);
  await press('imrqr8ecji6'); const re = await line(); ck('SCRAM pressed once more: the line says that it was reset and that the reactor stays shut down', /^You reset SCRAM/.test(re), re);
  if (arg('shot')) await p.screenshot({ path: path.join(arg('shot'), '32_reset.png') });
  /* Free play out of a 5x wait */
  await jumpTo(p, 'hold', 3000); const five = await speed(); await p.click('#mainMenuBtn'); await p.click('[data-mmode="free"]'); await p.waitForTimeout(300); await p.click('#mpContent button'); await p.waitForTimeout(400); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForTimeout(900);
  ck('Free play started from the Main Menu in a 5x wait runs at 1x', five === 5 && await speed() === 1 && !await p.evaluate(() => RD.LessonView.active()), five + 'x, then ' + await speed() + 'x');
  ck('no page error in the critic\'s clicks', !errs.length, errs.join(' | '));
  await p.context().close();
}
(async () => {
  const b = await chromium.launch();
  try {
    if (!ONLY || ONLY === 'off') await off(b);
    if (!ONLY || ONLY === 'gaps') await gaps(b);
    if (!ONLY || ONLY === 'more') await more(b);
    if (!ONLY || ONLY === 'lines') await lines(b);
    if (!ONLY || ONLY === 'wide') await wide(b);
    if (!ONLY || ONLY === 'beginner') await beginner(b);
    if (!ONLY || ONLY === 'critic') await critic(b);
    if (!ONLY || ONLY === '1366') await play(b, 1366, 768, false);
    if (!ONLY || ONLY === '1600') await play(b, 1600, 1000, true);
  } catch (e) { ck('ran to the end', false, e.message.split('\n')[0]); }
  await b.close();
  console.log((n - bad) + '/' + n);
  if (INJ) { console.log(bad ? 'CAUGHT ' + INJ : 'MISSED ' + INJ); process.exit(bad ? 0 : 1); }
  process.exit(bad ? 1 : 0);
})();
