---
title: Workspaces, projects and scenes
tldr: Synergon is organised as Workspace → Project → Scene on both installations. A scene is the live layout (room, placed assets, people seated or standing, undo history) and opens at /workspaces/{scene}. One folder-based store holds everything; the older single-station product and the separate room store are retired.
status: living
updated: 2026-12-17
tags: [implementation, server, viewer, workspaces, projects, scenes]
---

# Workspaces, projects and scenes

## TL;DR

- **Workspace → Project → Scene.** A workspace holds projects; a project holds scenes plus its record, named versions and saved assessments; a scene is what you see and edit.
- **A scene** is a room (walls, doors, windows), or several side by side sharing walls ([several rooms](room-layout.md#several-rooms)), zero or more placed assets and any number of people (up to 8), each seated at a station, seated in a task chair or standing on the floor ([several people](several-people.md)), with its own revision and undo. Inside a scene, **Show one asset** views one asset on its own; that changes only the view.
- **Links name the scene only**: `/workspaces/{scene}`. The API is `/api/scenes/{scene}/…`. The same paths work locally and on the public site.
- **New users start in one click**: **Open demo** on the homepage always opens a freshly reset, furnished demo scene. Your own scenes are in the breadcrumb at the top, with a **Play** button that opens the selected one.
- **Retired**: the single-station workspaces of the public site, the `/api/room` and `/workspaces/room` prefixes and the separate room database.

## The model

| Level | Holds | Created with | Default name |
|---|---|---|---|
| Workspace | projects | `workspace.create` (also makes a first project and scene) | My workspace, then Workspace 2 … |
| Project | scenes, project record, named versions, saved assessments | `project.create` (also makes a first scene) | My project, then Project 2 … |
| Scene | room, placed assets, people (seated or standing), lighting, what its screens show, undo history | `project.scene` | Scene 1, Scene 2 … |

Scenes made from the menus start as an empty room. Only the demo scene is the furnished example (two operator stations with an operator each, an operator desk with two people standing at it, a freestanding display and a wall display); it opens in the lighting view with the built-in pictures on its screens, and the panel's *Simulation* section puts a Leitbild scenario or Fieldwork's yard on them ([live screen content](live-screen-content.md#simulations)). Names may repeat; agents act by ID and ask when a name matches more than one item.

## In the viewer

- **Homepage**: **Open demo** opens the demo scene, reset to the furnished default every time. The bar at the top is a breadcrumb of three menus, **Workspaces ▾ › Projects ▾ › Scenes ▾**, filled in with your last scene when you have one, followed by an **Open** button (a play symbol) that appears once a scene is selected and opens it. Choosing a scene in its menu opens it directly; a single project is chosen for you. **Wiki** is at the right.
- **Editor**: the panel's top line shows `Workspace ▾ Project ▾ Scene ▾` and then the view's scope ([room layout](room-layout.md)). Each menu lists its items, marks the current one, and ends with **New …** and **Rename …**; the project menu adds **Project details…** on a local installation. In a demo scene, and on the public site in a scene of the shared workspace (*Shared*, its examples), the project menu is hidden: those projects are not the visitor's to choose, and the line keeps to three menus (the owner, 2026-12-08). A visitor's own projects are in a workspace of their own.
- **New …** asks only for a name, filled in with the next default; Enter accepts.
- `/workspaces/` reopens the last scene this browser opened; without one it offers **Open demo**. Nothing is ever created by merely loading a page, so crawlers create nothing.
- On the public site a one-time note in a visitor's own scene says: "This is your scene. Changes save automatically. Anyone with the link can open it." A demo scene says each time: "This demo resets each time you open it from the homepage. Your changes here are not kept."

## The demo

Each browser has its own demo scene (`demo.open`), kept in a workspace "Demo" that no list shows. Opening the demo from the homepage resets that scene to the furnished default (a new revision with an empty undo history) and opens it, so a demo always starts fresh and one visitor never resets another's. The demo workspace never lists its scenes, so no visitor can find another's demo. Only making a browser's first demo scene counts against the creation limit, and nothing else is made there: a project or a scene for the demo workspace is refused (`not_here`). A demo scene starts with its built-in pictures (also after a reset) and opens in the lighting view; a visitor starts simulations there ([live screen content](live-screen-content.md#simulations)).

## On the public site

The public site is an open sandbox without sign-in. The **Workspaces** menu lists the shared workspace and the workspaces this browser created or opened (kept in the browser). Any other workspace opens only from its link. Creation is rate-limited per visitor, per network block and in total. The store itself asks before it makes a scene, so the limit counts through every door (command and MCP). A scene holds at most 300 placed assets and 1 MB, its undo history not counted. The other limits are in [the live channel and the public limits](#the-live-channel-and-the-public-limits). Project files, named versions, comparisons, restores and transfers (export and import) work only on a local installation; the public server refuses them. Every scene of the shared workspace (the shared example) refuses live screen content edits (`content_not_here`), so no visitor can make every other visitor start a scenario; on the public site only YouTube and Vimeo pages are allowed on screens ([live screen content](live-screen-content.md#security-rules)).

## Storage

One store for both installations: the project folders of [portable room projects](portable-projects.md), under `<data>/scene-3/projects/` ([the data folders](deployment.md#the-data-folders)). `workspaces.json` in that folder lists the workspaces; each `project.json` names its workspace. On the public server the in-memory index of projects is authoritative, so an unknown ID never makes the server walk the store.

**Undo history.** A scene file holds the scene and its undo entries: at most 200, and at most 512 KB of them, but always the newest 20 (`HISTORY_BYTES`, `HISTORY_KEEP` in `server/room-model.ts`). Ordinary edits keep all 200. A cabling edit stores the whole cabling block, so a scene of the demo's size keeps about 80 of those. When entries are dropped, `historyStart` moves with them; without it a scene does not open. Earlier releases open what this one stores.

**Damaged or newer files.** One file that cannot be read never stops the server or its neighbours. An edition, a project, a scene or `workspaces.json` that is damaged or of a newer kind is left as it is on the disk, left out, written to the log once and counted: `GET /api/health` has the counts under `library.skipped` and `store.skipped` (numbers only, no names; on the public site `store.skipped` says yes or no per kind). After a start the public server also opens every stored scene and named version once, slowly, and reports `store.selfCheck` (`unreadable`; `loses`: the library of this release would take something from a stored file, so the deploy goes back before anybody's change writes it; `done`; how many scenes and versions it read is shown only by a local server; on the public site `unreadable` and `loses` are each a yes or no). An edition that the running release ships is put right from the release (`library.repaired`). A package export still refuses a project with an unreadable scene, so that no copy is incomplete in silence. A damaged `workspaces.json` is kept as `workspaces.json.damaged-<time>` with the next change; a workspace whose name was lost opens from its link as "Workspace".

<a id="housekeeping"></a>

<a id="releases"></a>

**Releases: every build frozen** (`server/room-releases.ts`). Each build of an edition is frozen as a release of the shared package (`shared/components/src/release.ts`): what the asset's `component.toml` and the build's lifted view say, the types it reaches, the model's checksum, each property's unit, the release format (`components-release/1`; the known formats are one list in the package, and a release of any of them verifies), and which build it is (`build`). Its id is the release id: the asset alone for its first edition (`rig-b`), the asset and the edition after that (`wall-display@3`); its digest is of all of that. The local library makes the releases when it builds; `bun run dist` ships them in `server/room-releases.json`, which a release folder must have (`[]` when it ships none). There is one release store, Synergon's own: `<archive>/releases/<digest>.json`, each file verified when the server starts. A shipped release whose file differs is written again whole (a temporary file, then renamed; one left by a stopped write is removed); any other file that does not verify is left out and counted under `library.releases.skipped`. A release goes with its build: when housekeeping deletes a build, the releases keyed by it go too (never a shipped one). The library holds the builds of today alone, one of each edition it ships: none is kept for an older scene, a saved run or a package.

**One reader of components** (`server/scene-answers.ts`). What a scene is checked with and brought to today with is the shared package's answers of one library, read by its one reader: the common components (room, wall, person …) and every release this installation has, each a component under its release id as it was frozen; Synergon's plugin adds a lamp and what its screens show to every release with a model, owns the scene's light, and says what is wrong with a thing's settings taken together. A library the package finds an error in is refused whole, so that no scene loses a thing to a library read wrong.

**A scene names releases, and is seen with the library of today** (since 16 December 2026; `server/scene-today.ts`). The store keeps each scene and named version in the one form of every program: `arranged`, what is arranged (every thing by its id, each naming the release it is: `desk` for the desk's first edition, `desk@2` for its second, each a component of its own; never a build), and `told`, what is said beside it (the revision, design decisions, the runs its screens show). A named version's file is `{id, name, arranged, told}`. One writer in `server/project-store.ts` writes every scene file and named version (save, demo, create, import, restore); a file of any other form is refused as of an unsupported format.

Every read of a scene, named version, saved run's scene or imported package follows the library of today, by the shared package's `today`: placement, ID, explicit adjustments, people with their aims, screen content and cables stay. What the scene holds of an asset (adjustments, the members people look at or touch, screens with content, cable ends) passes through a release's earlier names (`was`). An adjustment beyond a new limit is set to the limit, by Synergon's own rule for edits (`fitPose`, a ball joint's angles about its neutral). **What a component no longer has goes out of the scene, that one thing and nothing beside it, and is said**: the adjustment, the aim, the picture on that screen, the cable; a thing of a release this installation has no build of goes with all that stands in it (another edition of the same asset is another release, and never stands in for it); a person whose package lacks their posture, tone or a body control gets the package's own.

**Reading writes nothing.** The scene is seen so at once; its page says once in each browser what went ("Components in this scene were updated. … Trace shows the details."; `/meta` gives `lost`: the version and a line each); and its next change writes it. **When the library of today changes a scene its undo history is cleared**: it has one new revision whose history is the one entry that says when and what went (`history.list` `cleared: {version, at, lost?, note}`, the note saying that the undo history was cleared), and Undo answers that there is nothing to undo, with the note. A scene the library does not change keeps its history. What a part holds (its screens' content, its lamp, its adjustments) is its own setting: it goes with the part and comes back with the part's undo, and no new part takes an id the undo history still names. A new part takes its release's build of today, whatever build the pin given names. Swapping a part's release takes the part out and puts the other one in its place; undoing the swap puts the one before back, at the end of the scene's list (as undoing a removal does). Because the look at the start finds a loss first (`store.selfCheck.loses`) and the deploy goes back on it, the owner decides before a loss is written ([deployment](deployment.md)).

**Housekeeping, once, at the start** (`server/housekeeping.ts`): no old builds on the server. When the library has installed what this release ships, the start of the scene API removes the half-made folder a stopped import or new project left (`.project-stage-*`), then every build this release does not ship, with its releases. It writes no stored scene. An archive outside the data folder (a test's, a tool's) is left alone. Locally the same happens at the start of `bun run serve`: the builds of `<data>/scene-3/library-archive` that the working copy no longer builds go. `GET /api/health` says what was deleted under `store.house`: `{deleted, stopped?}` (`stopped`: `disk` on a full disk, else `error`; the next start tries again).

**The public health gives no count that grows with what the site holds.** What could not be read and what the look found are yes or no there (`store.skipped.*`, `selfCheck.unreadable` and `loses`, `store.converted.lost`): a lost build or a release store that fails would make any of them as large as the store; a local server gives the numbers. The only numbers the public health gives of the store and the library are those of the builds and releases (`store.house.deleted`, `library.*`). It hides counts, not timing: how long the check at the start takes grows with the store.

| What | What happens to it |
|---|---|
| An adjustment, aim, picture on a screen or cable that finds nothing on today's build (no name and no earlier name) | goes, that alone; a line in the scene's history (`cleared.lost`); the scene's page says it once in each browser (`/meta` gives `lost`) |
| A thing of a release this installation has no build of | goes with what stands in it, said the same way |
| A setting beyond a new limit | set to the limit |
| Undo history | cleared when the library of today changes the scene, with a note that says so; kept when nothing changes |
| Saved assessments | keep their report; their scene names releases; a replay computes the report again with today's library and says whether the findings are the same (`same`) |
| Exported packages | carry no components; an import is read with the receiving library, and its reply says what went (`lost`) |
| An older pin in a command (`parts.add`, `parts.swap`, `workstation.add`) | means that release's build of today; a command takes a release id too (`desk`, `wall-display@3`) |

The store is `scene-3`, made at the first start of plan 2b's release from `scene-2`, which it never writes ([the data folders](deployment.md#the-data-folders)).

**One server per data folder.** A server takes a lock on its data folder (`in-use.sqlite`, an empty file) and a second process on the same folder is refused, with the number of the first. The system frees the lock when the process ends, also after a kill. A restart waits up to 5 s for the server before it.

## The live channel and the public limits

`GET /api/scenes/{id}/live` is a stream of server-sent events (`server/live-stream.ts`, `server/room-api.ts`):

| Event | When | Data |
|---|---|---|
| `viewer` | first | `{"viewer"}`: the stream's private token for its [screen reports](live-screen-content.md) |
| `snapshot` | at once, then after every change | the scene as `GET /api/scenes/{id}/state` gives it, `{arranged, told}`, and `undoable`: whether Undo has something to take back. `id` is the scene's revision (`told.version`). A rename, live lighting and a demo reset come this way too |
| `end` | public site: before the server ends a stream that was given 512 KB | `{"resume"}`: a token, also the event's `id` as `end.<token>` |
| (comment) | after 15 s without an event | `: heartbeat` |

The stream sets `retry: 2000`, and `retry: 8000` as its last words when the server stops, so that a browser's own reconnect comes back after the restart.

**A page of an older release.** Only the live release is on the server, so the files an old page may still want to load are gone. The first event of a stream (`viewer`) says the site's release. A page that reconnects to another one loads itself again: at once when its tab is hidden, else it says "Synergon has been updated" with *Reload this page*. It does not reload in front of somebody, because the live screens begin anew with the page. A local installation has no release number and says nothing.

**Every open checks the release.** Since 2026-12-03 a released page (homepage, scene and project pages) names its own release (`<meta name="synergon-release">`, written by `tools/room-dist.ts`) and compares it with the server's (`/api/health`, never cached) before the app starts (`viewer/release-entry.js`). An older page, such as one the browser kept when it restored a tab, loads itself again; a page shown again from the browser's memory (back, forward) is compared too. Once per release and tab, so that page and server differing while a deploy switches does not loop; without an answer within 2 s the app starts. What may come from the browser's cache after that cannot be old: scripts and stylesheets have the release's tag or their content's hash in their address, library files their digest, and a scene's data is never cached (`no-store`). Not covered: the wiki's pages (asked for anew at every ordinary visit, `no-cache`) and the texture transcoder `/libs/basis/`, whose address has no tag and which changes only with three.js.

**Compression.** With `Accept-Encoding: gzip` (every browser) the stream is one gzip file, flushed after every event, and each event is compressed once for all viewers with the event before as its dictionary: about 135 bytes for a moved desk in the demo instead of 13,111. Chrome, Firefox and WebKit received all events within 16 ms (2026-12-02). Caddy passes it on at once, as any `text/event-stream`.

**The place of an ended stream.** A stream that the server ended keeps its place in the limits for up to 45 s, because bytes given to a client that does not read stay in the kernel's memory ([host check H14](server-and-host-setup.md#host-check-h14-live-streams-that-do-not-read)). A client that connects again with `?resume=<token>` has read everything, and the place is free at once. A browser's own reconnect sends the same token by itself, as `Last-Event-ID`. A token counts once.

| Public limit (`server/limits.ts`) | Number |
|---|---|
| Edits | 60 a minute per visitor, 10 a second per network block, 50 a second in all |
| Posted commands that only read (state, discover, measure.\*, content.list, layer.list, assessment.check and the like, by command or MCP) | 300 a minute per visitor, 60 a second in all; never counted as edits |
| `person.report`, counted in people | 120 a minute per visitor, 960 in all |
| Any post | 60 a second per block, 200 in all |
| Every request but library files | 600 a minute per visitor |
| Library files (`/api/library/`) | 2,400 a minute per visitor, 7,200 per block (opening the demo for the first time asks for about 120) |
| Making a workspace, project, scene or demo | 10 an hour per visitor, 30 per block, 200 a day in all |
| Live streams | 6 per visitor, 12 per block, 150 in all |

The library's files are compressed once per content, not per edition, and at most 48 MB of them are kept in memory.

## Gone

The single-station workspaces (one rig per workspace, with a viewer, an API and a guide of their own) were the first product; the
public site stopped serving them on 2026-11-27 and their code was deleted on 2026-12-02 (git has it). Their data on the server's
disk was left as it was. The addresses `/api/room`, `/workspaces/room` and links of that form are gone too.

## Links

One address for any of the three: `/workspaces/{id}`, where the id is a workspace, project or scene id, on the installation's own
origin (local and public). A scene id opens that scene at once; for any other id the page asks the server (`link.for`, a read;
also allowed on the public site) which scene it opens and goes there: a project opens its most recently changed scene;
a workspace opens its most recently changed project's most recently changed scene ("changed" is the stored scene file's time; ties
go to the first by name). An unknown id gets a plain page saying the link is not valid, with a link to the homepage. The
breadcrumb then shows where the person is. Each breadcrumb menu has "Copy link to this workspace / project / scene" (it says "Link
copied", or shows the address in a selectable field when the clipboard is refused); the demo workspace has none, as every browser
has its own. For agents: `link.for {id}` returns `{url, kind, name, opens}`, and `bun run rig link <id> [--server URL]` prints it.
The web servers already serve the viewer page for every `/workspaces/*` address, so links need no server configuration.

## Deferred

Keeping a copy of the demo as a scene of one's own; duplicating and deleting scenes, projects and workspaces; removing unused sandbox workspaces after a while; a phone layout with a drill-down sheet; an asset editor.

## Related

- [How to work with Synergon through an AI agent](../80-reference/agent-how-to.md)
- [Remote commands](../80-reference/remote-commands.md): the full agent interface.
- [Room layout](room-layout.md): the scene editor.
- [Portable room projects](portable-projects.md): project record, versions and transfer.
