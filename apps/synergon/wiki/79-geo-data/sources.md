---
title: Geo data sources
tldr: Every open national dataset weighed for scenery anywhere in Norway, with publisher, licence, size, freshness and what it gives. Six are used (OpenStreetMap, the building register, N50, SR16, NVDB and Kartverket's 1 m ground through the Mapterhorn pyramid); Statistics Norway's data is kept only to check the rules; the rest are set aside with reasons.
status: living
updated: 2026-12-17
order: 2
tags: [geo-data, sources, licences, norway]
---

# Geo data sources

## TL;DR

- **Used:** OpenStreetMap as the base; the building register for building types; N50 for land cover where OSM is blank; SR16 for forest; NVDB for the signs and signals OSM lacks; Kartverket's 1 m ground through the open Mapterhorn pyramid for heights.
- **Kept only as a check:** Statistics Norway's settlements, residents and building counts. The rules never read them, so they can judge the rules.
- **Set aside, with reasons:** closed datasets (FKB, aerial orthophotos), coarser duplicates (DTM10, DTM50, CORINE, WorldCover), unread extras (SEFRAK), and satellite pictures (decided later, only for all of Norway).
- **Every source is free and open, with no account,** and needs its credit line on the page (section 5).
- **Sizes** were *checked* in catalogues and listings on 16 December 2026 unless marked *estimate*.

## 1. Sources used

| Source (publisher) | What it gives us | Licence, credit | Form and access | Size, all of Norway | Fresh |
|---|---|---|---|---|---|
| **OpenStreetMap**, Norway extract | Building outlines (4.19 million; 95.7 % carry a kind, 5.2 % storeys or height, 0.9 % a roof shape). Roads with class, lanes, surface, bridge, tunnel, lighting, speed and one-way. Land use, water, coastline, walls, hedges, fences, lamps, single trees, crossings, shops and amenities. Place names with their other names, for finding a place by name | ODbL, "© OpenStreetMap contributors"; a database made from it must carry the same licence | one `.osm.pbf` file from a mirror | 1.38 GB (*checked*, extract of 8 October 2026) | daily mirrors |
| **Building register** (Matrikkelen Bygningspunkt, Kartverket) | One point per building: official building type (house, flats, barn, cabin, boathouse, garage, industry, church …), building number, status such as "being built", a pre-1900 flag. **No storeys** in the open file (*checked*) | CC BY 4.0, "© Kartverket" | GML or FGDB, whole country or by municipality | 604 MB GML, 590 MB FGDB | daily |
| **N50 Kartdata** (Kartverket) | Land cover at 1:50,000: fields, forest (one class), bog, lakes, rivers, open land (rock, heath and scree together), glacier, built-up, quarries; also contours and names | CC BY 4.0, "© Kartverket" | FGDB, GML, SOSI or PostGIS; whole country, county or municipality | 4.08 GB FGDB; 1.7–21.6 MB a municipality | weekly |
| **SR16 forest resource map** (NIBIO) | Per 16 m cell: tree species, mean and upper tree height, crown cover, site class, volume. A model from laser, photographs and Sentinel-2; about 50 % relative error on single values (*source*) | NLOD, "Kilde: NIBIO" | raster or stand polygons by area order; WMS for pictures | not listed (*unknown*); about 0.5 GB as a 16 m raster (*estimate*) | raster August 2026, polygons November 2026 |
| **NVDB** road database (Statens vegvesen) | Sign plates (type 96) with number, position and facing; traffic-signal installations (type 89); crossing plates (516). Also lanes, widths, bridges and tunnels (fetched for the five test squares only), and guard rails, lamps and markings (not fetched); none of these nationally | NLOD 1.0 | API v4 by box; the `X-Client` header is required; no key | about 0.7–1.4 million plates (*estimate*); 1–2 GB as fetched, 10–30 MB once packed (*estimate*) | live |
| **Ground heights:** Kartverket DTM 1, read through the **Mapterhorn** pyramid | Bare-earth heights from airborne laser: 1 m cells in Kartverket's source, about 1.2 m a pixel at z15 near 60° N. Mapterhorn is an open project that turns national height models (Kartverket's for Norway, others' for Sweden and beyond) into one world pyramid of tiles | Kartverket CC BY 4.0; every source is listed in Mapterhorn's `attribution.json` | 512-pixel lossless WebP tiles, Terrarium-encoded, z0–z15, from a CDN, CORS open. Its FAQ allows downloading, caching, self-hosting and commercial use, with "currently" no rate limit; there is no formal terms document, service promise or update schedule | DTM 1 source 437 GB (*source*); z15 50–70 GB, z14 14–18 GB, z13 3.3–4.3 GB, z0–z12 about 1.9 GB (*estimates* from measured bytes per km²) | flights up to 2025 (2015–2022 in the test places) |

**Why these six:**
- **OSM** is nearly complete in Norway, because its buildings were imported from Kartverket's cadastre. It is the only open source with roads, furniture and land use together.
- **The register** says what a building is, which OSM often doesn't. 3.98 of 4.18 million OSM outlines carry its building number, so the two join exactly.
- **N50** fills land cover where OSM is blank or only "residential": 7–31 % of a town's area.
- **SR16** is the only open source of tree species and height per place.
- **NVDB** is needed because OSM has only 6 % of the give-way signs and 1 % of the speed signs (proof S, *measured*).
- **Mapterhorn** gives Kartverket's ground and the land abroad in one pyramid. It agreed with Kartverket's 1 m ground to 1.5 cm at the median (proof M, *measured*).

The sources of the sea (chart depth data, sea levels, fairways, traffic areas, aids to navigation, reference routes, ferry quays) are listed with [the sea file](sea-file.md#the-sources).

## 2. Kept only to check the rules: Statistics Norway (SSB)

| Product | What | Licence | Size |
|---|---|---|---|
| Urban settlements (tettsteder) | outlines of places with at least 200 residents and houses normally under 50 m apart; residents | NLOD, "Kilde: SSB" | 993 outlines; 85.6 MB GPKG for Norway (2026) |
| Residents per 250 m | people per populated cell | NLOD | 224,761 populated cells (2025); 19.2 MB GPKG (2026) |
| Buildings per grid cell | counts by type, holiday homes included, per 1 km or 250 m | "No conditions apply" | 119,510 cells of 1 km |

The rules that label a place as town, village or farm never read these, on purpose. So these can serve as truth in the label check: SSB counts registered residents, which the rules never see. For the nine test municipalities, 43.2 MB was fetched on 17 December 2026 with the owner's yes.

## 3. Looked at and set aside

| Source | Why not now |
|---|---|
| **DOM 1** surface model (Kartverket, CC BY 4.0) | Roofs and tree tops measured as surface minus ground. Needs a national pass of about 0.8 TB of requests, so it is an [optional later layer](future-improvements.md). In the blind test, rule-height houses scored as well as measured ones (3.3 of 5 both ways), and rule trees scored better than measured ones (3.3 against 1.7) in Halden (P4b) |
| DTM 10, DTM 50 (Kartverket) | old and coarser; Mapterhorn's coarse levels are newer and better |
| Copernicus DEM GLO-30 | 30 m and includes trees and roofs; already Mapterhorn's base where nothing finer exists |
| AR50 (NIBIO, NLOD) | Land types, including barren land above the tree line. A likely later addition if rock and heath need telling apart (heath against rock against scree is one class in N50) |
| FKB-AR5, FKB-Bygning, N20 | not open (Norge digitalt licence) |
| INSPIRE buildings WMS | non-commercial licence |
| Overture buildings | ODbL; in Norway it adds little to OSM. Its attribute names are worth borrowing |
| ESA WorldCover 2021 (CC BY 4.0) | 10 m, 76.7 % accurate overall; coarser in meaning than N50. Useful abroad |
| CORINE land cover; Copernicus tree cover density | too coarse; redundant with SR16 |
| **SEFRAK** (buildings before 1900, NLOD 2.0, 52.8 MB) | dropped on 17 December: no rule reads it, and the register already flags pre-1900 buildings |
| Flight outlines (how old each place's ground is) | dropped on 17 December: no rule reads them. They come back if places are refreshed where a newer flight exists |
| **Norge i bilder** aerial photographs (0.1–0.25 m) | restricted licence; looking by hand is fine, automatic use is not cleared |
| **Sentinel-2 cloud-free mosaic** (Kartverket and the Norwegian Space Agency, 10 m, CC BY 4.0) | Open and derivable, and 149 GB for 2023 in 90 files; a WMS also exists. The owner (17 December): not for one small area; whether and how to use it is decided later, and only for all of Norway |
| N250, N1000 (CC BY 4.0, 305 MB and 21.9 MB) | generalised N50; possibly colour for far land |
| NVE glaciers, ELVIS rivers, lake depths, topobathy (NLOD / CC BY 4.0) | N50 has glaciers and water outlines; flow direction and depth are [ideas for later](future-improvements.md) |
| Riksantikvaren heritage and listed buildings (NLOD 2.0) | a landmark list for later |
| Place names, SSR (CC BY 4.0) | not needed for the scenery yet |

## 4. Richer data in some regions

The owner asked on 16 December what richer data exists only in some places. Such data is allowed only as an optional layer on top, never as something the general path needs.

| What | Where | Licence | What it would improve | Effort |
|---|---|---|---|---|
| Street-tree registers | Bergen (2022), Oslo | Bergen "no conditions"; Oslo NLOD (*not verified* on its own page) | the real avenue, with species, in street views | small: one point layer |
| A 3-D city model | Trondheim, 36 km², 2014, a mesh without ids | NLOD | roof shapes in one centre, 11 years old | medium; only as a roof-shape hint |
| Denser laser | Bergen 2018, 5 points/m² (CC BY 4.0) | | little, while nothing is measured | none for now |
| Municipal furniture | city portals | NLOD | little: mostly in OSM already | none |

How such a layer fits is in [How the data is fused](fusion-architecture.md#beside-facts).

## 5. Licences and credit lines

| Source | Licence | Credit line |
|---|---|---|
| Kartverket (N50, building register, DTM, DOM) | CC BY 4.0 | "© Kartverket" |
| NIBIO (SR16, AR50) | NLOD | "Kilde: NIBIO" |
| Statens vegvesen (NVDB) | NLOD 1.0 | "Source: NVDB / Statens vegvesen" (wording *not verified*) |
| SSB, NVE | NLOD | "Kilde: SSB" |
| Riksantikvaren | NLOD 2.0 | |
| OpenStreetMap | ODbL | "© OpenStreetMap contributors". `facts` is a database made from OSM, so it carries the ODbL notice in its metadata |
| Mapterhorn | per source | render its `attribution.json` list |
| ESA WorldCover (if ever used) | CC BY 4.0 | the project's long credit text |

Not usable at all: FKB-Bygning, FKB-AR5, FKB-Veg and N20 (Norge digitalt); INSPIRE Buildings WMS and GlobalBuildingAtlas (non-commercial).

## 6. Not known yet

- Rate limits for Kartverket's height service, NVDB and Mapterhorn: none are published.
- SR16's and AR50's download sizes, and the size of the flight outlines.
- NVDB's national count of sign plates. One count request would settle it.
- N50 land cover in `facts` nationally: only forest is estimated, at about 0.3 GB an edition.
