---
title: "Horten harbour: where everything stands, and why"
tldr: The source of every part placed in Horten harbour, how sure it is, what was assumed, and the licences of the data. Positions themselves live only in the place's files.
status: draft
updated: 2026-12-24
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
| Toll gantries | Four mapped points (nodes 2371148617, 845403893, 2371148686, 2371148601) | The mapped lane at each point | Documented |
| Ticket roof | The middle of the mapped roof (way 958306361) | The roof's long side | Documented; measured 5.4 m over the road |
| Portal crane | A crane seen in the national surface model, 97 m along the face from the pier's north corner. Its rails are placed by the component's own sheet, 7.8 m behind the face | Square to the face, which runs 154° | The place is measured; the distance from the edge is the component's |
| Charging tower | The place the berth component keeps for it | The same | **Assumed.** No open source shows any charging gear |
| Boxes | On the open deck near the pier's landward end, 24 m behind the face | Along the face | **Assumed.** A photograph of 2019 shows a few red containers on the shore near by; a street view of 2012 shows steel on the yard and no boxes |
| Ferry | Its landing shelf at the nose of the south bridge | The berth's | Derived. The one real ship in the surface model lay at 144°, five degrees off |

The berths are set by the point where the land's road begins, 19.5 m landward of the bridge's nose. In the south berth's own frame the mapped shore lies within a metre of the component's quay front (Y 11 to 13 m against 11.7 m).

## Buildings

The page draws the map's buildings and guesses the height of those that have none. The heights here are *measured*: the middle value of the surface model over each outline, less that of the ground model.

| Building | Height | Note |
|---|---|---|
| Shed north-west of the cargo pier | 9.5 m | L-shaped, 83 × 41 m. Red, *estimated* by eye |
| Shed west of the cargo pier | 5.8 m | 61 × 42 m. Dark red, *estimated* by eye |
| Tower on the finger pier | 15.4 m | The highest point; its use is not known |
| Terminal on the south pier | 9.1 m | The map has an older, smaller outline |
| Long building by the waiting lanes | 9.9 m | |
| Harbour office | 9.3 m | Probably: the harbour's weather mast stands beside it |
| House between the two berths | 6.0 m | The national map marks it for demolition |
| Booth by the ticket roof | 2.6 m | |

Three of the map's buildings are taken away:

- the shed on the cargo pier: neither the national map nor the surface model has it;
- an office north of the north berth: gone from the national map, with a building project registered there. The surface model still has it;
- the mapped ticket roof, since the component stands in its place.

## Ground and water

- The ground model gives 3.1 m at both bridge hinges, 2.3 m on the piers and 2.6 m at the toll, over the national height zero. Mean sea level is 0.02 m below that zero.
- The files hold no level. Each part stands on the ground the page draws, and the ferry floats on the page's water.
- The ground model holds the real south bridge as ground, about 3 m high. Whether the page therefore draws a bank under the component's bridge is not verified.

## How it was checked

On 2026-12-24 a script laid each part's footprint over the open data, at 13 points a part:

| Question | Answer |
|---|---|
| Is there ground over 1 m under every part that stands on land? | Yes, at all points |
| Is there no ground under the ferry? | None at any point |
| Do parts stand in each other, or in a mapped building? | Only the south berth's side quay under the mapped terminal, and the charging tower on that quay, where it belongs |
| Is each file a valid scene, and are all missing components listed? | Yes |

This is a check of the data, not of the picture. The same questions must be asked of the page once it draws places.

## Sources and licences

| Source | Used for | Licence |
|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright), data of 2026-12-24 | Positions of berths, toll, roof, pier and buildings | ODbL, © OpenStreetMap contributors |
| [National height data](https://www.kartverket.no/api-og-data/terrengdata), ground and surface models through the open height service | Heights, the crane's place, the check | CC BY 4.0, © Kartverket ([geo data sources](../79-geo-data/sources.md)) |
| [National topographic map](https://www.kartverket.no/api-og-data), as pictures | Cross-check only; nothing is copied from it, since the detailed data behind it is licensed | Open to view |
| The port's pages on its [cargo harbour](https://www.hortenhavn.no/godshavn/), [ferry harbour](https://www.hortenhavn.no/fergehavn/) and [itself](https://www.hortenhavn.no/om-horten-havn/) | Quay lengths, depths, cranes, traffic | None stated; facts only |
| Street views of the yard and the ferry landing, two of them dated 2012 | Looked at only: the colour of two sheds, by eye. No picture and no position is taken from them | Not free; nothing is kept here |
| Photographs on a free media archive | Looked at, to know what stands there; none is kept here | CC BY-SA |
