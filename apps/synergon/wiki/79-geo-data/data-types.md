---
title: Geo data types and formats
tldr: The kinds of data the Norway scenery would use and how each would be stored, as designed in December 2026. `facts` is one archive of map things with their source ids, the ground is height tiles in lossless WebP, the class field is one byte per 100 m cell, and a custom site is one JSON entry plus files by digest.
status: living
updated: 2026-12-17
order: 4
tags: [geo-data, data-model, formats]
---

# Geo data types and formats

**Status:** the formats of a design made and partly proven on 16–17 December 2026. The ground tiles and the Halden quarry's site files exist; `facts` and the class field for all of Norway are not built yet. The special words are explained in [start here](overview.md#words-used-here).

## TL;DR

- **Archives are PMTiles:** one file per layer, read tile by tile with HTTP range requests, and served under the SHA-256 of its bytes.
- **`facts`** holds things, not pictures: buildings, ways, areas, furniture, signs and signals, each with its source id, plus the class field. Its exact byte encoding is chosen at the bake (plan step N4).
- **Ground tiles** are 512-pixel, Terrarium-encoded, lossless WebP. They are decoded by our own code and sampled bilinearly.
- **A custom site** is one entry in `sites.json` plus a few files by digest. The Halden quarry is 2.7 MB gzipped.
- **Things keep one id for life.** Positions are national whole centimetres or metres; the drawing frame comes last.

## Archives

| Archive | Holds | Tiles | Size for Norway |
|---|---|---|---|
| `facts` | map things and the class field | 1 km squares of the national grid with a 100 m halo, roads whole from junction to junction; the forest's 16 m cells in files of their own, each cell stored once | about 2.3 GB an edition for all Norway (*estimate* from the first national bake, which came to 2.86 GB with the forest stored in every halo), plus 10–30 MB of signs and signals |
| Coarse ground | heights | z0–z12 | about 1.9 GB, about 20,000 tiles (*estimate*) |
| Fine ground (not ours yet) | heights | z13–z15, fetched from Mapterhorn | not stored; z13 alone would be 3.3–4.3 GB |

- **PMTiles:** a single file with a small directory (a header of 127 bytes, and the root directory in the first 16 kB). A browser fetches one tile with one range request. Leitbild already has a PMTiles writer, a server route and a height sampler.
- **By digest:** an archive is served as `/library/<sha256>`, recorded in the scene's record, and swapped only between plays. During a swap two editions exist, which is why the size budget counts `facts` twice.
- **Metadata:** the ODbL notice, and each source's name, date and checksum. Every archive is scanned for banned names before it is served, and is kept outside release folders.

## Inside a facts blob

The fields are those the rules read (*design*; encoding to be fixed at the bake):

| Kind of thing | Fields | Source |
|---|---|---|
| Building | outline; OSM id; building number; building type; status; pre-1900 flag; tagged height or storeys where present; shop or amenity; class byte | OSM, building register, class field |
| Way (road, path, rail) | whole line with OSM node ids; class and rank; lanes; surface; bridge; tunnel; lighting; speed; one-way | OSM |
| Area | land cover or use (field, forest, bog, water, open land, glacier, built-up, harbour, car park …); for forest, SR16's height, crown cover and species | OSM, beneath it N50, SR16 values |
| Line furniture | walls, hedges, fences, kerbs | OSM |
| Point furniture | lamps, single trees, crossings, piers, quays | OSM; NVDB crossing plates where OSM has none |
| Sign plate | sign number, position, facing, NVDB id, the way it faces and its distance along it | NVDB type 96 |
| Signal | one per junction, NVDB id | NVDB type 89, or OSM |
| Class field | one byte per 100 m cell | made at the bake |

**How outlines are stored** (facts form 3, 18 December 2026; *measured on the test places, checks running*):
- houses in whole centimetres; roads on steps of 10 cm; areas on 25 cm; the broad 1:50,000 map on 2 m;
- an area whose outline would cross itself on those steps is kept in whole centimetres instead, with a flag of its own; a crossing ring
  can come out as a spike or a hole when the page cuts it into triangles;
- rounding moves no point further than half a step's diagonal: 7 cm for a road, 18 cm for an area, 141 cm on the broad map.

**Measured costs** (Halden square, packed; *measured*):
- houses with outline, kind and register number: about 34 bytes each;
- roads: about 240 bytes per km of way;
- areas, walls, hedges, kerbs, lamps and signs together: about 7 kB per km²;
- in all, 40–100 kB per km² in a small town, against 1.1 MB per km² for today's 3-D square.

**Proposed encoding** (from the data-model survey, *judgment*):
- features with attributes, in the style of a vector map tile, at one zoom;
- attribute names borrowed from the Overture building schema (`height`, `num_floors`, `roof_shape` …), so the names mean what others mean by them.

## Ground tiles

- **Encoding: Terrarium.** Height in metres = (R × 256 + G + B / 256) − 32768.
- **Format:** 512 × 512 pixels, lossless WebP. A z15 tile is 61 kB at the median and 108 kB at p90 (*measured*, 115 tiles). A sea tile is 52 bytes, because sea is exactly 0 m.
- **Rounding** in Mapterhorn's tiles: 1/16 m at z15, 0.5 m at z12 (*measured*).
- **Reading:**
  - "pixel is area": a pixel's centre is at i + 0.5;
  - bilinear, across tile edges;
  - decoded by our own WebP decoder (190 lines, no dependencies), never through a canvas, which may alter the bytes;
  - 0 of 5.24 million decoded heights differ between our decoder, libwebp, Chrome and WebKit (*measured*, E).
- **Height system:** Kartverket's NN2000, with no datum offset or shift (*measured*, M).

## The class field

- **Cell:** 100 × 100 m on the national grid, one byte.
- **Classes:** such as town, suburb, industry, farmland, fishing village, cabin, rural, empty. A building carries one class byte too.
- **Kinds of place** read from the cells of a square: city (50,000 people or more in the cluster), town (1,500 or more), village, fishing village, farm. Cabin, rural and empty cells count for nothing; if nothing counts, the kind is "village".
- **Size:** 2–8 MB for Norway (*estimate*), inside `facts`.

## The name index: a place found by name

Planned for links such as `?place=Halden&traffic=busy&roads=wet`, which open a scene at a place found by name (the owner's request, 17 December; the architecture's step 10). A design only.

- **What it is:** one table from a place's name to the place: its OSM id, kind, point, municipality and county.
- **Part of the same `facts` edition:** the same bake writes it from the same OSM extract, and `facts`' metadata names its digest, so tiles and names always come from the same edition. It is a file of its own only because a visitor's browser never needs it. The lookup runs on the server, where scenes are made.
- **No town list of its own:** every name comes from OpenStreetMap, which the bake reads anyway. Nothing is typed in by hand, and nothing new is downloaded.
- **What it holds first:** the 27,375 places people live (OSM's city 20, town 133, village 1,764, suburb 972, quarter 1,394, hamlet 18,784, neighbourhood 4,308; *checked* on 16 December 2026 data), every municipality pointing to its administrative centre, and each entry's other names, including Sámi and Kven names.
- **Size** (*estimate*): about 1.4 MB, 0.5 MB gzipped.
- **Matching:** lower case and Unicode-normalised. The old spellings "aa", "ae" and "oe" are tried as "å", "æ" and "ø" only when nothing matches exactly. A qualifier after a comma narrows to a municipality or county: `place=Nes, Gran`.
- **Ambiguous names, one exact rule:** candidates are ranked by OSM's kind (city, town, village, suburb, quarter, hamlet, neighbourhood).
  - One candidate alone at the top is the place: `Halden` is the town, never a hamlet of that name.
  - Two or more at the top: the link is refused with a sentence naming up to five of them, each as a ready link with its qualifier.
  - No match: refused, with up to three names of the closest spelling.
  - Never a guess by population or distance.
- **What a scene keeps:** the place's OSM id and point and the edition's digest, never the word, so a replay never looks the name up again.

## A custom site: one entry in sites.json

| Field | What it holds |
|---|---|
| anchor | longitude, latitude, height, heading: the truth |
| outline | the one polygon for ground, kinds, edge band, thinning and roads |
| grow, removes | how far beyond the outline generated things give way, and which things. Compact things go whole by their middle; lines are cut at the outline |
| ground | the measured patch at its own cell (1 m), blended in over 3 m |
| edge | a soil band (4 m) and forest thinning (10 m) |
| kinds | one row per kind of ground: tile, tint, steepness for rock (over 45°), diggable or not, angle of repose, loose depth |
| gates | where the site's own ways cross its outline; public roads end there |
| dig | cell 0.1 m; pages of 128 × 128 cells (12.8 m); heights in whole units of 10⁻⁵ m; seed; a hard level that cannot be dug |
| things, models, replaces | the site's own shapes; GLB models by digest; the building numbers a photo-made model replaces |

**Its files** (the Halden quarry; raw, then gzipped; *measured*):

| File | Raw | Gzipped |
|---|---|---|
| signed-distance edges, 1 m | 1.41 MB | 118 kB |
| map of kinds | 353 kB | 8.7 kB |
| site entry | 18 kB | 3.6 kB |
| measured ground patch | 1.41 MB | 1.19 MB |
| depth of loose ground | 1.41 MB | 1.19 MB |
| the site's things | 0.96 MB | 0.20 MB |
| **All** | **5.6 MB** | **2.7 MB** |

- A regional layer is listed the same way: an outline, its source, licence and date (*design*).
- A dig page is made on first touch by a pure function: 164 kB a page. A 10-minute session made 39 pages, 6.1 MB. Dug pages are the server's truth.

## Ids, units and frames

- **Ids:** arranged (`quarry/loader-a`) or made: `<engine>:<source>:<step>.<n>`, where the source is a z15 tile, an archive id (`osm-n481516`) or the thing that made it. The colon is reserved, and an id is never reused. A world thing (sign, signal, crossing) takes its id from its OSM, NVDB or building number.
- **Truth:** longitude, latitude, height, heading.
- **Building and chance:** national whole centimetres or metres on the build grid (UTM 33 proposed). The tile's drawing frame (east-north-up round an origin moved every 2 km) comes only at the end.
- **`height()`:** takes Web Mercator metres, and uses only + − × ÷ inside (the investigation's choice, backed by proof E; the final frame is the architecture session's decision). A tile in UTM converts with a 42-number polynomial, exact to 1.5 × 10⁻⁸ m within ±1.7 km of its centre.
- **Chance:** keyed by (seed, tile or id, step, purpose); the seed is a scene condition.

## What a shared scene's record needs from the geo data

A shared scene's record would name the archives it began with by digest, and each near ground tile by its SHA-256 as first fetched, so a run can be replayed on the server with the same ground. The record itself (inputs, positions, keyframes, sizes) belongs to the shared world's design, not to this section.
