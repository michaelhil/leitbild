---
title: "Drones and ground robots: how they move"
tldr: One set of forces flies all six aircraft and one drives both ground vehicles; a machine is a row of names and its sheet of facts. What they do by themselves when link, battery or position go is shared by all eight. Says what was held against the world and what was not.
status: living
updated: 2027-01-01
order: 2
tags: [drones, simulation, flight, controls, limits]
---

# Drones and ground robots: how they move

## TL;DR

- **One law of flight for six aircraft, one of driving for two vehicles.** No machine's name appears in either. A new drone of these kinds needs a sheet of facts and a row of names.
- **What they do by themselves is one part for all eight:** who has the machine, why, and in how many seconds it acts.
- **Time in the air and range agree with published figures** to within 10 % on the average, on four real machines. Nothing from the world stands behind the winged ones, nor behind how any of them stops, climbs or takes a gust.

## Where it is

| File | What it holds |
|---|---|
| `simulations/flight/model.ts` | the forces, and our pilot who steers when no hand does |
| `simulations/flight/rows.ts` | the six aircraft: names of facts, loads, beginnings, what is left out |
| `simulations/flight/component.toml` | our own numbers, each with class, range and evidence |
| `simulations/ground/model.ts` | both vehicles: they turn by running their two sides at different speeds |
| `simulations/unmanned.ts` | what all eight share: who has it, troubles, camera, loads, pictures, notes |
| `simulations/practice-place.ts` | the place, as data |

## How hands reach them

| | Hands ask for | Let go |
|---|---|---|
| Quadcopter, caged drone, lifter | a speed over the ground | it holds its place |
| First-person-view drone | a lean, and height held or push by hand (key U) | it levels out and coasts |
| Both winged aircraft | air speed and bank | it flies straight on |
| Both ground vehicles | speed and turn | it brakes and stands |

Keys: W and S ahead and back, A and D turn, I and K up and down, J and L sideways, Space to hold, 1 to take off, 2 to land, 3 for home, 4 for a picture, 5 to keep looking at one place, 7 for the load, 8 to circle. The arrows turn the camera, Z and X zoom. A game controller has the left stick for the first two and the right one for the others.
The ground vehicles have the same: W, S, A and D drive, Space stops, 1 is the mast, 2 and I and K the flippers. The keys are the same in the small line and opened.

**What a person asks for stands until a lever is moved anew.** Press *Hold* while a lever is still easing back, and the machine holds. Before this rule the wish was lost without a word, on all eight.

## What they do by themselves

| | Link lost | Battery or fuel low | Nearly empty | Position lost |
|---|---|---|---|---|
| Quadcopter, lifter | flies home | flies home | lands | says so |
| Caged drone | goes back the way it came | says so | says so | says so |
| First-person-view drone | falls | says so | falls | has none to lose |
| Surveillance aircraft, vertical take-off | waits, circles, flies home | flies home | lands | says so |
| Long-endurance aircraft | waits, circles, flies home | says so | glides | says so |
| Both ground vehicles | go back along their own track | say so | stop for good | slow down |

*Acts by itself in* is a reading of every one: the seconds until the machine does something that nobody asked for. Somebody who watches several needs that number first.

## What was held against the world

The time in the air is stated on each sheet. Range, and the time at other weights and speeds, follow from the law; seven such figures were kept back and compared afterwards.

| Real machine of | Figure | Ours | Off by | The simplest rule |
|---|---|---|---|---|
| 0.9 kg | 45 min at 9 m/s | 43.8 | -3 % | -16 % |
| 0.9 kg | 32 km at the farthest | 28.4 | -11 % | has no answer |
| 3.8 kg | 41 min at the longest | 44.1 | +7 % | -12 % |
| 10.7 kg | 59 min at 10 m/s | 68.2 | +16 % | -10 % |
| 10.7 kg | 49 km at the farthest | 48.7 | -1 % | has no answer |
| 65 kg, the lifter | 28 km | 23.9 | -15 % | -7 % |
| 95 kg, the lifter loaded | 16 km | 17.1 | +7 % | +1 % |

*The simplest rule* says that flying costs what hovering costs. Where both have an answer it does as well as ours (9 % off on the average, ours 10), so these lines do not prove that ours is the better law. What speaks for ours is that it knows a farthest range at all, and where it lies.

## What is not right, and known

- **The vertical take-off aircraft takes 27 s to go over to its wing;** its sheet says 16, with 4 more or less. The drag of its rotors, a pilot's judgement, is rather too much for this machine. The rule from the textbooks was tried once; it gave 17.7 s, and four other tests failed.
- **Loads do not swing,** tanks do not slosh, and nothing sinks in or slides sideways on the ground.
- **The wind is the same everywhere.** There is no lee behind the ridge.
- **No machine keeps away from obstacles or people by itself,** as many real ones do.

Each page says at *What to bear in mind* what is left out of that machine.

## What it costs

A hundred of the aircraft, ten minutes of flight: about 7 seconds of one processor on a quiet Mac, 15 on a busy one. A swarm does not fail on the arithmetic.
