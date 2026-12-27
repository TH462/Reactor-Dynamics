/* UI playthrough of the shipped plant's procedures: every step's control pill on the Manual card, and
 * that control found on the live board.
 * Run: node test/verify_manual_follow.js */
'use strict';
var path = require('path');
var http = require('http');
var fs = require('fs');

var ROOT = path.join(__dirname, '..');
var SCRATCH = process.env.GROK_GOAL_SCRATCH || path.join(require('os').tmpdir(), 'grok-goal-0a451deb05ff', 'implementer');
// EPHEMERAL, assigned by the OS in startServer below — NOT a random pick from a range.
// This gate used 9760-9799 and verify_e2e_ui used 9750-9799: overlapping, both random. That
// never bit while run_all was sequential, and became an intermittent collision the moment it
// went parallel (2026-08-04) — the worst failure mode to put in a gate, because it fails a
// run that has nothing wrong with it and passes on the retry. `listen(0)` cannot collide.
var PORT = 0;

// `waitUntil: 'load'`, not `'networkidle'` (2026-08-04). MEASURED on this page, 5 samples:
// networkidle 0.64 s, load 0.29 s, domcontentloaded 0.25 s — networkidle waits an extra
// half-second of NETWORK QUIET after the page is already usable, and this gate navigates 87
// times, so it was ~30 s of pure sitting still. Verified sufficient rather than assumed: at
// `load` the shell has `#manualBtn` visible AND `RD.PwrBoard.isMounted()` true, which are the
// two things every phase below immediately depends on.
//
// `domcontentloaded` is NOT taken. It is barely faster and it fires before the deferred
// engine/layer scripts finish, so the board would not be mounted — this gate would then be
// racing the thing it exists to inspect.
require('../ui/manual_procedures.js');
var RD = globalThis.RD;

function startServer() {
  return new Promise(function (resolve) {
    var srv = http.createServer(function (req, res) {
      var url = (req.url || '/').split('?')[0];
      if (url === '/') url = '/ui/shell.html';
      var fp = path.join(ROOT, decodeURIComponent(url.replace(/^\//, '').replace(/\//g, path.sep)));
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      var mime = fp.endsWith('.html') ? 'text/html' : fp.endsWith('.js') ? 'application/javascript' : fp.endsWith('.css') ? 'text/css' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(fs.readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', function () { PORT = srv.address().port; resolve(srv); });
  });
}

/* THE PLANT & MISSION WINDOW OPENS ON EVERY LOAD since 2026-08-11 *(OWNER DIRECTIVE: "It
 * should always the the first thing someone sees when loading the sim.")*, so every gate
 * navigation dismisses it exactly as a player does — never by a URL exemption, because a
 * bypass list containing `engine=` is precisely what hid the window from every real
 * visitor while a bare-URL check reported it working.
 *
 * IT WAITS FOR THE WINDOW RATHER THAN ASSUMING IT IS UP. `waitUntil: 'load'` returns
 * before app.js has run its init, so a fixed 200 ms probe found nothing, skipped, and then
 * the window appeared and swallowed every later click — 34 checks instead of 261. "Not
 * there yet" and "not there" are different answers and only one of them means skip. */
async function dismissMission(page) {
  for (var i = 0; i < 30; i++) {
    try {
      if (await page.isVisible('#missionOverlay')) {
        await page.click('#missionClose');
        /* AND PAUSE. Closing the window now RESUMES the plant (owner, 2026-08-11: "Sim
         * should start running not paused"), and this gate never plays the sim — it checks
         * control-surface reachability step by step. On a running plant the steps grade
         * themselves off the instruments and advance, so every reading came out one step
         * late: 34 failures, all of the form 'Instructor "<step N+1>" expected "<step N>"'.
         * The gate's subject is the mapping, not the dynamics; freeze the clock. */
        // IMMEDIATELY, with no intervening wait. A 200 ms gap between the close and the
        // pause let the plant tick twice, and two ticks are enough for a follow step whose
        // acceptance is already satisfied to grade itself and advance — which shifted every
        // subsequent reading by exactly one step (24 failures, all off-by-one). Pausing in
        // the same turn removes the window rather than making it smaller.
        try {
          await page.evaluate(function () {
            var b = document.getElementById('playBtn');
            if (b && b.textContent.trim() !== '▶') b.click();
          });
        } catch (e) { /* no play button on this view */ }
        await page.waitForTimeout(150);
        return true;
      }
    } catch (e) { /* not mounted yet */ }
    await page.waitForTimeout(100);
  }
  return false;   // never appeared — let the caller's own checks report what that broke
}

// "On the board" = the board can reveal it, opening the tab or section it hides behind: the
// path the walkthrough highlight uses.
// The name is the PAGE's, as the walkthrough's outline uses it: read here from the file, it hid that the old board's
// words had turned "Turbine Load" into a label the board does not know (18 steps, 2026-12-27).
function checkControlOnBoard(page, pid, i) {
  return page.evaluate(function (a) {
    var RD = globalThis.RD, label = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === a[0]; })[0].steps[a[1]].control;
    return !!(RD.PwrBoard && RD.PwrBoard.isMounted() && RD.PwrBoard.revealControl(label));
  }, [pid, i]);
}

async function verifyProcedure(page, prof, proc) {
  var expects = proc.steps.map(function (st, i) { return { i: i }; })
    .filter(function (x) { return proc.steps[x.i].control && !/^\(observe/i.test(proc.steps[x.i].control); });
  var log = [];
  var fails = 0;

  await page.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2', { waitUntil: 'load', timeout: 90000 });
  await dismissMission(page);
  await page.waitForTimeout(600);
  await page.click('#manualBtn');
  await page.click('#manualNav [data-msec="procedures"]');
  await page.waitForTimeout(400);

  for (var e = 0; e < expects.length; e++) {
    var ex = expects[e];
    var st = proc.steps[ex.i];
    if (!st || !st.control) continue;
    var pill = await page.evaluate(function (args) {
      var cards = document.querySelectorAll('#manualContent .m-card');
      for (var c = 0; c < cards.length; c++) {
        /* the card is found by its walkthrough button (the Follow button is gone, #660 item 14) */
        var btn = cards[c].querySelector('[data-checklist="' + args.pid + '"]');
        if (!btn) continue;
        var steps = cards[c].querySelectorAll('.m-step');
        if (!steps[args.stepIdx]) return null;
        var meta = steps[args.stepIdx].querySelector('.m-meta');
        if (!meta) return null;
        var p = meta.querySelector('.m-pill');
        return p ? p.textContent.trim() : null;
      }
      return null;
    }, { pid: proc.id, stepIdx: ex.i });
    if (pill !== st.control) {
      fails++;
      log.push('FAIL ' + prof + ' · ' + proc.id + ' step ' + (ex.i + 1) + ' manual pill: "' + pill + '" expected "' + st.control + '"');
    } else {
      log.push('OK   ' + prof + ' · ' + proc.id + ' step ' + (ex.i + 1) + ': manual pill "' + st.control + '"');
    }
  }

  // ---- board check. ONE page load for the whole procedure (#224).
  await page.goto('http://127.0.0.1:' + PORT + '/ui/shell.html?engine=pwr2', { waitUntil: 'load', timeout: 90000 });
  await dismissMission(page);
  await page.waitForTimeout(500);
  for (var b = 0; b < expects.length; b++) {
    var stb = proc.steps[expects[b].i];
    if (!(await checkControlOnBoard(page, proc.id, expects[b].i))) {
      fails++;
      log.push('FAIL ' + prof + ' · ' + proc.id + ' step ' + (expects[b].i + 1) + ': "' + stb.control + '" not on the board');
    } else {
      log.push('OK   ' + prof + ' · ' + proc.id + ' step ' + (expects[b].i + 1) + ': board "' + stb.control + '"');
    }
  }

  return { log: log, fails: fails };
}

async function main() {
  fs.mkdirSync(SCRATCH, { recursive: true });
  var allLog = [];
  var totalFails = 0;
  var playwright = require('playwright');
  var srv = await startServer();
  var browser = await playwright.chromium.launch({ headless: true });
  var page = await browser.newPage({ viewport: { width: 1500, height: 950 } });

  try {
    Object.keys(RD.MANUAL_PROCEDURES).forEach(function () {}); /* load check */
    var profiles = ['pwr2'];
    for (var pi = 0; pi < profiles.length; pi++) {
      var prof = profiles[pi];
      var procs = RD.MANUAL_PROCEDURES[prof];
      for (var pj = 0; pj < procs.length; pj++) {
        var proc = procs[pj];
        if (proc.narrative) continue;
        var r = await verifyProcedure(page, prof, proc);
        allLog = allLog.concat(r.log);
        totalFails += r.fails;
      }
    }

    fs.writeFileSync(path.join(SCRATCH, 'manual-follow-ui.log'), allLog.join('\n') + '\n');
    if (totalFails) {
      console.error('Manual UI follow verification FAILED (' + totalFails + ' checks)');
      process.exit(1);
    }
    console.log('Manual UI follow verification: PASS (' + allLog.filter(function (l) { return l.indexOf('OK') === 0; }).length + ' checks)');
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch(function (e) {
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(path.join(SCRATCH, 'manual-follow-ui.log'), String(e.stack || e));
  console.error('Manual UI follow verification FAILED:', e.message);
  process.exit(1);
});