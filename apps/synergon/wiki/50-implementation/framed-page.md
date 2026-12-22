---
title: The framed landscape page
tldr: The page of Norway in another page's frame (`/worlds/norway/?framed`) - two messages with which Leitbild shows the view from the seat of a unit it moves itself ("Ride along" on the unit's card). Written once, here.
status: living
updated: 2026-12-22
tags: [implementation, norway, contract, leitbild]
---

# The framed landscape page

## TL;DR

- Leitbild moves the units; this page only draws. Leitbild's Dispatch panel shows `https://synergon.mightwork.ai/worlds/norway/?framed` in a frame and tells it where the units are: today the one that is ridden, and any others it names are drawn as well.
- Two messages: the page says `ready`, the page round it answers with `set`, again whenever a place changes (about once a second).
- No server is involved, and nothing about a unit but its place, way, speed and the name of its model is sent.

## The messages

Out, to the page round it, each time the page has loaded and listens:

```json
{ "type": "ready" }
```

In, from `window.parent` only, and only from `https://leitbild.app`, `https://leitbild.ai` or this computer:

```json
{ "type": "set", "eye": { "from": "seat", "vehicle": "a1" },
  "vehicles": [{ "id": "a1", "at": [11.39, 59.12], "when": 1787300000000, "route": [[11.38, 59.12], [11.4, 59.13]], "next": 1, "speed": 14, "flies": false }] }
```

| Field | Meaning |
|---|---|
| `eye` | whose eyes: so far only the driver's seat of one of `vehicles` |
| `vehicles` | every vehicle there is now: all of them are drawn, and one that is no longer named is gone, but for the one that is sat in |
| `at` | longitude, latitude |
| `when` | when it was there, ms, by the sender's own clock; the page works out how that differs from the viewer's |
| `route`, `next` | the whole way it is on, and the first point of it not reached yet; both or neither |
| `speed` | m/s |
| `flies` | it goes straight through the air: drawn about 60 m over the ground while it moves, on the ground where it stops |
| `model` | the shared component that describes the unit's type, when it names one: the library's asset of that name is shown |

A message that is not in this form is ignored, and so is a single vehicle that is not; another vehicle in `eye` changes the seat. New fields and new kinds of `eye` may be added; a page that does not know them ignores them.

## What is drawn

- **From behind the vehicle,** until the button in the picture (or C) goes to the driver's seat; dragging looks round.
- **2.5 seconds behind the sender:** a second to the next place, a second the motion is evened out over, half a second for the line. With less the picture jerks at every place.
- **On the road:** the way told is another copy of the roads than this map's, so the vehicle goes in the right-hand lane of this map's nearest road that runs the same way, at most 14 m off; where there is none, on the line told.
- **Every vehicle told of** that is within the page's reach (`settings.reach`) and whose ground stands, each on its own way and all at one moment. They know nothing of each other: two told to stand at one point stand in one another.
- **The vehicle:** the library's asset the unit's `model` names, its lighter version from 40 m on where it has one; without one, or while the library does not have it, the ambulance on the road and the survey aircraft that takes off upright in the air.
- The page's own start map and bar are hidden; its credits stay in sight.

## Where it is

`worlds/norway/`: `framed.ts` (the frame's side), `track.ts` (from places to an even way, and what a message may hold), `moving.ts` (one vehicle: where it stands on this map, and its model), `others.ts` (all of them), `ride.ts` (the seat). To see several: `worlds/norway/lab/serve.ts`, then `/others`. In Leitbild: `apps/world/src/plugins/fieldwork/ui/` `RideAlong.svelte` and `ride-along.ts`. `worlds/norway/check-page.ts` rides once in a frame before every release of the page.

If the page is ever released back to a state before `?framed`, Leitbild's button opens the ordinary start map: take Leitbild back first.
