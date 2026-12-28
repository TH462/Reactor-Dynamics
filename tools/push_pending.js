#!/usr/bin/env node
/*
 * push_pending.js — upload the dashboard's Pending page content (worker/src/pending.js).
 *
 *   node tools/push_pending.js <folder> [--dry-run]
 *
 * The folder lives OUTSIDE any git tree (this repo is public) and holds:
 *
 *   index.json     { "waiting": [ { "id", "title", "decide", "options": [..], "pick", "default",
 *                                   "report": "<report id>" (optional) } ],
 *                    "reports": [ { "id", "title", "date": "YYYY-MM-DD",
 *                                   "status": "planned" | "waiting on you" | "being built" | "live" } ] }
 *   <id>.md        one per report; pictures as ![what it shows](img/<name>)
 *   img/<name>     png, jpg, jpeg, gif or webp; lower-case names
 *
 * Ids are a-z, 0-9, "-" and "_". Keep a waiting item's id the same between uploads: the owner's
 * notes are filed under it.
 *
 * --dry-run validates, lists what would be uploaded and runs no wrangler command.
 * A real run also reads the live index.json to say which reports are added or removed.
 * It uploads index.json LAST, so the page never lists a report that is not there yet.
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');

var ROOT = path.join(__dirname, '..');
var BUCKET = 'reactor-dynamics-bundles';
var MAX = 2 * 1024 * 1024;
// The same allow-lists as worker/src/pending.js; test/run_pending.js holds them together.
var REPORT_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
var IMG_NAME = /^[a-z0-9_-][a-z0-9._-]{0,99}\.(png|jpg|jpeg|gif|webp)$/;
var STATUSES = ['planned', 'waiting on you', 'being built', 'live'];
var TYPES = { json: 'application/json', md: 'text/markdown; charset=utf-8', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

function gitTreeOf(dir) {
  for (var d = fs.realpathSync(dir); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    if (path.dirname(d) === d) return null;
  }
}

/* Returns { errors, files: [{ key, file, size }], index }. Nothing is uploaded on any error. */
function validate(folder) {
  var errors = [], files = [], seen = {};
  var out = { errors: errors, files: files, index: null };
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    errors.push('not a folder: ' + folder); return out;
  }
  var tree = gitTreeOf(folder);
  if (tree) { errors.push('refused: the folder is inside the git tree ' + tree); return out; }

  function add(rel) {
    if (seen[rel]) return true;
    var file = path.join(folder, rel);
    var st;
    try { st = fs.lstatSync(file); } catch (e) { errors.push('missing file: ' + rel); return false; }
    if (!st.isFile()) { errors.push('not a regular file: ' + rel); return false; }
    if (st.size >= MAX) { errors.push('2 MB or larger: ' + rel); return false; }
    seen[rel] = true;
    files.push({ key: 'pending/' + rel, file: path.resolve(file), size: st.size });
    return true;
  }

  if (!add('index.json')) return out;
  var index;
  try { index = JSON.parse(fs.readFileSync(path.join(folder, 'index.json'), 'utf8')); }
  catch (e) { errors.push('index.json is not JSON: ' + e.message); return out; }
  if (!index || !Array.isArray(index.waiting) || !Array.isArray(index.reports)) {
    errors.push('index.json needs a "waiting" list and a "reports" list'); return out;
  }
  out.index = index;
  var indexEntry = files.pop();      // goes back on last

  function checkId(x, where, taken) {
    if (!x || typeof x.id !== 'string' || !REPORT_ID.test(x.id)) { errors.push(where + ': bad or missing id'); return false; }
    if (taken[x.id]) errors.push(where + ': duplicate id ' + x.id);
    taken[x.id] = true;
    return true;
  }
  var ids = {}, itemIds = {};
  index.reports.forEach(function (r, i) {
    var where = 'reports[' + i + ']';
    if (!checkId(r, where, ids)) return;
    if (!r.title) errors.push(where + ': no title');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) errors.push(where + ': date must be YYYY-MM-DD');
    if (STATUSES.indexOf(r.status) === -1) errors.push(where + ': status must be one of ' + STATUSES.join(' / '));
    if (!add(r.id + '.md')) return;
    var text = fs.readFileSync(path.join(folder, r.id + '.md'), 'utf8');
    var re = /!\[[^\[\]]*\]\(([^)]*)\)/g, m;
    while ((m = re.exec(text))) {
      var name = m[1].indexOf('img/') === 0 ? m[1].slice(4) : '';
      if (!IMG_NAME.test(name)) errors.push(r.id + '.md: image must be img/<lower-case name>.<png|jpg|jpeg|gif|webp>, got ' + m[1]);
      else add('img/' + name);
    }
  });
  index.waiting.forEach(function (w, i) {
    var where = 'waiting[' + i + ']';
    if (!checkId(w, where, itemIds)) return;
    ['title', 'decide', 'pick', 'default'].forEach(function (k) {
      if (typeof w[k] !== 'string' || !w[k]) errors.push(where + ': no ' + k);
    });
    if (!Array.isArray(w.options) || !w.options.length) errors.push(where + ': no options');
    if (w.report !== undefined && !ids[w.report]) errors.push(where + ': report ' + w.report + ' is not in "reports"');
  });
  files.push(indexEntry);
  return out;
}

function wrangler(args) {
  var env = Object.assign({}, process.env);
  delete env.CLOUDFLARE_API_TOKEN;     // worker/README.md: that token cannot touch the Worker's storage
  return cp.spawnSync('npx', ['wrangler'].concat(args, ['--remote', '--config', path.join(ROOT, 'worker', 'wrangler.toml')]),
    { env: env, cwd: os.tmpdir(), encoding: 'utf8', shell: process.platform === 'win32' });
}

function liveReportIds() {
  var r = wrangler(['r2', 'object', 'get', BUCKET + '/pending/index.json', '--pipe']);
  if (r.status !== 0) return null;
  try { return JSON.parse(r.stdout).reports.map(function (x) { return x.id; }); } catch (e) { return null; }
}

function main(argv) {
  var dry = argv.indexOf('--dry-run') !== -1;
  var folder = argv.filter(function (a) { return a.slice(0, 2) !== '--'; })[0];
  if (!folder) { console.error('usage: node tools/push_pending.js <folder> [--dry-run]'); return 2; }
  var v = validate(folder);
  if (v.errors.length) {
    v.errors.forEach(function (e) { console.error('ERROR  ' + e); });
    console.error('Nothing uploaded.');
    return 1;
  }
  console.log(v.index.waiting.length + ' waiting on the owner, ' + v.index.reports.length + ' reports');
  v.files.forEach(function (f) { console.log((dry ? 'would upload  ' : 'upload        ') + f.key + '  (' + f.size + ' bytes)'); });
  if (dry) { console.log('Dry run: no wrangler command run.'); return 0; }

  var before = liveReportIds();
  if (!before) console.log('No readable live index.json (first upload?).');
  else {
    var now = v.index.reports.map(function (x) { return x.id; });
    console.log('added:   ' + (now.filter(function (i) { return before.indexOf(i) === -1; }).join(', ') || 'none'));
    console.log('removed: ' + (before.filter(function (i) { return now.indexOf(i) === -1; }).join(', ') || 'none')
      + '  (their files stay in the bucket, unlisted)');
  }
  for (var k = 0; k < v.files.length; k++) {
    var f = v.files[k];
    var r = wrangler(['r2', 'object', 'put', BUCKET + '/' + f.key, '--file', f.file,
      '--content-type', TYPES[f.key.slice(f.key.lastIndexOf('.') + 1)]]);
    if (r.status !== 0) {
      console.error('FAILED  ' + f.key + '\n' + (r.stderr || r.stdout || String(r.error)));
      return 1;
    }
    console.log('ok  ' + f.key);
  }
  return 0;
}

module.exports = { validate: validate, wrangler: wrangler, REPORT_ID: REPORT_ID, IMG_NAME: IMG_NAME, STATUSES: STATUSES };
if (require.main === module) process.exit(main(process.argv.slice(2)));
