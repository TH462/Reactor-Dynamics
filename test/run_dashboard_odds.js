/*
 * run_dashboard_odds.js — how often does "What got worse" (worker/src/walkthroughs.js, odds.js) cry wolf? (2026-12-23)
 *
 * Made-up pages, seeded: 9 walkthroughs of 12 steps and 6 scenarios, whose versions differ in NOTHING, go through the page's
 * own compare(). Fewer than 1 page in 10 may show any warning, in total. Then pages with one real fall, which must show.
 *
 *   node test/run_dashboard_odds.js [--inject=<name>] [--list-injections] [--pages=300]
 */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..'), ARGS = process.argv.join(' ');
var INJECT = (/--inject=([\w-]+)/.exec(ARGS) || [])[1] || null, PAGES = Number((/--pages=(\d+)/.exec(ARGS) || [])[1]) || 300;
var INJECTIONS = {
  'bar-not-shared': ['odds.js', 'const bar = alpha / k;', 'const bar = alpha;'],
  'one-version-only': ['walkthroughs.js', 'const old = order.slice(1).filter((r) => by.has(r) && by.get(r).started)', 'const old = order.slice(1, 2)'],
  'two-sided-sloppy': ['odds.js', 'for (let k = Math.max(0, a + b - n); k <= b; k++)', 'for (let k = b; k <= b; k++)'],
  'ranks-reversed': ['odds.js', '.sort((x, y) => x[0] - y[0]);\n  const ranks2', '.sort((x, y) => y[0] - x[0]);\n  const ranks2'],
  'ties-ignored': ['odds.js', 'while (j < N && v[j][0] === v[i][0]) j++;', 'j++;'],
  'curve-for-few': ['odds.js', 'const EXACT_M = 12, EXACT_SLACK = 300;', 'const EXACT_M = 0, EXACT_SLACK = 300;'],
  'blind-called-fine': ['walkthroughs.js', '(blind.has(w) ? few : same)', 'same'],
  'small-fall-flagged': ['walkthroughs.js', 'export const MIN_DROP = 0.15;', 'export const MIN_DROP = 0;'],
  'steps-share-nothing': ['walkthroughs.js', 't = worst(slow, ALPHA_STEP)', "t = { hit: slow.filter((x) => x.p < 0.05) }"],
};
if (/--list-injections/.test(ARGS)) { console.log(Object.keys(INJECTIONS).join('\n')); process.exit(0); }
var nPass = 0, nFail = 0;
function ck(name, ok, note) { if (ok) nPass++; else nFail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : '')); }
function loadEsm(entry) {
  var built = {};
  function build(rel) {
    if (built[rel]) return built[rel];
    var src = fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8').replace(/\r\n/g, '\n'), inj = INJECT && INJECTIONS[INJECT];
    if (INJECT && !inj) throw new Error('unknown injection ' + INJECT);
    if (inj && inj[0] === rel) {
      if (src.indexOf(inj[1]) < 0) throw new Error('blind injection ' + INJECT);
      src = src.replace(inj[1], function () { return inj[2]; });
    }
    src = src.replace(/from\s+'\.\/([\w.]+\.js)'/g, function (_, dep) { return "from '" + build(dep) + "'"; });
    built[rel] = 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');
    return built[rel];
  }
  return import(build(entry));
}

var seed = 1;
function rnd() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function normal() { return Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); }

/* One version of one walkthrough: `n` visits, each as quick or slow as its person; `keep` is the chance of finishing. Whole
 * seconds, so there are ties; 1 time in 50 the tab was left open. o.slowStep takes o.times as long. */
function version(n, keep, steps, o) {
  var v = { started: n, finished: 0, steps: steps, at: new Map() }, each = Math.pow(keep, 1 / Math.max(1, steps));
  for (var i = 0; i < n; i++) {
    var person = normal() * 0.4, s = 0;
    if (!steps) { if (rnd() < keep) v.finished++; continue; }
    for (; s < steps && rnd() < each; s++) {
      var sec = (20 + 25 * (s % 5)) * Math.exp(person + normal() * 0.7) * (rnd() < 0.02 ? 60 : 1) * (o && o.slowStep === s ? o.times : 1);
      if (!v.at.has(s)) v.at.set(s, { n: 0, med: 0, times: [] });
      v.at.get(s).times.push(Math.round(sec));
    }
    if (s === steps) v.finished++;
  }
  v.at.forEach(function (x) { var a = x.times.slice().sort(function (p, q) { return p - q; }); x.n = a.length; x.med = a[Math.floor((a.length - 1) / 2)]; });
  return v;
}
var ORDER = ['2.0.4', '2.0.3', '2.0.2', '2.0.1'];
// `now` visits start each part in the newest version. bad: the part that really got worse.
function page(now, bad) {
  var runs = new Map();
  for (var k = 0; k < 15; k++) {
    var steps = k < 9 ? 12 : 0, by = new Map(), keep = 0.35 + 0.05 * (k % 9);
    ORDER.forEach(function (r, i) { by.set(r, version(i ? [0, 12, 40, 25][i] : now, keep, steps)); });
    if (bad && bad.k === k) by.set(ORDER[0], version(now, bad.keep == null ? keep : bad.keep, steps, bad));
    runs.set((k < 9 ? 'w' : 'scenario:s') + k, by);
  }
  return runs;
}

(async function () {
  var W = await loadEsm('walkthroughs.js'), O = await loadEsm('odds.js');
  console.log('\nThe tests themselves');
  ck('Fisher’s own example, the lady tasting tea: 17 in 70', Math.abs(O.fisherLower(3, 4, 1, 4) - 17 / 70) < 1e-9, O.fisherLower(3, 4, 1, 4).toFixed(4));
  ck('3 of 12 after 72 of 100, against the long way of counting', Math.abs(O.fisherLower(72, 100, 3, 12) - brute(72, 100, 3, 12)) < 1e-9, O.fisherLower(72, 100, 3, 12).toFixed(5));
  var off = 0, few = 0;
  for (var t = 0; t < 200; t++) {
    var span = t % 2 ? 6 : 1e6, was = [], now = [];
    for (var i = 0; i < 3 + t % 6; i++) was.push(Math.floor(rnd() * span));
    for (i = 0; i < 1 + t % 4; i++) now.push(Math.floor(rnd() * span));
    if (new Set(was.concat(now)).size < 2) continue;
    few++; if (Math.abs(O.rankUpper(was, now).p - every(was, now)) > 1e-9) off++;
  }
  ck('the rank test agrees with counting every arrangement, ties included', off === 0 && few > 150, off + ' of ' + few + ' off');

  console.log('\nNothing wrong: how many pages show a warning (' + PAGES + ' pages each)');
  [9, 14, 30, 80].forEach(function (n, j) {
    var hit = 0; seed = 100 + j;
    for (var k = 0; k < PAGES; k++) if (W.compare(page(n), ORDER).worse.length) hit++;
    ck(n + ' visits per part: fewer than 1 page in 10', hit < PAGES / 10, (100 * hit / PAGES).toFixed(1) + ' %');
  });

  console.log('\nSomething wrong: it shows');
  var real = new Map(), by = new Map([['2.0.4', version(10, 0, 9)], ['2.0.3', version(10, 0, 9)], ['2.0.2', version(50, 0, 9)], ['2.0.1', version(40, 0, 9)]]);
  var set = function (r, fin, n, lo, step) { var v = by.get(r); v.finished = fin; v.at = new Map([[3, { n: n, med: step, times: Array.from({ length: n }, function (_, i) { return lo + i * 5; }) }]]); };
  set('2.0.4', 2, 4, 700, 705); set('2.0.3', 8, 10, 100, 120); set('2.0.2', 37, 45, 30, 150); set('2.0.1', 30, 35, 60, 145);
  real.set('w', by);
  var c = W.compare(real, ORDER), f = (c.worse[0] || { found: [] }).found;
  ck('2 of 10 finish after 75 of 100, and step 4 goes from 2 to 12 minutes: both are flagged', f.map(function (x) { return x.kind + (x.step || ''); }).join() === 'finish,slow3', f.map(function (x) { return x.kind + ' p ' + x.p.toExponential(1); }).join(', '));
  ck('...against all three earlier versions together', c.worse.length && c.worse[0].was.started === 100 && c.worse[0].was.rels.length === 3);
  var seenF = 0, seenS = 0; seed = 7;
  for (var k = 0; k < 60; k++) {
    if (W.compare(page(30, { k: 8, keep: 0.25 }), ORDER).worse.some(function (w) { return w.id === 'w8' && w.found[0].kind === 'finish'; })) seenF++;
    if (W.compare(page(30, { k: 5, slowStep: 2, times: 5 }), ORDER).worse.some(function (w) { return w.id === 'w5' && w.found.some(function (x) { return x.step === 2; }); })) seenS++;
  }
  ck('30 visits, finishing falls from 75 % to 25 %: found on at least 9 pages in 10', seenF >= 54, seenF + ' of 60');
  ck('30 visits, one step takes 5 times as long: found on at least 9 pages in 10', seenS >= 54, seenS + ' of 60');
  var tiny = new Map([['w', new Map([['2.0.4', { started: 8, finished: 0, steps: 0, at: new Map() }], ['2.0.3', { started: 300, finished: 30, steps: 0, at: new Map() }]])]]);
  c = W.compare(tiny, ORDER);
  ck('8 visits after a part that 1 in 10 finished can show nothing: "too few to judge", not "fine"', c.few.join() === 'w' && !c.same.length);
  var big = new Map([['w', new Map([['2.0.4', { started: 4000, finished: 2800, steps: 0, at: new Map() }], ['2.0.3', { started: 4000, finished: 3000, steps: 0, at: new Map() }]])]]);
  ck('a sure but small fall, 75 % to 70 %, is not called worse', !W.compare(big, ORDER).worse.length);

  console.log('\n' + nPass + ' passed  ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
  process.exit(nFail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });

// The same chances counted the long way.
function brute(a, n, b, m) {
  var c = function (N, k) { var x = 1; for (var i = 1; i <= k; i++) x = x * (N - k + i) / i; return x; }, p = 0;
  for (var k = 0; k <= b; k++) if (a + b - k <= n) p += c(m, k) * c(n, a + b - k) / c(n + m, a + b);
  return p;
}
function every(was, now) {
  var all = was.concat(now), N = all.length, rank = all.map(function (x) { return all.filter(function (y) { return y < x; }).length + (all.filter(function (y) { return y === x; }).length + 1) / 2; });
  var seen = rank.slice(was.length).reduce(function (x, y) { return x + y; }, 0), hit = 0, tot = 0;
  for (var s = 0; s < 1 << N; s++) {
    var k = 0, q = 0;
    for (var i = 0; i < N; i++) if (s >> i & 1) { k++; q += rank[i]; }
    if (k === now.length) { tot++; if (q >= seen - 1e-9) hit++; }
  }
  return hit / tot;
}
