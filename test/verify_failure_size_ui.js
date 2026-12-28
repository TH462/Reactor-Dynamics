/*
 * verify_failure_size_ui.js — the size field of an injected failure (Inject Failure tab), real page, full stack.
 * Owner, 2026-12-26: "injected failure slider should be a fill in field and tells the range that can be entered ... it could
 * give more info like gpm at current conditions."
 *
 * What a player can do with the box (a click takes the whole number, Enter, Escape, out of range), what the plant gets (the
 * same severity as before), and that the flow line is the flow the ENGINE passes once the break is open, read off the engine.
 * INJECT=<name> serves a copy of the page with one line broken; the named check must go red. Run: node test/verify_failure_size_ui.js
 */
'use strict';
var fs = require('fs'), os = require('os'), path = require('path');
var ROOT = path.join(__dirname, '..'), INJ = process.env.INJECT || '', SHOT = process.env.SHOTS || '';
var pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (d != null ? '   (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')' : '')); }
var PATCH = {
  no_select: ['ui/app.js', "if (fresh && document.activeElement === inp) inp.select(); fresh = false; });\n    frame", "fresh = false; });\n    frame"],
  no_escape: ['ui/app.js', "e.stopPropagation(); b.bad = false; inp.value = sizeNum(b, sizeUS(b)); inp.blur();", "e.stopPropagation(); inp.blur();"],
  no_range: ['ui/app.js', "if (n < lo || n > hi) return null;", ""],
  bad_injects: ['ui/app.js', "if (bad) { bad.input.focus(); bad.input.select(); return; }", ""],
  no_resend: ['ui/app.js', "if (moved && $('fail-' + id).classList.contains('active')) cmd(failCmd(id));", ""],
  pct_sent: ['ui/app.js', "(us - m.v0) / (m.v1 - m.v0)));", "us / 100));"],
  no_follow: ['ui/app.js', "if (b.key) b.v = v; else b.sev = v; }", "}"],
  no_report: ['layers/control/control_kernel.js', "def.severity_scales || def.size_meta ? (", "def.severity_scales ? ("],
  second_law: ['engines/pwr2/pwr2_engine.js', "return { kgs: r.mdot_kgs, fluid:", "return { kgs: 1.05 * r.mdot_kgs, fluid:"],
  steam_law: ['engines/pwr2/pwr2_engine.js', "{ kgs: steamBreakKgs(eng, spec), fluid: 'steam' }", "{ kgs: 1.05 * steamBreakKgs(eng, spec), fluid: 'steam' }"],
  porv_law: ['engines/pwr2/pwr2_pressurizer.js', "stuckArea(reliefAreas(), frac) * criticalFlux(", "1.05 * stuckArea(reliefAreas(), frac) * criticalFlux("],
  flow_frozen: ['ui/app.js', "if (paneVisible('failures')) drawFlow(id);", ""],
  si_dead: ['ui/app.js', "function sizeSI(b) { return !!(b.meta.si && ui.units === 'SI'); }", "function sizeSI(b) { return false; }"]
};
function root() {
  if (!INJ) return ROOT;
  var p = PATCH[INJ]; if (!p) throw new Error('unknown INJECT ' + INJ);
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_size_')), parts = p[0].split('/');
  (function link(rel, i) {
    fs.readdirSync(path.join(ROOT, rel)).forEach(function (n) {
      var r = path.join(rel, n);
      if (n !== parts[i]) return fs.symlinkSync(path.join(ROOT, r), path.join(dir, r));
      if (i < parts.length - 1) { fs.mkdirSync(path.join(dir, r)); return link(r, i + 1); }
      var s = fs.readFileSync(path.join(ROOT, r), 'utf8');
      if (s.split(p[1]).length !== 2) throw new Error('INJECT ' + INJ + ': its line moved');
      fs.writeFileSync(path.join(dir, r), s.replace(p[1], function () { return p[2]; }));
    });
  })('', 0);
  return dir;
}

(async function () {
  var browser = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio', '--allow-file-access-from-files'] });
  var p = await (await browser.newContext({ viewport: { width: 1863, height: 998 } })).newPage(), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto('file://' + path.join(root(), 'ui', 'shell.html') + '?engine=pwr2&init=hot_full_power&dev=1&board=new');
  await p.waitForSelector('#mainMenuBtn', { state: 'attached' });
  if (await p.isVisible('#missionOverlay')) await p.click('#missionClose');
  await p.waitForTimeout(1200);
  await p.evaluate(function () {
    var s = RD.__dev.service(); s.attentionStops = false; s.timeAcceleration = 1;
    window.F = { eng: function () { return RD.__dev.service().engine.eng; },
      act: function (id) { return RD.__dev.service().assembleSnapshot().active_failures.filter(function (f) { return f.id === id; })[0] || null; },
      row: function (id) { var r = document.getElementById('fail-' + id), t = function (q) { var e = r.querySelector(q); return e && !e.hidden ? e.textContent : ''; };
        return { v: r.querySelector('input').value, unit: t('.bd-num-unit'), other: t('.fs-other'), range: t('.fs-range'), msg: t('.fs-msg'), flow: t('.fail-flow'), on: r.classList.contains('active') }; } };
  });
  await p.click('#tabbar [data-tab="failures"]'); await p.waitForTimeout(500);
  var box = '#fs-large_loca', go = '#fail-large_loca .fail-toggle';
  function row(id) { return p.evaluate(function (i) { return F.row(i); }, id || 'large_loca'); }
  function act(id) { return p.evaluate(function (i) { return F.act(i); }, id || 'large_loca'); }
  async function shot(n) {
    if (!SHOT) return;
    await p.evaluate(function () { document.getElementById('mainMenuTip').hidden = true; });
    await p.locator('#fail-large_loca').scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(SHOT, n + '.png') });
    await p.locator('#toolsCard').screenshot({ path: path.join(SHOT, n + '_tab.png') });
  }
  var num = function (s) { var m = /([\d.,]+) (gpm|lb\/s)/.exec(s); return m ? +m[1].replace(/,/g, '') / (m[2] === 'gpm' ? 15.85032 : 2.204623) : NaN; };

  var r = await row();
  ck('at rest the box holds the size the menu always offered, with its unit, the second unit and the range',
    r.v === '1.24' && r.unit === 'in²' && /8\.0 cm²/.test(r.other) && /0\.02 to 3\.10 in²/.test(r.range) && !r.msg, r);
  ck('no slider is left on the tab', await p.evaluate(function () { return !document.querySelector('#failList input[type=range]'); }));
  await p.waitForTimeout(400); await shot('1_at_rest');

  /* the box, by hand */
  await p.click(box); await p.keyboard.type('9', { delay: 30 });
  r = await row();
  ck('a click takes the whole number: typing 9 leaves 9, not 1.249', r.v === '9', r.v);
  ck('out of range says so and names the range', /0\.02 to 3\.10 in²/.test(r.msg) && r.flow === '', r);
  await shot('3_out_of_range');
  await p.click(go); await p.waitForTimeout(200);
  ck('Inject with a size out of range injects nothing', !(await act()), String(JSON.stringify(await act())));
  if (await act()) await p.click(go);
  await p.click(box); await p.keyboard.press('Escape');
  r = await row();
  ck('Escape puts the size back and clears the message', r.v === '1.24' && !r.msg, r);

  /* the size goes down as the old severity */
  await p.click(box); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('0.62'); r = await row();
  ck('while typing, the second unit and the flow follow the text', /4\.0 cm²/.test(r.other) && num(r.flow) > 30 && num(r.flow) < 60, r);
  await p.keyboard.press('Enter'); await p.waitForTimeout(150); await shot('2_size_typed');
  var said = num((await row()).flow);
  ck('Enter alone injects nothing: the button does', !(await act()));
  await p.click(go); await p.waitForTimeout(80);
  var a = await act(), area = await p.evaluate(function () { return F.eng().brk && F.eng().brk.area_m2; });
  ck('0.62 in² reaches the plant as severity 0.2, a hole of 4.0 cm²', a && Math.abs(a.severity - 0.2) < 1e-4 && Math.abs(area - 4e-4) < 1e-7, { a: a, area: area });

  /* the flow line against the engine's own discharge, for each failure that has one */
  async function against(id, sev, sec) {
    return p.evaluate(function (q) {
      var s = RD.__dev.service(), was = s.timeAcceleration; s.stop(); s.timeAcceleration = 1;
      s.handleCommand({ action: 'inject_failure', failure_id: q.id, severity: q.sev });
      if (q.id === 'stuck_porv_open') { s.handleCommand({ action: 'open_porv_manual' }); s.advanceCycles(5); s.handleCommand({ action: 'close_porv' }); }
      var t1 = s.simTime + q.sec, worst = 0, last = null;
      while (s.simTime < t1) {
        var said = s.layer.getFailureFlow(q.id, q.sev).kgs; s.engine.step(0.02);
        var ts = s.engine.getTrueState(), real = /steam_line/.test(q.id) ? F.eng()._slbKgs : q.id === 'stuck_porv_open' ? ts.relief_flow_kgs : ts.leak_flow * 450000 / 15.85032;
        s.advanceCycles(1);
        if (real > 0) worst = Math.max(worst, Math.abs(said / real - 1)); last = [said, real];
      }
      s.handleCommand({ action: 'clear_failure', failure_id: q.id }); s.timeAcceleration = was; s.start();
      return { worst: worst, last: last };
    }, { id: id, sev: sev, sec: sec });
  }
  await p.click(go); await p.waitForTimeout(200);
  ck('Clear takes it out', !(await act()));
  for (var c of [['large_loca', 0.2], ['rcp_seal_leak', 1], ['sgtr', 0.4], ['steam_line_break', 0.1], ['stuck_porv_open', 0.5]]) {
    var w = await against(c[0], c[1], 4);
    ck(c[0] + ': the flow told is the flow the plant passes in its next step, within 2 %', w.last && w.last[1] > 0 && w.worst < 0.02, w);
  }
  ck('the text before the injection said that flow too (45 kg/s class)', said > 40 && said < 50, said);

  /* an open break, resized by hand; a refused text; a change from outside */
  await p.click(go); await p.waitForTimeout(300); var f1 = (await row()).flow; await p.waitForTimeout(2500); var f2 = (await row()).flow;
  ck('the flow line keeps following the plant while the hole is open', /^Flowing now/.test(f1) && f1 !== f2, [f1, f2]);
  await p.click(box); await p.keyboard.type('0.31'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  a = await act(); ck('Enter resizes the open hole', a && Math.abs(a.severity - 0.1) < 1e-4, a);
  await p.click(box); await p.keyboard.type('99'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  a = await act(); r = await row(); ck('out of range on an open hole: the plant keeps its size and the message says which', a && Math.abs(a.severity - 0.1) < 1e-4 && /still 0\.31 in²/.test(r.msg), [a, r.msg]);
  await p.click(box); await p.keyboard.press('Escape');
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.6 }); });
  await p.waitForTimeout(500); r = await row(); ck('a size set by a save or a scenario shows in the box', r.v === '1.86', r.v);
  await p.click(go); await p.waitForTimeout(200);

  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 0.4 }); });
  await p.waitForTimeout(500); r = await row('stuck_porv_open'); ck('...and so does the relief valve\'s', r.v === '40' && r.on, r.v);
  await p.click('#fail-stuck_porv_open .fail-toggle');

  /* the ends, the turned-round row, SI */
  await p.click('#fs-sgtr'); await p.keyboard.type('0.671'); await p.keyboard.press('Enter'); await p.click('#fail-sgtr .fail-toggle'); await p.waitForTimeout(150);
  a = await act('sgtr'); ck('the top of the range is severity 1 exactly', a && a.severity === 1, a); await p.click('#fail-sgtr .fail-toggle');
  await p.click('#fs-degraded_hpi'); await p.keyboard.type('30'); await p.keyboard.press('Enter'); await p.click('#fail-degraded_hpi .fail-toggle'); await p.waitForTimeout(150);
  a = await act('degraded_hpi'); ck('30 % injection flow left is severity 0.7', a && Math.abs(a.severity - 0.7) < 1e-9, a); await p.click('#fail-degraded_hpi .fail-toggle');
  await p.evaluate(function () { document.querySelector('[data-units="SI"]').click(); }); await p.waitForTimeout(400);
  r = await row(); ck('in SI the box turns to cm² with the US figure behind it', r.v === '12.0' && r.unit === 'cm²' && /1\.86 in²/.test(r.other) && /0\.1 to 20\.0 cm²/.test(r.range), r);
  await p.click(box); await p.keyboard.type('8'); await p.keyboard.press('Enter'); await p.evaluate(function () { document.querySelector('[data-units="US"]').click(); }); await p.waitForTimeout(400);
  r = await row(); ck('8 cm² typed in SI is 1.24 in²', r.v === '1.24', r.v);
  ck('no page error', errs.length === 0, errs.join(' | '));
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.stack); process.exit(1); });
