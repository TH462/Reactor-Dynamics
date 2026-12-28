/* verify_walkthrough_menu_ui.js: the walkthrough cards of the Main Menu, and the name of the side panel's first tab (owner, 2026-12-26; TASTE_LOG).
 *
 * CARDS: a press on a walkthrough opens its card in place, one at a time, with the introduction, how long it takes and Start; the keyboard does the same and keeps its place.
 * STEP: no step carries an introduction, and a walkthrough from its own Start opens at step 1. END: the next one is offered with its name, one line and Start.
 * NAME: the tab, the key that stands for the closed panel and the phone's title read Walkthrough, Scenario or Instructor, whichever is running, and every message names it so.
 * Both boards: the old one is the default and ships in 1.12; the new one is ?board=new on a test build.
 * Each part has an INJECTED line: the page with that piece broken, which must go red.   node test/verify_walkthrough_menu_ui.js */
'use strict';
const path = require('path'), fs = require('fs'), { chromium } = require('playwright'), ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ck = (n, c, d) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
(async () => {
  const b = await chromium.launch({ args: ['--mute-audio'] });
  async function open(w, h, inj, q) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e))); p.hit = 0;
    if (inj) await p.route('**/ui/' + inj[0] + '*', r => { let t = fs.readFileSync(path.join(ROOT, 'ui', inj[0]), 'utf8'); p.hit = t.split(inj[1]).length - 1; r.fulfill({ body: t.replace(inj[1], inj[2]), contentType: 'text/javascript' }); });
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1&channel=dev' + (q || '')); await p.waitForFunction(() => window.RD && RD.__dev && RD.__dev.service() && document.querySelector('#mpModes [data-mmode]')); await p.waitForTimeout(900);
    if (!(await p.isVisible('#missionOverlay'))) await p.evaluate(() => document.getElementById('mainMenuBtn').click()); await p.click('[data-mmode="walkthroughs"]'); return p;
  }
  const state = p => p.evaluate(() => [].filter.call(document.querySelectorAll('[data-wtrow]'), r => r.querySelector('.wt-start').getClientRects().length).map(r => ({ id: r.dataset.wtrow, intro: (r.querySelector('.wt-intro') || {}).textContent || '', mins: /About \d+ minutes/.test(r.querySelector('.wt-body').innerText), aria: r.querySelector('.wt-head').getAttribute('aria-expanded') })));

  async function cards(w, h, inj, q) {
    const p = await open(w, h, inj, q), ids = await p.$$eval('[data-wtrow]', n => n.map(x => x.dataset.wtrow)), bad = [], first = (await state(p)).length;
    for (const id of ids) {
      await p.click('[data-wtopen="' + id + '"]'); await p.waitForTimeout(60); const s = await state(p), n = s[0] ? s[0].intro.split(/[.!?](?:\s|$)/).filter(Boolean).length : 0;
      const seen = await p.evaluate(i => { const r = document.querySelector('[data-wtstart="' + i + '"]').getBoundingClientRect(), k = document.getElementById('mpContent').getBoundingClientRect(); return r.height > 30 && r.bottom <= Math.min(k.bottom, innerHeight) + 1 && r.top >= k.top; }, id);
      if (s.length !== 1 || s[0].id !== id || s[0].aria !== 'true' || !s[0].mins || n < 2 || n > 4 || /in this part/i.test(s[0].intro) || !seen) bad.push([id, s.length, n, seen]);
    }
    await p.click('[data-wtopen="' + ids[ids.length - 1] + '"]'); const shut = (await state(p)).length;
    await p.focus('[data-wtopen="pwr_raise_power"]'); await p.keyboard.press('Enter'); const k1 = await state(p), at = await p.evaluate(() => document.activeElement.dataset.wtopen); await p.keyboard.press('Tab'); const next = await p.evaluate(() => document.activeElement.dataset.wtstart);
    await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
    const run = await p.evaluate(() => { const c = RD.__dev.service().instructor.checklist; return { id: c && c.procedure_id, step: c && c.idx + 1, intro: document.querySelectorAll('.ckl-intro').length, text: (document.getElementById('cklRun') || {}).textContent || '' }; });
    const r = { n: ids.length, first, bad, shut, key: k1.length === 1 && k1[0].id === 'pwr_raise_power' && at === 'pwr_raise_power' && next === 'pwr_raise_power', run, errs: p.errs, hit: p.hit, owner: k1[0] && k1[0].intro }; r.page = p; return r;
  }
  const OLD = '', NEW = '&board=new', good = r => r.n === 10 && !r.first && !r.bad.length && !r.shut && r.key && !r.errs.length;
  const OWNER = 'The plant is running at 10% power. In this walkthrough you take the plant to 100%. To do this you will lower the boron, raise the turbine load and maintain reactor temperature by manipulating the control rods.';
  const clean = r => { const x = Object.assign({}, r); delete x.page; return x; };
  for (const [w, h, q] of [[1863, 998, OLD], [1366, 768, OLD], [390, 844, OLD], [1863, 998, NEW], [390, 844, NEW]]) {
    const r = await cards(w, h, null, q), at = ' (' + w + 'x' + h + (q ? ', the new board' : '') + ')'; ck('CARDS: ten walkthroughs, each opens its own card alone, with two to four sentences, the time and Start in sight; the keyboard too' + at, good(r), clean(r));
    if (w === 1863 && !q) ck('CARDS: Startup Part 3 has the owner\'s text word for word', r.owner === OWNER, r.owner);
    ck('STEP: Start opens step 1, and the step has no introduction and no "already done" line' + at, r.run.id === 'pwr_raise_power' && r.run.step === 1 && !r.run.intro && !/In this walkthrough|already done on this plant/.test(r.run.text), r.run);
    await r.page.context().close();
  }
  let r = await cards(1366, 768, ['app.js', "r.querySelector('.wt-body').hidden = !on;", "if (on) r.querySelector('.wt-body').hidden = false;"]); ck('INJECTED a card stays open when another opens -> CARDS goes red', r.hit === 1 && !good(r), clean(r)); await r.page.context().close();

  /* the names */
  async function names(w, h, inj, q) {
    const p = await open(w, h, inj, q), say = () => p.evaluate(() => { const t = document.querySelector('#tabbar [data-tab="instructor"]'), k = document.querySelector('#cpKey-side b'), ph = document.querySelector('.bp-head b'), old = [].filter.call(document.querySelectorAll('.pv-bar .pv-key'), x => !/^(Alarms|Chart)/.test(x.textContent))[0]; return [t.textContent, k ? k.textContent : ph ? ph.textContent : old ? old.textContent : t.textContent].join('/'); }), o = {}, W = m => p.waitForTimeout(m);
    const side = async () => { if (w < 500) await p.evaluate(() => { if (RD.BoardPhone && RD.BoardPhone.active()) { RD.BoardPhone.close(); RD.BoardPhone.open('instructor'); } }); await W(500); };
    await p.evaluate(() => document.getElementById('missionClose').click()); await side(); o.free = await say();
    await p.evaluate(() => { document.getElementById('mainMenuBtn').click(); document.querySelector('[data-mmode="walkthroughs"]').click(); }); await p.click('[data-wtopen="pwr_sg_level"]'); await p.click('[data-wtstart="pwr_sg_level"]'); await W(200); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await W(900); await side(); o.walk = await say();
    await p.evaluate(() => document.querySelector('[data-ckl-stop]').click()); await W(700); await side(); o.after = await say();
    await p.evaluate(() => { document.getElementById('mainMenuBtn').click(); document.querySelector('[data-mmode="accidents"]').click(); }); await p.click('[data-mscenario="three_mile_island"]'); await W(200); if (await p.$('[data-mconfirm-go]')) await p.click('[data-mconfirm-go]'); await W(1200); await side(); o.scen = await say();
    o.cut = await p.evaluate(() => [].filter.call(document.querySelectorAll('#tabbar button'), b => b.getClientRects().length && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent)); o.errs = p.errs; o.hit = p.hit; await p.context().close(); return o;
  }
  const named = o => o.free === 'Instructor/Instructor' && o.walk === 'Walkthrough/Walkthrough' && o.after === 'Instructor/Instructor' && o.scen === 'Scenario/Scenario' && !o.cut.length && !o.errs.length;
  for (const [w, h, q] of [[1863, 998, OLD], [390, 844, OLD], [1863, 998, NEW], [390, 844, NEW]]) { const o = await names(w, h, null, q); ck('NAME: Instructor in free play, Walkthrough in one, Instructor after it, Scenario in one; on the tab and on ' + (w < 500 ? 'the phone\'s own key or card' : 'the closed panel\'s key, where there is one') + ' (' + w + 'x' + h + (q ? ', the new board' : '') + ')', named(o), o); }
  const o = await names(1863, 998, ['app.js', "if (b && b.textContent !== w) b.textContent = w;", '']); ck('INJECTED the tab keeps one name -> NAME goes red', o.hit === 1 && !named(o), o);


  /* the end */
  const p = await open(1863, 998, null, OLD); await p.click('[data-wtopen="pwr_raise_power"]'); await p.click('[data-wtstart="pwr_raise_power"]'); await p.waitForTimeout(600);
  await p.evaluate(async () => { const s = RD.__dev.service(), c = s.instructor.checklist; for (let i = 0; i < 40 && !c.complete; i++) { s.handleCommand({ action: 'checklist_check', index: c.idx }); await new Promise(f => setTimeout(f, 120)); } }); await p.waitForTimeout(700);
  const off = await p.$$eval('#cklBtns .ckl-offer', n => n.map(x => x.innerText.replace(/\s+/g, ' ')));
  ck('END: two are offered, each with its name, one line and Start', off.length === 2 && off[0] === 'Next: Hold Full Power Keep the plant at 100% power while xenon, a gas that slows the reaction, builds up. ▶ Start' && off[1] === 'Or: Shutdown Part 1 Take the turbine load down to 15 MW. ▶ Start', off);
  await b.close(); console.log('\n' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
