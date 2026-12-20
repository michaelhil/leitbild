---
title: Portable room projects
tldr: Create a local project, restore named scene versions, and transfer scenes and assessment inputs between installations; a package carries no components, and the receiving installation reads it with its own library.
status: living
updated: 2026-12-20
tags: [implementation, viewer, server, assets]
---

# Portable room projects

Open **Projects** on a local installation. **New project** creates a folder with its first empty scene. A folder such as `Customer/Operations/Phase 2` can sit inside another project. Choose a scene name to enter its live workspace. The workspace's project link returns to its scene list. **Add scene** offers an empty or furnished starting layout.

## Project record and recovery points

Edit **Project record** to save the entire `project.md`. Use headings for purpose, goals, requirements, issues, pipeline, chosen standards and predecessor projects as needed. Additional fields, Markdown and free-form notes travel verbatim. Assessment profile settings and frozen runs also travel when present.

**Named versions** saves a complete snapshot of one scene and its source revision, its lighting and its screen content included. Compare a snapshot with the current layout or another saved version of the same scene; the comparison lists what changed by path, in the scene's own form (since 2026-12-17: what the component package's `difference` finds changed, with its value before and after): `label` (the scene's name), `conditions/…` (daylight, screens' glow, lamps), `connections/<id>/…`, `parts/<id>/…` for every thing at any depth (its own fields, `is`, `label` and its settings `set`, without what stands in it and without its stored place), then what is told beside the scene, `design/…` and `runs/…` (for example `parts/room/set/ceiling/countX`, `parts/station-a/set/J_mon_height`, `parts/desk-a/x`). Places are room places, as `state` gives them: an asset reports its room `x`, `y` and `yaw`, so a moved workstation shows as its desk's and seat's places; a person reports `seat` (with `sit` in a task chair) or `stand` (room `x`, `y`, `heading`, with the aims inside either). A door or window reports its `offset` along its wall and its two ends in room coordinates, `a` and `b`, so a moved door shows there. Restore replaces that scene and starts a new undo interval. Subsequent edits can be undone. Other scenes and saved versions retain their state.

**Project settings** changes the title or moves the folder. The local data directory contains `projects/<folder>/project.json`, `project.md`, `scenes/` and `versions/`. Projects containing assessments also have `assessment.json`. The scene file holds the installation's single writable layout and undo history. Moving the complete folder keeps project and scene IDs. A receiving installation issues its own workspace handles.

## Transfer

Under **Export project**, **Download project package** saves the package. Since 2026-12-16 a package carries no components. It is `{format: "synergon-project/4", project}`: the project's record, each scene and named version exactly as it is stored, `arranged`, the scene in the one form of every program (`scene/1`, under its portable id; its things name their components and editions, never a build), and `told`, what is said about it (`version` its source revision, its design decisions, its apps' runs, and nothing else), and the saved assessment runs (`synergon-assessment/2`). Since 2026-12-17 (plan 2b) a package holds nothing an earlier release left beside a scene; packages of `/3`, which could, are refused as an earlier Synergon's: export the project again. The project itself is untouched. No model, build or release travels: the receiving installation draws every scene with its own library.

On a second local installation choose **Import project** and select the package. Before making a folder visible the importer checks the complete project: each scene and named version is read as a stored scene is (the form, its tree, the room's shape, the lighting), then with **this installation's library**, which takes out what it does not have, with what stands in it, exactly as a stored scene loses it ([workspaces, projects and scenes](workspaces-projects-scenes.md#housekeeping)); poses, seats and people's eyes are then checked. The reply names what went under `lost`, `[{scene, version?, what}]`, and the page then lists it, a line each ("Scene 1, named version Surveyed: …"), with **Open the project**; a scene that lost something opens at revision 1 with one history entry that says what went, and its page says it once. A scene that does not read refuses the import with the reason (`invalid_project`). A scene's lighting, screen content (which page or app view each flat screen shows), design decisions, trays and cables travel with it; lighting outside its limits is refused with the reason. A scene field this installation does not know is refused as coming from a newer Synergon (`newer_format`): update the receiving installation. A package of another format, or an earlier one with dependencies, is refused (`invalid_project` or `unsupported_format`): export it again from a current installation. An identical project re-import opens its existing copy (`status: unchanged`). If the ID already belongs to divergent content, **Import as separate copy** creates a fresh project and workspace handles (`status: copied`; otherwise `imported`). Source scene IDs remain valid for its named versions and assessment runs. A saved run keeps its report; replayed on the receiving installation it is computed again with its library, and `same` says whether the findings are those it was saved with. A package that a release of `scene-3` exported is refused when it holds a person: every person in it states a `style`, a setting that is none any more ([the data folders](deployment.md#the-data-folders)).

For a second installation on the same machine, start a server with `bun run serve --port 4174 --data <empty-directory>`, import a package, reopen the scene and make a new edit. Public installations expose room workspaces only. The local project directory and its contents are outside the public asset bundle.

## Agent interfaces

Read `GET /api/projects/commands` for argument schemas. Send `POST /api/projects/command` with a JSON body `{"id":"project.list","args":{}}`, a JSON content type and the `X-Synergon: 1` header. Local MCP clients can connect to `/api/projects/mcp` and inspect `tools/list`. Open the returned workspace ID at its [room command interface](room-layout.md) to edit or measure a scene.

```sh
bun run rig project.list
bun run rig project.create '{"name":"Operations study","folder":"Operations/Phase 2"}'
bun run rig project.open '{"project":"<project UUID>"}'
bun run rig project.save '{"project":"<project UUID>","scene":"<scene UUID>","name":"Surveyed"}'
bun run rig project.export '{"project":"<project UUID>","file":"study.synergon.json"}'
bun run rig project.import '{"file":"study.synergon.json"}' --server http://127.0.0.1:4174
```

CLI file paths refer to the machine running the CLI. An exported package has format `synergon-project/4` (one of an earlier format is refused and says so: export it again); a project folder's `project.json` names its own, `synergon-project/2`. Workspace handles, command histories, camera preferences and session codes stay on the originating installation.
