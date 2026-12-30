/* verify_phone_step_line_ui.js: every line a walkthrough can put on the phone's step line (ui/board_phone_cards.js) is there whole, without a tap (owner, 2026-12-26: never cut what a step needs to meet a length).
 * The lines are RD.CklShort's own: each action with its number filled in, each check it can wait for, the counted waits, the end of a step and a trip. Each is laid into the running board's strip, at rest, with
 * its own tab open and with a card open, and the last letter has to stand inside the strip, clear of its keys. Each engine also runs with the defect put back (INJECTED).
 * Run: node test/verify_phone_step_line_ui.js [webkit|chromium]   (none: both)   --list: every cut line; --sizes=390x844,...: only these */
'use strict';
var path = require('path'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&board=new&dev=1&init=hot_full_power', pass = 0, fail = 0, LIST = process.argv.indexOf('--list') >= 0;
var ask = (process.argv.filter(function (a) { return /^--sizes=/.test(a); })[0] || '').slice(8);
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 900) + ')' : '')); }
var SIZES = [[320, 568], [390, 844], [393, 852], [360, 740], [375, 667], [390, 664], [375, 548], [412, 915], [844, 390], [740, 360], [667, 375]];
async function start() {
  document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); var v = RD.__dev.service(); v.attentionStops = false; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_hold_power' }); await new Promise(function (d) { setTimeout(d, 900); }); v.stop();
  window.PAINT = function () { var n = v._assembleWithInstructor(); RD.PwrBoard.render(n); RD.BoardCards.tick(n); }; PAINT();
  var S = RD.CklShort, out = window.LINES = [], seen = {}, add = function (q, i, s, t, kind) { t = S.lineText(t).replace(/\s+/g, ' ').trim(); var k = q.id + i + t; if (seen[k]) return; seen[k] = 1; out.push({ id: q.id.slice(4) + ' ' + (i + 1), n: i + 1, of: q.steps.length, t: t, tab: S.is(s) ? S.lineTab(s, t) : '', kind: kind, open: s.tab || '' }); };
  RD.MANUAL_PROCEDURES.pwr2.forEach(function (q) { q.steps.forEach(function (s, i) {
    (s.do || []).forEach(function (d) { [d.line && d.line.split('{num}').join('1850'), !d.line && (d.t_num ? d.t_num.split('{num}').join('1850') : d.t), d.t_1m && d.t_1m.split('{pred}').join('211').split('{stop}').join('208')].forEach(function (t) { if (t) add(q, i, s, d.line ? t : S.bare(d, t), 'do'); }); });
    (s.accs || []).forEach(function (a) { if (a.tick) add(q, i, s, (a.keep ? 'Still needed: ' : 'Wait for this check: ') + a.tick + '.', 'check'); if (!S.is(s) && a.ask) add(q, i, s, a.ask, 'do'); });
    add(q, i, s, S.waitText(1200, 1150), 'wait'); add(q, i, s, S.waitText(60, 1, true), 'wait'); add(q, i, s, 'Step done. Press Continue.', 'done'); add(q, i, s, 'The reactor has tripped. Open this step to see the way back.', 'trip');
  }); });
  return [out.length, out.filter(function (l) { return l.kind === 'do'; }).length];
}
function view(k) { RD.BoardPhone.close(); RD.BoardCards.show(null); if (/^card:/.test(k)) RD.BoardPhone.open(k.slice(5)); else if (k !== 'rest') RD.BoardCards.show(k); PAINT(); }
/* own: the open tab is the line's own, so its name is left out, as RD.BoardPhone does */
function measure(own) {
  var L = document.querySelector('.bp-line'), lt = L.querySelector('.bp-lt'), lx = L.querySelector('.bp-lx'), st = document.querySelector('.bp-strip'), R = document.createRange(), cut = [], tall = 0;
  var keys = [].filter.call(document.querySelectorAll('.bp-strip .bp-key'), function (k) { return k.getClientRects().length && getComputedStyle(k).visibility !== 'hidden'; }).map(function (k) { return k.getBoundingClientRect(); });
  var fits = function (e) {   /* the first letter that is not in sight, or -1 */
    var n = e.firstChild, t = e.textContent, c = L.getBoundingClientRect(), b = st.getBoundingClientRect(), x = getComputedStyle(L), top = Math.max(c.top, b.top), end = Math.min(c.bottom - parseFloat(x.borderBottomWidth), b.bottom), own = getComputedStyle(e).overflow !== 'visible' ? e.getBoundingClientRect().bottom : 1e9; end = Math.min(end, own);
    for (var i = 0; i < t.length; i++) { R.setStart(n, i); R.setEnd(n, i + 1); var r = R.getBoundingClientRect(); if (!r.width) continue; tall = Math.max(tall, r.bottom - c.top); if (r.bottom > end + 1.5 || r.top < top - 1.5 || r.right > b.right + 0.5 || r.left < b.left || keys.some(function (k) { return r.left < k.right - 1 && r.right > k.left + 1 && r.top < k.bottom - 1 && r.bottom > k.top + 1; })) return i; } return -1; };
  LINES.forEach(function (l) { lt.textContent = 'Step ' + l.n + ' of ' + l.of + (l.tab && !own ? ', ' + l.tab + ' tab' : ''); lx.textContent = l.t.slice(0, 160); var a = fits(lt), i = fits(lx); if (a >= 0 || i >= 0 || l.t.length > 160) cut.push([l.id, l.kind, l.t.slice(0, Math.max(0, i)), a >= 0 ? 'HEAD' : l.t.slice(Math.max(0, i))]); });
  var k = keys.map(function (r) { return Math.min(r.width, r.height); }), slot = document.querySelector('.cc-slot').getBoundingClientRect(); var B = st.getBoundingClientRect(), out = keys.filter(function (r, i) { return r.left < B.left - 0.5 || r.right > B.right + 0.5 || r.top < B.top - 0.5 || r.bottom > B.bottom + 0.5 || keys.some(function (q, j) { return j > i && r.left < q.right - 0.5 && r.right > q.left + 0.5 && r.top < q.bottom && r.bottom > q.top; }); }).length; return { n: LINES.length, cut: cut, out: out, font: parseFloat(getComputedStyle(lx).fontSize), key: Math.round(Math.min.apply(0, k)), strip: Math.round(st.getBoundingClientRect().height), slot: Math.round(slot.height), plant: Math.round(document.querySelector('.cc-bldg').getBoundingClientRect().height) };
}
function places() {
  var L = LINES.filter(function (l) { return l.kind === 'do'; }).sort(function (a, b) { return a.t.length - b.t.length; }), nx = document.querySelector('.bp-next'), out = [];
  [[L[0], 0], [L[L.length - 1], 0], [LINES.filter(function (l) { return l.kind === 'done'; })[0], 1]].forEach(function (q) { document.querySelector('.bp-lt').textContent = 'Step ' + q[0].n + ' of ' + q[0].of + (q[0].tab ? ', ' + q[0].tab + ' tab' : ''); document.querySelector('.bp-lx').textContent = q[0].t; nx.disabled = !q[1]; nx.classList.toggle('bp-ready', !!q[1]);
    var s = [].map.call(document.querySelectorAll('.bp-strip, .bp-strip .bp-key, .cc-bldg, .cc-pin, .cc-slot'), function (e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); }).join(' '); if (out.indexOf(s) < 0) out.push(s); }); return out;
}
module.exports = { start: start, view: view, measure: measure };
if (require.main === module) (async function () {
  var eng = process.argv.slice(2).filter(function (a) { return /^(webkit|chromium)$/.test(a); }); var none = !eng.length && !require('fs').existsSync(require('playwright').webkit.executablePath()); if (!eng.length) eng = none ? ['chromium'] : ['chromium', 'webkit'];
  if (none) console.log('no WebKit on this machine: Chromium only, half the checks (GitHub installs Chromium alone)');
  for (var E of eng) {
    var b = await require('playwright')[E].launch({ headless: true, args: E === 'chromium' ? ['--mute-audio'] : [] }), err = [];
    for (var z of SIZES) {
      if (ask && ask.split(',').indexOf(z.join('x')) < 0) continue;
      var p = await (await b.newContext({ viewport: { width: z[0], height: z[1] }, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', function (e) { err.push(e.message); });
      await p.goto(BASE); await p.waitForFunction('window.RD && RD.BoardCards && document.querySelector(".cc-slot")'); await p.waitForTimeout(500); var n = await p.evaluate(start);
      var at = E + ' ' + z.join('x') + ', '; ck(at + 'the lines are there to measure', n[0] > 700 && n[1] > 250, n);
      for (var v of z[0] === 320 ? ['rest'] : ['rest', 'reactor', 'card:chart']) {   // 320 px: at rest alone (owner, 2026-12-30: no line of three). With a tab or a card open the strip has less room there and cuts about 210 of 1,142 lines, before that change as after it
        await p.evaluate(view, v); var r = await p.evaluate(measure, v === 'reactor'), was = r.cut; r.cut = was.length; if (LIST) was.forEach(function (c) { console.log('   ', c.join(' | ')); });
        ck(at + v + ': every line whole, 13 px or more, keys of 44 px inside the strip, 100 px or more for an open tab or card', !was.length && !r.out && r.font >= 13 && r.key >= 44 && (v === 'rest' || r.slot >= 100), [r, was.slice(0, 3)]);
      }
      if (z[0] === 320) {   // the same lines in SI: "413 psi" is "2.85 MPa" there and one line lost its last word (review of 1.13, 2026-12-30)
        await p.evaluate('window.US = LINES; LINES = US.map(function (l) { return Object.assign({}, l, { t: RD.UnitText.si(l.t) }); }); 1'); await p.evaluate(view, 'rest'); r = await p.evaluate(measure, false); var other = await p.evaluate('LINES.filter(function (l, i) { return l.t !== US[i].t; }).length');
        ck(at + 'in SI units: every line whole', !r.cut.length && other > 100, [r.n, other, r.cut.slice(0, 3)]); await p.evaluate('LINES = US; 1');
        await p.evaluate("window.KEEP = LINES; LINES = [Object.assign({}, KEEP[0], { t: 'Leave the spray on. Wait for Primary pressure to read below 2.85 MPa, then press Continue at once.' })]; 1"); r = await p.evaluate(measure, false); await p.evaluate('LINES = KEEP; 1'); ck('INJECTED ' + at + 'the line that was cut in SI: noticed', r.cut.length === 1, r.cut);
      }
      /* nothing moves: the strip, its keys and the rods stand where they stood, whatever the line says and when Continue lights */
      await p.evaluate(view, 'rest'); var still = await p.evaluate(places); ck(at + 'the strip, its keys and the plant stand still from a short line to the longest and to Continue lit', still.length === 1, still);
      if (z[0] !== 360 && z[0] !== 390 || z[1] === 664) { await p.context().close(); continue; }
      /* the defects put back */
      var inj = async function (css, js) { var h = await p.addStyleTag({ content: css || 'x{}' }), keep = js && await p.evaluate(js); await p.evaluate(view, 'rest'); var q = await p.evaluate(measure, false); await h.evaluate(function (e) { e.remove(); }); if (js) await p.evaluate('LINES = KEEP'); return q; };
      r = await inj('.bp-stage .bp-strip.bp-step.bp-step{height:60px !important;align-items:center !important} .bp-stage .bp-step .bp-line.bp-line{position:static !important;flex:1 1 0 !important;height:59px !important;display:-webkit-box !important;-webkit-line-clamp:3 !important;overflow:hidden !important;border:4px solid transparent !important;padding:0 !important} .bp-stage .bp-step .bp-line.bp-line>*{display:inline !important;margin:0 6px 0 0 !important}');
      ck('INJECTED ' + at + 'the words beside the three keys, as before: noticed', r.cut.length > 50, r.cut.length);
      r = await inj('.bp-stage .bp-step .bp-lx{-webkit-line-clamp:1 !important}'); ck('INJECTED ' + at + 'one line of words: noticed', r.cut.length > 100, r.cut.length);
      r = await inj('.bp-stage .bp-step .bp-key{height:62px !important}'); ck('INJECTED ' + at + 'keys over the words: noticed', r.cut.length > 0, r.cut.length);
      r = await inj('', 'window.KEEP = LINES; LINES = [Object.assign({}, LINES[0], { t: "Press SLOW, then hold WITHDRAW under Control rods until Source range reads 7.0e3, and let go when Startup rate reads more than +0.5." })]; 1'); ck('INJECTED ' + at + 'a line longer than the strip holds: noticed', r.cut.length === 1, r.cut);
      await p.addStyleTag({ content: '.bp-stage .bp-strip.bp-step{height:auto !important}.bp-stage .bp-step .bp-line.bp-line{position:static !important;flex:1 1 0 !important;grid-template-rows:auto 44px !important}' }); r = await p.evaluate(places); ck('INJECTED ' + at + 'a strip as high as its words: noticed', r.length > 1, r);
      await p.context().close();
    }
    ck(E + ': no page error', !err.length, err.slice(0, 3)); await b.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
