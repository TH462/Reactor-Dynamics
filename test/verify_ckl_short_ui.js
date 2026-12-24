/* verify_ckl_short_ui.js — the short form of a walkthrough step on the page (RD.CklShort; owner, 2026-12-24): More opens and stays open while the plant runs,
 * the numbered marks follow the board, the More pointer appears only with the Instructor's rules off, and one line at 393 and 360 px opens the step.
 * --break=<name>: page-side injections; the run without one also runs both and expects red. */
var path = require('path'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1';
var BREAKS = {
  more_shuts: 'setInterval(function () { var b = document.querySelector("[data-ckl-whyfold][aria-expanded=true]"); if (b) b.click(); }, 700);',
  marks_dead: 'RD.InstructorLayer.prototype._shortReads = function () { return null; };',
  line_wide: 'document.head.insertAdjacentHTML("beforeend", "<style>.ckl-do li{min-width:420px}</style>");' };
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  async function ride(br) {
    var bad = [], n = 0, ck = function (t, ok) { n++; if (!ok) bad.push(t); if (!br) console.log((ok ? '  PASS  ' : '  FAIL  ') + t); };
    var p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.setDefaultTimeout(15000);
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); if (br) await p.evaluate(function (x) { (0, eval)(x); }, BREAKS[br]);
    var run = function (s) { return p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = true; var t = v.simTime; while (v.simTime - t < s) v.tick(); v.running = false; }, s); };
    var cmd = function (c) { return p.evaluate(function (c) { RD.__dev.service().handleCommand(c); }, c); };
    await p.evaluate(function () { var o = document.getElementById('missionOverlay'); if (o) o.hidden = true; }); await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' });
    await p.click('#manualBtn'); await p.click('#manualNav [data-msec="procedures"]'); await p.waitForSelector('#manualContent [data-checklist="pwr_lower_power"]', { state: 'attached' });
    await p.evaluate(function () { document.querySelector('#manualContent [data-checklist="pwr_lower_power"]').click(); }); await p.waitForSelector('.ckl-short');
    await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 1; }); await run(3); await p.waitForTimeout(400);
    var look = function () { return p.evaluate(function () { var q = function (s) { return [].map.call(document.querySelectorAll(s), function (e) { return e.textContent; }); };
      return { now: q('.ckl-do-now'), all: q('.ckl-do li').length, more: !!document.querySelector('.ckl-why-body'), say: q('.ckl-more-say').join(), ins: !!(RD.Flags && RD.Flags.on('instructor_rules')), key: q('.ckl-crit').length }; }); };
    var v = await look(); ck('step 2 draws three numbered actions, only the first marked, and four ticks or fewer', v.all === 3 && v.now.length === 1 && v.key <= 4 && /Type 75/.test(v.now[0]));
    ck('More is shut on arrival', !v.more);
    await p.click('[data-ckl-whyfold]'); await cmd({ action: 'set_load_target', mwe: 75 });
    for (var i = 0; i < 4; i++) { await run(25); await p.waitForTimeout(500); }
    v = await look(); ck('More stays open through 100 plant-seconds of a running plant', v.more);
    ck('with 75 typed, the mark leaves "Type 75" and stays on INSERT', v.now.length === 1 && /tap INSERT 3 times/.test(v.now[0]));
    ck('no pointer while the dump card is not ARMED', v.say === '');
    for (var w of [393, 360]) {
      await p.evaluate(function (w) { var d = document.getElementById('ph') || document.createElement('div'); d.id = 'ph'; d.className = 'ckl-phone'; d.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;padding:8px;box-sizing:border-box;width:' + w + 'px'; document.body.appendChild(d); d.appendChild(document.getElementById('cklRun')); }, w);
      var sz = function () { return p.evaluate(function () { var l = document.querySelector('#ph .ckl-line'), o = document.querySelector('#ph .ckl-do'), r = 0; [].forEach.call(document.querySelectorAll('#ph .ckl-short *'), function (e) { r = Math.max(r, e.getBoundingClientRect().right); }); return { line: l.getBoundingClientRect().height, open: o.getBoundingClientRect().height > 0, right: r }; }); };
      var s = await sz(); ck(w + ' px: one line, 44 px or more to press, the rest closed', s.line >= 44 && s.line < 62 && !s.open);
      await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(200); s = await sz(); ck(w + ' px: its press opens the step, inside the width', s.open && s.right <= w);
    }
    await p.close(); return { n: n, bad: bad };
  }
  var one = (process.argv.find(function (a) { return /^--break=/.test(a); }) || '').slice(8), r = await ride(one || null), f = r.bad.length, n = r.n;
  if (one) console.log(r.bad); else for (var k of Object.keys(BREAKS)) { var x = await ride(k); n++; if (!x.bad.length) f++; console.log((x.bad.length ? '  PASS  ' : '  FAIL  ') + 'red by injection ' + k + ': ' + x.bad.join('; ')); }
  await b.close(); console.log('\n  verify_ckl_short_ui: ' + (n - f) + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
})().catch(function (e) { console.log('  FAIL  ' + e.message); process.exit(1); });
