/*
 * tools/precritic.js — what a critic most often fails a lane for, caught in minutes before the critic runs.
 * Ported 2026-12-18 from the Atomic Sandbox's lab/tools/precritic.js (there: about 25 of 41 blocking or major
 * critic findings in 120 records were about the tests themselves). Owner, 2026-12-18: "Let's impliment the improvements".
 *
 *   node tools/precritic.js [base] [head]
 *     base default: `git merge-base develop HEAD`; head default: HEAD. The lane is base...head, test/ and
 *     tools/perturb_sweep.js only.
 *
 * Flags, one line each, `file:line kind — text`, then `PRECRITIC: N flags`; exit 1 if any:
 *   removed-check   a removed ck(/ckT(/check(/ok(/assert( line with no added line asserting the same thing
 *   changed-check   a paired check whose numbers or comparison operators changed (=== -> <=, 2.5 -> 3.5)
 *   changed-bound   a changed number on a tolerance-like constant (name has TOL BAND BOUND MAX MIN LIMIT EPS
 *                   RATIO FLOOR CAP as a word, any case or camelCase)
 *   baseline-down   a BASELINES entry in test/run_all.js whose score went down / failures up / code changed
 *   uninjected      HEURISTIC: a new check in a changed runner while the diff adds no injection/mutation line
 *   skip            .only / .skip / xit / a commented-out check / a check whose condition is a literal true
 * A flag is a question for the builder, not a verdict: a moved bound needs the owner's word, quoted in the
 * report; a re-formed check needs its reason there. "Paired" is by label, else by token overlap >= 0.4.
 * Gate: test/run_precritic.js.
 */
'use strict';
var cp = require('child_process');

var KINDS = ['removed-check', 'changed-check', 'changed-bound', 'baseline-down', 'uninjected', 'skip'];

// A check call. The `(^|[^\w.])` prefix keeps res.ok( and myck( out; `assert.x(` is spelled out.
var CHECK = /(^|[^\w.])(ck|ckT|ckl|check|ok|assert(\.\w+)?|t\.assert)\s*\(/;
var CHECK_DEF = /\bfunction\s+(ck|ckT|ckl|check|ok|assert)\b|\b(var|let|const)\s+(ck|ckT|ckl|check|ok|assert)\s*=/;
var BOUND_WORDS = { tol: 1, band: 1, bound: 1, max: 1, min: 1, limit: 1, eps: 1, ratio: 1, floor: 1, cap: 1 };
var INJECT = /--inject=|\bINJECT\b|INJECT=|MUTATIONS|\bmut\(|INJECTION|MUTATION/;
var BASELINE = /'([\w.\-]+\.js)'\s*:\s*\{\s*code:\s*(\d+)\s*(?:,\s*secs:\s*\d+\s*)?,\s*score:\s*'([^']*)'/;

function squash(s) { return s.replace(/\s+/g, ' ').trim(); }
function isCheck(s) { return CHECK.test(s) && !CHECK_DEF.test(s) && !/^\s*(\/\/|\*|\/\*)/.test(s); }
function stripStrings(s) { return s.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''"); }
function stripComment(s) { return s.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, ''); }
function code(s) { return stripComment(stripStrings(s)); }
function numbers(s) { return (code(s).match(/(?<![\w.])-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || []).join(','); }
function operators(s) { return (code(s).match(/===|!==|==|!=|<=|>=|<|>/g) || []).join(' '); }
function label(s) { var m = /\(\s*(['"`])((?:[^\\]|\\.)*?)\1/.exec(s); return m ? squash(m[2]) : null; }
function tokens(s) { return new Set((s.toLowerCase().match(/[a-z0-9_]+/g) || [])); }
function jaccard(a, b) {
  var A = tokens(a), B = tokens(b), n = 0;
  A.forEach(function (t) { if (B.has(t)) n++; });
  var u = A.size + B.size - n;
  return u ? n / u : 0;
}
function words(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split('_').filter(Boolean);
}
// Identifiers a line assigns a number to (`var CAP = 0.25, EPS = 0.01`, `{ maxBand: 3 }`) that read as bounds.
function boundNames(s) {
  var out = [], re = /\b([A-Za-z_]\w*)\s*[:=]\s*(?=[-+(]?\s*[\d.])/g, m, c = stripComment(s);
  while ((m = re.exec(c))) if (words(m[1]).some(function (w) { return BOUND_WORDS[w]; })) out.push(m[1]);
  return out;
}

/** Unified diff (--unified=0) to Map file -> { removed: [{n, text}], added: [{n, text}] }. */
function parseDiff(text) {
  var files = new Map(), file = null, oldN = 0, newN = 0, cur = null, hdr = null;
  text.split('\n').forEach(function (line) {
    var m;
    if (line.startsWith('diff --git ')) { cur = null; file = null; hdr = (/ b\/(.+)$/.exec(line) || [])[1] || null; }
    else if (line.startsWith('--- ')) { if (line !== '--- /dev/null') hdr = line.slice(4).replace(/^a\//, ''); }
    else if (line.startsWith('+++ ')) {
      var f = line.slice(4).replace(/^b\//, '');
      file = f === '/dev/null' ? hdr : f;
      if (file) { cur = { removed: [], added: [] }; files.set(file, cur); }
    } else if ((m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line))) { oldN = +m[1]; newN = +m[2]; }
    else if (cur && line.startsWith('-')) cur.removed.push({ n: oldN++, text: line.slice(1) });
    else if (cur && line.startsWith('+')) cur.added.push({ n: newN++, text: line.slice(1) });
  });
  return files;
}

function scoreParts(score) {
  var parts = [], m, re = /(\d+)\/(\d+)|(\d+)\s*([a-z]+)/gi;
  while ((m = re.exec(score))) {
    if (m[1] !== undefined) { parts.push({ w: 'pass', v: +m[1] }); parts.push({ w: 'of', v: +m[2] }); }
    else parts.push({ w: /fail/i.test(m[4]) ? 'fail' : 'pass:' + m[4].toLowerCase(), v: +m[3] });
  }
  return parts;
}

function baselineFlags(file, d, on) {
  var flags = [], removed = {}, added = {};
  d.removed.forEach(function (r) { var m = BASELINE.exec(r.text); if (m) removed[m[1]] = { n: r.n, code: +m[2], score: m[3] }; });
  d.added.forEach(function (a) { var m = BASELINE.exec(a.text); if (m) added[m[1]] = { n: a.n, code: +m[2], score: m[3] }; });
  if (!on['baseline-down']) return flags;
  Object.keys(removed).forEach(function (name) {
    var o = removed[name], a = added[name];
    if (!a) { flags.push({ file: file, line: o.n, kind: 'baseline-down', text: name + ' baseline removed (' + o.score + ')' }); return; }
    var why = [];
    if (a.code !== o.code) why.push('code ' + o.code + ' -> ' + a.code);
    var po = scoreParts(o.score), pa = scoreParts(a.score);
    if (po.length !== pa.length) why.push('score shape ' + o.score + ' -> ' + a.score);
    else po.forEach(function (p, i) {
      var q = pa[i];
      if (p.w === 'fail' ? q.v > p.v : q.v < p.v) why.push(p.w + ' ' + p.v + ' -> ' + q.v);
    });
    if (why.length) flags.push({ file: file, line: a.n, kind: 'baseline-down', text: name + ': ' + why.join('; ') + ' (' + o.score + ' -> ' + a.score + ')' });
  });
  return flags;
}

function fileFlags(file, d, on) {
  var flags = [], pairedAdded = new Set(), addedChecks = d.added.filter(function (a) { return isCheck(a.text); });
  var addedSq = {};
  d.added.forEach(function (a) { addedSq[squash(a.text)] = (addedSq[squash(a.text)] || 0) + 1; });

  d.removed.forEach(function (r) {
    var sq = squash(r.text);
    if (addedSq[sq]) { addedSq[sq]--; return; } // moved, not changed
    if (isCheck(r.text)) {
      var lab = label(r.text), twin = null, best = 0;
      addedChecks.forEach(function (a) {
        if (pairedAdded.has(a)) return;
        var score = lab && label(a.text) === lab ? 2 : jaccard(r.text, a.text);
        if (score > best && (score >= 2 || score >= 0.4)) { best = score; twin = a; }
      });
      if (!twin) { if (on['removed-check']) flags.push({ file: file, line: r.n, kind: 'removed-check', text: sq }); return; }
      pairedAdded.add(twin);
      var why = [];
      if (numbers(r.text) !== numbers(twin.text)) why.push('numbers [' + numbers(r.text) + '] -> [' + numbers(twin.text) + ']');
      if (operators(r.text) !== operators(twin.text)) why.push('operators [' + operators(r.text) + '] -> [' + operators(twin.text) + ']');
      if (why.length && on['changed-check']) flags.push({ file: file, line: twin.n, kind: 'changed-check', text: why.join('; ') + ' — ' + squash(twin.text).slice(0, 110) });
      return;
    }
    var names = boundNames(r.text);
    if (names.length && on['changed-bound']) {
      var tw = d.added.find(function (a) { return names.some(function (nm) { return new RegExp('\\b' + nm + '\\s*[:=]').test(a.text); }); });
      if (tw && numbers(tw.text) !== numbers(r.text)) {
        flags.push({ file: file, line: tw.n, kind: 'changed-bound', text: names.join(',') + ': [' + numbers(r.text) + '] -> [' + numbers(tw.text) + '] — ' + squash(tw.text).slice(0, 110) });
      }
    }
  });

  // New checks with no injection/mutation anywhere in the added lines: one heuristic flag per file.
  if (on.uninjected && !/precritic/.test(file)) {
    var fresh = addedChecks.filter(function (a) { return !pairedAdded.has(a) && !(a.text.replace(/^\s+/, '').startsWith('//')); });
    var seen = {};
    d.removed.forEach(function (r) { seen[squash(r.text)] = 1; });
    fresh = fresh.filter(function (a) { return !seen[squash(a.text)]; });
    var hasInj = d.added.some(function (a) { return INJECT.test(a.text); });
    if (fresh.length && !hasInj) flags.push({ file: file, line: fresh[0].n, kind: 'uninjected', text: fresh.length + ' new check(s), no injection/mutation line added (heuristic) — ' + squash(fresh[0].text).slice(0, 90) });
  }

  if (on.skip) d.added.forEach(function (a) {
    var s = a.text, c = code(s), hit = null;
    if (/\b(?:it|test|describe)\.only\s*\(|\.only\s*\(|\b(?:it|test|describe)\.skip\s*\(|\bx(?:it|describe)\s*\(/.test(c)) hit = 'only/skip';
    else if (/^\s*\/\/\s*(ck|ckT|ckl|check|ok|assert(\.\w+)?)\s*\(/.test(s)) hit = 'check commented out';
    else if (isCheck(s) && (/\b(?:ck|ckT|ckl)\s*\(\s*''\s*,[^,]+,\s*true\s*[,)]/.test(c) || /\b(?:check|ok|assert(?:\.ok)?)\s*\(\s*(?:''\s*,\s*)?true\s*[,)]/.test(c) || /(\|\||&&)\s*true\b/.test(c))) hit = 'literal true condition';
    if (hit) flags.push({ file: file, line: a.n, kind: 'skip', text: hit + ' — ' + squash(s).slice(0, 110) });
  });
  return flags;
}

/** All flags in a unified diff. opts.disable: kinds to switch off (the gate's injections). */
function analyze(diffText, opts) {
  var on = {};
  KINDS.forEach(function (k) { on[k] = !(opts && opts.disable && opts.disable.indexOf(k) >= 0); });
  var out = [];
  parseDiff(diffText).forEach(function (d, file) {
    if (!/^test\/.*\.js$|^tools\/perturb_sweep\.js$/.test(file)) return;
    if (file === 'test/run_all.js') out = out.concat(baselineFlags(file, d, on));
    out = out.concat(fileFlags(file, d, on));
  });
  return out;
}

function fmt(f) { return f.file + ':' + f.line + ' ' + f.kind + ' — ' + f.text; }

function git(args, cwd) {
  var r = cp.spawnSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, cwd: cwd });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr);
  return r.stdout;
}

function run(base, head, cwd) {
  head = head || 'HEAD';
  base = base || git(['merge-base', 'develop', head], cwd).trim();
  var diff = git(['diff', '--unified=0', '--no-renames', base + '...' + head, '--', 'test', 'tools/perturb_sweep.js'], cwd);
  return analyze(diff);
}

function main() {
  var args = process.argv.slice(2).filter(function (a) { return a.indexOf('--') !== 0; });
  var flags = run(args[0], args[1]);
  flags.forEach(function (f) { console.log(fmt(f)); });
  console.log('PRECRITIC: ' + flags.length + ' flags');
  process.exit(flags.length ? 1 : 0);
}

module.exports = { parseDiff: parseDiff, analyze: analyze, run: run, fmt: fmt, KINDS: KINDS };
if (require.main === module) main();
