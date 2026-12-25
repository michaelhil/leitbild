---
title: The sea file of Norway
tldr: One file set for the country's sea, made by one script from open data and read by one reader in `packages/sea`: land and depth bands by the chart, fairways, traffic lanes with their flow, marks and lights with their sectors, ferry quays and links, and the sea's levels. Not for navigation. Made on 24 December 2026 as a trial; not published.
status: living
updated: 2026-12-24
order: 10
tags: [geo-data, sea, maritime, formats, sources]
---

# The sea file of Norway

**Status:** made once on this Mac on 24 December 2026 as a trial edition; **not published**, and no page or app reads it yet.
**It is not for navigation**: it is made from open data of the days it states, changed, and never updated.

The sea file is to a vessel what the [railway file](process.md) is to a train: the open data of the country, fetched once, put
into one clean form by one script and read by one reader, so that World's maritime plugin, its chart and the 3D page read the same
thing. The owner's words (24 December 2026): the downloads are to be "merged into clean, single-source data structures if possible,
so we make it easier for future agents and for the runtime".

## The three files of an edition

An edition is a folder `norway-sea-<when made>/`, like every map edition: uploaded by an administrator, never changed afterwards.

| File | Holds | Read |
|---|---|---|
| `edition.json` | when it was made, `trial`, the form's number, the notice in Norwegian and English, the licence line, each source (publisher, page, licence and its link, credit, the day of the data, what was changed, the SHA-256 of its download record), and bytes and SHA-256 of the two files | first, whole |
| `sea.rows` | the national lists (marks and lights, fairways, lanes, areas of the traffic regulation, routes, ferry quays, ramps and links), the two level grids, what the making counted (`says`), and where each cell lies in `sea.cells` | once, whole |
| `sea.cells` | the chart's areas cut into cells of 0.1° × 0.1°, back to back: land, drying areas, depth areas by band, unsurveyed areas, danger areas, the fairway regulation's area, the survey's quality zones, shoals and islets | a cell at a time, by a range request |

Both data files are JSON, squeezed with `deflate-raw` as the map's squares are. The same downloads give the same bytes of both,
so two makings can be compared by their hashes; the time of making stands in `edition.json` only.

**The form is described once**, in `packages/sea/src/file/form.ts`: the types, the cells' numbering and what each kind means and
does not mean. The same folder holds the one writer (`bytes.ts`) and the one reader (`read.ts`); the making script imports them.
There is no second description anywhere, and a reader refuses another form with a sentence.

**Positions** are longitude and latitude (ETRS89) in ten-millionths of a degree, whole numbers, everywhere. The sources' points on
the national grid are turned and rounded once (a centimetre at most); none is dropped and none is added, except where a ring is
cut at a cell's side. **Depths** are metres below chart zero (sjøkartnull); heights of lights are as the register gives them.

## What it holds, and who would read it

| Kind | From | What it says | Who reads it |
|---|---|---|---|
| land, drying areas (`dries`) | chart depth data | where there is no water, and where the chart shows ground that dries or lies under less than 0.5 m | the vessel's run (grounding), the chart |
| depth areas | chart depth data | a band `least` to `most` for the whole area: **a floor, not the depth at a point** | the vessel's run, the chart |
| shoals, islets | chart depth data | a point with the depth the chart gives (0.1 and −0.1 are the chart's marks for rocks awash and rocks that cover and uncover), and small islets as points | the chart, the vessel's run |
| danger areas, unsurveyed areas | chart depth data | foul ground and obstructions; water nobody surveyed | the chart, the vessel's run |
| quality zones | chart depth data | the survey's zone of confidence (A1 to D, U) for each water | whoever shows a depth |
| the fairway regulation's area | coastal administration | "inside the area the fairway regulation covers"; the areas carry no number | the rules of the road |
| fairways (lines) | coastal administration | number, name, main or side fairway | the chart, a route planner |
| lanes, separation zones, precautionary areas | coastal administration | the traffic separation schemes; each lane with its `flow` | the rules of the road, the chart |
| traffic service areas, two-way fairways | coastal administration | name and the section of the sea traffic regulations | the rules of the road |
| marks and lights | coastal administration | position, list (`set`), class, role, colours, top mark and where a perch points, the light's character, height, ranges and sectors | the chart, the 3D page, the view from the bridge |
| ferry quays, ramps, links | national road database | position, state, the stop register's ids; each link with the quays it joins | the ferry's schedule and berths |
| `nn2000`, `mean` | mapping authority | the land's zero (NN2000) and mean sea level over chart zero, on the publisher's own grid | whoever joins the sea to the land's heights |
| reference routes, recommended routes, anchorages, pilot boarding places, racons, leading lines | coastal administration | plain rows: a point, lines or an area with a name and the source's words | **nobody yet**: they ride along because fetching them again later costs more than keeping them |

**A lane's `flow` is derived, not read.** No source says which way traffic runs in a lane. It follows from the rule that a lane
keeps what separates it from the opposite traffic on its port side: the making takes the lane's border with its separation zone
(or, where a scheme has a line and no zone, with the opposite lane) and directs it so. It then counts how the publisher's own
reference routes run through the lanes; the counts stand in `says.notes`.

**Joining the sea to the land's heights.** A depth `d` of the chart lies at the NN2000 height `−nn2000 − d`, and mean sea level
at `mean − nn2000`, with the two values the reader's `levels` gives for the place. The grids go in whole, value by value: the
levels change by decimetres within a few kilometres at tidal narrows, so one value for a cell would be wrong.

## What the reader gives

`import { seaFile } from "@leitbild/sea"`. Pure functions; the caller brings a `read(file, from?, to?)` that returns bytes, so the
same reader serves a server, a browser and a test.

| Call | Gives |
|---|---|
| `openSea(read)` | the edition, the national lists and the cells' index; checks the form, bytes and SHA-256 of `sea.rows` |
| `loadCell(read, sea, key)` | one cell; an empty one where the file has none |
| `under(sea, cell, at)` | `land`, `dries`, `water` (with the depth band), `unsurveyed` or `unknown`; whether in a danger area or the fairway area; the quality zone; the lanes, separation zones and ruled areas the position lies in |
| `levels(sea, at)` | NN2000 and mean sea level over chart zero at the nearest node of each grid |
| `seen(mark, from)` | the colour a light shows towards a position: a sector's colour, `dark`, or its own colour all round |
| `flowAt(lane, at)` | the way traffic runs in a lane there, degrees true |
| `near(rows, at, within)`, `along(lines, at)`, `inside(rings, at)`, `metres`, `bearing`, `offset` | the measuring every list shares |
| `cellAt`, `cellsOf`, `cornerOf`, `stepsOf` | the cells' numbering and the positions' steps |

`under` throws for a position outside the cell it was given: a wrong cell is the caller's mistake, never a fact about the sea.
The reader also refuses, with a sentence: another form, a file whose bytes or SHA-256 differ from what `edition.json` states, a cell cut
short, and a row that names a quay the file does not hold. Its tests run on made data and on an excerpt of the real file at two
places far apart (`packages/sea/test/file/`); `sea-excerpt.ts` cuts such an excerpt.

## The sources

All free and open, fetched on 24 December 2026 with no account, key or agreement beyond the open licence; 1.80 GB in all on disk
(the chart tables are kept inflated). The day of the data is the day the publisher states in the data, where it states one.

| Item | Publisher | What | Licence | Day of the data | Size |
|---|---|---|---|---|---|
| `30-sea-depth` | Kartverket | [Sjøkart - Dybdedata](https://kartkatalog.geonorge.no/metadata/2751aacf-5472-4850-a208-3532a51c529a): land, drying areas, depth areas, shoals, islets, danger areas, unsurveyed areas (seven tables of the national archive) | CC BY 4.0 | 21 December 2026 | 1,670 MB |
| `37-sea-quality` | Kartverket | the same archive: the survey's quality zones | CC BY 4.0 | 21 December 2026 | 17 MB |
| `31-sea-levels` | Kartverket | [NN2000 over sjøkartnull, Middelvann over sjøkartnull](https://kartkatalog.geonorge.no/?text=sj%C3%B8kartnull), version 2026b | CC BY 4.0 | 13 October 2026 | 11 MB |
| `32-sea-fairways` | Kystverket | [Hovedled og Biled](https://kartkatalog.geonorge.no/metadata/8ff1538a-a93c-4391-8d6f-3555fc37819c), lines and area | NLOD 2.0 | 1 January 2026 | 22 MB |
| `33-sea-traffic` | Kystverket | [the areas of the sea traffic regulations](https://kart.kystverket.no/sjotrafikkforskrift): separation schemes, service areas, two-way fairways, precautionary areas, recommended routes, anchorages, pilot boarding places | NLOD 2.0 | as fetched | 2 MB |
| `34-sea-marks` | Kystverket | [Navigasjonsinstallasjon](https://kartkatalog.geonorge.no/metadata/94b8c392-e2c8-426a-8dbe-ae828049a1df): lights with sectors, marks, racons, leading lines | NLOD 2.0 | as fetched | 65 MB |
| `35-sea-routes` | Kystverket | [Referanseruter for navigasjon](https://kartkatalog.geonorge.no/metadata/25b83fc1-f2bd-4052-bd2d-bd949ac0f402) | NLOD 2.0 | as fetched | 5 MB |
| `36-sea-ferries` | Statens vegvesen | [national road database](https://dataut.vegvesen.no/en/dataset/nvdb-les-nasjonal-vegdatabank): ferry quays, links and ramps with what they belong to | NLOD 2.0 | as fetched | 3 MB |

Credit lines: "© Kartverket"; "Contains data under the Norwegian licence for Open Government data (NLOD) distributed by Kystverket";
the same for Statens vegvesen (NVDB). Both licences ask that changes are stated: each source's `changed` in `edition.json` does.

## What is left out, and why

Every one of these stands in the file itself, in `says.leftOut`.

| Left out | Why |
|---|---|
| soundings (the chart's single depths) | 443 MB; the depth areas carry the bands. They are the only depths at a point, so the owner decides |
| depth curves, the coast line | they are the borders of the depth areas and of the land |
| harbour works (quays, piers, moles, ramps) | the land map has its own; no second geometry |
| the 50 m sea terrain model | no reader needs it |
| ferry timetables | they change every week; the quays carry the stop register's ids, so a timetable can be joined |
| speed limits at sea | open (77 MB) but not on the approved list |
| the direction of buoyage | in no source fetched, so `port` and `starboard` of a lateral mark cannot be turned into a side of the vessel here |
| bridges and cables with their clearance, fish farms, tidal streams, restricted areas | not fetched |
| weather, sea state, past ship tracks, official electronic charts, fine depth grids | out by decision |

**The land of the sea file is not the land of the map.** The chart's coast and the map's coast are two surveys. The sea file's
land says where a vessel cannot be; the 3D page takes its shore, its quays and its ground from the map, never from here. How far
the two coasts lie apart has not been measured.

## How it is made

1. **Fetch**, once, with the owner's yes for each national download: `bun worlds/norway/bake/sea-fetch.ts <downloads folder>`.
   Each item goes into a folder of its own with a `record.json` (addresses, licence, credit, when, bytes and SHA-256 of every
   file). An item that has its record is left alone. It is the first fetch script in the repository; the client names itself
   plainly and sends nothing of ours. The raw files stay out of the repository, beside the map's.
2. **Make**, through the Mac's gate: `bun worlds/norway/bake/sea.ts <downloads folder> <out folder> --prove <west,south,east,north> …`.
   The chart's areas do not fit in memory: each ring is turned, rounded, cut to the cells it reaches (`clip.ts`) and put on disk
   by cell (`sort.ts`); then one cell after the other is packed. `sea-sources.ts` holds what each source says as rows, and is
   tested on made sources (`sea.test.ts`). `tiff.ts` reads the level grids: a second small TIFF reader beside `survey.ts`, because
   the grids are tiled, deflated 64-bit floats and the survey's files are not.
3. **Prove**, in the same run: at 2,000 random positions in each box given, and on the cells' sides and corners there, the
   finished file is read as any reader reads it and held against the uncut source rows. One difference fails the making. The
   script also scans the unpacked rows for names that may not be served.
4. The edition is a **trial** until its checks have passed; then `edition.json` gets `trial: false` and nothing else changes.

Its rhythm: the chart data is renewed by the publisher every week, the marks daily. A new edition is a new folder; nothing asks
for one until a reader needs something newer.

## The edition of 24 December 2026

`norway-sea-20261224T214046Z`, a trial, made in 22 minutes on this Mac (peak memory 3 to 4 GB, the mapped tables counted in).

| | |
|---|---|
| `sea.cells` | 868.4 MB in 67,567 cells; 420 bytes for each km² of charted water; the heaviest cell 5.1 MB |
| `sea.rows` | 1.9 MB (13.2 MB unpacked) |
| Chart areas | 1.82 million rings with 247 million points: 206,731 land, 216,465 drying, 635,875 depth, 10,620 danger and 1,046 unsurveyed areas, 12,492 quality zones, 27 fairway areas |
| Chart points | 814,436 shoals, 64,909 islets |
| Marks | 7,753 lights (2,049 lit marks have sectors, 14,647 sectors in all), 2,969 floodlit, 13,528 fixed and 1,910 floating marks, 90 racons, 197 leading lines |
| Traffic | 1,140 fairway lines, 52 lanes, 25 separation zones, 3 precautionary areas, 6 service areas, 3 two-way fairways, 111 anchorages, 69 pilot boarding places, 697 reference and 16 recommended routes |
| Ferries | 383 quays, 401 ramps, 140 links |
| Levels | 613,354 values of NN2000 (0.20 to 2.35 m over chart zero), 740,825 of mean sea level (0.17 to 2.10 m) |

**The proof:** 5,119 positions in two boxes far apart (59.3 to 59.6° N, 10.3 to 10.8° E; 70.4 to 70.8° N, 23.2 to 24.2° E), the cells'
sides and corners among them: none differs from the source rows. It proves the cutting, packing and reading; the source rows
themselves come through the same table reader and the same turning to degrees, which `sea.test.ts` checks by itself.

**The same bytes twice:** the edition was made twice. `sea.cells` came out byte for byte the same; `sea.rows` differed only in five
labels of `says.notes` that were reworded between the two runs.

What the counts say, to be known before use:

- **Rounding.** Of 1,821 points sampled, the farthest moved 7 mm. 294 of the 1.82 million rings cross themselves after it; whether
  they did in the source was not looked at.
- **Long edges.** The longest is 166 km, in the open sea; its middle lies 34 m from the straight line on the national grid, because
  a straight line in degrees is another line. No points were added for it.
- **Lane flow.** All 52 lanes got one. Reference routes pass 12 lanes and run with the flow in all 12; 40 lanes have no such witness.
- **Lights.** Five sectors do not fit their drawn area within 1.5° (they are named in `says.notes`); the stored bearings are the
  register's. 59 lit marks have neither sectors nor a colour.
- **Depth areas.** 340 different bands. One area has its least depth greater than its most, kept as the source gives it.
- **Shoals.** 31,885 at 0.1 m and 19,107 at −0.1 m are the chart's marks for rocks, not measured depths.
- **Left out for want of data:** 11 areas, 3 shoals and 2 islets without a shape or depth, and 6 sectors whose light is not in the list.

## Publishing it

Nothing was published. What it would take is in [deployment](../50-implementation/deployment.md#the-map-data-of-the-norway-page): the trial made
through the gate with its proof, the owner's yes, an administrator's upload with `edition.json` last and the hashes compared, and
only then a release that names the edition. Two things are open: a chart in Leitbild's own page cannot read `/maps` on Synergon's
site (it answers no other site), so World hands the chart its water or an administrator adds a header; and every picture that
shows the file must show its notice, which is the work of the chart's and the page's owners.
