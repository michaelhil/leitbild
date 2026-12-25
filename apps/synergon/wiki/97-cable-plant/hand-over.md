---
title: "Cable plant: hand-over to the sites"
tldr: What a site or page needs to place the eight cable plant components - where each stands from, which way it points, what turns, which lamps are lit, how much ground to keep clear, and what is still open.
status: draft
updated: 2026-12-25
order: 2
tags: [component, cable, landmark, vessel, harbour]
---

# Cable plant: hand-over to the sites

## TL;DR

- **What:** eight components, ready to be placed. What they are and how sure their sizes are is on [the components' page](components.md).
- **Place every one by `D_floor`,** its origin: on the ground, or for the barge on the water. X points as the table says; `turn` is
  counter-clockwise from above.
- **Set only these:** the joint `J_table` or `J_reel`, and the lamp words in the last table.

## Where each stands

| Component | Origin | X points | Keep clear |
|---|---|---|---|
| `cable-tower-122` | on the ground, middle of the plan | out of the door's face | the 18.7 m of its walkways, overhead |
| `cable-tower-153` | the same | the same | 19.9 m square, and the stair outside on +Y |
| `cable-turntable` | on the ground, on the turning axis | to the loading tower | a circle of 27 m radius |
| `cable-turntable-22` | the same | the same | a circle of 17 m radius, or turn +X away from what is near |
| `turntable-barge` | on the waterline, amidships | ahead | 91.4 × 27.4 m and its fenders; 3.1 m of water |
| `cable-reel` | on the ground, under the middle of the axis | the way it would roll | flanges face +Y and −Y |
| `cable-roller-way` | on the ground, at the piece's start | along the run | 7.35 m free under it; the next piece starts at `D_next` |
| `cable-hall` | on the floor, under the middle of the **tall** hall | along the tall hall, away from the low front | 48.7 m on −X, 28.2 m on +X, 28.4 m on +Y, 15.7 m on −Y |

At Halden the older tower stands at `turn` 0 (its stair to the north) and the newer one at `turn` −28 (its door bears 118°). The
older one's `turn` was read from the shade in a photograph; it is the less certain of the two.

The hall's floor lies 4.5 m over the sea at Halden, and X points north there, 0.6° to the east of it. Its walls go 2 m down under the floor,
so that a yard that is not level needs no filling.

## What turns and what is lit

| Component | Joint | Lamps |
|---|---|---|
| Both towers | none | `obstacle`, red |
| `cable-turntable`, `cable-turntable-22` | `J_table`, −180° to 180° | none |
| `turntable-barge` | `J_table`, the same | `side` and `stern` |
| `cable-reel` | `J_reel`, the same | none |
| `cable-roller-way`, `cable-hall` | none | none |

## Asked of the pages

- **A lit `obstacle` lamp needs a least size on the screen.** The lamps are about 0.4 m across. From 5 km that is less than a pixel, and
  the red lights are what a person knows the towers by at night.

## Open

- The two big arched cable guides near the works' office, about 30 m high, are in no component.
- Which obstacle lights the real towers have, and the turntables' real capacity, is not published.
- The section's number, 97, is provisional.
