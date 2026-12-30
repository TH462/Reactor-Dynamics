# Rulings — the owner's verbatim words behind every dated rule in `CLAUDE.md`

**Status: LEDGER.** `CLAUDE.md` is loaded into every agent's context on every turn, so since
2026-10-18 it carries each rule as a short dated imperative line and this file carries the
owner's words, moved here exactly as they were written in `CLAUDE.md`. Under Hard Rule 11
(`Blueprint/CONTEXT.md` §3) a ruling needs a date and the owner's verbatim words to bind; a
dated line in `CLAUDE.md` whose quote is here is fully binding — **this ledger is the quote.**
`Blueprint/SOP.md` §5 is the older register of the same kind for the ask-with-a-recommendation
rule; it is not duplicated here beyond the quotes `CLAUDE.md` carried.

Add a row when a new ruling lands in `CLAUDE.md`; never edit a quote. `test/run_hardrules.js`
counts every `OWNER RULING` / `OWNER DIRECTIVE` citation here and fails on one without a date
and a quote.

---

## Replies, reporting and asking

- **Be brief — facts, numbers, decisions.** *(OWNER DIRECTIVE, 2026-07-30: "I would also like to
  adjust the conciseness of replies. Most replies are a bit too long. I need just the facts and
  important information to know what the ai did and to make decisions.")*
- **Token-efficient, never at the cost of quality.** *(OWNER DIRECTIVE, 2026-09-11: "Be token
  efficient but do not sacrifice quality in any way")*
- **One hard cap (the `CLAUDE.md` word budget), a chat default of ~150 words, a content rule for
  write-ups.** *(OWNER RULING, 2026-08-06: "Go with your recommendation." — given after "Should we
  add word limits? Wouldn't it hamstring you sometimes?", on the recommendation that only ONE of
  three proposed caps should be a hard number)*. Why not three caps: a word limit on write-ups would
  forbid the worked A/B that makes a trap believable — #363's lesson is worthless without the 15 °F
  number that disproved the filed symptom — and caps are a proxy an honest writer games without
  noticing.
- **End with a STILL OUTSTANDING block.** *(OWNER DIRECTIVE, 2026-07-30: "I would like to add to
  claude.md to have the ai place a 'Still Outstanding' summary at the bottom so i know exactly
  what still need to be done with respect to the task the ai is working on. This summary should
  include a recommendation for what to work on next.")*
- **The block is a report, not a place to put work.** *(OWNER DIRECTIVE, 2026-09-20: "You often
  stop with work that needs to be done in the STILL OUTSTANDING block. how can we adjust so that
  you keep working until its complete? I cant always monitor your work just to say 'keep going'
  every time.")*. In the session that produced this rule, one block parked two items as "waiting on
  your yes" that needed nothing from him while calling two branches that carried his own rulings
  "undecided". He cannot monitor; the default is keep going.
- **Show the block only when it changed or carries a decision.** *(OWNER, 2026-09-25: "Do it")*
- **Bring the recommendation with every question.** *(OWNER RULING, 2026-07-29: "I think we should
  add to SOP to have you automatically give your recommendation when asking for my input so I
  don't have to keep asking for it.")*
- **Re-issued: the decision travels WITH the blocker.** *(OWNER DIRECTIVE, 2026-08-14: "From now
  on, whenever you need a ruling, tell me what you need me to decide, my options and your
  recommendation. I'm tired of having to ask every time.")*. The failure mode is not refusing to
  recommend — it is naming a blocker without the decision attached.
- **First Principles — a canary, not an essay.** *(OWNER RULING, 2026-07-29: "I would label it the
  'First Principles' section. The start and end should be marked."; narrowed hours later, on the
  first two in the wild: "the first principles section is usually too long. I consider it a canary.
  Something to tell me if there's something that needs to be looked into. It doesn't need to be
  verbose.")*
- **Spell out every code.** *(OWNER DIRECTIVE, 2026-08-14: "I don't know what these letter number
  combos are (L0, D1). Always spell them out."; broadened minutes later when a first pass named only
  two families: "Not just those to, spell out all of them.")*
- **US customary first, SI in parentheses, in everything he reads.** *(OWNER DIRECTIVE,
  2026-07-29: "also add a gh issue to add to claude.md to always give me imperial numbers not SI.")*

## Lanes, merging and pushing

- **Lane tags are the occupancy signal.** *(OWNER DIRECTIVE, 2026-08-04: "Since that's done add an
  in process tag that shows which worktree it's being worked on.")*
- **On a positive sweep, warn and ask.** *(OWNER RULING, 2026-07-29: "Maybe it shouldn't be
  automatic. The agent should warn the user and ask if they should use workbench.")*
- **Merge into `develop` as needed.** *(OWNER DIRECTIVE, 2026-12-11: "Let's change the rule you can
  merge things into develop as needed"; re-issued 2026-12-17: "You can merge into develop as needed from now on")* — supersedes the two rows below it. Was: *(2026-07-31: "We
  need a rule to never merge unless I say so. Develop was being worked")*
- **PWR2 (#479) has a standing hold on top.** *(OWNER DIRECTIVE, 2026-08-14: "Do not merge until I
  explicitly tell you to. We are not going to merge until the new physics have been finished,
  tested and validated.")*. "Just the docs" / "just the manual fix" carve-outs were asked for and
  declined the same day.
- **The lanes are local.** *(OWNER DIRECTIVE, 2026-07-31: "I don't want the workbench or backshop
  trees pushed to gh. Gh should only have main and develop.")*
- **Never push until he says so.** *(OWNER DIRECTIVE, 2026-09-14: "Let's change the rule to don't
  push until I tell you to.")* — supersedes the same day's "push once a session, at the end".
- **Push develop without asking.** *(OWNER DIRECTIVE, 2026-12-12: "You can push develop whenever you
  want you don't have to wait for my permission any more."; re-issued 2026-12-18: "From now on, you may push to develop as needed")* — supersedes 2026-09-14's never-push for
  `develop`; `main` remains a release (skill `release-to-main`). One aggregate per push still binds.
- **A stale lane tag is not occupancy.** *(OWNER DIRECTIVE, 2026-10-02, on #811 — untouched 3
  days, work released, tree clean: "Next time don't use that as an indication that the worktree is
  occupied.")*
- **Subagent worktrees reset to the develop tip and are removed on merge; watch every push's CI
  run to the end; walkthrough reviewer before layman.** *(OWNER RULING, 2026-09-29: "Adopt 1,2,4 as
  recommended.")* — one ruling, three adopted recommendations.
- **Development moves to the Mac; the lanes live under `~/dev`.** *(OWNER DIRECTIVE, 2026-11-29:
  "i plan to do all development here on this mac from now on. can we set it up with git and github
  and whever else you need?")*. The repo is not kept in the SynologyDrive folder: measured the same
  day, git run against it reported 542 of 542 tracked files deleted (cloud placeholders), and the
  sync drops every dotfile (`.claude/`, `.github/`, `.gitignore`). `tools/lane_root.js` keeps
  `C:/grok_build` on Windows so the old box still works.
- **A plain push to a `tmp/...` branch needs no prompt.** *(OWNER, 2026-12-30: "Yes make the change".)* Asked: let the push guard pass `tmp/...`, the hand-over branches between the Mac and a cloud session; main, tags, a force and a delete still ask, the lanes stay refused.

## Design criteria, curriculum and the premise

- **The operator manual leaves out most deviations from the reference plant, and keeps one short page on how this
  plant differs from a real one.** *(OWNER, 2026-12-23: "We should discuss the content of the manual. I don't think it
  needs to include every deviation from the reference plant for example.")* *(OWNER RULING, 2026-12-23: "Keep it.")*, given
  to the question whether to keep that page, about ten lines. The rewrite's outline and rules: `Blueprint/MANUAL_REWRITE.md`.
- **The pressurizer sample sets the tone and length of the new manual.** *(OWNER RULING, 2026-12-23: "Looks ok.")*
- **Authentic but accessible: the plant is its own simple teaching design; Ginna is a starting
  point.** *(OWNER DIRECTIVE, 2026-12-14: "My goal is "Authentic but accessible"")* *(OWNER
  DIRECTIVE, 2026-12-14: "Ginna is really just a starting point. My plant is its own design meant to
  be simple for teaching. The hardest thing I've found is balancing realism with
  simplicity/accessibility.")* Relayed by the coordinator. Written into `DESIGN_CRITERIA.md` §2.1.

- **RBMK and BWR on hold.** *(OWNER RULING, 2026-10-18: "RBMK and BWR are on hold with no end
  date. I may or may not ever build them.")*

- **The four design questions.** *(OWNER DIRECTIVE, 2026-08-02: "I think there are a few important
  criteria on weather we should include a feature or make a change. 1. Is it prototypical? What is
  the educational value? Is the increased complexity worth it? What are the actual tested numbers
  or behaviors of our plant?" — clarified: "I meant the complexity to the user. Are the extra
  controls going to increase educational value or will they confuse the player? We should codify
  this decision making process.")*
- **The NS Savannah is the next plant, after the current one is finished.** *(OWNER RULING, 2026-12-24: "Add it as an issue
  and save info on the Savannah. This will be the next plant after we finish the current plant. This might be a good candidate
  to copy completely with two loops and fewer simplifications than our current plant.")* Issue #975.
- **NS Savannah engine spec: a shut loop keeps its own pressure, and T1's limits come from the ship's curves**
  (`NSS_ENGINE_SPEC.md` 1.1). *(OWNER RULING, 2026-12-30: "1. Keep it 2. Sure Rewrite the build specs.")* Asked: when to build
  separate loop pressures (recommended: after T1 passes; "on fidelity alone I would keep it"), and what T1's limits should be
  (recommended: set from how well the ship's curves can be read, before the next model run, then accept whatever fails).
- **NS Savannah: the seven recommendations in `NSS_ENGINE_SPEC.md` section 1 are accepted**: 1965 at
  80 MW with fresh core physics; rods by hand; shrink and swell in the physics; straight line ship
  motion; shared math only; main auxiliaries working; no Westinghouse pumps at start. *(OWNER RULING,
  2026-12-29: "they look good.")* Asked: accept all seven, or change any?
- **NS Savannah: build in three steps, not eleven stages** (`NSS_ENGINE_SPEC.md` section 12). *(OWNER RULING, 2026-12-30:
  "Three steps sounds more reasonable. Make the changes then have a fable agent review the plans for a second opinion.")*
- **Automating the RBMK/BWR builds is the goal behind `DESIGN_CRITERIA.md` §5.** *(OWNER,
  2026-08-02: "My goal is to eventually automate the building of the BWR and RBMK plants.")*
- **Curriculum Tiers A and B ruled.** *(OWNER RULING, 2026-08-03: "Tier A looks good, make it so.
  Tier b looks good, also make it so.")*
- **Curriculum Tier C ruled.** *(OWNER RULING, 2026-08-03: "Do as you recommend.")*
- **The educational goal is plant dynamics.** *(OWNER, 2026-08-02: "The point of the sim is in the
  name. I want to teach people plant dynamics. They should learn the dynamics between the
  different components.")*
- **Instrument deception is not a headline objective.** *(OWNER, 2026-08-02: "I don't want to
  focus on instruments lying. It will come up in failure scenarios but I dont know if it should be
  a major focus.")*
- **Purge the instruments-vs-truth premise.** *(OWNER DIRECTIVE, 2026-08-03: "THR STATED PREMIS IS
  NOT INSTRUMENT VS TRUTH THE PREMIS IS TO TEACH PLANT DYNAMICS!!! We must purge the idea of the
  instruments vs truth premise from all documents.")*
- **The misleading gauge is not the point, and is not showcased.** *(OWNER, 2026-12-24, on a website
  section about a full level gauge while water is lost: "The gauge that misleads is an old artifact
  from Claude at the beginning of this project that won't go away. It was made out to be the point of
  the sim but obviously it's not suppoed to be.")* The facts stay inside the scenarios that have them.

- **A live input box must do something.** *(OWNER DIRECTIVE, 2026-12-09: "Can we make the steam
  dump Manual button work? Also, if the user has an input box available they expect it to work.")*
  Given on his playtest of the board at full power, after finding the DUMP SETPOINT box ignored in
  Tavg mode and the atmospheric dump setpoint unchangeable. A box the running plant does not read
  is darkened with a hover note saying when it is used, or made to work; it is not left live.
  Design question 4 (`DESIGN_CRITERIA.md`, orphan control) as a standing rule.
- **A reading an alarm is watching turns the alarm's colour, steady, with a HI/LO tag.** *(OWNER
  RULING, 2026-12-18: "Les go with your idea")* — answering the proposal "the number itself turns
  amber or red, steady, with a small HI or LO tag beside it; no flashing; clicking an alarm tile to
  locate its readout is separate, later work", itself a reply to his *(OWNER, 2026-12-18: "We could
  indicate alarming numbers with a yellow or red box around them or similar. Thoughts?")*. Built as
  `readoutAlarms` (`ui/diagram/board/pwr_board_wiring.js`) and `.ro-alarm-*` (`pwr_board.css`).
  Refined the same day *(OWNER, 2026-12-18: "My only thought with the colored numbers is color
  blind players and a box would bring more attention to it. We could still do the hi/low. We could
  do a dashed amber box and a solid red box and color the numbers too. Thoughts on this? We could
  do it with the vital strip too")*: triple encoding — coloured digits, HI/LO tag, and a box,
  DASHED amber for caution and SOLID red for alarm, so line style alone separates them; the six
  vital tiles get the same box and tag on their amber/red bands. All steady: the alarm tile keeps
  the only flash (2026-12-17).
- **The Three Mile Island walkthrough is removed; the Three Mile Island scenario is kept.**
  *(OWNER RULING, 2026-12-22: "there are two old versions of three mile island in the walkthroughs that should be removed. I think we should just keep the scenario version unless you disagree.")*
- **A selected board button's color is an indication, read from the instruments: green as it should be, white off or isolated and right to be, yellow abnormal but not dangerous, red off when it should not be.** *(OWNER RULING, 2026-12-22: "I think off and other buttons should be an indication with the color. If the system shouldn't be off at that time, the off button should be red.  I was thinking that yellow could be abnormal but not dangerous conditions of equipment like having it in manual.")*
  White for a selected STOP or ISOLATE that is right was the answer earlier the same evening *(OWNER RULING, 2026-12-22: "1. Yes, white.")*.
- **Coolant pump OFF stays red while the coolant boils, though stopping it is right.** *(OWNER RULING, 2026-12-22: "Coolant pump should be red in that instance since the operators will know the coolant is boiling but the plant might now")* Read as "might not".
- **ECCS (emergency core cooling) STOP is red in the Three Mile Island scenario too.** *(OWNER RULING, 2026-12-22: "In the TMI incident it should make ECCS OFF red like it does in our plant in that situation normally")*
- **The board's layout moves only when the player moves it.** *(OWNER RULING, 2026-12-22: "Don't automatically resize the bottom strip. It would be annoying to the player to have the diagram resize on them uncommanded.")*
- **The old lessons are scrapped for a new design; the first one tours the three loops, then scrams.** *(OWNER RULING, 2026-12-22: "I want you to scrap the old lessons completely and come up with a novel lesson design. The old lessons were quickly thrown together and never fully refined.")* *(OWNER RULING, 2026-12-22: "start with a quick tour of the three loops and then a scram. This way they know a tiny bit about the plant before scramming.")*
- **The pressurizer loses heat to the room (#855).** *(OWNER RULING, 2026-12-23: "Build the heat loss from the pressurizer.")*
- **Startup Part 2: step 5's rods run at FAST, step 7's at MED (#972).** *(OWNER RULING, 2026-12-23: "Startup part 2, step 5, the rod should be in fast for this step. It takes too long in medium and players get bored.  Step 7 should be at medium.")*
  Supersedes MED on step 5 and the agent's SLOW on step 7 (#870 layman S-10). Agent's build, not his words: step 6 names MED; step 7 plays 5× while the rods move (step 8's rung, his 2026-09-28 option D), so "steps 5, 6 7 should be at 10x" (#807 item 9) holds on 7 only once the rods stop; and step 7 is held to rod position 465, the count staying the graded target ("Guide, count is the target", 2026-09-26).
  Real practice: WTSM 8.1 (ML11223A252), MANUAL: *"The rod speed is adjustable between 8 and 72 steps/min. ... The speed normally selected for manual operation is 48 steps/min."* So MED is the normal manual speed and FAST the top of the range; whether a crew withdraws at 72 on an approach to critical is UNSOURCED (`tools/find_source.js`, 45 documents). It does not change the ruling.
- **Lessons stay last in the Main Menu until refined.** *(OWNER RULING, 2026-12-22: "last until we have them properly refined.")*
- **The Instructor may pause a step to help the player recover, with a "Leave it" button.** *(OWNER RULING, 2026-12-22: "Yes, with a "Leave it" button")*
- **The "if this goes wrong" notes come off the step cards once the Instructor covers them.** *(OWNER RULING, 2026-12-22: "Yes, remove the if this goes wrong text once the instructor can handle that.")* Agent's reading: note by note, only where the Instructor handles that exact case on screen.
- **The website does not describe the BWR and RBMK.** *(OWNER RULING, 2026-12-22: "Remove info about the BWR and RBMK.")*

## The plant is the ground truth; evidence; testing order

- **Content follows the physics; churn is never an input.** *(OWNER DIRECTIVE, 2026-08-07:
  "Documentation and gameplay always follow the model/physics, not the other way around.")*
- **Evidence pass before any prototypicality change.** *(OWNER DIRECTIVE, 2026-07-28: "I like the
  idea of the evidence pass to find the data on how a real plant does it instead of relying on
  recall. I think that should be our SOP for issues like this one. All sim plant designs should be
  based on real plant documentation.")*
- **Hard Rule 12 — measure plant-dynamics claims.** *(OWNER RULING, 2026-07-29: "if you make
  assertions about plant dynamics, you must back it up by testing them.")*
- **Manual first, then auto.** *(OWNER DIRECTIVE, 2026-08-12: "Testing of systems should happen
  without automatic mode first. Once proper manual behavior is established we test auto mode. This
  goes for all systems with an auto mode.")*

- **A turbine trip no longer trips the reactor directly (the P-9 trip is removed); at full power the pressure surge trips it seconds later on high pressurizer pressure, as at TMI-2 (8 s, Kemeny TATF).** (Headline reworded 2026-12-14 by the coordinator after measurement; the quote is unchanged.) *(OWNER RULING, 2026-12-10,
  #933: "I would like to remove that trip so I don't have to activate
  the p-9 failure. I think this would be more educational and intuitive
  for people trying to cause it on their own.")* First asked 2026-08-25 ("lets get rid of that
  anticipatory trip so that we can recreate the TMI incident") and built then as a failure instead.
  Departure declared: `DESIGN_COMPANION.md` §8.42.
- **The automatic relief valves are TMI-2's size; OPEN works a bigger one; the high-pressure trip is
  2350 psi.** *(OWNER RULING, 2026-12-10, #933: "My biggest driver for this is that people are trying
  to re-create the TMI incident and they don't know that they need to turn off that reactor trip to
  make it happen. They also don't know that they need to turn the stuck relief down to 25%. My thought
  is that if we adjust this relief size that people will be able to organically re-create three Mile
  Island, much more easily."; then "Change the PORV to the smaller size".)* §8.43.

- **The retired PWR engine is deleted, and 60x runs at 60x.** *(OWNER RULING, 2026-12-11: "Delete the
  retired PWR engine." / "Yes, make 60x really 60x.")* The first covers the engine, not the old PWR
  missions (`scenarios/pwr_*.js`); the second paces PLAY only (#935).
- **Five bug rulings** *(OWNER RULING, 2026-12-11, answering a numbered list: "1. Yes. 2. Leave it to the
  operator. 3.yes 4. Yes 5. Yes.")*: **1** refuse the low-pressure trip block above 8 % power (#842);
  **2** a boron dose keeps running after a trip (#904); **3** the power-reduction walkthrough targets
  680 ppm, was 719 (#879, over #870's number); **4** the steam dump shuts itself when the plant gets
  too cold, the number to be sourced (#893); **5** close #891, #858, #588, #758, #925 and #896.
- **Raise power is graded on ΔREF, not on rod counts.** *(OWNER RULING, 2026-12-14: "5. Yes")*, answering row 5 of
  the realism list (`TUNING_LOG.md` 2026-12-14-develop-l). The ruling names the reading; the width of the band is
  tuning (±1.5 °F held for 2 plant-minutes until 2026-12-23, then −1.5 to +5.0 °F in steps 4 to 7).
- **CLOSE holds the atmospheric dump valve shut (#875).** *(OWNER RULING, 2026-12-11: "Yes", to "With
  your yes, CLOSE would hold it shut until you press AUTO or MAN.")*
- **No feet or mounting blocks under the drawn machines.** *(OWNER, 2026-12-28: "some diagram pieces have feet or mounting blocks. i think we should remove these.")*
  The classic board keeps them.
- **The bottom right corner of the drawing stays free** for the plant conditions of 1.14. *(OWNER, 2026-12-28: "In that space in the bottom right we could put the behind the scenes info like weather, fuel age, time since shutdown, etc.")*
- **Of the undrawn heat paths only two are drawn: the regenerative heat exchanger and one feedwater heater.** *(OWNER, 2026-12-28: "I dont think we need to show the ohter side of coolers or where the heat
  goes. 90% of an actual plant drawing is missing from our diagram.")*
- **A valve the player opens and shuts is drawn round; one that works by itself may be cut open.** *(OWNER, 2026-12-28: "I don't know if I
  really like the new valve designs. they are more technically accurate but do they are not as readily identifiable as a manually operated valve.
  I think it would be better to go back to the old round style valve but spruce it up a bit. It's hard trying to find that line between a
  realistic plant cutaway and a useable plant diagram.")* The dividing line is ours, read from those words.
- **The diagram is a true cutaway of the plant; indications may be wrong.** *(OWNER RULING, 2026-12-25: "The drawing
  shows the real flow and in TMI but the indication in TMI is what is wrong. I think the diagram should be treated as a true
  cutaway of the plant.")* Amends #943 below. The relief valve's disc, the flow in its line, the relief tank and its jet and the
  burst disc are drawn as they are, Three Mile Island included; the word, every figure and every alarm stay instrumented. Hard
  Rule 1 is unchanged: it binds the indications, and the drawing is the cutaway. One exception *(OWNER RULING, 2026-12-25:
  "Yes", to "may a drill hide a leak until the player finds it?")*: `RD.FailArt.hide`, shown by default, set by no scenario; it
  hides the leak effect only and never makes a valve or level drawing false. The rest of the drawing follows the same rule: levels,
  boiling, colors, valve and rotor positions, dashes (`pwr_board_wiring.js` DR, one map, one switch). Behind `?failart=1` until
  1.13 or later.
- **The schematic PORV follows the commanded position, like the lamp (#943). AMENDED 2026-12-25 by the row above.** *(OWNER RULING,
  2026-12-12, on option 1 of the issue: "943 yes")* Disc, drawn relief-line flow and relief tank
  read `porv_indicator`; the tailpipe temperature stays the honest tell.
- **The steam safety valve's part-open park stays (#871).** *(OWNER RULING, 2026-12-09: "Leave it")* Declined:
  full lift on opening, measured at about 235 to 245 cycles an hour after a 12.8 MWe cut. Re-measured 2026-12-13:
  still open at 1 h, 1080.3 psig (7.550 MPa), under the 1085 psig set. Ginna TS Bases (ML20339A221) name chatter, not
  a stable partial lift, as the real behaviour when steam is too little to open a valve fully: a declared departure.
- **A High Flux at Shutdown alarm, and the boron card warns on a shutdown dilution (#904).** *(OWNER RULING,
  2026-12-13: "Add an alarm in the alarm panel. Would it make sense to add a warning to the boron status on the
  boron card?", then "1" to option 1: the status word amber while diluting with the reactor shut down, red and
  flashing while the High Flux at Shutdown alarm is in, normal colour when diluting at power.)* Startup rate amber
  while positive with the reactor shut down (OWNER RULING, 2026-12-13: "Do the startup rate color").

- **Rod motion stays allowed during a failure to scram (#903); supersedes the ATWS half of 2026-08-28 "Refuse both directions", the normal-trip half stands.** *(OWNER RULING, 2026-12-14: "1. A", to "allow rod motion during a failure to scram as Ginna UFSAR §15.8.3 says".)*
- **Add the rod drive MG set trip control (#903).** *(OWNER RULING, 2026-12-14: "2. A", to "add one control that de-energizes the rod drive motor-generator sets so both banks fall by gravity with the trip breakers failed shut", Ginna UFSAR §15.8.3.2 D.)*
- **PWR2 control rods stay manual; no automatic rod control.** *(OWNER RULING, 2026-12-14, to "Automatic rod control for PWR2 — my pick no": "Manual.")*
- **The cooldown walkthrough's 95 °F/hr pacing gate stays at its 1 °F/hr margin; S-3 (a live reading beside a dark Continue) gets no change; no Beznau 1974 start.** *(OWNER RULINGS, 2026-12-14: "5. Leave it 6. No change. 7. Don't build it.")*
- **#927 — full fix.** *(OWNER RULING, 2026-12-14: "1. Full fix")*. Re-put to him the same day: the defect no longer reproduces after the 2026-12-11 tmi-core commits, and the heat-sink half would move the model away from the sourced TMI-2 timeline. Only the guard check was built. The re-ruling is pending.
- **#799 — add containment structural heat sinks** (walls and internal structures absorb heat, so a small break trips on low pressurizer pressure before containment pressure high, as Ginna UFSAR ch15 §15.6.4.1.3.4 gives). *(OWNER RULING, 2026-12-15: "Add the containment heat sinks")*, answering the fix-vs-declare choice after his small-break LOCA playthrough.
- **Steam line break, two locations; the inside break blows the one generator down whole, no stop, no containment relief valve.** *(OWNER RULING, 2026-12-14: "We should add a steam line break failure.")* Location (i) inside containment upstream of the MSIV, unisolable; (ii) outside, downstream, stopped by MSIV closure. Asked "Won't it seem weird that the steam leak stops with the sg half full?", then put "Go with B, steam generator blows dry and containment reaches 78 psig, without a relief valve?": *(OWNER RULING, 2026-12-14: "B")* — the half-mass stop (option A) was removed the same day. Measured peak 78.5 psig (0.643 MPa) from full power; containment capacity above its 60 psig design is UNVERIFIED (no source in the corpus).
- **Four guided casualty scenarios: tube rupture, loss of all feedwater with feed and bleed, failure to scram, small-break LOCA.** *(OWNER, 2026-12-14: "Build 1-4 for now.")*

- **No guided tube-rupture scenario; feed and bleed is diagnosed before it is built; the rod-drive power control is decided after the failure-to-scram fix.** *(OWNER RULINGS, 2026-12-14, to the scoping options: "1. C 2. B 3. Decide after.")* The plant has one steam generator, so the real procedure's isolate-and-cool-on-the-other cannot be shown.

- **The steam dump card shows the condenser interlock (C-9) in AUTO as in MAN.** *(OWNER, 2026-12-14: "Make the dump-interlock change")*
- **The pressurizer pressure trips vote two out of three channels; one failed gauge alarms and trips nothing (realism review row 1).** *(OWNER RULING, 2026-12-14: "1. Yes", to "Before: one broken pressure gauge trips the reactor. After: one broken gauge sets off an alarm; the reactor keeps running. Real plants work this way.")* Built on lane/vote: `pwr2_protection` PZR_PRESS_CHANNELS, DESIGN_COMPANION §8.11, Manuals 12 §10.8.
- **No further protection voting; the board keeps one gauge per item, and a gauge failure is simulated as a failure, not answered with redundant channels.** *(OWNER RULING, 2026-12-14: "More reading means more load on the computer and more complication. I don't see a need to add voting. If we want to simulate a gauge failure we could do that, just simulate it.", on the develop-m table proposing voting for SG level, steam pressure, containment pressure, pressurizer level and power range; and earlier the same day: "Where are you finding the other gauges?  We usually have one per item. Why complicate it with more gauges?")* *(OWNER RULING, 2026-12-14: "B.", to "Option A: keep it… Option B: remove it. One failed pressure gauge trips the reactor again, as before, and the plant is simpler.")* — the rc23 pressurizer pressure vote (row above) is REMOVED; that row is superseded.
- **A reading may stand twice: on the board and beside the control that changes it.** *(OWNER RULING, 2026-12-25: "We can have more than one gauge per item for example we could have one on the board and one near the control that references it.")* Amends the row above: a second copy of the same reading, from the same
  source, is allowed; redundant channels and voting are still out.
- **One RCP button trips and starts all the reactor coolant pumps; no per-loop split.** *(OWNER RULING, 2026-12-18: "1: keep one button for the RCP.", to "(1) keep one button, or (2) split it into two loop buttons" — the 1979 loop B 73 min / loop A 101 min split is not playable; measured, moving the single trip anywhere in 30–101 min moves fuel damage only 139.9–141.3 min.)*
- **Load reductions ramp, as raises do; UNLOAD and a turbine trip stay instant.** — SUPERSEDED 2026-12-18 by the RATE box row below. *(OWNER RULING, 2026-12-18: "We are ramping load up so it would make sense to ramp load down. It does feel very abrupt to cut load and it instantly drops.", after "The dump hides one of the major plant dynamics. How can we adjust?" — on his report mxt2uxpf: a one-step 100 → 75 MWe cut armed the C-7 loss-of-load dump, which carried 17 % and held power at 92 %; measured ramped at 2 or 4 %/min the dump never arms and power follows load to 74 % on Tavg alone.)* Same rate as the raise unless that rate arms C-7 on the way down. Source for the gradual path and the fast one: ML11216A094 (WAT 05): "A load change can be input gradually by the operator with the selection of a new demanded load and loading rate or rapidly via operation of the control valve position limiter."
- **A RATE box under LOAD on the turbine card sets how fast the load walks, both ways: typed like LOAD, MWe/min, arrows 1 MWe/min, default 5 MWe/min, ceiling 200 MWe/min; the card's TURBINE rpm row goes to make room.** *(OWNER RULING, 2026-12-18: "I think the rate limit setting might be beneficial but how would it fit on the board?", to the proposal "a Rate box, same kind of typed box as Load (type, Enter), MWe/min, arrows 1 MWe/min, default 5 MWe/min ... ceiling = the turbine valves' physical speed ... the actual load walks between Load and Rate both ways, UNLOAD and TRIP stay instant"; then "Put the rate box under load box and shift the other elements down."; "Default starting  ramp speed should be 5."; and, told the RATE row would take the TURBINE rpm row, "Do we need Rpm?  We could drop it". Earlier the same day: "No rate limit. What if we did a few 5 or 10mwe cuts instead of 25 clicks?" and "Don't make each click worth more than 1, I can type in the larger steps."; and "1. Let's add the load rate setting.")* Default source: Ginna UFSAR 10.1.2.1 (ML20339A040), "ramp increases of 5% of full power per min ... Similar step and ramp load reductions are possible" (5 %/min of 100 MWe = 5 MWe/min). The 200 MWe/min ceiling is the runback's sourced 200 %/min (WTSM 11.3), a lower bound on valve speed; no valve stroke time is in the corpus (UNVERIFIED). MEASURED (full power, rods untouched): a 100 → 75 MWe cut at 5 MWe/min never arms C-7 (peak signal 4.99977 %/min on 100 → 0), at 6 MWe/min it arms. UNLOAD, a turbine trip and the automatic runback stay instant. The rpm stays on the strip chart and the side-panel readouts. Supersedes the row above and the "Load reductions ramp" row's "Same rate as the raise unless that rate arms C-7" clause.
- **Generator output trails the turbine valves through the steam path: a fast HP part (~0.25 s on half the power) and a reheater part on a 5 s lag (the other half); the steam the SG delivers still follows the valve, and a trip drops output at once. Declared, not sourced from Westinghouse (`pwr2_turbine` TURB.tau_reheat_s; DESIGN_COMPANION §8.57).** *(OWNER RULING, 2026-12-18: "1" — answering "Should I add the 7-second output lag? Options: 1. Add a lag of about 7 seconds between valve movement and generator output, marked as not sourced from Westinghouse ... 2. Keep the 0.1 s response."; refined the same day: "Let's make it a 5 second lag", with the reason "This is a small plant so I thought the short end is better. Plus I don't want people to wait too long".)* 5 s is the low end of the generic 5–10 s reheater range.
- **Low-temperature overpressure protection (LTOP) arms automatically on temperature; no operator switch (#854, option A; a declared departure — a real plant arms it by an operator act).** *(OWNER RULING, 2026-12-11: "854 = A.")* Ledger row added 2026-12-14; the quote was recorded in BUILD_DECISIONS 2026-12-11-develop-h.
- **Add a steam line break failure to the PWR.** *(OWNER RULING, 2026-12-14: "We should add a steam line break failure.", on the develop-n finding that PWR2 has no steam line break model, so the corrected high-high steam flow isolation could not be measured on a real break.)*
- **Build a guided scenario for each steam line break location (inside containment, outside containment), after the break itself is done.** *(OWNER RULING, 2026-12-14: "When done with the steam leaks, create scenerios for both leak locations")*
- **Containment starts at 0 psig (14.7 psia), the plant as operated (Ginna UFSAR ch6 §6.2.2.1.2.2), not the 1.0 psig analysis value (TS Bases B 3.6.4), so a small break does not trip on containment pressure first (#799).** *(OWNER RULING, 2026-12-15: "Yes", to "Start containment at 0 psig (normal operation), so the small break trips on low pressure first?")* MEASURED after: the 5 % small break trips at 1:10 on overtemperature delta-T and injects at 1:25 on low pressurizer pressure; containment does not reach 3.5 psig first.
- **SUPERSEDED 2026-12-23 (next entry): the list now raises the pressure first, as 1979 did, with HEATER AUTO before the last STOP.** **No repressurize step before the TMI-2 reactor coolant pump restart; the pump restarts at 0 subcooling margin and cavitates, as written.** *(OWNER RULING, 2026-12-16: "1. B", to "Option A: add a step at about 15 h... Option B: leave it as is.")*
- **The Three Mile Island list after 3 h 20 min keeps 1979's order and the crew's reasons; the times follow our plant** (supersedes the next entry). *(OWNER RULING, 2026-12-23: "We don't have to follow their times exactly but we should try to have the same order and reasoning as much as possible.")*
- **SUPERSEDED 2026-12-23 (above).** **The TMI-2 ECCS STOP cue keeps its graph, labelled simulator-only.** *(OWNER RULING, 2026-12-16: "3. Keep it")*
- **Git tags: the July pre-launch tags are renamed prelaunch-v1.10.0 / prelaunch-v1.11.0, and v1.10.0 / v1.11.0 now mark the December releases (c98e8d03, 8b1e4d41).** *(OWNER RULING, 2026-12-16: "4. Yes change them", reversing the same day's "4. Leave as is for now.")*
- **Cooldown Rate High and the overtemperature-approach alarm get a turn-off margin (deadband), a declared simulator margin, as SUBCOOL LOST has.** *(OWNER RULING, 2026-12-16: "2. Yes, add a turn off margin")*
- **The website changelog has no bullet cap; one clear, concise bullet per change, larger new features first and small bug fixes last** (supersedes the 8-bullet cap). *(OWNER RULINGS, 2026-12-16: "You can have more than 8 bullets in the changelog but keep each bullet clear and concise." / "For the changes in the changelog order them so that the larger new features are first and small bugfixes last.")*
- **The ops dashboard's Analytics window keeps up with the date.** *(OWNER, 2026-12-16: "The analytics page just doesn't show Tuesday in the chart or lists." / "I think the date range it shows is fixed and doesn't shift with time")*
- **No power-range negative flux-rate trip (#948): the plant follows Ginna, whose rod drop protection does not trip the reactor (UFSAR §15.4.6.3.1); ROD MG at power trips the reactor about 25 s later on low pressurizer pressure, and a turbine trip still ends on high pressurizer pressure (#933).** *(OWNER RULING, 2026-12-16: "B. Don't add the trip.")*
- **#927 and #924 closed.** *(OWNER RULING, 2026-12-16: "5, 6 close these.")* #924: SG FEED OFF and TURBINE TRIP stay one-press.

## What binds, and document hygiene

- **Four rules decide what is law.** *(OWNER RULING, 2026-07-27: "I think we have too many
  instructions in this project and it's starting to confuse the coding agents and gum up the
  works… Go with your recommendations")*
- **The open-issues list and the project-status cuts.** *(OWNER DIRECTIVE, 2026-09-12: "Implement
  the ruleset and Claude.md cuts as recommended.")*
- **The manual revision number advances only at a release.** *(OWNER DIRECTIVE, 2026-08-06: "The
  revision number only matters during a release to the website. Revision numbers should never go
  up until a release happens.")*
- **The standing-procedure list is capped at 25.** *(OWNER RULING, 2026-08-10: selected "Cap at 25,
  evict to TRAPS.md" from options I wrote — a selection, not verbatim words)*
- **The project-status history cut.** *(OWNER RULING, 2026-07-27: "Execute the cut.")*
- **Not an owner ruling — recorded for provenance.** On 2026-10-18 `test/run_doc_budget.js`'s
  `MAX_WORDS` was lowered 15,000 → 5,700 (measured 4,968 after the prune, plus ~15 % headroom).
  The agent's call under the 2026-08-06 ruling above, whose direction is *cut, never raise*; it
  needs no new ruling to lower and would need one to raise.

## Gates, pushes and agents

- **One `run_all` per push, not per change.** *(OWNER DIRECTIVE, 2026-09-12: "Can we save the gate
  until just before pushing instead of doing it after every change?")*. Measured that day: four
  34-minute runs for one bundle, ~100 minutes of it waste.
- **Agent cost is tool calls, not prompt length.** *(OWNER DIRECTIVE, 2026-09-12: "How can you be
  more efficient with time and tokens without sacrificing quality?")*. Counted across two lanes that
  day: ~34 dispatches, 13 full `run_all` runs, ~8 h of gate wall time; the expensive agents ran
  300–360 tool calls each; seven agents ran 84–156 for five of them, then 1231 and 2274.
- **Context and call economy.** *(OWNER, 2026-12-17: "I believe atomic sandbox, and the Hermes system
  both have some newer methods of token, saving and time, saving and stuff that methods that we worked
  out. Can you take a look at those and see what you could implement?")* Adopted from the Atomic
  Sandbox process review (`~/dev/Project_Gadget/scratch/process-review/REPORT.md`, 2026-12-03; its
  owner adopted it that day): the lead's context reached 605k, 356 text-only replies to
  notifications cost 86M tokens, and 92 % of subagent turns made one tool call (2,317 single small
  reads, 298M).
- **Four Atomic Sandbox practices adopted.** *(OWNER, 2026-12-17: "Implement all four of those")*, on
  this list put to him that day: (1) turn off the claude.ai connectors in this project's settings
  (`disableClaudeAiConnectors`: Vercel, Gmail, Docs; the Atomic Sandbox precedent); (2) a Sonnet critic
  for low-risk work (docs, tests, tooling, non-physics data), amending 2026-10-18's "Use opus as the
  critic"; (3) Reactor Dynamics' heavy runs join `~/dev/heavy-run.lock` (`tools/heavy_lock.js`);
  (4) drop the STILL OUTSTANDING block (the Atomic Sandbox did on 2026-11-29: "Remove the still
  outstanding requirement part of your replies"), keeping KEEP GOING and the three waiting reasons.
- **Sonnet by default, Opus where judgement is the work.** *(OWNER DIRECTIVE, 2026-09-18: "change
  our standard practice to use sonnet agents for well scoped work and only use opus agents for
  Work that needs more intelligence")*
- **Opus writes prose.** *(OWNER DIRECTIVE, 2026-09-24: "I'm thinking of changing the policy to
  have you use opus to write prose.")*
- **Fable judges taste.** *(OWNER DIRECTIVE, 2026-10-13: "When a decision requires taste, I want
  you to use a fable agent.")*
- **"Gate X forces Y" is a claim — grep for a ruling on Y first.** *(OWNER, 2026-09-25: "Do it")*
  — a bring-down overrode his "use the board's" MW on a misread N6.
- **Walkthrough changes gate on both routes.** *(OWNER DIRECTIVE, 2026-09-24: "Make the
  adjustments to your process as you recommend")*
- **Hand finished work to a fresh agent for a quality pass.** *(OWNER DIRECTIVE, 2026-09-11: "Upon
  completing your work, spawn a subagent to do a full and thorough quality pass through it for any
  remaining bugs, issues or QoL improvements.")* Extended to a loop *(OWNER DIRECTIVE, 2026-10-18:
  "I think we should use I think it's called a gauntlet loop where one agent builds something and
  a second critiques it then the first goes back and edits based on the second agents critique.
  Use opus as the critic.")*

## The 1.13 board and the strip charts

- **A player can understand the plant from the board alone.** *(OWNER, 2026-12-27: "A player should be able to understand the plant without looking at the control panel.")*
- **Every indication is on the board; the panel only carries copies.** *(OWNER, 2026-12-27: "deltaT and deltaREF? ... Thats where I look for them. We can put a small deltaREF next to the rod buttons. I think all indications should be on the board and they can have a copy near the controls in the control panel if useful.")* "Them" is the space above the reactor, where the key readings stand as a gauge cluster.
- **The control panel holds controls only, and a Main or All switch sets how many readings the board shows.** *(OWNER, 2026-12-26: "The new control panel looks very busy.")* Then the same day: *(OWNER, 2026-12-26: "Your main/all reading switch looks decent let's go with that unless we have a better idea.")* The diagram never changes with the tabs.
- **Readings is one toggle button.** *(OWNER, 2026-12-27: "Make the readings main/all one toggle button, it was fiddly trying to click on the small, individual buttons.")*
- **The controls stand in one column at the right.** *(OWNER, 2026-12-26: "You made the control panel two columns wide. I was thinking make it one column wide about the width one of the current columns of controls that is currently on the right side of the diagram.")*
- **The new panel starts from the old board's controls.** *(OWNER, 2026-12-26: "I'm thinking for the v1.13 board we basically take the control panels we have now and stick them in the new control panel. My biggest issue with the new panel design is the design language. We could start with the old diagram controls as the basis and then improve from there.")*
- **The vital gauges are arcs with the number inside and the trend below (version D).** *(OWNER, 2026-12-26: "i like version d of the vital gauges.")*
- **The main readings keep a faint box, which crosses nothing.** *(OWNER, 2026-12-26: "On the main readings sounds good. We just have to make sure the box doesn't intercept other objects.")*
- **The alarm list is always open.** *(OWNER, 2026-12-27: "The alarm panel should always be visible and shouldnt start minimized.")*
- **Rewind stands in both places, beside the clock and on the strip chart.** *(OWNER, 2026-12-27: "It makes more sense to put rewind where you had it in the top right. It could be in both places.")*
- **The part a control works is lit by a glow.** *(OWNER, 2026-12-27: "The equipment highlght should be a nice glow coming from behind/around it.")*
- **A crossing pipe is drawn over the other, with no black gap.** *(OWNER, 2026-12-27: "The PZR spray line and cooler lines that go over the main collant lines havint he black next to them looks bad. just have the pipe drawn over the other pipe.")*
- **A running system moves; a system that is off is dull gray.** *(OWNER, 2026-12-27: "I think if any system is running it has its running animation if its shut off then it goes dull grey.")*
- **Unborated water is called makeup water.** *(OWNER, 2026-12-27: "Plain water should be called makeup water")*
- **No arrowheads where moving flow marks show the direction.** *(OWNER, 2026-12-27: "I don't think those white arrows are needed when the system is actually animated and I can see the flow movement.")*
- **On the 1.13 board the coolant flow percent is calculated from the gpm.** *(OWNER, 2026-12-27: "Calculate it from gpm")* Said of the Coolant flow reading. Supersedes, for 1.13, the 2026-09-04 ruling that the board shows the raw meter; the low-flow trip stays on the raw meter.
- **The strip charts stand at the left of the diagram on wide screens.** *(OWNER, 2026-12-27: "One thing I don't like is that on wider screens the controls are far away from the diagram. What if we anchor the diagram to the right edge and when there is enough space to its left we can have a new panel of strip charts appear.")*
- **The strip charts keep only the settings gear.** *(OWNER, 2026-12-27: "Let's remove the buttons except the setting gear from the strip charts and find a home for the gear that doesn't remove space from the strip charts.")*
- **Strip chart events are sorted into categories with toggles.** *(OWNER, 2026-12-27: "In the strip chart menu add an option with toggle buttons for events. Split the events into categories: controls the player manipulated, systems events, alerts/alarms. Any categories am I missing?")*
- **The time axis is set in the chart settings.** *(OWNER, 2026-12-27: "Put the x axis controls in the settings menu. Add a setting to turn on/off the auto x axis for time warp. Add a player enter able time length for the x axis. Add an all time option as well that shows all the recorded time.")*
- **The size of an injected failure is typed as a number.** *(OWNER, 2026-12-26: "for 1.13 i think that injected failure slider should be a fill in field and tells the range that can be entered. for LOCA it could be a range from a trickle to a full coolant loop pipe shear and the user enteres the break size and it could give more info like gpm at current conditions. this would give the user more information and more power over the failures.")*

## Releases, versions and the changelog

- **Alpha, and the update-tracking page.** *(OWNER DIRECTIVE, 2026-08-04: "The next release will
  take the program out of pre-Alpha and into Alpha and bring back the update tracking page. Update
  tracking summaries/lists should be concise.")*
- **Out of alpha with 1.12.0: the name is plain `X.Y.Z`.** *(OWNER DIRECTIVE, 2026-12-24: "Also, I
  think v1.12 should take it out of alpha and into release. We don't need to say release just remove
  the alpha stuff")* — supersedes "only after audit #831 closes" of 2026-12-09, and keeps that day's
  numbering *(OWNER, 2026-12-09: "Keep the version numbering as we have it now and just drop the
  alpha stuff")*. What shipped up to `Alpha 1.11.2` keeps its name: entries, seals, tags.
- **1.12 ships the board of 1.12.0-rc3; the new board waits for 1.13.** *(OWNER, 2026-12-26: "I'm
  having second thoughts about the new diagram being ready for v1.12. I'm thinking we push it until
  it's perfect instead of trying to rush it into 1.12. We can get the other fixes out in 1.12 much
  faster.")* `?board=new` opens it on test builds only, never on the live site or in the offline file.
- **A release is not done until a Production deployment exists.** *(OWNER, 2026-08-04: "Let's fix
  the gap and release.")*
- **Version and changelog ticked at the first push to `develop` after a release.** *(OWNER
  DIRECTIVE, 2026-09-03: "The version should be ticked up appropriately and change log updated as
  if it was going to main… so that I can review all of this stuff before it gets pushed to [main]
  and published.")*
- **Numbered release candidates.** *(OWNER, 2026-09-03: "add a release candidate version number to
  the right of rc so I can keep track of the release candidate builds")*
- **Flag-gated features get no `changelog.html` entry.** *(OWNER RULING, 2026-09-03: "they're
  technically not released so don't put them in the change logs yet")*
- **Y is for new things, not visible things.** *(OWNER DIRECTIVE, 2026-07-31: "I think we should
  have the y part of the change number be for major changes or feature additions in order to
  reduce the change number blowup. Z is for smaller changes and fixes even if they are player
  facing.")* — the old wording took the version 1.2.0 → 1.11.0 in eight days.
- **Facts only on the changelog page.** *(OWNER, 2026-08-04: "Just keep to facts in the changelog
  page. Minimize prose.")*
- **Simulator changes only.** *(OWNER DIRECTIVE, 2026-08-06: "Also, don't include website changes
  in the changelog. The changelog is strictly for simulator changes.")*
- **1.12 is released once the points of the 1.12.0-rc6 play test are fixed.** *(OWNER, 2026-12-27: "I have finished my playtest and
  below are my observations. they are minor and after you fix them you can release V1.12.")*
- **Hold Full Power is public in 1.12.** *(OWNER, 2026-12-27: "I think hot full power is ready for release.")*
- **The vital gauge trends show 10 minutes.** *(OWNER, 2026-12-27: "I think the vital gauge strip charts should show 10 minutes.")*
- **1.12.2 is released** once its gates are green. *(OWNER, 2026-12-30: "Release 1.12.2.")*
- **The About page waits for a later release; the owner writes it.** *(OWNER, 2026-12-30: "I do want to add my own about page but I don't have time to write right now. Let's save it for a later release..")*
- **A logo is to be designed, several to choose from.** *(OWNER, 2026-12-30: "yes, design a logo. Design a few to set me see different ideas to figure out what I like.")* Chosen the same day: C1, the reactor vessel with two rods and a blue glow, without a tile *("I like c1 the best so far", then after the variations "1 is still the best")*; it replaces the atom emoji in 1.13.
- **For 1.14: "Late fuel" stops near 210 ppm boron at full power, and "A Restless Night" is the load-following scenario of #529, with grid demand.** *(OWNER, 2026-12-30: "Yes to all three.")* The third: #976, #970, #876 and #576 close when 1.12.2 is released.
- **For 1.14: feedwater temperature follows turbine load on the SLS-100, with a loss-of-feedwater-heating failure (#981).** *(OWNER, 2026-12-30: "make feedwater temperature follow load. It affects ordinary operation, and it opens up a standard overcooling accident." and "Add it to 1.14".)*

## Issues

- **The filing bar.** *(OWNER DIRECTIVE, 2026-09-20: "The last few sessions kept adding issues by
  themselves but I found a lot of these issues went on a tangent and are a waste of time.")*. Of 34
  closed as not worth doing that day, 6 concluded in their own body that nothing should change; 8
  were tests about tests.
- **The review and work-next labels.** *(OWNER DIRECTIVE, 2026-07-31: "The review tag is for when
  the ai wants me to review something before closing the issue"; "Add an owner review tag and a
  'work next' tag to issues")*

## Operations

- **The Hold Full Power walkthrough (#932) stays off the public channel.** *(OWNER RULING, 2026-12-10:
  "Don't set the hold full power walkthrough public yet.")* `procedure:pwr_hold_power` is preview: no
  public menu row, end-card button, manual text or changelog line names it until he says so.
- **`C:\grok_build\RD_Ops\` holds the site's operating record.** *(owner, 2026-08-08: "Set up the
  folder as store secrets as you recommend.")*
- **The Fission Sandbox lab ships on `develop`, public before its source.** *(OWNER, 2026-11-05,
  relayed by the Project_Gadget session: "When you have the more solid build I want you to have the
  reactor_dynamics agent add the sim to reactor dynamics develop branch so I can test it online.";
  confirmed 2026-11-06 with "1" to the option "Add the lab, then push it together with #825 as
  rc10, after the full test run", asked with the caveat that the R⚛D repo and tester URL are
  public while the lab's source repo is private, so the AGPL source offer is not settled.)* The
  bundle is Project_Gadget d059763 under `lab/`. Renamed the Atomic Sandbox (owner, 2026-11-06, relayed: "Let's lock it in. I like the suggestion of using atomic sandbox by itself whenever reactor dynamics context is clear. Also, yes on the colon."), and its link is a home-page row, not a Main Menu door (owner, 2026-11-06: "The Atomic Sandbox link should be on the home page not in the simulator selection page."). The row sits behind the preview-stage `lab` flag, so offering it on the public site is still his call.
- **Walkthrough text is plain language (#969).** *(OWNER, 2026-12-22: "I found a lot of issues with
  jargon the average person will not know." … "theres a lot of poorly worded parts of the
  walkthroughs. we should do a pass to clean them up."; on five before/after pairs: "Your writing
  examples look good.")* The five pairs and the rules drawn from them are W8 in
  `Blueprint/CHECKLIST_WRITING_GUIDE.md` §5. The pairs are what he approved; the rule list is the
  agent's reading of them.
- **Every walkthrough and scenario step ends with a feedback statement, not thumbs (supersedes the 2026-12-16 entry below).** *(OWNER, 2026-12-21: "I want to change the thumbs up/down after every step. Let's change it to a statement that says if they had any issues with the step to leave feedback. This makes it less ambiguous I think")* Built as "If you had issues with this step, leave feedback." ("leave feedback" opens the form from `step_rating` with the step as context; no rating filed). Departure, reported to him: "any" dropped so the line fits one row of the 268 px card column (272 vs 250 px, MEASURED). Leg-end and list-end "Was this clear?" thumbs unchanged.
- **SUPERSEDED 2026-12-21 (above).** **"Was this clear?" 👍/👎 under every walkthrough step; a 👎 offers the feedback form.** *(OWNER,
  2026-12-16: "We should add the "what this clear" thumbs up/down to each walkthrough step
  discreetly below everything")* *(OWNER, 2026-12-16: "If they click things down, below it, it
  should ask them if they want to leave feedback and provide a link to the form.")* Built as the
  step card's last line, under Continue (`rating{kind:'step'}`, id `<leg>.<step number>`); the 👎
  prompt opens the form from `step_rating` with the step as its context line. Departure, reported to
  him: the prompt takes the thumbs' place on the same line, not a line "below it", because a second
  line lifted the pinned Continue or landed half under the fold (MEASURED 1440x900, 2026-12-16).
- **A second PWR: a simple, all-manual plant on the PWR2 engine for showing dynamics; the full PWR
  keeps procedures and accidents (#950).** *(OWNER, 2026-12-16: "I would like to start a new plant.
  This will be a simplified version of the current PWR. It will use the same physics engine. This
  will be a stripped down version of it entirely manual no safety injections or anything because we
  won't have any failures. This plant will be used to more easily show the reactor dynamics in the
  different plant dynamics. The current plant would be more used for procedures and accidents and
  things like that.")* Plan and the owner's open decisions live on #950.
- **Simplified PWR decisions (#950).** *(OWNER, 2026-12-16: "1. No automatic trip, but it should
  still have alarms. Maybe when we would be hitting an automatic trip it should start flashing the
  scram button. Then at least the player would know that they've hit a limit and should be ramming
  it at this point or the plant would be automatically ramming, but it wouldn't take away their
  manual control. 2. We should include meltdown. 3. Yes include manual feed water. 4. A new simpler
  board based off of today's board at least we could reuse some of the components. Unless you have
  a better idea for how this board should be laid out or designed. We could reuse the major
  components and just re-organize them. 5. We can call it the simplified PWR. Until we find a better
  name.")* So: no automatic trip; alarms stay; the Reactor Trip button flashes where the full plant
  would have tripped; the damage/meltdown model stays; feedwater is manual; a new board reusing
  today's components; working name "Simplified PWR".
- **Simplified PWR: feedwater MANUAL and AUTO; setpoints are sliders (#950).** *(OWNER, 2026-12-16:
  "What if we have a manual and automatic modes? And then this way, I can try out both modes and if
  it's not too much of a pain leave out the automatic mode. I'm also thinking that instead of
  filling out a field with a number, those will get sliders so the player can intuitively see how
  much of what they're doing is at the higher or lower middle point")* Feed AUTO matches feed to
  steam flow; MANUAL is the feed slider. AUTO may be removed after he tries both. Every setpoint
  control is a slider showing its position in range.
- **Simplified PWR board: layout A; control rods stay buttons (#950).** *(OWNER, 2026-12-16: "Layout
  A. I'm thinking we should keep the control rods as a button. What are your thoughts on that?")*
  Agreed in reply: hold-to-move IN/OUT buttons at the fixed bank speed, plus a read-only position
  bar (fully in to fully out, with steps) beside them; the other setpoints stay sliders.
- **A hotwell on the secondary, both PWR plants (#950).** *(OWNER, 2026-12-16: "Should we model a
  hot well? That would give us a nice closed loop on the secondary side." / "I'm also thinking we
  should model the hot well for the old plant as well")* The owner ruled only that a hotwell is
  modelled on both plants. Building it mass-only (condensed steam fills it, feed draws from it, low
  level costs the feed pumps their suction), first without makeup or reject, was the
  COORDINATOR'S design choice, not his words; makeup is put to him separately (2026-12-16).
- **Simplified PWR: a closed secondary — the code safeties and the ADV discharge to the condenser,
  and there is no hotwell makeup or reject (#950). Coordinator proposal 2026-12-16 on the owner's
  "simpler is better"; NOT an owner ruling.** *(OWNER, 2026-12-16: "Not venting would remove two
  parts, the vent and the makeup water. I think simpler is better. Thoughts?")* The question is his;
  the build is the coordinator's proposal, the default while he gives no other answer: (1) safety
  and ADV steam on the simplified plant goes to the condenser while it is available (pressure still
  relieved, the mass returns to the hotwell, the heat loads the condenser like dump steam; with the
  condenser lost it vents), the condenser sized for the 100 % dump (UNVERIFIED); (2) `cd.makeup_enabled` is
  forced off on the simplified plant, so the CST is inert; (3) the full PWR is unchanged, bit for
  bit (atmospheric vent, CST makeup). The steam line break still leaves the loop: it is a failure,
  and the simplified plant has none.
- **Simplified PWR: no rod stops, no shutdown-rod locks, no shutdown-rod panel — Reset pulls the shutdown
  rods and the board warns (#950).** *(OWNER RULING, 2026-12-16: "Go with your proposals", answering the
  coordinator's three proposals:)* (1) every rod stop is removed on the simplified plant — the 103 %
  overpower stop, the intermediate-range stop (and the startup-rate block the proposal named; this plant
  has none) — and warns instead: the stops still compute, the alarms still light and the Trip button
  still flashes, but the rods keep moving; (2) the shutdown-bank locks (control rods fully in; never
  critical on the shutdown rods) become WARNINGS — nothing is refused; (3) the SHUTDOWN RODS panel is
  removed from the board: the shutdown rods stay out at power and drop on a trip as before, pressing
  Reset withdraws them in about 3 s, and when that pull would be unsafe (boron too low, or control rods
  not fully in) the board shows "Boron too low: pulling the shutdown rods can go prompt critical" (or
  the control-rod form) and still does it. The full PWR is unchanged.
- **Simplified PWR "arcade" drive (#950): the shutdown bank goes fully in or out in about 3 s —
  the OWNER'S REQUEST; the control bank at 3x the selected speed, boron at 10x (the makeup path's
  boron transport, not its water), and a TRY AGAIN button that returns to the last reactivity ZERO
  (else the boot point) — COORDINATOR PROPOSALS on his words, NOT owner rulings.** *(OWNER,
  2026-12-16: "We could think of the simplified plant as the 'arcade' version. What else could we do
  to speed things up and make it easier for player to operate and see effects?  The shutdown rods
  could move quickly and go full in or out in a few seconds.")* The coordinator's rule for all of
  it: speed up the OPERATOR, never the PLANT — reactor kinetics, feedback coefficients, heat
  capacities and flows stay as they are. The trip insertion is not slowed; the full PWR is unchanged,
  bit for bit. The x10 boron leaves the boron balance OPEN (declared): the makeup's effective
  concentration is above the 2,500 ppm tank on a boration and negative on a dilution. The
  shutdown-rod panel and its two refusing doors that stood here as a COORDINATOR DEFAULT are
  superseded by the owner ruling below.

- **Simplified PWR: every relief path vents with instant makeup; one RELIEF OPEN lamp; condenser
  scale 1.5 (#950). Coordinator proposal 2026-12-16 on the owner's words; NOT an owner ruling.**
  *(OWNER, 2026-12-16: "Or we could cap the pressure without losing inventory?  This would be like
  having a fast makeup source while relieving pressure." / "We could think of the simplified plant
  as the 'arcade' version.")* The build is the coordinator's proposal, the default while he gives no
  other answer. It SUPERSEDES item (1) of the closed-secondary row above: (1) the pressurizer PORV
  and code safeties, the SG code safeties and the steam ADV all vent — the fluid leaves with its
  enthalpy, which caps the pressure — and the same mass returns in the same step as cooler water:
  the primary's at the charging enthalpy, about 515 °F (268 °C) at power, through the charging
  connection (cold leg); the secondary's into the hotwell at condensate temperature; the PRT sees no flow and the condenser
  carries none of the relief heat, with or without circulating water; (2) the simplified condenser's capacity scale is 1.5,
  not 2.14 (UNVERIFIED); (3) one RELIEF OPEN lamp on the simplified board, read from instruments;
  (4) the full PWR is unchanged, bit for bit. Items (2)–(3) of the row above stand.
- **Simplified PWR: meltdown — instant makeup on the SECONDARY relief paths only; the PORV and the
  pressurizer safeties lose inventory to the PRT again (#950).** *(OWNER, 2026-12-16: "Go with your
  proposals")*, answering the coordinator's proposal: "Meltdown on the Simplified plant: instant
  makeup on the SECONDARY relief paths only; primary relief (PORV, pressurizer safeties) loses
  inventory to the PRT again, as on a real plant." It stands on the earlier ruling *(OWNER,
  2026-12-16: "2. We should include meltdown.")* (row "Simplified PWR decisions" above). Scope:
  exactly this item. It SUPERSEDES the primary half of item (1) of the vent-plus-makeup row above
  (the primary makeup at the charging connection and the PRT bypass are retired); the SG safeties'
  and ADV's instant makeup, the RELIEF OPEN lamp, the condenser scale and the full PWR stand.
- **Simplified PWR: the primary relief makeup becomes a switch the owner can try both ways (#950).**
  *(OWNER, 2026-12-16: "3. I'm not sold on this yet. Can we make it a toggle option so I can try both
  and then decide?")*, on the row above. The switch is his ruling; its shape is the next row.
- **Simplified PWR: ONE switch, PRIMARY AUTO-FILL, default ON (#950). Coordinator proposal 2026-12-16
  on the owner's words; NOT an owner ruling, pending his confirmation.** *(OWNER, 2026-12-16: "If we
  have charging in manual we will slowly overfill the plant since there's no letdown. Don't we want
  an auto fill for the primary loop that has an on off toggle?")* The coordinator merged this with
  the makeup switch above: ON = the automatic pressurizer level control runs charging and the PORV
  and pressurizer safeties' discharge is made up at once (PRT bypassed); OFF = level control off,
  charging held at the flow that balances letdown (seal injection included) at the moment of
  switching, and the relief fills the PRT and leaves the RCS; the automatic letdown isolation on low
  pressurizer level stays in both positions. Refused by name on the full PWR; an old save loads ON.
  Neither position protects the core on a loss of feed with no trip (MEASURED 2026-12-16): OFF, pumps
  running — damage 136.8 min, melt 306.3 min; OFF, pumps stopped at core void > 0.5 — damage 21.5 min,
  melt 46.5 min; ON, pumps running — no damage in 10 h but the RCS drains to 2,563 kg; ON, pumps
  stopped — damage 385 min, melt 467 min (critic).
- **Simplified PWR: the reactor coolant pumps get their ON/OFF control on the board (#950).**
  *(OWNER, 2026-12-16: "The coolant pumps should have the on/off controls")* Built as a COOLANT PUMPS
  ON/OFF panel beside the pump, reading the breaker and sending the full board's `set_rcp`.
- **The hotwell level is drawn in the condenser itself (#950).** *(OWNER, 2026-12-16: "The diagram
  itself can be the hot well level gauge. We can shorten the YouTube inside the diagram and then add
  a level indication on the left side, similar to the pressurizer and steam generator. This
  indication could show the normal operating range on it as well.")* Read as: shorten the condenser
  drawing's tube bundle so the hotwell water shows at its bottom, with a level scale on the left like
  the pressurizer and steam generator, marked with the normal operating band. ("YouTube" is taken as
  a dictation slip for the tubes; stated to him.)
- **"Was this clear?" for guided scenarios too.** *(OWNER, 2026-12-16, cut off mid-sentence: "So we
  added the thumbs up/down to the walk-throughs, but we never added them to the scenarios. We should
  add that to the")* Coordinator's reading, same day: give each guided scenario the per-step rating
  walkthrough steps have, keeping the list's end-of-list rating. Built as ONE line at the foot of the
  guided list rating the current (cyan) row (`rating{kind:'scenario_step'}`, id `<start id>.<row>`),
  because the list is one fitted checklist with no room for a line per row.
- **Full PWR: SCRAM stays the reactor trip breakers alone; the separate ROD MG button is kept as is (no merge).** *(OWNER RULING, 2026-12-17: "2. Keep the rod MG button as is." — to "Should SCRAM also trip the ROD MG sets so the ROD MG button can go?", options 1 keep separate / 2 merge / 3 keep but guard it)*
- **Simplified PWR: the trip button goes back to green when the plant is back inside every trip limit.** *(OWNER DIRECTIVE, 2026-12-17: "Also, I think the scram button goes red when a real plant would trip but it never goes back to green when out of that danger zone. It should.")*
- **Simplified PWR: adopt Fable's clean-slate board design (2026-12-17 prototype), with the control rods as a slider and one feed pump drawn, not two.** *(OWNER DIRECTIVE, 2026-12-17: "I like the new design fable came up with. Let's make a few adjustments. Make the rod control a slider. Remove one of the SG feed pumps.")*
- **Simplified PWR: proposal for its own simpler "arcade" physics engine — under discussion, not yet ruled.** *(OWNER, 2026-12-17: "I'm thinking we build a new, simpler physics engine for the simplified plant. What are your thoughts on this? I would like it to be more of an \"arcade\" mode where things happen more quickly and it doesn't have to be perfectly accurate but it should show the correct trends. This would allow people to tinker and see the dynamics. It could also remove the need for coolant management while still showing shrink and swell.")*
- **Simplified PWR arcade engine: go; slow processes run about 60x (xenon peak ~7 min), adjustable later; the screen shows xenon level and its effect.** *(OWNER RULING, 2026-12-17: "Yes on the time compression for slow processes. We could adjust this later if it doesn't feel right. We should show xenon level and affect on the screen." — to the proposal: build a separate lumped arcade engine with a direction-parity gate against PWR2, ~60x on slow processes)*
- **Xenon shown by its effect, both plants: lead with the rod-step equivalent ("holding back N rod steps"), then the rate ("building/burning out, ~N steps a minute") and a forecast curve to the peak; Industry wording adds pcm and boron-equivalent ppm; % of equilibrium moves to the hover text.** *(OWNER RULING, 2026-12-17: "As recommended" — to "For both plants, xenon as a percent doesn't intuitively tell me much about it. How else could we represent it in terms of affect?" and the coordinator's ranked options 1 rod steps / 2 power / 3 boron ppm / 4 rate / 5 forecast, recommending 1+4+5 with pcm/ppm in Industry)*
- **Arcade engine spec decisions, all as recommended: (1) keep a minimal meltdown path (loss of feed, no trip -> uncovery -> damage -> melt); (2) keep the hotwell as a one-state mass ledger, no condenser vacuum; (3) keep 60x on slow processes (xenon peak after a trip ~8.5 min, corrected from ~7); (4) do not compress coolant heat-up/cool-down; (5) feed AUTO gets a slow trim toward the level program; (6) the PWR2 Simplified profile stays until his playtest of the arcade engine, then retires on his word.** *(OWNER RULING, 2026-12-17: "As recommended" — to the six open questions of the arcade engine spec draft)*
- **Arcade plant: no boron control. Boron is a fixed number shown on the reactivity card; the plant runs at power with the control rods parked mid-bank (about 2,000 pcm each way), a declared departure (a real plant runs near all-rods-out and uses boron); boron stays in the full PWR.** *(OWNER RULING, 2026-12-17: "Let's drop boron from the arcade plant." — to "Thoughts on excluding boron from the arcade?" and the coordinator's options 1 drop boron, rods mid-bank (recommended) / 2 keep one boron slider)*
- **Rod speed: the full PWR keeps the sourced 72 steps/min fast speed (WAT_05, ML11216A094); the arcade plant gets faster rods.** *(OWNER RULING, 2026-12-17: "Keep speed for standard plant. Give arcade faster rods." — to his report "Should we increase the fast rod speed since we are controlling four rod groups with one control? it seems very slow to move them even in fast." and the coordinator's options 1 keep 72 / 2 raise on the full plant / 3 arcade faster)*
- **Simplified PWR: steam dump to 100 % of rated steam flow; no plant manual (#950).** *(OWNER,
  2026-12-16: "Make the dump go to 100%. The simplified it meant to be prototypical. It doesn't
  need a plant manual.")* Coordinator's reading, same day: "it meant to be prototypical" is a
  dictation slip for "isn't meant to be prototypical", since it is given as the reason for a
  non-prototypical dump. Built as a per-profile override: the simplified profile passes
  `dump_capacity_frac: 1.0` to `stepRelief`; the full PWR keeps the sourced 28 % (Ginna §10.4).
  MEASURED before the change, rods held, from 100 %: a 100 % dump keeps the safeties shut on cuts
  to 80 and 50 MWe and nearly shut on a full rejection (97 kg vented in 5 min against 13,543 kg at
  28 %), but over-cools on a half-load cut (power 109.3 % after 5 min). No Manuals/ chapter is
  written for the Simplified PWR.
- **On a software-rendered computer the board gives up about a quarter of its frame rate so no readout blanks.** *(OWNER
  RULING, 2026-12-18: "Let's do it" — given to "Do you accept 25 % fewer frames per second on your PC in exchange for no
  blank readouts?")*. MEASURED: 4.1 to 3.1 frames/s at CPU x6; a board with nothing moving makes 3.5, so no layer cut
  keeps 4.1 (`Diagnostic/TUNING_LOG.md`, session 2026-12-18-develop-f). Paint mode only; clock mode is unchanged.
- **The standard PWR's free-play strip chart starts with net reactivity on it, beside Turbine Load, Reactor Power and Tavg.**
  *(OWNER RULING, 2026-12-18: "I want the plant to start in free play showing reactivity on the strip chart as well")*.
  `PROFILES.pwr.defaultSeries` in `ui/app.js`; walkthrough trend presets are unchanged.
- **The strip chart draws the plant's own indication where there is one, in both display modes; physics only where nothing measures it, or where the
  player picks it.** *(OWNER RULING, 2026-12-23: "If the plant has indications for it we should default the stirp chart to show them. eg. the indicated
  power not the physics power.")*. Replaces the Learning-mode default of physics (`ui/app.js` `sideOf`).
- **Lab efficiency rules adopted: notices answered only when a decision or the owner's wait changes; fresh builder past ~150k tokens; Haiku for mechanical work, Sonnet critics on low-risk lanes; re-checks read only the new diff; `tools/precritic.js` before every critic; a waiting full aggregate holds back new lab steps; sessions start in `~/dev/Reactor_Dynamics`.**
  *(OWNER RULING, 2026-12-18: "Let's impliment the improvements" — given to a ranked list drawn from the Atomic Sandbox's
  2026-11-08 to 2026-12-03 token and time decisions (`~/dev/Project_Gadget/lab/wiki/02 Decisions/`).)* Item 5 (the shared lock)
  offered slots or windows without a pick; the agent chose a priority wait instead, as `tools/heavy_lock.js` records.
- **Pressurizer spray with the coolant pump stopped comes from the charging pumps: same one control, weaker, none without a
  charging pump or power, and the board says why (#973).**
  *(OWNER RULING, 2026-12-23: "Go with your suggestion.")* Replaces the 2026-08-28 ruling "Leave the spray working during a
  blackout to cover the lack of an aux spray. Declare the deviation." and #594's "Keep it, close the issue" (2026-09-21).
  "Only have one set of spray controls" (2026-08-28) stands.
- **Every release candidate runs the gauntlet.** *(OWNER RULING, 2026-12-24: "We should probably have fable put each RC through a gauntlet")*.
  What the gauntlet is (`.claude/agents/gauntlet.md`) and that a HIGH blocks the push are ours, not the owner's words. A push that changes
  only tests or tooling has nothing to play and skips it.
- **Opus 5.6 writes, Fable reviews the writing.** *(OWNER RULING, 2026-12-24: "I think opus 5.6 is probably our strongest writer.", then "We could
  have fable review.")*
- **Walkthrough steps take the short form, on the desktop and on the phone: a goal line, numbered actions, the alarm line, a tick
  list, and the rest behind More.**
  *(OWNER RULING, 2026-12-24: "I like the shorter version of the walkthrough steps you showed me. We should do as you suggest for
  both desktop and phone versions if you haven't already.")* Replaces the 2026-10-02 ruling on #819, "B" (keep the Background block
  always open), for a step in the short form. That ruling stands for a step not yet converted. How to: `Blueprint/SHORT_STEP_GUIDE.md`.
- **One simpler plant on the home page, not two; the Atomic Sandbox sits under Works in progress.** *(OWNER, 2026-12-25:
  "On the home page atomic sandbox should be under work in progress. You also have two simplified/arcade plants. This is
  supposed to be one plant not two.")* The one kept is the Arcade PWR (its own engine and board, the replacement ruled
  2026-12-17); the Simplified PWR card and its flag are gone. Its code stays for old saves (`?engine=pwr_simple`) and
  can be removed after v1.12.
- **The shutdown starting conditions carry decay heat (#863).** *(OWNER, 2026-12-26: "863: yes, cold starts should probably
  have some decay heat.")*
- **After a failed scram with the reactor trip breakers still closed, the safety injection reset is refused (#829).** *(OWNER,
  2026-12-26: "829: yes", to "should the safety injection reset be refused while the reactor trip breakers are still closed?")*
- **A step's Background text: target three sentences, five the absolute most (#815).** *(OWNER, 2026-12-26: "815: three. Would it
  make sense to make a target of three but 5 absolute max if necessary?")* Replaces the cap of 10 (2026-09-25, "C").
  Importance decides, length second. *(OWNER, 2026-12-26: "I agree with that second writer that we don't want to cut
  important info just to meet an arbitrary length."; the same day, on the scope: "I was also talking about worksteps.")*
  So it covers all step text (goal line, numbered actions, checks, More), not only the Background.
- **The Industry wording no player can reach is deleted; one plain wording is kept (#792).** *(OWNER, 2026-12-26: "792: delete.")*
  Replaces the "two registers for every label" convention.
- **1.12 ships the new desktop board and the new phone layout; the old board stays reachable as a link to a frozen copy, not as a
  switch.** *(OWNER, 2026-12-26: "We have made so much progress should we move the new board to v1.12? That would save me from testing
  twice if 12 will be short lived"; "We could hedge and put an option to use the old board."; then, to a Settings link to the frozen
  1.12.0-rc3 instead of a switch: "The link makes sense".)* Replaces 1.13 for the board (2026-12-25, "Sounds good") and "Skip it" for
  the old board. The Instructor becomes 1.13.
- **The Main Menu has an Announcements section at its top.** *(OWNER, 2026-12-26: "On the top of the main menu I want to add an
  announcements section. We can put announcements of new features and put the link for the v1.12 board.")* The entries are data in
  `site/news.js`. Open by default for everyone, a first visit too *(OWNER, 2026-12-26: "Why start the announcements folded?  Most people
  won't bother to open them I think")*; folded only by the player's own Hide, until a newer entry, or on a phone held sideways.
- **The atmospheric dump valve is sized for this plant by measurement, not by scaling a real one (#876).** *(OWNER, 2026-12-26:
  "For the atmo dump valve I think we should measure and decide the correct size for our plant not just go with a scaled down one
  from real plant specs. I consider the real plant specs to be a starting point and reference.")* Replaces "scale by thermal
  power" (2026-09-08, #659) for this valve. 4.98 % stood until 2026-12-27; the measured size is 9 % of rated steam flow (1.12.2).
- **A walkthrough step has no separate checks: the numbered action is the check.** *(OWNER, 2026-12-26: "It shows checks below the
  worksteps. Shouldn't checks be part of the worksteps?  The location under the steps is confusing as to when they should be
  completed. Is it part of the current workstep or a later one?"; then "We could just make the check a part of the workstep. Why
  does it have to be a separate line?")* What a check asks for stands in its action's own sentence. Replaces the section "Checks".
- **Circle and X.** *(OWNER, 2026-12-26: "Is it possible to keep the numbers and put a circle to the left of the number of the step
  the player is on.  When the step is completed put an X in the circle. The circle x is actually an industry standard for working and
  completing worksteps.")* The number always stays. An action that falls back out loses its X.
- **Only the workstep in work has an open circle.** *(OWNER, 2026-12-26, on the pictures: "It's showing circles for worksteps that are not in work. Only the in work workstep should have a circle.")* One open circle, on the highlighted
  workstep; finished ones have the X, all others only their number. One that falls back out is the one in work again. "Keep ..." conditions are part of the wait they accompany, not worksteps.
- **On a phone the finished worksteps fold.** *(OWNER, 2026-12-26: "On the phone we could hide the completed worksteps to save room")* One line over the workstep in work, "1 to 3 done"; a tap shows them. Desktop unchanged.
- **A range to keep is a standing order with its own open circle.** *(OWNER, 2026-12-26: "We could have a standing orders kind of step that says to move the rods if X happens for example.  keep the open circle on it and bring attention to it when it become relevant.")* This amends "Only the workstep in work has an open circle": one on the
  workstep in work, one on the standing order, never a third. When it is due it comes first, whatever else the step still asks for.
- **The card heads it "Continuous action", not "Standing order".** *(OWNER, 2026-12-26: "Is there a more proper term than standing order?")* The NRC uses "standing orders" for general instructions to the staff (Inspection Procedure 42401);
  operating procedures say "continuous steps" (H. B. Robinson writer's guide, ML14174A956, p. 5). Code names (`stand`) stay.
- **The Instructor's button "Leave it" reads "Dismiss".** *(OWNER, 2026-12-26, their wording, passed on by the coordinator.)*
- **A gauge is marked for watching only when the step says what for.** *(OWNER, 2026-12-26: "Reactor power and coolant temp were often highlighted during the walkthrough but nothing told me what to watch them for.")*
- **A walkthrough's introduction stands on the menu's card, not on the step.** *(OWNER, 2026-12-26: "I think if we have an introductory/summary paragraph for a walkthrough it should be on the menu when you select the walkthrough. We could make the design language of the walkthrough selection similar so you click on it and it expands the scenario card showing the introduction. This keeps the walkthrough tab cleaner.")* Never "In this part" *("it sounds odd")*. Its pattern is his text for Startup Part 3: "The plant is running at 10% power. In this walkthrough you take the plant to 100%. To do this you will lower the boron, raise the turbine load and maintain reactor temperature by manipulating the control rods."
- **The side panel's first tab is named for what runs.** *(OWNER, 2026-12-26: "Rename the instructor table to \"Walkthrough\" when a walkthrough is running. Same for Scenarios change it to say scenario. This tab should be dynamic.")*
- **A walkthrough opens at step 1, also when the plant has already done it.** *(OWNER, 2026-12-26: "It jumps straight to step 2 and so I don't know what step 1 is.")* Replaces the catch-up of #607 item 7.
- **1.13: a click on a part of the plant opens its controls in a tab of its own, not in a pop-up.** *(OWNER, 2026-12-30, multiple choice in the main session, passed on by it: "Own tab".)* The pop-up goes once the code has settled on the tab.
- **The turbine's load rate starts at 2 MW a minute.** *(OWNER, 2026-12-28: "we should change the default turbine rate to 2mw/min instead of 5".)* The box still takes 1 to 200. The sourced 5 %/min of rated stays the envelope and the steam
  dump's arming limit (C-7). A save keeps the rate it carries; one without a rate was made while the box read 5 and loads 5.
