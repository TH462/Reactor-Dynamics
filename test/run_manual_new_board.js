/* test/run_manual_new_board.js: the new board's manual (1.13) still fits on the manual that ships (tools/manual_new_board.js, 2026-12-26). A passage of Manuals/ that has a second form in
 * Blueprint/manual_new_board.txt was changed: change the second form too. 1.13 applies the file and deletes it with this runner. */
'use strict';
var fs = require('fs'), T = require('../tools/manual_new_board.js'), text = fs.readFileSync(T.FILE, 'utf8'), n = 0, f = 0;
function ok(c, s) { n++; if (!c) f++; console.log((c ? '  PASS  ' : '  FAIL  ') + s); }
var r = T.all(T.DIR, text); r.lost.forEach(function (l) { console.log('        ' + l.slice(0, 260)); });
ok(r.n > 0 && !r.lost.length, 'each of the ' + r.n + ' passages with a second form stands in Manuals/ as the file has it');
/* the check notices: one word changed inside a paired passage of each chapter */
var P = T.parse(text), blind = Object.keys(P).filter(function (ch) { var lines = fs.readFileSync(T.DIR + '/' + ch, 'utf8').split('\n'), w = P[ch][0][0].filter(function (l) { return l.trim(); })[0], lost = []; lines[lines.indexOf(w)] = w + ' x'; T.turn(lines, P[ch], lost); return !lost.length; });
ok(!blind.length, 'a changed passage is noticed in every chapter' + (blind.length ? ': not in ' + blind : ''));
ok(/On a phone, and on a small window/.test(r.files['ch2_board_reactor.md']) && !/On a phone, and on a small window/.test(fs.readFileSync(T.DIR + '/ch2_board_reactor.md', 'utf8')), 'the phone section of the new board is in its manual and not in the one that ships');
console.log('\n  run_manual_new_board: ' + (n - f) + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
