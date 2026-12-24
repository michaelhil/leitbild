---
title: "Halden cable works: the place"
tldr: The cable works west of Halden as a special place in the 3D Norway - two concrete towers seen from kilometres away, halls, yellow turntables, cable ways, a gate and a quay. Which parts stand there, how sure each one is, and what is missing.
status: living
updated: 2026-12-24
order: 1
tags: [ports, halden, cable-works, places, norway, cable-tower, turntable]
---

# Halden cable works: the place

## TL;DR

- **What makes it this place:** two square concrete towers, 122 m and about 148 m above the ground, 325 m apart, that rise straight out of factory halls beside the fjord; one bright orange hall; yellow turntables; a quay where cable is loaded.
- **What it is made of:** the page draws the ground, water, roads, tracks and buildings as everywhere else. The place adds library components and says how 30 mapped buildings differ. No picture or model of the works is baked in.
- **Where the positions are:** only in the place's files in `worlds/norway/places/`: `halden-cable-works.json` (always there), `halden-cable-works-afloat.json` (a pontoon at the quay), `halden-cable-works-incident.json` (the exercise), and the entry in `register.json`.
- **Assumed:** the line of the fence, the gate as built, and the pontoon at the quay on any given day.
- **Not seen yet:** the components are being built on other branches, and the reader that draws a place was not ready when this was written. No picture of the finished place exists.

Numbers and sources: [data and sources](data.md). The exercise: [an emergency at the cable works](exercise.md).

## 1. What stands there

Positions are metres east and north of 11.3275 E, 59.1180 N. "Map" is OpenStreetMap, "surface model" the mapping authority's laser survey with buildings and machines in it.

| Part | Asset | Where the position comes from | How sure |
|---|---|---|---|
| Older tower, red light | `cable-tower-122` | Map outline (way 448386782); height agrees with the surface model | **Measured** |
| Newer tower, red light | `cable-tower-153` | Map outline (way 1289792192) | Position **measured**; the light is **assumed**, as a tower of this height must carry one |
| Turntable by the newer tower | `cable-turntable` | Map outline (way 1020776914), 38.5 m across; turned so that its loading tower stands where the surface model shows a high structure | **Measured** |
| Turntable by the older tower | `cable-turntable` | Map outline (way 1020776920), 36 m; turned the same way | Position **measured**, size 2 m too large |
| Turntable at the east shore | `cable-turntable` | Map outline (way 1020776921). It is 32 m across; the component is 38 m, so it is set 5 m further south to keep clear of the cable way | Size 6 m too large, turn **assumed** |
| Three small turntables beside the public road | `cable-turntable-22` | Surface model only: they are not on the map | Position **measured** to about a metre, turns **assumed** |
| Four runs of cable way | `cable-roller-way` | Surface model: raised ways 8 to 12 m above the yard | Lines **measured**, ends to about 6 m. The posts are the component's own, set clear of the roads |
| Gate, standing open | `sliding-gate` | Where the map's public road ends and the closed works road begins | **Assumed** on that line |
| Guard booth, barrier up | `guard-booth` | South side of the road, before the gate. A booth and a barrier across the road were *seen* in a street picture of October 2019, before the new building stood | Kind **seen**, today's place **assumed** |
| Fence, 18 runs | `security-fence` | Along the mapped outline of the works in the north and west, and beside the public road | That there is a fence is **documented**; its line is **assumed** |
| Pontoon with a turntable (`afloat`) | `turntable-barge` | Along the mapped quay front. The surface model shows a flat vessel with a turntable there on the day of the survey | Berth **measured**; the vessel is an example, 91 m long, and reaches past both ends of the 53 m quay |

The gate and the barrier stand open so that one can drive from the public road to the quay and to the foot of both towers.

## 2. Buildings

All 24 halls and offices are on the map with their outline but nearly all without a height. The place gives each its height from the surface model and a colour judged by eye from photographs. Six mapped outlines are taken away: the two towers and three turntables, where a component stands, and the round outline west of the office (way 1020776916), where the surface model shows only rings on the ground.

- **The orange hall** is way 614506130, by the quay, 33 m high. An earlier note took it for the hall north of it (way 1020777089, 27 m, white). An aerial photograph and one from the marina in the west show which is which: seen from the west the order is tower, white hall, orange hall, round-ended south hall, and only this reading gives it.
- **The round-ended south hall** (way 614506135) and **the roofed turntable** beside it (way 614506134, a low cone) close the works towards the fjord.

## 3. Ground, quay and railway

- The yard lies 3 to 6 m above the sea. Parts stand on the ground the page draws; no height of its own is written.
- The quay front is 53 m long, faces south-east and has about 6.7 m of water alongside.
- The main line passes 34 m north of the older tower and about 5 m above the yard, and goes into a tunnel just east of it. The siding ends inside the works, just past the gate line; the fence leaves a gap for it.

## 4. What is missing or not right

- **Half of the big hall in the east.** The map has only its northern part (way 614506138). The round outline of the turntable that now lies under its southern part (way 1020776922) is drawn as high as the hall and stands in for it. A place cannot add a building.
- **The orange hall's low front.** The map has one outline for a 33 m hall and a front of about 12 m; the page draws all of it 33 m high.
- **A new building beside the public road**, 330 m west of the gate, is not on the map.
- **Two arched cable guides** on a roof near the office, about 30 m above the ground: part of the outline from the road. No component exists.
- **The ships.** A cable-laying ship with its own turntable is the usual sight at the quay. No component exists.
- **The new building's ground.** The national terrain model still shows sea under part of it (near -240, 0): the fill is newer. The page may draw water there.
- Three smaller round things in the south-west, drums and yard goods, and the car park are not placed.
