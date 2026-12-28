/* THE DEFAULT BOARD, 2026-12-26: the first phone layout (ui/phone_view.js, ?phone=a, ?phone=overview), which only that board has. The new phone page: verify_phone_cards_ui.js, verify_phone_sizes_ui.js, verify_first_play_ui.js.
 * verify_phone_ui.js: the PWR board on a phone held upright (ui/phone_view.js), real browser, emulated touch.
 * node test/verify_phone_ui.js              the gate
 * node test/verify_phone_ui.js --break=ID   the part that owns ID, with one defect put into the served source: ID's check must go red
 * node test/verify_phone_ui.js --injections every defect in turn; each must redden the check it names
 * --layout=a                             the arrangement ?phone=a (ui/phone_layout.js) instead; with --injections, its own defects
 * PHONE_SHOTS=<dir> saves a picture of every plant state at every size */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var PV = 'ui/phone_view.js', PC = 'ui/phone_view.css', AP = 'ui/app.js', PL = 'ui/phone_layout.js';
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
  rotatehold: ['rods', PV, 'if (on) release();\n    if (comp)', 'if (comp)'],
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
  overlap: ['states', PV, "'Flow', 958, 611", "'Flow', 740, 602"],
  scale: ['states', PV, "'', 1043, 284, 'c'", "'', 1043, 315, 'c'", 'drawing'],
  pipes: ['states', PV, "'Feed', 916, 113", "'Feed', 916, 132", 'drawing'],
  joined: ['states', PV, "['imsgti1p0rm', 912, 581, 661]", "['imsgti1p0rm', 912, 591, 661]"],
  tags: ['tags', PV, "return !!(s.instruments || {}).accumulators_discharging;", 'return false;'],
  noflow: ['noflow', PV, '.rhr_running === false ?', '.rhr_running === null ?'],
  windows: ['windows', PC, 'html.pv-on .manual-body { flex-direction: column; }', ''],
  menukey: ['windows', PC, 'html.pv-on .mp-modes .mp-cat { min-height: 44px; }', '', 'windows'],
  o_inletwall: ['oscreens', PL, "'Cold leg', 'r', RV, [431, 295]", "'Cold leg', 'r', RV, [410, 295]", 'o_lines'], o_tankside: ['oscreens', PL, '[AFW, 0.36, 0.55]', '[AFW, 0.2, 0.4]', 'o_lines'], o_betweenpins: ['oscreens', PL, 'RV, [357, 350])', 'RV, [345, 350])', 'o_lines'],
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
  upright: ['others', PV, "var want = !upNo && !on &&", 'var want = false &&'],
  upgone: ['others', PV, 'upNo = true; upright();', 'upright();', 'upright'],
  upguide: ['others', PV, 'hook.isPwr() && !hook.guided() && !!window', 'hook.isPwr() && !!window', 'upright'],
  desktop: ['others', PV, "if (!window.matchMedia('(max-width: 700px)').matches) return false;", ''],
  /* the overview prototype, ?phone=overview */
  o_vessel: ['oscreens', PL, 'hot + 3 - by]', 'hot - 24 - by]'],
  o_lines: ['oscreens', PL, 'v: [64, 486]', 'v: [64, 278]'],
  o_cross: ['oscreens', PV, 'o = need(i) - (at[i] - at[i - 1]);', 'o = 0;', 'o_lines'],
  o_line2: ['oscreens', PL, "RV, [217, 176]", "RV, [238, 176]", 'o_lines'],
  o_line3: ['oscreens', PL, "[T_SI, 0.5, 1.6]", "[SI, 1.6, 0.5]", 'o_lines'],
  o_whole2: ['oscreens', PL, "cd.y + cd.h + 4, [", "cd.y + cd.h - 14, [", 'o_vessel'],
  o_alone: ['oscreens', PV, "e.classList.add('pv-fl');", ''],
  o_all: ['oscreens', PL, "R('bdSealInjection', 'Seal injection', 'r', [RCP, 0.6, 0.3]), ", ''],
  o_word: ['oscreens', PL, "'ims3xw3vue6'], ['Auxiliary feed valve'", "''], ['Auxiliary feed valve'", 'o_all'],
  o_figure: ['oscreens', PL, "R('imrpnzfsfcx', 'Shutdown rods'", "R('imrpk4pjcpd', 'Shutdown rods'", 'o_all'],
  o_riser: ['oscreens', PL, "'Steam flow', 'r', [DUMP, (up - at[DUMP].x) / at[DUMP].w, 0.62]", "'Steam flow', 'l', [T_DUMP, 0.1, 0.5]", 'o_lines'],
  o_coldleg: ['oscreens', PL, "'Cold leg', 'l', [T_CHG, 0.25, 0.5]", "'Cold leg', 'r', SG, [262, 500]", 'o_lines'],
  o_feedboth: ['oscreens', PL, "'Feed flow', 'r', [T_AFW, -0.3, 0.5]", "'Feed flow', 'r', [T_AFW, 0.5, -0.9]", 'o_lines'],
  o_feedboth2: ['oscreens', PL, "at: [T_AFW, -0.3, 0.5] }", "at: [T_AFW, 0.5, -1.2] }", 'o_lines'],
  o_inlet: ['oscreens', PL, "R('imrppej8ulo', 'Governor'", "R('imrr1gwi93j', 'Steam pressure', 'r', [GOV, 1.05, 0.5], null, '', { row: 't' }), R('imrppej8ulo', 'Governor'", 'o_lines'],
  o_hotleg: ['oscreens', PL, "name: 'Hot leg', side: 'l', at: ['steamGenerator'], v: [90, 499]", "name: 'Hot leg', side: 'l', at: ['steamGenerator'], v: [160, 490]", 'o_lines'],
  o_dumpline: ['oscreens', PL, "R('imrppej8ulo', 'Governor'", "R('imsgunuyvon', 'Steam dump', 'r', ['condenser', 0.95, 0.29], null, '', { row: 'b' }), R('imrppej8ulo', 'Governor'", 'o_lines'],
  o_rate: ['oscreens', PL, "['pvRhrRet', 1.4, 0.5]", "['pvRhrRet', 0.5, 0.95]", 'o_lines'],
  o_spray: ['oscreens', PL, "'pmColdSpray', 'pms3yu3x86i'], [\n      R('imrr4fnxhlc', 'Hot leg', 'l', ['pvRhrTee'", "'pmColdSpray', 'pms3yu3x86i', 'pms3ytzwwqw'], [\n      R('imrr4fnxhlc', 'Hot leg', 'l', ['pvRhrTee'", 'o_lines'],
  o_stub: ['oscreens', PL, 'L.screens.cooldown.plain = T_SPRAY;', '', 'o_lines'],
  o_mode: ['oscreens', PL, "['bdAdvSp'], '', 'Valve open, %'", "['bdAdvSp']"],
  o_mode2: ['oscreens', PV, 'if (comp) comps[comp].modes.forEach(', 'if (comp && s.metadata && RD.__dev.service().running) comps[comp].modes.forEach(', 'o_mode'],
  o_screenkeys: ['oscreens', PL, "'Steam valves', 204,", "'Steam valves', 170,"],
  o_blocks: ['oscreens', PL, "['Control rods', ['imrpk6qzjq8', 'imrpk79mwng']], ['Rod speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs']]", "['Control rods', ['imrpk6qzjq8', 'imrpk79mwng', 'imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs']]", 'o_screenkeys'],
  o_lent: ['oscreens', PV, 'comps[comp].root.hidden = true; lend(comp); }', 'comps[comp].root.hidden = true; }'],
  o_letgo: ['oscreens', PV, 'if (comps[comp]) { release(); comps', 'if (comps[comp]) { comps', 'o_lent'],
  o_tray: ['otray', PC, 'height: 92px; padding: 1px 8px 0;', 'height: 118px; padding: 1px 8px 0;'],
  o_flow: ['otray', PL, 'o.over ? Math.min(Y(48), cold + 43) : Y(48)', 'Y(48)', 'o_tray'],
  o_keys: ['otray', PC, 'grid-template-columns: minmax(0, 1fr) 84px !important;', 'grid-template-columns: minmax(0, 1fr) 30px !important;', 'o_touch'],
  o_first: ['orank', PV, 'return b[0] - a[0] ||', 'return a[0] - b[0] ||'],
  o_protects: ['orank', PV, '|| b[1] - a[1] ||', '||', 'o_first'],
  o_newest: ['orank', PV, '|| b[2] - a[2]; }', '|| a[2] - b[2]; }', 'o_first'],
  o_faster: ['ohold', 'ui/diagram/board/pwr_board.js', 'var NUM_HOLD_COARSE_MULT = 10;', 'var NUM_HOLD_COARSE_MULT = 1;'],
  o_step: ['ohold', 'ui/diagram/board/pwr_board.js', '        nudge(1);\n        numHold.delay', '        nudge(2);\n        numHold.delay'],
  o_stops: ['ohold', 'ui/diagram/board/pwr_board.js', "classList.remove('bd-pressed'); });\n    endNumHold();", "classList.remove('bd-pressed'); });"],
  o_slide: ['ohold', PV, '{ held = {}; release(); } });', '{ held = {}; } });', 'o_stops'],
  o_hidden: ['ohold', PV, 'if (on && document.hidden) release();', '', 'o_stops'],
  o_second: ['ohold', PV, 'held[e.pointerId] = e.target', 'held = {}; held[e.pointerId] = e.target'],
  o_turned: ['oturn', PV, 'if (comp) shutComp();   //', '//'],
  o_resized: ['oresize', PV, 'g.style.translate = at; g.style.scale = by;', "w.style.transformOrigin = '0 0'; w.style.translate = at; w.style.scale = by;"],
  o_settled: ['oresize', PV, "wrap.style.transform = ''; again(); settle();", "wrap.style.transform = ''; again();", 'o_resized'],
  o_settled2: ['oresize', PV, '{ panel = null; settle(); return; }', '{ panel = null; return; }', 'o_resized'],
  o_gone: ['oresize', PV, "if (w) w.style.clipPath = clip;", 'w.style.clipPath = clip;'],
  o_sbo: ['osbo', PV, "a.id === 'sbo' ? (", "a.id === 'none' ? ("],
  o_sbo2: ['osbo', PV, "s.instruments.rhr_valve_open ? 'rhrWord' :", "false ? 'rhrWord' :", 'o_sbo'],
  o_sbo3: ['osbo', PV, '.rhr_running === false ?', '.rhr_running === null ?', 'o_sbo'],
  o_sbo4: ['ohomes', PV, "a.id === 'sbo' ? (", "a.id === 'none' ? (", 'o_homes'],
  o_marked: ['oshort', PV, 'if (see && (q.bad || ALWAYS.indexOf(q.key) < 0)', 'if (see && (ALWAYS.indexOf(q.key) < 0)'],
  o_paused: ['oshort', PV, "el.ctl.classList.add('pv-here'); again();", "el.ctl.classList.add('pv-here');", 'o_marked'],
  o_first2: ['oshort', PV, "rank: q.bad ? q.rank : [0, 0, q.at || 0]", "rank: q.bad ? [0, 0, 1] : [0, 0, q.at || 0]", 'o_marked'],
  o_surge: ['oshort', PL, '308 - nx', '308 - 50 * o.ps'],
  o_unit: ['oshort', PC, 'position: absolute; right: 47px; bottom: 2px;', 'position: absolute; right: 56px; bottom: 16px;', 'o_surge'],
  o_signs: ['oshort', PC, 'position: static; clip-path: none;', 'position: static;', 'o_surge'],
  o_short: ['oshort', PL, 'free: over && !big ?', 'free: 0 && !big ?'],
  o_boxes: ['oshort', PV, 'Math.max(c.least || 150, h - 48 - c.ctl)', 'Math.max(200, h - 48 - c.ctl)'],
  o_more: ['oshort', PV, "!!comp && b.scrollHeight", "!comp && b.scrollHeight", 'o_boxes'],
  o_feedword: ['oshort', PV, "if (d[2]) l.appendChild(", 'if (d[2]) ('],
  o_homes: ['ohomes', PV, "otdt_approach: 'bdDtMargin', ", ''],
  o_homes2: ['ohomes', PV, "hotwell_lvl_lo: '@condenser', ", '', 'o_homes'],
  o_homes3: ['ohomes', PV, 'GHOME[id] || sheetIds()[id];', 'GHOME[id];', 'o_homes'],
  o_blank: ['ohomes', PV, 'if (ids.length) reads4[k] =', 'reads4[k] =']
};
['walkthrough', 'scenario', 'opener', 'start'].forEach(function (k) {   // each kind alone must bring the older layout
  BREAKS['g_' + k] = ['guided', AP, k === 'walkthrough' ? 'ins.free_play === false || ins.checklist ||' : k === 'start' ? '(startDef(latest) && !startHidden(latest))' : '!!(ui.scenario || ui.follow || lessonOn() || ins.free_play === false || ins.checklist || ins.scenario_id ||',
    k === 'walkthrough' ? '' : k === 'start' ? 'false' : '!!(ui.follow || lessonOn() || ins.checklist ||', 'guided'];
});
var TRIAL = {   // the same, for --layout=a
  a_overlap: ['trial', PL, "'Dump', v + 512,", "'Dump', v + 380,"],
  a_drawing: ['trial', PL, "'Governor', v + 352,", "'Governor', v + 325,"],
  a_onpipe: ['trial', PL, "'Letdown', 579,", "'Letdown', 566,", 'a_drawing'],
  a_long: ['trial', PC, '.pv-trial .pv-read u { font-size: 12.5px;', '.pv-trial .pv-read u { font-size: 24px;', 'a_overlap'],
  a_joined: ['trial', PL, "L.valve('pvRhrValve', 234,", "L.valve('pvRhrValve', 229,"],
  a_short: ['trial', PL, "L.stand(T_AFW, W - 14, fw[1]);", "L.stand(T_AFW, W - 14, fw[1]); at[T_AFW].p.c[0] += 8; L.valve(AFWV, 0, 0, 1);", 'a_joined'],
  a_lines: ['trial', PL, "[rx, tip + 8]", "[rx, tip - 60]"],
  a_zones: ['trial', PL, "Z('boron', 'Boron', 0, yb, 118,", "Z('boron', 'Boron', 0, yb, 140,"],
  a_small: ['trial', PL, "Z('cooldown', 'Cooldown system', 218, h1, N,", "Z('cooldown', 'Cooldown system', 218, h1, 40,", 'a_zones'],
  a_taps: ['taps', PL, "Z('aux', 'Auxiliary feed valve'", "Z('sg', 'Auxiliary feed valve'"],
  a_home: ['taps', PV, "['imrsjy1m9g', 'imrsjy59pnu']", "['imrsjy1m9g']"],
  a_valves: ['taps', PL, "d.buttonActive({ id: 'imrmtin8wm3' }, s) ? 0 : 1", "d.buttonActive({ id: 'imrmtin8wm3' }, s) ? 1 : 1"],
  a_flow: ['trial', PV, 'active: X.runs(s)', 'active: true'],
  a_shut: ['trial', PL, 'openFrac: f.active ? 1 : ', 'openFrac: ', 'a_flow'],   // cold: letdown comes by the cooldown system with its own valves shut
  a_way: ['trial', PL, 'pms2ktjq4ma: 1,', '', 'a_flow'],
  a_mirror: ['trial', PC, 'transform-box: fill-box; transform-origin: center; transform: scaleX(-1);', ''],
  a_bigtext: ['trial', PC, '  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;', '  ']
};
var arg = process.argv.slice(2).join(' '), layA = /--layout=a\b/.test(arg); if (layA) BREAKS = TRIAL;
var brk = (/--break=(\w+)/.exec(arg) || [])[1];
if (/--injections/.test(arg)) {
  var bad = 0; Object.keys(BREAKS).forEach(function (k) {
    var r = require('child_process').spawnSync(process.execPath, [__filename, '--break=' + k].concat(layA ? ['--layout=a'] : []), { encoding: 'utf8' });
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
/* Every part's own screen: the touch area that opens it, the parts that must be whole on it, and what each reading's line must end on: an item
 * (id), a pipe (~id) or a piece of a drawing (a selector). A screen that is not here fails o_all. What it ends on is where the instrument's
 * figure is true with valves shut and pumps stopped; gone = lines and parts this screen must not draw. */
var CORE = '[data-item="reactorVessel"] [data-role="fuel-pin"]', WALL = '#reactorVessel';
var OWN = {
  pressurizer: { tap: 'Pressurizer', whole: ['pressurizer', 'porv', 'imrppb3kuav', 'imrsi2svtgn'], on: { ims5gprvl7n: '[data-item="pressurizer"] [data-role="pzr-rod"]', level: '[data-item="pressurizer"] [data-role="pzr-normal"]', block: 'imrppb3kuav', bdSafetyStatus: 'bdSafetyValve', bdPrtPress: 'imrsi2svtgn', imsgt6qmdgx: 'pressurizer', pressure: 'pressurizer', ims5gq44zgr: 'pressurizer', ims2jf7fv7m: 'porv', imrsgch20pv: '~pms3tdwi5n9' } },
  sg: { tap: 'Steam generator and feed', whole: ['steamGenerator'], on: { sglevel: 'steamGenerator', imrr1gwi93j: 'steamGenerator', imrr4fnxhlc: '~pms2ktjq4ma', imsgt98wjjc: 'steamGenerator', ims3wm0d0bu: '~pmsgu7y5cn4', imrsgkz4lq0: '~pms31qjbqhy', imrmstovyli: '~pms31ro0qi0' } },
  rods: { tap: 'Control rods', whole: ['reactorVessel'], on: { imrpk4pjcpd: '[data-item="reactorVessel"] [data-bank="control"] [data-role="rv-rod"]', imrpnzfsfcx: '[data-item="reactorVessel"] [data-bank="shutdown"] [data-role="rv-rod"]', ims2jva1ff5: 'reactorVessel', imro6qsncb9: 'reactorVessel', imro6qutiht: 'reactorVessel', imro6rctcgm: 'reactorVessel', bdTrefDev: '[data-item="reactorVessel"] [data-role="rv-plenum"]', imrr4fnxhlc: '[data-item="reactorVessel"] [data-role="hot-outlet"]', imrr4g29a7c: '[data-item="reactorVessel"] [data-role="cold-inlet"]', imro6qpci2d: CORE, g_power: CORE, trip: CORE } },
  turbine: { tap: 'Turbine and generator', whole: ['turbineGenerator', 'condenser', 'imrr45syy4v'], on: { imrppeh5hkb: 'turbineGenerator', bdTurbRpm: 'turbineGenerator', ims3xp168iy: 'condenser', ims3v42jghn: '~pms3l83etan', imrppej8ulo: 'imrr45syy4v' } },
  pumps: { tap: 'Coolant pumps', whole: ['steamGenerator', 'imrobpq4a70'], on: { imrr4fnxhlc: '~pms2ktjq4ma', imrr4g29a7c: 'ims2k1rhzh3', bdSealInjection: 'imrobpq4a70', imsgteavgid: 'imrobpq4a70' } },
  injection: { tap: 'Emergency injection', whole: ['imrppx5n1ay', 'imrppxt2aqd', 'imrobnzlha1', 'ims3vqox0fc'], on: { imrppztrng1: 'imrppxt2aqd', 'n-acc': 'imrppx5n1ay', imrppyp0wfo: 'imrppx5n1ay', imrpq0n2ujv: 'imrppx5n1ay', ims3w1cb6jc: '~pms3ytv6lm2', ims3w1lj7n6: 'imrobnzlha1' } },
  cooldown: { tap: 'Cooldown system', whole: ['pvRhrValve', 'pvRhrPump', 'pvCooler'], on: { imrr4fnxhlc: 'pvRhrTee', imrr4g29a7c: 'ims3x2n4o2p', rhrWord: 'pvRhrValve', 'n-Pump': 'pvRhrPump', 'n-Cooler': 'pvCooler', g_press: 'ims2kt7fu64', bdRhrCooldownRate: '~pmColdSpray' }, gone: ['[data-pipe="pms3ytzwwqw"]', '[data-item="bdSprayTee"] [data-role="tee-flare"]'] },
  charging: { tap: 'Charging', whole: ['imrqp87ueqb', 'imrmsjta95r', 'pvLetdown', 'imrobpq4a70'], on: { imsgti1p0rm: 'ims2k1rhzh3', 'n-Pump': 'imrqp87ueqb', bdSealInjection: 'imrobpq4a70', letdown: 'pvLetdown', 'n-Volume tank': 'imrmsjta95r' } },
  steam: { tap: 'Steam valves', whole: ['imrprmm4u5q', 'imrpp99kx2y', 'imsgu6qi776'], on: { ims3wm0d0bu: '~pmsgu7y5cn4', imsgunuyvon: 'imrprmm4u5q', adv: 'imsgu6qi776', imrr1gwi93j: 'imsgu622dld', msiv: 'imrpp99kx2y' } },
  aux: { tap: 'Auxiliary feed', whole: ['ims2k81zwi8', 'imrpp2g2m8k'], on: { imrmsu1bl4r: 'ims2k81zwi8', imrsgkz4lq0: '~pms31qjbqhy', imrmstovyli: 'imrpp2g2m8k' } }
}, NAMES = Object.keys(OWN);
function ownScreen(a) {   // a part's own screen: what of the parts is cut off, and which lines or readings stand wrong
  var k = a[0], O = a[1], cut = [], bad = [], stray = [], tight = [], B = function (e) { return e.getBoundingClientRect(); }, T = function (id) { return document.querySelector('.pwr-board-stage [data-item="' + id + '"]'); }, sheet = B(document.querySelector('.pv-sheet')).top, C = document.querySelector('.pv-comp:not([hidden])'); if (!C) return { cut: ['no screen'], bad: [], stray: [], tight: [], n: 0 }; var head = B(C.querySelector('.pv-chead')).bottom;
  var W = document.querySelector('.pwr-board-wrap'), q = B(W), s = q.height / W.clientHeight, ins = W.style.clipPath.match(/-?[\d.]+/g).map(Number), V = { l: q.left + ins[3], r: q.right - ins[1], t: q.top + ins[0] * s, b: q.bottom - ins[2] * s }, SPAN = { pressurizer: [88, 567], steamGenerator: [30, 546], reactorVessel: [-26, 600, 132, 423] };   // what is drawn, in the drawing's own units
  O.whole.forEach(function (id) {
    var e = T(id), r = B(e), t = r.top, b = r.bottom, x0 = r.left, x1 = r.right, v = SPAN[id]; if (v) { var m = e.querySelector('svg[viewBox]').getScreenCTM(); t = m.d * v[0] + m.f; b = m.d * v[1] + m.f; if (v[2]) { x0 = m.a * v[2] + m.e; x1 = m.a * v[3] + m.e; } }
    if (!e.checkVisibility({ opacityProperty: true }) || t < Math.max(V.t, head) - 1.5 || b > Math.min(V.b, sheet) + 1.5 || x0 < Math.max(0, V.l) - 1.5 || x1 > Math.min(innerWidth, V.r) + 1.5) cut.push(k + ': ' + id + ' ' + [x0, t, x1, b].map(Math.round) + ' in ' + [V.l, Math.max(V.t, head), V.r, Math.min(V.b, sheet)].map(Math.round));
  });
  /* nothing of the other parts is left in sight: a flange stands on a part that is shown */
  var P = [].filter.call(document.querySelectorAll('.pwr-board-stage [data-item]'), function (e) { return e.checkVisibility({ opacityProperty: true }); }).map(B);
  [].forEach.call(document.querySelectorAll('.pwr-board-stage [data-role="flange"]'), function (f) { if (!f.checkVisibility({ opacityProperty: true }) || f.closest('[data-item]')) return; /* one a shown machine draws itself is its own */ var r = B(f), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; if (x > V.l && x < V.r && y > V.t && y < V.b && !P.some(function (t) { return x > t.left - 9 && x < t.right + 9 && y > t.top - 9 && y < t.bottom + 9; })) stray.push(k + ' ' + Math.round(x) + ',' + Math.round(y)); });
  var R = [].slice.call(C.querySelectorAll('.pv-read')), words = function (e) { return [].filter.call(e.querySelectorAll('i,b'), function (c) { return c.textContent; }).map(function (c) { var g = document.createRange(); g.selectNodeContents(c); return g.getBoundingClientRect(); }); };
  R.forEach(function (e, i) { words(e).forEach(function (a) { if (a.left < 1 || a.right > innerWidth - 1 || a.bottom > sheet + 1 || a.top < head - 1) bad.push(e.textContent + ' out of its room'); R.slice(i + 1).forEach(function (o) { if (words(o).some(function (q) { return Math.min(a.right, q.right) > Math.max(a.left, q.left) && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 2; })) bad.push(e.textContent + ' over ' + o.textContent); }); }); });
  function inked(on, x, y) {   // the drawn shapes themselves, not the box round them
    var pipe = on.charAt(0) === '~', E = document.querySelectorAll('.pwr-board-stage ' + (pipe ? '[data-pipe="' + on.slice(1) + '"]' : /\[/.test(on) ? on.split(', ').join(', .pwr-board-stage ') : '[data-item="' + on + '"]')); if (!E.length) return false;
    return [].some.call(E, function (e) { return [].concat.apply(e.getScreenCTM && e.isPointInFill ? [e] : [], [].slice.call(e.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line'))).some(function (p) { if (!p.checkVisibility({ opacityProperty: true })) return false; var r = B(p); if (x < r.left - 2 || x > r.right + 2 || y < r.top - 2 || y > r.bottom + 2) return false; if (r.width < 14 || r.height < 14) return true; var l = new DOMPoint(x, y).matrixTransform(p.getScreenCTM().inverse()); return p.isPointInStroke(l) || (!pipe && p.isPointInFill(l)); }); });
  }
  var seen = {};
  [].forEach.call(C.querySelectorAll('polyline'), function (l) {
    var of = l.getAttribute('data-of'), id = of.slice(2), e = C.querySelector('.pv-read[data-of="' + of + '"]'), L = l.getScreenCTM(), P = [].map.call(l.points, function (p) { return new DOMPoint(p.x, p.y).matrixTransform(L); }), end = P[P.length - 1]; if (!end) return;
    P.forEach(function (p, i) { if (i && Math.min(Math.abs(p.x - P[i - 1].x), Math.abs(p.y - P[i - 1].y)) > 0.6) bad.push(e.textContent + ' line leans'); });
    for (var d = 0; d < l.getTotalLength(); d += 2) { var c = l.getPointAtLength(d).matrixTransform(L); R.forEach(function (o) { if (words(o).some(function (r) { return c.x > r.left && c.x < r.right && c.y > r.top + 2 && c.y < r.bottom - 2; })) { bad.push(e.textContent + ' line crosses ' + o.textContent); d = 1e9; } }); }
    if (end.x < V.l - 2 || end.x > V.r + 2 || end.y < V.t - 2 || end.y > V.b + 2) bad.push(e.textContent + ' line ends outside the drawing'); seen[id] = 1; if (!O.on[id]) bad.push(id + ' is not in this check\'s table'); else if (!inked(O.on[id], end.x, end.y)) bad.push(e.textContent + ' line ends off its part');
  });
  Object.keys(O.on).forEach(function (i) { if (!seen[i]) bad.push(i + ' has no line'); });
  (O.gone || []).forEach(function (q) { if ([].some.call(document.querySelectorAll('.pwr-board-stage ' + q), function (e) { return e.checkVisibility({ opacityProperty: true }); })) bad.push('still drawn: ' + q); });
  /* the keys: a thumb's size, their words whole, above the bottom bar */
  var bar = B(document.querySelector('.pv-bar')).top; [].forEach.call(document.querySelectorAll('.pv-cc button, .pv-cc .bd-scram, .pv-back'), function (b) { if (!b.checkVisibility({ visibilityProperty: true })) return; var r = B(b), g = document.createRange(), x = b.firstChild && !b.closest('.bd-num-steps') ? (g.selectNodeContents(b), g.getBoundingClientRect()) : null; if (r.width < 43.9 || r.height < 43.9 || r.bottom > bar + 1 || (x && !b.closest('[data-item="imrsk4xz2dm"]') && (x.left < r.left - .5 || x.right > r.right + .5))) tight.push(k + ' ' + b.textContent + ' ' + r.width.toFixed(0) + 'x' + r.height.toFixed(0) + (r.bottom > bar + 1 ? ' under the bar' : '')); });
  var mk = C.querySelector('.pv-mark'), was = [mk.hidden, mk.textContent]; mk.hidden = false; mk.firstChild.nodeValue = (k === 'turbine' ? 'Charging and letdown' : 'Turbine and condenser') + ' +9'; if (mk.scrollHeight > mk.clientHeight + 1 || mk.scrollWidth > mk.clientWidth + 1 || B(mk).right > innerWidth || B(mk).left < B(mk.previousSibling).right) tight.push(k + ' the attention button at its longest, ' + mk.scrollWidth + 'x' + mk.scrollHeight); mk.hidden = was[0]; mk.firstChild.nodeValue = was[1];
  return { cut: cut, bad: bad.map(function (x) { return k + ': ' + x; }), stray: stray, tight: tight, n: R.length };
}
/* Every control and reading of the sheets a screen stands for is on the screen, and each figure is its tile's own. Returns what is not. */
function allOn(k) {
  var L = RD.PhoneView.layout().screens, S = RD.PhoneView.sheetIds(), C = document.querySelector('.pv-comp:not([hidden])'), out = [], AS = { trip: 'bdDtMargin', letdown: 'imsgti0gnpf', adv: 'bdAdvPct', block: 'bdVlvBlock', msiv: 'bdVlvMsiv', rhrWord: 'ims3wg27iif' }, V = function (e) { return e && e.checkVisibility({ visibilityProperty: true }); }, n = 0, by = {};
  [].forEach.call(C.querySelectorAll('.pv-read'), function (e) { var i = e.getAttribute('data-of').slice(2); by[AS[i] || i] = e; });
  Object.keys(S).forEach(function (i) {
    if (!L[S[i]] || L[S[i]].name !== k) return; n++; var t = document.querySelector('.pv-sheet [data-item="' + i + '"]'), r = by[i];
    if (!r) { if (!V(t) && !(t && t.style.visibility === 'hidden')) out.push(k + ': ' + i + ' "' + (t ? t.textContent.slice(0, 20) : '') + '" is missing'); return; }   // a box the board itself hides in AUTO
    var f = r.querySelector('b').textContent.trim(), inp = t.querySelector('input'), tx = (t.textContent + (inp ? inp.value : '')).replace(/\s|MGN/g, '').toLowerCase(); if (!V(r) || !f) out.push(k + ': ' + i + ' is empty'); else if (!/^(open|shut|isolated|in use|no flow|\d+%)$/i.test(f) && tx.indexOf((/^[^\d]*[\d.\/e+-]+/.exec(f) || [f])[0].replace(/\s/g, '').toLowerCase()) < 0) out.push(k + ': ' + r.textContent + ' where the board has ' + tx);
  }); return { out: out, n: n };
}
/* ---- the trial arrangement: what is drawn, point by point, not by the boxes round the parts */
function inkA() {
  var out = { over: [], ink: [], join: [], lines: [], zones: [], flow: [], mirror: [] }, st = document.querySelector('.pwr-board-stage'), LAY = RD.PhoneView.layout(), snap = RD.PwrBoard.lastSnapshot(), I = snap.instruments;
  function box(e) { return e.getBoundingClientRect(); } function meet(a, q, x, y) { return Math.min(a.right, q.right) - Math.max(a.left, q.left) > x && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > y; }
  function words(e) { return [].filter.call(e.querySelectorAll('i,b'), function (c) { return c.textContent.trim(); }).map(function (c) { var g = document.createRange(); g.selectNodeContents(c); return g.getBoundingClientRect(); }); }
  var wrap = box(document.querySelector('.pwr-board-wrap')), R = [].slice.call(document.querySelectorAll('.pv-read')), T = R.map(function (e) { return [e.textContent, words(e), e]; });
  T.forEach(function (t, i) {
    t[1].forEach(function (a) {
      if (a.left < 1 || a.right > innerWidth - 1 || a.top < wrap.top || a.bottom > wrap.bottom) out.over.push(t[0] + ' off the diagram');
      T.slice(i + 1).forEach(function (u) { if (u[1].some(function (q) { return meet(a, q, -1.5, 2.5); })) out.over.push(t[0] + ' over ' + u[0]); });
    });
    [].forEach.call(t[2].querySelectorAll('i,b,u'), function (c) { var f = parseFloat(getComputedStyle(c).fontSize); if (c.textContent.trim() && (f < 11 || (c.tagName === 'B' && innerWidth >= 430 && (f < 15 || f > 17)))) out.over.push('size ' + c.textContent + ' ' + f); });
  });
  [].forEach.call(document.querySelectorAll('.pv-g,.pv-bar button,.pv-top button'), function (e) { if (e.scrollWidth > e.clientWidth + 1) out.over.push('clipped ' + e.textContent); });
  /* every painted shape of the parts and the pipes; the light of a glow and the tower's plume are not in the way */
  var S = [], ids = {}; LAY.items.forEach(function (i) { ids[i[0]] = 1; });
  [].forEach.call(st.querySelectorAll('svg path, svg rect, svg circle, svg ellipse, svg polyline, svg polygon, svg line'), function (g) {
    var tl = g.closest('[data-item]'); if (g.closest('defs,clipPath,mask') || g.hasAttribute('data-port') || g.closest('.pv-over,.pv-sheet') || (tl && !ids[tl.dataset.item])) return;
    var r = box(g); if (!r.width && !r.height) return; if (g.checkVisibility && !g.checkVisibility()) return;
    var c = getComputedStyle(g), p = g, dim = 1; while (p && p !== st) { var q = getComputedStyle(p); if (p.getAttribute('filter') || q.filter !== 'none') return; dim *= parseFloat(q.opacity); p = p.parentNode; }
    var fill = c.fill !== 'none' && dim * parseFloat(c.fillOpacity) > .3, line = c.stroke !== 'none' && dim * parseFloat(c.strokeOpacity) > .3; if (!fill && !line) return;
    S.push([g, r, fill, line, g.getScreenCTM().inverse(), tl ? tl.dataset.item : 'a pipe', parseFloat(c.strokeWidth) * 2]);
  });
  if (S.length < 400) out.ink.push('the drawing was not read (' + S.length + ' shapes)');
  T.forEach(function (t) {
    var own = t[2].classList.contains('pv-c'); if (own) {   // a tank's own name and the steam temperature stand inside their part
      var a = t[1][0], host = /°F/.test(t[0]) ? 'steamGenerator' : /Refuel|water/.test(t[0]) ? 'ims3vqox0fc' : 'imrmsjta95r', h = box(st.querySelector('[data-item="' + host + '"]')); if (a.left < h.left + 2 || a.right > h.right - 2 || a.top < h.top || a.bottom > h.bottom) out.ink.push(t[0] + ' out of its part'); return; }
    var hit = null; t[1].forEach(function (a) {
      S.forEach(function (s) { if (hit || !(Math.min(a.right, s[1].right + s[6]) > Math.max(a.left, s[1].left - s[6]) && Math.min(a.bottom, s[1].bottom + s[6]) > Math.max(a.top, s[1].top - s[6]))) return;
        for (var x = a.left + .5; x <= a.right; x += 3) for (var y = a.top + 3; y <= a.bottom - 3; y += 3) { var p = new DOMPoint(x, y).matrixTransform(s[4]); if ((s[2] && s[0].isPointInFill(p)) || (s[3] && s[0].isPointInStroke(p))) { hit = s[5]; return; } } });
    }); if (hit) out.ink.push(t[0] + ' on ' + hit);
  });
  /* pipes: each end on its port, each run level or upright, and moving only and in the direction the water goes */
  var G = [].slice.call(st.querySelectorAll('[data-pipe]')), UP = { pmsgu7y5cn4: 'steamGenerator', pmsgu7yzs7q: 'imsgu622dld', pmsgu7mar1c: 'imrpp99kx2y', pmsgu156z57: 'imsgu024ehh', pmrr499yfkb: 'imrr45syy4v', pmrr14xbt2h: 'turbineGenerator', pmsgu16h63l: 'imsgu024ehh', pmrr0u9nib3: 'imrprmm4u5q',
    pms2ihy5skm: 'condenser', pmrr0uryodr: 'imrqvzbd9hd', pms31qm4iqh: 'imrobph7xrq', pms31qjbqhy: 'ims31q71cmu', pms31ro0qi0: 'imrpp2g2m8k', pms3kx59u4x: 'ims2k81zwi8', pms2ktktnan: 'reactorVessel', pms2ktjq4ma: 'ims2kt7fu64', pms2kovvgnh: 'steamGenerator', pms2kozvu94: 'ims2k3q7ehq', pms2kp1148p: 'imrobpq4a70',
    pms3yu50gqp: 'ims2k1rhzh3', pmColdSpray: 'ims3yt5oyp8', pms3yu3x86i: 'bdSprayTee', pms3x37ze9p: 'ims3x2n4o2p', pms3ytzwwqw: 'bdSprayTee', pms3ytv6lm2: 'imrobnzlha1', pms3x1rbkod: 'ims3vqox0fc', pms3l178g39: 'imrqp87ueqb', pms3tcop5ni: 'imrppb3kuav', pms3tda86bw: 'pressurizer', pms3tdwi5n9: 'porv', pmSafetyDisch: 'bdSafetyValve',
    pms3l83etan: 'coolingTower', pms3l89l83h: 'condenser', pms3x3czo4r: 'imrppxt2aqd', pms3l053p3x: 'imrppx5n1ay', pvRhr: 'pvRhrTee', pvRhrBack: 'pvCooler', pms3l18h7og: 'ims2k3q7ehq', pms3x29yoq0: 'ims3x01kvp4', pms3x28fhhm: 'imrmsjta95r', pms3xe4ia7n: 'ims3vqox0fc' }, done = {};
  if (G.length !== LAY.pipes.length) out.join.push(G.length + ' pipes drawn of ' + LAY.pipes.length);
  G.forEach(function (g, i) {
    var q = LAY.pipes[i], l = g.childNodes[1].tagName === 'polyline' ? g.childNodes[1] : g.querySelector('polyline'), m = l.getScreenCTM(), L = l.getTotalLength(), e = [0, L].map(function (d) { return l.getPointAtLength(d).matrixTransform(m); }), P = [q[1], q[2]].map(function (r) { if (typeof r !== 'string') return null; var a = r.split('/'), c = st.querySelector('[data-item="' + a[0] + '"] [data-port="' + a[1] + '"]'); if (c) { var b = box(c); return [b.left + b.width / 2, b.top + b.height / 2]; }
      var z = 0; [].forEach.call(st.querySelectorAll('[data-item="' + a[0] + '"] svg polyline'), function (n) { [0, n.getTotalLength()].forEach(function (d) { var w = n.getPointAtLength(d).matrixTransform(n.getScreenCTM()); if (e.some(function (v) { return Math.hypot(v.x - w.x, v.y - w.y) < 2; })) z = [w.x, w.y]; }); }); return z; });   // a tank or the auxiliary feed set: its own pipe ends there
    if (g.getAttribute('data-pipe') !== q[0]) out.join.push('order ' + q[0]);
    var ok = P.every(function (p) { return p === null || (p && e.some(function (z) { return Math.hypot(z.x - p[0], z.y - p[1]) < 2; })); }); if (!ok) out.join.push(q[1] + ' to ' + q[2] + ' is open');
    var pt = l.getAttribute('points').trim().split(/\s+/).map(function (z) { return z.split(',').map(Number); }); if (pt.length === 2 && Math.min(Math.abs(pt[0][0] - pt[1][0]), Math.abs(pt[0][1] - pt[1][1])) > 1.2) out.join.push(q[1] + ' to ' + q[2] + ' leans');
    var f = g.childNodes[2], u = UP[q[0]]; if (!u) { if (q[0] !== 'pms2kupl3b2') out.flow.push('no way known for ' + q[0]); return; } if (done[q[0]]) return; done[q[0]] = 1;
    var ends = [q[1], q[2]].map(function (r) { return typeof r === 'string' ? r.split('/')[0] : ''; }), at = P[ends.indexOf(u)], fp = f.getAttribute('points').trim().split(/\s+/).map(function (z) { return z.split(',').map(Number); }), sg = parseFloat(f.getAttribute('data-dash-sign') || f.getAttribute('data-dash-dir')), src = sg > 0 ? fp[0] : fp[fp.length - 1], M = f.getScreenCTM(), sp = new DOMPoint(src[0], src[1]).matrixTransform(M);
    if (ends.indexOf(u) < 0) out.flow.push(q[0] + ' does not leave ' + u); else if (at && Math.hypot(sp.x - at[0], sp.y - at[1]) > 5) out.flow.push(q[0] + ' runs backwards');
  });
  var RUN = { pvRhr: I.rhr_running === true, pvRhrBack: I.rhr_running === true, pms3ytv6lm2: I.hpi_flow > 1e-4, pms3x1rbkod: I.hpi_flow > 1e-4, pms3x3czo4r: !!I.accumulators_discharging, pms3kx59u4x: I.afw_flow > 1e-4, pmsgu16h63l: I.steam_dump_valve > 10 ? true : I.steam_dump_valve < .5 ? false : null, pms3tdwi5n9: I.porv_indicator === 'open' && snap.control_state.porv_block_open !== false, pms3ytzwwqw: snap.control_state.spray_valve_pct > 1 };
  Object.keys(RUN).forEach(function (k) { var r = RD.PwrBoard.pipeFlowState(k) === 'running'; if (RUN[k] !== null && r !== RUN[k]) out.flow.push(k + (r ? ' moves with no flow' : ' stands still with flow')); });
  [['pvLetdown', 'pms3l18h7og'], ['pvRhrValve', 'pvRhr'], ['imrppxt2aqd', 'pms3x3czo4r'], ['imrpp2g2m8k', 'pms3kx59u4x']].forEach(function (v) { if (RD.PwrBoard.pipeFlowState(v[1]) === 'running' && !(RD.PwrBoardDriver.compProps({ id: v[0] }, snap).openFrac > 0)) out.flow.push(v[0] + ' is drawn shut with water through it'); });
  out.running = Object.keys(RUN).filter(function (k) { return RUN[k]; });
  /* lines: from the reading to its part or pipe */
  var ln = document.querySelectorAll('.pv-leads polyline'), ci = document.querySelectorAll('.pv-leads circle'); if (ln.length < 9) out.lines.push(ln.length + ' lines');
  [].forEach.call(ln, function (l, i) {
    var of = l.getAttribute('data-of'), e = document.querySelector('.pv-read[data-of="' + of + '"]'), p = l.points[0], m = l.getScreenCTM(), a = new DOMPoint(p.x, p.y).matrixTransform(m), c = box(ci[i]), x = c.left + c.width / 2, y = c.top + c.height / 2, part = l.getAttribute('data-part'), n = e ? e.textContent : of;
    var w = e ? words(e) : [], near = Math.min.apply(null, w.map(function (r) { return Math.hypot(Math.max(r.left - a.x, 0, a.x - r.right), Math.max(r.top - a.y, 0, a.y - r.bottom)); })); if (!(near < 12)) out.lines.push(n + ' line starts ' + near.toFixed(0) + ' px off');
    if (!S.some(function (s) { var z = new DOMPoint(x, y).matrixTransform(s[4]); return (part ? s[5] === part : s[5] === 'a pipe') && x > s[1].left - 4 && x < s[1].right + 4 && ((s[2] && s[0].isPointInFill(z)) || (s[3] && s[0].isPointInStroke(z))); })) out.lines.push(n + ' line ends on nothing');
    for (var d = 0, D = l.getTotalLength(); d < D; d += 3) { var k = l.getPointAtLength(d).matrixTransform(m); T.forEach(function (t) { if (t[2] !== e && t[1].some(function (r) { return k.x > r.left && k.x < r.right && k.y > r.top + 2 && k.y < r.bottom - 2; })) { out.lines.push(n + ' line crosses ' + t[0]); d = D; } }); }
  });
  /* touch */
  var Z = [].map.call(document.querySelectorAll('.pv-zone'), function (z) { return [z.getAttribute('aria-label'), box(z)]; }); if (Z.length < 20) out.zones.push(Z.length + ' zones');
  Z.forEach(function (z, i) { if (z[1].width < 43.9 || z[1].height < 43.9) out.zones.push(z[0] + ' ' + z[1].width.toFixed(0) + 'x' + z[1].height.toFixed(0)); Z.slice(i + 1).forEach(function (o) { if (meet(z[1], o[1], 1, 1)) out.zones.push(z[0] + ' over ' + o[0]); }); });
  /* the mirrored hall: the hotwell's numbers read forwards and stand on its right */
  var hw = st.querySelector('[data-role="hotwell-scale"]'), hc = box(st.querySelector('[data-item="condenser"]')); if (!hw || box(hw).left < hc.left + hc.width / 2) out.mirror.push('the hotwell scale is not on the right');
  [].forEach.call(st.querySelectorAll('[data-item] svg text'), function (x) { var tl = x.closest('[data-item]'), n = 1, p = x; if (!ids[tl.dataset.item] || !x.checkVisibility()) return; while (p !== tl) { var m = getComputedStyle(p).transform; if (/^matrix\(-/.test(m)) n = -n; p = p.parentNode; } if (n < 0) out.mirror.push(x.textContent + ' reads backwards'); });
  return out;
}
function longest() {   // every reading at its widest
  var W = { imrppeh5hkb: '100 MW', bdTurbRpm: '1800 rpm', imrppej8ulo: '100%', imsgunuyvon: '100%', adv: '100%', imrr1gwi93j: '1100 psi', ims3wm0d0bu: '1000 gpm', ims3xp168iy: '28 inHg', ims3v42jghn: '100°F', imrsgkz4lq0: '1000 gpm', bdCtmtPress: '-0.1 psig', surWord: '-0.66', ims2jva1ff5: '2500 ppm', bdTrefDev: '-108°F', imrpk4pjcpd: '627/627', ims2jf7fv7m: 'Closed',
    block: 'Open', bdSafetyStatus: 'Lifting', imrsgch20pv: '482°F', imsgt6qmdgx: '100%', ims5gq44zgr: '652°F', ims5gprvl7n: '100%', imrr4fnxhlc: '620°F', imrr4g29a7c: '551°F', injWord: '1000 gpm', rhrWord: 'Isolated', imsgteavgid: '100%', imsgti1p0rm: '60 gpm', letdown: '60 gpm', acc: '100%', imrmstovyli: '400 gpm', imsgt98wjjc: '548°F' }, miss = [];
  [].forEach.call(document.querySelectorAll('.pv-read'), function (e) { var k = e.dataset.of, b = e.querySelector('b'); if (k === 'imsgsup') return; if (!W[k]) return miss.push(k); var m = /^(.*\d)( ?[^\d.]+)$/.exec(W[k]); b.firstChild.nodeValue = m ? m[1] : W[k]; b.querySelector('u').textContent = m ? m[2] : ''; });
  [].forEach.call(document.querySelectorAll('.pv-g'), function (g, i) { g.querySelector('b').textContent = ['100.0', '620', '200', '2236', '100', '100'][i]; });
  return miss;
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
  async function open(w, h, phone, engine, safe) {
    var c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: !!phone, hasTouch: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { errs.push(e.message); }); p.setDefaultTimeout(5000);
    if (safe) await p.route(/phone_view\.(js|css)$/, async function (r) { var q = await r.fetch(), x = await q.text(); r.fulfill({ response: q, body: x.split('env(safe-area-inset-top)').join('59px').split('env(safe-area-inset-bottom)').join('34px') }); });
    await p.goto(url + (engine || 'pwr2') + ''); await p.waitForFunction(function () { return window.RD && RD.__dev && document.querySelector('#viewArea > *'); }, null, { timeout: 30000 }); await p.waitForTimeout(1000);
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
    await p.locator('#missionOverlay [data-mmode="' + mode + '"]').first().tap(); await p.W(400); if (/data-wtstart/.test(sel)) { await p.locator('#missionOverlay ' + sel.replace('wtstart', 'wtopen')).first().tap(); await p.W(200); } await p.locator('#missionOverlay ' + sel).first().tap(); await p.W(1300);
    if (await p.locator('#missionOverlay [data-mconfirm-go]').count()) { await p.locator('#missionOverlay [data-mconfirm-go]').first().tap(); await p.W(1300); }
  }

  async function pause(p) { await p.evaluate(function () { if (RD.__dev.service().running) document.getElementById('playBtn').click(); }); await p.W(250); }
  var PARTS = layA ? {
    trial: async function () {   // sizes, plant states, the browser's text at 120 %, the widest figures
      var SZ = brk ? [[430, 713]] : [[430, 713], [430, 932, 1], [393, 652], [393, 759], [360, 640]], B = { over: [], ink: [], join: [], lines: [], zones: [], flow: [], mirror: [], big: [] }, n = 0, ran = {};
      var ST = [['power'], ['cold'], ['trip', { action: 'scram' }], ['relief', { action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }], ['blackout', { action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }]];
      for (var i = 0; i < SZ.length; i++) {
        var p = await open(SZ[i][0], SZ[i][1], true, 'pwr2&phone=a', SZ[i][2]), z = SZ[i][0] + 'x' + SZ[i][1] + ' ';
        var take = async function (name) { var r = await p.evaluate(inkA); n++; Object.keys(B).forEach(function (k) { (r[k] || []).forEach(function (x) { B[k].push(z + name + ' ' + x); }); }); r.running.forEach(function (x) { ran[x] = 1; }); if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/a_' + name + '_' + SZ[i][0] + 'x' + SZ[i][1] + '.png' }); };
        for (var j = 0; j < (brk === 'a_shut' ? 2 : brk ? 1 : ST.length); j++) {
          if (j) { await fresh(p, ST[j][0] === 'cold' ? 'cold_shutdown' : ''); await p.W(600); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); }); }
          if (ST[j][1]) { var er = await cmd(p, ST[j][1]); if (er && er.type === 'error') B.over.push('could not start ' + ST[j][0] + ' ' + JSON.stringify(er)); }
          if (ST[j][0] === 'relief') { await cmd(p, { action: 'open_porv_manual' }); for (var k = 0; k < 70 && !(await p.evaluate(function () { return RD.PwrBoard.lastSnapshot().instruments.hpi_flow > .02; })); k++) await fast(p, 1); } else if (j) await fast(p, 3);
          await pause(p); await take(ST[j][0]);
        }
        var a = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.pv-read, .pv-g b, .pv-g i'), function (e) { return parseFloat(getComputedStyle(e).fontSize); }); }); await p.evaluate(function () { document.body.style.webkitTextSizeAdjust = '120%'; }); await p.W(300);
        var b = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.pv-read, .pv-g b, .pv-g i'), function (e) { return parseFloat(getComputedStyle(e).fontSize); }); }); if (a.some(function (x, q) { return b[q] > x + .1; })) B.big.push(z + 'text grew');
        var miss = await p.evaluate(longest); if (miss.length) B.over.push('no widest figure for ' + miss); await take('widest'); await p.context().close();
      }
      function say(id, k, what) { var u = B[k].filter(function (x, i, a) { return a.indexOf(x) === i; }); ok(id, !u.length, what + ', ' + n + ' pictures: ' + (u.slice(0, brk ? 4 : 40).join('; ') || 'none')); }
      say('a_overlap', 'over', 'readings on each other, off the diagram, cut off or the wrong size'); say('a_drawing', 'ink', 'readings on a drawn part or pipe'); say('a_joined', 'join', 'pipes open at an end or leaning'); say('a_lines', 'lines', 'lines that miss their reading or part, or cross a reading');
      say('a_zones', 'zones', 'touch areas under 44 px or over each other'); say('a_mirror', 'mirror', 'mirrored words'); say('a_bigtext', 'big', 'text grown by the browser size');
      if (!brk) ['pvRhr', 'pms3ytv6lm2', 'pms3tdwi5n9'].forEach(function (k) { if (!ran[k]) B.flow.push(k + ' never ran in any state'); }); say('a_flow', 'flow', 'pipes that move without flow, stand with flow, or run backwards');
    },
    taps: async function () {   // by touch: every part, every reading; then each valve open against shut
      var p = await open(360, 640, true, 'pwr2&phone=a'), bad = [], n = 0, h = await p.evaluate(function () { return RD.PhoneView.homes(); }), lost = Object.keys(h).filter(function (k) { return !h[k]; }), seen = {};
      var PART = { imrpp99kx2y: 'steam', imrprmm4u5q: 'steam', imsgu6qi776: 'steam', imrr45syy4v: 'turbine', porv: 'relief', imrppb3kuav: 'relief', bdSafetyValve: 'relief', imrsi2svtgn: 'relief', imrppxt2aqd: 'injection', imrppx5n1ay: 'injection', imrobnzlha1: 'injection', ims3vqox0fc: 'injection', imrpp2g2m8k: 'aux', ims2k81zwi8: 'aux', pvLetdown: 'charging', imrqp87ueqb: 'charging', imrmsjta95r: 'charging',
        pvRhrValve: 'cooldown', pvRhrPump: 'cooldown', pvCooler: 'cooldown', reactorVessel: 'rods', pressurizer: 'pressurizer', steamGenerator: 'sg', imrobpq4a70: 'pumps', turbineGenerator: 'turbine', condenser: 'condenser', coolingTower: 'condenser', imrobph7xrq: 'sg', imrqvzbd9hd: 'sg' };
      var pts = await p.evaluate(function (PART) {
        var o = Object.keys(PART).map(function (i) { var r = document.querySelector('.pwr-board-stage [data-item="' + i + '"]').getBoundingClientRect(); return [i, PART[i], r.left + r.width / 2, r.top + r.height / 2]; }), W = { surWord: 'nuclear', injWord: 'injection', rhrWord: 'cooldown', acc: 'injection', letdown: 'charging', block: 'relief', adv: 'steam' };
        [].forEach.call(document.querySelectorAll('.pv-read'), function (e) { var k = e.dataset.of; if (k === 'imsgsup') return; var g = document.createRange(); g.selectNodeContents(e); var r = g.getBoundingClientRect(); o.push([e.textContent, W[k] || RD.PhoneView.homes()[k] || '?' + k, r.left + r.width / 2, r.top + r.height / 2, k]); }); return o;
      }, PART);
      for (var i = 0; i < pts.length; i++) {
        var t = pts[i]; await p.touchscreen.tap(t[2], t[3]); await p.W(60); n++;
        var g = await p.evaluate(function (k) { var o = RD.PhoneView.open(), has = k && !!document.querySelector('.pv-group:not([hidden]) [data-item="' + k + '"]'); RD.PhoneView.closeSheet(); return [o, has]; }, t[4]); seen[g[0]] = 1; if (g[0] !== t[1] && !(t[4] && g[1])) bad.push(t[0] + ' opens ' + g[0]); await p.W(230);
      }
      ok('a_taps', n > 55 && !bad.length, n + ' parts and readings each open their own sheet by touch: ' + (bad.join('; ') || 'all'));
      var need = Object.keys(h).map(function (k) { return h[k]; }).filter(function (k, i, a) { return k && k !== 'bar' && !/^g_/.test(k) && a.indexOf(k) === i && !seen[k]; });
      var zs = await p.evaluate(function () { return RD.PhoneView.layout().zones.map(function (z) { return z[0]; }); }); need = need.filter(function (k) { return zs.indexOf(k) < 0; });
      ok('a_home', !lost.length && !need.length, Object.keys(h).length + ' controls have a sheet and every sheet a place to tap: ' + (lost.concat(need).join(' ') || 'all'));
      await pause(p); var v = await p.evaluate(function () {
        var S0 = JSON.stringify(RD.PwrBoard.lastSnapshot()), bad = [], V = { imrpp99kx2y: ['i', 'msiv_open', true, false], imrr45syy4v: ['i', 'governor_valve', 95, 0], imrprmm4u5q: ['i', 'steam_dump_valve', 60, 0], imsgu6qi776: ['i', 'adv_valve', 80, 0], imrppb3kuav: ['c', 'porv_block_open', true, false], porv: ['i', 'porv_indicator', 'open', 'closed'], bdSafetyValve: ['i', 'safety_relief_active', true, false],
          imrppxt2aqd: ['c', 'accumulator_valve_open', true, false], imrpp2g2m8k: ['i', 'afw_block_open', true, false], pvLetdown: ['c', 'letdown_open', true, false], pvRhrValve: ['i', 'rhr_valve_open', true, false] }, n = 0;
        function look(id, q, val) { var s = JSON.parse(S0); s[q[0] === 'i' ? 'instruments' : 'control_state'][q[1]] = val; if (id === 'pvLetdown') s.control_state.letdown_flow_normalized = s.instruments.letdown_flow = 0; if (id === 'bdSafetyValve') s.metadata.sim_time += val ? 0 : 500; RD.PwrBoard.render(s); var o = [].map.call(document.querySelectorAll('.pwr-board-stage [data-item="' + id + '"] svg *'), function (e) { return (e.getAttribute('transform') || '') + (e.style.transform || '') + (e.getAttribute('d') || '') + (e.tagName === 'rect' ? e.getAttribute('height') + e.getAttribute('y') : ''); }).join('|'); return o; }
        Object.keys(V).forEach(function (id) { n++; var a = look(id, V[id], V[id][2]), b = look(id, V[id], V[id][3]); if (a === b) bad.push(id); }); RD.PwrBoard.render(JSON.parse(S0)); return { n: n, bad: bad };
      });
      ok('a_valves', v.n === 11 && !v.bad.length, v.n + ' drawn valves look different open and shut: ' + (v.bad.join(' ') || 'all')); await p.context().close();
    }
  } : {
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
            var B = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.bd-num-frame input'), function (i) { return !i.disabled && !i.readOnly && i.closest('[data-item]') && !RD.PwrBoardDriver.numberHidden({ id: i.closest('[data-item]').getAttribute('data-item') }, RD.PwrBoard.lastSnapshot()); }).map(function (i) { var t = i.closest('[data-item]'), g = t.closest('.pv-group'); return [t.getAttribute('data-item'), g && RD.PhoneView.sheets()[[].indexOf.call(g.parentNode.querySelectorAll('.pv-group'), g)]]; }); });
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
      ok('words', tx.length > 500 && /Tap a machine/.test(tx) && !/Tap a tab/.test(tx) && !/F11|hover/i.test(tx), 'the Instructor and Help speak of tapping, not of F11 or hovering: ' + ((/.{20}(F11|hover).{10}/i.exec(tx) || ['clean'])[0])); await key(p, 'Instructor');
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
      var p = await open(393, 760, true, 'pwr2&opener=1&lesson1=1&flags=+openers'), out = [], txt = [], K = [['walkthrough', 'walkthroughs', '[data-wtstart="pwr_lower_power"]'], ['scenario', 'accidents', '[data-mscenario="three_mile_island"]'], ['lesson', 'lessons', '[data-mlesson]'], ['start'], ['opener']];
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
    /* ---- the overview prototype */
    oscreens: async function () {   // a part's own screen: the whole part in sight, each line level or square, on its own part and over no reading; every control and reading of its sheet
      var SZ = brk ? [[360, 640], [375, 548]] : [[360, 640], [393, 760], [375, 548]], ST = brk ? ['hot_full_power'] : ['hot_full_power', 'cold_shutdown'], X = { cut: [], bad: [], stray: [], tight: [] }, miss = [], n = 0, m = 0, i, j, h, r, w;
      for (i = 0; i < SZ.length; i++) {
        var p = await open(SZ[i][0], SZ[i][1], true, 'pwr2&phone=overview'); await pause(p);
        for (h = 0; h < ST.length; h++) {
          if (h) { await fresh(p, ST[h]); await p.W(900); await pause(p); }
          for (j = 0; j < NAMES.length; j++) {
            var z = SZ[i].join('x') + (h ? ' cold ' : ' '); await zone(p, OWN[NAMES[j]].tap); await p.W(250);
            if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/o_' + NAMES[j] + (h ? '_cold_' : '_') + SZ[i].join('x') + '.png' });
            r = await p.evaluate(ownScreen, [NAMES[j], OWN[NAMES[j]]]); n += r.n; Object.keys(X).forEach(function (q) { X[q] = X[q].concat(r[q].map(function (x) { return z + x; })); });
            if (r.cut[0] === 'no screen') continue; w = await p.evaluate(allOn, NAMES[j]); m += w.n; miss = miss.concat(w.out.map(function (x) { return z + x; })); await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); await p.W(150);
          }
        }
        if (i < SZ.length - 1) await p.context().close();
      }
      /* the sheets that stay, and no screen without a row in the table above */
      w = await p.evaluate(function () { var L = RD.PhoneView.layout().screens, k = {}; Object.keys(L).forEach(function (x) { k[L[x].name] = 1; }); return [Object.keys(k).sort().join(), RD.PhoneView.sheets().filter(function (x) { return !L[x] && !/^g_/.test(x); }).sort().join()]; });
      if (w[0] !== NAMES.slice().sort().join()) miss.push('screens ' + w[0]); if (w[1] !== 'boron,containment') miss.push('sheets ' + w[1]);
      ok('o_vessel', !X.cut.length, 'overview: the parts are whole on their own screens, ' + NAMES.length + ' screens, ' + SZ.length + ' sizes, ' + ST.length + ' plant states: ' + (X.cut.slice(0, 5).join('; ') || 'all')); ok('o_lines', !X.bad.length, 'overview: ' + n + ' readings round them, every line level or square, on its own part and over no reading: ' + (X.bad.slice(0, 6).join('; ') || 'all'));
      ok('o_alone', !X.stray.length, 'overview: nothing of another part is left in sight on them: ' + (X.stray.slice(0, 5).join('; ') || 'nothing')); ok('o_screenkeys', !X.tight.length, 'overview: their keys are 44 px or more, above the bottom bar, their words whole: ' + (X.tight.slice(0, 5).join('; ') || 'all'));
      ok('o_all', m > 90 * ST.length * SZ.length && !miss.length, 'overview: ' + m + ' controls and readings of the sheets are on them, each figure its tile\'s own; boron and containment keep a sheet: ' + (miss.slice(0, 6).join('; ') || 'all'));
      /* the box under Steam to air sets a pressure in AUTO and the valve's position in MAN; its name changes with the press, also while paused */
      await fresh(p); await p.W(900); await pause(p); await zone(p, OWN.steam.tap); await p.W(300); var name = function () { return p.evaluate(function () { return document.querySelector('.pv-cc:has([data-item="bdAdvSp"]) .pv-lab').textContent + (RD.__dev.service().running ? ', running' : ''); }); }, said = [await name()];
      for (i = 0; i < 2; i++) { await p.locator('.pv-cc [data-item="' + ['bdAdvMan', 'bdAdvAuto'][i] + '"] button').tap(); await p.W(250); said.push(await name()); } await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); await p.W(150);
      ok('o_mode', said.join('; ') === 'Opens to air at, psi; Valve open, %; Opens to air at, psi', 'overview, paused: the box under Steam to air is named for what it sets, in AUTO, MAN and AUTO again: ' + said.join('; '));
      /* the tray's keys come over to the reactor's and the turbine's screens and go back; a rod key held there lets go with the screen */
      var lent = []; await fresh(p); await p.W(900); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); });
      for (i = 0; i < 2; i++) { await key(p, 'Controls'); await p.W(200); await p.locator('.pv-tabs .pv-key', { hasText: ['Rods', 'Turbine'][i] }).tap(); await p.W(200); await p.locator('.pv-tabs .pv-more').tap(); await p.W(300); r = await p.evaluate(function () { return [RD.PhoneView.open(), document.querySelectorAll('.pv-cc [data-item="imrpk6qzjq8"], .pv-cc [data-item="imro8rmka2y"]').length]; }); if (r[0] !== ['rods', 'turbine'][i] || r[1] !== 1) lent.push('More opens ' + r); await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); await p.W(200); r = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.pv-tray .pv-t button, .pv-tray .pv-t input'), function (e) { return e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().height > 30; }).length; }); if (r < 5) lent.push('the tray has ' + r + ' keys after it'); await key(p, 'Controls'); await p.W(200); }
      await zone(p, 'Control rods'); await p.W(300); var r0 = await rods(p); await touch(p, '.pv-cc [data-item="imrpk79mwng"]'); await p.W(1500); var r1 = await rods(p); await p.evaluate(function () { RD.PhoneView.closeSheet(); }); await p.W(300); var r2 = await rods(p); await p.W(900); var r3 = await rods(p); await lift(p);
      if (!(r1 < r0) || r3 !== r2) lent.push('INSERT held on the screen: ' + [r0, r1] + ', after closing it ' + [r2, r3]);
      ok('o_lent', !lent.length, 'overview: the rod and load keys go to their screens and back to the tray, and a held rod key lets go when its screen closes: ' + (lent.join('; ') || 'yes')); await p.context().close();
    },
    otray: async function () {   // the control tray stands over no reading of the overview, and every key takes a thumb
      var SZ = brk ? [[360, 640]] : [[375, 548], [360, 640], [390, 664], [393, 760], [430, 932]], bad = [], small = [], n = 0;
      for (var i = 0; i < SZ.length; i++) {
        var p = await open(SZ[i][0], SZ[i][1], true, 'pwr2&phone=overview'), z = SZ[i].join('x') + ' ', K = ['Rods', 'Turbine', 'Boron'], up = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.pv-over .pv-read'), function (e) { return e.checkVisibility({ visibilityProperty: true }); }).length; }); await key(p, 'Controls');
        for (var j = 0; j < 3; j++) {
          await p.locator('.pv-tabs .pv-key', { hasText: K[j] }).tap(); await p.W(400); if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/o_tray' + K[j] + '_' + SZ[i].join('x') + '.png' });
          var r = await p.evaluate(function (up) {
            var bad = [], small = [], B = function (e) { return e.getBoundingClientRect(); }, V = function (e) { return e.checkVisibility({ visibilityProperty: true }); }, t = B(document.querySelector('.pv-sheet.pv-tray')), bar = B(document.querySelector('.pv-bar')).top, R = [].filter.call(document.querySelectorAll('.pv-over .pv-read'), V), names = R.map(function (e) { return e.textContent; }).join(' ');
            R.forEach(function (e) { if (!/^(Refuel|Volume|water|tank)$/.test(e.textContent) && B(e).bottom > t.top + 0.5) bad.push(e.textContent + ' ' + (B(e).bottom - t.top).toFixed(0) + ' px'); }); ['Output', 'Boron', 'Rods out', 'Hot', 'Cold', 'Flow', 'Steam', 'Feed'].forEach(function (x) { if (innerHeight < 600 && /^(Cold|Flow)$/.test(x)) return; /* no room there: oshort asks for the button that names them */ if (names.indexOf(x) < 0) bad.push(x + ' is gone'); });
            var K = [].filter.call(document.querySelectorAll('.pv-tray button'), V); K.forEach(function (k) { var r = B(k); if (r.width < 43.9 || r.height < 43.9 || r.bottom > bar + 1) small.push(k.textContent + ' ' + r.width.toFixed(0) + 'x' + r.height.toFixed(0)); }); return { bad: bad, small: small, n: K.length };
          }, up); n += r.n; bad = bad.concat(r.bad.map(function (x) { return z + K[j] + ' ' + x; })); small = small.concat(r.small.map(function (x) { return z + x; }));
        } await p.context().close();
      }
      ok('o_tray', !bad.length, 'overview: the control tray covers no reading of the whole plant: ' + (bad.slice(0, 5).join('; ') || SZ.length + ' sizes')); ok('o_touch', n >= 9 * SZ.length && !small.length, 'overview: ' + n + ' tray keys at least 44 px each way and clear of the bar: ' + (small.slice(0, 5).join('; ') || 'all'));
    },
    orank: async function () {   // the button that says what needs attention names the most important problem first: priority, then protection, then the newest
      var p = await open(360, 640, true, 'pwr2&phone=overview'), out = []; await pause(p); await sheet(p, 'containment');
      var C = [['priority', [['cond_vac_low', 'caution'], ['rcp_cavitation', 'warning'], ['sg_level_lolo', 'critical'], ['charging_high', 'caution']], 'Steam generator +3'], ['priority, given the other way', [['sg_level_lolo', 'critical'], ['rcp_cavitation', 'warning'], ['cond_vac_low', 'caution']], 'Steam generator +2'],
        ['protection', [['pzr_pressure_low', 'warning'], ['rcp_cavitation', 'warning']], 'Pressurizer +1'], ['newest', [['charging_high', 'caution'], ['cond_vac_low', 'caution']], 'Turbine and condenser +1'], ['none', [], '']];
      for (var i = 0; i < C.length; i++) {
        var got = await p.evaluate(async function (L) {   // the live snapshot with these alarms in it, coming in one after another
          var s = JSON.parse(JSON.stringify(RD.__dev.service().assembleSnapshot())), A = []; s.alarms = A; RD.PhoneView.tick(s);
          for (var i = 0; i < L.length; i++) { A.push({ id: L[i][0], priority: L[i][1], state: 'active_unacknowledged' }); RD.PhoneView.tick(s); await new Promise(function (d) { setTimeout(d, 30); }); }
          var m = document.querySelector('.pv-shead .pv-mark'); return m.hidden ? '' : m.textContent;
        }, C[i][1]); if (C[i][2] ? got !== C[i][2] : /\+/.test(got)) out.push(C[i][0] + ': "' + got + '" for "' + C[i][2] + '"'); if (i < C.length - 1) { await p.context().close(); p = await open(360, 640, true, 'pwr2&phone=overview'); await pause(p); await sheet(p, 'containment'); }
      }
      if (!brk) { await fresh(p); await p.W(500); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); }); await cmd(p, { action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }); await fast(p, 6); await sheet(p, 'condenser'); await p.W(500);
        var b = await p.evaluate(function () { return document.querySelector('.pv-shead .pv-mark').textContent; }); if (!/^Coolant pumps/.test(b)) out.push('a blackout names "' + b + '"'); }
      ok('o_first', !out.length, 'overview: the attention button names the most important problem first (priority, protection, newest; a blackout names the coolant pumps): ' + (out.join('; ') || 'all')); await p.context().close();
    },
    ohold: async function () {   // the tray's plus: a press is one step, held it speeds up, and it stops with the finger, off the key and off the page
      var p = await open(360, 640, true, 'pwr2&phone=overview'), S = '[data-item="imrpq29jo7t"]', at = await (async function () { await key(p, 'Controls'); await p.locator('.pv-tabs .pv-key', { hasText: 'Boron' }).tap(); await p.W(400); return p.evaluate(function (s) { var r = document.querySelector(s + ' .bd-num-steps button').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, S); })();
      /* what the key has asked for, not what the box shows: on a slow machine the box is a paint behind the plant */
      await p.evaluate(function (s) { var d = RD.PwrBoardDriver, f = d.onNumber; window.ASKED = +document.querySelector(s + ' input').value; d.onNumber = function (i, v) { window.ASKED = v; return f.apply(d, arguments); }; }, S);
      var v = function () { return p.evaluate(function () { return window.ASKED; }); }, down = function () { return p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at[0], y: at[1] }] }); }, a = await v(), o = {}, c;
      var still = async function () { await p.W(60); var x = await v(); await p.W(600); return await v() - x; };
      await down(); await p.W(90); await lift(p); await p.W(700); o.tap = await v() - a;
      await down(); await p.W(500); a = await v(); await p.W(700); c = await v(); o.slow = c - a; await p.W(700); a = await v(); await p.W(700); o.fast = await v() - a; await lift(p); o.release = await still();
      await down(); await p.W(700); a = await v(); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at[0] - 90, y: at[1] }] }); o.off = await still(); await lift(p);
      await down(); await p.W(700); await p.evaluate(function () { window.dispatchEvent(new Event('blur')); }); o.blur = await still(); await lift(p);
      await down(); await p.W(700); await p.evaluate(function () { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); o.hidden = await still(); await lift(p);
      /* a second finger resting on the tray, on nothing: the first one still lets go when it slides off */
      var rest = await p.evaluate(function () { var r = document.querySelector('.pv-tray .pv-tabs').getBoundingClientRect(); return { x: r.left + 20, y: r.bottom + 1, id: 2 }; }), one = { x: at[0], y: at[1], id: 1 };
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [one] }); await p.W(300); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [one, rest] }); await p.W(500); a = await v(); await p.W(400); o.both = await v() - a;
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at[0] - 90, y: at[1], id: 1 }, rest] }); o.second = await still(); await lift(p);
      ok('o_second', o.both > 0 && !o.second, 'overview: with a second finger resting on the tray the key still counts (' + o.both + ') and still stops when its own finger slides off (steps after: ' + o.second + ')');
      ok('o_step', o.tap === 1, 'overview: one press of the tray\'s plus is one step (' + o.tap + ')'); ok('o_faster', o.slow > 1 && o.fast > 3 * o.slow, 'overview: held, it speeds up (' + o.slow + ' steps in 0.7 s, later ' + o.fast + ')');
      ok('o_stops', !o.release && !o.off && !o.blur && !o.hidden, 'overview: it stops with the finger, off the key and off the page (steps after: release ' + o.release + ', slid off ' + o.off + ', focus lost ' + o.blur + ', page hidden ' + o.hidden + ')'); await p.context().close();
    },
    oturn: async function () {   // the phone turned on its side and back, or another plant state started, with something open: both arrangements work
      var p = await open(360, 640, true, 'pwr2&phone=overview'), bad = [], see = function () { return p.evaluate(function () { var w = document.querySelector('.pwr-board-wrap'), r = w.getBoundingClientRect(); return { n: [].filter.call(document.querySelectorAll('.pwr-board-stage [data-item]'), function (e) { return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).length, cut: !!(w.style.clipPath || w.style.transform || document.querySelector('.pwr-board-stage').style.scale), in: document.querySelector('.app').classList.contains('pv-incomp'), on: RD.PhoneView.active() }; }); };
      var up = (await see()).n; await p.setViewportSize({ width: 640, height: 360 }); await p.W(900); var side = (await see()).n; await p.setViewportSize({ width: 360, height: 640 }); await p.W(900);
      var N = NAMES.length, T = NAMES.map(function (k) { return ['the screen ' + k, OWN[k].tap]; }).concat([['a sheet', 'Containment'], ['the tray', null, 'Controls'], ['the chart', null, 'Chart']]);
      for (var i = 0; i < T.length && !bad.length; i++) for (var j = 0; j < 2 && !bad.length; j++) {
        if (T[i][1]) await zone(p, T[i][1]); else await key(p, T[i][2]); await p.W(400);
        var on1 = await p.evaluate(function () { return !!(RD.PhoneView.open() || RD.PhoneView.panel() || document.querySelector('.pv-sheet.pv-tray')); }); if (!on1) bad.push(T[i][0] + ' did not open'); var a, nm = T[i][0] + (j ? ', another start' : ', turned');
        if (!j) { await p.setViewportSize({ width: 640, height: 360 }); await p.W(900); a = await see(); if (a.on || a.n !== side || a.cut || a.in) bad.push(nm + ' on its side: ' + JSON.stringify(a) + ' for ' + side); await p.setViewportSize({ width: 360, height: 640 }); await p.W(900); }
        else { await fresh(p, i % 2 ? '' : 'cold_shutdown'); await p.W(900); }
        a = await see(); if (!a.on || a.n !== up || a.cut || a.in) bad.push(nm + ' upright: ' + JSON.stringify(a) + ' for ' + up);
        if (await p.locator('.pv-sheet.pv-tray').count()) { await key(p, 'Controls'); await p.W(200); }
        if (i < N && !j && !bad.length) { await zone(p, T[i][1]); await p.W(400); if (!(await p.locator('.pv-comp:not([hidden])').count())) bad.push(nm + ': the screen does not open again'); await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); await p.W(300); }
      }
      ok('o_turned', up > 30 && side > 150 && !bad.length, 'overview: turned on its side and back, and restarted, with each screen, a sheet, the tray and the chart open, the whole drawing stands (' + up + ' parts upright, ' + side + ' on its side): ' + (bad.slice(0, 3).join('; ') || 'all')); await p.context().close();
    },
    oresize: async function () {   // the size changes with something open: the screen fits the new size, and the plant after it is that of a page opened at that size
      var SZ = brk ? [[360, 560], [360, 640]] : [[360, 560], [393, 760], [375, 640], [360, 640]], bad = [], base = {}, n = 0, z, i, j, p;
      function stand(p) { return p.evaluate(function () { var o = { stage: document.querySelector('.pwr-board-stage').style.transform.match(/-?[\d.]+/g).map(Number) }; [].forEach.call(document.querySelectorAll('.pv-over .pv-read'), function (e) { var r = e.getBoundingClientRect(); o[e.getAttribute('data-of')] = [r.left, r.top]; }); return o; }); }
      function differ(a, b) { var out = Object.keys(b).filter(function (k) { return !a[k] || a[k].some(function (v, i) { return Math.abs(v - b[k][i]) > (k === 'stage' && i === 2 ? 0.001 : 1); }); }); return out.length ? out.length + ' off, ' + out[0] + ' ' + JSON.stringify(a[out[0]]) + ' for ' + JSON.stringify(b[out[0]]) : ''; }
      for (i = 0; i < SZ.length; i++) { p = await open(SZ[i][0], SZ[i][1], true, 'pwr2&phone=overview'); await pause(p); base[SZ[i]] = await stand(p); await p.context().close(); }
      p = await open(360, 640, true, 'pwr2&phone=overview'); await pause(p);
      var N = NAMES.length, T = NAMES.map(function (k) { return [OWN[k].tap, k]; }).concat([['Containment'], [null, 'Chart']]);
      async function size(s) { await p.setViewportSize({ width: s[0], height: s[1] }); await p.W(700); }
      for (j = 0; j < T.length; j++) {
        async function up() { if (T[j][0]) await zone(p, T[j][0]); else await key(p, 'Chart'); await p.W(400); }
        async function down() { if (j < N) await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); else if (j === N) await sheet(p, null); else await key(p, 'Chart'); await p.W(900); }
        await up(); if (j < N) for (i = 0; i < SZ.length; i++) {   // through every size with the screen open, and back to the first
          await size(SZ[i]); z = T[j][0] + ' at ' + SZ[i].join('x') + ': '; if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/o_resize' + j + '_' + SZ[i].join('x') + '.png' });
          var r = await p.evaluate(ownScreen, [T[j][1], OWN[T[j][1]]]); n++; bad = bad.concat(r.cut.concat(r.bad, r.stray).map(function (x) { return z + x; }));
        }
        if (bad.length) break; await down(); var d = differ(await stand(p), base['360,640']); if (d) bad.push(T[j][0] + ', back at the first size, then the plant: ' + d);
        if (j < 2 || j >= N) for (i = 0; i < SZ.length; i++) { await up(); await size(SZ[i]); await down(); n++; d = differ(await stand(p), base[SZ[i]]); if (d) bad.push((T[j][0] || 'the chart') + ' closed at ' + SZ[i].join('x') + ', the plant: ' + d); }
      }
      ok('o_resized', !bad.length, 'overview: ' + n + ' changes of size with a screen, a sheet or the chart open: the part stays whole with its lines on it, and the plant after it stands as on a page opened at that size: ' + (bad.slice(0, 3).join('; ') || 'all'));
      /* the drawing is gone before its screen is closed */
      var gone = await p.evaluate(function () { RD.PhoneView.closeSheet(); document.querySelector('.pv-zone[aria-label="Pressurizer"]').click(); if (!document.querySelector('.app').classList.contains('pv-incomp')) return 'the screen did not open'; var w = document.querySelector('.pwr-board-wrap'); w.parentNode.removeChild(w); try { RD.__dev.switchEngine('pwr2', 'cold_shutdown'); } catch (e) { return e.message; } return document.querySelector('.pwr-board-wrap') && !document.querySelector('.app').classList.contains('pv-incomp') ? '' : 'no new drawing'; });
      ok('o_gone', !gone, 'overview: with a screen open and its drawing already gone, another plant state still starts: ' + (gone || 'yes')); await p.context().close();
    },
    osbo: async function () {   // a station blackout names what it stopped, and the cooldown system's word says so
      var C = [['cold_shutdown', true, /^Cooldown system/, 'No flow'], ['cold_shutdown', false, /^Coolant pumps/, 'Isolated'], ['hot_full_power', false, /^Coolant pumps/, 'Isolated']], bad = [], said = [];
      var p = await open(360, 640, true, 'pwr2&phone=overview');
      for (var i = 0; i < C.length; i++) {
        await fresh(p, C[i][0]); await p.W(600); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); });
        var W = function () { return p.evaluate(function () { var e = document.querySelector('.pv-over .pv-read[data-of="rhrWord"]'), b = e.querySelector('b'); return [b.textContent, getComputedStyle(b).color, e.checkVisibility({ visibilityProperty: true })]; }); }, w = await W(), z = C[i][0] + (C[i][1] ? ', cooldown system lined up' : '') + ': ';
        if (C[i][0] === 'cold_shutdown') { if (w[0] !== 'In use' || w[1] === 'rgb(255, 106, 77)') bad.push(z + 'before the blackout ' + w); if (!C[i][1]) await cmd(p, { action: 'set_rhr', active: false }); }
        await cmd(p, { action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }); for (var k = 0; k < 40 && !(await p.evaluate(function () { return RD.PwrBoard.lastSnapshot().alarms.some(function (a) { return a.id === 'sbo' && a.state !== 'clear'; }); })); k++) await p.W(250); await p.W(1500); await pause(p);
        w = await W(); if (w[0] !== C[i][3] || (C[i][1] && (w[1] !== 'rgb(255, 106, 77)' || !w[2]))) bad.push(z + 'Cooldown reads ' + w); if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/o_sbo' + i + '.png' });
        await zone(p, 'Steam generator and feed'); await p.W(400); var m = await p.evaluate(function () { var m = document.querySelector('.pv-comp:not([hidden]) .pv-mark'); return [m.hidden ? '' : m.textContent, m.classList.contains('pv-red')]; }); said.push(m[0]); if (!C[i][2].test(m[0]) || !m[1]) bad.push(z + 'the button says "' + m[0] + '"' + (m[1] ? '' : ', not red'));
        await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); await p.W(300);
      }
      ok('o_sbo', !bad.length, 'overview: a blackout is named, in red, by the cooldown system where it was lined up (its word then "No flow") and by the coolant pumps elsewhere ("' + said.join('", "') + '"): ' + (bad.slice(0, 3).join('; ') || 'all three')); await p.context().close();
    },
    oshort: async function () {   // small phones: nothing prints over another reading, a red reading under the tray is named, every key is in reach
      var SZ = brk ? [[375, 548]] : [[375, 548], [360, 560], [320, 568]], over = [], mark = [], box = [], word = [], bent = [];
      for (var i = 0; i < SZ.length; i++) {
        var p = await open(SZ[i][0], SZ[i][1], true, 'pwr2&phone=overview'), z = SZ[i].join('x') + ' ';
        var su = await p.evaluate(function () { return document.querySelector('[data-pipe="pms2kupl3b2"] polyline').getAttribute('points').trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); }); }), en = su[su.length - 1]; if (Math.abs(su[0][0] - en[0]) > 0.3 || en[1] > su[0][1] - 3) bent.push(z + su.join(' '));
        for (var j = 0; j < NAMES.length; j++) {
          await zone(p, OWN[NAMES[j]].tap); await p.W(300);
          bent = bent.concat((await p.evaluate(function () {   // each box in use: its unit clear of the digits and of the keys, and both signs whole
            return [].filter.call(document.querySelectorAll('.pv-cc .bd-num-frame'), function (f) { return f.checkVisibility(); }).filter(function (f) {
              var i = f.querySelector('input'), u = f.querySelector('.bd-num-unit'), c = document.createElement('canvas').getContext('2d'), s = getComputedStyle(i), I = i.getBoundingClientRect(); c.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; var end = I.left + I.width / 2 + c.measureText(i.value).width / 2, mid = I.top + I.height / 2 + parseFloat(s.fontSize) * 0.36, U = u && u.textContent ? u.getBoundingClientRect() : null, k = f.querySelector('.bd-num-steps button').getBoundingClientRect();
              return (U && ((U.left < end - 0.5 && U.top < mid - 1.5) || U.right > k.left + 0.5)) || [].some.call(f.querySelectorAll('.bd-num-steps button'), function (b) { return getComputedStyle(b, '::before').clipPath !== 'none'; });
            }).map(function (f) { return f.closest('[data-item]').dataset.item; });
          })).map(function (x) { return z + NAMES[j] + ' box ' + x; }));
          box = box.concat((await p.evaluate(function () { var bar = document.querySelector('.pv-bar').getBoundingClientRect().top, C = [].filter.call(document.querySelectorAll('.pv-cc'), function (e) { return e.checkVisibility(); }), o = C.filter(function (e) { return e.getBoundingClientRect().bottom > bar + 1; }).map(function (e) { return e.textContent + ' ' + (e.getBoundingClientRect().bottom - bar).toFixed(0) + ' px under the bar'; }); if (!C.length) o.push('no keys'); return o; })).map(function (x) { return z + NAMES[j] + ' ' + x; }));
          if (NAMES[j] === 'sg') { var W = function () { return p.evaluate(function () { var l = document.querySelector('.pv-cc:has([data-item="imrsgjmrjfg"]) .pv-lab'), t = l.querySelector('.bd-value'), k = document.querySelector('[data-item="imrsgjmrjfg"]').getBoundingClientRect(); return !t ? 'none' : t.checkVisibility() && t.getBoundingClientRect().bottom <= k.top + 1 ? l.textContent.trim() : 'hidden'; }); }, w1 = await W(); await p.locator('[data-item="imrsgjuh7l0"] button, button[data-item="imrsgjuh7l0"]').first().tap(); await p.W(900); var w2 = await W(); if (!/^Feed ?HOLDING$/.test(w1) || !/^Feed ?MANUAL$/.test(w2)) word.push(z + w1 + ', by hand ' + w2); }
          await p.locator('.pv-comp:not([hidden]) .pv-back').tap(); await p.W(300);
        }
        await fresh(p); await p.W(600); await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); }); await cmd(p, { action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }); await fast(p, 1);
        for (var k = 0; k < 40 && !(await p.evaluate(function () { var s = RD.PwrBoard.lastSnapshot(); return s.instruments.porv_indicator === 'open' && s.alarms.some(function (a) { return a.id === 'rcp_trip' && a.state !== 'clear'; }); })); k++) await p.W(250); await pause(p);
        if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/o_blackout_' + SZ[i].join('x') + '.png' });
        over = over.concat((await p.evaluate(function () {
          var R = [].filter.call(document.querySelectorAll('.pv-over .pv-read'), function (e) { return e.checkVisibility({ visibilityProperty: true }); }), out = [], w = function (e) { return [].map.call(e.querySelectorAll('i,b'), function (c) { var g = document.createRange(); g.selectNodeContents(c); return g.getBoundingClientRect(); }).filter(function (r) { return r.width; }); };
          if (!R.some(function (e) { return /^Relief/.test(e.textContent); })) out.push('Relief is not shown');
          R.forEach(function (e, i) { R.slice(i + 1).forEach(function (o) { if (w(e).some(function (a) { return w(o).some(function (q) { return Math.min(a.right, q.right) > Math.max(a.left, q.left) && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 4; /* the letters stand 3 px inside these boxes */ }); })) out.push(e.textContent + ' over ' + o.textContent); }); }); return out;
        })).map(function (x) { return z + x; }));
        await key(p, 'Controls'); await p.W(400); if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/o_blacktray_' + SZ[i].join('x') + '.png' });
        var m = await p.evaluate(function () { var m = document.querySelector('.pv-tmark'), u = [].filter.call(document.querySelectorAll('.pv-over .pv-read'), function (e) { return e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().bottom > document.querySelector('.pv-tray').getBoundingClientRect().top + 0.5; }).length; return [u ? u + ' cut by the tray' : m.hidden ? '' : m.textContent, m.classList.contains('pv-red')]; }); if (!/^Flow \+\d/.test(m[0]) || !m[1]) mark.push(z + '"' + m[0] + '"' + (m[1] ? '' : ' not red'));
        else { await p.locator('.pv-tmark').tap(); await p.W(300); var o = await p.evaluate(function () { return RD.PhoneView.open(); }); if (o !== 'pumps') mark.push(z + 'opens ' + o); }
        await p.context().close();
      }
      p = await open(360, 500, true, 'pwr2&phone=overview'); await zone(p, 'Pressurizer'); await p.W(400);   // shorter still: the keys scroll, and say so
      var q = await p.evaluate(async function () { var S = document.querySelector('.pv-sheet'), b = S.querySelector('.pv-sbody'), a = getComputedStyle(S, '::after').content; b.scrollTop = 999; await new Promise(function (d) { setTimeout(d, 200); }); var l = [].filter.call(document.querySelectorAll('.pv-cc'), function (e) { return e.checkVisibility(); }).pop().getBoundingClientRect(); return [a, getComputedStyle(S, '::after').content, l.bottom <= document.querySelector('.pv-bar').getBoundingClientRect().top + 1]; });
      if (!/More below/.test(q[0]) || q[1] !== 'none' || !q[2]) box.push('360x500 ' + JSON.stringify(q)); await p.context().close();
      ok('o_surge', !bent.length, 'overview: the surge pipe runs straight up from the hot leg to the pressurizer, and in every number box the unit stands clear of the digits and the keys show their signs: ' + (bent.join('; ') || SZ.length + ' sizes')); ok('o_short', !over.length, 'overview, small phones in a blackout: no reading prints over another: ' + (over.slice(0, 4).join('; ') || SZ.length + ' sizes')); ok('o_marked', !mark.length, 'overview, small phones in a blackout: the button over the tray names the red flow under it, ahead of what is only running, and opens the coolant pumps: ' + (mark.join('; ') || 'all'));
      ok('o_boxes', !box.length, 'overview, small phones: every key of every screen stands above the bottom bar; where they scroll, "More below" says so: ' + (box.slice(0, 4).join('; ') || 'all')); ok('o_feedword', !word.length, 'overview: the feed controller\'s word stands beside "Feed" (HOLDING, then MANUAL): ' + (word.join('; ') || 'all'));
    },
    ohomes: async function () {   // every alarm of the running plant is named by the attention button, or is declared here with the reason
      var NONE = { subcooling_low: 'its gauge is always in sight', subcooling_lost: 'its gauge is always in sight', cooldown_rate_high: 'names no one part', heatup_rate_high: 'names no one part', reactor_trip: 'the SCRAM button on the bottom bar says SCRAMMED' };
      var MUST = { otdt_approach: 'Reactor', opdt_approach: 'Reactor', hi_flux_shutdown: 'Reactor', sr_high_flux: 'Reactor', msiv_closed: 'Steam valves', rhr_not_aligned: 'Cooldown system', hotwell_lvl_lo: 'Turbine and condenser', hotwell_lvl_hi: 'Turbine and condenser', cst_lvl_lo: 'Auxiliary feed', hpi_active: 'Emergency injection', sbo: 'Coolant pumps' };
      var p = await open(360, 640, true, 'pwr2&phone=overview'); await pause(p);
      var r = await p.evaluate(async function (A) {
        var NONE = A[0], MUST = A[1], T = RD.__dev.service().layer.config.alarms, bad = [], n = 0, skip = [], real = Date.now, off = 0, S = JSON.stringify(RD.PwrBoard.lastSnapshot()), m = document.querySelector('.pv-shead .pv-mark'), d = RD.PwrBoardDriver, deps = d.readoutDeps, blank; Date.now = function () { return real() + off; };
        function say(id, pr) { var s = JSON.parse(S); s.alarms = id ? [{ id: id, priority: pr, state: 'active_unacknowledged' }] : []; RD.PhoneView.tick(s); return m.hidden ? '' : m.textContent; }
        RD.PhoneView.openSheet('cooldown'); say(); d.readoutDeps = function () { return []; }; blank = [say('charging_high', 'caution')]; d.readoutDeps = deps; blank.push(say('charging_high', 'caution'));   // its reading was blank when the alarm came in
        d.readoutDeps = function () { return []; }; Object.keys(MUST).forEach(function (i) { var x = say(i, 'warning'); if (MUST[i] !== 'Cooldown system' && x.replace(/ \+.*/, '') !== MUST[i]) bad.push(i + ' with its reading blank names "' + x + '"'); off += 61000; say(); }); d.readoutDeps = deps;
        T.forEach(function (a) {
          if (a.priority === 'status') { skip.push(a.id); return; } var got = [];
          ['containment', 'charging'].forEach(function (k) { RD.PhoneView.openSheet(k); off += 61000; say(); off += 61000; var was = say(); if (was) bad.push('"' + was + '" before ' + a.id); var x = say(a.id, a.priority); if (x) got.push(x); });
          if (NONE[a.id]) { skip.push(a.id); if (got.length) bad.push(a.id + ' is declared, yet named ' + got[0]); } else { n++; if (!got.length || (MUST[a.id] && got[0] !== MUST[a.id])) bad.push(a.id + ' names "' + (got[0] || 'nothing') + '"'); }
        });
        Object.keys(NONE).concat(Object.keys(MUST)).forEach(function (i) { if (!T.some(function (a) { return a.id === i; })) bad.push(i + ' is not in the table'); }); Date.now = real; return { bad: bad, n: n, skip: skip, blank: blank, all: T.length };
      }, [NONE, MUST]);
      ok('o_homes', r.n > 40 && r.n + r.skip.length === r.all && !r.bad.length, 'overview: ' + r.n + ' of the plant\'s ' + r.all + ' alarms are named by the attention button, ' + r.skip.length + ' declared (' + Object.keys(NONE).length + ' with a reason, the rest status messages): ' + (r.bad.slice(0, 6).join('; ') || 'all'));
      ok('o_blank', !r.blank[0] && /Charging/.test(r.blank[1]), 'overview: an alarm whose reading was blank at first is named once the reading is back ("' + r.blank.join('", then "') + '")'); await p.context().close();
    },
    others: async function () {
      var p = await open(393, 760, true, 'pwr_simple'), n = await p.evaluate(function () { return new Promise(function (d) { var n = 0, o = new MutationObserver(function (l) { l.forEach(function (m) { n += m.addedNodes.length; }); }); o.observe(document.getElementById('viewArea'), { childList: true }); setTimeout(function () { o.disconnect(); d(n); }, 3000); }); });
      ok('simple', n === 0 && !(await p.evaluate(function () { return RD.PhoneView.active(); })), 'the Simplified PWR keeps its own board, not rebuilt in 3 s (' + n + ')'); await p.context().close();
      var off = [], W = [[1440, 900], [844, 390], [820, 1180]];   // a desktop, a phone on its side, an upright tablet
      for (var i = 0; i < W.length; i++) { p = await open(W[i][0], W[i][1], i > 0); if (await p.evaluate(function () { return RD.PhoneView.active() || !!document.querySelector('.app.pv'); })) off.push(W[i].join('x')); await p.evaluate(function () { document.querySelector('[data-item="imrpq29jo7t"] input').focus(); }); if (await p.locator('.pv-set').count()) off.push(W[i].join('x') + ' has a Set key'); await p.context().close(); }
      /* a phone held sideways in free play: one line says to turn it, over nothing, until ✕ or the turn; not on a desktop or a tablet, not in a walkthrough */
      var note = function () { return p.evaluate(function () { var e = document.querySelector('.pv-upright'), r = e && e.getBoundingClientRect(), a = document.querySelector('.app').getBoundingClientRect(); return !e ? '-' : /^Hold the phone upright/.test(e.textContent) && r.height <= 46 && a.top >= r.bottom - 1 && e.querySelector('button').getBoundingClientRect().height >= 44 ? 'note' : 'wrong ' + e.textContent + r.height; }); }, N = [];
      for (i = 0; i < W.length; i++) { p = await open(W[i][0], W[i][1], i > 0); await p.waitForTimeout(400); N.push(await note()); if (i !== 1) { await p.context().close(); continue; }
        await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500); N.push('up ' + await note()); await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500); N.push('side ' + await note());
        await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); }); await p.waitForTimeout(700); N.push('walk ' + await note()); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'stop_checklist' }); }); await p.waitForTimeout(700); N.push('free ' + await note());
        if (await p.$('.pv-upright button')) await p.click('.pv-upright button'); await p.waitForTimeout(500); N.push('shut ' + await note()); await p.context().close(); }
      ok('upright', N.join() === '-,note,up -,side note,walk -,free note,shut -,-', N.join());
      ok('desktop', !off.length, 'desktop, sideways phone and tablet keep their layout: ' + (off.join(' ') || 'all three'));
    }
  };
  var only = (/--part=(\w+)/.exec(arg) || [])[1] || (brk && BREAKS[brk][0]), L = Object.keys(PARTS).filter(function (k) { return !only || k === only; });
  async function queue() { while (L.length) { var k = L.shift(); try { await PARTS[k](); } catch (e) { ok('run', false, k + ' ' + e.message.split('\n')[0]); } } }
  await Promise.all([queue(), queue()]);   // two parts at a time, each in its own window: 3.5 minutes became 2
  ok('errors', !errs.length, 'page errors: ' + (errs[0] || 'none'));
  await browser.close(); srv.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
