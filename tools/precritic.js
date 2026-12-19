/*
 * tools/precritic.js — what a critic most often fails a lane for, caught in minutes before the critic runs.
 * Ported 2026-12-18 from the Atomic Sandbox's lab/tools/precritic.js (there: about 25 of 41 blocking or major
 * critic findings in 120 records were about the tests themselves). Owner, 2026-12-18: "Let's impliment the improvements".
 *
 *   node tools/precritic.js [base] [head] | [A..B | A...B]
 *     base default: `git merge-base develop HEAD`; head default: HEAD. A..B diffs A to B; A...B diffs merge-base to B. The lane is base...head, test/ and
 *     tools/perturb_sweep.js only.
 *
 * Flags, one line each, `file:line kind — text`, then `PRECRITIC: N flags`; exit 1 if any:
 *   removed-check   a removed ck(/ckT(/check(/ok(/assert( line with no added line asserting the same thing
 *   changed-check   a paired check whose numbers or comparison operators changed (=== -> <=, 2.5 -> 3.5)
 *   changed-bound   a changed number on a tolerance-like constant (name has TOL BAND BOUND MAX MIN LIMIT EPS
 *                   RATIO FLOOR CAP SLACK TOLERANCE TIMEOUT as a word, any case or camelCase)
 *   baseline-down   a BASELINES entry in test/run_all.js whose score went down / failures up / code changed
 *   uninjected      HEURISTIC: a new check in a runner whose head text carries no injection/mutation marker at all
 *   skip            .only / .skip / xit / a commented-out check / a literal-true condition / process.exit(0) /
 *                   an added early return|continue shortly before a check
 * A flag is a question for the builder, not a verdict: a moved bound needs the owner's word, quoted in the
 * report; a re-formed check needs its reason there. "Paired" is by label, else by token overlap >= 0.4.
 * Checks are whole statements (a multi-line ck( is joined to its balanced paren), compared base vs head by text.
 * Gate: test/run_precritic.js (fixtures, plus real mutants of this file's own source).
 */
'use strict';
var cp = require('child_process');

var KINDS = ['removed-check', 'changed-check', 'changed-bound', 'baseline-down', 'uninjected', 'skip'];

// A check call. The `(^|[^\w.])` prefix keeps res.ok( and myck( out; `assert.x(` is spelled out.
var CHECK = /(^|[^\w.])(ck|ckT|ckl|check|ok|expect|assert(\.\w+)?|t\.assert)\s*\(/;
var CHECK_DEF = /\bfunction\s+(ck|ckT|ckl|check|ok|assert)\b|\b(var|let|const)\s+(ck|ckT|ckl|check|ok|assert)\s*=/;
var HAND = /\b(fail|failed|failures|nfail)\+\+|^\s*if\s*\(\s*!\s*\(/;
var BOUND_WORDS = { tol: 1, tolerance: 1, band: 1, bound: 1, max: 1, min: 1, limit: 1, eps: 1, ratio: 1, floor: 1, cap: 1, slack: 1, timeout: 1 };
var INJECT = /--inject=|\bINJECT\b|INJECT=|MUTATIONS|\bmut\(|INJECTION|MUTATION/;
var JACCARD_MIN = 0.4;
var MAX_STMT_LINES = 40;
var NEAR = 15;

function squash(s) { return s.replace(/\s+/g, ' ').trim(); }
function isComment(s) { return /^\s*(\/\/|\*|\/\*)/.test(s); }
function isCheck(s) { return CHECK.test(s) && !CHECK_DEF.test(s) && !isComment(s); }
function isHand(s) { return HAND.test(s) && !isComment(s); }
function stripStrings(s) { return s.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''"); }
function stripComment(s) { return s.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, ''); }
function code(s) { return stripComment(stripStrings(s)); }
function numberList(c) { return c.match(/(?<![\w.])-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || []; }
function operatorList(c) { return c.match(/===|!==|==|!=|<=|>=|<|>/g) || []; }
function numbers(c) { return numberList(c).join(','); }
// True when every item of `a` survives in `b` (a pure addition keeps the old claim whole).
function keepsAll(a, b) {
  var n = {};
  b.forEach(function (x) { n[x] = (n[x] || 0) + 1; });
  return a.every(function (x) { return n[x] > 0 && n[x]--; });
}
function label(s) { var m = /\(\s*(['"`])((?:[^\\]|\\.)*?)\1/.exec(s); return m ? squash(m[2]) : null; }
function tokens(s) { return new Set((s.toLowerCase().match(/[a-z0-9_]+/g) || [])); }
function jaccard(a, b) {
  var A = tokens(a), B = tokens(b), n = 0;
  A.forEach(function (t) { if (B.has(t)) n++; });
  var u = A.size + B.size - n;
  return u ? n / u : 0;
}
function words(name) { return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split('_').filter(Boolean); }


// Clauses of a statement's code, split on && and ||; a clause is keyed by its numbers and operators.
function clauseKeys(cd) { return cd.split(/&&|\|\|/).map(function (c) { return numbers(c) + '|' + operatorList(c).join(' '); }); }
function count(cd, re) { return (cd.match(re) || []).length; }
// Why a check statement may now claim less: an old clause is gone or changed, or a looser connective was added.
function weakened(oldCd, newCd) {
  var why = [];
  if (!keepsAll(clauseKeys(oldCd), clauseKeys(newCd))) why.push('a clause changed or went: numbers [' + numbers(oldCd) + '] -> [' + numbers(newCd) + '], operators [' + operatorList(oldCd).join(' ') + '] -> [' + operatorList(newCd).join(' ') + ']');
  if (count(newCd, /\|\|/g) > count(oldCd, /\|\|/g)) why.push('|| added');
  if (count(newCd, /(?<!\?)\?(?![.?])/g) > count(oldCd, /(?<!\?)\?(?![.?])/g)) why.push('?: added');
  if (count(newCd, /!(?!=)/g) > count(oldCd, /!(?!=)/g)) why.push('! added');
  return why;
}

// Statements: from a start line, joined until the brackets balance (a multi-line ck( is one statement).
// text is the original; cd is the per-line code (strings and comments stripped) used for numbers and operators.
function statements(text, start, round) {
  var lines = text.split('\n'), out = [];
  for (var i = 0; i < lines.length; i++) {
    if (!start(lines[i])) continue;
    var depth = 0, j = i, cd = [];
    for (; j < lines.length && j - i < MAX_STMT_LINES; j++) {
      var c = code(lines[j]);
      cd.push(c);
      var open = round ? (c.match(/\(/g) || []).length : (c.match(/[(\[{]/g) || []).length;
      var close = round ? (c.match(/\)/g) || []).length : (c.match(/[)\]}]/g) || []).length;
      depth += open - close;
      if (depth <= 0) break;
    }
    var t = lines.slice(i, j + 1).join('\n');
    out.push({ n: i + 1, end: j + 1, text: t, cd: cd.join(' '), sq: squash(t) });
  }
  return out;
}
function checkStart(l) { return isCheck(l) || isHand(l); }

// Identifiers a statement assigns a number (or an array/object starting with one) to that read as bounds.
function boundNames(cd) {
  var out = [], re = /\b([A-Za-z_]\w*)\s*[:=]\s*(?=[-+(]?\s*[\d.]|\s*\[)/g, m;
  while ((m = re.exec(cd))) if (words(m[1]).some(function (w) { return BOUND_WORDS[w] || BOUND_WORDS[w.replace(/s$/, '')]; })) out.push(m[1]);
  return out;
}
// The value text of `name` in a statement's code: up to the first depth-0 comma, semicolon or closer.
function valueOf(cd, name) {
  var m = new RegExp('\\b' + name + '\\s*[:=]\\s*').exec(cd);
  if (!m) return null;
  var depth = 0, k = m.index + m[0].length, st = k;
  for (; k < cd.length; k++) {
    var ch = cd[k];
    if ('([{'.indexOf(ch) >= 0) depth++;
    else if (')]}'.indexOf(ch) >= 0) { if (depth === 0) break; depth--; }
    else if ((ch === ',' || ch === ';') && depth === 0) break;
  }
  return cd.slice(st, k);
}

// Statements of `a` whose text is not in `b` (a multiset difference: a moved statement is not changed).
function onlyIn(a, b) {
  var count = {};
  b.forEach(function (x) { count[x.sq] = (count[x.sq] || 0) + 1; });
  return a.filter(function (x) { if (count[x.sq]) { count[x.sq]--; return false; } return true; });
}

var SCORE_RE = /(\d+)\/(\d+)|(\d+)\s*([a-z]+)/gi;
function scoreParts(score) {
  var parts = [], m;
  SCORE_RE.lastIndex = 0;
  while ((m = SCORE_RE.exec(score))) {
    if (m[1] !== undefined) { parts.push({ w: 'pass', v: +m[1] }); parts.push({ w: 'of', v: +m[2] }); }
    else parts.push({ w: /fail/i.test(m[4]) ? 'fail' : 'pass:' + m[4].toLowerCase(), v: +m[3] });
  }
  return parts;
}
// BASELINES entries, one-line or multi-line: name -> { n, code, score }.
function baselines(text) {
  var re = /^[ \t]*'([\w.\-]+\.js)'\s*:\s*\{/gm, hits = [], m, out = {};
  while ((m = re.exec(text))) hits.push({ name: m[1], at: m.index, n: text.slice(0, m.index).split('\n').length });
  hits.forEach(function (h, i) {
    var seg = text.slice(h.at, i + 1 < hits.length ? hits[i + 1].at : h.at + 3000);
    var c = /\bcode:\s*(\d+)/.exec(seg), sc = /\bscore:\s*'([^']*)'/.exec(seg);
    if (c && sc) out[h.name] = { n: h.n, code: +c[1], score: sc[1] };
  });
  return out;
}
function baselineFlags(file, baseText, headText) {
  var flags = [], o = baselines(baseText || ''), a = baselines(headText || '');
  Object.keys(o).forEach(function (name) {
    var x = o[name], y = a[name];
    if (!y) { flags.push({ file: file, line: x.n, kind: 'baseline-down', text: name + ' baseline removed (' + x.score + ')' }); return; }
    var why = [];
    if (x.code === 0 && y.code !== 0) why.push('code 0 -> ' + y.code);
    var po = scoreParts(x.score), pa = scoreParts(y.score);
    if (po.length !== pa.length) why.push('score shape ' + x.score + ' -> ' + y.score);
    else po.forEach(function (p, i) {
      var q = pa[i];
      if (p.w === 'fail' ? q.v > p.v : q.v < p.v) why.push(p.w + ' ' + p.v + ' -> ' + q.v);
    });
    if (why.length) flags.push({ file: file, line: y.n, kind: 'baseline-down', text: name + ': ' + why.join('; ') + ' (' + x.score + ' -> ' + y.score + ')' });
  });
  return flags;
}

function lineDiff(baseText, headText) {
  var bl = (baseText || '').split('\n').map(function (t, i) { return { n: i + 1, text: t, sq: squash(t) }; });
  var hl = (headText || '').split('\n').map(function (t, i) { return { n: i + 1, text: t, sq: squash(t) }; });
  return { removed: onlyIn(bl, hl), added: onlyIn(hl, bl), headLines: hl };
}

function fileFlags(file, baseText, headText) {
  var flags = [];
  var bs = statements(baseText || '', checkStart, true), hs = statements(headText || '', checkStart, true);
  var removed = onlyIn(bs, hs), added = onlyIn(hs, bs);
  var used = new Set(), paired = new Set();

  removed.forEach(function (r) {
    var lab = label(r.text), twin = null, best = 0;
    added.forEach(function (a) {
      if (used.has(a)) return;
      var score = lab && label(a.text) === lab ? 2 : jaccard(r.text, a.text);
      if (score > best && (score >= 2 || score >= JACCARD_MIN)) { best = score; twin = a; }
    });
    if (!twin) { flags.push({ file: file, line: r.n, kind: 'removed-check', text: r.sq.slice(0, 140) }); return; }
    used.add(twin);
    var why = weakened(r.cd, twin.cd);
    if (why.length) flags.push({ file: file, line: twin.n, kind: 'changed-check', text: why.join('; ') + ' — ' + twin.sq.slice(0, 110) });
  });

  // Bound constants: the same name, a different number in its value.
  var bb = statements(baseText || '', function (l) { return !isComment(l) && boundNames(code(l)).length > 0; }, false);
  var hb = statements(headText || '', function (l) { return !isComment(l) && boundNames(code(l)).length > 0; }, false);
  onlyIn(bb, hb).forEach(function (r) {
    boundNames(r.cd).forEach(function (nm) {
      var ov = valueOf(r.cd, nm), tw = hb.find(function (h) { return valueOf(h.cd, nm) !== null; });
      var nv = tw ? valueOf(tw.cd, nm) : null;
      if (tw && numbers(ov) !== numbers(nv)) flags.push({ file: file, line: tw.n, kind: 'changed-bound', text: nm + ': [' + numbers(ov) + '] -> [' + numbers(nv) + '] — ' + tw.sq.slice(0, 110) });
    });
  });

  // New checks, and the file carries no injection or mutation marker anywhere.
  var fresh = added.filter(function (a) { return !used.has(a); });
  if (fresh.length && !INJECT.test(headText || '') && !/precritic/.test(file)) {
    flags.push({ file: file, line: fresh[0].n, kind: 'uninjected', text: fresh.length + ' new check(s) in a file with no injection/mutation marker (heuristic) — ' + fresh[0].sq.slice(0, 90) });
  }

  // Line-level patterns on added lines.
  var ld = lineDiff(baseText, headText);
  var removedExit = ld.removed.some(function (r) { return /process\.exit\(/.test(r.text) && !/process\.exit\(\s*0\s*\)/.test(r.text); });
  ld.added.forEach(function (a) {
    var s = a.text, c = code(s), hit = null;
    if (isComment(s) && /^\s*\/\/\s*(ck|ckT|ckl|check|ok|expect|assert(\.\w+)?)\s*\(/.test(s)) hit = 'check commented out';
    else if (/\.only\s*\(|\b(?:it|test|describe)\.skip\s*\(|\bx(?:it|describe)\s*\(/.test(c)) hit = 'only/skip';
    else if (/\bprocess\.exit\(\s*0\s*\)/.test(c) && removedExit) hit = 'process.exit changed to 0';
    else if (isCheck(s) && (/\b(?:ck|ckT|ckl)\s*\(\s*''\s*,[^,]+,\s*true\s*[,)]/.test(c) || /\b(?:check|ok|assert(?:\.ok)?|expect)\s*\(\s*(?:''\s*,\s*)?true\s*[,)]/.test(c) || /(\|\||&&)\s*true\b/.test(c))) hit = 'literal true condition';
    else if (/^\s*(?:if\s*\(.*\)\s*\{?\s*)?(?:return|continue)\s*;?\s*\}?\s*$/.test(c)) {
      for (var k = a.n; k < Math.min(ld.headLines.length, a.n + NEAR); k++) {
        if (checkStart(ld.headLines[k].text)) { hit = 'early return/continue before a check (heuristic)'; break; }
      }
    }
    if (hit) flags.push({ file: file, line: a.n, kind: 'skip', text: hit + ' — ' + squash(s).slice(0, 110) });
  });
  return flags;
}

/** files: [{ file, base, head }] (text or null). All flags, repeated hits dropped. */
function analyzeFiles(files) {
  var out = [], seen = {};
  files.forEach(function (f) {
    if (!/^test\/.*\.js$|^tools\/perturb_sweep\.js$/.test(f.file)) return;
    var fl = f.file === 'test/run_all.js' ? baselineFlags(f.file, f.base, f.head) : fileFlags(f.file, f.base, f.head);
    fl.forEach(function (x) {
      var key = x.file + ':' + x.line + ' ' + x.kind + ' ' + x.text;
      if (!seen[key]) { seen[key] = 1; out.push(x); }
    });
  });
  return out;
}

function fmt(f) { return f.file + ':' + f.line + ' ' + f.kind + ' — ' + f.text; }

function git(args, cwd, soft) {
  var r = cp.spawnSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, cwd: cwd });
  if (r.status !== 0) { if (soft) return null; throw new Error('git ' + args.join(' ') + ': ' + r.stderr); }
  return r.stdout;
}

/** Resolve the CLI's arguments to { base, head }: [base, head] | [A..B] | [A...B] | []. */
function resolve(args, cwd) {
  var a = args[0], head = args[1] || 'HEAD', m;
  if (a && (m = /^(.*?)(\.{2,3})(.*)$/.exec(a))) {
    head = m[3] || 'HEAD';
    return { base: m[2] === '...' ? git(['merge-base', m[1] || 'HEAD', head], cwd).trim() : m[1], head: head };
  }
  return { base: a || git(['merge-base', 'develop', head], cwd).trim(), head: head };
}

function run(args, cwd) {
  var r = resolve(args || [], cwd);
  var names = git(['diff', '--name-only', '--no-renames', r.base, r.head, '--', 'test', 'tools/perturb_sweep.js'], cwd).split('\n').filter(Boolean);
  return analyzeFiles(names.map(function (f) {
    return { file: f, base: git(['show', r.base + ':' + f], cwd, true), head: git(['show', r.head + ':' + f], cwd, true) };
  }));
}

function main() {
  var args = process.argv.slice(2).filter(function (a) { return a.indexOf('--') !== 0; });
  var flags = run(args);
  flags.forEach(function (f) { console.log(fmt(f)); });
  console.log('PRECRITIC: ' + flags.length + ' flags');
  process.exit(flags.length ? 1 : 0);
}

module.exports = { analyzeFiles: analyzeFiles, statements: statements, baselines: baselines, resolve: resolve, run: run, fmt: fmt, KINDS: KINDS };
if (require.main === module) main();
