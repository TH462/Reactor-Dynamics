/* run_board_names_old.js: every control and reading a workstep, a "More information" text or an Instructor's message names is on the board players have (no ?board=new), under exactly that name.
 * The texts are WRITTEN in the new board's names (run_walkthrough_names.js holds them against that board) and turned by ui/board_words.js. Here they are turned as the page turns them and held against the
 * labels, captions and texts of the board's own tables and the words its driver writes (test/old_names.js). Static; verify_board_names_ui.js does the same on the drawn page.
 * 1 no word in capitals that nothing on the board prints;  2 no name and no tab of the new board left over;  3 turning twice changes nothing.  Each again with a name broken, in the table and on the board. */
'use strict';
var O = require('./old_names.js'), pass = 0, fail = 0;
function ck(n, ok, bad) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (!ok && bad ? '\n        ' + bad.slice(0, 40).join('\n        ') : '')); }
var RD0 = O.load();   // the names of the new board, from the table as it is
function look(RD, dict) {
  var o = { n: 0, named: 0, caps: [], left: [], twice: [] };
  O.texts(RD).forEach(function (x) { o.n++; O.runs(x[1]).forEach(function (r) { var b = O.left(r, dict); if (b.length) o.caps.push('"' + b.join(' ') + '" in ' + x[0] + ': ' + x[1]); else o.named++; });
    O.newNames(x[1], RD0).forEach(function (n) { o.left.push('"' + n + '" in ' + x[0] + ': ' + x[1]); }); if (RD.BoardWords.text(x[1]) !== x[1]) o.twice.push(x[0] + ': ' + x[1] + ' -> ' + RD.BoardWords.text(x[1])); });
  return o;
}
var D = O.board(), RD = O.load(), r = look(RD, D);
console.log('\n=== the walkthroughs and the Instructor in the names of the default board: ' + r.n + ' texts, ' + r.named + ' names ===');
ck('the texts and the names were read (over 1600 and 2400), ' + D._names.length + ' labels on the board', r.n > 1600 && r.named > 2400 && D._names.length > 90, [JSON.stringify([r.n, r.named, D._names.length])]);
ck('every word in capitals is printed on the board', !r.caps.length, r.caps);
ck('no name and no tab of the new board is left', !r.left.length, r.left);
ck('turning a text twice changes nothing', !r.twice.length, r.twice);
var big = O.texts(RD).filter(function (x) { return /[A-Z]\?["\u201d]? [A-Z][a-z]/.test(x[1]); }).map(function (x) { return x[0] + ': ' + x[1]; }); ck('no capital after a key that ends in a question mark (RELEASE?)', !big.length, big);
/* the gauges a check marks (`watch`, `hl_watch`, `hl`) are the control labels of the board, not words of a text: "Letdown Flow" turned to "LETDOWN Flow" is an outline that never comes */
function marks(edit, asWritten) { var R0 = O.load(edit, asWritten), l = []; R0.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (s, i) { [s.control, s.hl, s.hl_watch, (s.stand || {}).watch].concat([].concat.apply([], (s.accs || []).map(function (a) { return [a.hl, a.hl_watch, a.watch]; }))).forEach(function (x) { l.push(p.id + ' ' + (i + 1) + ' ' + JSON.stringify(x)); }); }); }); return l; }
var m0 = marks(null, true), differ = function (e) { return marks(e).filter(function (x, i) { return x !== m0[i]; }); }, md = differ(); ck('the labels of the gauges to mark are left as they are', m0.length > 500 && !md.length, md.concat(m0.length + ' lists'));
ck('   red when broken: the lists of a check (`watch`) are turned with the texts', differ({ 'ui/board_words.js': [["if (i === 'watch' && Array", "if (i === 'no' && Array"]] }).length > 0);
ck('   red when broken: a control ("Turbine Load") is turned with the texts, so its outline never comes', differ({ 'ui/board_words.js': [["'title', 'control', 'proc'", "'title', 'proc'"], ["target: 1, read: 1", "target: 1, control: 1, read: 1"]] }).length > 0);
/* the tab of the time warp ("until PRIMARY PRESSURE is above ...") finds what a row waits for by the gauge's name at the head of its label: a label left in the other board's name says nothing there */
function heads(edit) { var R0 = O.load(edit), l = []; R0.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (s, i) { (s.accs || []).forEach(function (e) { if (e.p && /\d/.test(e.label) && !e.hidden && !e.cmd && !e.hold_s && !e.still_s && /^([<>]=?|~)$/.test(e.op) && ((+e.wait_speed || +s.wait_speed || 1) > 1) && Object.keys(R0.BoardWords.NAMES).concat('Boron').some(function (n) { return String(e.label).indexOf(n + ' ') === 0; })) l.push(p.id + ' ' + (i + 1) + ': ' + e.label); }); }); }); return l; }
var hd = heads(); ck('every row a fast clock waits for opens with its gauge as the board writes it', !hd.length, hd);
ck('   red when broken: "Output settled near 75 MW" is left as it is', heads({ 'ui/board_words.js': [['|settled|', '|']] }).length > 0);
/* the cause in the trip notice stands after a colon and is turned by itself (cklTripNoticeText, ui/app.js): a gauge in the board's capitals, or a plain lower-case sentence. "The reactor tripped: Primary pressure rose" is neither (text review, 2026-12-27) */
function causes(edit) { var s = require('fs').readFileSync(require('path').join(__dirname, '../layers/instructor_layer.js'), 'utf8'), t = new Function('return {' + /var TRIP_WHY = \{([\s\S]*?)\n  \};/.exec(s)[1] + '}')(), W0 = O.load(edit).BoardWords; return Object.keys(t).map(function (k) { return W0.text(t[k][0]); }); }
var cs = causes(), plainCap = function (l) { return l.filter(function (c) { return /^[A-Z][a-z]/.test(c); }); }; ck('no cause of a trip starts with a plain word in a capital after the colon', cs.length > 15 && !plainCap(cs).length, plainCap(cs).concat(cs.length + ' causes'));
ck('   red when broken: the table leaves "Primary pressure rose" as it is', plainCap(causes({ 'ui/board_words.js': [['| rose (?:to|past|too)\\b', '']] })).length > 0);
var W = 'ui/board_words.js', red = function (n, q, want, list) { ck('   red when broken: ' + n, q[list].some(function (x) { return x.indexOf(want) >= 0; }), [q[list].length + ' found']); };
red('a name in the table (STEAM GENERATOR LEVEL -> SG LEVEL)', look(O.load((function (o) { o[W] = [["'Steam gen. level': 'STEAM GENERATOR LEVEL'", "'Steam gen. level': 'SG LEVEL'"]]; return o; })({})), D), '"LEVEL"', 'caps');
red('a card in the table (AUX FEED WATER -> AUX FEEDWATER)', look(O.load((function (o) { o[W] = [["'Auxiliary feed': 'AUX FEED WATER', 'Safety", "'Auxiliary feed': 'AUX FEEDWATER', 'Safety"]]; return o; })({})), D), 'FEEDWATER', 'caps');
red('a name missing from the table (Coolant temp)', look(O.load((function (o) { o[W] = [["'Coolant temp': 'AVG COOLANT TEMPERATURE', 'Subcooling'", "'Subcooling'"]]; return o; })({})), D), 'Coolant temp', 'left');
function noName(edit, want, n) { var d = O.board(edit); red('on the board, ' + n, look(RD, d), want, 'caps'); }
noName([['wire', "text: 'SG PRESS' } }", "text: 'STEAM PRESS' } }"]], '"PRESS"', 'SG PRESS reads STEAM PRESS again');
noName([['wire', "label: 'COOLDOWN RATE'", "label: 'COOLING RATE'"]], '"COOLDOWN"', 'COOLDOWN RATE has another label');

/* 4 THE REFUSALS AND THE SCANNER: "Open TRIP BLOCKS (Reactor tab)" reached the toast and the Scanner bar of a board without tabs (critic, 2026-12-27). The Scanner writes words in capitals to stress them, so there only names of the
 * new board are looked for; "Injection" is a word of it there (High Pressure Injection), never the reading INJ FLOW */
function said(list, RD) { var o = { n: list.length, own: 0, caps: [], left: [], twice: [] }; list.forEach(function (x) { O.newNames(x[1], RD0).forEach(function (n) { if (n !== 'Injection') o.left.push('"' + n + '" in ' + x[0] + ': ' + x[1]); });
  if (/\b(?:Reactor|Primary|Secondary|Turbine|Inventory|Containment|Emergency) tab\b|\(\s*\)/.test(x[1])) o.left.push('a tab in ' + x[0] + ': ' + x[1]); if (RD.BoardWords.text(x[1]) !== x[1]) o.twice.push(x[0] + ': ' + x[1]);
  if (x[2]) { o.own++; O.runs(x[1]).forEach(function (r) { var b = O.left(r, D); if (b.length) o.caps.push('"' + b.join(' ') + '" in ' + x[0] + ': ' + x[1]); }); } }); return o; }
var ref = said(O.refusals(RD), RD), sc = O.scanner(RD), scan = said(sc.texts, RD);
ck('refusals: read (over 150 sentences, over 50 in the player\'s words)', ref.n > 150 && ref.own > 50, [ref.n + ', ' + ref.own]);
ck('refusals: no name and no tab of the new board is left', !ref.left.length, ref.left); ck('refusals: every word in capitals is printed on the board', !ref.caps.length, ref.caps); ck('refusals: turning twice changes nothing', !ref.twice.length, ref.twice);
ck('the Scanner: read (over 250 texts), no name and no tab of the new board is left', scan.n > 250 && !scan.left.length, scan.left.concat(scan.n + ' texts')); ck('the Scanner: every sentence of its table for this board still stands in the text it replaces', !sc.missing.length, sc.missing);
var hints = O.hints(), ht = hints.filter(function (h) { return /\b(?:Reactor|Primary|Secondary|Turbine|Inventory|Containment|Emergency) tab\b/.test(h); }); ck('the hints in the page name no tab of the new board', hints.length > 30 && !ht.length, ht.concat(hints.length + ' hints'));
var noParen = O.load({ 'ui/board_words.js': [["'(?:\\\\)|, )', 'g')", "'(?:NO|NO)', 'g')"]] }); red('a tab in parentheses is not turned', said(O.refusals(noParen), noParen), 'Reactor tab', 'left');
red('a refusal names a control this board does not print', said(O.refusals(RD, { 'engines/pwr2/pwr2_engine.js': [['block IR HIGH FLUX.', 'block IR FLUX GATE.']] }), RD), 'GATE', 'caps');
red('the Scanner names a heading of the new board', said(O.scanner(RD, [['Everything that moves neutrons by hand lives on this card.', 'Everything is under Boron target on the Reactor tab, see Rod drive power (Reactor tab).']]).texts.map(function (x) { return [x[0], x[1].replace('ROD MG', 'Rod drive power')]; }), RD), 'Rod drive power', 'left');
ck('   red when broken: a Scanner sentence edited in one place only', O.scanner(RD, [["['Everything that moves neutrons by hand is here.',", "['Everything that moves neutrons by hand is gone.',"]]).missing.length > 0);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
