# Lanes — working in a repo that may have three agents in it

**Status: ADVISORY, except where an owner quote is reproduced.** The binding form of these
rules is the short block in `CLAUDE.md`; this file is the *how* — the worked failures each
rule was written from, the detection's blind spots, and the merge procedure. Same relationship
`Blueprint/SOP.md` has to the Hard Rules, and it exists for the same reason: the rules are
short, the evidence that stops them being re-litigated is not, and `CLAUDE.md` is paid for on
every turn by every agent.

Split out of `CLAUDE.md` on 2026-08-10, when that file hit its 15,000-word cap. The lane block
was **2,510 words, 17 % of the whole file**, and almost all of it was history. Nothing here was
deleted in the move; the citations came with it, and `Blueprint/**.md` is on the HR11 scan
surface (`test/run_hardrules.js`), so every owner quote is still counted where it was.

---

## 1. Why a branch is not isolation

Two sessions in one working directory overwrite each other's files and sweep each other's work
into the wrong commit. **This is not hypothetical: it happened on 2026-07-29 and cost a set of
manual edits their attribution.** A branch does not isolate anything — only a separate working
directory does, which is why the lanes are worktrees and not branches.

| Working tree | Branch | |
|---|---|---|
| `~/dev/Reactor_Dynamics` | `develop` | the main working branch |
| `~/dev/RD_workbench` | `workbench` | overflow lane 1 |
| `~/dev/RD_backshop` | `backshop` | overflow lane 2 |
| `~/dev/RD_Audit` | *(none — detached)* | the AUDIT LANE, not a work lane |

**On the Mac since 2026-11-29** (`RULINGS.md`, Lanes). Paths come from `tools/lane_root.js`
(`~/dev`; `C:/grok_build` on Windows; `RD_LANE_ROOT` overrides). A standing lane's `node_modules`
is a symlink to the primary's, excluded via `.git/info/exclude` (`.gitignore`'s `node_modules/`
matches directories only). Older `C:\grok_build` paths below are the Windows record.

A new STANDING lane comes from `git worktree add <path> <branch>`, and needs `node_modules`
junctioned from the primary tree (it is gitignored, and the Playwright gates need it) plus an
`inbox/` directory. `CLAUDE.md` arrives with the checkout. A SCRATCH tree gets no junction — §9.
A standing lane carries the repo's `.claude/settings.json` hooks only as of the `develop` it last merged: the push/merge guard (`tools/hook_guard_push_merge.js`, 2026-10-18) is not in force on `workbench` or `backshop` until their next `git merge develop`.

## 2. The occupancy check, and the two things it cannot see

```
git worktree list
git -C ~/dev/Reactor_Dynamics status --short && git log develop   -1 --format='%h %cr'
git -C ~/dev/RD_workbench   status --short && git log workbench -1 --format='%h %cr'
git -C ~/dev/RD_backshop    status --short && git log backshop  -1 --format='%h %cr'
gh issue list --repo TH462/Reactor-Dynamics --search 'label:status-wip-develop,status-wip-workbench,status-wip-backshop'
```

A `SessionStart` hook runs all of this for you *(OWNER, 2026-08-04: "I want tasks to get
labeled with an in work label that also tells which worktree it's being worked in.")*, #343 —
`tools/hook_lane_status.js`, wired in `.claude/settings.json`. It prints your lane, the sweep
and every lane-tagged issue into the opening context. **It reports; it never blocks and never
decides.** Run the lines by hand if it did not fire.

**"COULD NOT CHECK" is not "clear."** The hook prints them differently on purpose: a `gh`
failure and an empty result are otherwise the same output, and that ambiguity hid the broken
sweep below for days.

### Blind spot 1 — the file sweep cannot see an agent between commits

Measured 2026-08-04. At one session's t=0 all three trees were clean and all three branch tips
were the same commit, so the sweep read *three free lanes* — while agents were live in **both**
overflow trees; they committed within the hour (#337 on workbench, #334 on backshop). **#337
was correctly tagged `status-wip-workbench` the whole time, and I called that tag stale on the
sweep's evidence and got it cleared.** A clean tree with an un-advanced tip is exactly what an
active agent looks like between commits.

**When the tag and the sweep disagree, the TAG wins** — it is a statement, the sweep is an
inference.

Also: a commit inside the last hour or so means a live session, hours old means history.
**Unmerged commits on `workbench` / `backshop` are NOT occupancy** — carrying work that has not
reached `develop` is what those lanes are *for*; on 2026-07-29 workbench held five such commits
and was completely free. And **the check is not one-shot: re-check before your first commit.**
`develop` was quiet in one session's t=0 snapshot and picked up another session an hour in.

### Blind spot 2 — the query was wrong from the day it was written

**It must be `--search 'label:a,b,c'`, NOT three `--label` flags** (fixed 2026-08-04). `gh`
**ANDs** repeated `--label`, so the original form asked for issues carrying all three lane tags
at once — which the convention forbids ("one only; the lane is the tree"). **It returned 0 for
every issue, always.** Measured: the AND form returns `0` while #337 is sitting there tagged
`status-wip-workbench`. The comma form inside `--search` is the OR.

This is the failure mode the tag was introduced to fix, arriving in the tool meant to read it —
**a green-looking sweep that had never once been able to see anything.** Run it and expect
output; a blank result means the lanes are free, and that should be rare enough to notice.

## 3. On a positive: warn and ask

*(OWNER RULING, 2026-07-29: "Maybe it shouldn't be automatic. The agent should warn the user and
ask if they should use workbench." — and, refining it: "it should also check if there's an agent
working in the workbench before moving.")*

Say what you found in each lane (which files, which commit, how recent), recommend, ask; SOP §5
shape. **The detection misfires both ways** — another live session, the owner's own uncommitted
edits, and your own leftovers read identically, and only the owner can tell them apart cheaply.
**Investigating in place while you wait is fine; editing, writing probe files and committing are
not** — collisions come from writes.

Normally recommend *yes, switch* when `develop` is busy and an overflow lane is clear: the risk
is asymmetric, a needless move costs one merge. Prefer **workbench** first, then **backshop**.
**If ALL overflow lanes look occupied, do not pick one** — say so and offer a further tree; that
is the owner's call.

**Absent a reply: stay read-only and say what you are waiting on** *(OWNER RULING, 2026-07-29:
"lets go with your recommendation.", on the recommendation to cut the earlier draft's no-reply
default)* — **the heuristic never gets an action.** The first draft moved to the workbench on
its own whenever it looked clear; that was an agent proposal marked "for the owner to rule on"
and never ruled on. It also fires on the *common* false positive — your own leftovers in the
tree you just started in — while the case where guessing wrong is genuinely expensive is the
case where the owner is present to answer in seconds.

## 4. Merge into `develop` as needed

*(OWNER DIRECTIVE, 2026-12-11: "Let's change the rule you can merge things into develop as needed")*,
replacing 2026-07-31's "never merge unless I say so". Merge finished, gated lane work; re-run the
gates it touches on the merged tree. Check the other trees first: a clean `git status` elsewhere
does not mean nobody is mid-change on `develop`. A reset or rebase that rewrites `develop` still
asks (`tools/hook_guard_push_merge.js`). `develop` is pushed whenever it is ready (2026-12-12, CLAUDE.md).

## 5. The lanes are LOCAL — never push them

*(OWNER DIRECTIVE, 2026-07-31: "I don't want the workbench or backshop trees pushed to gh. Gh
should only have main and develop.")*

Commit on the lane, merge to `develop`, push `develop`. The repo is PUBLIC, so a pushed lane puts
work-in-progress on display, and the machine is backed up off-site so the remote buys no safety.
Written down because an agent pushed both lanes on 2026-07-31 to get CI on them — which also
created a **Vercel preview site per push**, which is how the owner found out. `vercel.json` now
refuses to build those branch names, and `gates.yml` no longer lists them.

## 6. Starting on a lane, and the merge conflicts you will get

**`git merge --ff-only develop` — and when it refuses, do a real `git merge develop`.** Neither
overflow lane is a feature branch; each exists only so another agent has somewhere to work, and
`--ff-only` fails whenever the lane still carries unmerged work, which is the normal case
(`fatal: Not possible to fast-forward, aborting.`).

**Guaranteed conflicts, all newest-at-top:** `CHANGELOG.md`, `Diagnostic/TUNING_LOG.md`,
`Blueprint/BUILD_DECISIONS.md`, and the `BASELINES` map in `test/run_all.js`. Keep both sides,
then **re-run `run_all`** — a mechanical BASELINES resolution can silently take the wrong number,
and that one will not announce itself.

### `Manuals/` is on that list too, and it is the DANGEROUS one

*(added 2026-08-03, after it happened.)* The four files above conflict LOUDLY — they are
append-at-top logs, so git stops and makes you choose. **A manual chapter is edited in the MIDDLE
by both lanes, so a merge can resolve it in one lane's favour and say nothing.**

Measured: the 2026-08-03 backshop merge silently dropped an entire `Manuals/12` §5.5 section —
the documentation of a physics change whose ENGINE half merged fine. The manual then said the
clad node "heats at the local decay-heat rate" and "No hydrogen generation" while the engine did
neither. Nothing caught it: `run_manual_rev` checked the revision TABLE, the set-wide stamp and
the content digests — and **the digests were re-sealed by the merge**, so they agreed with the
surviving text. The revision-history row still claimed the change, which is worse than silence:
**the record said it was documented and it was not.**

**`run_manual_rev` now carries a CONTENT CANARY for exactly this** (2026-08-04, #345): every
chapter-qualified section a revision row names — `**12 §5.5**`, `**09 §2.0**` — must still
resolve to a heading or a register row in that chapter. The 2026-08-03 signature is reproduced
and caught: digests **green** (re-sealed), canary **red** naming the row.

**It only sees what a row NAMES.** Bare `§5.5` with no chapter number is not resolved (44 in the
pre-zeroing table, pointing variously at Blueprint docs), and prose accuracy is out of scope by
design. So **after any merge that touches `Manuals/`, still grep the chapter for the thing you
wrote** — one `grep -c` per claim — and **write revision rows chapter-qualified with a `§`
section**, because a row without one cannot be guarded.

**That obligation is not theoretical — the first real three-lane merge broke it the same day**
(2026-08-04, the Rev 1/2/3 merge). Of its three content rows the gate could guard **one**:
backshop's `**12 §12.4b**` parsed; workbench's `**12** §7.1` was missed by a parser that only
tolerated emphasis around the *whole* ref (fixed — emphasis between the chapter and the `§` is
now allowed); and develop's row named `` `03` ``, `` `05` `` and `06 step 4` with **no `§` anchor
at all**, which no parser can resolve. That merge hand-verified all four claims and called it
*"the check no gate performs"* — half right: the gate performs it, for rows written so it can.

## 7. Session-log headings name the lane

**`YYYY-MM-DD-<lane>-<letter>`** *(OWNER RULING, 2026-08-04: "Work issue 339 in develop. Go with
option 2.")* — `2026-08-05-develop-a` in `Diagnostic/TUNING_LOG.md` and
`Blueprint/BUILD_DECISIONS.md`. Letter = the next one unused for that date **in your own lane**,
`-a` first, never bare.

A per-day letter needed three trees to agree on who got `b`, and they cannot see each other:
**17 labels named two or three entries each** by the 2026-08-04 merge. Old labels are NOT
renamed, so a bare `2026-08-04b` citation is ambiguous — #339 says why.
`test/run_session_labels.js` gates it from 2026-08-05.

## 8. The audit lane

`C:\grok_build\RD_Audit` *(OWNER RULING, 2026-08-08: "It will audit things 'blind' without
preconceived notions or the logic behind the choices", and "Ts wont be a new branch.")*. It holds
the auditor's own `CLAUDE.md` — generated from `Blueprint/AUDITOR_ORIENTATION.md` by
`node tools/audit_deploy.js` — a `findings/` scratch directory, and a **detached-HEAD worktree at
`tree/`** carrying the source under audit. No branch, so nothing done there can reach one, and
`.claude/settings.json` there additionally *denies* writes into `tree/**` and into all three work
lanes. **Do not work in it and do not commit from it.**

**This supersedes the backshop arrangement** *(OWNER RULING, 2026-08-06: "Workbench will not be an
audit lane.")*, which armed backshop by default and cost it `CLAUDE.md` for ordinary work. That
cost is retired: backshop's `.claude/settings.local.json` is gone and it is an ordinary lane
again. The flag route survives as a fallback — `claude --settings .claude/settings.audit.json`
from any work lane — but it excludes `CLAUDE.md` **without putting anything in its place**, so a
session launched that way must open `Blueprint/AUDITOR_ORIENTATION.md` by hand.

**If you are preparing or closing a slice, `Blueprint/AUDIT_CHARTER.md` is your document.** Do not
restate the auditor's rules anywhere but `Blueprint/AUDITOR_ORIENTATION.md`, and never hand-arm an
exclusion — run `node tools/audit_preflight.js`, because a silently-unmatched exclude pattern
looks exactly like a clean audit.

**The `SessionStart` hook withholds WIP issue *titles* in an audit lane** — measured 2026-08-05,
it had been printing a plant defect by name into contexts the exclusion had just cleaned (#383).
Hooks fire regardless of `claudeMdExcludes`, so that was the one priming channel no settings file
could close.

---

## 9. Scratch worktrees — one per agent, for parallel work

*(OWNER DIRECTIVE, 2026-09-12: "Do the worktree experiment", after "Can we find a faster way to
get work done? It can take forever to complete some simple changes.")*

The three named lanes are for **sessions**. This section is about something different and much
cheaper: giving each **subagent** its own throwaway worktree so two agents can work the same file
at the same time. It is not a new lane and it never gets a lane tag.

**Why.** Two agents in one tree serialize on every browser gate and clobber each other's
uncommitted work. Both happened on 2026-09-12: `#688`/`#689` waited ~40 min behind `#687` purely
for file contention, and an agent ran `git checkout -- ui/app.js` over another's finished,
measured `#720` fix — which survived only because that agent still held a copy in its scratchpad.
`git status` read clean the whole time.

**Measured that day, so it is not a guess:**

| | |
|---|---|
| `git worktree add` | **1 s** |
| `node_modules` junction | **0 s** |
| disk per worktree | **24 MB** (`.git` is shared, and it is 229 MB) |
| two `verify_e2e_ui` runs, one per tree, **concurrent** | both **PASS**, 4 m 27.5 s and 4 m 28.0 s — a 0.5 s spread, no port or profile collision |
| two agents editing **different regions** of `ui/app.js`, then merging | clean auto-merge, both edits present |
| two agents editing the **same line** | **CONFLICT, loudly** — the correct outcome, and the opposite of the silent clobber above |

**Setup** (from the primary tree; the branch name is throwaway):

```
git worktree add -b exp/<task> ~/dev/RD_<task> develop
mkdir ~/dev/RD_<task>/inbox
```

**NO `node_modules` JUNCTION IN A SCRATCH TREE — point Node at the primary's copy instead**
*(2026-09-21, the third emptying; owner chose this fix)*. Every gate in the scratch tree runs
with the environment variable set, and `run_all` hands its environment to every child:

```
NODE_PATH=~/dev/Reactor_Dynamics/node_modules node test/run_all.js --only verify_board_check
```

A subagent's brief carries that prefix on every gate command. **Measured 2026-09-21:** a detached
scratch tree with no `node_modules` at all ran `verify_board_check` through `run_all` at baseline
(282) under `NODE_PATH`, and without it `require.resolve('playwright')` threw — so the variable is
load-bearing, not decorative. The **standing lanes** (`RD_workbench`, `RD_backshop`) keep their
junctions: they are never force-removed.

**Teardown**, once the work is merged — nothing to sequence, because there is nothing to follow:

```
git worktree remove --force ~/dev/RD_<task>
git branch -D exp/<task>
```

Verified the same day: that force-remove over the `NODE_PATH` tree left the primary's
`node_modules/playwright` at 1.61.1, intact. **If you junctioned anyway**, `cmd /c rmdir` the
junction (no `/S`) BEFORE the remove — and read the record below for why that is not enough.

> **`git worktree remove --force` DELETES THROUGH A JUNCTION AND EMPTIES ITS TARGET.** This is not
> a theory: it happened on 2026-09-12, minutes after the section above was written, and it emptied
> `C:\grok_build\Reactor_Dynamics\node_modules` — the shared playwright install every lane's
> browser gates resolve through. Reproduced twice with a decoy target, and both halves measured:
> `git worktree remove --force` over a junction leaves the target **empty**; `rmdir` on the
> junction first, then the same command, leaves it **intact**. `rm -rf` on the same tree does NOT
> follow the junction — so the hazard is git's own removal code, not the shell, and it will not
> show up if you test the teardown with `rm`.
>
> **IT HAPPENED A THIRD TIME ON 2026-09-21 WITH THE `rmdir`-FIRST ORDER ABOVE IN FORCE**, and the
> agent reported following it. Whether the order was skipped or defeated is unresolved: the
> primary's `node_modules` is itself a reparse point (tag `0x9000601a`, a Synology Drive cloud
> placeholder — `fsutil reparsepoint query` shows it), which the 2026-09-12 decoy reproduction did
> not model. That is why the junction is gone from the setup rather than the order re-emphasised:
> **a rule that has failed three times with the order written down is the wrong control**, and
> `NODE_PATH` leaves nothing on disk for git to follow. Recovery, pinned to `gates.yml`'s
> `PW_VERSION`, in a scratch prefix (the repo root stays manifest-free):
> `npm init -y && npm install --no-audit --no-fund playwright@1.61.1`, then copy that
> `node_modules/.` into the primary's; the browser binaries in `~/AppData/Local/ms-playwright`
> survive the deletion and need no re-download.
>
> **The damage is silent and it does not look like itself.** Nothing in `git status` changes;
> the next browser gate throws at `require('playwright')` (`verify_e2e_ui.js` requires it bare,
> with no skip path) and reports as a runner off baseline — which reads exactly like a code
> regression in the diff you happen to be holding. **A browser gate that fails in a way that makes
> no sense against the diff: check `node -e "require.resolve('playwright')"` BEFORE adjudicating
> the code.**

### If the run is in a CONTAINER, do not junction at all

**A containerised run needs no junction, and that is strictly better than sequencing the teardown
safely.** Mount the primary tree's `node_modules` read-only as a second volume and point Node at
it:

```
docker run --rm -v C:\grok_build\RD_<task>:/w -v C:\grok_build\Reactor_Dynamics\node_modules:/nm:ro \
  -e NODE_PATH=/nm -w /w <image> node test/<runner>.js
```

**`:ro` is what makes this structurally safe rather than merely conventional** — a writable mount
would put the primary copy back inside the blast radius of anything the container does, which is
the situation the junction created. With no junction in the worktree there is nothing for
`git worktree remove --force` to follow, so **the teardown order above stops being something
anyone has to remember** — and a rule that depends on remembering an order fails exactly when
someone is tired or in a hurry, which is when that command gets typed.

> **OMITTING `:ro` REPRODUCES THE HAZARD, and this is a worked failure, not a caution.** Hours
> after the read-only argument was made in the abstract on 2026-09-12, another lane's container run
> mounted `node_modules` **writable** and **wrote through the bind mount, breaking that tree's
> install** — the same damage the junction did, by a different route, on the same day, to a session
> that had already agreed with the reasoning. Caught immediately and restored, gates re-verified.
> **The mount being read-only is not a tidiness preference; it is the whole of what makes the
> technique safe.**

**Measured, not merely plausible** (2026-09-12, the #713 CI investigation): a detached worktree at
another lane's commit, this mount instead of a junction, `git worktree remove --force` afterwards
— and the primary tree's `node_modules/playwright` **verified intact** after that deliberate force
removal. That verification is the whole reason this is in the record rather than a suggestion.

**The native run uses the same idea without the container** — `NODE_PATH` pointed at the primary's
`node_modules`, as the setup above now says. This paragraph used to claim a native run "still needs
real module resolution in its own tree" and so kept the junction; that was never measured, and on
2026-09-21 it was measured false (a browser gate at baseline from a tree with no `node_modules`).
The junction outlived its container replacement by nine days on the strength of that sentence.

### `taskkill /F /IM node.exe` REACHES ALL THREE TREES

Same shape as `worktree remove --force` following a junction: **a command that looks local and is
not.** Killing by image name has no way to express "mine" — it takes every `node` on the machine,
so a lane mid-aggregate dies silently and reports as a crashed runner in a diff that did not cause
it. It happened on 2026-09-12 clearing a stray; no lane was running and nothing was lost, which is
luck rather than design.

**Match on the TREE PATH in the command line and kill by PID:**

```
powershell -c "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*RD_<task>*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
```

The same `Where-Object` form is how you *wait* for your own gate without polling a file — count the
matches until they reach zero.

**Four rules.**

1. **A scratch worktree is NOT a lane.** No lane tag, no `status-wip-*`, and it is invisible to
   `tools/hook_lane_status.js` — so it must never outlive the task. A stale one is a tree nobody
   is watching.
2. **Never push it**, same as the named lanes (§5), and the coordinator merges it
   into the lane the work belongs to.
3. **Sources stay in the primary tree.** A temp tree has no `inbox/sources`, and anything written
   there dies at teardown. `tools/find_source.js` searches the three named lanes only.
4. **Merge conflicts are the POINT.** A conflict means two agents genuinely touched one line and a
   human has to choose. In a shared tree that same collision is silent and one side simply loses.

**When it is worth it:** two or more agents whose work touches the same file, or any agent whose
task will run a browser gate while another is working. **When it is not:** a single agent, or
tasks in genuinely separate files — the primary tree is simpler and the merge step is real work.

---

## 10. Cloud sessions: working without permission prompts

*(OWNER, 2026-12-30: "they stop your work and I can't always give permission right away when I'm
away from the phone.")* A prompt in a cloud session waits until he answers it on the phone.

**What he can do, once per session:** pick **Auto** in the mode dropdown beside the prompt box, if it
is offered. It runs most commands without asking. An agent cannot turn it on. Cloud sessions have no
"bypass permissions" mode and ignore it in a settings file.

**What the agent does, in every cloud session**

| Do | Instead of |
|---|---|
| change files with the Edit and Write tools; they never ask | Python, `sed -i` or a heredoc |
| read with Read, Grep, Glob, or plain `ls`, `cat`, `grep`, `git log`, `git diff`; they never ask | a script that reads files |
| **one command per call,** spelled as in `permissions.allow` | chains with `cd`, `for`, `$(...)`, variables: one part that is not allowed makes the whole line ask |
| write the commit message to a file, then `git commit -aq -F <file>` | a heredoc in the commit command |
| tell every subagent: Read, Grep and Glob only; the coordinator runs the commands | a reviewer that writes its own test scripts. Two such prompts stopped the 2026-12-30 review |
| do everything else first when a prompt cannot be avoided, then group what needs it | a prompt in the middle of the work |

**The two places that decide**
1. `permissions.allow` in `.claude/settings.json`: exact commands, or a fixed start with ` *`. Never
   `node *`, `python3 *`, `bash *` or `curl *`: each one allows anything at all.
2. `tools/hook_guard_push_merge.js`. **It overrides the list.** On 2026-12-30 the push was on the list
   and still asked, because the guard asked for every branch but `develop`. A guard question is asked in
   Auto mode too.

**Pushes to any `claude/` branch pass both** (owner, 2026-12-30: "Pushes to any Claude branch should go
through without asking"), spelled `git push origin claude/<name>` or `git push -u origin claude/<name>`.
The guard matches the **whole** command: its first version compared only the words after `push`, and a
`-c` setting could have sent the branch to `main`. Force, delete, tags, `:main` and `-c` still ask, and
so does a push to `main` later in the same line. The guard stops accidents. It is not proof against a
command built to get round it. After changing it, run `node test/run_push_guard.js`.
The settings start it by its full path (`${CLAUDE_PROJECT_DIR}`): with a relative path it did not run at
all from a subfolder, and the push went through unchecked.

**A cloud session reads these files from the branch it starts on,** normally `main`. A change here
reaches new sessions only after it is merged and released.
