/* ckl_short_view.js — how the tests read a SHORT walkthrough step (`do`, RD.CklShort). Not a runner.
 * The typical player reads the face of the card: `ask(st, e)` is the row's own `ask`, or for a short step the actions listed for that row.
 * `apply(proc)` gives every row of a short step that text as `ask` and hides its `note` (it is behind More; `more_note` keeps it for the checks of what the text claims), so a route policy written for the old
 * form reads the new one unchanged. The run's own copy only. An injection that writes `ask` on a short step stops the run: it must change `do`.
 * `shown(step, line)`: is that `more_if` line drawn now; `fixOn(step, action)`: is that `fix` drawn now. Without them none is.
 * `extras(id)`: what one walkthrough adds to run_ckl_short and run_style, test/ckl_short/<procedure id>.js (see Blueprint/SHORT_STEP_GUIDE.md). */
var fs = require('fs'), path = require('path'), DIR = path.join(__dirname, 'ckl_short');
function S() { return globalThis.RD.CklShort; }
function ask(st, e) {
  if (!e || !S() || !S().is(st)) return (e && e.ask) || '';
  return S().ask(st, st.accs.indexOf(e));
}
function apply(proc, shown, fixOn) {
  (proc.steps || []).forEach(function (st, i) {
    if (!S().is(st)) return;
    (st.accs || []).forEach(function (e, k) {
      var d = Object.getOwnPropertyDescriptor(e, 'ask'); if (d && d.get) return;
      if (d && e.ask) throw new Error(proc.id + ' step ' + (i + 1) + ' row ' + k + ' is a short step and something wrote its `ask`: change the action in `do`, found by its words');
      Object.defineProperty(e, 'ask', { enumerable: false, configurable: true, get: function () { return S().ask(st, k); },
        set: function () { throw new Error(proc.id + ' step ' + (i + 1) + ' is short: an injection must change `do`, not `ask`'); } });
      if (e.note) { Object.defineProperty(e, 'more_note', { enumerable: false, configurable: true, value: e.note }); delete e.note; }
      /* a `fix` action is on the card while the board needs it, so the player reads it on its rows too (Raise Power's LETDOWN rule, 2026-12-24) */
      /* a policy that reads a rule out of the `note` finds it on the face, or in a line drawn beside More at that moment (`shown(step, line)`, the run's own snapshot) */
      Object.defineProperty(e, 'note', { enumerable: true, configurable: true, get: function () { return [S().ask(st, k)].concat(st.do.filter(function (d, j) { return d.fix && !e.keep && d.rows.indexOf(k) >= 0 && fixOn && fixOn(i, j); }).map(function (d) { return d.t; }), (st.more_if || []).filter(function (m, j) { return shown && shown(i, j); }).map(function (m) { return m.say; })).join(' '); } });
    });
    if (st.note) { Object.defineProperty(st, 'more_note', { enumerable: false, configurable: true, value: st.note }); delete st.note; }
  });
  return proc;
}
var F = function (c) { return Math.round(c * 9 / 5 + 32); };
function extras(id) { var f = path.join(DIR, id + '.js'); return Object.assign({ over: {}, known: {}, name: {}, no_rods: [], typed: {}, exempt: [], breaks: [] }, fs.existsSync(f) ? require(f)({ F: F }) : {}); }
function files() { return fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(function (f) { return /\.js$/.test(f); }).map(function (f) { return f.slice(0, -3); }) : []; }
/* HOW MANY LINES an action takes on the closed line of a phone 360 px wide (`ckl-phone`): Arial's advance widths (thousandths of the size) at 14 px, in the
 * 308 px the line gives its words. MEASURED 2026-12-24 on the actions of all nine walkthroughs, in Chromium and WebKit, each in the Mac's own font and in
 * Arial: 40 took over two lines in at least one of the four; 39 of them are over here (the other misses by one word), and none that fits all four is. `drawn`: the words as the line draws them on a phone. */
var W = {}; [[191, "'"], [222, 'ijl'], [260, '|'], [278, '\u00a0 !,./:;I[]ft\\'], [333, '()-r`\u2011'], [355, '"'], [400, '°'], [500, 'ckvxyszJ'], [556, '0123456789#$?_abdeghnopquL'], [584, '+<=>−×~'], [611, 'FTZ'], [667, '&ABEKPSVXYΔ'], [722, 'CDHNRUw'], [778, 'GOQ'], [833, 'mM'], [889, '%'], [944, 'W']].forEach(function (g) { g[1].split('').forEach(function (c) { W[c] = g[0]; }); });
var K = { AT: 74, TA: 74, AV: 74, VA: 74, AW: 37, WA: 37, LT: 74, LV: 74, RT: 18, RV: 18, RW: 18, LY: 74, AY: 74, PA: 74 };   /* pairs drawn closer together */
function width(t) { return t.split('').reduce(function (a, c, i) { return a + (W[c] || 1000) - (K[t.slice(i, i + 2)] || 0); }, 0) * 14 / 1000; }
function lines(t, room) { var n = 1, x = 0; t.split(/(?<=[ ]|[A-Za-z][-\/](?=[A-Za-z]))/).forEach(function (w) { var a = width(w.replace(/ $/, '')); if (x && x + a > room) { n++; x = 0; } x += width(w); }); return n; }
function drawn(t) { return S().nb(S().lineText(t).replace(/press Enter\b/g, 'press Enter or Set')); }
function phoneLines(t) { return lines(drawn(t), 305); }   /* 3 px kept back: at 308, two actions that take three lines in all four read as two (MEASURED 2026-12-24) */
module.exports = { phoneLines: phoneLines, drawn: drawn, ask: ask, apply: apply, extras: extras, files: files, F: F };
