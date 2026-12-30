/* run_push_guard.js: what tools/hook_guard_push_merge.js lets through, asks about and refuses (owner, 2026-12-12: develop; 2026-12-30: tmp/...). Each command goes to the hook as Claude Code sends it; nothing is pushed.
 * INJECTED at the end: broken copies of the hook, each of which has to be noticed. */
'use strict';
var fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..'), HOOK = path.join(ROOT, 'tools', 'hook_guard_push_merge.js'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || !d ? '' : '   (' + d + ')')); }
var WANT = [
  ['pass', 'git push origin work/1.13:tmp/1.13'], ['pass', 'git push origin HEAD:refs/heads/tmp/1.13'], ['pass', 'git push -u origin tmp/1.13'], ['pass', 'git push origin develop'], ['pass', 'git push origin develop tmp/1.13'],
  ['pass', 'cd /tmp && git push origin work/1.13:tmp/1.13 2>&1 | tail -2; gh api repos/x/y/actions/runs'], ['pass', 'git status'],
  ['ask', 'git push origin main'], ['ask', 'git push origin work/1.13:main'], ['ask', 'git push origin tmp/1.13:main'], ['ask', 'git push origin tmp/1.13 main'], ['ask', 'git push origin v1.13.0'], ['ask', 'git push origin refs/tags/tmp/1.13'],
  ['ask', 'git push --tags origin tmp/1.13'], ['ask', 'git push -f origin work/1.13:tmp/1.13'], ['ask', 'git push -uf origin develop'], ['ask', 'git push origin +work/1.13:tmp/1.13'], ['ask', 'git push --force-with-lease origin tmp/1.13'],
  ['ask', 'git push origin :tmp/1.13'], ['ask', 'git push origin :develop'], ['ask', 'git push --delete origin tmp/1.13'], ['ask', 'git push origin claude/other'],
  ['ask', 'git push origin develop && git push origin main'], ['ask', 'git push origin tmp/1.13 && git push origin main'], ['ask', 'git push origin tmp/1.13 && gh pr merge 979'],
  ['ask', 'git push --tag origin tmp/1.13'], ['ask', 'git push --follow-tag origin tmp/1.13'], ['ask', 'git push --del origin tmp/1.13'], ['ask', 'git push -qd origin tmp/1.13'], ['ask', 'git push --del origin develop'], ['ask', 'git push --forc origin tmp/1.13'], ['ask', 'git -c push.followTags=true push origin tmp/1.13'],
  ['pass', 'git push --quiet --set-upstream origin tmp/1.13'], ['deny', 'git push origin workbench:tmp/1.13'], ['deny', 'git push origin refs/heads/backshop:refs/heads/tmp/1.13'], ['deny', 'git push origin workbench~0:tmp/1.13'],
  ['deny', 'git push origin HEAD:workbench'], ['deny', 'git push origin tmp/1.13; git push origin backshop']];
function wrong(hook) {
  return WANT.filter(function (w) { var r = cp.spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: ROOT, tool_input: { command: w[1] } }), encoding: 'utf8' }), m = /"permissionDecision":\s*"(\w+)"/.exec(r.stdout); w.got = m ? m[1] : 'pass'; return r.status !== 0 || w.got !== w[0]; }).map(function (w) { return w[1] + ': ' + w.got + ', not ' + w[0]; });
}
var b = wrong(HOOK); ck(WANT.length + ' commands: develop and tmp/... pass, main, tags, a force, a delete and any other branch ask, the lanes are refused', !b.length, b.join('; '));
var src = fs.readFileSync(HOOK, 'utf8'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
[['tmp/... taken off the list', '(develop|tmp\\/[\\w.\\/-]+)', '(develop)'], ['the rest of a chain not read after a push that passes', '})) continue;', '})) return null;'], ['every branch passes', 'dests.every(function (d) { return /^(develop', 'dests.every(function (d) { return /^(.*|develop'],
  ['a delete by ":branch" passes', ': /^[:+]/.test(a)', ': /^[+]/.test(a)'], ['a lane under a tmp/ name passes', 'LANE_SRC.test(x)', 'false'], ['every option passes', "a[0] === '-' ? !/^(", "a[0] === '-' ? !/^(.*|"], ['a force passes', '!forced && dests.length', 'dests.length']].forEach(function (q, i) {
  var t = src.replace(q[1], function () { return q[2]; }), f = path.join(dir, i + '.js'); fs.writeFileSync(f, t); var w = wrong(f); ck('INJECTED ' + q[0] + ': noticed', t !== src && w.length > 0 && w.length < WANT.length, 'changed ' + (t !== src) + ', ' + w.length + ' wrong');
});
var lane = path.join(dir, 'lane'); fs.mkdirSync(lane); cp.spawnSync('git', ['init', '-q', lane]); ['symbolic-ref HEAD refs/heads/workbench', '-c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q --allow-empty -m t'].forEach(function (c) { cp.spawnSync('git', ['-C', lane].concat(c.split(' '))); });
var hd = ['git push origin HEAD:tmp/1.13', 'git push origin @:tmp/1.13', 'git push'].map(function (c) { return (/"permissionDecision":\s*"(\w+)"/.exec(cp.spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: lane, tool_input: { command: c } }), encoding: 'utf8' }).stdout) || [])[1]; }).join(' ');
ck('in the workbench tree HEAD under a tmp/ name is refused', hd === 'deny deny deny', hd);
fs.rmSync(dir, { recursive: true });
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
