/* verify_ckl_short_ui.js — the short form of a walkthrough step on the page (RD.CklShort; owner, 2026-12-24): More opens and stays open while the plant runs,
 * the keyboard stays on More through the plant's own redraws, a RATE left too high is asked for by name while it alone holds Continue, the numbered marks follow the board, the More pointer appears only with the Instructor's rules off, and one line at 393 and 360 px opens the step.
 * --break=<name>: page-side injections; the run without one also runs both and expects red. */
var path = require('path'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1';
var BREAKS = {
  more_shuts: 'setInterval(function () { var b = document.querySelector("[data-ckl-whyfold][aria-expanded=true]"); if (b) b.click(); }, 700);',
  marks_dead: 'RD.InstructorLayer.prototype._shortReads = function () { return null; };',
  /* the keyboard put back once only, as before 2026-12-24 */
  focus_once: 'var f0 = HTMLElement.prototype.focus, n0 = 0; HTMLElement.prototype.focus = function (o) { if (this.hasAttribute("data-ckl-whyfold") && n0++) return; return f0.call(this, o); };',
  rate_silent: 'RD.CklShort.off = function () { return false; };',
  line_mute: 'var l0 = RD.CklShort.line; RD.CklShort.line = function (a, b, c) { return l0(a, b, c).replace(/ aria-expanded="[a-z]+"/, ""); }; var s0 = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (k === "aria-expanded" && this.hasAttribute("data-ckl-line")) return; return s0.call(this, k, v); };',
  warp_step: 'RD.CklShort.warp = function (st) { return +st.wait_speed > 1 ? "Time warp: " + st.wait_speed + "×." : ""; };',   /* the step's speed on every row, as before the second round */
  no_set: 'var mm = window.matchMedia.bind(window); window.matchMedia = function (q) { return /coarse/.test(q) ? { matches: false, addListener: function () {}, addEventListener: function () {} } : mm(q); };',
  line_limit: 'RD.CklShort.lineAct = function (st, row) { return row >= 0 && st.accs[row].keep ? "Still needed: " + st.accs[row].tick + "." : st.do[0].t; };',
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
    await p.evaluate(function () { RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0].steps[1].accs[0].wait_speed = 1; document.querySelector('#manualContent [data-checklist="pwr_lower_power"]').click(); }); await p.waitForSelector('.ckl-short');
    await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 1; }); await run(3); await p.waitForTimeout(400);
    var look = function () { return p.evaluate(function () { var q = function (s) { return [].map.call(document.querySelectorAll(s), function (e) { return e.textContent; }); };
      return { now: q('.ckl-do-now'), all: q('.ckl-do li').length, more: !!document.querySelector('.ckl-why-body'), say: q('.ckl-more-say').join(), warp: q('.ckl-short-warp').join(), ins: !!(RD.Flags && RD.Flags.on('instructor_rules')), key: q('.ckl-crit').length }; }); };
    var v = await look(); ck('step 2 draws three numbered actions, only the first marked, and four ticks or fewer', v.all === 3 && v.now.length === 1 && v.key <= 4 && /Type 75/.test(v.now[0]));
    ck('More is shut on arrival', !v.more);
    ck('the time warp line is the speed of the row the player is on (1× on the first, by fixture)', v.warp === 'Time warp: 1×.');
    await p.focus('[data-ckl-whyfold]'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    var kb = function () { return p.evaluate(function () { var a = document.activeElement, m = document.querySelector('[data-ckl-whyfold]'), old = window.__m; window.__m = m; return { on: a === m, fresh: old !== m }; }); };
    var k0 = await kb(), kOn = k0.on, kNew = 0; await cmd({ action: 'set_load_target', mwe: 75 });
    for (var i = 0; i < 4; i++) { await run(25); await p.waitForTimeout(500); k0 = await kb(); kOn = kOn && k0.on; if (k0.fresh) kNew++; }
    v = await look(); ck('More stays open through 100 plant-seconds of a running plant', v.more);
    ck('...and the keyboard stays on it: opened with Enter, the card redrawn ' + (kNew > 1 ? 'more than once' : 'TOO SELDOM TO TELL'), kOn && kNew > 1);
    ck('with 75 typed, the mark leaves "Type 75" and stays on INSERT', v.now.length === 1 && /tap INSERT 3 times/.test(v.now[0]));
    ck('no pointer while the dump card is not ARMED', v.say === '');
    for (var w of [393, 360]) {
      await p.evaluate(function (w) { var d = document.getElementById('ph') || document.createElement('div'); d.id = 'ph'; d.className = 'ckl-phone'; d.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;padding:8px;box-sizing:border-box;width:' + w + 'px'; document.body.appendChild(d); d.appendChild(document.getElementById('cklRun')); }, w);
      var sz = function () { return p.evaluate(function () { var l = document.querySelector('#ph .ckl-line'), o = document.querySelector('#ph .ckl-do'), r = 0; [].forEach.call(document.querySelectorAll('#ph .ckl-short *'), function (e) { r = Math.max(r, e.getBoundingClientRect().right); }); return { aria: l.getAttribute('aria-expanded'), line: l.getBoundingClientRect().height, open: o.getBoundingClientRect().height > 0, right: r }; }); };
      var s = await sz(); ck(w + ' px: one line, 44 px or more to press, the rest closed', s.line >= 44 && s.line < 62 && !s.open && s.aria === 'false');
      await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(200); s = await sz(); ck(w + ' px: its press opens the step, inside the width, and says it is open', s.open && s.right <= w && s.aria === 'true');
      await run(30); await p.waitForTimeout(400); s = await sz(); ck(w + ' px: still open, and still says so, after the plant redraws the card', s.open && s.aria === 'true'); await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150);
    }
    /* RATE left at 20 while the rest of step 2 gets done: three taps a plant-minute from 577 °F, as the card says */
    await cmd({ action: 'set_load_rate', mwe_per_min: 20 }); await run(5); await p.waitForTimeout(400);
    var acc = function () { return p.evaluate(function () { var c = RD.__dev.service(), a = c.instructor._lastSnapshot, k = c.instructor.checklist; return { t: Math.round(a.instruments.tavg * 9 / 5 + 32), idx: k.idx }; }); };
    var see = function () { return p.evaluate(function () { var l = document.querySelector('#ph .ckl-line-act'); return { line: l && l.textContent, now: [].map.call(document.querySelectorAll('#ph .ckl-do-now'), function (e) { return e.textContent; }), n: document.querySelectorAll('#ph .ckl-do li').length,
      ready: !!document.querySelector('#ph .ckl-ready'), go: (document.querySelector('#ph .ckl-short-go') || {}).textContent, warp: !!document.querySelector('#ph .ckl-short-warp'), wt: (document.querySelector('#ph .ckl-short-warp') || {}).textContent, open: [].map.call(document.querySelectorAll('#ph .ckl-tick:not(.ckl-crit-met)'), function (e) { return e.textContent; }), all: (document.querySelector('#ph .ckl-do') || {}).textContent, h: (document.querySelector('#ph .ckl-short-go, #ph .ckl-short-warp') || { getBoundingClientRect: function () { return {}; } }).getBoundingClientRect().height }; }); };
    var z = await see(); ck('RATE at 20: a fourth action shows, "Type 5 in RATE"', z.n === 4 && /Type 5 in RATE/.test(z.now[0] || ''));
    for (i = 0; i < 40; i++) { await run(60); if ((await acc()).t >= 577) await cmd({ action: 'rod_nudge', group_id: 'control', steps: -3, speed: 'normal' }); await p.waitForTimeout(80); z = await see(); if (z.open.length === 1 && /RATE 5/.test(z.open[0])) break; }
    ck('with only RATE left, the closed line is the action that puts it right, and Continue is dark', z.line === 'Type 5 in RATE and press Enter.' && !z.ready);
    ck('...and the time warp line moved to that row\'s speed', z.wt === 'Time warp: 10×.');
    ck('...and the marked action is the one that fixes it', z.now.length === 1 && /Type 5 in RATE/.test(z.now[0]));
    await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150); var h0 = (await see()).h; await cmd({ action: 'set_load_rate', mwe_per_min: 5 }); await run(20); await p.waitForTimeout(500); z = await see();
    ck('5 typed: Continue lights, the action is gone and the time warp line reads "Press Continue.", the same height', z.ready && z.n === 3 && z.go === 'Press Continue.' && !z.warp && h0 > 0 && Math.abs(z.h - h0) < 1);
    await cmd({ action: 'set_load_rate', mwe_per_min: 20 }); await run(5); await p.waitForTimeout(500); z = await see();
    ck('RATE put back to 20 with the step done: "Press Continue." and "Type 5 in RATE" are never both on the card', !(z.go === 'Press Continue.' && /Type 5 in RATE/.test(z.all)) && !(z.ready && /Type 5/.test(z.line || '')));
    if (br) console.log('        after RATE 20: ready ' + z.ready + ', ' + z.go);
    await p.close();
    /* a touch screen at phone width: its number pad has no Enter key */
    p = await b.newPage({ viewport: { width: 393, height: 800 }, hasTouch: true, isMobile: true }); await p.goto(URL); await p.waitForSelector('#cklRun', { state: 'attached' }); if (br) await p.evaluate(function (x) { (0, eval)(x); }, BREAKS[br]);
    await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); await cmd({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 1; }); await run(3);
    await p.waitForFunction(function () { return /Type 75/.test(document.getElementById('cklRun').textContent); });
    var ph = await p.evaluate(function () { return { t: document.getElementById('cklRun').textContent, s: RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0].steps[1].do[1].t }; });
    ck('on a touch screen at phone width the card says "press Enter or Set"; the stored text does not', /Type 75 in LOAD and press Enter or Set\./.test(ph.t) && !/press Enter\./.test(ph.t) && /press Enter\.$/.test(ph.s));
    await p.close(); return { n: n, bad: bad };
  }
  var one = (process.argv.find(function (a) { return /^--break=/.test(a); }) || '').slice(8), r = await ride(one || null), f = r.bad.length, n = r.n;
  if (one) console.log(r.bad); else for (var k of Object.keys(BREAKS)) { var x = await ride(k); n++; if (!x.bad.length) f++; console.log((x.bad.length ? '  PASS  ' : '  FAIL  ') + 'red by injection ' + k + ': ' + x.bad.join('; ')); }
  await b.close(); console.log('\n  verify_ckl_short_ui: ' + (n - f) + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
})().catch(function (e) { console.log('  FAIL  ' + e.message); process.exit(1); });
