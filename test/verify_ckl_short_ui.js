/* verify_ckl_short_ui.js — the short form of a walkthrough step on the page (RD.CklShort; owner, 2026-12-24): More opens and stays open while the plant runs,
 * the keyboard stays on More through the plant's own redraws, a RATE left too high is asked for by name while it alone holds Continue, the numbered marks follow the board, the More pointer appears only with the Instructor's rules off, and one line at 393 and 360 px opens the step.
 * Then the look (`look`): More's text in view, the "scroll for more" hint, Continue lit and unlit, one mark, two lines, "Checks", the suggested time warp, units, one step number, contrast.
 * --break=<name>: page-side injections; the run without one also runs each and expects red. --look: the look alone; --clean: no injections; RD_ENGINE=webkit. */
var path = require('path'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1';
var BREAKS = {
  more_shuts: 'setInterval(function () { var b = document.querySelector("[data-ckl-whyfold][aria-expanded=true]"); if (b) b.click(); }, 700);',
  marks_dead: 'RD.InstructorLayer.prototype._shortReads = function () { return null; };',
  /* the keyboard put back once only, as before 2026-12-24 */
  focus_once: 'var f0 = HTMLElement.prototype.focus, n0 = 0; HTMLElement.prototype.focus = function (o) { if (this.hasAttribute("data-ckl-whyfold") && n0++) return; return f0.call(this, o); };',
  rate_silent: 'RD.CklShort.off = function () { return false; };',
  line_mute: 'var l0 = RD.CklShort.line; RD.CklShort.line = function (a, b, c) { return l0(a, b, c).replace(/ aria-expanded="[a-z]+"/, ""); }; var s0 = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (k === "aria-expanded" && this.hasAttribute("data-ckl-line")) return; return s0.call(this, k, v); };',
  warp_step: 'RD.CklShort.warp = function (st) { return +st.wait_speed > 1 ? "Suggested time warp: " + st.wait_speed + "×." : ""; };',   /* the step's speed on every row, as before the second round */
  wait_line: 'RD.CklShort.warps = function () { return []; };',   /* the generated line no longer sees that the step has its own */
  no_set: 'var mm = window.matchMedia.bind(window); window.matchMedia = function (q) { return /coarse/.test(q) ? { matches: false, addListener: function () {}, addEventListener: function () {} } : mm(q); };',
  line_limit: 'RD.CklShort.lineAct = function (st, row) { return row >= 0 && st.accs[row].keep ? "Still needed: " + st.accs[row].tick + "." : st.do[0].t; };',
  /* the rules (`when`): never lit; lit by a heavier weight, which moves the lines under it; the action that puts a thing right counted with the others */
  /* the done mark on a number the board never showed */
  done_on_press: 'RD.InstructorLayer.prototype._doEver = function () { return null; };',
  count_moves: 'document.head.insertAdjacentHTML("beforeend", "<style>#ph{width:430px!important}.ckl-count>i{display:none}</style>");',   /* the count alone, without the room of the words it replaces */
  fix_stays: 'RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === "pwr_cooldown"; })[0].steps[10].do.filter(function (d) { return /OFF is lit under Spray/i.test(d.t); })[0].rows = [1, 2];',
  rules_dead: 'RD.InstructorLayer.prototype._shortWhen = function () { return null; };',
  rule_heavy: 'document.head.insertAdjacentHTML("beforeend", "<style>:is(.ckl-rules, .ckl-stand) .ckl-rule-now{font-weight:700;font-size:15px;letter-spacing:.4px}</style>");',
  fix_counted: 'document.head.insertAdjacentHTML("beforeend", "<style>.ckl-do .ckl-do-fix::before{content:\\"1.\\"!important}</style>");',
  line_wide: 'document.head.insertAdjacentHTML("beforeend", "<style>.ckl-do li{min-width:420px}</style>");' };
/* one broken thing per item of the look */
var css = function (x) { return 'document.head.insertAdjacentHTML("beforeend", "<style>' + x + '</style>");'; };
var OBS = function (f) { return 'var OB = function () { var m = document.querySelector(".ckl-active .ckl-more-box"), k = document.querySelector(".ckl-active .ckl-ack-row"); if (!m || !k) return; ' + f + ' }; new MutationObserver(OB).observe(document.body, { childList: true, subtree: true });'; };
/* where "More information" stands and what remembers it (owner, 2026-12-26: "You could put more info below the continue bar") */
var PLACE = {
  fold_above: OBS('if (k.compareDocumentPosition(m) & 4) k.parentNode.insertBefore(m, k);'),
  order_unseen: OBS('if (k.compareDocumentPosition(m) & 4) k.parentNode.insertBefore(m, k.parentNode.firstChild);') + ' ' + css('.ckl-active .ckl-body{display:flex;flex-direction:column}.ckl-active .ckl-more-box{order:5}.ckl-active .fb-step{order:6}'),
  hint_no_under: css('.ckl-more-under .ckl-more-cue{display:none!important}'),
  row_loose: css('.ckl-ack-row{position:static!important}'),
  fold_scrolls: 'document.addEventListener("click", function (e) { if (e.target.closest("[data-ckl-whyfold]")) setTimeout(function () { document.getElementById("cklLog").scrollTop += 60; }, 80); });',
  say_in_fold: OBS('var q = document.querySelector(".ckl-active .ckl-more-say"); if (q && q.parentNode !== m) m.appendChild(q);'),
  fold_forgets: 'var s1 = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "rd_more_open") return s1.call(this, k, v); };'
};
/* a press that only opens or closes a list or a window: the circle without the outline */
var OUTLINE = { outline_out: 'RD.MANUAL_PROCEDURES.pwr2.forEach(function (q) { q.steps.forEach(function (s) { (s.do || []).forEach(function (d) { if (d.look) delete d.hl; }); }); });' };
var LOOK = {
  more_moves_page: 'document.addEventListener("click", function (e) { if (e.target.closest("[data-ckl-whyfold]")) setTimeout(function () { document.getElementById("cklBtns").scrollIntoView({ block: "start" }); for (var e = document.getElementById("cklLog").parentElement; e; e = e.parentElement) e.scrollTop -= 37; }, 100); });',
  more_again: 'setInterval(function () { var m = document.querySelector(".ckl-more-box.ckl-why-open"), l = document.getElementById("cklLog"); if (m && l) l.scrollTop += m.getBoundingClientRect().top - l.getBoundingClientRect().top; }, 200);',
  hint_stale: 'window.ResizeObserver = function () { return { observe: function () {}, disconnect: function () {}, unobserve: function () {} }; };',
  hint_never: css('.ckl-more-cue{display:none!important}'),
  continue_outline: css('.ckl-phone{--key-on:initial;--key-on-bd:initial;--key-bd:initial}'),
  two_marked: 'RD.CklShort.now = function (st, row) { return RD.CklShort.live(st, row); }; RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === "pwr_lower_power"; })[0].steps[0].do.push({ t: "Press Enter.", rows: [0] });',
  line_cut: 'var a0 = RD.CklShort.lineText; RD.CklShort.lineText = function (t) { return a0("Once a plant-minute, and only while the rods stand still, " + t); };',
  heading_back: css(".ckl-chk-h::before{content:'Checks'}"),
  number_gone: css(".ckl-do .ckl-do-now::before{content:''!important}"),
  mark_shifts: css('.ckl-do li:not(.ckl-do-now):not(.ckl-do-done){padding-left:12px!important}'),
  said_twice: 'var w0 = RD.CklShort.say; RD.CklShort.say = function (s, i, a) { return w0(s, i, a) + " Then press Continue."; };',
  warp_status: 'RD.CklShort.warp = function () { return "Time warp: 1×."; };',
  warp_jumps: css('.ckl-chk-h,.ckl-warps{display:block}.ckl-warps>i{display:none}.ckl-short-warp{display:block}'),
  unit_parted: 'RD.CklShort.nb = String;',
  goal_cut: css('.ckl-line .ckl-line-goal{-webkit-line-clamp:2!important}'),
  tab_twice: css('.ckl-phone-open .ckl-line-tab{display:inline!important}'),
  number_twice: css('.ckl-phone .ckl-stepno{display:block!important}'),
  grey_faint: css('.ckl-do .ckl-do-done{color:#69757F!important}')
};
/* how far an injected look runs: the desktop card, then the phone form, then the phone's page; it stops after the first that must show it */
var FAR = { hint_stale: 2, hint_never: 2, continue_outline: 2, line_cut: 2, number_twice: 2, goal_cut: 2, tab_twice: 2, more_moves_page: 3 };
(async function () {
  var b = await require('playwright')[process.env.RD_ENGINE || 'chromium'].launch({ headless: true, args: process.env.RD_ENGINE ? [] : ['--mute-audio'] });   // RD_ENGINE=webkit: by hand, CI has Chromium only
  async function ride(br) {
    var bad = [], n = 0, ck = function (t, ok, x) { n++; if (!ok) bad.push(t); if (!br) console.log((ok ? '  PASS  ' : '  FAIL  ') + t + (ok || !x ? '' : ' ' + JSON.stringify(x))); };
    var p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.setDefaultTimeout(15000);
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); if (br) await p.evaluate(function (x) { (0, eval)(x); }, BREAKS[br]);
    var run = function (s) { return p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = true; var t = v.simTime; while (v.simTime - t < s) v.tick(); v.running = false; }, s); };
    var cmd = function (c) { return p.evaluate(function (c) { RD.__dev.service().handleCommand(c); }, c); };
    await p.evaluate(function () { var o = document.getElementById('missionOverlay'); if (o) o.hidden = true; }); await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' });
    await p.click('#manualBtn'); await p.click('#manualNav [data-msec="procedures"]'); await p.waitForSelector('#manualContent [data-checklist="pwr_lower_power"]', { state: 'attached' });
    await p.evaluate(function () { RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0].steps[1].accs[0].wait_speed = 1; document.querySelector('#manualContent [data-checklist="pwr_lower_power"]').click(); }); await p.waitForSelector('.ckl-short');
    await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 1; }); await run(3); await p.waitForTimeout(400);
    var look = function () { return p.evaluate(function () { var q = function (s) { return [].map.call(document.querySelectorAll(s), function (e) { return e.textContent.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-'); }); };
      return { now: q('.ckl-do-now'), lit: q('.ckl-rule-now'), all: q('.ckl-do > li').length, more: !!document.querySelector('.ckl-why-body'), say: q('.ckl-more-say').join(), warp: q('.ckl-short-warp').join(), ins: !!(RD.Flags && RD.Flags.on('instructor_rules')), key: q('.ckl-crit').length }; }); };
    var v = await look(); ck('step 2 marks one action, "Type 75", and draws no tick line under the actions', v.now.length === 1 && v.key === 0 && /Type 75/.test(v.now[0]), v);
    /* LOAD 7 typed for 75, its own check ticked by the press (fixture: the action has that row only): it is not done, the board has not shown 75 */
    var mark = function () { return p.evaluate(function () { var e = [].filter.call(document.querySelectorAll('.ckl-do li'), function (x) { return /Type.75/.test(x.textContent); })[0]; return e ? e.className : 'gone'; }); };
    var lone = function (on) { return p.evaluate(function (on) { var c = RD.__dev.service().instructor.checklist, a = c.proc.steps[1].do.filter(function (d) { return /Type 75/.test(d.t); })[0]; if (on) { window.__rows = a.rows; a.rows = [0]; } else a.rows = window.__rows; if (c.accsState && c.accsState[0]) c.accsState[0].met = on; }, on); };
    await cmd({ action: 'set_load_target', mwe: 7 }); await lone(true); await run(1); await p.waitForTimeout(400); var m7 = await mark(); await cmd({ action: 'set_load_target', mwe: 75 }); await run(1); await p.waitForTimeout(400); var m75 = await mark();
    ck('Load 7 typed for 75: "Type 75" carries no done mark; 75 typed, it does', !/ckl-do-done/.test(m7) && /ckl-do-done/.test(m75), [m7, m75]); await cmd({ action: 'set_load_target', mwe: 100 }); await lone(false); await run(1);
    /* OWNER, 2026-12-26: "I want the more info section to start open but when the player closes it it stays closed on subsequent steps until opened" */
    ck('"More information" is open on arrival', v.more);
    var at = async function (i) { await p.evaluate(function (i) { RD.__dev.service().instructor.checklist.idx = i; }, i); await run(1); await p.waitForTimeout(300); return (await look()).more; }, kept = function () { return p.evaluate(function () { return localStorage.getItem('rd_more_open'); }); };
    var o1 = await at(2); await p.click('[data-ckl-whyfold]'); await p.waitForTimeout(200); var o2 = (await look()).more, o3 = await at(3), o4 = await kept(); await at(1);
    ck('...and on the next step; closed there, it stays closed on the steps after it and for the next visit', o1 && !o2 && !o3 && o4 === '0', [o1, o2, o3, o4]);
    ck('the time warp line is the speed of the row the player is on (none at 1×, by fixture)', v.warp === '');
    await p.focus('[data-ckl-whyfold]'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    var kb = function () { return p.evaluate(function () { var a = document.activeElement, m = document.querySelector('[data-ckl-whyfold]'), old = window.__m; window.__m = m; return { on: a === m, fresh: old !== m }; }); };
    var k0 = await kb(), kOn = k0.on, kNew = 0; await cmd({ action: 'set_load_target', mwe: 75 });
    for (var i = 0; i < 4; i++) { await run(25); await p.waitForTimeout(500); k0 = await kb(); kOn = kOn && k0.on; if (k0.fresh) kNew++; }
    v = await look(); ck('More stays open through 100 plant-seconds of a running plant', v.more);
    ck('...and the keyboard stays on it: opened with Enter, the card redrawn ' + (kNew > 1 ? 'more than once' : 'TOO SELDOM TO TELL'), kOn && kNew > 1);
    ck('with 75 typed, the mark leaves "Type 75"; with ΔREF in range no rod line is lit', v.now.length === 1 && /^(?:Watch REACTOR POWER fall|Wait for OUTPUT to be steady near 75 MW)/.test(v.now[0]) && v.lit.length === 0, v);
    ck('no pointer while the dump card is not ARMED', v.say === '');
    for (var w of [393, 360]) {
      await p.evaluate(function (w) { var d = document.getElementById('ph') || document.createElement('div'); d.id = 'ph'; d.className = 'ckl-phone'; d.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;padding:8px;box-sizing:border-box;width:' + w + 'px'; document.body.appendChild(d); d.appendChild(document.getElementById('cklRun')); }, w);
      var sz = function () { return p.evaluate(function () { var l = document.querySelector('#ph .ckl-line'), o = document.querySelector('#ph .ckl-do'), r = 0; [].forEach.call(document.querySelectorAll('#ph .ckl-short *'), function (e) { r = Math.max(r, e.getBoundingClientRect().right); }); var a = l.querySelector('.ckl-line-act'); return { aria: l.getAttribute('aria-expanded'), cut: a.scrollHeight > a.clientHeight + 1, line: l.getBoundingClientRect().height, open: o.getBoundingClientRect().height > 0, right: r }; }); };
      var s = await sz(); ck(w + ' px: the closed line whole in three lines of text or fewer, 44 px or more to press, the rest closed', s.line >= 44 && s.line < 78 && !s.cut && !s.open && s.aria === 'false', s);   /* three lines of text are 77 px: the old board says AVG COOLANT TEMPERATURE where the new one says Coolant temp */
      await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(200); s = await sz(); ck(w + ' px: its press opens the step, inside the width, and says it is open', s.open && s.right <= w && s.aria === 'true');
      await run(30); await p.waitForTimeout(400); s = await sz(); ck(w + ' px: still open, and still says so, after the plant redraws the card', s.open && s.aria === 'true'); await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150);
    }
    /* RATE left at 20 while the rest of step 2 gets done: five taps a plant-minute outside ΔREF ±5, as the card says */
    await cmd({ action: 'set_load_rate', mwe_per_min: 20 }); await run(5); await p.waitForTimeout(400);
    var acc = function () { return p.evaluate(function () { var c = RD.__dev.service(), a = c.instructor._lastSnapshot, k = c.instructor.checklist; return { d: a.instruments.tavg_tref_dev * 1.8, idx: k.idx }; }); };
    var see = function () { return p.evaluate(function () { var l = document.querySelector('#ph .ckl-line-act'); return { line: l && l.textContent, now: [].map.call(document.querySelectorAll('#ph .ckl-do-now'), function (e) { return e.textContent; }), n: document.querySelectorAll('#ph .ckl-do > li').length,
      ready: !!document.querySelector('#ph .ckl-ready'), go: (document.querySelector('#ph .ckl-ack-note') || {}).textContent, warp: !!document.querySelector('#ph .ckl-short-warp'), wt: (document.querySelector('#ph .ckl-short-warp') || {}).textContent, open: [].map.call(document.querySelectorAll('#ph .ckl-do > li:not(.ckl-do-done)'), function (e) { return e.textContent.replace(/\u00a0/g, ' '); }), all: (document.querySelector('#ph .ckl-do') || {}).textContent, h: document.querySelector('#ph .ckl-chk-h').getBoundingClientRect().height }; }); };
    var z = await see(); ck('RATE at 20: a third action shows, "Type 2 in it"', z.now.length === 1 && /RATE does not read 2\. Type 2 in it/.test(z.now[0] || ''), z); var zn = z.n;
    for (i = 0; i < 40; i++) { await run(60); var dr = (await acc()).d; if (Math.abs(dr) > 5) await cmd({ action: 'rod_nudge', group_id: 'control', steps: dr > 0 ? -5 : 5, speed: 'normal' }); await p.waitForTimeout(80); z = await see(); if (z.open.length === 1 && /Type 2 in it/.test(z.open[0])) break; }
    ck('with only RATE left, the closed line is the action that puts it right, and Continue is dark', z.line === 'RATE does not read 2. Type 2 in it and press Enter.' && !z.ready);
    ck('...and the time warp line moved to that row\'s speed', z.wt === 'Suggested time warp: 10×.');
    ck('...and the marked action is the one that fixes it', z.now.length === 1 && /RATE does not read 2\. Type 2 in it/.test(z.now[0]));
    await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150); var h0 = (await see()).h; await cmd({ action: 'set_load_rate', mwe_per_min: 2 }); await run(20); await p.waitForTimeout(500); z = await see();
    ck('2 typed: Continue lights, the action is gone and the suggested time warp goes without moving what is below it', z.ready && z.n === zn - 1 && /press Continue/i.test(z.go) && !z.warp && h0 > 0 && Math.abs(z.h - h0) < 1);
    await cmd({ action: 'set_load_rate', mwe_per_min: 20 }); await run(5); await p.waitForTimeout(500); z = await see();
    ck('RATE put back to 20 with the step done: "Press Continue." and "Type 2 in it" are never both on the card', !(/press Continue/i.test(z.go || '') && /Type 2 in it/.test(z.all)) && !(z.ready && /Type 2 in it/.test(z.line || '')));
    if (br) console.log('        after RATE 20: ready ' + z.ready + ', ' + z.go);
    /* the generated "How long this takes depends on the plant" line is for a step with no suggested time warp of its own; Raise Power's last step once drew both */
    await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); await cmd({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 4; }); await run(3);
    await p.waitForFunction(function () { return /Let the plant settle at 100/.test((document.querySelector('#cklRun .ckl-active') || {}).textContent || ''); });
    var two = await p.evaluate(function () { var e = document.querySelector('#cklRun .ckl-active'); return { t: e.textContent, w: e.querySelectorAll('.ckl-short-warp').length }; });
    ck('a step that suggests a time warp has no generated line beside it', two.w === 1 && !/How long this takes|speed control/.test(two.t));
    /* THE RULES: Raise Power 3 with ΔREF low, in range and high. The gauge is set by hand; the layer, the card and the line are the shipped ones */
    await p.evaluate(function () { document.head.insertAdjacentHTML('beforeend', '<style>#ph #cklRun{display:block!important}</style>'); });   // the restart above was not by the page's own button, so the page has the panel put away
    await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'low_power' }); await cmd({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); await run(1);
    await p.evaluate(function () { var v = RD.__dev.service(); v.handleCommand({ action: 'set_load_target', mwe: 90 }); v.handleCommand({ action: 'set_load_rate', mwe_per_min: 2 }); v.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }); v.handleCommand({ action: 'rod_speed', speed: 'slow' }); v.instructor.checklist.idx = 2; v.instructor.checklist.accsState = null; v.instructor.checklist.awaitingAck = false; });
    await p.evaluate(function () { var I = RD.__dev.service().instructor, w = I._shortWhen; I._shortWhen = function () { var s = this._lastSnapshot, k = s.instruments.tavg_tref_dev; var cs = s.control_state, lt = cs.load_target_mwe; if (window.__D != null) { s.instruments.tavg_tref_dev = window.__D / 1.8; cs.load_target_mwe = cs.load_cmd_mwe; /* as if RATE had walked the load there */ } var o = w.call(this); s.instruments.tavg_tref_dev = k; cs.load_target_mwe = lt; return o; }; });
    var rule = async function (D, k) { await p.evaluate(function (D) { window.__D = D; }, D); await run(75);   /* a ΔREF that stands low has turned after 60 s */ await p.evaluate(function (k) { RD.__dev.service().instructor.checklist.accsState && RD.__dev.service().instructor.checklist.accsState.forEach(function (a, i) { a.met = i < k; }); }, k); await run(0.2); await p.waitForTimeout(450);
      return p.evaluate(function () { var q = function (s) { return [].map.call(document.querySelectorAll(s), function (e) { return e.textContent.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-'); }); }, top = document.querySelector('#ph .ckl-short').getBoundingClientRect().top;
        return { lit: q('#ph .ckl-rule-now'), now: q('#ph .ckl-do-now'), line: q('#ph .ckl-line-act')[0], head: q('#ph .ckl-rules-h').join(), at: [].map.call(document.querySelectorAll('#ph .ckl-do li, #ph .ckl-rule, #ph .ckl-alarm, #ph .ckl-chk-h'), function (e) { var r = e.getBoundingClientRect(); return Math.round(r.top - top) + '/' + Math.round(r.height); }).join(' ') }; }); };
    if (!(await p.evaluate(function () { var e = document.querySelector('#ph .ckl-do'); return e && e.getBoundingClientRect().height > 0; }))) await p.click('#ph [data-ckl-line]');
    /* from 10 MW: at 100 MW every OUTPUT row of step 3 is met and the step is done */
    var rl = await rule(-8, 3), rk = await rule(1, 3), rh = await rule(8, 3);
    ck('ΔREF low: only the WITHDRAW rule is lit, under the range it belongs to, and the closed line says the button and the number to let go at', rl.lit.length === 1 && /hold WITHDRAW until it reads above −5\.0, then let go/.test(rl.lit[0]) && rl.now.length === 1 && /ΔREF to stay in range/.test(rl.now[0]) && /^ΔREF is low\. Hold WITHDRAW until it reads above −5\.0, then let go\./.test(rl.line), rl);
    ck('ΔREF in range: no rule is lit, and the closed line says what to keep', !rk.lit.length && /^Wait for OUTPUT to read 90 MW\. Keep ΔREF between −7\.0 and \+7\.0/.test(rk.line), rk);
    ck('ΔREF high: INSERT instead', rh.lit.length === 1 && /hold INSERT until it reads below \+5\.0/.test(rh.lit[0]) && /^ΔREF is high\. Hold INSERT/.test(rh.line), rh);
    ck('...and no line of the actions, the rules, the alarms or the time line moves or changes its height between the three', rl.at.length > 20 && rl.at === rk.at && rk.at === rh.at);
    /* THE COUNT after a set, in the room of the pace (Lower Power 2; Raise Power has no pace since 2026-12-25); then Cooldown 11, SPRAY switched off once its row was met: the action that switches it on stays away (newcomer, 2026-12-24) */
    await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); await cmd({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); await p.evaluate(function () { var c = RD.__dev.service(); c.instructor.checklist.idx = 1; c.handleCommand({ action: 'set_load_target', mwe: 75 }); }); await run(3);
    var cnt = function () { return p.evaluate(function () { var q = function (s) { return [].map.call(document.querySelectorAll(s), function (e) { return e.textContent.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-'); }); }, top = document.querySelector('#ph .ckl-short').getBoundingClientRect().top;
      return { lit: q('#ph .ckl-rule-now'), line: q('#ph .ckl-line-act')[0], at: [].map.call(document.querySelectorAll('#ph .ckl-do li, #ph .ckl-rule, #ph .ckl-alarm, #ph .ckl-chk-h'), function (e) { var r = e.getBoundingClientRect(); return Math.round(r.top - top) + '/' + Math.round(r.height); }).join(' ') }; }); };
    await p.waitForTimeout(450); var r0 = await cnt();
    await p.evaluate(function () { var I = RD.__dev.service().instructor, w = I._doWait; window.__W = { i: 3, k: RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0].steps[1].do.findIndex(function (d) { return d.wait_s && !d.fix; }), el: 20, need: 60 }; I._doWait = function () { return window.__W || w.call(this); }; });
    await run(0.2); await p.waitForTimeout(450); var rw = await cnt(); await p.evaluate(function () { window.__W = null; });
    ck('the wait after a set: only the count is lit, the closed line says it, and nothing on the card moves', rw.lit.length === 1 && /^Wait a plant-minute: 20 of 60 plant-seconds\./.test(rw.lit[0]) && /^Wait a plant-minute: 20 of 60/.test(rw.line) && r0.at.length > 20 && rw.at === r0.at, [rw.lit, rw.line, rw.at, r0.at]);
    var spr = await p.evaluate(function () { var P = RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_cooldown'; })[0], st = P.steps[10], el = document.createElement('div'), f = RD.__dev.cklShortDo;
      return [1, 2].map(function (n) { el.innerHTML = f(st, { step_index: 10, accs: st.accs.map(function (a, i) { return { met: i < n }; }), do_met: st.do.map(function (d) { return !d.until || !d.fix; }), when_on: [], do_ever: [] }, false); return /OFF is lit under SPRAY/.test(el.textContent.replace(/\u00a0/g, ' ')); }); });
    ck('Cooldown 11: "OFF is lit under SPRAY" shows while the pressure row is open and not once it is met', spr[0] === true && spr[1] === false, spr);
    if (br) console.log('        ' + [rl.at, rk.at, rh.at].join(' | ') + ' ' + rl.line + ' / ' + rk.line + ' / ' + rk.lit.join());
    /* the action that puts a thing right has a "!" and takes no number */
    await p.evaluate(function () { window.__D = null; var c = RD.__dev.service(); c.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'low_power' }); c.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); c.handleCommand({ action: 'set_load_rate', mwe_per_min: 20 }); c.instructor.checklist.idx = 2; c.instructor.checklist.accsState = null; }); await run(3); await p.waitForTimeout(450);
    var fx = await p.evaluate(function () { var l = document.querySelectorAll('#ph .ckl-do-fix'), c = l[0] && getComputedStyle(l[0], '::before').content; return { n: l.length, c: c, now: !!(l[0] && l[0].querySelector('.ckl-now')), inc: l[0] && l[0].getAttribute('data-n') }; });
    ck('an action that puts something right is marked "!", or "Now" in a step with a range, and takes no number', fx.n >= 1 && (fx.now ? fx.c === 'none' : fx.c === '"!"') && fx.inc === null, fx);
    await p.close();
    /* a touch screen at phone width: its number pad has no Enter key */
    p = await b.newPage({ viewport: { width: 393, height: 800 }, hasTouch: true, isMobile: true }); for (var old of [false, true]) {   // the classic board's boxes have a Set key, the phone board's have Enter
    await p.goto(URL + (old ? '' : '&board=new')); await p.waitForSelector('#cklRun', { state: 'attached' }); if (br) await p.evaluate(function (x) { (0, eval)(x); }, BREAKS[br]);
    await cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); await cmd({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 1; }); await run(3);
    await p.waitForFunction(function () { return /Type 75/.test(document.getElementById('cklRun').textContent); });
    var ph = await p.evaluate(function () { return { t: document.getElementById('cklRun').textContent, s: RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0].steps[1].do[1].t }; });
    if (!old) ck('on the phone board the card says "press Enter", the key of its boxes', /Type 75 in Load and press Enter\./.test(ph.t) && !/\bSet\b/.test(ph.t), ph.t.slice(0, 200));
    else ck('on the classic board, touch, phone width, the card says "press Enter or Set"; the stored text does not', /Type 75 in LOAD and press Enter or Set\./.test(ph.t) && !/press Enter\./.test(ph.t) && /press Enter\.$/.test(ph.s)); }
    await p.close(); return { n: n, bad: bad }; 
  }
  /* THE LAYOUT IS NOT READ ON EVERY PAINT while a reader has More open and a row ticks: the wait to bring the live row up is taken up again when they scroll
   * or press More. Lower Power 4 on a frozen plant, its first row met; 20 broadcasts, a paint each. The injection serves the page the old line of ui/app.js. */
  async function paints(old) {   // 1500 high, so that the whole step fits: at 1000 the open text began under the edge of the panel, at 1300 an 8 px scroll settled the wait, and the injection read nothing (2026-12-26)
    var p = await b.newPage({ viewport: { width: 1600, height: 1500 } }), hit = 0; p.setDefaultTimeout(15000);
    if (old) await p.route(/\/ui\/app\.js/, function (q) { var s = require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8'), n = s.replace('cklState.livePend = false; cklState.moreHeld = true; return;', 'return;'); hit = n !== s; q.fulfill({ contentType: 'text/javascript', body: n }); });
    await start(p); await go(p, 4); await p.mouse.move(5, 5); await p.waitForTimeout(5300);   // open on arrival
    var o = await p.evaluate(async function () {
      var v = RD.__dev.service(), c = v.instructor.checklist, cast = function () { v._broadcast(v._assembleWithInstructor()); return new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(ok); }); }); }; v.stop(); v.running = false;
      Object.assign(c.proc.steps[3].accs[0], { p: 'power_pct', op: '>', v: 0, tol: undefined });   // a row the frozen plant meets, so it stays ticked
      c.accsState = c.proc.steps[3].accs.map(function (e, i) { return { streak: 0, met: i < 1, obs: null, graded_by: null, bag: null, implied: false, overtaken: false, otStreak: 0, voided: null }; });
      for (var i = 0; i < 4; i++) await cast();
      var g = Element.prototype.getBoundingClientRect, n = 0; Element.prototype.getBoundingClientRect = function () { if (this.classList.contains('ckl-why-body')) n++; return g.call(this); };
      for (i = 0; i < 20; i++) await cast(); Element.prototype.getBoundingClientRect = g; return { reads: n, open: !!document.querySelector('.ckl-more-box .ckl-why-body') }; });
    await p.click('[data-ckl-whyfold]'); await p.mouse.move(5, 5); await p.waitForTimeout(300); await p.evaluate(function () { var v = RD.__dev.service(); v._broadcast(v._assembleWithInstructor()); }); await p.waitForTimeout(300);
    o.up = await p.evaluate(function () { var l = document.getElementById('cklLog').getBoundingClientRect(), k = document.querySelector('.ckl-short .ckl-ack-row').getBoundingClientRect(), r = document.querySelector('.ckl-active .ckl-do-now').getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= Math.min(l.bottom, k.top) + 1; });
    o.hit = hit; await p.close(); return o;
  }
  /* THE LOOK, after a first-time reader's report (2026-12-24): one block for the desktop card and the phone form, one for the page a phone shows today */
  async function start(p, br, q, id) {
    await p.goto(URL + (q || '')); await p.waitForSelector('#mainMenuBtn', { state: 'attached' });
    await p.evaluate(function () { var o = document.getElementById('missionOverlay'); if (o) o.hidden = true; RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); document.getElementById('manualBtn').click(); });
    await p.waitForSelector('#manualNav [data-msec="procedures"]', { state: 'attached' }); await p.evaluate(function () { document.querySelector('#manualNav [data-msec="procedures"]').click(); });
    await p.waitForSelector('#manualContent [data-checklist="' + (id || 'pwr_lower_power') + '"]', { state: 'attached' }); if (br) await p.evaluate(function (x) { (0, eval)(x); }, LOOK[br] || PLACE[br]);
    await p.evaluate(function (id) { document.querySelector('#manualContent [data-checklist="' + (id || 'pwr_lower_power') + '"]').click(); }, id); await p.waitForSelector('.ckl-short', { state: 'attached' });
  }
  var run2 = function (p, s) { return p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = true; var t = v.simTime; while (v.simTime - t < s) v.tick(); v.running = false; }, s); };
  /* THE CARD HAS THE PANEL (2026-12-26, the new board: "Needs attention" is its list): it scrolled in the upper half over an empty lower half, because "Needs attention" grew as fast. Its room is kept: no line that goes moves Continue. */
  async function panel(css) {
    var p = await b.newPage({ viewport: { width: 1863, height: 998 } }); p.setDefaultTimeout(15000); await start(p, null, '&board=new'); await go(p, 3); if (css) await p.addStyleTag({ content: css });
    var r = await p.evaluate(async function () {
      var v = RD.__dev.service(), N = function () { return document.getElementById('ccNeed'); }, h = function () { return Math.round(N().getBoundingClientRect().height); }, H = {}, step = v.instructor.checklist.idx; v.stop();
      var draw = function (ids) { var s = v._assembleWithInstructor(); s.alarms = ids.map(function (id) { return { id: id, state: 'unacked', priority: 'warning', tile_label: id }; }); RD.BoardCards.tick(s); };
      draw([]); H.none = h(); draw(['pzr_level_high', 'sg_level_high', 'turbine_trip', 'low_tavg', 'hotwell_lvl_hi']); H.lines = N().querySelectorAll('.cc-todo').length; H.many = h(); draw([]); H.after = h(); v.instructor.checklist.idx = step + 1; draw([]); H.next = h();
      var l = document.getElementById('cklLog').getBoundingClientRect(), k = document.getElementById('cklBtns').getBoundingClientRect(); H.log = Math.round(l.height); H.room = Math.round(k.top - l.top); return H; });
    await p.close(); r.fills = r.next < 110 && r.room - r.log - r.next <= 24; r.keeps = r.none >= 62 && r.lines === 3 && r.many > r.none && r.after === r.many && r.next < r.many; return r;
  }
  var go = async function (p, n) { await p.evaluate(function (n) { RD.__dev.service().instructor.checklist.idx = n - 1; }, n); await run2(p, 3); await p.waitForTimeout(400); };
  /* the card as drawn: what is cut off, what says so, where More's text is, every box's scroll */
  var card = function (p) { return p.evaluate(function () {
    var q = function (s) { return document.querySelector('.ckl-short ' + s); }, vis = function (e) { return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, r = function (e) { return e.getBoundingClientRect(); };
    var lum = function (c) { return [0, 1, 2].reduce(function (a, i) { var v = c[i] / 255; return a + [.2126, .7152, .0722][i] * (v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); }, 0); }, rgb = function (s) { var m = s.match(/[\d.]+/g).map(Number); return m.length < 4 ? m.concat(1) : m; };
    var contrast = function (e) { var bg = [0, 0, 0], st = [], o = 1; for (var x = e; x; x = x.parentElement) { st.unshift(rgb(getComputedStyle(x).backgroundColor)); o *= +getComputedStyle(x).opacity; } st.forEach(function (c) { bg = bg.map(function (v, i) { return v + (c[i] - v) * c[3]; }); });
      var f = rgb(getComputedStyle(e).color).map(function (v, i) { return i > 2 ? v : bg[i] + (v - bg[i]) * o; }), a = lum(f), b = lum(bg); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
    var log = document.getElementById('cklLog'), ack = q('.ckl-ack-row'), pv = ack.previousElementSibling, body = q('.ckl-why-body'), done = q('.ckl-do-done'), c = q('.wt-continue'), w = q('.wt-rewind'), cs = c && getComputedStyle(c), t = q('.ckl-warps'), box = document.getElementById('ph') || document.getElementById('cklRun');
    var sc = [], e = log.parentElement; for (; e; e = e.parentElement) sc.push(e.scrollTop);
    return { cut: vis(pv) && r(pv).bottom > r(ack).top + 2, cue: vis(q('.ckl-more-cue')), under: r(q('.ckl-why-tog')).bottom > r(log).bottom + 2, ack: r(ack).top, more: body ? { below: r(body).top - r(ack).bottom, h: r(body).height } : null,
      up: sc.join(), top: log.scrollTop, now: document.querySelectorAll('.ckl-do-now').length, done: done ? contrast(done) : null, tick: t && r(t).top - r(q('.ckl-do')).top, head: [].some.call(document.querySelectorAll('.ckl-short *'), function (x) { return /^Checks?\b/.test(x.textContent.trim()) || /Check/.test(getComputedStyle(x, '::before').content); }),
      rows: [].map.call(document.querySelectorAll('.ckl-do > li:not(.ckl-fold)'), function (x) { var g = document.createRange(); g.selectNodeContents(x.querySelector('.ckl-cond') || x); var tx = [].filter.call(x.querySelectorAll('*'), function (y) { return !y.closest('.ckl-mark') && !y.closest('.ckl-rules'); }); return { c: x.className, no: getComputedStyle(x, '::before').content, x: parseFloat(getComputedStyle(x).paddingLeft) + parseFloat(getComputedStyle(x).borderLeftWidth), rings: x.querySelectorAll('.ckl-mark svg').length }; }), warp: vis(q('.ckl-short-warp')) ? q('.ckl-short-warp').textContent : '',
      cont: c && { bg: cs.backgroundColor, color: contrast(c), edge: cs.borderTopColor, off: c.disabled }, rew: { edge: getComputedStyle(w).borderTopColor }, text: box.innerText, wide: Math.max.apply(null, [].map.call(document.querySelectorAll('.ckl-short *'), function (x) { return r(x).right; })) - r(box).right,
      ends: [].map.call(document.querySelectorAll('.ckl-do li, .ckl-alarm, .ckl-txt, .ckl-line span'), function (x) { return x.textContent; }).join(' | '), lineTop: q('.ckl-line') && r(q('.ckl-line')).top - r(box).top }; }); };
  var says = function (t, re) { return (t.match(re) || []).length; };
  async function look(br) {
    var bad = [], n = 0, ck = function (t, ok, note) { n++; if (!ok) bad.push(t); if (!br) console.log((ok ? '  PASS  ' : '  FAIL  ') + t + (ok || note == null ? '' : '\n        ' + JSON.stringify(note))); };
    var p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.setDefaultTimeout(15000); await start(p, br); await go(p, 1); var c = await card(p), d1 = c;
    ck('step 1 marks one action, and it types and enters the number', c.now === 1 && !/^\s*Press Enter\.\s*$/m.test(c.text), c.text);
    ck('no "Checks" heading on the card', c.head === false);
    ck('at 1× a 1× step says nothing about the time warp', c.warp === '' && !/time warp/i.test(c.text), c.warp);
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_speed', value: 10 }); }); await run2(p, 1); await p.waitForTimeout(400); c = await card(p);
    ck('...with the clock at 10× it advises 1×, and nothing below it moves', c.warp === 'Suggested time warp: 1×.' && Math.abs(c.tick - d1.tick) < 0.5, [c.warp, c.tick, d1.tick]);
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_speed', value: 1 }); RD.__dev.service().handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 638 }); }); await run2(p, 5); await p.waitForTimeout(400); var lit = await card(p);
    ck('the step done: "Press Continue" is said once on the desktop card', !lit.cont.off && says(lit.text, /press continue/gi) === 1, lit.text);
    await go(p, 2); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_load_target', mwe: 75 }); }); await run2(p, 3); await p.waitForTimeout(400); c = await card(p); var dark = c;
    ck('a finished action reads at 4.5 to 1 or better on the desktop card', c.done >= 4.5, c.done);
    /* THE MARKS (owner, 2026-12-26: "keep the numbers and put a circle to the left of the number", "Only the in work workstep should have a circle"): in every state of a step the number stays, and the words start at the same place with a circle, a circle X or nothing */
    var rows = function (z) { var num = z.rows.filter(function (x) { return !/ckl-do-fix/.test(x.c); }); return { no: num.every(function (x, i) { return x.no === 'attr(data-n) "."' || x.no.replace(/["\s]/g, '') === (i + 1) + '.'; }), x: num.every(function (x) { return x.x === num[0].x; }), kinds: num.map(function (x) { return /ckl-do-now/.test(x.c) ? 'O' : /ckl-do-done/.test(x.c) ? 'X' : '-'; }).join(''), rings: num.every(function (x) { return x.rings === (/ckl-do-next/.test(x.c) ? 0 : 1); }) }; }, m1 = rows(d1), m2 = rows(c), m0 = rows(lit);
    ck('every workstep keeps its number, and nothing shifts between circle, circle X and none', [m0, m1, m2].every(function (m) { return m.no && m.x && m.rings; }), [m0, m1, m2, c.rows]);
    ck('...one circle on the one in work; when all are done only X marks', (m1.kinds.match(/O/g) || []).length === 1 && (m2.kinds.match(/O/g) || []).length === 1 && /^X+$/.test(m0.kinds), [m0.kinds, m1.kinds, m2.kinds]);
    ck('no number is parted from its unit', /75\u00a0MW/.test(c.ends) && /2\u00a0plant\u2011minutes/.test(c.ends) && !/plant-(?:minute|second|hour)/.test(c.ends) && !/\d (?:°F|%|MW|psi|times|plant-)/.test(c.ends), c.ends);
    var at = c.up; await p.click('[data-ckl-whyfold]'); await p.waitForTimeout(300); var sh = await card(p); await p.click('[data-ckl-whyfold]'); await p.waitForTimeout(400); c = await card(p); ck('desktop: More shut and opened again, its text under Continue, the page unmoved', !sh.more && c.more && c.more.below >= 0 && c.more.h > 40 && c.up === at && sh.up === at, [sh, c.more]);
    await p.evaluate(function () { document.getElementById('cklLog').scrollTop = 0; }); await run2(p, 40); await p.waitForTimeout(500); c = await card(p); ck('...the reader is at the top, the plant redraws the card, it stays', c.top < 2 && !!c.more, c.top);
    await p.click('[data-ckl-whyfold]'); await p.waitForTimeout(200);
    if (br && !(FAR[br] > 1)) { await p.close(); return { n: n, bad: bad }; }
    /* every action of every short step on the closed line, at 360 px, in the font this machine has */
    for (var w of [393, 360]) {
      await p.evaluate(function (w) { var d = document.getElementById('ph') || document.createElement('div'); d.id = 'ph'; d.className = 'ckl-phone'; d.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;padding:8px;box-sizing:border-box;width:' + w + 'px'; document.body.appendChild(d); d.appendChild(document.getElementById('cklRun')); }, w);
      if (w === 360) { var long = await p.evaluate(function () { var S = RD.CklShort, o = [], el = document.querySelector('#ph .ckl-line-act'), was = el.textContent; RD.MANUAL_PROCEDURES.pwr2.forEach(function (q) { q.steps.forEach(function (s, i) { if (S.is(s)) s.do.forEach(function (a) { [a.line || S.bare(a, a.t)].concat(a.t_1m ? a.t_1m.split('{pred}').join('211').split('{stop}').join('208') : []).forEach(function (t) { el.textContent = S.nb(S.lineText(t).replace(/press Enter\b/g, 'press Enter or Set')); if (el.scrollHeight > el.clientHeight + 1 || el.clientHeight > 56) o.push(q.id + ' ' + (i + 1) + ': ' + t); }); }); }); }); el.textContent = was; return o; }); ck('360 px: every action of every short step fits the closed line, "or Set" included', !long.length, long); }
      if (w === 360) { await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150); var whole = await p.evaluate(function () { var o = [], g = document.querySelector('#ph .ckl-line-goal'), was = g.textContent; RD.MANUAL_PROCEDURES.pwr2.forEach(function (q) { q.steps.forEach(function (s, i) { g.textContent = s.text; if (!g.clientHeight || g.scrollHeight > g.clientHeight + 1) o.push(q.id + ' ' + (i + 1)); }); }); g.textContent = was; return o; }); ck('360 px: the open step shows the whole goal, in every step of every walkthrough', !whole.length, whole);
        await go(p, 4); await run2(p, 2); await p.waitForTimeout(300); if (await p.evaluate(function () { return !document.querySelector('#ph .ckl-phone-open') && !document.getElementById('ph').classList.contains('ckl-phone-open'); })) await p.click('#ph [data-ckl-line]');
        var tabs = function (p) { return p.evaluate(function () { var h = document.querySelector('#ph .ckl-tab'), e = document.querySelector('#ph .ckl-line-tab'); return [h ? h.getClientRects().length : 0, e ? e.getClientRects().length : 0]; }); }, tab = await tabs(p); ck('...and names no tab: this board has none', !tab[0] && !tab[1], tab); await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150); }
      for (var k of [1, 5]) { await go(p, k); await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(250); c = await card(p);
        ck(w + ' px, step ' + k + ': opened, "scroll for more" shows exactly when something of the step or the line "More information" is cut off', (c.cut || c.under) === c.cue && (k !== 5 || c.cut), [c.cut, c.under, c.cue]);
        ck('...the step number is said once, and the head above it takes 50 px or less', says(c.text, /\bstep \d of 5\b|\b\d\/5\b/gi) === 1 && c.lineTop - 8 <= 50, [c.lineTop, c.text.slice(0, 120)]);
        if (k === 5) { await p.evaluate(function () { document.getElementById('cklLog').scrollTop = 1e5; }); await p.waitForTimeout(200); c = await card(p); ck('...and at its end the hint is gone', !c.cut && !c.under && !c.cue, [c.cut, c.under, c.cue]); }
        await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(150); }
    }
    await go(p, 2); await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(200); c = await card(p);
    ck('phone form: an unlit Continue looks as on the desktop card, its edge no brighter than Rewind step\'s', c.cont.off && c.cont.bg === dark.cont.bg && c.cont.edge === dark.cont.edge && c.cont.color === dark.cont.color, [c.cont, dark.cont]);
    ck('phone form: a finished action reads at 4.5 to 1 or better', c.done >= 4.5, c.done);
    await p.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 0; }); await run2(p, 3); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 663 }); /* step 1 opens again with 638 in the box, so it asks for 25 more */ }); await run2(p, 5); await p.waitForTimeout(500); c = await card(p);
    ck('...a lit one is solid, the same green as on the desktop card', !c.cont.off && c.cont.bg === lit.cont.bg && !/, 0\)/.test(c.cont.bg), [c.cont, lit.cont]);
    ck('...and "Press Continue" is said once on the open step', says(c.text, /press continue/gi) === 1, c.text); await p.click('#ph [data-ckl-line]'); await p.waitForTimeout(200); c = await card(p); ck('...and once on the closed line', says(c.text, /press continue/gi) === 1, c.text);
    await p.close(); if (br && br !== 'tab_twice' && FAR[br] < 3) return { n: n, bad: bad };
    /* the new board has tabs: the open step names its tab once. In Lower Power no step has one tab over its list since the panel has four (2026-12-27: LOAD, BORON and the rods stand over the tabs), so Pressure Control is read */
    p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.setDefaultTimeout(15000); await start(p, br, '&board=new', 'pwr_pressure_control'); await p.evaluate(function () { var d = document.createElement('div'); d.id = 'ph'; d.className = 'ckl-phone ckl-phone-open'; d.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;padding:8px;box-sizing:border-box;width:360px'; document.body.appendChild(d); d.appendChild(document.getElementById('cklRun')); });
    await go(p, 1); tab = await tabs(p); ck('new board, 360 px: the open step names the tab once, as the heading of its actions', tab[0] === 1 && tab[1] === 0, tab); await p.close(); if (br === 'tab_twice') return { n: n, bad: bad };
    /* THE DEFAULT BOARD, 2026-12-26: its phone page scrolls and holds the card; the phone board opens it in a sheet (verify_phone_cards_ui.js) */
    for (var z of [[393, 760], [360, 640]]) { var o = { viewport: { width: z[0], height: z[1] }, hasTouch: true, isMobile: true }, nm = z.join('x') + ' page, '; p = await b.newPage(o); p.setDefaultTimeout(15000); await start(p, br, ''); await p.evaluate(function () { document.querySelectorAll('.manual-overlay, #manualOverlay').forEach(function (e) { e.hidden = true; }); });
      for (k of [2, 5]) { await go(p, k); await p.evaluate(function () { document.getElementById('cklRun').scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(200); c = await card(p); at = c.up;
        ck(nm + 'step ' + k + ': the hint shows what is cut off, nothing runs over the edge', c.cut && c.cue && c.wide < 1, [c.cut, c.cue, c.wide]);
        await p.evaluate(function () { document.getElementById('cklLog').scrollTop = 1e5; }); await p.waitForTimeout(150); await p.tap('[data-ckl-whyfold]'); await p.waitForTimeout(450); c = await card(p); var c2 = c; await p.tap('[data-ckl-whyfold]'); await p.waitForTimeout(300); c = await card(p); ck('...More shuts and opens under Continue, and the page does not move', !c2.more && c.more && c.more.below >= 0 && c2.up === at && c.up === at, [c2.up, c.more, c.up, at]); }
      ck(nm + 'an unlit Continue is the quiet one of the desktop card, the step number is said once', c.cont.edge === dark.cont.edge && c.cont.bg === dark.cont.bg && says(c.text, /\bstep \d of 5\b|\b\d\/5\b/gi) === 1, [c.cont, dark.cont]); await p.close(); }
    return { n: n, bad: bad };
  }
  /* MORE INFORMATION UNDER CONTINUE (owner, 2026-12-26: "You could put more info below the continue bar"): at every step Continue is in view on arrival; the fold is under it on the screen and for the Tab key; a press
   * on the fold moves neither; a line that comes with the plant stays over Continue, also with the fold shut; the choice outlives a reload; a browser that keeps nothing still keeps it for the visit. */
  async function place(br) {
    var bad = [], n = 0, ck = function (t, ok, note) { n++; if (!ok) bad.push(t); if (!br) console.log((ok ? '  PASS  ' : '  FAIL  ') + t + (ok || note == null ? '' : '\n        ' + JSON.stringify(note))); };
    var at = function (p) { return p.evaluate(function () { var q = function (s) { return document.querySelector('.ckl-active ' + s); }, r = function (e) { return e.getBoundingClientRect(); }, l = document.getElementById('cklLog'), k = q('.ckl-ack-row'), m = q('.ckl-more-box'), y = q('.ckl-more-say'), nx = document.querySelector('.bp-next'), f = q('.fb-step');
      return { row: Math.round(r(k).top), seen: r(k).top >= r(l).top - 1 && r(k).bottom <= Math.min(r(l).bottom, innerHeight) + 1, below: r(m).top >= r(k).bottom - 1 && !!(k.compareDocumentPosition(m) & 4), last: !f || r(f).top >= r(m).bottom - 1, say: y ? r(y).height > 0 && !!(y.compareDocumentPosition(k) & 4) && !m.contains(y) : null, open: !!q('.ckl-why-body'), line: !!nx && nx.getClientRects().length > 0 && r(nx).bottom <= innerHeight && r(nx).top >= 0 }; }); };
    var press = async function (p) { await p.evaluate(function () { document.querySelector('.ckl-active [data-ckl-whyfold]').click(); }); await p.waitForTimeout(300); };
    var p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(15000); await start(p, br);
    await p.evaluate(function () { RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0].steps.forEach(function (st) { st.more_if = [{ own: true, say: 'A line that comes with the plant.' }]; }); var o = RD.InstructorLayer.prototype, g = RD.__dev.service()._assembleWithInstructor; RD.__dev.service()._assembleWithInstructor = function () { var s = g.apply(this, arguments); if (s.instructor && s.instructor.checklist) s.instructor.checklist.more_on = [true]; return s; }; });
    var out = [], moved = [], put = [], says = [];
    for (var k = 1; k <= 5; k++) { await go(p, k); await p.evaluate(function () { document.getElementById('cklLog').scrollTop = 0; }); await p.waitForTimeout(100); var a = await at(p); await press(p); var c = await at(p); await press(p); var d = await at(p);
      if (!a.seen) out.push(k); if (!a.below || !d.last) put.push([k, a]); if (Math.abs(c.row - a.row) > 1 || Math.abs(d.row - a.row) > 1 || c.open || !d.open) moved.push([k, a.row, c.row, d.row]); if (!a.say || !c.say) says.push([k, a.say, c.say]); }
    ck('1280x720: Continue is in view on arrival at every step of Lower Power', !out.length, out); ck('..."More information" stands under it, and the feedback line under that', !put.length, put);
    ck('...a press on "More information" does not move Continue', !moved.length, moved); ck('...a line that comes with the plant stands over Continue, with the fold open or shut', !says.length, says);
    /* a panel that ends just under Continue: nothing of the step is covered, the hint says there is more */
    var hint = await p.evaluate(async function () { var l = document.getElementById('cklLog'), was = l.style.cssText, k = document.querySelector('.ckl-active .ckl-ack-row'), e = document.querySelector('.ckl-active .ckl-more-cue'); RD.__dev.service().stop(); k.style.position = 'static'; l.scrollTop = 0; l.style.cssText = was + ';flex:none;max-height:none;height:' + Math.ceil(k.getBoundingClientRect().bottom - l.getBoundingClientRect().top + 4) + 'px'; k.style.position = ''; await new Promise(function (d) { setTimeout(d, 300); }); var o = getComputedStyle(e).display !== 'none', f = l.classList.contains('ckl-more'); l.style.cssText = was; return [o, f]; });
    ck('...with only "More information" under the panel\u2019s edge, "scroll for more" shows and nothing is faded', hint[0] && !hint[1], hint);
    await p.evaluate(function () { var v = RD.__dev.service(); v.stop(); var c = document.querySelector('.ckl-active .wt-continue'); c.disabled = false; c.focus({ preventScroll: true }); }); await p.keyboard.press('Tab');
    ck('...and the Tab key goes from Continue to "More information"', await p.evaluate(function () { return !!document.activeElement && document.activeElement.hasAttribute('data-ckl-whyfold'); }));
    await press(p); await start(p, br); await go(p, 1); var e1 = (await at(p)).open; await press(p); await start(p, br); await go(p, 1); var e2 = (await at(p)).open; ck('shut, it is shut after a reload; opened, open after the next', !e1 && e2, [e1, e2]); await p.close();
    if (br) return { n: n, bad: bad };
    p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(15000); var err = []; p.on('pageerror', function (e) { err.push(e.message); });
    await p.addInitScript(function () { ['getItem', 'setItem'].forEach(function (f) { var o = Storage.prototype[f]; Storage.prototype[f] = function (k) { if (k === 'rd_more_open') throw new Error('blocked'); return o.apply(this, arguments); }; }); });
    await start(p); await go(p, 1); var b1 = (await at(p)).open; await press(p); await go(p, 2); var b2 = (await at(p)).open; ck('a browser that keeps nothing: open at first, shut on the next step once shut, no error', b1 && !b2 && !err.length, [b1, b2, err]); await p.close();
    /* the step line and its sheet are the new board's phone page; the old board's page is read in `look` */
    for (var z of [[390, 844], [360, 740]]) { p = await b.newPage({ viewport: { width: z[0], height: z[1] }, hasTouch: true, isMobile: true }); p.setDefaultTimeout(15000); await start(p, null, '&board=new'); var lost = [], mv = [];
      for (k = 1; k <= 5; k++) { await go(p, k); await p.evaluate(function () { RD.BoardPhone.open('instructor'); }); await p.waitForTimeout(150); a = await at(p); await press(p); c = await at(p); await press(p); if (!a.line || !a.below) lost.push([k, a]); if (Math.abs(c.row - a.row) > 1) mv.push([k, a.row, c.row]); }
      ck('new board, ' + z.join('x') + ': the step line has its Continue at every step, the card has "More information" under Continue, and a press on it moves nothing', !lost.length && !mv.length, [lost, mv]); await p.close(); }
    return { n: n, bad: bad };
  }
  /* THE CIRCLE AND THE OUTLINE TOGETHER (critic of 1.12.0-rc4, 2026-12-27: Raise Power 1 had the circle on "Press TRIP BLOCKS" and nothing outlined, because Continue was lit). The five worksteps, with the player's own clicks, desktop and phone */
  async function outline(br) {
    var bad = [], n = 0, ck = function (t, ok, note) { n++; if (!ok) bad.push(t); if (!br) console.log((ok ? '  PASS  ' : '  FAIL  ') + t + (ok || note == null ? '' : '\n        ' + JSON.stringify(note))); };
    for (var z of [[1600, 1000], [390, 844]]) {
      var p = await b.newPage(z[0] < 600 ? { viewport: { width: z[0], height: z[1] }, hasTouch: true, isMobile: true } : { viewport: { width: z[0], height: z[1] } }); p.setDefaultTimeout(15000); await start(p, null); if (br) await p.evaluate(function (x) { (0, eval)(x); }, OUTLINE[br]);
      await p.evaluate(function () { document.querySelectorAll('.manual-overlay, #manualOverlay').forEach(function (e) { e.hidden = true; }); });
      var see = async function () { await p.waitForTimeout(450); return p.evaluate(function () { var g = [].slice.call(document.querySelectorAll('.ckl-step-glow')).filter(function (e) { return !e.closest('.bd-pop'); })/* the list's own rows keep their ring (OWNER, 2026-09-14) */, T = RD.PwrBoard.revealControl('Trip Blocks'), X = document.querySelector('#oomWin [data-oom="close"]'), c = document.querySelector('.ckl-do-now, .ckl-do li .ckl-mark-now'); c = c && c.closest('li');
        return [c ? c.textContent.replace(/\u00a0/g, ' ').slice(0, 24) : 'no circle', g.map(function (e) { var r = e.getBoundingClientRect(); return (e === T || T && T.contains(e) ? 'TRIP BLOCKS' : e === X ? 'close' : 'other') + (r.width > 0 && r.height > 0 ? '' : ' unseen'); }).join() || 'dark', document.querySelector('.ckl-step .wt-continue').disabled ? 'dark' : 'lit'].join(' / '); }); };
      var put = async function (ic, id, i) { await p.evaluate(function (a) { var v = RD.__dev.service(); v.stop(); v.running = false; v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: a[0] }); v.handleCommand({ action: 'start_checklist', procedure_id: a[1] }); var I = v.instructor, k = I.checklist; k.idx = a[2]; k.accsState = null; v.running = true; v.tick(); v.running = false; if (!window.__lit) { window.__lit = 1; var st0 = function () { var k = RD.__dev.service().instructor.checklist; return k.proc.steps[k.idx].accs; }, o = RD.InstructorLayer.prototype, g = o.getSnapshotBlock; /* every check met and Continue lit; the lists that are open, and what follows from them, stay the page's own */ o.getSnapshotBlock = function () { var s = g.apply(this, arguments), c = s && s.checklist; if (c && !c.complete) { c.accs = st0().map(function (q, i) { return Object.assign({}, (c.accs || [])[i], { met: true }); }); c.awaiting_ack = true; c.trip_notice = null; } return s; }; } v._broadcast(v._assembleWithInstructor()); }, [ic, id, i]); };
      var tb = async function () { await p.evaluate(function () { RD.PwrBoard.revealControl('Trip Blocks').scrollIntoView({ block: 'center' }); }); var r = await p.evaluate(function () { var q = RD.PwrBoard.revealControl('Trip Blocks').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await p.mouse.click(r[0], r[1]); await p.evaluate(function () { var v = RD.__dev.service(); v._broadcast(v._assembleWithInstructor()); }); };
      var o = []; await put('low_power', 'pwr_raise_power', 0); o.push(await see()); await tb(); o.push(await see()); await tb(); o.push(await see());
      ck(z.join('x') + ', Startup Part 3 step 1: "press TRIP BLOCKS" and "again to close" are outlined in their turn with Continue lit, and nothing after', /TRIP BLOCKS.* \/ TRIP BLOCKS \/ lit$/.test(o[0]) && /^Press TRIP BLOCKS again.* \/ TRIP BLOCKS \/ lit$/.test(o[1]) && /^no circle \/ dark \/ lit$/.test(o[2]), o);
      for (var i of [8, 15]) { o = []; await put('hot_zero_power', 'pwr_startup', i); await tb(); o.push(await see()); await tb(); o.push(await see()); ck(z.join('x') + ', Startup Part 2 step ' + (i + 1) + ': with the list open "press TRIP BLOCKS to close" is outlined, closed nothing is', /^Check.* \/ TRIP BLOCKS \/ lit$/.test(o[0]) && /^no circle \/ dark \/ lit$/.test(o[1]), o); }
      o = []; await put('hot_zero_power', 'pwr_startup', 11); await p.evaluate(function () { RD.OneOverM.open(); var v = RD.__dev.service(); document.dispatchEvent(new Event('click')); v._broadcast(v._assembleWithInstructor()); }); o.push(await see()); await p.click('#oomWin [data-oom="close"]'); await p.evaluate(function () { var v = RD.__dev.service(); v._broadcast(v._assembleWithInstructor()); }); o.push(await see());
      ck(z.join('x') + ', Startup Part 2 step 12: with the plot window open its \u2715 is outlined, closed nothing is', /^Close the 1\/M.* \/ close \/ lit$/.test(o[0]) && /^no circle \/ dark \/ lit$/.test(o[1]), o); await p.close(); }
    return { n: n, bad: bad };
  }
  var one = (process.argv.find(function (a) { return /^--break=/.test(a); }) || '').slice(8), only = process.argv.indexOf('--look') >= 0, clean = process.argv.indexOf('--clean') >= 0;
  var all = process.argv.indexOf('--outline') >= 0 ? [[OUTLINE, outline]] : process.argv.indexOf('--place') >= 0 ? [[PLACE, place]] : [[OUTLINE, outline], [BREAKS, ride], [PLACE, place], [LOOK, look]].slice(only ? 3 : 0), n = 0, f = 0;
  if (one) { var r1 = await (OUTLINE[one] ? outline : LOOK[one] ? look : PLACE[one] ? place : ride)(one); console.log(r1.bad); }
  else {
    var q0 = await paints(false), q1 = clean ? null : await paints(true); [['More open and a row ticks: at most one read of its layout in 20 paints', q0.open && q0.reads <= 1, q0], ['...and when More closes, the live row is in view', q0.up, q0]].concat(q1 ? [['red by injection: the wait kept while More is open', q1.hit && q1.reads >= 15, q1]] : []).forEach(function (c) { n++; if (!c[1]) f++; console.log((c[1] ? '  PASS  ' : '  FAIL  ') + c[0] + ' ' + JSON.stringify(c[2])); });
    for (var a of all) { var r = await a[1](null); n += r.n; f += r.bad.length; }
    if (!clean) for (a of all) for (var k of Object.keys(a[0])) { var x = await a[1](k); n++; if (!x.bad.length) f++; console.log((x.bad.length ? '  PASS  ' : '  FAIL  ') + 'red by injection ' + k + ': ' + x.bad.join('; ')); } }
  /* the word and the line follow the verdict on the raise, not the alarm's name: a real low pressure alarm in Raise Power 3 (Lower Power has none since 2026-12-28), called the expected raise and then another one */
  async function expected() {
    var p = await b.newPage({ viewport: { width: 1863, height: 998 } }); p.setDefaultTimeout(15000); await start(p, null, '', 'pwr_raise_power'); await go(p, 3);
    var see = function (ok) { return p.evaluate(function (ok) { var v = RD.__dev.service(); v.stop(); v.instructor._alarmIds = function (w) { return w === ok ? ['pzr_pressure_low'] : []; }; var s = v._assembleWithInstructor();
      s.alarms = [{ id: 'pzr_pressure_low', state: 'unacked', priority: 'warning', tile_label: 'Pressurizer Pressure Low' }]; v._broadcast(s); return new Promise(function (d) { setTimeout(function () { d([document.querySelectorAll('.ckl-active .ckl-alarm-on').length, document.querySelectorAll('.ckl-active .ckl-alarm').length, document.querySelectorAll('.alarm-pred').length].join()); }, 400); }); }, ok); };
    var r = [await see(true), await see(false)]; await p.close(); return r;
  }
  var say = function (ok, t, r) { n++; if (!ok) f++; console.log((ok ? '  PASS  ' : '  FAIL  ') + t + (ok ? '' : ': ' + JSON.stringify(r))); }, q = await panel(); say(q.fills, 'the card has the panel down to "Needs attention"', q); say(q.keeps, 'the list keeps its room when its lines go, to the end of the step', q); q = await expected(); say(q.join(' ') === '1,1,1 0,0,0', 'an alarm raised by something else has no line and no "Expected"', q);
  if (!clean) { q = await panel('#instructorCard.wt-headerless .instr-body > #ccNeed { flex: 1 0 auto !important; }'); say(!q.fills, 'red by injection: the list grows as fast as the card', q); q = await panel('#ccNeed { min-height: 0 !important; }'); say(!q.keeps, 'red by injection: no room kept', q); }
  await b.close(); console.log('\n  verify_ckl_short_ui: ' + (n - f) + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
})().catch(function (e) { console.log('  FAIL  ' + e.message); process.exit(1); });
