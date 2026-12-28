#!/usr/bin/env node
'use strict';
/* verify_flow_taps_ui — the cooldown system's water and the flow meter (2026-12-27, for 1.13), in a real browser, on the old
 * board and on ?board=new. The coolant pipes on the generator side stand still when only the cooldown system moves water and
 * run in natural circulation; the pipes the cooldown water passes run in both. The gauge, the true-state panel and the strip
 * chart's true trace agree within 1 point. INJECT=ring|panel|trace|core|meter puts one defect back and must turn it red. */
var path = require('path'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
var INJECT = process.env.INJECT || '';
/* file, find, replace: served to the page in place of the shipped source */
var BREAK = {
  ring:  ['ui/diagram/board/pwr_board_wiring.js', 'return t.rcs_tap_flow_pct != null ? t.rcs_tap_flow_pct : t.pump_flow_pct; },', 'return t.pump_flow_pct; },',
          'primary:  (i.rcs_flow || 0) / 100,', 'primary:  (((s.true_state || {}).pump_flow_pct) || 0) / 100,'],
  core:  ['ui/diagram/board/pwr_board_wiring.js', 'core:     ((i.rcs_flow || 0) + round) / 100,', 'core:     (i.rcs_flow || 0) / 100,'],
  panel: ['ui/app.js', 'var f = tapFlowPct(t);', 'var f = t.pump_flow_pct;'],
  trace: ['ui/app.js', 'tru: tapFlowPct,', 'tru: function (t) { return t.pump_flow_pct; },'],
  meter: ['engines/pwr2/pwr2_engine.js', '100 * sys.mdot_tap / 1630 / Math.sqrt', '0 * sys.mdot_tap / 1630 / Math.sqrt']
};
var SIDE = ['pms2ktjq4ma', 'pms2kovvgnh', 'pms2kozvu94', 'pms2kp1148p', 'pms3yu50gqp', 'pmColdSpray'];   /* generator side */
var CORE = ['pms2ktktnan', 'pms3yu3x86i', 'pms3x37ze9p'];   /* between the cooldown system's two connections and the vessel */
/* state: [name, preset, what to do to it] */
var STATES = [['full power', 'hot_full_power'], ['natural circulation', 'hot_shutdown', 'natural'],
  ['cooldown system only', 'cold_shutdown'], ['both', 'hot_shutdown', 'both']];
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; if (!ok || process.env.VERBOSE) console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '   (' + note + ')'); }

(async function () {
  var browser = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio', '--allow-file-access-from-files'] });
  for (var board of ['old', 'new']) {
    var page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage(), errors = [];
    page.on('pageerror', function (e) { errors.push(String(e && e.message || e)); });
    if (BREAK[INJECT]) await page.route('**/' + BREAK[INJECT][0] + '*', function (route) {
      var b = BREAK[INJECT], src = fs.readFileSync(path.join(ROOT, b[0]), 'utf8');
      for (var i = 1; i < b.length; i += 2) { if (src.indexOf(b[i]) < 0) throw new Error('injection target gone: ' + b[i]); src = src.replace(b[i], b[i + 1]); }
      route.fulfill({ body: src, contentType: 'text/javascript; charset=utf-8' });
    });
    await page.goto('file://' + ROOT + '/ui/shell.html?engine=pwr2&dev=1&view=primary' + (board === 'new' ? '&board=new' : ''));
    await page.waitForFunction(function () { return window.RD && RD.__dev && RD.__dev.service(); }, null, { timeout: 60000 });
    for (var st of STATES) {
      await page.evaluate(function (st) {
        var EN = RD.pwr2.engine, was = EN.ICS.hot_shutdown.shutdown_h;
        if (st[2]) EN.ICS.hot_shutdown.shutdown_h = 10;   /* enough decay heat that natural circulation stands clear of the slowest drawn flow (2 %) */
        RD.__dev.switchEngine('pwr2', st[1]);
        EN.ICS.hot_shutdown.shutdown_h = was;
        var svc = RD.__dev.service(), eng = svc.engine.eng;
        svc.attentionStops = false; svc.timeAcceleration = 60;
        document.querySelectorAll('.modal-close, [data-mission-dismiss]').forEach(function (b) { b.click(); });
        function ride(sec) { for (var i = 0; i < sec / 6; i++) svc.advanceCycles(1); }
        if (st[2]) { EN.command(eng, 'rhr_align', false); ride(600); }
        if (st[2] === 'both') { EN.command(eng, 'rhr_hx', 0); EN.command(eng, 'rhr_align', true); ride(300); }
        if (!st[2]) ride(120);
        svc.timeAcceleration = 1; RD.__dev.setSeries('rcs_flow', true, 'both'); document.querySelector('#tabbar [data-tab="indications"]').click(); svc.advanceCycles(1);
      }, st);
      await page.waitForTimeout(700);
      var r = await page.evaluate(function (ids) {
        var svc = RD.__dev.service(), snap = svc.assembleSnapshot(), t = snap.true_state, gauge = 0, n = 20, i;
        for (i = 0; i < n; i++) gauge += svc.advanceCycles(1).instruments.rcs_flow / n;   /* the gauge's own noise, averaged out */
        var cell = document.querySelector('#indicationsList [data-ser="rcs_flow"] .nv-true'), panel = cell && cell.textContent;
        var csv = RD.__dev.buildCsv().trim().split('\n'), head = csv[0].split(','), col = -1;
        head.forEach(function (h, j) { if (/^rcs_flow_phys/.test(h)) col = j; });
        var moving = {};
        ids.forEach(function (id) { var g = document.querySelector('[data-pipe="' + id + '"]'), f = g && g.querySelector('polyline[stroke-dasharray]');
          moving[id] = f ? f.style.animationPlayState !== 'paused' : null; });
        return { gauge: gauge, panel: panel, trace: col < 0 ? null : +csv[csv.length - 1].split(',')[col] / (RD.BoardChoice.classic ? 1 : 345),   /* gpm on the new board, 34,500 is 100 % */ pct: /gpm/.test(panel) ? (/(\d+) %/.exec(panel) || [])[1] : panel, moving: moving, ring: t.pump_flow_pct, tap: t.rcs_tap_flow_pct };
      }, SIDE.concat(CORE));
      var tag = board + ' board, ' + st[0] + ': ', only = st[0] === 'cooldown system only', nat = st[0] === 'natural circulation' || st[0] === 'both';
      var note = 'ring ' + r.ring.toFixed(2) + ', taps ' + r.tap.toFixed(2) + ', gauge ' + r.gauge.toFixed(2) + ', trace ' + r.trace + ', panel "' + r.panel + '"';
      if (process.env.VERBOSE) console.log(tag + note + '  ' + JSON.stringify(r.moving));
      var num = parseFloat(r.pct);
      ck(tag + 'the gauge, the panel and the chart\'s true trace agree within 1 point', r.trace !== null && Math.abs(r.gauge - num) <= 1 &&
         Math.abs(r.gauge - r.trace) <= 1 && Math.abs(num - r.trace) <= 1, note);
      var NEW = ['pms2ktjq4ma', 'pms3yu50gqp', 'pmColdSpray'];   // drawn on the reactor's side there: the cooldown system leaves and enters beyond them, and the last carries the charging water
      var side = SIDE.filter(function (id) { return !(only && board === 'new' && NEW.indexOf(id) >= 0); }).filter(function (id) { return r.moving[id] !== !only; });
      ck(tag + 'the generator-side pipes ' + (only ? 'stand still' : 'run'), !side.length, note + '; wrong: ' + side.join(' '));
      var core = CORE.filter(function (id) { return r.moving[id] !== true; });
      ck(tag + 'the pipes at the reactor run', !core.length, note + '; wrong: ' + core.join(' '));
      if (only) ck(tag + 'the panel says the pump is off and the cooldown system moves water through the reactor only', /PUMP OFF.*cooldown system: reactor only/.test(r.panel) && !/NATURAL/.test(r.panel), r.panel);
      if (nat) ck(tag + 'the panel says natural circulation and the meter reads it', /NATURAL CIRC/.test(r.panel) && r.gauge > 1.2, note);
    }
    ck(board + ' board: no page errors', !errors.length, errors.slice(0, 3).join(' | '));
    if (process.env.SHOT) {
      await page.evaluate(function () { RD.__dev.switchEngine('pwr2', 'cold_shutdown'); var s = RD.__dev.service(); for (var i = 0; i < 30; i++) s.advanceCycles(1); });
      await page.waitForTimeout(1500);
      await page.evaluate(function () { document.querySelector('#tabbar [data-tab="indications"]').click(); document.querySelectorAll('button').forEach(function (b) { if (/^\W*Close$/.test(b.textContent.trim()) && b.offsetParent && b.closest('[class*=modal], [role=dialog]')) b.click(); }); var r = document.querySelector('#indicationsList [data-ser="rcs_flow"]'); if (r) r.scrollIntoView({ block: 'center' }); });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(process.env.SHOT, board + '_board_cold_shutdown.png') });
    }
    await page.context().close();
  }
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed, ' + (pass + fail) + ' checks');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
