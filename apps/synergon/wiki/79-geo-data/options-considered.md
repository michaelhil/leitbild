---
title: Geo data options weighed and set aside
tldr: The designs, sources and formats weighed for Norway-wide scenery, and why each lost. Server-built tiles, a national 1 m measuring pass and prebaked 3-D meshes lost to compact baked facts plus rules in the browser; per-request ground and a full 1 m copy lost to the Mapterhorn pyramid.
status: living
updated: 2026-12-17
order: 8
tags: [geo-data, options, decisions]
---

# Geo data options weighed and set aside

## TL;DR

- **Chosen:** compact static national data baked once (`facts` plus a ground pyramid), with everything drawn made by rules in the visitor's browser.
- **Lost:** building on the server from Kartverket on request (slow, a heavy load on Kartverket, no network on the live server); a national 1 m measuring pass (0.8 TB of requests); prebaked meshes (5–10 times the bytes).
- **For the ground:** Mapterhorn's pyramid beat Kartverket per request (no service promise) and a full 1 m copy (60–120 GB).
- **Some losers stay as remedies:** a disk cache of built tiles for turning back, and a deterministic maths module if replay across machines is ever needed.

## Whole designs

| Design | What it was | Why it lost |
|---|---|---|
| **A: the server builds each tile from Kartverket's 1 m data on first request** | fine and fresh | The heaviest load on Kartverket (92 MB of heights for a cold start, about 4.5 MB/s per flyer). The live server has no network. An estimated cold wait of 18–26 s |
| **B: bake everything with a national 1 m surface pass** | measured roofs and trees everywhere | Quality hung on a 0.8 TB fetch of about 50,000 requests over 2–4 days. The owner's "dont go crazy with detailed data" (19:05). Kept as an [optional layer](future-improvements.md) |
| **C: the server cooks z15 tiles on first need** | a middle way | Its 7–12 s wait assumed 4 cores; the host has 2, and more would be a purchase |
| **Browsers measure roofs and trees from Kartverket** | no national pass | Dropped after the owner's 19:05 words. In the blind test, rules matched measured houses in Halden, while in Aurland measured heights scored higher (3.7 against 3.3), so measuring stays an optional later layer |
| **Prebaked meshes (OGC 3D Tiles)** | finished scenery per tile | 5–10 times the bytes; rebuilt at every change of look; houses alone 1.3–2.7 GB. Good only for finished models, such as a photo-made building or the quarry's ground |
| **Chosen: compact facts, rules in the browser** | `facts` plus ground, built in a worker | fits our setup, nothing bought, and a new look needs no rebuild |

## The ground

| Option | Why not |
|---|---|
| Kartverket's height service per tile | 1.4–1.9 s for 2 × 2 km (*measured*), but a production dependency with no service promise |
| A full 1 m copy on our host | 60–120 GB for z13–z15 |
| Host z13 for all of Norway (3.3–4.3 GB) | **still open:** a simpler fallback to the relay; but the server's simulation would get coarser (4.8 m) near ground, visibly smoother than today's Halden |
| Degrees in the browser | Chrome's last bit differed at 1,302 of 10,000 points (*measured*, E); metres fixed it |
| A canvas to decode tiles | a canvas may alter bytes; our own decoder is exact |
| Leitbild's drone terrain decoder (nearest pixel) | a second decoder and a second ground; replaced by the one sampler |
| Quantized-mesh terrain | the ground contract wants `height(e, n)` on a grid, the same in server and browser |

## Sources

| Option | Why not |
|---|---|
| OSM alone for signs and lights | fails the 80 % rule set before the check: 6 % of give-way signs, 1 % of speed signs |
| Signs made up by rule | invented furniture; never allowed |
| NVDB fetched per tile at play time | a second outside dependency; baked nationally instead |
| Dropping the building register | the class field doesn't change, but 0.5–5.2 % of buildings do, and a blind reviewer saw it |
| N50's forest alone, or SR16 alone | N50 alone lost 16–72 % of trees; SR16 alone lost 17 % in one place; a reviewer saw both |
| SR16 as a 16 m raster (about 0.5 GB) | did not fit twice under the old 3 GB budget; with the budget lifted it is an [idea for later](future-improvements.md#4-sr16-as-a-full-raster) |
| SEFRAK, flight outlines | no rule reads them |
| Satellite pictures for one small area | owner, 17 December: the ambition is map-wide; decide later |
| Restricted data (FKB, Norge i bilder, N20) | not open |

## Tiles and streaming

| Option | Why not |
|---|---|
| Today's fixed 2 km square | its frame is written into the code about 100 times; a new square takes 3–4.5 minutes |
| A disk cache of built tiles | restoring is 50–150 times faster than building, but keeping tiles in memory during a visit is simpler. Kept as the remedy for turning back |
| Traffic search in the browser | 8–20 s a tile, and a search over a whole place matched at seams in only 62 of 13,802 car-moments. Moved to the server |
| Three builder workers | one was enough at 200 km/h; since 19 December there are two, for the first picture: the third saved half a second in the middle and held 100 MB |
| Letting tiles go by memory budget alone | it threw away the tiles fetched ahead; tiles now go by place, with the budget as a safety net |
| An explicit tile list (`tileset.json`) | grows to hundreds of MB nationally; PMTiles' own directory replaces it |

## Formats

| Format | Verdict |
|---|---|
| PMTiles, one archive per layer | **chosen**: one file, range reads, by digest; already in Leitbild |
| Vector-tile features with extra attributes, at one zoom | **proposed** for `facts`, in its own archive, never in the 2-D map |
| Terrarium heights in lossless WebP | **chosen** for the ground; MapLibre can hill-shade it too |
| Overture's building schema | borrow its attribute names |
| glTF with feature ids (EXT_mesh_features) | for custom models: a façade can be pointed at, and the model says which building numbers it replaces |
| FlatGeobuf | for the site list if it ever grows past thousands of entries |
| GeoParquet | offline only, for analysis over the whole country |
| CityJSON | use its level-of-detail words, not as storage |
| Lessons from flight simulators | masks by type of thing (buildings, forest …) with exact polygons, not rectangles, which left holes |
