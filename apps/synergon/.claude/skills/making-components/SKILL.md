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

A component is one machine, shown on one page, `/components/#<id>`. Its **facts** live in Leitbild's component package
(`../../packages/components` from here, at the root of the house; both apps read it there). Its **shape**, **jobs** and **run** (a small simulation) are made here, in Synergon. The page shows each
component as a **card**, built from its facts and its model. The example is `reactor-coolant-pump`. Open a file at the step that
names it, not before. How the tools behave where they do not say so is in `traps.md`, beside this file, by step.

- `<id>`: what the trade calls it, with hyphens (`medium-voltage-breaker`). No general word (`motor`), no name that
  Leitbild's plant simulation has (`H/apps/world/src/plugins/process-plant/library`).
- **One machine, one component.** Its motor and its seals are parts inside it (the rule: `H/packages/components/GUIDE.md`, "Shared components").
- `H`: your worktree of the house, the repository both apps live in (main checkout `ChatGPT/Leitbild`): Synergon is
  `H/apps/synergon`, the facts are in `H/packages/components`. On a branch of its own, `bun install` once at its root; commit in
  small steps, never push.
- `work/<id>/` in `H/apps/synergon`: scope, notes, reviews, your page server's data. Git ignores it.

**Always**

- Open engineering and training literature only. No name of a customer, project, place, app or maker in a search, a text, a source's
  title, a comment, a file name or a picture. Only a source's link may hold one.
- A number is stated once. What nobody publishes is declared without a value: the page says "not known".
- **Nothing of ours sounds published.** Cite a page only for what you read on that page. An own figure, or another maker's, says so where
  the reader sees it (label, step text), not only in the evidence, and is not written with a precision that reads as procedure.
- The page, the checks and the server know no component by name. What yours lacks is added for all of them, or left out.
- A limit, check or range that stops you is not yours to change. Two fix rounds on one thing: a simpler exact rule, or leave it
  out and say so.
- Only on the owner's own word: a download, a purchase, a release, a change in how a Leitbild plant behaves.

**House style**, for every text a reader sees on a card, in a job and in a run

- **Sources.** A source is cited as `[n]` of the component's own `sources` list, with "page 4" or "pages 4 to 6". A job and a run say whose
  list it is: "[7] in the sources of the valve, pages 9 and 10". No web address, author or title outside that list.
- **Units** are written as the page writes them for a value (`packages/bar/words.ts`): m², m³, kg/m³, N·m, W/(m²·K), °C; "t" from 2,000 kg;
  a comma between thousands ("20,400"). In a value's `unit` the package's plain spelling stays (`m3`, `N.m`, `K`): the page turns it.
- **People in a job** come from one list: fitter, electrician, operator, engineer, inspector, rigger, crane driver, welder, instrument
  technician, chemistry technician, radiation protection technician, shift supervisor, leader of the work, and a watch named by what it
  watches (fire watch, rescue watch). A person is "they".
- **A job's `basis`** is three sentences, in these words: "Published: … ([n], pages …)." "Ours, and read in no source: …." "A plant has its
  own written steps for all of it." Its `note` says "No <maintenance planner, operator> has read this job yet." and, in one sentence, what a
  step needs that the model does not draw.
- **Spelling** is British. "pressurizer" and "pressurized water reactor" are the two fixed names of the trade.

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

Facts, a closed model, its connections and the page are always due. Given a fact sheet instead of steps 1 and 2, start at step 3.

### 2. Sources (45 minutes)

Good: makers' data sheets and manuals, safety and test reports, regulators' training manuals, papers. Nothing marked as licensed. Note
title, link, page, and whether you read the page or only a search result.

Needed from documents: the five to ten values people look up first, the outside size, the weight of whatever is lifted, one section
drawing. Not found in the time: stop and say so.

- Inner sizes: scale one published section by one factor (for a pump the cube root of the ratio of the flows).
- Masses: add up volumes, and hold the sum against a published total. A single mass stays uncertain by a third.
- Sources disagree: state both. For the value that matters most, take the one that fits a published measurement.

### 3. Facts, in H/packages/components

**Open** `H/packages/components/GUIDE.md` (value forms in its first sections, then "Shared components"),
`src/common/machine-part/component.toml` (what a part may state) and `src/common/reactor-coolant-pump/component.toml`.
**Write** `src/common/<id>/component.toml`. Run the fact reader, `bun cli.ts check <id> --lib src/common` in `H/packages/components`,
from the first lines on, and first on any fact sheet you are given.

- Settle one set of values before anybody draws or computes. A value is a number, a space and a unit of `src/units.toml` or the
  library's `[units]`: `"60 s"`, `"3 count"`, `"568 K"` (there is no `C`).
- A part is what somebody lifts, replaces or looks at, or what the run colours. Bolts in groups, nothing finer. It states `function`,
  `material`, `mass` with `range` (of one piece; `count` says how many), `removable`, and `off-first`.
- The drawing is weighed against `mass`: drawn volume times `density`, 7,850 kg/m³ where none is stated. A part of two materials,
  hollow, or holding a fluid states the mean density of what is drawn. Weigh again part by part once it is drawn.
- `removable = true` needs a way out in the model, `false` forbids one; `off-first` follows the order of `[ways]`. What comes off in
  pieces, or in two directions, is two parts. A component used as a part (the pump's motor) states its own `off-first` and `before-lifting`.
- **Write the job's sentences here.** A job can only make true what these lists ask for: a part's `before-lifting` and
  `before-refitting`; the whole's `before-running`, and `over-before-running`, in order, whose last sentence is the lock that keeps it
  from running; and any list a job step `needs` (`before-racking`). A sentence stands in one list only, in the words the job will say.
  A part whose removal leaves something dangerous open states `leaves-open = true`.
- `sources` lists `"[1] <title>, https://…, read"`, or `extract` if only a search result was seen. `read` means the pages you cite.
- `document`: taken over unchanged; its evidence begins `[1]` and gives the page. `decided`: chosen for this machine, with the
  sources and their spread beside it. `computed`: the sum is in the evidence. `assumed`: own judgement. Nothing is `measured`.
- Values that say one thing twice get a test: `tests/<id>.test.ts`.

**Done** when the fact reader and `bun test` find nothing, a second agent has read the key values again in the sources, and it is committed.

### 4. Commit the facts

Synergon reads the facts where they are: there is no copy. Commit them on your branch before the shape that uses them, or with it.
When merging, keep every row of `editions` in `server/room-library.ts` from both sides.

### 5. Block out

**Open** `wiki/40-method/asset-contract.md`, section 5 (the spec) and section 7 (materials), and
`assets/reactor-coolant-pump/spec/rig.toml`. **Write**

| File | Holds |
|---|---|
| `server/room-library.ts`, `editions` | one row, first of all: without it there is no picture, and checks that stay red hide real faults |
| `assets/<id>/component.toml` | `roles = ["equipment"]`; scenes offer it too |
| `assets/<id>/spec/rig.toml` | nodes, materials, `D_floor`, `[ways]`, `[work]` |
| `assets/<id>/params/<group>.toml` | every size, angle and count, one record each. One group is enough |
| `assets/<id>/src/<group>.ts` | a function for each node with a shape, with no number in it |

- Names tie them together. The root is `C_<id>`, the part `spool-piece` is the node `C_spool_piece`, the connection `seal-injection` is the
  place `D_seal_injection`, its z pointing out. Hyphens become underscores.
- A size that the component states too carries `fact = "<its name>"`: same number, same unit.
- A size read off a drawing unchanged is `document`. A scaled one is `assumed`, basis `cross_instance`, source and factor in the evidence.
- **Place the origin for the cut.** The page cuts through the origin when it lies 20 to 80 % along the cut, otherwise through the
  middle; the picture sheet cuts along `-y`. Place the origin and turn X and Y so that this cut shows how the machine works.
  `D_floor` is the floor it stands on, even below the origin. What it stands on but is not (a pipe run) is tagged `surroundings`.
- **Joints.** A node under a joint is drawn in the joint's frame (under a turning joint, at minus its pivot). The neutral pose is the one
  in which the ways out are free. A joint that another moves (a shutter pushed up by a truck) `follows` it; a follower follows no follower.
- **Budget.** No instancing: a point costs about 24 bytes and every crease splits points, so 4 MB binds long before 150,000 triangles.
  A draw primitive is one material of one node: plan nodes and materials from the start.
- Draw all parts at once: plain closed solids, right size, right place. Then `[ways]`: straight moves, in the order the facts ask for.
  Taking it apart now finds what no picture shows, and corrects the facts too.
- **Ways are straight.** What swings, tilts, rolls or unscrews is shown by the straight move once it is free; the job's text says the
  rest. `with` carries siblings along, and their mass counts in the lift. A laid-down part stays in the way of every later move: lay it
  where nothing passes. Parts also go back in: bores get play from the start.

The loop, from here to the end (on a shared machine a build takes up to a minute, the part check up to six):

```
bun run build --asset <id>
bun tools/solids.ts --asset <id>               # open edges, parts inside each other
bun tools/ways.ts --asset <id>                 # what is in the way of what
bun tools/clearance.ts --asset <id> --gap "<ids>:<ids>" --pose J_x:val   # one gap at one pose; the full sweep is slow
bun run check --asset <id>                     # the part check: this one alone
bun tools/component-sheet.ts <id> <id>/<part>  # the picture sheet, work/renders/components/<id>.png; <part> is the close-up
bun tools/component-sheet.ts <id> --jobs       # also every step of its jobs, one sheet a job
bun run serve --port <free> --data work/<id>/data   # the page; start it again after a change
```

Tests load the whole library and take minutes on a loaded machine: run one that timed out alone, with a longer limit, before you call it
a fault. Every view has an address (`wiki/50-implementation/component-page.md`, "Links"): `#<id>/<part>`, `?cut=-y,0.3`, `?apart=all`,
`?job=<job>&step=<step>`, `?reach=<work>`, `?tab=run`, `?person=yes` (a model over 2.5 m has one anyway). Open no browser window:
photograph an address as `picture()` in `tools/component-sheet.ts` does. Look at every tab and every step while you build, not only at the
end: tests do not see a view that hides the part it is about. Where something stands before a part, give the part's node in the spec a
side to be seen from (`from = [degrees round, degrees up]`); its job steps take it too. A part laid down far away is lost in its step's picture, which shows
both places: lay a small part near where it was.

### 6. Shape, outside first, then inside

`c.kit` does boxes, cylinders, extrusions, lofts (`generator/README.md`, "Kit functions"). The rest, in `generator/`, refuses an open
edge:

| File | Use it for |
|---|---|
| `skin.ts` | turned parts with bolt holes and rounded corners, hexagon bolts, plates with holes (`pierced`), boxes with pockets (`carved`), hollow pipes, any free closed shape |
| `lattice.ts` | walls with openings: round and square housings, frames, pieces of a ring, lifting lugs, pipes that fit what they meet |
| `field.ts` | a cast or welded body with cavities, bosses and fillets, as distances joined and cut (`join`, `cut`, `solidOf`); heavy for thin walls |
| `casting.ts` | a turned cast body with nozzles or feet growing out of it |
| `drum.ts` | a welded stand or skirt with openings |
| `blades.ts` | the blades of an impeller or diffuser |
| `machine-dress.ts` | what makes a machine look built: pipe flanges, a frame of hollow sections with its bolts, a motor's feet, ribs, grille and terminal box, lifting eyes, slotted guards, weld beads |
| `valve-dress.ts` | what stands on a valve: a motor drive, hand wheel, conduits, cabinets, name plates |
| `vessel-dress.ts` | what a vessel carries: weld seams, nozzle pads and weld ends, trunnions, bolt chairs, lagging, saddles |
| `lorry-cab.ts`, `road-fittings.ts` | a lorry's cab, inside and out; number plates, mirrors, round lamps and dials of any road vehicle |

Never import another asset's `src/`. **Five rules for looks:**

1. **Round things look round, and edges are broken.** About 80 points round a body of metres, 40 round a hand-sized part, 16 round a
   pipe. Inside too. No razor-edged boxes or plates.
2. **Nothing ends in the air.** A pipe ends in a flange, a cable in a gland, a bolt in its hole, a rail at a post, a gear in a gear. Every
   part touches what holds it, also taken apart.
3. **Materials tell the parts apart, in mid tones.** Paint like the pump's stand (`#6f8794`), cast iron darker and rougher, machined
   steel lighter, dull copper, dark rubber; a clear part gets `opacity`. Never one colour for the whole machine, nothing saturated; a
   marker is small and dull. A cut face takes its own material mixed half with a warm tone, and two parts that touch in the cut get
   different shades of it (the page's rule, not yours to change): what must be told apart in the cut needs a node of its own.
4. **One cut explains what it does, and is right.** The wedge on its seats, the contacts apart, the water's way at least as wide as the
   bore, no dead pocket. What must stay in the cut lies behind the plane, or the job step keeps it `whole`.
5. **Every view holds up.** The whole is not mostly one plain surface; taken apart is no cloud of bolts; the close-up is the part that
   matters, not a faded dense model seen from inside.

### 7. Job, run, openings: only what the scope has

**Job.** Open `jobs/reactor-coolant-pump/replace-shaft-seal.toml` and `wiki/50-implementation/component-page.md`, "A job" (the words
and what the check refuses). Write `jobs/<id>/<job>.toml`.

- The order is published. People and hours are our own: `basis` says so, in the three sentences of the house style (above), and compares
  the total with a published one.
- Name every bolt, tool, lifting point and standing place. Where nobody reaches by hand, name the long tool. `note` says that nobody
  from the trade has read it, and what is not drawn (the house style).
- A hold comes before its step, and its `then` gives only sentences the facts ask for (step 3); a check nothing asks for goes into
  `say`. The lock begins and ends only at a step with a hold.
- What is drawn for the run and is not there during the work, such as the water of a drained vessel, is left out: `without = ["water"]`.
- A part with `leaves-open` comes out at a `critical` step with a hold, and a thing covers the opening: `[things.cover]` with
  `over = "<that part>"`. It covers only that part's opening, as big as its outline, and lies on the
  highest places under its edge. A thing that is water says `is = "water"`: it is blue and see-through.
  `high = "6500 mm"` draws a see-through tube instead of a lid, in the step that brings it or takes it away: over the part, or round it when it is out.
  `wide = "530 mm"` draws a round lid so wide, where the opening is narrower than the part and something round it (a seal) is worked on.
- Where nothing comes off, a step `set`s joints (`set = { J_stem = "274 mm" }`); the job's own `set` says where they stand first, and
  `leaves` where the work is meant to leave one. A step that may only be done when a whole list is true `needs` it and is `critical`.
  `show` names first what the step is about; `cut = true` with `whole = ["<part>"]` keeps a lever whole in the cut.
- **A job must show** what engineers most often found missing:
  - **Isolation proved, not assumed.** Above 1 kV: racked out, locked, tested dead with a tester checked on its proving unit before and
    after, earthed, and only then opened; before it runs, the earths come off and the insulation is tested. A pipe: a test that fails if
    a valve passes (vent shut while the gauge is watched; drains open and dry for minutes; a second valve or a blind where one passes).
  - **Everything undone.** Each vent, drain, gauge tap, lock, earth, pump started or pipe taken off has the step that undoes it and a
    hold that asks.
  - **Rigging sized.** Lifting points that exist in the model, sling places, shackles and eye bolts with size and working load that fit
    the drawn lugs, the gear's capacity at its outreach, hook height for the longest lift, the weight with what rides on it.
  - **Nobody in the way of energy**: under or beside a load, in line with a stretched stud, behind a jet, at a lever that pops, against
    a hot casing (its temperature stated).
  - **Forces of people** from a measured source, per person; a torque limit is not a force to ask of anybody.
  - **Each step's picture shows what its text says**: the wedge up, the cover on, the stud out. Where the page cannot, the job says what
    its pictures do not show.
- `bun tools/jobs.ts --asset <id>` and the part check (its `generator/jobs.test.ts`: every `then` is missed when its step is left out,
  every step that changes something is needed) find nothing. Then a fresh agent that has not read the check plants 20 mistakes;
  `jobs/<id>/mistakes.test.ts` (copy the newest one) keeps those refused and those the check cannot see.

**Run.** Open `shared/simulation.ts`, `simulations/coolant-pump/` and the page's "A simulation, and what it moves" (readings that move a
joint, `unseen`, lowest limits with `low`, own `speeds`). Write `simulations/<name>/`, a name no component has, and a row in `simulations/index.ts`.

- It follows a measurement it was not fitted to: fit on some published points, hold it against the others. Its energy adds up, and it
  agrees with the facts.
- Many short calls of `go` add up to one long one; otherwise the clock stands still on a fast screen.
- What nobody knows better is a band. A message that asks for action stays. A fresh agent plants mistakes here too; they become tests
  in `model.test.ts`.

**See and reach.** `[openings]` and `[work]` in the spec: the contract, section 5, "Openings and work". Every place where the job sends a
hand has a `[work]` place, and the job quotes its verdict word for word.

Work in the open, `[work.<id>]`: `points = [[x, y, z], …]` on the face a person looks at, one standing level to a place;
`stand = [x, y, z]` (on the floor, under the front of the body); `on = "floor"`; and `over = "C_<part>"` if somebody reaches over it,
measured as one box round that whole node, so give it a node of its own. Only standing people are measured, nothing checks whether
something blocks the arm, and `over` may be touched: near live parts say that the real reach is shorter.

### 8. Two fresh reviewers, two rounds at most

Each gets the pictures, the facts and the page, never your reasons. Keep each report word for word: `work/<id>/reviews/<role>-<round>.md`.
Before the last round's pictures, merge the branch yours will be merged into.

- **Engineer:** recalculates five values and looks at the cut, the run and the job (step 7's list). What is wrong, what is missing,
  what could hurt somebody, what sounds published and is not?
- **Designer:** what is it, without its name? Name eight parts. Which looks cheaper, this or the pump? If this, it goes back.
- For See and reach add an ergonomist.

### 9. Hand over

**Before you hand over**

1. `bun tools/component-sheet.ts <id> <id>/<part> reactor-coolant-pump/motor-stand reactor-coolant-pump/casing` puts your picture
   sheet beside the pump's (`all.png`). Which looks cheaper? If yours, fix it first.
2. The five rules for looks (step 6), view by view.
3. The job against step 7's list.
4. Every line of the table below, every tab looked at, wide and narrow, and every step of a job (`--jobs`).

Then hand over the commits, the picture sheet, what is not known, both verdicts and two lines for `wiki/log.md`; a component has no
wiki page. Who merges writes the log and runs `bun run wiki index`, `bun run wiki lint` and `bun run check --short --asset <id>`; a change
in `H/packages/components` also needs Leitbild's `bun run check:short` at the root of the house. The whole `bun run check` runs at most
once per release, never to prove one fix (`CLAUDE.md`, "When to check and release"). A release, when the owner asks for one: Leitbild,
then Synergon; say beforehand what users lose (with the pump: undo history, saved runs).

## The standard, and what blocks a merge

| Must be true | Who says so |
|---|---|
| Key values, outside size and the weight of what is lifted come from a document; every other number says how it is known | second agent |
| Each value has unit, class and evidence, each `document` its source | the fact reader and `bun test` in `H/packages/components` |
| An amount has a range; values fit together; what is not public stands as not known | engineer |
| Solids are closed, and no part reaches 0.5 mm into another (not seen: overlaps inside one part; a model without `[ways]`) | check: solids |
| Every part is drawn and every connection placed; what comes out has a mass and a free way | check: kit tests, ways out |
| Drawn metal weighs what is stated (only where `mass` has a `range`); sizes with `fact` agree | check: kit tests |
| At most 150,000 triangles, 4 MB, 80 draw primitives | check: budget |
| One cut explains how it works; the five rules for looks; not cheaper than the pump | designer |
| Job and run hold, and the job shows step 7's list | `bun tools/jobs.ts`; `bun test ./jobs ./simulations`; engineer |
| It has its picture in the gallery, of the model as it is now | `bun tools/component-pictures.ts`, commit what it writes |
| Every view opens from its link | `bun tools/component-links-check.ts <id>`, 1 minute |

A red line blocks the merge; so does a finding that misleads a reader or could hurt somebody. "Could be better" does not.
