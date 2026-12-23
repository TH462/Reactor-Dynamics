/* capture_site_shots.js - retake the website's pictures of the simulator.
 *
 *   node tools/capture_site_shots.js [--shell=/abs/path/ui/shell.html] [--full=/dir]
 *
 * Writes site/shots/ (WebP, made by the browser itself, so no image tool is needed) and
 * site/hero.png, the link-preview card (1915 x 1045: test/run_site_meta.js checks the size every
 * page declares). --shell photographs another tree's simulator without touching it. --full keeps
 * full-window PNGs, for looking at what the plant was doing.
 *
 * The captions on the pages state what the board reads. This script REFUSES to write a picture
 * whose readings do not match them: change one, change the other.
 *   FIG. 1  "at 70 % power, after a load cut from 100 MWe"
 *   FIG. 2  "Step 1 of 14"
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
const VIEW = { width: 1600, height: 900 };
const LOAD_INPUT = '[data-item="imro8rmka2y"] input';   // Turbine-Generator card, LOAD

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
      return c.toDataURL(o.type, o.q);
    }, { src: 'data:image/png;base64,' + png.toString('base64'), o });
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(ROOT, o.file), buf);
    console.log(o.file.padEnd(32) + (o.w + ' x ' + o.h).padEnd(14) + (buf.length / 1024).toFixed(0) + ' KB');
  }
  async function sim(query) {
    const p = await b.newPage({ viewport: VIEW, deviceScaleFactor: 2 });
    await p.goto(SHELL + '?engine=pwr2' + query);
    await p.waitForSelector(LOAD_INPUT);
    await p.addStyleTag({ content: '.logo-test{display:none!important}' });   // the test-build mark
    return p;
  }
  const size = (png) => ({ w: png.readUInt32BE(16), h: png.readUInt32BE(20) });
  fs.mkdirSync(OUT, { recursive: true });

  /* ---- FIG. 1: cut the load from 100 to 70 MWe and wait for the plant to get there ---- */
  const p = await sim('&dev=1');
  if (await p.isVisible('#missionClose')) await p.click('#missionClose');
  const speed = (t) => p.evaluate((t) => { [...document.querySelectorAll('.sim-controls button')].find((x) => x.textContent.trim() === t).click(); }, t);
  const read = () => p.evaluate(() => { const s = RD.__dev.service().assembleSnapshot();
    return { power: s.instruments.power_range, mwe: s.instruments.mwe_output, min: s.true_state.sim_time_s / 60 }; });
  console.log('before the cut ', JSON.stringify(await read()));
  await p.fill(LOAD_INPUT, '70'); await p.press(LOAD_INPUT, 'Enter');
  await speed('60×');
  let r;
  for (let i = 0; i < 120; i++) {
    await p.waitForTimeout(500); r = await read();
    if (Math.abs(r.power - 70) < 1 && Math.abs(r.mwe - 70) < 1) break;
  }
  await speed('1×'); await p.waitForTimeout(1500);
  r = await read(); console.log('at the picture ', JSON.stringify(r));
  if (!(Math.abs(r.power - 70) < 1.5 && Math.abs(r.mwe - 70) < 1.5)) throw new Error('FIG. 1 says 70 % power; the board does not');
  await p.mouse.move(800, 895);
  const board = await (await p.$('.main-area')).screenshot();
  if (FULL) { await p.screenshot({ path: path.join(FULL, 'sim_board_window.png') }); fs.writeFileSync(path.join(FULL, 'sim_board.png'), board); }
  const S = size(board);
  for (const w of [2120, 1400, 860]) {
    await encode(board, { file: 'site/shots/board_' + w + '.webp', w, h: Math.round(w * S.h / S.w), type: 'image/webp', q: 0.86 });
  }
  // Phone: the pressurizer and the steam generator, close enough to read.
  const crop = { x: S.w * 0.325, y: S.h * 0.25, w: S.w * 0.335, h: S.w * 0.335 / 1.6 };
  await encode(board, { file: 'site/shots/board_close.webp', w: 1000, h: 625, crop, type: 'image/webp', q: 0.84 });
  await encode(board, { file: 'site/hero.png', w: 1915, h: 1045, type: 'image/png' });
  await p.close();

  /* ---- FIG. 2: step 1 of Startup Part 1, as it opens ---- */
  const q = await sim('&mmode=walkthroughs');
  await q.evaluate(() => { [...document.querySelectorAll('#missionOverlay button')].find((x) => /Start/.test(x.textContent)).click(); });
  await q.waitForTimeout(4000);
  const col = await q.$('.right-col');
  const text = await col.innerText();
  if (!/STEP 1 OF 14/i.test(text) || !/Startup Part 1/.test(text)) throw new Error('FIG. 2 says step 1 of 14 of Startup Part 1; the panel reads:\n' + text.slice(0, 400));
  const panel = await col.screenshot();
  if (FULL) { await q.screenshot({ path: path.join(FULL, 'sim_step_window.png') }); fs.writeFileSync(path.join(FULL, 'sim_step.png'), panel); }
  const box = await col.boundingBox();
  const top = await q.evaluate(() => {   // the step card's own title line, just above the step
    const w = document.createTreeWalker(document.querySelector('.right-col'), NodeFilter.SHOW_TEXT); let y = null;
    while (w.nextNode()) if (/^\s*Startup Part 1\b/.test(w.currentNode.data)) {
      const g = document.createRange(); g.selectNode(w.currentNode); const r = g.getBoundingClientRect(); if (r.height) y = r.top; }
    return y; });
  const P = size(panel), y = Math.max(0, (top - box.y - 8) * 2);
  await encode(panel, { file: 'site/shots/step.webp', w: 800, h: 904, crop: { x: 0, y, w: P.w, h: P.w * 1.13 }, type: 'image/webp', q: 0.86 });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
