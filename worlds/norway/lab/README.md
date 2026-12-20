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
| `lab.mode(mode)` | Walks, drives or flies on from where the visitor is. | `await lab.mode("fly")` |
| `lab.settings()` | Every setting: value now, default, range, what it does, when a change shows. | `lab.settings()` |
| `lab.set(name?, value?)` | Sets one setting; without a value, back to its default; without a name, all back to their defaults. | `await lab.set("fog", 0.001)` |
| `lab.rebuild()` | Loads the page again with the settings of now and goes back to the same spot and mode: how a setting marked "after rebuild" shows. `lab.ready` then settles with what the go back says. | `lab.rebuild()` |
| `lab.state()` | Place, mode, position and heading, speed, eye height, squares built and coming, late pieces, builders busy, frames per second over the last 5 s, the bar's words, the settings changed. | `await lab.state()` |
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
