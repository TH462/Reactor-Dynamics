/* capture_site_shots.js - retake the website's pictures of the simulator.
 *
 *   node tools/capture_site_shots.js [--shell=/abs/path/ui/shell.html] [--full=/dir]
 *
 * Writes site/shots/ (WebP, made by the browser itself, so no image tool is needed) and
 * site/hero.png, the link-preview card (1915 x 1045: test/run_site_meta.js checks the size every
 * page declares). --shell photographs another tree's simulator without touching it. --full keeps
 * full-window PNGs, for looking at what the plant was doing.
 *
 * THE PAGES SAY WHAT THE PICTURES MUST SHOW. The script reads the captions ("AT 70 % POWER, AFTER A
 * LOAD CUT FROM 100 MWe", "STEP 1 OF 14"), drives the plant to them, compares them with the board's
 * own readings, and writes nothing at all if anything differs. No reading is typed here.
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

/* Every caption that quotes a reading, on every page that shows a picture made here. */
const PAGES = ['index.html', 'about.html', 'physics.html'];
const html = PAGES.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
function agreed(what, found) {
  const kinds = [...new Set(found.map((x) => x[1]))];
  if (kinds.length !== 1) throw new Error(what + ': the pages must state it once and alike, they say ' + (JSON.stringify(found) || 'nothing'));
  return kinds[0].split('/').map(Number);
}
const boardCaps = [];
html.forEach(([f, s]) => {
  const caps = (s.match(/<figcaption[\s\S]*?<\/figcaption>/g) || []).join(' ').split(/(?=FIG\. )/).filter((c) => /BOARD/.test(c));
  if (!caps.length) throw new Error(f + ' has no caption for the board');
  caps.forEach((c) => { const m = /AT (\d+) % POWER, AFTER A LOAD CUT FROM (\d+) MWe/.exec(c); boardCaps.push([f, m ? m[1] + '/' + m[2] : 'no reading in: ' + c.slice(0, 80)]); });
});
const [PCT, FROM] = agreed('FIG. 1', boardCaps);
const stepCaps = [...html[0][1].matchAll(/STEP (\d+) OF (\d+)/g)].map((m) => ['index.html', m[1] + '/' + m[2]]);
const [STEP, STEPS] = agreed('FIG. 2', stepCaps);
const altStep = /alt="[^"]*\bat step (\d+) of (Startup Part \d)/.exec(html[0][1]);
if (!altStep || +altStep[1] !== STEP) throw new Error('FIG. 2: the alt text and the caption name different steps');
const LEG = altStep[2];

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
  const near = (a, b, tol) => Math.abs(a - b) < tol;

  /* ---- FIG. 1: cut the load as the caption says and wait for the plant to get there (100 MWe is 100 %) ---- */
  const p = await sim('&dev=1');
  if (await p.isVisible('#missionClose')) await p.click('#missionClose');
  const speed = (t) => p.evaluate((t) => { [...document.querySelectorAll('.sim-controls button')].find((x) => x.textContent.trim() === t).click(); }, t);
  const read = () => p.evaluate(() => { const s = RD.__dev.service().assembleSnapshot();
    return { power: s.instruments.power_range, mwe: s.instruments.mwe_output, min: s.true_state.sim_time_s / 60 }; });
  let r = await read(); console.log('before the cut ', JSON.stringify(r));
  if (!near(r.mwe, FROM, 1)) throw new Error('FIG. 1 says a cut from ' + FROM + ' MWe; the board starts at ' + r.mwe.toFixed(1));
  await p.fill(LOAD_INPUT, String(PCT)); await p.press(LOAD_INPUT, 'Enter');
  await speed('60×');
  for (let i = 0; i < 120; i++) {
    await p.waitForTimeout(500); r = await read();
    if (near(r.power, PCT, 1) && near(r.mwe, PCT, 1)) break;
  }
  await speed('1×'); await p.waitForTimeout(1500);
  r = await read(); console.log('at the picture ', JSON.stringify(r));
  if (!near(r.power, PCT, 1.5) || !near(r.mwe, PCT, 1.5)) throw new Error('FIG. 1 says ' + PCT + ' % power; the board reads ' + r.power.toFixed(1) + ' % and ' + r.mwe.toFixed(1) + ' MWe');
  await p.mouse.move(800, 895);
  const board = await (await p.$('.main-area')).screenshot();
  if (FULL) { await p.screenshot({ path: path.join(FULL, 'sim_board_window.png') }); fs.writeFileSync(path.join(FULL, 'sim_board.png'), board); }
  // Phone: the pressurizer and the steam generator, sized so no label is cut. Drawn again at twice the scale.
  const box1 = await (await p.$('.main-area')).boundingBox(), k = box1.width / 1060;
  const clip = { x: box1.x + 370.5 * k, y: box1.y + 161 * k, width: 260 * k, height: 208 * k, scale: 2 };
  const close = Buffer.from((await (await p.context().newCDPSession(p)).send('Page.captureScreenshot', { format: 'png', clip })).data, 'base64');
  await p.close();

  /* ---- FIG. 2: step 1 of Startup Part 1, as it opens ---- */
  const q = await sim('&mmode=walkthroughs');
  await q.evaluate(() => { [...document.querySelectorAll('#missionOverlay button')].find((x) => /Start/.test(x.textContent)).click(); });
  await q.waitForTimeout(4000);
  const col = await q.$('.right-col');
  const text = await col.innerText(), at = /step (\d+) of (\d+)/i.exec(text);
  if (!at || +at[1] !== STEP || +at[2] !== STEPS || text.indexOf(LEG) < 0) throw new Error('FIG. 2 says step ' + STEP + ' of ' + STEPS + ' of ' + LEG + '; the panel says ' + (at ? at[0] : 'no step') + ':\n' + text.slice(0, 300));
  const panel = await col.screenshot();
  if (FULL) { await q.screenshot({ path: path.join(FULL, 'sim_step_window.png') }); fs.writeFileSync(path.join(FULL, 'sim_step.png'), panel); }
  const box = await col.boundingBox();
  const top = await q.evaluate((leg) => {   // the step card's own title line, just above the step
    const w = document.createTreeWalker(document.querySelector('.right-col'), NodeFilter.SHOW_TEXT); let y = null;
    while (w.nextNode()) if (w.currentNode.data.trim().indexOf(leg) === 0) {
      const g = document.createRange(); g.selectNode(w.currentNode); const r = g.getBoundingClientRect(); if (r.height) y = r.top; }
    return y; }, LEG);
  const P = size(panel), y = Math.max(0, (top - box.y - 8) * 2);

  /* ---- every reading matched: write them all ---- */
  const S = size(board);
  for (const w of [2120, 1400, 860]) {
    await encode(board, { file: 'site/shots/board_' + w + '.webp', w, h: Math.round(w * S.h / S.w), type: 'image/webp', q: 0.86 });
  }
  await encode(close, { file: 'site/shots/board_close.webp', w: 1000, h: 800, type: 'image/webp', q: 0.84 });
  await encode(board, { file: 'site/hero.png', w: 1915, h: 1045, type: 'image/png' });
  await encode(panel, { file: 'site/shots/step.webp', w: 800, h: 904, crop: { x: 0, y, w: P.w, h: P.w * 1.13 }, type: 'image/webp', q: 0.86 });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
