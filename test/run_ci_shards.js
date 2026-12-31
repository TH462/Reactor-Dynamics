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
 *   MATRIX   the shard job exists under a non-`aggregate-gate` id, `fail-fast: false`,
 *            `shard: [1..N]`, and its gate step runs `--shard=${{ matrix.shard }}/N` for the
 *            SAME N. N lives in exactly two places and this is what keeps them equal.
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

var list = (shardJob.strategy && shardJob.strategy.matrix && shardJob.strategy.matrix.shard) || [];
var N = list.length;
var wantList = [];
for (var k = 1; k <= N; k++) wantList.push(k);
check('MATRIX', shardId, 'matrix.shard = [' + list.join(', ') + ']',
  N >= 2 && list.join(',') === wantList.join(',')
    ? '1..' + N + ', which is what --shard=i/N indexes' : null);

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
var want = 'node test/run_all.js --shard=${{ matrix.shard }}/' + N;
check('MATRIX', shardId, 'gate step runs: ' + (gateRun || '<none>'),
  gateRun === want ? 'N matches the matrix list — the only two places N is written' : null);

// The step NAME writes N a third time, and tools/refresh_ci_times.js parses N from it ("Aggregate gate (shard i of N)"):
// it said 9 on an 11-way matrix after the 9 -> 11 change (2026-12-20) and the refresh recorded `shards: 9`.
var gateName = gateSteps.length === 1 ? String(gateSteps[0].step.name || '') : '';
var nameN = /^Aggregate gate \(shard \$\{\{ matrix\.shard \}\} of (\d+)\)$/.exec(gateName);
check('MATRIX', shardId, 'gate step name: ' + (gateName || '<none>'),
  nameN && +nameN[1] === N ? 'N in the name matches the matrix, and refresh_ci_times.js reads N from it' : null);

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
check('FANIN', RESERVED, 'reports as itself, and as light-gate only on a light push (name = ' + JSON.stringify(fan.name || null) + ')',
  fan.name === "${{ needs.scope.outputs.mode == 'light' && 'light-gate' || 'aggregate-gate' }}" ? 'a release cannot merge on a run that tested nothing' : null);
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

// ---------------------------------------------------------------- the light path (2026-12-30)
var scopeJob = jobs.scope || {}, scopeRun = ((scopeJob.steps || []).map(function (s) { return s.run || ''; }).join('\n'));
var scopeEnv = {}; (scopeJob.steps || []).forEach(function (s) { if (s.id === 'scope') scopeEnv = s.env || {}; });
check('LIGHT', 'scope', 'may skip only on: ' + scopeEnv.MAY_SKIP,
  scopeEnv.MAY_SKIP === "${{ github.event_name == 'push' && github.ref == 'refs/heads/develop' }}"
    ? 'a pull request and main always run the full suite' : null);
check('LIGHT', 'scope', 'compares ' + scopeEnv.BASE + ' with ' + scopeEnv.HEAD,
  scopeEnv.BASE === '${{ github.event.before }}' && scopeEnv.HEAD === '${{ github.sha }}' ? 'the whole push, not its last commit' : null);
check('LIGHT', 'workflow', 'no job or step may fail and count as green', !/^\s*(?:- )?['"]?continue-on-error/m.test(fs.readFileSync(path.join(ROOT, WF_REL), 'utf8')) ? 'no continue-on-error' : null);
check('LIGHT', 'scope', 'outputs.mode = ' + ((scopeJob.outputs || {}).mode),
  (scopeJob.outputs || {}).mode === '${{ steps.scope.outputs.mode }}' ? 'the step decides, not a constant' : null);
// RUN the scope step under GitHub's shell flags with a stand-in for node: a check that only reads it passed seven broken versions (critic, 2026-12-30).
var os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-scope-'));
function runScope(may, stub) {
  var bin = path.join(TMP, 'bin'), out = path.join(TMP, 'out'); fs.mkdirSync(bin, { recursive: true }); fs.writeFileSync(out, '');
  fs.writeFileSync(path.join(bin, 'node'), '#!/bin/bash\necho "$@" > "' + TMP + '/args"\n' + stub + '\n', { mode: 493 });
  var r = cp.spawnSync('bash', ['--noprofile', '--norc', '-e', '-c', scopeRun], { env: { PATH: bin + ':' + process.env.PATH, MAY_SKIP: may, BASE: 'b1', HEAD: 'h1', RUNNER_TEMP: TMP, GITHUB_OUTPUT: out }, encoding: 'utf8' });
  return (r.status === 0 ? 'ok' : 'red') + ' ' + fs.readFileSync(out, 'utf8').trim().split('\n').join(' ');
}
[['not a develop push', 'false', 'echo docs', 'ok mode=full skip_ship=0'], ['a full push', 'true', 'echo full; echo why', 'ok mode=full skip_ship=0'],
 ['a push that leaves the Savannah alone', 'true', 'echo full; echo why; echo without NS Savannah', 'ok mode=full skip_ship=1'], ['a file named so', 'true', 'echo full; echo x without NS Savannah', 'ok mode=full skip_ship=0'],
 ['main, whatever the script says', 'false', 'echo full; echo why; echo without NS Savannah', 'ok mode=full skip_ship=0'],
 ['a light push', 'true', 'echo light; echo why; echo mode: full', 'ok mode=light skip_ship=0'], ['a failing light check', 'true', 'echo light; exit 1', 'red ']].forEach(function (c) {
  var g = runScope(c[1], c[2]); check('LIGHT', 'scope step', c[0] + ' gives "' + g + '"', g === c[3] ? 'run, not read' : null);
});
check('LIGHT', 'scope step', 'calls: node ' + fs.readFileSync(path.join(TMP, 'args'), 'utf8').trim(),
  fs.readFileSync(path.join(TMP, 'args'), 'utf8').trim() === 'tools/push_scope.js b1 h1 --check' ? 'base, head and the light checks' : null);
check('LIGHT', 'scope', 'checks out the whole history', (scopeJob.steps || []).some(function (s) { return /checkout/.test(s.uses || '') && s['with'] && s['with']['fetch-depth'] === 0; })
  ? 'without it every push reads as full' : null);
check('LIGHT', RESERVED, 'needs scope too', needs.indexOf('scope') >= 0 ? 'or it could not see the mode' : null);
check('LIGHT', shardId, 'needs scope, and runs if: ' + shardJob['if'],
  [].concat(shardJob.needs || []).indexOf('scope') >= 0 && shardJob['if'] === "needs.scope.outputs.mode != 'light'" ? 'only the word light skips it' : null);
// RUN the fan-in script on every pair of results, not only read it: exactly one skip is a pass.
var passes = [];
['success', 'failure', 'cancelled', 'skipped'].forEach(function (sr) { ['light', 'full', 'docs', ''].forEach(function (md) { ['success', 'failure', 'cancelled', 'skipped'].forEach(function (gr) {
  var sh = fanRun.split('${{ needs.' + shardId + '.result }}').join(gr).split('${{ needs.scope.result }}').join(sr).split('${{ needs.scope.outputs.mode }}').join(md);
  if (gr !== 'success' && cp.spawnSync('bash', ['-e', '-c', sh]).status === 0) passes.push(sr + '/' + (md || '-') + '/' + gr);
}); }); });
check('LIGHT', RESERVED, 'without green shards it passes on: ' + (passes.join(', ') || '<nothing>'),
  passes.join() === 'success/light/skipped' ? 'scope green, mode light, shards skipped, and nothing else' : null);
var dox = require('../tools/push_scope.js'), row = function (n, x) { return "  'run_hardrules.js':      { code: 0, score: '" + n + "checks 0failed' }   /* why */," + (x || ''); };
var dcase = function (files, diff) { return dox.classify(files, diff).mode; }, D1 = 'Blueprint/NSS_ENGINE_SPEC.md', RA = 'test/run_all.js';
var two = function (a, b) { return '--- a/x\n+++ b/x\n@@ -1 +1 @@\n-' + a + '\n+' + b + '\n'; };
[['a spec and a picture', 'light', [D1, 'Blueprint/a.png']], ['a spec and the ruling count', 'light', [D1, RA], two(row(1), row(2))],
 ['nothing', 'full', []], ['a spec and an engine file', 'full', [D1, 'engines/pwr2/pwr2_core.js']], ['a tool', 'full', ['tools/heavy_lock.js']],
 ['CLAUDE.md and a skill', 'light', ['CLAUDE.md', '.claude/skills/ship/SKILL.md']], ['a hook setting', 'full', ['.claude/settings.json']], ['the manual', 'full', ['Manuals/ch5_running.md']], ['this gate', 'light', [D1, WF_REL, 'tools/push_scope.js', 'test/run_ci_shards.js']],
 ['Savannah code, runner and tool', 'light', ['engines/nss/nss_core.js', 'test/run_nss_core.js', 'tools/nss_checks.js']],
 ['Savannah code and a PWR file it reads', 'full', ['engines/nss/nss_core.js', 'engines/pwr2/pwr2_water.js']], ['Savannah code and the page', 'full', ['engines/nss/nss_core.js', 'ui/shell.html']],
 ['a file only dressed as hers', 'full', ['engines/nss/x.js']], ['a runner only dressed as hers', 'full', ['test/verify_nss_board.js']], ['the suite itself', 'full', [RA], two('  var fast = 1;', '  var fast = 2;')],
 ['a new Savannah baseline', 'light', [RA], '--- a/x\n+++ b/x\n@@ -0,0 +1 @@\n+' + row(1).replace('hardrules', 'nss_core').replace("failed'", "failed', secs: 30") + '\n'],
 ['CONTEXT.md', 'full', ['Blueprint/CONTEXT.md']], ['PLANT_DATA.md', 'full', ['Blueprint/PLANT_DATA.md']], ['the manual record', 'full', ['Blueprint/manual_record/01.md']],
 ['manual_new_board.txt', 'full', ['Blueprint/manual_new_board.txt']],
 ['another baseline', 'full', [RA], two(row(1).replace('hardrules', 'm4'), row(2).replace('hardrules', 'm4'))],
 ['the ruling count with code after it', 'full', [RA], two(row(1), row(2, " 'run_m4.js': {},"))],
 ['a second changed line', 'full', [RA], two(row(1), row(2)) + '+x\n'], ['the suite without a diff', 'full', [RA], ''],
 ['a deleted code line', 'full', [RA], two('  var fast = 1;', row(2))], ['a baseline that expects a red exit', 'full', [RA], two(row(1), row(2).replace('code: 0', 'code: 1'))],
 ['a baseline that expects a failure', 'full', [RA], two(row(1), row(2).replace(' 0failed', ' 1failed'))], ['a scenario', 'full', ['scenarios/pwr_scenarios.js']], ['a layer', 'full', ['layers/control/pwr_control.js']]].forEach(function (c) {
  check('LIGHT', 'classify', c[0] + ' is ' + c[1], dcase(c[2], c[3]) === c[1] ? 'as ruled' : null);
});
var marked = fs.readdirSync(path.join(ROOT, 'Blueprint')).filter(function (f) {
  return /\.md$/.test(f) && fs.readFileSync(path.join(ROOT, 'Blueprint', f), 'utf8').split('\n').slice(0, 12).some(function (l) { return l.trim() === '<!-- manual-record -->'; }); });
check('LIGHT', 'READ', 'every document the manual checks read is on the full list: ' + marked.join(', '),
  marked.length && marked.every(function (f) { return dox.READ.indexOf('Blueprint/' + f) >= 0; }) ? 'tools/manual_tables.js reads these' : null);
check('LIGHT', 'scope()', 'no base, an all-zero base and an unknown one are full',
  ['', '0000000000000000000000000000000000000000', 'nosuchcommit'].every(function (b) { return dox.scope(b, 'HEAD').mode === 'full'; }) ? 'doubt means full' : null);

check('LIGHT', 'CHECKS', dox.CHECKS.join(', '), dox.CHECKS.join() === 'run_doc_budget,run_hardrules,run_session_labels' ? 'all three' : null);
fs.mkdirSync(path.join(TMP, 'r2', 'test'), { recursive: true }); ['run_nss_b.js', 'run_nss_a.js', 'run_m4.js'].forEach(function (f) { fs.writeFileSync(path.join(TMP, 'r2', 'test', f), ''); });
var pick = function (x) { return dox.checks(x, path.join(TMP, 'r2')).slice(3).join(); };
check('LIGHT', 'checks()', 'a documents push adds "' + pick({}) + '"', pick({}) === '' ? 'nothing' : null);
check('LIGHT', 'checks()', 'a Savannah push adds ' + pick({ ship: true }), pick({ ship: true }) === 'run_portable,run_site_build,run_nss_a,run_nss_b' ? 'every run_nss_* found, and the two that pack the site' : null);
check('LIGHT', 'checks()', 'a change of this gate adds ' + pick({ gate: true }), pick({ gate: true }) === 'run_ci_shards' ? 'its own checks' : null);
var cl = dox.classify(['engines/nss/nss_core.js', WF_REL]); check('LIGHT', 'classify', 'marks what was touched', cl.ship === true && cl.gate === true && !dox.classify([D1]).ship && !dox.classify([D1]).gate ? 'so checks() can choose' : null);
// A real repository: renames, a marked record, a rewritten history, and the exit code of --check.
// Git's own variables out first: a rebase --exec or a hook sets GIT_DIR, and these commits then landed in the REAL repository (critic, 2026-12-30).
Object.keys(process.env).forEach(function (k) { if (/^GIT_/.test(k)) delete process.env[k]; });
var REPO = path.join(TMP, 'repo'); fs.mkdirSync(REPO);
function g() { var r = cp.spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'].concat([].slice.call(arguments)), { cwd: REPO, encoding: 'utf8' }); return r.stdout.trim(); }
function put(f, t) { fs.mkdirSync(path.dirname(path.join(REPO, f)), { recursive: true }); fs.writeFileSync(path.join(REPO, f), t); }
function commit() { g('add', '-A'); g('commit', '-qm', 'x'); return g('rev-parse', 'HEAD'); }
var BODY = new Array(40).join('a line of text\n'), MARK = '<!-- manual-record -->\n';
g('init', '-q'); put('engines/e.md', BODY); put('Blueprint/a.md', BODY); put('Blueprint/rec.md', MARK + BODY); put('tools/push_scope.js', fs.readFileSync(path.join(ROOT, 'tools', 'push_scope.js'), 'utf8'));
put('test/run_all.js', 'if (process.env.RD_ARGS) require("fs").writeFileSync(process.env.RD_ARGS, process.argv.slice(2).join(" "));\nprocess.exit(process.env.RD_T === "red" ? 3 : 0);\n'); var c0 = commit();
[['a document', 'light', function () { put('Blueprint/a.md', BODY + 'more\n'); }],
 ['a file moved into Blueprint/', 'full', function () { g('mv', 'engines/e.md', 'Blueprint/e.md'); }],
 ['a new marked record', 'full', function () { put('Blueprint/new.md', '# t\n' + MARK); }],
 ['a marked record that loses its marker', 'full', function () { put('Blueprint/rec.md', BODY); }]].forEach(function (c) {
  g('checkout', '-q', '-B', 'w', c0); c[2](); var m = dox.scope(c0, commit(), REPO).mode;
  check('LIGHT', 'scope()', c[0] + ' is ' + m, m === c[1] ? 'on a real repository' : null);
});
g('checkout', '-q', '-B', 'w', c0); put('Blueprint/a.md', 'one\n'); var c1 = commit(); g('checkout', '-q', '-B', 'w', c0); put('Blueprint/a.md', 'two\n'); var c2 = commit();
check('LIGHT', 'scope()', 'a rewritten history is ' + dox.scope(c1, c2, REPO).mode, dox.scope(c1, c2, REPO).mode === 'full' ? 'the old tip is not behind the new one' : null);
g('checkout', '-q', '-B', 'w', c0); put('engines/e.md', 'x\n'); commit(); put('Blueprint/a.md', 'three\n'); var c3 = commit();
check('LIGHT', 'scope()', 'an engine change under a later document commit is ' + dox.scope(c0, c3, REPO).mode, dox.scope(c0, c3, REPO).mode === 'full' ? 'every commit of the push' : null);
// --check must RUN the list, not only print it: the stand-in for run_all writes down what it was given.
[['a document', '', function () { put('Blueprint/a.md', 'four\n'); }], ['this gate', ',run_ci_shards', function () { put('test/run_ci_shards.js', '1;\n'); }],
 ['Savannah code', ',run_portable,run_site_build,run_nss_a', function () { put('engines/nss/nss_a.js', '1;\n'); put('test/run_nss_a.js', '1;\n'); }]].forEach(function (c) {
  g('checkout', '-q', '-B', 'w', c0); c[2](); var to = commit(), f = path.join(TMP, 'ran'); fs.writeFileSync(f, '');
  cp.spawnSync(process.execPath, ['tools/push_scope.js', c0, to, '--check'], { cwd: REPO, env: Object.assign({}, process.env, { RD_T: 'green', RD_ARGS: f }) });
  var got = fs.readFileSync(f, 'utf8'); check('LIGHT', '--check', c[0] + ' ran: ' + got, got === '--only ' + dox.CHECKS.join() + c[1] ? 'what was run, not what was printed' : null);
});
var rows = function (n) { var r = dox.classify([RA], two(row(1).replace('hardrules', n), row(2).replace('hardrules', n))); return [r.mode, !!r.ship, !!r.gate].join(); };
check('LIGHT', 'classify', 'a changed count runs its own check', rows('nss_core') === 'light,true,false' && rows('ci_shards') === 'light,false,true' && rows('hardrules') === 'light,false,false' ? 'a wrong count cannot go through' : null);
// The other half: a full push that does not touch the Savannah leaves her tests out (owner, 2026-12-30).
var shardStep = (shardJob.steps || []).filter(function (s) { return /run_all\.js/.test(s.run || ''); })[0] || {};
check('LIGHT', shardId, 'RD_SKIP_SHIP = ' + (shardStep.env || {}).RD_SKIP_SHIP, String((shardStep.env || {}).RD_SKIP_SHIP).replace(/\s+#.*$/, '') === '${{ needs.scope.outputs.skip_ship }}' && (scopeJob.outputs || {}).skip_ship === '${{ steps.scope.outputs.skip_ship }}' ? 'the scope step decides' : null);
var R3 = path.join(TMP, 'r3'); ['test', 'engines/pwr2'].forEach(function (d) { fs.mkdirSync(path.join(R3, d), { recursive: true }); });
['engines/pwr2/pwr2_water.js', 'engines/pwr2/pwr2_core.js', 'engines/pwr2/pwr2_quoted.js', 'test/mut_flags.js', 'test/other.js'].forEach(function (f) { fs.writeFileSync(path.join(R3, f), ''); });
fs.writeFileSync(path.join(R3, 'test', 'run_nss_a.js'), "require('./mut_flags.js'); require('../engines/pwr2/pwr2_water.js'); ['quoted'].forEach(function (f) { load('pwr2_' + f + '.js'); });\n");
check('LIGHT', 'shipReads()', dox.shipReads(R3).join(', '), dox.shipReads(R3).join() === 'engines/pwr2/pwr2_quoted.js,engines/pwr2/pwr2_water.js,test/mut_flags.js' ? 'worked out from her tests, not kept by hand' : null);
[['a PWR module she does not read', false, ['engines/pwr2/pwr2_core.js']], ['a page and a document', false, ['ui/shell.html', D1]], ['a PWR module she reads', true, ['ui/shell.html', 'engines/pwr2/pwr2_water.js']],
 ['a test helper she uses', true, ['test/mut_flags.js']], ['her engine', true, ['engines/nss/nss_core.js']], ['her tool', true, ['tools/nss_db.py']], ['this gate', true, [WF_REL]],
 ['a PWR baseline', false, [RA], two(row(1).replace('hardrules', 'm4'), row(2).replace('hardrules', 'm4'))], ['her baseline', true, [RA], two(row(1).replace('hardrules', 'nss_a'), row(2).replace('hardrules', 'nss_a'))],
 ['the suite itself', true, [RA], two('  var fast = 1;', '  var fast = 2;')], ['the suite without a diff', true, [RA], '']].forEach(function (c) {
  var t = dox.touchesShip(c[2], c[3], R3); check('LIGHT', 'touchesShip', c[0] + (t ? ' touches her' : ' does not'), t === c[1] ? 'as ruled' : null);
});
var real = dox.shipReads(), used = ['engines/pwr2/pwr2_water.js', 'engines/pwr2/pwr2_vtable.js', 'engines/pwr2/pwr2_break.js', 'test/mut_flags.js'];
check('LIGHT', 'shipReads()', 'on this tree: ' + real.join(' '), used.every(function (f) { return real.indexOf(f) >= 0; }) ? 'the three water files and the fault helper are in it' : null);
[['a PWR module she does not read', 'without', function () { put('engines/pwr2/pwr2_core.js', '2;\n'); }], ['a PWR module she reads', 'with', function () { put('engines/pwr2/pwr2_water.js', '2;\n'); }]].forEach(function (c) {
  g('checkout', '-q', '-B', 'w', c0); put('test/run_nss_a.js', "'pwr2_water'"); put('engines/pwr2/pwr2_core.js', '1;\n'); put('engines/pwr2/pwr2_water.js', '1;\n'); var from = commit(); c[2](); var to = commit();
  var o = cp.spawnSync(process.execPath, ['tools/push_scope.js', from, to, '--check'], { cwd: REPO, encoding: 'utf8' }).stdout.trim().split('\n');
  check('LIGHT', 'the script', c[0] + ': ' + o.join(' | '), o[0] === 'full' && (o.indexOf('without NS Savannah') >= 0) === (c[1] === 'without') ? c[1] + ' her tests' : null);
});
var codes = ['green', 'red'].map(function (x) { return cp.spawnSync(process.execPath, ['tools/push_scope.js', c0, c2, '--check'], { cwd: REPO, env: Object.assign({}, process.env, { RD_T: x }) }).status; });
check('LIGHT', '--check', 'exits ' + codes.join(' and ') + ' on green and red light checks', codes.join() === '0,1' ? 'a red check is a red exit' : null);
check('LIGHT', 'classify', 'an added line that looks like a diff header is ' + dcase([RA], two(row(1), row(2)) + '+++ process.exitCode;\n'), dcase([RA], two(row(1), row(2)) + '+++ process.exitCode;\n') === 'full' ? 'only the lines before the first hunk are headers' : null);
fs.rmSync(TMP, { recursive: true, force: true });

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
  var forkRunners = discovered.filter(function (f) { return parallelRunners.indexOf(f) >= 0 || f === 'run_pwr2_simplified.js' || f === 'run_pwr2_simplified_b.js' || f === 'run_pwr2_simplified_c.js' || f === 'run_ckl_paused.js'; });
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

// --skip-ship leaves out her runners and nothing else, says so, and never beats --only.
var lines = function (t) { return t.split('\n').filter(function (l) { return /^  (?:run|verify)_/.test(l); }).map(function (l) { return l.trim(); }); };
var allR = lines(runAll(['--list']).out), arg = runAll(['--skip-ship', '--list']).out, env = runAll(['--list'], { RD_SKIP_SHIP: '1' }).out, zero = runAll(['--list'], { RD_SKIP_SHIP: '0' }).out;
var hers = allR.filter(function (f) { return /^(?:run|verify)_nss_/.test(f); }), rest = allR.filter(function (f) { return hers.indexOf(f) < 0; });
check('SHARDS', '--skip-ship', 'leaves out ' + hers.length + ' and keeps ' + rest.length, hers.length > 0 && lines(arg).join() === rest.join() && lines(env).join() === rest.join() && lines(zero).join() === allR.join() ? 'by option and by RD_SKIP_SHIP=1, not by 0' : null);
check('SHARDS', '--skip-ship', 'says so', /NS Savannah tests left out/.test(arg) && !/left out/.test(zero) ? 'never a silent gap' : null);
check('SHARDS', '--skip-ship', '--only wins', hers.length > 0 && lines(runAll(['--skip-ship', '--only', hers[0], '--list']).out).join() === hers[0] ? 'asked for by name, so it runs' : null);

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
