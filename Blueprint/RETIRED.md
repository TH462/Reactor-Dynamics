# Retired files — what was removed, and how to read it again

**Why this file exists.** Git already keeps every deleted file forever, so this is not a
backup. It solves the one thing git history is genuinely bad at: **you cannot grep for a
file you do not know existed.** When a document is removed, it gets one row here, and that
row is enough to find it again.

**Recovering one.** The commit named below is the one that *deleted* the file, so read the
version from its parent:

```
git show <sha>^:<path>                 # print it
git show <sha>^:<path> > <path>        # restore it in place
git log --diff-filter=D --name-only    # everything ever deleted, if this index missed one
```

**Adding a row.** Delete with `git rm`, add the row in the same commit, and fill the sha in
afterwards (it cannot exist before the commit does — `git log -1 --format=%h` right after).
Say *why* in one line; "obsolete" is not a reason, "executed, findings live in X" is.

**What does NOT belong here.** Code deletions — those are visible in the diff of the change
that made them, and the commit message is the right place. This index is for whole
*documents* that a future reader might look for and not find.

---

| Retired | Path | Why | Deleted in |
|---|---|---|---|
| 2026-12-22 | The `pwr_tmi2_meltdown` walkthrough in `ui/manual_procedures.js`, its menu group "Incidents", its gates `test/run_walkthrough_routes_d.js` and `test/verify_ckl_focus.js` | Owner: "I think we should just keep the scenario version". Three Mile Island is the `three_mile_island` start (`scenarios/start_tmi2.js`). The walkthrough card fields it alone used (story clock, step kinds, scope dimming, ideas, pause-on-met) are still in the code, with no user. | `lane/tmi-walk` |
| 2026-07-29 | `Diagnostic/PWR_SHIP_REVIEW_PLAN.md` | Executed plan. Carried an explicit ⛔ EXECUTED banner and closed 2026-07-27 *(OWNER RULING, 2026-07-27: "Yes. Marking done.")*. Its findings are the durable record and stay: `Diagnostic/PWR_SHIP_REVIEW_2026-07.md`. This is the file CLAUDE.md cites as the worked example of a plan that kept governing for a week after it finished. | `8749984` |
| 2026-07-29 | `Diagnostic/PWR_PRESSURE_MODEL_PLAN.md` | Executed. Header read *Status: IMPLEMENTED* — `blowdown_gain=0.02`, `blowdown_sink_c=110 °C`, `accumulator_trip_mpa` restored 1.5 → 4.14 MPa, Mode 5 accumulator isolation added. The as-built values are in `engines/pwr/pwr_config.js`; the rationale is in `BUILD_DECISIONS.md`. | `8749984` |
| 2026-07-29 | `Diagnostic/ITEM1_TAVG_HANDOFF.md` | Resolved 2026-07-20 and superseded — the re-plan landed as `Blueprint/PWR_FEEL_TUNING_PLAN.md` and the work was committed as its Phase 0. **Note before you skip it:** its own header claimed the physics findings in it "remain the durable record", and they were never re-homed. If you are working on the Tavg program, read the recovered file rather than assuming `TUNING_LOG` covers it. | `8749984` |
| 2026-07-29 | `Blueprint/ECCS_PUMP_MERGE_PLAN.md` | Executed. HPI and CVCS make-up are one pump, LPI/RHR is its own; the merge is visible in the code as the single `hpi_active` flag with `set_lpi` kept only as a deprecated alias (`pwr_engine.js`). | `8749984` |
| 2026-07-29 | `ui/diagram/pwr_synoptic.js` + `.css`, `ui/test_panel/synoptic_check.html` | The **V1 PWR board** (~100 KB of JS + a stylesheet), superseded by the V2 board in `ui/diagram/board/`. It was still `<script>`-loaded on every control-room page and never mounted. Its dev harness went with it — `synoptic_check.html` mounts `RD.PwrSynoptic` and can only test the deleted module. **Two things it carried that did not die with it:** the four `.app.pwr-synoptic` shell hooks in its CSS were never V1 styling and now live in `ui/shell.css` (the V2 board needs them — the class name is unchanged); and `SYN_CONTROL_MAP`, which `run_campaign` used as the PWR highlight-label pool, is replaced there by the board driver's `CONTROL_LABEL_MAP` (a strict superset — see #246). | `930e0c9` |
| 2026-07-29 | `pwr_full_plant_diagram_v2.html`, `pwr_primary_loop_diagram_v2.html`, `pwr_secondary_loop_diagram_v2.html` | Dead pages — superseded by the V2 board (`ui/diagram/board/`). Referenced by no HTML, JS or JSON; they survived only as three lines in `.vercelignore`, removed with them. | `8749984` |
| 2026-12-11 | `scenarios/pwr_*.js` (27 old PWR missions, 4,573 lines), the `pwr` procedure profile in `ui/manual_procedures.js` (1,045 lines, 18 walkthroughs, 12 of them with no PWR2 leg), `RD.CAMPAIGNS.pwr` in `ui/campaign_data.js` (34 missions plus 1 bonus), `test/run_preview_scenarios_pwr2.js`, and the `pwr_xenon` check in `test/run_campaign.js` | The old PWR missions, authored for the retired `pwr` engine, which was deleted the same day. No page loaded them (the `shell.html` script tags went in #935) and the retired profile could not be selected. *(OWNER RULING, 2026-12-11: "4. Delete the old per missions.")* `run_procdocs` now reads the PWR2 pool. | `lane/delete` (the commit titled "Delete the old PWR missions") |
| 2026-12-11 | The RBMK and BWR profiles of `RD.MANUAL` in `ui/manual_data.js` (3,281 lines, 114 KB: controls, indications, setpoints, alarm response, failures, glossary, normal values) and the generator code behind them in `tools/gen_manual_reference.js` (448 to 100 lines) | Generated reference for the two on-hold plants, which no page can select. `RD.MANUAL` now holds only the PWR instrument stub the Failures and Indications tabs read. *(OWNER RULING, 2026-12-11: "7. Yes" to deleting the on-hold plants' manual data.)* Kept, because `run_procedures`, `run_procedures_stack` and `run_campaign` read them: the RBMK and BWR procedures in `ui/manual_procedures.js` and `RD.CAMPAIGNS.rbmk` / `.bwr`. | `lane/delete` (the commit titled "Delete the RBMK and BWR manual reference") |
| 2026-12-11 | `Manuals/11_CAMPAIGN_CROSSWALK.md` (chapter 11, Campaign ↔ Manuals Crosswalk), `Manuals/CAMPAIGN_MANUAL_DISCREPANCIES.md`, `Manuals/CAMPAIGN_MODE_ALIGNMENT_SPEC.md` | They mapped the 34 deleted PWR missions to procedures and specified their implementation; every row named a deleted mission id. Chapter 11 was shipped in the pack. Removed from `tools/pack_manuals.js`, `site/build_manuals.js` and the Manuals index; the revision row is Rev 33 (d). *(OWNER RULING, 2026-12-11: "4. Delete the old per missions.")* | `lane/delete` (the commit titled "Retire the campaign chapter") |
| 2026-12-12 | The `pwr_tmi2_incident` walkthrough in `ui/manual_procedures.js` ("Three Mile Island Unit 2, 28 March 1979 — the first four hours and the pump restart", about 440 lines), its route and mutation cases in `test/run_walkthrough_routes.js`, its rows in the `run_checklist_pwr2` pin maps, its `manual_ui_map.js` block, the `procedure:pwr_tmi2_incident` flag, and `test/verify_tmi_callout.js` (the callout card's only user) | The first TMI-2 walkthrough stopped short of core damage because the core heat-up was not modelled when it was written; `pwr_tmi2_meltdown` replaced it. *(OWNER RULING, 2026-12-12: "The first walkthrough I think has the text that it stops short of core damage because at the time we just hadn't modeled it yet. That walkthrough is defunct.")* Still in the tree as dated history, not indexed as deleted: `Blueprint/TMI_WALKTHROUGH_PLAN.md`, `Blueprint/walkthrough_steps/07_tmi2_incident.md`, the three `Diagnostic/CHECKLIST_PLAYTEST_2026-09-09_*TMI*` files. The `callout: true` machinery in `ui/app.js` now has no leg that sets it. | `lane/tmidel` (the commit titled "Retire the first TMI-2 walkthrough") |
| 2026-12-12 | The instructor callout (Settings > Instructor callout, `?callout=1`; `calloutSync` and the walkthrough `callout: true` card in `ui/app.js`, `.instr-callout` in `ui/shell.css`, `RD.PwrBoard.pointTargets`, `test/verify_opener_callout.js`) | Owner: "Remove the dead instructor callout option". Off by default; the only leg that authored `callout: true` was retired the same day, so Auto equalled Off. On still drew the opener's bubble beside the control (#811 prototype); it retires with the setting, and a player who had chosen On loses it. The pair line (`[data-ckl-pair]`) and chart lanes stay. Git history before this commit has the code. |
| 2026-12-28 | The two old lessons: `scenarios/opener_pwr2_hfp.js`, `scenarios/lesson_shut_down.js`, `ui/lesson_runner.js`, `ui/lesson_view.js`, `ui/lesson_view.css`, `startLesson` / `startOpener` and the ask buttons of the chat in `ui/app.js`, `start_opener` in the service, the `opener_beat` usage event, `run_opener`, `run_lesson`, `run_lesson_controls`, `verify_opener_ui`, `verify_lesson_ui`, `lesson_harness` | Owner, 2026-12-23: "scrap the old lessons completely". No menu offered them; the new board's experiment (`scenarios/experiment_load.js`) stays. The Instructor layer keeps the scenario fields they used (`watch`, `trend`, `scope`, `ask_buttons`, `pace`), with no shipped content on them. A save made inside the opener opens as Free Play and says so (`applySave`, `verify_quickwins_ui` QW7). Git history before this commit has the code. |

---

## Considered and deliberately KEPT

Recorded so the next cleanup does not have to re-derive it.

- **`Blueprint/PWR_FEEL_TUNING_PLAN.md`** — reads like an executed plan (approved 2026-07-20,
  "Phase 0 executed same day") but it is a **seven-phase** plan and only Phase 0 is provably
  done. Phase 3 has not picked this plant's Tavg anchors — the current ones are placeholders,
  by the plan's own account. **Still live.**
- **`Blueprint/OPERATOR_MANUAL_PLAN.md`** — status is *APPROVED & IN BUILD*, with the rich
  RBMK/BWR procedures outstanding. Dormant only because those plants are on hold, so it is
  the spec for work that resumes, not a finished one.
