/* tools/docs_only.js: does a push change documents only? (OWNER DIRECTIVE, 2026-12-30: "Change as recommended", RULINGS.md)
 *
 *   node tools/docs_only.js <base> [head]            prints "docs" or "full" and why
 *   node tools/docs_only.js <base> [head] --check    the same, and on "docs" runs the document checks
 *
 * Used by hand before a push of develop, and by the `scope` job of .github/workflows/gates.yml.
 * DOCS means every changed file is a document in Blueprint/ that no simulator check reads, and in test/run_all.js nothing but the
 * baseline line of run_hardrules.js, which counts rulings. ANYTHING ELSE, OR ANY DOUBT, IS "full": no base, a rewritten history, an empty diff, git failing.
 * A document some runner reads for its CONTENT is not on the list: CONTEXT.md (run_contract, run_pwr2_true_state), PLANT_DATA.md and
 * any other with a manual-record marker (tools/manual_tables.js), Blueprint/manual_record/
 * (run_manual_rev), manual_new_board.txt (run_manual_new_board, run_board_words). Add one to READ when a runner starts to read it. */
'use strict';
var cp = require('child_process'), path = require('path'), ROOT = path.join(__dirname, '..');
var CHECKS = ['run_doc_budget', 'run_hardrules', 'run_session_labels'];
var DOC = /^Blueprint\/(?:nss_manual\/)?[^\/]+\.(?:md|png)$/, READ = ['Blueprint/CONTEXT.md', 'Blueprint/PLANT_DATA.md'], BASE = 'test/run_all.js';
/* the ruling count line: the entry itself, then nothing but comments and one comma */
function countLine(l) {
  var m = /^  'run_hardrules\.js':\s+\{ code: 0, score: '\d+checks 0failed' \}(.*)$/.exec(l);
  return !!m && m[1].replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '').trim() === ',';
}

/* files: changed paths. baseDiff: the -U0 diff of test/run_all.js. Pure, so test/run_ci_shards.js can feed it cases. */
function classify(files, baseDiff) {
  if (!files || !files.length) return { mode: 'full', why: 'no changed file found' };
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    if (f === BASE) {
      var d = String(baseDiff || ''), at = d.indexOf('\n@@ ');   /* from the first hunk on, so an added line that looks like a file header still counts */
      var ch = at < 0 ? [] : d.slice(at + 1).split('\n').filter(function (l) { return /^[+-]/.test(l); });
      if (ch.length !== 2 || ch[0][0] !== '-' || ch[1][0] !== '+' || !ch.every(function (l) { return countLine(l.slice(1)); }))
        return { mode: 'full', why: BASE + ' changes more than the ruling count' };
    } else if (READ.indexOf(f) >= 0) return { mode: 'full', why: f + ' is read by a simulator check' };
    else if (!DOC.test(f)) return { mode: 'full', why: f };
  }
  return { mode: 'docs', why: files.length + ' file(s), documents only' };
}
function git(a, root) { return cp.execFileSync('git', a, { cwd: root || ROOT, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); }
/* the manual checks read any document of Blueprint/ with this marker near its top (tools/manual_tables.js), before or after the push */
function isRecord(rev, f, root) {
  var t; try { t = git(['show', rev + ':' + f], root); } catch (e) { return false; }   /* not there at that revision */
  return t.split('\n').slice(0, 12).some(function (l) { return l.trim() === '<!-- manual-record -->'; });
}
function scope(base, head, root) {
  if (!base || /^0+$/.test(base) || /^-/.test(base) || /^-/.test(head)) return { mode: 'full', why: 'no base to compare with' };
  try {
    git(['merge-base', '--is-ancestor', base, head], root);
    /* --no-renames: a file moved INTO Blueprint/ must show the path it left */
    var files = git(['diff', '--name-only', '--no-renames', '-z', base, head], root).split('\0').filter(Boolean);
    var rec = files.filter(function (f) { return /\.md$/.test(f) && (isRecord(base, f, root) || isRecord(head, f, root)); });
    if (rec.length) return { mode: 'full', why: rec[0] + ' is read by the manual checks' };
    return classify(files, files.indexOf(BASE) >= 0 ? git(['diff', '-U0', '--no-color', '--no-ext-diff', base, head, '--', BASE], root) : '');
  } catch (e) { return { mode: 'full', why: 'git could not compare ' + base + ' with ' + head }; }
}
module.exports = { classify: classify, scope: scope, CHECKS: CHECKS, READ: READ };

if (require.main === module) {
  var a = process.argv.slice(2), run = a.indexOf('--check') >= 0, p = a.filter(function (x) { return x !== '--check'; });
  var r = scope(p[0], p[1] || 'HEAD');
  console.log(r.mode + '\n' + r.why);
  if (run && r.mode === 'docs')
    process.exit(cp.spawnSync(process.execPath, [path.join(ROOT, 'test', 'run_all.js'), '--only', CHECKS.join(',')], { cwd: ROOT, stdio: 'inherit' }).status === 0 ? 0 : 1);
}
