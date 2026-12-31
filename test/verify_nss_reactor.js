/* verify_nss_reactor.js: the NS Savannah's reactor drawing (NSS_CUTAWAY_SPEC 4.1). In a browser, because what counts is what stands on the
 * screen: each group moves its own rods and no others, by true inches, in the cut, above the head and in the close-up; after a scram the
 * carriages stand apart from their rods; one stuck rod shows. FAULTS are put into the served files; each must turn a check red. */
'use strict';
var fs = require('fs'), path = require('path'), pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); }
var UI = path.join(__dirname, '..', 'ui', 'nss'), URL = 'file://' + path.join(UI, 'reactor.html');
globalThis.RD = {}; require(path.join(UI, 'nss_console_data.js')); require(path.join(__dirname, '..', 'engines', 'nss', 'nss_data_reactor.js'));
var ITEMS = RD.nss.console.ITEMS, STROKE = RD.nss.data.reactor.rods.stroke_in.value;
/* the console's 21 dials, sorted into rows: the second, independent list of where each rod stands */
var DIALS = ITEMS.filter(function (i) { return i.kind === 'dial' && /^rod-/.test(i.id); }), rows = {}; DIALS.forEach(function (i) { (rows[Math.round(i.y / 20)] = rows[Math.round(i.y / 20)] || []).push(i); });
var CONSOLE = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return rows[k].sort(function (a, b) { return a.x - b.x; }).map(function (i) { return i.id.slice(4); }).join(' '); }).join(' / ');

async function look(b, fault) {
  var out = [], errs = []; function ck(n, ok, note) { out.push([n, !!ok, note]); }
  async function open(w, h) { var p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', function (e) { errs.push(e.message); });
    if (fault) await p.route('**/' + fault[1], function (r) { var s = fs.readFileSync(path.join(UI, fault[1]), 'utf8'), n = s.replace(fault[2], fault[3]); if (n === s) throw new Error('fault anchor lost: ' + fault[0]); r.fulfill({ contentType: /css$/.test(fault[1]) ? 'text/css' : 'text/javascript', body: n }); });
    await p.goto(URL); await p.waitForFunction(function () { return document.querySelector('.nss-rx .lift[transform]'); }, null, { timeout: 5000 }).catch(function () {}); return p; }
  try {
    var p = await open(1366, 768), r = await p.evaluate(function (STROKE) {
      var N = RD.nss, V = N.reactorView, G = N.reactorShape, o = {}, box = document.createElement('div'); document.body.appendChild(box); box.style.cssText = 'position:absolute;width:900px;height:768px;left:0;top:0'; box.innerHTML = V.svg({}); var el = box.firstChild, v = V.bind(el);
      var ids = [].concat.apply([], G.MAP).filter(Boolean), st = function () { var q = {}; ids.forEach(function (i) { q[i] = { height_in: 20, carriage_in: 20 }; }); return { rods: q, pick: 'A', power: 1, water: { in: 257, mid: 264, out: 272 }, level_in: null, flow: 1 }; };
      var X = function (n, c) { return +(/translate\(0 (-?[\d.]+)\)/.exec(n.querySelector(c).getAttribute('transform')) || [0, NaN])[1]; };
      o.map = G.MAP.map(function (q) { return q.filter(Boolean).join(' '); }).join(' / '); o.cut = V.SEEN.filter(function (q) { return !q.row; }).map(function (q) { return q.id.charAt(0); }).join(''); o.seen = V.SEEN.map(function (q) { return q.id.charAt(0); }).join('');
      o.sizes = [G.stroke === STROKE, Math.abs(G.core.hi - G.core.lo - 66) < 1.5, G.rod.lo === G.core.lo, Math.abs(G.rod.lo - G.rod.follower - STROKE) < 2, G.grid.hi - G.grid.lo > 88 && G.grid.hi - G.grid.lo < 96, G.drive.plate - G.drive.carriage > STROKE + 2];
      o.xs = V.SEEN.map(function (q) { return q.x; }).sort(function (a, b) { return a - b; }).every(function (x, i, a) { return !i || x - a[i - 1] > 3; });
      o.wrong = []; G.ORDER.forEach(function (g) { var s = st(); ids.forEach(function (i) { if (i.charAt(0) === g) s.rods[i] = { height_in: 33, carriage_in: 41 }; }); s.pick = g; v.set(s);
        el.querySelectorAll('.rod,.drive').forEach(function (n) { var mine = n.dataset.rod.charAt(0) === g, c = n.querySelector('.car'); if (X(n, '.lift') !== (mine ? -33 : -20) || (c && X(n, '.car') !== (mine ? -41 : -20)) || n.classList.contains('lit') !== mine) o.wrong.push(g + ':' + n.dataset.rod); }); });
      o.count = [el.querySelectorAll('.rod').length, el.querySelectorAll('.drive').length];
      var s = st(); s.rods.E1.stuck = true; v.set(s); o.off = [].map.call(el.querySelectorAll('.drive.off'), function (n) { return n.dataset.rod; }).join();
      /* on the screen: a rod 10 in higher stands 10 in higher, by the scale of the drawing */
      var k = el.getScreenCTM().a, a = el.querySelector('.rod[data-rod=A2] .absorb'), y0 = (v.set(st()), a.getBoundingClientRect().top); s = st(); s.rods.A2.height_in = 30; v.set(s); o.px = (y0 - a.getBoundingClientRect().top) / k;
      var glow = function (c) { return +getComputedStyle(el.querySelector(c + ' .glow')).opacity; }; s = st(); v.set(s); o.g1 = [glow('.p2'), glow('.p3')]; o.even = new Set([].map.call(el.querySelectorAll('.p3 .glow'), function (n) { return getComputedStyle(n).opacity; })).size; s.power = 0; v.set(s); o.g0 = glow('.p3');
      var fill = function (c) { return getComputedStyle(el.querySelector(c)).fill; }; s = st(); s.water = { in: 40, mid: 264, out: 340 }; v.set(s); o.col = [fill('.w-in'), fill('.w-out')]; s.level_in = 150; v.set(s); o.dry = [+el.querySelector('#rx-dry').getAttribute('height')]; s.level_in = null; v.set(s); o.dry.push(+el.querySelector('#rx-dry').getAttribute('height'));
      s.flow = 0; v.set(s); o.still = getComputedStyle(el.querySelector('.flow')).display;
      var T = [].map.call(el.querySelectorAll('text'), function (t) { var q = t.getBoundingClientRect(); return { t: t.textContent, x: q.left, r: q.right, y: q.top, b: q.bottom, s: parseFloat(getComputedStyle(t).fontSize) * k }; }); o.small = T.filter(function (t) { return t.s < 11 && t.t.length > 1; }).map(function (t) { return t.t + ' ' + t.s.toFixed(1); });
      var E = el.getBoundingClientRect(); o.cutoff = T.filter(function (t) { return t.x < E.left - 1 || t.r > E.right + 1; }).map(function (t) { return t.t; }); o.over = []; T.forEach(function (a, i) { T.slice(i + 1).forEach(function (b) { if (a.t.length > 1 && b.t.length > 1 && a.x < b.r && b.x < a.r && a.y + 3 < b.b && b.y + 3 < a.b) o.over.push(a.t + '/' + b.t); }); });
      box.remove(); return o; }, STROKE);
    ck('the map is the pattern of the console dials', r.map === CONSOLE, [r.map, CONSOLE]); ck('the cut is C A X A C, 13 drives show, and all six groups are among them', r.cut === 'CAXAC' && r.seen.length === 13 && 'ABCDEX'.split('').every(function (g) { return r.seen.indexOf(g) >= 0; }), r.seen);
    ck('sizes: stroke as the engine, absorber over the fuel, follower as long as the stroke, room for the carriage', r.sizes.every(Boolean), r.sizes); ck('no drive hides another', r.xs);
    ck('each group moves its rods, drives and light, and no others', !r.wrong.length && r.count[0] === 5 && r.count[1] === 26, [r.count, r.wrong.slice(0, 8)]); ck('ten inches out are ten inches on the drawing', Math.abs(r.px - 10) < 0.05, r.px); ck('a stuck rod is marked, alone', r.off === 'E1,E1', r.off);
    ck('the fuel glows with power, evenly in a pass, the inner pass more', r.g1[1] > r.g1[0] && r.g1[0] > 0.2 && r.g0 === 0 && r.even === 1, [r.g1, r.g0, r.even]); ck('water: color by temperature, a level when it is low, no arrows without flow', r.col[0] !== r.col[1] && r.dry[0] === 370 && r.dry[1] < 121 && r.still === 'none', [r.col, r.dry, r.still]);
    ck('words: 11 px or more at 1366 by 768, whole, none on another', !r.small.length && !r.cutoff.length && !r.over.length, [r.small, r.cutoff, r.over]);
    var q = await p.evaluate(function () { var P = RD.nss.reactorPage, s = P.state(); s.scram = 1; for (var i = 0; i < 20; i++) P.step(0.1); P.show(); return [s.rods.D1.height_in, s.rods.D1.carriage_in]; }); ck('scram: the rods are in after 2 s, the carriages still out', q[0] === 0 && q[1] > 55, q); await p.close();
    p = await open(390, 844); var m = await p.evaluate(function () { return { svgs: document.querySelectorAll('#pic svg.nss-rx').length, names: document.querySelectorAll('.nm').length, wide: document.documentElement.scrollWidth, moved: [].map.call(document.querySelectorAll('[data-rod=D1] .car'), function (n) { return n.getAttribute('transform'); }) }; });
    ck('phone: the reactor, the close-up under it, both moving, nothing too wide', m.svgs === 2 && !m.names && m.wide <= 390 && m.moved.length === 2 && m.moved.every(function (t) { return t === 'translate(0 -58)'; }), m); await p.close();
  } catch (e) { ck('the page works', false, e.message.split('\n')[0]); }
  ck('no error on the page', !errs.length, errs[0]); return out;
}
var D = 'nss_reactor_draw.js', S = 'nss_reactor_data.js', FAULTS = [
  ['two rods swapped on the map', S, "'E1', 'C1', 'D1'", "'D1', 'C1', 'E1'"], ['the cut one row over', S, 'ROWS: [MAP[2], MAP[1]', 'ROWS: [MAP[1], MAP[2]'], ['the back row left out', S, ', MAP[1], MAP[0]]', ', MAP[1]]'], ['another stroke', S, 'stroke: 58', 'stroke: 66'], ['absorber beside the fuel', S, 'tip: 193, lo: 104.5', 'tip: 193, lo: 94.5'], ['rows behind hidden', S, 'behind: 9.723 / 3', 'behind: 0'],
  ['carriage drawn on the rod', D, 'n(-r.carriage_in)', 'n(-r.height_in)'], ['rod drawn at its carriage', D, 'n(-r.height_in)', 'n(-r.carriage_in)'], ['rods move the wrong way', D, "'translate(0 ' + n(-r.height_in)", "'translate(0 ' + n(r.height_in)"], ['A lights for every group', D, 'group(id) === s.pick', "group(id) === 'A'"], ['stuck rod not marked', D, "g.classList.toggle('off', !!r.stuck)", "g.classList.toggle('off', false)"],
  ['close-up not moved', D, 'far() + near() + ', "(far() + near()).replace(/class=\"car\"/g, 'class=\"x\"') + "], ['glow ignores power', D, "'--glow3', n(Math.min(1, Math.sqrt(Math.max(0, s.power))))", "'--glow3', 1"], ['outer pass brightest', D, '* 0.436 / 0.564', '* 0.564 / 0.436'], ['one water color', D, 's.water[k]', 's.water.in'], ['level never shown', D, 's.level_in == null ? 400 : s.level_in', '400'], ['arrows without flow', D, "s.flow ? '' : 'none'", "''"],
  ['small words', 'nss_reactor.css', '.nm text { font: 8px', '.nm text { font: 5px'], ['names cut off', D, 'named ? -178', 'named ? -140'], ['two names in one place', D, "[-1, 232, 37", "[-1, 206, 37"], ['carriages fall with the rods', 'nss_reactor_page.js', 'r.carriage_in - 58 / 240 * dt', 'r.carriage_in - 58 / 1.6 * dt'], ['phone keeps the names', 'nss_reactor_page.js', 'names: !ph', 'names: true'], ['phone without the close-up', 'nss_reactor_page.js', "ph ? V.drives() : ''", "''"], ['a broken script', 'nss_reactor_page.js', "'use strict';", "'use strict'; setTimeout(function () { nothing(); }, 1);"]];
(async function () {
  var b = await pw.chromium.launch({ args: ['--mute-audio'] }), base = await look(b), fail = 0, blind = 0, hit = {}, at = 0;
  base.forEach(function (c) { if (!c[1]) fail++; console.log((c[1] ? 'PASS  ' : 'FAIL  ') + c[0] + (c[1] ? '' : '   ' + JSON.stringify(c[2]))); });
  await Promise.all([0, 1, 2, 3, 4, 5].map(async function () { while (at < FAULTS.length) { var f = FAULTS[at++], red = (await look(b, f)).filter(function (c) { return !c[1]; }); red.forEach(function (c) { hit[c[0]] = 1; }); if (!red.length) { blind++; console.log('BLIND ' + f[0]); } else if (process.argv[2] === '-v') console.log('caught ' + f[0] + ' <- ' + red.map(function (c) { return c[0].slice(0, 40); }).join(' | ')); } }));
  var idle = base.filter(function (c) { return !hit[c[0]]; }); idle.forEach(function (c) { console.log('IDLE  no fault turns it red: ' + c[0]); }); await b.close();
  console.log('verify_nss_reactor: ' + FAULTS.length + ' faults, ' + blind + ' blind, ' + idle.length + ' idle'); console.log(base.length + ' checks, ' + (fail + blind + idle.length) + ' failed'); process.exit(fail + blind + idle.length ? 1 : 0);
})();
