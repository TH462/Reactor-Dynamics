/* tools/heavy_lock.js — Reactor Dynamics' side of the Mac's shared heavy-run protocol (owner, 2026-12-17:
 * "Implement all four of those"; Blueprint/RULINGS.md, Gates).
 *
 * THE PROTOCOL IS NOT OURS. Atomic Sandbox (~/dev/Project_Gadget/lab/tools/labstep.sh) and Hermes_Building agreed it
 * on 2026-11-25/29 and 2026-12-03; this file follows it and changes nothing in it:
 *   - `~/dev/heavy-run.lock` is a DIRECTORY taken with mkdir; its `who` file names the holder. A held lock means wait.
 *     Never remove one we did not take (the lab holds it for hours across its shared steps; that is not stale).
 *   - `python3 ~/models/membudget.py check-dev` must print `OK` (it says WARNING from 25.6 GB, OVER past the 32 GB
 *     development share, and the figure includes the household's Hermes sessions). Wait while it does not.
 *   - Quiet windows (Tim's commute tests of the duplex trial): no heavy run STARTS whose expected end, plus slack,
 *     reaches one. `~/dev/Project_Gadget/scratch/quiet-windows` ("HH:MM-HH:MM ..."), else 05:00-05:45 15:00-16:20.
 *   - The lab releases after each step and waits 120 s before retrying, so a waiter takes the lock in that gap.
 *
 * WHAT TAKES IT HERE: the full aggregate (`run_all` with no --only / --shard). An --only run waits on the memory
 * check only: the lab can hold the lock continuously, and every change's --only gate stalling behind it would cost
 * more than the contention it saves. Off on CI (`CI` set), off where ~/dev or membudget.py is absent (Windows, other
 * machines), and RD_HEAVY_LOCK=0 turns it off for one run.
 *
 * Peak memory of a full run_all: UNMEASURED (the `who` line says so).
 * A run_all killed with -9 leaves our lock; the next full run reaps it (dead pid). Until then it blocks the lab and
 * Hermes: remove ~/dev/heavy-run.lock by hand ONLY when `who` names Reactor Dynamics and a dead pid. */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');

var HOME = os.homedir();
var LOCK = process.env.RD_HEAVY_LOCK_DIR || path.join(HOME, 'dev', 'heavy-run.lock');
var MEMBUDGET = path.join(HOME, 'models', 'membudget.py');
var QUIET_FILE = path.join(HOME, 'dev', 'Project_Gadget', 'scratch', 'quiet-windows');
var QUIET_DEFAULT = '05:00-05:45 15:00-16:20';
var POLL_MS = 30000;

/* PRIORITY WAIT (owner, 2026-12-18: "Let's impliment the improvements"; RULINGS.md). The lab holds the lock across its
 * shared steps and re-takes it after each 120 s gap, so a full aggregate waited ~90 min on 2026-12-18 (18:07 to past
 * 20:46). labstep.sh already has the answer for its own exclusive steps: a pid in `<slots>.exclusive` means "an exclusive
 * step is waiting: no new shared step starts" (labstep.sh line 30), and its reap() removes the file once that pid is
 * gone. While the LAB holds the lock, a waiting full run writes its pid there (under labstep's mutex, only if the file
 * is absent, so a lab exclusive step's own claim is never overwritten). Running lab steps finish; none start; the lock
 * frees; we take it. Ours is removed when we take the lock or exit. Hermes holding the lock: no marker (not its file). */
var SLOTS = path.join(HOME, 'dev', 'Project_Gadget', 'scratch', 'labslots');
var PENDING = SLOTS + '.exclusive', MX = SLOTS + '.mx';
function withMutex(fn) {
  for (var n = 0; n < 50; n++) {
    try { fs.mkdirSync(MX); } catch (e) { if (e.code === 'EEXIST') { cp.spawnSync('sleep', ['0.2']); continue; } return false; }
    try { fn(); } finally { try { fs.rmdirSync(MX); } catch (e) { /* gone */ } }
    return true;
  }
  return false;   /* a mutex we could not get in 10 s: skip this poll, try the next */
}
function claimPriority() {
  if (!fs.existsSync(path.dirname(SLOTS))) return;
  withMutex(function () { if (!fs.existsSync(PENDING)) fs.writeFileSync(PENDING, process.pid + '\n'); });
}
function dropPriority() {
  try { if (fs.readFileSync(PENDING, 'utf8').trim() === String(process.pid)) withMutex(function () { fs.rmSync(PENDING, { force: true }); }); } catch (e) { /* none */ }
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function enabled() {
  if (process.env.RD_HEAVY_LOCK === '0' || process.env.CI) return false;
  return fs.existsSync(path.dirname(LOCK)) && fs.existsSync(MEMBUDGET);
}

/* exit 0 and a line starting OK: under budget. Anything else (WARNING, OVER, a crash) is "wait". */
function memState() {
  var r = cp.spawnSync('python3', ['-I', MEMBUDGET, 'check-dev'], { encoding: 'utf8', timeout: 30000 });
  var out = String(r.stdout || '').trim();
  return { ok: r.status === 0 && /^OK/.test(out), text: out || ('membudget exit ' + r.status) };
}

/* null if a run of `spanS` seconds starting now stays clear of every quiet window, else the window it hits. Malformed
 * spec fails closed (as labstep does). */
function quietHit(spanS) {
  var spec = QUIET_DEFAULT;
  try { spec = fs.readFileSync(QUIET_FILE, 'utf8').trim(); } catch (e) { /* no file: the default */ }   /* an EMPTY file means no windows, as in labstep */
  if (!spec) return null;
  var now = Date.now(), end = now + (spanS + 90) * 1000, d0 = new Date(now);
  var ws = spec.split(/\s+/);
  for (var i = 0; i < ws.length; i++) {
    var m = /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(ws[i]);
    if (!m) return 'BAD quiet window "' + ws[i] + '"';
    for (var day = -1; day <= 1 + Math.floor(spanS / 86400); day++) {
      var s = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + day, +m[1], +m[2]).getTime();
      var e = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + day, +m[3], +m[4]).getTime();
      if (now < e && end > s) return ws[i];
    }
  }
  return null;
}

function readWho() { try { return fs.readFileSync(path.join(LOCK, 'who'), 'utf8').trim(); } catch (e) { return ''; } }

/* Our own lock left by a run killed with -9: the `who` names Reactor Dynamics and a pid that is gone. Only ours. */
function reapOwnStale() {
  var m = /^Reactor Dynamics run_all pid (\d+)/.exec(readWho());
  if (!m) return;
  try { process.kill(+m[1], 0); } catch (e) { if (e.code === 'ESRCH') fs.rmSync(LOCK, { recursive: true, force: true }); }
}

var held = false;
function release() {
  if (!held) return;
  held = false;
  var w = readWho();   /* ours, or the empty `who` of a write that failed after our mkdir (critic LOW 1) */
  if (w === '' || w.indexOf('Reactor Dynamics run_all pid ' + process.pid + ' ') === 0) fs.rmSync(LOCK, { recursive: true, force: true });
}

/* opts: { full: bool, spanS: expected seconds, log: fn }. Resolves when the run may start. */
async function take(opts) {
  if (!enabled()) return { taken: false, why: 'off' };
  var log = opts.log || function (s) { console.log(s); }, said = {};
  function once(k, s) { if (!said[k]) { said[k] = 1; log(s); } }
  for (;;) {
    var q = opts.full ? quietHit(opts.spanS || 1500) : null;
    if (q) { once('q' + q, '  heavy-run: waiting — a full run now would reach the quiet window ' + q + ' (' + new Date().toLocaleTimeString() + ')'); await sleep(POLL_MS); continue; }
    var mem = memState();
    if (!mem.ok) { once('m' + mem.text.slice(0, 20), '  heavy-run: waiting on the memory budget — ' + mem.text); await sleep(POLL_MS); continue; }
    if (!opts.full) return { taken: false, why: 'memory ok' };
    reapOwnStale();
    try { fs.mkdirSync(LOCK); } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      once('h' + readWho().slice(0, 40), '  heavy-run: waiting — ~/dev/heavy-run.lock held by: ' + (readWho() || '(no who file)'));
      if (/^lab main session/.test(readWho())) { claimPriority(); once('p', '  heavy-run: priority claimed — no new lab step starts; waiting for the running ones'); }
      await sleep(POLL_MS); continue;
    }
    dropPriority();
    held = true;   /* handlers BEFORE the `who` write, so a failed write still releases (critic LOW 1) */
    process.on('exit', function () { dropPriority(); release(); });
    ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach(function (sig) { process.on(sig, function () { release(); process.exit(143); }); });
    var endT = new Date(Date.now() + (opts.spanS || 1500) * 1000);
    fs.writeFileSync(path.join(LOCK, 'who'), 'Reactor Dynamics run_all pid ' + process.pid + ' (full aggregate) since ' + new Date().toString() +
      '; expected end ' + endT.toTimeString().slice(0, 5) + '; peak memory unmeasured\n');
    return { taken: true };
  }
}

module.exports = { take: take, release: release, quietHit: quietHit, enabled: enabled, LOCK: LOCK };
