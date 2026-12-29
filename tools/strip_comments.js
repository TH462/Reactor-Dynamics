/* strip_comments.js — remove comments and indentation from a plain-script .js file, for the
 * DEPLOYED site (site/build_site.js) and the portable file (tools/make_portable.js, owner 2026-12-11). Repo source keeps every comment.
 * Names, line count and line numbers are unchanged: a stack trace still points at the source line.
 * A real tokenizer (strings, nested template literals, regex literals), not a regex. After
 * stripping it proves the result still compiles and has the SAME code tokens as the original. */
'use strict';
const vm = require('vm');
const BANNER = '/* Reactor Dynamics (c) 2026 Timothy Holt, AGPL-3.0. Comments removed from this ' +
  'deployed copy; full source: https://github.com/TH462/Reactor-Dynamics */';
// words after which a "/" starts a regex rather than dividing
const KW = new Set('return typeof instanceof in of new delete void throw case do else yield await'.split(' '));

// -> [{t:'x'|'g', s}]: x = code token, g = whitespace or comment
function lex(s) {
  const out = [], tpl = [], n = s.length;
  let i = 0, value = false;                       // value: previous token ends an expression
  const push = (t, x) => out.push({ t, s: x });
  const template = (a) => {                       // a = index of ` or of the } closing a ${
    let j = a + 1;
    while (j < n && s[j] !== '`' && !(s[j] === '$' && s[j + 1] === '{')) j += s[j] === '\\' ? 2 : 1;
    if (j >= n) throw new Error('unterminated template literal');
    if (s[j] === '`') { push('x', s.slice(a, j + 1)); value = true; i = j + 1; }
    else { push('x', s.slice(a, j + 2)); tpl.push(0); value = false; i = j + 2; }
  };
  while (i < n) {
    const c = s[i], d = s[i + 1];
    if (/\s/.test(c)) { let j = i; while (j < n && /\s/.test(s[j])) j++; push('g', s.slice(i, j)); i = j; }
    else if (c === '/' && d === '/') { let j = s.indexOf('\n', i); if (j < 0) j = n; push('g', s.slice(i, j)); i = j; }
    else if (c === '/' && d === '*') {
      const j = s.indexOf('*/', i + 2); if (j < 0) throw new Error('unterminated comment');
      push('g', s.slice(i, j + 2)); i = j + 2;
    }
    else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && s[j] !== c) { if (s[j] === '\n') throw new Error('unterminated string'); j += s[j] === '\\' ? 2 : 1; }
      push('x', s.slice(i, j + 1)); i = j + 1; value = true;
    }
    else if (c === '`') template(i);
    else if (c === '/' && !value) {
      let j = i + 1, cls = false;
      while (j < n && (cls || s[j] !== '/')) {
        if (s[j] === '\n') throw new Error('unterminated regex');
        if (s[j] === '\\') j++; else if (s[j] === '[') cls = true; else if (s[j] === ']') cls = false;
        j++;
      }
      while (/[\w$]/.test(s[++j] || '')) ;
      push('x', s.slice(i, j)); i = j; value = true;
    }
    else if (/[\w$\u0080-￿]/.test(c)) {
      let j = i; while (j < n && /[\w$\u0080-￿]/.test(s[j])) j++;
      /* a keyword after "." is a property name (`s.void / k`, the arcade engine's sgLevel, 2026-12-17): it ends a value */
      let p = out.length - 1; while (p >= 0 && out[p].t === 'g') p--;
      const w = s.slice(i, j); push('x', w); i = j; value = (p >= 0 && out[p].s === '.') || !KW.has(w);
    }
    else {
      if (c === '}' && tpl.length && tpl[tpl.length - 1] === 0) { tpl.pop(); template(i); continue; }
      if (tpl.length) tpl[tpl.length - 1] += c === '{' ? 1 : c === '}' ? -1 : 0;
      const last = out[out.length - 1];
      push('x', c); i++;
      value = c === ')' || c === ']' || c === '}' || ((c === '+' || c === '-') && last.s === c);  // x++ / 2
    }
  }
  if (tpl.length) throw new Error('unterminated template interpolation');
  return out;
}

const codeOf = (toks) => toks.filter((t) => t.t === 'x').map((t) => t.s);

// A space between two tokens of one line does nothing unless both sides would run together: two words, a word and
// a dot (`1 .x`), a regex and a word, or the same or a paired operator (`a + +b`, `a / /re/`, `a < !b`). Those stay.
const WORD = /[\w$\u0080-￿]/, GLUE = /[+\-\/*<>=!&|?.%^~]/;
function needed(l, r) {
  const a = l[l.length - 1], b = r[0];
  return WORD.test(a) && (WORD.test(b) || b === '.') || GLUE.test(a) && GLUE.test(b) || a === '/' && WORD.test(b) && l.length > 1;
}

// strip(src, name, tight) -> with tight (the deployed site) also without the spaces that do nothing.
// strip(src, name) -> stripped source, banner on line 1 (no new line). Throws if the result
// would not compile or its code tokens differ from the original's.
function strip(src, name, tight) {
  let o = '', gap = '', prev = '';
  const flush = (last, next) => {
    const nl = gap.split('\n').length - 1;
    o += nl ? '\n'.repeat(nl) : gap && o && !last && (!tight || needed(prev, next)) ? ' ' : '';
    gap = '';
  };
  for (const t of lex(src)) { if (t.t === 'g') gap += t.s; else { flush(false, t.s); o += t.s; prev = t.s; } }
  flush(true);
  o = BANNER + o;
  new vm.Script(o, { filename: name || 'stripped.js' });
  const a = codeOf(lex(src)), b = codeOf(lex(o));
  if (a.length !== b.length || a.some((x, k) => x !== b[k])) throw new Error('token stream changed: ' + name);
  return o;
}

module.exports = { strip, lex, BANNER };
