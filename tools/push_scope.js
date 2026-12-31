/* tools/push_scope.js: which tests does a push need? The ONE place that decides, here and on GitHub.
 * (OWNER, 2026-12-30, RULINGS.md: "It shouldn't tests the sls-100 if we didn't touch it.", "if a push doesn't touch the Savannah it
 * shouldn't test it", and "Implement your ideas and plan as recommended." to the plan for fewer GitHub tests.)
 *
 *   node tools/push_scope.js <base> [head]            prints the mode, then why, then the tests
 *   node tools/push_scope.js <base> [head] --check    the same, and on "light" runs those tests
 *   node tools/push_scope.js --github                 the `scope` job of gates.yml
 *   node tools/push_scope.js --cancel-outdated        its `cancel-outdated` job
 *   node tools/push_scope.js --nightly                nightly.yml: starts the full suite on develop unless this very tree already passed it
 *
 * light   documents and NS Savannah files only: their checks run in the scope job, no machines are started. Reports as `light-gate`.
 * some    the runners that load a changed file (test/runner_loads.json, measured by tools/record_loads.js). Reports as `push-gate`.
 * full    everything. A changed file no runner is recorded for, a new file, the harness, the workflow, this file, ANY DOUBT.
 * proven  this exact tree already passed the full suite on GitHub: nothing runs. Reports as `aggregate-gate`, as full does.
 * red     a pull request whose head already failed the full suite: said again, not run again.
 *
 * AN EVERYDAY PUSH IS COMPARED WITH THE LAST GREEN COMMIT, not with the push before it: a cancelled or red push leaves its files to the
 * next one, so nothing is skipped by pushing twice. A light push proves nothing about the SLS-100 and is never that commit.
 * AND ONLY WHILE A GREEN FULL RUN BEHIND IT ON DEVELOP IS AT MOST FULL_H HOURS OLD. Older, none, or unknown: the push runs everything and checks
 * the record too (RD_LOADS), as the night run does. So it does not depend on nightly.yml, which GitHub starts only once it is on main.
 * A RELEASE (a version without -rc that main does not have yet) is always full and is never cancelled.
 * HER RUNNERS (run_nss_*) are found by name, never listed. They run when her files, or a file they read, changed. */
'use strict';
var cp = require('child_process'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var CHECKS = ['run_doc_budget.js', 'run_hardrules.js', 'run_session_labels.js'], BASE = 'test/run_all.js', LOADS = 'test/runner_loads.json', WF = 'gates.yml';
var SHARDS = 19, TARGET_S = 1200, FULL_H = 24;   /* machines of a full run (the reasons are in gates.yml), and the planned wall of one machine of a chosen run */
var DOC = /^(?:Blueprint\/(?:nss_manual\/)?[^\/]+\.(?:md|png)|CLAUDE\.md|\.claude\/(?:skills|agents)\/.+\.md)$/;
var SHIP = /^(?:engines\/nss\/nss_\w+\.js|test\/run_nss_\w+\.js|tools\/nss_\w+\.\w+|ui\/nss\/.+\.(?:html|css|js|md)|layers\/control\/nss_\w+\.js)$/;
var SHIP_RUN = /^run_nss_\w+\.js$/, SHIP_PACK = ['run_portable.js', 'run_site_build.js'];
/* what every runner stands on: a change here says nothing about which runner it breaks */
var HARNESS = ['tools/push_scope.js', 'tools/record_loads.js', 'tools/record_loads_hook.js', 'tools/heavy_lock.js', 'test/run_ci_shards.js',
  '.github/workflows/gates.yml', '.github/workflows/nightly.yml', 'test/mut_flags.js', 'test/load_pwr2.js', 'test/ops_harness.js', 'test/procedures_harness.js'];
var MULTI = /^run_(?:walkthrough_routes(?!_i)|pwr2_simplified|ckl_paused)\w*\.js$/;   /* they start children of their own and count double, as in run_all */

/* ---------------------------------------------------------------- pure decisions: test/run_ci_shards.js feeds them cases */
/* run_all.js cut into its BASELINES, comments out, and all the rest; null when the BASELINES are not plain data. */
function suiteParts(src) {
  var START = '\nvar BASELINES = {', at = String(src || '').indexOf(START), i = at + START.length - 1, d = 0, data = '', m;
  if (at < 0) return null;
  var from = i, token = /\s+|\/\*[^]*?\*\/|\/\/[^\n]*|'(?:[^'\\\n]|\\[^])*'|"(?:[^"\\\n]|\\[^])*"|[{}\[\]:,+]|-?\d[\d.]*(?![\w.])|[A-Za-z]\w*(?=\s*:)|(?:true|false|null)\b/y;
  do {
    token.lastIndex = i; m = token.exec(src); if (!m) return null;
    i = token.lastIndex; data += /^\/[*\/]/.test(m[0]) ? ' ' : m[0];
    if (m[0] === '{' || m[0] === '[') d++; else if (m[0] === '}' || m[0] === ']') d--;
  } while (d > 0);
  try { return { rest: src.slice(0, from) + src.slice(i), entries: new Function('return ' + data)() }; } catch (e) { return null; }
}
/* the runners whose baselines differ between two versions of run_all.js, or null when anything else in it does */
function baselinesIn(was, now) {
  var a = suiteParts(was), b = suiteParts(now); if (!a || !b || a.rest !== b.rest) return null;
  var names = Object.keys(Object.assign({}, a.entries, b.entries)).filter(function (r) { return JSON.stringify(a.entries[r]) !== JSON.stringify(b.entries[r]); });
  return names.every(function (r) { return /^(?:run|verify)_\w+\.js$/.test(r); }) ? names : null;
}
/* o: files [{ path, added }], suite [run_all.js at base, at head], records [base, head] as unpack() gives them, runners (every one in test/), shipReads (what her
 * tests name), marked (documents with the manual-record marker), browser(runner), secs { runner: CI seconds } */
function choose(o) {
  var her = o.runners.filter(function (r) { return SHIP_RUN.test(r); }), sls = o.runners.filter(function (r) { return !SHIP_RUN.test(r); });
  var pick = {}, all = null, ship = false, light = true, why = [];
  var add = function (r) { if (o.runners.indexOf(r) >= 0) pick[r] = 1; };
  var everything = function (w) { light = false; all = all || w; };
  if (!o.files || !o.files.length) return { mode: 'full', why: 'no changed file found', tests: [] };
  o.files.forEach(function (x) {
    var f = x.path, dir = f.replace(/\/?[^\/]*$/, '') || '.', ext = f.replace(/^.*\./, '.'), readers = {}, hers = SHIP.test(f), doc = DOC.test(f);
    o.records.forEach(function (rec) { Object.keys(rec).forEach(function (r) {
      var e = rec[r];
      if (e.files.indexOf(f) >= 0) readers[r] = 1;
      /* a new document or Savannah file: whoever lists its folder and reads such files there will read it too */
      else if ((hers || doc) && x.added && e.dirs.indexOf(dir) >= 0 && e.files.some(function (g) { return g.slice(0, dir.length + 1) === dir + '/' && g.slice(-ext.length) === ext; })) readers[r] = 1;
    }); });
    readers = Object.keys(readers);
    if (hers || o.shipReads.indexOf(f) >= 0 || readers.some(function (r) { return SHIP_RUN.test(r); })) ship = true;
    if (f === BASE) {
      var b = baselinesIn(o.suite[0], o.suite[1]);
      if (!b) { ship = true; return everything(BASE + ' changes more than baselines'); }
      b.forEach(function (r) { if (SHIP_RUN.test(r)) ship = true; else { add(r); if (CHECKS.indexOf(r) < 0) light = false; } });
      return;
    }
    if (HARNESS.indexOf(f) >= 0) { ship = true; return everything(f + ' is the harness, the workflow or this chooser'); }
    if (f === LOADS) {   /* both records count above; a runner whose entry changed runs */
      light = false; add('run_ci_shards.js');
      o.runners.forEach(function (r) { if (JSON.stringify(o.records[0][r]) !== JSON.stringify(o.records[1][r])) { if (SHIP_RUN.test(r)) ship = true; else add(r); } });
      return;
    }
    readers.forEach(add);
    if (hers) return;
    if (doc) { if (!readers.length && o.marked.indexOf(f) >= 0) everything(f + ' is read by the manual checks and no runner is recorded for it'); return; }
    light = false;
    if (x.added) everything(f + ' is new');
    else if (!readers.length) everything('no runner is recorded for ' + f);
  });
  CHECKS.forEach(add);
  if (ship) { her.forEach(add); SHIP_PACK.forEach(add); }
  if (all) sls.forEach(add);
  her.forEach(function (r) { if (!ship) delete pick[r]; });
  var tests = o.runners.filter(function (r) { return pick[r]; });
  why = o.files.length + ' file(s): ' + (all ? all : ship && light ? 'documents and NS Savannah files' : light ? 'documents' : tests.length + ' of ' + o.runners.length + ' runners load them');
  if (tests.length === o.runners.length) return { mode: 'full', why: why, tests: [] };
  if (all) why += '; the NS Savannah is not touched, her tests stay out';
  /* the scope job has no browser and one machine */
  if (light && !tests.some(o.browser)) return { mode: 'light', why: why, tests: tests };
  return { mode: 'some', why: why, tests: tests };
}
/* machines for a chosen set: planned at TARGET_S each, and one for each runner that starts children of its own */
function shardCount(tests, secs) {
  var sum = 0, multi = 0;
  tests.forEach(function (r) { var m = MULTI.test(r); if (m) multi++; sum += (secs[r] || 120) * (m ? 2 : 1); });
  return Math.max(1, Math.min(SHARDS, Math.max(Math.ceil(sum / 3 / TARGET_S), multi)));
}
/* May this run prove anything? It ended by itself, and checked out its own head_sha: a pull request tests a merge. */
function counts(run, repo) {
  return !!run && ['success', 'failure'].indexOf(run.conclusion) >= 0 && ['push', 'workflow_dispatch'].indexOf(run.event) >= 0 &&
    !(run.head_repository && run.head_repository.full_name !== repo);
}
/* What its jobs prove. GitHub calls a whole run failed when any job failed, `cancel-outdated` too, and that job tests nothing: so the jobs are
 * read, not the run's own conclusion, and every OTHER job must be green or skipped. */
function proves(run, jobs, repo) {
  if (!counts(run, repo)) return null;
  if (!jobs.every(function (j) { return j.name === 'cancel-outdated' || j.conclusion === 'success' || j.conclusion === 'skipped'; })) return null;
  var ok = function (n) { return jobs.some(function (j) { return j.name === n && j.conclusion === 'success'; }); };
  var sh = jobs.filter(function (j) { return /^gate-shard\b/.test(j.name); });
  if (ok('aggregate-gate') && sh.length >= 10 && sh.every(function (j) { return j.conclusion === 'success'; })) return 'full';
  return ok('push-gate') ? 'push' : null;
}
/* c: event, ref, release (true, false, or null for unknown), proof ('green' | 'running' | 'red' | 'none'), light (choose() on this push
 * alone), pick (choose() against the last green commit, null without one), fullAge (hours since the newest green full run behind this push on
 * develop started; null when unknown). `loads` in the answer: check the record too. Never on a release, which a stale record alone must not stop. */
function decide(c) {
  if (c.event === 'push' && c.ref === 'refs/heads/develop') {
    if (c.proof === 'green') return { mode: 'proven', why: 'this tree already passed the full suite' };
    if (c.release !== false) return { mode: 'full', why: c.release ? 'a release' : 'the version could not be read' };
    if (c.light && c.light.mode === 'light') return c.light;
    if (!c.pick) return { mode: 'full', why: 'no green run to compare with', loads: true };
    if (c.pick.mode === 'full') return Object.assign({}, c.pick, { loads: true });
    if (c.pick.mode === 'some' && !(typeof c.fullAge === 'number' && c.fullAge >= 0 && c.fullAge <= FULL_H))
      return { mode: 'full', why: (typeof c.fullAge === 'number' ? 'the last green full run of develop is ' + c.fullAge.toFixed(1) + ' h old' : 'no green full run of develop is known') + ', and a chosen run needs one of at most ' + FULL_H + ' h', loads: true };
    return c.pick;
  }
  if (c.event === 'push' || c.event === 'pull_request') {
    if (c.proof === 'green') return { mode: 'proven', why: 'this tree already passed the full suite' };
    if (c.event === 'pull_request' && c.proof === 'red') return { mode: 'red', why: 'the full suite already failed on this commit: mend it and push; or re-run that run, and when it is green choose "Re-run all jobs" here ("Re-run failed jobs" would only repeat this answer)' };
    if (c.event === 'pull_request' && c.proof === 'running') return { mode: 'wait', why: 'the full suite is running on this commit' };
    return { mode: 'full', why: 'no green full run of this tree' };
  }
  return { mode: 'full', why: 'started by hand or at night' };
}
/* runs a newer push makes pointless. o.older(sha): a strict ancestor of the new head; o.release(sha) as above. Unknown means keep. */
function outdated(runs, o) {
  return runs.filter(function (r) {
    return r.status !== 'completed' && r.id !== o.id && r.head_branch === 'develop' && (r.event === 'push' || r.event === 'pull_request') &&
      o.older(r.head_sha) === true && o.release(r.head_sha) === false;
  });
}

/* ---------------------------------------------------------------- git and files */
function git(a, root) { return cp.execFileSync('git', a, { cwd: root || ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); }
function show(rev, f, root) { try { return git(['show', rev + ':' + f], root); } catch (e) { return null; } }
function versionAt(rev, root) { var m = /RD_RELEASE\s*=\s*"([^"]+)"/.exec(show(rev, 'site/release.js', root) || ''); return m ? m[1] : null; }
/* null: cannot tell. main carrying the same version already means it has been released, and the push is an everyday one. */
function isRelease(rev, root) {
  var v = versionAt(rev, root); if (!v) return null;
  if (/-rc\d+$/.test(v)) return false;
  var m = versionAt('refs/remotes/origin/main', root); return m ? m !== v : null;
}
function recordAt(rev, root) { try { return require('./record_loads.js').unpack(show(rev, LOADS, root)); } catch (e) { return {}; } }
/* Repository files her tests name. Read from their text, so a runner without a record counts too, and errs wide: a PWR module counts as
 * soon as its name stands in one of them. */
function shipReads(root) {
  root = root || ROOT;
  var dir = path.join(root, 'test'), t = fs.readdirSync(dir).filter(function (f) { return SHIP_RUN.test(f); }).map(function (f) { return fs.readFileSync(path.join(dir, f), 'utf8'); }).join('\n'), out = [];
  ['engines/pwr2', 'engines', 'test', 'tools', 'layers', 'layers/control', 'ui', 'scenarios'].forEach(function (d) {
    var p = path.join(root, d); if (!t || !fs.existsSync(p)) return;
    fs.readdirSync(p).forEach(function (f) {
      var n = /^(\w+)\.js$/.exec(f); if (!n || /^(?:run|verify)_/.test(f)) return;
      var short = n[1].replace(/^pwr2_/, '');
      if (new RegExp('\\b' + n[1] + '\\b').test(t) || (short !== n[1] && new RegExp("['\"]" + short + "['\"]").test(t))) out.push(d + '/' + f);
    });
  });
  return out;
}
/* the manual checks read any document of Blueprint/ with this marker near its top (tools/manual_tables.js) */
function isMarked(rev, f, root) { return (show(rev, f, root) || '').split('\n').slice(0, 12).some(function (l) { return l.trim() === '<!-- manual-record -->'; }); }
function runnersIn(root) { return fs.readdirSync(path.join(root || ROOT, 'test')).filter(function (f) { return /^(run|verify)_.*\.js$/.test(f) && f !== 'run_all.js'; }).sort(); }
function ciSecs(root) { try { return JSON.parse(fs.readFileSync(path.join(root || ROOT, 'test', 'ci_times.json'), 'utf8')).secs || {}; } catch (e) { return {}; } }
/* head must be what is checked out: her runners and their text are read from the disk */
function scope(base, head, root) {
  root = root || ROOT; head = head || 'HEAD';
  if (!base || /^0+$/.test(base) || /^-/.test(base) || /^-/.test(head)) return { mode: 'full', why: 'no base to compare with', tests: [] };
  try {
    git(['merge-base', '--is-ancestor', base, head], root);
    /* --no-renames: a moved file shows as one deleted and one new */
    var raw = git(['diff', '--name-status', '--no-renames', '-z', base, head], root).split('\0'), files = [];
    for (var i = 0; i + 1 < raw.length; i += 2) files.push({ path: raw[i + 1], added: raw[i][0] === 'A' });
    var md = files.filter(function (x) { return /\.md$/.test(x.path) && (isMarked(base, x.path, root) || isMarked(head, x.path, root)); }).map(function (x) { return x.path; });
    return choose({ files: files, records: [recordAt(base, root), recordAt(head, root)], runners: runnersIn(root), shipReads: shipReads(root), marked: md, secs: ciSecs(root),
      suite: [show(base, BASE, root), show(head, BASE, root)],
      browser: function (r) { return r !== 'run_ci_shards.js' && /require\(['"]playwright/.test(fs.readFileSync(path.join(root, 'test', r), 'utf8')); } });
  } catch (e) { return { mode: 'full', why: 'could not compare ' + base + ' with ' + head, tests: [] }; }
}

/* ---------------------------------------------------------------- GitHub. Every failure to ask reads as "not proven". */
var REPO = process.env.GITHUB_REPOSITORY || 'TH462/Reactor-Dynamics';
function api(p, post) { return JSON.parse(cp.execFileSync('gh', ['api'].concat(post ? ['-X', 'POST'] : [], 'repos/' + REPO + '/actions/' + p), { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }) || '{}'); }
function runsOf(q) { return api('workflows/' + WF + '/runs?per_page=100&' + q).workflow_runs || []; }
function verdict(run) { return counts(run, REPO) ? proves(run, api('runs/' + run.id + '/jobs?per_page=100').jobs || [], REPO) : null; }
/* has the tree of `sha` passed the full suite? Commits with the same tree: itself, and what it merged. */
function proofOf(sha, o) {
  try {
    var tree = git(['rev-parse', sha + '^{tree}']).trim(), state = 'none';
    var same = git(['log', '-n', '300', '--format=%H %T', sha]).split('\n').filter(function (l) { return l.split(' ')[1] === tree; }).map(function (l) { return l.split(' ')[0]; });
    for (var i = 0; i < same.length && i < 6; i++) {
      var runs = runsOf('head_sha=' + same[i]);
      for (var k = 0; k < runs.length; k++) {
        var r = runs[k]; if (String(r.id) === String(process.env.GITHUB_RUN_ID)) continue;
        if (verdict(r) === 'full') { console.log('proof: run ' + r.id + ' of ' + same[i].slice(0, 9)); return 'green'; }
        /* only a release's own push is sure to be a full run before it has ended */
        if (o && o.release && r.event === 'push' && r.head_branch === 'develop') { if (r.status !== 'completed') state = 'running'; else if (r.conclusion === 'failure' && state === 'none') state = 'red'; }
      }
    }
    return state;
  } catch (e) { console.log('GitHub could not be asked: ' + String(e.message).split('\n')[0]); return 'none'; }
}
/* green: the newest commit behind sha that a chosen or a full run found green. fullAge: hours since the newest green FULL run behind sha started */
function history(sha) {
  var h = { green: null, fullAge: null };
  try {
    var runs = runsOf('branch=develop&status=completed').sort(function (x, y) { return y.id - x.id; }), asked = 0;   /* newest first */
    for (var i = 0; i < runs.length && asked < 50 && !(h.green && h.fullAge !== null); i++) {
      var r = runs[i]; if (r.head_sha === sha || !counts(r, REPO)) continue;
      try { git(['merge-base', '--is-ancestor', r.head_sha, sha]); } catch (e) { continue; }
      asked++; var v = verdict(r), age = (Date.now() - Date.parse(r.created_at)) / 3600000; if (!v) continue;
      h.green = h.green || r.head_sha; if (v === 'full' && isFinite(age)) h.fullAge = age;
    }
  } catch (e) { console.log('GitHub could not be asked: ' + String(e.message).split('\n')[0]); }
  return h;
}
function runTests(tests) { return cp.spawnSync(process.execPath, [path.join(ROOT, 'test', 'run_all.js'), '--tests=' + tests.join(',')], { cwd: ROOT, stdio: 'inherit' }).status === 0; }
function sleep(s) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000); }
function github() {
  var env = process.env, sha = git(['rev-parse', 'HEAD']).trim(), c = { event: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF }, d;
  var every = env.RD_POLL_S ? +env.RD_POLL_S : 60, t0 = Date.now(), wait = (env.RD_WAIT_S ? +env.RD_WAIT_S : 9000) * 1000, grace = Math.min(wait, 180000);
  if (c.event === 'pull_request') {
    var headSha = null, rel = null;   /* the checkout is the merge GitHub would make; its second parent is the head */
    try { headSha = git(['rev-parse', 'HEAD^2']).trim(); if (env.GITHUB_HEAD_REF === 'develop') rel = isRelease(headSha); } catch (e) { /* no merge commit: full */ }
    for (;;) {
      c.proof = headSha ? proofOf(sha, { release: rel === true }) : 'none'; d = decide(c);
      /* the pull request can be a few seconds ahead of the push it belongs to */
      var early = d.mode === 'full' && rel === true && Date.now() - t0 < grace;
      if ((d.mode !== 'wait' && !early) || Date.now() - t0 >= wait) break;
      console.log(early ? 'no run of the release push yet' : d.why); sleep(every);
    }
    if (d.mode === 'wait') d = { mode: 'full', why: 'waited too long for the run on this commit' };
  } else {
    if (c.event === 'push') c.proof = proofOf(sha);
    if (c.ref === 'refs/heads/develop' && c.event === 'push') {
      c.release = isRelease(sha); c.light = scope(env.BEFORE, sha);
      d = decide(c);
      if (d.why === 'no green run to compare with') { var h = history(sha); c.fullAge = h.fullAge; if (h.green) { c.pick = scope(h.green, sha); c.pick.why += ' (since the last green commit ' + h.green.slice(0, 9) + ')'; } }
    }
    d = decide(c);
  }
  var tests = d.mode === 'some' || d.mode === 'light' ? d.tests : [], n = d.mode === 'some' ? shardCount(tests, ciSecs()) : SHARDS, list = [];
  for (var i = 1; i <= n; i++) list.push(i);
  console.log(d.mode + '\n' + d.why + (tests.length ? '\n' + tests.join(' ') : ''));
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, '**' + d.mode + '**: ' + d.why + (d.mode === 'some' ? ', on ' + n + ' machine(s)' : '') + '\n');
  if (d.mode === 'light' && !runTests(tests)) return 1;
  fs.appendFileSync(env.GITHUB_OUTPUT, 'mode=' + d.mode + '\nshards=' + JSON.stringify(list) + '\nn=' + n + '\ntests=' + (d.mode === 'some' ? tests.join(',') : '') + '\nloads=' + (d.loads ? 'check' : '') + '\n');
  return 0;
}
/* Never a red job: the older run then simply goes on, which costs machines and hides nothing. */
function cancelOutdated() {
  var sha, runs;
  try { sha = git(['rev-parse', 'HEAD']).trim(); runs = runsOf('branch=develop'); }
  catch (e) { console.log('::warning::no older run was ended, GitHub could not be asked: ' + String(e.message).split('\n')[0]); return 0; }
  outdated(runs, { id: +process.env.GITHUB_RUN_ID, release: isRelease,
    older: function (s) { if (s === sha) return false; try { git(['merge-base', '--is-ancestor', s, sha]); return true; } catch (e) { return false; } }
  }).forEach(function (r) {
    try { api('runs/' + r.id + '/cancel', true); console.log('cancelled run ' + r.id + ' of ' + r.head_sha.slice(0, 9)); } catch (e) { console.log('could not cancel ' + r.id); }
  });
  return 0;
}
function nightly() {
  var p = proofOf('HEAD', { release: isRelease('HEAD') === true });
  if (p === 'green' || p === 'running') { console.log('no night run: this tree has a full run, ' + p); return 0; }
  return cp.spawnSync('gh', ['workflow', 'run', WF, '--repo', REPO, '--ref', 'develop', '-f', 'nightly=true'], { stdio: 'inherit' }).status === 0 ? 0 : 1;
}
module.exports = { choose: choose, decide: decide, proves: proves, outdated: outdated, shardCount: shardCount, baselinesIn: baselinesIn, isRelease: isRelease,
  shipReads: shipReads, scope: scope, runnersIn: runnersIn, ciSecs: ciSecs, CHECKS: CHECKS, SHARDS: SHARDS, SHIP: SHIP, SHIP_RUN: SHIP_RUN, DOC: DOC, HARNESS: HARNESS };

if (require.main === module) {
  var a = process.argv.slice(2);
  if (a[0] === '--github') process.exit(github());
  if (a[0] === '--cancel-outdated') process.exit(cancelOutdated());
  if (a[0] === '--nightly') process.exit(nightly());
  var p = a.filter(function (x) { return x !== '--check'; }), r = scope(p[0], p[1]);
  if (r.mode !== 'full' && isRelease(p[1] || 'HEAD') !== false) r = { mode: 'full', why: 'a release, or a version that cannot be read', tests: [] };
  console.log(r.mode + '\n' + r.why + (r.tests.length ? '\n' + r.tests.join(' ') : '') + (r.mode === 'some' ? '\nnode test/run_all.js --tests=' + r.tests.join(',') : ''));
  if (a.indexOf('--check') >= 0 && r.mode === 'light' && !runTests(r.tests)) process.exit(1);
}
