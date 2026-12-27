/* verify_board_names_ui.js: every control and reading a workstep, a "More information" text or an Instructor's message names is DRAWN on the board players have (no ?board=new), under exactly that name, on a desktop and on a
 * phone held upright. The words are read off the page, cold and at full power, with the TRIP BLOCKS list open; two lines of one name are put together where they stand under each other. A state the driver writes (RAMPING) may be out of
 * sight, a name may not. A key "on the X card", "under X" or "beside X" stands near an X; in the TRIP BLOCKS list, in the row of X; on a phone a walkthrough has the whole board, small, on a page that scrolls (free play's sheets are verify_phone_ui.js), so one is started there. run_board_names_old.js holds the same texts against the board's tables; the new board has verify_walkthrough_board_ui.js.
 * Each check again with a name broken in ui/board_words.js and with one broken on the page. */
'use strict';
var path = require('path'), O = require('./old_names.js'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (!ok && d ? '\n      ' + d.slice(0, 40).join('\n      ') : '')); }
/* every word drawn, with its place in units of the board; keys apart */
function look(v) {
  document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); var st = document.querySelector('.pwr-board-stage'), z = st.getBoundingClientRect().width / st.offsetWidth || 1, out = [];
  var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), x;
  while ((x = w.nextNode())) { var e = x.parentElement, t = x.nodeValue.replace(/\s+/g, ' ').trim(); if (!t || !/[A-Z\u0394]/.test(t) || e.closest('script, style, #instructorCard, #cklRun, .bd-pop-help, .scanline, #chatLog, .mission-overlay, .manual-overlay')) continue;
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue; if (!e.closest('.pwr-board-stage') && !/^Alarms$/i.test(t) && !e.closest('[class*="tb-"], .bd-pop')) continue; var bx = e.closest('.bd-pop, [class*="tb-"]') ? 'pop' : '';
    var r = document.createRange(); r.selectNodeContents(x); r = r.getBoundingClientRect(); if (!r.width) continue; if (getComputedStyle(e).textTransform === 'uppercase') t = t.toUpperCase();
    out.push({ t: t, x: (r.left + r.width / 2) / z, y: (r.top + r.height / 2) / z, l: r.left / z, h: r.height / z, key: !!e.closest('button'), v: v, bx: bx }); }
  return out;
}
async function read(b, view, swap, move) {
  var c = await b.newContext(view), p = await c.newPage(), W = [];
  for (var ic of ['cold_shutdown', 'hot_full_power']) { await p.goto(URL + ic); await p.waitForFunction('window.RD && RD.__dev && document.querySelector(".pwr-board-stage [data-item]")'); await p.waitForTimeout(1200);
    if (view.isMobile) { await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); }); await p.waitForFunction(function () { return !RD.PhoneView.active(); }); await p.waitForTimeout(800); }
    if (swap) await p.evaluate(function (s) { document.querySelectorAll('.pwr-board-stage *').forEach(function (e) { [].forEach.call(e.childNodes, function (n) { if (n.nodeType === 3 && n.nodeValue.trim() === s[0]) n.nodeValue = s[1]; }); }); }, swap);
    if (move) await p.evaluate(function (m) { document.querySelectorAll('.pwr-board-stage button').forEach(function (e) { if (e.textContent.trim() === m) e.style.transform = 'translate(520px, 260px)'; }); }, move);
    W = W.concat(await p.evaluate(look, ic));
    await p.evaluate(function () { var k = [].filter.call(document.querySelectorAll('.pwr-board-stage button'), function (e) { return /TRIP BLOCKS/.test(e.textContent); })[0]; if (k) k.click(); }); await p.waitForTimeout(400); W = W.concat(await p.evaluate(look, ic + ' blocks')); }
  await c.close(); var d = {}; W.forEach(function (a) { d[O.key(a.t)] = 1; W.forEach(function (b) { if (b.v === a.v && b.y > a.y + 4 && b.y - a.y < 28 && Math.abs(a.l - b.l) < 45) d[O.key(a.t + ' ' + b.t)] = 1; }); });
  return { words: W, dict: d };
}
function hold(RD, D, stat) {
  var o = { n: 0, bad: [], keys: 0, far: [], most: 0 }, seen = {};
  O.texts(RD).forEach(function (x) {
    O.runs(x[1]).forEach(function (r) { o.n++; var b = O.left(r, D.full); if (b.length && !seen[b + x[0]]) { seen[b + x[0]] = 1; o.bad.push('"' + b.join(' ') + '" in ' + x[0] + ': ' + x[1]); } });
    var re = /\b((?:[A-Z][A-Z\/]*[A-Z])|A\+B|A|B)(?: \d+ %)? (?:on|under|beside) (?:the )?([A-Z][A-Z -]*[A-Z])\b/g, m; while ((m = re.exec(x[1]))) { var K = m[1], N = m[2];
      var ks = D.words.filter(function (w) { return w.key && O.key(w.t).split(' ').slice(0, K.split(' ').length).join(' ') === K; }), ns = D.words.filter(function (w) { return O.key(w.t).indexOf(N) === 0 || N.indexOf(O.key(w.t)) === 0 && w.t.length > 3; }); if (!ks.length && stat[K]) continue;
      o.keys++; var d = Math.min.apply(null, [1e9].concat(ks.map(function (k) { return Math.min.apply(null, [1e9].concat(ns.map(function (n) { if (n.v !== k.v) return 1e9; if (k.bx === 'pop' && (Math.abs(k.y - n.y) < 12 || N === 'TRIP BLOCKS')) return 0; return Math.hypot((k.x - n.x) * 0.7, k.y - n.y); }))); }))); if (d <= 100) o.most = Math.max(o.most, Math.round(d)); if (d > 100 && o.far.indexOf(K + ' near ' + N + ': ' + Math.round(d)) < 0) o.far.push(K + ' near ' + N + ': ' + Math.round(d)); } });
  return o;
}
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), T = O.board(), stat = {}, RD = O.load(), D = {}; Object.keys(T).forEach(function (k) { if (k !== '_names' && T._names.indexOf(k) < 0) stat[k] = 1; });
  var full = function (d) { d.full = Object.assign({}, stat, d.dict); return d; }, W = 'ui/board_words.js', S = { 'desktop 1863x998': { viewport: { width: 1863, height: 998 } }, 'desktop 1366x768': { viewport: { width: 1366, height: 768 } }, 'phone 390x844': { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }, r;
  for (var z in S) { D = full(await read(b, S[z])); r = hold(RD, D, stat); if (process.argv.indexOf('--list') > 0) console.log(Object.keys(D.dict).join(' | '));
    ck(z + ': the board and the texts were read (' + D.words.length + ' words, ' + r.n + ' names, ' + r.keys + ' keys with a place)', D.words.length > 200 && r.n > 2400 && r.keys > 60);
    ck(z + ': every name in a text is drawn, letter for letter', !r.bad.length, r.bad); ck(z + ': a key stands near the name it is said to stand by (the farthest ' + r.most + ', 100 allowed)', !r.far.length, r.far);
    if (!/1366/.test(z)) { var e = {}; e[W] = [["'Steam gen. level': 'STEAM GENERATOR LEVEL'", "'Steam gen. level': 'STEAM VESSEL LEVEL'"]]; r = hold(O.load(e), D, stat); ck('   red when broken: ' + z + ', STEAM GENERATOR LEVEL has another name in the table', r.bad.some(function (x) { return /^"[^"]*VESSEL/.test(x); }), r.bad);
      r = hold(RD, full(await read(b, S[z], null, 'WITHDRAW')), stat); ck('   red when broken: ' + z + ', the WITHDRAW keys stand elsewhere on the board', r.far.some(function (x) { return /^WITHDRAW/.test(x); }), r.far);
      r = hold(RD, full(await read(b, S[z], ['HX SPLIT', 'HX FLOW'])), stat); ck('   red when broken: ' + z + ', HX SPLIT reads HX FLOW on the board', r.bad.some(function (x) { return /SPLIT/.test(x); }), r.bad); } }
  await b.close(); console.log('\n' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.stack); process.exit(1); });
