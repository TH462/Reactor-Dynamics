/*
 * test/run_precritic.js — gate for tools/precritic.js (2026-12-18, owner: "Let's impliment the improvements").
 * suite(P) is a list of fixtures (base text, head text, what must or must not flag) plus the CLI on a throwaway
 * repo. The tool is then MUTATED: each mutant is a source edit of tools/precritic.js (a threshold, a dedupe, a
 * comparison, a detector), compiled fresh, and the suite re-run against it; the mutant must turn at least one
 * fixture red or this gate reds ("survived"). A mutant whose find text is absent or ambiguous is stale and reds.
 *   node test/run_precritic.js
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');
var vm = require('vm');
var TOOL = path.join(__dirname, '..', 'tools', 'precritic.js');
var SRC = fs.readFileSync(TOOL, 'utf8');
var GREEN = '\x1b[32m', RED = '\x1b[31m', DIM = '\x1b[2m', RST = '\x1b[0m';

function load(src) {
  var m = { exports: {} };
  vm.runInNewContext('(function (module, require, process) {' + src.replace(/^#!.*\n/, '') + '\n})', {}, { filename: 'precritic.js' })(m, require, { argv: [], exit: function () {} });
  return m.exports;
}

function T(file, base, head) { return [{ file: file, base: base, head: head }]; }
function kinds(fl) { return fl.map(function (f) { return f.kind; }).join(','); }

function suite(P, withCli) {
  var r = [];
  function ck(name, ok, detail) { r.push([name, !!ok, detail || '']); }
  function flags(file, base, head) { return P.analyzeFiles(T(file, base, head)); }
  function has(fl, k) { return fl.some(function (f) { return f.kind === k; }); }
  var X = 'test/run_x.js';

  // statements: a multi-line check is one statement, ended at its balanced paren
  var st = P.statements("a();\nck('m',\n  Math.abs(e) < 0.5,\n  'x');\nb();", function (l) { return /^ck\(/.test(l); }, true);
  ck('statements: a multi-line ck( is one statement from line 2 to 4', st.length === 1 && st[0].n === 2 && st[0].end === 4, JSON.stringify(st.map(function (s) { return [s.n, s.end]; })));
  var bl = P.baselines("var B = {\n  'run_a.js': { code: 0, score: '5/5' },\n  'run_ops.js': {\n    secs: 40,\n    code: 1, score: '37/47 162passed 11failed',\n    note: 'x' },\n};");
  ck('baselines: one-line and multi-line entries both parse', bl['run_a.js'].score === '5/5' && bl['run_ops.js'].code === 1 && bl['run_ops.js'].n === 3, JSON.stringify(bl));

  // removed-check
  var f = flags(X, "ck('hold within band', v < 1, '<1');\n", "var z = 1;\n");
  ck('removed-check: a removed check with no counterpart', has(f, 'removed-check') && f[0].line === 1, kinds(f));
  // changed-check
  f = flags(X, "ck('layer count equals off', on === off, 'x');\n", "ck('layer count equals off', on <= off, 'x');\n");
  ck('changed-check: === to <= is flagged as an operator change', has(f, 'changed-check') && /operators/.test(f[0].text), kinds(f));
  f = flags(X, "ck('err small',\n  Math.abs(err) < 0.5,\n  'x');\n", "ck('err small',\n  Math.abs(err) < 5,\n  'x');\n");
  ck('changed-check: a number moved on a continuation line', has(f, 'changed-check') && f[0].line === 1, kinds(f));
  f = flags(X, "ck('count',\n  n >= 3,\n  'x');\n", "ck('count',\n  n > 3,\n  'x');\n");
  ck('changed-check: >= to > on its own line', has(f, 'changed-check'), kinds(f));
  f = flags(X, "ck('layers equal off', a < 5);\n", "ck('layers equal off reworded', a < 7);\n");
  ck('pairing: a reworded label with a changed number is changed-check, not removed-check', has(f, 'changed-check') && !has(f, 'removed-check'), kinds(f));
  f = flags(X, "ck('same', a < 5);\nck('same', a < 9);\n", "ck('same', a < 9);\nck('same', a < 5);\n");
  ck('moved-line dedupe: two swapped same-label checks flag nothing', f.length === 0, kinds(f));
  f = flags(X, "ck('t', a === 1 && b === 2);\n", "ck('t', a === 1 && b === 2 && c === 3);\n");
  ck('a pure added conjunct (old numbers and operators all kept) is not a weakening', !has(f, 'changed-check'), kinds(f));
  [["a < 0.5 && x", "a < 0.5 || x"], ["a < 0.5", "a < 5 || a < 0.5"], ["a < 0.5", "a < 5 && c > 0.5"], ["a < 0.5", "a < 0.5 || b"], ["a < 0.5", "a < 0.5 ? true : true"], ["a < 0.5", "!(a >= 0.5)"], ["a < 0.5", "!(a < 0.5)"], ["a < 0.5 && b", "a < 0.5"]].forEach(function (p) {
    var q = flags(X, "ck('t', " + p[0] + ", 'x');\n", "ck('t', " + p[1] + ", 'x');\n");
    ck('loosening flagged: ' + p[0] + '  ->  ' + p[1], has(q, 'changed-check'), kinds(q));
  });
  f = flags(X, "ck('t', a < 0.5 && x, 'x');\n", "ck('t', a < 0.5 && x && y > 1, 'x');\n");
  ck('a pure added conjunct with its own clause still flags nothing', f.length === 0, kinds(f));
  f = flags(X, "ck('t', a ?? b, o?.p);\n", "ck('t', a ?? b ?? c, o?.p?.q);\n");
  ck('?? and ?. are not ternaries', f.length === 0, kinds(f));
  f = flags(X, "ck('t', n === 3);\n", "ck('t', n === 3);\n// INJECTION: n = 4\n");
  ck('an unchanged check flags nothing', f.length === 0, kinds(f));
  f = flags(X, "expect(a < 2);\n", "expect(a < 20);\n");
  ck('expect( is a check', has(f, 'changed-check'), kinds(f));
  f = flags(X, "if (!(a < 2)) { fail++; }\n", "if (!(a < 20)) { fail++; }\n");
  ck('hand-rolled if (!(...)) { fail++ } is a check', has(f, 'changed-check'), kinds(f));
  f = flags(X, "fail++;\n", "var z;\n");
  ck('a removed fail++ is a removed check', has(f, 'removed-check'), kinds(f));

  // changed-bound
  f = flags(X, "var CAP = 0.25, COST_RATIO = 2.5;\n", "var CAP = 0.25, COST_RATIO = 3.5;\n");
  ck('changed-bound: COST_RATIO 2.5 -> 3.5, CAP untouched', has(f, 'changed-bound') && /COST_RATIO/.test(f[0].text) && f.length === 1, kinds(f));
  f = flags(X, "var slackPct = 5;\nvar timeoutMs = 100;\nvar tolerance = 1;\n", "var slackPct = 9;\nvar timeoutMs = 900;\nvar tolerance = 4;\n");
  ck('changed-bound: slack, timeout and tolerance are bound words', f.filter(function (x) { return x.kind === 'changed-bound'; }).length === 3, kinds(f));
  f = flags(X, "var BANDS = [\n  1, 2,\n  3 ];\n", "var BANDS = [\n  1, 2,\n  30 ];\n");
  ck('changed-bound: a number changed inside a bound-named multi-line array', has(f, 'changed-bound'), kinds(f));
  f = flags(X, "var capture = 1; var minutes = 5;\n", "var capture = 2; var minutes = 6;\n");
  ck('changed-bound: capture and minutes are not bounds', f.length === 0, kinds(f));
  f = flags(X, "var A_MAX = 5;\nvar B_MAX = 6;\n", "var A_MAX = 5;\nvar B_MAX = 9;\n");
  ck('changed-bound: pairs the same constant name (A_MAX unchanged, B_MAX flagged)', f.length === 1 && /B_MAX/.test(f[0].text), kinds(f));
  f = flags(X, "var maxRatePerMin = 5;\n", "var maxRatePerMin = 9;\n");
  ck('changed-bound: camelCase names count', has(f, 'changed-bound'), kinds(f));

  // baseline-down
  function bf(o, n) { return P.analyzeFiles(T('test/run_all.js', "  'run_x.js': { code: " + o[0] + ", score: '" + o[1] + "' },\n", "  'run_x.js': { code: " + n[0] + ", score: '" + n[1] + "' },\n")); }
  ck('baseline-down: 40checks -> 39checks', has(bf([0, '40checks 0failed'], [0, '39checks 0failed']), 'baseline-down'));
  ck('baseline-down: failures 0 -> 2', has(bf([0, '40passed 0failed'], [0, '40passed 2failed']), 'baseline-down'));
  ck('baseline-down: N/N denominator drop', has(bf([0, '51/51'], [0, '50/50']), 'baseline-down'));
  ck('baseline-down: code 0 -> 1', has(bf([0, '5/5'], [1, '5/5']), 'baseline-down'));
  ck('baseline: score up flags nothing', bf([0, '40checks 0failed'], [0, '41checks 0failed']).length === 0);
  ck('baseline: code 1 -> 0 with a better score flags nothing', bf([1, '37/47 5failed'], [0, '40/47 2failed']).length === 0);
  ck('baseline: a removed entry flags', has(P.analyzeFiles(T('test/run_all.js', "  'run_x.js': { code: 0, score: '5/5' },\n", "")), 'baseline-down'));
  ck('baseline: run_all.js check-like text is not read as a check', P.analyzeFiles(T('test/run_all.js', "ck('a', a < 1);\n", "")).length === 0);
  f = P.analyzeFiles(T('test/run_all.js', "  'run_ops.js': {\n    secs: 40,\n    code: 1, score: '37/47 162passed 11failed',\n  },\n", "  'run_ops.js': {\n    secs: 40,\n    code: 1, score: '36/47 160passed 11failed',\n  },\n"));
  ck('baseline-down: a multi-line entry is read', has(f, 'baseline-down'), kinds(f));

  // uninjected
  f = flags(X, "var z = 1;\n", "var z = 1;\nck('brand new', a === 2, 'x');\n");
  ck('uninjected: a new check, no marker anywhere in the file', has(f, 'uninjected'), kinds(f));
  f = flags(X, "var MUTATIONS = [];\n", "var MUTATIONS = [];\nck('brand new', a === 2, 'x');\n");
  ck('uninjected: a marker elsewhere in the head file silences it', !has(f, 'uninjected'), kinds(f));

  // skip
  ["it.only('a', f);", "describe.skip('a', f);", "// ck('was a check', x === 1);", "ok(true);", "ck('always', 'x', true, 'x');", "ck('t', a === 1 || true);"].forEach(function (l) {
    ck('skip: ' + l, has(flags(X, "var z;\n", "var z;\n" + l + "\n"), 'skip'));
  });
  f = flags(X, "process.exit(fail ? 1 : 0);\n", "process.exit(0);\n");
  ck('skip: process.exit(fail ? 1 : 0) changed to process.exit(0)', has(f, 'skip'), kinds(f));
  f = flags(X, "var z;\n", "process.exit(0);\n");
  ck('skip: a new process.exit(0) alone is not flagged', !has(f, 'skip'), kinds(f));
  f = flags(X, "var z;\nck('a', a === 1);\n", "var z;\nif (!ready) return;\nck('a', a === 1);\n");
  ck('skip: an added early return before a check', has(f, 'skip'), kinds(f));
  f = flags(X, "var z;\n", "function h() {\n  return r;\n}\n");
  ck('skip: a value-returning helper is not an early return', f.length === 0, kinds(f));
  ck('only test/ and perturb_sweep are read', flags('engines/pwr/x.js', "ck('a', a === 1);\n", "").length === 0 && flags('tools/perturb_sweep.js', "ck('a', a === 1);\n", "").length === 1);
  f = P.analyzeFiles([{ file: X, base: "ck('a', a === 1);\n", head: "" }, { file: X, base: "ck('a', a === 1);\n", head: "" }]);
  ck('repeated hits are dropped', f.length === 1, kinds(f));
  ck('output line is file:line kind — text', /^test\/run_x\.js:1 removed-check — /.test(P.fmt(flags(X, "ck('a', b < 1);\n", "")[0])));

  if (withCli) {
    ck('resolve: A..B is base A, head B', JSON.stringify(P.resolve(['x..y'], '/')) === '{"base":"x","head":"y"}', JSON.stringify(P.resolve(['x..y'], '/')));
    var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'precritic-'));
    var g = function () { return cp.spawnSync('git', Array.prototype.slice.call(arguments), { cwd: tmp, encoding: 'utf8' }); };
    var node = function (args) { return cp.spawnSync(process.execPath, [TOOL].concat(args), { cwd: tmp, encoding: 'utf8' }); };
    g('init', '-q', '-b', 'develop'); g('config', 'user.email', 'a@b'); g('config', 'user.name', 'n');
    fs.mkdirSync(path.join(tmp, 'test'));
    fs.writeFileSync(path.join(tmp, 'test', 'run_t.js'), "ck('bound', v < 5);\nvar TOL = 1;\n// INJECTION\n");
    g('add', '-A'); g('commit', '-q', '-m', 'one');
    var one = g('rev-parse', 'HEAD').stdout.trim();
    g('checkout', '-q', '-b', 'lane');
    fs.writeFileSync(path.join(tmp, 'test', 'run_t.js'), "ck('bound', v < 50);\nvar TOL = 9;\n// INJECTION\n");
    g('commit', '-qam', 'two');
    var cli = node([]);
    ck('CLI: default base is the merge-base with develop; exit 1; counts', cli.status === 1 && /PRECRITIC: 2 flags\n$/.test(cli.stdout) && /^test\/run_t\.js:1 changed-check/.test(cli.stdout), cli.stdout + cli.stderr);
    var two = node([one + '..HEAD']), three = node([one + '...HEAD']);
    ck('CLI: a single A..B and A...B argument both work', two.status === 1 && /PRECRITIC: 2 flags/.test(two.stdout) && three.status === 1 && /PRECRITIC: 2 flags/.test(three.stdout), two.stderr + three.stderr);
    ck('CLI: base and head as two arguments', /PRECRITIC: 2 flags/.test(node([one, 'HEAD']).stdout));
    g('checkout', '-q', 'develop');
    var clean = node([]);
    ck('CLI: nothing changed exits 0 with PRECRITIC: 0 flags', clean.status === 0 && /PRECRITIC: 0 flags/.test(clean.stdout), clean.stdout + clean.stderr);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return r;
}

// Mutants of tools/precritic.js: [name, find, replace]. find must occur exactly once.
var MUTANTS = [
  ['pairing threshold 0.4 -> 0.95', 'var JACCARD_MIN = 0.4;', 'var JACCARD_MIN = 0.95;'],
  ['moved-line dedupe removed', "if (count[x.sq]) { count[x.sq]--; return false; } return true;", 'return true;'],
  ['multi-line statements cut to one line', 'if (depth <= 0) break;', 'break;'],
  ['removed-check not reported', "flags.push({ file: file, line: r.n, kind: 'removed-check'", "void ({ file: file, line: r.n, kind: 'removed-check'"],
  ['clause comparison disabled', "if (!keepsAll(clauseKeys(oldCd), clauseKeys(newCd))) why", 'if (false) why'],
  ['clauses not split (whole-statement keys)', "cd.split(/&&|\\|\\|/)", "[cd]"],
  ['|| added not flagged', "if (count(newCd, /\\|\\|/g) > count(oldCd, /\\|\\|/g))", 'if (false)'],
  ['?: added not flagged', "if (count(newCd, /(?<!\\?)\\?(?![.?])/g) > count(oldCd, /(?<!\\?)\\?(?![.?])/g))", 'if (false)'],
  ['! added not flagged', "if (count(newCd, /!(?!=)/g) > count(oldCd, /!(?!=)/g))", 'if (false)'],
  ['?? read as a ternary', "/(?<!\\?)\\?(?![.?])/g) > count(oldCd, /(?<!\\?)\\?(?![.?])/g)", "/\\?(?![.?])/g) > count(oldCd, /\\?(?![.?])/g)"],
  ['pure-addition tolerance removed', 'function keepsAll(a, b) {', 'function keepsAll(a, b) { return a.join() === b.join();'],
  ['changed-bound disabled', "flags.push({ file: file, line: tw.n, kind: 'changed-bound'", "void ({ file: file, line: tw.n, kind: 'changed-bound'"],
  ['bound pairing by statement, not name', 'hb.find(function (h) { return valueOf(h.cd, nm) !== null; })', 'hb[0]'],
  ['bound word slack removed', 'slack: 1, ', ''],
  ['bound word timeout removed', ', timeout: 1 }', ' }'],
  ['bound word tolerance removed', 'tolerance: 1, ', ''],
  ['array values not bound-checked', "|\\s*\\[)", ")"],
  ['expect( not a check', "ok|expect|assert(\\.\\w+)?|t\\.assert)", "ok|assert(\\.\\w+)?|t\\.assert)"],
  ['hand-rolled checks removed', 'var HAND = /', 'var HAND = /ZZZNEVER/, HAND_X = /'],
  ['baseline-down disabled', "flags.push({ file: file, line: y.n, kind: 'baseline-down'", "void ({ file: file, line: y.n, kind: 'baseline-down'"],
  ['baseline code change not read', "if (x.code === 0 && y.code !== 0) why", 'if (false) why'],
  ['baseline code 1 -> 0 flagged', 'if (x.code === 0 && y.code !== 0) why', 'if (x.code !== y.code) why'],
  ['baseline failure direction reversed', "p.w === 'fail' ? q.v > p.v : q.v < p.v", "p.w === 'fail' ? q.v < p.v : q.v < p.v"],
  ['baseline multi-line entries not read', "var seg = text.slice(h.at, i + 1 < hits.length ? hits[i + 1].at : h.at + 3000);", "var seg = text.slice(h.at, text.indexOf('\\n', h.at));"],
  ['run_all.js also read as a runner', "f.file === 'test/run_all.js' ? baselineFlags(f.file, f.base, f.head) : fileFlags", "f.file === 'test/run_all.js' ? baselineFlags(f.file, f.base, f.head).concat(fileFlags(f.file, f.base, f.head)) : fileFlags"],
  ['uninjected disabled', "flags.push({ file: file, line: fresh[0].n, kind: 'uninjected'", "void ({ file: file, line: fresh[0].n, kind: 'uninjected'"],
  ['uninjected looks only at the diff, not the file', 'if (fresh.length && !INJECT.test(headText || \'\')', 'if (fresh.length'],
  ['only/skip disabled', "hit = 'only/skip'", "hit = null"],
  ['commented-out check disabled', "hit = 'check commented out'", "hit = null"],
  ['literal-true disabled', "hit = 'literal true condition'", "hit = null"],
  ['process.exit(0) disabled', "hit = 'process.exit changed to 0'", "hit = null"],
  ['early return disabled', "hit = 'early return/continue before a check (heuristic)'", "hit = null"],
  ['repeated-hit dedupe removed', 'if (!seen[key]) { seen[key] = 1; out.push(x); }', 'out.push(x);'],
  ['file filter widened', "/^test\\/.*\\.js$|^tools\\/perturb_sweep\\.js$/", '/./'],
  ['A..B read as A...B', "m[2] === '...' ?", 'true ?'],
  ['A..B not parsed', '(m = /^(.*?)(\\.{2,3})(.*)$/.exec(a))', '(m = null)']
];

var live = suite(require(TOOL), true), pass = 0, fail = 0;
live.forEach(function (c) {
  if (c[1]) { pass++; console.log(GREEN + '  ✓' + RST + ' ' + c[0]); }
  else { fail++; console.log(RED + '  ✗' + RST + ' ' + c[0] + DIM + '  ' + c[2] + RST); }
});

MUTANTS.forEach(function (m) {
  var n = SRC.split(m[1]).length - 1, name = 'MUTANT ' + m[0] + ': a fixture goes red';
  if (n !== 1) { fail++; console.log(RED + '  ✗' + RST + ' ' + name + DIM + '  stale: find text occurs ' + n + ' times' + RST); return; }
  var red = [];
  try { red = suite(load(SRC.replace(m[1], function () { return m[2]; })), true).filter(function (c) { return !c[1]; }); }
  catch (e) { red = [['threw ' + e.message]]; }
  if (red.length) { pass++; console.log(GREEN + '  ✓' + RST + ' ' + name + DIM + '  (' + red[0][0].slice(0, 70) + ')' + RST); }
  else { fail++; console.log(RED + '  ✗' + RST + ' ' + name + DIM + '  SURVIVED' + RST); }
});

console.log('\nPRECRITIC GATE: ' + (fail ? 'FAIL' : 'OK') + '  ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
