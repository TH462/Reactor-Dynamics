/* old_names.js: the names in a text that is about the board players have (no ?board=new), and what that board's own tables print. Not a runner: run_board_names_old.js holds the texts against the tables,
 * verify_board_names_ui.js against the drawn page.
 * texts(RD): every text of the walkthroughs and of the Instructor's messages, turned as the page turns them.  runs(t): its words in capitals.  left(t, dict): the words of a run no name of `dict` accounts for, longest name first.
 * newNames(t, RD): names and tabs only the new board has. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(R, f), 'utf8'); };
exports.load = function (edit, asWritten) {
  var c = { console: console, setTimeout: setTimeout }; c.window = c; c.globalThis = c; vm.createContext(c);
  ['ui/manual_procedures.js', 'layers/instructor_rules.js', 'scenarios/pwr_instructor_rules.js', 'ui/board_words.js'].forEach(function (f) { var s = rd(f); if (edit && edit[f]) { edit[f].forEach(function (e) { if (s.split(e[0]).length !== 2) throw new Error(f + ' has not one "' + e[0] + '"'); s = s.replace(e[0], e[1]); }); } vm.runInContext(s, c); });
  c.RD.BoardChoice = { classic: !asWritten }; c.RD.BoardWords.turn(); return c.RD;
};
/* ids, commands and numbers are no words (board_words.js KEEP); `r` is the reading a rule watches, by its field; `proc` is the Procedures tab's own text, on the new board only */
var SKIP = {}; ['cmd', 'hl', 'hl_watch', 'until', 'id', 'category', 'manual_ref', 'from', 'p', 'op', 'guard', 'num', 'trend', 'inject', 'plant', 'ic', 'key', 'kind', 'ramp', 'replay_then', 'control', 'title', 'r', 'tl', 'proc', 'outcome_proc'].forEach(function (k) { SKIP[k] = 1; });
exports.texts = function (RD) {
  var out = [], go = function (o, at) { if (typeof o === 'string') { if (/[A-Z]/.test(o) && (/ /.test(o) || /^[A-Z]{2}/.test(o))) out.push([at, o.replace(/<[^>]+>|\*\*/g, '')]); return; }
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (!SKIP[k] && !(k === 'watch' && Array.isArray(o[k]) && typeof o[k][0] === 'string') && !(k === 'industry' && /(?:strand|overtaken)$/.test(at))) go(o[k], at + (Array.isArray(o) && !(o[k] && o[k].id) ? ' ' + (+k + 1) : ' ' + (o[k] && o[k].id || k))); }); };
  RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { go({ purpose: p.purpose, outcome: p.outcome, intro: p.intro, open: p.open, steps: p.steps }, p.id); }); go(RD.INSTRUCTOR_RULES || RD.PWR_INSTRUCTOR_RULES, 'Instructor'); return out;
};
/* words that stand in capitals and name nothing on the board: units, abbreviations a sentence explains or everyone knows. The capital headings of `strand` and `overtaken` ("SUBCOOLING NEAR 0") are not read: they say a state, not a name */
var PROSE = ['1', 'P-6', 'PZR', 'MW', 'DPM', 'RCS', 'LCO', 'OPERABLE', 'POAH', 'IR', 'SR', 'PR', 'SI', 'SG', 'AVG', 'CVCS', 'AFW', 'II', 'III', 'A', 'M', 'F'];
exports.runs = function (t) { return t.match(/(?:[A-Z\u0394][A-Z0-9\u0394]*(?:-[A-Z0-9]+)*|1\/M)(?![a-z])(?:(?: \/ | |\/| \()(?:[A-Z\u0394][A-Z0-9\u0394]*(?:-[A-Z0-9]+)*|\d\/M)(?![a-z])\)?)*/g) || []; };
exports.left = function (run, dict) {
  var w = run.replace(/[()]/g, '').split(/ \/ | |\//).filter(Boolean), bad = [], i = 0;
  while (i < w.length) { var n = 0; for (var j = w.length; j > i && !n; j--) if (dict[w.slice(i, j).join(' ')]) n = j - i; if (!n && PROSE.indexOf(w[i]) >= 0) n = 1; if (!n) bad.push(w[i]); i += n || 1; }
  return bad;
};
exports.key = function (s) { return s.replace(/[()?]/g, '').replace(/\s*\n\s*/g, ' ').split(/ \/ | |\//).filter(Boolean).join(' '); };
/* a heading or reading of the new board, or one of its tabs. One that is also a plain word (board_words.js PLAIN) counts inside a sentence only, where its capital makes it a name */
exports.newNames = function (t, RD) {
  var N = Object.keys(RD.BoardWords.NAMES).concat(['Control rods', 'Shutdown rods', 'Rod drive power', 'Holds under', 'In the coolant', 'Water left']).sort(function (a, b) { return b.length - a.length; }), bad = [];
  var m = /\b(?:Reactor|Primary|Secondary|Turbine|Inventory|Containment|Emergency) tab\b/.exec(t); if (m) bad.push(m[0]);
  N.forEach(function (n) { var re = new RegExp('(^|[^A-Za-z-])' + n.replace(/[.()]/g, '\\$&') + '(?![A-Za-z])', 'g'), q; while ((q = re.exec(t))) { var pre = t.slice(0, q.index) + q[1], rest = t.slice(re.lastIndex); if (/^ (?:alarm|High|Low|Rate)\b/.test(rest)) continue; if (/(?:^|[.!?:\u2022]["\u201d)]?\s+|["\u201c(])$/.test(pre) && !/^ (?:reads?|shows?|is lit)\b/.test(rest)) continue; bad.push(n); } });
  return bad;
};
/* THE REFUSALS (engine, control layer, service): every sentence written there, neighbours of a + put together, a value as 7, turned as unitText() in ui/app.js turns it. A harness's or the Industry wording
 * ("RHR ALIGN BLOCKED: ...") is read for names and tabs of the new board only; `own` says a sentence is in the player's words */
exports.refusals = function (RD, edit) {
  var out = [];
  ['engines/pwr2/pwr2_engine.js', 'engines/pwr2/pwr2_shell.js', 'layers/control/control_kernel.js', 'layers/control/pwr_control.js', 'layers/simulation_service.js'].forEach(function (f) {
    var s = rd(f); (edit && edit[f] || []).forEach(function (e) { if (s.split(e[0]).length !== 2) throw new Error(f + ' has not one "' + e[0] + '"'); s = s.replace(e[0], e[1]); });
    if (/pwr_control/.test(f)) s = (s.match(/message_(?:learning|industry): '(?:[^'\\\n]|\\.)*'/g) || []).join(';\n');   // its other texts are alarms and menu lines
    s = s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[\s;,{}])\/\/.*$/gm, '$1'); var re = /'((?:[^'\\\n]|\\.)*)'(\s*\+\s*(?:[^'"+;,]{1,160}?\+\s*)?(?='))?/g, m, cur = '';
    while ((m = re.exec(s))) { cur += m[1].replace(/\\'/g, "'").replace(/\\u([0-9a-f]{4})/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }); if (m[2]) { if (!/^\s*\+\s*$/.test(m[2])) cur += '7'; continue; }
      if (/ /.test(cur) && /[a-z]/.test(cur)) out.push([f.split('/').pop(), RD.BoardWords.text(cur), /^[A-Z][a-z]+ /.test(cur) && !/\b(?:BLOCKED|REFUSED|WTSM|UFSAR|RPS)\b/.test(cur)]); cur = ''; }
  }); return out;
};
/* THE SCANNER on the old board: what entry() gives for every item, and the sentences of its own table that no longer stand in the text they replace */
exports.scanner = function (RD, edit) {
  var c = { console: console, RD: RD }, f = 'ui/diagram/board/pwr_board_inspect.js', s = rd(f); c.window = c; c.globalThis = c; vm.createContext(c); (edit || []).forEach(function (e) { if (s.split(e[0]).length !== 2) throw new Error(f + ' has not one "' + e[0] + '"'); s = s.replace(e[0], e[1]); });
  vm.runInContext(rd('ui/diagram/board/pwr_board_data.js'), c); vm.runInContext(s, c); var I = c.RD.PwrBoardInspect, out = [];
  I.ids().forEach(function (id) { var e = I.entry(id); ['brief', 'detail'].forEach(function (k) { if (e[k]) out.push([id + ' ' + k, e[k].replace(/<[^>]+>|\*\*/g, '')]); }); }); return { texts: out, missing: I.oldMissing() };
};
/* the hints written into the page itself (data-scanner-hint, data-scanner-detail), which nothing turns */
exports.hints = function () { return (rd('ui/shell.html') + rd('ui/app.js') + rd('ui/phone_view.js')).match(/data-scanner-(?:hint|detail)="[^"]*"/g) || []; };
/* what the board's own tables print: every label, caption and text of its items as the driver leaves them, two lines of one name put together, and the words the driver writes on them (a key of a table is not a word on the board) */
exports.board = function (edit) {
  var F = { data: rd('ui/diagram/board/pwr_board_data.js'), wire: rd('ui/diagram/board/pwr_board_wiring.js'), drv: rd('ui/diagram/board/pwr_arcade_board.js') + rd('ui/diagram/board/pwr_board.js') }, g = {};
  (edit || []).forEach(function (e) { if (F[e[0]].split(e[1]).length !== 2) throw new Error(e[0] + ' has not one "' + e[1] + '"'); F[e[0]] = F[e[0]].replace(e[1], e[2]); });
  new Function('window', F.data)(g); var bare = function (s) { return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/mg, ''); }, W = bare(F.wire), dict = {}, items = g.RD_PWR_BOARD_DOC.items.map(function (i) { return Object.assign({}, i); }), by = {};
  items.forEach(function (i) { by[i.id] = i; });
  W.replace(/\b(im\w+|bd\w+):\s*\{ props: \{([^}]*)/g, function (_, id, body) { var it = by[id]; if (it) body.replace(/\b(text|label|title|caption): '([^']*)'/g, function (_, k, v) { it[k] = v; }); });
  W.replace(/\{ id: '(bd\w+)', kind: '\w+'([^{}]*)/g, function (_, id, body) { var it = { id: id }; body.replace(/\b(text|label|title|caption): '([^']*)'/g, function (_, k, v) { it[k] = v; }); ['left', 'top'].forEach(function (k) { var m = new RegExp('\\b' + k + ': (\\d+)').exec(body); if (m) it[k] = +m[1]; }); items.push(it); });
  var put = function (s) { if (s && /[A-Z\u0394]/.test(s)) dict[exports.key(s)] = 1; };
  items.forEach(function (i) { ['text', 'label', 'title', 'caption'].forEach(function (k) { if (typeof i[k] === 'string') put(i[k]); }); });
  var T = items.filter(function (i) { return i.text && i.left != null; }); T.forEach(function (a) { T.forEach(function (b) { if (a !== b && Math.abs(a.left - b.left) < 45 && b.top > a.top && b.top - a.top < 26) put(a.text + ' ' + b.text); }); });
  put(/id="alarmTitle">([^<]*)</.exec(rd('ui/shell.html'))[1].toUpperCase());   // the alarm panel's heading, which ui/shell.css draws in capitals
  dict._names = Object.keys(dict); [W, bare(F.drv)].forEach(function (s) { (s.replace(/([{,]\s*)'[^'\n]*'\s*:/g, '$1').match(/'[A-Z0-9\u0394][A-Z0-9 \/()\u0394.?-]*'/g) || []).forEach(function (q) { put(q.slice(1, -1)); }); }); return dict;
};
