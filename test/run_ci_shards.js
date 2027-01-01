/* run_ci_shards.js — static guard for the SHARDED CI workflow (#637, 2026-09-05).
 *
 *   node test/run_ci_shards.js
 *
 * WHY THIS EXISTS, AND IT IS ONE TRAP ABOVE ALL THE OTHERS.
 *
 *   `main`'s branch ruleset (id 20067220, `required_status_checks`, `integration_id` 15368
 *   = GitHub Actions) requires a status check whose context is EXACTLY `aggregate-gate`.
 *   A matrix job does not report under its own id: it reports as `aggregate-gate (1)`,
 *   `aggregate-gate (2)`, `aggregate-gate (3)`. So the moment the gate became a matrix, an
 *   `aggregate-gate` matrix job would leave the required context UNREPORTED FOR EVER, and
 *   every release pull request would sit blocked behind a check that never arrives — with
 *   three green checks sitting next to it saying the suite passed.
 *
 * Hence the shape this file pins: the shards run under some OTHER job id (`gate-shard`), and
 * a fan-in job whose id is exactly `aggregate-gate` needs them, runs `if: always()`, and fails
 * unless the shard job's aggregate result is 'success'. That is the only check name the
 * ruleset knows about.
 *
 * The second trap is quieter and costs a red build with nothing wrong in it:
 * `actions/upload-artifact` v4+ REJECTS a duplicate artifact name across matrix jobs, and it
 * does so AFTER the gate step has already run green. So every artifact name in the shard job
 * must carry `${{ matrix.shard }}`.
 *
 * WHY A GATE AND NOT A COMMENT. A workflow file can only be proven by pushing it — this repo
 * gates `main` and `develop` only, deliberately (see the branches note in gates.yml), which is
 * exactly how the `--fast` version shipped broken and ran red for 32 consecutive runs across a
 * release. Everything here is checkable without a push, so it is checked without a push.
 *
 * WHAT IT ASSERTS. Three static bands read out of `.github/workflows/gates.yml` with the small
 * hand parser below (there is no package.json in this repo and there must not be one, so there
 * is no YAML library to require), and one FUNCTIONAL band that drives `run_all --shard=i/N
 * --list` for real:
 *
 *   MATRIX   the shard job exists under a non-`aggregate-gate` id, `fail-fast: false`, and takes
 *            its list and its N from the scope job, which hands both over together. A full run's
 *            N is SHARDS in tools/push_scope.js (since 2026-12-30).
 *   LIGHT    the choice of tests (tools/push_scope.js): its decisions on cases, and the script
 *            itself on a real repository with a stand-in for GitHub.
 *   FANIN    the ruleset trap above, in full.
 *   ARTIFACT every upload-artifact name in the shard job carries the shard number.
 *   SHARDS   the partition is TOTAL and DISJOINT over discovery, no shard is empty, a
 *            malformed --shard exits 2, and — the sacred one — an unbaselined runner still
 *            reddens a SHARDED run. That last is proved by injection on every run: a probe
 *            file is written into test/, `--shard=1/N --list` must exit 1 and name it, and it
 *            is removed again in a `finally` and on `exit`. A source scan could not tell you
 *            the guard still fires; a runner falling between shards is precisely the failure
 *            this repo has already had twice with no sharding at all (verify_board_check at 1
 *            FAILURE through a lane merge, a green CI run and a release; audit_manual_controls
 *            at 32 mismatches), and both times because nothing enumerated them.
 *
 * SHAPE. Static layer plus four short child processes: the plant is never stepped. Same report
 * convention as run_site_meta.js / run_release.js — a check carries either the reason it
 * passed or nothing, and nothing is a violation.
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');
var ROOT = path.join(__dirname, '..');
/* A CALLER'S RD_FORK_JOBS IS NOT OURS (2026-12-23): run_all hands it on to every child it lists, so with it set EVERY runner looked
 * multi-process, and the reader check below then ran 100 of them in full, 58 minutes and still going. */
delete process.env.RD_FORK_JOBS;
var G = '\x1b[32m', R = '\x1b[31m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';

var WF_REL = '.github/workflows/gates.yml';
var RESERVED = 'aggregate-gate';   // the ruleset's required context; see the header

var findings = [], violations = [];
function check(rule, where, text, why) {
  var f = { rule: rule, where: where, text: text, why: why };
  findings.push(f);
  if (!why) violations.push(f);
  return f;
}

// ---------------------------------------------------------------- the parser
/* A small block parser for the subset of YAML this workflow uses: mappings, block
 * sequences, flow sequences of scalars (`[1, 2, 3]`), block scalars (`run: |`), comments,
 * quoted scalars. It is deliberately strict — it THROWS on anything it does not understand
 * rather than returning a half-parsed object, because a parser that silently skips a line it
 * cannot read would report a missing job as a missing job and be believed.
 *
 * Cross-checked once by hand against PyYAML 6.0.3 on the real file (2026-09-05): same job
 * ids, same matrix list, same step names. PyYAML is not a dependency of anything here — this
 * repo has no manifest and CI installs only playwright.
 */
function parseYaml(src) {
  var L = src.split(/\r?\n/);
  var i = 0;

  function ind(s) { return /^\s*$/.test(s) ? -1 : s.length - s.replace(/^ +/, '').length; }
  function blank(s) { return /^\s*$/.test(s) || /^\s*#/.test(s); }
  function skip() { while (i < L.length && blank(L[i])) i++; }

  // Trailing comments, honouring quotes: a `#` only starts one at the start of the line or
  // after whitespace, which is the YAML rule and also what keeps `#!/…`-shaped values intact.
  function decomment(s) {
    var out = '', q = null;
    for (var k = 0; k < s.length; k++) {
      var c = s[k];
      if (q) { out += c; if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; out += c; continue; }
      if (c === '#' && (k === 0 || /\s/.test(s[k - 1]))) break;
      out += c;
    }
    return out.replace(/\s+$/, '');
  }
  function scalar(v) {
    v = v.trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) return v.slice(1, -1);
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (v === '' || v === '~' || v === 'null') return null;
    if (/^-?\d+$/.test(v)) return parseInt(v, 10);
    return v;
  }

  function block(at) {
    var node = null;
    for (;;) {
      skip();
      if (i >= L.length) break;
      var cur = ind(L[i]);
      if (cur < at) break;
      if (cur > at) throw new Error('line ' + (i + 1) + ': unexpected indent ' + cur + ' (want ' + at + ')');
      var line = L[i];
      var body = decomment(line).slice(at);
      if (body === '') { i++; continue; }

      // ---- sequence item. Blank the dash in place and parse the item as a block starting
      // at the column its content already occupies — that keeps the item's SECOND and later
      // keys (`- uses:` then `with:`) at the indent the parser is about to expect.
      if (body === '-' || /^-\s/.test(body)) {
        if (node && !Array.isArray(node)) throw new Error('line ' + (i + 1) + ': sequence inside a mapping');
        node = node || [];
        if (body === '-') { i++; skip(); node.push(block(ind(L[i]))); continue; }
        L[i] = line.slice(0, at) + ' ' + line.slice(at + 1);
        node.push(block(ind(L[i])));
        continue;
      }

      // ---- mapping entry
      var m = /^([^:]+):(?:\s+(.*))?$/.exec(body);
      if (!m) throw new Error('line ' + (i + 1) + ': cannot parse "' + body + '"');
      if (node && Array.isArray(node)) throw new Error('line ' + (i + 1) + ': mapping inside a sequence');
      node = node || {};
      var key = m[1].trim(), val = (m[2] || '').trim();
      i++;

      if (/^[|>][-+]?$/.test(val)) {                       // block scalar
        var buf = [], base = -1;
        while (i < L.length && (/^\s*$/.test(L[i]) || ind(L[i]) > at)) {
          if (/^\s*$/.test(L[i])) { buf.push(''); i++; continue; }
          if (base < 0) base = ind(L[i]);
          buf.push(L[i].slice(base));
          i++;
        }
        node[key] = buf.join('\n');
      } else if (val === '') {                             // nested block, or an empty value
        var save = i;
        skip();
        if (i < L.length && ind(L[i]) > at) node[key] = block(ind(L[i]));
        else { i = save; node[key] = null; }
      } else if (val[0] === '[') {                         // flow sequence of scalars
        var inner = val.slice(1, val.lastIndexOf(']'));
        node[key] = inner.trim() === '' ? []
          : inner.split(',').map(function (x) { return scalar(x); });
      } else {
        node[key] = scalar(val);
      }
    }
    return node;
  }

  skip();
  return block(0) || {};
}

// ---------------------------------------------------------------- parse the workflow
var wfSrc = fs.readFileSync(path.join(ROOT, WF_REL), 'utf8');
var wf = null, parseErr = null;
try { wf = parseYaml(wfSrc); } catch (e) { parseErr = e.message; }
check('MATRIX', WF_REL, 'parses' + (parseErr ? ': ' + parseErr : ''), parseErr ? null : 'hand parser, see header');

var jobs = (wf && wf.jobs) || {};
var jobIds = Object.keys(jobs);
check('MATRIX', WF_REL, 'declares jobs: ' + (jobIds.join(', ') || '<none>'),
  jobIds.length >= 2 ? 'a shard job and a fan-in job at minimum' : null);

// ---- which job is the shard job? DERIVED from who declares a matrix, never a name I chose
// here: hard-coding `gate-shard` would make this gate agree with itself if the workflow were
// renamed, which is the whole failure mode it exists to catch.
var shardIds = jobIds.filter(function (id) {
  return jobs[id] && jobs[id].strategy && jobs[id].strategy.matrix &&
         jobs[id].strategy.matrix.shard;
});
check('MATRIX', WF_REL, 'exactly one job declares strategy.matrix.shard: ' +
  (shardIds.join(', ') || '<none>'),
  shardIds.length === 1 ? 'that job is the shard job' : null);

var shardId = shardIds[0] || null;
var shardJob = shardId ? jobs[shardId] : {};

check('FANIN', shardId || '<no shard job>', 'the shard job\'s id is NOT "' + RESERVED + '"',
  shardId && shardId !== RESERVED
    ? 'a matrix job reports as "' + RESERVED + ' (1)", which satisfies no required context'
    : null);

var ff = shardJob.strategy && shardJob.strategy['fail-fast'];
check('MATRIX', shardId, 'strategy.fail-fast = ' + JSON.stringify(ff),
  ff === false ? 'one red shard must not cancel the other two into an unreadable log' : null);

var dox = require('../tools/push_scope.js'), N = dox.SHARDS;
var list = shardJob.strategy && shardJob.strategy.matrix && shardJob.strategy.matrix.shard;
check('MATRIX', shardId, 'matrix.shard = ' + list + ', ' + N + ' on a full run',
  list === '${{ fromJSON(needs.scope.outputs.shards) }}' && N >= 10 && N <= 20 ? 'the scope job writes the list and n from one number' : null);

// ---- the gate step, and the SAME N in the only other place N is written
var steps = (shardJob.steps || []);
var allSteps = [];
jobIds.forEach(function (id) { (jobs[id].steps || []).forEach(function (s) { allSteps.push({ job: id, step: s }); }); });
var gateSteps = allSteps.filter(function (s) { return /run_all\.js/.test(s.step.run || ''); });
check('MATRIX', WF_REL, 'exactly one step in the whole workflow runs run_all.js' +
  (gateSteps.length ? ' (' + gateSteps.map(function (s) { return s.job; }).join(', ') + ')' : ''),
  gateSteps.length === 1 ? 'a second call would run part of the suite twice, or unsharded' : null);
check('MATRIX', WF_REL, 'that step is in the shard job',
  gateSteps.length === 1 && gateSteps[0].job === shardId ? 'where the matrix is' : null);

var gateRun = gateSteps.length === 1 ? String(gateSteps[0].step.run).trim() : '';
var want = 'node test/run_all.js --shard=${{ matrix.shard }}/${{ needs.scope.outputs.n }}';
check('MATRIX', shardId, 'gate step runs: ' + (gateRun || '<none>'),
  gateRun === want ? 'the N the list was made from' : null);
var gateEnv = gateSteps.length === 1 ? gateSteps[0].step.env || {} : {}, noNote = function (v) { return String(v).replace(/\s+#.*$/, ''); };
check('MATRIX', shardId, 'RD_TESTS = ' + noNote(gateEnv.RD_TESTS), noNote(gateEnv.RD_TESTS) === '${{ needs.scope.outputs.tests }}' ? 'the chosen tests; empty means all' : null);
check('MATRIX', shardId, 'RD_LOADS = ' + noNote(gateEnv.RD_LOADS), noNote(gateEnv.RD_LOADS) === "${{ (inputs.nightly || needs.scope.outputs.loads == 'check') && 'check' || '' }}" ? 'the night run and an everyday full run notice a stale record' : null);

// The step NAME writes N a third time, and tools/refresh_ci_times.js parses N from it ("Aggregate gate (shard i of N)"):
// it said 9 on an 11-way matrix after the 9 -> 11 change (2026-12-20) and the refresh recorded `shards: 9`.
var gateName = gateSteps.length === 1 ? String(gateSteps[0].step.name || '') : '';
var nameN = gateName === 'Aggregate gate (shard ${{ matrix.shard }} of ${{ needs.scope.outputs.n }})';
check('MATRIX', shardId, 'gate step name: ' + (gateName || '<none>'),
  nameN ? 'refresh_ci_times.js reads N from the finished name' : null);

// The step must fail on its OWN name before the job's budget does, or a slow step reports as
// "the job exceeded the maximum execution time" and reads as a slow test suite — which is
// exactly what sent #496's first diagnosis chasing runner contention for a day.
var stepTo = gateSteps.length === 1 ? gateSteps[0].step['timeout-minutes'] : null;
var jobTo = shardJob['timeout-minutes'];
check('MATRIX', shardId, 'step budget ' + stepTo + ' min < job budget ' + jobTo + ' min',
  typeof stepTo === 'number' && typeof jobTo === 'number' && stepTo < jobTo
    ? 'the step names itself before the job can time out around it' : null);

// ---------------------------------------------------------------- the fan-in (the trap)
var fan = jobs[RESERVED];
check('FANIN', RESERVED, 'a job with id exactly "' + RESERVED + '" exists',
  fan ? 'the one context main\'s ruleset (id 20067220) requires' : null);
fan = fan || {};

// A `name:` REPLACES the id as the reported check context, so a display name here would
// un-report the required check just as surely as the matrix would.
// ONE name is right (2026-12-30): `light-gate` when the shards were skipped for a light push, so that green never answers for the suite.
check('FANIN', RESERVED, 'reports as itself only for the whole suite, and on the pull request of a website change: light-gate, push-gate and site-gate otherwise (name = ' + JSON.stringify(fan.name || null) + ')',
  fan.name === "${{ needs.scope.outputs.mode == 'light' && 'light-gate' || needs.scope.outputs.mode == 'some' && 'push-gate' || needs.scope.outputs.mode == 'site' && github.event_name != 'pull_request' && 'site-gate' || 'aggregate-gate' }}" ? 'a release cannot merge on a run that tested nothing' : null);
// the expression itself, worked out for every mode: && and || mean the same in both languages
var gateName1 = function (mode, event) { return new Function('needs', 'github', 'return ' + String(fan.name).replace(/^\$\{\{|\}\}$/g, ''))({ scope: { outputs: { mode: mode } } }, { event_name: event }); };
var gateNames = ['full', 'proven', 'red', '', 'some', 'light', 'site'].map(function (m) { return (m || '-') + ' ' + gateName1(m, 'push') + ' ' + gateName1(m, 'pull_request'); }).join(', ');
check('FANIN', RESERVED, 'on a push and on a pull request: ' + gateNames, gateNames === 'full aggregate-gate aggregate-gate, proven aggregate-gate aggregate-gate, red aggregate-gate aggregate-gate, - aggregate-gate aggregate-gate, ' +
  'some push-gate push-gate, light light-gate light-gate, site site-gate aggregate-gate' ? 'a website push never carries the name of the whole suite' : null);
jobIds.filter(function (id) { return id !== RESERVED; }).forEach(function (id) {
  check('FANIN', id, 'does not claim the name "' + RESERVED + '"',
    jobs[id].name !== RESERVED ? 'only one job may report under that context' : null);
});

check('FANIN', RESERVED, 'has no strategy/matrix of its own',
  !fan.strategy ? 'a matrix here would report as "' + RESERVED + ' (1)" and satisfy nothing' : null);

var needs = fan.needs == null ? [] : [].concat(fan.needs);
check('FANIN', RESERVED, 'needs: ' + (needs.join(', ') || '<none>'),
  shardId && needs.indexOf(shardId) >= 0 ? 'it fans in from the shard job' : null);

check('FANIN', RESERVED, 'if: ' + JSON.stringify(fan['if'] || null),
  String(fan['if']).replace(/\s/g, '') === 'always()'
    ? 'a SKIPPED required check blocks a pull request exactly as a missing one does' : null);

var fanRun = ((fan.steps || []).map(function (s) { return s.run || ''; }).join('\n'));
check('FANIN', RESERVED, 'reads needs.' + shardId + '.result',
  shardId && fanRun.indexOf('needs.' + shardId + '.result') >= 0
    ? 'the aggregate result: "success" only when every matrix job succeeded' : null);
// Require the SUCCESS comparison specifically. Anything phrased as "not failure" passes on a
// cancelled or skipped shard, which is the whole class this job is here to close.
check('FANIN', RESERVED, 'fails unless that result is "success"',
  /!=\s*"?success/.test(fanRun) || /=\s*"?success/.test(fanRun)
    ? 'cancelled and skipped are reds here too, not just failure' : null);
check('FANIN', RESERVED, 'names what it saw with ::error::',
  /::error::/.test(fanRun) ? 'the check summary says which result, not just "failed"' : null);
check('FANIN', RESERVED, 'exits non-zero on that path',
  /exit\s+1/.test(fanRun) ? 'a red job, not a red log line' : null);

// ---------------------------------------------------------------- the choice of tests (2026-12-30)
var scopeJob = jobs.scope || {}, scopeStep = (scopeJob.steps || []).filter(function (s) { return s.id === 'scope'; })[0] || {}, senv = scopeStep.env || {};
var wfText = fs.readFileSync(path.join(ROOT, WF_REL), 'utf8'), wholeHistory = function (j) { return (j.steps || []).some(function (s) { return /checkout/.test(s.uses || '') && s['with'] && s['with']['fetch-depth'] === 0; }); };
check('LIGHT', 'scope', 'runs: ' + scopeStep.run, scopeStep.run === 'node tools/push_scope.js --github' ? 'one place decides' : null);
check('LIGHT', 'scope', 'BEFORE and GH_TOKEN', senv.BEFORE === '${{ github.event.before }}' && senv.GH_TOKEN === '${{ github.token }}' ? 'the push, and the right to read runs' : null);
check('LIGHT', 'scope', 'hands on mode, shards, n, tests and loads', ['mode', 'shards', 'n', 'tests', 'loads'].every(function (k) { return (scopeJob.outputs || {})[k] === '${{ steps.scope.outputs.' + k + ' }}'; }) ? 'the step decides, not a constant' : null);
check('LIGHT', 'scope', 'checks out the whole history', wholeHistory(scopeJob) ? 'without it every push reads as full' : null);
check('LIGHT', 'scope', 'timeout ' + scopeJob['timeout-minutes'], scopeJob['timeout-minutes'] === "${{ github.event_name == 'pull_request' && 180 || 45 }}" ? 'a pull request may wait 150 minutes for the push run' : null);
check('LIGHT', 'workflow', 'no job or step may fail and count as green', !/^\s*(?:- )?['"]?continue-on-error/m.test(wfText) ? 'no continue-on-error' : null);
check('LIGHT', 'workflow', 'no concurrency group', !wf.concurrency && jobIds.every(function (j) { return !jobs[j].concurrency; }) ? 'a group cannot tell a release from an everyday push' : null);
check('LIGHT', 'workflow', 'may only read', wf.permissions && wf.permissions.contents === 'read' && wf.permissions.actions === 'read' && jobIds.every(function (j) { return j === 'cancel-outdated' || !jobs[j].permissions; }) ? 'only cancel-outdated may do more' : null);
check('LIGHT', RESERVED, 'needs scope too', needs.indexOf('scope') >= 0 ? 'or it could not see the mode' : null);
check('LIGHT', shardId, 'needs scope, and runs if: ' + shardJob['if'],
  [].concat(shardJob.needs || []).indexOf('scope') >= 0 && shardJob['if'] === "needs.scope.outputs.mode == 'full' || needs.scope.outputs.mode == 'some' || needs.scope.outputs.mode == 'site'" ? 'the three modes that need machines' : null);
var can = jobs['cancel-outdated'] || {};
check('LIGHT', 'cancel-outdated', 'only on a push of develop that tests something', can['if'] === "github.event_name == 'push' && github.ref == 'refs/heads/develop' && needs.scope.outputs.mode != 'light'" && wholeHistory(can) &&
  (can.steps || []).some(function (s) { return s.run === 'node tools/push_scope.js --cancel-outdated'; }) && needs.indexOf('cancel-outdated') < 0 ? 'and the verdict does not hang on it' : null);
var nightSrc = fs.readFileSync(path.join(ROOT, '.github/workflows/nightly.yml'), 'utf8'), night = parseYaml(nightSrc), nj = (night.jobs || {}).start || {};
check('LIGHT', 'nightly', 'looks at develop and starts gates.yml there', (nj.steps || []).some(function (s) { return s['with'] && s['with'].ref === 'develop' && s['with']['fetch-depth'] === 0; }) &&
  (nj.steps || []).some(function (s) { return s.run === 'node tools/push_scope.js --nightly'; }) && !/run_all/.test(nightSrc) && /^\s+- cron: '/m.test(nightSrc) && !(night.jobs || {})[RESERVED] ? 'a schedule runs on main, so it tests nothing itself' : null);
check('LIGHT', 'workflow', 'takes the nightly input', /workflow_dispatch:\n\s+inputs:\n\s+nightly:/.test(wfText) ? 'or the night run could not start' : null);

// RUN the fan-in script on every pair of results, not only read it: exactly two skips are a pass.
var passes = [];
['success', 'failure', 'cancelled', 'skipped'].forEach(function (sr) { ['light', 'some', 'site', 'full', 'proven', 'red', 'wait', ''].forEach(function (md) { ['success', 'failure', 'cancelled', 'skipped'].forEach(function (gr) {
  var sh = fanRun.split('${{ needs.' + shardId + '.result }}').join(gr).split('${{ needs.scope.result }}').join(sr).split('${{ needs.scope.outputs.mode }}').join(md);
  if (gr !== 'success' && cp.spawnSync('bash', ['-e', '-c', sh]).status === 0) passes.push(sr + '/' + (md || '-') + '/' + gr);
}); }); });
check('LIGHT', RESERVED, 'without green shards it passes on: ' + (passes.join(', ') || '<nothing>'),
  passes.join() === 'success/light/skipped,success/proven/skipped' ? 'scope green, light or proven, shards skipped, and nothing else' : null);

// ---- choose(): a small plant of its own
var RN = ['run_board_b.js', 'run_core.js', 'run_doc_budget.js', 'run_hardrules.js', 'run_manual.js', 'run_nss_a.js', 'run_nss_new.js', 'run_portable.js', 'run_session_labels.js', 'run_site_build.js', 'verify_page.js'];
var ent = function (f, d) { return { files: f, dirs: d || [] }; }, RA = 'test/run_all.js', D1 = 'Blueprint/NSS_ENGINE_SPEC.md';
var REC = function () { return { 'run_board_b.js': ent(['engines/pwr2/pwr2_core.js', 'ui/shell.html', 'test/run_board_b.js']), 'run_core.js': ent(['engines/pwr2/pwr2_core.js', 'engines/pwr2/pwr2_water.js', 'test/run_core.js']),
  'run_hardrules.js': ent(['Blueprint/a.md', 'engines/nss/nss_core.js', 'engines/pwr2/pwr2_core.js'], ['Blueprint', 'engines/nss']), 'run_manual.js': ent(['Blueprint/CONTEXT.md', 'Manuals/ch5.md']),
  'run_nss_a.js': ent(['engines/nss/nss_core.js', 'engines/pwr2/pwr2_quiet.js', 'engines/pwr2/pwr2_water.js', 'test/run_nss_a.js']), 'verify_page.js': ent(['ui/shell.html', 'ui/shell.css', 'ui/nss/seen.css']) }; };
var ch = function (files, o) { o = o || {}; return dox.choose({ files: files.map(function (f) { return f[0] === '+' ? { path: f.slice(1), added: true } : { path: f, added: false }; }), records: [o.was || REC(), o.now || REC()],
  runners: o.runners || RN, shipReads: ['engines/pwr2/pwr2_water.js', 'engines/pwr2/pwr2_named.js'], marked: o.marked || [], suite: o.suite || ['', ''], browser: o.browser || function (r) { return /^verify_/.test(r); }, secs: {} }); };
var SH = function (r) { return r.mode + ' ' + r.tests.map(function (t) { return t.replace(/^run_|\.js$/g, ''); }).filter(function (t) { return ['doc_budget', 'hardrules', 'session_labels'].indexOf(t) < 0; }).join(' '); };
var ALLSLS = 'some board_b core manual portable site_build verify_page', HERS = 'nss_a nss_new portable site_build';
var row = function (n, o) { return "  '" + n + "':      { code: 0, score: '" + (o || 1) + "checks 0failed', secs: 30 }   /* why, {odd}\n   * more of it */,\n"; };
var suiteT = function (rows, tail) { return 'var a = 1;\nvar BASELINES = {\n' + rows + "  // 'run_core.js': a note\n};\nvar fast = " + (tail || 1) + ';\n'; };
var r0 = row('run_core.js') + row('run_hardrules.js') + row('run_nss_a.js') + row('run_nss_new.js'), chg = function (rows, tail) { return { suite: [suiteT(r0), suiteT(rows, tail)] }; }, base1 = function (n) { return chg(r0.replace(row(n), row(n, 2))); };
[['documents only', 'light ', ['Blueprint/a.md', '+Blueprint/a.png', 'CLAUDE.md', '.claude/skills/ship/SKILL.md']],
 ['a document a runner reads', 'light manual', ['Blueprint/CONTEXT.md']],
 ['a manual record nobody is recorded for', ALLSLS, ['Blueprint/rec.md'], { marked: ['Blueprint/rec.md'] }],
 ['one css file', 'some verify_page', ['ui/shell.css']], ['one engine file', 'some board_b core', ['engines/pwr2/pwr2_core.js']],
 ['an engine file and a document', 'some board_b core', ['engines/pwr2/pwr2_core.js', D1]],
 ['a runner', 'some core', ['test/run_core.js']], ['a new file', ALLSLS, ['+ui/new.css']], ['a new file in a recorded name', ALLSLS, ['+ui/shell.css']],
 ['a deleted file that runners load', 'some verify_page', ['ui/shell.css']], ['a file nobody is recorded for', ALLSLS, ['ui/lost.js']],
 ['a rename', ALLSLS, ['ui/shell.css', '+ui/shell2.css']], ['the harness', 'full ', ['test/mut_flags.js']], ['this chooser', 'full ', ['tools/push_scope.js']], ['the workflow', 'full ', [WF_REL, D1]],
 ['the suite itself', 'full ', [RA], chg(r0, 2)], ['a suite that cannot be read', 'full ', [RA]],
 ['a baseline', 'some core', [RA], base1('run_core.js')], ['the baseline of a light check', 'light ', [RA, D1], base1('run_hardrules.js')],
 ['a baseline and code', 'full ', [RA], chg(r0.replace(row('run_core.js'), row('run_core.js', 2)), 2)],
 ['a note in the baselines', 'light ', [RA], chg(r0.replace('more of it', 'less of it'))], ['a new baseline and one gone', 'some core', [RA], { suite: [suiteT(r0), suiteT(r0.replace(row('run_core.js'), row('run_zz.js')))] }],
 ['nothing', 'full ', []],
 // the NS Savannah
 ['her engine, runner and tool', 'light ' + HERS, ['engines/nss/nss_core.js', '+test/run_nss_new.js', 'tools/nss_checks.js']],
 ['her new page and control layer', 'light ' + HERS, ['+ui/nss/console.html', '+ui/nss/console.css', '+ui/nss/a/b.js', '+ui/nss/notes.md', '+layers/control/nss_control.js']],
 ['her baseline and the ruling count', 'light ' + HERS, [RA, 'engines/nss/nss_core.js'], chg(row('run_core.js') + row('run_hardrules.js', 2) + row('run_nss_a.js', 3) + row('run_nss_new.js', 4))],
 ['her baseline alone', 'light ' + HERS, [RA], base1('run_nss_new.js')],
 ['her file that an SLS-100 page loads', 'some ' + HERS + ' verify_page', ['ui/nss/seen.css']],
 ['the shell loading her files', 'some board_b verify_page', ['ui/shell.html']],
 ['a PWR module her tests read', 'some core ' + HERS, ['engines/pwr2/pwr2_water.js']], ['a PWR module her tests only name', 'full ', ['engines/pwr2/pwr2_named.js']],
 ['a file only her record names', 'some ' + HERS, ['engines/pwr2/pwr2_quiet.js']], ['a file only dressed as hers', ALLSLS, ['+engines/nss/x.js']], ['a runner only dressed as hers', ALLSLS, ['+test/verify_nss_board.js']],
 ['her runner that opens a browser', 'some ' + HERS, ['engines/nss/nss_core.js'], { browser: function (r) { return r === 'run_nss_a.js'; } }],
 ['everything without her tests on develop', 'full ', ['+ui/new.css'], { runners: RN.filter(function (r) { return !/nss/.test(r); }) }],
 // the record itself
 ['a record that names one more reader', 'some core', ['test/runner_loads.json'], { now: Object.assign(REC(), { 'run_core.js': ent(['a.js']) }) }],
 ['a record that forgets a reader', 'some board_b core', ['engines/pwr2/pwr2_core.js', 'test/runner_loads.json'], { now: Object.assign(REC(), { 'run_board_b.js': ent([]) }) }]
].forEach(function (c) { var g = SH(ch(c[2], c[3])); check('LIGHT', 'choose()', c[0] + ' -> ' + g, g === c[1] ? 'as ruled' : null); });
check('LIGHT', 'choose()', 'the three checks of every push', dox.CHECKS.every(function (r) { return ch(['ui/shell.css']).tests.indexOf(r) >= 0 && ch([D1]).tests.indexOf(r) >= 0; }) ? 'always' : null);
[["'run_a.js': { code: 0, score: '1/1', linux: { code: 1, score: '2' +\n '/2' } },", 'run_a.js'], ["'run_a.js': { code: 0 } // }, 'run_b.js': {\n,", 'run_a.js'], ["'run_a.js': { code: 0, note: 'it\\'s /* odd' },", 'run_a.js'],
 ["'run_a.js': { code: f() },", null], ["'run_a.js': { code: b },", null], ["'run_a.js': { code: `1` },", null], ["'DIRTY': { code: 0 },", null], ["/* opens", null], ["} ; x(); ({", null], ["'run_a.js': { code: 0 ", null], ['', '']].forEach(function (c) {
  var g = dox.baselinesIn(suiteT(''), suiteT(c[0])); g = g && g.join(); check('LIGHT', 'baselinesIn()', JSON.stringify(c[0]) + ' -> ' + JSON.stringify(g), g === c[1] ? 'read as written' : null); });
var RAT = fs.readFileSync(path.join(__dirname, 'run_all.js'), 'utf8'), at1 = RAT.indexOf("score: '", RAT.indexOf("\n  'run_hardrules.js':"));
check('LIGHT', 'baselinesIn()', 'the real run_all.js with one count changed', String(dox.baselinesIn(RAT, RAT.slice(0, at1 + 8) + '9' + RAT.slice(at1 + 8))) === 'run_hardrules.js' && dox.baselinesIn(RAT, RAT + ' ') === null ? 'its BASELINES are plain data' : null);

// ---- proves(): what counts as a green full run
var REPO_N = 'o/r', green = function (n) { return { name: n, conclusion: 'success' }; }, fullJobs = [green('scope'), green('aggregate-gate')]; for (var gi = 1; gi <= 19; gi++) fullJobs.push(green('gate-shard (' + gi + ')'));
var redC = { name: 'cancel-outdated', conclusion: 'failure' }, ago = function (h) { return new Date(Date.now() - h * 3600000).toISOString(); };
var runF = function (o) { return Object.assign({ id: 1, created_at: ago(1), event: 'push', status: 'completed', conclusion: 'success', head_repository: { full_name: REPO_N } }, o || {}); };
[['a green full push run', 'full', runF(), fullJobs], ['a green night run', 'full', runF({ event: 'workflow_dispatch' }), fullJobs], ['a pull request run', null, runF({ event: 'pull_request' }), fullJobs], ['a schedule, booked on main', null, runF({ event: 'schedule' }), fullJobs],
 ['a cancelled run', null, runF({ conclusion: 'cancelled' }), fullJobs], ['a run not ended', null, runF({ status: 'in_progress', conclusion: null }), fullJobs], ['a fork', null, runF({ head_repository: { full_name: 'x/r' } }), fullJobs],
 ['one shard red', null, runF(), fullJobs.concat([{ name: 'gate-shard (3)', conclusion: 'failure' }])], ['no shards at all', null, runF(), fullJobs.slice(0, 2)], ['a chosen run', 'push', runF(), [green('push-gate'), green('gate-shard (1)')]],
 ['a light run', null, runF(), [green('light-gate')]], ['a website push run', null, runF(), [green('scope'), green('site-gate'), green('gate-shard (1)')]],
 ['the pull request run of a website change', null, runF({ event: 'pull_request' }), [green('scope'), green('aggregate-gate'), green('gate-shard (1)')]], ['the same jobs on a push', null, runF(), [green('scope'), green('aggregate-gate'), green('gate-shard (1)')]],
 // GitHub calls the run failed when cancel-outdated failed; that says nothing about the tests (critic, 2026-12-31)
 ['a full run whose only red job is cancel-outdated', 'full', runF({ conclusion: 'failure' }), fullJobs.concat([redC])], ['a chosen run whose only red job is cancel-outdated', 'push', runF({ conclusion: 'failure' }), [green('push-gate'), green('gate-shard (1)'), redC]],
 ['a full run with another red job', null, runF({ conclusion: 'failure' }), fullJobs.concat([redC, { name: 'scope', conclusion: 'failure' }])], ['a chosen run with a red shard', null, runF({ conclusion: 'failure' }), [green('push-gate'), { name: 'gate-shard (1)', conclusion: 'failure' }]]].forEach(function (c) { var g = dox.proves(c[2], c[3], REPO_N); check('LIGHT', 'proves()', c[0] + ' proves ' + g, g === c[1] ? 'as meant' : null); });

// ---- decide(): a chosen run needs a green full run of develop at most 24 hours old; without one everything runs, and the record is checked
var dec = function (o) { var d = dox.decide(Object.assign({ event: 'push', ref: 'refs/heads/develop', release: false, proof: 'none', light: { mode: 'some' }, pick: { mode: 'some' }, fullAge: 1 }, o)); return d.mode + (d.loads ? ' loads' : ''); };
[['23.9 hours', 'some', { fullAge: 23.9 }], ['24 hours', 'some', { fullAge: 24 }], ['24.1 hours', 'full loads', { fullAge: 24.1 }], ['an unknown age', 'full loads', { fullAge: null }], ['no age at all', 'full loads', { fullAge: undefined }],
 ['an age that is no number', 'full loads', { fullAge: NaN }], ['an age in the future', 'full loads', { fullAge: -1 }], ['no green commit', 'full loads', { pick: null }], ['the harness changed', 'full loads', { pick: { mode: 'full' } }],
 ['a light push, 99 hours', 'light', { light: { mode: 'light' }, fullAge: 99 }], ['a release', 'full', { release: true, fullAge: 99 }], ['an unknown version', 'full', { release: null }], ['a tested tree, 99 hours', 'proven', { proof: 'green', fullAge: 99 }],
 ['main', 'full', { ref: 'refs/heads/main' }], ['a pull request', 'full', { event: 'pull_request', ref: '' }],
 ['a website change, 99 hours', 'site', { site: { mode: 'site' }, fullAge: 99 }], ['a website change in a release', 'full', { site: { mode: 'site' }, release: true }], ['a website change, an unknown version', 'full', { site: { mode: 'site' }, release: null }],
 ['a website change on main', 'site', { site: { mode: 'site' }, ref: 'refs/heads/main' }], ['its pull request', 'site', { site: { mode: 'site' }, event: 'pull_request', ref: '' }], ['its tree already tested', 'proven', { site: { mode: 'site' }, proof: 'green' }],
 ['no website change after all', 'some', { site: { mode: 'full' } }], ['by hand', 'full', { site: { mode: 'site' }, event: 'workflow_dispatch' }]
].forEach(function (c) { var g = dec(c[2]); check('LIGHT', 'decide()', c[0] + ' -> ' + g, g === c[1] ? 'loads: the record is checked, never on a release' : null); });
check('LIGHT', 'decide()', 'a red pull request says how to go on', /Re-run all jobs/.test(dox.decide({ event: 'pull_request', proof: 'red' }).why) ? 'the failed jobs alone would repeat the old answer' : null);

// ---- outdated(): the script asks for develop's runs only; the decision does not trust that
var ofRun = function (o) { return Object.assign({ id: 5, status: 'in_progress', head_branch: 'develop', event: 'push', head_sha: 's' }, o || {}); }, ends = function (r, rel) { return dox.outdated([r], { id: 9, older: function () { return true; }, release: function () { return rel; } }).length; };
check('LIGHT', 'outdated()', 'another branch, main, an unknown version', ends(ofRun(), false) === 1 && !ends(ofRun({ head_branch: 'claude/x' }), false) && !ends(ofRun({ head_branch: 'main' }), false) && !ends(ofRun(), null) ? 'all three go on' : null);

// ---- the script itself, on a real repository, with a stand-in for `gh`.
// Git's own variables out first: a rebase --exec or a hook sets GIT_DIR, and these commits then landed in the REAL repository (critic, 2026-12-30).
Object.keys(process.env).forEach(function (k) { if (/^GIT_/.test(k)) delete process.env[k]; });
var TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-scope-')), REPO = path.join(TMP, 'repo'), BIN = path.join(TMP, 'bin'); fs.mkdirSync(REPO); fs.mkdirSync(BIN);
function g() { var r = cp.spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'].concat([].slice.call(arguments)), { cwd: REPO, encoding: 'utf8' }); return r.stdout.trim(); }
function put(f, t) { fs.mkdirSync(path.dirname(path.join(REPO, f)), { recursive: true }); fs.writeFileSync(path.join(REPO, f), t); }
function commit() { g('add', '-A'); g('commit', '-qm', 'x'); return g('rev-parse', 'HEAD'); }
fs.writeFileSync(path.join(BIN, 'gh'), '#!' + process.execPath + '\n' + 'var fs = require("fs"), d = process.env.GH_DIR, a = process.argv.slice(2).join(" "); fs.appendFileSync(d + "/calls", a + "\\n");\n' +
  'if (process.env.GH_DOWN) process.exit(1); if (/^workflow run|\\/cancel$/.test(a)) process.exit(0);\n' +
  'var n = fs.readFileSync(d + "/calls", "utf8").split("\\n").length, runs = JSON.parse(fs.readFileSync(d + "/runs", "utf8")).map(function (r) { return r.later && n > 4 ? Object.assign(r, r.later) : r; }), m;\n' +
  'if ((m = /runs\\/(\\d+)\\/jobs/.exec(a))) console.log(JSON.stringify({ jobs: runs.filter(function (r) { return r.id == m[1]; })[0].jobs }));\n' +
  'else { var q = new URLSearchParams(a.split("?")[1]); console.log(JSON.stringify({ workflow_runs: runs.filter(function (r) { return (!q.get("head_sha") || r.head_sha === q.get("head_sha")) && (!q.get("branch") || r.head_branch === q.get("branch")) && (!q.get("status") || r.conclusion === q.get("status") || r.status === q.get("status")); }) })); }\n', { mode: 493 });
var RID = 0, run = function (sha, jobs, o) { return Object.assign(runF({ id: ++RID }), { head_sha: sha, head_branch: 'develop', jobs: jobs }, o || {}); }, some = [green('push-gate')], lightJ = [green('light-gate')];
function script(arg, runs, env) {
  ['calls', 'out', 'ran'].forEach(function (f) { fs.writeFileSync(path.join(TMP, f), ''); }); fs.writeFileSync(path.join(TMP, 'runs'), JSON.stringify(runs || []));
  var r = cp.spawnSync(process.execPath, ['tools/push_scope.js'].concat(arg), { cwd: REPO, encoding: 'utf8', env: Object.assign({}, process.env, { PATH: BIN + ':' + process.env.PATH, GH_DIR: TMP, GH_DOWN: '', GITHUB_REPOSITORY: REPO_N, GITHUB_RUN_ID: '999',
    GITHUB_STEP_SUMMARY: '', GITHUB_OUTPUT: path.join(TMP, 'out'), RD_ARGS: path.join(TMP, 'ran'), RD_POLL_S: '0.05', RD_WAIT_S: '1' }, env || {}) });
  var rd = function (f) { return fs.readFileSync(path.join(TMP, f), 'utf8').trim(); }, o = {}; rd('out').split('\n').forEach(function (l) { var i = l.indexOf('='); o[l.slice(0, i)] = l.slice(i + 1); });
  return { code: r.status, out: o, ran: rd('ran'), calls: rd('calls'), text: r.stdout + r.stderr };
}
var push = function (before, runs, env) { return script('--github', runs, Object.assign({ GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/develop', BEFORE: before }, env)); };
var tell = function (r) { return (r.code ? 'red ' : '') + (r.out.mode || '-') + (r.out.tests ? ' ' + r.out.tests.replace(/run_(?:doc_budget|hardrules|session_labels)\.js,?|run_|\.js/g, '').replace(/,$/, '') : ''); };
var is = function (what, got, want, why) { check('LIGHT', 'the script', what + ': ' + got, got === want ? why || 'run, not read' : null); };
var REL = function (v) { return 'window.RD_RELEASE = "' + v + '";\n'; }, BODY = new Array(40).join('a line of text\n');
g('init', '-q'); ['push_scope.js', 'record_loads.js'].forEach(function (f) { put('tools/' + f, fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8')); });
put('test/run_all.js', 'if (process.env.RD_ARGS) require("fs").writeFileSync(process.env.RD_ARGS, process.argv.slice(2).join(" "));\nvar BASELINES = {\n  \'run_core.js\': { code: 0 },   // why\n};\nprocess.exit(process.env.RD_T === "red" ? 3 : 0);\n');
RN.concat(['run_ci_shards.js']).forEach(function (f) { put('test/' + f, f === 'verify_page.js' ? "require('playwright')" : '1;\n'); });
put('test/run_nss_a.js', "'pwr2_water'\n"); put('test/runner_loads.json', JSON.stringify(require('../tools/record_loads.js').pack(REC())));
['engines/pwr2/pwr2_core.js', 'engines/pwr2/pwr2_water.js', 'engines/nss/nss_core.js', 'ui/shell.html', 'ui/shell.css', 'Blueprint/a.md', 'engines/e.md'].forEach(function (f) { put(f, BODY); });
put('Blueprint/rec.md', '<!-- manual-record -->\n' + BODY); put('site/release.js', REL('1.0.0')); var m0 = commit(); g('update-ref', 'refs/remotes/origin/main', m0);
put('site/release.js', REL('1.0.1-rc1')); var c0 = commit();
var from = function (at, f, t) { g('checkout', '-q', '-B', 'w', at); if (typeof f === 'function') f(); else put(f, t || (/\.js$/.test(f) ? '// ' : '') + 'changed ' + (++RID) + '\n'); return commit(); }, G0 = [run(c0, fullJobs)];
from(c0, 'Blueprint/a.md'); var r1 = push(c0, G0); is('a document', tell(r1) + ' | ' + r1.ran, 'light | --tests=run_doc_budget.js,run_hardrules.js,run_session_labels.js', 'and its checks ran');
r1 = push(c0, G0, { RD_T: 'red' }); is('a document, a check red', tell(r1), 'red -', 'no mode is handed on, so aggregate-gate is red');
from(c0, 'ui/shell.css'); r1 = push(c0, G0); is('one css file', tell(r1) + ' on ' + r1.out.shards + '/' + r1.out.n + ' | ' + r1.ran, 'some verify_page on [1]/1 | ', 'and nothing ran here');
from(c0, 'engines/pwr2/pwr2_core.js'); is('one engine file', tell(push(c0, G0)), 'some board_b,core');
from(c0, function () { put('engines/pwr2/pwr2_core.js', 'x\n'); var x = REC(); x['run_board_b.js'].files = ['test/run_board_b.js']; put('test/runner_loads.json', JSON.stringify(require('../tools/record_loads.js').pack(x))); });
is('an engine file, and a record that forgets a reader of it', tell(push(c0, G0)), 'some board_b,ci_shards,core', 'the record before the push counts too');
from(c0, 'ui/new.js'); r1 = push(c0, G0); is('a new file', tell(r1), 'some board_b,ci_shards,core,manual,portable,site_build,verify_page', 'everything but the Savannah');
from(c0, 'tools/push_scope.js', fs.readFileSync(path.join(REPO, 'tools/push_scope.js'), 'utf8') + '\n'); r1 = push(c0, G0); is('the chooser', tell(r1) + ' on ' + JSON.parse(r1.out.shards).length + '/' + r1.out.n, 'full on ' + N + '/' + N, 'every test, every machine');
var suiteNow = fs.readFileSync(path.join(REPO, 'test/run_all.js'), 'utf8');
from(c0, 'test/run_all.js', suiteNow.replace('code: 0', 'code: 1')); is('a baseline', tell(push(c0, G0)), 'some core', 'the suite before and after, compared'); from(c0, 'test/run_all.js', suiteNow.replace('? 3', '? 4')); is('code in the suite', tell(push(c0, G0)), 'full');
from(c0, function () { fs.unlinkSync(path.join(REPO, 'ui/shell.css')); }); is('a deleted file', tell(push(c0, G0)), 'some verify_page');
from(c0, function () { g('mv', 'engines/e.md', 'Blueprint/e.md'); }); is('a file moved into Blueprint/', tell(push(c0, G0)).slice(0, 12), 'some board_b', 'the path it left counts');
from(c0, function () { put('Blueprint/rec.md', BODY); }); is('a manual record that loses its marker', tell(push(c0, G0)).slice(0, 12), 'some board_b');
from(c0, 'engines/nss/nss_core.js'); r1 = push(c0, G0); is('a Savannah file', tell(r1) + ' | ' + r1.ran.replace(/run_|\.js/g, ''), 'light | --tests=doc_budget,hardrules,nss_a,nss_new,portable,session_labels,site_build', 'found by name, and run');
// a cancelled or red push leaves its files to the next one
var a1 = from(c0, 'engines/pwr2/pwr2_core.js'), b1 = from(a1, 'ui/shell.css');
is('css after a cancelled engine push', tell(push(a1, G0.concat([run(a1, [], { conclusion: 'cancelled' })]))), 'some board_b,core,verify_page', 'compared with the last green commit');
is('css after a green engine push', tell(push(a1, G0.concat([run(a1, some)]))), 'some verify_page');
is('css after an engine push whose light run is green', tell(push(a1, G0.concat([run(a1, lightJ)]))), 'some board_b,core,verify_page', 'a light run proves nothing about the SLS-100');
// the 24 hours
var old = function (sha, jobs, h, o) { return run(sha, jobs, Object.assign({ created_at: ago(h) }, o || {})); }, lod = function (r) { return tell(r) + ' ' + (r.out.loads || '-'); };
is('css, the full run 23 hours old', lod(push(a1, [old(c0, fullJobs, 23), run(a1, some)])), 'some verify_page -'); r1 = push(a1, [old(c0, fullJobs, 25), run(a1, some)]); is('css, the full run 25 hours old', lod(r1), 'full check', 'whatever a chosen run found since');
is('and it says why', String(/25\.0 h old/.test(r1.text)), 'true'); is('css, no full run among the green ones', lod(push(a1, [run(a1, some)])), 'full check'); is('css, a full run without a date', lod(push(a1, [run(c0, fullJobs, { created_at: undefined })])), 'full check');
is('css, a newer full run that failed', lod(push(a1, [old(c0, fullJobs, 25), run(a1, fullJobs.slice(0, 5), { conclusion: 'failure' })])), 'full check'); is('css, the night run is the full one', lod(push(a1, [old(c0, fullJobs, 25), run(a1, fullJobs, { event: 'workflow_dispatch' })])), 'some verify_page -');
is('css, a full run that is not behind it', lod(push(a1, [run(a1, some), run(m0, fullJobs, { head_branch: 'main' })])), 'full check'); is('css after an engine push whose cancel-outdated failed', lod(push(a1, G0.concat([run(a1, some.concat([redC]), { conclusion: 'failure' })]))), 'some verify_page -', 'still the last green commit');
is('no green run at all', tell(push(a1, [])), 'full'); is('GitHub cannot be asked', tell(push(a1, G0, { GH_DOWN: '1' })), 'full');
from(a1, 'Blueprint/a.md'); is('a document after a cancelled engine push', tell(push(a1, G0)), 'light', 'as ruled; it is no green commit for the next push'); is('a document, GitHub cannot be asked', tell(push(a1, G0, { GH_DOWN: '1' })), 'light');
var x1 = from(c0, 'Blueprint/a.md', 'one\n'); from(c0, 'Blueprint/a.md', 'two\n'); is('a rewritten history that differs only in a document', tell(push(x1, [])), 'full', 'nothing says what the old tip was');
from(c0, 'ui/shell.css', 'other\n'); is('a rewritten history', tell(push(b1, [run(b1, fullJobs)])), 'full', 'the old tip is not behind the new one');
is('the same tree again', (function () { g('checkout', '-q', '-B', 'w', c0); g('commit', '-q', '--allow-empty', '-m', 'y'); return tell(push(c0, G0)); })(), 'proven', 'nothing runs');
// a release
var rel = from(b1, 'site/release.js', REL('1.0.1')); is('a release commit', lod(push(b1, [run(b1, fullJobs)])), 'full -', 'whatever it changed, and a stale record alone does not stop it');
from(rel, 'Blueprint/a.md'); is('a document on an unmerged release', tell(push(rel, G0)), 'full', 'its commit may become main');
g('update-ref', 'refs/remotes/origin/main', rel); is('a document after the release', tell(push(rel, G0)), 'light', 'main has that version'); g('update-ref', 'refs/remotes/origin/main', m0);
from(c0, 'site/release.js', 'broken\n'); is('a version that cannot be read', tell(push(c0, G0)), 'full');
// main and a pull request: merge commits
var merge = function (extra) { g('checkout', '-q', '-B', 'm', m0); if (extra) { put('ui/hotfix.js', 'x\n'); commit(); } g('merge', '-q', '--no-ff', '-m', 'merge', rel); return g('rev-parse', 'HEAD'); }, relRun = run(rel, fullJobs);
var onMain = function (runs, env) { return tell(script('--github', runs, Object.assign({ GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', BEFORE: m0 }, env))); };
var prText = '', pr = function (runs, env) { var r = script('--github', runs, Object.assign({ GITHUB_EVENT_NAME: 'pull_request', GITHUB_REF: 'refs/pull/5/merge', GITHUB_HEAD_REF: 'develop', BEFORE: '' }, env)); prText = r.text; return tell(r); };
var going = function (o) { return run(rel, [], Object.assign({ status: 'in_progress', conclusion: null }, o || {})); };
merge(); is('main, the same tree', onMain([relRun]), 'proven', 'tested on develop'); is('main, that run cancelled', onMain([Object.assign({}, relRun, { conclusion: 'cancelled' })]), 'full'); is('main, only a chosen run', onMain([run(rel, some)]), 'full');
is('main, only a pull request run', onMain([run(rel, fullJobs, { event: 'pull_request' })]), 'full', 'it tested a merge, not this tree'); is('main, GitHub cannot be asked', onMain([relRun], { GH_DOWN: '1' }), 'full'); is('main, that run still going', onMain([going()]), 'full', 'no proof yet');
is('pull request, the push run green', pr([relRun]), 'proven'); is('pull request, only cancel-outdated red in the push run', pr([run(rel, fullJobs.concat([redC]), { conclusion: 'failure' })]), 'proven'); is('pull request, the push run ends green meanwhile', pr([going({ later: { status: 'completed', conclusion: 'success', jobs: fullJobs } })]), 'proven', 'it waited');
is('pull request, the push run ends red meanwhile', pr([going({ later: { status: 'completed', conclusion: 'failure' } })]), 'red', 'said again, not run again'); is('pull request, the push run cancelled', pr([run(rel, [], { conclusion: 'cancelled' })]), 'full');
is('pull request, the push run never ends', pr([going()]), 'full', 'after the longest wait'); is('pull request, only a chosen run', pr([run(rel, some)]), 'full', 'or main could merge untested'); is('pull request, GitHub cannot be asked', pr([relRun], { GH_DOWN: '1' }), 'full');
is('pull request from another branch, a run going', pr([going()], { GITHUB_HEAD_REF: 'claude/x' }) + ', waited: ' + /is running|waited too long/.test(prText), 'full, waited: false', 'only a release push is sure to be full');
is('started by hand', tell(script('--github', [relRun], { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/develop' })), 'full');
merge(true); is('main, another tree', onMain([relRun]), 'full', 'the merge brought something in'); is('pull request, another tree', pr([relRun]), 'full');
// the night
g('checkout', '-q', '-B', 'w', rel); var nightly = function (runs, env) { var r = script('--nightly', runs, env); return r.code + ' ' + r.calls.split('\n').filter(function (l) { return /^workflow run/.test(l); }).join(); };
is('night, nothing changed', nightly([relRun]), '0 '); is('night, a new tree', nightly([]), '0 workflow run gates.yml --repo o/r --ref develop -f nightly=true', 'started on develop'); is('night, the release run going', nightly([going()]), '0 ', 'not twice at once');
is('night, the last full run red', nightly([run(rel, [], { conclusion: 'failure' })]).slice(0, 14), '0 workflow run'); is('night, only a chosen run', nightly([run(rel, some)]).slice(0, 14), '0 workflow run');
// cancelling: c0 rc, rel release, b1 rc; the new push is on top of all three
var top = from(rel, 'ui/shell.css', 'top\n'), side = from(c0, 'ui/shell.css', 'side\n'); g('checkout', '-q', '-B', 'w', top);
var open_ = { status: 'in_progress', conclusion: null }, cr = { rc: run(b1, [], open_), queued: run(a1, [], { status: 'queued', conclusion: null }), pr: run(b1, [], Object.assign({ event: 'pull_request' }, open_)), release: run(rel, [], open_), night: run(b1, [], Object.assign({ event: 'workflow_dispatch' }, open_)),
  ended: run(b1, some), self: run(top, [], open_), side: run(side, [], open_), other: run(b1, [], Object.assign({ head_branch: 'claude/x' }, open_)), unknown: run('0123456789012345678901234567890123456789', [], open_) };
r1 = script('--cancel-outdated', Object.keys(cr).map(function (k) { return cr[k]; })); var ended = Object.keys(cr).filter(function (k) { return r1.calls.indexOf('runs/' + cr[k].id + '/cancel') >= 0; }).join();
is('a newer push ends', ended, 'rc,queued,pr', 'not a release, a night run, itself, another branch or an unknown commit');
r1 = script('--cancel-outdated', [], { GH_DOWN: '1' }); is('cancelling, GitHub cannot be asked', r1.code + ' ' + /^::warning::/m.test(r1.text), '0 true', 'a red job here would make the whole run red');

// ---- THE WEBSITE (owner, 2026-12-31): website pages alone go to main on the website's tests. main is at W0, a release that passed everything.
// Every rule has a HOLE: the script with that rule taken out must give another answer, or the case above it proves nothing.
g('checkout', '-q', '-B', 'web', m0); var REC2 = function () { var x = REC(); x['run_site_build.js'] = ent(['404.html', 'index.html', 'legal.html', 'privacy.html', 'roadmap.html', 'site/landing.css', 'site/nav.js', 'site/shots/a.webp', 'test/run_site_build.js'], ['.', 'site', 'site/shots']);
  x['verify_page.js'].files.push('index.html'); x['run_core.js'].files.push('site/flags.js'); x['run_manual.js'].files.push('CHANGELOG.md'); return x; }, rec2 = function (x) { return JSON.stringify(require('../tools/record_loads.js').pack(x)); };
var PS = fs.readFileSync(path.join(ROOT, 'tools/push_scope.js'), 'utf8'), SUITE2 = function (site, core) { return 'if (process.env.RD_ARGS) require("fs").writeFileSync(process.env.RD_ARGS, "");\nvar BASELINES = {\n  \'run_core.js\': { code: 0, score: \'' + (core || 1) + '\' },\n  \'run_site_meta.js\': { code: ' + (site === 'code' ? 1 : 0) + ', score: \'' + site + '\' },\n};\n'; };
dox.WEB_RUN.forEach(function (f) { put('test/' + f, '1;\n'); }); put('tools/strip_comments.js', fs.readFileSync(path.join(ROOT, 'tools/strip_comments.js'), 'utf8')); put('test/runner_loads.json', rec2(REC2())); put('test/run_all.js', SUITE2(1));
put('tools/pack_site_docs.js', "process.exit(/PACKED/.test(require('fs').readFileSync(__dirname + '/../legal.html', 'utf8')) ? 1 : 0);   // 'legal.html'\n"); put('ui/app.js', '/* ../site/landing.css */ var a = "../site/flags.js";\n'); put('ui/pic.webp', 'pic');
['404.html', 'index.html', 'roadmap.html', 'legal.html', 'privacy.html'].forEach(function (f) { put(f, '<p>text</p>\n<script>var n = 1;</script>\n'); }); put('ui/shell.html', '<a href="../index.html">home</a><script src="app.js"></script>\n'); put('CHANGELOG.md', '# c\n');
put('site/landing.css', 'p{}\n'); put('site/nav.js', 'var b;\n'); put('site/flags.js', 'var f;\n'); put('site/shots/a.webp', 'a'); put('site/hero.png', 'h'); ['engines/pwr2/pwr2_core.js', 'engines/pwr2/pwr2_water.js', 'engines/nss/nss_core.js'].forEach(function (f) { put(f, '1;\n'); });
var W0 = commit(), liveAt = function (sha) { g('update-ref', 'refs/remotes/origin/main', sha); return sha; }; liveAt(W0); var WG = [run(W0, fullJobs)], siteJ = [green('scope'), green('site-gate'), green('gate-shard (1)')];
var ofSite = function (r) { return tell(r).replace(new RegExp('\\b(?:' + dox.WEB_RUN.join('|').replace(/run_|\.js/g, '') + ')\\b,?', 'g'), '').replace(/[ ,]+$/, ''); }, webPush = function (runs, env) { return push(W0, runs || WG, env); };
var hole = function (what, cuts, ask, want) {   /* cuts: from, to, from, to ... */
  var t = PS; for (var i = 0; i < cuts.length; i += 2) { if (t.split(cuts[i]).length !== 2) { check('LIGHT', 'website, hole', what + ': the rule is not where it was: ' + cuts[i], null); return; } t = t.split(cuts[i]).join(cuts[i + 1]); }
  var f = path.join(REPO, 'tools/push_scope.js'), now = fs.readFileSync(f, 'utf8'), got; fs.writeFileSync(f, t); try { got = ofSite(ask()); } finally { fs.writeFileSync(f, now); }
  check('LIGHT', 'website, hole', what + ', without the rule: ' + got, got === want ? 'the rule is what stops it' : null);
};
var LIST = ["return f + ' is not a website page'", 'continue'], web = function (what, change, want, cuts, open) {
  from(W0, change); var r = webPush(); is('website: ' + what, ofSite(r), want); if (cuts) hole(what, cuts, webPush, open || 'site'); return r;
}, page = function () { put('roadmap.html', '<p>new</p>\n<script>var n = 1;</script>\n'); };
r1 = web('one page', page, 'site'); is('website: and its tests', r1.out.tests, RN.filter(function (r) { return dox.CHECKS.indexOf(r) >= 0; }).concat(dox.WEB_RUN).sort().join(), 'the three checks and every website runner');
is('website: on', r1.out.shards + '/' + r1.out.n + ' loads=' + r1.out.loads, '[1]/1 loads=', 'one machine');
web('the front page', 'index.html', 'site verify_page'); web('a page, a stylesheet, the menu, a new picture, the changelog and a document', function () { page(); put('site/landing.css', 'x{}\n'); put('site/nav.js', 'var c;\n'); put('site/shots/b.webp', 'b'); put('CHANGELOG.md', '# d\n'); put('Blueprint/a.md', 'x\n'); }, 'site manual');
web('a page and the score of a website runner', function () { page(); put('test/run_all.js', SUITE2(2)); }, 'site');
// what must not get through
web('a page and an engine file', function () { page(); put('engines/pwr2/pwr2_core.js', 'x\n'); }, 'some board_b,core', LIST, 'site board_b,core');
web('a page and a feature flag', function () { page(); put('site/flags.js', 'x\n'); }, 'some core', LIST, 'site core'); web('a page and a version', function () { page(); put('site/release.js', REL('1.0.1-rc1')); }, 'some board_b,ci_shards,core,manual,verify_page', null);
web('a page and a release', function () { page(); put('site/release.js', REL('1.0.1')); }, 'full'); web('a page and a test', function () { page(); put('test/run_core.js', '2;\n'); }, 'some core', LIST, 'site core');
web('a page and the record of what tests load', function () { page(); var x = REC2(); x['run_core.js'].files = []; put('test/runner_loads.json', rec2(x)); }, 'some ci_shards,core', LIST, 'site ci_shards,core');
web('a file moved from ui/ to the pictures', function () { page(); g('mv', 'ui/pic.webp', 'site/shots/pic.webp'); }, 'some board_b,ci_shards,core,manual,verify_page'); web('a page and the workflow', function () { page(); put(WF_REL, 'x\n'); }, 'full', null);
web('a page and a chooser that puts itself on the list', function () { page(); put('tools/push_scope.js', PS.replace('|tools\\/known_issues', '|tools\\/push_scope\\.js|tools\\/known_issues')); }, 'full'); g('checkout', '-q', '-f', W0);
web('a deleted page', function () { fs.unlinkSync(path.join(REPO, 'roadmap.html')); }, 'some', ["(x.status !== 'M' && x.status !== 'A') || x.now !== '100644'", 'false']);
web('a page that became a link to another file', function () { fs.unlinkSync(path.join(REPO, 'roadmap.html')); fs.symlinkSync('ui/shell.html', path.join(REPO, 'roadmap.html')); }, 'some', ["(x.status !== 'M' && x.status !== 'A') || x.now !== '100644'", 'false']);
web('a page made executable', function () { fs.chmodSync(path.join(REPO, 'roadmap.html'), 493); }, 'some', ["x.now !== '100644'", 'false']); g('checkout', '-q', '-f', W0);
web('a new page', function () { put('about.html', 'x\n'); }, 'some board_b,ci_shards,core,manual,verify_page'); web('a new stylesheet', function () { put('site/site.css', 'x{}\n'); }, 'some board_b,ci_shards,core,manual,verify_page', ["if (web && x.status === 'A'", 'if (0']); web('a picture no test is recorded for', function () { page(); put('site/hero.png', 'i'); }, 'some board_b,ci_shards,core,manual,verify_page', ["else if (!readers.length)", 'else if (0)']);
web('a page script that uses the shared browser storage', function () { put('roadmap.html', '<p>text</p>\n<script>localStorage.clear();</script>\n'); }, 'some', ['if (s0 !== s1 && STORE', 'if (0 && STORE']);
web('a page script that reaches the shared storage through RD.Flags', function () { put('roadmap.html', '<p>text</p>\n<script>RD.Flags.viewAs("dev");</script>\n'); }, 'some', ['/\\bRD\\b|', '/']);
web('a page that changes a script and loads a script file', function () { put('roadmap.html', '<p>text</p>\n<script src="site/flags.js"></script>\n'); }, 'some', ['|\\bsrc\\s*=|', '|']);
web('a link that opens the simulator with hidden features', function () { put('roadmap.html', '<p>text</p>\n<a href="ui/shell.html?engine=pwr2&amp;channel=dev">Play</a>\n'); }, 'some', ['if (String(t0.match(OPENS))', 'if (0 && String(t0.match(OPENS))']);
web('a page text the simulator shows a copy of', function () { put('legal.html', '<p>PACKED</p>\n<script>var n = 1;</script>\n'); }, 'some', ['if (packs[f] &&', 'if (0 &&']); web('another part of that page', function () { put('legal.html', '<p>foot</p>\n<script>var n = 1;</script>\n'); }, 'site');
web('a page and a looser baseline of a website runner', function () { page(); put('test/run_all.js', SUITE2('code')); }, 'some', ['&& bare(a.entries[r]) === bare(b.entries[r])', '']); web('a page and the score of a simulator runner', function () { page(); put('test/run_all.js', SUITE2(1, 2)); }, 'some core', ['WEB_RUN.concat(CHECKS).indexOf(r) >= 0 && a.e', 'a.e'], 'site core');
web('documents only', 'CHANGELOG.md', 'some manual', ["? null : 'no website page changed'", '? null : null'], 'site manual');
// the live version: proven, not proven, and after a website change of its own
var w1 = from(W0, page); is('website: the live version never passed the full suite', ofSite(webPush([])), 'full'); hole('an unproven live version', ["if (proofOf(list[i]) === 'green')", 'if (1)'], function () { return webPush([]); }, 'site');
is('website: GitHub cannot be asked', ofSite(webPush(WG, { GH_DOWN: '1' })), 'full'); is('website: only a chosen run on the live version', ofSite(webPush([run(W0, some)])), 'full'); is('website: the live version, its full run 99 hours old', ofSite(webPush([old(W0, fullJobs, 99)])), 'site', 'the age does not matter, the tree does');
is('website: the live version is not behind develop', (function () { from(W0, 'ui/app.js', 'hotfix\n'); var hot = g('rev-parse', 'HEAD'); g('checkout', '-q', '-B', 'w', w1); liveAt(hot); var r = ofSite(webPush([run(hot, fullJobs), run(W0, fullJobs)])); liveAt(W0); return r; })(), 'some');
var mergeOf = function (on, sha) { g('checkout', '-q', '-B', 'm', on); g('merge', '-q', '--no-ff', '-m', 'merge', sha); return g('rev-parse', 'HEAD'); }, prMain = function (runs, env) { return script('--github', runs, Object.assign({ GITHUB_EVENT_NAME: 'pull_request', GITHUB_REF: 'refs/pull/5/merge', GITHUB_HEAD_REF: 'develop', GITHUB_BASE_REF: 'main', BEFORE: '' }, env)); };
var toMain = function (before, runs) { return script('--github', runs, { GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', BEFORE: before }); }, WS = WG.concat([run(w1, siteJ), run(w1, [green('scope'), green('aggregate-gate'), green('gate-shard (1)')], { event: 'pull_request' })]), M1 = mergeOf(W0, w1);
is('website: its pull request', ofSite(prMain(WS)), 'site', 'its tests run again, the push run proves nothing'); is('website: the push that merges it', ofSite(toMain(W0, WS)), 'site'); is('website: a pull request from another branch', ofSite(prMain(WS, { GITHUB_HEAD_REF: 'site/x' })), 'full');
is('website: a pull request into develop', ofSite(prMain(WS, { GITHUB_BASE_REF: 'develop' })), 'full'); hole('a pull request into develop', ["&& env.GITHUB_BASE_REF === 'main'", ''], function () { return prMain(WS, { GITHUB_BASE_REF: 'develop' }); }, 'site'); is('website: its pull request, the live version unproven', ofSite(prMain([])), 'full'); is('website: the merge, no commit before it', ofSite(toMain('', WS)), 'full');
liveAt(M1); WS.push(run(M1, siteJ, { head_branch: 'main' })); var w2 = from(M1, 'index.html'); r1 = push(M1, WS); is('website: a second change after a first', ofSite(r1), 'site verify_page'); is('website: and it is compared with', String(r1.text.indexOf('since main at ' + W0.slice(0, 9)) > 0), 'true', 'the release, not the website change');
hole('a second change after a first', ["'-n', '20', '--format=%H', from", "'-n', '1', '--format=%H', from"], function () { return push(M1, WS); }, 'some verify_page'); var M2 = mergeOf(M1, w2); is('website: its pull request', ofSite(prMain(WS)), 'site verify_page'); is('website: its merge', ofSite(toMain(M1, WS)), 'site verify_page');
liveAt(M2); WS.push(run(w2, siteJ)); g('checkout', '-q', '-B', 'w', M2); is('website: develop moved up to the merge', ofSite(push(w2, WS)), 'site verify_page', 'the same tree as main, so main is looked at one step back');
hole('develop moved up to the merge', ["if (r.mode === 'same')", 'if (0)'], function () { return push(w2, WS); }, 'some verify_page');
var sly = mergeOf(W0, from(W0, 'engines/pwr2/pwr2_core.js')); liveAt(sly); from(sly, page); is('website: on top of an engine change main got without the full suite', ofSite(push(sly, WG.concat([run(sly, siteJ, { head_branch: 'main' })]))), 'some board_b,core', 'the whole difference counts, not the last step');
mergeOf(sly, g('rev-parse', 'HEAD')); is('website: the pull request of that', ofSite(prMain(WG)), 'full'); liveAt(W0);
from(w1, 'engines/pwr2/pwr2_core.js'); is('website: an engine push after a green website push', ofSite(push(w1, WS)), 'some board_b,core', 'everyday rules'); is('website: and it is compared with', String(push(w1, WS).text.indexOf('last green commit ' + W0.slice(0, 9)) > 0), 'true', 'a website run is no green commit');
// the day the simulator starts to use a website file, seen through every way it can load one
[['a tag', 'ui/shell.html', '<link rel="stylesheet" href="../site/landing.css">'], ['a style', 'ui/x.css', '@import "../site/landing.css";'], ['a url()', 'ui/x.css', 'a{b:url(../site/landing.css)}'], ['code', 'ui/app.js', 'load("../site/landing.css");'], ['a file the simulator loads', 'site/flags.js', 'get("landing.css"); get("../site/landing.css");']].forEach(function (c) {
  var b = from(W0, c[1], c[2] + '\n'); liveAt(b); from(b, 'site/landing.css', 'y{}\n'); var ask = function () { return push(b, [run(b, fullJobs)]); }; r1 = ask(); is('website: a stylesheet the simulator loads by ' + c[0], r1.out.mode + ', ' + /the simulator loads site\/landing\.css/.test(r1.text), 'some, true'); hole('loaded by ' + c[0], ['if (sim[f])', 'if (0)'], ask, 'site'); });
liveAt(W0);
// On this tree: test/run_site_route.js.

// ---- run_all.js itself. On the real tree: what is an order to it (RD_TESTS and its kind) does not reach a runner, nor the run_all a runner starts.
var PEEK = path.join(__dirname, 'run_zz_env_probe_delete_me.js'), dropPeek = function () { try { fs.unlinkSync(PEEK); } catch (e) { /* gone */ } }; process.on('exit', dropPeek);
fs.writeFileSync(PEEK, "var e = process.env, r = require('child_process').spawnSync(process.execPath, [__dirname + '/run_all.js', '--shard=1/" + N + "', '--list'], { encoding: 'utf8' });\n" +
  "console.log('PEEK ' + ['RD_TESTS', 'RD_LOADS', 'RD_LOADS_DIR', 'RD_FORK_JOBS'].filter(function (k) { return k in e; }).join() + '|' + !!e.RD_LOADS_OUT + '|' + (r.stdout.match(/^ {2}\\S+\\.js$/mg) || []).length);\n");
var pk = null; try { pk = /PEEK (.*)\|(.*)\|(\d+)/.exec(runAll([], { RD_TESTS: path.basename(PEEK), RD_LOADS: 'check', RD_LOADS_DIR: TMP, RD_FORK_JOBS: '7', RD_HEAVY_LOCK: '0' }).out); } finally { dropPeek(); }
check('LIGHT', 'run_all', 'started with RD_TESTS, a runner sees of the orders: ' + (pk ? pk[1] || 'none' : '<it did not run>'), pk && pk[1] === '' && pk[2] === 'true' ? 'and it is still watched' : null);
check('LIGHT', 'run_all', 'started with RD_TESTS, the run_all of a runner lists ' + (pk && pk[3]) + ' in shard 1/' + N, pk && +pk[3] >= 5 ? 'a share of the whole suite, not of the choice' : null);
// In a small tree, the same file with two baselines: a stale record is red whatever the re-run alone says.
var SM = path.join(TMP, 'suite'), smRun = function (record, flaky) {
  fs.rmSync(path.join(SM, 'ran'), { force: true }); fs.writeFileSync(path.join(SM, 'test', 'runner_loads.json'), JSON.stringify({ sets: {}, runners: { 'run_a.js': { files: record } } }));
  var r = cp.spawnSync(process.execPath, ['test/run_all.js'], { cwd: SM, encoding: 'utf8', env: Object.assign({}, process.env, { RD_LOADS: 'check', RD_HEAVY_LOCK: '0', FLAKY: flaky ? '1' : '' }) });
  return r.status + ' after ' + (fs.existsSync(path.join(SM, 'ran')) ? fs.readFileSync(path.join(SM, 'ran'), 'utf8').length : 0) + (/loads 1 file/.test(r.stdout) ? ', stale' : '');
};
['test', 'tools'].forEach(function (d) { fs.mkdirSync(path.join(SM, d), { recursive: true }); }); ['record_loads.js', 'record_loads_hook.js', 'heavy_lock.js'].forEach(function (f) { fs.copyFileSync(path.join(ROOT, 'tools', f), path.join(SM, 'tools', f)); });
fs.writeFileSync(path.join(SM, 'test', 'run_all.js'), RAT.replace('\nvar CI_TIMES = ', "\nBASELINES = { 'run_a.js': { code: 0, rerun_alone: true } };\nvar CI_TIMES = ")); fs.writeFileSync(path.join(SM, 'data.txt'), 'x');
fs.writeFileSync(path.join(SM, 'test', 'run_a.js'), "var fs = require('fs'), p = __dirname + '/../ran'; fs.readFileSync(__dirname + '/../data.txt'); var first = !fs.existsSync(p); fs.appendFileSync(p, 'x'); process.exit(first && process.env.FLAKY ? 1 : 0);\n");
cp.spawnSync('git', ['init', '-q'], { cwd: SM }); cp.spawnSync('git', ['add', '-A'], { cwd: SM });
[['a true record', ['test/run_a.js', 'data.txt'], false, '0 after 1'], ['a true record, red once', ['test/run_a.js', 'data.txt'], true, '0 after 2'], ['a stale record', ['test/run_a.js'], false, '1 after 1, stale'],
 ['a stale record, red once', ['test/run_a.js'], true, '1 after 2, stale']].forEach(function (c) { var g = smRun(c[1], c[2]); check('LIGHT', 'run_all', 'RD_LOADS=check, ' + c[0] + ': exit ' + g + ' run(s)', g === c[3] ? 'the re-run alone excuses timing, never the record' : null); });
fs.rmSync(TMP, { recursive: true, force: true });

// ---- the record on this tree
var REAL = require('../tools/record_loads.js').readRecord(), realNames = Object.keys(REAL), here = dox.runnersIn();
var bare = here.filter(function (r) { return !dox.SHIP_RUN.test(r) && (!REAL[r] || !REAL[r].files.length); });
check('LIGHT', 'the record', (here.length - bare.length) + ' of ' + here.length + ' runners recorded' + (bare.length ? ', missing: ' + bare.join(' ') : ''), !bare.length ? 'a runner without one would never be chosen: node tools/record_loads.js --only <name>' : null);
check('LIGHT', 'the record', 'every runner names itself', realNames.every(function (r) { return here.indexOf(r) < 0 || REAL[r].files.indexOf('test/' + r) >= 0; }) ? 'the hook was in the process' : null);
check('LIGHT', 'the record', 'a page test names what its page loads', ['ui/shell.html', 'ui/shell.css', 'ui/app.js', 'engines/pwr2/pwr2_core.js'].every(function (f) { return (REAL['verify_e2e_ui.js'] || { files: [] }).files.indexOf(f) >= 0; }) ? 'requests of the page, not only reads of Node' : null);
var hers = {}; realNames.forEach(function (r) { if (!dox.SHIP_RUN.test(r)) REAL[r].files.forEach(function (f) { if (dox.SHIP.test(f)) hers[r] = 1; }); }); hers = Object.keys(hers).sort();
check('LIGHT', 'the record', 'SLS-100 runners that read a Savannah file: ' + (hers.join(', ') || 'none'), hers.every(function (r) { return ['run_ci_shards.js', 'run_doc_budget.js', 'run_glow_stacking.js', 'run_hardrules.js', 'run_portable.js', 'run_procdocs.js', 'run_session_labels.js', 'run_site_build.js', 'run_site_route.js'].indexOf(r) >= 0; }) ? 'only those that read or pack the whole tree' : null);
var RL = require('../tools/record_loads.js'), rt = REC(); ['run_board_b.js', 'run_core.js'].forEach(function (r) { rt[r].files.push('ui/both1.js', 'ui/both2.js'); });
check('LIGHT', 'record_loads', 'pack() makes a set of files with the same readers', JSON.stringify(RL.pack(rt).sets) === '{"ui/both1.js":["ui/both1.js","ui/both2.js"]}' ? 'or the next check would test nothing' : null);
check('LIGHT', 'record_loads', 'pack() and unpack() give back what went in', JSON.stringify(RL.unpack(RL.pack(rt))) === JSON.stringify(Object.keys(rt).sort().reduce(function (o, k) { o[k] = { files: rt[k].files.slice().sort(), dirs: rt[k].dirs }; return o; }, {})) ? 'no file lost in a set' : null);
check('LIGHT', 'record_loads', 'who was at baseline', Object.keys(RL.passed('\x1b[32m  PASS\x1b[0m  run_a.js   \x1b[2m1passed\n  PASS  run_instructor_rules_a.js19passed 0failed\n  DRIFT  run_b.js  1passed\n')).join() === 'run_a.js,run_instructor_rules_a.js' ? 'a long name runs into its score; one that drifted is not recorded' : null);
var LT = path.join(os.tmpdir(), 'rd_loads_case_' + process.pid + '.txt'); fs.writeFileSync(LT, 'F test/run_m4.js\nF worker/wrangler.toml\nF not/tracked.js\nD test\n');
var miss = RL.missing('run_m4.js', LT).join(), none = RL.missing('run_m4.js', LT + '.no').join(); fs.unlinkSync(LT);
check('LIGHT', 'record_loads', 'a file missing from the record is named: ' + miss + '; no lines at all: ' + none, miss === 'worker/wrangler.toml' && none === 'test/run_m4.js' ? 'the night run is red on both' : null);

// ---------------------------------------------------------------- artifact names
var uploads = steps.filter(function (s) { return /upload-artifact/.test(s.uses || ''); });
check('ARTIFACT', shardId, 'the shard job uploads ' + uploads.length + ' artifact(s)',
  uploads.length >= 1 ? 'non-vacuous — a check over an empty list asserts nothing' : null);
uploads.forEach(function (s) {
  var nm = (s['with'] && s['with'].name) || '';
  check('ARTIFACT', shardId, 'artifact name = ' + JSON.stringify(nm),
    nm.indexOf('${{ matrix.shard }}') >= 0
      ? 'upload-artifact v4+ rejects a duplicate name across matrix jobs, AFTER the gate ran'
      : null);
});

if (process.argv.indexOf('--decisions') >= 0) {   // the checks above alone, in seconds; never a baseline, so never exit 0
  violations.forEach(function (f) { console.log('  x ' + f.rule + '  ' + f.where + '  ' + f.text); });
  console.log('--decisions: ' + findings.length + ' checks, ' + violations.length + ' failed. Not the gate.');
  process.exit(3);
}

// ---------------------------------------------------------------- the partition, for real
/* THE CHILD WRITES TO A FILE, NOT A PIPE, and that is load-bearing for the same reason
 * run_all.js does it (its own note, 2026-08-04): every runner here ends in `process.exit()`,
 * and on POSIX a pipe is ASYNCHRONOUS, so a child can exit 0 with the tail of its own output
 * thrown away. Locally that is invisible twice over — Windows pipes are synchronous and a
 * developer running it by hand gets a TTY — and CI is where it would bite.
 */
function runAll(args, env) {
  var tmp = path.join(os.tmpdir(), 'rd_ci_shards_' + process.pid + '_' +
    args.join('_').replace(/[^a-z0-9]+/gi, '_') + '.log');
  var fd = fs.openSync(tmp, 'w');
  var r = cp.spawnSync(process.execPath, [path.join(__dirname, 'run_all.js')].concat(args),
    { cwd: ROOT, stdio: ['ignore', fd, fd], env: Object.assign({}, process.env, env || {}) });
  try { fs.closeSync(fd); } catch (e) { /* already closed */ }
  var out = '';
  try { out = fs.readFileSync(tmp, 'utf8'); } catch (e) { out = '<no output: ' + e.message + '>'; }
  try { fs.unlinkSync(tmp); } catch (e) { /* best effort */ }
  return { code: r.status, out: out.replace(/\x1b\[[0-9;]*m/g, '') };
}
function membersOf(out) {
  return out.split('\n').filter(function (l) { return /^ {2}\S+\.js$/.test(l); })
            .map(function (l) { return l.trim(); });
}

var discovered = fs.readdirSync(__dirname)
  .filter(function (f) { return /^(run|verify)_.*\.js$/.test(f) && f !== 'run_all.js'; })
  .sort();

function predOf(out) { var m = /\bpred (\d+)s\b/.exec(out); return m ? +m[1] : null; }
var seen = Object.create(null), dupes = [], sizes = [], shardMembers = [], preds = [];
if (N >= 2) {
  for (var s = 1; s <= N; s++) {
    var res = runAll(['--shard=' + s + '/' + N, '--list']);
    var mem = membersOf(res.out);
    sizes.push(mem.length);
    preds.push(predOf(res.out));
    shardMembers.push(mem);
    check('SHARDS', 'shard ' + s + '/' + N, 'run_all --shard=' + s + '/' + N + ' --list exits ' +
      res.code + ', lists ' + mem.length + ' runners',
      res.code === 0 && mem.length > 0
        ? 'an empty shard would mean N exceeds the suite' : null);
    mem.forEach(function (f) { if (seen[f]) dupes.push(f); seen[f] = 1; });
  }
  var union = Object.keys(seen).sort();
  var lost = discovered.filter(function (f) { return union.indexOf(f) < 0; });
  var extra = union.filter(function (f) { return discovered.indexOf(f) < 0; });

  check('SHARDS', WF_REL, 'the ' + N + ' shards are EXHAUSTIVE over discovery (' +
    union.length + ' of ' + discovered.length + ')' +
    (lost.length ? ' — missing: ' + lost.join(', ') : '') +
    (extra.length ? ' — invented: ' + extra.join(', ') : ''),
    !lost.length && !extra.length ? 'every discovered runner is in exactly one shard' : null);
  check('SHARDS', WF_REL, 'the ' + N + ' shards are DISJOINT' +
    (dupes.length ? ' — in two shards: ' + dupes.join(', ') : ''),
    !dupes.length ? 'no runner is paid for twice' : null);
  // CO-LOCATION (2026-10-15, CI run 38685630351): the walkthrough-routes parts each fork 8 children on a
  // 4-core runner; two in one shard timed it out (warp_tier 402 -> 1201 s). run_all's `lanes` weight must keep
  // them apart. Pure function so the check can be proved red on a bad fixture below.
  // Part I runs ONE child (its own header says why), so it is an ordinary runner. The check below holds it to that.
  var ONE_CHILD = 'run_walkthrough_routes_i.js';
  var parallelRunners = discovered.filter(function (f) { return /^run_walkthrough_routes/.test(f) && f !== ONE_CHILD; });
  global.__colocated = function (lists) {
    return lists.map(function (m, i) {
      var n = m.filter(function (f) { return parallelRunners.indexOf(f) >= 0; });
      return n.length > 1 ? 'shard ' + (i + 1) + ': ' + n.join('+') : null;
    }).filter(Boolean);
  };
  var colo = global.__colocated(shardMembers);
  check('SHARDS', WF_REL, 'no two multi-process runners (' + parallelRunners.length + ' walkthrough-routes parts) share a shard' +
    (colo.length ? ' - ' + colo.join('; ') : ''),
    !colo.length || N < parallelRunners.length ? 'the lanes weight spreads the 8-way forkers' : null);
  check('SHARDS', 'injection', 'the co-location check reddens on a fixture with two forkers in one shard',
    global.__colocated([parallelRunners.slice(0, 2), []]).length === 1 ? 'the check can fail' : null);
  check('SHARDS', WF_REL, 'shard sizes ' + sizes.join('/') + ' sum to ' +
    sizes.reduce(function (a, b) { return a + b; }, 0),
    sizes.reduce(function (a, b) { return a + b; }, 0) === discovered.length
      ? 'independent of the set comparison above — a count, not a membership test' : null);

  // PREDICTED WALL (2026-12-15, CI run 49644829686: shard 4 timed out at the 45-min step budget while the other
  // five finished in 19-30 min, and `est` read 4523 s for every shard). run_all --list prints `pred`, the shard's
  // CI wall list-scheduled on CI's 3 lanes from test/ci_times.json (tools/refresh_ci_times.js writes it from a CI
  // log). The worst shard must sit under PRED_FRACTION of the gate step's budget: the model matched that run's
  // finished shards to -1..+4 %, and the rest is the margin for runner-class spread and runners that grew since
  // the table was refreshed. Red here means: refresh the table, split the runner that floors it, or raise N.
  var PRED_FRACTION = 0.45;   // 0.70 of 45 min -> 0.45 of 70 min, the same 1,890 s (2026-12-25)
  var budgetS = typeof stepTo === 'number' ? Math.round(stepTo * 60 * PRED_FRACTION) : null;
  var predOk = function (ps) { return budgetS != null && ps.length > 0 && ps.every(function (p) { return p != null && p <= budgetS; }); };
  var maxPred = Math.max.apply(null, preds.map(function (p) { return p == null ? Infinity : p; }));
  check('SHARDS', WF_REL, 'predicted shard walls ' + preds.join('/') + ' s; worst ' + maxPred + ' s (' +
    (maxPred / 60).toFixed(1) + ' min) <= ' + budgetS + ' s, ' + PRED_FRACTION + ' of the ' + stepTo + '-min step budget',
    predOk(preds) ? 'run_all\'s partition, scored on CI times, leaves the step budget its margin' : null);
  // INJECTION: the same partition over a table in which one runner has grown past the budget on its own must
  // read red — proves `pred` is computed from the table (not a constant) and that the check can fail.
  var fat = discovered.filter(function (f) { return /^run_/.test(f); })[0];
  var tmpTable = path.join(os.tmpdir(), 'rd_ci_shards_fat_' + process.pid + '.json');
  var injPreds = [];
  try {
    var tbl = {}; try { tbl = JSON.parse(fs.readFileSync(path.join(__dirname, 'ci_times.json'), 'utf8')).secs || {}; } catch (e) { /* none */ }
    tbl[fat] = (budgetS || 0) + 600;
    fs.writeFileSync(tmpTable, JSON.stringify({ secs: tbl }));
    for (var si = 1; si <= N; si++) injPreds.push(predOf(runAll(['--shard=' + si + '/' + N, '--list'], { RD_CI_TIMES: tmpTable }).out));
  } finally { try { fs.unlinkSync(tmpTable); } catch (e) { /* best effort */ } }
  check('SHARDS', 'injection', 'the predicted-wall check reddens when ' + fat + ' is set to ' + ((budgetS || 0) + 600) +
    ' s in the table (worst pred ' + Math.max.apply(null, injPreds) + ' s)',
    injPreds.length === N && !predOk(injPreds) ? 'the check can fail, and pred reads the table' : null);

  // FORK CAP + LANE-HOLDING PREDICTION (2026-12-16, lane/civar; CI runs 49688/49788/49801). A walkthrough-routes
  // part forked 8 children beside two other pool slots on CI's 4 vCPU: 10 processes, and every runner overlapping
  // one ran at a median 3.0x (1.3-5.3x, 11 overlaps; 53 samples with no routes part beside them: 1.01x) --
  // run_warp_tier 509 -> 1540 s, run_checklist_pwr2_b 829 -> 2022 s. (1) On CI's core count every multi-process
  // runner must fork exactly its `lanes`, so it uses the lanes the planner charges it.
  var forksOf = function (out) {
    var m = /^forks \(pool (\d+), (\d+) cores\): (.*)$/m.exec(out), o = {};
    if (m) m[3].split(' ').forEach(function (kv) { var p = kv.split('='); o[p[0]] = +p[1]; });
    return o;
  };
  /* THE FORK-CAP SET (2026-12-17): every runner run_all hands RD_FORK_JOBS (a `lanes` > 1 entry) -- the routes parts
   * and run_pwr2_simplified, whose 72 mutation children all started at once until CI shard 2 died of memory three
   * times (21.4 GB tree on a 16 GB runner). Co-location above stays the routes parts' rule (8-way forkers). */
  var NSS_FORKS = ['run_nss_plant.js', 'run_nss_whole.js', 'run_nss_protection.js', 'run_nss_containment.js', 'run_nss_radiation.js', 'run_nss_instruments.js', 'run_nss_voyage.js', 'run_nss_desk.js', 'run_nss_console_plant.js', 'run_nss_room.js', 'run_nss_room_b.js'];   // the NS Savannah runners of two processes
  var forkRunners = discovered.filter(function (f) { return parallelRunners.indexOf(f) >= 0 || f === 'run_pwr2_simplified.js' || f === 'run_pwr2_simplified_b.js' || f === 'run_pwr2_simplified_c.js' || f === 'run_ckl_paused.js' || NSS_FORKS.indexOf(f) >= 0; });
  var capOk = function (outs) {
    var bad = [], seenF = 0;
    outs.forEach(function (o) { var fk = forksOf(o); Object.keys(fk).forEach(function (f) { seenF++; if (fk[f] !== 2) bad.push(f + '=' + fk[f]); }); });
    return { ok: seenF === forkRunners.length && !bad.length, seen: seenF, bad: bad };
  };
  var ciOuts = [], wideOuts = [];
  for (var fi = 1; fi <= N; fi++) {
    ciOuts.push(runAll(['--shard=' + fi + '/' + N, '--list'], { RD_CORES: '4' }).out);
    wideOuts.push(runAll(['--shard=' + fi + '/' + N, '--list', '--jobs=1'], { RD_CORES: '4' }).out);
  }
  var cc = capOk(ciOuts), cw = capOk(wideOuts);
  check('SHARDS', 'fork cap', 'at RD_CORES=4 (CI) every multi-process runner forks 2 children (' + cc.seen + ' of ' +
    forkRunners.length + ' seen' + (cc.bad.length ? '; wrong: ' + cc.bad.join(', ') : '') + ')',
    cc.ok ? 'lanes x cores / pool = 2 x 4 / 3 -> 2: four processes on four vCPU' : null);
  check('SHARDS', 'injection', 'the fork-cap check reddens at --jobs=1 on 4 cores (' + (cw.bad.join(', ') || 'none flagged') + ')',
    !cw.ok && cw.bad.length ? 'a pool of 1 gives each part 8 children, and the check sees it' : null);
  // (1b) THE READER. The forks line comes from run_all's childEnv(), the same object runOne spawns with; this proves
  // the routes runner honours it. A route that matches nothing prints the "N runs, K at a time" header and exits 1
  // before it launches a child (0.03 s). Each part is started with the RD_FORK_JOBS its shard's forks line names.
  var readerRes = [], readerBad = [];
  ciOuts.forEach(function (o) {
    var fk = forksOf(o);
    Object.keys(fk).forEach(function (f) {
      var r = cp.spawnSync(process.execPath, [path.join(__dirname, f), '--route=__ci_shards_none__'],
        { cwd: ROOT, encoding: 'utf8', env: Object.assign({}, process.env, { RD_FORK_JOBS: String(fk[f]) }) });
      var m = /(\d+) at a time/.exec(String(r.stdout || '').replace(/\x1b\[[0-9;]*m/g, ''));
      var k = m ? +m[1] : null;
      readerRes.push(f + '=' + k);
      if (k !== fk[f]) readerBad.push(f + ' ran ' + k + ', env said ' + fk[f]);
    });
  });
  check('SHARDS', 'fork cap', 'each routes part runs the RD_FORK_JOBS it is given (' + readerRes.join(' ') + ')',
    readerRes.length === forkRunners.length && !readerBad.length ? 'the reader honours the env run_all builds' : null);
  // (1c) THE ONE-CHILD PART: started as run_all starts it (no forks line, so no RD_FORK_JOBS), it must run 1 at a time.
  var oneEnv = Object.assign({}, process.env); delete oneEnv.RD_FORK_JOBS;
  var oneM = /(\d+) at a time/.exec(String(cp.spawnSync(process.execPath, [path.join(__dirname, ONE_CHILD), '--route=__ci_shards_none__'],
    { cwd: ROOT, encoding: 'utf8', env: oneEnv }).stdout || '').replace(/\x1b\[[0-9;]*m/g, ''));
  var oneListed = ciOuts.some(function (o) { return forksOf(o)[ONE_CHILD] != null; });
  check('SHARDS', 'fork cap', ONE_CHILD + ' runs ' + (oneM ? oneM[1] : 'null') + ' child at a time and has no forks line',
    oneM && oneM[1] === '1' && !oneListed ? 'it may share a shard with a multi-process part' : null);
  // (2) the prediction counts ALL of a multi-process runner's lanes: a routes part plus two singles, 1000 s each, is
  // 2000 s on 3 lanes (the part holds two, the singles queue on the third); the SAME times with a single runner in
  // the part's place is 1000 s -- the difference is the lanes, not the table.
  var lt = path.join(os.tmpdir(), 'rd_ci_shards_lanes_' + process.pid + '.json'), pL = null, pS = null;
  var multiF = parallelRunners[0], singles = ['run_warp_tier.js', 'run_checklist_pwr2_b.js', 'run_pwr2_cold_water.js'];
  try {
    var t2 = {}; t2[multiF] = 1000; singles.forEach(function (f) { t2[f] = 1000; });
    fs.writeFileSync(lt, JSON.stringify({ secs: t2 }));
    pL = predOf(runAll(['--only', [multiF].concat(singles.slice(0, 2)).join(','), '--list'], { RD_CI_TIMES: lt }).out);
    pS = predOf(runAll(['--only', singles.join(','), '--list'], { RD_CI_TIMES: lt }).out);
  } finally { try { fs.unlinkSync(lt); } catch (e) { /* best effort */ } }
  check('SHARDS', 'lanes', 'pred holds a multi-process runner\'s 2 lanes: ' + multiF + ' + 2 singles at 1000 s = ' + pL +
    ' s (want 2000); three singles = ' + pS + ' s (want 1000)',
    pL === 2000 && pS === 1000 ? 'the part blocks two lanes for its whole run, as its capped children do' : null);
}

// A malformed --shard must be exit 2 (bad invocation), never exit 0 with the WHOLE suite:
// `--shard=1/e` in the workflow would then read as a slow-but-green CI running everything
// three times, and nothing would ever say so.
[['--shard=4/3', 'i > N'], ['--shard=0/3', 'i = 0'], ['--shard=abc', 'not i/N'],
 ['--shard=1/21', 'N > 20']].forEach(function (p) {
  var r = runAll([p[0], '--list']);
  check('SHARDS', p[0], 'malformed (' + p[1] + ') exits ' + r.code,
    r.code === 2 ? 'exit 2 is "you called me wrong", distinct from exit 1, "the gate drifted"' : null);
});

/* THE SACRED CHECK, PROVED BY INJECTION ON EVERY RUN (the standing rule: to prove something
 * is untested, break it and see what notices). run_all must fail on a discovered runner with
 * no BASELINES entry — under --shard as much as without it, and from EVERY shard, since the
 * unbaselined runner belongs to only one of them. A source scan for `unknown.length` could
 * not tell you the guard still fires; this writes a probe runner into test/, drives the
 * partition at it, and removes it again in a finally and on exit. */
var PROBE = path.join(__dirname, 'run_zz_ci_shards_probe_delete_me.js');
function dropProbe() { try { if (fs.existsSync(PROBE)) fs.unlinkSync(PROBE); } catch (e) { /* best effort */ } }
process.on('exit', dropProbe);
try {
  fs.writeFileSync(PROBE, '/* transient injection probe written by test/run_ci_shards.js — ' +
    'if you are reading this, that runner died mid-check; delete this file. */\n');
  var probeName = path.basename(PROBE);
  var caught = [];
  for (var q = 1; q <= Math.max(2, N); q++) {
    var pr = runAll(['--shard=' + q + '/' + Math.max(2, N), '--list']);
    if (pr.code === 1 && pr.out.indexOf(probeName) >= 0) caught.push(q);
  }
  check('SHARDS', 'injection', 'an unbaselined runner reddens ' + caught.length + ' of ' +
    Math.max(2, N) + ' shards (exit 1, named)',
    caught.length === Math.max(2, N)
      ? 'the no-baseline guard is evaluated over the FULL discovered set on every shard' : null);
} finally {
  dropProbe();
}
check('SHARDS', 'injection', 'the probe file is gone again',
  !fs.existsSync(PROBE) ? 'the tree is clean' : null);

// ---------------------------------------------------------------- report
var byRule = {};
findings.forEach(function (f) { (byRule[f.rule] = byRule[f.rule] || []).push(f); });
['MATRIX', 'FANIN', 'LIGHT', 'ARTIFACT', 'SHARDS'].forEach(function (r) {
  var all = byRule[r] || [], bad = all.filter(function (f) { return !f.why; });
  if (!all.length) return;
  console.log('\n' + B + (bad.length ? R + 'FAIL' : G + 'PASS') + X + '  ' + B + r + X +
    D + '  (' + all.length + ' check' + (all.length === 1 ? '' : 's') + ', ' +
    bad.length + ' failed)' + X);
  bad.forEach(function (f) {
    console.log(R + '  x' + X + ' ' + f.where + D + '  ' + f.text + X);
  });
});

var bad = violations.length;
console.log('\n' + B + '-'.repeat(42) + X);
console.log(B + (bad ? R + 'CI SHARDS: FAIL' : G + 'CI SHARDS: OK') + X +
  '  ' + findings.length + ' checks, ' + bad + ' failed' +
  D + '  ' + N + ' shards over ' + discovered.length + ' runners' + X);
if (bad) {
  console.log(D + 'The shard jobs must NOT be called "' + RESERVED + '": a matrix job reports as\n' +
    '"' + RESERVED + ' (1)", and main\'s branch ruleset requires that exact context, so the\n' +
    'required check would never be reported and every release PR would block for ever.\n' +
    'See the header of this file and of ' + WF_REL + '.' + X);
}
process.exit(bad ? 1 : 0);
