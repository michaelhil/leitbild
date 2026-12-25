---
title: Moss harbour, positions and sources
tldr: Every part placed at Moss harbour with its position, the source it was read from and how sure that is; the open sources with their licences; how the height survey was read; and what the check compares.
status: living
updated: 2026-12-25
tags: [norway, places, harbour, sources, licences]
---

# Moss harbour, positions and sources

## TL;DR

- **Two sources place almost everything:** OpenStreetMap (ODbL) and the national height model at 1 m (CC BY 4.0). Published pictures were only looked at.
- **The national quay register is not used.** Its two statements about its licence contradict each other.
- **The height survey has both the ground and what stands on it.** Their difference shows the crane, every stack and its height.
- **Each part has a line here** with position, source and certainty. *Assumed* is written where no source says it.
- **A check compares the files with the data:** land and water, overlaps, roads, houses, and every block with the survey.

How the place looks and what the sets are: [Moss harbour](overview.md).

## Sources and licences

| Short name | What | Licence | Used for |
|---|---|---|---|
| Map | [OpenStreetMap](https://www.openstreetmap.org/way/20288842), read 24 December 2026 for this harbour | ODbL 1.0; contributors of OpenStreetMap | Shores, quays, roads, gates, houses, dolphins |
| Survey | [National height model](https://hoydedata.no/), terrain and surface, 1 m grid | CC BY 4.0, Norwegian Mapping Authority | Levels, heights of houses, crane, mast, stacks, ships |
| Topographic map and sea chart | [Map service](https://wms.geonorge.no/skwms1/wms.topo?service=WMS&request=GetCapabilities) | CC BY 4.0, Norwegian Mapping Authority | A second reading of quay lines and dolphins |
| Water levels | [Water level service](https://vannstand.kartverket.no/tideapi_en.html) | CC BY 4.0, Norwegian Mapping Authority | Mean sea level against the height datum |
| Zoning | [Planning paper of 2020](https://www.moss.kommune.no/_f/ic11ccc5a-000e-4c08-a6df-2c49230f7e70/planinitiativ-moss-havn302414.pdf) | Read, nothing copied | Stacks at most five high, 16 m; size of the bulk store |
| Port's own pages | [Cranes](https://www.moss-havn.no/nyheter/kranene-hos-moss-havn), [electrification](https://www.moss-havn.no/elektrifisering-i-moss-havn) | Read, nothing copied | Which cranes there are; that a charging tower was built in 2021 |
| Picture 1 | [The yard from the air, September 2022](https://cdn.prod.website-files.com/601cfbf1f24194147652f3e6/640740130e5a6cec8a720c4c_Moss%20Havn%20-%20Aktivitet%20%20i%20Containerhavn%20sept%202022%20Drone-0221.jpg) | All rights reserved: looked at, never copied or traced | The mobile crane stood on the small pier, its boom raised |
| Picture 2 | [The harbour from the air, 5 May 2020](https://commons.wikimedia.org/wiki/File:Moss_Havn_-_Mai_2020-0366.jpg) | CC BY-SA 4.0, by Trygvesorli: looked at, nothing copied or measured | Berths, quay and rows lie as here; mooring points; concrete blocks along the tracks; a tall housing at the outer berth |
| Street picture | [Street View at the main gate, July 2018](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=59.43060,10.65745&heading=150) | All rights reserved: looked at, nothing copied, no position taken | That there is a fence at the gate, of which kind; the crane's boom parked up |

The quay register is left out: its record says one licence and its data another, so nothing here is copied from it.

## How the survey was read

The survey has two layers: the ground, and the top of whatever stood there that day. One minus the other is the height of things. A box is
2.59 m high, so the difference falls into steps, one per tier. Each block was then measured as a turned rectangle.

- **Crane.** The four legs give the middle and the direction. In the crane's own frame the legs stand at 7.5 m to both sides, and the boom, which
  was down over a ship, reaches 49 m from the middle over the water and 37 m the other way.
- **Date.** The service names no day. A store built in 2020 is in the survey, so it is from 2020 or later.
- **Exactness.** One reading per metre: places are good to about 1 m, heights of flat tops to about 0.2 m. Thin things, such as a boom, are read too low.
- **Water.** The ground layer has no reading, or 0, where the sea is. That is the check's meaning of water. Under decks on piles it says water too.

## Ferry quay

Turn is counter-clockwise from east, about the part's own X.

| Part | Position | Turn | Source | Sure |
|---|---|---|---|---|
| Outer berth, right-handed, where road meets bridge | 59.42943, 10.65425 | 88 | Map: end of the road, and the bridge's tongue in the shoreline; axis 002 degrees. The mapped pier's face lies 10.5 to 11.7 m right of its middle, the side quay's front 11.7 m | high |
| Inner berth, left-handed, the same | 59.43022, 10.65398 | 75 | The same; axis 015 degrees, that of the guide wall | high, axis within 2 degrees |
| Guide wall, six pieces of 13.1 m | from 59.42952, 10.65387 | 75 | Map and topographic map; top 3.2 m in the survey | high |
| Inner dolphin | 59.42929, 10.65377 | 75 | Map, topographic map, chart, survey; moved 0.6 m and turned 1 degree from there, into the wall's line | high, within 1 m |
| Outer dolphin | 59.42904, 10.65364 | 75 | Map and survey; moved 1.2 m and turned 1 degree, into the wall's line. The real one is larger, 10 x 9 m | medium |
| Charging tower, a part inside the outer berth | about 59.42858, 10.65442; in the berth's frame X -75, Y -12.7 (the file counts from the road's end: -94.502) | 90 in the berth | The ship's hatch: 5 m from amidships, which is 69.5 m from the bridge's front. A mapped small house of 3.2 x 3.0 m, drawn in 2026, stands at X -69.7, Y -12.8 | judgment |
| Roof over the entry | 59.43183, 10.65360 | -69 | Map: roof of 26 x 18 m with three covered lanes, clearance 4.7 m; survey 5.6 m | high |
| Toll gantry, one over three lanes | 59.43200, 10.65351 | -65 | Survey: one line of high points about 18 m long, up to 9.7 m above the sea. The map's three points lie on it | high |
| Two lift gates | 59.43023, 10.65464; 59.43022, 10.65504 | 88, -94 | Map. The booth beside each comes with the component and is assumed | medium |

**One line for a ferry to lie on.** A ferry leans on the wall and on both dolphins at once, so their fenders must make one line. Placed exactly by the map, the
library's dolphins would stand 0.6 and 1.2 m behind the wall's fenders. The map is no more exact than that, so they are set in the wall's line. That is *judgment*.

## Quays and pits

The entry's `ground` says where the page draws a paved deck with a straight wall, and where it draws water. Seaward sides are the map's shoreline, corner by corner,
within 0.3 m. Landward sides are drawn 5 to 20 m in. Levels are the survey's, in metres above the national zero.

| Ring | Face, from - to | Level | Survey under it |
|---|---|---|---|
| Container quay | 59.42765, 10.65721 - 59.42636, 10.65683 | 1.96 falling to 1.85 | 1.85 to 1.97 |
| Small pier in the south | 59.42518, 10.65649 - 59.42489, 10.65641, and its south end | 2.04 | 1.99 to 2.05 |
| Quay north of the yard | 59.42993, 10.65786 - 59.42912, 10.65763 | 1.96 | mostly 1.95 to 1.98 |
| Pier of the ferry quay, all round; beside the outer berth it begins behind the side quay, about 6 m in from the mapped edge | 59.42942, 10.65457 - 59.42785, 10.65433 - 59.42783, 10.65519 - 59.42994, 10.65538 | 2.20 | 2.00 to 2.31 |
| Land at the outer and the inner bridge | at the two berths' road ends | 2.87; 2.88 | 2.79; 2.88 in the middle |
| Land beside the pits: between the outer bridge and the pier; west of the inner bridge | the map's shore beside each hinge | 2.40; 2.50 | too low beside the outer bridge, see below; 2.44 |
| Land behind the guide wall | along the wall's middle, landward half of its length | 2.80 rising to 3.00 | 3.03 to 3.18, the wall's own top with it |
| Yard beside the small jetty | 59.42570, 10.65707 - 59.42549, 10.65707, 40 m inland | 1.74 rising inland to 1.94 | 1.74 to 1.96. Not a real quay: the page's map has a small bay here that the survey does not have, and the ring closes it |
| Pits under the two bridges, the outer one going on under the side quay | from the hinge to 3 m past the bridge's front; under the side quay 129 m | water | the map counts both bridges and the pier's edge as land |
| Water under the guide wall | along the wall | water | the map counts the wall as land; the part stands there |

The pier's ring holds the shed and two small houses, and the container quay's a hut: they stand too near the edge to go round. They keep the survey's height, so
a floor may lie up to about 0.2 m off the deck. Beside the two bridges stand two huts where the survey's ground dips to about 1.6 m, though the land around them
lies at 2.4 to 2.9 m: a fault of the ground layer under houses at a quay's edge. Their lower metre is in the deck; their heights are set so that the roofs are right.

## Container quay and small pier

| Part | Position | Turn | Source | Sure |
|---|---|---|---|---|
| Quay line | 59.42765, 10.65721 to 59.42636, 10.65683 | faces 278.5 degrees | Map and topographic map: 145.5 m. Deck 1.85 to 1.96 m in the survey | high |
| Gantry crane | 59.42683, 10.65717 | 171.5 | Survey, see above. Quay face about 3 m in front of the waterside legs | high |
| Mobile harbour crane | 59.42502, 10.65667 | 171.5 | Picture 1 for the pier; the middle of the pier on the map | medium |
| Container feeder (`afloat`) | 59.42698, 10.65681 | -98.5 | Survey: a ship of about 145 to 150 m lay there, bow south. Placed 1 m off the quay | medium |
| Car ferry (`afloat`) | 59.42945, 10.65357 | 75 | Survey: a ferry lay in the inner berth. Placed so that its shelf is at the bridge's nose. Its gate to the land is up, its flap lies on the bridge, and the bridge is tipped up by 0.2 degrees to lie on the ship | high |

## Yard

| Part | Position | Turn | Source | Sure |
|---|---|---|---|---|
| Main gate, in | 59.43047, 10.65761 | 129.5 | Map. Turned about so that its leaf does not run into the other gate | place high, leaf assumed |
| Main gate, out | 59.43049, 10.65773 | -50.5 | Map, moved 0.4 m so that the two gates' posts stand beside each other | place high, leaf assumed |
| Gate to the ferry quay | 59.43015, 10.65591 | -4.5 | Map; shut. Its leaf runs to the north, since water lies to the south | place high, leaf assumed |
| North gate | 59.43122, 10.65517 | -90 | Map; shut, in the mapped wire fence | place high, leaf assumed |
| Fence, seven runs, 733 m | 59.42403, 10.65854 to 59.43056, 10.65790 | along the edge | The line is the port's edge on the map, 0.3 to 0.8 m inside; that a fence stands there is assumed | assumed |
| Fence, main gate to the house at the warehouse, 23 m | 59.43040, 10.65744 to 59.43054, 10.65717 | along the line | Seen by eye in the street picture; the line is an estimate between the mapped gate and the mapped house | estimate |
| Light mast | 59.42447, 10.65738 | - | Survey: 19 m over the ground, one reading wide | high |
| Two reach stackers | 59.42707, 10.65788; 59.42584, 10.65798 | 0, 100 | Free ground between blocks | assumed |
| Fallen box, stacker with boom up (`incident`) | 59.42735, 10.65776; 59.42724, 10.65789 | 14, 0 | Invented. The box lies across the mapped road through the yard | invented |

### The blocks of boxes

All from the survey; five blocks (`rail-north-4`, `-6`, `-7`, `rail-south-2`, `-3`) stand 0.15 to 1.15 m further west than there, clear of the poles that the page sets by rule along the port road. The boxes stand with their long side to the north, give or take 9 degrees. "High" is the highest stack; others in a
block are one or two lower. "Filled" is the share of places that hold a stack.

| Block | Middle | Size, m | Box | High | Filled |
|---|---|---|---|---|---|
| `rail-north-1` | 59.42886, 10.65823 | 76.3 x 2.5 | 40 ft | 2 | 90 % |
| `rail-north-2` | 59.42836, 10.65820 | 27.1 x 8 | 40 ft | 3 | 95 % |
| `rail-north-3` | 59.42816, 10.65821 | 12.3 x 8 | 40 ft | 4 | 100 % |
| `rail-north-4` | 59.42803, 10.65819 | 12.3 x 10.8 | 40 ft | 4 | 100 % |
| `rail-north-5` | 59.42793, 10.65819 | 6.2 x 10.8 | 20 ft | 4 | 100 % |
| `rail-north-6` | 59.42782, 10.65817 | 12.3 x 13.5 | 40 ft | 4 | 100 % |
| `rail-north-7` | 59.42769, 10.65818 | 12.3 x 13.5 | 40 ft | 3 | 100 % |
| `rail-north-8` | 59.42751, 10.65813 | 15.2 x 19 | 20 ft | 4 | 95 % |
| `rail-north-9` | 59.42723, 10.65816 | 28.6 x 16.2 | 40 ft | 4 | 75 % |
| `rail-north-10` | 59.42686, 10.65812 | 43.7 x 16.2 | 40 ft | 4 | 95 % |
| `rail-north-11` | 59.42660, 10.65805 | 12.3 x 27.2 | 40 ft | 3 | 95 % |
| `rail-north-12` | 59.42646, 10.65813 | 12.3 x 21.7 | 40 ft | 4 | 100 % |
| `rail-north-13` | 59.42633, 10.65807 | 12.3 x 27.2 | 40 ft | 4 | 95 % |
| `rail-north-14` | 59.42620, 10.65793 | 12.3 x 13.5 | 40 ft | 2 | 80 % |
| `rail-north-15` | 59.42620, 10.65824 | 12.8 x 5.3 | 20 ft | 3 | 100 % |
| `middle-1` | 59.42528, 10.65771 | 93.8 x 10.8 | 40 ft | 3 | 90 % |
| `middle-2` | 59.42479, 10.65747 | 12.3 x 16.2 | 40 ft | 4 | 95 % |
| `middle-3` | 59.42465, 10.65754 | 12.3 x 27.2 | 40 ft | 4 | 95 % |
| `middle-4` | 59.42439, 10.65731 | 24.7 x 5.3 | 40 ft | 3 | 100 % |
| `middle-5` | 59.42439, 10.65773 | 12.3 x 27.2 | 40 ft | 2 | 60 % |
| `middle-6` | 59.42407, 10.65750 | 18.4 x 24.4 | 20 ft | 4 | 95 % |
| `middle-7` | 59.42401, 10.65785 | 12.3 x 13.5 | 40 ft | 4 | 90 % |
| `rail-south-1` | 59.42539, 10.65822 | 43.3 x 5.3 | 40 ft | 2 | 75 % |
| `rail-south-3` | 59.42455, 10.65833 | 28.6 x 5.3 | 40 ft | 2 | 85 % |
| `rail-south-2` | 59.42427, 10.65828 | 12.3 x 10.8 | 40 ft | 4 | 100 % |
| `shore-1` | 59.42839, 10.65788 | 42.3 x 2.5 | 40 ft | 2 | 90 % |
| `shore-4` | 59.42802, 10.65777 | 27.3 x 5.3 | 40 ft | 2 | 95 % |
| `shore-5` | 59.42768, 10.65774 | 12.3 x 2.5 | 40 ft | 1 | 100 % |
| `shore-2` | 59.42566, 10.65722 | 103.5 x 5.3 | 40 ft | 2 | 60 % |
| `shore-3` | 59.42427, 10.65687 | 88.3 x 5.3 | 40 ft | 2 | 60 % |

Which blocks hold laden and which empty boxes cannot be seen from above: the files' two words `laden` and `empty` mean the same box today.

## Houses changed

Heights are the survey's top minus its ground.

| House | Point | Change |
|---|---|---|
| Entry roof | 59.43183, 10.65362 | taken out; the component stands there |
| Three small houses at the pier's edge | 59.42863, 10.65442; 59.42859, 10.65449; 59.42852, 10.65449 | taken out: the side quay and the tower stand there. The first is probably the real tower |
| Warehouse north of the ferry quay | 59.43064, 10.65616 | 7.5 m, flat |
| Shed at the south end of the ferry quay | 59.42796, 10.65475 | 8.8 m |
| Bulk store | 59.42360, 10.65778 | 13.4 m, flat |
| Huts at the inner and the outer bridge | 59.43022, 10.65413; 59.42948, 10.65443 | 3.8 and 3.3 m from the survey's low ground, flat |
| House at the inner berth; bus house; small shed; gate house; shed at the shore | on the map | 3.5; 3.6; 3.4; 3.0; 3.0 m, flat |

## What the check compares

*Tested* on 24 December 2026, with a program that is not in the repository (it needs the survey's files):

| Question | Answer |
|---|---|
| Do the three files keep the scene form? | Yes, no faults |
| Does a standing part lie in water? | No. The charging tower stands on the berth's own side quay, which is 6 m wide and reaches 110 m out; there is water under that quay, and none of the tower is outside it |
| Do the quays' seaward sides follow the mapped shore? | Yes, within 0.3 m |
| Does the ground rise more than 0.35 m under a part? | Under the entry roof (0.6 m), the toll gantry (0.7 m over its 18.6 m), the main gate (0.8 m) and the fence along the bank (up to 1.3 m, bay by bay much less) |
| Do two parts overlap? | No, but for the ferry's shelf, which lies over the bridge's nose as it should |
| Does a part stand in a house or on a road? | No, but for the stacker of the accident, beside the box on the road. The fence and one block come within 2.8 m of the middle of the road along the railway |
| Do the blocks agree with the survey? | All 30: 65 to 100 % of each block's ground was higher than half a box, and the highest tier is the same |

On the page itself, 25 December 2026, with a small model of today at the corners and the middle of every part, 337 points in all:

| Question | Answer |
|---|---|
| Does every part that stands on land have land under it there? | Yes, but for the middle of one block, over a bay that only the page's map has. The ring "yard beside the small jetty" closes it |
| Do the parts that stand in the sea have water under them? | Yes: dolphins, ships and the tower's quay wholly, the berths and the guide wall but for their landward ends |
| Do quays, pier and pits look as told? | Yes, seen on 25 December 2026 from ten places |

With the components themselves, the same day:

| Question | Answer |
|---|---|
| Does every part stand on the ground the page draws? | Yes, every part and block on land to the centimetre, read at one point of each. The two berths stand by the end of their road, so there the road meets the bridge. The guide wall and the dolphins stand at the national zero, the ferry on the drawn water |
| Do the ferry and the bridge meet? | Yes: the flap lies on the bridge, and the way from the car deck over the bridge to the road is level to within 0.2 m |
| Does a box, a pole or a wire of the page touch another? | No. Every box keeps 0.5 m from the line of poles along the port road |
| Is anything of the page's own in the way? | No longer. The page built a small pier with a boat at the outer dolphin, since the map has the dolphins as a pier. The entry takes it out by a point on it. The page keeps one straight piece of a pier that is drawn as an area, so the point is the middle of that piece, not of the map's outline |
| How does the container ship lie? | On its waterline, along the quay under the crane's boom. Its boxes reach about 20 m above the water; the spreader is parked 25 m above the quay, between the crane's legs |
| What is seen from 2 km out on the water? | Both cranes, the boxes and the ships. The quays and the berths are not made out |
| What does it cost to draw? | From the water at 200 m, the set `afloat` with both ships: 480 draw calls, 1.9 million triangles, 60 pictures a second on an Apple M2 |

*Not verified yet:* the views from the road and from a train beside published pictures: no open picture of either was found.

**Beside picture 1** (the yard from the air, September 2022; looked at on 25 December 2026, nothing measured in it):

| Same | Not the same |
|---|---|
| One gantry crane at the container quay, a ship along the quay with its bow south | The cranes are light blue there; the library's are white, yellow and red |
| The mobile crane on the small pier, its boom raised | The yard is much fuller there, most of all in the south and along the shore. The set shows the day of the survey |
| Long rows of boxes beside the railway | A steel wall, brown with rust, stands along the land side of the tracks. The page draws a low grey one |

**Beside picture 2** (the harbour from the air, May 2020; the page seen from the same spot, its height guessed):

| Same | Not the same |
|---|---|
| Pier, container quay, small pier and shore; both ferry berths, with the guide wall and the two dolphins between them | A chimney stands behind the railway; the page has none |
| A container ship at the quay, bow south, under the one gantry crane | The mobile crane stood north of the container quay that day |
| Boxes in long rows by the tracks, a single row along the shore | The shore is a bank of broken rock; the page draws mostly grass |
| | South of the quay lie two mooring points, no boats. The page's decks and boats there are taken out |

The steel wall is on the map (way 1220577297, metal, 721 m). By the survey its top is about 3 m above the ground beside the tracks, 4 m or more in places. It belongs to the railway, not to
this place, so it is no part in the files; the place's entry tells the map's wall its height and colour. The picture does not show whether a fence stands on the port's side.
