---
title: How this wiki works
tldr: Conventions for reading and extending the wiki. Every page has front matter with a TL;DR; the index and the HTML site are generated from the pages; the log is append-only.
status: living
updated: 2026-12-24
tags: [meta]
---

# How this wiki works

This wiki is the single source of truth for the Synergon project: for the people who run it and
for the AI agents that continue the work. If something here disagrees with a chat transcript, a
commit message or an agent's memory, the wiki wins; if the wiki is wrong, fix the wiki.

## Layout

| Folder | Holds | Typical question it answers |
|---|---|---|
| `00-overview/` | One-page summary, glossary | What is this and where does it stand? |
| `10-request/` | The owner's requests verbatim; requirements derived from them | What was asked for? |
| `20-decisions/` | Options considered; the decision log | Why this way and not another? |
| `40-method/` | The pipeline, the measuring and gap-filling procedures, decomposition, the asset contract, the agent process, the checks | How is an asset made? |
| `50-implementation/` | Stack, timeline and performance data, measurement results, modelling rounds, the rooms, the people, the component page, deployment | What was actually built, and how long did it take? |
| `60-lessons/` | Numbered lessons, failures and fixes, reusable patterns, ideas | What did we learn? |
| `70-results/` | The reference rig (Rig B): its model card, the gallery of how it was made, its critique and goal assessment; people seated in the rig; the performance campaign of December | What is the first result and how good is it? |
| `71-patrol-car/` | A patrol car with blue lights, on a practice road and in Norway: what it does, what is estimated, and why it is marked as it is | Does it drive like a car, and what do blue lights change? |
| `72-fire-engine/` | A Norwegian fire engine that is driven and works at a scene: what it does, in which order, what was checked and what is estimated | Does it behave like a fire engine, and how far can it be believed? |
| `73-tipper-truck/` | A truck that is driven and tips its load: what it does, how it is drawn, what was checked and what is estimated | Does it behave like a truck, and how far can it be believed? |
| `74-ambulance/` | The shared emergency ambulance made ready to be driven and ridden in: wheels and steering, eye points at the front seats, lamps in groups, a light version for traffic | What can it do, what do the seats see, and what is still open? |
| `75-operator-desk/` | A second object, a control-room desk built from photos: steps, accuracy, reviews, photo guide, questions for the site | Does the method work on another object, and which photos does it need? |
| `76-rig-lab/` | A whole room built from photos: a lab with four rig stations, measured on its ceiling grid and built as a script of scene commands: steps, accuracy, review, lessons, questions for the site | Does the method work for a room, and what does the platform still lack? |
| `77-wheel-loader/` | A machine that is driven, built from published documents and photographs: a wheel loader that digs, with lessons: steps, accuracy, driving, reviews and lessons | Does the method work for a machine that moves and works, and how far can it be believed? |
| `78-drones/` | Six kinds of drone and two ground vehicles that nobody sits in: the set, how they move and what they do by themselves, how it was done, lessons | What can each do, and what stands behind how it flies or drives? |
| `79-geo-data/` | Geo data for scenery anywhere in Norway: the open national sources, how they are merged into one map-data archive, data types, the process from download to scene, principles, measurements, options set aside and ideas for later | Where does the scenery's data come from, how is it fused, and how do I improve it? |
| `80-reference/` | Skills and agents, tools, standards, research sources | Where is the detail? |
| `81-regional-train/` | A Norwegian regional train that is driven from its cab, ridden in and heard: how it is built, how it drives, what is documented and what is our own | What can it do, and how far can it be believed? |
| `82-belt-conveyor/` | A belt conveyor whose length, slope and width are settings, and the crushing plant of the Halden quarry made with it | How is one machine made for any size, and how far can it be believed? |
| `83-ferry-berth/` | A Norwegian ferry berth: a quay bridge that follows the tide and the ferry's deck, its lifting towers and a side quay with fender panels: what is documented, how far it moves, what is left out | What can a ferry lie at? |
| `84-car-ferry/` | A double-ended car ferry of 143 m on batteries: how it is built, how its two thrusters and gates move, what is documented and what is our own | What can it do, and how far can it be believed? |
| `84-container-feeder-ship/` | A container feeder of 140 m, seen from 200 m to 5 km: how it is built, how it behaves, what is assumed | What is it, and how far can its figures be believed? |
| `84-ferry-landing/` | The land side of a ferry landing as place data, and the barrier at the quay bridge: waiting lanes, lanes off the ferry, ticket point, road to the main road | How do cars get on and off, and what is measured? |
| `85-standards/` | The screening criteria of the assessment: seated display reading and a doorway, each criterion with its public source (`checks/`) | Which guidance does an assessment hold a scene against, and where is it from? |
| `86-sailing-yacht/` | A cruising yacht of 34 feet whose sails draw, hang slack or are put away: how it is built, what can be seen from where, what is assumed | What can it do, and how far can it be believed? |
| `87-family-car/` | A plain estate car for a scenario's traffic and for anybody to drive: its sizes, its four paints, and how it is one family with the patrol car | Which car does a scenario's ordinary car get, and how does it get another colour? |
| `88-open-motor-boat/` | An open motor boat of six metres with an outboard engine, the first vessel that is sailed: how it is built, what is documented and what is our own | What can it do, and how far can it be believed? |
| `89-golf-cart/` | A golf cart for two and the small course it is driven on: its sizes, what the ground does to it, and what is left out | What can one drive on grass, and how is a course told as data? |
| `90-next/` | Next steps and open questions | What now? |
| `91-horten-harbour/` | Horten harbour as a place in the 3D Norway: two ferry berths, toll and ticket point, cargo pier | What stands there, where is it from, and what is assumed? |
| `92-moss-harbour/` | Moss harbour as a place in the 3D Norway: two ferry berths, the container quay with its crane, the yard and its stacks | What stands there, where is it from, and what is assumed? |
| `93-halden-harbour/` | Halden's cargo harbour as a place in the 3D Norway: which parts stand there, with the data and sources behind them | What stands there, where is it from, and what is assumed? |
| `94-halden-cable-works/` | The cable works west of Halden as a place in the 3D Norway: towers, halls, turntables, cable ways, gate and quay, and an invented fire exercise | What stands there, how sure is each part, and what does the exercise show? |
| `95-container-yard/` | Seven components of a container yard: two boxes, a reach stacker, fence, gate, booth and light mast | What makes a yard, and how far can its sizes be believed? |
| `96-harbour-cranes/` | Three kinds of quay crane: a gantry crane, a portal slewing crane and a mobile harbour crane | What moves on them, and what is documented? |
| `97-cable-plant/` | Eight components of a sea cable works: two towers, a hall, turntables, barge, reel and cable way, and how to place them | What can they do, and how are they placed? |
| `98-ferry-shore/` | Five components of a car-ferry terminal beside its berth: charging tower, dolphin, guide wall, toll gantry and ticket roof | What stands there, and what is our own? |
| `img/` | Images, by topic | — |

`index.md` lists every page with its one-line summary and is **generated** (`bun run wiki index`);
do not edit it by hand. `log.md` is a dated, append-only record of what happened.

## Page rules

1. **Front matter** on every page:

   ```yaml
   ---
   title: Short title
   tldr: One or two sentences a reader can stop after.
   status: stable | living | draft      # see below
   updated: 2026-11-23
   tags: [measurement, viewer]
   ---
   ```

   `draft`: the thing the page describes is not yet built or not yet checked. `living`: the page says
   how something is today and is brought up to date when that changes. `stable`: the page is a record
   of a day or of a finished piece of work, and says so; later work is told on the page it belongs to.
   `updated` is the day the text was last changed.

2. The body starts with the page title and then a **TL;DR** section of at most five bullets.
3. One topic per page. If a page passes about 400 lines, split it and link the parts.
4. **IDs are stable and never reused**: requirements `R-01`, decisions `D-01`, lessons `L-01`,
   failures `F-01`, patterns `P-01`, ideas `I-01`, checks `C-01`. Refer to them by ID from other
   pages. To retire one, mark it "superseded by …"; do not delete or renumber.
5. Say how each statement is known when it matters: *tested* (run on the machine), *measured*
   (with the number), *judgment*, *not verified*. Give numbers with units and, for sizes, ranges.
6. Link with relative Markdown links (`../40-method/pipeline.md`). Images go under `img/<topic>/`
   and are referenced relatively; every image has a caption line below it.
7. Plain language first. Explain a term once and add it to the glossary.
8. No brand, client or customer names from the source photographs anywhere in this repository,
   including image pixels and file names. Rigs are "Rig A" (in a van), "Rig B" (the reference
   rig), "Rig C1" and "Rig C2" (control room). Makers of purchased components (monitor,
   joystick, pedals) may be named where a dimension comes from their published drawing. A check
   scans for banned words on every run.
9. Photographs in the wiki are the masked copies under `img/photos/` (people and names blurred,
   metadata removed). Unmasked photographs never enter the repository.

## For agents continuing this work

- Read `00-overview/summary.md`, then `index.md`, then only the pages your task needs.
- Before changing how assets are built, read `40-method/asset-contract.md` and
  `60-lessons/lessons-learned.md`.
- When you finish a piece of work: update the pages it affects, append a dated entry to `log.md`
  (what changed, why, links), add lessons with new IDs, and run `bun run wiki index`,
  `bun run wiki lint` and `bun run check --short` (or `--worlds`) before the commit. The whole
  `bun run check` runs at most once per release, and never to prove a fix to a test, a script, a log
  line or a document: see `CLAUDE.md` in this app's folder and "Checking and releasing" in
  `AGENTS.md` at the root of the repository (the owner's rule of 22 December 2026).
- Record failures as carefully as successes. A failure with its cause and its guard is the most
  reusable thing in this wiki.
