---
title: "Ferry shore: charging tower, dolphin, guide wall, toll gantry and ticket roof"
tldr: Five components for what stands at a Norwegian car-ferry terminal besides the berth and the barrier. The charging tower's arm slides out to the ship and its gate follows; the other four stand still. Heights and plans come from open maps, an open height survey and handbooks where those have them; how things are built is mostly our own, and says so.
status: draft
updated: 2026-12-24
order: 1
tags: [ferry, berth, harbour, component, maritime]
---

# Ferry shore: charging tower, dolphin, guide wall, toll gantry and ticket roof

## TL;DR

- **What:** five components that a site sets around the ferry berth of this library (`ferry-berth`): the Grovberg LADE 7,
  DALB 8, LEDE 13, PORTAL 18 and TAK 22. Make and models are invented.
- **What moves:** one joint, the charging tower's arm (`J_arm`, 0 to 2.45 m). Its gate opens and shuts with it.
- **What lights:** the tower's green strips (`charging`), the dolphin's red light (`marker`), the lamps under the ticket
  roof (`flood`).
- **What is real:** the outer sizes and heights of the wall and the dolphin, from open data about a real terminal. The toll gantry
  and the ticket roof are set within what such data shows.
- **What is not:** no drawing of a charging tower or a toll gantry was found. The tower's sizes are scaled from photographs; how the
  gantry is built was judged by eye.

## The five, and where their sizes come from

| Component | Size | How it is known |
|---|---|---|
| Charging tower | House 3.4 × 3.0 m, 11 m high | *judgment*: two photographs; a small mapped house of 3.2 × 3.0 m on one real quay's edge, which may be the tower; 12 m stated for an arm at another quay |
| Berthing dolphin | Cap 8 × 7 m, top 3.5 m over the sea, walkway of 23.3 m | *measured* on the map and in the height survey (3.49 and 3.56 m). Piles and the cap's thickness are from a published drawing of a dolphin at another ferry port |
| Guide wall, one length | 13.1 × 6.0 m, deck 3.2 m over the sea | *measured*: six lengths make the 78.6 m of a real wall. Its slab, piles and fenders follow the road authority's handbook |
| Toll gantry | 18.6 m over all, 6.6 m high, 5.9 m clear | *judgment*, within what the survey of a real one shows, a point every metre: legs about 18 m apart, beam 5.5 to 6.6 m over the road. How it is built was judged by eye from street pictures of the place |
| Ticket roof | 16 × 22 m, 5.6 m high, 4.7 m clear | the sizes of the ferry landing in this library; a real one is mapped as 16.0 × 22.6 m, and the survey gives 5.5 m at two real roofs |

## The charging tower

A battery ferry has only the minutes while cars drive off and on to charge. When it lies still, a gate high in the tower's
front opens, an arm of three lengths slides out, and its plug goes into a socket behind a hatch in the ship's side. Nobody
touches it.

![The charging tower from the ship's side, the gate shut](../img/ferry-shore/tower.jpg)
*Between two ferries: arm in, gate shut, lamps out.*

![The arm out, its plug in front, and the green strips lit](../img/ferry-shore/arm-out.jpg)
*Charging: the arm at its full 2.45 m of travel.*

- **Reach.** The tower's front stands 1.2 m behind the fenders' face. The arm goes 1.8 m past the front, so the plug ends
  0.6 m behind that face and 0.45 m inside the plating of this library's ferry.
- **Height.** The plug is 5.8 m over the quay, 8.0 m over the water: the middle of the hatch of this library's ferry. The sea may
  stand 0.9 m higher or lower before the plug misses it.
- **Power.** 7.2 MW at 15 kV is 277 A, of the 900 A the plug may carry; ten minutes give 1,200 kWh.
- **One joint for a real arm's three moves.** A real arm also rides up and down with the ship and gives a little to either side.
  The fact sheet says so; the model does not show it.

`J_arm` has the signal word `reach`, in metres of travel. A scene that says nothing has the arm in and the gate shut; the
component's own page shows it out.

## Dolphin and guide wall

![The dolphin from the sea: shields, ladder, bollard, and the walkway to land](../img/ferry-shore/dolphin.jpg)
*The ladder's rails rise a metre over the cap, to hold on to. The piles go on down into the sea bed.*

![One length of the guide wall, from the ship's side](../img/ferry-shore/guide-wall.jpg)
*13.1 m of wall; a site sets one length behind another.*

A dolphin is a block of concrete on piles that stands free in the water, so that a ship longer than its quay has something to
lie against. A guide wall is the long narrow quay a ferry leans on as it comes in. Both have their origin at mean sea level, not
on the ground, and a site places them with a height of 0 over the sea.

A site builds a wall by setting one length behind another; `D_next` says where the next begins. The dolphin's walkway is long
enough for both gaps at the terminal it is measured at: it ends 0.6 m onto the wall, or 2.1 m onto the next dolphin's cap, whose
kerb and railing are open there.

The wall's deck lies a metre higher than the side quay of the ferry berth. That step is real: the berth follows the
handbook's guide level, the wall the height survey.

## Toll gantry and ticket roof

![The toll gantry from behind, one beam over three lanes](../img/ferry-shore/toll-gantry.jpg)
*The cabinet and the pole stand between the two legs on the right-hand side of the road.*

![The ticket roof with its two islands and booths](../img/ferry-shore/ticket-roof.jpg)
*Three passages: the wide one is for lorries.*

One gantry stands over all three lanes and reads each car's tag and number plate: a lattice beam on four legs, with four cameras on
thin tubes and a reader over each lane. The open map draws it as three, one a lane; pictures from the street show one. The ticket roof covers three passages, one of 4.7 m
for lorries and two of 2.6 m for cars, with a booth on each of the two islands between them. Its outline, passages and
islands are those of the ferry landing in this library: set on the middle of that landing's ticket point with no turn, it is that ticket point.

## Not in it

- **The automatic mooring unit, lane marks and signs.**
- **The switchgear and transformers** that feed the tower. `D_supply` marks where the cables come up.
- **Taking them apart.** The parts are named and described, and none is marked as one that can be taken out.
- **A larger outer dolphin.** At the terminal it is measured at, the outer one is about 10 × 9 m; the same component stands for both.
- **A gantry over four lanes.** The other terminal of the crossing has four. What stands there was not seen.
- **A light signal on the gantry.** The handbook allows one; none was seen.

## Open

- The tower's outer sizes are the weakest numbers here. One look at a real one with a measuring tape would settle them.
- Whether the walkways' girders are really lattice on every such dolphin was seen at one terminal only.
- Nobody who works at a ferry terminal has looked at them.
