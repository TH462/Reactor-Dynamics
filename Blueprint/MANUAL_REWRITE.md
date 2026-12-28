# Rewriting the operator manual: outline, writing rules, fact ledger

For the chapter writers and for the helper who joins the chapters. Expires when the new manual ships.
Owner's words: `RULINGS.md`, "Design criteria", 2026-12-23. All plant numbers here were measured or read
from the code on develop d930e457. **The rc32 branches change several of them (pressurizer heat loss
above all): measure again before you print one.**

## 1. The rule for every sentence

Keep a fact when the player needs it to act, to read the board, or to see the reason for what the plant did.
Move everything else to the record (§3): sources and document numbers, random seeds, internal names, issue
numbers, and how the model changed over time. Nothing is deleted.

## 2. The eight chapters

Write drafts in `Manuals/new/`. No manual check and no pack reads that folder
(only `run_hardrules` does, for dated quotes). Test one with
`RD_MANUAL_DIR=Manuals/new node test/run_manual_setpoints.js` (it reddens for tables other writers
own). In a draft folder the `ch` files count as the player's manual, and `run_manual_units` checks only the
figures it finds. In `Manuals/` itself only the files in the pack's list `DOCS` count.
Use these file names: the `ch` prefix keeps them apart from the old two-digit chapter numbers.

| File | Section | Words | Fed by (old chapter and section) | Checked tables it carries |
|---|---|---|---|---|
| `ch1_first_ten_minutes.md` (800) | 1.1 Open and look around | 200 | 02 §2, §3 | |
| | 1.2 Change the load | 250 | 02 §10, 04 N07 | |
| | 1.3 Trip the reactor | 200 | 02 §10, 03 §3.5 | |
| | 1.4 Where to go next | 150 | README, 02 §5 | |
| `ch2_board_reactor.md` (6,000) | 2.1 How the board works: tiles, cards, button colors, AUTO and MANUAL, warnings before a control acts | 800 | 02 §3, §4.3, §8.1; 03 §2 | |
| | 2.2 Rods and SCRAM | 1,000 | 03 §3, §14.3 | |
| | 2.3 Power, startup counters and trip blocks | 700 | 03 §4 | |
| | 2.4 Pressurizer (the approved sample) | 1,440 | 03 §5, §6.1–6.4; 04 N10 | |
| | 2.5 Coolant volume and boron | 800 | 03 §7; 04 N09, N11 | |
| | 2.6 Coolant pump and flow | 260 | 03 §8; 04 N13 | |
| | 2.7 Emergency injection, accumulators, shutdown cooling | 700 | 03 §11, §17.4 | |
| | 2.8 Containment readings | 300 | 03 §6.5; 06 A36–A42 | |
| `ch3_board_steam.md` (4,500) | 3.1 Steam generator and feedwater | 900 | 03 §9; 04 N12 | |
| | 3.2 Auxiliary feedwater | 500 | 03 §10 | |
| | 3.3 Steam dump, atmospheric dump, main steam valve | 900 | 03 §9.2, §12.3, §17.5 | |
| | 3.4 Turbine and generator | 900 | 03 §12; 05 §6; 09 §10 | |
| | 3.5 Condenser and cooling water | 400 | 03 §13 | |
| | 3.6 Speed, chart, saving, settings, failures menu, keys | 900 | 02 §4, §6, §7, §11; 03 §15 | |
| `ch4_how_it_works.md` (3,000) | 4.1 The energy path, and the nine couplings (`CURRICULUM.md` Tier A) | 1,500 | 01 §3; 12 §4–§9 | |
| | 4.2 Heat after shutdown, xenon, boiling and level | 600 | 12 §4.5, §4.6, §7 | |
| | 4.3 What a gauge shows and what is true (put `<!-- was 03 §16.0 -->` here: every gauge links to it) | 400 | 12 §10, §11; 01 §7; 03 §16 | |
| | 4.4 How this differs from a real plant (§6 below) | 500 | 01 §8; 12 §12–§14; README "Scope disclaimer" | |
| `ch5_running.md` (5,000) | 5.1 The five plant modes | 300 | 05 §2; 01 §5 | |
| | 5.2 Cold to hot | 1,300 | 04 N01, N02; 05 §3 | |
| | 5.3 Hot to critical, and onto the grid | 1,300 | 04 N03–N06; 03 §17.1; 09 §7.5 | |
| | 5.4 Change power | 700 | 04 N07, N08; 03 §17.2 | |
| | 5.5 Shut down and cool down | 1,400 | 04 N14, N15; 05 §4 | |
| `ch6_when_things_go_wrong.md` (6,500) | 6.1 The first minute, whatever happened | 200 | 06 §2; 07 §3 | |
| | 6.2 Every alarm, all 58: name, when it comes on, what it means, first action (put `<!-- was 06 §3.0 -->` here: every alarm tile links to it) | 2,700 | 06 §3 and cards; 09 §4 | `check:alarms` |
| | 6.3 Every failure, half a page each | 3,300 | 07 E01–E24 | `check:failure` on each |
| | 6.4 Which failure is it? | 300 | 06 §4; 07 §5 | |
| `ch7_three_mile_island.md` (1,700) | 7.1 What happened | 700 | 08 §1–§5 | |
| | 7.2 How to play it, and the other scenarios | 800 | 02 §5.4–5.7 | |
| | 7.3 What this plant shows differently | 200 | 08 §6 | |
| `ch8_reference.md` (4,500) | 8.1 Normal readings at full power | 150 | 09 §1; 01 §2; 04 §3 | `check:normal-values` |
| | 8.2 What trips the reactor, what blocks a trip, what stops the rods | 600 | 09 §2 | `check:trips`, `permissives`, `rod-stops` |
| | 8.3 What the plant does by itself | 750 | 09 §3, §6 | `check:esf` |
| | 8.4 Starting conditions | 350 | 09 §11; 02 §5.3 | `check:initial-conditions` |
| | 8.5 Boron table and how to use it | 450 | 09 §7.5 | `check:ecc` |
| | 8.6 Limits: heatup rate, rods, load rate, fuel damage | 300 | 09 §5, §7, §8, §10 | |
| | 8.7 Procedure codes: one list, code, name, where to read it | 500 | 04 §2; 05 §5; 07 §2 | (run_procdocs reads the rows) |
| | 8.8 Word list | 1,400 | 10 | |

Total 32,000. Chapter 8 may hold a table and chapters 2, 3 and 5 may quote it, but **a number is stated
once and pointed to**, except where the player needs it in the middle of a step.

### Where the checked tables go

| Marker | Player's table | Development table |
|---|---|---|
| `check:alarms` | ch 6: `Alarm` (the words on the tile), `Comes on at`, `Priority`; other columns are free. All 58 | `PLANT_DATA.md`: today's two tables, with ID, instrument, direction, plus the 16 they lack |
| `check:trips`, `permissives`, `rod-stops`, `esf` | ch 8: the rows the plant acts on, keeping today's first cell word for word and a **bold** US value | `PLANT_DATA.md`: the ten **NOT MODELLED** rows, under the same marker |
| `check:initial-conditions` | ch 8: the starts on the menu; the marker lists the internal names: `<!-- check:initial-conditions hot_full_power low_power hot_zero_power cold_shutdown -->` | `PLANT_DATA.md`: the other starts, keeping all 30 rows. The player's table must keep Tavg, pressure, subcooling, both levels, boron and control bank |
| `check:normal-values`, `check:ecc` | ch 8 | none |
| `check:decay-groups`, `check:decay-times` | 12 §4.5, ch 4 | none |
| `check:commands`, `check:rod-drive` | none | `PLANT_DATA.md` |
| `check:flow-ratings` | none | stays in 12 §6.3 |
| `check:failure stuck_open_spray` | ch 6, on its own line under each failure's heading | none |

## 3. Where every old section goes

"Record" means the old file, moved whole and unedited to `Blueprint/manual_record/`. Nothing is
deleted and the revision history still resolves (`run_manual_rev` looks there).
Development documents: **12** = `Manuals/12_SIM_PHYSICS.md`, which stays where it is and leaves the
pack; **PLANT_DATA** = `Blueprint/PLANT_DATA.md`, new, marked `<!-- manual-record -->`, holding the tables
above. `Manuals/00_REVISION_HISTORY.md` also stays in place and leaves the pack.

| Old section | Goes to | Of which duplicate |
|---|---|---|
| README | ch 1 (order of reading), ch 8 (units), ch 4.4 ("Scope disclaimer"). README itself becomes the contents page, 150 words | "Where the numbers come from": of 12 §14 |
| 01 §1, §9, §10 | record | §9 of 08 |
| 01 §2 | ch 8.1 | of 09 §1 |
| 01 §3, §7 | ch 4.1, 4.3 | §7 of 12 §10 |
| 01 §4 | ch 2, ch 3 (one line each) | of 03 |
| 01 §5 | ch 5.1 | of 05 §2 |
| 01 §6 | ch 3.4 | of 05 §6 and 09 §10 |
| 01 §8 | ch 4.4 | of 12 §12 |
| 02 §1, §9, §12, §13 | record | |
| 02 §2, §3, §10 | ch 1; §3.1, §3.2 to ch 2.1 | §3.2 of 03 |
| 02 §4, §6, §7, §11 | ch 3.6; §4.3 to ch 2.1. How WARP works inside: 12 §2.1 | §7.3 of 03 §14 |
| 02 §5.1, §5.2 | ch 1.4 | |
| 02 §5.3 | ch 8.4 | of 09 §11 |
| 02 §5.4–5.7 | ch 7.2; measured timelines: record | §5.4 of 08 |
| 02 §8 | §8.1 ch 2.1; §8.2, §8.3 ch 1.4 | |
| 03 §1, §19 | record | |
| 03 §2–§8 | ch 2, as in §2 above; "why this is so" and dated measurements: record | §8.2 of 12 §6.5; §5.1 of 01 §2 |
| 03 §9, §10, §12, §13 | ch 3; condenser curve sources: record | parts of §12.3 of 12 §8.3; §13.1 of 12 §9 |
| 03 §11 | ch 2.7 | §11 of 12 §6.4 |
| 03 §14 | ch 2.1; §14.3 ch 2.2 | |
| 03 §15 | ch 3.6 | of 02 §7.2 |
| 03 §16 | ch 4.3, in general terms; each gauge's own range and lag: the board's description, from `ui/manual_data.js` | of 03 §3–§13 |
| 03 §17 | §17.1 ch 5.3; §17.2 ch 5.4; §17.3 ch 3.1; §17.4 ch 2.7; §17.5 ch 3.3 | |
| 03 §18 | PLANT_DATA | |
| 04 §1, §4, §5 | record (§5 lists sources) | |
| 04 §2 | ch 8.7 | |
| 04 N01–N08, N14, N15 | ch 5. The milestone tables and "measured" notes: record | |
| 04 N09–N13 | ch 2.4–2.6, ch 3.1 | of 03 §5, §7, §8, §9 |
| 04 §3 | ch 8.1 | of 09 §1 |
| 05 §1, §8, §9 | record | §8 of 05 §3, §4 |
| 05 §2 | ch 5.1 | |
| 05 §3, §4, §5 | ch 5.2–5.5 | of 04 N01–N15 |
| 05 §6, §7 | ch 3.4, ch 2.1 | of 09 §10; of 03 §14, §17.4 |
| 06 §1, §5 | record | |
| 06 §2 | ch 6.1 | |
| 06 §3 and cards A01–A52 | ch 6.2, one row each | setpoints of 09 §4 |
| 06 §4 | ch 6.4 | |
| 07 §1, §6 | record | |
| 07 §2 | ch 8.7; slider ranges to each failure in ch 6.3 | |
| 07 §3 | ch 6.1 | of 06 §2 |
| 07 E01–E24 | ch 6.3; sources and long timelines: record | |
| 07 §4, §5 | ch 7, ch 6.4 | §4 of 08 |
| 08 §1–§5 | ch 7.1, 7.2 | |
| 08 §6, §7 | ch 7.3 (three lines); the rest: record | |
| 09 §1–§4 | ch 8.1–8.3, ch 6.2; absent rows, sources, corrections: PLANT_DATA and record | |
| 09 §5–§8 | ch 8.3, 8.5, 8.6; §7.5's sources: 12 §4.3 | §6 of 03 §5 |
| 09 §9 | ch 2.3 (two lines) | of 12 §10.6 |
| 09 §10 | ch 3.4, ch 8.6 | of 03 §12.2 |
| 09 §11, §12 | ch 8.4, PLANT_DATA; notes: record | |
| 10 | ch 8.8, without the words the new text no longer uses | |
| 12, all | stays; ch 4 is written from it | |
| ISSUES_AND_FINDINGS | stays; it was never packed | |

## 4. How to write

From the sample the owner approved ("Looks ok.") and `STYLE_GUIDE.md`.

1. Order inside a section: what it is (two or three sentences), what you can do, what to watch, what
   happens at each value, how to do it, what goes wrong. Tables for looking up, sentences for reasons.
2. Short sentences: 20 words at most in a step, about 15 on average. One idea in each. Active voice.
3. Plain words. No metaphors, no jokes, no "simply", "slowly" or "adequate": give the number.
4. The words on the board, in bold and spelled as on the screen: **SET PZR PRESSURE**, not "Press SP
   box". The list is `CONTROL_LABEL_MAP` in `ui/diagram/board/pwr_board_wiring.js`. Check that a
   control is on the mounted board before you name it.
5. Spell out a short form the first time in each chapter: relief valve (PORV). Explain a technical
   word where it first appears.
6. US units first, SI in parentheses: 2235 psi (15.41 MPa). A difference or a rate has no 32 in it: a
   margin of 44 °F is 24.4 °C. The board reads absolute pressure and calls it psi. Convert the old text's psig, except where a tile itself reads psig (the relief tank).
7. Every plant number is stepped or read from the code on the tree you stand in. Say what happened, with
   the time it took. Do not write "measured", a date, a seed or a source.
8. Write what the plant does now. No "used to", no "corrected", no "since".
9. A heading a link can land on needs a number (`### 2.4.4 Changing pressure`).
10. Under a heading that replaces an old section the board links to, put
    `<!-- was 03 §5.2, 03 §5.3 -->` on its own line. The board cites 49 sections: 44 in 03, two in 05
    (`was 05 §PWR-T20`, `was 05 §PWR-T21`), three in 08 (§2.0, §3.2, §4.0) and, from `ui/app.js`, 03
    §16.0 and 06 §3.0. `run_inspect` names every one that has no home.

## 5. Checks: what reads the manual

Markers are found by `tools/manual_tables.js`. All were injected in a copy: table moved without its marker
(red), moved with it (green), one number changed (red), one row dropped (red).

| Check | Protects | Found it by | Finds it by now |
|---|---|---|---|
| `run_manual_setpoints` | trips, blocks, rod stops, automatic actions, alarms, starts, normal values against the plant | file 09, headings | seven markers, in any chapter; the rows the plant acts on must be in the player's manual |
| `run_manual_commands` | commands and casualties exist | file 03 `## 18.0`; file 07 `### Failure` | `check:commands`; `### Failure` in any chapter, or `check:failure` |
| `run_reactivity` | boron table, rod worth | file 09 | `check:ecc`, `check:rod-drive` |
| `run_manual_units` | every US and SI pair; pump ratings | all of `Manuals/`; file 12 | all manual text and `manual-record` files; `check:flow-ratings` |
| `run_manual_notmodelled` | no chapter teaches a function the plant lacks | file 09 as authority | the **NOT MODELLED** rows wherever they are; now also reads the rest of 09 |
| `run_manual_rev`, `stamp_manual_revision` | an edit is recorded; a named section exists | chapter number; at least 12 files | the pack's own list; `was` markers; `manual_record/` |
| `run_procdocs` | every procedure code is defined | heading or table row, any file | the same, plus `manual-record` files |
| `run_flags` | no page offers Lessons early | all files but 00 | the packed chapters |
| `run_inspect` | the board's and shell's links land | document id and section | the same, then `was` markers, as the app does (`RD.manualFind`) |
| `verify_e2e_ui` | the setpoint page renders | document id | the chapter with `check:trips` |
| `run_site_build`, `verify_site_layout` | web pages of the manual | the pack's list, at least 12; the 06 page | the pack's list, at least 12 until the joiner lowers it; the page with `check:alarms` |
| `pack_manuals`, `site/build_manuals` | in-app copy, web pages | `DOCS` list of names | unchanged: the joiner edits `DOCS`. `check:` lines are left out of the pack |
| `run_released_frozen`, `seal_released` | released revision rows | file 00 | unchanged: 00 stays |
| `run_portable`, `verify_late_load`, `hook_repack_manuals` | the packed copy loads, and is packed after an edit | the packed file; the folder | unchanged |
| `run_style`, `merge_audit`, `run_hardrules` | printed word counts; headings lost in a merge; dated quotes | whole folder | unchanged |
| `run_manual_controls`, `verify_manual_follow`, `verify_manual_data`, `verify_flags_ui` | walkthrough steps and the instrument list | not `Manuals/` text | unchanged |

**The plant the numbers are compared with** is the one that ships. `run_manual_setpoints` read the alarm table
of the shared configuration, where ROD LIMIT LO is 40 steps; the plant alarms at 10. It now asks the plant.
The other manual checks were searched for the same fault. `run_manual_units` reads `pwr_config` only to compare
it with the board's fallback scale; the pump ratings come from the plant. `verify_manual_data` and one tile text
in `run_inspect` read the shared configuration, where the plant changes nothing they use.

**Every alarm needs a row.** The plant has 58. Today 42 have a row in chapter 09, 15 have only a card in
chapter 06, and ROD LIMIT LO has neither: the check prints this count and names it as a declared gap. When chapter
06 leaves the pack, the cards and the declared gap stop counting and all 58 need a row in the player's table
and a row with instrument and direction somewhere. No one has to switch that on.

**A link that lands nowhere.** `run_inspect` is red when a section the board or `ui/app.js` links to has no
heading and no `was` marker. In the page such a link opens the contents and says the section is gone.

**Rows that can be dropped.** Before, no check noticed. Now every row of the trip, block, rod stop, automatic
action, alarm, normal value, boron, rod drive, rating and command tables is missed when it goes. Still weak:

- Starting conditions: all 30 rows must exist in one of the tables, but only 7 are compared with the plant. If the
  starts are split over two tables, one of the other 23 can go from one table unseen.
- Rod drive: speeds, both scram times and the insertion limit must be there, but their figures are not compared.
- A command added to the plant later needs no row.
- A number quoted in running text outside a marked table is checked for its conversion only.

**Markers and the rc32 merges.** Each of the 12 is one added line above a table heading, a line no rc32
branch touches. Simulated with the seven branches one after another: 4 conflicts in the chapters
with the markers, the same 4 without, and all 12 markers survive. The revision digests ignore
marker lines and the pack leaves them out, so neither 00 nor `ui/manual_md.js` changed. A marker lost
in a hand-resolved conflict reddens the check that owns it.

**For the joiner:** edit `DOCS` in `tools/pack_manuals.js` (drop `recentRevisions` with 00); give the
old web addresses redirects in `site/build_site.js` (`/manuals/03-controls-and-indications` and so on);
update the "Eleven chapters" line and the casualty link in `index.html`, the physics-chapter sentence in
`physics.html`, `DESC_OVERRIDE` in `site/build_manuals.js`, the section numbers in
`pwr_board_inspect.js` (the **Manual §** button prints them), the re-counted score of `run_site_build` and
its floor of 12 manual pages (the new set has 9), and the section numbers in `ui/app.js` (`manualDoc`).

## 6. How this differs from a real plant (list for ch 4.4)

Only differences that would mislead a player. The statements about **this** plant were measured or read from the
code on d930e457, except row 11. The statements about **real** plants come from chapter 12 or are general
knowledge: find the source with `node tools/find_source.js` before printing one.

| # | Say this | Evidence |
|---|---|---|
| 1 | One coolant loop, one steam generator, one coolant pump. Real plants of this type have two to four. Losing the pump trips the reactor | pump stopped at full power: tripped at 4.6 s |
| 2 | One button runs both pumps of a safety system. A real plant has separate trains with separate switches | ECCS **START** has one command and one running state; auxiliary feedwater is rated for both pumps together, 86.2 gpm |
| 3 | Most readings come from one gauge, so one failed gauge can mislead you and the automatic controls. Real plants compare several | failures `tavg_sensor_failure`, `pzr_level_sensor_low`. Exception: the block that shuts the steam dumps when cold (P-12) uses the middle of three gauges (09 §2) |
| 4 | You move the rods. A real plant can hold temperature with automatic rods. One control bank and one shutdown bank replace several | no rod AUTO on the board; two groups in the command set |
| 5 | A turbine trip does not trip the reactor directly. Here high pressure trips it seconds later | from full power: tripped on high pressurizer pressure at 7.4 s |
| 6 | The main steam valve does not shut by itself on low steam pressure alone. Shut it yourself | 30 % steam break downstream: injection at 45 s, valve still open at 10 min, steam pressure 39 psi (0.27 MPa) |
| 7 | **Leaves this page when issue #973 lands** (after rc32): spray with the pump stopped will then come from the charging pumps. Until then: spray works with the coolant pump stopped | full spray for 60 s at hot standby: 200 psi (1.38 MPa) with the pump, 223 psi (1.54 MPa) without |
| 8 | Hydrogen can pass its burning limit in containment and never burns here | `ctmt_h2_burned` is a fixed zero; the row is NOT MODELLED |
| 9 | Containment spray and fans start by themselves and have no switch | no command for either in the command table |
| 10 | Putting the generator on the grid is one press. Matching speed is not modelled | **LATCH** is the only command; 12 §12.14 |
| 11 | On a cooldown, pressure falls much faster than in a real plant, so the time to shut the accumulators is short | about 7 plant-minutes at 50 % spray: INHERITED from 12 §14.1, not re-measured |
| 12 | The boron reading is live. A real crew waits for a laboratory sample | 12 §12.22 and the BORON CHEM tile |
| 13 | There are no radiation monitors. A real crew uses them to recognize a tube rupture; here the sign is steam generator level rising while the pressurizer empties | no such instrument, alarm or board item in the engine, control layer or board (searched). Real plant: Ginna safety analysis report chapter 15 (ML20339A101), page 174: "high radiation from a steam line radiation monitor" |

## 7. Ledger of facts that disagree

"Plant" is what was measured (full stack, seed 42) or read from the code. The old chapters are not
corrected: writers use the last column.

| # | Subject | The manual says | The plant | Write |
|---|---|---|---|---|
| 1 | Lowest pressure setting | 03 §5.1a: box 15 to 2466 psi (0.1 to 17 MPa). 04 N01, N15, 06 A20 and the board text: 1700 | asked for 0.1 MPa, set to 11.72; asked for 17.5, set to 17.24 | 1700 to 2500 psi (11.72 to 17.24 MPa) |
| 2 | The same floor in psig | 06 A20 and the board text: "1700 psig (11.72 MPa)" | 11.72 MPa is absolute | 1700 psi |
| 3 | Spray with the pump stopped | 01 §4, 06 A04 and 07 E14 step 4: weaker or gone. 03 §5.3 and the board: still works | still works, and slightly stronger (§6 row 7) | **changes with issue #973**, which makes this spray come from the charging pumps. Measure it after that lands and write what it does then |
| 4 | Subcooling at full power | 04 §3: 73.8 °F (41 °C). README, 01, 09: about 42.7 °F (23.7 °C) | 42.3 °F (23.5 °C) at 2 minutes | about 42 °F; measure again on rc32 |
| 5 | Bank position at criticality, 719 ppm | 04 N02, N03 and 05 §3 phase A: 223 steps, also 207 and 208 | 207 | not needed: the startup uses 920 ppm, critical at 492 |
| 6 | Boron the startup dilutes to | 05 §3 phase A: 719 ppm. 04 N03, 05 §3 phase C, 09 §7: 920 ppm | the walkthrough commands 920 | 920 ppm |
| 7 | Atmospheric dump opens at | 04 N01 and 05 §3: 1042 psig. 09 §3 and the board: 1040 psig | first flow at 1055.3 psi (7.28 MPa), 1040.6 psig | 1055 psi (7.27 MPa) |
| 8 | Shutdown cooling can be opened below | 02 §5.6: 425 psi (2.93 MPa). 04 N15, 05 §4, 12 §14: 440 psi (3.03 MPa). 03: 425 psig | 425 psig | 440 psi (3.03 MPa) |
| 9 | Shutdown cooling shuts itself at | 585 psig (4.03 MPa) in 03, 04, 12 §6.3; 600 psi (4.14 MPa) in 09, 12 §14 | 585 psig: one value, two scales | 600 psi (4.14 MPa) |
| 10 | Injection pumps deliver nothing above | 03 §11: 1390 psi. 06 A20: 1389 psi (9.58 MPa). 08 §3.2: 1375 psig (9.48 MPa) | 1389.7 psi | 1390 psi (9.58 MPa) |
| 11 | Name of the rod limit alarm | 03 §3.4, 06 A15, 09 §4: ROD INS LIMIT | the tile reads **ROD LIMIT LO-LO** | the tile's words |
| 12 | Alarm **ROD LIMIT LO** | in no chapter | a warning before the one above | add its row |
| 13 | Alarms missing from 09 §4 | 42 of 58 listed | 58 | ch 6.2 lists all 58 |
| 14 | Start "At Power, 10 %" | 09 §11: not on the menu. 02 §5.3: on the menu | on the menu | on the menu |
| 15 | Failures with a slider | 07 §2.1: eight | ten: also PORV Stuck Open and Condenser Air Leak, both 100 % by default | list ten |
| 16 | Letdown | 06 A13a, 08 §3.2 and the board text ("both orifices open"): orifices A and B. 03 §7.3: one valve | one OPEN and SHUT; a request for A and B is ignored | OPEN and SHUT |
| 17 | Rod stop on temperature difference clears at | 09 §2 table: above 3.5 %. The note under it: "the 6 % clear" | 3.5 % (`clear_frac` 0.035) | 3.5 % |
| 18 | Mode 4 and 5 limits | 01 §5: 199.4 and 350.6 °F (93 and 177 °C). 05 §2: about 200 and 350 °F | 93.3 and 176.7 °C | 200 °F (93.3 °C) and 350 °F (176.7 °C) |
| 19 | Steam pressure at full power | 825, 826 and 827 psi | 826 psi (5.70 MPa) | 826 psi |
| 20 | Low-pressure block limit | 04 N15: 1972 psi. 09: 1973 psi (13.6 MPa) | 13.6 MPa is 1972.5 | 1973 psi, as the checked table |
| 21 | Water temperature command | 03 §18 has its last two columns swapped, so no check reads the row | the command exists | swap them in PLANT_DATA |
| 22 | Arrow keys | 02 §4.2 leaves them out | up and down drive the control bank | add them |
| 23 | Boron in the walkthrough banner example | 02 §8.3: 683 ppm expected | no start or step uses 683 | drop the example |
| 24 | Gauges that are compared with each other | 12 §12.6: none | one case: P-12 takes the middle of three temperature gauges | ch 4.4 row 3 |
| 25 | Steam generator level in a tube rupture | 07 E05: does not rise ("delivering neither mass nor energy to the secondary") | rises: 65 % to 90 % within a minute of a full-size rupture at full power, 100 % at 7 min, while pressurizer level goes to 0 % | it rises |

Found by comparing topics, all alarm rows and all failure rows by script. **Times and pressures inside the
procedures and failure pages were not compared one by one.** The writer of each chapter steps the ones
they keep.
