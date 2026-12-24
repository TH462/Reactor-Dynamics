/* ckl_short_view.js — how the tests read a SHORT walkthrough step (`do`, RD.CklShort). Not a runner.
 * The typical player reads the face of the card: `ask(st, e)` is the row's own `ask`, or for a short step the actions listed for that row.
 * `apply(proc)` gives every row of a short step that text as `ask` and hides its `note` (it is behind More; `more_note` keeps it for the checks of what the text claims), so a route policy written for the old
 * form reads the new one unchanged. The run's own copy only. An injection that writes `ask` on a short step stops the run: it must change `do`.
 * `extras(id)`: what one walkthrough adds to run_ckl_short and run_style, test/ckl_short/<procedure id>.js (see Blueprint/SHORT_STEP_GUIDE.md). */
var fs = require('fs'), path = require('path'), DIR = path.join(__dirname, 'ckl_short');
function S() { return globalThis.RD.CklShort; }
function ask(st, e) {
  if (!e || !S() || !S().is(st)) return (e && e.ask) || '';
  return S().ask(st, st.accs.indexOf(e));
}
function apply(proc) {
  (proc.steps || []).forEach(function (st, i) {
    if (!S().is(st)) return;
    (st.accs || []).forEach(function (e, k) {
      var d = Object.getOwnPropertyDescriptor(e, 'ask'); if (d && d.get) return;
      if (d && e.ask) throw new Error(proc.id + ' step ' + (i + 1) + ' row ' + k + ' is a short step and something wrote its `ask`: change the action in `do`, found by its words');
      Object.defineProperty(e, 'ask', { enumerable: false, configurable: true, get: function () { return S().ask(st, k); },
        set: function () { throw new Error(proc.id + ' step ' + (i + 1) + ' is short: an injection must change `do`, not `ask`'); } });
      if (e.note) { Object.defineProperty(e, 'more_note', { enumerable: false, configurable: true, value: e.note }); delete e.note; }
      /* a `fix` action is on the card while the board needs it, so the player reads it on its rows too (Raise Power's LETDOWN rule, 2026-12-24) */
      e.note = [S().ask(st, k)].concat(st.do.filter(function (d) { return d.fix && !e.keep && d.rows.indexOf(k) >= 0; }).map(function (d) { return d.t; }), (st.more_if || []).map(function (m) { return m.say; })).join(' ');   // a policy that reads a rule out of the `note` finds it on the face, or in a line drawn beside More
    });
    if (st.note) { Object.defineProperty(st, 'more_note', { enumerable: false, configurable: true, value: st.note }); delete st.note; }
  });
  return proc;
}
var F = function (c) { return Math.round(c * 9 / 5 + 32); };
function extras(id) { var f = path.join(DIR, id + '.js'); return Object.assign({ over: {}, known: {}, name: {}, exempt: [], breaks: [] }, fs.existsSync(f) ? require(f)({ F: F }) : {}); }
function files() { return fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(function (f) { return /\.js$/.test(f); }).map(function (f) { return f.slice(0, -3); }) : []; }
module.exports = { ask: ask, apply: apply, extras: extras, files: files, F: F };
