/* node tools/nss_page_pictures.js <savannah_side.js>: the color side view at the top of ns-savannah.html into site/shots (needs playwright-core).
 * savannah_side.js: Blueprint/nss_ship, our drawing after HAER DC-64 sheet 2. The other pictures of that page and all of nss-booklet.html's: Blueprint/nss_booklet/build.js --site.
 * Every name starts with nss-: site/build_site.js keeps those files out of the public build. */
'use strict';
const { chromium } = require('playwright-core'), fs = require('fs'), path = require('path'), OUT = path.join(__dirname, '..', 'site', 'shots');
const SIDE = process.argv[2]; if (!SIDE) { console.error('usage: see the head of this file'); process.exit(2); }
require(path.resolve(SIDE));
const WL = globalThis.Savannah.WL, VIEW = [70, 158, 1190, 270], wave = (y) => { let d = 'M70 ' + y; for (let x = 70; x < 1260; x += 10) d += 'q2.5 -1.5 5 0t5 0'; return d; };
const svg = (w) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.join(' ')}" width="${w}" height="${Math.round(w * VIEW[3] / VIEW[2])}"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2b4d"/><stop offset="1" stop-color="#1c4a72"/></linearGradient><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b5a78"/><stop offset="1" stop-color="#0d3149"/></linearGradient></defs>` +
  `<rect x="70" y="158" width="1190" height="${WL - 158}" fill="url(#sky)"/><rect x="70" y="${WL}" width="1190" height="${428 - WL}" fill="url(#sea)"/>${globalThis.Savannah.draw({ under: .95 })}<path d="${wave(WL)}" fill="none" stroke="#a9d3e2" stroke-width=".9" opacity=".8"/></svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.setContent('<canvas></canvas>');
  const save = (n, d) => { const f = path.join(OUT, 'nss-' + n + '.webp'); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(path.basename(f), fs.statSync(f).size); };
  const draw = (a) => p.evaluate(async ([src, W, q]) => {
    const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const out = (W) => { let s = c; while (s.width > W * 2) { const t = document.createElement('canvas'); t.width = s.width >> 1; t.height = s.height >> 1; const e = t.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(s, 0, 0, t.width, t.height); s = t; } const t = document.createElement('canvas'); t.width = W; t.height = Math.round(W * i.height / i.width); const e = t.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(s, 0, 0, t.width, t.height); return t.toDataURL('image/webp', q); };
    return [out(W), W, Math.round(W * i.height / i.width)];
  }, a);
  fs.writeFileSync(path.join(OUT, 'nss-side.svg'), svg(1600));
  for (const w of [1600, 2400]) { const r = await draw(['data:image/svg+xml;base64,' + Buffer.from(svg(w)).toString('base64'), w, .86]); save('side_' + w, r[0]); console.log(r[1] + ' x ' + r[2]); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
