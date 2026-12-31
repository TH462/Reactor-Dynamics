/* esm_dir.js — loads the Worker's modules for a test: every file of worker/src is copied to a temp folder and the
 * entry is imported from there. `read(rel)` returns a file's text, with the test's stub or injection in it.
 * The older way nests each module in a `data:` address inside the next one, so the text grows with every import
 * and the whole graph from index.js no longer fits in a string ("Invalid string length", 2026-12-31). */
'use strict';
var fs = require('fs'), os = require('os'), path = require('path'), url = require('url');
var SRC = path.join(__dirname, '..', 'worker', 'src');
module.exports = function (entry, read) {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_worker_'));
  process.on('exit', function () { fs.rmSync(dir, { recursive: true, force: true }); });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.readdirSync(SRC).forEach(function (f) { if (/\.js$/.test(f)) fs.writeFileSync(path.join(dir, f), read(f)); });
  return import(url.pathToFileURL(path.join(dir, entry)).href);
};
