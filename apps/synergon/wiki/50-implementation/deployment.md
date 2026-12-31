---
title: Deployment
tldr: A release is made by hand from a clean checkout of the commit to release; a push to GitHub runs the quick checks and deploys nothing. One whole bun run check on the clean commit builds the viewer, model, wiki and server into one release and leaves a receipt; bun run deploy ships against that receipt without checking again, uploads it through a restricted account, switches the site atomically, checks it over HTTPS at synergon.mightwork.ai and switches back on failure. The host's one-time setup, its service and the cutover from the earlier address are on a page of their own.
status: living
updated: 2026-12-24
tags: [deployment, implementation, wiki, viewer, server]
---

# Deployment

The saved scenes and sessions are in one folder on the server, `scene-5`, in the one form of every program. A release that would take
something from a saved scene does not stay live: the deploy goes back by itself and says so. A release that changes what a
saved file holds keeps its store in a folder of a new name, made at its first start from the one before, which it never
writes: going back finds the store before as it was.

## TL;DR

- **`bun run deploy`** publishes the viewer at `synergon.mightwork.ai/` and this wiki at `synergon.mightwork.ai/wiki/` ([R-64](../10-request/requirements.md#r-64), [R-65](../10-request/requirements.md#r-65), [SF-25](../10-request/requirements.md#sf-25), decision [D-32](../20-decisions/decision-log.md#d-32)). Always run **`bun run deploy --dry-run`** first: it does every local step and prints the exact server commands without running them.
- **Check once, then ship** (since 19 December 2026, [below](#check-once-then-ship-2026-12-19)): the one whole `bun run check` runs on the clean commit to release and leaves a receipt with the `dist/` it built and tested. The deploy runs no check of its own; it refuses unless the receipt is of exactly that commit's tree, every row ran and passed, `dist/` is byte for byte the one that was tested, and Bun and Chrome are the same. It also refuses when `bun run wiki lint` finds an error or the working tree has uncommitted changes. What goes live is therefore always a commit that passed every check.
- **The Norway page can go by itself** (since 20 December 2026, [below](#the-norway-page-by-itself)): `bun run deploy --page` ships the live release again with only `/worlds/norway/` exchanged for the page of this commit, after `bun run check --worlds` instead of the whole check.
- Each deployment is a **complete new folder** on the server; the live site is a symbolic link switched in one step. A failed check after the switch puts the link back automatically. After a good deploy only the live release stays on the server (since 2026-12-02); to go back later, deploy the older commit again ([going back](#going-back)).
- The distribution is about **21.3 MB in 151 files** (*measured* on 2026-11-24 with 37 wiki pages; 17 MB in 129 files on 2026-11-23): viewer 0.75 MB, server 65 kB, model 0.94 MB with its description, wiki 19.6 MB, almost all of it images. No file under `private/` or `work/` is ever copied, and every photograph in it is a masked copy.
- **Releases are made locally** ([D-62](../20-decisions/decision-log.md#d-62), 2026-11-28): `bun run check` and then `bun run deploy` from a clean checkout of the commit to release on a machine with the deploy key. A commit goes to `main` on its short check (owner, 22 December 2026). The full check, including the headless-browser checks, runs there once; the deploy then uploads, switches and verifies the live site. A push no longer deploys: GitHub runs only the quick checks (`bun run check --fast`) on every push ([GitHub](#github-quick-checks-only)). The deploy key can log in only as the unprivileged account `synergon-deploy` and run only the deploy script's own commands inside `/srv/synergon`.
- **The server** is part of the release: `server/server.js`, the live channel and the commands behind `synergon.mightwork.ai/api/`. On the host it is one service, `synergon-server`, on `127.0.0.1:4191`, reached through one Caddy route; its own code is never served ([the server and its host setup](server-and-host-setup.md)). The release keeps today's layout: no split into a served and an unserved folder ([D-42](../20-decisions/decision-log.md#d-42)).
- **Order of the first rollout:** the host's setup (`deploy/setup-server.sh --apply`) must run **before** the first release reaches `main`; the deploy refuses otherwise. **Status on 2026-11-25: prepared, not yet run.** The files, the setup script and its tests are in the repository; the owner approves the commands as one batch ([order and status](server-and-host-setup.md#order-of-the-first-rollout)).
- **The address.** Synergon is served at `synergon.mightwork.ai` (the viewer at `/`, the wiki at `/wiki/`, the server at `/api/`). The bare domain `mightwork.ai` serves nothing: it answers 404 for every address.

The script is `tools/deploy.ts`, its settings `deploy.config.json`; the checks it runs are on the [checks page](../40-method/checks.md).

<a id="public-rooms-and-existing-station-workspaces"></a>

## What the public site serves

Since 2026-11-27 the public site serves one product; since the scene-links release it is organised as scenes and sessions
([scenes and sessions](scenes-and-sessions.md)). Caddy forwards `/api/*` unchanged to the
service; the paths are the same as on a local installation.
The service (`server/room-public.ts`, bundled as `server/server.js`) runs only the scene API; it no longer contains
the single-station server.

| Address | Contents |
|---|---|
| `/`, `/llms.txt` | Homepage and the guide for agents |
| `/?scene=<S>`, `/?scene=<S>&session=<R>`, `/?scene=<S>#edit=<T>` | Scene editor: a fresh session of a scene, a session joined, the scene itself with its token |
| `/api/scenes`, `/api/scenes/<S>`, `/api/scenes/<S>/sessions[/<R>]`, `/api/scenes/<S>/versions[/<n>]` | Make, read and send scenes, start and read sessions, list and read versions (the contract with Leitbild) |
| `/api/scenes/<scene>/command\|live\|mcp\|discover\|meta\|content\|seen` | One scene: commands, live events, MCP; what its screens show and the viewers' reports of it ([live screen content](live-screen-content.md)) |
| `/api/catalog`, `/api/library/<digest>/` | Installed editions and their verified, immutable dependency files; the people's files under the digest of the person packages (`peopleUrl` in the catalogue), so that a rig built again does not make browsers fetch them again. Since release B they lie in the release's `server/library/`, which Caddy never hands out: until then every file also answered under `/library/<digest>/`, without the server's limits |
| `/api/places/<place>/<session>` | A socket to a place that several people work in, today the Halden quarry ([below](#the-halden-quarry-in-the-norway-page)); Synergon's own pages only. A plain `GET` says in short where the machines are, who drives and what they carry: Leitbild's map asks it |
| `/standards/workstation-screening.md` | Public criteria read by the assessment engine, also rendered in the [standards wiki](../85-standards/workstation-screening.md) |
| `/wiki/` | Public project documentation |

The public store lives under `/var/lib/synergon/scene-5` ([the data folders](#the-data-folders)).
It holds the scenes, their versions and the sessions, and its `public-library-v1` archive holds
the editions this release ships, and nothing else. A new edition is verified and installed atomically. A scene names only
the components and editions of its things and is seen with the library of today; the builds this release does not ship are
deleted once, at the start ([housekeeping](scenes-and-sessions.md#housekeeping)). Include `/var/lib/synergon` in
backups. Customer requirements stay in their own local installation.

## What is published

`bun run dist` builds the browser bundle, the first station's model (the deploy's own file check), the declared room
editions and their file inventories, the public screening source and the wiki. The backend entry
`server/room-public.ts` builds to `dist/server/server.js`. The release stores its catalog and evaluator
source under `dist/server/`, which Caddy refuses to serve. `version.json` records the revision,
station format, room format and current release pins.

Local distribution checks launch the bundled server against disposable storage. Chromium opens the
room plan, renders the seated operator in 3D and follows an original station link. An isolated edit
and assessment exercise the public API. A second server starts from a release that omits the station
edition and verifies saved room state, exact model bytes, solved eye measurement and the previous
station database row. Production release probes read the station index and metadata only. They also
verify the public room revision, catalog, commands, the example, screening source and the scene's token boundary.

The wiki site has navigation by section, a table of contents per page, the TL;DR highlighted, a status
badge and the date of the last update, previous and next links, a search over titles and summaries,
light and dark themes, tables that scroll sideways on a phone, and a link back to the viewer. Every page
carries `noindex`, so search engines are asked not to list it.

Never in the distribution: anything under `private/` (photo originals, solved cameras, unmasked renders)
or `work/`. `bun run dist` compares every file it writes with every file under `private/` by size and
hash and fails on a match. That is the `private/` of the main checkout, which every worktree shares (`tools/source.ts`): a worktree
has none of its own. Where there is no `private/` at all (a fresh clone, such as GitHub's check), its line says "no private/ found,
nothing compared" (until 20 December 2026 a worktree reported "0 private files compared" as a comparison). `bun run deploy` makes the
same comparison of what it ships just before the upload, and refuses without a `private/`: a release runs on this Mac. `bun run check` scans every file outside `private/` and `work/` for banned
names. The photo comparisons in the wiki are made from the masked copies only (next section).

## Images for the wiki

**`bun run render --set wiki`** regenerates every model image the wiki uses, under names that never change,
so pages need no edit when the model changes (about 10 s, *measured*):

| Folder | Files |
|---|---|
| `wiki/img/model/` | `rig-b-contact-sheet.jpg` (five orthographic views and one perspective); `rig-b-parts-colour-coded.jpg` (one colour per part, with legend); `rig-b-group-<group>.jpg` for platform, seat, pods, stand, pedals; `rig-b-view-front-left.jpg`, `-rear-right.jpg`, `-operators-eye.jpg`, `-side.jpg` (1600 × 1000); `rig-b-joint-limits.jpg` (seat slide and recline, monitor height and tilt, joystick pitch and roll, armrest pad and a pedal, each at both ends of its travel) |
| `wiki/img/matched/` | per solved photo camera: `rig-<rig>-photo-<n>-side-by-side.jpg` (photo, model), `-outline.jpg` (model outlines on the photo), `-strip.jpg` (all three); `<rig>` is b, c1 or c2, the rig in the photo |

The photo comparisons use the **masked** photographs in `wiki/img/photos/` as the photo layer (the same
framing as the working copies, smaller: the camera's pixel numbers are scaled to fit). While they are made,
the local server has no route to `private/` at all except the camera file, which it answers already
re-pointed at the masked copies; the tool also stops if the page asks for any file it does not expect.
`bun run render --set matched --photos wiki/img/photos` makes the comparisons alone.

An image whose new picture is the same as the file already there (up to the noise of JPEG coding) is left
untouched, so running the set again on an unchanged model changes no committed file. Every image is a
JPEG under 400 kB.

## The deploy pipeline step by step

Settings, in `deploy.config.json` (committed):

```json
{
  "host": "synergon-deploy",
  "remoteRoot": "/srv/synergon",
  "publicUrl": "https://synergon.mightwork.ai/"
}
```

A release is about 77 MB in 520 files. Until 2026-12-02 five were kept (`keepReleases`); now only the live one is.

`host` is an SSH alias from the deploying person's `~/.ssh/config`; no address, user name or key is
stored in the repository.

0. **Before the deploy: `bun run check`** on the clean commit to release (32 minutes on 20 December 2026), with the Mac
   to itself. It builds `dist/` and tests that one, and leaves the receipt the deploy asks for. A release train's check adds
   `--run-on`, so that one run shows every failure ([the lanes and the stop](../40-method/checks.md#side-by-side-and-the-stop-at-the-first-failure-2026-12-20)).
1. **Refuse early** (all reasons are listed at once):
   - the git working tree must be clean; a folder that is not a git repository yet counts as not clean (no override since
     2026-12-19: a release ships a commit, and a receipt is of the commit's tree);
   - `bun run wiki lint` must report no error (override: `--allow-lint`). A wiki lint error stops `bun run check` at its first
     row (one of the quick ones), so `--allow-lint` needs a receipt of `bun run check --run-on`, in which every row ran.
2. **Make the generated files again, then read the receipt**; nothing has touched the server yet:

   ```sh
   bun run build               # the model: 0.2 s
   bun run render --set wiki   # the wiki's images: 10 s (--no-images skips it)
   bun run wiki index          # the generated index: 0.01 s
   ```

   If these steps changed a committed file (a regenerated image, the index), the site would not match the commit, and the
   deployment stops with the list of files: commit them, run the check on that commit and deploy again. None of them writes
   into `dist/`. Then the deploy **runs no check** (until 19 December 2026 it ran a whole `bun run check` here, about 37
   minutes, even when the same files had just passed one). It ships against the **receipt** of the check of this commit
   ([the gate](../40-method/checks.md#the-gate-around-the-checks-2026-12-02)) and refuses, saying what to run, unless:
   - the program's own files are committed, and the receipt's files are exactly the commit's tree of them (`tools/source.ts`), unchanged
     to the end of the run;
   - the run reached its end with every row run (a run that stopped at its first failure names the rows it did not run) and
     every row passed, or the failed ones are named with `--force-check` after a `--run-on` run;
   - `dist/` is byte for byte the one that run built and tested, and `dist/version.json` says it was built from this clean
     commit (the release carries its revision, so a check made before the commit never fits: run it again on the commit). The
     revision is the last commit that changed Synergon's own files (its folder, the packages it uses, the root files of the install;
     `tools/source.ts`), so a commit of Leitbild alone after the check neither renames the release nor asks for another check;
   - Bun and Chrome are the ones the check ran with.

   With the receipt, every link and image of the wiki site in that `dist/` must resolve (read only; what `bun run wiki build`
   asked before; override `--allow-lint`), on every path that accepts a receipt, `--prepared` included. Nothing is built after the check: what goes up is the `dist/` that `bun run check` built and
   tested (until 2026-12-02 it was built afterwards, and the deploy tests ran on the one before). The last run counts; an
   earlier failure on the same files is printed and kept in the deploy receipt, because it points at a check that fails now
   and then.

   **`--force-check "<name>,<name>"`** releases although checks failed. It must name exactly the failed ones, as the refusal
   prints them, and it is written into `dist/deploy-receipt.json`, the timeline and the last lines of the command. Say in
   [the log](../log.md) why. There is no way past a missing receipt, an unfinished or stopped run, a changed `dist/`, or
   another Bun or Chrome: run the check.
3. **Ask the server's route first** (only for a release whose `version.json` has a
   `server` entry): with the old release still live, `GET https://synergon.mightwork.ai/api/health`. A 404
   means the web server has no route for the API, hence no 404 rule for `server/` either, and the new
   release would make `server/server.js` public; no answer means the rule cannot be confirmed. Either
   way the deploy stops here, before anything is uploaded, and prints the [order of the first
   rollout](server-and-host-setup.md#order-of-the-first-rollout). A 200 (an older server) or 502/503 (the route without a running
   service, as before the first server release) lets it go on.
4. **Upload** a new release folder named after the build time and the revision, for example
   `20261123T204500Z-3f2c1ab`:

   ```sh
   ssh synergon-deploy 'mkdir -p /srv/synergon/releases'
   rsync -az --delete dist/ synergon-deploy:/srv/synergon/releases/20261123T204500Z-3f2c1ab/
   ssh synergon-deploy 'chmod -R u+rwX,go+rX,go-w /srv/synergon/releases/20261123T204500Z-3f2c1ab'
   ```

   A release folder that already exists is never overwritten.

   Every command and the upload go over **one login**, which closes by itself after a minute without use (`SSH_OPTS` in `tools/deploy.ts`).
   About ten logins within seconds look like an attack: on 2026-12-13 the server's SSH port stopped answering this Mac in the middle
   of a deploy and answered again when tried 12 minutes later. If it happens again, wait that long without trying. An upload that was cut
   off leaves its folder behind; nothing points at it, but it has to be removed before the same release can go up.
5. **Switch** the live link in one step (the web server sees either the old or the new release, never a mix):

   ```sh
   ssh synergon-deploy 'ln -sfn /srv/synergon/releases/20261123T204500Z-3f2c1ab /srv/synergon/current.tmp && mv -T /srv/synergon/current.tmp /srv/synergon/current'
   ```

6. **Check the live site over HTTPS**: the viewer page answers 200 with HTML; `version.json` is exactly
   the one just built; the model file has the same size and SHA-256 as the local one; the wiki's start page
   and two wiki pages answer 200. For every release: `server/server.js` must **not** answer
   200 (the server's code is in the release folder but never served). For a release with a server:
   `api/health` must report the deployed revision within 20 s, asked every second (a 404, or a 502 or
   another revision after 20 s, is a failure; when the release before has the same revision, the old server must first have gone: [the page by itself](#the-norway-page-by-itself)); then, asked every second until it is done (at most 10 min), every count of the stored data must be there and 0 (`store.skipped`, `store.selfCheck`, `library.releases.skipped`); only a release switched back to may lack a count that came after it (named in the receipt).
   `api/commands` must serve exactly the command ids of the target's `version.json` (`server.commands`, written by `bun run dist`);
   the target is the new release on the way forward and the release before on the way back. A target without the list is a
   release from before 11 December, checked for `instances.move` and `assessment.run` as then.
   The public health says yes or no, never how many. Every browser of `bun run check` reaches only this machine (`tools/chrome.ts` `LOCAL_ONLY`).
   **A release that would take something from a saved scene goes back by itself:** the server's look at the start says so
   (`store.selfCheck.loses`, the reason in its log), and so does the making of its store
   ([the data folders](#the-data-folders)). The deploy account cannot read the saved scenes, and need not.
   Each check is tried three times a second apart. If one
   fails, the link goes back to the previous release, that release is checked, and the command ends with
   an error; the failed release stays on the server to be looked at. The link does **not** go back when the failed release may
   have written data that the previous one cannot read ([going back](#going-back)): it stays live, and the command says so
   and what to do. Whether there is a way back is asked, and printed, before the switch. Three more things are reported as
   warnings only: `/wiki` redirects to `/wiki/`, and
   the `X-Robots-Tag: noindex` header is sent.
7. **Tidy up** (only after the checks passed): every release folder but the live one is deleted.
8. **Report**: a summary on the screen and `dist/deploy-receipt.json` with the release, the previous
   release, the version, every remote command, every check and the server's state, and what the check's receipt said. The file stays on this
   machine: until 2026-12-02 a `--prepared` release carried the dry run's copy to the site (`/deploy-receipt.json`: the host's
   SSH alias, the folder names and the remote commands; no key and no address).

`bun run deploy --dry-run` runs steps 1 and 2 for real (about a minute, no check) and prints the probe of step 3 and the
commands and checks of steps 4 to 7 without running them. **`bun run deploy --prepared`** runs only steps 3 to 8, after
the same reading of the receipt as in step 2. The retired GitHub workflow used the pair so that the deploy key was on disk only
for the network part. Measured on 2026-11-23 on the build machine (the project's laptop): a dry run takes about 17 s, of
which the documentation images take 10 s, `check` 4.5 s and `dist` with its browser test 1.5 s. The same
pipeline was run end to end against a stand-in server on the build machine (a local folder reached
through a substitute for `ssh`, and a local web server): three deployments, pruning and an automatic switch back after a deliberately failed check all behaved as
described (*tested*). It has run against the production server since 2026-11-23: on every push until 2026-11-28, by hand
since then ([production state](#production-state)).

<a id="rolling-back"></a>

## Going back

**A failed deploy goes back by itself**, within the minute its checks take. The release before is still on the server
then, and the new one has written no stored scene: its start only deletes the builds it does not ship
([housekeeping](scenes-and-sessions.md#housekeeping)), and the release before installs its own again from its release
folder when it starts.

**Later, deploy the older commit again**: `git switch --detach <commit>` in a clean checkout, then `bun run deploy` (about ten
minutes with the check). `bun run deploy --rollback` and the older release folders are gone since 2026-12-02. The stored scenes
are then seen with the older commit's library, as with any: what it does not have would go from them, so the look at the start
finds it (`store.selfCheck.loses`) and the deploy goes back.
**Going back before a49bb48** (17 December 2026) is not possible: the stores those releases read, `scene-1` and `scene-2`, were
deleted on the owner's yes, each after the next was made from it.

**When it does not go back by itself.** The failed release's `version.json` `writes` names something that the previous one's
`reads` does not: a scene saved in between could not be opened there. The deploy says so before the switch, and the failed
release stays live; deploy a fixed one. `reads` lists what a release can open in stored data that the one before could not (a
scene field, a file format, a kind of history entry or of library edition), `writes` what it may put there. A new name goes
out in two releases, the reader first ([D-61](../20-decisions/decision-log.md#d-61); `tools/version.ts`). A release that
keeps its store in a new folder needs no name: the release before never opens that folder (`scene-5` now). `tools/deploy-tests/deploy-checks.ts` tests the rule, and
`tools/deploy-tests/switch-back.test.sh` publishes good and failing releases to a stand-in server. If a [page release](#the-norway-page-by-itself) came after
that older commit, the deploy refuses it: revert instead.

After any switch the service exits by itself (it watches where `current` points, every 2 s) and systemd starts it again from the
release now live.

**A damaged build.** A build this release ships that cannot be read at a start is installed again from the release folder
(`library.repaired`). Only when the release folder's own copy is damaged too is it left out and counted
(`library.skipped.editions`); the scenes are then seen without that component, and a change writes them so. When the health
reports a skipped edition, put the release folder right (deploy again) before anyone works in the scenes.

<a id="the-data-folders-and-the-wipe"></a>

## The data folders

**One store, named for what it holds** (`server/scene-store.ts`): `<data>/scene-5` (`/var/lib/synergon/scene-5`; locally
`work/synergon-data/scene-5`), scenes and sessions in the one form of every program, `arranged` (what is arranged) and `told`
(what is said beside it), read with the library of today. A store whose files change their kind gets a new name, so `READS` and
`WRITES` stay empty (the note in `tools/version.ts`). **`scene-5` was begun empty** with scene links (21 December 2026): its
files are of another kind (a scene with its token and versions, no workspaces or projects), and nothing is carried over. The
first start makes the example and prints its edit token once in the service's log (`journalctl -u synergon-server`); the token is
kept at the head of the example's file, `scene-5/scenes/<id>.json` (`{"token": …, "record": …}`; `scene-5/examples.json` names the id).
The example is made once: a later change of the demo's template reaches the public example only by a send with that token. `scene-4`
stays on disk, unread, until the owner says yes to deleting it; going back to the release before finds it as it was.
`scene-3` was made on 17 December 2026 by release a49bb48 from `scene-2`, and that the day before by e9b5b0b from `scene-1`,
with nothing lost; those stores were deleted on the owner's yes.

**`scene-4` was made from `scene-3`** by the first start of release bd5c5697 (20 December 2026), which took a person's `style` out
(its one value was "dressed"): out of every person in a scene, a named version, the scene of a saved assessment (its two digests made
again) and what undo steps would bring back, with nothing lost (one record that `scene-3` held twice is in `scene-4` once). `scene-3`
was deleted on the owner's yes on 21 December, and the conversion (`server/convert-store.ts` and its test) went with the release
after. Going back before bd5c5697 is no longer possible.

**A release that needs a new store** does what these did: the first start makes the new folder from the one before, which it
never writes, so the release before can start again on its own store; a file it cannot read stops it, and the deploy goes
back. Before the yes, the owner sees the counts of what goes, read from a copy of the live store, and the way back is tried on that
copy, every file compared (names with spaces too). Right before the switch the old store is copied beside itself with the
administrator's login, at a quiet moment.

**The deploy reads it.** The health says `data: "scene-5"` and names the example (`examples`), whose record must answer any origin (`Access-Control-Allow-Origin: *`); `store.selfCheck.loses` (a saved scene that this release would
take something from) fails the deploy and the link goes back, with no way past: put the library right, and deploy again.
`store.house` says what the start deleted, `{deleted, stopped?}`.

### Left on purpose

`/var/lib/synergon/scene-4`, once the release that begins `scene-5` is live: until the owner says yes to deleting it. Nothing is
migrated from it ([D-85](../20-decisions/decision-log.md#d-85)).

## Live screen content in a release

Since release B of [live screen content](live-screen-content.md) (2026-11-28):

- **The frame policy.** `bun run dist` inserts, right after `<head>` of the release's `index.html`, `<meta http-equiv="Content-Security-Policy" content="frame-src …">` with the app origins and public sites of `server/live-apps.json` (sorted). It sets nothing else: no `default-src`, no `child-src`, so workers, `blob:` and three.js are unaffected. The distribution's own check asserts the tag and that there is no other policy. The local server sends `frame-src https: http://127.0.0.1:* http://localhost:*` as a header on its pages instead.
- **A live check.** The deploy checks that the homepage carries exactly the tag of the repository's `live-apps.json`. The dry run lists it among its "would check" lines.
- **No outbound requests.** The public server may not open any connection to another host (its service already blocks it); `server/no-outbound.test.ts` fails on any network call in the server's code. App item lists are configuration, written by hand (a Leitbild item is a scene by its id) and committed.
- **The contract probe, by hand before a deploy.** `bun run live-apps check` reads the apps themselves: the list each serves equals the committed copy, its page's `frame-ancestors` names this site, and no page of the demo forbids framing ([the screen protocol](screen-protocol.md#the-contract-probe)). It is not part of `bun run check` or of the deploy's own checks, which must not depend on another site being up.
- **Switching back.** `reads` and `writes` keep a failed deploy from going back to a release that cannot open what it stored ([going back](#going-back)).

<a id="next-admin-run"></a>

## Next admin run

Headers that only an administrator can add, because Caddy serves Synergon's pages as files and a deploy never changes `deploy/synergon.caddy`. None was needed for the first release of live screen content; meanwhile the viewer hides *Show* and *Use* when Synergon is itself shown inside another site's frame. Add them to the site block at the next run of the host setup, after checking each on a test release:

| Header | Value | Why |
|---|---|---|
| `Content-Security-Policy` | `frame-ancestors 'none'` (in addition to the meta tag's `frame-src`, which stays in the page) | no other site can frame Synergon (frame-ancestors cannot be set by a meta tag). One page is excepted (the owner, 22 December 2026): `/worlds/norway/` must allow `https://leitbild.app https://leitbild.ai`, which show it as [the framed page](framed-page.md); with `'none'` there, Leitbild's "Ride along" stays empty |
| `X-Frame-Options` | `DENY` | the same, for older browsers |
| `Permissions-Policy` | deny what no page on a screen needs (for example camera, microphone, geolocation, payment, usb) and delegate nothing to frames | a page on a screen cannot ask for these through Synergon |
| `Origin-Agent-Cluster` | `?1` | Synergon's page runs in its own process group, apart from pages on the screens |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | a window opened by a page cannot reach Synergon's window, while app pages may still open their own popups |

<!-- The exact Permissions-Policy list and COOP value are to be settled at that run; the build plan names the headers, not their values. -->

## What the server must provide

The deploy script never reads or changes the web server's configuration. It expects:

- an SSH alias `synergon-deploy` (the `host` in `deploy.config.json`) that logs in as the unprivileged
  account `synergon-deploy`, which owns `/srv/synergon`; `rsync` and the GNU core utilities (for
  `mv -T`) on the server. Locally the alias is in `~/.ssh/config`; in GitHub Actions the workflow
  writes it;
- on the server, the gate `/usr/local/bin/synergon-deploy-gate` (source: `deploy/synergon-deploy-gate.sh`)
  as the forced command of every key of that account (next section);
- a static file server that serves the folder `/srv/synergon/current` (following the link, looked up on
  every request) at the address path `/` (the root of `synergon.mightwork.ai`), serves `index.html` for a folder,
  redirects a folder asked for without its trailing slash, and answers 404 for `/server/*`;
- preferably the header `X-Robots-Tag: noindex` (every page also carries the same instruction as a meta tag).

The site block for the production server is `deploy/synergon.caddy` in this repository (Caddy; one file per
site under `/etc/caddy/managed-sites/`). It serves the host name `synergon.mightwork.ai`: the viewer at `/`, the
wiki at `/wiki/` and everything else in the release from `/srv/synergon/current`, with `X-Robots-Tag: noindex` and
`Cache-Control: no-cache` on pages and data; `/api/*` goes to the server (request bodies up to 1 MiB, a whole scene sent by PUT), `/server/*` answers 404
([the Caddy route](server-and-host-setup.md#the-caddy-route)), and `/maps/*` gives the map data
of `/worlds/norway/` from `/srv/synergon/data/maps`, outside every release ([below](#the-map-data-of-the-norway-page)). Caddy obtains
the HTTPS certificate by itself. The setup script installs the file on the host; a deploy never changes it. **At the scene-links release** the file loses
`/workspaces/*` and its body limit grows from 64 KiB to 1 MiB: this needs the host setup by an administrator, who installs the
new file (`deploy/setup-server.sh --apply`) before or with that release; the deploy cannot do it.
The bare domain `mightwork.ai` has its own file, `deploy/mightwork-apex.caddy`, which answers 404 for every address: nothing
is served from it any more.

The site is served from the root, so a file such as `/srv/synergon/current/wiki/index.html` is the address
`/wiki/index.html`; no prefix is removed.

### The map data of the Norway page

`/worlds/norway/` is part of every release (`worlds/norway/release.ts`), and can go [by itself](#the-norway-page-by-itself); its map data is not, because it is 2.2 GB and changes only with a
new bake. The page reads where it lies from `worlds/norway/public.json`, and takes nothing of that from its address.
Beside it the release holds `session.html`, the same page for a session of the scenario model (`worlds/norway/session/README.md`), with the
file of each place that is worked in under `session-grounds/<checksum>.json`. `sessions` in `public.json` names the site that lets its agents
in and takes their messages; that site must name this one among the sites that may come. No visitor's page links to it: a scenario's page does.

1. **Bake** writes an edition with `trial: true` (the page then says "trial map data"). Once it has passed its checks, `edition.json` gets
   `trial: false` and nothing else changes; a trial edition is not uploaded.
2. **Upload** by an administrator into a new folder, `/srv/synergon/data/maps/norway-<when it was made>/`, `edition.json` last; the files are
   compared with their SHA-256 (`edition.json` lists them). The deploy key cannot write there, and no deploy copies or removes it.
3. **Release** a page whose `public.json` names that folder. Page and edition refuse each other when their forms differ, so a new form needs
   both.
4. The old folder goes by hand, once nobody can have a page open that reads it. Free disk while two lie side by side: 4.5 GB.

**The railway file** lies beside it in a folder of its own for each edition: `/srv/synergon/data/maps/norway-railway-20261008/` (24 December 2026: heights from Oslo S to Halden only) and `norway-railway-20261008-whole/` (since 25 December 2026: heights of the whole country; Leitbild reads this one). In each are `rails.json` (5.3 MB, the same in both) and `rail-heights.json` (78 KB and 3.0 MB). No page of Synergon reads it;
Leitbild's server does, once after each start, on the first trip somebody asks for. So it is there before the Leitbild that asks for it, and it is taken away only after that Leitbild has gone. Like every edition it is never changed: more
heights are a new folder, and a Leitbild release that names it. Without it Leitbild refuses a scene with a trip, with the file's name and the answer it got, and everything else runs as before.

**The sea file** ([what it is](../79-geo-data/sea-file.md); made 24 December 2026 as a trial, not published) would lie beside it in a folder of its own, `/srv/synergon/data/maps/norway-sea-<when made>/`: `edition.json`, `sea.rows` and `sea.cells`.
Publishing it takes the same steps as the map: the edition made through the gate with its proof at two places far apart and no banned name found; the owner's yes; `trial: false` set by hand; an administrator's upload with `edition.json` last, and the
SHA-256 of both files on the server compared with the ones `edition.json` states; the wiki and `NOTICE.md`; and only then a release of whatever names the edition. It is read by range requests, which `/maps` answers. `/maps` answers no other site: a chart in Leitbild's own page
gets its water from World, or an administrator adds a header for that one folder. Free disk while two editions lie side by side: twice the edition's size.

The heights are read by the visitor's browser from `tiles.mapterhorn.com`, which answers any site; a missing tile (404 or 204) is a hole that the
coarser one fills. A lost connection, a busy server or its fault is asked again for as long as the page is open, every few seconds, and the page names the file (`packages/ground/ask.ts`).

### The restricted deploy account

Created on the host by `deploy/setup-server.sh --apply` ([the setup](server-and-host-setup.md#the-setup-script-and-the-host-checks)); the account, gate and folders have the same design as the first deployment account of this project, which the owner approved on 2026-11-23.

| Part | What it is |
|---|---|
| Account | `synergon-deploy`, a system user with no password and no sudo; owns `/srv/synergon` and nothing else |
| Keys | `/var/lib/synergon-deploy/.ssh/authorized_keys`, owned by root so the account cannot add keys; written by the setup script from a file of public keys: the GitHub Actions key and the owner's own key for manual deploys, both with `restrict,command="/usr/local/bin/synergon-deploy-gate"`: no shell, no terminal, no port or agent forwarding |
| Gate | `deploy/synergon-deploy-gate.sh`, installed as `/usr/local/bin/synergon-deploy-gate`. It compares the requested command with nine anchored patterns, one per command the deploy script sends (make the release folder, read the live link, list releases, test for a release, upload with rsync, set permissions and confirm two files, switch the link, read a release's `version.json`, delete old releases), all confined to `/srv/synergon`. Anything else is refused with exit code 126 |
| No links | after every upload the gate deletes symbolic links in that release, and it refuses to switch to a release that contains one, because the web server would follow a link to any readable file on the host |
| Log | every allowed and refused command goes to the system log with the tag `synergon-deploy-gate` (`journalctl -t synergon-deploy-gate`) |
| Host key | the server's host key is pinned in `deploy/known_hosts` (checked against the key already trusted for the server's address); the workflow refuses any other |
| Tested | allowed: every deploy command, both the GNU rsync form (GitHub runner) and the macOS openrsync form; refused: `id`, `cat /etc/passwd`, an interactive login, port forwarding, and in a local pattern test 12 injection and escape attempts (extra commands after `;` or `&&`, `$(…)`, paths outside `/srv/synergon`, `..`, links to `/etc`) |

To revoke GitHub's access: delete the first line of the server's `authorized_keys` (or the repository
secret `SYNERGON_DEPLOY_SSH_KEY`). To change what the deploy may do, change `tools/deploy.ts` and the gate together.

## Updating production after a change

After changing the model or the wiki, in this order:

1. Model: `bun run build`, then `bun run render --set wiki` so the wiki's images show the new model (images that did not
   change are left as they were), and `bun run wiki library` after a GLB or parameter change.
2. Wiki: `bun run wiki index` and `bun run wiki lint` until it reports no error.
3. Commit on the branch after `bun run check --short` (or `--worlds`): the short check of every commit. Its generated-files
   row (C-135) fails if the images or the wiki index were left stale.
4. With the owner's yes, push that commit to `main` (GitHub runs the quick checks). For a release: the one whole `bun run check`
   on the clean commit, in a clean checkout of it (a
   separate worktree, `git worktree add ../synergon-release <commit>`, then `bun install` and `bun run build` there, keeps
   untracked files of the working checkout out). If it fails, run only the failed files again, alone; a second whole run needs
   the owner's yes (the root `AGENTS.md`, "Checking and releasing").
5. Deploy from that checkout against the receipt of step 4: `bun run deploy --dry-run`, read what it prints, then
   `bun run deploy` (or `bun run deploy --prepared`).

Doing 1 and 2 before the checks means neither the checks nor the deploy's own rebuild change a file, and the deploy does not
stop to ask for a commit.

## Check once, then ship (2026-12-19)

Every commit on a branch runs `bun run check --short` (or `--worlds` when it touches only the world's folders) and goes to `main`
on it; the whole check runs at most once, for the release (owner, 22 December 2026; until then every push to `main` needed it) ([checks](../40-method/checks.md#the-short-check-of-a-commit-on-a-branch-2026-12-19)).

A release now takes, from a clean worktree of the commit to release, with the Mac to itself for the check:

```sh
bun run check --run-on        # the one whole check (a release train's: every row, every failure in one run); dist/ and the receipt
bun run deploy --dry-run      # about a minute: the generated files, the receipt, the wiki site; prints the server's commands
bun run deploy --prepared     # route probe, upload, switch, live checks (about 15 s); or `bun run deploy`, which also does steps 1 and 2 again
```

The whole check makes the generated files again in its first minute (the documentation images and the wiki index, from a
fresh build: C-135) and fails if a committed one changes, so a stale picture or index no longer costs the whole run before the deploy finds
it; commit what it changed and start again. The deploy keeps its own comparison.

The push to `main` may come before the check or between the check and the deploy; a push changes no file of the commit, so its receipt still fits.
The release's own line in [the log](../log.md) is a change of a committed file: it goes into the commit before the check (the
log can say "released as …" afterwards in the next commit), or it costs another whole check. The deploy's own wiki lint and
site check do not stand in for the check here, because the receipt is bound to the exact tree, and the rule is not to skip a
check because its inputs look unchanged ([checks](../40-method/checks.md#the-gate-around-the-checks-2026-12-02)).

What a receipt does not cover is said where it is checked: the deploy compares Bun and Chrome, but not the rest of the
machine (`node_modules` against the lockfile, `private/`); a release worktree sees only its own receipts
(`work/check-receipts/` is per worktree), so the check runs in the worktree that deploys. To publish a wiki fix without regenerating the images, add `--no-images`.

<a id="the-map-to-pick-a-spot-on"></a>

### The map to pick a spot on

Since 23 December 2026 a visitor of `/worlds/norway/` picks a spot on **Leitbild's own map**, with every road, instead of a relief drawn by the page.

- **One map for both sites.** The map itself is the house's package `packages/map`; Leitbild draws its scenes on it, this page lets a visitor click on it
  (`worlds/norway/atlas-map.ts` adds the land's relief, the towns seen from afar and the mark).
- **Read live from Leitbild:** style, tiles and fonts come from `https://leitbild.app/map/` (`map` in `public.json`), which allows Synergon (and a page on one's own computer) to read them.
  So **a Leitbild that allows it has to be live before this page is**, and must not be taken back past that release while the page is.
- **When Leitbild does not answer** the page says so, and finding a place by its name still works.
- **Loaded only when it is seen:** its script (`atlas-map.<hash>.js`) and MapLibre's worker (`map-worker.<hash>.js`) lie beside the page and are fetched
  when the map comes in sight; [the framed page](framed-page.md) never loads them. The map goes when the world opens.
- **A click on a road begins the drive on that road,** at most 150 m along it (`worlds/norway/start.ts`); on a service road (a car park, a lane to a yard)
  the car takes the nearest street, where there is one (`drive.ts`). Before, a straighter road up to 500 m away could win.
- Leitbild's roads are of May 2026, the world's of October: a very new road may stand in the world and not on the map.

<a id="the-halden-quarry-in-the-norway-page"></a>

### The Halden quarry in the Norway page

A place with machines of its own in the country (`worlds/norway/works.ts`, `packages/place`): marked on the map to pick a spot on, and found by its name. All that is said of it is its entry in
[the register of special places](../79-geo-data/data-types.md#a-special-place-one-entry-in-the-register), under `works`, and its files; page and server read them when they are built or started, so another such place needs no code.

- **Its ground is the country's ground,** for walking, driving and flying too. The heights lie beside the page (`halden-quarry-heights.<hash>.json`) and are fetched with the first
  square that touches the quarry.
- **Near it the page also offers Loader, Truck and Invite.** Every visitor has a quarry of their own; an invitation (`?place=halden-quarry&with=<word>`) brings others into it. Whoever sets a task there adds `tip=<longitude>,<latitude>,<metres>`: a tall sign then stands on that place, says how far it is, and "Tip here" where it counts. An invitation passes it on; an address that does not say it whole shows no sign.
  `as=loader`, `as=truck` or `as=above` says how one arrives, `name` what the others read.
- **The program that moves the machines runs in Synergon's own server** (`packages/place/host.ts`, under `/api/places/`), so nothing is set up on the host for it. A page release does not
  bring it: when what page and server say to each other changes (`packages/place/messages.ts`), the whole site has to go.
- **Asked without a socket, the same address says in short how things stand** (`Outline` in `packages/place/messages.ts`), for Leitbild's map. Asking opens no quarry and keeps none open: where nobody has been, there
  are no machines to tell of.
- **At most three quarries at once and eight pages in one** (`packages/place/sessions.ts`), since they share the server's core with the scenes. One in which nobody sat goes with its last
  visitor; any other after an hour empty, or when its room is needed; a release empties all.
- **A session of Leitbild's scenario model runs the same quarry by the same laws.** The law files lie a second time in `packages/workplace`, unchanged, and a test there
  (`test/same.test.ts`) holds every one equal to its file here: a change to a law, to `shared/ground.ts`, `shared/simulation.ts` or to the anchor and the frame of `packages/ground` is
  copied there in the same commit, or the root short check of that very branch fails. The place goes over as one file, written by `bun tools/place-for-engine.ts halden-quarry <folder>`: the scene, the ground with its hard floor, and the
  values each machine's card carries for its simulation. After a change to the place's files, to a machine's facts or to its model the tool is run again, and the checksum it prints is
  written into the definition of the engine that reads the file (`apps/world/src/engines/quarry`).
- **What five full ones cost, before three was chosen for a server slower than the PC** (40 people, 30 s, on the PC while it was 60 % busy with other work, 23 December 2026): 22 % of one core; a step 0.4 ms in the middle, 2.0 ms at most once all had come,
  5.4 ms at most while they came; 149 MB. Quarries nobody is in take no steps. The server itself was not measured.
- **One whose program fails or runs too long is closed** and says so to those in it; it opens again as at first after half a minute, and the site goes on.
- **Where the program does not answer** the quarry is scenery, and whoever asks for a machine is told so.

<a id="the-norway-page-by-itself"></a>

## The Norway page by itself (2026-12-20)

A change of the page `/worlds/norway/` need not wait for the whole check of everything else: the rest of the site is not built again, it is
the very files that passed their whole check. The owner approved a release path for the page alone on 19 December 2026. On a clean commit, on the computer that keeps the live release's `dist/` (the Mac that made it, or [the PC](#from-a-windows-pc-2026-12-22)):

```sh
bun run check --worlds           # about a minute: types, shared, ground and Norway tests, the page built alone; leaves the receipt
bun run deploy --page --dry-run  # if wanted: puts the folder together, checks the page in it, prints the server's commands
bun run deploy --page            # the same for real, then upload, switch and live checks
```

**What ships** is the live release's own `dist/` with only `worlds/norway/` exchanged. `version.json` keeps every word of the whole release and
gets one entry more, `page`: the commit the page is of and when it was built. `revision` stays the site's commit, because the homepage
compares it with the server's on every open and would load twice if they differed. The release folder is named after both, for example
`20261220T140000Z-de7f4822-page-3f2c1ab0`. The wiki is the whole release's too: a page's own log entry goes out with the next whole release.

**Where the rest comes from.** After each whole release that went well the deploy keeps its `dist/`, with its deploy receipt, in
`work/live-dist/` of the main checkout, in place of the one before (a copy that shares its blocks on the disk). The page release is put
together in `work/page-dist/` of its own worktree.

**The rules**, each a refusal:

1. The kept `dist/` is byte for byte the one whose whole check passed (its digest is in the receipt), and it is what is live: the live
   `version.json`, but for `page`, is the kept one. After a whole release from another Mac there is no page release until the next one from this.
2. The working tree is clean, the last `check --worlds` of exactly this commit's files passed, and the page check passes in the folder that
   ships: it runs that folder's own server and takes the vehicle and every other file from it, so only the map and the heights are stand-ins.
   A page that no longer fits the live library, its shared code or its packages included, is found there, so no file is named as one that may not change.
3. **No release may lack the commit of the live page**, or the page would silently go back: a whole release is refused if the last page
   release's commit is not in its history, a page release also if the live whole release's is not. Merge it first. To take a page back, revert
   its commit and release that. A whole release over a whole one may still be older ([going back](#going-back)).
4. A page release that fails its live checks goes back like any other.

Rules 1 (what is live) and 3 are asked of the server's `version.json` before the upload; a dry run asks the public site. A whole check takes
much longer than that question, so ask it before the check of a train: `git merge-base --is-ancestor <page.revision of the live version.json> HEAD`.

The live checks of every release open the Norway page and ask for the edition of the map that it names: the maps lie beside the releases and
are uploaded by hand, so a page could go out before its map. Such a release goes back.

**The server restarts** as with every release, a few seconds. Because both releases have one revision, the health of the old server and of the new
one read the same, and the old one answers for up to 2 s after the switch. So the live checks first wait, from the switch on, until it has gone (a 502, asked four times a
second, within 20 s), on the way back too.

**Proven so far (22 December 2026):** the test of this path, `tools/deploy-tests/page-release.ts` (a throwaway repository, a stand-in server on
this machine), passes on the Windows PC; it needs a `dist/` (`bun run dist`). From 28 to 29 December 2026 it could not run: it copied a list of folders
kept by hand, and the tool had come to load a model that was not on it. Now it copies every file of the program. It has not been run on the
Mac, and the first page was released this way on 22 December 2026, from the Windows PC.

## From a Windows PC (2026-12-22)

The page can be released from Windows with the same commands. What differs is in `tools/unix.ts`: `ssh` and the shell are those of Git for Windows.

**What the PC needs**, once, all of it outside the repository:

1. `work/tools/rsync/` in the main checkout's `apps/synergon`: `rsync.exe`, `msys-xxhash-0.dll` and `msys-popt-0.dll`, from the packages
   `rsync-3.5.2-1`, `libxxhash-0.8.4-1` and `popt-1.19-2` of `https://repo.msys2.org/msys/x86_64/`. Git for Windows has the other libraries.
   What this rsync asks of the server fits the gate's pattern for uploads.
2. `private/` in the main checkout's `apps/synergon`, copied from the Mac by the owner: without it a release is refused.
3. `work/live-dist/` there, copied from the Mac that made the live whole release, `deploy-receipt.json` included. One byte more or less and the
   page release is refused, so pack it without the Mac's own extra files (`COPYFILE_DISABLE=1 tar`).
4. The SSH alias `synergon-deploy` in `~/.ssh/config`, with a key that the server's deploy account knows and the host key of `deploy/known_hosts`.

**One login per command.** Windows' ssh cannot share a login. Ten logins within seconds once locked the server's port (step 4 above), so on
Windows the deploy starts its commands a minute apart, and a release takes about ten minutes. At 8 seconds apart the first page release (22 December 2026) broke off: the
server cut the fifth login, the upload, and its SSH port then answered this address no more, while the site went on. Nothing had been switched. The
server's exact limit is not known. A switch back after failed live checks does not wait.

**The models stay those of the live release.** Windows and a Mac differ in the last digit of their mathematics, so the same sources give another file:
22 of the 37 models of 22 December 2026, with the same parts and the same size, a few triangles more or fewer, and in the cooling water pump two parts that graze. A
model does not change for visitors because another computer built it. So a model whose sources are those of the live release is taken from the kept copy
(`work/live-dist`) byte for byte, its digest checked, and every other one is built here (`tools/live-models.ts`). Its sources are its own parameters, spec, code and textures,
every file of the generator and `shared/` that these use, and the version of Bun. The checks then look at the models that ship. The site's build and the release say in
one line how many are the live ones and name the others. When code of the generator that every model uses changes, all of them are built here, once, and are the live ones from
then on.

**Not checked on Windows**, each named by the whole check: the setup script of the Linux server (GitHub runs it at every push) and the older test of the
switch back. `bun tools/deploy-tests/page-release.ts` tests the switch back there, of a page and of a whole release, with the same cases: run it by hand
before a release that changes `tools/deploy.ts` or what it loads. Its last line says how many ways back it walked; `NOT TESTED` means it says nothing about them.

**An older server.** The page is checked with the live release's own server. One built before 22 December 2026 does not start on Windows, which refuses to
wait for a folder to be on the disk; the check passes over that one refusal (`tools/windows-flush.ts`), and what ships is not touched. The file can
go now: the live whole release has the repaired `server/durable.ts` since 23 December 2026.

**Set up on 22 December 2026:** all four on the PC. The kept `dist/` has the digest of its receipt and the live `version.json`, and the server answered the new
login with the live release.

**Proven on 23 December 2026:** the whole site and, after it, the Norway page were released from the PC in one night. How long each step took there:

| Step | Time |
|---|---|
| Whole check, with the PC to itself (`bun run check --run-on`) | 39 min |
| Dry run of the whole release | 4 s |
| Whole release: nine logins, upload, switch, live checks | 9 min |
| The page's own check (`bun run check --worlds`) | 35 s |
| Dry run of the page release | 34 s |
| Page release | 9.5 min |

What helps, learned that night:

- **One session holds the PC and the server.** Others say what they need and get their turn. A short check of another session beside a whole check or a recording spoils one of the two.
- **15 minutes without a login before a release**, from any computer: the Mac's releases go through the same server.
- **`bun run check` knows no `--help`:** any word it does not know is passed over and a check begins.
- **A browser of the checks reaches only this machine.** To look at the live site, open it with `Browser.launch({ outside: true })`.
- **Look at the live page after the release**, not only at the checks' answers: six visits near Halden, each with half a minute of driving, take a minute and a half.

The tests that end a tool or a
browser by a signal, and those that need a symbolic link, are left out on Windows; GitHub's Linux machine runs them. A check killed outright on Windows can leave a
browser or a server running. The documentation images are not drawn again there, because its graphics draw them a little differently.

## GitHub: quick checks only

Since 2026-11-28 ([D-62](../20-decisions/decision-log.md#d-62)) the workflow `.github/workflows/synergon.yml` at the house's root (until 2026-12-21 `.github/workflows/check.yml` of Synergon's own repository) runs `bun run build` and `bun run check --fast --run-on` (every row, every failure; since 2026-12-19) in `apps/synergon` on every push to any branch, `main` included, that changes what Synergon is made of (its folder, the packages it uses, the root files of the install); Leitbild's `ci.yml` leaves a change only in `apps/synergon` to it: types, tests, the model's checks, wiki lint and the name scan, without the headless-browser checks. Since 2026-12-25 it runs them in four parts side by side (`--part 1/4` to `4/4`), each on a machine of its own with a limit of 40 minutes, and a last job, `check`, that passes only when all four did: with 136 editions one machine no longer ended within 40 minutes. On `main` a newer push waits for the run under way instead of cancelling it. It has no environment, no secret and no key, and deploys nothing. Why: the runner has no GPU and draws WebGL in software, many times slower than a desktop; the live screen content check took 7 to 15 minutes there and failed on timing in a different step each run ([F-33](../60-lessons/failures-and-fixes.md)), while every release made from the development machine passed it in under a minute. The secret `SYNERGON_DEPLOY_SSH_KEY` in the GitHub environment `production` is no longer read by anything; the owner may delete it there and remove its public half from the server's deploy keys at the next admin run.

## Continuous deployment from GitHub (retired 2026-11-28)

What follows describes the retired workflow `.github/workflows/deploy.yml` (2026-11-23 to 2026-11-28), kept for the record.

1. **Trigger**: every push to `main`, or by hand from the repository's Actions tab. Runs never overlap
   (one deploy at a time) and a run that is already deploying is never cancelled.
2. **Runner**: GitHub's Ubuntu 24.04 machine; Bun 1.4.0; `bun install --frozen-lockfile`; Google Chrome
   from the runner image for the headless checks, with WebGL in software (SwiftShader).
3. **Check and build, without the key**: `bun run deploy --dry-run --no-images`, the same
   refusal rules as a manual deploy: every check, wiki lint, clean commit, build, wiki site, distribution
   with its own browser check (and the built server behind it).
4. **Key**: only then is `SYNERGON_DEPLOY_SSH_KEY` written to a file; the SSH settings pin the server's host key from
   `deploy/known_hosts`.
5. **Upload, switch and check**: `bun run deploy --prepared` (the route probe, upload, switch, the live
   checks including the server's health, automatic switch-back on failure); the key is removed in the next
   step, which runs whatever happened.
6. **Receipt**: `dist/deploy-receipt.json` is kept as a run artifact.

**Hardening** (security review, S9):

- Each action (`actions/checkout`, `oven-sh/setup-bun`, `actions/upload-artifact`) is pinned to the
  commit its tag pointed to on 2026-11-24, the tag kept as a comment, so a moved tag cannot change what
  runs next to the deploy key. The workflow file says how to update them.
- The job runs only for `refs/heads/main`, also when started by hand, in the GitHub environment
  `production`; the checkout keeps no credentials (`persist-credentials: false`).
- `setup-bun` downloads Bun without a pinned checksum, and this Bun builds the `server.js` that runs on
  the host, so the job stops unless `bun --revision` is `1.4.0+34cbb9a40` (the official 1.4.0 build; a
  weak check, not a checksum).
- **For the owner** (settings only the owner can change): the one secret the workflow reads is
  `SYNERGON_DEPLOY_SSH_KEY`, the private half of the key whose public half is on the server for the account
  `synergon-deploy`. Create it in the environment `production` (not as a repository secret), limited to the
  branch `main`, and protect `main`. The workflow writes the SSH alias `synergon-deploy` itself (host name
  `synergon.mightwork.ai`, the host key from `deploy/known_hosts`).

What the runner cannot do, and how it is handled:

- **No private files.** The photo cameras and the photographs never enter the repository. The
  projection self-test then uses its two synthetic cameras only, and the photo-comparison images are
  not regenerated (`--no-images`): the committed images are published. After changing the model,
  regenerate the images locally (`bun run render --set wiki`) and commit them, or they will show the
  old model.
- **No GPU.** The frame-rate check runs in software rendering and reports a warning, not a failure,
  below 55 frames per second; the real figure is the one measured on a development machine.

A manual deploy from a working copy (`bun run deploy`) goes through the same restricted account and gate
(*tested* on the earlier address on 2026-11-23: 14.8 s, every server command allowed by the gate, including the macOS rsync form).

The model file built on the runner is not byte-identical to one built on macOS (floating-point functions
differ slightly between platforms; each platform is deterministic on its own), so the live model's
SHA-256 is the runner's. The live check compares against the file that was uploaded.

**First runs.** The first two runs (commits `ac78fc6` and `d21bd59`) refused to deploy because a check
failed on the runner ([F-32](../60-lessons/failures-and-fixes.md#f-32)); nothing was uploaded. The third
(commit `66c7bbd`, 2026-11-23 22:34 UTC) passed every check on the runner and deployed release
`20261123T223434Z-66c7bbd` in 70.1 s: check 22 s (it is slower in software rendering), distribution
with its browser verification 28.6 s, upload and switch about 10 s, nine live checks passed. The gate's
log shows every server command of that run allowed, including GNU rsync's upload form.

## Production state

**Not live yet** (2026-11-25): the cutover to `synergon.mightwork.ai` is prepared and waits for the owner's approval.
What is decided and what will be true afterwards:

| Item | Value |
|---|---|
| Addresses | viewer <https://synergon.mightwork.ai/>, wiki <https://synergon.mightwork.ai/wiki/>, API `https://synergon.mightwork.ai/api/` |
| Host | the production host that already runs the owner's other sites (Caddy on ports 80 and 443); `synergon.mightwork.ai` resolves to it (checked 2026-11-25, the same address as `mightwork.ai`) |
| Account and folders | the account `synergon-deploy` and its restricted alias; `/srv/synergon` (releases), `/opt/synergon/runtime/bun`, `/var/lib/synergon` (the server's data); all created by the setup script |
| Site block | `deploy/synergon.caddy` as `/etc/caddy/managed-sites/synergon.caddy`; the certificate comes from Caddy by itself |
| The bare domain | `deploy/mightwork-apex.caddy`, installed by `setup-server.sh --retire-apex` after the first deploy: 404 for every address, no route left. The earlier address and its service, account and folders are removed in the cutover, after an archive of the old data is copied to the owner's laptop |
| First deployment | `bun run deploy` from the laptop once the setup has run; its receipt goes to `dist/deploy-receipt.json` |
| Time of a full deployment (measured on the earlier address) | 70 s from GitHub Actions (runner, software rendering); 15–25 s from the development machine, including check, build, documentation images, wiki build, distribution with its own browser verification, upload and live checks; a dry run takes about 17 s |
| Release history | see `ssh synergon-deploy 'ls -1 /srv/synergon/releases'`; the deploy keeps the newest 5 |

This table is filled in with the measured state after the cutover.

### Updating production

After a change to the model, the viewer or the wiki: commit, push it, run the whole `bun run check` once on that commit, then
`bun run deploy` ([the steps](#updating-production-after-a-change)). The script
refuses to deploy an uncommitted or failing tree, builds everything from the commit, uploads a new
release folder, switches `current` only after the upload, checks the live site and switches back
automatically if a check fails.
