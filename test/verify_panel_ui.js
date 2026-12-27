/* verify_panel_ui.js — the panel around the diagram (owner, 2026-12-22 restyle). Browser layer.
 *  1 CONTRAST   panel, strip and menu text at 4.5:1 or better on its own ground.
 *  2 CUT-OFF    no channel name or value on Indications is clipped, at 1600x1000 and 1366x768.
 *  3 STEP       above More on step 1 of four walkthroughs there is no more empty space than measured.
 *  4 SPEED BAR  the speed buttons do not move when the actual-rate readout appears, widens or goes.
 *  5 NOTICE     the panel under the header does not move when a notice comes or goes, and each notice fits its two lines.
 * Prove a check: node test/verify_panel_ui.js --inject=contrast|cut|step|tabgap|speed|notice|long|focus|order  (must FAIL).
 * --wide draws the page in a font about 15% wider (a stand-in for CI's Linux fonts); the same checks must pass. */
'use strict';
const path = require('path'), { chromium } = require('playwright-core');
const INJ = (process.argv.find(a => a.indexOf('--inject=') === 0) || '').slice(9);
const CSS = {
  contrast: '.right-col, .bottom-row { --muted: #69757F !important; }',
  cut: '.num-line .nv-true { white-space: nowrap !important; overflow: hidden !important; }',
  step: '#instructorCard .ckl-crit { padding-top: 6px !important; padding-bottom: 6px !important; }',
  notice: '.warp-row { height: auto !important; }',
  long: '.warp-info { font-size: 14px !important; }',
  focus: '.speed button:focus-visible, .seg button:focus-visible { outline-offset: 1px !important; }',
  order: '.sim-controls .brand { grid-row: 1 !important; } .sim-controls > .clock { grid-row: 4 !important; }',
  tabgap: '#instructorCard .ckl-tab, #instructorCard .ckl-do { margin-top: 18px !important; }',   // the tab's line is gone from these steps since 2026-12-25 (the actions name it), so the gap is put over the actions as well
  speed: '.warp-label { grid-row: 5 !important; } .speed { grid-column: 1 / 3 !important; }'
};
const WIDE = process.argv.includes('--wide') ? 'body, body * { font-family: Verdana, "DejaVu Sans" !important; }' : '';
if (INJ && !CSS[INJ]) { console.error('unknown injection ' + INJ); process.exit(2); }
/* What stands above the Continue row on step 1 (until 2026-12-26 it was above More, which now stands under that row: the row's 5 px over it took the place of More's 8), in pixels that are NOT lines of text: borders, padding, gaps, keys. The text is measured again in every run, so a wider font or a reworded
 * step moves both sides. RE-MEASURED 2026-12-24 for the short form, by walkthrough and no longer by place in the menu (the two Warm-Ups now come first, so places 1 to 4 were other walkthroughs than
 * the old numbers were taken on). Of the pixels, 131 to 134 are the page above the step, 14 to 16 the step's head, 10 stand between two numbered actions (3 inside each edge of the
 * marked action's box, 4 between boxes: they keep one action apart from the next), 9 to 13 stand over "Checks", 1 to 2 between ticks, 8 to 9 over More. The old form had one
 * paragraph there, so a step now costs about 10 px for each action after the first: heatup 1 has five. Limits are the measured numbers plus 4.
 * pwr_startup 230 -> 245 and 221 -> 235, MEASURED 2026-12-26 (241 and 231): its step 1 has six actions where it had four (1e0f50b0 names the tab in each). The opening is left out, below.
 * 245 -> 252, MEASURED 2026-12-26 (248): the edge and the head of "Expected alarms".
 * MEASURED again 2026-12-26 with the checks inside the actions (217, 217, 256; 211, 211, 228, 245, plus 4): the list of checks and its gap are gone, and each wait that is now an action of its own costs the 10 px of an action. The older board, the default again, MEASURED 2026-12-26: 217, 217, 237, 256; 211, 211, 228, 253: its longer names (REACTOR POWER, AVG COOLANT TEMPERATURE) turn a line in two places. 1.12.0-rc3 on this same measure: 229, 227, 251, under 260; 220, 219, 241, under 249. */
const GAP = { 1600: { pwr_pressure_control: 221, pwr_sg_level: 221, pwr_heatup: 241, pwr_startup: 260 }, 1366: { pwr_pressure_control: 215, pwr_sg_level: 215, pwr_heatup: 232, pwr_startup: 257 } };
const above = () => {
  document.querySelector('.ckl-log').scrollTop = 0;
  const w = document.querySelector('.ckl-active .ckl-ack-row'); if (!w) return null; w.style.position = 'static';   // where it stands by itself, not held at the panel's edge
  const intro = document.querySelector('.ckl-active .ckl-intro'); if (intro) intro.style.display = 'none';   // the opening of a part (2026-12-25) stands on step 1 only: the limits are for the step itself, and stay as they were
  const y = w.getBoundingClientRect().top, iv = [];
  document.querySelectorAll('.sim-controls *, #toolsCard *').forEach(e => {
    if (e.closest('.warp-row, #mainMenuTip, svg') || ![...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim())) return;
    while (getComputedStyle(e).display.indexOf('inline') === 0 && e.parentElement && !e.classList.contains('ckl-tab')) e = e.parentElement;   // the tab's name is an inline block on a line of its own: its own words are the text
    const r = e.getBoundingClientRect(), c = getComputedStyle(e), n = k => parseFloat(c[k]) || 0;
    const t = e.classList.contains('ckl-tab') ? 0 : 1, a = r.top + t * (n('paddingTop') + n('borderTopWidth')), b = r.bottom - t * (n('paddingBottom') + n('borderBottomWidth'));   // the tab's underline is drawn, so it is part of that line; its margins are still empty space
    if (r.width && b > a && b <= y + 1) iv.push([a, b]);
  });
  iv.sort((a, b) => a[0] - b[0]); let sum = 0, end = -1e9;
  iv.forEach(v => { sum += Math.max(0, v[1] - Math.max(v[0], end)); end = Math.max(end, v[1]); });
  w.style.position = ''; if (intro) intro.style.display = ''; return { y: Math.round(y), text: Math.round(sum) };
};
/* One notice through the service's own snapshot, then the panel's top and whether the words fit. */
const SNAPS = [{ reason: 'failure' }, { reason: 'watchdog', detail: 'LOAD reads below 75 MW, so OUTPUT keeps falling past the 75 MW where step 2 stops, and step 2 cannot finish.' },
  { reason: 'transient', detail: 'cladding heating, up 1234 \u00b0F in 10 s' }, { reason: 'transient', detail: 'cladding heating 123 \u00b0F/min over the last minute' },
  { reason: 'transient', detail: 'pressure moving 143 psi/s right now (the gauge is damped and shows the trend)' }, { reason: 'warp_locked', detail: 'plant in transient' }, { reason: 'hold' }];
async function notices(p, where) {
  const names = await p.evaluate(() => { const v = RD.__dev.service(); v.attentionStops = false; return v.assembleSnapshot().alarms.map(a => a.tile_label || a.label || a.id).sort((a, b) => b.length - a.length).slice(0, 3); });
  const read = () => p.evaluate(() => { const e = document.getElementById('warpInfo'); return { top: document.getElementById('toolsCard').getBoundingClientRect().top, t: e.hidden ? '' : e.textContent, over: e.scrollHeight - e.clientHeight }; });
  const put = (s) => p.evaluate(s => { const v = RD.__dev.service(), o = v.assembleSnapshot; let left = 1;
    v.assembleSnapshot = function () { const q = o.apply(v, arguments); if (left-- > 0) { q.metadata.speed_snap = s; q.metadata.time_acceleration = 1; v.assembleSnapshot = o; } return q; }; v.timeAcceleration = 1; if (!v.running) v.start(); }, s);
  const tops = [], out = [], all = [];
  await p.evaluate(() => { const e = document.getElementById('warpInfo'); e.textContent = ''; e.hidden = true; }); tops.push((await read()).top);
  for (const s of SNAPS.concat(names.map(a => ({ reason: 'alarm', detail: 'new alarm: ' + a })))) {
    await put(s); await p.waitForTimeout(350); const r = await read(); tops.push(r.top); all.push(r.t);
    if (!r.t || r.over > 0) out.push(s.reason + ' "' + r.t + '" over ' + r.over);
  }
  /* the longest lines a walkthrough step prints there (cklWaitAdvice), drawn as they are */
  for (const t of ['~88 plant-minutes left — real time until you make this change, then 3600×.', 'Time depends on the plant — real time until you make this change, then 3600×.',
    'WARP keeps dropping to 60× on brief coolant-loop swings (12 times on this step)', 'Step done. The clock is still running at 3600×. Press Continue.']) {
    const r = await p.evaluate(t => { const e = document.getElementById('warpInfo'); e.hidden = false; e.textContent = t; return { top: document.getElementById('toolsCard').getBoundingClientRect().top, over: e.scrollHeight - e.clientHeight }; }, t);
    tops.push(r.top); if (r.over > 0) out.push('"' + t + '" over ' + r.over);
  }
  ck('a notice moves nothing, ' + where, tops.every(y => y === tops[0]) && new Set(all).size > 6, [...new Set(tops)].join(' / ') + ' px; ' + new Set(all).size + ' notices');
  ck('every notice fits its two lines, ' + where, !out.length, out.slice(0, 4).join(' | '));
}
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
      if (INJ || WIDE) await p.addStyleTag({ content: CSS[INJ] || WIDE });
      await p.waitForTimeout(1500);
      /* THE CLOCK ON TOP, THE LOGO UNDER THE SPEED BUTTONS *(OWNER, 2026-12-23: "Swap the location of the sim time and the REACTOR DYNAMICS
       * logo. I think this would put the clock in a more visible location.")*; Play stays on the clock's line. INJECT=order */
      const od = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), c = r('#clock'), pl = r('#playBtn'), sp = r('#speed'), lg = r('.sim-controls .brand'), tl = r('.sim-tools');
        return { v: [c, sp, lg, tl].map(q => Math.round(q.top)), beside: pl.top < c.bottom && pl.bottom > c.top, over: [c, pl, sp, lg, tl].some((a, i, all) => all.some((b, j) => j > i && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5)) }; });
      ck('the clock is first in the side panel with Play beside it, then the speed buttons, then the logo and the tools, none over another' + at, od.v[0] < od.v[1] && od.v[1] < od.v[2] && od.v[2] < od.v[3] && od.beside && !od.over, JSON.stringify(od));
      const con = async (w) => { const r = await p.evaluate(contrast); ck('contrast, ' + w + at, r.seen > 15 && !r.out.length, r.seen + ' texts; ' + r.out.slice(0, 5).join(' | ')); };
      await con('Main Menu');
      await p.evaluate(() => document.querySelector('[data-mmode="walkthroughs"]').click()); await con('walkthrough list');
      await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.evaluate(() => { const v = RD.__dev.service(); v.timeAcceleration = 10; if (!v.running) v.start(); }); await p.waitForTimeout(3000);
      await con('Instructor and strip');
      const foc = await p.evaluate(() => ['.speed button', '.seg button'].map(q => { const e = [...document.querySelectorAll(q)].find(x => x.offsetWidth && !x.disabled); if (!e) return q + ' none';
        e.focus({ focusVisible: true }); const c = getComputedStyle(e); return e.matches(':focus-visible') && c.outlineStyle !== 'none' && parseFloat(c.outlineOffset) + parseFloat(c.outlineWidth) <= 0 ? '' : q + ' ' + c.outlineStyle + ' ' + c.outlineOffset; }).filter(Boolean));
      ck('the keyboard focus ring is inside the key: speed buttons and choice strips' + at, !foc.length, foc.join(' | '));
      await notices(p, 'free play' + at);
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
      await p.reload(); if (INJ || WIDE) await p.addStyleTag({ content: CSS[INJ] || WIDE });   // the old heights were read on a fresh page, no speed notice up
      await p.waitForTimeout(1500);
      for (const [i, id] of Object.keys(GAP[W]).entries()) {
        if (i) await p.click('#mainMenuBtn'); await p.waitForTimeout(250);
        await p.evaluate(() => document.querySelector('[data-mmode="walkthroughs"]').click()); await p.waitForTimeout(150);
        await p.evaluate(k => document.querySelector('[data-wtstart="' + k + '"]').click(), id); await p.waitForTimeout(300);
        await p.evaluate(() => { const g = document.querySelector('[data-mconfirm-go]'); if (g) g.click(); }); await p.waitForTimeout(2200);
        const a = await p.evaluate(above), lim = GAP[W][id];
        ck(id + ' step 1: no more empty space above More than measured' + at, a && a.y - a.text <= lim, a && (a.y - a.text) + ' px besides text, limit ' + lim + ' (top ' + a.y + ', text ' + a.text + ')');
        if (process.argv.includes('--print')) console.log('  ' + W + ' leg ' + (i + 1) + ' top ' + a.y + ' text ' + a.text);
        if (!i) await con('walkthrough step');
        if (i === 3) await notices(p, 'walkthrough' + at);
      }
      await p.close();
    }
  } finally { await b.close(); }
  console.log('\nverify_panel_ui: ' + (n - bad) + '/' + n + (bad ? ' FAIL' : ' PASS'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
