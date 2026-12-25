---
title: "Container feeder ship: the large ship in the fairway"
tldr: The Grovberg FRAKT 140, a fictional container feeder of 140 m, is a component made to be met by other vessels and seen from the quay to 5 km; it carries the library's own containers, each with its weight, and floats, leans and rolls by them; sizes and pilot-card speeds come from documents of a real type, its turning and stopping are taken over from another ship and marked as assumed.
status: draft
updated: 2026-12-25
order: 1
tags: [ship, component, maritime, vessel]
---

# Container feeder ship: the large ship in the fairway

## TL;DR

- **What:** the Grovberg FRAKT 140: 140.64 m long, 21.8 m wide, 7.33 m deep in the water, 9,300 t of cargo and stores, 8,400 kW, 18 knots.
  Make and model are fictional; the sizes are those of a real type.
- **For:** the ship an automatic ferry meets in a fairway, and the ship of a port call. It is seen from outside far more than from inside.
- **It sails** on its page's Run tab, by the [vessel run](../50-implementation/vessel-run.md): empty, half full, full, or full and heavy to one side.
- **What it carries** is the library's forty-foot container, the component `freight-container-40`, up to 264 on deck and 97 in the holds, each with its own weight.
- **Know this before you use its figures:** nobody publishes a turning or a stopping trial of this type. Ours are assumed, from another design.
- **Light:** the ship is 26,500 triangles in 52 draws, 1.22 MB; the version for a distance 8,400 in 40, 0.41 MB. The limits are 150,000, 80 and 4 MB.

![The ship from ahead with a full deck](../img/container-feeder-ship/loaded.jpg)
*With a full deck: 264 forty-foot boxes, here the plain ones of the ship's own model. The red is under water when the ship sails; the picture has no sea.*

![The same ship from 5 km, enlarged](../img/container-feeder-ship/far.jpg)
*From 5 km, through a long lens. Hull, stepped stacks, white house and forecastle still tell what it is and which way it heads.*

## What it carries

![The ship at the quay in Moss with real containers](../img/container-feeder-ship/moss.jpg)
*In Moss harbour on the Norway page: the containers on deck are the same component as those in the yard behind.*

A page that shows the ship takes the container from the library and draws it as finely as the eye can tell (`packages/place/cargo.ts`):

| Box is | It is drawn as | Triangles |
|---|---|---|
| nearer than 24 m | the container's full model | 7,912 |
| nearer than 130 m | its light version | 614 |
| farther | a plain box of its size and colour | 12 |
| shut in by its neighbours | its two ends only, 158 of the 264 | |

All boxes of one kind go to the graphics card in one draw for each material. Measured on the Mac with the M2 chip, on the ship's own page, middle of the frames:

| Seen from | Boxes drawn | One picture takes | with plain boxes | with every box in full |
|---|---|---|---|---|
| far | 264 plain | 2.1 ms | 1.7 | 7.2 |
| the length of the ship | 21 light, 243 plain | 2.0 ms | 2.4 | 9.3 |
| beside it | 264 light | 2.6 ms | 2.2 | 8.5 |
| at the boxes | 49 full, 215 light | 2.0 ms | 1.7 | 9.7 |

Half a millisecond either way is the measurement's own spread. Where the container cannot be loaded, and on the pictures of the catalogue, the ship's own plain boxes stay.
On the Norway page the deck is always full and the ship lies upright on its loaded waterline. What the weights do is told in the
[vessel run](../50-implementation/vessel-run.md#a-ship-that-carries-boxes).

## How it is built

| Part | What it does | How it is known |
|---|---|---|
| Hull | The drawn hull holds the water of 13,300 t; block coefficient 0.62 | sizes *documented*; the lines are our own, *checked* against the displacement |
| Boxes | Two parts that share no box: the lower tiers alone are a half-full deck, both together a full one, neither an empty one | places and tiers *measured* on the published side view |
| House and bridge | A slim tower right aft. The eye at the conning place is 22.8 m above the water | *measured* on the side view, to about a metre |
| Fittings | Framed openings along the side, stairs and doors on the house, winches with drums, anchors, life rafts, draught figures every 0.2 m | *own drawing*, only as fine as is needed beside the ship; lashing bridges are left out, as no source shows them on it |
| Rudder | 35 degrees each way at sea speed, 60 at slow speed | 60 *documented* for a ship of the type, 35 *assumed* |
| Propeller | One, of controllable pitch: it turns one way at one speed, and the pitch gives ahead, stop and astern | *documented* |
| Lamps | Two masthead lights, sidelights, sternlight, anchor lights, two red lights (not under command), deck lights | heights *checked* against the collision regulations |

The hull is drawn solid: holds, engine room and tanks are not drawn. Places are marked for the pilot ladder on each side, both thrusters,
the eye at the conning place and on both wings, and the waterline in ballast.

![The ship with an empty deck](../img/container-feeder-ship/empty.jpg)
*An empty deck, with the sockets the boxes stand in. In truth the ship then rides about 2.5 m higher; on the Run tab it does.*

## How it behaves

| | Value | How it is known |
|---|---|---|
| Speed loaded, five orders | 3, 6, 10, 15 and 18 knots | *documented*: pilot card of a ship of the type |
| In ballast | 4, 7, 11, 16 and 19 knots | *documented*, the same card |
| Pitch from full ahead to full astern | 47 s | *documented*, the same card |
| Thrusters | 700 kW forward, 500 kW aft; little effect above 3 knots; 31 degrees a minute together, at rest | *documented*, the same card |
| Turning, rudder hard over at sea speed | 600 ± 220 m across, 520 ± 150 m ahead | *assumed*: another yard's ship of 149 m, told in ship lengths |
| Crash stop from 15.7 knots, loaded | 870 ± 250 m, 220 ± 60 s | *assumed*: the same other ship |
| Water hidden ahead of the bow, deck full | 220 m; between 145 and 390 m, as the eye's height is known to a metre only | own sum; the rule allows 281 m |

All of it is for deep water. In a shallow fairway a ship turns wider. How far the stern swings out, how slowly she still answers her rudder and
how much deeper she sits at speed were looked for and not found.

## Where it departs from the rules

The sidelights stand on the bridge wings, 20.1 m above the main deck. The collision regulations allow at most three quarters of the forward
masthead light's height, 11.6 m here. The published drawing seems to have them there, and many ships with the house aft do. From ahead, red
and green therefore show above the forward white light.

## Open

- The lamps glow as lenses. A lamp that is seen as a point of light from 5 km is not made.
- The light version keeps all colours of the boxes and so most of its draws.
- A deck officer has not looked at the ship or at how it is loaded. Twenty-foot boxes, refrigerated ones and dangerous goods are not told apart.
- The Norway page does not load, unload or lean the ship.
