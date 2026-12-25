---
title: "Cable plant: towers, turntable, reel, barge, cable way and hall"
tldr: Eight components for a works that makes sea cable and the quays that ship it - two concrete towers seen from kilometres away, two outdoor turntables, a barge that carries one, a 9.2 m reel, a piece of cable way and the orange and white hall by the quay; sizes come from open maps, the laser map and published sheets, the names are fictional.
status: draft
updated: 2026-12-25
order: 1
tags: [component, cable, landmark, vessel, harbour]
---

# Cable plant: towers, turntable, reel, barge, cable way and hall

## TL;DR

- **What:** eight components that stand at the cable works at Halden and on the harbour's quays. Make and models are fictional
  (Grovberg); no sign or logo is on them.
- **Why so tall a tower:** sea cable for high voltage gets its plastic insulation while it hangs straight down. That keeps it round.
  The two towers are the landmark of the fjord, so they are drawn to be seen from 50 m to several kilometres.
- **What people see is the light version.** The page of Norway shows a part in full only within 40 m. Each light version has the same
  outline and the same parts, at a third to a half of the triangles.
- **What is real:** outer sizes. **What is ours:** most small parts, colours and mechanisms; each number in the parameter files says which.

![The older tower](../img/cable-plant/tower-122.jpg)
*The older tower, 122 m, with its cabins and its outside stair.*

![The newer tower](../img/cable-plant/tower-153.jpg)
*The newer tower, 148.5 m over its ground. Its raised head runs along one whole side.*

## The eight

| Component | Size | How the size is known |
|---|---|---|
| Cable tower, 122 m (`cable-tower-122`) | 15.8 m square, 122.4 m high | open map, the town's plan, laser map |
| Cable tower, 153 m (`cable-tower-153`) | 19.9 m square, 148.5 m high, roof at 137.4 m | open map, laser map, published level |
| Cable turntable (`cable-turntable`) | 38 m across, 16 m high with its crane | open map, laser map, the town's plan |
| Smaller cable turntable (`cable-turntable-22`) | 22 m across, 11.8 m high with its crane | open map, laser map |
| Turntable barge (`turntable-barge`) | 91.4 × 27.4 m, table 23 m across, draught 3.1 m | data sheet of one barge of the class; draught is our own sum |
| Cable reel (`cable-reel`) | flange 9.2 m, 5.4 m wide, 9.6 m high on its cradle | three free photographs, scaled by mapped quay lines |
| Cable way on rollers (`cable-roller-way`) | a piece of 12 m, 3 m wide, the cable at 8.5 m | laser map; the length is our own |
| Hall by the quay (`cable-hall`) | 56.4 × 31.3 m, roof at 33.4 m; low front 20.5 m deep and annex, both about 11 m high | open map, laser map; its look by eye from two small photographs |

![The turntable](../img/cable-plant/turntable.jpg)
*The turntable, partly full. The table turns under the arm; the arm stands still.*

![The barge](../img/cable-plant/barge.jpg)
*The barge at its waterline. It has no engine.*

![The reel](../img/cable-plant/reel.jpg)
*The reel on its cradle.*

![The hall by the quay](../img/cable-plant/hall.jpg)
*The hall by the quay from the south-east, with its low front.*

## Things that are easy to get wrong

- **The newer tower is not 153 m high.** The published 152.89 m is a level over the sea: the laser map has the top at +152 m on ground
  at +4.4 m. The id keeps the number people know. Put the tower on the ground; do not raise it.
- **Its raised head is a wall, not a turret.** A photograph from below shows a narrow box at a corner. The laser map shows that the box
  runs over the tower's whole width, 5.6 m deep. One picture shows one side.
- **The red light is one part and one word.** All red lamps of a tower are lit by `obstacle`. Which lamps the real towers have was
  not found; ours follow the Norwegian rule for 100 to 150 m.
- **The table and the reel turn by one joint each,** `J_table` and `J_reel`. Nothing else moves. The coil turns with the table; the
  piece of cable on the arm does not.
- **The hall's orange is not a row of frames.** It is the end bays and the band under the roof; slim white posts and diagonals stand before
  them, and white panels with dark joints lie between. 11 bays along, 6 across. The north side is drawn like the south: a
  satellite view shows that its upper part agrees; its lower part is a guess. The annex's orange roof edge and the level joint in the
  west side's panels are estimates by eye from the same view.
- **The barge is a vessel:** its origin lies on its waterline, amidships, X ahead. Its table stands in a frame of its own on the deck.

## How they are made

- **Towers:** one generator in `assets/cable-tower-122/src`, two sets of numbers. The concrete is one picture, made by our own program:
  the bands of a day's casting, the form's lines and streaks of water.
- **Turntables and barge:** the smaller table and the barge's are drawn by the large one's functions with other numbers: 22 and 23 m
  instead of 38 m.
- **No walls to walk into:** these are large plain things that nothing is taken out of, so they have no ways, no work points and no
  clearance check.

## Open

- What the towers' obstacle lights really are, and the turntables' real capacity: nothing is published.
- Two big arched cable guides on a roof near the works' office, about 30 m high, are part of its outline and are not drawn.
- The reel's cradle was half hidden in the photographs; it is the least certain part.
