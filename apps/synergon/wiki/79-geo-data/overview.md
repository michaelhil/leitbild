---
title: "Geo data: start here"
tldr: How Synergon would make 3-D scenery for any spot in Norway from open national data, merged once into one map-data archive (`facts`) beside one ground-height pyramid and built by rules in the visitor's browser. Designed and partly proven on 16–17 December 2026; being built since.
status: living
updated: 2026-12-24
order: 1
tags: [geo-data, overview, norway, scenery]
---

# Geo data: start here

**Status:** designed and partly proven in an investigation on 16–17 December 2026. The build began on the evening of 17 December, on a branch: the shared ground module is built and passes its checks except on a phone, which nobody has tried (`packages/ground`), the bake, the squares and the page are in `worlds/norway`. The page is public since 19 December.

**What exists today:** the page `/worlds/norway/`, on the public site since 19 December: drive one of the library's road vehicles (the ambulance unless another is asked for), walk or fly from any spot in Norway. All three are steered by one bar at the foot of the picture, the same one a component's machine has on its own page (`packages/bar`): each way of getting about has a table of its levers, as a machine of the library does, and the bar draws it for keys, a game controller, the mouse and fingers. It replaced a first page with 2 × 2 km of Halden alone (16 to 19 December). Other cars drive about the visitor (since 23 December): within 450 m of whoever walks or drives, and 800 m of whoever flies. They wait for somebody who stands in their lane, drive past one who has stood at the side of the road for ten seconds, and drive past the visitor's own car, which comes to the side of the road when it is left (`worlds/norway/streets.ts`, `traffic.ts`). People walk about too, up to 40 within 200 m: along the map's footways, and along the edge of quiet streets that have none. They choose their way by chance at every fork and cross a road only where a footway crosses it, or over the mouth of a side street. They step onto the road when every car that comes can still stop with ease, and the cars, the visitor's own among them, stop for them; after a few seconds the waiting cars have their turn. A car the visitor steers by hand stops before anybody on foot, on the pavement too, so nobody is hit; people walk round a car that stands in their way (the street engine's `people.ts`, `worlds/norway/folk.ts`). A footway drawn across a road is a crossing, whether or not the map gives the two a common point; one drawn on the asphalt along a road is walked beside it. On foot or in the air a visitor clicks a car or a person and rides or walks along with it, seen from behind, and comes back with "Back" (`worlds/norway/along.ts`); from their own car not yet. Nobody walks where the map leads a footway or the edge of a street through a house, or where a wall leaves no room beside the road (`worlds/norway/walled.ts`). Bridges and tunnels are not walked yet, and all wear the same cut of clothes in many colours. Their two figures were baked for the first page (`worlds/norway/people/PROVENANCE.json`); the script that baked them, and that page's guided flight and speed measure, are in git at commit `90616467` (`worlds/src`, the wiki page "Generated worlds - Halden").

## TL;DR

- **Goal:** any spot in Norway, drivable or flyable within moments, in scenery made by rules at the quality of the Halden films.
- **Data:** free, open national data only. All map data is merged once into one archive, called `facts`; the ground's heights lie beside it in a second one, the ground pyramid. Only facts are stored, never finished houses, trees or roads: the visitor's browser makes those by rules.
- **Size:** about 3.4 GB on our server for all of Norway, and 2–9 MB a minute per visitor (*estimates*; see [measurements](measurements.md)).
- **Proven:**
  - neighbouring pieces of land join without a seam;
  - the ground matches the survey it was made from;
  - the browsers tried work out exactly the same heights;
  - new land is ready in time (on this Mac, with limits);
  - real mountains show out to the horizon, 35 km off, and are the first thing a visitor sees, about a second after "go".
- **Not good enough yet:**
  - how places look;
  - telling a town from a village or a cabin area, outside the places the rules were tuned on;
  - the browser memory it needs;
  - the look of the Halden quarry.
- **Ideas for improving it:** eighteen, with what each would give and cost, in [ideas for later](future-improvements.md).

## What would happen, in one picture

```
 downloaded once (open licences)                       ground heights
 OpenStreetMap · building register · N50 land cover    Kartverket's 1 m survey, through the
 · SR16 forest · NVDB road signs and signals           open Mapterhorn height pyramid
        │                                                     │
        │  the bake: filter, join by id,                      │  z0–z12 cut once, hosted by us
        │  keep only what a rule reads                        │  z13–z15 fetched near the visitor
        ▼                                                     │
   facts: one small blob per national square km                 │
        └───────────────────────┬─────────────────────────────┘
                                ▼
  the visitor's browser (a background worker): heights, road beds, houses at rule heights,
  trees, hedges, poles, parked cars, three levels of detail
  the server's scene process: the same functions for the simulation, plus the cars and people that move
```

## The pages of this section

| Page | Read it when you want to know |
|---|---|
| [Data sources](sources.md) | which national datasets exist, their licences, sizes and what each gives; what we use and what we set aside |
| [How the data is fused](fusion-architecture.md) | the architecture: one map-data source, the ground beside it, the two tile grids, the class field, the seam rules |
| [Data types and formats](data-types.md) | what would be inside a `facts` blob, a ground tile, the class field and a site entry |
| [From download to scene](process.md) | the planned steps: download, bake, check, serve, fetch, build; updates; how to add a new source |
| [Principles](principles.md) | the philosophy behind every choice, and the owner's words it comes from |
| [Sizes, speeds and proofs](measurements.md) | the one size budget, the measured speeds, every proof with its bar and result |
| [The sea file of Norway](sea-file.md) | what the country's sea is stored as (coast and depths by the chart, fairways, lanes, marks and lights, ferry quays), how it is made and proved, and what is left out |
| [Options weighed and set aside](options-considered.md) | the designs and formats that lost, and why |
| [Ideas for later](future-improvements.md) | improvements worth doing next, with what each would give and cost |

## Where it stands (18 December 2026)

| Part | State |
|---|---|
| Design of the data and the fusion | written and fresh-reviewed during the investigation |
| Ground: accuracy, bit-equality, fetch speed | **proven** (M, E, P1), with the limits in [measurements](measurements.md#the-proofs) |
| Tiles: seams | **proven** (P2) |
| Tiles built in time, smooth pictures | **proven on this Mac** (P7): tiles served locally, light tiles, memory unlimited. Held to a laptop's memory budget, 16–18 tiles a run arrived 1.3–1.7 s late |
| Mountains to the horizon | **proven** (P6, blind review 6 of 6) |
| Signs and lights need NVDB | **proven** (S) |
| Custom site in generated land (the Halden quarry) | mechanism **proven**; look **failed** three reviews; a dig shown after 28.8 ms, two frames against one |
| Kinds of place and looks | **not at the bar** (P4, P4b, hold-outs); the label check of 17 December failed on cabin areas and gave no verdict on towns |
| Browser memory | **not at the bar:** the land around a visitor takes 1.5–1.7 GB, against 90 MB (mid-range phone), 590 MB (recent phone) or 1,100 MB (laptop) to spare. Four savings would bring it to about 300 MB (*estimate*): enough for laptops and recent phones, not a mid-range phone |
| A scene opened at a place found by name (`?place=Halden`) | **planned:** a name index baked with `facts` (N4); the link itself is the architecture's step 10 |
| The national bake, `facts`, the server copies | **built**; the first national run is the night of 18 December; the server copies wait for the owner's yes |
| Driving alone anywhere (N10) | **drives at 50 of 50 random spots and in the nine test places on this Mac** ([measurements](measurements.md#the-released-page-at-20-random-spots-19-december)); the page is built with the release and goes public at `/worlds/norway/` with it: the street engine moves the visitor's car, keys as decided (arrows tell the car, W A S D drive by hand); tunnels and bridges carry it. The library's ambulance is the car, seen from its seat or from behind ([measurements](measurements.md#the-ambulance-as-the-car-n10-18-december)). The first picture comes 4.4 s after "go" in the middle of 24 places and 10.2 s at the worst, whole ([measurements](measurements.md#the-first-picture-and-a-lost-connection-19-december); target about 10 s), and a lost connection no longer ends a visit; both go public with the next release. A wide vehicle keeps inside a narrow road by its width (19 December). All Norway is baked: 2.245 GB of facts, the forest stored once a cell ([measurements](measurements.md#the-forest-in-files-of-its-own-form-5-19-december)). The old Halden page's bar is still to come |

**Agent work** (*estimates*, from the plan):
- about 95–140 hours to the first drive anywhere without the look work, or 155–255 hours with it;
- about 290–425 hours for everything with the shared world;
- not counting the street engine's step and the two quarry steps, about 80 hours more.

## Waiting for decisions

| Decision | Who decides |
|---|---|
| The server's own copy of the fine ground: option A (z13, 3.3–4.3 GB) or B (a relay, capped at 5 GB) | the owner (B also needs a security change on the server) |
| Each national download (N50, register, NVDB, SR16, Mapterhorn z0–z12) | the owner, item by item |
| Hosting the baked files on the live server | **approved by the owner (19 December, through the coordinator):** 2.245 GB in `/srv/synergon/data/maps/`, uploaded by the coordinator when the Norway page goes public, which needs its own yes |
| The mid-range phone: shrink the page a lot, or name it unmet | the owner |
| The ground function's frame (Web Mercator metres or longitude and latitude) | the architecture session |
| Asking Kartverket before any measuring pass | the owner |
| Satellite pictures for all of Norway | the owner, later |

## The owner's words that shaped it

| When | What the owner said | What it fixed |
|---|---|---|
| 16 Dec | the investigation itself: any spot, made by rules, at the Halden films' quality | the goal |
| 16 Dec, 17:48 | "we dont want only selected regions that work" | every mechanism works for all of Norway; richer data is optional on top |
| 16 Dec, 18:05 | "take a note … what more detailed data is available in selected regions" | [regional layers](sources.md#4-richer-data-in-some-regions), never something the general path needs |
| 16 Dec, 18:27 | "could we have our own (internal) data api that can provide the right data slice ultra-fast? maybe across data sources?" | `facts`: each source joined once, one read per tile |
| 16 Dec, 18:30 | "i have other machines with more space if big data processing is needed" | a national bake or measuring pass may run there |
| 16 Dec, 19:05 | "plan for a nation-wide solution that is feasible for our setup. dont go crazy with detailed data" | a compact national baseline; the 1 m measuring pass became an optional layer |
| 16 Dec, 21:04 | "we want these sceneries to render on the fly, not for a user to wait 2h" (the owner had read an agent-work estimate as a visitor's wait) | confirmed the goal: a visitor never waits long; agent time is written "agent work, about N hours" |
| 17 Dec, 11:46 | "lift the 3gb budget … we can decide later if and how we can use sat imagery" | the forest outlines keep full detail; [satellite colour](future-improvements.md#1-satellite-colour-for-all-of-norway) later, only map-wide |
| 17 Dec, about 11:46 | "should we consilidate the meta data into a unified single data layer …?" | yes: `facts` is that layer, and the class field moved inside it ([fusion](fusion-architecture.md#one-source-of-map-data-facts)) |
| 17 Dec | "Sparse data is justified if it gives us practical value" (said about the label check's 74 test places) | [principle 10](principles.md) |

## Words used here

| Word | Meaning |
|---|---|
| tile, z15 | a square of the web map's tile pyramid; at zoom level 15 a tile is about 600 m across at 60° N |
| Web Mercator, UTM 33 | two ways to put the round earth on flat metres: the web map's, and Norway's national grid |
| `facts` | the one planned archive of map data for 3-D scenery |
| blob | the small packet of map data for one tile inside `facts` |
| ground pyramid | the ground's heights as tiles at many zoom levels, from coarse (z0) to fine (z15) |
| ring | the tiles around a visitor that are kept built, renewed as the visitor moves |
| seam | the line where two tiles meet |
| equal to the bit | exactly the same number, down to the last digit the computer stores |
| bar | the result a proof must reach to pass |
| hold-out | a place the rules were never tuned on, kept aside to test them |
| bake | merging and cutting the national data once, on our own machine, before anyone plays |
| halo | the strip of neighbouring land (100 m, or 64 m in `facts`) that a tile reads but does not own |
| digest | a file's SHA-256 fingerprint; a file served by its digest can never change unnoticed |
| CDN | a network of servers that hands out the same files close to each visitor |
| worker | a background thread in the browser, so building never stalls the picture |
| median, p95, p99 | the middle value, and the values 95 % and 99 % of cases stay under |
| blind review | a fresh reviewer judges pictures in random pairs, without knowing which is which, and writes a verdict before the key is opened |

## How things are known on these pages

- *measured*: run on a machine, with the number. This covers the wiki's *tested*;
- *checked*: read from a catalogue, a listing or a service description;
- *source*: from a cited document;
- *estimate*: worked out, not measured;
- *judgment*: an opinion;
- *design*: what the investigation proposes, not yet built or measured;
- *not verified*, *unknown*: as they say.

**Letters and numbers:** P1, P2, M, E and so on name the proofs, listed in [measurements](measurements.md#the-proofs). N1 to N18 are the steps of the investigation's build plan (`PLAN.md`, below). "The architecture's step 10" is a step of the separate architecture work on components and scenes.

Each proof's bar was written down before its result, with one exception. The ground proof's bar (M) was re-set once, after a first run against the 2026 ground failed, with its reason on record ([measurements](measurements.md#the-proofs)).

## Where the evidence is

The investigation's papers and evidence are in `work/anywhere-norway/` on the project's Mac. That folder is never committed:

| File | Holds |
|---|---|
| `SUMMARY.md` | the one-page answer |
| `REPORT.md` | the design layer by layer, every proof, risks, decisions |
| `PLAN.md` | the build steps N1–N18, with sizes |
| `DATA-MODEL.md` | the data model these pages are written from |
| `survey/open-data.md` | the full source survey, with URLs |
| `proofs/` | one folder per proof |
| `DOWNLOADS.md` | every download, with its licence and its record of URLs and checksums |
| `OWNER.md` | the owner's words, verbatim, with times |

An agent continuing this work should read this section first, then those files.
