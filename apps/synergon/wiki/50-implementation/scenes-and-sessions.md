---
title: Scenes and sessions
tldr: A scene is one file under an id with an edit token; a session is one playing copy of one version of it. Synergon and Leitbild answer the same requests at the same paths (the contract in the Leitbild wiki). Workspaces, projects, named versions and transfers are gone; scene-5 replaces scene-4.
status: living
updated: 2026-12-24
tags: [implementation, server, viewer, scenes, sessions]
---

# Scenes and sessions

## TL;DR

- **Three words**: a **scene** (one file, with an id and an edit token), a **component**, and a **session** (one playing copy of one version of a scene). Nothing else groups scenes: workspaces, projects, named versions, export and import are gone (21 December 2026).
- **The contract** both sites answer is the page `world/scenes-and-sessions.md` of the Leitbild wiki (frozen at its commit 432e565f): the requests, the refusals, the addresses, how long things last. Synergon's guide for agents (`/llms.txt`, `viewer/room-guide.txt`) gives the requests in the same words; `server/scene-links.test.ts` has one test per row and code.
- **Addresses**: `/?scene=<S>` starts a fresh session and puts `&session=<R>` in the address; `/?scene=<S>&session=<R>` joins that session; `/?scene=<S>#edit=<T>` opens the scene itself with its token.
- **The example**: on an empty store the server makes the furnished control room as a scene with a token, printed once in the log, and names it in `GET /api/health` under `examples`. Every visitor's first session is made from it; the demo is a session of it.
- **A new scene is written from scratch**: `POST /api/scenes {}`, then a first send of a record the agent writes from the brief (the guide's "Write a scene" shows the shape: a room, a door, a workstation with a seated person, `told.notes`), or a room alone that a session builds on by commands and `PUT {"session": R}` keeps. The example, or another scene, is an offer to the person; `{"from": S}` makes a copy only when the person asks, to go on from their own scene, or after a lost token. `server/agent-docs-drift.test.ts` sends the guide's skeleton to a new scene (200).
- **Edits**: a command that changes a scene with a token needs `Edit-Token`, through `/command` and `/mcp` alike; a session has no token, so every command works there. A visitor's edit of the example is refused (403 `edit_token`) and leaves it unchanged.

## In the viewer

- **Page addresses.** `/` is the homepage. `/?scene=S` starts a session of S once the tab is visible, and the address becomes `/?scene=S&session=R`; `/?scene=S&session=R` joins that session. A session that has lapsed gives a fresh one, with "That session had ended; this is a fresh one." A scene this site does not hold is forwarded to the other site (`otherSite` of `GET /api/health`, leitbild.app) when that site has it. When that site says it has no such scene either, the page says "There is no such scene." and the scene leaves My scenes; when that site gives no answer about it (it is down, or answers anything else), the page says "The other site could not be reached." and the scene stays in My scenes. A scene nothing has been sent to says "Nothing has been sent to this scene yet."
- **The edit link.** `/?scene=S#edit=T` opens the scene itself. The page takes the token out of the address bar and keeps it in the tab (`sessionStorage`), so a reload keeps editing; every write sends it as `Edit-Token`. A refusal (403 `edit_token`) says that the change was not kept and offers the scene link for a session of one's own. The server never receives the fragment.
- **My scenes** replaces the Workspace › Project › Scene menus: the scenes this browser opened, each a link to the session it last showed (at most 12). In the editor its trigger reads the name and version (and "editing" at the edit link), and the menu copies the scene link.
- **Open demo** is the scene link of the example. Each click gives a fresh session, so the example never changes; it opens in the lighting view.
- **Read**: beside the revision, a link to the text of the scene or session the page shows, in a tab of its own.
- **Simulation › Join** takes the id of a Leitbild session (`scene-` and a uuid) and shows it on the screens ([live screen content](live-screen-content.md#simulations)). Each simulation that runs shows its own session's id, for another room to join.

## The requests (summary)

| Request | Answer |
|---|---|
| `POST /api/scenes {}` | 201 `{scene, editToken, view, edit}`; only the token is stored until the first send |
| `POST /api/scenes {"from": S}` | 201, the other scene's record at version 0, `arranged.from = {scene, version}` |
| `GET /api/scenes/<S>` | the record as stored, never the token; `Access-Control-Allow-Origin: *` |
| `GET /api/scenes/<S>/text?view=full\|briefing`, `/versions/<n>/text`, `/sessions/<R>/text` | the record as people read it (`packages/components` `sceneText` with `server/scene-words.ts`), `text/markdown`, `no-store`, `Access-Control-Allow-Origin: *`; 400 for another `view`, else the refusals of the read it reads. The public server lets another site's page make these GETs (`server/room-public.ts`) |
| `PUT /api/scenes/<S>` with `Edit-Token` | the command `scene.write`: every check at once; 200 `{scene, version, changes}`, `changes` = `{came, gone, other}`, each a list of paths (`packages/components` `changed.ts`; empty when nothing changed), 409 `version`, 422 `faults` (`error.details.faults`), 422 `other_site` (`error.details.site` = `https://leitbild.app`: `otherSite` of `server/live-apps.json`, which `SYNERGON_OTHER_SITE` replaces on a local installation) |
| `PUT /api/scenes/<S> {"session": R}` | the session's record becomes the scene's next version; the same answer |
| `POST /api/scenes/<S>/sessions {version?, paused?, session?}` | 201 `{scene, session, from, door, view}`; a named session that exists is joined (200). `paused` changes nothing: nothing plays in a room |
| `GET /api/scenes/<S>/sessions/<R>`, `/versions`, `/versions/<n>`, `GET /api/scenes?author=` | read a session, list and read versions, list scenes by `told.notes.author` |

Every POST and PUT needs `X-Synergon: 1` (403 `header`). A refusal is `{ok: false, error: {code, message, hint, details?}}`. `GET /api/scenes/<id>/meta` gives `{id, name, version, liveConnections, from?, lost?}`.

## Storage

One store for both installations, `<data>/scene-5/` (`server/scene-store.ts`, [the data folders](deployment.md#the-data-folders)):

| File | Holds |
|---|---|
| `scenes/<id>.json` | `{token?, record?}`: a scene's token in the file's head, then its record as stored (`arranged`, `told`, undo history); a session has no token |
| `versions/<id>/<n>.json` | every version a scene with a token was stored at |
| `assessments/<id>.json` | the scene's saved assessment runs |
| `examples.json` | the id of the example |

The store keeps an index in memory of every file (token, `from`, author, label, version, time), so an unknown id never makes the server walk the disk. `scene-4` (workspaces and projects) stays on disk untouched; nothing reads it.

**Undo history.** A scene file holds the scene and its undo entries: at most 200, and at most 512 KB of them, but always the newest 20 (`HISTORY_BYTES`, `HISTORY_KEEP` in `server/room-model.ts`). Ordinary edits keep all 200. A cabling edit stores the whole cabling block, so a scene of the demo's size keeps about 80 of those. When entries are dropped, `historyStart` moves with them; without it a scene does not open. Each entry says `at`, when the server stored it (UTC), and `release`, the revision of the server that did; the store writes both (`SceneStore.save`), and nothing but `history.list` and the page's Activity list reads them. An older entry has neither: not recorded. Earlier releases open what this one stores.

**Damaged or newer files.** One file that cannot be read never stops the server or its neighbours. An edition or a scene file that is damaged or of a newer kind is left as it is on the disk, written to the log once and counted (a scene answers 422, so that nobody makes a new one under its id): `GET /api/health` has the counts under `library.skipped` and `store.skipped` (numbers only, no names; on the public site `store.skipped` says yes or no per kind). After a start the public server also opens every stored scene once, slowly, and reports `store.selfCheck` (`unreadable`; `loses`: the library of this release would take something from a stored file, so the deploy goes back before anybody's change writes it; `done`; how many scenes it read is shown only by a local server; on the public site `unreadable` and `loses` are each a yes or no). An edition that the running release ships is put right from the release (`library.repaired`).

<a id="housekeeping"></a>

<a id="releases"></a>

**Releases: every build frozen** (`server/room-releases.ts`). Each build of an edition is frozen as a release of the shared package (`packages/components/src/release.ts`): what the asset's `component.toml` and the build's lifted view say, the types it reaches, the model's checksum, each property's unit, the release format (`components-release/1`; the known formats are one list in the package, and a release of any of them verifies), and which build it is (`build`). Its id is the release id: the asset alone for its first edition (`rig-b`), the asset and the edition after that (`wall-display@3`); its digest is of all of that. The local library makes the releases when it builds; `bun run dist` ships them in `server/room-releases.json`, which a release folder must have (`[]` when it ships none). There is one release store, Synergon's own: `<archive>/releases/<digest>.json`, each file verified when the server starts. A shipped release whose file differs is written again whole (a temporary file, then renamed; one left by a stopped write is removed); any other file that does not verify is left out and counted under `library.releases.skipped`. A release goes with its build: when housekeeping deletes a build, the releases keyed by it go too (never a shipped one). The library holds the builds of today alone, one of each edition it ships: none is kept for an older scene or a saved run.

**One reader of components** (`server/scene-answers.ts`). What a scene is checked with and brought to today with is the shared package's answers of one library, read by its one reader: the common components (room, wall, person …) and every release this installation has, each a component under its release id as it was frozen; Synergon's plugin adds a lamp and what its screens show to every release with a model, owns the scene's light, and says what is wrong with a thing's settings taken together. A library the package finds an error in is refused whole, so that no scene loses a thing to a library read wrong.

**A scene names releases, and is seen with the library of today** (since 16 December 2026; `server/scene-today.ts`). The store keeps each scene and version in the one form of every program: `arranged`, what is arranged (every thing by its id, each naming the release it is: `sit-stand-desk` for the sit-stand desk's first edition, `sit-stand-desk@2` for its second, each a component of its own; never a build), and `told`, what is said beside it (the revision, design decisions, the runs its screens show). One writer in `server/scene-store.ts` writes every scene file and version (create, send, session, command); a file of any other form is refused as of an unsupported format.

Every read of a scene, version or saved run's scene follows the library of today, by the shared package's `today`: placement, ID, explicit adjustments, people with their aims, screen content and cables stay. What the scene holds of an asset (adjustments, the members people look at or touch, screens with content, cable ends) passes through a release's earlier names (`was`). An adjustment beyond a new limit is set to the limit, by Synergon's own rule for edits (`fitPose`, a ball joint's angles about its neutral). **What a component no longer has goes out of the scene, that one thing and nothing beside it, and is said**: the adjustment, the aim, the picture on that screen, the cable; a thing of a release this installation has no build of goes with all that stands in it (another edition of the same asset is another release, and never stands in for it); a person whose package lacks their posture, tone or a body control gets the package's own.

**Reading writes nothing.** The scene is seen so at once; its page says once in each browser what went ("Components in this scene were updated. … Trace shows the details."; `/meta` gives `lost`: the version and a line each); and its next change writes it. **When the library of today changes a scene its undo history is cleared**: it has one new revision whose history is the one entry that says when and what went (`history.list` `cleared: {version, at, lost?, note}`, the note saying that the undo history was cleared), and Undo answers that there is nothing to undo, with the note. A scene the library does not change keeps its history. What a part holds (its screens' content, its lamp, its adjustments) is its own setting: it goes with the part and comes back with the part's undo, and no new part takes an id the undo history still names. A new part takes its release's build of today, whatever build the pin given names. Swapping a part's release takes the part out and puts the other one in its place; undoing the swap puts the one before back, at the end of the scene's list (as undoing a removal does). Because the look at the start finds a loss first (`store.selfCheck.loses`) and the deploy goes back on it, the owner decides before a loss is written ([deployment](deployment.md)).

**Housekeeping, at the start and once a day** (`server/housekeeping.ts`). A session nobody had open and nothing changed for 7 days is deleted (`LIMITS.sessionUnusedDays`); a scene and its versions are kept. When the public store reaches its scene limit (5,000, `LIMITS.scenesMax`), the least recently written session nobody has open is deleted first (an opening or closing of a stream does not count as a write). A page hidden for 10 minutes closes its stream (`LET_GO_HIDDEN_MS`, `viewer/src/live-connection.ts`), so its session counts as nobody's; seen again, it opens the stream again. At the start, when the library has installed what this release ships, every build this release does not ship goes, with its releases. It writes no stored scene. An archive outside the data folder (a test's, a tool's) is left alone. Locally the same happens at the start of `bun run serve`. `GET /api/health` says what was deleted under `store.house`: `{deleted, stopped?}` (`stopped`: `disk` on a full disk, else `error`; the next start tries again).

**The public health gives no count that grows with what the site holds.** What could not be read and what the look found are yes or no there (`store.skipped.*`, `selfCheck.unreadable` and `loses`): a lost build or a release store that fails would make any of them as large as the store; a local server gives the numbers. The only numbers the public health gives of the store and the library are those of the builds and releases (`store.house.deleted`, `library.*`). It hides counts, not timing: how long the check at the start takes grows with the store.

| What | What happens to it |
|---|---|
| An adjustment, aim, picture on a screen or cable that finds nothing on today's build (no name and no earlier name) | goes, that alone; a line in the scene's history (`cleared.lost`); the scene's page says it once in each browser (`/meta` gives `lost`) |
| A thing of a release this installation has no build of | goes with what stands in it, said the same way |
| A setting beyond a new limit | set to the limit |
| Undo history | cleared when the library of today changes the scene, with a note that says so; kept when nothing changes |
| Saved assessments | keep their report; their scene names releases; a replay computes the report again with today's library and says whether the findings are the same (`same`) |
| An older pin in a command (`parts.add`, `parts.swap`, `workstation.add`) | means that release's build of today; a command takes a release id too (`sit-stand-desk`, `wall-display@3`) |

The store is `scene-5` ([the data folders](deployment.md#the-data-folders)).

**One server per data folder.** A server takes a lock on its data folder (`in-use.sqlite`, an empty file) and a second process on the same folder is refused, with the number of the first. The system frees the lock when the process ends, also after a kill. A restart waits up to 5 s for the server before it.

## The live channel and the public limits

`GET /api/scenes/{id}/live` is a stream of server-sent events (`server/live-stream.ts`, `server/room-api.ts`):

| Event | When | Data |
|---|---|---|
| `viewer` | first | `{"viewer"}`: the stream's private token for its [screen reports](live-screen-content.md) |
| `snapshot` | at once, then after every change | the scene as `GET /api/scenes/{id}` gives it, `{arranged, told}`, and `undoable`: whether Undo has something to take back. `id` is the scene's revision (`told.version`). A send and live lighting come this way too |
| `end` | public site: before the server ends a stream that was given 512 KB | `{"resume"}`: a token, also the event's `id` as `end.<token>` |
| (comment) | after 15 s without an event | `: heartbeat` |

The stream sets `retry: 2000`, and `retry: 8000` as its last words when the server stops, so that a browser's own reconnect comes back after the restart.

**A page of an older release.** Only the live release is on the server, so the files an old page may still want to load are gone. The first event of a stream (`viewer`) says the site's release. A page that reconnects to another one loads itself again: at once when its tab is hidden, else it says "Synergon has been updated" with *Reload this page*. It does not reload in front of somebody, because the live screens begin anew with the page. A local installation has no release number and says nothing.

**Every open checks the release.** Since 2026-12-03 a released page (homepage and scene page) names its own release (`<meta name="synergon-release">`, written by `tools/room-dist.ts`) and compares it with the server's (`/api/health`, never cached) before the app starts (`viewer/release-entry.js`). An older page, such as one the browser kept when it restored a tab, loads itself again; a page shown again from the browser's memory (back, forward) is compared too. Once per release and tab, so that page and server differing while a deploy switches does not loop; without an answer within 2 s the app starts. What may come from the browser's cache after that cannot be old: scripts and stylesheets have the release's tag or their content's hash in their address, library files their digest, and a scene's data is never cached (`no-store`). Not covered: the wiki's pages (asked for anew at every ordinary visit, `no-cache`) and the texture transcoder `/libs/basis/`, whose address has no tag and which changes only with three.js.

**Compression.** With `Accept-Encoding: gzip` (every browser) the stream is one gzip file, flushed after every event, and each event is compressed once for all viewers with the event before as its dictionary: about 135 bytes for a moved desk in the example instead of 13,111. Chrome, Firefox and WebKit received all events within 16 ms (2026-12-02). Caddy passes it on at once, as any `text/event-stream`.

**The place of an ended stream.** A stream that the server ended keeps its place in the limits for up to 45 s, because bytes given to a client that does not read stay in the kernel's memory ([host check H14](server-and-host-setup.md#host-check-h14-live-streams-that-do-not-read)). A client that connects again with `?resume=<token>` has read everything, and the place is free at once. A browser's own reconnect sends the same token by itself, as `Last-Event-ID`. A token counts once.

| Public limit (`server/limits.ts`) | Number |
|---|---|
| Edits | 60 a minute per visitor, 10 a second per network block, 50 a second in all |
| Posted commands that only read (state, discover, measure.\*, content.list, layer.list, assessment.check and the like, by command or MCP) | 300 a minute per visitor, 60 a second in all; never counted as edits |
| `person.report`, counted in people | 120 a minute per visitor, 960 in all |
| Any post | 60 a second per block, 200 in all |
| Every request but library files | 600 a minute per visitor |
| Library files (`/api/library/`) | 2,400 a minute per visitor, 7,200 per block (opening the example for the first time asks for about 120) |
| Making a scene (`POST /api/scenes`; a session start is not counted) | 10 an hour per visitor, 30 per block, 200 a day in all |
| Live streams | 6 per visitor, 12 per block, 150 in all |

The library's files are compressed once per content, not per edition, and at most 48 MB of them are kept in memory.

## Gone

On 21 December 2026, with scene links: workspaces, projects and the hierarchy menus; named versions, comparisons and restores;
export and import of project packages (`synergon-project/4`) and the portable id; `link.for` and the `/workspaces/{id}` links;
`demo.open` (the demo is a session of the example); the shared example's `content_not_here`; the 26-letter join code of a
Leitbild run (a screen now shows a Leitbild session, worked out from the room's own id and the source's key, [live screen
content](live-screen-content.md)); the routes `/api/workspaces*` and `/api/projects*`. Git has them. Earlier: the single-station
workspaces (2026-11-27) and the addresses `/api/room` and `/workspaces/room`.

## Related

- [How to work with Synergon through an AI agent](../80-reference/agent-how-to.md)
- [Remote commands](../80-reference/remote-commands.md): the full agent interface.
- [Room layout](room-layout.md): the scene editor.
- The contract: `world/scenes-and-sessions.md` in the Leitbild wiki.
