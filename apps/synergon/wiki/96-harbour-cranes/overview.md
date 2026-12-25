---
title: "Harbour cranes: a quay gantry crane, a portal slewing crane and a mobile harbour crane"
tldr: Three fictional Grovberg cranes stand for the kinds seen on the quays of the Oslofjord. Their booms go up and down, the slewing ones turn, and each has a light version to be seen from kilometres away. Nothing drives them.
status: living
updated: 2026-12-24
order: 1
tags: [crane, harbour, component, world]
---

# Harbour cranes: a quay gantry crane, a portal slewing crane and a mobile harbour crane

## TL;DR

- **What:** three components for places by the sea. They are made to be recognised from the water and to look right from 50 m.
- **They pose, they do not work:** the boom goes up and down and the slewing cranes turn. Travel, trolley, hoist and stabilisers stand still.
- **Sizes:** the gantry crane and the portal crane were checked against the national laser survey; the mobile crane follows its class's data sheet, because the real one was away on the day of the survey.
- **Weights of single parts are our own estimates.** No maker publishes them.

## The three

| | Quay gantry crane | Portal slewing crane | Mobile harbour crane |
|---|---|---|---|
| Name (fictional) | Grovberg BUKK 40 | Grovberg SVING 20 | Grovberg HAVN 100 |
| Component | `quay-gantry-crane` | `portal-slewing-crane` | `mobile-harbour-crane` |
| Stands in for | the container crane at Moss | the crane on the cargo pier at Horten | the reserve crane at Moss |
| Load | 40 t | 20 t | 100 t |
| Reach | 40 m beyond the waterside rail | 26 m from its axis | 44 m from its axis |
| Stands on | rails 15 m apart | rails 10.5 m apart | four pads, 12.5 by 12 m |
| Height with the boom at its lowest, light included | 45 m | 27 m | 35 m |
| Height of what does not go up and down | 45 m, the apex | 23 m, the frame | 30 m, the tower |
| Height, boom up, light included | 72 m | 41 m | 62 m |
| Weight | 480 t | 158 t | 300 t |

![A quay crane on four legs with a long yellow boom over the water, a stair tower and a cable reel](../img/harbour-cranes/gantry-light.jpg)
*The quay gantry crane with its boom down, in the light version that is shown from a distance.*

![A turning crane on four bent legs that meet in a level table, a white house, a yellow lattice boom](../img/harbour-cranes/portal.jpg)
*The portal slewing crane. The level table and the open tower over it are what one knows it by. Its house is white (`paint_house`); a place may give it another colour.*

![A tall white tower with round holes on a wheeled carrier, a long yellow boom pushed up by one cylinder](../img/harbour-cranes/mobile.jpg)
*The mobile harbour crane on its pads, the boom at 60 degrees.*

## Putting one in a place

- **Origin:** on the ground or the top of the rail, in the middle of the gantry crane's rails, on the turning axis of the other two. X points to the water, Z up.
- **Joints:** `J_boom` on all three, `J_slew` on the slewing cranes. Set by name; everything that hangs on the boom (stays, ropes, cylinder, hook) follows by itself, in the light version too.
- **With a ship alongside the gantry crane's boom is down; without one it is up**, clear of masts.
- **Lamps:** a red light on the highest thing that does not go up and down, and one on an arm at the boom's tip, under the word `obstacle`. The second is the crane's highest point whenever the boom is up.
- **Eye points:** `D_eye_cab` in each cab. The gantry crane's looks 35 degrees down, at spreader and quay; the other two look level.

## How the drivers get to their cabs

![A ladder from the walkway to a landing on the trolley, and a second one down to a step at the cab](../img/harbour-cranes/gantry-cab.jpg)
*Gantry crane: up the stair tower, along the bridge to the girder, and down two ladders to the parked cab.*

![A ladder from the round platform to the turning deck, where a door leads into the house](../img/harbour-cranes/portal-deck.jpg)
*Portal crane: ladders to the table, the platform and the deck, then through the house.*

![A ladder from the carrier to a landing beside the house, and a door at the tower's foot](../img/harbour-cranes/mobile-foot.jpg)
*Mobile crane: a ladder to the landing, a door in the tower, and up inside it.*

## How heavy they are to draw

| | Triangles | Draws | File | Light version: triangles | File |
|---|---|---|---|---|---|
| Quay gantry crane | 31 208 | 56 | 1.34 MB | 14 872 | 0.61 MB |
| Portal slewing crane | 16 312 | 32 | 0.68 MB | 8 076 | 0.31 MB |
| Mobile harbour crane | 16 240 | 39 | 0.65 MB | 7 856 | 0.33 MB |

The light versions keep handrails and the tower's holes and leave out wall ribs, inner cross bars, stair treads and the cab's inside. Every solid is closed, and nothing runs into anything else at any
angle that was tried: 17 of the gantry's boom, 20 of the mobile crane's, and 45 pairs of turn and boom of the portal crane. *Measured.*

## What was measured and what was not

- The national surface model, a height for every square metre, caught the gantry crane with its boom down: tip 41 m out from the waterside rail, back end 29 m behind the landside rail, rails 15 m
  apart. An earlier size, scaled from one photograph, was 10 m short. *Measured.*
- The same survey gives the portal crane's roof, 16 m over the quay, and its feet, 9 to 10.5 m apart. Its boom length is scaled from a photograph. *Measured and scaled.*
- The gantry crane's published "27 m" is taken as the lifting height under the spreader. *Judgment.*
- The stays of the gantry crane and the ropes and cylinder of the others follow the boom by a table, not by a solver. Between two rows the gantry's stay ends part by at most 5 mm. *Computed.*

## What is left out

- **Ropes:** the gantry crane's boom ropes, which grow shorter as the boom rises, and its trolley ropes. On the slewing cranes one drawn rope stands for several.
- **The gantry crane's cable loops** reach only to the parked trolley; the rail and the loops for the boom's half are not drawn.
- **The mobile crane's zigzag stair.** A ladder, a landing and a door in the tower take its place.
- **The portal crane's boom** hangs by ropes all the way; on the real one bars take over in the outer quarter.

## Does the gantry crane stand?

Our first weights put 95 % of the working crane on the waterside rail, about 48 t on a metre, over the 30 to 45 t of its class. The boom is now lighter and the machinery house heavier (58 and 45 t,
still estimates): empty, its middle lies 0.3 m landward of the middle between the rails; with 40 t at full reach 85 % lies on the waterside rail, about 43 t on a metre. *Computed from the drawn parts.*

## Where things are

- Facts and sources: `packages/components/src/common/<id>/component.toml`. Sizes: `assets/<id>/params/`. Shape: `assets/<id>/src/`; the slewing cranes share the code for boom, ropes, lamps and bogies.
