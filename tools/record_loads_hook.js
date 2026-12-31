/* tools/record_loads_hook.js: writes down which repository files a runner loads. Preloaded into every Node process of a runner
 * (NODE_OPTIONS --require) by test/run_all.js when RD_LOADS_DIR or RD_LOADS=check is set; tools/record_loads.js turns the lines into
 * test/runner_loads.json. One line per path, written the moment it is first seen, so a killed child loses nothing:
 *   F <file>   read, required, copied or asked for (existsSync, statSync)
 *   D <dir>    listed, or copied whole
 *   X <words>  a program that is not Node, whose own reading this hook cannot see
 * Pages: every request of every page Playwright opens. A page served over http is read by the runner's own server, so by fs above.
 * It only watches: each call goes on to the original with the same arguments. */
'use strict';
var OUT = process.env.RD_LOADS_OUT;
if (OUT) (function () {
  var fs = require('fs'), path = require('path'), url = require('url'), cp = require('child_process'), Module = require('module');
  var ROOT = path.join(__dirname, '..') + path.sep, append = fs.appendFileSync, seen = Object.create(null);
  var real = { statSync: fs.statSync, readdirSync: fs.readdirSync };
  function put(kind, p) {
    try {
      if (p instanceof URL) p = url.fileURLToPath(p);
      if (Buffer.isBuffer(p)) p = String(p);
      if (typeof p !== 'string' || !p) return;
      if (/^file:/.test(p)) p = url.fileURLToPath(p.replace(/[?#].*$/, ''));
      p = path.resolve(p);
      if (p + path.sep === ROOT) p = ROOT;
      if (p.indexOf(ROOT) !== 0) return;
      p = p.slice(ROOT.length).split(path.sep).join('/') || '.';
      if (/^(?:node_modules|\.git)(?:\/|$)/.test(p)) return;
      var line = kind + ' ' + p; if (seen[line]) return; seen[line] = 1;
      append(OUT, line + '\n');
    } catch (e) { /* watching must never fail a runner */ }
  }
  function whole(p) {   /* a copied or recursively listed directory */
    try {
      if (!real.statSync(p).isDirectory()) return put('F', p);
      put('D', p);
      real.readdirSync(p, { withFileTypes: true }).forEach(function (e) {
        if (e.name === 'node_modules' || e.name === '.git') return;
        if (e.isDirectory()) whole(path.join(p, e.name)); else put('F', path.join(p, e.name));
      });
    } catch (e) { /* not there */ }
  }
  function wrap(o, name, before) {
    var f = o[name]; if (typeof f !== 'function') return;
    var w = function () { before.apply(null, arguments); return f.apply(this, arguments); };
    Object.keys(f).forEach(function (k) { w[k] = f[k]; });
    Object.getOwnPropertySymbols(f).forEach(function (k) { Object.defineProperty(w, k, Object.getOwnPropertyDescriptor(f, k)); });   /* util.promisify(exec) keeps its own form */
    try { o[name] = w; } catch (e) { /* read only */ }
  }
  var file = function (p) { put('F', p); };
  var present = function (p) { try { if (real.statSync(p).isFile()) put('F', p); } catch (e) { /* absent */ } };
  var dir = function (p, o) { if (o && o.recursive) whole(p); else put('D', p); };
  ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream', 'copyFileSync', 'copyFile'].forEach(function (n) { wrap(fs, n, file); });
  ['existsSync', 'exists', 'statSync', 'stat', 'lstatSync', 'lstat', 'accessSync', 'access'].forEach(function (n) { wrap(fs, n, present); });
  ['readdirSync', 'readdir', 'opendirSync', 'opendir'].forEach(function (n) { wrap(fs, n, dir); });
  ['cpSync', 'cp'].forEach(function (n) { wrap(fs, n, whole); });
  ['readFile', 'open', 'copyFile'].forEach(function (n) { wrap(fs.promises, n, file); });
  ['stat', 'lstat', 'access'].forEach(function (n) { wrap(fs.promises, n, present); });
  ['readdir', 'opendir'].forEach(function (n) { wrap(fs.promises, n, dir); });
  wrap(fs.promises, 'cp', whole);
  if (process.argv[1]) put('F', process.argv[1]);

  /* children: a runner that builds its own environment still hands the hook on */
  ['spawn', 'spawnSync', 'fork', 'execFile', 'execFileSync', 'exec', 'execSync'].forEach(function (n) {
    var f = cp[n]; wrap(cp, n, function (cmd, args) {
      var a = Array.isArray(args) ? args : [], node = n === 'fork' || cmd === process.execPath || /(?:^|\/)node$/.test(String(cmd));
      if (!node) {
        try { append(OUT, 'X ' + [cmd].concat(a).join(' ').replace(/\s+/g, ' ').slice(0, 200) + '\n'); } catch (e) { /* only a note */ }
        a.concat(String(cmd).split(/\s+/)).forEach(function (x) { if (typeof x === 'string' && x.length < 400) present(path.resolve(String(x))); });
      }
      for (var i = 1; i < arguments.length; i++) {
        var o = arguments[i];
        if (o && typeof o === 'object' && !Array.isArray(o) && o.env && !o.env.RD_LOADS_OUT) o.env = Object.assign({}, o.env, { RD_LOADS_OUT: OUT, NODE_OPTIONS: process.env.NODE_OPTIONS });
      }
    }); void f;
  });

  /* modules, and the pages of a browser */
  var load = Module._load, dressed = new WeakSet();
  function page(ctx) { if (ctx && ctx.on && !dressed.has(ctx)) { dressed.add(ctx); ctx.on('request', function (r) { try { var u = r.url(); if (/^file:/.test(u)) put('F', u); } catch (e) { /* closed */ } }); } return ctx; }
  function browser(b) {
    if (!b || dressed.has(b)) return b; dressed.add(b);
    ['newContext', 'newPage'].forEach(function (n) { var f = b[n]; b[n] = async function () { var x = await f.apply(b, arguments); page(n === 'newPage' ? x.context() : x); return x; }; });
    return b;
  }
  Module._load = function (req, parent) {
    var m = load.apply(this, arguments);
    try { var at = Module._resolveFilename(req, parent); if (path.isAbsolute(at)) put('F', at); } catch (e) { /* a built-in */ }
    if (/^playwright(?:-core)?$/.test(req) || /[\/\\]playwright(?:-core)?$/.test(req)) ['chromium', 'webkit', 'firefox'].forEach(function (k) {
      var t = m[k]; if (!t || dressed.has(t)) return; dressed.add(t);
      var l = t.launch, p = t.launchPersistentContext;
      t.launch = async function () { return browser(await l.apply(t, arguments)); };
      t.launchPersistentContext = async function () { return page(await p.apply(t, arguments)); };
    });
    return m;
  };
})();
