---
title: "Belt conveyor: one machine at any length, and the quarry's crushing plant"
tldr: A belt conveyor for broken stone whose length, slope, belt width, foot height and cover are set on its page; every size is a whole machine again. One plain function says where each piece stands, and the 29 belts of the Halden quarry's crushing plant, on both its floors, are copies of the same pieces. What stands beside them is plain; vehicles stop before it, and it is heard.
status: draft
updated: 2026-12-25
order: 1
tags: [belt-conveyor, component, settings, quarry, norway]
---

# Belt conveyor: one machine at any length

## TL;DR

- **What:** a belt in a trough of rollers on a slim lattice girder, for stone from a crusher or a screen. Fictional; its figures come from a published worked example and a safety authority's pages, named on its card.
- **Settings, on its page:** length 6 to 60 m, slope 0 to 20°, belt 500 to 1,200 mm, height of the foot, open or covered, empty or loaded. Trestles, rollers, wires and rails follow from them. They stay in the page's link.
- **In the Halden quarry:** 29 belts on two floors, three crushers, four screens, a dark house, a platform, containers, boulders and heaps, most of them where they were measured. A visitor's vehicle stops before them and one hears them; the exercise there does not know them.
- **Not for:** designing or judging a real conveyor. Its run is held against published *calculations*; no published measurement with all it needs was found.

## How a length becomes a machine

- The model file holds one **whole** conveyor at its stored size. Each part of it (a roller, a girder section, a trestle) is a row of equal copies.
- `simulations/layouts/belt-conveyor.ts` says for any settings where each copy stands. The build, the component's page and the quarry all ask this one function, so they cannot disagree.
- `simulations/layouts/index.ts` says which joints of the model are settings and not movements: the page shows them as sliders in metres or degrees, or as buttons (`viewer/src/component-move.ts`).
- When one changes, the page takes a piece out of its row and sets it down again at the new places (`shared/copies.ts`, `viewer/src/setting-rows.ts`). Cut, picking and shadow go on working.
- **In a scene each conveyor keeps its own settings,** with its joints' other settings (`pose.set`). They are in the panel under *Adjustments*. Its outline on the floor, in the plan, for free places and for the walls, follows from them: the `outline` in `simulations/layouts/index.ts`, asked by `shared/room-geometry.ts`. It holds the whole machine and is at most half a metre too wide.
- Another machine of this kind needs its own layout function and an entry in `simulations/layouts/index.ts`, with its outline. One that also has movable parts needs more: the page measures the whole machine once and frames it by that.

**Limits.** The run is of the stored conveyor, 30 m long. In a scene nothing checks how high a conveyor is: one may stand through a ceiling. A distance measured there to one of its parts (`measure.distance`), or somebody's look at one, goes to where the part is at the stored size. Setting a slider takes 4 to 33 ms of work, the more the longer the belt (this PC, 24 December 2026).

## The run: pull the cord

`/components/#belt-conveyor?tab=run`. Start and stop the motor and the feeder, or pull the cord. The belt is one mass on a slope. Full, it stands soon after the cord is pulled, because the stone holds it back; empty, it runs on several times as far. The guard matters more on the empty belt.

## In the quarry

![The plant from above](../img/belt-conveyor/plant.jpg)
*The plant from above, on the local page, 24 December 2026.*

- `worlds/norway/places/halden-quarry-plant.json` says for each belt where stone gets on and where it falls off, and for each other thing its place, turn and size. Only the page reads it.
- `worlds/norway/plant.ts` takes the pieces out of the conveyor's model once; all belts together are one drawing a piece. Within 45 m of the eye a belt has its full pieces, beyond that those of its light version.
- The plant begins when the page's first picture stands, and is shown when its programs are ready. So it holds up nothing before that: the first picture took 3.59 s with it and 3.56 s without in the quietest of five pairs (this PC, busy, 24 December 2026).
- `fed` and `into` in that file say which machine or belt the stone comes from and goes to. Where stone would have missed the next one, an end or a machine is moved by up to 9 m; `plant.test.ts` holds that every such belt ends over the next hopper or feed box, and that every chute is steep enough.
- Each trestle stands on the ground **as the page draws it**, which is not everywhere the measured one.
- Under a head where the survey has no heap, because it had been carted off that day, a small one is drawn (four).
- `worlds/norway/plant-machines.ts` draws the rest plainly. What two machines are is read from the survey's shapes and from what runs in and out, and may be wrong. S58 has one belt in and one out, so nothing is sorted there: it is drawn as a crusher. S16 has three belts out and none in: it is drawn as a screen on tracks that a wheel loader fills.
- **The ground is the newer survey's.** The country's height map is older and has no lower floor there. So `halden-quarry-heights.json` holds a second sheet, `land`: the whole quarry at a point every 2 m, from the national 1 m model of 2026, with the machines taken out. It is laid into the country first and the exercise's own floor on top (`packages/place/ground.ts`). The file grew from 28 to 215 kB as it is sent; the first picture took as long as before (2.7 s, two pairs, this PC, 25 December 2026).
- **Vehicles stop before it.** The page tells the street engine points round every machine, along every belt that hangs lower than 3.2 m and at every trestle, as it tells it of people on a road; every vehicle brakes for them, on its lane and off it, forwards and backwards. A belt that hangs higher is driven under. The engine itself is unchanged.
- **One hears it** (`worlds/norway/plant-sound.ts`): crushers, screens and running belts, louder the nearer and from their side, within 450 m of the quarry's middle. More than 20 dB quieter than a real plant. The button Sound and the key M switch it, and the choice is kept together with that of the machines' own pages.

![A belt fills a screen, a chute leads to the next belt](../img/belt-conveyor/screen.jpg)
*Screen S53: the belt behind fills it, its coarse stone goes down the chute.*

![The lower floor](../img/belt-conveyor/lower-floor.jpg)
*The lower floor on the local page, 25 December 2026: the crusher behind, its stone goes over a screen and up to the upper floor.*

**What to know there.** Nobody can walk on the plant, and whoever walks goes through it. Houses elsewhere on the map still stop no car.
