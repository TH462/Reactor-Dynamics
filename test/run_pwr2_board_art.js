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
var DIR = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components');
global.window = globalThis;
var RD = globalThis.RD = globalThis.RD || {};
var CSS = '';   // the last built component's injected stylesheet
global.document = { getElementById: function () { return null; }, createElement: function () { return {}; }, head: { appendChild: function (s) { CSS = s.textContent; } } };

function node(tag, attrs) {
  var n = { tag: tag, attrs: {}, style: { setProperty: function (k, v) { n.style[k] = v; } }, children: [] };
  Object.keys(attrs || {}).forEach(function (k) {
    if (k === 'style') Object.keys(attrs.style).forEach(function (s) { n.style[s] = attrs.style[s]; });
    else if (k === 'ref') { if (attrs.ref) attrs.ref(n); } else n.attrs[k] = attrs[k]; });
  n.setAttribute = function (k, v) { n.attrs[k] = String(v); };
  n.appendChild = function (c) { n.children.push(c); return c; };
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
RD.BoardH = { softGlow: function () { return { def: node('g'), paint: 'glow', setColor: function () {} }; } };

function build(name, cfg) {
  var u = 0, tc = function (ph, t) { return ph === 'empty' ? { bore: 'none', flow: 'none', empty: true } : { bore: ph + '@' + t, flow: ph + '~' + t }; };
  var kit = { SIZES: { small: 4, medium: 8, large: 12 }, FLUIDS: { steam: { bore: 'steamBore', flow: 'steamFlow' }, coldWater: { bore: 'cw', flow: 'cwf' }, coolWater: { bore: 'cw', flow: 'cwf' } },
    phaseTempColor: tc, setFlowSpeed: function () {}, flange: function () { return node('g'); }, pipe: function () { return h('g', null, h('line'), h('line'), h('line')); } };
  var c = RD.BoardComps[name].build(cfg || {}, { h: h, uid: function (p) { return p + (++u); }, onControl: function () {},
    StdPipe: { createKit: function () { return kit; }, watchScale: function () { return function () {}; }, phaseTempColor: tc } });
  c.all = []; (function walk(n) { c.all.push(n); n.children.forEach(walk); })(c.el);
  c.find = function (f) { return c.all.filter(f); };
  c.port = function (id) { return c.find(function (n) { return n.attrs['data-port'] === id; })[0]; };
  c.filled = function (v) { return c.find(function (n) { return n.attrs.fill === v; }).length; };
  return c;
}
var shown = function (n) { return n.style.display !== 'none'; };
var lum = function (hex) { return [1, 3, 5].reduce(function (a, i, k) { return a + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k]; }, 0); };
var streak = function (c) { return c.find(function (n) { return n.tag === 'line' && n.attrs.className === 'flow'; })[0]; };

function suite(ck) {
  /* ---- ports: pipes are routed off these; a moved one bends the pipe ---- */
  var PORTS = { 'Turbine and Generator': 'steam-in 314,115 left|exhaust-out 560,225 down', 'Cooling Tower': 'hot-in 238,101 left|cold-out 208,207 left',
    'Pump': 'suction 86,135 left|discharge 150,61 up', 'Valve': 'a 40,70 left|b 100,70 right', 'Valve Horizontal': 'a 41,70 left|b 99,70 right',
    'Valve Vertical': 'a 70,41 up|b 70,99 down', 'PORV': 'in 85,154 down|out 52,124 left', 'Atmospheric Dump': 'in 60,6 up',
    'Condenser': 'steam-in 506,185 up|steam-in-2 254,185 up|bypass-in 230,229 left|cw-return 530,239 right|cw-supply 530,285 right|condensate-out 455,362 down' };
  Object.keys(PORTS).forEach(function (n) {
    var got = build(n).find(function (e) { return e.attrs['data-port']; }).map(function (e) { return e.attrs['data-port'] + ' ' + e.attrs.cx + ',' + e.attrs.cy + ' ' + e.attrs['data-dir']; }).join('|');
    ck(n + ': ports where the pipes expect them', got === PORTS[n], got);
  });
  /* a blur is re-rasterised whenever anything invalidates its tile (#613); hidden hover rings and the ADV's plume cone are the standing exceptions */
  var blur = ['Turbine and Generator', 'Cooling Tower', 'Pump', 'Condenser'].filter(function (n) { return build(n).find(function (e) { return e.tag === 'feGaussianBlur'; }).length; });
  ck('no blur filter in the turbine, the tower, the pump or the condenser', !blur.length, blur.join());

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

  /* ---- tower ---- */
  var c = build('Cooling Tower');
  var plume = c.find(function (n) { return n.children[0] && n.children[0].attrs['class'] === 'ct-puff'; })[0], rain = c.find(function (n) { return n.attrs.strokeDasharray === '7 7'; });
  var tow = function (heat, cool) { c.update({ heatFrac: heat, coolingFlow: cool }); return { vapor: shown(plume), k: +(/scale\(([\d.]+)/.exec(plume.attrs.transform) || [])[1], d: +plume.children[0].attrs['fill-opacity'], rain: rain[0].attrs['class'], op: +rain[0].attrs.opacity }; };
  var hi = tow(1, 80), mid = tow(0.3, 80), idle = tow(0, 80), off = tow(0, 0);
  ck('tower: vapor grows and thickens with heat, none without it', hi.vapor && hi.k > mid.k && hi.d > mid.d && mid.vapor && !idle.vapor, JSON.stringify([hi, mid, idle]));
  ck('tower: water falls while circulating water runs, gone when it stops', idle.rain === 'rain' && idle.op > 0.4 && off.rain === '' && off.op === 0, JSON.stringify(off));

  /* ---- condenser (its level map, scale and NORM band are graded in the page by verify_board_playtest) ---- */
  var k = build('Condenser'), role = function (r) { return k.find(function (n) { return n.attrs['data-role'] === r; }); }, wtr = role('hotwell-water')[0];
  var dashes = k.find(function (n) { return n.tag === 'path' && n.attrs.strokeDasharray; }), line = k.find(function (n) { return n.tag === 'line'; })[0], drain = k.find(function (n) { return n.attrs.x === 447; })[1];
  var con = function (o) { k.update(Object.assign({ steamLoad: 100, hotwellLevel: 50, coolingFlow: 80, temp: 45 }, o)); return { run: dashes.filter(function (d) { return shown(d) && d.attrs['class'] === 'flow'; }).length, seen: dashes.filter(shown).length,
    cold: k.find(function (n) { return n.attrs.stroke === 'water@25'; }).length, warm: k.find(function (n) { return n.attrs.stroke === 'water@39'; }).length, h: +wtr.attrs.height, line: shown(line), drain: shown(drain) }; };
  var kOn = con({}), kOff = con({ coolingFlow: 0 }), kIdle = con({ steamLoad: 0 }), kDry = con({ hotwellLevel: 0 });
  ck('condenser: dashes run through both passes with cooling water, gone when it is lost', kOn.run === 2 && kOff.seen === 0, JSON.stringify([kOn, kOff]));
  ck('condenser: the pass going out is warmer than the pass coming in, by the load', kOn.cold === 1 && kOn.warm === 1 && kIdle.cold === 2 && kIdle.warm === 0, JSON.stringify([kOn, kIdle]));
  ck('condenser: empty shows no water, no water line and a dark outlet', kOn.h > 50 && kOn.line && kOn.drain && kDry.h === 0 && !kDry.line && !kDry.drain, JSON.stringify([kOn, kDry]));
  // the outline copies the drawing without its clip paths: nothing may reach past the shell, whose lower right corner steps in at x 494
  con({ hotwellLevel: 0 }); var wide = k.find(function (n) { return n.tag === 'rect' && n.attrs.clipPath && +n.attrs.x + +n.attrs.width > 494 && +n.attrs.y + +n.attrs.height > 305; }).length + (+wtr.attrs.x + wtr.attrs.width > 494 ? 1 : 0);
  // hardware over the hotwell's water line at the top of the normal band (58 %, y 278.2), or over the scale (x under 293)
  var low = k.find(function (n) { return n.tag === 'rect' && n.attrs.x > 243 && n.attrs.x + n.attrs.width < 482 && n.attrs.y < 278 && n.attrs.y + n.attrs.height > 278; }).length, tubeL = role('condenser-tube').map(function (n) { return n.attrs.d.match(/[\d.]+/g).map(Number); });
  ck('condenser: hardware stands clear of the scale and the normal band, contents inside the shell', !wide && !low && tubeL.length === 3 && tubeL.every(function (q) { return Math.min(q[0], q[2]) > 293 && q[1] + 3 < 278; }), wide + ' ' + low + ' ' + JSON.stringify(tubeL));

  con({ hotwellLevel: 85 }); var at = function (n) { return k.all.indexOf(n); }, tubesAll = k.find(function (n) { return n.tag === 'path' && n.attrs.d && /^M[\d.]+,[\d.]+ H[\d.]+$/.test(n.attrs.d); });
  ck('condenser: the water line lies on the water, and high water is drawn over the tubes', line.attrs.y1 === wtr.attrs.y && line.attrs.y2 === wtr.attrs.y && tubesAll.length === 6 && tubesAll.every(function (n) { return at(n) < at(wtr); }), [line.attrs.y1, line.attrs.y2, wtr.attrs.y, tubesAll.length].join(' '));
  // cooling water runs in (leftward) through the lower pass and out (rightward) through the upper one
  var runs = dashes.map(function (n) { var q = n.attrs.d.match(/[\d.]+/g).map(Number); return { dir: q[2] - q[0], y: q[1] }; }).sort(function (a, b) { return a.y - b.y; });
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
  // rcpSpin turns clockwise. The first vane stands at 12 o'clock, so a tip that trails lies left of the shaft (x < 150).
  var xs = vanes.children[0].attrs.d.match(/-?[\d.]+,/g).map(parseFloat);
  ck('pump: vane tips trail the rotation (backward-curved)', Math.min.apply(null, xs) < 135 && Math.max.apply(null, xs) < 155, xs.join(' '));

  var arcs = p.find(function (n) { return n.attrs['data-rcp-cav-arcs']; })[0], cav = function (on, run) { p.update({ running: run, speed: 1, temp: 20, cavitating: on, shake: 2 }); return shown(arcs) ? 1 : 0; };
  var cv = [cav(true, true), cav(false, true), cav(true, false)].join('');
  ck('pump: vibration marks while it cavitates, none when it does not or is stopped', cv === '100', cv);

  /* ---- ball valves ---- */
  ['Horizontal', 'Vertical'].forEach(function (o) {
    var v = build('Valve ' + o), F = 'water@20', open = o === 'Vertical' ? 90 : 0;
    var ball = v.find(function (n) { return /^rotate/.test(n.style.transform || ''); })[0];
    var st = function (f, flow, ph) { v.update({ openFrac: f, contents: ph || 'water', temp: 20, flow: flow }); return { n: v.filled(F), rot: parseFloat(ball.style.transform.slice(7)), dash: shown(streak(v)), act: v.port('b').attrs['data-active'] }; };
    var op = st(1, true), still = st(1, false), shut = st(0, false), dry = st(1, true, 'empty');
    ck(o + ' ball valve: open, the fluid colour runs through ball and walls; shut, it stops at a ball turned across', op.n === 2 && op.rot === open && op.act === '1' && shut.n === 1 && shut.rot === open + 90 && shut.act === '0', JSON.stringify([op, shut]));
    ck(o + ' ball valve: open with no flow still shows the fluid, an empty line shows none', still.n === 2 && dry.n === 0, JSON.stringify([still, dry]));
    ck(o + ' ball valve: dashes and live ports only while it passes flow', op.dash && op.act === '1' && !still.dash && still.act === '0' && !shut.dash && !dry.dash && dry.act === '0', JSON.stringify([op, still, shut, dry]));
  });

  /* ---- throttle valve: the gap under the gate IS the opening ---- */
  var g = build('Valve', { psize: 'medium' }), gate = g.find(function (n) { return n.tag === 'rect' && n.attrs.width === 16; })[0], FLOOR = 78, BORE = 16;
  var gap = function (f) { g.update({ openFrac: f, contents: 'steam', temp: 272, flow: f > 0 }); return +(FLOOR - (+gate.attrs.y + +gate.attrs.height)).toFixed(2); };
  var gaps = [0, 0.05, 0.5, 1].map(gap);
  ck('throttle valve: gate on the floor shut, half the bore at 50 %, clear of it at 100 %', gaps[0] === 0 && gaps[2] === BORE / 2 && gaps[3] === BORE, gaps.join(' '));
  ck('throttle valve: 5 % open still shows a gap (2 px at playing size)', gaps[1] >= 3 && gaps[1] < gaps[2], String(gaps[1]));

  var needle = g.find(function (n) { return n.tag === 'line' && n.style.transition; })[0], tip = function (f, flow, ph) { g.update({ openFrac: f, contents: ph || 'steam', temp: 272, flow: flow }); return Math.round(needle.attrs.x2); };
  var tips = [tip(0, false), tip(0.5, true), tip(1, true)];
  ck('throttle valve: the needle sweeps from left (shut) over the top to right (open)', tips[0] < 60 && tips[1] === 70 && tips[2] > 80, tips.join(' '));
  var th = function (f, flow, ph) { tip(f, flow, ph); return g.filled('steam@272') + (shown(streak(g)) ? 'd' : '') + g.port('b').attrs['data-active']; };
  var tv = [th(1, true), th(1, false), th(0, false), th(1, true, 'empty')].join(' ');
  ck('throttle valve: the bore holds the line\'s colour, dashes and live ports only while it passes flow, an empty line is dark', tv === '1d1 10 10 00', tv);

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
  a.update({ openFrac: 0, contents: 'steam', temp: 272 }); var a0 = a.filled('steam@272');
  a.update({ openFrac: 0.5, contents: 'steam', temp: 272 }); var a1 = a.filled('steam@272');
  ck('atmospheric dump: the riser takes the steam colour only while it is lifting', a0 === 0 && a1 === 1, a0 + ' / ' + a1);
}

var FILES = {}; ['turbine_generator', 'cooling_tower', 'pump', 'valve', 'valve_horizontal', 'valve_vertical', 'porv', 'atmospheric_dump', 'condenser'].forEach(function (f) {
  FILES[f] = fs.readFileSync(path.join(DIR, 'comp_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); (0, eval)(FILES[f]); });

var pass = 0, fail = 0;
suite(function (name, ok, note) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (ok || !note ? '' : '  -- ' + note)); });

var MUTS = [
  ['turbine steam ignores flow', 'turbine_generator', "(0.35 + frac * 0.65)", "(1)"],
  ['turbine steam never cleared', 'turbine_generator', "g.style.display = open ? '' : 'none'", "g.style.display = ''"],
  ['blades run at one speed', 'turbine_generator', "1.8 - spinCap * 1.5", "0.3"],
  ['a stopped turbine stays bright', 'turbine_generator', "spinning ? BLADE_ON : BLADE_OFF", "BLADE_ON"],
  ['the exhaust port moved', 'turbine_generator', "cx: 560, cy: 225", "cx: 560, cy: 235"],
  ['the vapor has one size', 'cooling_tower', "0.45 + 0.75 * Math.sqrt(evap)", "1"],
  ['water falls with no circulating water', 'cooling_tower', "(showFlow && coolOn)", "(showFlow)"],
  ['condenser dashes run with no cooling water', 'condenser', "var coolOn = coolingFlow > 2", "var coolOn = true"],
  ['condenser: both passes one temperature', 'condenser', "phaseTempColor('water', CW_IN + rise))", "phaseTempColor('water', CW_IN))"],
  ['an empty condenser keeps its water line and outlet', 'condenser', "level > 0 ? '' : 'none'", "''"],
  ['the tubes hang into the normal band', 'condenser', "[7.5, 17, 26.5]", "[15, 26, 37]"],
  ['the support plates hang into the normal band', 'condenser', "208, 6, 68, STEEL", "208, 6, 80, STEEL"],
  ['high water hides behind the tubes', 'condenser', "C.push(h('g', { key: 'contents'", "C.splice(2, 0, h('g', { key: 'contents'"],
  ['one end of the water line is stuck', 'condenser', "surfLine.setAttribute('y1', levelY);", ""],
  ['both passes run the same way', 'condenser', "warm = pass(1)", "warm = pass(-1)"],
  ['the exhaust opens into a black pocket', 'condenser', "'data-role': 'exhaust-inlet'", "'data-role': 'gone'"],
  ['a stopped pump keeps its bright wheel', 'pump', "on ? VANE_ON : VANE_OFF", "VANE_ON"],
  ['vanes lead the rotation', 'pump', "C138.8,116 131,110.4 128.7,108.7 C135.4,105.9 145.5,108.1 152.2,121.6", "C161.2,116 169,110.4 171.3,108.7 C164.6,105.9 154.5,108.1 147.8,121.6"],
  ['horizontal valve: open and still reads dark', 'valve_horizontal', "open && !isEmpty ? fl.bore : EMPTY", "wet ? fl.bore : EMPTY"],
  ['vertical valve: the ball does not turn', 'valve_vertical', "(open ? OPEN_ANG : OPEN_ANG + 90)", "OPEN_ANG"],
  ['throttle gate ignores the opening', 'valve', "Math.max(3, bore * openFrac)", "bore"],
  ['a cracked throttle valve reads shut', 'valve', "Math.max(3, bore * openFrac)", "bore * openFrac"],
  ['the relief outlet fills on position, not discharge', 'porv', "chamber.setAttribute('fill', flowing ?", "chamber.setAttribute('fill', open ?"],
  ['blades scroll upward', 'turbine_generator', "translateY(24px)", "translateY(-24px)"],
  ['blade gaps the colour of the blades', 'turbine_generator', "stroke: '#22303a'", "stroke: '#dfe7ec'"],
  ['a stopped rotor keeps the gaps outside its rows', 'turbine_generator', "spinning ? GAPS_ON : GAPS_OFF", "GAPS_ON"],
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
  ['the dump riser is always lit', 'atmospheric_dump', "open ? fl.bore : EMPTY", "fl.bore"]
];
var blind = 0;
if (!fail) MUTS.forEach(function (m) {
  var s = FILES[m[1]].replace(m[2], m[3]), red = 0;
  if (s === FILES[m[1]]) { blind++; console.log('  ANCHOR MISS  ' + m[0]); return; }
  (0, eval)(s); suite(function (n, ok) { if (!ok) red++; }); (0, eval)(FILES[m[1]]);
  if (!red) blind++;
  console.log((red ? '  caught     ' : '  BLIND TO   ') + m[0] + (red ? '  (' + red + ' red)' : ''));
});
console.log('\n  injection self-test: ' + (fail ? 'NOT RUN on a red clean pass' : (MUTS.length - blind) + '/' + MUTS.length + ' mutations caught'));
console.log('  run_pwr2_board_art: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail || blind ? 1 : 0);
