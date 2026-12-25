---
title: Geo data types and formats
tldr: The kinds of data the Norway scenery would use and how each would be stored, as designed in December 2026. `facts` is one archive of map things with their source ids, the ground is height tiles in lossless WebP, the class field is one byte per 100 m cell, and a special place is one entry in a register plus its scene files.
status: living
updated: 2026-12-25
order: 4
tags: [geo-data, data-model, formats]
---

# Geo data types and formats

**Status:** the formats of a design made and partly proven on 16–17 December 2026. The ground tiles exist, and the special places as described here since 24 December; `facts` and the class field for all of Norway are not built yet. The special words are explained in [start here](overview.md#words-used-here).

## TL;DR

- **Archives are PMTiles:** one file per layer, read tile by tile with HTTP range requests, and served under the SHA-256 of its bytes.
- **`facts`** holds things, not pictures: buildings, ways, areas, furniture, signs and signals, each with its source id, plus the class field. Its exact byte encoding is chosen at the bake (plan step N4).
- **Ground tiles** are 512-pixel, Terrarium-encoded, lossless WebP. They are decoded by our own code and sampled bilinearly.
- **A special place** (a harbour, a works) is [one entry in a register](#a-special-place-one-entry-in-the-register) and up to three scene files beside it.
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

## A special place: one entry in the register

*Built 24 December 2026.* A harbour, a works, a quarry: what stands there is said in files, not generated. No code names a place, and `worlds/norway/places.test.ts` searches the program for their ids and names.

- **The register** is `worlds/norway/places/register.json`; what each word means stands in `worlds/norway/register.ts`. The page and its builders carry it, so a changed register is a new release of the page and no new map edition.
- **The standing parts** are plain scenes (`scene/1`, the same form as a control room) beside it, one file a set. The page fetches a file when the eye comes within the place's reach.

| Word of an entry | What it says |
|---|---|
| `name` | what a person reads |
| `outline` | the place's own ground: a ring of longitudes and latitudes, not closed |
| `reach` | metres from the outline within which the place's files are asked for, 4,000 at most |
| `clears` | what the generator leaves out inside the outline. Today one word: `growth` |
| `houses` | the buildings of the map that differ here, each found by a point inside it: its height, roof, kind or wall colour, or that it is gone; its walls go down to the ground however tall it is, where a building of the map has twelve storeys at most |
| `ground` | rings of ground that differs: a `quay` is a deck `up` m above the sea (NN2000), or sloping evenly from `up[0]` at its ring's first corner to `up[1]` at its second, with a straight wall and coping along its ring wherever water lies against it; no small boat is moored within 8 m of that wall; `water` is the sea, dug in where the survey or a road says otherwise (the pit under a ferry berth's bridge) |
| `piers` | piers of the map that are not there, each by a point on it (within 3 m of its line). The small boats at it go too |
| `walls` | walls of the map that are of steel, each by a point on it (within 3 m of its line): its height above the ground, m, and its colour. A wall that the map has in pieces needs a point on each |
| `sets` | the files: `base` always stands; `afloat` (what lies at the quay) and `incident` (an exercise's state) are shown only where they are asked for |
| `awaits` | components its files name that the library does not have yet. The check refuses one that is missing and not listed, and one that is listed and has arrived |
| `works` | only of a place that people work in together (today the Halden quarry): the files of its loose ground and its hard floor, and of the plant that stands in it where there is one, where one arrives, its machines and what is said of it near it. Its `base` is then drawn as the program that runs it says ([how](../50-implementation/deployment.md#the-halden-quarry-in-the-norway-page)) |

**How a part is placed:**

- By longitude, latitude and turn, or by metres east and north of the file's own `place`.
- It stands on the ground the page draws, or on a pier's deck. A component with the role `vessel` floats on the page's water. Only a part that says `up` beside its longitude and latitude has a height above the sea of its own.
- Its settings are the component's joints, and three words of the page: `block`, `colours` and `lit`.

**The same name in two sets:** a part of `afloat` or `incident` stands in place of the part of that name in `base`, with all that belongs to it: a crane whose boom is down while its ship lies there.

**Cars at its gate:** a road that only ends, and ends in a place or within 30 m of it, is *quiet*. No car of the page's traffic drives there by chance, as far back as nothing but service roads leads on beside it, since one that turned round would stand across the gate. A visitor drives there as anywhere.

**A block is one statement,** never a list: `{ "long": 80, "wide": 13, "tiers": 3, "fill": 0.8, "seed": 11 }` is a yard of boxes. `gap` says the metres between them along and across; along it may be down to −0.25, for a fence whose bays share a post. The page lays it, the same on every computer (`worlds/norway/blocks.ts`).

**How it is drawn** (`worlds/norway/standing.ts`):

- Each part appears when its model has come; the first picture waits for none.
- It is seen from 150 times its largest measure, and nothing else says how far: a tower of 150 m as far as the place reaches, a machine of 6 m from 900 m.
- Beyond the squares (about 1 km from the eye) it stands on [the far land](process.md#5-at-the-visitor), its foot a little under the lowest place there. So towers, cranes and ships are landmarks. A part with a height of its own keeps that. When its square comes, it moves to the true ground by a tenth of a pixel a picture. What is nearer than 800 m waits for its square.
- **What stays out beyond the squares:** the map's buildings, quays and sheds, also those a place changes.
- Nearer than about 40 m a unit is drawn by its full model, farther by its light one. A model that stands is one mesh for each of its materials, and a block draws all its units with them.
- A component that the library does not have is not drawn, and the browser's console says so.

**The check** is `worlds/norway/places.test.ts`: the entry's form, each file as a scene, every component, joint, lamp and datum it names. Whether a building stands at a point, and whether a part stands in water, needs the map: the page's console says the first, and `lab.stands()` ([the lab](../../worlds/norway/lab/README.md)) shows the ground and the water under every part.

**What the design of 17 December had more,** and nobody has needed yet: more kinds of ground of a site's own, a soil edge, forest thinned towards the outline, and gates where its ways cross it. The quarry of that proof took 5.6 MB of files, 2.7 MB gzipped (*measured*), most of it two height grids of 1 m.

## Ids, units and frames

- **Ids:** arranged (`quarry/loader-a`) or made: `<engine>:<source>:<step>.<n>`, where the source is a z15 tile, an archive id (`osm-n481516`) or the thing that made it. The colon is reserved, and an id is never reused. A world thing (sign, signal, crossing) takes its id from its OSM, NVDB or building number.
- **Truth:** longitude, latitude, height, heading.
- **Building and chance:** national whole centimetres or metres on the build grid (UTM 33 proposed). The tile's drawing frame (east-north-up round an origin moved every 2 km) comes only at the end.
- **`height()`:** takes Web Mercator metres, and uses only + − × ÷ inside (the investigation's choice, backed by proof E; the final frame is the architecture session's decision). A tile in UTM converts with a 42-number polynomial, exact to 1.5 × 10⁻⁸ m within ±1.7 km of its centre.
- **Chance:** keyed by (seed, tile or id, step, purpose); the seed is a scene condition.

## What a shared scene's record needs from the geo data

A shared scene's record would name the archives it began with by digest, and each near ground tile by its SHA-256 as first fetched, so a run can be replayed on the server with the same ground. The record itself (inputs, positions, keyframes, sizes) belongs to the shared world's design, not to this section.
