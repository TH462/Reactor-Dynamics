/* run_board_words.js — the texts outside the walkthroughs name controls as the new board prints them (test/board_names.js reads the names out of ui/board_cards.js).
 * Static. Manual ch1 to ch8, the quick tour, Help and the free-play panel, the accident starts, the walkthrough messages, the scanner and the chart marks.
 * 1 no name or card of the old board;  2 a manual, tour or help "X tab" is a tab of the board, of the side panel or of the menu;
 * The manual (ch1 to ch8) names controls as the desktop's panel prints them, in capitals, and its four tabs; section 2.1.7 alone is the phone's, with the seven tabs above (since 2026-12-28; before, the manual named the phone's tabs everywhere).
 *   Its own checks: a tab is one of the four;  a control named with a tab is on it;  "under X" and "beside X" in capitals are printed by the panel;  the table of the tabs in section 2.1.2 is the panel's, whole.
 * 3 "under X on the Y tab": X is a heading of that tab;  4 "under **X**" is a heading, "beside **X**" a name;  5 a chart mark is a name of the board;  6 a box has the key Enter, no Set (the phone hides it, ui/board_phone_cards.css). Each is run again on a broken copy and must red. */
'use strict';
var fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), B = require('./board_names.js'), pass = 0, fail = 0;
var rd = function (f) { return fs.readFileSync(path.join(R, f), 'utf8'); };
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note && !ok ? '\n        ' + note : '')); }
var KEY = {}; Object.keys(B.tabKey).forEach(function (k) { KEY[B.tabKey[k]] = k; });
var HEADS = [].concat.apply(['Time Warp', 'Inject Failure', 'Cold Shutdown', 'Coolant pump', 'Control rods', 'Boron target', 'Load', 'Checks'], Object.keys(B.heads).map(function (k) { return B.heads[k]; }));
/* tabs that are not the board's: the side panel's and the tour's own words */
var SIDE = /^(Indications|Failure|Instructor|Alarms|Walkthroughs|Walkthrough|Scenario|the|a|A|The|this|its|own|other|each|Each|that|same)$/;
var OLD = B.OLD.concat(['CONTROL ROD POSITION', 'SHUTDOWN ROD POSITION', 'BORON CHEM', 'BORON STATUS', 'HTR PWR', 'INJ FLOW', 'SEAL INJ', 'NUC INSTR', 'AFW FLOW', 'CONDENSER COOLING', 'WATER TEMP', 'DISCG', 'CHARGING', 'CTMT', 'under SHUTDOWN', 'under CONTROL']);
var OLDRE = new RegExp('(?<![A-Za-z-])(' + OLD.join('|') + ')(?![A-Za-z])'), CARD = /\b(on|under|beside) the [^.,;]{1,40}\bcard\b|\b(tile|tiles)\b|\bon the drawing\b/;
/* words of an alarm, of a status, or of the trip list keep their capitals */
var KEEP = /NO AUTOMATIC ROD CONTROL ON THIS PLANT|PR HIGH \(LOW SETPT\)|NO CHARGING|LOSS OF [A-Z ]+|TRIP BLOCKS|REACTOR TRIP|PRESSURIZER PRESSURE LOW|CONTAINMENT PRESSURE HIGH/g;
/* the string literals of a script, comments, control-label lists and mechanism fields left out */
function lits(src) { return (src.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|hl: \[[^\]]*\]|\b(?:r|id|p|ch|action|sel|channel_id|group_id): '[^']*'/gm, ' ').match(/'(?:[^'\\\n]|\\.)*'/g) || []).map(function (q) { return q.slice(1, -1); }).filter(function (q) { return / |^[A-Z]{4,}$/.test(q) && !/^[A-Z_0-9]+$/.test(q); }); }
/* what stands in a source for the board of 1.12 alone: `old: {...}` of the tour, a line of class ob-only, the scanner's table OLD. run_board_names_old.js holds those */
function neu(src) { return src.replace(/\bold: \{(?:'(?:[^'\\]|\\.)*'|[^'}])*\}/g, '').replace(/^.*\bob-only\b.*$/gm, '').replace(/^  var OLD = \{[\s\S]*?^  \};/m, ''); }
function read() { var T = {}, M = require('../tools/manual_new_board.js'), MA = M.all(M.DIR, fs.readFileSync(M.FILE, 'utf8')), MF = MA.files; if (MA.lost.length) throw new Error('run_manual_new_board.js first: ' + MA.lost[0]); Object.keys(MF).forEach(function (f) { if (/^ch\d/.test(f)) T[f] = MF[f].split('\n'); });   // the new board's manual (1.13): Manuals/ is the shipped board's
  fs.readdirSync(path.join(R, 'scenarios')).forEach(function (f) { if (/^start_.*\.js$|^lesson_shut_down\.js$|^pwr_instructor_rules/.test(f)) T[f] = lits(rd('scenarios/' + f).replace(/\bproc: \{(?:[^{}'\n]|'(?:[^'\\\n]|\\.)*')*\}, /g, '')); });   // `proc`: the Procedures tab's own text, in the panel's names; run_procedures_tab.js reads that
  var app = rd('ui/app.js'), cut = function (a, b) { var i = app.indexOf(a); if (i < 0) throw new Error('app.js has no ' + a); return app.slice(i, app.indexOf(b, i)); };
  T.tour = lits(neu(cut('var TOUR_STEPS = [', 'function tourSteps'))); T.idle = lits(neu(cut('var IDLE_INSTR_HTML', 'var IDLE_INSTR_SIMPLE_HTML')));
  var sh = rd('ui/shell.html'), i = sh.indexOf('id="helpOverlay"'); T.help = sh.slice(i, sh.indexOf('id="helpTourBtn"', i)).split('\n');
  T.scanner = lits(neu(rd('ui/diagram/board/pwr_board_inspect.js')));
  T.marks = (rd('ui/event_stream.js').split('var ACTS = {')[1].split('\n  };')[0].match(/\['[^']+'|'(?:Shutdown|Control) rods'/g) || []).map(function (m) { return m.replace(/^\[?'|'$/g, ''); });
  return T; }
var plain = function (t) { return t.replace(/<\/?b>|\*\*/g, ''); };
var MARK = { SCRAM: 1, 'ROD MG': 1, 'TRIP BLOCKS': 1, 'Coolant pump': 1, 'Auxiliary feed valve': 1, 'Accumulator valve': 1, 'Steam to air opens at': 1 };
/* THE DESKTOP'S PANEL, out of ui/board_col.js: which box is on which tab, and what is printed on each box */
var CS = rd('ui/board_col.js'), PANEL = (function () {
  var w = { location: { search: '' }, console: console, RD: { BoardCtl: {} } }, vm = require('vm'), at = {}; w.window = w; vm.createContext(w); vm.runInContext(CS, w); var C = w.RD.BoardCol, src = CS.slice(CS.indexOf('var TIGHT = {'), CS.indexOf('var TABS = {'));
  var put = function (n, b) { if (n) (at[n] = at[n] || []).indexOf(b) < 0 && at[n].push(b); };
  src.split(/(?=\b[a-z]+: \[\d+, ')/).forEach(function (s) { var m = /^([a-z]+): \[\d+, '([^']*)'/.exec(s); if (!m) return; put(m[2], m[1]); s.replace(/T\(\d+, \d+, '([^']+)'\)/g, function (q, x) { put(x, m[1]); }); });
  put('SET PZR PRESSURE', 'pzr'); put('DUMP SETPOINT', 'dump'); delete at.PRESSURE; delete at.SETPOINT; delete at['SET PZR']; delete at.DUMP;   // two lines of one name
  put('TRIP BLOCKS', 'blocks'); put('1/M PLOT', 'om'); put('ROD MG', 'mg'); put('LATCH', 'turbine'); put('UNLOAD', 'turbine');   // keys that print their own name
  return { at: at, TABS: C.TABS, IN: C.IN, TOP: C.TOP }; })();
var ID = {}; Object.keys(PANEL.TABS).forEach(function (k) { ID[PANEL.TABS[k]] = k; }); var FOUR = Object.keys(ID), MOLD = B.OLD.filter(function (o) { return !PANEL.at[o] && o !== 'STARTUP RATE' && o !== 'TURBINE-GENERATOR'; }).concat(['CONTROL ROD POSITION', 'SHUTDOWN ROD POSITION', 'BORON CHEM', 'BORON STATUS', 'HTR PWR', 'INJ FLOW', 'SEAL INJ', 'NUC INSTR', 'AFW FLOW', 'DISCG', 'CTMT', 'COND VAC']), MOLDRE = new RegExp('(?<![A-Za-z-])(' + MOLD.join('|') + ')(?![A-Za-z])');
function manual(f, L, b) { var phone = false, rows = 0; L.forEach(function (raw, n) { if (/^#/.test(raw)) phone = /^### 2\.1\.7/.test(raw); var at = f + ' ' + (n + 1) + ': ', t = plain(raw).replace(KEEP, ''), m, re; if (/\b[Pp]ress(?:es)? (?:the )?Set\b/.test(t)) b.push(at + 'names the key Set, which is Enter: ' + t.slice(0, 160));
    if ((m = MOLDRE.exec(t))) b.push(at + 'names "' + m[1] + '" of the old board: ' + t.slice(0, 160)); if (CARD.test(t)) b.push(at + 'names a card, a tile or the drawing: ' + t.slice(0, 160)); if (phone) return;
    var on = function (n, tabs) { return PANEL.at[n].some(function (x) { return PANEL.TOP.indexOf(x) >= 0 || tabs.some(function (k) { return PANEL.IN[k].indexOf(x) >= 0; }); }); };
    if ((m = /^\| \*\*([^*]+)\*\* \| [A-Z] \| (.*) \|$/.exec(raw)) && ID[m[1]]) { rows++; var k = ID[m[1]], named = (m[2].match(/\*\*[^*]+\*\*/g) || []).map(plain), have = {}; named.forEach(function (x) { if (!PANEL.at[x] || !on(x, [k])) b.push(at + '"' + x + '" is not on the ' + m[1] + ' tab'); else PANEL.at[x].forEach(function (y) { have[y] = 1; }); }); PANEL.IN[k].forEach(function (y) { if (!have[y]) b.push(at + 'the ' + m[1] + ' tab has ' + y + ' too'); }); return; }
    re = /\b([A-Z][a-z]+(?: [a-z]+)?) tab\b/g; while ((m = re.exec(t.replace(/Heatup, cooldown/g, 'Startup')))) if (FOUR.indexOf(m[1]) < 0 && !SIDE.test(m[1].split(' ')[0]) && !/^(Click|Colored|Only|Press) /.test(m[1] + ' ')) b.push(at + 'names a tab "' + m[1] + '": ' + t.slice(0, 160));
    re = /\b(?:[Uu]nder|[Bb]eside) \*\*([^*]+)\*\*/g; while ((m = re.exec(raw))) if (!PANEL.at[m[1]] && !/^(Time Warp|Inject Failure|Cold Shutdown|Checks|☰|⚙|Columns|Events on the chart)$/.test(m[1])) b.push(at + 'the panel does not print "' + m[1] + '"');
    raw.split(/[.;|](?: |$)/).forEach(function (s) { var tabs = [], q; re = new RegExp('(' + FOUR.join('|') + ')(?= tab|, Heatup| and Emergency tab)', 'g'); while ((q = re.exec(plain(s)))) tabs.push(ID[q[1]]); if (tabs.length) (s.replace(/\*\*BLOCK\*\* on /g, '').match(/\*\*[^*]+\*\*/g) || []).map(plain).forEach(function (x) { if (PANEL.at[x] && !on(x, tabs)) b.push(at + '"' + x + '" is not on the tab named with it: ' + plain(s).slice(0, 140)); }); });
  }); if (f === 'ch2_board_reactor.md' && rows !== FOUR.length) b.push(f + ' has ' + rows + ' rows in the table of the tabs'); }
function find(T) { var b = []; Object.keys(T).forEach(function (f) { if (/^ch\d/.test(f)) return manual(f, T[f], b); T[f].forEach(function (raw, n) { var t = plain(raw).replace(KEEP, ''), at = f + ' ' + (n + 1) + ': ', m, re;
    if (f === 'marks') { if (!MARK[raw] && B.names.indexOf(raw) < 0) b.push(at + 'mark "' + raw + '" is no name of the board'); return; }
    if (/\b[Pp]ress(?:es)? (?:the )?Set\b/.test(t)) b.push(at + 'names the key Set, which is Enter: ' + t.slice(0, 160));
    if ((m = OLDRE.exec(t))) b.push(at + 'names "' + m[1] + '" of the old board: ' + t.slice(0, 160)); if (CARD.test(t)) b.push(at + 'names a card, a tile or the drawing: ' + t.slice(0, 160));
    re = /\b((?:Primary )?[A-Za-z]+) tab\b/g; while ((m = re.exec(t))) if (/^[A-Z]/.test(m[1]) && !KEY[m[1]] && !SIDE.test(m[1])) b.push(at + 'names a tab "' + m[1] + '": ' + t.slice(0, 160));
    re = /\bunder ([A-Z][^.,;:|]*?) on the ([A-Z][a-z]+(?: pressure| inventory)?) tab/g; while ((m = re.exec(t))) if (KEY[m[2]] && !(m[2] === 'Emergency' || m[1].split(' and ').every(function (h) { return B.heads[KEY[m[2]]].concat(m[2] === 'Reactor' ? ['Boron target'] : []).indexOf(h.trim()) >= 0; }))) b.push(at + '"' + m[1] + '" is no heading of the ' + m[2] + ' tab');
    re = /\b(?:[Uu]nder|at) \*\*([A-Z][a-z][^*]*)\*\*/g; while ((m = re.exec(raw))) if (HEADS.indexOf(m[1]) < 0 && B.names.indexOf(m[1]) < 0) b.push(at + 'has no heading "' + m[1] + '"');
    re = /\bbeside \*\*([A-Z][a-z][^*]*)\*\*/g; while ((m = re.exec(raw))) if (HEADS.indexOf(m[1]) < 0 && B.names.indexOf(m[1]) < 0) b.push(at + 'has no name "' + m[1] + '"');
    if (/^start_|^pwr_/.test(f)) { re = /\b(?:[Pp]ress [A-Z]+ (?:under|beside|at)|in) ([A-Z][a-z]+(?: (?:[a-z]+|\(RHR\)))*)(?=[.,]|$| and press)/g; while ((m = re.exec(t))) if (!HEADS.concat(B.names).some(function (h) { return m[1].indexOf(h) === 0; })) b.push(at + 'has no control "' + m[1] + '"'); }
  }); }); return b; }
var T0 = read(), bad = find(T0);
ck('every place is read', ['ch2_board_reactor.md', 'tour', 'idle', 'help', 'scanner', 'marks', 'start_tmi2.js', 'pwr_instructor_rules.js'].every(function (k) { return T0[k] && T0[k].length > 3; }), JSON.stringify(Object.keys(T0).map(function (k) { return k + ' ' + T0[k].length; })));
ck('every control and card they name is one the new board prints', !bad.length, bad.length + '\n        ' + bad.slice(0, 60).join('\n        '));
function red(name, f, from, to, want) { var T = JSON.parse(JSON.stringify(T0)), hit = 0; T[f] = T[f].map(function (l) { if (!hit && l.indexOf(from) >= 0) { hit = 1; return l.replace(from, to); } return l; }); ck('   red when broken: ' + name, hit && find(T).some(function (x) { return x.indexOf(want) >= 0; }), hit ? '' : f + ' has no "' + from + '"'); }
red('a manual reading under its old name', 'ch3_board_steam.md', '**Feed flow**', '**FEED FLOW**', 'names "FEED FLOW"');
red('a manual card', 'ch5_running.md', 'under **SG FEED**', 'on the **SG FEED** card', 'names a card');
red('a manual tab the board does not have', 'ch5_running.md', 'On the Startup tab', 'On the Pressurizer tab', 'names a tab "Pressurizer"');
red('a tab of the phone outside its section', 'ch5_running.md', 'On the Startup tab', 'On the Reactor tab', 'names a tab "Reactor"');
red('a box left out of the table of the tabs', 'ch2_board_reactor.md', '**RHR**, **ACCUMULATORS**', '**RHR**', 'tab has accum too');
red('a manual heading on the wrong tab', 'ch5_running.md', 'under **LETDOWN** on the Startup tab', 'under **LETDOWN** on the Emergency tab', '"LETDOWN" is not on the tab named with it');
PANEL.IN.startup.splice(PANEL.IN.startup.indexOf('ltd'), 1); ck('   red when broken: a box moved to another tab of the panel', find(T0).some(function (x) { return x.indexOf('"LETDOWN" is not on the tab') >= 0; })); PANEL.IN.startup.push('ltd');
red('a manual heading the board does not have', 'ch4_how_it_works.md', 'under **ECCS**', 'under **Safety injection**', 'the panel does not print "Safety injection"');
red('a tour reading under its old name', 'tour', '<b>Subcooling</b>', '<b>SUBCOOLING MARGIN</b>', 'names "SUBCOOLING MARGIN"');
red('the phone panel with the old key of a box', 'idle', 'press <b>Enter</b>', 'press <b>Set</b>', 'names the key Set');
red('a help tile', 'help', 'The six readings', 'The six tiles', 'names a card, a tile');
red('an accident start with an old card', 'start_tmi2.js', 'press STOP under Safety injection', 'press STOP on the ECCS card', 'names');
red('an accident start with a control the board does not have', 'start_sbloca.js', 'in Dump setting', 'in Dump target', 'has no control "Dump target');
red('a scanner text with an old box', 'scanner', 'the Dump setting box', 'the DUMP SETPOINT box', 'names "DUMP SETPOINT"');
red('a chart mark the board does not print', 'marks', 'Main feed', 'Feed station', 'mark "Feed station"');
var kn = B.names; B.names = kn.filter(function (n) { return n !== 'Block valve'; }); ck('   red when broken: a name the board drops', find(T0).some(function (x) { return x.indexOf('Block valve') >= 0; })); B.names = kn;
console.log('\n' + pass + ' passed  ' + fail + ' failed'); process.exit(fail ? 1 : 0);
