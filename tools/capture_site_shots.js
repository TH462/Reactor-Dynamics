/* capture_site_shots.js - retake the website's pictures of the simulator.
 *
 *   node tools/capture_site_shots.js [--shell=/abs/path/ui/shell.html] [--full=/dir] [--only=hero,board,...]
 *
 * Writes site/shots/ (WebP, made by the browser itself, so no image tool is needed) and
 * site/hero.png, the link-preview card (1915 x 1045: test/run_site_meta.js checks the size every
 * page declares). --shell photographs another tree's simulator without touching it. --full keeps
 * full-window PNGs, for looking at what the plant was doing. --only takes some of the pictures:
 *   hero    loop_*.webp, reactor.webp, hero.png    index.html FIG. 1 and the link preview
 *   board   board_*.webp                           index.html FIG. 5
 *   turbine turbine.webp                           about.html, index.html FIG. 2
 *   cut     the chart inside physics.html
 *   loca    loca.webp                              index.html FIG. 4: only the 1.13 board draws the leak, so --shell must name a 1.13 tree
 *   tmi     tmi.webp                               index.html FIG. 3
 *
 * THE PAGES SAY WHAT THE PICTURES MUST SHOW. The script reads the captions ("AT 70 % POWER, AFTER A
 * LOAD CUT FROM 100 MWe", "AFTER 1 H 50 MIN PART OF THE CORE HAS MELTED"), drives the plant to them, compares them with the board's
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
const HOME = page('index.html'), ABOUT = page('about.html');
function said(what, html, re) {
  const all = [...html.matchAll(new RegExp(re.source, 'g'))].map((m) => m.slice(1).map(Number).join('/'));
  if (new Set(all).size !== 1) throw new Error(what + ': the page must state it once and alike, it says ' + (all.join(' and ') || 'nothing'));
  return all[0].split('/').map(Number);
}

(async () => {
  const b = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const studio = await b.newPage();   // crops, scales and encodes
  async function encode(png, o) {
    const url = await studio.evaluate(async ({ src, o }) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: o.w, height: o.h });
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.fillStyle = o.ground || '#06090B'; g.fillRect(0, 0, o.w, o.h);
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
    return { min: t.sim_time_s / 60, power: i.power_range, mwe: i.mwe_output, tavg_f: i.tavg * 1.8 + 32, psi: i.primary_pressure * 145.0377, flow: i.rcs_flow, hot_f: i.thot * 1.8 + 32, cold_f: i.tcold * 1.8 + 32, xenon: t.xenon_pct_eq, scrammed: t.scrammed }; });
  async function until(p, what, ok, s) {
    let r; for (let i = 0; i < s * 2; i++) { r = await read(p); if (ok(r)) return r; await p.waitForTimeout(500); }
    throw new Error(what + ' did not happen in ' + s + ' s: ' + JSON.stringify(r));
  }
  /* Runs the plant to a plant time without waiting for the clock: the same service, stepped by hand, so a slow
   * computer gives the same picture. The speed only sets how much plant time one step covers. */
  async function ride(p, min, rate, seen) {
    await speed(p, rate);
    for (;;) {
      const r = await p.evaluate(([min, fine]) => { const s = RD.__dev.service(), stop = Math.min(min * 60, fine ? s.simTime + 5 : Infinity); let n = 0, t0 = performance.now(); while (s.simTime < stop && performance.now() - t0 < 400) { s.advanceCycles(1); n++; } return { min: s.simTime / 60, ...(() => { const n = s.assembleSnapshot(), i = n.instruments; return { xenon: n.true_state.xenon_pct_eq, power: i.power_range, tavg_f: i.tavg * 1.8 + 32, psi: i.primary_pressure * 145.0377 }; })() }; }, [min, !!seen && rate !== '3600×']);   // a watched ride is read every 5 plant-seconds
      if (seen) seen(r); if (r.min >= min) return; await p.waitForTimeout(seen ? 5 : 30);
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
    const p = await sim('&dev=1', true); await p.waitForTimeout(12000);
    const r = await read(p); console.log('hero         ', JSON.stringify(r)); steady(r, pct);
    /* Wide screens: from just above the relief valve and the cards to just below the vessel, the full width of the phone. */
    const loop = await clip(p, 0, 410.5, 393, 725, 2.7); await keep(p, 'loop');
    /* A phone: the vessel at more than twice that size, in the middle, with nothing beside it (owner, 2026-12-24: "remove the hot
       indication from the image"). */
    await p.evaluate(() => document.querySelectorAll('.pv-over > *').forEach((e) => { e.style.visibility = 'hidden'; }));
    const vessel = await clip(p, 4, 538, 156, 721, 3.9); await p.context().close();
    for (const w of [2120, 1400, 860]) await wide(loop, 'loop_' + w + '.webp', w, 0.86);
    await wide(vessel, 'reactor.webp', 1180, 0.82);
    await encode(loop, { file: 'site/hero.png', w: 1915, h: 1045, type: 'image/png', ground: '#0A0D13' });
  }

  if (want('board')) {   // cut the load as the caption says and wait for the plant to get there (100 MWe is 100 %)
    const [pct, from] = said('FIG. 5', HOME, /BOARD AT (\d+) % POWER, AFTER A LOAD CUT FROM (\d+) MWe/);
    const p = await sim('&dev=1'); let r = await read(p);
    if (!near(r.mwe, from, 1)) throw new Error('FIG. 5 says a cut from ' + from + ' MWe; the board starts at ' + r.mwe.toFixed(1));
    await p.fill(LOAD_INPUT, String(pct)); await p.press(LOAD_INPUT, 'Enter'); await speed(p, '60×');
    await until(p, 'FIG. 5', (r) => near(r.power, pct, 1) && near(r.mwe, pct, 1), 90);
    await speed(p, '1×'); await p.waitForTimeout(1500);
    r = await read(p); console.log('board        ', JSON.stringify(r)); steady(r, pct);
    await p.mouse.move(800, 895);
    const board = await (await p.$('.main-area')).screenshot(); await keep(p, 'board'); await p.context().close();
    for (const w of [2120, 1400, 860]) await wide(board, 'board_' + w + '.webp', w, 0.86);
  }

  if (want('tmi')) {   // the accident with the crew's own actions (the route of test/run_start_tmi2.js) and the injection back on at the time the accident page's caption says
    const [H, M] = said('FIG. 3', HOME, /AFTER (\d+) H (\d+) MIN PART OF THE CORE HAS MELTED/), end = (H * 60 + M) * 60;
    const [H1, M1, BH, BM] = said('the accident page', page('three-mile-island-simulator.html'), /THE CORE AFTER (\d+) H (\d+) MIN, WITH THE LEAK STILL OPEN AND THE EMERGENCY WATER BACK ON SINCE (\d+) H (\d+) MIN/), back = (BH * 60 + BM) * 60;
    if (H1 !== H || M1 !== M) throw new Error('the two pages give the picture two times');
    const p = await sim('&dev=1&mmode=accidents');
    await p.waitForSelector('[data-mscenario="three_mile_island"]'); await p.click('[data-mscenario="three_mile_island"]');
    await p.waitForSelector('.sl-start'); await p.waitForTimeout(700); await p.click('.sl-start'); await p.waitForTimeout(300); await speed(p, '60×');
    let r = { t: 0 };
    await p.evaluate((back) => { window.__t0 = RD.__dev.service().simTime; window.__ev = [[480, { action: 'set_hpi', active: false }], [4380, { action: 'set_rcp', running: false }], [back, { action: 'set_hpi', active: true }]]; }, back);
    while (r.t < end) {
      r = await p.evaluate((end) => { const s = RD.__dev.service(), q = performance.now(), t = () => s.simTime - window.__t0;
        while (performance.now() - q < 400 && t() < end) { while (window.__ev.length && t() >= window.__ev[0][0]) s.handleCommand(window.__ev.shift()[1]); s.advanceCycles(1); }
        const T = s.assembleSnapshot().true_state; return { t: t(), melted: T.melted, damaged: T.fuel_damaged, uncovered: T.core_uncovered_frac }; }, end);
      await p.waitForTimeout(20);
    }
    console.log('tmi          ', JSON.stringify(r));
    if (r.melted !== false || r.damaged !== true || !(r.uncovered < 0.95)) throw new Error('FIG. 3 says part of the core has melted, with water around it; the plant says no');
    await p.waitForTimeout(1500); await keep(p, 'tmi');
    /* The vessel alone (owner, 2026-12-29: "For the melted core use a closeup of just the reactor."). */
    // The neighbours in the crop (an accumulator, a valve, two readings) would be cut in half, so they are left out.
    await p.evaluate(() => document.querySelectorAll('[data-item]').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width < 700 && !e.contains(document.querySelector('[data-item="reactorVessel"]')) && e.dataset.item !== 'reactorVessel') e.style.visibility = 'hidden'; }));
    const core = await clip(p, 194, 338, 324, 550, 6); await p.context().close(); await wide(core, 'tmi.webp', 780, 0.86);
  }

  if (want('loca')) {   // free play at full power, the pipe break at its largest (3.1 in2, 20 cm2), as the hole opens (owner, 2027-01-01: "Use the LOCA so it shows steam coming out of the pipe in that picture.")
    said('FIG. 4', HOME, /FIG\. (4)\. TWO SECONDS AFTER A PIPE BREAK, ON THE NEW DIAGRAM/);
    const p = await sim('&dev=1&board=new', false, { width: 1863, height: 998 });
    const r = await p.evaluate(() => { const s = RD.__dev.service(), t0 = s.simTime; s.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); while (s.simTime - t0 < 2) s.advanceCycles(1); return { t: s.simTime - t0 }; });
    await p.waitForTimeout(200); console.log('loca         ', JSON.stringify(r)); await keep(p, 'loca');
    if (!await p.evaluate(() => !!document.querySelector('[data-failart="cold-leg"]'))) throw new Error('FIG. 4 shows the leak; this board does not draw it (--shell=<a 1.13 tree>/ui/shell.html)');
    const png = await clip(p, 112, 517, 424, 681, 5); await p.context().close(); await wide(png, 'loca.webp', 1400, 0.86);
  }

  if (want('cut')) {   // physics.html: the two curves, recorded from the plant and written into the page
    const [from, to] = said('the chart', fs.readFileSync(path.join(ROOT, 'physics.html'), 'utf8'), /LOAD CUT FROM (\d+) TO (\d+) MWe/);
    const p = await sim('&dev=1'); await p.fill(LOAD_INPUT, String(to)); await p.press(LOAD_INPUT, 'Enter');
    const D = []; await p.evaluate(() => { window.__t0 = RD.__dev.service().simTime; });
    for (let m = 0; m <= 20; m += 0.5) D.push(await p.evaluate((m) => { const s = RD.__dev.service(); while (s.simTime - window.__t0 < m * 60) s.advanceCycles(1);
      const x = s.assembleSnapshot(); return { m, r: x.true_state.power_pct, t: x.true_state.mwe_output, c: (x.instruments.tavg_c != null ? x.instruments.tavg_c : x.true_state.tavg_c) * 1.8 + 32 }; }, m));
    await p.context().close(); const end = D[D.length - 1]; console.log('cut          ', JSON.stringify(D[0]), JSON.stringify(D[20]), JSON.stringify(end));
    if (!near(D[0].t, from, 1) || !near(end.t, to, 1) || !near(end.r, to, 2)) throw new Error('the plant does not do what the chart says');
    const X = (m) => 40 + m * 14.5, line = (k, y) => D.map((d) => X(d.m).toFixed(1) + ',' + y(d[k]).toFixed(1)).join(' ');
    const P = (v) => 150 - (v - 60) * 2.6, C = (v) => 260 - (v - 575) * 2.8, grid = (y, l) => `<path class="g" d="M40 ${y.toFixed(1)}H330"/><text x="34" y="${(y + 4).toFixed(1)}" text-anchor="end">${l}</text>`;
    const svg = [`<svg viewBox="0 0 400 300" role="img" aria-label="Over 20 minutes the turbine goes from ${from} to ${to} percent, the reactor follows to ${end.r.toFixed(0)} percent, and the coolant warms from ${D[0].c.toFixed(0)} to ${end.c.toFixed(0)} degrees Fahrenheit.">`,
      '<text class="h" x="40" y="22">Power, %</text>', [100, 80, 60].map((v) => grid(P(v), v)).join(''),
      `<polyline class="a" points="${line('t', P)}"/><polyline class="b" points="${line('r', P)}"/>`,
      '<path class="a" d="M150 18h18"/><text x="173" y="22">Turbine</text><path class="b" d="M245 18h18"/><text x="268" y="22">Reactor</text>',
      '<text class="h" x="40" y="180">Coolant, °F</text>', [595, 585, 575].map((v) => grid(C(v), v)).join(''), `<polyline class="b" points="${line('c', C)}"/>`,
      `<text x="336" y="${(P(end.r) + 4).toFixed(1)}">${end.r.toFixed(0)} %</text><text x="336" y="${(C(end.c) + 4).toFixed(1)}">${end.c.toFixed(0)} °F</text>`,
      [0, 5, 10, 15, 20].map((m) => `<text x="${X(m)}" y="284" text-anchor="middle">${m}${m === 20 ? ' min' : ''}</text>`).join(''), '</svg>'].join('\n');
    const F = path.join(ROOT, 'physics.html'), h = fs.readFileSync(F, 'utf8'); fs.writeFileSync(F, h.replace(/<svg viewBox="0 0 400 300"[\s\S]*?<\/svg>/, () => svg));
  }

  if (want('turbine')) {
    const [pct] = said('about.html FIG. 1', ABOUT, /TURBINE[^<]* AT (\d+) % POWER/);
    const p = await sim('&dev=1'); await p.waitForTimeout(12000);
    const r = await read(p); console.log('turbine      ', JSON.stringify(r)); steady(r, pct);
    const png = await clip(p, 641, 120.3, 907, 311, 3); await p.context().close();
    await wide(png, 'turbine.webp', 1400, 0.86);
  }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
