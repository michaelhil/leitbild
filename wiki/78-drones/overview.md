---
title: "Drones and ground robots: eight machines without a driver on board"
tldr: Six kinds of drone and two ground robots as shared components, each with its facts, a model and a run in which a person flies or drives it. All eight move, have their fine detail and are live since 2026-12-16.
status: draft
updated: 2026-12-16
order: 1
tags: [drones, component, simulation, fieldwork]
---

# Drones and ground robots: eight machines without a driver on board

## TL;DR

- **What:** six aircraft and two ground vehicles that nobody sits in, for flying one through its own camera and, later, for watching many at once in Fieldwork.
- **Each stands for a kind, not for a make.** Its values come from published sheets of several real machines; where they disagree, the sheet says what was chosen and why.
- **Where it stands (2026-12-16):** facts read against their sources by a second reader, every one flies or drives on its page. All eight have their fine detail, and the owner has approved their outlines. Live since 2026-12-16 (6cab9d1), after a full check without a failure; two fresh reviews are still to come.
- **Unarmed tasks only,** for all eight (the owner, 2026-12-15): looking, searching, carrying, spraying a field.
- **Not for:** learning to fly a real machine, a permit, or judging whether a real one could do a job. No drone pilot has tried them.

## The set

| Component | What it is for | Weight | In the air or on the way | What makes it different |
|---|---|---|---|---|
| `inspection-quadcopter` | power lines, bridges, missing people, fires | 6.5 kg, 9.2 at most | 55 min empty, 31 at its highest weight | stands still far away and sees near: zoom of 34 |
| `caged-inspection-drone` | inside tanks, boilers, stacks, sewers | 1.9 kg, 2.5 at most | 9 min with its scanner | bumps into walls and flies on, in the dark |
| `heavy-lift-multirotor` | tools, sacks, canisters; spraying a field | 65 kg, 95 at most | 29 min empty, 18 with 30 kg | what hangs under it is changed by hand on the ground |
| `first-person-view-drone` | a quick look into a hall or a ravine, a small parcel | 1.9 kg, 4.4 at most | 35 min empty, 11 with 2.5 kg | flown by its lean; it does not hold its place |
| `vtol-surveillance-aircraft` | sea, coast, border, long lines | 40 kg | 7.5 h | rotors up, wing away, no runway |
| `long-endurance-aircraft` | an area for most of a day and night | 1,300 kg | 20 h at 5,000 m | cannot stop, needs a runway and a crew of two at a desk |
| `supply-ground-vehicle` | boxes, pallets, water to where no van goes | 1,300 kg, 2,300 at most | 30 kWh, 25 km/h | carries a tonne over a field |
| `scout-ground-vehicle` | first into a place where people should not go | 320 kg, 360 at most | 5.8 kWh, 10 km/h | raises its cameras to three metres and climbs steps |

Every value, with its class, range and source, stands on the sheet of the component: in the panel of its page, or in `shared/components/src/common/<id>/component.toml`. Leitbild is the master of these sheets.

## What one can do with them

| | What | Where |
|---|---|---|
| Look | 11 to 14 parts each, with job, weight and source | `/components/#<id>` |
| Cut, take apart, move | as with every component | see [the component page](../50-implementation/component-page.md) |
| Fly or drive | one practice place for all: a pad, a ridge, masts with wires, a dark room with a hole in its wall, a bank, a ditch with a crossing | `?tab=run` |
| Make trouble | link lost, position lost, battery low, wind up to 15 m/s, mud | the switches on the same page |

How they move, and what they do by themselves, is on [its own page](how-they-move.md).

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
- A release of what was done since the first one: all eight show signs of use, five have turning spoked motors (the other three have none to show), and the worst faults a fresh reviewer found are mended ([how it was done](how-it-was-done.md)). It is on the branch `drones` and not on the public site.
- The night dress of the heavy lifter.
- A view of many at once. One processor carries a hundred of the aircraft easily (see [how they move](how-they-move.md)), but the picture of a swarm belongs to Fieldwork and is not built.
- A real drone pilot's judgement, above all of the two winged ones.
