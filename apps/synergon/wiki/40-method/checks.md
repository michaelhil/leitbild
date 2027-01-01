---
title: Checks
tldr: Every automatic check of an asset and of the platform, C-01 to C-141, with what each verifies, the real failure it exists to catch and its result. 
status: living
updated: 2026-12-27
tags: [checks, quality, method, viewer]
---

# Checks

## TL;DR

- `bun run check` runs every check and exits non-zero if one fails: the checks of the reference rig and of every further asset, the unit and server tests, the wiki lint, the distribution, the deploy tests and the browser checks of the scene page. What a run takes: [the gate](#the-gate-around-the-checks-2026-12-02).
- The checks read the built GLB through an **independent reader** written in Python that shares no code with the generator. A writer checked only by its own reader hides its own mistakes.
- Each check exists because of a real failure or a named risk. The coverage check exists because an early trial silently lacked the whole left armrest pod and joystick.
- The host's load test `tools/deploy-tests/stream-load.ts` is run by hand on the production host (host check H14).
- The ids between 21 and 75, and 82, 84 and 86, checked the single-station viewer; they were deleted with it on 2026-12-02 and are not given again.
- **2026-12-02: the gate.** One check at a time on a Mac, limits that are safety nets, a receipt that a release asks for ([the gate](#the-gate-around-the-checks-2026-12-02)).
- **2026-12-20: side by side, stop at the first failure, check once.** The rows of a run go side by side in lanes; a run stops at its first failure (`--run-on` runs every row: a release train's check), and a release ships against its receipt without checking again ([the lanes and the stop](#side-by-side-and-the-stop-at-the-first-failure-2026-12-20)).
- **2026-12-19: the short check of a commit on a branch.** `bun run check --short` runs one fixed list of 24 rows (397 s, 6½ minutes, as measured on 20 December 2026 beside other work; 708 to 805 s while the rows ran one after another; [the short check](#the-short-check-of-a-commit-on-a-branch-2026-12-19)); the whole check runs at most once per release (since 22 December 2026). A whole run also makes the generated files again in its first minute (C-135).
- **Not checked by any script:** agreement with the photos, and whether sizes are true. An independent reviewer and a tape cover those. Parts cutting into each other are checked for some assets only: a product that comes apart (a spec with `[ways]`) by C-128, a spec with `[clearance]` (three desks, the task chair and, since 2026-12-24, the inspection quadcopter and the heavy-lift multirotor) by the sweep of its joints (C-138). The reference rig has neither, so there only the reviewer looks ([what is not checked](#not-checked-by-any-script)).

Ids `C-01 …` are stable; refer to them from other pages. Commands and options are in the
[tool reference](../80-reference/tools.md). Terms are in the [glossary](../00-overview/glossary.md).

Results of C-01 to C-20 below are **as of round 2** (build `c32727406a5c…`, run on 2026-11-23 on the project's laptop); the
platform's checks (C-75 to C-83) are as of 2026-11-24. The counts in those results (records, names, nodes, triangles) are
that day's; today's are on [Rig B's model card](../70-results/rig-b-model-card.md).

## How a check run behaves

- It builds every edition of the room library once, before the first row that reads them, and its tests and browser checks copy that (C-129). With `--asset <id>` the library
  is that asset alone, there and in the kit tests (`SYNERGON_ASSET`, since 2026-12-15); what the kit tests count over the whole library, and
  the other assets' jobs and runs, are then left to the whole run, which always builds and tests all of them.
- It always does a **full** build first (never `--only`), into the default build folder or, with
  `--build <name>`, into that build folder, and the asset's own model checks on it (about 2 s).
- **It stops at the first failed row** (since 2026-12-19): the rows after it do not run, and the receipt names them. With
  `--run-on` every row runs and every failure is reported in one run. A failure while loading parameters or building
  always stops the run, because nothing after it would mean anything.
- `ok`, `warn` and `FAIL` lines; only `FAIL` changes the exit code. When everything passes, 18
  lines are printed: C-19 and C-20 print only when they fail.
- `--fast` skips the checks that need the headless browser or `dist/`: C-17 to C-20, C-80, C-81, C-115 and the room's
  browser checks. The fast set still runs the setup script's harness (C-79, about 9 s).
- `--part <k>/<n>`, only with `--fast`, runs one part of those rows: every row is in exactly one part, except what others need (the
  editions), which each part builds for itself. GitHub runs four parts at once
  ([GitHub: quick checks only](../50-implementation/deployment.md#github-quick-checks-only)).
- `--worlds` is the short check of a commit on a branch that touches only `worlds/norway`, `packages/ground`, the street engine
  (`packages/street` of the house) or `shared/pose.ts` (owner, 19 December 2026): the type check, the shared, ground and Norway tests,
  every asset's component.toml against the component package, the banned-names scan and the Norway page built afresh (the row "norway page (built alone)"), seven rows in about a minute. It is a fixed
  list, not chosen from the changed files, and a partial run: its receipt never counts for a push to main or a whole release, only for
  [the Norway page by itself](../50-implementation/deployment.md#the-norway-page-by-itself). It runs
  beside any other check (since 2026-12-20): it writes nothing that another one reads.
- `--short` is the check of every other commit on a branch (owner, 19 December 2026): a fixed list of 24 rows, about 6½ minutes (20 December 2026)
  ([below](#the-short-check-of-a-commit-on-a-branch-2026-12-19)); `--short --asset <id>` adds the row of that asset (given more than once, one row each). A
  partial run, like `--worlds`.
- **The three walks take less before a release** (24 December 2026). `component links`, `component move` and `component drive` walked every component,
  758 s of 2,650 s. In a whole run they take now every component that is new or whose own files (`assets/<id>`, `jobs/<id>`, its simulation, its
  description in `packages/components`) differ from the live release, and three unlike ones (`tools/walked.ts`). They take every component when what all their
  pages share has changed (the page's own files, `shared/`, the cards' generator, the library's reader, one of the three checks), and without a copy of the live
  release. The run says which. Measured on 25 December 2026 on the PC, with the three alone: 182 s in place of 754 s.
  The row's name ends in "(changed and three unlike)".
- `--walks` is those three rows on every component (and, since 27 December 2026, every asset's model checks, below). It is run once after each release, with `--run-on`, by whoever released, when nothing else needs the computer;
  the deploy prints the command, and GitHub does not run it. What fails goes on the list with the component's name, and stands in the main checkout's
  `work/walks.json`, from which every release says it again, or that the walks were not run. Until then a fault in a component this release did not touch can be live. A partial run, like `--worlds`.
- **The further assets' model checks take less before a release, by the same rule** (27 December 2026, the owner's yes). The rows `asset <id>`, 131 of them, were
  1,554 s of a whole run's 5,220 s of work, though a release changes few components. A whole run now takes those of every component with a changed file of its
  own (as above) and of the three unlike ones (`tools/walked.ts`, `modelChecked`). It takes all of them when anything else has changed that a model check may
  read: whatever is neither one component's own nor the worlds, the wiki, `deploy/`, a text for readers, a test file, or a file of `server/` or `tools/` that no
  model check can load (found from the imports of `tools/check.ts`, `tools/edition.ts` and `generator/build.ts`). A folder nobody has named yet counts as read by all.
  The run says which it left out and why, its receipt names them (`leftOut`), and the release says it again. `--walks` now holds every asset's model checks as
  well, so all of them run after the release; `work/walks.json` says how many it held. `bun tools/walked.ts` tells what a whole run of the folder would take and
  leave out, and runs nothing. On the last three releases checked on the PC: all 131 once (the check's own tools had changed), 3 of 131 twice
  (92 and 101 s of work in place of 2,105 and 1,846 s). GitHub's run after a push takes every asset as before.
- **The Norway page's row** (`worlds/norway/check-page.ts`, 19 December 2026) opens the page as a release holds it, without the internet; from `dist/` with that release's own server and files round it (20 December 2026), built alone with this worktree's vehicle. Without a
  map it must say so. With a small map kept in the repository (nine squares and their heights, 0.5 MB, `worlds/norway/fixtures`) it must build
  the place, drive the van when W is held, and give the same picture after a lost graphics context, pixel for pixel.
- **A whole run builds `dist/` itself** (C-115) before the name scan of `dist/` and the deploy tests (C-80, C-81), which until
  2026-12-02 ran on whatever `dist/` the last release had left, or not at all in a clean worktree. A run with `--build` or
  `--asset` builds none.
- The last line is appended to the timeline file with the duration.

### The gate around the checks (2026-12-02)

`tools/gate.ts`, tested by `tools/gate.test.ts`. No check is skipped because its inputs look unchanged: a prototype that did so
let a broken file pass in seven different ways (release review of the campaign).

| What | How it behaves | Why |
|---|---|---|
| One check at a time on this Mac | The second one waits and says who runs (process, folder, how long, the last finished check), every minute, for up to 2 h; with `--no-wait` it says so and ends with code 75. The lock (`/tmp/synergon-check.lock`, held as an exclusive SQLite transaction) goes with the process, also when that is killed, and the tool it was running goes too | Checks that overlapped another session's failed in 6 of 9 runs, alone in 7 of 18 (1 and 2 December) |
| Awake, and honest about sleep | `caffeinate -i` while it runs. When the Mac slept all the same (a closed lid), the run warns with each sleep from `pmset -g log` and says that its times are void | A time limit that runs out over a sleep says nothing |
| Time limits | 60 s for a test without its own limit (Bun's default is 5 s), 10 min for each tool and browser check (18 min for a browser check on a CI runner). At the limit: SIGTERM to the tool and all it started, SIGKILL after 5 s, and a line with the last thing it said | They are safety nets for a hang, not speed limits on a busy Mac. `spawnSync`'s own timeout sent one SIGTERM and then waited without end |
| A page that hangs | Every command to a page fails after 180 s with the expression it was asked (`Page.call`, `tools/render.ts`); a page that is gone fails at once | `waitFor` awaited an evaluation before it looked at the clock |
| No browser left | Every tool starts Chrome through `tools/chrome.ts`: a debugging pipe that the system closes with the tool, exit and signal handlers, and a note in the profile folder by which the next launch removes what a killed tool left | Five Chromes of 25 November were still running a week later |
| A receipt | `work/check-receipts/<start>-<full or part>-<result>.json` (never committed; the last 40): commit, git tree of the files at the start and at the end, versions of Bun, Chrome and the system, power at both ends, sleeps, every check with its result and time, the rows that did not run (`notRun`, after a stop at the first failure) and whether it ran with `--run-on`, and the hash of the `dist/` it built | `bun run deploy` runs no check of its own (since 2026-12-19): it releases only with the receipt of a whole run on exactly the clean commit's tree, every row run and passed, this very `dist/` built from that commit, and the same Bun and Chrome ([deployment](../50-implementation/deployment.md#check-once-then-ship-2026-12-19)) |

### Side by side, and the stop at the first failure (2026-12-20)

Of 59 whole runs from 10 to 19 December, 14 failed and 8 were stopped: a third of all the minutes of whole checks gave nothing. Since
19 December a run stops at its first failure. Until 20 December its rows still ran one after another, 36 to 41 minutes on a Mac with eight
cores. Now they run side by side (`tools/gate.ts` `runRows`), each as soon as what it needs has run:

| Lane | At a time | What runs there |
|---|---|---|
| first | 1, nothing beside it | the two rows that write in the working folder or read all of it: the generated files (C-135), the name scan (C-15) |
| browser | 1 | every row that opens a page drawing in 3-D, the further assets among them |
| tests | 1 | the rest. In a whole run each unit suite is one process; in `--short` and `--worlds` it is spread over three (`bun test --parallel=3 --no-isolate`: each keeps what it has loaded from file to file, as the one process of a suite did before; the server suite took 243 s with a fresh global object for every file and 150 s without. Each of the three loads the whole library: the server suite holds 5.6 GB then and the kit tests 6.7 GB), and the editions are built four at a time (`tools/edition.ts`) |
| alone | 1, nothing beside it, after all others | the rows that judge by the clock: the live screen content (a second viewer follows within 2 s), the shader programs (a returning visitor never sees the first look), the drive check (a machine has moved so far half a second after a key), the first asset's frame rate, and the frame rates again |

- **Why one and one:** four whole runs on 20 December with two browser lanes, two of them with more test processes as well, failed. Most rows
  took two to four times as long, some ran into their limits, and checks that judge by the clock failed. The cause was not measured. The likeliest
  is memory: the Mac has 16 GB and had put 2 to 3 GB on its disk. It had recorded no heat warning, and its cores were not slow right after a run.
- **How long:** a whole run takes 32 minutes (1,929 s on 20 December, 104 rows, nothing else running) instead of 36 to 41. The rows that need a
  browser decide that. `--short` takes 6.6 minutes instead of 12 to 13.
- **Before the lanes** the asset's own model checks run (about 2 s; the suites and the browser checks read their build).
- **Needs.** What a row needs is written beside it in `tools/check.ts`: the run's editions (C-129: the kit tests, the suites that reach the
  room library, the browser checks, every further asset, `dist/`) and `dist/` (its name scan, the deploy tests, the Norway page). A row
  that needs one of a later lane could never run: the run ends with an error instead of leaving it out.
- **Order within a lane** (`inOrder`): what other rows need, then the rows under 15 s, so that a cheap fault is known early, then the
  longest first, so that no long row is left to run by itself at the end. A row's time is the one in the newest receipt of a whole run
  that has it (`lastSeconds`; runs with a sleep and partial runs left out), else its estimate in `tools/check.ts`.
- **Frame rates again.** An asset whose frame rate met its limit beside other work meets it alone as well. One that did not is measured
  again at the end with nothing beside it, and only that result counts.
- A machine with fewer than eight cores
  (GitHub's runner) runs one row at a time, as before.
- **A new row** belongs in "browser" if it draws, in "alone" if it expects something within a time a busy Mac could miss, in "first" if it
  writes in the working folder; no row may use a fixed port or a fixed file outside its own temporary folder.
- **Stop.** After a row that failed no other starts, and those under way are ended and count as not run; the receipt names every row that did not run to its end, and a release
  refuses such a receipt, also with `--force-check`. A row is a unit: the results inside one row (the asset's model checks,
  the three library copies) all run.
- **`--run-on`** runs every row and reports every failure in one run: the check of a release train, where two changes may
  each have broken something, and the run to read before `--force-check`. Nested asset rows get it too.
- **No second try.** No row is run again by itself; `--force-check` with its written reason stays the only way past a failure.
- **The name scan** (C-15) is two rows since 2026-12-19, the same scan file for file: the repository without `dist/` early, and
  `dist/` once the run has built it.

| Id | Name as printed | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-112 | cabling | `bun test shared/room-cabling.test.ts` | 13 tests that nothing ran | ok |
| C-113 | tools | `tools/gate.test.ts` (the table above), `tools/serve-port.test.ts` (a second server on a port fails, a restart with clients works), `tools/live-apps.test.ts` (the [contract probe](../50-implementation/screen-protocol.md#the-contract-probe) against stand-in answers: a changed list, a framing header that does not name the site, a site that is down) and, not with `--fast`, `tools/browser-lifeline.test.ts` (a stand-in tool ended by SIGTERM, SIGINT, SIGKILL, with another child alive, by `process.exit`, by an error and by `close()`: no Chrome process is left within 5 s; a hanging page and a dying browser end the wait) | leaked browsers; two servers sharing a port, answering in turn; a gate that does not hold | ok; every Chrome gone 13 to 54 ms after the signal |
| C-136 | drive sound | `tools/drive-sound.test.ts`, run with nothing beside it (the alone lane; also in `--short`): the machines' voices rendered offline and measured: as loud as a blow is hard, no click where a voice begins or ends | a sound that clicks or is as loud for a tap as for a crash; beside other browser work it once heard a click that is not there (21 December 2026) |
| C-137 | public server | `server/room-public.test.ts`, run with nothing beside it (the alone lane; also in `--short`), and left out of C-76: the public server as it is released, as a process on a real library: creation through every door, reads charged as reads, the stream budget, the library's files, damaged files, one server per data folder | a limit of the public site that nothing tests; beside the other rows (a load of 12 to 15) a different test timed out in each of three whole runs on 22 December 2026, and alone it passed | ok |
| C-114 | wiki lint | `bun run wiki lint` in the run: an error fails it | `check.yml` said that the check runs it; it did not | ok |
| C-115 | dist | `bun run dist` (its own checks C-21 and C-83 and what came since), before C-15, C-80 and C-81 | deploy tests on an old `dist/`; a release built after its checks | ok, about 16 s |
| C-135 | generated files | In a whole run (also with `--run-on`) and in `--short` only; never with `--fast` (GitHub's runner, which has no graphics card for the pictures), `--worlds`, `--asset` or `--build`: `bun run build`, `bun run render --set wiki` and `bun run wiki index`, the three commands the deploy runs after the check (`tools/deploy.ts` step (b), which keeps its own comparison); fails when the files of the working tree are not the same afterwards (a hash of every file, as the receipt takes it) and names the files that changed. What it changed stays changed, for the person to commit: the run fails, and its receipt says so twice, by the failed row and by a tree at the end that is not the tree at the start, so no release can use it either way | a documentation picture or the wiki index left stale was found by the deploy only after the whole check, and the coordinating session made the three by hand before every check | ok, 7 s (19 December 2026) |

### The short check of a commit on a branch (2026-12-19)

Since 22 December 2026 a commit goes to main on its short check, and the whole check runs at most once per release; the owner's
rules are in the repository's root `AGENTS.md`, "Checking and releasing". They replace the decision of 19 December, by which the
whole check had to pass before every push to main. `bun run check --short` is the short check, in `tools/check.ts` (`SHORT`), an
ordinary job beside other work. It is a fixed list of rows that exist anyway: nothing in it is chosen from the files that
changed, so the rule above, that no check is skipped because its inputs look unchanged, holds; its rows run side by side
and it stops at the first failure like any run (`--run-on` runs every row). It is a partial run: its receipt has
`complete: false` (`partialRun` in `tools/gate.ts`, tested in `tools/gate.test.ts`) and never counts for a
release. Measured on 19 December 2026, beside other work on the Mac: 708 s for all 24 rows (a run with `--run-on` and three
planted faults, each found: a broken wiki link 2 s from the start, a failing unit test of `shared` at 10 s, a type error at
39 s). The server suite (217 s), the kit tests (94 s), the editions (89 s), the simulations (73 s) and the drive check on
its one machine (71 s) are most of it. The first run in which all 24 passed (20 December 2026, commit d9f4211f, beside
another session's job): 805 s, the server suite 217 s, the kit tests 119 s, the editions 114 s, the simulations 99 s. Side by side
(20 December 2026, commit e3e07834, beside another session's job): **397 s**, the server suite 150 s, the kit tests 89 s, the drive check
75 s, the editions 67 s.

- **What it runs (24 rows):** the first asset's own model checks and its browser check (C-03 to C-20); the editions (C-129);
  the type check; every unit suite (kit tests, shared, tools, jobs, simulations, server, ground, Norway, viewer); the cheap
  rows (server options, the library copies and components, `releases`, wiki lint, run-time parameters, the manikin packages,
  the name scan of the repository); the generated files (C-135); the Norway page built alone, as `--worlds` builds it, so
  that `--short` holds every row of `--worlds`; and **one component in each of the three browser checks that walk every
  component** (C-127, C-131, C-132).
- **Which component** is decided by a rule, never by name: each script, given `--first`, takes only the first component it
  would check in its own order. The links take the first component with a model in the library's list (`index.json`, by
  name); the move check the first in that list that moves; the drive check the first steered machine in the table of
  simulations (`simulations/index.ts`). On 19 December 2026 the move check took the caged inspection drone and the drive
  check the wheel loader. Such a row has a name of its own, the whole row's name with "(first component)" after it, and the
  Norway page built alone in `--short` and `--worlds` is "norway page (built alone)": the receipt says what ran, and the time
  of a sample is never taken for the whole row's. Each sample has its own estimate in `tools/check.ts` (links 28 s, move 10 s,
  drive 71 s, from the passing run of 20 December 2026), since a partial run's receipt is never read for times.
- **`--short --asset <id>`** adds the row `asset <id>`: that asset's whole part of the gate, exactly as in a whole run. `--asset` may
  be given once for each further asset a commit changes; a missing value, the first asset or an id without
  `assets/<id>/spec/rig.toml` is refused (exit code 2).
  Without it no further asset runs: the first asset is checked in every run, and the cheapest of the others would be an
  arbitrary one. An asset's parameters and spec are still built and read by the editions, the kit tests (every edition's
  lifted view against its build), the components and `releases` rows.
- **Left out, and what guards the files a branch commit touches most often:**

| Left out | Seconds in the whole run of 19 December (receipt) | What still guards those files in `--short` |
|---|---|---|
| The 32 further assets (C-03 to C-20, C-122 to C-128 of each) | 524 | their editions are built (C-129), their lifted views are held against their builds (kit tests), their component files and releases are read; `--asset <id>` adds the asset that changed |
| The scene page's 16 browser checks and the headset | 524 | the server suite over real HTTP (C-76), the viewer's unit tests (C-77), the type check, the first asset's own browser check, and the component page in the three checks on one component |
| The other components of C-127, C-131 and C-132 | 421 for the three whole checks | the same checks on their first component; the component cards' addresses (kit tests) |
| `dist/` (C-115), its name scan, the deploy checks and the switch back (C-80, C-81) | about 75 | nothing: they test the release, and only a release needs them |
| The setup script's harness (C-79) | 24 | nothing: only a change of `deploy/setup-server.sh` reaches it |

## Checks of the asset (`bun run check`)

These rows run for every asset. "The asset" in this table's last two columns is the reference rig, whose failures and
results they tell.

| Id | Name as printed | Verifies, and how | The failure it exists to catch | Result on 2026-11-23 (round 2) |
|---|---|---|---|---|
| C-01 | types | `tsc --noEmit` over generator, shared code, viewer, tools and asset sources | Generator and viewer must agree on the manifest's shape and the pose code. Added when the viewer became TypeScript so both import the same types. No recorded incident | ok |
| C-02 | kit tests | `bun test generator`: known-answer tests of the geometry kit, and since the library grew every edition's lifted view against its build. Closed primitives face outward and have their analytic volume; the cage accepts a mirrored, bevelled, concave case and rejects inconsistent winding; guards refuse NaN and degenerate input; screen sheets have u = 0 at the operator's left and v = 0 at the top; expressions and the pose function give known results | The kit is hand-written (no solid-modelling kernel). A primitive that is inside-out or the wrong size would spoil every component built from it | ok, 5 pass |
| C-03 | parameters | Every record has value, unit, class, tier, evidence; valid unit, class, tier, range. Reports counts per class. Warns about records read by nothing and about loader warnings | Values that look measured but carry no source. In the first trial six dimensions were typed into code with no record at all | ok, 303 complete records; warn: 11 read by nothing |
| C-04 | build | The spec loads (one root, names, parents before children, joints defined and used once, every joint in the motion table); every expression resolves; every component function returns valid meshes (finite, non-empty, unit normals, no zero-area triangles, none wound against its normals, not collapsed); only palette materials; surfaces have texture coordinates | Recorded in the timeline: 21 failed builds, two of them deliberate tests. Five were triangles wound against their normals (invisible from outside), ten unknown or renamed parameter keys, three TOML syntax errors, two spec ordering errors, one zero-height cylinder. Each stopped in about 0.2 s or less with the component id and the reason | ok, 0.18 s |
| C-05 | determinism | A second build in a separate process gives the same GLB SHA-256 and a byte-identical manifest | The SHA is how a render, a review and a deployed copy are tied to one build (the reviewer quotes it; the viewer uses it to notice a rebuild). The library exporter of the trial did not give stable bytes | ok |
| C-06 | independent reader | `tools/glb_inspect.py` (Python standard library only) parses the GLB and reports nodes, meshes and triangles | A file that only its own writer can read. The trial's exporter wrote invalid geometry without an error | ok: 89 nodes, 48 meshes, 28,042 triangles |
| C-07 | names | Every node name matches the pattern, is unique, and equals `extras.id` | Names are the identifiers everything else binds to. The first pattern in the brief rejected the brief's own names (`C_pod_button_L_1`); it was relaxed and is now tested | ok, 89 names |
| C-08 | coverage | Every node of the spec is in the GLB under the right parent; every non-assembly component has a mesh **or** is in `omitted` with a non-empty reason, never both; every joint of the spec is a joint node; nothing is in the GLB that the spec does not list | **An early trial lacked the whole left armrest pod and joystick.** Cause: its brief named only the right pod, no figure listed omissions, nothing compared the model with the tree. The owner noticed, not the agents | ok: 69 tree nodes, 20 joints, 48 with geometry, 0 omitted |
| C-09 | left/right | Every id with `_L` or `_R` has its counterpart unless listed as `single`; both of a pair have geometry; origins are mirror images about Y = 0 and mesh bounds mirror within 2 mm unless listed as `free` | The same incident, and its cousin: a "mirrored" part whose frame was mirrored but whose mesh was not | ok: 15 pairs, 3 single-sided |
| C-10 | geometry | From the independent reader: no non-finite values, no zero-area triangles, unit normals, indices in range, no empty mesh, surfaces have texture coordinates; manifest and GLB agree on triangles, bytes and primitives; the root rotation is exactly the Z-up to Y-up conversion | A second opinion on C-04 from different code. In round 1 it reported zero-area triangles in two groups while the third group's modeller was finishing | ok, 48 meshes |
| C-11 | glTF validator | The Khronos validator on the GLB bytes: 0 errors and 0 warnings required | It caught an invalid file in the trial that every viewer had displayed without complaint | ok: 0 errors, 0 warnings, 0 infos, 0 hints |
| C-12 | expected motion | The independent reader poses every joint to a limit and lists the nodes whose world transform changed; the set must equal the spec's `[motion]` entry exactly; every entry must match at least one node | A node hung on the wrong frame moves with the wrong joint (the eye points must follow the seat's slide but not its recline). It checks *which* nodes move, **not** that meshes stay joined: see "Not checked" | ok, 20 joints |
| C-13 | pose conformance | 96 test poses (each joint at lower, upper, neutral, 37 % and 81 %; ball joints at three values): the 3 × 4 matrices from `shared/pose.ts` and from the Python reader agree within 2e-6 | The trials had three slightly different joint conventions in three codebases | ok, largest difference 2.4e-8 |
| C-14 | budget | Triangles ≤ 150,000; GLB ≤ 4 MB; draw primitives ≤ 80, unless the asset's spec has a `[budget]` of its own, which replaces them for that asset. Names the three heaviest components | The owner asked for good viewing and modelling performance. Without a cap, detail creeps in where it buys nothing (the reviewer found 880-triangle hub covers hidden behind another part) | ok: 28,042 triangles, 67 primitives, 0.72 MB; heaviest `C_seat_pan` 2,606 |
| C-15 | banned words | Scans every file name and every file under 30 MB (text and binary) outside `private/`, `work/`, `node_modules/`, `.git`, `.venv` (and of `.claude/` what git would commit, since 2026-12-02; in the house, since 2026-12-21, also every other file of the repository as git lists it, and it fails when any file under a folder called `private/` is tracked) for the words of a private list, in any capitalisation. The list says how each is looked for: nowhere at all; as a whole word, allowed only in parameter files and the manifest; or only inside an https link in a text file (`tools/banned.ts`, `tools/banned.test.ts`). The words stand in `private/banned-words.txt` of the main checkout, which every worktree reads, and nowhere in the repository; a hit is told by its line in the list. A machine without the list fails the row; GitHub, which cannot have it, says that this part was not checked (since 2026-12-31). In a repository shared with other programs it scans this program's folder, the packages it uses and the files that decide the install (`tools/source.ts`) | The owner's instruction that these words never appear in the repository, including image pixels and file names | ok, 72 files scanned at the time; the wiki adds to that number |
| C-16 | numbers in source | Lists decimal literals and integers of three or more digits in `assets/*/src/*.ts` (comments and strings ignored; 0.5 allowed). Advisory: a warning | The six literals of the first trial. A dimension in code has no class, no range and cannot be overridden by a measurement | ok, none found |
| C-17 | projection self-test | Marker spheres at eight known model points are rendered through two synthetic cameras and every solved photo camera; their pixel centroids must match plain pinhole arithmetic within 1 px | Photo-matched views are how likeness is judged. A sign or axis slip in the camera path would shift every overlay plausibly. In the investigation an overlay "to 1.8 px" had been solved on the wrong features and hid a 7 cm error | ok: 45 points over 7 cameras, worst 0.216 px |
| C-18 | frame rate | Frames per second over 90 forced frames of the default view at 1600 × 1000 in headless Chromium; warns below 55 | The owner's performance requirement | ok, 60 fps (capped by the display rate) |
| C-19 | draw calls | Fails if a still default view needs more than 82 draw calls. Printed only on failure | A viewer that redraws shadows every frame doubles its draw calls; the shadow map is now redrawn only when something moves | passes silently: 68 calls for 67 primitives plus the ground |
| C-20 | viewer console | Any error or warning in the page console during C-17 to C-19 fails the run. Printed only on failure | A page that renders but logs errors | passes silently |

### Checks added by platform step 1

Step 1 (platform plan) added the server, the live client and the deployed service; since
2026-12-02 these lines test the scene server and the code it shares.

| Id | Name as printed | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-75 | shared | `bun test shared`: a person's look, body, presets and postures with their refusals; the argument schemas; posed frames of every node against an independent computation; the cabling layer (C-112) | a command that takes what it should refuse; a distance measured from a wrong frame | ok |
| C-76 | server | `bun test server`: scenes and projects over HTTP and MCP, undo, packages, housekeeping, live content, cabling, the viewing check; `person-report.test.ts` (what people reach, with the figures of the old command); the public server's guards: `public-guards.test.ts` (host, origin, header, content type, batches, prototype names, ids that reach the disk, body size and time, streams and edits per visitor, block and in all, heartbeat, disk, the release switch) | a guard of the public site that nothing tests: until 2026-12-02 most of these were tested only on the retired server | ok |
| C-77 | viewer | `bun test viewer/src`: the page's reconnect rules with a stand-in EventSource and clock, after Leitbild's reconnect cases: backoff 1, 2, 4 … 30 s; one resync after a reconnect; a visible page or the network coming back tries at once; nothing reconnects after `disconnect()`; and one case of our own: the server's `end` event (a stream's byte budget) reconnects at once | The part of a live system that takes longest to get right (Leitbild's reconnect took eight months) | ok, 6 pass |
| C-78 | server options | `server/room-public.ts` passes `development: false` to `Bun.serve` | Error pages that show the server's code to visitors | ok |
| C-79 | setup script | `bash tools/deploy-tests/setup-server.test.sh`: the real `deploy/setup-server.sh` against a stand-in host folder (check, apply, a second apply that changes nothing, undo, probe; failed validation, failed reload, another site answering differently, a checksum mismatch, three machine types; a hang-up, a closed output and a broken pipe right after the Caddy reload each put the old site file back) | A setup that breaks the host's other sites or leaves Caddy half-changed. The harness itself had a bug found on 2026-11-24: it took the site file "live before the setup" from the last commit (`git show HEAD:…`), so after any commit containing the new Caddy file 22 of its cases failed, which would have stopped the first automatic deploy. It now reads the fixture `tools/deploy-tests/fixtures/mightwork-apex.before-setup.caddy` (the file live today, SHA-256 `60efbcdb…`). A second harness bug stopped the first automatic deploy of step 1: it used `stat -f` and `sed -i ''`, which exist only on macOS, so 11 cases failed on the Ubuntu runner; it now uses forms that work with both, and prints the end of a failed run's output below the failure | ok, 74 passed, 0 failed |
| C-80 | deploy checks | `bun tools/deploy-tests/deploy-checks.ts`: the live-site checks of `tools/deploy.ts` against local stand-ins of the site built from `dist/`: a release without a server; the route probe before the switch; an old revision, then the new one; a 502 for the whole wait (20 s on the live site, 5 s here since 2026-12-02); a wrong revision; `server/server.js` served; the same revision before and after the switch, the old server answering first, and one that never goes (2026-12-20) | A deploy that switches to a release whose server never comes up, or that publishes the server's code | ok, 40 passed, 0 failed (2026-12-20) |
| C-81 | deploy switch back | `bash tools/deploy-tests/switch-back.test.sh`: whole publishes with a stand-in `ssh` on a local folder: a good release (every other release folder deleted, its receipt not uploaded), one that fails its checks (switched back, nothing deleted; or not switched back when it may have written data the previous release cannot read), and a first release with a server switched back all the same. | A failed deploy that stays live, or goes back onto data the old release cannot read; release folders piling up | ok, 12 passed, 0 failed |

### Checks added for the person (manikin v1, 2026-11-25)

| Id | Name as printed | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-85 | run-time parameters | Every record of `assets/manikin/params/runtime*.toml` has value, unit, range, class, tier and evidence (and a basis for "assumed"); `shared/runtime-params.ts`. The viewer's bundle refuses an incomplete record too | a number in the person code without a source, or a typo that reads nothing | ok, 445 + 10 records (2026-11-25; more since) |

The manikin packages (committed binaries built on a Mac, [asset contract](asset-contract.md#14-character-assets-the-manikin) section 14)
add seven checks, all in `tools/manikin-check.ts`, called by the same run. They are exempt from C-05 (determinism): instead of a second
build, every file is compared with the SHA-256 its package's `PROVENANCE.json` records.

| Id | Name as printed | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-87 | manikin packaging | `assets/manikin/params/packaging.toml`: complete records (the rig's loader, section 4 of the contract) | a compression setting or budget without a source | ok, 27 records (2026-11-25; more since) |
| C-88 | manikin symlinks | No symbolic link under `assets/manikin/` or `tools/manikin-build/` | the lab's `body-clay/body-clay` link loop coming along | ok |
| C-89 | manikin names | The listed words that are never allowed, in every byte of every file and file name there, binaries included; the whole words in text files. Without the list as C-15 | a banned name inside a texture, a GLB or the copied lab code | ok, 160 files, 39.7 MB |
| C-90 | manikin files | Every file listed in `PROVENANCE.json` exists with its bytes and SHA-256; nothing unlisted; every file a manifest names exists; `shared/` used by a package | a hand-edited or half-copied package | ok, 2 packages and the clips |
| C-91 | manikin budgets | Download as sent, tone, clips, triangles, draw calls, GPU texture memory against `packaging.toml` | a package that outgrows the owner's 10 MB or the designer's 120,000 triangles, 12 draw calls, 128 MB | ok: 9.33, 9.66, 5.19, 5.20 MB |
| C-92 | manikin glTF | Khronos validator on each GLB: nothing beyond the issues `PROVENANCE.json` accepts as inherited from the lab; only meshopt and KTX2 required | a broken GLB, or an extension the viewer cannot load | ok |
| C-93 | manikin licences | A licence on every package and source; every CC-BY author and title in `assets/manikin/CREDITS.md`; the CMU terms there | a garment shown without its required credit | ok |

### The viewing check (2026-12-01)

The [viewing check](../50-implementation/assessment.md) added tests to two lines of the same run: `server` (C-76, `bun test server`)
and, in the full run only, `several people` (`tools/room-people-check.ts`, the demo scene in headless Chromium).
"The demo" in this table is the small room (8 × 6 m, template `small`), the demo when these checks were written; since
2026-12-01 they name it explicitly (`newRoom(…, "small")`, a server started with `example: "small"`), so their numbers
are unchanged.

| Id | Where | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-94 | `server`: `assessment-golden.test.ts` | A run of the older screening on the demo scene, saved as bytes before anything else changed, is replayed to an equal report | the new code changing what the older screening answers, or what a transferred project replays | ok |
| C-95 | `server`: `assess-measures.test.ts`, `assess-checks.test.ts`, `assess-people.test.ts` | Known answers for the five measures; a mirrored and a moved room; a value exactly on a limit; the drawn zone against the word at 2,000 positions; the flip distance against an eye actually moved; every check page's own examples; more than 20 kinds of wrong block refused; the percentile eyes and the share by formula | a wrong sign or reference direction; a picture that disagrees with its word; a check page whose numbers its own examples do not meet | ok |
| C-96 | `server`: `assess-check.test.ts`, `assess-say.test.ts` | The demo's numbers against the worked example and its text against a golden file; arguments and refusals; public caps counted before the first solve; 31 calls with other checks on one scene answered from two seats' solves, and a visitor's own allowance; the memo; the check pages read once; a sentinel planted in every label and name never appears in `text` or in a refusal; a station, a display, a desk and a person added through the commands with ids like "compliant-passes-…" appear in no sentence, only in the data and in `handles`; a value just past a limit is printed with the decimals that say so, the same in the sentence, the figure and the room; limiting eye heights for a vertical angle only; no reply holds a word of judgement ("pass", "compliant", "meets" and ten more); nothing is written | a stranger's label or id reaching an agent as an instruction, or making a result say "compliant"; a draft check reported as a rule; a public call that costs more than its cap; one visitor making the check busy for all; "outside" printed beside a number that reads as the limit | ok, 20 tests |
| C-97 | `server`: `assess-figure.test.ts` | For every finding of the demo, in both views of its figure, every eye mark stands where the reply places the eye and on the side of the drawn limit that its word says (`inZone` on the drawn position); the drawn limit and preferred lines are the zone's; the geometry module (`viewer/src/assess-geometry.ts`) gives each eye, sight line, dimension and distance to the limit the same in the plane and in the room; a planted name is in no attribute and reaches the drawing only through `textContent` | a figure that shows an eye inside while the text says outside; a drawing in the room that disagrees with the sheet; markup made from a label | ok, 5 tests |
| C-98 | `several people`: the viewing check in the page | Assessment tab (hidden since 2026-12-07; the check presses it by script), *Run viewing check*, 14 findings in two seats, the first finding's card with five eye marks in each view, its sight line as the room's measurement, another eye picked, Escape, a changed scene (the result marked, nothing opens, *Check again*), and a page whose command list lacks `assessment.check` (no section, no error) | the section breaking the tab on an older server after a rollback; a stale figure shown as current | ok |
| C-99 | `server`: `assess-room.test.ts` | For every finding of the demo, the zone built for the room (`viewer/src/assess-room.ts`: between two cones, a vertical-sided wedge, or a shell) places every checked eye, at its room position, inside or outside the limit and the preferred band as its word says, by arithmetic of its own; every limit and preferred line and every surface that is drawn lies on that shape's boundary; the arc's angle, computed from the two witness points, equals the value; the labels are the reply's; the summary carries each eye's worst word of three; a ratio with two ends and a distance with an upper end alone are labelled rightly; an outside eye with no distance is the eye a finding opens on; a placed person is named by handle, looked up by id, also when an instance carries the same id; three's fat-line shader has each replaced piece exactly once; a planted name is in no label | a cone, wedge or arc in the 3D view that disagrees with the number beside it; an eye too close to call shown as calm; a reference axis that silently becomes an even dash after an upgrade of three.js | ok, 8 tests |
| C-100 | `several people`: the viewing check in the room | With a result and no finding selected: ten eye marks over the 3D picture by their worst word (two outside, three too close to call), nothing in the scene. With a finding selected: the assessment group in the scene with its surfaces and lines, five eye marks, the labels with value and limit; a mark chosen in the 3D view picks that eye and keeps the focus; a repaint of the panel rebuilds nothing; Escape from a mark and from a row; the card under the notices and above the view tools, its rows 24 px; the wedge, its eyes and labels in the plan. The camera stands where it stood before the first finding after: a finding opened during the glide back, quick cycles, the check run again with a card open, one asset shown alone, an operator's eye; a camera the person moved (or *Fit*) is left alone. Deselecting removes the finding's geometry; a changed scene clears every mark; with nothing shown no style token is read. A reply of another schema, and a finding without its figure, give one sentence and no card. In a narrow panel the figure is 560 px wide. The stamp keeps clear of a card on the left and of the view tools. The 3D layer's script, blocked once, is loaded at the next request. No console error | marks of an old result shown as current; a click on a mark selecting the desk behind it; the room camera left on a finding or thrown off an asset; the view tools or a notice under the card; a newer server's reply breaking the page | ok |

**The rule for this release: it adds and never changes.** No scene field, no stored format, no asset build, and none of
the four `assessment.*` screening commands, their arguments or their replies differ; `wiki/85-standards/workstation-screening.md`
and `version.json` `reads` are as they were. C-94 holds the screening's answers; the agent-docs drift test holds the guide
and both Skills to the commands; the release self-test (`bun run dist`) makes one viewing-check call and one refusal on
the built server. A release that keeps this rule can be rolled back without touching data.

### The control-room demo and rooms of any outline (2026-12-01)

The [control-room demo](../50-implementation/control-room-demo.md) and
[rooms of any outline](../50-implementation/room-layout.md#rooms-of-any-outline) added two test files, one generator
test and one browser check (released 2026-12-01). C-102 runs in `server` (C-76, `bun test server`), C-103 in
`kit tests` (C-02, `bun test generator`), C-104 in the full run only. C-101 runs in `server` too: the
test file lies in `server/` (`server/room-shape.test.ts`) although it tests `shared/room-shape.ts`, because
it was written when the run left out the tests directly under `shared/`. The three new assets
(`video-wall`, `supervisor-desk`, `task-chair`) are checked like every asset (`bun run check --asset <id>`). Results are
as the coordinator's final check of the branch reports them; this page does not restate them.

| Id | Where | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-101 | `server/room-shape.test.ts` | A rectangle is stored and read as before; an outline's walls, their numbers and names, and openings on a named wall; the test whether a point is inside the room; the floor grid's lines cut to the outline; mitred outer corners; what makes an outline invalid; scaling an outline with its box; door clearance on any wall | a room of another shape changing how a rectangular room is stored; a door measured on the wrong wall; a grid or a wall drawn outside the room |
| C-102 | `server`: `control-room.test.ts` | The demo's room (eight walls, the double door in the middle of the rear wall, no window; it stores, parses and transfers); every object at its hour of the supervisor's clock; everything inside the walls and no two pieces of furniture sharing floor; the people, who sits and who stands (seven, three of them in task chairs: [below](#a-person-seated-in-a-task-chair-2026-12-01)); the cabling (a spine and two branches, every device fed, every installed cable told its trays); the viewing check answering for both seats; the small room still made by the template `small`; `room.set` with outlines and its refusals | a demo that no longer matches the owner's approved layout; furniture through a wall or through each other; a person standing outside the room; the small room lost; an invalid outline accepted |
| C-103 | `kit tests`: `generator/ports.test.ts`, one new test | A spec's own material that names a built-in picture with `screen` becomes a lit screen; an unknown name stops the build | an asset silently built with a blank or a wrong screen picture |
| C-104 | `control-room demo` (`tools/room-control-room-check.ts`, headless Chromium) | The demo opened in the page: every person drawn (seven), the standing ones with their soles on the floor and no skin inside an asset's part; eight walls in the 3D view, those toward the camera cut away; 2 of 4 lamps with a shadow of their own; in the plan nine wall parts, the double door and no window; in the room panel the doorway on its wall and no Window section; a wider room scales the outline; no error or warning on the page | the texture-unit warning of [F-35](../60-lessons/failures-and-fixes.md#f-35) coming back; a wall drawn in front of the camera; a person sunk into the floor or standing in a desk; a panel that offers a window the room does not have |

### A person seated in a task chair (2026-12-01)

Added with [a person seated in a task chair](../50-implementation/seated-in-a-chair.md).

| Id | Where | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-105 | `viewer tests`: `viewer/src/person/chair-binding.test.ts`, 10 tests | The chair built from its sources: what makes a description file a chair a person can be seated in; the cushion line (flat under the sitter, raised rear, falling front, a seam lifted); for three bodies the eye at the survey sitting eye height less the cushion's compression; feet flat on the floor, hands on the armrest pads; the person following seat height, swivel and recline; hands at a desk's keyboard with the forearms clear of the worktop; a keyboard out of reach, a lap hand, a pointing hand, a target behind the person or gone from the scene, each with what the binding says | a seated person floating above or sunk into a chair; feet off the floor; a hand left on a grip a chair does not have; a silent fallback; since 2026-12-03 fingers that open further with every pose, and palms pushed aside by a joystick a chair does not have |
| C-106 | `server`: `control-room.test.ts`, 3 new tests and 4 changed | The demo's seven people and their chairs' settings; the three chair reports (hands, forearms, feet, eye, knee crease, gaze, no notes); the viewing check at five seats with the desks' screens as the chairs' own displays and the supervisor a viewer of the wall display; a person seated in a chair by command, aimed, measured, stood up, seated in another chair and in a rig, undone; refusals (foot aims, a wrong posture, an unqualified target, itself as target, an occupied chair's removal); a chair moved from its desk; storing, parsing and transferring `sit` | a person in a chair that cannot be stored or transferred; aims at another asset lost or accepted without their instance; a chair treated as a station |
| C-107 | `control-room demo` (`tools/room-control-room-check.ts`, headless Chromium), extended | For each person in a task chair: no skin point deeper than 4 mm inside the closed mesh of any part of a desk or chair, except the chair's cushion and backrest (at most 45 and 35 mm: the designed sink, before the drawn flattening); soles on the floor; no note from the chair binding; the right hand at the desk's keyboard and a forearm over the desk at least 8 mm above the worktop; the seated person's panel (gaze, hands, stand up; no joystick or pedal); since 2026-12-03 every joint of everybody as it was after the task chairs were turned and turned back four times | fingers that drift with every edit (the supervisor's, until 2026-12-03); a hand or forearm through a worktop or keyboard, a thigh in a desk's frame, a person seated beside its chair |

Also changed: `server/assess-check.test.ts` (the public cap of six seats; the golden text's sentence about desks),
`server/room-library.test.ts` (a station carries the person packages, a chair none), `server/room-api.test.ts` and
`server/room-reader.test.ts` (their hand-made station releases say `people`).

### The game controller (2026-12-02)

The [game controller](../50-implementation/room-layout.md#game-controller) added one line to the full run, `game controller`
(`tools/room-gamepad-check.ts`, the demo scene in headless Chromium, about 18 s), and tests to the `viewer` line
(`bun test viewer/src`).

| Id | Where | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-108 | `game controller` | A simulated game controller in the standard layout (the page's `navigator.getGamepads` replaced): the connect note, and that the press that wakes it does nothing else; at rest it is read every frame and the 3D view draws nothing; the right stick turns about the view centre at the same distance and, down, looks from higher up; the left stick moves the centre forward over the floor at its height with the camera; the triggers zoom in and out; D-pad up raises the centre; Y fits the room (zoom 1); RB shows *Front · south*, LB *Overview*; X opens the operator's eye, where the stick looks right and up and the trigger narrows the view, Y looks ahead (yaw 0, pitch 0, 62°) and B leaves it; the View button opens the plan (the 2D/3D toggle follows), where the stick moves east and north and the trigger zooms about the middle, and returns to 3D; Menu opens **Set up controls** and closes it; the key W moves the view, and after *Move ahead* was given to T in the panel T does and W does not; behind the reset dialog, and while another window is in front, nothing moves, and a button held when the window comes back does nothing; the disconnect note; a pad outside the standard layout named in a notice and not read; with no pad the page asks for no frames | a stick or button that does nothing or the wrong thing; a reversed direction; a controller moving the view behind a dialog; a page that keeps reading or drawing with nothing to do. Broken on purpose once (no move over the floor): red with "the left stick did not move the view" | ok |
| C-109 | `viewer`: `gamepad.test.ts` | The rest zones (drift inside them asks for nothing), the squared stick with a push within 15 degrees of straight made straight, the straight trigger; the sign a person finds on the controller for each name of a table; a table's other names (keys, a station's levers) read as nothing; what is down at the first reading, or when the window comes back, is no press; of two controllers the one pressed last, never their sum; one outside the standard layout named, not read; a page that may not ask for controllers | a worn stick drifting the view; two listings adding up; a lever's name taken for an axis (it was, on 2026-12-15); a non-standard pad's buttons misread | ok, 6 tests |

### Moving people (2026-12-02)

In the full run only ([the people move](../50-implementation/several-people.md#the-people-move)). Two older browser checks open their pages with `?person_idle=0`,
because they compare an operator's pixels exactly (`room component controls`) or count the redraws of live content alone (`live screen content`).

| Id | Where | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|---|
| C-111 | `people move` (`tools/room-people-motion-check.ts`, headless Chromium) | The control-room demo: the whole-room view draws nothing at rest; near a rig operator, the supervisor and a standing person the chest, head and eyes move within a person's range, the feet stay, a blink comes; the parts redrawn make the picture of a whole render; less motion and `?person_idle=0` hold people still; back in the whole-room view every pose is the still one to a micrometre, and everybody's skin at every point | People drawn still for ever (the scene editor until 2026-12-02); a head swinging 18 cm at long steps; eyes going the long way round (68°); seams and stale shadows | passed 2026-12-02 |
| – | `people's packages` (`tools/room-people-families-check.ts`, headless Chromium, about 70 s) | The small room with all three skin tones, both sexes and a heavy body: each person package is asked for and held once; after others changed tone, sex and body, Operator A's skin points and a close picture of him are the same; a fresh page of the same scene draws the same points and pixels as the page in which all that happened; no top part before everybody's first parts are in, none made whole in the whole-room view; half-size and whole textures just under 500 px/m differ in under 0.01 % of the values by more than 8 levels; textures and geometries leave the graphics chip with a package's last person ([what the people share](../50-implementation/several-people.md#what-the-people-share)) | one person's shape in another's bind matrices (operator B sat too low in the first prototype); a tone lost or passed on; a visible exchange of textures; memory that only grows | passed |

### Live screens that overlap (2026-12-03)

In the full run only, about 17 s alone ([screens in front of each other](../50-implementation/live-screen-content.md#what-you-see-and-do)).

| Id | Where | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-116 | `live screens that overlap` (`tools/room-screen-order-check.ts`, headless Chromium) | The control-room demo without people, a red page on the wall display, green ones on both operator desks and one that paints nothing. Desk A comes before the wall display in the scene's list and desk B after it. From four parallel and six perspective views with a desk in front of the wall display: wherever the 3D view's own pick says a screen is the nearest thing, the browser's picture shows that screen's page | [F-36](../60-lessons/failures-and-fixes.md#f-36): the wall display's page over a desk's screens. Fails with the ordering or the page background taken out |
| C-117 | `viewer tests`: `viewer/src/person/grip.test.ts`, 3 tests | The rig's operators on the joysticks, from the server's and the page's solve and the lever's mesh: the description file's cross-section within 1 mm of the mesh in every direction; index, middle and ring on the handle (4.5 mm in to 2.5 mm off) for a median and a tall man, a median and a small woman, stick let go and at its four limits, the little finger with the ring finger; the hand's place on the handle the same at every lean; an arm that is too short still reported | Fingers cupping the air beside the joystick (until 2026-12-03); fingers through the handle; a shortfall hidden by the drawing |
| – | `viewer/src/room-frames.test.ts`, 5 tests | The order itself: whatever order the screens come in, read where they overlap and not at their centres, unchanged where they do not overlap, a chain, a ring | the same |

### The shader programs and the first visit (2026-12-03)

In the full run only, about 40 s ([a first visit](../50-implementation/timeline-and-performance.md#a-first-visit-2026-12-03)). The browser checks that judge the 3D view's picture or its
people, the distribution's check, the measuring tools and **Save picture** wait for `data-look="full"` on the stage: everything the
view should show is drawn with its own look and nothing fades.

| Where | Verifies, and how | The failure it exists to catch |
|---|---|---|
| `shader programs` (`tools/room-programs-check.ts`, headless Chromium) | The control-room demo: at most 39 programs linked and 38 drawn before all seven people are there (38 and 37 on 2026-12-03); nothing drawn with a program that is not finished, but the three that light the studio environment; no program for the light's switch, three ceiling settings, a third and a fourth desk; with a driver made slow (a program counts as built 120 ms after it was asked for) the whole room stands in the first look before the first person, the fade comes after people, a camera move ends it within 0.4 s; the grid is in the first look; nothing is drawn at rest; a scene opened again never shows the first look (three tries, not on a CI runner); no joint of any person moves after the drawing they first appear in: on a first visit, with two who look at each other, and with the wall display's model held back 3 s under the man who points at it; a graphics context lost in the full look gives the same picture again, lost while people are being built it ends in the full look, and so does a program that cannot be built | a few more programs a release are seconds more for every first visit, and nobody's own machine shows it; a stall per desk or switch of the light; a person who jumps into their pose; a view that waits for ever |
| `viewer/src/light-table.test.ts` | A light's numbers in the table are three's own; only what is lit is in use; what does not fit is left out; the loops' constant bounds | lights drawn elsewhere or twice |
| `viewer/src/shader-queue.test.ts` | What the queue takes for one program, each feature that makes another; the first look's text | an object shown before its program is there |

### What the room holds only while it needs it (2026-12-03)

In the full run only, about 70 s ([the room's memory](../50-implementation/room-memory.md)).

| ID | Where | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-118 | `room memory` (`tools/room-memory-check.ts`, headless Chromium) | The control-room demo with `decoders_keep=2`: every decoder worker made for the seven people has ended 2 s after the last file, started once for all of them; all 56 pictures behind the textures drawn are let go of after their upload and none was ever uploaded empty; both 2,048² shadow maps have a one-byte colour picture and none has a four-byte one; a click selects the standing person and the wall display; a graphics context lost in the full look gives the same picture again, every picture let go of is back before the view is drawn, no model file is fetched again, and the decoders start and end again; lost twice in a row, the same picture; a person in a skin tone nobody had added afterwards starts the decoders once, is drawn and can be selected by a click; a close view makes a package whole and its new levels go too; a scene of one's own, which opens in daylight, is drawn (not the bare background), with the key's one-byte map and no ceiling map; no page error | decoder workers kept for the life of the page (55 MB on a phone); a picture kept beside its upload; a texture drawn empty, after a lost context or a later change of its settings; a shadow map's unread four-byte picture coming back with a three.js update; a shadow map made before three draws into it, which drew every scene opening in daylight empty ([F-38](../60-lessons/failures-and-fixes.md#f-38)); picking or adding people broken by what was let go of |
| C-119 | `viewer tests`: `lean-pictures.test.ts` (8), `person/on-need.test.ts` (4), `shadow-target.test.ts` (3) | What makes one texture on the chip is three's own list (`getTextureCacheKey`), three still calls `onUpdate` and still makes room without data; a picture goes only when every form its textures ask for is on the chip; a lost context brings everything back before it is drawn; an upload while a picture is gone is noticed, fetched and drawn again; a failed fetch is tried again; the decoders start with the first use and end only after the last and the time kept; the shadow map's depth map is three's own | the same, without a browser |

### The scene page's edit path, its reconnect and the homepage (2026-12-02)

Three browser checks for the full run and three unit tests in the `viewer` line ([what an edit and a drag
do](../50-implementation/room-layout.md#what-an-edit-and-a-drag-do), [when the connection drops](../50-implementation/room-layout.md#when-the-connection-drops),
[the homepage](../50-implementation/timeline-and-performance.md#the-homepage-fetches-the-demo-ahead-2026-12-02)).

| Where | Verifies, and how | The failure it exists to catch |
|---|---|---|
| `tools/room-edit-path-check.ts` | The control-room demo at pixel ratio 2. After fifteen kinds of edit by another client and with four selections the panel (its parts are kept until what they show changes) is the same as one built anew, control by control; an unrelated edit leaves its nodes. Dragging a joint of an occupied station: the steps do not wait for the graphics chip, no new shader program, pixel ratio 1 while it moves and 2 when it rests, the person follows; at rest and after the release the seat's sink map is drawn anew; Escape gives back the figure exactly; after the release the joints are where a new page has them. Selection, labels, grid and colours keep the shadow maps. No name tags while labels are hidden. The pixel ratio follows the screen | a drag at an occupied station took 78 to 114 ms a step (a blocking read-back) and every drawing with something selected built a shader; a kept part with a forgotten input |
| `tools/room-reconnect-check.ts` | Through a stand-in for the web server that answers 502 while the scene server restarts: the page says *Reconnecting*, comes back, shows the edit made meanwhile and the next one, draws an asset of a release it did not know; `undoable` in the events sets Undo without a request. Then the released page on the bundled public server: a stream ended at 512 KB comes back at once with its token while the visitor's other five places are taken, the token goes out once, and the page returns after a restart as another release, which it says with an offer to reload | open pages stayed on *Reconnecting* for good after a release |
| `tools/room-release-check.ts` | The released page against a stand-in for the web server that hands out a page of an older release: the homepage and a scene page load themselves again once before their app starts, not again while page and server differ, not at all when they agree; the app starts with the server down or silent; a page shown again from the browser's memory (a made-up `pageshow`) is compared too | a browser's kept copy of an older page ran unnoticed: its first connection took the server's release for its own |
| `tools/room-home-check.ts` | The homepage loads two of its seven pictures at first, as AVIF; credits the clothes; fetches exactly the files one load of the demo asks for (the top parts of the people's textures once the demo's page is idle, no package made whole by it), each once, and the demo then takes none of them from the network; nothing on a touch screen, with data saving on, or on the next visit. With the app's script held back, no component, scene or project page shows the homepage, only the word "Opening…" after 0.6 s | 970 KB of pictures at once; a list that grows beyond one load, or misses files; the homepage stood for up to 3 s before a component or a scene on a slow connection, until 2026-12-13 |
| `tools/room-workspace-tools-check.ts`, the messages at the lower edge | The progress card, the lasting error line and the notice, alone and together, at eleven widths of the window and the panel: none covers the view tools or another message | the card over the view tools wherever the window was wide and the drawing was not, until 2026-12-14 |
| `viewer/src/credits.test.ts` | Every source under an attribution licence in the dressed packages' `PROVENANCE.json` is in `CREDITS.md`, and its title, author and licence are in the scripts the homepage and the scene page run at once | the scene page and the homepage showed dressed people without their credit until 2026-12-02 |
| `viewer/src/home-prefetch.test.ts`, `viewer/src/live-connection.test.ts` | When the homepage fetches ahead and when it stops; the reconnect rules, also for a scene's stream | – |

### The component library (2026-12-09)

Added with step 1 of the component library programme;
both run in the default run, after the unit tests. C-122 came with step 2 and runs in every asset's part, after the build. The library's own corpus runs in `shared` (C-75).

| ID | Name as printed | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-120 | library copy (retired 21 December 2026) | Retired with the copies it guarded: in the house Synergon reads Leitbild's `packages/components`, `packages/street` and the plant simulation's library where they are, so there is no copy to drift | — |
| C-121 | components | Every `assets/<asset>/component.toml` and `assets/library.toml` checks without an error; every asset of the editions table has a `component.toml`; its first role is one of `KINDS` (`shared/room.ts`); at most one of `wall-mounted` and `freestanding`; never both `station` and `seat`; no `is` | an edition that would be refused when the server starts, or placed as the wrong kind; a base whose roles the package shows but Synergon does not read |
| C-133 | releases | The shipped library as the server reads it (`server/room-library.ts` loadRoomLibrary): every build's release and the common components read as one library with Synergon's plugin (`server/scene-answers.ts` answers), without an error from the package; the line names the first error | a release the package does not read, or a word two say: the server would refuse to read any scene with that library (2026-12-17, plan 2b) |
| C-122 | lifted view | The build's lifted view (`build/lifted/<asset>/`, [asset contract](asset-contract.md#1-files-of-an-asset)) read with the asset's `component.toml`: no error from the package; every node of the manifest is a frame; an edition in `server/room-library.ts` is built from the asset's own params and spec. Runs in every asset's part of the gate, after the build. The field-by-field comparison is a kit test, `generator/lift.test.ts`, over every edition: each statement of every parameter file (value, unit, range, class, evidence, `replaces`, carried tier and basis) and the statement in force; each joint (type, axis, use, locked, neutral, limits, class as the weakest of the records it reads); each port (kind, direction, count, frame, load and rating, carried wiring); the shape (the GLB's name and checksum); each frame (parent, label, position and turn against the GLB's node; placed from the root, within a micrometre of the manifest); every ball joint posed off neutral by the written convention and by `poseFromRest` | an adapter that drops, misplaces or misnames what the build made. The kit test fails under each of 14 alterations (2026-12-09): a reversed `replaces`, a wrong frame turn, a flipped axis, widened limits, a changed port kind, degrees written as radians, every joint's class set to measured, a zeroed checksum, a wrong GLB name, roll, pitch and yaw reordered, tier dropped, wiring dropped, evidence replaced, labels dropped; a parameter file the library cannot read; an asset nothing shows |
| C-123 | ways, jobs | Every part of a product with `[ways]` comes out in the stated order with nothing in its way (`tools/ways.ts`), and the parts of each of its jobs move in the job's own order, out and back (`tools/jobs.ts`); each job is allowed by the component's facts (`shared/job.ts`). Runs in the asset's part | a seal that hit the shaft and could not come out; a job that took the coupling off with the guard still on |
| C-138 | clearance | In an asset whose spec has a `[clearance]` table (three desks, the task chair and, since 2026-12-24, the inspection quadcopter and the heavy-lift multirotor): every unlocked joint at both limits, alone and in all corner poses, and on its way between them; no part may come nearer to another than the table's `min` unless it was so at rest (`tools/clearance.ts`, sampled; the row prints what it cannot see). Pairs that involve a locked joint are reported, not failed. Runs in the asset's part | a joint limit that drives one part into another, which no check of the model at rest sees |
| C-139 | light version | In an asset whose spec has a `[light]` table (the five road and rail vehicles and the lead pump): every part of the light model has the same place as in the full one and its size within 20 mm; a part left out is one `[light]` names; the triangles stay under the table's limit. Read by the independent reader. Runs in the asset's part | a light model that stands elsewhere or lacks a part, so that the picture changes when the light one takes over at a distance |
| C-140 | renderer takes followers along | In an asset with a joint that leads others: for whole poses of the leading joints, the asset renderer draws every following joint where `shared/pose.ts` has it. Runs with the projection self-test (C-17) | pictures that show a following joint elsewhere than the pose code has it |
| C-128 | solids | In a product with `[ways]`: every mesh of one material is closed, and no part reaches more than 0.5 mm into another, turned parts where they stand (`tools/solids.ts`: every edge of one part followed through the other). Runs in the asset's part; `bun tools/solids.ts --asset <id>` asks it of any asset. The kit test `generator/solids.test.ts` holds it to five small models | the cut fills what it opens only in closed solids; its first run found two overlaps of 1 mm that stood in the pump (2026-12-14) |
| C-129 | editions | Every edition of the room library (with `--asset <id>` that asset's only), built from source before anything else. The rest of the run copies from there instead of building all of them again (`SYNERGON_EDITIONS`, `buildEdition` in `server/room-library.ts`); the folder is the run's own and goes with it. The asset's own build, its second build and `generator/lift.test.ts` still build from source | an edition that does not build, named at once and not by the first server test that needs it |
| C-124 | jobs | `bun test ./jobs`: 23 mistakes planted by a maintenance planner are refused, each for the right reason; 6 that the check cannot see are listed and held to that. Since 2026-12-24 the wheel loader's seven driven lessons have such a test too (`jobs/wheel-loader/mistakes.test.ts`): a driven job has no hold, so it tries the sentence a step tells while a mistake is made, and what the fit against the run refuses | before the planner's review the check let 23 of 31 planted mistakes through |
| C-125 | simulations | `bun test ./simulations`: each simulation against what was measured, its own energy account, shorter steps, and values that cannot be | a clock that stood still on a fast screen, because steps shorter than 0.05 s were rounded away |
| C-130 | what a run moves | `generator/simulations.test.ts`: on a sluice made in the test, a joint stands where a reading says and a part turns about its joint's own axis or the upright one, worked out by hand; a joint or a unit that does not fit is refused. `tools/component-run.test.ts` (headless Chromium, full run): the run panel with a simulation made in the test moves its joint, while it runs, while it waits and at an earlier moment, and offers the speeds that the simulation names | a stem that stands elsewhere than its curve says |
| C-126 | see and reach | Every opening a spec names is a hole in the built model, with its edges within 15 mm of where the spec has them; every point of a `[work]` table lies on its part; in the open there is room to stand, and every point is behind or above the part that is reached over (`generator/sight.ts`, also tested on a cupboard and on two rows of jars made in the test) | the answer about sight and reach rests on the spec's numbers; a model changed without them would leave it wrong and unnoticed |

### The component page and its addresses (2026-12-13)

Until then no browser check opened [the component page](../50-implementation/component-page.md). C-127 runs in the full run only.

| ID | Where | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-141 | `kit tests`: the first test of the pictures in `generator/component-cards.test.ts`, and `generator/gallery-shape.test.ts`, 4 tests | Every component with a model has its gallery picture, of the model as it is built now. [How it tells](#whether-a-gallery-picture-is-of-this-model) | a picture of an earlier model; until 2026-12-25 also a red line for nothing, on whichever computer had not made the picture |
| C-127 | `component links` (`tools/component-links-check.ts`, headless Chromium) | Every component of the library is walked by pressing what its page offers; no component, part or job is named in the check. One address is one picture: the same state, links, camera and, for one of each sort, pixels after the press, after Back, opened cold, reached from another address, in a window of another size and asked for while the model loads. The tabs always keep what the address says now. What the page writes reads back to itself; a link makes a Back step, a tool none. Nothing moves once the page is ready. An address of something that is not there ends at the nearest thing that is, corrected, with a line that says what is gone; a number out of range is corrected without one. The copy icon hands over the address in every mode. The panel is resized, folded and opened again, also while the picture moves, and the picture is never empty. The gallery shows every component that has a model and no other, each with its picture, and Back ends where it stood | a link clicked while the model loaded left the page loading for ever; the camera moved by itself 6 to 10 s after the model was there; a cut, a tab or a person stayed on at an address that said nothing of them; a resized picture was empty at every step |
| C-131 | `component move` (`tools/component-move-check.ts`, headless Chromium) | Every component that moves, with the panel closed: by words, by values, and by drags on the part and beside it. Each step waits until the page is ready and has drawn the frame it asked for (since 2026-12-20): in the instant between, its hit test can miss the whole model, and a fresh page at the caged inspection drone's camera drum had "nothing to touch" in 2 to 8 of 30 tries | A thing that can move, and nobody finds how |
| C-132 | `component drive` (`tools/component-drive-check.ts`, headless Chromium) | Every machine that is steered, driven in the real page by each hand alone: the keys, a made-up controller (from the press that wakes it to the moment it goes), and the arrows and digits where its table has them; where it has a guest's lesson, that too with a controller alone, nothing pressed first; the line shows the signs of the hand in use; nothing overlaps, no button is under 24 px and the closed line stays under its share of the picture at three window sizes | A machine that does not answer a hand, signs of another hand, a run that goes on when the controller has gone, or controls that lie over one another |
| – | `kit tests` (C-02): `generator/component-cards.test.ts`, 2 tests | For every part, fact, job, step, work, joint, start and setting of every card: the address reads back as what was put in, and every id in it uses only letters, digits and `- _ . /`. Broken text never throws; a plain `#<component>`, as Leitbild links to it, still works | an id that a mail or chat program cuts or rewrites |

#### Whether a gallery picture is of this model

C-141 gives the same answer on every computer that has the same commit.

- **Two computers never build quite the same file.** Their mathematics differs in the last digit, and where two parts graze a few triangles come out
  otherwise: 16 of the 52 models of 24 December 2026, built from the same sources on a Mac and on the Windows PC. The picture's name was the digest of the
  model file, so a picture made on one could be "of an earlier model" on the other.
- **So a picture is held against the model's shape.** `viewer/components/<component>.shape.json`, written with the picture, has for each part and
  material its area, the middle of that area and how it spreads, in the pose the page first shows, and for each material a digest of its looks, screen pictures
  included (`generator/gallery-shape.ts`). The test measures the model as it is built here and compares.
- **How much may differ:** 0.2 % of a part's area, and 0.2 % of its size plus 0.3 mm in its place and spread. Between the Mac and the PC it was at most 0.06 %. A
  change smaller than that, or one that no picture shows (a label, a note, a joint's limit), asks for no new picture.
- **The name** `<component>.<shape>.webp` is the digest of the committed numbers, not of anything built, so it is the same everywhere; line ends do not count.
- **When it fails** it names the component and the parts that changed: look at them, then `bun tools/component-pictures.ts <component>`, and commit both files.
- **Not by the sources,** though `tools/live-models.ts` lists them for each model: every edit of the generator, also of a comment, would call for all the pictures again, and two
  branches that each made one could not be merged without making them a third time.

## Check of the distribution build (`bun run dist`)

| Id | Verifies, and how | The failure it exists to catch | Result |
|---|---|---|---|
| C-21 | Refuses a partial build or one with missing components. Then serves `dist/` at the site root and loads it once in headless Chromium: no request outside the site, no request mentioning `private` or `work/`, no console error, more than zero triangles drawn | The viewer is deployed under a sub-path, so one absolute URL breaks it. The local server also serves private photo cameras; a deployed copy must never ask for them | ok: 5 files, 1.68 MB; 5 requests; 28,106 triangles drawn (the model's 28,042 plus the 64 of the ground disc) (round 2) |
| C-83 | Bundles `server/room-public.ts` into `dist/server/server.js` and refuses a bundle that takes code from anywhere but `server/` and `shared/` or imports anything Bun does not provide itself. The verify step then starts the built server (local mode, free port, empty temporary data folder) and answers `/api/*` from it as Caddy does: `api/health` must report the release's revision and scene format, `api/live` must deliver a `snapshot` within 5 s, and `server/server.js`, `server/` and `server` must answer 404 | The viewer asks `api/health` on a release with a server, so a verify without one would fail on its own request; viewer code or an npm package slipping into the server; the server's code being served | ok (2026-11-24): server bundle 65,471 bytes from 10 modules; health and live channel answered through `/Synergon/api/`; `server/` refused; 155 requests answered, 0 failed |

## The host's load test (host check H14)

`tools/deploy-tests/stream-load.ts` is not part of `bun run check` (it takes a minute); it is run by hand before a
release that changes the server, on the production host against a throwaway server from the release's bundle
(`deploy/HOST-CHECKS.md`). It runs the built server in deployed mode, asks for 300 live streams that never read (6 per
visitor, one visitor per network block) and sends 50 full-pose edits a second from 50 other visitors. Every 5 s it
prints the server's memory and CPU, how fast `api/health` answers, and on Linux the kernel's TCP memory against its
pressure threshold. At the end it reads every stream out.

It **passes** when the server's resident memory stays at or below 150 MB, `api/health` answers 200 within a second
every time, every stream the server took was ended by the server (by its byte budget or as too slow), no stream got
more than the budget (512 kB) plus one event, and the TCP memory stays below the pressure threshold.

On 2026-11-24 the first run on the host failed: TCP memory reached 59,172 pages against a threshold of 58,837,
because Linux absorbed about 770 kB per stalled stream and the server's 1 MB queue limit never triggered. With the
byte budget and the lower stream limits ([D-46](../20-decisions/decision-log.md#d-46)) the second run passed: 150 of
150 streams ended by the server, largest 527,904 bytes, server peak 66 MB, health 0–1 ms, TCP memory peak 28,698 pages
(49 % of the threshold). Detail: [the server and its host setup](../50-implementation/server-and-host-setup.md#host-check-h14-live-streams-that-do-not-read).

### The headset (2026-12-17)

The [headset](../50-implementation/room-layout.md#headset) added one line to the full run, `headset` (`tools/headset-check.ts`,
headless Chromium). No headset is attached to this Mac and Chrome has no headset of its own to offer, so the check makes one up: a
small WebXR runtime put into the page before it loads, which hands out pictures with both eyes side by side (a projection layer, as a
standalone headset's browser does), stops the page's own animation frames meanwhile, and has a head and two controllers the check moves.
`SYNERGON_KEEP=1 bun tools/headset-check.ts` keeps what both eyes saw: a scene and a component, in virtual and in mixed reality.

| Id | Where | Verifies, and how | The failure it exists to catch |
|---|---|---|---|
| C-134 | `headset` | Without a headset no headset button, and none of the headset's code is loaded. The wearer starts off the middle of their own space and turned in it. In a scene: standing where the view says, in no object and no person, and facing as it does, the eyes 1.6 m above the floor and the picture filled; the left stick walks at a calm pace, the right turns one step of 30° on the spot, A goes back to the start also after a real step and turn; people breathe; a grip holds nothing; afterwards the canvas has its size back and the page draws again. In the operator's eye, seated: the wearer's eyes exactly there, facing as it does. Mixed reality leaves the wearer's room showing. On a component: standing at the wearer's height, floor and sky fill the picture, a small one on a plinth with its top at 0.9 m; a grip moves the model's middle as far as the hand moved (0.3 m) and turns it a quarter turn with the hand; it stays where it is let go; A puts it back; the page has its clear picture back and is at rest; mixed reality leaves the room showing. No page errors | A headset that shows nothing, or the wrong place; a wearer who cannot move; a component that cannot be taken hold of; a page broken after the headset |

## Not checked by any script

Knowing the holes matters as much as knowing the checks.

| Not checked | How it showed | What covers it today |
|---|---|---|
| Parts cutting into each other at rest (interpenetration), parts floating | soundbar sunk 8 mm into the shelf; armrest pads inside the back shell (review round 1) | for a product that comes apart (`[ways]`): C-128. For the reference rig and every other asset: the reviewer's own intersection tests (38 pairs for the rig); a modeller's one-off interference script |
| Meshes that tear or collide when a joint moves | joystick boot tore; monitor slid off its arm; pedals passed through a cross bar. All checks passed at the time | for a spec with `[clearance]` (three desks, the task chair and two unmanned machines): C-138. For the reference rig, which has no such table: the reviewer posed every joint to its limits and looked |
| The right *kind* of shape | seat cushion as a faceted trough | the reviewer |
| Agreement with the photos, as numbers | no held-out landmark table exists | outline overlays through the solved cameras, judged by eye |
| Sizes being true | photos cannot verify depth along the rear view ([Measuring from photos](measuring-from-photos.md)) | nothing: a tape |
| A `photo` value changed without a new measurement | — | the evidence text, read by a person |
| `evidence: assumed` implies `locked: true` | true of the reference rig; not of the concept assets, whose joints are all assumed and free | the spec loader does not enforce it |
| Pivots inside the geometry of their hub | — | the reviewer |
| A real headset: its browser, frame rate, comfort and controllers (C-134 draws to a made-up one on this Mac) | — | the owner's headset, once the change is on the public site |

The plan called for the first two as scripted checks (solid and collision tests in Python). They
were not built in the first run. Both exist since (C-128, C-138), each for the assets whose spec asks for it; the
reference rig's spec asks for neither, and that is the most valuable next addition for it.

## How to add a check

To `bun run check` (`tools/check.ts`):

1. Decide what real failure it catches. If you cannot name one, do not add it.
2. Add a block that ends in `report(ok, "name", "one-line summary", details)`. `ok` is `true`,
   `false` or `"warn"`; `details` are lines naming the node and what to do about it.
3. Read the model through the independent reader's output (`glb.nodes`, `glb.joints`: names,
   parents, extras, origins, mesh statistics, bounds in the model frame) or the manifest, not
   through generator internals.
4. Keep it quick. Anything that needs the browser goes in the last block, which `--fast` skips. Start tools with `runTool`
   (a time limit and a message) and Chrome with `Browser.launch` or `launchChrome`, never by yourself.
5. **Prove it can fail.** Break the model on purpose once and see the check go red with a useful
   message (the infrastructure agent did this with a zero-height cylinder and a misspelt key).
6. Add a row here with the next free id (one above the highest on this page; the summary at the top names it), and say what it exists to catch. A new row is in `--short` only when it is
   added to its list (`SHORT` in `tools/check.ts`) and to [the short check](#the-short-check-of-a-commit-on-a-branch-2026-12-19).

To the scene page: a script `tools/room-*-check.ts` like the others, added to the list in the last block of `tools/check.ts`.
