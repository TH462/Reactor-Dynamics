/* procedure_places.js: where the panel and the diagram print what a procedure names (run_procedures_tab.js 14, verify_procedures_ui.js PLACES). BOX: a word of the panel -> its box in RD.BoardCol; the tabs come from RD.BoardCol.IN, so a box that moves to another tab is followed here.
 * DIAGRAM: a reading on the diagram or in a gauge over it; no control tab holds it. HIDDEN: a reading that Readings on Main leaves out, and that a small window never shows: its line has to say so, or name the Indications tab.
 * THE RULE (owner, 2026-12-28: "the design of the UI should convey all of this naturally"; until then a text on the page said that a line without a tab means the top of the panel, the gauges or the diagram): every line, or the heading of its step, names the place of what it asks for:
 * the tab; "top of the control panel" for the rods, the load, the boron and SCRAM (ABOVE); "diagram" for a reading there or in a gauge over it. Or the line goes on in the box of the line before it. The heading's place is `place` of the step (ui/procedures.js show()); these patterns are written apart from the ones there. */
(function (G) {
  'use strict';
  var BOX = [[/\bAUX FEED(?: WATER)?\b/, 'afw'], [/\bSG FEED\b|\bRESTORE\b/, 'feed'], [/\b(?:HEATER|SPRAY)\b|\bSET PZR PRESSURE\b/, 'pzr'], [/\bSTEAM DUMP\b|\bDUMP SETPOINT\b/, 'dump'], [/\bATMOS DUMP\b/, 'adv'], [/\bHX SPLIT\b|\bCOOLDOWN\b|\bunder RHR\b|\bALIGN\b/, 'rhr'], [/\bACCUMULATORS\b/, 'accum'], [/\bECCS\b/, 'eccs'], [/\bLETDOWN\b/, 'ltd'],
    [/\bunder CHARGING\b/, 'chg'], [/\bOUTSIDE WATER\b/, 'cond'], [/\bSHUTDOWN\b/, 'shut'], [/\bRATE\b|\bLATCH\b|\bUNLOAD\b/, 'turbine'], [/\b1\/M PLOT\b(?! window)/, 'om'], [/\bTRIP BLOCKS\b|\bBLOCK(?:ED)?\b(?! valve)/, 'blocks'], [/\bROD MG\b/, 'mg'], [/\b(?:beside|under) MSIV\b/, 'msiv'], [/\b(?:beside|under) PORV\b/, 'porv'], [/\b(?:beside|under) BLOCK\b/, 'block'], [/\b(?:beside|under) AFW\b/, 'afwv'], [/\bBORON\b/, 'boron'], [/\bunder RCP\b|\bbeside RCP\b/, 'rcp']];
  var DIAGRAM = /\b(?:Coolant flow|Boron on the diagram|Source range|Intermediate range|Startup rate|Output|Feed flow|Steam flow|Steam pressure|Coolant temp|Primary pressure|Pressurizer level|Steam gen\. level|Subcooling|Reactor power)\b/;
  var HIDDEN = /\b(?:Water left|Letdown reads|Steam to air reads|Steam dump (?:(?:then )?reads|to read)|Accumulator Inventory|[Aa]ccumulator (?:then |still )?reads|so it reads ARMED)\b/;
  var ABOVE = /\b(?:(?:in|type \d+ in|raise|lower) (?:the )?LOAD|LOAD (?:reads|does)|Load (?:at|alone|higher)|CONTROL (?:reads|until)|under CONTROL|tap (?:INSERT|WITHDRAW)|[Pp]ress (?:SCRAM|FAST|MED|SLOW)|under SCRAM)\b(?! under SHUTDOWN)/;
  function plain(t) { return String(t).replace(/\([^)]*\)/g, '').replace(/"[^"]*"/g, ''); }
  function boxes(t) { t = plain(t); return BOX.filter(function (q) { return q[0].test(t); }).map(function (q) { return q[1]; }).filter(function (b, i, a) { return a.indexOf(b) === i; }); }
  /* each part of a line stands at the tab named in it or before it */
  function parts(t, C) {
    var N = Object.keys(C.TABS).map(function (k) { return C.TABS[k]; }).concat('Indications').join('|'), re = new RegExp('\\b(' + N + ') tab\\b', 'g'), S = plain(t).split(/(?<=[a-z)%\d"A-Z][.])\s+(?=[A-Z\u0394])/), at = null;
    return S.map(function (s) { var m, L = []; re.lastIndex = 0; while ((m = re.exec(s))) L.push(m[1]); if (L.length) at = L; return { t: s, own: L, at: at }; });
  }
  function check(D) {
    var end = null, P = D.Procedures, C = D.BoardCol, bad = [], held = function (b, name) { return name === 'Indications' ? false : C.IN[Object.keys(C.TABS).filter(function (k) { return C.TABS[k] === name; })[0]].indexOf(b) >= 0; };
    function one(where, t, tab, before, prev) {   // prev: the tab the line right above ended in; a line that follows it there does not name it again
        // tab: what stands over the line; before: the boxes the line before it was at
      var used = [];
      parts(t, C).forEach(function (p) {
        var B = boxes(p.t).filter(function (b) { return C.TOP.indexOf(b) < 0; }), L = p.at || prev || (tab ? [tab] : []); used = used.concat(B);
        if (!/^\s*(?:Do not|Leave|Never)\b/.test(p.t)) B.forEach(function (b) { if (!L.some(function (n) { return held(b, n); }) && before.indexOf(b) < 0 && used.indexOf(b) === used.lastIndexOf(b)) bad.push(where + ' ' + b + (L.length ? ' is not on ' + L.join(', ') : ' stands in a tab that is not named') + ': ' + p.t); });
        p.own.forEach(function (n) { if (n !== 'Indications' && !B.some(function (b) { return held(b, n); })) bad.push(where + ' names ' + n + ' for nothing that stands there: ' + p.t); });
        if (HIDDEN.test(plain(p.t)) && L.indexOf('Indications') < 0 && !/\bis not shown\b|\bis shown only\b/.test(t)) bad.push(where + ' a reading that is mostly hidden: ' + p.t);
      });
      var Q = parts(t, C); Q = Q.map(function (q) { return q.at; }).filter(function (n) { return n && n.join() !== 'Indications'; /* a list in the side panel: the tab beside it stays open */ }); end = Q.pop() || (used.filter(function (b) { return C.TOP.indexOf(b) < 0; }).length ? prev : null); return used;
    }
    P.INDEX.filter(function (e) { return e.walk; }).forEach(function (e) {
      var o = P.build(e.id); o.start.rows.forEach(function (r) { one(e.id + ' ' + r.no, r.text, '', [], null); });
      Object.keys(e.unmet || {}).forEach(function (k) { e.unmet[k].forEach(function (u) { if (u.say) one(e.id + ' advice ' + k, P.advice(e.id, u.say), '', [], null); }); });
      o.steps.forEach(function (s) { var was = []; end = null; s.lines.forEach(function (l) { was = one(e.id + ' ' + l.no, l.t, s.tab, was, end).concat(was); }); });
      o.steps.concat(o.wrong).forEach(function (s) { if (HIDDEN.test(plain(s.goal))) bad.push(e.id + ' ' + s.no + ' a reading that is mostly hidden: ' + s.goal); });
      o.wrong.forEach(function (s) { var was = []; end = null; s.lines.forEach(function (l) { was = one(e.id + ' ' + l.no, l.t, '', was, end).concat(was); }); });
    });
    return bad.concat(heads(D));
  }
  /* top of the panel and diagram: in the line itself or over its step */
  /* a step says which tabs its lines name; and two lines in a row do not both begin with the same one */
  function over(D) { var C = D.BoardCol, N = Object.keys(C.TABS).map(function (k) { return C.TABS[k]; }), bad = []; D.Procedures.INDEX.filter(function (e) { return e.walk; }).forEach(function (e) { var o = D.Procedures.build(e.id); o.steps.concat(o.wrong).forEach(function (s) { s.lines.forEach(function (l, i) { N.forEach(function (n) { if (l.t.indexOf(n + ' tab') >= 0 && s.place.indexOf(n + ' tab') < 0) bad.push(e.id + ' ' + l.no + ' names the ' + n + ' tab, and over the step stands "' + s.place + '"'); }); });
    s.lines.forEach(function (l, i) { var a = i && /^([A-Z][a-z, ]+ tab): /.exec(s.lines[i - 1].t), b = /^([A-Z][a-z, ]+ tab): /.exec(l.t); if (a && b && a[1] === b[1]) bad.push(e.id + ' ' + l.no + ' names the ' + a[1] + ' again, right after the line above it'); }); }); }); return bad; }
  function heads(D) {
    var bad = []; D.Procedures.INDEX.filter(function (e) { return e.walk; }).forEach(function (e) { var o = D.Procedures.build(e.id); o.steps.concat(o.wrong).forEach(function (s) { s.lines.forEach(function (l) {
      var t = plain(l.t), all = (s.place + ' ' + l.t).toLowerCase(), where = e.id + ' ' + l.no; if (ABOVE.test(t) && all.indexOf('top of the control panel') < 0) bad.push(where + ' stands at the top of the panel, and neither the line nor its step says so: ' + l.t);
      if (DIAGRAM.test(t) && !/diagram|indications tab/.test(all)) bad.push(where + ' is read on the diagram, and neither the line nor its step says so: ' + l.t); }); }); }); return bad;
  }
  /* a button whose word is what a press does carries the word of the OTHER state: "OPEN is lit" there describes a shut valve (newcomer, 2026-12-28) */
  var FLIP = 'MSIV|PORV|BLOCK|AFW|ACCUMULATORS';
  function flips(D) {
    var P = D.Procedures, bad = [], see = function (where, t) { if (new RegExp('\\b(?:OPEN|CLOSE)\\b (?:is|is not) (?:lit|dark|green)[^.]*\\b(?:beside|under) (?:' + FLIP + ')\\b|\\b(?:beside|under) (?:' + FLIP + ')\\b[^.]*\\b(?:OPEN|CLOSE) (?:is|is not) (?:lit|dark|green)\\b|\\bACCUMULATORS (?:reads|does not read) (?:ARMED|ISOLATED)').test(t)) bad.push(where + ': ' + t); };
    D.Procedures.INDEX.filter(function (e) { return e.walk; }).forEach(function (e) { var o = D.Procedures.build(e.id); o.start.rows.forEach(function (r) { see(e.id + ' ' + r.no, r.text); }); Object.keys(e.unmet || {}).forEach(function (k) { e.unmet[k].forEach(function (u) { see(e.id + ' advice ' + k, P.advice(e.id, u.say || '')); }); }); o.steps.concat(o.wrong).forEach(function (s) { [s.goal, s.why].concat(s.lines.map(function (l) { return l.t; })).forEach(function (t) { see(e.id + ' ' + s.no, t || ''); }); }); });
    return bad;
  }
  module.exports = { BOX: BOX, DIAGRAM: DIAGRAM, HIDDEN: HIDDEN, boxes: boxes, check: check, over: over, flips: flips };
}());
