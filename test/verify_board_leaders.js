/* CLASSIC BOARD (?board=classic), 2026-12-26: the LEADERS table draws that board's lines alone. The new board's lines and readings are verify_card_drawing_ui.js. Goes with the classic code.
 * verify_board_leaders.js — the thin lines from a reading to its part on the desktop plant diagram (owner, 2026-12-24: "it's not clear
 * what they are referring to in the diagram to a new player"; "it would be beneficial to add leaders ... to most other indications").
 *
 * Read off the rendered page, never off the table (LEADERS, pwr_board_wiring.js): the reading each line belongs to and the part it must
 * end on are typed by hand in WANT below. The end is asked of the DRAWING (is this point inside that shape's ink), text is measured by
 * the ink of its letters. Four window sizes in the Mac's font and two in fonts as wide as GitHub's (wide_font.js); each at full power
 * and with every reading near a line at its widest, alarms in, both relief valves open and the pressurizer full.
 *
 * Run: node test/verify_board_leaders.js
 *      node test/verify_board_leaders.js --inject=part | start | cross | dome | name | ring | dim | thick
 *   An injection run exits 0 only when the gate CAUGHT it. */
'use strict';
var path = require('path'), http = require('http'), fs = require('fs');
var ROOT = path.join(__dirname, '..'), INJ = (process.argv.filter(function (a) { return a.indexOf('--inject=') === 0; })[0] || '').slice(9);
var W = '/ui/diagram/board/pwr_board_wiring.js', B = '/ui/diagram/board/pwr_board.js';
var INJECTS = {
  part:  { file: W, from: '[[881, 466], [863, 466]]', to: '[[881, 466], [872, 466]]' },                     // the heater line stops at the wall
  start: { file: W, from: '[[760, 556], [770, 556], [770, 573]]', to: '[[790, 556], [790, 556], [790, 573]]' },   // the cold leg's line starts nowhere
  cross: { file: W, from: '[[925, 301], [925, 281]]', to: '[[925, 340], [925, 281]]' },                     // through the tank's own pressure
  dome:  { file: W, from: "anchor: 'l', left: 951, top: 236", to: "anchor: 'l', left: 966, top: 244" },     // the tailpipe reading on the steam generator
  name:  { file: W, from: "caption: 'TAILPIPE'", to: "label: 'TAILPIPE'" },                                 // the defect of #673: a name nothing draws
  ring:  { file: W, from: "ims5gprvl7n: ['ims5gpdv96m'],", to: '' },
  dim:   { file: B, from: "g.classList.toggle('bd-dim', on &&", to: "g.classList.toggle('bd-dim', false &&" },
  thick: { file: B, from: "leadSvg.setAttribute('stroke-width', w);", to: "leadSvg.setAttribute('stroke-width', '1');" }
};
/* reading -> [its caption's tile or '', the part, a selector for the shapes the line must end on, the name a player reads there, widest text] */
var IT = function (id, sel) { return '[data-item="' + id + '"] ' + (sel || 'svg *'); }, PIPE = function (id) { return '[data-pipe="' + id + '"] polyline, polyline[data-pipe="' + id + '"]'; };
var WANT = {
  imsgt6qmdgx: ['imsgt6tl11c', 'the spray nozzle', IT('pressurizer', '[data-role="pzr-nozzle"]'), 'PZR SPRAY', null],
  ims5gq44zgr: ['ims5gp0aicx', 'the pressurizer\'s water', IT('pressurizer', '[data-role="pzr-water"]'), 'PZR TEMP', '888'],
  ims5gprvl7n: ['ims5gpdv96m', 'a heater rod', IT('pressurizer', '[data-role="pzr-rod"]'), 'HTR PWR', '100'],
  imrsgch20pv: ['', 'the tailpipe', PIPE('pms3tdwi5n9'), 'TAILPIPE', '888'],
  bdPrtPress:  ['', 'the relief tank', IT('imrsi2svtgn'), '', '888'],
  imrr4fnxhlc: ['', 'the hot leg', PIPE('pms2ktktnan'), '', '888'],
  imrr4g29a7c: ['', 'the cold leg', IT('ims3yt5oyp8'), '', '888'],
  ims31ngjkf8: ['', 'the steam line', PIPE('pmsgu7y5cn4'), '', '8888'],
  imsgupfprkp: ['', 'the turbine\'s steam pipe', PIPE('pmrr499yfkb'), '', '888'],
  imrqzuhzre3: ['', 'the condenser', IT('condenser'), '', '88']
};
var nPass = 0, nFail = 0;
function ck(name, ok, note) { if (ok) nPass++; else nFail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note && !ok ? '  — ' + note : '')); }

var MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
function serve() {
  return new Promise(function (ok) {
    var s = http.createServer(function (q, r) {
      var u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u);
      if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      var b = fs.readFileSync(f), j = INJECTS[INJ];
      if (j && u === j.file) { var t = b.toString(); if (t.split(j.from).length !== 2) { console.log('the injection\'s text is not in ' + u + ' exactly once'); process.exit(2); } b = t.replace(j.from, function () { return j.to; }); }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b);
    }).listen(0, '127.0.0.1', function () { ok(s); });
  });
}

/* the widest state, held: the plant is paused, a doctored copy of its last snapshot drawn, then each reading's digits set to their widest */
var TABS = require('./card_tabs');
var EXTREME = function (want) {
  var s = JSON.parse(JSON.stringify(RD.PwrBoard.lastSnapshot())), i = s.instruments, c = s.control_state || (s.control_state = {});
  s.metadata.sim_time += 1e5; i.porv_indicator = 'open'; i.safety_relief_active = true; i.pressurizer_level = i.pzr_level = 100; i.adv_valve = i.steam_dump_valve = 100;
  i.condenser_vacuum = 60; i.steam_flow = 1.2; c.spray_demand_pct = 100; c.spray_no_flow = 'auto';
  s.alarms = [{ id: 'cond_vac_low', priority: 'critical', state: 'active' }];   // the one alarm row that lights a reading with a line (verify_readout_alarm.js HAND)
  RD.PwrBoard.render(s);
  Object.keys(want).forEach(function (id) { if (!want[id][4]) return; var e = document.querySelector('.pwr-board-stage [data-item="' + id + '"]');
    [].forEach.call(e.childNodes, function (n) { if (n.nodeType === 3 && n.data.trim()) n.data = want[id][4]; }); });
};
var MEASURE = function (want) {
  var stage = document.querySelector('.pwr-board-stage'), S = stage.getBoundingClientRect(), k = S.width / 2400, cx = document.createElement('canvas').getContext('2d');
  function box(q) { return { l: (q.left - S.left) / k, r: (q.right - S.left) / k, t: (q.top - S.top) / k, b: (q.bottom - S.top) / k }; }
  function ink(n) {
    var t = n.data, w = t.trim(), a = t.indexOf(w), g = document.createRange(), cs = getComputedStyle(n.parentElement); g.setStart(n, a); g.setEnd(n, a + w.length);
    var q = g.getBoundingClientRect(), v = box(q); if (!q.width || cs.visibility === 'hidden') return null;
    v.s = w; v.id = (n.parentElement.closest('[data-item]') || stage).getAttribute('data-item');
    if (!n.parentElement.closest('svg')) { cx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; var m = cx.measureText(w), base = v.t + m.fontBoundingBoxAscent; v.t = base - m.actualBoundingBoxAscent; v.b = base + m.actualBoundingBoxDescent; v.r -= parseFloat(cs.letterSpacing) || 0; }
    return v;
  }
  var text = [], n, w = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  while ((n = w.nextNode())) if (n.data.trim() && !n.parentElement.closest('style, defs')) { var i = ink(n); if (i) text.push(i); }
  var keys = [].map.call(stage.querySelectorAll('button, input'), function (e) { var v = box(e.getBoundingClientRect()); v.s = 'key ' + (e.textContent || 'box'); v.id = (e.closest('[data-item]') || e).getAttribute('data-item'); return v; }).filter(function (v) { return v.r > v.l; });
  function hits(p, q, v, m) {   // does the segment p-q pass within m of the box? sampled every half px
    var len = Math.hypot(q[0] - p[0], q[1] - p[1]), c = Math.max(1, Math.ceil(len * 2));
    for (var j = 0; j <= c; j++) { var x = p[0] + (q[0] - p[0]) * j / c, y = p[1] + (q[1] - p[1]) * j / c; if (x > v.l - m && x < v.r + m && y > v.t - m && y < v.b + m) return true; } return false;
  }
  function away(p, v) { return Math.hypot(Math.max(v.l - p[0], 0, p[0] - v.r), Math.max(v.t - p[1], 0, p[1] - v.b)); }
  function inInk(e, p) {
    if (!e.isPointInFill || e.closest('defs')) return false;
    var m = e.getScreenCTM(), cs = getComputedStyle(e); if (!m || cs.display === 'none') return false;
    var pt = new DOMPoint(S.left + p[0] * k, S.top + p[1] * k).matrixTransform(m.inverse());
    return (cs.fill !== 'none' && e.localName !== 'polyline' && e.isPointInFill(pt)) || (cs.stroke !== 'none' && e.isPointInStroke(pt));
  }
  var svg = stage.querySelector('.bd-leads'), out = { rows: {}, ids: [], w: svg ? svg.getAttribute('stroke-width') * k : 0, r: [] };
  if (!svg) return out;
  [].forEach.call(svg.querySelectorAll('g'), function (g) {
    var id = g.getAttribute('data-of'), pts = g.querySelector('polyline').getAttribute('points').split(' ').map(function (q) { return q.split(',').map(Number); }), c = g.querySelector('circle'), end = pts[pts.length - 1]; out.ids.push(id);
    var row = out.rows[id] = {}, own = text.filter(function (t) { return t.id === id || (want[id] && t.id === want[id][0]); }); if (!want[id]) return;
    row.start = +Math.min.apply(null, own.map(function (t) { return away(pts[0], t); })).toFixed(1);
    row.dot = [+c.getAttribute('cx'), +c.getAttribute('cy')].join() === end.join(); out.r.push(+(c.getAttribute('r') * k).toFixed(2));
    var part = [].slice.call(stage.querySelectorAll(want[id][2])); row.shapes = part.length; row.on = part.some(function (e) { return inInk(e, end); });
    row.name = own.some(function (t) { return t.s === want[id][3]; }) || !want[id][3];
    row.cross = [];
    for (var j = 1; j < pts.length; j++) text.concat(keys).forEach(function (t) { if (hits(pts[j - 1], pts[j], t, 1)) row.cross.push(t.s); });
    // the reading and its caption against every other word and key: 3 px sideways, 1 px up and down
    row.crowd = []; own.forEach(function (a) { text.concat(keys).forEach(function (b) { if (own.indexOf(b) < 0 && a.l < b.r + 3 && b.l < a.r + 3 && a.t < b.b + 1 && b.t < a.b + 1) row.crowd.push(a.s + '/' + b.s); }); });
    row.bands = own.map(function (t) { return { x: S.left + t.l * k - 1, y: S.top + t.t * k, width: (t.r - t.l) * k + 2, height: (t.b - t.t) * k }; });
  });
  return out;
};
/* drawing under the words: the reading is hidden, its letters' place photographed, and anything brighter than a card counted */
async function under(page, ids, rows) {
  var bad = [];
  for (var id of ids) {
    var tiles = [id, WANT[id][0]].filter(Boolean);
    await page.evaluate(function (t) { t.forEach(function (i) { document.querySelector('.pwr-board-stage [data-item="' + i + '"]').style.opacity = 0; }); }, tiles);
    await page.waitForTimeout(60);
    for (var c of rows[id].bands) {
      var lit = await page.evaluate(async function (b) { var i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0);
        var d = x.getImageData(0, 0, c.width, c.height).data, n = 0; for (var k = 0; k < d.length; k += 4) if (Math.max(d[k], d[k + 1], d[k + 2]) > 60) n++; return n; }, (await page.screenshot({ clip: c })).toString('base64'));
      if (lit) bad.push(id + ' ' + lit + ' px');
    }
    await page.evaluate(function (t) { t.forEach(function (i) { document.querySelector('.pwr-board-stage [data-item="' + i + '"]').style.opacity = ''; }); }, tiles);
  }
  return bad;
}
function grade(at, m, full) {
  var ids = Object.keys(WANT), R = m.rows, f = function (t) { return ids.filter(function (i) { return !R[i] || !t(R[i]); }).map(function (i) { return i + ' ' + JSON.stringify(R[i]); }).join('; '); }, b;
  ck(at + 'exactly the ' + ids.length + ' lines that belong here', m.ids.slice().sort().join() === ids.slice().sort().join(), m.ids.join());
  b = f(function (r) { return r.start <= 13; }); ck(at + 'every line starts beside its own reading or its name (13 px at most)', !b, b);
  if (full) { b = f(function (r) { return r.shapes > 0 && r.on && r.dot; }); ck(at + 'every line ends, with its dot, inside the drawing of its own part', !b, b); }
  b = f(function (r) { return r.cross.length === 0; }); ck(at + 'no line passes through a word, a number or a button', !b, b);
  b = f(function (r) { return r.crowd.length === 0; }); ck(at + 'no reading with a line touches another word or a button', !b, b);
  if (full) { b = f(function (r) { return r.name; }); ck(at + 'PZR SPRAY, PZR TEMP, HTR PWR and TAILPIPE are on the screen beside their numbers', !b, b); }
}

(async function () {
  var server = await serve(), url = 'http://127.0.0.1:' + server.address().port + '/ui/shell.html?engine=pwr2&dev=1&board=classic', browser = await require('playwright').chromium.launch({ args: ['--mute-audio'] });
  try {
    var runs = [[1366, 768], [1600, 1000], [1920, 1080], [2391, 1293], [1366, 768, 1], [1600, 1000, 1]]; if (INJ) runs = [runs[1]];
    await Promise.all(runs.map(async function (v) {
      var at = v[0] + 'x' + v[1] + (v[2] ? ' wide font' : '') + ': ', ctx = await browser.newContext({ viewport: { width: v[0], height: v[1] }, reducedMotion: 'reduce' }), page = await ctx.newPage(), errs = [];
      if (v[2]) await require('./wide_font.js').add(page);
      page.on('pageerror', function (e) { errs.push(e.message); });
      await page.goto(url); await page.waitForSelector('#mainMenuBtn'); await page.waitForTimeout(1500);
      if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');
      await page.waitForTimeout(500);
      var m = await page.evaluate(MEASURE, WANT); grade(at + 'full power: ', m, true);
      ck(at + 'the line is 1 px and the dot 2 px on the screen', Math.abs(m.w - 1) < 0.02 && m.r.length > 0 && m.r.every(function (r) { return Math.abs(r - 2) < 0.03; }), m.w + ' ' + m.r.join());
      /* the plant runs for two seconds: nothing may touch the lines */
      var touched = await page.evaluate(function () { return new Promise(function (ok) { var n = 0, a = RD.PwrBoard.lastSnapshot().metadata.sim_time, o = new MutationObserver(function (l) { n += l.length; }); o.observe(document.querySelector('.bd-leads'), { attributes: true, childList: true, subtree: true });
        setTimeout(function () { o.disconnect(); ok([n, RD.PwrBoard.lastSnapshot().metadata.sim_time - a]); }, 2000); }); });
      ck(at + 'two seconds of a running plant change nothing in the lines', touched[0] === 0 && touched[1] > 0, touched.join());
      /* a walkthrough's ring round a reading takes its caption in, and dimming takes the line with its reading */
      var f = await page.evaluate(function (want) {
        var out = { ring: [], dim: null }, q = function (i) { return document.querySelector('.pwr-board-stage [data-item="' + i + '"]'); };
        Object.keys(want).forEach(function (id) { if (!want[id][0]) return; RD.PwrBoard.setStepOutlines(null); var h = RD.PwrBoard.haloElement(id), r = h.getBoundingClientRect(), c = q(want[id][0]).firstChild.getBoundingClientRect();
          if (!(r.left <= c.left + 0.5 && r.top <= c.top + 0.5 && r.right >= c.right - 0.5 && r.bottom >= c.bottom - 0.5)) out.ring.push(id); });
        var on = function (i) { return !document.querySelector('.bd-leads [data-of="' + i + '"]').classList.contains('bd-dim'); };
        RD.PwrBoard.setScope({ names: [], ids: ['ims5gprvl7n'] }); out.dim = [on('ims5gprvl7n'), on('imrqzuhzre3'), q('ims5gpdv96m').classList.contains('bd-lit')];
        RD.PwrBoard.setScope({ names: [], ids: ['porv'] }); out.porv = q('imrsgch20pv').classList.contains('bd-lit');
        RD.PwrBoard.setScope({ names: ['pressurizer'] }); out.region = ['imsgt6tl11c', 'ims5gp0aicx', 'ims5gpdv96m', 'imrsgch20pv'].every(function (i) { return q(i).classList.contains('bd-lit'); });
        RD.PwrBoard.setScope(null); out.back = on('imrqzuhzre3'); return out; }, WANT);
      ck(at + 'the ring round each pressurizer reading takes in its name', f.ring.length === 0, f.ring.join());
      ck(at + 'dimming: a line is lit with its reading and dark without it; the relief valve lights its tailpipe reading; the pressurizer region lights all four', f.dim.join() === 'true,false,true' && f.porv && f.region && f.back, JSON.stringify(f));
      await page.evaluate(function () { RD.__dev.service().stop(); });
      await TABS.settled(page); await page.evaluate(EXTREME, WANT);   // the running plant's last picture first, or it would be drawn over this one
      await page.waitForFunction(function () { var e = document.querySelector('.pwr-board-stage [data-item="imrqzuhzre3"]'); return /ro-alarm/.test(e.className) && !!e.querySelector('.ro-tag[data-tag="LO"]'); }, null, { timeout: 10000 }).catch(function () {});
      m = await page.evaluate(MEASURE, WANT); grade(at + 'widest numbers, alarms, valves open, pressurizer full: ', m, false);
      ck(at + 'the vacuum reading is in its alarm colour with its LO tag for this measurement', await page.evaluate(function () { var e = document.querySelector('.pwr-board-stage [data-item="imrqzuhzre3"]'); return /ro-alarm/.test(e.className) && !!e.querySelector('.ro-tag[data-tag="LO"]'); }));
      var u = await under(page, ['imsgt6qmdgx', 'ims5gq44zgr', 'ims5gprvl7n', 'imrsgch20pv', 'imrr4fnxhlc', 'imrr4g29a7c'], m.rows); ck(at + 'no drawing under the letters of the readings that moved, or of the two leg temperatures', u.length === 0, u.join('; '));
      if (process.env.SHOT) { await page.screenshot({ path: path.join(process.env.SHOT, 'extreme_' + v.join('_') + '.png') }); }
      ck(at + 'no page error', errs.length === 0, errs.join('; ')); await ctx.close();
    }));
    if (!INJ) { var pc = await browser.newContext({ viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true }), pp = await pc.newPage(); await pp.goto(url); await pp.waitForSelector('.pv-read', { state: 'attached' }); await pp.waitForTimeout(800);
      ck('phone: the desktop\'s lines are not drawn over its own', await pp.evaluate(function () { return !document.querySelector('.bd-leads'); })); await pc.close(); }
  } finally { await browser.close(); server.close(); }
  console.log('\n' + nPass + ' passed, ' + nFail + ' failed');
  if (INJ) { console.log(nFail ? 'injection ' + INJ + ': CAUGHT' : 'injection ' + INJ + ': MISSED'); process.exit(nFail ? 0 : 1); }
  process.exit(nFail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
