---
title: "Belt conveyor: one machine at any length, and the quarry's crushing plant"
tldr: A belt conveyor for broken stone whose length, slope, belt width, foot height and cover are set on its page; every size is a whole machine again. One plain function says where each piece stands, and the 22 belts of the Halden quarry's crushing plant are copies of the same pieces. What stands beside them there is plain, and nobody can touch it.
status: draft
updated: 2026-12-24
order: 1
tags: [belt-conveyor, component, settings, quarry, norway]
---

# Belt conveyor: one machine at any length

## TL;DR

- **What:** a belt in a trough of rollers on a slim lattice girder, for stone from a crusher or a screen. Fictional; its figures come from a published worked example and a safety authority's pages, named on its card.
- **Settings, on its page:** length 6 to 60 m, slope 0 to 20°, belt 500 to 1,200 mm, height of the foot, open or covered, empty or loaded. Trestles, rollers, wires and rails follow from them. They stay in the page's link.
- **In the Halden quarry:** 22 belts, four screens, a crusher, a dark house, a platform, containers, boulders and heaps, most of them where they were measured. Only drawn: the exercise there does not know them.
- **Not for:** designing or judging a real conveyor. Its run is held against published *calculations*; no published measurement with all it needs was found.

## How a length becomes a machine

- The model file holds one **whole** conveyor at its stored size. Each part of it (a roller, a girder section, a trestle) is a row of equal copies.
- `simulations/layouts/belt-conveyor.ts` says for any settings where each copy stands. The build, the component's page and the quarry all ask this one function, so they cannot disagree.
- `simulations/layouts/index.ts` says which joints of the model are settings and not movements: the page shows them as sliders in metres or degrees, or as buttons (`viewer/src/component-move.ts`).
- When one changes, the page takes a piece out of its row and sets it down again at the new places (`shared/copies.ts`, `viewer/src/setting-rows.ts`). Cut, picking and shadow go on working.
- Another machine of this kind needs its own layout function and an entry in `simulations/layouts/index.ts`. One that also has movable parts needs more: the page measures the whole machine once and frames it by that.

**Limits.** In a scene the conveyor stands as it is stored, 30 m long; a scene refuses to change its settings. The run is of the stored conveyor too. Setting a slider takes 4 to 33 ms of work, the more the longer the belt (this PC, 24 December 2026).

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
- Under a head where the page's ground has no heap, one is drawn (six).
- `worlds/norway/plant-machines.ts` draws the rest plainly. What one of the screens (S58) is is a guess, and so is the way some belts run.
- **The lower floor is missing.** The page's height map is older than the survey the plant was measured in: where that has a floor 17 m deeper, the page still has ground. The six belts, the crusher, the screen and the boulders down there are left out, and so is what a heap covers (one belt, one group of boulders). The chain begins at the crusher on the upper floor.

![A belt fills a screen, a chute leads to the next belt](../img/belt-conveyor/screen.jpg)
*Screen S53: the belt behind fills it, its coarse stone goes down the chute.*

**What to know there.** Outside the exercise's own square a car can drive through the steel. Nobody can walk on the plant, and it makes no sound.
