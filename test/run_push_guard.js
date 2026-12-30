/*
 * run_push_guard.js — what tools/hook_guard_push_merge.js lets through, asks about and refuses.
 *
 * WHY (2026-12-30). The guard overrides the allowed list in .claude/settings.json, so it decides whether a
 * session stops at a prompt, and it had no test. An independent review found `git push origin :develop` (a delete),
 * a `-c` setting that sends a branch to main, and anything chained after a develop push all passing in silence.
 *
 * Every row pipes a real payload into the real hook. Nothing is pushed: the hook only reads text. Rows that depend
 * on the current branch name a throwaway repository, so the answer is the same in every lane.
 */
'use strict';
var cp = require('child_process'), path = require('path');
var HOOK = path.join(__dirname, '..', 'tools', 'hook_guard_push_merge.js');
var C = 'claude/some-branch-x1';
var ROWS = [
  // Must not stop the work.
  ['pass', 'git push origin ' + C],
  ['pass', 'git push -u origin ' + C],
  ['pass', 'git push -u origin ' + C + ' 2>&1 | tail -1'],
  ['pass', 'git push origin develop'],
  ['pass', 'git push -u origin develop'],
  ['pass', 'git push origin HEAD:develop 2>&1 | tail -2'],
  ['pass', 'timeout 100 git push origin develop'],
  ['pass', 'git status && git add a.md && git commit -aq -F msg.txt'],
  ['pass', 'git commit -m "say why git push origin main asks"'],
  // Must ask.
  ['ask', 'git push origin main'],
  ['ask', 'git push origin v1.12.2'],
  ['ask', 'git push origin feature-x'],
  ['ask', 'git push --force origin ' + C],
  ['ask', 'git push -uf origin ' + C],
  ['ask', 'git push origin +' + C],
  ['ask', 'git push origin :' + C],
  ['ask', 'git push origin --delete ' + C],
  ['ask', 'git push --tags origin ' + C],
  ['ask', 'git push origin ' + C + ' main'],
  ['ask', 'git push origin ' + C + ':main'],
  ['ask', 'git -c remote.origin.push=+refs/heads/' + C + ':refs/heads/main push origin ' + C],
  ['ask', 'git push origin ' + C + ' && git push origin main'],
  ['ask', 'git push origin :develop'],
  ['ask', 'git push -fu origin develop'],
  ['ask', 'git push --force-with-lease origin develop'],
  ['ask', 'git -c remote.origin.push=+refs/heads/develop:refs/heads/main push origin develop'],
  ['ask', 'git -c push.followTags=true push origin develop'],
  ['ask', 'git push origin develop && git push origin main'],
  ['ask', 'git --git-dir /x/.git push origin main'],
  ['ask', 'if true; then git push origin main; fi'],
  ['ask', 'if git push origin main; then :; fi'],
  ['ask', 'timeout 60 git push origin main'],
  ['ask', 'bash -lc "git push origin main"'],
  ['ask', '# don\'t stop here\ngit push origin main'],
  ['ask', 'git push \\\n origin main'],
  ['ask', 'gh pr merge 5 --merge'],
  // Must be refused.
  ['deny', 'git push origin workbench'],
  ['deny', 'git push origin backshop'],
  ['deny', 'git push --all origin'],
  ['deny', 'git push origin develop && git push origin workbench'],
  ['deny', 'git push origin ' + C + ' && git push origin backshop'],
  // A comment, a heredoc or a quoted `#` must not hide the push after it (review, 2026-12-30).
  ['ask', 'git commit -m "Fix the valve\n\n#975" && git push origin main'],
  ['deny', 'git commit -m "Fix the valve\n\n#975" && git push origin workbench'],
  ['ask', 'git status # don\'t stop\ngit push origin main'],
  ['ask', '# a comment ending in a backslash \\\ngit push origin main'],
  ['ask', 'cat > m.txt <<\'EOF\'\nIt doesn\'t trip\nEOF\ngit commit -F m.txt\ngit push origin main'],
  ['ask', 'git commit -m "$(cat <<\'EOF\'\nAn 8" pipe\nEOF\n)" && git push origin main'],
  ['ask', 'cat <<A <<B\nit\'s\nA\nit\'s\nB\ngit push origin main'],
  ['ask', 'bash <<EOF\ngit push origin main\nEOF'],
  ['ask', 'echo it\\\'s && git push origin main'],
  ['pass', 'git commit -aq -F - <<\'E\'\ngit push origin main asks, and it\'s right\nE'],
  ['pass', 'git commit -m "$(cat <<\'EOF\'\ngit push origin main asks\nEOF\n)" && git push origin develop'],
  ['pass', 'git push origin develop > /dev/null 2>&1'],
  ['pass', '(git push origin develop)'],
  ['deny', '(cd sub && git push origin workbench)'],
  ['ask', 'timeout -s KILL 60 git push origin main'],
  ['ask', 'git push -qd origin develop'],
  ['ask', 'git branch -f develop x'],
  ['ask', 'git update-ref refs/heads/develop x'],
  ['ask', 'gh api -X PUT repos/o/r/pulls/5/merge'],
  // A branch made or taken earlier in the same line is the one a bare push sends.
  ['ask', 'git checkout -b fix-x && git push -u origin HEAD', 'develop'],
  ['ask', 'git switch -c fix-x && git push', 'develop'],
  ['ask', 'git checkout main && git push', 'develop'],
  ['pass', 'git push', 'develop'],
  ['deny', 'git push', 'workbench'],
];
// Throwaway repositories, so the answer does not depend on the lane this runs in. `main` exists only as origin/main.
var fs = require('fs'), os = require('os'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'push-guard-'));
function sh(dir, args) { cp.execFileSync('git', args, { cwd: dir, stdio: 'ignore' }); }
['develop', 'workbench'].forEach(function (b) {
  var d = path.join(TMP, b); fs.mkdirSync(d);
  sh(d, ['init', '-q']); sh(d, ['checkout', '-q', '-b', b]);
  sh(d, ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'x']);
  sh(d, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
});
var failed = 0;
ROWS.forEach(function (r) {
  var p = cp.spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: r[2] ? path.join(TMP, r[2]) : undefined, tool_input: { command: r[1] } }), encoding: 'utf8' });
  var got = p.status !== 0 ? 'exit ' + p.status : 'pass';
  if (p.stdout.trim()) got = JSON.parse(p.stdout).hookSpecificOutput.permissionDecision;
  var ok = got === r[0];
  if (!ok) failed++;
  console.log((ok ? '  \u2713 ' : '  \u2717 ') + r[0] + (ok ? '' : ' expected, got ' + got) + '  ' + JSON.stringify(r[1]));
});
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\nPUSH GUARD: ' + (failed ? 'FAIL' : 'OK') + '  ' + ROWS.length + ' checks, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
