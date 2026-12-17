---
title: Geo data ideas for later
tldr: Improvements to the Norway scenery data worth doing after the baseline, each with what it would give, what it costs and how to prove it. Satellite colour for all of Norway, our own copy of the fine ground, measured roofs and trees, full-resolution forest data, a cabin kind and a national label check lead the list; most are now easier because the 3 GB server budget was lifted.
status: living
updated: 2026-12-17
order: 9
tags: [geo-data, ideas, future, backlog]
---

# Geo data ideas for later

## TL;DR

- **Biggest gains in looks:** satellite colour for all of Norway (1), steep ground and rock from data (9), full-resolution forest (4), measured roofs and trees (3).
- **Biggest gains in trust:** our own copy of the fine ground (2), a national label check (6), the cabin kind (5).
- **Cheaper than before:** with the 3 GB budget lifted on 17 December, several ideas that were "too big" now fit the server's 37 GB free. Each still needs its own proof and the owner's yes for any download.
- **Not listed here:** mending what the design itself still fails at (how places look, browser memory). That belongs to the build plan; see [where it stands](overview.md#where-it-stands-17-december-2026).
- **None of this is built.** Sizes are *estimates* unless marked, and agent work is in agent hours.
- **The same rules hold for every idea:** it works for all of Norway, a rule reads it, and a proof with a bar fixed first shows it helps.

## The ideas

### 1. Satellite colour for all of Norway

- **What:** Kartverket and the Norwegian Space Agency's cloud-free Sentinel-2 mosaic, 10 m, CC BY 4.0, as a colour layer under the generated land:
  - real colour for fields and far land;
  - bare rock against vegetation;
  - the snow line;
  - summer colour.
- **Why:** the horizon reviewer named pale, chalky rock and a milky haze, and the snow line today is a rule of thumb with no data behind it. Real colour could help both, most of all from the air.
- **Owner, 17 December:** not for one small area; "we can decide later if and how we can use sat imagery". So the first step is a design for the whole country, not a sample download.
- **Size:** the 2023 set is 149 GB in 90 files. Cut to a compact colour layer on our tile grid, it would be far smaller (*not estimated yet*: a first task of the design). A WMS also exists.
- **Proof:** a blind A/B against today's colours on the hold-out places, with the bar fixed first.

### 2. Our own copy of the fine ground

- **What:** host the near ground ourselves, so the picture and the server's simulation stand on the same ground, pinned by digest, and we no longer depend on a free service with no promise.
  - **Option A:** z13 for all of Norway, 3.3–4.3 GB; no outside connection from the server.
  - **Option B:** a narrow relay keeping each z15 tile the first time anyone needs it, capped at 5 GB.
  - **Now possible on disk:** z14 for Norway, 14–18 GB. All of z15, 50–70 GB, would not fit the 37 GB free.
- **Needs:** the owner's yes, and for option B a security change on the server.

### 3. Measured roofs and trees

- **What:** a `measures` archive on the same z15 tiles: each house's eaves, ridge and pitch, tree tops and low growth, from Kartverket's surface model minus its ground. Measured values replace rule values tile by tile ("measured beats rule").
- **Smallest first:**
  - on request where people go;
  - then a county pilot on one of the owner's bigger machines (about 16 GB fetched);
  - then the national pass (about 0.8 TB fetched, 4–18 GB kept; trees alone might reach about 55 GB).
- **Before starting:** ask Kartverket about the load.
- **Why it may pay:** in the blind test, rules matched measured houses in Halden, but in Aurland measured heights scored higher for houses and trees (3.7 against 3.3).

### 4. SR16 as a full raster

- **What:** SR16's 16 m forest raster (about 0.5 GB), instead of one average per N50 forest polygon. The average keeps only about a quarter of the height spread.
- **Why now:** it did not fit twice under the old 3 GB budget; it does now.
- **Proof:** blind pairs with and without it on forest-heavy places, as in [proof F](measurements.md#the-proofs).

### 5. A cabin kind, and a better default

- **What:** the label check found that cabin areas are read as villages (15 of 30), and that one default ("village" when nothing counts) causes 16 of 21 misses. The fix:
  - add a cabin kind to the rules;
  - make the default something other than a settlement;
  - draw a cabin-area look.
- **Size:** a small rules change; then new sealed hold-outs and a blind review (plan step N2).

### 6. The label check for all of Norway

- **What:** the same check on a national sample, once the national N50 is downloaded for the bake. The nine test municipalities held only 9 clearly urban places and no small-settlement ones, so urban against rural got no verdict.
- **Size:** Statistics Norway's national files are about 0.1 GB; the check script needs only a wider sample area.

### 7. Refresh places where a newer flight exists

- **What:** the ground is as old as its laser flight (2015–2022 in the test places), and 0.8–2.8 % of land is more than 0.5 m off today. Before a session at a place, fetch its newest 1 m ground once, only where a newer flight exists.
- **Needs:** the flight-outline table back (dropped because no rule read it yet).

### 8. More from NVDB

- **What:** guard rails, road markings, kerbs, lamps, widths and lane layouts (types 5, 99/519, 9, 87, 838, 616). They would make streets truer, and give the street engine real lanes.
- **Size:** unknown nationally. One count request per type first.

### 9. Steep ground and rock from data

- **What:** N50 puts rock, heath and scree in one class. Split them by slope from the ground, by SR16 gaps and, if needed, by AR50's barren-land classes above the tree line.
- **Why:** this is the world's biggest missing look: the quarry and Aurland's walls failed on it. It is the modelling step's first item.

### 10. Water that behaves like water

- **What:** NVE's river network (flow direction, names), lake depths and Kartverket's sea-floor service. Rivers could get their width and flow, and fjords their depth colour.

### 11. Landmarks and heritage

- **What:** Riksantikvaren's listed buildings and heritage sites (NLOD 2.0) as a landmark list: churches, old farms and town cores, matched to photo-made models where they exist.

### 12. Regional layers where they add something visible

- **What:** street-tree registers (Bergen, Oslo) as one point layer each. Trondheim's 3-D model only as a hint for roof shapes.
- **Rule:** keyed by id, deletable, never needed elsewhere ([principle 10](principles.md)).

### 13. Faster, smaller updates

- **What:** monthly editions of `facts` as differences against the last one, so a visitor's cache and the server's copy move by only what changed.

### 14. A national bake on a bigger machine

- **What:** run the national bake, and later the measuring passes, on one of the owner's machines with more space and cores. The owner offered this on 16 December.

### 15. Beyond the border

- **What:** Mapterhorn already holds Sweden's and other countries' ground. ESA WorldCover (10 m, worldwide) could give land cover past the border, so drives near Halden or in the north continue rightly.

### 16. Seasons, snow, night and winter

- **What:** left out of the baseline on purpose. Snow by height, latitude and date, with satellite snow lines (idea 1) as a check.

### 17. Untested corners

- A bridge or tunnel across a tile seam.
- Phones, Firefox and Safari itself.
- Replay across machines, if ever needed: a deterministic maths module (only + − × ÷, square root, abs, floor) is the written remedy.

### 18. More names to find

- **What:** the first name index holds only the places people live and the municipalities. Farms, localities, isolated dwellings and islands come from the same OpenStreetMap extract: about 200,000 more names, about 10 MB (*estimate*). Mountains, lakes and other names of nature would come from Kartverket's place-name register (SSR, CC BY 4.0), a new download that needs its own yes.
- **Proof:** a sample of names from each kind resolves to the right point, and the count of refused, ambiguous names is recorded.

## How to take one up

1. Read [principles](principles.md) and [how the data is fused](fusion-architecture.md).
2. Write the bar before any result, and how a blind reviewer will judge it.
3. List any download as one item with its size, licence and cap, and get the owner's yes.
4. When done, move the result to the page it belongs to, mark the idea "done, see …", and append to the [log](../log.md).
