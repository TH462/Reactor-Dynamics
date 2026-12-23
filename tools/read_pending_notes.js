#!/usr/bin/env node
/*
 * read_pending_notes.js — the notes left on the dashboard's Pending page, newest first.
 *
 *   env -u CLOUDFLARE_API_TOKEN node tools/read_pending_notes.js [--mark-read]
 *
 * Reads R2 through the temporary remote reader of tools/fetch_bug_reports.js (see its header).
 * --mark-read records the notes just printed in pending/notes_read.json, which takes their "New"
 * mark off the page. A note object is never changed or deleted. Nothing is saved in the repo.
 *
 * A note is pending/notes/<UTC time>-<random>.json:
 *   { "v":1, "about":"general"|"item"|"report", "id":"", "title":"", "text":"", "time":"<ISO>" }
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const READ_KEY = 'pending/notes_read.json';

/* `read(query)` answers like the temporary reader: ?prefix= lists, ?key= returns the object. */
async function collect(read) {
  const json = async (q) => JSON.parse((await read(q)).toString('utf8'));
  const list = async (prefix) => (await json('?prefix=' + encodeURIComponent(prefix))).objects.map((o) => o.key);
  const keys = (await list('pending/notes/')).sort().reverse();
  const marked = (await list(READ_KEY)).indexOf(READ_KEY) === -1 ? []
    : (await json('?key=' + encodeURIComponent(READ_KEY))).read;
  const notes = [];
  for (const key of keys) {
    notes.push(Object.assign(await json('?key=' + encodeURIComponent(key)), { key, isNew: marked.indexOf(key) === -1 }));
  }
  return { notes, marked };
}

function format(n) {
  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
  return (n.isNew ? 'NEW  ' : '     ') + clean(n.time) + '  '
    + (n.about === 'general' ? 'general' : clean(n.about) + ' ' + clean(n.id) + ' "' + clean(n.title) + '"')
    + '\n' + clean(n.text).split('\n').map((l) => '       ' + l).join('\n');
}

async function main(argv) {
  const mark = argv.indexOf('--mark-read') !== -1;
  const { withReader, get, BUCKET } = require('./fetch_bug_reports.js');
  const found = await withReader((port) => collect((q) => get(port, q)));
  if (!found.notes.length) { console.log('No notes.'); return 0; }
  found.notes.forEach((n) => console.log(format(n) + '\n'));
  console.log(found.notes.filter((n) => n.isNew).length + ' new of ' + found.notes.length);
  if (!mark) return 0;

  const { wrangler } = require('./push_pending.js');
  const read = Array.from(new Set(found.marked.concat(found.notes.map((n) => n.key))));
  const tmp = path.join(os.tmpdir(), 'rd-notes-read-' + process.pid + '.json');
  fs.writeFileSync(tmp, JSON.stringify({ read }));
  const r = wrangler(['r2', 'object', 'put', BUCKET + '/' + READ_KEY, '--file', tmp, '--content-type', 'application/json']);
  fs.rmSync(tmp, { force: true });
  if (r.status !== 0) { console.error('Could not mark read:\n' + (r.stderr || r.stdout || String(r.error))); return 1; }
  console.log('Marked read.');
  return 0;
}

module.exports = { collect, format };
if (require.main === module) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message || e); process.exit(2); });
}
