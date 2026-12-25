---
title: Geo data sizes, speeds and proofs
tldr: The numbers behind the Norway scenery data, as of 19 December 2026. About 9–10 GB downloaded, about 3.4 GB served as planned (the national edition of facts 2.245 GB in form 5, after 2.86 GB in form 4) and 2–9 MB a minute per visitor (estimates), with every proof listed against the bar written before its result.
status: living
updated: 2026-12-25
order: 7
tags: [geo-data, measurements, proofs, sizes]
---

# Geo data sizes, speeds and proofs

**Status:** sizes for a design that is not built yet; proofs run on 16–17 December 2026 on the project's Mac under shared load, unless marked otherwise. The special words are explained in [start here](overview.md#words-used-here).

## TL;DR

- **Sizes** (*estimates* from *measured* rates): about 9–10 GB downloaded once, about 3.4 GB served, 2–9 MB a minute per visitor. The first national edition of facts *measured* 2.86 GB, its forest cells 1.24 GB of it; stored once each and without loss (form 5) it is 2.245 GB, with the same facts and pictures (coordinator: 2.3 GB is fine).
- **Passed:** the ground's accuracy against the edition it came from (M), the same heights to the last bit in the browsers tried (E), fetch speed (P1), tiles that join without a seam (P2), the horizon (P6), and the need for NVDB (S).
- **Passed with limits:** tiles in time (P7), only on this Mac with light tiles and unlimited memory.
- **Failed:** looks and kinds of place (P4, P4b, hold-outs), cabin areas (L), browser memory (P7), and the quarry's look and dig timing (P5).
- **This is the one size table;** the other pages link here.

## The size budget

| Row | What | Size |
|---|---|---|
| **Downloaded once** | OSM 1.38 GB; N50 4.08 GB; building register 0.6 GB; SSB 0.1 GB; Mapterhorn z0–z12 about 1.9 GB; NVDB plates and signals about 1–2 GB; SR16 unknown | about 9–10 GB plus SR16 |
| **Served from our host** | coarse ground 1.9 GB; `facts` 2.245 GB an edition in form 5 (the first national bake came to 2.86 GB in form 4; [below](#the-first-national-edition-19-december)); the name index 1.3 MB; sites and records under 0.1 GB | **About 4.2 GB, about 6.4 GB while one edition replaces another.** The 3 GB budget was lifted on 17 December; the server has 37 GB free |
| **Reserved** | the server's own fine ground: z13 for Norway 3.3–4.3 GB, or a growing copy capped at 5 GB | up to 5 GB |
| **A visitor at 80 km/h** | Mapterhorn z13–z15 1.3–1.9 MB/min; our host 0.5–1.1 MB/min | 1.9–3.0 MB a minute |
| **A visitor at 200 km/h in the air** | | 5.2–8.7 MB a minute |
| **The first view after "go"** | about 25 z15 ground tiles, worked out from P1's single-tile timings; no `facts` blob has been fetched yet | 1–2 s of fetching; the first picture about 10 s (*estimates*) |

**Bytes per km² of land** (*measured* on the Halden square unless marked):

| Layer | kB per km² |
|---|---|
| `facts` in a small town | 40–100 |
| The 2-D map (for comparison) | about 40 |
| Today's 3-D square (for comparison) | 1,100 |
| Ground z15 | 95–220 (95 where mostly sea) |
| Ground z14 / z13 | 45–55 / 11–14 (*estimates*) |
| Ground z12 | 3.0–4.8 |

**For all of Norway** (*estimates*): z15 ground 50–70 GB, z14 14–18 GB, z13 3.3–4.3 GB, z0–z12 about 1.9 GB; `facts` up to about 1.5 GB an edition; the class field 2–8 MB; NVDB plates 10–30 MB once packed.

## The ground's accuracy

Mapterhorn's ground compared with Kartverket's 1 m ground, on land under 30° slope, in five test squares (*measured*, proof M):

| Compared with | Median / p95 / p99 | Against the bar (median ≤ 10 cm, p99 ≤ 50 cm) |
|---|---|---|
| Kartverket's **2025** edition, the one Mapterhorn was made from | 1.5 / 8.6 / 18.3 cm pooled; worst p99 41 cm (Trondheim, at a seam between two files) | **pass** in all five squares, nothing left out |
| Kartverket's **2026** edition (today's) | p99 76–91 cm in three of five squares | fail, from land flown again since: new buildings, roads and pits. 0.8–2.8 % of land is more than 0.5 m off |
| Today's edition, by distance ring (2026) | to 1 km (z15) 4.2 / 24 / 81 cm; 1–3 km (z14) 4.7 / 28 / 81; 3–8 km (z13) 6.3 / 43 / 96; 8–20 km (z12) 17.8 / 93 / 185 | for information |

**The bar was re-set once.** The first run compared Mapterhorn with the 2026 edition and failed. At 20:50 on 16 December, before the next test ran, the bar was re-set to the 2025 edition, the one Mapterhorn was made from. The reason is on record: the question is whether Mapterhorn reproduces its source, while the age of the ground is a separate fact. Places flown again since need the refresh in [ideas for later](future-improvements.md#7-refresh-places-where-a-newer-flight-exists).

## The proofs

| Proof | Question | Bar | Result | Verdict |
|---|---|---|---|---|
| **P1** | How fast do the services answer? | Mapterhorn p90 ≤ 0.5 s | a z15 tile in 103 ms (p50) and 348 ms (p90); Kartverket 2 × 2 km in 1.4–1.9 s | pass |
| **M** | Is Mapterhorn the ground? | see the table above (re-set once) | see above | pass against 2025; fail against 2026 |
| **E** | Is the ground equal to the bit? | every value equal in Bun, Chrome, WebKit | 0 of 10,000 heights differ after the fix (the first run with degrees differed by 17 nm); 0 of 5.24 million decoded values. The server, Firefox, Safari itself and phones not checked | pass |
| **N3** | Does the ground module for the real page hold both lines above, and in more browsers? | the same accuracy in every square; 0 differ in Bun, Chrome, WebKit, Firefox and one phone | land under 30°: median 1.3–2.5 cm, p99 10–41 cm in the five squares (pooled 1.5 and 18.3 cm); 0 of 100,000 position numbers and 12,000 heights differ in the four engines; 634 tiles (166 million points) decode as a second decoder has them. No real phone has run it | passed, except on a phone |
| **N4** | Do outlines rounded to steps (roads 10 cm, areas 25 cm) keep their shape? | no road end moves over 7.07 cm; every band within its bar; no new crossing inside a square's own kilometre plus 50 m | 0 ends over the bound (7.07 cm at most); 0 bands over the bar; 0 new crossings at all five places (three in the far halo, not drawn, not counted, by the coordinator's rule) | pass |
| **N5** | Do squares built alone join? | 0 houses lost or doubled; 0.000 cm along every line; a fresh reviewer cannot tell a joined view from a whole one | the counts all 0; the reviewer, second round, told 3 of 9 pairs apart by the far edge of built land (not by a line), 0 wrongly, 6 "cannot tell" | pass |
| **N10, bridges** | Do wheels stay on bridge decks, and step on and off them? | wheels on the deck within 5 cm; no step over 2 cm; what passes beneath stays beneath | every deck end meets its road exactly (19 ends); largest step 0.9 cm at Trondheim and 0.6 cm at Henningsvær; Halden 36 cm and Aurland 21 cm at four spots, frozen as known limits; roads beneath that took a deck: 66 points in the nine places before the fix, 0 after | pass at 2 of 4, frozen |
| **P2** | Do 1 km tiles join? | no step, gap, doubled or missing thing; a blind reviewer cannot tell | 0 of 2,867 houses lost or doubled; 0.000 cm step; the reviewer "cannot tell" | pass |
| **P7** | Do arriving tiles keep pictures smooth, in time and within memory? | no picture over 20 ms from a build; every tile ready before its edge; the tab within the device's budget | 1 of 17,453 pictures over 20 ms (33 ms); every tile 46 s or more early at 80 km/h, 16.7 s at 200 km/h; **the ring of tiles 1.5–1.7 GB**. Tiles were served from this Mac; 60 of 64 stood on z12 ground with no plants, traffic or people; memory was unlimited. Held to a laptop's budget, 16–18 tiles a run arrived 1.3–1.7 s late | frames pass but for one picture; time pass within those limits; **memory fail** |
| **P6** | Mountains to the horizon, cheaply | truer than today's in 5 of 6 blind pairs and worse in none | truer in 6 of 6; real land to 31–66 km; 0.4–1.0 MB a square (lean mesh 0.2–0.26 MB); 3.5–5 ms a frame in flight with the lean mesh | pass |
| **S** | Is OSM enough for signs and lights? | NVDB needed where OSM finds under 80 % | OSM has signals 73 %, give-way signs 6 %, speed signs 1 %, crossings 80 % | NVDB needed |
| **F** | Can sources be dropped? | only if a blind reviewer notices nothing | without the register: 0 class cells changed, 0.5–5.2 % of buildings; N50 forest alone loses 16–72 % of trees; a blind reviewer saw a difference in 6 of 6 pairs | all used sources stay; two unread ones dropped |
| **P4, P4b** | Do the same rules make places rightly different? | kinds right; believability 4 of 5 everywhere; drone views level with the reference; street views ≥ 4 of 5 | P4b: kinds 5 of 5; street views 5 of 5; believability 2–4; drone views level in 2 of 5 | fail (looks) |
| **Hold-outs** | Do the rules carry to unseen places? | a blind reviewer names the kind; the place is believable | the reviewer named the kind rightly in 0 of 4; believability passed in 4 of 4. The rules' own label was right for one (Koppang, "village"), so there the drawing failed | fail |
| **L** | Do the rules' labels agree with Statistics Norway? | urban against rural ≥ 0.85 overall and ≥ 0.75 a stratum; cabin places called a settlement ≤ 0.20 | 74 places, fewer than the 100 designed; urban 9 of 9 right; rural 29 of 35 (0.83); cabin places called a village 15 of 30, never a town; 16 of 21 misses from one default rule | **no verdict** on urban against rural (too few urban places); **fail** on cabins |
| **P5** | A custom site in generated land, with digging | nothing inside, no rim step, no seam, exact digging, a dig shown within one frame | 0 things inside, 0 cm step, digging exact (0 of 2,097,152 cells differ by dig order); a dig shown after 28.8 ms (two frames); the look failed three reviews | mechanism pass; **look and dig timing fail** |

**The label check in practice:**
- The rules call a place "village" when nothing in it counts, and that one default made most of the misses. The fix is small: a cabin kind, and a default that is not a settlement.
- The check used Statistics Norway's data only as its answer key. The scenery never reads it, so the result changes nothing about where the scenery works.

## Memory in the browser

- **One view of a 1 km tile:** 112–153 MB per copy, and three.js keeps two copies, so about 225–306 MB (*measured*). 94–95 % of it is geometry.
- **The ring around a visitor:** about 1.5 GB driving and 1.7 GB flying (*measured*, P7).
- **What a device can spare for the ring** (*estimates* from published sources, for the whole tab minus today's page):

  | Device | Whole tab | Left for the ring |
  |---|---|---|
  | mid-range phone | 500 MB | about 90 MB |
  | recent phone | 1,000 MB | about 590 MB |
  | office laptop | 1,500 MB | about 1,100 MB |

- **Four savings** would bring the ring to about 300 MB (*estimate*): geometry kept once; a smaller vertex with cars as instances; tile-sized ground maps; a builder that lets go of its plan.
- **First savings on the Norway page (17 December, not yet measured in a browser):** a corner of a shape weighs 36 bytes, not 60 (the ground 28, wires 16):
  colours as square roots in one byte, directions in one byte each, shading values as half floats, corners counted in two bytes where a piece
  has fewer than 65,535. The fine ground's lawn and road layers share one set of corners. One piece's bytes fell to 43–56 % (*measured*
  on one piece of Halden, levels 0 to 2); the largest error is 0.4 % of a colour and 0.23° of a direction. The sun's shadow keeps one byte of
  colour and 16 bits of depth: 48 MB instead of 128 (*computed*). Whether the pictures stay the same is checked pixel by pixel against the code
  before (bar in `work/anywhere-norway/proofs/N6-moving/BAR.md`).
- **Parked cars as copies (17 December):** the page keeps three car bodies (an estate, a saloon and a smaller hatch, the estate's
  body scaled) and draws each parked car as a copy of one of them: 44 bytes a car (body, place, turn, tilt along and across the ground,
  paint) instead of about 43 kB of its own corners (*computed*). A copy keeps its wheels upright and follows the ground's slope as before;
  its painted panels take the car's colour, glass, tyres and lights keep theirs. Against the cars as they were made before: normals,
  colours and shading identical, positions within 3–5 cm, the ground's 2 cm steps; one car on a shore's kink 26.5 cm higher (*measured*
  on Halden's square 293/6559, `sandbox/n6/cars-same.ts`).
  - This assumes the builders' 190–325 MB of spare memory is reclaimed, which is not confirmed.
  - 300 MB is enough for laptops and recent phones, not for a mid-range phone. Whether to shrink the page further or name that phone unmet waits for the owner.

## The ambulance as the car (N10, 18 December)

As built on 18 December: the visitor drives the library's road vehicle, the first component that states the role `road-vehicle`: then the ambulance. (Today the page offers every release with that role and drives the one asked for, else the ambulance, `worlds/norway/vehicle.ts`.) The page reads its
model, its joints and its card from the library and nothing of it by name: the street engine plays it as long as its facts say (5.932 m) and as
fast as the road allows, keeping its body (2.02 m, the card's `width`) 0.2 m inside the road's edge; its wheels turn and steer by its own joints, and
its lamps light as the engine's row says (one bit each for brake, reverse, left, right, blue and head; the indicators blink 1.5 times a
second, with the arrow on the bar). V switches between the driver's seat and a view from
behind. The bar's words are ride-along's (`work/ride-along/DRIVING-DESIGN.md`): the speed, what it keeps, the road it will take.

Measured on this Mac with the ambulance built from source (*measured*, `work/anywhere-norway/proofs/N10-drive`):

| | First picture after "go" | Speed held | One picture in twenty within | Eye jumps over 20 cm | Errors |
|---|---|---|---|---|---|
| Halden | 16.9–17.7 s | 15 km/h | 17.9 ms | 0 | none |
| Aurland | 16.8 s | 52 km/h | 17.8–18.0 ms | 0 | none |
| Halden, the engine of 19 December | 16.9 s | 15 km/h | 18.3 ms | 0 | none |
| Aurland, the engine of 19 December | 16.8 s | 52 km/h | 18.2 ms | 0 | none |

The streets bake against the engine's own rules (ride-along's check on the nine places, 18 December): 8 of 315,500 roads differ, about 60 m in
three places, all from stretches exactly 0.5 m long that the bake, counting whole centimetres, drops as the rule says; no give-way sign differs
(*measured*).

## Known limits of the drive (N10, 18 December)

- **A quick key tap, mended (19 December):** the page kept only the keys down at the moment of a picture, so a tap shorter than one was lost:
  the up arrow, the right arrow and V let go at once did nothing. Now a key changes at most once from one picture to the next, in the order
  it was pressed (`packages/bar/keys.ts`, on foot and in the air too). The same taps set the van going, choose the road and go outside, and
  Space stops it (*measured*, one run at Aurland; T by the unit test only).
- **A wide vehicle on a narrow road, mended (19 December):** the engine kept every vehicle at least 1.3 m right of a two-way road's middle,
  whatever its width, so on a service road (drawn 3.6 m wide) the ambulance's body ran 0.51 m past the edge and grazed cars parked in bays at
  Halden's start (*measured*). The engine of Leitbild main d0bcf2192 keeps a played thing's body 0.2 m inside the road by the width the page
  passes from its card; the van now passes that row clear of it (picture, `proofs/N10-drive/pictures-signals`). Its mirrors may still reach over
  the edge, as they pass above a kerb.


Bridges, frozen as they are on the coordinator's decision after the last run; each place where wheels still step more than 2 cm:
- Halden, mid-bridge: two decks of one crossing meet at different heights, and one point reads the other deck (up to 36 cm).
- Halden, a bridge's end: the wheels drop about 21 cm leaving the deck; most likely the road on does not begin at the deck's end, so it gets no slide.
- Halden, 10 m on along the same road: the road as drawn falls half a metre over 2 m down a bank (3 cm).
- Aurland, just before a bridge: the road dips about 20 cm and rises onto the deck (21 cm); not traced.
- Two short pieces of road over 12 % made steeper by the slide onto a deck than the road as drawn (Halden 13.2 % where the road is 3.4 %, Henningsvær 12.5 % where it is 11 %).
- Tunnels: a car park in Tromsø that a tunnel stretch joins to more than 12 % apart stays closed.

Tunnels, closed as a topic on the coordinator's decision (18 December) until the owner or N10's own drives show a real problem:
- **The rule in use (rule E):** a mouth's height read from the ground is offered to the 12 % choice like any measured point, not fixed. Inside
  every tunnel of Norway 2 pieces of 20 m stay over 12 %, the steepest 17.6 % (before it: 176 pieces, the steepest 111.8 %; *measured*).
- **Steep ramps outside a mouth stay:** where the rule dropped a mouth's ground height, the road outside eases from the tunnel's floor to its
  own ground over its last metres, and can be steep: on service roads up to 356 % over 20 m, and a road cone under a bridge's end at 160 %
  that was there before. The ten worst are listed in `work/anywhere-norway/cases/TUNNELS.md`.
- **No closing of such mouths:** closing a tunnel where the road outside would have to climb more than 12 % to reach it was tried and
  dropped. Measured 40 m straight out along the tunnel's line, it closed 6.6 % of the main roads' tunnel length, real tunnels among them
  (*measured*). A later closing must measure along the road outside, not along the tunnel's line.

## The first national edition (19 December)

Baked on this Mac from 01:00 to 01:26: reading the national files 7 minutes, place names 12 s, the squares 11.4 minutes (*measured*,
`work/anywhere-norway/sandbox/n5/jobs/70-read-norway.txt` and `71-norway.txt`). 397,426 squares of 1 km in 297 files, **2.86 GB**; 4.31 million
houses (4.03 million with a type from the register), 2.17 million roads settled for driving, 5,775 tunnel stretches with measured heights.
The nine test places keep their kinds of place against the bake from the municipalities' own files: 34 of 19,668 squares another kind, none gone.

What it is made of (every 10th square, each part left out in turn, *measured*): forest cells 1,236 MB, the 1:50,000 map's areas 659 MB, the
detailed areas 537 MB, roads and bridges 291 MB, houses 177 MB, lines and street things 9 MB. Streets taken from OpenStreetMap are 10 % of it.
The forest had been estimated at 0.24–0.3 GB from only 82 squares; nationally a square with forest carries about 5 kB of it.

The forest stored other ways (forest alone, squeezed alone, *measured* on every 10th square):

| Way | MB |
|---|---|
| As now: 77 × 77 cells of 16 m (the square and its halo), three planes | 1,135 |
| Lossless: cover and height only where there is forest, each as its step from the cell west of it | 945 |
| The same cells without the halo (the page reads the next square's) | 785 |
| Both | 653 |
| Height in whole metres, cover in tenths | 941 |
| 32 m cells | 328 |
| 32 m cells, no halo, lossless | 187 |

**Decided (coordinator, 19 December):** lossless, and without the halo; 16 m cells stay, as the owner decided. See [the forest in files of its own](#the-forest-in-files-of-its-own-form-5-19-december).

**A later saving, not done:** the areas of both maps (1.2 GB) are also stored with each square's 100 m halo. Reading them from the
neighbours, as the forest now is, would save part of that; not measured. Not now, on the coordinator's word: 2.3 GB is fine.

## The forest in files of its own (form 5, 19 December)

On the coordinator's decision (b): each 16 m forest cell is stored once, by the square its south-west corner lies in, in a forest file of its
region beside the facts file (the same layout: lengths, then each square squeezed by itself), without loss: the kind of every cell, then
cover and height only where there is forest, each as its step from the cell west of it. A square with forest and nothing else gets its cells
too. The page reads a square's facts and the forest of it and its eight neighbours at the same time and puts together the same 77 × 77 cells
as before; nothing after that changed. Bars written first (`work/anywhere-norway/proofs/N10-forest-halo/BAR.md`; amended before any comparison
ran, because the national read of 19 December had given the nine places other inputs: both sides are now national editions):

| Bar | Result |
|---|---|
| The nine places' regions, every square, form 4 against form 5 | 20,294 squares (14,957 with forest): **0 differ**, in facts or forest cells (*measured*) |
| All Norway, every 10th square | 39,742 squares (25,069 with forest): **0 differ** (*measured*) |
| The same pictures, Halden and Aurland | eight views (from the air and at a forest edge), form 4 against form 5: **0 pixels differ**, the same triangles drawn; two runs of form 4 also 0 (*measured*) |
| Size at most 2.4 GB | **2.245 GB**: 297 facts files and 219 forest files; the forest 632 MB instead of 1,236 (*measured*) |
| Drives as before | Halden 16.9 s to the first picture, 219 m, one picture in twenty within 18.0 ms; Aurland 16.9 s, 505 m, 18.5 ms; no jumps, no errors (*measured*) |

What the local server sent until the first picture, the national editions, requests and bytes (*measured*, one run each):

| | Facts | Forest | Ground heights | In all |
|---|---|---|---|---|
| Halden, form 4 | 9, 345 kB | none | 41, 3.38 MB | 50, 3.72 MB |
| Halden, form 5 | 8, 281 kB | 21, 53 kB | 31, 2.58 MB | 60, 2.91 MB |
| Aurland, form 4 | 9, 155 kB | none | 46, 4.51 MB | 55, 4.67 MB |
| Aurland, form 5 | 9, 109 kB | 24, 77 kB | 46, 4.51 MB | 79, 4.70 MB |

- At Aurland, where both runs built the same squares by the first picture, the map's bytes rose by 31 kB (0.7 % of all); at Halden the
  second run had built fewer squares by then, so its smaller total says nothing. The ground heights are nine tenths of what comes before the
  first picture.
- **No wait in a row is added:** a square still comes after two reads one after the other (its region's lengths, then its bytes), and after
  one where they are known, its forest included: the forest files' lengths are read beside the facts' and the nine forest parts beside the
  square's facts (a test counts the rounds, `facts.test.ts`). It adds 21–24 small requests, side by side.
- **The 17 s is not bytes:** after the car stands, the page waits until every piece near the eye is drawn at its level, or 15 s (`visit.ts`);
  in these runs the pieces had not settled by then. That wait was where the 10 s target lay; it is gone
  ([the first picture](#the-first-picture-and-a-lost-connection-19-december)).

## The released page at 20 random spots (19 December)

The built release page, its map data read as our host serves them and its heights straight from Mapterhorn, driven at Halden, at Aurland and at 20
spots. The spots came from a seeded draw over the 397,426 squares, among those with a road; rule and bar were written before the first run
(`work/anywhere-norway/proofs/N10-release/BAR.md`). The bar: the van stands within 5 m of a road's middle and within 30 cm of the ground,
drives at least 20 m and reaches 10 km/h, no page error.

| | Drawn spots that drive off | That meet the whole bar |
|---|---|---|
| First round | 12 of 20 | 10 of 20 |
| After the mends below | 20 of 20, one of them on a repeat | 20 of 20, the same one on a repeat |

- **Measured in the last round:** the first picture 16.2–22.0 s after "go", nineteen pictures in twenty within 17–73 ms with two browsers side by side (not a
  frame-rate measurement), no eye jump over 20 cm. Aurland also drives with one in ten of our host's answers refused.
- **The repeat, spot 09:** in the last round its picture froze after 29 m, within about 2 s of this Mac's display turning off (the system's own
  log); the likely cause, not proven. Four more runs of it passed, 181–182 m each.
- **The eight that did not start:** at three the nearest square holds forest tracks only, which the engine does not drive. At five the engine
  did not know both ends of any road there, because it was told of drawn squares only (1 km around). It drives a road once it knows all that meets
  at both its ends, and in the country the next junction can lie many squares on. Now the page also reads the roads of every square in which a
  drawn square's roads end, starts on a road whose two ends are known, and passes over squares without a road the engine drives
  (`worlds/norway/drive.ts`). One spot in Kautokeino therefore starts 9.9 km from the place asked for.
- **The van's height, mended too:** where its road's line runs against it, a standing van took the height of its rear axle from ahead of it.
  That, not only the lean of the road, put it 31, 42 and 79 cm low at Aurland, Voss and Sandefjord in the first round; now 16, 28 and 25 cm.
- **The van did not lean with its road** in these runs, so its uphill wheels sank in; [mended since](#the-van-on-sloping-roads-and-level-roads-tried-19-december).
- **The other 30 of the 50 spots** (19 December, on the page with the faster first picture; the same draw carried on, bar written first,
  `work/anywhere-norway/proofs/N10-spots/BAR.md`): **30 of 30 meet the whole bar** at the first try. 118–402 m in 30 s, no eye jump over 7 cm, the first picture after 3.4–10.2 s.
  With two browsers side by side, 18 of them had fewer than nineteen pictures in twenty within 25 ms; the three worst, repeated alone, were within it (19.5–22.4 ms). One
  starts 15 km from the place asked for, one 5.5 km, the others within 1 km.
- **Not tried:** a phone or a tablet (the drive needs a keyboard), another browser than Chrome.

## The first picture, and a lost connection (19 December)

The built release page at Halden, Aurland, Oslo and the 20 drawn spots (one of them twice), by car, in four visits of six places, one browser at a time on this Mac; heights
straight from Mapterhorn. Rule and bars were written before the runs they judge (`work/anywhere-norway/proofs/N10-first/BAR.md`).

| | Bar | Before | Now |
|---|---|---|---|
| From "go" to the first picture drawn, middle / worst | 10 s / 15 s | 16.6–32.6 s in seven openings | **4.4 s / 10.2 s** (Oslo) in 24 |
| Whole then: nothing in the picture within 1 km missing or too coarse | always | 15 pieces missing at Halden | **24 of 24** |
| First 10 s of driving: 95 % of pictures within 25 ms | always | 17.9 ms at Halden | 23 of 24; 26.0 ms at one spot in Trondheim, where the old page and this one both give 23.3 ms alone |
| The longest picture of those | 100 ms | 257 ms at Halden | **36 ms** |
| Memory standing still at Halden | +5 % | 1,390 MB | 1,425–1,448 MB (+3 to +4 %) |
| Most memory on the way at 80 km/h | none set | 2,479 MB | 2,826–2,853 MB (+14 to +15 %), worse |
| Pictures with a piece too coarse at 80 km/h, 60 s | no more than before | 977 and 1,106 | 54 |

- **What held it up:** one builder made whole squares far off before the pieces beside the visitor; a square in Oslo took 6–13 s to make; the squares of the place just left were
  still being made; and the page waited until everything stood, or 15 s, which nearly always ran out.
- **Now:** two builders before the first picture and a third after it (four from the start where the computer has 12 cores or more; `world.ts` `roomFor`, 22 December 2026), one square each at a time, the one the visitor stands in first, then what lies in the picture and the nearest, each only when no piece nearer than it is missing or too coarse; a square nobody wants any more is dropped half way; houses' shapes are
  worked out in about half the time, bit for bit the same (15 squares compared); the picture opens when all that lies in it stands, and what is behind comes while one looks.
- **Looking right round at once:** what is missing then stands after 1.9 s at Halden, 1.3 s at Nesseby, 9.1 s at Oslo.
- **A third builder** opened the middle place in 3.9 s and Oslo in 9.6 s, for 11 % more memory standing still: two it is.
- **The stutter in towns** was the street engine taking a square's roads in one go, 100–270 ms. It now gets them in parts of 12 junctions, one a picture.
- **By air over Oslo**, after Halden in the same visit, the first picture took 18.3 s; from 90 m up far more lies in it. The eleven other openings by air, on foot and by car took
  0–7.5 s.

A lost connection, all of it cut at once, heights too:

| | What the visitor sees | After the return |
|---|---|---|
| Gone for 30 s while a place opens | the page says so after 2.6 s and names the file | opens by itself after 11.4 s |
| Gone for 30 s while driving | the drive goes on (192 m, 95 % of pictures within 17.4 ms); a line says so once something is needed | line gone after 2.0 s |
| Gone for 30 s while the page loads its map | says so after 2.1 s | the start page after 1.8 s |
| The server takes questions and says nothing for 30 s | says so after 10.5 s | opens after 12.4 s |

- **Not tried:** a long drive on past the last land while the connection is gone (the page then holds the car still and says why), a slow connection, a phone.

**The same page in public** (release ccb8ffe3 of 19 December, its map from our own host over the internet; measured by the coordinator, one browser, 1280 × 800, 12 openings, mostly at a
low priority on this Mac). All 12 opened and none showed the line about a lost connection.

| Place | From "go" to the first picture |
|---|---|
| Halden | 7.3 s by car; 10.9 s on foot, as the first place |
| Nesseby, Kautokeino | 4.3 s, 8.6 s |
| Aurland | 13.0 s and 9.1 s |
| Oslo, the spot of the table above | 14.5 s as the first place, 9.4 s on coming back |
| Oslo, another spot 500 m off | 20.7, 21.4 and 16.2 s |
| From walking to flying at the same place | 0.3 s |

- **About twice the times above in places, and Oslo is over the 15 s bar.** The network is not what held it up in a recorded visit of Oslo and Aurland: the map's answers took 67 ms in the
  middle and 385 ms at most, and for most of the wait none was under way. The cause is not known; the low priority may be a little of it.
- **The first 4 s of driving:** 95 % of pictures within 17.7–19.8 ms, the longest 32 ms.

## The van on sloping roads, and level roads tried (19 December)

The van took the height of its road's middle and stood level. Now each of its four wheels stands on the road where it is, and the van lies on the four: nose, lean, and the driver's
view with them (`worlds/norway/drive.ts`, `ways.ts`). Twelve places known to lean, the same 30 s of driving on the released page and on the new one; bars written first
(`work/anywhere-norway/proofs/N10-lean/BAR.md`).

| | Bar | Released page | New |
|---|---|---|---|
| Standing: places where every wheel is within 3 cm of the road; the worst wheel | 11 of 12; 6 cm | 0 of 12; 82 cm | **12 of 12; 1.6 cm** |
| Driving: wheels within 5 cm; the worst | 95 %; 20 cm | 41 %; 92 cm | **98.2 %; 14 cm** |
| The eye's largest jump between two pictures | 20 cm | 5 cm | 2 cm |
| Change of lean, 95 % of pictures | 10 degrees a second | none | 7.7 |
| 95 % of pictures within | 25 ms | 17.5–21.1 ms | 17.8–20.8 ms |
| A fresh reviewer, four pairs, not told which is which (before the change at the sea's edge) | 3 of 4 | 0 | 4, one of them with low confidence |

- **A road beside the sea is whole now.** A height is read from points up to 1.41 m off, but a road's ground was kept above the sea only to 0.4 m beyond its edge, so wheels and asphalt dipped to the
  sea bed there, up to 14 cm in one picture. It is kept to 1.5 m now (`worlds/norway/make.ts`). At one road in Halden, torn and partly under water before, steps over 2 cm fell from 16.8 % of
  points to 2.2 %, as many as the old rule has there. The bar for pictures, "no visible wall or shelf in the
  water", **failed as written and was accepted by the coordinator after the pictures**: of the three places with the most ground raised, one (the end of a service road at a quay in Halden) now has a block
  of wall and a shelf of grass about 1.5 m wide in the water. Before, the road's end hung down into it with its kerbs.
- **Bridges and tunnels:** the bar was first "no step over 2 cm where none was before". The coordinator loosened it to 5 cm after the ground data had been seen. It is **broken as written in three places, accepted
  by the coordinator after the result**: 15.9 cm beyond one of four bridges in Halden, in the one picture in which the van turns round on the spot; and, on the ground alone, 6.6 and 7.5 cm on two roads 12 m
  past a bridge and 22 m past a tunnel, where the verge rises in jags at the road's edge. At the 69 bridge ends and tunnel mouths themselves, in 39 squares, nothing steps. No tunnel was driven: the van did
  not get into Aurland's from any start.
- **Too steep, mended since** ([level roads](#level-roads-19-december)): the ground under roads leans 12 degrees and more at 5 % of points in 14 squares, and 23 at 1 %. Real roads lean a few. The survey's bank or ditch reaches into the road as
  drawn, and the van now shows it: 17.5 degrees where it stood at one spot.
- **Level roads were tried for that and missed their bar** (`work/anywhere-norway/proofs/N10-level/BAR.md`): every road level across at the height of its middle, to 1.5 m beyond its edge, then back into
  the land over 4 m. The lean fell to 2.4 degrees at 95 of 100 points (bar 3) but 7.7 at 99 (bar 6), and steps over 2 cm rose from 0.047 % to 0.117 % of points. Over half of those came from houses and
  water, which change the ground after the roads; about half of the leans left lie where another road or a drive runs beside. Ground steeper than 45 degrees near roads grew from 0.8 to 2.2 %.
  The next attempt, with another rule, is the section below.

## Level roads (19 December)

Every road now lies on ground of its own: level across, 1.5 m wider than the road on each side, at the height the survey has along the roads there (`worlds/norway/beds.ts`). What that moves runs out into the land
at 1 in 4, never above the road it holds up, never below the road it was cut for, and never over water. It replaces the attempt above. Three rounds on the ground data, bars written first
(`work/anywhere-norway/proofs/N10-roads/`). All 14 test squares, the released page against the new one:

| On the ground | Bar | Released | New |
|---|---|---|---|
| Lean across an open road, degrees, 95 and 99 of 100 points | 3 and 6 | 15.0 and 26.4 | **0.5 and 2.5** |
| The same where roads meet | 4 and 8 | 6.7 and 14.3 | **1.8 and 4.2** |
| Points with a step over 2 cm; the largest | 0.05 %; 10 cm | 0.22 %; 94 cm | **0.03 %; 9.3 cm** |
| Ground steeper than 45 degrees near roads | 40,700 m² | 32,549 | 39,116 |
| Ground moved within 6 m of a road, 95 and 99 of 100 | 1 and 2.5 m | | 0.6 and 1.5 m |
| Water on the map turned into land beyond the road | none | | none (989 m² before the last round) |
| Time to make a square, the densest; 14 squares together | 10 % more | | 2 % more; 15 % less |
| 13 squares nobody had looked at: lean on open roads, 95 and 99 of 100 | 3 and 6 | 10.4 and 16.2 | **0.4 and 0.6** |

| In the page, 12 places | Bar | Released | New |
|---|---|---|---|
| Lean while driving, 95 % of pictures | | 1.7 to 20.1 degrees | under 1.2 at 11 places, 20 in Aurland |
| Standing: the worst wheel off the road | 3 cm at 11 of 12 | 1.6 cm | 0.6 cm |
| Driving: wheels within 5 cm; the worst | 95 %; 20 cm | 98.2 %; 14 cm | 98.9 %; 15 cm |
| Change of lean, 95 % of pictures | 10 degrees a second | 7.7 | 3.3 |
| 95 % of pictures within, measured again at the slowest place on a quiet Mac | 25 ms | 20.4 ms | 20.4 ms |
| A fresh reviewer, 12 pairs, not told which is which | | better in 2 | better in 5; no difference in 5 |

- **Pace:** in the run over all 12 places one was at 26.5 ms, over the bar, while the Mac was busy. The coordinator had it measured again by turns on a quiet Mac, with "equal is a pass".
- **Tunnels have been driven now:** two, with no step at their mouths. The second one showed two faults in how the page places wheels at the end of a road that leads to a bridge or a tunnel:
  - Past the end of such a road the front wheels still read the ground, which is the hill over the tunnel or the river bank. Now the line of the deck or the tunnel floor counts there (`ways.ts`, `heightOn`).
  - **This one was on the public page:** a road held by two squares came without its bridge or tunnel end when the other square arrived first, and the front of the van could hop by over a metre. 29 of 147 such
    ends in 75 squares are held by two. Now the page joins what both squares know (`ways.ts`, `joined`; `country.ts`).
- **Water was missed at first.** The bars did not measure it. The pictures showed a grass tongue about 12 m long in the harbour of Halden, so a third round kept banks off the water on the map. The open sea is
  not drawn as water on the map, only as low ground, so there a bank can still run out. In the
  14 squares 70 m² of low ground that is not water on the map were raised, 48 of them torn pools beside one road in Halden, which were meant to fill.
- **Price, accepted by the coordinator after the pictures:** 42 of 4,402 buildings lose their door, because the page leaves a door out where the ground before it stands too high; two gain one. At 23 buildings
  the ground of a road reaches above the eaves, most of them sheds that the map has within about 5 m of a road's middle. One house stands on a foundation about a storey high.
- **Still leaning:** in Aurland two streets at different heights lie closer together than their own ground is wide; single points lean up to 27 degrees. A 35 cm step on one bridge deck (way 705890707) is the same as before.
- **For later, none of it started:** a door that moves to another wall when the ground stands before it; the open sea as water on the map; the van's heading, which turns 90 degrees in one picture when it
  turns round; and the asphalt that is drawn down into a stream under a 6 m bridge (way 547260110; not counted how many short bridges look like that).

## Scenery kept in the browser (24 December 2026)

On the owner's Windows PC (32 threads, 12 to 19 % busy), four builders, Chrome 159, heights from this PC. Seconds from "go" to the picture; one run each.

| | Made | Kept |
|---|---|---|
| Oslo by car, after another town | 5.5 (first visit) | 1.35 |
| Oslo by car, back from 400 m | | 0.67 |
| Oslo by car, 200 m from a spot seen before, after another town | 5.9 | 2.5 |
| Halden, along with a unit, back from 2.5 km | 3.7–4.4 | 0.16–0.33 |
| Halden, along with a unit 340 m from one seen before, after 2.5 km | | 1.6 |

- **Why 2.5 s:** the visitor's square has one builder, which made its plan and its three detailed pieces (1.7 s together) while two others had nothing to do. The street engine, which only driving uses, took 1.9 s of the page at the same time.
- **The first visit is no slower for the keeping:** 8.0 and 7.9 s with it, 8.8 and 7.6 s without, in turn, on the same PC at 68 % load.
- **Room:** nine squares of Oslo took 502 MB. Under a cap of 0.3 GB a real Chrome came down to 271 MB. A square of 16 MB is read in about 30 ms, one of 40 MB in 70 ms, in Chrome and in Edge, in a worker of a frame on another site.
- **Exact:** a kept square, its pieces, and a piece made from what was kept are the same to the last bit as those of a builder that keeps nothing (`builder.test.ts`).

## The land first (24 December 2026)

The page before (ce8a8d06b) and with the land first, by car, nothing kept in the browser, heights from this PC, in a Chrome without a window (RTX 4090), the two versions taking turns, middle of three runs, on a PC other work kept busy (*measured*, `lab/time.ts --against`):

| Place | The land is seen | Hands are given | Everything within reach stands |
|---|---|---|---|
| Oslo | 1.1 s | 6.3 → 4.2 s | 13.3 → 12.0 s |
| Lillehammer | 1.1 s | 4.9 → 4.1 s | 9.0 → 7.7 s |
| Lom | 1.2 s | 2.7 → 2.7 s | 5.0 → 4.6 s |
| Hjerkinn | 1.0 s | 2.2 → 2.0 s | 3.6 → 3.3 s |
| Lillehammer, two builders | 1.1 s | 8.7 → 4.5 s | 14.3 → 13.4 s |
| Hjerkinn, two builders | 0.9 s | 2.8 → 2.6 s | 6.0 → 4.6 s |
| Lillehammer, one builder | after the square under the visitor | 10.1 → 5.9 s | 17.1 → 18.5 s |

- **The graphics card** needs the same for a picture, 3.0–3.5 ms, within what one run differs from the next. The far land switched on and off in one running page, eight times two seconds: 199–200 pictures a second either way. It takes 8.1 MB of the card's memory (182,784 points, reckoned from the arrays).
- **A second visit,** scenery kept: the hands after 2.7 s instead of 4.5 in Lillehammer (one run each), straight in the seat. A key pressed as the eye begins to come down puts it there at once.
- **A height service that refuses** the coarse tiles: the page opens as before. One that never answers: the hands after 4.9 s in Lillehammer; before the far land was held to three tiles at a time it was 28 s, as its open questions held all of the browser's connections. With 80 ms a tile, three at a time bring the land after 1.6 s and six after 1.4 s; the hands are given at the same time.
- **Coarse first for everything was tried and left out:** everything stood 34 % later in Lom and 69 % later in Hjerkinn, as each piece fades over the one before.
- **Tall parts on the far land** (25 December): the page opened in the air over the water at Halden, 2.7 km from a works with two towers, 27 of its 32 parts in the picture or none. Two runs each after a first one: first picture after 3.3 and 3.3 s with them, 2.8 and 3.3 without; settled after 12.1 and 12.2 s against 10.2 and 11.3 (the first runs, left out: 9.5 with, 11.0 without). 4 MB more of the page's memory, 2.7 MB of models fetched, 60 pictures a second either way.
- **What this does not say:** how an office computer without a graphics card of its own does, or a slow line: the coarse tiles are about 2.5 MB a place.

## Windows and trees near the visitor (25 December 2026)

The page before (755ffc952) and with the lighter windows and trees, each place opened afresh for each version, 1280 × 800, on a quiet PC with its small built-in graphics (*measured*, one run each). The middle of three readings, milliseconds for one picture; while one moves, the sun's shadow is drawn anew in every second picture, so a moving picture costs about the mean of the two columns.

| Place | A picture | With the shadow drawn anew | Moving | Shapes in memory |
|---|---|---|---|---|
| Oslo, by car | 35.0 → 32.9 | 50.4 → 44.0 | 10 % less | 394 → 309 MB |
| Oslo, on foot | 32.4 → 29.9 | 49.8 → 39.3 | 16 % less | 443 → 331 MB |
| Lillehammer, by car | 39.1 → 37.3 | 52.0 → 47.8 | 7 % less | 224 → 172 MB |
| Lillehammer, on foot | 39.5 → 38.7 | 48.7 → 46.2 | 4 % less | 197 → 155 MB |
| Lom, by car | 56.7 → 55.8 | 67.3 → 66.1 | 2 % less | 75 → 67 MB |
| Hjerkinn, by car | 55.3 → 54.3 | 60.0 → 59.2 | 2 % less | 39 → 39 MB |

- **Less than aimed for.** The aim was 20 % in the two towns, standing and moving.
- **How sure:** the same page differs from run to run, Oslo by car 32 and 35 ms, Hjerkinn 44 and 55. Gains of 2 % are within that.
- **Each part alone,** switched off and on in one picture with the shadow drawn anew: that near trees cast only their boughs saves 3.1 ms of 47 in Oslo, 0.8 in Lillehammer and 0.4 in Lom; that the woodwork of windows casts nothing 1.5, 0.7 and 0.3.
- **Soft edges for the leaves were tried and left out:** they cost 1.4 to 2.7 ms a picture (3 to 8 %) in Oslo, Lillehammer and Lom, took back all that a standing picture had gained, and in pictures from the driver's seat only the nearest tree in Oslo looked a little softer.
- **What a picture in Oslo is spent on**, each part taken away and put back, with the soft edges still in: plants 26 %, buildings and other solid things 16 %, ground 14 %, far land 2 %.
- **The start** (`lab/time.ts --against`, heights from this PC, the strong graphics card, middle of three runs, with the soft edges still in): in Lillehammer the first picture comes after 2.9 s instead of 3.4 and everything stands after 6.0 instead of 6.4; with two builders, as on a computer with 4 cores, 2.6 instead of 3.0 and 8.0 instead of 8.3. Oslo, Lom and Hjerkinn are the same within 5 %.
- **What this does not say:** how an office computer does. The built-in graphics stand in for its card, but the cores here are faster, also with two builders.

## Not measured yet

- NVDB's national count of sign plates.
- SR16's download size.
- A bridge or tunnel across a tile seam.
- Tiles fetched over the internet while driving, and full tiles with plants, traffic and people.
