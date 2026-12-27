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
ck('   red when broken: a control ("Turbine Load") is turned with the texts, so its outline never comes', differ({ 'ui/board_words.js': [["'title', 'control']", "'title']"], ["target: 1, read: 1", "target: 1, control: 1, read: 1"]] }).length > 0);
/* the tab of the time warp ("until PRIMARY PRESSURE is above ...") finds what a row waits for by the gauge's name at the head of its label: a label left in the other board's name says nothing there */
function heads(edit) { var R0 = O.load(edit), l = []; R0.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (s, i) { (s.accs || []).forEach(function (e) { if (e.p && /\d/.test(e.label) && !e.hidden && !e.cmd && !e.hold_s && !e.still_s && /^([<>]=?|~)$/.test(e.op) && ((+e.wait_speed || +s.wait_speed || 1) > 1) && Object.keys(R0.BoardWords.NAMES).concat('Boron').some(function (n) { return String(e.label).indexOf(n + ' ') === 0; })) l.push(p.id + ' ' + (i + 1) + ': ' + e.label); }); }); }); return l; }
var hd = heads(); ck('every row a fast clock waits for opens with its gauge as the board writes it', !hd.length, hd);
ck('   red when broken: "Output settled near 75 MW" is left as it is', heads({ 'ui/board_words.js': [['|settled|', '|']] }).length > 0);
var W = 'ui/board_words.js', red = function (n, q, want, list) { ck('   red when broken: ' + n, q[list].some(function (x) { return x.indexOf(want) >= 0; }), [q[list].length + ' found']); };
red('a name in the table (STEAM GENERATOR LEVEL -> SG LEVEL)', look(O.load((function (o) { o[W] = [["'Steam gen. level': 'STEAM GENERATOR LEVEL'", "'Steam gen. level': 'SG LEVEL'"]]; return o; })({})), D), '"LEVEL"', 'caps');
red('a card in the table (AUX FEED WATER -> AUX FEEDWATER)', look(O.load((function (o) { o[W] = [["'Auxiliary feed': 'AUX FEED WATER', 'Safety", "'Auxiliary feed': 'AUX FEEDWATER', 'Safety"]]; return o; })({})), D), 'FEEDWATER', 'caps');
red('a name missing from the table (Coolant temp)', look(O.load((function (o) { o[W] = [["'Coolant temp': 'AVG COOLANT TEMPERATURE', 'Subcooling'", "'Subcooling'"]]; return o; })({})), D), 'Coolant temp', 'left');
function noName(edit, want, n) { var d = O.board(edit); red('on the board, ' + n, look(RD, d), want, 'caps'); }
noName([['wire', "text: 'SG PRESS' } }", "text: 'STEAM PRESS' } }"]], '"PRESS"', 'SG PRESS reads STEAM PRESS again');
noName([['wire', "label: 'COOLDOWN RATE'", "label: 'COOLING RATE'"]], '"COOLDOWN"', 'COOLDOWN RATE has another label');
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
