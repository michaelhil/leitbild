---
title: "Tipper truck: a plain truck that works"
tldr: The Grovberg ROY-320, a four-axle tipper truck of 32 tonnes that carries what the wheel loader digs. It is a truck of plain shapes that is driven, tips its load, stands on hills and falls over. The make is fictional, the sizes are not. Not yet together with the loader, and not yet in the Norway world.
status: draft
updated: 2026-12-22
order: 1
tags: [tipper-truck, component, simulation, driving]
---

# Tipper truck: a plain truck that works

## TL;DR

- **What:** a four-axle road truck with a steel body that tips over its tail: 15.1 t empty, 16.8 t of gravel, 32 t on the road. Make and model, Grovberg ROY-320, are fictional.
- **Where it stands:** the first of four steps. It drives, reverses, tips, spills and falls over on a page of its own. Its shapes are plain on purpose.
- **Not yet:** the finished look, work together with the [wheel loader](../77-wheel-loader/overview.md), and the drive through Norway.
- **Light:** 14,546 triangles in 36 draws, 0.30 MB. A second of driving costs 2 ms of computing, a second of tipping 3.7.
- **Not for:** a licence, a safe slope or a decision on a site. Nobody from the trade has tried it.

![The truck tips: the body is up at 28 degrees and gravel runs out over the tail](../img/tipper-truck/tipping.jpg)
*Tipping where it stands. The heap grows until it holds the rest back; then the truck has to creep forward.*

## Driving it

`/components/#tipper-truck?tab=run`. The simple way: W A S D or the arrows, Space to brake, 1 tips, 2 lowers, C changes the view. In the simple way a careful driver sits at the wheel, and it does not fall over.
The small arrow at the right of the bar opens all levers; with those, or a controller, one drives it oneself, and it does. Four starts: full, empty, full on a slope of 10 %, and a damp load that hangs in the body and comes all at once.

![The truck on its side after a bend taken too fast; the gravel has run out](../img/tipper-truck/fallen.jpg)
*Full, a bend at 34 km/h, the wheel turned hard.*

## What it does, and how far it can be believed

Somebody who did not build the truck wrote seventeen checks beforehand, from published documents and sums. Ten were open to the builder. Seven were kept back, and were run when the truck was finished.

| | The truck | Expected | Known from |
|---|---|---|---|
| Turning circle, kerb; wall | 14.5 m; 16.2 m | 14.5 m; 16.0 m | data sheet |
| Top speed; up 10 %, full | 80 km/h; 37 km/h | 78 to 81; 31 to 40.5 | the law; worked out |
| 0 to 50 km/h, full | 15.3 s | 11 to 19 s | worked out |
| Stops from 60 km/h, full; empty | 25.6 m; 22.2 m | 23 to 37; 21 to 37 | the law and the grip of tyres |
| Body up; down | 30 s; 21 s, to 50° | 27 to 35; 15 to 24 | data sheet |
| Falls in a bend of 40 m, full | 50 km/h, 0.49 g | 0.33 to 0.60 g | studies of loaded trucks |
| Falls on a side slope, body up, load hung | 11°; 8.5° with the load 0.3 m aside | 8 to 17°; at least 2° sooner | worked out |
| Front axle, 10 t moved 2.37 m back | 5.1 t less | 4.5 to 5.6 t less | balance |

All seventeen hold, but these are to be known:

- **Two of the seven held-back checks are narrow.** With 10 t far in front the front axle carries 8.3 t, where 8.3 is the least; far behind, 3.2 t, where 3.2 is the least. The real truck may carry about 0.4 t more in front when empty.
- **One of the seven was not blind.** The circle between walls stands on the same line of the data sheet as the one the builder used.
- **One had to be done twice.** The first time 6 of the 10 t ran over the tailgate while they were poured in, so what was weighed was not the check. The truck was not changed.
- **Our own estimates:** how stiff the springs are, where the hinge sits, and how gravel slides on steel. The springs decide when it falls. No open source states them.

The stone is counted: whatever somebody does with the levers, not a unit appears or is lost. What the loader's bucket really pours was poured into the truck too: of 17.4 t, 15.2 t lie in the body and 2.2 t run over its sides, as on the loader's own lorry.

## How it is built

| | Where |
|---|---|
| Its facts and their sources | `packages/components/src/common/tipper-truck/` |
| Its shapes | `assets/tipper-truck/` |
| How it moves, and its yard | `simulations/truck-hauling/`: `model.ts` the truck, `site.ts` the stone in the body and on the ground, `yard.ts` the place |
| The open checks | `bun simulations/truck-hauling/table.ts`; the rest in `model.test.ts` |

The stone uses the loader's own grid, so that both can later work on the same ground. The body's floor is a grid that tilts with it: a pillar of stone slides when the floor is steeper than the stone will lie, and leaves over the tail as wide as the gate is open.

## What is next

Each needs the owner's yes: the finished look, still light; loader and truck in one quarry; the light truck on the roads of Norway.
