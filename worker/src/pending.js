/* Reactor Dynamics — the Pending page of the ops dashboard.
 *
 * Planned work and the decisions waiting on the owner, readable on a phone, and notes back from
 * the owner (OWNER, 2026-12-22). Content is uploaded to the BUNDLES bucket under `pending/` by
 * tools/push_pending.js; bug reports are under `bundles/`, and the lifecycle rule is on that
 * prefix only, so nothing here expires.
 *
 *   pending/index.json    { "waiting": [...], "reports": [...] }
 *   pending/<id>.md       one report
 *   pending/img/<name>    its pictures
 *   pending/notes/<UTC time>-<random>.json   one note, written once: {v, about, id, title, text, time}
 *   pending/notes_read.json                  {"read": [keys]}, written by tools/read_pending_notes.js
 *
 * Every route here is reached only through handleDashboard, AFTER the session check.
 *
 * NOTES AND CROSS-SITE POSTS: the session cookie is SameSite=Lax (dashboard.js), and the note
 * POST also requires Origin to be this Worker's own. That is why these pages send
 * `Referrer-Policy: same-origin` and not the dashboard's `no-referrer`: under `no-referrer` a
 * browser sends `Origin: null` on the page's own form and every note would be refused.
 */

import { esc, html, PAGE_HEAD, nav, readSite, siteQs, etFull } from './render.js';

/* Keys are built from request data, so both patterns are allow-lists: no slash, no leading
 * dot. SVG is left out on purpose (it can carry script). */
export const REPORT_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const IMG_NAME = /^[a-z0-9_-][a-z0-9._-]{0,99}\.(png|jpg|jpeg|gif|webp)$/;
export const STATUSES = ['planned', 'waiting on you', 'being built', 'live'];
export const NOTE_MAX = 4000;
const NOTE_PREFIX = 'pending/notes/';
const NOTES_SHOWN = 100;      // newest; older ones stay in the bucket and in the reader tool
const IMG_TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

/* ------------------------------------------------------------------------- markdown
 *
 * THE WHOLE SAFETY ARGUMENT: the source is escaped FIRST, and every tag in the output is one
 * this file wrote. Nothing in the source can open a tag or close an attribute, because by the
 * time a rule sees it there is no <, >, " or ' left in it. */
function inline(s) {
  const held = [];
  const hold = (h) => '\u0000' + (held.push(h) - 1) + '\u0000';
  let t = s.replace(/`([^`]+)`/g, (m, c) => hold('<code>' + c + '</code>'));
  t = t.replace(/!\[([^\[\]]*)\]\(([^()\s]+)\)/g, (m, alt, src) => {
    const name = src.indexOf('img/') === 0 ? src.slice(4) : '';
    return IMG_NAME.test(name)
      ? hold('<img src="?view=pending&amp;img=' + name + '" alt="' + alt + '">') : m;
  });
  t = t.replace(/\[([^\[\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (m, text, href) =>
    /^https?:\/\/[^\u0000]+$/i.test(href)
      ? hold('<a href="' + href + '" rel="noopener noreferrer">' + emphasis(text) + '</a>') : m);
  t = emphasis(t);
  // A link's text may itself hold a code span, so restore until none is left.
  while (/\u0000\d+\u0000/.test(t)) t = t.replace(/\u0000(\d+)\u0000/g, (m, i) => held[Number(i)]);
  return t;
}

function emphasis(t) {
  return t
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s](?:[^*]*[^*\s])?)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_([^_\s](?:[^_]*[^_\s])?)_(?!\w)/g, '$1<em>$2</em>');
}

// One line of index.json text: escaped, then the inline rules.
const words = (v) => inline(esc(String(v).replace(/\u0000/g, '')));

const ITEM = /^(\s*)([-*]|\d+[.)])\s+(.*)$/;

export function markdown(source) {
  const lines = esc(String(source == null ? '' : source).replace(/\u0000/g, '')).split(/\r?\n/);
  const out = [];
  let para = [];
  const lists = [];       // open lists, outermost first: { indent, tag }
  let quote = [];
  let code = null;

  const endPara = () => { if (para.length) out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; };
  const endLists = (depth) => { while (lists.length > (depth || 0)) out.push('</li></' + lists.pop().tag + '>'); };
  const endQuote = () => {
    if (quote.length) {
      out.push('<blockquote>' + quote.join('\n').split(/\n\s*\n/)
        .map((p) => '<p>' + inline(p.replace(/\n/g, ' ')) + '</p>').join('') + '</blockquote>');
    }
    quote = [];
  };
  const end = () => { endPara(); endLists(); endQuote(); };

  for (const line of lines) {
    if (code) {
      if (/^```/.test(line)) { out.push('<pre>' + code.join('\n') + '</pre>'); code = null; } else code.push(line);
      continue;
    }
    let m;
    if (/^```/.test(line)) { end(); code = []; continue; }
    if ((m = /^&gt; ?(.*)$/.exec(line))) { endPara(); endLists(); quote.push(m[1]); continue; }
    endQuote();
    if (!line.trim()) { endPara(); endLists(); continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      end();
      const h = Math.min(m[1].length + 1, 4);      // the page owns the h1
      out.push('<h' + h + '>' + inline(m[2]) + '</h' + h + '>');
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { end(); out.push('<hr>'); continue; }
    if ((m = ITEM.exec(line))) {
      endPara();
      const indent = m[1].length;
      const tag = /\d/.test(m[2]) ? 'ol' : 'ul';
      while (lists.length && indent < lists[lists.length - 1].indent) endLists(lists.length - 1);
      const top = lists[lists.length - 1];
      if (top && indent === top.indent && tag === top.tag) out.push('</li><li>');
      else {
        if (top && indent === top.indent) endLists(lists.length - 1);
        lists.push({ indent, tag });
        out.push('<' + tag + '><li>');
      }
      out.push(inline(m[3]));
      continue;
    }
    if (lists.length && /^\s/.test(line)) { out.push(' ' + inline(line.trim())); continue; }
    endLists();
    para.push(line.trim());
  }
  if (code) out.push('<pre>' + code.join('\n') + '</pre>');
  end();
  return out.join('\n');
}

/* ------------------------------------------------------------------------- pages */
const STYLE = `<style>
  .pd { max-width:680px; margin:0 auto; font-size:17px; line-height:1.55; overflow-wrap:break-word; }
  .pd h1 { font-size:22px; line-height:1.3; }
  .pd h2 { font-size:15px; margin:28px 0 10px; }
  .pd h3, .pd h4 { font-size:17px; margin:22px 0 8px; }
  .pd img { display:block; width:100%; height:auto; margin:8px 0; border-radius:6px; }
  .pd blockquote { margin:0 0 16px; padding:0 0 0 14px; border-left:3px solid #2a3646; color:#8fa2b3; }
  .pd code { font-family:ui-monospace,Consolas,monospace; font-size:15px; background:#111823; padding:1px 4px; border-radius:3px; }
  .pd pre code, .pd pre { font-size:14px; }
  .pd hr { border:0; border-top:1px solid #1c2531; margin:24px 0; }
  .pd ul, .pd ol { padding-left:22px; }
  .item { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:14px 16px; margin:0 0 12px; }
  .item h3 { margin:0 0 6px; }
  .item p, .item ul { margin:6px 0; }
  .lbl { color:#8fa2b3; font-size:13px; text-transform:uppercase; }
  a.rep { display:block; text-decoration:none; }
  a.rep span { display:block; color:#8fa2b3; font-size:14px; }
  .note-form { margin:12px 0 0; }
  .note-form summary, .pd button.send { display:inline-block; cursor:pointer; list-style:none; padding:9px 16px;
    border:1px solid #2a3646; border-radius:6px; background:#0b0f14; color:#5fb3d9; font:inherit; }
  .note-form summary::-webkit-details-marker { display:none; }
  .note-form textarea { display:block; box-sizing:border-box; width:100%; margin:10px 0; padding:10px;
    font:17px/1.45 -apple-system,Segoe UI,sans-serif; background:#0b0f14; color:#d7e0e8;
    border:1px solid #2a3646; border-radius:6px; }
  .said { border-left:3px solid #2a3646; padding:2px 0 2px 12px; margin:10px 0; }
  .said div { white-space:pre-wrap; }
  .said span { color:#8fa2b3; font-size:13px; }
  .said b { color:#d9a85f; font-size:13px; margin-left:8px; }
</style>`;

function page(title, body, status, url) {
  return html('<!doctype html><html><head><meta charset="utf-8">' + PAGE_HEAD + STYLE
    + '<title>' + esc(title) + ' — Reactor Dynamics</title></head><body>' + nav('pending', url)
    + '<div class="pd">' + body + '</div></body></html>', status || 200,
  { 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'same-origin' });
}

// { index } | { missing:true } | { error }. Never throws: a broken upload is a line, not a 500.
async function readIndex(env) {
  try {
    const obj = await env.BUNDLES.get('pending/index.json');
    if (!obj) return { missing: true };
    const j = JSON.parse(await obj.text());
    const objects = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object') : null);
    const waiting = objects(j && j.waiting), reports = objects(j && j.reports);
    if (!waiting || !reports) return { error: 'index.json needs a "waiting" list and a "reports" list' };
    return { index: { waiting, reports } };
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}

// { notes: newest first } | { error }.
async function readNotes(env) {
  try {
    const keys = [];
    let cursor;
    do {
      const listed = await env.BUNDLES.list({ prefix: NOTE_PREFIX, limit: 1000, cursor });
      for (const o of listed.objects) keys.push(o.key);
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
    const newest = keys.sort().reverse().slice(0, NOTES_SHOWN);
    let read = [];
    try {
      const obj = await env.BUNDLES.get('pending/notes_read.json');
      if (obj) read = JSON.parse(await obj.text()).read || [];
    } catch (e) { /* unreadable marks show a note as New, which is the safe direction */ }
    const notes = await Promise.all(newest.map(async (key) => {
      try {
        const n = JSON.parse(await (await env.BUNDLES.get(key)).text());
        return { about: n.about, id: n.id, text: n.text, time: n.time, isNew: read.indexOf(key) === -1 };
      } catch (e) {
        return { about: 'general', text: '(could not read ' + key + ')', time: '', isNew: true };
      }
    }));
    return { notes };
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}

const isId = (id) => typeof id === 'string' && REPORT_ID.test(id);
/* This page counts nothing, but the site picked on the others goes through it. o.url is missing where a note is put back after a sign-in. */
const siteOn = (o) => (o.url ? siteQs(readSite(o.url)) : '');
const reportHref = (id, more) => '?view=pending&amp;report=' + id + more;
const targetOf = (n) => (n.about === 'general' ? 'general' : n.about + ':' + n.id);

function noteList(notes) {
  return notes.map((n) => {
    const when = String(n.time || '').slice(0, 19).replace('T', ' ');
    return '<div class="said"><span>' + esc(when ? etFull(when) : '') + '</span>'
      + (n.isNew ? '<b>New</b>' : '') + '<div>' + esc(n.text) + '</div></div>';
  }).join('');
}

/* <details> is the "Leave a note" button: it opens with no JavaScript. `draft` is the text of a
 * note that did not save, so it comes back open, with the reason, and nothing typed is lost. */
function noteForm(about, draft, more) {
  const mine = draft && draft.about === about;
  return '<details class="note-form"' + (mine ? ' open' : '') + '><summary>Leave a note</summary>'
    + (mine ? '<p class="err">' + esc(draft.error) + '</p>' : '')
    + '<form method="post" action="/dashboard?view=pending' + more + '">'
    + '<input type="hidden" name="action" value="note">'
    + '<input type="hidden" name="about" value="' + esc(about) + '">'
    + '<textarea name="text" rows="5" required maxlength="' + NOTE_MAX + '" aria-label="Your note">\n'
    + (mine ? esc(draft.text) : '') + '</textarea>'
    + '<button type="submit" class="send">Send</button></form></details>';
}

const SAVED = '<p class="warn" role="status">Note saved.</p>';
const intro = '<p class="muted">Notes are read the next time Claude is working, not instantly.</p>';

async function listPage(env, opts) {
  const o = opts || {}, more = siteOn(o);
  const read = await readIndex(env);
  const said = await readNotes(env);
  const notes = said.notes || [];
  const idx = read.index || { waiting: [], reports: [] };

  const line = (label, value) => (value ? '<p><span class="lbl">' + label + '</span><br>' + words(value) + '</p>' : '');
  const shown = {};      // targets that have a place on this page or a report page
  idx.reports.forEach((r) => { if (isId(r.id)) shown['report:' + r.id] = true; });
  const items = idx.waiting.map((w) => {
    const options = Array.isArray(w.options) ? w.options : [];
    const about = isId(w.id) ? 'item:' + w.id : null;
    if (about) shown[about] = true;
    return '<div class="item"><h3>' + esc(w.title) + '</h3>'
      + line('Decide', w.decide)
      + (options.length ? '<p class="lbl">Options</p><ul>' + options.map((x) => '<li>' + words(x) + '</li>').join('') + '</ul>' : '')
      + line('My pick', w.pick)
      + line('With no answer', w.default)
      + (isId(w.report) ? '<p><a href="' + reportHref(w.report, more) + '">Read the report &rarr;</a></p>' : '')
      + (about ? noteList(notes.filter((n) => targetOf(n) === about)) + noteForm(about, o.draft, more) : '')
      + '</div>';
  }).join('');
  const rows = idx.reports.map((r) => {
    const inner = esc(r.title) + '<span>' + esc(r.date) + ' · ' + esc(r.status) + '</span>';
    return '<div class="item">' + (isId(r.id)
      ? '<a class="rep" href="' + reportHref(r.id, more) + '">' + inner + '</a>' : inner) + '</div>';
  }).join('');

  // A draft with no box of its own on this page (reports have theirs elsewhere) lands in the general box, never nowhere.
  const draft = o.draft && (!shown[o.draft.about] || /^report:/.test(o.draft.about))
    ? { about: 'general', text: o.draft.text, error: o.draft.error } : null;
  // General notes, and any note whose item or report has since left the list.
  const loose = notes.filter((n) => n.about === 'general' || !shown[targetOf(n)]);

  let body = '<h1>Pending</h1>' + intro + (o.saved ? SAVED : '');
  if (read.error) body += '<p class="err">Could not read the pending list: ' + esc(read.error) + '</p>';
  else if (!idx.waiting.length && !idx.reports.length) body += '<p>Nothing pending.</p>';
  if (said.error) body += '<p class="err">Could not read your notes: ' + esc(said.error) + '</p>';
  body += noteForm('general', draft, more) + noteList(loose);
  if (idx.waiting.length || idx.reports.length) {
    body += '<h2>Waiting on you (' + idx.waiting.length + ')</h2>' + (items || '<p class="muted">Nothing.</p>')
      + '<h2>Reports</h2>' + (rows || '<p class="muted">None.</p>');
  }
  return page('Pending', body, o.status, o.url);
}

async function reportPage(env, id, opts) {
  const o = opts || {}, more = siteOn(o);
  const back = '<a class="backlink" href="?view=pending' + more + '">&larr; all pending</a>';
  const notFound = () => page('Not found', back + '<p>Not found.</p>', 404, o.url);
  if (!isId(id)) return notFound();
  let text;
  try {
    const obj = await env.BUNDLES.get('pending/' + id + '.md');
    if (!obj) return o.draft ? listPage(env, o) : notFound();
    text = await obj.text();
  } catch (e) {
    if (o.draft) return listPage(env, o);      // it still has a box for the typed text
    return page('Pending', back + '<p class="err">Could not read this report: ' + esc((e && e.message) || e) + '</p>', 200, o.url);
  }
  const read = await readIndex(env);
  const meta = (read.index ? read.index.reports.find((r) => r.id === id) : null) || null;
  const title = meta ? String(meta.title) : id;
  // A report that opens with its own "# heading" would print the title twice.
  if (meta) text = text.replace(/^\uFEFF?\s*#\s[^\n]*\n?/, '');
  let notes = '';
  if (meta || o.draft) {
    const said = await readNotes(env);
    notes = '<hr>' + (said.error ? '<p class="err">Could not read your notes: ' + esc(said.error) + '</p>'
      : noteList(said.notes.filter((n) => targetOf(n) === 'report:' + id)))
      + noteForm('report:' + id, o.draft, more) + intro;
  }
  return page(title, back + (o.saved ? SAVED : '') + '<h1>' + esc(title) + '</h1>'
    + (meta ? '<p class="muted">' + esc(meta.date) + ' · ' + esc(meta.status) + '</p>' : '')
    + markdown(text) + notes, o.status, o.url);
}

async function image(env, name) {
  const none = () => html('not found', 404);
  if (!IMG_NAME.test(name)) return none();
  let obj;
  try { obj = await env.BUNDLES.get('pending/img/' + name); } catch (e) { return none(); }
  if (!obj) return none();
  return new Response(obj.body, {
    headers: {
      'Content-Type': IMG_TYPE[name.slice(name.lastIndexOf('.') + 1)],
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

/* The one write. The CALLER has already checked the session. A refusal or a failure answers with
 * the page holding the typed text; success is a 303, so a refresh cannot send it twice. */
export async function pendingNote(env, url, request, form) {
  if (request.headers.get('Origin') !== url.origin) return html('refused: not sent from this page', 403);
  if (!env.BUNDLES) return html('no bucket bound', 503);
  const about = String(form.get('about') || '');
  const text = String(form.get('text') || '').replace(/\r\n?/g, '\n').trim();
  const m = /^(item|report):(.*)$/.exec(about);
  const reportId = m && m[1] === 'report' && isId(m[2]) ? m[2] : null;
  const refuse = (error, status) => {
    const opts = { draft: { about, text, error }, status, url };
    return reportId ? reportPage(env, reportId, opts) : listPage(env, opts);
  };

  let kind = 'general', id = '', title = '';
  if (about !== 'general') {
    const read = await readIndex(env);
    if (read.error) return refuse('Not saved: the pending list could not be read. Try Send again.', 503);
    const list = m && read.index ? read.index[m[1] === 'item' ? 'waiting' : 'reports'] : [];
    const found = m && isId(m[2]) ? list.find((x) => x.id === m[2]) : null;
    if (!found) {
      return listPage(env, { draft: { about: 'general', text, error: 'Not saved: that item is no longer on the list. Send it as a general note.' }, status: 400, url });
    }
    kind = m[1]; id = m[2]; title = String(found.title || '');
  }
  if (!text) return refuse('Not saved: the note is empty.', 400);
  if (text.length > NOTE_MAX) return refuse('Not saved: ' + text.length + ' characters, the limit is ' + NOTE_MAX + '.', 400);

  const time = new Date().toISOString();
  const rnd = new Uint8Array(8);
  crypto.getRandomValues(rnd);
  const key = NOTE_PREFIX + time.replace(/:/g, '-') + '-'
    + Array.from(rnd, (b) => b.toString(16).padStart(2, '0')).join('') + '.json';
  try {
    await env.BUNDLES.put(key, JSON.stringify({ v: 1, about: kind, id, title, text, time }),
      { httpMetadata: { contentType: 'application/json' } });
  } catch (e) {
    return refuse('Not saved: ' + String((e && e.message) || e) + '. Your text is still here; try Send again.', 503);
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/dashboard?view=pending' + (reportId ? '&report=' + reportId : '') + siteQs(readSite(url)).replace('&amp;', '&') + '&saved=1',
      'Cache-Control': 'no-store',
    },
  });
}

// A note typed before the session ran out, back in its box after signing in. Nothing is saved.
export async function pendingDraft(env, about, text, error) {
  const opts = { draft: { about, text, error } };
  const m = /^report:(.*)$/.exec(about);
  if (!env.BUNDLES) return html('no bucket bound', 503);
  return m && isId(m[1]) ? reportPage(env, m[1], opts) : listPage(env, opts);
}

export async function pendingPage(env, url) {
  if (!env.BUNDLES) return html('no bucket bound', 503);
  const img = url.searchParams.get('img');
  if (img !== null) return image(env, img);
  const opts = { url, saved: url.searchParams.get('saved') === '1' };
  const report = url.searchParams.get('report');
  if (report !== null) return reportPage(env, report, opts);
  return listPage(env, opts);
}
