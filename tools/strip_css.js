/* strip_css.js — remove comments and indentation from a stylesheet, for the DEPLOYED site (site/build_site.js) and the portable file
 * (tools/make_portable.js); the repo source keeps every comment, as with tools/strip_comments.js for scripts. Line count is unchanged.
 * A real tokenizer: `/*` inside a string or inside an unquoted url() is text, not a comment. A comment that alone holds two tokens apart
 * is left as an empty one (`.a` + comment + `.b` is one element with both names; with a space there it would be two). A comment that is a
 * licence notice stays: it opens with `/*!`, or it names a copyright or a licence with its holder or terms (NOTICE below).
 * After stripping it proves the result has the SAME tokens as the original. */
'use strict';
const { BANNER } = require('./strip_comments.js');
const NOTICE = /^\/\*!|@licen[cs]e|@preserve|copyright|\(c\)\s*\d{4}|©|SPDX-/i;

// -> [{t:'x'|'w'|'c', s}]: code, white space, comment
function lexCss(s) {
  const out = [], n = s.length;
  let i = 0, code = '';
  const push = (t, x) => { if (code) { out.push({ t: 'x', s: code }); code = ''; } if (x) out.push({ t, s: x }); };
  while (i < n) {
    const c = s[i];
    if (/\s/.test(c)) { let j = i; while (j < n && /\s/.test(s[j])) j++; push('w', s.slice(i, j)); i = j; }
    else if (c === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); if (j < 0) throw new Error('unterminated comment'); push('c', s.slice(i, j + 2)); i = j + 2; }
    else if (c === '"' || c === "'") {
      let j = i + 1; while (j < n && s[j] !== c) { if (s[j] === '\n') throw new Error('unterminated string'); j += s[j] === '\\' ? 2 : 1; }
      if (j >= n) throw new Error('unterminated string'); code += s.slice(i, j + 1); i = j + 1;
    }
    else if (/^url\($/i.test(s.substr(i, 4)) && !/[\w-]$/.test(code)) {
      let j = i + 4; while (/\s/.test(s[j] || '')) j++;
      if (s[j] === '"' || s[j] === "'") { code += s.slice(i, i + 4); i += 4; }       // quoted: the string rule above takes it
      else { while (j < n && s[j] !== ')') j += s[j] === '\\' ? 2 : 1; if (j >= n) throw new Error('unterminated url()'); code += s.slice(i, j + 1); i = j + 1; }
    }
    else if (c === '\\') { code += s.slice(i, i + 2); i += 2; }
    else { code += c; i++; }
  }
  push(); return out;
}
const FREE = /[{};,]/;   // beside one of these two pieces cannot run together, and white space there says nothing
/* what the browser is told: the code, white space between two pieces as one blank, a comment that alone parts two pieces as \u0001 */
function meaning(src) {
  let o = '', gap = '';
  for (const t of lexCss(src)) {
    if (t.t === 'x') { o += (o && !FREE.test(o.slice(-1)) && !FREE.test(t.s[0]) ? gap : '') + t.s; gap = ''; } else gap = t.t === 'w' ? ' ' : gap || '\u0001';
  }
  return o;
}

function stripCss(src, name) {
  if (/^\uFEFF?@charset/.test(src)) throw new Error('@charset has to stay first, the banner would go before it: ' + name);
  const L = lexCss(src); let o = '';
  L.forEach((t, i) => {
    if (t.t === 'x') { o += t.s; return; }
    const nl = '\n'.repeat(t.s.split('\n').length - 1);
    if (t.t === 'w') { o += nl || (/\s$/.test(o) ? '' : ' '); return; }
    if (NOTICE.test(t.s)) { o += t.s; return; }
    let a = i - 1, b = i + 1; while (a >= 0 && L[a].t === 'c') a--; while (b < L.length && L[b].t === 'c') b++;
    const p = L[a], q = L[b], tight = p && q && p.t === 'x' && q.t === 'x' && !FREE.test(p.s.slice(-1)) && !FREE.test(q.s[0]);
    o += nl && !tight ? nl : tight && a === i - 1 ? '/*' + nl + '*/' : nl;
  });
  o = o.replace(/ +\n/g, '\n');
  if (meaning(src) !== meaning(o)) throw new Error('tokens changed: ' + name);
  if (o.split('\n').length !== src.split('\n').length) throw new Error('line count changed: ' + name);
  return BANNER + o;
}
module.exports = { stripCss, lexCss, meaning, NOTICE, BANNER };
