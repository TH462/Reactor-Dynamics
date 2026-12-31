/* tools/record_loads.js: which repository files does each runner load? Writes test/runner_loads.json, which tools/push_scope.js reads to
 * choose the tests of an everyday push (OWNER RULING, 2026-12-30, RULINGS.md). MEASURED by running, never written by hand.
 *
 *   node tools/record_loads.js [--only a,b] [--jobs=12] [--browser-jobs=6]   run the runners and record them (all: over an hour)
 *   node tools/record_loads.js --log <run-id | file>                         take over the LOADS lines a nightly run printed
 *
 * Only a runner at its baseline is recorded: one that stopped early loaded less than it needs, and keeps its old entry.
 * A file it read last time and not this time is dropped, except with --log, which only adds.
 * FORMAT: `sets` are groups of files that always occur together, so one engine module is written once and not 200 times. */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
var ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'test', 'runner_loads.json');

function tracked(root) { return cp.execFileSync('git', ['ls-files', '-z'], { cwd: root || ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean); }
/* { runner: { files: [..], dirs: [..] } } */
function unpack(json) {
  var o = {}, j = typeof json === 'string' ? JSON.parse(json) : json;
  Object.keys(j.runners).forEach(function (r) {
    var e = j.runners[r], f = (e.files || []).slice();
    (e.sets || []).forEach(function (s) { if (!j.sets[s]) throw new Error('no set ' + s); f = f.concat(j.sets[s]); });
    o[r] = { files: f.sort(), dirs: e.dirs || [] };
  });
  return o;
}
/* files with exactly the same readers form a set, when that saves space */
function pack(rec) {
  var readers = {}, names = Object.keys(rec).sort();
  names.forEach(function (r) { rec[r].files.forEach(function (f) { (readers[f] = readers[f] || []).push(r); }); });
  var by = {}; Object.keys(readers).sort().forEach(function (f) { var k = readers[f].join(); (by[k] = by[k] || []).push(f); });
  var sets = {}, of = {};
  Object.keys(by).sort(function (a, b) { return by[a][0] < by[b][0] ? -1 : 1; }).forEach(function (k) {
    var fs_ = by[k], rs = k.split(','); if (fs_.length < 2 || rs.length < 2) return;
    var n = fs_[0]; sets[n] = fs_; rs.forEach(function (r) { (of[r] = of[r] || []).push(n); });
  });
  var inSet = {}; Object.keys(sets).forEach(function (n) { sets[n].forEach(function (f) { inSet[f] = 1; }); });
  var runners = {};
  names.forEach(function (r) { runners[r] = { sets: of[r] || [], files: rec[r].files.filter(function (f) { return !inSet[f]; }).sort(), dirs: rec[r].dirs.slice().sort() }; });
  return { note: 'Written by tools/record_loads.js from real runs; never edit by hand. sets: files with the same readers, named after the first.', sets: sets, runners: runners };
}
function write(rec) {
  var j = pack(rec), l = ['{', '"note": ' + JSON.stringify(j.note) + ',', '"sets": {'];
  var rows = function (o) { var k = Object.keys(o); k.forEach(function (n, i) { l.push(JSON.stringify(n) + ': ' + JSON.stringify(o[n]) + (i < k.length - 1 ? ',' : '')); }); };
  rows(j.sets); l.push('},', '"runners": {'); rows(j.runners); l.push('}', '}');
  fs.writeFileSync(OUT, l.join('\n') + '\n');
}
function readRecord(file) { try { return unpack(fs.readFileSync(file || OUT, 'utf8')); } catch (e) { return {}; } }
/* the lines of the hook -> tracked files and directories */
function parse(text, known) {
  var f = {}, d = {}, x = {};
  text.split('\n').forEach(function (l) {
    var p = l.slice(2);
    if (l[0] === 'F' && known[p]) f[p] = 1; else if (l[0] === 'D') d[p] = 1; else if (l[0] === 'X') x[p] = 1;
  });
  return { files: Object.keys(f).sort(), dirs: Object.keys(d).sort(), other: Object.keys(x) };
}
function knownFiles() { var k = {}; tracked().forEach(function (f) { k[f] = 1; }); return k; }
var CACHE = null;
/* what a runner loaded that its record does not name; a runner without any record is missing all of it */
function missing(runner, linesFile) {
  CACHE = CACHE || { known: knownFiles(), rec: readRecord() };
  var t; try { t = fs.readFileSync(linesFile, 'utf8'); } catch (e) { return ['test/' + runner]; }   /* the hook wrote nothing: not a pass */
  var has = {}; ((CACHE.rec[runner] || {}).files || []).forEach(function (f) { has[f] = 1; });
  return parse(t, CACHE.known).files.filter(function (f) { return !has[f]; });
}
/* the runners a run_all log shows at baseline; a long name runs into its score, without a space */
function passed(log) {
  var ok = {}; log.replace(/\x1b\[[0-9;]*m/g, '').split('\n').forEach(function (l) { var m = /^ {2}PASS\s+(\w+\.js)/.exec(l); if (m) ok[m[1]] = 1; });
  return ok;
}
module.exports = { passed: passed, unpack: unpack, pack: pack, parse: parse, missing: missing, readRecord: readRecord, OUT: OUT };

if (require.main === module) {
  var argv = process.argv.slice(2), val = function (n) { var a = argv.filter(function (x) { return x.indexOf(n + '=') === 0; })[0]; if (a) return a.slice(n.length + 1); var i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  var rec = readRecord(), known = knownFiles(), all = fs.readdirSync(path.join(ROOT, 'test')).filter(function (f) { return /^(run|verify)_.*\.js$/.test(f) && f !== 'run_all.js'; }).sort();
  Object.keys(rec).forEach(function (r) { if (all.indexOf(r) < 0) delete rec[r]; });
  if (val('--log')) {
    var src = val('--log'), log = /^\d+$/.test(src) ? cp.execFileSync('gh', ['run', 'view', src, '--log'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30 }) : fs.readFileSync(src, 'utf8'), n = 0;
    log.split('\n').forEach(function (l) {
      var m = /\bLOADS ((?:run|verify)_\w+\.js) (.+?)\s*$/.exec(l); if (!m || all.indexOf(m[1]) < 0) return;
      var e = rec[m[1]] = rec[m[1]] || { files: [], dirs: [] };
      m[2].split(' ').forEach(function (f) { if (known[f] && e.files.indexOf(f) < 0) { e.files.push(f); n++; } });
    });
    write(rec); console.log(n + ' file(s) added from ' + src); process.exit(0);
  }
  var only = val('--only'), pick = all.filter(function (f) { return !only || only.split(',').some(function (o) { return f.indexOf(o) >= 0; }); });
  var dir = val('--dir') || fs.mkdtempSync(path.join(os.tmpdir(), 'rd_loads_')), browser = function (f) { return /playwright/.test(fs.readFileSync(path.join(ROOT, 'test', f), 'utf8')) && f !== 'run_ci_shards.js'; };
  var bad = [], took = 0;
  [[pick.filter(function (f) { return !browser(f); }), +val('--jobs') || 12], [pick.filter(browser), +val('--browser-jobs') || 6]].forEach(function (g) {
    if (!g[0].length) return;
    g[0].forEach(function (f) { try { fs.unlinkSync(path.join(dir, f + '.txt')); } catch (e) { /* none */ } });
    var log = path.join(dir, 'run' + g[1] + '.log'), fd = fs.openSync(log, 'w');
    cp.spawnSync(process.execPath, [path.join(ROOT, 'test', 'run_all.js'), '--tests=' + g[0].join(','), '--jobs=' + g[1]], { cwd: ROOT, stdio: ['ignore', fd, fd], env: Object.assign({}, process.env, { RD_LOADS_DIR: dir, RD_LOADS: '' }) });
    fs.closeSync(fd);
    var ok = passed(fs.readFileSync(log, 'utf8'));
    g[0].forEach(function (f) {
      if (!ok[f]) { bad.push(f); return; }
      var p = parse(fs.readFileSync(path.join(dir, f + '.txt'), 'utf8'), known);
      rec[f] = { files: p.files, dirs: p.dirs }; took++;
      p.other = p.other.filter(function (x) { return !/ms-playwright/.test(x); });   /* the browser: its pages are recorded */
      if (p.other.length) console.log(f + ' also starts: ' + p.other.slice(0, 4).join(' | ').slice(0, 260));
    });
    write(rec);
  });
  console.log(took + ' runner(s) recorded, logs in ' + dir + (bad.length ? '\nNOT recorded, not at baseline: ' + bad.join(' ') : ''));
  process.exit(bad.length ? 1 : 0);
}
