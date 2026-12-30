/* verify_button_paint.js — THE BOARD'S KEYS AND CARDS AS DRAWN (owner, 2026-12-22), in a browser at 1600x1000 and 1366x768.
 * The text contrast of every kind of key, worked out from the colours the browser computed (WCAG 2 ratio, 4.5:1); that a
 * selected key differs from an unselected one without its colour; that no caption, reading, key or box on a card lies over
 * another, at full power and with the widest values the two moved readings can show; that ΔREF still turns yellow.
 * WHICH colour a button takes is run_pwr2_button_colors.js. The CSS comment in pwr_board.css quotes the ratios printed here.
 *   node test/verify_button_paint.js [--inject=red|flat|wide|notch|small|tight|line] */
'use strict';
var path = require('path'), pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); }
var INJ = (process.argv.slice(2).join(' ').match(/--inject=(\w+)/) || [])[1], nP = 0, nF = 0;
function ck(n, ok, note) { ok ? nP++ : nF++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (note ? '   (' + note + ')' : '')); }
var CSS = { red: '.pwr-board-stage.bd-cards{--fit-r-bg:#e5452b}', flat: '.bd-cards .bd-btn[class*=bd-fit]{border:1px solid #44596c!important;border-bottom:3px solid #05080c!important;font-weight:inherit!important}',
  wide: '[data-item="bdTrefDev"]{letter-spacing:6px}', notch: '[data-item="bdCtmtLbl"]{margin-left:40px}',
  line: '[data-item="imrqro8k68f"]{margin-top:-5px}', small: '.bd-num-hint{font-size:10px!important;font-weight:400!important}', tight: '[data-item="bdCtmtPress"],[data-item="bdRhrCooldownRate"] .bd-ro-read{padding:2px!important}' };
(async function () {
  var b = await pw.chromium.launch(), errs = [];
  /* old: THE DEFAULT BOARD, 2026-12-26: three checks are about places on its cards (x 774, the card edge, its captions); the rest is about both */
  for (var old of [false, true]) for (var vp of [[1600, 1000], [1366, 768]]) {
    var p = await b.newPage({ viewport: { width: vp[0], height: vp[1] } }), at = vp.join('x') + (old ? ' classic: ' : ': ');
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto('file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1' + (old ? '' : '&board=new')); await p.waitForTimeout(2000);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    if (INJ) await p.addStyleTag({ content: CSS[INJ] });
    var r = await p.evaluate(function () {
      var v = RD.__dev.service(); v.stop && v.stop();
      var base = JSON.parse(JSON.stringify(v.assembleSnapshot())), out = {}, stage = document.querySelector('.pwr-board-stage');
      function rgb(c) { return c.match(/[\d.]+/g).slice(0, 3).map(Number); }
      function lum(c) { return rgb(c).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }).reduce(function (a, x, i) { return a + x * [0.2126, 0.7152, 0.0722][i]; }, 0); }
      function ratio(a, c) { var x = lum(a), y = lum(c); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      var btn = document.querySelector('[data-item="imrldz0wqds"] button'), own = btn.className, clean = own.replace(/\bbd-(fit-\w|warn|active|actuated)\b/g, '');
      btn.style.transition = btn.style.animation = 'none'; out.keys = {};
      ['', 'bd-fit-g', 'bd-fit-w', 'bd-fit-y', 'bd-fit-r', 'bd-actuated'].forEach(function (k) {
        btn.className = clean + ' ' + k; var c = getComputedStyle(btn);
        out.keys[k || 'unselected'] = { ratio: +ratio(c.color, c.backgroundColor).toFixed(2), edge: +ratio(c.borderTopColor, c.backgroundColor).toFixed(1), shape: [c.fontWeight, c.borderTopWidth, c.borderBottomWidth, c.borderBottomColor === c.borderTopColor].join('/') };
      });
      btn.className = own; btn.style.transition = btn.style.animation = '';
      function clashes() {
        var k = stage.getBoundingClientRect().width / 2400;
        var L = [].slice.call(stage.querySelectorAll('.bd-cap,.bd-box-title,.bd-num-hint,.bd-num-cap,.bd-read,.bd-btn,.bd-scram,.bd-num-frame,.bd-ro-read,.bd-ro-label')).filter(function (e) { return getComputedStyle(e).visibility !== 'hidden' && e.offsetWidth; }).map(function (e) {
          var R = document.createRange(); R.selectNodeContents(e); var isKey = /bd-btn|scram|frame/.test(e.className), q = (isKey ? e : R).getBoundingClientRect(), hh = isKey ? 0 : q.height;
          /* a text's box is its font's, taller than its letters: the top fifth and the bottom tenth are blank over capitals and digits. The three 11 px lines under the
           * polisher, 11 px apart, read 4 px of overlap with 3 px of clear air between the letters (2026-12-23). INJECTION: line -> red */
          return { e: e, l: q.left / k, t: (q.top + 0.2 * hh) / k, r: q.right / k, b: (q.bottom - 0.1 * hh) / k, n: (e.textContent || 'box').trim().slice(0, 14) };
        }), o = [];
        L.forEach(function (a, i) { L.slice(i + 1).forEach(function (c) {
          if (a.e.contains(c.e) || c.e.contains(a.e)) return;
          var w = Math.min(a.r, c.r) - Math.max(a.l, c.l), h = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (w > 0.6 && h > 3) o.push(a.n + ' x ' + c.n + ' ' + w.toFixed(1) + '/' + h.toFixed(1));
        }); });
        return o;
      }
      function show(ins, cs, al) {
        var s = JSON.parse(JSON.stringify(base)); Object.assign(s.instruments, ins || {}); Object.assign(s.control_state, cs || {}); s.metadata.sim_time = null;
        (s.alarms || []).forEach(function (x) { x.state = (al || []).indexOf(x.id) >= 0 ? 'active_unacknowledged' : 'clear'; }); RD.PwrBoard.render(s); if (RD.BoardCards && RD.BoardCards.tick) RD.BoardCards.tick(s);   /* the new board's figure takes its gauge's color there */
      }
      function box(id) { var k = stage.getBoundingClientRect(), q = document.querySelector('[data-item="' + id + '"]').getBoundingClientRect(), z = k.width / 2400; return { l: (q.left - k.left) / z, r: (q.right - k.left) / z, t: (q.top - k.top) / z, b: (q.bottom - k.top) / z }; }
      out.hints = {}; ['imrpq29jo7t', 'ims31tq7mgc', 'imro929i738'].forEach(function (id) { var c = getComputedStyle(document.querySelector('[data-item="' + id + '"] .bd-num-hint')); out.hints[id] = [c.fontSize, c.fontWeight, c.color].join(' '); });
      /* an alarm's dashed box: the air between its inner edge and the text at each end, and where its outer edge falls */
      function boxed(id) {
        var t = document.querySelector('[data-item="' + id + '"]'), a = /ro-alarm/.test(t.className) ? t : t.querySelector('[class*=ro-alarm]'); if (!a) return null;
        var k = stage.getBoundingClientRect(), z = k.width / 2400, R = document.createRange(); R.selectNodeContents(a); var x = R.getBoundingClientRect(), q = a.getBoundingClientRect(), c = getComputedStyle(a), f = parseFloat(c.outlineOffset), w = parseFloat(c.outlineWidth);
        return { air: [x.left - q.left, q.right - x.right].map(function (d) { return +(d / z + f).toFixed(1); }), l: (q.left - k.left) / z - f - w, r: (q.right - k.left) / z + f + w };
      }
      show({ tavg_tref_dev: 0.1 }); out.full = clashes(); out.quiet = getComputedStyle(document.querySelector('[data-item="bdTrefDev"]')).color;
      show({ tavg_tref_dev: /board=new/.test(location.search) ? 12 : 5 }); /* the new gauge is yellow from the plant's own alarm, 20 °F (11.1 °C) */ out.off = getComputedStyle(document.querySelector('[data-item="bdTrefDev"]')).color;
      show({}, { charging_pump_running: true, cvcs_auto: false }); out.manual = clashes();
      show({ containment_pressure: 0.101325 + 99.9 / 145.038, tavg_tref_dev: -120.4 / 1.8, tavg_rate: -167 / 1.8 }, null, ['ctmt_press_hihi', 'tavg_dev_low', 'cooldown_rate_high']);
      out.wide = clashes(); out.bx = { ctmt: boxed('bdCtmtPress'), rate: boxed('bdRhrCooldownRate') }; out.dref = box('bdTrefDev'); out.ctmt = box('bdCtmtPress'); out.lbl = box('bdCtmtLbl'); out.txt = document.querySelector('[data-item="bdTrefDev"]').textContent + '|' + document.querySelector('[data-item="bdCtmtPress"]').textContent;
      return out;
    });
    Object.keys(r.keys).forEach(function (k) { ck(at + 'text on a ' + k + ' key is 4.5:1 or better', r.keys[k].ratio >= 4.5, r.keys[k].ratio + ':1'); });
    ck(at + 'every selected key is told from an unselected one by weight and edge, colour aside', ['g', 'w', 'y', 'r'].every(function (k) { return r.keys['bd-fit-' + k].shape !== r.keys.unselected.shape; }), r.keys.unselected.shape + ' against ' + r.keys['bd-fit-g'].shape);
    ck(at + 'the white edge is quieter than it was (11.8:1 on its key) and still plain (5:1 or better)', r.keys['bd-fit-w'].edge >= 5 && r.keys['bd-fit-w'].edge <= 9, r.keys['bd-fit-w'].edge + ':1');
    ck(at + 'the range lines keep their authored size: boron 14 px bold, dump setpoint 14, spray 12', r.hints.imrpq29jo7t === '14px 600 rgb(159, 179, 196)' && /^14px/.test(r.hints.ims31tq7mgc) && /^12px/.test(r.hints.imro929i738), JSON.stringify(r.hints));
    if (old) ck(at + 'an alarm box leaves 2.5 px of air round containment pressure and cooldown rate', r.bx.ctmt && r.bx.rate && r.bx.ctmt.air.concat(r.bx.rate.air).every(function (x) { return x >= 2.5; }), r.bx.ctmt && r.bx.rate ? r.bx.ctmt.air.concat(r.bx.rate.air).join(' ') : 'no box');
    if (old) ck(at + '...and clears the PRESSURE caption, the card edge and the ECCS keys', r.bx.ctmt && r.bx.ctmt.l > r.lbl.r - 0.5 && r.bx.ctmt.r <= 1440 && r.bx.rate.r < 1155, r.bx.ctmt ? [r.lbl.r, r.bx.ctmt.l, r.bx.ctmt.r, r.bx.rate.r].map(function (x) { return x.toFixed(1); }).join(' ') : '');
    ck(at + 'nothing on the cards overlaps at full power', !r.full.length, r.full.join('; ')); ck(at + 'nor with charging in MANUAL, its box shown', !r.manual.length, r.manual.join('; '));
    ck(at + 'nor with the widest values and their alarm tags in', !r.wide.length, r.wide.join('; ') || r.txt);
    if (old) ck(at + 'the widest ΔREF ends before the spray line (x 774)', r.dref.r < 768, r.dref.r.toFixed(1)); if (old) ck(at + 'containment 99.9 psig with its HI tag clears its caption and stays on its card', r.ctmt.l > r.lbl.r - 0.5 && r.ctmt.r < 1440 && r.ctmt.b < 785, [r.lbl.r, r.ctmt.l, r.ctmt.r].map(function (x) { return x.toFixed(1); }).join(' '));
    ck(at + 'ΔREF is ' + (old ? 'grey' : 'its gauge\'s green') + ' on its program and yellow ' + (old ? 'off it' : 'past its alarm'), r.quiet !== r.off && (old ? r.off === 'rgb(216, 166, 87)' : r.quiet === 'rgb(116, 220, 156)' && r.off === 'rgb(255, 209, 102)'), r.quiet + ' ' + r.off);
    await p.close();
  }
  ck('no page errors', !errs.length, errs[0]); await b.close();
  console.log((nF ? 'BUTTON PAINT: FAIL' : 'BUTTON PAINT: PASS') + '   ' + nP + '/' + (nP + nF) + ' checks'); process.exit(nF ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
