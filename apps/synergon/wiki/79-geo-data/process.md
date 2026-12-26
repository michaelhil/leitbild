---
title: From download to scene
tldr: The planned steps from national open data to scenery around a visitor: download once with the owner's yes, bake `facts` and the coarse ground on our own machine, check and serve by digest, then fetch and build near the visitor. Also a checklist for adding a new source, and the rules for proofs.
status: living
updated: 2026-12-26
order: 5
tags: [geo-data, process, pipeline]
---

# From download to scene

**Status:** the download, the bake and the serving of `facts` are built: the national edition was made on 19 December 2026 and is served since then, and one command makes it again (20 December, [below](#2-bake-plan-step-n4)). Parts of this page are still a plan (the server's own copy for a simulation, monthly updates); where it says what such a step does, it means what it is designed to do.

## TL;DR

- **Six steps:** download → bake → check → serve → fetch and build at the visitor → the server's own copy for the simulation.
- **The bake is the only heavy step.** It would run for hours on the project's Mac or a bigger machine, never while anyone plays.
- **A visitor's first view** needs about 25 ground tiles: 1–2 s of fetching (*estimate*). A 1 km tile is built in about 5–8 s (*measured*), against 45 s to cross it at 80 km/h.
- **Updates:** `facts` monthly; coarse ground yearly; fine ground is whatever Mapterhorn serves, recorded by checksum.
- **A new source** comes in only if a rule reads it, it is open, and a proof shows it adds something people notice.

## 1. Download, once

- **Each national download needs the owner's own yes,** item by item, in the conversation that does it.
- **Free and open only:** no purchase and no account.
- **No personal data in any request.** A plain client name is used where a service asks for one (NVDB's `X-Client` header).
- **Downloads are untrusted data,** never run:
  - one new, empty folder per item;
  - a `record.json` beside it with every URL, licence, time, byte count and SHA-256;
  - a byte cap at about 1.2 times the estimate, where the script stops.
- **What the national bake needs** (*checked* and *estimates*):

| Item | Size |
|---|---|
| OSM Norway extract | 1.38 GB (on the Mac) |
| N50 Kartdata, whole country | 4.08 GB |
| Building register | 0.6 GB |
| Mapterhorn z0–z12 for Norway, with a margin past the border | about 1.9 GB |
| NVDB sign plates and signals | about 1–2 GB as fetched |
| SR16 | size not listed |
| **In all** | **about 9–10 GB**, plus SR16 |

## 2. Bake (plan step N4)

On the project's Mac, or one of the owner's bigger machines for a national run:

1. Read OSM as the base. Keep every thing's id.
2. Join the building register by building number; otherwise by the register point inside the outline.
3. Lay N50's land cover beneath OSM's land use; add SR16's forest cells of 16 m (kind, crown cover, height), each to the square its south-west corner lies in, in the region's forest file.
4. Join NVDB plates to the ways they face; add signals and missing crossings. Give each tunnel road the heights of the register's tube under it.
5. Compute the class field over the whole country with the fixed rules, and store it inside `facts`.
6. Cut everything into 1 km squares of the national grid with a 100 m halo, roads whole from junction to junction.
7. Cut Mapterhorn's z0–z12 for Norway and a margin past the border (about 0.1 GB, *estimate*), so horizons at the border are real.
8. Write the metadata (ODbL notice, each source's date and checksum; `trial: true` until the checks have passed). Scan for banned names.

**One command** makes the whole national map again, into a folder of its own: `bun worlds/norway/bake/rebuild.ts <folder> --extract <osm.pbf>`,
only through the Mac's gate with the Mac alone. It runs the steps as the edition of 19 December was made, reads the sources where they lie
and never writes there, keeps the in-between files in the folder (about 8 GB beside the 2.1 GB edition), skips a step that is done
(`--from <step>` makes it and all after it again) and refuses to leave under 30 GB free. `--finish` makes only the last step again, for
trying a rule of it: about 10 minutes. The lab serves the result as the map `trial` (`work/drive-lab/map-trial`), and the sweep reads it
with `--map trial`.

**Time** (*measured*, 20 December, the Mac alone, after 36 minutes in the gate's line): **26.5 minutes** in all.

| Step | Script | Time | Most memory (resident, footprint) |
|---|---|---|---|
| map (OSM extract) | `map.ts` | 488 s | 6.7 GB, 7.2 GB |
| land cover (N50) | `land.ts` | 151 s | 6.5 GB, 4.7 GB |
| building register | `register.ts` | 26 s | 0.2 GB |
| forest (SR16) | `survey.ts` | 261 s | 5.2 GB, 2.3 GB |
| tunnel heights | `tunnels.ts` | 41 s | 0.5 GB |
| names | `names.ts` | 13 s | 4.4 GB |
| squares, the edition | `finish.ts` | 613 s | 4.8 GB, 2.6 GB |

The edition it made is the served one to the byte: all 518 files have the SHA-256 that the edition of 19 December lists; its
`edition.json` differs only in the time it was made and the licence line, which the bake writes since 19 December (2805d010).

**The railway file, a step of its own (24 December 2026; made once from the full map, on the PC; not published).** `bun worlds/norway/bake/rails.ts <extract.osm.pbf> <out folder>` writes `rails.json`
from the same extract: the country's rails with what a train needs and the squares leave out (where a train can change track, speeds above 130 and by direction, stations, stops, platforms as
drawn, crossings with their barriers). What the map does not say is absent and counted, never guessed. The form stands at the head of `rails.ts`; Leitbild reads the file by a description of its own.

**Heights along the rails (24 December 2026; made once for the ways between the stations from Oslo S to Halden, in both directions: 249 tiles, asked for one after another; not published).** `bun worlds/norway/bake/rail-heights.ts <rails.json> <out folder> --pieces <file> [--tiles <folder>]`
writes `rail-heights.json`: the ground's height every ten metres along the pieces a list names, for exactly that `rails.json`. Pieces it has are kept, and with `--tiles` no
height tile is asked for twice. Of a tunnel only the two ends are asked; whoever lays a line evens the heights out.

**The sea file, a step of its own (24 December 2026; made once on this Mac as a trial; not published).** `bun worlds/norway/bake/sea-fetch.ts <downloads folder>` fetches the open data of the sea once, and
`bun worlds/norway/bake/sea.ts <downloads folder> <out folder>` makes the edition from it: three files for the whole country, read by `packages/sea`. [The sea file](sea-file.md) says what it holds, how it is proved and what is left out.

## 3. Check before serving

| Check | Passes when |
|---|---|
| The nine test places rebuilt from the national `facts` | they get the kinds the fixed rules gave them; every cell that differs is explained |
| The 2-D map | a scripted 2-D session loads the same bytes as before, and the style's list of sources is unchanged |
| Names | the banned-names scan is clean |
| Size | the total for two editions is measured and recorded |

## 4. Serve

- **The Norway page today (19 December):** an edition of `facts` is one folder, `/srv/synergon/data/maps/norway-<when it was made>/`, served by the web server alone with ranges and kept by browsers for a year ([deployment](../50-implementation/deployment.md#the-map-data-of-the-norway-page)). The heights come straight from Mapterhorn into the visitor's browser: no relay, and nothing new runs on the server. A drive reads the squares around it whole, and of the squares where their roads end only the roads, a few kilobytes each.
- Planned for the archives a simulation on the server needs: served from our host by digest (`/library/<sha256>`).
- A new edition replaces the old one only between plays. A running scene keeps the edition it began with, and its record names it.
- **Server today:** 75 GB disk with 37 GB free. The national files take about 3.4 GB, and 4.9 GB while one edition replaces another (*estimate*). The owner lifted the earlier 3 GB budget on 17 December 2026.

## 5. At the visitor

1. **"Go", first the land:** one builder fetches about 22 coarse height tiles (levels 12, 10 and 9) and makes the land out to 35 km from them as one shape (`far.ts`, `horizon.ts`). It is in the picture about a second after "go", seen from 60 m over the place, and stays as the horizon for the whole visit; it is made anew when the visitor is 3 km from its middle.
   - It knows heights only: its colours follow a rule (sea and lakes, wood below the tree line, open land and rock above it, snow on the highest). No houses, roads or real forest are in it. A lake is what stays within one height step of the tiles all round (0.5 m at level 12, 1 m farther out); water has the near water's colour and shine.
   - Where a piece of a square stands, the far land gives way in the same picture. Close by it lies a little lower and goes on 16 m under the edge, so that no gap opens.
   - The page never waits for it: three tiles at a time, each asked for once, and after a failure the page opens without it and asks again a minute later. With one or two builders it has a third of the points round.
   - In another page's frame there is no such first look; the picture opens where the vehicle is.
2. **Then the hands:** at the same time the spot's z15 ground tiles (about 25) and `facts` blobs are fetched. The hands are given when what lies in the picture within 150 m stands; the eye then comes straight down to the visitor in 1.2 s, and a key or a click ends that. Everything else follows from near to far while they drive ([measured](measurements.md#the-land-first-24-december-2026)).
3. **The ring:** tiles are asked for by the time it takes to reach them, those in the picture first. Two builders (workers) make one 1 km square each at a time, the one the visitor stands in first, and every piece near the visitor that is missing or too coarse before a square far off (also before the first picture, since 24 December 2026); a square left behind is dropped half way. What one took before 19 December (a dense town square about half of it since): What stands within the first 150 m of the visitor in a special place (a quay, a berth) is asked for while the picture is still held back, and the picture waits for it, at most 4 s once the land stands (since 26 December 2026).
   - assembling the tile (ground, evened out under roads and lowered under houses; houses, trees, water, hedges): 1.4–2.4 s;
   - the plan of poles, parked cars and fields: 0.35–1.32 s;
   - drawing squares at three distances: 3.3–5.3 s;
   - in all about 5–8 s (*measured*, P2, on a shared Mac).
   - **A lost connection** never ends a visit: a file without an answer is asked for again for as long as the page is open, every few seconds, and the page says which (`packages/ground/ask.ts`). Only a wrong answer ends it.
   - **A window near the visitor** (`town.ts` `fill`, `look.ts` `pane`): its glass is one flat piece on which the graphics card draws sash and bars; only the boards round it, the sill and the recess are shapes, and they cast no shadow.
   - **A tree near the visitor** (`plants.ts`) shows boughs and twigs, but only its boughs cast the shadow, as they do for a tree farther off.
4. **Ahead in time:** every tile was ready at least 46 s before its edge at 80 km/h, and 16.7 s at 200 km/h (*measured*, P7). That was with tiles served from this Mac, light tiles (mostly z12 ground, no plants, traffic or people) and memory unlimited. Held to a laptop's memory budget, 16–18 tiles a run arrived 1.3–1.7 s late.
5. **Letting go:** a built tile stays in memory during the visit. It goes once it is behind and beyond 1,000 m. A memory budget per device is the safety net, letting the furthest-behind go first, with a 5 s look-ahead. Turning back rebuilds a tile in 3–5 s, unless the browser has kept it:
   - **Kept in the visitor's browser** (since 24 December 2026; `worlds/norway/kept.ts`, `store.ts`): every square and piece a builder finishes goes into the browser's Cache store as it was made, with what the square was made into before its plan, so that a new piece of a kept square costs the plan (0.2–0.5 s), not the square (1.2–3.2 s).
   - It is filed under the builder script's name with its hash, the map's edition and the browser, then the files, level, places and line the page was started with. A change of any finds nothing old; what another builder, map or browser version left goes at the next start.
   - The heights have no edition: what is older than 7 days is made again. The browser may itself hold a height tile for 7 days, so what is seen can be up to 14 days behind the height service.
   - At most 2 GB (`settings.keepMost`; nine town squares take about half of one). Over it, or where the browser has no more room, the squares made longest ago go.
   - Only a builder whose name carries a hash keeps, so a page built for trying does not. Where nothing is kept everything is made as before, and `visiting.kept` says which: `on`, `off`, `full`, or `refused` and why.
5. **Far away:** the land beyond the tiles comes from real z12–z10 heights out to about 60 km (*measured*, P6).

## 6. On the server

- **The same functions:** the server's scene process would run the same `height()`, the same ground under roads (level across) and the same obstacles as the browser, so the picture and the simulation stand on the same ground.
- **Things that move:** cars and walkers would be stepped by junction rules on the server, from `facts`' ways, plates and signals. Browsers draw what the server sends.
- **The gap:** the live server reaches nothing outside, so its simulation would have only z12 ground. Two ways to close it are planned: hosting z13 (3.3–4.3 GB), or a narrow relay keeping a growing copy capped at 5 GB. Either needs the owner's yes.

## 7. Updates

| Layer | Rhythm | How |
|---|---|---|
| `facts` | monthly | re-bake from fresh downloads; serve as a new digest; swap between plays |
| Coarse ground | yearly | re-cut from Mapterhorn |
| Fine ground | whatever Mapterhorn serves | recorded by each tile's SHA-256 as first fetched; a server and a browser that disagree are reported, never hidden |
| Special places | when the place changes | a new entry or file in `worlds/norway/places`, and a release of the page; no archive changes |

## 8. Adding a new source: a checklist

1. **Open?** A licence that allows use and derived data (CC BY, NLOD, ODbL). Write its credit line on the [sources page](sources.md).
2. **Read by a rule?** If no rule reads it, it does not come in. Two sources were dropped for exactly this.
3. **For all of Norway?** If it exists only in some places, it is an optional layer: keyed by id, "measured beats rule", and the scene unchanged when deleted. Never a branch of code for one region.
4. **Joined how?** By an id that exists in `facts`, or laid beneath where `facts` is blank. Never a second geometry for the same thing.
5. **Proved how?** Fix a bar first. If it changes the look, use a blind A/B review against today's look. Record the bytes it adds per km² and for Norway.
6. **Fetched how?** One item, one folder, a record, a cap, and the owner's yes.
7. **Documented where?** Update this section and append to the [log](../log.md).

## 9. How proofs are run here

- **The bar is written before the result:** in the investigation's log, with its time. A bar changed after a result is seen needs a reason on record.
- **Looks are judged blind:** a fresh reviewer gets pairs in random order and writes a verdict before the key is opened. The key stays sealed until then.
- **Hold-outs:** places the rules were never tuned on, sealed out of the builders' sight.
- **Every team has a member asking "could this be simpler?"**
- **Heavy jobs** go through the Mac's gate, at most two at once. The gate is a script, `slot.ts`, in the untracked `work/wheel-loader/` folder of the checkout the project had before 21 December 2026; it is not in the repository and has nothing to do with the wheel loader but the folder it was written in.

## 10. Trying a change in the page: the drive lab

Work on the page itself goes through the drive lab (`worlds/norway/lab/`, on the branch `drive-lab`; how to use it:
`worlds/norway/lab/README.md`). Nothing of that folder is part of the released page.

- **The lab's server** (`bun worlds/norway/lab/serve.ts`) serves the page from the worktree's own files against the maps where they lie on this
  Mac, and builds it again on the first request after a change.
- **Settings:** every switch the page had as a constant (builders, the ring of squares, detail and drawing distances, haze and light, speeds,
  fields of view) is one object, `worlds/norway/settings.ts`. Each says its default, range and whether a change shows at once or after the
  world is built again. The released page uses the defaults; a test holds each default to the constant it replaced.
- **Commands:** the lab's page has `window.lab`: go to a place by name, walk, drive or fly, change a setting, read the state and the errors,
  take a picture, press the page's own keys, put the eye at a place with a heading and pitch or a point to look at (`lab.eye`); every command is logged and can be played again. `lab.help()` lists them.
- **A batch from a script:** `bun worlds/norway/lab/run.ts` runs a list of those commands against one headless, muted browser and prints the
  results as JSON, pictures to a folder. An agent and the owner use the same commands.
- **Before and after from one eye:** `bun worlds/norway/lab/pair.ts <batch> --before <git ref> --out <folder>` runs one batch against a ref (a detached
  temporary worktree, removed again) and the working copy and writes `<n>-<name>-before.jpg` and `-after.jpg` and one `pairs.json`; with `lab.eye` in the
  batch both pictures come from the same eye. It exists because a look fix once reached the owner unseen from outside.
- **Start-up and frame rate:** `bun worlds/norway/lab/time.ts [--place Lillehammer] [--mode drive] [--runs 3]` opens a place a few times, each in a new
  headless browser, and prints seconds to the first picture and to settled, the three biggest parts of the first picture and the frame times;
  the full figures go to `work/drive-lab/timings/`. It reads the page's timing marks (`worlds/norway/trace.ts`: on only in the lab's page; in the
  released page a mark checks one flag and returns) through `lab.timing()`, and the frame times through `lab.frames()`. Height tiles are kept on
  this Mac (`--heights kept`; fetched once from the public service when missing), so a timing depends on no network. A start-up experiment is a
  changed line and one command; it goes through the Mac's gate by itself.
- **A sweep without a browser:** `bun worlds/norway/lab/sweep.ts` builds squares of the national map in Bun with the page's own builder code
  (`make`, `prepare`, `square`) and measures what a visitor would see or drive into: things standing in each other (trunks, lamp posts and
  poles in cars, buildings or roads; cars in cars and buildings; roads through buildings), floating and buried buildings, steps in the
  driving surface (the page's own height function on wheel lines, the N10 bar of 5 cm), seams between squares and holes (open ground under
  a road or building, a road under water). Squares are drawn by a seed across ten kinds of place, or named. One line per square and check,
  a line per finding with an address that opens the lab's page there (`?go=<east>,<north>`), a comparison with an earlier run, and accepted
  findings apart (`worlds/norway/lab/accepted.toml`). The bars were written before the first run (README, "The sweep"). It only measures.
  First run, 20 December: 36 squares in 113 s with two processes, at most 1.5 GB a process; Lillehammer's tree in a parked car and Halden's
  frozen 36 cm bridge step are among its findings. An independent review of 22 findings in the drawn world led to repairs the same day
  (water at a wall, drives into buildings, one place counted once, holes named after the tunnel); not measured yet: sky through a tunnel's
  roof, surfaces standing up beside a road, and what the page draws where pieces of different detail meet. Runs in `work/drive-lab/sweeps/`,
  never committed.
