---
name: making-components
description: >-
  Makes or changes a component of the library from published documents: a machine or piece of equipment (pump, valve,
  motor, breaker, battery, tank, heat exchanger) with its facts and their sources, shared with Leitbild, and in Synergon a
  3-D model that can be cut open and taken apart and, where it fits, a maintenance job, see and reach, and a small
  simulation. Use for "add a valve to the library", "model this pump", "its motor looks like a toy", "write the job for
  changing the seal", "that weight is wrong". Not for a real object known from photographs or measurements
  (modeling-3d-assets-from-references), and not for arranging scenes (operating-synergon).
---

# Making a component

A component is one machine, shown on one page, `/components/#<id>`. Its **facts** live in Leitbild, the app beside this one,
and are copied here. Its **shape**, **jobs** and **run** (a small simulation) are made here, in Synergon. The example is
`reactor-coolant-pump`. Open a file at the step that names it, not before.

- `<id>`: what the trade calls it, with hyphens (`vacuum-circuit-breaker`). No general word (`motor`), no name that
  `shared/plant-types/` has.
- `S`: your worktree of this repository. `L`: your worktree of Leitbild, whose checkout is `ChatGPT/Leitbild` beside this
  repository's main folder. Each on a branch of its own, `bun install` once; commit in small steps, never push.
- `work/<id>/` in S: scope, notes, reviews. Git ignores it.

**Always**

- Open engineering and training literature only. No name of a customer, project, place, app or maker in a search, a text, a file name or a
  picture. Only a source's link may hold one.
- A number is stated once. What nobody publishes is declared without a value: the page says "not known".
- The page, the checks and the server know no component by name. What yours lacks is added for all of them, or left out.
- A limit, check or range that stops you is not yours to change.
- Only on the owner's own word: a download, a purchase, a push to main, a release, a change in how a plant behaves.

## The nine steps

### 1. Scope (15 minutes)

Write `work/<id>/SCOPE.md`, half a page: which machine, its size and duty; who looks at it and what they should understand;
what is left out; which of these it gets:

| | Only if |
|---|---|
| Take apart | parts come out on site |
| Job | people open it, and a wrong order can hurt somebody, spoil it or open a boundary. One job, its order published |
| See and reach | a step of that job is out of easy sight or reach |
| Run | its state changes over time, somebody acts on it, **and** a published measurement exists to hold it against. A single curve is a fact, not a run |

Facts, a closed model, its connections and the page are always due.

### 2. Sources (45 minutes)

Good: makers' data sheets and manuals, safety and test reports, regulators' training manuals, papers. Nothing marked as licensed. Note
title, link, page, and whether you read the page or only a search result.

Needed from documents: the five to ten values people look up first, the outside size, the weight of whatever is lifted, one section
drawing. Not found in the time: stop and say so.

- Inner sizes: scale one published section by one factor (for a pump the cube root of the ratio of the flows).
- Masses: add up volumes, and hold the sum against a published total. A single mass stays uncertain by a third.
- Sources disagree: state both. For the value that matters most, take the one that fits a published measurement.

### 3. Facts, in L

**Open** `L/packages/components/GUIDE.md`, "Shared components", and `src/common/reactor-coolant-pump/component.toml` beside it.
**Write** `src/common/<id>/component.toml` there.

- Fix one set of values before anybody draws or computes.
- A part is what somebody lifts, replaces or looks at, or what the run colours. Bolts in groups, nothing finer. It states `function`,
  `material`, `mass` with `range` (of one piece; `count` says how many, `density` if not steel), `removable`, and `off-first`.
- `sources` lists `"[1] <title>, https://…, read"`, or `extract` if only a search result was seen. `read` means the pages you cite, not the whole document.
- `document`: taken over unchanged; its evidence begins `[1]` and gives the page. `decided`: chosen for this machine, with the
  sources and their spread beside it. `computed`: the sum is in the evidence. `assumed`: own judgement. Nothing is `measured`.
- Values that say one thing twice get a test: `tests/<id>.test.ts`.

**Done** when, in `L/packages/components`, `bun cli.ts check <id> --lib src/common` and `bun test` find nothing, a second agent has read the
key values again in the sources, and it is committed.

### 4. Copy to S

`bun tools/copy-library.ts L`, then commit. Never edit the copies, `shared/components` and `shared/plant-types`: change the
fact in L, commit, copy again. Where branches meet, merge Leitbild's first, then copy once more.

### 5. Block out

**Open** `wiki/40-method/asset-contract.md`, sections 1 to 6, and `assets/reactor-coolant-pump/spec/rig.toml`. **Write**

| File | Holds |
|---|---|
| `server/room-library.ts`, `editions` | one row, first of all: without it there is no picture, and checks that stay red hide real faults |
| `assets/<id>/component.toml` | `roles = ["equipment"]`; scenes offer it too |
| `assets/<id>/spec/rig.toml` | nodes, materials, `[ways]` |
| `assets/<id>/params/<group>.toml` | every size, one record each; none stands in code. One group is enough |
| `assets/<id>/src/<group>.ts` | a function for each node with a shape |

- Names tie them together. The root is `C_<id>`, the part `spool-piece` is the node `C_spool_piece`, the connection `seal-injection` is the
  place `D_seal_injection`, its z pointing out. Hyphens become underscores.
- A size that the component states too carries `fact = "<its name>"`: same number, same unit.
- A size read off a drawing unchanged is `document`. A scaled one is `assumed`, basis `cross_instance`, source and factor in
  the evidence (the pump's older records call these `document`).
- Draw all parts at once: plain closed solids, right size, right place. Then `[ways]`: straight moves, in the order the facts ask for.
  Taking it apart now finds what no picture shows, and corrects the facts too.

The loop, from here to the end:

```
bun run build --asset <id>            # 2 s
bun tools/solids.ts --asset <id>      # open edges, parts inside each other
bun tools/ways.ts --asset <id>        # what is in the way of what
bun run check --asset <id>            # this one alone, 30 s
bun tools/component-sheet.ts <id>     # look: work/renders/components/<id>.png
bun run serve                         # the page: http://127.0.0.1:4173/components/#<id>; start it again after a change
```

Every view has an address: `#<id>/<part>`, `?cut=-y`, `?apart=all`, `?job=<job>&step=<step>`, `?tab=run`. Open no browser window: photograph an address as
`picture()` in `tools/component-sheet.ts` does.

### 6. Shape, outside first, then inside

`c.kit` does boxes, cylinders, extrusions, lofts (`generator/README.md`, "Kit functions"). The rest, in `generator/`, refuses an open
edge:

| File | Use it for |
|---|---|
| `skin.ts` | turned parts with bolt holes and rounded corners, hexagon bolts, plates with holes or slots, hollow pipes, any free closed shape |
| `lattice.ts` | walls with openings: round and square housings, frames, pieces of a ring, lifting lugs, pipes that fit what they meet |
| `casting.ts` | a cast body with nozzles or feet growing out of it |
| `drum.ts` | a welded stand or skirt with openings |
| `blades.ts` | the blades of an impeller or diffuser |

Never import another asset's `src/`. **Three rules for looks:**

1. **Round things look round, and edges are broken.** About 80 points round a body of metres, 40 round a hand-sized part, 16 round a
   pipe. Inside too.
2. **Nothing ends in the air.** A pipe ends in a flange, a cable in a box, a machine stands on something.
3. **Materials tell the parts apart in the page's own light.** Cast, machined and painted differ in brightness, not only in colour.
   The pump's motor, all one pale blue, looked like a toy.

### 7. Job, run, openings: only what the scope has

**Job.** Open `jobs/reactor-coolant-pump/replace-shaft-seal.toml` and `wiki/50-implementation/component-page.md`, "A job". Write `jobs/<id>/<job>.toml`.

- The order is published. People and hours are our own: `basis` says so and compares the total with a published one.
- Name every bolt, tool and standing place. Where nobody reaches by hand, name the long tool. `note` says that nobody from the trade has read it.
- `bun tools/jobs.ts --asset <id>` finds nothing. Then somebody else plants 20 mistakes; `jobs/<id>/mistakes.test.ts` keeps those refused
  and those the check cannot see.

**Run.** Open `shared/simulation.ts` and `simulations/coolant-pump/`. Write `simulations/<name>/` and a row in `simulations/index.ts`.

- It follows a measurement it was not fitted to, its energy adds up, and it agrees with the facts.
- Many short calls of `go` add up to one long one; otherwise the clock stands still on a fast screen.
- What nobody knows better is a band. A message that asks for action stays. Here too somebody else plants mistakes.
- `joint: "J_<name>"` on a reading moves that joint of the spec (a stem, a truck); its unit converts to the joint's, its start lies within the joint's limits.
  `turns.parts` turn about the joint they hang on, otherwise about an upright axis.
- `speeds: [1, 60, 3600]` where 1, 10 and 60 do not fit; the first is the one it starts with.

**See and reach.** `[openings]` and `[work]` in the spec: the contract, section 5, "Openings and work". The job uses the answer.

Work in the open, `[work.<id>]`: `points = [[x, y, z], …]`, `stand = [x, y, z]` (on the floor, under the front of the body), `on = "floor"`, and `over = "C_<part>"` if
somebody reaches over it. It does not know whether something blocks the arm, and `over` may be touched: near live parts say that the real reach is shorter.

### 8. Two fresh reviewers, two rounds at most

Each gets the pictures, the facts and the page, never your reasons. Keep each report word for word: `work/<id>/reviews/<role>-<round>.md`.

- **Engineer:** recalculates five values and looks at the cut, the run and the job. What is wrong, what is missing, what could hurt somebody?
- **Designer:** what is it, without its name? Name eight parts. Which looks cheaper, this or the pump's stand and casing? If this, it goes
  back. (`bun tools/component-sheet.ts <id> reactor-coolant-pump/motor-stand reactor-coolant-pump/casing` puts them on one sheet, `all.png`.)

Each finds what the other cannot; for See and reach add an ergonomist. Faults after round two: a simpler exact rule, or leave it
out and say so.

### 9. Hand over

- After the last change look at every tab again, wide and narrow. A late style once broke every list of facts, unseen by the tests.
- Hand over the commits, the sheet, what is not known, both verdicts and two lines for `wiki/log.md`; a component has no wiki page. Who
  merges writes the log and runs `bun run wiki index`, `bun run wiki lint` and, once a batch, `bun run check` (15 to 20 minutes).
- Release on the owner's word: Leitbild, then copy, then Synergon. Say beforehand what users lose (with the pump: undo history, saved runs).

## The standard, and what blocks a merge

| Must be true | Who says so |
|---|---|
| Key values, outside size and the weight of what is lifted come from a document; every other number says how it is known | second agent |
| Each value has unit, class and evidence, each `document` its source | `bun test` in L |
| An amount has a range; values fit together; what is not public stands as not known | engineer |
| Solids are closed, and no part reaches 0.5 mm into another (not seen: overlaps inside one part; a model without `[ways]`) | check: solids |
| Every part is drawn and every connection placed; what comes out has a mass and a free way | check: kit tests, ways out |
| Drawn metal weighs what is stated (only where `mass` has a `range`); sizes with `fact` agree | check: kit tests |
| At most 150,000 triangles, 4 MB, 80 draw primitives (one for each material of a node) | check: budget |
| One cut explains how it works; the three rules for looks | designer |
| Job and run hold | check: job; `bun test ./jobs ./simulations` |
| Every view opens from its link | `bun tools/component-links-check.ts <id>`, 1 minute |

A red line blocks the merge; so does a finding that misleads a reader or could hurt somebody. "Could be better" does not.
