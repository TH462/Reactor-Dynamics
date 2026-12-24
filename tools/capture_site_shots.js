/* capture_site_shots.js - retake the website's pictures of the simulator.
 *
 *   node tools/capture_site_shots.js [--shell=/abs/path/ui/shell.html] [--full=/dir] [--only=hero,board,...]
 *
 * Writes site/shots/ (WebP, made by the browser itself, so no image tool is needed) and
 * site/hero.png, the link-preview card (1915 x 1045: test/run_site_meta.js checks the size every
 * page declares). --shell photographs another tree's simulator without touching it. --full keeps
 * full-window PNGs, for looking at what the plant was doing. --only takes some of the pictures:
 *   hero    loop_*.webp, reactor.webp, hero.png    index.html FIG. 1 and the link preview
 *   step    step.webp                              index.html FIG. 2
 *   board   board_*.webp                           index.html FIG. 4
 *   turbine turbine.webp                           about.html
 *   load    load.webp, load_m.webp                 physics.html
 *   xenon   xenon.webp, xenon_m.webp               physics.html (12 plant-hours: a few minutes)
 *   relief  relief.webp                            physics.html
 *
 * THE PAGES SAY WHAT THE PICTURES MUST SHOW. The script reads the captions ("AT 70 % POWER, AFTER A
 * LOAD CUT FROM 100 MWe", "STEP 1 OF 14"), drives the plant to them, compares them with the board's
 * own readings, and does not write a picture that differs. No reading is typed here.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const SHELL = 'file://' + arg('shell', path.join(ROOT, 'ui', 'shell.html'));
const FULL = arg('full', '');
const OUT = path.join(ROOT, 'site', 'shots');
const ONLY = arg('only', '').split(',').filter(Boolean), want = (k) => !ONLY.length || ONLY.includes(k);
const VIEW = { width: 1600, height: 900 };
const LOAD_INPUT = '[data-item="imro8rmka2y"] input';   // Turbine-Generator card, LOAD

/* The captions. Each one is found by its shape; a page that says something else stops the script. */
const page = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/&nbsp;/g, ' ').replace(/&deg;/g, '°');
const HOME = page('index.html'), ABOUT = page('about.html'), PHYS = page('physics.html');
function said(what, html, re) {
  const all = [...html.matchAll(new RegExp(re.source, 'g'))].map((m) => m.slice(1).map(Number).join('/'));
  if (new Set(all).size !== 1) throw new Error(what + ': the page must state it once and alike, it says ' + (all.join(' and ') || 'nothing'));
  return all[0].split('/').map(Number);
}

(async () => {
  const b = await chromium.launch({ headless: true });
  const studio = await b.newPage();   // crops, scales and encodes
  async function encode(png, o) {
    const url = await studio.evaluate(async ({ src, o }) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: o.w, height: o.h });
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.fillStyle = '#06090B'; g.fillRect(0, 0, o.w, o.h);
      const r = o.crop || { x: 0, y: 0, w: img.width, h: img.height };
      const k = Math.min(o.w / r.w, o.h / r.h);   // fit; the bars, if any, are the page's own ground
      g.drawImage(img, r.x, r.y, r.w, r.h, (o.w - r.w * k) / 2, (o.h - r.h * k) / 2, r.w * k, r.h * k);
      return c.toDataURL(o.type || 'image/webp', o.q || 0.86);
    }, { src: 'data:image/png;base64,' + png.toString('base64'), o });
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(ROOT, o.file), buf);
    console.log(o.file.padEnd(32) + (o.w + ' x ' + o.h).padEnd(14) + (buf.length / 1024).toFixed(0) + ' KB');
  }
  const size = (png) => ({ w: png.readUInt32BE(16), h: png.readUInt32BE(20) });
  const wide = (png, file, w, q) => { const s = size(png); return encode(png, { file: 'site/shots/' + file, w, h: Math.round(w * s.h / s.w), q }); };

  /* The simulator in a window, desktop or phone, with the plant running. */
  async function sim(query, phone, view) {
    const c = await b.newContext(phone ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
                                       : { viewport: view || VIEW, deviceScaleFactor: 2 });
    const p = await c.newPage();
    await p.goto(SHELL + '?engine=pwr2' + query);
    await p.waitForFunction(() => document.querySelector('[data-item="reactorVessel"]'));
    await p.addStyleTag({ content: '.logo-test{display:none!important}' });   // the test-build mark
    if (!/mmode/.test(query)) { await p.waitForTimeout(1500); if (await p.isVisible('#missionClose')) await p.click('#missionClose'); }
    return p;
  }
  const speed = (p, t) => p.evaluate((t) => { [...document.querySelectorAll('.sim-controls button')].find((x) => x.textContent.trim() === t).click(); }, t);
  const cmd = (p, c) => p.evaluate((c) => { RD.__dev.cmd(c); }, c);
  const read = (p) => p.evaluate(() => { const s = RD.__dev.service().assembleSnapshot(), i = s.instruments, t = s.true_state;
    return { min: t.sim_time_s / 60, power: i.power_range, mwe: i.mwe_output, tavg_f: i.tavg * 1.8 + 32, pzr: i.pzr_level, inventory: t.core_inventory_pct, xenon: t.xenon_pct_eq, scrammed: t.scrammed }; });
  async function until(p, what, ok, s) {
    let r; for (let i = 0; i < s * 2; i++) { r = await read(p); if (ok(r)) return r; await p.waitForTimeout(500); }
    throw new Error(what + ' did not happen in ' + s + ' s: ' + JSON.stringify(r));
  }
  /* Runs the plant to a plant time without waiting for the clock: the same service, stepped by hand, so a slow
   * computer gives the same picture. The speed only sets how much plant time one step covers. */
  async function ride(p, min, rate, seen) {
    await speed(p, rate);
    for (;;) {
      const r = await p.evaluate((min) => { const s = RD.__dev.service(); let n = 0, t0 = performance.now(); while (s.simTime < min * 60 && performance.now() - t0 < 400) { s.advanceCycles(1); n++; } return { min: s.simTime / 60, xenon: s.assembleSnapshot().true_state.xenon_pct_eq }; }, min);
      if (seen) seen(r); if (r.min >= min) return; await p.waitForTimeout(30);
    }
  }
  /* Drawn again at the scale asked for, so a small part of the board is as sharp as the whole. */
  async function clip(p, x, y, X, Y, scale) {
    const cdp = await p.context().newCDPSession(p);
    return Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: X - x, height: Y - y, scale } })).data, 'base64');
  }
  const near = (a, b, tol) => Math.abs(a - b) < tol;
  const keep = async (p, n) => { if (FULL) await p.screenshot({ path: path.join(FULL, 'sim_' + n + '_window.png') }); };
  const steady = (r, pct) => { if (!near(r.power, pct, 1.5) || !near(r.mwe, pct, 1.5)) throw new Error('the caption says ' + pct + ' % power; the board reads ' + JSON.stringify(r)); };
  fs.mkdirSync(OUT, { recursive: true });

  /* The edges below are board positions chosen so that no reading or label is cut. Look at the picture after a board change. */
  if (want('hero')) {
    const [pct] = said('FIG. 1', HOME.match(/<figcaption class="figno">[\s\S]*?<\/figcaption>/)[0], /AT (\d+) % POWER/);
    const p = await sim('&dev=1', true); await p.waitForTimeout(12000);   // the loop on the phone layout, clear of the control cards
    let r = await read(p); console.log('hero, loop   ', JSON.stringify(r)); steady(r, pct);
    const loop = await clip(p, 0, 509.4, 393, 725, 2.7); await keep(p, 'loop'); await p.context().close();
    const d = await sim('&dev=1'); await d.waitForTimeout(12000);         // the vessel on the desktop board
    r = await read(d); console.log('hero, reactor', JSON.stringify(r)); steady(r, pct);
    const vessel = await clip(d, 186.5, 296.5, 406, 590, 2.7); await d.context().close();
    for (const w of [2120, 1400, 860]) await wide(loop, 'loop_' + w + '.webp', w, 0.86);
    await wide(vessel, 'reactor.webp', 1180, 0.82);
    await encode(loop, { file: 'site/hero.png', w: 1915, h: 1045, type: 'image/png' });
  }

  if (want('board')) {   // cut the load as the caption says and wait for the plant to get there (100 MWe is 100 %)
    const [pct, from] = said('FIG. 4', HOME, /BOARD AT (\d+) % POWER, AFTER A LOAD CUT FROM (\d+) MWe/);
    const p = await sim('&dev=1'); let r = await read(p);
    if (!near(r.mwe, from, 1)) throw new Error('FIG. 4 says a cut from ' + from + ' MWe; the board starts at ' + r.mwe.toFixed(1));
    await p.fill(LOAD_INPUT, String(pct)); await p.press(LOAD_INPUT, 'Enter'); await speed(p, '60×');
    await until(p, 'FIG. 4', (r) => near(r.power, pct, 1) && near(r.mwe, pct, 1), 90);
    await speed(p, '1×'); await p.waitForTimeout(1500);
    r = await read(p); console.log('board        ', JSON.stringify(r)); steady(r, pct);
    await p.mouse.move(800, 895);
    const board = await (await p.$('.main-area')).screenshot(); await keep(p, 'board'); await p.context().close();
    for (const w of [2120, 1400, 860]) await wide(board, 'board_' + w + '.webp', w, 0.86);
  }

  if (want('step')) {   // step 1 of Startup Part 1, as it opens
    const [n, of] = said('FIG. 2', HOME, /STEP (\d+) OF (\d+)/);
    const alt = /alt="[^"]*\bat step (\d+) of (Startup Part \d)/.exec(HOME);
    if (!alt || +alt[1] !== n) throw new Error('FIG. 2: the alt text and the caption name different steps');
    const q = await sim('&mmode=walkthroughs');
    await q.evaluate((leg) => { const row = [...document.querySelectorAll('#missionOverlay .wt-row')].find((x) => x.textContent.indexOf(leg) >= 0); row.querySelector('button').click(); }, alt[2]);
    await q.waitForTimeout(4000);
    const col = await q.$('.right-col'), text = await col.innerText(), at = /step (\d+) of (\d+)/i.exec(text);
    if (!at || +at[1] !== n || +at[2] !== of || text.indexOf(alt[2]) < 0) throw new Error('FIG. 2 says step ' + n + ' of ' + of + ' of ' + alt[2] + '; the panel says ' + (at ? at[0] : 'no step') + ':\n' + text.slice(0, 300));
    const panel = await col.screenshot(), box = await col.boundingBox(); await keep(q, 'step');
    const top = await q.evaluate((leg) => {   // the step card's own title line, just above the step
      const w = document.createTreeWalker(document.querySelector('.right-col'), NodeFilter.SHOW_TEXT); let y = null;
      while (w.nextNode()) if (w.currentNode.data.trim().indexOf(leg) === 0) {
        const g = document.createRange(); g.selectNode(w.currentNode); const r = g.getBoundingClientRect(); if (r.height) y = r.top; }
      return y; }, alt[2]);
    const P = size(panel); await q.context().close();
    await encode(panel, { file: 'site/shots/step.webp', w: 800, h: 904, crop: { x: 0, y: Math.max(0, (top - box.y - 8) * 2), w: P.w, h: P.w * 1.13 } });
  }

  if (want('turbine')) {
    const [pct] = said('about.html FIG. 1', ABOUT, /TURBINE[^<]* AT (\d+) % POWER/);
    const p = await sim('&dev=1'); await p.waitForTimeout(12000);
    const r = await read(p); console.log('turbine      ', JSON.stringify(r)); steady(r, pct);
    const png = await clip(p, 641, 120.3, 907, 311, 3); await p.context().close();
    await wide(png, 'turbine.webp', 1400, 0.86);
  }

  /* Strip charts. Two widths of the same recording: the chart is laid out again, not scaled, so a phone can read it. */
  async function chart(p, name) {
    for (const [file, w, h] of [[name, 720, 330], [name + '_m', 380, 360]]) {
      await p.evaluate(({ w, h }) => { let t = document.getElementById('siteShot'); if (!t) { t = document.createElement('style'); t.id = 'siteShot'; document.head.appendChild(t); }
        t.textContent = '.strip-chart{position:fixed!important;left:0;top:0;width:' + w + 'px!important;height:' + h + 'px!important;max-width:none!important;z-index:9999;background:#06090B}.strip-chart .chart-head{display:none!important}'; window.dispatchEvent(new Event('resize')); }, { w, h });
      await p.waitForTimeout(1200); await p.evaluate(() => RD.__dev.drawChart());
      const foot = await p.evaluate(() => document.getElementById('soeRibbon').getBoundingClientRect().top);   // the event ribbon is left out
      await wide(await clip(p, 0, 0, w, Math.floor(foot), 1), file + '.webp', w * 2, 0.9);
    }
  }
  const traces = (p, ids) => p.evaluate((ids) => { RD.__dev.chart().series.forEach((k) => RD.__dev.setSeries(k, false)); ids.forEach((k) => RD.__dev.setSeries(k, true)); }, ids);
  const windowOf = (p, label) => p.evaluate((label) => { const all = [...document.querySelectorAll('#graphWindow [data-win]')], x = all.find((e) => e.textContent.trim() === label);
    if (!x) throw new Error('no ' + label + ' on the chart: ' + all.map((e) => e.textContent.trim()).join(' ')); x.click(); }, label);

  if (want('load')) {
    const [from, to] = said('physics.html, load', PHYS, /LOAD CUT FROM (\d+) TO (\d+) MWe/), [span] = said('physics.html, load', PHYS, /MWe[^<]*?(\d+) MIN/);
    const p = await sim('&dev=1'); await traces(p, ['mwe', 'power', 'tavg']);
    let r = await read(p); if (!near(r.mwe, from, 1)) throw new Error('the chart says a cut from ' + from + ' MWe; the plant starts at ' + r.mwe);
    await ride(p, 3, '10×');
    console.log('load, before ', JSON.stringify(await read(p)));
    await p.fill(LOAD_INPUT, String(to)); await p.press(LOAD_INPUT, 'Enter');
    await ride(p, span, '10×'); await speed(p, '1×'); await p.waitForTimeout(800);
    r = await read(p); console.log('load, after  ', JSON.stringify(r)); steady(r, to);
    await windowOf(p, span + 'm'); await keep(p, 'load'); await chart(p, 'load'); await p.context().close();
  }

  if (want('xenon')) {
    const [span] = said('physics.html, xenon', PHYS, /XENON[^<]*? (\d+) HOURS/);
    const p = await sim('&dev=1'); await traces(p, ['xenon', 'decay']);
    await cmd(p, { action: 'scram' }); await p.waitForTimeout(3000);
    let top = 0, at = 0; await ride(p, 20, '60×'); await ride(p, span * 60, '3600×', (r) => { if (r.xenon > top) { top = r.xenon; at = r.min; } });
    await windowOf(p, span + 'h');   // before anything changes the speed: the widths on offer follow it
    await p.evaluate(() => RD.__dev.service().stop()); await p.waitForTimeout(800); const r = await read(p);
    console.log('xenon        ', JSON.stringify(r), 'peak ' + top.toFixed(0) + ' % at ' + (at / 60).toFixed(1) + ' h');
    await keep(p, 'xenon'); await chart(p, 'xenon'); await p.context().close();
  }

  if (want('relief')) {
    const [lvl, inv, min] = said('physics.html, relief', PHYS, /READS (\d+) %[^<]*? (\d+) % OF ITS WATER[^<]*? (\d+) MIN/);
    const p = await sim('&dev=1', true);   // the phone layout leaves the pressurizer clear of cards
    await cmd(p, { action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }); await cmd(p, { action: 'open_porv_manual' });
    await ride(p, 5.5, '5×'); await cmd(p, { action: 'set_hpi', active: false });
    await ride(p, min, '10×'); await speed(p, '1×'); await p.waitForTimeout(500);
    const r = await read(p); console.log('relief       ', JSON.stringify(r)); await keep(p, 'relief');
    if (!near(r.pzr, lvl, 1.5) || !near(r.inventory, inv, 1.5)) throw new Error('the caption says ' + lvl + ' % and ' + inv + ' %; the plant reads ' + JSON.stringify(r));
    await wide(await clip(p, 172.6, 411, 281.5, 613, 3.4), 'relief.webp', 720, 0.86); await p.context().close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
