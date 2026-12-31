/* make_nss_binder.js: writes ui/nss/nss_binder_pages.js, the pages of the manual on the console page, from our own two chapters in Blueprint/nss_manual/.
 * The page runs from file:// and cannot read the chapters itself. The ship's own papers stay out: their rights are not settled (Blueprint/nss_manual/README.md).
 * Run: node tools/make_nss_binder.js   (--check: only say whether the page file is in step) */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'ui', 'nss', 'nss_binder_pages.js');
/* For a reader, not for us: references to our own notes go, a step of ours gets a mark, and one plain paragraph at the start says what the chapter is.
 * (OWNER, 2026-12-31: "Why did you include my own file paths in the procedure?" "I think these disclaimers belong at the bottom not front and center at the top." Then: "Actually keep that paragraph at the beginning.") */
var OURS = /^(.*\b(record|engine spec|panel spec)\b.*|plant behaviou?r|plate.*|lamp.*|those papers)$/i;
var NOTE = { maneuvering: 'Put together for this simulator. The ship\u2019s own procedure for this, SOP 4101, has not been found. Papers named in brackets are the ship\u2019s. A step marked \u2020 is our own inference.', alarms: 'Put together for this simulator. The ship\u2019s alarm instructions, in Volume 2 of the 1960 Operating Manual, have not been found. The windows and settings were read from the ship. Actions point to the ship\u2019s own procedures; \u201cNone found\u201d means that we have no instruction, \u201cNone checked\u201d that the paper named beside it is not looked through yet. An action marked \u2020 is our own inference.' };
function clean(md) {
  md = md.replace(/\r\n/g, '\n').replace(/\n\*\*RECONSTRUCTED[^\n]*\n/, '\n').replace(/ \(originals\)/g, '').replace(/; which word goes with which speed is inferred\./, '; which word goes with which speed is our inference. \u2020').replace(/ \(our reading of a lost label\)/, ' \u2020');
  return md.replace(/ ?\*\(([^)]*)\)\*/g, function (all, t) { var mark = /\binferred\b/.test(t) ? ' \u2020' : '', keep = t.split(/;\s*/).map(function (q) { return /^card on the reactor panel\b/.test(q) ? q.split(',')[0] : q; }).map(function (q) { return q.trim(); }).filter(function (q) { return !OURS.test(q) && !/\binferred\b/.test(q); }); return (keep.length ? ' *(' + keep.join('; ') + ')*' : '') + mark; }).replace(/\n \u2020\n/g, '\n').replace(/\n ?\*\(card on the reactor panel\)\*\n/g, '\nFrom the card on the reactor panel.\n').replace(/\| none found/g, '| None found'); }
function chapter(id) { var h = html(clean(fs.readFileSync(path.join(ROOT, 'Blueprint', 'nss_manual', id + '.md'), 'utf8'))).replace('</h2>', '</h2>\n<p class="bi">' + NOTE[id] + '</p>'), bad = /Blueprint|NS_SAVANNAH|\.md\b|\/Users|\brecord \d|engine spec|panel spec|RECONSTRUCTED/i.exec(h);
  if (bad) { console.error('a reference to our own files is left in ' + id + ': ' + h.slice(Math.max(0, bad.index - 60), bad.index + 60)); process.exit(1); } return h; }
var CH = [['maneuvering', 'Maneuvering', 'Running at sea'], ['alarms', 'Alarm response', 'What each alarm means']];
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function inl(s) { return esc(s).replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>'); }
function html(md) {
  var out = [], list = null, table = 0, heads = []; function end() { if (list) out.push('</' + list + '>'); if (table) out.push('</table>'); list = null; table = 0; }
  md.replace(/\r\n/g, '\n').split('\n').forEach(function (l) { var m;
    if (!l.trim()) { if (!table) return; end(); return; }
    if ((m = /^(#+) (.*)/.exec(l))) { end(); var k = Math.min(4, m[1].length + 1); out.push('<h' + k + '>' + inl(m[2]) + '</h' + k + '>'); return; }
    if (/^\|/.test(l)) { if (/^\|[\s:|-]+\|$/.test(l)) return; var c = l.replace(/^\||\|\s*$/g, '').split('|'), h = !table; if (h) { end(); out.push('<table>'); table = 1; heads = c.map(function (x) { return x.trim(); }); } out.push('<tr>' + c.map(function (x, i) { return (h ? '<th>' : '<td data-l="' + esc(heads[i] || '') + '">') + inl(x.trim()) + (h ? '</th>' : '</td>'); }).join('') + '</tr>'); return; }
    if ((m = /^(\d+\.|-) (.*)/.exec(l))) { var t = m[1] === '-' ? 'ul' : 'ol'; if (list !== t) { end(); out.push('<' + t + '>'); list = t; } out.push((t === 'ol' ? '<li value="' + parseInt(m[1], 10) + '">' : '<li>') + inl(m[2]) + '</li>'); return; }
    end(); out.push('<p>' + inl(l) + '</p>'); });
  end(); return out.join('\n'); }
var text = '/* made by tools/make_nss_binder.js from Blueprint/nss_manual/. Do not edit here. */\n(function (root) { root.RD.nss.binderPages = ' + JSON.stringify(CH.map(function (c) { return { id: c[0], ind: c[1], learn: c[2], html: chapter(c[0]) }; }), null, 1) + ';\n})(typeof globalThis !== \'undefined\' ? globalThis : this);\n';
if (process.argv.indexOf('--check') >= 0) { var same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') === text; console.log(same ? 'binder pages in step' : 'binder pages OUT OF STEP: run node tools/make_nss_binder.js'); process.exit(same ? 0 : 1); }
fs.writeFileSync(OUT, text); console.log('wrote ' + path.relative(ROOT, OUT) + ', ' + text.length + ' bytes');
