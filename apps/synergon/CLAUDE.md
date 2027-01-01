# Synergon — instructions for AI agents

The wiki is the single source of truth for this project. Start there:

1. `wiki/00-overview/summary.md` — what this is and where it stands.
2. `wiki/index.md` — every page with a one-line summary (generated: `bun run wiki index`).
3. `wiki/60-lessons/lessons-learned.md` — read before changing how assets are built.
4. `wiki/40-method/asset-contract.md` — the contract every asset must satisfy.

To build or change a 3D asset, use the Agent Skill `modeling-3d-assets-from-references`
(`.claude/skills/`) and the agent definitions in `.claude/agents/`.

## Commands

```
bun install                  # the only install step
bun run build                # parameters + sources -> assets/rig-b/build/rig-b.glb + manifest
bun run check                # every check, stops at the first failure (--run-on: all), about 30 min; at most once per release
bun run check --short        # the fixed short check of every commit on a branch, 6 to 7 min; --asset <id> adds that asset's row
bun run check --walks        # once after each release: links, moves, driving and model checks of every component, about 25 min
bun run render --set sheet   # contact sheet (also: ortho, ids, groups, matched, focus, wiki)
bun run serve                # viewer and API at http://127.0.0.1:4173/
bun run wiki index|lint|build
bun run deploy --dry-run     # after `bun run check` on the clean commit; then `bun run deploy --prepared` (deployment.md)
```

**When to check and release: read "Checking and releasing" in `../../AGENTS.md`** (owner, 22 December 2026). It replaces the rule
that the whole check passes before every push to main. Every commit on a branch, and so every push to main, needs
`bun run check --short` (with `--asset <id>` for each further asset it changes), or `bun run check --worlds` when it touches only
the world's folders below. The whole `bun run check` runs at most once per release, and never to prove a fix to a test, a script,
a log line or a document. `--short` is one fixed list of rows, never chosen from the changed files (wiki/40-method/checks.md).
The deploy still asks for a whole check and runs none of its own: it ships the clean commit whose receipt of
a whole `bun run check` matches its files, its `dist/`, Bun and Chrome.

A commit on a branch that touches only `worlds/norway`, `packages/ground`, the street engine (`packages/street` of the house) or `shared/pose.ts` needs `bun run check --worlds` (owner, 19 December 2026): the type check, the shared, ground, Norway and worlds tests, every asset's component.toml against the component package, the banned-names scan and the worlds' page, about 1.5 minutes. It is a partial run: its receipt never counts for a release. `--short` runs all of it too.

Synergon lives in Leitbild's repository as `apps/synergon` (one home, 21 December 2026). A change to a package Synergon uses
(`../../packages/components`, `../../packages/street`, `../../packages/map`, `../../packages/sea`, `../../packages/view`) or to a root file of the install needs both short checks: this one and
Leitbild's `bun run check:short` at the root. Leitbild's own checks, receipt and release leave this folder to this one.

## Rules that are easy to break

- Numbers live in `assets/<asset>/params/*.toml` with class, range and evidence; never in source code.
- No brand, client or customer names from the source photographs anywhere in the repository,
  including image pixels and file names. `bun run check` scans for them.
- `private/` (unmasked photos, cameras, planning archive) and `work/` (agent working files) are
  never committed. Published photographs are the masked copies under `wiki/img/photos/`.
- General code (server, shared, viewer) finds an asset by its roles (`assets/library.toml`, each asset's
  `component.toml`), never by its name, and never decides what a thing is from its part names; only the editions table in
  `server/room-library.ts` names assets, and `server/room-library.test.ts` fails on an asset name anywhere else (a fixed
  instance id spelled like an asset goes in `INSTANCE_IDS` in `server/room-model.ts`).
- A real thing Leitbild uses too (so far the coolant pump with its motor and seal package, and the emergency ambulance) is described once, in Leitbild's component package:
  `packages/components/src/common` of the house (`../../packages/components` from here). Both apps read it there; change a fact there, with what uses it.
- Scenes and sessions follow the contract both sites answer (Leitbild wiki `world/scenes-and-sessions.md`; here
  `wiki/50-implementation/scenes-and-sessions.md`, and the agents' version in `viewer/room-guide.txt`, served as `/llms.txt`):
  a scene changes only with its `Edit-Token`; work and tests go in sessions. A change to the requests changes all three.
- After finishing a piece of work: update the wiki pages it affects, append to `wiki/log.md`,
  run `bun run wiki index`, `bun run wiki lint` and `bun run check --short` (or `--worlds`) before the commit.
