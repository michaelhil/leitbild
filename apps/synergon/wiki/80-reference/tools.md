---
title: Tool reference
tldr: Every command of the project (build, check, render, serve, rig, dist, wiki, deploy; the deploy tests; the setup script; the independent model reader) with its options, outputs and typical run time, plus the asset renderer's options, the build folders and where every output goes.
status: living
updated: 2026-12-25
tags: [reference, tools, commands, viewer, agents]
---

# Tool reference

## TL;DR

- `bun install` once; then `bun run build` (0.2 s), `bun run check --asset <id>` (one asset, about 30 s; without `--asset` everything, about 30 minutes in December 2026, at most once per release), `bun run render --set sheet` (1.4 s plus 0.4 s browser start). The build and render times are the reference rig's, medians from the project's timeline on the project's laptop, 2026-11-23. Without `--asset <id>` a command works on the reference rig, `rig-b`.
- Renders come from the [asset renderer](../50-implementation/asset-renderer.md) in a headless Chromium; anything with photo pixels is written under `private/`, never `work/` or `wiki/`.
- The asset renderer takes its options as **URL parameters** (`view`, `only`, `hide`, `fit`, `pose`, `mode`, `cam`, …) or by `window.viewer.apply({...})` with the same keys.
- Parallel agents set `SYNERGON_BUILD_DIR` (own build and render folders) and `SYNERGON_AGENT` (their name in the timeline). `SYNERGON_VIEWER_DIR` points the tools at a copy of the viewer.
- `bun run deploy` publishes the clean commit that a whole `bun run check` has just passed (it runs no check of its own), and switches back if the live pages fail; see [deployment](../50-implementation/deployment.md).
- `bun run rig <command> '<json>' --scene <link>` sends one command to a scene, locally or on the public site: [remote commands](remote-commands.md).

Every tool appends one line per run to the timeline file (`work/timeline.jsonl`, not committed):
`{"ts", "agent", "event", "seconds", "note"}`. The "Typical time" column below is the median and range
of those lines up to 20:53 UTC on 2026-11-23 (613 lines) (one machine, one run of the project; treat as
indications). What the checks verify is on the [checks](../40-method/checks.md) page; how the tools
fit together is in [the pipeline](../40-method/pipeline.md).

## Before the first command

| Need | Detail |
|---|---|
| Bun | the only runtime for TypeScript (version 1.4.0 on the build machine); `bun install` is the only install step and installs exact versions (`bunfig.toml`: `exact = true`) |
| Chromium | for every command that renders or tests the page. Found in the Playwright browser cache (`~/Library/Caches/ms-playwright/chromium_headless_shell-*` or `chromium-*`); no Playwright package is installed. Override with `SYNERGON_CHROME=<path to a Chromium binary>` |
| Python 3 | standard library only, for the independent model reader |
| Photos and cameras | under `private/` (not committed). Without them `render --set matched` renders nothing and says so; everything else works |

## Commands

| Command | What it does | Options | Inputs → outputs | Typical time |
|---|---|---|---|---|
| `bun run build` | parameters + spec + component code → model file and description file | `--only <group>[,<group>]` builds only those groups' meshes (the frame tree stays complete); `--build <name>`; `--asset <id>` (default `rig-b`); `--out <dir>`; `--quiet`; `--no-timeline` | `assets/rig-b/params/*.toml`, `spec/rig.toml`, `src/*.ts` → `assets/rig-b/build/rig-b.glb` and `rig-b.manifest.json` | full 0.19 s (0.12–0.32 and one of 0.79; 42 runs); `--only` 0.12 s (0.09–0.38, 62 runs); a failing build stops in 0.03–0.21 s naming the component and the reason |
| `bun run check` | full build, then every check, cheapest first within what each needs; stops at the first failure; exit code 1 if one fails | `--run-on` (every row, every failure in one run: a release train's check); `--fast` skips the checks that need the browser and `dist/`; `--part <k>/<n>` with `--fast` runs one part of them, as GitHub does; `--worlds` (the seven rows of a branch commit that touches only the Norway page's folders, about 1 min, never counts for a release); `--short` (the fixed 24 rows of every other commit on a branch, 397 s (6½ min) on 20 December 2026 with the rows side by side, 708 to 805 s while they ran one after another, never counts for a release; with `--asset <id>` that asset's row is added: [the short check](../40-method/checks.md#the-short-check-of-a-commit-on-a-branch-2026-12-19)); `--build <name>`; `--asset <id>`; `--no-wait` (end with code 75 instead of waiting for another check on this Mac) | build → `dist/`, printed `ok` / `warn` / `FAIL` lines and a receipt in `work/check-receipts/` ([the gate](../40-method/checks.md#the-gate-around-the-checks-2026-12-02)) | everything: about 30 min (December 2026, as `CLAUDE.md` gives it; 15 to 20 min on 2026-12-14, about 9 min on 2026-12-02); one asset about 30 s (the coolant pump); `--fast` about 3.5 min (2026-12-02) |
| `bun run render` | drives the asset renderer headless and writes images | `--set <set>[,<set>]` (below; default `sheet`); `--only <group or id>[,…]`; `--fit <group or id>[,…]`; `--cam <photo>[,…]`; `--pose J_x:val,…`; `--mode ids\|class`; `--out <dir>`; `--build <name>`; `--viewer <dir>`; `--photos <dir>` (use masked photos); `--asset <id>` (a further asset; the set `wiki` is the reference rig's only); `--frames` (draw the reference frames); `--plain` (without the optional texture layer); `--lit <part or group>[,…]` (those lamps switched on); `--look <name or key:value,…>` (the renderer's light, for example night); with `--set view`: `--camera x,y,z,tx,ty,tz,fov`, `--name <file>`, `--size w,h` | current build → PNG or JPEG files (see "Where outputs go") | per set, below; browser start 0.38 s (0.26–2.47, 144 runs) |
| `bun tools/solids.ts` | says whether every solid of a built asset is closed and no part runs into another (C-128); part of the check for a product that comes apart. Also tells, without refusing it, which pieces touch nothing and hang in the air | `--asset <id>`; `--build <name>` | current build → one line for each fault; exit code 1 if there is one | 1.5 s for the coolant pump |
| `bun tools/ways.ts` | takes a product apart in the order of its `[ways]` and says what meets what, after how far and where (C-123) | `--asset <id>`; `--build <name>` | current build → one line for each meeting; exit code 1 if there is one | 1.1 s for the coolant pump |
| `bun tools/jobs.ts` | holds each job of a component against its facts, and moves the parts in the job's own order, out and back (C-123) | `--asset <id>` | `jobs/<component>/*.toml`, current build → one line for each fault | 7 s for the coolant pump |
| `bun tools/clearance.ts` | sweeps the joints' limits, alone and together, for parts that meet; part of the check for a spec with `[clearance]` | `--asset <id>`; `--build <name>`; `--min <m>`; `--solve <joint> [--end lower\|upper]`; `--gap "<ids>:<ids>" --pose J_x:val,…` | current build → a report that also says what it cannot see | — |
| `bun tools/curve.ts` | lays a train in a curve of a given radius, turns each bogie to the track and measures what then stands closer than on straight track or meets; it does not see an S-curve, springs or a slope | `--asset <id>`; `--build <name>`; `--radius <m>` (default 125); `--right`; `--write <name>` (leaves the train in that curve as a build under `work/<name>/build`, to be rendered) | current build → what meets, and the least room | — |
| `bun tools/component-move-check.ts [component]` | every component that moves can be moved with the panel closed (C-131): by words, by typed values and by drags on the part; a drag beside it turns the camera and moves nothing. Headless Chrome | `--first`: the first component in the library's list that moves (for `check --short`) | source → one line of counts, or the faults | — |
| `bun tools/component-drive-check.ts [component]` | one machine of each steered simulation, or the one named, can be driven by keys alone, by a game controller alone and, where its table has them, the simple way (C-132). Headless Chrome | `--first`: the first steered machine in the table of simulations | source → one line of counts, or the faults | — |
| `bun tools/manikin-check.ts` | the manikin's seven checks alone (C-87 to C-93): its packages are committed files, so each is held against the checksum its package records | — | `assets/manikin/` → `ok` / `FAIL` lines | part of the check time |
| `bun tools/headset-check.ts` | the headset view of a scene and of a component in headless Chrome, with a headset the check makes up (C-134) | `SYNERGON_KEEP=1` keeps what both eyes saw | → one summary line | part of the check time |
| `bun tools/component-links-check.ts [component]` | opens every view of a component, or of all, from its link in a headless browser (C-127) | `--first` instead of a component: the first with a model in the library's list (as `component-move-check.ts` takes the first that moves and `component-drive-check.ts` the first steered machine; for `check --short`) | source → one line of counts, or the faults | 1 min for the coolant pump |
| `bun tools/component-pictures.ts [component] …` | makes the pictures of [the component page's gallery](../50-implementation/component-page.md#the-gallery): those whose model has changed or that have none yet, and removes the old ones | `--all` (after a change of the page's light) | source → `viewer/components/<component>.<shape>.webp` and `<component>.shape.json`, both to be committed | 3 min for all of them when there were 37 (mid-December 2026), most of it building the library; not timed since |
| `bun tools/component-sheet.ts <component>[/<part>] …` | pictures of components as [the component page](../50-implementation/component-page.md) shows them: each whole, cut open, taken apart and close up (the part named, or the middle), one sheet a component and one of them all; with `--jobs` every step of its jobs too, one sheet a job (a job that is driven has no address for a step: it gets one picture, of its yard as it opens, and the console says so) | `--jobs`, `--out <dir>` | source → `work/renders/components/<component>.png`, `all.png`, `tiles/` | 17 s for two |
| `bun run serve` | the local installation: homepage, scene editor and the scene API over one store of scenes and sessions | `--port <n>` (default 4173); `--data <dir>` (default `work/synergon-data`; the store is its `scene-5`, begun empty on 2026-12-21, which makes the example and prints its edit token once: [the data folders](../50-implementation/deployment.md#the-data-folders)); `--empty-library` | — | starts in about 3 s |
| `bun tools/serve.ts` | the asset renderer's server, by hand: one built asset on a plain stage to turn round; also `/private/` and `/work/` for local work, to this machine's own host names only | `--port <n>` (default 4173); `--build <name>`; `--asset <id>`; `--viewer <dir>` | — | starts in 0.2 s |
| `bun run rig` | runs one command on a scene and prints the JSON reply | `<command> '<json>'`; `--scene <id or link>`; `--edit-token <T>` (or an edit link); `--server <url>`; `script <file.toml>` runs a scene script into a new scene and prints its edit link | — | under a second |
| `bun run dist` | assembles the self-contained deployable folder and verifies it | `--out <dir>` (default `dist`); `--no-verify` | → `dist/index.html`, the page's scripts and styles, `server/`, `asset/rig-b.glb`, `asset/rig-b.manifest.json`, `wiki/`, `version.json`; then served from the site root and loaded in headless Chromium: every request must succeed, no console error | 0.5 s (0.03–0.80, 6 runs, before the wiki was included); 1.3 s with the wiki (1 successful run: 124 files, 17.0 MB) |
| `bun run wiki index` | regenerates `wiki/index.md` from the pages' front matter | — | `wiki/**/*.md` → `wiki/index.md` | 0.004–0.013 s |
| `bun run wiki lint` | front matter, links, anchors, images and captions, stable IDs, page length, index freshness | — | `wiki/` → findings; exit code 1 on errors | 0.01–0.02 s |
| `bun run wiki build` | renders the wiki as a static site (relative links, search, generated index) | `--out <dir>` (default `dist/wiki`) | `wiki/` → HTML site | 0.12–0.15 s (3 successful runs; 0.07–0.25 s including runs that stopped on broken links) |
| `bun run deploy` | refuses unless the working tree is committed, the wiki lint passes, the generated files (model, documentation images, wiki index) come out unchanged, and the receipt of a whole `bun run check` matches the commit's tree, its `dist/`, Bun and Chrome with every row run and passed; runs no check of its own; copies the folder to the production server as a new release, switches the live link in one step, checks the live pages over HTTPS and switches back if they fail. A release with a server is first checked against the live route (`api/health` must not answer 404) and, after the switch, must report its own revision on `api/health` within 20 s; `server/server.js` must never answer 200 | `--page` (the Norway page of this commit by itself, after `bun run check --worlds`; only with `--dry-run` and `--config`: [the rules](../50-implementation/deployment.md#the-norway-page-by-itself)); `--dry-run` (every local step; prints the server commands without running them); `--force-check "<failed checks>"` (release although exactly these checks failed; recorded); `--prepared` (upload, switch and check without the preflight, after a dry run of the same clean commit; the same receipt is asked for); `--allow-lint` (after a wiki lint failure it needs a receipt of `bun run check --run-on`), `--no-images`, `--config <file>` | settings in `deploy.config.json` → the production server; `dist/deploy-receipt.json` | since 2026-12-19 a dry run is the documentation images and the receipt, about a minute; the whole check (32 min on 2026-12-20) runs before it, once; see [deployment](../50-implementation/deployment.md) |
| `bun run test` | `bun test generator`: known-answer tests of the geometry kit, expressions and pose function, and every edition's lifted view against its build; also part of `check` | — | — | part of the check time |
| `bun run typecheck` | `tsc --noEmit` over generator, shared code, viewer, tools and asset sources; also part of `check` | — | — | part of the check time |
| `bun tools/room-control-room-check.ts` | the [control-room demo](../50-implementation/control-room-demo.md) in a headless browser, on a temporary local server started with `serveRoom` (`tools/room-serve.ts`): seven people drawn, the standing ones with their soles on the floor and no skin inside an asset's part, eight walls in 3D with those toward the camera cut away, 2 of 4 lamps with a shadow of their own, the plan's wall parts, double door and no window, the room panel, a wider room scaling the outline, no error or warning on the page; also part of the full `check` as "control-room demo" (since 2026-12-01) | — (`SYNERGON_DEMO_CONTENT`, default `off` here) | → one summary line; exit code 1 at the first failed assertion | not recorded |
| `serveRoom({port, dataDir, example?})` in `tools/room-serve.ts` | not a command: the local server every room browser check starts. `example: "small"` makes that server's furnished example the small room (the demo until 2026-12-01) instead of the control room; the five older room browser checks (`room-component-controls-check.ts`, `room-workspace-tools-check.ts`, `room-live-content-check.ts`, `room-people-check.ts`, `room-browsers-check.ts`) pass it, because they were written for the small room's layout | `example`: `"demo"` (default) or `"small"`; `emptyLibrary`; `apps` | — | — |
| `bash deploy/setup-server.sh` | one-time setup of the Synergon server on the production host, as root and only with the owner's yes: system user and data folder, Bun 1.4.0 from the official zip checked against a pinned SHA-256, the Caddy site file (validated, backed up, reloaded, every other site checked before and after, the backup put back on any failure), the service unit | `--check` (changes nothing; prints the state and the host checks of `deploy/HOST-CHECKS.md`); `--apply` (idempotent); `--probe` (after `--apply`: runs Bun once under the unit's hardening, host check H7); `--undo [--purge-data]` | the three files `deploy/setup-server.sh`, `deploy/mightwork-apex.caddy`, `deploy/synergon-server.service`, copied to the host → the host's configuration; log in `/var/log/Synergon-setup.log` and `journalctl -t Synergon-setup` | see [the server and its host setup](../50-implementation/server-and-host-setup.md) |
| `bash tools/deploy-tests/setup-server.test.sh` | the setup script against a stand-in host folder (74 cases); part of `check` | `[path/to/setup-server.sh]` (test another copy) | → `setup-server.sh test: N passed, M failed` | about 9 s |
| `bun tools/deploy-tests/deploy-checks.ts` | the deploy's live-site checks against local stand-ins of the site (16 cases); needs `dist/`; part of the full `check` | — | → `deploy checks test: …` | part of about 90 s for both deploy tests |
| `bash tools/deploy-tests/switch-back.test.sh` | whole publishes with a stand-in `ssh` on a local folder: good, failing and switched back, failing and not switched back, and that only the live release stays (12 cases); needs `dist/`; part of the full `check` | — | → `switch back test: …` | as above |
| `bun tools/deploy-tests/page-release.ts` | the way back, also on Windows: the Norway page by itself (`bun run deploy --page`) from a throwaway repository to a local folder with the release's own server (live, each refusal, the way back, a whole release that lacks the page's commit), and whole releases against a stand-in server (the cases of the row above, the rule about stored data among them). Not part of `check` | `SYNERGON_DIST_TEST_DIR=<folder>` (another `dist/`; it is copied, never changed) | → `release test: …`; exit 2 and `NOT TESTED` when it ended before its first switch: then it says nothing about the way back | about 4 min on the Windows PC |
| `bun tools/deploy-tests/stream-load.ts` | the host's load test (host check H14): 300 attempts at a live stream that never reads and 50 full-pose edits a second against a throwaway server in deployed mode; pass criteria on the [checks](../40-method/checks.md#the-hosts-load-test-host-check-h14) page; not part of `check` | `--seconds <n>` (60); `--streams <n>` (300); `--edits <n>` (50 a second); `--limit-mb <n>` (150); `--budget-kb <n>` (512); `--bundle <server.js> --asset <dir>` (a release's bundle, as on the host) | → memory, CPU, health time and (Linux) TCP memory every 5 s; `stream load: passed` or `FAILED` | the seconds given plus the read-out |
| `python3 -I tools/glb_inspect.py <file.glb>` | independent reader of the model file (standard library only; shares no code with the generator) | `--poses <poses.json>` adds posed matrices; `--tree` | GLB → one JSON document: nodes, meshes, statistics, joint motion sets | used inside `check` |
| `bash .claude/skills/modeling-3d-assets-from-references/scripts/check-vocabulary.sh` | keeps the Skill free of asset-type words and banned names | — | Skill files and agent definitions → hits by their line in the private list; exit 0 clean, 1 hits, 2 no private list | under a second |

A failed `build` exits with the component id and the reason (for example "8 triangle(s) wound against
their normals" or "unknown parameter 'pods.tray_rimm' … Closest: …"). Of 21 failed builds in the
timeline, two were deliberate tests of the checks ([P-21](../60-lessons/patterns.md#p-21)).

### Render sets

| Set | Produces | Images | Typical time |
|---|---|---|---|
| `sheet` | contact sheet: five orthographic views and one perspective view, footer with counts, omitted and missing parts, partial-build warning | 1 | 1.39 s (1.18–1.54, 18 runs) |
| `ortho` | front, rear, left, right, top, orthographic, with axis gizmo and 0.5 m scale bar | 5 | 1.10 s (0.93–1.18, 8) |
| `ids` | each component in its own flat colour, with legend | 3 | 0.70 s (0.61–0.75, 7) |
| `groups` | one sheet per group shown on its own, three views | 5 (or one per `--only` group) | 0.81 s (0.62–3.70, 26) |
| `matched` | per solved photo camera: render, ID colours, outlines on the photo, 50 % blend, side-by-side. Images with photo pixels go to `private/renders/matched/` | 20 for 5 cameras | 8.0 s (7.3–9.1, 7 runs with all 5 cameras); 3.3 s (1.5–6.4, 35 runs) for fewer cameras or one group |
| `matched --photos wiki/img/photos` | the same through the **masked** photos: `rig-<rig>-photo-<n>-side-by-side.jpg`, `-outline.jpg`, `-strip.jpg`, each under 400 kB, into `wiki/img/matched/` | 15 | not timed separately |
| `focus` | six views framed on `--fit` parts; add `--only` to isolate them | 1 sheet | 1.41 s (1.17–1.78, 43) |
| `view` | one free perspective view from `--camera x,y,z,tx,ty,tz,fov` (eye, target, field of view, in the model frame), named by `--name`, sized by `--size` (default 1400 × 1000) | 1 | not timed |
| `selftest` | projection self-test: marker spheres through synthetic and solved cameras; fails above 1 px | 0 (a JSON file) | 0.04 s (5) |
| `wiki` | every model image the wiki uses, under stable names, into `wiki/img/model/` (contact sheet, colour-coded parts, one sheet per group, four 1600 px views, joint limits) and the masked comparisons into `wiki/img/matched/`; refuses a partial build | 27 | 9.6 s (9.4–10.4, 20 runs) |
| `all` | `ortho`, `sheet`, `ids`, `groups`, `matched` | 34 | 16.3 s (1 run) |

## The asset renderer's options

Every parameter is optional; lists are comma-separated. Wherever a part is named, it may be a component id (for the reference rig for example `C_stand_monitor`), a group name of the asset
(for the rig: `seat`, `pods`, `stand`, `pedals`, `platform`) or, for the rig, one of the units `joystick_L`, `joystick_R`,
`touchscreen`. Source: the header of `viewer/src/app.ts` and `viewer/src/engine.ts`.

| Parameter | Values | Effect |
|---|---|---|
| `view` | `three_quarter` (default), `front`, `rear`, `left`, `right`, `top`, `front_quarter`, `operator` | standard camera; `operator` sits on the median eye point |
| `proj` | `persp` (default), `ortho` | projection |
| `camera` | `px,py,pz,tx,ty,tz[,fovDeg]` | explicit camera position and target in the model frame (metres) |
| `cam` | a photo name, for example `IMG_2530` | camera of a solved photo; only on the local server, which reads the private camera file |
| `overlay` | `none`, `photo`, `blend`, `outline` | how the photo is shown with `cam` |
| `only` | parts | show only these |
| `hide` | parts | hide these |
| `fit` | parts | frame the view on these instead of the whole rig |
| `pose` | `J_x:value,…` | joint values: degrees for revolute joints, metres for prismatic ones, `roll/pitch/yaw` in degrees for ball joints (`J_ts_arm:0/25/0`). Includes estimated ranges. |
| `mode` | `normal` (default), `plain`, `ids`, `class` | materials; the same without the optional texture layer; one colour per component; colour by size class |
| `wire` | `1` | wireframe |
| `frames` | `1` | show joint and reference frames |
| `legend` | `1` | legend for `ids` or `class` |
| `hud` | `1` | axis gizmo, and a 0.5 m scale bar in orthographic views |
| `caption` | text | a caption on the image |
| `asset`, `name` | folder, asset name | where the model is (default folder `asset`; without a name the page is sent on with the asset `tools/serve.ts` serves, Rig B unless `--asset` says otherwise) |
| `look` | `now` (default), `previous`, or `exposure:0.9,env:0.5,key:2,fill:0.3` (also `tone`, `kx`, `ky`, `kz`) | lighting; `previous` restores the lighting before the exposure correction, for comparing old renders |

Examples: `/?view=front&proj=ortho&hud=1`, `/?only=seat&fit=seat&mode=class&legend=1`,
`/?pose=J_mon_height:-0.05,J_mon_tilt:-9,J_seat_recline:20`, `/?cam=IMG_2530&overlay=outline`, `/?name=task-chair` (with
`bun tools/serve.ts --asset task-chair`).

**Script interface** (`window.viewer`, available when `window.viewerReady` is true; `window.viewerError` holds a load error):
`apply(options)` (reset, then apply the same keys as the URL; resolves when drawn), `state()` (view, photo, hidden parts, joint
values, camera, triangles and draw calls, frame rate, assumed joints in use), `selfTest()`,
`worldPosition(id)`, `cameras()`, `cameraInfo(name)`, `manifest()`, `benchmark(n)`, `frame()`.

## Build folders and environment variables

| Variable | Same as | Effect |
|---|---|---|
| `SYNERGON_BUILD_DIR=<name>` | `--build <name>` on `build`, `check`, `render`, `tools/serve.ts` | build output goes to `work/<name>/build/`, renders to `work/<name>/renders/<set>/`, so agents building at the same time do not overwrite each other's model |
| `SYNERGON_AGENT=<role>` | — | the `agent` field of the tool's timeline lines; unset gives `unnamed` (3 such lines in this run) |
| `SYNERGON_VIEWER_DIR=<dir>` | `--viewer <dir>` on `tools/serve.ts`, `render` | the asset renderer's source folder (default `viewer`), to compare a changed copy |
| `SYNERGON_CHROME=<path>` | — | Chromium binary, when the Playwright cache has none |

Build folders isolate outputs, not inputs: parameter files and the spec are shared, so a syntax error in
one agent's file can still stop another agent's build (it happened; see
[agent process](../40-method/agent-process.md#how-collisions-were-avoided)).

## Where outputs go

| Output | Default place | Committed? |
|---|---|---|
| Model file and description file | `assets/<asset>/build/` (for the reference rig `assets/rig-b/build/`; with a build folder: `work/<name>/build/`) | no; rebuilt from source by `build` and `dist` |
| Renders | `work/renders/<set>/` for the reference rig, `work/<id>/renders/<set>/` with `--asset <id>` (with a build folder: `work/<name>/renders/<set>/`) | no |
| Anything containing photo pixels (matched outlines, blends, side-by-sides from the originals) | `private/renders/matched/`; with `--asset <id>`: `private/renders/<id>/` | never |
| Masked photo comparisons and model images for the wiki | `wiki/img/matched/`, `wiki/img/model/` | yes |
| Deployable folder (with `server/server.js`, the server bundled into one file, never served) | `dist/` | no |
| The scenes and sessions of `bun run serve` | `work/synergon-data/scene-5/` (`--data <dir>` elsewhere) | no |
| Timeline of tool runs | `work/timeline.jsonl` | no |
| Wiki site | `dist/wiki/` | no |

`private/` and `work/` are excluded from version control (`.gitignore`), as are `dist/`,
`node_modules/` and `assets/*/build/`. The repository layout folder by folder is on the
[tech stack](../50-implementation/tech-stack.md#repository-layout) page.
