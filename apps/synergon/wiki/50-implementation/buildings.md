---
title: Buildings
tldr: A building is a component like any other. Its machines stand in it as things of the same scene, each at the height of its floor, and the 3D view takes its front or its upper floors off.
status: living
updated: 2026-12-24
tags: [implementation, viewer, server, assets]
---

# Buildings

## TL;DR

A building is one model with the role `building`. It does not hold its machines: they are things of the same [scene](scenes-and-sessions.md) beside it, each with a height. The 3D view shows it closed, cut open, or open down to one of its floors. A closed building hides what stands in it, and nothing hidden is loaded or drawn. The first ones are the reactor building of LFR-01, a lead-cooled plant, and three of LD-01, a pressurized water plant, both fictional and our own: the containment, the auxiliary building with the control room, and the turbine building.

## What the model says of itself

Its spec names a few datums and parts, and nothing else is written down about it. `shared/building.ts` reads them.

| Name | What it is |
|---|---|
| `D_floor` | the building's origin, on the ground outside |
| `D_storey_1`, `D_storey_2`, … | its floors, from the lowest up; the label is the name people read |
| `D_inside_low`, `D_inside_high` | two corners of the box that its walls and roof close; the model may bring some ground round it |
| `C_storey_1`, `C_storey_2`, … | the walls and slab of each floor |
| `C_roof` | what closes it |
| `C_…_front` | what the cut takes off, a child of the part it belongs to |
| `D_near_low`, `D_near_high` | if the building has them: two corners of what one comes to see in it; the list then offers that close view, cut open, by the label of the first |
| `D_front` | where the front ends; its x axis points out of the building |

A building without floors, a roof or its two corners, or with a front and no `D_front`, is refused when the library is loaded.

`generator/building.ts` makes the walls: a list of boxes, each of a material or of air, where the later one wins, becomes one closed skin for each material, with dark faces where the cut goes through. Its `stairs` draws what of a stair belongs to one floor. Draw it as part of that floor's walls: then the stair opens with the house, and no flight hangs in the air or is missing under the floor one looks at. The page of a component cuts exactly at 0. A house whose own cut lies there too lets each half stop a few millimetres short of it, or the closing faces show as stripes.

`generator/hall.ts` is for a house of steel: walls round any outline with openings, windows and fins in them, floors with holes, stairs, railings and columns.

`generator/round.ts` is for a round one: walls, domes and shells turned about the middle, each in two halves with what the cut shows of them.

## Heights

A thing in a scene may state a height: `at.pos` has three numbers, and `parts.add` and `parts.move` take `z`. It is the height of the thing's own floor anchor over the scene's ground. Only a thing inside a building has one other than 0 (`no_floor` otherwise). Undo, saving and copying keep it.

What asks whether two things are near one another asks for the same floor too (less than 2 m between them): a chair and its desk, the viewing check. A cable without a tray runs along the floor of its lower end.

## Opening

The view's bar has a chooser as soon as the scene has a building: **Closed**, **Cut open**, or a floor. A link keeps it: `#open=cut`, `#open=3`. It belongs to the view and is not stored in the scene. The camera goes to the open side, and the light comes over the viewer's shoulder.

- **Cut open** takes the fronts off, and every thing that stands beyond `D_front`.
- **A close view**, where the building states one (`D_near_low`, `D_near_high`): cut open too, with the camera near to what one comes to see and looking in almost straight, so that the side wall of a deep room does not hide its far end. What hangs on a side wall is seen from elsewhere: turn `D_near_low` (`rpy`), and one looks from where its X points, height included, as into the control room of LD-01. A link carries it as a camera, not by name.
- **A floor** takes off the roof, the floors above it, and every thing that begins above it.

In a scene with a building every thing is drawn from its lighter version, where its release has one (`[light]` in its spec): many machines are seen at once. A thing looked at alone is its full model. What is seen of a machine through a cut belongs in its lighter version too.

Where the cut goes is the building's choice. For a round plant with a ring of machines it lies beyond the outermost machine, so that the ring stays whole.

## The scene it stands in

A building's component page shows the building alone. The scene with everything in it is one of the release's own (`scenes/standing.ts`): the server writes it at its start, under one fixed id, where its library has all its components. The component names it (`[carried.synergon] scene`), and its page then says **Open the scene**. Each visitor gets a session of their own; nobody can change the scene itself.

In [another page's frame](framed-page.md) the component's page goes on to that scene, cut open.

## The houses of LFR-01

- **Reactor building** (`lead-plant-reactor-building`): one reactor in a pit under the ground, a hall with a crane above it, and six floors beside it. There are six such houses, one for each unit.
- **Control building** (`lead-plant-control-building`): one control room for all six units, 14.0 by 14.3 m, with a visitors' gallery above. The cut goes along its south wall and takes its ceiling with it.
- **Turbine hall** (`lead-plant-turbine-hall`): turbine sets of three units side by side, their shafts pointing at the reactors, with the condensers in pits under them and pumps, heaters and feed tanks in a side bay. The station has two such halls. Its machines are outlines (`outline-small-…`).

The scene "LFR-01, the station" puts six reactor buildings, two halls and the control building on one ground (`outline-lead-station-ground`), the sea in the south. Unit 3, the hall of units 1 to 3 and the control room are furnished; the other houses stand empty. The reactor buildings are cut open from the north and the halls from the south, so one turns the view to see into the other.

Whoever clicks a house in a scene finds "Go inside" on its card: it opens the scene that stands in that house, cut open, and the browser's Back leads out again, to the same view and the same chosen house (the link writes the present view into the address before it leaves). The house's component names that scene (`scene` in its `[carried.synergon]`); a house that names none has no such link.

A house is drawn as surfaces, not as closed solids, and only the plane of its own cut has painted faces. On its page a cut through any other place therefore shows the walls as shells; the slider and some stops of a round do that. It is a known limit, taken for a small model.

The reactor building has a page of its own among the components, as any machine has. It has no "Take apart": what comes apart on a page must be made of closed solids (`tools/solids.ts`), and a house is not. Its floors open one by one in the scene. A round of ten stops (`jobs/lead-plant-reactor-building/round.toml`) is written as a job in which nothing comes off and only the crane moves. Its run, "Only air cools it" (`simulations/air-past-the-vessel`), follows the lead after all power is lost: it is hottest after half a day, at about 530 °C, and below 380 °C after four to five days if nobody winds the dampers. The law of the air and the decay heat are those of LFR-01's own simulation, written again and tested against its results.

Pipes are paths: lines with round bends that show where steam, water and the gas of the relief pipes go, without valves or supports (`generator/pipes.ts`). One model holds those of a reactor building, another those of a turbine set, and they meet in the closed bridge between the two houses. The switchyard for 132 kV is an outline; electricity reaches it by cable, which is not drawn.

Air cools the pit of each reactor: four openings let it in, one lets it out to the stack, which stands straight behind it so that the air turns only once.

In the control room three operators have two units each, unit 1 on the left and unit 6 on the right, on the wall as at the desks. A fourth keeps the grid and the shared systems, a supervisor sits beside them. Two units for each operator is our choice; published cases run from two to twelve. The furniture is LD-01's, and the same test of sight lines covers both rooms. By the west wall each pair of units has a panel of switches that needs no computer. Every place and size is our own choice.

## The three houses of LD-01

- **Containment** (`containment-building`): a steel vessel in a concrete tower with a ring of water on top. The cut goes through the reactor vessel and both steam generators. A test measures the water it holds against its facts (`generator/round.test.ts`).
- **Auxiliary building** (`auxiliary-building`): it wraps the tower on three sides and is drawn in the containment's own metres. On its fourth floor is the control room, nine rooms in all. Tests ask that the house and its rooms keep clear of the tower, that no two control rooms overlap, and that the main one has two ways out (`generator/house-round-the-tower.test.ts`).
- **Turbine building** (`turbine-building`): a steel hall with the feed tank high up on one side.

Heights and main sizes are published figures of plants of this type. No source with a plan was found, so where a thing stands inside is our own choice, and each page says so. Machines stand as outlines until their own models are made; the vessel and what stands on it, its air cooling, the relief tank and the top heater are real models, in their light versions.

A house in a scene may have people beside it, for the size of things (`people` of a piece in `scenes/standing.ts`): the hall of LD-01 has one at its lorry door. They are drawn where the library has a workstation, since a person is posed with its numbers.

A building's tour is a job on its component page in which nothing is taken off (`jobs/<building>/1-look-round.toml`; the three houses of LD-01 have one): each step names a floor, cuts the house open and gives that floor's facts.

The scene **LD-01, the station** puts all three on one ground with the switchyard, roads and the smaller houses as plain blocks. A scene may be made of several houses, each with its things laid out in its own metres (`STATION` in `scenes/standing.ts`).

In the control room four operators and two supervisors sit at low consoles before a wall of three displays. `generator/control-room.test.ts` asks for a small and a large person at every seat whether they see over all consoles to the wall's lower edge. The screens are dark: a screen without a live page shows nothing.

## The switchyard

The yard of LD-01 is a scene too, without a building: four large transformers, three for the house, the connection between hall and yard, two rows of three breakers and three lines. It is made of six components, so that each can be opened by itself.

Every conductor of it comes from one list (`generator/yard.ts`), which the drawing and the test both read. The test (`generator/yard.test.ts`) puts the scene together and walks along the wires:

- In every phase the unit, three lines and both busbars hang together, and no phase meets another.
- With any one breaker out, or either busbar dead, all four circuits stay joined.
- The three transformers' low sides make a ring, their neutrals one star with one earth.
- Two phases keep 4.2 m, a live part and earthed steel 3.4 m, a live part and the ground 5.9 m, also between neighbouring circuits.

A yard for another voltage needs its own numbers and its own shapes of breaker and disconnector; the list of poles and conductors is made for that.

## Limits

- One building in a scene is opened at a time; a second one opens with it, to the floor of the same number.
- In the station the ground and the house in front hide what the cut opens below; each building's own scene shows it better.
- People stand on the ground beside a building (in a scene without a room), not on its floors yet, and **Add object** is off in a scene without a room.
- The floor plan shows the things of all open floors on top of one another.
- `surroundings`: parts of a component that only show what is round it (a slice of the vessel, a lid) are left out in a scene, and do not count for its size there. What fills a machine carries the same tag but stays in a scene: the stone on a conveyor, the lead in a vessel. So does what is built round it wherever it stands: the oil pit and the fire wall of a transformer. The component says which parts those are: `in-a-scene` in the `[carried.synergon]` table of its `component.toml`.
