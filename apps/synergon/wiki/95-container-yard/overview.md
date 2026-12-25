---
title: "Container yard: boxes, reach stacker, fence, gate, booth and mast"
tldr: Seven components that turn a flat area into a container yard seen from road, rail and water; two boxes from one generator, a reach stacker that is posed by two joints, and four simpler things around them. Sizes come from published documents, make and colours are invented.
status: stable
updated: 2026-12-24
order: 1
tags: [container, yard, harbour, component]
---

# Container yard: boxes, reach stacker, fence, gate, booth and mast

## TL;DR

- **What:** `freight-container-40`, `freight-container-20`, `reach-stacker`, `security-fence`, `sliding-gate`, `guard-booth`,
  `yard-light-mast`. All stand under *Harbour and yard* among the components.
- **What for:** a port's container yard as one sees it from the road, the railway and the water, 50 m to 1 km away, some of it in
  hundreds. Nobody works on these things here: none has a run, a job or parts to take out.
- **What is real:** the main sizes, from standards, makers' data sheets and a port authority's security guide. Each fact sheet names
  its sources.
- **What is not:** make, models and colours are invented. Where no document gives a size, the parameter says so.
- **Left out:** marks and numbers on the boxes, cooled and extra high boxes, terminal tractors, and a stacker one can drive.

![A yard from fifty metres](../img/container-yard/fifty.jpg)
*From the road, fifty metres off: the light versions, as the page of Norway draws them beyond forty metres.*

## The two boxes

One generator (`assets/freight-container-40/src`) draws both; the twenty-foot asset hands the same files on and brings its own
numbers. What both share (width, height, corner fittings, ribs, colours) is stated once, in the component `freight-container`, on
which both build. A parameter that repeats such a number names the fact, and a test compares them.

- **Origin:** on the ground, in the middle of the footprint. The doors are at -X. `D_top` lies 2.591 m up, where the next box stands.
- **Colour:** all paint is white in the model, in materials whose names begin with `paint`. A page multiplies a colour onto each box;
  the locking bars come out as a darker shade of it. The five colours are a fact of the component.
- **Ribs** repeat every 278 mm and are 36 mm deep on the sides, as documented. In the light version each is one plain fold, at the same
  distance, so that a box keeps its look when the page changes from one to the other.
- **Doors:** four locking bars and level ribs. They stay shut.

## The reach stacker

![The stacker carrying a box](../img/container-yard/carry.jpg)
*Carrying a box just over the ground.*

![The stacker setting a box on the third tier of the third row](../img/container-yard/stacker.jpg)
*Setting one on the third tier of the third row, over a box in the second. The first row is empty here.*

Origin on the ground under the front axle, X ahead. Two joints are set by hand or by a scene: `J_boom` (0 to 60°) and `J_telescope`
(0 to 7 m). The spreader stays level by itself, and the two lift cylinders follow as a linkage. `D_load` lies where the held box's top is.

Boom in degrees and telescope in metres for a box in a stack:

| Tier | First row | Second row | Third row |
|---|---|---|---|
| 1 (on the ground) | 8.6 / 0 | 7.2 / 1.85 | 5.9 / 4.35 |
| 2 | 23.5 / 0.54 | 19.9 / 2.31 | 16.4 / 4.72 |
| 3 | 35.9 / 1.68 | 30.9 / 3.29 | 26.0 / 5.55 |
| 4 | 45.4 / 3.26 | 40.0 / 4.68 | 34.3 / 6.75 |
| 5 | 52.6 / 5.13 | 47.2 / 6.39 | out of reach |

The middle of the held box is then 2.80, 4.65 or 7.15 m ahead of the origin. These are distances from the machine, not a grid on the
ground: a box is 2.44 m wide, so for the second row the machine drives closer to the first.

The first line is as low as the boom goes with a box on it: there the box stands on the ground. *Computed* from the drawing: it reaches five, five
and four boxes high, as the maker's sheet states. Right up and out its spreader hangs at 15.7 m where the sheet says 15.1, so do not set a sixth box. The boom's pins are not on that sheet. They are scaled from another maker's side view of the same class, to
about 50 mm.

## Fence, gate, booth, mast

![Fence, gate and booth](../img/container-yard/gate.jpg)
*The gate and the barrier shut, seen from outside; behind the booth the fence runs on.*

| Component | Origin | Moves or lights | To know |
|---|---|---|---|
| `security-fence` | foot of its post | nothing | One bay of 2.52 m; the next begins at `D_next`. The arms lean to -Y, outside. A run of bays ends at a gate, a wall or a turned bay: the last one brings no end post. The mesh is drawn with fewer, thicker wires; far off it is one clear sheet |
| `sliding-gate` | middle of the opening | `J_gate`, 0 to 6 m | X points the way one drives in, the leaf runs back to +Y. Its end is 5.4 m from the origin when shut and 11.4 m when open: keep that strip free |
| `guard-booth` | middle of the lane, on the arm's line | `J_arm`, 0 to 90° | Island and booth on +Y, the driver's side |
| `yard-light-mast` | on its axis | lamp word `flood` | 30 m, eight floodlights |

## What each costs to draw

| Component | Full, triangles | Light, triangles | Pieces drawn, full / light |
|---|---|---|---|
| `freight-container-40` | 7,912 | 614 | 5 / 3 |
| `freight-container-20` | 5,784 | 438 | 5 / 3 |
| `reach-stacker` | 11,196 | 2,968 | 14 / 13 |
| `security-fence`, one bay | 860 | 116 | 3 / 3 |
| `sliding-gate` | 1,160 | 716 | 3 / 3 |
| `guard-booth` | 1,004 | 908 | 7 / 7 |
| `yard-light-mast` | 1,004 | 876 | 5 / 5 |

A block of 300 forty-foot boxes is thus about 184,000 triangles in the light version. *Measured* at the build of 24 December 2026.
