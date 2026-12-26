/* verify_experiment_ui.js: the experiment "Who sets the power?" in the browser, on the card board, started from the Main Menu: where it is offered, that a press on the
 * plant never moves its text, that nothing on the page moves or is taken away, and leaving, reloading, SCRAM, another plant. The rules and numbers: run_experiment.js.
 *   node test/verify_experiment_ui.js [--only=<part>]      parts: offer play odd red
 * RED: the same checks with a defect put into the page; each must fail, or this runner does. */
'use strict';
const path = require('path'), { chromium } = require('playwright-core'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1';
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7); let pass = 0, fail = 0, B;
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || d == null ? '' : '   (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')')); };
async function open(q, w, h, init) {
  const c = await B.newContext({ viewport: { width: w || 1600, height: h || 1000 } }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); if (init) await p.addInitScript(init);
  await p.goto(BASE + q); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); await p.waitForTimeout(900); return p;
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

/* the checks that are also run on a page with a defect in it */
const T = {
  async clicks(p, ok) { await start(p); const a = await text(p); await poke(p); await p.waitForTimeout(500); ok('a press on the plant changes no word and answers nothing', a === await text(p) && await p.evaluate(() => RD.ExperimentView.stepIndex()) === 0); },
  async still(p, ok) { await start(p); const a = await lay(p); await p.click('[data-xp-choice="match"]'); await load(p, 80); await p.click('[data-speed="60"]'); await met(p); await p.click('.xp-go'); await p.waitForTimeout(200); await p.click('[data-speed="1"]'); await p.waitForTimeout(200); ok('nothing on the page is moved or resized', a === await lay(p), a + ' / ' + await lay(p)); },
  async scanner(p, ok) { await start(p); const q = p.locator('.bd-tile[data-item="imrzl4b7g9m"]'); await q.hover(); await p.waitForTimeout(250); const a = await p.innerText('#scanner'); await p.locator('.bd-tile[data-item="ims2immsvn6"]').hover(); await p.waitForTimeout(250); const b = await p.innerText('#scanner'); ok('the Scanner names what the pointer is on', a !== b && a.length > 20 && b.length > 20 && await p.isVisible('#scanner'), a + ' / ' + b); },
  async clock(p, ok) { await start(p); await p.click('[data-xp-choice=""]'); await load(p, 80); await p.click('[data-speed="60"]'); await met(p); const v = await p.evaluate(() => RD.__dev.service().timeAcceleration); ok('time goes back to 1x when the plant has settled', v === 1, v); },
  async marks(p, ok) { await start(p); await p.click('[data-xp-choice="stay"]'); await p.waitForTimeout(500); const m = await p.evaluate(() => { const e = document.querySelectorAll('.xp-mark'); return e.length === 1 ? [e[0].getAttribute('data-item'), getComputedStyle(e[0]).outlineStyle, e[0].getBoundingClientRect().width] : [e.length]; }); ok('the Load box is framed while it is asked for', m[0] === 'imro8rmka2y' && m[1] === 'solid' && m[2] > 20, m); },
  async keys(p, ok) { await start(p); const a = await cut(p); await p.click('[data-xp-choice="part"]'); await p.waitForTimeout(200); const b = await cut(p); await p.evaluate(() => { const X = RD.ExperimentView.runner(), k = X.kept.start; X.kept.after = X.kept.goal = Object.assign({}, k); X.met.cut = 1; X.n = 4; }); await p.waitForTimeout(700); const c = await cut(p); await p.click('[data-xp="again"]'); await p.waitForTimeout(100); const d = await cut(p); ok('no key and no text is cut', ![].concat(a, b, c, d).length && await p.isVisible('[data-xp="help"]'), [a, b, c, d]); },
  async reload(p, ok) {
    await start(p); await p.click('[data-xp-choice="part"]'); await load(p, 80); await p.click('[data-speed="60"]'); await met(p); await p.click('.xp-go'); await p.waitForTimeout(300); const a = await text(p);
    await p.evaluate(() => { if (window.__defect) window.__defect(); }); await p.reload(); await p.waitForTimeout(1200); const c = await p.$('[data-mcontinue]'), w = c ? await c.innerText() : ''; if (c) await c.click(); await p.waitForTimeout(900); const b = await p.$('.xp-text') ? await text(p) : 'no lesson';
    ok('a reload: Continue names the lesson and goes on at the same words', /Who sets the power\?/.test(w) && a === b && await p.evaluate(() => Math.round(RD.PwrBoard.lastSnapshot().control_state.load_target_mwe)) === 80, w + ' / ' + b.slice(-120));
  },
  async trip(p, ok) { await start(p); await p.click('[data-xp-choice="stay"]'); await p.evaluate(() => RD.__dev.service().handleCommand({ action: 'scram' })); await p.waitForTimeout(3500); ok('SCRAM: the lesson says what to do, its text stays, the alarms are listed', /reactor is shut down.*start the lesson again/.test(await note(p)) && /Set Load to 80 MW/.test(await text(p)) && (await p.$$('.alarm-tile')).length > 0, await note(p)); }
};
const js = f => p => p.evaluate(f), css = t => p => p.addStyleTag({ content: t });
const RED = {
  clicks: js(() => document.addEventListener('click', e => { if (e.target.closest('#viewArea')) RD.ExperimentView.runner().choose('stay'); }, true)), still: css('body:has([data-xp-step="why"]) #scannerPanel { height: 40px !important }'),
  scanner: css('#scanner { display: none !important }'), clock: js(() => { const f = RD.ExperimentRunner.prototype.feed; RD.ExperimentRunner.prototype.feed = function () { f.apply(this, arguments); return false; }; }),
  marks: css('.xp-mark { outline: none !important }'), keys: css('.xp-go { min-width: 190px !important }'), reload: js(() => { RD.ExperimentView.save = () => null; }), trip: js(() => { RD.EXPERIMENTS.experiment_load.steps[1].notes.shift(); })
};
(async function () {
  B = await chromium.launch({ headless: true, args: ['--mute-audio'] }); let p;
  const PUB = 'Object.defineProperty(window, "RD_CHANNEL", { value: "public", writable: false, configurable: false });';
  if (!ONLY || ONLY === 'offer') {
    p = await open('&board=cards'); ck('card board: the menu ends with Lessons', await cats(p) === 'free,accidents,walkthroughs,lessons', await cats(p)); await p.click('[data-mmode="lessons"]');
    const l = await p.$$eval('#mpContent [data-mlesson]', e => e.map(x => x.getAttribute('data-mlesson')).join()); ck('and Lessons offers this one alone', l === 'experiment_load', l); await p.context().close();
    p = await open(''); ck('the board of 1.12: no Lessons', await cats(p) === 'free,accidents,walkthroughs', await cats(p)); await p.context().close();
    p = await open('&board=cards', 0, 0, PUB); ck('public, card board: no Lessons', await cats(p) === 'free,accidents,walkthroughs', await cats(p)); await p.context().close();
    p = await open('&mmode=lessons'); ck('a link to Lessons opens the list where there are none', !/lesson/i.test(await p.textContent('#mpContent'))); await p.context().close();
    p = await open('&lesson1=1'); await p.click('[data-mmode="lessons"]'); ck('the old lesson opens by its own door alone', !!await p.$('[data-mlesson="lesson_shut_down"]') && !await p.$('[data-mlesson="experiment_load"]')); await p.context().close();
  }
  if (!ONLY || ONLY === 'play') for (const [w, h] of [[1600, 1000], [1366, 768]]) {
    const z = w + 'x' + h + ': '; p = await open('&board=cards', w, h); await start(p); const l0 = await lay(p);
    ck(z + 'question: all choices and Skip are there, none cut', (await p.$$('.xp-choices .btn')).length === 3 && await p.isVisible('.xp-keys [data-xp-choice=""]') && !(await cut(p)).length, await cut(p));
    ck(z + 'question: it fits without scrolling', await p.evaluate(() => { const t = document.querySelector('.xp-text'); return t.scrollHeight - t.clientHeight; }) <= 2, await p.evaluate(() => { const t = document.querySelector('.xp-text'); return t.scrollHeight - t.clientHeight; }));
    await p.click('[data-xp-choice="stay"]'); await load(p, 80); await p.click('[data-speed="60"]'); await p.waitForTimeout(500); ck(z + 'Continue waits for the plant', await p.isDisabled('.xp-go') && /on its way/.test(await note(p)), await note(p));
    await met(p); const a = await text(p); await poke(p); await p.waitForTimeout(300); ck(z + 'settled: presses on the plant change nothing', a === await text(p));
    await p.click('.xp-go'); await p.waitForTimeout(200); const y = () => p.evaluate(() => { const t = document.querySelector('.xp-text'), b = t.getBoundingClientRect(); return [...t.children].filter(e => { const r = e.getBoundingClientRect(); return r.top >= b.top - 4 && r.top < b.bottom - 40; }).map(e => e.getAttribute('data-xp-step')).join(); });
    ck(z + 'the new text stands at the top', await y() === 'why', await y()); await p.click('[data-xp="back"]'); await p.click('[data-xp="back"]'); await p.waitForTimeout(100); ck(z + 'Earlier text goes back to the question, with the guess', /question/.test(await y()) && /You expect: Stay at 100/.test(await text(p)), await y());
    await p.click('#tabbar [data-tab="indications"]'); await p.waitForTimeout(300); await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(300); ck(z + 'another tab and back: the text is there', (await text(p)).split('||').length === 3);
    await p.click('.xp-go'); await p.waitForTimeout(500); ck(z + 'ΔREF is framed where it is spoken of, and yellow', await p.evaluate(() => { const e = document.querySelector('.xp-mark'), c = e && getComputedStyle(e.querySelector('.cc-n') || e).color.match(/\d+/g).map(Number); return !!e && e.getAttribute('data-rd') === 'bdTrefDev' && c[0] > 180 && c[0] > c[2] + 60; }));
    await p.click('.xp-go'); await p.waitForTimeout(300); ck(z + 'goal: keys all inside', !(await cut(p)).length, await cut(p)); await load(p, 90); await p.click('[data-speed="60"]'); await met(p); await p.click('.xp-go'); await p.waitForTimeout(400);
    ck(z + 'the end takes up the numbers', /never touched the reactor/.test(await text(p)) && /\d °F cooler/.test(await text(p))); ck(z + 'the page stands as it did at the start', l0 === await lay(p));
    if (w === 1600) { await p.evaluate(() => document.querySelector('[data-units="SI"]').click()); await p.waitForTimeout(700); const si = await text(p); ck('SI: the same text in °C and MPa', /°C/.test(si) && /\d\.\d\d.MPa/.test(si) && !/°F|psi/.test(si), (/.{30}(°F|psi).{10}/.exec(si) || [''])[0]); await p.evaluate(() => document.querySelector('[data-units="US"]').click()); }
    ck(z + 'the lesson is marked as done', await p.evaluate(() => (JSON.parse(localStorage.getItem('rd_progress') || '{}').completed_openers || []).includes('experiment_load')));
    await p.click('[data-xp="leave"]'); await p.waitForTimeout(500); ck(z + 'ended: free play on the same plant, no frame left', !await p.$('.xp-pane') && !await p.$('.xp-mark') && /Free play/.test(await p.innerText('#instrCurrent')) && await p.evaluate(() => Math.round(RD.PwrBoard.lastSnapshot().instruments.mwe_output)) > 85);
    ck(z + 'no page error', !p.errs.length, p.errs); await p.context().close();
  }
  if (!ONLY || ONLY === 'odd') {
    p = await open('&board=cards'); await start(p); await p.click('[data-xp-choice="stay"]'); await p.click('#playBtn'); await p.waitForTimeout(900); ck('paused: said', /paused/.test(await note(p)), await note(p)); await p.click('#playBtn'); await p.waitForTimeout(700); ck('and gone again', !/paused/.test(await note(p)));
    await load(p, 8); await p.waitForTimeout(700); ck('load typed 8: said', /set to 8.MW/.test(await note(p)), await note(p));
    await p.click('[data-xp="again"]'); ck('Start again asks once', await p.evaluate(() => RD.ExperimentView.stepIndex()) === 1 && /Restart now/.test(await p.innerText('[data-xp="again"]'))); await p.click('[data-xp="again"]'); await p.waitForTimeout(900); ck('and starts at the question, at full power', await p.evaluate(() => RD.ExperimentView.stepIndex() === 0 && RD.PwrBoard.lastSnapshot().control_state.load_cmd_mwe === 100));
    await p.click('#mainMenuBtn'); ck('the menu offers to go on with it', /Who sets the power/.test(await p.innerText('#mpStart'))); await p.click('[data-mlesson-back]'); await p.waitForTimeout(400); ck('and it stands as it was', await p.isVisible('[data-xp-choice="stay"]'));
    await p.click('#mainMenuBtn'); await p.click('[data-mmode="walkthroughs"]'); await p.click('#mpContent [data-wtstart="pwr_lower_power"]'); await p.waitForTimeout(200); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await p.waitForTimeout(1200);
    ck('a walkthrough takes the tab: the lesson is over', !await p.$('.xp-pane') && await p.evaluate(() => !RD.ExperimentView.active()) && await p.isVisible('#cklRun')); ck('no page error on the odd ways', !p.errs.length, p.errs); await p.context().close();
  }
  if (!ONLY || ONLY === 'red') for (const k of Object.keys(T)) {
    p = await open('&board=cards', k === 'keys' ? 1366 : 0, k === 'keys' ? 768 : 0); await T[k](p, (n, ok, d) => ck(n, ok, d)); await p.context().close();
    p = await open('&board=cards', k === 'keys' ? 1366 : 0, k === 'keys' ? 768 : 0); await RED[k](p); let red = false; try { await T[k](p, (n, ok) => { if (!ok) red = true; }); } catch (e) { red = true; console.log('      (' + e.message.split('\n')[0] + ')'); } ck('RED ' + k + ': the defect is seen', red); await p.context().close();
  }
  await B.close(); console.log('\n' + (fail ? 'FAIL' : 'PASS') + '  verify_experiment_ui ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
