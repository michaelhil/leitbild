# Sea

What every app that sails a vessel shares, as `packages/street` is for cars: pure functions and plain data, with no state, no
runtime and no types of an app. World's maritime plugin, Synergon's vessel run and the Norway page read it; it reads none of them
(`scripts/check-boundaries.ts`).

Each part lives in a folder of its own under `src/` and adds one export line to `src/index.ts`; its tests stand in `test/`.

- `src/file/` (`seaFile`): the sea file of a country: land and depth bands by the chart, fairways, traffic lanes with their flow, marks
  and lights with their sectors, ferry quays and links, the sea's levels. The file is made by one script from open data
  (`apps/synergon/worlds/norway/bake/sea.ts`) and is **not for navigation**; whatever shows it shows `sea.edition.notice` and the
  sources' credits.
  - `form.ts` is the one description of the form: the types, the cells' numbering, and what each kind means and does not mean.
    `bytes.ts` is the one writer and `read.ts` the one reader; `measure.ts` is the measuring on the sphere they share.
  - The caller brings `read(file, from?, to?)`, which returns bytes: `openSea(read)` once, `loadCell(read, sea, key)` for each cell
    of 0.1° × 0.1° it needs (`cellAt`, `cellsOf`), then `under(sea, cell, at)`, `levels(sea, at)`, `seen(mark, from)`,
    `flowAt(lane, at)`, `near(rows, at, within)`. Positions are `[longitude, latitude]` in ten-millionths of a degree (`stepsOf`).
  - It refuses, with a sentence: another form, a file whose bytes or SHA-256 differ from what `edition.json` states, a cell cut short,
    a row that names a quay the file does not hold, and a position outside the cell it was given.
  - A depth is a band for a whole area (`least` is a floor), in metres below chart zero. A lane's `flow` is derived, not read.
  - Tests: made data (`test/file/form.test.ts`) and an excerpt of the real file at two places far apart (`test/file/places.test.ts`).
- `src/vessel/`: where a vessel is, the law that moves it, its hull among others. Below.

## A vessel's motion (`src/vessel/`)

One law for every vessel. It reads a vessel's facts by the component library's names and knows no vessel by name. The caller holds the
motion (plain data) and steps it at `STEP` = 0.1 s; nothing is kept in the package. SI units; places in metres east and north of the
caller's origin; headings, courses and bearings in degrees true.

| File | Calls |
|---|---|
| `frame.ts` | `toLocal(origin, lonLat)`, `fromLocal(origin, at)`: the flat sheet, with the same sums as World's local frame; `bearing`, `range`, `ahead(at, heading, metres)`, `turnTo(from, to)`, `compass(degrees)`; `yawOf(heading)` and `headingOf(yaw)` for a page that counts radians from east; `KNOT`, `MILE` |
| `figures.ts` | `figures(stated)`: the nine figures the law holds of a vessel, from its facts, with every rule that stood in for a missing fact as a sentence in `assumed`; `FACTS` and `OPEN`: the names and units read; `stopping(figures, from)` and `turning(figures, from, through, helm)`: the trade's trials, sailed by the law |
| `law.ts` | `under(figures, at, heading, speed)`: a motion to begin with; `step(figures, motion, hands)`: the law, one step on; `order(motion, { course, speed }, delay)`, `lift(motion, "course" or "speed")`; `steersman(figures, motion, own)`: the handles that hold the orders in effect; `holds(figures, speed)`: the thrust that holds a speed; `MISSES`: what the law leaves out, as sentences for the page that shows it |
| `dock.ts` | `pilot(figures, thrusters, motion, pushed, wants)`: one step at the berth, by a law of three motions (ahead, sideways, turning) with two thrusters that push any way, and a pilot on them who keeps the vessel on a line; `DOCK_MISSES`: what this leaves out. Calm water only. `passage.ts` calls it |
| `stow.ts` | Boxes and where they stand: `spots(bays, box size, deck)`: every place; `weighed(count, seed, { tare, limit })`: boxes with an empty weight and a cargo each, the same for the same seed; `stow(places, boxes, stack limit, middle)`: heavy ones below, the sides balanced or brought to where `middle` says; `colourOf(place)` |
| `load.ts` | A ship afloat with what it carries: `floats(table, hull, weights)`: draught fore and aft, trim, heel, metacentric height and the time of a roll, from the ship's own hydrostatic table; `ballast(table, hull, weights, tanks, aims)`: the water its officers take; `laden(figures, stated, now, top)`: the law's figures for that weight and draught, its thrusters' among them; `leans(float, speed, turn)`: how far a turn lays it over; `rolled(over, rest, roll, dt)`: one step of a roll |
| `sail.ts` | `sails(stated)`, `underSail(sails, wind, heading)`: the speed a sailing vessel tends to in a stated wind; its thrust is then `holds(figures, thatSpeed)` |
| `hull.ts` | `outline(length, width)`, `placed(outline, at, heading)`, `gap(a, b)`: the water between two outlines (two points are a quay's face), `approach(a, b)`: the closest approach of two vessels that keep heading and speed, as a bridge reckons it, `passing(a, hullA, b, hullB, within)`: the least water between their hulls |
| `passage.ts` | A vessel on a route, berth to berth: `routeOf(origin, places, service speed)` from places on the map, `routeFaults(figures, route)` in words (it also sails the route there and back, and says where a vessel would miss a berth), `begins(figures, route)`, `sailOn(figures, route, voyage)` one step on, `toGo(...)`. On open water the steersman sails it by the law. The first two lengths out of a berth and the last four into one a vessel that states its thrusters sails by the law at the berth (`dock.ts`). Any other is **guided** there: it follows a drawn curve and nothing pushes it (`voyage.does.is` says `guided-out` or `guided-in`, where a docking vessel says `undocks` or `docks`). Nothing about docking can be learnt from a guided stretch. `onto(line, aside, looks)` is the one rule for closing with a line. **Orders** give the voyage as it is from then on, or in words why it cannot be: `hold(figures, route, voyage)` and `leave(voyage)`; `takeOver(voyage)` on open water, `steer(figures, voyage, { course, speed })` by whichever end leads, `giveBack(figures, route, voyage)`, which is refused where a trial sail would miss the berth; `orderedOf(voyage)`, `berthOf(route, voyage)`, `topKnots(figures)`. Nothing here knows the shore, the depth or other vessels. |

By hand: `motion = step(figures, motion, { thrust, helm })`. By orders: `motion = order(motion, { course: 90 }, delay)` once, then
`motion = step(figures, motion, steersman(figures, motion))`. It is one law: the steersman only moves the handles.

### The facts it reads

| Fact | Unit here | If nobody states it |
|---|---|---|
| `length` (over all), `width`, `displacement`, `top-speed`, `power` (what brings it to that speed) | m, m, kg, m/s, W | refused: nothing sails without them |
| `service-speed` | m/s | top speed |
| `draught`, `thruster-pull` (each, at rest, any way), `thruster-place` (how far each of the two sits from the middle) | m, N, m | no pull and no place: it is only guided at its berths; with either, all three are needed |
| `stopping-distance` (the crash stop, full astern), `stopping-speed` | m, m/s | full astern pulls as hard as full ahead; a stated distance without its speed is taken from service speed |
| `reversal-time` (full ahead to full astern) | s | the time it sails two lengths at top speed |
| `helm-time` (hard over to hard over) | s | the same |
| `tactical-diameter` (hard over at top speed) | m | `turning-circle` (the steady circle at slow speed); without both, a circle of three and a half lengths |
| `wind-speed`, `angle-close-hauled`, `speed-close-hauled`, `speed-wind-abeam`, `speed-wind-astern` | m/s, degrees, m/s | its speed table, one figure for each wind, weakest first; all five or none: without them it does not sail |

A stated stopping distance and a stated tactical diameter are sailed as stated: the figure behind each is found by sailing the trial
with the law itself. `draught` is read only for docking: this law knows no shallow water.

### What it is, and what it is not

Full ahead gains `0.6 × power / (top speed × displacement)`, the water takes way back with the square of the speed, and thrust and
helm follow their handles no faster than the vessel's own times. The rate of turn follows helm times speed over half the turning circle,
one length late. A turning hull loses way, and no vessel is pressed sideways harder than half its weight. The hull follows its own
middle line: no sideways motion, no wind, current, shallow water or thrusters. `MISSES` (`law.ts`) says all of it in the words a page
shows, and every page that sails a vessel by this law shows them.

Held against the one published pair of sea trials that was found, a container ship of 149 m (`test/vessel/trial.test.ts`, with the
sources and with what had to be assumed): stopping distance and tactical diameter are fitted; held back, the stop takes 201 to 248 s
against 234 measured, the advance is 7 % short, 10 degrees of new heading come 26 % late, the zig-zag overshoots are some two thirds
of the real ones, and with the engine stopped it runs on four times too far. None of the rules was fitted to that ship.

A truer law (three motions, thrusters, wind and current as forces, a rudder in the screw's stream, a second drag for a stopped screw)
takes this one's place behind the same calls: it adds fields to the motion, the hands and the figures.

### Who sails with it, and what each still needs

- **Synergon's vessel run** (`apps/synergon/simulations/vessel-run`): one run for every component of the role `vessel`, on a practice
  water. It is the pattern for the other two: it holds the motion, steps it at `STEP`, gives orders with a delay, draws the place
  between two steps, and shows `MISSES` and `assumed`.
- **World's maritime plugin**: the package in `apps/world/package.json`; a test of its own that holds `toLocal` against World's
  `localPointFromLonLat` at its scenes' origins (the sums are the same; nothing here may import World to prove it); the motion in its
  own Resource state, stepped at `STEP` inside its tick; an order's delay from its crew; `approach` and `passing` for what a bridge
  shows of other traffic.
- **The Norway page**: Synergon has the package already. It needs a way of going that holds a motion as its ride holds a car,
  `toLocal` from its map's origin, and `gap` against quays and marks read from the sea file (`src/file/`).
