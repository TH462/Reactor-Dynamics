/* CLASSIC BOARD (?board=classic), 2026-12-26: the dashed or solid box, its HI / LO tag and the air round it are that board's readings and tiles. On the new board an alarm stands
 * on its tab, its row and its gauge: verify_card_board_ui.js, verify_gauges_ui.js. The table alarm -> reading (readoutDeps) that both use is graded here. */
/* verify_readout_alarm.js — the reading an alarm is watching takes the alarm's colour (2026-12-18).
 *
 * *(OWNER RULING, 2026-12-18: "Les go with your idea")* on "the number itself turns amber or red,
 * steady, with a small HI or LO tag beside it; no flashing". Built as `readoutAlarms` in
 * ui/diagram/board/pwr_board_wiring.js (the map) + the `.ro-alarm-*` rules in pwr_board.css (the look).
 *
 * EVERY CHECK READS A RENDERED ELEMENT (the house rule for a cue, verify_board_cues.js header):
 *   1. LIVE: the steam-break-outside start, MSIV shut at 60 s, runs until SG PRESS HI comes in. The SG
 *      pressure reading must be amber with a HI tag, and NO other reading may carry the cue.
 *   2. PER ALARM: the live snapshot with exactly one alarm forced in, for every alarm row on the plant.
 *      The readings that light must equal an ORACLE derived independently of the driver's map: perturb
 *      the alarm's instrument in the snapshot, render, and diff the DRAWN TEXT of every reading (the
 *      driver perturbs formatter output; this perturbs the page). Minus the declared exclusions, each of
 *      which must still be a drawn dependency (a stale exclusion reddens). Colour by priority (critical
 *      red, warning/caution amber, status none), tag by direction, no animation.
 *   3. CLEAR: back to the all-clear snapshot, nothing carries the cue.
 *   4. COST: the compositor layer count (CDP LayerTree) is the same with the cue on as off.
 *
 * Run: node test/verify_readout_alarm.js [--shots]       (--shots writes inbox/outline/*.png)
 *      node test/verify_readout_alarm.js --inject=nocue | colour | drop | boxstyle | frozen | inward
 *        nocue  : the cue's colour rule served blank          -> sections 1-2 must RED
 *        colour : amber and red swapped                       -> section 2 must RED
 *        drop   : the SG pressure reading dropped from the map -> sections 1-2 must RED
 *        frozen : an empty derivation cached for the mount (the round-1 defect) -> section 6 must RED
 *        inward : the round-2 wholly inward box on the alarm class -> section 7 must RED
 *        boxstyle: caution drawn SOLID like the alarm (the colour-blind channel lost) -> sections 1, 5 must RED
 *      An injection run exits 0 only when the gate CAUGHT it. */
'use strict';
var path = require('path');
var http = require('http');
var fs = require('fs');

var ROOT = path.join(__dirname, '..');
var INJ = (process.argv.filter(function (a) { return a.indexOf('--inject=') === 0; })[0] || '').slice(9);
var SHOTS = process.argv.indexOf('--shots') >= 0;
var CSS_P = '/ui/diagram/board/pwr_board.css', WIR_P = '/ui/diagram/board/pwr_board_wiring.js';
var INJECTS = {
  nocue:  { file: CSS_P, from: '.ro-alarm-caution { color: #ffd166 !important; outline: 2px dashed #ffd166; outline-offset: 3px; }\n.ro-alarm-alarm   { color: #ff6a4d !important; outline: 2px solid #ff6a4d;  outline-offset: 3px; }',
            to: '.ro-alarm-caution { }\n.ro-alarm-alarm   { }' },
  colour: { file: CSS_P, from: '.ro-alarm-caution { color: #ffd166 !important; outline: 2px dashed #ffd166; outline-offset: 3px; }\n.ro-alarm-alarm   { color: #ff6a4d !important; outline: 2px solid #ff6a4d;  outline-offset: 3px; }',
            to: '.ro-alarm-caution { color: #ff6a4d !important; outline: 2px dashed #ff6a4d; outline-offset: 3px; }\n.ro-alarm-alarm   { color: #ffd166 !important; outline: 2px solid #ffd166;  outline-offset: 3px; }' },
  frozen: { file: WIR_P, from: "if (!e.ids.length && (mode !== e.mode ||", to: "if (false && (mode !== e.mode ||" },
  inward: { file: CSS_P, from: ".pwr-board-stage .bd-value.ro-alarm-alarm { outline-offset: -2px; }",
            to: ".pwr-board-stage .bd-value.ro-alarm-alarm { outline-offset: calc(-1 * max(2px, calc(2px / var(--bd-s, 1) + 1px))); }" },
  boxstyle: { file: CSS_P, from: '.ro-alarm-caution { color: #ffd166 !important; outline: 2px dashed #ffd166; outline-offset: 3px; }\n.ro-alarm-alarm   { color: #ff6a4d !important; outline: 2px solid #ff6a4d;  outline-offset: 3px; }',
            to: '.ro-alarm-caution { color: #ffd166 !important; outline: 2px solid #ffd166; outline-offset: 3px; }\n.ro-alarm-alarm   { color: #ff6a4d !important; outline: 2px solid #ff6a4d;  outline-offset: 3px; }' },
  drop:   { file: WIR_P, from: "if (txt(f, snap(true, alts[i])) !== base) { out.push(id); return; }",
            to: "if (txt(f, snap(true, alts[i])) !== base) { if (id !== 'imrr1gwi93j') out.push(id); return; }" }
};
if (INJ) {
  var J = INJECTS[INJ];
  if (!J) { console.error('unknown --inject=' + INJ); process.exit(2); }
  if (fs.readFileSync(path.join(ROOT, J.file), 'utf8').indexOf(J.from) < 0) {
    console.error('--inject=' + INJ + ': anchor not found in ' + J.file + ' — the injection would be a NO-OP. Re-point it.');
    process.exit(2);
  }
}
var AMBER = 'rgb(255, 209, 102)', RED = 'rgb(255, 106, 77)';
var SG_READ = 'imrr1gwi93j';
/* Readings whose box may overlap a named neighbour, with the reason. EMPTY since the NIS title was shortened
 * (critic round 3); an entry fails the check once its overlap goes away. */
var OVERLAP_DECLARED = {};
/* HAND-WRITTEN (critic round 1, HR10): the 13 alarm rows that light a board reading, and exactly which.
 * Written from the board, not from either derivation, so a shared mistake in the perturbation algorithm
 * (driver and oracle alike) cannot pass. Adding a reading or an alarm is a deliberate edit here. */
var HAND = {
  cooldown_rate_high: ['bdRhrCooldownRate'], heatup_rate_high: ['bdRhrCooldownRate'],
  sur_high: ['imro6qsncb9'],
  tavg_dev_low: ['bdTrefDev'], tavg_dev_high: ['bdTrefDev'],
  charging_high: ['imsgti1p0rm'],
  otdt_approach: ['bdDtMargin'], opdt_approach: ['bdDtMargin'],
  ctmt_press_hi: ['bdCtmtPress'], ctmt_press_hihi: ['bdCtmtPress'],
  sg_press_high: ['bdSgPress', 'imrr1gwi93j'],   // + the reading inside the vessel (owner, 2026-12-22)
  cond_vac_low: ['imrqzuhzre3', 'ims3xp168iy'], cond_vac_trip: ['imrqzuhzre3', 'ims3xp168iy']
};
var PORT = 0;
var B = '\x1b[1m', G = '\x1b[32m', R = '\x1b[31m', D = '\x1b[2m', X = '\x1b[0m';
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  if (cond) { nPass++; console.log(G + '  PASS' + X + '  ' + name + (note ? D + '  — ' + note + X : '')); }
  else { nFail++; console.log(R + '  FAIL' + X + '  ' + name + (note ? D + '  — ' + note + X : '')); }
}
function mime(p) {
  if (p.endsWith('.html')) return 'text/html';
  if (p.endsWith('.js')) return 'application/javascript';
  if (p.endsWith('.css')) return 'text/css';
  if (p.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}
function startServer() {
  return new Promise(function (res) {
    var s = http.createServer(function (q, r) {
      var u = (q.url || '/').split('?')[0];
      if (u === '/') u = '/ui/shell.html';
      var fp = path.join(ROOT, decodeURIComponent(u.replace(/^\//, '').replace(/\//g, path.sep)));
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); r.end('nf'); return; }
      r.writeHead(200, { 'Content-Type': mime(fp) });
      if (INJ && u === INJECTS[INJ].file) { r.end(fs.readFileSync(fp, 'utf8').replace(INJECTS[INJ].from, INJECTS[INJ].to)); return; }
      r.end(fs.readFileSync(fp));
    });
    s.listen(0, '127.0.0.1', function () { PORT = s.address().port; res(s); });
  });
}

/* In-page toolkit. `cued()` reads what is DRAWN: every element carrying a cue class, its item id,
 * computed colour, animation, and the ::before tag. `texts()` is every reading's drawn text. */
var TOOLKIT = function () {
  window.__r = {
    cued: function () {
      return [].slice.call(document.querySelectorAll('.ro-alarm-caution:not(.bd-ip-val), .ro-alarm-alarm:not(.bd-ip-val)')).map(function (e) {
        var t = e.closest('[data-item]'), cs = getComputedStyle(e), tg = e.querySelector(':scope > .ro-tag'),
            bf = tg && getComputedStyle(tg).display !== 'none' ? getComputedStyle(tg, '::before') : { content: 'none' };
        return { id: t && t.getAttribute('data-item'), color: cs.color, anim: cs.animationName, line: cs.outlineStyle + ' ' + cs.outlineWidth, lineColor: cs.outlineColor,
                 tag: bf.content === 'none' ? '' : bf.content.replace(/"/g, ''), w: e.getBoundingClientRect().width };
      });
    },
    texts: function () {
      var o = {};
      [].slice.call(document.querySelectorAll('[data-item] .bd-ro-read, [data-item].bd-value')).forEach(function (e) {
        var t = e.closest('[data-item]'); if (t) o[t.getAttribute('data-item')] = e.textContent;
      });
      return o;
    },
    base: null,
    grab: function () { window.__r.base = JSON.parse(JSON.stringify(RD.PwrBoard.lastSnapshot())); return true; },
    clone: function () { return JSON.parse(JSON.stringify(window.__r.base)); },
    allClear: function (s) { (s.alarms || []).forEach(function (a) { a.state = 'clear'; }); return s; },
    force: function (id) {
      var s = window.__r.allClear(window.__r.clone()), pr = null;
      (s.alarms || []).forEach(function (a) { if (a.id === id) { a.state = 'active_unacknowledged'; pr = a.priority; } });
      RD.PwrBoard.render(s);
      return { priority: pr, cued: window.__r.cued() };
    },
    clear: function () { RD.PwrBoard.render(window.__r.allClear(window.__r.clone())); return window.__r.cued(); },
    /* GEOMETRY of every cued reading (critic round 2): box line width and tag size on SCREEN, and the tag,
     * the digits and the unit all inside the box's inner edge (nothing crossed or clipped by the line). */
    geom: function (ids) {
      var s = window.__r.allClear(window.__r.clone());
      (s.alarms || []).forEach(function (a) { if (ids.indexOf(a.id) >= 0) a.state = 'active_unacknowledged'; });
      RD.PwrBoard.render(s);
      var sc = +getComputedStyle(document.querySelector('.pwr-board-stage')).getPropertyValue('--bd-s') || 1;
      return [].slice.call(document.querySelectorAll('.ro-alarm-caution:not(.bd-ip-val), .ro-alarm-alarm:not(.bd-ip-val)')).map(function (e) {
        var cs = getComputedStyle(e), w = parseFloat(cs.outlineWidth), off = parseFloat(cs.outlineOffset), r = e.getBoundingClientRect();
        var inner = { l: r.left - off * sc, t: r.top - off * sc, r: r.right + off * sc, b: r.bottom + off * sc };
        if (off < 0) inner = { l: r.left + -off * sc, t: r.top + -off * sc, r: r.right - -off * sc, b: r.bottom - -off * sc };
        else inner = { l: r.left - off * sc, t: r.top - off * sc, r: r.right + off * sc, b: r.bottom + off * sc };
        var parts = [], tg = e.querySelector(':scope > .ro-tag'), un = e.querySelector(':scope > .bd-unit');
        if (tg) parts.push(['tag', tg.getBoundingClientRect()]);
        if (un) parts.push(['unit', un.getBoundingClientRect()]);
        for (var i = 0; i < e.childNodes.length; i++) {
          var n = e.childNodes[i];
          if (n.nodeType === 3 && n.nodeValue.trim()) { var rg = document.createRange(); rg.selectNodeContents(n); parts.push(['digits', rg.getBoundingClientRect()]); }
        }
        var bad = parts.filter(function (p) { var q = p[1]; return q.left < inner.l - 0.3 || q.right > inner.r + 0.3 || q.top < inner.t - 0.3 || q.bottom > inner.b + 0.3; })
          .map(function (p) { var q = p[1]; return p[0] + ' [' + [q.left, q.top, q.right, q.bottom].map(function (x) { return x.toFixed(1); }) + ']'; });
        /* the box's OUTER edge against every board text item's tight text rects (critic round 3: the
         * TAVG DEV cue grew over the "L" of ROD CONTROL) */
        var outer = { l: r.left - (off + w) * sc, t: r.top - (off + w) * sc, r: r.right + (off + w) * sc, b: r.bottom + (off + w) * sc };
        var hits = [];
        [].slice.call(document.querySelectorAll('.pwr-board-stage .bd-text, .pwr-board-stage .bd-box-title, .pwr-board-stage .bd-ro-label, .pwr-board-stage .bd-val-caption, .pwr-board-stage .bd-value, .pwr-board-stage .bd-ro-read, .pwr-board-stage [data-item] .bd-num-frame, .pwr-board-stage [data-item] > div:first-child'))
          .forEach(function (t) {
            if (t === e || e.contains(t) || t.contains(e) || !(t.textContent || '').trim()) return;
            /* the reading's OWN caption (same board item) is not a neighbour */
            if (t.closest('[data-item]') === e.closest('[data-item]')) return;
            if (getComputedStyle(t).visibility === 'hidden' || !t.offsetParent) return;
            /* a machine's wrapper is its whole drawing; the title in it is graded on its own (it is in the list above) */
            if (!t.classList.contains('bd-box-title') && t.querySelector('svg[data-machine]')) return;
            /* a component's wrapper holds a drawing: its neighbours are the words drawn in it, one rect each, not the whole
             * vessel's box (the SG pressure reading sits INSIDE the steam generator, owner 2026-12-22) */
            var svgTxt = t.querySelectorAll('svg text');
            var rg = document.createRange(); rg.selectNodeContents(t);
            [].slice.call(svgTxt.length ? [].map.call(svgTxt, function (x) { return x.getBoundingClientRect(); }) : rg.getClientRects()).forEach(function (q) {
              if (q.width < 0.5 || q.height < 0.5) return;
              /* 1.5 px of VERTICAL kiss is allowed: a text rect is its font's content box (ascent + descent),
               * which runs past the ink; the captions directly above COND VAC and CHARGING sit there. */
              if (q.left < outer.r - 0.3 && q.right > outer.l + 0.3 && q.top < outer.b - 1.5 && q.bottom > outer.t + 1.5) {
                var it = t.closest('[data-item]');
                var dx = Math.min(q.right, outer.r) - Math.max(q.left, outer.l), dy = Math.min(q.bottom, outer.b) - Math.max(q.top, outer.t);
                hits.push((it ? it.getAttribute('data-item') : t.className) + ' "' + (t.textContent || '').trim().slice(0, 14) + '" ' + dx.toFixed(1) + 'x' + dy.toFixed(1));
              }
            });
          });
        /* #964: the box against every CONTROL (a button's rect) — the text pass above never saw one, and the ΔREF
         * reading sat 83 % under the ROD MG button while every check here was green. */
        var ctl = [];
        [].slice.call(document.querySelectorAll('.pwr-board-stage button')).forEach(function (b) {
          var q = b.getBoundingClientRect(); if (q.width < 1 || q.height < 1 || getComputedStyle(b).visibility === 'hidden') return;
          var dx = Math.min(q.right, outer.r) - Math.max(q.left, outer.l), dy = Math.min(q.bottom, outer.b) - Math.max(q.top, outer.t);
          /* tolerance 0 (#964 critic): a button edge is its drawn border, not font slack like a text box; the SG PRESS box had touched CLOSE by 1.2 px */
          if (dx > 0.3 && dy > 0.05) { var bi = b.closest('[data-item]'); ctl.push((bi ? bi.getAttribute('data-item') : 'button') + ' "' + (b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 14) + '" ' + dx.toFixed(1) + 'x' + dy.toFixed(1)); }
        });
        return { id: e.closest('[data-item]').getAttribute('data-item'), lineScreen: +(w * sc).toFixed(2), ctl: ctl, hits: hits.filter(function (h, i, a) { return a.indexOf(h) === i; }),
          tagScreen: tg ? +(parseFloat(getComputedStyle(tg).fontSize) * sc).toFixed(2) : 0,
          digitScreen: +(parseFloat(cs.fontSize) * sc).toFixed(2),
          inner: [inner.l, inner.t, inner.r, inner.b].map(function (x) { return +x.toFixed(1); }), crossed: bad };
      });
    },
    /* #964: IN BAND (no cue) every drawn reading's own rect against every control's rect, in the all-clear state */
    readoutsOnControls: function () {
      RD.PwrBoard.render(window.__r.allClear(window.__r.clone()));
      var out = [], btns = [].slice.call(document.querySelectorAll('.pwr-board-stage button')).filter(function (b) { var q = b.getBoundingClientRect(); return q.width > 1 && q.height > 1; });
      [].slice.call(document.querySelectorAll('.pwr-board-stage [data-item].bd-value, .pwr-board-stage [data-item] .bd-ro-read, .pwr-board-stage .bd-box-title')).forEach(function (t) {
        if (!(t.textContent || '').trim()) return;
        var g = document.createRange(); g.selectNodeContents(t); var r = g.getBoundingClientRect(); if (r.width < 1) return;
        btns.forEach(function (b) {
          if (b === t || b.contains(t) || t.contains(b)) return;
          var q = b.getBoundingClientRect(), dx = Math.min(q.right, r.right) - Math.max(q.left, r.left), dy = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top);
          if (dx > 0.3 && dy > 0.3) { var ti = t.closest('[data-item]'), bi = b.closest('[data-item]'); out.push((ti ? ti.getAttribute('data-item') : '?') + ' on ' + (bi ? bi.getAttribute('data-item') : '?') + ' ' + dx.toFixed(1) + 'x' + dy.toFixed(1)); }
        });
      });
      return out;
    },
    /* #964 critic: every SCRAM / ROD MG caption state, each caption's text box inside the button's border box */
    scramFit: function () {
      var states = [['idle', {}], ['scramArmed', { click: 'imrqr8ecji6' }], ['mgArmed', { click: 'bdRodMg' }],
        ['scrammed', { scr: null }], ['rods', { scr: 'RODS_NOT_INSERTED' }], ['sig', { scr: 'TRIP_SIGNAL_PRESENT' }], ['perm', { scr: 'PERMISSIVE_NOT_MET' }], ['unk', { scr: 'X' }],
        ['mgOff', { mg: false }], ['mgRestore', { mg: true }]], bad = [];
      states.forEach(function (st) {
        var o = st[1], s = window.__r.allClear(window.__r.clone()), I = s.instruments || (s.instruments = {});
        if ('scr' in o) { I.rps_scrammed = true; s.rps_state = Object.assign({}, s.rps_state || {}, { scrammed: true, reset_block: o.scr ? { reason: o.scr } : null }); }
        else { I.rps_scrammed = false; s.rps_state = Object.assign({}, s.rps_state || {}, { scrammed: false, reset_block: null }); }
        if ('mg' in o) { I.rod_mg_tripped = true; I.rods_fully_in = o.mg; } else I.rod_mg_tripped = false;
        if (s.metadata) s.metadata.sim_time = (s.metadata.sim_time || 0) + 1;
        RD.PwrBoard.render(s);
        if (o.click) document.querySelector('[data-item="' + o.click + '"] button').click();
        ['imrqr8ecji6', 'bdRodMg'].forEach(function (id) {
          var b = document.querySelector('[data-item="' + id + '"] button'), q = b.getBoundingClientRect(), cs = getComputedStyle(b);
          var bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth);
          [].slice.call(b.children).forEach(function (c) {
            var g = document.createRange(); g.selectNodeContents(c); var r = g.getBoundingClientRect(); if (!r.width) return;
            var ov = Math.max(q.left + bl - r.left, r.right - (q.right - bl), q.top + bt - r.top, r.bottom - (q.bottom - bt));
            if (ov > 0.05) bad.push(st[0] + '/' + id + ' "' + (c.textContent || '').trim() + '" ' + ov.toFixed(1) + ' px');
          });
        });
      });
      return bad;
    },
    /* one tile: set its instrument, force one alarm in (or none), render, read the number's cue */
    tileCase: function (tile, inst, v, alarm) {
      var s = window.__r.allClear(window.__r.clone()); s.instruments[inst] = v; s.metadata.sim_time = null;
      (s.alarms || []).forEach(function (a) { if (a.id === alarm) a.state = 'active_unacknowledged'; });
      RD.PwrBoard.render(s);
      var e = document.querySelector('[data-item="' + tile + '"] .bd-ip-val');
      if (!e) return { err: 'no .bd-ip-val' };
      var cs = getComputedStyle(e), un = e.parentNode.querySelector('.bd-ip-unit'), bf = getComputedStyle(un, '::after'), r = e.getBoundingClientRect();
      var root = document.querySelector('[data-item="' + tile + '"]').getBoundingClientRect(), urr = un.getBoundingClientRect();
      var out = { cls: e.className, style: cs.outlineStyle, lineColor: cs.outlineColor,
        tag: bf.content === 'none' ? '' : bf.content.replace(/"/g, ''), tagColor: bf.color,
        inside: urr.right <= root.right + 0.5 && r.left >= root.left - 0.5, shift: 0 };
      var cls = e.className, dir = un.getAttribute('data-ro-dir'), sev = un.getAttribute('data-ro-sev');
      e.className = 'bd-ip-val'; un.removeAttribute('data-ro-dir'); un.removeAttribute('data-ro-sev');
      var r2 = e.getBoundingClientRect(), ru2 = un.getBoundingClientRect();
      out.shift = Math.abs(r2.left - r.left) + Math.abs(r2.right - r.right) + Math.abs(ru2.left - urr.left);
      e.className = cls; if (dir) { un.setAttribute('data-ro-dir', dir); un.setAttribute('data-ro-sev', sev); }
      return out;
    },
    /* the independent oracle: which readings' DRAWN text moves when this instrument moves */
    oracle: function (inst) {
      function at(v, set) {
        var s = window.__r.allClear(window.__r.clone());
        s.metadata.sim_time = null;                /* reseed the display damping: show the raw value */
        if (set) s.instruments[inst] = v;
        RD.PwrBoard.render(s); return window.__r.texts();
      }
      var v = window.__r.base.instruments[inst], alts;
      if (typeof v === 'number' && isFinite(v)) alts = [v * 1.3 + 7, v * 0.6 - 3];
      else if (typeof v === 'boolean') alts = [!v];
      else alts = [v == null ? 1 : null, 'X'];
      var b = at(null, false), moved = {};
      alts.forEach(function (a) { var t = at(a, true); Object.keys(t).forEach(function (k) { if (t[k] !== b[k]) moved[k] = 1; }); });
      return Object.keys(moved).sort();
    }
  };
};

(async function () {
  var srv = await startServer();
  var playwright = require('playwright');
  var browser = await playwright.chromium.launch({ headless: true });
  var page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  var errs = [];
  page.on('pageerror', function (e) { errs.push(String(e.message)); });
  await page.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2&dev=1&board=classic', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForSelector('#mainMenuBtn');
  await page.evaluate(TOOLKIT);

  /* ---- 1. LIVE: a real SG PRESS HI ------------------------------------------------------------ */
  console.log('\n' + B + '1. Live SG PRESS HI (steam break outside, MSIV shut at 60 s)' + X);
  if (!await page.isVisible('#missionOverlay')) await page.click('#mainMenuBtn');
  await page.click('[data-mmode="accidents"]');
  await page.click('[data-mscenario="steam_break_outside"]');
  await page.waitForSelector('.start-list'); await page.waitForTimeout(500);
  if (await page.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await page.click('#playBtn');
  await page.click('[data-sl-start]');
  await page.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
  var live = await page.evaluate(function () {
    var d = RD.__dev, s = d.service(); s.stop(); s.attentionStops = false;
    var at = s.assembleSnapshot().metadata.start_script.starts_at, shut = false;
    function lit() { return (s.assembleSnapshot().alarms || []).some(function (a) { return a.id === 'sg_press_high' && a.state !== 'clear'; }); }
    while (s.simTime < at + 900 && !lit()) {
      s.advanceCycles(1);
      if (!shut && s.simTime >= at + 65) { d.cmd({ action: 'close_msiv' }); shut = true; }
    }
    return { t: s.simTime - at, lit: lit() };
  });
  ck('the plant brings SG PRESS HI in on its own (break + MSIV shut)', live.lit, 'at ' + Math.round(live.t) + ' s after the break');
  await page.evaluate(function () { var s = RD.__dev.service(); s.timeAcceleration = 1; s.start(); });
  await page.waitForTimeout(2500);
  await page.evaluate(function () { RD.__dev.service().stop(); });
  await page.waitForTimeout(400);
  var lc = await page.evaluate(function () { return window.__r.cued(); });
  var sg = lc.filter(function (c) { return c.id === SG_READ; })[0];
  ck('the SG pressure reading is amber, dashed amber box, HI tag, steady', !!sg && sg.color === AMBER && sg.tag === 'HI' && sg.anim === 'none' && sg.line.indexOf('dashed ') === 0 && sg.lineColor === AMBER,
    JSON.stringify(sg || null));
  var others = lc.filter(function (c) { return HAND.sg_press_high.indexOf(c.id) < 0; });
  /* other alarms are standing on this plant too; any cue elsewhere must belong to one of them —
   * checked exactly in section 2. Here: only that SG PRESS HI's own reading is lit. */
  ck('…and the cue landed on a drawn element (width > 0)', !!sg && sg.w > 0, sg ? sg.w + ' px' : 'none');
  var liveActive = await page.evaluate(function () { return (RD.PwrBoard.lastSnapshot().alarms || []).filter(function (a) { return a.state !== 'clear'; }).map(function (a) { return a.id; }); });
  var allowed = {}; liveActive.forEach(function (id) { if (id !== 'sg_press_high') (HAND[id] || []).forEach(function (r) { allowed[r] = 1; }); });
  var stray = others.filter(function (c) { return !allowed[c.id]; });
  ck('no other reading carries the cue unless another standing alarm watches it (hand table)', stray.length === 0,
    'others ' + JSON.stringify(others.map(function (c) { return c.id; })) + ', standing alarms ' + liveActive.length);
  if (SHOTS) {
    var dir = path.join(ROOT, 'inbox', 'outline'); fs.mkdirSync(dir, { recursive: true });
    var box = await page.evaluate(function (id) { var e = document.querySelector('[data-item="' + id + '"]'); var r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; }, SG_READ);
    await page.screenshot({ path: path.join(dir, 'sg_press_hi_live_full.png') });
    await page.screenshot({ path: path.join(dir, 'sg_press_hi_live_zoom.png'),
      clip: { x: Math.max(0, box.x - 260), y: Math.max(0, box.y - 160), width: 520, height: 320 } });
  }

  /* ---- 2. PER ALARM vs the drawn-text oracle --------------------------------------------------- */
  console.log('\n' + B + '2. Every alarm row: forced alone, lights exactly the readings that DRAW its instrument' + X);
  await page.evaluate(function () { return window.__r.grab(); });
  var rows = await page.evaluate(function () {
    var p = RD.__dev.service().layer.config.alarms || [];
    return p.map(function (a) { return { id: a.id, instrument: a.instrument, direction: a.direction }; });
  });
  var excl = await page.evaluate(function () { return RD.PwrBoardDriver.alarmReadoutExclude(); });
  var oracles = {}, bad = [], lit = 0, n = 0, staleEx = [], litBy = {};
  for (var i = 0; i < rows.length; i++) {
    var a = rows[i];
    if (!oracles[a.instrument]) oracles[a.instrument] = await page.evaluate(function (k) { return window.__r.oracle(k); }, a.instrument);
    var expect = oracles[a.instrument].filter(function (id) { return !(excl[id] && excl[id][a.instrument]); });
    var r = await page.evaluate(function (id) { return window.__r.force(id); }, a.id);
    n++;
    var col = r.priority === 'critical' ? RED : (r.priority === 'warning' || r.priority === 'caution') ? AMBER : null;
    var tag = (a.direction === 'high' || a.direction === 'rise') ? 'HI' : a.direction === 'low' ? 'LO' : '';
    if (!col || tag === '') expect = [];   /* numbers only: a state alarm (is_true / is_open) cues nothing */
    var got = r.cued.map(function (c) { return c.id; }).sort();
    if (got.length) { lit++; litBy[a.id] = got; }
    var why = [];
    if (JSON.stringify(got) !== JSON.stringify(expect.slice().sort())) why.push('lit ' + JSON.stringify(got) + ' want ' + JSON.stringify(expect));
    r.cued.forEach(function (c) {
      if (c.color !== col) why.push(c.id + ' colour ' + c.color + ' want ' + col);
      if (c.tag !== tag) why.push(c.id + ' tag "' + c.tag + '" want "' + tag + '"');
      if (c.anim !== 'none') why.push(c.id + ' animates ' + c.anim);
      var wantLine = col === RED ? 'solid' : 'dashed';   /* width: the screen floor in section 7 */
      if (c.line.split(' ')[0] !== wantLine || c.lineColor !== col) why.push(c.id + ' box ' + c.line + ' ' + c.lineColor + ' want ' + wantLine + ' ' + col);
    });
    if (why.length) bad.push(a.id + ' [' + r.priority + ']: ' + why.join('; '));
  }
  Object.keys(excl).forEach(function (id) {
    Object.keys(excl[id]).forEach(function (inst) {
      if (!oracles[inst] || oracles[inst].indexOf(id) < 0) staleEx.push(id + '/' + inst);
    });
  });
  ck('every alarm row lights exactly its drawn readings: right colour, box (dashed amber / solid red), tag, steady', bad.length === 0,
    bad.length ? bad.join(' | ') : n + ' rows, ' + lit + ' of them light a reading');
  ck('the drawn-text oracle found the SG pressure reading for steam_pressure (oracle not hollow)',
    (oracles.steam_pressure || []).indexOf(SG_READ) >= 0, JSON.stringify(oracles.steam_pressure));
  ck('every declared exclusion is still a drawn dependency (no stale exclusion)', staleEx.length === 0, staleEx.join(', ') || Object.keys(excl).length + ' readings');
  var handBad = [];
  Object.keys(HAND).forEach(function (k) { if (JSON.stringify(litBy[k] || []) !== JSON.stringify(HAND[k].slice().sort())) handBad.push(k + ' lit ' + JSON.stringify(litBy[k] || []) + ' hand ' + JSON.stringify(HAND[k])); });
  Object.keys(litBy).forEach(function (k) { if (!HAND[k]) handBad.push(k + ' lights ' + JSON.stringify(litBy[k]) + ' but is not in the hand table'); });
  ck('the lit set equals the HAND-WRITTEN alarm -> reading table (13 rows), independent of both derivations', handBad.length === 0,
    handBad.join(' | ') || Object.keys(HAND).length + ' rows');

  /* a critical-class example for the screenshots */
  var crit = await page.evaluate(function () { return window.__r.force('ctmt_press_hihi'); });
  ck('CTMT PRESS HI-HI (critical) turns the containment pressure reading red, solid red box, HI tag',
    crit.cued.length === 1 && crit.cued[0].id === 'bdCtmtPress' && crit.cued[0].color === RED && crit.cued[0].tag === 'HI' && crit.cued[0].line.indexOf('solid ') === 0, JSON.stringify(crit.cued));
  if (SHOTS) {
    var cb = await page.evaluate(function () { var e = document.querySelector('[data-item="bdCtmtPress"]'); var r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; });
    await page.screenshot({ path: path.join(ROOT, 'inbox', 'outline', 'ctmt_press_hihi_forced_zoom.png'),
      clip: { x: Math.max(0, cb.x - 260), y: Math.max(0, cb.y - 160), width: 520, height: 320 } });
  }

  /* ---- 3. CLEAR ------------------------------------------------------------------------------- */
  console.log('\n' + B + '3. The cue clears with the alarm' + X);
  var cl = await page.evaluate(function () { window.__r.force('sg_press_high'); return window.__r.clear(); });
  ck('all alarms clear -> no reading carries the cue', cl.length === 0, JSON.stringify(cl));
  if (SHOTS) {
    var bb = await page.evaluate(function (id) { var e = document.querySelector('[data-item="' + id + '"]'); var r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; }, SG_READ);
    await page.screenshot({ path: path.join(ROOT, 'inbox', 'outline', 'sg_press_before_clear_zoom.png'),
      clip: { x: Math.max(0, bb.x - 260), y: Math.max(0, bb.y - 160), width: 520, height: 320 } });
  }

  /* ---- 5. VITAL TILES: the box follows the ANNUNCIATOR, not the tile's band ------------------- */
  console.log('\n' + B + '5. Vital tiles: box and tag from the alarm on the tile\'s instrument' + X);
  /* Critic round 1 measured each of these wrong under a band-driven box: LO-LO and SUBCOOLING LOST drew
   * dashed amber, HIGH FLUX at 108.5 % drew nothing. Hand-written: alarm, tile, value (base units), cue. */
  var TILE_CASES = [
    { alarm: 'pzr_level_lolo',  tile: 'ims2immon9z', inst: 'pzr_level',         v: 10,    cls: 'ro-alarm-alarm',   tag: 'LO' },
    { alarm: 'subcooling_lost', tile: 'ims2immxl2s', inst: 'subcooling_margin', v: 1.5,   cls: 'ro-alarm-alarm',   tag: 'LO' },
    { alarm: 'high_flux',       tile: 'imrzl4b7g9m', inst: 'power_range',       v: 108.5, cls: 'ro-alarm-alarm',   tag: 'HI' },
    { alarm: 'sg_level_hihi',   tile: 'ims2imn1nny', inst: 'sg_level',          v: 92,    cls: 'ro-alarm-alarm',   tag: 'HI' },
    { alarm: 'sg_level_high',   tile: 'ims2imn1nny', inst: 'sg_level',          v: 80,    cls: 'ro-alarm-caution', tag: 'HI' },
    { alarm: 'pzr_pressure_low', tile: 'ims2immsvn6', inst: 'primary_pressure', v: 13.0,  cls: 'ro-alarm-caution', tag: 'LO' }
  ];
  var tBad = [];
  for (var ti = 0; ti < TILE_CASES.length; ti++) {
    var tc = TILE_CASES[ti];
    var on = await page.evaluate(function (c) { return window.__r.tileCase(c.tile, c.inst, c.v, c.alarm); }, tc);
    var off = await page.evaluate(function (c) { return window.__r.tileCase(c.tile, c.inst, c.v, null); }, tc);
    var col = tc.cls === 'ro-alarm-alarm' ? RED : AMBER, line = tc.cls === 'ro-alarm-alarm' ? 'solid' : 'dashed';
    if (on.err || on.cls.indexOf(tc.cls) < 0 || on.style !== line || on.lineColor !== col || on.tag !== tc.tag || on.tagColor !== col || on.shift > 0.01 || !on.inside)
      tBad.push(tc.alarm + ' on: ' + JSON.stringify(on));
    if (off.err || /ro-alarm/.test(off.cls) || off.style !== 'none' || off.tag)
      tBad.push(tc.alarm + ' value held, alarm clear: ' + JSON.stringify(off));
  }
  ck('each tile case: alarm in -> its box (solid red / dashed amber), tag, colour, no layout shift; same value with the alarm clear -> nothing',
    tBad.length === 0, tBad.slice(0, 3).join(' | ') || TILE_CASES.length + ' cases x 2');
  if (SHOTS) {
    for (var si = 0; si < 2; si++) {
      var sc = si ? TILE_CASES[0] : TILE_CASES[5];
      await page.evaluate(function (c) { return window.__r.tileCase(c.tile, c.inst, c.v, c.alarm); }, sc);
      var tb = await page.evaluate(function (id) { var e = document.querySelector('[data-item="' + id + '"]'); var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sc.tile);
      await page.screenshot({ path: path.join(ROOT, 'inbox', 'outline', si ? 'tile_pzr_level_lolo_alarm.png' : 'tile_pzr_press_low_caution.png'),
        clip: { x: Math.max(0, tb.x - 20), y: Math.max(0, tb.y - 10), width: tb.w + 40, height: tb.h + 20 } });
    }
    await page.evaluate(function () { window.__r.clear(); });
  }

  /* ---- 4. COST: compositor layers ------------------------------------------------------------- */
  console.log('\n' + B + '4. Compositor layers unchanged by the cue' + X);
  var cdp = await page.context().newCDPSession(page);
  var layers = null;
  cdp.on('LayerTree.layerTreeDidChange', function (e) { if (e.layers) layers = e.layers.length; });
  await cdp.send('LayerTree.enable');
  async function count() {
    layers = null;
    await page.evaluate(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); });
    await page.waitForTimeout(300);
    return layers;
  }
  await page.evaluate(function () { window.__r.clear(); });
  var off = await count();
  await page.evaluate(function () { window.__r.force('sg_press_high'); });
  var on = await count();
  await page.evaluate(function () { window.__r.clear(); });
  var off2 = await count();
  /* The claim is that the cue ADDS no compositor layer. CI run 50420578517 drew off 120 / on 117 / off 120: a layer
   * that is transient on CI's software compositor was absent at the 'on' sample. Fewer is not the defect; more is. */
  ck('layer count with the cue on is no more than off', off != null && on != null && on <= off && off2 === off, 'off ' + off + ', on ' + on + ', off again ' + off2);

  /* ---- 6. AN EMPTY DERIVATION IS NOT FROZEN FOR THE MOUNT ------------------------------------- */
  console.log('\n' + B + '6. Derived at cold shutdown (OTdT box prints nothing), then at power: the cue appears' + X);
  var cache = await page.evaluate(function () {
    var svc = RD.__dev.service(); svc.stop();
    function forced(id) {
      var s = JSON.parse(JSON.stringify(svc.assembleSnapshot()));
      (s.alarms || []).forEach(function (a) { a.state = a.id === id ? 'active_unacknowledged' : 'clear'; });
      RD.PwrBoard.render(s);
      return window.__r.cued().map(function (c) { return c.id; });
    }
    svc.selectPlant('pwr2', 'cold_shutdown', null, undefined);
    var cold = forced('otdt_approach'), modeCold = svc.assembleSnapshot().instruments.plant_mode;
    svc.selectPlant('pwr2', 'hot_full_power', null, undefined);
    var hot = forced('otdt_approach'), modeHot = svc.assembleSnapshot().instruments.plant_mode;
    return { cold: cold, hot: hot, modes: [modeCold, modeHot] };
  });
  ck('OTdT APPROACH forced at cold shutdown lights nothing (the box is masked there)', cache.cold.length === 0, JSON.stringify(cache));
  ck('…and the same mount at hot full power lights the OTdT/OPdT box (empty list re-derived on the mode change)',
    cache.hot.length === 1 && cache.hot[0] === 'bdDtMargin', JSON.stringify(cache));

  /* ---- 7. GEOMETRY AT TWO SCREEN SIZES -------------------------------------------------------- */
  console.log('\n' + B + '7. Geometry, all 13 lighting alarms in at once, at 1600x1000, 1366x768 and 1920x1080' + X);
  async function geomAt(pg, label) {
    await pg.evaluate(TOOLKIT);
    await pg.evaluate(function () { RD.__dev.service().stop(); return window.__r.grab(); });
    /* one alarm per reading direction: forcing HI and LO on one reading together blanks its tag by design */
    var g = await pg.evaluate(function (ids) { return window.__r.geom(ids); },
      Object.keys(HAND).filter(function (k) { return k !== 'tavg_dev_low' && k !== 'cooldown_rate_high'; }));
    var bad = [];
    g.forEach(function (x) {
      if (x.lineScreen < 2 - 0.05) bad.push(x.id + ' line ' + x.lineScreen + ' px');
      var floor = Math.min(9, 0.85 * x.digitScreen);   /* 9 px, or 0.85 of digits that are themselves under ~10.6 px */
      if (x.tagScreen < floor - 0.05) bad.push(x.id + ' tag ' + x.tagScreen + ' px (floor ' + floor.toFixed(2) + ', digits ' + x.digitScreen + ')');
      if (x.crossed.length) bad.push(x.id + ' crossed: ' + x.crossed.join(', ') + ' inner ' + JSON.stringify(x.inner));
      var hitsLeft = x.hits.filter(function (h) { return !(OVERLAP_DECLARED[x.id] && h.indexOf(OVERLAP_DECLARED[x.id].item) === 0); });
      if (OVERLAP_DECLARED[x.id] && hitsLeft.length === x.hits.length && label === OVERLAP_DECLARED[x.id].at) bad.push(x.id + ' declared overlap is gone: drop it from OVERLAP_DECLARED');
      if (hitsLeft.length) bad.push(x.id + ' box overlaps board text: ' + hitsLeft.join(', '));
      if (x.ctl.length) bad.push(x.id + ' box overlaps a control: ' + x.ctl.join(', '));
    });
    var scFit = await pg.evaluate(function () { var b = window.__r.scramFit(); RD.PwrBoard.render(window.__r.allClear(window.__r.clone())); return b; });
    ck(label + ': SCRAM / ROD MG captions inside the button border in every state (idle, armed, scrammed + every reset note, MG off/restore)', scFit.length === 0, scFit.slice(0, 3).join(' | ') || '10 states x 2 buttons, 0 px over');
    var onCtl = await pg.evaluate(function () { return window.__r.readoutsOnControls(); });
    ck(label + ': no reading, in band, sits on a button or control (#964: the ΔREF reading was 83 % under ROD MG)', onCtl.length === 0, onCtl.slice(0, 4).join(' | ') || 'every reading clear of every button');
    var clr = await pg.evaluate(function () {
      var e = document.querySelector('[data-item="imrr1gwi93j"]'), cs = getComputedStyle(e), r = e.getBoundingClientRect();
      var sc = +getComputedStyle(document.querySelector('.pwr-board-stage')).getPropertyValue('--bd-s') || 1;
      var lab = document.querySelector('[data-item="ims31tq7mgc"] > div');
      return { boxBottom: r.bottom + (parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth)) * sc, lineTop: lab ? lab.getBoundingClientRect().top : null };
    });
    if (!(clr.lineTop != null && clr.boxBottom <= clr.lineTop + 0.1)) bad.push('SG PRESS box bottom ' + clr.boxBottom.toFixed(1) + ' crosses the DUMP SETPOINT range line top ' + clr.lineTop);
    var lines = g.map(function (x) { return x.lineScreen; }), tags = g.map(function (x) { return x.tagScreen; });
    ck(label + ': box line >= 2 screen px, tag >= min(9 px, 0.85 x digits), tag/digits/unit inside the box (10 distinct readings), SG box clear of the DUMP SETPOINT range line, no box over neighbouring board text',
      bad.length === 0 && g.length === 10, bad.slice(0, 4).join(' | ') || (g.length + ' readings, line ' + Math.min.apply(null, lines) +
      '-' + Math.max.apply(null, lines) + ' px, tag ' + Math.min.apply(null, tags) + '-' + Math.max.apply(null, tags) + ' px, SG box bottom ' +
      clr.boxBottom.toFixed(1) + ' vs range line ' + clr.lineTop.toFixed(1)));
  }
  var small = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  small.on('pageerror', function (e) { errs.push(String(e.message)); });
  await small.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2&dev=1&board=classic', { waitUntil: 'networkidle', timeout: 90000 });
  try { if (await small.isVisible('#missionOverlay')) await small.click('#missionClose'); } catch (e) {}
  await small.waitForTimeout(800);
  var big = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  big.on('pageerror', function (e) { errs.push(String(e.message)); });
  await big.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2&dev=1&board=classic', { waitUntil: 'networkidle', timeout: 90000 });
  try { if (await big.isVisible('#missionOverlay')) await big.click('#missionClose'); } catch (e) {}
  await big.waitForTimeout(800);
  var hd = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  hd.on('pageerror', function (e) { errs.push(String(e.message)); });
  await hd.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2&dev=1&board=classic', { waitUntil: 'networkidle', timeout: 90000 });
  try { if (await hd.isVisible('#missionOverlay')) await hd.click('#missionClose'); } catch (e) {}
  await hd.waitForTimeout(800);
  await geomAt(big, '1600x1000');
  await geomAt(small, '1366x768');
  await geomAt(hd, '1920x1080');

  ck('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await browser.close(); srv.close();
  console.log('\n' + B + (nFail ? R + 'READOUT ALARM: FAIL' : G + 'READOUT ALARM: PASS') + X + '   ' + nPass + '/' + (nPass + nFail) + ' checks');
  if (INJ) {
    var caught = nFail > 0;
    console.log((caught ? G + 'INJECTION CAUGHT' : R + 'INJECTION MISSED') + X + ' — --inject=' + INJ + ' reddened ' + nFail + ' check(s).');
    process.exit(caught ? 0 : 1);
  }
  process.exit(nFail > 0 ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
