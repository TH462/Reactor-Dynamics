#!/usr/bin/env node
/* Regenerate GUIDED_STARTS in worker/src/usage.js from the authored guided-start lists.
 *
 * The Worker cannot load scenarios/, so it carries a copy of each list's title and row text
 * for the dashboard's guided-scenario funnel. test/run_usage_page.js reddens when the copy
 * drifts from RD.FREE_PLAY_STARTS, and every edit to a list's wording drifts it (rc30's first
 * aggregate, 2026-12-15). Run this after any change to scenarios/start_*.js text:
 *
 *   node tools/gen_guided_starts.js          rewrite the block in place
 *   node tools/gen_guided_starts.js --check  exit 1 if the block is stale, change nothing
 *
 * The list of start files is discovered (scenarios/start_*.js), so a new guided start is
 * picked up without editing this script. Then redeploy the Worker for the dashboard to show it. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const USAGE = path.join(ROOT, 'worker', 'src', 'usage.js');

globalThis.RD = globalThis.RD || {};
fs.readdirSync(path.join(ROOT, 'scenarios'))
  .filter(f => /^start_.*\.js$/.test(f)).sort()
  .forEach(f => require(path.join(ROOT, 'scenarios', f)));

const starts = RD.FREE_PLAY_STARTS || {};
const ids = Object.keys(starts).filter(id => starts[id].list).sort();
let out = 'export const GUIDED_STARTS = {\n';
ids.forEach(id => {
  const L = starts[id].list, rows = [];
  L.parts.forEach(p => p.rows.forEach(r => rows.push(r[1])));
  out += '  ' + id + ': { title: ' + JSON.stringify(L.title) + ', rows: [\n';
  rows.forEach(t => { out += '    ' + JSON.stringify(t) + ',\n'; });
  out += '  ] },\n';
});
out += '};';

const src = fs.readFileSync(USAGE, 'utf8');
const a = src.indexOf('export const GUIDED_STARTS = {');
const b = src.indexOf('\n};', a);
if (a < 0 || b < 0) { console.error('GUIDED_STARTS block not found in ' + USAGE); process.exit(2); }
const next = src.slice(0, a) + out + src.slice(b + 3);
if (process.argv.includes('--check')) {
  if (next !== src) { console.error('GUIDED_STARTS is stale: run node tools/gen_guided_starts.js'); process.exit(1); }
  console.log('GUIDED_STARTS is current (' + ids.length + ' starts).');
} else {
  fs.writeFileSync(USAGE, next);
  console.log('GUIDED_STARTS rewritten (' + ids.length + ' starts: ' + ids.join(', ') + ').');
}
