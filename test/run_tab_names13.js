/* run_tab_names13.js: on the new board's desktop panel every text names the tab its control is on, by the name printed there.
 * Static. The walkthroughs, the Instructor's rules, the accident starts, and the sentences of the scanner and the live coach go through ui/board_tab_words.js, as on the page; the board's own list (RD.BoardCol.IN) says which box is on which tab.
 * 1 no tab the panel does not have;  2 the control named with a tab is on it, and a control over the tabs is given none;  3 the tab over a step's list holds every control of its actions;  4 no "under X" the panel does not print;  5 a second pass changes nothing;  6 the sources still name tabs (else 1 to 4 say nothing).
 * 7 an action that names a tab in the source, over a list without a tab, still says where its control is, also when only its second sentence names it ("IR HIGH FLUX does not read BLOCKED. Press TRIP BLOCKS", 1.12.0's lines, 2026-12-28).
 * 8 the whole manual of the new board: a control stands on the tab named with it or before it, "the same tab" is the right one, and its table of the tabs is the panel's.
 * What the panel DRAWS on each tab is read in the browser by verify_walkthrough_board_ui.js. Each check is run again on a broken copy and must red. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..'), pass = 0, fail = 0;
var rd = function (f) { return fs.readFileSync(path.join(R, f), 'utf8'); };
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (!ok && d ? '\n        ' + [].concat(d).slice(0, 12).join('\n        ') : '')); }
var SRC = ['ui/manual_procedures.js', 'layers/instructor_rules.js', 'scenarios/pwr_instructor_rules.js'].concat(fs.readdirSync(path.join(R, 'scenarios')).filter(function (f) { return /^start_.*\.js$/.test(f); }).map(function (f) { return 'scenarios/' + f; }), ['ui/board_col.js', 'ui/board_tab_words.js']).map(function (f) { return [f, rd(f)]; });
/* sentences in the code: joined pieces of one text are read piece by piece */
var CODE = {}; ['ui/diagram/board/pwr_board_inspect.js', 'layers/instructor_layer.js', 'ui/app.js'].forEach(function (f) { (rd(f).replace(/^\s*(?:\/\/|\/?\*).*$/gm, '').match(/'(?:[^'\\\n]|\\.)*'/g) || []).forEach(function (q, i) { if (/\b(Primary pressure|Primary inventory|Reactor|Secondary|Turbine|Containment|Emergency) tab\b/.test(q)) CODE[f + ' ' + i] = q.slice(1, -1); }); });
function load(edit) {
  var w = { location: { search: '' }, console: console, RD: { BoardCtl: {} } }; w.window = w; w.globalThis = w; vm.createContext(w);
  SRC.forEach(function (s) { vm.runInContext(edit ? edit(s[0], s[1]) : s[1], w, { filename: s[0] }); }); var D = w.RD; 
  var T = { walk: D.MANUAL_PROCEDURES.pwr2, rules: D.INSTRUCTOR_RULES || D.PWR_INSTRUCTOR_RULES, starts: D.FREE_PLAY_STARTS, code: {} }, raw = JSON.stringify(T); D.BoardCol.words(); if (edit && edit.late) edit.late(D);
  Object.keys(CODE).forEach(function (k) { T.code[k] = D.BoardTabWords.text(CODE[k]); }); return { D: D, T: T, raw: raw, L: D.BoardTabWords.list(T) };
}
var A = load(), n = (A.raw.match(/ tab\b/g) || []).length, has = function (L, re) { return L.filter(function (x) { return re.test(x); }); };
ck('the sources name a tab ' + n + ' times, and the code ' + Object.keys(CODE).length, n > 60 && Object.keys(CODE).length >= 4);
ck('every table was read: walkthroughs, rules, starts', A.T.walk.length >= 9 && A.T.rules && Object.keys(A.T.starts || {}).length >= 5);
ck('no text names a tab the panel does not have', !has(A.L, /no such tab/).length, has(A.L, /no such tab/));
ck('every control named with a tab is on that tab', !has(A.L, / is not on (?!the tab over)/).length, has(A.L, / is not on (?!the tab over)/));
ck('a control over the tabs is given no tab', !has(A.L, /needs no tab/).length, has(A.L, /needs no tab/));
ck('the tab over a list holds every control of its actions', !has(A.L, /tab over the list/).length, has(A.L, /tab over the list/));
ck('no name under or beside which the panel prints another', !has(A.L, /does not print/).length, has(A.L, /does not print/));
var two = []; (function go(o, at) { Object.keys(o).forEach(function (k) { var v = o[k]; if (/^(cmd|hl|hl_watch|until|id|category|manual_ref|control|tab|at)$/.test(k)) return; if (typeof v === 'string') { var t = A.D.BoardTabWords.text(v); if (t !== v) two.push(at + '.' + k + ': ' + v + ' -> ' + t); } else if (v && typeof v === 'object') go(v, at + '.' + (v.id || k)); }); })(A.T, '');
ck('a text already turned stays as it is', !two.length, two);
var lost = function (X) { var raw = JSON.parse(X.raw).walk, o = [], B = X.D.BoardTabWords, C = X.D.BoardCol; X.T.walk.forEach(function (p, i) { p.steps.forEach(function (st, j) { if (st.tab) return; (st.do || []).forEach(function (d, k) { ['t', 'line'].forEach(function (q) { var a = raw[i].steps[j].do[k][q]; if (!a || !/ tab\b/.test(a) || / tab\b/.test(d[q])) return; if (d[q].split(/[.;] |, then /).some(function (e) { if (/^Leave\b/.test(e)) return false; /* nothing to press there */ var b = B.boxOf(e); return b && C.TOP.indexOf(b) < 0; })) o.push(p.id + ' ' + (j + 1) + ': ' + d[q]); }); }); }); }); return o; };
ck('no action loses its tab because its first sentence names no control', !lost(A).length, lost(A));
/* the lines that lead back from a slip (`sd`, `block`) do not choose the tab of a step: Raise Power went from At power to Startup with them, Pressure Control lost its tab (2026-12-28) */
var tabs = function (D) { return JSON.stringify(D.MANUAL_PROCEDURES.pwr2.map(function (p) { return p.steps.map(function (s) { return s.tab || ''; }); })); };
var without = load(function (n, s) { return n === 'ui/board_tab_words.js' ? s.replace('RD.BoardTabWords = {', "RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (st) { if (st.do) st.do = st.do.filter(function (d) { return !d.sd && !d.block; }); }); }); RD.BoardTabWords = {") : s; });
ck('the lines that lead back from a slip do not choose the tab of a step', tabs(A.D) === tabs(without.D) && /"sd"/.test(A.raw) && !/"sd"/.test(without.raw));
function red(what, re, edit) { var L; try { L = load(edit).L; } catch (e) { L = ['threw ' + e.message]; } ck('   red when broken: ' + what, has(L, re).length > 0, L.slice(0, 3)); }
var on = function (f, a, b) { return function (n, s) { if (n !== f) return s; if (s.indexOf(a) < 0) throw new Error('nothing to break: ' + a); return s.replace(a, b); }; };
var hard = function (t) { var f = function (n, s) { return s; }; f.late = function (D) { D.MANUAL_PROCEDURES.pwr2[0].purpose = t; }; return f; };
red('a tab that does not exist', /no such tab: Feedwater|no such tab: Primary/, hard('Feedwater systems. Feedwater tab: press OPEN.'));
red('a line written by hand with the wrong tab', /rhr is not on Primary/, hard('At the end: Reactor tab, then on the Primary tab, press ALIGN under RHR.'));
red('a tab given to a control over the tabs', /needs no tab/, hard('Reactor tab: tap WITHDRAW once.'));
red('a tab chosen without the table', /is not on|needs no tab|no such tab/, on('ui/board_tab_words.js', 'if (w) return before + on + w', "if (w) return before + on + 'Primary'"));
red('the tab over a list left at the first one', /tab over the list/, on('ui/board_tab_words.js', "keep(st, 'tab', C.TABS[best])", "keep(st, 'tab', 'Reactor')"));
red('the names left as the texts have them', /does not print "Heaters"/, on('ui/board_tab_words.js', "Heaters: 'HEATER'", "Heaters: 'Heaters'"));
/* the scanner's sentences that name a place of the board before: the real ones, out of its source */
var OLDP = /beside Safety injection|line beside SCRAM|ON THIS CARD|The panel below shows|on Panel A/, SCAN = (rd('ui/diagram/board/pwr_board_inspect.js').split('var OLD = {')[0].match(/'(?:[^'\\\n]|\\.)*'/g) || []).map(function (q) { return q.slice(1, -1); }).filter(function (q) { return OLDP.test(q) || /^line beside SCRAM/.test(q); });
var turned = function (D) { return SCAN.map(function (q) { return D.BoardTabWords.text(q.replace(/^line beside/, 'The line beside')); }).filter(function (q) { return OLDP.test(q); }); };
ck('the scanner names no card, panel or line the desktop board does not have (' + SCAN.length + ' sentences)', SCAN.length >= 6 && !turned(A.D).length, turned(A.D));
ck('   red when broken: one of them not turned', turned(load(on('ui/board_tab_words.js', "'beside ECCS'", "'beside Safety injection'")).D).length > 0);
ck('   red when broken: a trip block\'s line known by its second sentence only', lost(load(on('ui/board_tab_words.js', "['does not read BLOCKED', 'blocks'], ['is not BLOCKED', 'blocks'],", ''))).length > 0);
ck('   red when broken: they choose it', tabs(load(on('ui/board_tab_words.js', 'if (most && (d.sd || d.block)) return;', '')).D) !== tabs(without.D));
/* the relief valve's light: this panel writes Shut beside PORV; the lists are written with the CLOSED of the phone and the classic board, and keep it there */
var light = function (T) { return (JSON.stringify(T).match(/(?:Relief valve|PORV) (?:still )?reads (?:CLOSED|Shut)/g) || []).join(); }, LIT = 'PORV reads Shut,PORV still reads Shut,PORV reads Shut', WR = light(JSON.parse(A.raw).starts);
ck('the accident lists give the relief valve the word this panel prints, Shut', light(A.T.starts).split(',').sort().join() === LIT.split(',').sort().join() && !/Shut/.test(WR) && WR.split(',').length === 3, [WR, light(A.T.starts)]);
ck('   red when broken: the word is not turned', /CLOSED/.test(light(load(on('ui/board_tab_words.js', "'PORV $1reads Shut'", "'Relief valve $1reads CLOSED'")).T.starts)));
/* THE WHOLE MANUAL of the new board, (critic, 2026-12-28: "On the same tab, type 0 in HX SPLIT" sent the player to the wrong tab in eight places by system, and in three by activity; the check before read two lines written for it).
 * Read as a player reads it: a control stands on the tab named with it, else on the tab its section named last. Its own list of names, not ui/board_tab_words.js's */
var NB = require('../tools/manual_new_board.js'), MAN = NB.all(NB.DIR, rd('Blueprint/manual_new_board.txt')).files;
var WHO = [[/(?:under|beside|\bin) ECCS\b|\bECCS (?=on the)/g, 'eccs'], [/(?:under|beside) AUX FEED\b|\bAUX FEED (?=on the)/g, 'afw'], [/beside AUX VALVE\b/g, 'afwv'], [/beside PORV\b/g, 'porv'], [/beside BLOCK VALVE\b/g, 'block'], [/beside MSIV\b/g, 'msiv'], [/under SG FEED\b|\bSG FEED (?=on the)|press RESTORE\b/g, 'feed'], [/under (?:HEATER|SPRAY)\b|\bSET PZR PRESSURE\b/g, 'pzr'], [/under STEAM DUMP\b|\bDUMP SETPOINT\b|\bSTEAM DUMP (?=on the)/g, 'dump'],
  [/under ATMOS DUMP\b|\bATMOS DUMP (?=on the)/g, 'adv'], [/\bHX SPLIT\b|under RHR\b/g, 'rhr'], [/beside ACCUMULATORS\b/g, 'accum'], [/(?:under|beside) LETDOWN\b/g, 'ltd'], [/under CHARGING\b/g, 'chg'], [/under SHUTDOWN\b/g, 'shut'], [/\bRATE\b|\bLATCH\b/g, 'turbine'], [/\bTRIP BLOCKS\b/g, 'blocks'], [/\bROD MG\b/g, 'mg'], [/under RCP\b/g, 'rcp'], [/\bBORON box\b/g, 'boron']];
function readManual(D, files) {
  var A = D.BoardCol, N = Object.keys(A.TABS).map(function (k) { return A.TABS[k]; }), alt = N.join('|'), o = { n: 0, same: 0, bad: [], twice: [] }, TAB = new RegExp('(?:' + alt + ')(?: tab)?(?:(?:, (?:and |or )?| and | or )(?:on )?(?:the )?(?:' + alt + ')(?: tab)?)* tabs?\\b|\\bthe same tab\\b', 'g');
  var on = function (names, b) { return names.some(function (n) { return A.IN[Object.keys(A.TABS)[N.indexOf(n)]].indexOf(b) >= 0; }); };
  Object.keys(files).forEach(function (f) { var cur = null, phone = 0; files[f].split('\n').forEach(function (raw, i) {
    if (/^#/.test(raw)) { cur = null; phone = /^### 2\.1\.7\b/.test(raw); } if (phone || /^\| \*\*[^*]+\*\* \| [A-Z] \| /.test(raw)) return; var l = raw.replace(/\*\*/g, ''), at = f + ' ' + (i + 1) + ': ', told = null;
    l.split(/(?<=[a-z)%\dA-Z?][.;:|]) /).forEach(function (q) { var T = [], m, c = []; TAB.lastIndex = 0; while ((m = TAB.exec(q))) T.push({ a: m.index, b: m.index + m[0].length, same: /same tab/.test(m[0]), names: N.filter(function (n) { return m[0].indexOf(n) >= 0; }) });
      T.forEach(function (t) { if (t.same) { o.same++; t.names = cur || []; if (!cur) o.bad.push(at + 'the same tab as which? ' + q.slice(0, 120)); } else { if (told && told.join() === t.names.join() && T.length === 1 && /^\d+\. /.test(l)) o.twice.push(at + l.slice(0, 200)); told = t.names; } cur = t.names; });
      if (T.length) cur = T[0].names; WHO.forEach(function (w) { w[0].lastIndex = 0; while ((m = w[0].exec(q))) c.push([m.index, m.index + m[0].trimEnd().length, w[1]]); }); c.sort(function (x, y) { return x[0] - y[0]; });
      c.forEach(function (k, j) { var next = c[j + 1] ? c[j + 1][0] : 1e9, mine = T.filter(function (t) { return t.a >= k[1] && t.a < next && /^(?: box| list)? (?:on|in) (?:the )?$/.test(q.slice(k[1], t.a)); })[0], was = T.filter(function (t) { return t.b <= k[0]; }).pop(); if (was) cur = was.names;
        if (!mine && !/\b(?:press|type|set|open|click|check|hold)\b/i.test(q.slice(0, k[0]))) return; if (!mine && /\band $/.test(q.slice(k[1], next).slice(-4)) ) { var later = T.filter(function (t) { return t.a > k[1]; })[0]; if (later && on(later.names, k[2])) return; } var names = mine ? mine.names : cur; if (!names) return; o.n++; if (!on(names, k[2])) o.bad.push(at + k[2] + ' is not on ' + names.join('/') + ': ' + q.slice(0, 160)); if (mine) cur = mine.names; });
      if (T.length) cur = T[T.length - 1].names; }); }); });
  return o;
}
var M1 = readManual(A.D, MAN), wrong = function (f, a, b) { var o = Object.assign({}, MAN); o[f] = MAN[f].replace(a, b); if (o[f] === MAN[f]) throw new Error('nothing to break: ' + a); return readManual(A.D, o); };
ck('the manual: each control on the tab its text names, "the same tab" too (' + M1.n + ' controls)', M1.n > 50 && !M1.bad.length, M1.bad);
ck('no line of the manual names one tab twice in a row', !M1.twice.length, M1.twice);
ck('   red when broken: a control on another tab', wrong('ch5_running.md', 'under **ECCS** on the Safety tab', 'under **ECCS** on the Primary tab').bad.length === 1);
ck('   red when broken: "the same tab" for a control of another one', wrong('ch5_running.md', 'under **ECCS** on the Safety tab', 'under **ECCS** on the same tab').bad.length === 1);
/* the manual's table of the tabs, against the panel's own list: name, key, and every card in its order. The names of the cards are written here */
var CARD = { boron: 'BORON', om: '1/M PLOT', blocks: 'TRIP BLOCKS', mg: 'ROD MG', shut: 'SHUTDOWN', rcp: 'RCP', turbine: 'TURBINE', pzr: 'PRESSURIZER (PZR)', feed: 'SG FEED', dump: 'STEAM DUMP', afw: 'AUX FEED', adv: 'ATMOS DUMP', cond: 'OUTSIDE WATER', ltd: 'LETDOWN', accum: 'ACCUMULATORS', rhr: 'RHR', eccs: 'ECCS', chg: 'CHARGING', porv: 'PORV', block: 'BLOCK VALVE', msiv: 'MSIV', afwv: 'AUX VALVE' };
var table = function (C, md) { var L = md.split('\n').filter(function (l) { return /^\| \*\*[^*]+\*\* \| [A-Z] \| /.test(l); }), K = Object.keys(C.TABS); return L.length === K.length && K.every(function (k, i) { var q = L[i].split(' | '), at = -1; return q[0] === '| **' + C.TABS[k] + '**' && C.LETTER[q[1].toLowerCase()] === k && C.IN[k].every(function (b) { var j = q[2].indexOf('**' + CARD[b] + '**'); var ok = j > at; at = j; return ok; }) && (q[2].match(/\*\*/g) || []).length / 2 === C.IN[k].length + (k === 'coolant' ? 2 : 0); }); };
ck('the manual lists the tabs, their keys and their cards as the panel has them', table(A.D.BoardCol, MAN['ch2_board_reactor.md']));
ck('   red when broken: a card moved to another tab', !table(load(on('ui/board_col.js', "'rcp', 'ltd'], steam: ['turbine'", "'rcp'], steam: ['ltd', 'turbine'")).D.BoardCol, MAN['ch2_board_reactor.md']));
/* the names and the arrangement the owner took away (2026-12-29) stand in no finished text, no source of one and not in the new board's manual */
var GONE = /\b(?:Turbine side|Safety cooling)\b|\b(?:Startup|At power|Heatup, cooldown|Coolant) tab\b|By activity|ctlBy|RD_CTL_BY\b/, SOURCES = ['ui/procedures.js', 'ui/manual_procedures.js', 'scenarios/pwr_instructor_rules.js', 'ui/shell.html', 'ui/app.js', 'ui/board_col.js', 'ui/board_cards.js', 'Blueprint/manual_new_board.txt'];
var old = function (o) { return Object.keys(o).filter(function (k) { return GONE.test(o[k]); }); }, now = { finished: JSON.stringify(A.T) }; SOURCES.forEach(function (f) { now[f] = rd(f); });
ck('no text has a name of the tabs before', !old(now).length, old(now)); ck('   red when broken: one of them left', old({ x: 'Turbine side tab: press AUTO under SG FEED.' }).length === 1);
console.log('\n' + pass + ' passed  ' + fail + ' failed'); process.exit(fail ? 1 : 0);
