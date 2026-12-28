---
name: manual-edit
description: The three-step procedure for any content change under Manuals/ (revision-history row at the top, chapter-qualified with a §; stamp_manual_revision.js; pack_manuals.js) so run_manual_rev.js stays green, plus the pending-row rule (the revision number never advances until a release), the gates on the manual's numbers, and the silent-drop merge trap. Use whenever editing, adding or merging anything in Manuals/*.md, or when run_manual_rev / run_manual_setpoints / run_manual_commands / run_manual_units goes red.
---

# Editing the operator manuals (`Manuals/`)

Moved out of `CLAUDE.md` 2026-10-18. Owner quotes: `Blueprint/RULINGS.md`.

## Three steps, in order — or `run_manual_rev.js` reddens

1. **Extend the pending (top) row of the table in `Manuals/00_REVISION_HISTORY.md`** with a new
   lettered item (newest first — the set revision is set-wide, one number for every stamped file: `README.md`, `ch1`-`ch8` and `12`).
   **Do not open a new revision row for an edit.** A new row is opened only by a release; if the
   top row is a released one, the release procedure opens the next. The revision number advances only at a release (owner,
   2026-08-06: "The revision number only matters during a release to the website. Revision numbers
   should never go up until a release happens."). The newest row is the pending one and extends
   until the next release; that is also how a revision-number collision between two lanes
   resolves (Rev 13 shipped thirteen lettered items for that reason). **Read the top row for the
   current number — never a number written in a doc** (one written in `CLAUDE.md` rotted two
   revisions behind the table).
2. **`node tools/stamp_manual_revision.js`** propagates it and re-seals the content digests.
3. **`node tools/pack_manuals.js`** so the in-app copy carries it. (`tools/hook_repack_manuals.js`
   runs as a `PostToolUse` hook on Edit/Write and repacks; run it by hand if in doubt.)

The digest is the point: **editing a chapter without recording it is a red gate** — six changes
(#247, #248, #251, #260 ×2, the gpm scale fix, #263) were once missing from the history while
ten chapters still read `Revision: 0`.

## Write the row chapter-qualified

`run_manual_rev`'s content canary **only sees what a revision row NAMES**. Write rows with the
chapter and a `§`, spelled **`ch2 §2.4.4`** for the eight chapters and `12 §12.4c` for the development
physics document. "Ch 2 §2.4" is not read. A chapter edited in the MIDDLE by two lanes resolves
in one lane's favour **saying nothing** — a 2026-08-03 merge dropped a whole §5.5 while the
digests re-sealed around it. **After any `Manuals/` merge, grep the chapter for what you wrote.**
`Blueprint/LANES.md` §6.

## What gates the manual, and what does not

Runners gate the manual's NUMBERS against the engine; **nothing gates its PROSE** (#532). A checked table
is found by the marker line above it (`<!-- check:trips -->`, `tools/manual_tables.js`), never by file
name. The player's tables are in `Manuals/ch1`-`ch8`; development tables (instrument names, commands,
rows marked NOT MODELLED) are in `Blueprint/PLANT_DATA.md`. Keep the marker with its table.

- `run_manual_setpoints` — trips, blocks, rod stops, automatic actions, alarms, starting conditions and
  normal readings.
- `run_manual_commands` — `check:commands` and `check:failure` against the command registries (#570).
- `run_reactivity` — the boron table and rod drive figures.
- `run_manual_units` — US customary first with SI in parentheses across the manual and the
  board-facing copy (`ui/manual_procedures.js`, `ui/diagram/board/pwr_board_inspect.js`).
  Temperature DIFFERENCES and RATES convert ×9/5 with no offset (41 °C of subcooling is 73.8 °F,
  not 105.8; 21.8 °C/hr is 39.2 °F/hr).
- **Every change of text, in the manual or on the board, also runs `node test/run_all.js --only run_manual_new_board,run_board_words`**: they hold
  the new board's second form of each passage, and a reworded line reddens them (both slipped to GitHub in 1.12.0-rc5).
- `run_inspect` — every **Manual §** link lands. A section that moves or goes needs
  `<!-- was OLD § -->` under its new heading, or the board's cite changed with it.

A setpoint, action or initial condition that drifts reddens a gate; a described BEHAVIOUR or a
procedure's reasoning does not — #532 found six sites teaching an ESF arm that never existed.
**Grep the manual for the subject of every ruling and board change**, and add the coverage-map
entry when you add a row: coverage is asserted, not discovered.

The files in `DOCS` (`tools/pack_manuals.js`) ARE the PWR manual; `pack_manuals.js` builds the in-app copy; `RD.MANUAL` for the
PWR is a stub. Checklists carry no SI (owner ruling 2026-09-06); the manuals keep US-first with SI.

## Writing rules

The manual: `Blueprint/MANUAL_REWRITE.md` §1 and §4. Other player-facing text: `Blueprint/STYLE_GUIDE.md`; checklist steps:
`Blueprint/CHECKLIST_WRITING_GUIDE.md` (both advisory). Two registers for every label —
Learning (plain language) and Industry (real plant terminology). Modes are written *Mode N,
Name*. Where a simplification understates reality, say so plainly.
