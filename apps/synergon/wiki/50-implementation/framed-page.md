---
title: Pages in another page's frame
tldr: Two pages that Leitbild shows in a frame - the page of Norway (`/worlds/norway/?framed`, "Ride along" on a unit's card, or driven by hand) and a component's 3D model (`/components/?framed`, "Open in 3D" on a card) - and the few messages between them. Written once, here.
status: living
updated: 2026-12-23
tags: [implementation, norway, components, contract, leitbild]
---

# Pages in another page's frame

## TL;DR

- Leitbild moves the units; this page draws them, and moves only the one a person has taken control of. Leitbild's Dispatch panel shows `https://synergon.mightwork.ai/worlds/norway/?framed` in a frame and tells it where the units are: today the one that is ridden, and any others it names are drawn as well.
- The page says `ready`, the page round it answers with `set`, again whenever a place changes (about once a second). While a person drives, the page says `at`: where the vehicle is now.
- No server is involved, and nothing about a unit but its place, way, speed and the name of its model is sent.

## The messages

Out, to the page round it, each time the page has loaded and listens:

```json
{ "type": "ready" }
```

Out, while `eye.hand` is given: where the vehicle is, about once a second while it moves, and once more with speed 0 where it was left when `eye.hand` goes; or why it cannot be driven there (the nearest street is more than 30 m off):

```json
{ "type": "at", "vehicle": "a1", "at": [11.391, 59.121], "speed": 8.3 }
{ "type": "refused", "vehicle": "a1", "why": "There is no street here to drive on." }
```

In, from `window.parent` only, and only from `https://leitbild.app`, `https://leitbild.ai` or this computer:

```json
{ "type": "set", "eye": { "from": "seat", "vehicle": "a1" },
  "vehicles": [{ "id": "a1", "at": [11.39, 59.12], "when": 1787300000000, "route": [[11.38, 59.12], [11.4, 59.13]], "next": 1, "speed": 14, "flies": false }] }
```

| Field | Meaning |
|---|---|
| `eye` | whom to be with: so far only one of `vehicles` |
| `eye.hand` | `"drives"`: the person drives it by hand; `"waits"`: as well, but the scene is paused and nothing moves; absent: the sender moves it |
| `vehicles` | every vehicle there is now: all of them are drawn, and one that is no longer named is gone, but for the one that is sat in |
| `at` | longitude, latitude |
| `when` | when it was there, ms, by the sender's own clock; the page works out how that differs from the viewer's |
| `route`, `next` | the whole way it is on, and the first point of it not reached yet; both or neither |
| `speed` | m/s |
| `to` | where it is going, also while it is on no way; without it the end of `route` counts |
| `flies` | it goes straight through the air: drawn about 60 m over the ground while it moves, on the ground where it stops |
| `model` | the shared component that describes the unit's type, when it names one: the library's asset of that name is shown |

The background traffic about the vehicle, when the sender has any, comes in the same message:

```json
{ "type": "set", "eye": { "from": "behind", "car": "car12" }, "vehicles": [],
  "cars": { "when": 1787300000000, "marks": [["car12", 11.39, 59.12, 90, 13.9]],
            "people": [["person4", 11.3901, 59.1201, 0, 1.3]] } }
```

| Field | Meaning |
|---|---|
| `cars.when` | when they were there, ms, by the same clock as the vehicles' `when` |
| `cars.marks` | every car near whoever is ridden: id, longitude, latitude, degrees clockwise from north, m/s; one no longer named is gone |
| `cars.people` | the people on foot near by, in the same form; left out, there are none |
| `eye.from: "behind"`, `eye.car` | to be behind one of these cars, or of these people; it has no seat and cannot be driven by hand |

A message that is not in this form is ignored, and so is a single vehicle that is not; another vehicle in `eye` changes the seat. New fields and new kinds of `eye` may be added; a page that does not know them ignores them.

## What is drawn

- **From behind the vehicle,** until the button in the bar (or C) goes to the driver's seat.
- **The camera** is moved by the mouse (drag to go round, the wheel for nearer and farther), by the slider at the right edge, and by the bar's two round sticks: the left one goes round the vehicle and stays there, the right one looks aside while it is held. On the keys: W A S D and the arrows.
- **By hand:** the same bar then holds the vehicle's own levers: on the road those of Drive, in the air a drone's (left stick: turn and climb; right stick: ahead and aside). The camera stays where it was. The vehicle first comes to rest where the sender stopped it. When it is given back it stays where it was left until it is told a way again.
- **Where it is going:** a tall mark with the distance on it stands on the place. It is drawn over everything, as large from any distance, and at most 800 m away.
- **2.5 seconds behind the sender:** a second to the next place, a second the motion is evened out over, half a second for the line. With less the picture jerks at every place.
- **On the road:** the way told is another copy of the roads than this map's, so the vehicle goes in the right-hand lane of this map's nearest road that runs the same way, at most 14 m off; where there is none, on the line told.
- **Every vehicle told of** that is within the page's reach (`settings.reach`) and whose ground stands, each on its own way and all at one moment. They know nothing of each other: two told to stand at one point stand in one another.
- **The cars of the traffic:** at most 60, the three bodies that also stand parked, each going where it is told in even bends, with turning wheels and brake lamps. They stand on this map's roads and take no notice of the vehicles.
- **The vehicle:** the library's asset the unit's `model` names, its lighter version from 40 m on where it has one; without one, or while the library does not have it, the ambulance on the road and the survey aircraft that takes off upright in the air.
- The page's own start map is hidden; its credits stay in sight. In a frame lower than 340 px the sticks stand in the lower corners.

## Where it is

`worlds/norway/`: `framed.ts` (the frame's side), `track.ts` (from places to an even way, and what a message may hold), `moving.ts` (one vehicle: where it stands on this map, and its model), `others.ts` (all of them), `told.ts` (the cars of the traffic, and the ride behind one), `ride.ts` (the ride), `drive.ts` and `pilot.ts` (by hand, on the road and in the air), `chase.ts` (their one camera), `goal.ts` (the mark). To see several: `worlds/norway/lab/serve.ts`, then `/others`. In Leitbild: `apps/world/src/plugins/fieldwork/ui/` `RideAlong.svelte` and `ride-along.ts`. `worlds/norway/check-page.ts` rides and drives by hand once in a frame before every release of the page.

If the page is ever released back to a state before `?framed`, Leitbild's button opens the ordinary start map: take Leitbild back first.

## A component's model

`https://synergon.mightwork.ai/components/?framed#reactor-coolant-pump` is the component page without its panel: the model fills the frame, with Move, Cut open, Take apart and Person in its bar. A part that is pressed shows its name and what it does over the picture. Every other address of the component page works here too, but nothing on the page leads to a job or a run.

It says two things to the page round it, and hears nothing:

| Message | When |
|---|---|
| `{ "type": "ready" }` | once the first picture stands (or its place says why there is none) |
| `{ "type": "leave" }` | Escape was pressed and no part was chosen: the page round it may close the frame |

What is chosen changes the address without adding to the browser's history, so Back belongs to the page round it. Leitbild's own numbers for the component stand beside the frame, drawn by Leitbild; nothing about the plant or the vehicle is sent here.

In Leitbild: `apps/world/src/ui/` `ComponentWindow.svelte` (the window), `SiteFrame.svelte` (a page of Synergon's in a frame). Here: `FRAMED` in `viewer/src/component-app.ts`.
