/* verify_telemetry_ui.js — the two analytics events added 2026-12-15, in the page (owner, 2026-12-15: "Add the
 * failures injected table. Are you also going to include a section for the scenarios some can see how far people
 * get in them?"). Wraps RD.Telemetry.event and records every accepted call, then:
 *   1. Main Menu > Scenarios > Steam break outside containment, Start the break, ride 55 plant-s (45 until 2026-12-18: the 3 s dump lag moved the tell row 40 -> 49 s, #960): ONE guided_start
 *      (steps 9), ONE guided_row per checked row (rows 0, 1, 2), and NO failure_inject although the start's own
 *      timed event has injected steam_line_break (it goes to the service directly, not through the tab).
 *   2. Inject Failure tab > PORV Stuck Open: exactly ONE failure_inject {stuck_porv_open, start
 *      steam_break_outside, mode a number}; moving its severity slider (a re-send of inject_failure) and clearing
 *      it add none.
 * Step 0 of the change, measured on develop eae4fcdb with this runner's ride: the same run emitted session_start,
 * panel_open, command{begin_start_script}, plant_mode, milestone and command{inject_failure} — no row event and
 * no failure id.
 * INJECTIONS (INJECT=<name>, each run and seen red 2026-12-15, lane/dash): no_tel drops the toggle's
 * TEL.failureInject call; slider_counts counts the slider's re-send; no_guided unwires TEL.guided from tick;
 * no_instr drops the instrument panel's call; early_complete fires guided_complete after one row; refused_counts files a refused toggle;
 * from_snapshot counts injections off active_failures instead of the button (counts the scripted break);
 * fb_unnamed files the header button as settings; fb_no_close drops the close; fb_sent_true closes as sent;
 * fb_esc_bypass closes on Escape without the event; no_guided_rate drops the guided list's thumbs.
 * Save/Load/Continue (2026-12-26): no_saved, no_loaded, one_reason, no_continue, save_as_command, keep_value, drop_silent (each run and seen red).
 * A patched copy of ui/app.js is served from a shadow tree of symlinks in the OS temp dir. Run:
 * node test/verify_telemetry_ui.js */
'use strict';
var path = require('path'), fs = require('fs'), os = require('os');
var ROOT = path.join(__dirname, '..'), INJ = process.env.INJECT || '', pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

var PATCH = {
  no_tel: ["        if (!(fr && (fr.type === 'error' || fr.type === 'blocked'))) TEL.failureInject(id);", ''],
  slider_counts: ["if (moved && $('fail-' + id).classList.contains('active')) cmd(failCmd(id));",
    "if (moved && $('fail-' + id).classList.contains('active')) { cmd(failCmd(id)); TEL.failureInject(id); }"],
  no_guided: ['        this.guided(s);\n', ''],
  side_counts: ['o.push(r[3] && r[3].quiet ? null : k++);', 'o.push(k++);'],   // the hidden heater row sent and counted
  no_instr: ["    TEL.failureInject(('instr.' + mode + '.' + id).slice(0, 48));", ''],
  early_complete: ['        if (!gd.complete && total > 0 && gd.n >= total) {', '        if (!gd.complete && total > 0 && gd.n >= 1) {'],
  refused_counts: ["        if (!(fr && (fr.type === 'error' || fr.type === 'blocked'))) TEL.failureInject(id);", '        TEL.failureInject(id);'],
  fb_unnamed: ["$('fbHeaderBtn').addEventListener('click', function () { openFeedback('header'); });", "$('fbHeaderBtn').addEventListener('click', function () { openFeedback('settings'); });"],
  fb_no_close: ['    if (fbShown) { TEL.feedbackClose(fbShown.sent); fbShown = null; }', '    fbShown = null;'],
  fb_sent_true: ['TEL.feedbackClose(fbShown.sent);', 'TEL.feedbackClose(true);'],
  fb_esc_bypass: ["        if (!$('feedbackOverlay').hidden) closeFeedback();", "        if (!$('feedbackOverlay').hidden) closeModal('feedbackOverlay');"],
  no_guided_rate: ["    if (ss.armed_at != null && nRows && done.length >= nRows && ", "    if (false && "],
  keep_value: ["      e.target.value = '';", '      '],
  drop_silent: ["localStorage.removeItem(AUTOSAVE_KEY); TEL.saveUse('continue_unreadable');", 'localStorage.removeItem(AUTOSAVE_KEY);'],
  no_saved: ["    TEL.saveUse('saved');", ''],
  no_loaded: ["TEL.saveUse(err ? 'file_' + why : 'loaded');", "if (err) TEL.saveUse('file_' + why);"],
  one_reason: ["function saveWhy(msg) { return ", "function saveWhy(msg) { return 'refused'; return "],
  no_continue: ["    TEL.saveUse('continue_' + (a.walkthrough", "    void ('continue_' + (a.walkthrough"],
  save_as_command: ["    TEL.saveUse('saved');", "    TEL.saveUse('saved'); TEL.command({ action: 'save' });"],
  from_snapshot: ['        this.guided(s);\n', '        this.guided(s);\n        (s.active_failures || []).forEach(function (f) { if (!seen["fi:" + f.id]) { seen["fi:" + f.id] = true; this.failureInject(f.id); } }, this);\n'],
};
function shadowRoot() {
  if (!INJ) return ROOT;
  var pt = PATCH[INJ]; if (!pt) throw new Error('unknown INJECT ' + INJ);
  var src = fs.readFileSync(path.join(ROOT, 'ui', 'app.js'), 'utf8');
  if (src.indexOf(pt[0]) < 0) throw new Error('INJECT ' + INJ + ' did not match its anchor: the source moved');
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_tel_'));
  fs.readdirSync(ROOT).forEach(function (n) { if (n !== 'ui') fs.symlinkSync(path.join(ROOT, n), path.join(dir, n)); });
  fs.mkdirSync(path.join(dir, 'ui'));
  fs.readdirSync(path.join(ROOT, 'ui')).forEach(function (n) { if (n !== 'app.js') fs.symlinkSync(path.join(ROOT, 'ui', n), path.join(dir, 'ui', n)); });
  fs.writeFileSync(path.join(dir, 'ui', 'app.js'), src.split(pt[0]).join(pt[1]));
  return dir;
}

(async function () {
  var R = shadowRoot();
  var URL = 'file://' + path.join(R, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
  var b = await require('playwright').chromium.launch({ headless: true });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
  await p.evaluate(function () {
    window.__ev = [];
    var o = RD.Telemetry.event;
    /* every call TEL makes, as the schema would send it: no endpoint in a checkout, so event() itself sends
     * nothing (invariant b) — _clean() is what the wire would carry */
    RD.Telemetry.event = function (n, pr) { window.__ev.push({ n: n, p: RD.Telemetry._clean(n, pr) || {} }); return o.apply(this, arguments); };
  });
  var evs = function (name) { return p.evaluate(function (name) { return window.__ev.filter(function (e) { return e.n === name; }).map(function (e) { return e.p; }); }, name); };
  if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
  await p.click('[data-mmode="accidents"]');
  await p.click('[data-mscenario="steam_break_outside"]');
  await p.waitForSelector('.start-list'); await p.waitForTimeout(700);
  ck('loading the start files no guided_start (the load is session_start)', (await evs('guided_start')).length === 0);
  if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
  await p.click('[data-sl-start]');
  await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
  await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
    var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + 55) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); });
  await p.waitForTimeout(1200);
  var snap = await p.evaluate(function () { var s = RD.__dev.service().assembleSnapshot(); return { done: s.metadata.start_script.done.slice().sort(), act: s.active_failures.map(function (f) { return f.id; }) }; });
  var gs = await evs('guided_start'), gr = await evs('guided_row');
  ck('the press files ONE guided_start, steps 9', gs.length === 1 && gs[0].id === 'steam_break_outside' && gs[0].steps === 9, JSON.stringify(gs));
  var rows = gr.map(function (e) { return e.step; }).sort().join();
  ck('each checked row files ONE guided_row (rows ' + snap.done.join() + ')', snap.done.length >= 3 && rows === snap.done.join()
    && gr.every(function (e) { return e.id === 'steam_break_outside' && e.sim_seconds >= 0 && e.sim_seconds <= 60; }), rows + ' ' + JSON.stringify(gr));
  ck('no guided_complete with 3 of 9 rows checked', (await evs('guided_complete')).length === 0, JSON.stringify(await evs('guided_complete')));
  ck('the start\'s scripted steam_line_break is active and filed NO failure_inject',
    snap.act.indexOf('steam_line_break') >= 0 && (await evs('failure_inject')).length === 0, snap.act.join() + ' / ' + JSON.stringify(await evs('failure_inject')));

  await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(300);
  await p.click('#fail-stuck_porv_open .fail-toggle'); await p.waitForTimeout(400);
  var fi = await evs('failure_inject');
  ck('the Inject Failure toggle files exactly ONE failure_inject, with the running start and the mode',
    fi.length === 1 && fi[0].id === 'stuck_porv_open' && fi[0].start === 'steam_break_outside' && typeof fi[0].mode === 'number', JSON.stringify(fi));
  var hasSlider = await p.evaluate(function () {
    var sl = document.getElementById('fs-stuck_porv_open'); if (!sl) return false;
    sl.focus(); sl.value = '40'; sl.blur();
    return RD.__dev.service().assembleSnapshot().active_failures.some(function (f) { return f.id === 'stuck_porv_open' && f.severity === 0.4; }); });
  await p.waitForTimeout(300);
  ck('typing a new size on the active failure files no second failure_inject', hasSlider && (await evs('failure_inject')).length === 1, String(hasSlider));
  await p.click('#fail-stuck_porv_open .fail-toggle'); await p.waitForTimeout(300);
  var cleared = await p.evaluate(function () { return !RD.__dev.service().assembleSnapshot().active_failures.some(function (f) { return f.id === 'stuck_porv_open'; }); });
  ck('clearing it files none either', cleared && (await evs('failure_inject')).length === 1);
  /* A REFUSED toggle files nothing: the service is made to refuse inject_failure for one press. */
  var refused = await p.evaluate(function () {
    var s = RD.__dev.service(), orig = s.handleCommand;
    s.handleCommand = function (c) { return c && c.action === 'inject_failure' ? { type: 'blocked', code: 'TEST', message: 'refused' } : orig.apply(this, arguments); };
    document.querySelector('#fail-sgtr .fail-toggle').click();
    s.handleCommand = orig;
    return true;
  });
  await p.waitForTimeout(300);
  ck('a toggle the plant refuses files no failure_inject', refused && (await evs('failure_inject')).length === 1, JSON.stringify(await evs('failure_inject')));
  /* AN ADVANCED INSTRUMENT FAILURE counts too (coordinator, 2026-12-15): instr.<mode>.<instrument>. */
  var instr = await p.evaluate(function () {
    var t = document.getElementById('advExpToggle'); if (t && document.getElementById('advFailPanel').hidden) t.click();
    var sel = document.getElementById('advInstr'); if (!sel || !sel.options.length) return null;
    document.getElementById('advMode').value = 'stuck';
    document.getElementById('advApply').click();
    return sel.value;
  });
  await p.waitForTimeout(300);
  var fiAll = await evs('failure_inject');
  ck('applying an Advanced instrument failure files ONE failure_inject, id instr.stuck.<instrument>',
    !!instr && fiAll.length === 2 && fiAll[1].id === ('instr.stuck.' + instr).slice(0, 48), instr + ' ' + JSON.stringify(fiAll[1]));
  /* COMPLETION ONLY AT THE LAST ROW: every row of the outside break checked (MSIV shut, then
   * ride until all 10 rows are done, one of them the hidden heater row, which is not sent, cap 2700 plant-s), and guided_complete files exactly once. 1500 -> 1800 s
   * (2026-12-18, #960): with SHUT at 55 s the 'stable' row ticks at 1619 s (26:59, MEASURED), inside the start's
   * own 'by 28 min'; 1500 s stopped short of it. 1800 -> 2700 s
   * (2026-12-23, rc32): the pressurizer that loses heat brings pressure back later, by 34 min (was 28). */
  await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s.timeAcceleration = 10;
    s.handleCommand({ action: 'close_msiv' });
    var at = s.assembleSnapshot().metadata.start_script.starts_at, n = 0;
    while (s.simTime < at + 2700 && s.assembleSnapshot().metadata.start_script.done.length < 10 && n++ < 200000) s.advanceCycles(1);
    s.timeAcceleration = 1; s.start(); });
  await p.waitForTimeout(1200);
  var allDone = await p.evaluate(function () { return RD.__dev.service().assembleSnapshot().metadata.start_script.done.length; });
  var gc = await evs('guided_complete');
  ck('guided_complete files once, only when every row (' + allDone + '/10) has checked', allDone === 10 && gc.length === 1, allDone + ' rows, ' + gc.length + ' complete');
  /* the last row keeps the number it had before the heater row came in, and the hidden row is not sent */
  var gAll = (await evs('guided_row')), last = gAll.filter(function (e) { return e.step === 8; })[0];
  ck('nine rows sent, numbers 0 to 8, number 8 is "Primary pressure is back", the one that ends the list, and the hidden heater row has none', gAll.map(function (e) { return e.step; }).sort().join() === '0,1,2,3,4,5,6,7,8' && !!last && !!gc[0] && last.sim_seconds === gc[0].sim_seconds, JSON.stringify(gAll.slice(-3)) + ' ' + JSON.stringify(gc));
  /* the end of a guided list: the feedback line, no thumbs, nothing rated (owner, 2026-12-26) */
  await p.click('#tabbar [data-tab="instructor"]'); await p.waitForTimeout(600);
  var gRate = await p.evaluate(function () { var r = document.querySelector('.start-list .fb-rate'); return r ? r.textContent.replace(/\s+/g, ' ').trim() : null; });
  ck('the finished guided list ends with the feedback line and rates nothing', /^If you had issues with this \w+, leave feedback\.$/.test(gRate || '') && !(await p.$('.start-list [data-rate]')) && !(await evs('rating')).length, gRate);

  /* THE FEEDBACK FORM (owner, 2026-12-15: "Has anybody actually clicked on the feedback button and seen that
   * screen?"): the header button files ONE feedback_open{from:'header'}; closing unsent files feedback_close
   * {sent:false}; a second showing closed with Escape files its own pair, and nothing carries the message. */
  await p.click('#fbHeaderBtn'); await p.waitForTimeout(300);
  var fo = await evs('feedback_open');
  ck('the header feedback button files exactly ONE feedback_open {from: header}, and no close yet',
    await p.isVisible('#feedbackOverlay') && fo.length === 1 && fo[0].from === 'header' && (await evs('feedback_close')).length === 0, JSON.stringify(fo));
  await p.fill('#fbNote', 'private words').catch(function () {});
  await p.click('#fbClose'); await p.waitForTimeout(300);
  var fc = await evs('feedback_close');
  ck('closing it without sending files ONE feedback_close {sent: false}', fc.length === 1 && fc[0].sent === false, JSON.stringify(fc));
  await p.click('#fbHeaderBtn'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  var fbAll = await p.evaluate(function () { return window.__ev.filter(function (e) { return /^feedback_/.test(e.n); }); });
  ck('a second showing closed with Escape files one more open and one more close; no event carries the message',
    fbAll.map(function (e) { return e.n; }).join() === 'feedback_open,feedback_close,feedback_open,feedback_close'
    && JSON.stringify(fbAll).indexOf('private') < 0, JSON.stringify(fbAll));
  /* SAVE, LOAD, CONTINUE (2026-12-26): each press files ONE save_use word and no command; nothing out of a file travels. */
  var mark = await p.evaluate(function () { return window.__ev.length; });
  var since = function () { return p.evaluate(function (m) { return window.__ev.slice(m).filter(function (e) { return e.n === 'save_use' || e.n === 'command'; }).map(function (e) { return e.n === 'command' ? 'command:' + e.p.action : e.p.what; }); }, mark); };
  var step = async function (name, want, act) {
    mark = await p.evaluate(function () { return window.__ev.length; });
    await act(); await p.waitForTimeout(500);
    var got = (await since()).filter(function (w) { return w !== 'command:set_speed'; });
    ck(name, got.join() === want, got.join() || '(nothing)');
  };
  var file = function (name, text) { return function () { return p.setInputFiles('#loadFile', { name: name, mimeType: 'application/json', buffer: Buffer.from(text) }); }; };
  var saved = '';
  await step('Save files ONE saved, after a real download', 'saved', async function () {
    var dl = p.waitForEvent('download');
    await p.evaluate(function () { document.querySelector('[data-act="save"]').click(); });
    saved = fs.readFileSync(await (await dl).path(), 'utf8');
  });
  await step('loading that file files ONE loaded', 'loaded', file('private_name.json', saved));
  await step('a file that is not JSON files file_unreadable', 'file_unreadable', file('b.json', 'private words'));
  await step('a JSON file that is not a save files file_unreadable', 'file_unreadable', file('c.json', '{"a":1}'));
  var other = JSON.parse(saved); other.metadata.plant_id = 'private_plant';
  await step('a save for another plant files file_other_plant', 'file_other_plant', file('d.json', JSON.stringify(other)));
  var broken = JSON.parse(saved); delete broken.engine;
  await step('a save the plant refuses files file_refused', 'file_refused', file('e.json', JSON.stringify(broken)));
  var auto = function (snapshot, hours, walkthrough) { return p.evaluate(function (a) {
    localStorage.setItem('rd_autosave', JSON.stringify({ v: 1, savedAt: Date.now() - a.h * 3600000, release: '', engine: RD.__dev.service().assembleSnapshot().metadata.plant_id, initState: 'hot_full_power', mode: 1, walkthrough: a.w, snapshot: a.s }));
  }, { s: snapshot, h: hours, w: walkthrough }); };
  var press = async function (name, want, snapshot, hours, walkthrough) {
    await auto(snapshot, hours, walkthrough);
    if (await p.isVisible('#missionOverlay')) await p.evaluate(function () { document.getElementById('missionClose').click(); });
    await p.click('#mainMenuBtn'); await p.waitForTimeout(300);
    await auto(snapshot, hours, walkthrough);   // opening the menu autosaves: put the planted one back
    await step(name, want, function () { return p.click('[data-mcontinue]'); });
  };
  /* THE SAME FILE TWICE: a real path through the file chooser (a buffer payload fires change whatever the value is). */
  var twiceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_save_')), twice = path.join(twiceDir, 's.json');
  fs.writeFileSync(twice, saved);
  var pick = async function (f) { var w = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(function () { document.getElementById('loadFile').click(); })]); await w[0].setFiles(f); await p.waitForTimeout(500); };
  await step('the same file picked twice loads twice', 'loaded,loaded', async function () { await pick(twice); await pick(twice); });
  fs.writeFileSync(twice, 'nope');
  await step('the same refused file picked twice is counted twice', 'file_unreadable,file_unreadable', async function () { await pick(twice); await pick(twice); });
  fs.unlinkSync(twice); fs.rmdirSync(twiceDir);
  await step('a broken automatic save is dropped and counted ONCE, with no press', 'continue_unreadable', async function () {
    if (await p.isVisible('#missionOverlay')) await p.evaluate(function () { document.getElementById('missionClose').click(); });
    await p.click('#mainMenuBtn'); await p.waitForTimeout(200);
    await p.evaluate(function () { document.getElementById('missionClose').click(); localStorage.setItem('rd_autosave', '{broken'); RD.__dev.readAutosave(); RD.__dev.readAutosave(); });
  });
  var good = JSON.parse(saved);
  var wt = { id: 'pwr_startup_1', step: 0 };
  await press('Continue on a fresh free-play save', 'continue_free_hour', good, 0.1, null);
  await press('Continue on a walkthrough save from 3 hours ago', 'continue_walkthrough_day', good, 3, wt);
  await press('Continue on a save 3 days old', 'continue_free_week', good, 72, null);
  await press('Continue on a save 30 days old', 'continue_free_older', good, 720, null);
  await press('Continue on a save the plant refuses', 'continue_refused', broken, 1.5, null);
  var all = await p.evaluate(function () { return JSON.stringify(window.__ev.filter(function (e) { return e.n === 'save_use'; })); });
  ck('no save_use carries a file name, its text or a plant value', !/private|json|[0-9]/.test(all), all.slice(0, 120));
  ck('no page errors', !errs.length, errs[0]);
  await b.close();
  if (R !== ROOT) {   // unlink each link by name, never a recursive delete: nothing here may walk into the real tree
    fs.readdirSync(path.join(R, 'ui')).forEach(function (n) { fs.unlinkSync(path.join(R, 'ui', n)); });
    fs.rmdirSync(path.join(R, 'ui'));
    fs.readdirSync(R).forEach(function (n) { fs.unlinkSync(path.join(R, n)); });
    fs.rmdirSync(R);
  }
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
