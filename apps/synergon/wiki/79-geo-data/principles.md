---
title: "Geo data principles"
tldr: Ten principles behind the Norway scenery data, from the owner's words and the investigation's proofs. Work everywhere or not at all; build near the visitor on the fly; merge once and keep only what a rule reads; let rules fill gaps while measured values win; keep every id; use one ground; stay open and feasible; and prove every claim with a bar written first.
status: living
updated: 2026-12-24
order: 6
tags: [geo-data, principles, philosophy]
---

# Geo data principles

**Status:** the principles of a design made and partly proven on 16–17 December 2026; the pipeline itself is not built yet.

## TL;DR

- **All of Norway, never tuned to one place;** made on the fly near the visitor.
- **Merge once, keep only what a rule reads;** store facts, not finished shapes.
- **Rules fill gaps, measured values win;** every thing keeps one id for life.
- **One ground and one set of functions everywhere;** the 2-D map stays lean; open data, feasible on our setup.
- **Prove it before believing it;** sparse data is welcome where it gives practical value.

## The principles

1. **All of Norway, never tuned to one place.**
   - *Owner, 16 December:* "we dont want only selected regions that work."
   - One generic mechanism for every place, every kind of place and every source. Measurements decide *whether* something works, never *which* place gets special treatment. No code names a place: a special place is [one entry in a register](data-types.md#a-special-place-one-entry-in-the-register) and its files, with all its numbers.
   - Richer regional data may refine a place, and the general path never needs it. The owner's 17 December answer on satellite pictures follows the same rule: not for one small area; decided later, and only for all of Norway.

2. **Made on the fly, near the visitor.**
   - A spot should be drivable within moments of choosing it. A tile is built in about 5–8 s, and the ring keeps building ahead (*measured* on this Mac, P2 and P7).
   - The owner confirmed the goal on 16 December: "we want these sceneries to render on the fly, not for a user to wait 2h". This was said after reading an agent-work estimate as a visitor's wait.

3. **Merge once; keep only what a rule reads.**
   - Every source would be filtered and joined once, at the bake, into one map-data source, `facts`. The visitor reads one small blob per tile, and no source is opened during play. This answers the owner's 18:27 question about "our own (internal) data api" and the 17 December question about "a unified single data layer".
   - A field earns its bytes by being read. SEFRAK and the flight outlines were dropped for this.
   - A source stays if removing it shows: the register and both forest sources stayed when a blind reviewer saw their loss in 6 of 6 pairs.

4. **Rules fill gaps; measured beats rule; store facts, not shapes.**
   - A tagged height wins. Otherwise the building's type and the class of place give its storeys and pitch, spread by a seed from the building's id.
   - **How far rules reach** (*measured*, P4b blind test): in Halden, rule-height houses scored as well as measured ones (3.3 both ways) and rule trees better (3.3 against 1.7). In Aurland, measured heights scored higher for both (3.7 against 3.3). So rules are good enough to start, and measured layers remain worth having.
   - Holes are filled per thing, never per region, so the edge of a richer region shows no seam.
   - Nothing drawn is stored. Houses, trees and streets are made by pure functions of the data, so a new look needs no national rebuild. Finished meshes would cost 1.3–2.7 GB for houses alone (*estimate*), rebuilt at every change.

5. **Ids from birth, kept for life.**
   - Every thing keeps its source id (OSM, NVDB, building number) through the bake. Things made by rules get ids from their tile and step.
   - The simulation, the record and every viewer then name the same thing the same way.

6. **One ground, one set of functions, equal to the bit.**
   - The picture, the simulation and the 2-D map read the same heights through one height function, and the same rules make the same things on both sides of a seam.
   - In proof E, positions in Web Mercator metres, only + − × ÷ and our own decoder gave the same heights in Bun, Chrome and WebKit at all of 10,000 points (*measured*). The server, Firefox, Safari itself and phones are not yet checked. The final frame of the ground function is the architecture session's decision.

7. **The 2-D map stays lean.**
   - 3-D data never rides inside the 2-D map's tiles: a 2-D user loads 0 extra bytes.
   - The two share one OSM extract, so map, router and world are of one date.

8. **Open, credited, and feasible on our setup.**
   - Free and open licences only, no accounts, no personal data in any request, and every source's credit line shown. Restricted data (FKB, aerial orthophotos) is not used, however good.
   - *Owner, 16 December, 19:05:* "plan for a nation-wide solution that is feasible for our setup. dont go crazy with detailed data." So a compact national baseline comes first (about 3 GB served). Heavy measuring (the 1 m surface pass, about 0.8 TB of requests) is an optional later layer.
   - Disk is no longer the binding limit: the owner lifted the 3 GB budget on 17 December.

9. **Prove it before believing it.**
   - Every proof's bar is written down before its result. A bar changed after a result is seen needs its reason on record. This happened once, for the ground proof.
   - Looks are judged blind by a fresh reviewer, and rules are tested on unseen, sealed places.
   - Every team includes someone asking "could this be simpler?". After two failed fix rounds, a simpler exact rule is chosen instead of a third.

10. **Sparse data is welcome where it gives practical value.**
    - *Owner, 17 December:* "Sparse data is justified if it gives us practical value." It was said about the label check, which could find only 74 clear test places in the nine test municipalities instead of 100.
    - A small sample may be used, read for what its size can show. Data that exists only in some places may refine those places, as long as it improves something people notice and nothing elsewhere depends on it.

## What these rule out

- A region with its own pipeline, look or code.
- Baking finished meshes for the country.
- A second ground for the server or the 2-D map.
- Measuring roofs and trees nationally before rules are shown to fall short.
- A source that no rule reads, or one nobody would notice losing.
- Restricted, paid or account-bound data.
