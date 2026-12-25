---
title: Moss harbour
tldr: One of the special places of the Norway page - the ferry quay with two berths and the container port south of it, placed from the open map and the open height survey. What stands there, what the three sets show, what is measured and what is assumed.
status: living
updated: 2026-12-25
tags: [norway, places, harbour, containers, ferry]
---

# Moss harbour

## TL;DR

- **One place, id `moss-harbour`:** the ferry quay in the north-west and the container port south of it, 0.9 km from end to end, on the Norway page.
- **Placed from open data only:** OpenStreetMap for the plan, the mapping authority's 1 m height survey for the crane, the stacks and the heights. Every part and its source: [positions and sources](positions-and-sources.md).
- **Three sets:** `base` always; `afloat` (a container ship and a ferry at their quays) and `incident` (a box across the port road, a stacker with its boom up) when asked for.
- **Checked:** no standing part lies in the water, on a road or in another; quays, cranes, boxes, fence, berths, the ferry and the container ship were seen on the page on 25 December 2026. The cranes, the boxes and the ships are seen from 2 km out too.
- **Not as in reality:** the inner ferry berth has its side quay on the wrong side, the yard's fence is assumed, and stacks are as on one unknown day.

## What is there

The state is that of 2026, as far as open sources tell it.

| Part of the harbour | What a visitor sees |
|---|---|
| Ferry quay | Two berths one behind the other, both open to the south, each with its bridge. Between them a guide wall of 79 m and two dolphins with walkways. The outer berth's side quay lies along the pier, with the charging tower on it |
| Entry of the ferry queue | One toll gantry over the three lanes, then a roof over three passages. The nineteen waiting lanes are the map's own roads |
| Quays | Straight concrete faces at the container quay, the small pier, the ferry quay's pier and the quay north of the yard; open water under both bridges, the outer berth's side quay and the guide wall |
| Container quay | 145 m, facing west, deck 1.9 m above the sea. On it the mark of the harbour: a gantry crane on two rails 15 m apart |
| Yard | A strip about 70 to 95 m wide between the quay and the railway, 600 m long: 30 blocks of boxes, two reach stackers, one light mast |
| Small pier south of the quay | A mobile harbour crane, the reserve |
| Way in | Two main gates side by side in the north, a gate to the ferry quay, a north gate, two lift gates |
| South end | A bulk store, 13.4 m high, 59 x 55 m |

The large shed on the ferry quay, the warehouse north of it and all other houses are the generator's, with the measured height where one was read.

## The three sets

| Set | Address | Shows |
|---|---|---|
| `base` | always | Everything that stands there. The gantry crane has its boom up (80 degrees), as a crane without a ship has; so it stood in a street picture of July 2018 |
| `afloat` | `?sets=moss-harbour/afloat` | A container feeder of 140 m along the quay with its bow to the south and a full deck, and a car ferry in the inner berth, its gate up and its flap down on the bridge. The gantry crane and the inner berth stand in place of those in `base`: the crane with its boom down over the ship, the berth with its bridge on the ferry. The outer berth stays free |
| `incident` | `?sets=moss-harbour/incident` | One forty-foot box lying across the road through the yard at the north end of the quay, and beside it a reach stacker with its boom at 55 degrees and run out 4 m |

A crane that works a ship has its boom down, one without a ship has it up. So the crane is in two files under one name: a part of `incident` goes
before one of `afloat`, and that before one of `base`. It is written whole in both, since nothing is merged.

In both survey and set the ship lies bow south and the ferry in the inner berth: that is how they lay when the height survey was flown.

## How sure it is

| What | How it is known |
|---|---|
| Berths, guide wall, dolphins, container quay, gates, houses | *Measured* on the open map; two independent maps agree within about 1.5 m |
| Quays: faces and levels | *Measured*: faces on the open map, deck levels in the height survey. The landward sides are drawn by hand, since nothing shows there |
| Toll gantry: place, direction | *Measured*: the map's three points and one line of high points in the survey are the same portal |
| Gantry crane: place, direction, rails 15 m apart | *Measured* in the height survey, about 1 m |
| Blocks of boxes: place, number of rows, height | *Measured* in the height survey: at least 65 % of every block's ground was higher than half a box, and its highest stacks are as written |
| Light mast | *Measured*: the only tall thin thing in the yard. It is 19 m high in the survey; the component is 30 m |
| Mobile crane | *Read* from one published picture of September 2022; its exact spot on the pier is *judgment* |
| Charging tower | *Judgment*: its place follows the ship's hatch. No source names the real tower's place; a small mapped house 5 m to the north is probably it, and a picture of May 2020 has a tall housing about there |
| Fence along the railway | *Assumed*: no open map has it. A street picture of July 2018 shows a fence on that side just inside the main gate; how it goes on is not seen. Drawn along the port's mapped edge |
| Fence from the main gate to the warehouse | *Judgment*: seen by eye in the same picture; its line is drawn between the mapped gate and the mapped house |
| Leaf of each gate, booths beside the lift gates, reach stackers | *Assumed*; the gates' and lift gates' places are mapped |
| The accident | Invented for exercises |

## What differs from the real harbour, on purpose

- **Dolphins.** The map has them and their walkway as one pier. The page would build a piece of it at the outer dolphin, with small boats, so the place's entry takes it out (`piers`). They stand up to 1.2 m from where the map has them, so that their fenders and the guide wall's make one line for a ferry to lie on.
- **Side quays.** Both real berths have their quay on the right as one drives ashore. The outer one has it there here too: the library's right-handed berth, whose side
  quay takes the outer 6 m of the pier. The inner one has the left-handed berth, so a side quay in the water on its west side that the real one does not have. Its real quay is the
  guide wall with the two dolphins, and a right-handed side quay of 110 m would stand inside them.
- **Charging tower.** Its arm goes straight out and cannot follow the ship, so it stands where the hatch of a ferry lying as ours does comes: 75 m out from the
  bridge's front. The small mapped house that is probably the real tower is 5 m to the north. The outer berth is free in all sets, so the arm is in.
- **Small houses on the pier.** Three stand on the map where the side quay and the tower now are. They are left out.
- **Highest stacks.** The zoning plan allows five boxes. On the day of the survey no stack was higher than four, so none is here.
- **Five blocks** beside the port road stand up to 1.15 m further from it than the survey has them: the page sets a row of poles with wires along such a road, and boxes reached into it.
- **Two mooring points** on the shore south of the container quay are left out. Each is a concrete block in the water with two narrow walkways. The map has them as piers, and the page would draw solid decks with leisure boats there. No component of the library is like them.
- **The chimney** of the works behind the railway, 75 m high on the map, is not drawn by the page. In the real view it stands out from far away.
- **The steel wall along the railway.** On the land side of the tracks stands a rusty steel wall. The page's map says only that a wall is there, so the place's entry tells its height and colour (`walls`): 3.1 m all along, the survey's median, though it is over 4 m in places. The brown is chosen by eye. From far off the page draws no walls at all.
- **Colours** of the boxes are drawn by chance from five. The survey has no colours.
- **The new electric crane** that the port has announced for 2026 is not here: no open source shows it.
- **The gates and the fence.** In July 2018 the two main gates were folding ones, and the fence beside them was plain mesh on a low concrete wall, with no barbed wire to be seen. The library's gate slides, and its fence stands on the ground and has barbed wire.
- **Pool beside the ferry queue.** Between the footpath and the guest quay by the canal the page shows open water. It is left so: the survey has the bank there falling from 2.3 m to below 0.7 m, and the quay as a deck at about 1.05 m with no ground under it.
- **The roof** at the ferry entry is the library's, 16 x 22 m; the real one is 18 x 26 m with a cut corner.
- **Step at the berths.** The bridge's own drawing has its quay at 2.20 m; the real abutments lie at 2.87 and 2.88 m. The berth is set to meet the road, so its side quay lies at 2.87 m, 0.67 m above the pier's deck beside it.

## What we do not know

- The date of the height survey. It shows a store built in 2020, so it is from 2020 or later.
- How many light masts the yard has. The survey shows one of 19 m. The picture of May 2020 has slim lamp posts along the shore too.
- The gantry crane's own drawings: rail gauge and reach are not published. The survey gives 15 m and about 41 m.
- Where the yard's fence runs beyond the main gate, or whether there is one along the railway. In a picture of May 2020 none can be made out there; a row of concrete blocks stands between the port road and the tracks. The railway was being rebuilt then.
- What the charging tower looks like. The port's page says that it was built in 2021. A picture of May 2020 already has a tall blue housing at the edge of the outer berth's quay, about where the small mapped house stands: probably the tower.

## Where things are

| What | Where |
|---|---|
| The place's entry: outline, reach, houses changed | `worlds/norway/places/register.json` |
| The sets | `worlds/norway/places/moss-harbour.json`, `moss-harbour-afloat.json`, `moss-harbour-incident.json` |
| Every part, its position and its source | [Positions and sources](positions-and-sources.md) |
| How the generator reads the country | [Geo data, overview](../79-geo-data/overview.md) |
