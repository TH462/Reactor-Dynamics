/* verify_board_wires_ui.js: on the new board a lit line joins the mode key in use to the number box it makes count (ui/board_wires.js), and on a phone a box's unit stands in its corner (owner, 2026-12-28).
 * STATE   green from AUTO, yellow from MANUAL, none from OFF, CLOSE, feed on AUTO, or the dump on AUTO while it holds the coolant's temperature; the box framed in the same colour, else unframed; a box nothing reads is gray.
 * ENDS    a lit line begins at its key's edge and ends at its box's; it lies on no key, no box and no letters between.  PLANT: a change the plant makes by itself moves the line.
 * UNIT    on a phone no unit touches its number, 4 figures typed; every box of every tab.  CLASSIC: the board of 1.12 has none of it.  Each with an injection.  Wide letters: NODE_OPTIONS="--require <repo>/test/wide_font.js" RD_WIDE_FONT=1 */
'use strict';
var path = require('path'), fs = require('fs'), pw = require('playwright'), UI = path.join(__dirname, '..', 'ui'), pass = 0, fail = 0;
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (ok || note == null ? '' : '\n        ' + JSON.stringify(note).slice(0, 900))); }
var H = 'set_heater', Y = 'set_spray';
/* [name, tab on the desktop, tab on the phone, commands, the lit lines key>box, the gray boxes among PSI dump adv] */
var PSI = 'imrsg8b7b9o', HB = 'imro96mj15p', YB = 'imro929i738', FB = 'imro8xhy2me', DB = 'ims31tq7mgc', AB = 'bdAdvSp';
var ST = [
  ['all on AUTO', 'coolant', 'primary', [], ['imro8zestdm>' + PSI + ' g', 'imro969lnex>' + PSI + ' g'], []],
  ['heaters by hand', 'coolant', 'primary', [{ action: H, power_pct: 40 }], ['imro8zestdm>' + PSI + ' g', 'imro96ei9hd>' + HB + ' y'], []],
  ['heaters and spray by hand', 'coolant', 'primary', [{ action: Y, pct: 10 }], ['imro900yzeq>' + YB + ' y', 'imro96ei9hd>' + HB + ' y'], [PSI]],
  ['both off', 'coolant', 'primary', [{ action: H, power_pct: 0 }, { action: Y, pct: 0 }], [], [PSI]],
  ['feed on AUTO', 'feed', 'secondary', [], [], null],
  ['feed by hand', 'feed', 'secondary', [{ action: 'set_feed_pump_speed', pct: 100 }], ['imrsgjuh7l0>' + FB + ' y'], null],
  ['steam to air on AUTO, the dump holding temperature', 'dump', 'secondary', [], ['bdAdvAuto>' + AB + ' g'], [DB]],
  ['dump and steam to air by hand', 'dump', 'secondary', [{ action: 'set_steam_dump', mode: 'manual', pct: 20 }, { action: 'set_adv', mode: 'manual', pct: 10 }], ['imrppquqg16>' + DB + ' y', 'bdAdvMan>' + AB + ' y'], []],
  ['the dump holding pressure', 'dump', 'secondary', [{ action: 'set_steam_dump', mode: 'pressure' }], ['imrppqg6mcc>' + DB + ' g', 'bdAdvMan>' + AB + ' y'], []],
  ['both closed', 'dump', 'secondary', [{ action: 'set_steam_dump', mode: 'closed' }, { action: 'set_adv', mode: 'closed' }], [], [DB, AB]]
];
async function open(b, w, h, cut, q) {
  var ph = w < 500, c = await b.newContext({ viewport: { width: w, height: h }, isMobile: ph, hasTouch: ph }), p = await c.newPage(); if (process.env.RD_WIDE_FONT) await require('./wide_font.js').add(p);
  if (cut) await p.route('**/' + cut[0], function (r) { var s = fs.readFileSync(path.join(UI, cut[0]), 'utf8'); if (s.indexOf(cut[1]) < 0) throw new Error('nothing to break: ' + cut[1]); r.fulfill({ body: (cut[3] ? s.split(cut[3]).join(cut[4]) : s).split(cut[1]).join(cut[2]), contentType: /css$/.test(cut[0]) ? 'text/css' : 'text/javascript' }); });
  await p.goto('file://' + path.join(UI, 'shell.html') + '?engine=pwr2&dev=1&init=hot_full_power' + (q == null ? '&board=new' : q)); await p.waitForTimeout(1200);
  await p.evaluate(function () { document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); var s = RD.__dev.service(); s.stop(); s.attentionStops = false; window.GO = function (t) { var e = s.simTime + t; s.running = true; while (s.simTime < e - 1e-6) s.advanceCycles(1); s.running = false; s._broadcast(s._assembleWithInstructor()); }; }); return p;
}
/* what is drawn: lines, their ends against key and box, what they lie on, frames, gray */
function look() {
  var o = { lit: [], ends: [], on: [], frames: {}, gray: [], dark: 0 }, R = function (e) { return e.getBoundingClientRect(); }, box = function (i) { return document.querySelector('[data-item="' + i + '"] .bd-num-frame'); };
  var hue = { 'rgb(111, 213, 154)': 'g', 'rgb(255, 209, 102)': 'y' }, G = (window.RD.BoardWires || {}).GROUPS || {};
  document.querySelectorAll('.bw-lines').forEach(function (v) { if (!R(v).width) return; var root = v.parentNode;
    v.querySelectorAll('path').forEach(function (p) { var k = hue[getComputedStyle(p).stroke]; if (!k) { o.dark++; return; } var id = p.getAttribute('data-k'), w = null; Object.keys(G).forEach(function (g) { G[g].forEach(function (x) { if (x[0] === id) w = x[1]; }); });
      var key = document.querySelector('[data-item="' + id + '"] .bd-btn'), f = box(w); if (!R(f).width) return; o.lit.push(id + '>' + w + ' ' + k); var n = p.getTotalLength(), m = p.getScreenCTM(), at = function (d) { var q = p.getPointAtLength(d).matrixTransform(m); return [q.x, q.y]; };
      var edge = function (q, r) { return Math.max(r.left - q[0], q[0] - r.right, r.top - q[1], q[1] - r.bottom, -Math.min(q[0] - r.left, r.right - q[0], q[1] - r.top, r.bottom - q[1])); }; var a = Math.abs(edge(at(0), R(key))), b = Math.abs(edge(at(n), R(f))); if (a > 1.5 || b > 1.5) o.ends.push([id, a, b]);
      var T = []; (function walk(e) { if (e === v) return; [].forEach.call(e.childNodes, function (c) { if (c.nodeType === 1) { if (c.getBoundingClientRect().width) walk(c); } else if (c.nodeType === 3 && c.nodeValue.trim()) { var g = document.createRange(); g.selectNodeContents(c); [].forEach.call(g.getClientRects(), function (r) { var i = (r.height - parseFloat(getComputedStyle(e).fontSize) * 0.74) / 2; T.push([c.nodeValue.trim(), r.left, r.top + i, r.right, r.bottom - i]); }); } }); })((function (e) { for (var p = e; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return e; })(root));   // every word that scrolls with the card, the neighbour cards' too
      root.querySelectorAll('.bd-btn, .bd-num-frame').forEach(function (e) { var r = R(e); if (r.width) var own = e === key || e === f ? 1 : -1; T.push([(e.closest('[data-item]') || e).getAttribute('data-item'), r.left + own, r.top + own, r.right - own, r.bottom - own]); });
      for (var d = 2; d < n - 1.5; d += 1) { var q = at(d); T.forEach(function (t) { if (q[0] > t[1] && q[0] < t[3] && q[1] > t[2] && q[1] < t[4] && o.on.indexOf(id + ' on ' + t[0]) < 0) o.on.push(id + ' on ' + t[0]); }); } }); });
  Object.keys(G).forEach(function (g) { G[g].forEach(function (x) { var f = box(x[1]); if (!f || !R(f).width) return; var c = getComputedStyle(f); o.frames[x[1]] = c.outlineStyle === 'none' ? '' : hue[c.outlineColor] || c.outlineColor; if (getComputedStyle(f.querySelector('input')).color === 'rgb(107, 125, 138)' && o.gray.indexOf(x[1]) < 0) o.gray.push(x[1]); }); });
  o.lit.sort(); return o;
}
async function run(b, w, h, cut, only) {   // every state in turn
  var p = await open(b, w, h, cut), bad = { state: [], ends: [], on: [] }, ph = w < 500, n = 0;
  for (var s of ST) { if (only && only.indexOf(s[0]) < 0 && !s[3].length) continue; await p.evaluate(function (a) { var t = document.querySelector('.cc-tab[data-tab="' + a[0] + '"]'); if (t && !document.querySelector('[data-item="' + a[2] + '"]').offsetWidth) t.click(); a[1].forEach(function (c) { RD.__dev.service().handleCommand(c); }); window.GO(0.5); }, [ph ? s[2] : s[1] === 'coolant' ? 'coolant' : 'steam', s[3], s[1] === 'coolant' ? PSI : s[1] === 'feed' ? FB : DB]); await p.waitForTimeout(250);
    var r = await p.evaluate(look), tab = s[1] === 'coolant' ? ['imro', 'imrsg8'] : s[1] === 'feed' ? [FB, 'imrsgj'] : ['bdAdv', 'imrppq', DB]; var mine = function (x) { return tab.some(function (t) { return x.indexOf(t) === 0; }); }, lit = r.lit.filter(mine), want = s[4].slice().sort(), fr = {}; want.forEach(function (x) { fr[/>(\S+)/.exec(x)[1]] = x.slice(-1); });
    var F = Object.keys(r.frames).filter(mine).filter(function (i) { return r.frames[i] !== (fr[i] || ''); }), g = s[5] && r.gray.filter(function (i) { return [PSI, DB, AB].indexOf(i) >= 0 && mine(i); }).sort().join() !== s[5].slice().sort().join(); n += lit.length;
    if (lit.join() !== want.join() || F.length || g) bad.state.push([s[0], lit, F, r.gray]); if (r.ends.length) bad.ends.push([s[0], r.ends]); if (r.on.length) bad.on.push([s[0], r.on]); }
  await p.context().close(); bad.n = n; return bad;
}
/* GitHub has Chromium alone: there the checks for Safari's engine run in Chromium, and the log says so. RD_NO_WEBKIT=1 tries it here */
async function safari(PW) { if (!process.env.RD_NO_WEBKIT && require('fs').existsSync(PW.webkit.executablePath())) return PW.webkit.launch(); console.log("SKIPPED  WebKit is not installed here: the checks named Safari's engine or webkit run in Chromium"); return PW.chromium.launch({ args: ['--mute-audio'] }); }
async function units(b, w, h, cut) {   // every box of every tab: the number's ink against the unit's
  var p = await open(b, w, h, cut), r = await p.evaluate(async function () { var o = [], n = 0, cv = document.createElement('canvas').getContext('2d');
    for (var t of document.querySelectorAll('.cc-tab')) { t.click(); await new Promise(function (f) { setTimeout(f, 80); }); document.querySelectorAll('.bp .bd-num-frame').forEach(function (f) { var i = f.querySelector('input'), u = f.querySelector('.bd-num-unit'); if (!f.offsetWidth || !u || !u.offsetWidth || !u.textContent.trim()) return; n++; var c = getComputedStyle(i), a = i.getBoundingClientRect(), q = u.getBoundingClientRect(), s = f.querySelector('.bd-num-steps').getBoundingClientRect(); cv.font = c.fontWeight + ' ' + c.fontSize + ' ' + c.fontFamily;
      var z = parseFloat(c.fontSize), wd = Math.max(cv.measureText(i.value).width, cv.measureText('2235').width), right = c.textAlign === 'center' ? (a.left + a.right + wd) / 2 : a.right - parseFloat(c.paddingRight), low = (a.top + a.bottom) / 2 + z * 0.37, id = f.closest('[data-item]').getAttribute('data-item'), top = q.top + (q.height - parseFloat(getComputedStyle(u).fontSize) * 0.74) / 2;
      if (right > q.left - 1 && low > top - 0.5) o.push([id, 'on the number', Math.round(right - q.left), Math.round(low - top)]); if (q.right > s.left + 0.5 || q.bottom > f.getBoundingClientRect().bottom + 0.5) o.push([id, 'over the edge']); }); } return { n: n, bad: o }; }); await p.context().close(); return r;
}
(async function () {
  var b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] });
  try {
    for (var v of [[1366, 768], [1863, 998], [390, 844], [320, 640]]) { var r = await run(b, v[0], v[1]), n = v.join('x') + ': '; ck(n + 'STATE the lit line, the frame and the gray of ten states, ' + r.n + ' lines', r.n >= 12 && !r.state.length, r.state); ck(n + 'ENDS every lit line begins at its key and ends at its box', !r.ends.length, r.ends); ck(n + 'ENDS no lit line lies on a key, a box or letters', !r.on.length, r.on); }
    /* PLANT: a safety injection, a loss of power and the like change a mode without a press. Here the control state itself is changed, no key and no command */
    var plant = async function (cut) { var p = await open(b, 1366, 768, cut), a = await p.evaluate(async function (src) { document.querySelector('.cc-tab[data-tab="coolant"]').click(); window.GO(0.5); await new Promise(function (g) { setTimeout(g, 300); }); var f = new Function('return (' + src + ')()'), one = f().lit.slice(), s = RD.__dev.service(), was = s._assembleWithInstructor; s._assembleWithInstructor = function () { var q = was.apply(s, arguments); q.control_state = Object.assign({}, q.control_state, { heater_auto: false, heater_power_pct: 0, heater_ask_pct: 0 }); return q; }; s._broadcast(s._assembleWithInstructor()); await new Promise(function (g) { setTimeout(g, 400); }); return [one, f().lit]; }, look.toString()); await p.context().close(); return a; }, ok = function (a) { return a[0].length === 2 && a[1].length === 1; };
    r = await plant(); ck('PLANT a mode the plant changes by itself takes its line away', ok(r), r);
    for (v of [[390, 844], [320, 640]]) { r = await units(b, v[0], v[1]); ck(v.join('x') + ': UNIT no unit touches its number or the arrows, ' + r.n + ' boxes', r.n >= 8 && !r.bad.length, r); }
    var p = await open(b, 1366, 768, null, '&board=classic'), q = await p.evaluate(function () { window.GO(0.5); return [!!window.RD.BoardWires, document.querySelectorAll('.bw-lines, .bw-g, .bw-y, .bw-off').length]; }); await p.context().close(); ck('CLASSIC the board of 1.12 has no line', !q[0] && !q[1], q);
    var J = 'board_wires.js';
    /* WORDS: the name of the card pushed down into the line's place, as another face or a second row does (owner, 2026-12-29: "some of the lines on the cards ... intersect words. for example the ATMOS DUMP"). In Safari's engine too */
    var wk = await safari(pw), down = async function (br, cut) { var p = await open(br, 1366, 768, cut), a = await p.evaluate(async function (src) { document.querySelector('.cc-tab[data-tab="steam"]').click(); window.GO(0.5); var w = document.createTreeWalker(document.querySelector('.cc-panel'), 4), n, hit = 0, f = new Function('return (' + src + ')()'), one; await new Promise(function (g) { setTimeout(g, 300); }); one = f().lit.join();
      while ((n = w.nextNode())) if (/ATMOS/.test(n.data) && n.parentNode.offsetWidth) { var e = n.parentNode, g = document.createRange(), l = document.querySelector('.bw-lines path[data-k="bdAdvAuto"]').getBoundingClientRect(), t; g.selectNodeContents(n); t = g.getBoundingClientRect(); e.style.transform = 'translateY(' + (l.top - (t.top + t.bottom) / 2) + 'px)'; hit++; } var s = RD.__dev.service(); s.handleCommand({ action: 'set_adv', mode: 'closed' }); window.GO(0.5); await new Promise(function (g) { setTimeout(g, 300); }); s.handleCommand({ action: 'set_adv', mode: 'auto' }); window.GO(0.5); await new Promise(function (g) { setTimeout(g, 300); }); var o = f(); return { hit: hit, before: one, on: o.on, ends: o.ends, lit: o.lit, frame: o.frames.bdAdvSp }; }, look.toString()); await p.context().close(); return a; }, fine = function (a) { return a.hit > 0 && /bdAdvAuto/.test(a.before) && !a.on.length && !a.ends.length && a.frame === 'g'; };
    for (v of [['chromium', b], ['webkit', wk]]) { r = await down(v[1]); ck('WORDS ' + v[0] + ': a line goes round the words of its card or is not drawn, the box keeps its colour', fine(r), r); }
    r = await down(b, [J, 'if (clear(d, txt, [3.5, 2.5, 1.5][i / 5 | 0])) return i < 10 ? d : d + \'v0\';', 'return d;']); await wk.close(); ck('INJECTED words are no obstacle: WORDS is red', r.hit > 0 && r.on.length > 0, r);
    r = await run(b, 1366, 768, [J, ", 'g', byPressure]", ", 'g']"]); ck('INJECTED the dump holding temperature lights its setting: STATE is red', r.state.length > 0, r.state);
    r = await run(b, 390, 844, [J, "'imro96mj15p', 'y'", "'imro96mj15p', 'g'"]); ck('INJECTED MANUAL in green: STATE is red', r.state.length > 0, r.state);
    r = await run(b, 1366, 768, ['board_ctl.css', '.cc-tile.bw-off', '.cc-tile.bw-none']); ck('INJECTED a box nothing reads keeps its colour: STATE is red', r.state.length > 0, r.state);
    r = await run(b, 1366, 768, [J, "'V' + g + 'H' + end + 'V' + y1", "'V' + g + 'H' + (end - 30)"]); ck('INJECTED a line that stops short of its box: ENDS is red', r.ends.length > 0, r.ends);
    r = await run(b, 320, 640, [J, 'if (free(X - 2,', 'if (true || free(X - 2,', 'if (clear(d, txt, [3.5, 2.5, 1.5][i / 5 | 0])) return i < 10 ? d : d + \'v0\';', 'return d;']); ck('INJECTED the near lane through a box: ENDS is red', r.on.length > 0, r.on);
    r = await plant([J, 'if (q.key === key) return;', 'if (q.key) return;']); ck('INJECTED the lines are drawn once: PLANT is red', !ok(r), r);
    r = await units(b, 390, 844, ['board_phone_cards.css', '.cc .bp .bd-num-frame .bd-num-unit { position: absolute; right: 85px; bottom: 1px;', '.cc .bp .bd-num-frame .bd-num-unit { position: absolute; right: 85px; bottom: 14px;']); ck('INJECTED the unit beside the number: UNIT is red', r.bad.length > 0, r);
  } finally { await b.close(); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
