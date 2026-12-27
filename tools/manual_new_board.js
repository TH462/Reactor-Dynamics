/* tools/manual_new_board.js: the manual of the new board, kept for 1.13 as the passages that differ (2026-12-26).
 *
 * Manuals/ is the manual of the board that ships: 1.12 has the board of 1.12.0-rc3. The new board's manual was written before that decision. A second copy of eight chapters would drift, so what is kept is
 * Blueprint/manual_new_board.txt: for each passage that differs, the text that stands in Manuals/ and the text the new board needs in its place. Everything else has ONE source, so a fact changed in Manuals/
 * is changed for both. When somebody edits a passage that has a second form, the first form is no longer found and `--check` (test/run_manual_new_board.js) goes red until both are changed.
 *
 *   node tools/manual_new_board.js --check         every passage is found, in order; exit 1 otherwise
 *   node tools/manual_new_board.js --out=<folder>  writes the new board's manual there, to read it
 *   node tools/manual_new_board.js --apply         1.13: writes it into Manuals/. Then the skill manual-edit, and delete the passages file, this tool and its runner
 *   node tools/manual_new_board.js --make=<folder> writes the passages file anew from a folder that holds the whole new manual (--out, edit there, --make: the way to change a passage)
 *
 * The file: `## <chapter>`, then `<<<`, the text in Manuals/, `===`, the new board's, `>>>`. Whole lines. A passage may repeat a line of its surroundings where it would otherwise not be found in one place. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'Manuals'), FILE = path.join(ROOT, 'Blueprint', 'manual_new_board.txt'), DOCS = require('./pack_manuals.js').DOCS;
function read(f) { return fs.readFileSync(f, 'utf8').split('\n'); }
function find(L, w, from) { for (var i = from; i + w.length <= L.length; i++) { var k = 0; while (k < w.length && L[i + k] === w[k]) k++; if (k === w.length) return i; } return -1; }
/* the passages of the file, by chapter */
function parse(text) {
  var out = {}, ch = null, cur = null, side = 0;
  text.split('\n').forEach(function (l) {
    if (side === 0) { var m = /^## (\S+)$/.exec(l); if (m) ch = out[m[1]] = []; else if (l === '<<<') { cur = [[], []]; side = 1; } return; }
    if (l === '===' && side === 1) side = 2; else if (l === '>>>' && side === 2) { ch.push(cur); side = 0; } else cur[side - 1].push(l);
  });
  return out;
}
/* the new board's chapter out of the shipped one; `lost`: the passages that are not there any more */
function turn(lines, pairs, lost) {
  var out = [], at = 0;
  pairs.forEach(function (p) { var i = find(lines, p[0], at); if (i < 0) { lost.push(p[0]); return; } out = out.concat(lines.slice(at, i), p[1]); at = i + p[0].length; });
  return out.concat(lines.slice(at));
}
function all(dir, text) { var P = parse(text), res = { files: {}, lost: [], n: 0 }; Object.keys(P).forEach(function (f) { var lost = []; res.n += P[f].length; res.files[f] = turn(read(path.join(dir, f)), P[f], lost).join('\n'); lost.forEach(function (l) { res.lost.push(f + ': ' + l.join(' / ')); }); }); return res; }
/* the passages between two texts: runs of differing lines */
function pairsOf(A, B) {
  var n = A.length, m = B.length, T = []; for (var i = n; i >= 0; i--) { T[i] = new Uint16Array(m + 1); if (i < n) for (var j = m - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]); }
  var out = [], a = 0, b = 0, end = 0;
  while (a < n || b < m) {
    if (a < n && b < m && A[a] === B[b]) { a++; b++; continue; }
    var a0 = a, b0 = b; while ((a < n || b < m) && !(a < n && b < m && A[a] === B[b])) { if (b >= m || (a < n && T[a + 1][b] >= T[a][b + 1])) a++; else b++; }
    while (a0 > end && (a === a0 || find(A, A.slice(a0, a), end) !== a0 || A.slice(a0, a).every(function (l) { return !l.trim(); }))) { a0--; b0--; }   // not found in one place, or nothing to find: a line of the surroundings comes along
    out.push([A.slice(a0, a), B.slice(b0, b)]); end = a;
  }
  return out;
}
module.exports = { FILE: FILE, DIR: DIR, parse: parse, turn: turn, all: all };
if (require.main === module) {
  var arg = function (k) { var x = process.argv.filter(function (a) { return a.indexOf('--' + k) === 0; })[0]; return x === undefined ? null : x.slice(k.length + 3); }, mk = arg('make');
  if (mk) {
    var body = 'The passages in which the manual of the new board (1.13) differs from Manuals/. Read tools/manual_new_board.js before editing.\n';
    DOCS.forEach(function (f) { var p = pairsOf(read(path.join(DIR, f)), read(path.join(mk, f))); if (p.length) body += '\n## ' + f + '\n' + p.map(function (q) { return '<<<\n' + q[0].join('\n') + '\n===\n' + (q[1].length ? q[1].join('\n') + '\n' : '') + '>>>\n'; }).join(''); });
    var back = all(DIR, body); DOCS.forEach(function (f) { if (back.files[f] !== undefined && back.files[f] !== read(path.join(mk, f)).join('\n')) { console.log('does not come back whole: ' + f); process.exitCode = 1; } });
    if (!process.exitCode) { fs.writeFileSync(FILE, body); console.log('Wrote ' + path.relative(ROOT, FILE) + ': ' + back.n + ' passages'); }
  } else {
    var r = all(DIR, fs.readFileSync(FILE, 'utf8')), to = arg('out') || (arg('apply') !== null ? DIR : null);
    r.lost.forEach(function (l) { console.log('NOT FOUND in Manuals/  ' + l.slice(0, 300)); });
    if (r.lost.length) process.exit(1);
    if (to) Object.keys(r.files).forEach(function (f) { fs.writeFileSync(path.join(to, f), r.files[f]); });
    console.log(r.n + ' passages, all found' + (to ? '; written to ' + to : ''));
  }
}
