/* RD.UnitText.si(text): a written text (US units, as every text of the simulator is written) with its figures in SI, for the board that shows SI. unitText() in ui/app.js calls it for the refusals and the Procedures tab.
 * It follows what the SI board prints (measured 2026-12-28, the new board): temperatures whole °C, pressures in MPa with two decimals, ΔREF with one decimal, flows in m³/h, and what its boxes take: SET PZR PRESSURE and DUMP SETPOINT in MPa, SG FEED in m³/h.
 *   a range goes whole               "544 to 549 °F", "between −50 and −90 °F/hr"
 *   a difference has no offset       Subcooling, ΔREF, "rises 5 °F", "a drop of more than 30 °F", "60 °F an hour": x 5/9
 *   a number without a unit          one typed in a box that takes SI ("Type 2180 in SET PZR PRESSURE"), ΔREF's ("above +5.0"), the example after a rate ("(for example −100)"), the second of two flows ("and only 500 comes in")
 * Pure: no DOM, no plant. In US units nobody calls it. test/run_unit_text.js holds every text of the walkthroughs and the procedures to it. */
(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};
  var N = '[-\u2212+]?\\d[\\d,]*(?:\\.\\d+)?', U = 'psig|psia|psi\\/s|psi|\u00b0F\\/hr|\u00b0F\\/min|\u00b0F|gpm';
  var FIG = new RegExp('(' + N + ')(?:( to | and | or |\u2013)(' + N + '))? (' + U + ')(?![A-Za-z/])', 'g');
  /* the boxes a number is typed in, by any name a text gives them (the new board's, and the older board's) -> the unit of the number */
  var BOX = [[/SET PZR PRESSURE|Pressure setting/g, 'psi'], [/DUMP SETPOINT|Dump setting/g, 'psi'], [/ATMOS DUMP|Opens at/g, 'psi'], [/SG FEED|Feed by hand/g, 'gpm'], [/\bRATE\b|Load rate|\bLOAD\b|\bLoad\b|BORON|Boron target|HX SPLIT|Cooler flow|SPRAY|Spray by hand|HEATER|Power by hand|OUTSIDE WATER|WATER TEMP|Cooling water/g, '']];
  function num(s) { return +s.replace(/,/g, '').replace(/^\u2212/, '-'); }
  function out(v, dp, like) { var t = Math.abs(v).toFixed(dp), zero = +t === 0; return (zero ? '' : v < 0 ? (/^-/.test(like) ? '-' : '\u2212') : /^\+/.test(like) ? '+' : '') + t; }
  function fig(s, u, diff) {
    var v = num(s);
    if (u === 'gpm') { var q = v * 0.2271247; return v === 0 ? '0' : out(q, Math.abs(v) < 100 ? 1 : 0, s); }
    if (u === '\u00b0F/hr' || u === '\u00b0F/min') return out(v * 5 / 9, 0, s);
    if (u === 'dref') return out(v * 5 / 9, 1, s);
    if (u === '\u00b0F') return out(diff ? v * 5 / 9 : (v - 32) * 5 / 9, diff && /\./.test(s) ? 1 : 0, s);   // "±1.5 °F" is 0.8, not 1
    return out((u === 'psig' ? v + 14.7 : v) / 145.038, 2, s);
  }
  /* a range of rates goes inward: 30 \u00b0F/hr is 16.7, the board shows whole \u00b0C/hr, and at 17 the check of \u00b130 no longer holds */
  function inward(s, low) { var v = num(s) * 5 / 9; return out(low ? Math.ceil(v - 1e-9) : Math.floor(v + 1e-9), 0, s); }
  var SAYS = { gpm: 'm\u00b3/h', '\u00b0F/hr': '\u00b0C/hr', '\u00b0F/min': '\u00b0C/min', 'psi/s': 'MPa/s', '\u00b0F': '\u00b0C' };
  /* is this °F a difference? By the reading named last before it in its sentence, or by its own words */
  function differs(before, after) {
    var S = before.slice(Math.max(before.lastIndexOf('. '), before.lastIndexOf('\n'), before.lastIndexOf('! ')) + 1), a = Math.max(S.search(/(?:Subcooling|SUBCOOLING|subcooling|margin|\u0394REF)(?![\s\S]*(?:Subcooling|SUBCOOLING|subcooling|margin|\u0394REF))/)), b = S.search(/(?:Coolant temp|Hot leg|Cold leg|water (?:at|boils)|boils at|heat the plant)(?![\s\S]*(?:Coolant temp|Hot leg|Cold leg|water (?:at|boils)|boils at|heat the plant))/);
    if (a >= 0 && a > b) return true;
    return /(?:\u00b1|\b(?:difference of|rises|falls|fell|rose|drops|drop of|by|warmed|cooled|within)\s*(?:about |more than |only |up to |another )*)$/.test(S) || /^ (?:an|in an|per|each|every) hour\b|^ for (?:each|every)\b|^ (?:hotter|cooler|warmer|colder|apart|too |more |less )/.test(after);
  }
  function si(text) {
    if (!text) return text; var t = String(text), done = [];
    var keep = function (s) { done.push(s); return '\u0001' + (done.length - 1) + '\u0002'; };   // what is turned is not read again
    /* typed numbers, before the figures with a unit: "Type 1020 in DUMP SETPOINT", "SET PZR PRESSURE does not read 2235 psi, type 2235 in it" */
    t = t.replace(new RegExp('\\b([Tt]ype )(' + N + ')( in )((?:the )?[^.,;\\n]*)', 'g'), function (m, a, n, b, to, at) {
      var here = /^it\b/.test(to) ? t.slice(0, at) : to, best = -1, u = ''; BOX.forEach(function (q) { var L = here.matchAll(q[0]), x; for (x of L) { var i = /^it\b/.test(to) ? x.index : here.length - x.index; if (i > best) { best = i; u = q[1]; } } });
      return u ? a + keep(fig(n, u)) + b + to : m;
    });
    /* the example after a rate; the second of two flows */
    t = t.replace(new RegExp('( \u00b0F\\/hr[^.\\n]*?\\(for example )(' + N + ')(?=\\))', 'g'), function (m, a, n) { return a + keep(fig(n, '\u00b0F/hr')); });
    t = t.replace(/( gpm [^.\n]*?\bonly )(\d+)(?= comes in)/g, function (m, a, n) { return a + keep(fig(n, 'gpm')); });
    t = t.replace(FIG, function (m, x, w, y, u, at) {
      if (!y && w) return m; var diff = u === '\u00b0F' && differs(t.slice(0, at), t.slice(at + m.length)), dr = diff && /\u0394REF[^.\n]*(?:\d\.\d[^.\n]*)*$/.test(t.slice(0, at)), k = dr ? 'dref' : u;
      var a = fig(x, k, diff), b = y ? fig(y, k, diff) : ''; if (y && u === '\u00b0F/hr') { var r = num(x) < num(y); a = inward(x, r); b = inward(y, !r); }
      return keep(a + (y ? w + b : '') + ' ' + (SAYS[u] || 'MPa'));
    });
    /* ΔREF's own numbers, written without a unit: one decimal, always */
    t = t.replace(/\u0394REF(?:[^.\n]|\.(?=\d))*/g, function (m) { return m.replace(/(^|[^\d.\u0001])([-\u2212+]?\d+\.\d)(?![\d\u0002])(?!e)/g, function (q, a, n) { return a + keep(fig(n, 'dref')); }); });
    for (var i = 0; i < 3 && t.indexOf('\u0001') >= 0; i++) t = t.replace(/\u0001(\d+)\u0002/g, function (m, k) { return done[+k]; }); return t.replace(/(\d[\d.]* (?:\u00b0C|MPa)) \(\1\)/g, '$1');   // a text that gave both
  }
  RD.UnitText = { si: si };
}(typeof globalThis !== 'undefined' ? globalThis : this));
