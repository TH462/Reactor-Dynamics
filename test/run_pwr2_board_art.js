/* run_pwr2_board_art.js — the redrawn board components say what state they are in.
 *
 * STATIC layer: each component is built in a small fake DOM and driven through update(); nothing here
 * steps a plant or opens a browser. It asks what a player can read off the drawing: is the turbine
 * turning, is steam in it, is the pump on, how far open is the valve, is the relief valve passing.
 * run_pwr2_board.js proves the PROPS are right; before this runner nothing proved the art used them
 * for the turbine, the tower and the valves (2026-12-22).
 *
 * Run: node test/run_pwr2_board_art.js      (every check is replayed against the mutations below)
 */
'use strict';
var fs = require('fs'), path = require('path');
global.setTimeout = function () { return 0; };   // the page's own timers never fire here: a check drives every beat itself
var DIR = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components');
global.window = globalThis; global.setInterval = function () { return 1; };   // the checks run in one go, so no timer ever fires here; a real one kept each injection's pipe kit and all its drawings (27 MB each) until the runner ran out of memory
var RD = globalThis.RD = globalThis.RD || {};
var CSS = '';   // the last built component's injected stylesheet
global.document = { createElementNS: function (ns, t) { return node(t); }, getElementById: function () { return null; }, createElement: function () { return {}; }, head: { appendChild: function (s) { CSS = s.textContent; } } };

function node(tag, attrs) {
  var n = { tag: tag, attrs: {}, style: { setProperty: function (k, v) { n.style[k] = v; } }, children: [] };
  Object.keys(attrs || {}).forEach(function (k) {
    if (k === 'style') Object.keys(attrs.style).forEach(function (s) { n.style[s] = attrs.style[s]; });
    else if (k === 'ref') { if (attrs.ref) attrs.ref(n); } else n.attrs[k] = attrs[k]; });
  n.setAttribute = function (k, v) { n.attrs[k] = String(v); };
  n.getAttribute = function (k) { return n.attrs[k] == null ? null : String(n.attrs[k]); };
  n.appendChild = function (c) { c.parentNode = n; n.children.push(c); return c; };
  n.insertBefore = function (c, b) { c.parentNode = n; var i = n.children.indexOf(b); n.children.splice(i < 0 ? n.children.length : i, 0, c); return c; };
  n.removeAttribute = function (k) { delete n.attrs[k]; };
  Object.defineProperty(n, 'nextSibling', { get: function () { var q = n.parentNode; return q ? q.children[q.children.indexOf(n) + 1] || null : null; } });
  n.removeChild = function (c) { n.children.splice(n.children.indexOf(c), 1); return c; };
  Object.defineProperty(n, 'firstChild', { get: function () { return n.children[0] || null; } });
  Object.defineProperty(n, 'childNodes', { get: function () { return n.children; } });
  return n;
}
function h(tag, attrs) {
  var n = node(tag, attrs);
  (function add(l) { l.forEach(function (c) { if (Array.isArray(c)) add(c); else if (c && c.tag) n.appendChild(c); }); })([].slice.call(arguments, 2));
  return n;
}
(0, eval)(fs.readFileSync(path.join(DIR, '..', 'board_h.js'), 'utf8'));
function glow() { RD.BoardH.softGlow = function () { return { def: node('g'), paint: 'glow', setColor: function () {} }; }; }
glow();

function build(name, cfg) {
  var u = 0, tc = function (ph, t) { return ph === 'empty' ? { bore: 'none', flow: 'none', empty: true } : { bore: ph + '@' + t, flow: ph + '~' + t }; };
  var kit = { SIZES: { small: 4, medium: 8, large: 12 }, FLUIDS: { steam: { bore: 'steamBore', flow: 'steamFlow' }, coldWater: { bore: 'cw', flow: 'cwf' }, coolWater: { bore: 'cw', flow: 'cwf' } },
    phaseTempColor: tc, setFlowSpeed: function () {}, flange: function () { return node('g', { 'data-role': 'flange' }); }, pipe: function () { return h('g', null, h('line'), h('line'), h('line')); },
    flowLine: function () { return h('polyline', { 'data-run': 1 }); } };
  var no = function () {}, fake = { createKit: function () { return kit; }, watchScale: function () { return function () {}; }, phaseTempColor: tc, fluidAt: tc, dress: no, follow: no, seat: no, pointsAttr: window.StdPipe.pointsAttr, BUBBLE: '#e8eaeb',
    streakPath: function () { return window.StdPipe.streakPath.apply(null, arguments); }, markOf: function (c) { return c + '+'; },
    STEAM: window.StdPipe.STEAM, steamFlow: function () { return window.StdPipe.steamFlow.apply(null, arguments); }, frothAt: window.StdPipe.frothAt, measure: window.StdPipe.measure, apart: window.StdPipe.apart, comets: window.StdPipe.comets, tailOf: window.StdPipe.tailOf, LANES: window.StdPipe.LANES, lane: function () { return null; }, beat: function () { return no; } };
  // the pump gets the real pipe kit: its necks are pipes, and their dashes are what is graded
  var c = RD.BoardComps[name].build(cfg || {}, { h: h, uid: function (p) { return p + (++u); }, onControl: function () {},
    StdPipe: name === 'Pump' ? window.StdPipe : cfg && cfg.real ? Object.assign({}, window.StdPipe, { watchScale: cfg.scaled ? function (e, f) { f(0.6); return function () {}; } : fake.watchScale }) : fake });
  c.all = []; (function walk(n) { c.all.push(n); n.children.forEach(walk); })(c.el);
  c.find = function (f) { return c.all.filter(f); };
  c.port = function (id) { return c.find(function (n) { return n.attrs['data-port'] === id; })[0]; };
  c.filled = function (v) { return c.find(function (n) { return n.attrs.fill === v; }).length; };
  return c;
}
var shown = function (n) { return n.style.display !== 'none'; };
var lum = function (hex) { return [1, 3, 5].reduce(function (a, i, k) { return a + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k]; }, 0); };
var runOf = function (c) { return c.find(function (n) { return n.attrs['data-run']; })[0]; };   // the marks through a valve's bore

function suite(ck) {
  /* ---- ports: pipes are routed off these; a moved one bends the pipe ---- */
  var PORTS = { 'Turbine and Generator': 'steam-in 314,115 left|exhaust-out 560,225 down', 'Cooling Tower': 'hot-in 238,101 left|cold-out 206.5,214 left',
    'Pump': 'suction -35.00,0.00 left|discharge 15.00,-40.00 up', 'Valve': 'a 40,70 left|b 100,70 right', 'Valve Horizontal': 'a 41,70 left|b 99,70 right',
    'Valve Vertical': 'a 70,41 up|b 70,99 down', 'PORV': 'in 85,154 down|out 52,124 left', 'Atmospheric Dump': 'in 60,90 down',
    'Condenser': 'steam-in 506,185 up|steam-in-2 254,185 up|bypass-in 230,229 left|cw-return 530,239 right|cw-supply 530,285 right|condensate-out 455,362 down' };
  Object.keys(PORTS).forEach(function (n) {
    var got = build(n).find(function (e) { return e.attrs['data-port']; }).map(function (e) { return e.attrs['data-port'] + ' ' + e.attrs.cx + ',' + e.attrs.cy + ' ' + e.attrs['data-dir']; }).join('|');
    ck(n + ': ports where the pipes expect them', got === PORTS[n], got);
  });
  /* a blur is re-rasterised whenever anything invalidates its tile (#613); hidden hover rings are the standing exception */
  var blur = ['Turbine and Generator', 'Cooling Tower', 'Pump', 'Condenser', 'Atmospheric Dump'].filter(function (n) { return build(n).find(function (e) { return e.tag === 'feGaussianBlur'; }).length; });
  ck('no blur filter in the turbine, the tower, the pump, the condenser or the atmospheric dump', !blur.length, blur.join());

  /* ---- turbine ---- */
  var t = build('Turbine and Generator');
  var steam = t.find(function (n) { return n.tag === 'g' && 'display' in n.style; });
  var read = function (flow, rpm) { t.update({ flowFrac: flow, rpmFrac: rpm }); var m = t.find(function (n) { return /^tgScroll/.test(n.style.animation || ''); });
    return { steam: steam.filter(shown).length, op: +steam[0].attrs.opacity, moving: m.length, rate: m[0] ? m[0].__animRate : 0, sym: m.every(function (e) { return e.__animSym >= 2; }), port: t.port('steam-in').attrs['data-active'],
      fills: t.find(function (n) { return n.tag === 'g' && n.attrs.fill && n.attrs.fill !== 'none'; }).map(function (n) { return n.attrs.fill; }).join() }; };
  var full = read(1, 1), low = read(0.2, 1), coast = read(0, 0.4), stop = read(0, 0);
  ck('turbine: steam fills it with flow, more at full flow than at 20 %', full.steam === 3 && full.op > low.op + 0.3, full.op + ' / ' + low.op);
  ck('turbine: no steam and dead ports once the governor shuts, while the rotor still turns', coast.steam === 0 && coast.port === '0' && coast.moving === 2, JSON.stringify(coast));
  ck('turbine: blades and windings run at a rate set by speed, and declare their repeat', full.moving === 2 && full.rate > 2 * coast.rate && coast.rate > 0 && full.sym, full.rate + ' / ' + coast.rate);
  ck('turbine: stopped is still and dull, so it reads as stopped in one frame', stop.moving === 0 && stop.fills.split(',').every(function (f, i) { return f !== full.fills.split(',')[i]; }) && coast.fills === full.fills, stop.fills + ' / ' + full.fills);

  /* the shaft turns one way: a scroll that ran up, or gaps drawn in the strip's own colour, still "animates" */
  var tb = build('Turbine and Generator'), tCss = CSS;
  var gapEl = tb.find(function (n) { return n.tag === 'path' && /l14,6/.test(n.attrs.d || ''); })[0], strips = tb.find(function (n) { return n.tag === 'g' && n.children.length === 10 && n.attrs.fill && n.attrs.fill !== 'none'; })[0];
  tb.update({ flowFrac: 1, rpmFrac: 1 }); var contrast = lum(strips.attrs.fill) - lum(gapEl.attrs.stroke), dOn = gapEl.attrs.d;
  ck('turbine: dark gaps cross bright blades, and scroll down', contrast > 100 && +gapEl.attrs.strokeWidth >= 4 && tb.all.indexOf(gapEl) > tb.all.indexOf(strips) &&
    /tgScrollBlade\{to\{transform:translateY\(24px\)/.test(tCss), contrast + ' ' + tCss);
  // the outline a walkthrough draws copies the still machine without its clip paths, so nothing may rely on one there
  tb.update({ flowFrac: 0, rpmFrac: 0 });
  var out = gapEl.attrs.d.split('M').filter(Boolean).filter(function (s) { var q = s.split(/[ ,l]+/).map(Number), r = strips.children.filter(function (b) { return Math.abs(b.attrs.x + b.attrs.width / 2 - q[0] - 7) < 0.1; })[0].attrs;
    return q[1] - 2.5 < r.y || q[1] + 6 + 2.5 > r.y + r.height; });
  ck('turbine: stopped, every blade gap lies inside its own row; turning, there is one in hand above', !out.length && gapEl.attrs.d.length > 60 && dOn.length > gapEl.attrs.d.length, out.join(' | '));

  /* THE CLASSIC BOARD KEEPS 1.12'S TURBINE, line for line: every element with its attributes in four states, against the sum the file of 9e3c2920 (before the drum) gives in this same harness */
  var tgSum = function (cfg) { var c = build('Turbine and Generator', cfg), out = ''; [[1, 1], [0.4, 1], [0, 0.4], [0, 0]].forEach(function (q) { c.update({ flowFrac: q[0], rpmFrac: q[1], hpFrac: q[0], lpFrac: 1 }); (function walk(e) { out += e.tag + JSON.stringify(e.attrs) + JSON.stringify(Object.assign({}, e.style)) + '('; e.children.forEach(walk); out += ')'; })(c.el); });
    return require('crypto').createHash('sha256').update(out).digest('hex').slice(0, 12); };
  RD.BoardChoice = { classic: true }; var tgOld = tgSum(); delete RD.BoardChoice;
  ck('turbine: the classic board has the one of 1.12', tgOld === '583d402db448', tgOld);
  /* THE NEW BOARD'S (owner, 2026-12-28): steam in at the middle of the high-pressure part and out at both ends, up into the drum over it, on to the middle of the low-pressure part. Desktop (over the condenser's neck) and phone (its own floor) */
  RD.BoardChoice = { classic: false }; var tgN = [build('Turbine and Generator', { neck: 500, width: 214.5, height: 117 }), build('Turbine and Generator')]; delete RD.BoardChoice;
  var rowsOf = function (c) { return c.find(function (n) { return n.tag === 'g' && n.children.length === 12 && n.attrs.fill && n.attrs.fill !== 'none'; })[0].children.map(function (b) { return [+b.attrs.x + b.attrs.width / 2, +b.attrs.height]; }); }, byRole = function (c, r) { return c.find(function (n) { return n.attrs['data-role'] === r; })[0]; };
  var shape = tgN.map(function (c) { var r = rowsOf(c), hp = r.slice(0, 6), mid = (hp[0][0] + hp[5][0]) / 2, x = byRole(c, 'reheater-steam'), lead = x && x.children[0].attrs.d.match(/[\d.]+/g).map(Number), y = x && Math.max.apply(0, x.children[2].attrs.d.match(/[A-Z][^A-Z]*/g).map(function (q) { return q[0] === 'V' ? +q.slice(1) : 0; }));
    return !!x && hp.every(function (q, i) { return Math.abs(q[0] + hp[5 - i][0] - 2 * mid) < 0.01 && q[1] === hp[5 - i][1]; }) && hp[0][1] > hp[1][1] && hp[1][1] > hp[2][1] && y > 40 && y < 93 && lead[lead.length - 3] === 520 && !!byRole(c, 'reheater-water') ? 1 : 0; }).join('');
  ck('turbine, new board: the high-pressure rows grow both ways from the middle, the drum lies over the casing and leads to the middle of the low-pressure part, water at its bottom', shape === '11', shape);
  var tgS = tgN[0], tgR = function (hp, lp) { tgS.update({ flowFrac: hp ? 1 : 0, rpmFrac: 1, hpFrac: hp, lpFrac: lp }); var x = byRole(tgS, 'reheater-steam'), i = byRole(tgS, 'hp-steam'); return [shown(i) ? +i.attrs.opacity : 0, shown(x) ? +x.attrs.opacity : 0]; };
  var tgA = tgR(1, 1), tgB = tgR(0.5, 1), tgC = tgR(0.5, 0.5), tgD = tgR(0, 0.4), tgE = tgR(0, 0);
  ck('turbine, new board: the drum and the low-pressure part follow their own steam, not the high-pressure part\'s', tgA[0] === 1 && tgA[1] === 1 && tgB[0] < 0.7 && tgB[1] === 1 && tgC[1] === tgC[0] && tgD[0] === 0 && tgD[1] > 0.5 && tgE[1] === 0, JSON.stringify([tgA, tgB, tgC, tgD, tgE]));
  tgS.paintLeg('steam-in', { bore: '#123456', flow: '#ffffff', phase: 'steam', temp: 272 }); var tgX = byRole(tgS, 'reheater-steam');
  ck('turbine, new board: the drum\'s steam has the colour of the steam in the pipe', tgX.children[0].attrs.stroke === '#123456' && tgX.children[2].attrs.fill === '#123456', tgX.children[0].attrs.stroke + ' ' + tgX.children[2].attrs.fill);

  /* ---- tower ---- */
  var c = build('Cooling Tower');
  var plume = c.find(function (n) { return n.children[0] && n.children[0].attrs['class'] === 'ct-puff'; })[0], rain = c.find(function (n) { return n.attrs['data-role'] === 'streaks'; });
  var tow = function (heat, cool) { c.update({ heatFrac: heat, coolingFlow: cool }); return { vapor: shown(plume), k: +(/scale\(([\d.]+)/.exec(plume.attrs.transform) || [])[1], d: +plume.children[0].attrs['fill-opacity'], rain: rain[0].attrs['class'], op: shown(rain[0]) ? +rain[0].children[1].attrs['stroke-opacity'] : 0 }; };
  var hi = tow(1, 80), mid = tow(0.3, 80), idle = tow(0, 80), off = tow(0, 0);
  ck('tower: vapor grows and thickens with heat, none without it', hi.vapor && hi.k > mid.k && hi.d > mid.d && mid.vapor && !idle.vapor, JSON.stringify([hi, mid, idle]));
  ck('tower: water falls while circulating water runs, gone when it stops', idle.rain === 'flow-streak' && idle.op > 0.4 && off.rain === '' && off.op === 0, JSON.stringify(off));

  /* ---- condenser (its level map, scale and NORM band are graded in the page by verify_board_playtest) ---- */
  /* THE CLASSIC BOARD KEEPS 1.12'S CONDENSER, line for line (it had been given the new board's; 2026-12-28): every element with its attributes, at power and with the cooling lost, against the sum the file of 967c60b4 gives in this same harness.
   * The other looks have their own: a pipe and drops (the new phone layout), a neck and drops (the new desktop) */
  var sig = function (classic, cfg) { RD.BoardChoice = { classic: classic }; var c = build('Condenser', cfg), out = '', n = 0; delete RD.BoardChoice;
    [{ steamLoad: 100, hotwellLevel: 50, coolingFlow: 80, temp: 45, normLo: 42, normHi: 58 }, { steamLoad: 0, hotwellLevel: 0, coolingFlow: 0, temp: 60 }].forEach(function (p) { c.update(p); (function walk(e) { n++; out += e.tag + JSON.stringify(e.attrs) + JSON.stringify(Object.assign({}, e.style)) + '('; e.children.forEach(walk); out += ')'; })(c.el); });
    return { n: n, sum: require('crypto').createHash('sha256').update(out).digest('hex').slice(0, 12), rain: /condensate-drops/.test(out), neck: /condenser-neck/.test(out) }; };
  var sOld = sig(true), sPhone = sig(false), sDesk = sig(false, { neck: 435, slim: true });
  ck('condenser: the classic board has the one of 1.12, the new board its own', sOld.sum === '2810d79f431a' && !sOld.rain && sPhone.rain && !sPhone.neck && sDesk.rain && sDesk.neck, JSON.stringify([sOld, sPhone, sDesk]));
  RD.BoardChoice = { classic: false }; var k = build('Condenser'); delete RD.BoardChoice; var role = function (r) { return k.find(function (n) { return n.attrs['data-role'] === r; }); }, wtr = role('hotwell-water')[0];
  var dashes = role('streaks'), line = k.find(function (n) { return n.tag === 'line'; })[0], drain = k.find(function (n) { return n.attrs.x === 447; })[1];
  var con = function (o) { k.update(Object.assign({ steamLoad: 100, hotwellLevel: 50, coolingFlow: 80, temp: 45 }, o)); return { run: dashes.filter(function (d) { return shown(d) && d.attrs['class'] === 'flow-streak'; }).length, seen: dashes.filter(shown).length,
    cold: k.find(function (n) { return n.attrs.stroke === 'water@25'; }).length, warm: k.find(function (n) { return n.attrs.stroke === 'water@39'; }).length, h: +wtr.attrs.height, line: shown(line), drain: shown(drain) }; };
  var kOn = con({}), kOff = con({ coolingFlow: 0 }), kIdle = con({ steamLoad: 0 }), kDry = con({ hotwellLevel: 0 });
  ck('condenser: dashes run through both passes with cooling water, gone when it is lost', kOn.run === 2 && kOff.seen === 0, JSON.stringify([kOn, kOff]));
  ck('condenser: the pass going out is warmer than the pass coming in, by the load', kOn.cold === 1 && kOn.warm === 1 && kIdle.cold === 2 && kIdle.warm === 0, JSON.stringify([kOn, kIdle]));
  ck('condenser: empty shows no water, no water line and a dark outlet', kOn.h > 50 && kOn.line && kOn.drain && kDry.h === 0 && !kDry.line && !kDry.drain, JSON.stringify([kOn, kDry]));
  // the outline copies the drawing without its clip paths: nothing may reach past the shell, whose lower right corner steps in at x 494
  con({ hotwellLevel: 0 }); var wide = k.find(function (n) { return n.tag === 'rect' && n.attrs.clipPath && +n.attrs.x + +n.attrs.width > 494 && +n.attrs.y + +n.attrs.height > 305; }).length + (+wtr.attrs.x + wtr.attrs.width > 494 ? 1 : 0);
  // hardware over the hotwell's water line at the top of the normal band (58 %, y 278.2), or over the scale (x under 293)
  var low = k.find(function (n) { return n.tag === 'rect' && n.parentNode.tag !== 'clipPath' && n.attrs.x > 243 && n.attrs.x + n.attrs.width < 482 && n.attrs.y < 278 && n.attrs.y + n.attrs.height > 278; }).length, tubeL = role('condenser-tube').map(function (n) { return n.attrs.d.match(/[\d.]+/g).map(Number); });
  ck('condenser: hardware stands clear of the scale and the normal band, contents inside the shell', !wide && !low && tubeL.length === 3 && tubeL.every(function (q) { return Math.min(q[0], q[2]) > 293 && q[1] + 3 < 278; }), wide + ' ' + low + ' ' + JSON.stringify(tubeL));

  con({ hotwellLevel: 85 }); var at = function (n) { return k.all.indexOf(n); }, tubesAll = k.find(function (n) { return n.tag === 'path' && n.attrs.d && /^M[\d.]+,[\d.]+ H[\d.]+$/.test(n.attrs.d); });
  ck('condenser: the water line lies on the water, and high water is drawn over the tubes', line.attrs.y1 === wtr.attrs.y && line.attrs.y2 === wtr.attrs.y && tubesAll.length === 6 && tubesAll.every(function (n) { return at(n) < at(wtr); }), [line.attrs.y1, line.attrs.y2, wtr.attrs.y, tubesAll.length].join(' '));
  // cooling water runs in (leftward) through the lower pass and out (rightward) through the upper one
  var runs = dashes.map(function (n) { var q = n.children[0].attrs.d.match(/[\d.]+/g).map(Number); return { dir: q[2] - q[0], y: q[1] }; }).sort(function (a, b) { return a.y - b.y; });
  ck('condenser: the upper pass runs out to the right, the lower pass in to the left', runs.length === 2 && runs[0].dir > 0 && runs[1].dir < 0, JSON.stringify(runs));
  var inl = role('exhaust-inlet')[0], st0 = k.find(function (n) { return n.tag === 'rect' && n !== inl && /SteamGrad/.test(n.attrs.fill || ''); })[0];
  ck('condenser: steam fills the way in from the turbine', !!inl && +inl.attrs.x === +st0.attrs.x + +st0.attrs.width && +inl.attrs.x + +inl.attrs.width === 517 && inl.attrs.opacity === st0.attrs.opacity, '');
  var vb = k.find(function (n) { return n.tag === 'svg'; })[0].attrs.viewBox;
  ck('condenser: the viewBox the pipes are routed to', vb === '214 168 332 212', vb);

  /* ---- pump ---- */
  var p = build('Pump'), wheel = p.find(function (n) { return n.style.transformBox === 'fill-box'; })[0], vanes = wheel.children[0];
  p.update({ running: false, speed: 1, temp: 20 }); var pOff = { a: wheel.style.animation, f: vanes.attrs.fill, port: p.port('discharge').attrs['data-active'] };
  p.update({ running: true, speed: 0.3, temp: 20 }); var r3 = wheel.__animRate;
  p.update({ running: true, speed: 1, temp: 20 }); var pOn = { a: wheel.style.animation, f: vanes.attrs.fill, port: p.port('discharge').attrs['data-active'] };
  ck('pump: off is still with a dark wheel, on turns with a bright one', !pOff.a && /rcpSpin/.test(pOn.a) && pOff.f !== pOn.f && pOff.port === '0' && pOn.port === '1', JSON.stringify([pOff, pOn]));
  ck('pump: spin rate follows speed, six vanes declared', wheel.__animRate > 1.5 * r3 && wheel.__animSym === 6 && vanes.children.length === 6, r3 + ' / ' + wheel.__animRate);
  // rcpSpin turns clockwise. The first vane stands at 12 o'clock, so a tip that trails lies left of the shaft (x < 0).
  var xs = vanes.children[0].attrs.d.match(/-?[\d.]+,/g).map(parseFloat);
  ck('pump: vane tips trail the rotation (backward-curved)', Math.min.apply(null, xs) < -15 && Math.max.apply(null, xs) < 5 && /rcpSpin\{to\{transform:rotate\(360deg\)\}\}/.test(CSS), xs.join(' '));

  /* ---- every pump as it stands on the three boards: the outlet leaves along the casing's edge, the way the wheel throws it ---- */
  var bad = { edge: [], wide: [], shaft: [], pipe: [], mouth: [] }, table = [];
  PLACED().forEach(function (P) {
    var c = build('Pump', P.it), wh = c.find(function (n) { return n.attrs['data-role'] === 'pump-wheel'; })[0];
    var sense = parseFloat(/scale\(([-\d.]+)/.exec(wh.attrs.transform)[1]) > 0 ? 1 : -1;       // +1 clockwise: a mirrored group turns the other way, vanes and all
    var tip = 33.84 * Math.abs(parseFloat(/scale\(([-\d.]+)/.exec(wh.attrs.transform)[1]));
    var pt = function (id) { var a = c.port(id).attrs, v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[a['data-dir']]; return { x: +a.cx, y: +a.cy, v: v, dir: a['data-dir'] }; };
    var o = pt('discharge'), s = pt('suction'), along = o.x * o.v[0] + o.y * o.v[1], n = [o.x - along * o.v[0], o.y - along * o.v[1]], e = Math.hypot(n[0], n[1]);
    // clockwise on a screen: the rim at r moves along (-ry, rx)
    var throws = e ? sense * (-n[1] * o.v[0] + n[0] * o.v[1]) / e : 0, pts = function (r) { return c.find(function (q) { return q.attrs['data-role'] === r; })[0].attrs.d.match(/-?[\d.]+,-?[\d.]+/g).map(function (q) { return q.split(',').map(Number); }); };
    var side = function (q) { return e ? (q[0] * n[0] + q[1] * n[1]) / e : 0; }, shell = pts('pump-casing'), far = Math.max.apply(null, shell.map(side));
    // a welded outlet (the coolant pump) starts on its pipe's own wall and has thickened to the casing's edge 11 points on, without a dent; a bolted one starts on that edge
    var weld = P.it.psize === 'large', lead = weld ? shell.slice(0, 11).map(side) : [side(shell[0])];
    if (!(throws > 0.99 && Math.abs(lead[lead.length - 1] - far) < 0.05 && (!weld || Math.abs(lead[0] - e - 8.4) < 0.05 && lead.every(function (v, i) { return !i || v >= lead[i - 1]; })) && far > tip + 3)) bad.edge.push(P.name + ' ' + [throws.toFixed(2), lead[0].toFixed(1), lead[lead.length - 1].toFixed(1), far.toFixed(1)]);
    // the fluid's edge, walked against the rotation from the throat to the tongue: the radius only ever shrinks, and by more than 3 px in all
    var rr = pts('pump-fluid').slice(2, -2).map(function (q) { return Math.hypot(q[0], q[1]); });
    if (!(rr.length > 50 && rr.every(function (r, i) { return !i || r <= rr[i - 1] + 0.01; }) && rr[0] - rr[rr.length - 1] > 2.9)) bad.wide.push(P.name + ' ' + rr[0].toFixed(1) + ' to ' + rr[rr.length - 1].toFixed(1));
    if (Math.abs(s.x * s.v[1] - s.y * s.v[0]) > 0.01 || side([s.x, s.y]) > far - 3 && s.v[0] * n[0] + s.v[1] * n[1] > 0) bad.shaft.push(P.name);
    // the edges of the suction's opening are in the casing's wall: none runs on over the water to the wheel (owner, 2026-12-26)
    var mo = pts('pump-suction').map(function (q) { return Math.hypot(q[0], q[1]); }); if (mo.length !== 4 || Math.min.apply(null, mo) < tip + 0.5) bad.mouth.push(P.name + ' ' + mo.map(function (v) { return v.toFixed(1); }) + ' wheel ' + tip.toFixed(1));
    // the pipe at each port: its next corner straight out from the flange
    ['suction', 'discharge'].forEach(function (id) {
      var q = pt(id), X = P.it.left + P.it.width / 2 + q.x, Y = P.it.top + P.it.height / 2 + q.y, got = P.next(id);
      if (!got || Math.abs((got[0] - X) * q.v[1] - (got[1] - Y) * q.v[0]) > 0.01 || (got[0] - X) * q.v[0] + (got[1] - Y) * q.v[1] < 1) bad.pipe.push(P.name + ' ' + id + ' ' + [X, Y] + ' to ' + got);
    });
    table.push(P.name + ': in ' + s.dir + ', out ' + o.dir + ' off the ' + (n[0] < -1 ? 'left' : n[0] > 1 ? 'right' : n[1] < 0 ? 'top' : 'bottom') + (sense < 0 ? ' (mirror)' : ''));
  });
  ck('pump: on every board the outlet lies on the casing\'s edge, along the way the rim moves there', table.length === 9 && !bad.edge.length, bad.edge.join(' | ') + ' of ' + table.length);
  ck('pump: every casing widens with the rotation, tongue to throat', !bad.wide.length, bad.wide.join(' | '));
  ck('pump: every suction runs to the shaft', !bad.shaft.length, bad.shaft.join());
  ck('pump: the suction opens through the rim, no line of it lies over the water or the blades', !bad.mouth.length, bad.mouth.join(' | '));
  ck('pump: every pipe meets its flange and runs straight out of it', !bad.pipe.length, bad.pipe.join(' | '));
  suite.table = table;

  /* ---- the necks: the pipe's fluid and dashes through the flange (owner, 2026-12-22) ---- */
  var np = build('Pump', { psize: 'medium', suctionAngle: 90, dischargeAngle: 270, width: 60, height: 60 });
  var K = window.StdPipe.createKit(h), neckOf = function (id) { return np.find(function (n) { return n.attrs['data-neck'] === id; })[0]; };
  var stopsOf = function (id) { return np.find(function (n) { return n.tag === 'linearGradient' && (id === 'suction' ? /In$/ : /Out$/).test(n.attrs.id); })[0].children.map(function (s) { return s.attrs.stopColor || s.attrs['stop-color']; }); };
  var lastStop = function (id) { var g = np.find(function (n) { return n.tag === 'linearGradient' && (id === 'suction' ? /In$/ : /Out$/).test(n.attrs.id); })[0].children[1]; return g.attrs['stop-color'] || g.attrs.stopColor; };
  np.update({ running: true, speed: 1, temp: 40 });
  // a pipe up into the suction flange (0,30) from (0,130), one up out of the discharge flange (-18,-30) to (-18,-130)
  var neck = function (id, from, to, moving, rev) {
    var pp = K.pipe({ x1: from[0], y1: from[1], x2: to[0], y2: to[1], d: 8, fluid: { phase: 'water', temp: id === 'suction' ? 40 : 220 }, dir: 1 }), fl = pp.childNodes[2], len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    var t = +fl.getAttribute('data-dash-t'), dr = +fl.getAttribute('data-dash-dir') < 0 ? -1 : 1, atEnd = (id === 'suction') !== (to[1] < from[1]);
    np.joinPipe(id, { t: t, drawn: dr, len: len, atEnd: atEnd, offset: +(fl.getAttribute('stroke-dashoffset') || fl.attrs.strokeDashoffset) });
    np.paintLeg(id, { bore: pp.childNodes[1].attrs.stroke, flow: fl.attrs.stroke, moving: moving, speed: 2, rev: !!rev, sys: '', still: 0.25 });
    var nk = neckOf(id), q = nk.getAttribute('points').split(' ').map(function (s) { return s.split(',').map(Number); }), face = id === 'suction' ? [0, 30] : [-18, -30];
    var sN = Math.hypot(face[0] - q[0][0], face[1] - q[0][1]), sP = atEnd ? len : 0, off = function (n) { var tt = +n.getAttribute('data-dash-t'), d = +n.getAttribute('data-dash-dir'); return (d < 0 ? 25 : -25) * tt; };
    var gap = (((off(nk) + sN) - (off(fl) + sP)) % 25 + 25) % 25; gap = Math.min(gap, 25 - gap);
    var gap0 = ((+nk.getAttribute('stroke-dashoffset') + sN - +(fl.attrs.strokeDashoffset) - sP) % 25 + 25) % 25; gap0 = Math.min(gap0, 25 - gap0);
    return { bore: lastStop(id) === pp.childNodes[1].attrs.stroke, dash: nk.attrs.stroke === fl.attrs.stroke, gap: Math.max(gap, gap0), up: (q[1][1] - q[0][1]) * (+nk.getAttribute('data-dash-sign')) < 0,
      play: nk.style.animationPlayState, op: marks(nk).length, out: Math.max(sN, Math.hypot(face[0] - q[q.length - 1][0], face[1] - q[q.length - 1][1])), over: Math.min(sN, Math.hypot(face[0] - q[q.length - 1][0], face[1] - q[q.length - 1][1])), cyc: +nk.getAttribute('data-dash-cyc') };
  };
  var nS = neck('suction', [0, 130], [0, 30], true), nD = neck('discharge', [-18, -30], [-18, -130], true), nO = neck('discharge', [-18, -30], [-18, -130], false), nR = neck('discharge', [-18, -30], [-18, -130], true, true);
  ck('pump: each neck carries its own pipe\'s colour and dash colour at the flange', nS.bore && nS.dash && nD.bore && nD.dash && stopsOf('suction')[0] !== undefined && lastStop('suction') !== lastStop('discharge'), JSON.stringify([nS, nD]));
  ck('pump: the necks run through their flanges, to the shaft and to the casing', nS.over > 1.7 && nD.over > 1.7 && nS.out > 29 && nD.out > 28, JSON.stringify([nS.over, nS.out, nD.over, nD.out]));
  ck('pump: a dash crosses each flange without a step, moving or held', nS.gap < 0.02 && nD.gap < 0.02, nS.gap + ' ' + nD.gap);
  ck('pump: the dashes run into the suction and out of the discharge at the pipe\'s speed, and turn round with it', nS.up && nD.up && !nR.up && nS.play === 'running' && Math.abs(nD.cyc - 0.52) < 0.001, JSON.stringify([nS, nD, nR]));
  ck('pump: with no flow the necks show water and no marks, as the pipe does', nO.play === 'paused' && nO.op === 0 && nD.op > 0 && nO.bore, JSON.stringify(nO));
  np.paintLeg('suction', { bore: '#101a22', flow: '#101a22', moving: false, speed: 0, rev: false, sys: '', still: 0.25 });
  ck('pump: an empty pipe has an empty neck', lastStop('suction') === '#101a22' && neckOf('suction').attrs.stroke === '#101a22', lastStop('suction'));

  var arcs = p.find(function (n) { return n.attrs['data-rcp-cav-arcs']; })[0], cav = function (on, run) { p.update({ running: run, speed: 1, temp: 20, cavitating: on, shake: 2 }); return shown(arcs) ? 1 : 0; };
  var cv = [cav(true, true), cav(false, true), cav(true, false)].join('');
  ck('pump: vibration marks while it cavitates, none when it does not or is stopped', cv === '100', cv);
  var rings = p.find(function (n) { return n.attrs['data-pump-cav']; }), bub = function (o) { p.update(Object.assign({ running: true, speed: 1, temp: 20 }, o)); return rings.filter(shown).length; };
  var bs = [0, 1, 2, 3].map(function (n) { return bub({ bubbles: n }); }).concat(bub({ bubbles: 3, running: false }), bub({ bubbles: 3, contents: 'steam' }), bub({})).join('');
  ck('pump: cavitation bubbles, one to three rings of six; none in a stopped pump, in steam or by default', bs === '0123000' && rings.length === 3 && rings.every(function (g) { return g.childNodes.length === 6; }), bs);

  /* ---- ball valves ---- */
  ['Horizontal', 'Vertical'].forEach(function (o) {
    var v = build('Valve ' + o), F = 'water@20', open = o === 'Vertical' ? 90 : 0;
    var ball = v.find(function (n) { return /^rotate/.test(n.style.transform || ''); })[0];
    var st = function (f, flow, ph) { v.update({ openFrac: f, contents: ph || 'water', temp: 20, flow: flow }); return { n: v.filled(F), rot: parseFloat(ball.style.transform.slice(7)), dash: shown(runOf(v)), act: v.port('b').attrs['data-active'] }; };
    var op = st(1, true), still = st(1, false), shut = st(0, false), dry = st(1, true, 'empty');
    ck(o + ' ball valve: open, the fluid colour runs through ball and walls; shut, it stops at a ball turned across', op.n === 2 && op.rot === open && op.act === '1' && shut.n === 1 && shut.rot === open + 90 && shut.act === '0', JSON.stringify([op, shut]));
    ck(o + ' ball valve: open with no flow still shows the fluid, an empty line shows none', still.n === 2 && dry.n === 0, JSON.stringify([still, dry]));
    ck(o + ' ball valve: dashes and live ports only while it passes flow', op.dash && op.act === '1' && !still.dash && still.act === '0' && !shut.dash && !dry.dash && dry.act === '0', JSON.stringify([op, still, shut, dry]));
  });

  /* ---- throttle valve: the gap under the gate IS the opening ---- */
  var g = build('Valve', { psize: 'medium' }), gate = g.find(function (n) { return n.tag === 'rect' && n.attrs.width === 16; })[0], BORE = 10.1, FLOOR = 70 + BORE / 2;   // the bore is its pipe's (2026-12-26)
  var gap = function (f) { g.update({ openFrac: f, contents: 'steam', temp: 272, flow: f > 0 }); return +(FLOOR - (+gate.attrs.y + +gate.attrs.height)).toFixed(2); };
  var gaps = [0, 0.05, 0.5, 1].map(gap);
  ck('throttle valve: gate on the floor shut, half the bore at 50 %, clear of it at 100 %', Math.abs(gaps[0]) < 0.01 && Math.abs(gaps[2] - BORE / 2) < 0.01 && Math.abs(gaps[3] - BORE) < 0.01, gaps.join(' '));
  ck('throttle valve: 5 % open still shows a gap (2 px at playing size)', gaps[1] >= 3 && gaps[1] < gaps[2], String(gaps[1]));

  var needle = g.find(function (n) { return n.tag === 'line' && n.style.transition; })[0], tip = function (f, flow, ph) { g.update({ openFrac: f, contents: ph || 'steam', temp: 272, flow: flow }); return Math.round(needle.attrs.x2); };
  var tips = [tip(0, false), tip(0.5, true), tip(1, true)];
  ck('throttle valve: the needle sweeps from left (shut) over the top to right (open)', tips[0] < 60 && tips[1] === 70 && tips[2] > 80, tips.join(' '));
  var th = function (f, flow, ph) { tip(f, flow, ph); return g.filled('steam@272') + (shown(runOf(g)) ? 'd' : '') + g.port('b').attrs['data-active']; };
  var tv = [th(1, true), th(1, false), th(0, false), th(1, true, 'empty')].join(' ');
  ck('throttle valve: the bore holds the line\'s colour, dashes and live ports only while it passes flow, an empty line is dark', tv === '1d1 10 10 00', tv);
  g.update({ openFrac: 1, contents: 'steam', temp: 272, flow: true }); var ws = [shown(runOf(g))]; g.update({ openFrac: 1, contents: 'water', temp: 40, flow: true }); ws.push(shown(runOf(g)), g.find(function (n) { return n.attrs.className === 'flow'; }).length);
  ck('throttle valve: steam and water both run through on the pipe\'s own marks; the valve has none of its own', ws.join() === 'true,true,0', ws.join());

  /* ---- relief valve ---- */
  var r = build('PORV'), disc = r.find(function (n) { return /^translateY/.test(n.style.transform || ''); })[0];
  var pv = function (o, f) { r.update({ open: o, flowing: f }); return disc.style.transform + ' ' + r.filled('steamBore') + ' ' + r.port('out').attrs['data-active']; };
  var ps = [pv(false, false), pv(true, true), pv(true, false)].join(' | ');
  ck('relief valve: disc seated and outlet dark shut; lifted and steam-coloured open; lifted but dark when isolated',
    ps === 'translateY(12px) 1 0 | translateY(0px) 2 1 | translateY(0px) 1 0', ps);

  // on a pressurizer full of water both sides must be the colour of the pipes they stand between
  var wv = function (o) { r.update({ open: o, flowing: o, contents: 'water', temp: 345, outContents: 'water', outTemp: 150 }); return [r.filled('water@345'), r.filled('water@150'), r.filled('steamBore')].join(''); };
  var wat = [wv(true), wv(false)]; r.update({ open: true, flowing: true, contents: 'steam', temp: 345, outContents: 'steam', outTemp: 150 });
  wat.push([r.filled('steam@345'), r.filled('steam@150'), r.filled('water@345') + r.filled('water@150')].join(''));
  ck('relief valve: passing water it is water-coloured inlet, outlet and plume; seated, the inlet only; back on steam, steam', wat.join(' ') === '120 110 110', wat.join(' '));

  /* ---- atmospheric dump ---- */
  var a = build('Atmospheric Dump');
  var part = function (c, r) { return c.find(function (n) { return n.attrs['data-role'] === r; }); };
  var dump = function (f) {
    a.update({ openFrac: f, contents: 'steam', temp: 272 });
    var up = -parseFloat(part(a, 'adv-plug')[0].attrs.transform.split(' ')[1]), ds = part(a, 'adv-disc')[0].attrs, sp = part(a, 'adv-spring')[0].attrs.d.match(/,[\d.]+/g).map(function (q) { return +q.slice(1); });
    var on = shown(part(a, 'adv-plume')[0]), cl = part(a, 'adv-cloud').map(function (n) { return n.attrs; });
    var span = function (lo, hi) { return on ? Math.max.apply(null, cl.map(hi)) - Math.min.apply(null, cl.map(lo)) : 0; };
    return { gap: +(+part(a, 'adv-inlet')[0].attrs.y - ds.y - ds.height + up).toFixed(2), spring: +(sp[sp.length - 1] - sp[0]).toFixed(1), tall: Math.round(span(function (q) { return +q.cy - q.ry; }, function (q) { return +q.cy + +q.ry; })), wide: Math.round(span(function (q) { return +q.cx - q.rx; }, function (q) { return +q.cx + +q.rx; })),
      top: Math.min.apply(null, cl.map(function (q) { return q.cy - q.ry; })), foot: Math.max.apply(null, cl.map(function (q) { return +q.cy + +q.ry; })), left: Math.min.apply(null, cl.map(function (q) { return q.cx - q.rx; })), lit: shown(part(a, 'relief-lit')[0]), right: Math.max.apply(null, cl.map(function (q) { return +q.cx + +q.rx; })),
      steam: [part(a, 'adv-inlet')[0], part(a, 'adv-outlet')[0]].map(function (n) { return n.attrs.fill === 'steam@272' ? 1 : 0; }).join(''), port: a.port('in').attrs['data-active'] };
  };
  var A0 = dump(0), A25 = dump(0.25), A100 = dump(1), aAll = JSON.stringify([A0, A25, A100]);
  ck('atmospheric dump: the disc is on its seat shut, a quarter of the way up at 25 %, right up at 100 %, and the spring closes with it',
    A0.gap === 0 && A25.gap === 2.5 && A100.gap === 10 && A0.spring > A25.spring && A25.spring > A100.spring && A100.spring > 6, aAll);
  ck('atmospheric dump: no plume shut; at 100 % at least 1.7 times as tall and long as at 25 %', A0.tall === 0 && A25.tall > 8 && A100.tall >= 1.7 * A25.tall && A100.wide >= 1.7 * A25.wide, aAll);
  var A3 = dump(0.03), jetAt = function () { return part(a, 'adv-jet')[0].attrs.d.match(/-?[\d.]+/g).map(Number); }, jl = jetAt();
  ck('atmospheric dump: the plume leaves to the LEFT of the vent, 12 px long or more from the first opening', A3.wide >= 30 && jl[2] < jl[0] - 30 && A100.right < 37 && A100.wide > 2 * A100.tall * 0.9, JSON.stringify([A3, jl]));
  ck('atmospheric dump: the plume at 100 % stays under the gauge row, over the steam pipe and short of the STEAM tile', A100.top >= 10 && A100.foot <= 105 && 1071 + A100.left * 0.4 >= 957 + 76, aAll);
  /* ONE SIGN ON EVERY RELIEF VALVE (owner, 2026-12-23): the body lights while it passes, and only then */
  var litOf = function (cfg, up) { var c = build('PORV', cfg); return up.map(function (u) { c.update(Object.assign({ contents: 'steam', temp: 340, outContents: 'steam', outTemp: 110 }, u)); return shown(c.find(function (n) { return n.attrs['data-role'] === 'relief-lit'; })[0]) ? 1 : 0; }).join(''); }, UPS = [{ open: false }, { open: true, flowing: true }, { open: true, flowing: false }, { open: false }];
  ck('relief valves: PORV, safety and atmospheric dump all light their bodies while they pass steam; the PORV behind a shut block valve does not', litOf({}, UPS) === '0100' && litOf({ control: false }, UPS) === '0100' && !A0.lit && A25.lit && A100.lit && A3.lit, litOf({}, UPS) + ' ' + litOf({ control: false }, UPS));
  a.update({ flowing: false }); var dry = dump(1); a.update({ flowing: true }); var wet = dump(1);
  ck('atmospheric dump: open with no steam behind it the disc is up, with no light, no plume and a dark outlet; steam back, all three', dry.gap === 10 && !dry.lit && dry.tall === 0 && dry.steam === '10' && dry.port === '0' && wet.lit && wet.tall === A100.tall && wet.steam === '11', JSON.stringify([dry, wet]));
  ck('atmospheric dump: the inlet holds the line\'s steam throughout, the outlet only while it lifts', A0.steam === '10' && A25.steam === '11' && A0.port === '0' && A25.port === '1', aAll);
  a.update({ openFrac: 0.3, contents: 'steam', temp: 272 }); var pf = a.find(function (n) { return /^advPuff/.test(n.style.animation || ''); }), pa = pf.map(function (n) { return n.style.animation + n.style.animationDelay; }).join(), pr = pf.map(function (n) { return n.__animRate; });
  a.update({ openFrac: 0.6, contents: 'steam', temp: 272 }); ck('atmospheric dump: a new opening changes the puffs\' pace and does not restart them', pf.length === 5 && pf.map(function (n) { return n.style.animation + n.style.animationDelay; }).join() === pa && pf.every(function (n, i) { return n.__animRate > pr[i]; }), pa);

  /* ---- a tee is one piece of pipe (owner, 2026-12-23): no flange, no wall across the mouth, the branch's colour into the main's ---- */
  [['Tee', { teeOrient: 'down', psize: 'large', branchSize: 'small' }, 1], ['Tee', { teeOrient: 'left', psize: 'small', branchSize: 'small' }, 1], ['Cross', { psize: 'large', branchSize: 'small' }, 2]].forEach(function (q) {
    var te0 = build(q[0], Object.assign({ real: true, legA: 'in', legB: 'out', legC: 'in' }, q[1])), kids = [], sw = function (n) { return parseFloat(n.attrs['stroke-width'] || n.attrs.strokeWidth); };
    te0.legEls('a').bore.parentNode.children.forEach(function (n) { kids.push(n.attrs['data-role'] === 'tee-weld' ? 'w' : n.attrs['data-role'] === 'tee-mix' ? 'x' : n.tag !== 'polyline' ? '' : n.attrs['data-dash-cyc'] ? 'm' : n === te0.legEls(['a', 'b', 'c', 'd'].filter(function (i) { return te0.port(i) && te0.legEls(i).bore === n; })[0] || 'a').bore ? 'b' : 'w'); });
    te0.joinPipe('a', { t: 0, w: 0, drawn: 1, len: 50, atEnd: true, side: 1, offset: 0 }); te0.paintLeg('a', { bore: '#112233', flow: '#000000', moving: true, speed: 1, rev: false, sys: '', still: 0.25, phase: 'water', temp: 290, v: 0 });
    var mix = te0.find(function (n) { return n.tag === 'stop'; });
    ck('tee: ' + q[0] + ' ' + (q[1].teeOrient || '') + ': no flange, every wall under every bore, and the main pipe\'s colour at the mouth', /^w+b+x+m+$/.test(kids.join('')) && !te0.find(function (n) { return n.attrs['data-role'] === 'flange' || n.tag === 'circle' && !n.attrs['data-port']; }).length && mix.length === 2 * q[2] && mix.every(function (n) { return n.attrs['stop-color'] === '#112233'; }), kids.join('') + ' ' + mix.length);
  });

  /* a box narrower than it is tall: the run shortens, the branch and its weld do not (owner, 2026-12-23: the spray tee, 20 px from the ECCS tee) */
  (function () {
    var full = { teeOrient: 'up', psize: 'large', branchSize: 'small', real: true }, A = build('Tee', Object.assign({ width: 30, height: 30 }, full)), N = build('Tee', Object.assign({ width: 16, height: 30 }, full));
    var at = function (q) { return ['a', 'b', 'c'].map(function (i) { var p = q.port(i).attrs; return (+p.cx - 70).toFixed(2) + '/' + (+p.cy - 70).toFixed(2); }).join(' '); }, weld = function (q) { return q.find(function (n) { return n.attrs['data-role'] === 'tee-weld'; }).map(function (n) { return n.attrs.d; }).join(); };
    ck('tee: in a 16 x 30 box the run ends 8 px out, and the branch and its weld are those of a 30 x 30 one', at(A) === '-10.00/0.00 10.00/0.00 0.00/-10.00' && at(N) === '-5.33/0.00 5.33/0.00 0.00/-10.00' && weld(A) && weld(A) === weld(N), at(N));
  })();

  /* ---- the two relief nozzles on the pressurizer, and the valve on the steam pipe, as the full board places them (owner, 2026-12-22) ---- */
  var doc = JSON.parse(JSON.stringify(window.RD_PWR_BOARD_DOC)); RD.PwrBoardDriver.docPatches(doc);
  var it = function (id) { return doc.items.concat(RD.PwrBoardDriver.extraItems()).filter(function (q) { return q.id === id; })[0]; }, pi = it('pressurizer'), sv = it('bdSafetyValve'), bv = it('imrppb3kuav'), te = it('imsgu622dld'), dv = it('imsgu6qi776'), tk = it('imrsi2svtgn');
  var pz = build('Pressurizer', pi), ks = Math.min(pi.width / 220, pi.height / 466), px = function (x, y) { return [pi.left + 6 + (pi.width - 220 * ks) / 2 + (x - 10) * ks, pi.top + 84 + (pi.height - 466 * ks) / 2 + (y - 90) * ks]; };   // its svg's own fit and offset
  var bores = part(pz, 'relief-bore').map(function (n) { return px(+n.attrs.x + n.attrs.width / 2, +n.attrs.y); }), sk = Math.min(sv.width / 70, sv.height / 152), svIn = [sv.left + (sv.width - 70 * sk) / 2 + 41 * sk, sv.top + (sv.height - 152 * sk) / 2 + 149 * sk], svOut = sv.top + (sv.height - 152 * sk) / 2 + 119 * sk;
  var tap = pz.port('pressure-tap'), tp = tap ? px(+tap.attrs.cx, +tap.attrs.cy) : [0, 0], near = function (p, q, d) { return Math.abs(p - q) <= d; }, nzs = JSON.stringify([bores, tp, svIn, svOut]);
  ck('pressurizer: the relief line and the safeties each meet a nozzle, both faces at one height, either side of the axis', bores.length === 2 && near(bores[0][0], bv.left + 20, 1) && near(tp[0], bores[0][0], 0.1) && near(tp[1], bores[0][1], 0.1) &&
    near(bores[1][0], svIn[0], 1) && near(bores[1][1], svIn[1], 1.2) && near(bores[0][0] + bores[1][0], 2 * px(100, 0)[0], 0.1) && near(svOut, tk.top + tk.safetyPortY, 1), nzs);
  // each neck's foot ends ON the dome's skin and its bore reaches the steam space
  var skin = function (x, r, b, y0) { return y0 - b * Math.sqrt(1 - Math.pow((x - 100) / r, 2)); }, feet = pz.find(function (n) { return /^(relief|safety)-nozzle$/.test(n.attrs['data-role'] || ''); }).map(function (g) {
    var q = g.children[1].attrs.d.split('M').filter(Boolean).map(function (s) { return s.trim().split(' ').pop().split(',').map(Number); }), b = g.children[3].children[0].attrs;
    return q.map(function (e) { return Math.abs(e[1] - skin(e[0], 60, 55, 150)); }).concat(+b.y + b.height - skin(b.x + b.width / 2, 50, 45, 151)); });
  ck('pressurizer: both nozzle necks foot on the dome, and their bores open inside it', feet.length === 2 && feet.every(function (f) { return f.length === 3 && f[0] < 0.1 && f[1] < 0.1 && f[2] > 0; }), JSON.stringify(feet));
  var bare = pz.all.filter(function (n) { return n.attrs['data-port']; }).map(function (n) { return 'pressurizer/' + n.attrs['data-port']; }).filter(function (k) { return !doc.pipes.some(function (p) { return p.from === k || p.to === k; }); });
  ck('pressurizer: every flange has a line on it; a board with no relief line gets no nozzle', !bare.length && !part(build('Pressurizer'), 'relief-bore').length && !build('Pressurizer').port('pressure-tap'), bare.join());
  var gone = ['imsgujvh6iw', 'pmsgugdumjc', 'pmsgum4orcr'].filter(function (id) { return doc.items.concat(doc.pipes).some(function (q) { return q.id === id; }); });
  ck('atmospheric dump: one valve, standing on the steam tee\'s upward branch, nothing left under the pipe', !gone.length && dv.comp === 'Atmospheric Dump' && te.teeOrient === 'up' && near(dv.left + 0.6 * dv.width, te.left + 11, 1.5) && near(dv.top + dv.height, te.top, 1.5), JSON.stringify([gone, dv.comp, te.teeOrient, dv.left, dv.top]));
}

/* ---- THE PIPE LOOK (owner, 2026-12-22: "Wisp"; bubbles, then slugs; settling at low flow) ----
 * Graded on the PICTURE: strip() draws a level or upright line's bore and marks into a small raster the way the browser strokes
 * them (dash pattern, offset, round caps, opacity), so nothing here names a row or a size. */
function rgb(x) { return [1, 3, 5].map(function (i) { return parseInt(x.slice(i, i + 2), 16); }); }
function marks(fl) { return fl.__dress ? fl.__dress.g.children.filter(function (e) { return e.attrs.display !== 'none'; }) : [fl]; }
/* the marks of moving water in one path string (std_pipe comets): each a round head and a tail that tapers away. `st`: its stations from the head back,
 * [x, y on its middle line, width]; `whole`: neither end of its line cuts it */
function comets(d) {
  return String(d || '').split('Z').filter(function (q) { return /L/.test(q); }).map(function (q) {
    var P = q.replace('M', '').split('L').map(function (v) { return v.split(' ').map(Number); }), n = P.length / 2, st = [], len = 0, i, X = P.map(function (v) { return v[0]; }), Y = P.map(function (v) { return v[1]; });
    for (i = 0; i < n; i++) { var a = P[i], b = P[P.length - 1 - i]; st.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]); if (i) len += Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]); }
    return { st: st, all: P, len: len, wide: Math.max.apply(null, st.map(function (v) { return v[2]; })), tip: st[0], whole: st[0][2] < 0.05 && st[n - 1][2] < 0.3, box: [Math.min.apply(null, X), Math.max.apply(null, X), Math.min.apply(null, Y), Math.max.apply(null, Y)] };
  });
}
function strip(bore, fls, box, sx, sy) {   // box: x0, x1, y0, y1; sampled every sx by sy px
  var px = [], els = [], x, y; fls.forEach(function (f) { if (f.attrs.visibility !== 'hidden' || f.__dress) els = els.concat(marks(f)); });
  var L = els.map(function (e) { var A = function (a, b) { return e.attrs[a] != null ? e.attrs[a] : e.attrs[b]; };
    if (e.attrs.points == null) return { M: comets(e.attrs.d), c: rgb(A('fill')), a: 1 };
    return { p: e.attrs.points.trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); }), w: +A('stroke-width', 'strokeWidth'), c: rgb(A('stroke')), a: A('stroke-opacity', 'strokeOpacity') == null ? 1 : +A('stroke-opacity', 'strokeOpacity'), cap: A('stroke-linecap', 'strokeLinecap') !== 'butt',
      da: A('stroke-dasharray', 'strokeDasharray').split(' ').map(Number), off: +A('stroke-dashoffset', 'strokeDashoffset') }; });
  for (x = box[0] + 0.25; x < box[1]; x += sx || 1) for (y = box[2] + 0.25; y < box[3]; y += sy || 0.5) {
    var c = rgb(bore);
    L.forEach(function (l) {
      if (l.M) { if (l.M.some(function (m) { return x > m.box[0] && x < m.box[1] && y > m.box[2] && y < m.box[3] && inside(m.all, x, y); })) c = l.c.slice(); return; }
      var arc = 0, hit = false, P = l.da.reduce(function (a, b) { return a + b; }, 0);
      for (var i = 1; i < l.p.length && !hit; i++) {
        var a = l.p[i - 1], b = l.p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, s = (x - a[0]) * ux + (y - a[1]) * uy, n = Math.abs((x - a[0]) * uy - (y - a[1]) * ux);
        if (n <= l.w / 2 && s >= 0 && s <= len) {
          var m = (((arc + s + l.off) % P) + P) % P, at = 0;
          for (var k = 0; k < l.da.length; k += 2) { [0, P, -P].forEach(function (sh) { var d = Math.max(at + sh - m, m - at - sh - l.da[k]); if (d <= 0 || l.cap && d * d + n * n <= l.w * l.w / 4) hit = true; }); at += l.da[k] + l.da[k + 1]; }
        }
        arc += len;
      }
      if (hit) c = c.map(function (v, i) { return v + (l.c[i] - v) * l.a; });
    });
    px.push(c);
  }
  return px;
}
function diff(a, b) { var s = 0; a.forEach(function (p, i) { s += Math.abs(p[0] - b[i][0]) + Math.abs(p[1] - b[i][1]) + Math.abs(p[2] - b[i][2]); }); return s / a.length / 3; }
function look(ck) {
  var S = window.StdPipe, K = S.createKit(h);
  function pipe(pts, s, sys, dir) { var g = K.pipe({ points: pts, d: 12, fluid: { phase: s.phase, temp: s.temp }, dir: dir || 1 }), c = S.fluidAt(s.phase, s.temp, s.v); if (sys) S.setFlowSpeed(g.childNodes[2], 1, false, sys); S.dress(g.childNodes[2], s); return { fl: g.childNodes[2], bore: c.bore, s: Object.assign({ bore: c.bore, flow: c.flow, speed: 0, still: 0.25 }, s) }; }
  function mix(v, strat, more) { return Object.assign({ phase: 'water', temp: 290, v: v, strat: strat, moving: true }, more || {}); }
  var LV = [[0, 0], [150, 0]], UP = [[0, 0], [0, 150]], BOX = [0, 100, -6, 6];
  // one per cent of steam at a time: the picture never jumps
  [0, 1].forEach(function (k) {
    var was = null, worst = 0, at = 0;
    for (var i = 0; i <= 100; i++) { var p = pipe(LV, mix(i / 100, k)), r = strip(p.bore, [p.fl], BOX), d = was ? diff(was, r) : 0; if (d > worst) { worst = d; at = i; } was = r; }
    ck('pipe look: from 0 to 100 % steam no single per cent changes the picture by more than 12 of 255 (' + (k ? 'settled' : 'mixed') + ')', worst > 0 && worst <= 12, worst.toFixed(1) + ' at ' + at + ' %'); look.worst = (look.worst || '') + ' ' + worst.toFixed(1);
  });
  var lit = [0.1, 0.3, 0.5, 0.7].map(function (v) { var p = pipe(LV, mix(v, 0)), b = rgb(S.BUBBLE); return strip(p.bore, [p.fl], BOX).filter(function (c) { return Math.abs(c[0] - b[0]) < 26 && Math.abs(c[1] - b[1]) < 26; }).length / 1; });
  ck('pipe look: more steam shows more bubble', lit[0] > 0 && lit[0] < lit[1] && lit[1] < lit[2] && lit[2] < lit[3], lit.join(' '));
  // the ends
  var w0 = pipe(LV, mix(0, 0)), full = pipe(LV, mix(1, 0)), slow = pipe(LV, mix(1, 1)), st = pipe(LV, { phase: 'steam', temp: 300, v: 0, moving: true });
  /* THREE STATES, THREE SHAPES (owner, 2026-12-23: "One thing to watch is that the new water flow look doesn't get confused with a steam
   * water mix"): water is thin pointed streaks, never round, never outlined, off the middle; a mixture has round marks, each with a dark skin
   * wider than itself; steam lies in a wave and has neither. In a wide, a medium and a thin pipe. */
  var kindOf = function (v, phase, d, moving) {
    var g = K.pipe({ points: LV, d: d, fluid: { phase: phase, temp: 290 }, dir: 1 }); S.dress(g.childNodes[2], { phase: phase, temp: 290, v: v, strat: 0, moving: moving });
    return marks(g.childNodes[2]).map(function (e) { if (e.attrs.points == null) return { comets: comets(e.attrs.d).filter(function (m) { return m.whole; }), fill: e.attrs.fill, lum: lum(e.attrs.fill) }; var da = e.attrs['stroke-dasharray'].split(' ').map(Number), p = e.attrs.points.split(' '); return { w: +e.attrs['stroke-width'], len: Math.max.apply(null, da.filter(function (q, i) { return i % 2 === 0; })), round: e.attrs['stroke-linecap'] === 'round', wave: p.length > 3, mid: Math.abs(+p[0].split(',')[1]), lum: lum(e.attrs.stroke) }; });
  };
  var HEADS = [];
  [12, 8, 4].forEach(function (d) {
    var C = kindOf(0, 'water', d, true), Q = (C[0] || {}).comets || [], wt = lum(S.phaseTempColor('water', 290).bore);
    ck('pipe look: moving water is one kind of mark: a head and a tail at least 6 times as long as it is thick, tapering to nothing, darker than the water, off the middle where there is room (' + d + ' px pipe)',
      C.length === 1 && Q.length >= (d < 10 ? 2 : 4) && C[0].lum < 0.8 * wt && Q.every(function (m) { var w = m.st.map(function (v) { return v[2]; }), k = w.indexOf(m.wide); return m.len >= 6 * m.wide && k < w.length / 2 && w.slice(k).every(function (v, i, a) { return !i || v <= a[i - 1] + 0.02; }) && m.wide <= 0.7 * d; }) && (d < 10 || Q.every(function (m) { return Math.abs(m.tip[1]) > 0.07 * d; })),
      JSON.stringify([C.length, C[0] && C[0].lum, wt, Q.map(function (m) { return [m.len.toFixed(1), m.wide, m.tip[1]]; })])); Q.forEach(function (m) { HEADS.push(m.wide); });
    ck('pipe look: standing water has no marks (' + d + ' px pipe)', kindOf(0, 'water', d, false).length === 0, '');
    [true, false].forEach(function (mv) {
      var T = kindOf(0, 'steam', d, mv), where = ' (' + d + ' px pipe, ' + (mv ? 'moving' : 'stopped') + ')';
      ck('pipe look: steam lies in a wave and nothing else does' + where, T.length >= 2 && T.every(function (m) { return m.wave; }) && [0, 0.05, 0.3, 0.5, 0.7].every(function (v) { return kindOf(v, 'water', d, mv).every(function (m) { return !m.wave; }); }), JSON.stringify(T));
      ck('pipe look: every bubble and slug has a dark skin at least half a pixel wide all round' + where, [0.05, 0.3, 0.5, 0.7].every(function (v) { var M = kindOf(v, 'water', d, mv).filter(function (m) { return m.round; }), hi = M.filter(function (m) { return m.lum > 150; }); return hi.length && hi.every(function (m) { return M.some(function (q) { return q.lum < 100 && q.len === m.len && q.w - m.w >= 1; }); }); }), '');
    });
  });
  ck('pipe look: the marks are one size in every pipe', HEADS.length > 6 && Math.max.apply(null, HEADS) - Math.min.apply(null, HEADS) < 0.05, HEADS.join(' '));
  ck('pipe look: in a thin pipe a slug fills most of the width', Math.max.apply(null, kindOf(0.5, 'water', 4, true).filter(function (m) { return m.round; }).map(function (m) { return m.w; })) >= 0.9 * 4, '');
  // the tail lies behind the head whichever way the water runs, and its length is the flow rate
  var tailAt = function (sp, rev) { var g = K.pipe({ points: LV, d: 12, fluid: { phase: 'water', temp: 290 }, dir: 1 }), sys = 'tail' + sp + rev; S.follow(g.childNodes[2], { bore: '#000000', flow: '#000000', phase: 'water', temp: 290, v: 0, strat: 0, moving: true, speed: sp, rev: rev, sys: sys }); S._advanceClock(1); S._writeDashes(); g.childNodes[2].isConnected = true; S._writeDashes();
    var m = comets(marks(g.childNodes[2])[0].attrs.d).filter(function (q) { return q.whole; })[0]; if (!m) return [0, 0]; var x = m.tip[0], l = m.len * (m.st[m.st.length - 1][0] < x ? 1 : -1); S._advanceClock(40); S._writeDashes(); m = comets(marks(g.childNodes[2])[0].attrs.d).filter(function (q) { return Math.abs(q.tip[0] - x) < 6 && q.tip[1] === m.tip[1]; })[0]; g.childNodes[2].isConnected = false; return [l, m ? m.tip[0] - x : 0]; };
  var tF = tailAt(1, false), tS = tailAt(0.2, false), tR = tailAt(1, true);
  ck('pipe look: the tail trails the head whichever way the water runs, and is longer the faster it runs', tF[0] > 25 && tF[1] > 0 && tS[0] > 5 && tS[0] < 0.5 * tF[0] && tS[1] > 0 && tS[1] < 0.5 * tF[1] && tR[0] < -25 && tR[1] < 0, JSON.stringify([tF, tS, tR]));
  // bends
  var bn = K.bend([[0, 0], [100, 0], [100, 100]], 12), off = bn.map(function (p) { return Math.hypot(p[0] - 100, p[1]); });
  ck('pipes turn on a bend, not a corner, and keep their two ends', bn.length > 5 && Math.min.apply(null, off) > 3 && String(bn[0]) === '0,0' && String(bn[bn.length - 1]) === '100,100' && bn.weld.length >= 2, bn.length + ' ' + Math.min.apply(null, off));
  ck('pipe look: a pipe that has filled with steam is drawn as a steam pipe', diff(strip(full.bore, [full.fl], BOX), strip(st.bore, [st.fl], BOX)) < 1, '');
  var thr = marks(slow.fl).filter(function (e) { return (e.attrs.points || '').split(' ').length > 3; }).length;
  ck('pipe look: ...and keeps its wisps when the flow has died away', thr === 2, String(thr));
  // wisps: long thin threads, on steam and nowhere else (more than 3 points: a straight line is written with its middle point, std_pipe pointsAttr)
  var threads = function (v) { return marks(pipe(LV, mix(v, 0)).fl).filter(function (e) { return (e.attrs.points || '').split(' ').length > 3; }).length; };
  var ths = [marks(st.fl).filter(function (e) { return (e.attrs.points || '').split(' ').length > 3; }).length, threads(0.1), threads(0.4), threads(0.7), threads(0.85)].join();
  ck('pipe look: wisps on steam, none on water or a mixture', ths === '2,0,0,0,0', ths);
  var hdr = ['steam', 'msl', 'turbine', 'dump', 'adv'].map(function (sys) { var p = pipe(LV, { phase: 'steam', temp: 272, v: 0, moving: true }, sys), r = strip(p.bore, [p.fl], BOX), b = rgb(p.bore), s = 0; r.forEach(function (c) { s += Math.abs(c[1] - b[1]); }); return s / r.length; });
  ck('pipe look: the main steam and turbine lines\' wisps are the stronger ones', Math.min(hdr[0], hdr[1], hdr[2]) > 1.3 * Math.max(hdr[3], hdr[4]) && hdr[4] > 0, hdr.map(function (q) { return q.toFixed(1); }).join(' '));
  // settling
  var UBOX = [-6, 6, 0, 100], u0 = pipe(UP, mix(0.4, 0)), u1 = pipe(UP, mix(0.4, 1)), l0 = pipe(LV, mix(0.4, 0)), l1 = pipe(LV, mix(0.4, 1));
  ck('pipe look: a riser keeps its bubbles when the flow dies, a level run does not', diff(strip(u0.bore, [u0.fl], UBOX), strip(u1.bore, [u1.fl], UBOX)) < 0.01 && diff(strip(l0.bore, [l0.fl], BOX), strip(l1.bore, [l1.fl], BOX)) > 10, '');
  var band = function (pts, y0, y1) { var p = pipe(pts, mix(0.5, 1)), r = strip(p.bore, [p.fl], [10, 90, y0, y1]); return r.reduce(function (s, c) { return s + c[0]; }, 0) / r.length; };
  var sr = rgb(S.STEAM)[0], wr = rgb(S.fluidAt('water', 290, 0).bore)[0];
  var tops = [band(LV, -5, -1), band(LV, 1, 5), band([[150, 0], [0, 0]], -5, -1), band([[150, 0], [0, 0]], 1, 5)];
  ck('pipe look: settled, the steam lies along the top of the pipe whichever way it was drawn', [0, 2].every(function (i) { return tops[i] > wr + 0.85 * (sr - wr) && tops[i + 1] < wr + 0.25 * (sr - wr); }), tops.map(Math.round).join(' ') + ' water ' + wr + ' steam ' + sr);
  // the joint: one long line against a pipe to 100 and a component's own line from there on, both ends, both directions
  var worstJ = 0, exJ = '';
  [mix(0.12, 0), mix(0.45, 0), mix(0.45, 1), mix(0.85, 0), { phase: 'steam', temp: 272, v: 0, moving: true }, mix(0, 0)].forEach(function (s, si) {
    [1, -1].forEach(function (dir) { [true, false].forEach(function (end) {
      var whole = pipe([[0, 0], [150, 0]], s, 'steam', dir), a = pipe(end ? [[0, 0], [100, 0]] : [[50, 0], [150, 0]], s, 'steam', dir), own = K.flowLine({ x1: 0, y1: 0, x2: 1, y2: 0, d: 12, fluid: { phase: 'water', temp: 20 } }), hold = node('g'); hold.appendChild(own);
      var j = { t: +a.fl.attrs['data-dash-t'], w: +a.fl.attrs['data-dash-w'], side: +a.fl.attrs['data-dash-side'], drawn: +a.fl.attrs['data-dash-dir'], len: 100, atEnd: end, offset: +(a.fl.attrs['stroke-dashoffset'] || a.fl.attrs.strokeDashoffset) };
      S.follow(own, Object.assign({}, a.s, { speed: 1, sys: 'steam' })); S.seat(own, end ? [[100, 0], [150, 0]] : [[50, 0], [0, 0]], j, 0); S.follow(own, Object.assign({}, a.s, { speed: 1, sys: 'steam' }));
      var bx = end ? [112, 138, -6, 6] : [12, 38, -6, 6], d = diff(strip(whole.bore, [whole.fl], bx), strip(a.bore, [own], bx)); if (d > worstJ) { worstJ = d; exJ = si + ' ' + dir + ' ' + end; }
    }); }); });
  ck('pipe look: marks run on through a joint as if there were none (six contents, either end, either way)', worstJ < 1.5, worstJ.toFixed(2) + ' ' + exJ);
  // a valve on a real pipe: neck and bore carry its steam; a shut one passes none
  var v = build('Valve Horizontal', { psize: 'large', real: true }), jp = { t: 0.2, w: 0.3, side: 1, drawn: 1, len: 80, atEnd: true, offset: 20 }, sp = { bore: '#aab4ba', flow: '#445', moving: true, speed: 1, rev: false, sys: 'msl', still: 0.25, phase: 'steam', temp: 272, v: 0, strat: 0 };
  v.joinPipe('a', jp); v.joinPipe('b', Object.assign({}, jp, { atEnd: false })); v.paintLeg('a', sp); v.paintLeg('b', sp);
  v.update({ openFrac: 1, contents: 'steam', temp: 272, flow: true, speed: 1, sys: 'msl' });
  var nk = v.legEls('a'), all = []; (function wk(n) { all.push(n); n.children.forEach(wk); })(v.el); var runs = all.filter(function (n) { return n.__dress && n !== nk.flow && n !== v.legEls('b').flow; });
  var vOpen = [nk.bore.attrs.stroke === sp.bore, !!nk.flow.__dress, runs.length, runs[0] && shown(runs[0])].join(); v.update({ openFrac: 0, flow: false }); var vShut = runs[0] ? !!runs[0].__dress : 'none';
  ck('valve: its necks and its bore carry the pipe\'s steam; shut, the bore carries none', vOpen === 'true,true,1,true' && vShut === false, vOpen + ' ' + vShut);
  // open on two pipes with the same thing in them, one line of marks runs from flange to flange (three were three paints); with different contents each neck keeps its own
  var LN = function () { return [nk.flow, v.legEls('b').flow, runs[0]].map(function (n) { return n && shown(n) ? 1 : 0; }).join(''); }, wd = function () { if (!runs[0]) return 0; var p = runs[0].attrs.points.split(' ').map(function (q) { return +q.split(',')[0]; }); return Math.abs(p[p.length - 1] - p[0]); };
  v.update({ openFrac: 1, flow: true }); var l1 = LN(), w1 = wd(); v.paintLeg('b', Object.assign({}, sp, { moving: false })); var l2 = LN(), w2 = wd();
  ck('valve: open on two like pipes its marks are one line, flange to flange; on two unlike ones each neck shows its own', l1 === '001' && l2 === '111' && w1 > w2 + 4, [l1, w1.toFixed(1), l2, w2.toFixed(1)].join(' '));
  // the bubbles are one family
  var pb = build('Pump').find(function (n) { return n.attrs['data-pump-cav']; })[0], fam = []; (function up(n) { while (n) { if (n.attrs.fill) { fam.push(n.attrs.fill); return; } n = n.parentNode; } })(pb);
  ck('pump: its cavitation bubbles are the pipes\' colour, and stop where the pipes\' do (90 % steam)', fam[0] === S.BUBBLE && (function () { var q = build('Pump'), n = function (x) { q.update({ running: true, speed: 1, temp: 290, contents: 'water', v: x, bubbles: 3 }); return q.find(function (e) { return e.attrs['data-pump-cav']; }).filter(shown).length; }; return n(0.89) === 3 && n(0.9) === 0; })(), fam[0] + ' ' + S.BUBBLE);
}
/* ---- STEAM IN THE PUMP, THE BOWL AND THE TUBES (owner, 2026-12-22: "Those pictures still show water in the pumps when the line is full
 * of steam."; "Does it also show steam in the U-tubes?") ---- measured on the drawn shapes, by sampling them */
function poly(d) { var q = [], c = [0, 0]; d.replace(/([MHLZ])([^MHLZ]*)/g, function (_, k, a) { var n = a.split(/[ ,]+/).filter(Boolean).map(Number); if (k === 'H') c = [n[0], c[1]]; else if (k !== 'Z') c = [n[0], n[1]]; if (k !== 'Z') q.push(c); }); return q; }
function inside(P, x, y) { var n = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) n = !n; return n; }
function below(n, f) { var o = []; (function w(q) { if (f(q)) o.push(q); q.children.forEach(w); })(n); return o; }
function hollowOf(g) { var a = function (k) { return below(g, function (n) { return n.attrs['data-hollow'] === k; })[0]; }, w = a('water'), s = a('steam'), P = poly(w.attrs.d), S = s.attrs.d ? poly(s.attrs.d) : [], X = P.map(function (p) { return p[0]; }), Y = P.map(function (p) { return p[1]; });
  var H = { P: P, S: S, w: w, s: s, pts: [], box: [Math.min.apply(null, X), Math.max.apply(null, X), Math.min.apply(null, Y), Math.max.apply(null, Y)] };
  var big = H.box[1] - H.box[0] > 60, sx = big ? 3 : 2, sy = big ? 2 : 1;
  for (var x = H.box[0] + 0.25; x < H.box[1]; x += sx) for (var y = H.box[2] + 0.25; y < H.box[3]; y += sy) H.pts.push([x, y, inside(P, x, y)]);
  H.on = g.style.display !== 'none'; H.share = function () { var n = 0, m = 0; H.pts.forEach(function (p) { if (p[2]) { m++; if (H.on && +s.attrs.opacity > 0.9 && inside(S, p[0], p[1])) n++; } }); return n / m; };
  H.surface = function (x) { var lo = null; for (var y = H.box[2]; y < H.box[3]; y += 0.05) if (inside(S, x, y)) lo = y; return lo; };
  // the picture: the body's own colour, the marks riding in it, then the settled water and steam
  H.shot = function (body, runs) { var px = strip(body, runs, H.box, sx, sy), lay = [[P, w], [S, s]].map(function (q) { return { p: q[0], c: q[1].attrs.fill && rgb(q[1].attrs.fill), a: H.on ? +q[1].attrs.opacity || 0 : 0 }; }), out = [];
    H.pts.forEach(function (p, i) { if (!p[2]) return; var c = px[i]; lay.forEach(function (l) { if (l.a > 0 && inside(l.p, p[0], p[1])) c = c.map(function (v, k) { return v + (l.c[k] - v) * l.a; }); }); out.push(c); }); return out; };
  return H; }
function avg(px) { return px.reduce(function (s, c) { return s + (c[0] + c[1] + c[2]) / 3; }, 0) / px.length; }
function steamIn(ck) {
  var S = window.StdPipe, J = { t: 0.2, w: 0.3, side: 1, drawn: 1, len: 80, atEnd: true, offset: 20 };
  function st(v, strat, mv) { var f = S.fluidAt('water', 285, v); return { bore: f.bore, flow: f.flow, moving: mv !== false, speed: 1, rev: false, sys: 'primary', still: 0.25, phase: 'water', temp: 285, v: v, strat: strat }; }
  var rcp = { suctionAngle: 0, dischargeAngle: 180, mirror: true, psize: 'large', real: true };
  function pump(v, k, mv, c) { if (!c) { c = build('Pump', rcp); ['suction', 'discharge'].forEach(function (id) { c.joinPipe(id, J); }); } c.update({ running: k < 1, speed: 1, temp: 285, contents: 'water', v: v }); ['suction', 'discharge'].forEach(function (id) { c.paintLeg(id, st(v, k, mv)); });
    var role = function (r) { return below(c.el, function (n) { return n.attrs['data-role'] === r; })[0]; }; c.H = hollowOf(role('settled')); c.runs = below(role('pump-mixture'), function (n) { return n.__dress; }); c.body = S.fluidAt('water', 285, v).bore; c.shot = function () { return c.H.shot(c.body, c.runs); }; return c; }
  function sg(hv, cv, k, c, T) { if (!c) { c = build('Steam Generator', { real: true }); c.joinPipe('hot-in', J); c.joinPipe('cold-out', J); } c.update({ thot: T ? T[0] : 285, tcold: T ? T[1] : 285, hotVoid: hv, coldVoid: cv, strat: k }); c.paintLeg('hot-in', st(hv, k)); c.paintLeg('cold-out', st(cv, k));
    c.bowls = below(c.el, function (n) { return n.attrs['data-role'] === 'sg-bowl'; }).map(function (g) { var H = hollowOf(below(g, function (n) { return n.attrs['data-role'] === 'settled'; })[0]); H.runs = below(g, function (n) { return n.__dress; }); return H; });
    c.tubes = below(c.el, function (n) { return n.attrs['data-role'] === 'sg-tubes-settled'; })[0]; return c; }
  var tubeB = +/ L148,([\d.]+) A62/.exec(below(sg(0.4, 0.4, 1).tubes, function (n) { return n.tag === 'path' && / A62/.test(n.attrs.d); })[0].attrs.d)[1];   // where the bends start
  var FR = [0, 0.25, 0.5, 0.75, 1], near = function (a, b) { return a.every(function (x, i) { return Math.abs(x - b[i]) <= 0.02; }); }, pc = function (a) { return a.map(function (x) { return (100 * x).toFixed(0); }).join(' '); };
  var ps = FR.map(function (v) { return pump(v, 1).H.share(); });
  ck('pump, settled: the steam fills the pipe\'s share of the casing (0 25 50 75 100 %)', near(ps, FR), pc(ps));
  var lv = [0.25, 0.5, 0.75].map(function (v) { var H = pump(v, 1).H; return [H.surface(-6), H.surface(0), H.surface(12), H.surface(-16.7)]; });
  ck('pump, settled: the surface is level, and meets the outlet pipe\'s own at its mouth', lv.every(function (q, i) { return Math.abs(q[0] - q[1]) < 0.06 && Math.abs(q[1] - q[2]) < 0.06 && (i === 2 || Math.abs(q[3] - (-21 + 12 * [0.25, 0.5][i])) < 0.6); }), JSON.stringify(lv));
  // beside its pipe: how pale each is, as a share of the way from water to steam
  function pipePale(v, k) { var K = S.createKit(h), g = K.pipe({ points: [[0, 0], [100, 0]], d: 12, fluid: { phase: 'water', temp: 285 } }), s = st(v, k); S.dress(g.childNodes[2], s); return avg(strip(s.bore, [g.childNodes[2]], [0, 100, -6, 6])); }
  var gap = []; [0, 1].forEach(function (k) { [0.25, 0.5, 0.75, 0.9, 1].forEach(function (v) { gap.push(avg(pump(v, k).shot()) - pipePale(v, k)); }); });
  ck('pump: never a water-filled pump beside a steam-filled pipe, turning or settled (within 25 of 255 of the pipe at 25 to 100 %)', gap.every(function (d) { return Math.abs(d) < 25; }), gap.map(Math.round).join(' ')); steamIn.gap = gap.map(Math.round).join(' ');
  // nothing jumps: one per cent of steam at a time, and through the settling a twentieth at a time (the board's own steps)
  function worst(shot) { var w = [0, '']; [0, 0.5, 1].forEach(function (k) { var was = null; for (var i = 0; i <= 100; i += 1) { var p = shot(i / 100, k), d = was ? diff(was, p) : 0; if (d > w[0]) w = [d, i + ' % at ' + k]; was = p; } });
    [0.1, 0.4, 0.7, 0.95].forEach(function (v) { var was = null; for (var i = 0; i <= 20; i++) { var p = shot(v, i / 20), d = was ? diff(was, p) : 0; if (d > w[0]) w = [d, 'settling ' + i / 20 + ' at ' + v]; was = p; } }); return w; }
  var P1 = pump(0, 0), G1 = sg(0, 0, 0);   // one pump and one generator, driven through all of it
  var wp = worst(function (v, k) { return pump(v, k, true, P1).shot(); }), wb = worst(function (v, k) { var H = sg(v, v, k, G1).bowls[0]; return H.shot(S.fluidAt('water', 285, v).bore, H.runs); });
  var G2 = sg(0, 0, 0), LEGS = [300, 270], shots = {}, tubeShot = function (v, k) { var id = v + '|' + k; return shots[id] || (shots[id] = tubePx(sg(v, v, k, G2, LEGS), null, true)); };
  var wt = worst(tubeShot);
  ck('pump, bowl and tubes: no per cent of steam and no step of the settling changes the picture by more than 12 of 255', wp[0] <= 12 && wb[0] <= 12 && wt[0] <= 12 && wp[0] > 0 && wb[0] > 0 && wt[0] > 0, [wp, wb, wt].join(' | '));
  steamIn.worst = [wp, wb, wt].map(function (q) { return q[0].toFixed(1) + ' (' + q[1] + ')'; }).join(', ');
  // ...and nothing in the tubes is swapped at a stroke: how many of their pixels one per cent (or one step of the settling) visibly changes
  var most = [0, '']; function swap(was, p, at) { var n = 100 * p.filter(function (q, i) { return diff([q], [was[i]]) > 25; }).length / p.length; if (n > most[0]) most = [n, at]; }
  [0, 0.5, 1].forEach(function (k) { for (var i = 1, was = tubeShot(0, k); i <= 100; i++) { var p = tubeShot(i / 100, k); swap(was, p, i + ' % at ' + k); was = p; } });
  [0.02, 0.1, 0.4].forEach(function (v) { for (var i = 1, was = tubeShot(v, 0); i <= 20; i++) { var p = tubeShot(v, i / 20); swap(was, p, 'settling ' + i / 20 + ' at ' + v); was = p; } });
  ck('tubes: no per cent of steam and no step of the settling visibly changes more than 8 % of what is drawn in them', most[0] > 0 && most[0] <= 8, most.join(' ')); steamIn.most = most[0].toFixed(1) + ' (' + most[1] + ')';
  var nx = function (px) { var w = 0; for (var i = 1; i < px.length; i++) w = Math.max(w, diff([px[i]], [px[i - 1]])); return w; }, legsOf = function (v) { var c = sg(v, v, 1, null, LEGS), a = tubePx(c, 0).slice(0, Math.floor(436 - tubeB + 17 * Math.PI / 2)), b = tubePx(c, 1).slice(0, a.length); return nx(a.concat(b.reverse())); }, seam = [0.06, 0.1].map(legsOf);
  ck('tubes, settled: along a bend still full of water the hot leg\'s colour turns to the cold leg\'s by degrees, with no seam at the top', seam.every(function (d) { return d > 0 && d < 12; }), seam.map(function (d) { return d.toFixed(1); }).join(' '));
  // the generator: each side to its own fraction
  var bs = FR.map(function (v) { return sg(v, 0.4, 1).bowls.map(function (H) { return H.share(); }); });
  ck('steam generator bowl, settled: steam under the tube sheet, each half to its own fraction', near(bs.map(function (q) { return q[0]; }), FR) && bs.every(function (q) { return Math.abs(q[1] - 0.4) <= 0.02; }), bs.map(pc).join(' | '));
  var bl = sg(0.5, 0.5, 1).bowls; ck('steam generator bowl, settled: both surfaces are level', Math.abs(bl[0].surface(165) - bl[0].surface(200)) < 0.06 && Math.abs(bl[1].surface(220) - bl[1].surface(270)) < 0.06, '');
  // the tubes, by length: walk each one from the sheet to the top of its bend
  function walk(side, off, n, f) { [17, 32, 47, 62].forEach(function (g) { var B = tubeB, y, a; for (y = 435.5; y > B; y -= n) f(210 + side * (g + off), y, g); for (a = 0; a < Math.PI / 2; a += n / g) f(210 + side * (g + off) * Math.cos(a), B - (g + off) * Math.sin(a), g); }); }
  /* every stroke of the tubes in drawing order, as the browser lays them: the bore's own hot-to-cold colour, its shine, the dashes, the bubbles,
   * then the settled water, steam and shine. all: both sides and across the bore; else side i, along the middle, without the shine. */
  function tubePx(c, i, all) {
    var A = function (n, a, b) { return n.attrs[a] != null ? n.attrs[a] : n.attrs[b]; }, hid = function (n) { while (n) { if (n.style.display === 'none') return true; n = n.parentNode; } return false; }, out = [];
    var ramp = function (u) { var g = below(c.el, function (n) { return n.tag === 'linearGradient' && 'url(#' + n.attrs.id + ')' === u; })[0]; return { user: g.attrs.gradientUnits ? [+g.attrs.x1, +g.attrs.x2] : null, st: g.children.map(function (s) { var o = A(s, 'stop-opacity', 'stopOpacity'); return [+s.attrs.offset, rgb(A(s, 'stop-color', 'stopColor')), o == null ? 1 : +o]; }) }; };
    var L = below(c.el, function (n) { return n.tag === 'path' && / A(17|32|47|62) \1 0 0 1 /.test(n.attrs.d || '') && n.attrs.stroke && !hid(n); }).map(function (n) {
      var s = n.attrs.stroke, cl = n.parentNode.attrs.clipPath, da = A(n, 'stroke-dasharray', 'strokeDasharray'), mv = /translate\(([-\d.]+),([-\d.]+)\)/.exec(n.attrs.transform || '');
      var gr = s[0] === '#' ? { st: [[0, rgb(s), 1]] } : ramp(s); return { d: n.attrs.d, shine: gr.st[0][1].join() === '255,255,255', grad: gr, w: +A(n, 'stroke-width', 'strokeWidth'), a: n.attrs.opacity == null ? 1 : +n.attrs.opacity, da: da && da.split(' ').map(Number), mv: mv ? [+mv[1], +mv[2]] : [0, 0],
        clip: cl && below(below(c.el, function (q) { return q.tag === 'clipPath' && 'url(#' + q.attrs.id + ')' === cl; })[0], function (q) { return q.tag === 'rect'; }).map(function (q) { return q.attrs; }) }; });
    var own = {}; [17, 32, 47, 62].forEach(function (g) { own[g] = L.filter(function (l) { return (all || !l.shine) && l.d.indexOf('M' + (210 - g) + ',') >= 0; }); });
    function at(x, y, g) {
      var q = [0, 0, 0];
      own[g].forEach(function (l) {
        if (l.clip && !l.clip.some(function (R) { return y >= +R.y && y <= +R.y + +R.height && x >= +R.x && x <= +R.x + +R.width; })) return;
        var X = x - l.mv[0] - 210, Y = y - l.mv[1], up = Y < tubeB, off = Math.abs((up ? Math.hypot(X, tubeB - Y) : Math.abs(X)) - g); if (off > l.w / 2) return;
        if (l.da) { var foot = 444 - tubeB, s = up ? foot + g * Math.atan2(tubeB - Y, -X) : X < 0 ? 444 - Y : foot + Math.PI * g + Y - tubeB, P = l.da.reduce(function (a, b) { return a + b; }, 0), m = s % P, t = 0, hit = false;
          for (var k = 0; k < l.da.length; k += 2) { [0, P, -P].forEach(function (sh) { var e = Math.max(0, t + sh - m, m - t - sh - l.da[k]); if (e * e + off * off <= l.w * l.w / 4) hit = true; }); t += l.da[k] + l.da[k + 1]; }
          if (!hit) return; }
        var st = l.grad.st, f = l.grad.user ? (x - l.grad.user[0]) / (l.grad.user[1] - l.grad.user[0]) : (X + g) / (2 * g), n = 0; while (n < st.length && st[n][0] <= f) n++;
        var a = st[Math.max(0, n - 1)], b = st[Math.min(n, st.length - 1)], z = b[0] > a[0] ? (f - a[0]) / (b[0] - a[0]) : 0, o = (a[2] + (b[2] - a[2]) * z) * l.a;
        q = q.map(function (v, k) { return v + (a[1][k] + (b[1][k] - a[1][k]) * z - v) * o; });
      });
      out.push(q);
    }
    (all ? [-1, 1] : [i ? 1 : -1]).forEach(function (side) { (all ? [-3, -1, 1, 3] : [0]).forEach(function (off) { walk(side, off, all ? 2 : 1, at); }); });
    return out;
  }
  function tubeShare(c, i, v) { var pale = rgb(S.settledAt(285, v, 1).steam), px = tubePx(c, i); return px.filter(function (q) { return diff([q], [pale]) < 3; }).length / px.length; }
  var ts = FR.map(function (v) { var c = sg(v, 0.4, 1); return [v ? tubeShare(c, 0, v) : +(c.tubes.style.display !== 'none' && +below(c.tubes, function (n) { return n.tag === 'linearGradient'; })[1].children[0].attrs['stop-opacity'] > 0), tubeShare(c, 1, 0.4)]; });
  ck('tubes, settled: steam in the top of the bends, each side to its own fraction of the tubes\' length', near(ts.map(function (q) { return q[0]; }), FR) && ts.every(function (q) { return Math.abs(q[1] - 0.4) <= 0.02; }), ts.map(pc).join(' | '));
  var up = tubePx(sg(0.4, 0.4, 1), 0), at1 = Math.floor(436 - tubeB + 17 * Math.PI / 2) - 2; ck('tubes, settled: water stands in the legs and steam in the bends', up[0][0] < 120 && diff([up[at1]], [rgb(S.STEAM)]) < 3, up[0] + ' / ' + up[at1] + ' steam ' + S.STEAM);
  ck('pump, bowl and tubes: with the flow up there is no layer, only the mixture', !pump(0.5, 0).H.on && pump(0.5, 0).runs.length === 1 && sg(0.5, 0.5, 0).bowls.every(function (H) { return !H.on && H.runs.length === 1; }) && sg(0.5, 0.5, 0).tubes.style.display === 'none', '');
  // more steam, more bubble, in the bowl; and no dotted lines: no row of its marks has two within three widths of each other
  S.flowRate('primary', 1); S._advanceClock(4000);   // the checks before left the loop standing, and a standing circuit no longer creeps
  var bub = rgb(S.BUBBLE), lit = [0.1, 0.2, 0.4, 0.6].map(function (v) { var H = sg(v, v, 0).bowls[0]; return H.shot(S.fluidAt('water', 285, v).bore, H.runs).filter(function (c) { return diff([c], [bub]) < 20; }).length; });   // the first was 0.05 until 2026-12-28: one pixel or none there, by the number of parts built before
  var tight = marks(sg(0.4, 0.4, 0).bowls[0].runs[0] || node("g")).filter(function (e) { var d = e.attrs['stroke-dasharray'].split(' ').map(Number); return d.some(function (q, i) { return i % 2 && q < 3 * +e.attrs['stroke-width']; }); }).length;
  ck('steam generator bowl, with flow: loose bubbles, more with more steam, and none in a line', lit[0] > 0 && lit[0] < lit[1] && lit[1] < lit[2] && lit[2] < lit[3] && tight === 0, lit.join(' ') + ' tight ' + tight);
  // a stopped loop stands still: nothing settled is a dash or an animation, and the marks under it are held
  var ds = [pump(0.5, 1, false).el, sg(0.5, 0.5, 1).el].map(function (el) { return below(el, function (n) { return n.attrs['data-role'] === 'settled' || n.attrs['data-role'] === 'sg-tubes-settled'; }).reduce(function (a, g) { return a + below(g, function (n) { return n.attrs['stroke-dasharray'] || n.attrs.strokeDasharray || n.style.animation || n.attrs['class']; }).length; }, 0); }), hr = pump(0.5, 1, false).runs[0], hd = hr ? hr.style.animationPlayState : "none";
  ck('settled layers have no moving part, and the marks under them are held when the flow is', ds.join() === '0,0' && hd === 'paused', ds.join() + ' ' + hd);
  // a line redrawn before the clock ticks takes its marks with it, and one still off the board on its second tick is let go
  (function () {
    var kit = S.createKit(h), had = S._dressedCount(), box = node('g'), old = [], q, s = st(0.4, 0);
    function tick() { document.querySelectorAll = function () { return []; }; S._writeDashes(); }
    tick(); tick(); had = S._dressedCount();
    for (q = 0; q < 80; q++) { var g = kit.pipe({ points: [[0, 0], [100, 0]], d: 12, fluid: { phase: 'water', temp: 285 } }), fl = g.childNodes[2]; S.dress(fl, s); fl.isConnected = q === 79; old.push(fl); }
    tick(); tick(); var kept = S._dressedCount() - had; old[0].isConnected = true; S.dress(old[0], s); var back = S._dressedCount() - had;
    ck('pipe look: of 80 redrawn lines only the one on the board is still written each tick, and one put back is written again', kept === 1 && back === 2, had + ' ' + kept + ' ' + back);
  })();
  // the pipe's marks run right through the mouth. The vessel's two nozzles hand their marks to the vessel's own streams: graded in machines()
  var nz = [['Steam Generator', 3], ['Pressurizer', 1]].map(function (q) { var c = build(q[0], { real: true, scaled: true }); return below(c.el, function (n) { return n.attrs['data-role'] === 'nozzle-flow'; }).map(function (g) {
    var b = below(g, function (n) { return n.tag === 'rect'; })[0].attrs, run = below(g, function (n) { return n.tag === 'polyline' && n.attrs['data-dash-t'] != null; })[0], sc = 1 / +/scale\(([\d.]+)/.exec(run.parentNode.attrs.transform)[1], P = run.attrs.points.split(' ').map(function (p) { return p.split(',').map(function (v) { return v / sc; }); });
    var need = 6 / sc, over = P.map(function (p) { return Math.max(+b.x - p[0], p[0] - +b.x - +b.width, +b.y - p[1], p[1] - +b.y - +b.height); }); return Math.max.apply(null, over) >= need * 0.6 ? 1 : 0; }).join(''); }).join(' ');
  ck('nozzles of the steam generator and the pressurizer: the pipe\'s marks run on past the mouth, clipped to the bore', nz === '1111 1', nz);
}
/* ---- THE CARDS THAT BECAME MACHINES, and the water's path through the vessel (owner, 2026-12-23) ---- */
function machines(ck) {
  var full = JSON.parse(JSON.stringify(window.RD_PWR_BOARD_DOC)); RD.PwrBoardDriver.docPatches(full);
  var it = function (id) { return full.items.filter(function (i) { return i.id === id; })[0]; };
  var mk = function (id) { return build(it(id).comp, Object.assign({ real: true }, it(id))); };
  var ids = ['imrqrnclhn', 'ims2k81zwi8', 'ims3vqox0fc', 'imrmsjta95r', 'imrppx5n1ay'];
  ck('the polisher, the aux feed pumps, the two water tanks and the accumulator are drawn as equipment, not cards', ids.every(function (i) { return it(i).kind === 'component' && !it(i).surface && RD.BoardComps[it(i).comp]; }), ids.map(function (i) { return it(i).kind; }).join());
  // every board pipe that ends on one has a run of its own inside, starting where the pipe ends
  var bad = [], n = 0;
  full.pipes.forEach(function (p) { [p.from, p.to].forEach(function (e) {
    var id = e.split('/')[0], port = e.split('/')[1]; if (ids.indexOf(id) < 0) return; n++;
    var I = it(id), pt = I.ports.filter(function (q) { return '~' + q.id === port; })[0], L = mk(id).legEls(port), at = pt.edge === 'right' ? [I.width, pt.off] : [pt.off, 0];
    if (!L || Math.hypot(L.pts[0][0] - at[0], L.pts[0][1] - at[1]) > 0.5) bad.push(e); }); });
  ck('every pipe that ends at a machine runs on inside it from the same point', n === 8 && !bad.length, n + ' ends, off: ' + bad.join());
  // the accumulator: two thirds water at 100 %, falling with the fill, no water line on an empty tank
  var A = mk('imrppx5n1ay'), w = A.find(function (q) { return q.attrs['data-role'] === 'acc-water'; })[0], ln = A.find(function (q) { return q.attrs['data-role'] === 'acc-surface'; })[0];
  var lv = [100, 50, 0].map(function (f) { A.update({ fill: f, temp: 49 }); return +w.attrs.height / 50; });
  ck('the accumulator stands two thirds full at 100 % and its level follows the fill to empty', Math.abs(lv[0] - 2 / 3) < 0.01 && Math.abs(lv[1] - 1 / 3) < 0.01 && lv[2] === 0 && ln.attrs.display === 'none', lv.join() + ' ' + ln.attrs.display);
  // auxiliary feed is drawn as a tank, one pump and a pipe (owner, 2026-12-26): the one wheel turns when either of the plant's two pumps delivers
  var P = mk('ims2k81zwi8'), wh = P.find(function (q) { return q.attrs['class'] === 'pm-wheel'; });
  var tn = [[1, 0], [0, 1], [1, 1], [0, 0]].map(function (q) { P.update({ motor: q[0], turbine: q[1], temp: 40 }); return wh.map(function (e) { return e.style.animation ? 1 : 0; }).join(''); }).join(' ');
  ck('auxiliary feed: one pump, turning while the motor pump or the steam pump delivers and still when neither does', tn === '1 1 1 0', tn);
  // tanks whose inventory the plant does not keep draw no level
  ck('no level is drawn on the two tanks the plant keeps no level for', ['ims3vqox0fc', 'imrmsjta95r'].every(function (i) { return !mk(i).find(function (q) { return /water|surface/.test(q.attrs['data-role'] || ''); }).length; }));
  // the relief tank: a shell on two saddles, dark and dry at rest; receiving, the hollow is washed in the phase's color, two drips fall and the rim lights
  var rt = build('Relief Tank'), D = function (q) { return q.attrs.d || ''; }, cl = function (c) { return rt.find(function (q) { return c.test(q.attrs['class'] || ''); }); };
  var sad = rt.find(function (q) { return /^M\d+,25 h6 l2,8 h-10 Z$/.test(D(q)); }), hol = rt.find(function (q) { return /^M7,4 H43 /.test(D(q)); }), shown = function () { return [hol[1]].concat(cl(/^rt-rim/), cl(/^rt-drip/)).map(function (q) { return q.style.display === 'none' ? 0 : 1; }).join(''); };
  var seen = [[false, 'steam'], [true, 'steam'], [true, 'water'], [false, 'water']].map(function (q) { rt.update({ receiving: q[0], contents: q[1] }); return shown() + (q[0] ? hol[1].attrs.fill : ''); }).join(' ');
  ck('the relief tank stands on two saddles, dry at rest; receiving, it shows a wash in the phase\'s color, two drips and a lit rim, and no level', sad.length === 2 && hol.length === 2 && seen === '0000 1111#8a949a 1111#2a6fb8 0000' && !rt.find(function (q) { return /water|surface|level/.test(q.attrs['data-role'] || ''); }).length, [sad.length, hol.length, seen].join(' '));
  vesselWays(ck, true); if (suite.vessel !== false) { vesselWays(ck, false); vesselArt(ck); } if (suite.vessel !== false || suite.mouths) steamOn(ck);   // an injection in a file the new vessel does not read skips it
}
/* THE COLD PIPE'S STEAM GOES ON INTO THE VESSEL (owner, 2026-12-28: "steam bubbles seem to end abruptly as they enter the reactor on the cold inlet."), and the same at the other mouths.
 * On real pipe lines at the board's scale: what the page shows at a point is worked out from the strokes and outlines themselves, not from the code that placed them. */
function steamOn(ck) {
  var others = window.StdPipe; (0, eval)(steamOn.kit || fs.readFileSync(path.join(DIR, '..', 'std_pipe.js'), 'utf8'));   // a clock of its own: the checks after this one read the shared one
  var S = window.StdPipe, K = S.createKit(h), s = 0.6, qs = document.querySelectorAll; document.querySelectorAll = function () { return []; };
  function role(n, r) { return below(n, function (q) { return q.attrs['data-role'] === r; })[0]; }
  function whole(c) { below(c.el, function (n) { n.isConnected = true; }); return c; }
  // the outlines of a path of bubbles: round ones as [x, y, r], the rest as points
  function shapes(g) { var o = []; if (g && g.style.display !== 'none') g.children[g.children.length - 1].children.forEach(function (p) { if (p.tag !== 'path' || +p.attrs['fill-opacity'] < 0.03) return; (p.attrs.d.match(/M[^M]+/g) || []).forEach(function (d) { var a = /^M(\S+) (\S+)a(\S+) /.exec(d); if (a) o.push({ c: [+a[1] + +a[3], +a[2]], r: +a[3] }); else if (/L/.test(d)) { var q = d.slice(1, -1).split('L').map(function (t) { return t.split(' ').map(Number); }); if (q.length > 3) o.push({ p: q, c: q.reduce(function (m, v) { return [m[0] + v[0] / q.length, m[1] + v[1] / q.length]; }, [0, 0]) }); } }); }); return o; }
  function inOne(L, x, y) { return L.some(function (q) { return q.p ? inside(q.p, x, y) : Math.hypot(x - q.c[0], y - q.c[1]) < q.r; }); }
  // is a bubble's face at (x, y) on a level pipe line: a dash of no length past the line's end is not there
  function onPipe(fl, x, y) { return marks(fl).some(function (e) { if (e.tag !== 'polyline' || e.attrs.stroke !== S.BUBBLE) return false;
    var q = e.attrs.points.split(' ').map(function (t) { return t.split(',').map(Number); }), a = q[0], b = q[q.length - 1], L = Math.abs(b[0] - a[0]), w = +e.attrs['stroke-width'] / 2, da = e.attrs['stroke-dasharray'].split(' ').map(Number), at = Math.abs(x - a[0]), dy = Math.abs(y - a[1]); if (dy >= w) return false;
    var tot = da.reduce(function (m, v) { return m + v; }, 0), p = -(+e.attrs['stroke-dashoffset'] % tot) - 2 * tot, i = 0, run = Math.sqrt(w * w - dy * dy);
    for (; p < L + tot; i++) { var l = da[i % da.length]; if (i % 2 === 0) { var f = Math.max(0, p), t = Math.min(L, p + l); if (f <= t && at > f - run && at < t + run) return true; } p += l; } return false; }); }
  RD.BoardChoice = { classic: false };
  var V = whole(build('Reactor Vessel v2', { real: true, scaled: true })), P = V.port('cold-in').attrs, a = [+P.cx * s, +P.cy * s], G = K.pipe({ points: [a, [a[0] + 150, a[1]]], d: 12, fluid: { phase: 'water', temp: 290 } }), f = G.childNodes[2].attrs; below(G, function (n) { n.isConnected = true; });
  V.joinPipe('cold-in', { t: +f['data-dash-t'], w: +f['data-dash-w'], side: +f['data-dash-side'], drawn: +f['data-dash-dir'], len: 150, atEnd: false, offset: +f.strokeDashoffset });
  function set(o, u) { var c = S.fluidAt('water', 290, o.v), st = Object.assign({ bore: c.bore, flow: c.flow, sys: 'primary', phase: 'water', temp: 290, v: 0, strat: 0, moving: true, rev: false, speed: 1 }, o);
    V.update(Object.assign({ tcold: 290, thot: 290, coreInv: 100, lpVoid: 0, dcVoid: 0, coreVoid: 0, headVoid: 0, hotVoid: 0 }, u)); S.follow(G.childNodes[2], st); V.paintLeg('cold-in', st); S.flowRate('primary', st.moving ? st.speed : 0); S._advanceClock(4000); S._writeDashes(); }
  var go = role(V.el, 'rv-cold-bubbles'), nz = V.legEls('cold-in').flow, MX = 422.5 * s;
  if (!go || !role(V.el, 'rv-steam-nose')) { ck('steam into the vessel: the new board draws it', false, 'not there'); V.destroy(); window.StdPipe = others; document.querySelectorAll = qs; delete RD.BoardChoice; return; }
  function tick(sp) { S._advanceClock(1000 * S.DASH_CYCLE_S / 12.5 / (sp || 1)); S._writeDashes(); }   // 2 px of the pipe's marks
  var bad = [], hit = 0; [0.07, 0.37, 0.64].forEach(function (v) { set({ v: v }, { dcVoid: v, lpVoid: v }); var off = 0; for (var i = 0; i < 50; i++) { tick(); var L = shapes(go); for (var y = a[1] - 5; y <= a[1] + 5; y += 1) { var p = onPipe(nz, MX, y), q = inOne(L, MX, y); if (p) hit++; if (p !== q) off++; } } bad.push(off); });
  ck('steam into the vessel: no gap at the cold inlet, at 7, 37 and 64 % steam: a bubble or slug in the mouth is there on both sides of the joint', hit > 200 && bad.every(function (n) { return n <= 0.04 * hit; }), bad.join(' ') + ' of ' + hit);
  // how much of it there is by depth, on the inlet's side and on the other
  function depth(o, u) { set(o, u); var A = [0, 0, 0, 0], B = [0, 0, 0, 0]; for (var i = 0; i < 50; i++) { tick(o.speed);   // the same way travelled per look at any flow, or the count depends on where the marks stand
      shapes(go).forEach(function (q) { var x = q.c[0] / s, y = q.c[1] / s, k = Math.floor((y - 300) / 50); if (k >= 0 && k < 4 && (x > 385 || x < 175)) (x > 385 ? A : B)[k] += q.p ? 3 : 1; }); } return { near: A, far: B }; }
  var cold = depth({ v: 0.35 }, {}), hot = depth({ v: 0.35 }, { dcVoid: 0.34, lpVoid: 0.34 }), slow = depth({ v: 0.35, speed: 0.3 }, {});
  ck('steam into the vessel: in a subcooled annulus the bubbles grow fewer with depth and are gone before its foot, none on the far side, and sooner at a slower flow', cold.near[0] > cold.near[1] && cold.near[1] >= cold.near[2] && cold.near[3] === 0 && !cold.far.some(Number) && slow.near[1] < cold.near[1], JSON.stringify([cold, slow]));
  ck('steam into the vessel: in an annulus that carries as much steam they go all the way down, on both sides', hot.near[3] > 0.7 * hot.near[0] && hot.far[3] > 0.7 * hot.near[3], JSON.stringify(hot));
  set({ v: 0.35 }, {}); set({ v: 0 }, { dcVoid: 0.2 }); tick();
  ck('steam into the vessel: no bubbles with no steam in the pipe', shapes(go).length === 0 && role(V.el, 'rv-steam-nose').attrs.display === 'none', shapes(go).length);
  var still = (set({ v: 0.35, moving: false, speed: 0 }, { dcVoid: 0.34 }), tick(), JSON.stringify(shapes(go))); tick(); tick();
  ck('steam into the vessel: standing water\'s bubbles stand', JSON.stringify(shapes(go)) === still && still.length > 9, still.length);
  // a settled pipe: its layer ends in a nose, and what it lets go rises to the annulus's own surface
  function heights() { var up = 0, down = 0; for (var i = 0; i < 200; i++) { tick(); shapes(go).forEach(function (q) { if (q.c[0] / s > 420) return; if (q.c[1] / s > 300) down++; else up++; }); } return [up, down]; }
  var nose = role(V.el, 'rv-steam-nose'), spill = role(V.el, 'rv-spill'); set({ v: 0.4, strat: 1, speed: 0.2 }, { dcVoid: 0.1, lpVoid: 0.1 }); var hh = heights(), n1 = nose.attrs.display !== 'none' && +nose.attrs.opacity > 0.9;
  ck('steam into the vessel: at low flow the pipe\'s layer of steam ends in a nose and its bubbles rise, none is carried down', n1 && hh[0] > 20 && hh[1] === 0, hh.join(' '));
  var dry = { coreInv: 20, dcVoid: 0.95, lpVoid: 0.1, coreVoid: 0.95, headVoid: 1, hotVoid: 1 }, foot = function () { return spill.attrs.display === 'none' ? 0 : Math.max.apply(null, spill.attrs.d.match(/[\d.]+,[\d.]+/g).map(function (t) { return +t.split(',')[1]; })); };
  set({ v: 0.5, strat: 1, speed: 0.2 }, dry); var run = foot(); set({ v: 0.5, strat: 1, moving: false, speed: 0 }, dry); var stood = foot();
  ck('steam into the vessel: over a drained annulus the pipe\'s water falls from the lip to the water below, only while the loop flows', run > 400 && stood > 300 && stood < 310, run + ' ' + stood);
  RD.BoardChoice = { classic: true }; var old = build('Reactor Vessel v2', { real: true, scaled: true }); RD.BoardChoice = { classic: false };
  ck('steam into the vessel: the classic board has none of it', !!go && !role(old.el, 'rv-cold-bubbles') && !role(old.el, 'rv-hot-bubbles') && !role(old.el, 'rv-cold-mouth') && !role(old.el, 'rv-outlet-veil'), '');
  // the same at the generator's bowl and the pressurizer
  var st = function (v) { var c = S.fluidAt('water', 290, v); return { bore: c.bore, flow: c.flow, sys: 'primary', phase: 'water', temp: 290, v: v, strat: 0, moving: true, rev: false, speed: 1 }; }, J0 = { t: 0, w: 0, side: 1, drawn: 1, len: 100, atEnd: true };
  var g = whole(build('Steam Generator', { real: true, scaled: true })), z = whole(build('Pressurizer', { real: true, scaled: true })); g.joinPipe('hot-in', J0); g.joinPipe('cold-out', J0); z.joinPipe('surge', J0); z.update({ level: 60 });
  function seen(v) { g.paintLeg('hot-in', st(v)); g.paintLeg('cold-out', st(v)); z.paintLeg('surge', st(v)); var o = [0, 0, 0], B = [[], [], []]; for (var i = 0; i < 25; i++) { tick(); below(g.el, function (n) { return n.attrs['data-role'] === 'sg-mouth-bubbles'; }).concat(role(z.el, 'surge-bubbles')).forEach(function (n, k) { var L = shapes(n); if (L.length) o[k]++; B[k] = B[k].concat(L); }); }
    o.way = B.map(function (L) { var X = L.map(function (q) { return q.c[0]; }), Y = L.map(function (q) { return q.c[1]; }); return L.length ? Math.round(Math.hypot(Math.max.apply(0, X) - Math.min.apply(0, X), Math.max.apply(0, Y) - Math.min.apply(0, Y))) : 0; }); return o; }   // way: how far they are seen to go on, from the first to the last place
  var on = seen(0.37), none = seen(0);
  ck('steam into the generator\'s bowl, out of it, and into the pressurizer: the pipe\'s bubbles go on past the mouth; none without steam', on.every(function (n) { return n > 12; }) && none.join() === '0,0,0' && on.way.every(function (n) { return n > 6; }) /* cut at the mouth: 0 and 4 */, on.join(' ') + ' way ' + on.way.join(' ') + ' / ' + none.join(' '));
  // a bubble on a joint of two pipes: both lines draw it, each on its own side
  var A = [[0, 0], [60, 0]], B = [[60, 0], [130, 0]], two = [A, B].map(function (p) { var q = K.pipe({ points: p, d: 12, fluid: { phase: 'water', temp: 290 } }); below(q, function (n) { n.isConnected = true; }); return q.childNodes[2]; }), odd = 0, some = 0;
  [0.2, 0.64].forEach(function (v) { two.forEach(function (e) { S.follow(e, st(v)); }); for (var i = 0; i < 50; i++) { tick(); for (var y = -4; y <= 4; y++) { var l = onPipe(two[0], 60, y), r = onPipe(two[1], 60, y); if (l) some++; if (l !== r) odd++; } } });
  var cut = two.every(function (e) { return /pipecut/.test(e.__dress.g.attrs['clip-path'] || ''); });
  ck('pipe look: a bubble on the joint of two pipes is whole, and each pipe is cut square at its end', some > 60 && odd <= 0.05 * some && cut, odd + ' of ' + some + ' ' + cut);
  var none0 = K.pipe({ points: [[5, 5], [5, 5]], d: 12, fluid: { phase: 'water', temp: 290 } }), threw = ''; below(none0, function (n) { n.isConnected = true; }); try { S.follow(none0.childNodes[2], st(0.4)); } catch (e) { threw = String(e); } below(none0, function (n) { n.isConnected = false; });
  ck('pipe look: a pipe of no length with steam in it draws without an error', !threw, threw);
  var w0 = 0, fresh = whole(build('Reactor Vessel v2', { real: true, scaled: true })), calm = function (i) { fresh.update({ tcold: 290 + i * 1e-4, thot: 320 - i * 1e-4, coreInv: 100, lpVoid: 0, dcVoid: 0, coreVoid: 0, headVoid: 0, hotVoid: 0 }); fresh.paintLeg('cold-in', Object.assign(st(0), { temp: 290 + i * 1e-4 })); }; calm(0); calm(1);
  below(fresh.el, function (n) { return n.attrs['data-role'] === 'rv-go-clip' || (n.attrs['data-role'] === 'rv-cold-mouth') || n.tag === 'stop'; }).forEach(function (n) { [n].concat(n.children).forEach(function (e) { var was = e.setAttribute; e.setAttribute = function (a, b) { w0++; was.call(e, a, b); }; }); }); for (var c0 = 2; c0 < 22; c0++) calm(c0);
  ck('steam into the vessel: at steady power, with a temperature that wanders by a ten thousandth, the mouths write nothing to the page', w0 === 0, w0); fresh.destroy(); below(fresh.el, function (n) { n.isConnected = false; });
  var bend = K.pipe({ points: [[60, 0], [60, 40], [20, 40]], d: 12, fluid: { phase: 'water', temp: 290 } }).childNodes[2].attrs.points.split(' ');
  ck('pipe look: a riser that turns to the left is drawn from the run\'s end, the way of the pipe it joins', bend[0] === '20,40', bend[0]);
  [V.el, G, g.el, z.el].forEach(function (n) { below(n, function (q) { q.isConnected = false; }); }); [V, g, z].forEach(function (c) { c.destroy(); }); window.StdPipe = others; document.querySelectorAll = qs; delete RD.BoardChoice;
}
/* the reactor vessel is drawn two ways: the classic board keeps 1.12's, the new board has its own (2026-12-28) */
function vessel(classic, cfg) { RD.BoardChoice = { classic: classic }; var V = build('Reactor Vessel v2', cfg); delete RD.BoardChoice; V.role = function (r) { return below(V.el, function (q) { return q.attrs['data-role'] === r; }); }; return V; }
function vesselWays(ck, classic) {
  // the vessel's own marks: one path down (cold leg, annulus, lower head), one up (core, hot leg), on real pipes at the board's scale
  var V = vessel(classic, { real: true, scaled: true }), OUT = classic ? 377 : 382, who = classic ? 'the classic board\'s vessel: ' : 'the new board\'s vessel: ', S = window.StdPipe, K = S.createKit(h), s = 0.6, PH = V.port('hot-out').attrs, PC = V.port('cold-in').attrs, qs = document.querySelectorAll; document.querySelectorAll = function () { return []; };
  var legP = [['hot-out', [+PH.cx * s, +PH.cy * s], 1], ['cold-in', [+PC.cx * s, +PC.cy * s], -1]].map(function (q) { var a = q[1], b = [a[0] + 150, a[1]], pts = q[2] > 0 ? [a, b] : [b, a], g = K.pipe({ points: pts, d: 12, fluid: { phase: 'water', temp: 290 } }), f = g.childNodes[2].attrs; g.fl = g.childNodes[2]; g.id = q[0];
    V.joinPipe(q[0], { t: +f['data-dash-t'], w: +f['data-dash-w'], side: +f['data-dash-side'], drawn: +f['data-dash-dir'], len: 150, atEnd: false, offset: +f.strokeDashoffset }); below(g, function (n) { n.isConnected = true; }); return g; });
  below(V.el, function (n) { n.isConnected = true; });
  function vset(o) { legP.forEach(function (g) { var c = S.fluidAt('water', 290, 0), st = Object.assign({ bore: c.bore, flow: c.flow, sys: 'primary', phase: 'water', temp: 290, v: 0, strat: 0, moving: true, rev: false, speed: 1 }, o); S.follow(g.fl, st); V.paintLeg(g.id, st); }); S.flowRate('primary', o.moving === false ? 0 : o.speed || 1); S._advanceClock(4000); S._writeDashes(); }
  V.update({ tcold: 290, thot: 290, showFlow: true }); vset({});
  V.all = below(V.el, function () { return true; }); var VS = V.all.filter(function (q) { return q.attrs['data-role'] === 'rv-stream'; }), drawnOf = function (g) { return (marks(g)[0] || { attrs: {} }).attrs.d; }, nz = function (id) { return drawnOf(V.legEls(id).flow); };
  function yes(C, x, y) { return C.some(function (m) { return x > m.box[0] && x < m.box[1] && y > m.box[2] && y < m.box[3] && inside(m.all, x, y); }); }
  /* A MARK RUNS ACROSS A JOINT: over two repeats of marks, half a px at a time, how often one side of the joint shows a mark and the other, 1 px on, none. J: [name, drawing, x, y, drawing, x, y]; gives [differing, with a mark], in % of the looks */
  function across(J) {
    var n = 200, D = { down: function () { return VS[0].attrs.d; }, up: function () { return VS[1].attrs.d; }, out: function () { return nz('hot-out'); }, inn: function () { return nz('cold-in'); }, hot: function () { return drawnOf(legP[0].fl); }, cold: function () { return drawnOf(legP[1].fl); } }, R = J.map(function () { return [0, 0]; });
    for (var i = 0; i < n; i++) { S._advanceClock(500 * S.DASH_CYCLE_S / 25); S._writeDashes(); var C = {}; Object.keys(D).forEach(function (k) { C[k] = comets(D[k]()); }); J.forEach(function (q, m) { var a = yes(C[q[1]], q[2], q[3]), b = yes(C[q[4]], q[5], q[6]); if (a !== b) R[m][0] += 100 / n; if (a) R[m][1] += 100 / n; }); }
    return J.map(function (q, m) { return [q[0], R[m].map(Math.round)]; });
  }
  var absX = V.all.filter(function (q) { return q.attrs['data-role'] === 'rv-absorber'; }).map(function (q) { return +q.attrs.x + 5; }).sort(function (a, b) { return a - b; }), LN = S.LANES.map(function (L) { return L[0] * 12; }), J = [];
  [-7.6, 7.6].forEach(function (k) { absX.forEach(function (x) { J.push(['under the rod at ' + x, 'down', (x + k) * s, 486 * s + 0.5, 'up', (x + k) * s, 486 * s - 0.5]); }); });
  // the pipe's two lines at each nozzle, by where its own marks stand
  function lineY(d) { var o = {}; comets(d).forEach(function (m) { o[m.tip[1].toFixed(1)] = 1; }); return Object.keys(o).map(Number); }
  var Yh = lineY(drawnOf(legP[0].fl)), Yc = lineY(drawnOf(legP[1].fl));
  Yh.forEach(function (y) { J.push(['core to outlet', 'up', OUT * s - 0.5, y, 'out', OUT * s + 0.5, y], ['outlet to pipe', 'out', PH.cx * s - 0.5, y, 'hot', PH.cx * s + 0.5, y]); });
  Yc.forEach(function (y) { J.push(['pipe to inlet', 'cold', PC.cx * s + 0.5, y, 'inn', PC.cx * s - 0.5, y], ['inlet to annulus', 'inn', 422.5 * s + 0.5, y, 'down', 422.5 * s - 0.5, y]); });
  J = across(J);
  var worstV = J.reduce(function (m, q) { return Math.max(m, q[1][0]); }, 0), least = J.reduce(function (m, q) { return Math.min(m, q[1][1]); }, 100);
  ck(who + 'the vessel\'s water runs unbroken from the cold leg, down, round the head, up both sides of every rod and out at the hot leg', VS.length === 2 && absX.length === 4 && Yh.length === 2 && Yc.length === 2 && worstV <= 6 && least > 40, worstV + ' ' + least + ' ' + J.filter(function (q) { return q[1][0] > 6 || q[1][1] <= 40; }).map(function (q) { return q[0] + ' ' + q[1]; }).join('; '));
  var wideV = [], lenV = []; VS.concat([null]).forEach(function (q) { comets(q ? q.attrs.d : drawnOf(legP[0].fl)).filter(function (m) { return m.whole; }).forEach(function (m) { wideV.push(m.wide); }); });
  ck(who + 'the marks in the vessel are the pipe\'s own size', wideV.length > 12 && Math.max.apply(null, wideV) <= 2.75 && Math.max.apply(null, comets(VS[1].attrs.d).map(function (m) { return m.wide; })) > 2.6, wideV.map(function (v) { return v.toFixed(2); }).join(' '));
  vset({ moving: false, speed: 0 }); ck(who + 'the vessel: with no flow its water shows no marks', VS.every(function (q) { return q.parentNode.style.visibility === 'hidden'; }), VS.map(function (q) { return q.parentNode.style.visibility; }).join());
  vset({}); document.querySelectorAll = qs;
  V.update({ tcold: 280, thot: 320, coreInv: 60, showFlow: true }); var clip = V.all.filter(function (q) { return q.attrs['data-role'] === 'rv-wet-clip'; })[0], sf = V.all.filter(function (q) { return q.attrs['data-role'] === 'rv-surface'; })[0];
  ck(who + 'with the vessel drained the streams run only below the water line', +clip.attrs.y > 200 && Math.abs(+clip.attrs.y - +sf.attrs.y1) < 0.5, clip.attrs.y + ' ' + sf.attrs.y1);
  legP.concat([V.el]).forEach(function (g) { below(g, function (n) { n.isConnected = false; }); }); V.destroy();   // off the shared clock, or every injection's run is slower than the last
}
function vesselArt(ck) {
  var S = window.StdPipe, D = RD.PwrBoardDriver, AT = { regFrac: 0.97, shutFrac: 1, power: 1, coreInv: 100, boil: 0, glow: true, showFlow: true, tcold: 288, thot: 321, hotVoid: 0, lpVoid: 0, dcVoid: 0, coreVoid: 0, headVoid: 0, headT: 305, headSteam: 0 };
  /* THE CLASSIC BOARD KEEPS 1.12'S VESSEL, line for line: every element with its attributes at power, tripped, drained, dry and melted, against the sum the file of
   * 34c09957 gives in this same harness. The nozzles' ids count up over the whole run, so they are left out of the sum. */
  function sum(classic) {
    var V = vessel(classic, { real: true, scaled: true }), out = '', n = 0;
    [AT, { regFrac: 0, shutFrac: 0, power: 0.02, boil: 40 }, { coreInv: 40, hotVoid: 1, lpVoid: 0.1, dcVoid: 0.5, coreVoid: 0.8, headVoid: 1 }, { cladC: 1300, oxFrac: 0.1, damaged: true }, { coreInv: 0, lpVoid: 1, dcVoid: 1, coreVoid: 1, melted: true }].forEach(function (p) {
      V.update(p); (function walk(e) { n++; out += e.tag + JSON.stringify(e.attrs) + JSON.stringify(Object.assign({}, e.style)) + '('; e.children.forEach(walk); out += ')'; })(V.el); });
    V.destroy(); return n + ' ' + require('crypto').createHash('sha256').update(out.replace(/\b(nk|noz)\w+/g, '$1')).digest('hex').slice(0, 12);
  }
  var a = sum(true), b = sum(false);
  ck('vessel: the classic board has the one of 1.12, the new board its own', a === '1992 3f4472f8f6df' && a !== b, a + ' / ' + b);
  /* the new board's, through the board's own wiring: what the plant publishes about the head is what is drawn there */
  var V = vessel(false), one = function (r) { return V.role(r)[0]; }, on = function (e) { return e.attrs.display !== 'none'; }, box = function (e) { var q = e.attrs; return [+q.x, +q.y, +q.x + +q.width, +q.y + +q.height]; }, ty = function (e) { return +(/,(-?[\d.]+)px/.exec(e.style.transform) || [0, 0])[1]; };
  function head(t, more) { V.update(Object.assign({}, D.compProps({ id: 'reactorVessel' }, { true_state: Object.assign({ core_uncovered_frac: 0, primary_void_fraction: 0, core_void_fraction: 0, lower_plenum_void_fraction: 0, downcomer_void_fraction: 0 }, t), instruments: { tcold: 288, thot: 321, tavg: 305, power_range: 100, primary_pressure: 15.4 }, control_state: {}, rod_groups: [] }), more));
    return { y: +one('rv-dome-clip').attrs.y, water: on(one('rv-dome-water')), line: on(one('rv-dome-surface')), at: +one('rv-dome-surface').attrs.y1, fill: one('rv-dome-water').attrs.fill, plenum: one('rv-plenum').attrs.fill }; }
  if (!one('rv-dome-clip') || !one('rv-guide-tubes')) { ck('the new vessel: the head and the guide tubes are drawn', false, 'not there'); return; }
  var TOP = 76, FOOT = 152, full = head({ vessel_head_temp_c: 315, vessel_head_void_fraction: 0 });
  ck('the new vessel: at power the head is full of water, up to its top, with no water line', full.water && !full.line && full.y <= TOP, JSON.stringify(full));
  var hues = [230, 288, 315, 321].map(function (t) { return head({ vessel_head_temp_c: t, vessel_head_void_fraction: 0 }).fill; });
  ck('the new vessel: the head\'s water has the colour of the head\'s own temperature, on the scale of the rest of the water', hues.join() === 'water@230,water@288,water@315,water@321' && head({ vessel_head_temp_c: 321 }, { tcold: 288, thot: 321 }).fill === full.plenum, hues.join() + ' ' + full.plenum);
  /* the line against the head's own volume, worked here from the half ellipsoid: share of its volume above a height */
  var st = [0.02, 0.25, 0.5, 0.75].map(function (v) { var q = head({ vessel_head_temp_c: 300, vessel_head_void_fraction: v }), u = (q.at - TOP) / (FOOT - TOP), n = 0, N = 4000; for (var i = 0; i < N; i++) { var z = u * (i + 0.5) / N; n += (1 - (1 - z) * (1 - z)) * u / N; } return [v, q.line && q.water && q.at === q.y && !on(one('rv-surface')), +(n * 1.5).toFixed(3)]; });
  ck('the new vessel: steam the plant publishes in the head stands over a water line at its share of the volume, while the vessel below is full', st.every(function (q) { return q[1] && Math.abs(q[2] - q[0]) < 0.01; }), JSON.stringify(st));
  var dry = head({ vessel_head_temp_c: 300, vessel_head_void_fraction: 1 }), old = head({}, { hotVoid: 0 }), oldS = head({}, { hotVoid: 1 });
  ck('the new vessel: a head all steam has no water and no line; a plant that publishes neither follows the inlet and the plenum', !dry.water && !dry.line && old.water && !old.line && old.fill === 'water@288' && !oldS.water, JSON.stringify([dry, old, oldS]));
  /* THE CORE'S DAMAGE IN STAGES (owner, 2026-12-29). What the plant publishes goes through the board's wiring; pinTop 280, pinBot 452. */
  var core = function (t) {
    V.update(D.compProps({ id: 'reactorVessel' }, { true_state: Object.assign({ core_uncovered_frac: 0.7, primary_void_fraction: 1, core_void_fraction: 0.9, lower_plenum_void_fraction: 0.1, downcomer_void_fraction: 0.5, oxidation_frac: 0.07, clad_temp_c: 1200, fuel_damaged: true, damaged_core_frac: 0.7, clad_damage_share: 0, clad_melt_share: 0, fuel_melt_share: 0 }, t), instruments: { tcold: 288, thot: 321, tavg: 305, power_range: 0, primary_pressure: 7 }, control_state: {}, rod_groups: [] }));
    var seen = function (r) { return V.role(r).filter(on); }, sum = function (r, f) { return seen(r).reduce(function (n, e) { return n + f(e.attrs); }, 0); };
    var rods = seen('bent-rod').map(function (e) { return (e.attrs.d.match(/-?[\d.]+,-?[\d.]+/g) || []).map(function (w) { return w.split(',').map(Number); }); });
    var tops = rods.map(function (P) { return Math.min.apply(null, P.map(function (z) { return z[1]; })); });
    return { glow: seen('hot-rod').length ? +one('rv-hot-clip').attrs.y + +one('rv-hot-clip').attrs.height : 0, straight: seen('fuel-pin').length && on(V.role('fuel-pin')[0].parentNode), rods: rods, lost: tops.length ? tops.reduce(function (n, y) { return n + y - 278; }, 0) / tops.length : 0,
      split: sum('rod-split', function (a) { return +a['stroke-dasharray'].split(' ')[2]; }) / 15, piece: sum('rod-piece', function (a) { return a.width * a.height; }), ran: sum('melt-crust', function (a) { return a.rx * a.ry; }), pool: seen('core-pool').length, head: seen('corium').length }; };
  var hot = core({ fuel_damaged: false, clad_temp_c: 900 }), cool = core({ fuel_damaged: false, clad_temp_c: 340 }), froth = core({ fuel_damaged: false, clad_temp_c: 900, core_uncovered_frac: 0, primary_void_fraction: 0.3, core_void_fraction: 0.3 });
  ck('core: before any damage the length in steam glows down to the water line, and the rods are whole', Math.abs(hot.glow - (280 + 0.7 * 172)) < 1 && hot.straight && !hot.rods.length && !cool.glow && froth.glow > 450, JSON.stringify([hot.glow, cool.glow, froth.glow]));
  var d0 = core({}), d1 = core({ clad_damage_share: 0.01 }), d2 = core({ clad_damage_share: 0.3 }), d3 = core({ clad_damage_share: 1 });
  ck('core: at the damage limit nothing has moved yet, and a hundredth past it hardly', d0.rods.length === 15 && Math.abs(d0.lost) < 0.3 && d0.split === 0 && d0.piece === 0 && d1.lost < 0.5 && d1.split < 0.1, JSON.stringify([d0.lost, d0.split, d1.lost, d1.split]));
  ck('core: ...then the rods split and lose their tops by degrees, still standing, with no melt drawn', d2.split > 1 && d3.split > d2.split * 2 && d2.lost > 0.5 && d3.lost > d2.lost * 2 && d3.lost < 40 && d3.piece > d2.piece && d2.piece > 0 && !d3.ran && !d3.pool && !d3.head, JSON.stringify([d2.lost, d3.lost, d2.split, d3.split]));
  ck('core: only the length that stood in steam past the limit is hurt; the foot of every rod stands straight', d3.rods.every(function (P) { return P.filter(function (z) { return z[1] > 280 + 0.7 * 172 + 0.1; }).length === 2; }) && d3.rods.every(function (P) { return P.some(function (z) { return Math.abs(z[1] - (280 + 0.7 * 172)) < 0.2; }); }), JSON.stringify(d3.rods[0]));
  var m0 = core({ clad_damage_share: 1, clad_melted: true, clad_melt_share: 1e-5 }), m1 = core({ clad_damage_share: 1, clad_melt_share: 0.022 }), m2 = core({ clad_damage_share: 1, clad_melt_share: 1 });
  ck('core: melted cladding begins from nothing, is plain at the 2 % Three Mile Island\'s list ends on, and grows from there; the fuel is not drawn melted', m0.ran < 4 && m1.ran > 150 && m2.ran > m1.ran * 2 && Math.abs(m0.lost - d3.lost) < 1 && m2.lost > m1.lost + 10 && !m2.pool && !m2.head, JSON.stringify([m0.ran, m1.ran, m2.ran, m0.lost, m1.lost, m2.lost]));
  var f0 = core({ clad_damage_share: 1, clad_melt_share: 1, melted: true, fuel_melt_share: 0 }), f1 = core({ clad_damage_share: 1, clad_melt_share: 1, melted: true, fuel_melt_share: 0.4 }), f2 = core({ clad_damage_share: 1, clad_melt_share: 1, melted: true, fuel_melt_share: 1, damaged_core_frac: 1 });
  ck('core: melted fuel is a third stage, on the plant\'s own melt alone, from nothing to stubs over a pool', !f0.pool && Math.abs(f0.lost - m2.lost) < 0.1 && f1.pool === 1 && f1.head === 1 && f1.lost > f0.lost + 10 && f2.lost > 140, JSON.stringify([f0.lost, f1.lost, f2.lost]));
  var again = core({ clad_damage_share: 0.3 }), quenched = core({ clad_damage_share: 1, clad_melt_share: 0.022, clad_temp_c: 300, core_uncovered_frac: 0 }), plain = core({ fuel_damaged: false, clad_temp_c: 300 });
  ck('core: the drawing remembers nothing (a rewind undoes it), and cooling the core puts out the glow but mends nothing', JSON.stringify(again) === JSON.stringify(d2) && !quenched.glow && Math.abs(quenched.lost - m1.lost) < 0.01 && plain.straight && !plain.rods.length, JSON.stringify([again.lost, quenched.lost]));
  /* the annulus beside the barrel: full to the barrel's flange, and it empties from there as its own water goes, down to the bottom of the head */
  var ann = [[0, 0, 0, 0], [0, 0.4, 0, 0], [0, 0.4, 0.4, 0.4], [0.5, 1, 1, 1], [1, 1, 1, 1]].map(function (v) { V.update({ coreInv: v[2] === 1 ? 0 : 100, lpVoid: v[0], dcVoid: v[1], coreVoid: v[2], headVoid: v[3] }); return +one('rv-downcomer-clip').attrs.y; });
  ck('the new vessel: the annulus is full to the flange at power, and drains from there to the bottom', ann[0] === 168 && ann[1] > 200 && ann[1] < 280 && ann[2] >= ann[1] && ann[3] > 472 && ann[3] < 590 && ann[4] === 590, ann.join());
  /* the head's water is cut at its own line, and what stands over it is the pipes' steam */
  var dw = one('rv-dome-water').parentNode, dc = one('rv-dome-clip').parentNode, seesW = function (o) { V.update(Object.assign({}, AT, o)); return ['rv-upper-plate-holes', 'rv-core-plate-holes', 'rv-forging-holes'].map(function (r) { return on(one(r)) ? 1 : 0; }).join(''); };
  ck('the new vessel: the head\'s water is cut at the head\'s water line, and the steam over it has the pipes\' colour', !!dc.attrs.id && dw.attrs.clipPath === 'url(#' + dc.attrs.id + ')' && one('rv-dome-steam').attrs.fill === S.STEAM, dw.attrs.clipPath + ' ' + dc.attrs.id + ' ' + one('rv-dome-steam').attrs.fill);
  /* the holes in the three plates hold water only where water stands: full; drained below the forging; froth over the core plate, the water itself under it */
  var hol = [{}, { coreInv: 0, hotVoid: 1, lpVoid: 0.5, dcVoid: 1, coreVoid: 1, headVoid: 1 }, { coreInv: 50, hotVoid: 1, lpVoid: 0.1, dcVoid: 1, coreVoid: 1, headVoid: 1 }].map(function (o) { var q = seesW(o); return q + (on(one('rv-froth-clip').parentNode) && V.find(function (e) { return e.attrs['data-rv-froth']; }).some(on) ? ' froth' : '') + ' ' + one('rv-downcomer-clip').attrs.y; });
  ck('the new vessel: the holes of the upper core plate, the core plate and the forging show water only where water stands', /^111 168$/.test(hol[0]) && /^000 5\d\d/.test(hol[1]) && /^001 froth 4\d\d/.test(hol[2]), hol.join(' | '));
  V.update(Object.assign({}, AT, { coreInv: 85, hotVoid: 0.3 })); var pl = one('rv-surface');
  ck('the new vessel: a partly drained plenum shows its water line', on(pl) && +pl.attrs.y1 > 185 && +pl.attrs.y1 < 215, pl.attrs.display + ' ' + pl.attrs.y1);
  V.update(AT);
  /* every rod, fully out: the absorber hangs between the two walls of its own guide tube, from the top of the tube down, and the shaft runs on from it into the drive */
  V.update({ regFrac: 1, shutFrac: 1 });
  var tubes = one('rv-guide-tubes').children.map(box).sort(function (p, q) { return p[0] - q[0]; }), abs = V.role('rv-absorber'), outY = V.role('rv-rod').map(ty);
  var inTube = abs.map(function (e, i) { var q = box(e), y0 = q[1] + outY[i], y1 = q[3] + outY[i], c = (q[0] + q[2]) / 2, L = tubes.filter(function (w) { return w[2] < c; }).pop(), Rr = tubes.filter(function (w) { return w[0] > c; })[0];
    return !!L && !!Rr && L[2] <= q[0] && Rr[0] >= q[2] && Rr[2] - L[0] < 24 && y0 > L[1] - 5 && y1 < 280 && L[3] >= 264; });
  ck('the new vessel: every withdrawn rod hangs inside its own guide tube', tubes.length === 8 && abs.length === 4 && inTube.every(Boolean), JSON.stringify([tubes.length, inTube]));
  /* the lit top in the drive housing falls as the rod goes in, never leaves the housing's dark window, and the shaft's foot stays behind the absorber */
  var win = V.role('rv-rod-window').map(box), sh = V.role('rv-shaft'), dr = V.role('rv-drive-rod').map(box), rides = [1, 0.75, 0.5, 0.25, 0].map(function (w) { V.update({ regFrac: 1, shutFrac: w }); var i = 2, y = ty(sh[i]), r = ty(V.role('rv-rod')[i]); return [dr[i][1] + y, dr[i][3] + y >= 276 + r - 0.01 && dr[i][3] + y <= 454 + r, dr[i][1] + y > win[i][1] && dr[i][1] + y < 40]; });
  ck('the new vessel: the shaft\'s lit top falls in the drive housing as the rods go in, and the shaft never parts from its rod', sh.length === 4 && rides.every(function (q, i) { return q[1] && q[2] && (!i || q[0] > rides[i - 1][0] + 8); }), JSON.stringify(rides));
  V.destroy();
}
/* ---- THE STEAM GENERATOR'S CONNECTIONS AND THE WATER THROUGH ITS BOTTOM (owner, 2026-12-23: "The pipe connections to the SG and the bottom
 * water area of the SG (with flow) need work.") ---- driven on real pipes at the board's scale: each stream is one path from flange to flange,
 * its streaks move as far as the pipes' do, the same way, and stand when they stand */
function streams(ck) {
  document.querySelectorAll = function () { return []; };
  var S = window.StdPipe, K = S.createKit(h), s = 0.6, HOT = [107, 499], COLD = [251.3, 553.3], q2 = function (p) { return [p[0] * s, p[1] * s]; };
  function pipe(pts) { var g = K.pipe({ points: pts, d: 12, fluid: { phase: 'water', temp: 290 } }); g.pts = pts; g.fl = g.childNodes[2]; return g; }
  var hp = pipe([[HOT[0] * s - 150, HOT[1] * s], q2(HOT)]), cp = pipe([q2(COLD), [COLD[0] * s, COLD[1] * s + 90], [COLD[0] * s - 60, COLD[1] * s + 90]]);
  function end(g, atEnd) { var f = g.fl.attrs, L = 0, i; for (i = 1; i < g.pts.length; i++) L += Math.hypot(g.pts[i][0] - g.pts[i - 1][0], g.pts[i][1] - g.pts[i - 1][1]);
    return { t: +f['data-dash-t'], w: +f['data-dash-w'], side: +f['data-dash-side'], drawn: +f['data-dash-dir'], len: L, atEnd: atEnd, offset: +f.strokeDashoffset }; }
  var G = build('Steam Generator', { real: true, scaled: true }), A = function (n, a) { return n.attrs[a] == null ? null : n.attrs[a]; };
  G.joinPipe('hot-in', end(hp, true)); G.joinPipe('cold-out', end(cp, cp.fl.attrs.points.split(' ')[0] !== cp.pts[0].join(',')));   // the pipe says itself which end it is drawn from: a riser that turns left is drawn from its far end
  [hp, cp, G.el].forEach(function (g) { below(g, function (n) { n.isConnected = true; }); });   // on the board: the clock lets go of what is not
  function set(o) {   // the loop: v steam, moving, rev, speed
    o = Object.assign({ v: 0, strat: 0, moving: true, rev: false, speed: 1 }, o);
    G.update({ thot: 320, tcold: 290, hotVoid: o.v, coldVoid: o.v, strat: o.strat, showFlow: true });
    [[hp, 'hot-in', 320], [cp, 'cold-out', 290]].forEach(function (q) {
      var c = S.fluidAt('water', q[2], o.v), st = Object.assign({ bore: c.bore, flow: c.flow, sys: 'primary', still: 0.25, phase: 'water', temp: q[2] }, o);
      S.follow(q[0].fl, st); G.paintLeg(q[1], st); });
    S.flowRate('primary', o.moving ? o.speed : 0); S._writeDashes();   // as pwr_board.js tells it
  }
  var sg = below(G.el, function (n) { return n.attrs['data-role'] === 'sg-streams'; })[0], P = function () { return sg.children.filter(function (n) { return n.style.display !== 'none'; }); };
  function num(t) { return String(t).split(/[ ,]+/).map(Number); }
  function mod(x, m) { x = ((x % m) + m) % m; return x > m / 2 ? x - m : x; }
  function go(ms) { S._advanceClock(ms); S._writeDashes(); }
  function settle(o) { set(o); go(4000); }   // the flow rate glides to a new value: let it arrive
  var pipeD = function (g) { return (marks(g.fl)[0] || { attrs: {} }).attrs.d || ''; }, sgD = function () { return sg.style.display === 'none' || sg.style.visibility === 'hidden' ? '' : sg.children[0].attrs.d; };
  // the two ends' marks: how far in from the flange each stands on the generator's side, against the pipe's on the same line (canvas px, repeats of 50)
  function meet() {
    var w = 0, n = [0, 0], i;
    for (i = 0; i < 25; i++) {
      go(S.DASH_CYCLE_S * 80); var G1 = comets(sgD()), P1 = [comets(pipeD(hp)), comets(pipeD(cp))];
      G1.forEach(function (m) {
        if (m.tip[2] > 0.1 || m.wide * s < 2.4) return; var x = m.tip[0], y = m.tip[1];
        if (x > HOT[0] && x < 122 && Math.abs(y - HOT[1]) < 10) { var a = P1[0].filter(function (q) { return q.tip[2] < 0.1 && Math.abs(q.tip[1] - y * s) < 0.6; }).map(function (q) { return Math.abs(mod((x - HOT[0]) * s - (q.tip[0] - HOT[0] * s), 50)); }); w = Math.max(w, a.length ? Math.min.apply(null, a) : 99); n[0]++; }
        if (y > 536 && y < COLD[1] && Math.abs(x - COLD[0]) < 10) { var b = P1[1].filter(function (q) { return q.tip[2] < 0.1 && Math.abs(q.tip[0] - x * s) < 0.6 && q.tip[1] < COLD[1] * s + 75; }).map(function (q) { return Math.abs(mod((y - COLD[1]) * s - (q.tip[1] - COLD[1] * s), 50)); }); if (b.length) { w = Math.max(w, Math.min.apply(null, b)); n[1]++; } }
      });
    }
    return { w: w, n: n };
  }
  // a small step: how far the pipe's marks and those on the straight of every tube move (px, along the way of the forward flow)
  function step(ms) {
    var tubes = function () { return comets(sgD()).filter(function (m) { return m.tip[2] < 0.1 && m.tip[1] > bendAt + 8 && m.tip[1] < 432; }).map(function (m) { return m.tip; }); }, pipeX = function () { return comets(pipeD(hp)).filter(function (m) { return m.whole; }).map(function (m) { return m.tip; }); };
    var a = tubes(), pa = pipeX()[0], out = {}; go(ms); var b = tubes(), near = function (L, q, k) { var o = 1 - k; return L.filter(function (z) { return Math.abs(z[o] - q[o]) < 0.6; }).map(function (z) { return z[k] - q[k]; }).sort(function (x, y) { return Math.abs(x) - Math.abs(y); })[0]; };
    a.forEach(function (q) { var d = near(b, q, 1), c = Math.round(q[0] - 210); if (d != null) out[c] = (c < 0 ? -d : d) * s; });
    return { pipe: pa ? near(comets(pipeD(hp)).map(function (m) { return m.tip; }), pa, 0) : 0, sg: out };
  }
  var bendAt = +/ L148,([\d.]+) A62/.exec(below(G.el, function (n) { return n.tag === 'path' && / L148,[\d.]+ A62/.test(n.attrs.d || ''); })[0].attrs.d)[1];   // where the bends start
  settle({});
  // every tube carries marks up its hot side, over the bend and down its cold side, and over a full repeat none of its way stays bare
  function inTube(m) { return m.whole && m.wide * s > 2.4 && m.box[3] < 436; }   // clear of the flanges and of where two paths part
  var cols = {}, bend = {}, lens = [], pl = []; for (var z = 0; z < 50; z++) { go(S.DASH_CYCLE_S * 40); comets(sgD()).forEach(function (m) { if (inTube(m)) lens.push(m.len * s); if (m.tip[1] > bendAt + 8 && m.tip[1] < 432) cols[Math.round(m.tip[0] - 210)] = 1; [17, 32, 47, 62].forEach(function (g) { if (inside(m.all, 210, bendAt - g)) bend[g] = (bend[g] || 0) + 1; }); }); comets(pipeD(hp)).forEach(function (m) { if (m.whole) pl.push(m.len); }); }
  var tubeCols = Object.keys(cols).map(Number).sort(function (a, b) { return a - b; });
  ck('generator: marks run up the hot side of every tube, over its bend and down its cold side', tubeCols.join() === '-62,-47,-32,-17,17,32,47,62' && [17, 32, 47, 62].every(function (g) { return bend[g] >= 20; }), tubeCols.join() + ' bends ' + JSON.stringify(bend));
  var m1 = meet(); ck('generator: the marks meet the pipes\' own at both flanges, all through a repeat (within 1 px)', m1.w < 1 && m1.n[0] > 6 && m1.n[1] > 6, m1.w.toFixed(2) + ' ' + m1.n);
  var hi = Math.max.apply(null, lens), lo = Math.min.apply(null, lens), P9 = Math.max.apply(null, pl);
  // over a repeat: every one of the eight tube legs, its farthest from the pipe's own step
  function steps(k) { var o = { pipe: 0, sg: {} }, n = k || 14; for (var i = 0; i < n; i++) { var r = step(200); o.pipe += r.pipe / n; Object.keys(r.sg).forEach(function (c) { if (o.sg[c] == null || Math.abs(r.sg[c] - r.pipe) > Math.abs(o.sg[c] - r.pipe)) o.sg[c] = r.sg[c]; }); } return o; }
  var like = function (r) { var k = Object.keys(r.sg); return k.length === 8 && k.every(function (c) { return r.sg[c] * r.pipe > 0 && Math.abs(r.sg[c] / r.pipe - 1) < 0.15; }); }, say = function (r) { return r.pipe.toFixed(2) + ': ' + Object.keys(r.sg).map(function (c) { return r.sg[c].toFixed(2); }); };
  var f1 = steps(); settle({ speed: 0.3 }); var slow = steps(48) /* a repeat takes 3.3 times as long: 14 pictures left two tubes without a whole mark, by the moment the clock stood at */, l3 = comets(sgD()).filter(inTube).map(function (m) { return m.len * s; }), p3 = comets(pipeD(hp)).filter(function (m) { return m.whole; }).map(function (m) { return m.len; });
  ck('generator: the marks run with the pipes\': same way, same speed (within 15 %), and slower when the loop is', like(f1) && like(slow) && f1.pipe > 4 && Math.abs(slow.pipe / f1.pipe - 0.3) < 0.03, say(f1) + ' slow ' + say(slow));
  ck('generator: a mark\'s tail is as long as in the pipe (within 15 %), and shorter when the loop is slower', lens.length > 50 && hi < 1.15 * P9 && lo > 0.85 * P9 && l3.length > 4 && p3.length > 0 && l3.every(function (v) { return Math.abs(v / p3[0] - 1) < 0.15; }) && p3[0] < 0.6 * P9, [lo, hi, P9, p3[0]].map(function (v) { return (+v).toFixed(1); }).join(' '));
  settle({ rev: true }); var back = steps(), mr = meet();
  ck('generator: a loop that turns round takes the marks with it', back.pipe < -4 && like(back) && mr.w < 1 && mr.n[0] > 6, say(back) + ' ' + mr.w.toFixed(2));
  settle({}); set({ moving: false, speed: 0 }); go(300); var dying = Math.max.apply(null, comets(sgD()).map(function (m) { return m.len * s; }).concat(0)); go(4000);
  ck('generator: when the flow stops the tails draw in, and standing water has no marks', dying > 1 && dying < 0.9 * P9 && sgD() === '' && marks(hp.fl).length === 0, dying.toFixed(1) + ' of ' + P9.toFixed(1) + ' ' + sgD().length + ' ' + marks(hp.fl).length);
  // bubbles are not marks of water: as steam comes in these go, and the tubes' bubbles run with the loop too
  var gone = [0, 0.1, 0.3, 1].map(function (v) { settle({ v: v }); return sgD() ? 1 : 0; }).join(''); settle({ v: 0.3 });
  var bub = below(G.el, function (n) { return n.tag === 'path' && /^0\.01/.test(A(n, 'stroke-dasharray') || '') && n.style.display !== 'none'; })[0], o1 = +bub.attrs['stroke-dashoffset'], sl; go(100); var o2 = +bub.attrs['stroke-dashoffset'];
  settle({ v: 0.3, moving: false, speed: 0 }); var o3 = +bub.attrs['stroke-dashoffset']; go(100); sl = +bub.attrs['stroke-dashoffset'] === o3;
  ck('generator: no water marks in steam; the bubbles in the tubes move with the loop and stand when it stops', gone === '1100' && Math.abs(mod((o1 - o2) * s, 25) - 2.4) < 0.12 && sl, gone + ' ' + ((o1 - o2) * s).toFixed(2) + ' ' + sl);
  // the four connections: a neck each, the flange clear of the shell, and the bore open from the flange to the inside
  var nk = below(G.el, function (n) { return n.attrs['data-role'] === 'neck'; }).length, port = function (id) { var c = G.port(id).attrs; return [+c.cx, +c.cy]; };
  var out = [port('hot-in')[0] < 130 - 15, port('cold-out')[1] > 533 + 15, port('steam-out')[1] < 30 - 8, port('fw-in')[0] > 310 + 10].map(Number).join('');
  ck('generator: all four connections have the same neck, and stand clear of the shell', nk === 4 && out === '1111', nk + ' ' + out);
}
/* ---- THE FIVE VALVES OF THE NEW BOARD'S STEAM LINE (owner, 2026-12-28, comp_steam_valves.js); the shapes above are the classic board's ---- */
function steamValves(ck) {
  var J = JSON.stringify, role = function (c, r) { return c.find(function (n) { return n.attrs['data-role'] === r; }); }, up = function (n) { return -parseFloat((n.attrs.transform || 'translate(0 0)').split(' ')[1]); }, S = function (f, o) { return Object.assign({ openFrac: f, flow: true, flowing: true, contents: 'steam', temp: 272, speed: 1, sys: 'steam' }, o || {}); };
  var ends = function (n, cfg) { var c = build(n, cfg); return ['a', 'b'].map(function (i) { var q = c.port(i).attrs; return [q.cx, q.cy, q['data-dir'], q['data-out']].join(); }).join(' '); };
  var e56 = ends('Steam Governor', { width: 56 }), e48 = ends('Steam Dump', { width: 48, orientation: 'vertical' }), eIso = ends('Steam Isolation', { width: 56 });
  ck('steam valves: each meets its pipes at the two edges of its tile, level or upright', e56 === '-28,0,left,0 28,0,right,1' && eIso === e56 && e48 === '0,-24,up,0 0,24,down,1', [e56, e48, eIso].join(' | '));
  // the governor: plug and piston on one stem, over the whole chest
  var g = build('Steam Governor', { width: 56 }), G = [0, 0.25, 0.5, 0.8, 1].map(function (f) { g.update(S(f)); return [up(role(g, 'sv-plug')[0]), +role(g, 'sv-fill')[0].attrs.height]; });
  ck('governor: shut the plug is on its seat; it rises in step with the opening, 80 % and 100 % stand 2 px apart or more, and the oil column is as high as the plug has risen',
    G[0][0] === 0 && Math.abs(G[1][0] - G[4][0] / 4) < 0.02 && Math.abs(G[2][0] - G[4][0] / 2) < 0.02 && G[4][0] - G[3][0] >= 2 && G[4][0] >= 10 /* 14 until 2026-12-28: a shorter cylinder leaves room for the reading over it */ && G.every(function (q) { return Math.abs(q[0] - q[1]) < 0.02; }), J(G));
  // the dump: rows of holes from below
  var d = build('Steam Dump', { width: 48 }), holes = d.find(function (n) { return n.tag === 'circle' && n.parentNode && n.parentNode.tag === 'clipPath'; }), plug = role(d, 'sv-plug')[0], rows = function (f) { d.update(S(f)); var foot = +plug.attrs.y + +plug.attrs.height - up(plug); return holes.filter(function (q) { return +q.attrs.cy > foot; }).length; };
  var H = [0, 0.3, 0.6, 1].map(rows), rim = [0, 0.3].map(function (f) { d.update(S(f)); return role(d, 'sv-rim')[0].attrs.fill === '#4fe3ff' ? 1 : 0; }).join('');
  ck('steam dump: shut all nine holes are covered; a third open clears the lowest row, two thirds two rows, fully open all; the drum\'s rim is blue while it is open', holes.length === 9 && H.join() === '0,3,6,9' && rim === '01', J([H, rim]));
  // the isolation valve: hinge
  var m = build('Steam Isolation', { width: 56, clickable: true, id: 'x' }), disc = role(m, 'sv-disc')[0], turn = function (f) { m.update(S(f)); return [+disc.style.transform.replace(/[^-\d.]/g, ''), +role(m, 'sv-fill')[0].attrs.height]; }, M = [turn(1), turn(0)];
  var foot = (function () { var a = M[1][0] * Math.PI / 180, R = disc.children[1].attrs, o = disc.style.transformOrigin.match(/-?[\d.]+/g).map(Number), x = R.x - o[0], y = +R.y + +R.height - o[1]; return [o[0] + x * Math.cos(a) - y * Math.sin(a), o[1] + x * Math.sin(a) + y * Math.cos(a)]; })();
  ck('isolation valve: open the disc lies level under the roof, clear of the pipe; shut it hangs from its hinge down to the far wall of the bore; the air in its cylinder holds it open',
    M[0][0] === 0 && +disc.children[1].attrs.y + +disc.children[1].attrs.height < -4.5 && M[1][0] < -40 && foot[1] >= 6.2 /* the line of the lower wall at the seat */ && foot[1] < 9 && M[0][1] > 6 && M[1][1] === 0, J([M, foot]));
  ck('isolation valve: it keeps the click target the other valves have', m.find(function (n) { return n.tag === 'circle' && (n.attrs.className || n.attrs['class']) === 'vlv-hit'; }).length === 1 && g.find(function (n) { return n.attrs.className === 'vlv-hit'; }).length === 0, '');
  // no steam through a shut valve, or through one with none behind it; the body holds the line's steam all the time
  var pass = ['Steam Governor', 'Steam Dump', 'Steam Isolation'].map(function (n) { var c = build(n, { width: 56 }); return [[1, true], [1, false], [0, true]].map(function (q) { c.update(S(q[0], { flow: q[1] })); var r = c.find(function (e) { return e.attrs['data-run']; }); return (r.length && r.every(shown) ? 1 : r.some(shown) ? 'x' : 0) + c.port('b').attrs['data-active'] + (role(c, 'sv-steam')[0].attrs.fill === 'steam@272' ? 's' : '-'); }).join(' '); }).join('|');
  ck('steam valves: marks and live ports only while steam goes through; steam stands in the body either way', pass === '11s 00s 00s|11s 00s 00s|11s 00s 00s', pass);
  // the two on the pipe
  var out = function (n, cfg) { var c = build(n, cfg), P = role(c, 'adv-plume')[0]; return [0, 0.5, 1].map(function (f) { c.update(S(f)); var q = role(c, 'adv-disc')[0].attrs, sp = role(c, 'adv-spring')[0], y = sp ? sp.attrs.d.match(/,-?[\d.]+/g).map(function (v) { return +v.slice(1); }) : [0, 0], cl = role(c, 'adv-cloud').map(function (e) { return +e.attrs.ry; });
    return { up: up(role(c, 'adv-plug')[0]), seat: +(role(c, 'adv-inlet')[0].attrs.y - q.y - q.height).toFixed(1), plume: shown(P) ? Math.max.apply(null, cl) : 0, out: role(c, 'adv-outlet')[0].attrs.fill === 'steam@272', inn: role(c, 'adv-inlet')[0].attrs.fill === 'steam@272', spring: +(y[y.length - 1] - y[0]).toFixed(1), blue: sp ? sp.attrs.stroke === '#4fe3ff' : role(c, 'sv-rim')[0].attrs.fill === '#4fe3ff' }; }).concat((function () { c.update(S(1, { flowing: false })); return [{ plume: shown(P) ? 1 : 0, out: role(c, 'adv-outlet')[0].attrs.fill === 'steam@272' }]; })()); };
  [['atmospheric dump', out('Steam To Air', { width: 40, height: 36 })], ['steam safety valve', out('Steam Safety', { width: 24, height: 36 })]].forEach(function (q) { var O = q[1];
    ck(q[0] + ': shut the disc is on its seat, the outlet dark, no plume; it lifts 6 px or more, the outlet fills and the plume grows; open with no steam behind it, none of that', O[0].up === 0 && Math.abs(O[0].seat) <= 0.6 && !O[0].out && O[0].inn && !O[0].plume && !O[0].blue && O[1].up > 2.9 && O[2].up >= 6 && O[2].out && O[2].blue && O[1].plume > 0 && O[2].plume > 1.3 * O[1].plume && !O[3].plume && !O[3].out, J(O));
    if (/safety/.test(q[0])) ck('steam safety valve: the spring shortens by what the disc rises', O[0].spring > 14 && Math.abs(O[0].spring - O[2].spring - O[2].up) < 0.1, J(O)); });
  /* the relief to air on its own branch (1.13 desktop, 2026-12-28): the same workings, its outlet turned up */
  var V = (function () { var c = build('Steam To Air', { width: 44, height: 48, vent: 34 }), P = role(c, 'adv-plume')[0], D = role(c, 'adv-disc')[0].attrs; return [0, 0.5, 1].map(function (f) { c.update(S(f)); var cl = role(c, 'adv-cloud').map(function (e) { return [+e.attrs.ry, +e.attrs.cy]; }); return { up: up(role(c, 'adv-plug')[0]), foot: +D.y + +D.height, out: role(c, 'adv-outlet')[0].attrs.fill === 'steam@272', inn: role(c, 'adv-inlet')[0].attrs.fill === 'steam@272', plume: shown(P) ? Math.max.apply(null, cl.map(function (q) { return q[0]; })) : 0, rises: cl[3][1] < cl[0][1] - 4 }; }); })();
  ck('relief to air on its own branch: shut its disc covers the seat at y -1 and nothing leaves; it lifts 6 px, the outlet fills, and the steam blows upward and grows with the opening', V[0].up === 0 && Math.abs(V[0].foot + 1) < 0.05 && !V[0].out && V[0].inn && !V[0].plume && V[2].up >= 6 && V[2].out && V[1].plume > 0 && V[2].plume > 1.3 * V[1].plume && V[2].rises, J(V));
  /* the plate under the steam generator's readings: lighter on the new board alone (critic, 2026-12-28: the classic board had changed with it) */
  var was0 = RD.BoardChoice, plate = [true, false].map(function (cl) { RD.BoardChoice = { classic: cl }; var e = role(build('Steam Generator', { real: true, readingPlate: true }), 'sg-plate')[0]; return e ? +e.attrs.fillOpacity || +e.attrs['fill-opacity'] : null; }); RD.BoardChoice = was0;
  ck('steam generator: the plate under its readings is 0.76 on the classic board, 0.7 on the new one', plate.join() === '0.76,0.7', plate.join());
  // a valve at rest is not drawn again: twenty noisy readings, not one write
  var idle = [['Steam Governor', 0.952], ['Steam Dump', 0.4], ['Steam To Air', 0.5], ['Steam Safety', 0], ['Steam Isolation', 1]].map(function (q) { var c = build(q[0], { width: 56 }), n = 0; c.update(S(q[1])); c.all.forEach(function (e) { var was = e.setAttribute; e.setAttribute = function (k, v) { n++; was(k, v); }; }); for (var i = 0; i < 20; i++) c.update(S(Math.max(0, Math.min(1, q[1] + (i % 2 ? 0.004 : -0.004) * (q[1] % 1 ? 1 : 0))), { temp: 272 + (i % 3) * 0.1 })); return n; });
  ck('steam valves: at rest, with a reading that wanders by 0.4 %, nothing is written to the page', idle.join() === '0,0,0,0,0', idle.join());
  // which board
  var was = RD.BoardChoice, lay = RD.BoardLayout, seen = [[true], [false], [false, false]].map(function (way) { var cl = way[0], C = {}, hit = []; RD.BoardLayout = { roundSteam: way[1] }; ['Valve', 'Valve Horizontal', 'Atmospheric Dump'].forEach(function (k) { C[k] = { build: function () { hit.push(k); } }; }); RD.SteamValves.stand(C); RD.BoardChoice = { classic: cl };
    var env = { h: h, uid: function (p) { return p; }, StdPipe: Object.assign({}, window.StdPipe, { createKit: function () { return { SIZES: {}, phaseTempColor: function () { return { bore: 'b', flow: 'f' }; }, flowLine: function () { return h('polyline'); }, pipe: function () { return h('g', null, h('g'), h('g')); } }; }, follow: function () {}, dress: function () {} }) };
    var made = [['Valve', 'imrr45syy4v'], ['Valve', 'imrprmm4u5q'], ['Valve Horizontal', 'imrpp99kx2y'], ['Atmospheric Dump', 'imsgu6qi776'], ['Valve Horizontal', 'other']].map(function (q) { var c = C[q[0]].build({ id: q[1], width: 56 }, env); return c && c.el ? c.el.attrs['data-valve'] : 'old'; }).join(); return made; }); RD.BoardChoice = was; RD.BoardLayout = lay;
  ck('steam valves: the new board draws its four by these, the main steam valve round, and every other valve as before; the classic board draws all of them as before', seen[0] === 'old,old,old,old,old' && seen[1] === 'governor,dump,round,air,old', seen.join(' | '));
  ck('main steam valve: one constant (ROUND_STEAM, ui/board_layout.js) draws it cut open again', seen[2] === 'governor,dump,isolation,air,old', seen[2]);
}
/* ---- THE ROUND VALVE (owner, 2026-12-28, ruling 159: "I think it would be better to go back to the old round style valve but spruce it up a bit."): one drawing at every place the player opens and shuts ---- */
function roundValve(ck) {
  var J = JSON.stringify, role = function (c, r) { return c.find(function (n) { return n.attrs['data-role'] === r; }); }, W = function (f, o) { return Object.assign({ openFrac: f, flow: true, contents: 'water', temp: 50, speed: 1, sys: 'afw' }, o || {}); };
  var UP = function (w) { return { width: w, height: w, orientation: 'vertical', clickable: true }; }, FLAT = { width: 52, height: 52, psize: 'medium', clickable: true };
  // the ports on the edges of the tile, so no pipe moved; the body one size on every tile
  var facts = function (cfg) { var c = build('Round Valve', cfg); return [c.find(function (q) { return q.attrs['data-port']; }).map(function (q) { q = q.attrs; return [q.cx, q.cy, q['data-dir']].join(); }).join(' '), Math.max.apply(null, c.find(function (n) { return n.tag === 'circle' && /url/.test(n.attrs.fill || ''); }).map(function (n) { return +n.attrs.r; }))]; }, F = [UP(40), UP(34), UP(32), FLAT].map(facts);
  ck('round valve: it meets its pipes at the two edges of its tile, and its body is 28 px across on every tile', J(F) === J([['0,-20,up 0,20,down', 14], ['0,-17,up 0,17,down', 14], ['0,-16,up 0,16,down', 14], ['-26,0,left 26,0,right', 14]]), J(F));
  // the disc: along the pipe when open, across it and up to the wall of the room when shut
  var c = build('Round Valve', UP(40)), disc = role(c, 'rv-disc')[0], turn = [1, 0.5, 0].map(function (f) { c.update(W(f)); return +disc.style.transform.match(/-?[\d.]+/)[0]; }), x = disc.children[0].attrs.d.match(/-?[\d.]+/g).map(Number), wall = Math.min.apply(null, role(c, 'rv-room')[0].children.filter(function (n) { return n.tag === 'circle'; }).map(function (n) { return +n.attrs.r; }));
  ck('round valve: open the disc lies along the pipe, half open it stands half way, shut it stands across; it reaches the wall of the room and leaves a way past on both sides', J(turn) === '[0,45,90]' && wall + x[0] < 0.7 && wall - x[2] < 0.7 && wall - Math.max.apply(null, [x[1], x[3]].map(Math.abs)) > 6, J([turn, x, wall]));
  var pivot = String(disc.style.transformOrigin), body = disc.parentNode.attrs.transform; ck('round valve: it turns about the middle of the body', pivot === '0px 0px' && body === 'rotate(90)', pivot + ' ' + body);
  // the marks pass the disc, one row on each side of it, and carry the pipe's own time
  var rows = role(c, 'sv-flow')[0].children.map(function (g) { return g.children[0].attrs.points.split(' ').map(function (q) { return q.split(',').map(Number); }); }), mid = rows.map(function (q) { return q.filter(function (v) { return Math.abs(v[0]) < 6; }).map(function (v) { return v[1]; }); });
  ck('round valve: open, what is in the pipe runs from edge to edge, one row of marks on each side of the disc', rows.length === 2 && rows.every(function (q) { return q[0][0] === -20 && q[0][1] === 0 && q[q.length - 1][0] === 20 && q[q.length - 1][1] === 0; }) && Math.max.apply(null, mid[0]) < -3 && Math.min.apply(null, mid[1]) > 3, J(mid));
  var run = function (c) { var r = c.find(function (e) { return e.attrs['data-run']; }); return (r.length && r.every(shown) ? 1 : r.some(shown) ? 'x' : 0) + '' + c.find(function (e) { return e.attrs['data-port']; }).map(function (e) { return e.attrs['data-active']; }).join(''); }, pass = [W(1), W(1, { flow: false }), W(0)].map(function (p) { c.update(p); return run(c); }).join(' ');
  ck('round valve: marks and live ports only while something passes; none through a shut one', pass === '111 000 000', pass);
  // the water in the room: shut, each half has its own pipe's colour, and the two meet on the disc; open, one runs into the other
  var room = function () { return c.find(function (n) { return n.tag === 'stop' && /^rv-/.test(n.attrs['data-role'] || ''); }).map(function (n) { return (n.attrs['stop-color'] || n.attrs.stopColor) + '@' + n.attrs.offset; }).join(' '); };
  c.update(W(0)); c.paintLeg('a', { bore: 'cold', flow: 'x', phase: 'water', temp: 50 }); c.paintLeg('b', { bore: 'hot', flow: 'x', phase: 'water', temp: 290 }); var shut = room(); c.update(W(1)); var open = room();
  ck('round valve: shut, each side keeps the colour of its own pipe up to the disc; open, one runs into the other', shut === 'cold@0.5 cold@0.5 hot@0.5 hot@0.5' && open === 'cold@0.5 cold@0.2 hot@0.8 hot@0.5' && c.el.childNodes[1].childNodes[1].attrs.stroke === 'cold' && c.el.childNodes[2].childNodes[1].attrs.stroke === 'hot', shut + ' | ' + open);
  // the hand: a click asks for the other state; a valve the plant holds takes none
  var asked = [], real = RD.BoardComps['Round Valve'].build; RD.BoardComps['Round Valve'].build = function (cfg, env) { env.onControl = function (a, b) { asked.push(a + b); }; return real(cfg, env); }; var k = build('Round Valve', UP(34)); RD.BoardComps['Round Valve'].build = real;
  var hit = k.find(function (n) { return /vlv-hit/.test(n.attrs.className || ''); }), press = function () { (hit[0].attrs.onClick || hit[0].onclick || hit[0].on)(); }, lit = k.find(function (n) { return /vlv-hoverring/.test(n.attrs.className || ''); });
  k.update(W(1)); press(); k.update(W(0)); press(); k.update(W(1, { disabled: true })); press();
  ck('round valve: it can be pressed all over its tile and lights under the pointer; a press asks for the other state, and one the plant holds takes none', hit.length === 1 && +hit[0].attrs.r >= 17 && lit.length === 1 && k.all.indexOf(lit[0]) > k.all.indexOf(hit[0]) && asked.join() === 'toggle0,toggle1' && hit[0].style.pointerEvents === 'none', J(asked));
  c.update(W(1)); var n = 0; c.all.forEach(function (e) { var was = e.setAttribute; e.setAttribute = function (a, b) { n++; was(a, b); }; }); for (var i = 0; i < 20; i++) c.update(W(1, { temp: 50 + (i % 3) * 0.1 }));
  ck('round valve: at rest, with a temperature that wanders by 0.2, nothing is written to the page', n === 0, n);
  // every place, and which way it lies there: by the kind of the part it stands in for
  var IDS = [['Valve Vertical', 'imrppb3kuav'], ['Valve Vertical', 'imrppxt2aqd'], ['Valve Vertical', 'imrpp2g2m8k'], ['Valve Vertical', 'pvRhrValve'], ['Valve Vertical', 'pvLetdown'], ['Valve Horizontal', 'imrpp99kx2y']], was = RD.BoardChoice, seen = [true, false].map(function (cl) {
    var C = { 'Valve Vertical': { build: function () { return 'old'; } }, 'Valve Horizontal': { build: function () { return 'old'; } } }; RD.SteamValves.stand(C); RD.BoardChoice = { classic: cl };
    return IDS.map(function (q) { var o = RD.BoardComps['Round Valve']; RD.BoardComps.__t = { build: function (cfg, env) { var r = C[q[0]].build({ id: q[1], width: 40 }, env); return r === 'old' ? { el: h('g', { 'data-valve': 'old' }) } : r; } }; var b = build('__t', {}); delete RD.BoardComps.__t; return b.el.attrs['data-valve'] + (b.port('a') ? b.port('a').attrs['data-dir'] : ''); }).join(); }); RD.BoardChoice = was;
  ck('round valve: the new board draws it at all six places, upright in a riser and level in the steam line; the classic board at none', seen[0] === 'old,old,old,old,old,old' && seen[1] === 'roundup,roundup,roundup,roundup,roundup,roundleft', seen.join(' | '));
}
/* ---- THE PRESSURIZER'S VALVES ON THE NEW BOARD, CUT OPEN (owner, 2026-12-28, comp_steam_valves.js): the relief valve and the safety valve ---- */
function olderValves(ck) {
  var J = JSON.stringify, role = function (c, r) { return c.find(function (n) { return n.attrs['data-role'] === r; }); }, mv = function (c) { return (role(c, 'sv-plug')[0].style.transform || '').match(/-?[\d.]+/g).map(Number); }, blue = function (c) { return role(c, 'sv-rim')[0].attrs.fill === '#4fe3ff' ? 1 : 0; };
  var R = function (o, f, x) { return Object.assign({ open: o, flowing: f, contents: 'steam', temp: 345, outContents: 'steam', outTemp: 110 }, x || {}); };
  var LIE = { width: 30, height: 65 }, STAND = { width: 18, height: 40, control: false };
  // the ports, in px of the tile: where the drawing of 1.12 has them (comp_porv.js, 85,154 and 52,124 of its box, turned and mirrored as the board turns them), so no pipe moved
  var at = function (n, cfg) { var c = build(n, cfg), g = c.el.childNodes[0].attrs.transform.match(/-?[\d.]+/g).map(Number); return c.find(function (q) { return q.attrs['data-port']; }).map(function (q) { q = q.attrs; return [(g[0] + q.cx * g[2]).toFixed(1), (g[1] + q.cy * g[2]).toFixed(1), q['data-dir']].join(); }).join(' '); };
  var P = [at('Pressurizer Relief', LIE), at('Pressurizer Safety', STAND)];
  ck('older valves: every port stands where the old drawing had it', P[0] === '-16.2,35.1,left -3.4,49.2,down' && P[1] === '10.5,38.8,down 19.0,31.1,right', P.join(' | '));
  // the two that relieve: disc off its seat, the spring shorter by as much, blue
  [['Pressurizer Relief', LIE, 0, 4, 0], ['Pressurizer Safety', STAND, 1, 2.5, 1]].forEach(function (q) { var c = build(q[0], q[1]), O = [false, true].map(function (o) { c.update(R(o, o)); var sp = role(c, 'adv-spring')[0].attrs, y = sp.d.match(/-?[\d.]+,-?[\d.]+/g).map(function (v) { return +v.split(',')[q[4]]; }); return { up: Math.abs(mv(c)[q[2]]), spring: Math.abs(y[y.length - 1] - y[0]), blue: q[2] ? sp.stroke === '#4fe3ff' ? 1 : 0 : blue(c) }; });
    ck(q[0].toLowerCase() + ': shut the disc is on its seat; open it stands off it, the spring is shorter by as much, and it shows blue', O[0].up === 0 && !O[0].blue && O[1].up >= q[3] && O[1].blue === 1 && Math.abs(O[0].spring - O[1].spring - O[1].up) < 0.02, J(O)); });
  // marks and live ports: only while something passes. The relief valve stuck open behind a shut block valve: disc up, nothing runs
  var run = function (c) { var r = c.find(function (e) { return e.attrs['data-run']; }); return (r.length && r.every(shown) ? 1 : r.some(shown) ? 'x' : 0) + '' + c.find(function (e) { return e.attrs['data-port']; }).map(function (e) { return e.attrs['data-active']; }).join(''); };
  var pass = [['Pressurizer Relief', LIE], ['Pressurizer Safety', STAND]].map(function (q) { var c = build(q[0], q[1]); return [R(true, true), R(true, false), R(false, false), R(false, true)].map(function (p) { c.update(p); return run(c); }).join(' '); }).join('|');
  ck('older valves: marks and live ports only while something passes', pass === '111 000 000 000|111 000 000 000', pass);
  // each side of the seat has the colour of its own pipe
  var side = function (c) { return ['sv-room-a', 'sv-room-b'].map(function (r) { return role(c, r)[0].attrs.fill; }).join(); }, k = build('Pressurizer Relief', LIE), v = build('Pressurizer Relief', LIE); k.update(R(false, false)); k.paintLeg('in', { bore: 'cold', flow: 'x', phase: 'steam', temp: 110 }); k.paintLeg('out', { bore: 'hot', flow: 'x', phase: 'steam', temp: 345 }); v.update(R(false, false, { contents: 'water', temp: 320 }));
  ck('older valves: the room on each side of the seat has the colour of its own pipe', side(k) === 'cold,hot' && side(v) === 'water@320,steam@110', side(k) + ' ' + side(v));
  // the valve with no key takes no click, the relief valve does; a fixed one lets go of the hand
  var hit = function (c) { return c.find(function (n) { return /vlv-hit/.test(n.attrs.className || ''); }); }, fx = build('Pressurizer Relief', LIE); fx.update(R(false, false, { disabled: true }));
  ck('older valves: the relief valve can be clicked, the safety valve cannot, and neither can one the plant holds', hit(build('Pressurizer Relief', LIE)).length === 1 && hit(build('Pressurizer Safety', STAND)).length === 0 && hit(fx)[0].style.pointerEvents === 'none', '');
  var idle = [['Pressurizer Relief', R(false, false)], ['Pressurizer Safety', R(false, false)]].map(function (q) { var c = build(q[0], { width: 34, height: 34 }), n = 0; c.update(q[1]); c.all.forEach(function (e) { var was = e.setAttribute; e.setAttribute = function (a, b) { n++; was(a, b); }; }); for (var i = 0; i < 20; i++) c.update(Object.assign({}, q[1], { temp: q[1].temp + (i % 3) * 0.1, outTemp: 110 + (i % 3) * 0.1 })); return n; });
  ck('older valves: at rest, with a temperature that wanders by 0.2, nothing is written to the page', idle.join() === '0,0', idle.join());
  // how far it stands open: the failure's own share of travel while it is stuck, all of it when it is told to open, none when it is shut
  var frac = function (t, demand, sev) { return RD.PwrBoardDriver.compProps({ id: 'porv' }, { metadata: { running: true }, instruments: { porv_indicator: 'closed', primary_pressure: 15.4, porv_tailpipe_temp: 50 }, true_state: Object.assign({ pressure_mpa: 15.4, porv_tailpipe_temp_c: 50, pzr_level_pct: 60 }, t), control_state: { porv_demand: demand, porv_block_open: true }, active_failures: sev == null ? [] : [{ id: 'stuck_porv_open', severity: sev }] }).openFrac; };
  var steam = RD.pwr2; RD.pwr2 = { water: { LIMITS: { P_MIN: 0 }, T_sat: function () { return 345; } } };
  var FR = [frac({ porv_open: false }, 'closed'), frac({ porv_open: true, porv_stuck: true }, 'closed', 0.3), frac({ porv_open: true, porv_stuck: true }, 'open', 0.3), frac({ porv_open: true }, 'open')];
  RD.pwr2 = steam;
  ck('relief valve: stuck part open it stands at that share of its travel; told to open, it stands open', FR.join() === '0,0.3,1,1', FR.join());
  // which board
  var was = RD.BoardChoice, IDS = [['PORV', 'porv'], ['PORV', 'bdSafetyValve']], seen = [true, false].map(function (cl) { var C = { PORV: { build: function () { return 'old'; } } }, all = RD.BoardComps, got = []; RD.SteamValves.stand(C); RD.BoardChoice = { classic: cl };
    ['Pressurizer Relief', 'Pressurizer Safety'].forEach(function (n) { got.push([n, all[n]]); all[n] = { build: function () { return n; } }; }); var r = IDS.map(function (q) { return C[q[0]].build({ id: q[1] }, {}); }).join(); got.forEach(function (g) { all[g[0]] = g[1]; }); return r; }); RD.BoardChoice = was;
  ck('older valves: the new board draws both cut open, the classic board none', seen[0] === 'old,old' && seen[1] === 'Pressurizer Relief,Pressurizer Safety', seen.join(' | '));
}
/* THE FEED WATER AT THE RING AND THE PRESSURIZER SPRAY (owner, 2026-12-28), new board only. Both are read as a player sees them: what is shown, how much, how far down, in what colour. */
function waterIn(ck) {
  var was = RD.BoardChoice, S = window.StdPipe, beat0 = S.beat, ms = 0, fs2 = []; document.querySelectorAll = function () { return []; };
  function make(name, cl) { RD.BoardChoice = { classic: !!cl }; fs2 = []; S.beat = function (f) { fs2.push(f); return function () {}; }; var c = build(name, { real: true, scaled: true }); S.beat = beat0; RD.BoardChoice = was; c.beats = fs2; c.el.isConnected = true;
    c.run = function (sec) { for (var n = Math.round(sec / 0.04); n > 0; n--) { ms += 40; S._advanceClock(40); c.beats.forEach(function (f) { f(ms); }); } return c; };
    c.role = function (r) { return c.find(function (n) { return n.attrs['data-role'] === r; })[0]; }; return c; }
  var kids = function (g, t) { return below(g, function (n) { return n.tag === t; }); }, ys = function (d) { return (d.match(/-?[\d.]+[ ,]-?[\d.]+/g) || []).map(function (q) { return q.split(/[ ,]/).map(Number); }); };
  var most = function (P) { return P.reduce(function (a, q) { return Math.max(a, q[1]); }, 0); };
  // ---- feed
  var fullY = function (w) { return 435 - w / 100 * 387; }, W = function (y) { return (435 - y) / 387 * 100; };
  function leg(on, sp, o) { var f = S.fluidAt('water', 224, 0); if (on) S.flowRate('sgfeed', sp || 1); else S.flowRate('sgfeed', 0); return Object.assign({ bore: f.bore, flow: f.flow, moving: !!on, speed: sp || 1, rev: false, sys: 'sgfeed', phase: 'water', temp: 224, v: 0, strat: 0 }, o); }
  var G = make('Steam Generator');
  function feed(y, frac, on, o) { G.update({ level: W(y), feedC: 224, temp: 270, feedFlow: frac }); G.paintLeg('fw-in', leg(on !== false, 1, o)); G.run(3); return G; }
  function seen() { return ['sg-feed-plume', 'sg-feed-fall', 'sg-feed-marks'].map(function (r) { return shown(G.role(r)) ? 1 : 0; }).join(''); }
  var marks = function () { return ys(kids(G.role('sg-feed-marks'), 'path')[0].attrs.d); }, strand = function () { return ys(kids(G.role('sg-feed-fall'), 'path')[0].attrs.d); };
  var a = [feed(206, 1) && seen(), feed(340, 1) && seen()];
  ck('feed: ring under water, the water spreads and nothing falls; ring dry, it falls', a.join() === '101,111', a.join());
  var ends = [290, 330, 400].map(function (y) { feed(y, 0.4); var P = strand(), e = kids(G.role('sg-feed-fall'), 'ellipse')[0]; return Math.abs(P[P.length - 1][1] - y) < 0.7 && Math.abs(+e.attrs.cy - y) < 0.7; });
  ck('feed: the fall ends, and stirs the water, where the surface stands, at three levels', ends.join() === 'true,true,true', ends.join());
  var out = []; [206, 300, 360].forEach(function (y) { feed(y, 1); for (var i = 0; i < 8; i++) { G.run(0.2); marks().concat(strand()).forEach(function (q) { var x = q[0], yy = q[1], wr = yy < 288 ? 161 : yy < 316 ? 161 - 22 * (yy - 288) / 28 : 139, sh = yy < 316 ? 122 : yy < 349 ? 122 + 10 * (yy - 316) / 33 : 132; /* a mark cuts the shroud's corner, where the wall turns down (y 316), by 0.8 as the clock stands here, 1.4 at most (critic) */ if (x < sh - 0.5 || x > wr + (yy > 313 && yy < 319 ? 1.5 : 0.5)) out.push(q.join()); }); } });
  ck('feed: all of it stays in the gap between the shell and the shroud', !out.length, out.slice(0, 4).join(' '));
  var log = []; feed(250, 1); [264, 268, 264, 268, 270, 266, 264, 270, 262, 264].forEach(function (y) { feed(y, 1); log.push(seen()[1]); });
  ck('feed: a level standing at the hooks does not flicker between the two', log.join('') === '0000111100', log.join(''));
  feed(206, 1, false); var st0 = seen(); feed(340, 1, false); var st1 = seen();
  ck('feed: no flow, nothing moves and nothing drips', st0 === '000' && st1 === '000', st0 + ' ' + st1);
  var odd = [feed(340, 1, true, { rev: true }) && seen(), feed(340, 1, true, { phase: 'steam' }) && seen(), feed(436, 1) && [seen()[0], kids(G.role('sg-feed-fall'), 'ellipse').some(shown)].join()];
  ck('feed: a line running backwards or full of steam feeds nothing; an empty vessel has no surface to stir', odd.join('|') === '000|000|0,false', odd.join('|'));
  var amount = [0.03, 0.25, 0.6, 1].map(function (f) { feed(206, f); return most(ys(kids(G.role('sg-feed-plume'), 'path')[0].attrs.d)); }), wide = [0.03, 0.25, 0.6, 1].map(function (f) { feed(340, f); return +kids(G.role('sg-feed-fall'), 'path')[0].attrs['stroke-width']; });
  ck('feed: more flow reaches further down and falls in a thicker stream', [amount, wide].every(function (q) { return q[0] < q[1] && q[1] < q[2] && q[2] < q[3]; }), amount.join() + ' | ' + wide.join());
  feed(340, 1); var F0 = S.fluidAt('water', 224, 0).bore; G.paintLeg('fw-in', leg(true, 1, { bore: '#123456' })); var cols = [G.role('sg-feed-ring').attrs.fill, kids(G.role('sg-feed-fall'), 'path')[0].attrs.stroke];
  ck('feed: ring and falling water have the colour of the pipe on them', cols.join() === '#123456,#123456' && F0 !== '#123456', cols.join());
  // ---- spray
  var P = make('Pressurizer');
  function pipe(t, T) { var f = S.fluidAt('water', t, 0); P.paintLeg('spray-in', { bore: f.bore, flow: f.flow, moving: true, speed: 1, rev: false, sys: 'spray', phase: 'water', temp: t, v: 0, strat: 0 }); P.update(Object.assign({ level: 60, temp: 345, spray: true, sprayFlow: 60 }, T)); return P; }
  pipe(288, {});
  function spray(o) { P.update(Object.assign({ level: 60, temp: 345, spray: true, sprayFlow: 60 }, o)); P.run(4); var g = P.role('pzr-spray'), d = kids(g, 'path')[0].attrs.d, q = ys(d), n = d.split('Z').length - 1, x = q.map(function (e) { return e[0]; }); return { on: shown(g) && n > 0, n: n, wide: Math.max.apply(null, x) - Math.min.apply(null, x), low: most(q), d: d }; }
  var dead = spray({ sprayFlow: 0, spray: true }), live = spray({ sprayFlow: 40, spray: false });
  ck('spray: drawn from the water that arrives, not from the valve', !dead.on && live.on, dead.on + ' ' + live.on);
  var by = spray({ sprayFlow: 0.12 }), dith = []; [0.7, 1.1, 0.7, 1.1, 0.4, 0.7].forEach(function (f) { dith.push(+spray({ sprayFlow: f }).on); });
  ck('spray: the constant bypass is not drawn, and a flow on the threshold does not flicker', !by.on && dith.join('') === '011100', by.on + ' ' + dith.join(''));
  var amt = [5, 25, 60, 100].map(function (f) { return spray({ sprayFlow: f }); }), up = function (k) { return amt.every(function (q, i) { return !i || q[k] > amt[i - 1][k] * 1.1; }); };
  ck('spray: more flow, more drops and a wider cone, 5 to 100 %', up('n') && up('wide'), amt.map(function (q) { return q.n + '/' + q.wide.toFixed(0); }).join(' '));
  var LV = [25, 60, 85].map(function (l) { var q = spray({ level: l, sprayFlow: 100 }), low = 0; for (var i = 0; i < 12; i++) { P.run(0.08); low = Math.max(low, most(ys(kids(P.role('pzr-spray'), 'path')[0].attrs.d))); } return [low, 479 - (l - 10.35) / 82.14 * 328]; });
  ck('spray: the drops end at the water surface, at three levels', LV.every(function (q) { return Math.abs(q[0] - q[1]) < 1.5; }), LV.map(function (q) { return q.map(function (e) { return e.toFixed(1); }).join('/'); }).join(' '));
  var em = 0; spray({ level: 0, sprayFlow: 100 }); for (var i = 0; i < 12; i++) { P.run(0.08); em = Math.max(em, most(ys(kids(P.role('pzr-spray'), 'path')[0].attrs.d))); }
  ck('spray: in an empty vessel they end on its floor', em > 520 && em < 542.5, em);
  var full = spray({ level: 98 }); ck('spray: with the nozzle under water nothing falls, the marks die away below it', full.on && full.low < 200, full.low);
  function tint() { return kids(P.role('pzr-spray'), 'stop').map(function (e) { return e.attrs['stop-color']; }); }
  pipe(288, {}); var hot = tint(); pipe(50, { temp: 224 }); var cold = tint(), B = function (t) { return S.fluidAt('water', t, 0).bore; };
  ck('spray: it leaves in its pipe\'s colour and turns to that of water at the steam\'s temperature, hot plant and cooled down', hot[0] === B(288) && hot[2] === B(345) && cold[0] === B(50) && cold[2] === B(224), hot.join() + ' | ' + cold.join());
  var s1 = spray({ sprayFlow: 60 }).d, c1 = P.beats.length; P.beats.forEach(function (f) { f(ms); }); var s2 = kids(P.role('pzr-spray'), 'path')[0].attrs.d; P.run(0.1); var s3 = kids(P.role('pzr-spray'), 'path')[0].attrs.d;
  ck('spray: it stands while the clock stands and moves when it runs', c1 >= 1 && s1 === s2 && s2 !== s3, [c1, s1 === s2, s2 !== s3].join());
  P.update({ level: 60, temp: 345, sprayFlow: 0 }); P.run(0.3); var late = shown(P.role('pzr-spray')); P.run(3); ck('spray: shut off, the drops in the air still land, then it is gone', late && !shown(P.role('pzr-spray')), late);
  // ---- the classic board, and the props
  var old = ['Steam Generator', 'Pressurizer'].map(function (n) { var c = make(n, true); return c.find(function (e) { return /^(sg-feed-(plume|fall|marks|hooks)|pzr-spray)$/.test(e.attrs['data-role'] || ''); }).length + '/' + c.filled('#5aa0e6'); });
  ck('the classic board keeps its own ring and spray', old.join() === '0/0,0/1', old.join());
  var W2 = RD.pwr2; RD.pwr2 = { water: { LIMITS: { P_MIN: 0 }, T_sat: function () { return 345; } } }; RD.BoardChoice = { classic: false };
  var snap = { metadata: { running: true }, instruments: { pzr_spray_flow: 3, fw_flow: 0.2 }, true_state: { fw_flow_normalized: 0.5, pressure_mpa: 15, tcold_c: 288 }, control_state: { spray_valve_pct: 42, spray_demand_pct: 90 }, rod_groups: [] };
  var pr = [RD.PwrBoardDriver.compProps({ id: 'pressurizer' }, snap).sprayFlow, RD.PwrBoardDriver.compProps({ id: 'steamGenerator' }, snap).feedFlow]; RD.pwr2 = W2; RD.BoardChoice = was;
  ck('the drawing is given the plant\'s delivered spray and its total feed, not what was asked for', pr.join() === '42,0.5', pr.join());
}
var suite0 = suite; suite = function (ck) {
  /* every part begins with the marks where they stood at the clean pass, whatever ran or was skipped before it (critic, 2026-12-28: checks went red by the clock alone) */
  function part(f) { window.StdPipe._resetClock(); f(ck); }
  part(suite0); [steamValves, roundValve, olderValves, machines, streams].forEach(part); suite.table = suite0.table || suite.table; part(look); if (!suite.quick) part(steamIn); part(waterIn);
};
var STEAMY = { std_pipe: 1, board_h: 1, pump: 1, steam_generator: 1, reactor_vessel: 1, pressurizer: 1 };   // the files those checks read

require(path.join(DIR, '..', '..', '..', '..', 'engines', 'pwr', 'pwr_config.js'));
var FILES = {}; ['turbine_generator', 'cooling_tower', 'pump', 'valve', 'valve_horizontal', 'valve_vertical', 'tee', 'cross', 'porv', 'atmospheric_dump', 'condenser', 'steam_generator', 'reactor_vessel', 'pressurizer', 'plant_machines', 'steam_valves'].forEach(function (f) {
  FILES[f] = fs.readFileSync(path.join(DIR, 'comp_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); (0, eval)(FILES[f]); });

/* where the pumps stand: the full board's document as its driver patches it, and the two smaller boards' own */
var BD = path.join(DIR, '..'), SRCS = {};
['board_h', 'std_pipe', 'pwr_board_data', 'pwr_board_wiring', 'pwr_simple_board_data', 'pwr_arcade_board'].forEach(function (f) {
  SRCS[f] = fs.readFileSync(path.join(BD, f + '.js'), 'utf8').replace(/\r\n/g, '\n'); (0, eval)(SRCS[f]); if (f === 'board_h') glow(); });
function PLACED() {
  var out = [], raw = JSON.stringify(window.RD_PWR_BOARD_DOC), full = JSON.parse(raw);
  RD.PwrBoardDriver.docPatches(full);
  function board(tag, doc) {
    doc.items.filter(function (i) { return i.comp === 'Pump'; }).forEach(function (it) {
      out.push({ name: tag + ' ' + it.id, it: it, next: function (port) {
        var key = it.id + '/' + port, p = doc.pipes.filter(function (q) { return q.from === key || q.to === key; })[0], atTo = p && p.to === key, w = (p && p.waypoints) || [];
        if (!p) return null;
        if (w.length) return w[atTo ? w.length - 1 : 0];
        var o = (atTo ? p.from : p.to).split('/'), j = doc.items.filter(function (q) { return q.id === o[0]; })[0], u = (j.ports || []).filter(function (q) { return '~' + q.id === o[1]; })[0];
        if (u) return [j.left + u.off, j.top + (u.edge === 'bottom' ? j.height : 0)];
        if (o[1] === 'condensate-out') return [Math.round(j.left + (455 - 214) * j.width / 332), j.top + 97];    // the condenser's outlet (its port table, above)
        return [j.left + j.width / 2, j.top + j.height / 2];                                                     // a tee or cross: its runs meet at the centre
      } });
    });
  }
  board('full', full); board('arcade', RD.PwrArcadeBoard.doc());
  // the simplified board routes by port: its `via` shapes always leave a pump's flange level or plumb, so only the turn is given here
  var S = window.RD_PWR_SIMPLE_BOARD_DOC, base = JSON.parse(raw);
  S.comps.forEach(function (r) {
    var it = Object.assign({}, base.items.filter(function (i) { return i.id === r[0]; })[0], r[4] || {}); if (it.comp !== 'Pump') return;
    it.left = r[1]; it.top = r[2];
    out.push({ name: 'simple ' + it.id, it: it, next: function (port) {
      var p = S.pipes.filter(function (q) { return q[0] === it.id && q[1] === port || q[2] === it.id && q[3] === port; })[0], a = build('Pump', it).port(port).attrs, x = it.left + it.width / 2 + +a.cx, y = it.top + it.height / 2 + +a.cy, r = p[6];
      return r.via === 'x' ? [r.x, y] : r.via === 'loop' ? [x, y + r.dy] : r.via === 'down' ? [1e4, y] : null;
    } });
  });
  return out;
}

/* the mutations run in their own processes, a slice each (`--muts=i/n`): every one leaves the document it was drawn on behind, and past 260 of them one process ran out of memory (2026-12-28). A slice skips the clean pass, which the parent has made */
var SLICE = /^--muts=(\d+)\/(\d+)$/.exec(process.argv[2] || ''), SLICES = 8, AT_ONCE = Math.min(4, require('os').cpus().length);
var pass = 0, fail = 0;
if (!SLICE) suite(function (name, ok, note) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (ok || !note ? '' : '  -- ' + note)); });

var MUTS = [
  // the feed water and the spray
  ['the feed falls through the water of a full generator', 'steam_generator', "F.dry = F.dry ? F.y > MOUTH[1] + 1 : F.y > MOUTH[1] + 7;", "F.dry = true;"],
  ['the feed never falls', 'steam_generator', "F.dry = F.dry ? F.y > MOUTH[1] + 1 : F.y > MOUTH[1] + 7;", "F.dry = false;"],
  ['the fall flickers at the hooks', 'steam_generator', "F.dry = F.dry ? F.y > MOUTH[1] + 1 : F.y > MOUTH[1] + 7;", "F.dry = F.y > MOUTH[1] + 5;"],
  ['the fall ends at a fixed height', 'steam_generator', "y0 = F.dry ? Math.max(MOUTH[1], F.y) : MOUTH[1]", "y0 = F.dry ? 330 : MOUTH[1]"],
  ['the feed runs through the shroud', 'steam_generator', "FALL = [[143.5, 262], [143.5, 290], [135.6, 314], [135.6, 440]]", "FALL = [[143.5, 262], [143.5, 440]]"],
  ['the feed drips on with no flow', 'steam_generator', "on = len > 0.3 && F.y != null, s", "on = F.y != null, s"],
  ['a feed line running backwards still feeds', 'steam_generator', "q.phase === 'water' && !q.rev && ", "q.phase === 'water' && "],
  ['the feed is one amount at every flow', 'steam_generator', "D = 42 + 60 * F.a", "D = 90"],
  ['the falling feed is one thickness', 'steam_generator', "(3.6 + 3.4 * Math.sqrt(F.a))", "(3.6)"],
  ['the feed has a colour of its own', 'steam_generator', "F.state && F.state.bore || ", ""],
  ['the spray follows the valve', 'pressurizer', "typeof props.sprayFlow === 'number' && isFinite(props.sprayFlow) ? props.sprayFlow : spray ? 100 : 0", "spray ? 100 : 0"],
  ['the bypass is drawn as a spray', 'pressurizer', "var on = F.on ? pct >= 0.5 : pct >= 1,", "var on = pct > 0,"],
  ['the spray flickers on its threshold', 'pressurizer', "var on = F.on ? pct >= 0.5 : pct >= 1,", "var on = pct >= 1,"],
  ['the spray is one amount at every flow', 'pressurizer', "n = 2 + (N - 2) * Math.pow(F.f, 0.8);", "n = N;"],
  ['the spray is one width at every flow', 'pressurizer', "(4 + 39 * Math.pow(F.f, 0.65))", "(30)"],
  ['the spray ends in mid-air', 'pressurizer', "var end = Math.min(F.y, floorAt(b[0]));", "var end = Math.min(F.y, 215);"],
  ['the spray falls through the floor', 'pressurizer', "var end = Math.min(F.y, floorAt(b[0]));", "var end = F.y > 535 ? 900 : F.y;"],
  ['the spray falls through water', 'pressurizer', "if (wet !== F.wet || first) {", "wet = false; if (wet !== F.wet || first) {"],
  ['the spray is always blue', 'pressurizer', ": [bore, w, w])", ": ['#5aa0e6', w, w])"],
  ['the spray keeps its cold colour all the way down', 'pressurizer', ": [bore, w, w])", ": [bore, bore, bore])"],
  ['the spray runs on a clock of its own', 'pressurizer', "Math.min((ms - F.ms) / 1000, T / 4)", "0.05"],
  ['the drops in the air vanish with the flow', 'pressurizer', "if (!F.on && !left)", "if (!F.on)"],
  ['the classic board gets the new spray', 'pressurizer', "var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic), mist", "var NEW = true, mist"],
  ['the classic board gets the feed hooks', 'steam_generator', "var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic), RING", "var NEW = true, RING"],
  ['the drawing is given the spray that was asked for', 'pwr_board_wiring', "sprayFlow: c.spray_valve_pct,", "sprayFlow: c.spray_demand_pct,"],
  ['the drawing is given the feed gauge', 'pwr_board_wiring', "feedFlow: DR(s).fw_flow,", "feedFlow: IN(s).fw_flow,"],
  ['turbine steam ignores flow', 'turbine_generator', "(0.35 + frac * 0.65)", "(1)"],
  ['turbine steam never cleared', 'turbine_generator', "g.style.display = open ? '' : 'none'", "g.style.display = ''"],
  ['the classic board\'s turbine is touched', 'turbine_generator', "R(338, 99, 9, 32, STEEL", "R(338, 99, 9, 33, STEEL"],
  ['the drum follows the high-pressure part at once', 'turbine_generator', "lp = share(props.lpFrac, hp)", "lp = hp"],
  ['steam stays in the drum of an empty turbine', 'turbine_generator', "g.style.display = low ? '' : 'none'", "g.style.display = ''"],
  ['the drum keeps a colour of its own', 'turbine_generator', "e[0].setAttribute(e[1], state.bore);", ""],
  ['the high-pressure part flows one way', 'turbine_generator', "return [HX - q[0], q[1], q[2]]", "return [HX - q[0], 18, q[2]]"],
  ['the drum hangs in the casing', 'turbine_generator', "y0: 37, y1: 78", "y0: 97, y1: 138"],
  ['blades run at one speed', 'turbine_generator', "1.8 - spinCap * 1.5", "0.3"],
  ['a stopped turbine stays bright', 'turbine_generator', "spinning ? BLADE_ON : BLADE_OFF", "BLADE_ON"],
  ['the exhaust port moved', 'turbine_generator', "cx: 560, cy: 225", "cx: 560, cy: 235"],
  ['the vapor has one size', 'cooling_tower', "0.45 + 0.75 * Math.sqrt(evap)", "1"],
  ['water falls with no circulating water', 'cooling_tower', "(showFlow && coolOn)", "(showFlow)"],
  ['condenser dashes run with no cooling water', 'condenser', "var coolOn = coolingFlow > 2", "var coolOn = true"],
  ['condenser: both passes one temperature', 'condenser', "phaseTempColor('water', CW_IN + rise))", "phaseTempColor('water', CW_IN))"],
  ['an empty condenser keeps its water line and outlet', 'condenser', "level > 0 ? '' : 'none'", "''"],
  ['the tubes hang into the normal band', 'condenser', "[12, 19.5, 27]", "[18, 28, 39]"],
  ['the classic board gets the new condenser', 'condenser', "var OLD = !(RD.BoardChoice && !RD.BoardChoice.classic) &&", "var OLD = false &&"],
  ['the classic board gets the new water line alone', 'condenser', "waterTop = OLD ? 227 : 245", "waterTop = 245"],
  ['the new phone layout gets the old condenser', 'condenser', "!(RD.BoardChoice && !RD.BoardChoice.classic) &&", "true &&"],
  ['the support plates hang into the normal band', 'condenser', "207, 6, 65, STEEL", "207, 6, 80, STEEL"],
  ['high water hides behind the tubes', 'condenser', "C.push(h('g', { key: 'contents'", "C.splice(2, 0, h('g', { key: 'contents'"],
  ['one end of the water line is stuck', 'condenser', "surfLine.setAttribute('y1', levelY);", ""],
  ['both passes run the same way', 'condenser', "warm = pass(1)", "warm = pass(-1)"],
  ['the exhaust opens into a black pocket', 'condenser', "'data-role': 'exhaust-inlet'", "'data-role': 'gone'"],
  ['a stopped pump keeps its bright wheel', 'pump', "on ? VANE_ON : VANE_OFF", "VANE_ON"],
  ['vanes lead the rotation', 'pump', "C-11.2,-19 -19,-24.6 -21.3,-26.3 C-14.6,-29.1 -4.5,-26.9 2.2,-13.4", "C11.2,-19 19,-24.6 21.3,-26.3 C14.6,-29.1 4.5,-26.9 -2.2,-13.4"],
  ['the outlet leaves on the shaft\'s line, as it used to', 'pump', "return at(-G.e, -r); }, 1)", "return at(0, -r); }, 1)"],
  ['the outlet leaves the wrong edge for the wheel', 'pump', "(mirror ? -k : k)", "(mirror ? k : -k)"],
  ['a pump is never mirrored', 'pump', "if (mirror) x = -x;", ""],
  ['the casing is a circle', 'pump', "return G.r0 + (G.rm - G.r0) * Math.max(0, (a - A0) / (540 - A0));", "return G.r0;"],
  ['the casing narrows with the rotation', 'pump', "Math.max(0, (a - A0) / (540 - A0))", "Math.max(0, (540 - a) / (540 - A0))"],
  ["the outlet stands in from the casing's edge", "pump", "[[-(w ? G.rm + w : xo), -reach]]", "[[-(w ? G.rm + w - 4 : xo), -reach]]"],
  ["the coolant pump's welded outlet stands in from the casing's edge", "pump", "-(G.rm + w), true)", "-(G.rm + w - 4), true)"],
  ["the coolant pump's outlet does not start on its pipe's wall", "pump", "thin(-(xo + 0.2 * G.d),", "thin(-(xo + 0.6 * G.d),"],
  ['the suction misses the shaft', 'pump', "return [v[0] * r, v[1] * r]; }, 0)", "return [v[0] * r + 4 * v[1], v[1] * r + 4 * v[0]]; }, 0)"],
  ['a neck keeps the pump\'s colour, not its pipe\'s', 'pump', "N.stop1.setAttribute('stop-color', s.bore);", ""],
  ['a neck\'s dashes keep their first colour', 'std_pipe', "    el.setAttribute('stroke', s.flow);\n", ""],
  ['a neck stops at its flange', 'pump', "var OVER = Math.max(3.5, G.d * 0.32) / 2 + 0.6;", "var OVER = 0;"],
  ['the dashes step at the joint (the overlap left out)', 'pump', "N.join, -N.over)", "N.join, 0)"],
  ['held dashes step at the joint', 'std_pipe', "(j.offset + shift).toFixed(2)", "(j.offset).toFixed(2)"],
  ['the dashes run against the pipe', 'pump', "[N.q, N.c], N.join", "[N.c, N.q], N.join"],
  ['the dashes never turn round', 'std_pipe', "setFlowSpeed(el, s.speed, s.rev, s.sys)", "setFlowSpeed(el, s.speed, false, s.sys)"],
  ['the dashes run with no flow', 'std_pipe', "s.moving ? 'running' : 'paused'", "'running'"],
  ['the feed line kept its old height', 'pwr_board_wiring', "[[1190, 457], [1190, 395]]", "[[1190, 465], [1190, 395]]"],
  ['the coolant pump is not mirrored on the full board', 'pwr_board_wiring', "dischargeAngle: 180, mirror: true, left: 930", "dischargeAngle: 180, mirror: false, left: 930"],
  ['the polisher\'s inlet did not move', 'pwr_board_wiring', "ptmrqteexd9e: { off: 91 }", "ptmrqteexd9e: { off: 85 }"],
  ['the ECCS riser did not move', 'pwr_board_wiring', "ptms3x17rrim: { off: 52 }", "ptms3x17rrim: { off: 40 }"],
  ['the tee under the charging pump did not move', 'pwr_board_wiring', "left: 874, nudge: false", "left: 860"],
  ['the arcade feed line kept its old height', 'pwr_arcade_board', "[[1190, 483], [1190, 395]]", "[[1190, 475], [1190, 395]]"],
  ['horizontal valve: open and still reads dark', 'valve_horizontal', "open && !isEmpty ? fl.bore : EMPTY", "wet ? fl.bore : EMPTY"],
  ['vertical valve: the ball does not turn', 'valve_vertical', "(open ? OPEN_ANG : OPEN_ANG + 90)", "OPEN_ANG"],
  ['throttle gate ignores the opening', 'valve', "Math.max(3, bore * openFrac)", "bore"],
  ['a cracked throttle valve reads shut', 'valve', "Math.max(3, bore * openFrac)", "bore * openFrac"],
  ['the relief outlet fills on position, not discharge', 'porv', "chamber.setAttribute('fill', flowing ?", "chamber.setAttribute('fill', open ?"],
  ['blades scroll upward', 'turbine_generator', "translateY(24px)", "translateY(-24px)"],
  ['blade gaps the colour of the blades', 'turbine_generator', "stroke: '#22303a'", "stroke: '#a9b8c2'"],
  ['a stopped rotor keeps the gaps outside its rows', 'turbine_generator', "spinning ? GAPS_ON : GAPS_OFF", "GAPS_ON"],
  ['bubbles in a stopped pump', 'pump', "var bub = spd > 2 && ", "var bub = "],
  ['bubbles in a pump full of steam', 'pump', "props.contents !== 'steam' && !(props.v >= 0.9)", "true"],
  ['bubbles never cleared', 'pump', "g.style.display = n < bub ? '' : 'none'", "if (n < bub) g.style.display = ''"],
  ['cavitation marks never shown', 'pump', "arcsG.style.display = cav ? '' : 'none'", "arcsG.style.display = 'none'"],
  ['horizontal valve: dashes with no flow', 'valve_horizontal', "var wet = open && !isEmpty && st.flow", "var wet = open && !isEmpty"],
  ['horizontal valve: live ports with no flow', 'valve_horizontal', "(openFrac > 0 && !isEmpty && st.flow)", "(openFrac > 0 && !isEmpty)"],
  ['vertical valve: dashes and live ports with no flow', 'valve_vertical', "var wet = filled && st.flow", "var wet = filled"],
  ['the throttle bore is always dark', 'valve', "channelEl.setAttribute('fill', isEmpty ? EMPTY : fl.bore)", "channelEl.setAttribute('fill', EMPTY)"],
  ['the throttle needle is frozen', 'valve', "180 * (1 - openFrac)", "180 * 0"],
  ['throttle valve: dashes with no flow', 'valve', "var wet = open && !isEmpty && st.flow", "var wet = open && !isEmpty"],
  ['throttle valve: live ports with no flow', 'valve', "(openFrac > 0 && !isEmpty && st.flow)", "(openFrac > 0 && !isEmpty)"],
  ['the relief inlet is always steam', 'porv', "inFl(props.contents, props.temp);", ""],
  ['the relief outlet is always steam', 'porv', "outFl(props.outContents, props.outTemp);", ""],
  ['the relief plume is always steam', 'porv', "water ? outBore : VENT_STEAM", "VENT_STEAM"],
  ['the relief disc does not lift', 'porv', "open ? 'translateY(0px)'", "false ? 'translateY(0px)'"],
  ['the dump outlet is always lit', 'atmospheric_dump', "outlet.setAttribute('fill', open ? fl.bore : EMPTY)", "outlet.setAttribute('fill', fl.bore)"],
  ['the dump disc does not lift', 'atmospheric_dump', "up = LIFT * f", "up = 0"],
  ['the dump disc is open or shut only', 'atmospheric_dump', "up = LIFT * f", "up = f > 0.02 ? LIFT : 0"],
  ['the dump spring stands still', 'atmospheric_dump', "y1 = 42 - up", "y1 = 42"],
  ['the dump plume has one size', 'atmospheric_dump', "var far = 34 + 60 * f, half = 9 + 17 * f,", "var far = 94, half = 26,"],
  ['the dump plume points right', 'atmospheric_dump', "(VX - far * c.at)", "(VX + far * c.at)"],
  ['the PORV lights on position, not discharge', 'porv', "litG.style.display = flowing", "litG.style.display = open"],
  ['the dump valve never lights', 'atmospheric_dump', "plumeG.style.display = litG.style.display = ", "plumeG.style.display = "],
  ['a tee has its flanges back', 'tee', "geom = [].concat.apply([], walls).concat(bores, blends, marks);", "geom = [].concat.apply([], walls).concat(bores, blends, marks); legs.forEach(function (L) { geom.push(K.flange({ x: L.p[0], y: L.p[1], angle: L.v[0] ? 0 : 90, d: L.bore })); });"],
  ['a wall crosses the mouth of a tee', 'tee', "geom = [].concat.apply([], walls).concat(bores, blends, marks);", "geom = bores.concat([].concat.apply([], walls), blends, marks);"],
  ['the dump vents while shut', 'atmospheric_dump', "plumeG.style.display = litG.style.display = open ? '' : 'none'", "plumeG.style.display = litG.style.display = ''"],
  ['the dump plume runs into the gauge row', 'atmospheric_dump', "half = 9 + 17 * f", "half = 9 + 60 * f"],
  ['the dump plume runs over the STEAM tile', 'atmospheric_dump', "far = 34 + 60 * f", "far = 34 + 110 * f"],
  ['the dump puffs restart at every new opening', 'atmospheric_dump', "if (!p.__bdDur) {", "if (true) {"],
  ['the relief nozzle stands off its line', 'pwr_board_wiring', "PZR_RELIEF_DX = 30.5", "PZR_RELIEF_DX = 26"],
  ['the safety valve floats off its nozzle', 'pwr_board_wiring', "left: 849, top: 238, width: 18", "left: 849, top: 234, width: 18"],
  ['the safety discharge misses the tank\'s port', 'pwr_board_wiring', "SAFETY_TANK_PORT_Y = 9", "SAFETY_TANK_PORT_Y = 13"],
  ['the nozzle feet hang off the dome', 'pressurizer', "+ skin(f).toFixed(2); };", "+ (skin(f) - 3).toFixed(2); };"],
  ['the nozzle bores stop in the shell wall', 'pressurizer', "foot = Math.max(fa, fb)", "foot = Math.max(fa, fb) - 8"],
  ['the spare flange is back on the dome', 'pressurizer', "      // the relief line bolts to", "      h('circle', { cx: cx, cy: 95, 'data-port': 'relief-out' }),\n      // the relief line bolts to"],
  ['the old horn is back under the pipe', 'pwr_board_wiring', "    imsgujvh6iw: 1,", ""],
  ['the steam tee still points down', 'pwr_board_wiring', "imsgu622dld: { props: { teeOrient: 'up' } },", ""],
  // the steam line's valves on the new board
  ['a steam valve stops short of its pipe', 'steam_valves', "up ? 0 : E, up ? E : 0, up ? 'down' : 'right'", "up ? 0 : E - 3, up ? E - 3 : 0, up ? 'down' : 'right'"],
  ['the governor plug does not follow the opening', 'steam_valves', "(-10 * f)", "(f > 0.02 ? -10 : 0)"],
  ['the governor plug uses half its chest', 'steam_valves', "(-10 * f)", "(-5 * f)"],
  ['the oil column stands still', 'steam_valves', "var u = stroke * f;", "var u = stroke;"],
  ['the dump cage opens at once', 'steam_valves', "(-17.2 * f)", "(f > 0.02 ? -17.2 : 0)"],
  ['the drum is always blue', 'steam_valves', "o ? CYAN : OFF", "CYAN"],
  ['the isolation disc does not swing', 'steam_valves', "(-55 * (1 - f))", "(0 * (1 - f))"],
  ['the isolation disc stops short of its seat', 'steam_valves', "(-55 * (1 - f))", "(-42 * (1 - f))"],
  ['the isolation valve cannot be clicked', 'steam_valves', "className: can ? 'vlv-hit' : undefined", "className: undefined"],
  ['steam runs through a shut steam valve', 'steam_valves', "wet = open && !fl.empty && st.flow", "wet = !fl.empty && st.flow"],
  ['steam runs with none behind the valve', 'steam_valves', "wet = open && !fl.empty && st.flow", "wet = open && !fl.empty"],
  ['the outlet to the air is always full', 'steam_valves', "out.setAttribute('fill', open ? fl.bore : EMPTY)", "out.setAttribute('fill', fl.bore)"],
  ['the disc to the air does not lift', 'steam_valves', "(safe ? SPRING : LIFT) * f", "0 * f"],
  ['the plume to the air has one size', 'steam_valves', "half = 2.6 + 5.4 * f", "half = 8"],
  ['the safety spring keeps its length', 'steam_valves', "(16 - up) * i / 5", "16 * i / 5"],
  ['the safety spring never shows blue', 'steam_valves', "f > 0.02 ? CYAN : ROD", "ROD"],
  ['a valve at rest is drawn again', 'steam_valves', "Math.abs(f - was) >= 0.01", "Math.abs(f - was) >= 0.0001"],
  // the older valves, cut open
  ['the relief valve\'s pipe would move', 'steam_valves', "W / 2 - 18.4 * W / 30", "W / 2 - 16 * W / 30"],
  ['the relief valve\'s plug does not leave its seat', 'steam_valves', "go(plug, 4.4 * f, 0)", "go(plug, 0, 0)"],
  ['the safety valve\'s spring keeps its length', 'steam_valves', "-19.4 - 2.8 * f", "-19.4"],
  ['something runs through a shut older valve', 'steam_valves', "var wet = f > 0.02 && !fl.empty && st.flow", "var wet = !fl.empty && st.flow"],
  ['the isolated relief valve passes steam', 'steam_valves', "var wet = f > 0.02 && !fl.empty && st.flow", "var wet = f > 0.02 && !fl.empty"],
  ['both sides of a shut valve have one colour', 'steam_valves', "c = leg[s] || (fl.empty", "c = leg.a || (fl.empty"],
  ['the safety valve takes a click', 'steam_valves', "cfg.control !== false", "true"],
  ['a valve the plant holds takes a click', 'steam_valves', "hit.style.pointerEvents = st.disabled ? 'none' : 'auto'; }\n        k =", "}\n        k ="],
  ['an older valve at rest is painted again', 'steam_valves', "if (was[s] !== c) {", "if (true) {"],
  ['a relief valve stuck part open is drawn wide open', 'pwr_board_wiring', "f.severity < 1 ? f.severity : 1", "f.severity < 1 ? 1 : 1"],
  ['the new board keeps the old relief valve', 'steam_valves', "porv: 'Pressurizer Relief', ", ""],
  ['the classic board gets the new valves', 'steam_valves', "!RD.BoardChoice.classic ?", "true ?"],
  ['the new board keeps an old valve', 'steam_valves', "imrpp99kx2y: 'Round Valve', ", ""],
  // the round valve
  ['the round valve stops short of its pipe', 'steam_valves', "port(h, cfg, 'b', up ? 0 : E, up ? E : 0, up ? 'down' : 'right', !rev)];\n    var svg", "port(h, cfg, 'b', up ? 0 : E - 3, up ? E - 3 : 0, up ? 'down' : 'right', !rev)];\n    var svg"],
  ['the round valve grows with its tile', 'steam_valves', "h('circle', { cx: 0, cy: 0, r: RO, fill:", "h('circle', { cx: 0, cy: 0, r: 0.7 * E, fill:"],
  ['the round valve\'s disc does not turn', 'steam_valves', "(90 * (1 - f)).toFixed(1)", "(0 * (1 - f)).toFixed(1)"],
  ['shut, the disc leaves a gap', 'steam_valves', "'M-10.4,-2 H10.4 V2 H-10.4 Z'", "'M-7,-2 H7 V2 H-7 Z'"],
  ['the disc swings about its end', 'steam_valves', "transform: 'rotate(0deg)', transformOrigin: '0px 0px'", "transform: 'rotate(0deg)', transformOrigin: '-10px 0px'"],
  ['both rows of marks run on one side of the disc', 'steam_valves', "[way(-1), way(1)]", "[way(1), way(1)]"],
  ['the marks run through the disc', 'steam_valves', "[0, k * 6.4]", "[0, 0]"],
  ['something runs through a shut round valve', 'steam_valves', "own = fl.empty ? EMPTY : fl.bore, wet = f > 0.02 && !fl.empty", "own = fl.empty ? EMPTY : fl.bore, wet = !fl.empty"],
  ['an open round valve with nothing moving shows flow', 'steam_valves', "!fl.empty && st.flow, k;", "!fl.empty, k;"],
  ['both halves of a shut round valve have one colour', 'steam_valves', "var c = leg[s] || own;", "var c = leg.a || own;"],
  ['shut, the two colours still run together', 'steam_valves', "f > 0.02 ? 0.2 : 0.5", "0.2"],
  ['the round valve takes no click', 'steam_valves', "env.onControl('toggle', st.f < 0.5 ? 1 : 0)", "0"],
  ['a round valve the plant holds takes a click', 'steam_valves', "if (!st.disabled) env.onControl('toggle', st.f <", "env.onControl('toggle', st.f <"],
  ['no light under the pointer', 'steam_valves', "var lit = h('circle', { className: 'vlv-hoverring'", "var lit = h('circle', { className: ''"],
  ['a round valve at rest is painted again', 'steam_valves', "if (was[s] === c) return;", ""],
  ['the main steam valve stands upright', 'steam_valves', "var h = env.h, S = env.StdPipe, K = S.createKit(h), W = cfg.width || 40, E = W / 2, up = kind === 'Valve Vertical' ||", "var h = env.h, S = env.StdPipe, K = S.createKit(h), W = cfg.width || 40, E = W / 2, up = true ||"],
  ['the round valves lie across their risers', 'steam_valves', "up = kind === 'Valve Vertical' || ", "up = "],
  ['the letdown valve keeps the old drawing', 'steam_valves', "pvLetdown: 'Round Valve',", ""],
  ['the owner\'s constant does nothing', 'steam_valves', "RD.BoardLayout.roundSteam === false", "false"],
  // the pipe look
  ['a bore flips from water to steam at 55 %', 'std_pipe', "return ss(0.66, 0.9, v); }", "return v > 0.55 ? 1 : 0; }"],
  ['slugs appear at once at 35 %', 'std_pipe', "var g = ss(0.3, 0.55, v)", "var g = v > 0.35 ? 1 : 0"],
  ['a mixture shows no bubbles', 'std_pipe', "mixture: bubblesThenSlugs", "mixture: function () {}"],
  ['wisps in a mixture', 'std_pipe', "steamy ? 1 : ss(0.86, 1, v), strong", "1, strong"],
  ['steam runs in water\'s streaks', 'std_pipe', "steam: wisps", "steam: function (o, d, sg, a) { streaks(o, d, sg, a, 1, true); }"],
  ["a mark's tail does not taper", "std_pipe", "1 - Math.pow(t, 0.8)", "1"],
  ["a mark is drawn tail first", "std_pipe", "way = way < 0 ? -1 : 1;", "way = way < 0 ? 1 : -1;"],
  ["the marks grow with the pipe", "std_pipe", "r: HEAD * rw.w * Math.sqrt(rw.a)", "r: HEAD * d / 12"],
  ["the tail is one length at every flow rate", "std_pipe", "Math.min(40, 5 + 31 * speed)", "36"],
  ["the marks are lighter than the water", "std_pipe", "function markRGB(w) { return mix3(w, DARK, SHADE); }", "function markRGB(w) { return mix3(w, WHITE, SHADE); }"],
  ["standing water keeps its marks", "std_pipe", "if (a <= 0.02 || !moving) return;", "if (a <= 0.02) return;"],
  ["the marks run down the middle", "std_pipe", "LANES = [[-0.08, 14], [0.25, 39]]", "LANES = [[0, 14], [0, 39]]"],
  ['bubbles have no dark skin', 'std_pipe', "q.rim = true; out.push(q); }", "}"],
  ['a slug in a thin pipe is as thin as a streak', 'std_pipe', "fat ? 0 : 0.26 * ss(0, 0.05, v)", "fat ? 0 : -0.2"],
  ['steam runs straight', 'std_pipe', "S[1].wave = [0.2 * d, 50, 0];", ""],
  ['pipes turn on a sharp corner', 'std_pipe', "function bend(pts, d, keep) {", "function bend(pts, d, keep) { pts = pts.slice(); pts.weld = []; return pts;"],
  ['the main steam wisps are no stronger', 'std_pipe', "var STRONG = { steam: 1, msl: 1, turbine: 1 };", "var STRONG = {};"],
  ['a leg full of steam goes blank at low flow', 'std_pipe', "rw.a * (rw.thread ? 1 : 1 -", "rw.a * (false ? 1 : 1 -"],
  ['a riser settles too', 'std_pipe', "(level ? LOOK.settled(", "(true ? LOOK.settled("],
  ['nothing settles', 'std_pipe', "settled: settle, pool", "settled: function (l) { return l; }, pool"],
  ['the steam settles to the bottom', 'std_pipe', "rw.o * flip * (1 - e) - (d - h) / 2 * e", "rw.o * flip * (1 - e) + (d - h) / 2 * e"],
  ['the marks step at a joint', 'std_pipe', "at(100, j.w || 0)", "at(100, 0)"],
  ['a valve\'s bore passes no marks', 'board_h', "on = wet && !!own", "on = false"],
  ['a shut valve still passes steam', 'board_h', "on = wet && !!own", "on = !!own"],
  ['the pump\'s bubbles are a colour of their own', 'pump', "env.StdPipe.BUBBLE || '#e8eaeb'", "'#eefaff'"],
  // steam in the pump, the bowl and the tubes
  ['the settled water has a seam at the top of the bends', 'steam_generator', "h('stop', { offset: '0' }), h('stop', { offset: '1' }), h('stop', { offset: '0.5' })]; });", "h('stop', { offset: '0.5' }), h('stop', { offset: '0.5' }), h('stop', { offset: '0.5' })]; });"],
  ['the casing never settles', 'pump', "s.v || 0, s.strat || 0);", "s.v || 0, 0);"],
  ['the casing holds no mixture', 'pump', "if (!(s.v > 0)) return;", "return;"],
  ['the casing keeps water when its pipe has steam', 'pump', "if (N === DI) paintCasing(s);", ""],
  ['the casing\'s layer steps at the outlet', 'pump', "DIRV[outDir][0] ? { x:", "false ? { x:"],
  ['the surface stands at the steam\'s share of the height, not the area', 'board_h', "      return (lo + hi) / 2;\n    }\n    var outline", "      return y0 + v * (y1 - y0);\n    }\n    var outline"],
  ['the steam settles under the water', 'board_h', "(y0 - 1).toFixed(2) + ' H'", "(y1 + 1).toFixed(2) + ' H'"],
  ['the surface slopes', 'board_h', "if (!lip) return y;", "y += (x - x0) * 0.1; if (!lip) return y;"],
  ['the layers appear at once', 'std_pipe', "e = v > 0 ? ss(0.05, 0.75, clamp01(strat || 0)) : 0", "e = v > 0 && strat > 0.3 ? 1 : 0"],
  ['the first per cent of steam brings a layer', 'std_pipe', "as: e * ss(0, 0.03, v)", "as: v > 0.2 ? e : 0"],
  ['the bowl never settles', 'steam_generator', "B.hol.paint(temp, p.v || 0, p.strat || 0);", ""],
  ['both halves of the bowl take one side\'s steam', 'steam_generator', "B = id === 'hot-in' ? hotBowl : coldBowl;", "B = hotBowl;"],
  ['the bowl\'s bubbles are a dotted line again', 'std_pipe', "if (i % 2) c.push([(q[1] + 52) % 100, 0]);", "c = [[5, 0], [25, 0], [45, 0], [65, 0], [85, 0]];"],
  ['no bubbles in the bowl', 'std_pipe', "pool: scattered }", "pool: function () {} }"],
  ['the tubes never settle', 'steam_generator', "tubeStood.style.display = set[0].as + set[1].as > 0 ? '' : 'none';", ""],
  ['the tubes\' level goes by height, not length', 'steam_generator', "      return y;\n    }\n    var tubeClip", "      return tubeTopY + v * (tubeSheetY - tubeTopY);\n    }\n    var tubeClip"],
  ['both sides of the tubes take the hot leg\'s steam', 'steam_generator', "tubeLevel(i ? cq : hq)", "tubeLevel(hq)"],
  ['the tubes\' layer stays when the flow is back', 'steam_generator', "tubeStood.style.display = set[0].as + set[1].as > 0 ? '' : 'none';", "tubeStood.style.display = '';"],
  ['redrawn lines are kept for ever', 'std_pipe', "if (el.__seen) dressed.delete(el); el.__seen = true; return;", "if (el.__seen) dressed.delete(el); return;"],
  ['a line put back on the board stands still', 'std_pipe', "    dressed.add(el);   // every", "    if (!D.key) dressed.add(el);   // every"],
  ['the marks in a stopped casing run on', 'pump', "Object.assign({}, s, { strat: 0 }), true);", "Object.assign({}, s, { strat: 0, moving: true }), true);"],
  ["the vessel outlet's marks stop short of the plenum", "reactor_vessel", "[[NZX, 214], [OUT, 214]]", "[[NZX, 214], [OUT + 11, 214]]"],
  ["the vessel inlet's marks stop short of the annulus", "reactor_vessel", "[[NZX, 295], [422.5, 295]]", "[[NZX, 295], [430, 295]]"],
  ['the generator\'s inlet marks stop short of the bowl', 'steam_generator', "[160, 499]", "[134, 499]"],
  ['the surge nozzle shows no steam', 'pressurizer', "[100, 500]", "[100, 555]"],
  ['the pump\'s bubbles outlast the pipe\'s', 'pump', "!(props.v >= 0.9)", "true"],
  ['the accumulator is drawn full of water', 'plant_machines', "/ 100)) * RATED_FILL", "/ 100))"],
  ['the accumulator\'s level never moves', 'plant_machines', "(p.fill == null ? 100 : p.fill)", "100"],
  ['the auxiliary feed wheel stands still on the steam pump', 'plant_machines', "!!(p.motor || p.turbine)", "!!p.motor"],
  ['the auxiliary feed wheel never stops', 'plant_machines', "wheel.style.animation = on ? 'pmSpin 1s linear infinite' : ''", "wheel.style.animation = 'pmSpin 1s linear infinite'"],
  ['the polisher\'s outlet stands off its pipe', 'plant_machines', "T.run(pout, [[OUT, 0]", "T.run(pout, [[OUT + 4, 0]"],
  ['the water tank grows a level nobody computed', 'plant_machines', "T.box(-1, 23, w + 2, 3, STEEL, 0.6)", "T.box(-1, 23, w + 2, 3, STEEL, 0.6, { 'data-role': 'acc-water' })"],
  ['the relief tank\'s wash and drips never clear', 'porv', "e.style.display = recv ? '' : 'none'", "e.style.display = ''"],
  ['the relief tank\'s wash is always steam', 'porv', "contents === 'water' ? '#2a6fb8' : '#8a949a'", "'#8a949a'"],
  ['the relief tank lost a saddle', 'porv', "[10, 34].map(function (x) { return h('path', { d: 'M' + x + ',25", "[10].map(function (x) { return h('path', { d: 'M' + x + ',25"],
  // the generator's streams and connections
  ['a stream starts inside the bowl', 'steam_generator', "into = 'M' + a.p + ' ' + w.into(a.p[1])", "into = 'M130,' + a.p[1] + ' ' + w.into(a.p[1])"],
  ['the streams keep their own repeat', 'steam_generator', "if (both) {", "if (false) {"],
  ['the streams run on a clock of their own', 'steam_generator', "fit.now = [0, 1].map(function (i) { return crossing('hot-in', i); }); ride();", "fit.now.forEach(function (q) { q.at += 2; }); ride();"],
  ['the streams never move', 'steam_generator', "fit.now = [0, 1].map(function (i) { return crossing('hot-in', i); }); ride();", ""],
  ["the generator keeps its marks when the loop stops", "steam_generator", "streams.style.visibility = len > 0.3 && (fit.on || legs['hot-in']) ? '' : 'hidden';", "streams.style.visibility = '';"],
  ["the generator's tails are one length", "steam_generator", "var len = StdPipe.tailOf('primary'), d = '';", "var len = StdPipe.tailOf('primary') && 36, d = '';"],
  ["a tube carries no marks", "steam_generator", "if (len > 0.3) { WAY.forEach(", "if (len > 0.3) { WAY.slice(1).forEach("],
  ['streaks of water run through steam', 'steam_generator', "streams.style.display = dryWet[0] + dryWet[1] > 0 ? '' : 'none';", ""],
  ['the tubes\' bubbles stand while the loop runs', 'steam_generator', "if (bub.style.display !== 'none') bub.setAttribute('stroke-dashoffset'", "if (false) bub.setAttribute('stroke-dashoffset'"],
  ['the cold flange is back on the shell', 'steam_generator', "COLD = [251.3, 553.3]", "COLD = [251.3, 543]"],
  ['the feed line has no neck', 'steam_generator', "NZ.map(function (q) { return q.art.steel; })", "NZ.slice(0, 3).map(function (q) { return q.art.steel; })"],
  ['an open valve draws its marks three times over', 'board_h', "through = !!(run && wet", "through = !!(false && wet"],
  ['a valve between two different pipes shows one of them', 'board_h', "k(a.state) === k(b.state) && ", ""],
  ["the core's marks start on their own beat", "reactor_vessel", "head + o.fall.L, way", "head, way"],
  ["the water rises on one side of a rod only", "reactor_vessel", "[-SIDE, SIDE].forEach(", "[SIDE, SIDE].forEach("],
  ["the vessel keeps its marks when the loop stops", "reactor_vessel", "g.style.visibility = on ? '' : 'hidden';", "g.style.visibility = '';"],
  ["the marks in the vessel are larger", "reactor_vessel", "S.comets(o.rise, head, way, len, 0)", "S.comets(o.rise, head, way, len, 0, 2.7)"],
  ["the streams stop short of the hot leg", "reactor_vessel", "y]), [[OUT, y]]);", "y]), [[OUT - 11, y]]);"],
  // the new board's vessel and the classic one
  ['the classic board gets the new vessel', 'reactor_vessel', "var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic)", "var NEW = true"],
  ['the new board gets the vessel of 1.12', 'reactor_vessel', "var NEW = !!(RD.BoardChoice && !RD.BoardChoice.classic)", "var NEW = false"],
  ['the classic vessel\'s annulus is filled to the flange like the new one\'s', 'reactor_vessel', "classic: { plenum: 160, dc: 240,", "classic: { plenum: 160, dc: 168,"],
  ['the new vessel\'s annulus is dark above 240, as in 1.12', 'reactor_vessel', "cut: { plenum: 168, dc: 168,", "cut: { plenum: 168, dc: 240,"],
  ['the turn into the annulus starts outside the inlet', 'reactor_vessel', "turn = Math.min(20, 421 - ox)", "turn = 20"],
  ['the head stays dark, as in 1.12', 'reactor_vessel', "show(R.domeWater, v < 0.995);", "show(R.domeWater, false);"],
  ['the damage jumps in at the limit', 'reactor_vessel', "var lose = d * (0.03 + 0.13 * a)", "var lose = 0.1 + d * (0.03 + 0.13 * a)"],
  ['the damage reaches into the water', 'reactor_vessel', "var y0 = pinBot - pinH * (1 - L)", "var y0 = pinBot - pinH * (1 - L) * 0.5"],
  ['the whole rod glows, water or not', 'reactor_vessel', "var wet = pool < 0.999 ? pinBot - pinH * pool", "var wet = pool < 0.999 ? pinBot"],
  ['damaged fuel is drawn melted', 'reactor_vessel', "f = st.melted ? pick(st.fuelMelt, 1) : 0", "f = pick(st.cladDmg, 1)"],
  ['the melted cladding is not drawn', 'pwr_board_wiring', "cladMelt: fin(t.clad_melt_share, null)", "cladMelt: 0"],
  ['the splits do not open', 'reactor_vessel', "var g = 4.4 * d;", "var g = 0;"],
  ['the drawing keeps the worst it has shown', 'reactor_vessel', "      var key = [Math.round(heat * 200)", "      L = last.L = Math.max(L, last.L || 0); d = last.d = Math.max(d, last.d || 0);\n      var key = [Math.round(heat * 200)"],
  ['the head\'s water stops short of its top', 'reactor_vessel', "(domeTop + (plateTop - domeTop) * u)", "(domeTop + 8 + (plateTop - domeTop) * u)"],
  ['the head\'s water has one fixed colour', 'reactor_vessel', "R.domeWater.setAttribute('fill', env.StdPipe.phaseTempColor('water', t).bore);", "R.domeWater.setAttribute('fill', env.StdPipe.phaseTempColor('water', 288).bore);"],
  ['the head\'s water follows the inlet, not the published temperature', 'pwr_board_wiring', "headT: fin(t.vessel_head_temp_c, null)", "headT: null"],
  ['the steam in the head is not the plant\'s', 'pwr_board_wiring', "headSteam: fin(t.vessel_head_void_fraction, null)", "headSteam: null"],
  ['the head\'s water line goes by height, not volume', 'reactor_vessel', "(u + i) * (u + i) * (3 - u - i) / 2 <= v", "u + i <= v"],
  ['steam in the head has no water line', 'reactor_vessel', "show(R.domeSurf, part);", ""],
  ['the head\'s water is not cut at its line', 'reactor_vessel', "h('g', { clipPath: 'url(#' + gid + 'DomeClip)' }, R.domeWater", "h('g', null, R.domeWater"],
  ['the steam in the head is not drawn', 'reactor_vessel', "d: domeD, fill: env.StdPipe.STEAM }", "d: domeD, fill: 'none' }"],
  ['the upper core plate\'s holes stay wet', 'reactor_vessel', "show(R.upperHoles, yIn < UCP + 3);", ""],
  ['the forging\'s holes stay wet', 'reactor_vessel', "show(R.forgeHoles, yDc < FY + FH / 2);", ""],
  ['the core plate\'s holes go by the froth, not the water', 'reactor_vessel', "(NEW ? yIn : topY) < plateY + plateH", "topY < plateY + plateH"],
  ['a partly drained plenum has no water line', 'reactor_vessel', "dc: 168, out: 382, plate: 11, line: 170", "dc: 168, out: 382, plate: 11, line: 250"],
  ['the guide tubes stand off their rods', 'reactor_vessel', "x: x + k * GT - 1.4, y: gtTop", "x: x + 9 + k * GT - 1.4, y: gtTop"],
  ['the guide tubes end under the support plate', 'reactor_vessel', "GT = 9, gtTop = 100", "GT = 9, gtTop = 168"],
  ['the lit tops of the shafts stand still', 'reactor_vessel', "moved(tops[i], (1 - w) * TOPS);", ""],
  ['the shaft leaves its rod', 'reactor_vessel', "moved(tops[i], (1 - w) * TOPS);", "moved(tops[i], -w * TOPS);"],
  ['the streams run through the steam', 'reactor_vessel', "R.wetClipRect.setAttribute('y', String(yIn));", ""],
  // the pipe's steam goes on into the vessel, the bowl and the pressurizer (2026-12-28)
  ['the bubbles end at the cold inlet again', 'reactor_vessel', "coldGo.set({ on: !!C && v > 0", "coldGo.set({ on: false"],
  ['the bubbles in the vessel run on their own beat', 'board_h', "run = M.off(rw)", "run = M.off(rw) + 9"],
  ['the bubbles in the vessel are smaller than the pipe\'s', 'board_h', "r = rw.r,", "r = rw.r * 0.6,"],
  ['a subcooled annulus does not condense them', 'reactor_vessel', "a + (1 - a) * (1 - S.smooth(0, reach, z))", "1"],
  ['they go as far at any flow', 'reactor_vessel', "Math.min(1, C ? C.speed || 0 : 0) : 10", "1 : 10"],
  ['the annulus\'s own steam is not asked', 'reactor_vessel', "var a = Math.min(1, dc / v)", "var a = 0"],
  ['subcooled water has bubbles on the far side', 'reactor_vessel', "return w.far ? a : a +", "return w.far ? 1 : a +"],
  ['the bubbles stay when the steam is gone', 'board_h', "if (!M) { hide(); return; }", "if (!M) return;"],
  ['a settled pipe\'s steam is carried down', 'board_h', "lie = 1 - ss(0.6, 0.95, M.strat)", "lie = 1"],
  ['a settled pipe lets no bubbles go', 'reactor_vessel', "rows: [0], mouth: mouth, rise: true", "rows: [], mouth: mouth, rise: true"],
  ['the layer of steam ends square', 'reactor_vessel', "put(R.nose, C && v > 0", "put(R.nose, false && v > 0"],
  ['water stops in the air at the lip', 'reactor_vessel', "var fall = C && C.moving && A.yDc > 312", "var fall = false"],
  ['water falls from a pipe that stands still', 'reactor_vessel', "var fall = C && C.moving && A.yDc > 312", "var fall = C && A.yDc > 312"],
  ['the classic board gets the bubbles too', 'board_h', "if (!(RD.BoardChoice && !RD.BoardChoice.classic) || !S.mixture)", "if (!S.mixture)"],
  ['the bubbles end at the mouths of the bowl', 'steam_generator', "G.set({ on: true, share: function (z) { return 1 -", "G.set({ on: true, share: function (z) { return 0 *"],
  ['the bubbles end at the mouth of the pressurizer', 'pressurizer', "surgeGo.set({ on: wet,", "surgeGo.set({ on: false,"],
  ['half a bubble is missing at a joint', 'std_pipe', "rw.past = d; whole", "rw.past = 0.01; whole"],
  ['the pipe is not cut at its end', 'std_pipe', "D.g.setAttribute('clip-path', 'url(#' + D.cutId + ')');", ""],
  ['the riser is drawn from its top', 'std_pipe', "if (large && !horiz &&", "if (false &&"],
  ['a pipe of no length throws', 'std_pipe', "if (pts.length < 2) return all;", ""],
  ['the mouths write at every wander', 'reactor_vessel', "if (w[a] !== q) {", "{"]
];
var blind = 0, caught = 0;
/* THE CONTROL: before and after its mutations each slice runs one that changes a comment alone. It has to come out blind, or the catches of that slice prove nothing (critic, 2026-12-28: 108 of 271 were "caught" with nothing changed) */
var CONTROLS = ['std_pipe', 'steam_generator', 'pressurizer', 'reactor_vessel', 'board_h', 'pump', 'condenser', 'pwr_board_wiring'];
function control(when) { var f = CONTROLS[+SLICE[1] % CONTROLS.length], m = ['CONTROL, a comment in ' + f + ', ' + when, f, /^/, '/* nothing */ '], red = mutate(m, true); console.log((red ? '  CONTROL RED  ' : '  control blind  ') + m[0] + (red ? '  (' + red.join('; ') + ')' : '')); }
if (SLICE) {
  control('before'); MUTS.forEach(function (m, i) { if (i % +SLICE[2] === +SLICE[1]) mutate(m); }); control('after');
  process.exit(0);
}
function mutate(m, quiet) {
  var src = FILES[m[1]] || SRCS[m[1]], s = src.replace(m[2], m[3]), red = 0, names = [];
  if (s === src) { blind++; console.log('  ANCHOR MISS  ' + m[0]); return; }
  (0, eval)(s); glow(); steamOn.kit = m[1] === 'std_pipe' ? s : null; suite.quick = !STEAMY[m[1]]; suite.vessel = /^(std_pipe|board_h|reactor_vessel|pwr_board_wiring)$/.test(m[1]); suite.mouths = /^(steam_generator|pressurizer)$/.test(m[1]); suite(function (n, ok) { if (!ok) { red++; names.push(n); } }); (0, eval)(src); (0, eval)(SRCS.std_pipe); glow();   // a fresh pipe kit: the used one holds every drawing made with it, 27 MB an injection, and the runner ran out of memory
  if (quiet) return red ? names : null; if (!red) blind++;
  console.log((red ? '  caught     ' : '  BLIND TO   ') + m[0] + (red ? '  (' + red + ' red)' : ''));
}
var controls = 0;
function slices(done) {
  var left = SLICES, i = 0; if (fail) return done();
  (function more() { if (i >= SLICES) return; var k = i++, out = ''; var c = require('child_process').spawn(process.execPath, [__filename, '--muts=' + k + '/' + SLICES], { stdio: ['ignore', 'pipe', 'inherit'] });
    c.stdout.on('data', function (d) { out += d; }); c.on('close', function (code) { process.stdout.write(out); caught += (out.match(/^ {2}caught /gm) || []).length; controls += (out.match(/^ {2}control blind /gm) || []).length; if (code) console.log('  slice ' + k + ' ended with ' + code); if (!--left) return done(); more(); });
    if (k < AT_ONCE - 1) more(); })();
}
slices(function () {
blind = fail ? 0 : MUTS.length - caught;   // what was not seen, missed its anchor or never ran
console.log('\n  largest picture change for one per cent of steam, mixed and settled (of 255):' + look.worst.split(' ').slice(0, 3).join(' '));
console.log('  ...in the pump, the bowl and the tubes, settling included: ' + steamIn.worst + '\n  share of the tubes visibly changed, at most (%): ' + steamIn.most + '\n  pump paler (+) or darker than its pipe, turning then settled, at 25 50 75 90 100 %: ' + steamIn.gap);
console.log('\n  pumps as placed:\n    ' + suite.table.join('\n    '));
console.log('\n  injection self-test: ' + (fail ? 'NOT RUN on a red clean pass' : (MUTS.length - blind) + '/' + MUTS.length + ' mutations caught') + (fail ? '' : ', ' + controls + '/' + 2 * SLICES + ' controls blind'));
console.log('  run_pwr2_board_art: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail || blind || controls !== 2 * SLICES ? 1 : 0);
});
