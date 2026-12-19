/* refresh_ci_times.js — refresh test/ci_times.json from a CI run's log (2026-12-15).
 *
 *   node tools/refresh_ci_times.js <run-id>          # reads `gh run view <id> --log`
 *   node tools/refresh_ci_times.js --log <file>      # a log saved earlier
 *   ... [--dry]                                       # print, do not write
 *
 * WHY. run_all's --shard partition and its "pred" wall are only as good as the per-runner
 * seconds behind them. The hand-kept `secs` hints in BASELINES drifted until every shard of
 * CI run 49644829686 was estimated at 4523 s while the real walls ran 1154 s to a 45-min
 * timeout. The table this writes is the CI wall of each runner as CI printed it
 * (`PASS  run_x.js ... 1053.5s  [1/26]`) — a contention time on CI's 3-way pool, which is
 * the quantity a shard's wall is made of. run_all prefers it over `secs`; `secs` stays the
 * fallback for a runner the table has not seen yet.
 *
 * MERGE, NOT REPLACE. Runners the log does not show keep their previous value, so a run with
 * a cancelled shard refreshes what it can and loses nothing.
 *
 * A RUNNER THAT NEVER FINISHED (its shard timed out) is a censored measurement: it ran at least
 * the shard's gate-step wall in THAT placement. A FINISHED time already in the table wins over it
 * (the floor is printed and kept in source.unfinished, not used); with no finished time the floor
 * is recorded, so the planner gives it room until a green run replaces it. Why finished wins,
 * MEASURED 2026-12-15: run_checklist_pwr2 finished in 1519.5 s on run 49558371823 and was still
 * running at 2713 s on 49644829686, yet solo on one machine the two trees took 437.1 s and 460.5 s
 * (+5 %) — the runner had not grown 1.8x, its placement had. Unfinished runners are attributed
 * only when exactly one shard is unfinished, named from the discovered set minus every runner the
 * log shows finished — run this on the tree that ran, or on one with the same runners.
 *
 * Several logs: `--log a --log b` (or run ids) are applied OLDEST FIRST, each merging over the last.
 *
 * DROP (2026-12-18, part E split of run_checklist_pwr2): `--drop run_x.js[=reason]` removes a runner whose CI
 * time no longer describes it — a runner split in two keeps the parent's whole wall (1947 s) until CI runs the
 * halves, and the planner would place a 1000 s runner as a 1947 s one. Dropped runners fall back to their
 * BASELINES `secs` hint; each drop is recorded in source.dropped. Usable alone (no log) or with logs: a log
 * applied in the same call that shows the runner again wins (it is a fresh measurement), so the drop is a no-op.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var ROOT = path.join(__dirname, '..');
var OUT = path.join(ROOT, 'test', 'ci_times.json');

var argv = process.argv.slice(2);
var dry = argv.indexOf('--dry') >= 0;
var sources = [], drops = [];
for (var ai = 0; ai < argv.length; ai++) {
  if (argv[ai] === '--log' && argv[ai + 1]) sources.push({ log: argv[++ai] });
  else if (argv[ai] === '--drop' && argv[ai + 1]) { var dm = /^([^=]+)(?:=(.*))?$/.exec(argv[++ai]); drops.push({ runner: dm[1], reason: dm[2] || '' }); }
  else if (/^\d+$/.test(argv[ai])) sources.push({ run: argv[ai] });
}
if (!sources.length && !drops.length) { console.log('usage: node tools/refresh_ci_times.js <run-id>|--log <file> [...more, oldest first] [--drop run_x.js[=reason]] [--dry]'); process.exit(2); }

var table = {}, prevSource = null;
try { var old = JSON.parse(fs.readFileSync(OUT, 'utf8')); table = old.secs || {}; prevSource = old.source || null; } catch (e) { /* first run */ }
var discovered = fs.readdirSync(path.join(ROOT, 'test'))
  .filter(function (f) { return /^(run|verify)_.*\.js$/.test(f) && f !== 'run_all.js'; }).sort();
var finished = {};   // runner -> true once a finished time is in the table (this refresh or before it)
Object.keys(table).forEach(function (f) { finished[f] = !(prevSource && (prevSource.unfinished || []).some(function (u) { return (u.runner || u) === f && !u.ignored; })); });
var unfinishedOut = [], runs = [], lastN = null, seenInLogs = {};
var droppedOut = (prevSource && prevSource.dropped || []).slice();

sources.forEach(function (src) {
  var text = src.log ? fs.readFileSync(src.log, 'utf8')
    : cp.execFileSync('gh', ['run', 'view', src.run, '--log'], { cwd: ROOT, maxBuffer: 512 * 1024 * 1024, encoding: 'utf8' });
  var label = src.run || path.basename(src.log);
  var r = parseLog(text);
  var keys = Object.keys(r.shards).sort(function (a, b) { return a - b; });
  if (!keys.length) { console.log(label + ': no "Aggregate gate (shard i of N)" lines'); process.exit(1); }
  runs.push(label); lastN = r.shards[keys[0]].n;
  keys.forEach(function (k) {
    var s = r.shards[k];
    console.log(label + ' shard ' + k + '/' + s.n + ': ' + s.done.length + ' of ' + s.count + ' finished, gate step ' +
      ((s.t1 - s.t0) / 1000).toFixed(0) + ' s');
  });
  Object.keys(r.times).forEach(function (f) { table[f] = r.times[f]; finished[f] = true; seenInLogs[f] = true; });
  var unf = keys.filter(function (k) { return r.shards[k].count != null && r.shards[k].done.length < r.shards[k].count; });
  var unseen = discovered.filter(function (f) { return !(f in r.times); });
  if (unf.length === 1) {
    var us = r.shards[unf[0]], wall = Math.round((us.t1 - us.t0) / 1000);
    if (unseen.length === us.count - us.done.length) {
      unseen.forEach(function (f) {
        var keep = finished[f];
        unfinishedOut.push({ runner: f, run: label, floor: wall, ignored: !!keep });
        if (keep) console.log('  unfinished: ' + f + ' still running at ' + wall + ' s — kept its finished time ' + table[f] + ' s');
        else { table[f] = Math.max(table[f] || 0, wall); console.log('  unfinished: ' + f + ' recorded at its ' + wall + ' s floor (no finished time)'); }
      });
    } else console.log('  shard ' + unf[0] + ': ' + (us.count - us.done.length) + ' unfinished but ' + unseen.length + ' unseen — not attributing');
  } else if (unf.length > 1) console.log('  shards ' + unf.join(', ') + ' unfinished; unseen runners keep their previous value');
});

drops.forEach(function (d) {
  if (seenInLogs[d.runner]) { console.log('  drop ' + d.runner + ': a log in this call measured it (' + table[d.runner] + ' s) — kept'); return; }
  if (!(d.runner in table)) { console.log('  drop ' + d.runner + ': not in the table — nothing to drop'); return; }
  console.log('  drop ' + d.runner + ': ' + table[d.runner] + ' s removed; falls back to BASELINES secs');
  droppedOut.push({ runner: d.runner, was: table[d.runner], refreshed: new Date().toISOString().slice(0, 10), reason: d.reason });
  delete table[d.runner];
});
// A drop is history only while the runner is still absent: once a log measures it again, forget the drop.
droppedOut = droppedOut.filter(function (d) { return !(d.runner in table); });

var sorted = {};
Object.keys(table).filter(function (f) { return discovered.indexOf(f) >= 0; }).sort().forEach(function (f) { sorted[f] = table[f]; });

var out = {
  note: 'CI wall seconds per runner on the 3-way pool, written by tools/refresh_ci_times.js; ' +
        'run_all --shard partitions on these (BASELINES secs is the fallback). Refresh after a CI run, never hand-edit.',
  source: runs.length
    ? { runs: runs, refreshed: new Date().toISOString().slice(0, 10), shards: lastN, unfinished: unfinishedOut, dropped: droppedOut }
    : Object.assign({}, prevSource || {}, { dropped: droppedOut }),
  secs: sorted
};
console.log(Object.keys(sorted).length + ' runners in the table, ' +
  discovered.filter(function (f) { return !(f in sorted); }).length + ' discovered runners not in it (they use BASELINES secs)');
if (dry) process.exit(0);
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log('wrote ' + path.relative(ROOT, OUT));

function parseLog(text) {
  text = text.replace(/\x1b\[[0-9;]*m/g, '').replace(/\^\[\[[0-9;]*m/g, '');
  var shards = {}, times = {}, started = {};
  text.split('\n').forEach(function (line) {
    var cols = line.split('\t');
    if (cols.length < 3) return;
    var sh = /^Aggregate gate \(shard (\d+) of (\d+)\)/.exec(cols[1]);
    var ts = /^\uFEFF?(\d{4}-\d\d-\d\dT[\d:.]+Z)\s?(.*)$/.exec(cols.slice(2).join('\t'));
    if (!ts) return;
    var t = Date.parse(ts[1]), msg = ts[2];
    // 2026-12-16: `gh run view --log` began printing every step as "UNKNOWN STEP" (run
    // 49688200078). Fall back to the job name, "gate-shard (i)", and start the shard at its
    // run_all header ("shard i/N: k of M runners") so setup steps do not count as runner time.
    if (!sh && cols[1] === 'UNKNOWN STEP') {
      var job = /^gate-shard \((\d+)\)$/.exec(cols[0]);
      if (!job) return;
      var hdr = /shard (\d+)\/(\d+): \d+ of \d+ runners/.exec(msg);
      if (hdr) started[job[1]] = +hdr[2];
      if (!started[job[1]]) return;
      sh = [null, job[1], String(started[job[1]])];
    }
    if (!sh) return;
    var s = shards[sh[1]] = shards[sh[1]] || { n: +sh[2], count: null, done: [], t0: t, t1: t };
    s.t0 = Math.min(s.t0, t); s.t1 = Math.max(s.t1, t);
    var hd = /Aggregate gate — (\d+) runners/.exec(msg);
    if (hd) s.count = +hd[1];
    var m = /^\s+[A-Z]+\s+((?:run|verify)_[A-Za-z0-9_]+\.js).*?\s([\d.]+)s\s+\[\d+\/\d+\]\s*$/.exec(msg);
    if (m) { s.done.push(m[1]); times[m[1]] = +m[2]; }
  });
  return { shards: shards, times: times };
}
