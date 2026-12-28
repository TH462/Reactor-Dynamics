/* THE DEFAULT BOARD, 2026-12-26: play-test findings on that board's captions, cards and valve buttons (the buttons beside the valves, the PRT box, the SG caption, the tile strip).
 * On the new board the texts and machines are measured by verify_card_drawing_ui.js, the panel by verify_card_board_ui.js, the vessel's drawn level by verify_board_check.js. */
/* verify_board_playtest.js — three board items from the owner's playtest of 2026-12-22, read off the rendered page.
 *
 *   4. "The bubbles in the PZR are on top of the level indication obscuring it."
 *   5. "move the SG TEMP gauge to inside the SG without the "SG TEMP" label. Add a SG presure indication inside the SG under the temp."
 *   6. "Need a way to make it clearer that time warp is on."
 *
 *   #950 (2026-12-16): "The diagram itself can be the hot well level gauge." and 2026-12-22 "Yes label the water temp box."
 *
 *   2026-12-22: "adjust them so that the outlet comes out tangently from the casing of the pump" and "Also show the flow inside
 *   the flanges of the pump as well": on all three boards, every pump's pipes meet its flanges and run on into it.
 *
 * Item 4 is graded on PIXELS: heater bubbles are parked on the band's digits and every digit pixel must stay as it was
 * without them. Item 5 perturbs the instrument and the true state separately (Hard Rule 1) and measures the boxes. Item 6
 * reads the frame against the service's own clock through a press, a refusal, a pause, an alarm drop and a scram.
 *
 * Run: node test/verify_board_playtest.js
 *      node test/verify_board_playtest.js --inject=band | truth | label | twin | crowd | relay | button | sticky | cover | simple | plate | cher
 *                       | hwmap | hwtruth | hwband | hwtubes | hwunder | hwarcade | wlabel | wbox
 *                       | mafw | mpol | mvct | mtitle | msurface | mprt
 *                       | pjoin | pseat | pstill | psimple | pmove | parcade
 *   An injection run exits 0 only when the gate CAUGHT it. (NODE_PATH must reach playwright.) */
'use strict';
var path = require('path'), http = require('http'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
var INJ = (process.argv.filter(function (a) { return a.indexOf('--inject=') === 0; })[0] || '').slice(9);
var W = '/ui/diagram/board/pwr_board_wiring.js', A = '/ui/app.js', CD = '/ui/diagram/board/components/comp_condenser.js';
var INJECTS = {
  band:   { file: '/ui/diagram/board/components/comp_pressurizer.js', from: '      heatGlow,\n      h(', to: '      bandG, heatGlow,\n      h(',
            also: ['      bandG,   // over the bubbles', '      // over the bubbles'] },
  truth:  { file: W, from: 'bdSgPress: function (s) { return dP(IN(s).steam_pressure); }', to: 'bdSgPress: function (s) { return dP(s.true_state.steam_pressure_mpa); }' },
  label:  { file: W, from: '    imsgt8z606k: 1,', to: '' },
  twin:   { file: W, from: '    imrr1hecwq7: 1,', to: '', also: ['    bdSgPress: function (s)', '    imrr1hecwq7: function (s) { return dT(satTempC(IN(s).steam_pressure)); },\n    bdSgPress: function (s)'] },
  crowd:  { file: '/ui/diagram/board/components/comp_steam_generator.js', from: 'x: brx + 5, y: brY100 + 23.5', to: 'x: brx + 12, y: brY100 + 6' },
  button: { file: A, from: 'run = !!service.running, rate = service.timeAcceleration || 1,', to: 'run = !!service.running, rate = window.__pressed || 1,' },
  sticky: { file: '/ui/warp_frame.js', from: 'if (rate <= 1) { if (now && !easing) ease(); return; }', to: 'if (rate <= 1) return;' },
  cover:  { file: '/ui/shell.css', from: 'padding: 0 16px; height: 16px; line-height: 16px;\n  background: #73828f', to: 'padding: 0 16px; height: 60px; line-height: 60px;\n  background: #73828f' },
  relay:  { file: '/ui/diagram/board/components/comp_steam_generator.js', from: 'rebuildConns(); relayText(brEls);', to: 'rebuildConns();' },
  advtext: { file: W, from: "stood in the MSIV's outline */, left: 1172", to: "stood in the MSIV's outline */, left: 1158" },
  sfmark:  { file: W, from: 'SAFETY_MARK_T = 226', to: 'SAFETY_MARK_T = 238' },
  advplume: { file: '/ui/diagram/board/components/comp_atmospheric_dump.js', from: 'var far = 34 + 60 * f, half = 9 + 17 * f,', to: 'f = 1; var far = 94, half = 26,' },
  rodcard:  { file: W, from: "card(530, 190, 255, 218, 'P')", to: "card(530, 190, 255, 225, 'P')" },
  vkcover:  { file: W, from: 'left: 1148, top: 407', to: 'left: 1148, top: 396' },
  vkpump:   { file: W, from: 'left: 1148, top: 407', to: 'left: 1148, top: 460' },   // the AFW button down onto its pumps
  vkring:   { file: '/ui/diagram/board/pwr_board.js', from: 'stepKeyRing(id, want[id]);', to: '' },
  vkadv:    { file: W, from: "captionSide: 'r'", to: "captionSide: ''" },
  vksize:   { file: '/ui/diagram/board/pwr_board.css', from: '{ letter-spacing: 0; padding: 0; font-weight: 600;', to: '{ padding: 0; font-weight: 600;' },
  advwide: { file: '/ui/diagram/board/components/comp_atmospheric_dump.js', from: 'var far = 34 + 60 * f,', to: 'var far = 34 + 200 * f,' },
  plate:  { file: W, from: 'readingPlate: true', to: 'readingPlate: false' },
  cavpose: { file: '/ui/diagram/board/std_pipe.js', from: ' + 2 * Math.ceil(Math.max(0, -r.delay) / r.dur)', to: '' },
  valve:  { file: W, from: "caption: 'DUMP', left: 1252", to: "caption: 'DUMP', left: 1235" },
  clear:  { file: '/ui/diagram/board/components/comp_steam_generator.js', from: 'fillOpacity: 0.7', to: 'fillOpacity: 1' },
  cher:   { file: '/ui/diagram/board/components/comp_reactor_vessel.js', from: "R.cherG.setAttribute('opacity', String(Math.min(1, amt)));", to: "R.cherG.setAttribute('opacity', '0.02');" },
  hwmap:    { file: CD, from: 'var levelY = levelYOf(level);', to: 'var levelY = 354 - (level / 100) * 150;' },
  hwtruth:  { file: W, from: 'hotwellLevel: IN(s).hotwell_level,', to: 'hotwellLevel: s.true_state.hotwell_level_pct,' },
  hwband:   { file: W, from: "normLo: liveAlarmSp('hotwell_lvl_lo')", to: 'normLo: 40' },
  hwtubes:  { file: CD, from: 'var radii = [7.5, 17, 26.5];', to: 'var radii = [15, 26, 37];' },
  hwunder:  { file: CD, from: '    C.push(scaleG);', to: '    C.splice(1, 0, scaleG);' },
  hwarcade: { file: '/ui/diagram/board/pwr_arcade_board.js', from: 'hotwellLevel: 50,', to: 'hotwellLevel: 50, normLo: 43.75, normHi: 58.33,' },
  pjoin:   { file: '/ui/diagram/board/pwr_board.js', from: 'rec.joins.push({ inst: inst', to: 'if (!/suction|discharge/.test(key)) rec.joins.push({ inst: inst' },
  pseat:   { file: '/ui/diagram/board/components/comp_pump.js', from: 'j.atEnd ? j.len - N.over : N.over - N.len', to: '0' },
  pstill:  { file: '/ui/diagram/board/std_pipe.js', from: "s.moving ? 'running' : 'paused'", to: "'running'" },
  psimple: { file: '/ui/diagram/board/pwr_simple_board.js', from: 'if (!inst || !inst.joinPipe) return;', to: 'return;' },
  pmove:   { file: W, from: 'left: 1215, top: 445', to: 'left: 1215, top: 447' },
  parcade: { file: '/ui/diagram/board/pwr_arcade_board.js', from: 'it.left = 1287', to: 'it.left = 1284' },
  wlabel:   { file: W, from: "text: 'WATER TEMP'", to: "text: ''" },
  wbox:     { file: W, from: 'ims3v42jghn: { props: { top: 753 } }', to: 'ims3v42jghn: { props: { top: 740 } }' },
  mafw:     { file: W, from: "imrmsu1bl4r: read(1199, 572, 'r', 13, { unitSlot: 19 })", to: "imrmsu1bl4r: read(1187, 572, 'r', 14, { unitSlot: 19 })" },   // the old crowding: "1204 psi" over DISCG
  mpol:     { file: W, from: "imrqrnzbm6h: mix(small(1275, 564, 11), { anchor: 'c' }), imrqro8k68f: mix(small(1275, 575, 11), { anchor: 'c' })", to: 'imrqrnzbm6h: small(1208, 574, 11), imrqro8k68f: small(1285, 574, 11)' },
  mvct:     { file: W, from: "imsgti1p0rm: read(1014, 711, 'r', 12, { unitSlot: 18 })", to: "imsgti1p0rm: read(1004, 711, 'r', 14, { unitSlot: 26 })" },
  mtitle:   { file: '/ui/diagram/board/components/comp_plant_machines.js', from: 'T.title(x + 6, 15.5, 10,', to: 'T.title(x + 6, 24, 10,' },
  msurface: { file: '/ui/diagram/board/components/comp_plant_machines.js', from: "T.title(6, 28, 11, '0.04em')", to: 'T.title(6, 28)' },
  mprt:     { file: W, from: 'left: PRT_LEFT + 54, top: PRT_TOP + 39', to: 'left: PRT_LEFT + 30, top: PRT_TOP - 20' },
  simple: { file: '/ui/shell.css', from: 'padding: 0 16px; height: 16px; line-height: 16px;\n  background: #73828f', to: 'padding: 0 16px; height: 20px; line-height: 20px;\n  background: #73828f' }
};
var J = INJ ? INJECTS[INJ] : null;
if (INJ && (!J || fs.readFileSync(path.join(ROOT, J.file), 'utf8').indexOf(J.from) < 0)) { console.error('--inject=' + INJ + ': unknown, or its anchor is gone. Re-point it.'); process.exit(2); }
var nPass = 0, nFail = 0;
function ck(name, ok, note) { if (ok) nPass++; else nFail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  — ' + note : '')); }
var MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
function serve() {
  return new Promise(function (res) {
    var s = http.createServer(function (q, r) {
      var u = decodeURIComponent(q.url.split('?')[0]), fp = path.join(ROOT, u);
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      if (J && u === J.file) { var t = fs.readFileSync(fp, 'utf8').replace(J.from, J.to); if (J.also) t = t.replace(J.also[0], J.also[1]); r.end(t); return; }
      r.end(fs.readFileSync(fp));
    });
    s.listen(0, '127.0.0.1', function () { res(s); });
  });
}
var TOOLKIT = function () {
  window.__p = {
    svc: function () { return RD.__dev.service(); },
    snap: function () { return JSON.parse(JSON.stringify(RD.PwrBoard.lastSnapshot())); },
    txt: function (id) { var e = document.querySelector('[data-item="' + id + '"]'); return e ? e.textContent.trim() : null; },
    /* THE HOTWELL SCALE, read off the drawing: `put(level)` renders an instrument level (truth held at 80 %) and the water's
     * top edge is placed between the scale's own 0 and 100 ticks. */
    hotwell: function (board) {
      var base = JSON.parse(JSON.stringify(board.lastSnapshot())), k = 0;
      var wr = document.querySelector('[data-role="hotwell-water"]'), g = document.querySelector('[data-role="hotwell-scale"]'), out = { at: {} };
      if (!wr || !g) return { missing: true };
      function put(v) {
        var s = JSON.parse(JSON.stringify(base)); s.metadata.sim_time += 1e4 * ++k;
        s.instruments.hotwell_level = v; s.true_state.hotwell_level_pct = 80; board.render(s);
      }
      function mid(e) { var q = e.getBoundingClientRect(); return (q.top + q.bottom) / 2; }
      function ticks() { var seen = {}; return [].map.call(g.querySelectorAll('[data-pct]'), function (e) { return { pct: +e.getAttribute('data-pct'), y: mid(e) }; }).filter(function (t) { return !seen[t.pct] && (seen[t.pct] = true); })   /* each mark has a dark skin under it, a copy at the same place */ .sort(function (a, b) { return a.pct - b.pct; }); }
      [0, 25, 50, 100].forEach(function (v) {
        put(v); var t = ticks(), q = wr.getBoundingClientRect(), y0 = t[0].y, y1 = t[t.length - 1].y;
        out.at[v] = +(100 * (y0 - q.top) / (y0 - y1)).toFixed(2);
        if (v === 50) {
          out.shown = getComputedStyle(g).display !== 'none';
          out.ends = [t[0].pct, t[t.length - 1].pct]; out.band = [t[1].pct, t[2].pct];
          out.drawnBand = [t[1].y, t[2].y].map(function (y) { return +(100 * (y0 - y) / (y0 - y1)).toFixed(2); });
          var tb = [].map.call(document.querySelectorAll('[data-role="condenser-tube"]'), function (e) { return e.getBoundingClientRect().bottom + 2.75 * e.getScreenCTM().a; });
          out.tubeGap = +(q.top - Math.max.apply(null, tb)).toFixed(2); out.tubes = tb.length;
          out.bandGap = +(t[2].y - Math.max.apply(null, tb)).toFixed(2);
          out.over = !!(wr.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING);
          var w = [].map.call(g.querySelectorAll('text'), function (e) { var b = e.getBoundingClientRect(), pad = b.height * 0.22; return { t: e.textContent, top: b.top + pad, bottom: b.bottom - pad, left: b.left, right: b.right }; }), i, j;
          out.words = w.map(function (x) { return x.t; }).join(' '); out.clash = [];
          for (i = 0; i < w.length; i++) for (j = i + 1; j < w.length; j++) if (w[i].top < w[j].bottom && w[j].top < w[i].bottom) out.clash.push(w[i].t + '/' + w[j].t);
          var vac = document.querySelector('.pwr-board-stage [data-item="imrqzuhzre3"]');
          if (vac) { var vq = vac.getBoundingClientRect(), gq = g.getBoundingClientRect(); out.vacClear = +(gq.top - vq.bottom).toFixed(1); }
        }
      });
      put(50);
      var hb = RD.pwr2.condenser.hotwellBand(), al = {};
      (RD.PWR_CONTROL.protection.alarms || []).forEach(function (a) { if (/^hotwell_lvl/.test(a.id)) al[a.id] = a.setpoint; });
      out.want = [al.hotwell_lvl_lo, al.hotwell_lvl_hi]; out.engine = [hb.low_pct, hb.high_pct];
      return out;
    },
    frame: function () {
      var f = document.getElementById('warpFrame'), t = document.getElementById('warpTab'), s = window.__p.svc(), hit = [];
      var r = t.getBoundingClientRect(), cs = getComputedStyle(f), on = cs.display !== 'none', strip = f.querySelector('.wf-t'), bw = strip.getBoundingClientRect().height,
        fr = f.getBoundingClientRect(),   /* a strip is drawn longer than the frame and clipped by it */
        strips = [].map.call(f.querySelectorAll('i'), function (i) { var c = i.getBoundingClientRect(); return { left: Math.max(c.left, fr.left), right: Math.min(c.right, fr.right), top: Math.max(c.top, fr.top), bottom: Math.min(c.bottom, fr.bottom) }; }), br = document.getElementById('viewArea').getBoundingClientRect();
      if (on) [].forEach.call(document.querySelectorAll('[data-item], button, input, .alarm-tile, #clock, #ffRate'), function (e) {
        var q = e.getBoundingClientRect(); if (!q.width || !q.height || e.closest('#warpTab')) return;
        if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) hit.push('tab/' + (e.getAttribute('data-item') || e.id || e.className));
        /* the frame goes round the plant diagram (owner, 2026-12-23), not the window: a hit is a part under one of its four strips */
        if (strips.some(function (b) { return q.left < b.right - 0.5 && q.right > b.left + 0.5 && q.top < b.bottom - 0.5 && q.bottom > b.top + 0.5; })) hit.push('edge/' + (e.getAttribute('data-item') || e.id || e.className));
      });
      return { on: on, text: document.getElementById('warpTabText').textContent, rate: s.timeAcceleration, running: s.running, hit: hit, anim: cs.animationName + '/' + getComputedStyle(strip).animationName,
        pe: cs.pointerEvents, w: bw, wide: strips.length === 4 && fr.left <= br.left && fr.right >= br.right && fr.top <= br.top && fr.bottom >= br.bottom && fr.right < innerWidth - 100 };
    }
  };
};
/* THE PUMP JOINTS, read off the drawing. For each neck: the pipe that ends at its flange (nearest pipe end), in the neck's own px:
 * how far off it ends, how far the pipe leans, both colours, both dash colours, the step in the dash pattern at the flange, which
 * way the dashes run, and whether they move. The two patterns are read in one task, so the clock cannot move between them. */
var JOINTS = function () {
  var pipes = [].filter.call(document.querySelectorAll('polyline'), function (e) { return e.getAttribute('stroke-dasharray') && !e.closest('[data-port]') && !e.hasAttribute('data-neck'); });
  function dev(e, p) { var m = e.getScreenCTM(); return [p[0] * m.a + p[1] * m.c + m.e, p[0] * m.b + p[1] * m.d + m.f]; }
  function pts(e) { return e.getAttribute('points').trim().split(/ +/).map(function (q) { return q.split(',').map(Number); }); }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function sum(p) { var n = 0; for (var i = 1; i < p.length; i++) n += dist(p[i], p[i - 1]); return n; }
  return [].map.call(document.querySelectorAll('[data-neck]'), function (nk) {
    var id = nk.getAttribute('data-neck'), svg = nk.closest('svg'), port = svg.querySelector('[data-port="' + id + '"]'), c = [+port.getAttribute('cx'), +port.getAttribute('cy')], at = dev(port, c), k = nk.getScreenCTM().a, best = null;
    pipes.forEach(function (e) {
      if (e.closest('svg') === svg || (e.closest('[data-item]'))) return;
      var p = pts(e), a = dist(dev(e, p[0]), at) / k, b = dist(dev(e, p[p.length - 1]), at) / k;
      if (!best || Math.min(a, b) < best.gap) best = { e: e, p: p, gap: Math.min(a, b), end: b < a };
    });
    if (best && !best.e.previousElementSibling) best = null;
    var out = { id: (nk.closest('[data-item],[data-sb-comp]').getAttribute('data-item') || nk.closest('[data-sb-comp]').getAttribute('data-sb-comp')) + '/' + id };
    if (!best) { out.none = true; return out; }
    var p = best.p, last = best.end ? [p[p.length - 1], p[p.length - 2]] : [p[0], p[1]], dir = port.getAttribute('data-dir'), horiz = dir === 'left' || dir === 'right';
    out.gap = +best.gap.toFixed(2); out.lean = +Math.abs(horiz ? last[0][1] - last[1][1] : last[0][0] - last[1][0]).toFixed(2);
    var g = svg.querySelector('linearGradient[id$="' + (id === 'suction' ? 'In' : 'Out') + '"]'), q = pts(nk), bore = best.e.previousElementSibling;
    out.bore = g.children[1].getAttribute('stop-color') === bore.getAttribute('stroke'); out.dash = nk.getAttribute('stroke') === best.e.getAttribute('stroke');
    var off = function (e) { var L = e.__dress && e.__dress.n && e.__dress.rows[0]; return L ? +L.el.getAttribute('stroke-dashoffset') : +e.getAttribute('stroke-dashoffset'); }; var d = (off(nk) + dist(q[0], c)) - (off(best.e) + (best.end ? sum(p) : 0)); d = ((d % 50) + 50) % 50; out.step = +Math.min(d, 50 - d).toFixed(2);
    var sg = +nk.getAttribute('data-dash-sign'), v = [(q[1][0] - q[0][0]) * sg, (q[1][1] - q[0][1]) * sg], away = v[0] * c[0] + v[1] * c[1];
    out.into = (away < 0) === (id === 'suction');
    out.moving = nk.style.animationPlayState !== 'paused'; out.pipeMoving = best.e.style.animationPlayState !== 'paused'; var marks = function (e) { var D = e.__dress, L = D && D.rows[0]; return L ? [D.n, L.el.getAttribute('stroke'), L.el.getAttribute('stroke-width'), L.el.getAttribute('stroke-opacity')].join() : 'none'; }; out.op = [marks(nk), marks(best.e)];
    return out;
  });
};
/* the band is typed nowhere here: the plant's alarm rows and pwr2_condenser's hotwellBand() are what it must equal */
function gradeHotwell(at, h, full) {
  if (h.missing) { ck(at + 'the hotwell scale is on the condenser', false, 'not drawn'); return; }
  ck(at + 'the drawn water surface reads the instrument on the scale at 0, 25, 50 and 100 % (truth held at 80 %)',
    h.shown && h.ends.join() === '0,100' && [0, 25, 50, 100].every(function (v) { return Math.abs(h.at[v] - v) <= 1.5; }), JSON.stringify([h.at, h.ends]));
  ck(at + 'the NORM bracket sits at the HOTWELL LVL LO and HI setpoints, which are the engine\'s own band',
    [0, 1].every(function (i) { return h.want[i] > 0 && h.band[i] === h.want[i] && Math.abs(h.engine[i] - h.want[i]) < 0.01 && Math.abs(h.drawnBand[i] - h.want[i]) <= 1.5; }), JSON.stringify([h.band, h.want, h.engine, h.drawnBand]));
  ck(at + 'the tubes are clear of the water at normal level and of the whole normal band', h.tubes === 3 && h.tubeGap >= 3 && h.bandGap >= 1, JSON.stringify([h.tubes, h.tubeGap, h.bandGap]));
  ck(at + 'the scale is drawn over the water, its words apart' + (full ? ', below the vacuum reading' : ''), h.over && !h.clash.length && h.words === '100 58 44 0' && (!full || h.vacClear >= 1), JSON.stringify([h.over, h.words, h.clash, h.vacClear]));
}
/* THE MACHINES' READINGS (#972, owner 2026-12-23): each reading at the widest text its plant can send, against every caption, title,
 * unit and reading on the board, by the INK of the letters (a line box is taller than its letters). In page px / board scale. Sideways
 * 3 px: CI's Linux face is wider and taller than the Mac's. Digits: four on every pressure and on the two safety flows; three on the
 * charging-side flows (26 gpm is the pumps' most, pwr2_cvcs.js) and on the relief tank (its disc bursts at 100 psig). */
var WIDEST = {
  'AFW Pumps': { imrmstovyli: ['8888'], imrmsu1bl4r: ['8888'] },
  'Refueling Water Tank': { ims3w1cb6jc: ['8888'], ims3w1lj7n6: ['8888'], ims3w61jjbi: ['STANDBY', 'BLOCKED', 'NOT AUTO', 'NO AUTO', 'NO POWER'] },
  'Volume Control Tank': { imsgti1p0rm: ['888'], imsgti0gnpf: ['888'], bdSealInjection: ['888'] },
  'Accumulator': { imrppyp0wfo: ['8888'], imrpq0n2ujv: ['100'], imrppztrng1: ['INJECTING', 'ISOLATED'] },
  'Condensate Polisher': { imrqrouhrdr: ['IN SERVICE', 'STANDBY', 'FAILED'] },
  'Relief Tank': { bdPrtPress: ['888'] }
};
var MACHINE_TEXT = function (W) {
  var stage = document.querySelector('.pwr-board-stage'), S = stage.getBoundingClientRect(), k = new DOMMatrix(getComputedStyle(stage).transform).a, cx = document.createElement('canvas').getContext('2d'), out = {};
  function ink(n) {
    var t = n.data, a = t.length - t.trimStart().length, g = document.createRange(), cs = getComputedStyle(n.parentElement), w = t.trim(); g.setStart(n, a); g.setEnd(n, a + w.length);
    var q = g.getBoundingClientRect(); if (!q.width || cs.visibility === 'hidden') return null;
    cx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; var m = cx.measureText(w), L = (q.left - S.left) / k, base = (q.top - S.top) / k + m.fontBoundingBoxAscent;
    return { t: w, el: n.parentElement, l: L, r: L + q.width / k - (parseFloat(cs.letterSpacing) || 0), top: base - m.actualBoundingBoxAscent, bot: base + m.actualBoundingBoxDescent };
  }
  function all() {
    var o = [], n, w = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    while ((n = w.nextNode())) if (n.data.trim() && !n.parentElement.closest('svg, style')) { var i = ink(n); if (i) { i.n = n; o.push(i); } }
    return o;
  }
  function near(a, b) { return a.l < b.r + 3 && b.l < a.r + 3 && a.top < b.bot + 1 && b.top < a.bot + 1; }
  // the cards beside the machines: no machine's word within 3 px of one it does not stand on
  var cards = [].filter.call(stage.querySelectorAll('.bd-card'), function (c) { return !c.classList.contains('bd-notched'); }).map(function (c) { var q = c.getBoundingClientRect(); return { l: (q.left - S.left) / k, r: (q.right - S.left) / k, top: (q.top - S.top) / k, bot: (q.bottom - S.top) / k, id: c.getAttribute('data-item') }; });
  Object.keys(W).forEach(function (name) {
    var svg = stage.querySelector(name === 'Relief Tank' ? 'svg[data-relief-tank]' : 'svg[data-machine="' + name + '"]'), bad = [], read = 0; out[name] = { bad: bad };
    if (!svg) { bad.push('no such machine'); return; }
    var tile = svg.closest('[data-item]').getBoundingClientRect(), T = { l: (tile.left - S.left) / k, r: (tile.right - S.left) / k, top: (tile.top - S.top) / k, bot: (tile.bottom - S.top) / k }, face = svg.getAttribute('data-face');
    if (face) T.r = T.l + +face;
    var nodes = Object.keys(W[name]).map(function (id) { var e = stage.querySelector('[data-item="' + id + '"]'); return e && e.firstChild && e.firstChild.nodeType === 3 ? [id, e.firstChild, W[name][id]] : (bad.push(id + ' missing'), null); }).filter(Boolean);
    var was = nodes.map(function (q) { return q[1].data; }), most = Math.max.apply(null, nodes.map(function (q) { return q[2].length; }));
    for (var i = 0; i < most; i++) {
      nodes.forEach(function (q) { q[1].data = q[2][Math.min(i, q[2].length - 1)]; });   // every reading at its widest at once
      var A = all(), mine = A.filter(function (a) { return nodes.some(function (q) { return a.el === q[1].parentElement || a.el.parentElement === q[1].parentElement; }) || (a.l < T.r && a.r > T.l && a.top < T.bot && a.bot > T.top); });
      read = Math.max(read, mine.length);
      mine.forEach(function (a) {
        A.forEach(function (b) { if (a !== b && near(a, b)) bad.push(a.t + ' / ' + b.t + ' ' + Math.max(a.l - b.r, b.l - a.r).toFixed(1) + ' px'); });
        if (face && (a.l < T.l + 3 || a.r > T.r - 3)) bad.push(a.t + ' off the surface: ' + a.l.toFixed(1) + '-' + a.r.toFixed(1) + ' of ' + T.l.toFixed(1) + '-' + T.r.toFixed(1));
        cards.forEach(function (c) { if (a.l < c.r + 3 && a.r > c.l - 3 && a.top < c.bot + 1 && a.bot > c.top - 1) bad.push(a.t + ' by card ' + c.id); });
      });
    }
    nodes.forEach(function (q, j) { q[1].data = was[j]; }); out[name].read = read;
  });
  return out;
};

(async function () {
  var server = await serve(), base = 'http://127.0.0.1:' + server.address().port + '/ui/shell.html?engine=pwr2&dev=1';
  var browser = await require('playwright').chromium.launch({ headless: true });
  try {
    for (var vp of [[1600, 1000], [1366, 768]]) {
      var at = vp.join('x') + ': ';
      var ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, reducedMotion: 'reduce' });
      var page = await ctx.newPage(), errs = [];
      page.on('pageerror', function (e) { errs.push(e.message); });
      await page.goto(base); await page.waitForSelector('#mainMenuBtn'); await page.waitForTimeout(800);
      if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');
      await page.evaluate(TOOLKIT);

      /* ---- 0. on a page of its own, the opening window left with Escape (clicking its X lays the text out afresh and hides the fault): the SG level marks are PAINTED where their boxes are. Chrome painted them at the scale they were laid out
       * at, ~16 px low, while every getBoundingClientRect check here passed (2026-12-22). Ink = near-white pixels in the box. */
      var p0 = await ctx.newPage(); await p0.goto(base); await p0.waitForSelector('#mainMenuBtn'); await p0.waitForTimeout(2200);
      await p0.keyboard.press('Escape'); await p0.waitForTimeout(400);
      var ink = [], marks = await p0.evaluate(function () {
        return [].map.call(document.querySelectorAll('[data-sg-nr-bracket] text'), function (e) { var r = e.getBoundingClientRect(); return { t: e.textContent, clip: { x: r.x, y: r.y, width: r.width, height: r.height } }; }); });
      for (var mk of marks) {
        var shotB = (await p0.screenshot({ clip: mk.clip })).toString('base64');
        ink.push([mk.t, await p0.evaluate(async function (b) {
          var i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0);
          var a = x.getImageData(0, 0, c.width, c.height).data, n = 0; for (var k = 0; k < a.length; k += 4) if (a[k] > 140 && a[k + 1] > 160 && a[k + 2] > 170) n++; return n;
        }, shotB)]);
      }
      await p0.close();
      ck(at + 'the steam generator\'s level marks 0, 100 and NR are painted inside their own boxes', ink.length === 3 && ink.every(function (q) { return q[1] >= 5; }), JSON.stringify(ink));

      /* ---- 4. the pressurizer band over the bubbles. Photographed on its own page at 3 device pixels to one: at 1366x768 a digit
       * has as few as 6 solid light pixels in CI's Linux font (run 51177428016), too few to grade. */
      async function heatAndStop(page) {
        await page.evaluate(function () { var s = window.__p.svc(); s.handleCommand({ action: 'set_heater', power_pct: 100 }); s.advanceCycles(5); });
        await page.waitForTimeout(700);
        await page.evaluate(function () { window.__p.svc().pause ? window.__p.svc().pause() : window.__p.svc().stop(); });
        await page.waitForTimeout(300);
      }
      await heatAndStop(page);
      var c4 = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, reducedMotion: 'reduce', deviceScaleFactor: 3 }), p4 = await c4.newPage();
      await p4.goto(base); await p4.waitForSelector('#mainMenuBtn'); await p4.waitForTimeout(800);
      if (await p4.isVisible('#missionOverlay')) await p4.click('#missionClose');
      await p4.evaluate(TOOLKIT); await heatAndStop(p4);
      var clip = await p4.evaluate(function () {
        var v = document.getElementById('pausedVeil'); if (v) v.style.display = 'none';
        var g = document.querySelector('[data-role="pzr-normal"]'), n = g.getBBox(), r = g.getBoundingClientRect();
        var cs = [].filter.call(g.ownerSVGElement.querySelectorAll('circle'), function (c) { return /pzrBubble/.test(c.style.animation); });
        window.__bub = cs;
        cs.forEach(function (c, i) { c.style.animation = 'none'; c.setAttribute('cx', n.x + (i * 11.3) % n.width); c.setAttribute('cy', n.y + (i * 17.7) % n.height); c.style.visibility = 'hidden'; });
        return { n: cs.length, x: r.x, y: r.y, width: r.width, height: r.height };
      });
      var nb = clip.n; delete clip.n;
      var bare = (await p4.screenshot({ clip: clip })).toString('base64');
      await p4.evaluate(function () { window.__bub.forEach(function (c) { c.style.visibility = ''; }); });
      var busy = (await p4.screenshot({ clip: clip })).toString('base64');
      var px = await p4.evaluate(async function (im) {
        async function data(b) { var i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; }
        var a = await data(im[0]), b = await data(im[1]), ink = 0, moved = 0, bub = 0;
        for (var k = 0; k < a.length; k += 4) {
          var d = Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]);
          if (d > 60) bub++;
          if (a[k] > 170 && a[k + 1] > 190 && a[k + 2] > 200) { ink++; if (d > 24) moved++; }   /* a digit's own light pixels */
        }
        return { ink: ink, moved: moved, bub: bub };
      }, [bare, busy]);
      ck(at + 'the pressurizer band\'s digits are untouched by bubbles parked on them, and the bubbles are still drawn',
        nb > 20 && px.ink > 60 && px.moved === 0 && px.bub > 30, nb + ' bubbles, ' + JSON.stringify(px));
      await c4.close();

      /* ---- 5a. what the redrawn vessels PAINT, off the pixels (critic, 2026-12-22): the two SG readings against whatever stands
       * behind them with the water up in the dome, and the Cherenkov glow round the core against zero power. */
      async function pixels(set, boxes) {   // set: [wide level, power %]; boxes: page rects, or [x0, y0, x1, y1] in the vessel's own units
        var clips = await page.evaluate(function (a) {
          var s = JSON.parse(JSON.stringify(window.__p.base5 = window.__p.base5 || window.__p.snap())); s.metadata.sim_time += 2e5 * (window.__p.k5 = (window.__p.k5 || 0) + 1);
          s.instruments.sg_level_wide = a.set[0]; s.instruments.power_range = a.set[1]; s.instruments.steam_flow = 0; RD.PwrBoard.render(s);
          var m = document.querySelector('[data-item="reactorVessel"] svg').getScreenCTM();
          return a.boxes.map(function (b) {
            if (typeof b === 'string') { var g = document.createRange(); g.selectNodeContents(document.querySelector('[data-item="' + b + '"]')); var r = g.getBoundingClientRect(); return { x: r.x - 2, y: r.y, width: r.width + 4, height: r.height, ink: getComputedStyle(document.querySelector('[data-item="' + b + '"]')).color }; }
            var p = new DOMPoint(b[0], b[1]).matrixTransform(m), q = new DOMPoint(b[2], b[3]).matrixTransform(m); return { x: p.x, y: p.y, width: q.x - p.x, height: q.y - p.y };
          });
        }, { set: set, boxes: boxes });
        await page.waitForTimeout(120);
        var shot = (await page.screenshot()).toString('base64');
        return page.evaluate(async function (a) {
          var i = new Image(); i.src = 'data:image/png;base64,' + a.shot; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0);
          function lum(q) { var v = q.map(function (n) { n /= 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
          return a.clips.map(function (k) {
            var d = x.getImageData(Math.round(k.x), Math.round(k.y), Math.max(1, Math.round(k.width)), Math.max(1, Math.round(k.height))), t = [0, 0, 0], n = d.data.length / 4, cs = [], ink = k.ink && lum(k.ink.match(/[\d.]+/g).slice(0, 3).map(Number));
            for (var j = 0; j < d.data.length; j += 4) for (var h = 0; h < 3; h++) t[h] += d.data[j + h] / n;
            /* the ground: a pixel column just outside each end of the text, where the water line would show too */
            if (k.ink) for (var y = 0; y < d.height; y++) [0, d.width - 1].forEach(function (xx) { var o = (y * d.width + xx) * 4, g = lum([d.data[o], d.data[o + 1], d.data[o + 2]]); cs.push((Math.max(ink, g) + 0.05) / (Math.min(ink, g) + 0.05)); });
            return k.ink ? +cs.sort(function (p, q) { return p - q; })[cs.length >> 2].toFixed(2) :   /* the lower quartile: the water line itself may cross the plate now */ t.map(Math.round);
          });
        }, { shot: shot, clips: clips });
      }
      var con = []; for (var wl of [50, 77, 87, 95]) con.push([wl].concat(await pixels([wl, 100], ['imsgt98wjjc', 'bdSgPress'])));
      ck(at + 'SG temperature and pressure keep a contrast of 3.8:1 or better against their ground at wide level 50, 77, 87 and 95 %',
        con.every(function (q) { return q[1] >= 3.8 && q[2] >= 3.8; }), JSON.stringify(con));
      /* the plate lets the level show (owner, 2026-12-22): its ground gets greener when the water stands behind it */
      var PB = await page.evaluate(function () { var r = (document.querySelector('[data-role="sg-plate"]') || document.querySelector('[data-item="bdSgPress"]')).getBoundingClientRect(); return { x: r.x + 4, y: r.y + r.height / 2 - 4, width: r.width * 0.12, height: 8 }; }), gr = [];
      for (var w2 of [50, 95]) { await pixels([w2, 100], []); var g2 = (await page.screenshot({ clip: PB })).toString('base64');
        gr.push(await page.evaluate(async function (b) { var i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0); var d = x.getImageData(0, 0, c.width, c.height).data, t = 0; for (var k = 0; k < d.length; k += 4) t += d[k + 1] - d[k]; return Math.round(4 * t / d.length); }, g2)); }
      ck(at + 'the water level shows through the plate behind the two SG readings', gr[1] - gr[0] >= 25, JSON.stringify(gr));

      /* a valve's percentage at 100 stands on bare board, not on the valve (owner, 2026-12-22) */
      var on = [];
      for (var vid of ['imsgunuyvon', 'imsguptyg16', 'imsgupfprkp']) {
        var vb = await page.evaluate(function (id) {
          var s = JSON.parse(JSON.stringify(window.__p.base5)); s.metadata.sim_time += 7e6; s.instruments.steam_dump_valve = s.instruments.adv_valve = 100; s.instruments.steam_flow = 1; RD.PwrBoard.render(s);
          var e = document.querySelector('[data-item="' + id + '"]'), g = document.createRange(); g.selectNodeContents(e); var r = g.getBoundingClientRect(); window.__t = e.textContent; e.style.opacity = 0;
          return { x: r.x - 1, y: r.y + r.height * 0.2, width: r.width + 2, height: r.height * 0.6 };   /* the glyph band: a tall font's blank leading is not text */
        }, vid);
        await page.waitForTimeout(100); var vs = (await page.screenshot({ clip: vb })).toString('base64');
        on.push([vid].concat(await page.evaluate(async function (a) { document.querySelector('[data-item="' + a.id + '"]').style.opacity = ''; var i = new Image(); i.src = 'data:image/png;base64,' + a.b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0); var d = x.getImageData(0, 0, c.width, c.height).data, n = 0; for (var k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 120) n++; return [/^100/.test(window.__t.trim()), n]; }, { id: vid, b: vs })));
      }
      ck(at + 'steam dump, atmospheric dump and turbine steam readings at 100 % stand clear of the drawings', on.every(function (q) { return q[1] && q[2] === 0; }), JSON.stringify(on));

      /* the relief valves' drawings against every caption and reading round them, all three valves open and venting (owner, 2026-12-22).
       * Each text is blanked and its own glyph band photographed: anything lit there is drawing under the words. */
      var open3 = function (pct) { return page.evaluate(function (v) {
        var s = JSON.parse(JSON.stringify(window.__p.base5)); s.metadata.sim_time += 9e6 + v; s.instruments.adv_valve = v; s.instruments.porv_indicator = v ? 'open' : 'closed'; s.instruments.safety_relief_active = !!v; RD.PwrBoard.render(s); }, pct); };
      var RV = ['imsgurhunn9', 'ims2jf7fv7m', 'bdSafetyLbl', 'bdSafetyStatus', 'bdSafetyMark', 'imrsgch20pv', 'bdPrtPress', 'imrr1gttt2l', 'ims31ngjkf8', 'imsguptyg16'], under = [];
      await open3(100); await page.waitForTimeout(500);
      for (var rid of RV) {
        var rb = await page.evaluate(function (id) {
          var out = [], e = document.querySelector('[data-item="' + id + '"]'), w = document.createTreeWalker(e, 4), n; while ((n = w.nextNode())) { if (!n.data.trim()) continue; var g = document.createRange(); g.selectNodeContents(n); var r = g.getBoundingClientRect(); if (r.width) out.push({ x: r.x, y: r.y + r.height * 0.2, width: r.width, height: r.height * 0.6 }); }
          e.style.opacity = 0; return out; }, rid), lit = 0;
        await page.waitForTimeout(60);
        for (var cb of rb) lit += await page.evaluate(async function (b) { var i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0); var d = x.getImageData(0, 0, c.width, c.height).data, n = 0; for (var k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 120) n++; return n; }, (await page.screenshot({ clip: cb })).toString('base64'));
        await page.evaluate(function (id) { document.querySelector('[data-item="' + id + '"]').style.opacity = ''; }, rid);
        under.push([rid, rb.length, lit]);
      }
      ck(at + 'the relief valves, open, cover no caption or reading round them', under.every(function (q) { return q[1] > 0 && q[2] === 0; }), JSON.stringify(under));
      /* the atmospheric dump's opening on the screen, motion off: the plume's light over the vent, and the disc's height */
      var adv = {};
      for (var av of [0, 25, 100]) { await open3(av); await page.waitForTimeout(500);
        var ab = await page.evaluate(function () { var r = document.querySelector('[data-item="imsgu6qi776"]').getBoundingClientRect(), k = r.width / 100, d = document.querySelector('[data-role="adv-disc"]').getBoundingClientRect();
          return { disc: r.bottom - d.bottom, clip: { x: r.x - 90 * k, y: r.y + 20 * k, width: 100 * k, height: 75 * k } };   /* left of the vent, over the steam pipe */ });
        adv[av] = [+ab.disc.toFixed(1), await page.evaluate(async function (b) { var i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0); var d = x.getImageData(0, 0, c.width, c.height).data, n = 0; for (var k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 180) n++; return Math.round(1000 * n / (c.width * c.height)); }, (await page.screenshot({ clip: ab.clip })).toString('base64'))]; }
      ck(at + 'the atmospheric dump valve shows its opening at 0, 25 and 100 %: the disc climbs, the plume grows from nothing', adv[25][0] >= adv[0][0] + 0.6 && adv[100][0] >= adv[25][0] + 1.8 && adv[0][1] <= 5 && adv[25][1] >= adv[0][1] + 30 && adv[100][1] >= 2 * adv[25][1], JSON.stringify(adv));

      /* the OPEN / CLOSE button beside each valve (owner, 2026-12-23): the button is blanked and its own place photographed, a px wider all
       * round. Anything lit there is a pipe, a reading or a card under it. Its word keeps 3 px of room (CI's font is wider). */
      await open3(0); var vk = [];
      for (var vkid of ['bdVlvPorv', 'bdVlvBlock', 'bdVlvAccum', 'bdVlvAfw', 'bdVlvMsiv']) {
        var vq = await page.evaluate(function (id) { var e = document.querySelector('[data-item="' + id + '"]'), b = e.querySelector('button'), r = b.getBoundingClientRect(), k = r.width / b.offsetWidth, room = [];
          ['OPEN', 'CLOSE'].forEach(function (w) { var was = b.firstChild.nodeValue; b.firstChild.nodeValue = w; var g = document.createRange(); g.selectNodeContents(b); room.push(b.clientWidth - g.getBoundingClientRect().width / k); b.firstChild.nodeValue = was; });
          e.style.opacity = 0; return { room: Math.min.apply(null, room), tab: b.tabIndex, tip: b.title, clip: { x: r.x - 1, y: r.y - 1, width: r.width + 2, height: r.height + 2 } }; }, vkid);
        await page.waitForTimeout(80);
        var vl = await page.evaluate(async function (a) { document.querySelector('[data-item="' + a.id + '"]').style.opacity = ''; var i = new Image(); i.src = 'data:image/png;base64,' + a.b; await i.decode(); var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; var x = c.getContext('2d'); x.drawImage(i, 0, 0); var d = x.getImageData(0, 0, c.width, c.height).data, n = 0; for (var k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 120) n++; return n; }, { id: vkid, b: (await page.screenshot({ clip: vq.clip })).toString('base64') });
        vk.push([vkid, vl, +vq.room.toFixed(1), vq.tab === 0 && /^(Open|Close) the /.test(vq.tip)]);
      }
      ck(at + 'the five valve buttons cover nothing, keep 3 px beside their word, and have a tab stop and a hover text', vk.every(function (q) { return q[1] === 0 && q[2] >= 3 && q[3]; }), JSON.stringify(vk));
      /* no valve button touches a machine (owner, 2026-12-23): 20 canvas px or more to the nearest, and to every other valve button */
      var gap = await page.evaluate(function () { var K = document.querySelector('.pwr-board-stage').getBoundingClientRect(), z = K.width / 2400, bs = [].slice.call(document.querySelectorAll('[data-item^="bdVlv"] button')), ms = [].slice.call(document.querySelectorAll('.pwr-board-stage [data-machine], .pwr-board-stage [data-relief-tank]'));
        return { n: ms.length, gap: Math.min.apply(null, bs.map(function (b) { var a = b.getBoundingClientRect(); return Math.min.apply(null, ms.concat(bs.filter(function (o) { return o !== b; })).map(function (m) { var c = m.getBoundingClientRect(); return Math.max(c.left - a.right, a.left - c.right, c.top - a.bottom, a.top - c.bottom) / z; })); })) }; });
      ck(at + 'every valve button stands 20 px or more from the nearest machine', gap.n === 6 && gap.gap >= 20, JSON.stringify(gap));
      /* a walkthrough's outline on a valve also rings its button, and stays off the ADV reading above the MSIV */
      var ring = await page.evaluate(function () {
        var V = { porv: 'bdVlvPorv', imrppb3kuav: 'bdVlvBlock', imrppxt2aqd: 'bdVlvAccum', imrpp2g2m8k: 'bdVlvAfw', imrpp99kx2y: 'bdVlvMsiv' }, on = function (id) { return getComputedStyle(document.querySelector('[data-item="' + id + '"]'), '::after').borderTopWidth !== '0px' && getComputedStyle(document.querySelector('[data-item="' + id + '"]'), '::after').content !== 'none'; }, r = [];
        Object.keys(V).forEach(function (v, i) { var spec = {}; spec[i % 2 ? 'watch' : 'press'] = [v]; RD.PwrBoard.setStepOutlines(spec); r.push(Object.keys(V).filter(function (o) { return on(V[o]); }).join() === v ? 1 : 0); });
        RD.PwrBoard.setStepOutlines(null); var g = document.createRange(); g.selectNodeContents(document.querySelector('[data-item="imsguptyg16"]'));
        var oct = document.querySelector('[data-item="imrpp99kx2y"]').getBoundingClientRect(), k = oct.width / 56;
        return { one: r.join(''), left: Object.keys(V).filter(function (o) { return on(V[o]); }).length, adv: +((oct.top - g.getBoundingClientRect().bottom) / k).toFixed(1) }; });
      ck(at + 'an outlined valve rings its own button and no other, the ring goes with it, and the ADV reading stands over the MSIV, not in its outline', ring.one === '11111' && ring.left === 0 && ring.adv >= 0, JSON.stringify(ring));
      var rg = await page.evaluate(function () { return Math.min.apply(null, [].map.call(document.querySelectorAll('[data-item="reactorVessel"] svg rect'), function (e) { return e.getBoundingClientRect().top; }).filter(function (y) { return y > 0; })) - document.querySelector('[data-item="ims175lciah"]').getBoundingClientRect().bottom; });
      ck(at + 'the rod drives stand clear of the card above them, 3 px or more on the screen', rg >= 3, rg.toFixed(1) + ' px');

      /* the glow (owner, 2026-12-22: it must read as a glow, not as blue water): light between the bundles from 30 %, and out past
       * the vessel wall at full power, against zero power; none of it at the closure head or the bottom head */
      var LIT = [[250.5, 340, 255, 392], [120, 345, 130, 385]], REST = [[270, 575, 290, 583], [200, 128, 210, 134]], ch = {};
      for (var pw of [0, 30, 100]) ch[pw] = await pixels([60, pw], LIT.concat(REST));
      function far(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
      ck(at + 'the core glows blue: at 30 % power inside it, more at 100 %, and then past the vessel wall',
(function () { var up = function (p, i) { return ch[p][i][2] - ch[0][i][2]; }; return up(30, 0) >= 6 && up(100, 0) >= up(30, 0) + 15 && up(100, 1) >= 15; })(), JSON.stringify(ch));
      ck(at + 'and only round the core: the two heads keep their colour', REST.every(function (g, i) { return far(ch[100][i + 2], ch[0][i + 2]) <= 12; }), JSON.stringify([ch[0].slice(2), ch[100].slice(2)]));

      /* cavitation bubbles on the LIVE board in the slow-computer drawing mode (std_pipe paint mode): three rings, always at three
       * different points of their path. MEASURED before the fix: a ring with a negative delay stood at full size for a third of its cycle. */
      if (vp[0] === 1600) {
        var pc = await ctx.browser().newPage({ viewport: { width: vp[0], height: vp[1] } }); await pc.goto(base); await pc.waitForSelector('#mainMenuBtn'); await pc.waitForTimeout(1500); await pc.keyboard.press('Escape');
        await pc.evaluate(function () {
          var o = RD.PwrBoard.render; RD.PwrBoard.render = function (s) { s = JSON.parse(JSON.stringify(s)); s.true_state.rcp_cavitation_frac = 1; s.true_state.rcp_cavitating = true; s.true_state.cold_leg_void_fraction = 0.3; return o.call(this, s); };
          window.StdPipe._forcePaintLock(); var v = RD.__dev.service(); if (!v.running) v.start(); });
        
        /* a slow runner (MEASURED at 12x throttle, 2026-12-22): the first draw came after 0.5 s, and one sample in 30 caught a ring restarting. So wait for
         * the first draw and allow four odd samples in twelve. MEASURED: on a loaded machine 6 runs of 12 had one odd sample; the fault this is for, put back, gives 8 in 12. */
        await pc.waitForFunction(function () { var g = document.querySelector('[data-item="imrobpq4a70"] [data-pump-cav]'); return g && g.style.display !== 'none' && getComputedStyle(g).transform !== 'none'; }, null, { timeout: 15000 }).catch(function () {});
        await pc.waitForTimeout(1000); var cr = [];
        for (var ci = 0; ci < 12; ci++) { cr.push(await pc.evaluate(function () { return [].map.call(document.querySelectorAll('[data-item="imrobpq4a70"] [data-pump-cav]'), function (g) { var m = (getComputedStyle(g).transform.match(/-?[\d.]+/g) || [1, 0]); return g.style.display === 'none' ? 0 : +Math.hypot(+m[0], +m[1]).toFixed(2); }); })); await pc.waitForTimeout(130); }
        await pc.close();
        ck(at + 'pump cavitation bubbles stream from the eye to the rim, three rings apart, in the slow drawing mode', cr.filter(function (r) { return r.length === 3 && r.every(function (x) { return x > 0; }) && Math.min(Math.abs(r[0] - r[1]), Math.abs(r[1] - r[2]), Math.abs(r[0] - r[2])) >= 0.12; }).length >= 8, JSON.stringify(cr));
      }

      /* ---- 5. the two readings inside the steam generator (the clock is still stopped) */
      var sg = await page.evaluate(function () {
        function put(p, tr, alarm) {
          var s = window.__p.snap(); if (!window.__p.base) window.__p.base = s; s = JSON.parse(JSON.stringify(window.__p.base));
          s.metadata.sim_time += 1e5 * (window.__p.k = (window.__p.k || 0) + 1);
          if (p != null) s.instruments.steam_pressure = p;
          if (tr != null) { s.true_state.steam_pressure_mpa = tr; if ('steam_pressure' in s.true_state) s.true_state.steam_pressure = tr; }
          (s.alarms || []).forEach(function (a) { a.state = alarm && a.id === 'sg_press_high' ? 'active_unacknowledged' : 'clear'; });
          RD.PwrBoard.render(s);
          return [window.__p.txt('imsgt98wjjc'), window.__p.txt('bdSgPress'), window.__p.txt('imrr1gwi93j')];
        }
        function rects(alarm) {
          var root = document.querySelector('[data-item="steamGenerator"]').getBoundingClientRect(), svg = document.querySelector('[data-item="steamGenerator"] svg'), out = [], bs = {};
          gap = null;
          ['imsgt98wjjc', 'bdSgPress'].forEach(function (id) {
            var e = document.querySelector('[data-item="' + id + '"]'), g = document.createRange(); if (!e) { out.push(id + ' missing'); return; }
            g.selectNodeContents(e); var r = bs[id] = g.getBoundingClientRect(), cue = getComputedStyle(e).outlineStyle !== 'none' ? e.getBoundingClientRect() : r;
            if (cue.left < root.left || cue.right > root.right || cue.top < root.top || cue.bottom > root.bottom) out.push(id + ' outside the vessel');
            if (r.height < 9) out.push(id + ' ' + r.height.toFixed(1) + ' px tall');
            [].forEach.call(svg.querySelectorAll('[data-sg-nr-bracket] *'), function (m) {
              var q = m.getBoundingClientRect();
              if (q.left < cue.right - 0.5 && q.right > cue.left + 0.5 && q.top < cue.bottom - 1 && q.bottom > cue.top + 1) out.push(id + (alarm ? ' (HI in)' : '') + ' over the level mark "' + m.textContent + '"');
            });
          });
          [].forEach.call(svg.querySelectorAll('[data-sg-nr-bracket] text'), function (m) {
            if (m.textContent === '100' && bs.bdSgPress) gap = +(m.getBoundingClientRect().top - (alarm ? document.querySelector('[data-item="bdSgPress"]').getBoundingClientRect() : bs.bdSgPress).bottom).toFixed(2);
          });
          if (bs.bdSgPress && !(bs.bdSgPress.top >= bs.imsgt98wjjc.top + 6)) out.push('pressure is not under the temperature');
          return out;
        }
        var gap = null;
        var o = { a: put(5.65), hi: put(7.2), tr: put(5.65, 7.2) };
        o.box = rects(false); put(7.45, null, true); o.boxHi = rects(true); o.gapHi = gap;
          /* the same box in Menlo, which a machine without the board's face falls back to */
          var st = document.createElement('style'); st.textContent = '.pwr-board-stage *, .pwr-board-stage svg text { font-family: Menlo, monospace !important; }'; document.head.appendChild(st);
          rects(true); o.gapMenlo = gap; st.remove(); put(5.65);
        /* every visible board item whose number equals the SG temperature at four pressures is a second drawing of it */
        var same = null, own = [];
        [5.65, 7.2, 3.1, 1.4].forEach(function (p) {
          var t = parseFloat(put(p)[0]), hit = {}; own.push(t);
          [].forEach.call(document.querySelectorAll('[data-item]'), function (e) {
            if (e.querySelector('[data-item]') || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return;
            if ((e.textContent.match(/-?\d+(\.\d+)?/g) || []).some(function (n) { return Math.abs(+n - t) < 1.01; })) hit[e.getAttribute('data-item')] = 1;
          });
          same = same ? same.filter(function (id) { return hit[id]; }) : Object.keys(hit);
        });
        o.same = same; o.own = own; put(5.65);
        o.label = [].some.call(document.querySelectorAll('.pwr-board-stage [data-item]'), function (e) { return /SG TEMP/.test(e.textContent) && !e.querySelector('[data-item]'); });
        return o;
      });
      ck(at + 'SG temperature and pressure read the instrument, in °F and psi, and the pressure equals the SG PRESS tile',
        /^521 °?F$/.test(sg.a[0]) && /^819 psi$/.test(sg.a[1]) && sg.a[1] === sg.a[2] && sg.hi[0] !== sg.a[0] && sg.hi[1] !== sg.a[1] && sg.hi[1] === sg.hi[2] && sg.tr.join() === sg.a.join(),
        JSON.stringify([sg.a, sg.hi, sg.tr]));
      ck(at + 'both sit inside the vessel, pressure under temperature, clear of the level marks, with SG PRESS HI in and out; no SG TEMP caption',
        !sg.box.length && !sg.boxHi.length && !sg.label, sg.box.concat(sg.boxHi).join('; ') + (sg.label ? ' caption still drawn' : ''));
      ck(at + 'the SG PRESS HI box clears the "100" level mark by 1 px or more, in the board\'s own face and in Menlo', sg.gapHi >= 1 && sg.gapMenlo >= 1, JSON.stringify([sg.gapHi, sg.gapMenlo]));
      ck(at + 'one drawing of the SG temperature: no other visible board item follows it over four pressures', sg.same.join() === 'imsgt98wjjc', JSON.stringify([sg.same, sg.own]));
      var names = [];
      for (var id of ['imsgt98wjjc', 'bdSgPress']) {
        var bb = await page.locator('[data-item="' + id + '"]').boundingBox();
        await page.mouse.move(5, 300); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 3 }); await page.waitForTimeout(150);
        names.push(await page.textContent('#scanner'));
      }
      ck(at + 'hovering each names it in full in the Scanner', /^Steam Generator \(SG\) Temperature/.test(names[0].trim()) && /^Steam Generator \(SG\) Pressure/.test(names[1].trim()), names.map(function (n) { return n.trim().slice(0, 40); }).join(' | '));

      /* ---- #950. the condenser drawing is the hotwell level gauge; the water temperature box has its name */
      gradeHotwell(at, await page.evaluate(function () { return window.__p.hotwell(RD.PwrBoard); }), true);
      var cb = await page.locator('[data-item="condenser"]').boundingBox();
      await page.mouse.move(5, 300); await page.mouse.move(cb.x + cb.width * 0.6, cb.y + cb.height * 0.75, { steps: 3 }); await page.waitForTimeout(150);
      var hov = (await page.textContent('#scanner')).trim();
      ck(at + 'hovering the condenser gives the level, the normal band and what a low level does', /^Condenser/.test(hov) && /Hotwell level 50 % \(normal 44 to 58 %\)/.test(hov) && /lose suction/.test(hov), hov);
      var wt = await page.evaluate(function () {
        function box(id, text) { var e = document.querySelector('[data-item="' + id + '"]'); if (!e) return null; if (!text) return e.getBoundingClientRect(); var g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }
        function read() {
          var l = box('bdWaterTempLbl', true), b = box('ims3v42jghn'), v = box('ims3xoryten', true), c = box('ims3v3lpw5v'); if (!l || !b || !l.width) return { missing: true };
          var k = c.width / 195, pad = 4 * k;   /* the 19 px line box carries about 5 px of air above and below its capitals */
          return { gap: +((b.top - (l.bottom - pad)) / k).toFixed(1), over: l.left < b.right && l.right > b.left, vac: +((l.left - v.right) / k).toFixed(1), right: +((c.right - l.right) / k).toFixed(1), bottom: +((c.bottom - b.bottom) / k).toFixed(1) };
        }
        var e = document.querySelector('[data-item="bdWaterTempLbl"]'), v = document.querySelector('[data-item="ims3xoryten"]'), o = { text: e && e.textContent.trim(), own: read() };
        o.style = !!e && ['fontSize', 'color', 'fontWeight', 'fontFamily'].every(function (p) { return getComputedStyle(e)[p] === getComputedStyle(v)[p]; });
        var st = document.createElement('style'); st.textContent = '.pwr-board-stage * { font-family: Menlo, monospace !important; }'; document.head.appendChild(st); o.menlo = read(); st.remove();
        return o;
      });
      function fits(m) { return !m.missing && m.over && m.gap >= 0 && m.gap < 8 && m.vac >= 5 && m.right >= 2 && m.bottom >= 1; }
      ck(at + 'WATER TEMP is drawn on its box in COND VAC\'s type, clear of COND VAC and inside the card, in Menlo too', wt.text === 'WATER TEMP' && wt.style && fits(wt.own) && fits(wt.menlo), JSON.stringify(wt));

      /* ---- 6. the time warp frame */
      await page.evaluate(function () { document.getElementById('playBtn').click(); }); await page.waitForTimeout(500);
      async function press(v) {
        await page.evaluate(function (v) { window.__pressed = v; }, v);   /* read by --inject=button only */
        await page.evaluate(function (v) { document.querySelector('#speed [data-speed="' + v + '"]').click(); }, v); await page.waitForTimeout(600);
        return page.evaluate(function () { return window.__p.frame(); });
      }
      var f60 = await press(60), f600 = await press(600), f3600 = await press(3600);
      /* the look and the walkthrough's warning are verify_warp_frame.js's; here: the frame follows the clock (OWNER, 2026-12-22: at every speed above 1x) */
      ck(at + 'a frame round the diagram at 60x, thicker at 600x and 3600x, and a tab that names the speed',
        f60.on && f60.rate === 60 && f60.w === 3 && f600.on && f600.rate === 600 && f600.w === 4 && f3600.on && f3600.w === 5 && f600.wide && /^(60×|Running at [\d,]+× \(60× asked\))/.test(f60.text) && /600×/.test(f600.text) && /3600×/.test(f3600.text), JSON.stringify([f60.w, f60.text, f600.text, f3600.text]));
      ck(at + 'it covers no reading, control or alarm, takes no clicks and, under reduced motion, does not move', f600.hit.length === 0 && f600.pe === 'none' && f600.anim === 'none/none', JSON.stringify([f600.hit.slice(0, 4), f600.pe, f600.anim]));
      await page.click('#playBtn'); await page.waitForTimeout(300);
      var fP = await page.evaluate(function () { return window.__p.frame(); });
      ck(at + 'a pause takes it away', !fP.running && !fP.on, JSON.stringify(fP));
      await page.click('#playBtn'); await page.waitForTimeout(400);
      var f2 = await press(600);
      /* the drop is the plant's own: a reactor coolant pump trip. The frame is read on the first
       * painted frame after it. */
      var drop = await page.evaluate(function () {
        return new Promise(function (res) {
          var s = window.__p.svc(), t0 = performance.now(), was = window.__p.frame().w === 4;
          s.handleCommand({ action: 'inject_failure', failure_id: 'rcp_trip' });
          (function poll() {
            if (s.timeAcceleration < 600) { requestAnimationFrame(function () { requestAnimationFrame(function () { res({ was: was, rate: s.timeAcceleration, frame: window.__p.frame() }); }); }); return; }
            if (performance.now() - t0 > 20000) { res({ timeout: true, rate: s.timeAcceleration, was: was, frame: window.__p.frame() }); return; }
            setTimeout(poll, 4);
          })();
        });
      });
      ck(at + 'a WARP drop on a plant event takes the 600x frame away within two painted frames', f2.on && drop.was && !drop.timeout && drop.rate < 600 && drop.frame.w < 4, JSON.stringify(drop));
      /* refused: the button is pressed, the clock is not in WARP */
      await page.evaluate(function () { window.__p.svc().handleCommand({ action: 'scram' }); }); await page.waitForTimeout(700);
      await page.evaluate(function () { var s = window.__p.svc(); s._warpBlocked = function () { return 'plant in transient'; }; });
      var fR = await press(600);
      ck(at + 'WARP pressed and refused: the clock runs at 60x and the frame and tab say 60x', fR.rate === 60 && fR.w === 3 && /^(60×|Running at [\d,]+× \(60× asked\))/.test(fR.text), JSON.stringify([fR.rate, fR.on, fR.text]));
      ck(at + 'no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
      await ctx.close();

      /* the Simplified board's vital tiles stand higher than the full board's: the tab must clear their boxes and words */
      var cx2 = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, reducedMotion: 'reduce' }), p2 = await cx2.newPage();
      await p2.goto(base.replace('engine=pwr2', 'engine=pwr_simple') + '&channel=preview'); await p2.waitForSelector('#simpleBoard .sbd-tile'); await p2.waitForTimeout(800);
      if (await p2.isVisible('#missionOverlay')) await p2.click('#missionClose');
      await p2.evaluate(function () { document.querySelector('#speed [data-speed="600"]').click(); }); await p2.waitForTimeout(700);
      var sb = await p2.evaluate(function () {
        var t = document.getElementById('warpTab'), r = t.getBoundingClientRect(), hit = [], n, near = 1e9;
        function test(q, name) {
          if (!q.width || !q.height || q.left >= r.right || q.right <= r.left) return;
          near = Math.min(near, q.top); if (q.top < r.bottom && q.bottom > r.top) hit.push(name + ' ' + q.top.toFixed(1));
        }
        [].forEach.call(document.querySelectorAll('.sbd-tile, #viewArea button, #viewArea input'), function (e) { test(e.getBoundingClientRect(), e.className || e.id); });
        var w = document.createTreeWalker(document.getElementById('viewArea'), NodeFilter.SHOW_TEXT);
        while ((n = w.nextNode())) { if (!n.data.trim()) continue; var g = document.createRange(); g.selectNodeContents(n); test(g.getBoundingClientRect(), n.data.trim()); }
        return { on: !document.getElementById('warpFrame').hidden, text: document.getElementById('warpTabText').textContent, bottom: r.bottom, near: near, hit: hit, tiles: document.querySelectorAll('.sbd-tile').length };
      });
      ck(at + 'Simplified board: the tab shows at 600x and covers no tile or word', sb.on && /600×/.test(sb.text) && sb.tiles > 3 && sb.near < 100 && sb.hit.length === 0, JSON.stringify(sb));
      await p2.evaluate(TOOLKIT); await p2.evaluate(function () { var s = window.__p.svc(); s.pause ? s.pause() : s.stop(); }); await p2.waitForTimeout(300);
      gradeHotwell(at + 'Simplified board: ', await p2.evaluate(function () { return window.__p.hotwell(RD.PwrSimpleBoard); }), false);
      await cx2.close();
    }
    for (var mv of [[1366, 768], [1600, 1000]]) {
      var mp = await browser.newPage({ viewport: { width: mv[0], height: mv[1] } }); await mp.goto(base); await mp.waitForSelector('svg[data-machine]', { state: 'attached' }); await mp.waitForTimeout(1500);
      var own = await mp.evaluate(MACHINE_TEXT, WIDEST);
      await mp.addStyleTag({ content: '.pwr-board-stage * { font-family: Menlo, "DejaVu Sans Mono", monospace !important; }' });
      var men = await mp.evaluate(MACHINE_TEXT, WIDEST); await mp.close();
      Object.keys(WIDEST).forEach(function (m) {
        var b = own[m].bad.concat(men[m].bad.map(function (x) { return 'Menlo: ' + x; }));
        ck(mv.join('x') + '  ' + m + ': at their widest, its readings clear every caption, unit and card, in Menlo too', !b.length && own[m].read >= 2, b.slice(0, 6).join(' | ') || own[m].read + ' texts');
      });
    }
    /* the arcade board hands its condenser a fixed level: a scale there would read a number no plant made */
    var ar = await browser.newPage(); await ar.goto(base.replace(/ui\/shell.*/, 'ui/arcade.html?channel=preview&dev=1&nohowto=1')); await ar.waitForSelector('[data-role="hotwell-water"]', { state: 'attached' }); await ar.waitForTimeout(1200);
    var as = await ar.evaluate(function () { return { h: +document.querySelector('[data-role="hotwell-water"]').getAttribute('height'), show: getComputedStyle(document.querySelector('[data-role="hotwell-scale"]')).display }; });
    ck('arcade board: the condenser holds its fixed water and shows no level scale', as.h > 20 && as.show === 'none', JSON.stringify(as));
    /* ---- the pump joints, on each board, running and stopped */
    for (var bd of [['full board', base, 10], ['arcade board', base.replace(/ui\/shell.*/, 'ui/arcade.html?channel=preview&dev=1&nohowto=1'), 4], ['Simplified board', base.replace('engine=pwr2', 'engine=pwr_simple') + '&channel=preview', 4]]) {
      var pj = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); await pj.goto(bd[1]); await pj.waitForSelector('[data-neck]', { state: 'attached' }); await pj.waitForTimeout(2500);
      var run = await pj.evaluate(JOINTS), bad = run.filter(function (j) { return j.none || j.gap > 0.6 || j.lean > 0.6; });
      ck(bd[0] + ': every pump flange has its pipe, and the pipe runs straight into it', run.length === bd[2] && !bad.length, JSON.stringify(bad.length ? bad : run.length));
      bad = run.filter(function (j) { return !j.bore || !j.dash || j.op[0] !== j.op[1] || j.moving !== j.pipeMoving; });
      ck(bd[0] + ': every pump neck has its pipe\'s colour, and its dashes move when the pipe\'s do', run.length === bd[2] && !bad.length && run.filter(function (j) { return j.moving; }).length >= 4, JSON.stringify(bad));
      bad = run.filter(function (j) { return !(j.step < 0.6) || !j.into; });
      ck(bd[0] + ': the dashes cross every pump flange unbroken, into the suction and out of the discharge', run.length === bd[2] && !bad.length, JSON.stringify(bad));
      await pj.evaluate(function () {
        var arc = !!RD.PwrArcadeBoard, B = document.getElementById('simpleBoard') ? RD.PwrSimpleBoard : RD.PwrBoard, sv = RD.__dev.service ? RD.__dev.service() : RD.__dev; (sv.pause || sv.stop).call(sv);
        var s = JSON.parse(JSON.stringify((arc ? RD.PwrArcadeBoard : B).lastSnapshot())), i = s.instruments; s.metadata.sim_time += 1e5;
        i.fw_flow = i.condensate_flow = i.charging_flow = i.hpi_flow = i.rcs_flow = i.feed_flow_pct = i.flow_pct = 0; i.rhr_running = i.rcp_running = false; ((s.control_state || {}).pumps || []).forEach(function (p) { p.speed_pct = p.flow_pct = 0; p.running = false; });
        window.__stop = s; window.__B = B; B.render(s); B.render(s);
      });
      await pj.waitForTimeout(400);
      var off = await pj.evaluate(function (src) {
        /* where a neck's marks stand: its rows, and since the marks of water are one filled path (2026-12-27) that path; both, so a neck that has neither cannot pass for one that stands still while its marks move */
        var AT = function (n) { var D = n.__dress; return D ? D.rows.slice(0, D.n).map(function (L) { return L.el.getAttribute('stroke-dashoffset'); }).join() + '|' + (D.mk && D.mk.getAttribute('display') !== 'none' ? D.mk.getAttribute('d') : '') : ''; };
        window.__B.render(window.__stop); var f = (0, eval)('(' + src + ')'), o = [].map.call(document.querySelectorAll('[data-neck]'), function (n) { return { still: n.style.animationPlayState === 'paused', faint: !!n.__dress && [].every.call(n.__dress.rows.slice(0, n.__dress.n), function (L) { return +L.el.getAttribute('stroke-width') <= 0.31 * n.getAttribute('data-d'); }), at: AT(n) }; });
        return new Promise(function (r) { setTimeout(function () { r({ n: o, j: f(), later: [].map.call(document.querySelectorAll('[data-neck]'), AT), fill: [].map.call(document.querySelectorAll('[data-role="pump-fluid"]'), function (e) { return getComputedStyle(e).fill !== 'none'; }) }); }, 300); });
      }, JOINTS.toString());
      ck(bd[0] + ': with every pump stopped the necks still hold their fluid and the dashes stand still', off.n.length === bd[2] && off.n.every(function (n, k) { return n.still && n.faint && n.at === off.later[k]; }) && off.fill.every(Boolean) && (bd[0][0] === 'S' || off.j.every(function (j) { return j.bore && j.step < 0.6; })),
        JSON.stringify(off.n.filter(function (n) { return !n.still || !n.faint; }).concat(off.j.filter(function (j) { return j.none || !(j.step < 0.6); }))));
      await pj.close();
    }
  } finally { await browser.close(); server.close(); }
  console.log('\n' + nPass + ' passed, ' + nFail + ' failed');
  if (INJ) { console.log(nFail ? 'inject=' + INJ + ' CAUGHT' : 'inject=' + INJ + ' NOT CAUGHT'); process.exit(nFail ? 0 : 1); }
  process.exit(nFail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
