/*
 * tools/manual_tables.js — finds the checked parts of the operator manual, wherever they sit.
 *
 * The runners used to open a chapter by file name and look for a heading. That broke every time a
 * table moved. Now a checked table carries a MARKER on its own line directly above it:
 *
 *     <!-- check:trips -->
 *     | Instrument / condition | Direction | Setpoint | Notes |
 *
 * The renderer drops comments (ui/md_render.js), tools/pack_manuals.js leaves check: lines out of the
 * in-app copy, and tools/stamp_manual_revision.js ignores them in its digests, so a marker is no edit
 * to the manual's content. The same marker may sit on several tables: their rows are read together,
 * so one table can be split over two chapters. The runner that owns the marker fails when a row it
 * expects is not found, which is what a lost marker looks like.
 *
 *     check:NAME         the pipe table directly below (only blank or comment lines between)
 *     check:NAME a b c   the same, with words for the runner that the player should not read, such as the
 *                        internal names of the columns of check:initial-conditions
 *     check:failure IDS  the section it sits in covers these casualties (run_manual_commands)
 *     was 03 §7.2, 06 §3.0   directly under a heading: this section replaces those old ones. The
 *                        board's links (RD.manualFind, ui/md_render.js) and run_manual_rev follow it
 *     manual-record      near the top of a Blueprint/ file: text that left the player's manual and is
 *                        still checked
 *
 * Names in use: README of the set is Blueprint/MANUAL_REWRITE.md.
 * RD_MANUAL_DIR / RD_RECORD_DIR point a run at other folders (drafts, injections).
 *
 * THE PLAYER'S MANUAL is what tools/pack_manuals.js packs (DOCS), and nothing else: a chapter nobody
 * added to DOCS is a chapter the player cannot open. Only a DRAFT folder (RD_MANUAL_DIR, no revision
 * history in it) counts its ch<N>_ files as the player's, because they are not in DOCS yet.
 */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..');
var DIR = process.env.RD_MANUAL_DIR ? path.resolve(process.env.RD_MANUAL_DIR) : path.join(ROOT, 'Manuals');
var RECORD = process.env.RD_RECORD_DIR ? path.resolve(process.env.RD_RECORD_DIR) : path.join(ROOT, 'Blueprint');
var HISTORY = '00_REVISION_HISTORY.md';
var DRAFT = !!process.env.RD_MANUAL_DIR && !fs.existsSync(path.join(DIR, HISTORY));
/* Working notes and the revision history are not manual text. */
var NOT_MANUAL = /^(00_REVISION_HISTORY|ISSUES_AND_FINDINGS|CAMPAIGN_)/;
var MARKER_LINE = /^<!-- (check:|was \d\d |manual-record).*-->[ \t]*$/;
var CHECK_LINE = /^<!-- check:.*-->[ \t]*$/;

function mdFiles(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(function (f) { return /\.md$/.test(f); }).sort() : [];
}
var cache = null;
/* Every document whose text the checks read: { file, path, text, lines, player }. */
function docs() {
  if (cache) return cache;
  var packed = require('./pack_manuals.js').DOCS;
  function load(dir, f, player) {
    var p = path.join(dir, f), t = fs.readFileSync(p, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
    return { file: f, path: p, text: t, lines: t.split('\n'), player: player };
  }
  cache = mdFiles(DIR).filter(function (f) { return !NOT_MANUAL.test(f); })
    .map(function (f) { return load(DIR, f, packed.indexOf(f) !== -1 || (DRAFT && /^ch\d+_/.test(f))); })
    .concat(mdFiles(RECORD).map(function (f) { return load(RECORD, f, false); })
      .filter(function (d) { return d.lines.slice(0, 12).indexOf('<!-- manual-record -->') !== -1; }));
  return cache;
}
/* The lines of every table under check:NAME, header first: [{ text, file, lineNo, player, table, args }]. */
function table(name) {
  var out = [], n = 0;
  docs().forEach(function (d) {
    d.lines.forEach(function (l, i) {
      var w = /^<!-- check:(.*?) *-->\s*$/.exec(l), args = w ? w[1].split(/\s+/) : [];
      if (args.shift() !== name) return;
      var k = i + 1;
      while (k < d.lines.length && (/^\s*$/.test(d.lines[k]) || MARKER_LINE.test(d.lines[k]))) k++;
      for (; k < d.lines.length && d.lines[k].charAt(0) === '|'; k++)
        out.push({ text: d.lines[k], file: d.file, lineNo: k + 1, player: d.player, table: n, args: args });
      n++;
    });
  });
  return out;
}
module.exports = { docs: docs, table: table, DIR: DIR, DRAFT: DRAFT, HISTORY: HISTORY, MARKER_LINE: MARKER_LINE, CHECK_LINE: CHECK_LINE };
