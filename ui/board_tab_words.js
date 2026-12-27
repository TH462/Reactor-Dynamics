/* RD.BoardTabWords: where a text says a control stands. The texts are written once, with the tabs of the board before 1.13 ("Secondary tab: press AUTO under Main feed"; the phone still has those tabs). This one table says which box each
 * named control stands in; which tab holds the box comes from RD.BoardCol.IN, so moving a box to another tab changes every text with it.
 *
 * text(s, home)   home: the tab the walkthrough is at home in; a control that stands there is said to stand there. Else the first tab that holds it. A control over the tabs needs no tab: the word goes.
 * all(o, home)    every text of an authored table, in place; KEEP are ids, commands and numbers. Twice changes nothing.
 * list()          for a check: every phrase that still names a tab the board does not have. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, OLD = '(Reactor|Primary pressure|Primary inventory|Containment|Secondary|Turbine|Emergency) tab';
  /* the first name that stands in the sentence decides; so the longer and the rarer ones first */
  var BOX = [['1/M', 'om'], ['TRIP BLOCKS', 'blocks'], ['ROD MG', 'mg'], ['Shutdown rod', 'shut'], ['WITHDRAW under Shut', 'shut'], ['Load rate', 'turbine'], ['LATCH', 'turbine'], ['UNLOAD', 'turbine'], ['Feed by hand', 'feed'], ['Main feed', 'feed'], ['RESTORE', 'feed'],
    ['yellow tag', 'valves'], ['Auxiliary feed', 'afw'], ['Block valve', 'valves'], ['Relief valve', 'valves'], ['Main steam valve', 'valves'], ['Dump setting', 'dump'], ['Steam dump', 'dump'], ['Steam to air', 'adv'], ['Opens at', 'adv'], ['oolant pump', 'rcp'], ['Coolant flow', 'rcp'],
    ['Pressure setting', 'pzr'], ['Primary pressure', 'pzr'], ['Heaters', 'pzr'], ['Spray', 'pzr'], ['Cooler flow', 'rhr'], ['Cooldown rate', 'rhr'], ['ALIGN', 'rhr'], ['ISOLATE is', 'rhr'], ['Cooldown system', 'rhr'], ['Accumulator', 'accum'], ['Safety injection', 'eccs'], ['Letdown', 'ltd'], ['Charging', 'chg'], ['Cooling water', 'cond'],
    ['Boron target', 'boron'], ['\u0394REF', 'rod'], ['Control rods', 'rod'], ['WITHDRAW', 'rod'], ['INSERT', 'rod'], ['Startup rate', 'rod'], ['Source range', 'om'], ['TRIP is lit', 'load'], ['STOP', 'eccs']];
  var HOME = { pwr_heatup: 'cooldown', pwr_cooldown: 'cooldown', pwr_startup: 'startup', pwr_raise_power: 'power', pwr_lower_power: 'power', pwr_sg_level: 'power', pwr_pressure_control: 'power', pwr_shutdown: 'startup' };
  var KEEP = {}; 'cmd hl hl_watch until id category manual_ref from p op guard replay_then ramp num trend inject plant ic key kind'.split(' ').forEach(function (k) { KEEP[k] = 1; });
  var EACH = new RegExp('(^|[^.;\\n]*?)(\\b[Oo]n the |\\b)' + OLD + '(: |, | |)([^.;\\n]*)', 'g');
  function where(sentence, home) {
    var C = RD.BoardCol, b = null; BOX.some(function (q) { if (sentence.indexOf(q[0]) < 0) return false; b = q[1]; return true; }); if (!b) return undefined; if (C.TOP.indexOf(b) >= 0) return null;
    var L = Object.keys(C.IN).filter(function (t) { return C.IN[t].indexOf(b) >= 0; }); return C.TABS[L.indexOf(home) >= 0 ? home : L[0]];
  }
  function up(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function text(s, home) {
    if (typeof s !== 'string' || s.indexOf(' tab') < 0) return s;
    return s.replace(EACH, function (m, before, on, tab, sep, after) {
      var w = where(after, home); if (w === undefined || before.trim() && sep !== ': ') { var w1 = where(before, home); w = w1 === undefined ? w : w1; } if (w === undefined && tab === 'Emergency') return m; if (w === undefined) w = null;
      if (tab === 'Emergency' && RD.BoardCol.IN.emergency.some(function (b) { return BOX.some(function (q) { return q[1] === b && (after + before).indexOf(q[0]) >= 0; }); })) return m;
      if (w) return before + on + w + ' tab' + sep + after; if (sep === ': ' || !before.trim()) return before + up(after); return before.replace(/,? (and, )?$/, function (q) { return /and/.test(q) ? ' and ' : ''; }) + (sep === ' ' ? ' ' : sep) + after;
    });
  }
  function all(o, home) { Object.keys(o).forEach(function (k) { var v = o[k], h = o.id && HOME[o.id] || home; if (typeof v === 'string') { if (KEEP[k]) return; var t = text(v, h); if (t !== v) o[k] = t; } else if (v && typeof v === 'object') all(v, h); }); return o; }
  RD.BoardTabWords = { text: text, all: all, list: function (o) { var L = [], T = RD.BoardCol.TABS, ok = Object.keys(T).map(function (k) { return T[k]; }); (JSON.stringify(o).match(/[A-Z][a-z]+(?:,? [a-z]+)? tab\b/g) || []).forEach(function (m) { if (ok.indexOf(m.slice(0, -4)) < 0 && L.indexOf(m) < 0) L.push(m); }); return L; } };
})();
