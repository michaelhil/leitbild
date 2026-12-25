# The drive lab

A place to try changes to the Norway page ("Anywhere in Norway") quickly, on your own computer (the Mac or the Windows PC), and to steer the page by commands, by hand in the
browser's console or by an agent in a script. Nothing in this folder is part of the released page.

## From the lab to the page and back

1. There is one code: the lab bundles the page's own files (`../page.ts`, `../builder.ts`) with `window.lab` before them, so a change made for the lab is a change of the page. Only scenery is kept elsewhere (`keep.ts`: the lab's server, not the visitor's browser).
2. A change goes out as any other: a branch, one `time.ts --against` and a pair of pictures, the short check (`bun run check --worlds`), the owner's yes, `main`, Synergon's release.
3. A new value to try is a setting (`../settings.ts`) whose default is what the released page does; after a release a lab branch takes `main` in before it goes on, so that both start from the same commit.

## Start it

```
bun worlds/norway/lab/serve.ts [--port 4180] [--host <address>] [--map national|nine] [--heights public|kept] [--kept <folder>] [--fresh]
```

It prints its address; open it in a browser. Edit a file of the page and load the page again: it is built anew on the first request after
a change. Two worktrees side by side: give each its own `--port`. After a change to the lab's own server files (`serve.ts`, `paths.ts`),
stop the server and start it again. Maps by name (`paths.ts`): `national`, `nine` and `trial`, the national map made again by
`worlds/norway/bake/rebuild.ts` into `work/drive-lab/map-trial` (`SYNERGON_MAP_TRIAL` says another place) for trying a bake rule;
`--map trial` here, in `run.ts`, `pair.ts` and the sweep.

**Vehicles told from outside** (`others.ts`): `/others` shows the page in a frame and tells it of vehicles as Leitbild does: one stands, the others come towards it.
`/others?at=8.581961,61.849315&models=emergency-ambulance,wheel-loader,supply-ground-vehicle&kmh=40` is a clear road near Lom. The lab builds only one vehicle, so
all look the same, unless it is started with `SYNERGON_ASSET` empty: then it builds the whole library first (about a minute).

**Where the lab finds its folders.** The maps, the lab's work folder and the Mac's gate are found in `work/` of the main checkout of this
program, from every worktree of it (`paths.ts`): `work/anywhere-norway` (the maps and their sources), `work/drive-lab` (trial map, kept heights,
sweeps, timings, the lab's notes) and `work/wheel-loader` (the gate). They are never committed; where they lie elsewhere on a Mac, links of
those names in `work/` point at them, so that nothing is copied and no command needs a setting (`SYNERGON_NORWAY_WORK` still overrides).
A worktree has no `work/` of its own: where this manual writes `work/wheel-loader/slot.ts`, give the main checkout's (the lab's scripts find it by themselves).
The owner's lab is the launch entry `drive-lab` (port 4181) of the lab's own worktree: the lab's sessions work in that worktree's program folder.
Every program here reads its command line the same way (`flags.ts`): `--help` shows its usage and runs nothing, and a flag it does not know,
one without its value or one given twice is refused with the usage, instead of being passed over.

**Heights kept on this Mac** (`--heights kept`): the page's height tiles, the public height service's own at the same levels, come from a
folder of this Mac (`--kept`; left out: the drive lab's work folder, `work/drive-lab/measure/heights/`, never committed, which holds the tiles of
Oslo, Lillehammer, Lom and Hjerkinn). The lab's server fetches a tile that is not there from the public service once and keeps it (one the
service has none of as an empty `<tile>.404`); the browser itself then reaches only this Mac. Without it the page asks the public service
itself, as the released page does. Timings are taken with the heights kept.

**From another computer**: without `--host` only this computer reaches the lab. With `--host <this computer's address on the home network>` others on
that network do. The lab has no password: whoever reaches that address can use it, and write into the kept scenery.

**Scenery kept** (`../kept.ts` with the lab's server for a store: `keep.ts`, the server's `keptScenery`; the released page keeps in the visitor's browser, `../store.ts`): every square and piece a builder finishes is kept in `work/drive-lab/scenery`, and handed
to the next page that asks for it, in any browser, so that a place opened before opens again without being made (Oslo by car on the PC: 3.3 s
instead of 6.8). What is kept is filed under the hash of the builder script as built, the maps' editions, the map, the heights, their level, and the places and line the page was started with:
a change of a builder's code or tables finds nothing old and makes everything anew, a change of the page alone keeps it all. At most 10 GB; the
build longest unused goes when a server starts. `--fresh` (here and in `run.ts`) keeps and hands over nothing; `time.ts` always works so.
Pictures from kept scenery are those of made scenery but for a few dozen dots of a million, which the order of arrival decides (as between 2
and 4 builders).

**On the Windows PC** there is no gate: leave out `nice … slot.ts` in the lines below; `time.ts` runs at once. Run one timing at a time.
`time.ts` keeps itself and its browsers to one thread of each core there: Windows now and then puts two busy threads on one core, for minutes at a
time, and everything takes 40 % longer (22 December 2026). A go by hand (`run.ts`, a browser) can still be hit by that.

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
| `lab.stands(sets?)` | What stands in the special places within reach, once all of it has come: each part with its place, set and component, whether it is drawn, and for its first unit its spot, its height above the sea, and the ground and the water there. `sets` are shown from now on beside what always stands. | `await lab.stands(["incident"])` |
| `lab.errors(all?)` | Console errors and warnings, uncaught errors and failed requests of the page and its builders, since last asked (`true`: since the page opened). | `await lab.errors()` |
| `lab.picture({ width?, type?, quality? })` | The 3-D view as a data address, JPEG (default) or PNG, 960 dots wide unless told. | `(await lab.picture({ width: 640 })).data` |
| `lab.keys(key or [keys], ms?, times?)` | Presses the page's own keys (`KeyW`, `ArrowUp`, `Space`, `ShiftLeft` …; any other name is refused with the list) and holds them for `ms` (0: a tap), `times` over; says how far the visitor went. | `await lab.keys("KeyW", 4000)` |
| `lab.timing(ms?)` | Where the seconds of the last go went (below, "Start-up and frame rate"): waits until the place has settled (every square within reach stands at its detail), `ms` at most (120 s left out), and gives seconds to the first picture and to settled, the steps before the first picture, and the parts of both stretches. | `await lab.timing()` |
| `lab.fill(place, mode?)` | Goes as `lab.go` does and says how fast the picture fills, over the land in it (below). | `await lab.fill("Lillehammer", "drive")` |
| `lab.frames({ seconds?, move? })` | Runs the page for `seconds` (10 left out, 120 at most) standing still (`move` `"still"`, left out), driving with W held (`"drive"`) or flying straight on (`"fly"`; both from where the visitor is, in that mode) and gives the frame times and what was drawn (below). | `await lab.frames({ seconds: 10, move: "drive" })` |
| `lab.wait(ms)` | Waits, so that a batch can let the page go on by itself. | `await lab.wait(2000)` |
| `lab.log()` | Every command given so far, as a list `lab.play` takes. | `copy(JSON.stringify(lab.log()))` |
| `lab.play(list)` | Runs such a list again, one after the other; stops at the first that fails. A `rebuild` in it is skipped where the world was made with the settings of now; where a setting marked "after rebuild" differs, it stops there and gives the rest (`rest`) to play after `lab.rebuild()`. | `await lab.play(list)` |

Settings changed with `lab.set` are kept for the browser tab and taken again when the page loads. To repeat a session after a reload:
copy `lab.log()` before, and give it to `lab.play` after. A command that failed is not in the log. A setting marked "after rebuild" set before
the first `go` needs no rebuild, but for `builders`: the builders start when the page opens.

## A batch from a script: `run.ts`

```
bun worlds/norway/lab/run.ts <commands.json | '[["go","Voss"]]' | script.ts> [--out <folder>] [--url <lab address>] [--map national|nine] [--heights public|kept] [--kept <folder>] [--size 1280x800] [--fresh]
```

It starts a lab server of its own on a free port (or uses the one at `--url`), opens the page in one headless, muted browser that never
takes the screen and reaches only this Mac and the public height service (only this Mac with `--heights kept`), runs the commands and prints the results as JSON. Pictures go to
`--out` (`<number>-<name>.jpg`; give `name` in the picture's options). A list of commands is what `lab.log()` gives:

```json
[["go", "Lillehammer", "drive"], ["keys", "KeyW", 4000], ["state"], ["picture", { "width": 800, "name": "lillehammer" }], ["errors"]]
```

A script's default export is given the lab: `export default async (lab) => { await lab.go("Voss", "walk"); await lab.picture({ name: "voss" }); };`
Heavy: start it through the Mac's gate (`nice -n 15 bun work/wheel-loader/slot.ts bun worlds/norway/lab/run.ts …`).

## Before and after from the same eye: `pair.ts`

```
bun worlds/norway/lab/pair.ts <batch as for run.ts> --before <git ref> --out <folder> [--map national|nine] [--heights public|kept] [--size 1280x800]
```

Runs one batch against two versions of the page, one after the other (one browser at a time): "before" is the ref, served from a detached worktree of
the whole repository in a temporary folder, run from this program's folder in it, with the installed packages of every workspace of this checkout
linked in; "after" is this working copy. Each run is `run.ts` of its own version, so a
batch that puts the eye with `lab.eye` makes both pictures from the same eye. Output in `--out`: `<n>-<name>-before.jpg`, `<n>-<name>-after.jpg` (name the
pictures in the batch; one made by only one run is written alone) and `pairs.json` with both runs' results. A ref older than `lab.eye`, or older than this
program's move into the folder it lies in now, is refused before anything is made. The worktree, its git entry and the folder are removed when it ends, also when it fails or is stopped; it makes no branch and keeps no
server. Let the batch go straight to `lab.eye`, with no `go` near it before: the page keeps a square 1000 to 1100 m away if it was
wanted a moment earlier, so that after a jump the horizon may hold another hill from one run to the next.
A change not yet committed shows in "after" only; to see a commit against its parent, `--before HEAD~1` after committing.
Heavy (two page loads of about 15 s): start it through the Mac's gate (`nice -n 15 bun work/wheel-loader/slot.ts bun worlds/norway/lab/pair.ts …`).

## Start-up and frame rate: `time.ts`, `lab.timing`, `lab.frames`

```
bun worlds/norway/lab/time.ts [--place Oslo|Lillehammer|Lom|Hjerkinn|<east,north>] [--mode drive|walk|fly] [--runs 3] [--seconds 10] [--kept <folder>] [--out <file.json>] [--set <setting>=<value> …] [--against <git ref>] [--fill] [--alone]
```

One command for an experiment: change a line of the page, run it, read the table. It starts a lab server of its own with the heights kept on
this Mac, opens the place `--runs` times (Lillehammer by car, three times, left out), each in a new headless, muted browser (`run.ts`), and
runs `go`, `lab.timing()`, `lab.frames({ seconds })` (by car with W held, in the air straight on, on foot standing still) and `lab.errors()`. `--set firstReach=1000` (repeatable) sets a setting before the go, as `lab.set` does, so that a setting is tried without an edit (a setting marked "rebuild", such as `builders`, is followed by `rebuild` before the go, since the builders start when the page opens); the JSON names the settings set.
It prints one line per run and the middle: first picture, settled, the three biggest parts of the first picture (of: making squares and
making pieces in builder thread-seconds, the world, the street engine, the first draw, taking squares and pieces), frame time middle and
95th percentile, the graphics card's own time, and with `--fill` how fast the picture fills (a go of its own, in another browser); above the table the tiles served and fetched and the graphics card. The full figures go to
`work/drive-lab/timings/<time>-<place>-<mode>.json` (or `--out`). It goes through the Mac's gate by itself: as a job ended after 3 minutes, or with
`--alone` as the only job on the Mac (figures to compare with care; more than three runs need it). The places are those of the first
measure (`work/drive-lab/measure/first-picture.md`): a city, a town, a village, open country. A run whose browser gave no figures (it died, or
the page did) is shown as dashes and left out of the middle, which then says how many runs it is of (`middle of 4`); the JSON has `counted`.

**Old against new: `--against <git ref>`.** The same runs of an earlier version too, from a worktree of it with its own lab server (`version.ts`,
as `pair.ts` makes its "before"), the two taking turns run by run (old first, then new first), so that a Mac that gets busier or quieter meanwhile
weighs on both alike: on a shared Mac, the one way to compare. It prints both tables and `now less before` of the middles, and the JSON keeps
the earlier version's under `against`. `--set` applies to both. Its runs count twice towards the three of a short job, so most need `--alone`;
a ref older than `lab.timing` and `lab.frames` (or than the move of this program into the house) is refused before anything runs. Two runs of
each at Hjerkinn took 90 s.

**Timing marks** (`worlds/norway/trace.ts`): the page and its builders mark the steps of a go, the world's start, each square's facts, heights,
making (in laps), plan and send, each piece (in laps), each height tile fetched, the street engine's start, each word taken and each draw, on
one clock. They are on only in the lab's page (`lab.ts` switches them on before the page starts; a builder is told with its start): in the
released page a mark is a call that checks one flag and returns. The builders send theirs four times a second.

**What `lab.timing()` gives** (seconds; for the last go):
- `firstPicture`: from the pick (the go starts) to the first picture (the first whole draw has returned): what `lab.go` says. The first picture waits for what is in view nearer than the setting `firstReach`; the rest of the reach comes after it.
- `settled`: from the pick until the page says every square within reach stands and every piece is at its detail, as the lab sees it once a frame.
- `steps`: the go's stretches before the first picture, one after the other: make the world (the first go of a page only); the square under the
  spot stands (on foot) or the road's square stands and the road is found (by car); the way begins (by car: waits for the car and its roads and
  starts the street engine); what the hands wait for stands (the ground near the eye, `firstReach`); the first draw (shaders compiled, buffers sent).
- `toFirst`, `firstToSettled`: where the seconds of the stretch from the pick to the first picture, and from there to settled, went. Each event
  counts for the part of it inside the stretch.
  - `builders`, thread-seconds of all builders added up: `squares: make` (making a square, less its waits for heights), `make: <lap>` (its laps:
    roads-in, roads+houses (the house shapes), sheets, lay+water, homes+streets, plants, shore, decks, roads, tunnels; a lap may hold a wait),
    `squares: plan`, `squares: pack and send` (from the end of the plan to the square's message sent), `pieces: level 0|1|2` (far, middle, full
    detail), `piece: <lap>` (houses, ways+parking, close-sheet, drives+lamps+fences, gardens, things, kerbs+lids, land, ground-maps, pack),
    `pieces: send`. `busy`: each builder's share of the stretch spent on those.
  - `wall`, seconds in which at least one builder waited: `squares: facts` (a square's facts fetched, inflated and unpacked), `squares: heights`
    (its heights: tiles fetched and decoded), `height tiles: fetch`. They overlap with work.
  - `page`, seconds of the page's own thread: `world` (making the world), `textures: to the graphics card` (they are painted beside the page: `wall`),
    `drive: wait for the car and its roads`, `street engine` (the road network and the engine's start), `take squares`, `take pieces` (a
    builder's word made into three.js objects), `draw` (the draw calls, on the page's thread; the graphics card's own time is in `lab.frames()`).
- `squares` and `pieces` (far, middle, full) made before the first picture and until settled; `heightTiles`: tiles fetched by the builders
  (each builder fetches its own).

**What `lab.fill()` gives** (`fill.ts`; seconds from the pick): `first`, when anything was drawn; `half` and `ninety`, from when on the land in the
picture looks at least half and nine tenths as it does once everything stands (the mean structural similarity of 8 by 8 blocks of a picture 160
dots wide); `index`, the seconds spent looking at what was still missing (nothing drawn counts whole, half of it there counts half; less is
better); `land`, the share of the picture that is land; `curve`, every small picture's time and likeness. The sky does not count, so that drawing
it early gains nothing. It takes ten small pictures a second meanwhile: take start-up times from a go without it.

**What `lab.frames()` gives:** `frames`: milliseconds between pictures (middle, 95th percentile, worst, how many); `fps`; `drawMs`: the page's
draw call's own milliseconds on its thread, the same figures; `gpuMs`: the graphics card's own milliseconds a picture, its shadow included, by the
card's timer (null where the browser has none; a card that is little used runs slowly to save power, so compare only like with like); `drawCalls` and `triangles`: the renderer's counters per picture, middle and
most (the sun's shadow map is drawn in every second picture); `gpu`: the graphics card as the browser names it; `hidden`, `focused`: whether
the page was hidden or without focus (a browser may slow such a page); `metres` moved.

**What the frame figures are worth headless** (`run.ts`, 20 December, Apple M2): the page counts as shown and focused and is not slowed,
but pictures come at most 60 a second, as on a 60 Hz screen: the frame time stands at 16.7 ms whenever a picture takes less, so it shows only
frames that take longer (a hitch, a slow place). How much room is left below 16.7 ms is in `drawMs` (the page's own work per picture) and
`gpuMs` (the graphics card's). On the PC (RTX 4090, a 200 Hz screen) pictures come up to 200 a second: its frame times say nothing about a visitor's computer.

## The sweep: faults found without a browser

```
bun worlds/norway/lab/sweep.ts [--map national|nine|trial] [--sample 30] [--seed 1] [--jobs 2] [--compare <earlier run.jsonl>] [place | east,north | i/j ...]
```

It builds squares of a map (the national one unless `--map` says another) in Bun with the page's own builder code (`make`, `prepare`, `square` at the middle detail, as a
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
| builders | 4 | 1 to 8, whole | after rebuild | The most builders (workers) beside the page; fewer where the computer has few cores (three with 8 to 11, two with fewer). Started when the page opens: a change shows after lab.rebuild(), also before the first go. |
| firstBuilders | 2 | 1 to 8, whole | now | How many of them make squares before the first picture after a go (with four or more builders all do, as the computer has cores to spare): more would take cores from the page and from the square the visitor stands in, and the picture would come later. |
| heightLevel | 15 | 10 to 16, whole | after rebuild | The finest level of height tiles asked for; each level halves the cell, 15 is about a metre. Outside the release the address may set it (?level=). |
| heightTiles | 48 | 4 to 128, whole | after rebuild | Height tiles each builder keeps between squares, about 1 MB each; 48 hold about two squares' worth. |
| keepMost | 2 | 0 to 50 | after rebuild | Gigabytes of finished scenery the visitor's browser keeps for the next time (./store.ts); a place is about a third of one. Over it the squares made longest ago go. Nothing is kept by the lab's page this way. |
| reach | 1000 | 250 to 4000 | now | Metres: squares nearer than this to the visitor, or to where they will be, are built. |
| slack | 100 | 0 to 1000 | now | Metres beyond the reach before a square is let go, so that standing on the line changes nothing. |
| firstReach | 150 | 50 to 4000 | now | Metres: the hands are given after a go once what is in view nearer than this stands, coarse or fine; the rest of the reach comes after it, nearest first. |
| coarseFirst | 40 | 0 to 4000 | now | Metres: before the hands are given, a piece in view farther off than this and within firstReach is made coarse first and finer after that; every other piece at once as it stays. |
| horizon | 35000 | 0 to 45000 | after rebuild | Metres out to which the far land lies round the visitor (./far.ts); 0: none. |
| ahead | 5 | 0 to 30 | now | Seconds ahead the visitor's way is looked at: what is asked for now must stand when they come. |
| fullAsk | 110 | 20 to 1000 | now | Metres: a piece nearer than this is asked for in full detail (keep it below fullDrop). |
| fullDrop | 135 | 20 to 1200 | now | Metres: a piece in full detail further than this goes back to the middle detail. |
| gardenAsk | 330 | 50 to 3000 | now | Metres: a piece nearer than this is asked for in the middle detail (gardens, houses; keep it below gardenDrop). |
| gardenDrop | 370 | 50 to 3500 | now | Metres: a piece in the middle detail further than this goes back to the far detail. |
| fade | 600 | 0 to 5000 | after rebuild | Milliseconds a piece fades over the one before. |
| far | 40000 | 1000 to 60000 | now | Metres: nothing further than this is drawn. |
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
- Settings for the street engine's own driving values (they live in Leitbild's engine, `packages/street` of the house), the plants' distances,
  the sky's colours, how files are asked for again (`packages/ground/ask.ts`, shared with the bake scripts).
- A builder's failed request can reach `lab.errors()` of another lab tab of the same address (they share one channel).
