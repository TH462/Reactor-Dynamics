/* verify_experiment_ui.js: the experiment "Who sets the power?" in the browser, on the card board, started from the Main Menu: where it is offered, that a press on the
 * plant never moves its text, that nothing on the page moves or is taken away, and leaving, reloading, SCRAM, another plant. The rules and numbers: run_experiment.js.
 *   node test/verify_experiment_ui.js [--only=<part>]      parts: offer play odd red; --small: play at 1366x768 only
 * RED: the same checks with a defect put into the page; each must fail, or this runner does. */
'use strict';
const path = require('path'), { chromium } = require('playwright-core'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&board=new&dev=1';
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7); let pass = 0, fail = 0, B;
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || d == null ? '' : '   (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')')); };
async function open(q, w, h, init) {
  const c = await B.newContext({ viewport: { width: w || 1600, height: h || 1000 } }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); if (init) await p.addInitScript(init);
  await p.goto(require('./card_tabs').at(BASE + q + (init ? '' : '&flags=+openers')));   // Lessons are off in every build (site/flags.js, owner 2026-12-25): switched on here, but not for the public page
  await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(900); return p;
}
const cats = p => p.evaluate(() => [...document.querySelectorAll('#mpModes [data-mmode]')].map(e => e.getAttribute('data-mmode')).join());
async function start(p) { if (!await p.isVisible('[data-mmode="lessons"]')) await p.click('#mainMenuBtn'); await p.click('[data-mmode="lessons"]'); await p.click('[data-mlesson]'); await p.waitForTimeout(150); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForSelector('.xp-pane [data-xp-choice="stay"]'); await p.waitForTimeout(600); }
const text = p => p.evaluate(() => [...document.querySelectorAll('.xp-text section')].map(s => [...s.querySelectorAll('h3, p, button')].map(e => e.textContent).join('|')).join('||').replace(/\u00a0/g, ' '));
const lay = p => p.evaluate(() => ['#viewArea', '#scannerPanel', '#instructorCard', '.strip-chart', '.pwr-board-stage', '#speed', '.cc-pin'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }).join(' '));
const note = p => p.evaluate(() => document.querySelector('.xp-note').textContent);
const load = async (p, v) => { const i = p.locator('.cc-pin .bd-tile[data-item="imro8rmka2y"] input'); await i.fill(String(v)); await i.press('Enter'); };
const met = p => p.waitForFunction(() => !document.querySelector('.xp-go').disabled, null, { timeout: 60000 }).then(() => p.waitForTimeout(300));
/* every key and every row of the panel lies inside it, and no key's word is cut */
const cut = p => p.evaluate(() => { const P = document.querySelector('#instructorCard').getBoundingClientRect(), o = []; document.querySelectorAll('.xp-keys .btn, .xp-choices .btn, .xp-table, .xp-title .btn').forEach(e => { if (!e.getClientRects().length) return; const r = e.getBoundingClientRect(); if (r.right > P.right - 2 || r.left < P.left || e.scrollWidth > e.clientWidth + 1) o.push(e.textContent.slice(0, 30)); }); const t = document.querySelector('.xp-text'); if (t.scrollWidth > t.clientWidth + 1) o.push('the text'); return o; });
/* presses on the plant: gauges, machines, pipes, a free place */
async function poke(p) { const a = await p.evaluate(() => { const v = document.querySelector('#viewArea').getBoundingClientRect(), P = document.querySelector('.cc-panel').getBoundingClientRect(); return [v.left, v.top, P.left, v.bottom]; }); for (const [x, y] of [[.1, .08], [.12, .6], [.3, .35], [.45, .5], [.6, .2], [.7, .45], [.85, .3], [.55, .8], [.95, .7]]) { await p.mouse.click(a[0] + (a[2] - a[0]) * x, a[1] + (a[3] - a[1]) * y); await p.waitForTimeout(60); } }

/* Continue, and at the same moment the words that appear and the board beside them */
const goSee = p => p.evaluate(() => {
  const q = s => document.querySelector(s), n = s => { const m = /-?\d+(\.\d+)?/.exec(q(s).textContent.replace(/[−]/g, '-').replace(/^[^\d-]+/, '')); return m ? +m[0] : null; }; q('.xp-go').click(); const S = q('.xp-text section:last-child');
  return { id: S.getAttribute('data-xp-step'), t: S.textContent.replace(/\u00a0/g, ' '), mark: [...document.querySelectorAll('.xp-mark')].map(e => e.getAttribute('data-item') || e.getAttribute('data-tag') || e.getAttribute('data-rd')).join(), power: n('.bd-tile[data-item="imrzl4b7g9m"]'), cold: n('[data-tag="imrr4g29a7c"]'), steam: n('[data-tag="bdSgPress"]'), dref: n('.cc-pin [data-rd="bdTrefDev"]') };
});
/* how many px a page is longer than its room. The page is written to the Mac's font; CI's is wider, so three lines more are let through there, and the text scrolls */
const OVER = process.platform === 'darwin' ? 2 : 62, fits = p => p.evaluate(() => { const t = document.querySelector('.xp-text'), s = t.lastElementChild; return Math.round([...s.children].pop().getBoundingClientRect().bottom - s.getBoundingClientRect().top - t.clientHeight); });
const settle = async p => { await p.click('[data-speed="60"]'); await met(p); };
const toWhy = async p => { await start(p); await p.click('[data-xp-choice="stay"]'); await load(p, 80); await settle(p); };
/* the board's number, made whole */
const near = (t, re, v) => { const m = re.exec(t); return !!m && +m[1] === Math.round(v); };

/* the checks that are also run on a page with a defect in it */
const T = {
  async clicks(p, ok) { await start(p); const a = await text(p); await poke(p); await p.waitForTimeout(500); ok('a press on the plant changes no word and answers nothing', a === await text(p) && await p.evaluate(() => RD.ExperimentView.stepIndex()) === 0); },
  async still(p, ok) { await start(p); const a = await lay(p); await p.click('[data-xp-choice="match"]'); await load(p, 80); await p.click('[data-speed="60"]'); await met(p); await p.click('.xp-go'); await p.waitForTimeout(200); await p.click('[data-speed="1"]'); await p.waitForTimeout(200); ok('nothing on the page is moved or resized', a === await lay(p), a + ' / ' + await lay(p)); },
  async scanner(p, ok) { await start(p); const q = p.locator('.bd-tile[data-item="imrzl4b7g9m"]'); await q.hover(); await p.waitForTimeout(250); const a = await p.innerText('#scanner'); await p.locator('.bd-tile[data-item="ims2immsvn6"]').hover(); await p.waitForTimeout(250); const b = await p.innerText('#scanner'); ok('the Scanner names what the pointer is on', a !== b && a.length > 20 && b.length > 20 && await p.isVisible('#scanner'), a + ' / ' + b); },
  async clock(p, ok) { await start(p); await p.click('[data-xp-choice=""]'); await load(p, 80); await p.click('[data-speed="60"]'); await met(p); const v = await p.evaluate(() => RD.__dev.service().timeAcceleration); ok('time goes back to 1x when the plant has settled', v === 1, v); },
  async marks(p, ok) { await start(p); await p.click('[data-xp-choice="stay"]'); await p.waitForTimeout(500); const m = await p.evaluate(() => { const e = document.querySelectorAll('.xp-mark'); return e.length === 1 ? [e[0].getAttribute('data-item'), getComputedStyle(e[0]).outlineStyle, e[0].getBoundingClientRect().width] : [e.length]; }); ok('the Load box is framed while it is asked for', m[0] === 'imro8rmka2y' && m[1] === 'solid' && m[2] > 20, m); },
  async fast10(p, ok) { await start(p); await p.click('[data-xp-choice="stay"]'); await load(p, 80); await p.waitForTimeout(700); const m = await p.evaluate(() => [...document.querySelectorAll('.xp-mark')].map(e => e.getAttribute('data-speed') + ' ' + getComputedStyle(e).outlineOffset).join()); await p.click('[data-speed="10"]'); await p.waitForTimeout(700); ok('10x is framed once Load is typed, and not after the press', m === '10 -3px' && !await p.$('.xp-mark'), m); },
  async agree(p, ok) {
    await toWhy(p); const a = await goSee(p); await p.waitForTimeout(700); const b = await goSee(p); await p.waitForTimeout(700); await goSee(p); await goSee(p); await p.waitForTimeout(700); const d = await goSee(p);
    ok('text and board show one number: power, steam, cold leg, ΔREF', near(a.t, /fell to about (\d+) %/, a.power) && near(a.t, /psi to about (\d+) psi/, a.steam) && near(b.t, /before, about (\d+) °F now/, b.cold) && near(d.t, /about (\d+) °F too hot/, d.dref), [a, b, d]);
  },
  async parts(p, ok) { await toWhy(p); const m = []; for (let i = 0; i < 4; i++) { m.push((await goSee(p)).mark); await p.waitForTimeout(150); } ok('each reason frames its reading on the board', m.join(' ') === 'bdSgPress imrr4g29a7c imrzl4b7g9m ims2immk7ks', m.join(' ')); },
  async names(p, ok) { await toWhy(p); await p.click('.xp-go'); await p.click('.xp-go'); await p.waitForTimeout(200); await p.hover('.xp-name[data-xp-part="steam"]'); await p.waitForTimeout(200); ok('a name in the text shows its place under the pointer', await p.evaluate(() => document.querySelector('[data-tag="bdSgPress"]').classList.contains('xp-mark'))); },
  async hint(p, ok) { await start(p); ok('the hint of the menu does not stand over the lesson', !await p.isVisible('#mainMenuTip') && !await p.$('#mainMenuBtn.mm-ring')); },
  async choice(p, ok) { await start(p); const c = await p.evaluate(() => { const L = s => { const a = getComputedStyle(document.querySelector(s)).backgroundColor.match(/[\d.]+/g).map(Number); return a[0] + a[1] + a[2]; }; return [L('.xp-choices .btn'), L('.xp-keys [data-xp="leave"]')]; }); ok('a choice stands out as a key, at least as much as the keys below', c[0] >= c[1] && c[0] > 110, c); },
  async keys(p, ok) { await start(p); const a = await cut(p); await p.click('[data-xp-choice="part"]'); await p.waitForTimeout(200); const b = await cut(p); await p.evaluate(() => { const X = RD.ExperimentView.runner(), k = X.kept.start; ['after', 'why1', 'why2', 'look', 'goal'].forEach(q => { X.kept[q] = Object.assign({}, k); }); X.met.cut = 1; X.n = X.def.steps.findIndex(q => q.id === 'goal'); }); await p.waitForTimeout(700); const c = await cut(p); await p.click('[data-xp="again"]'); await p.waitForTimeout(100); const d = await cut(p); ok('no key and no text is cut', ![].concat(a, b, c, d).length && await p.isVisible('[data-xp="help"]'), [a, b, c, d]); },
  async reload(p, ok) {
    await start(p); await p.click('[data-xp-choice="part"]'); await load(p, 80); await p.click('[data-speed="60"]'); await met(p); await p.click('.xp-go'); await p.waitForTimeout(300); const a = await text(p);
    await p.evaluate(() => { if (window.__defect) window.__defect(); }); await p.reload(); await p.waitForTimeout(1200); const c = await p.$('[data-mcontinue]'), w = c ? await c.innerText() : ''; if (c) await c.click(); await p.waitForTimeout(900); const b = await p.$('.xp-text') ? await text(p) : 'no lesson';
    ok('a reload: Continue names the lesson and goes on at the same words', /Who sets the power\?/.test(w) && a === b && await p.evaluate(() => Math.round(RD.PwrBoard.lastSnapshot().control_state.load_target_mwe)) === 80, w + ' / ' + b.slice(-120));
  },
  async trip(p, ok) { await start(p); await p.click('[data-xp-choice="stay"]'); await p.evaluate(() => RD.__dev.service().handleCommand({ action: 'scram' })); await p.waitForTimeout(3500); ok('SCRAM: the lesson says what to do, its text stays, the alarms are listed', /reactor is shut down.*start the lesson again/.test(await note(p)) && /Set Load to 80 MW/.test(await text(p)) && (await p.$$('.alarm-tile')).length > 0, await note(p)); }
};
const js = f => p => p.evaluate(f), css = t => p => p.addStyleTag({ content: t });
// agree: 5 psi, not 1: the text is a mean and the board a reading, 1 psi apart on a slow machine, and a shift of 1 the other way was hidden by it (GitHub, 1.12.0)
const RED = {
  clicks: js(() => document.addEventListener('click', e => { if (e.target.closest('#viewArea')) RD.ExperimentView.runner().choose('stay'); }, true)), still: css('body:has([data-xp-step="why"]) #scannerPanel { height: 40px !important }'),
  scanner: css('#scanner { display: none !important }'), clock: js(() => { const f = RD.ExperimentRunner.prototype.feed; RD.ExperimentRunner.prototype.feed = function () { f.apply(this, arguments); return false; }; }),
  marks: css('.xp-mark { outline: none !important }'), keys: css('.xp-go { min-width: 190px !important }'), reload: js(() => { RD.ExperimentView.save = () => null; }),
  fast10: css('.xp-mark[data-speed] { outline-offset: 2px !important }'), agree: js(() => { const f = RD.PwrBoardDriver.dampedInstruments; RD.PwrBoardDriver.dampedInstruments = s => Object.assign({}, f(s), { steam_pressure: s.instruments.steam_pressure + 0.035 }); }),
  parts: js(() => { RD.EXPERIMENTS.experiment_load.steps[2].parts[1].mark = 'steam'; }), names: css('.xp-name { pointer-events: none }'), hint: css('#mainMenuTip { display: block !important }'), choice: css('.xp-choices .btn { background: #0f141b !important }'), trip: js(() => { RD.EXPERIMENTS.experiment_load.steps[1].notes.shift(); })
};
(async function () {
  B = await chromium.launch({ headless: true, args: ['--mute-audio'] }); let p;
  const PUB = 'Object.defineProperty(window, "RD_CHANNEL", { value: "public", writable: false, configurable: false });';
  if (!ONLY || ONLY === 'offer') {
    p = await open(''); ck('card board: the menu ends with Lessons', await cats(p) === 'free,accidents,walkthroughs,lessons', await cats(p)); await p.click('[data-mmode="lessons"]');
    const l = await p.$$eval('#mpContent [data-mlesson]', e => e.map(x => x.getAttribute('data-mlesson')).join()); ck('and Lessons offers this one alone', l === 'experiment_load', l); await p.context().close();
    p = await open('&board=old'); ck('the classic board: no Lessons', await cats(p) === 'free,accidents,walkthroughs', await cats(p)); await p.context().close();
    p = await open('', 0, 0, PUB); ck('public, card board: no Lessons', await cats(p) === 'free,accidents,walkthroughs', await cats(p)); await p.context().close();
    p = await open('&board=old&mmode=lessons'); ck('a link to Lessons opens the list where there are none', !/lesson/i.test(await p.textContent('#mpContent'))); await p.context().close();
    p = await open('&board=old&lesson1=1'); await p.click('[data-mmode="lessons"]'); ck('the old lesson opens by its own door alone', !!await p.$('[data-mlesson="lesson_shut_down"]') && !await p.$('[data-mlesson="experiment_load"]')); await p.context().close();
  }
  if (!ONLY || ONLY === 'play') for (const [w, h] of [[1600, 1000], [1366, 768]].filter(q => !process.argv.includes("--small") || q[0] === 1366)) {
    const z = w + 'x' + h + ': '; p = await open('', w, h); await start(p); const l0 = await lay(p);
    ck(z + 'question: all choices and Skip are there, none cut', (await p.$$('.xp-choices .btn')).length === 3 && await p.isVisible('.xp-keys [data-xp-choice=""]') && !(await cut(p)).length, await cut(p));
    ck(z + 'question: it fits without scrolling', await p.evaluate(() => { const t = document.querySelector('.xp-text'); return t.scrollHeight - t.clientHeight; }) <= OVER, await p.evaluate(() => { const t = document.querySelector('.xp-text'); return t.scrollHeight - t.clientHeight; }));
    await p.click('[data-xp-choice="stay"]'); await load(p, 80); await p.click('[data-speed="60"]'); await p.waitForTimeout(500); ck(z + 'Continue waits for the plant', await p.isDisabled('.xp-go') && /on its way/.test(await note(p)), await note(p));
    await met(p); const a = await text(p); await poke(p); await p.waitForTimeout(300); ck(z + 'settled: presses on the plant change nothing', a === await text(p));
    const F = []; await p.click('.xp-go'); await p.waitForTimeout(200); F.push(await fits(p)); const y = () => p.evaluate(() => { const t = document.querySelector('.xp-text'), b = t.getBoundingClientRect(); return [...t.children].filter(e => { const r = e.getBoundingClientRect(); return r.top >= b.top - 4 && r.top < b.bottom - 40; }).map(e => e.getAttribute('data-xp-step')).join(); });
    ck(z + 'the new text stands at the top', await y() === 'why', await y()); await p.click('[data-xp="back"]'); await p.click('[data-xp="back"]'); await p.waitForTimeout(100); ck(z + 'Earlier text goes back to the question, with the guess', /question/.test(await y()) && /You expect: Stay at 100/.test(await text(p)), await y());
    await p.click('#tabbar [data-tab="indications"]'); await p.waitForTimeout(300); await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(300); ck(z + 'another tab and back: the text is there', (await text(p)).split('||').length === 3);
    for (let i = 0; i < 4; i++) { await p.click('.xp-go'); await p.waitForTimeout(500); F.push(await fits(p)); } ck(z + 'ΔREF is framed where it is spoken of, and yellow', await p.evaluate(() => { const e = document.querySelector('.xp-mark'), c = e && getComputedStyle(e.querySelector('.cc-n') || e).color.match(/\d+/g).map(Number); return !!e && e.getAttribute('data-rd') === 'bdTrefDev' && c[0] > 180 && c[0] > c[2] + 60; }));
    const L = await p.evaluate(() => { const X = RD.ExperimentView.runner(), t = document.querySelector('.xp-text'), s = t.querySelector('[data-xp-step="why"]'), q = s.querySelector('p'), o = q.textContent, was = s.offsetHeight, F = RD.ExperimentView.fmt; const r = ['stay', 'match', 'part', 'none'].map(g => { q.textContent = X.fill(X.def.steps[2].lead[g], F); return s.offsetHeight - t.clientHeight; }); q.textContent = o; return r; });
    ck(z + 'the reasons fit whichever guess was made', L.every(v => v <= OVER), L);
    await p.click('.xp-go'); await p.waitForTimeout(300); F.push(await fits(p)); ck(z + 'the second question: three choices and Skip', (await p.$$('.xp-choices .btn')).length === 3 && await p.innerText('.xp-keys [data-xp-choice]') === 'Skip the guess' && !(await cut(p)).length);
    await p.click(w === 1600 ? '[data-xp-choice="rise"]' : '.xp-keys [data-xp-choice=""]'); await p.waitForTimeout(300); ck(z + 'goal: keys all inside', !(await cut(p)).length, await cut(p)); await load(p, 90); await settle(p); const g = await goSee(p); await p.waitForTimeout(300); F.push(await fits(p));
    ck(z + 'the second guess is taken up, or done without', (w === 1600 ? /You expected the coolant to get hotter with more power\. It got about \d °F cooler/ : /The reactor makes more power than before/).test(g.t), g.t);
    const r = await goSee(p); await p.waitForTimeout(300); F.push(await fits(p)); ck(z + 'the rods: ΔREF framed, and the text says what it shows', r.id === 'rods' && r.mark === 'bdTrefDev' && near(r.t, /about (\d+) °F above/, r.dref), r);
    await p.click('[data-speed="10"]'); const b = await p.locator('.cc-pin [data-item="imrpk79mwng"]').first().boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForFunction(() => RD.PwrBoard.lastSnapshot().instruments.tavg_tref_dev < 0.8, null, { timeout: 30000 }); await p.mouse.up();
    await settle(p); await goSee(p); await p.waitForTimeout(300); F.push(await fits(p)); const e = await text(p); ck(z + 'INSERT held on the board until the yellow goes out meets the goal, and the end tells it', /fell to about 8[2-6] % while the rods went in, and then it came back to about (88|89|90) %/.test(e) && /about (8|9|10|11|12) °F cooler/.test(e), e.slice(-600));
    ck(z + 'every page fits without scrolling, More closed', F.length === 9 && F.every(v => v <= OVER), F.join()); ck(z + 'the page stands as it did at the start', l0 === await lay(p));
    if (w === 1600) { await p.evaluate(() => document.querySelector('[data-units="SI"]').click()); await p.waitForTimeout(700); const si = await text(p); ck('SI: the same text in °C and MPa', /°C/.test(si) && /\d\.\d\d.MPa/.test(si) && !/°F|psi/.test(si), (/.{30}(°F|psi).{10}/.exec(si) || [''])[0]); await p.evaluate(() => document.querySelector('[data-units="US"]').click()); }
    ck(z + 'the lesson is marked as done', await p.evaluate(() => (JSON.parse(localStorage.getItem('rd_progress') || '{}').completed_openers || []).includes('experiment_load')));
    await p.click('[data-xp="leave"]'); await p.waitForTimeout(500); ck(z + 'ended: free play on the same plant, no frame left', !await p.$('.xp-pane') && !await p.$('.xp-mark') && /Free play/.test(await p.innerText('#instrCurrent')) && await p.evaluate(() => Math.round(RD.PwrBoard.lastSnapshot().instruments.mwe_output)) > 85);
    ck(z + 'no page error', !p.errs.length, p.errs); await p.context().close();
  }
  if (!ONLY || ONLY === 'odd') {
    p = await open(''); await start(p); await p.click('[data-xp-choice="stay"]'); await p.click('#playBtn'); await p.waitForTimeout(900); ck('paused: said', /paused/.test(await note(p)), await note(p)); await p.click('#playBtn'); await p.waitForTimeout(700); ck('and gone again', !/paused/.test(await note(p)));
    await load(p, 8); await p.waitForTimeout(700); ck('load typed 8: said', /set to 8.MW/.test(await note(p)), await note(p));
    await p.click('[data-xp="again"]'); ck('Start again asks once', await p.evaluate(() => RD.ExperimentView.stepIndex()) === 1 && /Restart now/.test(await p.innerText('[data-xp="again"]'))); await p.click('[data-xp="again"]'); await p.waitForTimeout(900); ck('and starts at the question, at full power', await p.evaluate(() => RD.ExperimentView.stepIndex() === 0 && RD.PwrBoard.lastSnapshot().control_state.load_cmd_mwe === 100));
    await p.click('#mainMenuBtn'); ck('the menu offers to go on with it', /Who sets the power/.test(await p.innerText('#mpStart'))); await p.click('[data-mlesson-back]'); await p.waitForTimeout(400); ck('and it stands as it was', await p.isVisible('[data-xp-choice="stay"]'));
    await p.click('#mainMenuBtn'); await p.click('[data-mmode="walkthroughs"]'); await p.click('#mpContent [data-wtopen="pwr_lower_power"]'); await p.click('#mpContent [data-wtstart="pwr_lower_power"]'); await p.waitForTimeout(200); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForTimeout(1200);
    ck('a walkthrough takes the tab: the lesson is over', !await p.$('.xp-pane') && await p.evaluate(() => !RD.ExperimentView.active()) && await p.isVisible('#cklRun')); ck('no page error on the odd ways', !p.errs.length, p.errs); await p.context().close();
  }
  if (!ONLY || ONLY === 'red') for (const k of Object.keys(T)) {
    p = await open('', k === 'keys' ? 1366 : 0, k === 'keys' ? 768 : 0); await T[k](p, (n, ok, d) => ck(n, ok, d)); await p.context().close();
    p = await open('', k === 'keys' ? 1366 : 0, k === 'keys' ? 768 : 0); await RED[k](p); let red = false; try { await T[k](p, (n, ok) => { if (!ok) red = true; }); } catch (e) { red = true; console.log('      (' + e.message.split('\n')[0] + ')'); } ck('RED ' + k + ': the defect is seen', red); await p.context().close();
  }
  await B.close(); console.log('\n' + (fail ? 'FAIL' : 'PASS') + '  verify_experiment_ui ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
