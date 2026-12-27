---
title: "Electric regional train: driven, ridden in and heard"
tldr: The Grovberg FREM 200, a fictional Norwegian regional train of five cars, is a component that is driven from its cab on a real line in the 3D world; sizes, weight and brakes come from published documents of real trains, the look is our own.
status: stable
updated: 2026-12-24
order: 1
tags: [train, component, driving, vehicle, sound]
---

# Electric regional train: driven, ridden in and heard

## TL;DR

- **What:** the Grovberg FREM 200, five cars, 105.5 m, 240 seats, 200 km/h. A fictional train that stands for the kind that runs
  from Oslo to the towns around it. Make, model, nose and colours are invented.
- **Where:** on its own page among the components, and on a line of rails in the page of Norway when somebody tells the page of
  one ([framed page](../50-implementation/framed-page.md)). Leitbild's railway drives it between Sarpsborg and Halden.
- **What is real:** length, width, weight, power, pull, wheels, floors and doors are those of real trains, from documents; the
  fact sheet names the source of each.
- **What is not:** all 200 or so figures of the shape that no document gives are marked *assumed*: nose, desk, seats, shelves,
  lights. Nobody learns to drive a train from it alone.

![The train from the front](../img/regional-train/front.jpg)
*In the component viewer's plain light.*

## How it is built

| Part | What it does | How it is known |
|---|---|---|
| Five cars on seven bogies | Neighbours share a bogie; cars 2 and 3 have one each where they meet. Every car lies on its own two bogies, so the train bends in a curve | *documented* |
| Doors | 20, each of two leaves that move out and slide | places *measured* on a published side view |
| Curves | Fits a curve of 125 m and an S-curve of 190 m; the least room between cars is 23 mm and 30 mm | *tested* in the build; the two radii are *assumed* |
| Cab, the same at both ends | One handle to pull and brake, air brake, dial, two screens, foot pedal. The handle and the dial's needle move at both ends alike. The driver sees the track from 7.9 m ahead of the nose; the European rule asks for 15 m at most | *tested*; the desk's sizes are *assumed* |
| Colours | White, petrol blue, yellow doors | our own; see below |

The full model has 97,980 triangles in 126 draw calls. A draw call is one piece the graphics chip draws at a time
([glossary](../00-overview/glossary.md)). The usual limit is 80; a train is five vehicles, and its spec allows it 130
(`[budget]`). In the page of Norway each car is drawn by its light version from 40 m away, so from a seat only one's own
car and its neighbours are drawn in full.

![The saloon](../img/regional-train/saloon.jpg)
*The saloon. The light strips glow but do not light the room, so the ceiling looks darker than it would be.*

## How it drives

| | Value | How it is known |
|---|---|---|
| Weight, empty | 218 t | *documented* |
| Pull from standing, power | 240 kN, 4,500 kW | *documented* |
| 0 to 100 km/h with 150 people | about 31 s | own sum |
| Full service brake | 0.9 m/s², after 4.8 s | *assumed*, between two published figures |
| Emergency brake | 1.25 m/s², after 2.8 s | *documented* for a sister of five cars |

Leitbild's railway has the same figures, and a test there fails if they differ; only the weight is its own, 230 t with 150 people.

The sound is made in the page (`worlds/norway/line-sound.ts`), not recorded: rolling, motors and gears, the brake's air, and a horn; a knock from each axle where rails meet at points, the echo of a tunnel's walls, and another train going by. A train under a hill is all but silent from outside.
The tones follow from the wheel, the gear's ratio and teeth, the motor's poles and the switching of its current, all on the fact
sheet, most of them *assumed*.

![The view from the cab, at Halden](../img/regional-train/cab-at-halden.jpg)
*From the driver's seat in Halden, at the end of the trip. Map data © OpenStreetMap contributors (ODbL); heights, land and buildings © Kartverket
(CC BY 4.0).*

## Unlike any real one

Name and colours were set against the trains that run in Norway in 2026, from articles and photographs: one operator is dark green,
one pink with blue fronts, one royal blue with light slanting stripes, older trains are red and grey, and new ones anthracite with
orange doors. None was found with a white roof, a petrol blue band and yellow doors. The airport train's colours were not looked up.
Real makers' and models' names stand only in the links of the sources; the check of forbidden names now looks for them.

## Open

- The screens in the cab are dark here; on the Norway page those of the front cab show what the page round it says, and those of the rear cab stay dark. After a change of ends the driver sits in the car that now leads, and its screens are lit (looked at on a trip from Flåm past Myrdal). The air brake's lever and the buttons do not move.
- The sleeves between the cars are plain shapes, not bellows. The ceiling is too dark.
- At a platform the doors on its side open, and the people waiting there get on while some get off (`worlds/norway/waiting.ts`); how many is the page's own choice, Leitbild counts nobody. Inside, nobody is seen to walk to a seat.
- Seen from outside, a car deep in a tunnel is not drawn, and the page says "The train is in a tunnel." No snow, and no seasons at all, on the whole Norway page.
- The desk rests on one private page about a similar train; a driver has not looked at it.
