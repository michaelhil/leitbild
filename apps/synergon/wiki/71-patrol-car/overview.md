---
title: "Patrol car: an estate car that drives, brakes and runs wide"
tldr: The Grovberg VIK-260, a white estate car equipped for the police, with blue lights, a driver's place and a lighter version for a distance. It drives on a practice road of its own, where one learns what blue lights change, and on the roads of the Norway page. The make and the marking are our own; the sizes and the driving numbers are those of a real car.
status: living
updated: 2026-12-25
order: 1
tags: [patrol-car, component, simulation, driving]
---

# Patrol car: an estate car that drives, brakes and runs wide

## TL;DR

- **What:** an estate car fitted out for patrol, 4.96 m long, 140 kW, four driven wheels. Make and model, Grovberg VIK-260, are fictional; it has nothing to do with the police.
- **On its own page:** a level road with two straights of 350 m, a stop line and bends of 50 m radius, dry or wet. It says at every speed how far it takes to stop.
- **On the Norway page:** choose it under *Drive with*, or open the page with `?vehicle=police-patrol-car`. B switches the blue lights.
- **Not for:** learning emergency driving. Nobody from the police has tried it.

![The patrol car on its practice road, blue lights on](../img/police-patrol-car/blue-lights.jpg)
*The practice road. The two halves of the blue lights flash in turn, twice a second; who has asked the computer for less movement sees them burn steadily.*

## Driving it

`/components/#police-patrol-car?tab=run`. The simple way: W A S D or the arrows, Space to brake, 1 or B for the blue lights, C changes the view. A careful driver then sits at the wheel: 50 km/h at most, 90 with blue lights, slower in a bend.
The small arrow at the right of the bar opens all levers; with those, or a controller, one drives it oneself.

What there is to learn:

- **The stop line.** Without blue lights one stands before it. With them one may pass, but only so slowly that one could stop at once; the page says whether that was so.
- **How far it takes.** From 50 km/h 25 m, from 100 km/h 70 m, a second to react included. On a wet road 31 and 92 m.
- **The bend.** By its grip, 74 km/h is the most on a dry road and 59 on a wet one. Faster, it runs wide. Who brakes hard in the bend has less left to steer with.

## What it does, and how far it can be believed

| | The car here | Expected | Known from |
|---|---|---|---|
| 0 to 100 km/h | 10.6 s | about 10.5 s, with the police's equipment | data sheet, and our sum for the weight |
| 100 to 0 km/h | 42 m | 43 m | our sum from the grip of its tyres |
| Top speed | 179 km/h | 180 km/h | data sheet |

- **Our own estimates:** the grip on a dry and a wet road, and how fast engine and brakes answer.
- **Our own choice:** the speeds of the careful driver, and what counts as "at once" at the stop line. We found no rule that names a number for either.
- **Left out:** it never swings its tail out or spins, its body does not lean, its doors do not open, the siren is a switch without a sound, and nobody else is on the road.

## In Norway

![The patrol car on a road of the Norway page](../img/police-patrol-car/norway.jpg)
*There the street engine drives it, as every vehicle: it keeps to the road and to gentler limits, and knows nothing of grip. With blue lights it drives faster than the road's limit.*

## Its marking

White, one blue band, and the word POLITI in plain letters of our own; no emblem. Two reasons: the law forbids the use of a public emblem, or of anything easily mistaken for one, without leave; and the police claim the pattern of their cars as a registered design. The sources stand in the component's facts (`marking`).
This is our own reading of the law, not a lawyer's.

## How it is built

Paths are from Synergon's folder, `apps/synergon`; the shared package of facts lies two folders up, in the house's `packages/`.

| | Where |
|---|---|
| Its facts and their sources | `../../packages/components/src/common/police-patrol-car/` |
| Its shapes, and the lighter version (`params/light.toml`) | `assets/police-patrol-car/`; number plates, mirrors and dials from `generator/road-fittings.ts`, which the lorries use too |
| How it drives, and its checks | `simulations/patrol-driving/` |
| The practice road, made to be shared with the fire engine | `simulations/practice-road.ts` |
| How blue lights flash | `shared/lamps.ts`; a run says which lamps are on (`lamps()`) |

Size of the model: 68,484 triangles in 37 draw calls, 1.57 MB; the lighter version, shown from 40 m on, 13,452 triangles in 28 draw calls, 0.33 MB.
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)).

In Leitbild the patrol car of the dispatch scenes names this component (`described-by`).
