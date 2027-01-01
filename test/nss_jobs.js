/* nss_jobs.js: runs an NS Savannah suite as separate processes: each group once on the sound source, then each injected fault on the
 * groups it names. Fails when a check is red, a fault turns nothing red, or a check is never turned red by any fault.
 * o: file, name, title, groups, faults [what, source, text, new text, groups], chosen (mut_flags select), src, load, suite(N, say, groups) */
'use strict';
module.exports = function (o) {
  if (process.argv.indexOf('--route=__ci_shards_none__') >= 0) { console.log('0 runs, ' + (+process.env.RD_FORK_JOBS || 2) + ' at a time'); process.exit(1); }   /* asked by run_ci_shards.js */
/* ---------------------------------------------------------------- a child does one job and prints it as JSON */
var job = (process.argv.filter(function (a) { return a.indexOf('--job=') === 0; })[0] || '').slice(6);
if (job) {
  var m = job[0] === 'f' ? o.faults[+job.slice(1)] : null, lines = [], tell = console.log, out;
  console.log = function (x) { lines.push(x); };
  try { out = { rec: o.suite(m ? o.load(m[1], m[2], m[3]) : o.load(), !m, m ? m[4] : [job.slice(1)]) }; } catch (e) { out = { rec: [], threw: e.message }; }
  /* a starting point that will not stand is a fault found */
  if (m && /^nss_whole\.create: (scram|would not settle)/.test(out.threw || '')) { out.rec = [{ id: '(no start)', ok: false }]; }
  console.log = tell; out.lines = lines; process.stdout.write(JSON.stringify(out));
} else parent();


/* groups and faults run as separate processes, two at a time (NSS_JOBS to change) */
function parent() {
  var t0 = Date.now(), CHOSEN = o.chosen(o.faults), res = {}, live = 0, todo = o.groups.map(function (g) { return 'g' + g; }).concat(CHOSEN.map(function (m) { return 'f' + o.faults.indexOf(m); }));
  function pump() {
    while (live < (+process.env.NSS_JOBS || +process.env.RD_FORK_JOBS || 2) && todo.length) (function (id) {
      live++;
      require('child_process').execFile(process.execPath, [o.file, '--job=' + id], { maxBuffer: 1 << 24, timeout: 300000 }, function (err, so) {
        try { res[id] = JSON.parse(so); } catch (e) { res[id] = { rec: [], lines: [], threw: 'child gave no result' }; }
        live--; if (todo.length || live) pump(); else report();
      });
    })(todo.shift());
  }
  function report() {
    var rec = [], failed = 0, blind = 0, seen = {};
    console.log('\n' + o.title);
    o.groups.forEach(function (g) { var x = res['g' + g]; x.lines.forEach(function (l) { console.log(l); }); if (x.threw) { failed++; console.log('  FAIL  group ' + g + ' threw: ' + x.threw); } rec = rec.concat(x.rec); });
    failed += rec.filter(function (r) { return !r.ok; }).length;
    if (CHOSEN.length) console.log('\nFaults, and the checks each turns red');
    CHOSEN.forEach(function (m) {
      var n = o.src[m[1]].split(m[2]).length - 1, x = res['f' + o.faults.indexOf(m)], red = x.rec.filter(function (r) { return !r.ok; }).map(function (r) { return r.id; });
      red.forEach(function (id) { seen[id] = 1; });
      if (n !== 1 || !red.length) blind++;
      console.log('  ' + (n !== 1 ? 'ERROR, text found ' + n + ' times: ' : red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(46) + red.join(' ') + (x.threw ? ' threw: ' + x.threw : ''));
    });
    var never = CHOSEN.length === o.faults.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
    if (never.length) console.log('  NEVER RED: ' + never.join(' '));
    blind += never.length;
    console.log('\n' + o.name + ': ' + CHOSEN.length + ' faults, ' + blind + ' blind  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
    console.log(rec.length + ' checks, ' + failed + ' failed');
    process.exit(failed || blind ? 1 : 0);
  }
  pump();
}
};
