---
title: "Horten harbour: where everything stands, and why"
tldr: The source of every part placed in Horten harbour, how sure it is, what was assumed, and the licences of the data. Positions themselves live only in the place's files.
status: draft
updated: 2026-12-25
order: 2
tags: [harbour, place, norway, sources]
---

# Horten harbour: where everything stands, and why

## TL;DR

- **Positions live in one place:** `worlds/norway/places/horten-harbour.json`, its `-afloat` file and the entry in `register.json`. This page says where they come from and does not repeat them.
- **Taken from:** OpenStreetMap for positions, the national height data for heights. The national topographic map was used to check, not to copy.
- **Sure:** both bridges, the toll, the ticket roof and the cargo pier, each by two sources within about 3 m.
- **Assumed:** the place of the charging tower, the row of boxes, and the ferry's exact heading.
- **Checked:** every standing part has ground under it in the national height data; the ferry has none.

## Each part and its source

| Part | Position from | Heading from | How sure |
|---|---|---|---|
| North berth | The mapped seaward end of its ramp (OSM node 2371148603), 1.6 m from the national map | The pier's face, 090° out to sea | Documented by two sources; heading within 2° |
| South berth | The mapped end of its ramp (node 2371148623), 1 m from the national map | The ramp's last stretch, 149° out to sea | Documented by two sources; heading within 3° |
| Toll portal | The middle of three of the four mapped points (nodes 2371148617, 845403893, 2371148686); the fourth (2371148601) is left out | The mapped lanes there, 015° | The place is documented; one portal over three lanes is a **simplification**. The mapped lanes cross its line 6 m either side of the middle, and its feet stand 8.75 m out |
| Ticket roof | The middle of the mapped roof (way 958306361) | The roof's long side | Documented; measured 5.4 m over the road |
| Portal crane | A crane seen in the national surface model, 97 m along the face from the pier's north corner. Its middle stands 7.8 m behind the face, by the component's own sheet; the rails themselves are not drawn | Square to the face, which runs 154° | The place is measured; the distance from the edge is the component's |
| Charging tower | The place the berth component keeps for it | The same | **Assumed.** No open source shows any charging gear |
| Boxes | On the open deck near the pier's landward end, 24 m behind the face | Along the face | **Assumed.** A photograph of 2019 shows a few containers on the shore near by, all of them red, so these are red too; a street view of 2012 shows steel on the yard and no boxes |
| Ferry | Its landing shelf at the nose of the south bridge, with **end 2** to land | The berth's | Derived. A double-ended ferry does not turn on the crossing. In Moss it lies with end 1 to land, so here it is end 2, and only so does its charging hatch, 5 m from amidships, come to the charging tower. The one real ship in the surface model lay at 144°, five degrees off. It lies as when cars drive on: the gate of end 2 raised and its flap down on the bridge, end 1 shut |

The berths are set by the point where the land's road begins, 19.5 m landward of the bridge's nose. In the south berth's own frame the mapped shore lies within a metre of the component's quay front (Y 11 to 13 m against 11.7 m).

## Buildings

The page draws the map's buildings and guesses the height of those that have none. The heights here are *measured*: the middle value of the surface model over each outline, less that of the ground model.

| Building | Height | Note |
|---|---|---|
| Shed north-west of the cargo pier | 9.5 m | L-shaped, 83 × 41 m. Red, *estimated* by eye |
| Shed west of the cargo pier | 5.8 m | 61 × 42 m. Dark red, *estimated* by eye |
| Tower on the finger pier | 15.4 m | The map gives it four levels, but it is no house: a street view of August 2026 shows a closed, green-clad tower, narrower in the middle. Green, *estimated* by eye. Drawn as a plain block: told as a shed, the one kind the page gives no rows of windows. Its use is not known; whether it is the real charging tower was looked at, and it is probably not (below) |
| Terminal on the south pier | 9.1 m | The map has an older, smaller outline |
| Long building by the waiting lanes | 9.9 m | |
| Harbour office | 9.3 m | Probably: the harbour's weather mast stands beside it |
| House between the two berths | 6.0 m | The national map marks it for demolition |
| Booth by the ticket roof | 2.6 m | |

**Is the green tower the charging tower?** Probably not; not settled.

- It stands 50 m seaward of the north bridge's nose. A ferry's charging hatch would come at 65 or 75 m.
- It is 6.6 m square and stands some 8 m behind the pier's face. The two photographs behind the `charging-tower` component show a black, straight tower at the quay's very edge, with a gate open to the ship.
- The map has had a building there since March 2018.
- Its side to the ship was not seen, and in the view of 2012 a ferry hides the place.

Three of the map's buildings are taken away:

- the shed on the cargo pier: neither the national map nor the surface model has it;
- an office north of the north berth: gone from the national map, with a building project registered there. The surface model still has it;
- the mapped ticket roof, since the component stands in its place.

## Ground and water

- The ground model gives 3.1 m at both bridge hinges, 2.3 m on the piers and 2.6 m at the toll, over the national height zero. Mean sea level is 0.02 m below that zero.
- No part is given a level. Each stands on the ground the page draws, and the ferry floats on the page's water. Only the quays have a level of their own:

| Quay | Level | Why |
|---|---|---|
| Cargo pier, on its four mapped corners | 2.3 m | Measured: 2.30 and 2.33 m along its two long sides |
| Finger pier behind the berth's own quay, on the map's outline, in one with the north landing | 2.62 m at the landing, falling evenly to 2.3 m at its end | Measured: 2.3 m. The fall only takes up the landing's chosen level |
| Both ferry landings and the south pier | 2.62 m | **Chosen.** The berth's road lies 2.20 m over its own zero and the page's sea stands at 0.42 m, so at this level ferry and bridge meet. Measured are 3.1 m at the hinges, 2.7 m on the road 15 m back and 2.3 m on the pier |

- Under each bridge, and under the berth component's own quay on piles, the files say water. Without that the page draws ground and road there: the ground model holds the real south bridge as ground about 3 m high, and the mapped roads run on to the bridges' ends.
- The south pier's ring begins behind the component's quay, so that no two decks lie in one plane. The map's terminal building reaches 2.8 m on to that quay.
- The finger pier's outline is the map's. It may lie 2 to 3 m too far north: the national topographic map, a cross-check only, draws it so.

## How it was checked

On 2026-12-24 a script laid each part's footprint over the open data, at 13 points a part:

| Question | Answer |
|---|---|
| Is there ground over 1 m under every part that stands on land? | Yes, at all points |
| Is there no ground under the ferry? | None at any point |
| Do parts stand in each other, or in a mapped building? | Only where they should or must: the south berth's side quay lies under the mapped terminal, the charging tower stands on that quay, and the front 1.2 m of the green tower stands on the north berth's quay |
| Is each file a valid scene, and are all missing components listed? | Yes |

On 2026-12-25 the page itself was asked, with all seven standing parts and the ferry drawn:

| Question | Answer |
|---|---|
| What does each part stand on? | The two berths at 2.64 m, the toll portal at 2.71 m, the ticket roof at 2.62 m, the crane and the boxes at 2.30 m. The ferry floats at 0.42 m |
| Does the ferry meet its bridge, and the road both bridges? | Yes, in height and in line |
| What does the place cost? | At one fixed view over the water: 61 draw calls more (346, not 285) and 63,000 to 70,000 triangles more (4 % of 1.59 million). Two runs with the parts and two without opened equally fast, within the scatter between runs: first picture after 2.7 to 2.9 s, everything in place after 11.0 to 11.9 s, on a busy machine |
| How much is loaded? | 4.9 MB of models in full or 3.0 MB in their light versions, eight components, and under 2 kB of scene files |

The narrow wedge of water between the two landings is in the map's own shoreline.

## Sources and licences

| Source | Used for | Licence |
|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright), data of 2026-12-24 | Positions of berths, toll, roof, pier and buildings | ODbL, © OpenStreetMap contributors |
| [National height data](https://www.kartverket.no/api-og-data/terrengdata), ground and surface models through the open height service | Heights, the crane's place, the check | CC BY 4.0, © Kartverket ([geo data sources](../79-geo-data/sources.md)) |
| [National topographic map](https://www.kartverket.no/api-og-data), as pictures | Cross-check only; nothing is copied from it, since the detailed data behind it is licensed | Open to view |
| The port's pages on its [cargo harbour](https://www.hortenhavn.no/godshavn/), [ferry harbour](https://www.hortenhavn.no/fergehavn/) and [itself](https://www.hortenhavn.no/om-horten-havn/) | Quay lengths, depths, cranes, traffic | None stated; facts only |
| Street views of the yard and the ferry landing, two of them dated 2012, one 2026 | Looked at only: the colours of two sheds and the tower, by eye. No picture and no position is taken from them | Not free; nothing is kept here |
| Photographs on a free media archive | Looked at, to know what stands there; none is kept here | CC BY-SA |
