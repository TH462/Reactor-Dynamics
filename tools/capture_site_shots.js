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
 *   strip   strip.webp, strip_m.webp               index.html FIG. 3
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
    return { min: t.sim_time_s / 60, power: i.power_range, mwe: i.mwe_output, tavg_f: i.tavg * 1.8 + 32, psi: i.primary_pressure * 145.0377, pzr: i.pzr_level, inventory: t.core_inventory_pct, xenon: t.xenon_pct_eq, scrammed: t.scrammed }; });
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
    /* A phone: the vessel at more than twice that size. The cards and readings beside it would be cut, so all but the
       hot-leg reading are left out of this picture. */
    const left = await p.evaluate(() => [...document.querySelectorAll('.pv-over > *')].filter((e) => {
      const hot = e.matches('.pv-read') && /^Hot/.test(e.textContent.trim()); if (!hot) e.style.visibility = 'hidden'; return hot; }).length);
    if (left !== 1) throw new Error('the hot-leg reading was not found beside the vessel');
    const vessel = await clip(p, 4, 538, 173, 721, 3.5); await p.context().close();
    for (const w of [2120, 1400, 860]) await wide(loop, 'loop_' + w + '.webp', w, 0.86);
    await wide(vessel, 'reactor.webp', 1180, 0.82);
    await encode(loop, { file: 'site/hero.png', w: 1915, h: 1045, type: 'image/png', ground: '#0A0D13' });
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

  /* Strip charts. Two sizes of the same recording: the chart is laid out again, not scaled, so a phone can read it.
   * The simulator counts its time axis back from now. The axis here counts from the left edge, in minutes or hours,
   * and "% eq" (percent of the equilibrium at full power) reads "% of normal". The traces and readings are untouched. */
  async function chart(p, name, o) {
    await p.evaluate(() => RD.__dev.service().stop());
    for (const [file, w, h] of [[name, o.w, o.h], [name + '_m', 380, o.hm]]) {
      await p.evaluate(({ w, h }) => { let t = document.getElementById('siteShot'); if (!t) { t = document.createElement('style'); t.id = 'siteShot'; document.head.appendChild(t); }
        t.textContent = '.strip-chart{position:fixed!important;left:0;top:0;width:' + w + 'px!important;height:' + h + 'px!important;max-width:none!important;z-index:9999;background:#06090B}.strip-chart .chart-head{display:none!important}.chart-xaxis{font-size:12px!important}.lane-value .lv-n{white-space:nowrap}'; window.dispatchEvent(new Event('resize')); }, { w, h });
      await p.waitForTimeout(1200);
      const seen = await p.evaluate(({ span, unit }) => { RD.__dev.drawChart();
        const x = document.getElementById('chartXAxis'), was = x.children[0].textContent, step = span % 5 ? 3 : 6;
        const tr = [...document.querySelectorAll('.strip-chart svg path, .strip-chart svg polyline')].map((e) => e.getBoundingClientRect()).sort((a, b) => b.width - a.width)[0], box = x.getBoundingClientRect();
        x.style.cssText = 'display:block;position:relative;height:16px;padding:0;margin:0'; x.innerHTML = '';
        for (let v = 0; v <= span; v += step) { const e = document.createElement('span'); e.textContent = v + (v === span ? ' ' + unit : '');   // each number under its own time
          e.style.cssText = 'position:absolute;transform:translateX(' + (v === 0 ? '0' : v === span ? '-100%' : '-50%') + ');left:' + (tr.left + tr.width * v / span - box.left) + 'px'; x.appendChild(e); }
        document.querySelectorAll('.lane-rng').forEach((e) => { e.textContent = e.textContent.replace(/% eq/g, '%'); });
        document.querySelectorAll('.lv-n').forEach((e) => { e.textContent = e.textContent.replace('% eq', '% of normal'); });
        return { was, left: tr.left, width: tr.width, foot: document.getElementById('soeRibbon').getBoundingClientRect().top }; }, o);   // the event ribbon is left out
      if (o.marks) console.log(file + ', events at ' + o.marks.map((m) => ((seen.left + seen.width * m / o.span) / w * 100).toFixed(1) + ' %').join(', ') + ' of the width');
      if (/:/.test(seen.was)) { const [hh, mm] = seen.was.replace(/[^\d:]/g, '').split(':').map(Number);
      if (hh * 60 + mm !== o.span * (o.unit === 'h' ? 60 : 1)) throw new Error('the axis starts at ' + seen.was + ', not ' + o.span + ' ' + o.unit); }
      await wide(await clip(p, 0, 0, w, Math.floor(seen.foot), 1), file + '.webp', w * 2, 0.9);
    }
  }
  const traces = (p, ids) => p.evaluate((ids) => { RD.__dev.chart().series.forEach((k) => RD.__dev.setSeries(k, false)); ids.forEach((k) => RD.__dev.setSeries(k, true)); }, ids);
  const windowOf = (p, label) => p.evaluate((label) => { const all = [...document.querySelectorAll('#graphWindow [data-win]')], x = all.find((e) => e.textContent.trim() === label);
    if (!x) throw new Error('no ' + label + ' on the chart: ' + all.map((e) => e.textContent.trim()).join(' ')); x.click(); }, label);

  const extremes = (id) => (o, r) => { const v = r[id]; if (o.hi === undefined || v > o.hi) { o.hi = v; o.hiAt = r.min; } if (o.lo === undefined || v < o.lo) { o.lo = v; o.loAt = r.min; } };
  const f1 = (o) => 'low ' + o.lo.toFixed(1) + ' at ' + o.loAt.toFixed(1) + ' min, high ' + o.hi.toFixed(1) + ' at ' + o.hiAt.toFixed(1) + ' min';

  if (want('strip')) {   // the run the home page describes, on the board's own LOAD box and rod steps
    const [a, b1, out, c1, inn] = said('FIG. 3, the paragraph', HOME, /load (\d+)&rarr;(\d+) MWe, rods out (\d+) steps, load \d+&rarr;(\d+) MWe, rods in (\d+) steps/);
    const [fall] = said('FIG. 3, Tavg', HOME, /\(Tavg\) falls (\d+) °F/), [psi] = said('FIG. 3, pressure', HOME, /Pressure reaches (\d+) psi/), [climb] = said('FIG. 3, heading', HOME, /reactor power climbs (\d+) points/);
    const [span, pct] = said('FIG. 3', HOME, /STRIP CHART, (\d+) MIN FROM (\d+) % POWER/), AT = [1, 9, 14, 25];   // minutes of the four events; the chart starts one minute into the run
    const p = await sim('&dev=1'); await p.evaluate((ic) => RD.__dev.switchEngine('pwr2', ic), pct + '_percent'); await p.waitForTimeout(1500);
    if (await p.isVisible('#missionClose')) await p.click('#missionClose');
    await traces(p, ['power', 'tavg', 'pressure', 'mwe']);
    let r = await read(p); if (!near(r.mwe, a, 1) || r.min > AT[0]) throw new Error('the plant starts at ' + JSON.stringify(r));
    const load = async (v) => { await p.fill(LOAD_INPUT, String(v)); await p.press(LOAD_INPUT, 'Enter'); }, rods = (n) => cmd(p, { action: 'rod_nudge', group_id: 'control_bank', steps: n });
    const T = {}, P = {}, W = {}, t = extremes('tavg_f'), q = extremes('psi'), pw = extremes('power');
    await ride(p, 1 + AT[0], '10×'); await load(b1); console.log('strip, 1     ', JSON.stringify(await read(p)));
    await ride(p, 1 + AT[1], '10×', (r) => { t(T, r); pw(W, r); }); console.log('strip, 2     ', JSON.stringify(await read(p))); await rods(out);
    await ride(p, 1 + AT[2], '10×'); console.log('strip, 3     ', JSON.stringify(await read(p))); await load(c1);
    await ride(p, 1 + AT[3], '10×', (r) => q(P, r)); console.log('strip, 4     ', JSON.stringify(await read(p))); await rods(-inn);
    await ride(p, 1 + span, '10×'); await speed(p, '1×'); r = await read(p); console.log('strip, end   ', JSON.stringify(r));
    console.log('strip         Tavg ' + f1(T) + '; pressure while unloading ' + f1(P) + '; power ' + f1(W));
    if (!near(T.hi - T.lo, fall, 1) || !near(P.hi, psi, 2.5) || !near(W.hi - W.lo, climb, 1.5)) throw new Error('the home page says ' + fall + ' °F, ' + psi + ' psi, ' + climb + ' points; see the line above');
    await windowOf(p, span + 'm'); await keep(p, 'strip'); await chart(p, 'strip', { w: 960, h: 470, hm: 440, span, unit: 'min', marks: AT });
    await p.context().close();
  }

  if (want('load')) {   // the cut is made at the left edge of the chart
    const [from, to] = said('physics.html, load', PHYS, /CUT FROM (\d+) TO (\d+) MWe/), [span] = said('physics.html, load', PHYS, /MWe[^<]*?(\d+) MIN/);
    const [t0, t6, t30] = said('physics.html, water', PHYS, /warms from (\d+) °F[^<]*? to about (\d+) °F[^<]*?falls back to about (\d+) °F/);
    const p = await sim('&dev=1'); await traces(p, ['mwe', 'power', 'tavg']);
    let r = await read(p); if (!near(r.mwe, from, 1)) throw new Error('the chart says a cut from ' + from + ' MWe; the plant starts at ' + r.mwe);
    await ride(p, 1, '10×'); const cut = await read(p);
    await p.fill(LOAD_INPUT, String(to)); await p.press(LOAD_INPUT, 'Enter');
    const T = {}; await ride(p, cut.min + 6.2, '10×', (r) => extremes('tavg_f')(T, r)); r = await read(p); console.log('load, 6 min  ', JSON.stringify(r)); const six = r.tavg_f;
    await ride(p, cut.min + span, '10×', (r) => extremes('tavg_f')(T, r)); await speed(p, '1×'); await p.waitForTimeout(300);
    r = await read(p); console.log('load, after  ', JSON.stringify(r), 'Tavg ' + f1(T)); steady(r, to);
    if (!near(cut.tavg_f, t0, 1) || !near(six, t6, 1) || !near(r.tavg_f, t30, 1)) throw new Error('the page says ' + [t0, t6, t30] + ' °F; the plant read ' + [cut.tavg_f, six, r.tavg_f]);
    await windowOf(p, span + 'm'); await keep(p, 'load'); await chart(p, 'load', { w: 720, h: 330, hm: 360, span, unit: 'min' }); await p.context().close();
  }

  if (want('xenon')) {
    const [span] = said('physics.html, xenon', PHYS, /XENON[^<]*? (\d+) HOURS/);
    const p = await sim('&dev=1'); await traces(p, ['xenon', 'decay']);
    await cmd(p, { action: 'scram' }); await p.waitForTimeout(3000);
    let top = 0, at = 0; await ride(p, 20, '60×'); await ride(p, span * 60 - 25, '3600×', (r) => { if (r.xenon > top) { top = r.xenon; at = r.min; } }); await ride(p, span * 60, '60×');
    await windowOf(p, span + 'h');   // before anything changes the speed: the widths on offer follow it
    await p.waitForTimeout(300); const r = await read(p);
    console.log('xenon        ', JSON.stringify(r), 'peak ' + top.toFixed(0) + ' % at ' + (at / 60).toFixed(1) + ' h');
    await keep(p, 'xenon'); await chart(p, 'xenon', { w: 720, h: 330, hm: 360, span, unit: 'h' }); await p.context().close();
  }

  if (want('relief')) {
    const [lvl, inv] = said('physics.html, relief', PHYS, /READS (\d+) % WITH (\d+) % OF THE WATER/), [min] = said('physics.html, relief', PHYS, /After (\d+) minutes its gauge still reads/);
    const p = await sim('&dev=1', true);   // the phone layout leaves the pressurizer clear of cards
    await cmd(p, { action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }); await cmd(p, { action: 'open_porv_manual' });
    await p.waitForTimeout(2500); await cmd(p, { action: 'close_porv' });   // the hand-operated valve is a second one: left open it adds its own flow (manual 4.2.3)
    await ride(p, 5.5, '5×'); await cmd(p, { action: 'set_hpi', active: false });
    await ride(p, min, '60×'); await speed(p, '1×'); await p.waitForTimeout(500);
    const r = await read(p); console.log('relief       ', JSON.stringify(r)); await keep(p, 'relief');
    if (!near(r.pzr, lvl, 1.5) || !near(r.inventory, inv, 1.5)) throw new Error('the caption says ' + lvl + ' % and ' + inv + ' %; the plant reads ' + JSON.stringify(r));
    await wide(await clip(p, 172.6, 411, 281.5, 613, 3.4), 'relief.webp', 720, 0.86); await p.context().close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
