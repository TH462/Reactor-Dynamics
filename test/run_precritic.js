/*
 * test/run_precritic.js — gate for tools/precritic.js (2026-12-18, owner: "Let's impliment the improvements").
 * Unit tests on synthetic diffs: the parser, then each of the six flag kinds, a benign diff that must flag
 * nothing, and the CLI against a throwaway git repo. INJECTION: for each kind, analyze() is re-run with that one
 * detector disabled and the kind's check must go RED (the check is evaluated on the disabled output and must fail).
 *   node test/run_precritic.js
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');
var P = require('../tools/precritic.js');

var GREEN = '\x1b[32m', RED = '\x1b[31m', DIM = '\x1b[2m', RST = '\x1b[0m';
var pass = 0, fail = 0;
function ck(name, ok, detail) {
  if (ok) { pass++; console.log(GREEN + '  ✓' + RST + ' ' + name); }
  else { fail++; console.log(RED + '  ✗' + RST + ' ' + name + DIM + '  ' + (detail || '') + RST); }
}

function diff(file, removed, added, oldAt, newAt) {
  return 'diff --git a/' + file + ' b/' + file + '\n--- a/' + file + '\n+++ b/' + file + '\n@@ -' + (oldAt || 10) + ',' + removed.length +
    ' +' + (newAt || 10) + ',' + added.length + ' @@\n' + removed.map(function (l) { return '-' + l; }).join('\n') +
    (removed.length ? '\n' : '') + added.map(function (l) { return '+' + l; }).join('\n') + '\n';
}
var kinds = function (fl) { return fl.map(function (f) { return f.kind; }).join(','); };

// ---- parser
var pd = P.parseDiff(diff('test/a.js', ['x', 'y'], ['z'], 40, 50) + diff('test/b.js', [], ['q'], 1, 7));
ck('parser: two files', pd.size === 2);
ck('parser: removed line numbers count up from the old side', pd.get('test/a.js').removed[1].n === 41 && pd.get('test/a.js').removed[0].text === 'x');
ck('parser: added line numbers count up from the new side', pd.get('test/b.js').added[0].n === 7);
var del = P.parseDiff('diff --git a/test/gone.js b/test/gone.js\ndeleted file mode 100644\n--- a/test/gone.js\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-ck(\'gone\', true === 1);\n');
ck('parser: a deleted file keeps its old name', del.has('test/gone.js') && del.get('test/gone.js').removed.length === 1);

// ---- one fixture per kind: [kind, diff text]
var CASES = [
  ['removed-check', diff('test/run_x.js', ["  ck('hold within band', v, v < 1, '<1');"], ["  var z = 1;"])],
  ['changed-check', diff('test/run_x.js', ["  ck('layer count equals off', on === off, 'x');"], ["  ck('layer count equals off', on <= off, 'x');"])],
  ['changed-bound', diff('test/run_x.js', ["var CAP = 0.25, COST_RATIO = 2.5;"], ["var CAP = 0.25, COST_RATIO = 3.5;"])],
  ['baseline-down', diff('test/run_all.js', ["  'run_x.js':  { code: 0, score: '40checks 0failed' },"], ["  'run_x.js':  { code: 0, score: '39checks 0failed' },"])],
  ['uninjected', diff('test/run_x.js', [], ["  ck('a brand new claim', a === 2, 'x');"])],
  ['skip', diff('test/run_x.js', [], ["  ck('always green', 'x', true, 'x');"])]
];
CASES.forEach(function (c) {
  var on = P.analyze(c[1]), off = P.analyze(c[1], { disable: [c[0]] });
  ck(c[0] + ': flagged on its fixture', on.some(function (f) { return f.kind === c[0]; }), kinds(on));
  // INJECTION: with this detector switched off the same assertion must fail (a disabled detector goes red).
  var wouldPass = off.some(function (f) { return f.kind === c[0]; });
  ck(c[0] + ': INJECTION - detector disabled, the fixture check goes red', wouldPass === false, kinds(off));
});

// ---- finer behaviour
var a1 = P.analyze(diff('test/run_x.js', ["ck('t', n === 3);"], ["ck('t', n === 3);"]));
ck('an unchanged (moved) check flags nothing', a1.length === 0, kinds(a1));
var a2 = P.analyze(diff('test/run_x.js', ["ck('layers', n === off, 'x');"], ["ck('layers: it stays, reworded', n === off, 'x');", "// INJECTION: n=off+1 -> red"]));
ck('a reworded check with same numbers and operators is not changed-check', !a2.some(function (f) { return f.kind === 'changed-check'; }), kinds(a2));
ck('a new check with an injection line added is not uninjected', !a2.some(function (f) { return f.kind === 'uninjected'; }) && !P.analyze(diff('test/run_x.js', [], ["ck('new', a>1);", "var MUTATIONS = [];"])).some(function (f) { return f.kind === 'uninjected'; }));
var up = P.analyze(diff('test/run_all.js', ["  'run_x.js': { code: 0, score: '40checks 0failed' },"], ["  'run_x.js': { code: 0, score: '41checks 0failed' },"]));
ck('baseline score going UP flags nothing', up.length === 0, kinds(up));
ck('baseline code 0 -> 1 flags', P.analyze(diff('test/run_all.js', ["  'run_x.js': { code: 0, score: '5/5' },"], ["  'run_x.js': { code: 1, score: '5/5' },"])).some(function (f) { return f.kind === 'baseline-down'; }));
ck('baseline failures 0 -> 2 flags', P.analyze(diff('test/run_all.js', ["  'run_x.js': { code: 0, secs: 4, score: '40passed 0failed' },"], ["  'run_x.js': { code: 0, secs: 4, score: '40passed 2failed' },"])).some(function (f) { return f.kind === 'baseline-down'; }));
ck('N/N denominator drop flags', P.analyze(diff('test/run_all.js', ["  'run_x.js': { code: 0, score: '51/51' },"], ["  'run_x.js': { code: 0, score: '50/50' },"])).some(function (f) { return f.kind === 'baseline-down'; }));
['it.only(\'a\', f)', 'describe.skip(\'a\', f)', "// ck('was a check', x === 1);", "ok(true)"].forEach(function (l) {
  ck('skip pattern: ' + l, P.analyze(diff('test/run_x.js', [], [l])).some(function (f) { return f.kind === 'skip'; }));
});
ck('a bound-like word inside a longer word is not a bound (capture, maxwell)', P.analyze(diff('test/run_x.js', ['var capture = 1;', 'var minutes = 5;'], ['var capture = 2;', 'var minutes = 6;'])).length === 0);
ck('camelCase bound names count (maxRatePerMin)', P.analyze(diff('test/run_x.js', ['var maxRatePerMin = 5;'], ['var maxRatePerMin = 9;'])).some(function (f) { return f.kind === 'changed-bound'; }));
ck('only test/ and perturb_sweep are read', P.analyze(diff('engines/pwr/x.js', ["ck('a', a === 1);"], [])).length === 0 && P.analyze(diff('tools/perturb_sweep.js', ["ck('a', a === 1);"], [])).length === 1);
ck('output line is file:line kind — text', /^test\/run_x\.js:10 removed-check — /.test(P.fmt(P.analyze(CASES[0][1])[0])));

// ---- CLI against a throwaway repo: exit code and the PRECRITIC: N flags line
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'precritic-'));
function g() { var r = cp.spawnSync('git', Array.prototype.slice.call(arguments), { cwd: tmp, encoding: 'utf8' }); return r; }
g('init', '-q', '-b', 'develop'); g('config', 'user.email', 'a@b'); g('config', 'user.name', 'n');
fs.mkdirSync(path.join(tmp, 'test'));
fs.writeFileSync(path.join(tmp, 'test', 'run_t.js'), "ck('bound', v < 5);\nvar TOL = 1;\n");
g('add', '-A'); g('commit', '-q', '-m', 'one');
g('checkout', '-q', '-b', 'lane');
fs.writeFileSync(path.join(tmp, 'test', 'run_t.js'), "ck('bound', v < 50);\nvar TOL = 9;\n");
g('commit', '-qam', 'two');
var cli = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'precritic.js')], { cwd: tmp, encoding: 'utf8' });
ck('CLI: default base is the merge-base with develop; exit 1; last line counts', cli.status === 1 && /PRECRITIC: 2 flags\n$/.test(cli.stdout) && /^test\/run_t\.js:1 changed-check/.test(cli.stdout), cli.stdout + cli.stderr);
g('checkout', '-q', 'develop');
var clean = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'precritic.js')], { cwd: tmp, encoding: 'utf8' });
ck('CLI: nothing changed exits 0 with PRECRITIC: 0 flags', clean.status === 0 && /PRECRITIC: 0 flags/.test(clean.stdout), clean.stdout + clean.stderr);
fs.rmSync(tmp, { recursive: true, force: true });

console.log('\nPRECRITIC GATE: ' + (fail ? 'FAIL' : 'OK') + '  ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
