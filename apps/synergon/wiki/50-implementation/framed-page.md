---
title: Pages in another page's frame
tldr: Pages that Leitbild shows in a frame - the page of Norway (`/worlds/norway/?framed`, "Ride along" on a unit's card, or driven by hand), a component's 3D model (`/components/?framed`, "Open in 3D" on a card) and, for a building, the scene it stands in - and the few messages between them. Written once, here.
status: living
updated: 2027-01-01
tags: [implementation, norway, components, contract, leitbild]
---

# Pages in another page's frame

## TL;DR

- Leitbild moves the units; this page draws them, and moves only the one a person has taken control of. Leitbild's Dispatch panel shows `https://synergon.mightwork.ai/worlds/norway/?framed` in a frame and tells it where the units are: today the one that is ridden, and any others it names are drawn as well.
- The page says `ready`, the page round it answers with `set`, again whenever a place changes (about once a second). While a person drives, the page says `at`: where the vehicle is now.
- One frame serves every ride: when nobody looks, the page round it hides the frame and says `rest`; the next `set` then finds the place still built.
- No server is involved, and nothing about a unit but its place, way, speed and the name of its model is sent.

## The messages

Out, to the page round it, each time the page has loaded and listens:

```json
{ "type": "ready" }
```

Out, while `eye.hand` is given: where the vehicle is, about once a second while it moves, and nothing while it stands. When `eye.hand` goes the page brakes it, however fast it was, and says once more, with speed 0, where it was left; or why it cannot be driven there (the nearest street is more than 30 m off):

```json
{ "type": "at", "vehicle": "a1", "at": [11.391, 59.121], "speed": 8.3 }
{ "type": "refused", "vehicle": "a1", "why": "There is no street here to drive on." }
```

Out, while a body's handle is in the person's hands (`eye.hand` with `eye.body`): what they ask of it, `"up"` or `"down"` for one step of the handle, or the `id` of one of its keys; and from anybody in a body `"sound"` for M. The page moves nothing: the page round it does it, or not, and tells it where the handle then stands:

```json
{ "type": "hand", "body": "train-8101", "does": "up" }
```

In, from `window.parent` only, and only from `https://leitbild.app`, `https://leitbild.ai` or this computer:

```json
{ "type": "set", "eye": { "from": "seat", "vehicle": "a1" },
  "vehicles": [{ "id": "a1", "at": [11.39, 59.12], "when": 1787300000000, "route": [[11.38, 59.12], [11.4, 59.13]], "next": 1, "speed": 14, "flies": false }] }
```

| Field | Meaning |
|---|---|
| `eye` | whom to be with: one of `vehicles` |
| `eye.hand` | `"drives"`: the person drives it by hand; `"waits"`: as well, but the scene is paused and nothing moves; absent: the sender moves it |
| `vehicles` | every vehicle there is now: all of them are drawn, and one that is no longer named is gone, but for the one that is sat in |
| `at` | longitude, latitude |
| `when` | when it was there, ms, by the sender's own clock; the page works out how that differs from the viewer's |
| `route`, `next` | the whole way it is on, and the first point of it not reached yet; both or neither |
| `speed` | m/s |
| `to` | where it is going, also while it is on no way; without it the end of `route` counts |
| `flies` | it goes straight through the air: drawn about 60 m over the ground while it moves, on the ground where it stops |
| `floats`, `heading` | it is on the water: it lies on the surface with its middle at `at`, pointing to `heading` (degrees from true north, to the right), on no road; `route` is not used. One that names no `model`, or one the library does not have, is not drawn at all |
| `astern` | with `floats`: it goes, or lies as it came, with its stern first. One with a seat at each end is then seen from the other one |
| `model` | the shared component that describes the unit's type, when it names one: the library's asset of that name is shown |

To be on the shore, on foot, with one of the vehicles to look for: the person stands at the road nearest to `at`, faces it as they come, and then walks where they like. They stay there when it leaves:

```json
{ "type": "set", "eye": { "from": "shore", "at": [10.6536, 59.4294], "vehicle": "ferry" },
  "vehicles": [{ "id": "ferry", "at": [10.6503, 59.4246], "when": 1787300000000, "floats": true, "heading": 18.8, "speed": 4.1, "model": "double-ended-car-ferry" }] }
```

What is shown of the special places (harbours, works: [the register](../79-geo-data/data-types.md#a-special-place-one-entry-in-the-register)) beside what always stands there, in a message of its own, at any time and again whenever it changes. A set left out is taken away. A vessel you tell takes the place of the ships of its kind in every `afloat`: tell the car ferry, and no other car ferry lies at a berth.

```json
{ "type": "places", "sets": ["<place>/incident"] }
```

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

A line and what runs on it. A sender with a railway tells its line once, after `ready`, and before the first `set` that needs it:

```json
{ "type": "line", "tracks": { "main": { "long": 1200, "at": [11.11, 59.28, 37.5, 11.12, 59.28, 37.6] } },
  "spans": [["main", 300, 320, "bridge"]], "masts": [{ "id": "a", "track": "main", "m": 700, "faces": 1, "boards": [["green", "red", "green"]] }],
  "gates": [{ "id": "g", "track": "main", "m": 500, "shutsS": 25 }] }
```

| Field | Meaning |
|---|---|
| `tracks` | by id: the length in metres, and places evenly along it: longitude, latitude, height above the sea of the top of its sleepers, m |
| `spans` | track, from, to (m): there it lies on a `bridge` or in a `tunnel` |
| `signs` | need not be there: three-cornered yellow boards beside the track at `m`, read as a mast is by `faces`; `points`: `"up"` or `"down"`; `says` and `small`: the large figures on it and a small one after them; without `says` a plain marker |
| `masts` | a mast with lamps beside the track at `m`; `faces` 1: read by whoever goes the way the metres count, -1 the other way; `boards`: the colours of each board's lamps from above |
| `gates` | half barriers and lamps where a road crosses; `shutsS`: how long they take |
| `gaps` | may be left out: track and metres of each gap in the rails, at points and where rails cross. Each bogie that runs over one is heard |
| `floors` | may be left out: raised floors beside the tracks that people board from. `at`: the border as the map has it, longitude and latitude in turn; `up`: m over where the wheels run; `aside`: m from the middle of a track to the edge. A border that lies at a track is brought to that distance; a floor at a track in a tunnel is not drawn. The page puts people who wait on it, behind its white line, by itself: they are scenery, always the same ones on the same floor. When a body there has its doors open, some get off and most of those near by get on (`worlds/norway/waiting.ts`) |

The rails stay where they are told, and the map's own things give way: its rails under a told track are left out, no tree stands within 6.5 m, and a house is cut off 2.6 m from the middle of a track, because the map draws houses and rails each a little off. A bridge over the open track leaves 5 m free over the rails: the map says that it crosses, but the ground at its ends is often the foot of its ramp or stairs. All of this is in `worlds/norway/course.ts`.

After that `set` may hold, up to five times a second, `rate` (how fast the sender's clock runs, 0 paused), `lit` (by mast, a letter a lamp: `d` dark, `l` lit, `b` blinking), `shut` (the gates that are shut) and:

| Field | Meaning |
|---|---|
| `bodies` | what runs on the line: `id`, `way` (the pieces of track it is on and comes to: id, from, to), `front` (m along `way`), `run` (m run in all), `speed`, `gain` (m/s, m/s²), `long` (m), `pull` (what pulls or brakes it now, whoever asked for it, from -1 to 1: it is what is heard; without it, `gain` says), and `model`: the component of the library that is drawn for it (its cars each on their own bogies); without one a plain stand-in; `open: true` while its doors are: the page opens those on the side where a floor lies |
| `eye.from: "body"`, `eye.body` | to be in the front of one of these |
| `eye.sound` | with a body: `true` while it is to be heard. Its motors' tones come from facts of its component (`worlds/norway/line-sound.ts`); the frame needs `allow="autoplay"`. M asks the sender to turn it on or off: out goes `does: "sound"` |
| `eye.hand` | with a body: its handle is in the person's hands. `at`: where it stands, -1 (brake) to 1 (power); `says`: the same in words; `keys`: up to five buttons, each `id`, `label` and `key` (`Space`, `Backspace` or a letter that is not W, A, S, D, C or M; `Space` is for what brakes the body to a stand and nothing else, as it does in every vehicle here); one with `sounds: "horn"` is a horn for as long as it is held |
| `eye.desk` | with a body, also for who only rides: what stands on the two screens before the driver, the left one's rows and then the right one's, four each at most. A row: `says` (a word), `is` (its figure), and if there is one `more` (what goes with it), `marked: true` (it asks for the eye), `lamps`: `colours` from the top down and `lit`, a letter for each: `d` dark, `l` lit, `b` blinks. The page works nothing out; without `eye.desk`, or with one in another form, the screens stay dark |

The page knows no railway: which way a route is set, what a lamp means and when a gate shuts is the sender's. A `line` that is not in this form, or names a track it does not have, is ignored whole.

In, when nobody looks at the frame any more, while the page round it keeps it for the next time:

```json
{ "type": "rest" }
```

The page then draws, moves and builds nothing, forgets every vehicle it was told of, who was sat in and a hand that was asked for, and keeps the ground and all that stands on it. It answers nothing. The next `set` is taken as if it were the first, but `ready` is not said again: what is told there may be another vehicle, or the same one elsewhere. A hand that was given is not taken back with a last `at`: the vehicle was last at the place of the `at` before. A page that was told a `line` does not rest. One whose map has failed loads again instead, and says `ready` when it listens.

Another vehicle or car in `eye` than before has the same effect as a `rest` just before it: nothing of the ride before is waited for, also while its place is still being built.

A message that is not in this form is ignored, and so is a single vehicle that is not; another vehicle in `eye` changes the seat. New fields and new kinds of `eye` may be added; a page that does not know them ignores them.

## What is drawn

- **From behind the vehicle,** until the button in the bar (or C) goes to the driver's seat.
- **The camera** is moved by the mouse (drag to look round, the wheel for nearer and farther), by the slider at the right edge, and by the bar's round stick "Look" on the arrow keys, the same whether one rides or drives. From behind it goes round the vehicle and stays there while one rides; from the seat, and from behind while one drives faster than 10 km/h, the look comes back by itself a second after it was let go. W A S D never move the camera.
- **By hand:** the same bar then holds the vehicle's own levers: on the road those of Drive (W A S D, Space stops, F lets it drive itself, and then Q and E take the next road left or right), in the air those of Fly (W and S ahead and back, A and D turn, I and K up and down). The camera looks straight ahead as the person takes over. The vehicle first comes to rest where the sender stopped it. When it is given back it stays where it was left until it is told a way again.
- **A body's handle:** W is one step towards power, S one towards brake, and on for as long as one is held, with a rest where the body rolls (`at` 0). The bar draws the handle where the sender says it stands, and its keys as buttons. A and D do nothing.
- **Where it is going:** a tall mark with the distance on it stands on the place. It is drawn over everything, as large from any distance, and at most 800 m away.
- **2.5 seconds behind the sender:** a second to the next place, a second the motion is evened out over, half a second for the line. With less the picture jerks at every place.
- **On the water:** a vessel lies on the surface of the sea or lake the map has there, goes evenly between two words, and after a silence sets off a second before the next one: a sender need say nothing while it lies still. More than 1,000 m between two words put it there. It is drawn out to 150 times its length, also where no square stands. From behind it is seen from a little more than its length away. One that sails while nothing is heard of it, for a minute or a lost connection, is then put where it has come to. It cannot be steered here: a hand asked for is refused in words. It opens only once the country round it stands: one sent on at many times its speed may have to slow down first. And it pitches, rolls and leaves a wake in no way yet.
- **On the road:** the way told is another copy of the roads than this map's, so the vehicle goes in the right-hand lane of this map's nearest road that runs the same way, at most 14 m off; where there is none, on the line told.
- **Every vehicle told of**, on land or in the air, that is within the page's reach (`settings.reach`) and whose ground stands, each on its own way and all at one moment. They know nothing of each other: two told to stand at one point stand in one another.
- **The cars of the traffic:** at most 60, the three bodies that also stand parked, each going where it is told in even bends, with turning wheels and brake lamps. They stand on this map's roads and take no notice of the vehicles.
- **A told line** is laid into the ground before the squares are built: the ground comes level to it for 3.4 m on each side, a road that crosses is eased up to it over 16 m, trees within 6.5 m are gone, the map's own rails there are left out, and a tunnel opens the hill as a road's does. Rails, sleepers, bridges, masts and wire are drawn along it.
- **What runs on a line** is drawn where it is said to be, not 2.5 seconds behind: it runs on by its speed for at most 1.5 seconds after a word, eases into the next one, and never goes backwards. A body with a `model` is drawn as that component of the library, every car on its own two bogies (`worlds/norway/consist.ts`: which marks and signals a train's model needs); without one, and until it is there, as a plain stand-in. One that does not come is asked for again every 15 seconds; one whose length is not the body's is not drawn, for its end would lie where the sender has no train. The page says either in the console.
- **The vehicle:** the library's asset the unit's `model` names, its lighter version from 40 m on where it has one; without one, or while the library does not have it, the ambulance on the road and the surveillance aircraft that takes off upright in the air.
- **Until the first picture** the page says what it is doing ("Loading the map …", "Waiting for the ride …", "Building the place from the map …"), and after 15 seconds of that what one can do. It is the same for whoever frames it and for a visitor (`page.html`, `#wait` and `#late`). A visitor on the page itself sees the far land from above meanwhile ([process](../79-geo-data/process.md#5-at-the-visitor)); in a frame there is no such look and no way down from it, and the picture opens at the vehicle, with the far land behind it.
- **After a time out of sight** (a hidden tab is asked for no pictures, while a ride goes on without it) the last picture stays, with "Building the place from the map …" over it, until what is near the eye stands (`back.ts`, from one second without a picture).
- The page's own start map is hidden; its credits stay in sight in one line, which opens under the pointer. In a frame lower than 340 px the sticks stand in the lower corners.

## Where it is

`worlds/norway/`: `framed.ts` (the frame's side), `track.ts` (from places to an even way, and what a message may hold), `moving.ts` (one vehicle: where it stands on this map, and its model), `floating.ts` (one on the water), `others.ts` (all of them), `told.ts` (the cars of the traffic, and the ride behind one), `ride.ts` (the ride), `drive.ts` and `pilot.ts` (by hand, on the road and in the air), `chase.ts` (their one camera), `goal.ts` (the mark), `desk-screen.ts` (what stands on the screens of the desk), `course.ts` (a told line, and the ground under it), `trackway.ts` (what is drawn along it), `waiting.ts` (who waits on its floors), `bodies.ts` (what runs on it, lamps, gates, the ride in front), `stand-in.ts` (the plain train). To see several: `worlds/norway/lab/serve.ts`, then `/others`. In Leitbild: `apps/world/src/plugins/fieldwork/ui/` `RideFrame.svelte` (the one frame), `RideAlong.svelte` and `RideCar.svelte` (the heads over it) and `ride-along.ts`. `worlds/norway/check-page.ts` rides, drives by hand, rests and rides with another vehicle once in a frame before every release of the page.

If the page is ever released back to a state before `?framed`, Leitbild's button opens the ordinary start map: take Leitbild back first.

## A component's model

`https://synergon.mightwork.ai/components/?framed#reactor-coolant-pump` is the component page without its panel: the model fills the frame, with Move, Cut open, Take apart and Person in its bar. A part that is pressed shows its name and what it does over the picture. Every other address of the component page works here too, but nothing on the page leads to a job or a run. The page of a [building](buildings.md) goes on to the scene it stands in, `/?scene=<S>&framed=#open=cut`: the drawing and its bar without the panel, with the same two messages. It says `ready` as soon as it listens and from then on says itself how far it is ("Loading the scene.", "Preparing the picture."), for a whole building may take longer than the page round it waits. What is pressed shows its name over the picture.

It says two things to the page round it, and hears nothing:

| Message | When |
|---|---|
| `{ "type": "ready" }` | once the first picture stands (or its place says why there is none) |
| `{ "type": "leave" }` | Escape was pressed and no part was chosen: the page round it may close the frame |

What is chosen changes the address without adding to the browser's history, so Back belongs to the page round it. Leitbild's own numbers for the component stand beside the frame, drawn by Leitbild; nothing about the plant or the vehicle is sent here.

In Leitbild: `apps/world/src/ui/` `ComponentWindow.svelte` (the window), `SiteFrame.svelte` (a page of Synergon's in a frame). Here: `FRAMED` in `viewer/src/component-app.ts`.
