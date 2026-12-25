---
title: "Fire engine: drives, and works at the scene"
tldr: The Grovberg LIV-180, a Norwegian fire engine of 18 tonnes for a crew of four, with 3,000 litres of water. It is driven on a practice road, falls over in a bend taken too fast, and works at a scene in the order a crew does - pump, crew out, water, hydrant. Make and model are fictional, the sizes are not. Nobody from a fire service has tried it.
status: living
updated: 2026-12-25
order: 1
tags: [fire-engine, component, simulation, driving, emergency]
---

# Fire engine: drives, and works at the scene

## TL;DR

- **What:** a Norwegian crew engine on two axles: 13.2 t without water and crew, 16.6 t ready to go, 18 t allowed. Cab for five, 3,000 l of water, a pump of 3,500 l/min at the back. Make and model, Grovberg LIV-180, are fictional.
- **What it does:** drives, brakes, slides on a wet road and on snow, falls over; blue lights and siren; pump, one or two nozzles, water from its tank or a hydrant.
- **What it teaches:** the tank is the first water, not the last. One nozzle empties it in 13 minutes, two in six and a half.
- **Not for:** training of drivers or crews, or a decision at a fire. Nobody from a fire service has tried it.

![The fire engine from ahead: red, with yellow fields along its side](../img/fire-engine/front.jpg)
*The look is general: the colours, the words and the number to call are those usual in Norway, the pattern is nobody's own, and there is no emblem.*

## Driving it

`/components/#emergency-fire-engine?tab=run`. The simple way: W A S D or the arrows, Space to brake, C changes the view. The digits are the work: 1 blue lights and siren, 2 pump and nozzles, 3 crew, 4 water.
In the simple way a careful driver sits at the wheel and does not fall over. The small arrow at the right of the bar opens all levers; with those, or a controller, one drives it oneself, and it does.

Five starts: on the way out on a dry road, on a wet one and on snow; at the scene; on the way home with an empty tank. The road is a loop with two straights of 350 m and two bends of 50 m radius.

![At the scene: the rear hatch is open, the pump runs](../img/fire-engine/scene.jpg)
*At the scene. The hatch opens when the pump starts; behind it are pump, dials and hose reel.*

## The order of the work

A step that would be wrong is refused, and the page says why.

1. Stop, parking brake on, neutral. The siren stops by itself, the blue lights stay on.
2. Start the pump. This one cannot drive while it pumps.
3. Send the crew out. No water flows while they are on board.
4. Open one nozzle, or two. The page tells how many minutes are left; at a quarter it says to get people out if there is no hydrant yet.
5. Hydrant: within 50 m, three minutes until the hose is laid, then 1,200 l a minute.

Away again in the other order: nozzles shut, hose taken in, crew in, pump off. In the simple way the parking brake goes on by itself where you stop.

## How far it can be believed

| | The fire engine | Wanted beforehand | Known from |
|---|---|---|---|
| Turning circle | 16.0 m | 16 m | worked out from wheelbase and lock |
| 0 to 50 km/h, full; empty | 7.5 s; 6.2 s | 7 to 10 s; sooner | power and weight |
| 0 to 80 km/h, full | 19.2 s | 17 to 23 s | power and weight |
| Stops from 80 km/h: dry, wet, snow | 39, 56, 118 m | 38 to 50 m on a dry road | the grip of tyres |
| Falls in a bend of 40 m, full; empty | 54 km/h, 0.57 g; 56 km/h | 0.45 to 0.60 g | studies of loaded trucks |
| One nozzle; two; hydrant fills it | 13 min; 6.5; 2.5 | 13; 6.5; 2.5 | the litres |

- **On a wet road and on snow it slides wide and does not fall over.** In a bend of 40 m radius it warns from 39 km/h, where 54 is the end; the practice road's own bends of 50 m take a little more speed.
- **Full and empty differ little in a bend**, only 2 km/h: the water is lower than the rest. They differ more when it pulls away and stops.
- **Our own estimates:** where its weight sits, how stiff its springs are, how its engine pushes in each gear, what a road holds. No open source states them for such a vehicle.
- **Left out:** the sound of the siren (it is a switch that shows its state), water that moves in the tank, foam, water from a lake, the pressure in the hoses, what lies in the lockers, the mast, people and hoses on the ground.
- **On the roads of Norway** (`/worlds/norway/?vehicle=emergency-fire-engine`) another engine drives it, the street engine all vehicles there share. Weight, water, pump and falling over are only on its own page.

![The fire engine on a road by a river, seen from behind](../img/fire-engine/road.jpg)
*On a road of the Norway page, blue lights on. From 40 m away it is drawn by its lighter version.*

## How it is built

Paths are from Synergon's folder, `apps/synergon`; the shared package of facts lies two folders up, in the house's `packages/`.

| | Where |
|---|---|
| Its facts and their sources | `../../packages/components/src/common/emergency-fire-engine/` |
| Its shapes | `assets/emergency-fire-engine/`; the cab from `generator/lorry-cab.ts`, which draws the tipper truck's too, in other sizes |
| How it drives and works | `simulations/fire-engine/model.ts` |
| The road | `simulations/practice-road.ts`, shared with the patrol car |
| The checks | `bun simulations/fire-engine/table.ts`; the rest in `model.test.ts` |

Size of the model: 53,180 triangles in 47 draw calls, 1.67 MB; the lighter version, shown from 40 m on, 11,998 triangles in 35 draw calls, 0.43 MB.
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)).

About 30 lines of the motion are written after the [tipper truck's](../73-tipper-truck/overview.md) and stand twice. Making them one is open; nothing else waits for it.

In Leitbild the dispatch exercises' fire engine names this component as what it looks like.
