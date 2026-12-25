---
title: "Double-ended car ferry: a ship that never turns round"
tldr: The Grovberg SUND 140, a fictional battery-electric car ferry of 143 m with a thruster under each end, is a component with two steering places, gates and drop flaps at both ends and a set of lamps for each sailing direction; sizes and capacity come from published documents of real ferries, the form under water, the weights and the wheelhouse are our own.
status: living
updated: 2026-12-24
order: 1
tags: [ferry, vessel, component, maritime]
---

# Double-ended car ferry: a ship that never turns round

## TL;DR

- **What:** the Grovberg SUND 140: 142.9 m long, 20.7 m wide, 200 cars or 24 lorries, 600 people, two thrusters of 2,250 kW, a
  battery of 4,300 kWh. A fictional ferry that stands for the newest ones on the busiest Norwegian crossing. Make, model, colours
  and marks are invented, and it bears no name.
- **Where:** on its own page among the components, under *Maritime*. It plays the part `vessel`: its origin lies on its waterline,
  and a run that sails it moves it. Nothing sails it yet.
- **What is real:** length, breadth, depth, draught, the car deck, what it carries, thrusters, battery and charging are those of
  real ferries, from documents; the fact sheet names the source of each, and a second reader looked 25 of
  the claims up again.
- **What is not:** nothing is published of the hull under water, of the ship's weight, of how it turns and stops, of its lamps'
  places, or of the sizes inside the wheelhouse. All of that is our own and marked *assumed* or *calculated*. Nobody learns to handle a ferry from
  it alone.

![The ferry from the funnel side and end 1](../img/car-ferry/side.jpg)
*In the component viewer's plain light.*

## It has no bow

Both ends are alike, and the ship sails either way: cars drive on at one end and off at the other. So the model does not say bow
and stern. Its ends are **end 1** and **end 2**; *port* and *starboard* are said only of the ship sailing towards end 1. What is
fixed is also named by what stands there: the **boat side** (the rescue boat) and the **funnel side**.

| Part | What it does | How it is known |
|---|---|---|
| Hull | Slim under the water, wide over it; the keel rises to a flat over each thruster. Drawn with a shell 0.25 m thick, so that a cut shows it | outline over the water *scaled from photographs*; under water *assumed* |
| Two thrusters | One under each end on the middle line. Each turns all the way round and pulls with its propeller: both steer and both drive, and there is no rudder | number, kind and power *documented*; sizes *assumed* |
| Car deck | Seven lanes, 139.2 m long, 5 m clear, open to the sky at both ends | length, height, lanes *documented*; lane width *assumed* |
| Gate and drop flap, at each end | At sea a beam on two arms closes the end, and the flap stands up as a wall. At the berth the gate swings up overhead, then the flap is lowered onto the berth's bridge | *seen* in photographs; the flap's size is the berth standard's |
| Saloon, sun deck, crew house | The saloon is a third of the ship's length, on a roof over the middle half of the car deck | *scaled from photographs* |
| Wheelhouse | On a pedestal amidships, glass all round, two steering places back to back | outside *scaled*; inside *assumed* |
| Charging hatch in each side | Slides open at the quay; the quay's tower reaches in with its plug | place *scaled from photographs* |
| Rescue boat and davit | One boat of 6.15 m on the sun deck | length *documented*; the davit *assumed* |

## What moves

| Joint | Moves | A program sets it by |
|---|---|---|
| `J_thruster_1`, `J_thruster_2` | a thruster about the ship's upright axis, a full turn each way | `steer-1`, `steer-2` |
| `J_propeller_1`, `J_propeller_2` | a propeller about its shaft | its name: the page spins it |
| Levers at steering place 1, their tilt | the handle that sets a thruster's thrust | `thrust-1`, `thrust-2` |
| All four levers, their turn | follow the thrusters, so that each shows where its thrust goes | follows |
| `J_gate_1`, `J_gate_2` | the end gates, 0 to 90° | |
| `J_flap_1`, `J_flap_2` | the drop flaps, 0 to 100° | |
| `J_davit` | the davit swings the rescue boat out; the boat stays in line with the ship | |
| `J_charging_hatch_port`, `_starboard` | the hatches slide open | |
| `J_radar` | the radar's scanner | |

At nought a thruster's propeller is on the side of its leg that looks to end 1, and it pulls the ship that way. An angle counts
anticlockwise seen from above; at sea a bearing counts the other way. The thrust signal is on the lever, not on the propeller:
on the real ship the handle sets the angle of the blades while the motor keeps turning, and the model's blades are drawn at one angle.

![End 1 as at the berth: gate up, flap down](../img/car-ferry/end.jpg)
*The drop flap level with the car deck; under it the shelf for the berth's bridge, and the stem's nose at the water.*

## The end and the berth

The end was fitted to the ferry berth, a component of its own, whose sizes are the road authority's
standard. Under the car deck's end is a shelf, 0.55 m long and 0.6 m under the deck: the berth's bridge lies on it. Beyond it the
stem's nose reaches to 1.85 m from the shelf's back wall, nowhere higher than 1.0 m over the water, and so stays under the bridge. The flap is 12 m wide
and 1.5 m long and carries its locking hook 1.14 m from the hinge. `D_berth_1` and `D_berth_2` mark where the bridge's nose stops:
on the middle line at the back wall of the shelf, at car-deck level.

## The wheelhouse

![The view from steering place 1, towards end 1](../img/car-ferry/eye.jpg)
*From the seated eye of the right-hand chair, over the desks to the ship's end.*

Two steering places, one for each sailing direction; the officer sits at the one that looks ahead. Each has two chairs and, under
each hand, a lever for one thruster: turned to point the thrust, tilted to set it. `D_eye_end_1` and `D_eye_end_2` are the seated
eyes of the right-hand chairs, 21.6 m over the water. From there the ship's end is seen over the desks, and the ship's own side is
not: there are no bridge wings. Which hand holds which thruster's lever is borrowed from a smaller ferry.

## Lamps

A set for each sailing direction, by the collision rules: two white mast lamps, a red and a green side lamp and a white stern
lamp, switched by `mast-1`, `side-1`, `stern-1` for the ship sailing towards end 1 and `mast-2`, `side-2`, `stern-2` for the other
way. `anchor`, `not-under-command` and `deck` serve both. Which are on is the business of whoever sails it. Behind each
mast, side and stern lamp stands a dark screen, so that it shines only over its part of the horizon: ahead to 112.5° on each side, or
the rest. The anchor and not-under-command lamps are pairs, one on either side of their mast, so that the mast never hides both.
The side lamps stand near the ends of the saloon's roof; on real ferries they are seen amidships, where this ship's roof would hide
them from a boat close ahead. Their places are our own plan: no lights plan was found.

## Weights

Nobody publishes what such a ferry weighs. The drawn form pushes away 4,960 t of sea water at its designed draught of 4.5 m, which
is 0.39 of its block; a smaller ferry of the kind publishes 0.36. Less the 1,350 t it may carry, the empty ship weighs 3,610 t.
The parts' weights are estimates that add up to that; the hull is what is left. A test holds the sums.

## Open

- It does not sail: there is no run for vessels yet. Stopping and turning are declared *not known*.
- The page shows lamps and the view from the steering places only in a run.
- The car deck is drawn level, and no cars stand on it. The ship floats at its designed draught only; empty it would lie 0.7 m higher.
- Not drawn: anchors, bollards, fairleads and ropes, ladders on the masts, the escape chute behind the door in the boat side.
- The cross walls inside the hull are ours: how the real ships are divided is not published.
- From exactly ahead the masts stand in the line to the upper mast lamp; half a degree to either side it is free.
- Taking it apart is not in the model: the tools that check the ways out cannot yet carry a ship.
- Nobody from the trade has looked at the wheelhouse.
- Speeds are in km/h on the fact sheet, with knots in the label: the library has no unit for knots.
