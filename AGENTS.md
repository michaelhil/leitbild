# Leitbild Platform Agent Instructions

These rules apply across the repository. Module-local `AGENTS.md` files may add stricter domain rules but may not weaken these platform boundaries.

- The Leitbild Host is the only public product entry point, except World's scene requests `/api/scenes`, and the sole owner of Workspace identity, display metadata, and core Module provisioning state.
- A Module owns its domain state and behavior. The Host must not own Rooms, Agents, prepared scenes, scenes, plugin configuration, projections, or runtime-private state.
- Modules communicate through `packages/contracts`; they never import another Module's implementation.
- The contracts package contains identifiers and validated wire schemas, not shared business logic, persistence services, runtime implementations, or UI components.
- Every Workspace provisions the World and Agents core Modules. Rooms and messaging are internal Agents domains, not another Module. Do not add Experiences, user-controlled Module installation, or alternate Workspace compositions.
- Agents discover Resources and Capabilities at runtime. Do not persist Module-specific resource ids or bindings in Agent configuration.
- A Binding is allowed only for continuous system behavior that must persist without an Agent choosing on every action.
- Plugins belong to exactly one Module. Do not create a universal plugin runtime.
- Plugin descriptors declare provenance and contribution identities; exact callable operations belong to the owning Module's Capability Registry. Do not derive vague plugin capabilities from contribution kinds.
- The Host launches Module Definitions only through their published Capabilities; the Host's scene page starts a session through World's scene requests. Do not add a separate Host-owned demo catalog or hidden cross-Module launch logic.
- Definitions, Resources, and Capabilities are the common orchestration model. Modules own Definition schemas and compilation, Resource state, Capability handlers, and ongoing automation. A Module may hand the expansion of library types in its Definitions to the shared component library package (`packages/components`); the Module still owns its schema, its compilation and the expanded result.
- Reusable composition fragments belong to one Module. Do not add a universal fragment runtime, arbitrary inheritance, merge-patch language, or cross-Module fragment. The one exception is the shared component library in `packages/components`: one base per type, a use states only its differences, and the owning Module expands it when a Revision is published, so stored Revisions stay self-contained. The package is a pure model and reader with no Module state, runtime or app types. Synergon reads the same folder, so a change to it changes both sites. Its earlier names (`was`) and `follow` (an explicit conversion between releases that counts what it changed) are the one named exception to the rule below against aliases and migrations; a Module uses them only with the owner's word.
- Workspace identity is carried in canonical URL paths; a scene or session link carries no Workspace: sessions live in the reserved one. Cookies must not select or override a Workspace.
- Expensive Module runtimes remain lazy even though all core Modules are provisioned for every Workspace.
- Use Bun 1.4.0 and TypeScript. Prefer functional modules, factory functions, explicit ports, and validated boundaries.
- The owner-authorized offline Process Plant numerical kernel in `apps/world/native/process-plant` is a narrow Rust/native exception. Bun owns its admission/provenance tooling. It is not registered or installed as the live LD-01 runtime; construction remains separately gated.
- Do not add silent fallbacks, mocks in production, compatibility behavior, API versions, migrations, aliases, or legacy parsing. The wiki Archive's reference procedures are served to people as reference documents, marked as not written for this plant; they are content, not a runtime compatibility layer.
- Commit each logical phase separately.
- Before every commit on a branch: `bun run check:short`, with the slow test files of what you touched named after it (`scripts/slow-tests.json` lists them; it leaves them out). It is an ordinary job, about two minutes.
- `bun run validate` is the whole check: every type check, bundle and test file, of the commit, in a clean copy, with the machine to itself. "Checking and releasing" below says when it is run. It leaves a receipt for exactly those files, on that machine, and a deploy ships only files that have one and tests nothing again. In place of that receipt a release may stand on GitHub's passed run on `main`: of the same code, when nothing has run on it here, and only with a wiki that has already passed a whole check here.
- Two leave-outs, with the owner's yes of 27 December 2026, and no others: the whole check leaves out the frozen plant's test files while nothing they stand on has changed since a whole check on that machine ran them (`scripts/frozen.ts`; `--all` runs them), and Synergon's leaves out the model checks of components a release does not change (`apps/synergon/tools/walked.ts`; all of them after the release, `bun run check --walks`). Each run says what it left out and why, its receipt names it, and the release says it again.
- A test that holds the clock to a limit stands in `READS_THE_CLOCK` (`scripts/validate.ts`): everything else runs side by side.

## The scenario model (while the move runs)

The owner ordered on 27 December 2026 that the product be rebuilt on the scenario model. Its words are component, scenario, engine, session, agent and view, with action and role. The model, its data forms, the guide for AI agents and the steps of the move are in the wiki under `model/`. Read `model/index.md` before you change how the system is built.

- Until the move has landed, the rules above describe the old code, and they hold for work on that code. They do not hold in the move's folders: `packages/scenario`, `apps/world/src/session-server`, `apps/world/src/engines`, `apps/world/src/scenarios`, `apps/world/src/views`, `apps/leitbild/src/letting-in` and the assistant's `session-tools`. There the model's statements and forms hold, and its words.
- Add nothing to what the move replaces: no new plugin, Module, Capability, Resource type, Definition kind, Binding or field of the scene form. What an engine computes, components, assets and Synergon's pages go on as before.
- The old code is not mended, renamed or bridged for the move. It runs untouched until the landing that removes it, with its tests. No backward compatibility: stored scenes and sessions of today are not brought over. No adapter is kept for a test, and old and new never answer the same request.
- No old code imports the move's folders, and the move's folders import no old code except the laws an engine computes (`packages/sea`, `packages/street`, `packages/map`, a plant's solver) and pure drawing functions (`bun run check:boundaries`).
- One session lands the move. Teams hand it checked commits. `scripts/check-boundaries.ts`, `scripts/old-words.test.ts`, `scripts/slow-tests.json` and the lists in `scripts/validate.ts` are its files while the move runs.
- The sessions of the plants and of the railways move their own engines, by the recipe in the wiki's `model/transition.md`, when the engine's face in `packages/scenario` is fixed.

## Synergon (`apps/synergon`)

- Synergon is a site of its own (synergon.mightwork.ai), not a Module of the Host. Its instructions, skills and agents are in `apps/synergon/CLAUDE.md` and `apps/synergon/.claude/`; start an agent that works on it in that folder.
- It has its own whole check (`bun run check` there), receipt and release (`bun run deploy` there). Leitbild's checks, receipt and release leave the folder to it (`scripts/own-check.ts`).
- It may use `packages/components`, `packages/street`, `packages/map`, `packages/sea` and `packages/view`, never another app, and no app uses it (`bun run check:boundaries`). A change to those packages or to a root file of the install needs both short checks: `bun run check:short` here and `bun run check --short` in `apps/synergon`.
- Its `private/` and `work/` are never committed; no file under any `private/` folder may be tracked.

## Leitfaden (`apps/leitfaden`)

- Leitfaden plays films and tutorials at leitfaden.mightwork.ai, each under its own link. It is a site of its own, not a Module of the Host: one page
  and plain files, no server program. It imports nothing of any other app or package, and none imports it (`bun run check:boundaries`).
- Its instructions are in `apps/leitfaden/README.md`; its check (`bun run check`) and its release (`bun run release`) are its own, and Leitbild's leave
  the folder to it (`scripts/own-check.ts`). Films and pieces are not in the repository.

## Checking and releasing

The owner's rules of 22 December 2026, for Leitbild and Synergon. They replace the rule that a whole check passes before every push to `main`. The whole check is `bun run validate` here and `bun run check` in `apps/synergon`.

- The way of a change: a branch, the short check, a look at the changed page, the owner's yes, `main`, the release. The long checks are GitHub's work, after a release or at night; what fails there goes on a list and is fixed in the next batch.
- Only these stop a release: lost data, a security hole, a broken main path, a wrong answer shown to users. Everything else goes on the list.
- One whole check per release at most, while the release tools still ask for its receipt. First look whether one has already passed on these files.
- If it fails, run only the failed files again, once, alone. If they pass, note it and go on. A second whole run needs the owner's yes: offer "release with the named failure" or "wait".
- Never run a whole check to prove a fix to a test, a script, a log line or a document. Run that file.
- Release when it is reasonable: a finished improvement goes out without waiting for a day or for other changes. There is no limit on the number
  of releases (owner, 22 December 2026).
- Never raise a test's time limit without reading the error.
- Never start a whole check beside other heavy work, and never stop one to add a line.
- Work on test tools is a task of its own, never part of a feature's release.
- After 30 minutes without progress towards live, tell the owner in two sentences.

## Releasing Leitbild from a Windows PC

- The commands are the same: `bun run validate`, `bun run deploy -- --dry-run`, `bun run deploy -- --yes`. Run them in Git Bash, with Bun 1.4.0 first in `PATH`. Git for Windows supplies `ssh`, `tar` and the shell; WSL is not used.
- A receipt counts on the machine that made it, so a release from the PC needs a whole check on the PC. The run and its receipt name every test that cannot run on Windows (`NOT_ON_WINDOWS` in `scripts/validate.ts`, `skipIf(process.platform === 'win32')` in a test file); add one only with its reason.
- The server is reached by the SSH alias `samsinn` with a key of the PC's own. A release logs in twice, once before the build and once after it: the server cuts off a machine that logs in many times in a row, so nothing else logs in meanwhile.
- `pgrep` is missing there. In PowerShell: `Get-CimInstance Win32_Process | Where-Object CommandLine -match 'bun.*scripts[/\\]deploy\.ts'`.

## Concurrent agents

- Several coding sessions and their subagents work in this repository concurrently and commit as the same Git user. Mark authorship with a `Co-Authored-By` trailer.
- Each commit, a join too, names its session's line of work beside that trailer: `Session: railways` (small letters, digits, hyphens; no id, path or person). Where the owner said yes to it, only when: `Owner-yes: 2026-12-31 09:03 UTC`, never their words or name. The short check ends with `bun scripts/commit-names.ts`, which refuses commits without a name that are not on `origin/main` yet; run it by itself for a commit made since. One already on `main` gets its name from a later commit (`Session-of: <full hash> <name>`); a release says which lack one and goes on.
- Each session or subagent develops in its own worktree on its own branch and lands on `main` only by fast-forward with checked commits. Expect `main` to advance with other sessions' commits; never revert or rewrite them. In a shared worktree commit explicit paths only; never use `git add -A`, `git commit -a`, `stash`, `reset --hard` or `clean`.
- Keep edits to shared files minimal and name them in the commit message: `bun.lock`, any `package.json`, `NOTICE.md`, `AGENTS.md` files, `apps/world/src/plugins/process-plant/capabilities.ts`, `apps/world/vite.config.ts`, `apps/leitbild/deploy/**`.
- Only a session that validated a commit deploys it; subagents never push or deploy. Announce a deploy to other live sessions first, and do not deploy while another session's evaluation probe runs on production.
- The deployer builds, starts once and packages a temporary checkout of the exact committed code with its selected wiki publication, and refuses a pair of code and wiki that `bun run validate` has not passed on. Use clean code and wiki checkouts so the chosen inputs are explicit.
- Before deploying: no other deploy may be running (`pgrep -f '^\S*bun\S* .*scripts/deploy\.ts'`), and production `DEPLOYMENT.json` must report `dirty: false` with a `baseCommit` that is an ancestor of the deployed commit, so a deploy never reverts another session's live work. Deploy from a clean worktree with `LEITBILD_KNOWLEDGE_REPOSITORY` pointing at a clean checkout of the wiki's committed `HEAD`.
