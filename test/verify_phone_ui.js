/* verify_phone_ui.js: the PWR board on a phone held upright (ui/phone_view.js), real browser, emulated touch.
 * node test/verify_phone_ui.js              the gate
 * node test/verify_phone_ui.js --break=ID   the part that owns ID, with one defect put into the served source: ID's check must go red
 * node test/verify_phone_ui.js --injections every defect in turn; each must redden the check it names
 * PHONE_SHOTS=<dir> saves a picture of every plant state at every size */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var PV = 'ui/phone_view.js', PC = 'ui/phone_view.css', AP = 'ui/app.js';
var BREAKS = {   // name: [part, file, from, to, the check it must redden (default: the name)]
  home: ['controls', PV, "['imrsjy1m9g', 'imrsjy59pnu']", "['imrsjy1m9g']"],
  touch: ['controls', PC, '.pv-sheet .bd-btn { width: 100%; height: 46px;', '.pv-sheet .bd-btn { width: 100%; height: 30px;'],
  number: ['controls', PC, '.pv-sheet .bd-num-steps button { width: 44px !important;', '.pv-sheet .bd-num-steps button { width: 12px !important;'],
  type: ['typing', PV, 'if (fresh) all(i);', 'if (fresh) i.setSelectionRange(9, 9);'],
  set: ['typing', PV, "if (i && document.activeElement === i) i.dispatchEvent(", "if (i && document.activeElement === i) i.blur(); else if (i) i.dispatchEvent("],
  caret: ['typing', PV, 'setTimeout(function () { if (document.activeElement === i) i.select(); }, 0);', '', 'type'],
  oldcaret: ['typing', PV, 'setTimeout(function () { if (document.activeElement === i) i.select(); }, 0);', '', 'oldset'],
  oldset: ['typing', PV, "document.addEventListener('focusin', showSet);", ''],
  setkey: ['setkey', 'ui/diagram/board/pwr_board.js', "if (e.target.closest('button:enabled')) return;", ''],   // the defect of 2026-12-26: Set sent nothing in Safari
  slide: ['setkey', PV, "b.addEventListener('mousedown', function (e) { e.preventDefault(); });", "b.addEventListener('pointerdown', function () { b.click(); });"],   // sends at the press, not at the lift
  dead: ['setkey', PV, "b.addEventListener('mousedown', function (e)", "b.addEventListener('pointerdown', function (e)"],
  zones: ['setkey', 'ui/diagram/board/pwr_board.css', ' clip-path: var(--bd-zone, none);', '', 'covered'],   // arrow tap areas over the neighbours, as until 2026-12-26
  zonesgone: ['setkey', 'ui/diagram/board/pwr_board.js', "return \"path('\" + (d || 'M0 0Z') + \"')\";", "return \"path('M0 0Z')\";", 'covered'],
  message: ['typing', PC, '.app.pv .app-toast { top: 1px !important; bottom: auto !important;', '.app.pv .app-toast {'],
  opens: ['sheets', PC, 'left: 0 !important; top: 0 !important; height: 132px !important;', ''],
  trend: ['sheets', PC, 'position: relative !important; left: 0 !important; top: 0 !important;', 'position: relative !important;', 'opens'],
  margins: ['states', PV, 'x: 483, y: -152, w: 697', 'x: 497, y: -152, w: 673'],
  gap: ['states', PC, 'letter-spacing: -.02em; margin-left: 4px; }', '}'],
  keyboard: ['typing', PV, 'return on && window.innerWidth === builtW;', "var a = document.activeElement; return on && !!a && a.tagName === 'INPUT';"],
  sheet: ['sheets', PV, "el.sheet.classList.add('on');", ''],
  shift: ['sheets', PV, "wrap.style.transform = y > 0 ?", "wrap.style.transform = y > 1e9 ?"],
  inview: ['sheets', PV, "el.sheet.style.maxHeight = 'min(", "el.sheet.style.width = 'min("],
  hold: ['rods', 'ui/diagram/board/pwr_board_wiring.js', "onButtonUp: function () { endHoldRod(); }", 'onButtonUp: function () {}'],
  rotatehold: ['rods', PV, 'if (on) release();\n    if (obs)', 'if (obs)'],
  scram: ['running', PV, "var sc = tile('imrqr8ecji6');", "var sc = tile('bdRodMg');"],
  alarms: ['running', PV, "classList.toggle('pv-new', !!fresh)", "classList.toggle('pv-new', false)"],
  strobe: ['running', PV, 'if (node.nodeValue !== t) node.nodeValue = t;', 'if (node.nodeValue !== t) { node.parentNode.appendChild(document.createElement("s")).remove(); node.nodeValue = t; }'],
  chart: ['running', PC, '.app.pv.pv-p-chart .bottom-row { display: flex;', '.app.pv.pv-p-chart .bottomrow { display: flex;'],
  names: ['names', PC, '.app.pv .lane-value { min-width: 82px; }', ''],
  column: ['names', AP, 'active() ? 0.74 : 0.86;', 'active() ? 0.86 : 0.86;', 'names'],
  speed: ['running', PV, "put(el.speed.firstChild, c.rate + '×')", "if (c.rate > 1) put(el.speed.firstChild, c.rate + '×')"],
  words: ['running', AP, 'RD.PhoneView.active() ? IDLE_INSTR_PHONE_HTML : IDLE_INSTR_HTML', 'RD.PhoneView.active() ? IDLE_INSTR_HTML : IDLE_INSTR_HTML'],
  paused: ['paused', PC, 'html.pv-on .warp-tab, html.pv-on .paused-veil {', 'html.pv-on .warp-tab {'],
  rewind: ['paused', AP, 'if (RD.PhoneView) RD.PhoneView.tick(snap);', 'if (RD.PhoneView && !service.__pv) { service.__pv = 1; service.subscribe(RD.PhoneView.tick); }'],
  colour: ['paused', PV, 'READS.concat(CARDS, GAUGES).forEach(function (q) { q.c = null; });', ''],
  marks: ['paused', PV, "var c = cue ? CUE[cue[1]] : (o && o.color) || '';", "var c = (o && o.color) || '';", 'colour'],
  gred: ['paused', PV, 'g.v.style.color = getComputedStyle(g.src).color;', 'g.v.style.color = g.src.style.color;', 'colour'],
  overlap: ['states', PV, "'Pump', 958, 611", "'Pump', 740, 602"],
  scale: ['states', PV, "'', 1043, 284, 'c'", "'', 1043, 315, 'c'", 'drawing'],
  pipes: ['states', PV, "'Feed', 916, 113", "'Feed', 916, 132", 'drawing'],
  joined: ['states', PV, "['imsgti1p0rm', 912, 581, 661]", "['imsgti1p0rm', 912, 591, 661]"],
  tags: ['tags', PV, "return !!(s.instruments || {}).accumulators_discharging;", 'return false;'],
  noflow: ['noflow', PV, '.rhr_running === false ?', '.rhr_running === null ?'],
  windows: ['windows', PC, 'html.pv-on .manual-body { flex-direction: column; }', ''],
  thumb: ['windows', PC, 'html.pv-on .mission-modal .seg button { min-height: 44px;', 'html.pv-on .mission-modal .seg button { min-height: 24px;', 'windows'],
  zoom: ['windows', PC, 'html.pv-on .fb-note { font-size: 16px; }', '', 'windows'],
  tickbox: ['windows', PC, '.fb-attach:not([hidden]) {', '.fb-attach {', 'windows'],
  wide: ['windows', PC, 'html.pv-on .manual-head .btn, html.pv-on .mission-head .btn { white-space: nowrap; }', 'html.pv-on .mission-modal .btn { white-space: nowrap; }', 'windows'],
  chapter: ['windows', AP, 'nav.scrollLeft = cur.offsetLeft', 'nav.scrollLeft = 0 * cur.offsetLeft', 'windows'],
  guided: ['guided', PV, '|| hook.guided()', ''],
  simple: ['others', AP, "return ui.plant === 'pwr' && activePwrBoard() === RD.PwrBoard;", "return ui.plant === 'pwr';"],
  text: ['guided', PV, 'left0 = !on && (left0 || was);', 'left0 = false;'],
  top: ['guided', AP, "$('instrLog').scrollTop = 0; },", '; },', 'text'],
  textsize: ['bigtext', PC, '  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;', '  '],
  wideset: ['others', PV, "var OLD = '(max-width: 700px) and (pointer: coarse)'", "var OLD = '(pointer: coarse)'", 'desktop'],
  desktop: ['others', PV, "if (!window.matchMedia('(max-width: 700px)').matches) return false;", '']
};
['walkthrough', 'scenario', 'opener', 'start'].forEach(function (k) {   // each kind alone must bring the older layout
  BREAKS['g_' + k] = ['guided', AP, k === 'walkthrough' ? 'ins.free_play === false || ins.checklist ||' : k === 'start' ? '(startDef(latest) && !startHidden(latest))' : '!!(ui.scenario || ui.follow || lessonOn() || ins.free_play === false || ins.checklist || ins.scenario_id ||',
    k === 'walkthrough' ? '' : k === 'start' ? 'false' : '!!(ui.follow || lessonOn() || ins.checklist ||', 'guided'];
});
var arg = process.argv.slice(2).join(' '), brk = (/--break=(\w+)/.exec(arg) || [])[1];
if (/--injections/.test(arg)) {
  var bad = 0; Object.keys(BREAKS).forEach(function (k) {
    var r = require('child_process').spawnSync(process.execPath, [__filename, '--break=' + k], { encoding: 'utf8' });
    var red = new RegExp('FAIL ' + (BREAKS[k][4] || k) + ':').test(r.stdout); if (!red) bad++;
    console.log((red ? 'red as it should be  ' : 'NOT NOTICED          ') + k + (red ? '' : '\n' + r.stdout + r.stderr));
  }); process.exit(bad ? 1 : 0);
}
var pass = 0, fail = 0;
function ok(id, good, what) { if (good) pass++; else fail++; console.log((good ? 'PASS ' : 'FAIL ') + id + ': ' + what); }
var MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
var srv = http.createServer(function (q, a) {
  var f = decodeURIComponent(q.url.split('?')[0]).slice(1), full = path.join(ROOT, f);
  if (full.indexOf(ROOT) !== 0 || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { a.writeHead(404); return a.end(); }
  var body = fs.readFileSync(full), b = brk && BREAKS[brk];
  if (b && b[1] === f) { var t = String(body); if (t.indexOf(b[2]) < 0) { console.log('BREAK TEXT NOT FOUND ' + brk); process.exit(2); } body = t.split(b[2]).join(b[3]); }
  a.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); a.end(body);
});

/* ---- what the page is asked */
function measure() {   // legible, on screen, no label on a label
  var T = [].slice.call(document.querySelectorAll('.pv-read,.pv-card,.pv-g,.pv-tag,.pv-time,.pv-bar button,.pv-top button')), out = [];
  function n(e) { return e.textContent.slice(0, 20); }
  T.forEach(function (e, i) {
    var a = e.getBoundingClientRect(); if (a.left < 0 || a.right > innerWidth + .5 || a.bottom > innerHeight + .5) out.push('off screen ' + n(e));
    if (e.scrollWidth > e.clientWidth + 1) out.push('clipped ' + n(e));
    [].forEach.call(e.querySelectorAll('i,b,u,.pv-note'), function (t) { if (t.scrollWidth > t.clientWidth + 1 && t.classList.contains('pv-note')) out.push('clipped ' + n(t)); var f = parseFloat(getComputedStyle(t).fontSize); if (f < (t.tagName === 'B' ? 14 : 11.5)) out.push('small ' + n(e) + ' ' + f); });
    T.slice(i + 1).forEach(function (o) { var q = o.getBoundingClientRect(); if (Math.min(a.right, q.right) - Math.max(a.left, q.left) > 1 && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 1.5) out.push(n(e) + ' over ' + n(o)); });
  }); return out;
}
function drawing() {   // no label on the drawing's own text, level scales or pipes; the steam generator's reading inside its walls
  var st = document.querySelector('.pwr-board-stage'), out = [], D = [], seen = 0;
  [].forEach.call(st.querySelectorAll('[data-item] text'), function (t) {
    if (!t.textContent.trim() || t.closest('.pv-sheet')) return; var g = t.parentNode, tile = t.closest('[data-item]').getBoundingClientRect(), r = g.getBoundingClientRect();
    D.push([t.textContent, t.getBoundingClientRect()]); if (g.querySelector('line') && r.width < tile.width * .5) D.push(['scale of ' + t.closest('[data-item]').dataset.item, r]);
  });
  [].forEach.call(document.querySelectorAll('.pv-line'), function (l) { D.push(['supply pipe', l.getBoundingClientRect(), 1]); });
  [].forEach.call(st.querySelectorAll(':scope > svg polyline'), function (p) {
    var w = parseFloat(p.getAttribute('stroke-width')); if (!(w >= 7) || p.getTotalLength() < 12) return; seen++;
    var m = p.getScreenCTM(), L = p.getTotalLength(), h = w * m.a / 2;
    for (var d = 0; d <= L; d += 4) { var q = p.getPointAtLength(d).matrixTransform(m); D.push(['pipe', { left: q.x - h, right: q.x + h, top: q.y - h, bottom: q.y + h }]); }
  });
  if (seen < 10 || D.length < 100) out.push('the drawing was not read (' + seen + ' pipes)');
  [].forEach.call(document.querySelectorAll('.pv-read,.pv-card,.pv-tag'), function (e) {
    (e.classList.contains('pv-card') ? [e] : [].slice.call(e.children)).forEach(function (c) {   // each word where it stands, not the box round two lines
      var g = document.createRange(); g.selectNodeContents(c); var a = c === e ? c.getBoundingClientRect() : g.getBoundingClientRect(), hit = D.filter(function (x) { var q = x[1]; if (x[2] && c === e) return false; return Math.min(a.right, q.right) - Math.max(a.left, q.left) > 1 && Math.min(a.bottom - 1.5, q.bottom) - Math.max(a.top + 1.5, q.top) > 1; })[0];
      if (hit) out.push(e.textContent + ' on ' + hit[0]);
    });
  });
  var sg = st.querySelector('[data-item="steamGenerator"]').getBoundingClientRect(), t = [].filter.call(document.querySelectorAll('.pv-read.pv-c'), function (e) { return true; });
  t.forEach(function (e) { var r = e.getBoundingClientRect(); if (r.left < sg.left + sg.width * .1 || r.right > sg.right - sg.width * .1) out.push(e.textContent + ' over the wall'); });
  return out;
}
function joined() {   // each supply pipe touches the loop pipe above it and its card below it
  var st = document.querySelector('.pwr-board-stage'), P = [], out = [];
  [].forEach.call(st.querySelectorAll(':scope > svg polyline'), function (p) { var w = parseFloat(p.getAttribute('stroke-width')); if (!(w >= 7)) return; var m = p.getScreenCTM(), L = p.getTotalLength(); for (var d = 0; d <= L; d += 1) { var q = p.getPointAtLength(d).matrixTransform(m); P.push([q.x, q.y, w * m.a / 2]); } });
  [].forEach.call(document.querySelectorAll('.pv-line'), function (l, i) {
    var r = l.getBoundingClientRect(), x = r.left + r.width / 2;
    var gap = Math.min.apply(null, P.filter(function (q) { return Math.abs(q[0] - x) < 2 && q[1] < r.top + 3; }).map(function (q) { return r.top - q[1] - q[2]; }));
    var c = document.querySelectorAll('.pv-card')[4 + i].getBoundingClientRect(); if (!(gap < 1.5)) out.push('pipe ' + i + ' stops ' + gap.toFixed(1) + ' px short'); if (Math.abs(c.top - r.bottom) > 1.5) out.push('pipe ' + i + ' is off its card');
  }); return out;
}
function same() {   // the phone's figures against the board's own tiles and driver, text and colour, and the clock
  var out = [], IDS = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'], cols = {};
  [].forEach.call(document.querySelectorAll('.pv-g'), function (g, i) {
    var b = g.querySelector('b'), src = document.querySelector('.pwr-board-stage [data-item="' + IDS[i] + '"] .bd-ip-val, .pv-sheet [data-item="' + IDS[i] + '"] .bd-ip-val'), c = getComputedStyle(b).color;
    if (b.textContent !== src.textContent) out.push(b.textContent + ' for ' + src.textContent); if (c !== getComputedStyle(src).color) out.push(b.textContent + ' ' + c + ' for ' + getComputedStyle(src).color); cols[c] = 1;
  });
  var s = RD.PwrBoard.lastSnapshot(), hot = RD.PwrBoardDriver.valueFor({ id: 'imrr4fnxhlc' }, s), h = document.querySelectorAll('.pv-read')[2];
  if (h.querySelector('b').textContent.indexOf(hot.text) !== 0) out.push('Hot ' + h.textContent + ' for ' + hot.text);
  if (document.querySelector('.pv-clock').textContent !== document.getElementById('clock').textContent) out.push('clock ' + document.querySelector('.pv-clock').textContent + ' for ' + document.getElementById('clock').textContent);
  /* every figure on the diagram whose tile the board has marked as past its alarm takes the mark's colour */
  var CUE = { caution: 'rgb(255, 209, 102)', alarm: 'rgb(255, 106, 77)' }, marks = 0;
  [['Relief', 'imrsgch20pv'], ['Hot', 'imrr4fnxhlc'], ['Cold', 'imrr4g29a7c'], ['Flow', 'imsgteavgid'], ['Vacuum', 'ims3xp168iy'], ['Containment', 'bdCtmtPress'], ['Startup', 'imro6qsncb9'], ['Aux feed', 'imrmstovyli'], ['Boron', 'ims2jva1ff5'], ['Feed', 'imrsgkz4lq0'], ['Heaters', 'ims5gprvl7n']].forEach(function (q) {
    var t = document.querySelector('.pv-sheet [data-item="' + q[1] + '"]'), m = t && /ro-alarm-(caution|alarm)/.exec(t.className), e = [].filter.call(document.querySelectorAll('.pv-read,.pv-card'), function (x) { var i = x.querySelector('i'); return i && i.textContent === q[0]; })[0];
    if (!t || !e) out.push(q[0] + ' not found'); else if (m) { marks++; if (getComputedStyle(e.querySelector('b')).color !== CUE[m[1]]) out.push(q[0] + ' is not ' + m[1]); }
  });
  /* a line starts at its own reading and ends on the part, over no other reading or card (owner, 2026-12-24) */
  var B = function (e) { return e.getBoundingClientRect(); }, box = [].slice.call(document.querySelectorAll('.pv-read,.pv-card')), L = document.querySelectorAll('.pv-leads polyline'), C = document.querySelectorAll('.pv-leads circle');
  if (L.length < 15) out.push(L.length + ' lines');
  [].forEach.call(L, function (l, i) {
    var R = document.querySelector('.pv-read[data-of="' + l.getAttribute('data-of') + '"]'), a = B(l), d = B(C[i]), x = d.left + d.width / 2, y = d.top + d.height / 2, n = R ? R.textContent : l.getAttribute('data-of');
    if (!R) { out.push('no reading for ' + n); return; } var r = B(R), near = Math.max(r.left - a.right, a.left - r.right, r.top - a.bottom, a.top - r.bottom);
    if (near > 9) out.push(n + ' line starts ' + near.toFixed(0) + ' px off');
    box.forEach(function (o) { var q = B(o); if (o !== R && q.width && x > q.left && x < q.right && y > q.top && y < q.bottom) out.push(n + ' line ends on ' + o.textContent); });
    var part = l.getAttribute('data-part'), e = part && document.querySelector('.pwr-board-stage [data-item="' + part + '"] svg'); if (!part) return; if (!e) { out.push(n + ' has no drawing ' + part); return; }
    var t = B(e), f = (y - t.top) / t.height; if (x < t.left || x > t.right || y < t.top - 3 || y > t.bottom + 3 || (/Spray/.test(n) && f > 0.25) || (/Heaters/.test(n) && f < 0.6)) out.push(n + ' line ends off its part, ' + f.toFixed(2));
  });
  return { marks: marks, bad: out, colours: Object.keys(cols).length, press: document.querySelectorAll('.pv-g b')[3].textContent };
}
function over() {   // 49 points of every control's own box: what a finger meets there; then the arrows' tap areas outside every other box
  var st = document.querySelector('.pwr-board-stage'), bad = [], C = [].filter.call(st.querySelectorAll('button,.bd-num-frame'), function (e) { return e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; });
  var name = function (e) { return e.closest('[data-item]').getAttribute('data-item') + ' ' + (e.textContent.trim() || 'box'); }, own = function (e) { return e.closest('.bd-num-frame') || e; };
  C.forEach(function (e) {
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); var r = e.getBoundingClientRect(), n = 0, by = '';
    for (var i = 0; i < 49; i++) { var h = document.elementFromPoint(r.left + r.width * (i % 7 + .5) / 7, r.top + r.height * (Math.floor(i / 7) + .5) / 7), k = h && h.closest('button,.bd-num-frame'); if (k && own(k) !== own(e)) { n++; by = name(k); } }
    if (n) bad.push(name(e) + ' under ' + by + ' at ' + n + ' of 49 points');
  });
  C.filter(function (e) { return e.closest('.bd-num-steps'); }).forEach(function (e) {
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); var r = e.getBoundingClientRect(), up = e.parentNode.firstChild === e, B = C.filter(function (c) { return own(c) === c; }).map(function (c) { return c.getBoundingClientRect(); }), n = 0, miss = 0;
    for (var x = 1; x < 24; x += 2) for (var y = 1; y < 24; y += 2) { var X = r.left + x, Y = up ? r.bottom - y : r.top + y; if (B.some(function (q) { return X > q.left - 1 && X < q.right + 1 && Y > q.top - 1 && Y < q.bottom + 1; })) continue; var h = document.elementFromPoint(X, Y); if (!h || !st.contains(h)) continue; n++; if (!h.closest('.bd-num-steps')) miss++; }
    if (miss > n * .5) bad.push(name(e) + ' lost ' + miss + ' of ' + n + ' points of its tap area');   // a caption drawn over a zone takes some of it, as it always did
  });
  return { n: C.length, bad: bad };
}
(async function () {
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  var url = 'http://127.0.0.1:' + srv.address().port + '/ui/shell.html?dev=1&engine=';
  var browser = await require('playwright').chromium.launch({ headless: true }), errs = [];
  async function open(w, h, phone, engine) {
    var c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: !!phone, hasTouch: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { errs.push(e.message); }); p.setDefaultTimeout(5000);
    await p.goto(url + (engine || 'pwr2')); await p.waitForFunction(function () { return window.RD && RD.__dev && document.querySelector('#viewArea > *'); }, null, { timeout: 30000 }); await p.waitForTimeout(1000);
    await p.evaluate(function () { var m = document.getElementById('missionClose'); if (m) m.click(); }); await p.waitForTimeout(300);
    p.W = function (ms) { return p.waitForTimeout(ms); }; p.cdp = await c.newCDPSession(p); return p;
  }
  function cmd(p, c) { return p.evaluate(function (c) { return RD.__dev.service().handleCommand(c); }, c); }
  function fresh(p, k) { return p.evaluate(function (k) { RD.__dev.switchEngine('pwr2', k || 'hot_full_power'); }, k); }
  function rods(p) { return p.evaluate(function () { return RD.__dev.service().assembleSnapshot().control_state.rod_groups.filter(function (g) { return (g.id || g.group_id) === 'control_rods'; })[0].steps; }); }
  function key(p, t) { return p.locator('.pv-bar .pv-key', { hasText: t }).tap(); }
  function zone(p, t) { return p.locator('.pv-zone[aria-label="' + t + '"]').tap(); }
  function sheet(p, k) { return p.evaluate(function (k) { if (k) RD.PhoneView.openSheet(k); else RD.PhoneView.closeSheet(); }, k); }
  /* n turns of 0.4 s at 60x, and on a slow machine as many more as the plant needs for 20 plant-seconds a turn (CI run 51548500233: the leak had not got far enough) */
  async function fast(p, n) {
    var T = function () { return p.evaluate(function () { return RD.PwrBoard.lastSnapshot().metadata.sim_time; }); }, t0 = await T();
    for (var j = 0; j < n || (j < n * 15 && await T() - t0 < n * 20); j++) { await p.evaluate(function () { document.querySelector('[data-speed="60"]').click(); }); await p.W(400); }
  }
  function on(p) { return p.evaluate(function () { return RD.PhoneView.active() && !!document.querySelector('.pv-top'); }); }
  async function touch(p, sel) {
    var b = await p.evaluate(function (q) { var r = document.querySelector(q).getBoundingClientRect(); return [r.left + 20, r.top + 20]; }, sel);
    await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b[0], y: b[1] }] });
  }
  function lift(p) { return p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }

  function save(p) { return p.evaluate(function () { [].filter.call(document.querySelectorAll('#settingsOverlay button'), function (x) { return x.textContent.trim() === 'Save'; })[0].click(); }); }
  function covered(p) { return p.evaluate(function () {   // what the message on the screen stands on
    var t = document.getElementById('appToast'); if (!t || !t.classList.contains('show')) return ['no message']; var r = t.getBoundingClientRect();
    return [].filter.call(document.querySelectorAll('.pv-card,.pv-read,.pv-g,.pv-time,.pv-top button,.pv-bar button'), function (c) { var q = c.getBoundingClientRect(); return q.width && Math.min(q.right, r.right) > Math.max(q.left, r.left) && Math.min(q.bottom, r.bottom) > Math.max(q.top, r.top); }).map(function (c) { return c.textContent; });
  }); }
  async function menu(p, mode, sel) {   // the player's way in
    await p.locator('.pv-top [aria-label=Menu]').tap(); await p.W(300); await p.locator('#mainMenuBtn').tap(); await p.W(500);
    await p.locator('#missionOverlay [data-mmode="' + mode + '"]').first().tap(); await p.W(400); await p.locator('#missionOverlay ' + sel).first().tap(); await p.W(1300);
    if (await p.locator('#missionOverlay [data-mconfirm-go]').count()) { await p.locator('#missionOverlay [data-mconfirm-go]').first().tap(); await p.W(1300); }
  }

  var PARTS = {
    controls: async function () {
      var p = await open(360, 640, true), h = await p.evaluate(function () { return RD.PhoneView.homes(); }), lost = Object.keys(h).filter(function (k) { return !h[k]; });
      ok('home', lost.length === 0 && Object.keys(h).length >= 60, 'every desktop control has a sheet (' + Object.keys(h).length + ' controls; without one: ' + (lost.join(' ') || 'none') + ')');
      var S = await p.evaluate(function () {
        var out = { small: [], num: [], n: 0, boxes: 0 };
        RD.PhoneView.sheets().forEach(function (k) {
          RD.PhoneView.openSheet(k); var sh = document.querySelector('.pv-sheet').getBoundingClientRect();
          [].forEach.call(document.querySelectorAll('.pv-group:not([hidden]) button, .pv-group:not([hidden]) input'), function (b) {
            var r = b.getBoundingClientRect(); if (!r.width) return; out.n++;
            if (b.tagName === 'INPUT') { out.boxes++; if (r.width < 60 || b.scrollWidth > b.clientWidth + 1) out.num.push(k + ' box ' + Math.round(r.width)); if (!b.closest('.bd-num-frame').querySelector('.pv-set')) out.num.push(k + ' no Set'); }
            else if (b.closest('.bd-num-frame')) { if (r.width < 43.5 || r.height < 43) out.num.push(k + ' ' + b.textContent); }
            else if (r.height < 44) out.small.push(k + ' ' + b.textContent);
            if (r.left < sh.left || r.right > sh.right + .5) out.small.push(k + ' wide ' + b.textContent);
          });
        }); RD.PhoneView.closeSheet(); return out;
      });
      ok('touch', S.n > 60 && !S.small.length, S.n + ' controls in sheets, 44 px or more: ' + (S.small.join('; ') || 'all'));
      ok('number', S.boxes >= 12 && !S.num.length, S.boxes + ' number boxes, arrows and Set 44 px or more: ' + (S.num.join('; ') || 'all')); await p.context().close();
    },
    typing: async function () {
      var p = await open(393, 760, true), box = '[data-item="imrsg8b7b9o"]';
      /* Safari's engine puts the caret back when a tap ends (MEASURED in WebKit 2026-12-24: 700 became 700613). Chromium does not, so the page is made to. */
      await p.evaluate(function () { document.addEventListener('click', function (e) { if (e.target.tagName === 'INPUT') e.target.setSelectionRange(0, 0); }); });
      await sheet(p, 'pressurizer'); await p.W(300); await p.locator(box + ' input').tap(); await p.W(200); await p.keyboard.type('2200'); var typed = await p.locator(box + ' input').inputValue();
      await p.locator(box + ' .pv-set').tap(); await p.W(900); var back = await p.locator(box + ' input').inputValue();
      ok('type', typed === '2200' && back === '2200', 'a tap selects the old number: typed 2200, the box reads ' + typed + ', after Set ' + back);
      var bor = '[data-item="imrpq29jo7t"]'; await sheet(p, 'boron'); await p.W(300); await p.locator(bor + ' input').tap(); await p.W(150); await p.keyboard.type('700'); await p.locator(bor + ' .pv-set').tap(); await p.W(900);
      var b1 = await p.locator(bor + ' input').inputValue(); await p.locator(bor + ' input').tap(); await p.W(150); await p.keyboard.type('92'); await p.evaluate(function () { document.activeElement.blur(); }); await p.W(900); var b2 = await p.locator(bor + ' input').inputValue();
      ok('set', b1 === '700' && b2 === '700', 'boron: Set sends 700 (' + b1 + '); 92 left without Set is dropped (' + b2 + ')');
      await sheet(p, 'pressurizer'); await p.locator(box + ' input').tap(); await p.setViewportSize({ width: 393, height: 330 }); await p.W(500); await p.evaluate(function () { document.activeElement.blur(); }); await p.W(700);
      var k = await p.evaluate(function () { return [RD.PhoneView.active(), RD.PhoneView.open()]; }); ok('keyboard', k[0] && k[1] === 'pressurizer', 'a page made shorter by the keyboard keeps its layout and its sheet (' + k + ')');
      await p.setViewportSize({ width: 393, height: 760 }); await sheet(p); await p.W(400); await save(p); await p.W(400); var cv = await covered(p);
      await p.setViewportSize({ width: 360, height: 640 }); await p.W(500); await save(p); await p.W(400); cv = cv.concat(await covered(p));
      ok('message', !cv.length, '"State saved" covers no reading, card or key at 393x760 and 360x640: ' + (cv.join('; ') || 'none')); await p.setViewportSize({ width: 393, height: 760 }); await p.W(500);
      await menu(p, 'walkthroughs', '[data-wtstart="pwr_lower_power"]'); var i = p.locator(bor + ' input'); await i.scrollIntoViewIfNeeded(); await i.tap(); await p.W(150); await p.keyboard.type('700'); await p.W(100);
      var st = await p.evaluate(function (q) { var s = document.querySelector('.pwr-board-wrap .pv-set'), f = document.querySelector(q + ' .bd-num-frame').getBoundingClientRect(); if (!s) return null; var r = s.getBoundingClientRect(); return { size: Math.min(r.width, r.height), away: Math.max(r.left - f.right, f.left - r.right), dy: Math.abs((r.top + r.bottom - f.top - f.bottom) / 2) }; }, bor), o1 = '', o2 = '', left = -1;
      if (st) { await p.locator('.pwr-board-wrap .pv-set').tap(); await p.W(900); o1 = await i.inputValue(); left = await p.locator('.pwr-board-wrap .pv-set').count(); await i.tap(); await p.W(150); await p.keyboard.type('92'); await p.evaluate(function () { document.activeElement.blur(); }); await p.W(900); o2 = await i.inputValue(); }
      ok('oldset', !!st && st.size >= 44 && st.away >= 0 && st.away < 12 && st.dy < 25 && o1 === '700' && o2 === '700' && left === 0, 'the older small board: a Set key stands beside the box being typed in (' + JSON.stringify(st) + '), sends 700 (' + o1 + ') and goes; 92 left without it is dropped (' + o2 + ')'); await p.context().close();
    },
    /* Set, Enter and the arrows of every number box, by touch. Safari sends no click after a touch whose pointerdown was cancelled (MEASURED in
     * WebKit 26.5, 2026-12-26: Set sent nothing). Chromium sends it, so there the page drops that click. WebKit itself is driven where it is installed. */
    setkey: async function () {
      var pw = require('playwright'), E = ['chromium'], bad = [], slid = [], step = [], dead = [], n = 0, m = 0, k = 0, runs = 0, cov = [], cn = 0;
      if (process.argv.indexOf('--no-webkit') < 0 && fs.existsSync(pw.webkit.executablePath())) E.push('webkit'); else console.log('     setkey: without WebKit, Chromium alone');
      for (var e of E) {
        var b = e === 'webkit' ? await pw.webkit.launch({ headless: true }) : browser;
        for (var size of brk ? [[390, 844]] : [[390, 844], [375, 667]]) {
          var c = await b.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), cdp = e === 'chromium' && await c.newCDPSession(p), at = e + ' ' + size[0];
          runs++; p.on('pageerror', function (x) { errs.push(x.message); }); p.setDefaultTimeout(5000); p.W = function (ms) { return p.waitForTimeout(ms); };
          await p.goto(url + 'pwr2'); await p.waitForFunction(function () { return window.RD && RD.__dev && document.querySelector('#viewArea > *'); }, null, { timeout: 30000 }); await p.W(1000);
          await p.evaluate(function (safari) {
            var x = document.getElementById('missionClose'); if (x) x.click(); window.SENT = []; var s = RD.__dev.service(), h = s.handleCommand; s.handleCommand = function (q) { SENT.push(q.action); return h.apply(this, arguments); };
            if (safari) return; var gone = false; window.addEventListener('pointerdown', function (v) { gone = v.defaultPrevented; }); window.addEventListener('click', function (v) { if (gone && v.isTrusted) { v.stopImmediatePropagation(); v.preventDefault(); } gone = false; }, true);
          }, e === 'webkit');
          for (var walk of [false, true]) {
            if (walk) { await menu(p, 'walkthroughs', '[data-wtstart="pwr_lower_power"]'); await p.W(500); }
            await cmd(p, { action: 'set_charging_pump', running: true }); await cmd(p, { action: 'set_cvcs_auto', active: false }); await p.W(400);   // the charging box shows in MAN only
            var B = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.bd-num-frame input'), function (i) { return !i.disabled && !i.readOnly && !RD.PwrBoardDriver.numberHidden({ id: i.closest('[data-item]').getAttribute('data-item') }, RD.PwrBoard.lastSnapshot()); }).map(function (i) { var t = i.closest('[data-item]'), g = t.closest('.pv-group'); return [t.getAttribute('data-item'), g && RD.PhoneView.sheets()[[].indexOf.call(g.parentNode.querySelectorAll('.pv-group'), g)]]; }); });
            if (B.length < 8) bad.push(at + ' only ' + B.length + ' boxes');
            for (var q of B) {
              var sel = '[data-item="' + q[0] + '"]', i = p.locator(sel + ' .bd-num-frame input'), who = at + (walk ? ' walkthrough ' : ' ') + q[0]; if (q[1]) await sheet(p, q[1]);
              try { for (var how of ['Set', 'Enter', 'slide']) {
                await i.scrollIntoViewIfNeeded(); await i.tap(); await p.W(60);
                await p.keyboard.type(await p.evaluate(function (id) { var i = document.querySelector('[data-item="' + id + '"] .bd-num-frame input'), x = parseFloat(i.value), r = RD.PwrBoardDriver.boundsFor({ id: id }), d = (i.value.split('.')[1] || '').length; return (r && x + 1 > r[1] ? x - 1 : x + 1).toFixed(d); }, q[0]));
                await p.evaluate(function () { SENT.length = 0; }); var set = p.locator(walk ? '.pwr-board-wrap > .pv-set' : sel + ' .pv-set');
                if (how === 'Set') await set.tap(); else if (how === 'Enter') await p.keyboard.press('Enter');
                else {   // the finger goes down on Set and is lifted 150 px away
                  var r = await set.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, y2 = y > 200 ? y - 150 : y + 150;
                  if (cdp) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x, y: y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x, y: y2 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
                  else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y2); await p.mouse.up(); }
                }
                await p.W(60); var sent = await p.evaluate(function () { return SENT.slice(); }); n++;
                if (how === 'slide') { if (sent.length) slid.push(who + ' ' + sent); } else if (sent.length !== 1) bad.push(who + ' ' + how + ' sent ' + sent.length);
                await p.evaluate(function () { document.activeElement.blur(); }); await p.W(30);
                /* the sliding finger scrolls the page, which coasts on: a tap aimed while it moves lands elsewhere (MEASURED 2026-12-26) */
                if (how === 'slide') await p.evaluate(function () { return new Promise(function (d) { var y = -1, n = 0, t = setInterval(function () { var q = document.body.scrollTop + document.documentElement.scrollTop; n = q === y ? n + 1 : 0; y = q; if (n > 4) { clearInterval(t); d(); } }, 30); }); });
              }
              await p.evaluate(function () { SENT.length = 0; }); for (var a of [0, 1]) await p.locator(sel + ' .bd-num-steps button').nth(a).tap(); await p.W(60); m++;
              var s2 = await p.evaluate(function () { return SENT.length; }); if (s2 !== 2) step.push(who + ' ' + s2);
              } catch (x) { bad.push(who + ' ' + x.message.split('\n')[0]); }
            }
            if (walk) for (var auto of [false, true]) { await cmd(p, { action: 'set_cvcs_auto', active: auto }); await p.W(500); var V = await p.evaluate(over); cn += V.n; V.bad.forEach(function (x) { cov.push(at + (auto ? ' AUTO ' : ' MAN ') + x); }); }
            /* any other key whose press is cancelled, and that waits for a click, is dead in Safari; a held key and an arrow act on the press itself */
            var D = await p.evaluate(function () { var out = [], n = 0; [].forEach.call(document.querySelectorAll('.pv-set'), function (b) { b.disabled = false; });
              [].forEach.call(document.querySelectorAll('.app button'), function (b) { if (b.disabled || b.hasAttribute('data-momentary') || b.closest('.bd-num-steps') || /hold/.test(b.className)) return; n++; var v = new PointerEvent('pointerdown', { bubbles: true, cancelable: true }); b.dispatchEvent(v); if (v.defaultPrevented) out.push(b.textContent.trim() || b.id); b.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })); });
              document.activeElement.blur(); return [n, out]; });
            k += D[0]; D[1].forEach(function (x) { dead.push(at + (walk ? ' walkthrough ' : ' ') + x); });
          }
          await c.close();
        }
        if (b !== browser) await b.close();
      }
      var w = await open(1366, 768, false); await cmd(w, { action: 'set_charging_pump', running: true }); await cmd(w, { action: 'set_cvcs_auto', active: false }); await w.W(500); var U = await w.evaluate(over); cn += U.n; U.bad.forEach(function (x) { cov.push('desktop 1366 ' + x); }); await w.context().close();
      ok('covered', cn >= (runs * 2 + 1) * 80 && !cov.length, 'no control of the older board lies under another one\'s tap area, and the arrows keep the rest of theirs, on the phones and at 1366x768 (' + cn + ' controls): ' + (cov.slice(0, 6).join('; ') || 'all'));
      ok('setkey', n >= runs * 50 && !bad.length, 'Set and Enter each send the typed number once, every box, free play and walkthrough, 390x844 and 375x667 (' + E.join(', ') + ', ' + n + ' presses): ' + (bad.slice(0, 6).join('; ') || 'all'));
      ok('slide', n >= runs * 50 && !slid.length, 'a finger that slides off Set sends nothing: ' + (slid.slice(0, 6).join('; ') || 'all'));
      ok('arrows', m >= runs * 18 && !step.length, 'a tap on an arrow is one step (' + m + ' boxes): ' + (step.slice(0, 6).join('; ') || 'all'));
      ok('dead', k >= runs * 200 && !dead.length, k + ' keys that wait for a click do not cancel the touch: ' + (dead.slice(0, 6).join('; ') || 'all'));
    },
    sheets: async function () {
      var S = [[360, 640], [393, 760]], cut = [], gap = [], vis = true, shut = [], n = 0, ALL = '.pv-zone,.pv-card,.pv-g';
      for (var i = 0; i < S.length; i++) {
        var p = await open(S[i][0], S[i][1], true), Z = await p.evaluate(function (q) { return [].map.call(document.querySelectorAll(q), function (z, i) { return i; }); }, ALL);
        for (var j = 0; j < Z.length; j++) {
          await p.evaluate(function (a) { document.querySelectorAll(a[1])[a[0]].click(); }, [Z[j], ALL]); await p.W(230); n++;
          var v = await p.evaluate(function (a) {
            var s = document.querySelector('.pv-sheet'), e = document.querySelectorAll(a[1])[a[0]], z = e.getBoundingClientRect(), g = document.querySelector('.pv-gauges').getBoundingClientRect(), sr = s.getBoundingClientRect(), gauge = e.classList.contains('pv-g');
            var c = document.querySelector('.pv-shead .pv-key').getBoundingClientRect(), bad = [], G = document.querySelector('.pv-group:not([hidden])'), seen = [].filter.call(G ? G.querySelectorAll('.pv-tile, .pv-tile *') : [], function (x) { var r = x.getBoundingClientRect(); return r.width > 1 && r.height > 1; });
            if (!seen.length) bad.push('nothing in it'); if (seen.some(function (x) { return x.getBoundingClientRect().top < c.bottom - 2; })) bad.push('a tile over the head');
            if (gauge) { var val = G.querySelector('.bd-ip-val').getBoundingClientRect(), tr = Math.max.apply(null, [].map.call(G.querySelectorAll('svg'), function (x) { return x.getBoundingClientRect().height; })), low = Math.max.apply(null, seen.map(function (x) { return x.getBoundingClientRect().bottom; }));
              if (val.left < 0 || val.right > innerWidth || val.width < 5) bad.push('its figure is off the screen'); if (tr < 40) bad.push('trend ' + Math.round(tr) + ' px high'); if (low > sr.bottom + .5) bad.push('cut off below'); }
            return { n: e.getAttribute('aria-label') || e.textContent, gauge: gauge, vis: getComputedStyle(s).visibility === 'visible', b: gauge ? -1 : z.bottom - sr.top, t: gauge ? 0 : g.bottom - z.top, bad: bad, x: c.left + c.width / 2, y: c.top + c.height / 2 }; }, [Z[j], ALL]);
          if (process.env.PHONE_SHOTS && v.gauge) await p.screenshot({ path: process.env.PHONE_SHOTS + '/gauge_' + v.n.replace(/ /g, '_') + '_' + S[i].join('x') + '.png' });
          await p.touchscreen.tap(v.x, v.y); await p.W(200); if (await p.evaluate(function () { return RD.PhoneView.open(); })) v.bad.push('Close does not close it');
          if (v.bad.length) shut.push(S[i][0] + ' ' + v.n + ': ' + v.bad.join(', '));
          if (!v.vis) vis = false; if (v.b > 0) gap.push(S[i][0] + ' ' + v.n + ' ' + v.b.toFixed(0)); if (v.b > 0 || v.t > 3) cut.push(S[i][0] + ' ' + v.n + ' ' + v.b.toFixed(0) + '/' + v.t.toFixed(0));
          await sheet(p); await p.W(200);
        }
        var still = await p.evaluate(function () { return document.querySelector('.pwr-board-wrap').style.transform; }); if (still) cut.push('not put back'); await p.context().close();
      }
      ok('sheet', vis, 'each machine, card and gauge opens its sheet'); ok('opens', n === 44 && !shut.length, n + ' sheets opened (machines, cards, gauges; two sizes), each with its tiles under the head and shut by a tap on Close: ' + (shut.slice(0, 5).join('; ') || 'all')); ok('shift', !gap.length, 'no machine under its sheet: ' + (gap.join('; ') || 'none'));
      ok('inview', !cut.length, 'every tapped machine and card whole between the gauges and the sheet: ' + (cut.join('; ') || 'all'));
    },
    rods: async function () {
      var p = await open(360, 640, true), ins = '[data-item="imrpk79mwng"] button'; await zone(p, 'Control rods'); await p.W(400);
      var r0 = await rods(p); await touch(p, ins); await p.W(2500); await lift(p); await p.W(500); var r1 = await rods(p); await p.W(1500); var r2 = await rods(p);
      ok('hold', r1 < r0 - 1 && r2 === r1, 'holding Insert drives the rods and letting go stops them (' + [r0, r1, r2].join(' > ') + ')');
      await touch(p, ins); await p.W(1500); await p.setViewportSize({ width: 640, height: 360 }); await p.W(900); var q1 = await rods(p); await p.W(1500); var q2 = await rods(p); await lift(p);
      ok('rotatehold', q1 < r2 && q2 === q1, 'turning the phone with a finger on Insert stops the rods (' + [r2, q1, q2].join(' > ') + ')'); await p.context().close();
    },
    running: async function () {
      var p = await open(360, 640, true);
      var ins = await p.evaluate(function () { return new Promise(function (d) { var n = 0, o = new MutationObserver(function (l) { l.forEach(function (x) { [].forEach.call(x.addedNodes, function (q) { if (q.nodeType === 1 && !q.closest('svg')) n++; }); }); }); ['.pv-top', '.pv-gauges', '.pv-over', '.pv-bar', '.pv-sheet'].forEach(function (q) { o.observe(document.querySelector(q), { childList: true, subtree: true }); }); setTimeout(function () { o.disconnect(); d(n); }, 3000); }); });
      ok('strobe', ins === 0, 'elements inserted in 3 s of running: ' + ins);
      await key(p, 'Instructor'); await p.W(500); var tx = await p.evaluate(function () { var t = document.querySelector('.panel.tools').innerText; document.getElementById('helpBtn').click(); t += document.getElementById('helpOverlay').innerText; document.getElementById('helpClose').click(); return t; });
      ok('words', tx.length > 500 && /Tap a machine/.test(tx) && !/F11|hover/i.test(tx), 'the Instructor and Help speak of tapping, not of F11 or hovering: ' + ((/.{20}(F11|hover).{10}/i.exec(tx) || ['clean'])[0])); await key(p, 'Instructor');
      await fast(p, 6); var bad = [], fastSeen = 0;
      for (var i = 0; i < 12; i++) { if (i === 4) await cmd(p, { action: 'scram' }); await p.W(150); var c = await p.evaluate(function () { var a = document.querySelector('.pv-speed').textContent, n = document.querySelector('.pv-note').textContent, s = RD.PwrBoard.lastSnapshot().metadata.time_acceleration, t = document.getElementById('appToast'); return { a: a, n: n, s: s, toast: !!t && t.classList.contains('show'), tab: !!document.getElementById('warpTab').offsetParent }; });
        if (c.a !== c.s + '×' || (c.a !== '1×') !== /^\d.*passed$|^At |of plant time$/.test(c.n) || c.toast || c.tab) bad.push(JSON.stringify(c)); if (c.a === '60×') fastSeen++; }
      ok('speed', !bad.length && fastSeen > 2 && c.a === '1×' && /^Now 1×: /.test(c.n), 'the speed key, the line under the clock and the plant agree through a trip at 60× (now "' + c.a + '", "' + c.n + '"): ' + (bad[0] || 'all'));
      await key(p, 'Chart'); await p.W(700); var ch = await p.evaluate(function () { var r = document.querySelector('.strip-chart .chart-plot').getBoundingClientRect(); return { r: [r.width, r.height] }; });
      ok('chart', ch.r[0] > 280 && ch.r[1] > 150, 'the chart opens at ' + ch.r.map(Math.round).join('x')); await key(p, 'Chart').catch(function () {}); await p.evaluate(function () { if (RD.PhoneView.panel()) document.querySelector('.pv-phead .pv-key').click(); });
      await fresh(p); await p.W(900);
      await p.locator('.pv-bar .bd-scram').tap(); await p.W(600); var tr = function () { return p.evaluate(function () { return !!RD.PwrBoard.lastSnapshot().instruments.rps_scrammed; }); }, f1 = await tr(); await p.locator('.pv-bar .bd-scram').tap(); await p.W(2500); var f2 = await tr();
      ok('scram', !f1 && f2, 'SCRAM: first press arms (' + f1 + '), second trips (' + f2 + ')');
      var al = await p.evaluate(function () { var b = [].filter.call(document.querySelectorAll('.pv-bar .pv-key'), function (x) { return /^Alarms/.test(x.textContent); })[0], s = RD.PwrBoard.lastSnapshot(); return { red: b.classList.contains('pv-new'), t: b.textContent, n: s.alarms.filter(function (a) { return a.state !== 'clear'; }).length }; });
      ok('alarms', al.red && al.n > 0 && al.t === 'Alarms ' + al.n, 'the alarm key counts and turns red (' + al.t + ')'); await p.context().close();
    },
    windows: async function () {   // Main Menu, Feedback, Settings, Help, Manual (owner, 2026-12-24): the whole screen, thumb-size keys, no zoom on typing
      var bad = [], n = 0, S = [[360, 640], [393, 760]], W = { mainMenuBtn: 'missionOverlay', fbHeaderBtn: 'feedbackOverlay', settingsBtn: 'settingsOverlay', helpBtn: 'helpOverlay', manualBtn: 'manualOverlay' };
      for (var i = 0; i < S.length; i++) for (var b in W) {
        var p = await open(S[i][0], S[i][1], true); await p.evaluate(function (b) { document.getElementById(b).click(); }, b); await p.W(500);
        if (b === 'fbHeaderBtn') await p.evaluate(function () { document.getElementById('fbSendBlock').hidden = false; });   // no endpoint here, so the form is hidden
        if (b === 'manualBtn') { await p.locator('#manualNav [data-msec]').nth(4).tap(); await p.W(300); }
        var r = await p.evaluate(function (id) {
          var o = document.getElementById(id), m = o.firstElementChild.getBoundingClientRect(), bad = [], n = 0;
          if (m.width < innerWidth - 1 || m.height < innerHeight - 1) bad.push('window ' + Math.round(m.width) + 'x' + Math.round(m.height));
          [].forEach.call(o.querySelectorAll('button, textarea'), function (e) {
            var q = e.getBoundingClientRect(); if (!e.checkVisibility() || !q.width) return; n++;
            if (q.height < 43.5) bad.push((e.textContent.trim() || e.id).slice(0, 18) + ' ' + Math.round(q.height) + ' high');
            if (!e.closest('.manual-nav') && (q.left < -1 || q.right > innerWidth + 1)) bad.push((e.textContent.trim() || e.id).slice(0, 18) + ' off the side');
            if (e.tagName === 'TEXTAREA' && parseFloat(getComputedStyle(e).fontSize) < 16) bad.push('typing zooms the page');
          });
          var ab = o.querySelector('#fbAbout[hidden]'); if (ab && ab.checkVisibility()) bad.push('an empty tick box');
          var c = o.querySelector('.manual-content'), on = o.querySelector('.manual-nav .on');
          if (c) { if (c.clientWidth < innerWidth - 2) bad.push('page ' + c.clientWidth + ' wide'); var q = on.getBoundingClientRect(); if (q.left < 0 || q.right > innerWidth) bad.push('the open chapter is out of sight'); }
          return { bad: bad, n: n };
        }, W[b]); n += r.n; bad = bad.concat(r.bad.map(function (x) { return W[b] + ' ' + S[i][0] + ': ' + x; })); await p.context().close();
      }
      ok('windows', n > 60 && !bad.length, 'five windows at two sizes fill the screen, ' + n + ' keys at least 44 px high, no zoom on typing, the open chapter in sight: ' + (bad.slice(0, 5).join('; ') || 'all'));
    },
    bigtext: async function () {   // the browser's own text size: at 120 % the owner's phone cut the cards' words off (2026-12-24)
      var p = await open(430, 713, true);
      var f = function () { return p.evaluate(function () { return [].map.call(document.querySelectorAll('.pv-read, .pv-card b, .pv-card i, .pv-g b, .pv-g i'), function (e) { return parseFloat(getComputedStyle(e).fontSize); }); }); };
      var a = await f(); await p.evaluate(function () { document.body.style.webkitTextSizeAdjust = '120%'; }); await p.W(400); var b = await f(), grew = a.filter(function (x, i) { return b[i] > x + 0.1; }).length;
      var cut = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.pv-card, .pv-g'), function (c) { return c.scrollWidth > c.clientWidth + 1; }).map(function (c) { return c.textContent; }); });
      ok('bigtext', a.length > 40 && !grew && !cut.length, 'a browser text size of 120 % leaves the diagram as drawn: ' + a.length + ' texts, ' + grew + ' grew, cut off: ' + (cut.join(', ') || 'none'));
    },
    names: async function () {
      var bad = [], n = 0, all = 0, S = [[360, 640], [393, 760]];
      for (var i = 0; i < S.length; i++) {
        var p = await open(S[i][0], S[i][1], true); await key(p, 'Chart'); await p.W(500);
        var r = await p.evaluate(async function () {   // every channel in turn, four at a time
          var ids = [].map.call(document.querySelectorAll('[data-series], [data-ser]'), function (e) { return e.dataset.series || e.dataset.ser; }).filter(function (x, i, a) { return a.indexOf(x) === i; }), cur = RD.__dev.chart().series, bad = [], n = 0, seen = 0;
          for (var i = 0; i < ids.length; i += 4) {
            cur.forEach(function (x) { RD.__dev.setSeries(x, false); }); cur = ids.slice(i, i + 4); cur.forEach(function (x) { RD.__dev.setSeries(x, true); }); RD.__dev.drawChart(); await new Promise(function (d) { setTimeout(d, 30); });
            var L = [].slice.call(document.querySelectorAll('#chartCanvas *')), ends = function (c) { return Math.max.apply(null, [0].concat(L.filter(function (l) { return getComputedStyle(l).stroke === c; }).map(function (l) { return l.getBoundingClientRect().right; }))); };   // where that channel's trace stops
            [].forEach.call(document.querySelectorAll('.lane-value'), function (v) {
              var m = v.querySelector('.lane-name'), t = m.firstChild, w = 0, rg = document.createRange(), q = v.getBoundingClientRect(), why = ''; n++;
              t.nodeValue.split(/(\s+)/).forEach(function (x) { if (x.trim()) { rg.setStart(t, w); rg.setEnd(t, w + x.length); if (rg.getClientRects().length > 1) why = 'broken'; } w += x.length; });
              if (m.scrollWidth > m.clientWidth + 1 || m.scrollHeight > m.clientHeight + 1 || q.right > innerWidth) why = 'clipped'; var e = ends(getComputedStyle(m).color); if (e) seen++; if (e > q.left + 2) why = 'over its trace by ' + Math.round(e - q.left) + ' px';
              if (why) bad.push(m.textContent + ' ' + why);
            });
          } if (seen < n * .6) bad.push('only ' + seen + ' traces found'); return { bad: bad, n: n, all: ids.length };
        });
        n += r.n; all += r.all; bad = bad.concat(r.bad.map(function (x) { return S[i][0] + ' ' + x; })); await p.context().close();
      }
      ok('names', n === all && n >= 270 && !bad.length, n + ' chart names (every channel, two sizes) in whole words beside the traces: ' + (bad.slice(0, 6).join(', ') || 'all'));
    },
    paused: async function () {
      var p = await open(393, 760, true);
      await p.locator('.pv-top [aria-label=Pause]').tap(); await p.W(600);
      var h = await p.evaluate(function () { return { t: document.querySelector('.pv-note').textContent, bad: ['reactorVessel', 'pressurizer', 'steamGenerator', 'porv', 'imrppb3kuav', 'imrobpq4a70', 'imrpp99kx2y', 'turbineGenerator', 'condenser', 'coolingTower', 'imrobph7xrq'].filter(function (i) { var r = document.querySelector('.pwr-board-stage [data-item="' + i + '"]').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !e || !e.closest('.pv-zone'); }) }; });
      await zone(p, 'Pressurizer').catch(function () {}); await p.W(400); var o = await p.evaluate(function () { return [RD.PhoneView.open(), RD.__dev.service().running]; });
      ok('paused', h.t === 'PAUSED' && !h.bad.length && o[0] === 'pressurizer' && !o[1], 'paused says so and every machine still opens; the plant stays paused (' + o + '; covered: ' + (h.bad.join(' ') || 'none') + ')'); await sheet(p);
      await fresh(p); await p.W(300); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); window.SAVED = JSON.stringify(RD.__dev.service().saveState()); }); await p.W(1500);
      await cmd(p, { action: 'inject_failure', failure_id: 'large_loca', severity: 0.1 }); await fast(p, 10); var a = await p.evaluate(same);
      await p.setViewportSize({ width: 760, height: 393 }); await p.W(700); await p.setViewportSize({ width: 393, height: 760 }); await p.W(700); var b = await p.evaluate(same);
      ok('colour', a.colours > 1 && b.colours > 1 && b.marks > 0 && !a.bad.length && !b.bad.length, 'after a rotation the figures and their ' + b.colours + ' colours are the board\'s, ' + b.marks + ' marked on the diagram: ' + (a.bad.concat(b.bad).slice(0, 3).join('; ') || 'all'));
      await key(p, 'Chart'); await p.W(700); await p.locator('#chartRewindBtn').tap(); await p.W(500); var bx = await p.locator('.strip-chart .chart-plot').boundingBox(); await p.touchscreen.tap(bx.x + 20, bx.y + bx.height / 2); await p.W(2000);
      var c = await p.evaluate(same), run = await p.evaluate(function () { return RD.__dev.service().running; }), L = [];
      await p.evaluate(function () { if (RD.__dev.service().running) document.getElementById('playBtn').click(); RD.__dev.service().loadState(JSON.parse(window.SAVED)); RD.__dev.cmd({ action: 'set_speed', value: 1 }); }); await p.W(900); L.push(await p.evaluate(same)); await fresh(p, 'cold_shutdown'); await p.W(900); L.push(await p.evaluate(same));
      var all = c.bad.concat(L[0].bad, L[1].bad); ok('rewind', !run && c.press !== b.press && !all.length, 'figures and clock are the board\'s after Rewind while paused (' + b.press + ' to ' + c.press + ' psi), after a loaded save (' + L[0].press + ') and on a new plant (' + L[1].press + '): ' + (all.slice(0, 3).join('; ') || 'all')); await p.context().close();
    },
    states: async function () {
      var SZ = brk ? [[360, 640]] : [[393, 760], [393, 660], [360, 640], [430, 830]], m = [], d = [], g = [], n = 0, edge = [], gaps = [];
      var ST = [['normal'], ['trip', { action: 'scram' }], ['leak', { action: 'inject_failure', failure_id: 'large_loca', severity: 0.1 }], ['stuck_relief', { action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }], ['cold']];
      for (var i = 0; i < SZ.length; i++) {
        var p = await open(SZ[i][0], SZ[i][1], true), z = SZ[i].join('x') + ' ';
        for (var j = 0; j < (brk ? 1 : ST.length); j++) {
          if (j) { await fresh(p, ST[j][0] === 'cold' ? 'cold_shutdown' : ''); await p.W(500); }
          if (ST[j][1]) { var er = await cmd(p, ST[j][1]); if (er && er.type === 'error') m.push('could not start ' + ST[j][0]); if (j === 3) await cmd(p, { action: 'open_porv_manual' }); } if (j) await fast(p, 8);
          if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/state_' + ST[j][0] + '_' + SZ[i].join('x') + '.png' });
          var tag = function (x) { return z + ST[j][0] + ' ' + x; }; m = m.concat((await p.evaluate(measure)).map(tag)); d = d.concat((await p.evaluate(drawing)).map(tag)); g = g.concat((await p.evaluate(joined)).map(tag)); n++;
        }
        var e = await p.evaluate(function () {   // the cards' margins; the widest figures in the six gauges
          var C = [].map.call(document.querySelectorAll('.pv-card'), function (c) { return c.getBoundingClientRect(); }), l = Math.min.apply(null, C.map(function (r) { return r.left; })), r = innerWidth - Math.max.apply(null, C.map(function (r) { return r.right; })), W = ['100.0', '620', '200', '2235', '100', '100'], g = [];
          [].forEach.call(document.querySelectorAll('.pv-g'), function (b, i) { [W[i], '—'].forEach(function (t) { var v = b.querySelector('b'), q = document.createRange(), k = v.firstChild.nodeValue; v.firstChild.nodeValue = t; q.selectNodeContents(b.querySelector('i')); var a = q.getBoundingClientRect(), x = v.getBoundingClientRect(), beside = x.top < a.bottom - 6, u = b.lastChild.getBoundingClientRect(), box = b.getBoundingClientRect();
            if ((beside && x.left - a.right < 4) || box.right - u.right < 3 || b.scrollWidth > b.clientWidth) g.push(b.textContent + ' ' + (x.left - a.right).toFixed(1) + ' px, end ' + (box.right - u.right).toFixed(1)); v.firstChild.nodeValue = k; }); });
          return { l: l, r: r, g: g };
        });
        if (Math.abs(e.l - e.r) > 1.5 || e.l < 6) edge.push(z + e.l.toFixed(1) + '/' + e.r.toFixed(1)); gaps = gaps.concat(e.g.map(function (x) { return z + x; })); await p.context().close();
      }
      ok('margins', !edge.length, 'the cards stand as far from the left edge as from the right, 6 px or more: ' + (edge.join('; ') || 'all sizes')); ok('gap', !gaps.length, 'each gauge keeps 4 px between its name and its widest figure: ' + (gaps.join('; ') || 'all six'));
      ok('overlap', !m.length, 'no label on a label, clipped, small or off screen, ' + n + ' pictures: ' + (m.slice(0, 6).join('; ') || 'none')); ok('drawing', !d.length, 'no label on the drawing\'s text, scales, pipes or vessel wall: ' + (d.slice(0, 6).join('; ') || 'none'));
      ok('joined', !g.length, 'the three supply pipes reach the loop and their cards: ' + (g.slice(0, 4).join('; ') || 'all'));
    },
    tags: async function () {
      var p = await open(360, 640, true), st = function () { return p.evaluate(function () { var s = RD.PwrBoard.lastSnapshot().instruments; return { a: !!s.accumulators_discharging, v: s.adv_valve >= .5, t: [].map.call(document.querySelectorAll('.pv-tag'), function (e) { return getComputedStyle(e).visibility === 'visible'; }) }; }); };
      var s0 = await st(), bad = []; await cmd(p, { action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); var s1 = s0;
      for (var i = 0; i < 500 && !(s1.a && s1.t[0]); i++) { await cmd(p, { action: 'set_speed', value: 60 }); await p.W(300); s1 = await st(); }
      if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/tag_accumulators_360x640.png' }); bad = (await p.evaluate(measure)).concat(await p.evaluate(drawing));
      await fresh(p); await p.W(600); await sheet(p, 'steam'); await p.locator('[data-item="bdAdvMan"] button').tap(); await p.W(300); var o = await p.evaluate(function () { var i = document.querySelector('[data-item="bdAdvSp"] input'); return i && !i.disabled; });
      if (o) { await p.locator('[data-item="bdAdvSp"] input').tap(); await p.W(150); await p.keyboard.type('40'); await p.locator('[data-item="bdAdvSp"] .pv-set').tap(); } await p.W(4000); await sheet(p); await p.W(400); var s2 = await st(); for (i = 0; i < 100 && !(s2.v && s2.t[1]); i++) { await p.W(300); s2 = await st(); }
      if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/tag_air_360x640.png' }); bad = bad.concat(await p.evaluate(measure), await p.evaluate(drawing));
      ok('tags', !s0.t[0] && !s0.t[1] && s1.a && s1.t[0] && s2.v && s2.t[1] && !bad.length, 'the two labels show only while the accumulators inject (' + s1.t[0] + ') and the atmospheric dump is open (' + s2.t[1] + '), on nothing else: ' + (bad.join('; ') || 'clear')); await p.context().close();
    },
    noflow: async function () {   // a blackout stops the cooldown pump; the card must not go on saying In use
      var p = await open(360, 640, true); await fresh(p, 'cold_shutdown'); await p.W(600);
      var st = function () { return p.evaluate(function () { var c = [].filter.call(document.querySelectorAll('.pv-card'), function (e) { return /Cooldown/.test(e.textContent); })[0], b = [].filter.call(c.querySelectorAll('*'), function (e) { return !e.children.length && /In use|Isolated|No flow/.test(e.textContent); })[0]; return [b.textContent, getComputedStyle(b).color, getComputedStyle(b.parentNode).color, RD.PwrBoard.lastSnapshot().instruments.rhr_running]; }); };
      var a = await st(); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); });
      await cmd(p, { action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }); var b = a; for (var i = 0; i < 60 && b[3] !== false; i++) { await p.W(250); b = await st(); } await p.W(400); b = await st();
      var cut = await p.evaluate(measure);
      ok('noflow', a[0] === 'In use' && a[3] === true && b[0] === 'No flow' && b[3] === false && b.indexOf('rgb(255, 106, 77)') > 0 && !cut.length, 'cold shutdown, a blackout: Cooldown goes from "' + a[0] + '" to "' + b[0] + '" in red (' + b.slice(1, 3) + '), cut off: ' + (cut.join('; ') || 'nothing')); await p.context().close();
    },
    guided: async function () {
      var p = await open(393, 760, true, 'pwr2&opener=1&flags=+openers'), out = [], txt = [], K = [['walkthrough', 'walkthroughs', '[data-wtstart="pwr_lower_power"]'], ['scenario', 'accidents', '[data-mscenario="three_mile_island"]'], ['lesson', 'lessons', '[data-mlesson]'], ['start'], ['opener']];
      for (var i = 0; i < K.length; i++) {
        if (!(await on(p))) out.push('no phone layout before ' + K[i][0]);
        if (K[i][1]) {
          await menu(p, K[i][1], K[i][2]);
        } else if (K[i][0] === 'start') { await fresh(p, 'three_mile_island'); await p.W(1300); }
        else { await key(p, 'Instructor'); await p.W(400); await p.locator('[data-opener-start]').first().tap(); await p.W(500); if (await p.locator('[data-opener-confirm]').count()) await p.locator('[data-opener-confirm]').first().tap(); await p.W(1500); }
        var s = await p.evaluate(function () { var s = RD.__dev.service().assembleSnapshot(), i = s.instructor || {}, m = s.metadata.start_script; return { ph: RD.PhoneView.active() || !!document.querySelector('.app.pv'), run: !!(i.checklist || i.scenario_id || i.chat || m || (RD.LessonView && RD.LessonView.active())), up: RD.PwrBoard.isMounted(), see: (function () { var r = document.getElementById('instructorCard').getBoundingClientRect(); return Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); })(), log: document.getElementById('instrLog').scrollTop }; });
        if (!s.run) out.push(K[i][0] + ' did not start'); if (s.ph || !s.up) out.push(K[i][0] + ' keeps the phone layout'); if (K[i][0] !== 'lesson' && !(s.see > 200)) txt.push(K[i][0] + ' shows ' + Math.round(s.see) + ' px'); if (/scenario|start/.test(K[i][0]) && s.log > 0) txt.push(K[i][0] + ' opens ' + Math.round(s.log) + ' px down its list'); if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/started_' + K[i][0] + '_393x760.png' });
        await p.evaluate(function () { var s = RD.__dev.service(); s.handleCommand({ action: 'stop_scenario' }); s.handleCommand({ action: 'stop_checklist' }); RD.__dev.switchEngine('pwr2', 'hot_full_power'); }); await p.W(1100); if (!(await on(p))) out.push('no phone layout after ' + K[i][0]);
      }
      ok('guided', !out.length, 'a walkthrough, scenario, lesson, scripted start and opener each bring the older layout, and ending each brings this one back: ' + (out.join('; ') || 'all five')); ok('text', !txt.length, 'the Instructor\'s text is on the screen, from its first line, when a walkthrough, scenario, scripted start or opener begins: ' + (txt.join('; ') || 'all four')); await p.context().close();
    },
    others: async function () {
      var p = await open(393, 760, true, 'pwr_simple'), n = await p.evaluate(function () { return new Promise(function (d) { var n = 0, o = new MutationObserver(function (l) { l.forEach(function (m) { n += m.addedNodes.length; }); }); o.observe(document.getElementById('viewArea'), { childList: true }); setTimeout(function () { o.disconnect(); d(n); }, 3000); }); });
      ok('simple', n === 0 && !(await p.evaluate(function () { return RD.PhoneView.active(); })), 'the Simplified PWR keeps its own board, not rebuilt in 3 s (' + n + ')'); await p.context().close();
      var off = [], W = [[1440, 900], [844, 390], [820, 1180]];   // a desktop, a phone on its side, an upright tablet
      for (var i = 0; i < W.length; i++) { p = await open(W[i][0], W[i][1], i > 0); if (await p.evaluate(function () { return RD.PhoneView.active() || !!document.querySelector('.app.pv'); })) off.push(W[i].join('x')); await p.evaluate(function () { document.querySelector('[data-item="imrpq29jo7t"] input').focus(); }); if (await p.locator('.pv-set').count()) off.push(W[i].join('x') + ' has a Set key'); await p.context().close(); }
      ok('desktop', !off.length, 'desktop, sideways phone and tablet keep their layout: ' + (off.join(' ') || 'all three'));
    }
  };
  var only = (/--part=(\w+)/.exec(arg) || [])[1] || (brk && BREAKS[brk][0]), L = Object.keys(PARTS).filter(function (k) { return !only || k === only; });
  async function queue() { while (L.length) { var k = L.shift(); try { await PARTS[k](); } catch (e) { ok('run', false, k + ' ' + e.message.split('\n')[0]); } } }
  await Promise.all([queue(), queue()]);   // two parts at a time, each in its own window: 3.5 minutes became 2
  ok('errors', !errs.length, 'page errors: ' + (errs[0] || 'none'));
  await browser.close(); srv.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
