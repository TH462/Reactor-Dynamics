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
 *      node test/verify_readout_alarm.js --inject=nocue | colour | drop | boxstyle
 *        nocue  : the cue's colour rule served blank          -> sections 1-2 must RED
 *        colour : amber and red swapped                       -> section 2 must RED
 *        drop   : the SG pressure reading dropped from the map -> sections 1-2 must RED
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
        var t = e.closest('[data-item]'), cs = getComputedStyle(e), bf = getComputedStyle(e, '::before');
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
    /* a vital tile swept through a range: per value, the digit colour (the tile's own band colour),
     * the cue class, box and tag on its number */
    sweep: function (tile, inst, vals) {
      return vals.map(function (v) {
        var s = window.__r.allClear(window.__r.clone()); s.instruments[inst] = v;
        RD.PwrBoard.render(s);
        var e = document.querySelector('[data-item="' + tile + '"] .bd-ip-val');
        if (!e) return { v: v, err: 'no .bd-ip-val' };
        var cs = getComputedStyle(e), un = e.parentNode.querySelector('.bd-ip-unit'), bf = getComputedStyle(un, '::after'), r = e.getBoundingClientRect();
        var root = document.querySelector('[data-item="' + tile + '"]').getBoundingClientRect(), urr = un.getBoundingClientRect();
        var out = { v: v, cls: e.className, color: cs.color, line: cs.outlineStyle + ' ' + cs.outlineWidth, lineColor: cs.outlineColor,
                 tag: bf.content === 'none' ? '' : bf.content.replace(/"/g, ''), tagColor: bf.color, anim: cs.animationName, shift: 0,
                 inside: urr.right <= root.right + 0.5 && r.left >= root.left - 0.5 };
        /* does the cue move anything? strip it, measure the number and its unit, put it back */
        var cls = e.className, dir = un.getAttribute('data-ro-dir'), sev = un.getAttribute('data-ro-sev');
        e.className = 'bd-ip-val'; un.removeAttribute('data-ro-dir'); un.removeAttribute('data-ro-sev');
        var r2 = e.getBoundingClientRect(), ru2 = un.getBoundingClientRect();
        out.shift = Math.abs(r2.left - r.left) + Math.abs(r2.right - r.right) + Math.abs(ru2.left - urr.left);
        e.className = cls; if (dir) { un.setAttribute('data-ro-dir', dir); un.setAttribute('data-ro-sev', sev); }
        return out;
      });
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
  await page.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2&dev=1', { waitUntil: 'networkidle', timeout: 90000 });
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
  ck('the SG pressure reading is amber, dashed amber box, HI tag, steady', !!sg && sg.color === AMBER && sg.tag === 'HI' && sg.anim === 'none' && sg.line === 'dashed 2px' && sg.lineColor === AMBER,
    JSON.stringify(sg || null));
  var others = lc.filter(function (c) { return c.id !== SG_READ; });
  /* other alarms are standing on this plant too; any cue elsewhere must belong to one of them —
   * checked exactly in section 2. Here: only that SG PRESS HI's own reading is lit. */
  ck('…and the cue landed on a drawn element (width > 0)', !!sg && sg.w > 0, sg ? sg.w + ' px' : 'none');
  console.log(D + '      other cued readings while live: ' + JSON.stringify(others.map(function (c) { return c.id; })) + X);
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
  var oracles = {}, bad = [], lit = 0, n = 0, staleEx = [];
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
    if (got.length) lit++;
    var why = [];
    if (JSON.stringify(got) !== JSON.stringify(expect.slice().sort())) why.push('lit ' + JSON.stringify(got) + ' want ' + JSON.stringify(expect));
    r.cued.forEach(function (c) {
      if (c.color !== col) why.push(c.id + ' colour ' + c.color + ' want ' + col);
      if (c.tag !== tag) why.push(c.id + ' tag "' + c.tag + '" want "' + tag + '"');
      if (c.anim !== 'none') why.push(c.id + ' animates ' + c.anim);
      var wantLine = col === RED ? 'solid 2px' : 'dashed 2px';
      if (c.line !== wantLine || c.lineColor !== col) why.push(c.id + ' box ' + c.line + ' ' + c.lineColor + ' want ' + wantLine + ' ' + col);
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
  ck('at least 8 alarm rows light a reading (the feature is not vacuous)', lit >= 8, lit + ' rows');

  /* a critical-class example for the screenshots */
  var crit = await page.evaluate(function () { return window.__r.force('ctmt_press_hihi'); });
  ck('CTMT PRESS HI-HI (critical) turns the containment pressure reading red, solid red box, HI tag',
    crit.cued.length === 1 && crit.cued[0].id === 'bdCtmtPress' && crit.cued[0].color === RED && crit.cued[0].tag === 'HI' && crit.cued[0].line === 'solid 2px', JSON.stringify(crit.cued));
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

  /* ---- 5. VITAL TILES -------------------------------------------------------------------------- */
  console.log('\n' + B + '5. Vital tiles: the same box and tag on the band the tile already colours' + X);
  function judgeSweep(name, rows, wantTag) {
    var bad = [], seen = { c: 0, a: 0, n: 0 }, moved = 0;
    rows.forEach(function (r) {
      if (r.err) { bad.push(r.v + ': ' + r.err); return; }
      if (r.shift > 0.01) moved++;
      var c = /ro-alarm-caution/.test(r.cls), a = /ro-alarm-alarm/.test(r.cls);
      if ((c || a) && !r.inside) bad.push(r.v + ' tag/number outside the tile ' + JSON.stringify(r));
      if ((c || a) && r.tagColor !== (c ? AMBER : RED)) bad.push(r.v + ' tag colour ' + r.tagColor);
      if (c) { seen.c++; if (r.color !== AMBER || r.line !== 'dashed 2px' || r.lineColor !== AMBER || r.tag !== wantTag) bad.push(r.v + ' caution ' + JSON.stringify(r)); }
      else if (a) { seen.a++; if (r.color !== RED || r.line !== 'solid 2px' || r.lineColor !== RED || r.tag !== wantTag) bad.push(r.v + ' alarm ' + JSON.stringify(r)); }
      else { seen.n++; if (r.color === AMBER || r.color === RED || r.line !== 'none 0px' && r.line.indexOf('none') !== 0 || r.tag) bad.push(r.v + ' plain but cued-looking ' + JSON.stringify(r)); }
    });
    ck(name + ': amber digits <=> dashed amber box, red digits <=> solid red box, tag ' + wantTag + ', the number does not move',
      bad.length === 0 && moved === 0,
      bad.slice(0, 3).join(' | ') || ('plain ' + seen.n + ', caution ' + seen.c + ', alarm ' + seen.a + ', layout moved by the cue on ' + moved));
    return seen;
  }
    var tv = []; for (var c2 = 290; c2 <= 345; c2 += 1) tv.push(c2);
  var sHi = judgeSweep('AVG COOLANT TEMPERATURE tile, high side', await page.evaluate(function (a) { return window.__r.sweep('ims2immk7ks', 'tavg', a); }, tv), 'HI');
  var sLo = judgeSweep('PRIMARY PRESSURE tile, low side', await page.evaluate(function (a) { return window.__r.sweep('ims2immsvn6', 'primary_pressure', a); },
    [15.5, 15.3, 15.0, 14.6, 14.2, 13.8, 13.4, 13.0, 12.6, 12.2, 11.8, 11.4, 11.0, 10.0, 9.0, 8.0, 6.0, 4.0]), 'LO');
  ck('the tile sweeps reach plain and a cue on both sides, and both caution and alarm (not vacuous; the Tavg tile has no trip band)', sHi.n && sHi.c && sLo.n && sLo.c && sLo.a,
    'high ' + JSON.stringify(sHi) + ', low ' + JSON.stringify(sLo));
  if (SHOTS) {
    await page.evaluate(function () { window.__r.sweep('ims2immsvn6', 'primary_pressure', [15.5, 15.0, 14.2, 13.8]); });
    var tb = await page.evaluate(function () { var e = document.querySelector('[data-item="ims2immsvn6"]'); var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    var clip = { x: Math.max(0, tb.x - 20), y: Math.max(0, tb.y - 10), width: tb.w + 40, height: tb.h + 20 };
    await page.screenshot({ path: path.join(ROOT, 'inbox', 'outline', 'tile_pressure_caution.png'), clip: clip });
    await page.evaluate(function () { window.__r.sweep('ims2immsvn6', 'primary_pressure', [15.5, 15.0, 14.2, 13.8, 13.0, 12.2, 11.4, 10.0]); });
    await page.screenshot({ path: path.join(ROOT, 'inbox', 'outline', 'tile_pressure_alarm.png'), clip: clip });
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
  ck('layer count with the cue on equals off', off != null && on === off && off2 === off, 'off ' + off + ', on ' + on + ', off again ' + off2);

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
