---
title: "Family car: the ordinary car of a road"
tldr: The Grovberg TUR-190, an estate car with five doors, as plain as the cars one meets on any road. It has a driver's place, wheels that roll and steer, lamps, four paints and a lighter version for a distance, and it drives on the roads of the Norway page. It is the smaller car of one family with the patrol car and is drawn by the same functions, with its own sizes.
status: living
updated: 2026-12-28
order: 1
tags: [family-car, component, driving]
---

# Family car: the ordinary car of a road

## TL;DR

- **What:** an estate car with five doors and five seats, 4.67 m long, 85 kW, driven front wheels. Make and model, Grovberg TUR-190, are fictional: it stands for its kind and copies no maker's car.
- **What for:** the plain car of a scenario's traffic, and a car anybody can drive. A session page draws it for a vehicle whose scenario names the body `family-car`.
- **On the Norway page:** choose it under *Drive with*, or open the page with `?vehicle=family-car`.
- **Not there:** a practice road of its own on its component page, as the patrol car has one. Doors and tailgate do not open.

![The family car on a road of the Norway page](../img/family-car/norway.jpg)
*On the Norway page, in its grey paint. The street engine drives it, as every vehicle there.*

![The road seen from the driver's seat](../img/family-car/seat.jpg)
*From the driver's seat: the eye is 1.11 m above the road.*

## Its sizes

No single car was copied. Its sizes lie between those of two much-sold estate cars of today, which stand as sources in its facts:

| | The car here | The two cars |
|---|---|---|
| Length | 4.67 m | 4.65 and 4.69 m |
| Width without mirrors | 1.81 m | 1.79 and 1.83 m |
| Height | 1.44 m | 1.44 m, and 1.47 m with higher roof rails |
| Between the axles | 2.69 m | 2.69 and 2.70 m |
| Weight, nobody on board | 1,380 kg | 1,240 to 1,435 kg |
| Top speed | 190 km/h | 180 and 202 km/h |
| 0 to 100 km/h | 11 s | 10.9 and 11.1 s |
| Turning circle | 10.6 m | 10.4 to 10.8 m |

Its shape is that of the patrol car, which was read from pictures by eye, brought to these sizes: shorter before, between and behind the axles, narrower, and 6 cm lower over smaller wheels.

## Its paints

Grey, white, blue and red (the fact `paints`, with their colours). The model is drawn in grey. All that is painted is one material, named `paint`, so that a page gives a copy another paint by changing that one material; the model itself is one file for all four.
No page does that yet: a scenario's car is grey until a page reads its colour.

## One family with the patrol car

The patrol car is the larger car of the same make, raised and equipped. Both are drawn by one set of functions (`assets/police-patrol-car/src`): the family car calls them with its own numbers and says what differs. It is painted all over, where the patrol car has dark guards round its wheels and along its sills; it bears no band and no word; it has no blue lights and no map screen.
Their facts are two components, neither the base of the other: they differ in every size, and a component with a base may not state parts of its own.

## How it is built

Paths are from Synergon's folder, `apps/synergon`; the shared package of facts lies two folders up, in the house's `packages/`.

| | Where |
|---|---|
| Its facts and their sources | `../../packages/components/src/common/family-car/` |
| Its numbers, and the lighter version (`params/light.toml`) | `assets/family-car/` |
| The functions that draw it | `assets/police-patrol-car/src/`, called from `assets/family-car/src/` |

Size of the model: 62,644 triangles in 30 draw calls, 1.39 MB; the lighter version, shown from 40 m on, 11,772 triangles in 24 draw calls, 0.27 MB.
A draw call is one piece the graphics chip draws at a time ([glossary](../00-overview/glossary.md)). Its build takes a little over a second and 0.2 GB of memory.
