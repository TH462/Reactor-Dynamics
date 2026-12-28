/* procedure_places.js: where the panel and the diagram print what a procedure names (run_procedures_tab.js 14, verify_procedures_ui.js PLACES). BOX: a word of the panel -> its box in RD.BoardCol; the tabs come from RD.BoardCol.IN, so a box that moves to another tab is followed here.
 * DIAGRAM: a reading on the diagram or in a gauge over it; no control tab holds it. HIDDEN: a reading that Readings on Main leaves out, and that a small window never shows: its line has to say so, or name the Indications tab.
 * THE RULE, as the page says it: a line names the tab of what it asks for. A line that names none asks for the top of the control panel (rods, load, boron), the gauges or the diagram; or it stands under a step that names the tab, or it goes on in the box of the line before it. */
(function (G) {
  'use strict';
  var BOX = [[/\bAUX FEED WATER\b/, 'afw'], [/\bSG FEED\b|\bRESTORE\b/, 'feed'], [/\b(?:HEATER|SPRAY)\b|\bSET PZR PRESSURE\b/, 'pzr'], [/\bSTEAM DUMP\b|\bDUMP SETPOINT\b/, 'dump'], [/\bATMOS DUMP\b/, 'adv'], [/\bHX SPLIT\b|\bCOOLDOWN\b|\bunder RHR\b|\bALIGN\b/, 'rhr'], [/\bACCUMULATORS\b/, 'accum'], [/\bECCS\b/, 'eccs'], [/\bLETDOWN\b/, 'ltd'],
    [/\bunder CHARGING\b/, 'chg'], [/\bWATER TEMP\b/, 'cond'], [/\bSHUTDOWN\b/, 'shut'], [/\bRATE\b|\bLATCH\b|\bUNLOAD\b/, 'turbine'], [/\b1\/M PLOT\b/, 'om'], [/\bTRIP BLOCKS\b|\bBLOCK(?:ED)?\b(?! valve)/, 'blocks'], [/\bROD MG\b/, 'mg'], [/\b(?:beside|under) (?:MSIV|PORV|BLOCK|AFW)\b/, 'valves'], [/\bunder RCP\b|\bbeside RCP\b/, 'rcp']];
  var DIAGRAM = /\b(?:Coolant flow|Boron on the diagram|Source range|Intermediate range|Startup rate|Output|Feed flow|Steam flow|Steam pressure|Coolant temp|Primary pressure|Pressurizer level|Steam gen\. level|Subcooling|Reactor power)\b/;
  var HIDDEN = /\b(?:Water left|Letdown reads|Steam to air reads|Steam dump (?:(?:then )?reads|to read)|Accumulator Inventory|[Aa]ccumulator (?:then |still )?reads|so it reads ARMED)\b/;
  function plain(t) { return String(t).replace(/\([^)]*\)/g, '').replace(/"[^"]*"/g, ''); }
  function boxes(t) { t = plain(t); return BOX.filter(function (q) { return q[0].test(t); }).map(function (q) { return q[1]; }).filter(function (b, i, a) { return a.indexOf(b) === i; }); }
  /* each part of a line stands at the tab named in it or before it */
  function parts(t, C) {
    var N = Object.keys(C.TABS).map(function (k) { return C.TABS[k]; }).concat('Indications').join('|'), re = new RegExp('\\b(' + N + ') tab\\b', 'g'), S = plain(t).split(/(?<=[a-z)%\d"A-Z][.])\s+(?=[A-Z\u0394])/), at = null;
    return S.map(function (s) { var m, L = []; re.lastIndex = 0; while ((m = re.exec(s))) L.push(m[1]); if (L.length) at = L; return { t: s, own: L, at: at }; });
  }
  function check(D) {
    var P = D.Procedures, C = D.BoardCol, bad = [], held = function (b, name) { return name === 'Indications' ? false : C.IN[Object.keys(C.TABS).filter(function (k) { return C.TABS[k] === name; })[0]].indexOf(b) >= 0; };
    function one(where, t, tab, before) {   // tab: what stands over the line; before: the boxes the line before it was at
      var used = [];
      parts(t, C).forEach(function (p) {
        var B = boxes(p.t).filter(function (b) { return C.TOP.indexOf(b) < 0; }), L = p.at || (tab ? [tab] : []); used = used.concat(B);
        B.forEach(function (b) { if (!L.some(function (n) { return held(b, n); }) && before.indexOf(b) < 0 && used.indexOf(b) === used.lastIndexOf(b)) bad.push(where + ' ' + b + (L.length ? ' is not on ' + L.join(', ') : ' stands in a tab that is not named') + ': ' + p.t); });
        p.own.forEach(function (n) { if (n !== 'Indications' && !B.some(function (b) { return held(b, n); })) bad.push(where + ' names ' + n + ' for nothing that stands there: ' + p.t); });
        if (HIDDEN.test(plain(p.t)) && L.indexOf('Indications') < 0 && !/\bis not shown\b|\bis shown only\b/.test(t)) bad.push(where + ' a reading that is mostly hidden: ' + p.t);
      });
      return used;
    }
    P.INDEX.filter(function (e) { return e.walk; }).forEach(function (e) {
      var o = P.build(e.id); o.start.rows.forEach(function (r) { one(e.id + ' ' + r.no, r.text, '', []); });
      Object.keys(e.unmet || {}).forEach(function (k) { e.unmet[k].forEach(function (u) { if (u.say) one(e.id + ' advice ' + k, u.say, '', []); }); });
      o.steps.forEach(function (s) { var was = []; s.lines.forEach(function (l) { was = one(e.id + ' ' + l.no, l.t, s.tab, was).concat(was); }); });
      o.steps.concat(o.wrong).forEach(function (s) { if (HIDDEN.test(plain(s.goal))) bad.push(e.id + ' ' + s.no + ' a reading that is mostly hidden: ' + s.goal); });
      o.wrong.forEach(function (s) { var was = []; s.lines.forEach(function (l) { was = one(e.id + ' ' + l.no, l.t, '', was).concat(was); }); });
    });
    return bad;
  }
  /* a button whose word is what a press does carries the word of the OTHER state: "OPEN is lit" there describes a shut valve (newcomer, 2026-12-28) */
  var FLIP = 'MSIV|PORV|BLOCK|AFW|ACCUMULATORS';
  function flips(D) {
    var bad = [], see = function (where, t) { if (new RegExp('\\b(?:OPEN|CLOSE)\\b (?:is|is not) (?:lit|dark|green)[^.]*\\b(?:beside|under) (?:' + FLIP + ')\\b|\\b(?:beside|under) (?:' + FLIP + ')\\b[^.]*\\b(?:OPEN|CLOSE) (?:is|is not) (?:lit|dark|green)\\b|\\bACCUMULATORS (?:reads|does not read) (?:ARMED|ISOLATED)').test(t)) bad.push(where + ': ' + t); };
    D.Procedures.INDEX.filter(function (e) { return e.walk; }).forEach(function (e) { var o = D.Procedures.build(e.id); o.start.rows.forEach(function (r) { see(e.id + ' ' + r.no, r.text); }); Object.keys(e.unmet || {}).forEach(function (k) { e.unmet[k].forEach(function (u) { see(e.id + ' advice ' + k, u.say || ''); }); }); o.steps.concat(o.wrong).forEach(function (s) { [s.goal, s.why].concat(s.lines.map(function (l) { return l.t; })).forEach(function (t) { see(e.id + ' ' + s.no, t || ''); }); }); });
    return bad;
  }
  module.exports = { BOX: BOX, DIAGRAM: DIAGRAM, HIDDEN: HIDDEN, boxes: boxes, check: check, flips: flips };
}());
