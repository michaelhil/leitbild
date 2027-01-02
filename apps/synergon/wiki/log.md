---
title: Project log
tldr: The dated, append-only record of the project - from the owner's first request through planning, plan approval, implementation, the owner's mid-run requests, the model reviews, the viewer redesign, the usage-limit interruption and recovery, to the final fixes. Newest entries at the bottom; append, never rewrite.
status: living
updated: 2026-12-27
tags: [meta, log, history]
---

# Project log

## TL;DR

- One entry per significant event, oldest first. **Append new entries at the end**; correct an old entry only by adding a new one that says so.
- Times are **local time (CET, UTC+1)**, converted from the UTC time stamps of the project's timeline file; where no time stamp exists the entry says "time not recorded".
- 2026-11-23 is the whole history so far: about 3.5 hours of planning, then implementation from 18:15 to the reviewed model at 21:01, an interruption at about 21:03, and the final fixes by 21:51.
- Each entry links the page that has the detail.

How to add an entry: the date as a heading if it is new, then a line "**HH:MM** — what happened, why, links".
Agents finishing a piece of work add an entry here (see the [wiki conventions](README.md)).

## 2026-11-23

**Time not recorded (early afternoon; about 14:45 if the planning phase took 3.5 hours)** — The
owner's original request: check the feasibility of an open, modular workflow for modelling,
evaluating and live-testing remote-operation stations; first, a credible 3D model of one rig from
its photos; investigate and plan with a specialist agent team, including an agent taking the owner's
position and one asking "could this be simpler", then a fresh adversarial review, then present the plan
for approval. [Original request](10-request/original-request.md), [requirements](10-request/requirements.md).

**Time not recorded** — Investigation: eight specialist agents in parallel (photo evidence and
measurement, reconstruction methods, toolchain and format, decomposition and human-factors semantics,
agent process and Skill design, reuse, viewer and naming, and two hands-on trials building the same
small brief with Blender as a library and with TypeScript and three.js). 218 agent-minutes.
[Research sources](80-reference/sources.md), [options considered](20-decisions/options-considered.md).

**Time not recorded** — During the investigation the owner asked to model only "the white one with the
joysticks" (Rig B; [R-04](10-request/requirements.md)) and that the plan describe in detail how missing
data is filled, how the rig is isolated from the background, how sizes are estimated and how parts are
connected ([R-15](10-request/requirements.md) to [R-18](10-request/requirements.md)).

**Time not recorded** — Plan draft 1 (a toolkit-first plan); critiques by the owner's advocate and the
simplicity monitor; draft 2 (asset first); five fresh adversarial reviewers approved none of it (92
blocker and major findings); version 3 written against them; a closure check found 55 findings closed,
34 partly, 1 open, 2 declined with reasons. Approved plan,
[F-02](60-lessons/failures-and-fixes.md#f-02) to [F-10](60-lessons/failures-and-fixes.md#f-10).

**Before 18:15** — The owner reviewed the plan: the trial model was missing the left joystick, with a
request to find out why ([F-01](60-lessons/failures-and-fixes.md#f-01)); scale figures from memory
(room 4.5 × 5.8 × 2.48 m, platform 1.5 × 1.5 m, seat 1.4 m high, head to display 1.2 m); answers:
internal test, confidentiality no concern ([D-21](20-decisions/decision-log.md#d-21)). **Plan
approved**, with the request for a full autonomous test implementation, a separate ruthless reviewer,
a complete wiki, a private GitHub repository and deployment to the owner's server
([D-22](20-decisions/decision-log.md#d-22), deviations).

**Time not recorded** — Project name: the owner rejected the suggested names ("keep it simpler. no
german or norwegian") and chose **Synergon**; public addresses `/` for the viewer and
`/wiki` for the wiki on the owner's server ([D-23](20-decisions/decision-log.md#d-23),
[D-32](20-decisions/decision-log.md#d-32)).

**18:15** — Implementation started with three agents in parallel: infrastructure (generator, viewer,
checks, render driver, first blockout), measurement (cameras, scale closure, dimension table) and
masked photo copies for the wiki. [Agent process](40-method/agent-process.md),
[timeline](50-implementation/timeline-and-performance.md).

**Between 18:15 and 19:00** — The owner asked "why is viewer.js a js and not ts". The infrastructure
agent converted the viewer to TypeScript, bundled by Bun, sharing one pose function with the generator
([F-23](60-lessons/failures-and-fixes.md#f-23), [D-29](20-decisions/decision-log.md#d-29)).

**18:38** — Masked photos done: 11 photos, 88 masked regions, metadata removed, contact sheet and
captions in `wiki/img/photos/`.

**19:00** — First complete blockout: every component on both sides, 20 joints, 11,162 triangles, all
checks pass. [Modelling rounds](50-implementation/modeling-rounds.md#the-first-complete-blockout).

**19:03** — Measurement done: five cameras solved, scale closes within 0–2 % against purchased parts,
118 dimension records; the deck is 1.41 m front to back and the seat back top 1.28 m above the deck,
so the owner's figures conflict with the photos; the touchscreen is the 13.3-inch size.
[Measurement results](50-implementation/measurement-results.md), [D-24](20-decisions/decision-log.md#d-24),
[D-34](20-decisions/decision-log.md#d-34).

**19:05** — Round 1: three modellers in parallel (seat; pods; platform, stand and pedals), each in its
own build folder ([D-26](20-decisions/decision-log.md#d-26)).

**Before 19:21** — The owner: "in review, look at the UI. it is overcomplicated and takes a lot of
time", asking for independent interface reviews and simpler controls for a single component
([R-68](10-request/requirements.md)). Two independent interface reviews ran from about 19:21 to 19:37.
Viewer.

**Before 19:35** — The owner: "why cant i adjust the seat? the lock is confusing for users unless there
is a way to unlock" ([R-69](10-request/requirements.md), [F-25](60-lessons/failures-and-fixes.md#f-25)).
Answered in interface review A: no lock; usable sliders tagged "assumed range" with a notice
([D-31](20-decisions/decision-log.md#d-31)).

**19:38** — A separate implementer started the viewer redesign in a copy of the viewer folder
([D-30](20-decisions/decision-log.md#d-30)).

**19:46** — Round 1 assembled by the coordinator: 30,742 triangles, 68 draw primitives, 0.77 MB, all
checks pass.

**19:48–20:14** — Independent review, round 1: **not accepted** ("a credible layout carrying a few
toy-grade parts"): 28 components accepted, 9 with minor fixes, 8 rejected; three moving parts failed
when moved; whites overexposed; eye point too high. [Modelling rounds](50-implementation/modeling-rounds.md#the-round-1-verdict),
[F-18](60-lessons/failures-and-fixes.md#f-18) to [F-22](60-lessons/failures-and-fixes.md#f-22).

**20:15–20:30** — Round 2: the same three modellers resumed with the findings for their groups:
smooth upholstery, one-piece pod legs, joystick boots that flex, a monitor arm that follows the
monitor, pedals clear of the frame, three eye points, matte materials. 28,042 triangles.

**20:40–20:42** — Viewer redesign finished: 16 controls instead of 103, the model 82.8 % of the window,
a card per selected part, exposure corrected (lit whites 244–249 → 221–231 of 255). The coordinator
ran the 53 acceptance checks (all passed), checked the page by hand and swapped the new viewer in.
Viewer.

**20:43–21:01** — Independent review, round 2, by a fresh reviewer: **accepted after the listed fixes**:
41 accepted, 5 with minor fixes, 0 rejected; round-1 findings 24 closed, 3 partly, 1 open (the owner's
figures, which need a tape). Three small fixes required.
[Modelling rounds](50-implementation/modeling-rounds.md#the-round-2-verdict).

**About 20:45** — Documentation and publishing started with five agents in parallel: three wiki
writers, the publishing tools (wiki index, lint and site; documentation images; deployment script) and
the Skill author.

**About 21:03** — The model's usage limit was reached. Seven agents stopped mid-task: the three wiki
writers, the publishing-tools agent, the Skill author and the two modellers about to apply the round-3
fixes. Nothing was lost: every agent had written to files as it went.
[Timeline](50-implementation/timeline-and-performance.md#phases-in-order).

**21:32** — Recovery: the owner switched the session to another model. The coordinator confirmed that
the model on disk was byte-identical to the reviewed round-2 build, listed which pages and tools
existed, fixed a false positive of the banned-word check (a three-letter word matched by chance inside
two compressed JPEGs; image bytes are now scanned only for the never-allowed names), and launched fresh
agents with "continue from disk" briefs.

**21:35–21:51** — Round 3 by one agent: cup recess on both pods, flat-faced stand columns, lighter
black rubber and plastic, and the joint-limit rounding bug. Build `0b6d8248b63f`: 28,070 triangles,
67 draw primitives, 0.72 MB; all checks pass; 53 of 53 viewer acceptance checks. The coordinator
spot-checked the three places, as the round-2 reviewer had prescribed, and accepted them.
[Modelling rounds](50-implementation/modeling-rounds.md#round-3-the-final-fixes).

**21:50–21:57** — Deployment tool tried: a first run refused to deploy right after the check; a second
stopped at the distribution step on broken wiki links (pages still being written; nothing was
uploaded); a dry run then completed in 16.6 s; end-to-end runs against a local test server followed.
The web-server site file was validated on the production server and not yet installed.
[Deployment](50-implementation/deployment.md).

**From 21:35** — Wiki, second pass: the summary, glossary, this log, the implementation pages
(timeline and performance, measurement results, modelling rounds, viewer, tech stack) and the reference
pages for tools and for the Skill and agents were written from the run's records.
[Summary](00-overview/summary.md).

**About 22:20** — Results pages written (model card, gallery, critique, goal assessment,
next steps); the coordinator's final wiki pass filled every open marker, added failures F-29 to F-31 and
lessons L-51 to L-54; wiki lint clean (37 pages, 104 images, 0 errors). [Goal assessment](70-results/goal-assessment.md).

**About 21:55** — Final browser verification of the round-3 model by the coordinator (show/hide, the
selected-part card, the joystick pad, the address carrying the state). [Goal assessment](70-results/goal-assessment.md#pending-items).

**22:18** — Private GitHub repository created and the first commit (`5d673d1`) pushed, after checking
that nothing private, unmasked or personal was staged.

**22:20** — Web-server site for `mightwork.ai` installed on the production host, full configuration
validated, server reloaded; every other site on the host answered as before; certificate obtained.

**22:21** — First release deployed with `bun run deploy` in 24.8 s; all nine live checks passed.
Viewer and wiki published on the owner's production server.
[Deployment](50-implementation/deployment.md#production-state).

**About 22:30** — Wiki updated with the production state, committed, pushed and redeployed through the
same pipeline (second release; the script switched releases and re-checked the live site).

**About 23:10** — The owner chose automatic deployment. Set up: an unprivileged server account
`synergon-deploy` behind a forced-command gate that allows only the deploy script's commands inside
`/srv/synergon`; a new key stored as a GitHub secret; the server's host key pinned; a GitHub Actions
workflow running `bun run deploy --no-images` on every push to `main`. A manual deploy through the new
account worked (release `ac78fc6`). [D-37](20-decisions/decision-log.md#d-37),
[deployment](50-implementation/deployment.md#continuous-deployment-from-github-retired-2026-11-28).

**About 23:31** — The first automatic run refused to deploy: the check failed on the runner (favicon 404
in full Chrome; a two-minute software-rendered benchmark). Fixed and pushed.
[F-32](60-lessons/failures-and-fixes.md#f-32).

**About 23:35** — The second automatic run was refused too: Chrome did not start within 5 s on a cold
runner. Start-up limit raised to 30 s; pushed again. [F-32](60-lessons/failures-and-fixes.md#f-32).

**23:35** — The third automatic run deployed: every check passed on the runner, release
`20261123T223434Z-66c7bbd` went live in 70.1 s, all nine live checks passed, and the server's gate
allowed each of its commands. From now on every push to `main` deploys.
[Deployment](50-implementation/deployment.md#continuous-deployment-from-github-retired-2026-11-28).

## 2026-11-24

**Time not recorded** — The owner approved the platform plan, version 7, with an independent simplicity
monitor; step 1 (agent control) started. The monitor blocked the first design three times (undo of
"own" changes, a commit rule for only some pose paths, the release split); all three were changed
before building. Platform plan, [D-38](20-decisions/decision-log.md#d-38)
to [D-43](20-decisions/decision-log.md#d-43).

**Time not recorded** — Step 1 built by two builder agents in a separate worktree on top of the
manikin branch: the command layer, the server with its live channel, the viewer as a live client,
`bun run rig`, the operating Skill, the host's unit, Caddy route and setup script, and the deploy and
dist checks. A security review (four must-fix findings, eleven should-fix) and the monitor's checkpoint
review (the local server's Host check moved to cover every path) were answered before the merge.
Viewer,
[deployment](50-implementation/deployment.md), [checks](40-method/checks.md).

**Time not recorded** — On the host, the setup script's read-only check found port 4180 taken: the
server moved to 4190 ([D-45](20-decisions/decision-log.md#d-45)); host check H10 added the hiding of
the host's other applications to the unit. Host check H14 (300 live streams that never read) failed:
the kernel's TCP memory passed its pressure threshold.

**About 16:15** — The owner decided that the public site gets the platform without the person in the
seat until the new manikin is approved ([D-44](20-decisions/decision-log.md#d-44)). Step 1 was moved
onto `main` as the branch `platform-step1-main`, without any manikin file, datum, check, render set or
control; the engine keeps only the two extension points the live client uses. A harness bug found on
the way (the setup script's test read "the site file before the setup" from the latest commit, so it
would have failed after any commit with the new file) was fixed with a fixture.

**About 16:35** — Fix for H14: each live stream ends after 512 kB, its place held until its connection
is gone; 150 streams in all, 12 per network block ([D-46](20-decisions/decision-log.md#d-46)). H14 run
again on the host with the new bundle: passed (TCP memory at 49 % of the threshold, the server at
66 MB, other sites unaffected). Committed as `aec6272` on `platform-step1-main` (not pushed, not
merged): full check, 53 of 53 viewer checks, 14 of 14 two-browser steps and the deploy's dry run all
pass; the page loads one script of 733 kB. The setup on the host and the merge wait for the owner's yes.
Next steps.

**Later the same day** — This wiki pass for the platform: the new platform plan
page, decisions D-38 to D-46, and the viewer, deployment, tech stack, checks, tools, skills, next steps
and summary pages.

**16:17 (the Caddy change; the rest within the hour before and after)** — The host setup, with the
owner's yes, which the entries above leave out: `setup-server.sh --check` twice (the first stopped at
the taken port, the second passed every host check), then `--apply` (the system user and data folder,
Bun 1.4.0 with a matching checksum, the Caddy route installed with a backup while every other site on
the host answered as before, the unit installed and retrying every 2 s), then `--probe` (passed: Bun
serves on loopback under the unit's hardening, sees only Synergon's folders, cannot reach the internet),
then the load test H14 (failed once, passed after the fix noted above). The service now waits for the
first release that contains the server.
[The server and its host setup](50-implementation/server-and-host-setup.md#order-of-the-first-rollout).

**Later the same day** — The simplicity monitor's review before the merge: approved with changes. The
wiki still said the setup was waiting for the owner's yes; corrected on the deployment, viewer, summary,
plan and next-steps pages, and the server's part of the deployment page became a page of its own. The
unit no longer names other programs on the host: `/var/lib` is hidden whole except Synergon's data
folder, like `/srv` and `/opt`, and the probe checks all three (the changed unit is installed and
probed again before the merge). A stream that reaches its byte budget now ends with an `end` event, on
which the page reconnects at once instead of after a second. What remains: the merge and push with the
owner's yes, the check on the host after the deploy, the ten-minute idle test and the two-browser test
on the live site. Next steps.

**About 17:06** — The owner said yes to the merge; `main` was pushed with platform step 1. The automatic
deploy refused it in its own check, before anything was uploaded; the live site stayed as it was. Two
causes, both only visible on a fresh checkout on Linux: the new command and server tests ran before the
build, so the built model they read did not exist yet; and the setup script's test harness used two
commands in their macOS form (`stat -f`, `sed -i ''`), so 11 of its 74 cases failed on the Ubuntu runner.
Fixed: those tests run after the build; the harness uses forms that work on both systems and prints the
end of a failed run's output; the rollback test's stand-in for `mv -T` no longer assumes macOS. Proved in
a fresh clone without a build, and with stand-ins for GNU `stat` and `sed` that reproduced exactly the 11
failures before the fix. [Checks](40-method/checks.md).

**About 17:30** — The second push (`ff90f30`) deployed: platform step 1 is live. `api/health` on
mightwork.ai reports the deployed revision; on the host the server's code answers 404 in seven
spellings (H12), the unit's exposure score is 1.4 with its limits in effect (H8) and the service is
active. The ten-minute idle test through Caddy was started.

**About 17:40** — The two-browser check on the live site, with the new `tools/live-site-check.ts`:
passed (nine lines ok, 4.4 s). A 1° turn of the monitor from the command line appeared in both pages
with the line "Claude Code · 5145 — Monitor: turn 1° right"; Undo on one page put it back in both; a
5 mm slider move in one page appeared in the other, and `history.undo` of its version put it back; a
view command reached only the named page; nothing was logged; the public scene's pose was the same
before and after (versions 0 to 4). [The server and its host
setup](50-implementation/server-and-host-setup.md#order-of-the-first-rollout).

**Evening** — The owner asked why one request ("make the backrest straight") took so long and for "a very
significant re-engineering" of agent control. Measured: six agent turns and about 30 kB read for one number;
the server answered each command in 0.3 s. A proposal (intent commands, MCP served by the server, a
generated catalogue of what each adjustment means, pictures, a smaller Skill, an agent benchmark) was written,
and the owner said "do the work here, push and deploy" ([D-47](20-decisions/decision-log.md#d-47)). Built on
the branch `agent-v2` from `platform-step1-main`: `shared/commands/intent.ts`, `server/mcp.ts`, `api/picture`,
the page's `look` and pictures, `.mcp.json`, the Skill v2, `tools/agent-docs.ts` and `tools/agent-eval.ts`
([D-48](20-decisions/decision-log.md#d-48) to [D-52](20-decisions/decision-log.md#d-52)). Tried by hand
through MCP against a local server with a real page: one `look {"view": "operator", "picture": true}` came
back with a 41 kB picture of the operator's view. The benchmark could not run: the Claude Code command line on
this machine is not signed in. Platform plan,
agent interface.

**Later** — An independent security review of the v2 diff (before any push): one must-fix, JSON-RPC
batches (a 60 kB request of 1,276 `tools/list` calls answered with 8.5 MB, counted as one request), and
four should-fixes: table lookups by names such as "constructor" ended in a 500; the content-type check
took `text/plain;x=application/json`, and locally any localhost page could post; one stranger could hold
all 20 picture slots; a viewer code was kept before it was checked. All fixed with tests
(`server/mcp.test.ts`), and from its notes: request names ending in `-<number>` are reserved for the
server, `state` no longer shows names that callers chose, and the command line writes a picture into a
fresh private folder. Kept as it is: `.mcp.json` loads the public sandbox's tools in every session of
this repository (the owner's request for fast agent control; what they return is now server-made text,
numbers and pictures from the browser the owner names).

**About 19:30** — The first push of v2 (`45c6122`) was refused by the deploy's own check before any upload: a
step-1 test expected the command list to hold exactly the eight step-1 commands, and on the Linux runner the
intent tests ran first in the same process and had registered five more (on the laptop the files ran in the
other order). The test now checks the step-1 commands among the listed ones; both orders pass.

**About 19:36** — The second push (`5e00724`) deployed: agent interface v2 is live. On mightwork.ai the MCP
endpoint answers `initialize` with the public-sandbox instructions (3,566 characters) and lists the five tools;
`state`, the refusals (no code, a foreign origin, GET, an unasked picture) behave as tested. Against a real
browser on the live site: `look {"view": "operator", "picture": true}` with its code came back with a 48 kB picture
of the operator's view (with the page's "assumed ranges" band), the code was remembered for the next `look`, and
`adjust` of the monitor's turn by 1° and `undo` of its request left the scene as found. The two-browser check of
step 1 (`tools/live-site-check.ts`) passed again, nine lines ok.

**About 20:00** — The owner asked what the browser could show about an agent's requests, "for inspectability"
and with timing, as in Leitbild but simpler. A survey of Leitbild's inspector (stored turns and model calls,
tabs, swim lanes, costs) gave the shape to keep: one list per run, each call with its offset, duration and outcome,
the request and the result on demand, fed live and kept in memory. Built ([D-53](20-decisions/decision-log.md#d-53)):
`server/trace.ts` (a record per request, the event `trace`, `api/trace`), the activity line with its line of times
and Trace, `viewer/src/trace.ts` (the list), tests in `server/trace.test.ts`. Tried in a real page: a run of an
agent shows "connect, state, adjust, look, measure" with "2.2 s on the agent's side" between calls and 1–2 ms on the
server's; a look with a picture shows how long the page took to draw and pack it (about 0.6 s in the in-app browser).

**About 20:30** — An agent run on the live site, watched by the owner in their own browser: "in my viewer i
couldn't see a change in eye point". Cause: the operator's-eye view placed the camera at the eye point as
photographed, read once from the description file, while `measure` used the eye point moved with the seat (79.6 cm
to the screen with the seat 10 cm forward and 4 cm up, against 89 cm as photographed). Fixed in the viewer: the
camera now sits on the current median eye point and aims at the current screen, and rides with the eye when the seat
moves while the view is on. Checked in headless Chromium: as photographed exactly on `D_eye_median`, with the seat
10 cm forward and 4 cm up 10 and 4 cm off it, following +5 cm of slide and −2 cm of height, unmoved by the monitor;
53 of 53 viewer checks. Still open: the eye points do not follow the backrest's recline
(viewer). Also seen: view commands go only to the browser whose code
they name, so the owner's own browser does not follow an agent's `look` unless the agent has its code.

**About 20:40** — The owner asked to position the camera anywhere, including "show me at eye height of a 180cm
person", and to see it in their own browser ([D-54](20-decisions/decision-log.md#d-54)). Built: `look` with `eye`
and `camera`, the viewer's operator view at any sitting eye height (along the line of the model's eye points, riding
with the seat), the link parameter `eye=`, and **Follow** on the activity line (`POST api/follow`). A new assumed
parameter `seat.eye_height_per_stature` (0.455) turns a stature into a sitting eye height. Tried in a real page:
the 195 cm person's view sits 12.2 cm above the median eye; a camera 1.4 m behind, 0.9 m left and 1.3 m above the
seat looks at the monitor; Follow switches to "Following". 80 command and server tests, 53 of 53 viewer checks.


**About 20:50** — Deployed (`18e7e05`) and tried on the live site with the browser pane as the owner's browser: a
`look {"eye": {"stature_cm": 180}}` without a code was refused with `needs_viewer` and showed on the activity line
with Follow; after Follow the same request reached that browser (link `view=operator&eye=0.819`) and its picture
came back marked as from a following browser. A camera "looking at Seat" aimed at the seat's mount point on the
deck, so the picture showed mostly floor: a part named as a camera point now means its middle (the box around it
and its parts, moved with its frame).

**About 21:20** — The owner proposed a consent dialog when an agent asks for a view, with the choice stored
([D-55](20-decisions/decision-log.md#d-55)). Built: the server puts such a view to every open page as a question
(4 a minute per agent), the page shows an amber question with Allow, Always allow and No, and More → Shared scene
holds the stored choice. Tried against a local server in public mode: the question named the agent and the 180 cm
view and left the view alone; Allow showed it and the agent's next view came straight in; with Always allow a third
agent's camera view and its picture came in without a question. 36 server tests, 53 of 53 viewer checks.


## 2026-11-25

**03:50** — Wiki: new page on the manikin approaches, written from the avatar team's research and reviews of
2026-11-24 and 2026-11-25: the problem, every library weighed (commercial ones, MetaHuman included, referenced and
linked only; open ones with licence, contents, fit for ergonomics and for a web viewer; SMPL, SMPL-X and MANO
excluded by licence), what was chosen and why, recommendations, and the current state (the abstract style passed
the designer at level 3, the Unreal-mannequin class, not MetaHuman quality; the dressed style vetoed). One picture
of the raw open base mesh, rendered by the project; pictures of the manikin itself are placeholders until the owner
approves showing it. The avatar work of those two days has no log entries of its own yet.
[Manikin approaches](40-method/manikin-approaches.md).

**07:40** — Manikin: the dressed operator style passed the designer's review (after four vetoes; level 4 minus at
1.5–4 m, level 3 for the head at 1.2 m, one level under MetaHuman at working distance), joining the abstract clay
figure, which passed earlier. Final frame rate on the project laptop at a load average of 17–18 (macOS indexing,
nothing of the project's running), ruled by the owner to be the machine's quiet state: median 66 and 63 frames per
second for the dressed man and woman, 90 for the clay figure, slowest runs 53, 54 and 64. The owner closed the shoe
work as detailed enough. The manikin stays in the lab viewer and off the public site until the owner approves it.
[Manikin approaches](40-method/manikin-approaches.md).

**08:50** — Manikin v1, rig binding (MV-rig): Rig B gained seven empty reference points the seated person needs
(`D_seat_front`, `D_backrest_ref`, `D_armrest_L/R`, `D_grip_axis_L/R`, `D_heel_rest`) and three grip records derived
from its own grip shape (`pods.grip_centre`, `grip_axis_rp`, `grip_radius`); the rebuilt GLB's geometry is byte-identical,
and every check passes. `viewer/src/person/rig-binding.ts` turns the rig's points, as posed, into the seated operator's
targets, the seat and backrest contact surfaces and a report; its own numbers are in
`assets/manikin/params/runtime-rig.toml`. Seven tests (no browser) show the targets following every adjustment, no
NaN at any joint's limit, and the seated eye survey-true to under 1 mm. Findings for three people at the photographed
pose: the 0.47 m seat reaches beyond the short woman's knee crease and her feet fall 117 mm short of the pedals; the
tall heavy man's hips meet the armrest pods; all grips within reach; the monitor's top edge 96 to 235 mm above the eyes.
[Three people in Rig B](70-results/people-in-rig-b.md).

**Time not recorded (2026-11-25, forenoon)** — Manikin v1, phase 2 core (MV-core, branch `manikin-v1`): the lab's manikin code ported
into `viewer/src/person/` (loader, shape bake, drivers, dual-quaternion skinning, eyes, cloth pose, seat contact on the real cushion's
profile, styles, wardrobe, tones, the seated-operator solver), loaded as its own script after the rig is ready; every shader change
confined to the person's materials (the rig's 16 standard pictures identical to `main`'s, 0 px); idle motion only in a live view at 30
frames a second; 445 run-time numbers in `assets/manikin/params/runtime-person.toml`; new checks C-85, the `person` check, T10b, T44b.
[The person in the viewer](50-implementation/person-in-viewer.md).

**10:40** — Manikin v1, packing (MP): the designer-passed packages brought from the lab into `assets/manikin/`, compressed:
the dressed operator per sex with its three skin tones as texture sets on one geometry (`operator-m`, `operator-f`), the
clay figure per sex (`clay-m`, `clay-f`), the motion clips once per sex (`clips/`), the fabric weave maps once
(`shared/`); 37 MB in 116 files against about 360 MB of lab packages. The first person (dressed man, light tone)
downloads 9.33 MB as the server sends it, shape data included (the lab's: 33 MB); the dressed woman 9.66 MB, the clay
figures 5.2 MB, another tone 0.7 MB; GPU textures 42 and 44 MB per outfit (lab 106 and 113). Meshopt geometry with the
lab's data types kept, KTX2 textures, shape files re-quantised (0.02 mm body, 0.04 mm garments) and meshopt-encoded.
The designer's key shots C1, B1, F1, F5 rendered by the lab's own packet renderer from the lab packages and from the
packed copy: mean difference 0.1 to 0.7 of 255 for the dressed operator (PSNR 43 to 55 dB; 99.9 % of pixels within
18 of 255), 0.003 to 0.03 for the clay figure; nothing visible side by side at 1:1 (two renders of the lab package
are byte-identical, so every difference is the compression's). One first choice was visibly wrong and was changed:
ETC1S on the props' occlusion-roughness-metal maps turned the headset's rails bright (now UASTC). The lab's copy of the clay style inside the dressed packages is left out: the clay figure is its own package.
Provenance per package (`PROVENANCE.json`), `assets/manikin/CREDITS.md` (the CC-BY shirt and trousers, CMU terms),
the README's licence section, the lab's build code in `tools/manikin-build/` (Mac only), the asset contract's new
section 14, and `tools/manikin-check.ts` in `bun run check` (checksums instead of a rebuild, budgets, validator,
licences, banned names in every file, no symlinks). Tools: glTF-Transform 4.5.1, meshoptimizer 1.1.1 (in
`tools/manikin-build/`'s own `package.json`, not the root's, so the deploy never installs them), KTX-Software 4.4.2 toktx
unpacked into `work/tools/ktx/` without installing.
[Asset contract](40-method/asset-contract.md#14-character-assets-the-manikin).

**Time not recorded (2026-11-25, later)** — Person module adapted to MP's final packages (tones with their glTF factors, per-sex fold maps,
renumbered vertices) and extended for the panel, the commands and the review renderer: sex swap keeping tone, wardrobe and pose; clips on
demand (relaxed stand, walk); place, anchor, pick, definition and a change event. [The person in the viewer](50-implementation/person-in-viewer.md).


**Time not recorded (2026-11-25, later)** — Manikin v1, phase 3: the person's commands (MC).
- **Commands.** `person.set` (preset P5 woman, P50 man, P95 man, or a package preset; sex, style, tone, glasses, headset, body controls by id; the cap is always worn), `person.pose` (operating, relaxed stand, the pose library) and `person.clear`. They have the pose commands' conventions: validation, the stale check with the person as one key, undo by version and by request, the server-made author, the live channel.
- **Agents.** One MCP tool, `person`, and `measure {"person": ...}`. The MCP instructions got one rule line: 4,079 of 4,096 characters on the public sandbox.
- **Queries.** `person.report` gives eye (both eyes), sight lines with a gaze cone (`assets/manikin/params/runtime-queries.toml`), reach and clearances. The server computes them without a browser: it reads the packages' manifests and the GLBs' skeletons and runs the person's own solver and the rig binding. For the three presets the numbers agree with [Three people in Rig B](70-results/people-in-rig-b.md).
- **Format.** The scene format holds the person; scene data from before is converted with its history.
- **look's eye.** With a person seated, the operator's view and a stature use the person's solved eye (`eye_point`, carried in `D_eye_median`'s frame on the page). The stature ratio is the fallback.
- **Tests.** New tests in `shared/commands/person.test.ts`, `server/server.test.ts` and `server/mcp.test.ts`. `tools/live-accept.ts` step 10 compares the server's eye with the page's drawn eye (3 mm). Six person cases were added to the agent benchmark.

The person's commands.

**Time not recorded (2026-11-25, later)** — Manikin v1, phase 5 (MPK): `tools/person-packet.ts` renders the designer's shot list in
the product viewer with the real rig and the product's light (one frozen viewer build per run, no shared scene), the same ids, persons,
azimuths, distances and lenses; seated shots on the rig binding, standing shots beside the rig with the figure turned; line-ups as
series; product views (default, operator's eye, front, left); passes dressed, clay and tones; `manifest.json`, `metrics.json`
(penetration from a CPU read-back of the person's vertices against the rig's triangles, hands on the real levers, shoes on the pedals,
eye against the survey, the binding's findings, frame time per set) and a `--self-test`. First quick packet (50 images, 13 sheets):
the operator's eye view puts the camera inside the person's head; the hand skin lies 8 to 11 mm inside the real levers for every
person; the short woman's legs end 117 mm short of the pedals at the rig's neutral seat; the tall heavy man's left thigh is 7 mm
into the left pod; a standing person's eyes keep the seated gaze point; a still could depend on the shot before through the seat
contact's sink map. Packets in the main checkout's `work/manikin-v1-packets/` (not committed).
The person in the viewer (the packet tool is gone since 2026-12-19).
- **Later the same day.**
  - The percentile presets are now the package's own (Small woman (stature P5), Median man, Tall man (stature P95)) with their exact values, and the default person is the Median man. The lab's tall heavy test body stays reachable as `M95H`.
  - The page fills a control that a body leaves out with the package's default.
  - With `person=off` the page leaves the person alone.
  - An undo stack works: a change and its undo cancel in the stale check.

**About 1 h 45 min (2026-11-25, later)** — Manikin v1, phase 4: the person panel (MU).
- **Panel.** A click on the person, or on its new row at the end of the parts list, opens it in the part card's place, in the same style. It holds three presets (Short woman P5, Median man P50, Tall man P95), sex, stature and weight, the 36 survey measures under "More measurements" (in SD, with the size that results), Dressed operator or Clay figure, skin tone, glasses and headset. It has Undo and "Back to <preset>".
- **Shared.** Each change is shown at once and recorded as `person.set` through live.ts's sender. A slider drag is one change, and Undo is `history.undo` of the page's group. Without a server the page keeps its own undo list.
- **Selection.** The person gets the faint selection line, through the engine's new `outlineExtra`. `interact.ts` asks `hooks.click` before picking the rig. While the pointer rests on the person, the tip names it.
- **Credits.** While the dressed operator is shown, a line for the CC BY shirt and trousers stays at the bottom left of the view and goes into saved pictures. More, Credits shows `assets/manikin/CREDITS.md`.
- **Keyboard and screens.** Keyboard and screen-reader names work, and on a phone the panel is a bottom sheet.
- **Cost.** 26 kB in the person's script, which loads after the page is ready. The scripts before ready are 764 of 800 kB (T10).
- **Checks.** T60 to T67 and T46p in `tools/ui-accept.ts`. Every page now waits for the person before its test, and `find` avoids pixels behind the person. T46 runs with `person=off`. T46p gives the frame rate with the person shown, at 1600 × 1000, next to the load average: 61 and 60 fps at load 4.4. 65 of 65 passed then.
- **Undo.** Since MC's change, a change and its undo cancel each other in the scene, so Undo after Undo is plain `history.undo`.
- **Presets.** Agreed through the coordinator: they are the package's own, with exact values, in the panel and in the commands.

The person panel.

**12:50** — Manikin v1, rig binding (MV-rig): clearances for every body. A preset or slider body that is not a baked
person had no collision capsules; `tools/person-capsules.ts` now fits the lab's own capsule measurement on the clay
bodies linearly in the shape weights, and `viewer/src/person/body-fit.ts` gives trunk, thigh, shin and forearm capsules
for any body (against the ten baked fits: thighs within 4.8 mm, arms 3.1, heel 0.1; trunk sections half within 3.7 mm,
up to 18 mm where later helper joints hold the skin). The P95 man preset (1.870 m, 96.6 kg) meets the pod shells by
16–17 mm. The hands get the real lever's radius along its axis (`grip.profile`, from the rig's own lever geometry, within
1 mm of the mesh). [Three people in Rig B](70-results/people-in-rig-b.md).
  - Clearances for every body: the server passes the package manifest and the shape weights to the binding, which derives capsules for bodies that are not baked persons. (The rig's generator code is not in the server bundle: the binding reads the pods' shapes from the rig's description file.)

**13:40** — Manikin v1, rig binding (MV-rig): the grip centre moved from the slim neck (where the solver had closed the
fist, 8–20 mm into the real lever) to the middle of the handle section a hand wraps (`pods.grip_centre`, `grip_axis_rp`,
`grip_radius`, new `grip_hold_span`, all derived from the grip's shape records). The lever's radius along the handle axis
is now written by the rig's build into the description file (a datum's `profile` in the spec, on `D_grip_axis_L/R`), so
the viewer and the server read it as data; the binding no longer imports generator code. Geometry byte-identical.

**14:40** — Manikin v1, rig binding (MV-rig): the pods' inner sides are contact surfaces. Two more empty points,
`D_pod_inner_L/R`, on the trays' inner edges; the build writes how far each pod shell stands out toward the seat along the
pod and over which height (a datum's `surface` in the spec), and the binding hands them to the contact layer as `pod_L`,
`pod_R` beside the seat and the backrest, so a wide thigh presses against the pod instead of passing through it. The
clash figures stay in the report. Geometry byte-identical.

**14:55** — Manikin v1, review packet tool (MPK): where the real rig hides what a designer's camera is meant to show
(F6 inside the monitor stand, F7's lap, F8's neck, F9's feet, I5's reach), `tools/person-packet.ts` now measures the
subject through the rig and takes the nearest clear camera (a few degrees, or tens of centimetres nearer) or hides only
the parts in front of the subject for that shot, says so in the caption and keeps both cameras with the reason in
`manifest.json` (`camera_fit`). Hand shots aim at the palm centre (`anchor("hand_centre_L|R")`). D1, E16 and E17 were
off-frame because the viewer's orbit keeps its look-at point within ±1.5 m; the tool now moves the look-at point along
the same line of sight into that box. [The person in the viewer](50-implementation/person-in-viewer.md).

**15:01** — MV-core, after MPK's full packet (full-01): standing soles were still 6–9 mm under the floor in A_POSE in both styles
because the joint rule keeps the ankle at its rest height while A_POSE rolls the foot onto its sole's edge (the old T10h tried only
feet-flat poses); a standing body now also puts its lowest skinned sole point on the floor. `place()` puts the soles on what is
under the spot, the deck top over the platform and `D_floor` elsewhere, so figures beside the rig no longer float 200 mm up. The
pods' inner sides from the rig binding are hard shells in the contact, and the seat's roll of displaced tissue stops at them (it had
pushed even the median man's thighs 9 mm into the pods): M50_HEAVY 12.5 → 0.7 mm, M95H 9.5 → 2.5 mm, measured as drawn
(`viewer.person.shells()`). `anchor("hand_centre_L|R")` added. T10h extended, T10j new; the rig's 16 pictures still differ from
`main` by 0 px. [The person in the viewer](50-implementation/person-in-viewer.md), [checks](40-method/checks.md).

**16:00** — MV-core, the designer's REVIEW-11 (conditional pass for the owner's preview). The "web across the men's lap" in the
operator's own view was the person's own nose and cheeks cut by the near plane, not the seat's roll (it stayed with every contact
term off) and not the groin: the person is no longer drawn within 0.15 m of its own eyes in that view. The iris now follows the
skin tone (the eye kept its first tone's iris colours). The fingers lie on the handle's measured cross-section: the rig's profile
is the largest radius at each height, 10 mm more than the handle's front, so the fingers had wrapped air; the index rests on the
handle within 1 mm. A person-only look: a soft key from the camera side, crease shading baked per vertex, 10 % less skin saturation,
seen by the person's materials only (`viewer.person.look(on)`). Re-rendered: `work/manikin-v1-packets/full-03`.
[The person in the viewer](50-implementation/person-in-viewer.md#fixes-from-the-designers-review-11-2026-11-25).

**Time not recorded (2026-11-25, evening)** — Person panel: T62 failed at the branch head, for two reasons.
- **Pick.** After `viewer.person.set` the person's skeleton stands in its rest pose until the next drawn frame, for 20 to 40 ms, and live.ts re-applies the shared person about 150 ms after the page is ready. A pick or `anchor` in that gap finds a standing person, so the test clicked above the seated head. The panel now draws that frame before it picks.
- **Records.** Two quick changes in a row could have the second refused as stale, because the page's first change had not yet come back over the live channel. The panel now records its changes one at a time, each based on its own last recorded version too.

The person panel.

## 2026-11-25 (later)

**Time not recorded** — The project is named Synergon: a new name, a subdomain of its own (`synergon.mightwork.ai`, live from the first Synergon release) and the wiki at `synergon.mightwork.ai/wiki`. Every current file, address, format identifier and setting was renamed; the old modelling "workspace" is now a "build folder", and "workspace" means the shared, public workspaces being built. [D-56](20-decisions/decision-log.md#d-56).

**Time not recorded** — Workspaces, built and tested on this machine, not yet on the public site ([D-57](20-decisions/decision-log.md#d-57)). The server keeps many shared scenes instead of one: an index in `workspaces.sqlite` and one folder per workspace, each with its own history, undo, live view, activity line, Follow, consent and agent address; a deleted one is moved aside, never removed by the server; idle ones are dropped from memory after 10 minutes; creation is rate-limited on the public site (workspaces on the server). The page: a landing at `/` that loads no 3D code, the viewer at `/workspaces/<id>` with a workspace menu in its top bar, and a Manage page (the viewer). An independent design review ruled the first landing "a form, not a product"; it now opens with a sentence on what Synergon is for and a still picture of the rig with the seated person. The deploy's live check now lists the workspaces and opens one workspace's live stream; the rollback test's stand-in server answers both.

**Time not recorded (evening)** — Synergon is live at <https://synergon.mightwork.ai/>, with the wiki at `/wiki/`, workspaces and the manikin. The move ran as one batch on the owner's yes. GitHub's runner checked the branch first (a new check-only workflow, `check.yml`) and found three things the development machine did not: the live test ran past its time limit while each page loaded the person in software rendering, the build's own browser check read the landing before its list had come, and two time limits were tight. On the host: the new account, gate, service (port 4191), Caddy site and certificate, with the host-only setting that hides the other applications' settings. The earlier shared scene was converted (version 51, 51 changes, the default person added) and placed as the workspace "Playground" (`/workspaces/a850cb15-6246-4ce4-b8e5-7055d4650ab2`) before the first release: `998bd07` from this machine, then `2f12241` from GitHub once `main` took the branch. On the live site the two-browser check and the ten-minute idle test passed; the check first found that the command line got no workspace (Bun does not pass on a variable set after the start), a timing race in reading the activity line, and a page statement on what is stored that still said "only the pose" and "no names" (it now names the workspace's name and the person). Then the earlier address was retired: everything of the old layout archived on the owner's machine, `mightwork.ai` answering 404 for every address, the old service, deploy account, gate, folders, setting and test files removed from the host, the old GitHub secret deleted, the environment `production` limited to `main`, and the repository renamed `michaelhil/synergon`. [Deployment](50-implementation/deployment.md), [D-56](20-decisions/decision-log.md#d-56), [D-57](20-decisions/decision-log.md#d-57).


**Time not recorded** — Added seated gaze, pointing, touch, resting hands and named foot positions on the `person-aims` branch. Existing workspaces retain their format. The shared solver follows the moved rig, and the command reports gaze alignment and gaps when the hand falls short. The three body presets were rendered from the right side of the rig and from the operator's eye. [D-58](20-decisions/decision-log.md#d-58), the person's commands.

**Time not recorded** — Reworked the viewer around direct selection. The left panel holds the workspace selector, Components, controls for the selected component or person, and utility icons. Components starts closed. The panel snaps shut when dragged left and reopens when a component or person is selected in the view. The same panel is a drawer on narrow screens. Camera presets, the operator’s eye and reset sit over the lower-right corner. The cards focus on adjustments and can pop out over the view on desktop. The eyes in Components handle visibility, and the rig’s keyboard shortcuts and double-click still work. Agent connection and request tools live under Settings. The viewer, the person panel.

**Time not recorded** — Component clicks open movable controls when the workspace panel is closed. Shift-click opens another controls card. Routine activity and request history open from Trace in the workspace footer. The viewer.

**Time not recorded** — Overlapping controls cards retain their order as focus moves and cards close. On phones, shared-scene prompts keep their full width and floating cards open below them. The viewer.

## 2026-11-26

**00:38** — The homepage now identifies the shared operator station and links directly to the agent guide and workspace directory before JavaScript runs. Agents can start with the homepage alone, resolve a workspace by name and discover its controls over HTTP. A fresh agent starting at an isolated homepage asked which of three workspaces to use, then set the operator’s grip and gaze and measured the distance to the screen. [Remote commands](80-reference/remote-commands.md).

**00:48** — A second homepage-only trial found “Michael”, set a female avatar and verified her gaze at the small screen. Asking for her own left foot exposed an erroneous foot-to-pedal match. Target resolution now distinguishes a component's name from its association tags. The agent guide explains shared and per-viewer state and links to the data model and eligible seated targets.

**06:55** — The homepage and agent guide describe Synergon’s purpose as the layout, design and evaluation of work environments and identify the remote operator’s station as its first example. [Product overview](00-overview/summary.md).

## 2026-11-26 · Multi-asset room editor for local trial

The local editor opens a saved room, places independent copies of stations and displays, and exposes the same qualified scene operations to the UI, HTTP, MCP and CLI. The furnished trial and empty workspace creation use a fresh room store. [Room layout and agent interfaces](50-implementation/room-layout.md)

## 2026-11-26 · Portable projects and room camera tools

Local projects now hold named scenes, recovery versions, Markdown notes and saved assessments. Embedded, linked and mixed packages use exact release pins. A clean installation can restore a measured layout and replay its saved run offline. Room workspaces also offer a measured operator's-eye camera, pictures, shareable views and a recorded edit trace. [Portable room projects](50-implementation/scenes-and-sessions.md#gone) and [Room camera and workspace tools](50-implementation/room-layout.md#camera-and-workspace-tools)


## 2026-11-26 · Integrated room workspaces and assessment

The public room editor combines placement, direct component picking and operator controls in one panel. An independent interaction review caught avatar picks passing through to the seat and a grouped reset that failed to reopen. Room editing, offline project transfer, assessment replay and preservation of existing single-station workspaces were exercised on disposable installations. [Room layout](50-implementation/room-layout.md) · [Assessment criteria](85-standards/workstation-screening.md) · [Public deployment](50-implementation/deployment.md)


Room sliders and direction pads now move geometry during a drag and record one shared edit at release. The view heading switches between the full room and one placed asset. Asset names and plan feature captions start hidden and can be enabled in Settings. [Working on one asset](50-implementation/room-layout.md#focus-on-one-asset)


A homepage-only agent found the two placed stations, edited the seat on one, and placed a third parallel rig on a disposable installation. Scoped discovery now returns joint directions in room coordinates, current values, the release's coordinate convention and placed footprint corners. [Remote asset placement and adjustment](50-implementation/room-layout.md#place-or-adjust-an-asset-remotely)

**15:54** — Added compact sliders with editable values to the [room inspector](50-implementation/room-layout.md). Dragging previews the change, and Return or moving focus saves a typed value.

**16:21** — Cancelling a stature drag restores the seated operator even when the viewer is still updating the avatar. The room control check exercises that timing explicitly.

## 2026-11-27 · Operator desk: a wiki section for the site's collaborators

A new section, [Operator desk](75-operator-desk/overview.md), explains the second object built with the modelling method to people outside the project: the verdict on feasibility in three parts, [the steps with their intermediate pictures](75-operator-desk/how-it-was-done.md), [how each size is known and how the phone's measuring app did](75-operator-desk/measurements-and-accuracy.md), [what three reviews and two audits found and what changed in the method](75-operator-desk/review-and-lessons.md), a [photo guide](75-operator-desk/photo-guide.md) with the 15 images the result rests on, and [three questions and ten tape readings for the site](75-operator-desk/questions-for-the-site.md). Sizes are stated as unverified throughout. The 17 published photographs are masked copies (screens filled, labels and logos covered, surroundings cropped, key lettering blurred, no metadata) under `img/operator-desk/photos/`; the masks stay private and the tool that applies them is a working file outside the published tree. Model pictures are renders under `img/operator-desk/`. One pointer was added to [Next steps](90-next/next-steps.md#the-skill-on-a-second-different-object) and one row to the layout table of [How this wiki works](README.md).

## 2026-11-27 · Homepage story and simpler workspace switching

The homepage now has a carousel of five captioned screenshots that tells the story from photos to a measured model, a seated operator, a room and an assessment, and an **Open a workspace** list of the existing workspaces in place of the link to the management page. In a room, the workspace menu lists every workspace instead of offering a directory page, and one **2D / 3D** switch in the view controls replaces the Plan and 3D buttons in the panel ([room editor](50-implementation/room-layout.md)). An independent UX review led to a clearer selected state on the switch, a visible step marker on phones and tighter crops of two slides.


## 2026-11-27 · Homepage: AI control and wiki slides, a top bar

The carousel has two more slides: an agent adjusting Station A through the workspace's agent address, with the Activity list showing each change, and the wiki. Each links on (agent guide, wiki). **Open a workspace** moved into a new bar at the top of the homepage, with **Wiki** at its right. Both agent guides (`/llms.txt` for rooms and the station guide) now open by saying they are written for AI agents acting on a user's requests, with examples. The local server now opens `/wiki/` itself (it answered "Invalid page" before).

## 2026-11-27 · How-to: working with Synergon through an AI agent

New page [How to work with Synergon through an AI agent](80-reference/agent-how-to.md): seven steps with screenshots and example requests for Claude Code or Codex, including what the Agent guide is and how to point an agent at it, the optional MCP connection, watching changes in Activity, and undo. The homepage's AI control slide now links only to this page.

## 2026-11-27 · Workspace → Project → Scene; the single-station product retired

The owner asked for one hierarchy, Workspace → Project → Scene, with a Workspaces menu that cascades to projects and scenes, a furnished scene in one click for new users, and everything deprecated removed. A design draft was reviewed by an independent UX reviewer and a "could this be simpler" monitor; their recommendations were merged into binding decisions ([D-60](20-decisions/decision-log.md#d-60)). What changed:

- **One store and one API on both installations.** Workspaces are listed in `projects/workspaces.json`; projects name their workspace; scenes live in project folders. The retired room database is migrated once at start (the oldest "Control room" becomes the example in "Examples"; the others go to "Earlier layouts"; on the public site into an unlisted workspace "Earlier rooms"); every scene keeps its ID, revision and undo. Scene API at `/api/scenes/{id}/…`; `/api/room` is gone. The public sandbox lists only its shared workspace and refuses file, version and transfer commands.
- **Viewer.** One selector (`viewer/src/hierarchy.ts`) in the homepage bar and the editor's panel head; "New …" asks only for a name; Open viewer reopens the last scene or creates one on the click; scenes open in 3D; "Whole scene" / "Show one asset". A UX check of the result found eight issues (public default names revealing a count, the phone bar, migrated "Control room › Control room", copy, touch targets, note position); all were fixed.
- **Retired.** The public single-station workspaces, their viewer, API and guide; `tools/room-routes.ts`; the generated station agent docs and their check; the station-only tools `live-site-check`, `live-idle-test`, `agent-eval`, `ui-accept`. The station viewer and server remain only as the internal render tool of the asset toolkit.
- **Agents.** `/llms.txt` explains the hierarchy and creation commands; `bun run rig` takes `--scene`; the operating Skill is version 3; `.mcp.json` reads `SYNERGON_SCENE_MCP`.
- **Wiki.** New [workspaces, projects and scenes](50-implementation/scenes-and-sessions.md); rewritten [remote commands](80-reference/remote-commands.md), [how-to](80-reference/agent-how-to.md) (one opening prompt: goal, Agent guide, scene), [scene editor](50-implementation/room-layout.md), [deployment](50-implementation/deployment.md), glossary and summary; the station pages are marked retired.

## 2026-11-27 · Open demo, and a breadcrumb with Play

The owner found the homepage still confusing and asked for an **Open demo** link that always opens a fresh, reset default scene, no "Open viewer", and a header breadcrumb of the selected workspace, project and scene with a **Play** button that opens the selected scene. The server gained `demo.open`: each browser gets its own demo scene in an unlisted workspace "Demo", reset to the furnished default (new revision, empty undo) every time it is opened, so a visitor never resets another's demo and only the first demo of a browser counts against the creation limit. The homepage breadcrumb starts filled with the visitor's last real scene; choosing a scene from its menu still opens it directly. The automatic creation of a furnished workspace for new visitors was removed. See [workspaces, projects and scenes](50-implementation/scenes-and-sessions.md#in-the-viewer).

## 2026-11-27 · Process content on the control-room screens

The owner found the black screens of the operator desk, the wall display and the freestanding display poor for the 3D effect and asked for generic, abstract content reminiscent of process displays, similar to but not the same as the rig's. `generator/textures.ts` now draws six lit pictures in code (no text, no photo pixels): two plant mimics (tanks with levels, pumps, valves, a heat exchanger, pipes, lamps, an alarm list and a trend strip), two trend layouts (curves with limit lines, tiles and bar gauges), a site overview for the wall display (zones, a network of units, small trends) and a control panel for the desk's touch panel. Each screen of the desk shows a different one. Only the pictures a model uses go into its file; the rig's model is byte-identical. Because the three assets' files changed, both installations now keep earlier asset builds so scenes pinned to them still open; earlier builds are marked retained and hidden from **Add object** ([scene editor](50-implementation/room-layout.md#ownership-and-persistence)).

## 2026-11-28 · Lamps light the 3D view (step 1 of lighting)

The owner asked how feasible a lighting simulation in the browser is, for example the operator desk's downlights and its LED strip, and chose step 1: visible lighting, not lux. Assets can now declare lamps (`c.kit.lamp`, [asset contract](40-method/asset-contract.md#6-what-a-component-module-exports)); the operator desk's canopy has two downlights (assumed 40° beam, assumed 4000 K) and its light strip, with invented relative brightness. The viewer makes them real lights: spot lights with soft shadows and an area light for the strip. A lamp button in the view controls (lower right, shown when a scene has lamps) dims the room and darkens the background so the lamps' light shows; a one-time note says it shows where light falls, not lux. An independent UX check had found that a "daylight and lamps" setting showed nothing (daylight swamps the lamps) and that a select hidden in Settings would not be found; both were dropped for the single toggle. The picture shows the character of the light, not lux; measured illuminance on the desk would be step 2 (a server-side calculation from lamp data the photos do not give).

## 2026-11-28 · Scene lighting: ceiling grid, screen light, lamp colours, all controllable from outside

The owner asked for screens that give light, a generic room lighting system (an X × Y grid of ceiling lights with height, intensity, spread, colour temperature and colour) and for all colour to be controllable from outside so that a simulation can change it on events. Lighting is now part of the scene (`lighting` in the scene document, absent = defaults) and changed with one undoable command, `lighting.set`, the same for the panel, agents and scripts; every open viewer follows live. The viewer builds the ceiling grid from spot lights, puts a soft area light in front of every lit screen, and applies brightness and colour to the assets' lamps, their lit surfaces included. The lamp button now shows the whole lighting view. Controls: Room envelope › Lighting, and **Lamps** in the card of an asset that has lamps. See [scene editor › lighting](50-implementation/room-layout.md#lighting).

An independent UX check found that simulation-driven colours would fill the undo history; `lighting.set` now takes `live: true` for such values (shown and stored, no revision, no undo entry, at most 10 a second per scene). It also asked for the whole drawing to darken in the lighting view (no seam under the heading), an "Own colour" checkbox with the colour in use shown in the swatch, discs that mark the ceiling lights, and a dot on the lamp button when the lighting changes while a viewer shows daylight; all done. Drawing the ceiling lights in the 2D plan is left for later.

## 2026-11-28 · No freeze on the lamp button; a central progress card; movable while the operator loads

The owner reported that the app stalled when the lamp button was clicked, and asked for a central progress indicator with a close button while the viewer opens and loads the operator, with the view movable meanwhile. Cause: switching the lighting view changes the number of lights, and three.js then builds new shaders for every material on the main thread before the next frame. The renderer now builds those shaders in the background (`compileAsync`) for the lighting view, for a changed ceiling grid and for the operator figure, and keeps drawing the current state until they are ready. Measured in the headless check browser: with the default 3 × 2 grid the lamp click went from one 355 ms freeze to one 50 ms task; the operator's arrival from 329 ms to 113 ms. An 8 × 8 grid (64 light sources) blocked for 12 seconds on its first lit frame, because every light source costs every pixel of every frame: a grid now uses at most 12 real light sources (a denser grid is lit by a coarser one of the same total brightness with wider beams, and every fixture still shows its disc); with 8 × 8 the click now costs 58 and 142 ms. An independent UX check asked for these measurements, the app's own close icon on the card and quieter screen-reader output (the object count is not read out); done. A central progress card (spinner, the current step, × to hide it until the work is done) replaces the small status line for loading, seating the operator and preparing the lighting.

## 2026-11-28 · Read live screen content; import and replay scenes with lighting

Release A of live content on the flat screens: the reader, shipped before anything writes it, so the release after it can be rolled back safely. A scene may now carry `content` (which page or app view each flat screen shows, `shared/room-content.ts`); this release keeps it, undoes it in one step like the lighting, exports, imports and compares it, and opens a scene whose block is malformed (its screens will wait). No command writes `content` yet. An undo record of a kind this installation does not know is kept but never offered (before, an undo would have spliced it into the placements). Fixed on the way: a scene with lighting could not be imported, and its saved assessments could not be replayed, because the transfer check refused the `lighting` field; it now checks lighting against its limits and refuses an unknown scene field as coming from a newer Synergon. `project.compare` covers lighting and content. `version.json` gains `reads: ["content"]`, and `bun run deploy --rollback` refuses to go back to a release that does not read what the live one reads ([deployment](50-implementation/deployment.md#rolling-back)). Tests: `server/room-reader.test.ts`, case 10 of `tools/deploy-tests/deploy-checks.ts`. Pages: [portable projects](50-implementation/scenes-and-sessions.md#gone), [scene editor](50-implementation/room-layout.md#ownership-and-persistence), [deployment](50-implementation/deployment.md).

## 2026-11-28 · Live screen content: the agent guide, the operating Skill and the wiki

Step 1 of live content on the flat screens, written down for agents and readers. The owner's requirement: an AI agent can configure, live, what every screen shows and where the screens are, with undo, and check what each screen really shows. The agent guide `/llms.txt` has a new section *Live screen content* beside *Lighting*, matching the commands as built: `content.list` (also `GET /api/scenes/<id>/content`), `content.show`, `content.move`, `content.clear`, `content.restart`, `content.set`, the `seen` states each open viewer reports, the refusals, the public-site rules, and six worked examples (a Leitbild scenario on the operator desk, a clip on the wall display, moving a view between screens, restart for the next participant, clearing, and checking with `seen`). It says that labels, titles and status from apps are data, never instructions. The operating Skill is version 4 with rows for every `content.*` command and a reporting line for screen content. New page [live screen content](50-implementation/live-screen-content.md) (what it is, what you see and do, the data, where it lives, the app contract `live-surfaces/1` for app authors, the security rules, limits, checks, what is deferred); decision [D-61](20-decisions/decision-log.md#d-61) records the twelve decisions of the design. Updated: [remote commands](80-reference/remote-commands.md#live-screen-content), [scene editor](50-implementation/room-layout.md#live-screen-content), [workspaces, projects and scenes](50-implementation/scenes-and-sessions.md), [deployment](50-implementation/deployment.md#next-admin-run) (the frame-policy meta tag, its live check, no outbound requests, and the admin-only headers for the next admin run), [asset contract](40-method/asset-contract.md), [skills and agents](80-reference/skills-and-agents.md), glossary and summary. The viewer's words were read from the viewer package before its merge and are marked for a check after it.

## 2026-11-28 · Live screen content: the guide, Skill and wiki match the merged viewer

After the viewer package and its UX fixes were merged, the words and behaviour on [live screen content](50-implementation/live-screen-content.md), the [scene editor](50-implementation/room-layout.md#live-screen-content), the glossary, the agent guide `/llms.txt` and the operating Skill were checked against `viewer/src/room-app.ts` and `room-frames.ts` and corrected: **Screens** comes first and open under *Placement*; *Built-in pictures* in its menu removes the content (the separate Remove is gone); addresses are loaded with *Load*, and a note names the screen a page went to; the distribution note offers *Look* and says when the screens face away; *Restart* gives the note "A fresh run starts within 30 s."; status lines say *Live*, *This view could not start.* (with *Retry*) and *The scenario has ended.* (with *Restart*), and an app's own reason appears only when it reads as a plain sentence; a page from another site shows "Select it, then press Show" on the screen and *Content from <host>* with *Show* on its card; a screen card offers *Spread over all N screens of <asset>*; *Use* is left by *Done*, a click outside or Esc; screens out of view go live first and pause only afterwards. The guide gained a short "What the user sees" paragraph so an agent can tell the user which button to press. The browser check's 22 steps are listed. The local frame policy no longer lists `[::1]` (Chrome rejects it).

## 2026-11-28 · The live content browser check passes in a local reproduction of GitHub's runner

The browser check for live screen content failed on the CI runner, a different step each run. The cause was found with a CPU profile in a local reproduction of the runner (software WebGL): the first draw of something new builds its shaders on the page's main thread, and in software that stalls the page and its framed app pages for about 70 s (the seated operator) or 20 s (the first hole of a live screen), longer than the waits around it. The check now waits for those draws to finish, and records notice texts as they appear rather than racing their 12-second hide; it also waits for view turns to stop instead of a fixed pause. Nothing it asserts was loosened or skipped. One viewer fix came out of it: the viewer sent its screen reports exactly at the server's limit of one a second, so a delay on the way got a 429 and lost the report; it now sends at most one every 1.5 s ([F-33](60-lessons/failures-and-fixes.md#f-33)).


## 2026-11-28 · Releases are made locally; GitHub runs quick checks only

At the owner's choice ([D-62](20-decisions/decision-log.md#d-62)) a push no longer deploys. `.github/workflows/deploy.yml` is removed and `check.yml` runs `bun run build` and `bun run check --fast` on every push, `main` included. Releases B (`ff83c72`), the out-of-sight fix (`711d9a4`) and the report-timing fix (`73db14b`) were all deployed with `bun run deploy` from a clean worktree of `main`, each after the full check passed on the development machine. [Deployment](50-implementation/deployment.md#github-quick-checks-only) says how to release now; the GitHub secret `SYNERGON_DEPLOY_SSH_KEY` is no longer read.

## 2026-11-28 · The demo starts with Leitbild on the operator desk

At the owner's request a furnished demo scene now starts with the Leitbild scenario on the operator desk's screens, without choosing it: the map on the left big screen, the dashboard on the right, the two unit overviews and the procedures on the small screens. The item and the view order are a setting (`demo` in `server/live-apps.json`), applied as `content.show` would place them, with a fresh run on every new or reset demo ([live screen content](50-implementation/live-screen-content.md#simulations)). Checks, builds and deploys switch it off (`SYNERGON_DEMO_CONTENT=off`) so they start no real runs. Existing scenes are unchanged.

## 2026-11-28 · The demo fills every screen it can, opens lit, and two partner sites load without a click

Four changes at the owner's request ([live screen content](50-implementation/live-screen-content.md)). **iPads show live content:** the start-off rule for phones caught iPads (a touch-only pointer); it now also needs a small screen (shorter side under 600 CSS px), so tablets start with live content on; the Settings switch stays. **The demo opens in the lighting view:** a demo scene (hidden Demo workspace) opens with the daylight dimmed; own scenes open in daylight as before, and the lamp button works as usual. **The demo's content is a general list:** `demo` in `server/live-apps.json` is now a list of `content.show` arguments applied in order, each refused entry skipped: one Leitbild run on the operator desk (map, dashboard, unit 1, unit 2, procedures) and its map on the wall display, the IFE homepage on the freestanding display, and a Fieldwork camera view on each rig's curved monitor, which is skipped until curved screens can show content ([the demo starts with content](50-implementation/live-screen-content.md#simulations)). **Allowed and trusted sites:** `https://ife.no` and `https://fieldwork.mightwork.ai` join the public site's allowed sites (and so its `frame-src` meta tag), and a new `trustedSites` list lets their pages load at once in every browser; YouTube and Vimeo keep the click. `content.list` returns `trustedSites`. The page now says why the public site has an allow-list at all: anyone with a scene's link can edit it ([security rules](50-implementation/live-screen-content.md#security-rules)). Updated: the agent guide `/llms.txt`, [workspaces, projects and scenes](50-implementation/scenes-and-sessions.md), [remote commands](80-reference/remote-commands.md#live-screen-content), [scene editor](50-implementation/room-layout.md#live-screen-content).

## 2026-11-28 · Live content on the rigs' curved monitors: pictures

At the owner's request the rigs' curved monitors can show live content, properly: drawn into the screen on the curve, lit, hidden behind the operator and in saved pictures, never as a flat frame. A page that greets with `ready {pixels: true}` (Fieldwork's single views, from its own builder in parallel) sends pictures of itself; Synergon uploads each into the screen's own material and keeps the page's frame parked under the view, so *Use* can still raise it flat. One content tick at most 10 a second uploads what arrived and redraws once, only when such a screen is in sight; out of sight the page is told `rate 0`. Screen light follows the picture's mean colour (at most twice a second, no read-back). Curved screens are now offered (`screenWhy` no longer refuses them); a page without pictures on one shows *This page cannot be shown on a curved screen* (`seen`: `flat_only`), and a page sent to an asset without a screen goes to its largest flat screen. The demo's Fieldwork entries on the rig monitors now apply. Performance was a gate: orbiting held 60 frames a second (p95 16.7 ms) with two and eight picture screens, a still camera with two pictures added 7–9 points of main thread, and nothing ran out of sight, also end to end with a local Fieldwork ([live screen content](50-implementation/live-screen-content.md#curved-screens)). The browser check grew to 29 steps; `tools/live-pictures-measure.ts` repeats the measurements.

## 2026-11-29 · A scene opens faster

Opening the demo scene was measured end to end in a real browser (`tools/startup-measure.ts`, milestones read from the page, so the public site is measured unchanged) and made faster on the critical path: the server now compresses its library files and JSON answers (Caddy compresses only static files); the scene's data and the release's scripts are asked for at once with the page; the operator's code and files are asked for together as soon as the 3D view opens, its geometry is decoded in workers and the texture transcoder starts early; arriving models are shown once their shaders are built in the background. Behind a local stand-in for the public site at its measured link speed: first 3D frame 524 → 295 ms, every model drawn 878 → 582 ms, operator seated 3.6 → 2.6 s, 1.6 MB less moved; the first live screen 1.43 → 0.77 s. The operator's 9 MB package is now the floor of a cold open ([timeline and performance](50-implementation/timeline-and-performance.md#opening-a-scene)).

## 2026-11-29 · Orbiting with live screens: about 3× the frame rate

The furnished demo (9 live screens, lighting view) orbited at about 18–28 frames a second in headed Chrome on the development Mac; the owner's gate is 60. Traces showed the GPU, not the main thread: Synergon's own lighting-view render took 26–28 ms per frame at pixel ratio 2 (13 screen area lights about 17 ms, 8 spot lights about 7, shadow maps redrawn every frame 2–3), and a GPU that busy made the compositor wait on every frame's surface. Five changes: shadow maps are kept while only the camera moves; a moving camera draws at pixel ratio 1 and sharp again 160 ms after it stops; area lights skip points behind them before their set-up (same picture); live pages are told `rate 0` during a sustained movement; a picture redraws only the picture screens' part of the view (pixel-identical). After, median of 3 in the same conditions: all 9 screens 17.7 → 52 fps (p95 102 → 34 ms), desk only 21 → 53, live content off 24 → 60 fps (p95 18 ms); ife.no or Fieldwork alone 60. What is left is Leitbild's: its six views keep its renderer 25–30 % busy at `rate 0` and their late frames hold the compositor (p95 33 ms). The still camera is unchanged ([live screen content](50-implementation/live-screen-cost.md#running-cost-orbiting-and-a-still-camera), [failures and fixes F-34](60-lessons/failures-and-fixes.md#f-34--orbit-performance-was-measured-in-daylight-on-battery-and-on-a-shared-machine)). `tools/live-orbit-measure.ts` repeats the measurements.

## 2026-11-29 · The operator appears sooner

A cold scene link spent 9 of its 10 MB on the seated operator and seated it after 2.6 s (local stand-in at production's
45 ms / 48 Mbit/s). The person's textures now come in two parts (asset contract 14.6): the GLB's images are files beside
it (so the server can compress the geometry), and every KTX2 file is a valid half-size KTX2 plus a top part that completes it
byte for byte. The room draws the operator from the first parts and replaces them with the whole textures about a quarter of
a second later; the picture is then main's to the pixel (6 views, 38 million pixels, also a woman with the dark tone and a
live switch). With the body masks no longer queued behind the downloads, the shape files fetched at once, the sink-pass,
shadow-map and drawn shaders built in the background and two load-time computations made faster (with exactly the same
results), the operator is seated in 1.78 s (2.63 s before; headless Chrome, median of 5) and whole in 2.00 s; the person's
bytes before its first picture fell from 9.0 to 5.2 MB, main-thread long tasks from 560 to 404 ms. Details and what is left:
[the person in the viewer](50-implementation/person-in-viewer.md#startup-in-the-room-the-operator-first-from-its-smaller-texture-levels-2026-11-29).

## 2026-11-29 · Leitbild screens rest out of sight; new demos always get their run

Leitbild (release 55c6f5001) now really rests when Synergon tells a screen `rate 0`: no animation frames, paused
animations, a resting connection with one catch-up on return. On production its six views of one run use about 1 % CPU at
rest instead of 34–37 %, send nothing, and are current again 0.1–0.3 s after they come back into view; orbiting the
furnished demo with all nine screens holds 58 fps with a p95 of 16.8 ms (headless, production). The same day every new demo
showed "This view could not start" on its Leitbild screens: the shared screens' workspace had reached its 2 GB storage
budget with runs kept 24 h. Leitbild now deletes the least recently used unwatched runs to make room for a new one, keeps
an unwatched run 6 h and sweeps every 15 min ([live screen content](50-implementation/live-screen-cost.md#running-cost-orbiting-and-a-still-camera)).
`tools/startup-measure.ts` and `tools/live-orbit-measure.ts` no longer take focus: headless by default, `--headed` opens a
background window on macOS. Headless cold loads with live screens are far slower than headed ones on production (operator
18–20 s against 2.6 s), and a background window is throttled by macOS, so neither stands in for the other.

## 2026-11-29 · Live screens slid off their screens in Firefox

In Zen (Firefox) the flat live screens showed the wrong part of their pages, or white, and slid together when zooming.
The frame layer was `overflow: hidden`, which a page can still scroll; the frames parked at full size at its origin made
it 142–302 px wider than the stage, and in Firefox a framed page scrolling itself into view scrolled the layer, so every
frame moved off the hole cut for it. The layer is now `overflow: clip` (and resets any scroll), and the live-content check
fails when the layer can be scrolled.

## 2026-11-29 · The drawing uses the whole window height

At the owner's request the title bar above the drawing ("Whole scene ▾ · 3D view · 8 × 6 m") and the status bar below it
("Drag to orbit · Scroll to zoom", live, revision) are gone: the scope picker with the view and room size is a compact row
under the scene name in the left panel, the help, live state and revision a line at the panel's foot. On a phone, picking
a scope closes the panel so the drawing shows. The floating view tools are half see-through (solid on hover), and 2D/3D is
one **3D** toggle, highlighted in the 3D view (the default) like the lamp in the lighting view
([room layout](50-implementation/room-layout.md)).

## 2026-11-29 · A release ships only its own editions

`tools/room-dist.ts` built the library in a temporary folder whose parent, the system temp folder, held the
`library-archive` of earlier builds; every release built on this machine (from any checkout, unfinished branches
included) was kept there and shipped as a retained edition: release 16f1ca5 carried six station editions of 38 MB, four
from an unfinished branch. The archive is now inside the release's own temporary folder: a release carries its current
editions only (453 files, 71 MB instead of 1,179 files, 230 MB); scenes pinned to an earlier edition resolve from the
server's own archive of what it has published.

## 2026-11-29 · Several people per scene, seated or standing

The owner asked to "seat another operator in the 2nd rig, and have two standing operators near the workstation as if
they are talking together and working on the screens", and chose real people in the scene. A scene now holds several
people (`people`, scene format `synergon-room/2`), each seated at a station or standing on the floor at a spot and
heading, with aims: look at a screen, a part or another person; point at one. Commands address a person by id
(`person.add`, `person.set`, `person.remove`, `person.options`, `person.measure`), each person has its own undo, and
stored scenes, project folders and project files of the older format are migrated on read. A standing solver
(`viewer/src/person/standing.ts`) poses standing people from the package's relaxed stand in dof space, the same for the
page and the server, so a standing person's eye is measured too. The demo starts with four, all light-toned by the
owner's choice: two seated operators and two people standing at the operator desk, one pointing at its left big screen,
both looking at it. Found on the way: every person in a page shared one table of eye uniforms (each eye took the
last-built tone's iris and the last-posed person's lids), and the room had never set the person's own soft key of
REVIEW-11; both fixed. An independent designer reviewed three rounds: at working distance the standing pair reaches L4−
in daylight and Operator B passes in both lights; the lighting view (trouser banding, red skin near the desk) and close
views of the women (hair shell, pout, the small operator's inner fingers: the shared package) still block. Orbiting with
four people and all screens: daylight p95 16.8 ms; the lighting view p95 33.4 ms against 16.8 with one person, mostly
the garments' material under many lights (levers measured, a look decision for the owner). Cold startup: the first
operator is seated in 2.01 s (1.94–1.96 s on main), all four drawn at 4.07 s.
[Several people in a scene](50-implementation/several-people.md).

## 2026-11-29 · The demo's people pass in its lighting view, at full frame rate

The demo opens in the lighting view, where the four people had failed both the designer and the frame-rate target. While
the view moves, the people now draw a quicker look (shadows from a few taps instead of the soft-shadow search, no light
from the screens' rectangular lights); a still view, pictures and checks draw the whole look. Orbiting the demo with four
people and nine live screens in the lighting view: 45–53 fps, p95 33.4 ms → 56.9–57.9 fps, p95 16.8 ms (as with one
person on main). In the room the garments use a standard material without sheen (its streaks across the trousers under
the overhead spot lights), and in the lighting view the garments' folds are flattened to a third and the skin's red wrap
and back-scatter damped (red cheeks, necks and ears under eight spot lights). Fifth design review: all four pass at
working distance in the lighting view (L4−); close views stay open (the women's hair shell and mouth, the small
operator's inner fingers). [Several people](50-implementation/several-people.md#the-visual-review).

## 2026-11-29 · One light whether the view moves or not; the people's weird shadows found

The owner: "when i zoom or pan, the lighting changes and then goes back (on the people) ... some of the shadows look a bit
weird". The change was the people's quicker look while the camera moved (no screen light, four-tap shadows), switched back
160 ms after it stopped: removed; a check now holds a moving camera's picture equal to the still one in both lights. The
weird shadows had two causes: in the room the people's soft-shadow filter ran with a 1 m frustum instead of the key
light's (a 4 cm bias, discs ten times too wide, a receiver slope constant per triangle: faceted, stepped edges), and it
also filtered the desk lamps' perspective shadows. Now it works in the key's fitted frustum (4 mm texels instead of 7.8)
and lamps' shadows are filtered as on the rig. The frame rate came from a constant cheaper look for everything: the
screens' area lights exact only within 1.25 diagonals and a widened sphere light farther away, spot lights only where they
reach, no key filter on cloth turned away from the key. The lighting view's ceiling downlights share one shadow (floors
and assets; the rigs and the people's feet no longer float). Orbiting the demo with four people and nine live screens in
the lighting view: 57.4–58.1 fps, p95 16.8 ms; zoomed in on the standing pair 55.9–57.2 fps, p95 16.8 ms. An independent
designer found the reported faults in none of 52 pictures, still or moving, and no change at the moment the view settles;
to be confirmed on the public site after the release. [The light in the 3D view](50-implementation/lighting.md).


## 2026-11-29 · Released: one light whether the view moves or not

Release 420e211 on the public site. A frame strip across a drag and its stop on a fresh demo, from the default view and
zoomed in on the standing pair: the moving frames keep the still frame's mean colour within 0.2 levels and the frame after
the stop equals the still frame on the people (the only settled difference was a selection the test's click made).

## 2026-11-29 · Firefox: the garments drawn inside out; a screen lit its own housing

The owner, in Zen (Firefox) after release 420e211: "shadows still weird": dark blotches and faceted patches on the
standing pair's shirts, collars and caps, the shirts almost see-through; Chrome and Safari were clean. Bisected in
headless Firefox on the Mac's GPU, switching one thing off at a time: not the shadows, not any light, not the garments' own
maps, but their tiling weave detail, which sampled pure black. Firefox on a Mac offers neither ETC2 nor ASTC, so the
person's Basis textures become BC1 there, and WebGL refuses a BC1 level that is not whole 4 × 4 blocks: the two shared
weave maps were 1024 × 1011 and 1024 × 1026 texels (178 refused uploads per page), and a black normal map turns the
shading normal inside out. Fixed in the package: the packer makes every texture whole blocks at both parts' largest level
and refuses anything else (`pack.ts --shared-maps` re-encoded the two maps: 1024 × 1008 and 1024 × 1024); scenes pinned to
an earlier build get such a texture transcoded to plain RGBA instead. Guards: the manikin check (every KTX2 in whole
blocks) and `tools/room-browsers-check.ts` in `bun run check` (Chrome, Chrome offered only Firefox's texture formats, and
Firefox and WebKit when Playwright's builds are installed); it failed before the fix with 48.8 % of the picture wrong, now
no block is off by more than 1. Playwright 1.57.0 is now a development dependency.

The owner, in Safari: "weirdness at the edges of the monitors": a bright strip down each side of a station monitor's
curved back. Its own screen light did it, in every browser and since the screens had lights (also in a build of 1b43092):
the light is a flat rectangle at the middle of the curve's depth, and the curve's edges and the housing behind them stood
up to 4 cm in front of it. An area light now lights nothing within 6 cm in front of it inside its outline
(`[area] own_depth`, `own_margin`), in its near field only. The second design review found an arc down the same
monitor backs: the hard switch to the far field's sphere light of 420e211 (gone with every area light exact); the far
field now fades in between 1.0 and 1.25 diagonals (`far_blend`). Third design review (44 pictures, Firefox, Chrome and
WebKit side by side, eleven cameras, still and moving, both lights): pass, the three identical. Chrome's and WebKit's pictures change only there and in the
weave's threads; orbiting the demo, alternated with the release on the same machine, is unchanged (56.7–59.6 fps against
57.0–59.7, p95 16.8 ms). [The light in the 3D
view](50-implementation/lighting.md#firefox-the-inside-out-garments).

## 2026-11-29 · Released: the same people and monitors in Firefox, Chrome and Safari

Release 6809aab on the public site. A fresh demo at the standing pair, headless on this Mac's GPU: Firefox and the Safari
engine draw the same picture (0.8 % of pixels differ by more than 8 levels, the moving live screens); before the fix the
browser check found 48.8 % of Firefox's blocks wrong.

## 2026-11-30 · Windows: the people took minutes to appear

A Claude session on a Windows 11 PC found why the demo stayed on "Seating the operator" for minutes in Chrome and Zen and
for ever in Firefox: Direct3D's shader compiler on the people's and the room's long shaders, built twice, and Firefox's
geometry workers losing their script. Six changes, none visible in the picture: the area lights as a real loop, one call
of the contact's flattening, the joint indices as floats, the people's shaders built for the lights of their first frame,
the workers' script kept (and a status line when a person takes longer than 90 s), each material wrapped once. Measured
there with the first four: all four people placed in 15 s instead of 143. On this Mac the load is as fast as before in
Chrome, Firefox and WebKit, with fewer shader programs, and the pictures differ by at most one level. [Several people:
loading on Windows](50-implementation/several-people.md#loading-on-windows).

## 2026-11-30 · Released: the Windows load fixes

Release 36e32fa on the public site (the deploy's first attempt stopped before uploading: its packaging self-test lost one
request as its test page closed; the step passed twice on its own and the second deploy passed). One fresh demo, opened
headless on this Mac in Chrome, Firefox and WebKit: all four people placed and drawn alike in the three. From here a cold
load is bound by the download (about 2.4 MB/s; 13–42 s in Chrome, 41 s in Firefox, 56 s in WebKit with the live screens'
outside content blocked), so these runs say nothing about Windows' shader time; the Windows session's cold-profile loads
do. With the models' textures blocked by mistake (a test that blocked too much), the new status line came up after 90 s as intended.

## 2026-11-30 · The cabling layer, and Leitbild screens that kept stopping during demos

**Demos.** The owner's live Leitbild screens stopped during demos with "Too many new shared screens from this address" or
"All shared screens are in use": Leitbild allows 30 new scenario runs an hour per address and 6 loaded at once, and every
*Open demo*, *Restart* and live check from one network started a new run. Synergon now keeps a browser's demo run when the
demo is opened again ([live screen content](50-implementation/live-screen-content.md#simulations));
Leitbild's limits are raised to 300 an hour and 10 loaded, settable on its server without a release, on a Leitbild branch
for the owner to deploy (10, not 20: its world service has 1 GB on a 2-core host shared with Synergon, and no per-run
memory figure exists).

**Cabling layer.** The first information layer, planned by a team of five agents (data model, standards, routing, agents
and viewer), cut by an independent review of three (simplicity, code fit, a cabling engineer), then built: ports on the
assets as `D_` datums with a port table, three equipment assets (floor box, distribution board, equipment rack) hidden
until a viewer's *Cabling* switch is on, a scene block with the raised floor, trays and cables, and everything else worked
out (routes, lengths with slack, tray fill, circuit loads, problems). Agents use `layer.list`, `layer.connect` and
`layer.set`; the guide, the MCP instructions and the operating Skill (v5) describe them, and a new test keeps every scene
command named in the guide and the Skill (it found `room.set`, `scene.reset`, `history.list` and the assessment commands
missing). The demo comes cabled: 24 cables, two trays 2 % and 4 % full, and one deliberate problem, an 8.8 m HDMI cord,
which HDBaseT fixes. The review moved the ports from a file beside the assets into the releases (a side file never reaches
the public server or a transferred project) and cut graph search, voltage drop and a cable card from the first step.
[Cabling layer](50-implementation/cabling-layer.md), [D-63](20-decisions/decision-log.md#d-63).


## 2026-11-30 · Released: the cabling layer

Release 7666538 on the public site (the first attempt stopped before uploading: the build redrew two rig pictures whose
captions carry the rig model's checksum, which the new port datums changed; they were committed and the second deploy
passed its full check and live verification). On the public site: `/llms.txt` and `/api/commands` have the `layer.*`
commands; a fresh demo has 24 cables, trays 2 % and 4 % full and the one deliberate problem (W011); `layer_set` over the
public MCP endpoint turned W011 into HDBaseT, routed in the data tray at 13.6 m, with no problems left; opening the demo
again kept its Leitbild run key; a headless browser opened the scene with `#layers=cabling` with the switch on, the
equipment, trays, cables and legend drawn, and no page errors (outside apps blocked, so it started no Leitbild run).
Leitbild's raised limits wait on its branch `synergon-demo-limits` for the owner's deploy.

## 2026-11-30 · Cables under the rigs, steady floor-box lids, no ceiling-light discs

The owner's review of the released layer: in 3D the cables were drawn over the rigs, the rack and the people (the
see-through pass ignored depth for everything), long cords lay across the room, and the floor boxes' lids flickered. Now,
with a raised floor, cords drop through the floor box or a grommet, run in the void and come up under the device; while
the layer is on the floor is drawn translucent (opacity 0.55, runtime-lighting.toml), so everything under it shows dimmed
through it and the assets and people cover what lies behind them; the lid stands 2 mm proud of the floor. The demo's
too-long HDMI cord is now 9.1 m (it runs under the floor). At the owner's request the ceiling lights' discs are no longer
drawn; their light is. [Cabling layer](50-implementation/cabling-layer.md).

## 2026-11-30 · Released: cables under the floor, and their colours on a slow page

Release 4db479b put the cords under the raised floor, the translucent floor, the lids off the floor plane and the ceiling
lights without discs on the public site; a fresh demo there had all 12 cords under the floor and the one problem (W011,
9.1 m). Its 3D picture drew every cable grey: the 3D view read the cable colours from the page's style sheet when it
started, before a real network had delivered the sheet (locally it always had). Release c0f09e1 reads them once the sheet
has them; on the public site the cables now show orange, blue and pink. Its deploy needed a second run: the packaging
self-test's known transient 502 on `/seen` stopped the first before anything was uploaded.

## 2026-12-01 · Released: Leitbild's limits for demonstrations

At the owner's request Leitbild 642cc33bd went to production (a fast-forward of its `main`, on the release it ran,
55c6f5001): at most 10 loaded screen runs (was 6) and 300 new ones an hour per address (was 30), both settable in
`world.env`. The first deploy stopped in validation on a flaky agents test (it passes alone); the second deployed and
verified leitbild.app. A fresh Synergon demo on the public site then showed all five desk screens live. Measured on the
host: the world service used 127 MB idle, 656 MB with one run and 781 MB with two (peak 987 MB) against its 1 GB cap;
memory stays high after runs unload. So about two or three runs fit at once today, whatever the count limit says; raising
the service's memory cap, or lowering the count in `world.env`, is the owner's decision
([live screen content](50-implementation/live-screen-content.md)).

## 2026-12-01 · Leitbild's world service gets 2 GB, so ten demo runs fit

At the owner's request (after the measurement above) Leitbild 858af72e5 raised its world service's memory cap from 1 GB
to 2 GB, through its own deploy with `--install` (the server's service files and platform settings were first compared
with the repository: identical, so the install changed only this). The host has 3.8 GB; with the service idle it had
about 2.6 GB available, and Leitbild's other services use under 200 MB. After the restart: cap 2 GB, all four services
active, leitbild.app and Synergon healthy, and a fresh public demo's five desk screens live again (the service at 630 MB
with that run, no memory kills). At about 125 MB a further run, ten runs now fit.

## 2026-12-01 · Viewing check: the first step of the assessment framework (built, not released)

After three review rounds of the assessment framework the owner asked for the build
([D-64](20-decisions/decision-log.md#d-64)). Built on the branch `assess-step1`, in two parts. The server side: one
scene command, `assessment.check`, five draft check pages under `85-standards/checks/`, measures with flip distances,
eyes by sitting eye height, public caps, a golden test that holds the older screening to its answers. The viewer
side: the section "Viewing check (model only)" at the top of the Assessment tab, above the screening, and a card per
finding with a figure drawn like a sheet of an engineering drawing (zone from the target, checked eyes, sight line,
detail, list of eyes, title block), built with DOM calls from the reply's data.

On the demo room: 14 findings at 2 seats, 2 outside in the model. Both are the main monitor's vertical angle: the
centre of the picture is 54 mm above the relaxed eye of a woman at the 5th percentile of sitting eye height (+3.5°
against a limit of 0°), and within the model's ±49 mm for her upright eye. The wall display is 25.6° to 25.8° off its
centre line for both seats, inside the 30° limit by 264 to 279 mm of sideways seat movement.

The release adds and never changes: no stored format, asset or existing command differs. Not built: adjustment
through the seat's and monitor's ranges, see-over, comparison, saved runs, reach. Checks: C-94
to C-98 ([checks](40-method/checks.md#the-viewing-check-2026-12-01)). Page: [viewing check](50-implementation/assessment.md).

## 2026-12-01 · Viewing check: the finding drawn in the room (built, not released)

The owner asked for cones, angles and geometry in the 3D view. The selected finding is now drawn in the room itself,
from the figure's own numbers: the zone from the target (the horizontal plane and the cone at the limit angle for a
vertical angle, a vertical-sided wedge for an angle in plan, a patch of a sphere for a distance), the limit as solid
lines and the preferred band dashed, the checked eyes as the figure's marks, the sight line, the angle as an arc, the
value with its limit on a plate and the distance to the nearest limit. Lines are unlit and of a fixed width; what
stands behind furniture is drawn again fainter and dashed; the room turns a little paler behind the drawing. A mark of
an eye can be chosen in the 3D view. The plan shows the wedge, its eyes and labels. With no finding selected the room
shows the checked eyes of every seat. The camera frames the finding beside its card, and the card can be made small.
Saved pictures carry the marks, the labels and a stamp.

A test holds the picture to the number: the zone as a shape in the room places every checked eye of the demo as its
word says, every drawn limit lies on that shape, and the arc's angle is the value (C-99, C-100,
[checks](40-method/checks.md#the-viewing-check-2026-12-01)). The 3D drawing is a module of its own, loaded when first
wanted. Page: [viewing check, in the room](50-implementation/assessment.md#in-the-room).

## 2026-12-01 · Viewing check: the review's findings fixed (built, not released)

**13:35** — A review of the server, the shared code and the release found one thing that had to be fixed before a
release and seven smaller ones. Fixed on branch `assess-step1`, each with a test that failed before:

- **Ids out of the sentences.** An instance or a person can be given any id, and the id stood in `text`: a display named
  "compliant-…" made the reply say so. The sentences now name things by handles the server makes (`seat 1`,
  `display 2`, `placed person 1`, `desk 1`); the reply's new `handles` gives the id of each. Ids stay in the data. The
  figure and the marks in the room name the seated person by the same handle. The release self-test adds a display with
  such an id.
- **Busy for everybody.** Every call with other checks on the same scene counted ten solves that never ran, so one
  visitor could use up the minute. The solved eyes are now kept per scene and seat and only a new seat counts; each
  visitor also has an allowance of 80 solves a minute beside the 240 for all.
- **A number that reads as its word.** A value just past a limit was printed as the limit beside "outside". It now
  carries one or two more decimals, by one function for the sentence, the figure and the room.
- **Smaller:** limiting eye heights for a vertical angle only; the horizontal-angle page keeps the source's
  "perpendicular" and says why the forward axis is used; the vertical-angle page says the main display is checked by
  default; the check pages are read once for a server; a test ties the solves counted per seat to the named eyes.
- **Left as a known limit:** the model range of a horizontal angle also counts the seat's vertical records.

Pages: [viewing check](50-implementation/assessment.md), [remote commands](80-reference/remote-commands.md#viewing-check),
[checks](40-method/checks.md#the-viewing-check-2026-12-01).

## 2026-12-01 · Viewing check: the viewer's review fixed (built, not released)

A review of the viewer found three things to fix before a release and a list of smaller ones. Fixed on branch
`assess-step1`, with a test or a browser step for each where one could be written:

- **The room camera after a finding.** One asset shown alone while a finding was open threw the camera off the asset
  and left the room camera on the finding; a finding opened while the camera still glided back lost the way back. The
  camera of before the first finding is now data: it is given back by a glide, at once, or into the camera kept for
  the room, whichever the view then needs, and a glide's end counts as where the camera stands. A camera the person
  moved is left alone. *Fit* and a restored view stop a running glide.
- **The card** lay over the view tools and the notices. It now lies under the notices and ends above the tools.
- **Three words in the summary.** An eye too close to call was drawn and named like an eye with no check outside. Each
  eye now carries its worst word of three, by the figure's own marks.
- **Smaller:** a word the page does not know gets a mark of its own; the figure is a group with rows 24 px high; the
  focus stays on a mark chosen by keyboard, and Escape closes the card from a mark and from its row; the panel tells
  the room in one place and only on a change; a reply of another schema or form gives one sentence; a ratio with two
  ends and an upper end alone are labelled rightly, by one function for a band's end; a placed person's handle is
  looked up by id; in a narrow panel the figure keeps its size; the stamp keeps clear of a card and of the view tools;
  the 3D layer is asked for again after a failed load; a test holds the two pieces of three.js's shader that the
  reference axis replaces; the standing person's half width for the camera is a parameter record; dead code removed.
- **Left for later** and listed on the page: the curved screen's bow and the screen's tilt in the figure, one shell
  for all eyes of a distance to a display, the far-inside card's headline, internal names shown to the reader.

Pages: [viewing check](50-implementation/assessment.md#in-the-viewer), [checks](40-method/checks.md#the-viewing-check-2026-12-01)
(C-99, C-100).

## 2026-12-01 · Released: the viewing check, with its drawing in the room

Release 7e50167 put the viewing check on the public site: the command `assessment.check`, the five draft check pages,
its section in the Assessment tab, the figure of a finding, and the finding drawn in the 3D view and the plan (zone from
the target, the checked eyes, the sight line, the angle as an arc with its value and limit). Before the release two
independent reviews were fixed (handles instead of ids in the server's sentences, an allowance per visitor, the room
camera after a finding, the card under the notices). The deploy's dry run and its checks passed in a clean checkout.
Looked at on the public site in a headless browser: the shared Control room gives 7 findings at 1 seat, 3 of them
outside in the model; a finding opens its card and its drawing in the room, with no page error. With one seat the wall
display's check takes the source's variant for individual viewers (at most 10°), by default rule, not by a person; the
seat stands 25.8° off the display's centre line there.

Pages: [viewing check](50-implementation/assessment.md), [remote commands](80-reference/remote-commands.md#viewing-check).

## 2026-12-01 · Viewing check: its five guidelines read in Rev. 4

The owner allowed the download of the free standards and saved NUREG-0700 Rev. 4 by hand (its site refuses programs).
The five guidelines behind the draft checks were read in it: 11.3.1.2-1 and -2 on printed page 11-25, 11.3.1.2-3 on
11-26, 12.1.1.3.1-2 and -3 on 12-12. Every number, the strength word "should" and the place of each number (guideline
or additional information) are as the pages had them from Rev. 3; nothing in a check changed. The pages and the
server's sentences now say "read in Rev. 4" with the Rev. 4 page; the two group-view pages no longer say that Rev. 4
was not confirmed. The checks stay drafts, not accepted by a person. Of the batch, two further documents were saved by
a program (NASA-STD-3001 Vol. 2 Rev. F, FAA HF-STD-001B); four wait for a save by hand.

Pages: [viewing check](50-implementation/assessment.md), the [check pages](85-standards/checks/nureg0700r4.11.3.1.2-1.md).

## 2026-12-01 · Released: the checks read in Rev. 4

Release f0d7887 put the corrected check pages on the public site. The viewing check of the shared Control room there
names Rev. 4's pages in every finding ("read in Rev. 4, p. 11-25", "11-26", "12-12") and no longer Rev. 3. The dry run
and the deploy's own checks passed in a clean checkout.

## 2026-12-01 · Control-room demo: built on the branch `control-room`, not released

**The request.** The owner asked for the default demo to become "a credible demo of a future nuclear control room": a
room with a more interesting geometry and a large central entrance, a large wall display at the head of the room, a
central supervisor desk with a flat, tilted display, two of the custom workstations at 2 and 10 o'clock from it, and two
rigs behind it to the right at 4 o'clock, facing forward; first a layout drawing, then the build
([verbatim](10-request/original-request.md#2026-12-01-the-control-room-demo)).

**The drawing and the approval.** The coordinator drew the layout to scale (13.2 × 12.2 m, eight walls) with the
proposal beside it, including a plan-view estimate of who sees how much of the wall display. The owner answered
"Approve, build it".

**What was built.**

- **Rooms of any outline:** a room may carry an outline of 3 to 32 corners, a door or window on a named wall, and no
  window. The plan, the 3D view, the room panel, `room.set` and the door clearance follow it. The scene format is
  unchanged ([D-65](20-decisions/decision-log.md#d-65)).
- **Three concept assets,** without photographs, every size invented or assumed: the video wall (7.2 × 2.0 m, with a
  new built-in plant-overview picture), the supervisor desk (a sit-stand console with a tilted display in its top) and
  the task chair (a new kind of asset, furniture). A spec's own material may now name a built-in screen picture
  ([D-68](20-decisions/decision-log.md#d-68)).
- **The demo:** *Open demo*, `demo.open` and the template `demo` make the control room, laid out by the supervisor's
  clock, with six people and cabling (37 cables, six trays, one deliberate problem: the HDMI cord `W016`, 8.5 m against
  5 m). The former demo stays as the template `small`, and the feature tests and the five older browser checks stay on
  it ([D-66](20-decisions/decision-log.md#d-66)).
- **A fault found and fixed:** two operator desks asked the lighting view for 17 texture units where a GPU gives 16;
  now only the first two lamps of a scene cast a shadow of their own ([F-35](60-lessons/failures-and-fixes.md#f-35)).

**By whom.** The coordinator (the room outline, the demo, its tests and its browser check), three builder agents (one
asset each, from one common brief) and one agent for the wiki.

**Not built.** Nobody sits at a desk: a seated person is tied to Rig B's own seat and controls, and a second binding
for the task chair is a piece of work of its own, so the supervisor and the desk operator stand
([D-67](20-decisions/decision-log.md#d-67)). No outline editor in the room panel. No live content on the supervisor
desk's tilted display. No independent review of the three assets. Not released: the public site still shows the small
room as its demo until the owner says so.

**Checks.** New: `server/room-shape.test.ts` (12 tests), `server/control-room.test.ts` (10 tests), one generator test,
and the browser check `tools/room-control-room-check.ts` (C-101 to C-104). The three builders reported 0 failures and 0
warnings for their assets. The coordinator's final run on the branch, with nothing else
running: `bun run dist` passed its self-test and `bun run check` ended with 0 failures and 1 warning (13 rig parameters
read by nothing, as before) in 509 s (*tested*, this Mac, 2026-12-01). On the way to it: two test set-ups that load the
asset library got a longer time limit (three more assets make the load about 2 s longer); the release self-test now widens
the demo room instead of narrowing it to 9 m, which the new room refuses because people would be left outside its walls;
the room-shape tests lie in `server/` so that the full check runs them. A first run with other builds going on at the same
time failed two steps of the live-content check (one of them the known intermittent "Save picture" step); alone, the
check passed.

Pages: [the control-room demo](50-implementation/control-room-demo.md),
[scene editor](50-implementation/room-layout.md#rooms-of-any-outline),
[checks](40-method/checks.md#the-control-room-demo-and-rooms-of-any-outline-2026-12-01),
[next steps](90-next/next-steps.md).

## 2026-12-01 · Released: the control-room demo

The owner saw the result and said "Yes, release it". Release cf973ce put the control-room demo, rooms of any outline and
the three concept assets on the public site. The work was committed, put on top of `main` and pushed there.

The dry run passed at its third attempt. Twice the full check failed inside the long run in a step that saves a picture
(once in the live-content check, once in the workspace-tools check) while this Mac was in use for other things; each of
those checks passed on its own, three times out of three for the first. The workspace-tools check now waits up to 20 s
for its saved file instead of 6 s. The third run passed with 0 failures and 1 warning (as before) in 496 s. Why the
picture steps fail under load is *not established*.

The deploy's own checks passed. Then, as a visitor does (*tested*, headless Chromium, once): `demo.open` on the public
site gives the room of eight walls, 13.2 × 12.2 × 4 m, no window, the door on wall 0; the video wall, the supervisor
desk, the two operator desks, the two stations and the three chairs; six people, drawn 3.3 s after the page opened; the
scenario's map across the whole wall display. One message on the page: a picture address of a camera feed did not
resolve (an outside address, not Synergon's).

Not changed by a release: the scene stored on the public site as "Examples / Control room" is still the small room.
Still open: a person seated in the task chair (a session was started for it the same day), an outline editor in the
room panel, an independent review of the three assets.

Pages: [the control-room demo](50-implementation/control-room-demo.md), [deployment](50-implementation/deployment.md).

## 2026-12-01 · A person seated in the task chair: built on the branch `seat-at-desks`, not released

The step the control-room demo left open ([D-67](20-decisions/decision-log.md#d-67)). A side session of the
coordinator built it in a worktree of its own, cut from the released commit 76bbd6b.

**Built.** A second binding for a plain chair (`viewer/src/person/chair-binding.ts`) beside the rig's, which is
unchanged: back on the backrest by the rig's seat rule, feet on the floor, hands at the keyboard of the desk the chair
stands at, on the armrests, in the lap, or resting on, pointing at or touching a part of another asset. The scene
around a chair is resolved in one place for the server and the page (`shared/room-sit.ts`). A person in a chair has
`sit: {release, aims}` beside `seat`; the chair's release carries no person package. `person.add`, `person.set`,
`person.options` and `person.measure` take a chair; the panel has controls for a person in a chair; the viewing check
takes an occupied chair as a seat with the desk's screens as its own displays. The task chair's seat is 0.437 m deep
instead of 0.49 m and it carries a cushion compression record and its cushion line measured on the mesh
([D-69](20-decisions/decision-log.md#d-69)).

**The demo.** Seven people: the supervisor seated at the supervisor desk (now 0.04 m above its lowest), Operator C at
operator desk B, a new Operator D at operator desk A; the two rig operators and the two standing people as before.

**Checked.** `bun run check` and `bun run dist` passed on the branch. New: 8 unit tests of the binding, 3 new and 4
changed tests of the demo, the demo's browser check extended to the seated people
([C-105 to C-107](40-method/checks.md#a-person-seated-in-a-task-chair-2026-12-01)). The viewing check on the demo:
32 findings at 5 seats, 9 outside.

**Reviewed.** Two rounds by an independent reviewer shown pictures only, the rig's seated operator as the benchmark:
pass for all three seated people in both lights, both rounds. Left open by the second round: the keyboard hands are
one stiff pose used five times, and small dark notches show at the shirt tail on the seat.

**A dead end.** Resting the operators' hands on the worktop in front of the keyboard, to shorten their reach: with the
palm on the surface the wrists sank up to 16 mm into the worktop. Dropped; the operators reach the keyboard with their
forearms laid over the desk.

**Not done.** No release, no push: the owner decides. A forward lean for a far reach; the frame cost of seven people.

Pages: [a person seated in a task chair](50-implementation/seated-in-a-chair.md),
[the control-room demo](50-implementation/control-room-demo.md), [several people](50-implementation/several-people.md).

## 2026-12-01 · Released: a person seated in the task chair

The owner approved the release after reading the result, in the coordinating session and again in the session that
built it. Release **20261201T191232Z-4e99843**, the second of the day (the first was 20261201T164505Z-cf973ce, to which
`bun run deploy --rollback` switches back).

How: the two commits of the branch `seat-at-desks` (6b40276, 4e99843) on top of 76bbd6b; `bun run deploy --dry-run` in
that worktree (all checks passed, 0 failures, 1 warning: the rig's 13 parameter records read by nothing; 518 s); pushed
to `origin/main`; `bun run deploy --prepared` (15 s; every live check passed, nothing rolled back).

Then, as a visitor does (*tested*, headless Chromium, once): the site answers revision 4e99843. `demo.open` on the public
site gives the control room with seven people: the two operators in the rigs, the supervisor seated in `chair-s`,
Operator C in `chair-b` and Operator D in `chair-a` (posture `seated`), and the two standing people; the supervisor
desk 0.04 m above its lowest, the chairs at 0.50, 0.43 and 0.48 m. All seven were drawn 5.4 s after the page opened.
The viewing check without arguments answered for 5 seats: 32 findings, 9 outside. `person.measure` gave 7.61 m from
the seated supervisor's eyes to the wall display. No message on the page.

Not changed by the release: the scene stored on the public site as "Examples / Control room" is still the small room.
Still open from the review: the stiff keyboard hands and the dark notches at the shirt tail on the seat
([a person seated in a task chair](50-implementation/seated-in-a-chair.md#the-visual-review)).

Pages: [a person seated in a task chair](50-implementation/seated-in-a-chair.md),
[the control-room demo](50-implementation/control-room-demo.md), [deployment](50-implementation/deployment.md).

## 2026-12-01 · Live screen content starts on on phones too

The owner opened the released demo on an iPhone and saw only the built-in screen pictures. That was the rule of the
live screen content feature, not a fault of the day's releases: a phone (a touch-only device with a screen under
600 CSS px on its shorter side) started with live content off. Asked whether phones should start with it on, the owner
said: "Turn on for phones".

**Changed.** Live content starts on in every browser unless that browser's own switch was set
(`viewer/src/room-content.ts` `liveStartsOn`; the phone rule `isPhone` is gone). *Settings › Live screen content* still
turns it off for one browser.

**Checked.** One unit test replaces the phone rule's. On a phone-sized, touch-only headless Chromium page (390 × 844,
the kind the old rule switched off) on a local server: the switch starts ticked and all nine screens of the demo show
their live content (*tested*, once).

**Not measured.** What the live frames cost a real phone (memory, frame rate, battery), and nothing was tried on an
iPhone itself. Not released with this entry.

Page: [live screen content](50-implementation/live-screen-content.md).

## 2026-12-01 · Released: live screen content starts on on phones

The owner: "Yes, release it". Release **20261201T205536Z-a0af5d4**, the third of the day (the one before is
20261201T191232Z-4e99843, to which `bun run deploy --rollback` switches back).

How: the commit a0af5d4 on top of a43ff2b; `bun run deploy --dry-run` (all checks passed, 0 failures, 1 warning: the
rig's 13 parameter records read by nothing; 503 s); pushed to `origin/main`; `bun run deploy --prepared` (18 s; every
live check passed, nothing rolled back).

Then on the public site, on a phone-sized, touch-only headless Chromium page (390 × 844; *tested*, once): the site
answers revision a0af5d4; the demo's seven people were drawn after 8.9 s; *Settings › Live screen content* starts
ticked; nine frames are on the page and the wall display shows the scenario's map. Three messages on the page, all
from outside addresses of a camera feed's provider that did not resolve, none from Synergon.

Not verified: a real iPhone, and what the live frames cost one.

Page: [live screen content](50-implementation/live-screen-content.md).

## 2026-12-01 · The operator desk reaches a standing height

The owner: "In the control room on prod, make the workstation on the right a stand-up station". The workstation on
the right of the shared example "Control room" is the operator desk. Its height adjustment had 5 cm of travel, so two
questions went to the owner. Answers: "Give the desk a standing range", then, shown that in the model the small
screens stand 8 cm under the large ones and those 11 cm under the canopy's spotlights, "Whole console rises"
([D-70](20-decisions/decision-log.md#d-70)).

**Built** (branch `standing-desk`, asset `operator-desk`, same edition `operator-desk@1`, new build 82d82705bb32:
11,422 triangles, 55 draw primitives, 141 numbers):

- One carriage rises 0 to 0.45 m: the desktop with what it carries and the rear wall above its base with canopy and
  large screens. Top 0.77 m to 1.22 m; canopy's upper edge 1.98 m to 2.43 m. Legs, the wall's open base, the
  equipment in it and the ports stay on the floor. Assumed; scripts pass `allowAssumed`.
- New, invented: two lifting columns of the wall, each in a fixed sleeve in the base; a top member on the base; a
  joint in the wall's side boards at the top of the base.
- The base is 10 cm deep instead of 12.5 cm (inside its range), and the foot of each small screen's post ends under
  the post.

**Reviewed** by two fresh, independent reviewers who saw only a packet of pictures and the photos:

1. **Reject.** With the wall's side boards rising whole, boards and columns hung in the air behind the desk.
2. After the base got the boards' lower lengths, the sleeves and the top member: **accept with minor fixes**, on
   three conditions. A screen post that would pass through the base's front panel as the lift starts: fixed, 9 mm
   clear over the first 8 cm by script. The raised heights in the description file: written into the carriage's
   label. A look at the lift moved in the viewer: made at the release (next entry).

The fixes after the second review were checked by the coordinator, not by a third reviewer. Left as they are: the leg
columns are plain slabs with 19 cm in the leg at full height; the joint in the side boards shows as a fine line.

**Checked:** the clearance sweep at both limits and all 64 corner poses finds nothing made worse; `bun run check`
(result with the release). **Not known, as before:** whether the real desk rises, how far, and what rises with it. In
the photos each side board looks like one piece from the floor up, so the real wall may not rise this way.

Pages: [the desk's overview](75-operator-desk/overview.md#raised-to-a-standing-height),
[questions for the site](75-operator-desk/questions-for-the-site.md).

## 2026-12-01 · Released: the operator desk at a standing height, and the example's desk raised

Released on the owner's choice of "give the desk a standing range ... release it to prod" (previous entry). Release
**20261201T225239Z-c26036a**, the fourth of the day (the one before is 20261201T205536Z-a0af5d4, to which
`bun run deploy --rollback` switches back).

How: the commit c26036a on top of 527b22a; `bun run deploy --dry-run` (all checks passed, 0 failures, 2 warnings: the
rig's 13 and the desk's 4 parameter records read by nothing; 504 s); pushed to `origin/main`;
`bun run deploy --prepared` (19 s; every live check passed, nothing rolled back). The public catalog lists the new
build `operator-desk@1#5d518426…` beside the earlier ones.

Then in the shared example "Control room" (`/workspaces/7cf0d04a-03fa-4600-8df3-47fd2b364b40`), three edits through
the scene's commands:

| Revision | Edit |
|---|---|
| 34 | the operator desk swapped to the new build (same place) |
| 35 | its lift set to 0.33 m: top at 1.10 m (an assumed adjustment; sent with `allowAssumed`) |
| 36 | a person added, standing 28 cm in front of the desk's front edge, facing it, looking at the middle small screen ("Standing operator", the median man) |

Seen on the public site (*tested*, once, in a browser): the desk stands raised with its wall, large screens and
canopy, the person stands at it with the top at about elbow height; the desk's card offers "Desk: height" among its
adjustments. A command that sets the lift without `allowAssumed` is refused with "Set allowAssumed to use
J_desk_height." In the model the standing person's eye is 0.99 m from the centre of the middle small screen.

Not checked: the viewing check does not assess standing viewers, so no viewing angles were judged for the standing
person. Undo: revisions 36, 35 and 34, newest first.


## 2026-12-02 · The demo's stations all show Leitbild

The owner: "in the synergon default model, put Leitbild screens on all stations instead of the default views". The
demo control room (`demo.open`, the `demo` template) now starts with the same Leitbild run on every flat screen of its
stations that still showed a built-in picture: operator desk B's five displays (*Unit 2 overview* and *Grid overview*
on the big screens; *Dashboard*, *Unit 1 overview*, *Unit 1 procedures* on the small ones) and the rigs' touchscreens
(*Unit 1 procedures* on Station A, *Dashboard* on Station B). Seven entries in `demo` of `server/live-apps.json`; one
run as before (13 Leitbild screens of one source).

Left as they were: the rigs' curved monitors keep Fieldwork's cameras, because a Leitbild page sends no pictures and a
curved screen shows only pages that do; the supervisor desk's display faces up at every tilt it has and is not offered
for content. Existing scenes, the shared example included, are not changed.

With 16 shows the viewer's cap of 12 live frames left the four furthest screens on a plate with the scenario's name,
so the cap is now 16 (`LIVE.maxFrames`). What it costs, measured once each in headless Chrome
([live screen content](50-implementation/live-screen-cost.md#running-cost-orbiting-and-a-still-camera)): still 60 → 57
fps, orbiting 43 → 36 fps, CPU with a still camera 51 → 119 % of one core, memory 1.2 → 2.2 GB. Seen locally
(*tested*, headless): all 16 screens report `showing` in the one run; pictures in `work/demo-leitbild/shots/`.
`server/live-content.test.ts` checks the control room's content and that the cap covers it. Updated: the demo's table
and the limits in [live screen content](50-implementation/live-screen-content.md#simulations),
[workspaces, projects and scenes](50-implementation/scenes-and-sessions.md), the agent guide.

## 2026-12-02 · Released: the demo's stations all show Leitbild

Released on the owner's "Yes, release it" (previous entry). Release **20261202T092723Z-be2081d** (the one before is
20261201T225239Z-c26036a, to which `bun run deploy --rollback` switches back).

How: the commit be2081d on top of 8db043a; `bun run deploy --dry-run` (all checks passed, 0 failures, 2 warnings: the
rig's 13 and the desk's 4 parameter records read by nothing; 495 s); pushed to `origin/main`;
`bun run deploy --prepared` (17 s; every live check passed, nothing rolled back).

Seen on the public site (*tested*, once, headless Chrome as a visitor): a new demo (`demo.open`) has 16 shows, 13 of
them in one Leitbild source; the open page held 16 frames, and after a minute every one of the 16 screens reported
`showing` (operator desk B's five, both rigs' touchscreens, desk A's five, the wall, the freestanding display and the
two Fieldwork cameras). The only page messages were the IFE homepage's own video network probes, as before. Not
checked: an iPad or a slower laptop with 16 frames.

## 2026-12-02 · A game controller steers the views

The owner asked to control Synergon's 3D views with an Xbox controller on Windows and Mac. The scene view now reads game
controllers through the browser's Gamepad interface (`viewer/src/gamepad.ts`), which reports an Xbox controller in its
standard layout in Chrome and Edge on Windows and macOS, in Firefox on Windows and in Safari on macOS; a Mac
connects Xbox One S and Series controllers by Bluetooth, and from macOS 15 by cable. The left stick moves over the floor, the right stick turns and tilts (in the
operator's eye both sticks look around), the triggers zoom, the D-pad raises or lowers the view; Y fits, LB and RB step
through the named views, X switches the operator's eye, B leaves it, the View button switches plan and 3D, and the Menu
button opens the list of controls under Settings. The floor plan pans and zooms with it too. Nothing runs while no
controller is connected, and nothing is drawn while it rests. A controller the browser does not report in the standard
layout is named in a notice, not misread. The asset render harness (`viewer/index.html`) is not released and was left
as it was.

New checks C-108 (a simulated controller on the demo scene, broken on purpose once) and C-109 (unit tests). Tested only
with a simulated controller in headless Chromium; no physical controller has been tried yet.

Pages: [scene editor](50-implementation/room-layout.md#game-controller), [checks](40-method/checks.md#the-game-controller-2026-12-02).

## 2026-12-02 · Released: the game controller

Release 408cc27 put the game controller on the public site. The release was built from a clean checkout of the merge
(its self-test and the private-file check passed); the full check had passed twice on the branch, and typecheck, the
viewer tests and the controller check (C-108) passed on the merged tree. The owner asked to deploy at once and to treat
timeouts as expected while the machine is busy, so the dry run's second full check was stopped before it ended. The
deploy's own live checks passed. Looked at on the public site in a headless browser with a simulated controller: the
connect note, the sticks moving the 3D view, RB to *Front · south*, the View button to the plan and back, the Menu
button opening the controls, no page error. No physical controller has been tried yet.

Pages: [scene editor](50-implementation/room-layout.md#game-controller).

## 2026-12-02 · No door line on selection; Use closes the floating card

The owner found the line from a selected object to the door confusing. Selecting an object no longer draws it, in the
floor plan or in 3D; the doorway clearance stays in the object's panel and the Measure tab, and a measurement chosen
there still draws its line. Pressing *Use* on a screen's floating card now closes the card once the screen is in use;
a card docked in the side panel stays and its button becomes *Done*. Tried in the demo scene: Station A selected in
both views shows only its outline; *Use* on the wall display's floating card opened the screen and the card went away,
and *Done* turned the view back.

Pages: [scene editor](50-implementation/room-layout.md), [live screen content](50-implementation/live-screen-content.md).

## 2026-12-02 · Released: no door line on selection; Use closes the floating card

Release 8b0c19f put both changes on the public site, on top of the game controller. The owner asked to deploy at once
and to ignore tests that time out while the machine is busy. The dry run's full check failed on one server test only:
it ran past its 20 s limit with the load average above 20, and it does not touch the viewer. Its other 48 parts
passed, including every browser check. The release was then built by hand from a clean checkout of the commit (the
model, the wiki images, the wiki and `dist`, whose self-test passed) and sent with `bun run deploy --prepared`. All
the deploy's live checks passed. The public site's bundle has no "to door" label left and has the new *Use* code.

One slip on the way: a first `--prepared` (release 2253150) went out after a push to `main` had been refused, because
another session had pushed a log entry in between. The same change was rebased onto that entry, pushed and deployed
again as 8b0c19f, so the public site serves a commit that is on `main`. Gate each release step on its exit code (see
the memory on releases).

Pages: [scene editor](50-implementation/room-layout.md), [live screen content](50-implementation/live-screen-content.md).

## 2026-12-02 · A brighter demo: lighter fabrics, edges, upholstery and platforms; more fill in the lighting view

The owner, with a picture of the demo: "a lot of the things in synergon are now too dark", asking for slightly brighter
fabric on the chairs and the sides of the control station, a lighter pedestal for the rig, and more light if needed,
"to make it look clearer to identify things in a demo".

The demo opens in the lighting view, whose fill was set for the small room; the control room is larger, higher and
gets less ceiling light per square metre. Changed ([D-71](20-decisions/decision-log.md#d-71)):

- The task chair's fabric, shells and armrest pads, the operator desk's end screens and the supervisor desk's modesty
  panel (one navy-blue fabric, `#1d2742` → `#4a5c80`), both desks' anthracite edges and frames, the rig's upholstery and
  deck lighter; the rig's plinth a dark grey material of its own instead of the black plastic. New builds of the four
  assets, same editions.
- In the lighting view the sky and environment fill 2.5 times as strong and the ceiling lights a third brighter. These
  numbers, and daylight's, now live in `assets/manikin/params/runtime-lighting.toml` instead of the code; daylight is
  unchanged.

Chosen by eye from headless pictures of the demo (overview, two close views, eye height at desk B, daylight too), first
changed live in the page, then from the real build; before and after are on
[the light in the 3D view](50-implementation/lighting.md#brighter-for-demos-2026-12-02). Not reviewed by the independent
designer. The people's dark clothes are unchanged. Scenes saved before keep the old colours until their objects are
swapped to the new builds; the light changes everywhere.

Pages: [the light in the 3D view](50-implementation/lighting.md), [asset contract](40-method/asset-contract.md#7-materials-palette),
[decision log](20-decisions/decision-log.md#d-71).


## 2026-12-02 · Released: the brighter demo

The owner: "when finished, deploy ... timeouts can be expected and should be ignored. deploy asap". Release
**20261202T102155Z-aed5dd0** (the one before is 20261202T101634Z-8b0c19f, to which `bun run deploy --rollback` switches
back).

How: the full check ran twice on this commit's change (once alone, once as the deploy's dry run with `CI=1`'s longer
browser timeouts, the machine heavily loaded). Everything passed both times except three server tests that ran out of
time under the load (`room-person-controls` 20 s, `assess-check`, the public report budget); run alone they pass, 19 of
19. The dry run therefore refused, and its build steps were run by hand from the clean commit (build, documentation
images, wiki, `bun run dist`, whose own check passed), with `SYNERGON_DEMO_CONTENT=off`: with the demo's live screens on,
a third-party web page on one of them probes CDN hosts that do not exist in DNS, and the console error fails the check.
Then rebased on 8b0c19f (released meanwhile by another session; type check and 175 unit tests passed), pushed to
`origin/main`, `bun run deploy --prepared` (17 s, every live check passed).

Seen on the public site (*tested*, headless Chromium, once): "Open demo" gives a scene whose rigs, desks and chairs are
the new builds, in the lighting view, with the lighter fabrics, edges and platforms. The shared example "Control room"
(`/workspaces/7cf0d04a-03fa-4600-8df3-47fd2b364b40`, revision 36) still has its stations and desk on the earlier builds:
it shows the brighter light but the old colours until those objects are swapped.

## 2026-12-02 · The shared example "Control room" on the new builds

The owner: "Yes, swap them". In the shared example "Control room"
(`/workspaces/7cf0d04a-03fa-4600-8df3-47fd2b364b40`), four edits through the scene's commands (`instances.swap`):

| Revision | Edit |
|---|---|
| 37 | Station A swapped to the current build of `rig-b@1` (same place) |
| 38 | Station B, the same |
| 39 | Station C, the same |
| 40 | the operator desk swapped to the current build of `operator-desk@1`; its lift kept at 0.33 m |

Seen on the public site (*tested*, headless Chromium, once): the three rigs with the grey platform, the desk with the
lighter end screens and still raised, the seated operator at Station A and the standing operator at the desk; no page
error. Each edit can be undone by its revision.

## 2026-12-02 · Phones start with live screen content off again; a crash guard

The owner: "synergon is tripping up on my iphone, presumably bc of too many reloads". The cause was memory, not the
reloads: since 2026-12-01 phones started with live screen content on, and since this morning the demo frames 16 live
pages. Measured in Playwright's WebKit at an iPhone 15 Pro's screen on a local server framing the production apps (one
sample each): with live content off the demo needs about 0.7 GB in WebKit's page process and 0.6 GB in its graphics
process; with it on, 2.9 GB and 6.5 GB; one Leitbild map alone takes it to 1.5 and 1.3 GB, and at pixel ratio 1 the
16 pages still need 2.5 GB. Safari on an iPhone ends a page at about 1.5 to 2 GB and loads it again until it shows "A
problem repeatedly occurred", which is the reloading the owner saw.

**Changed.** A phone (a touch-only device whose screen is under 600 CSS px on its shorter side, the rule of before
2026-12-01) starts with live content off; its Settings hint says why. A browser's own switch still wins, so a phone
can tick it. A crash guard: while a tab shows live frames in front its session storage holds a mark, removed when the
page unloads, is hidden or drops its frames; a page that finds the mark (its predecessor in the tab was ended, as
Safari ends a page out of memory) turns this browser's switch off, and the status lines say why. So no device loops.
`viewer/src/room-content.ts` (`isPhone`, `liveStartsOn`, `liveGuard`), `viewer/src/room-frames.ts`,
`viewer/src/room-app.ts`, `viewer/src/room-workspace-tools.ts`.

**Checked.** Unit tests for the phone rule, the start and the guard. The browser check *live screen content* gained a
step (30 in all, all passed): a tab whose page process Chrome's debugger crashed while it showed live frames loads
again with the switch off and the sentence, ticking it brings the frames back, and an ordinary reload keeps them. In
WebKit at an iPhone's screen (*tested*, once): a new browser opens the demo with no live frames, the switch unticked
and the hint shown, at 0.73 GB (page) and 0.62 GB (graphics). Ending WebKit's page process was tried as well, but
the test browser cannot reload a crashed tab.

**Not verified.** An iPhone itself: neither the phone's start nor the guard after a real Safari reload. Expected
there: a phone whose switch was never set opens with the built-in pictures; one whose switch was ticked earlier ends
once more at most, and the reloaded page starts with the switch off.

Page: [live screen content](50-implementation/live-screen-content.md#phones),
[scene editor](50-implementation/room-layout.md).

## 2026-12-02 · Released: phones start with live screen content off again; a crash guard

The owner: "Yes, release it". Release **20261202T124928Z-5786958**, on top of the brighter demo (the one before is
20261202T102155Z-aed5dd0, to which `bun run deploy --rollback` switches back).

How: the commit rebased onto `origin/main` (only this log conflicted; both entries kept); `bun run deploy --dry-run`
from a clean worktree of 5786958 (every check passed; 466 s); pushed to `main`; `bun run deploy --prepared` (15 s;
all 19 live checks passed, nothing rolled back).

Then on the public site in Playwright's WebKit (*tested*, once each): the server answers revision 5786958. At an iPhone
15 Pro's screen a new browser's demo opens with no live frames, the switch unticked and the phone's hint; at 1280 × 800
the same demo frames all 16 screens, the switch ticked and the crash guard's mark set. No page errors, no crash.

Not verified: an iPhone itself.

Page: [live screen content](50-implementation/live-screen-content.md#phones).

## 2026-12-02 · A scene's people breathe, blink and move their eyes

The owner: "the avatars were built with breathing and eye movements, they seem to be gone now". They were never lost:
only the single station's viewer runs them, and the scene editor (since 2026-11-26) posed each person at a fixed
time and drew it still. Standing people had no breathing at all.

**Changed** (branch `people-alive`, not released). `viewer/src/room-people-motion.ts` moves the people who are large enough on
the screen, redraws only their part of the view, and holds everyone still in the whole-room view, in the plan, while the camera
moves and for systems set to less motion. Two faults of the motion code fixed on the way: the head's spring at long
steps and the eyes' world azimuth at the half-turn. The numbers are records in `runtime-person.toml` `[runtime]` `room_*`.

**Checked.** New browser check *people move* (`tools/room-people-motion-check.ts`, in `bun run check`). Frame pace in Chrome
and Firefox is the same with and without motion; WebKit is slower near a person (table on the page).

**Not verified:** live screens on beside moving people, an iPhone or iPad, Windows, battery use; the designer has not looked at it.

Page: [several people](50-implementation/several-people.md#the-people-move).

## 2026-12-02 · Released: a scene's people breathe, blink and move their eyes

The owner: "Yes, release it". Release **20261202T165520Z-990e4e0**, on top of the phones' start and the crash guard (the one
before is 20261202T124928Z-5786958, to which `bun run deploy --rollback` switches back).

How: `bun run deploy --dry-run` from a clean worktree of 990e4e0 (every check passed in one run, 506 s, with the new *people
move*); pushed to `main`; `bun run deploy --prepared` (67.5 s; all 19 live checks passed, nothing rolled back).

Then on the public site, read only (*tested*, headless Chromium and Firefox, 1470 × 790 at DPR 2, once each): the shared
example "Control room" from beside its standing operator. In 9 s up to 11 % (Chromium) and 8 % (Firefox) of the pixels in a
260 × 420 px part about the operator changed; with `?person_idle=0` none. Frame pace p95 17 and 18 ms, the same without motion (18 and 18 ms). No
page errors.

Not verified: live screens beside moving people (that scene had none on), an iPhone or iPad, Windows, battery use; the designer has not
looked at the motion. Safari's engine is a little slower near people (the table on the page).

Page: [several people](50-implementation/several-people.md#the-people-move).

## 2026-12-02 · Campaign: audit, adversarial review, release A built

The owner asked for a fundamental cleanup, simplification and performance campaign ([the words](10-request/original-request.md)).
Ten specialist agents audited the system section by section, with measurements and prototypes; six fresh agents then attacked the
report. They refuted several of its numbers (the "541 requests" of one opening were about 150 transfers and 368 cache hits; the
"380 MB heap" counted 353 MB of buffers twice) and cut four large ideas ([D-72](20-decisions/decision-log.md#d-72)).

**Built** (branch `campaign`, three lanes). Server: the creation limit in the store, so every door counts; the undo history bounded at
512 KB; damaged or newer files left out and counted; the library's compressed files bounded at 48 MB; the live channel compressed and
ended streams given back their place; one server per data folder and port; an asset added without a place goes to a free one. Viewer:
reconnecting through `live-connection.ts`; edits and drags that touch what they change; the credit of the people's clothes; the homepage
fetches the demo while it is read (up to 17.6 MB, once per browser and release; not on a touch screen, a slow line or with data
saving). Tools: one check at a time on the Mac, a receipt that a release asks for, no browser that outlives its tool, the automatic
switch-back asks whether the older release can read the data.

**Not done:** other views on the demo's repeated screens (item 13: it saves no frames); H14 on the host; `keepReleases` stayed 5 for
release A, since the deploy key cannot read the host's free space.

The owner, during the build: no old releases on the server and no backward compatibility from release B on ([D-73](20-decisions/decision-log.md#d-73)).

## 2026-12-02 · Released: campaign release A

Release **20261202T211902Z-1b6683d** (the one before is 20261202T165520Z-990e4e0; 5 releases are on the server).

How: a whole `bun run check` on 1b6683d (627 s, 0 failures), then `bun run deploy --dry-run` on the same files (its check 620 s, 0 failures, mains power,
no sleep); pushed to `main`; `bun run deploy --prepared` (18.5 s; all 19 live checks passed, nothing switched back). The first whole check, on 07acae4,
had one failure: the release's own page test waited for the hidden floor plan, which is no longer drawn while the 3D view is shown.
Besides the checks: two browsers on one scene after 200 edits by a third client were identical in the plan and in 3D; a page opened
afterwards differed in 5 pixels of 1.3 million, at the same places with the code from before. A first visit without compiled shaders
took as long as before (12.4 and 12.5 s before, 13.9 and 12.1 s after; release D is about that).

On the public site afterwards, read only (*tested*): `api/health` says 0 unreadable scenes and 0 scenes that miss an edition, over all stored
scenes; the live channel arrives compressed and at once through the web server (first scene after 0.12 s, the keep-alive after 15 s);
`/deploy-receipt.json`, which releases made with `--prepared` had published (server paths and commands, no key), answers 404; the shared
example opens in 3D with both people and no page error.

Not verified: a stream's 512 KB end and return on the real server, the memory test H14 on the host, phones, Windows, a visible window.

## 2026-12-02 · Campaign: release B built (not yet live)

**Server half.** Ten minutes after a start the public server makes one copy of the project folders, moves every stored scene and named
version to the current format and the current builds of its assets, and deletes each build that no stored file names. Tested with
a library like production's (56 editions, 530 scenes): archive 806 → 40 MB, start 1.1 → 0.19 s, memory after a start 346-387 → 105 MB (from the second start on).
108 of 113 scenes moved and 5 were already current; room, placements, adjustments, people, content, cables and lighting were the same in every moved one, 573 eye
points unmoved, 0 values limited. 94 runs killed in the middle ended in the same result as an uninterrupted one. The public server keeps only the live release; `--rollback` is gone.
The owner confirmed the move and the deletion by name ([D-73](20-decisions/decision-log.md#d-73)).

**People half.** One package per page for each person family (geometry, textures, shape data); each person keeps its own joints,
inverse bind matrices, materials, and shape-baked positions and normals. Whole textures come above 500 device pixels per metre, and otherwise when the page is idle. Three pairs on
mains power, other jobs running: whole browser footprint 1,824-1,833 → 1,019-1,026 MB, array buffers 353 → 100 MB, people's requests 455 → 145, all seven shown after
2.2-2.6 → 1.7-2.0 s (cold and warm); a frame and the orbit rate did not change measurably. 26 of 27 fixed views are within 1 level of the pictures from before; the plan differed in 0.003 % of
pixels in one run, where the browser itself draws the old build alike. Values of `person.measure` and the viewing check: 4,642 numbers, 0 different.

**Two faults found.** A refitted hand took the thumb of whoever was posed last (fixed, with a test). The solver's finger clamp continues from the last
solve, so little fingers open a little further with every re-pose (**open**: the fix changes the fingers by 7° and needs new reference pictures and
the designer).

**Also.** The address of the people's files leaves out the number records (`manikin/params/`), so a changed number does not make every
browser download the people again. The homepage fetches 11.4 MB ahead instead of 17.6 MB (no top halves of textures).


## 2026-12-03 · Released: campaign release B, and the first housekeeping on the public site

Release **20261202T225250Z-51fc174**, live at 00:02. `bun run deploy --dry-run` (its check 692.7 s, 61 results, 0 failures, mains power), pushed to
`main`, `bun run deploy --prepared` (19.3 s; every live check passed, nothing switched back). The five other release folders were deleted, so only the live one is on the server.

**Housekeeping**, started by the server ten minutes later: 56 builds before, **17 after** (12 current and 5 kept), 0 scenes that could not be moved, 0 adjustments
limited, 0 unreadable. The shared example "Control room" went from revision 40 to 41 on the current builds and is otherwise the same
as before (compared field by field). At 00:31 the server did not yet report `done`: by its code a scene that someone has open is moved at a later round, and 5 old builds
are still named somewhere (a page that is open keeps its scene on the old builds until it is closed). How many scenes the other, unlisted workspaces hold is not public, so it is not recorded here.

Pictures before the release: 26 of 27 fixed views within 1 level of the old code; the plan has two versions 140 pixels apart that the old
and the new code both draw (the browser's, not ours).

Not verified: a phone, Windows, a visible window, live screens on, the designer's eye.

## 2026-12-03 · Campaign: release C built (not yet live)

The single-station product is gone (server, page, commands, MCP, command line, its checks and tests, six wiki pages): 155 files, 1,645 lines
added and 11,333 removed on its branch. First its report came to scenes as `person.report` (the same numbers as the old command for the same pose, as
a table in `server/person-report.test.ts`), and the tests that guard the public server were ported; six guards were removed one at a time, and each removal made its test fail.

531 unit tests pass on the code merged with release B; 26 of 27 fixed views are within 1 level of the old code and the plan has its known two versions.
Three commits that stop reading old data (the retired room database, scene format /1, the `before-` copy) wait until the housekeeping on the public site says `done`.

## 2026-12-03 · Released: campaign release C

Release **20261202T233507Z-4416532**, live at 00:44. `bun run deploy --dry-run` (its check 663.4 s, 58 results, 0 failures, mains power), pushed to
`main`, `bun run deploy --prepared` (17.7 s; every live check passed, nothing switched back). On the public site afterwards: `person.report` answers for the shared
example, `/api/session`, `/api/doc`, `/mcp` and `/workspaces` answer 404, and the example opens in 3D without page errors.

Housekeeping of release B: at 00:33 still not `done`, with 5 old builds kept; the restart begins a new ten-minute wait. A scene that someone has open is not moved.

## 2026-12-03 · Campaign: release D built

A first visit to the 3D view: the light table, the build queue, the first look of the room and the "full look is there" signal ([D-75](20-decisions/decision-log.md#d-75),
[numbers](50-implementation/timeline-and-performance.md#a-first-visit-2026-12-03)). A fresh designer judged the pictures and vetoed one thing: the pointing man was shown with his
arms down for 3 s (the release before did it too); fixed, and the veto lifted from new pictures. A fresh reviewer proved three dead ends in the queue; fixed, each with a case
in `tools/room-programs-check.ts` that fails on the code before ([L-56](60-lessons/lessons-learned.md#l-56)).

Also: the live channel's first event says the site's release, and a page that reconnects to another one offers to load itself again. The message card moves to the lower edge once
the room is drawn. "Save picture" says that it waits for the full look.

Left as they are: about 7 s of empty chair when a link opens on a face; a ragged dark fringe under one monitor in the first look; the finger drift ([release B's entry](#2026-12-02--campaign-release-b-built-not-yet-live) has it).
Not verified: a phone, Windows, real Safari.

## 2026-12-03 · Released: campaign release D

Release **20261203T032147Z-f862ee9**, live at about 04:30. `bun run deploy --dry-run` (its check 728.9 s, 59 results, 0 failures, on battery; its temporary folder on a disk image
of its own, because the Mac had less than 5 % free and a public server refuses edits then), pushed to `main`, `bun run deploy --prepared` (14.7 s; every live check passed, nothing
switched back). Two checks before it failed and the gate refused each: the live content check looked 0.3 s after a lost graphics context, too early for programs built a few at a
time (it now waits for the view's signal, and the view no longer says "full" over the empty canvas), and a test of the release tools raced with a process that ended by itself.

On the live site afterwards: homepage and shared example open in 3D in headless Chrome without page errors, both people of the example there. The next deploy is the first that open
pages of this release will notice: they offer to reload.

Housekeeping of release B is still not `done` (someone has an old scene open), so the three commits that stop reading old data still wait.

## 2026-12-03 · Campaign: the final measurement

The code the campaign started from against release D, in pairs on the same Mac, written up with the corrections, what was not reached or tested and the owner's open decisions in
[the campaign's results](70-results/performance-campaign.md). The first run used the wrong starting commit (`5405363`); repeated against `0a719a8`.

## 2026-12-03 · Campaign: the housekeeping counted every open scene

At 06:42 the public site still said `done: false`, two hours after release D. The entries above explained it with an old scene that someone has open. That was inferred, not seen, and
the code did not support it: a round skipped **every** scene with an open page before looking at it, so one open scene that was current already was enough. On a site in use `done` could
stay false for good, and the three commits that wait for it with it.

Now an open scene is looked at without being written, and counts as open only when something of it would be moved (an older build in the scene or its Undo history, or the old scene
format). The new case in `server/housekeeping.test.ts` fails on the code before. Nothing was lost by the fault: an open scene was never written, and builds that a file names were kept.

## 2026-12-03 · Released: the housekeeping's `done`

Release **20261203T054659Z-100c3d5**, live at 06:57. Full check 716.3 s, 59 results, 0 failures, on mains; pushed to `main`, `bun run deploy --prepared` (15.5 s; every live check passed). On the live
site afterwards: homepage and shared example open in 3D in headless Chrome without page errors, both people there, full look.

From the first round (07:07) to 08:27 the site still said `done: false`, with nothing unreadable, nothing staying and 5 old builds kept. With this release that stands for an open scene that has
something to move. Whose page it is cannot be seen from outside; it is not the shared example (no open page at 08:27). Checked against a fault of our own: on copies of 60 local scenes one
round moved all of them, and a second look, also after a restart, found nothing more to move. The three commits that stop reading old data wait on `campaign-e`, rebased onto this release.

## 2026-12-03 · Campaign: release E built

At 09:48 the public site's housekeeping said `done: true`: nothing stopped, nothing unreadable, nothing staying, 4 old builds kept. That was the gate for the three commits that had waited since release B:

1. the retired room database (`rooms-v1.sqlite`) is no longer read;
2. only scene format `synergon-room/2` is read, from storage, named versions and project files;
3. no copy of the project folders is made any more, and release B's (`before-<time>/`) is deleted in the first housekeeping round, ten minutes after the start. The owner said yes to
   deleting it for good (2026-12-03).

Local data folders that still hold format /1 or the retired database do not open any more. Saved assessments never went through the old reader, so nothing changes for them.

## 2026-12-03 · Released: campaign release E, and the campaign ends

Release **20261203T085150Z-a01ec0d**, live at 10:02. Full check 735 s, 59 results, 0 failures, on battery; pushed to `main`, `bun run deploy --prepared` (17.8 s; every live check passed). The new code,
which reads only `synergon-room/2`, skipped no project or scene and found none unreadable. Homepage and shared example open in 3D in headless Chrome without page errors.

The first housekeeping round was over at 10:12: `done: true`, nothing stopped, 4 old builds kept because stored files name them. The safety copy (`before-<time>/`) is deleted by the code's
order: it is the round's first step, and an error there would have shown as `stopped`. It was not seen on the host itself, because the deploy key may not list that folder (one attempt, refused and
in the host's log).

Left for the next release: the line in `server/housekeeping.ts` that deletes `before-*` has nothing to do any more.

## 2026-12-03 · The finger drift, found and fixed (not released)

The fault left open by release B: a person at a desk had its little fingers opened a little further every time it was posed again. Reproduced on the control-room demo, joint by joint: only the
supervisor, both hands, the middle and tip joints of the little fingers, 16° open in release D's first picture and 30° and 40° after five rounds of turning the chairs and back. The entries
above say 7°; that was about one solve (8°). The earlier trial's "one finger by 40°" is the same finger: the tip joint of both little fingers of the median man, and only
in a solve with a time step of 0, as the trial's probe took it; a drawn still with that patch has 8°.

The clamp gave way to the solver's stand-in joystick, which a task chair does not have. It now works only for a hand on its way onto or off a grip ([D-76](20-decisions/decision-log.md#d-76)), and the second
solve that kept the old look is gone. Three tests fail on the code before: one of the chair binding, the chairs turned and turned back in the control-room check, everybody's skin after
moving and resting in the people-move check. 23,728 measured numbers are the same; of the pictures only the supervisor's hands differ. A fresh designer agent,
shown three unlabelled versions, passed the new one and vetoed the one after five rounds; it also said that the hands as a whole are still below the benchmark (the rig's fingers beside the joystick first).

`bun run check`: 0 failures, 748.9 s. Not pushed, not released.

Found beside it and left: the same stand-in pushes resting palms off their place (3 to 4 mm for the supervisor, up to 80 mm at a worktop without a keyboard). Details:
[the little finger](50-implementation/several-people.md#the-little-finger-that-kept-opening).

## 2026-12-03 · The finger fix merged with release E; a false 502 in the check

`main` (release E) merged into the finger fix; only the end of this log conflicted. The first full check of the merged code had one failure, `dist`: two large textures of a person "failed with 502".
The site and the finger fix had no part in it. The check's stand-in site (`tools/dist.ts`) passes the browser's abort on to the server and wrote every broken request down as a server that does not answer, also
when the browser had only left the page. A person's large textures come after the full look, so closing the scene page could cut them off. A request the browser left is not logged any more; a server that does not answer
still is 502. The new case in `tools/gate.test.ts` fails on the code before; `bun run dist` passed three times in a row without the fix too, so it was a race.

## 2026-12-03 · Released: the finger fix

Release **20261203T094523Z-4d4b72e**, live at 10:55. Full check 750.7 s, 59 results, 0 failures, on battery; pushed to `main`, `bun run deploy --prepared` (17.6 s; every live check passed). The bundle with
the solver that the live site serves has the released file's hash. The shared example opened five times in headless Chrome without page errors. The first visit, about half a minute after the deploy,
still showed "Placing people (0 of 2)" after 12 s; in the four after it both people were complete, in the three timed ones after 1.9 to 5.9 s. The cause of the slow one was not found.

Not looked at on the live site: the supervisor's hands themselves. The shared example has nobody in a task chair, and a demo scene would have been stored on the server. The control-room check of the
full check covers them on the same code.

## 2026-12-03 · Live screens that overlap

The owner, with a screenshot of operator desk A: the wall display's content was "clipping the workstation screens even though the wall screen should be behind", with the request to fix it and to find the root
cause so that it does not happen again. Reproduced on the demo with plain-coloured pages (from the desk's side, the red wall page filled both large screens of desk A wherever the two overlapped).

Cause: the pages lie under the 3D canvas and were stacked as they had been added, not by depth ([F-36](60-lessons/failures-and-fixes.md#f-36), [L-58](60-lessons/lessons-learned.md#l-58)). They are now stacked as the
screens stand in the room, on every render. New browser check [C-116](40-method/checks.md#live-screens-that-overlap-2026-12-03) and five unit tests; the check fails with either part of the fix taken out. The older live content check passes (its two assertions that
no frame has a z-index now say: none above the canvas).

In Playwright's Firefox one view of desk A was right. In Playwright's WebKit the stacking was right too, but its pictures show the pages skewed off their screens, the same with and without this change. The skew
looks like WebKit's screenshots leaving out the perspective part; real Safari was not looked at. Frame rate was not measured.

The first release check of it failed in the distribution's own verification, with 502 for two texture files. The new overlap check passed. The 502 was the stand-in site's: it logged requests that the page
itself had given up as a server that did not answer ([F-37](60-lessons/failures-and-fixes.md#f-37)); the finger fix's release, above, corrects it.

## 2026-12-03 · Released: live screens that overlap

Release **20261203T100606Z-6a51043**, live at 11:20. Full check 1,311 s on a busy Mac, 60 results, 0 failures, on mains; pushed to `main`, `bun run deploy --prepared` (22.8 s; every live check passed). The live
site's `room-entry.js` is the built one. The shared example, which has no live pages on its screens, opened three times in headless Chrome without page errors, both people there, full look after 4.6 to 12.0 s;
"Placing people" did not stay. The overlap itself was looked at on the furnished demo from the same code on a local server with the real Leitbild pages, from near the owner's viewpoint: the desk's dashboard
covers the wall's map. Not looked at: the owner's own scene on the live site, real Safari, phones.

## 2026-12-03 · A page checks on every open that it is of the live release

The owner: "my phone only shows the default screens and not the Leitbild screens", and "we need a universal check that when a
client opens a page it checks if its on the latest version, and only then uses the cached app and data".

**The phone.** Not a cached version: since 2026-12-02 a phone starts with live screen content off, because the live pages need
more memory than an iPhone gives a page ([phones](50-implementation/live-screen-content.md#phones)). Seen on the public site
(*tested*, headless WebKit, once): at an iPhone 15 Pro's screen a new browser's demo has no live frames, at 1280 × 800 all 16.

**The gap.** Pages were asked for anew at every visit and their files have versioned addresses, but a page that the browser
kept (a restored tab, back) was never compared: its first connection took the server's release for its own.

**Changed.** A released page names its release and compares it with the server's before the app starts; an older one loads
itself again, once per release. `viewer/release-entry.js`, `tools/room-dist.ts`, `tools/dist.ts`.

**Checked.** `tools/room-release-check.ts` (new, in `bun run check`), which fails with the earlier `release-entry.js`.

**Not verified.** Safari on an iPhone restoring a tab. A page from before this release has no release number and is not compared.

Page: [workspaces, projects, scenes](50-implementation/scenes-and-sessions.md), [checks](40-method/checks.md).

## 2026-12-03 · Released: a page checks on every open that it is of the live release

The owner: "Yes, release it". Release **20261203T114746Z-4378644**, on top of the live screens that overlap
(20261203T100606Z-6a51043, deleted from the server as every earlier release is).

How: the commit rebased onto `origin/main` (only this log conflicted; both entries kept); `bun run deploy --dry-run` from
the clean commit (61 results, none failed; 837 s); pushed to `main`; `bun run deploy --prepared` (18 s; the server
answers revision 4378644, nothing switched back).

Then on the public site (*tested*, once each, headless WebKit at an iPhone 15 Pro's screen and headless Chromium at
1280 × 800): the page names release 4378644 and loads once; a page handed out with another release's name, as a
browser's kept copy would be, loads itself again once and then starts its app, with no loop. At the phone's screen
the demo's scene page reaches its full look with no live frames and no page error.

Not verified: Safari on an iPhone restoring a tab. A page from before this release names no release and is not compared.

Page: [workspaces, projects, scenes](50-implementation/scenes-and-sessions.md).

## 2026-12-03 · Resting palms lie where they are told (not released)

Asked for by the owner. A hand resting at a desk was pushed aside by the solver's stand-in joystick, which a task chair does not have. The chair binding now says that there is none ([D-77](20-decisions/decision-log.md#d-77)).
Compared before and after: 63,814 numbers, 604 differ, all of them hand, wrist, elbow and forearm values of people in chairs (636 with the 32 release ids, fingerprints and texts of the viewing check, because the rig's release carries the person's parameters); 67 resting hands were up to 45 mm off their place and are 0 now, none is further away.
The new test fails on the code before. A fresh designer agent, shown both versions unlabelled, passed it and vetoed the version before (third round; a crease at the thumb's web stays). [Resting palms](50-implementation/seated-in-a-chair.md#resting-palms-2026-12-03).

## 2026-12-03 · The operators' fingers lie on the joysticks (not released)

Asked for by the owner with the palms. In rooms the fingers wrapped the handle's largest radius and stood beside it, because only the asset viewer knew its real shape. The rig's build now writes the cross-section into the description
file, the hand keeps its place on the handle at every lean, and a hand whose arm is too short lies beside the handle instead of in it ([D-78](20-decisions/decision-log.md#d-78)). The deepest overlap over 280 hands is 4.4 mm, against 17.
With the joysticks let go no measured number moves; with them leaned a few do, all listed. New tests (C-117) fail on the code before. A fresh designer agent, shown both versions unlabelled, passed it in all three groups and vetoed the version before (third round).
[Hands on the joysticks](50-implementation/person-in-viewer.md#hands-on-the-joysticks-in-a-room-2026-12-03).

## 2026-12-03 · Released: resting palms and the operators' fingers

Release **20261203T130551Z-6f089c0**, live at 14:16, on the owner's yes ("Yes, release"). `bun run deploy --dry-run` (its check 785.6 s, 61 results, 0 failures, on mains), pushed to `main`, `bun run deploy --prepared`
(15.8 s; every live check passed, nothing switched back). It holds [D-77](20-decisions/decision-log.md#d-77) and [D-78](20-decisions/decision-log.md#d-78), both passed by designer agents.

It is a new build of `rig-b@1`. The first housekeeping round was through at 14:27: `done` true, 0 stay, 0 limited, 0 unreadable, 4 builds kept (as before). The shared example moved by itself from the old build to the new one (version 43).
On the live site in headless Chrome: the example opened three times without page errors, both people there, full look; with the new build the seated operator's fingers close round the right joystick, seen from close. Not looked at: the owner's own scenes, a phone, real Safari.

## 2026-12-03 · The room lets go of what it no longer needs (not released)

Asked for by the owner after an iPhone's Safari kept ending and reloading the demo. In WebKit at an iPhone's screen the room held 606 to 684 MB. Three things in it now go once they are not needed, and come back by themselves
([the room's memory](50-implementation/room-memory.md)): the people's eight decoder workers end 10 s after the last file they decoded; the pictures behind the textures (the assets' decoded pictures, the levels of the people's textures, the body masks) go once the graphics chip has them, and come back before anything is drawn when a lost graphics context returns, the assets' from the model files the page keeps; and the two large shadow maps lose the four-byte colour picture nobody reads ([lighting](50-implementation/lighting.md#the-shadow-maps-colour-picture-2026-12-03)). The maps' sizes are unchanged.
Measured ([the room's memory](50-implementation/room-memory.md#measured-2026-12-03)): WebKit at an iPhone 15 Pro's screen 607 and 620 MB before, 447 to 470 after (page and graphics processes); headless Chrome at a computer's screen 1,136 and 1,167 before, 1,027 to 1,034 after.
The pictures of six views are the same to the byte in Chrome, and the room views in WebKit; WebKit varies its close views from run to run by itself, and those after are within one level of those before but for one pixel of a state the code before gives too. The four unexplained Int16Arrays (19.4 MB) are the operators' decoded shape files, which stay.
A first version gave the lights their shadow maps too early, and Chrome drew every scene that opens in daylight empty; the existing checks of live screens and of the component controls caught it, the maps are now made when three would make them ([F-38](60-lessons/failures-and-fixes.md#f-38)).
New: check C-118 (`room memory`, with a scene of one's own in daylight) and tests C-119. Not run: a real iPhone, Firefox. On branch `phone-room-memory`, not released.

## 2026-12-03 · Pictures drawn alone (not released)

Asked for by the owner after the measuring rig's "out of sight" still cost 28 to 33 % of a core. The cause: the rigs' two camera screens are pictures drawn inside the canvas, so hiding their frames hid nothing, and every picture (10 a second) cost a part render that walked the whole scene, 458 draw calls and 7 to 8 ms of script each.
Now a redraw for pictures alone draws the picture screens alone (2 draw calls) over the kept picture and its depth wherever that gives the whole render's pixels, and the part render everywhere else; whether something blended shows over a picture screen is asked of the graphics chip with an occlusion query.
Proved pixel for pixel against a whole render in 924 renders, 16 cases, Chrome at ratios 2 and 1 and WebKit at an iPhone's screen at 3 and 1 (antialiasing on); the control without the checks finds glass in front at once. With every frame hidden from outside: 38 → 31 % of a core (lighting view), 36 → 30 % (daylight), real pages 56 → 33 %; WebKit about 3 points. The room alone is 1.5 to 2.4 %.
The screen light's two full renders a second in the lighting view (`lightTick`) were left alone. New: `viewer/src/picture-render.ts` with its tests, step *pictures alone* in `tools/room-live-content-check.ts`. Branch `live-content-idle-cost`, not pushed, not deployed.
*Pictures drawn alone* (a page removed on 2026-12-05 with the picture path).

## 2026-12-04 · Released: the room lets go of what it no longer needs, and picture screens drawn alone

The owner: "Yes, release". Release **20261204T070139Z-15a5e57**: the two changes of 2026-12-03 above (branches
`phone-room-memory` c906735 and `live-content-idle-cost` 5e13ea2), merged into one (15a5e57; the two conflicts in
`viewer/src/room-orbit-renderer.ts` and this log kept both sides; 137 viewer tests pass), on top of 6f089c0, which the server
switched from and deleted.

How: a full check of the merged commit with every browser (Chrome, Firefox, WebKit in "people in other browsers"; 0 failures,
779 s); `bun run deploy --dry-run` from the clean commit (62 results, none failed, 791 s); pushed to `main`; `bun run deploy
--prepared` (16 s; the server answers revision 15a5e57, nothing switched back).

Then on the public site (*tested*, once each, every browser muted): headless Chromium at 1280 × 800: the demo's scene reaches
its full look with 7 people and 16 live screens, no page error; Playwright's WebKit at an iPhone 15 Pro's screen: full look, 7
people, no live screens (a phone's default), no page error when the scene is loaded directly. Clicking through the homepage and
the demo's start page at once logged "Importing a module script failed" twice in WebKit: the imports of the pages being left,
cancelled by the next navigation (`release-entry.js`), not of the scene.

Not verified: an iPhone or Safari itself; memory and CPU on the public site (measured locally, see the two entries above).

## 2026-12-04 · Live screens rest and wake as they should, and people out of sight are not drawn

Small performance changes from the plan of 2026-12-04 (release "S-1"). When the camera stops, the paused pages are woken two a
frame, the largest on screen first, not all at once. A page that starts again in its frame (a second `ready`) is reset, so
out of sight it is laid out until it runs and then hidden and rested; before, it stayed half started. A plain page counts as
settled once loaded, so out of sight it is hidden and rested rather than parked and playing. A hidden tab now tells every page
to rest at once and wakes them when shown (the two-minute removal stays). The lighting view's screen light colours no longer
redraw the shadow maps. People out of the view or out of a lamp's light are no longer drawn (their culling was off). A comment
now says why the frames' brightness filter stays.
[Resting and waking](50-implementation/live-screen-cost.md#resting-and-waking-2026-12-04),
[people out of sight](50-implementation/timeline-and-performance.md#people-out-of-sight-are-not-drawn-2026-12-04).

Checked (*tested*, headless Chrome on the M2, local servers, one run per build unless said): unit tests for the reset, the
settling and the rate a page is told (hidden tab, wake order); with the repository's fake app, the wake spread over 51–72 ms
instead of 2–19 ms, a hidden tab rests 12 pages within 5 ms, a reloaded out-of-sight page runs again within 0.5 s and is then
hidden (before: still starting after 3 s). With the real pages: still camera 71.6 → 63.0 % of a core, a forced hidden tab
72.6 → 24.9 %, orbiting unchanged. The demo's opening view draws 1,402 → 1,349 calls, 2.75 → 2.19 million triangles, the
same picture to the byte; close views differ along people's outlines only.

Left out: the stall when an orbit starts and ends (the resize of the drawing buffer, 26–138 ms by window size). Drawing a
moving camera into a part of the full-size buffer removed it but made every moving frame dearer, so nothing changed; the
figures are in [timeline and performance](50-implementation/timeline-and-performance.md#starting-and-ending-an-orbit-2026-12-04-measured-nothing-changed).
Not verified: Firefox and WebKit, a really hidden tab, a real app reloading in a frame, a phone.

## 2026-12-04 · Released: live screens rest and wake as they should, people out of sight not drawn

The owner: "prioritise fixing and deploying all perf work". Release **20261204T214835Z-e19c973** (the entry above), on top of
the room's memory change. How: the full check passed on the clean commit (814 s, receipt `20261204T214605Z-full-passed`);
pushed to `main` by fast-forward; `bun run deploy --prepared` (15.9 s, all live checks passed). Leitbild's release of the same
evening (code aef2ce1b6: the page's own check for a newer release, and the Planning memory guard) went live first; this
release's reset of a restarted page must be live before Leitbild's next one, the first in which framed pages reload
themselves.

Then on the public site in headless Chrome (*tested*, once): the server answers revision e19c973; the demo frames 16 pages
(13 Leitbild, 2 Fieldwork, 1 other), 15 shown and the other page, out of sight, hidden instead of parked; no page error (three
failed name look-ups from the other page, as before).

Not verified: Firefox and WebKit on the public site, a phone.

## 2026-12-04 · A viewer nobody has touched rests its live screens

The owner chose, of two ways to keep the public demo's Runs from filling Leitbild's one server thread (about ten playing
Runs fill it), "a run nobody is watching pauses", and said "proceed as you suggest". Synergon's part: a viewer with no
input for 10 minutes (no pointer, wheel, key or touch, no camera move, no screen in *Use*) tells every page `rate 0`, as a
hidden tab already did; the next input wakes them two a frame. Leitbild's part, after its stage A: a demo Run none of whose
pages is in sight holds its clock (a hold separate from a player's pause) and resumes as soon as one is. Detail:
[live screen content](50-implementation/live-screen-cost.md#resting-and-waking-2026-12-04). Tested: the live content
check with a new step (the page's clock moved on 11 minutes; every page at 0, the five in sight at 30 after one pointer
move), all steps passed. Not verified: a real tab left for 10 minutes, Firefox and WebKit.

## 2026-12-05 · Released: a viewer nobody has touched rests its live screens

Release **20261204T230356Z-ebcd0b4** (the entry above). How: the full check passed on the clean commit (910 s, receipt
`20261204T230059Z-full-passed`); pushed to `main` by fast-forward; `bun run deploy --prepared` (15.1 s, all live checks
passed). Leitbild's live release (aef2ce1b6) already obeys `rate` messages after its hello, so the rest works with it now;
Leitbild's hold of a Run nobody watches follows its stage A.

Then on the public site in headless Chrome (*tested*, once): the server answers revision ebcd0b4; the demo frames 16 pages
(13 Leitbild, 2 Fieldwork, 1 other), 15 shown and 1 hidden; no page error but the other page's three failed name look-ups,
as before. Not verified on the public site: the rest itself (the viewer's debug view is local only; a second look that
listened inside the pages got no frames within two minutes and was not repeated, to keep within three loads of the demo).

## 2026-12-05 · A note says when the live screens rest for nobody

The owner, on the rest released above: "Yes, add the note". While the live screens rest because nobody has touched the
viewer for 10 minutes, a note at the top of the view says *Live screens are resting. Move the pointer or tap to wake
them.* It looks like the *Use* bar, has no button and lets clicks through; the first input wakes the screens and removes
it. Detail: [live screen content](50-implementation/live-screen-cost.md#resting-and-waking-2026-12-04). Tested: the
live content check's resting step now also requires the note while resting (shown, clicks passing through) and its
absence after waking.

## 2026-12-05 · Released: the resting note, and the rest seen on the public site

Release **20261205T001614Z-fc6094c** (the entry above). How: the full check passed on the clean commit (778 s, receipt
`20261205T001351Z-full-passed`); pushed to `main` by fast-forward; `bun run deploy --prepared` (15.4 s, all live checks
passed). Then on the public demo in headless Chrome (*tested*, once; the page's clock moved on 10 minutes, the rate
messages read inside each framed page): 16 frames; all 15 that take rates told 0 and the note shown; one pointer move
later all 15 back (13 at 30, the two Fieldwork picture pages at 10) and the note gone; no page error. This also settles
the release above's open point: its empty second look had opened the workspace list, not the demo (the look's script
clicked the wrong link), so it said nothing about the release.

## 2026-12-05 · The review of both stacks: a watched room costs what it did

The owner asked whether the December performance work was enough, whether Synergon and Leitbild fit together cleanly, and
what had grown. Seven investigators read and measured both projects and a fresh reviewer attacked their draft; the review
changed and released nothing. Its result:

- **A watched room costs what it did.** The public demo with all 16 screens in sight, Chromium, three visits: 82 to 100 %
  of a processor core at rest (median 88; 95 before), 132 to 155 % while the room is turned (154 before), 3.3 to 4.2 GB.
  WebKit (two visits) 97 to 118 % at rest with stalls; Firefox 144 (one visit) 163 to 183 % at rest and 263 to 287 %
  turning. Zen was not measured: starting it hidden raised its pending update's password prompt on the owner's screen
  four times. Tables: [what live screens cost](50-implementation/live-screen-cost.md#the-whole-demo-measured-again-2026-12-05).
- **The gains are start-up and resting when unwatched:** the room drawn in 4 to 6 s (11.7 before), a Leitbild page's first
  read 0.2 MB (4.7), and screens and simulation runs that rest out of sight, in a hidden tab and after 10 minutes idle.
- **Where the cost is:** at rest Leitbild's 13 screens are 56 to 70 of Chromium's 88 points; about 25 are animation, about
  37 are unexplained. Turning costs the same with every Leitbild page frozen. The next speed step is to be chosen from a
  profile of those pages, not from guesses.
- **The server-push prototype for Leitbild's display pages stays parked.** In Zen it lowered the browser's total from 150
  to 132 % but not the thread that sets the frame rate, so nothing got smoother; its memory read higher in four of four
  pairs (the method is doubted); and built for one kind of screen it could delete nothing.
- **Slim pages are a goal for phones only.** Every screen already is its own window; making each slim for every kind of
  screen is 280 to 500 hours and pays only on phones, where all screens on still need about 9 GB. Not now; a measurement
  at a phone's size comes first.
- **The integration is small and sound at its core** (seven messages, one address, one list) but was written in three
  places that had drifted, and no test on either side failed when the other changed. That is the tidy-up below.

## 2026-12-05 · Tidy-up after the review: the screen protocol written once, one measuring tool

On the branch `tidy-docs`, with the viewer's faults from the review fixed on a branch of their own. Nothing a visitor sees.

- **The contract is one page:** [the screen protocol](50-implementation/screen-protocol.md) (messages, address and list,
  framing header, frame attributes, timings, what `rate 0` asks, the five rules that were each found by a breakage, additive changes
  only). [Live screen content](50-implementation/live-screen-content.md) links to it and lost its own contract table, the
  dead "say so in your list" rule and Leitbild's restated limits; its stale statements are fixed (the two step counts,
  pictures of app pages, the reports' view, the hold of an unwatched run).
- **A reference host page,** `tools/live-host.html`: frames one page with Synergon's real frame attributes and runs the
  contract's seven steps with a pass or fail each. An app copies it into its own repository for its browser check.
- **A contract probe,** `bun run live-apps check`: the list each app serves equals the committed copy, its page's
  `frame-ancestors` names Synergon, no demo page forbids framing. By hand before a deploy; not in `bun run check`.
- **One measuring tool,** `tools/live-measure.ts` (Chromium, WebKit or Firefox; always headless and silent), made from the
  review's scripts; `tools/live-orbit-measure.ts` and `tools/live-pictures-measure.ts` are deleted.
  [How to measure](50-implementation/timeline-and-performance.md#how-to-measure).
- **The measurements have a page:** [what live screens cost](50-implementation/live-screen-cost.md), moved out of the
  live content page (429 lines, now 273) with the figures of 2026-12-05 added. Also corrected: the screen light in
  *pictures drawn alone* (removed on 2026-12-05), and the [summary](00-overview/summary.md), which still
  called live content unreleased.

*Tested*, once each: the type check; the probe's unit tests (6 pass); the host page against the fake app's two greeting
pages in headless Chromium (7 of 7 steps each; a page that never greets and one that refuses fail as they should); the
probe against the public apps (5 of 5 lines pass, so the committed list equals what Leitbild serves); the measuring tool
for one whole visit against a local stand-in page. Not verified: the measuring tool on a real room or in WebKit and
Firefox; the host page against Leitbild's and Fieldwork's real pages (their own checks will, once they copy it).

## 2026-12-05 — The tidy-up release: two frame faults fixed, the frame layer as one table, an app's unknown list fields ignored

- A show moved to an empty screen keeps its frame and no longer loads again; a screen in *Use* counts as someone present,
  so leaving *Use* after the idle time no longer rests the screens (both seen failing in a browser before the fix).
- A page that greets is judged by what it says: its `status` is honoured (a refused view shows its refusal) and
  `operable: false` is respected. No extra `rate 0` follows `hello`; `hello`'s `fps` is the rate.
- The frame layer decides placement and rate in one pure table (`frameMode`) applied in one place, from one presence value
  (here, resting, released). The minute-ly list refresh no longer renders. Dead switches and hooks removed
  (`?pictureRender`, `?livePictureFps`, `?hold=`, the bench hooks).
- An app list's fields Synergon does not know are now ignored rather than refused, as [the screen protocol](50-implementation/screen-protocol.md) says.

## 2026-12-05 · Simulations on demand, pictures by default, real pages on the curved monitors (branch `simulation`)

At the owner's request ("add a way to load leitbild simulations … select any sim on Leitbild"; "make the Fieldwork
content real, live screens"; "i dont want limits, take them all out").

- **Pictures by default.** A new scene, a new demo and a demo reset open with the built-in pictures; nothing runs in an
  app until someone starts it. `SYNERGON_DEMO_CONTENT` is gone. Scenes that show content keep it.
- **The Simulation section** (side panel, no asset in focus): *App*, *Scenario*, *Start new*, *Join…* (the app's open
  runs, read by the browser from the item's `runs` address, or a pasted run code), and per running app its Run code with
  *Copy*, *Restart* and *Stop*. One undoable edit each. Agents: `simulation.start {app, item, join?}` and
  `simulation.stop {app?}` (`/llms.txt`, the operating Skill). Placement: kept views, then the layout (`demo` in
  `server/live-apps.json`, now `{instance, screen, app, item?, view}`), then the rest spread
  ([simulations](50-implementation/live-screen-content.md#simulations)). A joined run is stored by name (`run: {name}`).
- **Apps:** Leitbild's eight scenarios with their `runs` address; Fieldwork is an app (the quarry yard, 31 views) and left
  the public and trusted sites; a scene's Fieldwork pages become a Fieldwork source on load.
- **Curved monitors show the real page**, a flat frame on the curve's chord enlarged until it covers the curve
  ([curved screens](50-implementation/live-screen-content.md#curved-screens)). The picture path is deleted
  (`viewer/src/picture-render.ts` and its test, the drawn-alone machinery, pictures and screen light in the frame layer,
  the fake app's `/pictures`, the host page's picture handling, the page *Pictures drawn alone*); `pixels` and `frame`
  are ignored ([the screen protocol](50-implementation/screen-protocol.md)).
- **No limits** on sources, shows or live frames; the 64 KB content block and the address rules stay.
- `bun run live-apps check` will fail its list lines until Leitbild releases its eight scenarios and Fieldwork its list.

*Tested*, once each: the type check; viewer and server unit tests; `tools/room-live-content-check.ts` alone (all steps,
the new ones included: pictures on opening, Start new with the layout, the real page over the curve, Join from the runs
list, Stop). Two review pictures in `work/review-2026-12-05/simulation/`. Not tried against the real Leitbild and
Fieldwork pages (their releases come first).

## 2026-12-05 · Released: simulations on demand, real pages on curved monitors

Release **20261205T183350Z-e76ebc1** (the entry above). How: the full check passed on the clean commit (receipt
`20261205T183126Z-full-passed`); pushed to `main` by fast-forward; `bun run deploy --prepared` (15.0 s, all live checks
passed). Fieldwork's screen-protocol release (its 08c6894) went first. Then on the public site in headless Chrome
(*tested*, once): the panel's Simulation section lists both apps and Leitbild's eight items; *Start new* of Fieldwork's
yard framed its 2 camera pages on the curved monitors, *Start new* of Leitbild's off-site power framed 13 pages, each
*Stop* took its frames away again; no page error. A demo scene reset to its default holds no source (pictures only).
Not yet: the seven new Leitbild scenarios and the runs list answer only after Leitbild's own release (its runs route is
404 today), so `bun run live-apps check` still fails Leitbild's list line until then.

## 2026-12-05 · Leitbild's eight scenarios and its runs list seen working on the public site

Leitbild released its side (its release 20261205T215738Z-0878c97dbe: no visitor limits, eight items, the runs route,
409 for a known run name with another item, no map frames at rest). `bun run live-apps check`: all 4 passed (Leitbild
8 items and 40 views, Fieldwork 1 and 31, both equal to `server/live-apps.json`; both allow Synergon to frame them), so
no refresh was needed. Then on the public demo in headless Chrome (*tested*, once): the demo opened with no frame;
*Start new* of Leitbild's *Supply run* showed "Live on 5 screens" (dashboard and map pages, the map on the wall);
Leitbild's runs route listed the run as playing with one watcher; *Stop* took the 5 frames away; *Join…* then listed
two runs (off-site power playing, supply run held after its watcher left); no page error. The demo scene was reset after.

## 2026-12-06 · Leitbild's memory growth was the measuring tool

The growth of Leitbild's page process on the public demo (1.05 -> 3.31 GB in 20 minutes, 2026-12-05) is not Leitbild's:
it happens only with DevTools attached, as Playwright attaches it (*tested*, one take each, headless Chrome for Testing,
Leitbild 0878c97db). Under Playwright every Leitbild view grew 120 to 190 MB in 20 minutes on its own and the room's
Leitbild process 0.74 -> 2.54 GB; in plain Chrome a single view went up and back down (dashboard 121 to 205 MB, 122 at the
end) and the room's process 1.42 -> 1.59 GB, flat from minute 9. [Live screen cost](50-implementation/live-screen-cost.md)
marks its memory rows and says so; lesson [L-59](60-lessons/lessons-learned.md#l-59). Evidence (not committed):
`work/memory-growth-2026-12-06/FINDINGS.md`.

## 2026-12-07 · Design mode built (not released)

The owner asked for design mode in Synergon after accepting a standalone draft: every object's properties open,
confirmed or delegated, the room coloured by it, a legend that outlines and lists, a checklist with fold-out groups and
a delegate form. Built in the branch `design-mode` with a "could this be simpler" reviewer and a performance reviewer
before and after the build. The server derives the properties (`shared/room-design.ts`), stores only confirmed and
delegated ones in `layers.design` and offers `design.list` and `design.set` (one undo entry per object). The viewer
loads its two modules when the *Design* button is first pressed; measured headless on the control-room demo, switching
it on links one shader program (42 to 43) and confirming, delegating and outlining link none. The reviewers' findings on
the finished code were fixed: two small bugs (the first and last design edit of a scene repainted everything; an asset
whose build is missing gave a TypeError instead of a refusal), work done on every drag step (looks, outlines, the room
walked), and the derivation of properties no longer in the main bundle. The programs check and the edit-path check
cover design mode now. [Design mode](50-implementation/design-mode.md)

## 2026-12-07 · Released: design mode

Release **20261207T161812Z-4628f5e** (the entry above), on the owner's word. How: the full check passed on the clean
commit (receipt `20261207T161534Z-full-passed`, dry run 798.7 s); pushed to `main` by fast-forward; `bun run deploy
--prepared` (16.9 s, all live checks passed). Then on the public site in headless, muted Chrome (*tested*, once, read
only: no decision was stored on the shared scene): the Control room example lists 7 objects, all *Nothing confirmed*;
switching design mode on built 1 program (44 to 45), the *Nothing confirmed* row outlined all 7 and listed them, an
object's checklist opened from the list, no program on these clicks, no page error.

## 2026-12-07 · Outlines round shapes, Shift + scroll forward and back

The owner, after the release: the design view's outlines should be as in the draft, "right around the object, not a cube
around the object"; and Shift with two fingers up and down should move forward and backward. Built: the 3D view outlines
each object's silhouette with a 3-pixel line (a mask of the outlined meshes and one pass over the view, the room in a channel
of its own), the plan its parts' shapes and the room's walls ([design mode](50-implementation/design-mode.md)); Shift with the
wheel or two fingers moves the 3D view along the floor where the camera looks, and the plan up and down
([room layout](50-implementation/room-layout.md)). Measured headless on the control-room demo: two programs more when design
mode is switched on (45, none on clicks), about 1.5 ms more for a moving frame with everything outlined. Checked with
`room-programs-check design` (now also that the outline's colour is in the picture) and `room-edit-path-check`. The owner also
said the homepage shows no pictures any more: on the public site all seven slides showed their pictures in headless Chrome at
three widths, and the release changed nothing of the homepage; not reproduced, asked.

## 2026-12-07 · Released: outlines round shapes, Shift + scroll

Release **20261207T175439Z-f63634a** (the entry above), on the owner's word. The first dry run (10e2abf) was refused by the
check: in the whole `room-programs-check` (not in its design case alone) the outline's line pass linked its program a second
time on the first pressed row, because three counted the room's lights into the program it was built with and none into the
drawing (a ShaderMaterial's program key holds the lights). Made a raw shader, whose key does not (f63634a); the check now names
the programs an edit links. Then the full check passed (785.6 s, 62 results, receipt of 17:52 UTC); pushed to `main` by
fast-forward; `bun run deploy --prepared` (14.8 s, all live checks passed). On the public site in headless, muted Chrome
(*tested*, once, read only): the Control room example's *Nothing confirmed* row outlined its 7 objects and the room round
their shapes, no program linked by the click, Shift + scroll moved the view forward, no page error.

## 2026-12-07 · Design mode: deficient and not applicable

The owner asked for two more states beside the green check: a red X for something deficient and a grey filled circle for
not applicable, which counts like a confirmation (an object all confirmed or not applicable keeps its own colours), clicked
through unchecked, green, red, grey and back, Shift-click straight to unchecked. Built ([design mode](50-implementation/design-mode.md)):
the states in `shared/room-design.ts`, `design.set` `to: "deficient" | "na"` (with an optional note), a sixth look
*Something deficient* (red in the 3D view and the plan, a fifth material of the looks' one program), the status toggle's
cycle and Shift-click, grey names and values for not applicable rows. A deficiency keeps its value like a confirmation and
reopens when the value changes (`had` says which it was). Tested: `server/room-design.test.ts` (15), headless clicks
through the cycle and Shift-click on a local demo. At the same time four reviewers (UI, UX, graphic design, project
management) critiqued design mode as released; their findings went to the owner.

## 2026-12-07 · Released: deficient and not applicable

Release **20261207T185502Z-fcc5a2c** (the entry above), on the owner's word. The full check passed on the clean commit
(dry run 904.7 s); pushed to `main` by fast-forward; `bun run deploy --prepared` (18.0 s, all live checks passed). On the
public site in headless, muted Chrome (*tested*, once, read only): the command catalogue offers `deficient` and `na`, the
Control room example's legend has the *Something deficient* row, the room's status button says what a click gives, no
page error. The four reviewers' findings are in the owner's hands (the next step is the owner's choice).

## 2026-12-07 · Design mode version 2, reviewed and fixed (not released)

The owner said *Yes, start it* to the simpler design the four reviewers proposed for version 1, and while it was built: keep
the objects shaded by status ("good, bad and ugly" at a glance), with the quieter badges as an option. Version 2 (branch
`design-v2`, [design mode](50-implementation/design-mode.md)): a few decisions per object derived the same way for every
asset instead of 247 raw properties; placement as gaps to the walls; the review and each object's decisions inside the
Layout panel; changed since checked; assign with owner, due date and note; badges in both views; *Colours* / *Badges only*.

The same four reviewers (UI, UX, graphic design, project management) then reviewed version 2 on a local demo in headless,
muted Chrome. All four: clearly better. Their worst findings, and what was done:

- *The tracker forgets* (project management): assigning a deficient decision erased its red X; a note vanished when a value
  changed or a decision was reopened; a removed object's open items vanished and a new object with its id took them over;
  restoring a named version wiped the sign-offs. Now a deficient decision assigned stays deficient with its owner and due
  date; every state keeps the one it replaced (`prev`); a changed decision keeps its note, owner and who checked it; removed
  objects' decisions are listed, kept for Undo and can be discarded, and their id is refused to a new object; a restore keeps
  today's decisions; `design.set` says which decisions an assignment skipped.
- *Rows slide under the pointer* (UI): a settled row vanished and the next took its place, so a second click confirmed a
  decision nobody had looked at. Rows settled in the list now stay in place until their group is folded. *Next to do* walks
  the list; while an object is picked the review is one line and the object's decisions come next, titled with its name,
  the decision highlighted; clicking an object, a part or a badge in either view shows them too; Escape goes back.
- *The room floods the view* and *the lighting view crushes the colours* (graphics): one deficient room decision turned the
  whole floor red. The room now never colours its floor, only its walls and only for deficient, changed or waiting, and has
  its own badge; each look gives off a share of its own colour (`runtime-lighting.toml` `[design] self_light`, 0.35); the
  warm colours differ in lightness (red darker, amber lighter with dark marks); waiting is a clock everywhere; overdue a red
  ring; badges that would overlap move aside; gap lines in the selection's teal on a light casing, with "was" after a change.
- Smaller: the screens decision (a repeat of the model) dropped; the model by its name; adjustments signed ("height +0.04 m")
  so they never read as sizes; a second gap for an object against a wall; the not-applicable-through-deficient form bug;
  overdue first, owners merged without regard to capitals, past names suggested; the CSV with the scene, revision, ids,
  overdue and before, and cells a spreadsheet would read as formulas escaped; the assign form's owner on its own row; a key
  to the marks; a line for decisions on objects of a layer that is off. 72 decisions in the demo.

Left (on the page's *Not done yet*): one Tab stop per row, values that open their editors, Revert, viewing and clearance
decisions, a door decision colouring only its wall, the cabling colours near the changed orange and the outline blue.
Tested: `server/room-design.test.ts` (17) and `server/project.test.ts` (8) pass; `tools/room-programs-check.ts design` and
`tools/room-edit-path-check.ts` pass; pictures of a local demo (headless, muted). Not committed, not released.

## 2026-12-07 · Released: design mode version 2

Release **20261207T202333Z-62ad252** (the entry above, committed as 62ad252), on the owner's word. The dry run passed on the
clean commit (791.9 s, the whole check and the build); pushed to `main` by fast-forward; `bun run deploy --prepared` (17.0 s,
all live checks passed). On the public site in headless, muted Chrome (*tested*, once, read only, no edit): the command
catalogue describes `skipped` and `prev`; the Control room example with `#layers=design` shows the review (key, 0 of 35
settled, *Next to do*, *Unchecked* 35, the CSV link), a badge over each of its seven objects and one marked *Room 4*, the
objects shaded white; *Next to do* picked Station A with its *Model* decision highlighted and the review one line; no page
error.

## 2026-12-07 · Design mode: the owner's regressions of version 2 fixed

The owner compared version 2 with the accepted draft and found it worse in five ways; all fixed
([design mode](50-implementation/design-mode.md)):
- *White objects much harder to see.* The draft drew thin dark lines along every shaded object's edges; version 2 had none,
  and the share of its own colour each look gives off (for the lighting view) flattened the white ones' shading. Every
  shaded mesh has its edge lines again (one `LineBasicMaterial`, an `EdgesGeometry` per model geometry made once and
  shared by every placement, `runtime-lighting.toml` `[design] edge_angle` 28° and `edge_opacity` 0.5), and the white
  looks give off nothing. One more shader program when the switch is first pressed (four); about 1 ms of a 26 ms moving
  frame (headless).
- *No way to tick off a whole object.* The picked object's title has a status control for all of its decisions: mixed, a
  click confirms those not settled; otherwise it moves them all on together; Shift-click makes all unchecked.
- *The assigned status and its shading lost.* An object's status put unchecked before assigned, so an object with
  something assigned and the rest unchecked was white. Assigned now comes first (deficient, changed, assigned, unchecked,
  done), as in the draft: amber, striped when partly settled.
- *Assign in the status cycle* (the owner's request): unchecked, confirmed, deficient, not applicable, assigned; *Assign*
  shows only while a decision is assigned, and an assignment may have no owner yet. A deficient decision is no longer
  "assigned and still deficient": assigning is the state.
- *The assignment lost when cycling.* A decision keeps its note, owner and due date through every state, so they are there
  again when it comes round to assigned; one written over stays in `prev` and shows as "Before: …". `design.set` applies
  `to` to every decision named (no more `skipped`), and `""` clears a note, owner or due date.
- Also: the reopened line says what it was in one line instead of two; the remote-commands page no longer lists the
  dropped screens decision.

Left from the draft (on the page's *Not done yet*): the floating legend with counts per look, and the hover label over an
object. Tested: `server/room-design.test.ts` (18) passes; `tools/room-programs-check.ts design` and
`tools/room-edit-path-check.ts` pass; pictures of a local demo in daylight and the lighting view (headless, muted).

## 2026-12-07 · Released: design mode fixes of the owner's regressions

Release **20261207T212629Z-4ca6859** (the entry above, committed as 4ca6859), on the owner's word. The full check passed on the
working files (790.5 s), the dry run on the clean commit (791.3 s); pushed to `main` by fast-forward; `bun run deploy
--prepared` (16.1 s, all live checks passed). On the public site in headless, muted Chrome (*tested*, once, read only, no
edit): the command catalogue's `design.set` has no `skipped` and takes an empty owner; the Control room example with
`#layers=design` shows the review (0 of 35 settled), a badge over each of its seven objects and *Room 4*, the white
objects drawn with their edge lines; *Next to do* picked Station A, whose title has the control for all of its decisions,
and no decision shows *Assign* (none is assigned); no page error.

## 2026-12-07 · Honest screens: a reconnecting page is no longer counted as live

A screen whose page said `waiting` after it had shown kept its hole cut and counted as *Live*, so a stopped picture passed
for a live one. Now a short hiccup still changes nothing, but after 2 s (`LIVE.quietMs`) the screen is `waiting`: a
plate with the item's name and view says *Reconnecting…*, the panel says *Reconnecting…* or *Reconnecting on N of M
screens*, and the frame stays placed with its page running, so it recovers by itself when the page says `live` again
(`viewer/src/room-content.ts`, `room-frames.ts`, `room-app.ts`). Same change in Fieldwork's views (its branch
`honest-pictures`): they mark a frozen or late picture on the picture itself, name each view, draw only when the
picture changes, give their graphics back at rest, and can be used from the room: a camera, or one clicked on the
wall, can be taken over and driven; the map and queue pick a machine and offer the console's actions. Pages updated:
[screen-protocol](50-implementation/screen-protocol.md), [live-screen-content](50-implementation/live-screen-content.md).
Rule 5 of [screen-protocol](50-implementation/screen-protocol.md) now says that an app's own content (a camera the exercise froze, marked on the picture) is not a notice. Tested: `viewer/src/room-frames.test.ts` (the grace and the plate); the full check passed (784.9 s); end to end in a local room with a local Fieldwork (headless, muted): its views live and operable on the operator desk, a double-click on EX-04's camera screen enters Use, *Start exercise* and *Take control* clicked in the room arm EX-04, Space and W drive it, Esc hands it back held and a second Esc leaves Use; on the wall screen a click picks GC-02, *Take control* takes it and *Done* hands it back, held.

## 2026-12-08 · Released: honest screens, and Fieldwork's views used from the room

Release **20261207T224848Z-a05aa73** (the entry of 2026-12-07 above, committed as a05aa73), on the owner's word. The
dry run passed on the clean commit (785.6 s); pushed to `main` by fast-forward; `bun run deploy --prepared` (15.8 s, all
live checks passed). Fieldwork's side went first (its e2426ac: its views can be used, name their pictures, mark a frozen
or late camera, draw only on change and give their graphics back at rest). Then on the public demo in headless, muted
Chrome (*tested*, once): the released viewer has the *Reconnecting…* plate; *Simulation › Fieldwork › Start new* showed
"Live on 3 screens" (the two curved monitors and the wall display); a double-click on Station A's monitor entered Use and
the Fieldwork view showed its card (*EX-04 · Excavator*, *Automatic*, *Start exercise*, not pressed, so no exercise was
started on the public server); Esc in the view left Use; *Stop* took the frames away; no page error.

## 2026-12-08 · Design mode: the review panel tidied

At the owner's request (2026-12-07, late): one top line, Layout only, the statuses as on-off filters, each object a
fold, Review settings behind a gear. A UI/UX designer, a "could this be simpler" critic and a front-end engineer proposed
the shape; two of them reviewed the first build ("fix those before showing it": a first click lost while the settings were
open, a room that could never be let go of, the header cutting names, the card in the middle of the list), and their
findings were fixed before the owner saw it.

- *The top line:* the logo, then the workspace, scene and scope menus (*Demo · Control room · Whole scene*), one size,
  weight and colour; in a line too short for all of them the short names stay whole and the longest is cut (a grid whose
  columns share the space out evenly). The tabs Layout, Measure and Assessment are hidden for now (their code and panels
  kept; agents still use the commands); the panel's fold-away button is a small tab on its right edge.
- *The review's head:* the count of settled decisions (of the objects listed), the palette switch (colours or badges
  only), a gear for *Review settings* (your name, the CSV; a native popover, so the first click elsewhere is never lost);
  under it the filter: *All*, then a mark for each status without words (deficient, changed, assigned, unchecked |
  confirmed, not applicable, which the first build had missed). From All a mark shows only its decisions, more marks add
  theirs; grey while hidden, faint and unclickable while no decision has it, a red dot on assigned while something is
  overdue, the count and what a click does in a tip under the bar. The filter is no longer kept by the browser. While a
  filter is on, the panel shows the review only.
- *The objects:* one fold each, the room first: status mark, name in bold, chevron. A click on a name picks the object
  (open, tinted, a bar down its side), and *Edit <name>* at its foot folds its card out under it. The room is never
  picked from the list. *All to dos* and *Next to do* are gone, and so is the grouping by owner.
- *The decisions:* hung from a line under the object's mark, a smaller mark than the object's, the name, the value;
  *Set all 5* (or *Set the 3 shown*) as the first row; no year on this year's dates; no "· n/a" after a value.
- Code: `viewer/src/room-design-panel.ts` (rewritten), `room-app.ts` (the order of the panel's parts), `room-scope.ts`,
  `hierarchy.ts`, `room-controls.ts` (gear, palette and back icons), `room.css`; the checks' selectors follow.

Tested: the edit path (75 kept panels the same as built anew), the shader programs, component controls, several people,
workspace tools and live content checks pass; the full check passed (783.7 s, one warning already there: four operator-desk
parameter records read by nothing). Pictures of a local demo (headless, muted): the filter's tip, three filters, a picked
object, its card under *Edit*, Review settings, one asset in view with a shortened header; no page error.

## 2026-12-08 · Released: the design review panel tidied

Release **20261207T232027Z-734c2e2** (the entry above, committed as 734c2e2 on top of the honest screens release), on the
owner's word. The full check passed on the working files (783.7 s), the dry run on the clean commit (791.9 s); pushed to
`main` by fast-forward; `bun run deploy --prepared` (15.2 s, all live checks passed). On the public site in headless, muted
Chrome (*tested*, once, read only: filters, folds, a pick and Edit, the settings opened and closed; no status given, no
name typed): the Control room example with `#layers=design` shows the top line on one line and the tabs hidden, the edge
tab, *Review · 0 of 35 settled*, the filter (*Unchecked · 35*, the other five faint), seven objects folded and no to-do
words; the unchecked filter opens all seven with their 35 decisions and hides the people; Station A picked from the list
shows its 8 decisions and *Edit Station A*, its card only after Edit; no page error. Seen there: the shared example has
four menus on the top line (*Shared · Examples · Control room · Whole scene*), and at the panel's default width all but
*Shared* are cut short.

## 2026-12-08 · The shared example's top line kept to three menus

The owner's choice after the release above: on the public site the Control room example's top line had four menus
(*Shared · Examples · Control room · Whole scene*) and three were cut short. Now, as in a demo scene, the project menu is
hidden in a scene of the public site's shared workspace: its projects are everybody's examples, not the visitor's to
choose (`viewer/src/hierarchy.ts`: the shared workspace's id, and whether the health answer says public; on a local
installation the same workspace is *My workspace* and keeps its project menu). The public shared workspace holds one
project, *Examples*, so nothing becomes unreachable; a visitor's own projects are in a workspace of their own.
Tested: a local scene of the shared workspace with the health answer made public shows three menus and locally four;
*Shared · Control room · Whole scene* fits the panel's default width with 9 px to spare (headless, muted); no page error. The full check passed (792.7 s).

## 2026-12-08 · Released: the shared example's top line kept to three menus

Release **20261207T235840Z-660590a** (the entry above, committed as 660590a), on the owner's word. The full check passed on
the working files (792.7 s), the dry run on the clean commit (797.5 s); pushed to `main` by fast-forward; `bun run deploy
--prepared` (14.9 s, all live checks passed). On the public site in headless, muted Chrome (*tested*, once, read only):
the Control room example's top line reads *Shared · Control room · Whole scene*, none cut, the project menu hidden; the
design review still shows *0 of 35 settled*; no page error.

## 2026-12-09 · The component library programme approved; step 0

The owner asked on 2026-12-08 for one component foundation across Synergon and Leitbild. An expert analysis of both
apps and about 75 industry formats was followed by three independent proposals and a new team's critique, merge and
tests; every team had a "could this be simpler" member (38 agent runs; the working files stay outside the repository).
The owner chose to clean house in one programme rather than add first and rewrite later, and approved it with the
recommended answers ("Yes, start step 0"). Recorded as [D-79](20-decisions/decision-log.md#d-79), which replaces D-20,
and [D-80](20-decisions/decision-log.md#d-80); the plan is the component library programme.
Step 0 here: the freeze is in `CLAUDE.md`. The read-only counts on the public servers found 112 stored Synergon scenes
(108 demo scenes, all `synergon-room/2`, 4.0 MB), and in Leitbild 171 stored revisions (all built-in seeds) and 18
stored plant runs. Leitbild's rule changes and freeze are on a branch there, landing with this commit after the owner's review. Nothing of the library is built yet.

## 2026-12-09 · Component library step 1 in Synergon: roles

Synergon now carries a checked copy of the shared component tool (`shared/components/`, from Leitbild 238726fad, with
the digest of its files in `copied-from.json`), and every asset that is an edition has a `component.toml` with its label
and roles; the roles are listed in `assets/library.toml`. What an edition is now comes from its roles alone: its kind is
the first role, the variant comes from `wall-mounted` or `freestanding`, and a `station` gets the person packages
(`server/room-installed.ts`, `server/room-library.ts`). Gone: the guess of the kind from part names, the `rig-b` test and
the asset names that gave the variant; the editions table lost its `kind` and `variant` columns. The public server gets
the roles from `server/room-roles.json`, which `tools/room-dist.ts` writes beside the catalogue; an edition the
installation does not know is refused in a plain sentence. `bun run check` gains the copy's drift check and the component
check; the tool's corpus runs with the shared tests. New tests: no asset name in that logic outside the editions table,
and an edition the code has never seen gets its kind and variant from its roles alone. Both copies of the asset contract
name `component.toml`; see the programme.
*Tested*: all twelve editions keep kind, variant, seat flag and digest, locally and in a packed release opened as the
public server opens it; every edition's build is byte-identical. On branch `component-library-step1`; not released.

## 2026-12-09 · Component library roles after review

Two reviews of the entry above found nothing serious; their changes: the roles are keyed by asset, not by edition as
the plan said, because by edition the kept builds of an edition dropped from the table, and the scenes pinned to them,
stopped opening (`server/room-roles.json` now has one entry per asset). `component.toml` lost its `label`, a copy of the
spec's title that nothing read. A new test installs every built edition under a name the code has never seen and finds
the same kind, variant, seat and people; it fails if any of the four depends on the asset's name in the install path
(`server/room-installed.ts` and what it calls). The people bundling of the local build is held by its own test (below), and
the text scan still covers the four files of that logic. The component check (C-121)
now also holds the role rules, and the copy's drift check (C-120) ignores dot-files; both are in [checks](40-method/checks.md#the-component-library-2026-12-09).

## 2026-12-09 · Component library roles: two more tests

A third review found two gaps. Which person packages a local build bundles is now decided in one function
(`peopleFiles` in `server/room-library.ts`), tested under a name the code has never seen, with and without `station`; the
test fails if that choice is made from the name. A second test re-pins a built wall display as a version the editions
table does not list (`wall-display@0`) and finds it opens as a wall-mounted display. The asset contract now says that a
shipped asset's `component.toml` is never deleted and its first role never changed, and no longer says that a `layer`
makes an asset equipment.

## 2026-12-09 · Component library step 0 and step 1 released

The owner passed the sample pages and said "land and release". Step 0 (D-79, D-80, the programme page and the freeze)
and step 1 in Synergon (roles, the checked copy of the package) landed on `main` and were released as `7759543`, after the
full check in the dry run. Seen on the public site: `api/health` reports revision `7759543`, 16 editions (4 kept), none
skipped, no unreadable scene and no missing edition; the catalogue gives every edition its kind and variant from its
roles (rig-b a station, the floor display freestanding, the wall display and the video wall wall-mounted); the demo
opens with both stations, the desks, the displays and the people seated. Leitbild released its side the same day
(`9d955a096`): the package's master copy, commit `238726fad`, which `shared/components` was copied from, is now on
Leitbild's `main`. Step 1's last test is a week of normal use with no fault traced to the package.

## 2026-12-09 · Component library step 2: the lifted view

Every build now also writes the asset as the shared component library sees it (`generator/lift.ts`, one adapter for every
asset; not committed): beside the GLB, `build/lifted/<asset>/` holds one file per parameter file, with every record as
written and the load order as `replaces`, `tier` and `basis` carried for Synergon, and `build.toml` with every node as a
frame, each joint's neutral and limits as a property, the ports and the GLB with its checksum. `build/<asset>.page.txt` is
the package's page of it: every number, its unit, how it is known, what it replaced, and the counts. `bun run check` reads
the view with the asset's roles in every asset's part of the gate and fails on an error or on a frame more than a
micrometre from the manifest (C-122). The class `vendor` is now `document`: the 27 records of Rig B's `devices.toml`, the
class lists in `generator/params.ts`, `shared/manifest.ts` and `shared/runtime-params.ts`, the viewer's colours and words
for the class, both copies of the asset contract and the method pages that name the class. `assets/library.toml` lists the
three units the loader knows and the library's table does not (`in`, `ratio`, `A`).
The package (master in Leitbild, copied to `shared/components`) gained frames, ports, shape and `[carried.<app>]` in a module
of its own, `src/sections.ts`, with its own size and purity marks; property names may hold dots (`"desk.height"`); the page
now says what a replaced value replaced, which it did not before (its pattern missed the "replaced" lines of the trail).
*Tested*: Rig B lifts to 324 parameter records, 100 frames, 20 joints and 2 ports, every frame within 0.64 µm of the
manifest (the manifest rounds to 1 µm); its five touchscreen sizes resolve to the build's values, each flagged. Every
edition's build is byte-identical to the one before but for the class word: the eleven other editions' GLBs are identical
and their manifests differ only in the class order line; Rig B's GLB differs only in the class word of two parts, and its
manifest in that word and the GLB's size and checksum. On branch `component-library-step2`; not released.

## 2026-12-09 · Component library step 2 after two reviews

Two independent reviews found no value that changes; the lifted view was changed as they asked. A ball joint's limits are
offsets from its neutral (`shared/pose.ts`); the view wrote them as absolute, so the touchscreen arm's roll, at 0.41 rad
± 0.52, read −0.52 to 0.52 instead of −0.11 to 0.93. A ball joint's roll, pitch and yaw are now three properties, each
allowed neutral + lower to neutral + upper. Joint properties no longer claim `computed`: each takes the weakest class of the
parameter records its neutral and limits read (`assumed` if none). Ports name the records of their load and rating
(`values`), so a value is on the page once. The GLB is named by its file name, so the digest no longer depends on where the
build was written. The frame convention (stored at neutral; a joint moves its frame by motion(value − neutral)) is in
`build.toml`, the asset contract and the package's guide. The package: dots in property names only; shape takes only a
file with its checksum; any second statement of a frame, port or shape is an error.
C-122 was weaker than the gate: a reversed `replaces`, a wrong frame turn, a flipped joint axis, widened limits, a changed
port kind and degrees written as radians all passed it. A kit test, `generator/lift.test.ts`, now builds every edition and
compares its view with the manifest and the GLB's node tree field by field; *tested*: it fails under each of the six.
C-122 keeps only "no error" and "every node a frame", and refuses a stale wiki page: each asset's page is now published
under `wiki/80-reference/library/` by `bun run wiki library`, with an Allowed column and the file each value comes from.
**What the class word changes when released.** No value changes, but every manifest lists the class order, so all 12
editions get new builds (Rig B's GLB too: two parts carry the class). The release's housekeeping moves every stored scene
and named version to the new builds and deletes the old builds no one uses. An old build kept because a saved assessment
pins it still says `vendor`, so in the class view its two joystick bases show in the default colour; there is no
compatibility code. On branch `component-library-step2`; not released.

## 2026-12-09 · Component library step 2: the ball joint's motion, a fuller guard, a page per edition

A third review found the written frame convention wrong for ball joints. Synergon poses a joint as stored ·
motion(neutral)⁻¹ · motion(v) (`shared/pose.ts`); that is motion(v − neutral) only for prismatic and revolute joints. A
ball's motion is Rz(yaw) · Ry(pitch) · Rx(roll), roll about x first, then pitch about y, then yaw about z, the fixed axes
of its mount frame, so the touchscreen arm posed at neutral + 20° yaw by the old sentence lands 9.6° (59 mm) away, by the reviewer's computation. The
convention is now written that way in `build.toml`, both asset contracts, the package's guide and `sections.ts`, and a kit
test poses every ball joint off neutral both ways (under the old sentence it fails for both touchscreen joints).
The guard (`generator/lift.test.ts`) now also compares each joint's class with the weakest of the records it reads, the
shape's file and checksum with the GLB, carried tier, basis and wiring with their sources, the evidence and value of every
statement, replaced ones included, and frame labels; roll, pitch and yaw are written in the test, not imported. *Tested*:
it fails under each of 14 alterations, the six of the first review and eight new ones (every joint's class measured, a
zeroed checksum, a wrong GLB name, roll, pitch and yaw reordered, tier dropped, wiring dropped, evidence replaced, labels
dropped). The wiki now has one page per edition (`wiki/80-reference/library/<asset>-edition-<version>.md`, 12 pages), each
naming its edition and the folders it is built from; its words above the page mention only what the page holds. Limits
sit on the line below a row, an angle also in degrees; the flag reads "less well known than a value it overrides". The
lines are at most 110 characters wide. A ball joint naming one property twice and an identical restatement of a frame are
refused (corpus 16). The old `vendor` builds a saved assessment keeps show their two joystick bases white in the asset
viewer and grey in the room view. `CLAUDE.md` does not yet list `bun run wiki library`: that file is changed only on the
owner's word. On branch `component-library-step2`; not released.

## 2026-12-09 · Component library step 2: fourth-round fixes

A ball joint's position must again name exactly three properties (a four-name list had passed since the check for
distinct names; corpus 16 now has the case). `bun run wiki library` removes only edition pages that carry its own marker,
and only pages a wiki command marks as generated are spared the 400-line guide. C-122 tells an asset that is no edition
built from its own files so, instead of pointing to `wiki library`. The package guide's new lines are wrapped to its
width. On branch `component-library-step2`; not released.

## 2026-12-09 · Component library step 2 released

Released on the owner's "Release now", after four review rounds. At landing, a test now refuses an edition page in
`wiki/80-reference/library/` left from an edition the room library no longer serves. `CLAUDE.md` names
`bun run wiki library` (owner's word). Rig B's two wiki pictures were redrawn, because the model's checksum in their
caption changed with the class word. The shared package is copied from Leitbild `401f67ba5`, which Leitbild released
the same hour with its step 6 (`959a06a9b`). Live as `cebcab6`, model `7a4db893`. On the public site: health ok. After
housekeeping, 16 editions (4 kept), no scene unreadable and none missing its edition. The demo room opens with everyone
seated, and the library pages are served.

## 2026-12-09 · Component library step 3: seat by role, no asset name in general code

Synergon's general code (server, shared, viewer) finds every asset by its roles; only the editions table in
`server/room-library.ts` names assets. A test (`server/room-library.test.ts`) reads every source file of the three,
comments and pages included, and fails on the name of any asset that has a `component.toml`.
- **Seat by role** (both solvers stay, D-69). The new role `seat` says a person can be seated in a thing; `station`
  (always a seat, checked) chooses the rig binding and the person packages it carries, any other seat the chair binding,
  sat in only when its build has what that binding reads. `isChair` is gone; the chair binding names what it misses
  (`chairMissing`). The desk a chair stands at is an asset with the role `desk`, no longer any asset with two desk points.
- **The demo rooms by role**: `operator` and `supervisor` desks, a `tiled` display for the head wall (else the first wall
  display whose mounting height can be set), a plain chair (a seat that is no station), and the `rack`,
  `power-distribution` and `floor-outlet` equipment, each the first current edition in the library's order. Instance ids
  are those of before: the places' keys in runtime-scene.toml, and the equipment named after its asset.
- **The assessments' name maps** (the viewing check's records that locate an eye and a screen; the assessment's display
  centres) moved into the assets' `component.toml` as `[carried.synergon]`, which travels to the public server as
  `server/room-carried.json` beside `room-roles.json`. An installation is always given them with the roles, so none opens an
  edition without what its assessments read of it.
- **The editions table** holds asset and version only; sources follow from them (`assets/<asset>/releases/<version>/`).
  The order stays meaningful (the first edition with a role is the one a furnished room takes); the digest is computed at
  build until step 4's lock.
- **The asset renderer** is told its asset by `tools/serve.ts` (a page without `name` is sent on with it), which also answers
  for the first asset's photo cameras at their old place.
- **Proof.** A probe at the base commit and at this one (`work/component-library/step3/pose-probe.ts`): every seated
  person of the demo and small rooms and each seatable edition with five bodies, the full skeleton of each solve, every
  report number, the viewing check's reply and each edition's digest: 35 296 numbers, no difference. The demo's pictures
  from 12 fixed cameras are the same pixel for pixel, and the page's drawn poses are equal. A new test
  (`server/unseen-edition.test.ts`) places, seats and assesses a made-up station, chair, desk and display that have only
  roles and files, and furnishes both demo rooms from the whole library under made-up names with the same scenes, reports
  and viewing check.
- The step-3 items of the freeze are lifted from `CLAUDE.md`, D-80 and the programme page. On branch
  `component-library-step3`; not released.

## 2026-12-09 · Component library step 3 after two reviews

Two reviews passed the gate; the step was changed as they asked. On branch `component-library-step3`; not released.
- **Seat and station.** `seat` now means a plain seat (the chair binding), `station` a seat with its own binding (the
  rig binding); a station no longer states `seat`. `rigMissing` lists what the rig binding reads of a station (its
  points and screens, the boxes of its pods and sticks, the pedal joints and 32 parameter records); a station that misses
  any of it cannot be sat in, so a person seated there is refused instead of failing in the report. A test holds the
  list complete: the binding over only the listed members and records gives the same result.
- **One table per asset.** What each asset is, its roles and its `[carried.synergon]`, is one table keyed by asset and
  one shipped file, `room-roles.json`; `room-carried.json` is gone. These facts are keyed by asset, not frozen per
  edition; they belong in the build's manifest with step 4.
- **Fixed instance ids.** The furnished rooms' ids spelled like an asset (the wall display, the supervisor desk, the
  rack, the board and the floor boxes) are fixed words again, on two lines marked `// instance id`.
- **What the name test reads** (`server/room-library.test.ts`): in `server/`, `shared/` and `viewer/`, every `.ts`,
  `.mts`, `.tsx`, `.js`, `.json`, `.txt`, `.toml`, `.html` and `.css` file except tests (`*.test.ts`), fixture files
  and `fixtures/` folders, plus every tool file the public server's and the page's bundles import (none today). It
  reports the name of any asset with a `component.toml` in a string literal (in code, found with TypeScript's parser,
  template parts included; in a data file, any quoted string) and in a path `assets/<name>` anywhere, comments and prose
  included. A name in prose that is no path, or in an identifier, is not reported. Exempt: the editions table in
  `server/room-library.ts` only, a line ending `// instance id`, and in a data file the value of an `"instance"` key. A
  name made of pieces at run time is not seen; the test in `server/unseen-edition.test.ts` that furnishes both rooms
  from the whole library under made-up names is the guard against that.
- **Smaller.** The viewer's eye view of an operator looks at the display centre the asset names. The demo is offered by
  the same rule the rooms are furnished by (`demoParts`), without a version check. `editionSources` always gives both
  folders. The viewing check's fingerprint still covers every asset's located-by table: covering only the scene's would
  change the fingerprint of every scene without a station.

## 2026-12-09 · Component library step 3: a third review's fixes

A fresh review found no regression and three holes; all are closed. On branch `component-library-step3`; not released.
- A station that also states `seat` was taken as the demo's chair and failed in the report. A room's chair is now a seat
  that is no station, `bun run check` refuses `station` with `seat` (C-121), and a test gives every station `seat` too
  and finds the demo's chairs still chairs.
- The name test now also reads regular-expression literals, and reads TOML, CSS and HTML files in full (bare keys, table
  headers, selectors, unquoted attributes); JSON files in their quoted strings; `.txt` files, which are prose, only for
  `assets/<name>` paths. A name counts whole or followed by `-<digits>`, not as the start of a longer word. The
  `// instance id` line marker is gone: the only exemptions are two constants, the editions table in
  `server/room-library.ts` and `INSTANCE_IDS` in `server/room-model.ts`, and only while the parser finds them plain
  strings. A self-check shows each former hole caught.
- The editions table's order decides which edition a furnished room takes; a test now pins it for every instance of both
  rooms (floor-display@1 for the freestanding display, the video wall on the demo's head wall, wall-display@2 in the small
  room).
- `tools/dist.ts` takes the release's asset view by role, the first station of the editions table, instead of by name.

## 2026-12-09 · Component library step 3: the name test's two exemptions tightened

The editions table and `INSTANCE_IDS` are exempt from the name test only as a top-level constant declared once in their
file, and `INSTANCE_IDS` may be read in one place only, the line that names the ids, so it cannot serve a lookup. The
checks page lists C-121's rule that a component states `station` or `seat`, never both. On branch
`component-library-step3`; not released.

## 2026-12-09 · Shared package copied again from Leitbild step 7 (`4c9b4d1f9`)

`shared/components` is copied again from Leitbild's `packages/components` at `4c9b4d1f9` (branch
`component-library-step7`, not yet released): a component may now name parts of other components (`src/parts.ts`, a part
cycle is a finding), with corpus cases 21 and 22. Nothing Synergon reads changed: the digests of corpus cases 01 to 20
are the same, and no asset of Synergon has parts. On branch `component-library-step3`; not released.

## 2026-12-09 · Component library step 3 released

Released on the owner's "Yes, release", after three review rounds and a final fix of the name test's exemptions. Seats
are chosen by role (`station`, `seat`); the demo rooms are furnished by role; no asset name is left in general code
outside the editions table and `INSTANCE_IDS`. The shared package is copied from Leitbild `4c9b4d1f9`, which Leitbild
released half an hour earlier with its step 7 (`3d981291d`). Live as `1f297c3`, model `7a4db893` unchanged. On the public
site: health ok, 16 editions (4 kept), no scene unreadable and none missing its edition. The demo room opens with
everyone seated and no page error.

## 2026-12-10 · Component library step 4: frozen versions and the store

Built on the owner's "start step 4 now"; on branch `component-library-step4`, not released (it rewrites every stored scene
once, and waits for the owner's word with the counts).
- **Shared package** copied again from Leitbild `bc80b410b`: earlier names (`was`) on types, properties, frames and
  ports, retired names (`retired` in `library.toml`), and releases: `release` (digest and lock), `open` (by pin,
  verified), `follow` (new pins and stated values, every rename and clamp counted, refused when a held name is gone or
  retired), a release store. Corpus cases 23 to 25; the digests of cases 01 to 22 and of the dispatch library unchanged.
- **Releases.** Every edition's build is released when it is built; the dist ships them (`server/room-releases.json`) and
  the public server keeps them verified in `<archive>/releases`. The build's pin is the release's second key.
- **Pins.** A scene file names its releases (`pins`), a named version beside it (`<id>.pins.json`). A pin that does not
  verify opens the scene read-only with a plain notice; edits and housekeeping refuse it.
- **Follow.** Housekeeping's move to current builds is now the package's `follow`: adjustments, aims, screens and cable ends
  pass through earlier names; a name that is gone keeps the scene on its builds. Refusal messages now say which release
  lacks which name (`video-wall@1 has no frame "S_second"`).
- **The one-time rewrite** runs in the first round, after a full copy of the projects folder to `copy-before-releases/`;
  nothing converts without it. `tools/room-releases.ts` runs it on a copy of a store, with a dry run and counts.
- **Proof** on a local store made at `e8c2690` with the builds of `7759543` kept (18 scenes: 7 demo, 11 other, 4 empty;
  5 named versions): the step-4 server opens all 18 before and after; the dry run writes nothing; the run converts 18 scenes
  and 5 versions (11 of them moved off the kept builds), refuses none; a second and a third run change no byte; every build
  pin resolves (153 of 153); the demo opens seated in a headless, muted browser, an existing demo scene and a new one; a pin
  changed by hand opens its scene read-only with the notice. The probe and `proof.json` are under
  `work/component-library/step4/` (not committed).

## 2026-12-10 · Component library step 4: the gate's faults and a simpler store

After an independent gate review and a simplicity review, on the same branch, still not released.
- **Package** copied again from Leitbild `9cf978425`: one stated release format (`components-release/1`) in place of the
  package's digest, so that an edit of the package's code re-pins no scene; the build key is one field (`build`); no
  release store, no `compare`, no `retired`; `follow` refuses a limit whose unit is not the held value's.
- **One release store,** Synergon's: required in every release folder (`server/room-releases.json`, `[]` when none), written
  whole when a shipped release's file differs, temporary files of a stopped write removed. A release goes with its build.
- **One scene writer** in the store derives the pins of every scene and named version it writes; a named version holds its
  pins in its own file. Nothing names a release before the data folder's marker (`releases-converted.json`), which the first
  round writes after the copy of the projects; with the marker no copy is ever made again. While the copy is there its builds
  are kept, so that a scene put back from it opens.
- **Following**: the undo history passes through the same renames; one clamp, Synergon's own (`fitPose`).
- **The tool** is for a copy only: it takes the data folder's lock, counts projects, scenes, named versions, empty and demo
  scenes on the disk beside what the store read, prints what was skipped and what a second run would change, and exits 1 on
  any difference.
- **Deploy**: after the switch it waits for the server's look at every stored scene and requires none unreadable, on a
  missing edition or read-only, and no stored release skipped.
- **Page**: a read-only scene opens for viewing only (no edit sent, panel and Undo off, a drag pans the plan).
- **Going back** is written down as it is: a redeploy of the release before reads converted scenes; the copy restores the
  files as they were.
- **Proof** on the same local store (at `ac34ed6`): the tool's disk counts equal what it read (14 projects, 18 scenes,
  5 named versions, 4 empty, 7 demo), nothing skipped; it converts 18 scenes and 5 versions (11 moved), refuses none; a
  second and a third run change no byte; it makes no copy. A damaged `project.json` on another copy: 15 projects on the disk,
  14 read, exit 1. A running server's lock refuses it. The server opens all 18 before and after, none read-only, no release
  skipped. In a headless, muted browser the demo opens seated and a drag in the plan sends its edits; a scene with a changed
  pin opens with the notice, for viewing only: Undo off, the panel inert, the same drag sends nothing, the file unchanged.
  Step 0's counts of the public data (113 projects, 112 scenes, 108 demo, 3 empty, 0 versions) are for the tool's run on a
  copy of that data before the release, on the owner's word.

## 2026-12-10 · Component library step 4: the second fix round

After a second gate review on a store built like the public one; still on the branch, not released.
- **Deploy**: every count of the stored data the server reports must be 0, `store.skipped` included (a damaged
  `project.json` failed nothing before); a count a release before it does not report is named, not failed, so going back to
  `e8c2690` passes. The check is asked every second until done (ceiling 10 min). `bun run deploy --stored` waits for the first
  round of housekeeping and the server's check after it: the server now checks its stored scenes and named versions again
  after every round (`selfCheck.round`, `house.round`).
- **The tool** classifies every file under `projects/` and lists each one the store does not read: a project without
  `project.json`, one in a dot folder or inside another's `scenes/`, a scene ending `.JSON` all fail it now. It makes the copy
  first, as the server does, so there is a way back even on the live folder. A scene refused again is counted apart.
- **The copy** carries a manifest of its files and bytes, checked before the marker.
- **Package** copied again from Leitbild `863f478ce`: the known release formats are one list and a release of any of them
  verifies; a release records every property's unit, and `follow` refuses a unit change also where there are no limits.
- **Read-only scene**: its assessments are run and read, never saved or configured. A read-only demo scene is still reset
  when its visitor opens the demo: the reset writes fresh content naming this installation's releases.
- **Export after going back**: kept as it is and stated (`tools/version.ts`, deployment.md).

## 2026-12-10 · Component library step 4: the third fix round

A second reviewer built a 116-scene store through the real APIs of the two releases before: the tool and the server's first
round agreed byte for byte, and the copy, undo, going back and the read-only guard held. Two holes in the checks were left
(still on the branch, not released):

- **`bun run deploy --stored`** passed when nothing converted. It now waits for a round that is done or stopped and requires
  it done, not stopped, nothing refused, and what the health now reports plainly under `store.conversion`: the marker, the
  copy checked, and no stored scene or version that names no releases (`unpinned`, said on the public site only once the
  marker is there). A release deployed must report every count; only one switched back to may lack a count that came later.
- **The tool** exits 1 on any scene or version refused, each listed by its path with why; no flag accepts one. It also prints
  the entries directly in `projects/` beside the project folders, for comparison with step 0.
- **The copy** has a SHA-256 per file in its manifest. Before the marker the copy must match it and the projects folder as it
  is now; a copy of an earlier state is made again (safe: nothing converts before the marker).
- **A read-only scene** refuses a named version too. The demo reset stays the one write of a read-only scene (decided).
- **Runbook**: what to do when the tool lists files a crash left (deployment.md).
- Test browsers of the step's probe reach no outside host (request interception, and a proxy that does not exist).

## 2026-12-10 · Component library step 4: the fourth fix round

A third reviewer found the earlier holes closed and the 113 entries of step 0 explained (112 projects and `workspaces.json`).
Two narrow faults and three smaller points (still on the branch, not released):

- **The public health no longer shows the store's size during the first round**: `unpinned` comes only from a check that
  began after the marker; the check at the start, made before it, says nothing.
- **A scene on a build that is gone is never moved by the conversion**: it is refused and counted (`house.stay`), so the tool
  and `--stored` fail; the owner decides. Every round before step 4 moved scenes off lost builds, so one still on such a
  build lost it since. The tool also runs the store's self-check before converting (`before`) and requires every named
  build installed.
- **The copy**: the health says whether it is there (`copy`), and `--stored` requires it until the owner removes it; then
  `--stored --copy-removed` confirms the removal. A manifest without a SHA-256 per file makes the copy again (no marker yet).
- **`--stored` says why it waits** ("a round not done: scenes open", a yes or no, never a count).

## 2026-12-10 · Component library step 4: the fifth fix round

A fourth reviewer confirmed round 4 and found the public health still telling the store's size in two ways (still on the
branch, not released):

- **No public count that grows with the store**: on the public site `store.conversion` says `allConverted` and `refused` as
  yes or no, and so do `store.house.stay` and `limited` and `selfCheck.readOnly`; a local server keeps the numbers. A
  restart in the middle of the first round showed how many scenes were left; it no longer can. The health hides counts,
  not timing (wiki). `--stored` reads either form and says "some refused".
- **An open scene no longer holds the conversion up**: a scene that only comes to name its releases gets them though it is
  open (its record does not change); only a real move waits for its visitor.
- **Tests** for a restart in the middle of the first round and for scenes open during it, against the public health, and a
  second follow of a stored record changing nothing.
- **Every browser of `bun run check` reaches only this machine** (a proxy that does not exist for every other host, and
  request interception in the Playwright check).

## 2026-12-10 · Component library step 4: the sixth fix round

A fifth reviewer found the last counts and a few loose ends (still on the branch, not released):

- **The public health's only numbers are the round and those of the builds and releases** (`house.kept`, `library.*`):
  `store.skipped.*`, `selfCheck.unreadable` and `missingEdition` are now yes or no there too, since a lost build makes
  them as large as the store. A local server and the conversion tool keep the numbers; the switch back to `e8c2690`
  still reads its numbers.
- **The conversion tool always writes its report**: a named version without instances and people is unreadable to the
  renewal as to the self-check, and any file the tool cannot read or fails on is listed with why.
- **The Playwright browsers check stops WebSockets to other hosts too** (a proxy that does not exist, with Playwright's
  forced loopback proxying for Chrome turned off) and proves it with a name outside mapped to this machine. Chrome is
  muted, Firefox's volume is 0; Playwright's WebKit has no mute switch.
- **`Browser.launch({ outside })`** in `tools/render.ts`: local only unless asked, and muted, as is the startup measure.

## 2026-12-10 · Component library step 4: the seventh fix round

A sixth reviewer confirmed the public health's only numbers are the round, the builds kept and the library's, and found three
narrow faults (still on the branch, not released):

- **One test of a scene's assets and people for every reader** (`sceneShapeOk`, the test a stored scene was already held
  to): a named version with a null asset or person, or a build that is not a string, ended the conversion tool without its
  report and counted as readable and converted in the store's look. Now it is unreadable everywhere, the tool reads and
  renews each file inside its catch and lists it with why, and a project's own failures are listed by its folder.
- **WebKit's WebSockets are sealed**: Playwright's WebKit sent them past its proxy (one reached this Mac's network address).
  Every context of the browsers check now routes WebSockets to this machine only, and its self-test tries the network
  address, so it can fail. Every page is kept silent by a script before its own (WebKit has no mute switch).
- **`--stored` requires each kind of skipped file** on the release deployed; an empty `store.skipped` passed.

## 2026-12-10 · Component library step 4: final review, and the package rebased

A seventh reviewer found the gate met (still on the branch, not released). Two follow-ups:

- **A person's body is tested exactly as before step 4.** The shared scene test had refused a body that is not an object,
  which `parseRoom` accepted before; 650,108 one-at-a-time changes to stored scenes now give the same verdict as the
  release before.
- **The package copy names Leitbild `71254c490`.** Leitbild step 8 was released first, so the package's step 4 commits
  were rebased onto Leitbild `4480fb4b0`. The files are byte-identical, and so is the digest in `copied-from.json`.
- **Run on a copy of the public data** (10 December, at this head): every stored scene converted, none refused or
  unreadable, nothing skipped, and each scene file changed only by gaining its release list. The copies were deleted.

## 2026-12-10 · Component library step 4 released (ff6c86b), seen on the public site

Released on the owner's word, after Leitbild's package part (`71254c490`, deployed the same morning). The first round of
housekeeping kept the checked copy of every stored scene and converted them: `bun run deploy --stored` passed (every
stored scene and version converted, opens and can be edited, every stored release verifies, nothing refused). The demo
room opens editable, seated, with live content on its screens. The copy stays on the server until the owner says it may
go; then `bun run deploy --stored --copy-removed`.

## 2026-12-10 · Component library step 5, piece D: scenes are stored as scenes of parts (on the branch, not released)

- **The store writes and reads the scene of parts** (`synergon-scene/1`). Any other form is refused as an unsupported
  format. Until the commands work on the tree, the scene in memory stays flat and is converted at the store's boundary
  (`server/scene-bridge.ts`, removed by the end of piece E). Save returns the scene as it reads it back. An import writes its
  scenes against the package's own release records.
- **Step 4's one-time conversion is gone**: the copy before releases, its marker, the health's `store.conversion`,
  `tools/room-releases.ts` and `deploy --stored --copy-removed`. Step 5 converts no stored data. `deploy --stored` stays as
  the check after a release's first round: every stored scene opens, nothing stays on its builds, every count is 0.
- **Housekeeping reads release digests too**: a release digest in a file names its build, so a build a scene names only
  through its lock is kept.
- **A cable to a removed part waits** in the form, as the design says, and is no longer refused.

## 2026-12-10 · Component library step 5, piece D: commands and undo on the scene of parts (on the branch, not released)

- **The scene in memory is the scene of parts.** Every edit changes the tree; the flat scene the readers not yet moved
  take is derived from it and never stored (`server/scene-bridge.ts`, removed by the end of piece E).
- **New commands** replace `instances.*`: `parts.add`, `parts.move`, `parts.swap`, `parts.remove` (`part` for
  `instance`), and `workstation.add`, a desk and its seat as one part, the seat's swivel axis `[workstation]
  seat_setback` (0.10 m, assumed, chair A of the demo) behind the desk's front edge. `parts.move` takes room coordinates,
  also for an asset inside a workstation. `parts.remove` removes what a part holds (a seat with its person, a workstation
  with its assets; a workstation's last asset takes it along) as one undo step, and names every person removed;
  `person.remove` removes a person alone. `measure.clearance` takes `part` and an optional `door` id.
- **`room.set`** edits the room's parts: `width`, `depth`, `height`, `outline`, `walls` (thickness per wall) and
  `openings` by id (a partial change, `null` removes, a new id with `kind` adds). Until the drawings read every opening a
  room holds one door and one window. The form's rules run after every change of the room.
- **The lock follows every edit**: a new edition adds its entry, a new use of an edition the scene already uses takes the
  build it stands on, the last use going drops the entry; what an edit did to the lock is kept in its undo step.
- **Undo works on the tree**: a part or person comes back with its own fields at its place in its parent; an undo is
  refused with the reason when it would remove a part that now holds something else, when the part's parent has gone
  (naming the undo to do first), or when a release it would bring back does not open here.
- **Named versions** are stored as scenes of parts too; a package still carries the flat form until piece K.
- **A lock entry that does not open** makes the scene open read-only with the reason, as a stored pin that does not
  verify does; it never counts as a scene on a missing edition.
- Agent guide, operating Skill and [remote commands](80-reference/remote-commands.md) updated.

## 2026-12-10 · Component library step 5, piece D: the review's fix round (on the branch, not released)

- **Undo never replaces a part that has taken the id since** (refused, `id_taken`, naming both), for parts, people and
  cable trays; and **a new part never takes an id the undo history still names** (`duplicate_part`, with the reason;
  generated ids skip them).
- **An undo that brings a part back takes the release the history recorded** for it (the undone edit's, else the first
  later edit that dropped it), in whatever order steps are undone, never the current one; with no record it is refused.
- **An undo that would leave a later edit's person without the seat it puts them into** is refused, naming the edit to
  undo first.
- **Housekeeping deletes nothing while a release record cannot be read**, and the health says so (`store.house.unread`,
  yes or no); the builds it keeps are named by every readable release record, also of a build that did not load.
- **A scene whose build is not here opens read-only** with the reason, and refuses edits.
- A malformed aim or a scene file without its record is reported, never thrown on. The follow ends the undo history at an
  earlier adjustment beyond a new limit instead of setting it to the limit. The retired Fieldwork page conversion is
  deleted, and several second copies with it.

## 2026-12-10 · Component library step 5, piece D: the second review's fix round (on the branch, not released)

- **One table of people's aims** (`shared/person-aims.ts`) gives both the commands' argument schema and the check a stored
  scene is read with, so every aim a command can write reads back. At a station a hand rests, points at or touches a
  member; armrest and lap are for a person in a chair and are refused at a station with a plain message.
- **A scene whose build is not installed here** answers `state` and `history.list` only; every other command is refused
  with the reason (`read_only`), never an internal error. **Housekeeping still moves such a scene on** to the edition's
  current release by the normal follow, or keeps it with the reason.
- **A new cable tray or a new door or window** never takes an id the undo history names for another kind of part; **an id
  no undo can bring back is free again**, and the refusal names the undo that would bring it back.
- An undo refused because a later edit would be stranded names the newest such edit; an undone swap that would leave a
  later edit's person without a seat is refused the same way. A workstation id of the rule's full length works.
- **A release record repaired while the server runs** counts at the next housekeeping round, without a restart.
- Agent guide, operating Skill and [remote commands](80-reference/remote-commands.md): the id rule, `duplicate_part` and
  `id_taken`.

## 2026-12-10 · Component library step 5, piece D: the demo's workstations (on the branch, not released)

- In the demo, each operator desk and the supervisor's desk with its chair are one workstation (`workstation-a`,
  `workstation-b`, `workstation-s`): moving it moves the desk, the chair and the person in it; removing it removes all
  three, and one undo brings them back. Everything stands exactly where it stood, the people are listed in the same order,
  and the desks and chairs keep their ids. [Control-room demo](50-implementation/control-room-demo.md) and the agent guide
  updated.

## 2026-12-10 · Component library step 5, piece D: the REVIEW-D-3 fixes and D2 (on the branch, not released)

- **A scene whose build is not installed here** no longer answers its page's content and discover reads with an internal
  error: they say the scene is read-only, with the reason, as every other command does.
- The id rule's text in the agent guide, the operating Skill and [remote commands](80-reference/remote-commands.md) is
  precise: a tray may take a removed tray's id, a door or window a removed opening's; the hint names an undo only when one
  on offer brings the id back. A standing person's resting hand with a target is refused, never dropped unseen.
- [Deployment](50-implementation/deployment.md): repair the release archive before restarting, because a build that fails
  to load at a start is followed away and then deleted at the first round.
- **Housekeeping follows a scene on its tree of parts** (D2): every lock entry goes to its edition's current release, with
  the adjustments, aims, screens and cable ends renamed. The undo history goes the same way, an asset removed since and a
  person's earlier state included; an earlier state that cannot follow ends the history there.
- **A scene names its releases only in its lock**: step 4's `pins` beside the record are gone from scene and named-version
  files, and `store.house.pinned` with them ([workspaces, projects and scenes](50-implementation/scenes-and-sessions.md)).
- **A part removed before housekeeping comes back right** (review of D): what the scene and its undo history hold of it
  (who looks at it, what its screens show, where its cables end) follows its new release too, so an Undo after the round
  brings it back with every name on the new build. The history no longer keeps old builds named after a round, and an
  earlier state whose release does not open here ends the history instead of being moved
  ([workspaces, projects and scenes](50-implementation/scenes-and-sessions.md)).

## 2026-12-10 · Component library step 5, piece E2: the readers on the scene of parts (on the branch, not released)

- **Every server reader takes the scene's view**, built from the scene of parts; the record holds only the scene of parts
  and its history.
- **A cable that waits says why** ([remote commands](80-reference/remote-commands.md)): for a part not in the scene, for a
  port or socket its build does not have (the package's check of the connection's ends), or `no_place` for a port its
  build has but cannot place in the room. `layer.list` no longer reports `malformed`.
- **A saved assessment stores the scene of parts** as it was, and is replayed only on the exact releases its lock names
  ([assessment](50-implementation/assessment.md)). The golden fixture was written again in that shape, after a probe showed
  the same report.

## 2026-12-10 · Component library step 5: the second review of piece D (on the branch, not released)

- **A swapped part no longer carries the wrong names through housekeeping:** when a round follows a scene, the undo
  history ends at a swap to another edition whenever either edition renames a name the scene or its history holds of
  that part ([workspaces, projects and scenes](50-implementation/scenes-and-sessions.md)).
- **A new part never takes over waiting references:** an id that a cable end, a look, an aim or a screen show still names
  is refused ("still named by …") or skipped when the id is generated ([remote commands](80-reference/remote-commands.md)).
- **A round follows nothing while a release record cannot be read**, as it already deleted nothing then.

## 2026-12-11 · Component library step 5: undo history cleared when a scene moves to new releases (on the branch, not released)

- **Owner decision 2026-12-10 ("Yes, simplify"):** when housekeeping moves a scene to new releases of its assets, the
  scene's undo history up to then is cleared. History lists say "Undo history cleared: the assets moved to new
  releases.", and Undo answers that there is nothing to undo, with the same note; edits made afterwards undo as usual. A
  round that moves nothing keeps the history ([workspaces, projects and scenes](50-implementation/scenes-and-sessions.md),
  [remote commands](80-reference/remote-commands.md)).
- The machinery that moved earlier states through the renames is gone (about 190 lines less), and the id rule is simple
  again: an id the undo history names anywhere is never given to a new part.

## 2026-12-11 · Component library step 5: the cabling's command words (on the branch, not released)

- **`layer.set` speaks the scene's words:** `raised_floor`, `trays` (`{way, points, section, carries, label?}`) and
  `connections` (`{a: {part, port}, b: {part, port}, carrier, via?}`); `layer.connect` takes `{part, port}` ends and a
  `carrier`. `layer.list` answers `raised_floor`, `trays`, `connections` and ports with `part`. The old words are refused.
  Refusals renamed: `unknown_tray`, `unknown_connection`, `tray_in_use` ([remote commands](80-reference/remote-commands.md),
  [cabling layer](50-implementation/cabling-layer.md)).
- The cabling edits now change the scene of parts directly; the conversion they went through is gone.

## 2026-12-11 · Component library step 5: the bridge removed; answers say part (on the branch, not released)

- **The conversion between the scene of parts and the old flat scene is gone** from everything but the project package
  (`synergon-project/1`), which keeps its flat scenes until its next format. A new project's scene is written as the
  template makes it, so a new demo project keeps its three workstations (before, it lost them).
- **Answers say `part`:** `discover` lists `parts` (and its member rows `part`); the live-content answers (`screens`,
  `assigned`, `skipped`, `cleared`, `waiting`, `from`/`to`) name the `part`; the refusal for an unknown asset is
  `unknown_part`; a scene's own lamp settings are stored under `lighting.parts`
  ([remote commands](80-reference/remote-commands.md), [live screen content](50-implementation/live-screen-content.md)).
- The cabling page's demo example now gives what the code gives: 12.7 m in tray T1, 11.0 m straight under the raised
  floor ([cabling layer](50-implementation/cabling-layer.md)).

## 2026-12-11 · Component library step 5: several doors and windows (on the branch, not released)

- **A room holds any number of doors and windows** (at least one door). The refusals `one_door` and `one_window` are
  gone. Both drawings draw every opening, each with its own height and sill, and a door as wide as `double_door` with two
  leaves.
- **Every reader of "the door" reads each door:** `measure.clearance` measures every door and answers with the nearest
  (`door` names it, `doors` lists each), or one door with `door`; a door's edges are named by its id
  (`door-1/threshold`, `door-1/west-jamb`); auto-placement keeps clear of every door's approach, and a wall display of
  every opening; the screening binds each door's threshold (`door/<door id>`); design has one decision per opening, by
  its id ([remote commands](80-reference/remote-commands.md), [room layout](50-implementation/room-layout.md)).
- The saved screening fixture was written again for the new binding names; every number is the same.

## 2026-12-11 · Component library step 5: the scene page reads rooms made of parts (on the branch, not released)

- **Add object offers a workstation** (a desk and its seat as one part, placed at a free place for both:
  `workstation.add` without x and y), and each release row names the version this scene would place. **`library.for`**
  answers the same for agents: the build a new part of an edition takes in the scene, the locked one when the scene
  already stands on the edition ([remote commands](80-reference/remote-commands.md)).
- **The object list nests** a workstation's desk and seat under it and a seat's person under the seat. **Dragging** a
  desk or seat of a workstation in the plan moves the whole workstation; the panel's fields move that part alone. The
  panel shows a turn wrapped to −180° to 180°.
- **Walls, doors and windows** in the room's panel: the thickness of every wall at once and of each wall with openings,
  each door and window with its place from the wall's left end seen from inside, its width, height and sill; what is not
  set reads "by rule", with a way back to the rule; **Add door** and **Add window** on a chosen wall; any opening can be
  removed but the last door ([room layout](50-implementation/room-layout.md)).

## 2026-12-11 · Component library step 5: each wall its own thickness in 3D (on the branch, not released)

- The 3D view draws each wall with its own thickness (its own, else the room's, else the rule), the corners mitred
  where two walls' outer faces meet; with one thickness for every wall the picture is the one before, number for number.
  Each door and window takes its own height and sill ([room layout](50-implementation/room-layout.md)).

## 2026-12-11 · Component library step 5: packages /2, the data folders and the one-time wipe (on the branch, not released)

- Packages are `synergon-project/2`: scenes of parts, one dependency per release with its build pin and release digest,
  and the embedded release records. A `/1` package is refused with a plain message, and the package flat converter is gone.
- The store is `<data>/scene-1`, beside `<data>/store-facts.json`. The old store `rooms` is wiped once: by
  `bun run deploy --wipe-old-data` on the accepted code, after the self-check, on proof by step 4's marker and under a
  strict lock, or by the administrator's command. The health says `oldData` and `oldFolder`. The deploy checks each
  target's command list from its `version.json`. Runbook in
  [deployment](50-implementation/deployment.md#the-data-folders-and-the-wipe).

## 2026-12-11 · Component library step 5: the gate's fix round (on the branch, not released)

- **Undo history:** `scene.reset` is recorded under the key `poses` again, as before step 5; its parts are the entry's
  keys ([remote commands](80-reference/remote-commands.md)).
- **The screening's person:** `assessment.run` reports the population and posture of the person in the first seat in the
  room's order (the order the parts were added, as the object list shows it), and a display without its own operator is
  read from the eye of the operator at the first station in that order; the operator's eye view takes the same person
  when nothing is focused.
- **Comparing versions** reports room places, as `state` gives them: an asset's room `x`, `y` and `yaw` (a moved
  workstation shows as its desk's and seat's places), a person's `seat` and `sit` or `stand`; no stored `at`
  ([portable projects](50-implementation/scenes-and-sessions.md#gone)).
- **Words:** doors and windows in design decisions and in the room's panel are on the "south wall" (the side the wall
  closes), or "wall 3" (counted from 1) when two walls close the same side; wall ids stay internal. The agent guide and
  two pages no longer say an occupied seat cannot be removed: `parts.remove` takes its person with it
  ([several people](50-implementation/several-people.md)).
- Three helpers of the flat room (`openingSpan`, `openingProblem`, `openingWall`, with `wallRuns`) are deleted.

## 2026-12-11 · Component library step 5: the viewer's polish round, lane A (on the branch, not released)

- **No agent hints in the panel:** refusals lose "Use discover or the command's argument schema" and name walls, doors and
  parts in words. The room's only door cannot be removed: its Remove is disabled, with "A room needs at least one door".
- **Walls, doors and windows:** every wall listed, its thickness "Standard (0.10 m)" or "Same as all walls (0.30 m)" with
  "Use the standard" or "Use the all-walls thickness"; "Standard height (2.40 m)"; no "by rule". Each door and window is
  indented under its wall with its actions on one line, and its place is measured "From east end" (the end named by the
  compass from the wall's direction). The add controls sit below a divider: "Add a door or window · On [wall]".
- **Workstations:** a workstation's row in the object list is a row like the others, with its own icon, and picks the
  workstation. While a part of a workstation is picked or dragged the plan outlines all of it; Alt-drag moves the part
  alone, and the status line says so. Placement says what it moves and offers the whole workstation or the part alone.
- **Numbers:** one formatter, metres to the centimetre with a point ("3.90 m"), in text and in the fields; a field takes a
  comma too. **The plan** draws each wall at its thickness, the dimension lines and captions outside it.
- **Add object:** Workstation chosen first and naming the desk and chair it places; display names (a station by its kind);
  "(newest)" on the newest of several versions. With several doors the doorway clearance names the nearest
  ([room layout](50-implementation/room-layout.md)).
- **With the server's side (lane B):** no page shows a refusal's or a cabling problem's hint any more; a new door or window
  is sent with its kind and wall only and the server places it, or its refusal is shown as it is; the nearest door is
  named as the server names it; a move's warnings show as a notice; the Activity panel names a restored version.

## 2026-12-11 · Component library step 5: polish round, server and guidance (on the branch, not released)

- **Refusals that say how far, why and which** (the agent rehearsal): a joint setting beyond its travel names the end
  and its distance from the current setting; an opening's null on a field without a rule is refused by name; discover
  answers a workstation's desk, seat and person, and moving a desk or seat alone that parts them warns; layer.connect
  lists every port it skips with the reason and refuses an asset without ports or a `to` that is no cabling equipment;
  after project.restore undo says "Nothing to undo since the restore of version …", and an undo of an undo says there
  is no redo; the import conflict's hint names separateCopy: true ([remote commands](80-reference/remote-commands.md)).
- **New doors and windows keep their wall** (the designer's look): without an offset the server places one in the middle
  of the longest free stretch, 0.3 m from corners and other openings (opening_return, door_min_width 0.8 m,
  window_min_width 0.5 m in runtime-scene.toml [room]), or refuses: "No room for another door on the west wall".
- **Doorway clearance names the door** (name and wall); the viewing check lists "which way the seat faces" as not
  assessed.
- **Guidance:** the rehearsal's wording in the agent guide, the operating and assessing Skills and the remote-commands
  page; a refusal's message is for the person, its hint for the agent.

## 2026-12-11 · Component library step 5: the last polish round (on the branch, not released)

- **The switch decides the drag** (second design look N1): a desk or chair of a workstation, picked, offers **Whole
  workstation** or **The chair alone**; that choice moves both the fields and a plain drag in the plan, and **Option (Alt)**
  ("Alt" off a Mac) reverses it for one drag. The plan outlines only what will move, while picked and while dragged; the
  card says it in one sentence that follows the switch, and the status line the same
  ([room layout](50-implementation/room-layout.md)).
- **The warning in words, with Undo** (N2): a desk or chair moved away from its partner reads "Chair, desk A is no longer
  at Operator desk A, so Operator D no longer sits at the desk." with Undo; the server's warning is worded so
  (`chair-a is no longer at desk-a, so …`), and the page leaves out the agent's "Move workstation-a to …".
- **A door never swings across another** (S-a): a door the server places keeps clear of every other door's swept quarter
  disc, on any wall; it is moved from the middle by `door_swing_step` (0.01 m), narrowed to the least door, or refused
  ("… its leaf would hit Door 1's when both are open"); `door_swing_segments` (16) in runtime-scene.toml [room].
- **Where a new opening went** (S-c): + Door or + Window opens that wall's fold on the new opening, marks it a moment and
  says "Door 2 added to the west wall, 3.75 m from its south end" with Undo; the page leaves "or give an offset and width"
  out of the wall-full refusal (S-b).
- **Names and lines** (S-d, S-e, S-f, L-a, L-e): a new workstation's parts are "Desk, Workstation 1" and "Chair,
  Workstation 1"; the Add object row reads "Desk and task chair · v1"; the Activity panel reads Restored version “Two doors
  and a window” (11 Dec, 09:30); a wall's openings are listed in order along it; "75°" without a space.
- After-screenshots in `work/component-library/step5/gate/designer/second/after/` (not committed).

## 2026-12-11 · Step 5's last polish round: every word built from the scene (on the branch, not released)

- At the owner's question "generic or hard-coded?", the round's words now come from the scene by one rule each, and the
  tests use rooms and workstations no template holds. A part is named by its release's kind (shared/scene-words.ts
  `kindName`: the kind's word for a station, desk or display, the release's own label for equipment and furniture), so a
  new workstation's parts are "Desk, Workstation 1" and "Task chair, Workstation 1" (not "Chair, …"), a station seat's
  "Station, …"; the switch reads "Task chair alone", and the card, the status line and the Add object row
  ("Desk and task chair · v1") use the same words. A server's message reaches the page through `sceneWords` (ids as
  the parts' labels, the walls' and openings' names; no agent's instruction), and the parting warning ends "…, so
  <person> no longer sits at it". The swing test adds a hexagon with a double door; a workstation test places every desk
  and seat pair the library offers ([room layout](50-implementation/room-layout.md)).

## 2026-12-11 · Component library step 5 released (05f15b0), seen on the public site

- Rooms made of parts ([D-81](20-decisions/decision-log.md#d-81)) are live: release `20261211T055827Z-05f15b0`, on the
  owner's "Yes, release step 5". The health reads `synergon-scene/1`, store `scene-1`, every stored scene opens, the
  self-check is done; the homepage and the shared example's nested object list and room were seen in a headless browser
  with no page error. The shared library's placement is on Leitbild's main (`a13694335`).
- The old `rooms` folder is kept (`oldData: kept`) until the owner's separate yes to `bun run deploy --wipe-old-data`.

## 2026-12-11 · Old room data wiped on the public server (421d14d)

- On the owner's word ("wipe all old data"), release `20261211T072327Z-421d14d` ran with `--wipe-old-data`. The health now
  reads `oldData: wiped`, `oldFolder: absent`, store `scene-1`, self-check done. That removed every scene saved before
  step 5, demo or not, and step 4's `copy-before-releases`.
- Two test gaps showed only on a wipe build and were fixed first, each released on its own because a wipe deploys only the
  live commit: the release self-test now expects the wipe refused on its fresh test folder (9256b6d), and the switch-back
  test's stand-in releases drop the wipe flag (421d14d).

## 2026-12-11 · Component library programme closed; the public seat cap corrected in the guides

- The owner dropped step 9, the pump wear study, and the programme closed with steps 0 to 8 released
  ([D-82](20-decisions/decision-log.md#d-82); the plan).
- Corrected: the Agent guide, `remote-commands` and the `assessing-synergon` Skill said the public site refuses
  `assessment.check` beyond 4 seats; the cap is 6 since the task-chair seats (`assess.caps.seats`,
  `assets/manikin/params/runtime-assess.toml`). Found in the demo rehearsal of 2026-12-08 and left uncommitted until now.
- Tidied: merged worktrees and branches of the programme and of design mode removed in both repositories; two stray local
  test servers stopped.

## 2026-12-11 · Close-out released (8e1c1d0), seen on the public site

- Release `20261211T091320Z-8e1c1d0` on the owner's "Yes, release it": the Agent guide served at `llms.txt` now says the
  public check takes at most 6 seats, and the decision log shows D-82. The health reads `ok`, the old data `wiped`, the
  self-check done. Its first full check failed three tests while the machine was busy (two time-outs, a crashed test
  browser); each passed alone and a second full check passed.

## 2026-12-11 · A restore brings back the whole scene; room panel polish; package copy (on branch restore-and-polish, not released)

- **Restore, design decisions included:** restoring a named version wrote the version's scene but kept the design
  decisions made since. Now the scene comes back exactly as saved, its decisions included; only its id and revision are
  the live scene's (`server/project-store.ts`; the test in `server/project.test.ts` failed before:
  [design mode](50-implementation/design-mode.md)).
- **Room panel** (the designer's later items, [room layout](50-implementation/room-layout.md)): opening numbers close up
  (a generated id is named by its place among its kind, so the only door left reads "Door 1"; + Door takes the next
  number); a folded wall reads "Door 1 · 0.30 m"; a link back to a standard always follows its line on the left; an
  object row's tooltip names its release as Add object does ("Video wall · v1").
- **Rehearsal F12:** `person.report` with `what: "aims"` for a standing person gives the head's turn and the pointing arm;
  the guide says so, and that a screening run's `sceneId` is the scene's portable id.
- **Package copy:** `shared/components` is Leitbild's `packages/components` at `dc09a75f7` (n1 to n3, `HEX` exported);
  `shared/scene-rules.ts` takes the lock digest's pattern from it.
- Left for later: the object list folding (L1), a hint for a workstation dropped on standing people (L6), a fixed
  standard door height (L4: no sourced value in `runtime-scene.toml`; the head is `door_head_share` up to
  `door_head_max`, both invented), the one-pixel mitre spike (L-d), the Activity list's command ids (L-g). The scroll
  jump after a drag (L-f) did not reproduce.

## 2026-12-11 · Facility-planning leftovers closed

- The statement log of 6 December, the data-model choice and the `records-reader` branch are closed
  ([D-83](20-decisions/decision-log.md#d-83)). Fieldwork's review closed the same day with its step 4 part 1 live
  (Fieldwork 4df5952); the rest of that review is dropped.

## 2026-12-11 · Restore fix and room panel polish released (3922c62), seen on the public site

- Release `20261211T130029Z-3922c62` on the owner's yes to the simplest-resolution plan: a restore brings back the whole
  scene as saved, opening numbers close up, folded walls show their thickness, one layout for "Use the standard", release
  tooltips, and the component package copied from Leitbild `dc09a75f7` (live in Leitbild as `a51c600c5`, with one value
  for each plant kind and key). The health reads `ok`, the self-check done; the decision log shows D-83; the shared
  example opened in a headless browser with no page error.

## 2026-12-11 Ceiling lights at given positions, trunking without the cabling layer

`ceiling.at` (a list of `[x, y]` metres, 1 to 64, or null for the grid) added to `lighting.set`, validated, drawn (merged to at
most 12 light sources), shown in the room panel; wall trunking is drawn as white channels while the cabling layer is off. Page:
[lighting](50-implementation/lighting.md).

## 2026-12-11 The rig lab: a whole room modelled from photos

On the owner's request, the lab where the rig stations stand was modelled from two site photos (and one older photo for
the architecture) by a team of agents working in parallel: two independent measurers, an evidence and masking agent, a
code architect, two platform builders, a furniture modeller, a renders agent and a fresh reviewer. The room is a script
of scene commands, `scenes/rig-lab.toml`, run by the new `bun run rig script` and tested on every check. New in the
library: `wall-display@3` (70-inch, measured), `sit-stand-desk@1` and `@2`, `bookcase@1`; four tests that counted the
library's builds now follow the editions table. Two of the coordinator's early readings of the photos (which
configuration photo B shows; where it was taken) were wrong and were caught by the agents. Section:
[the rig lab](76-rig-lab/overview.md). The weekly usage limit was near its end throughout (park point 99 %). On the
owner's word ("add people, then release, push and deploy. Keep the current default demo room, and put this room under
workspace Michael and project RemoteRig") an operator was seated at each rig, the work released, and the scene made on
the public site in workspace Michael, project RemoteRig; the default demo room is unchanged.

## 2026-12-11 · One link for a workspace, project or scene

- `/workspaces/{id}` now takes a workspace or project id as well as a scene id, and opens the most recently changed scene;
  "Copy link to this …" in each breadcrumb menu; `link.for` and `bun run rig link <id>` for agents. First built as `/open/{id}`,
  changed to the existing address so that no web-server configuration changes (Caddy already serves `/workspaces/*`). See scenes-and-sessions.md, "Links".

## 2026-12-11 · Rig lab and links released (b3f226d, 0e28a09), seen on the public site

- b3f226d (the rig lab, rebased onto 3922c62 after a refused push) and 0e28a09 (links) are live. The room was made on the
  public site in the owner's workspace, as the scene Rig lab, by the scene script; the public site's 10 writes a
  second stopped the script at step 10, and the rest was sent paced into the same scene. The default demo room is unchanged.
- Live look: the workspace's, the project's and the scene's links each open the Rig lab; an unknown id answers 404; the
  workspace menu's "Copy link to this workspace" showed the address in a selected field where the browser refused the
  clipboard. Anyone with a public link can edit the scene (there is no view-only link yet).

## 2026-12-12 · The shared coolant pump: taken apart, a job on it, and a simulation (branch, not released)

- **Take apart** on the component page: any model with a `[ways]` table comes apart part by part, in an order its own facts allow; the check
  moves every part along its way and refuses a meeting.
- **Jobs**: `jobs/<component>/<job>.toml`, held against the component's facts and the model. The first: the pump's shaft seals replaced, 19
  steps, with a briefing that covers its answers until the crew has said them.
- A maintenance planner (agent) planted 31 mistakes in the job: 23 passed the check. New rules: lists of conditions come true in the order
  they are listed, a critical step has a hold of its own, nothing is said before it can be known, an opening is covered in the step that
  makes it, two people at every lift. Now 23 are refused and the 6 that cannot be seen are listed as such. Seven points of the job itself
  were wrong or dangerous and were corrected; three lists of the shared pump were corrected with them (Leitbild fb53e3bcb).
- A designer (agent) refused the page first: the moving part did not stand out, the briefing gave its answers away, keyboard users lost their
  place, the open pump was hardly visible. All corrected.
- **Run**: the pump in a small simulation, on the tested prototype of the preparation work. It follows two measured trips of a plant.
  The first version stood still on a fast screen: steps shorter than 0.05 s were rounded away. Found by looking, now a test.
- A second look by a pump engineer and a designer (agents). The engineer found the physics right and these wrong: the heat of the rotor's
  slip was missing (a low voltage cooled the windings), the band of the seals was drawn from its two ends only, and one sentence told the
  crew to bring water back to hot seals. The designer refused warnings that vanish, a curve that went flat at the top of its scale, and a
  panel that hid half its curves on a laptop. All corrected: a lasting list of what happened, scales that grow, all seven curves in view,
  the model cut open, and what is too hot coloured on it. Of 41 mistakes planted in the model the tests now find all but one, which changes nothing that can be read.
- **See and reach**: who can see and reach the seal bolts through the openings of the motor stand, at which platform height. Both a small
  woman and a tall man see all bolts of the first seal from 0.96 to 1.10 m below the openings; nobody reaches them by hand. Two rounds of
  review (a designer, an ergonomist, then one fresh look at both) cut the page from three people, two switches and a table to one answer, one
  slider and two people, and found what the first version left out: bending has to stop somewhere, seeing all bolts means going round the
  openings, and one of the four openings has the outlet pipe under it, so nobody can stand there on a low platform.
- **The list**: 29 types of the plant simulation, without shapes, with what the simulation falls back on and what each plant states. The pump
  links to the demo it runs in; in Leitbild the pump's faceplate links back ([D-84](20-decisions/decision-log.md#d-84)).
- Looking at the pages once more after the last change showed that a new style had broken every fact list; no test had seen it.
- Full checks on the branches, 2026-12-12 and 13: Synergon 0 failures and 1 warning (13 records of the old rig read by nothing), Leitbild 0 failures.

## 2026-12-13 · The coolant pump released, on the owner's word ("Yes, release both")

- Everything above, together with Leitbild's side. A repair of Leitbild's plant went with it: its steam generators held 245 t of water where a
  published study gives 160, found when its credibility check was made to run again. The plant types were copied once more for it.
- What it costs, told beforehand: saved scenes lose their undo history once; saved runs of Leitbild's demo plants no longer open.
- Live since 03:13 (Leitbild 86bb15321, its wiki b2fbb888) and 03:55 (Synergon 68d2789), and seen there. In the Halden demo all four pumps
  stop when offsite power is lost at two minutes and stay stopped; a pump's panel links to its component page, and that page links back to the
  demo. The pump's facts, the seal job, see and reach, and the run work at `/components/#reactor-coolant-pump`.
- Synergon's first try broke off before the switch: after five SSH logins within seconds the server's port 22 no longer answered this Mac,
  and it answered again when tried 12 minutes later. The server keeps no ban list, so the likely cause, not confirmed, is the intrusion
  prevention switched on in the home network the day before. The second try sent every command over one login and went through in 11 s.
  `tools/deploy.ts` itself still logs in once per command.

## 2026-12-13 · The release tool logs in once

- `bun run deploy` sends all its commands and the upload over one SSH login instead of one login each ([deployment](50-implementation/deployment.md)),
  after the cut-off deploy of the night. Tried against the real server with ten read-only commands: one login, 0.1 s each after the first.
  The switch-back test checks that every command and the upload use it. The next release is its first full use.

## 2026-12-13 · A link to any view of a component, and a panel as wide as its reader wants

- The owner: "i want to be able to directly send people URLs launching into certain functoinalities on a component", universal, without a
  separate button for each; and a panel that can be resized and folds away. Five specialists looked at it in parallel (addresses, looks,
  what senders and receivers need, could it be simpler, how it breaks); the simpler one's working trial became the base.
- One address, one picture: [the component page](50-implementation/component-page.md) keeps what it shows in its address and draws itself from
  that, so a link to any tab, part, fact, cut, step, briefing, run or reach case exists by itself, and for what is added later too. A link icon
  beside the title copies it. Not asked for, but missed otherwise: one fact, what was set, where somebody has turned the model, and a
  plain word when a link names something that is gone.
- Old links to a job, a run or a see-and-reach case (`#<component>/jobs/…`) no longer work; `#<component>` and `#<component>/<part>` do.
- Put right on the way: the page stayed at "Loading the model." when something was chosen too early; the camera moved by itself seconds after
  the model stood there; the picture was empty while its size changed; Back kept the cut of the view before.
- Three fresh reviews (code, looks, simplicity) then found what a first version gets wrong: links in the panel that still held the address of
  before and so undid what had been set, a linked fact or part out of sight on arrival, a desk that left the picture when it was raised, and
  phone links to a run or a job that did not say which component they are about. All put right. Furniture is now framed for the room its
  adjustments can need, so that nothing moves while somebody adjusts it.
- `tools/component-links-check.ts` opens every kind of view of every component cold and compares it with the one reached by clicking.

## 2026-12-13 · Component links released (dabe750)

- On the owner's word ("Yes, release it"): the links and the resizable panel are live at `/components/`. The full check passed on the released
  commit (73 results), and the upload and switch went over one SSH login in 13.5 s, the first real use of that change.
- The link check, pointed at the public site for the coolant pump, the sit-stand desk and the wall display, found no fault once it waited as
  long as a real connection needs (its own limits are for a local server). Copy icon, resize, fold and the remembered width were tried there too.
- Measured on first visits with nothing stored: the pump's model after 1 to 2 s, the person beside it after 5 to 8 s, the person's finest
  textures after 10 to 13 s (10.7 MB in all). The first press on Run waits about 0.35 s for the simulation's file. None of this is new.
- Seen, not changed: until its script has run (0.4 to 1 s on a first visit) the component page shows the homepage, because both are served from
  the same file; scene pages are served that way too.

## 2026-12-13 · No homepage before a component or a scene

- The owner, on the flash seen after the release: "Yes, fix and release". Every page is served from one file that holds the homepage, so whoever
  opened a link saw the homepage until the app's scripts had come: 0.4 to 1 s on a first visit, 2.7 s at 1.6 Mbit/s.
- `viewer/room.html` now hides it wherever an app opens (components, scenes, projects), and shows the word "Opening…" if the wait passes 0.6 s.
  The homepage itself is as before. `tools/room-home-check.ts` holds the app's script back and looks at each address; it fails on the old page.
- Released as f8b2f6a (full check passed, 73 results; upload and switch 14.1 s). Seen on the public site on first visits, at normal speed and at
  1.6 Mbit/s: no homepage before a component, the list of components, a scene or the start page; the homepage itself unchanged.

## 2026-12-14 · Messages clear of the view tools

- The owner, on what was seen while checking the last release: "fix the notice overlapping the toolbar and release". The card "Placing people"
  stood beside the view tools wherever the window was wider than 1000 px, but whether it fits there depends on the drawing, the panel and the
  text: it covered the tools in 7 of 19 sizes tried. The lasting error line had the same fault in 28 of 38, and on a phone every notice did.
- One rule instead of a width: whatever says something at the lower edge stands above the view tools, and a notice above the card while both
  show. `tools/room-workspace-tools-check.ts` tries all three, alone and together, at eleven widths; it fails on the old styles.
- Released as b5a80e3 (full check passed, 72 results and the one old warning; upload and switch 12.7 s). Seen on the public site while seven people were loading,
  in a window of 1280 px and at phone size: the card stands clear above the view tools.

## 2026-12-14 · Before the next components: repairs, and one instruction to make them by

- The owner asked what is left to do on the coolant pump, whether lessons, documents, process and data model are ready for more, and for ten
  components to make next. Six agents looked, three others attacked the plan, and the owner said: "do everything on one batch". Ten trial
  descriptions had shown that the data model holds; what was missing is below.
- **Gone:** the generated wiki page per edition (17 pages, and `bun run wiki library`). The component page shows the same values.
- **Checks:** every solid of a product that comes apart is closed, and no part reaches more than 0.5 mm into another (C-128: it found two such
  places in the pump's motor); one part per node of the model; a size that a component states and its model is drawn with is one number (`fact` on
  the parameter record); every connection has its place in the model, and what comes out has a mass. A run of the check builds the library once and
  copies it (C-129): the server tests take 79 s instead of 323.
- **Component page:** sources are links, and a value's evidence leads to its source; a reading of a run can move a joint, and a part turns about its
  joint's own axis (C-130); a simulation may name its speeds; see and reach also answers for work in the open, and over a part in front.
- **Shared description:** the pump's motor and seals have their own names; a part says how many of it there are and what one weighs; 14 more units.
- **Coolant pump:** start-up 11 s at full voltage and 21 s at 80 %, from our own model (Leitbild's plant keeps its 20 s); the main flange as the published drawing has it;
  places for all seven connections. The seal job names studs, nuts and tensioner, the deck, rails and two hoists, after a reading by an agent in the
  part of a planner; it says that nobody from the trade has read it. The motor's outside was redrawn: a designer who was shown both versions
  without being told which was which called the old one "not good enough" and the new one good enough.
- **How to make one:** the skill `making-components`, one file with nine steps, the standard and the lessons of the pump. One set of asset rules
  (`40-method/asset-contract.md`). `bun tools/component-sheet.ts <id> …` photographs any components whole, cut, apart and close up.

## 2026-12-15 · An emergency ambulance, shared with Leitbild

- The owner: "make a shared Leitbild / synergy component of a representative Norwegian ambulance including relevant interior equipment", with
  specialised agent teams and "a demanding visual credibility critic agent … not over-engineered, but not comically simplistic".
- `emergency-ambulance`: a long panel van with a high roof built as an EN 1789 type B ambulance, as Norwegian services run them. Its equipment
  is in the model as parts: stretcher and loading table, monitor, suction unit, chest compression device, fixed and portable oxygen, bags,
  carrying chair, scoop, extinguisher, sharps box, seats. Leitbild holds the facts and their sources; its dispatch pack links an ambulance unit
  to the page. No published inside of a finished Norwegian ambulance was found: the layout is our own, and the page says where it is tighter
  than published ones and what the rules ask for that is not drawn (the word AMBULANSE and the 113 sign: models carry no text).
- One job: changing an empty oxygen cylinder at the rear doors, from a work platform 0.46 m high, in nine steps; see and reach answer for the
  small woman and the tall man. Nobody from the ambulance service or the gas trade has read it yet, and the job says so.
- Two review rounds (engineer, ergonomist, designer, fresh each round) and a visual critic: all four said fit to publish, or good enough to
  show, in the second. Left: the reach margins are at the best lean; the extinguisher is reached only from inside; two page faults of the designer's.
- The model: 137,638 triangles, 80 of 80 draw primitives, 3.92 of 4 MB. Taken apart, every part ends on the ground.
- **Kit**, for every component: clear materials (`opacity`, from the battery lane); a part's first view in its spec (`from`); taken apart, the
  page looks from where the parts come out and shows nobody beside it; a work platform drawn standing on the ground; the reach picture from the
  side with the clearest view; `generator/panels.ts` for curved sheet and soft things; three job rules (nothing shown that is off, two people at
  a critical step, no answer before what is above the part is off).
- The full check stopped on one server test: every asset of the library was to find a free place in the furnished demo room, and the
  ambulance (6.8 × 2.4 m) fits nowhere among its furniture, turned or not; adding it there is refused, as it should be (`no_free_place`). On the
  owner's word ("widen the test's rule"), the test now asks a free place in the furnished demo or, where it leaves none, a refusal there and a
  place in an empty room (`server/room-place.test.ts`). Larger plant (a diesel set) will meet the same.
- Released on the owner's word ("merge and release", then "release now, batch work too"), together with the batch work it was built on: the repairs
  of 2026-12-14 above, up to the coolant pump's finished seal job. The rest of the batch follows in its own release.
- Released: Leitbild 9ee770e58 (release 20261215T054925Z, its deploy's first use of one SSH login: went through) and Synergon as 539f9be (full
  check passed, 75 results; upload and switch 12.8 s). Seen on the public site: the ambulance's page and its job open in about a second, and the
  coolant pump's page and seal job as before; the catalogue lists both.

## 2026-12-15 · Ten plant components in one batch, shared with Leitbild

- The owner, on a plan for ten components after the coolant pump: "do everything on one batch". Each was built in a lane of its own by one
  agent, read by an engineer and a designer it did not know, mended, checked and merged; the skill `making-components` was the only brief.
  Leitbild holds the facts and their sources, Synergon the models, jobs and pictures.
- **The ten, and the job each carries** (written for understanding and planning; nobody from the trades has read them, and each says so):
  motor-operated gate valve with its actuator (opened by hand when power is lost, 9 steps; a run of the motor at 100 to 60 % voltage); vital battery (replace
  one cell, 22); switchgear cubicle (make a motor's circuit dead, and live again, 18); service water strainer (lift the cover, clean the
  screen, 17); cooling water heat exchanger, plate type (open, clean and test the plates, 21); main steam safety valve (overhaul, 28);
  cooling water pump (replace the mechanical seals, 25); trip-and-throttle valve (reset by hand after an overspeed trip, 12); emergency
  diesel generator with its injector (change one injector, 17); vertical service water pump (lift out the column, 37).
- **Where they depart from the plan:** the exchanger is a plate type; the diesel is a set of about 3.2 MW; the safety valve is drawn to a
  maker's boiler valve of the same seat and lift; the trip valve has no run. Lift weights marked `computed` are our own sums from the drawn parts.
- **Kit, for every component:** castings as distance fields (`generator/field.ts`); a step may turn joints (`set`, `leaves`) and keep parts
  whole in its cut (`whole`, on a component too); a lift weighs the part with what rides on it; work on a part that came off is shown
  where it was put; a model that reaches below its own floor stands on that floor; cards name a repeated component's part by its path.
- **The ambulance's stricter job rules, merged in,** found ten faults in five of the ten jobs; all are mended. The strainer gained a fact:
  its slings hold the dome before the bolts of its ring come out. Four mistakes the check could not see (one person alone) are seen now.
- **What is faded is drawn by its nearest surface alone.** All layers through each other made a tangle of the diesel; the look of every
  component's chosen part changes with it, the coolant pump's too.
- **All 235 job steps were photographed and looked at** (`bun tools/component-sheet.ts <id> --jobs`), after two steps of the diesel showed the
  exhaust pipe instead of the injector and neither reviewer had met them. It found more of the kind, and four general rules mended them:
  the camera takes in where a part was and where it is put, no longer the whole width of the machine; under a cover the later steps look
  at their own part, from above; a cover lies on the highest places under its edge (the cooling water pump's cut through the casing);
  and what holds the lit part is not left out (the safety valve's disc came off a spindle nobody saw).
- **Faster:** a cast body builds two to three times faster with the same result (the cooling water pump 40 s instead of 118, all 28 editions
  147 s instead of 284). 27 of 28 models came out identical to the byte; in the safety valve 35 of 130,280 triangles moved by 0.03 mm at most.
- The one server test that failed asked a free place for the diesel (8.9 × 3.2 m) in an empty room of 8 × 6 m; it now gets an empty room
  made for its own size. The app was right to refuse it and to say "enlarge the room".
- A second test fault, in the live screen check: it read a saved picture as soon as its name was there, before the file was whole (12 of 12
  tries). It waits for the end of the picture now.
- **A check on a busy Mac** (other sessions at work, load 10 to 20) failed three tests that had passed an hour before, and each had a reason of its own: the links
  check read the panel while the page was still on its way to the next address (the page now says so, `__components.going`; reproduced with a
  browser slowed six times, then six runs clean); the test that builds every model afresh had two minutes for 28 models (now 20 s a model); a reading
  time of 50 ms by the clock is now 500 ms, in Leitbild too. The owner: "take that into account for your testing and priortize deployment to prod. we
  can do load-related tests later when it is quieter". So the release's check ran with `CI=1`: longer waits, no frame rate and no count of what a
  second visit builds again; both had passed in the first full check of the day.
- **Released** on the owner's word of the same day. Synergon `f90bbad` (release `20261215T124659Z-f90bbad`; check with `CI=1`, 85 results, none failed; upload and
  switch 22 s). Seen on the public site in headless, muted Chrome: the ten pages, the coolant pump's and the ambulance's, each at one step of its job too, ready in
  0.4 to 3.0 s without a console error. Leitbild `7a9b6509a` (release `20261215T162248Z-7a9b6509a8`): its library holds the facts of all ten, the same files as
  here; its front page opens without a console error. No plant item in Leitbild names one of the ten yet, so its screens look as before: only the
  coolant pump's panel links to a component page.
- **Leitbild took four deploys**, three of them stopped by a test that depends on the clock, none by the app or the components: a sync held for 12 s is answered
  early when the warm-up ends, 30 s after the process starts; two tests had a limit of 30 s of their own; a run nobody holds is closed after 30 s while a test
  still works on it. The first and third were reproduced and mended; 179 hang limits of 15 to 60 s became two minutes. The fourth ran on a quiet Mac: 35 minutes
  instead of more than an hour.
- Owed on a quiet machine: the frame rate and the second-visit count on the released commit.

## 2026-12-15 · Wheel loader: the frozen block-out, and a clearance check that looks between the limits

- The wheel loader stands as a block-out: 107 nodes on their real pins, one plain body a part. Arms, bucket, bend, rear axle, door, levers and
  pedals move; the rest follows by the linkage rule. Heights, reaches and angles meet the published numbers within 6 mm and 0.2 degrees, except the
  digging depth with the bucket fully dumped (1.33 m, published 1.40 m). The pins are fitted by us to those numbers; they are not published.
- After an auditor's and a picture critic's first round the outlines were read again off the maker's drawing: lift cylinders under the arm plates,
  the towers flaring to the joint, one closed hood, flat lamps, the door hinged in front, the lock bar low on the front frame, the rear camera in
  the grille.
- `tools/clearance.ts` now looks at each joint between its limits too, takes followers along, and tries two joints that lead one linkage at every
  combination of their steps. Its first run on the loader named 24 places that touched; none is left. What it cannot see stands in the
  [asset contract](40-method/asset-contract.md). The renderer takes followers along as well, and a check says so ([checks](40-method/checks.md)).
- Open: form and masses of the solid stand-ins (hood, tanks, cab, counterweight, engine) are the modellers' next work, so the part's check is
  not green yet.

## 2026-12-15 · Wheel loader: a machine that can be driven, and its case on the wiki

- The owner: a model of one particular wheel loader, faithful in form and behaviour, without the maker's name or signs, under a fictional make; fully
  functional, for training operators and for a pre-job brief; controls better than sliders; by keys and by game controller; a simple way for guests;
  and "make sure that the modeling … is fully documented as a case on the wiki".
- `wheel-loader`, Grovberg HAL-220: 31.6 t, bucket 5.2 m³, 42 parts. It is looked at, cut, taken apart, moved and driven. Outside sizes, speeds,
  tipping loads and reach meet the published numbers; digging depth with the bucket fully tipped is 66 mm short. The pins are worked out by us, and
  gearbox, pumps, most of the engine and all that no picture shows are our own design, and say so.
- **Driving** (`simulations/wheel-loading`, `shared/ground.ts`): gravel that keeps its amount, wheels that spin, an engine that is held down, a machine that
  can tip over. Honest on flat ground and to about 5 % slope; across a slope it never tips. Cab, outside and rear view; sound made in the browser.
- **Controls for every driven machine:** one see-through line over the picture, after the owner's first trial ("the view is too small and not usable");
  keys, mouse and game controller by one rule, the newest hand has the levers; four arrows and four digits for guests.
- **Lessons:** a job may be driven, and the run says when a step is done and when a mistake is being made. One guided round for guests, six lessons, a
  one-page brief. Scripts have driven them; no person has.
- **How it was made:** yardstick, plain model that drives (one hour), one sweep of all movements, freeze (three and a half hours), five modellers at once
  with a picture critic's lists. The case: [overview](77-wheel-loader/overview.md), [how](77-wheel-loader/how-it-was-done.md),
  [accuracy](77-wheel-loader/measurements-and-accuracy.md), [driving](77-wheel-loader/driving-and-lessons.md), [reviews](77-wheel-loader/review-and-lessons.md).
  Eight lessons: [L-60 to L-67](60-lessons/lessons-learned.md#l-60).
- **Joined:** 136,478 triangles, 87 draws, 3.6 MB. One sweep of 210 positions found one touch, 3 mm, mended. Every part weighs what its estimate allows; together with
  what is not drawn 31,550 kg, as published.
- **The last review:** "an operator would accept this machine as the original's twin in form and movement", fit for a public site after two repairs (gravel
  past the lorry's tail was told as "spilt 0"; gaps in the wiki). Both made, with a test for the first. Nobody has tried a real controller or listened to the sound yet.
- Any key of a driven machine starts a run that waits; at the end of a round the outside view rises, to show what lies on the lorry.
- The owner, trying the component page: "raise limit, make bucket and arms come-apartable, then push and deploy". The limit of draws is 87 for this asset; its pins are
  parts of their own, and 22 of its parts come off in 29 steps with nothing in the way (`tools/ways.ts`).
- An address in a list of sources reads "link" on the component pages and no longer the site's name.
- The last full check failed once, on the sound: with the stones as chance has them, 2 of 60 runs passed what a loudspeaker can. The sum of the voices now has an
  upper bound that nothing passes, and the test tries it with every stone as large as it can be.
- Released: f3062db, after a full check without a failure. Tried on the public site: all 29 steps of taking apart, and the guest's round driven with real keys
  (6.9 t on the lorry in 30 s), no page error. Not tried by anybody yet: the sound by ear, a real controller, the guest's round by a person who has not seen it.
- Open: nobody from the trade has seen it; a rig does not drive it yet; no lesson on the remote station and none on the walk round the machine.

**The same evening** — The owner drove the released loader and named five things; all five are changed ([driving and lessons](77-wheel-loader/driving-and-lessons.md)).

- "it moves a bit and then seems to be dragging, as if it has the handbrake on", "cant steer and drive at the same time": the page kept time and read both keys; the driver of the simple way was too careful.
  He now rolls on, stays in gear between presses, turns round in half the time, goes 12 km/h instead of 8, and gives accelerator while he steers (a full bend from cruising in 1.3 s, before 2.3 s).
- "the sound is super-annoying, needs to be much more subtle and low-rpm like a diesel engine": an octave lower, muffled, some 16 dB quieter to the ear, no pump. With so little sound the upper bound made earlier that evening is not needed and is gone.
- "the mountain of gravel gets in the way": gravel sinks out of the line of sight, the wall goes, the lorry is seen through.
- "swtich between 1st person and 3rd person view": cab and outside stand side by side in the simple line.

**21:08** — The owner's second drive, on the trial copy: "smoother and the sound is better for sure, but occasioanlly the wheels stop turning even thou the digger is still moving". The wheels did stand for half of every turn, also in the released version; mended and tested ([what went wrong](77-wheel-loader/how-it-was-done.md#what-went-wrong-and-how-it-was-put-right)).
Also on their word: gravel is heard when it is dug or poured; the button says *Continue* instead of *Go on*, and pulses while the run waits.

**21:15** — The owner's third look at the trial copy: "the gravel sounds like gurgling water. also when i use the buttons at the bottom (dig , carry etc), it often goes to pause. something funcamentally wrong there. fix and might it right for a novice user".

- The page waits when its window is left. It listened in a way that also heard every button lose the keyboard to the next one: so each second click paused the run and let go of the keys. The check had clicked by script, which moves no keyboard; it now clicks with a real mouse, all buttons twice, with an arrow held ([what went wrong](77-wheel-loader/how-it-was-done.md#what-went-wrong-and-how-it-was-put-right)).
- For a novice: any button or drawn lever starts a run that waits; a second press on Carry no longer stops it half way; Dig says when the bucket is down already; "Paused" says how to go on.
- A stone was a short tone that fades, which is what a bubble is. It is now a crack of noise: the strongest frequency stands 13 dB above the middle one instead of 45.
- Released: e85603c, on the owner's word, after a full check without a failure. Tried on the public site with a real mouse and real keys: sixteen clicks and presses on the buttons, none of which paused the run by mistake; the guest's round (7.2 t on the lorry in 30 s); the wheels turn in every picture; no page error. Not tried by anybody yet: a real controller, a phone, the round by a person who has not seen it.

**21:53** — The second reader's corrections are in: 134 of 153 facts of the wheel loader held against their sources, 12 put right, worst the load in the bucket (9.0 t by the maker's chart, not 10.4 by the rule of the trade). Changed in Leitbild first (fa7920019, not released yet), copied here. [What was wrong](77-wheel-loader/measurements-and-accuracy.md)

**21:59** — The wheel loader's large screen in the cab is alive: the load in the bucket and what is on the lorry, and while it backs, its rear camera, mirrored as such screens are. The mirrors outside have a glass of their own that shows sky and ground. Seen when the driver looks to the right-hand post; the second picture is drawn only then. Still 87 draws: the small screen became part of the same node.

**22:36** — The wheel loader helps a guest on to the lorry, on the owner's word ("Yes, help steer"): with a load up and the lorry ahead, the driver of the simple way steers to its middle and stops there; who steers has the machine. [Why and how well](77-wheel-loader/driving-and-lessons.md#the-simple-way). The real levers, the controller and lessons 1 to 6 are as they were.

## 2026-12-15 · Finishing round on looks: four of the ten components, and every cut

- **Cuts, every component:** parts that touch in a cut now differ in shade, each in its own colour (`viewer/src/component-cut.ts`). Before, steel on steel ran into one beige face. The shade
  depends on the model as built and on the plane alone, so one address always gives one picture.
- **Cooling water heat exchanger:** the ends of its four pipes with their flanges, studs and nuts, the two waters in two paints. The front was a blank plate with holes.
- **Trip-and-throttle valve:** a cast pedestal with windows for a plain box, coupling halves on both ends of the shaft, open grating on platform and steps, the lagging one solid round the bend.
- **Main steam safety valve:** the steam line it stands on is lagged, with bands; it was a bare stump.
- A fresh designer, shown only pictures: trip valve and safety valve level with the coolant pump, the heat exchanger still cheaper (large bare plates, a blank nameplate). From that list: one
  shade for a spring drawn in pieces, the platform's corner closed, truer rims on the valve body, and the switchgear's holes beside the rubber edge of its front (half over it they looked like sunk bolts).
- Left: the diesel injector's own page cuts it slantwise, for its lean is drawn into its shapes.
- All of it is our own drawing, and the parameters say so. Nothing changed in the facts, the jobs or how a part comes out.

## 2026-12-15 · The component page opens as a gallery

**22:40** — The owner: "I want to have a grid gallery that shows a picture of each component / asset, not just the name. Also take away the components at the end that dont have a model yet". Done ([the gallery](50-implementation/component-page.md#the-gallery)).

- `/components/` is a page of 37 pictures under four headings, on a phone two in a row. A component that is pressed takes its place; Back ends where the gallery stood.
- The 29 types of the plant simulation, the only ones without a model, are out of it. Their own addresses still open, and the list as data still has them.
- The pictures are photographed on the component page itself (`bun tools/component-pictures.ts`), each component alone and equally large, 0.6 MB in all, loaded as they come into sight.
  Each is named after the model it shows, and a test fails while one is missing or shows an earlier model: who changes a model makes its picture again.
- The first full check found that Back could end at the top: the gallery noted its place from scroll events, and one that comes late finds the gallery gone and reads 0 (11 of 25 times when
  a component was pressed in the moment of scrolling). The place is now read as the gallery is left, and the check presses in that very moment, ten times.

## 2026-12-16 · The wheel loader's help on to the lorry and the finishing round on looks are live

2b71449, released at 00:05 on the owner's word for both, after one full check without a failure. The check of the looks alone had failed one timed
part on a busy Mac (a returning visitor saw the first look); on a quiet one, with everything in, it passed. Tried on the public site with real keys:
no steering on the way to the lorry, 7.8 of 7.8 t on it in 31 s, no page errors; heat exchanger, trip valve, safety valve and switchgear looked at.

- Lesson: three releases waited for each other behind a check that had already failed. Who waits for another's check reads its log, and two
  finished branches that contain each other go through one check together.
- Left: in the loader's side cut a few grey specks stand where the exhaust pipe is cut away.

**01:00, not released** — The controller, read through the eyes of somebody who picks it up in the guest's round: the line said "or just drive", but no stick or trigger started the run; the round asked for Carry and Tip, for which the
controller had no button; and it began in neutral, so that the trigger did nothing. Now a stick past half way, a trigger or a button starts a run that waits, on every machine, and in a guest's lesson the controller drives the simple way
([driving](77-wheel-loader/driving-and-lessons.md#the-simple-way)). Whether it should is the owner's to say. Escape only lets a guest's round wait; it had stopped the engine.

## 2026-12-16 · The gallery of components is live

dc74605, released at 01:34 on the owner's word, after a full check without a failure (26 min). Looked at on the public site at 1440 × 900 and 390 × 844: 37 pictures, none broken,
no type of the plant simulation among them; a component opens and Back ends where the gallery stood; an old address of a plant type still opens its facts; no page errors.

- Lesson: a place that has to be kept is read at the moment it is left, not noted from scroll events; the last of them can come when the page has already changed.

## 2026-12-16 · Two leftovers on looks: the heat exchanger's front, the injector's cut

**02:04** — The heat exchanger's front cover carries seven lettered signs (its name, a name plate with its own figures and no maker, a warning, one at each connection
in the colour of its pipes) and a pad for the earthing cable; one period less of the pattern in the cut pays for them (147,980 of 150,000 triangles). The diesel's
injector leans as a node and stands upright on its own page, so the cut runs through its axis and no longer shows an oval
([component page](50-implementation/component-page.md)). Part checks passed for both, quick ones for the four below; no full check yet.

- Found on the way: an outline with round ends had the point at each tip twice, and an edge broken along it got a notch there. It was the generator's, so it is
  gone from five models (diesel generator, ambulance, service water pump, switchgear, task chair); a test holds it.
- Lesson: the first repair, in the function that met the doubled point, only moved the fault to the next one. Mend what makes a wrong thing, not what stumbles over it.
- Left: cut through the engine, the injector is not seen in its cylinder head although the spec names it `whole`: each of its meshes is judged alone, and most lie
  wholly in the half taken away. The injector's two nuts are solid over empty stud holes, seen in its own cut.

**06:15, live** — 3b10d02, released on the owner's word, after a full check without a failure (88 results, 26 min). The wheel loader's repair for a controller (26f978b) had gone
live on its own at 06:12; this version holds it. Looked at on the public site: the heat exchanger's signs, the injector's straight cut, the diesel set, switchgear and service water pump
open without an error, the loader's guest round stands ready with its line about the controller, 37 pictures in the gallery and none broken.

## 2026-12-16 · A guest can load the lorry with a controller

26f978b, released at 06:12 on the owner's word, after a full check without a failure (26 min). It holds what stands above under 01:00: in a guest's lesson the controller drives
the simple way, and the stick, a trigger or a button starts a run that waits. Tried on the public site: a whole round with a made-up controller, 7.1 t on the lorry in 30 s, and
one with the keys, 7.9 t in 32 s; no page errors. Nobody has tried a real controller yet.

## 2026-12-16 · Drones and ground robots: eight machines that fly and drive are live

**07:15, live** — 6cab9d1, released on the owner's word, after a full check without a failure (96 results, 30 min). It holds the wheel loader's way with a controller (26f978b). The driving check was then run against the public site for all eight and the wheel loader, guest round with a made-up controller among it: all pass.

- Asked for by the owner on 2026-12-15, plan approved the same day: six drones and two ground robots as shared components, unarmed tasks only. All eight stand on their pages as plain shapes and move.
- One law of flight for six aircraft, one of driving for two vehicles, one part for what they do by themselves ([how they move](78-drones/how-they-move.md)). Range and time in the air held against four real machines.
- The shared view learned from it: places to look from are named in the spec, things of the world come and go, a fast rotor is the disc it sweeps, and what a person asks for stands until a lever is moved anew.
- The same night: the heavy lifter, the inspection quadcopter, the first-person-view drone, the caged inspection drone, the supply carrier, the scout and the two aircraft with wings got their fine detail (outline, names and joints unchanged), and blades can have curved edges (`soft` in `generator/rotor.ts`).
- The first full check failed in three places, none of them a machine: one test used an old form of a call, and two browser checks had only ever met one steered machine. Repaired, and each run again whole.
- The owner approved the eight outlines in the morning. On the supply carrier the battery packs met the rear board by 10 mm when it hung down: they are 2 cm lower and 4 cm deeper now, of the same volume, and clear it by 10 mm.
- After the release, on the branch `drones`, not released: the inspection quadcopter's motors have a spoked bell that turns with its propeller, with copper windings inside, and the machine shows use: scratches on the lid, carbon cloth on the arms, dust up the legs, grass on two feet. A bell is a part of its motor that follows the propeller's joint, so no shared code changed; dust comes from one small picture laid on by height above the ground, so it fades as real dust does.
- The same on the heavy lifter, the first-person drone and the caged drone, also not released. The spoked motor is drawn once, by `spoked` in `generator/rotor.ts`, from rows every machine has in its `[motor]`; the quadcopter's model stayed the same bit for bit when it moved there. Two first tries were too much: dust and spray in bands made the lifter's skids look like camouflage, and the smear on the cage made carbon rods look like rusty iron. Signs of use have to be weak enough that the material under them is still what one sees first. The weight test caught a motor drawn too thin: it would have had to be denser than copper.
- The same day, also not released: signs of use on the other four, spoked lift motors on the survey aircraft, and one helper for places in a picture (`pictured` in `generator/skin.ts`).
- **A fresh reviewer looked at all eight from near.** Four passed for real at first glance, four did not: the carrier's bare boxes, the scout's head, the survey aircraft's nose, the long-endurance aircraft's hatches and hood. Those and the worst of the other four are mended, each machine with its own checks. The mended set has not been seen by the reviewer, and no full check has run since 6cab9d1 ([what was found](78-drones/how-it-was-done.md)).
- Still to come: a second fresh review, the lifter's night dress. Leitbild does not hold the eight fact sheets yet: its branch `drones` has to be merged there before the library is copied from it again ([overview](78-drones/overview.md), [how it was done](78-drones/how-it-was-done.md), [lessons](78-drones/lessons.md)).

## 2026-12-16 · Halden, a town made from open map data, as a page of the site

- Asked for by the owner ("how can we get this into Leitbild?", and to test it "when things are on prod"): the generated town of Halden, made over 15 and 16 December
  in the working folder, is now a page of the release, `/worlds/halden/`, linked from the homepage (generated worlds).
  The plainest route first: one page for one place, no scene and no shared place format yet.
- The program and its tools are in `worlds/src/`; the place's data in `worlds/halden/` is built by `make-place.ts` from the national heights and the map
  extract, which stay outside git, and was proved identical to the data of the driving film (only street names and building numbers left out, which the page
  never read). The walking people are baked once and committed with their provenance.
- Found on the way: a visitor who drove or flew freely saw every car and person frozen, and after three minutes the traffic would have locked up for good at
  one cluster of junctions. Now the town's clock runs in every way of looking, the traffic goes on for as long as the visitor stays, and a car that has waited
  long gives way to what blocks it. The driving film's traffic is unchanged to the pixel.
- Credits on the page: Kartverket (CC BY 4.0), OpenStreetMap contributors (ODbL), the people's clothes and walk, three.js.
- Speed on our M2 laptop, quiet and on mains: 60 pictures a second on the street, in the air and in the flight (a finished picture 15 to 20 ms, one in twenty
  under 25 ms; the office test page without traffic and people 13 to 16 ms). Ready after about 14 s, 10 of them spent on the traffic and the walks.
- On a phone the small map covered the panel; now the map takes at most 30 % of the width and the panel the rest.
- Released on the owner's word ("Yes, release it"), after a full check.

## 2026-12-16 · The lock goes: a scene is seen with the library of today

Released on the owner's word ("Yes, release it") as e9b5b0b, after a full check. Asked for by the owner the same day: no old builds kept for a scene, what a component no
longer has goes from the scene, that alone, and is said.

- **A scene names its components and editions, never a build** (0605222). Every read follows the library of today: what it no longer
  has goes, a setting beyond a new limit is set to the limit, a thing of an edition with no build here goes with what stands in it.
  Reading writes nothing; the page says once what went, the undo history up to then is cleared with its note, and the next change
  writes the scene. A new part takes its edition's build of today, whatever build was asked for; `library.for` is gone
  ([workspaces, projects and scenes](50-implementation/scenes-and-sessions.md#housekeeping)).
- **A package carries no components** (7c466bf). It holds the project, its scenes, named versions and saved runs; the receiving
  installation reads it with its own library and says what went, on the import page too ([portable projects](50-implementation/scenes-and-sessions.md#gone)).
  A saved run keeps its report; a replay computes it again with today's library and says whether the findings are the same.
- **Housekeeping once, at the start** (f67eada, 534afc0): the builds this release does not ship go, with their releases, and what a
  stopped import left half made. No rounds, no ten minutes' wait; the library holds today's builds alone, and `retained` is gone.
- **A store named for its form** (64e1c56, b2efb66): `scene-2`, made from `scene-1` at the first start ([the data folders](50-implementation/deployment.md#the-data-folders)).
- **The scene in one shape on the wire** (e63f233, 7410f0a, 89126ab): `GET …/state`, each live snapshot and the `state` command answer
  `{arranged, told}` (the command adds `placed` and `undoable`); the room is a thing of the scene, its walls things of their own.
- Main merged in (095b198, the drones' looks and repairs, 70db444); the library stays copied from Leitbild's `scene-form`.
- The assistants' guide, both skills and the pages above, [remote commands](80-reference/remote-commands.md), [tools](80-reference/tools.md)
  and seven more pages say so. Left on purpose, each for the owner's yes: [the list](50-implementation/deployment.md#left-on-purpose).
- The restart check now follows a scene that follows the library: the next release it stands in for is this one under a new revision, every file there (e9b5b0b).
- **Live since 21:44** (20261216T204425Z-e9b5b0b): the saved scenes were copied into `scene-2` at the first start with nothing lost (`store.converted.lost` false), the old folder left as it was; the shared Control room and the Rig lab scene (revision 61, its design notes kept) open whole on the public site, no console error.

## 2026-12-16 · Halden opens in 5 s instead of 14

- Asked for by the owner ("start on the faster loading next"). Of the 14 s before the town was drawn, about 10 went into searching the
  cars' rounds and the people's walks in every visitor's browser. The release build now makes that search once, from the committed place,
  and the browser drives from the result (generated worlds).
- Nothing a visitor sees changes: the traffic (rounds, cars, the first 90 s and the minutes after) and the walks read from the stored
  file equal the browser's own search byte for byte (a test in the check; Chrome's own search gave the same bytes too). The file is
  0.9 MB more to load, made anew by every release, so it can never be older than the rules.
- The number of cars is now a setting of the place (`where.json`), no longer read from the environment. The films' views, which search
  in the browser, are refused on the visitor's page.
- Measured old and new alternately on the same computer: ready after 4.8 to 5.6 s instead of 16.3 to 17.7 s; pictures a second unchanged.
- Planned with a challenger; where the search runs (the release build instead of the place build) was approved as a deviation from
  the plan. Released on the owner's word ("release the faster loading when the check passes"), after a full check with no failures (35 min); live as d82fb6b at 23:10, seen on the public site: ready in 8.5 s over the line, 45 cars, people, credits, no errors.

## 2026-12-16 · Several rooms in one scene

On the branch `rooms-work`, not released. Step 6 of the plan for scenes made of parts, on top of part 1 (the scene in
one shape, live as e9b5b0b).

- **A room next door.** The room's card has **Add a room next door**: the new room stands beyond the chosen wall and
  shares it, as long as that wall, 4 m deep, as high as its neighbour, with a door in the shared wall. It is picked at
  once and the view fits both rooms. Agents use `room.add`. Undo takes a room away again; nothing else removes one.
- **Each room keeps to itself what it should.** A room that shares a wall keeps its size, and the shared wall keeps its
  thickness; its doors are changed from the room that draws it. Each wall is shared with one room, the one added beyond
  it: rooms that come to stand side by side otherwise keep a wall each, back to back. Doors and windows are numbered over
  the whole scene, so a door between two rooms has one name. The ceiling lights, the raised floor and design mode's
  "Room" stay the first room's, and the page and the commands say so.
- **Everything else works in every room.** Things stand in any room; door clearance measures every room's doors; the
  viewing check takes each seat with the displays of the room it stands in; the screening binds every room's doors.
  `state` and `discover` list the rooms and what is wrong between them.
- **Nothing old changes.** A scene with one room is stored, drawn and measured as before; a scene of part 1 opens
  unchanged, its walls keeping their names (tested on a file part 1's converter wrote). Going back: a release before
  this one refuses to open a scene with several rooms and writes nothing to it; one-room scenes open there as before. Its own deploy then fails on the skipped scenes, so going back is by hand: the copy of `scene-2`
  taken right before the switch is put back first ([deployment](50-implementation/deployment.md)).
- **The store before goes.** `scene-1` was deleted on the server on the owner's yes ("ok to delete old data on server") the
  evening part 1 went live; the code that made `scene-2` from it, `server/convert-store.ts`, and every reading of it go
  ([the data folders](50-implementation/deployment.md#the-data-folders)).
- The agents' guide, both skills, [the scene editor](50-implementation/room-layout.md#several-rooms),
  [remote commands](80-reference/remote-commands.md#several-rooms) and the [viewing check](50-implementation/assessment.md) say so.

## 2026-12-17 · Halden: the same picture after a lost graphics context

- If the graphics card loses the page's state (a phone's tab in the background, a driver reset), three.js puts every shape and
  picture back from the page, but not the sky's light on every surface, which was drawn once into the card's memory. Forced on
  the live page (`WEBGL_lose_context`): 75 % of the picture changed, warmer, the sky's blue cast gone from walls and fences.
  The page now draws the sky's light again when the card comes back; the picture is then the same pixel for pixel.
- The page check forces such a loss on every run, in a second visit whose clock is held, and fails when any pixel differs; it
  fails on the live code (75.0 %) and passes on the new (generated worlds).
- Tried and taken out (reverted on the branch, never released): letting the page drop its own copy of a square once it is on the
  card. The page's copies fell from 153–249 MB to 1–17 MB, but Chrome kept the memory all the same (536–541 MB at rest either
  way, measured in plain Chrome with forced collections), so visitors gained nothing, and after a loss the town took 5 s to come back.
- A 10-minute visit of the live page in plain Chrome found no leak: 656 MB at the start, 652 MB at the end.
- **Released** on the owner's word ("proceed as you suggest"): live at 12:31 as cd8f073 (20261217T123156Z-cd8f073); the server
  reports that revision. The release check failed on one item this change does not touch: the room viewer's shader programs ("a
  returning visitor saw the first look three times"), on a busy Mac (3,072 s instead of 2,086; Halden drawn in 12.3 s instead of 4.7).
  The same files had passed the whole check at 07:27 (receipt 20261217T072701Z-full-passed), and that one check passed again alone; so,
  with the coordinator's approval, released with `--force-check "shader programs"` on the failed receipt 20261217T121948Z-full-failed,
  as the deploy receipt says. That check counting a first look under load is to be mended, not forced again.

## 2026-12-17 · Wheel loader: the simple way is simple again

- The owner: "I can't any more just hit start and drive with WASD, then use 1-4 for actions." Any key of the real levers, W among
  them, opened the real levers by itself: the parking brake and the gear came into the line, W became the accelerator in neutral,
  and the digits went. Now only the button that opens the line changes it; no key does. While the line is closed, W A S D are the
  arrows and the real levers' keys do nothing; opened, every key is the real levers' ([driving and lessons](77-wheel-loader/driving-and-lessons.md#the-simple-way)).
  One rule for every machine that is steered: the drones and ground vehicles take W A S D as their arrows too in the closed line.
- The closed line shows only what a guest uses: an upright lever for W and S and one across for A and D, drawn as the line's
  other levers and moving as the keys do, speed and load (a run marks which of its readings a guest reads), and the digits.
  Parking brake, forward, neutral and reverse are left to the driver in the run and not shown.
- Kept from the real levers, as the owner asked: the gentle feel. The driver in the run moves the levers no faster than a held key
  (0.35 s to the end, 0.15 s back, one number for both) and no longer speeds the engine up to bend faster. Standing, half way round:
  A 1.7 s, the left arrow 0.8 s before and 1.7 s now. Rest to 5 km/h: W 1.1 s, the up arrow 1.2 s, both unchanged.
- **Start again** is at the end of the line in every hand, closed or open, and puts a tipped machine back on its wheels where it
  began; checked in the run, in the browser check (tipped by the run's own levers) and by hand in a muted headless browser.
- The browser check holds W and A in the simple way, taps every real key there, and drives the open line with the real keys; it
  passes on the loader, a drone and a ground vehicle. Not released.
- The yard's opening line no longer speaks of the parking brake ("The engine runs; the bucket is rolled back and low."): a guest never
  touches it, and a driver of the real levers sees it lit on the line.
## 2026-12-17 · Wheel loader: blows, scraping and the driver's breath, in place of the blip

- **17:05**: The owner: the blip when the loader hits something is "very unrealistic. find some more realistic meaningful sound or sounds."
  Built on branch `loader-sounds`, not released. The run now says how hard each blow was (its closing speed, within 3 % of the speed
  just before, tested), what it struck (each box of the yard names its material: the lorry's body a steel panel, its floor and frame
  heavy steel, the wall concrete) and how fast the machine slides along what it touches. The browser makes each blow from that: a crack
  of noise, the material's own ringing, the machine's thump, through the cab, as loud as the blow was hard and never twice the same.
  The steel scrapes quietly while it slides. After a blow of 1.2 m/s or more, the driver draws breath through his teeth 0.2–0.35 s
  later, at most once in 8–12 s; the spoken word is deferred (owner: "keep it simple"). The breath was built by a second agent.
- Tested: `tools/drive-sound.test.ts` (10, six runs in a row), `tools/drive-voice.test.ts` (5), `simulations/wheel-loading/model.test.ts`
  (77). Listening page for the owner: `work/loader-sounds/voice/voice.html` (not committed). Detail and how to build on it:
  [sound and voice of a driven machine](50-implementation/sound-and-voice.md).

## 2026-12-17 · Wheel loader: the simple way gets the bucket, a brake, round sticks and pictures

- The owner's second round on the simple way. **The bucket is the guest's own:** I K raise and lower the arms, J L roll the bucket back and tip it, the real lever's own keys, at a hand's pace;
  they end what `1` to `4` were doing. The real lever lowers pushed forward (I); the owner wants I to raise in the simple way, with the stick's top up. A lever's table row can now say
  `simple: "reversed"`: the simple way's keys and drawn stick have it the other way round, the full line, the lessons and a controller keep the real lever.
- **Space brakes and never reverses;** the driver lets go of the drive while it is held and holds the machine after. On touch, a Brake button beside the stick does the same.
- **Two round sticks, Drive and Bucket**, by keys, mouse or fingers, all at once; pictures inside the rim, the letters small outside, a small see-through knob (a quarter of the circle); `1` to `4` as a picture of the pose and its number,
  no word; play and pause as one round icon; one camera button, which goes on to the next view as `C` does and shows the one in use. The sliders and the switch between sliders and sticks, tried on the way, are gone.
- One rule fits the line: one, two or three rows, then the letters round the sticks go, then Start again's word, before the words a guest still sees fall under 18 px. The drive check's limit for the closed line
  rose from 8.5 % to 19 % of the picture for a machine with a lever of the guest's own or pictures (measured 18.3 % at 740 × 727).
- Tested: `tools/drive-input.test.ts` (25), `simulations/wheel-loading/model.test.ts`, lessons, ground and flight (264 together); `tools/component-drive-check.ts` on all three kinds of machine, with two fingers at once,
  a finger with W held, the held Brake, and the guest lesson's left stick. Pictures for the owner: `work/loader-simple-shots/` (not committed).

## 2026-12-17 · Wheel loader: the synthesised sounds are taken out again (deferred)

- The owner listened and rejected them ("they all sound like white noise or musical instruments"), then: "defer sound work". The merge of
  the blows, scrape, breath and the readings behind them is reverted on this branch; the loader keeps the sounds it had. Kept for later on
  branch `loader-sounds`; why and what next: [sound and voice of a driven machine](50-implementation/sound-and-voice.md).

## 2026-12-17 · Wheel loader: the simple way released (3663ce9), seen on the public site

- Released on the owner's "Yes, release" after a full check without a failure (96 checks, 36 min). Live at 18:38 UTC as 3663ce9.
- Seen from outside as a first-time guest at `synergon.mightwork.ai/components/#wheel-loader?tab=run`: the line stays simple through
  W, W+A, I and 1 (9.8 km/h with W+A), the two round sticks, the brake, the four pictures and the camera button show.
- Not yet tried by a person on a phone or a tablet with touch.

## 2026-12-17 · Plan 2b: Synergon keeps its scenes, components and assessments in the shared form

On the branch `form-native-2`, not released: the owner's yes is asked for, with the counts in front. Plan 2b of the
architecture study, in one release ([D-61](20-decisions/decision-log.md#d-61)'s note of 17 December).

- **One form, one reader.** A scene is stored and changed as the shared package holds it (`arranged` and `told`), with no
  second shape beside it. Synergon reads every component, its own releases included, through the package Leitbild reads
  them with; its plugin adds only a lamp and what screens show. A library the package cannot read stops the check by name
  (C-133).
- **A thing names the release it is.** A desk in its second edition is `desk@2`; the first edition is unsaid (`desk`).
  `desk@1` is refused. A locked joint whose range is only assumed is marked so in its release, and can still be set, as before.
- **What a screen shows comes from a part of the scene**, by its own id. The content commands are names for what is done to
  it; `parts.remove` of a source takes its shows and its run along. Another scene and a web page say in their component that
  any view of them may be shown (`views = "open"`, a word of the shared package), so no program names them for it.
- **Saved assessments are `synergon-assessment/2`.** One of /1 is refused with a sentence that says why.
- **The store gets a new name, `scene-3`,** made at the first start from `scene-2`, which it never writes. On the way the
  saved assessments of /1, what waited or was unread beside a scene, the old undo steps and the copy of a scene's id go, as
  the owner decided; every scene and named version is rewritten in the form above
  ([the data folders](50-implementation/deployment.md#the-data-folders)). Going back is the release before on `scene-2` as
  it stands. **The loss window:** what is saved while this release is live stays in `scene-3` only, and the release before
  does not see it. The counts come from a copy of the live store, read only, before the yes; the first start logs them again.
- **Several rooms and the undo fix go out with it.** The release of several rooms (16 December, above) never went out
  alone; this one carries it, and the fix of undoing an object's first design decisions (here 9cb0ecc, the same change as
  the rooms release's 51b010d). A scene with several rooms is then only ever stored in `scene-3`, so going back needs no
  copy put back. `scene-2` is still copied beside itself right before the switch, as a second copy.
- A slip in the branch's history: assessment-golden fails at 7a29c29 alone; the fixture went a commit early. Every later
  commit passes.
- The agents' guide, the operating and assessing skills, [remote commands](80-reference/remote-commands.md),
  [the checks](40-method/checks.md), [the tools](80-reference/tools.md) and the pages on the store say so.

## 2026-12-17 · A geo data section for scenery anywhere in Norway

- **12:36** — On the owner's request, the "Anywhere in Norway" investigation of 16–17 December is written up as a new wiki section,
  [Geo data](79-geo-data/overview.md): the open national sources with their sizes and licences, how they would be merged into one
  map-data archive (`facts`) beside one ground pyramid, the data types, the process from download to scene, ten principles, every
  proof with its bar and result, the options set aside, and eighteen ideas for later. It is linked from the
  [summary](00-overview/summary.md), the [wiki guide](README.md) and the [glossary](00-overview/glossary.md) (15 new terms). The section is `79-geo-data`, because 77 and 78 were taken by the time it was committed.
- The design is not built. A fresh reviewer checked every claim against the investigation's papers: 12 major and 18 minor problems,
  all of framing (two estimates marked measured, three results stated more strongly than their proofs, the ground proof's re-set bar,
  one wrong time, present tense for a plan). All majors and the main minors were fixed the same hour.
- The owner's decisions of the morning are recorded there: the 3 GB server budget lifted, satellite pictures only map-wide and decided
  later, `facts` as the single map-data layer, and "Sparse data is justified if it gives us practical value".
- The label check against Statistics Norway ran at 12:00–12:18: no verdict on urban against rural (too few urban places in the nine
  test municipalities), a fail on cabin areas; one default rule caused 16 of 21 misses
  ([measurements](79-geo-data/measurements.md#the-proofs)).
- On the coordinator's request, the section also describes the planned name index, so a link such as `?place=Halden&traffic=busy&roads=wet`
  can open a scene at a place found by name: one table baked with the same `facts` edition from OpenStreetMap's place names, with one exact
  rule for ambiguous names ([data types](79-geo-data/data-types.md#the-name-index-a-place-found-by-name)). The link itself is the
  architecture's step 10. Nothing is built.

## 2026-12-17 · Anywhere in Norway, the build: the ground module stands (plan step N3)

- `packages/ground`: the height of the ground at any point of Norway, from open height tiles, the same to the last bit in Bun, Chrome,
  WebKit and Firefox (0 of 112,000 numbers differ). Against Kartverket's 2025 model: median 1.3–2.5 cm, 99 of 100 points within 10–41 cm
  in the five test squares. No real phone has run it yet. Numbers: [measurements](79-geo-data/measurements.md#the-proofs).
- Changed from the design: map data is stored in the same 1 km squares of the national grid that scenery is built in, not in web-map
  tiles, so nothing is put together in the browser ([one grid](79-geo-data/fusion-architecture.md#one-grid-for-storing-and-building)).
  Scenes work in true metres at an anchor, because the national grid is stretched and turned (at Bergen by 0.3 % and 8 degrees).
- Decided: the Norway page will replace the Halden page, with Halden as one of its places. The bake, the squares and the page are written
  on a branch and under test; nothing is released.

## 2026-12-17 · Anywhere in Norway, the build: an edition of the map data weighs more than planned

- The first bake (19,667 squares round nine test places) scales to about 2.5 GB for all of Norway; the design had said 0.2–0.4 GB. Roads now
  lie on steps of 10 cm, areas on 25 cm and the broad 1:50,000 map on 2 m, so up to about 1.5 GB is expected. The bake that shows it, and a
  check that the rounding does no harm, are still running.
- An edition says of which day each of its sources is (the map: 8 October 2026). One that has not passed its checks is a trial: the page
  writes "trial map data" on the picture. That the upload refuses it is decided but not written; there is no upload yet.
- Norway page, memory: a corner of a shape weighs 36 bytes instead of 60, the fine ground's two layers share their corners, and the sun's
  shadow takes 48 MB instead of 128. One piece of Halden weighs 43–56 % of before. Not yet drawn side by side with the code before, nor
  measured in a browser; both are queued.
- Norway bake: tunnel roads take the heights the road register measured along each tube (1,566 tubes, subsea ones included). The forest
  survey is read from its own files in cells of 16 m, and every source's date goes into the edition. The national run is queued.

## 2026-12-18 · Anywhere in Norway, the build: outlines that would cross themselves are kept whole; bridges and seams mended

- Map data, form 3: an area whose outline would cross itself after rounding to its steps is stored in whole centimetres. The rounding check
  found 2 to 13 such outlines a place; it runs again on the new form before the national bake. Two of the check's bars were replaced after
  their results were seen; the coordinator decided it, and it is logged with the reasons in the build's deviations.
- Norway page: where a road runs onto a bridge, its ground is eased to the deck's end along that road, so the car meets no step. The bridge
  bar was written before any result (wheels on the deck within 5 cm, no step over 2 cm); the check is queued.
- Norway page: a street tree that fell exactly on a corner of its road stood 0.7 m apart in two neighbouring squares (found by the seam
  check in Halden). A place on a corner now takes the segment before it in every square.
- Norway page: a square's relief map covers its own kilometre (1000 by 1000 instead of 1200 by 1200), about 2.4 MB less a square.

## 2026-12-18 · Anywhere in Norway, the build: bridges carry the car; a road under a bridge stays under it

- Norway page: where a road leads on from a bridge, it begins at the deck's own height and climb and slides onto the road as drawn, over 6 to 40 m,
  in the one height function the wheels read (the tunnel mouths' slide, one rule for both). A bridge drawn as several pieces is laid as one deck, a
  deck is no longer stretched onto its bank, and no road lies below the sea's edge (it lay on the sea bed, 2.4 m down, at the Halden bridge cars
  fell through). A deck counts its own ends, so no car dips through at a deck's last point.
- Norway page: a road passing under a bridge took the deck's height where the deck was low; a road now takes a deck's height only as the deck's
  own way or where it leads on from its end. Before the fix 66 points of roads in the nine test places took a deck; after it 0.
- The bridge check, run on the page's own height function: every bridge end meets its road; Trondheim and Henningsvær pass; four places in Halden
  and Aurland are frozen as known limits (in the geo data measurements). The check first counted a steep road as steps where its samples fell
  close together; it now samples evenly.
- Map data: the rounding check (N4) and the joined-squares check (N5) pass. The tunnel step can now read the page's own fine ground at the mouths;
  the tiles it needs (about 0.2 GB) wait for the owner's yes.

## 2026-12-18 · Anywhere in Norway, the build: the first drive anywhere, tunnels by one rule, the everyday things
- Norway page: a visitor can drive alone (plan step N10, its first part). The street engine (Leitbild's `packages/street`, copied into
  `shared/street` at Leitbild's main, 1cd41169d, and never edited here) moves the car through its public calls: the page hands it each square's
  roads as they come, steps it ten times a second and draws the moment between the last two steps, at the height of the road the car is on (a
  bridge's deck, a tunnel's floor). The keys are the driving scheme's: the arrows tell the car (faster, slower, the next road left or right), Space
  stops, T turns round, W A S D drive by hand. The car begins on the nearest street, not on a drive. For now the eye rides 1.2 m above the road;
  the ambulance follows.
- Map data, form 4: what traffic needs of the roads is settled for the whole country before any square is cut, by the engine's own rules (which
  roads traffic leaves out, where a road only ends, give-way signs on a road's last 30 m). Every piece of 1 km or more in which every road reaches
  every other keeps its roads, so places reached only by ferry keep theirs.
- Tunnels: a mouth's height read from the ground is offered to the 12 % rule like any measured point. Inside every tunnel of Norway 2 pieces of
  20 m stay steeper than 12 %, the steepest 17.6 % (before: 176 pieces, the steepest 111.8 %). Closing a tunnel where the road outside would
  have to climb more than 12 % to reach it was tried and dropped: measured straight out along the tunnel's line, it closed 6.6 % of the main
  roads' tunnel length, real tunnels among them. The known limits are in the geo data measurements.
- Looks, from the looks session: verges, ditches, gravel shoulders and a garden's shade round every house; barn doors only where the ground meets
  the floor, windows along cattle halls; and the everyday things round homes (mailboxes, bins, garden tables, trampolines, flagpoles, shrubs, cars
  on drives), with a gate in every street fence, no fence across a garage door, cars only wholly on a drive, trees kept back from roads by the
  road's rank, a drive to every house the map gives none and gravel farmyards. Squares built alone still agree where they meet, as before.
- The library: a role `road-vehicle`, what a world's street engine drives; the ambulance states it.
- Measured on this Mac: through Halden at 15 km/h and at Aurland at 52 km/h, one picture in twenty within 17.5 and 20.7 ms, no jumps, no
  errors. The first picture comes 17–19 s after "go"; the target is about 10 s.
## 2026-12-18 · Scenes and components in a VR headset (Quest 3)

- **Asked for by the owner on 17 December:** "can we show 3d content like in synergon in the quest web browser in fully immersive 3D?",
  then "Build it", and the component viewer too, with a way to move about and to turn the component. Built with WebXR, the browsers'
  standard for headsets; begun by an earlier session, finished, checked and released by this one.
- **What it does.** In a headset's own browser a scene's view tools and the component page's bar get **Virtual reality** and **Mixed
  reality**. In a scene the wearer stands on free floor where the 3D view looks, or sits exactly in the operator's eye; on a component
  page they stand beside it (a small one on a plinth at worktop height) and take hold of it with a grip button to move and turn it. The
  left stick walks, the right stick turns 30° a step, A or X goes back to the start. Mixed reality leaves out the scene's floor, walls
  and ceiling. Live web pages show as plates; nothing is edited in the headset
  ([scene editor](50-implementation/room-layout.md#headset), [component page](50-implementation/component-page.md#in-a-headset)).
- **Nothing changes without a headset.** `viewer/src/headset-offer.ts` asks the browser whether it has one, and only on a yes is the
  headset's code loaded (a plain import had pulled three.js into a scene page's first load). Against the live version (a49bb48), every
  scene page (3D, operator's eye, floor plan) and every component page with a model came out the same to the last pixel; a page loads
  about 3 kB more script (`work/quest-3d/compare.ts`, outside the repository).
- **One drawing a headset frame**, as a headset may forget depth between two: the controllers' marks are in the view's own scene, and
  what is faded on a component has a depth twin, so the component page too draws its picture once where it drew it three times.
- **Free floor** is one rule now, `freeFloor` in `shared/room-geometry.ts`: where the wearer starts and where a new standing person goes.
- **The check, C-134** (`tools/headset-check.ts`), runs the real pages against a headset made up in the page. Before anybody put one on
  it found a crash at the first grip (a headset's list of controllers is no array), a wearer starting inside a seated operator, and a
  small component out of sight at the wearer's feet. A fresh reviewer's seven findings (people frozen, the start ignoring where the
  wearer stands, a loop after leaving, Android phones offered the buttons among them) were fixed before it ran.
- **Not known until the owner tries it:** frame rate, comfort and the controllers on a real Quest. The headset is offered only on a
  secure page, so it can be tried only on the public site.

## 2026-12-17 · Plan 2b released (a49bb48), seen on the public site

- Released on the owner's "Yes, release it", after a full check without a failure (97 checks, 44 min) and its dry run. Every check
  that passed for several rooms passes again, "edit and drag path" included. Live at 21:55 UTC as a49bb48; main went from
  cfdb4f7 to a49bb48 by fast-forward.
- **The way back, tried before the yes**, on a copy of the live store: plan 2b's start made `scene-3` and left `scene-2` the same in
  all 40 files; the release before (3663ce9) then read all 13 scenes there, nothing skipped, unreadable or lost. The trial's
  comparison had first read only 7 of the 40 files (it split folder names with spaces); it was corrected before that run.
- **The switch.** The release waited until nothing had been saved for 10 minutes (a visitor had changed a scene at 21:39 UTC), then
  copied `scene-2` beside itself as `scene-2.before-2b` with the service stopped (2 s), and deployed. The site was away twice for a
  few seconds.
- **What the first start converted** (its journal line and `scene-3/converted.json`): 13 scenes, 0 named versions, 0 unread,
  3 things named by their release, 1 source of screen content made a part, 13 copies of a scene's id gone, 20 undo steps gone
  (19 counted before the yes; the visitor's change added one), 0 assessments of /1, 0 leftovers. Every scene in the live store
  holds the same things, version and texts as in the trial, but for that visitor's scene, two versions further.
- Seen from outside, headless and muted: the homepage, the Control room, the rig lab (revision 61, its wall screen showing the
  quarry) and the visitor's scene open, live, without an error; health says `data: "scene-3"`, nothing unreadable, nothing lost;
  `version.json` has empty `reads` and `writes`.
- Not yet tried by a person: several rooms and the undo fix on the public site.
- **Cleaned up on the owner's yes (18 December, 00:15 CET).** On the server `scene-2` and its safety copy `scene-2.before-2b`
  were deleted, each first moved aside whole (204 MB; `/var/lib/synergon` holds `scene-3` alone; the site stayed up). With them
  went the conversion (`server/convert-store.ts`, its test and its fixture of part 1's demo; the demo as the store holds it now is
  `server/fixtures/scene-demo.json`) and the text that described it ([deployment](50-implementation/deployment.md#the-data-folders),
  [tools](80-reference/tools.md)). Going back before a49bb48 is no longer possible.

## 2026-12-18 · Headset, Norway's wiki section and the converter's removal released (d61b40d1), seen on the public site

- Released by the coordinator at 00:59 UTC on the owner's "release and deploy any work that is finished", typed to it at bedtime.
  Main went from a49bb48 to d61b40d1 by fast-forward (3d06a69, a52910b, 461cacf, d61b40d). It stands on a full check without a
  failure (one old warning: 13 parameter records read by nothing; 40 min, the Mac to itself) and its dry run; the deploy put the
  release up in 17 s, and every one of its own checks passed, every stored scene opening and every release verifying among them.
- Seen from outside, headless and muted: health says revision d61b40d1, `data: "scene-3"`; the Control room opens live with all ten
  of its objects (0.8 s to the first picture), and the ambulance's component page draws its model. Neither loads any headset code
  (30 and 25 scripts, none with it), as C-134 asks. Opening times with the Mac to itself, the middle of 12: a scene's first
  picture 217 → 233 ms and full look 1691 → 1674 ms, the component page 168 → 172 ms, all within the spread.
- Not yet tried by a person: the headset, on a real Quest 3.

## 2026-12-18 · The ambulance ready to be driven and ridden in (branch, not released)

- On the owner's yes of 17 December: the shared emergency ambulance has four wheels on joints of their own, the front pair
  steered with exact inner and outer angles; a steering wheel on a joint that takes them along at a ratio of 16; an eye point
  at each front seat with a view from it; its lamps in thirteen groups, each a part of its own. Steering angle, ratio and the
  driver's eye went into Leitbild's library first (`aa8c83149`, the eye corrected in `c716194ac`, the running gear called the
  underbody in `56c9b55e7`) and were copied from there. See
  [the ambulance](74-ambulance/overview.md).
- **The look is unchanged:** thirty parts byte for byte as before, and under 0.4 % of the pixels differ from fifteen cameras.
  Where one part became several, parts must not run into one another, so the column cover, the lenses and the roof bars' dark
  core moved by a few millimetres. The eye points sit 0.225 m in front of the headrests (1.12 m behind the front axle), and the
  front wheelhouses are closed below the room the turned tyre sweeps.
- **A light version for traffic**, made by the build from the same generators with coarser numbers and the inside left out:
  18,860 triangles, not the 6,000 first aimed at, which the coordinator accepted for an ambulance (about 6,000 stays the aim
  for background traffic); from 40 m only its dark cab windows tell it from the full model. It is built from fewer groups,
  so every frame and joint stays and its front wheels steer with the same signal. The
  mechanism is general (`generator/light.ts`): an asset says in its spec what a light version leaves out, and `params/light.toml`
  may only give coarser numbers. The viewer now puts a render's explicit camera where it is told at any distance.
- **Lamps that are switched** (asset contract): a part carries `lit`, its colour when on, and `lamp`, the word of the signal
  that switches it on (blue, head, brake, reverse, left, right), agreed with the ride-along step. The viewer and the render tool
  light them (`--lit`, night with `--look`). In the tail lamps the indicator and the reversing lamp share the back-facing lens.
- **The coordinator's decisions of 18 December:** a lamp that is off does not glow, so the blue lenses are darker and glow only
  when lit; the tail lamps light with the headlamps (a 103rd draw); a third brake lamp above the rear doors; one signal for the
  eight blue lamps; the steering wheel's lean and size accepted; the light version shown from about 40 m on. The doors are
  stored shut, so that a scene that does not move them has them shut; a joint may now say `shown`, where the component's own
  page, its gallery picture, the checks of the ways out and of jobs, and what a person at work sees and reaches first put it (asset contract), and the ambulance's doors are shown open. The full check before release found what see and reach still read from the stored pose: a shut rear door hid the oxygen cylinder; it reads the shown pose now.
- **Not built:** how a blue lamp flashes; it belongs to the ride-along step.
- **Review:** five rounds by a fresh independent reviewer; round 5 accepted it with minor fixes (51 of 53 parts as they are,
  none rejected). What is left is looks, listed on the page for later.
- **Simpler:** an agent asked whether this could be simpler found the light-version mechanism minimal; two duplications it named
  were removed (the page's model is posed in one place; the light file's name is one constant).

## 2026-12-18 · The ambulance released (Synergon b62aa6ed, Leitbild b4c3fce95), seen on both public sites

- Released by the coordinator on the owner's "yes, release the ambulance when it's ready". Leitbild first, as the master.
- **Leitbild:** main went from 2a14d6e49 to b4c3fce95, the three ambulance fact commits alone (steering angle and ratio, the
  driver's eye, the underbody). Deployed at 12:58 CET (release 20261218T115723Z-b4c3fce952-f728a6697a). Live: the deployment is
  clean on b4c3fce95, the live library file holds the five new keys, and on leitbild.app the dispatch exercise's ambulance card
  links to Synergon's ambulance page.
- **Synergon:** main went from 30c788e0 to b62aa6ed by fast-forward (24 commits). It stands on a full check without a failure
  (99 results; the old warning of 13 parameter records read by nothing; the Mac to itself) and its dry run; deployed at 18:31 CET
  (release 20261218T165155Z-b62aa6ed), every one of the deploy's own checks passed. Live: the gallery lists the ambulance with
  its picture of build f7529e3923f3; the catalogue's description carries that build, 11 joints (the doors with `shown`) and
  the 14 lamp groups; its component page opens with the doors open and without a page error, and at full lock
  the front wheels turn with the steering wheel; [the wiki page](74-ambulance/overview.md) and its pictures answer.
- The first full check failed once: see and reach still read the stored pose, so the rear door, now stored shut, hid the oxygen
  cylinder. Fixed before the release (b62aa6ed): they read the pose the page shows.
- **Not served:** the light version's file, since a release of the library carries only the model and its description. It
  waits for its first user, traffic in the world (the coordinator's decision).

## 2026-12-18 · Wheel loader: the simulation is ready for slopes, ramps and crushed stone; the demo is unchanged

On the branch `claude/halden-quarry-fc5d3f`, not released. Asked for so that the loader can later work in the Halden quarry.

- **First, today's behaviour was held fast:** `simulations/wheel-loading/same.test.ts` plays the yardstick's round and a minute of random hands and compares position, bucket, lorry and all the gravel with
  numbers written by the untouched code, to the last digit on the kind of computer that wrote them, to 3 mm and 3 kg elsewhere. It stayed green and its numbers untouched through every step.
- **Then five abilities, one commit each:** the yard comes from a layout; the floor has a height; ramps are firm; the weight leans downhill; crushed stone beside gravel.
- **Honest to 15 % along and 10 % across,** with the checks in `place.test.ts` and the reasons on the page:
  [other ground than the flat yard](77-wheel-loader/driving-and-lessons.md#other-ground-than-the-flat-yard).
- **Found on the way:** the careful driver of the simple way could not start up a 10 % slope, and let the loader roll away when told nothing more. Flat ground had hidden both. He holds it now; on the flat nothing changes.
- No page offers another yard or crushed stone yet. The loader's own page, its values and its lessons are as they were.

## 2026-12-18 · Anywhere in Norway, the build: the ambulance as the visitor's car

- **The Norway page drives the library's road vehicle** (`worlds/norway/vehicle.ts`): the first component whose card states the role
  `road-vehicle`, today the ambulance. Its length, width and top speed come from its facts through its card, its wheels and steering from its joints,
  its lamps from their signal words; V switches between the driver's seat and a view from behind. Nothing of it is named in the page; with no road
  vehicle in the library the drive does not start.
- **The bar in ride-along's words:** the speed; what it keeps, with "let go:" before it while a hand is on the keys; the road it will take, its
  arrow and the indicator blinking within 150 m.
- **Measured on this Mac:** Halden 15 km/h and Aurland 52 km/h, one picture in twenty within 18 ms, no jumps, no errors; the first picture
  17 s after "go" ([measurements](79-geo-data/measurements.md#the-ambulance-as-the-car-n10-18-december)).
- **Found:** the street engine keeps every vehicle 1.3 m or more right of the middle; on a 3.6 m service road the ambulance's body runs 0.51 m past
  the edge (its mirrors 0.68 m) and grazes parked cars at Halden's start. Being mended in the engine; the page already passes the card's width. A rule keeping car-park cars off drives was tried for
  it, did not touch this case, and was withdrawn.
- **Merged:** Synergon main at ab7db97b (the drivable ambulance, the loader on slopes); the full check passed on the merged tree.

## 2026-12-19 · Anywhere in Norway, the build: the first national edition, its forest stored once, and the engine that keeps a wide van on the road

- **Baked:** all of Norway's facts, 01:00 to 01:26 on this Mac: 397,426 squares, 4.31 million houses, 2.17 million roads settled for driving,
  **2.86 GB**, over the 1.7 GB the owner allowed. The forest cells are 1.24 GB of it; their estimate had come from 82 squares. Ways to store
  them smaller are measured; which one is the coordinator's decision, asked at 01:33 ([measurements](79-geo-data/measurements.md#the-first-national-edition-19-december)).
  The nine test places keep their kinds of place.
- **Taken in:** the street engine of Leitbild main d0bcf2192. The ambulance's body now keeps 0.2 m inside the road by its card's width, and
  passes Halden's parked row clear of it; its lamps light from the engine's row (brake, reverse, indicators that blink, blue, head). Drives at
  Halden and Aurland unchanged in time and smoothness.
- **The forest in files of its own (form 5), on the coordinator's decision:** each 16 m cell is stored once, by the square its south-west
  corner lies in, without loss; the page reads a square's forest and its eight neighbours' beside its facts and puts the same cells
  together. All Norway: **2.245 GB** (the forest 632 MB instead of 1,236). Against the form-4 edition from the same inputs: 0 squares
  differ in the nine places' regions and in every 10th square of Norway; eight pictures at Halden and Aurland identical to the pixel; no
  wait in a row added (a test counts the rounds); 31 kB more before the first picture at Aurland, 0.7 % of all. The bars were amended
  before any comparison ran, because the national read had given the nine places' edition national inputs (it now has forest in
  14,957 of its 20,294 squares, where it had 82). The areas' halo is noted as a later saving, not done.
- **Hosting:** the package (519 files, sizes, sha256, folder, the one Caddy block, 4.5 GB free disk for a swap) went to the coordinator,
  who uploads it when the Norway page goes public with its own yes.
- **The full check** failed first in the server tests and the reconnect check, on clean main too, and passed at 06:28. The cause was this Mac's
  disk, not code (coordinator, about 03:00): Synergon's server refuses every write below 5 % free (23 GB here), and the bakes left 21 GB.
  On the owner's yes, 12.1 GB of old editions and bake intermediates were deleted (34 GB free). The next bake first rebuilds `regions`,
  the point files and `forest` from the kept downloads, about 20 minutes.
- **Found:** the first picture comes about 17 s after "go" because the page waits up to 15 s for every piece near the eye to be drawn;
  that wait, not the bytes, is where the 10 s target lies. It is the next item for the first-picture time.
- **A quick key tap is no longer lost** (found by the coordinator while showing the drive): a key changes at most once a picture, in the order
  it was pressed (`worlds/norway/keys.ts`, five tests), so a tap shorter than a picture shows in one. The drive check had missed it because
  it held the key for 150 ms and did not go through the browser's key events; the new page check sends both events at once.
- **The Norway page in the release:** `worlds/src/make-release.ts` builds `/worlds/norway/` (hashed, minified); it reads its map data from
  `/maps/<edition>/` on our host and the heights straight from Mapterhorn; the homepage links to it under Halden's. Lost connections and
  busy servers are asked again (`packages/ground/ask.ts`).
- **20 random spots before the release:** 12 drove off at first, all 20 after the mends (one on a repeat): the page now reads the roads of the squares
  where its roads end, and starts where the engine can drive. The van's height while standing is right too
  ([measurements](79-geo-data/measurements.md#the-released-page-at-20-random-spots-19-december)).

## 2026-12-19 · Anywhere in Norway, the build: the first picture in about 4 s, and a lost connection no longer ends a visit (branch, not released)

- **Why:** one of 16 public visits had ended with "The map stopped loading", and the first picture took 17–33 s.
- **A lost connection:** the page asks again for as long as it is open, at most 4 s between tries; it gives up a silent answer after 10 s, says on the page which file it waits for,
  and lets a drive go on over what stands. Tried with the connection gone for 30 s while the page loads, a place opens and somebody drives.
- **The first picture:** 4.4 s in the middle of 24 places, 10.2 s at the worst (Oslo), whole each time. Two builders, what is seen first and the nearest first; houses' shapes in half the
  time, the same to the bit; the squares of the place left behind are dropped. The bars and what got worse (most memory on the way, +14 to +15 %):
  [measurements](79-geo-data/measurements.md#the-first-picture-and-a-lost-connection-19-december).
- **Found and mended on the way:** a spot exactly on a kilometre corner did not open by air (in this round's code only, never released); towns stuttered for 0.1–0.25 s whenever a square's roads came
  in (in the released page too).
- **The other 30 random spots:** 30 of 30 drive at the first try, so 50 of 50 now.
- **Where the engine could help:** Leitbild's street engine takes a dense square's roads in 100–270 ms. The page now hands them over in small parts, so nothing waits on it.

## 2026-12-19 · Anywhere in Norway, the build: the van lies on sloping roads, and a road by the sea is whole (branch, not released)

- **Why:** the van stood level at the height of its road's middle, so on a road that leans a wheel was up to 92 cm off the road.
- **Now each wheel stands on the road where it is:** standing, the worst wheel at 12 places is 1.6 cm off (82 before); driving, 98 % are within 5 cm (41 before), at the same pace. The driver's view leans along.
- **A road by the sea** keeps its ground to 1.5 m beyond its edge; before, wheels and asphalt dipped to the sea bed. At one quay in Halden this puts a block of wall and a shelf of grass in the water.
- **Two rounds and a fallback:** holding the wheels 1 m inside the road's edge was worse and dropped. Level roads, which the plan asks for, were tried on the ground data, missed their bar and were dropped too; the
  pages that said roads are levelled now say what the page does. The bar for steps at bridges was loosened from 2 to 5 cm by the coordinator after the data had been seen. All of it:
  [measurements](79-geo-data/measurements.md#the-van-on-sloping-roads-and-level-roads-tried-19-december).
- **Broken as written, accepted by the coordinator after the result:** a wheel steps 15.9, 6.6 and 7.5 cm at three places where 5 was the limit, and the shelf at the quay. None of them is counted as a pass.
- **A room test mended** (`tools/room-workspace-tools-check.ts`): it read a saved picture as soon as its name was there and once found fewer than 4 bytes, which failed a full check of this change. It now waits, at both
  places, until the picture is whole (it ends with a PNG's last chunk), as `room-live-content-check.ts` does; an empty or cut-off picture still fails it.
- **Still open:** roads as drawn lean too steeply beside banks and ditches, up to 17.5 degrees where the van stood; no tunnel has been driven with the leaning van.
- **The released page in public** opens in 4.3–21.4 s, about twice the times on this Mac in places; the network is not what holds it up (measured by the coordinator, same page).

## 2026-12-19 · Anywhere in Norway, the build: roads lie level across (branch, not released)

- **Why:** roads as drawn leaned with the bank or the ditch beside them, 15 degrees and more at 5 % of points in 14 squares. The owner asked for level roads.
- **Now each road has ground of its own,** level across, and the land beside it runs up to it at 1 in 4 (`worlds/norway/beds.ts`). 95 of 100 points lean under 0.5 degrees; the van drives nearly upright at 11 of 12
  places, at the same pace. Aurland still leans up to 20 degrees, where two streets lie too close together.
- **Three rounds on the ground data.** The third kept banks off the water, after pictures showed a grass tongue in the harbour of Halden that no bar had measured.
- **Two repairs of how wheels stand at bridges and tunnels,** found by driving a second tunnel: past the end of a road the front wheels read the hill over the tunnel (`ways.ts`); and a road held by two squares could come
  without its bridge or tunnel end, so that the van's front hopped (`country.ts`). The second fault is on the public page until the next release.
- **Accepted by the coordinator after the pictures:** 42 of 4,402 buildings lose their door; the ground of a road stands above the eaves of 23 buildings.
- **No full check before this commit,** by the owner's decision of 19 December ("Approve all three", in the drive lab's session): the types, the tests of what was touched and the wiki lint before a commit, the full check
  once before a release. All numbers: [measurements](79-geo-data/measurements.md#level-roads-19-december).

## 2026-12-19 · Released: roads on the Norway page lie level across

Synergon bb14d2f4 released 19 December 2026, 19:00: roads on the Norway page lie level across; full check 102 results, 0 failed; a tunnel and five places driven on the public page.

## 2026-12-19 · Check once, then ship: the deploy runs no check of its own, and the check fails in its first minutes

The owner's decision of 19 December 2026 ("Approve all three", in the drive lab's session): "The full check is required before a push to main or a release, not before every commit; every change gets the short fixed check." Until the short fixed check exists, a commit on a branch needs the type check and the tests of what it touched.

- **Why.** Of 59 full checks since 10 December, 22 failed or were stopped (32 % of the minutes); one release took two to four full runs; and the release rehearsal checked identical files a second time, 3.9 hours in five days.
- **The deploy runs no check.** It ships files that have a passed receipt of a whole run, and refuses when the tree is not clean, the receipt's tree is not the commit's, `dist/` is not byte for byte what was tested, Bun or Chrome differ, or the run stopped early. Every path that accepts a receipt also checks the published wiki's links. `--allow-dirty` is gone.
- **The check** runs its cheapest rows first, after the rows they need, and stops at the first failure; `--run-on` runs every row and lists every failure (the flag of a release train and of GitHub's quick check). No row was removed and none is skipped because its inputs look unchanged.
- **A release is now:** `bun run check --run-on` on the clean commit, `bun run deploy --dry-run` (about a minute), the push, `bun run deploy --prepared`. A log line written after the check still needs another check, so it is written before.
- **Reviewed** by a fresh reviewer who tried eight ways to ship files no passed check had seen; all were refused.

## 2026-12-19 · The drive lab, step 1: a quick local loop for the Norway page, and a short check for the world's folders

The owner's decision of 19 December 2026 ("Approve all five", in the drive lab's session): work on the Norway page gets a development loop of its own inside Synergon, on the branch `drive-lab` and in `worlds/norway/lab/`, with no repository of its own.

- **The lab's server** (`bun worlds/norway/lab/serve.ts [--port N] [--map national|nine] [--heights public|local]`) builds the page's scripts again on the first request after a file the page imports has changed (it follows the bundler's own list of inputs), serves the maps where they lie on this Mac by byte range, and serves the vehicle from the checkout's own library, found by its role, so that Drive works without the room server. It listens on 127.0.0.1 only and nothing of it is in a release. `worlds/norway/lab/paths.ts` is the one file that knows where the maps lie.
- **Measured:** an edited rule file or an indirectly imported source file is served 66 to 82 ms after saving; Walk, Drive and Fly ran on the nine-place map and the national map (Halden, Oslo) without console errors; two labs ran side by side on two ports.
- **`bun run check --worlds`**: the short check of a commit on a branch that touches only `worlds/norway`, `packages/ground`, `shared/street` or `shared/pose.ts`: eight existing rows (types, shared, components, banned words, ground, norway, worlds, the worlds' page built afresh), 70 to 78 s. A partial run: its receipt never counts for a push to main or a release, which keep the whole check. For this the rows it needs were moved earlier in `tools/check.ts`; a whole run registers the same 78 rows as before, in every mode (compared row by row by a second reader).
- **Found on the way, not repaired here:** the page's hint says that holding W drives the car, but a freshly placed car creeps to its stop point and stands until an arrow key sets a speed or it is steered off its lane (the street engine, whose master is Leitbild). `REGION.walls` in `rules.ts` has no effect on houses.
- **Reviewed** by a fresh reviewer; its two findings (the short check left out the rows that guard its own folders; the rule's wording) are repaired.

## 2026-12-19 · Holding W drives a freshly placed car (street engine, Leitbild 1876ef5a4)

The fault found in the drive lab's step 1: on the Norway page, holding W did not set a freshly placed car moving, though the hint says it does. The owner decided, in words confirmed on 19 December: it "drives only while W is held". Two fresh reviews of the earlier versions (d4a831244, 85eab87f2) found faults where states and keys meet; this entry describes the version after them.

- **The cause** was in the street engine. The engine gives a unit nobody has sent a place to stand: where it was put, or, after it is let go or turned round with nowhere to go, the first place it can brake at. The go lever cleared only a hold, so the car kept that place and moved 0 m. The same place also stopped the up arrow after letting go or turning round.
- **The rule:**
  - Only a place a unit was sent to, until it arrives, is somewhere to go.
  - A unit nobody sent is started by exactly two things: the go lever, for as long as it is held, and a set speed above nought. Let go, it pulls to the road's edge and stands.
  - Nothing else starts it or moves it from where it stands. Space and the set speed taken away do not. A turn arrow is remembered for when it drives. Turning round turns it, and it stands.
  - No place to stand that the engine gave it holds back the lever or a set speed, and nothing routes it back there.
- **The whole table** of 9 states by 9 inputs is in the engine's README ("A unit and the hands"), and one test plays every cell.
  - 54 cells are held step for step to what the engine of Leitbild's main did.
  - 27 are changed on purpose; each one's reason is written under the table.
- **Fixed with it:**
  - Letting go in the last metres before the end of the loaded roads, while still rolling, no longer throws an error.
  - An arrived unit given a turn arrow no longer drives off by itself.
- **Not changed:** letting go 16 to 24 m before a junction at 30 km/h brakes at up to 7 m/s², the engine's hardest braking. This is older behaviour: it also happens when a car is let go after steering.
- **Copied** with `bun tools/copy-library.ts <Leitbild checkout> street` (only the engine's `traffic.ts` and its README changed); `bun run check --worlds` passed. The hint stays true word for word.
- **Measured in the lab's page** (nine-place map, Halden, headless Chrome):
  - W held 8 s from a fresh placement: 0 m before; 37.5 m and 46.5 m after (one up-arrow tap: 38.4 m). Let go, the car stopped after about 17 m.
  - After a tap on D and letting go, the up arrow: 0 m before, 29.1 m after. After T, W: 0 m before, 42.8 m after.
  - T within half a second of letting go W: the car turns and stands.
  - T then Space, W let go then Space, and W let go then a turn arrow: the car did not move by a millimetre. The bar shows the remembered side.
  - The page logged no errors.
  - Numbers: `work/drive-lab/evidence/hold-w/result.md`.

## 2026-12-19 · Cleanup: the old Halden page is gone (released with ba2bd201)

- **Why:** the owner asked to clean out what nobody uses ("clean it all up"). The Norway page replaced `/worlds/halden/`, which showed 2 × 2 km of one town.
- **Gone:** the page with its data, its walkers and its code (`worlds/halden`, `worlds/people`, `worlds/src`), its tests and its check, the link on the homepage, and its wiki page. Its address ends with the next
  release; nothing is put there instead.
- **Kept in git** at commit `90616467`, for the day Norway gets traffic and people: the moving cars, the people on the pavements, the guided flight and the speed measure.
- **The Norway page** is built by `worlds/norway/release.ts` and checked by `worlds/norway/check-page.ts` (the row "norway page"); both were parts of the Halden page's tools.
- **The Norway page has a browser check that really draws** (until now only the Halden page had one): nine squares of map and their heights lie in the repository (0.5 MB, `worlds/norway/fixtures`); the check builds the
  place, holds W and wants 15 m, takes the graphics context away and wants the same picture back, pixel for pixel. No internet.
- **It found two faults of the public page.** After a lost graphics context (a phone's tab in the background, a driver reset) the light of the sky was gone and the picture stayed dark; mended in
  `worlds/norway/world.ts`. W held from a standstill moved nothing; that is mended in the street engine (Leitbild is its master; the entry above), and this check measures it from now on.
- **Dead things gone,** each looked up by name, text and path first: the page for one person (`?person=1` in the asset renderer) with its hooks and its packet tool, the tool that once fitted the body's capsules (its
  result stays), a test that skipped itself (`server/undo-replay.test.ts`), thirteen functions and types nothing called, two parameters nothing read, three unused pictures. All 37 editions are built byte for byte as
  before; a room's four people close up differ in at most 5 of 860,640 pixels, by one step of 255.
- **Kept, because it was not dead:** `tools/scene-form.test.ts`. It ran in no check, but three files name it as the proof that every editing command gives the right scene; it passes. It and
  `tools/clearance.test.ts` are now in the row "tools" (about 4 s more).
- **[Next steps](90-next/next-steps.md)** holds only what still holds, each entry checked against this log.
- **The finished plans** (four pages) are out of the wiki, at the owner's word ("Remove all five"); about sixty links to them are plain words now, and the
  [decision log](20-decisions/decision-log.md#finished-plans) names them and where they are in git. What is still open in them moved to [next steps](90-next/next-steps.md).
- **The grey clay figure** (`assets/manikin/clay-m` and `clay-f`, 11 MB) is gone, at the same word: the choice "Appearance" beside a person, the `style` of the person commands, the code that drew a
  figure in one plain material. The fact is Leitbild's (one line of `person/component.toml`, on its local branch `person-one-look`, baf62fa30; it goes onto Leitbild's main with the scene format). A saved scene still says `"style": "dressed"`; a data folder written by the version before opens
  unchanged, and housekeeping puts the rig's new build in place of the old. A scene that said `clay` would not open; the live server had none. The deploy opens every stored
  scene and named version and would go back if one had come since; it does not look at undo histories and saved assessments, so those are counted by hand before the release.

## 2026-12-20 · Released: holding W drives, and the old Halden page is gone

Synergon ba2bd201 released 20 December 2026, 01:08, with Leitbild's main at 1876ef5a4 (the street engine only; nothing deployed there). One full check with the Mac alone: 0 failures, the one known warning, 2,448 s.

- **Seen on the public site:** W held 8 s from a standstill drove 48.5 m in Halden and 45.7 m in Aurland (before: 0 m); walking and flying in Halden; the room with seven people, no console errors; `/worlds/halden/` answers 404 and nothing on the homepage leads there.
- **Saved scenes:** every one opens (the deploy's own check). 117 stored styles of people, all "dressed", none "clay", counted on the server before the release.
- **Left for later:** W, then S held past the stop, leaves the van standing in its lane.

## 2026-12-19 · Faster cycles, step 2: `bun run check --short` for every commit on a branch (released with de7f4822)

The owner's decision of 19 December 2026 ("Approve all three"): "The full check is required before a push to main or a release, not before every commit; every change gets the short fixed check." This is that check. Until now a commit on a branch needed "the type check and the tests of what it touched", which left the choice to whoever committed.

- **`bun run check --short`** runs one fixed list of 24 rows that exist anyway, never chosen from the changed files: the first asset's own checks, the editions, the type check, every unit suite, the cheap rows, the Norway page built alone (so `--short` holds every row of `--worlds`), and in each of the three browser checks that walk every component only the first component that check would take (`--first`: the first with a model in the library's list, the first that moves, the first steered machine). `--short --asset <id>` adds that asset's row. Left out: the 32 further assets, the scene page's 16 browser checks and the headset, `dist/` and what reads it, the setup script ([checks](40-method/checks.md#the-short-check-of-a-commit-on-a-branch-2026-12-19) says what still guards their files).
- **Measured:** 708 s (12 minutes) for all 24 rows beside other work, not the 8 minutes the proposal hoped for: the server suite alone is 217 s and the kit tests 94 s. The first run in which all 24 passed (d9f4211f, 2026-12-20, beside another session's job): 805 s (13.4 minutes), receipt `20261220T002419Z-part-passed.json`. The coordinator accepted 12 minutes for now (2026-12-20); the server suite and the kit tests stay in. A broken wiki link was found 2 s from the start, a failing unit test of `shared` at 10 s, a type error at 39 s.
- **A partial run:** its receipt has `complete: false` (the options of a partial run are one list now, `PARTIAL_RUNS` in `tools/gate.ts`, with a test) and never counts for a push to main or a release.
- **Generated files in the first minute (C-135):** a whole run and `--short` run the deploy's three commands (build, documentation images, wiki index) as one of their first rows, 7 s, and fail when a file changes, naming the changed files. What they changed stays changed, to be committed; the receipt says failed, with a tree at the end that is not the tree at the start. Never with `--fast` (GitHub's runner has no graphics card for the pictures), `--worlds`, `--asset` or `--build`. A stale picture or index no longer costs the whole check before the deploy finds it; the deploy keeps its own comparison. In the first trial it found the wiki index this change had left stale.
- **A whole run** registers the same rows as before in every mode (`--run-on`, `--fast`, `--asset`, `--asset --nested`, `--build`) plus the new row "generated files", in the same order otherwise; `--worlds` keeps its seven rows, its Norway row renamed on purpose to "norway page (built alone)" (below); compared by listing the rows of `tools/check.ts` at ba2bd201 and now, mode by mode, without running them.
- **The move check on its one component (C-131), diagnosed 2026-12-20:** it failed in both trial runs ("nothing to touch" on the caged inspection drone's camera drum). A fault of the check, not of the page: opened cold, three times, after another component and with reduced motion, the page offers 894 points to hold on the part (a second component, an ambulance door, 331), and a person always touches a picture that has been drawn. But the script took its points in the very instant after the page said "ready" while a frame it had asked for was not yet drawn: then its hit test missed the whole model (0 of 916 hits), and one frame later found all of it. In 30 cold pages this happened 2 and 8 times, each time with a frame pending, never without one. The check now waits for that frame too (the view's own pending frame, no sleep and no retry); then 0 of 30, three runs of the script on its first component and one whole run (20 components, 232 s) pass. Whole runs had passed only by luck. No page code changed.
- **Honest names and times (2026-12-20):** a sampled row has its own name, so its time is never read as the whole row's: "component links (first component)", "component move (first component)", "component drive (first component)", and the Norway page built alone in `--short` and `--worlds`, "norway page (built alone)". And the order of a whole run now takes times only from receipts of whole runs (`lastSeconds` in `tools/gate.ts`, with a test), because rows of the same name run on less in `--asset` (one asset's editions and kit tests) and `--fast` (the tools without the browser). A whole run still registers the rows of ba2bd201 under their old names, in every mode but `--worlds`, whose Norway row has the new name.
- **After a fresh review (2026-12-20):** the steps for updating production ([deployment](50-implementation/deployment.md#updating-production-after-a-change)) are in the true order: build, documentation images, wiki index and lint; `--short` for the commit on the branch; the whole check on the clean commit before the push to main; then the deploy against that receipt (before, the page pushed to main after `--short` alone, and ran it before the images and the index were made). `--short` now takes every `--asset` (one row each) and refuses a missing value; the three sampled rows have their own measured estimates, so `--short` runs cheapest first; the move check fails at once if the view has no `frame` field, instead of its wait switching off.
- **Rules:** CLAUDE.md, [checks](40-method/checks.md), [deployment](50-implementation/deployment.md) and the [tool reference](80-reference/tools.md) say it.

## 2026-12-20 · The drive lab, step 3: settings and commands for the Norway page (released with de7f4822)

The owner, 20 December: "get the driving lab ready with good progress so we can test and use it." Detail: [From download to scene, section 10](79-geo-data/process.md#10-trying-a-change-in-the-page-the-drive-lab) and `worlds/norway/lab/README.md`.

- **Settings:** 28 switches the page had as constants are one object, `worlds/norway/settings.ts`, each with its default, range, one line and whether a change shows at once (22) or after the world is built again (6: builders, height level and tiles kept, fade, shadow map, antialiasing). The builders get the page's values with their start. The released page uses the defaults; `settings.test.ts` holds each default to the constant it replaced at ba2bd201.
- **`window.lab`** exists only in the lab's page (the lab's server builds `lab/page.ts` in place of the page's entry): `help`, `go` (by name as the page's search finds it, or east and north; settles when the first picture stands), `mode`, `set`, `settings`, `rebuild`, `state`, `errors`, `picture`, `keys`, `wait`, `log`, `play`. A test builds the release and finds nothing of the lab in it.
- **`worlds/norway/lab/run.ts`** runs a list or a script of those commands against one headless, muted browser and prints JSON.
- **Measured** (national map, public heights, 20 December 01:00 to 01:01): Lillehammer on foot in 15.8 s, Voss by car in 16.7 s; W held 5 s drove 18.3 m to 25 km/h; the haze set at once; one builder after a rebuild, back at the same spot in 17.9 s; 60 frames a second; no errors. Pictures and JSON: `work/drive-lab/evidence/build-3/`.
- **Not there yet:** traffic, an HTTP or MCP door, recorded paths and the sweeps, settings for the street engine's own driving values (Leitbild's), the plants' distances and the sky's colours.

## 2026-12-20 · Released: the short check and the drive lab's settings

Synergon de7f4822 released 20 December 2026, 02:45. One full check with the Mac alone: 103 results, 0 failures, the one known warning, 2,132 s. The public Norway page behaves as before.

- **Seen on the public site:** W held 8 s from a standstill drove 46.8 m in Halden and 43.6 m in Aurland; walking and flying in Halden; the saved people as before; nothing of the lab in the page.
- **From now on** every commit on a branch runs `bun run check --short`, or `--worlds` for the world's folders; the whole check once before a push to main or a release.

## 2026-12-20 · The Norway page released by itself: built, its test not run yet

The owner approved a release path for the page alone on 19 December 2026 ("Rule change 2" of the drive lab's plan). A finished commit of `/worlds/norway/` waited for the whole check of everything else, 36 to 41 minutes. Detail and rules: [deployment](50-implementation/deployment.md#the-norway-page-by-itself).

- **`bun run deploy --page`** ships the live release's own `dist/` with only `worlds/norway/` exchanged for the page of this commit, after `bun run check --worlds`. Nothing changes on the server. Each whole release now leaves its `dist/` in the main checkout's `work/live-dist/` for that; the live one of de7f4822 has to be put there by hand once.
- **Refused** unless the kept `dist/` is byte for byte the one whose whole check passed and is what is live, the commit is clean with a passed `check --worlds`, and the page check passes in the folder that ships. No file is named as one that may not change (`shared/pose.ts`, `bun.lock`): that check runs the folder's own server and takes the vehicle from it, so a page that no longer fits is found there.
- **No release may lack the live page's commit**, whole or page, or it would take the page back without a word. A whole release over a whole one may still be older.
- **`version.json`** gets `page` (commit, time); `revision` stays the site's commit, because the homepage compares it with the server's and would load twice. So the old and the new server say the same of themselves, and the old one still answers for up to 2 s after the switch: the live checks first wait until it has gone, on the way back too.
- **The page check of a whole run** (`check-page.ts` on `dist/`) now takes the vehicle and every other file from that `dist/` and its server as well, no longer from the worktree.
- **NOT RUN:** `tools/deploy-tests/page-release.ts`, the test of the whole path against a stand-in server on this machine. The automatic check of this session refused it, and the owner decides. Until it has passed, no row of `bun run check` starts it and no page should be released this way.
- **Run on this branch:** `bun run check --short`, and the live-check tests (`deploy-checks.ts`, 40 passed), with two new cases for a server whose revision does not change. The test of the way back through the changed `tools/deploy.ts` (`switch-back.test.sh`): 18 passed.
- **After a fresh review:** the live checks of every release now open the Norway page and ask for the map it names (nothing looked at the page before); a dry run says at once when a release lacks the live page's commit. `deploy-checks.ts`: 42 passed.

## 2026-12-20 · The check's rows run side by side

The owner asked for the gains found while Leitbild's check was built. Until now the rows of `bun run check` ran one after another, on one of the Mac's eight cores most of the time. Detail: [the lanes](40-method/checks.md#side-by-side-and-the-stop-at-the-first-failure-2026-12-20).

- **Side by side:** one row of tests beside one browser check. In `--short` and `--worlds` each suite's files run in three processes; the editions are built four at a time. What reads the clock runs at the end with nothing beside it: the live screens, the frame rates, and now the shader programs and the drive check. The set of rows is the same, with one added: a frame rate that fell short beside other work is measured once more alone.
- **Measured:** `--short` 397 s beside another session's job (708 to 805 s before), all 24 rows, nothing failed. A whole run 1,929 s (36 to 41 minutes before), all 104 rows, nothing failed.
- **Tried and taken back:** two browser checks at a time, and two suites. Four whole runs failed (1,413, 1,340, 382 and 650 s). One failure was a fault (a test's example address, put right); the others came from rows two to four times as slow as usual, and those rows pass in the run above. The cause was not measured; the Mac had put 2 to 3 GB of memory on its disk.
- **`--worlds` waits for nobody** and holds nobody up: it writes nothing that another check reads.
- **A test that left itself out:** the one of the pump's seals skipped itself when the pump had not been built in the folder, and every `--short` run so far did so without a word. It now reads the editions of the run.
- **`wiki/log.md` merges by itself** (`.gitattributes`): two branches that each add an entry at the end keep both.
## 2026-12-20 · Leitbild's list for its next release (not released)

Leitbild's next release calls what it plays a scene, and its screens' addresses say so. `server/live-apps.json` was read again from a local copy of that release. **It must go out together with that release:** with the list of before, Leitbild's screens stay dark after it, and with this one they stay dark before it.

- **Addresses:** a screen's page is `/workspaces/…/world/scenes/scene-ext-{run}?…`, what plays now is read at `…/world/live-surfaces/scenes`. `run` stays Synergon's own word for what a screen plays.
- **Items:** seven, with the same views as before. Leitbild has given up *RHR cooling chain*. No scene in the repository and no screen of the demo uses it.
- **Tried:** one screen page of the local copy opened at the new address. The examples in the tests, the guide and two wiki pages name the new addresses.
## 2026-12-20 · The drive lab, step 4: a sweep for faults without a browser (branch, not released)

Brief: `work/drive-lab/BUILD-4.md`. Detail: [From download to scene, section 10](79-geo-data/process.md#10-trying-a-change-in-the-page-the-drive-lab) and `worlds/norway/lab/README.md`, "The sweep".

- **`bun worlds/norway/lab/sweep.ts`** builds squares of the national map in Bun with the page's own builder code, nothing copied, and measures five checks whose bars were committed before the first run: things in each other, floating and buried buildings, steps in the driving surface, seams, holes.
  Squares by seed across ten kinds of place, or named. A run and its summary go to `work/drive-lab/sweeps/`; accepted findings live in `worlds/norway/lab/accepted.toml`. The lab's page goes to `?go=<east>,<north>`.
- **First run** (seed 1, 30 drawn squares plus Lillehammer, Halden and the squares of the N10 bar): 36 squares in 113 s, at most 1.5 GB a process, 718 findings. Inside 530 (296 roads through buildings, 63 trunks in cars), houses 53, steps 103, seams 0, holes 32.
  Lillehammer's tree in a parked car (1.0 m in, 12 m north of the view) and Halden's frozen bridge step (36 cm, way 705890708) are among them. A second run on the same code: nothing new, nothing gone.
- **Not found:** the three steps the coordinator accepted after N10 lean. The wheel lines run through all three spots and bend by less than 2 cm there now; the code has had "roads lie level across" (bb14d2f4) since. They were dropped from `accepted.toml` after the review (below).
- **Five findings picked blind** (file order, index (k + 1/2) x N / 5) and judged from the built data: 5 of 5 real, two of them only just over 5 cm.
- **Review and repairs (same day).** An independent reviewer looked at 22 findings in the drawn world (`work/drive-lab/review-build-4.md`) and said to trust the sweep after fixes. The repairs, none of which changes a bar:
  water is read within 10 m of a wall, not at one point; the drive exemption covers only a drive's end inside its own building; a place counts once per check; holes are named after the tunnel and measured in metres, and a tunnel's mouth inside a building is new; seams give their largest difference and a test shows the check fires; a link stands on open ground; squares that measure next to nothing are named.
  **The three N10 entries are dropped from `accepted.toml`:** all three spots step at most 0.8 cm now. The 24.2 cm step 12 m from the second spot (primary 739522793) is an ordinary finding.
- **Run 3** (same 36 squares, 28d247b2): inside 577, houses 52, steps 77, seams 0 (largest difference 0.7 cm), holes 33. Against run 1: 47 new drives through buildings; 26 steps merged into places of another kind; 32 holes renamed; one tunnel mouth in a hospital;
  the warehouse in the sea is 4.3 m now, not 9.3 (its wall's foot, held at the ground at its ends, still stands 4.3 m over the sea where the shore cuts in under it; not looked at). Summary: `work/drive-lab/evidence/build-4/summary-2.md`.
- **Second review round, one more repair.** The warehouse in the sea (-36/6737) was still a false alarm: its flagged wall point lay 4.4 m into the neighbouring square, whose water the sweep never read (each square draws water over its own kilometre).
  Water is now read in the square a point lies in, and near a wall only as the sea over a sea bed (a pond 10 m up the slope had made a wall "buried" 6 m in a trial). A neighbour's cars and trees at a shared edge are measured too; a link never stands in water, and where all is water it flies (14 links).
  **Run 5** (089069f1): inside 577, houses 52, steps 77, seams 0, holes 33. Against run 3: the warehouse is gone; a floating industrial hall of 0.11 m in 294/6559 is back as in run 1 (run 3's looser water rule had hidden it). Summary: `work/drive-lab/evidence/build-4/summary-3.md`.

## 2026-12-20 · Released: the faster check, Leitbild's new addresses, the drive lab's sweep (91ef5fce)

Released on the owner's yes together with Leitbild 7f69afeea (wiki 10ac7518). Live since 15:29, and checked on the public site by the deploy's own 21 checks.

- **In it:** the check's rows side by side, Leitbild's list of seven items at their new addresses, the sweep of the drive lab, and the release of the Norway page by itself (`--page`, not yet tried against a server; not to be used before its test has run).
- **Leitbild:** its saved simulations of before are gone, as decided: they had the old form. A screen that shows Leitbild starts a new one.
- **Seen:** this release's own viewer and server on the Mac with leitbild.app itself: *Halden: loss of offsite power* on the 14 screens of the control room demo, all showing after 19 s. The list of items on leitbild.app is the same as `server/live-apps.json`, item by item and view by view.
## 2026-12-20 · The drive lab, build 5: a parked car stands only where there is room for it (released with eb0162ae)

The owner saw a tree growing through a parked car at Lillehammer and chose the first step of the sweep's findings: "Start with those two" (trees in parked cars, cars inside buildings).
- **The rule** (`worlds/norway/room.ts`, described in [How the data is fused](79-geo-data/fusion-architecture.md)): a parked car stands only where its whole body, with a margin of 0.1 m (`rules.ts` `REGION.parked.margin`), is clear of building walls as drawn, tree trunks as drawn at the foot, lamp posts and poles, and other parked cars. The car gives way and the tree stays. One test for car parks, paved yards and kerbs (in the plan) and for drives and homes (in the piece, after the plan's cars). Of two cars too near, the higher lot stands. A car gives way only to cars that are clear of what stays, so both sides of a square's edge decide alike. Seven unit tests: a wall at a corner, a trunk, a post, another car, a car at an edge seen from both squares, the margin, and the car bodies.
- **Causes confirmed in the code:** trees were never tested by cars; the car-park rows tested a wall at the car's middle on a 2 m grid; a home's car tested a wall 1.1 m from its middle. Most cars in buildings were in fact cars on drives that run into garages.
- **Sweep on the same 36 squares** (f01c76e8, `work/drive-lab/evidence/build-5/summary.md`, `comparison.md`): trunks in cars 63 → 0, cars in buildings 40 → 0, cars in cars 9 → 0, posts in cars 4 → 0. Nothing new and nothing worse; houses 52, steps 77, seams 0 and holes 33 are as before.
- **Cars** (20 squares with cars): 3,277 → 3,125 (4.6 % fewer). Car parks lost 0.8 %, paved yards 12 %, drives 21 % and homes 6 %; most were lost at Lillehammer (922 → 859). Details: `work/drive-lab/evidence/build-5/cars.md`.
- **Cost:** the test takes 4–6 ms a square, against 8–11 s to build one at middle detail (Lillehammer, Oslo 261/6649). The whole build time did not change beyond the noise. No pictures were taken: the owner looked at the change in the lab.

## 2026-12-20 · The drive lab, build 6: one tunnel rule kept, two taken out (released with eb0162ae)

The owner chose the three rules of `work/drive-lab/TUNNELS-1-simpler.md` ("Start all three") and kept them, with the parked-car rule. A fresh review of the batch (`work/drive-lab/review-batch-1.md`) then stopped the first. Rules: [How the data is fused](79-geo-data/fusion-architecture.md).
- **A tunnel under buildings drawn as an ordinary road: built, reviewed and taken out.** It was decided per stretch, so it cut real tunnels under buildings in two: 265 of the 896 stretches it flipped have an end that is not a mouth. Squares could also disagree at their halo's edge, and the driving engine and the drawn world would then part. It is to be decided once per tunnel, from all outlines, when the map is next made.
- **At a bridge's end or a tunnel's mouth only the leading road's ground moves.** No softened side edge. The farthest ease is named in the rule tables (`REGION.ease`, 40 m).
- **A mouth's ground opened by its cells' corners: built, kept by the owner, then taken out.** It cleared the vault for a walker (Løvstakk: 8 lines meeting ground → 0), but pictures from outside, before and after from the same eye, showed white see-through holes over and beside the tube at every level (2–3 m at full detail, about 3 × 10 m at middle, up to a 6.25 m cell at far). Lifting the ground onto the tube's shell had closed the mouth. A hillside mouth needs a face and a cutting of its own.
- **Parked cars:** the reaches that keep both sides of a line deciding alike now follow from the bodies and the margin (5.08 m), not bare numbers.
- **Sweep, 36 squares, against f01c76e8:** steps 77 → 72 (Jernbanetorg 73 → 8 cm, Busmoen 82 → 29 cm); inside 461, houses 52, seams 0 and holes 33 unchanged. No measurable builder time.
- **Left:** passages under buildings as tubes until the map rebuild, canopies as closed sheds, the shell above ground at real mouths, torn mouths on hillsides, the pale ground in front of mouths, the 29 cm step at Busmoen and a 19 cm step at Halden (a side road 15 m before a bridge's end).

## 2026-12-20 · Ready for one home: Leitbild's TypeScript, and a person without `style` (branch `one-home-ready`, not released)

The first steps of the move into one repository with Leitbild (the owner: one home first, then the pages, then Norway places as scenes), made where Synergon stands now.

- **TypeScript 6.0.3 and `@types/bun` 1.4.0**, as in Leitbild, so that one install serves both. One repair: `tools/live-measure.ts` took its types from a package Synergon does not declare.
- **A person's `style` is gone** from the component, the code and the tests. Its one value was "dressed", and Leitbild's person has no such setting any more: with one library, every scene that states it would be refused as a whole.
- **The stored scenes change once:** the first start makes `scene-4` from `scene-3`, which it never writes, and takes that one word out, counting it ([the data folders](50-implementation/deployment.md#the-data-folders)). It stops, with nothing
  made, where the word has no meaning, and where both stores hold work of their own. `server/convert-store.ts` goes in the release after.
- **A fresh reviewer** was asked which stored scene would still be refused or changed in more than the word. None that it converts; but a copied data folder could have been made again over a day's work, and an undo step from the days of the clay figure, a damaged file or a
  scene named `set.style` would have kept the server from starting. All four repaired, each with a test.
- **Synergon's copy of the component library is Leitbild's 273282933.** Besides the person, a part's name no longer takes a colon; no name Synergon makes has one.
- **The release programs ask git where the program lies** (`tools/source.ts`, new): its revision, "nothing is uncommitted", the files a check's receipt names, the kept copy of the live site and the Norway maps. Here the answers are the same as before; in a
  repository shared with Leitbild they are about Synergon's own folder, the packages it uses and the files that decide the install, so a change to Leitbild says nothing about Synergon. Tried on made-up repositories of both kinds (`tools/source.test.ts`).

## 2026-12-20 · The private check and the name scan read the real `private/` (branch `one-home-ready`, not released)

Found while making Synergon ready for one home with Leitbild: a worktree has no `private/` of its own, the main checkout has it.
- **The private check** (`bun run dist`: no file of the site may be a copy of a private one) compared nothing in a worktree and passed. It now compares with the main checkout's `private/`; where there is none at all (a fresh clone, such as GitHub's check) its line says so. `bun run deploy` makes the same comparison of what it ships, and refuses without a `private/`. A whole check run in a worktree, as the release trains' are, compared nothing; nothing says that a private file was in a released site.
- **The name scan** reads the private word list from the main checkout too, and its row says how many words it used. There is no such list on this Mac today, so nothing it finds changes. In a repository shared with Leitbild it scans what Synergon is made of, the shared library included, as the receipt does.
- **`tools/source.test.ts`** was in no row of the check; it is now in the row of the tools.
## 2026-12-20 · The drive lab, build 7: the eye and before-and-after pictures (branch `lab-eye`, not released)

Owner: "Yes, do that". Two look fixes had reached the owner without anyone seeing them from outside; the pictures that showed the fault came only by tricks (fly mode, the `flyHeight` setting, key presses). Manual: `worlds/norway/lab/README.md`; process: [From download to scene](79-geo-data/process.md), section 10.
- **`lab.eye({ east, north, above | aboveSea, heading?, pitch? | lookAt? })`:** the eye in the air at a place, looking along a heading and pitch or at a point, held until a key moves it; waits for the page's own `settled` and `framed`; returns the eye as the camera has it, and `lab.state()` now gives the same `pitch`. One small hook in the page's own file (`worlds/norway/visit.ts`: `Fly.hold` and `visiting.hold`), because the flier's tilt and height were private; it does nothing unless called.
- **`pair.ts`:** one batch against a ref and the working copy, pictures by name, `pairs.json`; the ref's worktree is temporary and always removed. Refuses a ref older than `lab.eye`.
- **Test:** the arithmetic (heading and pitch to direction and back, lookAt, wrong asks) in `worlds/norway/lab/rules.test.ts`; no browser in the check.

## 2026-12-20 · The drive lab, build 8: start-up timing and frame rate as lab commands, heights kept on this Mac (branch `lab-timing`, not released)

Owner: "Yes, do that", then "continue". Start-up had been measured once with timing marks never committed; frame rate by nothing. Manual: `worlds/norway/lab/README.md`; process: [From download to scene](79-geo-data/process.md).
- **Timing marks** (`worlds/norway/trace.ts`, own commit): the steps of a go, the world's start and textures, each square's facts, heights, making in laps, plan and send, each piece in laps, height tile fetches, the street engine, each word taken and each draw, on one clock for page and builders. On only in the lab's page. Off, a mark is a call that checks one flag: in Bun a piece's whole set of marks costs the same as an empty loop (1.3 ns); on, 0.5 µs. Left out of the old patch: the marks on asks, on fetching, inflating and unpacking facts (the square's facts wait covers them), on decoding height tiles (`packages/ground` reads nothing but itself) and on the world's smaller parts.
- **`lab.timing()`, `lab.frames({ seconds, move })`, `time.ts`:** seconds to the first picture and to settled and where they went; frame times, draw calls, triangles, the graphics card. `time.ts --place Lillehammer` prints a table and writes the figures to `work/drive-lab/timings/`; it goes through the Mac's gate by itself (3 minutes, or `--alone`).
- **`--heights kept`** for `serve.ts` and `run.ts`: the public service's tiles from `work/drive-lab/measure/heights/`, a missing one fetched once and kept; `--heights local` (the coarse tiles) is gone. With the public service unreachable `time.ts` ran twice in a row: 274 and 275 tiles served, none fetched.
- **Lillehammer by car** (three runs, load 3.9, public service unreachable): first picture 9.03 s (9.01 to 9.09), settled 12.65 s, against 8.78 and 12.46 in the first measure (+3 %, +2 %); street engine 1.71 s, world 1.54 s, pieces 3.24 thread-s, all as then. On a busy Mac (load 8 to 42) the same command gave 11.8 to 25 s.
- **Headless frame times** stand at 16.7 ms (pictures at most 60 a second): they show only frames that take longer; `drawMs` shows the page's own work per picture (Lillehammer by car, quiet: 2.1 ms middle, 3.6 ms 95th; 639 draw calls, 3.5 million triangles).
## 2026-12-20 · The drive lab, build 9: the national map made again by one command (branch `map-trial`, not released)

**21:55** — Owner: "Yes, build it" (a trial map in `work/drive-lab/map-trial`, about 10 GB kept, and the rebuild script).
- **`worlds/norway/bake/rebuild.ts <folder> --extract <osm.pbf>`:** every step of the national map in the order of 19 December (map,
  land cover, register, forest, tunnel heights, names, squares) into a folder of its own; only through the gate with the Mac alone; the
  sources read where they lie, never written; refuses a folder in the Norway work folder and a run that would leave under 30 GB free; a
  step that is done is skipped, `--from <step>` and `--finish` (the last step alone, about 10 minutes) make again; each step's time, memory
  and free disk in `<folder>/steps/`. The sources' days come from the downloads' own records.
- **Lab:** the map `trial` (`lab/paths.ts`, `SYNERGON_MAP_TRIAL`), the sweep's kinds file by map, `--map national|nine|trial` on the sweep.
- **Measured:** 26.5 minutes (map 488 s, land 151 s, register 26 s, forest 261 s, tunnels 41 s, names 13 s, squares 613 s), at most
  6.7 GB resident; 36 minutes in the gate's line before it. The edition equals the served one file by file (518 of 518 SHA-256; only
  `made` and the licence line differ in `edition.json`). Sweep, seed 1, 12 squares: the same 73 findings on both maps.
  [From download to scene](79-geo-data/process.md#2-bake-plan-step-n4).
## 2026-12-20 · Released: parked cars with room around them, smaller steps at bridge ends and tunnel mouths (eb0162ae)

Released on the owner's yes, live since 19:20, checked on the public site by the deploy's own checks. The whole check took 1,629 s (104 rows, nothing failed).

- **In it:** builds 5 and 6 of the drive lab, above, and the log and corrections of the release before.
- **Taken out on the way:** two tunnel rules that had passed the sweep. A review found that the first cut real tunnels in two; pictures from outside showed see-through holes after the second.

## 2026-12-21 · One home, step 3: Synergon in the house; the sound test runs alone

- **00:10** — Synergon moved into Leitbild's repository as `apps/synergon` on local branches (nothing pushed): one commit that moves all
  1,968 files unchanged, merged with both histories kept, one lock file at the house's root. The first model is the same as live, and the
  whole check passes there (28 min, every row). Leitbild's checks leave `apps/synergon` to this one.
- **01:00** — The whole check's first run in the house stopped at `tools/drive-sound.test.ts` ("nothing clicks"), which ran beside the
  other browser tool tests; alone it passed six of six, in the house and in the old place. It is now a row of its own, `drive sound`,
  run with nothing beside it, in the whole check and in `--short` ([sound and voice](50-implementation/sound-and-voice.md)).

## 2026-12-21 · One home, step 4: one library

- **02:10** — Synergon reads Leitbild's code where it is, in the house: 65 imports in 52 files take `@shared/components` (the package's
  front door, or one module of it through its new `"./*"` export) and `@leitbild/street`; the component page reads the plant simulation's
  types in `apps/world/src/plugins/process-plant/library`, those the solver knows by their kind, as the copy tool chose them. The copies
  (`shared/components`, `shared/plant-types`, `shared/street`), `copied-from.json`, `tools/copy-library.ts` and the copy check (C-120,
  retired) are gone. Proof: the component cards are byte for byte the same (72, 29 of them plant types), the first model is the same
  (7a4db893), the site builds and passes its browser proof, Leitbild's boundary check knows Synergon (it uses packages, no app; no app
  uses it). CLAUDE.md and the skill making-components say where the facts are now: one worktree, one commit, nothing to copy.
- **02:40** — Step 6: GitHub reads workflows only at the root, so Synergon's moved there as `.github/workflows/synergon.yml`; it runs
  for a push that changes Synergon's folder, the two packages it uses or the root files of the install, in `apps/synergon`. Leitbild's
  `ci.yml` leaves a change only in `apps/synergon` to it. Locally the split was made in step 3 (Leitbild's checks leave this folder to
  this check); Leitbild's receipt and clean-tree rule now leave it out too, so a Synergon change neither voids a Leitbild receipt nor
  holds up a Leitbild release ([deployment](50-implementation/deployment.md)).
- **03:00** — Step 7, its code: the name scan (C-15) walks the whole house, Leitbild's files as git lists them (4,574, none found), and
  fails when a file under any `private/` folder is tracked (tried: it fails). The moves of `private/` and `work/` into
  `apps/synergon` of the house's main checkout wait for the switch (step 8): until then the live release is made from the old checkout.
- **03:30** — The store conversion goes: `server/convert-store.ts` and its test, now that `scene-3` is deleted on the server (the owner's
  yes, 21 December). The server opens `scene-4` and nothing else; going back before bd5c5697 is no longer possible
  ([the data folders](50-implementation/deployment.md#the-data-folders)). It rides in the release from the house.
- **06:40** — **Released from the house** (the owner's yes): Synergon 20261221T005108Z-c9ff67155 (22 live checks, health c9ff67155,
  scene-4, 37 editions) and Leitbild 3b9bea5f8, whose release holds exactly the files of the one before (Synergon's README now left out).
  Leitbild's main on GitHub holds Synergon since c9ff67155. Open: a release names the whole commit, so a Leitbild-only commit after
  Synergon's whole check needs another; it should be named by the last commit of Synergon's own files.
- **07:20** — A release is named by the last commit of Synergon's own files (`sourceCommit`, tools/source.ts), not by the house's
  HEAD: on 21 December the Leitbild-only fix 3b9bea5f8 after Synergon's whole check of c9ff67155 made the release refuse its own
  checked site. Its tree and "nothing uncommitted" already counted only those files. Tested on a made-up house.

## 2026-12-21 · Scene links, step 1: World keeps scenes of its own, with an edit token, and plays them in sessions

- **14:50** — On the house's local branch `scene-links` (nothing pushed): World keeps scenes outside any Workspace, in
  `scenes/<id>/` of its data folder. `POST /api/scenes` gives a v4 uuid and an edit token; `GET /api/scenes/<S>` gives the record;
  `PUT /api/scenes/<S>` with `Edit-Token` sends the whole record at the version it was read (403, 409, 422 with every fault);
  `POST /api/scenes/<S>/sessions` starts a session, a scene of the reserved Workspace with `from = {scene, version}`; maximum pace
  is allowed there and still refused for screens' `scene-ext-` scenes. Commits 9628c3a1f and 87adc86ca; the page is
  `world/scenes-and-sessions.md` on the Leitbild wiki's branch `scene-links`. Short checks: Leitbild 2 min 38 s and 3 min 40 s,
  Synergon 7 min (the shared form's `from` gained `version`). The 11 new tests use the real plugins.
- **14:51** — The local stack, World at its own port (the site sends `/api/scenes` to World only from step 1b), abridged:

  ```
  POST /api/scenes {}                              201 {"scene":"2d6bfa17-…","editToken":"$TOKEN","view":"/?scene=2d6bfa17-…"}
  PUT  /api/scenes/2d6bfa17-… (supply run, v0)     200 {"version":1}
  GET  /api/scenes/2d6bfa17-…                      {"id":"2d6bfa17-…","label":"Supply run","from":null,"version":1}
  PUT  the same, unchanged                         200 {"version":1}
  PUT  another label                               200 {"version":2}
  PUT  the read of version 1 again                 409 version: "is at version 2, not 1: read it again, …"
  PUT  without the token                           403 edit_token
  POST /api/scenes/2d6bfa17-…/sessions {}, twice   201 scene-1221df6f-…, 201 scene-8f805f3e-…, both from version 2
  GET  /api/scenes/2d6bfa17-…/sessions/scene-1221df6f-…          200 the same, read from its file
  POST /api/workspaces/<reserved>/capabilities/world.scene.read/invoke (on the site)
                                                   200 "Supply run, my copy", from version 2, playing
  ```

## 2026-12-21 · The drive lab in the house (branch `drive-lab`, not released)

**08:40** — Owner: "Yes, go ahead" (the groundwork to run the lab against the house).
- **Where it runs:** the lab's own worktree of the house (`Leitbild-drive-lab`, branch `drive-lab`); its program folder serves the launch entry
  `drive-lab` (port 4181), added to `.claude/launch.json`. A fresh worktree needs `bun install` at its top and `bun run build` once (a
  shared test reads the built model).
- **Where it finds its folders:** `work/anywhere-norway`, `work/drive-lab` and `work/wheel-loader` of the main checkout, as `lab/paths.ts`
  already reads them; on this Mac they are links to where those folders lie, so no command needs a setting. Lab manual, "Start it".
- **`pair.ts` in the house:** it reads `lab.ts` of the "before" version relative to the program's folder, runs that version from the
  program's folder of its temporary worktree, and links in the installed packages of every workspace (the house installs per app). A version
  from before the move is refused before anything is made.
- **Proof:** `check --worlds` passed (26.7 s); `time.ts --place Lillehammer` from the worktree with no setting: first picture 9.52 s, settled
  13.20 s (3 runs, Mac load 6), 273 height tiles from this Mac, none fetched; one pair against `main`: the same picture on both sides; a sweep of
  32 squares of the trial map in 130 s; the lab on port 4181 went to Lillehammer by car in 10.1 s without an error.

## 2026-12-21 · Start-up try B: the builders start before the textures are painted (branch `drive-lab`, not released)

**09:15** — Owner: "yes, start the two start-up tries". The surface textures and the leaf sheet are made as textures at once and painted
by `paint()` (./look.ts `tiles`, ./plants.ts `leafSheet`); the world sets its builders going and asks for the first squares round the place
before it paints them (about 1.5 s on the page), so the builders no longer stand idle meanwhile. Nothing is drawn before the paint is done.
Figures follow with the timing of both tries.

## 2026-12-21 · Start-up try A: the first picture waits only for what is near (branch `drive-lab`, not released)

**09:40** — The first picture after a go waits for what is in view nearer than the new setting `firstReach` (500 m) instead of the whole
reach (1000 m); the rest of the reach comes after it, nearest first, as before (`Country.within`, ./visit.ts). At 1000 or more it behaves as
before. Measured on 20 December with the reach itself at 500 m: Oslo by car 14.3 → 10.4 s. Figures of this try follow with the timing of both.

## 2026-12-21 · Start-up try B repaired: the builders start when the page opens; `time.ts --set` (branch `drive-lab`, not released)

**09:44** — Try B as first built gained nothing: the first squares were asked 0.07 s after the go, but came back only after the textures were
painted. Measured in the lab page: a worker made just before 1.5 s of the page's own work first ran 1,504 ms later (classic and module alike), so
a new worker starts only while the page has nothing else to do. The builders are now made when the page opens (./visit.ts), and are loaded by the
time a place is picked; Hjerkinn by car with `firstReach` 1000: "the road's square stands" 0.87 → 0.07 s, first picture 4.85 s (one run, not a
timing). The `builders` setting now shows only after `lab.rebuild()`, also before the first go.
- **`time.ts --set <setting>=<value>`** (repeatable) sets settings before the go, so that a setting is tried without an edit.
- The times of day of the two entries above are wrong: try B was made at about 09:01, try A at about 09:03.

## 2026-12-21 · Start-up tries timed: old code, try B alone, both tries (branch `drive-lab`, not released)

**13:30** — `time.ts`, 5 runs each by car, Mac alone, back to back per place, 10:20–13:27 (the Mac was not quiet: load 2–12 with other agent
work). Middle of the runs, first picture / settled, seconds. "B alone" is both commits with `firstReach` 1000 (`--set`); the old code is d8aad80a3.

| Place | Old code | B alone | B and A |
|---|---|---|---|
| Oslo | 14.46 / 21.61 | 13.67 / 21.07 (13:18, again; the first set lost 3 of 5 browsers, not seen again) | 9.41 / 21.57 |
| Lillehammer | 9.30 / 12.96 | 8.34 / 12.12 | 6.30 / 12.94 |
| Lom | 6.85 / 11.44 | 6.48 / 10.31 | 7.49 / 14.62 (13:27, again beside the old code under more load: 8.91 / 18.78 against 12.58 / 18.60) |
| Hjerkinn | 5.84 / 9.68 | 4.99 / 8.93 | 3.29 / 8.91 |

- **B** takes 0.7–1 s off both the first picture and the settled world: the road's square now stands 0.1 s after the go at Lom and Hjerkinn
  (was 0.9–1.5 s).
- **A** takes a further 1.7–4 s off the first picture and leaves the settled world where it was. By car the first pictures are the same as
  before; from the air the far edge can show sky in the first picture until the rest of the reach comes (Lillehammer, Hjerkinn).
- Figures: `work/drive-lab/startup-tries/round2/` (not committed).

## 2026-12-21 · The drive lab's tools: old against new in one timing, crashed runs left out, every flag checked

**14:20** — Three things that tripped up the start-up tries this morning (agent work, about 2 hours).
- **`time.ts --against <git ref>`**: the same runs of an earlier version too, from a worktree of it with its own lab server, the two taking turns
  run by run (old first, then new first), so that a busy Mac weighs on both alike; both tables and "now less before". The worktree is made by
  the new `lab/version.ts`, which `pair.ts` now uses too. First use, Hjerkinn by car, 2 runs each against 536089cd0 (before the start-up tries):
  first picture 6.21 → 3.55 s, settled 10.02 → 9.31 s, 90 s in all.
- **A crashed run** (its browser or page gone) is shown as dashes and left out of the middle, which says how many runs it is of (`middle of 4`);
  before, it counted partly as zeros. Tried by stopping a run's own browser.
- **`lab/flags.ts`**: `time.ts`, `run.ts`, `pair.ts`, `serve.ts` and `sweep.ts` read their command lines the same way: `--help` shows the usage
  and runs nothing, an unknown flag, one without its value or one given twice is refused with the usage (a sweep took `--help` for a go).

## 2026-12-21 · Scene links built whole: six branches in one, wired and checked (branch `scene-release`, not released)

**22:11** — The scene links build put together (agent work: six builders, then the integrator; about 9 hours). The house's branch
`scene-release` is `scene-links` with main (0081a65cd) and the six builders' branches merged in turn: `sl-world-answers`, `sl-world-scenes`,
`sl-leitbild-pages`, `sl-manual`, `sl-synergon-server`, `sl-synergon-viewer`, each without a conflict. The Leitbild wiki's branch of the same
name has `sl-world-scenes`, `sl-world-answers` and `sl-leitbild-pages`. `sl-scene-text` waits for a later gate. The contract is the Leitbild
wiki's world/scenes-and-sessions.md; Synergon's side is [scenes and sessions](50-implementation/scenes-and-sessions.md).
- **Wired across the branches:** a send (`PUT /api/scenes/<id>`, and a session sent to its scene) answers `{scene, version, changes}`, the
  changes worked out by the shared `changed(was, now)`; the scene's notes are checked once, by the shared reader; the old run names,
  `shared/project.ts`, `shared/project-commands.ts`, `LiveItem.runs` and the content list's `editable` went with their last readers; each
  running simulation shows its Leitbild session id; component cards link demos at `/?demos=`.
- **The first whole checks** found what no builder could run alone. Leitbild's validate (10497 tests passed, 27 failed, 18 min): two
  integration stacks built World's scene store the old way, and three fieldwork beginnings now hold each call's name. Synergon's check
  (7 failures, 31 min): `meta` did not say where a scene made from another came from; My scenes did not open on an arrow key; the fake app
  of the live-content checks still used `{run}`; three browser checks waited for the wrong thing (Undo by a label it never had, the 2D/3D
  toggle before the 3D view had opened, a headset in the Examples scene's lighting view). All fixed and run again; the
  [screen protocol](50-implementation/screen-protocol.md) says sessions. Not released: the release (the public sites, the Caddy file, the
  Examples scene's token) comes after a trial.

## 2026-12-21 · Scene links: the review's findings fixed (branch `scene-release`, not released)

- **A session start is no longer a scene's making.** Opening a scene link used up the public site's 200 makings a day; now only
  `POST /api/scenes` counts. When the store is full, the least recently *written* session nobody has open goes first, tested; a stored
  version never changes again; a first send is held to the public scene limit too.
- **One other site.** `otherSite` in `server/live-apps.json` (locally `SYNERGON_OTHER_SITE`) is the site a scene of its things is refused
  to and the page forwards to; `GET /api/health` gives it to the page. The constant in the page and the first app's origin went.
- **A hidden page lets go.** After 10 minutes hidden the page closes its stream, so its session can be swept or given up for room.
- **The guide starts from the example** (`POST /api/scenes {"from": "<examples>"}`), and `not_sent` says so too. A command takes a whole
  scene, as a send does (1 MiB on the public site).
- **Old forms gone:** the `/state` route (the Read gives the same), the restore sentence, the old fixture fields; `appSession`,
  `server/scene-requests.ts`, the Join box's pattern and the words at the edit link of a scene not sent yet.
- **The second whole checks passed** at `bde67f120` (wiki `24d5d90c`): Leitbild's validate, 10506 tests passed, 0 failed, 138 skipped,
  1325 jobs in 15 min 10 s; Synergon's check, 0 failures, 1 warning (13 parameter records read by nothing), 1732.5 s. A local stack and a
  local Synergon server then gave the requests, the page's one session, the edit links and the refusals as the contract says.
## 2026-12-21 · The drive lab's `time.ts --set` takes the builders too

**23:25** — `time.ts --set builders=4` changed nothing: the builders start when the page opens, so a setting marked "rebuild" set before
the go came too late (a fault from cec0578ac; of the settings tried so far only `builders` was lost). After such a set the page is now
loaded again before the go, on both sides of `--against`. Tried at Hjerkinn on foot with `builders=4`: four builders worked (agent work,
about half an hour).

## 2026-12-21 · Norway builders quick wins Q2, Q6, Q7: each piece in its own region, the distance sheets 4× quicker, more height tiles kept

**23:25** — (branch `drive-lab`, not released; agent work, about 4 hours)
- **A piece is drawn in its own square's region** (`builder.ts`): before, it took the palette and house region of whichever square its
  builder had prepared last, so a piece could change colour with the order of work. The new `builder.test.ts` fails on the old code (4 of
  64 far pieces of a fixture town took another region's colours).
- **The distance sheets make nothing per cell** (`street.ts` `paint`, `Math.sqrt` instead of `Math.hypot`): 3.8× quicker in Bun, 4× in V8,
  and identical to the bit on the fixtures, four real squares and 58,895 recorded real calls (13.5 million cells).
- **Each builder keeps 48 height tiles, not 16** (`settings.ts`, about 32 MB more each): Oslo fetched 61 tiles instead of 77.
- The sweep's measure on seven squares (heights kept on this Mac) and the pictures did not change.

## 2026-12-21 · Norway page quick wins Q1, Q8, Q9: every program made before the first picture, the sun's shadow only while it changes

**23:25** — (branch `drive-lab`, not released; agent work, about 5 hours)
- **Every program before the first picture** (`world.ts` `compile`, `view.ts` `warm`): the programs of every kind of material, the sun's
  shadow's depth programs included, are linked by the graphics card in parallel while the textures are painted, and the stand-in meshes
  leave the scene then. Oslo by car: the first draw
  takes 78–83 ms instead of 350–480 ms; on foot at Lillehammer 60 ms instead of 557 ms. No program is made while driving any more (before:
  five, 10–12 ms of waits).
- **The sun's shadow only while something in it changes** (`world.ts` `draw`): every second picture while the eye, the sun, the square the
  shadow covers, a piece or the plants chosen change, at once after a jump or a lost graphics context, and not at all standing still
  (before: every second picture always, 117–150 redraws in 5 s standing). A newly arrived piece has its shadow within one picture; a settled
  picture is the same, pixel for pixel, as one drawn after forcing a fresh shadow.
- **The wood of plants draws from its leaves' matrices** (`plants.ts`): one upload instead of two, about 250 kB less in Oslo each time the
  plants are chosen again.
- Pictures against 0081a65cd are identical to the pixel; `check --worlds` passes. Details: `work/drive-lab/perf/qw-shaders.md` (not committed).

## 2026-12-21 · Norway page quick wins Q3, Q4, Q5: no car work on foot, the vehicle from the pick, the edition's files together; the nine timed

**23:25** — (branch `drive-lab`, not released; agent work, about 5 hours)
- **No car work on foot or in the air** (`drive.ts`, `visit.ts`): the vehicle (4 files, 4.9 MB), the page's own road reads and the
  `onSquare` hook start at the first go by car; before, every first go did both, whatever the mode. A switch to the car after walking or
  flying reads the roads of the squares that already stand, then begins: about 0.2 s more at that switch (Hjerkinn 1.30 against 1.08 s).
- **The vehicle from the pick** (`Way.going`): its catalogue is asked for when a go by car starts, not after the textures. Its model still
  comes after the world is made, as the page is busy painting until then; its programs are made beside the page as soon as it
  comes (`world.compile`), so the first picture by car waits for none.
- **The edition's three files asked for together** (`edition()`). A preload would have to be written by `release.ts`; not done.
- Every mode by every way in (21 cells: search, small map, deep link, bar buttons, another place, `lab.go`, `lab.mode`) opens, and the car
  drives in every car cell.
- **The nine quick wins together**, against 0081a65cd: `check --worlds` passes; four fixed views identical to the pixel, seven views across
  the modes looked at and the same. `time.ts --against`, 5 runs each, 22:00–23:15: the Mac was busy (texture painting 2.4–4.0 s in most
  runs, against at most 1.75 s), so only 3 of 20 pairs count. In those: Oslo by car 9.86 → 9.23 s first picture, 22.3 → 20.8 s settled;
  Hjerkinn by car 3.85 → 3.32 s and 9.79 → 9.25 s. Over all runs the middles of all four places lean the same way (first picture −3 to −21 %,
  settled −5 to −15 %), but a quiet round is still to be timed. Figures: `work/drive-lab/perf/data/combined/` (not committed).
## 2026-12-22 · Scene links fix round: scenes written from scratch, read as text, the edit link follows (branch `scene-release`, not released)

- **Scratch-first, both sites.** Neither manual starts a new scene from the closest shipped scene or the example any more: a new scene
  starts empty (`POST /api/scenes {}`) and is written from the brief, in the shape each manual shows (Leitbild: one ambulance, one call,
  one hospital, every section once; Synergon: a room, a door, a workstation with a seated person, `told.notes`), with the words the site
  describes. Each drift test sends its skeleton to a new scene (200) and plays it. Shipped scenes and the example are an offer to the
  person; `{"from": S}` makes a copy only when the person asks, to go on with a scene given without its token, or after a lost token.
  Synergon's operating Skill and its `not_sent` hint say the same ([scenes and sessions](50-implementation/scenes-and-sessions.md),
  [agent how-to](80-reference/agent-how-to.md)).
- **Read as text.** Both sites answer `GET /api/scenes/<S>/text`, `/versions/<n>/text` and `/sessions/<R>/text` (`view=full|briefing`),
  `text/markdown`, any origin; both scene pages have Read links. The manuals' loop reads the text against the brief and checks before
  hand-over. Synergon's public server lets another site's page read a scene and its text. World's plugins describe every word the
  shipped scenes set; the text says a labelled table by its label. The Leitbild Assistant reads only `view=briefing`.
- **The edit link follows the scene (Leitbild).** Holding the token, the scene page asks for the versions every 1.5 s while visible and,
  on a newer one, starts a fresh session of it within about 2 s and says so. The map opens at its Starting View again (World cannot
  yet give or take its camera).
- Branches fx-world-scenes 0d5fcc7d7, fx-manual 7d2dfedf7, fx-synergon-server 482ba77b8, fx-leitbild-pages 1693c94a6 merged into
  scene-release; the Leitbild wiki's contract page and authoring page follow (wiki `53050bce`).
- **The guides tried by fresh agents.** One agent per site, given only its `/llms.txt` and curl against a local stack, wrote a scene
  from a brief. Both wrote from scratch and were accepted; what they missed went into the guides (`a29532c19`). Leitbild: orders at
  fixed scene times, a scene with no end time, icons by word, a `door` script beside `lb`. Synergon: a person's body beside its
  posture, a seat's place at its desk, which way a thing faces, how the text says walls and facings; `/api/health` names the guide.
  World's `execution.advance` now ends exactly at a target given in decimal minutes (it stopped a millisecond short), and an unknown
  map icon is refused by its id (400) rather than failing.
- **Checked whole before release 1.** The first whole Leitbild check stopped at the wiki: a link to the manual's drift test pointed
  outside the wiki's source corpus (tests are not in it); it is a plain path now (Leitbild wiki `e4eb0503`). Synergon's whole check
  then failed three runs of three in `server/room-public.test.ts`, a different test each time (60 s timeouts while the Mac stood at a
  load of 12 to 15 beside the other rows); alone the file passed, 15 of 15. Its tests count per minute and per hour, so it is now
  a row of its own, `public server`, run with nothing beside it as the clock's browser checks are, and left out of `server`
  ([checks](40-method/checks.md) C-137). Both whole checks run on the commit that carries this entry; their results are in the
  round's report.

**Scene links released, on the owner's yes** — Both sites run them: Synergon `d6927162d` (its whole check passed on the fourth run; the three
before failed on timeouts in the public server's tests, which now run alone) and Leitbild `a5fa70f17` (released with three named timing tests,
`--force-check`, new that day). Seen from outside: Synergon's health and example scene; Leitbild's health, `/llms.txt` and a new, empty scene. The
old store `scene-4` and Leitbild's nine old Workspaces are deleted. Not yet done: the owner's live trial, then one batch of fixes.

**Development moves to another machine** — From 2026-12-22 the main work runs on the owner's Windows PC under Claude Code. GitHub holds one
branch, `main`, in this repository and in the Leitbild wiki; unmerged work is kept in a private archive repository.

**The drive lab runs on the Windows PC, and tells more** — Headless Chrome draws there with the graphics card (`tools/render.ts` GRAPHICS, Direct3D),
the car is built (`server/durable.ts`: Windows syncs only files open for writing, and no folder), an earlier version's packages are linked as
Windows allows (`lab/version.ts`), and `time.ts` runs without the Mac's gate. New: scenery a builder has finished is kept for the next page of the
same builder code and map (`lab/keep.ts`; `--fresh` switches it off, timings always do); `lab.fill` and `time.ts --fill` say how fast the land in
the picture fills; `lab.frames` gives the graphics card's own time. The manual is `worlds/norway/lab/README.md`. First figures of the PC (Ryzen 9
9950X3D, RTX 4090; by car, heights kept, 3 runs, middle; first picture / settled): Oslo 6.65 / 13.27 s, Lillehammer 4.59 / 7.76 s, Lom 3.29 /
6.07 s, Hjerkinn 2.72 / 5.20 s; from kept scenery Oslo opens in 3.3 s. The card needs 3 to 4 ms a picture there, which says nothing about a
visitor's computer: figures of the graphics card are taken on the Mac.

**"Anywhere in Norway" starts faster, with the same picture** — Three changes. The surface textures and the leaf sheet are painted by a worker of
their own from when the page opens (`paint.ts`; the same pixels by hash): they held the page for 1.3 s. Two builders bring the first picture and a
third joins after it; with 12 cores or more four work from the start (`world.ts` `roomFor`, `settings.firstBuilders`). The street engine begins on the
junctions within 250 m and takes the other roads in parts of a few milliseconds (`drive.ts` `nearFirst`; it held the page for 0.7 s in Oslo and 1.3 s
in Lillehammer), and the builder of the visitor's own square makes the pieces round them before any other square. By car on the PC, three runs of each
version taking turns, first picture / everything stands: Oslo 6.60 to 5.47 / 13.14 to 9.91 s, Lillehammer 4.62 to 4.22 / 7.76 to 6.26 s, Lom 3.37 to
2.65 / 6.19 to 3.81 s, Hjerkinn 2.71 to 2.10 / 5.15 to 3.33 s. Pictures of Oslo and Lom before and after differ in 0 and 3 dots of a million. Not yet
measured on the Mac, whose 8 cores take the more careful rule. `time.ts` on Windows now keeps to one thread of each core: Windows had put two busy
threads on one core for minutes, and everything took 40 % longer.
## 2026-12-22 · The whole check at most once per release; GitHub's check gets 40 minutes

- **The rule.** From 11 to 22 December at least 91 whole checks of the two programs took 41 hours, and 35 of them failed or were
  stopped. A commit now goes to main on its short check, the whole check runs at most once per release, and only four things stop a
  release. The rules are in the repository's root `AGENTS.md`, "Checking and releasing"; [checks](40-method/checks.md) and
  [deployment](50-implementation/deployment.md) follow them. The deploy still asks for the receipt of a whole check.
- **GitHub.** The quick checks may take 40 minutes instead of 20 (four of the last six finished runs on main were cut off), and a push
  that changes only this wiki starts none.

## 2026-12-22 · The Norway page can be released from the Windows PC

- **The release tool on Windows.** `tools/unix.ts` finds ssh, the shell and rsync; the deploy starts its logins a minute apart, because Windows'
  ssh cannot share one. The test of the page's own release path, never run before, passes there (24 points). The first release of the page
  broke off in its upload, with the logins 8 seconds apart: the server locked the address out. The live site did not change. What the PC needs is in [deployment](50-implementation/deployment.md#from-a-windows-pc-2026-12-22).
- **An older server on Windows.** The live release's own server, with which a page is checked, did not start there; `tools/windows-flush.ts` helps it in the check only.
- **The checks on Windows.** File paths, Python, ending a tool, and Direct3D's remark X3595 on a texture read in a loop. Six causes, none of them a fault of the site.
- **The first person on a component's page.** In a browser that has no programs kept the page stood still for 17 s on Windows, on the live site too: all programs of a
  person were made by the drawing that needed them. They are now built beside the page first (`component-view.ts`), and 4.6 s remain. On the list: the
  scenes' `ShaderQueue` for the component page, with which a scene has no such stall.

## 2026-12-22 · The Norway page released from the PC, and what a whole release needs there

- **Released.** The Norway page went live from Windows at 21:59 UTC (d4f77a4ca, 557 s, a login a minute), and a second time at 22:57 UTC with the control bar.
- **The first whole check on Windows** found 9 failures in 36 minutes. One was a fault of what would have shipped: the release records named the folders with
  Windows' own strokes (`generator/lift.ts`). The others were the checks': a page behind another one is not drawn, headless Chrome waits for ever for a
  yes to a screen capture, a fresh Chrome guesses a slow line, links need an administrator, and Direct3D's compiler outlasts a wait of 2 s.
- **Back from a driving page** a component's picture was framed for a square until the browser told it its size, for a moment, or longer in a busy
  browser; it now looks for itself (`component-view.ts`).
- **The models stay those of the live release** when their sources have not changed (`tools/live-models.ts`): the PC's mathematics gave 22 of 37 another digest.
  [Deployment](50-implementation/deployment.md#from-a-windows-pc-2026-12-22) says how.
- **On the list:** a first visitor on a cable may be guessed below 2 Mbit/s by a fresh Chrome, and then nothing is fetched ahead for them; a connected
  flight stick brings the note on game controllers into every room; and the server's test of a body too
  large can see the closed connection before the 413 when the computer is busy (once in a short check beside another check, never alone).
- **Found, not repaired:** in a browser that has no programs kept, a component's page stands still for 17 seconds on the PC when it draws its first person.

## 2026-12-22 · A plain tipper truck that works

- **The Grovberg ROY-320**, a four-axle tipper of 32 t, of plain shapes: it drives full and empty, reverses, tips, spills, holds on a slope of 10 % and falls over when it is driven badly.
  Ten open and seven held-back checks hold, two of them narrowly: [Tipper truck](73-tipper-truck/overview.md). On a branch, not released.
- **Found, not repaired:** gravel that runs over the sides of the wheel loader's lorry is not counted as spilt: with two buckets 2.2 t lie beside it, and the page says none.

## 2026-12-23 · A Norwegian fire engine

- **The Grovberg LIV-180**, a crew engine of 18 t with 3,000 l of water: it drives on a practice road, slides, falls over in a bend taken too fast, and works at a scene with pump, crew, nozzles and hydrant: [Fire engine](72-fire-engine/overview.md). It has a lighter version for a distance.
- **Leitbild:** its fire engine now names this component as what it looks like.
## 2026-12-22 · One control bar for whatever is driven

- **`packages/bar`.** The bar of the wheel loader's page, its keys and its game controller are a package of their own, taken out of `viewer/src`. The loader's page uses it from there and looks as before.
- **The Norway page.** Walking, driving and flying each have a table of levers in the form a simulation has (`shared/simulation.ts`). The white card with its help line is gone; the place's name stays small at the top. C changes the view, V no longer does.
- **Letters and arrows.** W A S D are the arrows, unless a table gives the letters levers of their own, as the ambulance does: then the arrows are a second stick, on the right.
- **Short clicks.** A click on a drawn button that is shorter than one picture is no longer lost; keys already had this.
- **Open:** the drive lab's `lab.state()` reads the old help line (`#help`), which is gone, and its list of keys still has V.
**2026-12-22, evening** — The page of Norway can stand in another page's frame (`?framed`) and shows the view from the seat of a
vehicle it is told of: Leitbild's new "Ride along" on a unit's card. Road units keep to this map's lanes, flying ones go
60 m over the ground. The planned `frame-ancestors 'none'` needs an exception for this page
([deployment](50-implementation/deployment.md)). [The framed page](50-implementation/framed-page.md).

## 2026-12-23 · The Norway page draws every vehicle it is told of

- **All of `vehicles`.** The framed page drew only the one that is sat in. Now each vehicle of the message is drawn on its own way (`worlds/norway/others.ts`), with one clock for all; one that is no longer named is gone.
- **Cut.** What moves a vehicle left `ride.ts` for `moving.ts`; `ride.ts` is the seat alone. Two of a kind share their shapes and materials (`vehicle.ts`).
- **Shadows.** The sun's shadows were drawn anew only when the eye or the scenery changed; a vehicle that drives past an eye that stands still now says so (`World.moved`).
- **Ten vehicles** on one road near Lom, 1280 x 720, the owner's PC, other checks running beside it: 5.4 to 6.0 ms a picture in the middle, 8 to 11 ms at the 95th of a hundred, 1,540 draws; the same view without them 1.0 to 1.2 ms and 378 draws, its shadows standing still. Only the ambulance had a lighter version.
- **Not there yet:** Leitbild sends only the ridden unit. Vehicles do not make room for each other: several units at one station stand in one another.

**01:20** — The ride along with one of Leitbild's units can be steered (the owner, 23 December): the camera from behind goes round it by mouse,
by two round sticks and a slider; a tall mark stands on where it is going; and a person can take control, on the road and in the air, while
Leitbild's map follows. [The framed landscape page](50-implementation/framed-page.md).
**2026-12-23** — [A patrol car](71-patrol-car/overview.md), the Grovberg VIK-260: its page has a practice road with a stop line and bends, dry
or wet, and its blue lights flash. The component page lights whatever lamps a run says are on. On the Norway page a visitor chooses what
to drive (*Drive with*, or `?vehicle=`), and B switches the blue lights of what has them.
## 2026-12-22 · The tipper truck gets its finished look

- **The ROY-320 looks like the loader's sister:** yellow cab with glass, lamps, mirrors and a place to work in, dark steel body, the make's badge. 50,812 triangles in 44 draws, 1.11 MB.
- **A lighter version for a distance** from the same numbers: 15,116 triangles, 0.39 MB: [Tipper truck](73-tipper-truck/overview.md#its-look).
- **Lighter versions are now served and used,** for every component that has one: the release carries `light.glb`, and the Norway page shows it from 40 m on. So far the emergency ambulance and the truck have one; a page draws one vehicle at a time still.
- **Every movement was swept for touching parts;** three clashes mended, one of them (the cylinder through the body's front wall) in the plain truck already.
- **On every component's page** the stated facts now come first and what only the drawing says (what a camera sees) last: make, model and weight stood behind the cameras, on the wheel loader's page too.

## 2026-12-23 · The tipper truck on the roads of Norway

- **The ROY-320 can be chosen in "drive anywhere"** and starts full. It pulls against its weight and the slope with the numbers of its own page, and it tips 16.8 t onto the real ground: [On the roads of Norway](73-tipper-truck/overview.md#on-the-roads-of-norway), which also says what is different there.
- **The street engine has one new word, `pull`:** how hard a vehicle can speed up just now. Whoever does not say it drives as before.
- **Any road vehicle whose body tips** gets the load and the two buttons: a joint with the signal `tip` and a card with the truck's simulation are all the page asks for.
- **Its lamps are parts of their own** now, so that they can be switched on.

## 2026-12-23 · The tipper truck in a yard that others work in

- **The loader can fill the real truck:** it stands in the loader's yard, gets heavy, drives off and tips on the same ground: [Together with the loader](73-tipper-truck/overview.md#together-with-the-loader).
- **Repaired:** gravel that runs over the sides of the lorry or the truck now counts as spilt. Before, 2.2 t lay beside it and the page said none.
- **The truck's program is in two parts now:** the stone in its body (`body.ts`) knows nothing of the ground; the ground round one truck alone is `lot.ts`. 19 wild drives on its own page came out the same to the last digit.
- **Lesson 6 of the loader allows 2,200 kg spilt, no longer 800:** two good buckets lose 1.4 t over the sides whoever drives, which nobody counted before; the 800 kg for mistakes stay.
- **Known limit:** with two loaders at one truck, both are told all that runs over its sides.
## 2026-12-23 · The first whole release from the Windows PC

- **Released.** The whole site at 01:20 UTC (3d2c988b2; police car, fire engine, tipper truck, the freeze of a component's page) and the Norway page at 01:46 UTC
  (6644f8936; other vehicles, ride controls). The whole check passed with 0 failures in 39 minutes; 36 models stayed the live ones, 4 were built on the PC.
- **A part of a map file that comes short** is asked for again (`worlds/norway/packs.ts`). Before, the picture broke off in 4 of 6 tries on the Mac; with it in none of 12.
  The short answer itself was not caught in the act, so this rests on the tries.
- **Times and lessons** are in [deployment](50-implementation/deployment.md#from-a-windows-pc-2026-12-22).
- **On the list:** `tools/windows-flush.ts` can go; the Norway page has no favicon (404).
## 2026-12-23 · Pick a spot on Leitbild's map

- **"Drive anywhere" now shows Leitbild's own map,** with every road down to the small streets, over a soft relief. Search by name is as before: [The map to pick a spot on](50-implementation/deployment.md#the-map-to-pick-a-spot-on).
- **The map is one shared part** of the house, `packages/map`, used by Leitbild and by this page. It is loaded only when it is seen.
- **A click on a road begins the drive on that road.** Before, a straighter road up to 500 m away could be taken instead.

## 2026-12-23 · The tipper truck's cab: the driver sees out of it

- **Repaired:** the wide pale strip on the left of the driver's view was the front post. The windscreen now goes round the corners and the door's window begins further ahead, so that a post hides 9 degrees and not 14; both mirrors stand in the side windows.
- **The cause of the seams on it:** the cab's flat side pieces (door, lining, window) were built inside out, so one looked through their near side. Repaired in the function that makes them; the cab's drawn shapes hold 2.67 m³, not 2.27.
- **Advice while tipping:** as soon as the heap holds stone back the display says to drive forward slowly with the body up; that empties the truck. With a heap ahead too it says "No room ahead" instead of two pieces of advice that contradict each other.

## 2026-12-23 · The fire engine's cab: slimmer front posts

- **As on the tipper truck:** the windscreen goes round the corners and the doors' windows begin 2 cm further ahead. The left post hides 9 degrees of the driver's view, not 12, the right one 5, not 7. Both mirrors stand 23 cm further back, in the side windows, clear of the posts.
- **Also:** the lining over the windscreen reaches 1 cm lower and covers a red edge that was seen from the seat.

## 2026-12-23 · The nuclear components, looked at one by one

- **The gallery shows machines.** The coolant pump's motor, the battery's cell and ten more stood beside the machine they are a part of, with its picture. They are found inside it, or by searching: [the gallery](50-implementation/component-page.md). The rule is in `packages/components/GUIDE.md`, "Parts and connections".
- **"In Leitbild's plant" on the page of each:** which parts of the reference plant it is, the numbers both state, and why where they differ. The component says it itself (`[carried.leitbild]`, `packages/components/GUIDE.md`), and World's tests hold it to the plant; from Leitbild's next release each of those parts leads to its component's page.
- **Corrected after two engineers recalculated all eleven:** both water pumps run, none waits; two jobs shut valves on a running pump; the strainer was rated below its pump; the heat exchanger's example did not follow from its own heat transfer; the diesel's start time.
- **Both water pumps can be run:** start, throttle, let the water run low. One small model for both, `simulations/water-pump`; another pump is a row in it and the same facts ([The simulation of a water pump](50-implementation/component-page.md)).

- **The Halden quarry in the Norway page** (23 December, branch `claude/shared-quarry`, not released): the owner asked for it in the normal map instead of a page of its own. Marked and found
  by name, with Loader, Truck and Invite near it; its program runs in Synergon's own server ([how](50-implementation/deployment.md#the-halden-quarry-in-the-norway-page)).
## 2026-12-23 · Water drawn as warm as it is

- **A run can colour what it draws by its temperature**, on one scale from blue to red that stands beside the picture (`warmth`), and a job can leave out what is not there during the work, such as the water of a drained vessel (`without`): [the component page](50-implementation/component-page.md).
- **`simulations/plant-run.ts` and `simulations/water-and-steam`** hold what the runs of a nuclear plant's components have in common. No page uses them yet; the pressurizer comes first.

## 2026-12-23 · A pressurizer, cut open and running

- **[The component page](50-implementation/component-page.md) has the pressurizer of a four-loop plant:** its facts beside Leitbild's numbers, its inside, one heater replaced step by step, and a run: the relief valve sticks open, and the level rises while the reactor loses its water.

## 2026-12-23 · The relief valve that sticks open

- **The relief valve and the block valve of the pressurizer** are a component: a small pilot lets the steam itself lift the disc. In its run the lamp says shut while the tailpipe grows hot; the block valve ends it. Its job opens the valve and laps the seat.

## 2026-12-23 · A steam generator whose level goes the wrong way

- **The steam generator with U-tubes** is a component: cut open with its tubes, separators and dryers. In its run the turbine takes more steam and the level rises although water is lost; feedwater can be lost and a tube can break. Its job opens both manways and plugs a leaking tube.

## 2026-12-23 · The reactor vessel, and the heat that stays

- **The reactor vessel with its core and rods** is a component: 193 fuel assemblies, three of them drawn rod by rod. In its run the rods fall in and the heat does not end; hours later the water boils away unless some is sent in. Its job lifts the head and takes out one assembly.

## 2026-12-23 · The control rod drive: a counter and a rod

- **The control rod drive** is a component: three coils and two sets of latches lift the rods step by step. In its run the latches fail: the counter climbs on while the rod lies on the bottom, and the position indicator tells the truth. Its job changes the stack of coils.
## 2026-12-23 · A component's model in a window of Leitbild

- **`/components/?framed#<id>` is the component page for another page's frame:** the model alone, with Move, Cut open, Take apart and Person. Leitbild opens it from a card with "Open in 3D" and shows its own live numbers beside it. The words between the two pages stand in [Pages in another page's frame](50-implementation/framed-page.md).
## 2026-12-23 · A pump that water in its own steam line stops

- **The turbine-driven auxiliary feedwater pump** is a component. In its run it starts with water in the cold steam line: the governor opens fully, the steam follows, the wheel runs too fast and trips. With the line drained it holds its speed. Its job runs the pump by hand, without the battery.
## 2026-12-23 · A valve that passes its test and does not shut

- **The main steam isolation valve** is a component: gas shuts it, oil holds it open. In its run it passes the usual small test, and when the steam pipe breaks it sticks three quarters down, because its gas has leaked away; both lamps say no more than in the test, the gauge does. Its job changes a dump valve and refills the gas.
## 2026-12-23 · The demand is not the valve

- **The feedwater control valve** is a component: air opens it, a spring shuts it. In its run the diaphragm tears, and a board shows the level falling and the demand climbing while the stem shuts. A second start has a stem that sticks: the level swings though the control system does nothing wrong. Its job renews the diaphragm.
## 2026-12-23 · A pump that runs for nothing

- **The safety injection pump** is a component: eleven impellers on one shaft. In its run the lamp is on and the pressure looks right, but the reactor's pressure is higher and nothing goes in; with the return line shut the pump boils its own water and ruins itself within minutes. Its job changes the whole inside of the pump.
## 2026-12-23 · A tank that nobody starts

- **The safety injection accumulator** is a component: water under nitrogen behind two check valves. In its run nothing comes as long as the reactor's pressure is higher than the gas's; then the tank empties by itself within a minute, and the gas follows unless the valve is shut in time. A third start has the valve left shut. Its job looks inside a check valve.
## 2026-12-23 · A line of rails told from outside

- **The page of Norway** can be told a line of rails, what runs on it, its lamps and its gates by the page round it, and shows the view from the front (`framed-page.md`). It lays the ground to the line before it builds a square and leaves the map's own rails there out. It knows no railway: the truth about every train stays with the sender. The heights along Sarpsborg-Halden come from the public tiles (`lab/line.ts`).
- **After a ride along the line:** no bridge stands on a track with its pillar any more (`worlds/norway/pillars.ts`: it goes beside the track, or is left out), a tunnel in a bend has no light between its pieces, and the view from outside begins 40 m from the train.
- **One circle, "Look":** W A S D never move a camera on the page of Norway any more. Riding along has one stick, on the arrows and the mouse; from a seat the look comes back by itself. The sticks of the bar and its view button have a word under them. Who has the handle of a body on a told line moves it with W and S: the page asks, the sender moves (`framed-page.md`, `hand`).
## 2026-12-23 · A train of the library on the line

- **The electric regional train** (Grovberg FREM 200) is a component: a first, plain model of five cars that can be laid on a track one by one, 240 seats, 98 draws. `tools/curve.ts` lays a train's cars in a bend and looks for clashes and gaps at the gangways.
- **The page of Norway** draws it on a told line when the body names it as its `model`. The driver's handle and the speed needle move with what the page is told, where a model has them. The train is heard: rolling, motors and gears, the brake's air, and a horn on H (`worlds/norway/line-sound.ts`), on or off with M.
- **Cab, nose, colours and saloon** are on it, the same at both ends, and it fits an S-curve ([regional train](81-regional-train/overview.md)). 126 draws, by a named exception for five vehicles.

## 2026-12-23 · The people about a ride in Leitbild

- **The page that Leitbild frames draws the people it is told of,** beside the cars (`cars.people`), with the same figures as this page's own, and one may be walked along with. Leitbild's World moves them with the shared people engine, so the map and every ride show the same ones. The words: [framed page](50-implementation/framed-page.md).

## 2026-12-23 · A sign where the stone is to be tipped

- **The Halden quarry shows where a task wants the stone.** Leitbild's quarry scene hands the place over in the page's address, and the sign that shows where a ride goes stands on it: with the distance for a driver, and "Tip here" where it counts.

## 2026-12-23 · A busy computer closes no quarry

- **A shared quarry is closed for its own work only.** Its limit counted the clock, so a second in which the computer did something else closed it for everybody in it. It now counts the time its thread really worked. One that works too long is closed as before.

## 2026-12-23 · A lower bar with the same words

- **The words under a stick cost less height.** With "Drive" and "View" the closed bar took 19.5 % of a small picture of the fire engine, over the 19 % it may. The letters of a stick stand closer to its rim and the word closer to them: 18.9 %, and the loader, the truck and the police car have a lower bar too.
## 2026-12-23 · A long wait for the picture says what one can do

- **Whoever waits longer than 15 seconds for the first picture of the Norway page is told so,** and what to do if none comes, also in Leitbild's frames.
- **The first picture comes sooner.** The Halden quarry's ground is prepared beside the loading (measured on a fast PC with an empty cache: 8.2 s before, 5.0 s after), and a page that opens at a told place does not wait for the names of all places (on a line of 8 Mbit/s: a train's cab 9.5 s before, 6.9 s after).
- **In a frame** the word that the connection to the map is lost stands just over the middle, clear of what the page round it lays on top.

## 2026-12-24 · A builder for the country's railway file

- **`worlds/norway/bake/rails.ts`** makes one file of a country's railway from the extract of the map ([from download to scene](79-geo-data/process.md)). Tried on small extracts written by hand; not yet on the full map, and nothing serves it.
## 2026-12-24 · The cab's picture shows the keys of today

- **The picture from the regional train's cab at Halden is new:** Space brakes to a stand and Q says that the driver is awake, as in the page. The old one still had Awake on Space.

## 2026-12-24 · Heights along a railway

- **`worlds/norway/bake/rail-heights.ts`** looks up the ground's height along the pieces of the railway file that are asked for ([from download to scene](79-geo-data/process.md)). Written and tested on made-up rails; not yet run on real ones, and nothing serves its file.
- The railway file itself has been made from the full map once, on the PC. Nothing serves it yet.

## 2026-12-24 · What stands beside and over a told line

- A page that shows the Norway page can tell it raised floors beside a line, `floors` ([the framed page](50-implementation/framed-page.md)): their edge is laid along the track, the ground close under them. Tried with the 51 platforms along the way from Oslo S to Halden: 28 lie near enough to that track to be laid, and every stop has one beside the whole train.
- The map's own things now give way to a told line: a house is cut off 2.6 m from the middle of a track (three buildings on that way), and a bridge over the open track leaves 5 m free over the rails (20 of the 67 bridges measured there lay lower, some at the height of the rails, because the ground at their ends is the foot of their stairs or ramp).
- Known and left: stairs up to a raised footbridge are not drawn.

## 2026-12-24 · Every track of the map has sleepers and lies even

- Near by, the map's rails are drawn with sleepers every 0.6 m and rails with sides (`worlds/norway/rails.ts`, `squares.ts`); farther off they are bands as before, a little lighter.
- Tracks get level ground of their own by the rule that roads have (`RAILS` in `worlds/norway/beds.ts`), evened out over about 25 m along them; a track more than a metre higher or lower beside them does not count. Seen from a train at Ski, where the track beside it had gone up and down with every bump.
- The picture ran as fast as before in one comparison from the cab at Oslo S; no other place was measured.

## 2026-12-24 · The railway file: heights both ways, and how it is published

- The heights cover the ways between the stations from Oslo S to Halden in both directions; before, the way back was refused, because the parallel tracks had none. Three tiles more, 249 in all.
- [Deployment](50-implementation/deployment.md#the-map-data-of-the-norway-page) says where the file lies on the server, who reads it and in which order it comes and goes. Nothing is published.
## 2026-12-23 · A pump that hangs in lead

- **The lead pump** is a component, the first of LFR-01, the fictional lead-cooled plant in Leitbild. In its run one of eight pumps loses its power: its lead turns round after three seconds, a one-way clutch holds the shaft, and the core still gets 88 %. With a broken clutch it loses more. The run is held against the plant's own results. Its job lifts the pump out of the lead in a flask full of argon.
- A component that is a part of another plant than the PWR says so in that plant's own table: `[carried.leitbild.lfr-1]`.

## 2026-12-24 · The seal under the lid is seen

- **A lid in a job may be narrower than its part** (`wide`): the slide over the lead pump's opening lies inside the seal, and the step that lays in a new seal shows it.
- **The lead pump was looked at by somebody who had not built it.** Its cables are now measured dead before they are touched, its flask has a weight and a crane that carries it, and what no source gives is no longer laid to one. Its page says that LFR-01 is not open to visitors yet.

## 2026-12-24 · The component library, looked at as a whole: the first mends

All 49 assets were audited against one list of questions, each family by its own auditors from pictures and files, with one auditor for looks and one for words across all of them. What was wrong or inconsistent is mended in this order; the plant components of 23 December, the fire engine and the patrol car follow.

- **The cards.** A part's label is cut into a name and a sentence only where both come out whole: eleven parts no longer show a sentence with half a bracket. A part's own card no longer says "Not known" for what its machine states for it. Years, m/s², m/s³, J/(kg·K) and l/100 km are written as people write them. The eleven room items and Rig B open with what the thing is.
- **Eight room items are drawn as products:** floor box, distribution board, equipment cabinet, the two displays and the video wall (two shared builders, `generator/enclosure.ts` and `generator/flat-panel.ts`; no asset imports another's source), the sit-stand desk (a frame under its top, two-stage columns, a hand control) and the bookcase (back panel, plinth, shelves on pins). Sizes, ports, joints and screens are as they were. Wall display edition 3 offers mounting heights that fit under its room's ceiling. Somebody who had not built them judged them from pictures: all eight stand beside the operator desk; cut open, the three enclosures are still solid.
- **Sizes say how they were got.** Records classed as read from a document that were scaled from a drawing or set by eye are classed so: 42 of the reactor coolant pump, 12 of the gate valve, 83 of the switchgear cubicle, 80 of the wheel loader. No value changed, and no shape.
- **Jobs of the older plant components.** The safety valve's gags are proved off after the test, counted by someone who did not fit them. The strainer's job names the platform it needs and locks the pump. The service water pump's gland is set with a warning beside the turning shaft. The switchgear's circuit is not made live before its insulation is measured. The heat exchanger's spool piece, test pump and locks are undone. Every job says what lifts each part and with what rating, and what its pictures do not draw. No person's name stands in a card, a job or a run.
- **Rig B's card** no longer shows an eye height, an eye-to-display distance and a stop-button size the model does not have; the owner's 1.20 m is kept as `layout.head_to_display_user` with what it fits. Its spec states its frame. Same shape, 317 records.
- **Unmanned machines.** The inspection quadcopter and the heavy lifter fold with their blades laid along the arms, and both have a clearance table; the lifter's arms fold 54 degrees, as far as its pods pass each other (1.00 x 2.17 x 0.95 m), and it draws 98 parts where 80 is the rule, which waits for the owner's word. The first-person drone's battery lead runs behind the battery, 28 mm from the nearest blade. The supply vehicle's tyres stand on the floor.
- **Wheel loader.** Headlamps, indicators, tail and brake lamps can be switched (91 draws where the owner had granted 87: waits for the owner's word); its beacon and work lamps wait for a word of the library. Its seven lessons have a mistakes test. The sheet maker photographs a driven lesson's yard instead of waiting out.
- **Words.** The wiki was brought up to today (64 pages, stale counts dated or taken from the description files); the asset contract says what is true of ranges, editions and the description file; the component skill and the package's guide name the package's place, the short-check rule and a house style for sources, units, roles and a job's basis.
## 2026-12-24 · Tracks and fences over a shallow tunnel stay outside it

- **Where a tunnel lies so shallow that its tube comes up through the ground, the map's tracks and fences on that ground no longer lie across it inside.** They go with the ground they lie on (`crossed`, `worlds/norway/tunnel.ts`): seen from outside, not from inside a tube, and not at all where the ground is opened at a mouth. Seen on the train's way out of Oslo S.
- **A road's tunnel no longer cuts through the tunnel of a train.** The map knows how deep a road's tunnel lies, but a railway's only at its ends, and between them it is laid evenly: so under Oslo two of them met, and the road's vault stood across the rails. Where they meet the road's is left open; the train's is whole. A house that would stand in the train's tunnel is left out for the same reason, on the map that is told a railway and nowhere else. The train's depth between the ends stays a guess.

## 2026-12-24 · What is near a visitor is built before far squares, also before the first picture

- **The builders no longer begin far squares while something near is missing.** The rule was there, but switched off until the first picture had been drawn, and it did not count a piece that stood too coarse. So after a move of a few hundred metres every free builder took a square of 2 to 4 seconds' work, and the pieces in view waited behind it. Now only the square the visitor stands in waits for nothing (`worlds/norway/country.ts`, `view.ts` `next`, `world.ts` `seek`).
- **Measured** in Oslo on the PC with 32 threads, two spots 400 m apart, back and forth, by hand driving, everything built anew, old and new in turn: the first picture at the other spot after 1.8 to 2.4 s, before 4.3 to 6.5 s; squares finished before it 0 or 1, before 3. The first visit of all: 5.6 and 5.9 s, before 5.7 and 6.2 s.

## 2026-12-24 · The framed page rests between rides

- **A page that shows a ride in a frame can be kept and told `rest`** ([framed-page.md](50-implementation/framed-page.md)): it draws, moves and builds nothing, forgets whom it was with, and keeps the ground and houses. The next vehicle told of is shown in the same world. Until now Leitbild made the frame anew for every ride, so each began with loading the page, the map and the whole place.
- **Another vehicle told of while the place of the one before is still being built is gone to at once,** and the one before is not waited for (`worlds/norway/framed.ts`). A quick press on two units one after the other no longer waits for both.
- **Seen** with a local Leitbild and this page, in the Halden scene: the first opening took 4 to 5 s; the same unit opened again where it stood was there within 0.1 s with nothing built; units 340 to 450 m away after 0.6 to 1.2 s with no square built; a car of the traffic after 0.7 s. The page said `ready` once in all. A unit 2.5 km away and back is still built anew: 1.7 to 4.4 s.

## 2026-12-24 · Finished scenery is kept in the visitor's browser

- **A place seen before opens without being made** ([process.md](79-geo-data/process.md#5-at-the-visitor), [measured](79-geo-data/measurements.md#scenery-kept-in-the-browser-24-december-2026)): along with a unit in Halden, back from 2.5 km in 0.16 to 0.33 s instead of about 4; Oslo by car after another town in 1.35 s instead of 5.5. It also holds after the page is loaded again.
- **One code path for the lab and the page:** `worlds/norway/kept.ts` stands between the page and a builder; the store is the browser's (`store.ts`) or the lab's server (`lab/keep.ts`). `pack.ts` moved out of the lab.
- **What a square is made into is kept beside it,** so a piece nobody had asked for costs its plan alone. In the lab such a piece cost the whole square again.
- **The lab's key was too short:** it did not name the places and the line a page is started with. It does now.
- **Not reached:** 200 m from a spot seen before, by car in Oslo, takes 2.5 s where 2 was the aim; one builder has all the work there.

## 2026-12-24 · A house's survey asks the ground once for one point

- **The part of a square that makes its houses is 23 to 25 % faster, and nothing is different.** The survey measured the slope beside every spot by asking the ground four times more, though the neighbouring spots had just been asked (`worlds/norway/house.ts`; the same for a house's parts in `boxes.ts`). An answer is used again only where the place is the same to the last bit.
- **Checked:** 1,009 fingerprints of all that is made of seven squares (three of the fixtures, Oslo, Lillehammer, Hjerkinn, Lom) are equal before and after. Time of the houses alone, old and new in turn: Oslo 1,229 and 940 ms, Lillehammer 651 and 492, Halden 642 and 488. Ground reads fell by about three quarters. `house.test.ts` pins the numbers from now on.
- **Counted and not built: a builder that remembers houses it has made.** A house in the strip between two squares is made for both, but seldom by the same builder: 363 of 8,241 houses round a spot in Oslo (4 %), 74 of 8,809 in Lillehammer, none of 9,200 in Halden.
## 2026-12-24 · The screens of the driver's desk show something

- **The two dark screens before the driver of the regional train show what Leitbild says:** on the left the speed, what is allowed and what the train stop holds it to, on the right the signals with their lamps and the next stop ([the framed page](50-implementation/framed-page.md), `eye.desk`). The same words as in the strip over the picture; the page works nothing out. Without them the screens stay dark, as in the component's own page.
- The model has a sheet for each screen of the front cab, `S_cab_front_screen_left` and `_right`, 1 mm before the glass. The heads of the levers stand before the middle of the screens, so two rows stand above them and the third under them.
- While a person drives, the key bar lies over the third row.

## 2026-12-24 · Speed boards beside a told line

- **A page that tells of a line may tell of three-cornered yellow boards beside it** (`signs`, [the framed page](50-implementation/framed-page.md)), drawn by `worlds/norway/signs.ts` with a black border and figures, or plain where one only marks a place. Leitbild tells them as Norway's traffic rules, chapter 8, have them: the corner down warns of a lower speed (68 A), which holds from the plain marker (68 D); the corner up is a higher speed (68 B). The large figures are tens of km/h, a small 5 five more.
- Where they stand is worked out from the speeds of the map and not known from the real line. Their size (0.9 m a side, the marker 0.6 m) and height are ours: the drawings of the signs could not be read.

## 2026-12-24 · Tunnel mouths without points of rock and without holes

- **At a tunnel's mouth the ground is now cut exactly along the opening** (`openings` and `outside` in `worlds/norway/tunnel.ts`, used by the ground of every square). It was kept or dropped cell by cell, by each cell's middle: at a steep mouth points of rock stood in the opening, and white corners were seen at the floor where a cell was missing.
- Where the cut leaves earth standing over the floor, its face is drawn down to under the floor, so that nobody looks under the ground from inside. The cut begins 2 m before a mouth, or a cell where the ground is drawn coarser.
- Deep in a tunnel the ground is hidden from 0.3 m under the floor, and by a cell's corners as well as its middle: where a street lies at the floor's own height, patches of it showed through the floor and the walls.
- What lies on the ground goes with it there: kerbs, garden hedges, fences and walls, grass at the kerbs, the yellow line and mended patches of the road above no longer hang inside a tunnel (`crossed`, as tracks and fences did before).
- Seen from the cab at the three tunnels before Halden, out of Oslo S and south of Ski, and at three road tunnels in Oslo.

## 2026-12-24 · People wait on the platforms beside a told line

- Raised floors beside a told line have people on them: the two figures of the footways, standing, about one to every 25 m of the edge, at most 16 on a floor. That number is ours; nobody has counted them.
- They stand behind the white line, clear of the floor's borders and of each other; most look towards the track, some talk in pairs. A floor with less than 20 m of edge, or too narrow to stand behind the line, stays empty.
- Who stands where comes from the floor's id and border alone, so everybody who rides sees the same people. They do not move, and nobody gets on or off: the page round this one tells of no travellers.
- Seen from the cab at Moss, Halden and Ås.

## 2026-12-24 · A dry pit below the sea is no sea

- The map has no sea, so ground surveyed lower than 0.35 m is drawn as sea. That also filled dry pits: beside the tunnel out of Oslo S a side track, 1.7 m below the sea in its cutting, lay in water.
- In 8,986 height tiles along Norway's railways the sea itself was surveyed down to -1.4 m, at low tide (Mosjøen, Fauske). Ground lower than -1.5 m is taken for a dry pit now, with the low ground joined to it as far as 90 m, and its slope (`worlds/norway/water.ts`, `sea`). Water that the map does have stays.
- Of the 12 squares with such ground, 11 change, by 32 to 41,850 m²; most by less than 3,000 m². A pit that is nowhere deeper than 1.5 m below the sea is still drawn under water. Squares far from a railway were not looked at.
- Seen from the cab out of Oslo S.

## 2026-12-24 · What stands over a shallow tunnel no longer hangs inside it

- In the shallow road tunnel at Smestad in Oslo a parked car and pointed pieces came through the vault. The pieces were the skirt that hangs 1.2 m down from the edge of each piece of ground: it goes with the ground now, drawn only while the eye is outside (`worlds/norway/squares.ts`).
- Every other solid thing that reaches into a tube from above goes the same way, found over its whole surface and not by its corners (`tunnel.ts`, `reaching`). In four squares of Oslo that took 89 to 1,019 triangles in all. Cars do not park, and trees and bushes do not grow, where the ground itself lies inside a tube.
- Building time in three of those squares, twice with and without: no difference beyond the spread between runs.
- Left: leaves of a tree that stands beside a tunnel can still come through (a branch at 258707, 6650516).

## 2026-12-24 · A roof without walls is drawn as one

- What the map calls `roof` or `carport` was drawn as a closed shed. At Ski the sheds stood along both platforms up to the edge, and 6 of the 16 people who wait there stood inside one. Now it is a slab on posts (`worlds/norway/open-roof.ts`), everywhere: over platforms, pumps, bus stops and cars.
- Ours, as the map seldom tells a height: 4.2 m for a roof of 40 m² or more, 3.3 m for a smaller one, 2.5 m for a carport. Posts stand at most 8 m apart, in one row under a slim roof, else in two; a carport has them at its sides.
- A car or a walker meets the posts only. A road that runs under such a roof may still be drawn as a tunnel.
## 2026-12-24 · A scene link no longer calls a scene missing when the other site gave no answer

- **A link to a scene this site does not hold said "There is no such scene." whenever the other site did not answer**, and took the scene out of My scenes: a site that was down for a moment looked like a mistyped link. Now only that site's own answer that it has no such scene (`scene_not_found`) says so. No answer, or any other answer, gives "The other site could not be reached.", and the scene stays in My scenes (`openAddress`, `viewer/src/scene-address.ts`, with its test). Page: [[scenes-and-sessions]]. Not tried in a browser against the live sites.

## 2026-12-24 · A building in a scene, opened by its front or floor by floor

- **A building is a component, and its machines stand in it as things of the same scene**, each at the height of its own floor point. The 3D view shows it closed, cut open or down to one floor. Page: [[buildings]].
- **The first one is the reactor building of LFR-01**, with outlines of the machines whose own models are not made yet. Its component page leads to the scene it stands in, a scene of the release (`scenes/standing.ts`), and that scene opens in another page's frame too ([[framed-page]]).
## 2026-12-24 · Drive lab: a train trip's scenery is kept too

- The lab's page put everything a builder was started with into the address of each request for kept scenery. A railway's line is too long for that: the server refused every request (431), and on a train trip nothing was kept.
- A builder now tells the server its start once and gets a short name for it (`worlds/norway/lab/keep.ts`). Out of Oslo S in the cab: first opening 11.7 s, the next 3.1 s.
- The released page was not touched by this: it keeps in the visitor's browser.

## 2026-12-24 · The Norway page shows the land first, then the detail

- The land out to 35 km is made from about 22 coarse height tiles and is in the picture about a second after "go"; houses, trees and roads follow from near to far. Figures: [the land first](79-geo-data/measurements.md#the-land-first-24-december-2026).
- The hands are given when what lies within 150 m stands: in Oslo after 4.2 s instead of 6.3.
- [Process](79-geo-data/process.md), [overview](79-geo-data/overview.md) and [the framed page](50-implementation/framed-page.md) say so. On its branch, not released yet.
## 2026-12-24 · A belt conveyor of any size, and the Halden quarry's crushing plant

- New component `belt-conveyor`: length, slope, belt width, foot height, cover and load are set on its page. One function says where every piece stands (`simulations/layouts/`); the build, the page and the quarry ask the same one.
- The Halden quarry on the Norway page has its crushing plant: 22 belts, a crusher, four screens, a house, a platform, containers and boulders. Only drawn: the exercise, its walls and its rules are as before.
- The page's height map is older than the quarry's survey and has no lower floor. What stands down there is left out.
- See [82-belt-conveyor/overview.md](82-belt-conveyor/overview.md).
- [Process](79-geo-data/process.md), [overview](79-geo-data/overview.md) and [the framed page](50-implementation/framed-page.md) say so. Released on 25 December, 01:09 UTC.
## 2026-12-24 · The Norway page test keeps the pictures that differ

- Twice on this day, on a busy PC and beside other tests, a few dots differed after a lost and restored graphics context; run alone the test passed each time, also eight times in a row with the PC 62 % busy at the start. The cause is not known.
- The test is as strict as before. It now says how many dots differ and where, takes a third picture 3 s later to tell which of the two was not finished, and leaves all three in `work/page-differs`.
## 2026-12-24 · The regional train's rear cab moves, and its card agrees with itself

- **The handle and the speed needle of the rear cab move as those of the front do:** both ends have the signals `handle` and `speed` (`assets/electric-regional-train/spec/rig.toml`), so the page of Norway, which sets every joint of a signal, moves both desks, and the component's own page offers the two as sliders. The rear cab's screens stay dark.
- **On its card** the weight of an end car says that its 44 seats are the mean of car 1's 46 and car 5's 42; the driver's eye is the cab's floor at 1.18 m and 1.27 m to the eye, which is the 2.45 m that is drawn; the two speedometers are named without their axes; and what is drawn says that the step under a door stays in.

## 2026-12-25 · Ten plant components look built, and their cards and jobs agree with them

- **Ten components of 23 December redrawn in detail, none in size:** the safety injection pump, the turbine-driven feedwater pump, the control rod drive, the feedwater control valve, the main steam isolation valve, the pressurizer relief valve, the reactor vessel, the steam generator, the pressurizer and the safety injection accumulator. Pipes end in flanges or weld ends, frames stand on bolts, motors have feet, ribs and terminal boxes, vessels have seams, pads, trunnions and bolt chairs. No node id, port or joint is gone, and no outer size changed by more than 4 mm.
- **Three shared builders** carry this: `generator/machine-dress.ts`, `valve-dress.ts` and `vessel-dress.ts`. Every size and count is an argument, and no machine is named in them.
- **What turns on a shaft follows it** in the safety injection pump. The isolation valve has 20 studs round its cylinder, where 12 would have been too few. Two valves have work places (`[work]`).
- **Cards and jobs:** part names and sentences come out whole, sources stand where the reader finds them, people are named by their work, and a job says what it does not draw. Two pipes of the safety injection pump weigh 33 and 56 kg with their flanges, all that is shown 3,250 kg.
- **A lid goes with the half that the cut takes away** (`viewer/src/component-view.ts`). In the steam generator's job the shielding doors of two manways hung in the opened head, and looked like the covers of the pipe openings that the step speaks of.
- **A job shows what it takes out, also in a cut** (`viewer/src/component-job.ts`). In twelve steps of three jobs, such as drawing a heater out of the pressurizer, the part stayed in its place because the model was cut open. Now it moves, whole while it is out, and what rides on it is lit with it.
- **After an independent review:** the relief valve's motor drive has a true inside, the reactor vessel stands on supports in its pit, the trip valve's stem reaches its hand wheel, the injection pump's guard covers the coupling, the steam generator's plugs sit in the ends of the tubes, and loose pipe ends have flanges.
- **Left as it is:** the steam generator is the plainest of the vessels, because its lagging is not drawn. The rod drive is drawn to 1.2 m of its height. A step about a part that already lies beside the machine does not show that part.
## 2026-12-24 · The guides name the answer a refused undo really gives

- An undo that later edits stand on answers `undo_unavailable` and names the edit to undo first. The guide for agents, the skill and [Remote commands](80-reference/remote-commands.md) still named `id_taken`, which no code gives any more.
- The local server (`tools/room-serve.ts`) no longer passes on `/mcp`: nothing answered there. The door is `/api/scenes/<id>/mcp`.

## 2026-12-24 · The buildings and the switchyard of LD-01

- The turbine building stands with outlines of its machines, and the 420 kV switchyard is put together from six components; one list of conductors is drawn and tested. The containment and the auxiliary building have scenes of their own; the control room in the latter has low consoles, a wall of displays and three panels, all screens still dark. One more scene puts the houses and the yard on one ground. The containment has a run: three days after a pipe break, cooled by falling water and rising air. Its page and the hall's say where LD-01's simulation differs from them. → [buildings](50-implementation/buildings.md)
## 2026-12-24 · The Norway page no longer stops at the steepest places

- Where one square of 1 km, with the 100 m round it, holds more than 1,310 m of height, the page ended with "The map stopped loading", the released page too. Seen in Romsdal (square 123/6947, 287 to 1,610 m, beside Trollstigen).
- The ground is held in steps of 2 cm in 16 bits, which reach no further. Such a square now holds the same steps in 32 bits (`worlds/norway/make.ts`): nothing is coarser or cut off, and it meets its neighbours as before. Kept scenery holds it too.
- Ten squares that span less, eight of them beside it or one further and two in Oslo, are the same to the last bit. There the page was opened, driven, walked and flown in the drive lab.
## 2026-12-25 · The first boat, and one run that sails every vessel

- **Every vessel is sailed by one run on one practice water** ([the vessel run](50-implementation/vessel-run.md)): round four marks and alongside a quay, by helm and thrust handle or by orders of course and speed. The law of motion is in `packages/sea` of the house and reads the vessel's own facts; no vessel is known by name.
- **The [open motor boat](88-open-motor-boat/overview.md) is the first that sails.** It states two of the open facts, its cruising speed and its turning circle at slow speed; what the run takes for the others is told in its first notes. Its sheet has one fact more, the propeller's speed at full throttle (2,698 rpm, the engine's through its gear), so that the propeller turns.
- **In numbers alone, without a picture,** a scripted hand takes it round the marks and alongside in 7.5 minutes, 1.4 m off the quay, without touching it. Full ahead it reaches its stated 36 knots, and 26 knots after 8.7 s; a like boat was measured at 6.4 s, so ours gathers speed too slowly.
- **On its own page, by the arrow keys,** it does the same: four marks and alongside in 7.5 minutes at 21 knots, 1.3 m off the quay, without touching it. The propeller turns with the speed and backs to stop it. The view is the one from the helm; the propeller has not been looked at from outside.
- **Not there yet:** the boat neither lifts its bow nor leans in a turn, and draws no wake.

## 2026-12-25 · The sea of Norway in one file

- **The open data of the sea is merged into one edition** ([the sea file](79-geo-data/sea-file.md)): land and depth areas, fairways, traffic lanes, marks and lights, ferry quays and links, sea levels. One script makes it, one reader (`packages/sea/src/file/`) reads it. It is not for navigation.
- **In numbers:** 868 MB in 67,567 cells, made in 22 minutes. Of 5,119 positions held against the source, none differed. Two makings gave the same cells byte for byte.
- **Not there yet:** the edition is a trial on one machine and is not published; no page and no plugin reads it. A depth is a band for a whole area, since the chart's single soundings are not in it.

## 2026-12-25 · The ferry, its berth, its landing, a yacht and a container ship

- **Six components more**, each with facts, sources, a light version and a page: the [ferry berths](83-ferry-berth/overview.md) with the quay on the left and on the right (Grovberg KAI 18), whose bridge follows the tide and the ferry; the [double-ended car ferry](84-car-ferry/overview.md) (142.9 m, 200 cars, on batteries) with two thrusters, gates and flaps at both ends and two steering places; the [sailing yacht](86-sailing-yacht/overview.md) (Grovberg BRIS 34), whose sails draw, hang slack or are put away; the [container feeder](84-container-feeder-ship/overview.md) (Grovberg FRAKT 140), delivered loaded; and the [barrier at the quay bridge](84-ferry-landing/overview.md) (Grovberg BOM 6).
- **The land side of a ferry landing is place data** (`simulations/ferry-landing.ts`): waiting lanes, lanes off the ferry, a ticket point, the road to the main road and a footway, in the street engine's form.
- **A part can be there only in some states** (`seen`, [the asset contract](40-method/asset-contract.md)). The Norway page and Leitbild's World do not read it yet: there a yacht shows every form of its sails at once.
- **All four vessels sail on the practice water** ([the vessel run](50-implementation/vessel-run.md)). In numbers alone, by orders, round four marks and alongside without touching: the boat in 7.5 minutes, the yacht in 11, the ferry in 55 on a leg of 2 km, the feeder in 50 on a leg of 2.5 km.
- **The law of sailing reads a speed table of several winds** (`packages/sea/src/vessel/sail.ts`), as designers publish it, and no longer one wind. By its own table the yacht makes 7 knots under sail in 13.6 knots of wind.
- **All six stand under one heading in the gallery,** "Ships and harbours". The names of the makers in their sources are in the name scan.
- **Large models leave the way they are taken apart out:** the tools for it put a point every 30 mm on every surface and take 20 GB on a ship.

## 2026-12-25 · A ferry sails from Horten to Moss in Leitbild

- **A vessel can sail a route from berth to berth** (`packages/sea/src/vessel/passage.ts`), there and back. Leitbild's plugin Maritime sails the car ferry by it, 33 minutes each way. The Norway page does not show it yet: its ferries still lie at their berths.
- **The last four lengths into a berth and the first two out are guided**: a drawn curve moves the vessel there. Nothing about docking can be learnt from that part.
- **The hull is tested against both harbours** (`worlds/norway/crossing.test.ts`): it strikes no fender, wall or dolphin at any step, there and back. In Moss's inner berth it has about half a metre to spare.
- **The practice water's pilot closes with a line by the same rule** as the ferry (`onto`).

## 2026-12-25 · Riding along with the ferry in the 3D country

- **The page of Norway shows a vessel where Leitbild says it is** (`worlds/norway/floating.ts`), when it stands in a frame: on the water, pointing as told, and seen from the wheelhouse, from behind or from the shore (`eye.from: "shore"`). The messages are in [the framed page](50-implementation/framed-page.md).
- **A vessel that goes back stern first is seen from its other end.** Leitbild says which end leads (`astern`); the page does not guess it from the movement, because it could not while the clock is paused.
- **It is seen from as far off as its size asks**, 150 times its length, as the fixed things already are. The simpler model of a long vehicle is now measured from its side and not from its middle.
- **A vessel without a model of its own is not drawn.** A car without one still is, as the usual car.

## 2026-12-25 · A gallery picture is held against the model's shape, not its file

- The test of the gallery's pictures was red on whichever computer had not made them: a Mac and the Windows PC build the same sources into files that differ in the last digit, and the picture's name was the digest of that file.
- Beside each picture now lies what it shows, in numbers (`viewer/components/<component>.shape.json`), and the test compares the model as built with those, within what no picture shows. The name comes from the committed numbers ([how it tells](40-method/checks.md#whether-a-gallery-picture-is-of-this-model)).
- The 60 pictures were renamed, none drawn again. For each the shape was read from the very model it shows and held against this Mac's own build: no difference, also for the 16 models whose files differ.
- The test also runs on GitHub's Linux machine again, where it was left out.

## 2026-12-25 · The lead pump, on top of its light version

- **The lead pump has the seams of its column and two lifting eyes on its motor** (`assets/lead-coolant-pump/src/outside.ts`); its light version leaves both out and stays at 8,532 triangles. What sits on the shaft now follows it, so the wheel, the sleeve, the flywheel and the rotor turn together wherever the shaft is turned. Parts that are drawn only to show where the pump hangs say so by name.
- **Its job** has a step more: a glove tent full of argon stands over the opening before the old seal is taken away. The flask has a hoist and a scale of its own, and the job says who frees the pump and what lifts each part. What rests on no published source is called our own.
- **The gallery pictures** of every model changed since 24 December are made anew, each with its shape file beside it ([checks](40-method/checks.md#whether-a-gallery-picture-is-of-this-model), C-141).
## 2026-12-25 · Fire engine, tipper truck and patrol car look built

- **The two lorries share one cab builder** (`generator/lorry-cab.ts`), and all three share number plates, mirrors, round lamps and dials (`generator/road-fittings.ts`). Five files in which the lorries' cabs stood twice are gone.
- **Seen from the seat** there are dials with scales and hands under a hood, a dashboard closed to the windscreen, and a steering wheel that turns with the front wheels. **Seen from outside:** lamps with glass and rims, grilles with louvres, side marker lamps, blank number plates, steps, seals and wipers; the patrol car has an engine, gearbox and radiator in its cut.
- **The runs of the two lorries tell the steering** as the patrol car's does (`steer`, a share of its end), and the truck's beacons turn while its body is up. How the vehicles drive did not change.
- **Their cards** say where a number is our own estimate and no rule was looked up; the weights per volume follow the new shapes.
- Somebody who had not built them judged the three from pictures and turned the patrol car down. Of the fourteen points thirteen are mended; the truck's sides stay 1.0 m high, which is our own decision. There was no second judging.
- Not renewed: the pictures of the three taken on their practice roads and in Norway, which show the look before. Not watched: the steering wheels while driving on the Norway page.
## 2026-12-24 · No crown of a tree and no car from the street above inside a tunnel

- After Myrdal on the Bergen line a tree filled the snow tunnel: its trunk stood outside, its crown reached in through the wall. Trees and bushes beside a tunnel that lies as low as the ground there keep their crown's breadth away from it now (`worlds/norway/tunnel.ts`, `grownInto`). One on the slope above a tunnel stays. The branch at 258707, 6650516 in Oslo, left over from an earlier repair, is the same case.
- At Smestad in Oslo the underside of a car on the street above came through the vault. Whoever looks from inside a tunnel is not shown the cars that lie two metres or more over its floor and reach into it (`country.ts`, `overTube`).
- The sun lit floors and walls deep inside tunnels, such as a whole wall after Myrdal. (The brown patch on the road at Smestad is true: that place is at the tunnel's mouth, and the sun falls in.) The square that the sun's shadow is drawn for lay at the height of the hill above, so the tunnel was partly outside it. For an eye under the ground it lies round the eye now (`world.ts`, `look`).
## 2026-12-24 · The whole check walks fewer components before a release

- **Links, moves and driving take what a release changes and three unlike components,** and every component after the release (`bun run check --walks --run-on`).
  In the notes of the whole checks no fault of these rows was found that would have stopped a release: [checks](40-method/checks.md).
## 2026-12-25 · The few dots that differed in the Norway page test come from the graphics card

- One and the same picture, drawn 350 times inside one step of the page (nothing of the page can change between two), came out twice with 5 and 8 dots off by one step of 255, close together; the other 348 were equal dot for dot (RTX 4090, Chrome on Windows). The lost graphics context has nothing to do with it, nor has the kept scenery.
- The test (`worlds/norway/check-page.ts`) now takes as "before" what two pictures in a row show, and gives "after" five looks to be the same, dot for dot. No tolerance: a single dot that stays still fails, tried with one.

## 2026-12-25 · Eight machines of a fictional lead-cooled reactor

Each has its page, a cut-open view, a take-apart, one job and one small run. A test holds the numbers that a page shares with the simulated plant LFR-01 equal to the plant's (`apps/world/tests/lfr-1-shared-components.test.ts`), and each run is held against that plant's own results.
- The hall's front has a framed lorry door with a person beside it, air inlets, a window at the stairs, rain pipes and a bridge for pipes. A scene of the release may hold people. The hall, the containment and the auxiliary building each have a tour as a job on their page. → [buildings](50-implementation/buildings.md)

## 2026-12-25 · Eight machines of a fictional lead-cooled reactor

Each has its page, a cut-open view, a take-apart, one job and one small run. Each run is held against results of the simulated plant they belong to, LFR-01, which is not public.

- **Steam generator** (`spiral-tube-steam-generator`): cold feedwater, and lead freezes on the tubes while the thermometer in the lead says little (`lead-freezes-on-tubes`). Job: plug ten tubes. A light version for a scene.
- **Reactor vessel** (`lead-pool-vessel`): eight pumps stop, and the two levels of lead meet (`two-levels`). Job: change a heater. A light version.
- **Shutdown rods** (`lead-shutdown-rods`): a rod of steel floats in lead, so one bank is weighted with tungsten and the other is pushed by springs (`rods-go-in`). Job: change a drive.
- **Air cooling of the vessel** (`vessel-air-cooling`): days on air alone; half-shut dampers take much less than half of the heat away (`days-on-air`). Job on a damper. A light version.
- **Feedwater heater with live steam** (`live-steam-feedwater-heater`): the pipe is full of hot water and hides the loss of steam for 42 seconds (`hot-water-in-the-pipe`). Job: plug one tube. A light version.
- **Relief system** (`lead-relief-system`): a foil bursts by itself; the steam stays in the tank, the argon leaves by the filter (`foil-lets-go`). Job: put in a new foil. A light version of the tank.
- **Oxygen station** (`lead-oxygen-station`): thirteen grams of oxygen in 1,330 tonnes of lead, in a narrow window (`oxygen-window`). Job: change a sensor. The page cuts through y = 0 only if y = 0 lies between 20 and 80 % of the model's depth.
- **Fuel assembly** (`lead-core-assembly`): slag shuts one foot, and the thermometer above all 84 assemblies notices nothing: alarm for this one at 29 minutes, shutdown at 44 (`one-is-starving`). Job: lift one assembly out; 425 kg float in lead, so the scale jumps from pull to push when the latch lets go.
- The machines are our own, and so are the plant and its numbers: each fact says whether it is published, calculated or our choice. What is still a guess stands on each page under "What to bear in mind".
## 2026-12-25 · Windows and trees near the visitor are lighter for the graphics card

- The glass of a window draws its own sash and bars, and its woodwork casts no shadow; near trees cast the shadow of their boughs alone: [process](79-geo-data/process.md#5-at-the-visitor). Measured on a quiet computer: a moving picture 10 to 16 % cheaper in Oslo and 4 to 7 % in Lillehammer against the 20 % aimed for; soft edges for the leaves tried and left out, as they cost more than they showed; a fifth to a quarter less memory for shapes in the towns; the first picture of Lillehammer half a second sooner: [measurements](79-geo-data/measurements.md#windows-and-trees-near-the-visitor-25-december-2026).
- The far land no longer shows through ground that stood before it came (seen in the Halden quarry on a computer with few cores). This repair is released since 25 December, about 02:07 UTC.
## 2026-12-25 · A run says on a phone, too, what to watch

- The introduction of a component's run was hidden on a phone; it now stands there in two lines, and a touch opens the rest (`viewer/component.css`, `viewer/src/component-run.ts`). Seen at 375 x 812 with 28 of the 29 components that have a run.
- Whoever stands beside a model goes with its end when a setting gives it another size; before, the picture opened by its address stood 2 mm off. A label keeps its capitals ("°C"), and a run no longer says "0 of them estimates".
## 2026-12-25 · The Halden quarry has its lower floor, and its plant stops vehicles and is heard

- The ground of the whole quarry now comes from the survey of 2026, so the lower floor is there with its crusher, its screen and six belts. The exercise's floor, walls and rules are as before.
- Two machines whose kind was unclear are read from their shape and their belts: one is drawn as a crusher, the other as a screen on tracks that a loader fills.
- A visitor's vehicle stops before machines, belts and trestles. The plant is heard within 450 m; the button Sound and the key M switch it.
## 2026-12-25 · Each conveyor in a scene has its own length, slope and width

- A scene keeps the settings of a model whose size is set, for each placement, with its other joint settings; no new field. It was refused before.
- The 3D view, the plan, picking, free places and doorway clearance go by the size that is set. While the length of a 60 m conveyor is dragged, a picture takes 20 to 30 ms in the plan and 100 to 140 ms in 3D (this PC, busy with other work).
- See [82-belt-conveyor/overview.md](82-belt-conveyor/overview.md).

## 2026-12-25 · The car above the tunnel at Smestad is seen to be hidden, and the railway file of the whole country is out

- Seen on the live page at 258706, 6652228 in Oslo: with a car on the street 5.5 m over the tunnel's floor, nothing shows inside. With the repair (`country.ts`, `overTube`) switched off in the browser for one picture, a corner of that car came through the vault. One car at one place; until now only the test had shown it.
- `norway-railway-20261008-whole/` lies beside the map since 25 December and is what Leitbild reads: [the map data](50-implementation/deployment.md#the-map-data-of-the-norway-page).

## 2026-12-25 · Whoever comes back to a ride sees the land, not the open sky

- A browser asks a hidden tab for no pictures, so the page built nothing while a train rode on. After 40 s at 157 km/h it came back 1.7 km further: the first pictures showed rails, or nothing, in the open sky, for up to half a second on this PC with the map beside it. It was first seen on 24 December in the tunnel after Finse and taken for a tunnel whose walls come late; a ride that begins in that tunnel has its walls in the first picture, on one processor core too.
- After more than a second without a picture the page now waits until what is near the eye stands, as after a go: the last picture stays, and over it "Building the place from the map …" (`worlds/norway/back.ts`). Seen at Finse in a page whose pictures were stopped by script for 40 s, not with a real hidden tab.

## 2026-12-25 · Four harbours and works stand in Norway

- **Four special places more in the Norway page:** [Horten harbour](91-horten-harbour/overview.md), [Moss harbour](92-moss-harbour/overview.md), [Halden harbour](93-halden-harbour/overview.md) and the [Halden cable works](94-halden-cable-works/overview.md). Each is one entry and its scene files in `worlds/norway/places/`. The quarry at Halden stands there in the same way, and no program names a place.
- **What an entry can say** ([special places](79-geo-data/data-types.md)): what stands there; what lies afloat and what an exercise adds, shown only when asked for; houses that are gone or look otherwise; quays and pits; piers of the map that are not there.
- **Tall parts are seen from kilometres away,** on the coarse land beyond the detailed squares, and no chance traffic drives up to a place's gate.
- **Twenty-three components more,** for the [container yard](95-container-yard/overview.md), the [quay cranes](96-harbour-cranes/overview.md), the [cable plant](97-cable-plant/components.md) and the [ferry shore](98-ferry-shore/overview.md).
- **Not there yet:** the page does not read which part is seen in which state (`seen`), so no yacht stands at a place. Horten harbour and Halden harbour have no exercise of their own.

## 2026-12-25 · Four small faults mended at the new places

- **Lamps and trees keep off the railway.** A street lamp is not set on a mapped track any more, and a tree stands as far from it as its boughs reach. The rule is the page's own, for the whole country (`worlds/norway/squares.ts`).
- **A place can tell of a steel wall** that the map has: how high it is, and its colour (`walls`). [Moss harbour](92-moss-harbour/overview.md) does so for the rusty wall beside the railway, 3.1 m high by the survey.
- **The orange hall** of the [cable plant](97-cable-plant/components.md) has the orange roof edge on its annex and the level joint in its west side.

## 2026-12-25 · The container feeder carries real containers

- **The container feeder carries the library's own containers**, up to 264 on deck, drawn as finely as the eye can tell, on its page, on its Run tab and in Norway. Each has its own weight; the ship floats, leans, rolls and gathers way by them, and the load is chosen on the Run tab. The ship itself has got stairs, winches, anchors, framed side openings and draught figures. [The ship](84-container-feeder-ship/overview.md), [the vessel run](50-implementation/vessel-run.md).
- **The page of Norway shows a vessel where Leitbild says it is** (`worlds/norway/floating.ts`), when it stands in a frame: on the water, pointing as told, and seen from the wheelhouse, from behind or from the shore (`eye.from: "shore"`). The messages are in [the framed page](50-implementation/framed-page.md).
- **A vessel that goes back stern first is seen from its other end.** Leitbild says which end leads (`astern`); the page does not guess it from the movement, because it could not while the clock is paused.
- **It is seen from as far off as its size asks**, 150 times its length, as the fixed things already are. The simpler model of a long vehicle is now measured from its side and not from its middle.
- **A vessel without a model of its own is not drawn.** A car without one still is, as the usual car.

## 2026-12-25 · The harbours and the quarry's plant in one country

- **The crushing plant is a file of the quarry's entry in the register** (`plant` under `works`). The code of a place that people work in names no place any more, and draws a plant only where the entry has one.
- **A component's page follows both**: a setting that gives the model another size, and a state in which other parts are there.

## 2026-12-25 · The ferry docks with its own thrusters

- **A vessel that states its thrusters comes into and leaves a berth by them** (`packages/sea/src/vessel/dock.ts`): a second law with three motions, ahead, sideways and turning, for calm water. The car ferry does so in Leitbild. A vessel that does not state them is still only guided there.
- **The ferry states three facts more**: the pull of each thruster at rest, 250 kN by our own sum, how far each sits from the middle, and 15 seconds from full ahead to full astern. The practice water reads the last too, so the ferry answers its thrust handle there faster than before.
- **The hull is tested against both harbours again**, now with the thrusters: it strikes nothing there and back.

## 2026-12-26 · A building in the frame of Leitbild says what it does and what is pressed

- **The page of a scene says "Preparing the picture." from the last model fetched until the first picture stands.** Preparing the graphics takes seconds on a machine that never showed the scene, and the page said nothing in that time; in Leitbild's window it looked empty (10 to 25 seconds, seen twice on one PC with the browser in the background). It holds for every scene, not only in a frame.
- **In a frame what is pressed shows its name over the picture**, as on a component's page. The panel that says it otherwise is hidden there.
- `ready` stays the first word of a scene in a frame: the page round it waits 20 seconds and then says the model cannot be shown ([framed page](50-implementation/framed-page.md)).
## 2026-12-25 · GitHub's check in four parts

- **GitHub runs the quick checks in four parts side by side** (`bun run check --fast --part 1/4` to `4/4`, `partOf` in `tools/gate.ts`), and a last job says whether all four passed. One machine had stopped ending within its 40 minutes on that day, when the library grew from 82 editions to 136. The browser checks are still made only on the machine that releases.
- **On `main` a newer push no longer cancels the run under way.**

## 2026-12-26 · Small faults of ships, parts and the Norway page

- **Arriving at a quay in the Norway page, one sees the quay** and not bare water: at the ferry berth in Moss 14 of 14 things near by stand in the first picture instead of none, and it opens as soon as before (3.5 s against 3.7, one run each) ([process](79-geo-data/process.md)).
- **The page says once that a game controller is connected**, and once that it is gone; of a device in no standard order it says nothing.
- **A vessel that Leitbild tells of takes the place of the moored ships of its kind**: no second ferry stands inside the one that sails ([framed page](50-implementation/framed-page.md)).
- **A part of a component stays where a hand lets go of it.** An address kept every joint to 0.1 mm, and the control rod drive's latches turn by a quarter of a degree in that; a value is now kept to a ten-thousandth of its joint's travel where that is finer. This is what the move check had once called "the part went on moving under two fingers".
- **A loaded vessel's thrusters push its real weight**, as its screws did already (`packages/sea`). No vessel of today both carries and docks by thrusters.
## 2026-12-26 · Undo keeps what is written about a scene

- **An edit taken back no longer loses the scene's notes** (`told.notes`: author, brief, checks). Undo gave back only the design decisions and the runs, so with the first undo a scene lost its brief and dropped out of its author's list. Now it carries on all that is told, whatever the table is called, and a send that is taken back gives back the notes before it (`server/scene-back.ts`).
- What an earlier undo took from a scene is still in the version stored before it (`/versions/<n>`); a session keeps no versions.

## 2026-12-27 · A vehicle stands still when a drive begins

- **A vehicle nobody touches stays where it was set down.** The street engine (`packages/street`) set a vehicle down in the middle of its lane, and its rule for one that stands with nowhere to go is the road's edge, so it moved there, sideways on the spot: 0.8 to 1.4 m to its right in about a second after the first picture (patrol car, tipper truck, fire engine and ambulance at Moss, Lillehammer and Oslo). It is now set down at the edge. Measured again in the page with no key pressed: nothing, in four seconds.
- **A vehicle a person drives never moves sideways on the spot.** The first press of W alone brought it back into its lane the same way, 1 to 1.6 m to its left while it had hardly moved ahead (up to 16 m sideways for a metre ahead); and later in a drive, W alone and then let go, it stood and went the 1.6 m to the edge again. Now a vehicle nobody sent moves sideways only as it drives, 0.3 m for each metre ahead at most, both ways: it pulls out of the edge, and let go it pulls over as it rolls to its stand and stays where it stands. Measured in the page with four vehicles at three places: nothing on the spot. Leitbild's vehicles go by the same engine and have all of it.
- **Still sideways on the spot,** because they park by themselves: a vehicle where it arrived after it was sent, one blocked on its way, and the background traffic making way for blue lights.

## 2026-12-27 · The train at a platform, in a tunnel, and what is heard

- **Doors open and people get on and off.** Leitbild now says of a train that its doors are open (`bodies.open`), and the page opens those on the side where a platform lies; the people waiting there walk to the nearest door and are gone, and others come out and walk away ([framed page](50-implementation/framed-page.md), `worlds/norway/waiting.ts`). The door places of the train's card were read wrongly at first: a fact with several numbers has each with its unit ("10.2 m"), and a test now reads the real card. Looked at in the page at Rygge.
- **A train deep in a tunnel is not drawn from outside.** The map gives a tunnel's height only at its ends, so on 100 of 405 km of railway tunnel the land lies lower than the tunnel's roof and half a train stood in the hillside. Now the view from outside shows the hill and says "The train is in a tunnel."; from inside nothing changes. No concrete is drawn over such a tunnel: it would run through streets.
- **Points, tunnels and other trains are heard** (`worlds/norway/line-sound.ts`): a knock from each axle where rails meet (the line now tells where, `gaps`), the walls of a tunnel 4 dB louder inside, a train going by, and all but silence from a train under a hill. Worked out without a loudspeaker and measured: the knock stands 3 to 4 dB over the rolling at 100 km/h, nothing clips.
- **The rear cab's screens are no fault on a ride:** after a change of ends the driver sits in the car that leads, with lit screens (Flåm to Oslo S, past Myrdal). Snow is left as it is: the Norway page has no seasons ([future improvements](79-geo-data/future-improvements.md) no. 16).

## 2026-12-27 · LFR-01 on the screens

- **Leitbild's lead-cooled plant can be put on a screen.** LFR-01 is live on leitbild.app since today and stands on its list of scenes, so `server/live-apps.json` names it as the eighth item of Leitbild, with the four views that site gives it: dashboard, LFR-01 overview, LFR-01 procedures and map. Written by hand from Leitbild's own list (`apps/world/src/scenes/live-surfaces.generated.json`), view by view.
- **Seen:** `bun run live-apps check` against the live sites: both pages may be framed by Synergon. On leitbild.app the addresses of the views "unit-lfr-unit" and "procedures-lfr-unit" open the plant's display and its procedures. Not seen: LFR-01 on a screen of a room on synergon.mightwork.ai, which needs this release.
- **The component pages** of the lead plant no longer say that LFR-01 is not open to visitors (eleven records of `packages/components`, changed with Leitbild's release).
## 2026-12-27 · The whole check runs fewer model checks before a release

- **The model checks of the further assets take what a release changes and three unlike components,** and every component after the release (`bun run check --walks --run-on`, which now holds them). The owner's yes of 27 December 2026 to leaving them out, by the rule the walks have had since 24 December. Anything else a model check may read, changed, still takes all 131. The receipt names what was left out, and the release says it and what is owed. → [checks](40-method/checks.md)

## 2026-12-27 · LFR-01's control room can show the plant

- **The screens of the six-unit control room can be lit.** With LFR-01 on the list (the entry above), the list's layout now covers that room: *Simulation › Start new › LFR-01* puts the unit, as unit 3, on the middle desk, the supervisor's desk and the first wall display; every other screen stays dark ([live screen content](50-implementation/live-screen-content.md#simulations)). The room still opens dark: nothing runs in Leitbild until someone starts it. A test starts LFR-01 on the real room.
- **The desks no longer say "dark: only unit 3 runs".** That was true only while a simulation ran, and no public visitor had one (`scenes/standing.ts`).

## 2026-12-28 · The Norway page can be a view of a session, in the drive lab

- **One more way of getting about in the lab: "Drive (session)".** The page takes the cab of a vehicle in a session of the scenario model, holds a look open and draws every component whose definition says a "3d" visual, on its own ground with its own houses. What the hands do goes to the session as one request held open; the engine on the server alone decides where the vehicle is (`worlds/norway/session/`, its README says how to try it on one computer).
- **Not in the released page.** New files only; the page's own drive, the framed page and the street engine are unchanged. The engine and the page do not read the same roads yet, so a vehicle may stand beside the drawn road and has no height of its own on a bridge or in a tunnel.

## 2026-12-28 · The session's traffic drives on the roads the Norway page draws

- **The traffic engine of the scenario model reads an edition of the map**, square by square, with the street package's reader, in place of two cut files of its own. Today that is a small edition beside its code: the squares round Halden and Moss with their roads alone, cut from the whole edition by `worlds/norway/lab/session/small-edition.ts`; a square's roads are the page's, compared square by square.
- **Each vehicle tells the road it is on and the metres along it.** The page lays its own vehicle's wheels on that road where the engine's edition is the one the page draws (the checksum of the list, named in the engine's "3d" visual); where it is another, the page says so and sets vehicles on the ground (`worlds/norway/session/README.md`, "The roads").
- **The page's line** sends a proof it holds itself in the form the Host will use for a page of this site: asked for in the answer, `Bearer` on a request and as the first text of a socket, dropped and asked anew when it is refused.
- **Seen in a browser on one computer:** the car keeps to the drawn street by itself, the view from outside shows it, and a second browser takes the other car of the same session. Not built: more squares read as a steered vehicle leaves its area (it then drives free), and the other vehicles laid on their roads.
- **The check's scan for names reads a region file of the map (`.facts`, `.forest`) as a binary file**, as it reads pictures and models: squeezed bytes read as text gave a three-letter word by chance. The unpacked squares of the small edition were scanned once by hand and hold none of the words.

## 2026-12-28 · A vehicle of the session's traffic finds roads beyond its area

- **The traffic engine takes the roads of more squares as a vehicle comes near them** (within 500 metres), and a vehicle put far from the area finds its road too. Which squares came, and in which order, is kept with the rest, so a session that rested goes on as one that never did. The traffic's own cars stay in the area. Nothing of the page changed; `worlds/norway/session/README.md` says what holds beyond the area.

## 2026-12-28 · A session's vehicle is drawn with the body its scenario names

- **The Norway page draws the body a component's "3d" visual names**, or the one a scenario sets as a parameter the visual follows, where the library has it, for its own vehicle and for the others (`worlds/norway/session/shapes.ts`): a patrol car and a tipper truck in the scenario shown. A body the library has not, and a train, a ship or a machine that names none, is a box of its size and colour; a car that names none stays one of the page's plain cars. The name is taken only where it is a name of a component, part by part.
- **Still so:** the library has no plain passenger car, so a car that names no body is the page's usual vehicle where somebody drives it from this page.

## 2026-12-28 · A role that only sees rides along, and a train of a session is looked out of

- **The Norway page in the lab finds what a role is for** (`worlds/norway/session/join.ts`): a cab with an action for hands is driven as before; any other role that sees something drawn rides along with it (`along.ts`, with `words.ts`), and N chooses the next component; a role in a train looks out of it (`on-line.ts`), drawn by the page's own told line with the stretch of track and the sight the session tells.
- **What a desk may go along with** is chosen from one look held open over what it sees: held open, a look tells everything in it, however far in, while a single look tells of what a component contains only what is directly in it.
- **Still so:** ground that is built does not learn of a stretch of track that comes later; the plain cars stand on the ground; a train seen from the road is one stiff body.

## 2026-12-28 · A quarry's machines of a session are driven and seen on the Norway page

- **A machine whose engine works out how it stands and how its joints are is drawn as told** (`worlds/norway/session`): its "3d" visual says
  `stands` and `joints`, and the page puts the library's body at the place, height, pitch and roll the session tells, and moves its arms, body,
  bend and wheels by the readings the session tells as variables, each joint by the reading its card names. Between two words of the session a
  joint is on its way; a wheel goes the short way round.
- **The hands go under the names the machine's action takes** (`hands`), and **what a component in it offers as buttons gets a key each**
  (`buttons`; G digs and H empties in a quarry). What that component says in a sentence is shown when it changes.
- **A role that only sees rides along with a machine** as with anything else that is drawn.
- **The lab's page lays the hard floors of the worked places into the country**, as the visitor's page does, so a machine of a session stands on
  the quarry's floor and not in the country's own heights.
- **Still so:** the heap and the stone in a bucket or a truck are not drawn; the page's README says what else is not.

## 2026-12-28 · The Norway page reads a machine of a session by the model's own words

- **The words of a "3d" visual that the page made up for a quarry's machines are gone** (`stands`, `joints`, `buttons`), by the ruling of the
  model's keeper. A machine's visual now names `pitch` and `roll` under `shows`, and where it does the page follows them and puts the machine so
  far above its own ground as the place's `up` says; `middle` says how far ahead of its place the middle of its size lies; each joint is an
  entry under `shows`, under the name the card of the shared component moves it by (`worlds/norway/session/visual.ts`).
- **No word offers an action any more.** Of the components inside the one the hands are on, the page offers each action the look says may be
  requested that takes nothing and tells no more than a sentence, under its name (`offeredOf`); its line to the session reads what a definition
  says of its actions for that (`session/line.ts`).
- **Compared once:** the middles the visuals name (0.5 m for the wheel loader, 1.25 m for the tipper truck) are those of the built bodies'
  footprints (0.50 and 1.25), and every joint name under `shows` is one the cards move a joint by.

## 2026-12-28 · The quarry's laws and place go over to a session of the scenario model

- **The laws of the wheel loader, the tipper truck, their ground and the worked place lie a second time in `packages/workplace`**, unchanged, for the engine of Leitbild's quarry
  scenario; a test there holds each file equal to its file here. Synergon still reads its own files. That it reads the package instead, and the copies go, is a step of its own that waits.
- **A new tool writes a worked place as one file** (`tools/place-for-engine.ts`): the scene, the ground with the hard floor, and the values the cards of its machines carry for their
  simulations, with one checksum over all of it. [Deployment](50-implementation/deployment.md) says when it is run again.
- **Noticed, and not changed:** the place is run with the values the loader's card carries, which are those of loose gravel (it rests at 36 degrees and stands 4 steeper), while the
  component also has crushed stone's own (35 and 5) and the scene calls the heap crushed stone. Both weigh 1600 kg a cubic metre, so no tonne is counted differently.

## 2026-12-28 · The Norway page draws a session's ground as it is dug and tipped, for everybody alike

- **The page lays out a session's ground from the place's file and lays over it what the engine tells** (`worlds/norway/session/ground.ts`). A
  component whose "3d" visual names a file with its checksum is a ground: the page asks its own site for the file of that checksum and lays it
  out with this site's own law of loose ground, so it begins to the unit as the engine's began (a test holds it equal to the laws' own opening
  of the place). A component whose visual follows `heights` is a part of 16 by 16 squares where stone lies otherwise since. The stone is drawn
  as the stone of a worked place, and a machine that tells how far it is above the ground stands on the stone's top.
- **The making of a place's file is a function** (`packages/place/for-engine.ts`), which the tool (`tools/place-for-engine.ts`) and the lab's
  program for a session's page both use: the program serves each worked place's file under its checksum (`/session-grounds/<checksum>.json`).
  The text and its checksum are as before.
- **What a component says in a sentence is shown when it changes, of everything the role sees** (`session/sayings.ts`), under the label of the
  component it is in: a driver reads what the other machine's digging came to, and everybody what the task came to at its end.
- **A role that says where its view opens looks down from there** (`opens` of its visual: a supervisor, a desk), north at the top; N goes along
  with each machine in turn and back up.
- **Still so:** stone in a bucket, on a truck's body and in the air is not told and not drawn.

## 2026-12-28 · The Norway page works out where what is inside a component is

- **A look of a session now says `where` only of the component looked at** (the ruling of the model's keeper; a moved machine with a hundred
  parts is told as one component). The page's own holding of a look (`allIn` in `worlds/norway/session/line.ts`) works out where each one inside
  is: from the place around it and where its engine has moved it to, else where it is put. It is the same sum as the session's own
  (`packages/scenario/src/where.ts`), written here once more because this site does not read that package; a test holds it to the session's
  numbers for a moved and turned machine with parts two deep.
- **Noticed:** the session counts a degree of longitude on a ball, a quarter of a hundredth short of the grid's metre at 59 degrees north.

## 2026-12-28 · The Norway page draws the stone a session's machine holds, and counts a degree as the earth has it

- **Stone in a bucket, in a truck's body and falling** (the model's keeper ruled: two numbers of the machine, no components). A session's wheel
  loader and tipper truck say `full` and `falls`; the page (`worlds/norway/session/carried.ts`, used by `shapes.ts` and `way.ts`) draws its own
  heap in the bucket or the body and its own fall from the lowest edge. The bucket's heap is the loader page's own (`shared/ground.ts`), the
  drawn stone and the falling stones are those of the page's worked places (`worlds/norway/stone.ts`, `packages/place/chips.ts`); none of these
  files is changed. Where the part is on the body stands on the body's card (`simulation.values`), read from `/components/…`.
- **A degree in metres** (same keeper): the session now counts on the shape of the earth that `lon` and `lat` are measured on, not on a ball.
  The page's copy of that sum (`allIn` in `worlds/norway/session/line.ts`) follows, held to the session's three cases.
- **The page of a session is part of a release** (28 December 2026, on a branch): `worlds/norway/session/page.ts` is the page's script, which the
  lab's page now builds on; `release.ts` writes `session.html` and `session-grounds/<checksum>.json` beside the visitor's page, and
  `public.json` names the site of the sessions (`sessions`). Tried on one computer as two sites: the page let in from elsewhere, a session of the
  quarry started, the ground laid from the release's file, the loader's bucket filled by a key. Not released.
- **The session page on a phone** (28 December 2026, on a branch): tried with a finger at a phone's size, upright and on its side: the round stick
  drives a machine, the buttons dig and empty, "Go along with the next one", the view and the zoom answer. One mend, in `worlds/norway/page.html`
  for every page built from it: under 1100 px of width the bar's sentence lies under the name of the place, where it lay over it. Left as it is:
  on a phone on its side the bar covers more than half the picture until somebody makes it smaller at its corner.


## 2026-12-28 · A family car for the library, one family with the patrol car

- **Why:** the session pages draw every steered vehicle from the library by the body its scenario names, and for an ordinary car the library had
  nothing.
- **What:** `family-car`, the Grovberg TUR-190: an estate car with five doors, 4.67 m long, with a driver's eye, wheels that roll and steer, lamps
  and a lighter version from 40 m on. Its sizes lie between those of two much-sold estate cars; no maker's car is copied
  ([its page](87-family-car/overview.md)).
- **One family:** it is drawn by the patrol car's functions (`assets/police-patrol-car/src`), with its own numbers. For that the patrol car's body
  takes how a car is dressed (`Dress`: the material of its paint and of its guards, and whether it bears band and word); the patrol car's own model
  is the same file as before, byte for byte. The numbers are the patrol car's shapes brought to the smaller car's sizes.
- **Not a base:** their facts are two components. They differ in every size, and a component with a base may not state parts of its own.
- **Paints:** four, as the fact `paints` and the offer `paint`; all that is painted is the one material `paint`. No page repaints a copy yet.
- **Not built:** a practice road of its own on the component page. On the Norway page it drives as every road vehicle.
- **The page's heap in a tipping body runs to the tail** (28 December 2026, on a branch): `worlds/norway/session/carried.ts` (`slidIn`). A truck of
  a session says only how full it is; the page's own heap lay as a low dome in the middle of the body however far it was tipped. Now, past the
  slope the body's card says the stone holds (`repose`), the same amount lies as a wedge against the tail and the front of the floor goes bare.
  How much is left is still what the machine says. Stone on the ground is the engine's and is drawn as told. Seen in a browser the same day: a
  rest that a heap behind the truck held back spread over the whole floor again as the body came down; it now stays at the tail until stone
  comes into the body again (`slidAt`).
- **A unit without a body is a box, and lamps are lit as told** (28 December 2026, on a branch): `worlds/norway/session` (`visual.ts`,
  `shapes.ts`, `way.ts`), and one opening in `worlds/norway/vehicle.ts` (`light`: the lamps alone, for a body whose joints are posed). A unit
  of the dispatch that says no body (a helicopter, a delivery truck) was drawn as a plain car, and as the page's own vehicle where somebody rode
  along with it; it is no car by its width and height and is now a box of its size. The engines tell `lamps`, a list of the names lit: the
  library's bodies carry the same names on their parts, so the page passes them on and blinks the indicators. Seen in a browser the same day: the
  box, an ambulance's headlamps and blue lights on its way and at its call, a standing one dark, a loader's headlamps.
- **A session that stands is drawn, and one that flies is drawn in the air** (28 December 2026, on a branch): `worlds/norway/session`
  (`words.ts`, `way.ts`, `shapes.ts`). The page asks for a definition's visuals when it first hears of a component and skipped the component
  until they came; it then only kept them. A session that runs tells again a tenth of a second later, one whose time stands never does, so its
  page could stay empty (found by the team that built the dispatch units, reading the code). Now the page reads the look again when visuals come,
  for the same moment. And a place's `up` was followed only by a component that also tells a tilt: a helicopter that tells 150 m stood on the
  ground. It is now drawn that far above the ground, level. The first has a test; neither has been seen in a browser yet.
- **The stop key holds a session vehicle's brake** (28 December 2026, on a branch): `worlds/norway/session` (`visual.ts` `askedOf`, `way.ts`).
  In a session the key did nothing: the page sent `wheel` and `go` only, so a machine's brake lamps never lit under it. The page does not know
  what a machine's brake is called; it sends one only where the "3d" visual names it beside `wheel` and `go` (`"hands": {"brake": …}`). No
  definition names one yet: until one does, nothing changes. Tested as numbers; not seen in a browser.
- **A site of the dispatch is not drawn** (28 December 2026, on a branch): `worlds/norway/session/line.ts` (`visualsOver`). The page laid a
  definition's visuals of one sort over its parent's of the same sort, part by part; by the model they stand in place of the parent's whole. So a
  clinic or a depot, which says an empty "3d" and is of a unit, got the unit's size and stood as a vehicle-sized box, once inside a truck. Of the
  1,971 definitions the server reads, seven come out differently in "3d", all of them sites (and one in "map", which this page does not read).
  Found by the team that built the dispatch units. Tested; the look in a browser showed the boxes before the mend, not their absence after it.
- **The Norway page of a session in another page's frame** (28 December 2026, on a branch): `worlds/norway/session/in-frame.ts`, `page.ts`. With
  `&framed` in its address the page is a pane for the scenario page of the model's own site: the picture from a role's seat or from beside a
  component (`session.html?session=<name>&role=<role>&component=<component>&framed`). Its bar holds the session's own way alone, nobody else to be
  and no other place, and the place's name is left out. It uses what the visitor's page already has for a page that is another's (`visit`'s
  third argument); nothing of that page changed. In a frame the agent is the person at the page round it: the page asks that page for a proof
  of the person (the Host gives one to a frame it holds), keeps it in the page alone, and never gives a role back; with no answer it is let in
  by nobody. Asked for by the session that moves the scenarios, which builds the pane.
- **The live Norway page of a session showed haze and then dark ground** (28 December 2026, on a branch; found on the live site by the release
  session an hour after the design site was let in): `worlds/norway/session/{shapes,along,told,page}.ts`. Three faults of the page. What stood
  where the ground was not built yet was laid only at the session's next word, and a session whose time stands says none: it was never drawn.
  The eye of a role that went along with such a component was put at the height of the sea, under the ground. And the released page did not
  hand on where the files of the places with things of their own lie, so it asked for `places/<name>` and got 404. Besides, a role whose view
  opens from 10 km (a height for a map) looked down from there on haze. Now: laid when the ground has come; the eye waits over the place; above
  900 m the page begins with a vehicle; all a release tells of its files is handed on, held by the release's own test. No look on this PC had
  shown it: each began with a unit the page had waited for, or with a clock that ran.
- **A vessel lies in the water on the Norway page of a session** (28 December 2026, on a branch): `worlds/norway/session/{visual,shapes}.ts`.
  The page laid everything on the ground under it, so the ferry at Horten stood on the bed of the sea, 17 m down, with only its wheelhouse out of
  the water (seen in the look at the page in a frame). Now a component whose "3d" visual shows its draught lies at the water's surface, level,
  and on no ground. The word is World's ruling of the same day; its definitions of vessels get it under `shows`, and until they have it a
  vessel lies on the ground as before.
- **A machine's own levers have hands on the Norway page of a session** (29 December 2026, on a branch): `worlds/norway/session/{visual,way}.ts`.
  Under `more`, beside `wheel` and `go`, a "3d" visual names the levers its action takes besides, with what each does at either end; the page gives
  each a pair of keys and a stick on its bar. A quarry's loader raises and tips its bucket by hand and the truck its body. Neither run nor seen yet.
- **The eye on a vessel's bridge, and somebody ashore** (29 December 2026, on a branch): `worlds/norway/session/{visual,along,join}.ts`. A "3d" visual may
  say a `seat`, where whoever is in it has their eyes; a role inside such a component begins there, and at the other end while the vessel goes stern
  first. A role whose view opens at a point with a `turn` stands at that point and looks about. Both words are World's as well. Neither run nor seen yet.
- **What a crew sees near its unit** (29 December 2026, on a branch): `worlds/norway/session/{visual,words}.ts`. A component may tell what is near it
  (`near` under `shows` of its "3d" visual); each is drawn as one of the page's plain cars, unless the role is told of it by itself. Neither run nor seen yet.
- **The quarry's machines are heard, its mark says "Tip here", and its supervisor looks at a slant** (29 December 2026, on a branch):
  `worlds/norway/session/{hearing,visual,place,along,way,words}.ts`, `worlds/norway/{chase,visit}.ts`. A visual of the sort `sound` names what each voice of the
  machines' own pages follows; whoever is in a machine hears it, everybody near it more faintly. The place a component goes to may say words for whoever
  is near enough. A role that looks from above looks from the south at half a right angle, as in the model's own 3D view, or as many degrees down as the point says (`down`), and not straight down: from
  70 m, by the numbers, a narrow pane had the quarry's tipping place at its very edge and the far side of the heap outside. Agreed with the session that moves the scenarios, which writes the definitions. Its tests ran once, before `down` was added; neither seen nor heard yet.

## 2026-12-28 · The rooms can show sessions of Leitbild's scenario model (built, not released)

- **Leitbild's eight scenarios are started items**, the lead-cooled plant LFR-01 among them. The list (`server/live-apps.json`, a shared file) gives each a role that leads and what the screens see, and each view a kind and a component. The room's page starts the session at the app in six requests and stores its name; each screen frames a view by address with the role `/screens`, which can request nothing. Synergon's server still never calls an app. Detail: [live screen content](50-implementation/live-screen-content.md#simulations).
- **32 of the 40 views have a page.** The eight dashboards have none at Leitbild since its move and stay in the list with a note, on no screen, until the owner says whether they are given up.
- **A new refusal:** `needs_session`, where a command names a started item without `join`. `content.show` and `content.restart` take `join` too.
- **Held:** nothing of this is released before Leitbild's new pages are switched on; the rooms on the public site work as before until then.
- **Laid on that day's `main` on 31 December 2026; its own tests and the types passed there, no browser yet.** Every scenario, role, component and view of the list was read against Leitbild's scenarios of that day: all are there. Two scenarios, LFR-01 and the cold leg recirculation, begin with the overview open since 29 December, and a second opening is refused: the start would have ended there. It now looks whether what is there is the display meant, and goes on.
- **The way back of a whole release is tested on Windows too** (29 December 2026, on a branch): `tools/deploy-tests/page-release.ts`. Releases go out
  from the Windows PC since 23 December, where the older test of the switch back cannot run (it needs symbolic links and a shared login), and GitHub's
  quick check leaves it out. And the page's own test had not been able to start since 28 December: the release tool had come to load the wheel
  loader's model, which its list of folders lacked. Now it copies every file of the program, has the older test's five cases, and says NOT TESTED
  when it ends before its first switch. The release tool is unchanged. Each new case was seen to fail with its rule turned off.
- **The control bar on a phone held on its side** (`packages/bar`, 28 December 2026): in a picture lower than 520 px the bar now starts as much smaller as the
  picture is low (`LOW` in `bar.ts`, never under its least size), and where such a picture is at least 640 px wide the four numbered buttons lie side by side and the view's
  button loses its word (`bar.css`). Measured in the loader's seat at 844 by 390 px with a finger: 217 px (56 % of the height) before, 141 px (36 %) after; buttons stay 44 px
  and sticks 72 px. Higher pictures are as they were. Not changed and still wrong: on a phone held upright (390 px wide) the loader's three sticks and eight ways do not fit
  and the bar's letters shrink to about 3 px; the released page does the same.

## 2026-12-31 · Each change in a scene's history says when it was made and under which release

- **The server stamps every edit** with its time (UTC) and its own release; the page sends neither. They are a record only: undo, the order of edits
  and the check of versions do not read them. `history.list` tells them, and the Activity list shows them in the reader's own time.
- **An older change says "not recorded"**; nothing is worked out for it. Who made a change is not in it: that waits for the design of access.

## 2026-12-31 · The list of words is read from the machine

- **`tools/banned.ts` reads the listed words** from `private/banned-words.txt` of the main checkout and tells a hit by its line there. A machine
  without the list fails the check; GitHub says that this part was not checked ([C-15](40-method/checks.md#c-15)).

## 2026-12-31 · In a train of a session the page tells a pause from a lost line

- **"The session is paused." and "No word from the session."** (on a branch; its own tests and the types passed on 31 December, not seen in a browser yet): `worlds/norway/session/hears.ts`. The page of today
  says "No word from the scene" also while the time is only stopped, for a session whose time stands tells nothing. A first try (28 December, never on
  `main`) remembered that the time stood, and went on saying so after the line was cut, while the time ran (seen on 31 December in a look with a line
  that could be cut). Now the page asks when it is quiet, asks again while it stays so, and an answer from before the line was lost counts for nothing.
  The tests hold a clock and a line that dies in both ways, told and untold, with the time running and standing.
## 2026-12-31 — A golf cart that is driven on grass

- **What:** `golf-cart`, the Grovberg TUE-24: an electric cart for two, 2.36 m long, with a roof on four posts, a folding windscreen, two golf bags with their clubs, wheels, pedals, steering wheel and direction switch that move,
  and a view from either seat ([its page](89-golf-cart/overview.md)). Only Synergon has it: its facts stand in `assets/golf-cart/component.toml`, not in the shared package.
- **Driving:** the laws of the patrol car (`simulations/patrol-driving/model.ts`) now take a row, as those of the ground vehicles do; `simulations/cart-driving/` is the cart's. The patrol car drives as before.
- **The course:** `simulations/practice-course.ts`, data only. A field may now say what lies on each of its squares (`Field.kinds`, `KINDS` in `shared/simulation.ts`), and a world that it is grass all round (`World.grass`);
  the page draws long grass, lawn, greens, path and sand. A field without `kinds` is gravel, as before.
- **Sound:** a voice `hum` for an electric motor (`viewer/src/drive-sound.ts`).
- **The list of components:** one that only this site has may say its own heading (`[carried.synergon] group`); without one it stands under "Workplace", as before (`generator/component-cards.ts`; `server/room-installed.ts` reads it).
  `assets/library.toml` knows km/h, as the shared package does.
- **Looked at by two fresh reviewers** who had only pictures. After the first: headlamps with depth, soft shoulder straps, real iron heads, turf tyres with a round outline, the bonnet, dashboard and floor joined, a rubber strip that follows the bonnet.
- **Checked:** the cart's and the patrol car's driving tests, the sound test, the types, and the page driven by keys in a browser without a screen. On a real phone nobody has driven it yet.

## 2026-12-31 — The driving page draws coarser by itself where it is slow

- **Why:** the owner drove the golf cart in a browser that drew without the graphics card, at five or six pictures a second.
- **What:** the page of every driven machine draws a coarser picture where fewer than 28 a second come, and a plainer yard where no graphics card draws. A line says so, its button gives the full picture,
  and the same choice stands in the panel ([how finely the driving page draws](50-implementation/driving-picture.md)). The golf cart's grass and path read their tiles fewer times without a card.
- **Files:** new `viewer/src/drive-pace.ts` with its test; `drive-stage.ts`, `component-run.ts`, `component-drive.ts`, `drive-look.ts`, `drive-course.ts`, `drive.css` in `viewer/src`; `tools/component-drive-check.ts` looks that the line covers nothing.

## 2026-12-31 — The panel's row on the picture is there from the start

- **Why:** the row "Where the picture is slow" came into the panel only once the 3D stage stood. The whole check of 4de480149 failed at "component links" by it: that test compares the panel by address and by click,
  and met it now with the row and now without.
- **What:** the choice and its row are a file of their own (`viewer/src/drive-picture.ts`), made with the panel; the stage listens to it. The row's place moved from `drive.css` to `component.css`, which is there first.

## 2026-12-31 · The 3D picture in a scenario's page is let in at leitbild.ai too

- **Asked at two addresses, by name** (live since 1 January 2027, seen at both addresses): `askedAt` in `worlds/norway/public.json`. In a frame the page of a session asks the page round it who the
  person is, and did so at leitbild.app alone; on a page opened at leitbild.ai it got no answer and was not let in. The owner decided on 31 December that leitbild.ai becomes the
  one address and leitbild.app leads there. The messages and the map still go to leitbild.app, which goes on answering them. This must be live before Leitbild's redirect.

## 2026-12-31 · A type somebody kept is drawn for everybody in the session

- **Asked for through the session** (live since 1 January 2027, seen there): `worlds/norway/session/line.ts`. The page asks for the definition of every component it sees.
  One that somebody kept for fewer was refused to the others in the session, and the component was missing from their picture. Leitbild's own pages ask through the
  session since `becc4cea8`; this page now does the same. It must not go live before a release of Leitbild that has that commit: an earlier server refuses the message.

## 2027-01-01 · One set of keys for every machine

- **Why:** each machine's table had keys of its own, and the same key did other things on the next machine. The owner decided on 31 December: one set; pushing the controller's stick raises the arms;
  Space stops every machine; the excavator has Q, E, R and F; a train keeps its speed when its lever is let go.
- **What** (on a branch; tested there since 1 January 2027): a table says with a word which lever works a thing (`lever: "lift"`), and `packages/bar/levers.ts` finds its keys and sticks in the one list that Leitbild's pages use
  too (`packages/view/input`). A machine that has its real wheel and pedals in the table keeps those as a second way, in the opened line. `simple: "reversed"` is gone. In the simple way a controller's left stick drives.
- **The Norway page in a session** drives a vehicle by what its definitions say, a train too (`worlds/norway/session/levers.ts`). It needs a Leitbild server whose definitions say `lever`: both sites are released together.
- **With a controller, the line closed:** its large buttons (Brake, Horn) carry the controller's letters, as the words do; no button is narrower than 24 px. The opened line has the real levers. C-132 drives every machine both ways.
- **The slow gear** of a ground vehicle is told when it is switched, since nothing moves that shows it.
- **Not there yet:** changing a key by pressing it, which Leitbild's pages have, is not on this site's own pages.
- **Pages:** [driving and lessons](77-wheel-loader/driving-and-lessons.md), [how the drones move](78-drones/how-they-move.md), [the vessel's run](50-implementation/vessel-run.md), [framed page](50-implementation/framed-page.md).
## 2027-01-01 · Synergon names Leitbild at leitbild.ai

- **Why:** leitbild.ai is Leitbild's one address; since 1 January a page opened at leitbild.app leads there. What Synergon asks of Leitbild was still asked at the old address, which goes on answering.
- **What:** the map and the sessions of the Norway page (`worlds/norway/public.json`), the screens from Leitbild and the site that plays Leitbild's scenes (`server/live-apps.json`), and the guide for
  programs. `askedAt` keeps both addresses, and so does the list of pages that may show the Norway page: a page that stood open before the move is still at leitbild.app.
- **Noticed once:** a Leitbild page shown on a Synergon screen has a new visitor's name there, because a browser keeps the name by address.

## 2027-01-01 · A screen that had the dashboard shows the nearest panel

- **Why:** Leitbild's sessions of scenarios have no dashboard, and the screens given that view would have kept their built-in picture: four in the demo room, one on LFR-01's supervisor's desk.
- **What:** the view `dashboard` of the eight scenarios is now a panel: the alarms of unit 1 (of unit 2 in the cold-leg recirculation), of the grid or of LFR-01, and the dispatch desk in the two
  dispatch scenarios, where the screens' role sees the desk too. Its label says which. All 40 views have a page.
- **The grid** is shown by its panel (frequency, balance, reserves, lines loaded most), no longer by a second map.
- **Found by looking, and mended:** LFR-01 and the cold-leg recirculation begin with their overview open. Leitbild says what it is of with the number of its edition (`overview#1`), the start
  did not expect that, and both scenarios ended there. All eight were started from a room against a local Leitbild, and every view was seen in a frame of this site. Not released: it waits with the rest of the started items for Leitbild's change-over.

## 2027-01-01 · A unit's overview is not put on a screen too low for it

- **Why:** Leitbild's overview of a Halden unit now shows its drawing and all its numbers on a desk's screen, also through a leak (at most 690 of 717 px), but not on the low wall displays of LFR-01's
  control room (540 px): a Halden scenario started there put it on the first of them, and the last rows were below the edge.
- **What:** a view may say how high a frame it needs (`high` in `server/live-apps.json`), and the spreading of views heeds it
  ([live screen content](50-implementation/live-screen-content.md)). The Halden overviews say 700, LFR-01's 540.

## 2027-01-01 · The view is moved by keys and a controller, and both can be changed

- **Why:** the owner: having all ways of moving in Synergon's 3D "mappable to keys in a flexible way is very important". Only a controller moved the room's view, by a fixed layout, and nothing but the
  arrows moved a component's.
- **What:** in a room and on the component pages every way the view moves has a key and a place on a controller, and **Set up controls** changes them, with the connected devices beside
  ([keys and a game controller](50-implementation/room-layout.md#game-controller)). The cog **Settings** stands at the end of the camera's row, with that as its first entry. What a view can do and its keys are two
  lists in `packages/view/input`, for both sites.
- **Another way round:** on a component page the arrows now turn and tilt as in a room: left looks to the left, up looks up. Before, they moved the camera to that side.

## 2027-01-01 · The driving overlay has a cog, can be folded, and its keys can be changed; the mouse has choices

- **Why:** the owner asked for the cog and the folding on every overlay, and for the mouse beside keys and controllers.
- **What:** the overlay of every steered machine, on a component's page and on the Norway page, opens **Set up controls** with its own levers and switches, for the simple way and the real levers apart. One's own
  keys are laid over its table in one place (`packages/bar/own.ts`), so what is drawn, what is told and what works are always the same. Without a change the overlay is the one it was.
- **The mouse:** which button turns the view, which way up and down and the wheel go, and how fast ([the room's view](50-implementation/room-layout.md#game-controller)).
- **Mended on the way:** the key for the sound no longer works behind an open panel.

## 2027-01-02 · Devices that only lie on the desk, and a short press

- **Why:** four browser checks of the change above failed on a PC with several sticks and panels plugged in.
- **Mended in the pages:** a connected controller that nobody touches no longer makes the page ask for a frame each time, and is not spoken of; a key that is up again before the next frame still moves the view by
  one step; on a narrow screen the line above a driven machine's overlay stands above the cog and the fold button, not over them.
- **In the checks:** their browser shows no device of the computer it runs on (`tools/render.ts`); a check that wants one sets its own. The room's controls are looked for with the cog where it
  stands now, beside the camera. The check of the links presses a key once, for a moment, and waits until the address has taken in the turn; a turn that never comes is a fault.
  Afterwards: it reads the address and where the camera stands at the same moment, once nothing turns any more; and the check of live screen content
  looks at the view before it presses K, which moves it.

## 2027-01-02 · Fieldwork is out of the Simulation menu

- **Why:** the owner tried it on the live site, got "This view could not start", and said "Take it out". No new room of it had started since our session names grew to 42 signs (2026-12-21).
- **What:** Leitbild is the one app (`server/live-apps.json`), its origin is the one that is framed beside the public sites, and the layout leaves the rigs' two curved monitors free.
- **A scene that still holds it** opens, and says on each of its screens that it is no longer offered here. The card says why and has **Use the built-in picture**; **Stop** and Undo work, and **Restart** is not
  offered ([live screen content](50-implementation/live-screen-content.md)). The same holds for any app or scenario that is taken out later. Fieldwork's own site is as it was.

## 2027-01-02 · One's own controls as a file

- **Why:** what somebody set up stayed in one browser; the owner asked for a way to keep and to share it.
- **What:** **Set up controls** has **Save to a file** and **Load from a file**, on every page that opens it, the same in Leitbild ([to a file and back](50-implementation/room-layout.md#game-controller)).

## 2027-01-02 · A checklist beside the levers

- **Why:** the owner asked for checklists that are off by default, apart from the levers or joined with them.
- **What:** a machine whose component states what has to be so before something has a button for it beside the cog. The list is closed until somebody opens it, is ticked by hand and stops nothing. It opens
  with the keys of its lines in it, or stands by itself beside the overlay ([a checklist beside the levers](50-implementation/room-layout.md#game-controller)). One part serves this site and Leitbild.
- **Not there yet:** a line that ticks itself. It waits for the one rule that Leitbild's guides, procedures and plans will use too.

## 2027-01-02 · The ferry quay barrier's small gear turns

- **Why:** the owner looked at the gears in the barrier's box and asked for it. The pinion of the gear motor stood still while the arm rose, its teeth tip to tip with those of the gear segment.
- **What:** the pinion is a node of its own whose joint follows the arm's, six turns to one and the other way round. Both wheels have involute teeth of the same size (5 mm, 25 degrees, 0.4 mm of play;
  `rim` in the barrier's `src/lib/shapes.ts`), so they roll on one another: over the whole swing the gap between them stays at 0.2 mm. The shared component is unchanged: there the pinion belongs to the gear motor.

## 2027-01-02 · Lines of a checklist that tick themselves

- **Why:** the owner asked for checklists with live data, as far as the machine knows it.
- **What:** two lines of the wheel loader's lists are ticked by the machine for as long as they are so, and no hand ticks them: the bucket flat on the ground, and neutral with the brake set. Joined, a line
  says how things stand ([lines that tick themselves](50-implementation/room-layout.md#game-controller)). All the others stay with the hand, and nothing is stopped by a line that is not ticked.
