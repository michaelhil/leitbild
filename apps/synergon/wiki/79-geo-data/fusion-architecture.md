---
title: How the data is fused
tldr: The designed architecture of Norway-wide scenery data: every map source filtered and joined once into one archive, `facts`, with the ground's height pyramid, custom sites and regional layers beside it. The visitor's browser and the server would build everything from those bytes with the same functions.
status: living
updated: 2026-12-24
order: 3
tags: [geo-data, architecture, data-model, fusion]
---

# How the data is fused

**Status:** the architecture designed and partly proven on 16–17 December 2026. The ground module is built and checked (17 December, `packages/ground`); the bake and the squares are under test. Elsewhere, where this page says what something does, it means what it is designed to do. The special words are explained in [start here](overview.md#words-used-here).

## TL;DR

- **Three places:** baked once and served from our host (`facts`, coarse ground); fetched near the visitor (fine ground); made in the browser and on the server, never stored (everything drawn).
- **One source of map data:** `facts`. Every source is filtered and merged at the bake. A browser reads one small blob per square kilometre; nothing is joined or filtered while anyone plays.
- **Beside it:** the ground pyramid (far larger, and changing on another rhythm), special places (files of the page's release) and regional layers keyed by id, and the 2-D map, kept apart so 2-D users load nothing extra.
- **One grid:** 1 km squares on one national grid, both for storing `facts` and for building. Only the ground keeps the web map's tiles, because it comes that way. Three seam rules make neighbours agree exactly.
- **One ground and one set of rules** for the picture, the simulation and the 2-D map, equal to the bit in Bun, Chrome, WebKit and Firefox (*measured*, E and N3; Safari itself and phones not yet checked).

## Three places data lives

| Where | What | Why there |
|---|---|---|
| **Baked once, served from our host by digest** | `facts` (with the class field inside), coarse ground z0–z12 | These are national, change slowly, and must be the same for every viewer. A file named by its SHA-256 is never changed, only replaced, between plays |
| **Fetched on demand** | Fine ground z13–z15 from the Mapterhorn CDN; `facts` blobs and ground tiles by range read; photo-made models by digest | Only what lies near the visitor is fetched: about 25 z15 tiles for the first view, 1–2 s of fetching (*estimate* from P1's single-tile timings; no `facts` blob has been fetched yet) |
| **Made, never stored** | In the visitor's worker: `height()`, the ground evened out under roads and lowered under houses, houses at rule heights, trees by seed, hedges, poles, parked cars, three levels of detail. In the server's scene process: the same, plus cars, people, signals and dug ground | A new look then needs no national rebuild. Stored finished shapes would cost 1.3–2.7 GB for houses alone, rebuilt at every change (*estimate*) |

## One source of map data: facts

`facts` is the project's own internal data API. The owner asked on 16 December: "could we have our own (internal) data api that can provide the right data slice ultra-fast? maybe across data sources?" On 17 December they asked whether to consolidate everything into "a unified single data layer". `facts` is that layer.

**What is joined in, and how:**

| Source | What it adds | How it joins |
|---|---|---|
| OpenStreetMap | outlines, ways, land use, furniture | **the base.** Every thing keeps its OSM id |
| Building register | building type, status, pre-1900 flag | to the OSM outline by building number (`ref:bygningsnr`, on 3.98 of 4.18 million outlines); otherwise the register point inside the outline |
| N50 | land cover | laid **beneath** OSM's own land use, so it fills only where OSM is blank |
| SR16 | forest height, crown cover, species | as the survey's own cells of 16 m on the national grid, read from its files without resampling (since 17 December; one value per N50 forest polygon kept only about a quarter of the height spread). About 0.24 GB an edition (*estimate* from the test places) |
| NVDB | sign plates, signals, crossing plates; tunnel tubes | each plate joined to the OSM way it faces, with its distance along it; signals one per junction. Each tunnel road of OSM takes, point by point, the height of the register's tube within 10 m under it (1,566 tubes, subsea ones included); a point with no tube says so |
| The class field | a class for every 100 m cell, and one on each building | computed at the bake from OSM and N50 by fixed rules, and stored inside `facts` |

**The rules of the join:**
1. **OSM is the base; other sources add to it.** A thing that exists in OSM keeps OSM's geometry and id. Other sources add attributes by id, or fill only where OSM has nothing.
2. **Measured beats rule.** A tagged height or storey count wins. Otherwise a rule gives one, from a small table per building type and class of place. The value is spread by a seed made from the building's id, so every viewer gets the same house.
3. **Only what a rule reads is kept.** Two sources were dropped on 17 December because no rule read them: SEFRAK and the flight outlines. A field earns its bytes by being read.
4. **Every source id is kept.** Shared things (a crossing, a sign, a signal) take their ids from the archive: an OSM, NVDB or building number. So the simulation, the record and every viewer name the same thing the same way.
5. **Joined once, read many times.** No source is opened, joined or filtered while anyone plays. A browser reads one blob per 1 km square, 40–100 kB per km² in a small town (*measured* on Halden in an earlier form).

**Names.** A place found by name (`?place=Halden`) uses a name index of the same edition: written by the same bake from the same OSM extract, its digest named in `facts`' metadata, with no town list of its own. See [data types](data-types.md#the-name-index-a-place-found-by-name).

**Form** (changed on 17 December from one PMTiles archive on web-map tiles). `facts` is one file for every 50 × 50 km of the national grid, read by HTTP range requests, holding one blob per 1 km square with a 100 m halo. Beside it, a forest file of the same layout holds the 16 m forest cells each square owns (those whose south-west corner lies in it), each cell once; the page puts a square's halo of forest together from its eight neighbours, read at the same time (form 5, 19 December). Roads are whole from one junction to the next. An edition is a folder: the files, the name index, a small map of which squares have a road, and `edition.json` with the date and every file's digest. Files are numbered from 1,000 km west of the grid's nought so that no number is negative: the numbers are not web-map tile numbers. See [data types](data-types.md).

## Beside facts

Some data stays beside `facts` on purpose, served the same way (by digest):

| Kept beside | Why not inside `facts` |
|---|---|
| **The ground pyramid** (Terrarium heights, z0–z15) | It is a grid of heights, not things. It is far larger: z15 for all of Norway is 50–70 GB, against up to about 1.5 GB for an edition of `facts` (*estimates*). It also changes on another rhythm: with new laser flights, not monthly map edits |
| **Special places** ([the register](data-types.md#a-special-place-one-entry-in-the-register) and its scene files) | Authored by hand or by agents, not baked. What a place clears and changes is applied when a square is read, so adding or removing a place changes no archive |
| **Optional regional layers** (street trees, a city model) | They exist only in some places. Each keys into `facts` by id and is read in "measured beats rule" order. Delete one, and the scene is what it was |
| **The 2-D map** (its own 1.66 GB archive) | A 2-D map tile carries every layer in it, so 3-D data inside would ride on every 2-D request. The 3-D bake reads the raw OSM extract and never the 2-D tiles. The two share only the extract's checksum, so map, router and world are of one date |
| **What moves** (cars, people, machines) | Not map data. It lives in the shared world's scenes on the server |

**Why a regional layer leaves no seam:** both sides of its edge use the same rule. One side has an exact input and the other an estimate drawn from the same spread (the same species mix and heights). Holes are filled per thing, never per region, and no region gets a style or code of its own.

## The ground

| Distance from the eye | Zoom, cell at 59–68° N | From |
|---|---|---|
| to 1 km | z15, 0.9–1.2 m | Mapterhorn's CDN |
| 1–3 km | z14, 1.8–2.5 m | CDN |
| 3–8 km | z13, 3.6–5.0 m | CDN |
| 8–20 km | z12, 7–10 m | our host |
| 20 to about 60 km | z11, z10 | our host (the horizon, P6) |

How close this ground is to Kartverket's survey, against the edition it was made from and against today's, is in [measurements](measurements.md#the-grounds-accuracy).

- **One `height()` function** serves the browser, the server and the 2-D map's hill shading. It is extended from Leitbild's sampler.
- **It takes metres of the national grid, never degrees in the browser,** and uses only + − × ÷ and square roots inside, with sine and logarithm of its own. Chrome rounds `tan` differently in the last bit, so degrees gave different heights at 1,302 of 10,000 points; the module gives 0 differences in four engines (*measured*, N3).
- **A scene works in true metres at an anchor.** The national grid is stretched and turned against true east and north (at Bergen by 0.3 % and 8 degrees). Eight numbers for each anchor take places, directions and speeds between the two, within 1 cm as far as 5 km from the anchor (*measured*). Everything in a scene that can touch shares one anchor (agreed with the architecture, 17 December).
- **Tiles are decoded by our own 190-line WebP decoder, never through a canvas,** read "pixel is area", and sampled bilinearly across tile edges.
- **Roads lie level across** (`worlds/norway/beds.ts`, since 19 December). Each gets ground of its own, 1.5 m wider than the road on each side. Its height is a weighted mean of the survey on the roads' lines round it, so streets, junctions, hairpins and drives are one rule, and every square works out the same to the bit. What that moves runs out into the land at 1 in 4, never above its road, and never over water on the map or the hill over a tunnel. The order is water, roads, the ends of bridges and tunnels, the banks, then houses. The survey alone will not do: its fall across a road as drawn is often that of the bank or the ditch beside it ([measured](measurements.md#level-roads-19-december)).
- **Under a building** the ground is only ever lowered, to how it lies just outside the nearest wall, so that none of it stands in a room (`worlds/norway/seats.ts`). The roads' own ground is left alone, also where a house as drawn stands on it.
- **The ground is as old as its flight:** for example Klepp 2016, Aurland 2015, Halden 2022. On 0.8–2.8 % of land it is more than 0.5 m off today's (new buildings, roads and pits) (*measured*, M).

## One grid for storing and building

Changed on 17 December. The design had z15 web-map tiles for storing and national squares for building, joined in the browser.

- **`facts` and the squares built from it:** 1 km squares on one national grid, UTM zone 33, the grid of Statistics Norway's and Kartverket's national products. Each square has a 100 m read-only halo and is drawn as 8 × 8 pieces of 125 m. One blob makes one square; nothing is put together in the browser.
- **The ground:** web-map tiles (Web Mercator), about 600 m across at 60° N for z15, because Mapterhorn serves them so. The ground module finds the tiles under any national point. Each square kilometre keeps 25 exact points and goes between them by one polynomial, within a millionth of a metre. The ground a builder makes of them is held in steps of 2 cm, the same steps in every square, so that neighbours meet: 16 bits a point, and 32 in a square that spans more than 1,310 m.

**The three seam rules** (*measured*, P2: 0 of 2,867 houses lost or doubled; 0.000 cm height step along 4 km of seams; a blind reviewer could not tell tiled from whole):
1. **Every thing has one owner:** the tile that holds its anchor (a house's middle, a tree's cell, a parked car's slot). Neighbours compute it from the halo, but only the owner draws it.
2. **Nothing depends on the frame.** Measuring and chance use national whole centimetres or metres, and move into the tile's frame only at the end.
3. **A tile decides only what it fully sees.** Anything reaching past the halo is cut to a fixed reach: a wire runs at most 64 m back.

**Parked cars give way** (20 December 2026, `worlds/norway/room.ts`; the owner had seen a tree growing through a parked car at Lillehammer):
- **The rule.** A parked car stands only where its whole body, with a margin of 0.1 m (`rules.ts`, `REGION.parked.margin`), is clear of building walls as drawn, tree trunks (as thick as they are drawn at the foot), lamp posts and poles, and other parked cars. The car is a guess, so it gives way: the tree stays and the car is left out. A car park's bay keeps its painted lines.
- **One test for every car:** car-park rows, paved yards in town and kerbs are decided once per square, in its plan; cars on drives and by homes are decided by the piece that draws them, after the plan's cars, to which they give way. Of two cars too near each other, the one with the higher lot stands (a chance taken from its place on the national grid).
- **The same on both sides of a line.** A car gives way only to cars that are themselves clear of what stays, never along a chain of cars. So a car's fate depends only on what stands round it. A square weighs the cars 10 m past its edge, and a piece 6 m past its own, so both sides decide a car near a line alike. Only the piece that holds a car's middle draws it.
- **What it cost** (*measured*, the 20 of the sweep's 36 squares that have cars, middle detail): 3,277 cars before, 3,125 after (4.6 % fewer). Car parks lost 0.8 %, paved yards 12 % (mostly to trees), cars on drives 21 % (mostly cars standing in garages and walls) and cars by homes 6 %. The test itself takes 4–6 ms a square, against 8–9 s to build one at middle detail (Lillehammer 255/6784, Oslo 261/6649). The whole build time did not change beyond the noise of a busy Mac.

**Tunnels: one rule, two taken out** (20 December 2026; causes in `work/drive-lab/TUNNELS-1.md`, review in `work/drive-lab/review-batch-1.md`):
- **At a bridge's end or a tunnel's mouth only the leading road's ground moves** (`worlds/norway/make.ts` `meet`). The ground is eased to the deck's or the floor's height only where it lies no nearer to another road's surface than to the leading road's. Easing reaches at most `REGION.ease` (40 m). A road passing beside the ramp keeps its level, with a bank between the two. Where roads meet, ground on both surfaces counts as the leading road's.
- **Taken out: a mouth's ground opened by its cells' corners.** Within 30 m of a mouth a ground cell was opened where its middle or any corner lay inside the tube. From a walker's eye at the Løvstakk south mouth it cleared the vault (8 of 575 lines met ground before, none after; *measured*).
  - From outside it was worse at every level (*seen*, before and after from the same eye, `work/drive-lab/evidence/batch-1/mouths/`): white see-through triangles over the crown of 2 to 3 m at full detail, a hole of about 3 × 10 m over the vault at middle detail, and at the far level a hole of 2 to 4 m round the collar, up to one 6.25 m cell.
  - Lifting the ground onto the tube's outer shell was tried first and dropped: the cells across the mouth closed it (552 of 575 lines).
  - A mouth on a hillside needs a face and a cutting of its own, not a finer hole in the ground.
- **Taken out: a tunnel under buildings drawn as an ordinary road.** It was built and reviewed, then taken out.
  - It was decided per stretch, so a stretch inside a real tunnel under buildings became a road between tube stretches with no mouths. 265 of the 896 stretches it flipped have an end that is not a mouth (Marienborgtunnelen, Breiviktunnelen).
  - A square can hold a stretch without every building over it at its halo's edge, so two squares could disagree, and the driving engine keeps whichever came first.
  - The sound rule is one flag per tunnel, decided from all outlines when the map is next made. Until then such passages stay tubes.
- **Measured on the sweep's 36 squares, against the code before the batch** (f01c76e8): steps 77 → 72. The steps at Lillehammer went from 73 to 8 cm (Jernbanetorg) and from 82 to 29 cm (Busmoen). Holes (33), houses, seams and inside are as before. The rule costs no measurable builder time.
- **Still wrong:**
  - Short roads under buildings (gateways, drives under a wing, lanes under a canopy) are drawn as rock tubes standing on the street. A canopy (`roof`, `carport`) is drawn as a slab on posts (`worlds/norway/open-roof.ts`); how high it lies is ours where the map tells no height.
  - Near some real mouths the tube's shell stands above the ground: 3 to 9 m of it, 23 m at Jernbanetorg.
  - A mouth on a hillside is torn: cells of the hill hang into the opening (at Løvstakk 8 of 575 lines from a walker's eye meet ground inside the vault).
  - The pale, ragged ground in front of a mouth is still there: cells in front of a mouth are never opened.
  - Busmoen keeps a step of 29 cm.
  - At Halden a service road joins 15 m before a bridge's end. Its step moved onto the leading road's edge and grew from 14 to 19 cm. Side roads are not eased.

## The class field: the kind of place

- **What it is:** one class for every 100 m cell of the country, such as town, suburb, industry, farmland, fishing village, cabin, rural or empty. A place's kind (city, town, village, fishing village, farm) is read from its cells. It sets building heights, street profiles, cameras and the drawing kit.
- **Why stored, not computed in the browser:** computed once over the whole country, every viewer and both sides of a seam agree, and no settlement is cut by a window's edge.
- **What it reads:**
  - OSM buildings within 6 km (footprint, kind, shops and amenities);
  - OSM tags nearby (harbours, piers, coastline, water, wood, farmland, rock …);
  - N50's fields;
  - constants copied from Statistics Norway's *method*, not its data: 2.2 people per main building; 200, 1,500 and 50,000 people; gaps of 50 m and 200 m.
- **What it never reads:** the building register, SR16, and every Statistics Norway field. Statistics Norway's registered residents stay free to check it. The register is not a fully independent check, because OSM's building kinds were imported from it (88–98 % of OSM buildings carry its number).
- **Known gap:** there is no cabin kind. In the label check, 15 of 30 cabin places were labelled "village", mostly by the default kind; one hold-out (Beitostølen) was once labelled "town".

## What the shared world needs from the data

- **The street engine would read `facts`:** ways with node ids, road rank, one-way, lanes, speed, give-way plates, signals, crossings, and a density table of cars and walkers by road class and hour.
- **Ids and the record:** see [data types](data-types.md#ids-units-and-frames). The shared world's own design (scenes, records, replay) is in the shared-world papers, not in this section.

## Related pages

- [Data types and formats](data-types.md): the fields inside each of these.
- [From download to scene](process.md): the bake and the visit, step by step.
- [Principles](principles.md): why it is built this way.
