# The drive lab

A place to try changes to the Norway page ("Anywhere in Norway") quickly, on this Mac, and to steer the page by commands, by hand in the
browser's console or by an agent in a script. Nothing in this folder is part of the released page.

## Start it

```
bun worlds/norway/lab/serve.ts [--port 4180] [--map national|nine] [--heights public|local]
```

It prints its address; open it in a browser. Edit a file of the page and load the page again: it is built anew on the first request after
a change. Two worktrees side by side: give each its own `--port`. After a change to the lab's own server files (`serve.ts`, `paths.ts`),
stop the server and start it again.

## Commands: `window.lab`

In the lab's page, open the browser's console and type `lab.help()`. Every command returns plain data; those that take time return a
promise (`await` it in the console). The commands:

| Command | What it does | Example |
|---|---|---|
| `lab.help()` | Every command with its arguments and one line. | `lab.help()` |
| `lab.go(place, mode?)` | Goes to a place by its name, as the page's own search finds it (`"Nes, Gran"` picks one of several), or to `[east, north]` on the national grid; mode `walk`, `drive` or `fly` (left out: as now). Settles when the first picture stands, with the seconds it took. | `await lab.go("Lillehammer", "drive")` |
| `lab.eye({ east, north, above \| aboveSea, heading?, pitch? \| lookAt? })` | Puts the eye in the air at a place on the national grid, `above` metres over the ground there (or `aboveSea`), looking along `heading` (degrees clockwise from north, 0 left out) and `pitch` (degrees, negative looks down, 0 left out) or at `lookAt: [east, north, metres above the ground there?]`, and holds it until a key or the next command moves it. Builds the place if it has not stood (as `go`), waits until the page says the squares in view stand in detail (`settled` and `framed`; an error after 120 s), and returns the eye as the camera has it (`eyeAboveSea`, `eyeAboveGround`, `pitch`, as `lab.state()` gives them). A pitch beyond what a flier may look (about -83 to 69 degrees) is held at the limit; the result gives the pitch it has. | `await lab.eye({ east: -33882, north: 6731426, above: 6, lookAt: [-33882, 6731486, 2] })` |
| `lab.mode(mode)` | Walks, drives or flies on from where the visitor is. | `await lab.mode("fly")` |
| `lab.settings()` | Every setting: value now, default, range, what it does, when a change shows. | `lab.settings()` |
| `lab.set(name?, value?)` | Sets one setting; without a value, back to its default; without a name, all back to their defaults. | `await lab.set("fog", 0.001)` |
| `lab.rebuild()` | Loads the page again with the settings of now and goes back to the same spot and mode: how a setting marked "after rebuild" shows. `lab.ready` then settles with what the go back says. | `lab.rebuild()` |
| `lab.state()` | Place, mode, position and heading, speed, eye height and pitch, squares built and coming, late pieces, builders busy, frames per second over the last 5 s, the bar's words, the settings changed. | `await lab.state()` |
| `lab.errors(all?)` | Console errors and warnings, uncaught errors and failed requests of the page and its builders, since last asked (`true`: since the page opened). | `await lab.errors()` |
| `lab.picture({ width?, type?, quality? })` | The 3-D view as a data address, JPEG (default) or PNG, 960 dots wide unless told. | `(await lab.picture({ width: 640 })).data` |
| `lab.keys(key or [keys], ms?, times?)` | Presses the page's own keys (`KeyW`, `ArrowUp`, `Space`, `ShiftLeft` …; any other name is refused with the list) and holds them for `ms` (0: a tap), `times` over; says how far the visitor went. | `await lab.keys("KeyW", 4000)` |
| `lab.wait(ms)` | Waits, so that a batch can let the page go on by itself. | `await lab.wait(2000)` |
| `lab.log()` | Every command given so far, as a list `lab.play` takes. | `copy(JSON.stringify(lab.log()))` |
| `lab.play(list)` | Runs such a list again, one after the other; stops at the first that fails. A `rebuild` in it is skipped where the world was made with the settings of now; where a setting marked "after rebuild" differs, it stops there and gives the rest (`rest`) to play after `lab.rebuild()`. | `await lab.play(list)` |

Settings changed with `lab.set` are kept for the browser tab and taken again when the page loads. To repeat a session after a reload:
copy `lab.log()` before, and give it to `lab.play` after. A command that failed is not in the log. A setting marked "after rebuild" set before
the first `go` needs no rebuild.

## A batch from a script: `run.ts`

```
bun worlds/norway/lab/run.ts <commands.json | '[["go","Voss"]]' | script.ts> [--out <folder>] [--url <lab address>] [--map national|nine] [--heights public|local] [--size 1280x800]
```

It starts a lab server of its own on a free port (or uses the one at `--url`), opens the page in one headless, muted browser that never
takes the screen and reaches only this Mac and the public height service, runs the commands and prints the results as JSON. Pictures go to
`--out` (`<number>-<name>.jpg`; give `name` in the picture's options). A list of commands is what `lab.log()` gives:

```json
[["go", "Lillehammer", "drive"], ["keys", "KeyW", 4000], ["state"], ["picture", { "width": 800, "name": "lillehammer" }], ["errors"]]
```

A script's default export is given the lab: `export default async (lab) => { await lab.go("Voss", "walk"); await lab.picture({ name: "voss" }); };`
Heavy: start it through the Mac's gate (`nice -n 15 bun work/wheel-loader/slot.ts bun worlds/norway/lab/run.ts …`).

## Before and after from the same eye: `pair.ts`

```
bun worlds/norway/lab/pair.ts <batch as for run.ts> --before <git ref> --out <folder> [--map national|nine] [--heights public|local] [--size 1280x800]
```

Runs one batch against two versions of the page, one after the other (one browser at a time): "before" is the ref, served from a detached worktree of
it in a temporary folder with this checkout's `node_modules` linked; "after" is this working copy. Each run is `run.ts` of its own version, so a
batch that puts the eye with `lab.eye` makes both pictures from the same eye. Output in `--out`: `<n>-<name>-before.jpg`, `<n>-<name>-after.jpg` (name the
pictures in the batch; one made by only one run is written alone) and `pairs.json` with both runs' results. A ref older than `lab.eye` is refused before
anything is made. The worktree, its git entry and the folder are removed when it ends, also when it fails or is stopped; it makes no branch and keeps no
server. A change not yet committed shows in "after" only; to see a commit against its parent, `--before HEAD~1` after committing.
Heavy (two page loads of about 15 s): start it through the Mac's gate (`nice -n 15 bun work/wheel-loader/slot.ts bun worlds/norway/lab/pair.ts …`).

## The sweep: faults found without a browser

```
bun worlds/norway/lab/sweep.ts [--sample 30] [--seed 1] [--jobs 2] [--compare <earlier run.jsonl>] [place | east,north | i/j ...]
```

It builds squares of the national map in Bun with the page's own builder code (`make`, `prepare`, `square` at the middle detail, as a
builder in the page does), and measures them for faults a visitor would see or drive into. Heavy: start it through the Mac's gate
(`nice -n 15 bun work/wheel-loader/slot.ts bun worlds/norway/lab/sweep.ts …`).

- **Which squares.** `--sample n` squares drawn by `--seed` across kinds of place, as many of each: city, town, village, fishing village,
  farmland and cabin area by the map's own kind of place (`kinds.bin` of the bake, the kind most of a square's cells have); open country split
  by one rule: *coast* where at least 5 % of the square lies at the sea's edge or below it (local coarse heights) and 5 % above; else
  *mountain* where at least 30 % is bare rock, heath or glacier on the map; else *forest* where at least 50 % is forest or wood; else *open*.
  Squares named on the command line come on top: a place name (as the page's search finds it), east,north, or i/j.
- **Heights:** the public height service at level 15, as the page asks for them (the local coarse tiles only to sort open country): the
  findings are those of the released page.
- **What comes out:** `work/drive-lab/sweeps/<time>.jsonl` (never committed): a line per square and check (its measure, how many findings,
  the worst, where), a line per finding (check, what, value, east, north, and an address that opens the lab's page there), and the summary
  (`<time>.md`: per check, squares, findings and the worst ten). `--compare` lists what is new, what is gone and what got worse, over the
  squares both runs measured (a finding whose worst point moved more than 3 m shows as new and gone). The address is the lab's page with
  `go=<east>,<north>&mode=walk` at the finding's look spot: on foot south of it, facing north at it (the page faces north after a go), the
  nearest of 8, 12, 16, 20, 25 or 30 m back and up to 6 m to either side that lies 1 m clear of every building as drawn and not under drawn
  water (the page moves a walker in water to land); where there is none, `mode=fly` 8 m south of it. The
  lab's server must run (`serve.ts`, port 4181). The summary names the squares that measure next to nothing (no buildings, at most two
  driven ways): most drawn coast, mountain, forest and open squares.
- **Measured** (20 December, two processes, public heights): 36 squares in 113 s, 3 to 18 s a square with its two neighbours, at most
  1.5 GB a process. A second run on the same code found the same 718 findings.
- **Accepted findings:** `worlds/norway/lab/accepted.toml`, each with where, the value when it was looked at, the reason and the date.
  They are reported apart; one that got worse than its accepted value by more than a tenth is reported as a finding again. An entry covers
  any finding of the same check and kind within 3 m. To accept one, copy its check, what, east, north and value from the run's line into a
  new `[[accepted]]` with `reason` and `date`. It is empty: the three N10 steps it held at first step at most 0.8 cm now and were dropped.

### The checks and their bars (written 20 December 2026, before the first run)
Positions are those the builder gives the page; distances in metres; one rule for every place. Findings of one check within 3 m of each
other, one to the next, are one place (the largest; its note names the other kinds found there); only `inside` keeps its kinds apart.

| Check | What is measured | A finding where |
|---|---|---|
| `inside` | Things standing in each other: the trunks of the square's own trees (a circle at the foot, 1.35 x trunk thickness x crown width, the thinnest the page draws) and the middles of its bushes, its parked cars (body boxes of the page's own car shapes), and the east and north neighbours' cars and trees within 10 m of the shared edge (a square's west and south edges are measured with those neighbours), steel lamp posts (0.075) and wooden poles (0.13), buildings as drawn (their boxes), and the driving surface (a driven way's drawn half-width, not bridges or tunnels). | a trunk, lamp post or pole reaches more than 0.05 into a car, a building or a driving surface; a bush's middle lies more than 0.05 inside a car or a building; two cars overlap by more than 0.05; a car reaches more than 0.05 into a building; a wheel line (below) of any way that is no bridge or tunnel runs more than 0.1 inside a building, except a drive (a driveway, parking aisle or the like) within 6 m of an end of it that lies inside that same building: the drive into it |
| `houses` | Every 0.5 along each outer wall of every building as drawn, the ground at a point 0.1 outside it, against the wall's foot as drawn (`town.ts`: 0.4 under the lowest of the ground at the outline's corners and at the wall's ends and middle) and the eaves (`house.ts`: ground + eave). Earthworks and buildings on posts are left out. Water drawn over the point counts as its surface; ground below the sea's edge (`data.ts` SHORE, where the bed falls away under the sea) counts as the sea's surface where sea is drawn within 10 m (a wall standing in the sea). Each square draws water over its own kilometre only, so water is read in the square a point lies in, and near it in every square within 10 m. | floating: what is seen there lies more than 0.1 below the wall's foot; buried: it stands more than 0.1 above the eaves |
| `steps` | The driving surface by the page's own height function (`ways.ts` heightOn, the ground and decks read as the page reads them) on every way the engine drives, bridges and open tunnels included, and on across each way's end onto the straightest way that leads on (a turn of 70 degrees at most), 15 either side. Wheel lines 0.7 either side of the middle and 0.35 inside each edge; a height every 0.23 (a picture at 50 km/h). A step is \|h(k) - 2 h(k-1) + h(k-2)\|; across: the same, every metre along, between the outer wheel lines. | a step over 0.05 along or across (the N10 bar for wheels, 19 December). The share of places over 0.02 is given per square (N10's bar: 0.05 %), not as a finding |
| `seams` | Along the square's east and north edges, every metre: the ground as this square reads it against the neighbour's at the same place; where a driven way crosses an edge, its wheel lines read a centimetre either side. The largest difference is given per square and run. | they differ by more than 0.05 |
| `holes` | A tunnel's mouth and water: a wheel line on a way that is no bridge or tunnel, or a point 0.1 outside a wall, over the ground the page leaves open at a tunnel's mouth (`tunnel.ts` zone: in the pictures a torn mouth, a shell on the surface or a portal in the wrong place); a tunnel's mouth (where a road comes in from outside) inside a building as drawn; a wheel line under the surface of water (`water.ts`) on a way that is no bridge or tunnel. | any such place. Its value: metres of wheel line or of wall over the open ground; how far inside the building the mouth lies (more than 0.1); how deep under water (more than 0.05) |

Three corrections of the measure after a trial on three squares (20 December, before the first run; no bar changed): the foot of a wall
standing in water is judged against the water, not against the sea bed under it; a drive that runs into a garage is no road through a building; a
run of findings is one finding, not one every 3 m.

Repairs after an independent review of 22 findings in the drawn world (20 December, `work/drive-lab/review-build-4.md`; no bar changed): water
is read within 10 m of a wall, not at one exact point (a warehouse in the sea was reported floating 9.3 m); the drive exemption is only a
drive's end inside its own building (it had exempted every drive and parking aisle over its whole length); a place counts once per check,
not once per kind; holes are named after the tunnel and measured in metres; a tunnel's mouth inside a building is new; the seams check gives
its largest difference and a test shows it fires; the link spot stands on open ground. Second round: water is read in the square a point lies
in (a wall reaching 4 m over the edge into the sea had read the neighbour's sea bed with no water over it); a neighbour's cars and trees at a
shared edge are measured; a link never stands in water. Water near a wall counts only as the sea over a sea bed (a pond up the slope 10 m
away had made a wall "buried" 6 m).

Not measured, with the reason: everyday things round houses (bins, mailboxes, flagpoles, tables), bales, boats and fences, because the
builder returns them only as geometry, not as places; tree crowns, which overhang cars and roofs on purpose; cars and trees of a neighbour
at a square's corner, diagonally across (each square takes its east and north neighbours); sky through a tunnel's roof and tunnel shells or asphalt standing up beside a road,
which would need the drawn tube and land meshes, not the places the builder gives; what the page draws at an edge between pieces of
different detail (the seams check reads the ground as the page reads it, equal on both sides by construction so far); looks of any kind.

## Settings

One object of the page (`worlds/norway/settings.ts`): every switch the page had as a constant that one may want to try another value of. The
released page uses the defaults. "Now": shows in the next picture (a way of getting about: from its next start). "After rebuild": shows
after `lab.rebuild()`.

<!-- settings: made by `bun worlds/norway/lab/table.ts` -->
| Setting | Default | Range | Shows | What it does |
|---|---|---|---|---|
| builders | 2 | 1 to 8, whole | after rebuild | The most builders (workers) beside the page; fewer where the computer has few cores (its cores less two). |
| heightLevel | 15 | 10 to 16, whole | after rebuild | The finest level of height tiles asked for; each level halves the cell, 15 is about a metre. Outside the release the address may set it (?level=). |
| heightTiles | 16 | 4 to 128, whole | after rebuild | Height tiles each builder keeps between squares, about 1 MB each. |
| reach | 1000 | 250 to 4000 | now | Metres: squares nearer than this to the visitor, or to where they will be, are built. |
| slack | 100 | 0 to 1000 | now | Metres beyond the reach before a square is let go, so that standing on the line changes nothing. |
| ahead | 5 | 0 to 30 | now | Seconds ahead the visitor's way is looked at: what is asked for now must stand when they come. |
| fullAsk | 110 | 20 to 1000 | now | Metres: a piece nearer than this is asked for in full detail (keep it below fullDrop). |
| fullDrop | 135 | 20 to 1200 | now | Metres: a piece in full detail further than this goes back to the middle detail. |
| gardenAsk | 330 | 50 to 3000 | now | Metres: a piece nearer than this is asked for in the middle detail (gardens, houses; keep it below gardenDrop). |
| gardenDrop | 370 | 50 to 3500 | now | Metres: a piece in the middle detail further than this goes back to the far detail. |
| fade | 600 | 0 to 5000 | after rebuild | Milliseconds a piece fades over the one before. |
| far | 12000 | 1000 to 50000 | now | Metres: nothing further than this is drawn. |
| fog | 0.00044 | 0 to 0.005 | now | Thickness of the haze (exponential fog density per metre). |
| exposure | 0.64 | 0.1 to 3 | now | Brightness of the whole picture (tone mapping exposure). |
| sun | 5 | 0 to 20 | now | Strength of the sunlight. |
| skyLight | 1.3 | 0 to 10 | now | Strength of the light from sky and ground (hemisphere light). |
| skyShine | 0.22 | 0 to 3 | now | Strength of the sky's light reflected by every surface (environment). |
| shadowMap | 4096 | 512 to 8192, whole | after rebuild | Dots along each side of the sun's shadow map: finer shadows near the eye, more graphics memory. |
| antialias | true | true, false | after rebuild | Smooth edges in the picture. |
| walkSpeed | 1.7 | 0.1 to 20 | now | Walking speed, m/s. |
| runSpeed | 4.2 | 0.1 to 40 | now | Running speed (Shift held), m/s. |
| walkFov | 55 | 20 to 120 | now | Degrees seen from top to bottom on foot. |
| flySpeed | 14 | 1 to 500 | now | Flying speed, m/s. |
| flyFast | 55 | 1 to 1000 | now | Flying speed with Shift held, m/s. |
| flyHeight | 90 | 3 to 600 | now | Metres above the ground a flight begins at. |
| flyFov | 50 | 20 to 120 | now | Degrees seen from top to bottom in the air. |
| driveFov | 60 | 20 to 120 | now | Degrees seen from top to bottom in the vehicle. |
| behind | 11 | 3 to 60 | now | Metres the view from behind the vehicle (V) stands back. |
<!-- end of settings -->

## Not there yet

- Moving traffic ("add cars"): the page has none yet.
- An HTTP or MCP door, or a skill: one door only for now, `window.lab`, and the script client.
- Recorded paths on a fixed clock, measuring runs, the sweeps (plan items 6, 7 of the lab's plan).
- Settings for the street engine's own driving values (they live in Leitbild's engine, copied into `shared/street`), the plants' distances,
  the sky's colours, how files are asked for again (`packages/ground/ask.ts`, shared with the bake scripts).
- A builder's failed request can reach `lab.errors()` of another lab tab of the same address (they share one channel).
