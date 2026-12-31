/* run_nss_console_walk.js: how the player gets about the console, with the ship's engine behind it (panel spec 7.1): the whole board, walking up, the cyan glow, from an
 * alarm to its gauge, pinned gauges, the switch that puts the helps away, and a second browser window on the same ship (ui/nss/nss_twin.js). A fault is one changed text in one file.
 *   node test/run_nss_console_walk.js --no-faults   the checks alone */
'use strict';
var fs = require('fs'), path = require('path'), pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); }
var UI = path.join(__dirname, '..', 'ui', 'nss'), URL = 'file://' + path.join(UI, 'console.html'), LANES = +process.env.NSS_JOBS || 6;
var PAGE = 'nss_console.js', FAR = 'nss_console_far.js', TWIN = 'nss_twin.js', LINK = 'nss_console_link.js', PLANT = 'nss_plant.js', PANE = 'nss_reactor_pane.js', LIVE = 'nss_live.js', CSS = 'console.css';

async function look(b, fault) {
  var out = [], errs = [], r, q; function ck(id, n, ok, note) { out.push([id, n, !!ok, note]); }
  var x = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  if (fault) await x.route('**/ui/nss/' + fault[1], function (r) { var s = fs.readFileSync(path.join(UI, fault[1]), 'utf8'), t = s.split(fault[2]).join(fault[3]); if (t === s) { console.log('fault anchor lost: ' + fault[0]); process.exit(2); } r.fulfill({ contentType: /css$/.test(fault[1]) ? 'text/css' : 'text/javascript', body: t }); });
  x.on('page', function (w) { w.setDefaultTimeout(6000); w.on('pageerror', function (e) { errs.push(process.env.STACK ? e.stack : e.message); }); });
  var p = await x.newPage(); await p.goto(URL); await p.waitForFunction(function () { return /Simulated plant|did not start/.test(document.getElementById('notice').textContent); }, null, { timeout: 60000 });
  function wait(w, f, a) { return w.waitForFunction(f, a, { timeout: 5000 }).then(function () { return true; }, function () { return false; }); }
  function spot(w, id) { return w.evaluate(function (id) { var o = RD.nss.page.live.filter(function (o) { return o.it.id === id && o.own !== 'pic' && o.own !== 'pin'; })[0].el.getBoundingClientRect(); return [o.x + o.width / 2, o.y + o.height / 2]; }, id); }
  function panel(w) { return w.evaluate(function () { return document.querySelector('#strip [aria-current=true]').dataset.p; }); }

  try {
  r = await p.evaluate(function () { var f = document.getElementById('far'), S = RD.nss.page.S; return { on: !f.hidden, sec: f.querySelectorAll('section').length, t: f.textContent, v: Math.round(S.g.t_avg_plant) }; });
  ck('K1', 'the page opens on the whole board: six sections, no alarm, and the average temperature of the plant under it', r.on && r.sec === 6 && (r.t.match(/No alarm/g) || []).length === 6 && r.t.indexOf(r.v + ' °F') > 0, r);
  await p.evaluate(function () { document.querySelector('#far section[data-far="3"] button[data-v=desk]').click(); }); r = [await panel(p), await p.evaluate(function () { return document.querySelector('[data-view=desk]').getAttribute('aria-pressed') + document.getElementById('far').hidden + (document.getElementById('keys').textContent.length > 40); })];
  await p.evaluate(function () { document.activeElement.blur(); }); await p.keyboard.press('ArrowRight'); r.push(await panel(p)); await p.keyboard.press('Escape'); r.push(await panel(p));
  ck('K2', 'a click on a section walks up to it, the arrow key goes to the next, Escape goes back; the key readings stand in the bar', r.join() === '3,truetruetrue,4,all', r);

  /* both feed valves shut and a scram: the boilers go low */
  await p.evaluate(function () { var L = RD.nss.live; ['port', 'stbd'].forEach(function (k) { L.send('st-freg-' + k, 'feed_valve', { target: k, demand: 0 }); }); L.step(60); L.send('scram', 'scram', { target: '', down: true }); L.step(200); }); await p.waitForTimeout(1300);
  r = await p.evaluate(function () { var S = RD.nss.page.S, g = [].map.call(document.querySelectorAll('#world .care'), function (e) { return e.closest('.it')._it.id; }), n = RD.nss.live.alarms(), c = document.querySelector('.care rect:last-child'); return { n: n, g: g, sw: RD.nss.live.explain(47).join(), low: !!S.care.blr_level_stbd, pz: !!S.care.pzr_level, look: c && getComputedStyle(c).strokeDasharray + getComputedStyle(c).stroke, word: (document.querySelector('#far .cy') || {}).textContent }; });
  ck('K3', 'a gauge behind an alarm that stands glows cyan and dashed, also from afar and in its line below; the others do not. An alarm switch leads to the gauge on the same pipe', r.n.indexOf(46) >= 0 && r.sw === 'blr_press_stbd' && r.low && !r.pz && r.g.indexOf('g-boiler-stbd') >= 0 && r.g.indexOf('g-pzr') < 0 && /px.*90, 240, 255|px.*5af0ff/.test(r.look) && /BOILER/i.test(r.word), r);
  r = await p.evaluate(function () { var b = document.querySelector('#far .al [data-n="46"]'); if (b) b.click(); return !!b; }); await p.waitForTimeout(500); q = await p.evaluate(function () { return [document.getElementById('far').hidden, document.getElementById('tip').textContent, (document.activeElement._it || {}).id]; });
  ck('K4', 'a click on the alarm goes to its gauge and says which alarm sent you', r && q[0] && q[2] === 'g-boiler-stbd' && /Look here: LOW LEVEL STBD BOILER/.test(q[1]), [r, q]);

  await p.keyboard.press('p'); await p.waitForTimeout(400); r = [await p.evaluate(function () { return document.querySelectorAll('#pins .pin').length; })]; await p.click('#strip [data-p="6"]'); await p.waitForTimeout(300);
  r.push(await p.evaluate(function () { return [].map.call(document.querySelectorAll('#pins .pin'), function (e) { return e.dataset.pin; }).join() + document.getElementById('pins').offsetHeight; }));
  r.push(await p.evaluate(async function () { var a = document.querySelector('#pins .it'), h; if (!a) return false; h = a.innerHTML; RD.nss.live.step(300); await new Promise(function (f) { setTimeout(f, 1300); }); return h !== a.innerHTML; })); await p.click('[data-help="0"]'); await p.waitForTimeout(200);
  r.push(await p.evaluate(function () { return document.getElementById('pins').offsetHeight + document.getElementById('keys').offsetHeight + [].filter.call(document.querySelectorAll('.care'), function (e) { return getComputedStyle(e).display !== 'none'; }).length; })); await p.click('[data-help="1"]'); await p.evaluate(function () { var u = document.querySelector('[data-unpin]'); if (u) u.click(); }); r.push(await p.evaluate(function () { return document.getElementById('pins').hidden; }));
  ck('K5', 'P pins the gauge in hand: it stays in view on another panel and moves with the plant; the switch puts glow, readings and pins away; a click takes it off', r[0] === 1 && /^g-boiler-stbd1\d\d$/.test(r[1]) && r[2] && r[3] === 0 && r[4], r);

  /* ---- the second window ---- */
  async function second(what) { await p.click('#twin summary'); var w = await Promise.all([x.waitForEvent('page'), p.click('[data-win2=' + what + ']')]); await w[0].waitForLoadState(); return w[0]; }
  await p.evaluate(function () { RD.nss.live.reset(); }); var c = await second('console'), linked = await wait(c, function () { return RD.nss.page.S.clock > 28800 && !!RD.nss.twin.plant.cut && RD.nss.page.S.g.t_avg_plant > 500; });
  r = [await c.evaluate(function () { return [!!RD.nss.live, Math.round(RD.nss.page.S.g.t_avg_plant * 10), document.getElementById('notice').textContent]; }), await p.evaluate(function () { return Math.round(RD.nss.live.r.gauges.t_avg_plant * 10); })];
  ck('K6', 'a second window has no ship of its own and shows the first one', linked && !r[0][0] && Math.abs(r[0][1] - r[1]) < 5 && /Second window/.test(r[0][2]), r);
  await c.click('#scram'); q = await wait(p, function () { return !!RD.nss.live.s.prot.scram; }); r = await wait(c, function () { return RD.nss.page.S.win[68] === 'new'; }); await c.click('[data-do=ack]'); var a = await wait(p, function () { return RD.nss.page.S.win[68] === 'ack'; });
  ck('K7', 'Scram pressed there scrams the ship here, the alarm shows there, and Acknowledge there acknowledges here', q && r && a, [q, r, a]);
  await c.click('#strip [data-p="cab"]'); r = await c.evaluate(function () { var b = [].filter.call(document.querySelectorAll('[data-job]'), function (b) { return RD.nss.twin.plant.jobs(b.dataset.job).length; })[0]; if (!b) return 0; b.click(); document.querySelector('#sheet .pickd').click(); return 1; }); q = r && await wait(c, function () { return /on his way/.test(document.getElementById('sheet').textContent); });
  ck('K8', 'the Outside Man can be sent from there, and the answer comes there', r && q && await p.evaluate(function () { return !!RD.nss.live.d.man && !/on his way/.test(document.getElementById('sheet').textContent); }), [r, q]);
  /* a rod handle held in the second window; a press elsewhere in the first does not let go of it; closing the window does */
  await p.evaluate(function () { RD.nss.live.reset(); }); await c.click('#strip [data-p="3"]'); await c.click('[data-view=desk]'); await c.waitForTimeout(300); q = await spot(c, 'rod-ctl-2'); await c.mouse.move(q[0] - 12, q[1] - 4); await c.mouse.down(); r = [await wait(p, function () { return RD.nss.page.S.sw['rod-ctl-2'] !== 1; })];
  await p.evaluate(function () { dispatchEvent(new PointerEvent('pointerup')); dispatchEvent(new Event('blur')); }); r.push(await p.evaluate(function () { return RD.nss.page.S.sw['rod-ctl-2'] !== 1; })); await c.close(); r.push(await wait(p, function () { return RD.nss.page.S.sw['rod-ctl-2'] === 1; }));
  ck('K9', 'a rod handle held there is held; a hand let go here does not release it; when that window closes it springs back', r.join() === 'true,true,true', r);
  c = await second('reactor'); q = await wait(c, function () { return document.querySelectorAll('#rxpane .nss-rx').length > 0; }); await wait(c, function (h) { return (document.querySelector('#rxpane tr[data-g=A] td') || {}).textContent === h; }, await p.evaluate(function () { return RD.nss.live.cut().rods.A1.height_in.toFixed(1); })); r = await c.evaluate(function () { return [document.getElementById('top').offsetHeight, document.getElementById('rxpane').offsetWidth === innerWidth, (document.querySelector('#rxpane tr[data-g=A] td') || {}).textContent]; }); r.push(await p.evaluate(function () { return RD.nss.live.cut().rods.A1.height_in.toFixed(1); }));
  ck('K10', 'the cutaway has a window to itself, with the rods where they are', q && r[0] === 0 && r[1] && r[2] === r[3], r);
  /* the first window loaded again: found again. Closed: the second says so and takes no order */
  await p.reload(); await p.waitForFunction(function () { return /Simulated plant/.test(document.getElementById('notice').textContent); }, null, { timeout: 60000 }); await p.evaluate(function () { RD.nss.live.step(100); }); r = [await wait(c, function () { return !document.body.classList.contains('lost') && RD.nss.page.S.clock > 28900; })]; await p.close(); r.push(await c.waitForFunction(function () { return document.body.classList.contains('lost') && /first window is closed/.test(document.getElementById('notice').textContent); }, null, { timeout: 7000 }).then(function () { return true; }, function () { return false; }));
  ck('K11', 'the first window loaded again is found again; closed, the second says that the ship is gone', r[0] && r[1], r);
  } catch (e) { ck('K0', 'the test ran to its end', false, e.message.split('\n')[0]); }
  await x.close(); return { out: out, errs: errs };
}
var FAULTS = [
  ['opens on panel 3', PAGE, "panel = 'all', view", 'panel = 3, view', 'K1'], ['Escape stays', PAGE, "if (!open && panel !== 'all') { back(); return; }", '', 'K2'], ['no key readings', PAGE, "$('keys').innerHTML = NSS.far.keys(S);", '', 'K2'],
  ['no gauge glows', LINK, '(plant.alarms() || []).forEach', '[].forEach', 'K3'], ['every gauge glows', PAGE, 'return S.care && S.care[g.id]; }', 'return true; }', 'K3'], ['switch and gauge not tied', PLANT, 'root(G[g]) === root(c)', 'G[g] === c', 'K3'],
  ['alarm goes nowhere', FAR, 'return NSS.page.trace(+a.dataset.n);', 'return;', 'K4'], ['alarm goes to its window', PAGE, "find(it ? it.id : 'win-' + n)", "find('win-' + n)", 'K4'],
  ['P does nothing', PAGE, 'pins.push(it.id); }', '}', 'K5'], ['a pinned gauge stands still', PAGE, "if (o.own === 'pin') return true;", '', 'K5'], ['helps stay on', CSS, '.bare #keys, ', '', 'K5'],
  ['second window starts its own ship', LIVE, 'if (NSS.twin && NSS.twin.on) return;', '', 'K6'], ['state not sent', PAGE, 'heads(); twin.send(); }', 'heads(); }', 'K6'],
  ['orders not carried out', TWIN, "page.run(p.who, m.ask, m.args || []);", '', 'K7'], ['answer in the wrong window', PAGE, "if (who !== 'here') return twin.tell(who, m);", '', 'K8'],
  ['any hand lets go of all', PAGE, ' && held[k] === by; }', '; }', 'K9'], ['a closed window keeps hold', TWIN, 'page.drop(p.who);', '', 'K9'],
  ['cutaway not alone', TWIN, 'NSS.reactorPane.alone(true)', 'NSS.reactorPane.open(true)', 'K10'], ['first window loaded again is not found', TWIN, '|| e.source.opener !== window', '|| m.beat === 1 && !peers.length', 'K11'], ['a lost ship is not said', TWIN, 'if (Date.now() - got > SILENT) gone(true);', '', 'K11']
];
(async function () {
  var b; try { b = await pw.chromium.launch(); } catch (e) { b = await pw.chromium.launch({ channel: 'chrome' }); }
  var t0 = Date.now(), r = await look(b), bad = 0, blind = 0, hit = {};
  r.out.push(['K12', 'no error on any page', !r.errs.length, r.errs]); r.out.forEach(function (c) { if (!c[2]) bad++; console.log((c[2] ? 'ok    ' : 'FAIL  ') + c[0] + '  ' + c[1] + (c[2] ? '' : '   ' + JSON.stringify(c[3]))); });
  if (process.argv.indexOf('--no-faults') < 0) {
    var todo = FAULTS.slice(), lane = async function () { var f; while ((f = todo.shift())) { var q, red; try { q = await look(b, f); red = q.out.filter(function (c) { return !c[2]; }).map(function (c) { return c[0]; }); } catch (e) { red = ['stopped: ' + e.message.split('\n')[0]]; } var ok = red.indexOf(f[4]) >= 0; if (ok) hit[f[4]] = 1; else blind++; console.log((ok ? 'caught ' : 'MISSED ') + f[0] + '   ' + red.join(' ')); } };
    await Promise.all(Array.apply(null, Array(LANES)).map(lane)); r.out.forEach(function (c) { if (!hit[c[0]] && c[0] !== 'K12') { blind++; console.log('IDLE   no fault turns ' + c[0] + ' red'); } });
  }
  await b.close(); console.log('\nrun_nss_console_walk: ' + FAULTS.length + ' faults, ' + blind + ' blind  (' + Math.round((Date.now() - t0) / 1000) + ' s)\n' + r.out.length + ' checks, ' + (bad + blind) + ' failed'); process.exit(bad || blind ? 1 : 0);
})();
