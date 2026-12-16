/* verify_feedback_ui.js — the feedback nudge and the "Was this clear?" thumbs, in the real control room
 * (owner, 2026-12-15: "Implement your three suggestions. For mentioning it once maybe when they first
 * opened something up it has a small pop-up in the corner that points to it ... for 10 seconds or so and
 * then disappear on its own can also have a little X to close it and then clicking anywhere else can make
 * it disappear.").
 *
 *   1. THE NUDGE: not at load and not with the plant merely running; a tab opened behind the Main Menu
 *      holds it until the menu closes; shown ONCE (feedback_nudge{shown}); gone on its own at ~10 s
 *      ({timeout}); never again after a reload. In fresh browsers: ✕ ({x}), a click elsewhere ({outside},
 *      and that click still lands on the tab it was aimed at), pressing it (opens the form,
 *      feedback_open{from:'nudge'}, {clicked}), the 120 s running clock, and no endpoint = no nudge.
 *   2. THE THUMBS at a walkthrough's finished card: 👍 files ONE rating{id, kind:'walkthrough', v:'up'};
 *      the thanks replaces the thumbs, so a second tap files nothing; "Tell us more" opens the form
 *      from:'rating' with the one ticked context line.
 *   4. PER STEP (owner, 2026-12-16): every step card ends with the row (the card body's last child, under the Continue
 *      row); 👎 files ONE rating{id:'<leg>.<n>', kind:'step', v:'down'} and becomes "What was unclear? Leave
 *      feedback" on the same line (Continue unmoved); the link opens the form from:'step_rating' with the step's context;
 *      👍 is "Thanks." alone; a repaint keeps the thanks; a new run asks again; the finished card asks once.
 * The completion is forced (the started leg's index set past its last step, the instructor's own way into
 * `complete`): the finished card, not the walkthrough's route to it, is what is under test. The guided list's thumbs are driven
 * on a real ride in verify_telemetry_ui.js.
 *
 * Telemetry: RD_TELEMETRY_ENDPOINT is set to a dead local port before load (the nudge needs a send form);
 * RD.Telemetry.event is wrapped and every call recorded as _clean() would send it.
 * INJECT=<name>: at_load (shows at load), no_modal_hold (ignores an open modal), no_once (no flag write),
 * outside_blocks (the outside click is swallowed), placed_below (sits on the speed controls), rate_twice (a re-tap files again), no_timeout (no auto-hide).
 * step_row_missing, step_row_above (drawn over the Continue row), step_no_memory (a repaint draws fresh thumbs), step_down_no_prompt,
 * scen_line_missing, scen_no_hold (the row moves from under a pointer), scen_no_memory, scen_stale_row (the line never follows), scen_focus_drop (focus in the thanks lost to a row check), scen_back_after_end, step_up_prompt, step_no_focus (focus left on <body> after a tap), step_from_rating (the step's link counted as the leg-end button), step_no_new_run, step_on_kept (two asks on the finished card).
 * no_clamp (the column edge ignored), no_hold (shown mid-lesson), lesson_as_walkthrough (the opener rated as a walkthrough).
 * SHOTS=<dir> saves 1440 and 390 screenshots. Run: node test/verify_feedback_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), os = require('os');
var ROOT = path.join(__dirname, '..'), INJ = process.env.INJECT || '', SHOTS = process.env.SHOTS || '';
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

var PATCH = {
  at_load: ['    nudgeStartClock();\n', "    nudgeStartClock(); setTimeout(function () { nudgeTrigger('load'); }, 500);\n"],
  no_modal_hold: ["    if (!nudge.due || nudge.el || nudgeModalUp() || nudgeOff()) return;", '    if (!nudge.due || nudge.el || nudgeOff()) return;'],
  no_once: ["    try { localStorage.setItem(NUDGE_KEY, '1'); } catch (e) { return; }   // cannot promise once: never", ''],
  outside_blocks: ["    document.addEventListener('pointerdown', nudgeOutside, true);", "    document.addEventListener('pointerdown', nudgeOutside, true); document.addEventListener('click', function (e) { if (!e.target.closest('#fbNudge, #fbHeaderBtn')) e.stopPropagation(); }, true);"],
  placed_below: ['    var h = el.offsetHeight, top = r.top - 9 - h;', '    var h = el.offsetHeight, top = -1;'],
  rate_twice: ["    if (box.getAttribute('data-rated') || rateDone[key]) return;\n", ''],
  no_clamp: ['    var left = Math.max(clip.l + 4, Math.min(clip.r - w - 4, r.left + r.width / 2 - w / 2));',
    '    var left = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2));'],
  no_hold: ['    return !!(ins && ins.scenario_id && !ins.level_complete);\n  }\n  function nudgeTrigger', '    return false;\n  }\n  function nudgeTrigger'],
  lesson_as_walkthrough: ["(RD.OPENERS && RD.OPENERS[sid]) ? 'lesson' : 'mission';", "'walkthrough';"],
  /* per step (owner, 2026-12-16) */
  step_row_missing: ["        h += rateHtml(pr.id + '.' + (i + 1), 'step',", "        if (0) h += rateHtml(pr.id + '.' + (i + 1), 'step',"],
  step_row_above: [["      h += ackRow;\n      /* \"WAS THIS CLEAR?\" PER STEP", "      /* \"WAS THIS CLEAR?\" PER STEP"],
    ["          stepFirstWords(st.text), stRateKey);\n      }\n", "          stepFirstWords(st.text), stRateKey);\n      }\n      h += ackRow;\n"]],
  step_no_memory: ["      var stRateKey = 'step|' + pr.id + '|' + i;", "      var stRateKey = 'step|' + pr.id + '|' + i + '|' + Math.random();"],
  step_down_no_prompt: ["(v === 'down' ? RATE_STEP_DOWN :", "(false ? RATE_STEP_DOWN :"],
  step_up_prompt: ["(v === 'down' ? RATE_STEP_DOWN :", "(v ? RATE_STEP_DOWN :"],
  step_from_rating: ["      if (kind === 'step') openFeedback('step_rating', title);", "      if (kind === 'step') openFeedback('rating', title);"],
  step_no_new_run: ["    cklRateRun = null;   // the next walkthrough shown is a new run", "    // the next walkthrough shown is a new run"],
  /* the guided scenario list's line (owner, 2026-12-16) */
  scen_line_missing: ["    var srKey = curN >= 0 && ss.armed_at != null ?", "    var srKey = false ?"],
  scen_no_hold: ["    var srHeld = srEl && (", "    var srHeld = false && ("],
  scen_no_memory: ["'sstep|' + runK + '|' + curN : '';", "'sstep|' + runK + '|' + curN + '|' + Math.random() : '';"],
  scen_focus_drop: ["    var srHeld = srEl && srKey && (srEl.matches(':hover') || srEl.contains(document.activeElement));", "    var srHeld = srEl && srKey && (srEl.matches(':hover') || (document.activeElement && document.activeElement.matches && document.activeElement.matches('.sl-rate .fb-step-thumb')));"],
  scen_back_after_end: ["!cur.querySelector('.fb-rate[data-rate-key=\"guided|' + mesc(runK) + '\"]') ? 'sstep|'", "true ? 'sstep|'"],
  scen_stale_row: ["    if ((srEl ? srEl.getAttribute('data-sl-key') : '') !== srKey && !srHeld) {", "    if (!srEl && !!srKey && !srHeld) {"],
  step_no_focus: ["    try { nextF.focus({ preventScroll: true }); } catch (err) { nextF.focus(); }", ''],
  step_on_kept: ["      if (!lastShown || rateDone[stRateKey]) {", "      if (true) {"],
  no_timeout: ["    nudge.timer = setTimeout(function () { nudgeHide('timeout'); }, NUDGE_MS);", ''],
};
function shadowRoot() {
  if (!INJ) return ROOT;
  var pt = PATCH[INJ]; if (!pt) throw new Error('unknown INJECT ' + INJ);
  var src = fs.readFileSync(path.join(ROOT, 'ui', 'app.js'), 'utf8');
  var pairs = Array.isArray(pt[0]) ? pt : [pt];   // a patch may be several [anchor, replacement] pairs
  pairs.forEach(function (q) {
    if (src.indexOf(q[0]) < 0) throw new Error('INJECT ' + INJ + ' did not match its anchor: the source moved');
    src = src.split(q[0]).join(q[1]);
  });
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_fb_'));
  fs.readdirSync(ROOT).forEach(function (n) { if (n !== 'ui') fs.symlinkSync(path.join(ROOT, n), path.join(dir, n)); });
  fs.mkdirSync(path.join(dir, 'ui'));
  fs.readdirSync(path.join(ROOT, 'ui')).forEach(function (n) { if (n !== 'app.js') fs.symlinkSync(path.join(ROOT, 'ui', n), path.join(dir, 'ui', n)); });
  fs.writeFileSync(path.join(dir, 'ui', 'app.js'), src);
  return dir;
}
var FONT = 'body, body * { font-family: Verdana, sans-serif !important; }';

(async function () {
  var R = shadowRoot();
  var URL = 'file://' + path.join(R, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
  var b = await require('playwright').chromium.launch({ headless: true });
  var errs = [];
  async function open(ctx, opts) {
    opts = opts || {};
    var p = await ctx.newPage();
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    if (!process.env.NOFONT) await p.addStyleTag({ content: FONT });   // NOFONT=1: the system font, for screenshots
    await p.evaluate(function () {
      window.__ev = [];
      var o = RD.Telemetry.event;
      RD.Telemetry.event = function (n, pr) { window.__ev.push({ n: n, p: RD.Telemetry._clean(n, pr) || {} }); return o.apply(this, arguments); };
    });
    return p;
  }
  async function ctxFor(w, h, endpoint) {
    var ctx = await b.newContext({ viewport: { width: w, height: h } });
    if (endpoint !== false) await ctx.addInitScript(function () {   // site/telemetry_endpoint.js writes '' over a plain assignment
      Object.defineProperty(window, 'RD_TELEMETRY_ENDPOINT', { get: function () { return 'http://127.0.0.1:9/ingest'; }, set: function () {} });
    });
    return ctx;
  }
  var evs = function (p, name) { return p.evaluate(function (name) { return window.__ev.filter(function (e) { return e.n === name; }).map(function (e) { return e.p; }); }, name); };
  var acts = async function (p) { return (await evs(p, 'feedback_nudge')).map(function (e) { return e.act; }).join(','); };
  var shown = function (p) { return p.evaluate(function () { return !!document.getElementById('fbNudge'); }); };
  async function closeMenu(p) { if (await p.isVisible('#missionOverlay')) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); } }
  async function play(p) { if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn'); }

  /* ---- 1. one browser: not at load, held behind a modal, timeout, once ---- */
  var ctx = await ctxFor(1440, 900), p = await open(ctx);
  await p.waitForTimeout(2500);
  ck('not at load (2.5 s with the Main Menu up)', !(await shown(p)) && (await acts(p)) === '', await acts(p));
  await closeMenu(p); await play(p);
  await p.waitForTimeout(3000);
  ck('not with the plant merely running (3 s, no action)', !(await shown(p)), String(await p.evaluate(function () { return RD.__dev.nudge().runS; })));
  await p.click('#mainMenuBtn'); await p.waitForSelector('#missionOverlay:not([hidden])');
  await p.evaluate(function () { document.querySelector('#tabbar button[data-tab="failures"]').click(); });   // a first tab, behind the menu
  await p.waitForTimeout(2200);
  ck('a tab opened behind the Main Menu does not show it over the menu', !(await shown(p)) && (await acts(p)) === '', await acts(p));
  await p.keyboard.press('Escape');
  await p.waitForSelector('#fbNudge', { timeout: 3000 }).catch(function () {});
  var t0 = Date.now();
  var geo = await p.evaluate(function () {
    var n = document.getElementById('fbNudge'), f = document.getElementById('fbHeaderBtn');
    if (!n) return null;
    var a = n.getBoundingClientRect(), c = f.getBoundingClientRect();
    return { text: n.textContent.replace(/\s+/g, ' ').trim(), gap: Math.round(c.top - a.bottom), top: Math.round(a.top), arrowX: Math.round(a.left + parseFloat(getComputedStyle(n).getPropertyValue('--fbn-arrow'))), btnX: Math.round(c.left + c.width / 2), inView: a.left >= 0 && a.right <= innerWidth,
      under: (function () { var hit = {}; for (var x = a.left + 2; x < a.right; x += 6) for (var y = a.top + 2; y < a.bottom; y += 6) {
        document.elementsFromPoint(x, y).forEach(function (e) { if (!n.contains(e) && e.matches('button, input, select, textarea, [data-tab]')) hit[e.id || e.className || e.tagName] = 1; }); }
        return Object.keys(hit); })() };
  });
  ck('...and shows once the menu closes, above the Feedback button with its arrow at the button', !!geo && geo.gap > 0 && geo.gap < 16 && geo.top >= 0
    && Math.abs(geo.arrowX - geo.btnX) <= 2 && geo.inView && !geo.under.length && (await acts(p)) === 'shown', JSON.stringify(geo) + ' ' + await acts(p));
  ck('the wording', !!geo && geo.text === 'Confused, spotted something wrong, or have an idea? Tell us here.✕', geo && geo.text);
  ck('the flag is written when it shows (rd_seen_fbnudge = 1)', await p.evaluate(function () { return localStorage.getItem('rd_seen_fbnudge') === '1'; }));
  await p.waitForFunction(function () { return !document.getElementById('fbNudge'); }, null, { timeout: 14000 }).catch(function () {});
  var lived = (Date.now() - t0) / 1000;
  ck('it goes away on its own at ~10 s and files {timeout}', !(await shown(p)) && lived > 9 && lived < 11.5 && (await acts(p)) === 'shown,timeout',
    lived.toFixed(1) + ' s, ' + await acts(p));
  await p.reload(); await p.waitForSelector('#mainMenuBtn');
  await p.evaluate(function () { window.__ev = []; var o = RD.Telemetry.event; RD.Telemetry.event = function (n, pr) { window.__ev.push({ n: n, p: RD.Telemetry._clean(n, pr) || {} }); return o.apply(this, arguments); }; });
  await closeMenu(p); await p.click('#tabbar button[data-tab="instructor"]'); await p.click('#tabbar button[data-tab="failures"]');
  await p.evaluate(function () { RD.__dev.nudge().runS = 200; });
  await p.waitForTimeout(2500);
  ck('after a reload it never shows again (tab opened, clock past 120 s)', !(await shown(p)) && (await acts(p)) === '', await acts(p));
  await ctx.close();

  /* ---- 2. fresh browsers: each way out ---- */
  async function fresh(w, h) {
    var c = await ctxFor(w || 1440, h || 900), q = await open(c);
    await closeMenu(q);
    await q.click('#tabbar button[data-tab="failures"]');
    await q.waitForSelector('#fbNudge', { timeout: 3000 }).catch(function () {});
    return { c: c, p: q };
  }
  var f = await fresh();
  ck('a fresh browser: the first tab opened shows it', await shown(f.p) && (await acts(f.p)) === 'shown', await acts(f.p));
  await f.p.click('#fbNudgeX'); await f.p.waitForTimeout(200);
  ck('✕ closes it and files {x}', !(await shown(f.p)) && (await acts(f.p)) === 'shown,x', await acts(f.p));
  await f.c.close();

  f = await fresh();
  var before = await f.p.evaluate(function () { var b = document.querySelector('#tabbar button.on'); return b && b.getAttribute('data-tab'); });
  await f.p.click('#tabbar button[data-tab="instructor"]'); await f.p.waitForTimeout(200);
  var after = await f.p.evaluate(function () { var b = document.querySelector('#tabbar button.on'); return b && b.getAttribute('data-tab'); });
  ck('a click elsewhere closes it, files {outside}, and still lands (the tab it hit opened)', !(await shown(f.p)) && (await acts(f.p)) === 'shown,outside'
    && after === 'instructor' && before !== 'instructor', before + ' -> ' + after + ', ' + await acts(f.p));
  await f.c.close();

  f = await fresh();
  await f.p.click('#fbNudgeGo'); await f.p.waitForTimeout(300);
  var fo = await evs(f.p, 'feedback_open');
  ck('pressing it opens the form: feedback_open{from:nudge} and {clicked}', !(await shown(f.p)) && await f.p.isVisible('#feedbackOverlay')
    && fo.length === 1 && fo[0].from === 'nudge' && (await acts(f.p)) === 'shown,clicked', JSON.stringify(fo) + ' ' + await acts(f.p));
  ck('the form leads with the invitation and the new label', /Tell us anything: something confusing, something wrong, or an idea\./.test(await f.p.textContent('.fb-lead'))
    && (await f.p.textContent('label[for="fbNote"]')).trim() === 'What did you notice, or what would you change?' && await f.p.isVisible('#fbNote') && !(await f.p.isVisible('#fbAbout')));
  if (SHOTS) await f.p.screenshot({ path: path.join(SHOTS, 'form_1440.png') });
  await f.c.close();

  /* the 120 s clock: counted only while the plant runs and no modal is up, jumped to 118 here */
  var c3 = await ctxFor(1440, 900), p3 = await open(c3);
  await closeMenu(p3); await play(p3);
  await p3.evaluate(function () { RD.__dev.nudge().runS = 118; });
  await p3.waitForSelector('#fbNudge', { timeout: 4500 }).catch(function () {});
  ck('120 s of the plant running shows it with no other action', await shown(p3) && (await acts(p3)) === 'shown', await acts(p3) + ' runS ' + await p3.evaluate(function () { return RD.__dev.nudge().runS; }));
  await c3.close();
  c3 = await ctxFor(1440, 900); p3 = await open(c3);
  await p3.evaluate(function () { RD.__dev.nudge().runS = 118; });   // menu up: the plant is held, the clock must not run
  await p3.waitForTimeout(3500);
  ck('the clock does not run behind the Main Menu', !(await shown(p3)) && (await p3.evaluate(function () { return RD.__dev.nudge().runS; })) === 118);
  await c3.close();

  var c4 = await ctxFor(1440, 900, false), p4 = await open(c4);
  await closeMenu(p4); await p4.click('#tabbar button[data-tab="failures"]'); await p4.waitForTimeout(2000);
  ck('no endpoint (no send form): never shown', !(await shown(p4)) && (await acts(p4)) === '' && !(await p4.evaluate(function () { return localStorage.getItem('rd_seen_fbnudge'); })));
  await c4.close();

  /* phone width: the header Feedback button is drawn at 390 px? then the callout fits the screen */
  f = await fresh(390, 844);
  var ph = await f.p.evaluate(function () {
    var n = document.getElementById('fbNudge'), btn = document.getElementById('fbHeaderBtn');
    var a = n && n.getBoundingClientRect();
    var c = btn.getBoundingClientRect();
    return { btn: !!btn.offsetParent, shown: !!n, fits: a ? (a.left >= 0 && a.right <= innerWidth + 0.5) : null, w: a ? Math.round(a.width) : 0,
      gap: a ? Math.round(c.top - a.bottom) : null, scrolled: Math.round(document.body.scrollTop) };
  });
  ck('390 px: shown just above the drawn button on the scrolled page, inside the screen', ph.btn ? (ph.shown && ph.fits && ph.gap > 0 && ph.gap < 16) : !ph.shown, JSON.stringify(ph));
  await f.p.evaluate(function () { document.body.scrollTop += 300; });   // the body is the phone's scroller await f.p.waitForTimeout(100);
  var ph2 = await f.p.evaluate(function () { var a = document.getElementById('fbNudge'), c = document.getElementById('fbHeaderBtn').getBoundingClientRect(); return a ? Math.round(c.top - a.getBoundingClientRect().bottom) : null; });
  ck('...and stays with the button when the page scrolls', ph2 === ph.gap, ph.gap + ' -> ' + ph2);
  await f.c.close();

  /* ---- 2b. the system font, no override: inside the column that clips it, two screen sizes ---- */
  for (var vp of [[1440, 900], [1366, 768]]) {
    var cg = await ctxFor(vp[0], vp[1]), pg = await cg.newPage();
    pg.on('pageerror', function (e) { errs.push(e.message); });
    await pg.goto(URL); await pg.waitForSelector('#mainMenuBtn');
    await closeMenu(pg); await pg.click('#tabbar button[data-tab="failures"]');
    await pg.waitForSelector('#fbNudge', { timeout: 3000 }).catch(function () {});
    var cl = await pg.evaluate(function () {
      var n = document.getElementById('fbNudge'); if (!n) return null;
      var a = n.getBoundingClientRect(), col = document.querySelector('.right-col').getBoundingClientRect();
      var go = document.getElementById('fbNudgeGo');
      return { l: Math.round(a.left), r: Math.round(a.right), colL: Math.round(col.left), colR: Math.round(col.right),
        inside: a.left >= col.left && a.right <= col.right, full: go.scrollWidth <= go.clientWidth + 1 };
    });
    ck(vp[0] + 'x' + vp[1] + ', system font: the note sits inside its column, text uncut', !!cl && cl.inside && cl.full, JSON.stringify(cl));
    if (SHOTS && vp[0] === 1440) await pg.screenshot({ path: path.join(SHOTS, 'nudge_1440.png') });
    await cg.close();
  }
  var cgp = await ctxFor(390, 844), pgp = await cgp.newPage();
  await pgp.goto(URL); await pgp.waitForSelector('#mainMenuBtn'); await closeMenu(pgp); await pgp.click('#tabbar button[data-tab="failures"]');
  await pgp.waitForSelector('#fbNudge', { timeout: 3000 }).catch(function () {});
  if (SHOTS) await pgp.screenshot({ path: path.join(SHOTS, 'nudge_390.png') });
  if (SHOTS && await shown(pgp)) { await pgp.click('#fbNudgeGo'); await pgp.waitForTimeout(300); await pgp.screenshot({ path: path.join(SHOTS, 'form_390.png') }); }
  await cgp.close();

  /* ---- 2c. the opener lesson: no nudge while it runs; its finished card rated as a lesson; armed after ---- */
  var OURL = 'file://' + path.join(R, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&init=hot_full_power&dev=1';
  var co = await ctxFor(1440, 900), po = await co.newPage();
  po.on('pageerror', function (e) { errs.push(e.message); });
  await po.goto(OURL); await po.waitForSelector('#mainMenuBtn');
  await po.addStyleTag({ content: FONT });
  await po.evaluate(function () { window.__ev = []; var o = RD.Telemetry.event; RD.Telemetry.event = function (n, pr) { window.__ev.push({ n: n, p: RD.Telemetry._clean(n, pr) || {} }); return o.apply(this, arguments); }; });
  if (await po.isVisible('#missionOverlay')) await po.click('#missionClose');
  var offer = await po.waitForSelector('#instrCurrent [data-opener-start]', { timeout: 8000 }).catch(function () { return null; });
  if (offer) await offer.click();
  await po.waitForTimeout(1500);
  var sid = await po.evaluate(function () { return RD.__dev.service().assembleSnapshot().instructor.scenario_id; });
  await po.click('#tabbar button[data-tab="indications"]').catch(function () {});
  await po.evaluate(function () { RD.__dev.nudge().runS = 118; });
  await po.waitForTimeout(3500);
  ck('mid-lesson (' + sid + '): a tab opened and the 120 s clock both show nothing', !!sid && !(await shown(po)) && (await acts(po)) === '',
    await acts(po) + ' runS ' + await po.evaluate(function () { return RD.__dev.nudge().runS; }));
  await po.click('#tabbar button[data-tab="instructor"]').catch(function () {});
  await po.evaluate(function () { RD.__dev.nudge().runS = 0;   // the clock would show it on its own once the lesson ends; the tab is the trigger here
    RD.__dev.service().instructor.levelComplete = { title: 'Full power', outcome: '', actions: ['continue'] }; });
  await po.waitForSelector('.lc-panel .fb-rate', { timeout: 6000 }).catch(function () {});
  var kindL = await po.evaluate(function () { var r = document.querySelector('.lc-panel .fb-rate'); return r && r.getAttribute('data-rate-kind'); });
  await po.click('.lc-panel [data-rate="down"]').catch(function () {});
  await po.waitForTimeout(200);
  var rl = await evs(po, 'rating');
  ck('the finished lesson card rates as a lesson: rating {' + sid + ', lesson, down}', kindL === 'lesson' && rl.length === 1 && rl[0].id === sid
    && rl[0].kind === 'lesson' && rl[0].v === 'down', kindL + ' ' + JSON.stringify(rl));
  await po.click('#tabbar button[data-tab="indications"]').catch(function () {});
  await po.waitForSelector('#fbNudge', { timeout: 3000 }).catch(function () {});
  ck('after the lesson ends, the next tab opened shows it', await shown(po) && (await acts(po)) === 'shown', await acts(po));
  await co.close();

  /* ---- 3. the thumbs at a walkthrough's finished card ---- */
  var c5 = await ctxFor(1440, 900);
  await c5.addInitScript(function () { try { localStorage.setItem('rd_seen_fbnudge', '1'); } catch (e) {} });
  var p5 = await open(c5);
  if (!(await p5.isVisible('#missionOverlay'))) await p5.click('#mainMenuBtn');
  await p5.click('[data-mmode="walkthroughs"]');
  await p5.click('[data-wtstart="pwr_heatup"]');
  await p5.waitForTimeout(800);
  if (await p5.isVisible('#missionOverlay')) { var go = await p5.$('#missionOverlay [data-wtstart="pwr_heatup"]'); if (go) await go.click(); await p5.waitForTimeout(800); }
  var pid = await p5.evaluate(function () { var ck = RD.__dev.service().assembleSnapshot().instructor.checklist; return ck && ck.procedure_id; });
  /* the leg's index set past its last step: the instructor's own "index already past the end" way into complete */
  await p5.evaluate(function () { var s = RD.__dev.service(), c = s.instructor.checklist; c.idx = c.proc.steps.length; if (!s.running) s.start(); });
  await p5.waitForSelector('#cklRun .fb-rate', { timeout: 6000 }).catch(function () {});
  var card = await p5.evaluate(function () { var r = document.querySelector('#cklRun .fb-rate'); return { done: /Walkthrough complete/.test(document.getElementById('cklRun').textContent), rate: r ? r.textContent.replace(/\s+/g, ' ').trim() : null, n: r ? r.querySelectorAll('[data-rate]').length : 0 }; });
  ck('the finished walkthrough card asks "Was this clear?" with 👍 and 👎', card.done && card.rate === 'Was this clear? 👍👎' && card.n === 2, pid + ' ' + JSON.stringify(card));
  if (SHOTS) await p5.screenshot({ path: path.join(SHOTS, 'rating_1440.png') });
  await p5.click('#cklRun [data-rate="up"]'); await p5.waitForTimeout(200);
  var rt = await evs(p5, 'rating');
  ck('...and keyboard focus moved to "Tell us more", not dropped to the page', await p5.evaluate(function () { var a = document.activeElement; return !!(a && a.matches('#cklRun .fb-rate [data-rate-more]')); }),
     await p5.evaluate(function () { var a = document.activeElement; return a ? a.tagName + '.' + a.className : ''; }));
  ck('👍 files ONE rating {id: the walkthrough, kind walkthrough, v up}', rt.length === 1 && rt[0].id === pid && rt[0].kind === 'walkthrough' && rt[0].v === 'up', JSON.stringify(rt));
  await p5.evaluate(function () { var box = document.querySelector('#cklRun .fb-rate'); var x = document.createElement('button'); x.setAttribute('data-rate', 'down'); box.appendChild(x); x.click(); });
  await p5.evaluate(function () { var s = RD.__dev.service(); s.timeAcceleration = 60; });
  await p5.waitForTimeout(1500);   // the finished card is rebuilt on later paints
  ck('a second tap files nothing, and the card still says Thanks after it is redrawn', (await evs(p5, 'rating')).length === 1
    && /Thanks\./.test(await p5.textContent('#cklRun .fb-rate')) && !(await p5.$('#cklRun [data-rate="up"]')), JSON.stringify(await evs(p5, 'rating')));
  await p5.click('#cklRun [data-rate-more]'); await p5.waitForTimeout(300);
  var fo5 = await evs(p5, 'feedback_open'), about = await p5.textContent('#fbAboutTxt');
  ck('"Tell us more" opens the form from:rating with the ticked context line', await p5.isVisible('#feedbackOverlay') && fo5.length === 1 && fo5[0].from === 'rating'
    && /^About: \S.* \(walkthrough\)$/.test(about) && await p5.isVisible('#fbAbout') && await p5.isChecked('#fbAboutOn') && (await p5.inputValue('#fbNote')) === '',
    JSON.stringify(fo5) + ' ' + about);
  if (SHOTS) await p5.screenshot({ path: path.join(SHOTS, 'form_rating_1440.png') });
  await c5.close();

  /* ---- 4. per walkthrough step (owner, 2026-12-16: "We should add the "what this clear" thumbs up/down to each
   *         walkthrough step discreetly below everything"; "If they click things down, below it, it should ask them if
   *         they want to leave feedback and provide a link to the form.") ---- */
  var c6 = await ctxFor(1440, 900);
  await c6.addInitScript(function () { try { localStorage.setItem('rd_seen_fbnudge', '1'); } catch (e) {} });
  var p6 = await open(c6);
  async function startLeg(pg, id) {
    if (!(await pg.isVisible('#missionOverlay'))) await pg.click('#mainMenuBtn');
    await pg.click('[data-mmode="walkthroughs"]');
    await pg.click('[data-wtstart="' + id + '"]');
    await pg.waitForTimeout(800);
    if (await pg.isVisible('#missionOverlay')) { var g2 = await pg.$('#missionOverlay [data-wtstart="' + id + '"]'); if (g2) await g2.click(); await pg.waitForTimeout(800); }
    await pg.waitForSelector('#cklRun .ckl-active .fb-step', { timeout: 6000 }).catch(function () {});
  }
  var stepGeo = function (pg) { return pg.evaluate(function () {
    var card = document.querySelector('#cklRun .ckl-step.ckl-active'), body = card && card.querySelector('.ckl-body');
    var row = body && body.querySelector('.fb-step'), ack = body && body.querySelector('.ckl-ack-row'), cont = body && body.querySelector('.wt-continue');
    var r = cont && cont.getBoundingClientRect();
    return { step: card && card.getAttribute('data-ckl-step'), has: !!row, last: !!row && body.lastElementChild === row,
      afterAck: !!(row && ack && (ack.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING)),
      lastDesc: !!row && (function () { var all = card.querySelectorAll('*'); return row.contains(all[all.length - 1]); })(),
      text: row ? row.textContent.replace(/\s+/g, ' ').trim() : null, thumbs: row ? row.querySelectorAll('[data-rate]').length : 0,
      ask: !!(row && row.querySelector('.fb-step-ask')), more: !!(row && row.querySelector('[data-rate-more]')),
      cont: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(',') : null,
      focus: document.activeElement ? (document.activeElement.className || document.activeElement.tagName) : '',
      fs: row ? getComputedStyle(row).fontSize : '', h: row ? Math.round(row.getBoundingClientRect().height) : 0 };
  }); };
  await startLeg(p6, 'pwr_heatup');
  var g1 = await stepGeo(p6);
  ck('a walkthrough step card ends with "Was this clear? 👍👎": the card body\'s last child, under the Continue row, nothing after it',
     g1.has && g1.last && g1.afterAck && g1.lastDesc && g1.text === 'Was this clear? 👍👎' && g1.thumbs === 2, JSON.stringify(g1));
  ck('...small (11 px) and it does not take focus when the step is drawn', g1.fs === '11px' && !/fb-step/.test(g1.focus), g1.fs + ' focus=' + g1.focus);
  if (SHOTS) { var cardEl = await p6.$('#cklRun .ckl-step.ckl-active'); if (cardEl) await cardEl.screenshot({ path: path.join(SHOTS, 'step_rating_card.png') }); await p6.screenshot({ path: path.join(SHOTS, 'step_rating_1440.png') }); }
  await p6.evaluate(function () { window.__ev = []; });
  /* scrolled to where a player would be to see the row (on a long step it sits under the fold of #cklLog, below the
   * pinned Continue), then tapped IN PAGE: a Playwright click would scroll the log itself and move the button */
  await p6.evaluate(function () { var s = RD.__dev.service(); if (s.running) s.stop(); document.querySelector('#cklLog').scrollTop = 1e6; });   // held: a live row ticking would move the card
  await p6.waitForTimeout(300);   // the scroll cue settles on the scroll event (it is a line of the Continue row)
  g1 = await stepGeo(p6);
  await p6.evaluate(function () { document.querySelector('#cklRun .ckl-active .fb-step [data-rate="down"]').click(); }); await p6.waitForTimeout(200);
  var r6 = await evs(p6, 'rating'), g2 = await stepGeo(p6);
  ck('👎 files ONE rating {id: pwr_heatup.1, kind step, v down}', r6.length === 1 && r6[0].id === 'pwr_heatup.1' && r6[0].kind === 'step' && r6[0].v === 'down', JSON.stringify(r6));
  ck('...turns into "What was unclear? Leave feedback" in the thumbs\' place, the row still the card\'s last child and no taller',
     g2.text === 'What was unclear? Leave feedback' && g2.ask && g2.more && g2.thumbs === 0 && g2.last && g2.h === g1.h, JSON.stringify(g2));
  ck('...and the Continue button did not move (before ' + g1.cont + ', after ' + g2.cont + ')', !!g1.cont && g1.cont === g2.cont);
  ck('...and keyboard focus moved to the "Leave feedback" link, not dropped to the page', g2.focus === 'fb-step-link', g2.focus);
  if (SHOTS) { var cardEl2 = await p6.$('#cklRun .ckl-step.ckl-active'); if (cardEl2) await cardEl2.screenshot({ path: path.join(SHOTS, 'step_rating_down.png') }); }
  await p6.evaluate(function () { var box = document.querySelector('#cklRun .ckl-active .fb-step'); var x = document.createElement('button'); x.setAttribute('data-rate', 'up'); box.appendChild(x); x.click(); });
  ck('a second tap on the same step files nothing', (await evs(p6, 'rating')).length === 1, JSON.stringify(await evs(p6, 'rating')));
  /* the next step: fresh thumbs; 👍 there is the thanks alone */
  await p6.evaluate(function () { var s = RD.__dev.service(); s.instructor.checklist.idx = 1; if (!s.running) s.start(); });
  await p6.waitForFunction(function () { var c = document.querySelector('#cklRun .ckl-step.ckl-active'); return c && c.getAttribute('data-ckl-step') === '1'; }, null, { timeout: 6000 }).catch(function () {});
  var g3 = await stepGeo(p6);
  ck('the next step gets its own fresh thumbs', g3.step === '1' && g3.thumbs === 2 && g3.last, JSON.stringify(g3));
  await p6.click('#cklRun .ckl-active .fb-step [data-rate="up"]'); await p6.waitForTimeout(200);
  var g4 = await stepGeo(p6), r6b = await evs(p6, 'rating');
  ck('👍 files {pwr_heatup.2, step, up} and shows "Thanks." alone — no prompt, no link', r6b.length === 2 && r6b[1].id === 'pwr_heatup.2' && r6b[1].v === 'up'
     && g4.text === 'Thanks.' && !g4.ask && !g4.more, JSON.stringify(g4) + ' ' + JSON.stringify(r6b));
  var f4 = await p6.evaluate(function () { var a = document.activeElement; return { cls: a && a.className, role: a && a.getAttribute('role') }; });
  ck('...and focus moved to the thanks, announced as a status', f4.cls === 'fb-step' && f4.role === 'status', JSON.stringify(f4));
  /* back to step 1: a rebuilt card keeps that step's thanks and its prompt, never fresh thumbs */
  await p6.evaluate(function () { RD.__dev.service().instructor.checklist.idx = 0; });
  await p6.waitForFunction(function () { var c = document.querySelector('#cklRun .ckl-step.ckl-active'); return c && c.getAttribute('data-ckl-step') === '0'; }, null, { timeout: 6000 }).catch(function () {});
  var g5 = await stepGeo(p6);
  ck('a repaint of a rated step keeps its thanks (and the 👎 prompt), never fresh thumbs', g5.step === '0' && g5.thumbs === 0 && g5.ask && g5.text === 'What was unclear? Leave feedback', JSON.stringify(g5));
  await p6.click('#cklRun .ckl-active .fb-step [data-rate-more]'); await p6.waitForTimeout(300);
  var fo6 = await evs(p6, 'feedback_open'), about6 = await p6.textContent('#fbAboutTxt').catch(function () { return ''; });
  ck('"Leave feedback" opens the form from:step_rating with the step as the ticked context line',
     await p6.isVisible('#feedbackOverlay') && fo6.length === 1 && fo6[0].from === 'step_rating' && /^About: \S.* — step 1: Start the reactor coolant pumps\.$/.test(about6)
     && await p6.isChecked('#fbAboutOn'), JSON.stringify(fo6) + ' ' + about6);
  await p6.keyboard.press('Escape'); await p6.waitForTimeout(200);
  if (await p6.isVisible('#feedbackOverlay')) await p6.click('#fbCancel').catch(function () {});
  /* a new run of the leg rates afresh: End walkthrough, start it again */
  await p6.click('[data-ckl-stop]').catch(function () {}); await p6.waitForTimeout(600);
  await startLeg(p6, 'pwr_heatup');
  var g6 = await stepGeo(p6);
  ck('a new run of the leg asks again (End walkthrough, start it over: step 1 has fresh thumbs)', g6.step === '0' && g6.thumbs === 2, JSON.stringify(g6));
  /* the finished leg's kept last step draws no step thumbs: the leg-end rating is the one asked there */
  await p6.evaluate(function () { var s = RD.__dev.service(), c = s.instructor.checklist; c.idx = c.proc.steps.length; if (!s.running) s.start(); });
  await p6.waitForSelector('#cklRun .fb-rate', { timeout: 6000 }).catch(function () {});
  var kept = await p6.evaluate(function () { return { leg: document.querySelectorAll('#cklRun .fb-rate [data-rate]').length, step: document.querySelectorAll('#cklRun .fb-step [data-rate]').length,
    asks: (document.getElementById('cklRun').textContent.match(/Was this clear\?/g) || []).length }; });
  ck('the finished card asks once: the leg-end 👍👎 only, no step thumbs on the kept last step', kept.leg === 2 && kept.step === 0 && kept.asks === 1, JSON.stringify(kept));
  await c6.close();

  /* ---- 5. a guided scenario's list (owner, 2026-12-16: "So we added the thumbs up/down to the walk-throughs, but we never
   *         added them to the scenarios. We should add that to the"): ONE line at the list's foot rates the CURRENT row ---- */
  var c7 = await ctxFor(1440, 900);
  await c7.addInitScript(function () { try { localStorage.setItem('rd_seen_fbnudge', '1'); } catch (e) {} });
  var p7 = await open(c7);
  if (!(await p7.isVisible('#missionOverlay'))) await p7.click('#mainMenuBtn');
  await p7.click('[data-mmode="accidents"]');
  await p7.click('[data-mscenario="steam_break_outside"]');
  await p7.waitForSelector('.start-list'); await p7.waitForTimeout(700);
  var pre = await p7.evaluate(function () { return !!document.querySelector('.start-list .sl-rate'); });
  if (await p7.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p7.click('#playBtn');
  await p7.click('[data-sl-start]');
  await p7.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
  var ride = function (pg, toS) { return pg.evaluate(function (toS) { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
    var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + toS) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); }, toS); };
  var hold = function (pg) { return pg.evaluate(function () { var s = RD.__dev.service(); if (s.running) s.stop(); }); };
  await ride(p7, 20); await p7.waitForTimeout(1200); await hold(p7); await p7.waitForTimeout(300);
  var scGeo = function (pg) { return pg.evaluate(function () {
    var list = document.querySelector('.start-list'), line = list && list.querySelector('.sl-rate'), box = line && line.querySelector('.fb-step');
    var rows = [].slice.call(list.querySelectorAll('[data-sl-row]')), curI = rows.findIndex(function (r) { return r.classList.contains('sl-cur'); });
    var a = document.activeElement;
    return { has: !!line, last: !!line && list.lastElementChild === line, text: box ? box.textContent.replace(/\s+/g, ' ').trim() : null,
      id: box && box.getAttribute('data-rate-id'), kind: box && box.getAttribute('data-rate-kind'), cur: curI + 1, perRow: list.querySelectorAll('[data-sl-row] .fb-step, [data-sl-row] [data-rate]').length,
      listH: Math.round(list.getBoundingClientRect().height), thumbs: box ? box.querySelectorAll('[data-rate]').length : 0,
      focus: a ? (a.className || a.tagName) : '', role: a && a.getAttribute('role') };
  }); };
  var s1 = await scGeo(p7);
  ck('a guided scenario: no line before the start press; after it ONE line at the list\'s foot, "Was this step clear? 👍👎", rating the cyan row (row ' + s1.cur + '), none on the rows',
     !pre && s1.has && s1.last && s1.text === 'Was this step clear? 👍👎' && s1.kind === 'scenario_step' && s1.cur > 0 && s1.id === 'steam_break_outside.' + s1.cur && s1.perRow === 0, JSON.stringify(s1));
  if (SHOTS) { var sl = await p7.$('#instructorCard'); if (sl) await sl.screenshot({ path: path.join(SHOTS, 'scenario_step_rating.png') }); }
  await p7.evaluate(function () { window.__ev = []; document.querySelector('.sl-rate [data-rate="down"]').click(); }); await p7.waitForTimeout(200);
  var s2 = await scGeo(p7), r7 = await evs(p7, 'rating');
  ck('👎 files ONE rating {steam_break_outside.' + s1.cur + ', scenario_step, down}; "What was unclear? Leave feedback", focus on the link, the list no taller',
     r7.length === 1 && r7[0].id === s1.id && r7[0].kind === 'scenario_step' && r7[0].v === 'down' && s2.text === 'What was unclear? Leave feedback'
     && s2.focus === 'fb-step-link' && s2.listH === s1.listH, JSON.stringify(r7) + ' ' + JSON.stringify(s2));
  await p7.evaluate(function () { var b = document.querySelector('.sl-rate .fb-step'); var x = document.createElement('button'); x.setAttribute('data-rate', 'up'); b.appendChild(x); x.click(); });
  ck('a second tap on the same row files nothing', (await evs(p7, 'rating')).length === 1);
  /* a repaint of the same row keeps the thanks: the line taken out, the next paint draws it again */
  await p7.evaluate(function () { document.querySelector('.sl-rate').remove(); RD.__dev.service().start(); }); await p7.waitForTimeout(400); await hold(p7);
  var s3 = await scGeo(p7);
  ck('a repaint of a rated row keeps its thanks, never fresh thumbs', s3.cur === s1.cur && s3.has && s3.thumbs === 0 && s3.text === 'What was unclear? Leave feedback', JSON.stringify(s3));
  /* focus on "Leave feedback" and a row checks: the line keeps its row, the link and the focus (critic M1) */
  await p7.evaluate(function () { document.querySelector('.sl-rate [data-rate-more]').focus(); });
  await ride(p7, 45); await p7.waitForTimeout(800); await hold(p7); await p7.waitForTimeout(200);
  var s3b = await scGeo(p7);
  ck('with focus on "Leave feedback", a row checking keeps the line on its row (' + s1.cur + ', the cyan row now ' + s3b.cur + '), the link and the focus',
     s3b.cur !== s1.cur && s3b.id === s1.id && s3b.focus === 'fb-step-link' && s3b.text === 'What was unclear? Leave feedback', JSON.stringify(s3b));
  await p7.click('.sl-rate [data-rate-more]'); await p7.waitForTimeout(300);
  var fo7 = await evs(p7, 'feedback_open'), about7 = await p7.textContent('#fbAboutTxt').catch(function () { return ''; });
  ck('"Leave feedback" opens the form from:step_rating with "<scenario> — step N: <the row\'s words>"', await p7.isVisible('#feedbackOverlay') && fo7.length === 1
     && fo7[0].from === 'step_rating' && /^About: Steam break outside containment — step \d+: \S/.test(about7), JSON.stringify(fo7) + ' ' + about7);
  await p7.keyboard.press('Escape'); await p7.waitForTimeout(300);
  /* the row checks itself while the pointer is on the line: the line holds its row; off it, it follows */
  await p7.hover('.sl-rate .fb-step');
  await ride(p7, 60); await p7.waitForTimeout(800); await hold(p7); await p7.waitForTimeout(200);
  var s4 = await scGeo(p7);
  ck('while the pointer is on the line, a row checking itself does not move its target (row ' + s1.cur + ' held, the cyan row is now ' + s4.cur + ')',
     s4.cur !== s1.cur && s4.id === s1.id, JSON.stringify(s4));
  await p7.mouse.move(5, 5); await p7.evaluate(function () { if (document.activeElement) document.activeElement.blur(); RD.__dev.service().start(); }); await p7.waitForTimeout(500); await hold(p7);
  var s5 = await scGeo(p7);
  ck('off it, the line follows the cyan row with fresh thumbs', s5.id === 'steam_break_outside.' + s5.cur && s5.cur !== s1.cur && s5.thumbs === 2, JSON.stringify(s5));
  await p7.evaluate(function () { window.__ev = []; document.querySelector('.sl-rate [data-rate="up"]').click(); }); await p7.waitForTimeout(200);
  var s6 = await scGeo(p7), r7b = await evs(p7, 'rating');
  ck('👍 files {steam_break_outside.' + s5.cur + ', scenario_step, up}: "Thanks." alone, focus on it as a status', r7b.length === 1 && r7b[0].id === s5.id && r7b[0].v === 'up'
     && s6.text === 'Thanks.' && s6.focus === 'fb-step' && s6.role === 'status', JSON.stringify(r7b) + ' ' + JSON.stringify(s6));
  /* every row checked: the line goes, the list's own rating stands in its place */
  await p7.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10; s.handleCommand({ action: 'close_msiv' });
    var at = s.assembleSnapshot().metadata.start_script.starts_at, n = 0;
    while (s.simTime < at + 5400 && s.assembleSnapshot().metadata.start_script.done.length < 9 && n++ < 600000) s.advanceCycles(1);   // MSIV shut ~60 s late: up to an hour to stable (the row's own note)
    s.timeAcceleration = 1; s.start(); });
  await p7.waitForTimeout(1200);
  var s7 = await p7.evaluate(function () { return { line: !!document.querySelector('.start-list .sl-rate'), guided: !!document.querySelector('.start-list .fb-rate[data-rate-kind="guided"]'),
    done: RD.__dev.service().assembleSnapshot().metadata.start_script.done.length }; });
  ck('every row checked (' + s7.done + '/9): the step line goes and the list\'s own "Was this clear?" stands', s7.done === 9 && !s7.line && s7.guided, JSON.stringify(s7));
  /* a `live` row un-checking after the end (the snapshot's last done row dropped): the step line stays away (critic L2) */
  await p7.evaluate(function () { var s = RD.__dev.service(), o = s.assembleSnapshot;
    s.assembleSnapshot = function () { var x = o.apply(this, arguments); x.metadata.start_script.done = x.metadata.start_script.done.slice(0, -1); return x; }; });
  await p7.waitForTimeout(1200);
  var s8 = await p7.evaluate(function () { var l = document.querySelector('.start-list'); return { line: !!l.querySelector('.sl-rate'), guided: !!l.querySelector('.fb-rate[data-rate-kind="guided"]'),
    cur: !!l.querySelector('.sl-cur') }; });
  ck('a row un-checking after the end does not bring the step line back above the list\'s rating', s8.cur && !s8.line && s8.guided, JSON.stringify(s8));
  await c7.close();

  ck('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  if (R !== ROOT) {   // unlink each link by name, never a recursive delete: nothing here may walk into the real tree
    fs.readdirSync(path.join(R, 'ui')).forEach(function (n) { fs.unlinkSync(path.join(R, 'ui', n)); });
    fs.rmdirSync(path.join(R, 'ui'));
    fs.readdirSync(R).forEach(function (n) { fs.unlinkSync(path.join(R, n)); });
    fs.rmdirSync(R);
  }
  console.log('\n' + pass + '/' + (pass + fail) + (INJ ? '  (INJECT=' + INJ + ')' : ''));
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  the run threw: ' + (e && e.stack || e)); process.exit(1); });
