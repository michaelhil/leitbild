---
title: "Horten harbour: a place in the 3D Norway"
tldr: The ferry harbour and the cargo pier of Horten, set into the generated Norway page as data. Two ferry berths, a toll and ticket point, a pier with one crane on rails and a short row of boxes. There is no container terminal in Horten, so none is shown.
status: draft
updated: 2026-12-25
order: 1
tags: [harbour, place, norway, ferry]
---

# Horten harbour: a place in the 3D Norway

## TL;DR

- **What:** the harbour of Horten on the Oslofjord: two ferry berths, the way to them past toll and tickets, and a cargo pier with a crane.
- **How:** three data files and nothing else. They also say where the ground is a quay and where there is water under a ferry bridge. The rest of the ground, the sea, the roads, the waiting lanes and most houses are the generated Norway page's own.
- **From:** open map and height data, the port's own pages and photographs that were only looked at. [Where everything stands, and why](positions.md) names the source of each part.
- **Where it stands:** checked against open data on 2026-12-24 and drawn on the page on 2026-12-25, with components that are partly still on their own branches. An agent that had not built it compared the pictures with photographs: it reads as Horten, and nothing floats or sinks. What is missing or simplified is listed below.
- **Not for:** navigation, mooring, or any decision about the real port.

## How it looks

Drawn by the Norway page on 2026-12-25.

![Horten from the north-east, high up: the cargo pier with one crane and a short row of red boxes in front, the two ferry berths and a ferry behind, the town on the right](../img/horten-harbour/whole.jpg)

*The whole harbour from the north-east. The cargo pier lies in front, the ferry berths behind it.*

![A road runs under a light steel portal and then under a wide flat roof with two ticket booths; the sea lies on the right](../img/horten-harbour/road.jpg)

*The way in: the toll portal, then the roof of the ticket point. The ferry's waiting lanes lie beyond.*

![A white double-ended car ferry at its berth, seen across the water, the town on a low hill behind](../img/horten-harbour/ferry.jpg)

*The ferry at the south berth, from the water at about 200 m.*

![A ferry bridge between two steel towers, a quay on piles with fenders on its right, a white machine house, and low buildings behind](../img/horten-harbour/north-berth.jpg)

*The north berth without a ferry. Its quay lies on the right, seen towards land.*

![An open concrete pier with a white and yellow crane on four legs and four stacks of red boxes; ferry, green tower and town behind](../img/horten-harbour/cargo-pier.jpg)

*The cargo pier. The real one is seldom so empty.*

## What is there

| Part | What a visitor should see | Component |
|---|---|---|
| North ferry berth | A bridge pointing east, its quay on the right against a finger pier with a tower | `ferry-berth-right` |
| South ferry berth | A second bridge, pointing south-east along a pier with the terminal building | `ferry-berth` |
| Charging tower | A slim tower on the south berth's quay | `charging-tower` |
| Toll | One portal over three of the four lanes in from the main road | `toll-gantry` |
| Ticket point | A roof over the lanes, just behind the portal | `ticket-roof` |
| Cargo pier | One slewing crane near the north-east edge (its rails are not drawn), open deck, sheds on land behind it | `portal-slewing-crane` |
| Boxes | One row of 20-foot boxes, four long and up to two high | `freight-container-20` |
| A ferry (only when asked for) | A double-ended car ferry with its end at the south berth | `double-ended-car-ferry` |

The eight waiting lanes, about 300 m long, are roads of the map and are drawn with them. They are not part of this place's data.

The place has two sets: `base`, what always stands there, and `afloat`, the ferry.

## The real harbour in numbers

*Documented* by the [port's page on its cargo harbour](https://www.hortenhavn.no/godshavn/) and the [page on its ferry harbour](https://www.hortenhavn.no/fergehavn/), read on 2026-12-24:

| Quay | Length | Depth | Gear |
|---|---|---|---|
| Kai 1, the cargo pier's north-east side | 175 m | 7.5 m (the port's English page says 7.0 m) | A 20 t crane on rails |
| Kai 2, the south-west side | 135 m | 7 m | A ramp for rolling cargo, 13 m wide |
| Kai 3, the pier's end | 95 m | 6 m | None named |

- A second crane, on wheels, lifts 25 t.
- The cargo is steel, project cargo, dry bulk and general cargo. Containers are not named.
- The ferry docks more than 100 times a day, and the crossing takes 30 minutes.

## What is left out, or not as it is

- **The north berth's quay is too long.** The component's quay is 110 m; the real pier ends about 28 m sooner and there is no such quay beyond it. It also covers the southern 2 to 4 m of the mapped pier and stands 2 to 4 m farther into the basin. Towards the sea the pier behind it lies lower, by up to 0.3 m, so there is a step between the two decks.
- **The toll is simplified.** The map has four toll points side by side, 20 m from first to last, and the height survey shows one line of about 25 m. So the real one is probably a single portal over four lanes. Nobody has seen it in a picture. The component spans three lanes; the fourth, on the right, is left without.
- **The crane on wheels is missing.** No component of its size exists; the mobile crane built for Moss is of the 100 t class, far too large.
- **One hall is missing.** A new hall of about 50 × 30 m stands at the root of the cargo pier (10.49252, 59.41477). The open map lacks it, its height is not known, and a place cannot add a building.
- **One shed is taken away.** The map still has a shed of 2,500 m² on the pier's deck. A photograph of 2019 shows it; the national height data and the national map do not.
- **The pier's cargo is not drawn.** The port ships steel, project cargo and bulk, and photographs show stacks, a crane on wheels and vehicles on the deck. Here the deck is empty but for the crane and one row of boxes, so it looks larger and barer than it is.
- **Guide jetty and canopy:** the short jetty south of the north bridge and the canopy by the terminal are not drawn.
- **Quay faces are plain.** The cargo pier, the landings and the finger pier are smooth concrete walls; only the two berths' own quays stand on piles. The real cargo pier has a worn edge with a close row of tyres as fenders, and at the ferry landings the decks stand on piles.
- **Light, fences and gates** are not placed. The tall light masts behind the cargo pier are missed most: in photographs they stand out from far off. Fences are mapped only along the streets.

## Next

- Take the components off the waiting list in the place's entry as they reach the library.
