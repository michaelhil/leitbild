---
title: "Drones and ground robots: eight machines without a driver on board"
tldr: Six kinds of drone and two ground robots as shared components, each with its facts, a model and a run in which a person flies or drives it. All eight move, have their fine detail and are live since 2026-12-16.
status: living
updated: 2026-12-24
order: 1
tags: [drones, component, simulation, fieldwork]
---

# Drones and ground robots: eight machines without a driver on board

## TL;DR

- **What:** six aircraft and two ground vehicles that nobody sits in, for flying one through its own camera and, later, for watching many at once in Fieldwork.
- **Each stands for a kind, not for a make.** Its values come from published sheets of several real machines; where they disagree, the sheet says what was chosen and why.
- **Where it stands:** facts read against their sources by a second reader, every one flies or drives on its page. All eight have their fine detail, and the owner has approved their outlines. Live since 2026-12-16, after a full check without a failure. One fresh review, the same day, found four of the eight wanting; all were mended and the mended set is live too. A second fresh review, of the mended set, is still to come.
- **Unarmed tasks only,** for all eight (the owner, 2026-12-15): looking, searching, carrying, spraying a field.
- **Not for:** learning to fly a real machine, a permit, or judging whether a real one could do a job. No drone pilot has tried them.

## The set

| Component | What it is for | Weight, ready and at most | In the air or on the way | What makes it different |
|---|---|---|---|---|
| Inspection quadcopter, `inspection-quadcopter` | power lines, bridges, missing people, fires | 6.5 kg, 9.2 at most | 55 min empty, 31 at its highest weight | stands still far away and sees near: zoom of 34 |
| Caged inspection drone, `caged-inspection-drone` | inside tanks, boilers, stacks, sewers | 1.9 kg, 2.5 at most | 9 min with its scanner | bumps into walls and flies on, in the dark |
| Heavy lift multirotor ("the lifter"), `heavy-lift-multirotor` | tools, sacks, canisters; spraying a field | 65 kg, 95 at most | 29 min empty, 18 with 30 kg | what hangs under it is changed by hand on the ground |
| First-person-view drone, `first-person-view-drone` | a quick look into a hall or a ravine, a small parcel | 1.9 kg, 4.4 at most | 35 min empty, 11 with 2.5 kg | flown by its lean; it does not hold its place |
| Surveillance aircraft, vertical take-off, `vtol-surveillance-aircraft` | sea, coast, border, long lines | 35 kg, 40 at most | 7.5 h | rotors up, wing away, no runway |
| Long-endurance aircraft, `long-endurance-aircraft` | an area for most of a day and night | 1,165 kg, 1,300 at most | 20 h at 5,000 m | cannot stop, needs a runway and a crew of two at a desk |
| Supply carrier, `supply-ground-vehicle` | boxes, pallets, water to where no van goes | 1,300 kg, 2,300 at most | 30 kWh, 25 km/h | carries a tonne on firm ground, 750 kg over a field |
| Unmanned scout, `scout-ground-vehicle` | first into a place where people should not go | 320 kg, 360 at most | 5.8 kWh, 10 km/h | raises its cameras to three metres and climbs steps |

The first name in each row is the one on the machine's card. Every value, with its class, range and source, stands on the sheet of the component: in the panel of its page, or in `../../packages/components/src/common/<id>/component.toml` (from Synergon's folder, `apps/synergon`; the shared package lies two folders up), the sheets both apps read.

## What one can do with them

| | What | Where |
|---|---|---|
| Look | 11 to 14 parts each, each with what it does and where that is known from, nearly all with a weight | `/components/#<id>` |
| Move | arms, legs, camera, mast and flippers, where a machine has them (the first-person-view drone has nothing a hand moves). None of the eight can be cut open or taken apart | see [the component page](../50-implementation/component-page.md) |
| Fly or drive | one practice place for all: a pad, a ridge, masts with wires, a dark room with a hole in its wall, a bank, a ditch with a crossing | `?tab=run` |
| Make trouble | link lost, position lost, battery low, wind up to 15 m/s, mud | the switches on the same page |

How they move, and what they do by themselves, is on [its own page](how-they-move.md).

**Mended on 2026-12-24**, four of the eight:

- **Inspection quadcopter and heavy lifter.** Each blade is now a part of its own on a pin, listed under its rotor. As an arm folds, its propeller turns across the arm and the blades lie back along it. Before, the blades were stiff, and folded arms and propellers ran into legs, body and each other.
  Each of the two has a `[clearance]` table in its spec, so the check sweeps its joints for parts that meet ([checks](../40-method/checks.md), C-138). The quadcopter's front arms fold 125 degrees and its rear ones 101; folded it is 0.42 × 0.59 × 0.46 m. The lifter's arms fold 54 degrees each, until the pods of a side stand next to each other beside the body, 23 mm apart; folded it is 1.00 × 2.17 × 0.95 m. Beyond 54 degrees the lifter's pods would pass through each other (*measured* on the built model, triangle against triangle), so it folds wide, not small: a small fold needs arms of another shape.
- **First-person-view drone.** The battery lead goes down on the middle line behind the battery. Through a whole turn of the rear propellers the nearest blade stays 28 mm from it (*measured* on the built model by a script); before, 2 mm.
- **Supply carrier.** Its axles are as high as its wheels' radius, so the tyres stand on the ground; before, they stood 10 mm in it.

## Decided by the owner

| Date | Decision |
|---|---|
| 2026-12-15 | The second ground vehicle is an unarmed scout |
| 2026-12-15 | The plan: eight machines, one way of flying, one way of driving |
| 2026-12-15 | The six-rotor night drone is a dark dress and a load of the heavy lifter, not a machine of its own |
| 2026-12-15 | Unarmed tasks only, for all of them |
| 2026-12-16 | The eight outlines stay as they are; names and joints are fixed from here |

## What is still open

- Whether the machines carry made-up numbers. The heavy lifter has one, the inspection quadcopter's plate waits for the owner's answer.
- A second fresh review, of the mended set. (What was done after the first release is live: all eight show signs of use, five have turning spoked motors, the other three have none to show, and the worst faults a fresh reviewer found are mended, [how it was done](how-it-was-done.md).)
- The night dress of the heavy lifter.
- The heavy lifter's draw calls. Its spec states 98 where an asset may have 80, because each of its sixteen blades is a part of its own in two materials. The owner has not agreed to that yet.
- A view of many at once. One processor carries a hundred of the aircraft easily (see [how they move](how-they-move.md)), but the picture of a swarm belongs to Fieldwork and is not built.
- A real drone pilot's judgement, above all of the two winged ones.
