---
title: "Tipper truck: a finished truck that works"
tldr: The Grovberg ROY-320, a four-axle tipper truck of 32 tonnes that carries what the wheel loader digs. It is driven, tips its load, stands on hills and falls over; it has its finished look, and a lighter version for a distance. The make is fictional, the sizes are not. It drives and tips on the roads of Norway, and works with the wheel loader in one yard and in the Norway page's quarry: tried by tests, not by a person.
status: living
updated: 2026-12-25
order: 1
tags: [tipper-truck, component, simulation, driving]
---

# Tipper truck: a finished truck that works

## TL;DR

- **What:** a four-axle road truck with a steel body that tips over its tail: 15.1 t empty, 16.8 t of gravel, 32 t on the road. Make and model, Grovberg ROY-320, are fictional.
- **Where it stands:** it drives, reverses, tips, spills and falls over on a page of its own, it has its finished look, and it can be chosen on the [roads of Norway](#on-the-roads-of-norway).
- **With the loader:** it takes what the [wheel loader](../77-wheel-loader/overview.md) digs, in the loader's yard and in the Halden quarry of the Norway page ([below](#together-with-the-loader)). Tests hold this; no person has tried it yet.
- **Not for:** a licence, a safe slope or a decision on a site. Nobody from the trade has tried it.

![The truck tips: the body is up at 25 degrees and gravel runs out over the tail](../img/tipper-truck/tipping.jpg)
*Tipping where it stands. The heap grows until it holds stone back; then the display tells the driver to creep forward with the body up, and that empties it. With another heap ahead it says that there is no room.*

![The finished truck from the front left: yellow cab with a dark grille and the make's badge, dark steel body with yellow sides](../img/tipper-truck/look.jpg)
*The finished look. The cab's outline, the axles and the wheels follow the data sheets; the rest is the make's own.*

## Driving it

`/components/#tipper-truck?tab=run`. The simple way: W A S D or the arrows, Space to brake, 1 tips, 2 lowers, C changes the view. In the simple way a careful driver sits at the wheel, and it does not fall over.
The small arrow at the right of the bar opens all levers; with those, or a controller, one drives it oneself, and it does. Four starts: full, empty, full on a slope of 10 %, and a damp load that hangs in the body and comes all at once.

![The truck on its side after a bend taken too fast; the gravel has run out](../img/tipper-truck/fallen.jpg)
*Full, a bend at 34 km/h, the wheel turned hard.*

## What it does, and how far it can be believed

Somebody who did not build the truck wrote seventeen checks beforehand, from published documents and sums. Ten were open to the builder. Seven were kept back, and were run when the truck was finished. The seven are not in the repository, so the rows of the table that rest on them cannot be run again from it.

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

## Its look

- **The same make as the loader:** yellow, dark steel, orange rails and steps, and the same badge. It bears no real maker's mark or name.
- **The cab is one curved skin** (`generator/lorry-cab.ts`, which draws the fire engine's cab too, in other sizes). Doors, windows, grille and lamps are pieces cut from it, so that their gaps meet.
- **The steering wheel turns with the front wheels,** and the beacons on the roof turn while the body is up (our choice).
- **The version for a distance** comes from the same numbers (`[light]` in `spec/rig.toml`, `params/light.toml`). It leaves out the engine, the axles, the cab's inside, the nuts and the tread, and its windows are dark. Every joint is there, so it steers and tips as the full one. The Norway page changes from one to the other at 40 m, for any vehicle that has both.
- **Moving parts were swept for touching,** each movement alone over its whole way: steering, tipping, the last axle. Three clashes were found and mended. One was in the plain truck already: high up, the cylinder went through the foot of the body's front wall; its two pins now stand 17 cm further forward. How the truck drives does not depend on them.

![The dashboard with steering wheel, dials and screen, seen by the driver](../img/tipper-truck/seat.jpg)
*From the driver's seat. The front posts are slim, and both mirrors stand in the side windows when the driver turns their head. The mirrors show no picture; behind the truck one looks with the camera on the screen.*

## On the roads of Norway

`/worlds/norway/?vehicle=tipper-truck`, or "Tipper truck" in the list of vehicles. It starts full, with 16.8 t. **Tip** (1) and **Lower** (2) work the body; pressed again, it stops where it is.

![The truck on a road by a river, its body up, a heap of stone behind it](../img/tipper-truck/road.jpg)
*Tipping on a road of the Norway page.*

**As on its own page,** with the same numbers and the same stone:

- **Weight and slope:** full, it slows down on a hill: 37 km/h on 10 %, 28 on 14 %. Empty, it is quicker everywhere.
- **Tipping:** 30 s up, about 20 s down (the truck's fact says 20 s; the table above measured 21). The heap lies on the real ground and holds back what is still in the body, so the driver creeps forward. With the body up it goes no faster than 2 km/h. No stone is lost.
- **The last axle** steers with the front, stands straight from 38 km/h on, and lifts when there is little in the body.
- **Lamps:** head, brake, reverse and indicators.

**Not as on its own page:** the street engine drives it, which all vehicles there share.

- It does not lean on its springs, and it cannot fall over.
- Tyres never slip, and brakes and steering are those of any vehicle there.
- It drives through its own heap as if it were not there. Stone in the air is not drawn.
- Its tail knows no walls and no wires.
- An empty truck cannot be filled again: a new start, also "Another place", gives a full one.

## Together with the loader

The truck can stand in the loader's yard instead of the lorry that never moves (`join` in `simulations/truck-hauling/model.ts`). Then:

- **One ground, one count.** What the loader pours lies in the truck's body, makes it heavier at once and presses on its axles. The truck drives off with it and tips it on the same ground. Not a unit appears or is lost.
- **The loader is told what runs over the sides.** Two buckets are 17.4 t: 15.2 t stay on, 2.2 t run over the sides and count as spilt, as what falls beside does. The same holds for the lorry that never moves.
- **They do not go through each other.** The loader stops at the truck wherever it stands, and either can drive away again after they have touched.
- **The body stays down where the ground cannot take stone,** and the line says so.

Tried by tests (`together.test.ts`, and with two people in the Halden quarry `packages/place/place.test.ts`), not yet by a person.

## How it is built

Paths are from Synergon's folder, `apps/synergon`; the shared package of facts lies two folders up, in the house's `packages/`. `packages/place` is Synergon's own; `packages/street` is the house's.

| | Where |
|---|---|
| Its facts and their sources | `../../packages/components/src/common/tipper-truck/` |
| Its shapes | `assets/tipper-truck/` |
| How it moves, and its yard | `simulations/truck-hauling/`: `model.ts` the truck, `body.ts` the stone in its body, `lot.ts` the ground and the falling stone where it works alone, `yard.ts` the place |
| Its load on the roads of Norway | `worlds/norway/load.ts`; the street engine's word `pull` (`../../packages/street`) |
| The open checks | `bun simulations/truck-hauling/table.ts`; the truck's other tests in `model.test.ts` |

Size of the model: 60,160 triangles in 51 draw calls, 1.36 MB; the lighter version, shown from 40 m on, 15,916 triangles in 42 draw calls, 0.42 MB.
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)). The plan's limits were 60,000 triangles, 45 draw calls and 2 MB; since the steering wheel, tail lamps, beacons and number plates
are parts of their own, the build holds it to 52 (`budget` in its spec; the usual limit is 80). When it was built, a second of driving cost 2 ms of computing and a second of tipping 3.7; on which
machine is not recorded.

The stone uses the loader's own grid, so that both can later work on the same ground. The body's floor is a grid that tilts with it: a pillar of stone slides when the floor is steeper than the stone will lie, and leaves over the tail as wide as the gate is open.

## What is next

Loader and truck work in one real quarry, with a person in each: the Halden quarry of the Norway page, where the page offers
Loader, Truck and Invite ([the Halden quarry in the Norway page](../50-implementation/deployment.md#the-halden-quarry-in-the-norway-page)).
What is next is for people to try it: nobody from the trade has.
