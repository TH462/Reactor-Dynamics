/* verify_panel_ui.js — the panel around the diagram (owner, 2026-12-22 restyle). Browser layer.
 *  1 CONTRAST   panel, strip and menu text at 4.5:1 or better on its own ground.
 *  2 CUT-OFF    no channel name or value on Indications is clipped, at 1600x1000 and 1366x768.
 *  3 STEP       the top of BACKGROUND on step 1 of four walkthroughs is no lower than before the restyle.
 *  4 SPEED BAR  the speed buttons do not move when the actual-rate readout appears, widens or goes.
 * Prove a check: node test/verify_panel_ui.js --inject=contrast|cut|step|speed  (must FAIL). */
'use strict';
const path = require('path'), { chromium } = require('playwright-core');
const INJ = (process.argv.find(a => a.indexOf('--inject=') === 0) || '').slice(9);
const CSS = {
  contrast: '.right-col, .bottom-row { --muted: #69757F !important; }',
  cut: '.num-line .nv-true { white-space: nowrap !important; overflow: hidden !important; }',
  step: '#instructorCard .ckl-crit { padding-top: 6px !important; padding-bottom: 6px !important; }',
  speed: '.warp-label { grid-row: 5 !important; } .speed { grid-column: 1 / 3 !important; }'
};
if (INJ && !CSS[INJ]) { console.error('unknown injection ' + INJ); process.exit(2); }
/* Pixels from the window's top to BACKGROUND, legs 1 to 4, measured on 73e432aa (before the restyle), macOS fonts. */
const WHY_TOP = { 1600: [751, 684, 600, 723], 1366: [574, 504, 503, 578] };
let bad = 0, n = 0;
const ck = (name, ok, got) => { n++; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' :: ' + got)); };

const contrast = () => {
  const P = c => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? [m[0], m[1], m[2], 1] : m; };
  const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  const L = c => .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]);
  const mix = (a, b) => [0, 1, 2].map(k => a[k] * a[3] + b[k] * (1 - a[3]));
  const out = []; let seen = 0;
  document.querySelectorAll('.sim-controls *, #toolsCard *, .bottom-row *, .mission-overlay:not([hidden]) .mission-modal *').forEach(e => {
    if (e.closest('svg') || e.closest('button:disabled')) return;
    const t = [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent.trim()).join(' ').trim();
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if (!t || !r.width || cs.visibility === 'hidden') return;
    seen++;
    const layers = []; let base = [7, 10, 12];
    for (let a = e; a; a = a.parentElement) { const b = P(getComputedStyle(a).backgroundColor); if (b[3] >= 1) { base = b; break; } if (b[3] > 0) layers.push(b); }
    layers.reverse().forEach(l => { base = mix(l, base); });
    const a = L(mix(P(cs.color), base)), b = L(base), c = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (c < 4.5) out.push(c.toFixed(2) + ' ' + e.className + ' "' + t.slice(0, 24) + '"');
  });
  return { seen, out };
};

(async () => {
  const b = await chromium.launch();
  try {
    for (const [W, H] of [[1600, 1000], [1366, 768]]) {
      const p = await b.newPage({ viewport: { width: W, height: H } }), at = ' at ' + W + 'x' + H;
      await p.goto('file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1');
      if (INJ) await p.addStyleTag({ content: CSS[INJ] });
      await p.waitForTimeout(1500);
      const con = async (w) => { const r = await p.evaluate(contrast); ck('contrast, ' + w + at, r.seen > 15 && !r.out.length, r.seen + ' texts; ' + r.out.slice(0, 5).join(' | ')); };
      await con('Main Menu');
      await p.evaluate(() => document.querySelector('[data-mmode="walkthroughs"]').click()); await con('walkthrough list');
      await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.evaluate(() => { const v = RD.__dev.service(); v.timeAcceleration = 10; if (!v.running) v.start(); }); await p.waitForTimeout(3000);
      await con('Instructor and strip');
      const sp = await p.evaluate(() => {
        const f = document.getElementById('ffRate'), q = () => [...document.querySelectorAll('#speed button')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].join(); }).join(' ');
        const o = f.hidden, t = f.textContent; f.hidden = true; const s = [q()]; f.hidden = false;
        ['actual 1×', 'actual 3600×', 'actual 1234.5×'].forEach(x => { f.textContent = x; s.push(q()); }); f.hidden = o; f.textContent = t; return s; });
      ck('speed buttons stay put as the actual rate changes' + at, sp.every(x => x === sp[0]), sp.join(' // ').slice(0, 300));
      await p.click('[data-tab="indications"]'); await p.waitForTimeout(400); await con('Indications');
      const cut = await p.evaluate(() => {
        const a = [...document.querySelectorAll('#indicationsList .num-line')].filter(l => l.offsetWidth), out = [];
        a.forEach(l => { const R = l.getBoundingClientRect(); l.querySelectorAll('.nk, .nv, .nv-true').forEach(e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), c = e.getBoundingClientRect(), clip = getComputedStyle(e).overflowX !== 'visible';
          if (r.right > R.right + 1 || r.left < R.left - 1 || (clip && (r.right > c.right + 1 || r.left < c.left - 1))) out.push(e.className + ' "' + e.textContent + '"'); }); });
        return { rows: a.length, out }; });
      ck('Indications: no name or value is cut off' + at, cut.rows > 40 && !cut.out.length, cut.rows + ' rows; ' + cut.out.slice(0, 5).join(' | '));
      await p.click('[data-tab="failures"]'); await p.waitForTimeout(300); await con('Inject Failure');
      await p.reload(); if (INJ) await p.addStyleTag({ content: CSS[INJ] });   // the old heights were read on a fresh page, no speed notice up
      await p.waitForTimeout(1500);
      for (let i = 0; i < 4; i++) {
        if (i) await p.click('#mainMenuBtn'); await p.waitForTimeout(250);
        await p.evaluate(() => document.querySelector('[data-mmode="walkthroughs"]').click()); await p.waitForTimeout(150);
        await p.evaluate(k => document.querySelectorAll('[data-wtstart]')[k].click(), i); await p.waitForTimeout(300);
        await p.evaluate(() => { const g = document.querySelector('[data-mconfirm-go]'); if (g) g.click(); }); await p.waitForTimeout(2200);
        const y = await p.evaluate(() => { document.querySelector('.ckl-log').scrollTop = 0; const w = document.querySelector('.ckl-active .ckl-why'); return w ? Math.round(w.getBoundingClientRect().top) : null; });
        ck('walkthrough ' + (i + 1) + ' step 1: BACKGROUND starts no lower than before' + at, y !== null && y <= WHY_TOP[W][i], y + ' px, was ' + WHY_TOP[W][i]);
        if (!i) await con('walkthrough step');
      }
      await p.close();
    }
  } finally { await b.close(); }
  console.log('\nverify_panel_ui: ' + (n - bad) + '/' + n + (bad ? ' FAIL' : ' PASS'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
