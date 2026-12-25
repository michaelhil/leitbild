---
title: "Halden harbour: the place"
tldr: The cargo harbour of Halden as a special place in the 3D Norway - which parts stand there, where each one comes from, what is assumed, and what the page cannot show yet.
status: living
updated: 2026-12-25
order: 1
tags: [ports, halden, harbour, places, norway, cable-reel]
---

# Halden harbour: the place

## TL;DR

- **What makes it Halden:** white steel reels, up to 9.2 m across, standing in the open on a flat peninsula, a barge with a cable turntable at its quay, long paper sheds on the quay across the basin, and a grain silo of 58 m beside them.
- **What it is made of:** the page draws the ground, water, roads, tracks and buildings of Norway as everywhere else. The place adds a few library components, gives its quays straight faces and level decks, and says how five mapped buildings differ. No picture or model of the harbour is baked in.
- **Where the positions are:** only in the place's files, `worlds/norway/places/halden-harbour.json` (always there) and `halden-harbour-afloat.json` (barge and ship). Its entry in `register.json` holds the outline, the quays and the buildings' differences.
- **The reels:** one stands where photographs of 2012 show it. Six more stand along the railway spur, where several were seen in June 2024; that row is laid out by us, all in the one size there is a model for.
- **Not all of it is seen yet:** the page draws the quays, the sheds' colours and the silo. The components are being built on other branches; until they reach the library the page draws nothing in their place. On 25 December 2026 the whole place was seen once with the finished components, in a copy made for looking only. How a place is read and drawn: [data types](../79-geo-data/data-types.md#a-special-place-one-entry-in-the-register).

The numbers and their sources are in [data and sources](data.md).

## 1. What stands there

| Part | Asset | How many | Where the position comes from | How sure |
|---|---|---|---|---|
| Cable reel on the outer quay (Ytre Mølbrygga) | `cable-reel` | 1 | Where a reel stood in September 2012, worked out from three photographs and mapped lines (± 10 m) and moved about 4 m in from the edge | **Seen** in 2012, with its size |
| Row of cable reels along the railway spur | `cable-reel` | 6 | Laid out by us along the mapped spur (way 222329620), on its far side from the road, 7 m from the track, with 3 m between them | Several reels were **seen** by the spur in June 2024. Their number here, their even spacing and their one size are **ours** |
| Fence along the road and down to the quay | `security-fence` | seven runs, 120 bays | 2.6 m outside the middle of the mapped footway along the yard road (way 222299988) | *Seen* in June 2024: a wire-mesh fence along the quay side of the road, turning in towards the quay at its east end. Not mapped, so the exact line is **assumed** |
| Gate, standing open | `sliding-gate` | 1 | Where the mapped service road (way 222332865) crosses the fence's line | *Seen* in June 2024: a gate in the cross run at the east end. Its exact place is **assumed** |
| Light masts | `yard-light-mast` | 3 | On open yard, clear of tracks and roads | Tall masts are *seen* in 2013 and 2024; these places are **assumed** |
| Barge with a cable turntable | `turntable-barge` | 1 | Alongside Indre Mølbrygga; the quay's face is fitted to the 1 m ground | Barges lay at Mølen in 2013 (photograph); this berth is **assumed** |
| Cargo ship | `container-feeder-ship` | 1 | Alongside Krankaia; face fitted the same way | An example ship. The export quay is real, this ship's call is **assumed** |

The barge and the ship are in the second file, so that they can be left out where real vessel positions are shown.

## 2. Buildings

The four sheds and the silo are already in the page's map facts, with outline and height. The place only gives them what the map does not know: their colours, judged by eye from the photographs, and for the silo its flat roof and height of 58 m. The silo is told as `industrial`, not `silo`: the page has no look of its own for a silo and would draw rows of windows up all its storeys.

In truth only three towers of the silo reach 58 m. Two round tanks inside its outline are 44.75 m high, and the rest is 5 to 10 m. The page's facts hold the outline as one building, so it is drawn as one block, far more massive than the real one. Its lowest 21 m are drawn as a dark foundation, because the page gives a building at most 12 storeys of wall; the real towers are white from top to bottom.

## 3. Ground, quays and water

- The ground is the mapping authority's 1 m survey, as everywhere on the page. Mølen lies 1.0 to 2.1 m above sea level at its quay edges, Krankaia 2.1 to 2.3 m.
- Quay faces were fitted as straight lines to the edge where that ground meets the water. The fit is within 0.4 m on average and 1.6 m at worst, and it agrees with the mapping authority's own quay lines in length (205 against 201 m at Indre Mølbrygga) and direction.
- The place tells the page three quays as decks: both sides of Mølen, the inner one on to the basin's end, and Krankaia. Each has a straight concrete wall along its fitted face and a deck at the surveyed level ([data and sources](data.md), section 6). Real faces differ: the inner one stood on timber piles in 2012.
- **The yard is paved too.** Photographs of 2012 and 2013 show asphalt and gravel from the quays to the road, and on the west end. The map does not know it and the page would draw grass, so the place lays level or evenly sloping decks there, fitted to the survey to about 0.2 m. The verges and the river bank stay as the page has them.
- The quay strip at the outer corner lies at +2.1 m, about 1 m over the yard behind it. The survey has this step, and the decks keep it.
- **The quay lines are from 2020.** Two sections of Mølen slid out in the summer of 2024; the place shows the quays whole.
- The survey has a low strip along the two spurs, below the level where the page draws water: about 1,100 m² of it. Photographs of 2013 show dry ground there, so a deck lies under both tracks. A second hollow, about 1,000 m² between the tracks east of there, was a dry yard in the same photographs and has a deck of its own.
- At the sheds' basin end the photographs of 2012 show paved quay in front of a low building by the small-boat inlet, where the quay road starts. The place paves it. How the quay ends beside the building is **assumed**: the real shore there is a rubble slope.

## 4. What is missing

- **The silo's real shape:** three towers and two round tanks. A place cannot split a mapped building or add one.
- **Cranes.** Photographs from 2004 to 2013 show several, but no inventory was found, so none is placed.
- **Rail wagons** on the spur: boxes on them in 2013, empty timber wagons in June 2024. Whether containers are still handled is not known.
- **Other kinds of reel.** In June 2024 there were also smaller ones, some full of black cable, and one clad in wood near the quay. The place draws only the big empty white one.
- **The sheds' roofs.** The big northern shed has a row of grey barrel vaults in the photographs; the page draws it flat and black.
- **Small buildings on the inner quay:** a blue hall and red huts in 2013.
- **Timber stacks, a material handler, small yard goods** and the harbour office by the gate, seen in June 2024.
- **The fortress and the cable works' two towers** belong to the view from here, not to this place.
