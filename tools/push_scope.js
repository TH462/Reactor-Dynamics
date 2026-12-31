/* tools/push_scope.js: does a push touch the simulator? (OWNER DIRECTIVES, 2026-12-30, RULINGS.md: documents first, then "It shouldn't tests the sls-100 if we didn't touch it.")
 *
 *   node tools/push_scope.js <base> [head]            prints "light" or "full", then why, then the checks
 *   node tools/push_scope.js <base> [head] --check    the same, and on "light" runs those checks
 * On "full" a third line may say "without NS Savannah": the push touches nothing her tests read, so run_all takes --skip-ship
 * ("if a push doesn't touch the Savannah it shouldn't test it").
 *
 * Used by hand before a push of develop, and by the `scope` job of .github/workflows/gates.yml.
 * LIGHT means every changed file is on one of the three lists below: documents, the NS Savannah's own code, or this gate itself.
 * In test/run_all.js only baseline lines of their checks may change. ANYTHING ELSE, OR ANY DOUBT, IS "full": no base, a rewritten
 * history, an empty diff, git failing. The Savannah's lists hold only files no SLS-100 page or check loads: when the shell starts to
 * load engines/nss/, that change is in ui/ and so is full; from then on ask again whether a Savannah file can break the other plant.
 * A document some runner reads for its CONTENT is on READ: CONTEXT.md (run_contract, run_pwr2_true_state), PLANT_DATA.md and any other
 * with a manual-record marker (tools/manual_tables.js), Blueprint/manual_record/ (run_manual_rev), manual_new_board.txt
 * (run_manual_new_board, run_board_words). Add one when a runner starts to read it. */
'use strict';
var cp = require('child_process'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var CHECKS = ['run_doc_budget', 'run_hardrules', 'run_session_labels'], BASE = 'test/run_all.js';
var DOC = /^(?:Blueprint\/(?:nss_manual\/)?[^\/]+\.(?:md|png)|CLAUDE\.md|\.claude\/(?:skills|agents)\/.+\.md)$/;
var READ = ['Blueprint/CONTEXT.md', 'Blueprint/PLANT_DATA.md'];
var SHIP = /^(?:engines\/nss\/nss_\w+\.js|test\/run_nss_\w+\.js|tools\/nss_\w+\.(?:js|py|swift))$/;
var GATE = ['tools/push_scope.js', 'test/run_ci_shards.js', '.github/workflows/gates.yml'];
/* a baseline line of a light check: the entry itself, then nothing but comments and one comma */
function baseLine(l) {
  var m = /^  'run_(?:hardrules|ci_shards|nss_\w+)\.js':\s*\{ code: 0, score: '\d+checks 0failed'(?:, secs: \d+)? \}(.*)$/.exec(l);
  return !!m && m[1].replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '').trim() === ',';
}

/* files: changed paths. baseDiff: the -U0 diff of test/run_all.js. Pure, so test/run_ci_shards.js can feed it cases. */
function classify(files, baseDiff) {
  if (!files || !files.length) return { mode: 'full', why: 'no changed file found' };
  var ship = false, gate = false;
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    if (f === BASE) {
      var d = String(baseDiff || ''), at = d.indexOf('\n@@ ');   /* from the first hunk on, so an added line that looks like a file header still counts */
      var ch = at < 0 ? [] : d.slice(at + 1).split('\n').filter(function (l) { return /^[+-]/.test(l); });
      if (!ch.length || !ch.every(function (l) { return baseLine(l.slice(1)); }))
        return { mode: 'full', why: BASE + ' changes more than the baselines of the light checks' };
      /* a changed count runs the check it belongs to */
      ch.forEach(function (l) { if (/^.  'run_nss_/.test(l)) ship = true; if (/^.  'run_ci_shards/.test(l)) gate = true; });
    } else if (READ.indexOf(f) >= 0) return { mode: 'full', why: f + ' is read by a simulator check' };
    else if (SHIP.test(f)) ship = true;
    else if (GATE.indexOf(f) >= 0) gate = true;
    else if (!DOC.test(f)) return { mode: 'full', why: f };
  }
  return { mode: 'light', why: files.length + ' file(s): documents' + (ship ? ', NS Savannah code' : '') + (gate ? ', this gate' : ''), ship: ship, gate: gate };
}
/* Does a FULL push touch the Savannah? Yes for her own files, this gate, the suite's own code, and whatever her tests read. That last
 * list is worked out from her tests' text, never kept by hand, and errs wide: a PWR module counts as soon as its name is in one of them. */
function shipReads(root) {
  root = root || ROOT;
  var dir = path.join(root, 'test'), t = fs.readdirSync(dir).filter(function (f) { return /^(?:run|verify)_nss_\w+\.js$/.test(f); })
    .map(function (f) { return fs.readFileSync(path.join(dir, f), 'utf8'); }).join('\n'), out = [];
  ['engines/pwr2', 'engines', 'test', 'tools', 'layers', 'layers/control', 'ui', 'scenarios'].forEach(function (d) {
    var p = path.join(root, d); if (!fs.existsSync(p)) return;
    fs.readdirSync(p).forEach(function (f) {
      var n = /^(\w+)\.js$/.exec(f); if (!n || /^(?:run|verify)_/.test(f)) return;
      var short = n[1].replace(/^pwr2_/, '');
      if (new RegExp('\\b' + n[1] + '\\b').test(t) || (short !== n[1] && new RegExp("['\"]" + short + "['\"]").test(t))) out.push(d + '/' + f);
    });
  });
  return out;
}
function touchesShip(files, baseDiff, root) {
  var reads = shipReads(root);
  return files.some(function (f) {
    if (/(?:^|[\/_])nss_/.test(f) || GATE.indexOf(f) >= 0 || reads.indexOf(f) >= 0) return true;
    if (f !== BASE) return false;
    var d = String(baseDiff || ''), at = d.indexOf('\n@@ ');
    return at < 0 || d.slice(at + 1).split('\n').filter(function (l) { return /^[+-]/.test(l); }).some(function (l) {
      return /_nss_/.test(l) || !/^.(?:\s*$|\s*\/\/|  '(?:run|verify)_\w+\.js':\s*\{)/.test(l); });
  });
}
/* the checks of a light push; the Savannah's runners are found, never listed, so a new one cannot be forgotten */
function checks(r, root) {
  var c = CHECKS.slice();
  if (r.gate) c.push('run_ci_shards');
  if (r.ship) c = c.concat(['run_portable', 'run_site_build'], fs.readdirSync(path.join(root || ROOT, 'test')).filter(function (f) { return /^run_nss_\w+\.js$/.test(f); }).map(function (f) { return f.slice(0, -3); }).sort());
  return c;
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
    /* --no-renames: a file moved INTO a light folder must show the path it left */
    var files = git(['diff', '--name-only', '--no-renames', '-z', base, head], root).split('\0').filter(Boolean);
    var rec = files.filter(function (f) { return /\.md$/.test(f) && (isRecord(base, f, root) || isRecord(head, f, root)); });
    if (rec.length) return { mode: 'full', why: rec[0] + ' is read by the manual checks' };
    var bd = files.indexOf(BASE) >= 0 ? git(['diff', '-U0', '--no-color', '--no-ext-diff', base, head, '--', BASE], root) : '', r = classify(files, bd);
    if (r.mode === 'full' && files.length) r.skipShip = !touchesShip(files, bd, root);
    return r;
  } catch (e) { return { mode: 'full', why: 'git could not compare ' + base + ' with ' + head }; }
}
module.exports = { classify: classify, touchesShip: touchesShip, shipReads: shipReads, scope: scope, checks: checks, CHECKS: CHECKS, READ: READ };

if (require.main === module) {
  var a = process.argv.slice(2), run = a.indexOf('--check') >= 0, p = a.filter(function (x) { return x !== '--check'; });
  var r = scope(p[0], p[1] || 'HEAD'), list = r.mode === 'light' ? checks(r) : [];
  console.log(r.mode + '\n' + r.why + (list.length ? '\n' + list.join(' ') : '') + (r.skipShip ? '\nwithout NS Savannah' : ''));
  if (run && r.mode === 'light')
    process.exit(cp.spawnSync(process.execPath, [path.join(ROOT, 'test', 'run_all.js'), '--only', list.join(',')], { cwd: ROOT, stdio: 'inherit' }).status === 0 ? 0 : 1);
}
