/*
 * verify_quickwins_ui.js — the desktop UI quick wins (OWNER 2026-10-10: "make the UI more intuitive
 * and easier for people to understand and use"). One section per item, each in the real page.
 *
 *   QW1  Quiet board: with no alarm up the alarm panel folds to a one-line strip and the chart takes the
 *        row's width; the first alarm expands it at once. The board never moves or rescales across a
 *        quiet -> alarm -> quiet cycle (0.0 px at three viewports, layman S-1 2026-10-15). Layout only.
 *   QW2  (REMOVED 2026-11-03, #825) Hover help at the cursor blocked vital instruments; the bottom
 *        Scanner is the help channel. Pinned absent: no popup after a rest on a described item.
 *   QW3  The chart window fits the data: a fresh run opens on 1 min and widens with the time since
 *        the player's last command (never past the speed rule's rung); a clicked rung is authoritative.
 *   QW4  PAUSED veil: a plainly stopped clock (Escape out of the Quick tour, the player's pause) puts a
 *        big PAUSED over the board whose Resume button plays; none under a dialog, the tour, or a
 *        walkthrough hold; clicks pass through everywhere else.
 *   QW5  Board temperature units read `�F` (degree sign), as the chart and manual do. (The on/off selector
 *        vocabulary half of QW5 is NOT done -- see the commit message.)
 *   QW6  The number boxes' step arrows keep their look but get a 24 screen-px hit zone.
 *   QW7  The opener's Show me button acknowledges the press at once ("Doing it..."), step still runs.
 *
 * SHOTDIR=<dir> saves a screenshot per section.
 * Run: node test/verify_quickwins_ui.js
 */
'use strict';
var path = require('path');
var fs = require('fs');
var ROOT = path.join(__dirname, '..');
var BASE = 'file:///' + path.join(ROOT, 'ui', 'shell.html').split('\\').join('/') + '?engine=pwr2&init=hot_full_power&dev=1';
var SHOTDIR = process.env.SHOTDIR || null;

var pass = 0, fail = 0;
function ck(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + name + (detail != null ? '\x1b[2m   (' + detail + ')\x1b[0m' : ''));
}

(async function () {
  var playwright = require('playwright');
  var browser = await playwright.chromium.launch({ headless: true });

  async function session(vp, qs) {
    var ctx = await browser.newContext({ viewport: vp });
    var page = await ctx.newPage();
    page.on('pageerror', function (e) { console.log('pageerror: ' + e.message); });
    await page.goto(BASE + (qs || ''));
    await page.waitForSelector('#mainMenuBtn', { state: 'attached' });
    if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');
    await page.waitForTimeout(1200);
    return { ctx: ctx, page: page };
  }
  function shot(page, name) {
    return SHOTDIR ? page.screenshot({ path: path.join(SHOTDIR, name + '.png') }) : null;
  }
  function board(page) {
    return page.evaluate(function () {
      var st = document.querySelector('.pwr-board-stage');
      var m = getComputedStyle(st).transform;
      var br = document.querySelector('.bottom-row').getBoundingClientRect();
      var ap = document.querySelector('.app.pwr-synoptic');
      return { scale: m && m !== 'none' ? parseFloat(m.match(/matrix\(([^,]+)/)[1]) : null,
               rowH: Math.round(br.height),
               tiles: document.querySelectorAll('#alarmStack .alarm-tile').length,
               lanes: document.querySelectorAll('#chartFloats .lane-chrome').length };
    });
  }

  // ---- QW1 ---------------------------------------------------------------------------------
  /* THE BOARD NEVER MOVES (cycle layman pass S-1, 2026-10-15). The fold used to shrink the row and rescale the
   * board -- MEASURED 27 px at 1600x1000, up to 45 px vertical / 87 px horizontal at 1366x768 and 1920x1080 -- so
   * a click aimed a second earlier landed on a card header. Now the row keeps its height in both states and the
   * fold hands its room to the chart. A real quiet -> alarm -> quiet cycle at each viewport (PZR LEVEL stuck at
   * 80 %, over the 75 % High alarm, then cleared): the class must flip both ways (or the check is hollow), and
   * the plant area, the board stage and a board control must sit on the same pixels, 0.0 px, in all three. */
  function geom(page) {
    return page.evaluate(function () {
      function bb(el) { var r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }
      var st = document.querySelector('.pwr-board-stage'), m = getComputedStyle(st).transform;
      var ap = document.querySelector('.app.pwr-synoptic');
      return { plant: bb(document.querySelector('.plant-area')),
               stage: bb(st), item: bb(document.querySelector('.pwr-board-stage [data-item]')),
               scale: m && m !== 'none' ? parseFloat(m.match(/matrix\(([^,]+)/)[1]) : null,
               rowH: Math.round(document.querySelector('.bottom-row').getBoundingClientRect().height),
               chartW: Math.round(document.querySelector('.bottom-row > .strip-chart').getBoundingClientRect().width),
               title: document.getElementById('alarmTitle').textContent, panelW: Math.round(document.querySelector('.alarm-panel').getBoundingClientRect().width),
               tiles: document.querySelectorAll('#alarmStack .alarm-tile').length,
               lanes: document.querySelectorAll('#chartFloats .lane-chrome').length,
               panelH: document.querySelector('.alarm-panel').getBoundingClientRect().height };
    });
  }
  function drift(a, b) {
    var d = 0;
    ['plant', 'stage', 'item'].forEach(function (k) { for (var i = 0; i < 4; i++) d = Math.max(d, Math.abs(a[k][i] - b[k][i])); });
    return d;
  }
  var VPS = [{ width: 1366, height: 768 }, { width: 1600, height: 1000 }, { width: 1920, height: 1080 }];
  for (var vi = 0; vi < VPS.length; vi++) {
    var vp = VPS[vi], tag = vp.width + 'x' + vp.height;
    var s = await session(vp);
    if (await s.page.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await s.page.click('#playBtn');   // the sim opens RUNNING; only press Play if it is not
    var g0 = await geom(s.page);
    await s.page.evaluate(function () { RD.__dev.cmd({ action: 'set_instrument_failure', instrument_id: 'pzr_level', mode: 'stuck', value: 80 }); });
    await s.page.waitForFunction(function () { return document.querySelectorAll('#alarmStack .alarm-tile').length > 0; }, null, { timeout: 20000 }).catch(function () {});
    await s.page.waitForTimeout(600);
    var g1 = await geom(s.page);
    if (vi === 0) await shot(s.page, 'qw1_alarm');
    await s.page.evaluate(function () { RD.__dev.cmd({ action: 'clear_instrument_failure', instrument_id: 'pzr_level' }); });
    await s.page.waitForFunction(function () { return document.querySelectorAll('#alarmStack .alarm-tile').length === 0; }, null, { timeout: 30000 }).catch(function () {});
    await s.page.waitForTimeout(600);
    var g2 = await geom(s.page);
    if (vi === 0) await shot(s.page, 'qw1_quiet');
    ck('QW1 ' + tag + ' the alarm panel stands one column wide with no alarm up, and keeps it (owner, 2026-12-11)',
       g0.panelW === 242 && g1.panelW === 242 && g2.panelW === 242 && g1.tiles > 0 && g2.tiles === 0 && g0.title === 'Alarms (0)' && g1.title === 'Alarms (' + g1.tiles + ')',
       [g0.panelW, g1.panelW, g2.panelW, g0.title, g1.title].join());
    var dmax = Math.max(drift(g0, g1), drift(g1, g2), drift(g0, g2));
    ck('QW1 ' + tag + ' the plant area, board stage and a board control do not move or rescale across the cycle (0.0 px)',
       dmax === 0 && g0.scale === g1.scale && g1.scale === g2.scale, 'max drift ' + dmax.toFixed(1) + ' px, scale ' + g0.scale + '/' + g1.scale + '/' + g2.scale);
    ck('QW1 ' + tag + ' the chart keeps its width and its three lanes across the cycle', g2.chartW === g1.chartW && g2.lanes >= 3, g1.chartW + ' -> ' + g2.chartW + ' px, lanes ' + g2.lanes);
    await s.ctx.close();
  }

  // ---- QW1c: THE ALARM PANEL IS AS WIDE AS ITS COLUMNS (#939, owner 2026-12-10: "have it grow width wise depending on
  // how many columns it needs ... All we really need is the time it alarmed and the name right?"). The first N alarms of
  // the real registry are forced active at the layer's getAlarms; every third one acknowledged.
  async function alarmRig(vp, qs) {
    var r = await session(vp, qs);
    await r.page.evaluate(function () {
      var svc = RD.__dev.service(), L = svc.layer, o = L.getAlarms, hc = svc.handleCommand;
      window.__n = 0; window.__acks = [];
      L.getAlarms = function () { return o.call(this).map(function (a, i) {
        a.state = i < window.__n ? (i % 3 === 2 ? 'active_acknowledged' : 'active_unacknowledged') : 'clear'; return a; }); };
      svc.handleCommand = function (c) { if (c && c.action === 'acknowledge_alarm') window.__acks.push(c.alarm_id); return hc.apply(this, arguments); };
      window.__all = L.getAlarms().length;
    });
    r.set = async function (n, ms) { await r.page.evaluate(function (n) { window.__n = n; }, n); await r.page.waitForTimeout(ms || 900); };
    r.get = function () {
      return r.page.evaluate(function () {
        function bb(el) { var b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }
        var row = document.querySelector('.bottom-row'), st = document.getElementById('alarmStack');
        var side = [row, document.querySelector('.alarm-panel'), st].concat([].slice.call(st.querySelectorAll('.alarm-col, .alarm-tile')))
          .filter(function (e) { return e.scrollWidth > e.clientWidth + 1; }).length;
        var sev = { crit: 0, warn: 1, caut: 2 }, last = 0, ordered = true, hidden = [];
        [].forEach.call(st.querySelectorAll('.alarm-tile'), function (t) {
          var k = ['crit', 'warn', 'caut'].filter(function (c) { return t.classList.contains(c); })[0], v = k ? sev[k] : 3;
          if (v < last) ordered = false; last = v;
          var c = t.parentNode;   // reach it the way a wheel can: only a column that scrolls may be scrolled
          if (/auto|scroll/.test(getComputedStyle(c).overflowY)) c.scrollTop += t.getBoundingClientRect().top - c.getBoundingClientRect().top - 20;
          var b = t.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          if (!hit || !t.contains(hit)) hidden.push(t.getAttribute('data-ack'));
        });
        return { plant: bb(document.querySelector('.plant-area')), stage: bb(document.querySelector('.pwr-board-stage')),
                 item: bb(document.querySelector('.pwr-board-stage [data-item]')), rowW: row.clientWidth,
                 panelW: Math.round(document.querySelector('.alarm-panel').getBoundingClientRect().width),
                 chartW: Math.round(document.querySelector('.strip-chart').getBoundingClientRect().width),
                 cols: st.querySelectorAll('.alarm-col').length, tiles: st.querySelectorAll('.alarm-tile').length,
                 all: window.__all, side: side, ordered: ordered, hidden: hidden };
      });
    };
    return r;
  }
  function wd(g) { return g.cols + ' col / ' + g.panelW + ' px / chart ' + g.chartW; }
  var AV = [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }];
  for (var ai = 0; ai < AV.length; ai++) {
    var at = AV[ai].width + 'x' + AV[ai].height, ar = await alarmRig(AV[ai]);
    await ar.set(1); var q1 = await ar.get();
    await ar.set(14); var q14 = await ar.get();
    await shot(ar.page, 'qw1c_14_' + at);
    await ar.set(99); var qA = await ar.get();
    ck('QW1c ' + at + ' one alarm: one narrow column; 14: more columns, a wider panel and a narrower chart',
       q1.cols === 1 && q1.panelW < q1.rowW * 0.35 && q14.tiles === 14 && q14.cols > 1 && q14.panelW > q1.panelW + 200 && q14.chartW < q1.chartW - 200, wd(q1) + ' -> ' + wd(q14));
    ck('QW1c ' + at + ' every alarm the plant has: the chart keeps 39 % of the row, nothing overflows sideways, worst first, every tile reachable',
       qA.tiles === qA.all && qA.tiles > 40 && qA.chartW >= qA.rowW * 0.39 - 8 && q14.side + qA.side === 0 && qA.ordered && qA.hidden.length === 0,
       qA.tiles + '/' + qA.all + ', ' + wd(qA) + ' of ' + qA.rowW + ', sideways ' + (q14.side + qA.side) + ', ordered ' + qA.ordered + ', unreachable ' + qA.hidden.length);
    ck('QW1c ' + at + ' the board does not move as the panel grows (0.0 px)', drift(q1, q14) === 0 && drift(q1, qA) === 0, Math.max(drift(q1, q14), drift(q1, qA)).toFixed(1) + ' px');
    if (ai === 1) {
      // Chatter across a column's edge for 5 s: the width must not follow it down.
      var narrow = 0;
      for (var ci = 0; ci < 5; ci++) { await ar.set(1, 500); if ((await ar.get()).panelW !== qA.panelW) narrow++; await ar.set(14, 500); }
      await ar.set(1, 1000); var qs = await ar.get();
      await ar.set(1, 9000); var qd = await ar.get();
      ck('QW1c ' + at + ' alarms chattering at a column edge do not flap the width, and it shrinks back after they clear (8 s)',
         narrow === 0 && qs.panelW === qA.panelW && qd.panelW === q1.panelW && qd.chartW === q1.chartW && drift(q1, qd) === 0, 'narrowed ' + narrow + '/5 in chatter; ' + qs.panelW + ' -> ' + qd.panelW + ' px');
      await ar.set(6);
      var tl = await ar.page.evaluate(function () {
        var ts = [].slice.call(document.querySelectorAll('#alarmStack .alarm-tile'));
        var u = ts.filter(function (t) { return t.classList.contains('unack'); })[0], k = ts.filter(function (t) { return !t.classList.contains('unack'); })[0];
        function look(t) { if (!t) return ''; var c = getComputedStyle(t); return c.borderTopColor + '|' + c.color + '|' + getComputedStyle(t.querySelector('.label')).fontWeight; }
        function bar(t) { return getComputedStyle(t.querySelector('.bar')).backgroundColor; }
        var by = {}; ts.forEach(function (t) { by[t.className.replace(/alarm-tile|unack|\s/g, '')] = bar(t); });
        return { bad: ts.filter(function (t) { return !/^\d\d:\d\d:\d\d\S/.test(t.textContent) || /unacknowledged|caution|warning|critical �|ACK/.test(t.textContent); }).map(function (t) { return t.textContent; }),
                 hints: ts.filter(function (t) { return !/(critical|warning|caution|status).* alarm \(/.test(t.getAttribute('data-scanner-hint')); }).length,
                 same: !u || !k || look(u) === look(k), bars: Object.keys(by).map(function (b) { return by[b]; }), id: (u || k).getAttribute('data-ack'), n: ts.length };
      });
      ck('QW1c a tile is the time and the name only; priority and family are in its Scanner text; unacknowledged looks different; the bar colour tells severities apart',
         tl.n === 6 && tl.bad.length === 0 && tl.hints === 0 && !tl.same && tl.bars.length > 1 && tl.bars.filter(function (b, i) { return tl.bars.indexOf(b) !== i; }).length === 0, JSON.stringify(tl));
      await ar.page.click('#alarmStack .alarm-tile[data-ack="' + tl.id + '"]');
      var acks = await ar.page.evaluate(function () { return window.__acks; });
      ck('QW1c clicking a tile acknowledges that alarm', acks.length === 1 && acks[0] === tl.id && await ar.page.evaluate(function (id) { return RD.__dev.service().layer.getAlarms().some(function (a) { return a.id === id; }); }, tl.id), JSON.stringify(acks));
    }
    await ar.ctx.close();
  }
  /* THE NEW BOARD'S ROW stands beside the control cards: 653 px at 1366x768. Two columns (478 px) would leave the chart 167 px there, so one column is right (looked at 2026-12-27: five alarms whole, the rest by the wheel, the worst on
   * top, the count in the title), and the chart keeps its width. A second column comes where the chart keeps its 39 %. INJECTION: ALARM_SHARE 0.8 in app.js -> red at 1366x768; ALARM_COLS_MAX 1 -> red at 1863x998; the column's
   * overflow-y hidden in shell.css -> unreachable, red at both. */
  for (var bw of [[1366, 768], [1863, 998]]) {
    var bn = await alarmRig({ width: bw[0], height: bw[1] }, '&board=new'), bt = bw.join('x') + ', new board'; await bn.set(1); var n1 = await bn.get(); await bn.set(14);
    var top14 = await bn.page.evaluate(function () { var s = document.getElementById('alarmStack').getBoundingClientRect(), T = [].slice.call(document.querySelectorAll('#alarmStack .alarm-tile'));
      return { whole: T.filter(function (t) { var r = t.getBoundingClientRect(); return r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5; }).length, cut: T.filter(function (t) { return [t].concat([].slice.call(t.querySelectorAll('*'))).some(function (e) { return e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'; }); }).length, px: Math.min.apply(null, T.map(function (t) { return parseFloat(getComputedStyle(t.querySelector('.label')).fontSize); })), title: document.getElementById('alarmTitle').textContent }; });
    var n14 = await bn.get(), two = n14.rowW - 8 - 478 >= n14.rowW * 0.39; await shot(bn.page, 'qw1c_new_' + bw[0]); await bn.ctx.close();
    ck('QW1c ' + bt + ': 14 alarms take a second column only where the chart keeps 39 % of the row; at least five stand whole, none is cut off, worst first, all within reach, the count in the title', n14.tiles === 14 && two === (bw[0] !== 1366) && n14.cols === (two ? 2 : 1) && n14.chartW >= n14.rowW * 0.39 - 8 &&
       (two || n14.chartW === n1.chartW) && top14.whole >= 5 && !top14.cut && top14.px >= 11 && n14.ordered && !n14.hidden.length && !n14.side && top14.title === 'Alarms (14)', wd(n1) + ' -> ' + wd(n14) + ' of ' + n14.rowW + ', ' + JSON.stringify(top14) + ', unreachable ' + n14.hidden.length);
    ck('QW1c ' + bt + ': the board does not move for them (0.0 px)', drift(n1, n14) === 0, drift(n1, n14).toFixed(1) + ' px');
  }
  var ph = await alarmRig({ width: 390, height: 844 });
  /* Free play held upright is the phone layout (ui/phone_view.js): the same 14 alarms in its Alarms panel. */
  await ph.set(14);
  await ph.page.evaluate(function () { [].filter.call(document.querySelectorAll('.pv-bar .pv-key'), function (k) { return /^Alarms/.test(k.textContent); })[0].click(); });
  await ph.page.waitForTimeout(500);
  var pa = await ph.page.evaluate(function () {
    var ts = [].slice.call(document.querySelectorAll('#alarmStack .alarm-tile')), wide = 0;
    var hid = ts.filter(function (t) {
      t.scrollIntoView({ block: 'nearest' }); var b = t.getBoundingClientRect(), h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (b.left < -0.5 || b.right > innerWidth + 0.5) wide++; return !h || !t.contains(h);
    }).map(function (t) { return t.getAttribute('data-ack'); });
    return { on: RD.PhoneView.active(), tiles: ts.length, wide: wide, hidden: hid };
  });
  ck('QW1c phone board 390x844: 14 alarms in the Alarms panel, each inside the screen and reachable', pa.on && pa.tiles === 14 && pa.wide === 0 && pa.hidden.length === 0, JSON.stringify(pa));
  await ph.ctx.close();
  /* ... and with ?board=new, behind that board's Alarms key */
  ph = await alarmRig({ width: 390, height: 844 }, '&board=new'); await ph.set(14);
  await ph.page.evaluate(function () { document.querySelector('.bp-alarms').click(); });
  await ph.page.waitForTimeout(500);
  pa = await ph.page.evaluate(function () {
    var ts = [].slice.call(document.querySelectorAll('#alarmStack .alarm-tile')), wide = 0;
    var hid = ts.filter(function (t) {
      t.scrollIntoView({ block: 'nearest' }); var b = t.getBoundingClientRect(), h = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (b.left < -0.5 || b.right > innerWidth + 0.5) wide++; return !h || !t.contains(h);
    }).map(function (t) { return t.getAttribute('data-ack'); });
    return { on: RD.BoardPhone.active(), tiles: ts.length, wide: wide, hidden: hid };
  });
  ck('QW1c phone of the new board 390x844: 14 alarms in the Alarms panel, each inside the screen and reachable', pa.on && pa.tiles === 14 && pa.wide === 0 && pa.hidden.length === 0, JSON.stringify(pa));
  await ph.ctx.close();
  /* THE DEFAULT BOARD, 2026-12-26: a walkthrough there keeps the older small layout, a page that scrolls, which the checks below are about; the new board's phone has no such page. */
  ph = await alarmRig({ width: 390, height: 844 }, '');
  await ph.page.evaluate(function () { RD.__dev.service().handleCommand({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); });
  await ph.page.waitForFunction(function () { return !RD.PhoneView.active(); }, null, { timeout: 15000 }); await ph.page.waitForTimeout(800);
  ck('the RESTORE lamp lit in one run does not light in the next, after a reset', await ph.page.evaluate(function () {
    var lit = function (t, on) { return RD.PwrBoardDriver.buttonActuated({ id: 'bdMfwRestore' }, { metadata: { sim_time: t }, control_state: { fwi_actuated: on } }); };
    return lit(61, true) && lit(80, false) && !lit(1, false) && !lit(61, false) && !lit(75, false);
  }));
  /* Re-formed 2026-12-18: the claim is that the alarm panel does not eat the phone chart's HEIGHT. "Three lanes" was its
   * proxy while three channels were pinned; with Reactivity a fourth default, a 112 px plot draws two lanes and two
   * numeric rows (laneSplit, the 36 px floor and the demote rule, owner 2026-08-10) at the same height. So assert the
   * height still holds three lanes at the floor, and that every pinned channel is on the chart as a lane or a row. */
  var phq = await ph.page.evaluate(function () { var c = document.getElementById('chartCanvas'); return { h: c ? c.clientHeight : 0, lanes: document.querySelectorAll('#chartFloats .lane-chrome').length, rows: document.querySelectorAll('#chartFloats .lane-num').length, pinned: RD.__dev.chart().series.length }; });
  ck('QW1c phone 390x844: the chart keeps room for three lanes above the alarms, and every pinned channel shows', phq.h >= 3 * 36 && phq.lanes >= 2 && phq.lanes + phq.rows === phq.pinned, JSON.stringify(phq));
  await ph.set(14); var qp = await ph.get();
  ck('QW1c phone 390x844: 14 alarms, nothing overflows sideways, every tile reachable', qp.tiles === 14 && qp.side === 0 && qp.hidden.length === 0, wd(qp) + ', sideways ' + qp.side + ', unreachable ' + qp.hidden.join(','));
  await ph.ctx.close();

  // ---- QW1b: THE SCANNER SITS UNDER THE DIAGRAM (owner, in-sim report 2026-11-05: "Move the scanner bar up to be
  // tween the diagram and the strip chart/alarms panel so it sits right under the diagram."). Geometry, not source:
  // its top is at or below the board area's bottom and its bottom at or above the bottom row's top; expanded, it
  // takes its height in flow (the board rescales, by design) and covers nothing in the chart / alarm row.
  for (var si = 0; si < 2; si++) {
    var svp = VPS[si === 0 ? 1 : 0], stag = svp.width + 'x' + svp.height;
    var sq = await session(svp);
    var sg = function () {
      return sq.page.evaluate(function () {
        function bb(el) { var r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }
        var sc = document.getElementById('scannerPanel').getBoundingClientRect();
        var main = document.querySelector('.main-area').getBoundingClientRect();
        var row = document.querySelector('.bottom-row').getBoundingClientRect();
        var st = document.querySelector('.pwr-board-stage');
        return { scTop: sc.top, scBottom: sc.bottom, boardBottom: main.bottom, rowTop: row.top,
                 plant: bb(document.querySelector('.plant-area')), stage: bb(st), item: bb(document.querySelector('.pwr-board-stage [data-item]')),
                 tiles: document.querySelectorAll('#alarmStack .alarm-tile').length, scale: getComputedStyle(st).transform, exp: document.getElementById('scannerPanel').classList.contains('expanded') };
      });
    };
    await sq.page.evaluate(function () { RD.__dev.cmd({ action: 'set_instrument_failure', instrument_id: 'pzr_level', mode: 'stuck', value: 80 }); });
    await sq.page.waitForFunction(function () { return document.querySelectorAll('#alarmStack .alarm-tile').length > 0; }, null, { timeout: 20000 }).catch(function () {});
    await sq.page.waitForTimeout(600);
    /* THE TOGGLE EXISTS ONLY FOR AN ENTRY WITH A FULL DESCRIPTION (#439), AND THE SCANNER KEEPS THE LAST THING POINTED AT.
     * On CI (rc10/rc11, 2026-12-13) closing the welcome dialog left the pointer over Help, which has none, so the toggle
     * was hidden and the click timed out; locally the pointer landed on nothing. Point at a board tile that has one. */
    await sq.page.hover('.pwr-board-stage [data-item="imro8rmka2y"]');   // the Load box
    await sq.page.waitForTimeout(300);
    var s0 = await sg();
    await shot(sq.page, 'qw1b_scanner_idle_' + stag);
    await sq.page.click('#scannerToggle');
    await sq.page.waitForTimeout(600);
    var s1 = await sg();
    await shot(sq.page, 'qw1b_scanner_expanded_' + stag);
    // Reachability, by what the browser would hit at each control's centre (critic round 1, 2026-11-06: a -114 px overlay
    // covered all of these, and the expanded state persists across sessions).
    var reach = await sq.page.evaluate(function () {
      function hit(sel) {
        var el = document.querySelector(sel); if (!el) return sel + ': missing';
        var r = el.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return t && (t === el || el.contains(t)) ? null : sel + ': covered by ' + (t ? (t.id || t.className || t.tagName) : 'nothing');
      }
      return [document.getElementById('simRewindBtn').offsetWidth ? '#simRewindBtn' : '#chartRewindBtn', '#chartOptsBtn', '[data-act=ack-all]', '#alarmStack .alarm-tile'].map(hit).filter(Boolean);
    });
    ck('QW1b ' + stag + ' the Scanner sits between the diagram and the bottom row (top >= board bottom, bottom <= row top)',
       s0.scTop >= s0.boardBottom - 0.5 && s0.scBottom <= s0.rowTop + 0.5 && s1.scTop >= s1.boardBottom - 0.5 && s1.scBottom <= s1.rowTop + 0.5,
       'idle: board bottom ' + s0.boardBottom.toFixed(1) + ', scanner ' + s0.scTop.toFixed(1) + '-' + s0.scBottom.toFixed(1) + ', row top ' + s0.rowTop.toFixed(1) +
       '; expanded: scanner ' + s1.scTop.toFixed(1) + '-' + s1.scBottom.toFixed(1) + ', row top ' + s1.rowTop.toFixed(1));
    ck('QW1b ' + stag + ' a really-clicked expanded Scanner covers nothing: Rewind, the chart settings, Ack All and the first alarm tile are reachable',
       s1.exp && s0.tiles > 0 && reach.length === 0, 'expanded ' + s1.exp + ', tiles ' + s0.tiles + ', ' + (reach.length ? reach.join('; ') : 'all reachable') + ', board scale ' + s0.scale + ' -> ' + s1.scale);
    await sq.ctx.close();
  }

  var p = await session({ width: 1366, height: 768 });
  await p.page.evaluate(function () { document.querySelector('.app.pwr-synoptic').style.setProperty('--bottomrow-h', '260px'); });
  await p.page.waitForTimeout(600);
  var pin = await geom(p.page);
  ck('QW1 a dragged (pinned) strip height is honoured', pin.rowH === 260, pin.rowH);
  await p.ctx.close();

  // ---- QW2 (REMOVED, owner 2026-11-03, #825: the at-cursor popup blocked vital instruments; the bottom
  // Scanner is the help channel). Now pinned ABSENT: resting on a described item draws no popup, the Scanner still fills.
  var h = await session({ width: 1366, height: 768 });
  await h.page.waitForTimeout(1500);
  var pt = await h.page.evaluate(function () {
    var e = document.querySelector('.pwr-board-stage [data-item]'), r = e.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  });
  await h.page.mouse.move(pt[0], pt[1]);
  await h.page.waitForTimeout(1200);
  var rest = await h.page.evaluate(function () {
    var t = document.getElementById('hoverTip');
    return { tip: !!t, any: !!document.querySelector('.hover-tip'), scanner: document.getElementById('scanner').textContent.length };
  });
  ck('QW2 no popup at the cursor after a 1.2 s rest on a described item; the Scanner still fills', !rest.tip && !rest.any && rest.scanner > 10, JSON.stringify(rest));
  await h.ctx.close();

  // ---- QW3 ---------------------------------------------------------------------------------
  function axisFirst(page) {
    return page.evaluate(function () {
      var sp = document.querySelector('#chartXAxis span'); var t = sp ? sp.textContent : '';
      var m = t.match(/(\d+):(\d+):(\d+)/), n = t.match(/(\d+)s/);
      return { text: t, sec: m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : n ? +n[1] : null,
               auto: document.getElementById('graphWindow').classList.contains('win-auto') };
    });
  }
  var w = await session({ width: 1366, height: 768 });
  var a0 = await axisFirst(w.page);
  ck('QW3 a fresh run opens on a 1 min window (was the 5 min rung)', a0.sec === 60 && a0.auto, JSON.stringify(a0));
  await shot(w.page, 'qw3_fresh');
  await w.page.click('#speed button[data-speed="60"]');
  await w.page.waitForTimeout(4000);
  var a60 = await axisFirst(w.page);
  ck('QW3 at 60x the window follows the data, not the 1 h rung (60 s <= window < 3600 s)', a60.sec >= 60 && a60.sec < 3600, JSON.stringify(a60));
  await shot(w.page, 'qw3_60x');
  var rung = await w.page.evaluate(function () { var b = document.querySelectorAll('#graphWindow [data-win]'); return +b[b.length - 1].getAttribute('data-win'); });
  await w.page.click('#chartOptsBtn'); await w.page.click('#chartOptsWin [data-win="' + rung + '"]'); await w.page.click('#chartOptsClose');   // the lengths are in the chart's settings (owner, 2026-12-27)
  await w.page.waitForTimeout(700);
  var aM = await axisFirst(w.page);
  ck('QW3 a clicked rung is authoritative (the widest rung shows exactly, auto off)', aM.sec === rung && !aM.auto, JSON.stringify(aM) + ' rung ' + rung);
  await w.ctx.close();

  // ---- QW4 ---------------------------------------------------------------------------------
  function veil(page) {
    return page.evaluate(function () {
      var v = document.getElementById('pausedVeil'), s = RD.__dev.service();
      return { on: !!(v && v.classList.contains('on')), running: !!s.running, t: s.simTime,
               playPaused: document.getElementById('playBtn').classList.contains('paused') };
    });
  }
  var v = await session({ width: 1366, height: 768 });
  var v0 = await veil(v.page);
  ck('QW4 a running plant has no veil', v0.running && !v0.on, JSON.stringify(v0));
  function litRungs(page) {
    return page.evaluate(function () {
      var s = RD.__dev.service();
      return { running: !!s.running, speed: s.timeAcceleration,
               lit: [].map.call(document.querySelectorAll('#speed [data-speed].on'), function (b) { return b.getAttribute('data-speed'); }).join(',') };
    });
  }
  var rBoot = await litRungs(v.page);
  ck('QW4 the 1x button is lit once the opening menu closes', rBoot.running && rBoot.speed === 1 && rBoot.lit === '1', JSON.stringify(rBoot));
  await v.page.click('[data-open-tour]');
  await v.page.waitForTimeout(500);
  var vt = await veil(v.page);
  ck('QW4 no veil under the tour itself', !vt.running && !vt.on, JSON.stringify(vt));
  await v.page.keyboard.press('Escape');
  await v.page.waitForTimeout(700);
  var ve = await veil(v.page);
  await v.page.waitForTimeout(600);
  var ve2 = await veil(v.page);
  ck('QW4 Escape out of the Quick tour: plant stays held AND the board says PAUSED', !ve.running && ve.on && ve2.t === ve.t, JSON.stringify({ on: ve.on, running: ve.running, dt: ve2.t - ve.t }));
  await shot(v.page, 'qw4_paused');
  var passes = await v.page.evaluate(function () {
    var e = document.elementFromPoint(60, 200);
    return e && !e.closest('#pausedVeil');
  });
  ck('QW4 the veil passes clicks through everywhere but its Resume button', passes === true);
  await v.page.click('#pausedVeilBtn');
  await v.page.waitForTimeout(500);
  var vr = await veil(v.page);
  ck('QW4 clicking the veil resumes (running, veil gone)', vr.running && !vr.on && !vr.playPaused, JSON.stringify(vr));
  await v.page.click('#playBtn');
  await v.page.waitForTimeout(300);
  var vp = await veil(v.page);
  ck('QW4 the player pausing with Play shows it too', !vp.running && vp.on, JSON.stringify(vp));
  /* THE 1x RUNG IS LIT WHENEVER THE PLANT RUNS AT 1x (OWNER, 2026-12-10: "Sometimes the 1x speed button is
   * not lit. It happens especially at the start"). A control used while held repainted the bar dark at
   * "1x"; the resume is 1x too, so nothing repainted it. Two routes: paused by hand, and under the Main Menu. */
  await v.page.keyboard.press('a');                 // Ack All: a command, so a held render
  await v.page.click('#speed [data-speed="1"]');    // ... and a rung picked while held (no new speed)
  await v.page.waitForTimeout(200);
  var rHeld = await litRungs(v.page);
  ck('QW4 no speed button is lit while the plant is held', !rHeld.running && rHeld.lit === '', JSON.stringify(rHeld));
  await v.page.click('#playBtn');
  await v.page.waitForTimeout(600);
  var rGo = await litRungs(v.page);
  ck('QW4 resuming at 1x lights the 1x button, after a command given while held', rGo.running && rGo.speed === 1 && rGo.lit === '1', JSON.stringify(rGo));
  await v.page.click('#settingsBtn');
  await v.page.waitForTimeout(500);
  var vm = await veil(v.page);
  ck('QW4 no veil under a dialog (Settings holds the clock itself)', !vm.running && !vm.on, JSON.stringify(vm));
  await v.ctx.close();

  // ---- QW5 ---------------------------------------------------------------------------------
  var d = await session({ width: 1366, height: 768 });
  var du = await d.page.evaluate(function () {
    var bare = [], deg = 0;
    [].forEach.call(document.querySelectorAll('.pwr-board-stage *'), function (e) {
      if (e.children.length) return;
      var t = e.textContent.trim();
      if (/^[FC](\/hr)?$/.test(t)) bare.push(t);
      if (/^\u00B0[FC](\/hr)?$/.test(t)) deg++;
    });
    return { bare: bare, deg: deg };
  });
  ck('QW5 every board temperature unit carries the degree sign (no bare F / C / F/hr)', du.bare.length === 0 && du.deg >= 8, JSON.stringify(du));
  await shot(d.page, 'qw5_units');
  await d.ctx.close();

  // ---- QW6 ---------------------------------------------------------------------------------
  for (var nb of [false, true]) { var nw6 = nb ? ', new board' : '';
  var z = await session({ width: 1366, height: 768 }, nb ? '&board=new' : '');
  /* every tab of the new board: its number boxes too. A reading next to an arrow takes nothing of its zone, another KEY does; a tab key has no tile and may not.
   * WIDTH counts whatever stands beside it (2026-12-26: the excuse for a neighbouring key hid the Boron arrows, 17 px beside STOP): the whole touch area is walked, left and right,
   * here and in a 1280x720 window. INJECTION: the two rules for the boron box and STOP out of board_cards.css -> red at both sizes, `imrpq29jo7t 17` and `15`.
   * INJECTION (2026-12-26): board_cards.css `.cc-tile:has(.bd-num-steps)` z-index out -> red; the 11 px over the tabs back to 4 -> red.
   * 2026-12-27, the controls in a column of their own: it has its own scale (.cc-panel's zoom), so 24 px is asked of that and the arrows are held to 14 of ITS units (12 in the lowest boxes). The boxes that are locked or hidden in AUTO
   * (steam dump, steam to air, charging) are put in MANUAL first, and each arrow is scrolled to, as a player does. INJECTION: `--bd-s: var(--zs, 1)` out of board_ctl.css -> width and Load's height red, 21.5; TRIP back to 132 in
   * board_col.js -> `imro8rmka2y 21.5`; `(!a.s || c.s === a.s)` out of clipZones -> red at 1280x720, the arrows under the key that scrolls. */
  var manual6 = async function (p) { for (var i6 of ['imrppquqg16', 'bdAdvMan', 'imrprbi6ui1']) await require('./card_tabs').press(p, i6); await p.waitForTimeout(400);
    await p.evaluate(function () { window.__see = async function (b) { var s = b.closest('.cc-slot'); if (!s || !b.getClientRects().length) return; var a = b.getBoundingClientRect(), q = s.getBoundingClientRect(), was = s.scrollTop; s.scrollTop += a.top + a.height / 2 - q.top - q.height / 2;
      if (s.scrollTop !== was) for (var i = 0; i < 3; i++) await new Promise(function (ok) { requestAnimationFrame(ok); }); }; }); };
  var zall = [], znar = [], zlow = []; for (var zvp of nb ? [1366, 1280] : [1366]) { if (zvp === 1280) { await z.ctx.close(); z = await session({ width: 1280, height: 720 }, '&board=new'); } if (nb) await manual6(z.page); else await z.page.evaluate(function () { window.__see = async function () {}; });
  if (nb) zlow.push(await z.page.evaluate(function () { var b = document.querySelector('.cc-pin [data-item="imro8rmka2y"] .bd-num-steps button:last-child'), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = function (v) { var e = document.elementFromPoint(x, v); return !!e && e.closest('button') === b; }, u = 0, d = 0; while (u < 40 && on(y - u - 0.5)) u += 0.5; while (d < 40 && on(y + d + 0.5)) d += 0.5; return u + d; }));
  for (var ztab of nb ? ['', 'reactor', 'coolant', 'steam', 'emergency'] : ['']) { if (ztab) { await z.page.click('.cc-tab[data-tab="' + ztab + '"]'); await z.page.waitForFunction(function (t) { return RD.BoardCards.state().open === t; }, ztab); await require('./card_tabs').settled(z.page); }
  zall.push(await z.page.evaluate(async function (nb) {
    var btns = [].slice.call(document.querySelectorAll('.pwr-board-stage .bd-num-steps button'));
    var bad = [], small = 0, shrunk = 0, stolen = 0, minZoneW = 1e9, minZoneH = 1e9, sc = nb ? parseFloat(document.querySelector('.pp-col .cc-panel').style.zoom) : parseFloat(getComputedStyle(document.querySelector('.pwr-board-stage')).transform.match(/matrix\(([^,]+)/)[1]);
    // A point another TILE's control is painted over is that control's (a neighbour wins where zones meet, and
    // two number boxes already overlap on the board); it counts as the arrow's only if it lands on nothing else.
    var curTile = null;
    function hit(x, y, b) {
      var e = document.elementFromPoint(x, y), t = e && e.closest('[data-item]');
      if (e && b && t && t !== curTile && (!nb || e.closest('button, .bd-num-frame'))) return b;   // the older board: as rc3 had it
      return e && e.closest('button');
    }
    for (var b of btns) { await __see(b); curTile = b.closest('[data-item]');
      var r = b.getBoundingClientRect(); if (r.width < 2 || getComputedStyle(b).visibility === 'hidden') continue;   // the charging box is hidden in AUTO: no zone to hit
      if (nb ? r.height < 11.5 * sc || r.height > 14.5 * sc : Math.abs(r.height - 14 * sc) > 1.5) shrunk++;                       // visuals unchanged; the column's lowest boxes are 26 high, 12 an arrow
      var up = b.parentNode.firstChild === b, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // 24 screen px zone: probe the far end of it, 11 px beyond the visual edge, and 11 px to the right
      /* in the panel an arrow is up to 19.4 x 13.5 px since it is 24 px wider at small windows (2026-12-30), so 24 px of zone end less than 11 px past it: the far end is taken from its other edge. In the lower boxes, 26 and 28 high, an arrow is 12 to 13 px and its zone 22 px high, as it was before */ var zh = r.height < 13.2 * sc ? 21.5 : 23.2, yFar = nb ? up ? Math.max(r.top - 10.5, r.bottom - zh) : Math.min(r.bottom + 10.5, r.top + zh) : up ? r.top - 10.5 : r.bottom + 10.5, sl6 = b.closest('.cc-slot'); if (sl6 && !up && b.closest('.pp-box') === sl6.lastElementChild) yFar = Math.min(yFar, sl6.getBoundingClientRect().bottom - 1.5);   // the last box of a page: to the page's end, below it nothing can be pressed (2026-12-27; 19 px at 1366x768)
      if (hit(cx, yFar, b) !== b) bad.push('v ' + (curTile && curTile.getAttribute('data-item')) + (up ? ' up' : ' down')); if (hit(nb ? Math.min(r.right + 5, r.left + 23.2) : r.right + 5, cy, b) !== b) bad.push('h ' + (curTile && curTile.getAttribute('data-item')) + (up ? ' up' : ' down'));
      if (hit(cx, cy, b) !== b) bad.push('c ' + (curTile && curTile.getAttribute('data-item')) + (up ? ' up' : ' down'));
    }
    // negative control: no other board button's centre may be swallowed by a zone
    [].forEach.call(document.querySelectorAll('.pwr-board-stage button' + (nb ? ', .pwr-board-stage .bd-num-frame input' : '')), function (b) {
      if (b.closest('.bd-num-steps')) return;
      var r = b.getBoundingClientRect(); if (r.width < 2) return;
      var h = hit(r.left + r.width / 2, r.top + r.height / 2, null);
      if (h && h !== b && h.closest('.bd-num-steps')) stolen++;
    });
    return { n: btns.length, seen: btns.filter(function (b) { return b.getBoundingClientRect().width >= 2; }).length, bad: bad.length, which: bad, scrolls: nb && innerWidth === 1366 ? +(document.querySelector('.pp-col .cc-slot').scrollHeight - document.querySelector('.pp-col .cc-slot').clientHeight > 1) : 0, shrunk: shrunk, stolen: stolen, sc: sc };
  }, nb));
  znar = znar.concat((await z.page.evaluate(async function () { var out = [];
    for (var b of document.querySelectorAll('.pwr-board-stage .bd-num-steps button')) { await __see(b); out.push(one(b)); } return out.filter(Boolean);
    function one(b) {
      var r = b.getBoundingClientRect(); if (r.width < 2 || getComputedStyle(b).visibility === 'hidden') return null;
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2, on = function (x) { var e = document.elementFromPoint(x, cy); return !!e && e.closest('button') === b; }, L = 0, R = 0;
      while (L < 60 && on(cx - L - 0.5)) L += 0.5; while (R < 60 && on(cx + R + 0.5)) R += 0.5;
      return L + R < 23.5 ? b.closest('[data-item]').getAttribute('data-item') + ' ' + (L + R) : null;
    }
  })).map(function (q) { return zvp + ' ' + q; })); } }
  /* A fresh page, each tab as it opens: until 2026-12-27 the touch areas were cut only when the window or a box changed, so in a tab opened later the arrows of DUMP SETPOINT took the foot of the keys over them. INJECTION: the cutZones() call out of board_col.js -> red */
  if (nb) { await z.ctx.close(); z = await session({ width: 1366, height: 768 }, '&board=new'); var zkeys = 0, zcov = []; await require('./card_tabs').press(z.page, 'imrppquqg16'); await z.page.waitForTimeout(400);   /* DUMP on MAN: its box takes a number. Charging stays: a box that comes or goes cuts them all anew */
    for (ztab of ['reactor', 'coolant', 'steam', 'emergency']) { await z.page.click('.cc-tab[data-tab="' + ztab + '"]'); await require('./card_tabs').settled(z.page);
    var zq = await z.page.evaluate(function () { var n = 0, out = []; [].forEach.call(document.querySelectorAll('.pp-col button, .pp-col .bd-num-frame input'), function (b) { var r = b.getBoundingClientRect(); if (b.closest('.bd-num-steps') || r.width < 2 || getComputedStyle(b).visibility === 'hidden') return; n++;
      var hit = [[0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].some(function (c) { var e = document.elementFromPoint(r.left + 1.5 + c[0] * (r.width - 3), r.top + 1.5 + c[1] * (r.height - 3)); return !!e && !!e.closest('.bd-num-steps'); }); if (hit) out.push((b.closest('[data-item]') || b).textContent.trim().slice(0, 12)); }); return { n: n, out: out }; });
    zkeys += zq.n; zcov = zcov.concat(zq.out.map(function (t) { return ztab + ' ' + t; })); }
    ck('QW6 no edge or corner of a key or a number lies under an arrow\'s touch area, in each tab as it opens, new board', zkeys > 80 && !zcov.length, zkeys + ' keys and boxes; ' + zcov.join(', ')); }
  if (nb) ck('QW6 the touch area of every step arrow is 24 px wide on the screen, beside another key too (1366x768, 1280x720)', !znar.length && zall.length === 10, znar.join(', ') || zall.length + ' tabs');
  if (nb) ck('QW6 the lower arrow of Load is 24 px high too, clear of the tabs under it (the margin back to 11 -> red, 20 and 18)', zlow.length === 2 && Math.min.apply(0, zlow) >= 23.5, zlow.join(' '));
  var zr = zall.slice(0, nb ? 5 : 1).reduce(function (a, q) { return { n: a.n, seen: a.seen + q.seen, bad: a.bad + q.bad, which: a.which.concat(q.which), scrolls: a.scrolls + q.scrolls, shrunk: a.shrunk + q.shrunk, stolen: a.stolen + q.stolen, sc: q.sc }; });
  ck('QW6 every step arrow has a >= 24 px hit zone (11 px past its edge and to the right hit it), centre intact' + nw6,
     zr.seen >= (nb ? 30 : 4) && zr.bad === 0 && zr.scrolls === 0 /* no page scrolls by an arrow's area; INJECTION: the :last-child rule out of board_ctl.css -> red */, JSON.stringify(zr));
  ck('QW6 the arrows themselves are drawn at their old size' + nw6, zr.shrunk === 0, JSON.stringify(zr));
  ck('QW6 no other board button lost its centre to a zone' + nw6, zr.stolen === 0, JSON.stringify(zr));
  await z.ctx.close(); }

  // ---- QW7: A GAME SAVED INSIDE ONE OF THE OLD LESSONS (gone in 1.12.1) opens as Free Play on its own plant, at 1x, without an error, and says so in one line.
  // Read off the toast that STANDS one second after the load: "State loaded" put into the same element in the same tick had passed a check that looked at every text ever added (0 of 89 drawn frames had the line)
  async function oldLesson(cut) {
    var o = await session({ width: 1366, height: 768 }, cut ? '&cut=1' : ''), er = []; o.page.on('pageerror', function (e) { er.push(e.message); });
    if (cut) { await o.page.route('**/ui/app.js*', async function (r) { var t = fs.readFileSync(path.join(ROOT, 'ui', 'app.js'), 'utf8'); if (t.split(cut[0]).length !== 2) throw new Error('QW7: not once: ' + cut[0]); await r.fulfill({ contentType: 'text/javascript', body: t.replace(cut[0], cut[1]) }); });
      await o.page.reload(); await o.page.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await o.page.isVisible('#missionOverlay')) await o.page.click('#missionClose'); }
    var sv = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'save_in_old_lesson_1_12_0.json'), 'utf8')); sv.metadata.time_acceleration = 5;
    await o.page.evaluate(function () { RD.__dev.service().stop(); });
    await o.page.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sv)) }); await o.page.waitForTimeout(1000);
    var r = await o.page.evaluate(function () { var e = document.getElementById('appToast'), b = e && e.getBoundingClientRect(), seen = e && e.classList.contains('show') && +getComputedStyle(e).opacity > 0.9 && b.width > 50 && b.height > 10 ? e.textContent.trim() : ''; var v = RD.__dev.service(), s = v.assembleSnapshot(), t0 = v.simTime, i = s.instructor || {}; v.running = true; v.tick(); var a = v.simTime; v.running = false;
      return { free: i.free_play !== false && !i.scenario_id && !i.chat, t: Math.round(t0), runs: a > t0, x: v.timeAcceleration, mw: Math.round(s.instruments.mwe_output), said: seen, bad: document.querySelectorAll('#appToast.error, .app-toast.error').length }; });
    r.er = er; await o.ctx.close(); return r;
  }
  var olOk = function (r) { return r.free && r.t >= 60 && r.runs && r.x === 1 && r.mw > 90 && r.said === 'The lesson in this saved game is no longer in the simulator. Its plant is open in Free Play.' && !r.bad && !r.er.length; };
  var ol = await oldLesson(); ck('QW7 a game saved inside an old lesson opens in Free Play with its plant, at 1x, and says so', olOk(ol), JSON.stringify(ol));
  ol = await oldLesson(["if (out) out.note = ", "if (0) out.note = "]); ck('QW7 INJECTED it says nothing -> red', !olOk(ol) && ol.free && /^State loaded/.test(ol.said), JSON.stringify(ol));
  ol = await oldLesson(["        showToast(told.note || 'State loaded — ' + f.name);", "        if (told.note) showToast(told.note); showToast('State loaded — ' + f.name);"]); ck('QW7 INJECTED the second message put over it -> red', !olOk(ol) && ol.free && /^State loaded/.test(ol.said), JSON.stringify(ol));

  // ---- QW8 (#825 rc9 playtest): PORV colour, RCP coast, finished walkthrough ------------------
  var q = await session({ width: 1600, height: 1000 });
  function porvTile(page) {
    return page.evaluate(function () {
      var e = document.querySelector('[data-item="ims2jf7fv7m"]'), t = e.textContent.trim();
      var best = null; e.querySelectorAll('*').forEach(function (x) { if (x.children.length === 0 && x.textContent.trim() === t) best = x; });
      return { text: t, color: getComputedStyle(best || e).color };
    });
  }
  await q.page.evaluate(function () { RD.__dev.cmd({ action: 'open_porv_manual' }); });
  await q.page.waitForTimeout(1500);
  var po = await porvTile(q.page);
  ck('QW8 PORV STATUS reads OPEN in the caution yellow', po.text === 'OPEN' && po.color === 'rgb(216, 166, 87)', JSON.stringify(po));
  await q.page.evaluate(function () { RD.__dev.cmd({ action: 'close_porv' }); });
  await q.page.waitForTimeout(1500);
  var pc = await porvTile(q.page);
  ck('QW8 ...and returns to the authored green once the valve recloses', pc.text === 'CLOSED' && pc.color === 'rgb(90, 173, 124)', JSON.stringify(pc));
  function spin(page) {
    return page.evaluate(function () {
      var v = document.querySelector('[data-item="imrobpq4a70"] [style*="rcpSpin"]');
      return { dur: v ? v.style.animationDuration : 'none', flow: document.querySelector('[data-item="imsgteavgid"]').textContent.trim(), ring: +RD.__dev.service().assembleSnapshot().true_state.pump_flow_pct.toFixed(2) };
    });
  }
  await q.page.evaluate(function () { RD.__dev.cmd({ action: 'set_rcp', running: false }); });
  await q.page.evaluate(function () { RD.__dev.service().advanceCycles(300); });
  await q.page.waitForTimeout(400);
  var s20 = await spin(q.page);
  ck('QW8 a tripped RCP rotor is still turning while it coasts (flow still falling)', s20.dur !== 'none', JSON.stringify(s20));
  await q.page.evaluate(function () { RD.__dev.service().advanceCycles(9000); });
  await q.page.waitForTimeout(400);
  var s900 = await spin(q.page);
  ck('QW8 ...and has stopped long after, while natural-circulation flow is still on the readout', s900.dur === 'none' && parseInt(s900.flow, 10) >= 2, JSON.stringify(s900));
  await q.ctx.close();

  var cp = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  var cpg = await cp.newPage();
  await cpg.goto(BASE.replace('init=hot_full_power', 'init=cold_shutdown'));
  await cpg.waitForSelector('#mainMenuBtn', { state: 'attached' });
  if (await cpg.isVisible('#missionOverlay')) await cpg.click('#missionClose');
  await cpg.waitForTimeout(1500);
  await cpg.evaluate(function () { RD.__dev.service().advanceCycles(600); });
  await cpg.waitForTimeout(400);
  var cold = await spin(cpg);
  /* 2026-12-27: the meter's taps stand between steam generator and pump, which the cooldown system's water passes by, so it reads about 0 here (TUNING_LOG 2026-12-27-develop-d; it read 3 %, and this check asked for 1 % or more).
   * What must not turn the rotor is the water that does move, so that is asked of the plant (`ring`), and the meter is asked for its 0. */
  ck('QW8 a stopped RCP in cold shutdown does not spin on the cooldown system\'s flow, and the flow meter reads about 0 beside it', cold.dur === 'none' && cold.ring >= 2 && parseInt(cold.flow, 10) < 1, JSON.stringify(cold));
  await cp.close();


  // A finished walkthrough, started the way the UI starts it (a [data-ckl-start] press -- RD.__dev.cmd leaves #cklRun display:none, 0 px tall),
  // on three legs (the TMI-2 callout leg hides every .ckl-step by CSS) at two viewports. The kept step and its Rewind must be VISIBLE
  // inside the #cklLog viewport, not merely present in the HTML.
  async function finishLeg(vp, leg) {
    var w2 = await session(vp);
    await w2.page.evaluate(function (l) { var b = document.createElement('button'); b.setAttribute('data-ckl-start', l); document.body.appendChild(b); b.click(); }, leg);
    await w2.page.waitForTimeout(800);
    for (var kk = 0; kk < 60; kk++) {
      var cst = await w2.page.evaluate(function () { var c = RD.__dev.service().instructor.checklist; return c ? { c: c.complete, i: c.step_index } : null; });
      if (!cst || cst.c) break;
      await w2.page.evaluate(function (i) { RD.__dev.cmd({ action: 'checklist_check', index: i }); }, cst.i);
      await w2.page.waitForTimeout(250);
    }
    await w2.page.waitForTimeout(1500);
    var fin = await w2.page.evaluate(function () {
      var run = document.getElementById('cklRun'), log = document.getElementById('cklLog'), k = run.querySelector('.ckl-last-kept');
      var rw = k && k.parentElement.querySelector('[data-wt-rewind]') || run.querySelector('[data-wt-rewind]');
      var lr = log ? log.getBoundingClientRect() : null, kr = k ? k.getBoundingClientRect() : null, rr = rw ? rw.getBoundingClientRect() : null;
      var hd = run.querySelector('.ckl-complete-head'), hr = hd ? hd.getBoundingClientRect() : null;   // the completion line (#825 layman S-3)
      function inside(r) { return !!(r && lr && r.width > 0 && r.height > 0 && r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1); }
      return { kept: !!k, banner: !!run.querySelector('.ckl-complete'), recapInView: (function (b) { return inside(b && b.getBoundingClientRect()); })(run.querySelector('.ckl-complete')), ideas: !!run.querySelector('.ckl-ideas'), rewind: !!rw,
               headLine: hd ? hd.textContent : null, headLineInView: inside(hr),
               wait: !!(k && k.querySelector('.ckl-wait')),
               ticked: k ? k.querySelectorAll('.ckl-crit.ckl-crit-met').length : 0,
               unticked: k ? [].filter.call(k.querySelectorAll('.ckl-crit'), function (n) { return !n.classList.contains('ckl-crit-met'); }).length : -1,
               keptHeadInView: !!(kr && lr && kr.height > 0 && kr.top >= lr.top - 1 && kr.top < lr.bottom - 20),
               rewindInView: inside(rr), scrollTop: log ? Math.round(log.scrollTop) : null,
               logH: lr ? Math.round(lr.height) : null, keptH: kr ? Math.round(kr.height) : null, rewindBottomFromHead: (rr && kr) ? Math.round(rr.bottom - kr.top) : null, scrollH: log ? log.scrollHeight : null };
    });
    await shot(w2.page, 'qw8_finished_' + leg + '_' + vp.width);
    await w2.ctx.close();
    return fin;
  }
  var legs = ['pwr_lower_power', 'pwr_raise_power', 'pwr_startup'];   // + pwr_startup: the third leg of the #825 layman chain
  for (var vi2 = 0; vi2 < VPS.length - 1; vi2++) {   // 1366x768 and 1600x1000
    for (var li = 0; li < legs.length; li++) {
      var fin = await finishLeg(VPS[vi2], legs[li]), tag = legs[li] + ' @' + VPS[vi2].width;
      ck('QW8 ' + tag + ': finished card keeps the last step, the banner and Rewind', fin.kept && fin.banner && fin.rewind, JSON.stringify(fin));
      /* #825 layman pass S-3: MEASURED before the fix, the banner title fell outside the log on lower and raise power at 1366x768
       * (title top 516 / 472 px into a 467 px log) and sat on the floor at 1600x1000 on the layman's route. The completion line now sits
       * above the kept step and the kept step's Rewind row is pinned to the log floor, so all three are in view on every leg. */
      ck('QW8 ' + tag + ': the "Walkthrough complete" line, the kept step head and its Rewind are all inside the log viewport', fin.headLineInView && /Walkthrough complete/.test(fin.headLine || '') && fin.keptHeadInView && fin.rewindInView, JSON.stringify(fin));
      /* layman 2026-12-22: the closing message was under the fold on every leg; a leg with a key-ideas list keeps it below (too long to go over the step) */
      if (!fin.ideas) ck('QW8 ' + tag + ': the closing message is in view without scrolling', fin.recapInView, JSON.stringify(fin));
      ck('QW8 ' + tag + ': every row drawn met, no wait advice', fin.unticked === 0 && !fin.wait, JSON.stringify(fin));
    }
  }

  // The completion scroll happens ONCE (#605: scroll on an event, never on a repaint). A reader who wheels down to the startup recap and
  // then presses a speed button (which changes the render key) must not be snapped back to the step head.
  var rs = await session({ width: 1366, height: 768 });
  /* A finished card long enough to scroll: the leg's end text is padded before it is started (the Three Mile Island
   * walkthrough's long recap did this until 2026-12-22). */
  await rs.page.evaluate(function () {
    var p = RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id === 'pwr_startup'; })[0];
    p.outcome = String(p.outcome) + new Array(40).join(' The plant is critical and climbing under control.');
  });
  await rs.page.evaluate(function (l) { var b = document.createElement('button'); b.setAttribute('data-ckl-start', l); document.body.appendChild(b); b.click(); }, 'pwr_startup');
  await rs.page.waitForTimeout(800);
  for (var rk = 0; rk < 60; rk++) {
    var rst = await rs.page.evaluate(function () { var c = RD.__dev.service().instructor.checklist; return c ? { c: c.complete, i: c.step_index } : null; });
    if (!rst || rst.c) break;
    await rs.page.evaluate(function (i) { RD.__dev.cmd({ action: 'checklist_check', index: i }); }, rst.i);
    await rs.page.waitForTimeout(250);
  }
  await rs.page.waitForTimeout(1500);
  var lp = await rs.page.evaluate(function () { var l = document.getElementById('cklLog'), r = l.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, l.scrollTop]; });
  await rs.page.mouse.move(lp[0], lp[1]);
  await rs.page.mouse.wheel(0, 3000);
  await rs.page.waitForTimeout(500);
  var bot = await rs.page.evaluate(function () { return document.getElementById('cklLog').scrollTop; });
  await rs.page.mouse.move(5, 5);
  await rs.page.evaluate(function () { var b = document.querySelector('#speed [data-speed="5"]'); if (b) b.click(); });
  await rs.page.waitForTimeout(2500);
  var aft = await rs.page.evaluate(function () { return document.getElementById('cklLog').scrollTop; });
  ck('QW8 the completion scroll is once: a reader at the bottom of the finished startup log is not snapped back by a speed press', bot > lp[2] + 50 && Math.abs(aft - bot) <= 2, JSON.stringify({ atCompletion: Math.round(lp[2]), afterWheel: Math.round(bot), afterSpeedPress: Math.round(aft) }));
  await rs.ctx.close();

  /* ---- QW9 (#825 layman pass): the walkthrough's own speed on Shutdown Part 1, and what #warpInfo says about it -------------
   * The owner asked for steps 2-5 of this leg at 10x. MEASURED in this page: step 2 opens at 1x (`cklActionPending` holds real
   * time until the step's own LOAD cut lands, #796 "speed the wait, not the action") and goes to 10x on the first cut; the layman,
   * who pressed 10x before cutting, never saw it rise. The line used to read "nothing to do for a while" at that moment, while the
   * card still asked for four more cuts and the inserts (S-2). */
  var lp2 = await session({ width: 1600, height: 1000 });
  await lp2.page.evaluate(function (l) { var b = document.createElement('button'); b.setAttribute('data-ckl-start', l); document.body.appendChild(b); b.click(); }, 'pwr_lower_power');
  await lp2.page.waitForTimeout(800);
  function lpState() { return lp2.page.evaluate(function () { var s = RD.__dev.service(), w = document.getElementById('warpInfo');
    return { step: s.instructor.checklist.idx, speed: s.timeAcceleration, info: w && !w.hidden ? w.textContent : '' }; }); }
  await lp2.page.evaluate(function () { RD.__dev.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 638 }); });
  await lp2.page.waitForTimeout(2500);
  await lp2.page.evaluate(function () { var b = document.querySelector('.wt-continue.ready'); if (b) b.click(); });
  await lp2.page.waitForTimeout(2500);
  var lpIn = await lpState();
  await lp2.page.evaluate(function () { RD.__dev.cmd({ action: 'set_load_target', mwe: 75 }); });
  await lp2.page.waitForTimeout(2500);
  var lpCut = await lpState();
  ck('QW9 Shutdown Part 1 step 2 opens at 1x and the walkthrough sets 10x once the first LOAD cut lands', lpIn.step === 1 && lpIn.speed === 1 && lpCut.step === 1 && lpCut.speed === 10, JSON.stringify([lpIn, lpCut]));
  ck('QW9 ...and #warpInfo says the walkthrough set it, never "nothing to do" while the card still asks for cuts', /^The walkthrough set the speed to 10/.test(lpCut.info) && !/nothing to do/.test(lpCut.info), JSON.stringify(lpCut));
  /* #928: WARP on PLAY's step says so in words. The pacing block is dressed, because the real case is six minutes into a large break. */
  async function lpWarp(dt) {
    await lp2.page.evaluate(function (d) { var v = RD.__dev.service(), P = Object.getPrototypeOf(v);
      if (d == null) { delete v._pacingBlock; return; }
      v._pacingBlock = function () { var b = P._pacingBlock.call(this); b.tier = 'warp'; b.physics_dt = d; return b; }; }, dt);
    await lp2.page.waitForTimeout(1500);
    return (await lpState()).info;
  }
  var lpW = [await lpWarp(0.02), await lpWarp(0.5), await lpWarp(null)];
  ck('QW9 #warpInfo says why WARP is slow when it is on a 0.02 s step, and only then (#928)', /WARP is slow here: the plant needs small steps\./.test(lpW[0]) && !/slow here/.test(lpW[1] + lpW[2]), JSON.stringify(lpW));
  /* critic L-1 (e4949322): the hand-back line, and the plain raise line on a step WITHOUT `pair` (the layman's S-2 form). The route
   * is the critic's probe: LOAD 75 in one command and 5 single INSERT taps finish step 2 in about 16 plant-minutes, 95 s of wall at 10x (40 taps and 48 s until 2026-12-28). */
  await lp2.page.evaluate(function () { RD.__dev.cmd({ action: 'set_load_target', mwe: 75 }); });
  for (var lpn = 0; lpn < 5; lpn++) {
    await lp2.page.evaluate(function () { RD.__dev.cmd({ action: 'rod_nudge', group_id: 'control_rods', steps: -1, speed: 'med' }); });
    await lp2.page.waitForTimeout(150);
  }
  var lpDone = null;
  for (var lpt = 0; lpt < 150 && !lpDone; lpt++) {
    var lpx = await lpState();
    if (/Step done/.test(lpx.info)) { await lp2.page.waitForTimeout(1500); lpDone = await lpState(); }
    else await lp2.page.waitForTimeout(1000);
  }
  ck('QW9 when step 2\'s rows are met the walkthrough hands the clock back to 1x and #warpInfo says why', !!lpDone && lpDone.step === 1 && lpDone.speed === 1 && /^Step done/.test(lpDone.info), JSON.stringify(lpDone));
  await lp2.page.evaluate(function () { var b = document.querySelector('.wt-continue.ready'); if (b) b.click(); });
  await lp2.page.waitForTimeout(2000);
  await lp2.page.evaluate(function () { RD.__dev.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 663 }); }); await lp2.page.waitForTimeout(2500);
  await lp2.page.evaluate(function () { RD.__dev.cmd({ action: 'set_load_target', mwe: 50 }); });
  await lp2.page.waitForTimeout(2500);
  var lp3 = await lpState();
  ck('QW9 step 3 (no chart pair): the plain line "The walkthrough set the speed to 10x." after the first cut', lp3.step === 2 && lp3.speed === 10 && lp3.info === 'The walkthrough set the speed to 10\u00d7.', JSON.stringify(lp3));
  await lp2.ctx.close();

  /* critic L-4 (e4949322): a failed `outcome_guard` (#715) is said IN the completion line, amber, not below the fold. Lower power
   * finished on the full-power preset, then the turbine tripped: `turbine_tripped < 1` fails, `outcome_verified` goes false. */
  var og = await session({ width: 1366, height: 768 });
  await og.page.evaluate(function (l) { var b = document.createElement('button'); b.setAttribute('data-ckl-start', l); document.body.appendChild(b); b.click(); }, 'pwr_lower_power');
  await og.page.waitForTimeout(800);
  for (var ogk = 0; ogk < 20; ogk++) {
    var ogc = await og.page.evaluate(function () { var c = RD.__dev.service().instructor.checklist; return c ? { c: c.complete, i: c.step_index } : null; });
    if (!ogc || ogc.c) break;
    await og.page.evaluate(function (i) { RD.__dev.cmd({ action: 'checklist_check', index: i }); }, ogc.i);
    await og.page.waitForTimeout(250);
  }
  await og.page.waitForTimeout(1500);
  function ogHead() { return og.page.evaluate(function () { var h = document.querySelector('#cklRun .ckl-complete-head'), l = document.getElementById('cklLog');
    var r = h && h.getBoundingClientRect(), lr = l && l.getBoundingClientRect();
    return { text: h ? h.textContent : null, warn: !!(h && h.classList.contains('ckl-complete-warn')), inView: !!(r && lr && r.height > 0 && r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1),
             recap: !!document.querySelector('#cklRun .ckl-complete') }; }); }
  var ogOk = await ogHead();
  await og.page.evaluate(function () { RD.__dev.cmd({ action: 'trip_turbine' }); });
  await og.page.waitForTimeout(2500);
  var ogBad = await ogHead();
  ck('QW10 a finished leg whose board matches its finish draws the green line and the recap', !ogOk.warn && /^\u2713 Walkthrough complete$/.test(ogOk.text || '') && ogOk.recap, JSON.stringify(ogOk));
  ck('QW10 ...and once the board stops matching (turbine tripped) the line turns amber, says so, and stays in view', ogBad.warn && /does not match/.test(ogBad.text || '') && ogBad.inView && !ogBad.recap, JSON.stringify(ogBad));
  await og.ctx.close();


  // ---- QW11: THE PLAYER'S CONTROL MARKS + BORON TARGET (#938) ------------------------------------
  var cm = await session({ width: 1440, height: 900 }, '?engine=pwr2&dev=1');
  await cm.page.evaluate(function () { var b = document.getElementById('playBtn'); if (b.classList.contains('paused')) b.click(); });
  function cmMarks() {
    return cm.page.evaluate(function () {
      var p = document.querySelector('#chartCanvas .ctl-marks'), tip = document.getElementById('ctlTip');
      return { xs: p ? p.getAttribute('d').match(/M[\d.]+/g).map(function (m) { return +m.slice(1); }) : [],
               tip: tip.hidden ? null : tip.innerText, line: !!document.querySelector('#chartCanvas .ctl-mark-hit'),
               ribbonYou: [].filter.call(document.querySelectorAll('#soeRibbon .soe-mark'), function (m) { return /you/.test(m.getAttribute('aria-label')); }).length,
               t: RD.__dev.service().simTime };
    });
  }
  async function cmAt(i, y) {   // pointer on mark i, y px above the lanes' bottom edge
    var pt = await cm.page.evaluate(function (a) {
      var d = document.querySelector('#chartCanvas .ctl-marks').getAttribute('d').match(/M[\d.]+/g), r = document.getElementById('chartCanvas').getBoundingClientRect();
      return { x: r.x + (+d[a.i].slice(1)) / 400 * r.width, y: r.bottom - a.y };
    }, { i: i, y: y });
    await cm.page.mouse.move(pt.x, pt.y); await cm.page.waitForTimeout(250);
    return pt;
  }
  await cm.page.waitForTimeout(3000);
  ck('QW11 a run nobody has touched has no marks', (await cmMarks()).xs.length === 0);
  for (var ct = 0; ct < 10; ct++) { await cm.page.locator('.pwr-board-stage [data-item="imrpk79mwng"]').first().click({ force: true }); await cm.page.waitForTimeout(80); }
  await cm.page.waitForTimeout(3000);
  var cbox = cm.page.locator('.pwr-board-stage [data-item="imro8rmka2y"] input').first();
  await cbox.fill('95'); await cbox.press('Enter');
  await cm.page.waitForTimeout(1500);
  await require('./card_tabs').press(cm.page, 'imrsjy59pnu');   // RCP OFF
  await cm.page.waitForTimeout(4000);
  var m1 = await cmMarks();
  ck('QW11 ten rod taps, a typed load and RCP OFF are three marks', m1.xs.length === 3, JSON.stringify(m1));
  ck('QW11 ...with no label until one is pointed at', m1.tip === null && !m1.line);
  ck('QW11 ...and the RCP press is not drawn a second time on the event ribbon', m1.ribbonYou === 0, m1.ribbonYou + ' ribbon marks');
  await cm.page.evaluate(function () { document.querySelector('#graphWindow [data-win="300"]').click(); });   // a window that stays put
  await cm.page.waitForTimeout(300);
  await cmAt(0, 4);
  var m2 = await cmMarks();
  ck('QW11 pointing at the first names the control, the steps and the plant time', !!m2.tip && /^CONTROL RODS INSERT, 10 steps\s+T\+\d\d:\d\d:\d\d/.test(m2.tip) && m2.line, m2.tip);
  await cm.page.waitForTimeout(2500);
  ck('QW11 ...and it stays named while the chart scrolls under a still pointer', (await cmMarks()).tip === m2.tip);
  await cmAt(0, 70);
  ck('QW11 ...but reading the traces above it raises nothing', (await cmMarks()).tip === null);
  var cpt = await cmAt(1, 4), m3 = await cmMarks();
  ck('QW11 the typed load reads as typed', !!m3.tip && /^LOAD 95 MW/.test(m3.tip), m3.tip);
  await cm.page.mouse.click(cpt.x, cpt.y); await cm.page.waitForTimeout(400);
  var m4 = await cmMarks();
  ck('QW11 a click on a mark does not rewind the plant', m4.t >= m3.t && m4.xs.length === 3, m3.t + ' -> ' + m4.t);
  await shot(cm.page, 'qw11_marks');
  /* THE LABEL FITS THE CHART AT ITS NARROWEST (#938 meets #939): every alarm up at 1366x768 leaves the chart 337 px, and the
   * longest label ran 95 px off the left edge of the page, under the plant area's clip. INJECTION: the clamp in drawActTip removed. */
  var tf = await session({ width: 1366, height: 768 });
  await tf.page.evaluate(function () {
    var L = RD.__dev.service().layer, o = L.getAlarms, b = document.getElementById('playBtn'); if (b.classList.contains('paused')) b.click();
    L.getAlarms = function () { return o.call(this).map(function (a) { a.state = 'active_unacknowledged'; return a; }); };
    RD.__dev.cmd({ action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: false });
  });
  await tf.page.waitForTimeout(2500);
  await tf.page.evaluate(function () { RD.__dev.cmd({ action: 'set_load_target', mwe: 95 }); });
  await tf.page.waitForTimeout(700);
  /* The third mark was a re-block of pr_low_setpoint "at full power" -- but the release trips the plant on the power-range low-setpoint
   * trip (5.4 % power 2.5 s later, MEASURED 2026-12-21), and since #848 a block below P-10 is refused and leaves no mark (the
   * refusal is right). The third mark is now a release, which lands below P-10 too: the IR trip block (a revoke). */
  await tf.page.evaluate(function () { RD.__dev.cmd({ action: 'set_trip_block', trip_id: 'ir_high', blocked: false }); });
  await tf.page.waitForTimeout(1500);
  var tfit = [];
  for (var ti = 0; ti < 3; ti++) {
    var tp = await tf.page.evaluate(function (i) { var d = document.querySelector('#chartCanvas .ctl-marks').getAttribute('d').match(/M[\d.]+/g), r = document.getElementById('chartCanvas').getBoundingClientRect(); return { x: r.x + (+d[i].slice(1)) / 400 * r.width, y: r.bottom - 4 }; }, ti);
    await tf.page.mouse.move(tp.x, tp.y); await tf.page.waitForTimeout(300);
    tfit.push(await tf.page.evaluate(function () { var e = document.getElementById('ctlTip'), t = e.getBoundingClientRect(), c = document.querySelector('.strip-chart').getBoundingClientRect();
      return { tip: e.hidden ? null : e.innerText, left: Math.round(t.left - c.left), right: Math.round(c.right - t.right), chart: Math.round(c.width) }; }));
  }
  ck('QW11 the label stays inside the chart at its narrowest (1366x768, every alarm up)', tfit.every(function (f) { return f.tip && f.left >= 0 && f.right >= 0 && f.chart < 400; }) && tfit.some(function (f) { return /PR HIGH \(LOW SETPT\) RELEASE/.test(f.tip); }), JSON.stringify(tfit));
  await tf.ctx.close();
  // Walkthrough and instructor commands go to the service, not through the player's door.
  await cm.page.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_load_target', mwe: 90 }); });
  await cm.page.waitForTimeout(700);
  ck('QW11 a command the player did not give leaves no mark', (await cmMarks()).xs.length === 3);
  // A finger.
  await cm.page.mouse.move(700, 20);
  await cm.page.evaluate(function () {
    var d = document.querySelector('#chartCanvas .ctl-marks').getAttribute('d').match(/M[\d.]+/g), pl = document.querySelector('.chart-plot');
    var r = document.getElementById('chartCanvas').getBoundingClientRect(), o = { bubbles: true, clientX: r.x + (+d[0].slice(1)) / 400 * r.width - 11, clientY: r.bottom - 30 };
    pl.dispatchEvent(new PointerEvent('pointerdown', Object.assign({ pointerType: 'touch' }, o)));
    pl.dispatchEvent(new MouseEvent('mousemove', o));
  });
  await cm.page.waitForTimeout(250);
  var mT = await cmMarks();
  ck('QW11 a fingertip near a mark names it', !!mT.tip && /CONTROL RODS/.test(mT.tip), mT.tip);
  await cm.page.evaluate(function () { document.querySelector('.chart-plot').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse' })); document.querySelector('.chart-plot').dispatchEvent(new MouseEvent('mouseleave')); });

  // Boron Target: its own lane, on Boron's scale, off the card's box.
  await cm.page.click('#chartOptsBtn'); await cm.page.waitForTimeout(400);
  for (var bk = 0; bk < 2; bk++) {
    await cm.page.locator('#chartOverlay .cs-name', { hasText: bk ? /^Boron Target$/ : /^Boron$/ }).first().evaluate(function (e) { (e.closest('.cs-row') || e.parentElement).querySelector('input,button').click(); });
  }
  await cm.page.locator('#chartOverlay .cs-name', { hasText: /^Output MW$/ }).first().evaluate(function (e) { var c = (e.closest('.cs-row') || e.parentElement).querySelectorAll('input:checked'); [].forEach.call(c, function (x) { x.click(); }); });
  /* 2026-12-18: Reactivity joined the free-play default set (owner ruling), so it is unpinned too, or Boron Target is
   * demoted to a numeric row and its lane never draws. */
  await cm.page.locator('#chartOverlay .cs-name', { hasText: /^Reactivity$/ }).first().evaluate(function (e) { var c = (e.closest('.cs-row') || e.parentElement).querySelectorAll('input:checked'); [].forEach.call(c, function (x) { x.click(); }); });
  await cm.page.keyboard.press('Escape');
  await require('./card_tabs').reach(cm.page, 'imrpq29jo7t');
  var cbor = cm.page.locator('.pwr-board-stage [data-item="imrpq29jo7t"] input').first();
  await cbor.fill('700'); await cbor.press('Enter');
  await cm.page.waitForTimeout(3000);
  function cmBor() {
    return cm.page.evaluate(function () {
      function rng(id) { var l = document.querySelector('#chartFloats .lane-chrome[data-ser="' + id + '"] .lane-rng'); return l ? l.textContent : null; }
      var names = [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (l) { return l.getAttribute('data-ser'); });
      var vals = [].map.call(document.querySelectorAll('#chartFloats .lane-value'), function (l) { var n = l.querySelector('.lv-n'); return (n || l).textContent; });
      var csv = RD.__dev.buildCsv().trim().split('\n'), col = csv[0].split(',').map(function (h) { return h === 'boron_sp (ppm)'; }).indexOf(true);
      return { a: rng('boron'), b: rng('boron_sp'), val: vals[names.indexOf('boron_sp')], csv: col < 0 ? null : +csv[csv.length - 1].split(',')[col], box: document.querySelector('.pwr-board-stage [data-item="imrpq29jo7t"] input').value };
    });
  }
  var b1 = await cmBor();
  ck('QW11 Boron Target traces what the BORON card\'s box says', b1.val === '700 ppm' && b1.csv === 700 && +b1.box === 700, JSON.stringify(b1));
  ck('QW11 ...on the same ppm scale as Boron', !!b1.a && b1.a === b1.b && +b1.a.match(/(\d+) ppm$/)[1] >= 700, b1.a + ' / ' + b1.b);
  await shot(cm.page, 'qw11_boron');
  /* ROW 3 (OWNER 2026-12-14, "stops two digits into a three digit number"): the BORON box doses on
   * Enter only. A half-typed "92" left by a blur reverts to the standing 700 and orders nothing.
   * INJECTION: drop the `commitOnEnterOnly` test in pwr_board.js's blur -> the box and boron_sp read 92. */
  await cbor.fill('92'); await cbor.evaluate(function (e) { e.blur(); });
  await cm.page.waitForTimeout(1500);
  var bHalf = await cmBor();
  ck('ROW3 a half-typed BORON entry left without Enter reverts and doses nothing', bHalf.csv === 700 && +bHalf.box === 700, JSON.stringify(bHalf));
  /* ...and \u25b2 while half-typed steps from the standing 700, not from "92" (critic round 1). INJECTION: nudge() reading
   * input.value in an Enter-only box -> boron_sp 93. */
  await cbor.fill('92');
  await cm.page.locator('.pwr-board-stage [data-item="imrpq29jo7t"] .bd-num-steps button').first().click();
  await cm.page.waitForTimeout(1500);
  var bNud = await cmBor();
  ck('ROW3 the up arrow on a half-typed BORON entry steps from the standing target (701), never the typed text', bNud.csv === 701 && +bNud.box === 701, JSON.stringify(bNud));
  /* SETUP, not the claim (2026-12-14, rc28 CI flake): on a slow CI runner a board refresh landed between fill and
   * Enter and the box committed nothing (b2 read 701, the nudged value; passed on the re-run and on every Mac run).
   * Re-type until the box has taken 700, at most 3 tries, so QW11 below tests BORON STOP and not the typing race. */
  for (var tries = 0; tries < 3; tries++) {
    await cbor.fill('700'); await cbor.press('Enter');
    await cm.page.waitForTimeout(1500);
    if ((await cmBor()).csv === 700) break;
  }
  await require('./card_tabs').press(cm.page, 'imrqp6avzkw');   // BORON STOP (was OFF)
  await cm.page.waitForTimeout(1200);
  var b2 = await cmBor();
  ck('QW11 ...and with BORON STOP it holds that number, as the box does', b2.val === '700 ppm' && +b2.box === 700, JSON.stringify(b2));

  // Rewind, save + load, Reset.
  var keep = await cm.page.evaluate(function () { return { n: RD.Events.actions().length, cps: RD.__dev.service().checkpoints.map(function (c) { return c.metadata.sim_time; }), save: RD.__dev.service().saveState(), acts: RD.Events.actions().map(function (m) { return m.t; }) }; });
  /* SETUP, not the claim (2026-12-17, CI run 50095384145: "5 -> 5 at T+36.42"): on a slow runner the newest checkpoint was
   * written AFTER the last mark, so rewinding to it had nothing to drop. Rewind to the newest checkpoint before the last
   * mark (steps counts back from the newest, as the chart's Rewind does: length - index). */
  var lastAct = Math.max.apply(null, keep.acts), rs = keep.cps.length - 1;
  while (rs > 0 && keep.cps[rs] >= lastAct - 0.001) rs--;
  var rt = keep.cps[rs];
  await cm.page.evaluate(function (n) { RD.__dev.cmd({ action: 'rewind', steps: n, exact: true }); }, keep.cps.length - rs);
  await cm.page.waitForTimeout(900);
  var rAfter = await cm.page.evaluate(function () { return RD.Events.actions().map(function (m) { return m.t; }); });
  var rWant = keep.acts.filter(function (t) { return t <= rt + 0.001; }).length;
  ck('QW11 Rewind keeps the marks before the moment and drops the ones after it', rWant < keep.n && rAfter.length === rWant, keep.n + ' -> ' + rAfter.length + ' at T+' + rt);
  await cm.page.evaluate(function () { RD.__dev.cmd({ action: 'set_rcp', running: true }); RD.__dev.cmd({ action: 'set_load_target', mwe: 88 }); });
  await cm.page.waitForTimeout(800);
  var had = (await cmMarks()).xs.length;
  await cm.page.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(keep.save)) });
  await cm.page.waitForTimeout(2500);
  ck('QW11 loading a save starts a clean chart: no marks from the plant it replaced', had > 0 && (await cmMarks()).xs.length === 0, had + ' before');
  // Back to the checkpoint a hand SCRAM lays, which shares its sim instant.
  await cm.ctx.close();
  cm = await session({ width: 1366, height: 768 }, '?engine=pwr2&dev=1');
  cm.page.on('dialog', function (d) { d.accept(); });
  await cm.page.evaluate(function () { var b = document.getElementById('playBtn'); if (b.classList.contains('paused')) b.click(); });
  await cm.page.waitForTimeout(3000);
  await cm.page.evaluate(function () { RD.__dev.cmd({ action: 'set_pressure_setpoint', mpa: 15.5 }); RD.__dev.cmd({ action: 'scram' }); });
  await cm.page.waitForTimeout(1500);
  var sr = await cm.page.evaluate(function () {
    function st() { return { marks: RD.Events.actions().map(function (m) { return m.text; }), you: document.querySelectorAll('#chartCanvas .soe-t1[stroke-dasharray]').length }; }
    var b = st(); RD.__dev.cmd({ action: 'rewind', steps: 1, exact: true }); for (var k = 0; k < 25; k++) RD.__dev.service().tick();   // past the old rows' times before any paint
    return { b: b, a: st() };
  });
  await cm.page.waitForTimeout(1500);
  var sr2 = await cm.page.evaluate(function () {
    var csv = RD.__dev.buildCsv().trim().split('\n'), h = csv[0].split(','), col = h.map(function (x) { return /^mwe|^output|^mw\b/i.test(x); }).indexOf(true), all = RD.__dev.service();
    return { you: document.querySelectorAll('#chartCanvas .soe-t1[stroke-dasharray]').length, head: h, col: col, min: Math.min.apply(null, csv.slice(1).map(function (r) { return +r.split(',')[col]; })), scrammed: all.assembleSnapshot().rps_state.scrammed };
  });
  ck('QW11 Rewind to the checkpoint a SCRAM laid takes the SCRAM off the chart and keeps the press before it',
     sr.b.marks.length === 2 && sr.b.you === 1 && sr.a.marks.length === 1 && /^PZR PRESSURE/.test(sr.a.marks[0]) && sr2.you === 0 && !sr2.scrammed, JSON.stringify(sr));
  ck('QW11 ...and no sample read after the SCRAM is left on the traces', sr2.col > 0 && sr2.min > 50, JSON.stringify(sr2));
  await cm.page.evaluate(function () { RD.__dev.cmd({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'fast' }); });
  await cm.page.waitForTimeout(700);
  await cm.page.evaluate(function () { RD.__dev.cmd({ action: 'scram' }); });
  await cm.page.waitForTimeout(4000);
  var hs = await cm.page.evaluate(function () { RD.__dev.cmd({ action: 'rod_stop', group_id: 'control_rods' }); return RD.Events.actions().map(function (m) { return m.text; }); });
  ck('QW11 a rod button held through a SCRAM quotes no steps', hs.indexOf('CONTROL RODS INSERT') >= 0 && !/step/.test(hs.join()), hs.join(' | '));
  var rz = await cm.page.evaluate(function () {
    var b = document.createElement('button'); b.setAttribute('data-act', 'reset'); document.body.appendChild(b);
    b.click(); var t0 = RD.__dev.service().simTime; RD.__dev.cmd({ action: 'set_load_target', mwe: 80 }); var n0 = RD.Events.actions().length;
    b.click(); return { t0: t0, n0: n0, t: RD.__dev.service().simTime, n: RD.Events.actions().length };
  });
  ck('QW11 Reset drops what was set at T+0', rz.t0 === 0 && rz.t === 0 && rz.n0 === 1 && rz.n === 0, JSON.stringify(rz));
  await cm.ctx.close();


  /* ---- MAIN FEED SHUT OFF A SECOND TIME (2026-12-28), at 1x with the clock's stops off: no drop, no alarm edge, so the page says it itself. Once per shut-off, not on the first one, not again while it
   * stands. The plant's half is in run_pwr2_fwi_stack. INJECTION, run and seen red: the `showToast(SPEED_SNAP_MSG.feed_again` line out of syncSpeedUI -> empty. */
  var fq = await session({ width: 1366, height: 768 }, '?engine=pwr2&dev=1'), fa = await fq.page.evaluate(async function () {
    document.querySelectorAll('.mission-overlay').forEach(function (e) { e.hidden = true; });
    var v = RD.__dev.service(), P = v.engine.eng.pt, wait = function (ms) { return new Promise(function (d) { setTimeout(d, ms); }); }, out = [], t = function () { return (document.getElementById('appToast') || {}).textContent || ''; };
    v.attentionStops = false; v.start(); await wait(1200); P.fwi = true; P.fwi_again = false; await wait(1200); out.push(t()); P.fwi_again = true; await wait(1200); out.push(t());
    var el = document.getElementById('appToast'); if (el) el.textContent = ''; await wait(1000); out.push(t());
    /* a save from such a moment, loaded into a plant without one: old news, nothing is said (critic, 2026-12-28) */
    var sv = JSON.parse(JSON.stringify(v.saveState())); P.fwi = false; P.fwi_again = false; await wait(1200); el.textContent = ''; var was = v.assembleSnapshot().control_state.mfw_shut_again; v.loadState(sv); v.start(); await wait(1500); out.push([was, v.assembleSnapshot().control_state.mfw_shut_again, t()]);
    /* a Rewind to a moment at which it was already shut off again, from one at which it is not: the same run, an earlier clock (critic, 2026-12-29) */
    v._pushCheckpoint(); await wait(2500); P = v.engine.eng.pt; P.fwi = false; P.fwi_again = false; await wait(1500); el.textContent = ''; var w2 = v.assembleSnapshot().control_state.mfw_shut_again, e0 = v.timelineEpoch, t0 = v.simTime, r = v.handleCommand({ action: 'rewind', steps: 1, scope: 'full', exact: true }); v.start(); await wait(300); var back = v.simTime < t0; await wait(1200); out.push([w2, v.assembleSnapshot().control_state.mfw_shut_again, v.timelineEpoch === e0, back, t()]);
    /* the clock at 10x: the line that stays under the speed buttons says what to press, whole */
    P = v.engine.eng.pt; P.fwi = true; P.fwi_again = false; await wait(1200); v.attentionStops = true; RD.__dev.cmd({ action: 'set_speed', value: 10 }); await wait(700); P.fwi_again = true; await wait(1200); var wi = document.getElementById('warpInfo'); out.push([v.timeAcceleration, wi.textContent, wi.scrollWidth <= wi.clientWidth + 1 && wi.scrollHeight <= wi.clientHeight + 1]);
    /* an alarm whose name carries a limit, on a board in SI */
    document.querySelector('[data-units="SI"]').click(); await wait(300); ['assembleSnapshot', '_assembleWithInstructor'].forEach(function (k) { var o = v[k]; v[k] = function () { var s = o.apply(this, arguments); s.alarms = [{ id: 'heatup_rate_high', state: 'active_unacknowledged', priority: 'warning', tile_label: 'Heatup Rate High (>100 °F/hr)', category: 'coolant' }]; return s; }; }); v.start(); await wait(900); out.push((document.querySelector('.alarm-tile .label') || {}).textContent); return out;
  });
  ck('a second shut-off of main feed after a RESTORE is said at 1x too, once, and the first one is not', !/shut off again/.test(fa[0]) && fa[1] === 'Main feed shut off again: more water came in than left as steam, so the steam generator level kept rising. Press AUTO on the SG FEED card, which matches the feed to the steam, then RESTORE.' && fa[2] === '', JSON.stringify(fa));
  ck('a loaded save in which main feed was shut off a second time does not say it as news', fa[3][0] === false && fa[3][1] === true && !/shut off again/.test(fa[3][2]), JSON.stringify(fa[3]));
  ck('...nor does a Rewind to a moment at which it was already shut off again', fa[4] && fa[4][0] === false && fa[4][1] === true && fa[4][2] && fa[4][3] && !/shut off again/.test(fa[4][4]), JSON.stringify(fa[4]));
  ck('the line under the speed buttons says what to press after the second shut-off, and is not cut', fa[5] && fa[5][0] === 1 && fa[5][1] === 'Main feed shut off again. Press AUTO on the SG FEED card, then RESTORE.' && fa[5][2], JSON.stringify(fa[5]));
  ck('with SI units an alarm\'s name gives its limit in °C/hr', fa[6] === 'Heatup Rate High (>56 °C/hr)', JSON.stringify(fa[6]));
  await fq.ctx.close();
  // ---- QW12: A WALKTHROUGH CAN BE READ IN A NARROW WINDOW (2026-12-11). At 1200 px or less the Instructor panel
  // had 260 px under the board, its header took 200, and the step text was drawn 0 px tall. The text has height, and
  // it and Continue can be scrolled to. Side by side when the window is wider than tall, stacked when it is not.
  var qwOpen = async function (w, h, proc, qs) {
    var c = await browser.newContext({ viewport: { width: w, height: h } }), p = await c.newPage();
    await p.goto('file:///' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/').replace(/^\//, '') + '?engine=pwr2&dev=1&channel=public' + (qs || ''));
    await p.waitForSelector('#mainMenuBtn', { state: 'attached' });
    if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
    await p.click('[data-mmode="walkthroughs"]');
    var menu = await p.evaluate(function () { return [].map.call(document.querySelectorAll('[data-wtrow]'), function (r) { return r.textContent; }); });
    await p.click('[data-wtopen="' + proc + '"]'); await p.click('[data-wtstart="' + proc + '"]');
    await p.waitForTimeout(1500);
    return { c: c, p: p, menu: menu };
  };
  for (var nw of [[390, 844, true], [820, 1180, true], [1024, 768, false], [1180, 820, false], [1200, 1000, true]]) {
    var nt = nw[0] + 'x' + nw[1], nq = await qwOpen(nw[0], nw[1], 'pwr_heatup');   // the new board's phone has its own step card: verify_phone_cards_ui.js
    if (nw[0] === 1024) ck('QW12 the menu says how long every walkthrough takes', nq.menu.length >= 6 && nq.menu.every(function (t) { return /About \d+ minutes/.test(t); }), nq.menu.length + ' rows');
    var nr = await nq.p.evaluate(function () {
      var d = document.querySelector('#viewArea').getBoundingClientRect(), c = document.querySelector('#instructorCard').getBoundingClientRect();
      function look(el) { if (!el) return null; el.scrollIntoView({ block: 'center' }); var r = el.getBoundingClientRect();
        var h = document.elementFromPoint(r.left + 20, r.top + Math.min(10, r.height / 2)); return { h: Math.round(r.height), hit: !!h && (el.contains(h) || h.contains(el)) }; }
      var cont = [].filter.call(document.querySelectorAll('#instructorCard button'), function (b) { return /^Continue/.test(b.textContent.trim()); })[0];
      return { log: Math.round(document.getElementById('cklLog').getBoundingClientRect().height), beside: c.left >= d.right - 1,
               step: look(document.querySelector('.ckl-step .ckl-txt') || document.querySelector('.ckl-step')), cont: look(cont) };
    });
    ck('QW12 ' + nt + ': the walkthrough step and Continue can be read and reached, ' + (nw[2] ? 'under' : 'beside') + ' the board',
       nr.log > 250 && nr.step && nr.step.hit && nr.cont && nr.cont.hit && nr.beside === !nw[2], JSON.stringify(nr));
    await nq.c.close();
  }
  // the 1/M PLOT window opens clear of the pause button and the step text, and stays clear when the window or the panel changes width
  // (critic 2026-12-23: a fixed gutter covered both at 1366 and 1920). Broken: the `place()` call out, or both the resize listener and the ResizeObserver out -> both sizes red (a drag of the bar sends both).
  for (var ow of [[1366, 768, 1536, 864], [1920, 1080, 1366, 768]]) {
    var oq = await qwOpen(ow[0], ow[1], 'pwr_startup'), oread = function () { return oq.p.evaluate(function () {
      var w = document.getElementById('oomWin').getBoundingClientRect(), b = document.getElementById('playBtn').getBoundingClientRect(), t = document.querySelector('.ckl-step').getBoundingClientRect();
      return { win: [w.left, w.right].map(Math.round), pause: Math.round(b.left), step: Math.round(t.left), ok: w.width > 300 && b.width > 0 && w.left >= 0 && w.right <= b.left && w.right <= t.left }; }); };
    await oq.p.evaluate(function () { RD.OneOverM.open(); }); await oq.p.waitForTimeout(300); var o1 = await oread();
    await oq.p.setViewportSize({ width: ow[2], height: ow[3] }); await oq.p.waitForTimeout(700); var o2 = await oread();
    var obar = await oq.p.evaluate(function () { var e = [].filter.call(document.querySelectorAll('[class*="split"]'), function (x) { var r = x.getBoundingClientRect(); return r.height > r.width && r.width > 0; })[0], r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await oq.p.mouse.move(obar[0], obar[1]); await oq.p.mouse.down(); await oq.p.mouse.move(obar[0] - 120, obar[1], { steps: 6 }); await oq.p.mouse.up(); await oq.p.waitForTimeout(300); var o3 = await oread();
    ck('QW12 ' + ow[0] + 'x' + ow[1] + ': the 1/M PLOT window is clear of the pause button and the step text, then at ' + ow[2] + ' px, then beside a panel dragged wider', o1.ok && o2.ok && o3.ok && o2.pause - o3.pause > 60, JSON.stringify([o1, o2, o3]));
    await oq.c.close();
  }
  var qs = await browser.newContext({ viewport: { width: 1024, height: 768 } }), qsp = await qs.newPage();
  await qsp.addInitScript(function () { localStorage.setItem('RD_CARD_SPLIT', '{"simW":900}'); });
  await qsp.goto('file:///' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/').replace(/^\//, '') + '?engine=pwr2&board=new');
  await qsp.waitForSelector('.pwr-board-stage .cc-panel'); await qsp.waitForTimeout(800);
  var qsw = await qsp.evaluate(function () { return [Math.round(document.getElementById('viewArea').getBoundingClientRect().width), localStorage.getItem('RD_CARD_SPLIT')]; });
  ck('QW12 a panel width saved in a large window leaves the board its room in a small one, and stays saved', qsw[0] > 350 && /900/.test(qsw[1]), qsw.join(' '));
  await qs.close();
  /* SIZES DRAGGED ON THE BOARD BEFORE 1.12 (RD_BOARD_SPLIT) are not the new board's: it starts at its own, leaves the old ones stored for the default board, and keeps what is dragged on it.
   * INJECTION (2026-12-26): one key for both boards in pwr_board.js -> red, the plant 642 px wide for 964.
   * 2026-12-27: that the default board HAS them is measured against that board without them; the new board's own width was a stand-in until the controls took a column beside its diagram (964 -> 653 px). INJECTION: the stored sizes not read in pwr_board.js -> red. */
  var qr = async function (q, old) { var c = await browser.newContext({ viewport: { width: 1366, height: 768 } }), p = await c.newPage(); if (old) await p.addInitScript(function (v) { if (!localStorage.getItem('RD_BOARD_SPLIT')) localStorage.setItem('RD_BOARD_SPLIT', v); }, old);
    if (+process.env.RD_SLOW) { p.setDefaultTimeout(180000); await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.RD_SLOW }); }   // RD_SLOW=12: as on GitHub's machines
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2' + q); await p.waitForSelector('.pwr-board-stage [data-item]', { state: 'attached' }); await p.waitForTimeout(1200); if (await p.isVisible('#missionOverlay')) await p.keyboard.press('Escape'); await p.waitForTimeout(300); return p; },
    qrw = function (p) { return p.evaluate(function () { return [Math.round(document.getElementById('viewArea').getBoundingClientRect().width), localStorage.getItem('RD_BOARD_SPLIT')]; }); }, OLDS = '{"simW":682,"bottomH":340}';
  var qr0 = await qr('&board=new', null), qrA = await qrw(qr0), qr2 = await qr('', OLDS), qrC = await qrw(qr2), qr3 = await qr('', null), qrF = await qrw(qr3), qr1, qrB, qrD, qrE, qrS, qrV, qrM, qrN = 0;
  /* GitHub's browser can lose its whole storage over the reload (runs 52646960991 and 52666227162, the second page had not helped; nothing of ours removes the key). A mark of the test's own, written AFTER the size, tells whose loss it is:
   * mark there and size gone is ours and red at once; both gone is the browser's, and the round is played again on a fresh page, four times at most. INJECTION, by hand 2026-12-29: the key removed when the page starts -> red in round 1 */
  do { if (qr1) await qr1.context().close(); qrN++;
  qr1 = await qr('&board=new', OLDS); qrB = await qrw(qr1);
  var qb = await qr1.locator('.bd-split-v').boundingBox(); await qr1.mouse.move(qb.x + qb.width / 2, qb.y + qb.height / 2); await qr1.mouse.down(); await qr1.mouse.move(qb.x + qb.width / 2 - 100, qb.y + qb.height / 2, { steps: 5 }); await qr1.mouse.up(); await qr1.waitForTimeout(300);
  /* the page gets the time it needs, up to 10 s, to store the drag and, after the reload, to take the stored width. GitHub's red (run 52106090196) was a real loss, mended in beginDrag: a slow machine let go of a bar that had been
   * drawn again. INJECTION, by hand 2026-12-27: saveManual() left out of the drag's end in pwr_board.js -> red. */
  await qr1.waitForFunction(function () { return /simW/.test(localStorage.getItem('RD_CARD_SPLIT') || ''); }, null, { timeout: 10000 }).catch(function () {});
  /* A SECOND PAGE OF THE SAME BROWSER HAS TO READ THE STORED WIDTH BEFORE THE RELOAD. localStorage answers the page that wrote it at once and hands the value to the browser in its own time: on a slow machine the page was loaded
   * again before that, and 864 dragged came back as 964 (GitHub run 52184001699, and once more with a wait of one second). The second page, a plain one that runs none of our code, stays open over the reload. A real loss is still
   * red: the drag that is not stored (no value here), and a page that drops or overwrites it when it leaves or starts (the width and the value after the reload are what is checked) */
  qrS = await qr1.evaluate(function () { var v = localStorage.getItem('RD_CARD_SPLIT'); localStorage.setItem('RD_TEST_MARK', '1'); return v; }); var qrW = await qr1.context().newPage(); await qrW.goto('file://' + path.join(ROOT, 'site', 'site.css'));
  await qrW.waitForFunction(function (v) { return v && localStorage.getItem('RD_CARD_SPLIT') === v; }, qrS, { timeout: 20000 }).catch(function () {});
  qrD = await qrw(qr1); await qr1.reload(); await qr1.waitForSelector('.cc-panel'); await qr1.waitForTimeout(1200);
  await qr1.waitForFunction(function (w) { return Math.abs(document.getElementById('viewArea').getBoundingClientRect().width - w) < 2; }, qrD[0], { timeout: 10000 }).catch(function () {}); qrE = await qrw(qr1);
  qrM = await qr1.evaluate(function () { return [localStorage.getItem('RD_TEST_MARK'), localStorage.getItem('RD_CARD_SPLIT')]; }); qrV = qrM[1];
  } while (qrS && !qrM[0] && !qrV && qrN < 4);
  ck('QW12 sizes of the board before 1.12 are not applied and not deleted, the default board has them, a drag on the new board is kept', qrB[0] === qrA[0] && qrC[0] < qrF[0] - 100 && qrD[0] < qrB[0] - 80 && Math.abs(qrE[0] - qrD[0]) < 2 && [qrB, qrC, qrE].every(function (v) { return v[1] === OLDS; }) && /simW/.test(qrS || ''), JSON.stringify([qrA, qrB, qrC, qrD, qrE, qrF, qrS, qrV, 'mark ' + qrM[0], 'round ' + qrN]));
  await qr0.context().close(); await qr1.context().close(); await qr2.context().close(); await qr3.context().close();
  // ---- QW14: THE MANUAL OPENS IN A NEW TAB (owner, 2026-12-11): every chapter, at the one being read; links between chapters work.
  var qm = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await qm.goto('file:///' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/').replace(/^\//, '') + '?engine=pwr2&channel=public');
  await qm.waitForSelector('#mainMenuBtn', { state: 'attached' });
  if (await qm.isVisible('#missionOverlay')) await qm.keyboard.press('Escape');
  var lp = await qm.context().newPage();
  await lp.route('**/manual_md.js*', function (r) { setTimeout(function () { r.continue(); }, 5000); });
  await lp.goto(qm.url(), { waitUntil: 'commit' }); await lp.waitForSelector('#manualBtn'); await lp.waitForTimeout(1500);
  await lp.evaluate(function () { document.getElementById('manualBtn').click(); });
  var early = (await lp.textContent('#manualContent')).slice(0, 40); await lp.waitForTimeout(6000);
  ck('QW14 the manual says it is loading until its script arrives, then fills', /Loading the manual/.test(early) && (await lp.textContent('#manualContent')).length > 500, early);
  await lp.close();
  await qm.click('#manualBtn'); await qm.click('[data-msec="ch5_running"]');
  var got = await Promise.all([qm.waitForEvent('popup', { timeout: 10000 }).catch(function () { return null; }), qm.click('#manualTab')]), tab = got[0], mtab = null;
  if (tab) { await tab.waitForSelector('main section'); await tab.waitForTimeout(400);
    mtab = await tab.evaluate(function () { var s = document.getElementById('doc-ch5_running').getBoundingClientRect(), bad = [];
      document.querySelectorAll('a[href^="#"]').forEach(function (a) { if (!document.getElementById(a.getAttribute('href').slice(1))) bad.push(a.getAttribute('href')); });
      return { n: document.querySelectorAll('main section').length, nav: document.querySelectorAll('nav a').length, top: Math.round(s.top), bad: bad.length, side: document.documentElement.scrollWidth - innerWidth, title: document.title }; });
    await shot(tab, 'qw14_manual_tab'); await tab.reload().catch(function () {}); await tab.waitForTimeout(400); mtab.again = await tab.evaluate(function () { return document.querySelectorAll('main section').length; }); }
  ck('QW14 the manual opens in a new tab at the chapter being read, whole, with no dead links, and survives a refresh',
     !!mtab && mtab.n === 9 && mtab.nav === 9 && Math.abs(mtab.top) < 40 && mtab.bad === 0 && mtab.side <= 0 && mtab.again === 9   /* 13 -> 9 2026-12-23: the eight-chapter manual and its contents page. */ /* 14 -> 13 MEASURED 2026-12-12: stale since 510905aa removed chapter 11 from the pack (13 docs at f197d701) */, JSON.stringify(mtab));
  await qm.context().close();
  // ---- QW15: THE DRAG BARS (owner, 2026-12-11): drawn without a pointer near, in the gaps at the diagram's right and
  // bottom, over no board tile and no Scanner; each still drags, and the diagram grows.
  for (var gv of VPS) {
    var gs = await session(gv), gt = gv.width + 'x' + gv.height;
    var gb = function () { return gs.page.evaluate(function () {
      function r(q) { var x = document.querySelector(q).getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom].map(Math.round); }
      function o(q) { var c = getComputedStyle(document.querySelector(q), '::after'); return +c.opacity * Math.min(parseFloat(c.width), parseFloat(c.height)); }
      return { view: r('#viewArea'), v: r('.bd-split-v'), h: r('.bd-split-h'), scan: r('#scannerPanel'), side: r('.right-col'), ov: o('.bd-split-v'), oh: o('.bd-split-h'), strip: r('.bottom-row') }; }); };
    var g0 = await gb();
    ck('QW15 ' + gt + ': both drag bars show, in the gaps beside the diagram', g0.ov >= 1.5 && g0.oh >= 1.5 && g0.v[0] >= g0.view[2] && g0.v[2] <= g0.side[0] + 1 &&
       g0.h[1] >= g0.view[3] && g0.h[3] <= g0.scan[1] + 1 && g0.h[3] - g0.h[1] >= 8, JSON.stringify(g0));
    var drag = async function (x, y, dx, dy) { await gs.page.mouse.move(x, y); await gs.page.mouse.down(); await gs.page.mouse.move(x + dx, y + dy, { steps: 4 }); await gs.page.mouse.up(); await gs.page.waitForTimeout(300); };
    await drag((g0.h[0] + g0.h[2]) / 2, (g0.h[1] + g0.h[3]) / 2, 0, 50);
    var g1 = await gb();
    await drag((g1.v[0] + g1.view[2] + 8) / 2, (g1.view[1] + g1.view[3]) / 2, -60, 0);
    var g2 = await gb();
    ck('QW15 ' + gt + ': dragging the bottom bar down 50 px makes the diagram taller, the right bar left 60 px makes it narrower', Math.abs(g1.view[3] - g0.view[3] - 50) < 3 && Math.abs(g2.view[2] - g1.view[2] + 60) < 4,
       JSON.stringify([g0.view, g1.view, g2.view]));
    await gs.ctx.close();
  }
  // ---- QW13: THE BORON WAIT RUNS AT ITS OWN SPEED (2026-12-11). Raise power 2 waits 7 to 12 plant-minutes for the boron
  // to warm the water (6a of the old card before 2026-12-24); the clock once stood at 1x there, because auto speed holds 1x until the step's command is seen.
  var qg = await qwOpen(1440, 900, 'pwr_raise_power');
  await qg.p.waitForFunction(function () { var c = RD.__dev.service().instructor.checklist; return c.idx > 0 || c.awaitingAck; }, null, { timeout: 20000 }); await qg.p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'checklist_check', index: 0 }); });   // the player's own way to step 2: a walkthrough opens at step 1 (2026-12-26)
  var bw = await qg.p.evaluate(function () { var c = RD.__dev.service().instructor.checklist, k = -1;
    c.proc.steps.forEach(function (st, i) { if (st.accs && /Wait for ΔREF, beside the rod drives, to read above/.test((st.do || []).map(function (d) { return d.t; }).join(' '))) k = i; }); c.idx = k;
    RD.__dev.service().handleCommand({ action: 'rod_speed', speed: 'slow' }); /* at another speed the clock stays at 10x (2026-12-25) */ RD.__dev.service().handleCommand({ action: 'set_load_rate', mwe_per_min: 2 }); RD.__dev.service().handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 900 }); return k; });
  await qg.p.waitForTimeout(5000);   // 2500 until 2026-12-24: the page asks for 2 s first, and 10x came at 2465 and 2542 ms (MEASURED)
  var bs = await qg.p.evaluate(function () { return RD.__dev.service().timeAcceleration; });
  ck('QW13 raise power: the wait for the boron before the LOAD press runs at 60x', bw >= 0 && bs === 60, 'step ' + (bw + 1) + ', ' + bs + 'x');
  await qg.c.close();

  // ---- QW16: THE PAIR LINE, THE PAIR LANES AND THE ROW-LEVEL OVERTAKEN, moved here 2026-12-12 from verify_tmi_callout.js, which went with the
  // retired pwr_tmi2_incident leg (f197d701 lines 425-580). These features still ship; the callout card did not need them. Not carried over: the
  // `implied_by` draw on the callout card ("Covered by RCP FLOW"), which had one live carrier, the retired leg's step 9 -- no leg authors it now.
  async function qwStart(page, id) {
    await page.evaluate(function (p) {
      var s = RD.__dev.service(); s.attentionStops = false;
      var b = document.createElement('button'); b.setAttribute('data-ckl-start', p); document.body.appendChild(b); b.click(); b.remove();
    }, id);
    await page.waitForFunction(function (p) { var c = RD.__dev.service().instructor.checklist; return !!(c && c.proc && c.proc.id === p); }, id, { timeout: 15000 });
    await page.waitForTimeout(800);
  }
  async function qwJump(page, i) {
    await page.evaluate(function (k) {
      var sv = RD.__dev.service(), c = sv.instructor.checklist;
      c.idx = k; c.paused = false; c.awaitingAck = false;
      if (!sv.running) sv.start();
      for (var j = 0; j < c.done.length; j++) c.done[j] = j < k;
    }, i);
    await page.waitForTimeout(900);
  }
  var QG = await session({ width: 1366, height: 768 });
  var qgOther = await QG.page.evaluate(function () {
    return (RD.MANUAL_PROCEDURES.pwr2 || []).filter(function (p) { return p.from === 'hot_full_power' && p.steps.length > 2; }).map(function (p) { return p.id; })[0];
  });
  await QG.page.evaluate(function (id) {
    RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps[1].pair = ['tavg', 'tavg_tref_dev'];
    delete RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps[1].do;   // the pair line belongs to the old form of a step: a short step (`do`, 2026-12-24) has none
  }, qgOther);
  await qwStart(QG.page, qgOther);
  await qwJump(QG.page, 1);
  await QG.page.evaluate(function () { RD.__dev.service().timeAcceleration = 10; });   // 5 plant-s of history for a direction
  await QG.page.waitForTimeout(2500);
  var qgp = await QG.page.evaluate(function () {
    var e = document.querySelector('#cklRun [data-ckl-pair]');
    return { txt: e ? e.textContent : null, shown: !!(e && e.getClientRects().length) };
  });
  ck('QW16 side panel: a step with pair [tavg, tavg_tref_dev] draws ONE line under the active step, two chart-series labels, each with a direction',
     qgp.shown && /^AVG COOLANT TEMPERATURE .+ {2}\| {2}\u0394REF .+$/.test(qgp.txt || '') && ((qgp.txt || '').match(/rising|falling|steady/g) || []).length === 2, JSON.stringify(qgp));
  var qgd = await QG.page.evaluate(function () {
    function snap(t, tv, dv) { return { metadata: { sim_time: t }, instruments: { tavg: tv, tavg_tref_dev: dv }, true_state: { tavg_c: tv, tref_c: tv - dv, plant_mode: 1 }, control_state: {} }; }
    var P = ['tavg', 'tavg_tref_dev'], out = {};
    function run(key, a, b) { RD.CklPairRow(snap(0, a[0], a[1]), key, P); return RD.CklPairRow(snap(10, b[0], b[1]), key, P); }
    out.up = run('g-up', [300, 0], [305, 3]); out.flat = run('g-flat', [300, 0], [300, 0]); out.down = run('g-dn', [310, 3], [300, 0]);
    RD.CklPairRow(snap(0, 300, 0), 'g-chg', P); RD.CklPairRow(snap(10, 305, 3), 'g-chg', P);
    out.fresh = RD.CklPairRow(snap(11, 305, 3), 'g-chg2', P);      // a new key (step change) starts from nothing
    RD.CklPairRow(snap(0, 300, 0), 'g-rw', P); RD.CklPairRow(snap(10, 305, 3), 'g-rw', P);
    out.rew = RD.CklPairRow(snap(2, 305, 3), 'g-rw', P);           // the clock went back inside the step
    var ts = { metadata: { sim_time: 5 }, instruments: { pzr_level: 50.4 }, true_state: { core_inventory_pct: 80.2 }, control_state: {} };
    out.t1 = RD.CklPairRow(ts, 'g-t1', true); out.t2 = RD.CklPairRow(ts, 'g-t2');
    return out;
  });
  var qdirs = function (t) { return ((t || '').match(/rising|falling|steady/g) || []).join(','); };
  ck('QW16 direction words follow the trailing change: rising / steady / falling for a +5 / 0 / -10 degC move over 10 s',
     qdirs(qgd.up) === 'rising,rising' && qdirs(qgd.flat) === 'steady,steady' && qdirs(qgd.down) === 'falling,falling', JSON.stringify([qgd.up, qgd.flat, qgd.down]));
  ck('QW16 the pair clears on a step change (new key: no direction on a lone sample) and on a rewind (clock goes back)',
     qdirs(qgd.fresh) === '' && qdirs(qgd.rew) === '', JSON.stringify([qgd.fresh, qgd.rew]));
  ck('QW16 pair: true is unchanged byte for byte (PRESSURIZER LEVEL | RCS INVENTORY), with or without the spec argument',
     qgd.t1 === 'PRESSURIZER LEVEL 50 %  |  RCS INVENTORY 80 %' && qgd.t2 === qgd.t1, JSON.stringify([qgd.t1, qgd.t2]));
  /* THE GRADED SIDE (heatup step 11 review): the pair row reads the SUBCOOLING MARGIN INSTRUMENT the step's `moves` row grades (149 F pegged),
   * not the true 297 F, even with the channel set to physics; CONTROL: the same snapshot without the step prints the truth. */
  var qgh = await QG.page.evaluate(function () {
    var st = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_heatup'; })[0].steps[9];
    var sn = { metadata: { sim_time: 5, plant_id: 'pwr2' }, instruments: { tavg: 98.9, subcooling_margin: 83 },
               true_state: { tavg_c: 98.9, subcooling_c: 165 }, control_state: {} };
    var on = RD.__dev.chart().series.indexOf('subcool') >= 0; RD.__dev.setSeries('subcool', on, 'phys');   // the player's own pick (the default is the instrument since 2026-12-23)
    var out = { pair: st.pair, row: RD.CklPairRow(sn, 'g-h11', st.pair, st), ctl: RD.CklPairRow(sn, 'g-h11c', st.pair) };
    RD.__dev.setSeries('subcool', on, 'ind'); return out;
  });
  ck('QW16 heatup step 10: the pair row reads the SUBCOOLING MARGIN instrument its moves row grades (149 \u00B0F pegged), not the true 297 \u00B0F',
     /^AVG COOLANT TEMPERATURE 210\u00B0F {2}\| {2}SUBCOOLING MARGIN 149\u00B0F$/.test(qgh.row || '') && /SUBCOOLING MARGIN 297\u00B0F/.test(qgh.ctl || ''), JSON.stringify(qgh));
  /* THE DIRECTION SPAN: a `moves`-graded series is read over that row's own window, any other over 60 plant-s. */
  var qgs = await QG.page.evaluate(function () {
    var lp = { accs: [{ p: 'power_pct', op: 'moves', dir: 'down', v: 3, window: 60, with: { p: 'tavg_c', dir: 'up', v: 0.278 } }], pair: ['power', 'tavg'] };   /* Lower Power 2's relation row until 2026-12-28; at 2 MW a minute the water hardly warms, and the row pairs power with Output */
    function sn(t, pw, tv, sp) { return { metadata: { sim_time: t, plant_id: 'pwr2' }, instruments: { power_range: pw, tavg: tv, steam_pressure: sp },
      true_state: { power_pct: pw, tavg_c: tv, steam_pressure_mpa: sp }, control_state: {} }; }
    RD.CklPairRow(sn(0, 99.6, 304.5, 6.9), 'g-lp2', lp.pair, lp); RD.CklPairRow(sn(30, 97.0, 305.7, 6.9), 'g-lp2', lp.pair, lp);
    var a = RD.CklPairRow(sn(60, 94.3, 305.4, 6.9), 'g-lp2', lp.pair, lp);
    var cst = { accs: [{ p: 'steam_pressure_mpa', op: 'moves', dir: 'down', v: 0.1034, window: 600, with: { p: 'tavg_c', dir: 'down', v: 2.778 } }] };
    var P = ['steam_p', 'tavg'], b = null, c = null, t;
    for (t = 0; t <= 650; t += 50) b = RD.CklPairRow(sn(t, 0, 290 - 2.778 * t / 600, 6.9 - 0.1034 * t / 600), 'g-tail', P, cst);
    for (t = 0; t <= 650; t += 50) c = RD.CklPairRow(sn(t, 0, 290 - 2.778 * t / 600, 6.9 - 0.1034 * t / 600), 'g-tailc', P);
    return { pair: lp.pair, a: a, b: b, c: c };
  });
  ck('QW16 pair direction over the graded window: a power-down, water-up row reads AVG COOLANT TEMPERATURE "rising" beside its tick (not the last-30 s "falling")',
     /AVG COOLANT TEMPERATURE \S+ rising$/.test(qgs.a || '') && /^REACTOR POWER \S+ falling/.test(qgs.a || ''), JSON.stringify([qgs.pair, qgs.a]));
  ck('QW16 pair direction on a slow tail (SG PRESS -15 psi / 600 s at 600x): "falling" over the graded 600 s; the ungraded 60 s control reads "steady"',
     /^SG PRESS \S+ \S+ falling/.test(qgs.b || '') && /^SG PRESS \S+ \S+ steady/.test(qgs.c || ''), JSON.stringify([qgs.b, qgs.c]));
  await qwJump(QG.page, 0);
  await QG.page.waitForTimeout(900);
  var qgc = await QG.page.evaluate(function () { return !!document.querySelector('#cklRun [data-ckl-pair]'); });
  ck('QW16 the side-panel line is gone when the active step authors no pair (step change)', !qgc, String(qgc));
  await QG.ctx.close();
  /* THE PAIR OWNS THE TOP TWO LANES, whatever order `trend` lists it in (1600x1000, the strip dragged to 176 px so two lanes fit). */
  var QL = await session({ width: 1600, height: 1000 });
  await QL.page.evaluate(function () { document.querySelector('.app.pwr-synoptic').style.setProperty('--bottomrow-h', '176px'); });
  await QL.page.evaluate(function () { RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_lower_power'; })[0].steps[1].trend = ['tavg', 'power', 'dump_valve', 'mwe']; });
  await qwStart(QL.page, 'pwr_lower_power');
  await qwJump(QL.page, 1);
  await QL.page.waitForTimeout(2500);
  var qln = await QL.page.evaluate(function () {
    var lanes = Array.prototype.map.call(document.querySelectorAll('.lane-chrome[data-ser]'), function (e) { return e.getAttribute('data-ser'); });
    return { idx: RD.__dev.service().instructor.checklist.idx, lanes: lanes };
  });
  ck('QW16 chart: a step\'s pair [power, mwe] draws as the TOP TWO traced lanes even when its trend lists it later (1600x1000, two lanes fit)',
     qln.idx === 1 && qln.lanes.length >= 2 && qln.lanes.length < 4 && qln.lanes[0] === 'power' && qln.lanes[1] === 'mwe', JSON.stringify(qln));
  await QL.ctx.close();
  /* A ROW STOOD DOWN BY ITS OWN ROW-LEVEL `overtaken` (raise power 2; 4 of the old card, by its `moves` row, until 2026-12-24) draws as overtaken on the side card -- the arrow and the authored condition.
   * Picked by op 'moves' (2026-12-14, rc25): row 5 gave 4a a dREF reading with an overtaken too, so "the first dREF row with an
   * overtaken" became 4a while the check reads 4d's text -- MEASURED red (4d drawn plain), a stale fixture, not the plant. */
  var QO = await session({ width: 1366, height: 768 });
  await qwStart(QO.page, 'pwr_raise_power');
  await QO.page.evaluate(function () {
    /* the two rows before it are read live: RATE 2 and BORON 900 are typed */
    RD.__dev.service().handleCommand({ action: 'set_load_rate', mwe_per_min: 2 }); RD.__dev.service().handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 900 });
    var st = RD.__dev.service().instructor.checklist.proc.steps[1];
    var e = st.accs[st.accs.findIndex(function (x) { return x && x.p === 'tavg_tref_dev_c' && x.overtaken; })];
    e.v = 99; e.overtaken.v = -99;
    /* the rows before it are on the board (they must be true now) */
    [{ action: 'rod_speed', speed: 'slow' }, { action: 'set_load_rate', mwe_per_min: 2 }, { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 900 }].forEach(function (c) { RD.__dev.service().handleCommand(c); });
  });
  await qwJump(QO.page, 1);
  /* the rows before it ticked, as they are when a player reaches it: a short step draws four ticks at most, the open ones first (2026-12-24) */
  await QO.page.evaluate(function () { var c = RD.__dev.service().instructor.checklist, st = c.proc.steps[1], ix = st.accs.findIndex(function (x) { return x && x.p === 'tavg_tref_dev_c' && x.overtaken; });
    c.accsState = st.accs.map(function (e, i) { return { streak: 0, met: i < ix, obs: null, graded_by: null, bag: null, implied: false, overtaken: false, otStreak: 0, voided: null }; }); });
  await QO.page.waitForTimeout(1500);
  var qot = await QO.page.evaluate(function () {
    var c = RD.__dev.service().instructor.checklist;
    var ix = c.proc.steps[1].accs.findIndex(function (x) { return x && x.p === 'tavg_tref_dev_c' && x.overtaken; });
    var acc = (RD.__dev.service()._assembleWithInstructor().instructor.checklist.accs || [])[ix] || {};
    var rows = [].map.call(document.querySelectorAll('#cklRun .ckl-do > li'), function (x) { return x.className + ' ' + x.textContent.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-'); });   // the card keeps a number and its unit together; the check is its action's own since 2026-12-26
    return { idx: c.idx, ot: !!acc.overtaken, rows: rows };
  });
  var qorow = qot.rows.filter(function (t) { return /Skipped:/.test(t); })[0] || '';
  ck('QW16 raise power 2: an action whose check was stood down by its own overtaken names the condition ("Skipped: LOAD was already raised"), on that action only',
     qot.idx === 1 && qot.ot && /\u0394REF/.test(qorow) && /Skipped: LOAD was already raised\.$/.test(qorow) &&
     qot.rows.filter(function (t) { return /Skipped:/.test(t); }).length === 1, JSON.stringify({ idx: qot.idx, ot: qot.ot, row: qorow, rows: qot.rows }));
  await QO.ctx.close();

  /* QW17: BORON STATUS and its longest words share no pixel and stay on the card (2026-12-23: "DILUTING 749→" ran 15 to 28 px into the caption, in rc32). */
  for (const nb7 of [false, true]) for (const qv of [[1600, 1000], [1366, 768]]) {
    var qp = await browser.newPage({ viewport: { width: qv[0], height: qv[1] } }); await qp.goto(BASE + (nb7 ? '&board=new' : '')); await qp.waitForFunction(function () { return window.RD && RD.PwrBoard && RD.PwrBoard.lastSnapshot && RD.PwrBoard.lastSnapshot(); });
    if (await qp.isVisible('#missionOverlay')) await qp.click('#missionClose');
    /* the new board (2026-12-27): the word stands under the title BORON in its card, without the ppm still to come. INJECTION: the word at 2.2 times its size -> red */
    if (nb7) await require('./card_tabs').reach(qp, 'ims3wy5oym4');
    var qb = await qp.evaluate(async function (nb) {
      var v = RD.__dev.service(), out = []; v.stop();
      function T(e) { var g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); } function I(id) { return document.querySelector('[data-item="' + id + '"]'); }
      for (var d of [[-1, 749], [1, 1249]]) {
        var sn = JSON.parse(JSON.stringify(v.assembleSnapshot())); sn.control_state.boron_adjust = d[0]; sn.automation.channels.find(function (x) { return x.id === 'boron_conc'; }).dose_remaining = d[1]; v._broadcast(sn);
        for (var w = 0; w < 250 && RD.PwrBoard.lastSnapshot() !== sn; w++) await new Promise(function (r) { setTimeout(r, 40); });
        await new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
        var card = nb ? I('ims3wy5oym4').closest('.pp-box') : I('imrmtlyf64y'), a = T(nb ? card.querySelector('.bd-box-title') : I('ims3wxqn8e2')), z = T(I('ims3wy5oym4')), c = card.getBoundingClientRect();
        out.push({ title: nb ? card.querySelector('.bd-box-title').textContent : '', t: I('ims3wy5oym4').textContent.trim(), over: Math.min(a.right - z.left, a.bottom - z.top - (nb ? (a.height + z.height) * 0.15 : 0)) /* the letters: a capital fills 0.73 of 1.21 em, and since 2026-12-28 the word stands on a line of its own under the title */, out: Math.max(z.bottom - c.bottom, z.right - c.right, c.left - z.left) });
      }
      return out; }, nb7);
    if (nb7) ck('QW17 the boron word, DILUTING and BORATING, clears the title BORON and stays in its box at ' + qv.join('x') + ', new board',
       qb.length === 2 && qb.every(function (x) { return x.title === 'BORON' && /^(DILUTING ?DILUTING: stronger|BORATING ?ADDING: weaker) reaction$/.test(x.t) /* the plant's word, not drawn, and the card's */ && x.over <= 1 && x.out <= 0; }), JSON.stringify(qb));
    else ck('QW17 BORON STATUS: "DILUTING 749→" and "BORATING 1249→" clear the caption and stay on the card at ' + qv.join('x'),
       qb.length === 2 && qb.every(function (x) { return /49→$/.test(x.t) && x.over <= 1 && x.out <= 0; }), JSON.stringify(qb));
    await qp.close();
  }

  /* QW18 THE OWNER'S STARTUP PART 3 (2026-12-25): a held WITHDRAW outlasts the 103 % rod stop and the note names the stop; it opens at step 1, no introduction on the step; the finished card's More opens and
   * its first button goes on into Hold Full Power on the same plant. MEASURED before: 0 steps in 20 plant-seconds after the first stop, More drew nothing in Chromium and WebKit */
  var pg = await browser.newPage({ viewport: { width: 1863, height: 998 } }); await pg.goto(BASE); await pg.waitForFunction(function () { return window.RD && RD.PwrBoard && RD.PwrBoard.lastSnapshot && RD.PwrBoard.lastSnapshot(); });
  await pg.evaluate(function () { var m = document.getElementById('missionOverlay'); if (m) m.hidden = true; var s = RD.__dev.service(); if (!s.running) s.start(); s.handleCommand({ action: 'set_speed', value: 5 }); });
  var wb = await pg.locator('.bd-btn', { hasText: 'WITHDRAW' }).first().boundingBox(), st8 = function () { return pg.evaluate(function () { var e = RD.__dev.service().engine.eng, n = document.getElementById('bdRodStop'); return { r: e.rodSteps, stop: !!e._rodStopSig, note: n && !n.hidden ? n.textContent : '' }; }); };
  await pg.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2); await pg.mouse.down();
  var at8 = null, note8 = '', end8 = null; for (var k8 = 0; k8 < 80; k8++) { await pg.waitForTimeout(100); var q8 = await st8(); if (q8.stop && at8 === null) at8 = q8.r; note8 = note8 || q8.note; end8 = q8.r; if (at8 !== null && end8 > at8 + 2 && note8) break; }
  /* play-test 2026-12-26: above the button the note covered SCRAM. INJECTION: the note put back above the button -> covers SCRAM */
  var cov8 = await pg.evaluate(function () { var n = document.getElementById('bdRodStop'), r = n.getBoundingClientRect(), hit = function (d) { return [].filter.call(document.querySelectorAll('.bd-tile button, .bd-num-frame'), function (e) { var c = e.getBoundingClientRect(); return c.width && c.left < r.right && c.right > r.left && c.top + d < r.bottom && c.bottom + d > r.top; }).map(function (e) { return e.textContent.trim(); }); },
      w = [].filter.call(document.querySelectorAll('.bd-btn'), function (e) { return /WITHDRAW/.test(e.textContent); })[0].getBoundingClientRect(), now = n.hidden ? ['hidden'] : hit(0); r = { left: w.left, right: w.left + r.width, top: w.top - 4 - r.height, bottom: w.top - 4 }; return { now: now, before: hit(0) }; });
  await pg.mouse.up(); ck('QW18a WITHDRAW held at 5x goes on after the 103 % rod stop, and the note at the button names it', at8 !== null && end8 > at8 + 2 && note8 === 'Rod stop at 103 % power. Keep holding.', JSON.stringify([at8, end8, note8]));
  ck('QW18f the rod stop note covers no button, and above the button it covered SCRAM', !cov8.now.length && /SCRAM/.test(cov8.before.join()), JSON.stringify(cov8));
  /* the same stop with the bank at the end of its travel: "Keep holding" was wrong there (play-test 2026-12-26). INJECTION: the condition in rodStopWhy set to false -> red */
  await pg.evaluate(function () { var e = RD.__dev.service().engine.eng; e.rodSteps = e.rodTarget = RD.pwr2.kinetics.RODS.max_steps; }); await pg.waitForTimeout(400); await pg.mouse.down(); note8 = '';
  for (k8 = 0; k8 < 40 && !note8; k8++) { await pg.waitForTimeout(100); q8 = await st8(); note8 = q8.note; } await pg.mouse.up(); ck('QW18e at the top of the travel the note says the rods are all the way out', note8 === 'The rods are all the way out.', JSON.stringify([q8.r, q8.stop, note8]));
  await pg.evaluate(function () { var b = document.createElement('button'); b.setAttribute('data-ckl-start', 'pwr_raise_power'); document.body.appendChild(b); b.click(); b.remove(); }); await pg.waitForTimeout(600);
  var in8 = await pg.evaluate(function () { var c = RD.__dev.service().instructor.checklist; return [c.procedure_id, c.idx, document.querySelectorAll('.ckl-intro').length, document.getElementById('cklRun').textContent.indexOf('In this walkthrough')]; });   // the introduction is on the menu's card since 2026-12-26: verify_walkthrough_menu_ui.js
  ck('QW18b the walkthrough opens at step 1, with no introduction on the step', in8.join() === 'pwr_raise_power,0,0,-1', in8.join());
  await pg.evaluate(async function () { var s = RD.__dev.service(), c = s.instructor.checklist; for (var i = 0; i < 40 && !s.instructor.checklist.complete; i++) { s.handleCommand({ action: 'checklist_check', index: c.idx }); await new Promise(function (r) { setTimeout(r, 150); }); } });
  await pg.waitForTimeout(700); var m8 = [await pg.locator('#cklRun .ckl-why-body').count()]; for (var j8 = 0; j8 < 2; j8++) { await pg.click('#cklRun .ckl-why-tog', { timeout: 5000 }); await pg.waitForTimeout(500); m8.push(await pg.locator('#cklRun .ckl-why-body').count()); }
  ck('QW18c More on the finished card is open, shuts and opens', m8.join() === '1,0,1', m8.join());
  var t8 = await pg.evaluate(function () { return RD.__dev.service().simTime; }); await pg.click('#cklBtns .ckl-next-main', { timeout: 5000 }); await pg.waitForTimeout(700);
  var n8 = await pg.evaluate(function () { var s = RD.__dev.service(); return { id: s.instructor.checklist.procedure_id, t: s.simTime }; }); ck('QW18d the first button goes on into Hold Full Power, the clock kept', n8.id === 'pwr_hold_power' && n8.t >= t8, JSON.stringify([t8, n8]));
  await pg.close();

  await browser.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(function (e) {
  console.error(e);
  /* CI shows only the TAIL of a failing runner's output, which cut the locator out of a click timeout on rc10/rc11
   * (2026-12-13). Repeat the head of the message, and the last check that passed, as the final lines, and keep a copy in
   * Diagnostic/ (CI uploads that folder). */
  var head = String(e && e.message || e).split('\n').slice(0, 4).join(' | ');
  try { fs.writeFileSync(path.join(ROOT, 'Diagnostic', 'QW_FAIL.txt'), String(e && e.stack || e)); } catch (e2) {}
  console.error('QW FAILED after ' + pass + ' passes: ' + head);
  process.exit(2);
});
